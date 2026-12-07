/**
 * Wave 21B Context-Authentic Non-Human Living World Choreography Director for Helios Climate Grid.
 * Pure, deterministic state machine driving authentic North Sea offshore HVDC, aviation & maritime hardware:
 *  - Phase 1 ('approach'): Airbus H145 banking along HAPI emerald optical glide-slope beam,
 *    offshore knuckle-boom pedestal crane slewed safe-clear away from helideck, Doppler LiDAR mast scanning,
 *    autonomous DP2 SOV steaming alongside HVDC jacket legs with twin water wake ribbons.
 *  - Phase 2 ('touchdown'): Airbus H145 landing FLUSH on glowing green 'H' helipad within <0.6s,
 *    HAPI optical beacon locking solid emerald, crane holding stowed-clear safety sector,
 *    autonomous DP2 SOV locking station and extending its Motion-Compensated Walk-to-Work gangway onto HVDC deck.
 *  - Phase 3 ('gale_feather'): Force-11 storm gale streaks sweeping across the 20-turbine wind park,
 *    turbines pitch-feathering & decelerating, H145 tied down on pad, crane locked in storm cradle,
 *    HAPI flashing amber deck-closed strobes, anemometer/LiDAR surging, SOV retracting gangway & backing off seaward.
 *  - Phase 4 ('clean_dispatch'): 100% Net-Zero HVDC dispatch with radiant emerald balanced-grid halo,
 *    high-speed cyan-emerald HVDC power pulses, peak yaw-steered turbine rotation, H145 lifting off on wind patrol,
 *    knuckle-boom crane slewing starboard to hoist HVDC telemetry spares above the DP2 SOV deck.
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

/** Exact HVDC Substation local coordinates for the Starboard Walk-to-Work Gangway Reception Frame. */
export const HVDC_W2W_LANDING_X = 4.85;
export const HVDC_W2W_LANDING_Y = 3.68;
export const HVDC_W2W_LANDING_Z = 2.75;

export type HelipadRingColorMode =
  | 'approach_green'
  | 'touchdown_lock'
  | 'gale_amber'
  | 'clean_emerald';

export type OffshoreCraneMode =
  | 'heli_clear'
  | 'stowed_clear'
  | 'storm_cradle'
  | 'cargo_transfer';

export type HapiGuidanceMode =
  | 'glide_active'
  | 'deck_locked'
  | 'deck_closed_amber'
  | 'departure_clear';

export type SovOperationMode =
  | 'approaching'
  | 'w2w_docked'
  | 'storm_standoff'
  | 'dp2_standby';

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

  // Primary Non-Human Actor: Articulated Offshore Knuckle-Boom Pedestal Crane
  craneMode: OffshoreCraneMode;
  craneSlewYawRad: number;
  craneMainBoomPitchRad: number;
  craneKnucklePitchRad: number;
  craneHoistDropM: number;
  craneBeaconAlert: boolean;

  // Automated HAPI Helideck Optical Glide-Slope Beacon & Spinning Doppler LiDAR / Anemometer Mast
  hapiMode: HapiGuidanceMode;
  hapiGlideBeamOpacity: number;
  lidarScanSpinNorm: number;
  anemometerSpinNorm: number;
  windsockDroopRad: number;

  // Secondary Non-Human Actor: Autonomous DP2 Offshore Service Operation Vessel (SOV) + W2W Gangway
  sovMode: SovOperationMode;
  sovPosX: number;
  sovPosZ: number;
  sovHeadingYawRad: number;
  sovHeaveY: number;
  sovPitchRad: number;
  sovRollRad: number;
  sovWakeIntensity: number;
  sovGangwayExtend: number;
  sovGangwayLocked: boolean;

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

  private targetCraneSlewYaw = -0.58;
  private targetCraneMainPitch = 0.72;
  private targetCraneKnucklePitch = -0.82;
  private targetCraneHoistDrop = 0.44;

  private targetHapiBeamOpacity = 0.86;
  private targetLidarSpin = 1.0;
  private targetAnemometerSpin = 1.0;
  private targetWindsockDroop = 0.24;

  private targetSovX = 8.75;
  private targetSovZ = 4.35;
  private targetSovYaw = -2.58;
  private targetSovWake = 0.88;
  private targetSovGangway = 0.12;

  private targetSpinMult = 1.0;
  private targetFeather = 0.0;
  private targetPulseSpeed = 0.46;
  private targetPulseIntensity = 0.78;
  private targetGaleOpacity = 0.0;
  private targetGaleWindFactor = 1.0;
  private targetCleanHalo = 0.18;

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
      heliYawRad: -1.52,
      heliPitchRad: 0.08,
      heliRollRad: 0.15,
      heliMainRotorRpmNorm: 1.0,
      heliTailRotorRpmNorm: 1.0,
      heliRotorBlurOpacity: 0.44,
      heliLandingLightIntensity: 0.85,
      heliAltitudeAbovePad: 3.4,
      heliLandedFlush: false,

      craneMode: 'heli_clear',
      craneSlewYawRad: -1.18,
      craneMainBoomPitchRad: 0.62,
      craneKnucklePitchRad: -0.96,
      craneHoistDropM: 0.46,
      craneBeaconAlert: false,

      hapiMode: 'glide_active',
      hapiGlideBeamOpacity: 0.86,
      lidarScanSpinNorm: 1.0,
      anemometerSpinNorm: 1.0,
      windsockDroopRad: 0.24,

      sovMode: 'approaching',
      sovPosX: 9.6,
      sovPosZ: 5.2,
      sovHeadingYawRad: -2.52,
      sovHeaveY: 0.0,
      sovPitchRad: 0.0,
      sovRollRad: 0.0,
      sovWakeIntensity: 0.92,
      sovGangwayExtend: 0.08,
      sovGangwayLocked: false,

      turbineSpinMultiplier: 1.0,
      turbineBladeFeatherNorm: 0.0,
      hvdcPulseSpeed: 0.46,
      hvdcPulseIntensity: 0.78,
      galeStreakOpacity: 0.0,
      galeWindSpeedFactor: 1.0,
      cleanHaloOpacity: 0.18,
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
   * smoothly and flush on the green 'H' helipad within ~0.42s while SOV extends its W2W gangway.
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
    const hwSpeed = 6.2;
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

      // Snap altitude strictly flush to deck once within 8cm during landing phases
      if (
        (s.phase === 'touchdown' && s.phaseElapsedSec >= 0.18) ||
        s.phase === 'gale_feather'
      ) {
        if (Math.abs(s.heliPosY - HELIPAD_DECK_TOP_Y) < 0.08) {
          s.heliPosY = HELIPAD_DECK_TOP_Y;
        }
      }

      // Offshore Knuckle-Boom Pedestal Crane hydraulic slewing & luffing
      s.craneSlewYawRad = dampAngle(s.craneSlewYawRad, this.targetCraneSlewYaw, hwSpeed, dt);
      s.craneMainBoomPitchRad = expDamp(s.craneMainBoomPitchRad, this.targetCraneMainPitch, hwSpeed, dt);
      s.craneKnucklePitchRad = expDamp(s.craneKnucklePitchRad, this.targetCraneKnucklePitch, hwSpeed, dt);
      s.craneHoistDropM = expDamp(s.craneHoistDropM, this.targetCraneHoistDrop, hwSpeed, dt);

      // Automated HAPI Optical Glide-Slope Beacon & Doppler LiDAR / Anemometer Mast
      s.hapiGlideBeamOpacity = expDamp(s.hapiGlideBeamOpacity, this.targetHapiBeamOpacity, fxSpeed, dt);
      s.lidarScanSpinNorm = expDamp(s.lidarScanSpinNorm, this.targetLidarSpin, hwSpeed, dt);
      s.anemometerSpinNorm = expDamp(s.anemometerSpinNorm, this.targetAnemometerSpin, hwSpeed, dt);
      s.windsockDroopRad = expDamp(s.windsockDroopRad, this.targetWindsockDroop, hwSpeed, dt);

      // Autonomous DP2 Offshore Service Operation Vessel (SOV) & Walk-to-Work Gangway
      s.sovPosX = expDamp(s.sovPosX, this.targetSovX, 4.8, dt);
      s.sovPosZ = expDamp(s.sovPosZ, this.targetSovZ, 4.8, dt);
      s.sovHeadingYawRad = dampAngle(s.sovHeadingYawRad, this.targetSovYaw, 4.5, dt);
      s.sovWakeIntensity = expDamp(s.sovWakeIntensity, this.targetSovWake, 5.5, dt);
      s.sovGangwayExtend = expDamp(s.sovGangwayExtend, this.targetSovGangway, 6.8, dt);

      // Turbines, HVDC Power Pulses, Gale Wind Streaks & Clean Grid Halo
      s.turbineSpinMultiplier = expDamp(s.turbineSpinMultiplier, this.targetSpinMult, 5.8, dt);
      s.turbineBladeFeatherNorm = expDamp(s.turbineBladeFeatherNorm, this.targetFeather, 6.4, dt);
      s.hvdcPulseSpeed = expDamp(s.hvdcPulseSpeed, this.targetPulseSpeed, fxSpeed, dt);
      s.hvdcPulseIntensity = expDamp(s.hvdcPulseIntensity, this.targetPulseIntensity, fxSpeed, dt);
      s.galeStreakOpacity = expDamp(s.galeStreakOpacity, this.targetGaleOpacity, fxSpeed, dt);
      s.galeWindSpeedFactor = expDamp(s.galeWindSpeedFactor, this.targetGaleWindFactor, fxSpeed, dt);
      s.cleanHaloOpacity = expDamp(s.cleanHaloOpacity, this.targetCleanHalo, fxSpeed, dt);
    }

    // Authentic North Sea maritime heave/pitch/roll on SOV (amplified smoothly in Force-11 storm, zeroed in reducedMotion)
    if (s.reducedMotion) {
      s.sovHeaveY = 0;
      s.sovPitchRad = 0;
      s.sovRollRad = 0;
    } else {
      const seaAmp = s.phase === 'gale_feather' ? 2.6 : 1.0;
      s.sovHeaveY = Math.sin(s.simTimeSec * 1.85) * 0.085 * seaAmp;
      s.sovPitchRad = Math.sin(s.simTimeSec * 1.45 + 0.6) * 0.024 * seaAmp;
      s.sovRollRad = Math.cos(s.simTimeSec * 1.65) * 0.032 * seaAmp;
    }

    s.heliAltitudeAbovePad = Math.max(0, s.heliPosY - HELIPAD_DECK_TOP_Y);
    s.heliLandedFlush =
      s.heliAltitudeAbovePad <= 0.025 &&
      Math.hypot(s.heliPosX - HELIPAD_CENTER_X, s.heliPosZ - HELIPAD_CENTER_Z) <= 0.25;
    s.sovGangwayLocked = s.sovGangwayExtend >= 0.88 && s.sovPosX <= 9.1;

    return phaseChanged;
  }

  private computeTargetsForCurrentState(): void {
    const s = this.snapshot;
    const t = s.reducedMotion ? 0 : s.simTimeSec;
    const pe = s.reducedMotion ? this.phaseDurationSec : s.phaseElapsedSec;

    if (s.phase === 'approach') {
      // Phase 1: Airbus H145 banking along HAPI emerald optical glide-slope toward green 'H' helipad
      const approachU = smoothstep01(pe / 6.8);
      const orbitSway = Math.sin(t * 0.65) * 0.22;
      const radius = lerp(4.6, 2.0, approachU);
      const ang = -0.42 + orbitSway + approachU * 0.32;
      const alt = lerp(3.45, 1.75, approachU) + Math.sin(t * 2.1) * 0.12;

      this.targetHeliX = HELIPAD_CENTER_X + Math.cos(ang) * radius;
      this.targetHeliZ = HELIPAD_CENTER_Z + Math.sin(ang) * radius * 0.62 - 0.5 * (1 - approachU);
      this.targetHeliY = HELIPAD_DECK_TOP_Y + alt;
      this.targetHeliYaw = -1.52 + orbitSway * 0.35;
      this.targetHeliPitch = 0.08 - approachU * 0.03;
      this.targetHeliRoll = 0.15 * (1 - approachU * 0.4) + Math.cos(t * 0.65) * 0.04;
      this.targetMainRpm = 1.0;
      this.targetTailRpm = 1.0;
      this.targetRotorBlur = 0.44;
      this.targetLandingLight = 0.85;

      // Pedestal Crane: slewed cleanly forward-port (-X/+Z) clear of BOTH helipad AND SCADA/LiDAR mast!
      this.targetCraneSlewYaw = -0.56 + Math.sin(t * 0.55) * 0.05;
      this.targetCraneMainPitch = 0.72 + Math.sin(t * 0.7) * 0.03;
      this.targetCraneKnucklePitch = -0.82;
      this.targetCraneHoistDrop = 0.44;
      s.craneMode = 'heli_clear';
      s.craneBeaconAlert = false;

      // Automated HAPI optical glide-slope beam active emerald; Doppler LiDAR scanning wind corridor
      this.targetHapiBeamOpacity = 0.88;
      this.targetLidarSpin = 1.0;
      this.targetAnemometerSpin = 1.0;
      this.targetWindsockDroop = 0.24 + Math.sin(t * 3.2) * 0.04;
      s.hapiMode = 'glide_active';

      // Autonomous DP2 SOV steaming cleanly alongside starboard HVDC jacket legs & slewing W2W gangway ready!
      const sovApproachU = smoothstep01(pe / 2.6);
      this.targetSovX = lerp(9.75, 8.2, sovApproachU);
      this.targetSovZ = lerp(5.25, 3.9, sovApproachU);
      this.targetSovYaw = lerp(-2.52, -2.66, sovApproachU);
      this.targetSovWake = lerp(0.98, 0.76, sovApproachU);
      this.targetSovGangway = lerp(0.14, 0.54, sovApproachU);
      s.sovMode = 'approaching';

      this.targetSpinMult = 1.0;
      this.targetFeather = 0.0;
      this.targetPulseSpeed = 0.46;
      this.targetPulseIntensity = 0.78;
      this.targetGaleOpacity = 0.0;
      this.targetGaleWindFactor = 1.0;
      this.targetCleanHalo = 0.18;
      s.helipadRingColorMode = 'approach_green';
    } else if (s.phase === 'touchdown') {
      // Phase 2: Rapid vertical flare landing FLUSH onto glowing green 'H' helipad + SOV W2W gangway lock!
      const tLand = clamp01(pe / 0.18);
      const easeOut = 1 - Math.pow(1 - tLand, 3);
      const alt = (1 - easeOut) * 0.65;

      this.targetHeliX = lerp(HELIPAD_CENTER_X + 0.35, HELIPAD_CENTER_X, easeOut);
      this.targetHeliZ = lerp(HELIPAD_CENTER_Z - 0.18, HELIPAD_CENTER_Z, easeOut);
      this.targetHeliY = HELIPAD_DECK_TOP_Y + alt;
      this.targetHeliYaw = -1.42;
      this.targetHeliPitch = lerp(-0.04, 0.0, easeOut);
      this.targetHeliRoll = lerp(0.03, 0.0, easeOut);
      this.targetMainRpm = lerp(0.75, 0.32, smoothstep01(pe / 0.55));
      this.targetTailRpm = lerp(0.75, 0.32, smoothstep01(pe / 0.55));
      this.targetRotorBlur = lerp(0.32, 0.14, smoothstep01(pe / 0.55));
      this.targetLandingLight = lerp(0.7, 0.12, easeOut);

      // Pedestal Crane: stowed cleanly forward-port clear of BOTH helideck AND SCADA/LiDAR mast during H145 idle
      this.targetCraneSlewYaw = -0.74;
      this.targetCraneMainPitch = 0.44;
      this.targetCraneKnucklePitch = -1.32;
      this.targetCraneHoistDrop = 0.30;
      s.craneMode = 'stowed_clear';
      s.craneBeaconAlert = false;

      // HAPI dims approach beam to eliminate pilot glare & locks solid emerald deck-occupied indicator
      this.targetHapiBeamOpacity = 0.24;
      this.targetLidarSpin = 0.95;
      this.targetAnemometerSpin = 0.96;
      this.targetWindsockDroop = 0.26 + Math.sin(t * 2.8) * 0.035;
      s.hapiMode = 'deck_locked';

      // Autonomous DP2 SOV locked on station right beside starboard jacket + Walk-to-Work Gangway BRIDGED!
      this.targetSovX = 8.15;
      this.targetSovZ = 3.85;
      this.targetSovYaw = -2.68;
      this.targetSovWake = 0.44;
      this.targetSovGangway = 1.0;
      s.sovMode = 'w2w_docked';

      this.targetSpinMult = 1.04;
      this.targetFeather = 0.0;
      this.targetPulseSpeed = 0.56;
      this.targetPulseIntensity = 0.86;
      this.targetGaleOpacity = 0.0;
      this.targetGaleWindFactor = 1.0;
      this.targetCleanHalo = 0.32;
      s.helipadRingColorMode = 'touchdown_lock';
    } else if (s.phase === 'gale_feather') {
      // Phase 3: Force-11 Storm Protection — turbines feathered, crane storm-cradled, SOV backed seaward!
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

      // Pedestal Crane: boom lowered tightly into storm cradle, rapid amber warning strobe active
      this.targetCraneSlewYaw = -1.56;
      this.targetCraneMainPitch = 0.18;
      this.targetCraneKnucklePitch = -1.72;
      this.targetCraneHoistDrop = 0.22;
      s.craneMode = 'storm_cradle';
      s.craneBeaconAlert = true;

      // HAPI flashes amber Deck-Closed warning; anemometer & Doppler LiDAR surge in Force-11 storm shear
      this.targetHapiBeamOpacity = 0.0;
      this.targetLidarSpin = 2.05;
      this.targetAnemometerSpin = 2.65;
      this.targetWindsockDroop = 0.05 + Math.sin(t * 11.5) * 0.025;
      s.hapiMode = 'deck_closed_amber';

      // Autonomous DP2 SOV auto-retracts W2W gangway & backs off seaward to safe Storm Stand-Off station!
      this.targetSovX = 11.8;
      this.targetSovZ = 5.95;
      this.targetSovYaw = -2.36;
      this.targetSovWake = 1.0;
      this.targetSovGangway = 0.0;
      s.sovMode = 'storm_standoff';

      this.targetSpinMult = 0.12;
      this.targetFeather = 1.0;
      this.targetPulseSpeed = 0.16;
      this.targetPulseIntensity = 0.32;
      this.targetGaleOpacity = 0.84;
      this.targetGaleWindFactor = 2.45;
      this.targetCleanHalo = 0.08;
      s.helipadRingColorMode = 'gale_amber';
    } else {
      // Phase 4: 'clean_dispatch' — 100% Net-Zero Clean HVDC Dispatch, active crane cargo hoist & H145 patrol!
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

      // Pedestal Crane: helideck clear -> actively slews starboard (+X/+Z) toward SOV cargo deck to hoist HVDC spares!
      this.targetCraneSlewYaw = 0.68 + Math.sin(t * 0.85) * 0.14;
      this.targetCraneMainPitch = 0.78 + Math.sin(t * 0.75) * 0.05;
      this.targetCraneKnucklePitch = -0.58 + Math.cos(t * 0.85) * 0.08;
      this.targetCraneHoistDrop = 1.48 + Math.sin(t * 1.25) * 0.24;
      s.craneMode = 'cargo_transfer';
      s.craneBeaconAlert = false;

      // HAPI radiant emerald departure-clear; Doppler LiDAR high-rate clean dispatch telemetry
      this.targetHapiBeamOpacity = 0.44;
      this.targetLidarSpin = 1.32;
      this.targetAnemometerSpin = 1.24;
      this.targetWindsockDroop = 0.18 + Math.sin(t * 4.0) * 0.035;
      s.hapiMode = 'departure_clear';

      // Autonomous DP2 SOV holds operational station alongside starboard jacket with W2W gangway extended!
      this.targetSovX = 8.2;
      this.targetSovZ = 3.92;
      this.targetSovYaw = -2.66;
      this.targetSovWake = 0.56;
      this.targetSovGangway = 0.96;
      s.sovMode = 'dp2_standby';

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

    s.craneSlewYawRad = this.targetCraneSlewYaw;
    s.craneMainBoomPitchRad = this.targetCraneMainPitch;
    s.craneKnucklePitchRad = this.targetCraneKnucklePitch;
    s.craneHoistDropM = this.targetCraneHoistDrop;

    s.hapiGlideBeamOpacity = this.targetHapiBeamOpacity;
    s.lidarScanSpinNorm = this.targetLidarSpin;
    s.anemometerSpinNorm = this.targetAnemometerSpin;
    s.windsockDroopRad = this.targetWindsockDroop;

    s.sovPosX = this.targetSovX;
    s.sovPosZ = this.targetSovZ;
    s.sovHeadingYawRad = this.targetSovYaw;
    s.sovWakeIntensity = this.targetSovWake;
    s.sovGangwayExtend = this.targetSovGangway;
    s.sovGangwayLocked = s.sovGangwayExtend >= 0.88 && s.sovPosX <= 9.1;

    s.turbineSpinMultiplier = this.targetSpinMult;
    s.turbineBladeFeatherNorm = this.targetFeather;
    s.hvdcPulseSpeed = this.targetPulseSpeed;
    s.hvdcPulseIntensity = this.targetPulseIntensity;
    s.galeStreakOpacity = this.targetGaleOpacity;
    s.galeWindSpeedFactor = this.targetGaleWindFactor;
    s.cleanHaloOpacity = this.targetCleanHalo;
  }
}
