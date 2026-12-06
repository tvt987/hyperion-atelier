export type NeuroActivityPhaseId =
  | 'spike_listen'
  | 'kalman_decode'
  | 'bionic_grasp'
  | 'closed_loop';

export interface NeuroPhaseKinematicsTarget {
  readonly fingerCurls: readonly [number, number, number, number, number];
  readonly thumbOpposition: number;
  readonly wristPitchRad: number;
  readonly wristYawRad: number;
  readonly sphereLiftOffset: number;
  readonly sphereGlowIntensity: number;
  readonly tactileContactLevel: number;
  readonly spikeFlowSpeed: number;
  readonly spikeBurstDensity: number;
  readonly kalmanRingSpinSpeed: number;
  readonly kalmanFocusGain: number;
  readonly emgArtifactLevel: number;
  readonly closedLoopLockLevel: number;
  readonly somatosensoryReturnLevel: number;
  readonly decoderLatencyMs: number;
  readonly decodedFiringHz: number;
  readonly scientistHeadYaw: number;
  readonly scientistHeadPitch: number;
  readonly scientistLeftArmActivity: number;
  readonly scientistRightArmLift: number;
}

export interface NeuroActivityPhaseConfig {
  readonly id: NeuroActivityPhaseId;
  readonly order: number;
  readonly code: string;
  readonly accentHex: string;
  readonly durationSec: number;
  readonly target: NeuroPhaseKinematicsTarget;
}

export const MAX_NEURO_DT_SEC = 0.05;

export const NEURO_ACTIVITY_PHASES: readonly NeuroActivityPhaseConfig[] = [
  {
    id: 'spike_listen',
    order: 1,
    code: '01',
    accentHex: '#0284c7',
    durationSec: 7.0,
    target: {
      fingerCurls: [0.16, 0.14, 0.16, 0.2, 0.22],
      thumbOpposition: 0.18,
      wristPitchRad: -0.04,
      wristYawRad: -0.06,
      sphereLiftOffset: 0.0,
      sphereGlowIntensity: 0.36,
      tactileContactLevel: 0.08,
      spikeFlowSpeed: 0.85,
      spikeBurstDensity: 0.56,
      kalmanRingSpinSpeed: 0.65,
      kalmanFocusGain: 0.34,
      emgArtifactLevel: 0.78,
      closedLoopLockLevel: 0.12,
      somatosensoryReturnLevel: 0.05,
      decoderLatencyMs: 26.5,
      decodedFiringHz: 42.0,
      scientistHeadYaw: -0.22,
      scientistHeadPitch: -0.07,
      scientistLeftArmActivity: 0.85,
      scientistRightArmLift: 0.22,
    },
  },
  {
    id: 'kalman_decode',
    order: 2,
    code: '02',
    accentHex: '#6d28d9',
    durationSec: 7.0,
    target: {
      fingerCurls: [0.42, 0.48, 0.44, 0.4, 0.38],
      thumbOpposition: 0.52,
      wristPitchRad: 0.08,
      wristYawRad: 0.1,
      sphereLiftOffset: 0.045,
      sphereGlowIntensity: 0.62,
      tactileContactLevel: 0.32,
      spikeFlowSpeed: 1.55,
      spikeBurstDensity: 0.82,
      kalmanRingSpinSpeed: 1.95,
      kalmanFocusGain: 0.88,
      emgArtifactLevel: 0.46,
      closedLoopLockLevel: 0.42,
      somatosensoryReturnLevel: 0.18,
      decoderLatencyMs: 17.8,
      decodedFiringHz: 68.0,
      scientistHeadYaw: 0.08,
      scientistHeadPitch: 0.02,
      scientistLeftArmActivity: 0.68,
      scientistRightArmLift: 0.58,
    },
  },
  {
    id: 'bionic_grasp',
    order: 3,
    code: '03',
    accentHex: '#0f766e',
    durationSec: 7.0,
    target: {
      fingerCurls: [0.84, 0.9, 0.92, 0.88, 0.85],
      thumbOpposition: 0.92,
      wristPitchRad: 0.16,
      wristYawRad: -0.08,
      sphereLiftOffset: 0.135,
      sphereGlowIntensity: 0.98,
      tactileContactLevel: 0.94,
      spikeFlowSpeed: 2.15,
      spikeBurstDensity: 1.0,
      kalmanRingSpinSpeed: 2.35,
      kalmanFocusGain: 0.96,
      emgArtifactLevel: 0.14,
      closedLoopLockLevel: 0.72,
      somatosensoryReturnLevel: 0.45,
      decoderLatencyMs: 13.6,
      decodedFiringHz: 94.0,
      scientistHeadYaw: 0.32,
      scientistHeadPitch: 0.04,
      scientistLeftArmActivity: 0.44,
      scientistRightArmLift: 0.92,
    },
  },
  {
    id: 'closed_loop',
    order: 4,
    code: '04',
    accentHex: '#059669',
    durationSec: 7.0,
    target: {
      fingerCurls: [0.74, 0.78, 0.76, 0.72, 0.7],
      thumbOpposition: 0.86,
      wristPitchRad: 0.11,
      wristYawRad: 0.05,
      sphereLiftOffset: 0.105,
      sphereGlowIntensity: 0.9,
      tactileContactLevel: 1.0,
      spikeFlowSpeed: 1.85,
      spikeBurstDensity: 0.92,
      kalmanRingSpinSpeed: 1.45,
      kalmanFocusGain: 1.0,
      emgArtifactLevel: 0.04,
      closedLoopLockLevel: 1.0,
      somatosensoryReturnLevel: 1.0,
      decoderLatencyMs: 11.8,
      decodedFiringHz: 82.0,
      scientistHeadYaw: 0.18,
      scientistHeadPitch: 0.01,
      scientistLeftArmActivity: 0.56,
      scientistRightArmLift: 0.74,
    },
  },
] as const;

export const NEURO_PHASE_ORDER: readonly NeuroActivityPhaseId[] = NEURO_ACTIVITY_PHASES.map(
  (p) => p.id,
);

const PHASE_BY_ID: Readonly<Record<NeuroActivityPhaseId, NeuroActivityPhaseConfig>> = {
  spike_listen: NEURO_ACTIVITY_PHASES[0],
  kalman_decode: NEURO_ACTIVITY_PHASES[1],
  bionic_grasp: NEURO_ACTIVITY_PHASES[2],
  closed_loop: NEURO_ACTIVITY_PHASES[3],
};

export interface NeuroLivingKinematics {
  readonly fingerCurls: readonly [number, number, number, number, number];
  readonly thumbOpposition: number;
  readonly wristPitchRad: number;
  readonly wristYawRad: number;
  readonly sphereLiftOffset: number;
  readonly sphereGlowIntensity: number;
  readonly tactileContactLevel: number;
  readonly spikeFlowSpeed: number;
  readonly spikeBurstDensity: number;
  readonly kalmanRingSpinSpeed: number;
  readonly kalmanFocusGain: number;
  readonly emgArtifactLevel: number;
  readonly closedLoopLockLevel: number;
  readonly somatosensoryReturnLevel: number;
  readonly decoderLatencyMs: number;
  readonly decodedFiringHz: number;
  readonly scientistHeadYaw: number;
  readonly scientistHeadPitch: number;
  readonly scientistLeftArmActivity: number;
  readonly scientistRightArmLift: number;
  readonly blinkCloseAmount: number;
  readonly breathCycle: number;
}

export interface NeuroDirectorSnapshot {
  readonly phaseId: NeuroActivityPhaseId;
  readonly phaseOrder: number;
  readonly autoCycle: boolean;
  readonly phaseElapsedSec: number;
  readonly totalElapsedSec: number;
  readonly phaseProgress: number;
  readonly kinematics: NeuroLivingKinematics;
}

export interface NeuroDirectorStepOptions {
  readonly isPlaying?: boolean;
  readonly externalArtifactCount?: number;
}

export function clampNeuroDt(rawDtSec: number, maxDtSec = MAX_NEURO_DT_SEC): number {
  if (!Number.isFinite(rawDtSec) || rawDtSec <= 0) return 0;
  return rawDtSec > maxDtSec ? maxDtSec : rawDtSec;
}

export function getNeuroPhaseConfig(phaseId: NeuroActivityPhaseId): NeuroActivityPhaseConfig {
  return PHASE_BY_ID[phaseId];
}

export function getNextNeuroPhaseId(phaseId: NeuroActivityPhaseId): NeuroActivityPhaseId {
  const idx = NEURO_PHASE_ORDER.indexOf(phaseId);
  const nextIdx = idx < 0 ? 0 : (idx + 1) % NEURO_PHASE_ORDER.length;
  return NEURO_PHASE_ORDER[nextIdx];
}

/**
 * Natural periodic human eye-blink envelope in [0, 1].
 * Keeps eyelids fully open ~95% of the cycle with a quick realistic blink every 3.6 seconds.
 */
export function evaluateBlinkFactor(totalElapsedSec: number): number {
  if (!Number.isFinite(totalElapsedSec) || totalElapsedSec < 0) return 0;
  const period = 3.6;
  const phase = totalElapsedSec % period;
  const blinkStart = 2.85;
  const blinkCloseDur = 0.065;
  const blinkOpenDur = 0.115;

  if (phase < blinkStart || phase > blinkStart + blinkCloseDur + blinkOpenDur) {
    return 0;
  }
  const localT = phase - blinkStart;
  if (localT <= blinkCloseDur) {
    return localT / blinkCloseDur;
  }
  return Math.max(0, 1 - (localT - blinkCloseDur) / blinkOpenDur);
}

function damp(current: number, target: number, speed: number, dt: number): number {
  if (dt <= 0) return current;
  const alpha = 1 - Math.exp(-speed * dt);
  return current + (target - current) * alpha;
}

export class NeuroActivityDirector {
  private phaseId: NeuroActivityPhaseId;
  private autoCycle: boolean;
  private phaseElapsedSec = 0;
  private totalElapsedSec = 0;

  // Mutable internal smoothed kinematic state (zero per-frame heap churn when reading)
  private curls: [number, number, number, number, number];
  private thumbOpposition: number;
  private wristPitchRad: number;
  private wristYawRad: number;
  private sphereLiftOffset: number;
  private sphereGlowIntensity: number;
  private tactileContactLevel: number;
  private spikeFlowSpeed: number;
  private spikeBurstDensity: number;
  private kalmanRingSpinSpeed: number;
  private kalmanFocusGain: number;
  private emgArtifactLevel: number;
  private closedLoopLockLevel: number;
  private somatosensoryReturnLevel: number;
  private decoderLatencyMs: number;
  private decodedFiringHz: number;
  private scientistHeadYaw: number;
  private scientistHeadPitch: number;
  private scientistLeftArmActivity: number;
  private scientistRightArmLift: number;

  public constructor(
    initialPhase: NeuroActivityPhaseId = 'spike_listen',
    autoCycle = true,
  ) {
    this.phaseId = initialPhase;
    this.autoCycle = autoCycle;
    const t = PHASE_BY_ID[initialPhase].target;
    this.curls = [
      t.fingerCurls[0],
      t.fingerCurls[1],
      t.fingerCurls[2],
      t.fingerCurls[3],
      t.fingerCurls[4],
    ];
    this.thumbOpposition = t.thumbOpposition;
    this.wristPitchRad = t.wristPitchRad;
    this.wristYawRad = t.wristYawRad;
    this.sphereLiftOffset = t.sphereLiftOffset;
    this.sphereGlowIntensity = t.sphereGlowIntensity;
    this.tactileContactLevel = t.tactileContactLevel;
    this.spikeFlowSpeed = t.spikeFlowSpeed;
    this.spikeBurstDensity = t.spikeBurstDensity;
    this.kalmanRingSpinSpeed = t.kalmanRingSpinSpeed;
    this.kalmanFocusGain = t.kalmanFocusGain;
    this.emgArtifactLevel = t.emgArtifactLevel;
    this.closedLoopLockLevel = t.closedLoopLockLevel;
    this.somatosensoryReturnLevel = t.somatosensoryReturnLevel;
    this.decoderLatencyMs = t.decoderLatencyMs;
    this.decodedFiringHz = t.decodedFiringHz;
    this.scientistHeadYaw = t.scientistHeadYaw;
    this.scientistHeadPitch = t.scientistHeadPitch;
    this.scientistLeftArmActivity = t.scientistLeftArmActivity;
    this.scientistRightArmLift = t.scientistRightArmLift;
  }

  public getPhaseId(): NeuroActivityPhaseId {
    return this.phaseId;
  }

  public isAutoCycle(): boolean {
    return this.autoCycle;
  }

  public setPhase(phaseId: NeuroActivityPhaseId, disableAutoCycle = true): void {
    this.phaseId = phaseId;
    this.phaseElapsedSec = 0;
    if (disableAutoCycle) {
      this.autoCycle = false;
    }
  }

  public setAutoCycle(enabled: boolean): void {
    this.autoCycle = enabled;
  }

  public toggleAutoCycle(): boolean {
    this.autoCycle = !this.autoCycle;
    return this.autoCycle;
  }

  public advancePhase(): NeuroActivityPhaseId {
    this.phaseId = getNextNeuroPhaseId(this.phaseId);
    this.phaseElapsedSec = 0;
    return this.phaseId;
  }

  public reset(phaseId: NeuroActivityPhaseId = 'spike_listen', autoCycle = true): void {
    this.phaseId = phaseId;
    this.autoCycle = autoCycle;
    this.phaseElapsedSec = 0;
    this.totalElapsedSec = 0;
    const t = PHASE_BY_ID[phaseId].target;
    for (let i = 0; i < 5; i += 1) {
      this.curls[i] = t.fingerCurls[i];
    }
    this.thumbOpposition = t.thumbOpposition;
    this.wristPitchRad = t.wristPitchRad;
    this.wristYawRad = t.wristYawRad;
    this.sphereLiftOffset = t.sphereLiftOffset;
    this.sphereGlowIntensity = t.sphereGlowIntensity;
    this.tactileContactLevel = t.tactileContactLevel;
    this.spikeFlowSpeed = t.spikeFlowSpeed;
    this.spikeBurstDensity = t.spikeBurstDensity;
    this.kalmanRingSpinSpeed = t.kalmanRingSpinSpeed;
    this.kalmanFocusGain = t.kalmanFocusGain;
    this.emgArtifactLevel = t.emgArtifactLevel;
    this.closedLoopLockLevel = t.closedLoopLockLevel;
    this.somatosensoryReturnLevel = t.somatosensoryReturnLevel;
    this.decoderLatencyMs = t.decoderLatencyMs;
    this.decodedFiringHz = t.decodedFiringHz;
    this.scientistHeadYaw = t.scientistHeadYaw;
    this.scientistHeadPitch = t.scientistHeadPitch;
    this.scientistLeftArmActivity = t.scientistLeftArmActivity;
    this.scientistRightArmLift = t.scientistRightArmLift;
  }

  public step(rawDtSec: number, options: NeuroDirectorStepOptions = {}): NeuroDirectorSnapshot {
    const isPlaying = options.isPlaying ?? true;
    const externalArtifactCount = Math.max(0, options.externalArtifactCount ?? 0);
    const dt = clampNeuroDt(rawDtSec);

    if (isPlaying && dt > 0) {
      this.totalElapsedSec += dt;
      this.phaseElapsedSec += dt;
      const cfg = PHASE_BY_ID[this.phaseId];
      if (this.autoCycle && this.phaseElapsedSec >= cfg.durationSec) {
        this.phaseId = getNextNeuroPhaseId(this.phaseId);
        this.phaseElapsedSec = 0;
      }
    }

    // Even when paused, allow manual phase selections to interpolate cleanly when dt > 0
    const kinDt = dt > 0 ? dt : 0;
    const target = PHASE_BY_ID[this.phaseId].target;
    const fastRate = 8.2;
    const medRate = 6.4;

    // Gentle living micro-oscillation layered on top of damped phase targets
    const tSec = this.totalElapsedSec;
    const graspPulse =
      this.phaseId === 'closed_loop'
        ? 0.055 * Math.sin(tSec * 2.6)
        : this.phaseId === 'bionic_grasp'
          ? 0.025 * Math.sin(tSec * 3.4)
          : 0.03 * Math.sin(tSec * 2.1);

    for (let i = 0; i < 5; i += 1) {
      const micro = graspPulse * (i === 0 ? 0.7 : 1.0) + 0.015 * Math.sin(tSec * 2.8 + i * 0.65);
      const goal = Math.max(0.05, Math.min(0.98, target.fingerCurls[i] + micro));
      this.curls[i] = damp(this.curls[i], goal, fastRate, kinDt);
    }

    const artifactBoost = Math.min(0.45, externalArtifactCount * 0.22);
    const effectiveArtifactGoal = Math.min(1.0, target.emgArtifactLevel + artifactBoost);

    this.thumbOpposition = damp(this.thumbOpposition, target.thumbOpposition, fastRate, kinDt);
    this.wristPitchRad = damp(
      this.wristPitchRad,
      target.wristPitchRad + 0.03 * Math.sin(tSec * 1.4),
      medRate,
      kinDt,
    );
    this.wristYawRad = damp(
      this.wristYawRad,
      target.wristYawRad + 0.035 * Math.cos(tSec * 1.1),
      medRate,
      kinDt,
    );
    this.sphereLiftOffset = damp(this.sphereLiftOffset, target.sphereLiftOffset, fastRate, kinDt);
    this.sphereGlowIntensity = damp(
      this.sphereGlowIntensity,
      target.sphereGlowIntensity,
      fastRate,
      kinDt,
    );
    this.tactileContactLevel = damp(
      this.tactileContactLevel,
      target.tactileContactLevel,
      fastRate,
      kinDt,
    );
    this.spikeFlowSpeed = damp(this.spikeFlowSpeed, target.spikeFlowSpeed, medRate, kinDt);
    this.spikeBurstDensity = damp(this.spikeBurstDensity, target.spikeBurstDensity, medRate, kinDt);
    this.kalmanRingSpinSpeed = damp(
      this.kalmanRingSpinSpeed,
      target.kalmanRingSpinSpeed,
      medRate,
      kinDt,
    );
    this.kalmanFocusGain = damp(this.kalmanFocusGain, target.kalmanFocusGain, medRate, kinDt);
    this.emgArtifactLevel = damp(this.emgArtifactLevel, effectiveArtifactGoal, fastRate, kinDt);
    this.closedLoopLockLevel = damp(
      this.closedLoopLockLevel,
      target.closedLoopLockLevel,
      fastRate,
      kinDt,
    );
    this.somatosensoryReturnLevel = damp(
      this.somatosensoryReturnLevel,
      target.somatosensoryReturnLevel,
      fastRate,
      kinDt,
    );
    this.decoderLatencyMs = damp(this.decoderLatencyMs, target.decoderLatencyMs, medRate, kinDt);
    this.decodedFiringHz = damp(this.decodedFiringHz, target.decodedFiringHz, medRate, kinDt);
    this.scientistHeadYaw = damp(
      this.scientistHeadYaw,
      target.scientistHeadYaw + 0.04 * Math.sin(tSec * 0.85),
      medRate,
      kinDt,
    );
    this.scientistHeadPitch = damp(
      this.scientistHeadPitch,
      target.scientistHeadPitch + 0.02 * Math.sin(tSec * 1.15),
      medRate,
      kinDt,
    );
    this.scientistLeftArmActivity = damp(
      this.scientistLeftArmActivity,
      target.scientistLeftArmActivity,
      medRate,
      kinDt,
    );
    this.scientistRightArmLift = damp(
      this.scientistRightArmLift,
      target.scientistRightArmLift,
      medRate,
      kinDt,
    );

    return this.getSnapshot();
  }

  public getSnapshot(): NeuroDirectorSnapshot {
    const cfg = PHASE_BY_ID[this.phaseId];
    return {
      phaseId: this.phaseId,
      phaseOrder: cfg.order,
      autoCycle: this.autoCycle,
      phaseElapsedSec: this.phaseElapsedSec,
      totalElapsedSec: this.totalElapsedSec,
      phaseProgress: Math.min(1, Math.max(0, this.phaseElapsedSec / cfg.durationSec)),
      kinematics: {
        fingerCurls: [
          this.curls[0],
          this.curls[1],
          this.curls[2],
          this.curls[3],
          this.curls[4],
        ],
        thumbOpposition: this.thumbOpposition,
        wristPitchRad: this.wristPitchRad,
        wristYawRad: this.wristYawRad,
        sphereLiftOffset: this.sphereLiftOffset,
        sphereGlowIntensity: this.sphereGlowIntensity,
        tactileContactLevel: this.tactileContactLevel,
        spikeFlowSpeed: this.spikeFlowSpeed,
        spikeBurstDensity: this.spikeBurstDensity,
        kalmanRingSpinSpeed: this.kalmanRingSpinSpeed,
        kalmanFocusGain: this.kalmanFocusGain,
        emgArtifactLevel: this.emgArtifactLevel,
        closedLoopLockLevel: this.closedLoopLockLevel,
        somatosensoryReturnLevel: this.somatosensoryReturnLevel,
        decoderLatencyMs: this.decoderLatencyMs,
        decodedFiringHz: this.decodedFiringHz,
        scientistHeadYaw: this.scientistHeadYaw,
        scientistHeadPitch: this.scientistHeadPitch,
        scientistLeftArmActivity: this.scientistLeftArmActivity,
        scientistRightArmLift: this.scientistRightArmLift,
        blinkCloseAmount: evaluateBlinkFactor(this.totalElapsedSec),
        breathCycle: 0.5 + 0.5 * Math.sin(this.totalElapsedSec * 1.65),
      },
    };
  }
}
