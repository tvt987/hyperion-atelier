export type ConsensusActivityPhaseId =
  | 'LEADER_PROPOSE'
  | 'QUORUM_VOTE'
  | 'BYZANTINE_TRAP'
  | 'FINALITY_LOCK';

export type ObservatoryAutomatonMode = 'PROPOSE' | 'COORDINATE' | 'CONTAIN' | 'CELEBRATE';

export interface ConsensusActivityPhaseSpec {
  readonly id: ConsensusActivityPhaseId;
  readonly index: 0 | 1 | 2 | 3;
  readonly code: '01' | '02' | '03' | '04';
  readonly labelEn: string;
  readonly labelVi: string;
  readonly consoleTag: string;
  readonly statusEn: string;
  readonly statusVi: string;
  readonly durationSec: number;
  readonly hotStuffPhaseIndex: 0 | 1 | 2 | 3;
  readonly accentHex: string;
  readonly automatonMode: ObservatoryAutomatonMode;
}

export const CONSENSUS_ACTIVITY_PHASES: readonly ConsensusActivityPhaseSpec[] = [
  {
    id: 'LEADER_PROPOSE',
    index: 0,
    code: '01',
    labelEn: '01 Leader Propose',
    labelVi: '01 Đề Xuất Khối Mới',
    consoleTag: 'PHASE 01 · LEADER PROPOSE',
    statusEn: 'Brass Leader-Baton carriage projecting emerald-gold QC beams onto the active Leader monolith',
    statusVi: 'Cỗ xe Leader đồng thau chiếu chùm tia QC ngọc-vàng lên trụ Leader và lõi Ziggurat',
    durationSec: 6.0,
    hotStuffPhaseIndex: 0,
    accentHex: '#f5b841',
    automatonMode: 'PROPOSE'
  },
  {
    id: 'QUORUM_VOTE',
    index: 1,
    code: '02',
    labelEn: '02 2f+1 Vote',
    labelVi: '02 Biểu Quyết Quorum 2f+1',
    consoleTag: 'PHASE 02 · 2f+1 BLS VOTE',
    statusEn: 'Orbiting brass-cyan relay satellites and QC shuttles converging across 2f+1 honest pillars',
    statusVi: 'Vệ tinh chuyển tiếp đồng thau-lam và tàu chứng chỉ QC hội tụ xuyên suốt 2f+1 trụ trung thực',
    durationSec: 6.2,
    hotStuffPhaseIndex: 1,
    accentHex: '#38bdf8',
    automatonMode: 'COORDINATE'
  },
  {
    id: 'BYZANTINE_TRAP',
    index: 2,
    code: '03',
    labelEn: '03 Byzantine Trap',
    labelVi: '03 Cô Lập Nút Gian Lận BFT',
    consoleTag: 'PHASE 03 · BYZANTINE TRAP',
    statusEn: 'Mechanical brass-and-crimson slashing cages locked directly onto equivocating validators; 2f+1 shields active',
    statusVi: 'Lồng cơ khí đồng thau-đỏ thẫm khóa chặt lên trụ validator ký đúp; khiên ngọc 2f+1 kích hoạt',
    durationSec: 6.5,
    hotStuffPhaseIndex: 2,
    accentHex: '#ef4444',
    automatonMode: 'CONTAIN'
  },
  {
    id: 'FINALITY_LOCK',
    index: 3,
    code: '04',
    labelEn: '04 Finality Lock',
    labelVi: '04 Chốt Khối Bất Biến',
    consoleTag: 'PHASE 04 · FINALITY LOCK',
    statusEn: 'Emerald Finalized Block Crown Seal locked onto Ziggurat core with brass Leader-Baton carriage aligned',
    statusVi: 'Vương miện chốt khối bất biến ngọc lục bảo niêm phong lõi Ziggurat cùng cỗ xe Leader khóa đối xứng',
    durationSec: 6.0,
    hotStuffPhaseIndex: 3,
    accentHex: '#10b981',
    automatonMode: 'CELEBRATE'
  }
] as const;

export const MAX_ACTIVITY_DT_SEC = 0.05;

export function clampActivityDt(rawDtSec: number, maxDt = MAX_ACTIVITY_DT_SEC): number {
  if (!Number.isFinite(rawDtSec) || rawDtSec <= 0) {
    return 0;
  }
  return rawDtSec > maxDt ? maxDt : rawDtSec;
}

export function getPhaseSpecById(phaseId: ConsensusActivityPhaseId): ConsensusActivityPhaseSpec {
  for (let i = 0; i < CONSENSUS_ACTIVITY_PHASES.length; i++) {
    if (CONSENSUS_ACTIVITY_PHASES[i].id === phaseId) {
      return CONSENSUS_ACTIVITY_PHASES[i];
    }
  }
  return CONSENSUS_ACTIVITY_PHASES[0];
}

export function getPhaseSpecByIndex(index: number): ConsensusActivityPhaseSpec {
  const len = CONSENSUS_ACTIVITY_PHASES.length;
  const wrapped = ((Math.trunc(index) % len) + len) % len;
  return CONSENSUS_ACTIVITY_PHASES[wrapped];
}

function dampScalar(current: number, target: number, speed: number, dt: number): number {
  if (dt <= 0) return current;
  const alpha = 1 - Math.exp(-Math.max(0, speed) * dt);
  return current + (target - current) * alpha;
}

function smoothstep01(t: number): number {
  const x = t < 0 ? 0 : t > 1 ? 1 : t;
  return x * x * (3 - 2 * x);
}

export interface ConsensusChoreographyWeights {
  readonly proposeWeight: number;
  readonly voteWeight: number;
  readonly trapWeight: number;
  readonly finalityWeight: number;
  readonly phaseProgress: number;
  readonly batonFlightU: number;
  readonly shuttleSpeedMultiplier: number;
  readonly cageLockProgress: number;
  readonly rogueForkSplit: number;
  readonly honestShieldIntensity: number;
  readonly crownSealDescent: number;
  readonly automatonMode: ObservatoryAutomatonMode;
  readonly carriageOrbitSpeed: number;
  readonly turretElevation: number;
  readonly relayBeamIntensity: number;
  readonly consoleActivity: number;
}

export interface ConsensusActivitySnapshot {
  readonly phaseId: ConsensusActivityPhaseId;
  readonly phaseIndex: 0 | 1 | 2 | 3;
  readonly phaseSpec: ConsensusActivityPhaseSpec;
  readonly phaseElapsedSec: number;
  readonly phaseProgress: number;
  readonly autoCycle: boolean;
  readonly reducedMotion: boolean;
  readonly cycleCount: number;
  readonly weights: ConsensusChoreographyWeights;
}

export interface ConsensusActivityDirectorOptions {
  readonly initialPhase?: ConsensusActivityPhaseId;
  readonly autoCycle?: boolean;
  readonly reducedMotion?: boolean;
}

export type ConsensusActivityListener = (snapshot: ConsensusActivitySnapshot) => void;

export class ConsensusActivityDirector {
  private currentSpec: ConsensusActivityPhaseSpec;
  private phaseElapsedSec = 0;
  private totalElapsedSec = 0;
  private autoCycle: boolean;
  private reducedMotion: boolean;
  private cycleCount = 0;

  private proposeWeight = 0;
  private voteWeight = 0;
  private trapWeight = 0;
  private finalityWeight = 0;

  private cageLockProgress = 0;
  private crownSealDescent = 0;
  private honestShieldIntensity = 0;
  private carriageOrbitSpeed = 0.45;
  private turretElevation = 0.28;
  private relayBeamIntensity = 0.78;
  private consoleActivity = 0.65;

  private readonly listeners = new Set<ConsensusActivityListener>();

  public constructor(options: ConsensusActivityDirectorOptions = {}) {
    this.currentSpec = getPhaseSpecById(options.initialPhase ?? 'LEADER_PROPOSE');
    this.reducedMotion = Boolean(options.reducedMotion);
    this.autoCycle = this.reducedMotion ? false : (options.autoCycle ?? true);
    this.snapWeightsToCurrent();
  }

  public get phaseId(): ConsensusActivityPhaseId {
    return this.currentSpec.id;
  }

  public get phaseIndex(): 0 | 1 | 2 | 3 {
    return this.currentSpec.index;
  }

  public get isAutoCycleEnabled(): boolean {
    return this.autoCycle;
  }

  public subscribe(listener: ConsensusActivityListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
    if (reduced && this.autoCycle) {
      this.autoCycle = false;
      this.emitDiscreteChange();
    }
  }

  public setAutoCycle(enabled: boolean): ConsensusActivitySnapshot {
    const next = Boolean(enabled);
    if (next !== this.autoCycle) {
      this.autoCycle = next;
      this.emitDiscreteChange();
    }
    return this.getSnapshot();
  }

  public setPhase(
    phaseId: ConsensusActivityPhaseId,
    options: { pauseAutoCycle?: boolean; snapWeights?: boolean } = {}
  ): ConsensusActivitySnapshot {
    const nextSpec = getPhaseSpecById(phaseId);
    const changedPhase = nextSpec.id !== this.currentSpec.id;
    const pauseAuto = Boolean(options.pauseAutoCycle);
    const changedAuto = pauseAuto && this.autoCycle;

    this.currentSpec = nextSpec;
    this.phaseElapsedSec = 0;
    if (pauseAuto) {
      this.autoCycle = false;
    }
    if (options.snapWeights || this.reducedMotion) {
      this.snapWeightsToCurrent();
    }

    if (changedPhase || changedAuto) {
      this.emitDiscreteChange();
    }
    return this.getSnapshot();
  }

  public setPhaseByIndex(
    index: number,
    options: { pauseAutoCycle?: boolean; snapWeights?: boolean } = {}
  ): ConsensusActivitySnapshot {
    return this.setPhase(getPhaseSpecByIndex(index).id, options);
  }

  public nextPhase(options: { pauseAutoCycle?: boolean } = {}): ConsensusActivitySnapshot {
    const nextIdx = (this.currentSpec.index + 1) % CONSENSUS_ACTIVITY_PHASES.length;
    if (nextIdx === 0) {
      this.cycleCount += 1;
    }
    return this.setPhaseByIndex(nextIdx, options);
  }

  public step(rawDtSec: number): ConsensusActivitySnapshot {
    const dt = clampActivityDt(rawDtSec);
    if (dt <= 0) {
      return this.getSnapshot();
    }

    const motionScale = this.reducedMotion ? 0.35 : 1.0;
    this.phaseElapsedSec += dt;
    this.totalElapsedSec += dt * motionScale;

    let phaseChanged = false;
    if (this.autoCycle && this.phaseElapsedSec >= this.currentSpec.durationSec) {
      this.phaseElapsedSec = 0;
      const nextIdx = (this.currentSpec.index + 1) % CONSENSUS_ACTIVITY_PHASES.length;
      if (nextIdx === 0) {
        this.cycleCount += 1;
      }
      this.currentSpec = CONSENSUS_ACTIVITY_PHASES[nextIdx];
      phaseChanged = true;
    }

    const id = this.currentSpec.id;
    const blendSpeed = this.reducedMotion ? 10.0 : 5.4;

    this.proposeWeight = dampScalar(this.proposeWeight, id === 'LEADER_PROPOSE' ? 1 : 0, blendSpeed, dt);
    this.voteWeight = dampScalar(this.voteWeight, id === 'QUORUM_VOTE' ? 1 : 0, blendSpeed, dt);
    this.trapWeight = dampScalar(this.trapWeight, id === 'BYZANTINE_TRAP' ? 1 : 0, blendSpeed, dt);
    this.finalityWeight = dampScalar(this.finalityWeight, id === 'FINALITY_LOCK' ? 1 : 0, blendSpeed, dt);

    // Mechanical Byzantine-Slashing Containment Cages drop & clamp onto equivocating validators within ~0.35s
    const targetCageLock =
      id === 'BYZANTINE_TRAP'
        ? smoothstep01(Math.min(1, 0.25 + this.phaseElapsedSec / 0.35))
        : 0;
    this.cageLockProgress = dampScalar(this.cageLockProgress, targetCageLock, 11.0, dt);

    // Emerald shields illuminate across honest 2f+1 pillars (peak in Phase 3, subtle aura in Phase 2 & 4)
    const targetShield =
      id === 'BYZANTINE_TRAP'
        ? 1.0
        : id === 'FINALITY_LOCK'
          ? 0.42
          : id === 'QUORUM_VOTE'
            ? 0.28
            : 0.08;
    this.honestShieldIntensity = dampScalar(this.honestShieldIntensity, targetShield, 6.2, dt);

    // Emerald Finalized Block Crown Seal descends cleanly in Phase 4
    const targetCrown =
      id === 'FINALITY_LOCK'
        ? smoothstep01(Math.min(1, 0.25 + this.phaseElapsedSec / 0.75))
        : 0;
    this.crownSealDescent = dampScalar(this.crownSealDescent, targetCrown, 6.0, dt);

    // Horological Brass Leader-Baton Carriage, Relay Satellites & Chronometer Pedestal targets per phase
    let targetOrbitSpeed = 0.45;
    let targetElevation = 0.26;
    let targetBeamIntensity = 0.85;
    let targetConsoleAct = 0.65;

    if (id === 'LEADER_PROPOSE') {
      targetOrbitSpeed = 0.42;
      targetElevation = 0.28;
      targetBeamIntensity = 0.92;
      targetConsoleAct = 0.68;
    } else if (id === 'QUORUM_VOTE') {
      targetOrbitSpeed = 1.15;
      targetElevation = 0.20;
      targetBeamIntensity = 1.0;
      targetConsoleAct = 0.95;
    } else if (id === 'BYZANTINE_TRAP') {
      targetOrbitSpeed = 0.72;
      targetElevation = 0.14;
      targetBeamIntensity = 0.98;
      targetConsoleAct = 1.0;
    } else {
      targetOrbitSpeed = 0.25;
      targetElevation = 0.54;
      targetBeamIntensity = 0.94;
      targetConsoleAct = 0.52;
    }

    this.carriageOrbitSpeed = dampScalar(this.carriageOrbitSpeed, targetOrbitSpeed, 5.2, dt);
    this.turretElevation = dampScalar(this.turretElevation, targetElevation, 5.4, dt);
    this.relayBeamIntensity = dampScalar(this.relayBeamIntensity, targetBeamIntensity, 5.8, dt);
    this.consoleActivity = dampScalar(this.consoleActivity, targetConsoleAct, 5.5, dt);

    if (phaseChanged) {
      this.emitDiscreteChange();
    }

    return this.getSnapshot();
  }

  public getSnapshot(): ConsensusActivitySnapshot {
    const phaseProgress = this.computePhaseProgress();

    // Smooth parabolic Leader-Baton proposal cycle in Phase 1, docked symmetrically in Phase 4
    const rawLoopU = (0.34 + this.phaseElapsedSec * 0.34) % 1;
    const batonFlightU =
      this.currentSpec.id === 'LEADER_PROPOSE'
        ? smoothstep01(rawLoopU)
        : this.currentSpec.id === 'FINALITY_LOCK'
          ? 1.0
          : 0.5 + 0.5 * Math.sin(this.totalElapsedSec * 1.1);

    const shuttleSpeedMultiplier =
      this.currentSpec.id === 'QUORUM_VOTE'
        ? 1.55
        : this.currentSpec.id === 'BYZANTINE_TRAP'
          ? 1.25
          : this.currentSpec.id === 'LEADER_PROPOSE'
            ? 1.0
            : 0.78;

    // Rogue double-vote shards vibrate inside the locking brass-and-crimson containment rings
    const rogueForkSplit =
      this.trapWeight * (0.28 + 0.72 * (1 - this.cageLockProgress * 0.55));

    return {
      phaseId: this.currentSpec.id,
      phaseIndex: this.currentSpec.index,
      phaseSpec: this.currentSpec,
      phaseElapsedSec: this.phaseElapsedSec,
      phaseProgress,
      autoCycle: this.autoCycle,
      reducedMotion: this.reducedMotion,
      cycleCount: this.cycleCount,
      weights: {
        proposeWeight: this.proposeWeight,
        voteWeight: this.voteWeight,
        trapWeight: this.trapWeight,
        finalityWeight: this.finalityWeight,
        phaseProgress,
        batonFlightU,
        shuttleSpeedMultiplier,
        cageLockProgress: this.cageLockProgress,
        rogueForkSplit,
        honestShieldIntensity: this.honestShieldIntensity,
        crownSealDescent: this.crownSealDescent,
        automatonMode: this.currentSpec.automatonMode,
        carriageOrbitSpeed: this.carriageOrbitSpeed,
        turretElevation: this.turretElevation,
        relayBeamIntensity: this.relayBeamIntensity,
        consoleActivity: this.consoleActivity
      }
    };
  }

  private computePhaseProgress(): number {
    const dur = Math.max(0.1, this.currentSpec.durationSec);
    const p = this.phaseElapsedSec / dur;
    return p < 0 ? 0 : p > 1 ? 1 : p;
  }

  private snapWeightsToCurrent(): void {
    const id = this.currentSpec.id;
    this.proposeWeight = id === 'LEADER_PROPOSE' ? 1 : 0;
    this.voteWeight = id === 'QUORUM_VOTE' ? 1 : 0;
    this.trapWeight = id === 'BYZANTINE_TRAP' ? 1 : 0;
    this.finalityWeight = id === 'FINALITY_LOCK' ? 1 : 0;
    this.cageLockProgress = id === 'BYZANTINE_TRAP' ? 1 : 0;
    this.crownSealDescent = id === 'FINALITY_LOCK' ? 1 : 0;
    this.honestShieldIntensity =
      id === 'BYZANTINE_TRAP' ? 1 : id === 'FINALITY_LOCK' ? 0.42 : id === 'QUORUM_VOTE' ? 0.28 : 0.08;
    this.carriageOrbitSpeed = id === 'QUORUM_VOTE' ? 1.15 : id === 'BYZANTINE_TRAP' ? 0.72 : id === 'FINALITY_LOCK' ? 0.25 : 0.42;
    this.turretElevation = id === 'FINALITY_LOCK' ? 0.54 : id === 'BYZANTINE_TRAP' ? 0.14 : 0.26;
    this.relayBeamIntensity = id === 'QUORUM_VOTE' ? 1.0 : id === 'BYZANTINE_TRAP' ? 0.98 : 0.92;
    this.consoleActivity = id === 'BYZANTINE_TRAP' ? 1.0 : id === 'QUORUM_VOTE' ? 0.95 : 0.68;
  }

  private emitDiscreteChange(): void {
    const snap = this.getSnapshot();
    for (const listener of this.listeners) {
      listener(snap);
    }
  }
}
