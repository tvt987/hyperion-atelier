import type { MitigationMode, PlasmaSimulationParams } from "../engine/tokamakPhysics";

export type TokamakActivityPhaseId =
  | "coil_charge"
  | "nbi_heating"
  | "elm_stabilize"
  | "ignition_q10";

export type ActivityVisualHint = "BURN" | "FLUX_SURFACES" | "ELM_INSTABILITY" | "MGI_QUENCH";

export interface TokamakActivityPhaseSpec {
  readonly id: TokamakActivityPhaseId;
  readonly index: number;
  readonly stepCode: "01" | "02" | "03" | "04";
  readonly labelEn: string;
  readonly labelVi: string;
  readonly consoleTagEn: string;
  readonly consoleTagVi: string;
  readonly accentHex: string;
  readonly durationSec: number;
  readonly visualModeHint: ActivityVisualHint;
  readonly recommendedPatch: Partial<PlasmaSimulationParams>;
}

export const TOKAMAK_ACTIVITY_PHASES: readonly TokamakActivityPhaseSpec[] = [
  {
    id: "coil_charge",
    index: 0,
    stepCode: "01",
    labelEn: "01 Coil Charge",
    labelVi: "01 Nạp Từ Trường Siêu Dẫn",
    consoleTagEn: "TF COIL RAMP · 4.5K Nb3Sn",
    consoleTagVi: "NẠP CUỘN SIÊU DẪN · 4.5K",
    accentHex: "#26d9e8",
    durationSec: 8.5,
    visualModeHint: "BURN",
    recommendedPatch: {
      preset: "ITER_Q10",
      toroidalFieldT: 5.3,
      plasmaCurrentMa: 15.0,
      coreTempKev: 16.5,
      auxHeatingMw: 42.0,
      kinkPerturbation: 0.12,
      mitigationMode: "MAGNETIC_FEEDBACK",
    },
  },
  {
    id: "nbi_heating",
    index: 1,
    stepCode: "02",
    labelEn: "02 NBI Heating",
    labelVi: "02 Bơm Chùm Hạt 150M °C",
    consoleTagEn: "DUAL NBI 1 MeV · 150M °C",
    consoleTagVi: "CHÙM HẠT NBI · 150M °C",
    accentHex: "#f45d9b",
    durationSec: 8.5,
    visualModeHint: "BURN",
    recommendedPatch: {
      preset: null,
      toroidalFieldT: 5.6,
      plasmaCurrentMa: 15.6,
      coreTempKev: 21.8,
      auxHeatingMw: 78.0,
      kinkPerturbation: 0.14,
      mitigationMode: "MAGNETIC_FEEDBACK",
    },
  },
  {
    id: "elm_stabilize",
    index: 2,
    stepCode: "03",
    labelEn: "03 ELM Stabilize",
    labelVi: "03 Ổn Định Bất Ổn MHD",
    consoleTagEn: "ELM DAMPING · RWM SADDLE LOCK",
    consoleTagVi: "ỔN ĐỊNH MHD · KHÓA TỪ TRƯỜNG",
    accentHex: "#ff8c38",
    durationSec: 8.5,
    visualModeHint: "ELM_INSTABILITY",
    recommendedPatch: {
      preset: null,
      toroidalFieldT: 5.3,
      plasmaCurrentMa: 15.0,
      coreTempKev: 18.2,
      auxHeatingMw: 50.0,
      kinkPerturbation: 0.56,
      mitigationMode: "HYBRID_AI_MGI" as MitigationMode,
    },
  },
  {
    id: "ignition_q10",
    index: 3,
    stepCode: "04",
    labelEn: "04 Ignition Q>10",
    labelVi: "04 Đánh Lửa Nhiệt Hạch Q>10",
    consoleTagEn: "BURNING PLASMA · Q > 10 LOCK",
    consoleTagVi: "ĐÁNH LỬA NHIỆT HẠCH · Q > 10",
    accentHex: "#34d399",
    durationSec: 9.0,
    visualModeHint: "BURN",
    recommendedPatch: {
      preset: "ITER_Q10",
      toroidalFieldT: 6.2,
      plasmaCurrentMa: 16.4,
      coreTempKev: 20.5,
      electronDensity1e20: 1.08,
      auxHeatingMw: 45.0,
      kinkPerturbation: 0.08,
      mitigationMode: "MAGNETIC_FEEDBACK",
    },
  },
] as const;

export const MAX_DIRECTOR_DT_SEC = 0.05;

export function clampDirectorDt(rawDtSec: number, maxDt = MAX_DIRECTOR_DT_SEC): number {
  if (!Number.isFinite(rawDtSec) || rawDtSec <= 0) return 0;
  return rawDtSec > maxDt ? maxDt : rawDtSec;
}

export function getPhaseSpec(phaseId: TokamakActivityPhaseId): TokamakActivityPhaseSpec {
  for (let i = 0; i < TOKAMAK_ACTIVITY_PHASES.length; i++) {
    if (TOKAMAK_ACTIVITY_PHASES[i].id === phaseId) {
      return TOKAMAK_ACTIVITY_PHASES[i];
    }
  }
  return TOKAMAK_ACTIVITY_PHASES[0];
}

export function getNextPhaseId(current: TokamakActivityPhaseId): TokamakActivityPhaseId {
  const idx = getPhaseSpec(current).index;
  return TOKAMAK_ACTIVITY_PHASES[(idx + 1) % TOKAMAK_ACTIVITY_PHASES.length].id;
}

export interface TokamakDirectorSnapshot {
  activePhase: TokamakActivityPhaseId;
  phaseIndex: number;
  autoCycle: boolean;
  phaseElapsedSec: number;
  totalTimeSec: number;
  phaseProgress: number;

  // Fusion actor intensities (0..1, smoothly damped)
  coilChargeGlow: number;
  nbiBeamPower: number;
  elmAlertLevel: number;
  elmFeedbackClamp: number;
  ignitionCrownGlow: number;

  // Autonomous magnetic-flux drone kinematics (always inside hero cutaway clear corridor)
  droneOrbitPhi: number;
  droneOrbitRadius: number;
  droneAltitudeY: number;
  droneScanIntensity: number;
  droneRotorAngle: number;

  // Chief Plasma Physicist natural articulated pose & facial life
  physicistLeftArmRaise: number; // 0 = console/rail, 0.72 = point at NBI/plasma, 1.0 = celebratory Q>10 gesture
  physicistLeftArmSweep: number; // horizontal sweep toward tokamak core (+X local)
  physicistRightArmConsole: number; // 0.3..1.0 console engagement
  physicistHeadYaw: number; // subtle turn toward plasma (+X) vs console/camera (0)
  physicistHeadPitch: number; // subtle look down at console vs up at crown
  physicistTorsoLean: number; // forward lean during ELM stabilization
  physicistBreathPhase: number;
  physicistBlinkAmount: number; // 0 = wide open, 1 = brief natural blink
  pulsePacketPhase: number; // continuous 0..1 ion pulse stream phase
}

interface PhaseKinematicTargets {
  coilChargeGlow: number;
  nbiBeamPower: number;
  elmAlertLevel: number;
  elmFeedbackClamp: number;
  ignitionCrownGlow: number;
  droneBasePhi: number;
  dronePhiSpan: number;
  droneRadius: number;
  droneAltY: number;
  droneScan: number;
  leftArmRaise: number;
  leftArmSweep: number;
  rightArmConsole: number;
  headYaw: number;
  headPitch: number;
  torsoLean: number;
}

const PHASE_TARGETS: Record<TokamakActivityPhaseId, PhaseKinematicTargets> = {
  coil_charge: {
    coilChargeGlow: 1.0,
    nbiBeamPower: 0.06,
    elmAlertLevel: 0.04,
    elmFeedbackClamp: 0.25,
    ignitionCrownGlow: 0.12,
    droneBasePhi: 0.14, // +8 deg (upper-right open cutaway clear of center callout card!)
    dronePhiSpan: 0.16,
    droneRadius: 5.38,
    droneAltY: 2.32,
    droneScan: 0.96,
    leftArmRaise: 0.24,
    leftArmSweep: 0.12,
    rightArmConsole: 0.72,
    headYaw: 0.08,
    headPitch: -0.05,
    torsoLean: 0.02,
  },
  nbi_heating: {
    coilChargeGlow: 0.68,
    nbiBeamPower: 1.0,
    elmAlertLevel: 0.08,
    elmFeedbackClamp: 0.34,
    ignitionCrownGlow: 0.32,
    droneBasePhi: 0.22, // +13 deg (upper-right tracking NBI injection throat, clear of callout!)
    dronePhiSpan: 0.18,
    droneRadius: 5.3,
    droneAltY: 2.22,
    droneScan: 0.95,
    leftArmRaise: 0.94,
    leftArmSweep: 0.72,
    rightArmConsole: 0.95,
    headYaw: 0.26,
    headPitch: 0.06,
    torsoLean: 0.01,
  },
  elm_stabilize: {
    coilChargeGlow: 0.84,
    nbiBeamPower: 0.42,
    elmAlertLevel: 1.0,
    elmFeedbackClamp: 1.0,
    ignitionCrownGlow: 0.2,
    droneBasePhi: 0.1, // +6 deg (upper-right cutaway clamping amber ELM ring)
    dronePhiSpan: 0.22,
    droneRadius: 5.22,
    droneAltY: 2.02,
    droneScan: 1.0,
    leftArmRaise: 0.48,
    leftArmSweep: 0.1,
    rightArmConsole: 1.0,
    headYaw: 0.05,
    headPitch: -0.09,
    torsoLean: 0.09,
  },
  ignition_q10: {
    coilChargeGlow: 0.88,
    nbiBeamPower: 0.58,
    elmAlertLevel: 0.0,
    elmFeedbackClamp: 0.52,
    ignitionCrownGlow: 1.0,
    droneBasePhi: 0.18, // +10 deg elevated sweeping emerald halo over Ignition Crown
    dronePhiSpan: 0.2,
    droneRadius: 5.52,
    droneAltY: 2.86,
    droneScan: 0.88,
    leftArmRaise: 1.0,
    leftArmSweep: 0.82,
    rightArmConsole: 0.65,
    headYaw: 0.22,
    headPitch: 0.12,
    torsoLean: -0.02,
  },
};

function expDamp(current: number, target: number, speed: number, dt: number): number {
  const alpha = 1 - Math.exp(-Math.max(0, speed) * Math.max(0, dt));
  return current + (target - current) * alpha;
}

export class TokamakActivityDirector {
  private readonly state: TokamakDirectorSnapshot;
  private readonly onPhaseChange?: (phase: TokamakActivityPhaseId) => void;

  public constructor(options?: {
    initialPhase?: TokamakActivityPhaseId;
    autoCycle?: boolean;
    onPhaseChange?: (phase: TokamakActivityPhaseId) => void;
  }) {
    const initialPhase = options?.initialPhase ?? "coil_charge";
    const autoCycle = options?.autoCycle ?? true;
    const spec = getPhaseSpec(initialPhase);
    const t = PHASE_TARGETS[initialPhase];
    this.onPhaseChange = options?.onPhaseChange;

    this.state = {
      activePhase: initialPhase,
      phaseIndex: spec.index,
      autoCycle,
      phaseElapsedSec: 0,
      totalTimeSec: 0,
      phaseProgress: 0,
      coilChargeGlow: t.coilChargeGlow,
      nbiBeamPower: t.nbiBeamPower,
      elmAlertLevel: t.elmAlertLevel,
      elmFeedbackClamp: t.elmFeedbackClamp,
      ignitionCrownGlow: t.ignitionCrownGlow,
      droneOrbitPhi: t.droneBasePhi,
      droneOrbitRadius: t.droneRadius,
      droneAltitudeY: t.droneAltY,
      droneScanIntensity: t.droneScan,
      droneRotorAngle: 0,
      physicistLeftArmRaise: t.leftArmRaise,
      physicistLeftArmSweep: t.leftArmSweep,
      physicistRightArmConsole: t.rightArmConsole,
      physicistHeadYaw: t.headYaw,
      physicistHeadPitch: t.headPitch,
      physicistTorsoLean: t.torsoLean,
      physicistBreathPhase: 0,
      physicistBlinkAmount: 0,
      pulsePacketPhase: 0,
    };
  }

  public selectPhase(phase: TokamakActivityPhaseId, disableAutoCycle = false): void {
    const spec = getPhaseSpec(phase);
    const changed = this.state.activePhase !== spec.id;
    this.state.activePhase = spec.id;
    this.state.phaseIndex = spec.index;
    this.state.phaseElapsedSec = 0;
    this.state.phaseProgress = 0;
    if (disableAutoCycle) {
      this.state.autoCycle = false;
    }
    if (changed) {
      this.onPhaseChange?.(spec.id);
    }
  }

  public setAutoCycle(enabled: boolean): void {
    this.state.autoCycle = Boolean(enabled);
  }

  public toggleAutoCycle(): boolean {
    this.state.autoCycle = !this.state.autoCycle;
    return this.state.autoCycle;
  }

  public getSnapshot(): Readonly<TokamakDirectorSnapshot> {
    return this.state;
  }

  /**
   * Advances activity choreography and damped actor kinematics in-place (ZERO heap allocations!).
   */
  public step(rawDtSec: number, reducedMotion = false): Readonly<TokamakDirectorSnapshot> {
    const dt = clampDirectorDt(rawDtSec);
    if (dt <= 0) return this.state;

    const motionScale = reducedMotion ? 0.2 : 1.0;
    const animDt = dt * motionScale;

    this.state.totalTimeSec += animDt;
    this.state.phaseElapsedSec += dt;

    let spec = getPhaseSpec(this.state.activePhase);
    if (this.state.autoCycle && this.state.phaseElapsedSec >= spec.durationSec) {
      const nextId = getNextPhaseId(spec.id);
      spec = getPhaseSpec(nextId);
      this.state.activePhase = spec.id;
      this.state.phaseIndex = spec.index;
      this.state.phaseElapsedSec = 0;
      this.onPhaseChange?.(spec.id);
    }
    this.state.phaseProgress = Math.min(1, this.state.phaseElapsedSec / Math.max(0.1, spec.durationSec));

    const target = PHASE_TARGETS[this.state.activePhase];
    const tTotal = this.state.totalTimeSec;

    // Smoothly damp fusion phenomena channels
    const dampSpeed = reducedMotion ? 2.4 : 4.8;
    this.state.coilChargeGlow = expDamp(this.state.coilChargeGlow, target.coilChargeGlow, dampSpeed, dt);
    this.state.nbiBeamPower = expDamp(this.state.nbiBeamPower, target.nbiBeamPower, dampSpeed, dt);

    // During ELM Stabilize, pulse amber warning filaments then clamp down rhythmically
    const elmWave =
      this.state.activePhase === "elm_stabilize"
        ? 0.62 + 0.38 * Math.sin(tTotal * 5.2)
        : target.elmAlertLevel;
    this.state.elmAlertLevel = expDamp(this.state.elmAlertLevel, elmWave, 6.2, dt);
    this.state.elmFeedbackClamp = expDamp(
      this.state.elmFeedbackClamp,
      target.elmFeedbackClamp,
      dampSpeed,
      dt,
    );
    this.state.ignitionCrownGlow = expDamp(
      this.state.ignitionCrownGlow,
      target.ignitionCrownGlow,
      4.2,
      dt,
    );

    // Autonomous Magnetic-Flux Drone smooth patrol across front-visible cutaway corridor
    const desiredPhi = target.droneBasePhi + Math.sin(tTotal * 0.82) * target.dronePhiSpan;
    const desiredAlt = target.droneAltY + Math.sin(tTotal * 1.45) * 0.14;
    this.state.droneOrbitPhi = expDamp(this.state.droneOrbitPhi, desiredPhi, 3.6, dt);
    this.state.droneOrbitRadius = expDamp(this.state.droneOrbitRadius, target.droneRadius, 3.6, dt);
    this.state.droneAltitudeY = expDamp(this.state.droneAltitudeY, desiredAlt, 3.8, dt);
    this.state.droneScanIntensity = expDamp(this.state.droneScanIntensity, target.droneScan, 4.5, dt);
    this.state.droneRotorAngle = (this.state.droneRotorAngle + animDt * 18.0) % (Math.PI * 2);

    // Chief Plasma Physicist articulated gesture & natural facial life
    const gestureBob = Math.sin(tTotal * 2.1) * 0.04;
    this.state.physicistLeftArmRaise = expDamp(
      this.state.physicistLeftArmRaise,
      target.leftArmRaise + gestureBob,
      4.4,
      dt,
    );
    this.state.physicistLeftArmSweep = expDamp(
      this.state.physicistLeftArmSweep,
      target.leftArmSweep,
      4.2,
      dt,
    );
    this.state.physicistRightArmConsole = expDamp(
      this.state.physicistRightArmConsole,
      target.rightArmConsole + Math.sin(tTotal * 3.4) * 0.035,
      5.0,
      dt,
    );
    this.state.physicistHeadYaw = expDamp(
      this.state.physicistHeadYaw,
      target.headYaw + Math.sin(tTotal * 0.9) * 0.07,
      3.5,
      dt,
    );
    this.state.physicistHeadPitch = expDamp(
      this.state.physicistHeadPitch,
      target.headPitch + Math.sin(tTotal * 1.3) * 0.025,
      3.5,
      dt,
    );
    this.state.physicistTorsoLean = expDamp(
      this.state.physicistTorsoLean,
      target.torsoLean,
      3.6,
      dt,
    );

    this.state.physicistBreathPhase = (tTotal * 2.1) % (Math.PI * 2);

    // Periodic natural blink every 3.6s (0.16s window, wide open >95% of time)
    const blinkCycle = tTotal % 3.6;
    if (!reducedMotion && blinkCycle > 3.42 && blinkCycle < 3.58) {
      const u = (blinkCycle - 3.42) / 0.16;
      this.state.physicistBlinkAmount = Math.sin(u * Math.PI);
    } else {
      this.state.physicistBlinkAmount = 0;
    }

    // D-T Ion pulse packet stream phase
    const packetSpeed = 0.55 + this.state.nbiBeamPower * 1.45;
    this.state.pulsePacketPhase = (this.state.pulsePacketPhase + animDt * packetSpeed) % 1.0;

    return this.state;
  }
}
