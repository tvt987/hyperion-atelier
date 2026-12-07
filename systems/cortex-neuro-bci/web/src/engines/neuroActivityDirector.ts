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
  readonly hapticRingExpansion: number;
  readonly spikeFlowSpeed: number;
  readonly spikeBurstDensity: number;
  readonly kalmanRingSpinSpeed: number;
  readonly kalmanFocusGain: number;
  readonly emgArtifactLevel: number;
  readonly closedLoopLockLevel: number;
  readonly somatosensoryReturnLevel: number;
  readonly decoderLatencyMs: number;
  readonly decodedFiringHz: number;
  readonly robotInsertionDepth: number;
  readonly robotSweepAzimuth: number;
  readonly robotOpticalRingPulse: number;
  readonly robotPiezoFeedHz: number;
  readonly consoleTelemetryLoad: number;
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
      fingerCurls: [0.14, 0.12, 0.14, 0.18, 0.2],
      thumbOpposition: 0.16,
      wristPitchRad: -0.04,
      wristYawRad: -0.06,
      sphereLiftOffset: 0.0,
      sphereGlowIntensity: 0.4,
      tactileContactLevel: 0.08,
      hapticRingExpansion: 0.14,
      spikeFlowSpeed: 0.9,
      spikeBurstDensity: 0.58,
      kalmanRingSpinSpeed: 0.7,
      kalmanFocusGain: 0.36,
      emgArtifactLevel: 0.78,
      closedLoopLockLevel: 0.12,
      somatosensoryReturnLevel: 0.05,
      decoderLatencyMs: 26.5,
      decodedFiringHz: 42.0,
      robotInsertionDepth: 0.94,
      robotSweepAzimuth: -0.35,
      robotOpticalRingPulse: 0.96,
      robotPiezoFeedHz: 18.0,
      consoleTelemetryLoad: 0.9,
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
      thumbOpposition: 0.54,
      wristPitchRad: 0.08,
      wristYawRad: 0.1,
      sphereLiftOffset: 0.045,
      sphereGlowIntensity: 0.66,
      tactileContactLevel: 0.34,
      hapticRingExpansion: 0.4,
      spikeFlowSpeed: 1.55,
      spikeBurstDensity: 0.82,
      kalmanRingSpinSpeed: 1.95,
      kalmanFocusGain: 0.88,
      emgArtifactLevel: 0.44,
      closedLoopLockLevel: 0.42,
      somatosensoryReturnLevel: 0.18,
      decoderLatencyMs: 17.8,
      decodedFiringHz: 68.0,
      robotInsertionDepth: 0.76,
      robotSweepAzimuth: 0.28,
      robotOpticalRingPulse: 0.88,
      robotPiezoFeedHz: 12.0,
      consoleTelemetryLoad: 0.78,
    },
  },
  {
    id: 'bionic_grasp',
    order: 3,
    code: '03',
    accentHex: '#0f766e',
    durationSec: 7.0,
    target: {
      fingerCurls: [0.85, 0.91, 0.93, 0.89, 0.86],
      thumbOpposition: 0.94,
      wristPitchRad: 0.16,
      wristYawRad: -0.08,
      sphereLiftOffset: 0.14,
      sphereGlowIntensity: 0.98,
      tactileContactLevel: 0.95,
      hapticRingExpansion: 0.92,
      spikeFlowSpeed: 2.15,
      spikeBurstDensity: 1.0,
      kalmanRingSpinSpeed: 2.35,
      kalmanFocusGain: 0.96,
      emgArtifactLevel: 0.14,
      closedLoopLockLevel: 0.74,
      somatosensoryReturnLevel: 0.48,
      decoderLatencyMs: 13.6,
      decodedFiringHz: 94.0,
      robotInsertionDepth: 0.28,
      robotSweepAzimuth: 0.52,
      robotOpticalRingPulse: 0.48,
      robotPiezoFeedHz: 3.5,
      consoleTelemetryLoad: 0.62,
    },
  },
  {
    id: 'closed_loop',
    order: 4,
    code: '04',
    accentHex: '#059669',
    durationSec: 7.0,
    target: {
      fingerCurls: [0.75, 0.79, 0.77, 0.73, 0.71],
      thumbOpposition: 0.88,
      wristPitchRad: 0.11,
      wristYawRad: 0.05,
      sphereLiftOffset: 0.11,
      sphereGlowIntensity: 0.94,
      tactileContactLevel: 1.0,
      hapticRingExpansion: 1.0,
      spikeFlowSpeed: 1.85,
      spikeBurstDensity: 0.92,
      kalmanRingSpinSpeed: 1.45,
      kalmanFocusGain: 1.0,
      emgArtifactLevel: 0.04,
      closedLoopLockLevel: 1.0,
      somatosensoryReturnLevel: 1.0,
      decoderLatencyMs: 11.8,
      decodedFiringHz: 82.0,
      robotInsertionDepth: 0.36,
      robotSweepAzimuth: 0.15,
      robotOpticalRingPulse: 0.62,
      robotPiezoFeedHz: 4.5,
      consoleTelemetryLoad: 0.7,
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
  readonly hapticRingExpansion: number;
  readonly spikeFlowSpeed: number;
  readonly spikeBurstDensity: number;
  readonly kalmanRingSpinSpeed: number;
  readonly kalmanFocusGain: number;
  readonly emgArtifactLevel: number;
  readonly closedLoopLockLevel: number;
  readonly somatosensoryReturnLevel: number;
  readonly decoderLatencyMs: number;
  readonly decodedFiringHz: number;
  readonly robotInsertionDepth: number;
  readonly robotSweepAzimuth: number;
  readonly robotOpticalRingPulse: number;
  readonly robotPiezoFeedHz: number;
  readonly consoleTelemetryLoad: number;
  readonly opticalPulseEnvelope: number;
  readonly servoHarmonicCycle: number;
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
 * Bounded micron-scale coaxial optical shutter / piezo strobe pulse in [0, 1].
 * Fires crisp optical autofocus verification pulses every 2.4 seconds on the surgical robot head.
 */
export function evaluateOpticalPulseEnvelope(totalElapsedSec: number): number {
  if (!Number.isFinite(totalElapsedSec) || totalElapsedSec < 0) return 0;
  const period = 2.4;
  const phase = totalElapsedSec % period;
  const pulseStart = 1.85;
  const riseDur = 0.08;
  const fallDur = 0.16;

  if (phase < pulseStart || phase > pulseStart + riseDur + fallDur) {
    return 0;
  }
  const localT = phase - pulseStart;
  if (localT <= riseDur) {
    return localT / riseDur;
  }
  return Math.max(0, 1 - (localT - riseDur) / fallDur);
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
  private hapticRingExpansion: number;
  private spikeFlowSpeed: number;
  private spikeBurstDensity: number;
  private kalmanRingSpinSpeed: number;
  private kalmanFocusGain: number;
  private emgArtifactLevel: number;
  private closedLoopLockLevel: number;
  private somatosensoryReturnLevel: number;
  private decoderLatencyMs: number;
  private decodedFiringHz: number;
  private robotInsertionDepth: number;
  private robotSweepAzimuth: number;
  private robotOpticalRingPulse: number;
  private robotPiezoFeedHz: number;
  private consoleTelemetryLoad: number;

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
    this.hapticRingExpansion = t.hapticRingExpansion;
    this.spikeFlowSpeed = t.spikeFlowSpeed;
    this.spikeBurstDensity = t.spikeBurstDensity;
    this.kalmanRingSpinSpeed = t.kalmanRingSpinSpeed;
    this.kalmanFocusGain = t.kalmanFocusGain;
    this.emgArtifactLevel = t.emgArtifactLevel;
    this.closedLoopLockLevel = t.closedLoopLockLevel;
    this.somatosensoryReturnLevel = t.somatosensoryReturnLevel;
    this.decoderLatencyMs = t.decoderLatencyMs;
    this.decodedFiringHz = t.decodedFiringHz;
    this.robotInsertionDepth = t.robotInsertionDepth;
    this.robotSweepAzimuth = t.robotSweepAzimuth;
    this.robotOpticalRingPulse = t.robotOpticalRingPulse;
    this.robotPiezoFeedHz = t.robotPiezoFeedHz;
    this.consoleTelemetryLoad = t.consoleTelemetryLoad;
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
    this.hapticRingExpansion = t.hapticRingExpansion;
    this.spikeFlowSpeed = t.spikeFlowSpeed;
    this.spikeBurstDensity = t.spikeBurstDensity;
    this.kalmanRingSpinSpeed = t.kalmanRingSpinSpeed;
    this.kalmanFocusGain = t.kalmanFocusGain;
    this.emgArtifactLevel = t.emgArtifactLevel;
    this.closedLoopLockLevel = t.closedLoopLockLevel;
    this.somatosensoryReturnLevel = t.somatosensoryReturnLevel;
    this.decoderLatencyMs = t.decoderLatencyMs;
    this.decodedFiringHz = t.decodedFiringHz;
    this.robotInsertionDepth = t.robotInsertionDepth;
    this.robotSweepAzimuth = t.robotSweepAzimuth;
    this.robotOpticalRingPulse = t.robotOpticalRingPulse;
    this.robotPiezoFeedHz = t.robotPiezoFeedHz;
    this.consoleTelemetryLoad = t.consoleTelemetryLoad;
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

    // Living electromechanical micro-oscillation layered on top of damped phase targets
    const tSec = this.totalElapsedSec;
    const graspPulse =
      this.phaseId === 'closed_loop'
        ? 0.052 * Math.sin(tSec * 2.6)
        : this.phaseId === 'bionic_grasp'
          ? 0.025 * Math.sin(tSec * 3.4)
          : 0.028 * Math.sin(tSec * 2.1);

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
    this.hapticRingExpansion = damp(
      this.hapticRingExpansion,
      target.hapticRingExpansion,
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

    // 6-DOF Micro-Thread Surgical Insertion Robot stereotactic damping
    this.robotInsertionDepth = damp(
      this.robotInsertionDepth,
      target.robotInsertionDepth,
      medRate,
      kinDt,
    );
    this.robotSweepAzimuth = damp(
      this.robotSweepAzimuth,
      target.robotSweepAzimuth + 0.08 * Math.sin(tSec * 0.95),
      medRate,
      kinDt,
    );
    this.robotOpticalRingPulse = damp(
      this.robotOpticalRingPulse,
      target.robotOpticalRingPulse,
      fastRate,
      kinDt,
    );
    this.robotPiezoFeedHz = damp(
      this.robotPiezoFeedHz,
      target.robotPiezoFeedHz,
      medRate,
      kinDt,
    );
    this.consoleTelemetryLoad = damp(
      this.consoleTelemetryLoad,
      target.consoleTelemetryLoad,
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
        hapticRingExpansion: this.hapticRingExpansion,
        spikeFlowSpeed: this.spikeFlowSpeed,
        spikeBurstDensity: this.spikeBurstDensity,
        kalmanRingSpinSpeed: this.kalmanRingSpinSpeed,
        kalmanFocusGain: this.kalmanFocusGain,
        emgArtifactLevel: this.emgArtifactLevel,
        closedLoopLockLevel: this.closedLoopLockLevel,
        somatosensoryReturnLevel: this.somatosensoryReturnLevel,
        decoderLatencyMs: this.decoderLatencyMs,
        decodedFiringHz: this.decodedFiringHz,
        robotInsertionDepth: this.robotInsertionDepth,
        robotSweepAzimuth: this.robotSweepAzimuth,
        robotOpticalRingPulse: this.robotOpticalRingPulse,
        robotPiezoFeedHz: this.robotPiezoFeedHz,
        consoleTelemetryLoad: this.consoleTelemetryLoad,
        opticalPulseEnvelope: evaluateOpticalPulseEnvelope(this.totalElapsedSec),
        servoHarmonicCycle: 0.5 + 0.5 * Math.sin(this.totalElapsedSec * 1.85),
      },
    };
  }
}
