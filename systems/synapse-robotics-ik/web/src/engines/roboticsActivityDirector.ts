/**
 * Synapse Robotics IK — Wave 21C Lights-Out ISO-5 Cleanroom Workcell Activity Director
 *
 * Drives synchronized 4-phase autonomous cleanroom robotics choreography (ZERO cartoon humans):
 *   01 Conveyor Feed  — Autonomous AMR-07 Wafer-Pallet Shuttle glides into dock, elevates its
 *                       dual-stage scissor lift & feeds silicon wafers onto the belt conveyor
 *                       while the Overhead Stereoscopic Vision Gantry scans incoming parts
 *   02 6-DOF Pick     — 6-DOF cobot & Overhead Vision Gantry lock optical verification crosshairs
 *                       onto the indexed wafer for high-speed IK pick-and-place
 *   03 ISO Safe Guard — AMR-07 enters collaborative docking perimeter; Twin ISO-15066 Laser
 *                       Curtain Emitter Pillars pulse safety amber, AMR holds safe standoff,
 *                       and cobot throttles force/speed to ISO-15066 collaborative limits
 *   04 0.02mm QC Pass — Overhead Vision Gantry sweeps emerald verification crosshairs, raises
 *                       the Sub-0.02mm Repeatability Crown, and AMR-07 elevates its scissor lift
 *                       to receive the certified zero-defect wafer pallet
 */

export type RoboticsActivityPhaseId =
  | 'conveyor_feed'
  | 'six_dof_pick'
  | 'iso_safe_guard'
  | 'qc_pass';

export type AmrShuttleMode = 'feed_dock' | 'pick_sync' | 'iso_hold' | 'qc_receive';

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

export interface AmrShuttleKinematics {
  posX: number;
  posZ: number;
  dockProgress: number;
  wheelAngleRad: number;
  scissorLiftHeight: number;
  rollerSpinRad: number;
  lidarSweepRad: number;
  handoffBeamStrength: number;
  statusGlow: number;
  mode: AmrShuttleMode;
}

export interface VisionGantryKinematics {
  carriageX: number;
  carriageZ: number;
  scanSweepOffset: number;
  crosshairIntensity: number;
  crosshairSpinRad: number;
  cameraFocusGlow: number;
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
  amrShuttle: AmrShuttleKinematics;
  visionGantry: VisionGantryKinematics;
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
  state.metrologyRing.spinRad =
    (state.metrologyRing.spinRad + dt * (1.2 + state.metrologyRing.activeIntensity * 1.6)) %
    (Math.PI * 2);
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

  // ISO-15066 Collaborative Safety Laser Curtain & Twin Emitter Pillars
  const targetAlert = state.phaseId === 'iso_safe_guard' ? 1.0 : 0.0;
  state.safetyCurtain.alertMix = damp(state.safetyCurtain.alertMix, targetAlert, 7.0, dt);
  state.safetyCurtain.opacity = damp(
    state.safetyCurtain.opacity,
    spec.safetyCurtainTarget,
    6.5,
    dt
  );
  state.safetyCurtain.scanWave =
    (t * (state.phaseId === 'iso_safe_guard' ? 3.8 : 1.4)) % (Math.PI * 2);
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

  // Primary Non-Human Actor: Autonomous Mobile AMR/AGV Wafer-Pallet Shuttle & Scissor Lift
  let targetAmrX = 0.28;
  let targetAmrZ = -0.92;
  let targetDock = 0.85;
  let targetLift = 0.86;
  let rollerRate = 2.8;
  let targetHandoffBeam = 0.0;
  let targetAmrGlow = 0.85;
  let nextMode: AmrShuttleMode = 'feed_dock';

  if (state.phaseId === 'conveyor_feed') {
    // Glides up flush beside workcell dock & elevates precision scissor lift for wafer handoff!
    targetAmrX = 0.31 + 0.03 * Math.sin(pt * 0.9);
    targetAmrZ = -0.90;
    targetDock = 1.0;
    targetLift = 0.88 + 0.08 * (0.5 + 0.5 * Math.sin(pt * 1.4));
    rollerRate = 4.6;
    targetHandoffBeam = 0.92;
    targetAmrGlow = 0.95;
    nextMode = 'feed_dock';
  } else if (state.phaseId === 'six_dof_pick') {
    // Synchronized dock standby while 6-DOF cobot executes high-speed wafer pick-and-place
    targetAmrX = 0.26 + 0.02 * Math.sin(t * 0.8);
    targetAmrZ = -0.98;
    targetDock = 0.68;
    targetLift = 0.54;
    rollerRate = 0.7;
    targetHandoffBeam = 0.25;
    targetAmrGlow = 0.88;
    nextMode = 'pick_sync';
  } else if (state.phaseId === 'iso_safe_guard') {
    // AMR maneuvers across docking apron -> triggers Twin ISO-15066 Laser Pillars & brakes to safe hold!
    targetAmrX = 0.22 + 0.025 * Math.sin(pt * 1.2);
    targetAmrZ = -1.16;
    targetDock = 0.22;
    targetLift = 0.22;
    rollerRate = 0.0;
    targetHandoffBeam = 0.0;
    targetAmrGlow = 0.6 + 0.4 * Math.sin(t * 7.5);
    nextMode = 'iso_hold';
  } else if (state.phaseId === 'qc_pass') {
    // Glides to Place-nest dock & raises scissor lift to peak height to receive 0.02mm QC-verified wafer tray!
    targetAmrX = 0.30 + 0.02 * Math.sin(pt * 1.1);
    targetAmrZ = -0.88;
    targetDock = 1.0;
    targetLift = 0.94 + 0.05 * (0.5 + 0.5 * Math.sin(pt * 1.8));
    rollerRate = -4.2;
    targetHandoffBeam = 1.0;
    targetAmrGlow = 1.0;
    nextMode = 'qc_receive';
  }

  const amr = state.amrShuttle;
  const prevX = amr.posX;
  const prevZ = amr.posZ;
  amr.posX = damp(amr.posX, targetAmrX, 4.2, dt);
  amr.posZ = damp(amr.posZ, targetAmrZ, 4.2, dt);
  const travelDist = Math.hypot(amr.posX - prevX, amr.posZ - prevZ);
  amr.wheelAngleRad = (amr.wheelAngleRad + travelDist * 18.0 + dt * (state.phaseId === 'iso_safe_guard' ? 0 : 0.35)) % (Math.PI * 2);
  amr.dockProgress = damp(amr.dockProgress, targetDock, 4.5, dt);
  amr.scissorLiftHeight = damp(amr.scissorLiftHeight, targetLift, 4.8, dt);
  amr.rollerSpinRad = (amr.rollerSpinRad + rollerRate * dt + Math.PI * 2) % (Math.PI * 2);
  amr.lidarSweepRad = (amr.lidarSweepRad + dt * (state.phaseId === 'iso_safe_guard' ? 6.2 : 3.2)) % (Math.PI * 2);
  amr.handoffBeamStrength = damp(amr.handoffBeamStrength, targetHandoffBeam, 6.0, dt);
  amr.statusGlow = damp(amr.statusGlow, targetAmrGlow, 6.5, dt);
  amr.mode = nextMode;

  // Secondary Non-Human Actor: Overhead Machine-Vision Optical Inspection Gantry
  let targetCarriageX = 0.64;
  let targetCarriageZ = -0.14;
  let targetCrosshair = 0.72;
  let targetFocusGlow = 0.85;
  let scanFreq = 2.6;

  if (state.phaseId === 'conveyor_feed') {
    // Tracks incoming wafers over conveyor metrology gate
    targetCarriageX = 0.80 + 0.04 * Math.sin(t * 1.4);
    targetCarriageZ = -0.04;
    targetCrosshair = 0.74;
    targetFocusGlow = 0.86;
    scanFreq = 2.8;
  } else if (state.phaseId === 'six_dof_pick') {
    // Sweeps between conveyor pick station and Place inspection nest tracking cobot wrist
    targetCarriageX = 0.62 + 0.16 * Math.sin(pt * 1.15);
    targetCarriageZ = -0.16 + 0.08 * Math.cos(pt * 1.15);
    targetCrosshair = 0.96;
    targetFocusGlow = 1.0;
    scanFreq = 3.8;
  } else if (state.phaseId === 'iso_safe_guard') {
    // Amber caution hold centered above inspection corridor
    targetCarriageX = 0.56;
    targetCarriageZ = -0.22;
    targetCrosshair = 0.44;
    targetFocusGlow = 0.58;
    scanFreq = 1.2;
  } else if (state.phaseId === 'qc_pass') {
    // Locks dead-center over Place inspection nest (X=0.44, Z=-0.28) with emerald verification crosshairs!
    targetCarriageX = 0.44;
    targetCarriageZ = -0.28;
    targetCrosshair = 1.0;
    targetFocusGlow = 1.0;
    scanFreq = 4.4;
  }

  const vg = state.visionGantry;
  vg.carriageX = damp(vg.carriageX, targetCarriageX, 5.2, dt);
  vg.carriageZ = damp(vg.carriageZ, targetCarriageZ, 5.2, dt);
  vg.scanSweepOffset = Math.sin(t * scanFreq);
  vg.crosshairIntensity = damp(vg.crosshairIntensity, targetCrosshair, 6.2, dt);
  vg.crosshairSpinRad = (vg.crosshairSpinRad + dt * (1.1 + vg.crosshairIntensity * 1.4)) % (Math.PI * 2);
  vg.cameraFocusGlow = damp(vg.cameraFocusGlow, targetFocusGlow, 6.0, dt);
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
    amrShuttle: {
      posX: initialPhase === 'iso_safe_guard' ? 0.22 : 0.31,
      posZ: initialPhase === 'iso_safe_guard' ? -1.16 : -0.90,
      dockProgress: initialPhase === 'iso_safe_guard' ? 0.22 : 1.0,
      wheelAngleRad: 0,
      scissorLiftHeight:
        initialPhase === 'conveyor_feed'
          ? 0.90
          : initialPhase === 'qc_pass'
            ? 0.96
            : initialPhase === 'iso_safe_guard'
              ? 0.22
              : 0.54,
      rollerSpinRad: 0,
      lidarSweepRad: 0,
      handoffBeamStrength:
        initialPhase === 'conveyor_feed' ? 0.92 : initialPhase === 'qc_pass' ? 1.0 : 0.0,
      statusGlow: 0.92,
      mode:
        initialPhase === 'conveyor_feed'
          ? 'feed_dock'
          : initialPhase === 'six_dof_pick'
            ? 'pick_sync'
            : initialPhase === 'iso_safe_guard'
              ? 'iso_hold'
              : 'qc_receive',
    },
    visionGantry: {
      carriageX: initialPhase === 'qc_pass' ? 0.44 : initialPhase === 'conveyor_feed' ? 0.80 : 0.60,
      carriageZ: initialPhase === 'qc_pass' ? -0.28 : initialPhase === 'conveyor_feed' ? -0.04 : -0.18,
      scanSweepOffset: 0,
      crosshairIntensity: initialPhase === 'iso_safe_guard' ? 0.44 : 0.88,
      crosshairSpinRad: 0,
      cameraFocusGlow: 0.9,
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
    amrShuttle: { ...state.amrShuttle },
    visionGantry: { ...state.visionGantry },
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
