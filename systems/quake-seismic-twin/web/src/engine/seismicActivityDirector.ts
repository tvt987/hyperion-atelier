/**
 * Wave 18 Living World Activity Director for QuakeSeismic Twin.
 * Pure deterministic 4-phase choreography state machine & kinematics solver
 * driving the Chief Seismologist, Shinkansen Bullet Train EEW magnetic braking,
 * LRB gold damper glow, and Post-Quake Structural Inspection Drone.
 */

export type SeismicActivityPhaseId =
  | 'transit'
  | 'eew_brake'
  | 'swave_dampen'
  | 'drone_inspect';

export const SEISMIC_ACTIVITY_PHASES: readonly SeismicActivityPhaseId[] = [
  'transit',
  'eew_brake',
  'swave_dampen',
  'drone_inspect',
];

export type EewAlertLevel = 'normal' | 'p_alert' | 's_impact' | 'all_clear';
export type ConsoleStatusCode = 'MONITORING' | 'EEW_SENT' | 'LRB_DAMPING' | 'ALL_CLEAR';

export interface SeismicActivityPhaseSpec {
  readonly id: SeismicActivityPhaseId;
  readonly order: number;
  readonly durationS: number;
  readonly eewAlertLevel: EewAlertLevel;
  readonly consoleStatusCode: ConsoleStatusCode;
  readonly accentHex: string;
}

export const SEISMIC_PHASE_SPECS: Readonly<
  Record<SeismicActivityPhaseId, SeismicActivityPhaseSpec>
> = {
  transit: {
    id: 'transit',
    order: 1,
    durationS: 9.0,
    eewAlertLevel: 'normal',
    consoleStatusCode: 'MONITORING',
    accentHex: '#0ea5e9',
  },
  eew_brake: {
    id: 'eew_brake',
    order: 2,
    durationS: 8.5,
    eewAlertLevel: 'p_alert',
    consoleStatusCode: 'EEW_SENT',
    accentHex: '#f59e0b',
  },
  swave_dampen: {
    id: 'swave_dampen',
    order: 3,
    durationS: 9.5,
    eewAlertLevel: 's_impact',
    consoleStatusCode: 'LRB_DAMPING',
    accentHex: '#f43f5e',
  },
  drone_inspect: {
    id: 'drone_inspect',
    order: 4,
    durationS: 9.5,
    eewAlertLevel: 'all_clear',
    consoleStatusCode: 'ALL_CLEAR',
    accentHex: '#10b981',
  },
};

export interface TrainKinematicsState {
  shinkansenX: number;
  shinkansenSpeed: number;
  shinkansenSpeedKmh: number;
  shuttleX: number;
  shuttleSpeed: number;
  brakeIntensity: number;
  eewBeaconsActive: boolean;
  safeStopAchieved: boolean;
}

export interface DroneKinematicsState {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  roll: number;
  rotorSpinRate: number;
  scanBeamActive: boolean;
  scanBeamOpacity: number;
  beaconColorHex: string;
  inspectionProgress: number;
}

export interface OperatorChoreographyState {
  headYaw: number;
  headPitch: number;
  rightArmRaise: number;
  rightArmReach: number;
  leftArmRaise: number;
  torsoLean: number;
  breathPhase: number;
  blinkClosed: number;
  eewButtonPressed: boolean;
  consoleStatusCode: ConsoleStatusCode;
}

export interface DamperGlowState {
  lrbGoldGlow: number;
  tmdStrokeX: number;
  fixedAlertPulse: number;
  allClearEmeraldGlow: number;
}

export interface SeismicDirectorSnapshot {
  phase: SeismicActivityPhaseId;
  phaseIndex: number;
  phaseElapsedS: number;
  autoCycle: boolean;
  totalElapsedS: number;
  eewAlertLevel: EewAlertLevel;
  phaseChangedThisStep: boolean;
  train: TrainKinematicsState;
  drone: DroneKinematicsState;
  operator: OperatorChoreographyState;
  dampers: DamperGlowState;
}

export const VIADUCT_MIN_X = -11.4;
export const VIADUCT_MAX_X = 11.4;
export const SHINKANSEN_CRUISE_SPEED = 4.6;
export const SHUTTLE_CRUISE_SPEED = 3.4;
export const SHINKANSEN_EMERGENCY_DECEL = 3.8;
export const SHUTTLE_EMERGENCY_DECEL = 3.2;

function damp(current: number, target: number, speed: number, dt: number): number {
  if (dt <= 0) return current;
  return current + (target - current) * (1 - Math.exp(-speed * dt));
}

function clampDt(rawDt: number): number {
  if (!Number.isFinite(rawDt) || rawDt <= 0) return 0;
  return Math.min(0.05, rawDt);
}

export function getRecommendedClockForPhase(
  phase: SeismicActivityPhaseId,
  pArrivalS: number,
  sArrivalS: number,
): number {
  const safeP = Number.isFinite(pArrivalS) ? Math.max(1.5, pArrivalS) : 6.6;
  const safeS = Number.isFinite(sArrivalS) ? Math.max(safeP + 2.0, sArrivalS) : 11.4;
  switch (phase) {
    case 'transit':
      return Number(Math.max(2.4, Math.min(safeP * 0.65, 4.6)).toFixed(1));
    case 'eew_brake':
      return Number(Math.min(safeS - 0.8, safeP + Math.min(1.6, (safeS - safeP) * 0.42)).toFixed(1));
    case 'swave_dampen':
      return Number(Math.min(36.0, safeS + 2.4).toFixed(1));
    case 'drone_inspect':
      return Number(Math.min(40.0, Math.max(28.5, safeS + 16.0)).toFixed(1));
  }
}

export class SeismicActivityDirector {
  private readonly state: SeismicDirectorSnapshot;
  private blinkTimerS = 0;

  public constructor(
    initialPhase: SeismicActivityPhaseId = 'transit',
    autoCycle = false,
  ) {
    const spec = SEISMIC_PHASE_SPECS[initialPhase];
    this.state = {
      phase: initialPhase,
      phaseIndex: spec.order - 1,
      phaseElapsedS: 0,
      autoCycle,
      totalElapsedS: 0,
      eewAlertLevel: spec.eewAlertLevel,
      phaseChangedThisStep: false,
      train: {
        shinkansenX: 0.8,
        shinkansenSpeed: SHINKANSEN_CRUISE_SPEED,
        shinkansenSpeedKmh: 270,
        shuttleX: -5.4,
        shuttleSpeed: SHUTTLE_CRUISE_SPEED,
        brakeIntensity: 0,
        eewBeaconsActive: false,
        safeStopAchieved: false,
      },
      drone: {
        x: 21.45,
        y: 2.04,
        z: 14.85,
        yaw: -0.75,
        pitch: 0,
        roll: 0,
        rotorSpinRate: 8.5,
        scanBeamActive: false,
        scanBeamOpacity: 0,
        beaconColorHex: '#38bdf8',
        inspectionProgress: 0,
      },
      operator: {
        headYaw: -0.18,
        headPitch: -0.05,
        rightArmRaise: 0.25,
        rightArmReach: 0.25,
        leftArmRaise: 0.14,
        torsoLean: 0.04,
        breathPhase: 0,
        blinkClosed: 0,
        eewButtonPressed: false,
        consoleStatusCode: spec.consoleStatusCode,
      },
      dampers: {
        lrbGoldGlow: 0.08,
        tmdStrokeX: 0,
        fixedAlertPulse: 0,
        allClearEmeraldGlow: 0.15,
      },
    };
    this.applyImmediatePhasePose(initialPhase);
  }

  public get phase(): SeismicActivityPhaseId {
    return this.state.phase;
  }

  public get autoCycle(): boolean {
    return this.state.autoCycle;
  }

  public getSnapshot(): Readonly<SeismicDirectorSnapshot> {
    return this.state;
  }

  public setAutoCycle(enabled: boolean): void {
    this.state.autoCycle = enabled;
  }

  public toggleAutoCycle(): boolean {
    this.state.autoCycle = !this.state.autoCycle;
    return this.state.autoCycle;
  }

  public setPhase(phase: SeismicActivityPhaseId, disableAutoCycle = true): void {
    const spec = SEISMIC_PHASE_SPECS[phase];
    this.state.phase = phase;
    this.state.phaseIndex = spec.order - 1;
    this.state.phaseElapsedS = 0;
    this.state.eewAlertLevel = spec.eewAlertLevel;
    this.state.operator.consoleStatusCode = spec.consoleStatusCode;
    if (disableAutoCycle) {
      this.state.autoCycle = false;
    }
    this.applyImmediatePhasePose(phase);
  }

  /**
   * Immediately establishes iconic readable visual state on phase selection so both
   * 60 FPS GPU sessions and throttled software-WebGL frames show clear phase staging.
   */
  private applyImmediatePhasePose(phase: SeismicActivityPhaseId): void {
    const { train, drone, operator, dampers } = this.state;
    const spec = SEISMIC_PHASE_SPECS[phase];
    this.state.eewAlertLevel = spec.eewAlertLevel;
    operator.consoleStatusCode = spec.consoleStatusCode;

    if (phase === 'transit') {
      train.shinkansenSpeed = SHINKANSEN_CRUISE_SPEED;
      train.shinkansenSpeedKmh = 270;
      train.shuttleSpeed = SHUTTLE_CRUISE_SPEED;
      train.brakeIntensity = 0;
      train.eewBeaconsActive = false;
      train.safeStopAchieved = false;
      if (train.shinkansenX < -7 || train.shinkansenX > 7) {
        train.shinkansenX = -1.2;
      }
      drone.x = 21.45;
      drone.y = 2.04;
      drone.z = 14.85;
      drone.yaw = -0.75;
      drone.pitch = 0;
      drone.roll = 0;
      drone.rotorSpinRate = 9.0;
      drone.scanBeamActive = false;
      drone.scanBeamOpacity = 0;
      drone.beaconColorHex = '#38bdf8';
      drone.inspectionProgress = 0;
      operator.headYaw = -0.18;
      operator.headPitch = -0.05;
      operator.rightArmRaise = 0.28;
      operator.rightArmReach = 0.25;
      operator.leftArmRaise = 0.14;
      operator.torsoLean = 0.04;
      operator.eewButtonPressed = false;
      dampers.lrbGoldGlow = 0.06;
      dampers.fixedAlertPulse = 0;
      dampers.allClearEmeraldGlow = 0.12;
      return;
    }

    if (phase === 'eew_brake') {
      // Position bullet train visibly on the scenic central viaduct actively hard-braking
      train.shinkansenX = Math.max(-4.5, Math.min(4.8, train.shinkansenX));
      train.shinkansenSpeed = Math.min(train.shinkansenSpeed, SHINKANSEN_CRUISE_SPEED * 0.56);
      train.shinkansenSpeedKmh = Math.round((train.shinkansenSpeed / SHINKANSEN_CRUISE_SPEED) * 270);
      train.shuttleX = Math.max(-6.5, Math.min(5.5, train.shuttleX));
      train.shuttleSpeed = Math.min(train.shuttleSpeed, SHUTTLE_CRUISE_SPEED * 0.52);
      train.brakeIntensity = 0.92;
      train.eewBeaconsActive = true;
      train.safeStopAchieved = train.shinkansenSpeed <= 0.05;
      drone.x = 17.6;
      drone.y = 5.4;
      drone.z = 14.2;
      drone.yaw = -0.95;
      drone.pitch = 0.12;
      drone.roll = -0.06;
      drone.rotorSpinRate = 28.0;
      drone.scanBeamActive = false;
      drone.scanBeamOpacity = 0;
      drone.beaconColorHex = '#f59e0b';
      operator.headYaw = -0.34;
      operator.headPitch = -0.1;
      operator.rightArmRaise = 0.78;
      operator.rightArmReach = 0.92;
      operator.leftArmRaise = 0.85;
      operator.torsoLean = 0.14;
      operator.eewButtonPressed = true;
      dampers.lrbGoldGlow = 0.34;
      dampers.fixedAlertPulse = 0.45;
      dampers.allClearEmeraldGlow = 0;
      return;
    }

    if (phase === 'swave_dampen') {
      // Bullet train has safely halted BEFORE the destructive S-wave arrives
      train.shinkansenX = Math.max(-3.5, Math.min(6.2, train.shinkansenX));
      train.shinkansenSpeed = 0;
      train.shinkansenSpeedKmh = 0;
      train.shuttleSpeed = 0;
      train.brakeIntensity = 0.72;
      train.eewBeaconsActive = true;
      train.safeStopAchieved = true;
      drone.x = 13.8;
      drone.y = 10.6;
      drone.z = 4.2;
      drone.yaw = -1.35;
      drone.pitch = 0.08;
      drone.roll = 0.04;
      drone.rotorSpinRate = 24.0;
      drone.scanBeamActive = false;
      drone.scanBeamOpacity = 0;
      drone.beaconColorHex = '#fbbf24';
      operator.headYaw = -0.46;
      operator.headPitch = 0.06;
      operator.rightArmRaise = 0.56;
      operator.rightArmReach = 0.62;
      operator.leftArmRaise = 0.52;
      operator.torsoLean = 0.12;
      operator.eewButtonPressed = false;
      dampers.lrbGoldGlow = 1.0;
      dampers.fixedAlertPulse = 0.95;
      dampers.allClearEmeraldGlow = 0;
      return;
    }

    // Phase 4: drone_inspect (All-Clear Verified)
    train.shinkansenSpeed = 0.9;
    train.shinkansenSpeedKmh = 53;
    train.shuttleSpeed = 0.7;
    train.brakeIntensity = 0;
    train.eewBeaconsActive = false;
    train.safeStopAchieved = true;
    drone.x = 12.2;
    drone.y = 7.2;
    drone.z = 2.6;
    drone.yaw = -1.65;
    drone.pitch = 0.06;
    drone.roll = 0.04;
    drone.rotorSpinRate = 26.0;
    drone.scanBeamActive = true;
    drone.scanBeamOpacity = 0.88;
    drone.beaconColorHex = '#10b981';
    drone.inspectionProgress = 0.25;
    operator.headYaw = -0.28;
    operator.headPitch = 0.12;
    operator.rightArmRaise = 0.76;
    operator.rightArmReach = 0.48;
    operator.leftArmRaise = 0.34;
    operator.torsoLean = -0.02;
    operator.eewButtonPressed = false;
    dampers.lrbGoldGlow = 0.14;
    dampers.fixedAlertPulse = 0;
    dampers.allClearEmeraldGlow = 1.0;
  }

  public step(rawDt: number, reducedMotion = false): Readonly<SeismicDirectorSnapshot> {
    const dt = clampDt(rawDt);
    const motionScale = reducedMotion ? 0.28 : 1.0;
    const effDt = dt * motionScale;

    this.state.phaseChangedThisStep = false;
    this.state.totalElapsedS += dt;
    this.state.phaseElapsedS += dt;

    // Auto-cycle across all 4 choreography phases cleanly when enabled
    if (this.state.autoCycle) {
      const curSpec = SEISMIC_PHASE_SPECS[this.state.phase];
      if (this.state.phaseElapsedS >= curSpec.durationS) {
        const nextIdx = (this.state.phaseIndex + 1) % SEISMIC_ACTIVITY_PHASES.length;
        const nextPhase = SEISMIC_ACTIVITY_PHASES[nextIdx];
        this.state.phase = nextPhase;
        this.state.phaseIndex = nextIdx;
        this.state.phaseElapsedS = 0;
        this.state.phaseChangedThisStep = true;
        this.applyImmediatePhasePose(nextPhase);
      }
    }

    const t = this.state.totalElapsedS;
    const pt = this.state.phaseElapsedS;
    const { train, drone, operator, dampers, phase } = this.state;

    // 1. Shinkansen & Commuter Shuttle Kinematics
    if (phase === 'transit') {
      train.shinkansenSpeed = damp(train.shinkansenSpeed, SHINKANSEN_CRUISE_SPEED, 2.2, effDt);
      train.shuttleSpeed = damp(train.shuttleSpeed, SHUTTLE_CRUISE_SPEED, 2.2, effDt);
      train.brakeIntensity = damp(train.brakeIntensity, 0, 5.0, effDt);
      train.eewBeaconsActive = false;
      train.safeStopAchieved = false;
    } else if (phase === 'eew_brake') {
      // Regenerative magnetic emergency deceleration to 0 BEFORE S-wave arrives
      train.shinkansenSpeed = Math.max(0, train.shinkansenSpeed - SHINKANSEN_EMERGENCY_DECEL * effDt);
      train.shuttleSpeed = Math.max(0, train.shuttleSpeed - SHUTTLE_EMERGENCY_DECEL * effDt);
      const activeBrake = train.shinkansenSpeed > 0.04 ? 1.0 : 0.78;
      train.brakeIntensity = damp(train.brakeIntensity, activeBrake, 7.0, effDt);
      train.eewBeaconsActive = true;
      train.safeStopAchieved = train.shinkansenSpeed <= 0.04 && train.shuttleSpeed <= 0.04;
    } else if (phase === 'swave_dampen') {
      train.shinkansenSpeed = 0;
      train.shuttleSpeed = 0;
      train.brakeIntensity = 0.62 + 0.16 * Math.sin(t * 6.5);
      train.eewBeaconsActive = true;
      train.safeStopAchieved = true;
    } else {
      // Phase 4: All-Clear cautious post-inspection service resumption
      const resumeSpeed = pt > 1.8 ? 1.65 : 0.75;
      train.shinkansenSpeed = damp(train.shinkansenSpeed, resumeSpeed, 1.5, effDt);
      train.shuttleSpeed = damp(train.shuttleSpeed, resumeSpeed * 0.78, 1.5, effDt);
      train.brakeIntensity = damp(train.brakeIntensity, 0, 4.5, effDt);
      train.eewBeaconsActive = false;
      train.safeStopAchieved = true;
    }

    // Advance positions along elevated coastal viaduct with seamless portal wraparound
    train.shinkansenX += train.shinkansenSpeed * effDt;
    if (train.shinkansenX > VIADUCT_MAX_X) {
      train.shinkansenX = VIADUCT_MIN_X;
    }
    train.shuttleX -= train.shuttleSpeed * effDt;
    if (train.shuttleX < VIADUCT_MIN_X) {
      train.shuttleX = VIADUCT_MAX_X;
    }
    train.shinkansenSpeedKmh = Math.round(
      Math.max(0, Math.min(300, (train.shinkansenSpeed / SHINKANSEN_CRUISE_SPEED) * 270)),
    );

    // 2. Post-Quake Structural Inspection Recon Drone Kinematics
    let targetDx = 21.45;
    let targetDy = 2.04;
    let targetDz = 14.85;
    let targetYaw = -0.75;
    let targetPitch = 0;
    let targetRoll = 0;
    let targetSpin = 9.0;
    let targetScanOpacity = 0;

    if (phase === 'transit') {
      targetDy = 2.04 + Math.sin(t * 2.2) * 0.05;
      drone.scanBeamActive = false;
      drone.beaconColorHex = '#38bdf8';
      drone.inspectionProgress = 0;
    } else if (phase === 'eew_brake') {
      targetDx = 17.4 + Math.sin(t * 1.4) * 0.55;
      targetDy = 5.4 + Math.sin(t * 2.8) * 0.25;
      targetDz = 13.6 + Math.cos(t * 1.2) * 0.45;
      targetYaw = -1.02 + Math.sin(t * 0.9) * 0.14;
      targetPitch = 0.10;
      targetRoll = Math.cos(t * 1.4) * 0.08;
      targetSpin = 29.0;
      drone.scanBeamActive = false;
      drone.beaconColorHex = '#f59e0b';
      drone.inspectionProgress = 0;
    } else if (phase === 'swave_dampen') {
      const orbitA = t * 0.55;
      targetDx = 13.8 + Math.cos(orbitA) * 1.8;
      targetDy = 10.6 + Math.sin(t * 1.9) * 0.35;
      targetDz = 2.8 + Math.sin(orbitA) * 3.2;
      targetYaw = Math.atan2(8.4 - targetDx, 0.6 - targetDz);
      targetPitch = 0.09;
      targetRoll = -Math.sin(orbitA) * 0.08;
      targetSpin = 25.0;
      drone.scanBeamActive = false;
      drone.beaconColorHex = '#fbbf24';
      drone.inspectionProgress = 0;
    } else {
      // Phase 4: Sweep gracefully along Fixed-Base Tower A (Z=5.4) & LRB Tower B (Z=-4.2) facades
      const sweep = t * 0.72;
      targetDx = 12.1 + Math.sin(sweep * 2.0) * 0.85;
      targetDy = 6.2 + Math.sin(sweep * 1.35) * 2.4;
      targetDz = 0.6 + Math.cos(sweep * 0.85) * 5.8;
      targetYaw = Math.atan2(8.4 - targetDx, targetDz * 0.8 - targetDz);
      targetPitch = 0.07;
      targetRoll = Math.sin(sweep) * 0.09;
      targetSpin = 27.0;
      targetScanOpacity = 0.76 + 0.18 * Math.sin(t * 5.2);
      drone.scanBeamActive = true;
      drone.beaconColorHex = '#10b981';
      drone.inspectionProgress = Math.min(1, 0.25 + (pt / SEISMIC_PHASE_SPECS.drone_inspect.durationS) * 0.75);
    }

    drone.x = damp(drone.x, targetDx, 3.6, effDt);
    drone.y = damp(drone.y, targetDy, 3.6, effDt);
    drone.z = damp(drone.z, targetDz, 3.6, effDt);
    drone.yaw = damp(drone.yaw, targetYaw, 4.2, effDt);
    drone.pitch = damp(drone.pitch, targetPitch, 4.5, effDt);
    drone.roll = damp(drone.roll, targetRoll, 4.5, effDt);
    drone.rotorSpinRate = damp(drone.rotorSpinRate, targetSpin, 5.0, effDt);
    drone.scanBeamOpacity = damp(drone.scanBeamOpacity, targetScanOpacity, 6.0, effDt);

    // 3. Chief Seismologist & EEW Operator Natural Lifelike Motion
    operator.breathPhase = t * 2.15;
    this.blinkTimerS += dt;
    const blinkCycle = this.blinkTimerS % 3.6;
    operator.blinkClosed =
      blinkCycle > 3.44 ? Math.sin(((blinkCycle - 3.44) / 0.16) * Math.PI) : 0;

    let tgtHeadYaw = -0.18 + Math.sin(t * 0.65) * 0.14;
    let tgtHeadPitch = -0.04 + Math.sin(t * 0.9) * 0.04;
    let tgtRightRaise = 0.28 + Math.sin(t * 2.4) * 0.06;
    let tgtRightReach = 0.24 + Math.cos(t * 1.9) * 0.05;
    let tgtLeftRaise = 0.14 + Math.sin(t * 1.7 + 1.1) * 0.05;
    let tgtLean = 0.04;

    if (phase === 'eew_brake') {
      tgtHeadYaw = -0.34 + Math.sin(t * 1.6) * 0.08;
      tgtHeadPitch = -0.08;
      tgtRightRaise = 0.76 + Math.sin(t * 4.5) * 0.07;
      tgtRightReach = 0.90 + Math.sin(t * 4.5) * 0.06;
      tgtLeftRaise = 0.86 + Math.sin(t * 2.1) * 0.04;
      tgtLean = 0.14;
      operator.eewButtonPressed = true;
    } else if (phase === 'swave_dampen') {
      tgtHeadYaw = -0.44 + Math.sin(t * 1.2) * 0.10;
      tgtHeadPitch = 0.07;
      tgtRightRaise = 0.54 + Math.sin(t * 2.8) * 0.07;
      tgtRightReach = 0.60;
      tgtLeftRaise = 0.50 + Math.cos(t * 2.5) * 0.07;
      tgtLean = 0.12;
      operator.eewButtonPressed = false;
    } else if (phase === 'drone_inspect') {
      tgtHeadYaw = -0.26 + Math.sin(t * 0.85) * 0.16;
      tgtHeadPitch = 0.14 + Math.sin(t * 1.1) * 0.05;
      tgtRightRaise = 0.74 + Math.sin(t * 1.8) * 0.08;
      tgtRightReach = 0.46 + Math.cos(t * 1.6) * 0.06;
      tgtLeftRaise = 0.34 + Math.sin(t * 1.4) * 0.05;
      tgtLean = -0.02;
      operator.eewButtonPressed = false;
    } else {
      operator.eewButtonPressed = false;
    }

    operator.headYaw = damp(operator.headYaw, tgtHeadYaw, 5.2, effDt);
    operator.headPitch = damp(operator.headPitch, tgtHeadPitch, 5.2, effDt);
    operator.rightArmRaise = damp(operator.rightArmRaise, tgtRightRaise, 5.8, effDt);
    operator.rightArmReach = damp(operator.rightArmReach, tgtRightReach, 5.8, effDt);
    operator.leftArmRaise = damp(operator.leftArmRaise, tgtLeftRaise, 5.8, effDt);
    operator.torsoLean = damp(operator.torsoLean, tgtLean, 4.5, effDt);

    // 4. LRB Gold Damper Glow & Rooftop TMD Actuator State
    const tgtGold =
      phase === 'swave_dampen'
        ? 0.88 + 0.12 * Math.sin(t * 5.2)
        : phase === 'eew_brake'
          ? 0.36
          : phase === 'drone_inspect'
            ? 0.12
            : 0.05;
    const tgtAlert =
      phase === 'swave_dampen'
        ? 0.85 + 0.15 * Math.sin(t * 7.0)
        : phase === 'eew_brake'
          ? 0.5 + 0.25 * Math.sin(t * 8.0)
          : 0;
    const tgtEmerald =
      phase === 'drone_inspect' ? 0.88 + 0.12 * Math.sin(t * 3.2) : phase === 'transit' ? 0.16 : 0;

    dampers.lrbGoldGlow = damp(dampers.lrbGoldGlow, tgtGold, 5.0, effDt);
    dampers.fixedAlertPulse = damp(dampers.fixedAlertPulse, tgtAlert, 5.5, effDt);
    dampers.allClearEmeraldGlow = damp(dampers.allClearEmeraldGlow, tgtEmerald, 4.8, effDt);
    dampers.tmdStrokeX =
      phase === 'swave_dampen'
        ? Math.sin(t * 3.8) * 0.55
        : phase === 'eew_brake'
          ? Math.sin(t * 7.2) * 0.14
          : Math.sin(t * 1.4) * 0.03;

    return this.state;
  }
}
