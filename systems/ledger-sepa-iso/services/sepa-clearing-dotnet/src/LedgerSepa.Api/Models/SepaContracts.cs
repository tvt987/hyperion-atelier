namespace LedgerSepa.Api.Models;

public sealed record EuroBankParticipant(
    string Bic,
    string Name,
    string City,
    string CountryCode,
    string BankCode,
    string SampleIban,
    decimal PrefundedTipsLiquidityEur,
    bool IsShellEntity = false
);

public sealed record IbanValidationResult(
    bool IsValid,
    string NormalizedIban,
    string FormattedIban,
    string CountryCode,
    string CheckDigits,
    int ExpectedLength,
    int ActualLength,
    int Mod97Remainder,
    string? ErrorCode,
    string? ErrorMessage
);

public sealed record BicValidationResult(
    bool IsValid,
    string NormalizedBic,
    string BankCode,
    string CountryCode,
    string LocationCode,
    string BranchCode,
    string? ResolvedBankName,
    string? ErrorCode
);

public sealed record ClearPaymentRequest(
    string? MessageId,
    string? EndToEndId,
    string DebtorName,
    string DebtorIban,
    string DebtorBic,
    string CreditorName,
    string CreditorIban,
    string CreditorBic,
    decimal AmountEur,
    string Currency = "EUR",
    string RemittanceInfo = "SEPA Instant Commercial Settlement",
    double NetworkLoadFactor = 1.0,
    bool EnforceSctInstLimit = true,
    decimal? AvailableLiquidityEur = null
);

public sealed record LatencyStage(
    string StageKey,
    string Label,
    double DurationMs,
    double CumulativeMs,
    string Status
);

public sealed record ClearPaymentResponse(
    string MessageId,
    string EndToEndId,
    string TransactionId,
    string Pacs002Status,
    string? IsoReasonCode,
    string? IsoReasonDescription,
    decimal AmountEur,
    string Currency,
    double TotalLatencyMs,
    double TargetSlaMs,
    double HardEpcLimitMs,
    bool MeetsTargetSla,
    bool MeetsHardEpcLimit,
    IbanValidationResult DebtorIbanCheck,
    IbanValidationResult CreditorIbanCheck,
    BicValidationResult DebtorBicCheck,
    BicValidationResult CreditorBicCheck,
    double InlineAmlScore,
    string AmlTier,
    IReadOnlyList<SanctionsMatch> WatchlistHits,
    IReadOnlyList<LatencyStage> LatencyWaterfall,
    string SettledTimestampUtc
);

public sealed record GraphTransferEdge(
    string TxId,
    string DebtorIban,
    string DebtorBic,
    string DebtorName,
    string CreditorIban,
    string CreditorBic,
    string CreditorName,
    decimal AmountEur,
    int TimestampOffsetSeconds
);

public sealed record ScreenAmlRequest(
    IReadOnlyList<GraphTransferEdge> Transfers,
    double FuzzyMatchThreshold = 0.80,
    decimal SmurfingThresholdEur = 10000.00m,
    bool AutoQuarantine = true
);

public sealed record SanctionsMatch(
    string InputName,
    string MatchedEntity,
    string WatchlistSource,
    string ProgramCode,
    double JaroWinklerScore,
    double LevenshteinScore,
    double CompositeScore,
    bool IsHit
);

public sealed record LayeringCycleFinding(
    string RingId,
    IReadOnlyList<string> AccountPath,
    IReadOnlyList<string> BicPath,
    int HopCount,
    decimal CycleVolumeEur,
    double RetentionRatio,
    int ElapsedSeconds,
    double SeverityScore,
    string IsoReasonCode = "RR04"
);

public sealed record SmurfingBurstFinding(
    string BurstId,
    string TargetIban,
    string TargetName,
    int SplitCount,
    decimal AggregateAmountEur,
    decimal AverageTicketEur,
    int WindowSeconds,
    IReadOnlyList<string> SourceIbans,
    double SeverityScore
);

public sealed record ScreenAmlResponse(
    int EvaluatedTransfers,
    double CompositeRiskScore,
    string RiskTier,
    bool QuarantineActivated,
    IReadOnlyList<SanctionsMatch> SanctionsHits,
    IReadOnlyList<LayeringCycleFinding> LayeringCycles,
    IReadOnlyList<SmurfingBurstFinding> SmurfingBursts,
    IReadOnlyList<string> QuarantinedIbans,
    IReadOnlyList<string> QuarantinedTxIds,
    double ProcessingMs,
    string? IsoReasonCode = null
);

public sealed record NettingObligation(
    string PaymentId,
    string DebtorBic,
    string CreditorBic,
    decimal AmountEur
);

public sealed record NetLiquidityRequest(
    IReadOnlyList<NettingObligation> Obligations
);

public sealed record BankNetPosition(
    string Bic,
    string BankName,
    string CountryCode,
    decimal GrossOutflowEur,
    decimal GrossInflowEur,
    decimal BilateralNetOutflowEur,
    decimal MultilateralNetPositionEur,
    decimal MultilateralLiquidityNeededEur,
    decimal LiquidityFreedEur,
    double LiquiditySavingsPct,
    string SettlementRole
);

public sealed record OffsettingLoop(
    IReadOnlyList<string> BankCycle,
    decimal EliminatedFlowEur
);

public sealed record NetLiquidityResponse(
    int ObligationCount,
    int ActiveBankCount,
    decimal GrossLiquidityRequiredEur,
    decimal BilateralNetLiquidityRequiredEur,
    decimal MultilateralNetLiquidityRequiredEur,
    decimal LiquiditySavedVsGrossEur,
    double MultilateralSavingsPct,
    double BilateralSavingsPct,
    decimal ZeroSumInvariantResidualEur,
    bool ZeroSumVerified,
    IReadOnlyList<BankNetPosition> BankPositions,
    IReadOnlyList<OffsettingLoop> EliminatedLoops
);

public sealed record ExportIsoXmlRequest(
    string? MessageId,
    string? StatementId,
    string AccountOwnerBic,
    string AccountOwnerIban,
    decimal OpeningBalanceEur,
    IReadOnlyList<ClearPaymentRequest> Payments
);

public sealed record ExportIsoXmlResponse(
    string Pacs008MessageId,
    string Camt053StatementId,
    string Pacs008Schema,
    string Camt053Schema,
    int TransactionCount,
    decimal ControlSumEur,
    decimal OpeningBalanceEur,
    decimal ClosingBalanceEur,
    string Pacs008Xml,
    string Camt053Xml,
    string Pacs008Sha256,
    string GeneratedAtUtc
);

public sealed record HealthResponse(
    string Service,
    string Version,
    string Status,
    string Scheme,
    double TargetSlaMs,
    double HardEpcLimitMs,
    int RegisteredEuroBanks,
    string TimestampUtc
);
