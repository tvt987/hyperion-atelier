/**
 * Wave 18 Living World Choreography Director for Helios Climate Grid.
 * Pure, deterministic state machine driving:
 *  - Phase 1 ('approach'): Airbus H145 offshore chopper banking along wind-corridor approach,
 *    engineer raising luminous marshaling wands, HVDC power pulses flowing.
 *  - Phase 2 ('touchdown'): Chopper descending and landing FLUSH on glowing green 'H' helipad,
 *    rotors spooling to crisp ground-idle, engineer confirming touchdown at illuminated SCADA deck.
 *  - Phase 3 ('gale_feather'): Force-11 storm gale streaks sweeping across the wind array,
 *    all 20 turbines feathering blades & decelerating into storm protection, chopper chocked on pad.
 *  - Phase 4 ('clean_dispatch'): 100% Net-Zero HVDC dispatch with radiant emerald balanced-grid halo,
 *    high-speed cyan-emerald HVDC power pulses, peak yaw-steered turbine rotation, chopper lift-off patrol.
 */

export type ClimateActivityPhase =
  | 'approach'
  | 'touchdown'
  | 'gale_feather'
  | 'clean_dispatch';

export const CLIMATE_ACTIVITY_PHASES: readonly ClimateActivityPhase[] = [
  'approach',
  'touchdown',
  'gale_feather',
  'clean_dispatch',
] as const;

export const MAX_DIRECTOR_DT = 0.05;
export const DEFAULT_PHASE_DURATION_SEC = 8.5;

/** Exact HVDC Substation local coordinates for the elevated circular 'H' Helipad top surface. */
export const HELIPAD_CENTER_X = 3.2;
export const HELIPAD_DECK_TOP_Y = 6.59;
export const HELIPAD_CENTER_Z = -0.2;

export type HelipadRingColorMode =
  | 'approach_green'
  | 'touchdown_lock'
  | 'gale_amber'
  | 'clean_emerald';

export type EngineerWandMode = 'marshal' | 'confirm' | 'alert' | 'dispatch';

export interface ClimateChoreographySnapshot {
  phase: ClimateActivityPhase;
  phaseIndex: number;
  phaseElapsedSec: number;
  phaseProgress: number;
  autoCycle: boolean;
  simTimeSec: number;
  reducedMotion: boolean;

  // Airbus H145 Offshore Maintenance Helicopter pose (HVDC Substation local frame)
  heliPosX: number;
  heliPosY: number;
  heliPosZ: number;
  heliYawRad: number;
  heliPitchRad: number;
  heliRollRad: number;
  heliMainRotorRpmNorm: number;
  heliTailRotorRpmNorm: number;
  heliRotorBlurOpacity: number;
  heliLandingLightIntensity: number;
  heliAltitudeAbovePad: number;
  heliLandedFlush: boolean;

  // Sculpted Offshore Grid Operations Engineer pose
  engineerBodyYawRad: number;
  engineerHeadYawRad: number;
  engineerHeadPitchRad: number;
  engineerBreathOffset: number;
  engineerBlinkScaleY: number;
  engineerLeftArmPitch: number;
  engineerLeftArmRoll: number;
  engineerRightArmPitch: number;
  engineerRightArmRoll: number;
  engineerLeftForearmBend: number;
  engineerRightForearmBend: number;
  engineerWandGlow: number;
  engineerWandMode: EngineerWandMode;

  // Turbines, HVDC Power Pulses, Gale Wind Streaks & Clean Grid Halo
  turbineSpinMultiplier: number;
  turbineBladeFeatherNorm: number;
  hvdcPulseSpeed: number;
  hvdcPulseIntensity: number;
  galeStreakOpacity: number;
  galeWindSpeedFactor: number;
  cleanHaloOpacity: number;
  helipadRingColorMode: HelipadRingColorMode;
}

export interface DirectorOptions {
  initialPhase?: ClimateActivityPhase;
  autoCycle?: boolean;
  phaseDurationSec?: number;
  reducedMotion?: boolean;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep01(t: number): number {
  const x = clamp01(t);
  return x * x * (3 - 2 * x);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function expDamp(current: number, target: number, speed: number, dt: number): number {
  if (dt <= 0) return current;
  const alpha = 1 - Math.exp(-speed * dt);
  return current + (target - current) * alpha;
}

function dampAngle(current: number, target: number, speed: number, dt: number): number {
  if (dt <= 0) return current;
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  const alpha = 1 - Math.exp(-speed * dt);
  return current + diff * alpha;
}

/** Clamps frame delta time strictly to [0, MAX_DIRECTOR_DT] for 60 FPS / SwiftShader stability. */
export function clampDirectorDt(rawDtSec: number): number {
  if (!Number.isFinite(rawDtSec) || rawDtSec <= 0) return 0;
  return Math.min(MAX_DIRECTOR_DT, rawDtSec);
}

export function getNextClimatePhase(current: ClimateActivityPhase): ClimateActivityPhase {
  const idx = CLIMATE_ACTIVITY_PHASES.indexOf(current);
  const nextIdx = (idx + 1) % CLIMATE_ACTIVITY_PHASES.length;
  return CLIMATE_ACTIVITY_PHASES[nextIdx];
}

export class ClimateActivityDirector {
  private readonly phaseDurationSec: number;
  private readonly snapshot: ClimateChoreographySnapshot;

  // Target values updated every step without allocating objects
  private targetHeliX = HELIPAD_CENTER_X + 3.8;
  private targetHeliY = HELIPAD_DECK_TOP_Y + 3.2;
  private targetHeliZ = HELIPAD_CENTER_Z - 2.0;
  private targetHeliYaw = -1.48;
  private targetHeliPitch = 0.07;
  private targetHeliRoll = 0.14;
  private targetMainRpm = 1.0;
  private targetTailRpm = 1.0;
  private targetRotorBlur = 0.44;
  private targetLandingLight = 0.85;

  private targetSpinMult = 1.0;
  private targetFeather = 0.0;
  private targetPulseSpeed = 0.46;
  private targetPulseIntensity = 0.78;
  private targetGaleOpacity = 0.0;
  private targetGaleWindFactor = 1.0;
  private targetCleanHalo = 0.16;

  private targetEngBodyYaw = -0.36;
  private targetEngHeadYaw = 0.24;
  private targetEngHeadPitch = -0.14;
  private targetLeftArmPitch = -0.22;
  private targetLeftArmRoll = -2.22;
  private targetRightArmPitch = -0.22;
  private targetRightArmRoll = 2.22;
  private targetLeftForearm = 0.34;
  private targetRightForearm = -0.34;
  private targetWandGlow = 1.0;

  public constructor(options: DirectorOptions = {}) {
    this.phaseDurationSec = Math.max(2.0, options.phaseDurationSec ?? DEFAULT_PHASE_DURATION_SEC);
    const initialPhase = options.initialPhase ?? 'approach';
    const initialIdx = Math.max(0, CLIMATE_ACTIVITY_PHASES.indexOf(initialPhase));

    this.snapshot = {
      phase: initialPhase,
      phaseIndex: initialIdx,
      phaseElapsedSec: 0,
      phaseProgress: 0,
      autoCycle: options.autoCycle ?? true,
      simTimeSec: 0,
      reducedMotion: options.reducedMotion ?? false,

      heliPosX: HELIPAD_CENTER_X + 4.4,
      heliPosY: HELIPAD_DECK_TOP_Y + 3.4,
      heliPosZ: HELIPAD_CENTER_Z - 2.6,
      heliYawRad: -0.78,
      heliPitchRad: 0.08,
      heliRollRad: 0.16,
      heliMainRotorRpmNorm: 1.0,
      heliTailRotorRpmNorm: 1.0,
      heliRotorBlurOpacity: 0.46,
      heliLandingLightIntensity: 1.0,
      heliAltitudeAbovePad: 3.4,
      heliLandedFlush: false,

      engineerBodyYawRad: -0.34,
      engineerHeadYawRad: 0.36,
      engineerHeadPitchRad: -0.18,
      engineerBreathOffset: 0,
      engineerBlinkScaleY: 1.0,
      engineerLeftArmPitch: -2.35,
      engineerLeftArmRoll: 0.48,
      engineerRightArmPitch: -2.45,
      engineerRightArmRoll: -0.46,
      engineerLeftForearmBend: -0.45,
      engineerRightForearmBend: -0.45,
      engineerWandGlow: 1.0,
      engineerWandMode: 'marshal',

      turbineSpinMultiplier: 1.0,
      turbineBladeFeatherNorm: 0.0,
      hvdcPulseSpeed: 0.46,
      hvdcPulseIntensity: 0.78,
      galeStreakOpacity: 0.0,
      galeWindSpeedFactor: 1.0,
      cleanHaloOpacity: 0.16,
      helipadRingColorMode: 'approach_green',
    };

    this.computeTargetsForCurrentState();
    this.snapToTargets();
  }

  public getPhase(): ClimateActivityPhase {
    return this.snapshot.phase;
  }

  public isAutoCycle(): boolean {
    return this.snapshot.autoCycle;
  }

  public setAutoCycle(enabled: boolean): void {
    this.snapshot.autoCycle = enabled;
  }

  public setReducedMotion(enabled: boolean): void {
    this.snapshot.reducedMotion = enabled;
  }

  /**
   * Manually switches to a specific choreography phase.
   * When selecting 'touchdown', primes helicopter cleanly over final flare so landing settles
   * smoothly and flush on the green 'H' helipad within ~0.42s.
   */
  public setPhase(phase: ClimateActivityPhase, snapImmediate = false): void {
    const idx = CLIMATE_ACTIVITY_PHASES.indexOf(phase);
    if (idx < 0) return;

    this.snapshot.phase = phase;
    this.snapshot.phaseIndex = idx;
    this.snapshot.phaseElapsedSec = 0;
    this.snapshot.phaseProgress = 0;

    if (phase === 'touchdown' && !snapImmediate) {
      // Begin touchdown flare cleanly right above helipad center so skids land flush within ~0.25s
      this.snapshot.heliPosX = HELIPAD_CENTER_X + 0.35;
      this.snapshot.heliPosZ = HELIPAD_CENTER_Z - 0.18;
      if (this.snapshot.heliPosY > HELIPAD_DECK_TOP_Y + 0.75) {
        this.snapshot.heliPosY = HELIPAD_DECK_TOP_Y + 0.65;
      }
      this.snapshot.heliYawRad = -1.42;
    }

    this.computeTargetsForCurrentState();
    if (snapImmediate || this.snapshot.reducedMotion) {
      this.snapToTargets();
    }
  }

  public reset(): void {
    this.snapshot.simTimeSec = 0;
    this.snapshot.autoCycle = true;
    this.setPhase('approach', true);
  }

  public getSnapshot(): Readonly<ClimateChoreographySnapshot> {
    return this.snapshot;
  }

  /**
   * Advances simulation by rawDtSec (clamped to <= MAX_DIRECTOR_DT = 0.05s) with zero allocations.
   * Returns true if auto-cycle rolled over to the next phase on this tick.
   */
  public step(rawDtSec: number): boolean {
    const dt = clampDirectorDt(rawDtSec);
    if (dt <= 0) {
      return false;
    }

    const s = this.snapshot;
    s.simTimeSec += dt;
    s.phaseElapsedSec += dt;

    let phaseChanged = false;
    if (s.autoCycle && s.phaseElapsedSec >= this.phaseDurationSec) {
      const next = getNextClimatePhase(s.phase);
      s.phase = next;
      s.phaseIndex = CLIMATE_ACTIVITY_PHASES.indexOf(next);
      s.phaseElapsedSec = s.phaseElapsedSec % this.phaseDurationSec;
      phaseChanged = true;
    }
    s.phaseProgress = clamp01(s.phaseElapsedSec / this.phaseDurationSec);

    this.computeTargetsForCurrentState();

    // Responsive exponential damping so phase clicks converge briskly while staying silky at 60 FPS
    const poseSpeed = s.phase === 'touchdown' ? 18.0 : 7.2;
    const fxSpeed = 7.5;

    if (s.reducedMotion) {
      this.snapToTargets();
    } else {
      s.heliPosX = expDamp(s.heliPosX, this.targetHeliX, poseSpeed, dt);
      s.heliPosY = Math.max(
        HELIPAD_DECK_TOP_Y,
        expDamp(s.heliPosY, this.targetHeliY, poseSpeed, dt),
      );
      s.heliPosZ = expDamp(s.heliPosZ, this.targetHeliZ, poseSpeed, dt);
      s.heliYawRad = dampAngle(s.heliYawRad, this.targetHeliYaw, 8.5, dt);
      s.heliPitchRad = expDamp(s.heliPitchRad, this.targetHeliPitch, 9.0, dt);
      s.heliRollRad = expDamp(s.heliRollRad, this.targetHeliRoll, 9.0, dt);
      s.heliMainRotorRpmNorm = expDamp(s.heliMainRotorRpmNorm, this.targetMainRpm, 6.2, dt);
      s.heliTailRotorRpmNorm = expDamp(s.heliTailRotorRpmNorm, this.targetTailRpm, 6.2, dt);
      s.heliRotorBlurOpacity = expDamp(s.heliRotorBlurOpacity, this.targetRotorBlur, 6.2, dt);
      s.heliLandingLightIntensity = expDamp(
        s.heliLandingLightIntensity,
        this.targetLandingLight,
        7.5,
        dt,
      );

      // Snap altitude strictly flush to deck once within 6cm during landing phases
      if (
        (s.phase === 'touchdown' && s.phaseElapsedSec >= 0.18) ||
        s.phase === 'gale_feather'
      ) {
        if (Math.abs(s.heliPosY - HELIPAD_DECK_TOP_Y) < 0.08) {
          s.heliPosY = HELIPAD_DECK_TOP_Y;
        }
      }

      s.engineerBodyYawRad = dampAngle(s.engineerBodyYawRad, this.targetEngBodyYaw, 6.5, dt);
      s.engineerHeadYawRad = dampAngle(s.engineerHeadYawRad, this.targetEngHeadYaw, 7.5, dt);
      s.engineerHeadPitchRad = expDamp(s.engineerHeadPitchRad, this.targetEngHeadPitch, 7.5, dt);
      s.engineerLeftArmPitch = expDamp(s.engineerLeftArmPitch, this.targetLeftArmPitch, 9.0, dt);
      s.engineerLeftArmRoll = expDamp(s.engineerLeftArmRoll, this.targetLeftArmRoll, 9.0, dt);
      s.engineerRightArmPitch = expDamp(s.engineerRightArmPitch, this.targetRightArmPitch, 9.0, dt);
      s.engineerRightArmRoll = expDamp(s.engineerRightArmRoll, this.targetRightArmRoll, 9.0, dt);
      s.engineerLeftForearmBend = expDamp(s.engineerLeftForearmBend, this.targetLeftForearm, 9.0, dt);
      s.engineerRightForearmBend = expDamp(
        s.engineerRightForearmBend,
        this.targetRightForearm,
        9.0,
        dt,
      );
      s.engineerWandGlow = expDamp(s.engineerWandGlow, this.targetWandGlow, 6.5, dt);

      s.turbineSpinMultiplier = expDamp(s.turbineSpinMultiplier, this.targetSpinMult, 5.8, dt);
      s.turbineBladeFeatherNorm = expDamp(s.turbineBladeFeatherNorm, this.targetFeather, 6.4, dt);
      s.hvdcPulseSpeed = expDamp(s.hvdcPulseSpeed, this.targetPulseSpeed, fxSpeed, dt);
      s.hvdcPulseIntensity = expDamp(s.hvdcPulseIntensity, this.targetPulseIntensity, fxSpeed, dt);
      s.galeStreakOpacity = expDamp(s.galeStreakOpacity, this.targetGaleOpacity, fxSpeed, dt);
      s.galeWindSpeedFactor = expDamp(s.galeWindSpeedFactor, this.targetGaleWindFactor, fxSpeed, dt);
      s.cleanHaloOpacity = expDamp(s.cleanHaloOpacity, this.targetCleanHalo, fxSpeed, dt);
    }

    // Continuous natural breathing + blink rhythm (muted cleanly when reducedMotion is active)
    if (s.reducedMotion) {
      s.engineerBreathOffset = 0;
      s.engineerBlinkScaleY = 1.0;
    } else {
      s.engineerBreathOffset = Math.sin(s.simTimeSec * 2.15) * 0.016;
      const blinkCycle = s.simTimeSec % 3.85;
      if (blinkCycle > 3.70) {
        const blinkPhase = (blinkCycle - 3.70) / 0.15;
        s.engineerBlinkScaleY = 1.0 - 0.88 * Math.sin(blinkPhase * Math.PI);
      } else {
        s.engineerBlinkScaleY = 1.0;
      }
    }

    s.heliAltitudeAbovePad = Math.max(0, s.heliPosY - HELIPAD_DECK_TOP_Y);
    s.heliLandedFlush =
      s.heliAltitudeAbovePad <= 0.025 &&
      Math.hypot(s.heliPosX - HELIPAD_CENTER_X, s.heliPosZ - HELIPAD_CENTER_Z) <= 0.25;

    return phaseChanged;
  }

  private computeTargetsForCurrentState(): void {
    const s = this.snapshot;
    const t = s.reducedMotion ? 0 : s.simTimeSec;
    const pe = s.reducedMotion ? this.phaseDurationSec : s.phaseElapsedSec;

    if (s.phase === 'approach') {
      // Orbital wind-corridor approach path smoothly curving & descending toward the green 'H' helipad
      const approachU = smoothstep01(pe / 6.8);
      const orbitSway = Math.sin(t * 0.65) * 0.22;
      const radius = lerp(4.6, 2.0, approachU);
      const ang = -0.42 + orbitSway + approachU * 0.32;
      const alt = lerp(3.45, 1.75, approachU) + Math.sin(t * 2.1) * 0.12;

      this.targetHeliX = HELIPAD_CENTER_X + Math.cos(ang) * radius;
      this.targetHeliZ = HELIPAD_CENTER_Z + Math.sin(ang) * radius * 0.62 - 0.5 * (1 - approachU);
      this.targetHeliY = HELIPAD_DECK_TOP_Y + alt;
      // 3/4 broadside approach yaw showing full nose glass canopy, coast-orange livery & Fenestron tail!
      this.targetHeliYaw = -1.52 + orbitSway * 0.35;
      this.targetHeliPitch = 0.08 - approachU * 0.03;
      this.targetHeliRoll = 0.15 * (1 - approachU * 0.4) + Math.cos(t * 0.65) * 0.04;
      this.targetMainRpm = 1.0;
      this.targetTailRpm = 1.0;
      this.targetRotorBlur = 0.44;
      this.targetLandingLight = 0.85;

      // Engineer waves BOTH arms wide outward in open V marshaling pose (100% clear of open smiling face!)
      const wave = Math.sin(t * 4.8);
      this.targetEngBodyYaw = -0.36;
      this.targetEngHeadYaw = 0.22 + Math.sin(t * 0.9) * 0.08;
      this.targetEngHeadPitch = -0.14;
      this.targetLeftArmPitch = -0.22;
      this.targetLeftArmRoll = -2.22 + wave * 0.26;
      this.targetRightArmPitch = -0.22;
      this.targetRightArmRoll = 2.22 - wave * 0.26;
      this.targetLeftForearm = 0.34 + wave * 0.16;
      this.targetRightForearm = -0.34 - wave * 0.16;
      this.targetWandGlow = 1.0;
      s.engineerWandMode = 'marshal';

      this.targetSpinMult = 1.0;
      this.targetFeather = 0.0;
      this.targetPulseSpeed = 0.46;
      this.targetPulseIntensity = 0.78;
      this.targetGaleOpacity = 0.0;
      this.targetGaleWindFactor = 1.0;
      this.targetCleanHalo = 0.18;
      s.helipadRingColorMode = 'approach_green';
    } else if (s.phase === 'touchdown') {
      // Smooth rapid vertical flare landing FLUSH onto the glowing green 'H' helipad
      const tLand = clamp01(pe / 0.18);
      const easeOut = 1 - Math.pow(1 - tLand, 3);
      const alt = (1 - easeOut) * 0.65;

      this.targetHeliX = lerp(HELIPAD_CENTER_X + 0.35, HELIPAD_CENTER_X, easeOut);
      this.targetHeliZ = lerp(HELIPAD_CENTER_Z - 0.18, HELIPAD_CENTER_Z, easeOut);
      this.targetHeliY = HELIPAD_DECK_TOP_Y + alt;
      // 3/4 broadside showcase yaw: nose angled left-front, Fenestron tail sweeping right, skids flush on 'H'!
      this.targetHeliYaw = -1.42;
      this.targetHeliPitch = lerp(-0.04, 0.0, easeOut);
      this.targetHeliRoll = lerp(0.03, 0.0, easeOut);
      // Spool smoothly down to ground-idle so individual rotor blades visibly sweep above deck
      this.targetMainRpm = lerp(0.75, 0.32, smoothstep01(pe / 0.55));
      this.targetTailRpm = lerp(0.75, 0.32, smoothstep01(pe / 0.55));
      this.targetRotorBlur = lerp(0.32, 0.14, smoothstep01(pe / 0.55));
      this.targetLandingLight = lerp(0.7, 0.12, easeOut);

      // Engineer smiles warmly toward camera: left hand relaxed clear of SCADA console, right hand saluting landed H145!
      const nod = Math.sin(t * 2.4) * 0.05;
      this.targetEngBodyYaw = -0.38;
      this.targetEngHeadYaw = 0.12 + Math.sin(t * 1.1) * 0.08;
      this.targetEngHeadPitch = -0.02 + nod;
      this.targetLeftArmPitch = -0.22;
      this.targetLeftArmRoll = -0.58 + Math.sin(t * 2.0) * 0.06;
      this.targetRightArmPitch = -0.22;
      this.targetRightArmRoll = 2.16 + Math.sin(t * 2.2) * 0.10;
      this.targetLeftForearm = 0.28;
      this.targetRightForearm = -0.36;
      this.targetWandGlow = 0.92;
      s.engineerWandMode = 'confirm';

      this.targetSpinMult = 1.04;
      this.targetFeather = 0.0;
      this.targetPulseSpeed = 0.56;
      this.targetPulseIntensity = 0.86;
      this.targetGaleOpacity = 0.0;
      this.targetGaleWindFactor = 1.0;
      this.targetCleanHalo = 0.32;
      s.helipadRingColorMode = 'touchdown_lock';
    } else if (s.phase === 'gale_feather') {
      // Force-11 Storm Protection: Chopper chocked on pad, turbines pitch-feathered, amber gale streaks!
      this.targetHeliX = HELIPAD_CENTER_X;
      this.targetHeliZ = HELIPAD_CENTER_Z;
      this.targetHeliY = HELIPAD_DECK_TOP_Y;
      this.targetHeliYaw = -1.42;
      this.targetHeliPitch = Math.sin(t * 4.2) * 0.012;
      this.targetHeliRoll = Math.sin(t * 5.6) * 0.018;
      this.targetMainRpm = 0.06;
      this.targetTailRpm = 0.06;
      this.targetRotorBlur = 0.04;
      this.targetLandingLight = 0.12;

      // Engineer checks illuminated SCADA console monitoring storm pitch-feather protection
      this.targetEngBodyYaw = -0.58;
      this.targetEngHeadYaw = -0.18 + Math.sin(t * 1.6) * 0.10;
      this.targetEngHeadPitch = 0.04;
      this.targetLeftArmPitch = -0.45;
      this.targetLeftArmRoll = -0.92;
      this.targetRightArmPitch = -0.22;
      this.targetRightArmRoll = 0.55;
      this.targetLeftForearm = 0.45;
      this.targetRightForearm = -0.25;
      this.targetWandGlow = 0.65;
      s.engineerWandMode = 'alert';

      this.targetSpinMult = 0.12;
      this.targetFeather = 1.0;
      this.targetPulseSpeed = 0.16;
      this.targetPulseIntensity = 0.32;
      this.targetGaleOpacity = 0.84;
      this.targetGaleWindFactor = 2.45;
      this.targetCleanHalo = 0.08;
      s.helipadRingColorMode = 'gale_amber';
    } else {
      // Phase 4: 'clean_dispatch' — 100% Net-Zero Clean HVDC Dispatch!
      const liftU = smoothstep01(pe / 1.4);
      const patrolAngle = t * 0.55;
      this.targetHeliX = HELIPAD_CENTER_X + lerp(0.0, 2.8 + Math.cos(patrolAngle) * 1.7, liftU);
      this.targetHeliZ = HELIPAD_CENTER_Z + lerp(0.0, -2.2 + Math.sin(patrolAngle) * 1.1, liftU);
      this.targetHeliY = HELIPAD_DECK_TOP_Y + lerp(0.0, 2.9 + Math.sin(t * 1.8) * 0.14, liftU);
      this.targetHeliYaw = -1.35 - Math.sin(patrolAngle) * 0.24;
      this.targetHeliPitch = 0.04 * liftU;
      this.targetHeliRoll = Math.cos(patrolAngle) * 0.11 * liftU;
      this.targetMainRpm = lerp(0.45, 0.98, liftU);
      this.targetTailRpm = lerp(0.45, 0.98, liftU);
      this.targetRotorBlur = lerp(0.18, 0.42, liftU);
      this.targetLandingLight = 0.45;

      // Engineer celebrates 100% Net-Zero Clean Dispatch with wide open victorious emerald wand salute!
      const pulseGesture = Math.sin(t * 2.6) * 0.14;
      this.targetEngBodyYaw = -0.34;
      this.targetEngHeadYaw = 0.10 + Math.sin(t * 1.0) * 0.08;
      this.targetEngHeadPitch = -0.04;
      this.targetLeftArmPitch = -0.18;
      this.targetLeftArmRoll = -2.18 + pulseGesture;
      this.targetRightArmPitch = -0.18;
      this.targetRightArmRoll = 2.24 - pulseGesture;
      this.targetLeftForearm = 0.30;
      this.targetRightForearm = -0.30;
      this.targetWandGlow = 1.0;
      s.engineerWandMode = 'dispatch';

      this.targetSpinMult = 1.24;
      this.targetFeather = 0.0;
      this.targetPulseSpeed = 0.96;
      this.targetPulseIntensity = 1.0;
      this.targetGaleOpacity = 0.0;
      this.targetGaleWindFactor = 1.15;
      this.targetCleanHalo = 0.94;
      s.helipadRingColorMode = 'clean_emerald';
    }
  }

  private snapToTargets(): void {
    const s = this.snapshot;
    s.heliPosX = this.targetHeliX;
    s.heliPosY = Math.max(HELIPAD_DECK_TOP_Y, this.targetHeliY);
    s.heliPosZ = this.targetHeliZ;
    s.heliYawRad = this.targetHeliYaw;
    s.heliPitchRad = this.targetHeliPitch;
    s.heliRollRad = this.targetHeliRoll;
    s.heliMainRotorRpmNorm = this.targetMainRpm;
    s.heliTailRotorRpmNorm = this.targetTailRpm;
    s.heliRotorBlurOpacity = this.targetRotorBlur;
    s.heliLandingLightIntensity = this.targetLandingLight;
    s.heliAltitudeAbovePad = Math.max(0, s.heliPosY - HELIPAD_DECK_TOP_Y);
    s.heliLandedFlush =
      s.heliAltitudeAbovePad <= 0.025 &&
      Math.hypot(s.heliPosX - HELIPAD_CENTER_X, s.heliPosZ - HELIPAD_CENTER_Z) <= 0.25;

    s.engineerBodyYawRad = this.targetEngBodyYaw;
    s.engineerHeadYawRad = this.targetEngHeadYaw;
    s.engineerHeadPitchRad = this.targetEngHeadPitch;
    s.engineerLeftArmPitch = this.targetLeftArmPitch;
    s.engineerLeftArmRoll = this.targetLeftArmRoll;
    s.engineerRightArmPitch = this.targetRightArmPitch;
    s.engineerRightArmRoll = this.targetRightArmRoll;
    s.engineerLeftForearmBend = this.targetLeftForearm;
    s.engineerRightForearmBend = this.targetRightForearm;
    s.engineerWandGlow = this.targetWandGlow;

    s.turbineSpinMultiplier = this.targetSpinMult;
    s.turbineBladeFeatherNorm = this.targetFeather;
    s.hvdcPulseSpeed = this.targetPulseSpeed;
    s.hvdcPulseIntensity = this.targetPulseIntensity;
    s.galeStreakOpacity = this.targetGaleOpacity;
    s.galeWindSpeedFactor = this.targetGaleWindFactor;
    s.cleanHaloOpacity = this.targetCleanHalo;
  }
}
