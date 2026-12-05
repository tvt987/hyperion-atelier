using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using ForgeK8s.Api.Engine;
using ForgeK8s.Api.Models;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace ForgeK8s.Tests;

public sealed class GoldenVectorsParityTests : IClassFixture<WebApplicationFactory<Program>>
{
    private readonly KubeSchedulerEngine _scheduler = new();
    private readonly GangSchedulerEngine _gangEngine = new();
    private readonly KarpenterConsolidator _consolidator;
    private readonly PdbDrainEvaluator _pdbEvaluator;
    private readonly HttpClient _client;

    private static readonly JsonSerializerOptions JsonOpts = new(JsonSerializerDefaults.Web)
    {
        Converters = { new JsonStringEnumConverter() }
    };

    private static readonly JsonDocument VectorsDoc = LoadGoldenVectors();

    public GoldenVectorsParityTests(WebApplicationFactory<Program> factory)
    {
        _consolidator = new KarpenterConsolidator(_scheduler);
        _pdbEvaluator = new PdbDrainEvaluator(_scheduler);
        _client = factory.CreateClient();
    }

    private static JsonDocument LoadGoldenVectors()
    {
        var dir = new DirectoryInfo(AppContext.BaseDirectory);
        while (dir is not null)
        {
            var candidate = Path.Combine(dir.FullName, "tests", "golden_vectors.json");
            if (File.Exists(candidate))
            {
                return JsonDocument.Parse(File.ReadAllText(candidate));
            }
            dir = dir.Parent;
        }
        throw new FileNotFoundException("Could not locate shared tests/golden_vectors.json upward from test assembly.");
    }

    private static WorkloadPodSpec ParsePod(JsonElement el)
    {
        var pod = JsonSerializer.Deserialize<WorkloadPodSpec>(el.GetRawText(), JsonOpts);
        Assert.NotNull(pod);
        return pod;
    }

    public static IEnumerable<object[]> FilterVectorIds()
    {
        foreach (var item in VectorsDoc.RootElement.GetProperty("filterPipelineVectors").EnumerateArray())
        {
            yield return [item.GetProperty("id").GetString()!];
        }
    }

    public static IEnumerable<object[]> WeightedScoreVectorIds()
    {
        foreach (var item in VectorsDoc.RootElement.GetProperty("weightedScoreVectors").EnumerateArray())
        {
            yield return [item.GetProperty("id").GetString()!];
        }
    }

    public static IEnumerable<object[]> MigCompactionVectorIds()
    {
        foreach (var item in VectorsDoc.RootElement.GetProperty("migCompactionVectors").EnumerateArray())
        {
            yield return [item.GetProperty("id").GetString()!];
        }
    }

    public static IEnumerable<object[]> PdbDrainVectorIds()
    {
        foreach (var item in VectorsDoc.RootElement.GetProperty("pdbDrainVectors").EnumerateArray())
        {
            yield return [item.GetProperty("id").GetString()!];
        }
    }

    [Theory]
    [MemberData(nameof(FilterVectorIds))]
    public void GoldenVector_FilterPipeline_MatchesLockedParity(string vectorId)
    {
        var vec = VectorsDoc.RootElement.GetProperty("filterPipelineVectors")
            .EnumerateArray()
            .First(e => e.GetProperty("id").GetString() == vectorId);

        var pod = ParsePod(vec.GetProperty("pod"));
        var h100Only = vec.TryGetProperty("h100OnlyNodes", out var hFlag) && hFlag.GetBoolean();
        var nodes = h100Only
            ? GpuClusterTemplates.CreateDefaultClusterNodes().Where(n => n.GpuArch == GpuArchitecture.H100_80GB).ToList()
            : GpuClusterTemplates.CreateDefaultClusterNodes();

        var res = _scheduler.Schedule(new ScheduleWorkloadRequest(
            "golden-filter",
            ScoringStrategy.MostAllocated,
            EnableGangScheduling: false,
            EnableMigPacking: true,
            EnforceNvLinkTopology: true,
            CustomNodes: nodes,
            CustomPods: [pod]));

        var decision = Assert.Single(res.Placements);
        Assert.Equal(vec.GetProperty("expectedScheduled").GetBoolean(), decision.Scheduled);

        var expectedPlugin = vec.GetProperty("expectedRejectionPlugin").GetString();
        if (!string.IsNullOrEmpty(expectedPlugin))
        {
            Assert.Contains(decision.FilterRejections, r => r.PluginName == expectedPlugin);
        }
        if (vec.TryGetProperty("expectedReasonSubstring", out var subEl) && subEl.GetString() is { Length: > 0 } sub)
        {
            Assert.Contains(decision.FilterRejections, r => r.Reason.Contains(sub, StringComparison.Ordinal));
        }
    }

    [Theory]
    [MemberData(nameof(WeightedScoreVectorIds))]
    public void GoldenVector_WeightedScoreFormula_MatchesLockedParity(string vectorId)
    {
        var vec = VectorsDoc.RootElement.GetProperty("weightedScoreVectors")
            .EnumerateArray()
            .First(e => e.GetProperty("id").GetString() == vectorId);

        var nodeIndex = vec.GetProperty("nodeIndex").GetInt32();
        var strategy = Enum.Parse<ScoringStrategy>(vec.GetProperty("strategy").GetString()!);
        var pod = ParsePod(vec.GetProperty("pod"));
        var singleNode = new[] { GpuClusterTemplates.CreateDefaultClusterNodes()[nodeIndex] };

        var res = _scheduler.Schedule(new ScheduleWorkloadRequest(
            "golden-score",
            strategy,
            EnableGangScheduling: false,
            EnableMigPacking: true,
            EnforceNvLinkTopology: true,
            CustomNodes: singleNode,
            CustomPods: [pod]));

        var decision = Assert.Single(res.Placements);
        Assert.True(decision.Scheduled);
        var score = Assert.Single(decision.CandidateScores);

        var exp = vec.GetProperty("expected");
        Assert.Equal(exp.GetProperty("nodeId").GetString(), score.NodeId);
        Assert.Equal(exp.GetProperty("nodeResourcesFitScore").GetDouble(), score.NodeResourcesFitScore, 2);
        Assert.Equal(exp.GetProperty("nvLinkLocalityScore").GetDouble(), score.NvLinkLocalityScore, 2);
        Assert.Equal(exp.GetProperty("topologySpreadScore").GetDouble(), score.TopologySpreadScore, 2);
        Assert.Equal(exp.GetProperty("migPackingScore").GetDouble(), score.MigPackingScore, 2);
        Assert.Equal(exp.GetProperty("weightedTotalScore").GetDouble(), score.WeightedTotalScore, 2);
    }

    [Theory]
    [MemberData(nameof(MigCompactionVectorIds))]
    public void GoldenVector_MigCompaction_MatchesLockedParity(string vectorId)
    {
        var vec = VectorsDoc.RootElement.GetProperty("migCompactionVectors")
            .EnumerateArray()
            .First(e => e.GetProperty("id").GetString() == vectorId);

        var c1g = vec.GetProperty("count1g10gb").GetInt32();
        var c3g = vec.GetProperty("count3g40gb").GetInt32();
        var tol = new[] { new TolerationSpec("nvidia.com/gpu", "h100", "Equal", "NoSchedule") };
        var pods = new List<WorkloadPodSpec>();

        for (var i = 0; i < c1g; i++)
        {
            pods.Add(new WorkloadPodSpec($"m1-{i}", "embed", "serving", null, 500, 4, 32, 1,
                MigProfile.Mig1g10gb, GpuArchitecture.H100_80GB, false, true, tol));
        }
        for (var i = 0; i < c3g; i++)
        {
            pods.Add(new WorkloadPodSpec($"m3-{i}", "vlm", "serving", null, 600, 16, 128, 1,
                MigProfile.Mig3g40gb, GpuArchitecture.H100_80GB, false, true, tol));
        }

        var singleNode = new[] { GpuClusterTemplates.CreateDefaultClusterNodes()[0] };
        var packed = _scheduler.Schedule(new ScheduleWorkloadRequest(
            "mig-packed", ScoringStrategy.MostAllocated, false, EnableMigPacking: true, EnforceNvLinkTopology: false,
            CustomNodes: singleNode, CustomPods: pods));
        var unpacked = _scheduler.Schedule(new ScheduleWorkloadRequest(
            "mig-unpacked", ScoringStrategy.LeastAllocated, false, EnableMigPacking: false, EnforceNvLinkTopology: false,
            CustomNodes: singleNode, CustomPods: pods));

        var packedPhys = packed.Nodes[0].AllocatedPhysicalGpus;
        var unpackedPhys = unpacked.Nodes[0].AllocatedPhysicalGpus;
        var savingsPct = Math.Round((double)(unpackedPhys - packedPhys) / unpackedPhys * 100.0, 2);

        Assert.Equal(vec.GetProperty("expectedUnpackedPhysicalGpus").GetInt32(), unpackedPhys);
        Assert.Equal(vec.GetProperty("expectedPackedPhysicalGpus").GetInt32(), packedPhys);
        Assert.Equal(vec.GetProperty("expectedPhysicalGpuSavingsPct").GetDouble(), savingsPct, 2);
        Assert.Equal(vec.GetProperty("expectedEffectiveUsedGpus").GetDouble(), packed.Nodes[0].EffectiveUsedGpus, 4);
    }

    [Fact]
    public void GoldenVector_GangDeadlockElimination_MatchesLockedParity()
    {
        var vec = VectorsDoc.RootElement.GetProperty("gangSchedulingVectors")[0];
        var res = _gangEngine.Compare(new GangDeadlockCompareRequest(
            "llm-training-mig-mix",
            vec.GetProperty("availableH100Nodes").GetInt32(),
            vec.GetProperty("allowPreemption").GetBoolean()));

        Assert.Equal(vec.GetProperty("expectedTotalClusterGpus").GetInt32(), res.TotalClusterGpus);
        Assert.Equal(vec.GetProperty("expectedNaiveDeadlockedGangs").GetInt32(), res.NaivePodByPod.DeadlockedGangs);
        Assert.Equal(vec.GetProperty("expectedNaiveWastedGpus").GetInt32(), res.NaivePodByPod.DeadlockedWastedGpus);
        Assert.Equal(vec.GetProperty("expectedNaiveGoodputPct").GetDouble(), res.NaivePodByPod.EffectiveClusterGoodputPct, 2);
        Assert.Equal(vec.GetProperty("expectedAtomicAdmittedGangs").GetInt32(), res.AtomicGangScheduler.AdmittedGangs);
        Assert.Equal(vec.GetProperty("expectedAtomicDeadlockedGangs").GetInt32(), res.AtomicGangScheduler.DeadlockedGangs);
        Assert.Equal(vec.GetProperty("expectedAtomicQueuedGangs").GetInt32(), res.AtomicGangScheduler.QueuedGangs);
        Assert.Equal(vec.GetProperty("expectedAtomicPreemptedPods").GetInt32(), res.AtomicGangScheduler.PreemptedPods);
        Assert.Equal(vec.GetProperty("expectedAtomicProductiveGpus").GetInt32(), res.AtomicGangScheduler.ProductiveGpus);
        Assert.Equal(vec.GetProperty("expectedAtomicGoodputPct").GetDouble(), res.AtomicGangScheduler.EffectiveClusterGoodputPct, 2);
        Assert.Equal(vec.GetProperty("expectedDeadlocksEliminated").GetInt32(), res.DeadlocksEliminated);
        Assert.Equal(vec.GetProperty("expectedWastedGpusRecovered").GetInt32(), res.WastedGpusRecovered);
        Assert.Equal(vec.GetProperty("expectedGoodputGainPct").GetDouble(), res.GoodputGainPct, 2);
    }

    [Fact]
    public void GoldenVector_GangAtomicRollback_MatchesLockedParity()
    {
        var vec = VectorsDoc.RootElement.GetProperty("gangSchedulingVectors")[1];
        var nodes = GpuClusterTemplates.CreateDefaultClusterNodes().Take(vec.GetProperty("nodeCount").GetInt32()).ToList();
        var members = vec.GetProperty("gangMembers").GetInt32();
        var gpusPer = vec.GetProperty("gpusPerMember").GetInt32();
        var tol = new[] { new TolerationSpec("nvidia.com/gpu", "h100", "Equal", "NoSchedule") };

        var gangPods = Enumerable.Range(0, members)
            .Select(i => new WorkloadPodSpec($"rb-{i}", "train-oversized", "ml", "pg-rb", 1000, 128, 1024, gpusPer,
                MigProfile.None, GpuArchitecture.H100_80GB, true, false, tol))
            .ToList();

        var atomic = _scheduler.Schedule(new ScheduleWorkloadRequest(
            "rb-atomic", ScoringStrategy.MostAllocated, EnableGangScheduling: true, EnableMigPacking: true, EnforceNvLinkTopology: true,
            CustomNodes: nodes, CustomPods: gangPods));
        var naive = _scheduler.Schedule(new ScheduleWorkloadRequest(
            "rb-naive", ScoringStrategy.LeastAllocated, EnableGangScheduling: false, EnableMigPacking: false, EnforceNvLinkTopology: false,
            CustomNodes: nodes, CustomPods: gangPods));

        Assert.Equal(vec.GetProperty("expectedAtomicScheduledPods").GetInt32(), atomic.Summary.ScheduledPods);
        Assert.Equal(vec.GetProperty("expectedAtomicAssignedGpus").GetInt32(), atomic.Nodes.Sum(n => n.AllocatedPhysicalGpus));
        Assert.Equal(vec.GetProperty("expectedNaiveScheduledPods").GetInt32(), naive.Summary.ScheduledPods);
        Assert.Equal(vec.GetProperty("expectedNaivePendingPods").GetInt32(), naive.Summary.PendingPods);
    }

    [Theory]
    [MemberData(nameof(PdbDrainVectorIds))]
    public void GoldenVector_PdbSafeDrainQuorum_MatchesLockedParity(string vectorId)
    {
        var vec = VectorsDoc.RootElement.GetProperty("pdbDrainVectors")
            .EnumerateArray()
            .First(e => e.GetProperty("id").GetString() == vectorId);

        var res = _pdbEvaluator.Evaluate(new EvaluateNodeDrainRequest(
            ScenarioId: vec.GetProperty("scenarioId").GetString(),
            TargetNodeId: vec.GetProperty("targetNodeId").GetString()!));

        Assert.Equal(vec.GetProperty("expectedDrainAllowed").GetBoolean(), res.DrainAllowed);
        Assert.Equal(vec.GetProperty("expectedPodsOnTargetNode").GetInt32(), res.PodsOnTargetNode);
        Assert.Equal(vec.GetProperty("expectedPdbBlockedPods").GetInt32(), res.PdbBlockedPods);
        Assert.Equal(vec.GetProperty("expectedEvictedAndRescheduled").GetInt32(), res.EvictedAndRescheduled);
        Assert.Equal(vec.GetProperty("expectedCapacityStrandedPods").GetInt32(), res.CapacityStrandedPods);

        if (vec.TryGetProperty("expectedDestinationNodeId", out var destEl) && destEl.GetString() is { Length: > 0 } dest)
        {
            Assert.NotEmpty(res.MigrationRoutes);
            Assert.All(res.MigrationRoutes, r => Assert.Equal(dest, r.ToNodeId));
        }
        if (vec.TryGetProperty("expectedAfterClusterUtilPct", out var utilEl))
        {
            Assert.Equal(utilEl.GetDouble(), res.AfterStranding.ClusterUtilizationPct, 2);
        }
        if (vec.TryGetProperty("expectedAfterStrandingRatio", out var strEl))
        {
            Assert.Equal(strEl.GetDouble(), res.AfterStranding.StrandingRatio, 4);
        }
    }

    [Fact]
    public void GoldenVector_KarpenterConsolidationAndStranding_MatchesLockedParity()
    {
        var root = VectorsDoc.RootElement.GetProperty("karpenterConsolidationAndStrandingVectors");
        var scenario = root.GetProperty("flagshipScenario").GetString()!;
        var cons = _consolidator.Consolidate(new ConsolidateClusterRequest(scenario, true, true));

        var beforeStranding = PdbDrainEvaluator.ComputeStrandingMetrics(cons.BeforeFragmented.Nodes);
        var afterStranding = PdbDrainEvaluator.ComputeStrandingMetrics(cons.AfterConsolidated.Nodes);

        var expBefore = root.GetProperty("beforeFragmented");
        Assert.Equal(expBefore.GetProperty("occupiedNodes").GetInt32(), beforeStranding.OccupiedNodes);
        Assert.Equal(expBefore.GetProperty("allocatedPhysicalGpus").GetInt32(), beforeStranding.AllocatedPhysicalGpus);
        Assert.Equal(expBefore.GetProperty("effectiveUsedGpus").GetDouble(), beforeStranding.EffectiveUsedGpus, 4);
        Assert.Equal(expBefore.GetProperty("strandedGpuCapacity").GetDouble(), beforeStranding.StrandedGpuCapacity, 4);
        Assert.Equal(expBefore.GetProperty("migPackingWasteGpus").GetDouble(), beforeStranding.MigPackingWasteGpus, 4);
        Assert.Equal(expBefore.GetProperty("clusterGpuUtilizationPct").GetDouble(), cons.BeforeFragmented.Summary.ClusterGpuUtilizationPct, 2);
        Assert.Equal(expBefore.GetProperty("fragmentationIndex").GetDouble(), cons.BeforeFragmented.Summary.FragmentationIndex, 3);
        Assert.Equal(expBefore.GetProperty("strandingRatio").GetDouble(), beforeStranding.StrandingRatio, 4);
        Assert.Equal(expBefore.GetProperty("totalHourlyCostUsd").GetDouble(), cons.BeforeFragmented.Summary.TotalHourlyCostUsd, 2);

        var expAfter = root.GetProperty("afterConsolidated");
        Assert.Equal(expAfter.GetProperty("activeNodes").GetInt32(), cons.AfterConsolidated.Summary.ActiveNodes);
        Assert.Equal(expAfter.GetProperty("poweredDownNodes").GetInt32(), cons.AfterConsolidated.Summary.PoweredDownNodes);
        Assert.Equal(expAfter.GetProperty("occupiedNodes").GetInt32(), afterStranding.OccupiedNodes);
        Assert.Equal(expAfter.GetProperty("allocatedPhysicalGpus").GetInt32(), afterStranding.AllocatedPhysicalGpus);
        Assert.Equal(expAfter.GetProperty("effectiveUsedGpus").GetDouble(), afterStranding.EffectiveUsedGpus, 4);
        Assert.Equal(expAfter.GetProperty("strandedGpuCapacity").GetDouble(), afterStranding.StrandedGpuCapacity, 4);
        Assert.Equal(expAfter.GetProperty("migPackingWasteGpus").GetDouble(), afterStranding.MigPackingWasteGpus, 4);
        Assert.Equal(expAfter.GetProperty("clusterGpuUtilizationPct").GetDouble(), cons.AfterConsolidated.Summary.ClusterGpuUtilizationPct, 2);
        Assert.Equal(expAfter.GetProperty("fragmentationIndex").GetDouble(), cons.AfterConsolidated.Summary.FragmentationIndex, 3);
        Assert.Equal(expAfter.GetProperty("strandingRatio").GetDouble(), afterStranding.StrandingRatio, 4);
        Assert.Equal(expAfter.GetProperty("nvLinkLocalityPct").GetDouble(), cons.AfterConsolidated.Summary.NvLinkLocalityPct, 2);
        Assert.Equal(expAfter.GetProperty("totalHourlyCostUsd").GetDouble(), cons.AfterConsolidated.Summary.TotalHourlyCostUsd, 2);
        Assert.Equal(expAfter.GetProperty("spotNodeCount").GetInt32(), cons.AfterConsolidated.Summary.SpotNodeCount);
        Assert.Equal(expAfter.GetProperty("onDemandNodeCount").GetInt32(), cons.AfterConsolidated.Summary.OnDemandNodeCount);

        var expSave = root.GetProperty("savings");
        Assert.Equal(expSave.GetProperty("nodesPoweredDown").GetInt32(), cons.NodesPoweredDown);
        Assert.Equal(expSave.GetProperty("podsEvictedAndRepacked").GetInt32(), cons.PodsEvictedAndRepacked);
        Assert.Equal(expSave.GetProperty("nodesConvertedToSpot").GetInt32(), cons.NodesConvertedToSpot);
        Assert.Equal(expSave.GetProperty("hourlySavingsUsd").GetDouble(), cons.HourlySavingsUsd, 2);
        Assert.Equal(expSave.GetProperty("costSavingsPct").GetDouble(), cons.CostSavingsPct, 2);
        Assert.Equal(expSave.GetProperty("monthlySavingsUsd").GetDouble(), cons.MonthlySavingsUsd, 2);
        Assert.Equal(expSave.GetProperty("annualSavingsUsd").GetDouble(), cons.AnnualSavingsUsd, 2);
        Assert.Equal(expSave.GetProperty("gpuUtilizationGainPct").GetDouble(), cons.GpuUtilizationGainPct, 2);
        Assert.Equal(expSave.GetProperty("fragmentationReductionPct").GetDouble(), cons.FragmentationReductionPct, 2);
    }

    [Fact]
    public async Task PostEvaluateDrainPdb_Endpoint_ReturnsApprovedAndBlockedParity()
    {
        var okResp = await _client.PostAsJsonAsync(
            "/api/v1/evaluate-drain-pdb",
            new EvaluateNodeDrainRequest("llm-training-mig-mix", "gpu-h100-b2"),
            JsonOpts);
        Assert.Equal(HttpStatusCode.OK, okResp.StatusCode);
        var approved = await okResp.Content.ReadFromJsonAsync<EvaluateNodeDrainResponse>(JsonOpts);
        Assert.NotNull(approved);
        Assert.True(approved.DrainAllowed);
        Assert.Equal(8, approved.EvictedAndRescheduled);

        var blockedResp = await _client.PostAsJsonAsync(
            "/api/v1/evaluate-drain-pdb",
            new EvaluateNodeDrainRequest("llm-training-mig-mix", "gpu-h100-a1"),
            JsonOpts);
        Assert.Equal(HttpStatusCode.OK, blockedResp.StatusCode);
        var blocked = await blockedResp.Content.ReadFromJsonAsync<EvaluateNodeDrainResponse>(JsonOpts);
        Assert.NotNull(blocked);
        Assert.False(blocked.DrainAllowed);
        Assert.Equal(1, blocked.PdbBlockedPods);
    }

    [Fact]
    public async Task PostEvaluateDrainPdb_EmptyTargetNode_ReturnsBadRequest()
    {
        var resp = await _client.PostAsJsonAsync(
            "/api/v1/evaluate-drain-pdb",
            new EvaluateNodeDrainRequest("llm-training-mig-mix", ""),
            JsonOpts);
        Assert.Equal(HttpStatusCode.BadRequest, resp.StatusCode);
    }
}
