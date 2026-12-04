using System.Net;
using System.Net.Http.Json;
using ChronoBft.Api.Models;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace ChronoBft.Tests;

public sealed class ApiEndpointsTests : IClassFixture<WebApplicationFactory<Program>>
{
    private readonly HttpClient _client;

    public ApiEndpointsTests(WebApplicationFactory<Program> factory)
    {
        _client = factory.CreateClient();
    }

    [Fact]
    public async Task GetHealth_ReturnsHealthyMetadata()
    {
        HttpResponseMessage response = await _client.GetAsync("/api/v1/health");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        HealthResponse? body = await response.Content.ReadFromJsonAsync<HealthResponse>();
        Assert.NotNull(body);
        Assert.Equal("healthy", body.Status);
        Assert.Equal("chrono-consensus-bft", body.Service);
        Assert.Equal("3.0.0", body.Version);
        Assert.Contains("3f + 1", body.Invariant);
    }

    [Fact]
    public async Task PostRunRound_ValidRequest_ReturnsCommittedThreeChain()
    {
        HttpResponseMessage response = await _client.PostAsJsonAsync("/api/v1/run-round", new RunRoundRequest(
            ValidatorCount: 13,
            View: 3,
            Height: 120,
            NetworkDelayMs: 110
        ));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        RoundExecutionResult? body = await response.Content.ReadFromJsonAsync<RoundExecutionResult>();
        Assert.NotNull(body);
        Assert.True(body.Metrics.Committed);
        Assert.Equal(13, body.Validators.Count);
        Assert.Equal(4, body.Phases.Count);
    }

    [Fact]
    public async Task PostRunRound_SilentLeader_RecoversViaPacemaker()
    {
        HttpResponseMessage response = await _client.PostAsJsonAsync("/api/v1/run-round", new RunRoundRequest(
            ValidatorCount: 10,
            View: 4,
            Height: 130,
            SilentLeader: true
        ));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        RoundExecutionResult? body = await response.Content.ReadFromJsonAsync<RoundExecutionResult>();
        Assert.NotNull(body);
        Assert.True(body.Pacemaker.Triggered);
        Assert.True(body.Pacemaker.Recovered);
        Assert.Equal(5, body.Pacemaker.EffectiveView);
    }

    [Fact]
    public async Task PostRunRound_InvalidValidatorCount_ReturnsBadRequest()
    {
        HttpResponseMessage response = await _client.PostAsJsonAsync("/api/v1/run-round", new RunRoundRequest(
            ValidatorCount: 2
        ));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task PostInjectByzantine_Equivocation_ReturnsFraudProofsAndSlashing()
    {
        HttpResponseMessage response = await _client.PostAsJsonAsync("/api/v1/inject-byzantine", new InjectByzantineRequest(
            ValidatorCount: 13,
            View: 2,
            Height: 145,
            EquivocatingCount: 2,
            TargetLeader: true,
            AttackType: "EQUIVOCATION"
        ));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        ByzantineInjectionResult? body = await response.Content.ReadFromJsonAsync<ByzantineInjectionResult>();
        Assert.NotNull(body);
        Assert.Equal(2, body.FraudProofs.Count);
        Assert.InRange(body.SlashingSummary.CorrelatedSlashPercent, 5.0, 33.0);
        Assert.True(body.SlashingSummary.SafetyPreserved);
        Assert.True(body.PostAttackRound.Metrics.Committed);
    }

    [Fact]
    public async Task PostInjectByzantine_InvalidAttackType_ReturnsBadRequest()
    {
        HttpResponseMessage response = await _client.PostAsJsonAsync("/api/v1/inject-byzantine", new InjectByzantineRequest(
            ValidatorCount: 13,
            EquivocatingCount: 1,
            AttackType: "INVALID"
        ));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task PostPartitionMatrix_ValidRequest_ReturnsProofAndCharts()
    {
        HttpResponseMessage response = await _client.PostAsJsonAsync("/api/v1/partition-matrix", new PartitionMatrixRequest(
            ValidatorCount: 16,
            NetworkDelayMs: 120
        ));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        PartitionMatrixResult? body = await response.Content.ReadFromJsonAsync<PartitionMatrixResult>();
        Assert.NotNull(body);
        Assert.True(body.InvariantProof.IntersectionGuaranteed);
        Assert.Equal(5, body.InvariantProof.MaxFaultsF);
        Assert.Equal(11, body.InvariantProof.QuorumThreshold);
        Assert.NotEmpty(body.LatencyCurve);
        Assert.NotEmpty(body.PhaseDiagram);
    }

    [Fact]
    public async Task PostPartitionMatrix_InvalidValidatorCount_ReturnsBadRequest()
    {
        HttpResponseMessage response = await _client.PostAsJsonAsync("/api/v1/partition-matrix", new PartitionMatrixRequest(
            ValidatorCount: 99
        ));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task PostExportEvidence_ValidRequest_ReturnsCometBftBundle()
    {
        HttpResponseMessage response = await _client.PostAsJsonAsync("/api/v1/export-evidence", new ExportEvidenceRequest(
            ValidatorCount: 13,
            ChainId: "chrono-api-export-1",
            View: 5,
            Height: 300,
            EquivocatingCount: 2
        ));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        EvidenceExportBundle? body = await response.Content.ReadFromJsonAsync<EvidenceExportBundle>();
        Assert.NotNull(body);
        Assert.Equal("chrono-api-export-1", body.CometBftGenesis.ChainId);
        Assert.Equal(13, body.CometBftGenesis.Validators.Count);
        Assert.Equal(2, body.SlashingEvidenceBundle.Count);
        Assert.Equal(64, body.BundleChecksumSha256.Length);
    }

    [Fact]
    public async Task PostExportEvidence_InvalidValidatorCount_ReturnsBadRequest()
    {
        HttpResponseMessage response = await _client.PostAsJsonAsync("/api/v1/export-evidence", new ExportEvidenceRequest(
            ValidatorCount: 3
        ));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Theory]
    [InlineData(7)]
    [InlineData(13)]
    [InlineData(19)]
    [InlineData(22)]
    public async Task PostRunRound_AcrossValidatorRingSizes_CommitsCleanly(int n)
    {
        HttpResponseMessage response = await _client.PostAsJsonAsync("/api/v1/run-round", new RunRoundRequest(
            ValidatorCount: n,
            View: 1,
            Height: 100
        ));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        RoundExecutionResult? body = await response.Content.ReadFromJsonAsync<RoundExecutionResult>();
        Assert.NotNull(body);
        Assert.Equal(n, body.Validators.Count);
        Assert.True(body.Metrics.Committed);
    }
}
