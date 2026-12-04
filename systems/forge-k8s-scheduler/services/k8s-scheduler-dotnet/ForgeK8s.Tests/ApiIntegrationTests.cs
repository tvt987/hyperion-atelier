using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using ForgeK8s.Api.Models;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace ForgeK8s.Tests;

public sealed class ApiIntegrationTests : IClassFixture<WebApplicationFactory<Program>>
{
    private readonly HttpClient _client;
    private static readonly JsonSerializerOptions JsonOpts = new(JsonSerializerDefaults.Web)
    {
        Converters = { new JsonStringEnumConverter() }
    };

    public ApiIntegrationTests(WebApplicationFactory<Program> factory)
    {
        _client = factory.CreateClient();
    }

    [Fact]
    public async Task GetHealth_Returns200WithEngineMetadata()
    {
        var response = await _client.GetAsync("/api/v1/health");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var body = await response.Content.ReadFromJsonAsync<HealthResponse>(JsonOpts);
        Assert.NotNull(body);
        Assert.Equal("forge-k8s-scheduler", body.Service);
        Assert.Equal("3.0.0", body.Version);
        Assert.Equal("healthy", body.Status);
        Assert.Equal(4, body.Scenarios.Count);
        Assert.True(body.SchedulerPlugins.Count >= 6);
    }

    [Fact]
    public async Task PostScheduleWorkload_DefaultPayload_Returns200AndScheduledPods()
    {
        var req = new ScheduleWorkloadRequest("llm-training-mig-mix", ScoringStrategy.MostAllocated, true, true, true);
        var response = await _client.PostAsJsonAsync("/api/v1/schedule-workload", req, JsonOpts);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = await response.Content.ReadFromJsonAsync<ScheduleWorkloadResponse>(JsonOpts);
        Assert.NotNull(body);
        Assert.Equal(0, body.Summary.PendingPods);
        Assert.Equal(8, body.Nodes.Count);
        Assert.True(body.Summary.ScheduledPods >= 10);
    }

    [Fact]
    public async Task PostScheduleWorkload_LeastAllocatedShowsHigherFragmentationThanMostAllocated()
    {
        var resMost = await _client.PostAsJsonAsync("/api/v1/schedule-workload",
            new ScheduleWorkloadRequest("llm-training-mig-mix", ScoringStrategy.MostAllocated, true, true, true), JsonOpts);
        var resLeast = await _client.PostAsJsonAsync("/api/v1/schedule-workload",
            new ScheduleWorkloadRequest("llm-training-mig-mix", ScoringStrategy.LeastAllocated, false, false, false), JsonOpts);

        var most = await resMost.Content.ReadFromJsonAsync<ScheduleWorkloadResponse>(JsonOpts);
        var least = await resLeast.Content.ReadFromJsonAsync<ScheduleWorkloadResponse>(JsonOpts);

        Assert.NotNull(most);
        Assert.NotNull(least);
        Assert.True(least.Summary.FragmentationIndex > most.Summary.FragmentationIndex);
    }

    [Fact]
    public async Task PostScheduleWorkload_RejectsExcessiveCustomPods()
    {
        var tooManyPods = Enumerable.Range(0, 260)
            .Select(i => new WorkloadPodSpec($"p-{i}", "w", "ns", null, 100, 1, 1, 0, MigProfile.None, GpuArchitecture.H100_80GB, false, true, []))
            .ToList();

        var response = await _client.PostAsJsonAsync("/api/v1/schedule-workload",
            new ScheduleWorkloadRequest("custom", CustomPods: tooManyPods), JsonOpts);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task PostScheduleWorkload_RejectsExcessiveCustomNodes()
    {
        var tooManyNodes = Enumerable.Range(0, 65)
            .Select(i => new ClusterNodeSpec($"n-{i}", "r1", "us-east-1a", "nv-a", GpuArchitecture.H100_80GB, 8, 80, 900, 192, 2048, "p5.48xlarge", 98.32, 44.2, CapacityType.OnDemand, []))
            .ToList();

        var response = await _client.PostAsJsonAsync("/api/v1/schedule-workload",
            new ScheduleWorkloadRequest("custom", CustomNodes: tooManyNodes), JsonOpts);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task PostConsolidateCluster_Returns200WithFinOpsSavingsAbove38Percent()
    {
        var response = await _client.PostAsJsonAsync("/api/v1/consolidate-cluster",
            new ConsolidateClusterRequest("llm-training-mig-mix", true, true), JsonOpts);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = await response.Content.ReadFromJsonAsync<ConsolidateClusterResponse>(JsonOpts);
        Assert.NotNull(body);
        Assert.True(body.CostSavingsPct >= 38.0);
        Assert.True(body.NodesPoweredDown >= 2);
        Assert.NotEmpty(body.Actions);
    }

    [Theory]
    [InlineData(2.0)]
    [InlineData(105.0)]
    public async Task PostConsolidateCluster_RejectsOutOfRangeThreshold(double threshold)
    {
        var response = await _client.PostAsJsonAsync("/api/v1/consolidate-cluster",
            new ConsolidateClusterRequest("llm-training-mig-mix", UnderutilizedGpuThresholdPct: threshold), JsonOpts);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task PostGangDeadlockCompare_Returns200AndZeroAtomicDeadlocks()
    {
        var response = await _client.PostAsJsonAsync("/api/v1/gang-deadlock-compare",
            new GangDeadlockCompareRequest("llm-training-mig-mix", 4, true), JsonOpts);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = await response.Content.ReadFromJsonAsync<GangDeadlockCompareResponse>(JsonOpts);
        Assert.NotNull(body);
        Assert.Equal(0, body.AtomicGangScheduler.DeadlockedGangs);
        Assert.True(body.DeadlocksEliminated >= 2);
        Assert.True(body.WastedGpusRecovered >= 16);
    }

    [Theory]
    [InlineData(1)]
    [InlineData(12)]
    public async Task PostGangDeadlockCompare_RejectsInvalidNodeCount(int nodes)
    {
        var response = await _client.PostAsJsonAsync("/api/v1/gang-deadlock-compare",
            new GangDeadlockCompareRequest("llm-training-mig-mix", AvailableH100Nodes: nodes), JsonOpts);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task PostExportManifests_Returns200WithPodGroupAndNodePoolYaml()
    {
        var response = await _client.PostAsJsonAsync("/api/v1/export-manifests",
            new ExportManifestsRequest("llm-training-mig-mix", Namespace: "ml-training", PodGroupName: "llama3-70b-fsdp", MinMember: 2, GpusPerPod: 8), JsonOpts);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = await response.Content.ReadFromJsonAsync<ExportManifestsResponse>(JsonOpts);
        Assert.NotNull(body);
        Assert.Equal(4, body.Documents.Count);
        Assert.Contains("kind: PodGroup", body.CombinedYaml);
        Assert.Contains("kind: NodePool", body.CombinedYaml);
    }

    [Theory]
    [InlineData(0, 8)]
    [InlineData(2, 16)]
    public async Task PostExportManifests_RejectsInvalidGangParameters(int minMember, int gpusPerPod)
    {
        var response = await _client.PostAsJsonAsync("/api/v1/export-manifests",
            new ExportManifestsRequest("llm-training-mig-mix", MinMember: minMember, GpusPerPod: gpusPerPod), JsonOpts);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }
}
