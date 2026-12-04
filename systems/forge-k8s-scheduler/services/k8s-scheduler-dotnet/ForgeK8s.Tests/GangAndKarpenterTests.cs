using ForgeK8s.Api.Engine;
using ForgeK8s.Api.Models;
using Xunit;

namespace ForgeK8s.Tests;

public sealed class GangAndKarpenterTests
{
    private readonly GangSchedulerEngine _gangEngine = new();
    private readonly KarpenterConsolidator _consolidator = new(new KubeSchedulerEngine());

    [Fact]
    public void GangCompare_DefaultFourNodes_NaiveDeadlocksWhileAtomicEliminatesDeadlocks()
    {
        var res = _gangEngine.Compare(new GangDeadlockCompareRequest("llm-training-mig-mix", 4, true));

        Assert.Equal(32, res.TotalClusterGpus);
        Assert.True(res.NaivePodByPod.DeadlockedGangs >= 2);
        Assert.True(res.NaivePodByPod.DeadlockedWastedGpus >= 16);
        Assert.Equal(0, res.AtomicGangScheduler.DeadlockedGangs);
        Assert.Equal(0, res.AtomicGangScheduler.DeadlockedWastedGpus);
        Assert.True(res.DeadlocksEliminated >= 2);
        Assert.True(res.GoodputGainPct > 30.0);
        Assert.Equal(100.0, res.AtomicGangScheduler.EffectiveClusterGoodputPct);
    }

    [Theory]
    [InlineData(2)]
    [InlineData(3)]
    [InlineData(4)]
    [InlineData(6)]
    public void GangCompare_AtomicSchedulerNeverDeadlocksAcrossClusterSizes(int nodeCount)
    {
        var res = _gangEngine.Compare(new GangDeadlockCompareRequest("multi-tenant-deadlock", nodeCount, true));

        Assert.Equal(nodeCount * 8, res.TotalClusterGpus);
        Assert.Equal(0, res.AtomicGangScheduler.DeadlockedGangs);
        Assert.Equal(0, res.AtomicGangScheduler.DeadlockedWastedGpus);
        Assert.True(res.AtomicGangScheduler.EffectiveClusterGoodputPct >= res.NaivePodByPod.EffectiveClusterGoodputPct);
    }

    [Fact]
    public void GangCompare_PreemptionDisabled_RecordsZeroPreemptedPods()
    {
        var res = _gangEngine.Compare(new GangDeadlockCompareRequest("multi-tenant-deadlock", 4, AllowPreemption: false));

        Assert.Equal(0, res.AtomicGangScheduler.PreemptedPods);
        Assert.Equal(0, res.AtomicGangScheduler.DeadlockedGangs);
    }

    [Fact]
    public void GangCompare_PreemptionEnabled_PreemptsLowPriorityBatchJob()
    {
        var res = _gangEngine.Compare(new GangDeadlockCompareRequest("multi-tenant-deadlock", 4, AllowPreemption: true));

        Assert.True(res.AtomicGangScheduler.PreemptedPods >= 1);
        Assert.Contains(res.AtomicGangScheduler.TimelineEvents, e => e.Contains("Preemption"));
    }

    [Fact]
    public void GangCompare_CustomCompetingGangs_ResolvesCleanly()
    {
        var customGangs = new List<GangJobSpec>
        {
            new("pg-a", "Model-A", 2, 8, 128, 1024, 1000, GpuArchitecture.H100_80GB, true),
            new("pg-b", "Model-B", 2, 8, 128, 1024, 800, GpuArchitecture.H100_80GB, true),
            new("pg-c", "Model-C", 2, 4, 64, 512, 600, GpuArchitecture.H100_80GB, true)
        };

        var res = _gangEngine.Compare(new GangDeadlockCompareRequest("custom", 3, true, customGangs));

        Assert.Equal(24, res.TotalClusterGpus);
        Assert.True(res.NaivePodByPod.DeadlockedGangs >= 2);
        Assert.Equal(0, res.AtomicGangScheduler.DeadlockedGangs);
        Assert.Equal(24, res.AtomicGangScheduler.ProductiveGpus);
    }

    [Fact]
    public void KarpenterConsolidate_DefaultScenario_SavesAtLeast38PercentHourlyCost()
    {
        var res = _consolidator.Consolidate(new ConsolidateClusterRequest("llm-training-mig-mix", true, true));

        Assert.True(res.NodesPoweredDown >= 2, $"Expected >= 2 powered down nodes, got {res.NodesPoweredDown}");
        Assert.True(res.CostSavingsPct >= 38.0, $"Expected >= 38% FinOps savings, got {res.CostSavingsPct}%");
        Assert.True(res.HourlySavingsUsd > 300.0);
        Assert.True(res.GpuUtilizationGainPct > 15.0);
        Assert.True(res.FragmentationReductionPct > 0.0);
    }

    [Theory]
    [InlineData("llm-training-mig-mix")]
    [InlineData("multi-tenant-deadlock")]
    [InlineData("b200-nvlink5-burst")]
    [InlineData("spot-finops-consolidate")]
    public void KarpenterConsolidate_AllScenariosReduceCostAndPowerDownIdleNodes(string scenarioId)
    {
        var res = _consolidator.Consolidate(new ConsolidateClusterRequest(scenarioId, true, true));

        Assert.True(res.AfterConsolidated.Summary.TotalHourlyCostUsd < res.BeforeFragmented.Summary.TotalHourlyCostUsd);
        Assert.True(res.NodesPoweredDown >= 1);
        Assert.True(res.HourlySavingsUsd > 0.0);
        Assert.Equal(0, res.AfterConsolidated.Summary.PendingPods);
    }

    [Fact]
    public void KarpenterConsolidate_SpotDisabled_StillSavesViaNodePowerDownWithZeroSpotConversions()
    {
        var res = _consolidator.Consolidate(new ConsolidateClusterRequest("llm-training-mig-mix", EnableSpotRightSizing: false, EnforceNvLinkTopology: true));

        Assert.Equal(0, res.NodesConvertedToSpot);
        Assert.Equal(0, res.AfterConsolidated.Summary.SpotNodeCount);
        Assert.True(res.NodesPoweredDown >= 2);
        Assert.True(res.HourlySavingsUsd > 200.0);
    }

    [Fact]
    public void KarpenterConsolidate_PoweredDownNodesHaveZeroHourlyCost()
    {
        var res = _consolidator.Consolidate(new ConsolidateClusterRequest("llm-training-mig-mix", true, true));

        var poweredDownNodes = res.AfterConsolidated.Nodes.Where(n => n.PowerState == NodePowerState.PoweredDown).ToList();
        Assert.NotEmpty(poweredDownNodes);
        Assert.All(poweredDownNodes, n =>
        {
            Assert.Equal(0.0, n.HourlyCostUsd);
            Assert.Empty(n.AssignedPodIds);
        });
    }

    [Fact]
    public void KarpenterConsolidate_MonthlyAndAnnualFinOpsProjectionsAreExact()
    {
        var res = _consolidator.Consolidate(new ConsolidateClusterRequest("spot-finops-consolidate", true, true));

        Assert.Equal(Math.Round(res.HourlySavingsUsd * 730.0, 2), res.MonthlySavingsUsd);
        Assert.Equal(Math.Round(res.HourlySavingsUsd * 8760.0, 2), res.AnnualSavingsUsd);
    }

    [Fact]
    public void KarpenterConsolidate_NeverConvertsNodesHostingNonSpotEligiblePods()
    {
        var res = _consolidator.Consolidate(new ConsolidateClusterRequest("llm-training-mig-mix", true, true));
        var workloads = GpuClusterTemplates.CreateScenarioWorkloads("llm-training-mig-mix")
            .ToDictionary(w => w.PodId);

        foreach (var node in res.AfterConsolidated.Nodes.Where(n => n.CapacityType == CapacityType.Spot))
        {
            Assert.NotEmpty(node.AssignedPodIds);
            Assert.All(node.AssignedPodIds, pid => Assert.True(workloads[pid].SpotEligible));
        }
    }

    [Fact]
    public void KarpenterConsolidate_RecordsEvictAndPowerDownActionsWithConsistentCounts()
    {
        var res = _consolidator.Consolidate(new ConsolidateClusterRequest("llm-training-mig-mix", true, true));

        Assert.Equal(res.NodesPoweredDown, res.Actions.Count(a => a.ActionType == "PowerDownEmptyNode"));
        Assert.Equal(res.PodsEvictedAndRepacked, res.Actions.Count(a => a.ActionType == "EvictAndRepackPod"));
        Assert.Equal(res.NodesConvertedToSpot, res.Actions.Count(a => a.ActionType == "RightSizeToSpot"));
    }

    [Fact]
    public void GangCompare_NaiveAndAtomicBothEmitTimelineEvents()
    {
        var res = _gangEngine.Compare(new GangDeadlockCompareRequest("llm-training-mig-mix", 4, true));

        Assert.NotEmpty(res.NaivePodByPod.TimelineEvents);
        Assert.NotEmpty(res.AtomicGangScheduler.TimelineEvents);
        Assert.Contains(res.NaivePodByPod.TimelineEvents, e => e.Contains("DEADLOCK"));
        Assert.Contains(res.AtomicGangScheduler.TimelineEvents, e => e.Contains("Atomic ADMIT"));
    }
}
