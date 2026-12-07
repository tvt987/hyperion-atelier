export const SUPERPOD_RACK_XS: readonly [number, number, number, number] = [
  -4.95, -1.65, 1.65, 4.95,
];

export type SuperPodActivityPhase =
  | "tensor_train"
  | "ring_allreduce"
  | "hot_spare_swap"
  | "goodput_lock";

export const SUPERPOD_ACTIVITY_PHASES: readonly SuperPodActivityPhase[] = [
  "tensor_train",
  "ring_allreduce",
  "hot_spare_swap",
  "goodput_lock",
];

export const DEFAULT_PHASE_DURATION_SEC = 10.0;
export const MAX_DIRECTOR_DT = 0.05;
export const WALKWAY_CENTER_Z = 3.88;
export const ROBOT_RAIL_Z = WALKWAY_CENTER_Z;
export const CONSOLE_OFFSET_X = 1.44;
export const CONSOLE_OFFSET_Z = 0.04;
export const RACK2_HOT_BLADE_Y = 3.255;

export type BladeSwapperMode =
  | "aisle_patrol"
  | "optical_align"
  | "blade_extract_swap"
  | "goodput_verify";

export type SwapCycleStage =
  | "stowed"
  | "extracting_hot"
  | "indexing_spare"
  | "inserting_cold";

export type BusBarVisualMode =
  | "copper_cyan"
  | "allreduce_surge"
  | "hot_spare_reroute"
  | "goodput_emerald";

export interface SuperPodPhaseConfig {
  readonly phase: SuperPodActivityPhase;
  readonly stepNumber: 1 | 2 | 3 | 4;
  readonly shuttleSpeedMultiplier: number;
  readonly busBarMode: BusBarVisualMode;
  readonly robotAnchorX: number;
  readonly robotPatrolAmplitude: number;
  readonly robotPatrolSpeed: number;
  readonly robotBaseTurretYaw: number;
  readonly robotMode: BladeSwapperMode;
  readonly robotMastExtendTarget: number;
  readonly robotElevatorTargetY: number;
  readonly droneAnchor: readonly [number, number, number];
  readonly droneOrbitAmp: readonly [number, number, number];
  readonly droneScanIntensity: number;
  readonly cduFlowRateTarget: number;
  readonly rackAlarmIndex: number | null;
  readonly hotSpareRackIndex: number | null;
  readonly goodputHaloIntensity: number;
  readonly telemetryTitle: string;
  readonly telemetryMetricA: string;
  readonly telemetryMetricB: string;
  readonly telemetryBadge: string;
  readonly telemetryAccentHex: string;
}

export const SUPERPOD_PHASE_CONFIGS: Record<SuperPodActivityPhase, SuperPodPhaseConfig> = {
  tensor_train: {
    phase: "tensor_train",
    stepNumber: 1,
    shuttleSpeedMultiplier: 1.0,
    busBarMode: "copper_cyan",
    robotAnchorX: -0.82,
    robotPatrolAmplitude: 0.65,
    robotPatrolSpeed: 0.36,
    robotBaseTurretYaw: -0.32,
    robotMode: "aisle_patrol",
    robotMastExtendTarget: 0.06,
    robotElevatorTargetY: 1.24,
    droneAnchor: [-2.15, 4.18, 2.78],
    droneOrbitAmp: [2.25, 0.22, 0.2],
    droneScanIntensity: 0.56,
    cduFlowRateTarget: 0.62,
    rackAlarmIndex: null,
    hotSpareRackIndex: null,
    goodputHaloIntensity: 0.0,
    telemetryTitle: "NVLINK 5.0 TENSOR TRAIN",
    telemetryMetricA: "1.8 TB/s | GANTRY ARMED",
    telemetryMetricB: "CDU 184 L/MIN | 24.5 C",
    telemetryBadge: "TRAINING",
    telemetryAccentHex: "#f59e0b",
  },
  ring_allreduce: {
    phase: "ring_allreduce",
    stepNumber: 2,
    shuttleSpeedMultiplier: 2.35,
    busBarMode: "allreduce_surge",
    robotAnchorX: -0.22,
    robotPatrolAmplitude: 0.95,
    robotPatrolSpeed: 0.5,
    robotBaseTurretYaw: -0.24,
    robotMode: "optical_align",
    robotMastExtendTarget: 0.42,
    robotElevatorTargetY: 1.72,
    droneAnchor: [0.0, 4.46, 2.74],
    droneOrbitAmp: [4.1, 0.2, 0.18],
    droneScanIntensity: 0.72,
    cduFlowRateTarget: 0.82,
    rackAlarmIndex: null,
    hotSpareRackIndex: null,
    goodputHaloIntensity: 0.16,
    telemetryTitle: "RING ALLREDUCE SYNC",
    telemetryMetricA: "800G IB-XDR | BusBW 412 GB/s",
    telemetryMetricB: "CDU BOOST 224 L/MIN | IR SWEEP",
    telemetryBadge: "ALLREDUCE",
    telemetryAccentHex: "#06b6d4",
  },
  hot_spare_swap: {
    phase: "hot_spare_swap",
    stepNumber: 3,
    shuttleSpeedMultiplier: 1.85,
    busBarMode: "hot_spare_reroute",
    robotAnchorX: SUPERPOD_RACK_XS[2],
    robotPatrolAmplitude: 0.0,
    robotPatrolSpeed: 0.0,
    robotBaseTurretYaw: -Math.PI,
    robotMode: "blade_extract_swap",
    robotMastExtendTarget: 1.0,
    robotElevatorTargetY: RACK2_HOT_BLADE_Y - 0.1,
    droneAnchor: [SUPERPOD_RACK_XS[2] - 0.45, 4.32, 2.68],
    droneOrbitAmp: [0.32, 0.12, 0.1],
    droneScanIntensity: 1.0,
    cduFlowRateTarget: 1.0,
    rackAlarmIndex: 2,
    hotSpareRackIndex: 3,
    goodputHaloIntensity: 0.0,
    telemetryTitle: "AUTO BLADE-SWAPPER ACTIVE",
    telemetryMetricA: "EXTRACT R2-B11 89.4 C",
    telemetryMetricB: "INSERT COLD SPARE | 0 LOST STEPS",
    telemetryBadge: "SWAP BAY",
    telemetryAccentHex: "#f43f5e",
  },
  goodput_lock: {
    phase: "goodput_lock",
    stepNumber: 4,
    shuttleSpeedMultiplier: 1.45,
    busBarMode: "goodput_emerald",
    robotAnchorX: -0.45,
    robotPatrolAmplitude: 0.28,
    robotPatrolSpeed: 0.28,
    robotBaseTurretYaw: -0.3,
    robotMode: "goodput_verify",
    robotMastExtendTarget: 0.2,
    robotElevatorTargetY: 1.38,
    droneAnchor: [2.55, 4.35, 2.72],
    droneOrbitAmp: [1.35, 0.16, 0.16],
    droneScanIntensity: 0.46,
    cduFlowRateTarget: 0.72,
    rackAlarmIndex: null,
    hotSpareRackIndex: 3,
    goodputHaloIntensity: 1.0,
    telemetryTitle: "99.4% GOODPUT LOCKED",
    telemetryMetricA: "ETTR 99.4% | COLD SPARE ONLINE",
    telemetryMetricB: "CDU LAMINAR 196 L/MIN OK",
    telemetryBadge: "LOCKED",
    telemetryAccentHex: "#10b981",
  },
};

export interface SuperPodActorKinematics {
  phase: SuperPodActivityPhase;
  phaseIndex: number;
  phaseElapsedSec: number;
  phaseProgress: number;
  autoCycle: boolean;
  totalTimeSec: number;

  // Primary Actor: Rail-Mounted Autonomous Hot-Spare GPU Blade-Swapper Robot
  robotX: number;
  robotZ: number;
  robotWheelSpin: number;
  robotTurretYaw: number;
  robotMastExtend: number;
  robotElevatorY: number;
  robotLeadScrewAngle: number;
  robotForkExtend: number;
  robotForkClamp: number;
  robotHotBladePull: number;
  robotColdSpareInsert: number;
  robotSwapStage: SwapCycleStage;
  robotRailClampLocked: number;
  robotLidarAngle: number;
  robotBeaconPulse: number;

  // Coupled Rail-Mounted Diagnostic NVLink Telemetry Console
  consoleX: number;
  consoleZ: number;
  consoleYaw: number;
  consoleWheelSpin: number;

  // Secondary Actor A: Autonomous Thermal-IR Inspection Quadcopter Drone
  droneX: number;
  droneY: number;
  droneZ: number;
  droneYaw: number;
  dronePitch: number;
  droneRoll: number;
  droneRotorAngle: number;
  droneScanIntensity: number;
  droneScanSweep: number;
  droneThermographyMode: number; // 0 = cyan/amber sweep, 1 = fiery thermal lock, -1 = emerald verify

  // Secondary Actor B: Animated CDU Liquid-Cooling Manifold Flow Gauges
  cduFlowPhase: number;
  cduFlowRateNorm: number;
  cduPressureNeedleAngle: number;
  cduImpellerAngle: number;

  // Dynamic SuperPOD Infrastructure Signals
  rackAlarmIntensity: number;
  rackAlarmPulse: number;
  hotSpareRerouteIntensity: number;
  goodputHaloScale: number;
  goodputHaloRotation: number;
  shuttlePhase: number;
  shuttleSpeed: number;
}

export interface DirectorStepOptions {
  readonly isPlaying?: boolean;
  readonly reducedMotion?: boolean;
}

export function clampDirectorDt(rawDtSec: number, maxDt = MAX_DIRECTOR_DT): number {
  if (!Number.isFinite(rawDtSec) || rawDtSec <= 0) {
    return 0;
  }
  return rawDtSec > maxDt ? maxDt : rawDtSec;
}

function expAlpha(speed: number, dt: number): number {
  return 1 - Math.exp(-Math.max(0, speed) * Math.max(0, dt));
}

function shortestAngleDiff(from: number, to: number): number {
  const twoPi = Math.PI * 2;
  let d = (to - from) % twoPi;
  if (d > Math.PI) d -= twoPi;
  if (d <= -Math.PI) d += twoPi;
  return d;
}

export class SuperPodActivityDirector {
  private readonly phaseDurationSec: number;
  private readonly state: SuperPodActorKinematics;
  private onPhaseAutoAdvance?: (nextPhase: SuperPodActivityPhase) => void;

  public constructor(options?: {
    readonly initialPhase?: SuperPodActivityPhase;
    readonly autoCycle?: boolean;
    readonly phaseDurationSec?: number;
    readonly onPhaseAutoAdvance?: (nextPhase: SuperPodActivityPhase) => void;
  }) {
    const initialPhase = options?.initialPhase ?? "tensor_train";
    const cfg = SUPERPOD_PHASE_CONFIGS[initialPhase];
    this.phaseDurationSec = Math.max(2.0, options?.phaseDurationSec ?? DEFAULT_PHASE_DURATION_SEC);
    this.onPhaseAutoAdvance = options?.onPhaseAutoAdvance;

    this.state = {
      phase: initialPhase,
      phaseIndex: SUPERPOD_ACTIVITY_PHASES.indexOf(initialPhase),
      phaseElapsedSec: 0,
      phaseProgress: 0,
      autoCycle: options?.autoCycle ?? true,
      totalTimeSec: 0,

      robotX: cfg.robotAnchorX,
      robotZ: ROBOT_RAIL_Z,
      robotWheelSpin: 0,
      robotTurretYaw: cfg.robotBaseTurretYaw,
      robotMastExtend: cfg.robotMastExtendTarget,
      robotElevatorY: cfg.robotElevatorTargetY,
      robotLeadScrewAngle: 0,
      robotForkExtend: initialPhase === "hot_spare_swap" ? 0.85 : 0.18,
      robotForkClamp: initialPhase === "hot_spare_swap" ? 1.0 : 0.15,
      robotHotBladePull: initialPhase === "hot_spare_swap" ? 0.55 : 0.0,
      robotColdSpareInsert: 0.0,
      robotSwapStage: initialPhase === "hot_spare_swap" ? "extracting_hot" : "stowed",
      robotRailClampLocked: initialPhase === "hot_spare_swap" ? 1.0 : 0.0,
      robotLidarAngle: 0,
      robotBeaconPulse: 0.7,

      consoleX: cfg.robotAnchorX + CONSOLE_OFFSET_X,
      consoleZ: ROBOT_RAIL_Z + CONSOLE_OFFSET_Z,
      consoleYaw: 0.36,
      consoleWheelSpin: 0,

      droneX: cfg.droneAnchor[0],
      droneY: cfg.droneAnchor[1],
      droneZ: cfg.droneAnchor[2],
      droneYaw: Math.PI,
      dronePitch: 0.14,
      droneRoll: 0,
      droneRotorAngle: 0,
      droneScanIntensity: cfg.droneScanIntensity,
      droneScanSweep: 0,
      droneThermographyMode:
        initialPhase === "hot_spare_swap" ? 1 : initialPhase === "goodput_lock" ? -1 : 0,

      cduFlowPhase: 0,
      cduFlowRateNorm: cfg.cduFlowRateTarget,
      cduPressureNeedleAngle: -0.6 + cfg.cduFlowRateTarget * 1.45,
      cduImpellerAngle: 0,

      rackAlarmIntensity: cfg.rackAlarmIndex !== null ? 1 : 0,
      rackAlarmPulse: 0.8,
      hotSpareRerouteIntensity: cfg.hotSpareRackIndex !== null ? 1 : 0,
      goodputHaloScale: cfg.goodputHaloIntensity,
      goodputHaloRotation: 0,
      shuttlePhase: 0,
      shuttleSpeed: cfg.shuttleSpeedMultiplier,
    };
  }

  public getPhase(): SuperPodActivityPhase {
    return this.state.phase;
  }

  public getAutoCycle(): boolean {
    return this.state.autoCycle;
  }

  public getPhaseConfig(phase: SuperPodActivityPhase = this.state.phase): SuperPodPhaseConfig {
    return SUPERPOD_PHASE_CONFIGS[phase];
  }

  public getSnapshot(): Readonly<SuperPodActorKinematics> {
    return this.state;
  }

  public setPhase(phase: SuperPodActivityPhase, disableAutoCycle = false): void {
    const idx = SUPERPOD_ACTIVITY_PHASES.indexOf(phase);
    if (idx < 0) return;
    if (this.state.phase !== phase) {
      this.state.phase = phase;
      this.state.phaseIndex = idx;
      this.state.phaseElapsedSec = 0;
      this.state.phaseProgress = 0;
    }
    if (disableAutoCycle) {
      this.state.autoCycle = false;
    }
  }

  public setAutoCycle(enabled: boolean): void {
    this.state.autoCycle = enabled;
  }

  public nextPhase(): SuperPodActivityPhase {
    const nextIdx = (this.state.phaseIndex + 1) % SUPERPOD_ACTIVITY_PHASES.length;
    const next = SUPERPOD_ACTIVITY_PHASES[nextIdx];
    this.state.phase = next;
    this.state.phaseIndex = nextIdx;
    this.state.phaseElapsedSec = 0;
    this.state.phaseProgress = 0;
    return next;
  }

  public step(rawDtSec: number, opts?: DirectorStepOptions): Readonly<SuperPodActorKinematics> {
    const dt = clampDirectorDt(rawDtSec);
    const isPlaying = opts?.isPlaying ?? true;
    const reducedMotion = opts?.reducedMotion ?? false;
    const motionScale = !isPlaying ? 0 : reducedMotion ? 0.2 : 1.0;
    const effDt = dt * motionScale;

    this.state.totalTimeSec += effDt;
    if (isPlaying) {
      this.state.phaseElapsedSec += dt;
      if (this.state.autoCycle && this.state.phaseElapsedSec >= this.phaseDurationSec) {
        const next = this.nextPhase();
        this.onPhaseAutoAdvance?.(next);
      }
      this.state.phaseProgress = Math.min(1, this.state.phaseElapsedSec / this.phaseDurationSec);
    }

    const cfg = SUPERPOD_PHASE_CONFIGS[this.state.phase];
    const t = this.state.totalTimeSec;
    const isSwapMode = cfg.robotMode === "blade_extract_swap";
    const moveAlpha = reducedMotion
      ? 1.0
      : expAlpha(isSwapMode ? 12.5 : 6.8, Math.max(dt, 0.001));
    const fastAlpha = reducedMotion ? 1.0 : expAlpha(12.0, Math.max(dt, 0.001));

    // -----------------------------------------------------------------------
    // 1. Rail-Mounted Autonomous Hot-Spare GPU Blade-Swapper Robot Kinematics
    // -----------------------------------------------------------------------
    const patrolOffset =
      cfg.robotPatrolAmplitude > 0
        ? Math.sin(t * cfg.robotPatrolSpeed) * cfg.robotPatrolAmplitude
        : 0;
    const targetRobotX = Math.max(-4.5, Math.min(3.4, cfg.robotAnchorX + patrolOffset));
    const prevRobotX = this.state.robotX;
    this.state.robotX += (targetRobotX - this.state.robotX) * moveAlpha;
    this.state.robotZ = ROBOT_RAIL_Z;

    const dxRobot = this.state.robotX - prevRobotX;
    this.state.robotWheelSpin += dxRobot * 8.2;

    // Slewing ring rotates cleanly counter-clockwise into the open aisle away from Telemetry Console
    const targetYaw = isSwapMode
      ? -Math.PI
      : cfg.robotBaseTurretYaw + Math.sin(t * 0.65) * 0.07;
    this.state.robotTurretYaw += shortestAngleDiff(this.state.robotTurretYaw, targetYaw) * moveAlpha;

    // Mechanical safety interlock: engage fork extraction once robot docks squarely in front of RACK-02
    const dockedAtRack2 =
      isSwapMode &&
      Math.abs(this.state.robotX - SUPERPOD_RACK_XS[2]) < 0.42 &&
      Math.abs(shortestAngleDiff(this.state.robotTurretYaw, -Math.PI)) < 0.32;

    // Multi-stage deterministic hydraulic blade-swap choreography during Phase 3
    let targetElevatorY = cfg.robotElevatorTargetY;
    let targetMastExtend = cfg.robotMastExtendTarget;
    let targetForkExtend = 0.14;
    let targetForkClamp = 0.12;
    let targetHotPull = 0.0;
    let targetColdInsert = 0.0;
    let targetRailLock = 0.0;
    let swapStage: SwapCycleStage = "stowed";

    if (isSwapMode) {
      targetRailLock = 1.0;
      const cycleU = (this.state.phaseElapsedSec % 6.0) / 6.0;
      if (!dockedAtRack2) {
        // Rapidly elevate telescopic mast & retract forks safely while gliding onto RACK-02 bay
        swapStage = "stowed";
        targetElevatorY = RACK2_HOT_BLADE_Y - 0.12;
        targetMastExtend = 1.0;
        targetForkExtend = 0.12;
        targetForkClamp = 0.15;
        targetHotPull = 0.0;
        targetColdInsert = 0.0;
      } else if (cycleU < 0.38) {
        // Stage A: Extend twin hydraulic forks to RACK-02 B11, clamp & slide out throttled 89C GPU blade
        const k = cycleU / 0.38;
        swapStage = "extracting_hot";
        targetElevatorY = RACK2_HOT_BLADE_Y - 0.12;
        targetMastExtend = 1.0;
        targetForkExtend = 0.72 + 0.28 * Math.sin(k * Math.PI * 0.5);
        targetForkClamp = 1.0;
        targetHotPull = 0.28 + 0.72 * k;
        targetColdInsert = 0.0;
      } else if (cycleU < 0.56) {
        // Stage B: Index hydraulic lift carriage to align chilled emerald cold-spare cassette with R2-B11
        const k = (cycleU - 0.38) / 0.18;
        swapStage = "indexing_spare";
        targetElevatorY = RACK2_HOT_BLADE_Y - 0.12 + k * 0.28;
        targetMastExtend = 1.0;
        targetForkExtend = 0.64;
        targetForkClamp = 1.0;
        targetHotPull = 1.0;
        targetColdInsert = 0.0;
      } else if (cycleU < 0.88) {
        // Stage C: Telescope twin precision hydraulic forks to insert fresh emerald-cyan cold spare into RACK-02
        const k = (cycleU - 0.56) / 0.32;
        swapStage = "inserting_cold";
        targetElevatorY = RACK2_HOT_BLADE_Y + 0.16;
        targetMastExtend = 1.0;
        targetForkExtend = 0.64 + 0.36 * Math.sin(k * Math.PI * 0.5);
        targetForkClamp = k < 0.86 ? 1.0 : 0.2;
        targetHotPull = 1.0;
        targetColdInsert = k;
      } else {
        // Stage D: Smooth retract after locking fresh cold spare home
        const k = (cycleU - 0.88) / 0.12;
        swapStage = "stowed";
        targetElevatorY = RACK2_HOT_BLADE_Y + 0.16 - k * 0.28;
        targetMastExtend = 1.0;
        targetForkExtend = 1.0 - k * 0.45;
        targetForkClamp = 0.15;
        targetHotPull = 1.0 - k * 0.65;
        targetColdInsert = 1.0;
      }
    } else if (cfg.robotMode === "optical_align") {
      targetForkExtend = 0.22 + Math.sin(t * 1.8) * 0.05;
      targetForkClamp = 0.35;
      targetElevatorY = cfg.robotElevatorTargetY + Math.sin(t * 1.2) * 0.12;
    } else if (cfg.robotMode === "goodput_verify") {
      targetForkExtend = 0.12;
      targetForkClamp = 0.1;
      targetElevatorY = cfg.robotElevatorTargetY + Math.sin(t * 1.1) * 0.06;
    } else {
      // aisle_patrol
      targetForkExtend = 0.16 + Math.sin(t * 1.35) * 0.04;
      targetForkClamp = 0.22;
      targetElevatorY = cfg.robotElevatorTargetY + Math.sin(t * 1.15) * 0.08;
    }

    const prevElevY = this.state.robotElevatorY;
    this.state.robotElevatorY += (targetElevatorY - this.state.robotElevatorY) * moveAlpha;
    this.state.robotMastExtend += (targetMastExtend - this.state.robotMastExtend) * moveAlpha;
    this.state.robotLeadScrewAngle += (this.state.robotElevatorY - prevElevY) * 18.0 + effDt * 0.9;

    this.state.robotForkExtend += (targetForkExtend - this.state.robotForkExtend) * fastAlpha;
    this.state.robotForkClamp += (targetForkClamp - this.state.robotForkClamp) * fastAlpha;
    this.state.robotHotBladePull += (targetHotPull - this.state.robotHotBladePull) * fastAlpha;
    this.state.robotColdSpareInsert +=
      (targetColdInsert - this.state.robotColdSpareInsert) * fastAlpha;
    this.state.robotRailClampLocked +=
      (targetRailLock - this.state.robotRailClampLocked) * fastAlpha;
    this.state.robotSwapStage = swapStage;
    this.state.robotLidarAngle += effDt * (cfg.robotMode === "blade_extract_swap" ? 6.4 : 3.2);
    this.state.robotBeaconPulse = 0.55 + 0.45 * Math.sin(t * (cfg.robotMode === "blade_extract_swap" ? 8.2 : 3.4));

    // Coupled Rail-Mounted Diagnostic NVLink Telemetry Console glides beside the Robot
    const prevConsoleX = this.state.consoleX;
    const consoleOffset = cfg.robotMode === "blade_extract_swap" ? CONSOLE_OFFSET_X + 0.36 : CONSOLE_OFFSET_X;
    const targetConsoleX = Math.max(-3.8, Math.min(5.2, this.state.robotX + consoleOffset));
    this.state.consoleX += (targetConsoleX - this.state.consoleX) * fastAlpha;
    this.state.consoleZ = ROBOT_RAIL_Z + CONSOLE_OFFSET_Z;
    this.state.consoleYaw = 0.36;
    this.state.consoleWheelSpin += (this.state.consoleX - prevConsoleX) * 7.2;

    // -----------------------------------------------------------------------
    // 2. Autonomous Thermal-IR Inspection Quadcopter Drone (sweeps RACK-00..03)
    // -----------------------------------------------------------------------
    const droneOrbitT = t * (this.state.phase === "ring_allreduce" ? 0.85 : 0.62);
    const targetDroneX = cfg.droneAnchor[0] + Math.sin(droneOrbitT) * cfg.droneOrbitAmp[0];
    const targetDroneY = cfg.droneAnchor[1] + Math.sin(t * 2.0 + 0.4) * cfg.droneOrbitAmp[1];
    const targetDroneZ = cfg.droneAnchor[2] + Math.cos(droneOrbitT) * cfg.droneOrbitAmp[2];

    const prevDroneX = this.state.droneX;
    const droneAlpha = reducedMotion ? 1.0 : expAlpha(8.8, Math.max(dt, 0.001));
    this.state.droneX += (targetDroneX - this.state.droneX) * droneAlpha;
    this.state.droneY += (targetDroneY - this.state.droneY) * droneAlpha;
    this.state.droneZ += (targetDroneZ - this.state.droneZ) * droneAlpha;

    const droneVx = dt > 0.0001 ? (this.state.droneX - prevDroneX) / dt : 0;
    const targetDroneRoll = Math.max(-0.32, Math.min(0.32, -droneVx * 0.085));

    // Aim quadcopter gimbal & IR laser-thermography cone directly back onto RACK-00..03 (z = 0.2)
    const lookTargetX =
      this.state.phase === "hot_spare_swap"
        ? SUPERPOD_RACK_XS[2]
        : Math.max(-5.1, Math.min(5.1, this.state.droneX + Math.sin(t * 0.9) * 0.45));
    const targetDroneYaw = Math.atan2(lookTargetX - this.state.droneX, 0.2 - this.state.droneZ);
    const targetDronePitch = this.state.phase === "hot_spare_swap" ? 0.26 : 0.16;

    this.state.droneYaw += shortestAngleDiff(this.state.droneYaw, targetDroneYaw) * droneAlpha;
    this.state.dronePitch += (targetDronePitch - this.state.dronePitch) * droneAlpha;
    this.state.droneRoll += (targetDroneRoll - this.state.droneRoll) * droneAlpha;
    this.state.droneRotorAngle += effDt * 26.0;
    this.state.droneScanIntensity +=
      (cfg.droneScanIntensity - this.state.droneScanIntensity) * fastAlpha;
    this.state.droneScanSweep = Math.sin(t * 3.2);
    const targetThermoMode =
      this.state.phase === "hot_spare_swap" ? 1 : this.state.phase === "goodput_lock" ? -1 : 0;
    this.state.droneThermographyMode +=
      (targetThermoMode - this.state.droneThermographyMode) * fastAlpha;

    // -----------------------------------------------------------------------
    // 3. Animated CDU Liquid-Cooling Manifold Flow Gauges
    // -----------------------------------------------------------------------
    this.state.cduFlowRateNorm +=
      (cfg.cduFlowRateTarget - this.state.cduFlowRateNorm) * fastAlpha;
    const flowVelocity = 0.55 + this.state.cduFlowRateNorm * 1.15;
    this.state.cduFlowPhase += effDt * flowVelocity;
    this.state.cduImpellerAngle += effDt * (4.2 + this.state.cduFlowRateNorm * 8.5);
    const targetNeedle =
      -0.85 +
      this.state.cduFlowRateNorm * 1.65 +
      Math.sin(t * 3.1) * (this.state.phase === "hot_spare_swap" ? 0.14 : 0.05);
    this.state.cduPressureNeedleAngle +=
      (targetNeedle - this.state.cduPressureNeedleAngle) * fastAlpha;

    // -----------------------------------------------------------------------
    // 4. SuperPOD Infrastructure Signals (Alarm, Hot-Spare Reroute, Halo, Shuttles)
    // -----------------------------------------------------------------------
    const targetAlarm = cfg.rackAlarmIndex !== null ? 1.0 : 0.0;
    const targetSpare = cfg.hotSpareRackIndex !== null ? 1.0 : 0.0;
    this.state.rackAlarmIntensity += (targetAlarm - this.state.rackAlarmIntensity) * fastAlpha;
    this.state.rackAlarmPulse = 0.65 + 0.35 * Math.sin(t * 8.5);
    this.state.hotSpareRerouteIntensity +=
      (targetSpare - this.state.hotSpareRerouteIntensity) * fastAlpha;

    this.state.goodputHaloScale +=
      (cfg.goodputHaloIntensity - this.state.goodputHaloScale) * fastAlpha;
    this.state.goodputHaloRotation += effDt * 0.55;

    this.state.shuttleSpeed +=
      (cfg.shuttleSpeedMultiplier - this.state.shuttleSpeed) * fastAlpha;
    this.state.shuttlePhase += effDt * 0.34 * this.state.shuttleSpeed;

    return this.state;
  }
}
