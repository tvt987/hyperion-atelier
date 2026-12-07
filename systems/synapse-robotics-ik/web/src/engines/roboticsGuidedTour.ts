/**
 * Synapse Robotics IK — Wave 21C 4-Stop Guided Cinematic Camera Tour Engine
 *
 * Provides C2 quintic smoothstep spherical/target camera choreography across
 * 4 bespoke Lights-Out ISO-5 cleanroom workcell viewpoints:
 *   01 6-DOF Cobot Wrist & End-Effector
 *   02 Autonomous AMR Shuttle & Vision Inspection Gantry
 *   03 Conveyor & ISO-15066 Laser Curtain Pillars
 *   04 Full Lights-Out Cleanroom Workcell Overview
 *
 * Zero-allocation in-place stepping for 60 FPS rAF loops; cancels gracefully
 * on manual pointer drag, wheel zoom, or manual camera preset selection.
 */

import type { RoboticsActivityPhaseId } from './roboticsActivityDirector';

export type GuidedTourStopId =
  | 'wrist_effector'
  | 'amr_vision_gantry'
  | 'conveyor_curtain'
  | 'workcell_overview';

export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

export interface GuidedTourStopSpec {
  readonly id: GuidedTourStopId;
  readonly index: number;
  readonly code: '01' | '02' | '03' | '04';
  readonly linkedPhase: RoboticsActivityPhaseId;
  readonly glideDurationSec: number;
  readonly dwellDurationSec: number;
  readonly useDynamicTcp: boolean;
  readonly pos: readonly [number, number, number];
  readonly target: readonly [number, number, number];
}

export const ROBOTICS_GUIDED_TOUR_STOPS: readonly GuidedTourStopSpec[] = [
  {
    id: 'wrist_effector',
    index: 0,
    code: '01',
    linkedPhase: 'six_dof_pick',
    glideDurationSec: 0.65,
    dwellDurationSec: 5.0,
    useDynamicTcp: true,
    pos: [0.48, 0.22, 0.54],
    target: [-0.02, -0.02, -0.04],
  },
  {
    id: 'amr_vision_gantry',
    index: 1,
    code: '02',
    linkedPhase: 'conveyor_feed',
    glideDurationSec: 1.65,
    dwellDurationSec: 5.2,
    useDynamicTcp: false,
    pos: [1.30, 0.70, 0.26],
    target: [0.36, 0.28, -0.70],
  },
  {
    id: 'conveyor_curtain',
    index: 2,
    code: '03',
    linkedPhase: 'iso_safe_guard',
    glideDurationSec: 1.65,
    dwellDurationSec: 5.2,
    useDynamicTcp: false,
    pos: [1.62, 0.62, 0.94],
    target: [0.68, 0.22, -0.18],
  },
  {
    id: 'workcell_overview',
    index: 3,
    code: '04',
    linkedPhase: 'qc_pass',
    glideDurationSec: 1.75,
    dwellDurationSec: 5.6,
    useDynamicTcp: false,
    pos: [1.62, 0.94, 1.54],
    target: [0.30, 0.30, -0.14],
  },
] as const;

export interface GuidedTourState {
  active: boolean;
  stopIndex: number;
  stage: 'glide' | 'dwell';
  stageElapsedSec: number;
  fromPos: Vec3Like;
  fromTarget: Vec3Like;
  destPos: Vec3Like;
  destTarget: Vec3Like;
  loop: boolean;
}

export interface GuidedTourStepResult {
  readonly active: boolean;
  readonly stopChanged: boolean;
  readonly stop: GuidedTourStopSpec;
  readonly glideProgress: number;
}

function clampUnit(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return value <= 0 ? 0 : value >= 1 ? 1 : value;
}

function clampRange(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return value < min ? min : value > max ? max : value;
}

/**
 * C2-continuous quintic smoothstep: zero 1st & 2nd derivatives at u = 0 and u = 1.
 * Ensures cinema-grade ease-in/ease-out with zero acceleration jerk.
 */
export function smoothstepC2(rawU: number): number {
  const u = clampUnit(rawU);
  return u * u * u * (u * (u * 6 - 15) + 10);
}

/** Wraps an azimuth angle delta into [-PI, PI] for shortest spherical orbit path. */
export function normalizeAngleDelta(deltaRad: number): number {
  let d = deltaRad;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function resolveTourStopPoseInPlace(
  stop: GuidedTourStopSpec,
  tcpWorldThree: Vec3Like,
  outPos: Vec3Like,
  outTarget: Vec3Like
): void {
  if (stop.useDynamicTcp) {
    const cx = clampRange(tcpWorldThree.x, 0.14, 0.78);
    const cy = clampRange(tcpWorldThree.y, 0.24, 0.72);
    const cz = clampRange(tcpWorldThree.z, -0.45, 0.45);
    outPos.x = cx + stop.pos[0];
    outPos.y = clampRange(cy + stop.pos[1], 0.48, 0.96);
    outPos.z = cz + stop.pos[2];
    outTarget.x = cx + stop.target[0];
    outTarget.y = clampRange(cy + stop.target[1], 0.22, 0.58);
    outTarget.z = cz + stop.target[2];
    return;
  }
  outPos.x = stop.pos[0];
  outPos.y = stop.pos[1];
  outPos.z = stop.pos[2];
  outTarget.x = stop.target[0];
  outTarget.y = stop.target[1];
  outTarget.z = stop.target[2];
}

/**
 * Smoothly blends camera target (Cartesian C2) and camera-to-target offset
 * (Spherical radius/azimuth/polar C2) into pre-allocated output vectors.
 */
export function interpolateSphericalCameraPoseInPlace(
  fromPos: Vec3Like,
  fromTarget: Vec3Like,
  toPos: Vec3Like,
  toTarget: Vec3Like,
  rawU: number,
  outPos: Vec3Like,
  outTarget: Vec3Like
): void {
  const s = smoothstepC2(rawU);

  const tx = fromTarget.x + (toTarget.x - fromTarget.x) * s;
  const ty = fromTarget.y + (toTarget.y - fromTarget.y) * s;
  const tz = fromTarget.z + (toTarget.z - fromTarget.z) * s;
  outTarget.x = tx;
  outTarget.y = ty;
  outTarget.z = tz;

  const fdx = fromPos.x - fromTarget.x;
  const fdy = fromPos.y - fromTarget.y;
  const fdz = fromPos.z - fromTarget.z;
  const r0 = Math.max(0.15, Math.hypot(fdx, fdy, fdz));
  const theta0 = Math.atan2(fdx, fdz);
  const phi0 = Math.acos(clampRange(fdy / r0, -0.999, 0.999));

  const tdx = toPos.x - toTarget.x;
  const tdy = toPos.y - toTarget.y;
  const tdz = toPos.z - toTarget.z;
  const r1 = Math.max(0.15, Math.hypot(tdx, tdy, tdz));
  const theta1 = Math.atan2(tdx, tdz);
  const phi1 = Math.acos(clampRange(tdy / r1, -0.999, 0.999));

  const r = r0 + (r1 - r0) * s;
  const theta = theta0 + normalizeAngleDelta(theta1 - theta0) * s;
  const phi = clampRange(phi0 + (phi1 - phi0) * s, 0.08, Math.PI * 0.485);
  const sinPhi = Math.sin(phi);

  outPos.x = tx + r * sinPhi * Math.sin(theta);
  outPos.y = ty + r * Math.cos(phi);
  outPos.z = tz + r * sinPhi * Math.cos(theta);
}

export function createInitialGuidedTourState(loop = true): GuidedTourState {
  const overview = ROBOTICS_GUIDED_TOUR_STOPS[3];
  return {
    active: false,
    stopIndex: 0,
    stage: 'glide',
    stageElapsedSec: 0,
    fromPos: { x: overview.pos[0], y: overview.pos[1], z: overview.pos[2] },
    fromTarget: { x: overview.target[0], y: overview.target[1], z: overview.target[2] },
    destPos: { x: overview.pos[0], y: overview.pos[1], z: overview.pos[2] },
    destTarget: { x: overview.target[0], y: overview.target[1], z: overview.target[2] },
    loop,
  };
}

export function startGuidedTourInPlace(
  state: GuidedTourState,
  currentPos: Vec3Like,
  currentTarget: Vec3Like,
  tcpWorldThree: Vec3Like,
  stopIndex = 0
): GuidedTourStopSpec {
  const safeIdx =
    ((Math.floor(stopIndex) % ROBOTICS_GUIDED_TOUR_STOPS.length) +
      ROBOTICS_GUIDED_TOUR_STOPS.length) %
    ROBOTICS_GUIDED_TOUR_STOPS.length;
  const stop = ROBOTICS_GUIDED_TOUR_STOPS[safeIdx];

  state.active = true;
  state.stopIndex = safeIdx;
  state.stage = 'glide';
  state.stageElapsedSec = 0;
  state.fromPos.x = currentPos.x;
  state.fromPos.y = currentPos.y;
  state.fromPos.z = currentPos.z;
  state.fromTarget.x = currentTarget.x;
  state.fromTarget.y = currentTarget.y;
  state.fromTarget.z = currentTarget.z;
  resolveTourStopPoseInPlace(stop, tcpWorldThree, state.destPos, state.destTarget);
  return stop;
}

export function cancelGuidedTourInPlace(state: GuidedTourState): boolean {
  if (!state.active) return false;
  state.active = false;
  state.stageElapsedSec = 0;
  return true;
}

/**
 * Advances the guided tour state in-place with clamped dt <= 0.05s.
 * Mutates `outPos` and `outTarget` directly when active (zero allocations).
 */
export function stepGuidedTourInPlace(
  state: GuidedTourState,
  rawDt: number,
  tcpWorldThree: Vec3Like,
  outPos: Vec3Like,
  outTarget: Vec3Like
): GuidedTourStepResult {
  const currentStop = ROBOTICS_GUIDED_TOUR_STOPS[state.stopIndex] ?? ROBOTICS_GUIDED_TOUR_STOPS[0];
  if (!state.active) {
    return { active: false, stopChanged: false, stop: currentStop, glideProgress: 0 };
  }

  const dt = !Number.isFinite(rawDt) || rawDt <= 0 ? 0 : rawDt > 0.05 ? 0.05 : rawDt;
  state.stageElapsedSec += dt;

  // Keep dynamic TCP viewpoint subtly refreshed during glide/dwell
  if (currentStop.useDynamicTcp) {
    resolveTourStopPoseInPlace(currentStop, tcpWorldThree, state.destPos, state.destTarget);
  }

  if (state.stage === 'glide') {
    const u = clampUnit(state.stageElapsedSec / Math.max(0.2, currentStop.glideDurationSec));
    interpolateSphericalCameraPoseInPlace(
      state.fromPos,
      state.fromTarget,
      state.destPos,
      state.destTarget,
      u,
      outPos,
      outTarget
    );
    if (u >= 1) {
      state.stage = 'dwell';
      state.stageElapsedSec = 0;
    }
    return { active: true, stopChanged: false, stop: currentStop, glideProgress: u };
  }

  // Dwell stage: gentle micro-orbit drift around target so camera feels alive
  const dwellAlpha = clampUnit(state.stageElapsedSec / Math.max(0.5, currentStop.dwellDurationSec));
  const microOrbitYaw = Math.sin(dwellAlpha * Math.PI) * 0.055;
  const dx = state.destPos.x - state.destTarget.x;
  const dz = state.destPos.z - state.destTarget.z;
  const cosY = Math.cos(microOrbitYaw);
  const sinY = Math.sin(microOrbitYaw);

  outTarget.x = state.destTarget.x;
  outTarget.y = state.destTarget.y;
  outTarget.z = state.destTarget.z;
  outPos.x = state.destTarget.x + dx * cosY - dz * sinY;
  outPos.y = state.destPos.y;
  outPos.z = state.destTarget.z + dx * sinY + dz * cosY;

  if (state.stageElapsedSec >= currentStop.dwellDurationSec) {
    const nextIdx = state.stopIndex + 1;
    if (nextIdx >= ROBOTICS_GUIDED_TOUR_STOPS.length && !state.loop) {
      state.active = false;
      state.stageElapsedSec = 0;
      return { active: false, stopChanged: false, stop: currentStop, glideProgress: 1 };
    }
    const nextStop = startGuidedTourInPlace(
      state,
      outPos,
      outTarget,
      tcpWorldThree,
      nextIdx % ROBOTICS_GUIDED_TOUR_STOPS.length
    );
    return { active: true, stopChanged: true, stop: nextStop, glideProgress: 0 };
  }

  return { active: true, stopChanged: false, stop: currentStop, glideProgress: 1 };
}
