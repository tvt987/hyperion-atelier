using System.Text.Json.Serialization;

namespace ChronoBft.Api.Models;

public sealed record HealthResponse(
    string Status,
    string Service,
    string Version,
    string Protocol,
    string Invariant,
    string QuorumRule,
    string TimestampUtc
);

public sealed record RunRoundRequest(
    int ValidatorCount = 13,
    int View = 1,
    int Height = 100,
    int NetworkDelayMs = 120,
    bool SilentLeader = false,
    int ByzantineCount = 0,
    int ConsecutiveTimeouts = 0,
    int Seed = 42,
    string? ParentHash = null,
    IReadOnlyList<string>? SlashedValidatorIds = null
);

public sealed record InjectByzantineRequest(
    int ValidatorCount = 13,
    int View = 4,
    int Height = 103,
    int EquivocatingCount = 2,
    bool TargetLeader = true,
    string AttackType = "EQUIVOCATION",
    int NetworkDelayMs = 120,
    int Seed = 42
);

public sealed record PartitionMatrixRequest(
    int ValidatorCount = 13,
    int NetworkDelayMs = 120,
    int MaxValidatorsForCurve = 40
);

public sealed record ExportEvidenceRequest(
    int ValidatorCount = 13,
    string ChainId = "chrono-bft-mainnet-1",
    int View = 4,
    int Height = 103,
    int EquivocatingCount = 2,
    bool TargetLeader = true,
    int Seed = 42
);

public sealed record ProtocolInvariant(
    int ValidatorCount,
    int MaxFaultsF,
    int QuorumThreshold,
    long TotalActiveStake,
    long StakeQuorumThreshold,
    int ActiveValidatorCount,
    int ByzantineCount,
    double ByzantineFraction,
    bool SafetyProven,
    bool LivenessPossible,
    string InvariantSummary
);

public sealed record ValidatorState(
    string ValidatorId,
    string Moniker,
    int Index,
    string BlsPublicKey,
    long InitialStake,
    long CurrentStake,
    long SlashedAmount,
    double SlashPercent,
    double StakeSharePct,
    string Status,
    string LastPhaseVoted,
    string PartialSignature,
    bool IsLeader,
    bool IsQuarantined
);

public sealed record PacemakerState(
    bool Triggered,
    string OriginalLeaderId,
    string ActiveLeaderId,
    int OriginalView,
    int EffectiveView,
    int TimeoutMs,
    double BackoffFactor,
    int ConsecutiveTimeouts,
    int NewViewVotesCount,
    int RequiredThreshold,
    string TimeoutCertificateHash,
    bool Recovered
);

public sealed record QuorumCertificate(
    string Phase,
    int View,
    int Height,
    string BlockHash,
    IReadOnlyList<string> SignerIds,
    int SignerCount,
    long SignedStake,
    int RequiredCount,
    long RequiredStake,
    bool QuorumMet,
    string BlsAggregateSignature,
    string SignerBitmask,
    int MessageCount,
    double PhaseLatencyMs
);

public sealed record ThreeChainBlockNode(
    int Height,
    int View,
    string BlockHash,
    string ParentHash,
    string ProposerId,
    string PipelineStage,
    string QcHash,
    bool Finalized
);

public sealed record RoundMetrics(
    int HotStuffMessages,
    int PbftMessages,
    double MessageSpeedupRatio,
    double FinalityLatencyMs,
    double PbftEstimatedLatencyMs,
    bool SafeNodeVerified,
    bool Committed,
    string CommittedBlockHash,
    string LockedQcHash,
    string HighQcHash
);

public sealed record ConsensusEvent(
    int Step,
    double ElapsedMs,
    string Phase,
    string ActorId,
    string Action,
    string Digest,
    string Severity
);

public sealed record RoundExecutionResult(
    ProtocolInvariant ProtocolInvariant,
    IReadOnlyList<ValidatorState> Validators,
    PacemakerState Pacemaker,
    IReadOnlyList<QuorumCertificate> Phases,
    IReadOnlyList<ThreeChainBlockNode> ThreeChain,
    RoundMetrics Metrics,
    IReadOnlyList<ConsensusEvent> Events
);

public sealed record SignedVoteRecord(
    string ValidatorId,
    string Phase,
    int Height,
    int View,
    string BlockHash,
    string PartialSignature,
    long TimestampMs
);

public sealed record EquivocationFraudProof(
    string EvidenceHash,
    string ValidatorId,
    string Moniker,
    string BlsPublicKey,
    int Height,
    int View,
    string Phase,
    SignedVoteRecord VoteA,
    SignedVoteRecord VoteB,
    bool VerifiedConflict,
    double SlashPercent,
    long PreSlashStake,
    long SlashedStake,
    long PostSlashStake,
    bool Tombstoned
);

public sealed record SlashingSummary(
    int TotalEquivocators,
    double CorrelatedSlashPercent,
    long TotalBurnedStake,
    double BurnedPercentOfGenesis,
    int ActiveValidatorsRemaining,
    int PostSlashMaxFaultsF,
    bool SafetyPreserved,
    bool ForkRiskDetected,
    string AttackType
);

public sealed record ByzantineInjectionResult(
    IReadOnlyList<EquivocationFraudProof> FraudProofs,
    SlashingSummary SlashingSummary,
    RoundExecutionResult PostAttackRound
);

public sealed record QuorumIntersectionProof(
    int ValidatorCount,
    int MaxFaultsF,
    int QuorumThreshold,
    int MinQuorumIntersection,
    int HonestOverlapLowerBound,
    bool IntersectionGuaranteed,
    string Formula
);

public sealed record LatencyScalingPoint(
    int ValidatorCount,
    int MaxFaultsF,
    int QuorumThreshold,
    int HotStuffMessages,
    int PbftMessages,
    double HotStuffLatencyMs,
    double PbftLatencyMs,
    double MessageReductionFactor
);

public sealed record SafetyLivenessPoint(
    int ByzantineCount,
    double ByzantineFraction,
    int PartitionMajorPct,
    int PartitionMinorPct,
    int MajorPartitionHonestNodes,
    bool CanFormQuorum,
    bool SafetyHolds,
    bool LivenessHolds,
    string Regime
);

public sealed record PartitionMatrixResult(
    QuorumIntersectionProof InvariantProof,
    IReadOnlyList<LatencyScalingPoint> LatencyCurve,
    IReadOnlyList<SafetyLivenessPoint> PhaseDiagram,
    double CriticalThresholdFraction,
    double TheoreticalByzantineLimit
);

public sealed record CometBftPubKey(
    [property: JsonPropertyName("type")] string Type,
    [property: JsonPropertyName("value")] string Value
);

public sealed record CometBftValidatorEntry(
    [property: JsonPropertyName("address")] string Address,
    [property: JsonPropertyName("pub_key")] CometBftPubKey PubKey,
    [property: JsonPropertyName("power")] string Power,
    [property: JsonPropertyName("name")] string Name
);

public sealed record CometBftGenesis(
    [property: JsonPropertyName("genesis_time")] string GenesisTime,
    [property: JsonPropertyName("chain_id")] string ChainId,
    [property: JsonPropertyName("initial_height")] string InitialHeight,
    [property: JsonPropertyName("consensus_params")] Dictionary<string, object> ConsensusParams,
    [property: JsonPropertyName("validators")] IReadOnlyList<CometBftValidatorEntry> Validators,
    [property: JsonPropertyName("app_state")] Dictionary<string, object> AppState
);

public sealed record DuplicateVoteEvidenceExport(
    [property: JsonPropertyName("type")] string Type,
    [property: JsonPropertyName("evidence_hash")] string EvidenceHash,
    [property: JsonPropertyName("validator_id")] string ValidatorId,
    [property: JsonPropertyName("validator_power")] long ValidatorPower,
    [property: JsonPropertyName("total_voting_power")] long TotalVotingPower,
    [property: JsonPropertyName("slash_bps")] int SlashBps,
    [property: JsonPropertyName("burned_stake")] long BurnedStake,
    [property: JsonPropertyName("vote_a")] SignedVoteRecord VoteA,
    [property: JsonPropertyName("vote_b")] SignedVoteRecord VoteB
);

public sealed record EvidenceExportBundle(
    string FormatVersion,
    string BundleChecksumSha256,
    CometBftGenesis CometBftGenesis,
    IReadOnlyList<DuplicateVoteEvidenceExport> SlashingEvidenceBundle,
    ProtocolInvariant QuorumInvariant
);

public sealed record HlcTimestamp(
    long PhysicalMs,
    int Logical,
    string NodeId
);

public sealed record HlcMergeRequest(
    HlcTimestamp Local,
    HlcTimestamp Remote,
    long WallNowMs,
    long MaxDriftMs = 60_000L
);

public sealed record HlcMergeResult(
    HlcTimestamp Merged,
    string Compact,
    string CausalDigest,
    string BranchTaken,
    long DriftMs,
    bool StrictlyMonotonicOverLocal,
    bool StrictlyMonotonicOverRemote
);
