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
    double RingBusBwGbs,
    double TreeBusBwGbs,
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
    string RecommendedAlgorithm,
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
    bool OverlapCommEnabled = true
);

public sealed record ParallelismMfuResponse(
    int TotalGpus,
    double ModelParamsBillions,
    int TensorParallel,
    int PipelineParallel,
    int DataParallel,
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
    double MessageSizeMb = 256.0
);

public sealed record ExportNcclResponse(
    string SanitizedClusterName,
    string RecommendedNcclAlgo,
    string NcclEnvContent,
    string SlurmSbatchScript,
    string TopologyManifestJson,
    int NodeCount,
    int GpusPerNode
);

public sealed record ValidationErrorResponse(
    string Code,
    string Message,
    string Field
);
