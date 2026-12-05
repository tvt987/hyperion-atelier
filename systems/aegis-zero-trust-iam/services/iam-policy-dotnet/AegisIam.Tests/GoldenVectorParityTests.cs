using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using AegisIam.Api.Engine;
using AegisIam.Api.Models;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace AegisIam.Tests;

public sealed class GoldenVectorParityTests : IClassFixture<WebApplicationFactory<Program>>
{
    private static readonly JsonSerializerOptions CaseInsensitiveJson = new()
    {
        PropertyNameCaseInsensitive = true,
    };

    private static readonly GoldenVectorsDocument Golden = LoadGoldenVectors();

    private readonly ZanzibarRebacEngine _rebac = new();
    private readonly PolicyPrecedenceEngine _policy = new();
    private readonly SpiffeAuthEngine _spiffe = new();
    private readonly BreachGraphEngine _breach;
    private readonly HttpClient _client;

    public GoldenVectorParityTests(WebApplicationFactory<Program> factory)
    {
        _breach = new BreachGraphEngine(_rebac);
        _client = factory.CreateClient();
    }

    private static GoldenVectorsDocument LoadGoldenVectors()
    {
        var dir = new DirectoryInfo(AppContext.BaseDirectory);
        while (dir is not null)
        {
            var candidate = Path.Combine(dir.FullName, "tests", "golden_vectors.json");
            if (File.Exists(candidate))
            {
                var json = File.ReadAllText(candidate);
                return JsonSerializer.Deserialize<GoldenVectorsDocument>(json, CaseInsensitiveJson)
                    ?? throw new InvalidOperationException("Failed to deserialize tests/golden_vectors.json");
            }

            dir = dir.Parent;
        }

        throw new FileNotFoundException("Could not locate tests/golden_vectors.json in ancestor directories.");
    }

    public static IEnumerable<object[]> RebacVectorIds() =>
        Golden.RebacVectors.Select(v => new object[] { v.Id });

    public static IEnumerable<object[]> PolicyVectorIds() =>
        Golden.PolicyPrecedenceVectors.Select(v => new object[] { v.Id });

    public static IEnumerable<object[]> SvidChainVectorIds() =>
        Golden.SvidChainVectors.Select(v => new object[] { v.Id });

    public static IEnumerable<object[]> BlastRadiusVectorIds() =>
        Golden.BlastRadiusVectors.Select(v => new object[] { v.Id });

    [Fact]
    public void GoldenVectorsSchema_ContainsAllWave11Sections()
    {
        Assert.Equal("11.0.0", Golden.SchemaVersion);
        Assert.Equal("aegis-zero-trust-iam", Golden.System);
        Assert.True(Golden.RebacVectors.Count >= 12);
        Assert.True(Golden.PolicyPrecedenceVectors.Count >= 8);
        Assert.True(Golden.SvidChainVectors.Count >= 8);
        Assert.True(Golden.BlastRadiusVectors.Count >= 6);
    }

    [Theory]
    [MemberData(nameof(RebacVectorIds))]
    public void RebacGoldenVector_MatchesExactParity(string vectorId)
    {
        var vec = Golden.RebacVectors.Single(v => v.Id == vectorId);
        var result = _rebac.Check(new RebacCheckRequest(
            Subject: vec.Subject,
            Relation: vec.Relation,
            ObjectId: vec.ObjectId,
            AdditionalTuples: vec.AdditionalTuples,
            ReplaceDefaultTuples: vec.ReplaceDefaultTuples,
            Context: vec.Context));

        Assert.Equal(vec.ExpectedAllowed, result.Allowed);
        Assert.Equal(vec.ExpectedCycleDetected, result.CycleDetected);
        Assert.True(result.CyclesBroken >= vec.ExpectedMinCyclesBroken);
        Assert.Equal(vec.ExpectedDeniedReason, result.DeniedReason);

        if (vec.ExpectedRuleType is not null)
        {
            Assert.Contains(result.ProofTrace, s => string.Equals(s.RuleType, vec.ExpectedRuleType, StringComparison.Ordinal));
        }
        else
        {
            Assert.Empty(result.ProofTrace);
        }
    }

    [Theory]
    [MemberData(nameof(PolicyVectorIds))]
    public void PolicyPrecedenceGoldenVector_MatchesExactParity(string vectorId)
    {
        var vec = Golden.PolicyPrecedenceVectors.Single(v => v.Id == vectorId);
        var result = _policy.Evaluate(vec.Request);

        Assert.Equal(vec.ExpectedEffect, result.Effect);
        Assert.Equal(vec.ExpectedOutcome, result.PrecedenceOutcome);
        Assert.Equal(vec.ExpectedWinningRuleId, result.WinningRuleId);

        if (!string.IsNullOrEmpty(vec.ExpectedFailedConstraint))
        {
            Assert.Contains(vec.ExpectedFailedConstraint, result.FailedAbacConstraints);
        }
    }

    [Theory]
    [MemberData(nameof(SvidChainVectorIds))]
    public void SvidChainGoldenVector_MatchesExactParity(string vectorId)
    {
        var vec = Golden.SvidChainVectors.Single(v => v.Id == vectorId);
        var result = _spiffe.VerifySvidChain(vec.Request);

        Assert.Equal(vec.ExpectedValid, result.Valid);
        Assert.Equal(vec.ExpectedReasonCode, result.ReasonCode);
        Assert.Equal(vec.ExpectedNeedsRotation, result.NeedsRotation);
        Assert.Equal(vec.ExpectedTtlMinutes, result.TtlMinutes, precision: 2);
    }

    [Fact]
    public void SvidRotationBenchmarks_MatchGoldenVectorExactly()
    {
        var b = Golden.SvidRotationBenchmarks;
        var result = _spiffe.EvaluateRotation(new SvidRotationRequest(
            ActiveSvidTtlMinutes: b.ActiveSvidTtlMinutes,
            StaticKeyTtlDays: b.StaticKeyTtlDays,
            AttackerMedianPivotMinutes: b.AttackerMedianPivotMinutes));

        Assert.Equal(b.ExpectedReductionFactorVsStatic, result.ActiveReductionFactorVsStatic);
        Assert.Equal(b.ExpectedExposureReductionPercent, result.ActiveExposureReductionPercent);
        Assert.Equal(b.ExpectedActiveExploitProbPercent, result.ActiveExploitationProbabilityPercent);
        Assert.Equal(b.ExpectedStaticExploitProbPercent, result.StaticExploitationProbabilityPercent);
    }

    [Theory]
    [MemberData(nameof(BlastRadiusVectorIds))]
    public void BlastRadiusGoldenVector_MatchesExactParity(string vectorId)
    {
        var vec = Golden.BlastRadiusVectors.Single(v => v.Id == vectorId);
        var result = _breach.Simulate(new BreachSimulationRequest(
            CompromisedIdentityId: vec.CompromisedIdentityId,
            ArchitectureMode: vec.ArchitectureMode,
            AuthMethod: vec.AuthMethod,
            SvidTtlMinutes: vec.SvidTtlMinutes,
            RequireMtls: !string.Equals(vec.ArchitectureMode, "flat-vpn", StringComparison.Ordinal),
            EnforceRebac: string.Equals(vec.ArchitectureMode, "zero-trust-spiffe-rebac", StringComparison.Ordinal),
            EnforcePasskeyStepUp: string.Equals(vec.ArchitectureMode, "zero-trust-spiffe-rebac", StringComparison.Ordinal)));

        Assert.Equal(vec.ExpectedFlatVpnReachableAssets, result.FlatVpnBaseline.ReachableAssets);
        Assert.Equal(vec.ExpectedFlatVpnCrownJewels, result.FlatVpnBaseline.ReachableCrownJewels);
        Assert.Equal(vec.ExpectedActiveReachableAssets, result.ActiveMetrics.ReachableAssets);
        Assert.Equal(vec.ExpectedActiveCrownJewels, result.ActiveMetrics.ReachableCrownJewels);
        Assert.Equal(vec.ExpectedAssetReductionPercent, result.TotalAssetReductionPercent);
        Assert.Equal(vec.ExpectedCrownJewelReductionPercent, result.CrownJewelReductionPercent);
        Assert.Equal(vec.ExpectedAvoidedLossUsd, result.AvoidedLossUsd);
        Assert.Equal(vec.ExpectedActiveGraphRiskScore, BreachGraphEngine.ComputeBlastGraphRiskScore(result.ActiveMetrics));
        Assert.Equal(vec.ExpectedFlatVpnGraphRiskScore, BreachGraphEngine.ComputeBlastGraphRiskScore(result.FlatVpnBaseline));
    }

    [Fact]
    public async Task EvaluatePolicyEndpoint_ExplicitDenyOverridesAllowOverHttp()
    {
        var req = Golden.PolicyPrecedenceVectors[0].Request;
        var response = await _client.PostAsJsonAsync("/api/v1/evaluate-policy", req);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var payload = await response.Content.ReadFromJsonAsync<PolicyEvaluationResponse>();
        Assert.NotNull(payload);
        Assert.Equal("DENY", payload.Effect);
        Assert.Equal("EXPLICIT_DENY", payload.PrecedenceOutcome);
        Assert.Equal("DENY-CONTRACTOR-CROWN-VAULTS", payload.WinningRuleId);
    }

    [Fact]
    public async Task VerifySvidChainEndpoint_VerifiesValidAndRevokedOverHttp()
    {
        var validReq = Golden.SvidChainVectors[0].Request;
        var validResp = await _client.PostAsJsonAsync("/api/v1/verify-svid-chain", validReq);
        Assert.Equal(HttpStatusCode.OK, validResp.StatusCode);
        var validPayload = await validResp.Content.ReadFromJsonAsync<SvidChainVerificationResponse>();
        Assert.NotNull(validPayload);
        Assert.True(validPayload.Valid);
        Assert.Equal("MTLS_SVID_VERIFIED", validPayload.ReasonCode);

        var revokedReq = Golden.SvidChainVectors[5].Request;
        var revokedResp = await _client.PostAsJsonAsync("/api/v1/verify-svid-chain", revokedReq);
        Assert.Equal(HttpStatusCode.OK, revokedResp.StatusCode);
        var revokedPayload = await revokedResp.Content.ReadFromJsonAsync<SvidChainVerificationResponse>();
        Assert.NotNull(revokedPayload);
        Assert.False(revokedPayload.Valid);
        Assert.Equal("SVID_REVOKED", revokedPayload.ReasonCode);
    }

    private sealed record GoldenVectorsDocument(
        string SchemaVersion,
        string System,
        IReadOnlyList<RebacVector> RebacVectors,
        IReadOnlyList<PolicyVector> PolicyPrecedenceVectors,
        IReadOnlyList<SvidChainVector> SvidChainVectors,
        SvidRotationBenchmark SvidRotationBenchmarks,
        IReadOnlyList<BlastRadiusVector> BlastRadiusVectors);

    private sealed record RebacVector(
        string Id,
        string Subject,
        string Relation,
        string ObjectId,
        bool ReplaceDefaultTuples,
        IReadOnlyList<RelationTuple> AdditionalTuples,
        CaveatContext Context,
        bool ExpectedAllowed,
        string? ExpectedRuleType,
        bool ExpectedCycleDetected,
        int ExpectedMinCyclesBroken,
        string? ExpectedDeniedReason);

    private sealed record PolicyVector(
        string Id,
        PolicyEvaluationRequest Request,
        string ExpectedEffect,
        string ExpectedOutcome,
        string? ExpectedWinningRuleId,
        string? ExpectedFailedConstraint);

    private sealed record SvidChainVector(
        string Id,
        SvidChainVerificationRequest Request,
        bool ExpectedValid,
        string ExpectedReasonCode,
        bool ExpectedNeedsRotation,
        double ExpectedTtlMinutes);

    private sealed record SvidRotationBenchmark(
        int ActiveSvidTtlMinutes,
        int StaticKeyTtlDays,
        double AttackerMedianPivotMinutes,
        double ExpectedReductionFactorVsStatic,
        double ExpectedExposureReductionPercent,
        double ExpectedActiveExploitProbPercent,
        double ExpectedStaticExploitProbPercent);

    private sealed record BlastRadiusVector(
        string Id,
        string CompromisedIdentityId,
        string ArchitectureMode,
        string AuthMethod,
        int SvidTtlMinutes,
        int ExpectedFlatVpnReachableAssets,
        int ExpectedFlatVpnCrownJewels,
        int ExpectedActiveReachableAssets,
        int ExpectedActiveCrownJewels,
        double ExpectedAssetReductionPercent,
        double ExpectedCrownJewelReductionPercent,
        double ExpectedAvoidedLossUsd,
        double ExpectedActiveGraphRiskScore,
        double ExpectedFlatVpnGraphRiskScore);
}
