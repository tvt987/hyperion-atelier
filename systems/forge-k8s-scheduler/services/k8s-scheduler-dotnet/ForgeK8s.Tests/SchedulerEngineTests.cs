using ForgeK8s.Api.Engine;
using ForgeK8s.Api.Models;
using Xunit;

namespace ForgeK8s.Tests;

public sealed class SchedulerEngineTests
{
    private readonly KubeSchedulerEngine _engine = new();

    private static IReadOnlyList<TolerationSpec> H100Tol() =>
        [new TolerationSpec("nvidia.com/gpu", "h100", "Equal", "NoSchedule")];

    [Fact]
    public void MostAllocated_PacksOntoFewerActiveNodesThanLeastAllocated()
    {
        var most = _engine.Schedule(new ScheduleWorkloadRequest(
            "llm-training-mig-mix", ScoringStrategy.MostAllocated, true, true, true));
        var least = _engine.Schedule(new ScheduleWorkloadRequest(
            "llm-training-mig-mix", ScoringStrategy.LeastAllocated, false, false, false));

        var mostUsedNodes = most.Nodes.Count(n => n.AssignedPodIds.Count > 0);
        var leastUsedNodes = least.Nodes.Count(n => n.AssignedPodIds.Count > 0);

        Assert.True(mostUsedNodes < leastUsedNodes,
            $"Expected MostAllocated ({mostUsedNodes} nodes) < LeastAllocated ({leastUsedNodes} nodes).");
        Assert.Equal(most.Summary.ScheduledPods, least.Summary.ScheduledPods);
    }

    [Fact]
    public void MostAllocated_YieldsLowerFragmentationIndexThanLeastAllocated()
    {
        var most = _engine.Schedule(new ScheduleWorkloadRequest(
            "llm-training-mig-mix", ScoringStrategy.MostAllocated, true, true, true));
        var least = _engine.Schedule(new ScheduleWorkloadRequest(
            "llm-training-mig-mix", ScoringStrategy.LeastAllocated, false, false, false));

        Assert.True(most.Summary.FragmentationIndex < least.Summary.FragmentationIndex);
    }

    [Fact]
    public void TaintToleration_RejectsPodWithoutRequiredNoScheduleToleration()
    {
        var podWithoutToleration = new WorkloadPodSpec(
            "untolerated-pod", "test-app", "default", null, 500, 16, 64, 1,
            MigProfile.None, GpuArchitecture.H100_80GB, false, true, []);

        var res = _engine.Schedule(new ScheduleWorkloadRequest(
            "custom", ScoringStrategy.MostAllocated, false, true, true,
            CustomPods: [podWithoutToleration]));

        var decision = Assert.Single(res.Placements);
        Assert.False(decision.Scheduled);
        Assert.Contains(decision.FilterRejections, r => r.PluginName == "TaintToleration");
    }

    [Fact]
    public void TaintToleration_AllowsExistsOperatorMatchingKey()
    {
        var podWithExists = new WorkloadPodSpec(
            "exists-pod", "test-app", "default", null, 500, 16, 64, 1,
            MigProfile.None, GpuArchitecture.H100_80GB, false, true,
            [new TolerationSpec("nvidia.com/gpu", "", "Exists", "NoSchedule")]);

        var res = _engine.Schedule(new ScheduleWorkloadRequest(
            "custom", ScoringStrategy.MostAllocated, false, true, true,
            CustomPods: [podWithExists]));

        Assert.True(Assert.Single(res.Placements).Scheduled);
    }

    [Fact]
    public void NodeAffinity_RejectsB200PodOnH100OnlyCluster()
    {
        var h100Only = GpuClusterTemplates.CreateDefaultClusterNodes()
            .Where(n => n.GpuArch == GpuArchitecture.H100_80GB).ToList();
        var b200Pod = new WorkloadPodSpec(
            "b200-only", "frontier-fp4", "ml", null, 900, 64, 512, 4,
            MigProfile.None, GpuArchitecture.B200_192GB, true, false,
            [new TolerationSpec("nvidia.com/gpu", "b200", "Equal", "NoSchedule")]);

        var res = _engine.Schedule(new ScheduleWorkloadRequest(
            "custom", ScoringStrategy.MostAllocated, false, true, true,
            CustomNodes: h100Only, CustomPods: [b200Pod]));

        var decision = Assert.Single(res.Placements);
        Assert.False(decision.Scheduled);
    }

    [Fact]
    public void NodeResourcesFit_RejectsPodExceedingCpuCapacity()
    {
        var hugeCpuPod = new WorkloadPodSpec(
            "cpu-hog", "cpu-test", "ml", null, 500, 512, 128, 1,
            MigProfile.None, GpuArchitecture.H100_80GB, false, true, H100Tol());

        var res = _engine.Schedule(new ScheduleWorkloadRequest(
            "custom", ScoringStrategy.MostAllocated, false, true, true, CustomPods: [hugeCpuPod]));

        var decision = Assert.Single(res.Placements);
        Assert.False(decision.Scheduled);
        Assert.Contains(decision.FilterRejections, r => r.PluginName == "NodeResourcesFit" && r.Reason.Contains("CPU"));
    }

    [Fact]
    public void NodeResourcesFit_RejectsPodExceedingRamCapacity()
    {
        var hugeRamPod = new WorkloadPodSpec(
            "ram-hog", "ram-test", "ml", null, 500, 32, 4096, 1,
            MigProfile.None, GpuArchitecture.H100_80GB, false, true, H100Tol());

        var res = _engine.Schedule(new ScheduleWorkloadRequest(
            "custom", ScoringStrategy.MostAllocated, false, true, true, CustomPods: [hugeRamPod]));

        var decision = Assert.Single(res.Placements);
        Assert.False(decision.Scheduled);
        Assert.Contains(decision.FilterRejections, r => r.PluginName == "NodeResourcesFit" && r.Reason.Contains("RAM"));
    }

    [Fact]
    public void NodeResourcesFit_RejectsPodExceedingNodeGpuTrayCapacity()
    {
        var hugeGpuPod = new WorkloadPodSpec(
            "gpu-16-pod", "oversized", "ml", null, 500, 64, 512, 16,
            MigProfile.None, GpuArchitecture.H100_80GB, true, false, H100Tol());

        var res = _engine.Schedule(new ScheduleWorkloadRequest(
            "custom", ScoringStrategy.MostAllocated, false, true, true, CustomPods: [hugeGpuPod]));

        Assert.False(Assert.Single(res.Placements).Scheduled);
    }

    [Fact]
    public void Mig1g10gb_WithPackingEnabled_PacksSevenPodsOntoSinglePhysicalGpu()
    {
        var singleNode = new[] { GpuClusterTemplates.CreateDefaultClusterNodes()[0] };
        var migPods = Enumerable.Range(0, 7)
            .Select(i => new WorkloadPodSpec(
                $"mig-{i}", "embed-svc", "serving", null, 500, 4, 32, 1,
                MigProfile.Mig1g10gb, GpuArchitecture.H100_80GB, false, true, H100Tol()))
            .ToList();

        var res = _engine.Schedule(new ScheduleWorkloadRequest(
            "mig-pack", ScoringStrategy.MostAllocated, false, EnableMigPacking: true, EnforceNvLinkTopology: false,
            CustomNodes: singleNode, CustomPods: migPods));

        Assert.All(res.Placements, p => Assert.True(p.Scheduled));
        var node = Assert.Single(res.Nodes);
        Assert.Equal(1, node.AllocatedPhysicalGpus);
        Assert.Equal(7, node.GpuSlots[0].UsedSlices);
        Assert.Equal("Mig1g10gb", node.GpuSlots[0].Mode);
    }

    [Fact]
    public void Mig1g10gb_WithPackingDisabled_ConsumesSevenSeparatePhysicalGpus()
    {
        var singleNode = new[] { GpuClusterTemplates.CreateDefaultClusterNodes()[0] };
        var migPods = Enumerable.Range(0, 7)
            .Select(i => new WorkloadPodSpec(
                $"mig-{i}", "embed-svc", "serving", null, 500, 4, 32, 1,
                MigProfile.Mig1g10gb, GpuArchitecture.H100_80GB, false, true, H100Tol()))
            .ToList();

        var res = _engine.Schedule(new ScheduleWorkloadRequest(
            "mig-unpacked", ScoringStrategy.LeastAllocated, false, EnableMigPacking: false, EnforceNvLinkTopology: false,
            CustomNodes: singleNode, CustomPods: migPods));

        Assert.All(res.Placements, p => Assert.True(p.Scheduled));
        var node = Assert.Single(res.Nodes);
        Assert.Equal(7, node.AllocatedPhysicalGpus);
    }

    [Fact]
    public void Mig3g40gb_PacksTwoSlicesPerPhysicalGpuAndSpillsThirdToNextSlot()
    {
        var singleNode = new[] { GpuClusterTemplates.CreateDefaultClusterNodes()[0] };
        var pods = Enumerable.Range(0, 3)
            .Select(i => new WorkloadPodSpec(
                $"vlm-{i}", "vlm-svc", "serving", null, 600, 16, 128, 1,
                MigProfile.Mig3g40gb, GpuArchitecture.H100_80GB, false, true, H100Tol()))
            .ToList();

        var res = _engine.Schedule(new ScheduleWorkloadRequest(
            "mig3g", ScoringStrategy.MostAllocated, false, EnableMigPacking: true, EnforceNvLinkTopology: false,
            CustomNodes: singleNode, CustomPods: pods));

        var node = Assert.Single(res.Nodes);
        Assert.Equal(2, node.AllocatedPhysicalGpus);
        Assert.Equal(2, node.GpuSlots[0].UsedSlices);
        Assert.Equal(1, node.GpuSlots[1].UsedSlices);
    }

    [Fact]
    public void FullGpuPod_CannotSharePhysicalSlotPartitionedForMig()
    {
        var singleNode = new[] { GpuClusterTemplates.CreateDefaultClusterNodes()[0] };
        var pods = new List<WorkloadPodSpec>
        {
            new("mig-0", "embed", "serving", null, 500, 4, 32, 1, MigProfile.Mig1g10gb, GpuArchitecture.H100_80GB, false, true, H100Tol()),
            new("full-8", "train", "ml", null, 900, 64, 512, 8, MigProfile.None, GpuArchitecture.H100_80GB, true, false, H100Tol())
        };

        var res = _engine.Schedule(new ScheduleWorkloadRequest(
            "conflict", ScoringStrategy.MostAllocated, EnableGangScheduling: false, EnableMigPacking: true, EnforceNvLinkTopology: true,
            CustomNodes: singleNode, CustomPods: pods));

        Assert.True(res.Placements[0].Scheduled);
        Assert.False(res.Placements[1].Scheduled);
    }

    [Fact]
    public void TopologySpreadConstraints_SpreadsReplicasAcrossZones()
    {
        var spread = new TopologySpreadSpec("topology.kubernetes.io/zone", 1);
        var pods = Enumerable.Range(0, 3)
            .Select(i => new WorkloadPodSpec(
                $"ha-api-{i}", "ha-api", "prod", null, 800, 16, 128, 1,
                MigProfile.None, GpuArchitecture.H100_80GB, false, false, H100Tol(), spread))
            .ToList();

        var res = _engine.Schedule(new ScheduleWorkloadRequest(
            "ha-spread", ScoringStrategy.LeastAllocated, false, true, false, CustomPods: pods));

        var nodeLookup = res.Nodes.ToDictionary(n => n.NodeId);
        var distinctZones = res.Placements
            .Where(p => p.Scheduled && p.AssignedNodeId is not null)
            .Select(p => nodeLookup[p.AssignedNodeId!].Zone)
            .Distinct()
            .Count();

        Assert.Equal(3, distinctZones);
    }

    [Fact]
    public void AtomicGangScheduling_PlacesMultiNodeGangInsideSameNvLinkDomain()
    {
        var gangPods = new List<WorkloadPodSpec>
        {
            new("g-0", "llama-fsdp", "ml", "pg-nvlink", 1000, 128, 1024, 8, MigProfile.None, GpuArchitecture.H100_80GB, true, false, H100Tol()),
            new("g-1", "llama-fsdp", "ml", "pg-nvlink", 1000, 128, 1024, 8, MigProfile.None, GpuArchitecture.H100_80GB, true, false, H100Tol())
        };

        var res = _engine.Schedule(new ScheduleWorkloadRequest(
            "nvlink-gang", ScoringStrategy.MostAllocated, EnableGangScheduling: true, EnableMigPacking: true, EnforceNvLinkTopology: true,
            CustomPods: gangPods));

        Assert.All(res.Placements, p => Assert.True(p.Scheduled));
        Assert.Equal(res.Placements[0].AssignedNvLinkDomain, res.Placements[1].AssignedNvLinkDomain);
        Assert.Equal(100.0, res.Summary.NvLinkLocalityPct);
    }

    [Fact]
    public void AtomicGangScheduling_RollsBackEntireGroupWhenInsufficientCapacity()
    {
        var twoNodes = GpuClusterTemplates.CreateDefaultClusterNodes().Take(2).ToList(); // 16 GPUs total
        var oversizedGang = Enumerable.Range(0, 3)
            .Select(i => new WorkloadPodSpec(
                $"gang-3x8-{i}", "huge-train", "ml", "pg-24gpu", 1000, 128, 1024, 8,
                MigProfile.None, GpuArchitecture.H100_80GB, true, false, H100Tol()))
            .ToList();

        var res = _engine.Schedule(new ScheduleWorkloadRequest(
            "rollback", ScoringStrategy.MostAllocated, EnableGangScheduling: true, EnableMigPacking: true, EnforceNvLinkTopology: true,
            CustomNodes: twoNodes, CustomPods: oversizedGang));

        Assert.All(res.Placements, p => Assert.False(p.Scheduled));
        Assert.All(res.Placements, p => Assert.Contains("GangAtomicRollback", p.Reason));
        Assert.All(res.Nodes, n => Assert.Empty(n.AssignedPodIds));
    }

    [Fact]
    public void PodByPodScheduling_AllowsPartialPlacementWithoutGangGuard()
    {
        var twoNodes = GpuClusterTemplates.CreateDefaultClusterNodes().Take(2).ToList();
        var oversizedGang = Enumerable.Range(0, 3)
            .Select(i => new WorkloadPodSpec(
                $"gang-3x8-{i}", "huge-train", "ml", "pg-24gpu", 1000, 128, 1024, 8,
                MigProfile.None, GpuArchitecture.H100_80GB, true, false, H100Tol()))
            .ToList();

        var res = _engine.Schedule(new ScheduleWorkloadRequest(
            "partial", ScoringStrategy.LeastAllocated, EnableGangScheduling: false, EnableMigPacking: false, EnforceNvLinkTopology: false,
            CustomNodes: twoNodes, CustomPods: oversizedGang));

        Assert.Equal(2, res.Summary.ScheduledPods);
        Assert.Equal(1, res.Summary.PendingPods);
    }

    [Fact]
    public void CandidateScoreBreakdowns_StayWithinValidZeroToHundredBounds()
    {
        var res = _engine.Schedule(new ScheduleWorkloadRequest(
            "llm-training-mig-mix", ScoringStrategy.MostAllocated, true, true, true));

        var scheduled = res.Placements.Where(p => p.Scheduled).ToList();
        Assert.NotEmpty(scheduled);
        foreach (var p in scheduled)
        {
            Assert.InRange(p.WinningScore, 0.0, 100.0);
            Assert.NotEmpty(p.CandidateScores);
            foreach (var c in p.CandidateScores)
            {
                Assert.InRange(c.NodeResourcesFitScore, 0.0, 100.0);
                Assert.InRange(c.NvLinkLocalityScore, 0.0, 100.0);
                Assert.InRange(c.TopologySpreadScore, 0.0, 100.0);
                Assert.InRange(c.MigPackingScore, 0.0, 100.0);
                Assert.InRange(c.WeightedTotalScore, 0.0, 100.0);
            }
        }
    }

    [Fact]
    public void EffectiveGpuDemand_ComputesExactMigFractions()
    {
        var full = new WorkloadPodSpec("p1", "w", "ns", null, 500, 8, 32, 4, MigProfile.None, GpuArchitecture.H100_80GB, false, true, H100Tol());
        var m1 = new WorkloadPodSpec("p2", "w", "ns", null, 500, 8, 32, 1, MigProfile.Mig1g10gb, GpuArchitecture.H100_80GB, false, true, H100Tol());
        var m3 = new WorkloadPodSpec("p3", "w", "ns", null, 500, 8, 32, 1, MigProfile.Mig3g40gb, GpuArchitecture.H100_80GB, false, true, H100Tol());

        Assert.Equal(4.0, KubeSchedulerEngine.EffectiveGpuDemand(full), 4);
        Assert.Equal(1.0 / 7.0, KubeSchedulerEngine.EffectiveGpuDemand(m1), 4);
        Assert.Equal(3.0 / 7.0, KubeSchedulerEngine.EffectiveGpuDemand(m3), 4);
    }

    [Theory]
    [InlineData("llm-training-mig-mix")]
    [InlineData("multi-tenant-deadlock")]
    [InlineData("b200-nvlink5-burst")]
    [InlineData("spot-finops-consolidate")]
    public void AllBuiltinScenarios_ScheduleAllWorkloadsWithConsistentTelemetry(string scenarioId)
    {
        var res = _engine.Schedule(new ScheduleWorkloadRequest(
            scenarioId, ScoringStrategy.MostAllocated, true, true, true));

        Assert.Equal(scenarioId, res.ScenarioId);
        Assert.Equal(0, res.Summary.PendingPods);
        Assert.True(res.Summary.ScheduledPods > 0);
        Assert.InRange(res.Summary.ClusterGpuUtilizationPct, 1.0, 100.0);
        Assert.InRange(res.Summary.FragmentationIndex, 0.0, 1.0);
        Assert.Equal(8, res.Summary.TotalNodes);
    }
}
