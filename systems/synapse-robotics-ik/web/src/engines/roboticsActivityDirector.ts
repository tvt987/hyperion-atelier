/**
 * Synapse Robotics IK — Wave 18 Living World Activity Director & Choreography Engine
 *
 * Drives synchronized 4-phase ISO-Class-4 cleanroom workcell choreography:
 *   01 Conveyor Feed  — Luminous precision wafer/actuator workpieces glide into optical gate
 *   02 6-DOF Pick     — 6-DOF cobot & laser metrology ring lock on and transfer arriving part
 *   03 ISO Safe Guard — Engineer leans near glass boundary; ISO-15066 safety curtain pulses
 *                       and cobot smoothly throttles speed/force to collaborative safe limits
 *   04 0.02mm QC Pass — Emerald QC pass stamp ring + Sub-0.02mm Repeatability Verified Crown
 */

export type RoboticsActivityPhaseId =
  | 'conveyor_feed'
  | 'six_dof_pick'
  | 'iso_safe_guard'
  | 'qc_pass';

export interface RoboticsActivityPhaseSpec {
  readonly id: RoboticsActivityPhaseId;
  readonly index: number;
  readonly code: '01' | '02' | '03' | '04';
  readonly durationSec: number;
  readonly accentHex: string;
  readonly conveyorSpeed: number;
  readonly cobotSpeedScale: number;
  readonly isoForceLimitN: number;
  readonly safeSpeedMmS: number;
  readonly safetyCurtainTarget: number;
  readonly metrologyRingTarget: number;
  readonly qcCrownTarget: number;
}

export const ROBOTICS_ACTIVITY_PHASES: readonly RoboticsActivityPhaseSpec[] = [
  {
    id: 'conveyor_feed',
    index: 0,
    code: '01',
    durationSec: 7.5,
    accentHex: '#0ea5e9',
    conveyorSpeed: 0.24,
    cobotSpeedScale: 0.95,
    isoForceLimitN: 150,
    safeSpeedMmS: 920,
    safetyCurtainTarget: 0.14,
    metrologyRingTarget: 0.48,
    qcCrownTarget: 0.0,
  },
  {
    id: 'six_dof_pick',
    index: 1,
    code: '02',
    durationSec: 8.0,
    accentHex: '#2563eb',
    conveyorSpeed: 0.04,
    cobotSpeedScale: 1.18,
    isoForceLimitN: 140,
    safeSpeedMmS: 860,
    safetyCurtainTarget: 0.22,
    metrologyRingTarget: 1.0,
    qcCrownTarget: 0.0,
  },
  {
    id: 'iso_safe_guard',
    index: 2,
    code: '03',
    durationSec: 8.0,
    accentHex: '#f59e0b',
    conveyorSpeed: 0.06,
    cobotSpeedScale: 0.24,
    isoForceLimitN: 65,
    safeSpeedMmS: 250,
    safetyCurtainTarget: 1.0,
    metrologyRingTarget: 0.62,
    qcCrownTarget: 0.0,
  },
  {
    id: 'qc_pass',
    index: 3,
    code: '04',
    durationSec: 7.5,
    accentHex: '#10b981',
    conveyorSpeed: 0.19,
    cobotSpeedScale: 0.82,
    isoForceLimitN: 150,
    safeSpeedMmS: 780,
    safetyCurtainTarget: 0.18,
    metrologyRingTarget: 0.88,
    qcCrownTarget: 1.0,
  },
] as const;

export const ACTIVITY_PHASE_MAP: Readonly<
  Record<RoboticsActivityPhaseId, RoboticsActivityPhaseSpec>
> = {
  conveyor_feed: ROBOTICS_ACTIVITY_PHASES[0],
  six_dof_pick: ROBOTICS_ACTIVITY_PHASES[1],
  iso_safe_guard: ROBOTICS_ACTIVITY_PHASES[2],
  qc_pass: ROBOTICS_ACTIVITY_PHASES[3],
};

export const WORKPIECE_SLOT_COUNT = 4;
export const CONVEYOR_START_Z = 0.44;
export const CONVEYOR_END_Z = -0.44;
export const METROLOGY_STATION_Z = 0.02;

export interface WorkpieceSlotKinematics {
  index: number;
  u: number;
  zPos: number;
  liftY: number;
  laserLocked: boolean;
  qcStamped: boolean;
  qcRingGlow: number;
}

export interface EngineerKinematics {
  leanForwardZ: number;
  torsoYawRad: number;
  headYawRad: number;
  headPitchRad: number;
  breatheOffsetY: number;
  blinkClosed: number;
  leftArmPitchRad: number;
  rightArmPitchRad: number;
  rightArmYawRad: number;
  eyebrowLift: number;
  pendantGlow: number;
}

export interface MetrologyRingKinematics {
  activeIntensity: number;
  lockProgress: number;
  spinRad: number;
  targetZ: number;
  laserLinkStrength: number;
}

export interface SafetyCurtainKinematics {
  alertMix: number;
  opacity: number;
  scanWave: number;
  beaconPulse: number;
}

export interface QcCrownKinematics {
  visibility: number;
  spinRad: number;
  repeatabilityMm: number;
  pulse: number;
}

export interface RoboticsActivityState {
  phaseId: RoboticsActivityPhaseId;
  phaseIndex: number;
  phaseElapsedSec: number;
  totalElapsedSec: number;
  autoCycle: boolean;
  conveyorBeltOffset: number;
  rollerAngleRad: number;
  cobotSpeedScale: number;
  isoForceLimitN: number;
  safeSpeedMmS: number;
  workpieceSlots: WorkpieceSlotKinematics[];
  engineer: EngineerKinematics;
  metrologyRing: MetrologyRingKinematics;
  safetyCurtain: SafetyCurtainKinematics;
  qcCrown: QcCrownKinematics;
}

export function clampActivityDt(rawDt: number, maxDt = 0.05): number {
  if (!Number.isFinite(rawDt) || rawDt <= 0) return 0;
  return rawDt > maxDt ? maxDt : rawDt;
}

function damp(current: number, target: number, speed: number, dt: number): number {
  if (dt <= 0) return current;
  return current + (target - current) * (1 - Math.exp(-speed * dt));
}

function computeNaturalBlink(elapsedSec: number): number {
  const cycle = elapsedSec % 3.9;
  if (cycle < 3.72) return 0;
  const u = (cycle - 3.72) / 0.18;
  return Math.sin(u * Math.PI);
}

function updateDerivedKinematicsInPlace(state: RoboticsActivityState, dt: number): void {
  const spec = ACTIVITY_PHASE_MAP[state.phaseId];
  const t = state.totalElapsedSec;
  const pt = state.phaseElapsedSec;

  // Smooth speed & ISO collaborative force transitions
  const smoothRate = 5.5;
  state.cobotSpeedScale = damp(state.cobotSpeedScale, spec.cobotSpeedScale, smoothRate, dt);
  state.isoForceLimitN = damp(state.isoForceLimitN, spec.isoForceLimitN, smoothRate, dt);
  state.safeSpeedMmS = damp(state.safeSpeedMmS, spec.safeSpeedMmS, smoothRate, dt);

  // Conveyor belt advance (slows smoothly to index lock during Phase 2 Pick)
  const beltStep = spec.conveyorSpeed * dt;
  state.conveyorBeltOffset = (state.conveyorBeltOffset + beltStep) % 1.0;
  state.rollerAngleRad = (state.rollerAngleRad + beltStep * Math.PI * 6.5) % (Math.PI * 2);

  // Update 4 precision wafer / aerospace actuator workpieces along the belt
  let closestDist = 999;
  let closestIdx = 0;
  for (let i = 0; i < WORKPIECE_SLOT_COUNT; i++) {
    const slot = state.workpieceSlots[i];
    const u = (state.conveyorBeltOffset + i / WORKPIECE_SLOT_COUNT) % 1.0;
    const zPos = CONVEYOR_START_Z + (CONVEYOR_END_Z - CONVEYOR_START_Z) * u;
    slot.u = u;
    slot.zPos = zPos;
    const dist = Math.abs(zPos - METROLOGY_STATION_Z);
    if (dist < closestDist) {
      closestDist = dist;
      closestIdx = i;
    }
  }

  for (let i = 0; i < WORKPIECE_SLOT_COUNT; i++) {
    const slot = state.workpieceSlots[i];
    const isStationPart = i === closestIdx;
    const lockWindow = isStationPart && closestDist < 0.17;
    slot.laserLocked =
      lockWindow &&
      (state.phaseId === 'six_dof_pick' ||
        state.phaseId === 'qc_pass' ||
        state.phaseId === 'conveyor_feed');

    // During Phase 2 (6-DOF Pick), the stationed precision workpiece rises gently under laser pick lock
    const targetLift =
      state.phaseId === 'six_dof_pick' && isStationPart
        ? 0.018 + 0.014 * (0.5 + 0.5 * Math.sin(pt * 2.4))
        : 0;
    slot.liftY = damp(slot.liftY, targetLift, 8.0, dt);

    // Workpieces exiting past the metrology gate (-Z side) or in Phase 4 display emerald QC pass stamp
    const passedGate = slot.zPos <= METROLOGY_STATION_Z + 0.04;
    slot.qcStamped = state.phaseId === 'qc_pass' ? true : passedGate;
    const targetGlow =
      state.phaseId === 'qc_pass'
        ? 0.85 + 0.15 * Math.sin(t * 4.2 + i * 0.9)
        : slot.qcStamped
          ? 0.58
          : 0.08;
    slot.qcRingGlow = damp(slot.qcRingGlow, targetGlow, 6.5, dt);
  }

  // Laser metrology target ring & closed-loop TCP telemetry link
  const activeStationZ = state.workpieceSlots[closestIdx]?.zPos ?? METROLOGY_STATION_Z;
  state.metrologyRing.activeIntensity = damp(
    state.metrologyRing.activeIntensity,
    spec.metrologyRingTarget,
    6.0,
    dt
  );
  state.metrologyRing.lockProgress = damp(
    state.metrologyRing.lockProgress,
    state.phaseId === 'six_dof_pick' ? 1.0 : state.phaseId === 'qc_pass' ? 0.92 : 0.4,
    6.5,
    dt
  );
  state.metrologyRing.spinRad = (state.metrologyRing.spinRad + dt * (1.2 + state.metrologyRing.activeIntensity * 1.6)) % (Math.PI * 2);
  state.metrologyRing.targetZ = damp(
    state.metrologyRing.targetZ,
    state.phaseId === 'six_dof_pick' ? activeStationZ : METROLOGY_STATION_Z,
    8.0,
    dt
  );
  const linkTarget =
    state.phaseId === 'six_dof_pick' ? 1.0 : state.phaseId === 'qc_pass' ? 0.65 : 0.0;
  state.metrologyRing.laserLinkStrength = damp(
    state.metrologyRing.laserLinkStrength,
    linkTarget,
    6.5,
    dt
  );

  // ISO-15066 Collaborative Safety Laser Curtain
  const targetAlert = state.phaseId === 'iso_safe_guard' ? 1.0 : 0.0;
  state.safetyCurtain.alertMix = damp(state.safetyCurtain.alertMix, targetAlert, 7.0, dt);
  state.safetyCurtain.opacity = damp(
    state.safetyCurtain.opacity,
    spec.safetyCurtainTarget,
    6.5,
    dt
  );
  state.safetyCurtain.scanWave = (t * (state.phaseId === 'iso_safe_guard' ? 3.8 : 1.4)) % (Math.PI * 2);
  state.safetyCurtain.beaconPulse =
    state.phaseId === 'iso_safe_guard'
      ? 0.55 + 0.45 * Math.sin(t * 7.5)
      : 0.35 + 0.15 * Math.sin(t * 2.2);

  // Emerald Sub-0.02mm Repeatability Verified Crown
  state.qcCrown.visibility = damp(state.qcCrown.visibility, spec.qcCrownTarget, 5.2, dt);
  state.qcCrown.spinRad = (state.qcCrown.spinRad + dt * 0.62) % (Math.PI * 2);
  state.qcCrown.repeatabilityMm =
    state.phaseId === 'qc_pass' ? 0.018 : state.phaseId === 'iso_safe_guard' ? 0.019 : 0.02;
  state.qcCrown.pulse = 0.68 + 0.32 * Math.sin(t * 3.4);

  // Sculpted 3D Automation & Cobot Safety Engineer expressiveness
  let targetLean = 0.0;
  let targetTorsoYaw = 0.04 * Math.sin(t * 0.8);
  let targetHeadYaw = 0.08 * Math.sin(t * 1.1);
  let targetHeadPitch = -0.08 + 0.03 * Math.sin(t * 1.4);
  let targetLeftArm = -0.68 + 0.04 * Math.sin(t * 1.5);
  let targetRightArmPitch = -0.74 + 0.08 * Math.sin(t * 2.3);
  let targetRightArmYaw = -0.18;
  let targetBrowLift = 0.0;
  let targetPendantGlow = 0.72;

  if (state.phaseId === 'conveyor_feed') {
    // Watching incoming precision wafers glide along the conveyor & tapping teach pendant
    targetLean = 0.02;
    targetTorsoYaw = 0.12 + 0.05 * Math.sin(t * 0.9);
    targetHeadYaw = 0.16 + 0.08 * Math.sin(t * 1.25);
    targetHeadPitch = -0.11;
    targetLeftArm = -0.66;
    targetRightArmPitch = -0.78 + 0.09 * Math.sin(t * 3.1);
    targetRightArmYaw = -0.22;
    targetPendantGlow = 0.82;
  } else if (state.phaseId === 'six_dof_pick') {
    // Tracking 6-DOF robot arm grip sync with active stylus control on wireless teach pendant
    targetLean = 0.04;
    targetTorsoYaw = -0.06 + 0.06 * Math.sin(t * 1.2);
    targetHeadYaw = -0.05 + 0.14 * Math.sin(t * 1.45);
    targetHeadPitch = -0.07;
    targetLeftArm = -0.74;
    targetRightArmPitch = -0.86 + 0.11 * Math.sin(t * 3.8);
    targetRightArmYaw = -0.26;
    targetBrowLift = 0.25;
    targetPendantGlow = 1.0;
  } else if (state.phaseId === 'iso_safe_guard') {
    // Leaning closer toward safety glass boundary -> triggers ISO-15066 collaborative laser curtain!
    targetLean = 0.16;
    targetTorsoYaw = -0.08;
    targetHeadYaw = -0.04 + 0.06 * Math.sin(t * 1.8);
    targetHeadPitch = -0.04;
    targetLeftArm = -0.82;
    targetRightArmPitch = -1.16 + 0.07 * Math.sin(t * 2.8);
    targetRightArmYaw = 0.16;
    targetBrowLift = 0.75;
    targetPendantGlow = 0.96;
  } else if (state.phaseId === 'qc_pass') {
    // Approving nod & console verification gesture celebrating 0.02mm zero-defect QC pass!
    targetLean = 0.01;
    targetTorsoYaw = -0.10 + 0.04 * Math.sin(t * 1.0);
    targetHeadYaw = 0.04 * Math.sin(t * 1.1);
    targetHeadPitch = -0.04 + 0.09 * Math.sin(t * 3.2);
    targetLeftArm = -0.64;
    targetRightArmPitch = -1.04 + 0.08 * Math.sin(t * 2.6);
    targetRightArmYaw = -0.34;
    targetBrowLift = 0.45;
    targetPendantGlow = 0.92;
  }

  const eng = state.engineer;
  eng.leanForwardZ = damp(eng.leanForwardZ, targetLean, 5.5, dt);
  eng.torsoYawRad = damp(eng.torsoYawRad, targetTorsoYaw, 5.5, dt);
  eng.headYawRad = damp(eng.headYawRad, targetHeadYaw, 6.5, dt);
  eng.headPitchRad = damp(eng.headPitchRad, targetHeadPitch, 6.5, dt);
  eng.breatheOffsetY = Math.sin(t * 2.15) * 0.0055;
  eng.blinkClosed = computeNaturalBlink(t);
  eng.leftArmPitchRad = damp(eng.leftArmPitchRad, targetLeftArm, 6.5, dt);
  eng.rightArmPitchRad = damp(eng.rightArmPitchRad, targetRightArmPitch, 6.5, dt);
  eng.rightArmYawRad = damp(eng.rightArmYawRad, targetRightArmYaw, 6.5, dt);
  eng.eyebrowLift = damp(eng.eyebrowLift, targetBrowLift, 7.0, dt);
  eng.pendantGlow = damp(eng.pendantGlow, targetPendantGlow, 6.0, dt);
}

export function createInitialActivityState(
  initialPhase: RoboticsActivityPhaseId = 'conveyor_feed',
  autoCycle = true
): RoboticsActivityState {
  const spec = ACTIVITY_PHASE_MAP[initialPhase];
  const slots: WorkpieceSlotKinematics[] = [];
  for (let i = 0; i < WORKPIECE_SLOT_COUNT; i++) {
    const u = (0.12 + i / WORKPIECE_SLOT_COUNT) % 1.0;
    const zPos = CONVEYOR_START_Z + (CONVEYOR_END_Z - CONVEYOR_START_Z) * u;
    slots.push({
      index: i,
      u,
      zPos,
      liftY: 0,
      laserLocked: Math.abs(zPos - METROLOGY_STATION_Z) < 0.17,
      qcStamped: initialPhase === 'qc_pass' || zPos <= METROLOGY_STATION_Z + 0.04,
      qcRingGlow: initialPhase === 'qc_pass' ? 0.9 : zPos <= METROLOGY_STATION_Z + 0.04 ? 0.58 : 0.08,
    });
  }

  const state: RoboticsActivityState = {
    phaseId: spec.id,
    phaseIndex: spec.index,
    phaseElapsedSec: 0,
    totalElapsedSec: 0,
    autoCycle,
    conveyorBeltOffset: 0.12,
    rollerAngleRad: 0,
    cobotSpeedScale: spec.cobotSpeedScale,
    isoForceLimitN: spec.isoForceLimitN,
    safeSpeedMmS: spec.safeSpeedMmS,
    workpieceSlots: slots,
    engineer: {
      leanForwardZ: initialPhase === 'iso_safe_guard' ? 0.16 : 0.02,
      torsoYawRad: 0.08,
      headYawRad: 0.1,
      headPitchRad: -0.09,
      breatheOffsetY: 0,
      blinkClosed: 0,
      leftArmPitchRad: -0.68,
      rightArmPitchRad: -0.76,
      rightArmYawRad: -0.2,
      eyebrowLift: initialPhase === 'iso_safe_guard' ? 0.75 : 0.0,
      pendantGlow: 0.85,
    },
    metrologyRing: {
      activeIntensity: spec.metrologyRingTarget,
      lockProgress: initialPhase === 'six_dof_pick' ? 1.0 : 0.45,
      spinRad: 0,
      targetZ: METROLOGY_STATION_Z,
      laserLinkStrength: initialPhase === 'six_dof_pick' ? 1.0 : initialPhase === 'qc_pass' ? 0.65 : 0.0,
    },
    safetyCurtain: {
      alertMix: initialPhase === 'iso_safe_guard' ? 1.0 : 0.0,
      opacity: spec.safetyCurtainTarget,
      scanWave: 0,
      beaconPulse: initialPhase === 'iso_safe_guard' ? 0.85 : 0.4,
    },
    qcCrown: {
      visibility: spec.qcCrownTarget,
      spinRad: 0,
      repeatabilityMm: initialPhase === 'qc_pass' ? 0.018 : 0.02,
      pulse: 0.85,
    },
  };
  return state;
}

export function selectActivityPhaseInPlace(
  state: RoboticsActivityState,
  phaseId: RoboticsActivityPhaseId,
  disableAutoCycle = true
): void {
  const spec = ACTIVITY_PHASE_MAP[phaseId];
  state.phaseId = spec.id;
  state.phaseIndex = spec.index;
  state.phaseElapsedSec = 0;
  if (disableAutoCycle) {
    state.autoCycle = false;
  }
}

export function stepRoboticsActivityInPlace(
  state: RoboticsActivityState,
  rawDt: number,
  animateMotion = true
): void {
  const dt = clampActivityDt(rawDt, 0.05);
  if (!animateMotion || dt <= 0) return;

  state.totalElapsedSec += dt;
  state.phaseElapsedSec += dt;

  if (state.autoCycle) {
    const activeSpec = ACTIVITY_PHASE_MAP[state.phaseId];
    if (state.phaseElapsedSec >= activeSpec.durationSec) {
      const nextIdx = (state.phaseIndex + 1) % ROBOTICS_ACTIVITY_PHASES.length;
      const nextSpec = ROBOTICS_ACTIVITY_PHASES[nextIdx];
      state.phaseId = nextSpec.id;
      state.phaseIndex = nextSpec.index;
      state.phaseElapsedSec = 0;
    }
  }

  updateDerivedKinematicsInPlace(state, dt);
}

export function cloneActivityState(state: RoboticsActivityState): RoboticsActivityState {
  return {
    ...state,
    workpieceSlots: state.workpieceSlots.map((slot) => ({ ...slot })),
    engineer: { ...state.engineer },
    metrologyRing: { ...state.metrologyRing },
    safetyCurtain: { ...state.safetyCurtain },
    qcCrown: { ...state.qcCrown },
  };
}

export function selectActivityPhase(
  state: RoboticsActivityState,
  phaseId: RoboticsActivityPhaseId,
  disableAutoCycle = true
): RoboticsActivityState {
  const next = cloneActivityState(state);
  selectActivityPhaseInPlace(next, phaseId, disableAutoCycle);
  return next;
}

export function toggleActivityAutoCycle(
  state: RoboticsActivityState,
  enabled?: boolean
): RoboticsActivityState {
  const next = cloneActivityState(state);
  next.autoCycle = enabled !== undefined ? enabled : !state.autoCycle;
  return next;
}

export function stepRoboticsActivity(
  state: RoboticsActivityState,
  rawDt: number,
  animateMotion = true
): RoboticsActivityState {
  const next = cloneActivityState(state);
  stepRoboticsActivityInPlace(next, rawDt, animateMotion);
  return next;
}
