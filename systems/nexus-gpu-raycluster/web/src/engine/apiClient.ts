import {
  exportNcclManifest,
  simulateAllReduce,
  simulateFinOpsFrontier,
  simulateParallelismMfu,
  simulatePolicyAbComparison,
  simulateStragglerEttr,
  type AllReduceRequest,
  type AllReduceResponse,
  type ExportNcclRequest,
  type ExportNcclResponse,
  type FinOpsFrontierRequest,
  type FinOpsFrontierResponse,
  type ParallelismMfuRequest,
  type ParallelismMfuResponse,
  type PolicyAbRequest,
  type PolicyAbResponse,
  type StragglerEttrRequest,
  type StragglerEttrResponse,
} from "./fabricEngine";
import {
  evaluateStepReplay,
  type StepReplayRequest,
  type StepReplaySnapshot,
} from "./clusterTopologyEngine";

export type ApiRuntimeMode = "LIVE_API" | "DETERMINISTIC_TWIN";

export interface ApiProbeResult {
  mode: ApiRuntimeMode;
  endpointBase: string | null;
  version: string;
}

/**
 * Zero-Error Full-Stack API Client (`LIVE API | DETERMINISTIC TWIN`).
 *
 * CRITICAL CSP & GITHUB PAGES INVARIANT:
 * Never fires blind `fetch('http://localhost:5080/...')` on static origins (`tvt987.github.io`,
 * ephemeral preview hosts, or without explicit `?api=live`), guaranteeing ZERO `ERR_CONNECTION_REFUSED`
 * and ZERO CSP `connect-src 'self'` console errors.
 * Same-origin `/api/v1/*` requests activate strictly when `?api=live` is enabled under Docker/Nginx proxy.
 */
export function shouldProbeLiveApi(search = typeof window !== "undefined" ? window.location.search : ""): boolean {
  if (!search) {
    return false;
  }
  try {
    const params = new URLSearchParams(search);
    return params.get("api") === "live";
  } catch {
    return false;
  }
}

export async function probeBackendMode(
  fetchImpl: typeof fetch | undefined = typeof fetch !== "undefined" ? fetch : undefined,
  search?: string
): Promise<ApiProbeResult> {
  if (!shouldProbeLiveApi(search) || !fetchImpl) {
    return {
      mode: "DETERMINISTIC_TWIN",
      endpointBase: null,
      version: "4.0.0-twin",
    };
  }

  try {
    const resp = await fetchImpl("/api/v1/health", {
      method: "GET",
      headers: { Accept: "application/json" },
    });
    if (resp.ok) {
      const json = (await resp.json()) as { version?: string };
      return {
        mode: "LIVE_API",
        endpointBase: "/api/v1",
        version: json.version ?? "4.0.0",
      };
    }
  } catch {
    // Graceful deterministic fallback without leaking unhandled rejections
  }

  return {
    mode: "DETERMINISTIC_TWIN",
    endpointBase: null,
    version: "4.0.0-twin",
  };
}

async function postOrTwin<TReq, TRes>(
  mode: ApiRuntimeMode,
  path: string,
  req: TReq,
  twinFn: (r: TReq) => TRes,
  fetchImpl: typeof fetch | undefined = typeof fetch !== "undefined" ? fetch : undefined
): Promise<TRes> {
  if (mode === "LIVE_API" && fetchImpl) {
    try {
      const resp = await fetchImpl(`/api/v1/${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(req),
      });
      if (resp.ok) {
        return (await resp.json()) as TRes;
      }
    } catch {
      // Fall back transparently to bit-exact TypeScript deterministic twin
    }
  }
  return twinFn(req);
}

export const fabricApiClient = {
  simulateAllReduce: (mode: ApiRuntimeMode, req: AllReduceRequest): Promise<AllReduceResponse> =>
    postOrTwin(mode, "simulate-allreduce", req, simulateAllReduce),

  simulateParallelismMfu: (
    mode: ApiRuntimeMode,
    req: ParallelismMfuRequest
  ): Promise<ParallelismMfuResponse> =>
    postOrTwin(mode, "parallelism-mfu", req, simulateParallelismMfu),

  simulateStragglerEttr: (
    mode: ApiRuntimeMode,
    req: StragglerEttrRequest
  ): Promise<StragglerEttrResponse> =>
    postOrTwin(mode, "straggler-ettr", req, simulateStragglerEttr),

  simulatePolicyAb: (mode: ApiRuntimeMode, req: PolicyAbRequest): Promise<PolicyAbResponse> =>
    postOrTwin(mode, "policy-ab", req, simulatePolicyAbComparison),

  simulateFinOps: (
    mode: ApiRuntimeMode,
    req: FinOpsFrontierRequest
  ): Promise<FinOpsFrontierResponse> =>
    postOrTwin(mode, "finops-frontier", req, simulateFinOpsFrontier),

  evaluateStepReplay: (
    mode: ApiRuntimeMode,
    req: StepReplayRequest
  ): Promise<StepReplaySnapshot> =>
    postOrTwin(mode, "step-replay", req, evaluateStepReplay),

  exportNccl: (mode: ApiRuntimeMode, req: ExportNcclRequest): Promise<ExportNcclResponse> =>
    postOrTwin(mode, "export-nccl", req, exportNcclManifest),
};
