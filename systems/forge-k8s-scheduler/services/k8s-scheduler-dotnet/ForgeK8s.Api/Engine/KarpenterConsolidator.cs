using ForgeK8s.Api.Models;

namespace ForgeK8s.Api.Engine;

public sealed class KarpenterConsolidator
{
    private readonly KubeSchedulerEngine _scheduler;

    public KarpenterConsolidator(KubeSchedulerEngine scheduler)
    {
        _scheduler = scheduler;
    }

    public ConsolidateClusterResponse Consolidate(ConsolidateClusterRequest request)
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

        // 1. Baseline Fragmented State: Naive LeastAllocated, No MIG Packing, No Gang Scheduling, All On-Demand
        var beforeFragmented = _scheduler.Schedule(new ScheduleWorkloadRequest(
            ScenarioId: scenarioId,
            Strategy: ScoringStrategy.LeastAllocated,
            EnableGangScheduling: false,
            EnableMigPacking: false,
            EnforceNvLinkTopology: false,
            CustomNodes: nodeSpecs,
            CustomPods: pods
        ));

        // 2. Repack via MostAllocated + MIG Packing + Atomic Gang Scheduling + NVLink Affinity
        var packed = _scheduler.Schedule(new ScheduleWorkloadRequest(
            ScenarioId: scenarioId,
            Strategy: ScoringStrategy.MostAllocated,
            EnableGangScheduling: true,
            EnableMigPacking: true,
            EnforceNvLinkTopology: request.EnforceNvLinkTopology,
            CustomNodes: nodeSpecs,
            CustomPods: pods
        ));

        var actions = new List<ConsolidationAction>();
        var podLookup = pods.ToDictionary(p => p.PodId, StringComparer.Ordinal);
        var beforePodNodeMap = beforeFragmented.Placements
            .Where(p => p.Scheduled && p.AssignedNodeId is not null)
            .ToDictionary(p => p.PodId, p => p.AssignedNodeId!, StringComparer.Ordinal);

        var nodeSpecLookup = nodeSpecs.ToDictionary(n => n.NodeId, StringComparer.Ordinal);
        int podsRepacked = 0;
        int nodesPoweredDown = 0;
        int nodesConvertedToSpot = 0;

        // Track pod eviction/repack movements
        foreach (var placement in packed.Placements)
        {
            if (!placement.Scheduled || placement.AssignedNodeId is null) continue;
            if (beforePodNodeMap.TryGetValue(placement.PodId, out var prevNode) &&
                !string.Equals(prevNode, placement.AssignedNodeId, StringComparison.Ordinal))
            {
                podsRepacked++;
                actions.Add(new ConsolidationAction(
                    ActionType: "EvictAndRepackPod",
                    TargetId: placement.PodId,
                    FromNodeId: prevNode,
                    ToNodeId: placement.AssignedNodeId,
                    Reason: $"Karpenter bin-packed pod onto {placement.AssignedNodeId} ({placement.AssignedNvLinkDomain}) to eliminate fragmentation.",
                    HourlySavingsUsd: 0.0
                ));
            }
        }

        // Apply Karpenter PowerDown on empty nodes & Spot Right-Sizing on spot-eligible active nodes
        var consolidatedNodes = new List<NodeAllocationSnapshot>();
        foreach (var node in packed.Nodes)
        {
            var spec = nodeSpecLookup[node.NodeId];

            if (node.AssignedPodIds.Count == 0)
            {
                nodesPoweredDown++;
                var saved = spec.OnDemandHourlyUsd;
                actions.Add(new ConsolidationAction(
                    ActionType: "PowerDownEmptyNode",
                    TargetId: node.NodeId,
                    FromNodeId: node.NodeId,
                    ToNodeId: null,
                    Reason: $"Karpenter WhenEmptyOrUnderutilized terminated idle {spec.InstanceType} node after 30s consolidation window.",
                    HourlySavingsUsd: Math.Round(saved, 2)
                ));

                consolidatedNodes.Add(node with
                {
                    PowerState = NodePowerState.PoweredDown,
                    HourlyCostUsd = 0.0
                });
                continue;
            }

            var allSpotEligible = request.EnableSpotRightSizing &&
                                  node.AssignedPodIds.All(pid => podLookup.TryGetValue(pid, out var p) && p.SpotEligible);

            if (allSpotEligible && node.CapacityType != CapacityType.Spot)
            {
                nodesConvertedToSpot++;
                var delta = Math.Round(spec.OnDemandHourlyUsd - spec.SpotHourlyUsd, 2);
                actions.Add(new ConsolidationAction(
                    ActionType: "RightSizeToSpot",
                    TargetId: node.NodeId,
                    FromNodeId: node.NodeId,
                    ToNodeId: node.NodeId,
                    Reason: $"All {node.AssignedPodIds.Count} pods on {node.NodeId} are Spot-eligible; Karpenter drifted {spec.InstanceType} to Spot capacity.",
                    HourlySavingsUsd: delta
                ));

                consolidatedNodes.Add(node with
                {
                    CapacityType = CapacityType.Spot,
                    HourlyCostUsd = Math.Round(spec.SpotHourlyUsd, 2)
                });
                continue;
            }

            consolidatedNodes.Add(node);
        }

        var afterConsolidated = KubeSchedulerEngine.BuildResponseFromSnapshots(
            scenarioId,
            ScoringStrategy.MostAllocated,
            gangEnabled: true,
            migEnabled: true,
            consolidatedNodes,
            packed.Placements
        );

        var hourlySavings = Math.Round(Math.Max(0.0, beforeFragmented.Summary.TotalHourlyCostUsd - afterConsolidated.Summary.TotalHourlyCostUsd), 2);
        var savingsPct = beforeFragmented.Summary.TotalHourlyCostUsd > 0
            ? Math.Round(hourlySavings / beforeFragmented.Summary.TotalHourlyCostUsd * 100.0, 2)
            : 0.0;
        var gpuGain = Math.Round(afterConsolidated.Summary.ClusterGpuUtilizationPct - beforeFragmented.Summary.ClusterGpuUtilizationPct, 2);
        var fragReduction = Math.Round((beforeFragmented.Summary.FragmentationIndex - afterConsolidated.Summary.FragmentationIndex) * 100.0, 2);

        return new ConsolidateClusterResponse(
            ScenarioId: scenarioId,
            BeforeFragmented: beforeFragmented,
            AfterConsolidated: afterConsolidated,
            Actions: actions,
            NodesPoweredDown: nodesPoweredDown,
            PodsEvictedAndRepacked: podsRepacked,
            NodesConvertedToSpot: nodesConvertedToSpot,
            HourlySavingsUsd: hourlySavings,
            CostSavingsPct: savingsPct,
            MonthlySavingsUsd: Math.Round(hourlySavings * 730.0, 2),
            AnnualSavingsUsd: Math.Round(hourlySavings * 8760.0, 2),
            GpuUtilizationGainPct: gpuGain,
            FragmentationReductionPct: fragReduction
        );
    }
}
