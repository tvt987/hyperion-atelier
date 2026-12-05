namespace ForgeK8s.Api.Models;

public enum ScoringStrategy
{
    MostAllocated,
    LeastAllocated
}

public enum GpuArchitecture
{
    H100_80GB,
    B200_192GB
}

public enum MigProfile
{
    None,
    Mig1g10gb,
    Mig3g40gb
}

public enum CapacityType
{
    OnDemand,
    Spot
}

public enum NodePowerState
{
    Active,
    Draining,
    PoweredDown
}

public sealed record TaintSpec(
    string Key,
    string Value,
    string Effect = "NoSchedule"
);

public sealed record TolerationSpec(
    string Key,
    string Value,
    string Operator = "Equal",
    string Effect = "NoSchedule"
);

public sealed record TopologySpreadSpec(
    string TopologyKey,
    int MaxSkew,
    string WhenUnsatisfiable = "ScheduleAnyway"
);

public sealed record GpuSlotState(
    int SlotIndex,
    string Mode,
    int UsedSlices,
    int MaxSlices,
    IReadOnlyList<string> PodIds
);

public sealed record ClusterNodeSpec(
    string NodeId,
    string RackId,
    string Zone,
    string NvLinkDomain,
    GpuArchitecture GpuArch,
    int TotalGpus,
    int GpuVramGiB,
    int NvLinkBandwidthGBps,
    int TotalCpuCores,
    int TotalRamGiB,
    string InstanceType,
    double OnDemandHourlyUsd,
    double SpotHourlyUsd,
    CapacityType CapacityType,
    IReadOnlyList<TaintSpec> Taints
);

public sealed record WorkloadPodSpec(
    string PodId,
    string WorkloadName,
    string Namespace,
    string? PodGroupName,
    int Priority,
    int CpuCores,
    int RamGiB,
    int GpuCount,
    MigProfile MigProfile,
    GpuArchitecture RequiredGpuArch,
    bool RequireNvLinkDomain,
    bool SpotEligible,
    IReadOnlyList<TolerationSpec> Tolerations,
    TopologySpreadSpec? TopologySpread = null
);

public sealed record PluginScoreBreakdown(
    string NodeId,
    double NodeResourcesFitScore,
    double NvLinkLocalityScore,
    double TopologySpreadScore,
    double MigPackingScore,
    double WeightedTotalScore
);

public sealed record FilterRejection(
    string NodeId,
    string PluginName,
    string Reason
);

public sealed record PodPlacementDecision(
    string PodId,
    string WorkloadName,
    string? PodGroupName,
    bool Scheduled,
    string? AssignedNodeId,
    string? AssignedNvLinkDomain,
    IReadOnlyList<int> AssignedGpuSlots,
    MigProfile MigProfile,
    double WinningScore,
    string Reason,
    IReadOnlyList<FilterRejection> FilterRejections,
    IReadOnlyList<PluginScoreBreakdown> CandidateScores
);

public sealed record NodeAllocationSnapshot(
    string NodeId,
    string RackId,
    string Zone,
    string NvLinkDomain,
    GpuArchitecture GpuArch,
    string InstanceType,
    CapacityType CapacityType,
    NodePowerState PowerState,
    int TotalCpuCores,
    int UsedCpuCores,
    int TotalRamGiB,
    int UsedRamGiB,
    int TotalGpus,
    double EffectiveUsedGpus,
    int AllocatedPhysicalGpus,
    double CpuUtilizationPct,
    double RamUtilizationPct,
    double GpuUtilizationPct,
    double HourlyCostUsd,
    IReadOnlyList<string> AssignedPodIds,
    IReadOnlyList<GpuSlotState> GpuSlots
);

public sealed record ClusterMetricsSummary(
    int ActiveNodes,
    int PoweredDownNodes,
    int TotalNodes,
    int ScheduledPods,
    int PendingPods,
    double ClusterCpuUtilizationPct,
    double ClusterRamUtilizationPct,
    double ClusterGpuUtilizationPct,
    double FragmentationIndex,
    double NvLinkLocalityPct,
    double TotalHourlyCostUsd,
    double ProjectedMonthlyCostUsd,
    int SpotNodeCount,
    int OnDemandNodeCount
);

public sealed record ScheduleWorkloadRequest(
    string? ScenarioId,
    ScoringStrategy Strategy = ScoringStrategy.MostAllocated,
    bool EnableGangScheduling = true,
    bool EnableMigPacking = true,
    bool EnforceNvLinkTopology = true,
    IReadOnlyList<ClusterNodeSpec>? CustomNodes = null,
    IReadOnlyList<WorkloadPodSpec>? CustomPods = null
);

public sealed record ScheduleWorkloadResponse(
    string ScenarioId,
    ScoringStrategy Strategy,
    bool GangSchedulingEnabled,
    bool MigPackingEnabled,
    IReadOnlyList<PodPlacementDecision> Placements,
    IReadOnlyList<NodeAllocationSnapshot> Nodes,
    ClusterMetricsSummary Summary
);

public sealed record ConsolidationAction(
    string ActionType,
    string TargetId,
    string? FromNodeId,
    string? ToNodeId,
    string Reason,
    double HourlySavingsUsd
);

public sealed record ConsolidateClusterRequest(
    string? ScenarioId,
    bool EnableSpotRightSizing = true,
    bool EnforceNvLinkTopology = true,
    double UnderutilizedGpuThresholdPct = 65.0,
    IReadOnlyList<ClusterNodeSpec>? CustomNodes = null,
    IReadOnlyList<WorkloadPodSpec>? CustomPods = null
);

public sealed record ConsolidateClusterResponse(
    string ScenarioId,
    ScheduleWorkloadResponse BeforeFragmented,
    ScheduleWorkloadResponse AfterConsolidated,
    IReadOnlyList<ConsolidationAction> Actions,
    int NodesPoweredDown,
    int PodsEvictedAndRepacked,
    int NodesConvertedToSpot,
    double HourlySavingsUsd,
    double CostSavingsPct,
    double MonthlySavingsUsd,
    double AnnualSavingsUsd,
    double GpuUtilizationGainPct,
    double FragmentationReductionPct
);

public sealed record GangJobSpec(
    string PodGroupName,
    string ModelName,
    int MinMember,
    int GpusPerPod,
    int CpuPerPod,
    int RamGiBPerPod,
    int Priority,
    GpuArchitecture GpuArch,
    bool RequireNvLink
);

public sealed record GangJobOutcome(
    string PodGroupName,
    string ModelName,
    int MinMember,
    int ScheduledMembers,
    string Status,
    int WastedDeadlockedGpus,
    double AllReduceEfficiencyPct,
    IReadOnlyList<string> AssignedNodes
);

public sealed record GangSimulationModeResult(
    string Mode,
    int AdmittedGangs,
    int DeadlockedGangs,
    int QueuedGangs,
    int PreemptedPods,
    int ProductiveGpus,
    int DeadlockedWastedGpus,
    double EffectiveClusterGoodputPct,
    IReadOnlyList<GangJobOutcome> JobOutcomes,
    IReadOnlyList<string> TimelineEvents
);

public sealed record GangDeadlockCompareRequest(
    string? ScenarioId,
    int AvailableH100Nodes = 4,
    bool AllowPreemption = true,
    IReadOnlyList<GangJobSpec>? CustomGangs = null
);

public sealed record GangDeadlockCompareResponse(
    string ScenarioId,
    int TotalClusterGpus,
    GangSimulationModeResult NaivePodByPod,
    GangSimulationModeResult AtomicGangScheduler,
    int DeadlocksEliminated,
    int WastedGpusRecovered,
    double GoodputGainPct
);

public sealed record ExportManifestsRequest(
    string? ScenarioId,
    string Namespace = "ml-training",
    string PodGroupName = "llama3-70b-fsdp-gang",
    int MinMember = 2,
    int GpusPerPod = 8,
    GpuArchitecture GpuArch = GpuArchitecture.H100_80GB,
    MigProfile InferenceMigProfile = MigProfile.Mig1g10gb,
    ScoringStrategy ScoringStrategy = ScoringStrategy.MostAllocated,
    bool EnableSpotConsolidation = true,
    int ConsolidateAfterSeconds = 30
);

public sealed record ManifestDocumentSummary(
    string ApiVersion,
    string Kind,
    string Name,
    string Namespace
);

public sealed record ExportManifestsResponse(
    string ScenarioId,
    string GeneratedAtUtc,
    IReadOnlyList<ManifestDocumentSummary> Documents,
    string CombinedYaml
);

public sealed record PodDisruptionBudgetSpec(
    string PdbName,
    string WorkloadName,
    int? MinAvailable = null,
    int? MaxUnavailable = null
);

public sealed record PdbEvaluationItem(
    string PdbName,
    string WorkloadName,
    int TotalReplicas,
    int CurrentHealthy,
    int EvictingOnNode,
    int EffectiveMinAvailable,
    int DisruptionsAllowed,
    int RemainingHealthyAfterDrain,
    bool QuorumSatisfied,
    string Reason
);

public sealed record PodMigrationRoute(
    string PodId,
    string WorkloadName,
    string FromNodeId,
    string? ToNodeId,
    int GpuCount,
    MigProfile MigProfile,
    bool Rescheduled,
    string Reason
);

public sealed record ClusterStrandingMetrics(
    int OccupiedNodes,
    int TotalOccupiedGpuCapacity,
    int AllocatedPhysicalGpus,
    double EffectiveUsedGpus,
    double StrandedGpuCapacity,
    double MigPackingWasteGpus,
    double ClusterUtilizationPct,
    double StrandingRatio
);

public sealed record EvaluateNodeDrainRequest(
    string? ScenarioId,
    string TargetNodeId,
    ScoringStrategy Strategy = ScoringStrategy.MostAllocated,
    bool EnableGangScheduling = true,
    bool EnableMigPacking = true,
    bool EnforceNvLinkTopology = true,
    IReadOnlyList<PodDisruptionBudgetSpec>? Pdbs = null,
    IReadOnlyList<ClusterNodeSpec>? CustomNodes = null,
    IReadOnlyList<WorkloadPodSpec>? CustomPods = null
);

public sealed record EvaluateNodeDrainResponse(
    string ScenarioId,
    string TargetNodeId,
    bool DrainAllowed,
    int PodsOnTargetNode,
    int EvictedAndRescheduled,
    int PdbBlockedPods,
    int CapacityStrandedPods,
    IReadOnlyList<PdbEvaluationItem> PdbChecks,
    IReadOnlyList<PodMigrationRoute> MigrationRoutes,
    ClusterStrandingMetrics BeforeStranding,
    ClusterStrandingMetrics AfterStranding,
    string SummaryReason
);

public sealed record HealthResponse(
    string Service,
    string Version,
    string Status,
    string Runtime,
    IReadOnlyList<string> SchedulerPlugins,
    IReadOnlyList<string> SupportedGpuProfiles,
    IReadOnlyList<string> SupportedMigProfiles,
    IReadOnlyList<string> Scenarios
);
