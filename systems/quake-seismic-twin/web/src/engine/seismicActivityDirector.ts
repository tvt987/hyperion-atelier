/**
 * Wave 21B Living World Activity Director for QuakeSeismic Twin.
 * Pure deterministic 4-phase choreography state machine & kinematics solver
 * driving context-authentic non-human seismic & rail telemetry actors:
 *   1. Automated JMA Borehole Seismometer Observatory Tower & Phased-Array EEW Broadcast Beacon
 *   2. Elevated Shinkansen Bullet Train + Automated Emergency-Brake Signal Gantry & Track-Side Braking Arcs
 *   3. Base-Isolated LRB Gold Dampers & Rooftop TMD Counter-Mass
 *   4. Autonomous Structural-Inspection Quadcopter Drone with S-Wave & Post-Quake LiDAR Scanning Cone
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
export type StationBeaconMode = 'nominal' | 'eew_broadcast' | 'seismic_lock' | 'all_clear';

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
  signalGantryAlertActive: boolean;
  brakingArcsIntensity: number;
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
  scanBeamColorHex: string;
  lidarSweepPhase: number;
  beaconColorHex: string;
  inspectionProgress: number;
}

export interface StationObservatoryState {
  dishAzimuthRad: number;
  dishElevationRad: number;
  phasedArrayPulse: number;
  eewBroadcastActive: boolean;
  seismicLockState: StationBeaconMode;
  boreholeTelemetryLevelZ: number;
  boreholeTelemetryLevelN: number;
  boreholeTelemetryLevelE: number;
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
  station: StationObservatoryState;
  dampers: DamperGlowState;
}

export const VIADUCT_MIN_X = -11.4;
export const VIADUCT_MAX_X = 11.4;
export const SHINKANSEN_CRUISE_SPEED = 4.6;
export const SHUTTLE_CRUISE_SPEED = 3.4;
export const SHINKANSEN_EMERGENCY_DECEL = 3.8;
export const SHUTTLE_EMERGENCY_DECEL = 3.2;

// Azimuth angle from JMA Borehole Dish (20.48, 4.34, 16.68) directly toward Shinkansen Signal Gantry (8.8, 6.1, 18.2)
export const DISH_VIADUCT_LOCK_AZIMUTH = -1.442;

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
        shinkansenX: -1.2,
        shinkansenSpeed: SHINKANSEN_CRUISE_SPEED,
        shinkansenSpeedKmh: 270,
        shuttleX: -5.4,
        shuttleSpeed: SHUTTLE_CRUISE_SPEED,
        brakeIntensity: 0,
        eewBeaconsActive: false,
        signalGantryAlertActive: false,
        brakingArcsIntensity: 0,
        safeStopAchieved: false,
      },
      drone: {
        x: 21.45,
        y: 2.02,
        z: 14.85,
        yaw: -0.75,
        pitch: 0,
        roll: 0,
        rotorSpinRate: 8.5,
        scanBeamActive: false,
        scanBeamOpacity: 0,
        scanBeamColorHex: '#38bdf8',
        lidarSweepPhase: 0,
        beaconColorHex: '#38bdf8',
        inspectionProgress: 0,
      },
      station: {
        dishAzimuthRad: DISH_VIADUCT_LOCK_AZIMUTH + 0.25,
        dishElevationRad: 0.04,
        phasedArrayPulse: 0.22,
        eewBroadcastActive: false,
        seismicLockState: 'nominal',
        boreholeTelemetryLevelZ: 0.22,
        boreholeTelemetryLevelN: 0.18,
        boreholeTelemetryLevelE: 0.2,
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
    this.state.station.consoleStatusCode = spec.consoleStatusCode;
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
    const { train, drone, station, dampers } = this.state;
    const spec = SEISMIC_PHASE_SPECS[phase];
    this.state.eewAlertLevel = spec.eewAlertLevel;
    station.consoleStatusCode = spec.consoleStatusCode;

    if (phase === 'transit') {
      train.shinkansenSpeed = SHINKANSEN_CRUISE_SPEED;
      train.shinkansenSpeedKmh = 270;
      train.shuttleSpeed = SHUTTLE_CRUISE_SPEED;
      train.brakeIntensity = 0;
      train.eewBeaconsActive = false;
      train.signalGantryAlertActive = false;
      train.brakingArcsIntensity = 0;
      train.safeStopAchieved = false;
      if (train.shinkansenX < -7 || train.shinkansenX > 4.5) {
        train.shinkansenX = -1.2;
      }
      drone.x = 21.45;
      drone.y = 2.02;
      drone.z = 14.85;
      drone.yaw = -0.75;
      drone.pitch = 0;
      drone.roll = 0;
      drone.rotorSpinRate = 9.0;
      drone.scanBeamActive = false;
      drone.scanBeamOpacity = 0;
      drone.scanBeamColorHex = '#38bdf8';
      drone.beaconColorHex = '#38bdf8';
      drone.inspectionProgress = 0;

      station.dishAzimuthRad = DISH_VIADUCT_LOCK_AZIMUTH + 0.22;
      station.dishElevationRad = 0.05;
      station.phasedArrayPulse = 0.25;
      station.eewBroadcastActive = false;
      station.seismicLockState = 'nominal';
      station.boreholeTelemetryLevelZ = 0.22;
      station.boreholeTelemetryLevelN = 0.18;
      station.boreholeTelemetryLevelE = 0.2;

      dampers.lrbGoldGlow = 0.06;
      dampers.fixedAlertPulse = 0;
      dampers.allClearEmeraldGlow = 0.12;
      return;
    }

    if (phase === 'eew_brake') {
      // Position bullet train visibly on the scenic central-east viaduct right ahead of the Automated Signal Gantry (X=+8.8)
      train.shinkansenX = Math.max(-1.0, Math.min(0.6, train.shinkansenX));
      train.shinkansenSpeed = Math.min(train.shinkansenSpeed, SHINKANSEN_CRUISE_SPEED * 0.56);
      train.shinkansenSpeedKmh = Math.round((train.shinkansenSpeed / SHINKANSEN_CRUISE_SPEED) * 270);
      train.shuttleX = Math.max(-6.5, Math.min(4.8, train.shuttleX));
      train.shuttleSpeed = Math.min(train.shuttleSpeed, SHUTTLE_CRUISE_SPEED * 0.52);
      train.brakeIntensity = 0.94;
      train.eewBeaconsActive = true;
      train.signalGantryAlertActive = true;
      train.brakingArcsIntensity = 0.98;
      train.safeStopAchieved = train.shinkansenSpeed <= 0.05;

      drone.x = 16.2;
      drone.y = 6.2;
      drone.z = 13.4;
      drone.yaw = -1.18;
      drone.pitch = 0.1;
      drone.roll = -0.05;
      drone.rotorSpinRate = 28.0;
      drone.scanBeamActive = false;
      drone.scanBeamOpacity = 0;
      drone.scanBeamColorHex = '#38bdf8';
      drone.beaconColorHex = '#f59e0b';

      // Lock JMA Borehole Phased-Array EEW Dish upward onto Shinkansen Signal Gantry RX Dish
      station.dishAzimuthRad = DISH_VIADUCT_LOCK_AZIMUTH;
      station.dishElevationRad = -0.14;
      station.phasedArrayPulse = 1.0;
      station.eewBroadcastActive = true;
      station.seismicLockState = 'eew_broadcast';
      station.boreholeTelemetryLevelZ = 0.78;
      station.boreholeTelemetryLevelN = 0.52;
      station.boreholeTelemetryLevelE = 0.48;

      dampers.lrbGoldGlow = 0.34;
      dampers.fixedAlertPulse = 0.45;
      dampers.allClearEmeraldGlow = 0;
      return;
    }

    if (phase === 'swave_dampen') {
      // Bullet train has safely halted ahead of Signal Gantry BEFORE destructive S-wave arrives
      train.shinkansenX = Math.max(-1.2, Math.min(1.0, train.shinkansenX));
      train.shinkansenSpeed = 0;
      train.shinkansenSpeedKmh = 0;
      train.shuttleSpeed = 0;
      train.brakeIntensity = 0.76;
      train.eewBeaconsActive = true;
      train.signalGantryAlertActive = true;
      train.brakingArcsIntensity = 0.78;
      train.safeStopAchieved = true;

      // Autonomous Inspection Drone actively deploys sweeping cyan-amber LiDAR cone over LRB Skyscrapers during S-Wave!
      drone.x = 13.4;
      drone.y = 8.4;
      drone.z = -1.8;
      drone.yaw = Math.atan2(8.4 - drone.x, -4.2 - drone.z);
      drone.pitch = 0.08;
      drone.roll = 0.04;
      drone.rotorSpinRate = 26.5;
      drone.scanBeamActive = true;
      drone.scanBeamOpacity = 0.86;
      drone.scanBeamColorHex = '#38bdf8';
      drone.beaconColorHex = '#fbbf24';
      drone.inspectionProgress = 0.15;

      station.dishAzimuthRad = -2.35;
      station.dishElevationRad = 0.08;
      station.phasedArrayPulse = 0.85;
      station.eewBroadcastActive = false;
      station.seismicLockState = 'seismic_lock';
      station.boreholeTelemetryLevelZ = 0.84;
      station.boreholeTelemetryLevelN = 0.96;
      station.boreholeTelemetryLevelE = 0.92;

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
    train.signalGantryAlertActive = false;
    train.brakingArcsIntensity = 0;
    train.safeStopAchieved = true;

    drone.x = 12.2;
    drone.y = 7.2;
    drone.z = 1.6;
    drone.yaw = Math.atan2(8.4 - drone.x, -0.5 - drone.z);
    drone.pitch = 0.06;
    drone.roll = 0.04;
    drone.rotorSpinRate = 26.0;
    drone.scanBeamActive = true;
    drone.scanBeamOpacity = 0.88;
    drone.scanBeamColorHex = '#10b981';
    drone.beaconColorHex = '#10b981';
    drone.inspectionProgress = 0.25;

    station.dishAzimuthRad = -2.05;
    station.dishElevationRad = 0.14;
    station.phasedArrayPulse = 0.45;
    station.eewBroadcastActive = false;
    station.seismicLockState = 'all_clear';
    station.boreholeTelemetryLevelZ = 0.18;
    station.boreholeTelemetryLevelN = 0.16;
    station.boreholeTelemetryLevelE = 0.15;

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
    const { train, drone, station, dampers, phase } = this.state;

    // 1. Shinkansen, Commuter Shuttle & Automated Emergency-Brake Signal Gantry Kinematics
    if (phase === 'transit') {
      train.shinkansenSpeed = damp(train.shinkansenSpeed, SHINKANSEN_CRUISE_SPEED, 2.2, effDt);
      train.shuttleSpeed = damp(train.shuttleSpeed, SHUTTLE_CRUISE_SPEED, 2.2, effDt);
      train.brakeIntensity = damp(train.brakeIntensity, 0, 5.0, effDt);
      train.brakingArcsIntensity = damp(train.brakingArcsIntensity, 0, 5.5, effDt);
      train.eewBeaconsActive = false;
      train.signalGantryAlertActive = false;
      train.safeStopAchieved = false;
    } else if (phase === 'eew_brake') {
      // Regenerative magnetic emergency deceleration to 0 BEFORE S-wave arrives
      train.shinkansenSpeed = Math.max(0, train.shinkansenSpeed - SHINKANSEN_EMERGENCY_DECEL * effDt);
      train.shuttleSpeed = Math.max(0, train.shuttleSpeed - SHUTTLE_EMERGENCY_DECEL * effDt);
      const activeBrake = train.shinkansenSpeed > 0.04 ? 1.0 : 0.82;
      train.brakeIntensity = damp(train.brakeIntensity, activeBrake, 7.0, effDt);
      train.brakingArcsIntensity = damp(
        train.brakingArcsIntensity,
        0.88 + 0.12 * Math.sin(t * 11.0),
        8.0,
        effDt,
      );
      train.eewBeaconsActive = true;
      train.signalGantryAlertActive = true;
      train.safeStopAchieved = train.shinkansenSpeed <= 0.04 && train.shuttleSpeed <= 0.04;
    } else if (phase === 'swave_dampen') {
      train.shinkansenSpeed = 0;
      train.shuttleSpeed = 0;
      train.brakeIntensity = 0.66 + 0.16 * Math.sin(t * 6.5);
      train.brakingArcsIntensity = 0.68 + 0.18 * Math.sin(t * 7.5);
      train.eewBeaconsActive = true;
      train.signalGantryAlertActive = true;
      train.safeStopAchieved = true;
    } else {
      // Phase 4: All-Clear cautious post-inspection service resumption
      const resumeSpeed = pt > 1.8 ? 1.65 : 0.75;
      train.shinkansenSpeed = damp(train.shinkansenSpeed, resumeSpeed, 1.5, effDt);
      train.shuttleSpeed = damp(train.shuttleSpeed, resumeSpeed * 0.78, 1.5, effDt);
      train.brakeIntensity = damp(train.brakeIntensity, 0, 4.5, effDt);
      train.brakingArcsIntensity = damp(train.brakingArcsIntensity, 0, 5.0, effDt);
      train.eewBeaconsActive = false;
      train.signalGantryAlertActive = false;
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

    // 2. Autonomous Structural-Inspection Quadcopter Drone Kinematics & Active LiDAR Scan Cone
    let targetDx = 21.45;
    let targetDy = 2.02;
    let targetDz = 14.85;
    let targetYaw = -0.75;
    let targetPitch = 0;
    let targetRoll = 0;
    let targetSpin = 9.0;
    let targetScanOpacity = 0;

    drone.lidarSweepPhase = (t * 1.35) % 1.0;

    if (phase === 'transit') {
      targetDy = 2.02 + Math.sin(t * 2.2) * 0.04;
      drone.scanBeamActive = false;
      drone.scanBeamColorHex = '#38bdf8';
      drone.beaconColorHex = '#38bdf8';
      drone.inspectionProgress = 0;
    } else if (phase === 'eew_brake') {
      targetDx = 16.4 + Math.sin(t * 1.4) * 0.45;
      targetDy = 5.9 + Math.sin(t * 2.6) * 0.22;
      targetDz = 13.5 + Math.cos(t * 1.2) * 0.45;
      targetYaw = -1.16 + Math.sin(t * 0.9) * 0.12;
      targetPitch = 0.09;
      targetRoll = Math.cos(t * 1.4) * 0.07;
      targetSpin = 29.0;
      drone.scanBeamActive = false;
      drone.scanBeamColorHex = '#38bdf8';
      drone.beaconColorHex = '#f59e0b';
      drone.inspectionProgress = 0;
    } else if (phase === 'swave_dampen') {
      // Upgraded S-Wave active LiDAR scanning orbit sweeping LRB Base-Isolated Tower B (Z=-4.2) & Tower A (Z=+5.4)
      const orbitA = t * 0.62;
      targetDx = 13.4 + Math.cos(orbitA) * 1.1;
      targetDy = 8.0 + Math.sin(t * 1.55) * 1.65;
      targetDz = -1.4 + Math.sin(orbitA * 0.85) * 3.8;
      // Aim forward LiDAR turret directly toward LRB Base-Isolated Skyscraper Core (x=8.4, z=-3.6)
      targetYaw = Math.atan2(8.4 - targetDx, -3.6 - targetDz);
      targetPitch = 0.08;
      targetRoll = -Math.sin(orbitA) * 0.07;
      targetSpin = 27.0;
      targetScanOpacity = 0.78 + 0.18 * Math.sin(t * 6.2);
      drone.scanBeamActive = true;
      drone.scanBeamColorHex = '#38bdf8';
      drone.beaconColorHex = '#fbbf24';
      drone.inspectionProgress = Math.min(0.65, 0.15 + (pt / SEISMIC_PHASE_SPECS.swave_dampen.durationS) * 0.5);
    } else {
      // Phase 4: Post-quake emerald LiDAR all-clear sweep along both waterfront towers
      const sweep = t * 0.72;
      targetDx = 12.1 + Math.sin(sweep * 2.0) * 0.85;
      targetDy = 6.2 + Math.sin(sweep * 1.35) * 2.4;
      targetDz = 0.6 + Math.cos(sweep * 0.85) * 5.8;
      const aimZ = targetDz >= 0.6 ? 5.4 : -4.2;
      targetYaw = Math.atan2(8.4 - targetDx, aimZ - targetDz);
      targetPitch = 0.07;
      targetRoll = Math.sin(sweep) * 0.09;
      targetSpin = 27.0;
      targetScanOpacity = 0.78 + 0.18 * Math.sin(t * 5.2);
      drone.scanBeamActive = true;
      drone.scanBeamColorHex = '#10b981';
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

    // 3. Automated JMA Borehole Seismometer Observatory Tower & Phased-Array EEW Broadcast Dish
    let tgtDishAz = DISH_VIADUCT_LOCK_AZIMUTH + Math.sin(t * 0.55) * 0.42;
    let tgtDishEl = 0.04 + Math.sin(t * 0.9) * 0.04;
    let tgtPulse = 0.24 + 0.08 * Math.sin(t * 2.4);
    let tgtZ = 0.2 + 0.08 * Math.abs(Math.sin(t * 2.8));
    let tgtN = 0.16 + 0.07 * Math.abs(Math.sin(t * 2.2 + 1.1));
    let tgtE = 0.18 + 0.07 * Math.abs(Math.sin(t * 2.5 + 2.3));

    if (phase === 'eew_brake') {
      // Lock phased-array microwave dish upward onto Shinkansen Signal Gantry RX Dish & blast cyan P-Wave EEW rings
      tgtDishAz = DISH_VIADUCT_LOCK_AZIMUTH + Math.sin(t * 1.8) * 0.025;
      tgtDishEl = -0.14;
      tgtPulse = 0.88 + 0.12 * Math.sin(t * 10.0);
      tgtZ = 0.65 + 0.32 * Math.abs(Math.sin(t * 13.0));
      tgtN = 0.42 + 0.24 * Math.abs(Math.sin(t * 11.0 + 0.8));
      tgtE = 0.4 + 0.22 * Math.abs(Math.sin(t * 12.0 + 1.9));
      station.eewBroadcastActive = true;
      station.seismicLockState = 'eew_broadcast';
    } else if (phase === 'swave_dampen') {
      // Track twin skyscraper telemetry links under full S-Wave shear excitation
      tgtDishAz = -2.35 + Math.sin(t * 0.9) * 0.18;
      tgtDishEl = 0.08;
      tgtPulse = 0.78 + 0.18 * Math.sin(t * 7.2);
      tgtZ = 0.62 + 0.3 * Math.abs(Math.sin(t * 7.8));
      tgtN = 0.74 + 0.25 * Math.abs(Math.sin(t * 6.4 + 0.6));
      tgtE = 0.72 + 0.26 * Math.abs(Math.sin(t * 5.9 + 1.7));
      station.eewBroadcastActive = false;
      station.seismicLockState = 'seismic_lock';
    } else if (phase === 'drone_inspect') {
      // Track autonomous inspection drone telemetry downlink
      tgtDishAz = Math.atan2(drone.x - 20.45, drone.z - 16.55);
      tgtDishEl = 0.16;
      tgtPulse = 0.42 + 0.1 * Math.sin(t * 3.0);
      tgtZ = 0.16 + 0.05 * Math.abs(Math.sin(t * 2.2));
      tgtN = 0.14 + 0.05 * Math.abs(Math.sin(t * 1.9 + 1.2));
      tgtE = 0.14 + 0.05 * Math.abs(Math.sin(t * 2.1 + 2.4));
      station.eewBroadcastActive = false;
      station.seismicLockState = 'all_clear';
    } else {
      station.eewBroadcastActive = false;
      station.seismicLockState = 'nominal';
    }

    station.dishAzimuthRad = damp(station.dishAzimuthRad, tgtDishAz, 5.2, effDt);
    station.dishElevationRad = damp(station.dishElevationRad, tgtDishEl, 5.0, effDt);
    station.phasedArrayPulse = damp(station.phasedArrayPulse, tgtPulse, 6.0, effDt);
    station.boreholeTelemetryLevelZ = damp(station.boreholeTelemetryLevelZ, tgtZ, 8.5, effDt);
    station.boreholeTelemetryLevelN = damp(station.boreholeTelemetryLevelN, tgtN, 8.5, effDt);
    station.boreholeTelemetryLevelE = damp(station.boreholeTelemetryLevelE, tgtE, 8.5, effDt);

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
