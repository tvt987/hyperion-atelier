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

export interface OpticalPrismKinematics {
  azimuthSpinRad: number;
  gimbalPitchRad: number;
  gimbalRollRad: number;
  vernierCounterSpinRad: number;
  prismCorePulse: number;
  laserSweepAngle: number;
  interlockFlare: number;
  consoleScreenMode: ConsoleDisplayMode;
}

export interface NettingPressKinematics {
  platenDrop: number;
  jawClosure: number;
  gearSpinRad: number;
  escapementTiltRad: number;
  compressionRingScale: number;
  ringGlowIntensity: number;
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
  railShuttleSpeed: number;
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
  prism: OpticalPrismKinematics;
  nettingPress: NettingPressKinematics;
}

function clampDirectorDt(rawDt: number, maxDt = 0.05): number {
  if (!Number.isFinite(rawDt) || rawDt <= 0) return 0;
  return rawDt > maxDt ? maxDt : rawDt;
}

function expDamp(current: number, target: number, speed: number, dt: number): number {
  if (dt <= 0) return current;
  return current + (target - current) * (1 - Math.exp(-speed * dt));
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
  private prismAzimuthSpinRad = 0;
  private vernierCounterSpinRad = 0;
  private pressGearSpinRad = 0;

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
      railShuttleSpeed: 1.0,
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
      prism: {
        azimuthSpinRad: 0,
        gimbalPitchRad: 0.14,
        gimbalRollRad: 0,
        vernierCounterSpinRad: 0,
        prismCorePulse: 0.65,
        laserSweepAngle: 0,
        interlockFlare: this.amlHoldWeight,
        consoleScreenMode: CLEARING_PHASE_META[this.phase].consoleMode,
      },
      nettingPress: {
        platenDrop: this.nettingWeight,
        jawClosure: this.nettingWeight,
        gearSpinRad: 0,
        escapementTiltRad: 0,
        compressionRingScale: 1.0 - this.nettingWeight * 0.44,
        ringGlowIntensity: 0.42 + this.nettingWeight * 0.58,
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

      // AML Shield rings accelerate briskly during Optical AML Interlock
      const ringAngularVel = 0.55 + this.amlHoldWeight * 2.85;
      this.amlRingSpinRad = (this.amlRingSpinRad + dt * ringAngularVel) % (Math.PI * 2);

      // Optical AML Prism turret + counter-rotating brass vernier rings
      const prismAngularVel = 0.68 + this.ingestWeight * 0.42 + this.amlHoldWeight * 2.45;
      this.prismAzimuthSpinRad = (this.prismAzimuthSpinRad + dt * prismAngularVel) % (Math.PI * 2);
      const vernierAngularVel = 0.92 + this.nettingWeight * 0.55 + this.amlHoldWeight * 3.15;
      this.vernierCounterSpinRad = (this.vernierCounterSpinRad + dt * vernierAngularVel) % (Math.PI * 2);

      // Mechanical Netting Press reduction gears accelerate during bilateral-to-multilateral compression
      const gearAngularVel = 0.48 + this.nettingWeight * 2.65 + this.finalityWeight * 0.85;
      this.pressGearSpinRad = (this.pressGearSpinRad + dt * gearAngularVel) % (Math.PI * 2);

      // Emerald Finality Crown rotates serenely and intensifies on TARGET2/TIPS Finality lock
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

    // Automated high-speed brass & porcelain clearing rail-shuttles + interbank arcs
    this.snapshot.railShuttleSpeed = 1.18 * wI + 0.96 * wN + 1.38 * wA + 1.46 * wF;
    this.snapshot.shuttleSpeed = 1.05 * wI + 0.92 * wN + 1.48 * wA + 1.32 * wF;
    this.snapshot.shuttleGoldMix = wN * 0.96 + wF * 0.28;
    this.snapshot.shuttleEmeraldMix = wF * 0.95;

    this.snapshot.flaggedCapsuleT = this.flaggedCapsuleT;
    this.snapshot.flaggedCapsuleIntensity = Math.min(1, wA * 1.15);
    this.snapshot.amlRingSpinRad = this.amlRingSpinRad;
    this.snapshot.amlScannerSweep = Math.sin(t * (1.8 + wA * 3.4));
    this.snapshot.amlAlertIntensity = wA;

    this.snapshot.finalityCrownIntensity = 0.22 + wF * 0.78;
    this.snapshot.finalityCrownSpinRad = this.finalityCrownSpinRad;
    this.snapshot.finalityPulsePhase = (t * (0.45 + wF * 0.65)) % 1;

    // 1. Rotating Optical AML Graph-Scanner Prism & Dual-Axis Gimbal Kinematics
    const prism = this.snapshot.prism;
    prism.azimuthSpinRad = this.prismAzimuthSpinRad;
    prism.vernierCounterSpinRad = this.vernierCounterSpinRad;
    prism.gimbalPitchRad =
      wI * (0.14 + Math.sin(t * 1.45) * 0.14) +
      wN * (0.08 + Math.sin(t * 1.15) * 0.08) +
      wA * (-0.10 + Math.sin(t * 3.6) * 0.18) +
      wF * (0.18 + Math.sin(t * 1.0) * 0.06);
    prism.gimbalRollRad = Math.cos(t * (1.2 + wA * 2.2)) * (0.12 + wA * 0.16);
    prism.prismCorePulse =
      0.58 + 0.22 * Math.sin(t * (2.6 + wA * 4.4)) + wA * 0.35 + wF * 0.25;
    prism.laserSweepAngle = Math.sin(t * (1.7 + wI * 0.8 + wA * 2.4)) * (0.42 - wA * 0.18);
    prism.interlockFlare = wA;
    prism.consoleScreenMode = meta.consoleMode;

    // 2. Mechanical Bilateral-to-Multilateral Netting Press & Liquidity Balance Escapement
    const press = this.snapshot.nettingPress;
    const netCyclePulse = 0.84 + 0.16 * Math.sin(t * 2.4);
    const compressionTarget = wN * netCyclePulse + wF * 0.62 + wI * 0.12 + wA * 0.18;
    press.platenDrop = Math.max(0, Math.min(1, compressionTarget));
    press.jawClosure = Math.max(0, Math.min(1, wN * 0.96 + wF * 0.68 + wI * 0.10 + wA * 0.15));
    press.gearSpinRad = this.pressGearSpinRad;
    // Escapement rocks under gross bilateral load, damps to 0.00 EUR zero-sum equilibrium under Netting/Finality
    const balanceAmp = 0.22 * wI + 0.018 * wN + 0.14 * wA + 0.008 * wF;
    press.escapementTiltRad = Math.sin(t * 2.15) * balanceAmp;
    press.compressionRingScale = 1.0 - press.jawClosure * 0.44;
    press.ringGlowIntensity = 0.36 + wN * 0.78 + wF * 0.92;
  }
}
