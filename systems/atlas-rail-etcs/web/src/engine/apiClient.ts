import {
  computeBrakingCurve,
  computeCorridorCapacity,
  computeTimetableRecovery,
  exportRailMl,
  FLEET_CATALOG,
  GOTTHARD_STATIONS,
} from './etcsEngine';
import type {
  ApiRuntimeMode,
  BrakingCurveRequest,
  BrakingCurveResponse,
  CorridorCapacityRequest,
  CorridorCapacityResponse,
  RailMlExportRequest,
  RailMlExportResponse,
  TimetableRecoveryRequest,
  TimetableRecoveryResponse,
} from './types';

export const ATLAS_API_VERSION = '4.0.0';

export interface ApiHealthPayload {
  readonly status: string;
  readonly service: string;
  readonly version: string;
  readonly runtime: string;
  readonly etcsBaseline: string;
  readonly fleetCount: number;
  readonly corridorStations: number;
  readonly mode: ApiRuntimeMode;
}

export function resolveInitialApiMode(): ApiRuntimeMode {
  if (typeof window === 'undefined') {
    return 'deterministic-twin';
  }
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('api') === 'live') {
      return 'live';
    }
  } catch {
    // ignore malformed query string
  }
  return 'deterministic-twin';
}

async function postSameOriginJson<TReq, TRes>(path: string, body: TReq): Promise<TRes> {
  const response = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} from ${path}`);
  }
  return (await response.json()) as TRes;
}

export async function fetchCorridorHealth(mode: ApiRuntimeMode): Promise<ApiHealthPayload> {
  if (mode === 'live') {
    try {
      const resp = await fetch('/api/v1/health');
      if (resp.ok) {
        const data = (await resp.json()) as Omit<ApiHealthPayload, 'mode'>;
        return { ...data, mode: 'live' };
      }
    } catch {
      // Deterministic fallback
    }
  }

  return {
    status: 'healthy',
    service: 'atlas-rail-etcs-twin',
    version: ATLAS_API_VERSION,
    runtime: 'TypeScript Deterministic Twin (1:1 .NET 10 Parity)',
    etcsBaseline: 'UNISIG SUBSET-026 Baseline 3 R2',
    fleetCount: FLEET_CATALOG.length,
    corridorStations: GOTTHARD_STATIONS.length,
    mode: 'deterministic-twin',
  };
}

export async function resolveBrakingCurve(
  request: BrakingCurveRequest,
  mode: ApiRuntimeMode,
): Promise<{ data: BrakingCurveResponse; source: ApiRuntimeMode }> {
  if (mode === 'live') {
    try {
      const data = await postSameOriginJson<BrakingCurveRequest, BrakingCurveResponse>(
        '/api/v1/braking-curve',
        request,
      );
      return { data, source: 'live' };
    } catch {
      // Deterministic fallback
    }
  }
  return { data: computeBrakingCurve(request), source: 'deterministic-twin' };
}

export async function resolveCorridorCapacity(
  request: CorridorCapacityRequest,
  mode: ApiRuntimeMode,
): Promise<{ data: CorridorCapacityResponse; source: ApiRuntimeMode }> {
  if (mode === 'live') {
    try {
      const data = await postSameOriginJson<CorridorCapacityRequest, CorridorCapacityResponse>(
        '/api/v1/corridor-capacity',
        request,
      );
      return { data, source: 'live' };
    } catch {
      // Deterministic fallback
    }
  }
  return { data: computeCorridorCapacity(request), source: 'deterministic-twin' };
}

export async function resolveTimetableRecovery(
  request: TimetableRecoveryRequest,
  mode: ApiRuntimeMode,
): Promise<{ data: TimetableRecoveryResponse; source: ApiRuntimeMode }> {
  if (mode === 'live') {
    try {
      const data = await postSameOriginJson<TimetableRecoveryRequest, TimetableRecoveryResponse>(
        '/api/v1/recover-timetable',
        request,
      );
      return { data, source: 'live' };
    } catch {
      // Deterministic fallback
    }
  }
  return { data: computeTimetableRecovery(request), source: 'deterministic-twin' };
}

export async function resolveRailMlExport(
  request: RailMlExportRequest,
  mode: ApiRuntimeMode,
): Promise<{ data: RailMlExportResponse; source: ApiRuntimeMode }> {
  if (mode === 'live') {
    try {
      const data = await postSameOriginJson<RailMlExportRequest, RailMlExportResponse>(
        '/api/v1/export-railml',
        request,
      );
      return { data, source: 'live' };
    } catch {
      // Deterministic fallback
    }
  }
  return { data: exportRailMl(request), source: 'deterministic-twin' };
}
