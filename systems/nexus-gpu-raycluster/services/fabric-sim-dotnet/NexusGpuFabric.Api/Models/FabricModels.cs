namespace NexusGpuFabric.Api.Models;

public sealed record HealthResponse(
    string Service,
    string Status,
    string Version,
    string Runtime,
    string TimestampUtc,
    IReadOnlyList<string> SupportedInterconnects,
    IReadOnlyList<string> SupportedNvlinkDomains
);

public sealed record AllReduceRequest(
    int GpuCount = 512,
    double MessageSizeMb = 256.0,
    string Interconnect = "IB_XDR_800",
    string NvlinkDomain = "NVLINK5_NVL72",
    bool RailOptimized = true,
    double EcnCongestionRatio = 0.05
);

public sealed record ScaleSweepPoint(
    int GpuCount,
    double RingLatencyMs,
    double TreeLatencyMs,
    double HierarchicalLatencyMs,
    double RingBusBwGbs,
    double TreeBusBwGbs,
    double HierarchicalBusBwGbs,
    string Winner
);

public sealed record AllReduceResponse(
    int GpuCount,
    int DomainSize,
    int EffectiveDomainCount,
    double MessageSizeMb,
    string Interconnect,
    string NvlinkDomain,
    bool RailOptimized,
    double NvlinkBidirectionalGbs,
    double EffectiveInterNodeRailGbs,
    double RingLatencyTermMs,
    double RingBandwidthTermMs,
    double RingTotalLatencyMs,
    double RingAlgoBwGbs,
    double RingBusBwGbs,
    double TreeLatencyTermMs,
    double TreeBandwidthTermMs,
    double TreeTotalLatencyMs,
    double TreeAlgoBwGbs,
    double TreeBusBwGbs,
    double HierarchicalLatencyTermMs,
    double HierarchicalBandwidthTermMs,
    double HierarchicalTotalLatencyMs,
    double HierarchicalAlgoBwGbs,
    double HierarchicalBusBwGbs,
    string RecommendedAlgorithm,
    string OptimalWithNvlsAlgorithm,
    double SpeedupPct,
    IReadOnlyList<ScaleSweepPoint> ScaleCurve
);

public sealed record ParallelismMfuRequest(
    double ModelParamsBillions = 405.0,
    int TensorParallel = 8,
    int PipelineParallel = 8,
    int DataParallel = 8,
    int MicroBatchCount = 64,
    int SeqLength = 8192,
    double GlobalBatchTokensM = 16.0,
    string Interconnect = "IB_XDR_800",
    string NvlinkDomain = "NVLINK5_NVL72",
    bool RailOptimized = true,
    bool Fp8Enabled = false,
    bool OverlapCommEnabled = true,
    int ContextParallel = 1,
    double MoeActiveRatio = 1.0
);

public sealed record ParallelismMfuResponse(
    int TotalGpus,
    double ModelParamsBillions,
    double ActiveParamsBillions,
    int TensorParallel,
    int PipelineParallel,
    int DataParallel,
    int ContextParallel,
    double GpuPeakTflops,
    double AchievedTflopsPerGpu,
    double MfuPct,
    double TokensPerSec,
    double StepTimeMs,
    double KernelComputeMs,
    double PpBubbleMs,
    double PpBubbleRatioPct,
    double TpExposedCommMs,
    double PpP2pMs,
    double DpExposedCommMs,
    double CpExposedCommMs,
    double CommOverheadPct,
    bool TpCrossesNvlinkDomain,
    double VramPerGpuGb,
    double HbmCapacityGb,
    bool VramFitsHbm,
    string BottleneckDiagnosis
);

public sealed record StragglerEttrRequest(
    int GpuCount = 1024,
    double BaseStepTimeMs = 850.0,
    double StragglerSeverityPct = 45.0,
    double OpticalFlapRatePerHour = 0.4,
    double MtbfHoursPerGpu = 4500.0,
    double CheckpointIntervalMin = 30.0,
    string CheckpointMode = "ASYNC_IN_MEMORY",
    bool AutoFailoverEnabled = true
);

public sealed record EttrCurvePoint(
    double CheckpointIntervalMin,
    double AsyncInMemoryEttrPct,
    double SyncNfsEttrPct
);

public sealed record StragglerEttrResponse(
    int GpuCount,
    double BaseStepTimeMs,
    double EffectiveStepTimeMs,
    double EffectiveStragglerPenaltyPct,
    double FlapStallOverheadPct,
    double TailAmplificationRatio,
    double ClusterMtbfHours,
    double CheckpointIntervalMin,
    double OptimalCheckpointMin,
    double CkptWriteStallMin,
    double RecoveryDowntimeMin,
    double WastedRollbackMin,
    double RawAvailabilityPct,
    double GoodputEttrPct,
    double BaselineNoFailoverEttrPct,
    double EttrGainFromFailoverPct,
    string CheckpointMode,
    bool AutoFailoverEnabled,
    string HealthTier,
    IReadOnlyList<EttrCurvePoint> EttrCurve
);

public sealed record PolicyAbRequest(
    int GpuCount = 1024,
    double BaseStepTimeMs = 850.0,
    double StragglerSeverityPct = 45.0,
    double OpticalFlapRatePerHour = 0.4,
    double MtbfHoursPerGpu = 4500.0,
    double CheckpointIntervalMin = 30.0,
    string CheckpointMode = "ASYNC_IN_MEMORY",
    double GpuHourlyRateUsd = 3.85,
    double NominalMfuPct = 52.0
);

public sealed record PolicyAbResponse(
    StragglerEttrResponse StaticBarrier,
    StragglerEttrResponse AutoFailover,
    double EttrDeltaPct,
    double EffectiveMfuStaticPct,
    double EffectiveMfuFailoverPct,
    double MfuDeltaPct,
    double SavedGpuHoursPerDay,
    double SavedUsdPerDay,
    double RecoverySpeedupRatio
);

public sealed record FinOpsFrontierRequest(
    double ModelParamsBillions = 405.0,
    int TensorParallel = 8,
    int PipelineParallel = 8,
    int DataParallel = 8,
    int ContextParallel = 1,
    double MoeActiveRatio = 1.0,
    int MicroBatchCount = 64,
    int SeqLength = 8192,
    double GlobalBatchTokensM = 16.0,
    double TargetTokensTrillions = 15.0,
    double GpuHourlyRateUsd = 3.85,
    double PowerCostPerKwhUsd = 0.095,
    double Pue = 1.12,
    string Interconnect = "IB_XDR_800",
    string NvlinkDomain = "NVLINK5_NVL72",
    bool RailOptimized = true,
    bool Fp8Enabled = true,
    bool OverlapCommEnabled = true,
    double StragglerSeverityPct = 45.0,
    double OpticalFlapRatePerHour = 0.4,
    double MtbfHoursPerGpu = 4500.0,
    double CheckpointIntervalMin = 30.0,
    string CheckpointMode = "ASYNC_IN_MEMORY",
    bool AutoFailoverEnabled = true
);

public sealed record FinOpsFrontierPoint(
    string Id,
    string Label,
    string Interconnect,
    string NvlinkDomain,
    bool Fp8Enabled,
    bool AutoFailoverEnabled,
    double CostPerMillionTokensUsd,
    double EffectiveTokensPerSec,
    double GoodputEttrPct,
    double MfuPct,
    double ClusterHourlyTotalUsd,
    bool VramFitsHbm,
    bool IsParetoOptimal
);

public sealed record FinOpsFrontierResponse(
    int TotalGpus,
    double EffectiveTokensPerSec,
    double ClusterPowerKw,
    double ClusterHourlyComputeUsd,
    double ClusterHourlyPowerUsd,
    double ClusterHourlyTotalUsd,
    double EffectiveHourlyUsdPerGpu,
    double CostPerMillionTokensUsd,
    double IdealCostPerMillionTokensUsd,
    double StragglerWastePct,
    double StragglerWasteUsdPerHour,
    double StragglerWasteUsdPerDay,
    double TotalRunHours,
    double TotalRunDays,
    double TotalRunCostUsd,
    double GoodputEttrPct,
    double MfuPct,
    bool VramFitsHbm,
    IReadOnlyList<FinOpsFrontierPoint> FrontierPoints
);

public sealed record StepReplayRequest(
    int Seed = 42,
    int Step = 250,
    double BaseStepTimeMs = 850.0,
    int CheckpointIntervalSteps = 100,
    bool AutoFailoverEnabled = false,
    string CollectiveAlgo = "RING",
    string Interconnect = "IB_XDR_800",
    string NvlinkDomain = "NVLINK5_NVL72",
    IReadOnlyDictionary<string, string>? InjectedFaults = null,
    IReadOnlyDictionary<string, bool>? InjectedLinkFlaps = null
);

public sealed record GpuBladeTelemetry(
    string Id,
    int RackIndex,
    int BladeIndex,
    int GlobalIndex,
    string RackLabel,
    string BladeLabel,
    double JunctionTempC,
    double CoolantInletC,
    double CoolantDeltaTC,
    double HbmUsedGb,
    double HbmCapacityGb,
    int NvlinkLanesActive,
    double NvlinkBandwidthGbs,
    int PowerWatts,
    string Fault,
    bool IsHotSpare,
    bool IsDrained,
    double SlowdownPct
);

public sealed record OpticLinkTelemetry(
    string Id,
    string Label,
    int FromRack,
    int ToRack,
    int SpineIndex,
    double LineRateGbs,
    double EffectiveGbs,
    int BerExponent,
    string Status,
    int FlapCount
);

public sealed record RackSummaryTelemetry(
    int RackIndex,
    string RackId,
    double MaxTempC,
    double AvgTempC,
    double TotalPowerKw,
    double CoolantFlowLpm,
    int ActiveFaults,
    int DrainedBlades,
    string Status
);

public sealed record ReplayEventMarker(
    int Step,
    string TargetId,
    string Fault,
    string Severity,
    string Summary
);

public sealed record StepReplaySnapshot(
    int Seed,
    int Step,
    double EffectiveStepTimeMs,
    double BarrierStallMs,
    int ActiveFaultCount,
    int ActiveFlapLinkCount,
    double EffectiveStragglerSeverityPct,
    double EffectiveFlapRatePerHour,
    int LastCheckpointStep,
    int RollbackStepsLost,
    bool HotSpareActive,
    double MaxJunctionTempC,
    double AvgJunctionTempC,
    double TotalClusterPowerKw,
    IReadOnlyList<GpuBladeTelemetry> Blades,
    IReadOnlyList<RackSummaryTelemetry> Racks,
    IReadOnlyList<OpticLinkTelemetry> OpticLinks,
    IReadOnlyList<ReplayEventMarker> Events
);

public sealed record ExportNcclRequest(
    string ClusterName = "nexus-nvl72-superpod",
    int GpuCount = 512,
    int TensorParallel = 8,
    int PipelineParallel = 8,
    int DataParallel = 8,
    string Interconnect = "IB_XDR_800",
    string NvlinkDomain = "NVLINK5_NVL72",
    bool RailOptimized = true,
    string CheckpointMode = "ASYNC_IN_MEMORY",
    bool AutoFailoverEnabled = true,
    double MessageSizeMb = 256.0,
    int ContextParallel = 1
);

public sealed record ExportNcclResponse(
    string SanitizedClusterName,
    string RecommendedNcclAlgo,
    string NcclEnvContent,
    string SlurmSbatchScript,
    string VolcanoJobYaml,
    string TopologyManifestJson,
    string AuditReportMarkdown,
    int NodeCount,
    int GpusPerNode
);

public sealed record ValidationErrorResponse(
    string Code,
    string Message,
    string Field
);
