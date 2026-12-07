export type RailActivityPhaseId = 'cruise' | 'balise-handover' | 'auto-brake' | 'clear-block';

export type DroneScanMode = 'emerald' | 'amber' | 'crimson';

export type SignalGantryMode = 'aspect-green' | 'balise-handover' | 'ebi-alert' | 'clear-proceed';

export interface RailActivityPhaseSpec {
  readonly id: RailActivityPhaseId;
  readonly index: 1 | 2 | 3 | 4;
  readonly code: '01' | '02' | '03' | '04';
  readonly durationSec: number;
  readonly targetSpeedRatio: number;
  readonly ribbonAlertLevel: number;
  readonly ribbonLengthFactor: number;
  readonly brakingIntensity: number;
  readonly balisePulseRate: number;
  readonly signalColorHex: number;
  readonly droneScanMode: DroneScanMode;
  readonly droneBeamIntensity: number;
  readonly signalGantryMode: SignalGantryMode;
  readonly gantryAspectLabel: string;
  readonly gantrySubLabel: string;
  readonly consoleStatusCode: string;
}

export const RAIL_ACTIVITY_PHASES: readonly RailActivityPhaseSpec[] = [
  {
    id: 'cruise',
    index: 1,
    code: '01',
    durationSec: 7.5,
    targetSpeedRatio: 1.0,
    ribbonAlertLevel: 0.04,
    ribbonLengthFactor: 1.0,
    brakingIntensity: 0.08,
    balisePulseRate: 1.6,
    signalColorHex: 0x10b981,
    droneScanMode: 'amber',
    droneBeamIntensity: 0.56,
    signalGantryMode: 'aspect-green',
    gantryAspectLabel: '300 KM/H',
    gantrySubLabel: 'ETCS L3 · FS NOMINAL',
    consoleStatusCode: 'FS 300 KM/H · L3 NOMINAL',
  },
  {
    id: 'balise-handover',
    index: 2,
    code: '02',
    durationSec: 7.0,
    targetSpeedRatio: 0.88,
    ribbonAlertLevel: 0.44,
    ribbonLengthFactor: 1.12,
    brakingIntensity: 0.28,
    balisePulseRate: 4.5,
    signalColorHex: 0xf59e0b,
    droneScanMode: 'amber',
    droneBeamIntensity: 0.78,
    signalGantryMode: 'balise-handover',
    gantryAspectLabel: 'BG-764',
    gantrySubLabel: 'BALISE HANDOVER · PKT-15',
    consoleStatusCode: 'BG-764 HANDOVER · PKT-15 SYNC',
  },
  {
    id: 'auto-brake',
    index: 3,
    code: '03',
    durationSec: 6.5,
    targetSpeedRatio: 0.24,
    ribbonAlertLevel: 1.0,
    ribbonLengthFactor: 0.76,
    brakingIntensity: 1.0,
    balisePulseRate: 6.4,
    signalColorHex: 0xef4444,
    droneScanMode: 'crimson',
    droneBeamIntensity: 0.96,
    signalGantryMode: 'ebi-alert',
    gantryAspectLabel: '000 EBI',
    gantrySubLabel: 'EBI AUTO-BRAKE · 25KV REGEN',
    consoleStatusCode: 'ETCS-3 EBI · 25KV REGEN MAX',
  },
  {
    id: 'clear-block',
    index: 4,
    code: '04',
    durationSec: 7.0,
    targetSpeedRatio: 1.12,
    ribbonAlertLevel: 0.0,
    ribbonLengthFactor: 1.18,
    brakingIntensity: 0.0,
    balisePulseRate: 3.0,
    signalColorHex: 0x22c55e,
    droneScanMode: 'emerald',
    droneBeamIntensity: 0.72,
    signalGantryMode: 'clear-proceed',
    gantryAspectLabel: '320 MAX',
    gantrySubLabel: 'BLOCK CLEAR · MA EXTENDED',
    consoleStatusCode: 'BLOCK CLEAR · MA EXTENDED',
  },
] as const;

export const RAIL_PHASE_MAP: Readonly<Record<RailActivityPhaseId, RailActivityPhaseSpec>> = {
  cruise: RAIL_ACTIVITY_PHASES[0],
  'balise-handover': RAIL_ACTIVITY_PHASES[1],
  'auto-brake': RAIL_ACTIVITY_PHASES[2],
  'clear-block': RAIL_ACTIVITY_PHASES[3],
};

export interface RailDirectorState {
  phase: RailActivityPhaseId;
  autoCycle: boolean;
  phaseElapsedSec: number;
  totalElapsedSec: number;
  speedRatio: number;
  brakingIntensity: number;
  ribbonAlertLevel: number;
  ribbonLengthFactor: number;
  balisePulseEnergy: number;
  baliseWavePhase: number;
  droneOrbitAngle: number;
  droneBeamIntensity: number;
  gantryAlertBlend: number;
  gantryRfPulseBlend: number;
  gantryClearBlend: number;
  pantographCompliance: number;
  headlampIntensity: number;
}

export interface RailDirectorStepOptions {
  readonly paused?: boolean;
  readonly reducedMotion?: boolean;
  readonly leadTrainX?: number;
  readonly balisePositionsX?: readonly number[];
}

export interface DroneKinematicsSnapshot {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  roll: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  rotorSpinRad: number;
}

export const MAX_DIRECTOR_DT_SEC = 0.05;
export const CATENARY_CONTACT_WIRE_Y = 5.35;

export function clampDirectorDt(rawDtSec: number): number {
  if (!Number.isFinite(rawDtSec) || rawDtSec <= 0) {
    return 0;
  }
  return Math.min(rawDtSec, MAX_DIRECTOR_DT_SEC);
}

function damp(current: number, target: number, lambda: number, dt: number): number {
  const alpha = 1 - Math.exp(-Math.max(0, lambda) * Math.max(0, dt));
  return current + (target - current) * alpha;
}

export function getRailPhaseSpec(phase: RailActivityPhaseId): RailActivityPhaseSpec {
  return RAIL_PHASE_MAP[phase];
}

export function getNextRailPhase(phase: RailActivityPhaseId): RailActivityPhaseId {
  const idx = RAIL_ACTIVITY_PHASES.findIndex((p) => p.id === phase);
  const next = RAIL_ACTIVITY_PHASES[(idx + 1) % RAIL_ACTIVITY_PHASES.length];
  return next.id;
}

export function createInitialRailDirectorState(
  initialPhase: RailActivityPhaseId = 'cruise',
  autoCycle = false,
): RailDirectorState {
  const spec = getRailPhaseSpec(initialPhase);
  return {
    phase: initialPhase,
    autoCycle,
    phaseElapsedSec: 0,
    totalElapsedSec: 0,
    speedRatio: spec.targetSpeedRatio,
    brakingIntensity: spec.brakingIntensity,
    ribbonAlertLevel: spec.ribbonAlertLevel,
    ribbonLengthFactor: spec.ribbonLengthFactor,
    balisePulseEnergy: initialPhase === 'balise-handover' ? 0.9 : 0.25,
    baliseWavePhase: 0,
    droneOrbitAngle: 0.45,
    droneBeamIntensity: spec.droneBeamIntensity,
    gantryAlertBlend: initialPhase === 'auto-brake' ? 1.0 : 0.12,
    gantryRfPulseBlend: initialPhase === 'balise-handover' ? 1.0 : 0.58,
    gantryClearBlend: initialPhase === 'clear-block' ? 1.0 : 0.0,
    pantographCompliance: 0,
    headlampIntensity: initialPhase === 'auto-brake' ? 1.0 : 0.65,
  };
}

export function setRailDirectorPhase(
  state: RailDirectorState,
  phase: RailActivityPhaseId,
  keepAutoCycle = false,
): RailDirectorState {
  if (state.phase === phase && state.autoCycle === keepAutoCycle) {
    return state;
  }
  return {
    ...state,
    phase,
    autoCycle: keepAutoCycle,
    phaseElapsedSec: 0,
  };
}

export function setRailDirectorAutoCycle(
  state: RailDirectorState,
  autoCycle: boolean,
): RailDirectorState {
  return {
    ...state,
    autoCycle,
  };
}

export function computeBaliseProximity(
  trainX: number,
  balisePositionsX: readonly number[],
  triggerRadiusM = 6.5,
): number {
  if (!Number.isFinite(trainX) || balisePositionsX.length === 0 || triggerRadiusM <= 0) {
    return 0;
  }
  let best = 0;
  for (let i = 0; i < balisePositionsX.length; i++) {
    const dist = Math.abs(trainX - balisePositionsX[i]);
    if (dist < triggerRadiusM) {
      const normalized = 1 - dist / triggerRadiusM;
      const smooth = normalized * normalized * (3 - 2 * normalized);
      if (smooth > best) best = smooth;
    }
  }
  return best;
}

/**
 * Mutates RailDirectorState in place inside the 60 FPS loop (0 object allocations per frame!).
 * Returns the active phase id after stepping (so React UI can sync only when auto-cycle transitions).
 */
export function stepRailDirectorInPlace(
  state: RailDirectorState,
  rawDtSec: number,
  options: RailDirectorStepOptions = {},
): RailActivityPhaseId {
  const dt = clampDirectorDt(rawDtSec);
  if (dt <= 0) {
    return state.phase;
  }

  const motionScale = options.reducedMotion ? 0.3 : 1.0;
  const effDt = dt * motionScale;

  if (!options.paused) {
    state.totalElapsedSec += effDt;
    state.phaseElapsedSec += dt;

    const currentSpec = getRailPhaseSpec(state.phase);
    if (state.autoCycle && state.phaseElapsedSec >= currentSpec.durationSec) {
      state.phase = getNextRailPhase(state.phase);
      state.phaseElapsedSec = 0;
    }
  }

  const spec = getRailPhaseSpec(state.phase);
  state.speedRatio = damp(state.speedRatio, spec.targetSpeedRatio, 4.2, dt);
  state.brakingIntensity = damp(state.brakingIntensity, spec.brakingIntensity, 5.0, dt);
  state.ribbonAlertLevel = damp(state.ribbonAlertLevel, spec.ribbonAlertLevel, 5.2, dt);
  state.ribbonLengthFactor = damp(state.ribbonLengthFactor, spec.ribbonLengthFactor, 4.0, dt);
  state.droneBeamIntensity = damp(state.droneBeamIntensity, spec.droneBeamIntensity, 4.8, dt);

  const proximity =
    options.leadTrainX !== undefined && options.balisePositionsX
      ? computeBaliseProximity(options.leadTrainX, options.balisePositionsX, 8.5)
      : 0;
  const basePulse =
    state.phase === 'balise-handover'
      ? 0.88
      : state.phase === 'auto-brake'
        ? 0.95
        : state.phase === 'clear-block'
          ? 0.65
          : 0.28;
  const targetBaliseEnergy = Math.min(1, Math.max(basePulse, proximity));
  state.balisePulseEnergy = damp(state.balisePulseEnergy, targetBaliseEnergy, 6.5, dt);

  if (!options.paused) {
    state.baliseWavePhase = (state.baliseWavePhase + effDt * spec.balisePulseRate) % (Math.PI * 2);
    const orbitSpeed =
      state.phase === 'auto-brake' ? 0.82 : state.phase === 'balise-handover' ? 0.64 : 0.46;
    state.droneOrbitAngle = (state.droneOrbitAngle + effDt * orbitSpeed) % (Math.PI * 2);
  }

  const targetAlert =
    spec.signalGantryMode === 'ebi-alert'
      ? 1.0
      : spec.signalGantryMode === 'balise-handover'
        ? 0.52
        : spec.signalGantryMode === 'aspect-green'
          ? 0.14
          : 0.0;
  const targetRfPulse =
    spec.signalGantryMode === 'balise-handover'
      ? 1.0
      : spec.signalGantryMode === 'ebi-alert'
        ? 0.92
        : spec.signalGantryMode === 'aspect-green'
          ? 0.58
          : 0.72;
  const targetClear = spec.signalGantryMode === 'clear-proceed' ? 1.0 : 0.0;

  state.gantryAlertBlend = damp(state.gantryAlertBlend, targetAlert, 5.5, dt);
  state.gantryRfPulseBlend = damp(state.gantryRfPulseBlend, targetRfPulse, 5.5, dt);
  state.gantryClearBlend = damp(state.gantryClearBlend, targetClear, 5.5, dt);

  const targetHeadlamp =
    state.phase === 'auto-brake'
      ? 1.0
      : state.phase === 'balise-handover'
        ? 0.86
        : state.phase === 'clear-block'
          ? 0.82
          : 0.64;
  state.headlampIntensity = damp(state.headlampIntensity, targetHeadlamp, 4.5, dt);

  state.pantographCompliance =
    Math.sin(state.totalElapsedSec * (4.5 + state.speedRatio * 3.5)) *
    (0.035 + state.brakingIntensity * 0.025);

  return state.phase;
}

/**
 * Pure copy wrapper around stepRailDirectorInPlace for immutable React / unit-test inspection.
 */
export function stepRailDirectorState(
  state: RailDirectorState,
  rawDtSec: number,
  options: RailDirectorStepOptions = {},
): RailDirectorState {
  const next: RailDirectorState = { ...state };
  stepRailDirectorInPlace(next, rawDtSec, options);
  return next;
}

/**
 * Writes Alpine Catenary-Inspection Heli-Drone position, attitude, and thermal/LiDAR scan target
 * locked along the 25 kV catenary contact wire (y = 5.35 m) & Frecciarossa pantograph into `out` (0 allocations!).
 * Stays strictly clear of the SBB Signal Gantry cantilever truss (y <= 9.5 m) and GSM-R tower (z = +6.35 m).
 */
export function writeDroneKinematics(
  state: RailDirectorState,
  leadTrainX: number,
  out: DroneKinematicsSnapshot,
): DroneKinematicsSnapshot {
  const a = state.droneOrbitAngle;
  const t = state.totalElapsedSec;

  // Sweep cleanly above the 25 kV catenary wires on the west-central viaduct span (clear of x=6.75 gantry tower!)
  let centerX = -10.5;
  let radiusX = 9.5;
  let baseY = 10.95;
  let baseZ = 0.65;
  let radiusZ = 1.9;

  if (state.phase === 'balise-handover') {
    centerX = -6.5;
    radiusX = 7.5;
    baseY = 10.75;
    baseZ = 0.85;
    radiusZ = 1.7;
  } else if (state.phase === 'auto-brake') {
    const clampedLead = Math.max(-26, Math.min(26, leadTrainX + 0.32));
    centerX = clampedLead * 0.65 - 2.0;
    radiusX = 5.5;
    baseY = 11.05;
    baseZ = 0.95;
    radiusZ = 1.4;
  } else if (state.phase === 'clear-block') {
    centerX = -4.5;
    radiusX = 11.5;
    baseY = 11.35;
    baseZ = 0.55;
    radiusZ = 1.9;
  }

  const x = centerX + Math.sin(a) * radiusX;
  const z = Math.max(-2.6, Math.min(2.4, baseZ + Math.sin(a * 2) * radiusZ * 0.55 + Math.cos(a) * 0.75));
  const y = Math.max(10.35, Math.min(11.85, baseY + Math.sin(t * 2.1) * 0.28 + Math.cos(a) * 0.34));

  const vx = Math.cos(a) * radiusX;
  const vz = Math.cos(a * 2) * radiusZ * 1.1 - Math.sin(a) * 0.75;
  const yaw = Math.atan2(vx, vz);

  out.x = x;
  out.y = y;
  out.z = z;
  out.yaw = yaw;
  out.pitch = Math.max(-0.2, Math.min(0.2, -vz * 0.015));
  out.roll = Math.max(-0.24, Math.min(0.24, -vx * 0.012));

  // Lock volumetric thermal/LiDAR scan cone directly onto the 25 kV catenary wire & Frecciarossa pantograph!
  const pantoX = Math.max(-34, Math.min(34, leadTrainX + 0.32));
  const distToPanto = Math.abs(pantoX - x);
  const trackPanto = state.phase === 'auto-brake' || distToPanto < 16.0;
  out.targetX = trackPanto ? pantoX : x + Math.sin(t * 1.5) * 3.4;
  out.targetY = CATENARY_CONTACT_WIRE_Y;
  out.targetZ = state.phase === 'auto-brake' ? -2.35 : trackPanto ? -2.35 : Math.sin(a) > 0 ? 2.35 : -2.35;
  out.rotorSpinRad = t * 28.0;
  return out;
}

export function computeTrainSpeedMultiplier(
  state: RailDirectorState,
  cruiseSpeedKmh: number,
  incidentKind: 'ebi' | 'frost' | 'tsr' | null,
): number {
  const baseNorm = Math.max(0.2, cruiseSpeedKmh / 300.0);
  const incidentScale = incidentKind === 'ebi' ? 0.24 : incidentKind === 'tsr' ? 0.48 : 1.0;
  return baseNorm * state.speedRatio * incidentScale;
}
