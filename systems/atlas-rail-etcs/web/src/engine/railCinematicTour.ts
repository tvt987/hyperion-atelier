import type { RailActivityPhaseId } from './railActivityDirector';

export type RailTourStopId =
  | 'viaduct-bullet'
  | 'engineer-console'
  | 'drone-portal'
  | 'corridor-panorama';

export interface RailTourStopSpec {
  readonly id: RailTourStopId;
  readonly index: 1 | 2 | 3 | 4;
  readonly durationSec: number;
  readonly suggestedPhase: RailActivityPhaseId;
  readonly camPos: readonly [number, number, number];
  readonly camLook: readonly [number, number, number];
  readonly driftPos: readonly [number, number, number];
  readonly driftLook: readonly [number, number, number];
  readonly trackLeadTrainWeight: number;
  readonly trackDroneWeight: number;
}

export const RAIL_TOUR_STOPS: readonly RailTourStopSpec[] = [
  {
    // Stop 1: Gotthard Viaduct & Frecciarossa Bullet Train
    id: 'viaduct-bullet',
    index: 1,
    durationSec: 6.2,
    suggestedPhase: 'cruise',
    camPos: [-27.5, 9.2, 36.0],
    camLook: [4.5, 4.0, -2.35],
    driftPos: [4.8, 0.9, -2.2],
    driftLook: [3.2, 0.35, 0.4],
    trackLeadTrainWeight: 0.24,
    trackDroneWeight: 0.0,
  },
  {
    // Stop 2: SBB Chief Signalling Engineer & Illuminated ETCS Console (open +Z face framed with viaduct backdrop)
    id: 'engineer-console',
    index: 2,
    durationSec: 6.2,
    suggestedPhase: 'balise-handover',
    camPos: [-23.1, 7.65, 42.3],
    camLook: [-18.1, 6.72, 36.75],
    driftPos: [0.85, 0.24, -0.45],
    driftLook: [0.18, 0.08, 0.12],
    trackLeadTrainWeight: 0.0,
    trackDroneWeight: 0.0,
  },
  {
    // Stop 3: Alpine Inspection Heli-Drone & Gotthard Tunnel Portal
    id: 'drone-portal',
    index: 3,
    durationSec: 6.4,
    suggestedPhase: 'auto-brake',
    camPos: [5.5, 13.4, 24.5],
    camLook: [36.5, 6.4, 1.2],
    driftPos: [3.6, 1.1, -2.4],
    driftLook: [2.4, 0.45, -0.6],
    trackLeadTrainWeight: 0.0,
    trackDroneWeight: 0.38,
  },
  {
    // Stop 4: Full Swiss Corridor Panorama (6-arch viaduct, glacial gorge river, 25kV substation & alpine massif)
    id: 'corridor-panorama',
    index: 4,
    durationSec: 6.6,
    suggestedPhase: 'clear-block',
    camPos: [-56.0, 38.0, 66.0],
    camLook: [4.0, 2.0, -4.5],
    driftPos: [9.0, -2.4, -5.0],
    driftLook: [5.5, 0.6, 1.0],
    trackLeadTrainWeight: 0.08,
    trackDroneWeight: 0.0,
  },
] as const;

export interface RailTourState {
  active: boolean;
  stopIndex: number;
  stopElapsedSec: number;
  totalElapsedSec: number;
}

export interface RailTourCameraTarget {
  posX: number;
  posY: number;
  posZ: number;
  lookX: number;
  lookY: number;
  lookZ: number;
}

export interface RailTourStepResult {
  readonly stop: RailTourStopSpec;
  readonly stopChanged: boolean;
}

export const MAX_TOUR_DT_SEC = 0.05;

export function clampTourDt(rawDtSec: number): number {
  if (!Number.isFinite(rawDtSec) || rawDtSec <= 0) {
    return 0;
  }
  return Math.min(rawDtSec, MAX_TOUR_DT_SEC);
}

export function createInitialRailTourState(active = false, stopIndex = 0): RailTourState {
  const safeIndex = ((Math.floor(stopIndex) % RAIL_TOUR_STOPS.length) + RAIL_TOUR_STOPS.length) % RAIL_TOUR_STOPS.length;
  return {
    active,
    stopIndex: safeIndex,
    stopElapsedSec: 0,
    totalElapsedSec: 0,
  };
}

export function getRailTourStop(stopIndex: number): RailTourStopSpec {
  const len = RAIL_TOUR_STOPS.length;
  const idx = ((Math.floor(stopIndex) % len) + len) % len;
  return RAIL_TOUR_STOPS[idx];
}

export function advanceRailTourStopInPlace(state: RailTourState): RailTourStopSpec {
  state.stopIndex = (state.stopIndex + 1) % RAIL_TOUR_STOPS.length;
  state.stopElapsedSec = 0;
  return RAIL_TOUR_STOPS[state.stopIndex];
}

export function stepRailTourInPlace(
  state: RailTourState,
  rawDtSec: number,
  reducedMotion = false,
): RailTourStepResult {
  const dt = clampTourDt(rawDtSec);
  const current = getRailTourStop(state.stopIndex);
  if (!state.active || dt <= 0) {
    return { stop: current, stopChanged: false };
  }

  const speedScale = reducedMotion ? 0.5 : 1.0;
  state.totalElapsedSec += dt * speedScale;
  state.stopElapsedSec += dt;

  if (state.stopElapsedSec >= current.durationSec) {
    const next = advanceRailTourStopInPlace(state);
    return { stop: next, stopChanged: true };
  }

  return { stop: current, stopChanged: false };
}

function smoothstep01(t: number): number {
  const c = t < 0 ? 0 : t > 1 ? 1 : t;
  return c * c * (3 - 2 * c);
}

/**
 * Computes eased guided-tour camera coordinates in place with ZERO heap allocations!
 */
export function evaluateRailTourCamera(
  state: RailTourState,
  leadTrainX: number,
  droneX: number,
  droneY: number,
  droneZ: number,
  out: RailTourCameraTarget,
): RailTourCameraTarget {
  const stop = getRailTourStop(state.stopIndex);
  const progress = stop.durationSec > 0 ? state.stopElapsedSec / stop.durationSec : 0;
  // Smooth ease-in-out sweep across the duration of each stop (-0.5 .. +0.5)
  const eased = smoothstep01(progress) - 0.5;
  const microSway = Math.sin(progress * Math.PI) * 0.25;

  let px = stop.camPos[0] + stop.driftPos[0] * eased;
  let py = stop.camPos[1] + stop.driftPos[1] * microSway;
  let pz = stop.camPos[2] + stop.driftPos[2] * eased;

  let lx = stop.camLook[0] + stop.driftLook[0] * eased;
  let ly = stop.camLook[1] + stop.driftLook[1] * microSway;
  let lz = stop.camLook[2] + stop.driftLook[2] * eased;

  if (stop.trackLeadTrainWeight > 0 && Number.isFinite(leadTrainX)) {
    const clampedLeadX = Math.max(-44, Math.min(34, leadTrainX));
    lx += (clampedLeadX - lx) * stop.trackLeadTrainWeight;
    px += (clampedLeadX - stop.camLook[0]) * (stop.trackLeadTrainWeight * 0.45);
  }

  if (stop.trackDroneWeight > 0 && Number.isFinite(droneX) && Number.isFinite(droneY) && Number.isFinite(droneZ)) {
    lx += (droneX - lx) * stop.trackDroneWeight;
    ly += (Math.max(5.0, Math.min(13.0, droneY - 1.2)) - ly) * (stop.trackDroneWeight * 0.6);
    lz += (droneZ - lz) * (stop.trackDroneWeight * 0.5);
  }

  out.posX = px;
  out.posY = py;
  out.posZ = pz;
  out.lookX = lx;
  out.lookY = ly;
  out.lookZ = lz;
  return out;
}
