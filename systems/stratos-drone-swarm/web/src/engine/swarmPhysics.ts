import {
  buildConsensusSummary,
  initConsensusState,
  stepConsensusRound,
  type ConsensusEngineState,
} from './consensus';
import {
  assignFormationSlotsHungarian,
  computeAlgebraicConnectivityLambda2,
  evaluateBatteryEndurance,
  evaluateCbfBarrierMargins,
} from './swarmAnalytics';
import type {
  ConsensusRole,
  DroneState,
  FormationType,
  InjectJammingRequest,
  InjectJammingResponse,
  SwarmAnalyticsSummary,
  SwarmSimulationRequest,
  SwarmSimulationResponse,
  TelemetryStep,
} from './types';
import { evaluateUwbSlamNetwork, roundTo, type Tuple3 } from './uwbSlam';

export const ENGINE_VERSION = '3.0.0';
export const BATTERY_CAPACITY_WH = 222.0;
export const HOVER_POWER_W = 248.0;
export const AVIONICS_BASE_W = 28.0;
export const UWB_FALLBACK_EXTRA_W = 14.0;
export const FLOOR_ALTITUDE_M = 8.0;
export const ORCA_TIME_HORIZON_S = 2.4;
export const ORCA_NEIGHBOR_DIST_M = 18.0;
export const MAX_ACCEL_MPS2 = 14.0;
export const GOLDEN_ANGLE = 2.399963229728653;

export const DEFAULT_SIM_REQUEST: SwarmSimulationRequest = {
  drone_count: 32,
  formation: 'v_wedge',
  steps: 48,
  dt: 0.15,
  safety_radius_m: 4.2,
  max_speed_mps: 14.0,
  uwb_range_m: 46.0,
  jamming: {
    enabled: true,
    center: { x: 12.0, y: 38.0, z: 4.0 },
    radius_m: 26.0,
    power_dbm: 44.0,
    activation_step: 12,
  },
  byzantine_count: 2,
  seed: 51042,
};

export class DeterministicRng {
  private state: number;

  constructor(seed: number) {
    this.state = seed >>> 0;
  }

  nextFloat(): number {
    this.state = (Math.imul(1664525, this.state) + 1013904223) >>> 0;
    return this.state / 4294967296.0;
  }

  nextSigned(): number {
    return this.nextFloat() * 2.0 - 1.0;
  }
}

function vecSub(a: Tuple3, b: Tuple3): Tuple3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function vecAdd(a: Tuple3, b: Tuple3): Tuple3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

function vecScale(a: Tuple3, s: number): Tuple3 {
  return [a[0] * s, a[1] * s, a[2] * s];
}

function vecDot(a: Tuple3, b: Tuple3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function vecNorm(a: Tuple3): number {
  return Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]);
}

function clampVec(a: Tuple3, maxLen: number): Tuple3 {
  const n = vecNorm(a);
  if (n <= maxLen || n <= 1e-9) {
    return a;
  }
  const s = maxLen / n;
  return [a[0] * s, a[1] * s, a[2] * s];
}

export function generateFormationSlots(
  formation: FormationType,
  droneCount: number,
  timeS = 0.0
): Tuple3[] {
  const slots: Tuple3[] = [];

  if (formation === 'v_wedge') {
    for (let i = 0; i < droneCount; i++) {
      if (i === 0) {
        slots.push([0.0, 44.0, -34.0]);
        continue;
      }
      const tier = Math.floor((i - 1) / 2) + 1;
      const side = i % 2 === 1 ? -1.0 : 1.0;
      const wingSpan = 8.4;
      const sweepBack = 6.8;
      const layer = tier <= 12 ? 0 : 1;
      const effTier = layer === 0 ? tier : tier - 12;
      const x = side * effTier * wingSpan * (layer === 1 ? 0.78 : 1.0);
      const z = -34.0 + effTier * sweepBack + layer * 16.0;
      const y = 44.0 - (effTier % 3) * 3.2 + layer * 8.5;
      slots.push([roundTo(x, 3), roundTo(y, 3), roundTo(z, 3)]);
    }
  } else if (formation === 'geodesic_dome') {
    const radius = 44.0 + Math.max(0, droneCount - 32) * 0.25;
    const baseY = 20.0;
    for (let i = 0; i < droneCount; i++) {
      const t = (i + 0.5) / droneCount;
      const sinElev = 0.2 + 0.78 * t;
      const cosElev = Math.sqrt(Math.max(0.01, 1.0 - sinElev * sinElev));
      const theta = i * GOLDEN_ANGLE + timeS * 0.08;
      const x = radius * cosElev * Math.cos(theta);
      const z = radius * cosElev * Math.sin(theta);
      const y = baseY + radius * sinElev;
      slots.push([roundTo(x, 3), roundTo(y, 3), roundTo(z, 3)]);
    }
  } else if (formation === 'search_grid') {
    const cols = Math.ceil(Math.sqrt(droneCount));
    const rows = Math.ceil(droneCount / cols);
    const spacing = 12.5;
    for (let i = 0; i < droneCount; i++) {
      const r = Math.floor(i / cols);
      const c = i % cols;
      const x = (c - (cols - 1) / 2.0) * spacing;
      const z = (r - (rows - 1) / 2.0) * spacing;
      const y = 36.0 + ((r + c) % 2 === 0 ? 7.0 : 0.0);
      slots.push([roundTo(x, 3), roundTo(y, 3), roundTo(z, 3)]);
    }
  } else {
    const innerCount = Math.floor(droneCount / 2);
    const outerCount = droneCount - innerCount;
    for (let i = 0; i < droneCount; i++) {
      let angle: number;
      let r: number;
      let y: number;
      if (i < innerCount) {
        angle = (2.0 * Math.PI * i) / Math.max(1, innerCount) + timeS * 0.22;
        r = 34.0;
        y = 34.0 + 2.5 * Math.sin(angle * 2.0);
      } else {
        const idx = i - innerCount;
        angle = (2.0 * Math.PI * idx) / Math.max(1, outerCount) - timeS * 0.16;
        r = 52.0;
        y = 46.0 + 2.5 * Math.cos(angle * 2.0);
      }
      const x = r * Math.cos(angle);
      const z = r * Math.sin(angle);
      slots.push([roundTo(x, 3), roundTo(y, 3), roundTo(z, 3)]);
    }
  }

  return slots;
}

export function adjustSlotAroundJamming(
  slot: Tuple3,
  jamEnabled: boolean,
  jamCenter: Tuple3,
  jamRadiusM: number
): Tuple3 {
  if (!jamEnabled) {
    return slot;
  }
  const diff = vecSub(slot, jamCenter);
  const dist = vecNorm(diff);
  const clearance = jamRadiusM + 6.5;
  if (dist >= clearance) {
    return slot;
  }
  const direction: Tuple3 =
    dist < 1e-4 ? [0.0, 0.75, 0.66] : [diff[0] / dist, diff[1] / dist, diff[2] / dist];
  return [
    jamCenter[0] + direction[0] * clearance,
    Math.max(FLOOR_ALTITUDE_M + 6.0, jamCenter[1] + Math.max(direction[1], 0.25) * clearance),
    jamCenter[2] + direction[2] * clearance,
  ];
}

export function computeOrcaVelocity3d(
  idx: number,
  positions: readonly Tuple3[],
  velocities: readonly Tuple3[],
  vPref: Tuple3,
  quarantined: readonly boolean[],
  safetyRadiusM: number,
  maxSpeedMps: number,
  dt: number
): { velocity: Tuple3; adjusted: boolean } {
  const pi = positions[idx];
  const vi = velocities[idx];
  const rComb = safetyRadiusM * 1.15;
  let vNew: Tuple3 = vPref;
  let adjusted = false;

  const planes: Array<[Tuple3, Tuple3]> = [];

  for (let j = 0; j < positions.length; j++) {
    if (j === idx) continue;
    const pRel = vecSub(positions[j], pi);
    const distSq = vecDot(pRel, pRel);
    if (distSq > ORCA_NEIGHBOR_DIST_M * ORCA_NEIGHBOR_DIST_M) continue;

    const dist = Math.sqrt(Math.max(1e-8, distSq));
    const vRel = vecSub(vi, velocities[j]);
    const invTau = 1.0 / ORCA_TIME_HORIZON_S;

    let n: Tuple3;
    let u: Tuple3;

    if (dist > rComb) {
      const w = vecSub(vRel, vecScale(pRel, invTau));
      const wLen = vecNorm(w);
      const unitP = vecScale(pRel, 1.0 / dist);
      const dotWp = vecDot(w, unitP);
      const cutoffR = rComb * invTau;

      if (dotWp < 0.0 && dotWp * dotWp > wLen * wLen * (1.0 - (rComb / dist) ** 2)) {
        n = wLen > 1e-6 ? vecScale(w, 1.0 / wLen) : vecScale(unitP, -1.0);
        u = vecScale(n, cutoffR - wLen);
      } else {
        const perp = vecSub(w, vecScale(unitP, dotWp));
        const perpLen = vecNorm(perp);
        const legDir: Tuple3 =
          perpLen > 1e-6
            ? vecScale(perp, 1.0 / perpLen)
            : Math.abs(unitP[1]) < 0.9
              ? [0.0, 1.0, 0.0]
              : [1.0, 0.0, 0.0];
        const sinA = Math.min(0.99, rComb / dist);
        const cosA = Math.sqrt(Math.max(1e-6, 1.0 - sinA * sinA));
        const rawN = vecAdd(vecScale(legDir, cosA), vecScale(unitP, -sinA));
        const nLen = vecNorm(rawN);
        n = vecScale(rawN, 1.0 / Math.max(1e-6, nLen));
        const proj = vecDot(vRel, n);
        if (proj < 0.0) {
          u = vecScale(n, -proj + 0.15);
        } else {
          continue;
        }
      }
    } else {
      const invDt = 1.0 / Math.max(dt, 0.05);
      n = vecScale(pRel, -1.0 / dist);
      const penetrationV = (rComb - dist) * invDt + 1.8;
      u = vecScale(n, penetrationV);
    }

    const responsibility = quarantined[j] ? 1.0 : 0.52;
    const planePoint = vecAdd(vi, vecScale(u, responsibility));
    planes.push([planePoint, n]);
  }

  for (let pass = 0; pass < 2; pass++) {
    for (const [planePoint, normal] of planes) {
      const signedDist = vecDot(vecSub(vNew, planePoint), normal);
      if (signedDist < 0.0) {
        vNew = vecAdd(vNew, vecScale(normal, -signedDist + 0.05));
        adjusted = true;
      }
    }
  }

  return { velocity: clampVec(vNew, maxSpeedMps), adjusted };
}

export function computeQuadrotorPowerWatts(speedMps: number, uwbFallback: boolean): number {
  const propulsion =
    HOVER_POWER_W * (1.0 + 0.0022 * speedMps * speedMps) + 0.045 * Math.pow(speedMps, 3);
  const avionics = AVIONICS_BASE_W + (uwbFallback ? UWB_FALLBACK_EXTRA_W : 0.0);
  return propulsion + avionics;
}

export function selectByzantineIndices(droneCount: number, byzantineCount: number): Set<number> {
  const byz = new Set<number>();
  if (byzantineCount > 0) {
    const stride = Math.max(2, Math.floor(droneCount / (byzantineCount + 1)));
    for (let k = 0; k < byzantineCount; k++) {
      let idx = ((k + 1) * stride) % droneCount;
      while (byz.has(idx)) {
        idx = (idx + 1) % droneCount;
      }
      byz.add(idx);
    }
  }
  return byz;
}

export function runSwarmSimulation(
  reqInput: Partial<SwarmSimulationRequest> = {}
): SwarmSimulationResponse {
  const req: SwarmSimulationRequest = {
    ...DEFAULT_SIM_REQUEST,
    ...reqInput,
    jamming: {
      ...DEFAULT_SIM_REQUEST.jamming,
      ...(reqInput.jamming ?? {}),
      center: {
        ...DEFAULT_SIM_REQUEST.jamming.center,
        ...(reqInput.jamming?.center ?? {}),
      },
    },
  };

  const rng = new DeterministicRng(req.seed);
  const n = req.drone_count;
  const droneIds = Array.from({ length: n }, (_, i) => `UAV-${String(i + 1).padStart(2, '0')}`);
  const byzantineIndices = selectByzantineIndices(n, req.byzantine_count);
  if (req.forced_byzantine_indices && req.forced_byzantine_indices.length > 0) {
    for (const idx of req.forced_byzantine_indices) {
      if (idx >= 0 && idx < n) {
        byzantineIndices.add(idx);
      }
    }
  }

  const initCols = Math.ceil(Math.sqrt(n));
  let positions: Tuple3[] = [];
  let velocities: Tuple3[] = [];
  const batteryWh: number[] = [];

  for (let i = 0; i < n; i++) {
    const r = Math.floor(i / initCols);
    const c = i % initCols;
    const px = (c - (initCols - 1) / 2.0) * 11.0 + rng.nextSigned() * 1.4;
    const pz = -56.0 + r * 11.0 + rng.nextSigned() * 1.4;
    const py = 24.0 + ((r + c) % 3) * 4.5 + rng.nextFloat() * 1.5;
    positions.push([px, py, pz]);
    velocities.push([rng.nextSigned() * 1.2, 0.2, 2.5 + rng.nextFloat() * 1.0]);
    batteryWh.push(BATTERY_CAPACITY_WH * (0.94 + 0.05 * rng.nextFloat()));
  }

  const consensusState: ConsensusEngineState = initConsensusState(n, byzantineIndices);
  const jamCenter: Tuple3 = [req.jamming.center.x, req.jamming.center.y, req.jamming.center.z];

  const telemetry: TelemetryStep[] = [];
  let minSepOverall = 999.0;
  let totalOrcaInterventions = 0;

  let lastRoles: ConsensusRole[] = Array(n).fill('FOLLOWER');
  let lastOrcaFlags: boolean[] = Array(n).fill(false);
  let lastPowerW: number[] = Array(n).fill(HOVER_POWER_W + AVIONICS_BASE_W);
  let lastTargets: Tuple3[] = generateFormationSlots(req.formation, n, 0.0);

  for (let step = 0; step < req.steps; step++) {
    const timeS = roundTo((step + 1) * req.dt, 3);
    const jamActive = req.jamming.enabled && step >= req.jamming.activation_step;

    const rawTargets = generateFormationSlots(req.formation, n, timeS);
    const targets = rawTargets.map((slot) =>
      adjustSlotAroundJamming(slot, jamActive, jamCenter, req.jamming.radius_m)
    );
    lastTargets = targets;

    const slamEval = evaluateUwbSlamNetwork(
      positions,
      droneIds,
      consensusState.quarantined,
      req.uwb_range_m,
      jamActive,
      jamCenter,
      req.jamming.radius_m,
      req.jamming.power_dbm
    );
    const locMetrics = slamEval.metrics;
    const jammedFlags = locMetrics.map((m) => m.is_jammed);
    const batteryPcts = batteryWh.map((b) => (b / BATTERY_CAPACITY_WH) * 100.0);
    const stepNoise = Array.from({ length: n }, () => rng.nextSigned());

    const roundRes = stepConsensusRound(
      consensusState,
      step + 1,
      droneIds,
      jammedFlags,
      byzantineIndices,
      batteryPcts,
      jamActive,
      stepNoise
    );

    const nextVelocities: Tuple3[] = [];
    const orcaFlags: boolean[] = [];
    let stepOrcaCount = 0;

    for (let i = 0; i < n; i++) {
      const pi = positions[i];
      const vi = velocities[i];
      const ti = targets[i];

      const toTarget = vecSub(ti, pi);
      const distT = vecNorm(toTarget);
      const vForm: Tuple3 =
        distT > 1e-4
          ? vecScale(toTarget, Math.min(req.max_speed_mps, distT * 0.92) / distT)
          : [0.0, 0.0, 0.0];

      let cohSum: Tuple3 = [0.0, 0.0, 0.0];
      let alignSum: Tuple3 = [0.0, 0.0, 0.0];
      let sepSum: Tuple3 = [0.0, 0.0, 0.0];
      let neighCount = 0;

      for (let j = 0; j < n; j++) {
        if (j === i) continue;
        const diff = vecSub(positions[j], pi);
        const d = vecNorm(diff);
        if (d < 17.0 && d > 1e-4) {
          neighCount += 1;
          cohSum = vecAdd(cohSum, positions[j]);
          alignSum = vecAdd(alignSum, velocities[j]);
          if (d < req.safety_radius_m * 1.9) {
            const pushStrength = ((req.safety_radius_m * 1.9 - d) / d) * 3.1;
            sepSum = vecSub(sepSum, vecScale(diff, pushStrength));
          }
        }
      }

      let vCoh: Tuple3 = [0.0, 0.0, 0.0];
      let vAlign: Tuple3 = [0.0, 0.0, 0.0];
      if (neighCount > 0) {
        const invC = 1.0 / neighCount;
        const centroid = vecScale(cohSum, invC);
        vCoh = vecScale(vecSub(centroid, pi), 0.14);
        vAlign = vecScale(vecScale(alignSum, invC), 0.22);
      }

      let vJamAvoid: Tuple3 = [0.0, 0.0, 0.0];
      if (jamActive) {
        const fromJam = vecSub(pi, jamCenter);
        const dJam = vecNorm(fromJam);
        const guardR = req.jamming.radius_m * 1.18;
        if (dJam < guardR) {
          const unitOut: Tuple3 = dJam > 1e-4 ? vecScale(fromJam, 1.0 / dJam) : [0.0, 1.0, 0.0];
          const rawTan: Tuple3 = [-unitOut[2], 0.35, unitOut[0]];
          const tNorm = Math.max(1e-4, vecNorm(rawTan));
          const tangent = vecScale(rawTan, 1.0 / tNorm);
          const urgency = (guardR - dJam) / Math.max(guardR, 1.0);
          vJamAvoid = vecAdd(
            vecScale(unitOut, 11.5 * urgency + 3.5),
            vecScale(tangent, 5.5 * urgency + 1.8)
          );
        }
      }

      let vPref = vecAdd(vecAdd(vForm, vCoh), vecAdd(vAlign, sepSum));
      vPref = vecAdd(vPref, vJamAvoid);

      if (consensusState.quarantined[i]) {
        const holdTarget: Tuple3 = [pi[0] * 1.02, Math.max(16.0, pi[1] - 0.5), pi[2] * 1.02];
        vPref = clampVec(vecSub(holdTarget, pi), 4.5);
      }

      vPref = clampVec(vPref, req.max_speed_mps);

      const orcaRes = computeOrcaVelocity3d(
        i,
        positions,
        velocities,
        vPref,
        consensusState.quarantined,
        req.safety_radius_m,
        req.max_speed_mps,
        req.dt
      );
      if (orcaRes.adjusted) {
        stepOrcaCount += 1;
      }

      const dv = clampVec(vecSub(orcaRes.velocity, vi), MAX_ACCEL_MPS2 * req.dt);
      const vCmd = clampVec(vecAdd(vi, dv), req.max_speed_mps);

      nextVelocities.push(vCmd);
      orcaFlags.push(orcaRes.adjusted);
    }

    const nextPositions: Tuple3[] = [];
    const powerList: number[] = [];
    for (let i = 0; i < n; i++) {
      const vCmd = nextVelocities[i];
      const nx = positions[i][0] + vCmd[0] * req.dt;
      const ny = Math.max(FLOOR_ALTITUDE_M, positions[i][1] + vCmd[1] * req.dt);
      const nz = positions[i][2] + vCmd[2] * req.dt;
      nextPositions.push([nx, ny, nz]);

      const spd = vecNorm(vCmd);
      const pwr = computeQuadrotorPowerWatts(spd, locMetrics[i].nav_mode === 'UWB_SLAM_FALLBACK');
      powerList.push(pwr);
      batteryWh[i] = Math.max(0.0, batteryWh[i] - (pwr * req.dt) / 3600.0);
    }

    const hardMin = req.safety_radius_m * 0.96;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const diff = vecSub(nextPositions[j], nextPositions[i]);
        const d = vecNorm(diff);
        if (d < hardMin) {
          const nVec: Tuple3 = d < 1e-5 ? [1.0, 0.0, 0.0] : vecScale(diff, 1.0 / d);
          const shift = 0.5 * (hardMin - d + 0.05);
          const piNew = vecSub(nextPositions[i], vecScale(nVec, shift));
          const pjNew = vecAdd(nextPositions[j], vecScale(nVec, shift));
          nextPositions[i] = [piNew[0], Math.max(FLOOR_ALTITUDE_M, piNew[1]), piNew[2]];
          nextPositions[j] = [pjNew[0], Math.max(FLOOR_ALTITUDE_M, pjNew[1]), pjNew[2]];
          stepOrcaCount += 1;
        }
      }
    }

    positions = nextPositions;
    velocities = nextVelocities;
    totalOrcaInterventions += stepOrcaCount;

    let minSepStep = 999.0;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const d = vecNorm(vecSub(positions[j], positions[i]));
        if (d < minSepStep) minSepStep = d;
      }
    }
    minSepOverall = Math.min(minSepOverall, minSepStep);

    let formErrSum = 0.0;
    let activeCnt = 0;
    let gpsSum = 0.0;
    let uwbSum = 0.0;
    let fallbackCnt = 0;
    let isolatedCnt = 0;
    let batPctSum = 0.0;
    let minEndurance = 9999.0;

    for (let i = 0; i < n; i++) {
      if (!consensusState.quarantined[i]) {
        formErrSum += vecNorm(vecSub(positions[i], targets[i]));
        gpsSum += locMetrics[i].gps_rmse_cm;
        uwbSum += locMetrics[i].uwb_rmse_cm;
        activeCnt += 1;
      } else {
        isolatedCnt += 1;
      }
      if (locMetrics[i].nav_mode === 'UWB_SLAM_FALLBACK') {
        fallbackCnt += 1;
      }
      batPctSum += (batteryWh[i] / BATTERY_CAPACITY_WH) * 100.0;
      const endMin = (batteryWh[i] / Math.max(1.0, powerList[i])) * 60.0;
      if (endMin < minEndurance) minEndurance = endMin;
    }

    const denomActive = Math.max(1, activeCnt);
    telemetry.push({
      step: step + 1,
      time_s: timeS,
      jamming_active: jamActive,
      min_separation_m: roundTo(minSepStep, 3),
      safety_envelope_m: req.safety_radius_m,
      mean_formation_error_m: roundTo(formErrSum / denomActive, 3),
      orca_interventions: stepOrcaCount,
      gps_rmse_cm: roundTo(gpsSum / denomActive, 2),
      uwb_slam_rmse_cm: roundTo(uwbSum / denomActive, 2),
      uwb_fallback_count: fallbackCnt,
      avg_battery_pct: roundTo(batPctSum / n, 3),
      min_endurance_min: roundTo(minEndurance, 2),
      consensus_quorum_pct: roundTo((roundRes.quorumVotes / n) * 100.0, 2),
      isolated_nodes: isolatedCnt,
      leader_id: droneIds[consensusState.leaderIdx],
      consensus_term: consensusState.term,
    });

    lastRoles = roundRes.roles;
    lastOrcaFlags = orcaFlags;
    lastPowerW = powerList;
  }

  const finalJam = req.jamming.enabled && req.steps - 1 >= req.jamming.activation_step;
  const finalSlam = evaluateUwbSlamNetwork(
    positions,
    droneIds,
    consensusState.quarantined,
    req.uwb_range_m,
    finalJam,
    jamCenter,
    req.jamming.radius_m,
    req.jamming.power_dbm
  );

  const droneStates: DroneState[] = [];
  for (let i = 0; i < n; i++) {
    let minNeigh = 999.0;
    for (let j = 0; j < n; j++) {
      if (j === i) continue;
      const d = vecNorm(vecSub(positions[j], positions[i]));
      if (d < minNeigh) minNeigh = d;
    }
    const spd = vecNorm(velocities[i]);
    const batPct = (batteryWh[i] / BATTERY_CAPACITY_WH) * 100.0;
    const endMin = (batteryWh[i] / Math.max(1.0, lastPowerW[i])) * 60.0;
    const m = finalSlam.metrics[i];
    droneStates.push({
      id: droneIds[i],
      index: i,
      position: {
        x: roundTo(positions[i][0], 3),
        y: roundTo(positions[i][1], 3),
        z: roundTo(positions[i][2], 3),
      },
      velocity: {
        x: roundTo(velocities[i][0], 3),
        y: roundTo(velocities[i][1], 3),
        z: roundTo(velocities[i][2], 3),
      },
      target_slot: {
        x: roundTo(lastTargets[i][0], 3),
        y: roundTo(lastTargets[i][1], 3),
        z: roundTo(lastTargets[i][2], 3),
      },
      speed_mps: roundTo(spd, 3),
      min_neighbor_dist_m: roundTo(minNeigh, 3),
      orca_adjusted: lastOrcaFlags[i],
      nav_mode: m.nav_mode,
      gps_rmse_cm: m.gps_rmse_cm,
      uwb_rmse_cm: m.uwb_rmse_cm,
      uwb_links: m.uwb_links,
      jam_js_db: m.jam_js_db,
      battery_pct: roundTo(batPct, 2),
      power_watts: roundTo(lastPowerW[i], 1),
      endurance_min: roundTo(endMin, 1),
      role: lastRoles[i],
      is_byzantine: byzantineIndices.has(i),
      is_jammed: m.is_jammed,
      uwb_residual_m: consensusState.uwbResidualsM[i],
      trust_score: consensusState.trustScores[i],
    });
  }

  const finalJammedFlags = finalSlam.metrics.map((m) => m.is_jammed);
  const consensusSummary = buildConsensusSummary(consensusState, droneIds, finalJammedFlags);
  const finalStep = telemetry[telemetry.length - 1];
  const uwbGain = roundTo(finalStep.gps_rmse_cm / Math.max(1.0, finalStep.uwb_slam_rmse_cm), 2);

  // Wave 11 shared analytics: Algebraic Connectivity lambda_2, Hungarian cost, CBF barrier & endurance
  const idToIdx = new Map<string, number>();
  for (let i = 0; i < n; i++) idToIdx.set(droneIds[i], i);
  const healthyEdges: Array<[number, number]> = [];
  const activeIndices: number[] = [];
  const activeMap = new Map<number, number>();
  for (let i = 0; i < n; i++) {
    if (!consensusState.quarantined[i]) {
      activeMap.set(i, activeIndices.length);
      activeIndices.push(i);
    }
  }
  for (const lk of finalSlam.links) {
    if (!lk.healthy) continue;
    const u = idToIdx.get(lk.source_id);
    const v = idToIdx.get(lk.target_id);
    if (u === undefined || v === undefined) continue;
    const au = activeMap.get(u);
    const av = activeMap.get(v);
    if (au !== undefined && av !== undefined) {
      healthyEdges.push([au, av]);
    }
  }
  const graphConn = computeAlgebraicConnectivityLambda2(activeIndices.length, healthyEdges);
  const hungarianSummary = assignFormationSlotsHungarian(positions, lastTargets);
  const cbfSummary = evaluateCbfBarrierMargins(positions, velocities, req.safety_radius_m);
  const hoverEnd = evaluateBatteryEndurance(0.0, finalStep.avg_battery_pct, finalJam);
  const cruiseEnd = evaluateBatteryEndurance(10.0, finalStep.avg_battery_pct, finalJam);

  const analytics: SwarmAnalyticsSummary = {
    algebraic_connectivity_lambda2: graphConn.lambda2,
    mesh_connected: graphConn.connected,
    avg_uwb_degree: graphConn.avg_degree,
    hungarian_total_cost_m: hungarianSummary.hungarian_total_cost_m,
    naive_assignment_cost_m: hungarianSummary.naive_total_cost_m,
    hungarian_savings_pct: hungarianSummary.savings_pct,
    cbf_min_barrier_h: cbfSummary.min_barrier_h,
    cbf_safe_pairs_pct: cbfSummary.safe_pairs_pct,
    hover_endurance_min: hoverEnd.endurance_min,
    cruise_endurance_min: cruiseEnd.endurance_min,
    cruise_range_km: cruiseEnd.range_km,
  };

  return {
    engine_version: ENGINE_VERSION,
    formation: req.formation,
    drone_count: n,
    steps_executed: req.steps,
    dt: req.dt,
    seed: req.seed,
    safety_radius_m: req.safety_radius_m,
    collision_free: minSepOverall >= req.safety_radius_m * 0.85,
    min_separation_overall_m: roundTo(minSepOverall, 3),
    total_orca_interventions: totalOrcaInterventions,
    final_formation_error_m: finalStep.mean_formation_error_m,
    gps_rmse_final_cm: finalStep.gps_rmse_cm,
    uwb_slam_rmse_final_cm: finalStep.uwb_slam_rmse_cm,
    uwb_improvement_ratio: uwbGain,
    avg_battery_pct: roundTo(finalStep.avg_battery_pct, 2),
    fleet_endurance_min: roundTo(finalStep.min_endurance_min, 1),
    analytics,
    uwb_covariance: finalSlam.covariance,
    consensus: consensusSummary,
    drones: droneStates,
    uwb_links: finalSlam.links,
    telemetry,
  };
}

export function runJammingInjection(req: InjectJammingRequest): InjectJammingResponse {
  const baseRes = runSwarmSimulation({
    drone_count: req.drone_count,
    formation: req.formation,
    steps: req.steps,
    safety_radius_m: req.safety_radius_m,
    jamming: {
      enabled: false,
      center: req.jamming_center,
      radius_m: req.jamming_radius_m,
      power_dbm: req.jamming_power_dbm,
      activation_step: 0,
    },
    byzantine_count: 0,
    seed: req.seed,
  });

  const jamRes = runSwarmSimulation({
    drone_count: req.drone_count,
    formation: req.formation,
    steps: req.steps,
    safety_radius_m: req.safety_radius_m,
    jamming: {
      enabled: true,
      center: req.jamming_center,
      radius_m: req.jamming_radius_m,
      power_dbm: req.jamming_power_dbm,
      activation_step: Math.max(4, Math.floor(req.steps / 4)),
    },
    byzantine_count: req.byzantine_count,
    seed: req.seed,
  });

  const quarantinedIds = jamRes.drones
    .filter((d) => d.role === 'QUARANTINED')
    .map((d) => d.id);
  const fallbackCount = jamRes.drones.filter((d) => d.nav_mode === 'UWB_SLAM_FALLBACK').length;
  const gainX = roundTo(
    jamRes.gps_rmse_final_cm / Math.max(1.0, jamRes.uwb_slam_rmse_final_cm),
    2
  );

  return {
    formation: req.formation,
    drone_count: req.drone_count,
    jamming_center: req.jamming_center,
    jamming_radius_m: req.jamming_radius_m,
    jamming_power_dbm: req.jamming_power_dbm,
    baseline_min_separation_m: baseRes.min_separation_overall_m,
    jammed_min_separation_m: jamRes.min_separation_overall_m,
    collision_free_under_jamming: jamRes.collision_free,
    orca_reroute_interventions: jamRes.total_orca_interventions,
    baseline_gps_rmse_cm: baseRes.gps_rmse_final_cm,
    jammed_gps_rmse_cm: jamRes.gps_rmse_final_cm,
    jammed_uwb_slam_rmse_cm: jamRes.uwb_slam_rmse_final_cm,
    localization_resilience_gain_x: gainX,
    drones_in_uwb_fallback: fallbackCount,
    quarantined_byzantine_ids: quarantinedIds,
    leader_failover_occurred: jamRes.consensus.term > 1,
    active_leader_id: jamRes.consensus.leader_id,
    consensus_term: jamRes.consensus.term,
    quorum_safe: jamRes.consensus.quorum_safe,
    uwb_covariance: jamRes.uwb_covariance,
    telemetry: jamRes.telemetry,
  };
}
