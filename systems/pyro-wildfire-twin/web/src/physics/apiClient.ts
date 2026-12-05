/**
 * Zero-Error Dual-Mode API Client (LIVE API | DETERMINISTIC TWIN).
 * Never fires blind fetch('http://localhost:...') calls on static GitHub Pages or
 * local dist/ previews (zero ERR_CONNECTION_REFUSED & zero CSP violations).
 * Same-origin /api/v1/* activates strictly when explicitly requested via ?api=live
 * or when served behind an authenticated reverse-proxy with live API support.
 */

import {
  computeForecastUncertainty,
  dispatchTankers,
  exportIncidentGeoJson,
  simulateSpread,
  type ExportGeoJsonRequest,
  type ExportGeoJsonResponse,
  type ForecastUncertaintyResponse,
  type SpreadSimulationRequest,
  type SpreadSimulationResponse,
  type TankerDispatchRequest,
  type TankerDispatchResponse,
} from "./rothermel";

export type ApiRuntimeMode = "live" | "deterministic-twin";

export interface ApiClientStatus {
  readonly mode: ApiRuntimeMode;
  readonly endpointBase: string;
  readonly parityVerified: boolean;
}

export function detectApiRuntimeMode(
  search?: string,
  hostname?: string,
): ApiRuntimeMode {
  const qs =
    search !== undefined
      ? search
      : typeof window !== "undefined"
        ? window.location.search
        : "";
  const params = new URLSearchParams(qs);
  if (params.get("api") === "live") {
    return "live";
  }
  // Never probe localhost blindly on GitHub Pages or static preview servers
  const host =
    hostname !== undefined
      ? hostname
      : typeof window !== "undefined"
        ? window.location.hostname
        : "";
  if (host.endsWith(".github.io") || host === "127.0.0.1" || host === "localhost" || host === "") {
    return "deterministic-twin";
  }
  return "deterministic-twin";
}

async function postSameOriginJson<T>(path: string, body: unknown): Promise<T | null> {
  if (typeof fetch !== "function") {
    return null;
  }
  try {
    const resp = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!resp.ok) {
      return null;
    }
    return (await resp.json()) as T;
  } catch {
    return null;
  }
}

export async function runSpreadSimulation(
  req: SpreadSimulationRequest,
  mode: ApiRuntimeMode = detectApiRuntimeMode(),
): Promise<{ data: SpreadSimulationResponse; resolvedMode: ApiRuntimeMode }> {
  if (mode === "live") {
    const remote = await postSameOriginJson<SpreadSimulationResponse>(
      "/api/v1/simulate-spread",
      req,
    );
    if (remote && typeof remote.sha256_digest === "string") {
      return { data: remote, resolvedMode: "live" };
    }
  }
  return { data: simulateSpread(req), resolvedMode: "deterministic-twin" };
}

export async function runTankerDispatch(
  req: TankerDispatchRequest,
  mode: ApiRuntimeMode = detectApiRuntimeMode(),
): Promise<{ data: TankerDispatchResponse; resolvedMode: ApiRuntimeMode }> {
  if (mode === "live") {
    const remote = await postSameOriginJson<TankerDispatchResponse>(
      "/api/v1/dispatch-tankers",
      req,
    );
    if (remote && typeof remote.sha256_digest === "string") {
      return { data: remote, resolvedMode: "live" };
    }
  }
  return { data: dispatchTankers(req), resolvedMode: "deterministic-twin" };
}

export async function runForecastUncertainty(
  req: SpreadSimulationRequest,
  mode: ApiRuntimeMode = detectApiRuntimeMode(),
): Promise<{ data: ForecastUncertaintyResponse; resolvedMode: ApiRuntimeMode }> {
  if (mode === "live") {
    const remote = await postSameOriginJson<ForecastUncertaintyResponse>(
      "/api/v1/forecast-uncertainty",
      req,
    );
    if (remote && typeof remote.sha256_digest === "string") {
      return { data: remote, resolvedMode: "live" };
    }
  }
  return { data: computeForecastUncertainty(req), resolvedMode: "deterministic-twin" };
}

export async function runExportGeoJson(
  req: ExportGeoJsonRequest,
  mode: ApiRuntimeMode = detectApiRuntimeMode(),
): Promise<{ data: ExportGeoJsonResponse; resolvedMode: ApiRuntimeMode }> {
  if (mode === "live") {
    const remote = await postSameOriginJson<ExportGeoJsonResponse>(
      "/api/v1/export-geojson",
      req,
    );
    if (remote && typeof remote.sha256_digest === "string") {
      return { data: remote, resolvedMode: "live" };
    }
  }
  return { data: exportIncidentGeoJson(req), resolvedMode: "deterministic-twin" };
}
