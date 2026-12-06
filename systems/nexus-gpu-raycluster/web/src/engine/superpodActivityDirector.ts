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
export const CART_OFFSET_X = 0.94;
export const CART_OFFSET_Z = 0.08;

export type ArchitectGestureMode =
  | "inspect_cart"
  | "point_overhead"
  | "direct_failover"
  | "celebrate_lock";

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
  readonly architectAnchorX: number;
  readonly architectPatrolAmplitude: number;
  readonly architectPatrolSpeed: number;
  readonly architectBaseFacingY: number;
  readonly architectGesture: ArchitectGestureMode;
  readonly droneAnchor: readonly [number, number, number];
  readonly droneOrbitAmp: readonly [number, number, number];
  readonly droneScanIntensity: number;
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
    architectAnchorX: -0.65,
    architectPatrolAmplitude: 1.15,
    architectPatrolSpeed: 0.42,
    architectBaseFacingY: 0.42,
    architectGesture: "inspect_cart",
    droneAnchor: [-2.45, 4.35, 2.35],
    droneOrbitAmp: [0.85, 0.16, 0.28],
    droneScanIntensity: 0.0,
    rackAlarmIndex: null,
    hotSpareRackIndex: null,
    goodputHaloIntensity: 0.0,
    telemetryTitle: "NVLINK 5.0 TENSOR TRAIN",
    telemetryMetricA: "1.8 TB/s | FP8 MFU 61.8%",
    telemetryMetricB: "R0-R3 CRYO 44.2 C NOMINAL",
    telemetryBadge: "TRAINING",
    telemetryAccentHex: "#f59e0b",
  },
  ring_allreduce: {
    phase: "ring_allreduce",
    stepNumber: 2,
    shuttleSpeedMultiplier: 2.35,
    busBarMode: "allreduce_surge",
    architectAnchorX: 0.05,
    architectPatrolAmplitude: 0.48,
    architectPatrolSpeed: 0.55,
    architectBaseFacingY: 0.36,
    architectGesture: "point_overhead",
    droneAnchor: [0.0, 4.88, 2.25],
    droneOrbitAmp: [3.2, 0.18, 0.22],
    droneScanIntensity: 0.28,
    rackAlarmIndex: null,
    hotSpareRackIndex: null,
    goodputHaloIntensity: 0.16,
    telemetryTitle: "RING ALLREDUCE SYNC",
    telemetryMetricA: "800G IB-XDR | BusBW 412 GB/s",
    telemetryMetricB: "GRADIENT BUCKET 256 MB",
    telemetryBadge: "ALLREDUCE",
    telemetryAccentHex: "#06b6d4",
  },
  hot_spare_swap: {
    phase: "hot_spare_swap",
    stepNumber: 3,
    shuttleSpeedMultiplier: 1.85,
    busBarMode: "hot_spare_reroute",
    architectAnchorX: 0.35,
    architectPatrolAmplitude: 0.18,
    architectPatrolSpeed: 0.4,
    architectBaseFacingY: 0.46,
    architectGesture: "direct_failover",
    droneAnchor: [SUPERPOD_RACK_XS[2], 3.55, 2.52],
    droneOrbitAmp: [0.16, 0.12, 0.08],
    droneScanIntensity: 1.0,
    rackAlarmIndex: 2,
    hotSpareRackIndex: 3,
    goodputHaloIntensity: 0.0,
    telemetryTitle: "HOT-SPARE FAILOVER SWAP",
    telemetryMetricA: "R2-B11 89.4 C -> R3 SPARE",
    telemetryMetricB: "DRAIN 0 LOST STEPS | 45s",
    telemetryBadge: "FAILOVER",
    telemetryAccentHex: "#f43f5e",
  },
  goodput_lock: {
    phase: "goodput_lock",
    stepNumber: 4,
    shuttleSpeedMultiplier: 1.45,
    busBarMode: "goodput_emerald",
    architectAnchorX: -0.35,
    architectPatrolAmplitude: 0.24,
    architectPatrolSpeed: 0.32,
    architectBaseFacingY: 0.44,
    architectGesture: "celebrate_lock",
    droneAnchor: [3.25, 4.65, 2.38],
    droneOrbitAmp: [0.42, 0.14, 0.18],
    droneScanIntensity: 0.12,
    rackAlarmIndex: null,
    hotSpareRackIndex: 3,
    goodputHaloIntensity: 1.0,
    telemetryTitle: "99.4% GOODPUT LOCKED",
    telemetryMetricA: "ETTR 99.4% | MFU 64.2%",
    telemetryMetricB: "ASYNC CKPT VERIFIED OK",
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

  // Sculpted AI Infrastructure SuperPOD Architect
  architectX: number;
  architectZ: number;
  architectFacingY: number;
  architectWalkCycle: number;
  architectWalkSpeed: number;
  architectBreath: number;
  architectBlink: number;
  architectHeadYaw: number;
  architectHeadPitch: number;
  architectRightArmPitch: number;
  architectRightArmRoll: number;
  architectRightElbowPitch: number;
  architectLeftArmPitch: number;
  architectLeftArmRoll: number;
  architectLeftElbowPitch: number;

  // Rolling Diagnostic NVLink Telemetry Cart
  cartX: number;
  cartZ: number;
  cartYaw: number;
  cartWheelSpin: number;

  // Autonomous Thermal-Imaging & Failover Drone
  droneX: number;
  droneY: number;
  droneZ: number;
  droneYaw: number;
  dronePitch: number;
  droneRoll: number;
  droneRotorAngle: number;
  droneScanIntensity: number;
  droneScanSweep: number;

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

function computeNaturalBlink(timeSec: number): number {
  const period = 3.85;
  const local = ((timeSec % period) + period) % period;
  // Crisp natural 0.14s blink pulse once every 3.85s
  if (local < 0.07) {
    return local / 0.07;
  }
  if (local < 0.14) {
    return (0.14 - local) / 0.07;
  }
  return 0;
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

      architectX: cfg.architectAnchorX,
      architectZ: WALKWAY_CENTER_Z,
      architectFacingY: cfg.architectBaseFacingY,
      architectWalkCycle: 0,
      architectWalkSpeed: 0,
      architectBreath: 0,
      architectBlink: 0,
      architectHeadYaw: 0.08,
      architectHeadPitch: 0,
      architectRightArmPitch: -0.18,
      architectRightArmRoll: -0.12,
      architectRightElbowPitch: -0.35,
      architectLeftArmPitch: -0.52,
      architectLeftArmRoll: 0.16,
      architectLeftElbowPitch: -0.45,

      cartX: cfg.architectAnchorX + CART_OFFSET_X,
      cartZ: WALKWAY_CENTER_Z + CART_OFFSET_Z,
      cartYaw: 0.42,
      cartWheelSpin: 0,

      droneX: cfg.droneAnchor[0],
      droneY: cfg.droneAnchor[1],
      droneZ: cfg.droneAnchor[2],
      droneYaw: 0.25,
      dronePitch: 0,
      droneRoll: 0,
      droneRotorAngle: 0,
      droneScanIntensity: cfg.droneScanIntensity,
      droneScanSweep: 0,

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
    const moveAlpha = reducedMotion ? 1.0 : expAlpha(6.4, Math.max(dt, 0.001));
    const fastAlpha = reducedMotion ? 1.0 : expAlpha(9.5, Math.max(dt, 0.001));

    // 1. Sculpted SuperPOD Architect patrol & rolling diagnostic cart kinematics
    const patrolOffset =
      Math.sin(t * cfg.architectPatrolSpeed) * cfg.architectPatrolAmplitude;
    const targetArchX = Math.max(-4.6, Math.min(3.2, cfg.architectAnchorX + patrolOffset));
    const prevArchX = this.state.architectX;
    this.state.architectX += (targetArchX - this.state.architectX) * moveAlpha;
    this.state.architectZ = WALKWAY_CENTER_Z;

    const dxArch = this.state.architectX - prevArchX;
    const instantSpeed = dt > 0.0001 ? Math.abs(dxArch) / dt : 0;
    this.state.architectWalkSpeed +=
      (Math.min(2.2, instantSpeed) - this.state.architectWalkSpeed) * fastAlpha;
    this.state.architectWalkCycle += effDt * (1.2 + this.state.architectWalkSpeed * 4.2);

    // Keep Architect facing 3/4 front toward viewer so bright face, glasses, and emblem stay visible
    const walkLeanYaw = Math.max(-0.22, Math.min(0.22, dxArch * 3.8));
    const targetFacingY = cfg.architectBaseFacingY + walkLeanYaw;
    this.state.architectFacingY += (targetFacingY - this.state.architectFacingY) * moveAlpha;

    this.state.architectBreath = Math.sin(t * 2.15) * 0.5 + 0.5;
    this.state.architectBlink = computeNaturalBlink(t + 1.4);

    // Phase-specific natural head glance & articulated arm gestures
    let targetHeadYaw = Math.sin(t * 0.9) * 0.18;
    let targetHeadPitch = -0.04;
    let targetRightArmPitch = -0.22;
    let targetRightArmRoll = -0.1;
    let targetRightElbow = -0.35;
    let targetLeftArmPitch = -0.58;
    let targetLeftArmRoll = 0.2;
    let targetLeftElbow = -0.55;

    if (cfg.architectGesture === "inspect_cart") {
      targetHeadYaw = 0.14 + Math.sin(t * 0.85) * 0.14;
      targetHeadPitch = 0.05;
      targetRightArmPitch = -0.35 - Math.sin(t * 1.4) * 0.14;
      targetRightArmRoll = -0.18;
      targetRightElbow = -0.52;
      targetLeftArmPitch = -0.62;
      targetLeftArmRoll = 0.22;
      targetLeftElbow = -0.48;
    } else if (cfg.architectGesture === "point_overhead") {
      targetHeadYaw = -0.08 + Math.sin(t * 1.1) * 0.12;
      targetHeadPitch = -0.22;
      // Right arm gestures smoothly upward toward overhead Ring AllReduce copper-cyan bus bars
      targetRightArmPitch = -1.68 + Math.sin(t * 2.2) * 0.08;
      targetRightArmRoll = -0.28;
      targetRightElbow = -0.24;
      // Left hand operates telemetry cart screen
      targetLeftArmPitch = -0.68;
      targetLeftArmRoll = 0.24;
      targetLeftElbow = -0.52;
    } else if (cfg.architectGesture === "direct_failover") {
      targetHeadYaw = 0.2 + Math.sin(t * 1.6) * 0.1;
      targetHeadPitch = -0.14;
      // Expressive upward-outward diagnostic gesture toward Rack 2 Drone & Hot-Spare Rack 3
      targetRightArmPitch = -0.92 + Math.sin(t * 2.4) * 0.1;
      targetRightArmRoll = -0.72;
      targetRightElbow = -0.34;
      targetLeftArmPitch = -0.74 + Math.sin(t * 3.0) * 0.05;
      targetLeftArmRoll = 0.26;
      targetLeftElbow = -0.56;
    } else {
      // celebrate_lock: confident open presentation gesture toward crowned SuperPOD
      targetHeadYaw = 0.06 + Math.sin(t * 0.8) * 0.1;
      targetHeadPitch = -0.15;
      targetRightArmPitch = -1.48 + Math.sin(t * 1.7) * 0.1;
      targetRightArmRoll = -0.38;
      targetRightElbow = -0.26;
      targetLeftArmPitch = -0.78 + Math.cos(t * 1.5) * 0.08;
      targetLeftArmRoll = 0.34;
      targetLeftElbow = -0.42;
    }

    this.state.architectHeadYaw += (targetHeadYaw - this.state.architectHeadYaw) * moveAlpha;
    this.state.architectHeadPitch += (targetHeadPitch - this.state.architectHeadPitch) * moveAlpha;
    this.state.architectRightArmPitch +=
      (targetRightArmPitch - this.state.architectRightArmPitch) * fastAlpha;
    this.state.architectRightArmRoll +=
      (targetRightArmRoll - this.state.architectRightArmRoll) * fastAlpha;
    this.state.architectRightElbowPitch +=
      (targetRightElbow - this.state.architectRightElbowPitch) * fastAlpha;
    this.state.architectLeftArmPitch +=
      (targetLeftArmPitch - this.state.architectLeftArmPitch) * fastAlpha;
    this.state.architectLeftArmRoll +=
      (targetLeftArmRoll - this.state.architectLeftArmRoll) * fastAlpha;
    this.state.architectLeftElbowPitch +=
      (targetLeftElbow - this.state.architectLeftElbowPitch) * fastAlpha;

    // Rolling Diagnostic NVLink Telemetry Cart glides cleanly beside Architect
    const prevCartX = this.state.cartX;
    const targetCartX = this.state.architectX + CART_OFFSET_X;
    this.state.cartX += (targetCartX - this.state.cartX) * fastAlpha;
    this.state.cartZ = WALKWAY_CENTER_Z + CART_OFFSET_Z;
    this.state.cartYaw = 0.44;
    this.state.cartWheelSpin += (this.state.cartX - prevCartX) * 6.5;

    // 2. Autonomous Thermal-Imaging & Hot-Spare Failover Drone kinematics
    const droneOrbitT = t * (this.state.phase === "ring_allreduce" ? 0.95 : 0.72);
    const targetDroneX = cfg.droneAnchor[0] + Math.sin(droneOrbitT) * cfg.droneOrbitAmp[0];
    const targetDroneY =
      cfg.droneAnchor[1] + Math.sin(t * 2.1 + 0.5) * cfg.droneOrbitAmp[1];
    const targetDroneZ = cfg.droneAnchor[2] + Math.cos(droneOrbitT) * cfg.droneOrbitAmp[2];

    const prevDroneX = this.state.droneX;
    const droneAlpha = reducedMotion ? 1.0 : expAlpha(9.5, Math.max(dt, 0.001));
    this.state.droneX += (targetDroneX - this.state.droneX) * droneAlpha;
    this.state.droneY += (targetDroneY - this.state.droneY) * droneAlpha;
    this.state.droneZ += (targetDroneZ - this.state.droneZ) * droneAlpha;

    const droneVx = dt > 0.0001 ? (this.state.droneX - prevDroneX) / dt : 0;
    const targetDroneRoll = Math.max(-0.34, Math.min(0.34, -droneVx * 0.09));
    // During hot_spare_swap, drone turns directly toward degraded Rack 2 (z = 0) to scan it
    const targetDroneYaw =
      this.state.phase === "hot_spare_swap"
        ? Math.atan2(SUPERPOD_RACK_XS[2] - this.state.droneX, -this.state.droneZ)
        : Math.atan2(0.4, 2.2) + Math.sin(t * 0.7) * 0.25;
    const targetDronePitch = this.state.phase === "hot_spare_swap" ? 0.16 : 0.04;

    this.state.droneYaw += (targetDroneYaw - this.state.droneYaw) * droneAlpha;
    this.state.dronePitch += (targetDronePitch - this.state.dronePitch) * droneAlpha;
    this.state.droneRoll += (targetDroneRoll - this.state.droneRoll) * droneAlpha;
    this.state.droneRotorAngle += effDt * 24.0;
    this.state.droneScanIntensity +=
      (cfg.droneScanIntensity - this.state.droneScanIntensity) * fastAlpha;
    this.state.droneScanSweep = Math.sin(t * 3.4);

    // 3. SuperPOD Infrastructure Living World signals (Alarm, Hot-Spare Reroute, Halo, Shuttles)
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
