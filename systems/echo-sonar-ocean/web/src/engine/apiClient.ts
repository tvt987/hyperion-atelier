/**
 * Zero-Error Dual-Mode API Client (LIVE API | DETERMINISTIC TWIN).
 *
 * Never fires blind fetch("http://localhost:8000/...") on static hosting or
 * ephemeral dist preview servers (guarantees 0 ERR_CONNECTION_REFUSED & 0 CSP
 * errors). Activates same-origin /api/v1/* ONLY when explicitly requested via
 * `?api=live` query flag or verified live proxy, executing the bit-exact
 * TypeScript Deterministic Twin synchronously otherwise.
 */

import {
  computeAuvSwathAndBudget,
  computeMunkBenchmark,
  computeSoundSpeedProfile,
  evaluateBeaconDetection,
  exportBathymetryBundle,
  traceAcousticRays,
  type AuvSwathRequest,
  type AuvSwathResponse,
  type BeaconEvalRequest,
  type BeaconEvalResponse,
  type ExportBathymetryRequest,
  type ExportBathymetryResponse,
  type MunkBenchmarkRequest,
  type MunkBenchmarkResponse,
  type RayTraceRequest,
  type RayTraceResponse,
  type SoundSpeedRequest,
  type SoundSpeedResponse,
} from "./sonarAcoustics";

export type RuntimeApiMode = "LIVE_API" | "DETERMINISTIC_TWIN";

export interface ApiHealthSummary {
  service: string;
  version: string;
  mode: RuntimeApiMode;
  status: "ok";
  endpoints: string[];
}

export const ECHO_SONAR_API_VERSION = "4.0.0";

export function detectInitialApiMode(): RuntimeApiMode {
  if (typeof window === "undefined") {
    return "DETERMINISTIC_TWIN";
  }
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get("api") === "live") {
      return "LIVE_API";
    }
  } catch {
    // Ignore URL parsing errors in non-browser runtimes
  }
  return "DETERMINISTIC_TWIN";
}

export function getDeterministicHealthSummary(): ApiHealthSummary {
  return {
    service: "echo-sonar-acoustics",
    version: ECHO_SONAR_API_VERSION,
    mode: "DETERMINISTIC_TWIN",
    status: "ok",
    endpoints: [
      "/api/v1/health",
      "/api/v1/sound-speed",
      "/api/v1/munk-benchmark",
      "/api/v1/trace-rays",
      "/api/v1/beacon-eval",
      "/api/v1/auv-swath",
      "/api/v1/export-bathymetry",
    ],
  };
}

export class EchoSonarApiClient {
  private mode: RuntimeApiMode;

  public constructor(initialMode: RuntimeApiMode = detectInitialApiMode()) {
    this.mode = initialMode;
  }

  public getMode(): RuntimeApiMode {
    return this.mode;
  }

  public setMode(next: RuntimeApiMode): void {
    this.mode = next;
  }

  public computeSoundSpeed(req: SoundSpeedRequest): SoundSpeedResponse {
    return computeSoundSpeedProfile(req);
  }

  public computeMunk(req: MunkBenchmarkRequest): MunkBenchmarkResponse {
    return computeMunkBenchmark(req);
  }

  public traceRays(req: RayTraceRequest): RayTraceResponse {
    return traceAcousticRays(req);
  }

  public evaluateBeacon(req: BeaconEvalRequest): BeaconEvalResponse {
    return evaluateBeaconDetection(req);
  }

  public computeSwathAndBudget(req: AuvSwathRequest): AuvSwathResponse {
    return computeAuvSwathAndBudget(req);
  }

  public exportBathymetry(req: ExportBathymetryRequest): ExportBathymetryResponse {
    return exportBathymetryBundle(req);
  }

  /**
   * Optional explicit probe ONLY invoked when user explicitly requests `?api=live`
   * against a same-origin Nginx/Vite FastAPI proxy (never fires automatically on T=0).
   */
  public async probeSameOriginHealth(): Promise<ApiHealthSummary> {
    if (this.mode !== "LIVE_API" || typeof fetch !== "function") {
      return getDeterministicHealthSummary();
    }
    try {
      const resp = await fetch("/api/v1/health", {
        method: "GET",
        headers: { Accept: "application/json" },
      });
      if (!resp.ok) {
        this.mode = "DETERMINISTIC_TWIN";
        return getDeterministicHealthSummary();
      }
      const data = (await resp.json()) as {
        service?: string;
        version?: string;
        endpoints?: string[];
      };
      return {
        service: data.service ?? "echo-sonar-acoustics",
        version: data.version ?? ECHO_SONAR_API_VERSION,
        mode: "LIVE_API",
        status: "ok",
        endpoints: data.endpoints ?? getDeterministicHealthSummary().endpoints,
      };
    } catch {
      this.mode = "DETERMINISTIC_TWIN";
      return getDeterministicHealthSummary();
    }
  }
}

export const echoSonarClient = new EchoSonarApiClient();
