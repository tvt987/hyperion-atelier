export type ClearingActivityPhase =
  | 'PACS008_INGEST'
  | 'LIQUIDITY_NET'
  | 'AML_SCREEN'
  | 'TIPS_FINALITY';

export type ConsoleDisplayMode = 'INGEST' | 'NETTING' | 'AML_HOLD' | 'FINALITY';

export interface ClearingPhaseMeta {
  readonly id: ClearingActivityPhase;
  readonly index: number;
  readonly stepCode: '01' | '02' | '03' | '04';
  readonly durationSec: number;
  readonly accent: 'cobalt' | 'gold' | 'crimson' | 'emerald';
  readonly consoleMode: ConsoleDisplayMode;
}

export const CLEARING_PHASE_ORDER: readonly ClearingActivityPhase[] = [
  'PACS008_INGEST',
  'LIQUIDITY_NET',
  'AML_SCREEN',
  'TIPS_FINALITY',
] as const;

export const CLEARING_PHASE_META: Readonly<Record<ClearingActivityPhase, ClearingPhaseMeta>> = {
  PACS008_INGEST: {
    id: 'PACS008_INGEST',
    index: 0,
    stepCode: '01',
    durationSec: 5.8,
    accent: 'cobalt',
    consoleMode: 'INGEST',
  },
  LIQUIDITY_NET: {
    id: 'LIQUIDITY_NET',
    index: 1,
    stepCode: '02',
    durationSec: 6.2,
    accent: 'gold',
    consoleMode: 'NETTING',
  },
  AML_SCREEN: {
    id: 'AML_SCREEN',
    index: 2,
    stepCode: '03',
    durationSec: 6.8,
    accent: 'crimson',
    consoleMode: 'AML_HOLD',
  },
  TIPS_FINALITY: {
    id: 'TIPS_FINALITY',
    index: 3,
    stepCode: '04',
    durationSec: 6.0,
    accent: 'emerald',
    consoleMode: 'FINALITY',
  },
};

export interface OfficerPoseKinematics {
  breathOffset: number;
  torsoYaw: number;
  torsoPitch: number;
  headYaw: number;
  headPitch: number;
  headTilt: number;
  blinkClose: number;
  leftShoulderX: number;
  leftShoulderZ: number;
  leftElbowX: number;
  rightShoulderX: number;
  rightShoulderZ: number;
  rightElbowX: number;
  consoleScreenMode: ConsoleDisplayMode;
}

export interface ClearingChoreographySnapshot {
  phase: ClearingActivityPhase;
  phaseIndex: number;
  phaseElapsedSec: number;
  phaseProgress: number;
  autoCycle: boolean;
  totalElapsedSec: number;
  ingestWeight: number;
  nettingWeight: number;
  amlHoldWeight: number;
  finalityWeight: number;
  shuttleSpeed: number;
  shuttleGoldMix: number;
  shuttleEmeraldMix: number;
  flaggedCapsuleT: number;
  flaggedCapsuleIntensity: number;
  amlRingSpinRad: number;
  amlScannerSweep: number;
  amlAlertIntensity: number;
  finalityCrownIntensity: number;
  finalityCrownSpinRad: number;
  finalityPulsePhase: number;
  officer: OfficerPoseKinematics;
}

function clampDirectorDt(rawDt: number, maxDt = 0.05): number {
  if (!Number.isFinite(rawDt) || rawDt <= 0) return 0;
  return rawDt > maxDt ? maxDt : rawDt;
}

function expDamp(current: number, target: number, speed: number, dt: number): number {
  if (dt <= 0) return current;
  return current + (target - current) * (1 - Math.exp(-speed * dt));
}

function evaluateBlinkClose(elapsedSec: number): number {
  // Natural executive blink every 3.9s lasting ~0.15s (stays wide open 96% of frames)
  const period = 3.9;
  const local = ((elapsedSec % period) + period) % period;
  if (local > 0.15) return 0;
  return Math.sin((local / 0.15) * Math.PI);
}

export class ClearingActivityDirector {
  private phase: ClearingActivityPhase = 'PACS008_INGEST';
  private autoCycle = true;
  private phaseElapsedSec = 0;
  private totalElapsedSec = 0;

  private ingestWeight = 1;
  private nettingWeight = 0;
  private amlHoldWeight = 0;
  private finalityWeight = 0;

  private flaggedCapsuleT = 0;
  private amlRingSpinRad = 0;
  private finalityCrownSpinRad = 0;

  private readonly snapshot: ClearingChoreographySnapshot;

  public constructor(initialPhase: ClearingActivityPhase = 'PACS008_INGEST', autoCycle = true) {
    this.phase = initialPhase;
    this.autoCycle = autoCycle;
    this.ingestWeight = initialPhase === 'PACS008_INGEST' ? 1 : 0;
    this.nettingWeight = initialPhase === 'LIQUIDITY_NET' ? 1 : 0;
    this.amlHoldWeight = initialPhase === 'AML_SCREEN' ? 1 : 0;
    this.finalityWeight = initialPhase === 'TIPS_FINALITY' ? 1 : 0;
    this.flaggedCapsuleT = initialPhase === 'AML_SCREEN' ? 1 : 0;

    this.snapshot = {
      phase: this.phase,
      phaseIndex: CLEARING_PHASE_META[this.phase].index,
      phaseElapsedSec: 0,
      phaseProgress: 0,
      autoCycle: this.autoCycle,
      totalElapsedSec: 0,
      ingestWeight: this.ingestWeight,
      nettingWeight: this.nettingWeight,
      amlHoldWeight: this.amlHoldWeight,
      finalityWeight: this.finalityWeight,
      shuttleSpeed: 1.0,
      shuttleGoldMix: this.nettingWeight,
      shuttleEmeraldMix: this.finalityWeight,
      flaggedCapsuleT: this.flaggedCapsuleT,
      flaggedCapsuleIntensity: this.amlHoldWeight,
      amlRingSpinRad: 0,
      amlScannerSweep: 0,
      amlAlertIntensity: this.amlHoldWeight,
      finalityCrownIntensity: this.finalityWeight,
      finalityCrownSpinRad: 0,
      finalityPulsePhase: 0,
      officer: {
        breathOffset: 0,
        torsoYaw: 0,
        torsoPitch: 0,
        headYaw: 0,
        headPitch: 0,
        headTilt: 0,
        blinkClose: 0,
        leftShoulderX: -0.35,
        leftShoulderZ: 0.16,
        leftElbowX: -0.62,
        rightShoulderX: -0.58,
        rightShoulderZ: -0.14,
        rightElbowX: -0.74,
        consoleScreenMode: CLEARING_PHASE_META[this.phase].consoleMode,
      },
    };
    this.writeSnapshotInPlace();
  }

  public getPhase(): ClearingActivityPhase {
    return this.phase;
  }

  public isAutoCycle(): boolean {
    return this.autoCycle;
  }

  public setAutoCycle(enabled: boolean): void {
    this.autoCycle = enabled;
    this.snapshot.autoCycle = enabled;
  }

  public toggleAutoCycle(): boolean {
    this.setAutoCycle(!this.autoCycle);
    return this.autoCycle;
  }

  public setPhase(next: ClearingActivityPhase, disableAutoCycle = true): void {
    if (disableAutoCycle) {
      this.autoCycle = false;
    }
    if (this.phase !== next) {
      this.phase = next;
      this.phaseElapsedSec = 0;
    }
    this.writeSnapshotInPlace();
  }

  /**
   * Snap blend weights immediately (used on explicit user click so first rendered
   * frame already showcases the selected phase crisply even under SwiftShader throttling).
   */
  public setPhaseImmediate(next: ClearingActivityPhase, disableAutoCycle = true): void {
    this.setPhase(next, disableAutoCycle);
    this.ingestWeight = next === 'PACS008_INGEST' ? 1 : 0;
    this.nettingWeight = next === 'LIQUIDITY_NET' ? 1 : 0;
    this.amlHoldWeight = next === 'AML_SCREEN' ? 1 : 0;
    this.finalityWeight = next === 'TIPS_FINALITY' ? 1 : 0;
    this.flaggedCapsuleT = next === 'AML_SCREEN' ? 1 : 0;
    this.writeSnapshotInPlace();
  }

  public nextPhase(): ClearingActivityPhase {
    const idx = CLEARING_PHASE_META[this.phase].index;
    const next = CLEARING_PHASE_ORDER[(idx + 1) % CLEARING_PHASE_ORDER.length];
    this.phase = next;
    this.phaseElapsedSec = 0;
    this.writeSnapshotInPlace();
    return next;
  }

  public step(rawDt: number): ClearingChoreographySnapshot {
    const dt = clampDirectorDt(rawDt, 0.05);
    if (dt > 0) {
      this.totalElapsedSec += dt;
      this.phaseElapsedSec += dt;

      const meta = CLEARING_PHASE_META[this.phase];
      if (this.autoCycle && this.phaseElapsedSec >= meta.durationSec) {
        const nextIdx = (meta.index + 1) % CLEARING_PHASE_ORDER.length;
        this.phase = CLEARING_PHASE_ORDER[nextIdx];
        this.phaseElapsedSec = 0;
      }

      const tIngest = this.phase === 'PACS008_INGEST' ? 1 : 0;
      const tNet = this.phase === 'LIQUIDITY_NET' ? 1 : 0;
      const tAml = this.phase === 'AML_SCREEN' ? 1 : 0;
      const tFinal = this.phase === 'TIPS_FINALITY' ? 1 : 0;

      const blendSpeed = 6.2;
      this.ingestWeight = expDamp(this.ingestWeight, tIngest, blendSpeed, dt);
      this.nettingWeight = expDamp(this.nettingWeight, tNet, blendSpeed, dt);
      this.amlHoldWeight = expDamp(this.amlHoldWeight, tAml, blendSpeed, dt);
      this.finalityWeight = expDamp(this.finalityWeight, tFinal, blendSpeed, dt);

      const targetFlaggedT = tAml > 0.5 ? 1 : 0;
      this.flaggedCapsuleT = expDamp(this.flaggedCapsuleT, targetFlaggedT, tAml > 0.5 ? 4.4 : 5.5, dt);

      // Ring rotates gently in standby and briskly during Sanctions Hold
      const ringAngularVel = 0.55 + this.amlHoldWeight * 2.85;
      this.amlRingSpinRad = (this.amlRingSpinRad + dt * ringAngularVel) % (Math.PI * 2);

      // Emerald Finality Crown rotates serenely and intensifies on TIPS Finality lock
      const crownAngularVel = 0.32 + this.finalityWeight * 1.15;
      this.finalityCrownSpinRad = (this.finalityCrownSpinRad + dt * crownAngularVel) % (Math.PI * 2);
    }

    this.writeSnapshotInPlace();
    return this.snapshot;
  }

  public getSnapshot(): ClearingChoreographySnapshot {
    return this.snapshot;
  }

  private writeSnapshotInPlace(): void {
    const meta = CLEARING_PHASE_META[this.phase];
    const t = this.totalElapsedSec;
    const progress = Math.max(0, Math.min(1, this.phaseElapsedSec / Math.max(0.01, meta.durationSec)));

    const wI = this.ingestWeight;
    const wN = this.nettingWeight;
    const wA = this.amlHoldWeight;
    const wF = this.finalityWeight;

    this.snapshot.phase = this.phase;
    this.snapshot.phaseIndex = meta.index;
    this.snapshot.phaseElapsedSec = this.phaseElapsedSec;
    this.snapshot.phaseProgress = progress;
    this.snapshot.autoCycle = this.autoCycle;
    this.snapshot.totalElapsedSec = t;
    this.snapshot.ingestWeight = wI;
    this.snapshot.nettingWeight = wN;
    this.snapshot.amlHoldWeight = wA;
    this.snapshot.finalityWeight = wF;

    // Clean transfers accelerate smoothly during AML Screen (<1.4s bypass) and TIPS Finality
    this.snapshot.shuttleSpeed = 1.05 * wI + 0.92 * wN + 1.48 * wA + 1.32 * wF;
    this.snapshot.shuttleGoldMix = wN * 0.96 + wF * 0.25;
    this.snapshot.shuttleEmeraldMix = wF * 0.95;

    this.snapshot.flaggedCapsuleT = this.flaggedCapsuleT;
    this.snapshot.flaggedCapsuleIntensity = Math.min(1, wA * 1.15);
    this.snapshot.amlRingSpinRad = this.amlRingSpinRad;
    this.snapshot.amlScannerSweep = Math.sin(t * (1.8 + wA * 3.4));
    this.snapshot.amlAlertIntensity = wA;

    this.snapshot.finalityCrownIntensity = 0.22 + wF * 0.78;
    this.snapshot.finalityCrownSpinRad = this.finalityCrownSpinRad;
    this.snapshot.finalityPulsePhase = (t * (0.45 + wF * 0.65)) % 1;

    // Expressive Senior ECB Treasury Officer kinematics (blended smoothly across all 4 phases)
    const off = this.snapshot.officer;
    const breath = Math.sin(t * 2.15);
    const gentleWave = Math.sin(t * 1.65);
    const tapWave = Math.sin(t * 4.2);

    off.breathOffset = breath * 0.012;
    off.blinkClose = evaluateBlinkClose(t);
    off.consoleScreenMode = meta.consoleMode;

    // Torso & head subtly orient toward the active domain focal point while keeping face bright & open to viewer
    off.torsoYaw =
      wI * (0.04 + gentleWave * 0.04) +
      wN * (0.12 + gentleWave * 0.05) +
      wA * (0.24 + Math.sin(t * 2.4) * 0.04) +
      wF * (-0.02 + gentleWave * 0.03);

    off.torsoPitch = wI * 0.04 + wN * 0.02 + wA * 0.03 + wF * -0.02;

    off.headYaw =
      wI * (0.06 + Math.sin(t * 1.1) * 0.08) +
      wN * (0.14 + Math.sin(t * 0.95) * 0.09) +
      wA * (0.26 + Math.sin(t * 1.8) * 0.06) +
      wF * (0.02 + Math.sin(t * 1.05) * 0.07);

    off.headPitch =
      wI * (-0.04 + Math.sin(t * 1.9) * 0.035) +
      wN * (-0.01 + Math.sin(t * 1.5) * 0.03) +
      wA * (0.02 + Math.sin(t * 2.2) * 0.025) +
      wF * (0.07 + Math.sin(t * 1.6) * 0.03);

    off.headTilt = Math.sin(t * 0.85) * 0.035 + wF * 0.03;

    // Right arm: console approval taps (Ingest/Netting), decisive AML hold gesture (AML), executive sign-off (Finality)
    off.rightShoulderX =
      wI * (-0.64 + tapWave * 0.07) +
      wN * (-0.56 + tapWave * 0.06) +
      wA * (-1.34 + Math.sin(t * 2.8) * 0.08) +
      wF * (-1.04 + Math.sin(t * 2.1) * 0.07);

    off.rightShoulderZ =
      wI * (-0.18 + gentleWave * 0.04) +
      wN * (-0.24 + gentleWave * 0.05) +
      wA * (-0.52 + Math.sin(t * 2.4) * 0.05) +
      wF * (-0.34 + gentleWave * 0.06);

    off.rightElbowX =
      wI * (-0.72 + tapWave * 0.10) +
      wN * (-0.68 + tapWave * 0.08) +
      wA * (-0.36 + Math.sin(t * 2.8) * 0.06) +
      wF * (-0.52 + Math.sin(t * 2.1) * 0.07);

    // Left arm: corridor presentation (Ingest/Netting), console RR04 lock (AML), poised executive stance (Finality)
    off.leftShoulderX =
      wI * (-0.36 + gentleWave * 0.08) +
      wN * (-0.82 + Math.sin(t * 1.9) * 0.11) +
      wA * (-0.62 + tapWave * 0.06) +
      wF * (-0.32 + gentleWave * 0.06);

    off.leftShoulderZ =
      wI * (0.16 + gentleWave * 0.05) +
      wN * (0.36 + gentleWave * 0.06) +
      wA * (0.14 + Math.sin(t * 2.0) * 0.04) +
      wF * (0.18 + gentleWave * 0.04);

    off.leftElbowX =
      wI * (-0.52 + gentleWave * 0.08) +
      wN * (-0.46 + Math.sin(t * 1.9) * 0.08) +
      wA * (-0.76 + tapWave * 0.08) +
      wF * (-0.48 + gentleWave * 0.06);
  }
}
