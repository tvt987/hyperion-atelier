/**
 * Deterministic Wave 21B 4-Stop Guided Cinematic Camera Tour Engine
 * for PyroTwin Sierra Nevada Wildfire GIS Theater.
 *
 * Glides smoothly across context-authentic non-human suppression & telemetry actors:
 *   1. Mobile Doppler Fire-Weather Radar Rig & Autonomous Fire-Line Dozer on Command Ridge
 *   2. DC-10 VLAT Airtanker Retardant Drop
 *   3. Bell-412 Recon Chopper IR LiDAR
 *   4. Full Sierra Canyon Basin
 *
 * Pure TypeScript (zero DOM/WebGL side effects, zero per-frame allocations)
 * for direct Vitest kinematic verification.
 */

import {
  clampDirectorDt,
  type WildfireActivityPhaseId,
  type WildfireChoreographyFrame,
} from './wildfireActivityDirector';

export type GuidedTourStopId =
  | 'command_post'
  | 'airtanker_drop'
  | 'heli_lidar'
  | 'canyon_basin';

export interface GuidedTourStopSpec {
  readonly id: GuidedTourStopId;
  readonly index: 1 | 2 | 3 | 4;
  readonly dwellSec: number;
  readonly recommendedPhase: WildfireActivityPhaseId;
}

export const GUIDED_TOUR_STOPS: readonly GuidedTourStopSpec[] = [
  { id: 'command_post', index: 1, dwellSec: 6.0, recommendedPhase: 'recon' },
  { id: 'airtanker_drop', index: 2, dwellSec: 6.5, recommendedPhase: 'airtanker' },
  { id: 'heli_lidar', index: 3, dwellSec: 6.0, recommendedPhase: 'recon' },
  { id: 'canyon_basin', index: 4, dwellSec: 6.5, recommendedPhase: 'wind_gust' },
] as const;

export interface GuidedTourState {
  active: boolean;
  stopIndex: number;
  stopElapsedSec: number;
  totalElapsedSec: number;
  completedLoops: number;
}

export interface GuidedTourContext {
  readonly commandPostXZ: readonly [number, number];
  readonly slopeDeg: number;
  readonly terrainHalfSize: number;
  readonly sampleElevation: (x: number, z: number, slopeDeg: number) => number;
}

export interface GuidedTourCameraSample {
  stopId: GuidedTourStopId;
  stopIndex: number;
  posX: number;
  posY: number;
  posZ: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  dampingSpeed: number;
}

export function createGuidedTourState(active = false, initialStopIndex = 0): GuidedTourState {
  const clamped = ((initialStopIndex % GUIDED_TOUR_STOPS.length) + GUIDED_TOUR_STOPS.length) % GUIDED_TOUR_STOPS.length;
  return {
    active,
    stopIndex: clamped,
    stopElapsedSec: 0,
    totalElapsedSec: 0,
    completedLoops: 0,
  };
}

export function getGuidedTourStopSpec(stopIndex: number): GuidedTourStopSpec {
  const clamped = ((stopIndex % GUIDED_TOUR_STOPS.length) + GUIDED_TOUR_STOPS.length) % GUIDED_TOUR_STOPS.length;
  return GUIDED_TOUR_STOPS[clamped];
}

export function startGuidedTour(state: GuidedTourState, stopIndex = 0): GuidedTourState {
  const clamped = ((stopIndex % GUIDED_TOUR_STOPS.length) + GUIDED_TOUR_STOPS.length) % GUIDED_TOUR_STOPS.length;
  return {
    ...state,
    active: true,
    stopIndex: clamped,
    stopElapsedSec: 0,
  };
}

export function stopGuidedTour(state: GuidedTourState): GuidedTourState {
  if (!state.active) return state;
  return {
    ...state,
    active: false,
  };
}

export function selectGuidedTourStop(state: GuidedTourState, stopIndex: number): GuidedTourState {
  const clamped = ((stopIndex % GUIDED_TOUR_STOPS.length) + GUIDED_TOUR_STOPS.length) % GUIDED_TOUR_STOPS.length;
  return {
    ...state,
    active: true,
    stopIndex: clamped,
    stopElapsedSec: 0,
  };
}

export function createGuidedTourCameraBuffer(): GuidedTourCameraSample {
  return {
    stopId: 'command_post',
    stopIndex: 0,
    posX: -19.5,
    posY: 14.0,
    posZ: 32.8,
    targetX: -4.8,
    targetY: 9.0,
    targetZ: 24.6,
    dampingSpeed: 3.4,
  };
}

/**
 * Advances guided tour clocks in-place with strict dt clamping (zero per-frame GC allocs).
 * Returns true if the tour automatically transitioned to the next camera stop.
 */
export function stepGuidedTourInPlace(
  state: GuidedTourState,
  rawDtSec: number,
  isPlaying = true,
): boolean {
  if (!state.active || !isPlaying) {
    return false;
  }
  const dt = clampDirectorDt(rawDtSec);
  if (dt <= 0) {
    return false;
  }

  state.totalElapsedSec += dt;
  state.stopElapsedSec += dt;

  const spec = getGuidedTourStopSpec(state.stopIndex);
  if (state.stopElapsedSec >= spec.dwellSec) {
    state.stopElapsedSec = 0;
    const nextIndex = (state.stopIndex + 1) % GUIDED_TOUR_STOPS.length;
    if (nextIndex === 0) {
      state.completedLoops += 1;
    }
    state.stopIndex = nextIndex;
    return true;
  }
  return false;
}

function clampCoord(v: number, halfSize: number): number {
  const limit = halfSize - 2.5;
  return v < -limit ? -limit : v > limit ? limit : v;
}

/**
 * Evaluates desired camera position and look-at target for the active guided tour stop
 * directly into `out` (zero allocations), guaranteeing safe elevation above terrain.
 */
export function evaluateGuidedTourCamera(
  state: Readonly<GuidedTourState>,
  frame: Readonly<WildfireChoreographyFrame>,
  ctx: GuidedTourContext,
  out: GuidedTourCameraSample,
): GuidedTourCameraSample {
  const spec = getGuidedTourStopSpec(state.stopIndex);
  const st = state.stopElapsedSec;
  const phaseFrac = Math.min(1, st / Math.max(spec.dwellSec, 0.001));
  const sweep = (phaseFrac - 0.5) * 2.0; // [-1, 1] smooth cinematic lateral glide

  let posX = -43.0;
  let posY = 18.0;
  let posZ = 42.0;
  let targetX = 8.0;
  let targetY = 9.6;
  let targetZ = -9.0;
  let dampingSpeed = 3.2;

  if (spec.id === 'command_post') {
    // Stop 1: Mobile Doppler Radar Rig & Autonomous Fire-Line Dozer on Command Ridge + Aerial Uplinks
    const [cx, cz] = ctx.commandPostXZ;
    const gy = ctx.sampleElevation(cx, cz, ctx.slopeDeg);
    posX = cx - 16.2 - sweep * 2.4;
    posZ = cz + 11.4 + sweep * 1.4;
    posY = gy + 6.9 + Math.sin(phaseFrac * Math.PI) * 0.85;
    targetX = cx - 2.4;
    targetY = gy + 3.4;
    targetZ = cz - 3.6;
    dampingSpeed = 3.4;
  } else if (spec.id === 'airtanker_drop') {
    // Stop 2: DC-10 VLAT Airtanker Retardant Drop — dramatic 3/4 side-aft aerial tracking shot
    const ak = frame.airtanker;
    const speedLen = Math.hypot(ak.vx, ak.vz) || 1;
    const fx = ak.vx / speedLen;
    const fz = ak.vz / speedLen;
    // Right perpendicular of flight vector
    const rx = -fz;
    const rz = fx;
    const sideSign = sweep >= 0 ? 1 : -1;
    const sideOffset = 10.5 + Math.abs(sweep) * 3.5;

    posX = ak.x - fx * 15.5 + rx * sideSign * sideOffset * 0.65;
    posZ = ak.z - fz * 15.5 + rz * sideSign * sideOffset * 0.65;
    posY = ak.y + 4.4 + Math.sin(phaseFrac * Math.PI) * 1.2;

    targetX = ak.x + fx * 3.2;
    targetY = ak.y - 3.4;
    targetZ = ak.z + fz * 3.2;
    dampingSpeed = 4.2;
  } else if (spec.id === 'heli_lidar') {
    // Stop 3: Bell-412 Recon Chopper IR LiDAR — framing rotorcraft + volumetric LiDAR cone on fireline
    const hk = frame.helicopter;
    const speedLen = Math.hypot(hk.vx, hk.vz) || 1;
    const fx = hk.vx / speedLen;
    const fz = hk.vz / speedLen;
    const rx = -fz;
    const rz = fx;

    posX = hk.x - fx * 11.5 - rx * (10.5 + sweep * 3.0);
    posZ = hk.z - fz * 11.5 - rz * (10.5 + sweep * 3.0);
    posY = hk.y + 4.2 + Math.cos(phaseFrac * Math.PI) * 0.8;

    // Look midway between the Bell-412 fuselage and the illuminated LiDAR scan ring on the ridge
    targetX = hk.x * 0.58 + hk.lidarTargetX * 0.42;
    targetY = hk.y * 0.54 + hk.lidarTargetY * 0.46;
    targetZ = hk.z * 0.58 + hk.lidarTargetZ * 0.42;
    dampingSpeed = 3.8;
  } else {
    // Stop 4: Full Sierra Canyon Basin — wide elevated sweeping panorama across watershed & WUI
    const angle = -0.78 + sweep * 0.24;
    const radius = 64.0;
    posX = Math.sin(angle) * radius;
    posZ = Math.cos(angle) * radius;
    posY = 30.5 + Math.sin(phaseFrac * Math.PI) * 2.5;
    targetX = 4.5;
    targetY = 8.4;
    targetZ = -5.5;
    dampingSpeed = 2.8;
  }

  // Clamp camera inside canyon perimeter & enforce strict clearance above terrain floor
  const clampedX = clampCoord(posX, ctx.terrainHalfSize);
  const clampedZ = clampCoord(posZ, ctx.terrainHalfSize);
  const groundAtCam = ctx.sampleElevation(clampedX, clampedZ, ctx.slopeDeg);
  const safeY = Math.max(posY, groundAtCam + 4.5);

  out.stopId = spec.id;
  out.stopIndex = spec.index - 1;
  out.posX = clampedX;
  out.posY = safeY;
  out.posZ = clampedZ;
  out.targetX = targetX;
  out.targetY = targetY;
  out.targetZ = targetZ;
  out.dampingSpeed = dampingSpeed;
  return out;
}
