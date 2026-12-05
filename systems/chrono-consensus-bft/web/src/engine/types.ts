export type ValidatorStatus = 'LEADER' | 'HONEST' | 'SILENT' | 'BYZANTINE' | 'TOMBSTONED';
export type AttackType = 'EQUIVOCATION' | 'SILENT_LEADER' | 'COMBINED';
export type SafetyRegime = 'SAFE_AND_LIVE' | 'SAFE_HALTED' | 'SAFETY_BREACH';
export type Language = 'en' | 'vi';
export type ActiveTab = 'ring' | 'pipeline' | 'slashing' | 'liveness';
export type CameraPreset = 'HERO' | 'LEADER_STAR' | 'ZIGGURAT_MACRO' | 'TOP_DOWN';
export type StudioLightingMode = 'OBSIDIAN_QUORUM' | 'SWISS_DAYLIGHT' | 'MIDNIGHT_AUDIT';
export type ProtocolMeshMode = 'HOTSTUFF_LINEAR' | 'PBFT_QUADRATIC';
export type PartitionSplitPct = 100 | 70 | 60 | 50;

export interface RunRoundRequest {
  validatorCount: number;
  view: number;
  height: number;
  networkDelayMs: number;
  silentLeader: boolean;
  byzantineCount: number;
  consecutiveTimeouts: number;
  seed: number;
  parentHash?: string | null;
  slashedValidatorIds?: string[] | null;
}

export interface InjectByzantineRequest {
  validatorCount: number;
  view: number;
  height: number;
  equivocatingCount: number;
  targetLeader: boolean;
  attackType: AttackType;
  networkDelayMs: number;
  seed: number;
}

export interface PartitionMatrixRequest {
  validatorCount: number;
  networkDelayMs: number;
  maxValidatorsForCurve?: number;
}

export interface ExportEvidenceRequest {
  validatorCount: number;
  chainId?: string;
  view: number;
  height: number;
  equivocatingCount: number;
  targetLeader: boolean;
  seed: number;
}

export interface ProtocolInvariant {
  validatorCount: number;
  maxFaultsF: number;
  quorumThreshold: number;
  totalActiveStake: number;
  stakeQuorumThreshold: number;
  activeValidatorCount: number;
  byzantineCount: number;
  byzantineFraction: number;
  safetyProven: boolean;
  livenessPossible: boolean;
  invariantSummary: string;
}

export interface ValidatorState {
  validatorId: string;
  moniker: string;
  index: number;
  blsPublicKey: string;
  initialStake: number;
  currentStake: number;
  slashedAmount: number;
  slashPercent: number;
  stakeSharePct: number;
  status: ValidatorStatus;
  lastPhaseVoted: string;
  partialSignature: string;
  isLeader: boolean;
  isQuarantined: boolean;
}

export interface PacemakerState {
  triggered: boolean;
  originalLeaderId: string;
  activeLeaderId: string;
  originalView: number;
  effectiveView: number;
  timeoutMs: number;
  backoffFactor: number;
  consecutiveTimeouts: number;
  newViewVotesCount: number;
  requiredThreshold: number;
  timeoutCertificateHash: string;
  recovered: boolean;
}

export interface QuorumCertificate {
  phase: string;
  view: number;
  height: number;
  blockHash: string;
  signerIds: string[];
  signerCount: number;
  signedStake: number;
  requiredCount: number;
  requiredStake: number;
  quorumMet: boolean;
  blsAggregateSignature: string;
  signerBitmask: string;
  messageCount: number;
  phaseLatencyMs: number;
}

export interface ThreeChainBlockNode {
  height: number;
  view: number;
  blockHash: string;
  parentHash: string;
  proposerId: string;
  pipelineStage: string;
  qcHash: string;
  finalized: boolean;
}

export interface RoundMetrics {
  hotStuffMessages: number;
  pbftMessages: number;
  messageSpeedupRatio: number;
  finalityLatencyMs: number;
  pbftEstimatedLatencyMs: number;
  safeNodeVerified: boolean;
  committed: boolean;
  committedBlockHash: string;
  lockedQcHash: string;
  highQcHash: string;
}

export interface ConsensusEvent {
  step: number;
  elapsedMs: number;
  phase: string;
  actorId: string;
  action: string;
  digest: string;
  severity: 'INFO' | 'SUCCESS' | 'WARN' | 'CRITICAL';
}

export interface RoundExecutionResult {
  protocolInvariant: ProtocolInvariant;
  validators: ValidatorState[];
  pacemaker: PacemakerState;
  phases: QuorumCertificate[];
  threeChain: ThreeChainBlockNode[];
  metrics: RoundMetrics;
  events: ConsensusEvent[];
}

export interface SignedVoteRecord {
  validatorId: string;
  phase: string;
  height: number;
  view: number;
  blockHash: string;
  partialSignature: string;
  timestampMs: number;
}

export interface EquivocationFraudProof {
  evidenceHash: string;
  validatorId: string;
  moniker: string;
  blsPublicKey: string;
  height: number;
  view: number;
  phase: string;
  voteA: SignedVoteRecord;
  voteB: SignedVoteRecord;
  verifiedConflict: boolean;
  slashPercent: number;
  preSlashStake: number;
  slashedStake: number;
  postSlashStake: number;
  tombstoned: boolean;
}

export interface SlashingSummary {
  totalEquivocators: number;
  correlatedSlashPercent: number;
  totalBurnedStake: number;
  burnedPercentOfGenesis: number;
  activeValidatorsRemaining: number;
  postSlashMaxFaultsF: number;
  safetyPreserved: boolean;
  forkRiskDetected: boolean;
  attackType: AttackType;
}

export interface ByzantineInjectionResult {
  fraudProofs: EquivocationFraudProof[];
  slashingSummary: SlashingSummary;
  postAttackRound: RoundExecutionResult;
}

export interface QuorumIntersectionProof {
  validatorCount: number;
  maxFaultsF: number;
  quorumThreshold: number;
  minQuorumIntersection: number;
  honestOverlapLowerBound: number;
  intersectionGuaranteed: boolean;
  formula: string;
}

export interface LatencyScalingPoint {
  validatorCount: number;
  maxFaultsF: number;
  quorumThreshold: number;
  hotStuffMessages: number;
  pbftMessages: number;
  hotStuffLatencyMs: number;
  pbftLatencyMs: number;
  messageReductionFactor: number;
}

export interface SafetyLivenessPoint {
  byzantineCount: number;
  byzantineFraction: number;
  partitionMajorPct: number;
  partitionMinorPct: number;
  majorPartitionHonestNodes: number;
  canFormQuorum: boolean;
  safetyHolds: boolean;
  livenessHolds: boolean;
  regime: SafetyRegime;
}

export interface PartitionMatrixResult {
  invariantProof: QuorumIntersectionProof;
  latencyCurve: LatencyScalingPoint[];
  phaseDiagram: SafetyLivenessPoint[];
  criticalThresholdFraction: number;
  theoreticalByzantineLimit: number;
}

export interface CometBftValidatorEntry {
  address: string;
  pub_key: {
    type: string;
    value: string;
  };
  power: string;
  name: string;
}

export interface CometBftGenesis {
  genesis_time: string;
  chain_id: string;
  initial_height: string;
  consensus_params: Record<string, unknown>;
  validators: CometBftValidatorEntry[];
  app_state: Record<string, unknown>;
}

export interface DuplicateVoteEvidenceExport {
  type: string;
  evidence_hash: string;
  validator_id: string;
  validator_power: number;
  total_voting_power: number;
  slash_bps: number;
  burned_stake: number;
  vote_a: SignedVoteRecord;
  vote_b: SignedVoteRecord;
}

export interface EvidenceExportBundle {
  formatVersion: string;
  bundleChecksumSha256: string;
  cometBftGenesis: CometBftGenesis;
  slashingEvidenceBundle: DuplicateVoteEvidenceExport[];
  quorumInvariant: ProtocolInvariant;
}

export interface HlcTimestamp {
  physicalMs: number;
  logical: number;
  nodeId: string;
}

export interface HlcMergeRequest {
  local: HlcTimestamp;
  remote: HlcTimestamp;
  wallNowMs: number;
  maxDriftMs?: number;
}

export interface HlcMergeResult {
  merged: HlcTimestamp;
  compact: string;
  causalDigest: string;
  branchTaken:
    | 'TIED_PHYSICAL_MAX_LOGICAL_INC'
    | 'LOCAL_PHYSICAL_DOMINANT'
    | 'REMOTE_CAUSAL_CATCHUP'
    | 'WALL_CLOCK_ADVANCE_RESET';
  driftMs: number;
  strictlyMonotonicOverLocal: boolean;
  strictlyMonotonicOverRemote: boolean;
}
