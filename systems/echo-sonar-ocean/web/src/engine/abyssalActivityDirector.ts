/**
 * Wave 18 Living World Activity Director for Echo Sonar Ocean.
 *
 * Pure deterministic, zero-allocation-per-frame choreography engine driving:
 *  - Phase 1 (SUB_DIVE): Bathysphere observation pod & HUGIN-6000 AUV dive alignment
 *  - Phase 2 (MULTIBEAM_PING): High-intensity 128-beam MBES ping sweeps & waterfall telemetry
 *  - Phase 3 (BIO_CONTACT): Bioluminescent deep-sea manta ray & lantern fish acoustic contact
 *  - Phase 4 (SEABED_LOCK): Emerald precision seabed beacon lock-in & hydrothermal plume surge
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

export interface PhaseWeights {
  SUB_DIVE: number;
  MULTIBEAM_PING: number;
  BIO_CONTACT: number;
  SEABED_LOCK: number;
}

export interface LivingAbyssalKinematics {
  activePhase: AbyssalActivityPhase;
  phaseProgress: number; // 0..1 within current phase
  // Panoramic Bathysphere Observation Pod
  podPosX: number;
  podPosY: number;
  podPosZ: number;
  podYaw: number;
  podPitch: number;
  podRoll: number;
  podThrusterSpinRad: number;
  consolePulse: number;
  consoleScanPos: number; // -1..+1 sweep bar on sonar waterfall
  podSpotOpacity: number;
  // Sculpted Marine Acoustic Scientist Pilot
  pilotBreath: number;
  pilotHeadYaw: number;
  pilotHeadPitch: number;
  pilotBlink: number; // 0 = open, 1 = closed
  pilotBrowLift: number;
  pilotLeftArmPitch: number;
  pilotRightArmPitch: number;
  pilotRightArmYaw: number;
  // AUV & Multibeam Sonar Sweeps
  auvDiveOffsetY: number;
  auvPitchOffset: number;
  swathIntensityBoost: number;
  pingWavePhase: number;
  pingRingIntensity: number;
  // Bioluminescent Deep-Sea Manta Ray & Lantern Fish School
  mantaPosX: number;
  mantaPosY: number;
  mantaPosZ: number;
  mantaYaw: number;
  mantaPitch: number;
  mantaRoll: number;
  mantaWingPhase: number;
  mantaBiolumGlow: number;
  bioLockOpacity: number;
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
  private thrusterAngle = 0;
  private beaconRingAngle = 0;
  private mantaWingPhase = 0;
  private mantaPathTime = 0.65;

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
      podPosX: 11.4,
      podPosY: 5.5,
      podPosZ: 7.4,
      podYaw: 0.42,
      podPitch: 0,
      podRoll: 0,
      podThrusterSpinRad: 0,
      consolePulse: 0.65,
      consoleScanPos: 0,
      podSpotOpacity: 0.16,
      pilotBreath: 0,
      pilotHeadYaw: 0,
      pilotHeadPitch: 0,
      pilotBlink: 0,
      pilotBrowLift: 0,
      pilotLeftArmPitch: 0,
      pilotRightArmPitch: 0,
      pilotRightArmYaw: 0,
      auvDiveOffsetY: 0,
      auvPitchOffset: 0,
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
      schoolSpeedScale: 1.0,
      schoolGlow: 0.62,
      ventPlumeIntensity: 0.95,
      beaconLockProgress: 0.18,
      beaconRingSpinRad: 0,
      uplinkBeamOpacity: 0.35,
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

    // 1. Bathysphere Observation Pod hover & phase-directed orientation
    const bob = reducedMotion ? 0 : Math.sin(t * 1.18) * 0.16;
    const sway = reducedMotion ? 0 : Math.cos(t * 0.72) * 0.12;
    const diveDrop = wDive * (0.28 - 0.52 * Math.sin(Math.min(1, k.phaseProgress) * Math.PI * 0.5));
    k.podPosX = 11.45 - wPing * 0.35 - wBio * 0.25 + wLock * 0.12 + sway;
    k.podPosY = 5.42 + diveDrop - wPing * 0.18 + wBio * 0.16 - wLock * 0.22 + bob;
    k.podPosZ = 7.35 + wPing * 0.28 + wBio * 0.18 - wLock * 0.15;

    // Facing 3/4 toward foreground camera (+0.45 rad) while tracking each phase focus
    k.podYaw =
      0.46 * wDive +
      0.40 * wPing +
      0.30 * wBio +
      0.48 * wLock +
      (reducedMotion ? 0 : Math.sin(t * 0.55) * 0.04);
    k.podPitch =
      -0.08 * wDive -
      0.04 * wPing +
      0.03 * wBio -
      0.06 * wLock +
      (reducedMotion ? 0 : Math.cos(t * 0.9) * 0.02);
    k.podRoll = reducedMotion ? 0 : Math.sin(t * 0.85) * 0.035;

    const thrusterRate = 5.2 + wDive * 3.8 + wPing * 2.4 + wBio * 1.4 + wLock * 0.8;
    this.thrusterAngle = (this.thrusterAngle + scaledDt * thrusterRate) % (Math.PI * 200);
    k.podThrusterSpinRad = this.thrusterAngle;

    k.consolePulse =
      0.58 +
      0.38 * wPing +
      0.24 * wBio +
      0.32 * wLock +
      0.08 * Math.sin(t * (2.6 + wPing * 4.2));
    k.consoleScanPos = Math.sin(t * (1.5 + wPing * 2.4));
    k.podSpotOpacity = 0.08 + 0.04 * wDive + 0.06 * wPing + 0.03 * wBio + 0.03 * wLock;

    // 2. Sculpted Expressive Marine Acoustic Scientist Pilot
    k.pilotBreath = reducedMotion ? 0 : Math.sin(t * 2.15) * 0.018;
    // Natural blink cycle every 3.8s (~160ms close-open envelope)
    const blinkCycle = (t + 1.1) % 3.8;
    k.pilotBlink =
      !reducedMotion && blinkCycle > 3.62
        ? Math.sin(((blinkCycle - 3.62) / 0.18) * Math.PI)
        : 0;

    k.pilotHeadYaw =
      (Math.sin(t * 0.85) * 0.12) * wDive +
      (-0.08 + Math.sin(t * 1.6) * 0.08) * wPing +
      (-0.28 + Math.sin(t * 1.1) * 0.07) * wBio +
      (0.06 + Math.sin(t * 0.95) * 0.06) * wLock;

    k.pilotHeadPitch =
      (-0.04 + Math.sin(t * 1.1) * 0.04) * wDive +
      (-0.14 + Math.sin(t * 2.2) * 0.04) * wPing +
      (0.06 + Math.sin(t * 1.4) * 0.04) * wBio +
      (0.02 + Math.sin(t * 2.4) * 0.08) * wLock;

    k.pilotBrowLift = 0.008 * wPing + 0.022 * wBio + 0.016 * wLock;

    // Articulated hands: steady console piloting -> rapid sonar tuning -> excited pointing -> lock-in
    k.pilotLeftArmPitch =
      -0.46 +
      Math.sin(t * (1.8 + wPing * 3.0)) * (0.04 + 0.07 * wPing) -
      0.06 * wDive;
    k.pilotRightArmPitch =
      -0.48 * wDive +
      (-0.56 + Math.sin(t * 4.4) * 0.09) * wPing +
      (-0.98 + Math.sin(t * 2.1) * 0.08) * wBio +
      (-0.62 + Math.sin(t * 2.6) * 0.05) * wLock;
    k.pilotRightArmYaw = -0.08 * wDive - 0.04 * wPing - 0.38 * wBio + 0.08 * wLock;

    // 3. AUV & Multibeam Sonar Choreography
    const diveProgress = Math.min(1, k.phaseProgress * 1.25);
    k.auvDiveOffsetY = wDive * (1.15 * (1 - diveProgress));
    k.auvPitchOffset = wDive * (0.14 * (1 - diveProgress * 0.65));
    k.swathIntensityBoost = 1.0 + 0.58 * wPing + 0.12 * wBio + 0.25 * wLock;
    k.pingWavePhase = (t * (0.55 + 0.65 * wPing)) % 1;
    k.pingRingIntensity = 0.22 * wDive + 1.0 * wPing + 0.45 * wBio + 0.32 * wLock;

    // 4. Bioluminescent Deep-Sea Manta Ray & Lantern Fish School
    const mantaRate = 0.34 + 0.12 * wPing + 0.18 * wBio;
    this.mantaPathTime += scaledDt * mantaRate;
    const mt = this.mantaPathTime;

    // Patrol ellipse in open foreground-left abyssal water column, sweeping hero-center during BIO_CONTACT
    const patrolX = -4.2 + Math.sin(mt) * 3.1;
    const patrolY = 4.65 + Math.sin(mt * 1.4) * 0.52;
    const patrolZ = 5.4 + Math.cos(mt * 0.85) * 2.8;

    const bioX = -1.6 + Math.sin(mt * 1.25) * 2.6;
    const bioY = 4.55 + Math.sin(mt * 1.8) * 0.42;
    const bioZ = 6.2 + Math.cos(mt * 1.1) * 1.9;

    const blendBio = Math.max(0, Math.min(1, wBio + wPing * 0.25));
    const nextX = patrolX + (bioX - patrolX) * blendBio;
    const nextY = patrolY + (bioY - patrolY) * blendBio;
    const nextZ = patrolZ + (bioZ - patrolZ) * blendBio;

    // Compute smooth forward heading tangent analytically from small lookahead
    const mtAhead = mt + 0.08;
    const aheadPatrolX = -4.2 + Math.sin(mtAhead) * 3.1;
    const aheadPatrolZ = 5.4 + Math.cos(mtAhead * 0.85) * 2.8;
    const aheadBioX = -1.6 + Math.sin(mtAhead * 1.25) * 2.6;
    const aheadBioZ = 6.2 + Math.cos(mtAhead * 1.1) * 1.9;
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
      0.48 * wDive +
      (0.68 + 0.26 * pingEchoFlash) * wPing +
      (0.92 + 0.08 * Math.sin(t * 3.8)) * wBio +
      0.56 * wLock;
    k.bioLockOpacity = Math.max(0, Math.min(1, wBio * 0.95 + wPing * 0.22));
    k.schoolSpeedScale = 0.9 + 0.35 * wPing + 0.55 * wBio + 0.15 * wLock;
    k.schoolGlow = 0.52 + 0.32 * wPing + 0.48 * wBio + 0.20 * wLock;

    // 5. Hydrothermal Vent Plume Surge & Seabed Telemetry Beacon Lock-In
    k.ventPlumeIntensity = 0.92 + 0.12 * wPing + 0.08 * wBio + 0.42 * wLock;
    k.beaconLockProgress = 0.18 * wDive + 0.34 * wPing + 0.26 * wBio + 1.0 * wLock;
    this.beaconRingAngle = (this.beaconRingAngle + scaledDt * (1.2 + 2.4 * wLock)) % (Math.PI * 200);
    k.beaconRingSpinRad = this.beaconRingAngle;

    k.uplinkBeamOpacity = 0.28 * wDive + 0.62 * wPing + 0.56 * wBio + 0.85 * wLock;
    if (this.phase === "BIO_CONTACT") {
      k.uplinkTarget = "MANTA";
    } else if (this.phase === "SEABED_LOCK") {
      k.uplinkTarget = "BEACON";
    } else {
      k.uplinkTarget = "AUV";
    }
  }
}
