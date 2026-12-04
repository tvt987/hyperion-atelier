using AegisIam.Api.Engine;
using AegisIam.Api.Models;
using Xunit;

namespace AegisIam.Tests;

public sealed class BreachGraphEngineTests
{
    private readonly BreachGraphEngine _engine = new(new ZanzibarRebacEngine());

    [Fact]
    public void CompromisedContractorDave_ZeroTrustReducesTotalAssetsBy91PercentAndBlocksAllCrownJewels()
    {
        var result = _engine.Simulate(new BreachSimulationRequest(
            CompromisedIdentityId: "user:dave",
            ArchitectureMode: "zero-trust-spiffe-rebac",
            AuthMethod: "sms-otp",
            SvidTtlMinutes: 15));

        Assert.Equal(22, result.FlatVpnBaseline.ReachableAssets);
        Assert.Equal(11, result.FlatVpnBaseline.ReachableCrownJewels);
        Assert.Equal(2, result.ZeroTrustComparison.ReachableAssets);
        Assert.Equal(0, result.ZeroTrustComparison.ReachableCrownJewels);
        Assert.Equal(90.9, result.TotalAssetReductionPercent);
        Assert.Equal(100.0, result.CrownJewelReductionPercent);
        Assert.True(result.AvoidedLossUsd > 30_000_000);
        Assert.NotEmpty(result.ActiveMetrics.BlockedEdges);
    }

    [Fact]
    public void CompromisedPaymentsEngineerBob_ZeroTrustReducesCrownJewelsBy91Percent()
    {
        var result = _engine.Simulate(new BreachSimulationRequest(
            CompromisedIdentityId: "user:bob",
            ArchitectureMode: "zero-trust-spiffe-rebac",
            AuthMethod: "platform-passkey",
            SvidTtlMinutes: 15));

        Assert.Equal(11, result.FlatVpnBaseline.ReachableCrownJewels);
        Assert.Equal(1, result.ZeroTrustComparison.ReachableCrownJewels);
        Assert.Equal(90.9, result.CrownJewelReductionPercent);
        Assert.Contains(result.ZeroTrustComparison.CompromisedNodes, n => n.NodeId == "vault:ledger-db");
        Assert.DoesNotContain(result.ZeroTrustComparison.CompromisedNodes, n => n.NodeId == "vault:kms-root-hsm");
        Assert.DoesNotContain(result.ZeroTrustComparison.CompromisedNodes, n => n.NodeId == "vault:pci-cards");
    }

    [Fact]
    public void CompromisedSocAnalystCarol_ZeroTrustConfinesToAuditWormOnly()
    {
        var result = _engine.Simulate(new BreachSimulationRequest(
            CompromisedIdentityId: "user:carol",
            ArchitectureMode: "zero-trust-spiffe-rebac",
            AuthMethod: "totp",
            SvidTtlMinutes: 15));

        Assert.Equal(3, result.ZeroTrustComparison.ReachableAssets);
        Assert.Equal(1, result.ZeroTrustComparison.ReachableCrownJewels);
        Assert.Equal(90.9, result.CrownJewelReductionPercent);
        Assert.Contains(result.ZeroTrustComparison.CompromisedNodes, n => n.NodeId == "vault:audit-worm");
        Assert.Contains(result.ZeroTrustComparison.BlockedEdges, e => e.PolicyGate == "FIDO2_PASSKEY_STEPUP");
    }

    [Fact]
    public void CompromisedCiRunner_ZeroTrustBlocksAllCrownJewelsAndCutsBlastRadiusBy91Percent()
    {
        var result = _engine.Simulate(new BreachSimulationRequest(
            CompromisedIdentityId: "workload:ci-runner",
            ArchitectureMode: "zero-trust-spiffe-rebac",
            AuthMethod: "spiffe-svid",
            SvidTtlMinutes: 15));

        Assert.Equal(2, result.ZeroTrustComparison.ReachableAssets);
        Assert.Equal(0, result.ZeroTrustComparison.ReachableCrownJewels);
        Assert.Equal(90.9, result.TotalAssetReductionPercent);
        Assert.Equal(100.0, result.CrownJewelReductionPercent);
    }

    [Fact]
    public void CompromisedSreAlice_WithoutPasskeyStepUpBlockedAtAdminBastion()
    {
        var result = _engine.Simulate(new BreachSimulationRequest(
            CompromisedIdentityId: "user:alice",
            ArchitectureMode: "zero-trust-spiffe-rebac",
            AuthMethod: "sms-otp",
            SvidTtlMinutes: 15));

        Assert.Equal(0, result.ZeroTrustComparison.ReachableAssets);
        Assert.Equal(0, result.ZeroTrustComparison.ReachableCrownJewels);
        Assert.Contains(result.ZeroTrustComparison.BlockedEdges, e => e.To == "gw:admin-bastion" && e.PolicyGate == "FIDO2_PASSKEY_STEPUP");
    }

    [Fact]
    public void CompromisedSreAlice_WithHardwarePasskeyMarksInitialPhishingBlocked()
    {
        var result = _engine.Simulate(new BreachSimulationRequest(
            CompromisedIdentityId: "user:alice",
            ArchitectureMode: "zero-trust-spiffe-rebac",
            AuthMethod: "fido2-hardware-passkey",
            SvidTtlMinutes: 15));

        Assert.True(result.InitialAuthBlockedByPasskey);
        Assert.Equal(99.4, result.PhishingResistanceScore);
        Assert.True(result.ZeroTrustComparison.ReachableCrownJewels < result.FlatVpnBaseline.ReachableCrownJewels);
    }

    [Fact]
    public void FlatVpnMode_ExposesAll22InfrastructureAssetsAnd11CrownJewels()
    {
        var result = _engine.Simulate(new BreachSimulationRequest(
            CompromisedIdentityId: "user:dave",
            ArchitectureMode: "flat-vpn",
            AuthMethod: "sms-otp",
            SvidTtlMinutes: 129_600));

        Assert.Equal("flat-vpn", result.ActiveArchitectureMode);
        Assert.Equal(22, result.ActiveMetrics.ReachableAssets);
        Assert.Equal(11, result.ActiveMetrics.ReachableCrownJewels);
        Assert.Equal(100.0, result.ActiveMetrics.ExposureScorePercent);
        Assert.Empty(result.ActiveMetrics.BlockedEdges);
    }

    [Fact]
    public void StaleSvidTtl_TriggersSpiffeSvidTtlBlockGateAtMicroserviceRing()
    {
        var result = _engine.Simulate(new BreachSimulationRequest(
            CompromisedIdentityId: "user:bob",
            ArchitectureMode: "zero-trust-spiffe-rebac",
            AuthMethod: "platform-passkey",
            SvidTtlMinutes: 1440));

        Assert.Contains(result.ActiveMetrics.BlockedEdges, e => e.PolicyGate == "SPIFFE_SVID_TTL");
    }

    [Fact]
    public void PartialRbacMode_FallsBetweenFlatVpnAndZeroTrust()
    {
        var result = _engine.Simulate(new BreachSimulationRequest(
            CompromisedIdentityId: "user:bob",
            ArchitectureMode: "partial-rbac",
            AuthMethod: "platform-passkey",
            SvidTtlMinutes: 15,
            RequireMtls: true,
            EnforceRebac: false,
            EnforcePasskeyStepUp: false));

        Assert.Equal("partial-rbac", result.ActiveArchitectureMode);
        Assert.True(result.ActiveMetrics.ReachableAssets > result.ZeroTrustComparison.ReachableAssets);
        Assert.True(result.ActiveMetrics.ReachableAssets < result.FlatVpnBaseline.ReachableAssets);
        Assert.Contains(result.ActiveMetrics.BlockedEdges, e => e.PolicyGate == "HSM_QUORUM_GATE");
    }

    [Fact]
    public void MeanContainmentTime_IsSecondsInZeroTrustVsMonthsInFlatVpn()
    {
        var result = _engine.Simulate(new BreachSimulationRequest("user:dave"));

        Assert.True(result.ZeroTrustComparison.MeanContainmentSeconds < 15.0);
        Assert.True(result.FlatVpnBaseline.MeanContainmentSeconds > 15_000_000.0);
    }

    [Fact]
    public void UnknownCompromisedIdentity_FallsBackToDefaultContractorNode()
    {
        var result = _engine.Simulate(new BreachSimulationRequest("user:nonexistent"));

        Assert.Equal("user:dave", result.CompromisedIdentityId);
        Assert.Equal(2, result.ZeroTrustComparison.ReachableAssets);
    }

    [Fact]
    public void CustomTuples_CanDynamicallyExpandOrRestrictBreachReachability()
    {
        var elevatedTuples = new List<RelationTuple>
        {
            new("user:dave", "viewer", "vault:pii-directory", "valid_spiffe_svid"),
        };

        var result = _engine.Simulate(new BreachSimulationRequest(
            CompromisedIdentityId: "user:dave",
            ArchitectureMode: "zero-trust-spiffe-rebac",
            AuthMethod: "platform-passkey",
            SvidTtlMinutes: 15,
            CustomTuples: elevatedTuples));

        Assert.Contains(result.ZeroTrustComparison.CompromisedNodes, n => n.NodeId == "vault:pii-directory");
    }

    [Theory]
    [InlineData("user:dave")]
    [InlineData("user:bob")]
    [InlineData("user:carol")]
    [InlineData("user:alice")]
    [InlineData("workload:ci-runner")]
    public void AllEdgeIdentities_ZeroTrustStrictlyDominatesFlatVpn(string identityId)
    {
        var result = _engine.Simulate(new BreachSimulationRequest(identityId, "zero-trust-spiffe-rebac", "sms-otp", 15));

        Assert.True(result.ZeroTrustComparison.ReachableAssets < result.FlatVpnBaseline.ReachableAssets);
        Assert.True(result.ZeroTrustComparison.ReachableCrownJewels < result.FlatVpnBaseline.ReachableCrownJewels);
        Assert.True(result.TotalAssetReductionPercent >= 75.0);
        Assert.True(result.AvoidedLossUsd > 0);
    }
}
