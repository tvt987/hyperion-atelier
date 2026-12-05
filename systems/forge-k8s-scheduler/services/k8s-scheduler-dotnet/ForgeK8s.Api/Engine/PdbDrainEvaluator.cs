using ForgeK8s.Api.Models;

namespace ForgeK8s.Api.Engine;

public sealed class PdbDrainEvaluator
{
    private readonly KubeSchedulerEngine _scheduler;

    public PdbDrainEvaluator(KubeSchedulerEngine scheduler)
    {
        _scheduler = scheduler;
    }

    public static IReadOnlyList<PodDisruptionBudgetSpec> CreateDefaultPdbs() =>
    [
        new("pdb-llama3-fsdp", "llama3-70b-fsdp", MinAvailable: 2, MaxUnavailable: null),
        new("pdb-vllm-qwen-ha", "vllm-qwen-72b", MinAvailable: 1, MaxUnavailable: null),
        new("pdb-bge-m3-embed", "bge-m3-embed", MinAvailable: null, MaxUnavailable: 6),
        new("pdb-qwen2-vl-7b", "qwen2-vl-7b", MinAvailable: null, MaxUnavailable: 2),
        new("pdb-deepseek-fp4", "deepseek-r1-fp4", MinAvailable: 2, MaxUnavailable: null),
        new("pdb-rlhf-reward", "rlhf-reward-v2", MinAvailable: 0, MaxUnavailable: 1),
        new("pdb-mixtral-train", "mixtral-8x22b-train", MinAvailable: 2, MaxUnavailable: null),
        new("pdb-blackwell-405b", "frontier-405b-fp4", MinAvailable: 1, MaxUnavailable: null)
    ];

    public static ClusterStrandingMetrics ComputeStrandingMetrics(IReadOnlyList<NodeAllocationSnapshot> nodes)
    {
        var activeNodes = nodes.Where(n => n.PowerState == NodePowerState.Active).ToList();
        var occupied = activeNodes.Where(n => n.AllocatedPhysicalGpus > 0).ToList();

        var totalActiveCap = Math.Max(1, activeNodes.Sum(n => n.TotalGpus));
        var totalOccupiedCap = occupied.Sum(n => n.TotalGpus);
        var allocatedPhys = occupied.Sum(n => n.AllocatedPhysicalGpus);
        var effectiveUsed = Math.Round(occupied.Sum(n => n.EffectiveUsedGpus), 4);
        var strandedCap = Math.Round(
            occupied.Sum(n => Math.Max(0.0, n.TotalGpus - n.EffectiveUsedGpus)),
            4);
        var migWaste = Math.Round(
            occupied.Sum(n => Math.Max(0.0, n.AllocatedPhysicalGpus - n.EffectiveUsedGpus)),
            4);
        var clusterUtilPct = Math.Round(effectiveUsed / totalActiveCap * 100.0, 2);
        var strandingRatio = totalOccupiedCap > 0
            ? Math.Round(Math.Clamp(strandedCap / totalOccupiedCap, 0.0, 1.0), 4)
            : 0.0;

        return new ClusterStrandingMetrics(
            OccupiedNodes: occupied.Count,
            TotalOccupiedGpuCapacity: totalOccupiedCap,
            AllocatedPhysicalGpus: allocatedPhys,
            EffectiveUsedGpus: effectiveUsed,
            StrandedGpuCapacity: strandedCap,
            MigPackingWasteGpus: migWaste,
            ClusterUtilizationPct: clusterUtilPct,
            StrandingRatio: strandingRatio
        );
    }

    public EvaluateNodeDrainResponse Evaluate(EvaluateNodeDrainRequest request)
    {
        var scenarioId = string.IsNullOrWhiteSpace(request.ScenarioId)
            ? GpuClusterTemplates.DefaultScenarioId
            : request.ScenarioId.Trim().ToLowerInvariant();

        var nodeSpecs = request.CustomNodes is { Count: > 0 }
            ? request.CustomNodes
            : GpuClusterTemplates.CreateDefaultClusterNodes();

        var pods = request.CustomPods is { Count: > 0 }
            ? request.CustomPods
            : GpuClusterTemplates.CreateScenarioWorkloads(scenarioId);

        var schedReq = new ScheduleWorkloadRequest(
            ScenarioId: scenarioId,
            Strategy: request.Strategy,
            EnableGangScheduling: request.EnableGangScheduling,
            EnableMigPacking: request.EnableMigPacking,
            EnforceNvLinkTopology: request.EnforceNvLinkTopology,
            CustomNodes: nodeSpecs,
            CustomPods: pods
        );

        var beforeSchedule = _scheduler.Schedule(schedReq);
        var beforeStranding = ComputeStrandingMetrics(beforeSchedule.Nodes);

        var targetNode = beforeSchedule.Nodes.FirstOrDefault(n =>
            string.Equals(n.NodeId, request.TargetNodeId, StringComparison.OrdinalIgnoreCase));

        if (targetNode is null || targetNode.AssignedPodIds.Count == 0)
        {
            return new EvaluateNodeDrainResponse(
                ScenarioId: scenarioId,
                TargetNodeId: request.TargetNodeId,
                DrainAllowed: true,
                PodsOnTargetNode: 0,
                EvictedAndRescheduled: 0,
                PdbBlockedPods: 0,
                CapacityStrandedPods: 0,
                PdbChecks: [],
                MigrationRoutes: [],
                BeforeStranding: beforeStranding,
                AfterStranding: beforeStranding,
                SummaryReason: targetNode is null
                    ? $"Node '{request.TargetNodeId}' not found; 0 pods affected."
                    : $"Node '{targetNode.NodeId}' hosts 0 pods; safe immediate Karpenter drain."
            );
        }

        var podLookup = pods.ToDictionary(p => p.PodId, StringComparer.Ordinal);
        var scheduledByWorkload = beforeSchedule.Placements
            .Where(p => p.Scheduled)
            .GroupBy(p => p.WorkloadName, StringComparer.OrdinalIgnoreCase)
            .ToDictionary(g => g.Key, g => g.Count(), StringComparer.OrdinalIgnoreCase);

        var evictingByWorkload = targetNode.AssignedPodIds
            .Where(pid => podLookup.ContainsKey(pid))
            .Select(pid => podLookup[pid])
            .GroupBy(p => p.WorkloadName, StringComparer.OrdinalIgnoreCase)
            .ToDictionary(g => g.Key, g => g.Count(), StringComparer.OrdinalIgnoreCase);

        var pdbs = request.Pdbs is { Count: > 0 } ? request.Pdbs : CreateDefaultPdbs();
        var pdbChecks = new List<PdbEvaluationItem>();
        var blockedWorkloads = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);

        foreach (var pdb in pdbs)
        {
            var evicting = evictingByWorkload.GetValueOrDefault(pdb.WorkloadName, 0);
            var totalReplicas = scheduledByWorkload.GetValueOrDefault(pdb.WorkloadName, 0);
            if (evicting == 0 && totalReplicas == 0) continue;

            var currentHealthy = totalReplicas;
            int effectiveMin;
            if (pdb.MinAvailable.HasValue)
            {
                effectiveMin = Math.Max(0, pdb.MinAvailable.Value);
            }
            else if (pdb.MaxUnavailable.HasValue)
            {
                effectiveMin = Math.Max(0, totalReplicas - Math.Max(0, pdb.MaxUnavailable.Value));
            }
            else
            {
                effectiveMin = 0;
            }

            var disruptionsAllowed = Math.Max(0, currentHealthy - effectiveMin);
            var remainingHealthy = Math.Max(0, currentHealthy - evicting);
            var satisfied = evicting <= disruptionsAllowed;

            var reason = evicting == 0
                ? $"No pods of '{pdb.WorkloadName}' on {targetNode.NodeId} (quorum untouched)."
                : satisfied
                    ? $"Quorum safe: evicting {evicting} leaves {remainingHealthy}/{totalReplicas} healthy >= minAvailable {effectiveMin}."
                    : $"PDB BLOCKED: evicting {evicting} drops healthy to {remainingHealthy} < minAvailable {effectiveMin} (allowed {disruptionsAllowed}).";

            pdbChecks.Add(new PdbEvaluationItem(
                PdbName: pdb.PdbName,
                WorkloadName: pdb.WorkloadName,
                TotalReplicas: totalReplicas,
                CurrentHealthy: currentHealthy,
                EvictingOnNode: evicting,
                EffectiveMinAvailable: effectiveMin,
                DisruptionsAllowed: disruptionsAllowed,
                RemainingHealthyAfterDrain: remainingHealthy,
                QuorumSatisfied: satisfied,
                Reason: reason
            ));

            if (!satisfied)
            {
                blockedWorkloads[pdb.WorkloadName] = pdb.PdbName;
            }
        }

        var pdbBlockedPods = pdbChecks
            .Where(c => !c.QuorumSatisfied)
            .Sum(c => c.EvictingOnNode);

        if (pdbBlockedPods > 0)
        {
            var blockedRoutes = targetNode.AssignedPodIds
                .Where(pid => podLookup.ContainsKey(pid))
                .Select(pid => podLookup[pid])
                .OrderByDescending(p => p.Priority)
                .ThenBy(p => p.PodId, StringComparer.Ordinal)
                .Select(p => new PodMigrationRoute(
                    PodId: p.PodId,
                    WorkloadName: p.WorkloadName,
                    FromNodeId: targetNode.NodeId,
                    ToNodeId: null,
                    GpuCount: p.GpuCount,
                    MigProfile: p.MigProfile,
                    Rescheduled: false,
                    Reason: blockedWorkloads.TryGetValue(p.WorkloadName, out var pname)
                        ? $"Blocked by PodDisruptionBudget '{pname}' quorum."
                        : "Drain aborted because co-located PDB quorum failed."
                ))
                .ToList();

            return new EvaluateNodeDrainResponse(
                ScenarioId: scenarioId,
                TargetNodeId: targetNode.NodeId,
                DrainAllowed: false,
                PodsOnTargetNode: targetNode.AssignedPodIds.Count,
                EvictedAndRescheduled: 0,
                PdbBlockedPods: pdbBlockedPods,
                CapacityStrandedPods: 0,
                PdbChecks: pdbChecks,
                MigrationRoutes: blockedRoutes,
                BeforeStranding: beforeStranding,
                AfterStranding: beforeStranding,
                SummaryReason: $"Drain BLOCKED on {targetNode.NodeId}: {pdbBlockedPods} pod(s) protected by PodDisruptionBudget quorum."
            );
        }

        var (afterNodes, evictionDecisions) = _scheduler.RescheduleEvictedPods(
            nodeSpecs, pods, beforeSchedule, targetNode.NodeId, schedReq);

        var routes = evictionDecisions.Select(d =>
        {
            var spec = podLookup[d.PodId];
            return new PodMigrationRoute(
                PodId: d.PodId,
                WorkloadName: d.WorkloadName,
                FromNodeId: targetNode.NodeId,
                ToNodeId: d.AssignedNodeId,
                GpuCount: spec.GpuCount,
                MigProfile: d.MigProfile,
                Rescheduled: d.Scheduled,
                Reason: d.Scheduled
                    ? $"Evicted from {targetNode.NodeId} and bound to {d.AssignedNodeId} (Score {d.WinningScore:F1})."
                    : $"Unschedulable after drain: {d.Reason}"
            );
        }).ToList();

        var rescheduledCount = routes.Count(r => r.Rescheduled);
        var strandedCount = routes.Count(r => !r.Rescheduled);
        var drainAllowed = strandedCount == 0;
        var afterStranding = drainAllowed ? ComputeStrandingMetrics(afterNodes) : beforeStranding;

        return new EvaluateNodeDrainResponse(
            ScenarioId: scenarioId,
            TargetNodeId: targetNode.NodeId,
            DrainAllowed: drainAllowed,
            PodsOnTargetNode: targetNode.AssignedPodIds.Count,
            EvictedAndRescheduled: rescheduledCount,
            PdbBlockedPods: 0,
            CapacityStrandedPods: strandedCount,
            PdbChecks: pdbChecks,
            MigrationRoutes: routes,
            BeforeStranding: beforeStranding,
            AfterStranding: afterStranding,
            SummaryReason: drainAllowed
                ? $"Safe drain APPROVED on {targetNode.NodeId}: {rescheduledCount}/{targetNode.AssignedPodIds.Count} pod(s) migrated with PDB quorum intact."
                : $"Drain DEFERRED on {targetNode.NodeId}: PDB passed, but {strandedCount} pod(s) lack spare GPU capacity on peer nodes."
        );
    }
}
