import type { ClusterActivityPhaseId } from "./clusterActivityDirector";

export type GuidedTourStopId =
  | "sre-console"
  | "pod-crane"
  | "worker-evict"
  | "hall-overview";

export type Vec3Tuple = readonly [number, number, number];
export type MutableVec3Tuple = [number, number, number];

export interface GuidedTourStop {
  readonly id: GuidedTourStopId;
  readonly index: number;
  readonly pos: Vec3Tuple;
  readonly target: Vec3Tuple;
  readonly syncedPhase: ClusterActivityPhaseId;
  readonly glideSeconds: number;
  readonly dwellSeconds: number;
}

export const GUIDED_TOUR_STOPS: readonly GuidedTourStop[] = [
  {
    id: "sre-console",
    index: 0,
    pos: [2.65, 2.58, 8.25],
    target: [3.35, 1.62, 1.95],
    syncedPhase: "binpack",
    glideSeconds: 0.9,
    dwellSeconds: 4.8,
  },
  {
    id: "pod-crane",
    index: 1,
    pos: [-1.85, 4.75, 8.85],
    target: [-1.35, 2.95, 0.7],
    syncedPhase: "binpack",
    glideSeconds: 1.5,
    dwellSeconds: 4.8,
  },
  {
    id: "worker-evict",
    index: 2,
    pos: [-4.45, 3.18, 7.85],
    target: [-2.35, 2.25, 0.05],
    syncedPhase: "evict",
    glideSeconds: 1.55,
    dwellSeconds: 4.8,
  },
  {
    id: "hall-overview",
    index: 3,
    pos: [0.0, 4.95, 14.35],
    target: [0.0, 2.32, -0.1],
    syncedPhase: "optimal",
    glideSeconds: 1.65,
    dwellSeconds: 5.2,
  },
] as const;

export interface GuidedTourState {
  readonly active: boolean;
  readonly stopIndex: number;
  readonly stage: "idle" | "gliding" | "dwelling";
  readonly elapsedInStage: number;
  readonly fromPos: Vec3Tuple;
  readonly fromTarget: Vec3Tuple;
}

export interface SphericalOffset {
  readonly radius: number;
  readonly theta: number;
  readonly phi: number;
}

export interface GuidedTourStepResult {
  readonly state: GuidedTourState;
  readonly stopChanged: boolean;
  readonly currentStop: GuidedTourStop;
}

const MIN_PHI = 0.08;
const MAX_PHI = Math.PI * 0.49;

export function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

/**
 * C2-continuous quintic smootherstep: s(t) = 6t^5 - 15t^4 + 10t^3.
 * Both 1st derivative (velocity) and 2nd derivative (acceleration) are 0 at t=0 and t=1.
 */
export function smootherstepC2(t: number): number {
  const x = clamp01(t);
  return x * x * x * (x * (x * 6 - 15) + 10);
}

export function wrapDeltaAngle(deltaRad: number): number {
  let d = deltaRad;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function cartesianToSphericalOffset(
  pos: Vec3Tuple,
  target: Vec3Tuple
): SphericalOffset {
  const dx = pos[0] - target[0];
  const dy = pos[1] - target[1];
  const dz = pos[2] - target[2];
  const radius = Math.max(0.1, Math.hypot(dx, dy, dz));
  const cosPhi = Math.max(-1, Math.min(1, dy / radius));
  const phi = Math.max(MIN_PHI, Math.min(MAX_PHI, Math.acos(cosPhi)));
  const theta = Math.atan2(dx, dz);
  return { radius, theta, phi };
}

export function sphericalOffsetToCartesian(
  spherical: SphericalOffset,
  target: Vec3Tuple,
  outPos: MutableVec3Tuple
): void {
  const sinPhi = Math.sin(spherical.phi);
  outPos[0] = target[0] + spherical.radius * sinPhi * Math.sin(spherical.theta);
  outPos[1] = target[1] + spherical.radius * Math.cos(spherical.phi);
  outPos[2] = target[2] + spherical.radius * sinPhi * Math.cos(spherical.theta);
}

export function getGuidedTourStop(index: number): GuidedTourStop {
  const len = GUIDED_TOUR_STOPS.length;
  const safe = ((Math.floor(index) % len) + len) % len;
  return GUIDED_TOUR_STOPS[safe];
}

export function createGuidedTourState(): GuidedTourState {
  const first = GUIDED_TOUR_STOPS[0];
  return {
    active: false,
    stopIndex: 0,
    stage: "idle",
    elapsedInStage: 0,
    fromPos: first.pos,
    fromTarget: first.target,
  };
}

export function startGuidedTour(
  currentCamPos: Vec3Tuple,
  currentTarget: Vec3Tuple,
  startStopIndex = 0
): GuidedTourState {
  const stop = getGuidedTourStop(startStopIndex);
  return {
    active: true,
    stopIndex: stop.index,
    stage: "gliding",
    elapsedInStage: 0,
    fromPos: [currentCamPos[0], currentCamPos[1], currentCamPos[2]],
    fromTarget: [currentTarget[0], currentTarget[1], currentTarget[2]],
  };
}

export function jumpGuidedTourToStop(
  state: GuidedTourState,
  currentCamPos: Vec3Tuple,
  currentTarget: Vec3Tuple,
  nextStopIndex: number
): GuidedTourState {
  const stop = getGuidedTourStop(nextStopIndex);
  return {
    ...state,
    active: true,
    stopIndex: stop.index,
    stage: "gliding",
    elapsedInStage: 0,
    fromPos: [currentCamPos[0], currentCamPos[1], currentCamPos[2]],
    fromTarget: [currentTarget[0], currentTarget[1], currentTarget[2]],
  };
}

export function cancelGuidedTour(state: GuidedTourState): GuidedTourState {
  if (!state.active && state.stage === "idle") {
    return state;
  }
  return {
    ...state,
    active: false,
    stage: "idle",
    elapsedInStage: 0,
  };
}

export function stepGuidedTour(
  state: GuidedTourState,
  rawDt: number,
  isPlaying = true
): GuidedTourStepResult {
  const curStop = getGuidedTourStop(state.stopIndex);
  if (!state.active || !isPlaying) {
    return { state, stopChanged: false, currentStop: curStop };
  }

  // C2 smootherstep is analytic and bounded in [0, 1], so wall-clock steps up to 1.5s
  // keep glides on schedule even on heavily loaded software WebGL renderers.
  const dt = Number.isFinite(rawDt) && rawDt > 0 ? Math.min(rawDt, 1.5) : 0;
  if (dt === 0) {
    return { state, stopChanged: false, currentStop: curStop };
  }

  const nextElapsed = state.elapsedInStage + dt;

  if (state.stage === "gliding") {
    if (nextElapsed >= curStop.glideSeconds) {
      return {
        state: {
          ...state,
          stage: "dwelling",
          elapsedInStage: nextElapsed - curStop.glideSeconds,
        },
        stopChanged: false,
        currentStop: curStop,
      };
    }
    return {
      state: {
        ...state,
        elapsedInStage: nextElapsed,
      },
      stopChanged: false,
      currentStop: curStop,
    };
  }

  // Dwelling stage -> auto-advance smoothly to next stop
  if (nextElapsed >= curStop.dwellSeconds) {
    const nextStop = getGuidedTourStop(state.stopIndex + 1);
    return {
      state: {
        active: true,
        stopIndex: nextStop.index,
        stage: "gliding",
        elapsedInStage: 0,
        fromPos: curStop.pos,
        fromTarget: curStop.target,
      },
      stopChanged: true,
      currentStop: nextStop,
    };
  }

  return {
    state: {
      ...state,
      elapsedInStage: nextElapsed,
    },
    stopChanged: false,
    currentStop: curStop,
  };
}

/**
 * Evaluates current camera position & target via C2 smoothstep spherical-offset
 * interpolation with subtle steadicam breathing drift during dwell.
 * Writes into caller-owned tuples to maintain 0 per-frame heap allocations.
 */
export function evaluateGuidedTourPose(
  state: GuidedTourState,
  outPos: MutableVec3Tuple,
  outTarget: MutableVec3Tuple,
  reducedMotion = false
): void {
  const stop = getGuidedTourStop(state.stopIndex);

  if (!state.active || state.stage === "idle") {
    outPos[0] = stop.pos[0];
    outPos[1] = stop.pos[1];
    outPos[2] = stop.pos[2];
    outTarget[0] = stop.target[0];
    outTarget[1] = stop.target[1];
    outTarget[2] = stop.target[2];
    return;
  }

  if (state.stage === "gliding") {
    const u = reducedMotion
      ? 1
      : smootherstepC2(state.elapsedInStage / Math.max(0.05, stop.glideSeconds));

    // C2 target glide
    outTarget[0] = state.fromTarget[0] + (stop.target[0] - state.fromTarget[0]) * u;
    outTarget[1] = state.fromTarget[1] + (stop.target[1] - state.fromTarget[1]) * u;
    outTarget[2] = state.fromTarget[2] + (stop.target[2] - state.fromTarget[2]) * u;

    // C2 spherical offset arc (shortest azimuthal path)
    const sFrom = cartesianToSphericalOffset(state.fromPos, state.fromTarget);
    const sTo = cartesianToSphericalOffset(stop.pos, stop.target);
    const dTheta = wrapDeltaAngle(sTo.theta - sFrom.theta);

    const radius = sFrom.radius + (sTo.radius - sFrom.radius) * u;
    const theta = sFrom.theta + dTheta * u;
    const phi = Math.max(
      MIN_PHI,
      Math.min(MAX_PHI, sFrom.phi + (sTo.phi - sFrom.phi) * u)
    );

    sphericalOffsetToCartesian({ radius, theta, phi }, outTarget, outPos);
    return;
  }

  // Dwelling stage: gentle zero-jerk steadicam orbital breathing
  outTarget[0] = stop.target[0];
  outTarget[1] = stop.target[1];
  outTarget[2] = stop.target[2];

  if (reducedMotion) {
    outPos[0] = stop.pos[0];
    outPos[1] = stop.pos[1];
    outPos[2] = stop.pos[2];
    return;
  }

  const dwellPhase = clamp01(state.elapsedInStage / Math.max(0.1, stop.dwellSeconds));
  // Smooth bell window so drift starts & ends at 0 velocity (seamless next glide!)
  const bell = Math.sin(dwellPhase * Math.PI);
  const sStop = cartesianToSphericalOffset(stop.pos, stop.target);
  const thetaDrift = Math.sin(dwellPhase * Math.PI * 2) * 0.045 * bell;
  const phiDrift = Math.sin(dwellPhase * Math.PI) * -0.015;

  sphericalOffsetToCartesian(
    {
      radius: sStop.radius,
      theta: sStop.theta + thetaDrift,
      phi: Math.max(MIN_PHI, Math.min(MAX_PHI, sStop.phi + phiDrift)),
    },
    outTarget,
    outPos
  );
}
