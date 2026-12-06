/**
 * Zero-Error Full-Stack API Client (LIVE API | DETERMINISTIC TWIN).
 * Never fires blind fetch('http://localhost:8059/...') on static GitHub Pages or
 * local dist previews (preventing ERR_CONNECTION_REFUSED and CSP connect-src errors).
 * Activates same-origin /api/v1/* FastAPI requests only when explicitly enabled (?api=live)
 * under Docker/Nginx reverse proxy, falling back deterministically to the bit-exact
 * TypeScript Physics Twin with zero unhandled errors.
 */

import {
  computeBuildingIsolation,
  computeEarlyWarning,
  exportQuakeMLAndShakeMap,
  simulateRupture,
  type BuildingIsolationResult,
  type EarlyWarningResult,
  type QuakeMLExportResult,
  type RuptureResult,
  type SeismicScenarioInput,
} from './seismicPhysics';

export type ApiConnectionMode = 'deterministic-twin' | 'live-api';

export interface BackendHealthInfo {
  readonly status: 'ok';
  readonly service: string;
  readonly version: string;
  readonly mode: ApiConnectionMode;
}

export interface SeismicSimulationBundle {
  readonly mode: ApiConnectionMode;
  readonly rupture: RuptureResult;
  readonly eew: EarlyWarningResult;
  readonly isolation: BuildingIsolationResult;
  readonly exportBundle: QuakeMLExportResult;
}

export const API_VERSION = '4.0.0';

/**
 * Defaults strictly to 'deterministic-twin' on static hosts & Playwright previews so
 * initial page load emits ZERO failed network calls. Opt-in via ?api=live query flag.
 */
export function detectInitialApiMode(
  search = typeof window !== 'undefined' ? window.location.search : '',
): ApiConnectionMode {
  if (typeof search === 'string' && /(?:^\?|&)api=live(?:&|$)/i.test(search)) {
    return 'live-api';
  }
  return 'deterministic-twin';
}

export interface CoreSeismicMetrics {
  readonly rupture: RuptureResult;
  readonly eew: EarlyWarningResult;
  readonly isolation: BuildingIsolationResult;
}

export function evaluateCoreSimulationMetrics(input: SeismicScenarioInput): CoreSeismicMetrics {
  const rupture = simulateRupture(input);
  const eew = computeEarlyWarning(input, rupture.momentMagnitude);
  const isolation = computeBuildingIsolation(input, rupture.pgaG, rupture.momentMagnitude);
  return { rupture, eew, isolation };
}

export function evaluateExportBundleOnly(
  input: SeismicScenarioInput,
  core: CoreSeismicMetrics,
): QuakeMLExportResult {
  return exportQuakeMLAndShakeMap(input, core.rupture, core.eew, core.isolation);
}

export function evaluateDeterministicBundle(input: SeismicScenarioInput): SeismicSimulationBundle {
  const core = evaluateCoreSimulationMetrics(input);
  const exportBundle = evaluateExportBundleOnly(input, core);
  return {
    mode: 'deterministic-twin',
    rupture: core.rupture,
    eew: core.eew,
    isolation: core.isolation,
    exportBundle,
  };
}

export function buildFastApiRupturePayload(input: SeismicScenarioInput): Record<string, unknown> {
  return {
    event_name: input.eventName,
    fault_length_km: input.faultLengthKm,
    fault_width_km: input.faultWidthKm,
    average_slip_m: input.averageSlipM,
    shear_modulus_gpa: input.shearModulusGpa,
    focal_depth_km: input.focalDepthKm,
    epicentral_distance_km: input.epicentralDistanceKm,
    vs30_m_s: input.vs30Ms,
    fault_type: input.faultType,
    vp_km_s: input.vpKmS,
    vs_km_s: input.vsKmS,
    latitude: input.latitude,
    longitude: input.longitude,
  };
}

/**
 * Fetches live FastAPI verification when explicitly in 'live-api' mode; always falls
 * back seamlessly to the bit-identical deterministic twin when offline or non-200.
 */
export async function fetchSimulationBundle(
  input: SeismicScenarioInput,
  mode: ApiConnectionMode,
  timeoutMs = 2500,
): Promise<SeismicSimulationBundle> {
  const deterministic = evaluateDeterministicBundle(input);
  if (mode !== 'live-api' || typeof fetch !== 'function') {
    return deterministic;
  }

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? window.setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const resp = await fetch('/api/v1/export-quakeml', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        rupture: buildFastApiRupturePayload(input),
        detection_latency_s: input.detectionLatencyS,
        stories: input.stories,
        isolator_period_s: input.isolatorPeriodS,
        isolator_damping_ratio: input.isolatorDampingRatio,
        origin_time_utc: input.originTimeUtc,
      }),
      signal: controller?.signal,
    });
    if (!resp.ok) {
      return deterministic;
    }
    const payload = (await resp.json()) as {
      quakeml_sha256?: string;
      quakeml_xml?: string;
    };
    if (payload.quakeml_sha256 && payload.quakeml_xml) {
      return {
        ...deterministic,
        mode: 'live-api',
        exportBundle: {
          ...deterministic.exportBundle,
          quakemlSha256: payload.quakeml_sha256,
          quakemlXml: payload.quakeml_xml,
        },
      };
    }
    return { ...deterministic, mode: 'live-api' };
  } catch {
    return deterministic;
  } finally {
    if (timer !== null) {
      window.clearTimeout(timer);
    }
  }
}

export async function probeSameOriginHealth(
  mode: ApiConnectionMode,
  timeoutMs = 2500,
): Promise<BackendHealthInfo> {
  if (mode !== 'live-api' || typeof fetch !== 'function') {
    return {
      status: 'ok',
      service: 'quake-seismic-physics',
      version: API_VERSION,
      mode: 'deterministic-twin',
    };
  }

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? window.setTimeout(() => controller.abort(), timeoutMs) : null;

  try {
    const resp = await fetch('/api/v1/health', {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller?.signal,
    });
    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status}`);
    }
    const body = (await resp.json()) as { status?: string; service?: string; version?: string };
    return {
      status: 'ok',
      service: body.service ?? 'quake-seismic-physics',
      version: body.version ?? API_VERSION,
      mode: 'live-api',
    };
  } catch {
    return {
      status: 'ok',
      service: 'quake-seismic-physics',
      version: API_VERSION,
      mode: 'deterministic-twin',
    };
  } finally {
    if (timer !== null) {
      window.clearTimeout(timer);
    }
  }
}
