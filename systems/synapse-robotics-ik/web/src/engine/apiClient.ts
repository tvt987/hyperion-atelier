/**
 * Zero-Error Same-Origin API Client with Deterministic TypeScript Twin Fallback.
 *
 * Never fires cross-origin local-port fetch calls on static GitHub Pages
 * deployments (preventing connection-refused and CSP connect-src errors).
 * Activates live same-origin `/api/v1/*` only when explicitly requested via
 * `?api=live` or user-initiated probe in local dev/Docker proxy environments.
 */

import {
  compareIkSolvers,
  optimizeCycleSafetyMargin,
  solveInverseKinematics,
  type OptimizeCycleOptions,
  type OptimizeCycleResult,
  type SolveIKOptions,
  type SolveIKResult,
  type SolverComparisonResult,
} from './roboticsEngine';

export type ApiConnectionMode = 'live' | 'deterministic-twin';

export interface ApiHealthStatus {
  readonly mode: ApiConnectionMode;
  readonly latencyMs: number;
  readonly service: string;
  readonly version: string;
  readonly dof: number;
}

export function isLiveApiQueryEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const params = new URLSearchParams(window.location.search);
    return params.get('api') === 'live';
  } catch {
    return false;
  }
}

export async function probeSameOriginApiHealth(timeoutMs = 1500): Promise<ApiHealthStatus> {
  if (typeof window === 'undefined' || typeof fetch !== 'function') {
    return {
      mode: 'deterministic-twin',
      latencyMs: 0,
      service: 'synapse-robotics-ik',
      version: '4.0.0',
      dof: 6,
    };
  }

  const host = window.location.hostname;
  if (host.endsWith('github.io') && !isLiveApiQueryEnabled()) {
    return {
      mode: 'deterministic-twin',
      latencyMs: 0,
      service: 'synapse-robotics-ik',
      version: '4.0.0',
      dof: 6,
    };
  }

  const start = performance.now();
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch('/api/v1/health', {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status}`);
    }
    const data = (await resp.json()) as {
      status?: string;
      service?: string;
      version?: string;
      dof?: number;
    };
    if (data.status === 'ok') {
      return {
        mode: 'live',
        latencyMs: Math.round((performance.now() - start) * 10) / 10,
        service: data.service ?? 'synapse-robotics-ik',
        version: data.version ?? '4.0.0',
        dof: data.dof ?? 6,
      };
    }
  } catch {
    // Clean graceful fallback to exact TypeScript deterministic twin
  } finally {
    window.clearTimeout(timer);
  }

  return {
    mode: 'deterministic-twin',
    latencyMs: 0,
    service: 'synapse-robotics-ik',
    version: '4.0.0',
    dof: 6,
  };
}

export function solveIkDeterministic(options: SolveIKOptions): SolveIKResult {
  return solveInverseKinematics(options);
}

export function compareSolversDeterministic(
  options: Omit<SolveIKOptions, 'solverMode'>
): SolverComparisonResult {
  return compareIkSolvers(options);
}

export function optimizeCycleDeterministic(options: OptimizeCycleOptions): OptimizeCycleResult {
  return optimizeCycleSafetyMargin(options);
}
