using System.Net;
using System.Net.Http.Json;
using AegisIam.Api.Engine;
using AegisIam.Api.Models;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace AegisIam.Tests;

public sealed class ApiIntegrationTests : IClassFixture<WebApplicationFactory<Program>>
{
    private readonly HttpClient _client;

    public ApiIntegrationTests(WebApplicationFactory<Program> factory)
    {
        _client = factory.CreateClient();
    }

    [Fact]
    public async Task HealthEndpoint_Returns200WithTopologySummary()
    {
        var response = await _client.GetAsync("/api/v1/health");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var payload = await response.Content.ReadFromJsonAsync<HealthResponse>();
        Assert.NotNull(payload);
        Assert.Equal("aegis-zero-trust-iam", payload.Service);
        Assert.Equal("3.0.0", payload.Version);
        Assert.Equal("healthy", payload.Status);
        Assert.Equal(27, payload.TotalTopologyNodes);
        Assert.Equal(22, payload.InfrastructureAssetCount);
        Assert.Equal(11, payload.CrownJewelCount);
        Assert.Equal(5, payload.Endpoints.Count);
    }

    [Fact]
    public async Task CheckRebacEndpoint_AllowsValidTransitiveTuple()
    {
        var req = new RebacCheckRequest("user:bob", "viewer", "vault:ledger-db");
        var response = await _client.PostAsJsonAsync("/api/v1/check-rebac", req);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var payload = await response.Content.ReadFromJsonAsync<RebacCheckResponse>();
        Assert.NotNull(payload);
        Assert.True(payload.Allowed);
        Assert.NotEmpty(payload.ProofTrace);
        Assert.False(payload.CycleDetected);
    }

    [Fact]
    public async Task CheckRebacEndpoint_DeniesUnauthorizedContractorOnKms()
    {
        var req = new RebacCheckRequest("user:dave", "quorum_signer", "vault:kms-root-hsm");
        var response = await _client.PostAsJsonAsync("/api/v1/check-rebac", req);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var payload = await response.Content.ReadFromJsonAsync<RebacCheckResponse>();
        Assert.NotNull(payload);
        Assert.False(payload.Allowed);
        Assert.NotNull(payload.DeniedReason);
    }

    [Fact]
    public async Task CheckRebacEndpoint_HandlesCycleSafelyOverHttp()
    {
        var req = new RebacCheckRequest(
            Subject: "user:nobody",
            Relation: "viewer",
            ObjectId: "vault:cycle",
            AdditionalTuples:
            [
                new("group:c1#member", "member", "group:c2"),
                new("group:c2#member", "member", "group:c1"),
                new("group:c1#member", "viewer", "vault:cycle"),
            ],
            ReplaceDefaultTuples: true);

        var response = await _client.PostAsJsonAsync("/api/v1/check-rebac", req);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var payload = await response.Content.ReadFromJsonAsync<RebacCheckResponse>();
        Assert.NotNull(payload);
        Assert.False(payload.Allowed);
        Assert.True(payload.CycleDetected);
        Assert.True(payload.CyclesBroken >= 1);
    }

    [Fact]
    public async Task CheckRebacEndpoint_EnforcesPasskeyCaveatOverHttp()
    {
        var req = new RebacCheckRequest(
            Subject: "user:alice",
            Relation: "quorum_signer",
            ObjectId: "vault:spire-ca-root",
            Context: new CaveatContext(MtlsVerified: true, SvidTtlMinutes: 15, PasskeyVerified: false));

        var response = await _client.PostAsJsonAsync("/api/v1/check-rebac", req);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var payload = await response.Content.ReadFromJsonAsync<RebacCheckResponse>();
        Assert.NotNull(payload);
        Assert.False(payload.Allowed);
        Assert.Equal("CAVEAT_FAILED_FIDO2_PASSKEY_REQUIRED", payload.DeniedReason);
    }

    [Fact]
    public async Task SimulateBreachEndpoint_Returns91PercentReductionForDave()
    {
        var req = new BreachSimulationRequest("user:dave", "zero-trust-spiffe-rebac", "sms-otp", 15);
        var response = await _client.PostAsJsonAsync("/api/v1/simulate-breach", req);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var payload = await response.Content.ReadFromJsonAsync<BreachSimulationResponse>();
        Assert.NotNull(payload);
        Assert.Equal(22, payload.FlatVpnBaseline.ReachableAssets);
        Assert.Equal(2, payload.ZeroTrustComparison.ReachableAssets);
        Assert.Equal(90.9, payload.TotalAssetReductionPercent);
        Assert.Equal(100.0, payload.CrownJewelReductionPercent);
    }

    [Fact]
    public async Task SimulateBreachEndpoint_Returns91PercentCrownJewelReductionForBob()
    {
        var req = new BreachSimulationRequest("user:bob", "zero-trust-spiffe-rebac", "platform-passkey", 15);
        var response = await _client.PostAsJsonAsync("/api/v1/simulate-breach", req);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var payload = await response.Content.ReadFromJsonAsync<BreachSimulationResponse>();
        Assert.NotNull(payload);
        Assert.Equal(1, payload.ZeroTrustComparison.ReachableCrownJewels);
        Assert.Equal(90.9, payload.CrownJewelReductionPercent);
    }

    [Fact]
    public async Task SimulateBreachEndpoint_FlatVpnExposesAllCrownJewels()
    {
        var req = new BreachSimulationRequest("user:dave", "flat-vpn", "sms-otp", 129_600);
        var response = await _client.PostAsJsonAsync("/api/v1/simulate-breach", req);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var payload = await response.Content.ReadFromJsonAsync<BreachSimulationResponse>();
        Assert.NotNull(payload);
        Assert.Equal(11, payload.ActiveMetrics.ReachableCrownJewels);
        Assert.Equal(100.0, payload.ActiveMetrics.ExposureScorePercent);
    }

    [Fact]
    public async Task SvidRotationEndpoint_ReturnsExposureProfilesAndAuthMatrix()
    {
        var req = new SvidRotationRequest(ActiveSvidTtlMinutes: 15, StaticKeyTtlDays: 90);
        var response = await _client.PostAsJsonAsync("/api/v1/svid-rotation", req);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var payload = await response.Content.ReadFromJsonAsync<SvidRotationResponse>();
        Assert.NotNull(payload);
        Assert.Equal(8640.0, payload.ActiveReductionFactorVsStatic);
        Assert.Equal(4, payload.ExposureProfiles.Count);
        Assert.Equal(6, payload.AuthMethodComparison.Count);
    }

    [Fact]
    public async Task ExportPolicyEndpoint_ReturnsAllThreeEnterprisePolicyFormats()
    {
        var req = new PolicyExportRequest("aegis.swiss", 15, true, true);
        var response = await _client.PostAsJsonAsync("/api/v1/export-policy", req);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var payload = await response.Content.ReadFromJsonAsync<PolicyExportResponse>();
        Assert.NotNull(payload);
        Assert.Equal("aegis.swiss", payload.TrustDomain);
        Assert.Contains("schema 1.1", payload.OpenFgaDsl, StringComparison.Ordinal);
        Assert.Contains("package aegis.zerotrust.authz", payload.OpaRegoV1, StringComparison.Ordinal);
        Assert.Contains("spiffe://aegis.swiss/", payload.SpiffeTrustBundleJson, StringComparison.Ordinal);
    }

    [Theory]
    [InlineData("user:dave", "gw:edge-envoy", "invoke", true)]
    [InlineData("user:bob", "gw:api-payments", "invoke", true)]
    [InlineData("user:alice", "gw:admin-bastion", "invoke", true)]
    [InlineData("user:carol", "gw:admin-bastion", "invoke", false)]
    [InlineData("workload:ci-runner", "gw:ci-relay", "invoke", true)]
    public async Task CheckRebacEndpoint_GatewayAccessMatrix(string subject, string gateway, string relation, bool expected)
    {
        var response = await _client.PostAsJsonAsync("/api/v1/check-rebac", new RebacCheckRequest(subject, relation, gateway));
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var payload = await response.Content.ReadFromJsonAsync<RebacCheckResponse>();
        Assert.NotNull(payload);
        Assert.Equal(expected, payload.Allowed);
    }

    [Fact]
    public void EnterpriseTopology_InvariantsAreConsistent()
    {
        Assert.Equal(27, EnterpriseTopology.Nodes.Count);
        Assert.Equal(22, EnterpriseTopology.InfrastructureAssetCount);
        Assert.Equal(11, EnterpriseTopology.CrownJewelCount);
        Assert.Equal(EnterpriseTopology.Nodes.Count, EnterpriseTopology.Nodes.Select(n => n.Id).Distinct(StringComparer.Ordinal).Count());
        Assert.All(EnterpriseTopology.Edges, e =>
        {
            Assert.NotNull(EnterpriseTopology.FindNode(e.From));
            Assert.NotNull(EnterpriseTopology.FindNode(e.To));
        });
    }
}
