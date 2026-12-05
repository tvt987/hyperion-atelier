import type { Tuple3 } from './uwbSlam';
import { roundTo } from './uwbSlam';
import {
  AVIONICS_BASE_W,
  BATTERY_CAPACITY_WH,
  HOVER_POWER_W,
  UWB_FALLBACK_EXTRA_W,
} from './swarmPhysics';

export const UWB_RX_SENSITIVITY_DBM = -94.0;
export const UWB_FSPL_REF_DB = 48.0;
export const UWB_JAM_ATTENUATION_DB = 6.5;

export interface HungarianResult {
  readonly assignment: number[];
  readonly total_cost: number;
}

export interface SlotAssignmentSummary {
  readonly assignment: number[];
  readonly hungarian_total_cost_m: number;
  readonly naive_total_cost_m: number;
  readonly savings_pct: number;
}

export interface RfLinkBudgetResult {
  readonly distance_m: number;
  readonly fspl_db: number;
  readonly rssi_dbm: number;
  readonly link_margin_db: number;
  readonly connected: boolean;
}

export interface AlgebraicConnectivityResult {
  readonly node_count: number;
  readonly edge_count: number;
  readonly lambda2: number;
  readonly max_eigenvalue: number;
  readonly avg_degree: number;
  readonly connected: boolean;
}

export interface CbfSafetySummary {
  readonly min_separation_m: number;
  readonly min_barrier_h: number;
  readonly min_cbf_margin: number;
  readonly safe_pairs_pct: number;
  readonly total_pairs: number;
}

export interface EndurancePoint {
  readonly ground_speed_mps: number;
  readonly airspeed_mps: number;
  readonly power_watts: number;
  readonly remaining_wh: number;
  readonly endurance_min: number;
  readonly range_km: number;
  readonly wh_per_km: number;
}

/**
 * Exact O(N^3) Kuhn-Munkres (Hungarian) optimal linear assignment solver.
 * Minimizes sum_i costMatrix[i][assignment[i]] for an N x N matrix.
 * Bit-identical algorithm in TypeScript and Python.
 */
export function solveHungarianAssignment(costMatrix: readonly (readonly number[])[]): HungarianResult {
  const n = costMatrix.length;
  if (n === 0) {
    return { assignment: [], total_cost: 0.0 };
  }

  // 1-indexed standard Jonker-Volgenant / Kuhn-Munkres potential formulation
  const u = new Float64Array(n + 1);
  const v = new Float64Array(n + 1);
  const p = new Int32Array(n + 1);
  const way = new Int32Array(n + 1);

  for (let i = 1; i <= n; i++) {
    p[0] = i;
    let j0 = 0;
    const minv = new Float64Array(n + 1).fill(Infinity);
    const used = new Uint8Array(n + 1);

    do {
      used[j0] = 1;
      const i0 = p[j0];
      let delta = Infinity;
      let j1 = 0;

      for (let j = 1; j <= n; j++) {
        if (used[j]) continue;
        const cur = costMatrix[i0 - 1][j - 1] - u[i0] - v[j];
        if (cur < minv[j]) {
          minv[j] = cur;
          way[j] = j0;
        }
        if (minv[j] < delta) {
          delta = minv[j];
          j1 = j;
        }
      }

      for (let j = 0; j <= n; j++) {
        if (used[j]) {
          u[p[j]] += delta;
          v[j] -= delta;
        } else {
          minv[j] -= delta;
        }
      }
      j0 = j1;
    } while (p[j0] !== 0);

    do {
      const j1 = way[j0];
      p[j0] = p[j1];
      j0 = j1;
    } while (j0 !== 0);
  }

  const assignment = new Array<number>(n).fill(0);
  for (let j = 1; j <= n; j++) {
    if (p[j] >= 1 && p[j] <= n) {
      assignment[p[j] - 1] = j - 1;
    }
  }

  let totalCost = 0.0;
  for (let i = 0; i < n; i++) {
    totalCost += costMatrix[i][assignment[i]];
  }

  return {
    assignment,
    total_cost: roundTo(totalCost, 4),
  };
}

/**
 * Computes optimal Hungarian formation-slot assignment vs naive index pairing.
 */
export function assignFormationSlotsHungarian(
  positions: readonly Tuple3[],
  slots: readonly Tuple3[],
): SlotAssignmentSummary {
  const n = Math.min(positions.length, slots.length);
  if (n === 0) {
    return {
      assignment: [],
      hungarian_total_cost_m: 0.0,
      naive_total_cost_m: 0.0,
      savings_pct: 0.0,
    };
  }

  const matrix: number[][] = [];
  let naiveCost = 0.0;
  for (let i = 0; i < n; i++) {
    const row: number[] = [];
    for (let j = 0; j < n; j++) {
      const dx = positions[i][0] - slots[j][0];
      const dy = positions[i][1] - slots[j][1];
      const dz = positions[i][2] - slots[j][2];
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      row.push(d);
      if (i === j) {
        naiveCost += d;
      }
    }
    matrix.push(row);
  }

  const res = solveHungarianAssignment(matrix);
  const savingsPct = naiveCost > 1e-6 ? ((naiveCost - res.total_cost) / naiveCost) * 100.0 : 0.0;

  return {
    assignment: res.assignment,
    hungarian_total_cost_m: roundTo(res.total_cost, 3),
    naive_total_cost_m: roundTo(naiveCost, 3),
    savings_pct: roundTo(Math.max(0.0, savingsPct), 2),
  };
}

/**
 * UWB 6.5 GHz free-space RF path-loss & jamming dome link margin evaluator.
 */
export function computeRfLinkBudget(
  distanceM: number,
  uwbRangeM: number,
  jamEnabled: boolean,
  midDistToJamM: number,
  jamRadiusM: number,
  rxSensitivityDbm = UWB_RX_SENSITIVITY_DBM,
): RfLinkBudgetResult {
  const safeDist = Math.max(1.0, distanceM);
  const fsplDb = UWB_FSPL_REF_DB + 20.0 * Math.log10(safeDist);
  const jamLoss = jamEnabled && midDistToJamM < jamRadiusM ? UWB_JAM_ATTENUATION_DB : 0.0;
  const rssiDbm = -fsplDb - jamLoss;
  const marginDb = rssiDbm - rxSensitivityDbm;
  const connected = distanceM <= uwbRangeM && marginDb >= 0.0;

  return {
    distance_m: roundTo(distanceM, 3),
    fspl_db: roundTo(fsplDb, 3),
    rssi_dbm: roundTo(rssiDbm, 2),
    link_margin_db: roundTo(marginDb, 2),
    connected,
  };
}

/**
 * Deterministic cyclic Jacobi eigensolver for the symmetric graph Laplacian L = D - A,
 * returning the algebraic connectivity (Fiedler eigenvalue lambda_2).
 * Zero external dependencies; bit-identical convergence in Python & TypeScript.
 */
export function computeAlgebraicConnectivityLambda2(
  nodeCount: number,
  edges: ReadonlyArray<readonly [number, number] | readonly [number, number, number]>,
): AlgebraicConnectivityResult {
  if (nodeCount <= 1) {
    return {
      node_count: nodeCount,
      edge_count: 0,
      lambda2: 0.0,
      max_eigenvalue: 0.0,
      avg_degree: 0.0,
      connected: nodeCount === 1,
    };
  }

  const n = nodeCount;
  const lap: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0.0));
  let validEdges = 0;

  for (const edge of edges) {
    const i = edge[0];
    const j = edge[1];
    const w = edge.length >= 3 && typeof edge[2] === 'number' ? edge[2] : 1.0;
    if (i < 0 || j < 0 || i >= n || j >= n || i === j || w <= 0) continue;
    // Deduplicate undirected edge contribution cleanly by setting directly
    if (lap[i][j] === 0.0) {
      lap[i][j] = -w;
      lap[j][i] = -w;
      lap[i][i] += w;
      lap[j][j] += w;
      validEdges += 1;
    }
  }

  // Cyclic Jacobi sweeps on symmetric matrix lap
  const maxSweeps = 48;
  const eps = 1e-10;
  for (let sweep = 0; sweep < maxSweeps; sweep++) {
    let maxOff = 0.0;
    for (let p = 0; p < n - 1; p++) {
      for (let q = p + 1; q < n; q++) {
        const apq = lap[p][q];
        const absApq = Math.abs(apq);
        if (absApq > maxOff) maxOff = absApq;
        if (absApq <= eps) continue;

        const app = lap[p][p];
        const aqq = lap[q][q];
        const tau = (aqq - app) / (2.0 * apq);
        const t =
          tau >= 0.0
            ? 1.0 / (tau + Math.sqrt(1.0 + tau * tau))
            : -1.0 / (-tau + Math.sqrt(1.0 + tau * tau));
        const c = 1.0 / Math.sqrt(1.0 + t * t);
        const s = t * c;

        lap[p][p] = app - t * apq;
        lap[q][q] = aqq + t * apq;
        lap[p][q] = 0.0;
        lap[q][p] = 0.0;

        for (let r = 0; r < n; r++) {
          if (r === p || r === q) continue;
          const arp = lap[r][p];
          const arq = lap[r][q];
          const nrp = c * arp - s * arq;
          const nrq = s * arp + c * arq;
          lap[r][p] = nrp;
          lap[p][r] = nrp;
          lap[r][q] = nrq;
          lap[q][r] = nrq;
        }
      }
    }
    if (maxOff <= eps) break;
  }

  const eigVals = Array.from({ length: n }, (_, i) => (Math.abs(lap[i][i]) < 1e-9 ? 0.0 : lap[i][i])).sort(
    (a, b) => a - b,
  );
  const lambda2 = Math.max(0.0, eigVals[1] ?? 0.0);
  const maxEig = Math.max(0.0, eigVals[n - 1] ?? 0.0);
  const avgDegree = (2.0 * validEdges) / n;

  return {
    node_count: n,
    edge_count: validEdges,
    lambda2: roundTo(lambda2, 4),
    max_eigenvalue: roundTo(maxEig, 4),
    avg_degree: roundTo(avgDegree, 3),
    connected: lambda2 > 1e-5,
  };
}

/**
 * Evaluates Control Barrier Function (CBF) forward-invariance safety margins across
 * all pairwise UAVs: h_ij(x) = ||p_i - p_j||^2 - r_safe^2, dh_ij/dt + alpha * h_ij >= 0.
 */
export function evaluateCbfBarrierMargins(
  positions: readonly Tuple3[],
  velocities: readonly Tuple3[],
  safetyRadiusM: number,
  alpha = 1.2,
): CbfSafetySummary {
  const n = Math.min(positions.length, velocities.length);
  if (n < 2) {
    return {
      min_separation_m: 999.0,
      min_barrier_h: 999.0,
      min_cbf_margin: 999.0,
      safe_pairs_pct: 100.0,
      total_pairs: 0,
    };
  }

  const rEff = safetyRadiusM * 0.96;
  const rSq = rEff * rEff;
  let minSep = Infinity;
  let minH = Infinity;
  let minMargin = Infinity;
  let safePairs = 0;
  let totalPairs = 0;

  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      totalPairs += 1;
      const dx = positions[i][0] - positions[j][0];
      const dy = positions[i][1] - positions[j][1];
      const dz = positions[i][2] - positions[j][2];
      const dvx = velocities[i][0] - velocities[j][0];
      const dvy = velocities[i][1] - velocities[j][1];
      const dvz = velocities[i][2] - velocities[j][2];

      const distSq = dx * dx + dy * dy + dz * dz;
      const dist = Math.sqrt(distSq);
      const h = distSq - rSq;
      const dh = 2.0 * (dx * dvx + dy * dvy + dz * dvz);
      const margin = dh + alpha * h;

      if (dist < minSep) minSep = dist;
      if (h < minH) minH = h;
      if (margin < minMargin) minMargin = margin;
      if (h >= -1e-4) safePairs += 1;
    }
  }

  return {
    min_separation_m: roundTo(minSep, 3),
    min_barrier_h: roundTo(minH, 3),
    min_cbf_margin: roundTo(minMargin, 3),
    safe_pairs_pct: roundTo((safePairs / Math.max(1, totalPairs)) * 100.0, 2),
    total_pairs: totalPairs,
  };
}

/**
 * Multi-rotor hover / cruise battery endurance profile accounting for induced +
 * parasitic cubic drag, headwind airspeed, and GPS-denied UWB/VIO avionics draw.
 */
export function evaluateBatteryEndurance(
  groundSpeedMps: number,
  batterySocPct: number,
  uwbVioActive: boolean,
  headwindMps = 0.0,
): EndurancePoint {
  const safeGround = Math.max(0.0, groundSpeedMps);
  const airspeed = Math.max(0.0, safeGround + headwindMps);
  const propulsionW =
    HOVER_POWER_W * (1.0 + 0.0022 * airspeed * airspeed) + 0.045 * airspeed * airspeed * airspeed;
  const avionicsW = AVIONICS_BASE_W + (uwbVioActive ? UWB_FALLBACK_EXTRA_W : 0.0);
  const powerW = propulsionW + avionicsW;

  const clampedSoc = Math.max(0.0, Math.min(100.0, batterySocPct));
  const remainingWh = BATTERY_CAPACITY_WH * (clampedSoc / 100.0);
  const enduranceMin = (remainingWh / Math.max(1.0, powerW)) * 60.0;
  const rangeKm = (safeGround * enduranceMin * 60.0) / 1000.0;
  const whPerKm = rangeKm > 1e-4 ? remainingWh / rangeKm : 0.0;

  return {
    ground_speed_mps: roundTo(safeGround, 2),
    airspeed_mps: roundTo(airspeed, 2),
    power_watts: roundTo(powerW, 2),
    remaining_wh: roundTo(remainingWh, 2),
    endurance_min: roundTo(enduranceMin, 2),
    range_km: roundTo(rangeKm, 3),
    wh_per_km: roundTo(whPerKm, 2),
  };
}
