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
    labelEn: "01 RH Boom & Coils",
    labelVi: "01 Tay Máy & Cuộn TF",
    consoleTagEn: "ITER RH BOOM SCAN · 4.5K TF RAMP",
    consoleTagVi: "TAY MÁY QUÉT DIVERTOR · NẠP TF 4.5K",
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
    labelEn: "02 Pellet & NBI",
    labelVi: "02 Viên D-T & NBI",
    consoleTagEn: "D-T PELLET LAUNCHER · 1 MeV NBI",
    consoleTagVi: "SÚNG VIÊN D-T · CHÙM NBI 1 MeV",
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
    labelEn: "03 MGI & ELM Clamp",
    labelVi: "03 Phun MGI & ELM",
    consoleTagEn: "MGI SHATTERED PELLET · ELM CLAMP",
    consoleTagVi: "PHUN VIÊN MGI · KHÓA BẤT ỔN ELM",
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
    labelVi: "04 Đánh Lửa Q>10",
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

  // Fusion reactor subsystem intensities (0..1, smoothly damped)
  coilChargeGlow: number;
  nbiBeamPower: number;
  elmAlertLevel: number;
  elmFeedbackClamp: number;
  ignitionCrownGlow: number;

  // Primary Non-Human Actor: Articulated ITER Multi-Purpose Remote-Handling Boom
  // Extends into the equatorial cutaway port to inspect beryllium/tungsten divertor tiles
  // with an emerald laser metrology fan in Phase 01, then retracts smoothly before full burn!
  rhBoomExtension: number; // 0 = retracted inside shielding cask, 1 = extended inspecting divertor
  rhBoomSweepYaw: number; // lateral sweep angle (rad) over divertor cassettes
  rhWristPitch: number; // metrology head pitch (rad)
  rhLaserScanIntensity: number; // 0..1 emerald laser metrology fan strength

  // Secondary Non-Human Actor: Cryogenic D-T Fuel Pellet Injector & Oscillating MGI Emitter
  pelletInjectorPower: number; // 0..1 cryo D-T fuel pellet firing cadence & glow
  pelletStreamPhase: number; // 0..1 continuous pellet bolt travel phase
  mgiEmitterActive: number; // 0..1 shattered-pellet cryogenic mitigation emitter drive
  mgiEmitterSweepAngle: number; // oscillating dispersion nozzle angle (rad)
  mgiShardPhase: number; // 0..1 shattered cryo-shard spray phase

  // Autonomous magnetic-flux inspection drone kinematics (inside open cutaway clear corridor)
  droneOrbitPhi: number;
  droneOrbitRadius: number;
  droneAltitudeY: number;
  droneScanIntensity: number;
  droneRotorAngle: number;

  // Continuous 0..1 NBI ion pulse packet phase
  pulsePacketPhase: number;
}

interface PhaseKinematicTargets {
  coilChargeGlow: number;
  nbiBeamPower: number;
  elmAlertLevel: number;
  elmFeedbackClamp: number;
  ignitionCrownGlow: number;
  rhBoomExtension: number;
  rhBoomSweepSpan: number;
  rhWristPitch: number;
  rhLaserScan: number;
  pelletInjectorPower: number;
  mgiEmitterActive: number;
  droneBasePhi: number;
  dronePhiSpan: number;
  droneRadius: number;
  droneAltY: number;
  droneScan: number;
}

const PHASE_TARGETS: Record<TokamakActivityPhaseId, PhaseKinematicTargets> = {
  coil_charge: {
    coilChargeGlow: 1.0,
    nbiBeamPower: 0.08,
    elmAlertLevel: 0.04,
    elmFeedbackClamp: 0.25,
    ignitionCrownGlow: 0.12,
    // Pre-ignition in-vessel maintenance: RH Boom fully deployed with emerald laser metrology fan!
    rhBoomExtension: 1.0,
    rhBoomSweepSpan: 0.22,
    rhWristPitch: 0.42,
    rhLaserScan: 1.0,
    pelletInjectorPower: 0.28,
    mgiEmitterActive: 0.04,
    droneBasePhi: 0.14, // +8 deg (upper-right open cutaway clear of center callout card)
    dronePhiSpan: 0.16,
    droneRadius: 5.38,
    droneAltY: 2.32,
    droneScan: 0.96,
  },
  nbi_heating: {
    coilChargeGlow: 0.68,
    nbiBeamPower: 1.0,
    elmAlertLevel: 0.08,
    elmFeedbackClamp: 0.34,
    ignitionCrownGlow: 0.32,
    // Safety interlock: RH Boom retracts cleanly into equatorial shielding cask before 150M C burn!
    rhBoomExtension: 0.06,
    rhBoomSweepSpan: 0.0,
    rhWristPitch: -0.15,
    rhLaserScan: 0.0,
    // Cryogenic D-T Pellet Launcher & Dual 1 MeV NBI Turret at peak fueling/heating!
    pelletInjectorPower: 1.0,
    mgiEmitterActive: 0.06,
    droneBasePhi: 0.22,
    dronePhiSpan: 0.18,
    droneRadius: 5.3,
    droneAltY: 2.22,
    droneScan: 0.95,
  },
  elm_stabilize: {
    coilChargeGlow: 0.84,
    nbiBeamPower: 0.42,
    elmAlertLevel: 1.0,
    elmFeedbackClamp: 1.0,
    ignitionCrownGlow: 0.2,
    // RH Boom parked & locked behind blast shutter during MHD disruption mitigation
    rhBoomExtension: 0.03,
    rhBoomSweepSpan: 0.0,
    rhWristPitch: -0.2,
    rhLaserScan: 0.0,
    pelletInjectorPower: 0.35,
    // Oscillating MGI Shattered-Pellet Mitigation Emitter actively sweeps & quenches edge MHD!
    mgiEmitterActive: 1.0,
    droneBasePhi: 0.1,
    dronePhiSpan: 0.22,
    droneRadius: 5.22,
    droneAltY: 2.02,
    droneScan: 1.0,
  },
  ignition_q10: {
    coilChargeGlow: 0.88,
    nbiBeamPower: 0.58,
    elmAlertLevel: 0.0,
    elmFeedbackClamp: 0.52,
    ignitionCrownGlow: 1.0,
    // RH Boom stowed cleanly outside vacuum vessel during self-sustained Q > 10 burn
    rhBoomExtension: 0.04,
    rhBoomSweepSpan: 0.0,
    rhWristPitch: -0.18,
    rhLaserScan: 0.0,
    // Steady sustaining D-T cryo fuel pellet cadence supporting Q > 10 burning plasma
    pelletInjectorPower: 0.68,
    mgiEmitterActive: 0.04,
    droneBasePhi: 0.18,
    dronePhiSpan: 0.2,
    droneRadius: 5.52,
    droneAltY: 2.86,
    droneScan: 0.88,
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
      rhBoomExtension: t.rhBoomExtension,
      rhBoomSweepYaw: 0,
      rhWristPitch: t.rhWristPitch,
      rhLaserScanIntensity: t.rhLaserScan,
      pelletInjectorPower: t.pelletInjectorPower,
      pelletStreamPhase: 0,
      mgiEmitterActive: t.mgiEmitterActive,
      mgiEmitterSweepAngle: 0,
      mgiShardPhase: 0,
      droneOrbitPhi: t.droneBasePhi,
      droneOrbitRadius: t.droneRadius,
      droneAltitudeY: t.droneAltY,
      droneScanIntensity: t.droneScan,
      droneRotorAngle: 0,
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
   * Advances activity choreography and damped ITER robotic actor kinematics in-place
   * with ZERO per-frame heap allocations.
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

    // Smoothly damp fusion subsystem intensities
    const dampSpeed = reducedMotion ? 2.4 : 4.8;
    this.state.coilChargeGlow = expDamp(this.state.coilChargeGlow, target.coilChargeGlow, dampSpeed, dt);
    this.state.nbiBeamPower = expDamp(this.state.nbiBeamPower, target.nbiBeamPower, dampSpeed, dt);

    // During Phase 03 MGI & ELM Clamp, pulse amber warning filaments rhythmically as MGI & RWM clamp down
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

    // Primary Non-Human Actor: Articulated ITER Remote-Handling Boom & Emerald Laser Metrology Fan
    // During late Phase 01 (final 18% of auto-cycle window), begin pre-retraction smoothly ahead of Phase 02!
    const preRetract =
      this.state.activePhase === "coil_charge" && this.state.autoCycle && this.state.phaseProgress > 0.82
        ? Math.max(0.18, 1.0 - (this.state.phaseProgress - 0.82) / 0.18 * 0.82)
        : target.rhBoomExtension;
    this.state.rhBoomExtension = expDamp(this.state.rhBoomExtension, preRetract, 3.6, dt);

    const desiredSweepYaw = Math.sin(tTotal * 1.15) * target.rhBoomSweepSpan;
    this.state.rhBoomSweepYaw = expDamp(this.state.rhBoomSweepYaw, desiredSweepYaw, 4.2, dt);
    const desiredWristPitch =
      target.rhWristPitch + Math.sin(tTotal * 2.3) * 0.08 * this.state.rhBoomExtension;
    this.state.rhWristPitch = expDamp(this.state.rhWristPitch, desiredWristPitch, 4.5, dt);

    // Laser metrology fan only active while boom is extended into the divertor bay
    const desiredLaser = target.rhLaserScan * Math.max(0, (this.state.rhBoomExtension - 0.45) / 0.55);
    this.state.rhLaserScanIntensity = expDamp(this.state.rhLaserScanIntensity, desiredLaser, 5.5, dt);

    // Secondary Non-Human Actor: Cryogenic D-T Fuel Pellet Injector & Oscillating MGI Emitter
    this.state.pelletInjectorPower = expDamp(
      this.state.pelletInjectorPower,
      target.pelletInjectorPower,
      4.8,
      dt,
    );
    const pelletSpeed = 0.65 + this.state.pelletInjectorPower * 1.95;
    this.state.pelletStreamPhase = (this.state.pelletStreamPhase + animDt * pelletSpeed) % 1.0;

    this.state.mgiEmitterActive = expDamp(
      this.state.mgiEmitterActive,
      target.mgiEmitterActive,
      5.4,
      dt,
    );
    const desiredMgiSweep =
      this.state.mgiEmitterActive > 0.15
        ? Math.sin(tTotal * 3.8) * 0.34 * this.state.mgiEmitterActive
        : 0;
    this.state.mgiEmitterSweepAngle = expDamp(this.state.mgiEmitterSweepAngle, desiredMgiSweep, 6.0, dt);
    const shardSpeed = 0.75 + this.state.mgiEmitterActive * 2.4;
    this.state.mgiShardPhase = (this.state.mgiShardPhase + animDt * shardSpeed) % 1.0;

    // Autonomous Magnetic-Flux Inspection Drone patrol across open front cutaway corridor
    const desiredPhi = target.droneBasePhi + Math.sin(tTotal * 0.82) * target.dronePhiSpan;
    const desiredAlt = target.droneAltY + Math.sin(tTotal * 1.45) * 0.14;
    this.state.droneOrbitPhi = expDamp(this.state.droneOrbitPhi, desiredPhi, 3.6, dt);
    this.state.droneOrbitRadius = expDamp(this.state.droneOrbitRadius, target.droneRadius, 3.6, dt);
    this.state.droneAltitudeY = expDamp(this.state.droneAltitudeY, desiredAlt, 3.8, dt);
    this.state.droneScanIntensity = expDamp(this.state.droneScanIntensity, target.droneScan, 4.5, dt);
    this.state.droneRotorAngle = (this.state.droneRotorAngle + animDt * 18.0) % (Math.PI * 2);

    // D-T NBI ion pulse packet stream phase
    const packetSpeed = 0.55 + this.state.nbiBeamPower * 1.45;
    this.state.pulsePacketPhase = (this.state.pulsePacketPhase + animDt * packetSpeed) % 1.0;

    return this.state;
  }
}
