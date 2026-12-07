/**
 * Wave 21A Context-Authentic Non-Human Living World Activity Director for Echo Sonar Ocean.
 *
 * Pure deterministic, zero-allocation-per-frame choreography engine driving:
 *  - Phase 1 (SUB_DIVE): Autonomous Benthic Acoustic Lander Tripod & Dual HUGIN-6000 AUV Formation deploy
 *  - Phase 2 (MULTIBEAM_PING): Synchronized dual-AUV 128-beam MBES swath sweeps & rotating hydrophone array
 *  - Phase 3 (BIO_CONTACT): Bioluminescent Manta Ray, Abyssal Giant Squid & 24 Lanternfish swath-reactive echo
 *  - Phase 4 (SEABED_LOCK): Lander sediment-core sampler plunge, emerald beacon lock-in & hydrothermal plume surge
 */

export type AbyssalActivityPhase =
  | "SUB_DIVE"
  | "MULTIBEAM_PING"
  | "BIO_CONTACT"
  | "SEABED_LOCK";

export type TelemetryLinkTarget = "AUV" | "MANTA" | "BEACON";

export const ABYSSAL_ACTIVITY_PHASES: readonly AbyssalActivityPhase[] = [
  "SUB_DIVE",
  "MULTIBEAM_PING",
  "BIO_CONTACT",
  "SEABED_LOCK",
] as const;

export const MAX_DIRECTOR_DT_SEC = 0.05;
export const DEFAULT_PHASE_DURATION_SEC = 10.5;

export const BENTHIC_LANDER_WORLD_X = 7.25;
export const BENTHIC_LANDER_WORLD_Z = 5.35;

export interface PhaseWeights {
  SUB_DIVE: number;
  MULTIBEAM_PING: number;
  BIO_CONTACT: number;
  SEABED_LOCK: number;
}

export interface LivingAbyssalKinematics {
  activePhase: AbyssalActivityPhase;
  phaseProgress: number; // 0..1 within current phase
  // Autonomous Benthic Acoustic Lander Tripod (seated on Mariana basalt ridge)
  landerPosX: number;
  landerPosZ: number;
  landerHydrophoneYaw: number;
  landerStrobeIntensity: number; // 0..1 flashing deep-sea recovery strobe
  landerCorerDeploy: number; // 0 = retracted, 1 = plunged into seabed sediment
  landerArmTurretYaw: number;
  landerAcousticRingPhase: number; // 0..1 expanding hydrophone listening ring
  landerAcousticRingOpacity: number;
  consolePulse: number;
  consoleScanPos: number; // -1..+1 sweep bar on lander acoustic waterfall display
  // Lead & Wingman HUGIN-6000 AUV Dual-Swath Formation
  auvDiveOffsetY: number;
  auvPitchOffset: number;
  wingmanOffsetX: number;
  wingmanOffsetY: number;
  wingmanOffsetZ: number;
  wingmanRoll: number;
  wingmanPropSpinRad: number;
  wingmanSwathOpacity: number;
  swathIntensityBoost: number;
  pingWavePhase: number;
  pingRingIntensity: number;
  // Bioluminescent Deep-Sea Manta Ray, Abyssal Giant Squid & 24 Lanternfish School
  mantaPosX: number;
  mantaPosY: number;
  mantaPosZ: number;
  mantaYaw: number;
  mantaPitch: number;
  mantaRoll: number;
  mantaWingPhase: number;
  mantaBiolumGlow: number;
  bioLockOpacity: number;
  squidPosX: number;
  squidPosY: number;
  squidPosZ: number;
  squidYaw: number;
  squidPitch: number;
  squidRoll: number;
  squidMantlePulse: number;
  squidTentaclePhase: number;
  squidBiolumGlow: number;
  schoolSpeedScale: number;
  schoolGlow: number;
  // Hydrothermal Vents & Seabed Telemetry Lock-In
  ventPlumeIntensity: number;
  beaconLockProgress: number;
  beaconRingSpinRad: number;
  uplinkBeamOpacity: number;
  uplinkTarget: TelemetryLinkTarget;
}

export interface AbyssalActivityDirectorOptions {
  initialPhase?: AbyssalActivityPhase;
  autoCycle?: boolean;
  phaseDurationSec?: number;
  onPhaseChange?: (phase: AbyssalActivityPhase) => void;
}

/** Clamps delta time strictly to [0, MAX_DIRECTOR_DT_SEC] to prevent frame-spike jumps. */
export function clampDirectorDt(rawDtSec: number): number {
  if (!Number.isFinite(rawDtSec) || rawDtSec <= 0) {
    return 0;
  }
  return rawDtSec > MAX_DIRECTOR_DT_SEC ? MAX_DIRECTOR_DT_SEC : rawDtSec;
}

export function getNextActivityPhase(current: AbyssalActivityPhase): AbyssalActivityPhase {
  const idx = ABYSSAL_ACTIVITY_PHASES.indexOf(current);
  if (idx < 0) return ABYSSAL_ACTIVITY_PHASES[0];
  return ABYSSAL_ACTIVITY_PHASES[(idx + 1) % ABYSSAL_ACTIVITY_PHASES.length];
}

export class AbyssalActivityDirector {
  private phase: AbyssalActivityPhase;
  private autoCycle: boolean;
  private readonly phaseDurationSec: number;
  private readonly onPhaseChange?: (phase: AbyssalActivityPhase) => void;

  private phaseElapsedSec = 0;
  private totalElapsedSec = 0;
  private hydrophoneAngle = 0.4;
  private wingmanPropAngle = 0;
  private beaconRingAngle = 0;
  private mantaWingPhase = 0;
  private mantaPathTime = 0.65;
  private squidPathTime = 1.25;
  private squidTentaclePhase = 0;

  private readonly weights: PhaseWeights = {
    SUB_DIVE: 0,
    MULTIBEAM_PING: 0,
    BIO_CONTACT: 0,
    SEABED_LOCK: 0,
  };

  /** Pre-allocated mutable kinematics snapshot (ZERO per-frame heap allocations). */
  public readonly kinematics: LivingAbyssalKinematics;

  public constructor(options: AbyssalActivityDirectorOptions = {}) {
    this.phase = options.initialPhase ?? "SUB_DIVE";
    this.autoCycle = options.autoCycle ?? true;
    this.phaseDurationSec = Math.max(2.0, options.phaseDurationSec ?? DEFAULT_PHASE_DURATION_SEC);
    this.onPhaseChange = options.onPhaseChange;
    this.weights[this.phase] = 1.0;

    this.kinematics = {
      activePhase: this.phase,
      phaseProgress: 0,
      landerPosX: BENTHIC_LANDER_WORLD_X,
      landerPosZ: BENTHIC_LANDER_WORLD_Z,
      landerHydrophoneYaw: 0.4,
      landerStrobeIntensity: 0.35,
      landerCorerDeploy: 0.28,
      landerArmTurretYaw: 0,
      landerAcousticRingPhase: 0,
      landerAcousticRingOpacity: 0.4,
      consolePulse: 0.68,
      consoleScanPos: 0,
      auvDiveOffsetY: 0,
      auvPitchOffset: 0,
      wingmanOffsetX: 3.4,
      wingmanOffsetY: 0.55,
      wingmanOffsetZ: -1.65,
      wingmanRoll: 0,
      wingmanPropSpinRad: 0,
      wingmanSwathOpacity: 0.46,
      swathIntensityBoost: 1.0,
      pingWavePhase: 0,
      pingRingIntensity: 0.28,
      mantaPosX: -3.2,
      mantaPosY: 4.6,
      mantaPosZ: 5.8,
      mantaYaw: 0.5,
      mantaPitch: 0,
      mantaRoll: 0,
      mantaWingPhase: 0,
      mantaBiolumGlow: 0.55,
      bioLockOpacity: 0,
      squidPosX: -2.4,
      squidPosY: 5.85,
      squidPosZ: -1.4,
      squidYaw: 0.4,
      squidPitch: 0,
      squidRoll: 0,
      squidMantlePulse: 0,
      squidTentaclePhase: 0,
      squidBiolumGlow: 0.58,
      schoolSpeedScale: 1.0,
      schoolGlow: 0.62,
      ventPlumeIntensity: 0.95,
      beaconLockProgress: 0.18,
      beaconRingSpinRad: 0,
      uplinkBeamOpacity: 0.38,
      uplinkTarget: "AUV",
    };

    this.computeKinematics(0, false);
  }

  public getPhase(): AbyssalActivityPhase {
    return this.phase;
  }

  public isAutoCycle(): boolean {
    return this.autoCycle;
  }

  public getPhaseElapsedSec(): number {
    return this.phaseElapsedSec;
  }

  public getPhaseWeights(): Readonly<PhaseWeights> {
    return this.weights;
  }

  public setPhase(next: AbyssalActivityPhase, resetTimer = true): void {
    const changed = next !== this.phase;
    this.phase = next;
    if (resetTimer || changed) {
      this.phaseElapsedSec = 0;
    }
    this.kinematics.activePhase = next;
    if (changed) {
      this.onPhaseChange?.(next);
    }
  }

  public setAutoCycle(enabled: boolean): void {
    this.autoCycle = enabled;
  }

  /** Advance choreography by rawDtSec (strictly clamped to <= 0.05s) without allocating. */
  public step(rawDtSec: number, reducedMotion = false): LivingAbyssalKinematics {
    const dt = clampDirectorDt(rawDtSec);
    const motionScale = reducedMotion ? 0.22 : 1.0;

    this.totalElapsedSec += dt * motionScale;
    this.phaseElapsedSec += dt;

    if (this.autoCycle && this.phaseElapsedSec >= this.phaseDurationSec) {
      const next = getNextActivityPhase(this.phase);
      this.phaseElapsedSec -= this.phaseDurationSec;
      this.phase = next;
      this.onPhaseChange?.(next);
    }

    // Smooth exponential damping of phase blend weights
    const blendAlpha = dt > 0 ? 1 - Math.exp(-(reducedMotion ? 8.0 : 3.8) * dt) : 0;
    for (let i = 0; i < ABYSSAL_ACTIVITY_PHASES.length; i++) {
      const key = ABYSSAL_ACTIVITY_PHASES[i];
      const target = key === this.phase ? 1.0 : 0.0;
      this.weights[key] += (target - this.weights[key]) * blendAlpha;
    }

    this.computeKinematics(dt * motionScale, reducedMotion);
    return this.kinematics;
  }

  private computeKinematics(scaledDt: number, reducedMotion: boolean): void {
    const t = this.totalElapsedSec;
    const wDive = this.weights.SUB_DIVE;
    const wPing = this.weights.MULTIBEAM_PING;
    const wBio = this.weights.BIO_CONTACT;
    const wLock = this.weights.SEABED_LOCK;
    const k = this.kinematics;

    k.activePhase = this.phase;
    k.phaseProgress = Math.max(0, Math.min(1, this.phaseElapsedSec / this.phaseDurationSec));

    // 1. Autonomous Benthic Acoustic Lander Tripod (Hydrophone Array, Strobe & Sediment Corer)
    k.landerPosX = BENTHIC_LANDER_WORLD_X;
    k.landerPosZ = BENTHIC_LANDER_WORLD_Z;

    const hydroRate = 1.45 + wPing * 2.15 + wBio * 0.95 + wLock * 0.55;
    this.hydrophoneAngle = (this.hydrophoneAngle + scaledDt * hydroRate) % (Math.PI * 200);
    k.landerHydrophoneYaw = this.hydrophoneAngle;

    // Crisp dual-pulse oceanographic optical recovery strobe every 2.4s (steady calm under reducedMotion)
    if (reducedMotion) {
      k.landerStrobeIntensity = 0.35;
    } else {
      const strobeCycle = t % 2.4;
      const pulseA = strobeCycle < 0.16 ? Math.sin((strobeCycle / 0.16) * Math.PI) : 0;
      const pulseB =
        strobeCycle >= 0.28 && strobeCycle < 0.42
          ? Math.sin(((strobeCycle - 0.28) / 0.14) * Math.PI) * 0.85
          : 0;
      k.landerStrobeIntensity = Math.min(1, 0.18 + (pulseA + pulseB) * (0.72 + 0.18 * wLock));
    }

    // Articulated sediment-core sampler arm: ready hover in SUB_DIVE -> deep plunge in SEABED_LOCK
    const corerLockStroke = 0.78 + 0.22 * Math.sin(Math.min(1, k.phaseProgress * 1.4) * Math.PI * 0.5);
    k.landerCorerDeploy =
      0.34 * wDive +
      0.16 * wPing +
      0.20 * wBio +
      corerLockStroke * wLock;
    k.landerArmTurretYaw = reducedMotion
      ? 0
      : Math.sin(t * 0.55) * (0.24 * wDive + 0.18 * wPing + 0.32 * wBio) + 0.04 * wLock;

    k.landerAcousticRingPhase = (t * (0.48 + 0.42 * wPing + 0.25 * wBio)) % 1;
    k.landerAcousticRingOpacity = 0.36 * wDive + 0.82 * wPing + 0.68 * wBio + 0.56 * wLock;

    k.consolePulse =
      0.62 +
      0.36 * wPing +
      0.24 * wBio +
      0.34 * wLock +
      0.08 * Math.sin(t * (2.6 + wPing * 4.2));
    k.consoleScanPos = Math.sin(t * (1.5 + wPing * 2.4));

    // 2. Lead & Wingman HUGIN-6000 AUV Dual-Swath Formation Choreography
    const diveProgress = Math.min(1, k.phaseProgress * 1.25);
    k.auvDiveOffsetY = wDive * (0.95 * (1 - diveProgress));
    k.auvPitchOffset = wDive * (0.12 * (1 - diveProgress * 0.65));

    const wingFloat = reducedMotion ? 0 : Math.sin(t * 1.25) * 0.14;
    k.wingmanOffsetX =
      3.75 * wDive +
      4.35 * wPing +
      3.15 * wBio +
      3.65 * wLock +
      (reducedMotion ? 0 : Math.cos(t * 0.68) * 0.16);
    k.wingmanOffsetY =
      (0.88 + 0.32 * (1 - diveProgress)) * wDive +
      0.34 * wPing +
      0.92 * wBio +
      0.48 * wLock +
      wingFloat;
    k.wingmanOffsetZ =
      1.35 * wDive +
      0.55 * wPing +
      1.05 * wBio +
      0.95 * wLock;
    k.wingmanRoll = reducedMotion ? 0 : Math.sin(t * 1.45 + 0.8) * 0.055;

    const wingPropRate = 10.5 + 3.2 * wDive + 4.4 * wPing + 2.0 * wBio + 1.2 * wLock;
    this.wingmanPropAngle = (this.wingmanPropAngle + scaledDt * wingPropRate) % (Math.PI * 200);
    k.wingmanPropSpinRad = this.wingmanPropAngle;
    k.wingmanSwathOpacity = 0.44 * wDive + 0.88 * wPing + 0.56 * wBio + 0.64 * wLock;

    k.swathIntensityBoost = 1.0 + 0.58 * wPing + 0.16 * wBio + 0.25 * wLock;
    k.pingWavePhase = (t * (0.55 + 0.65 * wPing)) % 1;
    k.pingRingIntensity = 0.28 * wDive + 1.0 * wPing + 0.48 * wBio + 0.34 * wLock;

    // 3. Bioluminescent Deep-Sea Manta Ray
    const mantaRate = 0.34 + 0.12 * wPing + 0.18 * wBio;
    this.mantaPathTime += scaledDt * mantaRate;
    const mt = this.mantaPathTime;

    const patrolX = -4.2 + Math.sin(mt) * 3.1;
    const patrolY = 4.65 + Math.sin(mt * 1.4) * 0.48;
    const patrolZ = 5.2 + Math.cos(mt * 0.85) * 2.8;

    const bioX = -1.6 + Math.sin(mt * 1.25) * 2.5;
    const bioY = 4.55 + Math.sin(mt * 1.8) * 0.40;
    const bioZ = 5.6 + Math.cos(mt * 1.1) * 1.85;

    const blendBio = Math.max(0, Math.min(1, wBio + wPing * 0.25));
    const nextX = patrolX + (bioX - patrolX) * blendBio;
    const nextY = patrolY + (bioY - patrolY) * blendBio;
    const nextZ = patrolZ + (bioZ - patrolZ) * blendBio;

    const mtAhead = mt + 0.08;
    const aheadPatrolX = -4.2 + Math.sin(mtAhead) * 3.1;
    const aheadPatrolZ = 5.2 + Math.cos(mtAhead * 0.85) * 2.8;
    const aheadBioX = -1.6 + Math.sin(mtAhead * 1.25) * 2.5;
    const aheadBioZ = 5.6 + Math.cos(mtAhead * 1.1) * 1.85;
    const dx = (aheadPatrolX + (aheadBioX - aheadPatrolX) * blendBio) - nextX;
    const dz = (aheadPatrolZ + (aheadBioZ - aheadPatrolZ) * blendBio) - nextZ;

    k.mantaPosX = nextX;
    k.mantaPosY = nextY;
    k.mantaPosZ = nextZ;
    k.mantaYaw = Math.atan2(dx, dz);
    k.mantaPitch = -Math.cos(mt * 1.4) * 0.12;
    k.mantaRoll = -Math.sin(mt) * 0.22;

    this.mantaWingPhase = (this.mantaWingPhase + scaledDt * (2.35 + 0.9 * wBio + 0.4 * wPing)) % (Math.PI * 200);
    k.mantaWingPhase = this.mantaWingPhase;

    const pingEchoFlash = 0.5 + 0.5 * Math.sin(t * 5.2);
    k.mantaBiolumGlow =
      0.50 * wDive +
      (0.70 + 0.25 * pingEchoFlash) * wPing +
      (0.92 + 0.08 * Math.sin(t * 3.8)) * wBio +
      0.58 * wLock;
    k.bioLockOpacity = Math.max(0, Math.min(1, wBio * 0.95 + wPing * 0.24));

    // 4. Bioluminescent Abyssal Giant Squid gliding through SOFAR acoustic duct
    const squidRate = 0.28 + 0.10 * wPing + 0.20 * wBio;
    this.squidPathTime += scaledDt * squidRate;
    const sqT = this.squidPathTime;

    const sqPatrolX = -2.2 + Math.cos(sqT * 0.85) * 3.8;
    const sqPatrolY = 5.95 + Math.sin(sqT * 1.2) * 0.45;
    const sqPatrolZ = -1.1 + Math.sin(sqT * 0.95) * 3.1;

    const sqBioX = -0.3 + Math.cos(sqT * 1.1) * 2.6;
    const sqBioY = 5.45 + Math.sin(sqT * 1.5) * 0.35;
    const sqBioZ = 2.6 + Math.sin(sqT * 1.05) * 2.1;

    const sqBlend = Math.max(0, Math.min(1, wBio * 0.92 + wPing * 0.20));
    const sqX = sqPatrolX + (sqBioX - sqPatrolX) * sqBlend;
    const sqY = sqPatrolY + (sqBioY - sqPatrolY) * sqBlend;
    const sqZ = sqPatrolZ + (sqBioZ - sqPatrolZ) * sqBlend;

    const sqAhead = sqT + 0.08;
    const sqAheadX =
      (-2.2 + Math.cos(sqAhead * 0.85) * 3.8) +
      ((-0.3 + Math.cos(sqAhead * 1.1) * 2.6) - (-2.2 + Math.cos(sqAhead * 0.85) * 3.8)) * sqBlend;
    const sqAheadZ =
      (-1.1 + Math.sin(sqAhead * 0.95) * 3.1) +
      ((2.6 + Math.sin(sqAhead * 1.05) * 2.1) - (-1.1 + Math.sin(sqAhead * 0.95) * 3.1)) * sqBlend;

    k.squidPosX = sqX;
    k.squidPosY = sqY;
    k.squidPosZ = sqZ;
    k.squidYaw = Math.atan2(sqAheadX - sqX, sqAheadZ - sqZ);
    k.squidPitch = Math.cos(sqT * 1.2) * 0.09;
    k.squidRoll = reducedMotion ? 0 : Math.sin(sqT * 0.9) * 0.14;

    this.squidTentaclePhase = (this.squidTentaclePhase + scaledDt * (3.1 + 1.2 * wBio + 0.6 * wPing)) % (Math.PI * 200);
    k.squidTentaclePhase = this.squidTentaclePhase;
    k.squidMantlePulse = reducedMotion ? 0 : 0.5 + 0.5 * Math.sin(this.squidTentaclePhase * 0.72);
    k.squidBiolumGlow =
      0.52 * wDive +
      (0.74 + 0.22 * (0.5 + 0.5 * Math.cos(t * 4.6))) * wPing +
      (0.94 + 0.06 * Math.sin(t * 4.4)) * wBio +
      0.58 * wLock;

    k.schoolSpeedScale = 0.95 + 0.35 * wPing + 0.58 * wBio + 0.18 * wLock;
    k.schoolGlow = 0.54 + 0.32 * wPing + 0.46 * wBio + 0.22 * wLock;

    // 5. Hydrothermal Vent Plume Surge & Seabed Telemetry Beacon Lock-In
    k.ventPlumeIntensity = 0.92 + 0.12 * wPing + 0.08 * wBio + 0.42 * wLock;
    k.beaconLockProgress = 0.18 * wDive + 0.34 * wPing + 0.26 * wBio + 1.0 * wLock;
    this.beaconRingAngle = (this.beaconRingAngle + scaledDt * (1.2 + 2.4 * wLock)) % (Math.PI * 200);
    k.beaconRingSpinRad = this.beaconRingAngle;

    k.uplinkBeamOpacity = 0.34 * wDive + 0.68 * wPing + 0.58 * wBio + 0.88 * wLock;
    if (this.phase === "BIO_CONTACT") {
      k.uplinkTarget = "MANTA";
    } else if (this.phase === "SEABED_LOCK") {
      k.uplinkTarget = "BEACON";
    } else {
      k.uplinkTarget = "AUV";
    }
  }
}
