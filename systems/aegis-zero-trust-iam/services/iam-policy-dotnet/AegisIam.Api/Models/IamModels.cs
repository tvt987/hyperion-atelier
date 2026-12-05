namespace AegisIam.Api.Models;

public sealed record RelationTuple(
    string Subject,
    string Relation,
    string ObjectId,
    string? Condition = null);

public sealed record CaveatContext(
    bool MtlsVerified = true,
    int SvidTtlMinutes = 15,
    bool PasskeyVerified = true,
    string TrustDomain = "aegis.corp");

public sealed record RebacCheckRequest(
    string Subject,
    string Relation,
    string ObjectId,
    IReadOnlyList<RelationTuple>? AdditionalTuples = null,
    bool ReplaceDefaultTuples = false,
    CaveatContext? Context = null,
    int MaxDepth = 16);

public sealed record ProofStep(
    int StepIndex,
    string RuleType,
    string SourceNode,
    string Relation,
    string TargetNode,
    string Detail);

public sealed record RebacCheckResponse(
    bool Allowed,
    string Subject,
    string Relation,
    string ObjectId,
    int VisitedCount,
    int MaxDepthReached,
    bool CycleDetected,
    int CyclesBroken,
    double EvaluationLatencyUs,
    string DecisionSummary,
    string? DeniedReason,
    IReadOnlyList<ProofStep> ProofTrace);

public sealed record IdentityNode(
    string Id,
    string Label,
    string Tier,
    int Ring,
    string SpiffeId,
    bool IsCrownJewel,
    int CriticalityScore,
    string DefaultAuthMethod,
    string RequiredRelation,
    bool RequiresPasskeyStepUp,
    double EstimatedBreachImpactUsd);

public sealed record TopologyEdge(
    string From,
    string To,
    string Protocol,
    bool MtlsRequired,
    string RequiredRelation,
    bool FlatVpnAllowed);

public sealed record BreachSimulationRequest(
    string CompromisedIdentityId,
    string ArchitectureMode = "zero-trust-spiffe-rebac",
    string AuthMethod = "sms-otp",
    int SvidTtlMinutes = 15,
    bool RequireMtls = true,
    bool EnforceRebac = true,
    bool EnforcePasskeyStepUp = true,
    IReadOnlyList<RelationTuple>? CustomTuples = null);

public sealed record ReachableAsset(
    string NodeId,
    string Label,
    string Tier,
    bool IsCrownJewel,
    int HopDistance,
    IReadOnlyList<string> AttackPath,
    double RiskImpactUsd);

public sealed record BlockedLateralEdge(
    string From,
    string To,
    string PolicyGate,
    string BlockReason,
    int AttemptedHop);

public sealed record ModeBlastMetrics(
    string Mode,
    int TotalInfrastructureAssets,
    int ReachableAssets,
    int TotalCrownJewels,
    int ReachableCrownJewels,
    double ExposureScorePercent,
    double EstimatedBreachCostUsd,
    double MeanContainmentSeconds,
    IReadOnlyList<ReachableAsset> CompromisedNodes,
    IReadOnlyList<BlockedLateralEdge> BlockedEdges);

public sealed record BreachSimulationResponse(
    string CompromisedIdentityId,
    string ActiveArchitectureMode,
    string AuthMethod,
    int SvidTtlMinutes,
    ModeBlastMetrics ActiveMetrics,
    ModeBlastMetrics FlatVpnBaseline,
    ModeBlastMetrics ZeroTrustComparison,
    double TotalAssetReductionPercent,
    double CrownJewelReductionPercent,
    double AvoidedLossUsd,
    double PhishingResistanceScore,
    bool InitialAuthBlockedByPasskey);

public sealed record SvidRotationRequest(
    int ActiveSvidTtlMinutes = 15,
    int StaticKeyTtlDays = 90,
    double AttackerMedianPivotMinutes = 45.0,
    string TrustDomain = "aegis.corp",
    string WorkloadNamespace = "fin",
    string ServiceAccount = "ledger-core");

public sealed record CredentialExposureProfile(
    string ProfileId,
    string Label,
    int TtlMinutes,
    double MeanRemainingExposureMinutes,
    double RotationsPerDay,
    double ExploitationProbabilityPercent,
    double ExposureReductionVsStaticPercent,
    double ReductionFactorVsStatic,
    string RiskTier);

public sealed record AuthMethodPhishingScore(
    string MethodId,
    string Label,
    string NistAalLevel,
    double PhishingResistanceScore,
    double AitmProxyResistancePercent,
    double CredentialStuffingResistancePercent,
    double SimSwapResistancePercent,
    bool CryptographicOriginBound,
    string CryptographicMechanism);

public sealed record SvidBundleMetadata(
    string SpiffeId,
    string TrustDomain,
    string SignatureAlgorithm,
    int X509TtlSeconds,
    int RenewalTriggerSeconds,
    int JwtSvidTtlSeconds,
    string AttestationPlugin,
    string SerialFingerprint);

public sealed record SvidRotationResponse(
    string TrustDomain,
    int ActiveSvidTtlMinutes,
    double ActiveReductionFactorVsStatic,
    double ActiveExposureReductionPercent,
    double ActiveExploitationProbabilityPercent,
    double StaticExploitationProbabilityPercent,
    SvidBundleMetadata SampleSvid,
    IReadOnlyList<CredentialExposureProfile> ExposureProfiles,
    IReadOnlyList<AuthMethodPhishingScore> AuthMethodComparison);

public sealed record PolicyExportRequest(
    string TrustDomain = "aegis.corp",
    int MaxSvidTtlMinutes = 15,
    bool RequireFido2ForCrownJewels = true,
    bool EnforceMtls = true,
    IReadOnlyList<RelationTuple>? AdditionalTuples = null);

public sealed record PolicyExportResponse(
    string TrustDomain,
    int MaxSvidTtlMinutes,
    int TupleCount,
    string OpenFgaDsl,
    string OpaRegoV1,
    string SpiffeTrustBundleJson);

public sealed record HealthResponse(
    string Service,
    string Version,
    string Status,
    string Architecture,
    int TotalTopologyNodes,
    int InfrastructureAssetCount,
    int CrownJewelCount,
    int DefaultRebacTupleCount,
    IReadOnlyList<string> Endpoints);

public sealed record PolicyRule(
    string Id,
    string Description,
    string Effect,
    string SubjectPattern,
    string Action,
    string ResourcePattern,
    bool RequireMtls = false,
    int? MaxSvidTtlMinutes = null,
    bool RequirePasskeyAal3 = false,
    int? MinTrustLevel = null);

public sealed record PolicyEvaluationRequest(
    string Subject,
    IReadOnlyList<string>? Groups,
    string Action,
    string Resource,
    bool MtlsVerified,
    int SvidTtlMinutes,
    bool PasskeyVerified,
    int TrustLevel,
    bool RebacAllowed,
    bool RequireRebac = true,
    IReadOnlyList<PolicyRule>? Rules = null);

public sealed record PolicyEvaluationResponse(
    string Effect,
    string PrecedenceOutcome,
    string? WinningRuleId,
    IReadOnlyList<string> MatchedDenyRules,
    IReadOnlyList<string> MatchedAllowRules,
    IReadOnlyList<string> FailedAbacConstraints,
    string Summary);

public sealed record SvidChainVerificationRequest(
    string SpiffeId,
    string ExpectedTrustDomain,
    long IssuedAtEpochSec,
    long ExpiresAtEpochSec,
    long NowEpochSec,
    int MaxAllowedTtlMinutes,
    IReadOnlyList<string> ChainCertTrustAnchors,
    string PinnedRootAnchor,
    string SerialNumber,
    IReadOnlyList<string>? RevokedSerials = null);

public sealed record SvidChainVerificationResponse(
    bool Valid,
    string ReasonCode,
    string? TrustDomain,
    string? WorkloadNamespace,
    string? ServiceAccount,
    double TtlMinutes,
    long RemainingSeconds,
    bool NeedsRotation,
    int ChainDepth);
