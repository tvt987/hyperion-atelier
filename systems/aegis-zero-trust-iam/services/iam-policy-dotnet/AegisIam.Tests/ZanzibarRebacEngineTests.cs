using AegisIam.Api.Engine;
using AegisIam.Api.Models;
using Xunit;

namespace AegisIam.Tests;

public sealed class ZanzibarRebacEngineTests
{
    private readonly ZanzibarRebacEngine _engine = new();

    [Fact]
    public void DirectTuple_AllowsOwnerOnOrg()
    {
        var result = _engine.Check(new RebacCheckRequest("user:alice", "owner", "org:aegis"));

        Assert.True(result.Allowed);
        Assert.False(result.CycleDetected);
        Assert.Equal(0, result.CyclesBroken);
        Assert.Single(result.ProofTrace);
        Assert.Equal("direct_tuple", result.ProofTrace[0].RuleType);
    }

    [Fact]
    public void UsersetRewrite_AllowsPaymentsEngineerLedgerEditor()
    {
        var result = _engine.Check(new RebacCheckRequest("user:bob", "editor", "svc:ledger-core"));

        Assert.True(result.Allowed);
        Assert.True(result.ProofTrace.Count >= 2);
        Assert.Contains(result.ProofTrace, s => s.RuleType == "userset_rewrite");
    }

    [Fact]
    public void ComputedUserset_EditorImpliesViewer()
    {
        var result = _engine.Check(new RebacCheckRequest("user:bob", "viewer", "svc:ledger-core"));

        Assert.True(result.Allowed);
        Assert.Contains(result.ProofTrace, s => s.RuleType == "computed_userset");
    }

    [Fact]
    public void NestedUserset_ResolvesTransitiveGroupMembership()
    {
        var result = _engine.Check(new RebacCheckRequest("user:bob", "member", "group:engineering-all"));

        Assert.True(result.Allowed);
        Assert.Contains(result.ProofTrace, s => s.TargetNode == "group:engineering-all");
    }

    [Fact]
    public void TupleToUserset_OwnerOnOrgInheritsViewerOnChildService()
    {
        var result = _engine.Check(new RebacCheckRequest("user:alice", "viewer", "svc:audit-indexer"));

        Assert.True(result.Allowed);
        Assert.Contains(result.ProofTrace, s => s.RuleType == "tuple_to_userset");
    }

    [Fact]
    public void TupleToUserset_PropagatesOperatorFromServiceToChildVault()
    {
        var result = _engine.Check(new RebacCheckRequest(
            "user:alice",
            "operator",
            "vault:secret-kv",
            AdditionalTuples: null,
            ReplaceDefaultTuples: false));

        Assert.True(result.Allowed);
        Assert.True(result.VisitedCount > 0);
    }

    [Fact]
    public void LeastPrivilege_ContractorDeniedLedgerCore()
    {
        var result = _engine.Check(new RebacCheckRequest("user:dave", "editor", "svc:ledger-core"));

        Assert.False(result.Allowed);
        Assert.Equal("NO_MATCHING_RELATION_TUPLE", result.DeniedReason);
        Assert.Empty(result.ProofTrace);
    }

    [Fact]
    public void LeastPrivilege_ContractorDeniedPciVault()
    {
        var result = _engine.Check(new RebacCheckRequest("user:dave", "admin", "vault:pci-cards"));

        Assert.False(result.Allowed);
        Assert.NotNull(result.DeniedReason);
    }

    [Fact]
    public void LeastPrivilege_PaymentsEngineerDeniedKmsHsm()
    {
        var result = _engine.Check(new RebacCheckRequest("user:bob", "quorum_signer", "vault:kms-root-hsm"));

        Assert.False(result.Allowed);
    }

    [Fact]
    public void CaveatValidSpiffeSvid_FailsWhenMtlsUnverified()
    {
        var result = _engine.Check(new RebacCheckRequest(
            "user:bob",
            "editor",
            "svc:ledger-core",
            Context: new CaveatContext(MtlsVerified: false, SvidTtlMinutes: 15, PasskeyVerified: true)));

        Assert.False(result.Allowed);
        Assert.Equal("CAVEAT_FAILED_MTLS_UNVERIFIED", result.DeniedReason);
    }

    [Fact]
    public void CaveatValidSpiffeSvid_FailsWhenSvidTtlExceeds60Minutes()
    {
        var result = _engine.Check(new RebacCheckRequest(
            "user:bob",
            "editor",
            "svc:ledger-core",
            Context: new CaveatContext(MtlsVerified: true, SvidTtlMinutes: 1440, PasskeyVerified: true)));

        Assert.False(result.Allowed);
        Assert.Contains("CAVEAT_FAILED_SVID_TTL_EXCEEDED", result.DeniedReason, StringComparison.Ordinal);
    }

    [Fact]
    public void CaveatPasskeyAal3_FailsWhenPasskeyNotVerified()
    {
        var result = _engine.Check(new RebacCheckRequest(
            "user:alice",
            "quorum_signer",
            "vault:kms-root-hsm",
            Context: new CaveatContext(MtlsVerified: true, SvidTtlMinutes: 15, PasskeyVerified: false)));

        Assert.False(result.Allowed);
        Assert.Equal("CAVEAT_FAILED_FIDO2_PASSKEY_REQUIRED", result.DeniedReason);
    }

    [Fact]
    public void CaveatPasskeyAal3_SucceedsWhenPasskeyAndMtlsVerified()
    {
        var result = _engine.Check(new RebacCheckRequest(
            "user:alice",
            "quorum_signer",
            "vault:kms-root-hsm",
            Context: new CaveatContext(MtlsVerified: true, SvidTtlMinutes: 15, PasskeyVerified: true)));

        Assert.True(result.Allowed);
        Assert.Contains(result.ProofTrace, s => s.Detail.Contains("passkey_aal3", StringComparison.Ordinal));
    }

    [Fact]
    public void CycleGuard_TerminatesCleanlyOnMutualGroupCycle()
    {
        var cyclicTuples = new List<RelationTuple>
        {
            new("group:alpha#member", "member", "group:beta"),
            new("group:beta#member", "member", "group:alpha"),
            new("group:alpha#member", "viewer", "vault:cycle-test"),
        };

        var result = _engine.Check(new RebacCheckRequest(
            "user:ghost",
            "viewer",
            "vault:cycle-test",
            AdditionalTuples: cyclicTuples,
            ReplaceDefaultTuples: true));

        Assert.False(result.Allowed);
        Assert.True(result.CycleDetected);
        Assert.True(result.CyclesBroken >= 1);
        Assert.Equal("NO_VALID_PATH_CYCLE_GUARD_TRIGGERED", result.DeniedReason);
    }

    [Fact]
    public void CycleGuard_FindsAcyclicPathDespitePeerCycle()
    {
        var mixedTuples = new List<RelationTuple>
        {
            new("group:loop-a#member", "member", "group:loop-b"),
            new("group:loop-b#member", "member", "group:loop-a"),
            new("user:carol", "member", "group:loop-b"),
            new("group:loop-a#member", "viewer", "vault:mixed-target"),
        };

        var result = _engine.Check(new RebacCheckRequest(
            "user:carol",
            "viewer",
            "vault:mixed-target",
            AdditionalTuples: mixedTuples,
            ReplaceDefaultTuples: true));

        Assert.True(result.Allowed);
        Assert.True(result.ProofTrace.Count >= 2);
    }

    [Fact]
    public void CycleGuard_HandlesSelfReferentialGroup()
    {
        var selfLoop = new List<RelationTuple>
        {
            new("group:self#member", "member", "group:self"),
        };

        var result = _engine.Check(new RebacCheckRequest(
            "user:dave",
            "member",
            "group:self",
            AdditionalTuples: selfLoop,
            ReplaceDefaultTuples: true));

        Assert.False(result.Allowed);
        Assert.True(result.CycleDetected);
        Assert.Equal(1, result.CyclesBroken);
    }

    [Theory]
    [InlineData("", "viewer", "vault:ledger-db")]
    [InlineData("user:bob", "", "vault:ledger-db")]
    [InlineData("user:bob", "viewer", "")]
    public void InvalidEmptyInputs_DeniedSafely(string subject, string relation, string obj)
    {
        var result = _engine.Check(new RebacCheckRequest(subject, relation, obj));

        Assert.False(result.Allowed);
        Assert.Equal("INVALID_CHECK_INPUT", result.DeniedReason);
        Assert.Equal(0, result.VisitedCount);
    }

    [Theory]
    [InlineData("user:dave", "invoke", "gw:edge-envoy", true)]
    [InlineData("user:dave", "viewer", "svc:customer-portal", true)]
    [InlineData("user:dave", "viewer", "vault:pii-directory", false)]
    [InlineData("user:carol", "auditor", "vault:audit-worm", true)]
    [InlineData("user:carol", "viewer", "vault:ledger-db", false)]
    [InlineData("workload:ci-runner", "operator", "svc:deploy-controller", true)]
    [InlineData("workload:ci-runner", "quorum_signer", "vault:spire-ca-root", false)]
    public void DefaultEnterprisePolicyMatrix_MatchesLeastPrivilege(string subject, string relation, string objectId, bool expected)
    {
        var result = _engine.Check(new RebacCheckRequest(subject, relation, objectId));

        Assert.Equal(expected, result.Allowed);
    }

    [Fact]
    public void CustomAdditionalTuple_ExtendsDefaultGraphWithoutMutation()
    {
        var added = new List<RelationTuple>
        {
            new("user:eve", "viewer", "vault:audit-worm", "valid_spiffe_svid"),
        };

        var withCustom = _engine.Check(new RebacCheckRequest("user:eve", "viewer", "vault:audit-worm", AdditionalTuples: added));
        var withoutCustom = _engine.Check(new RebacCheckRequest("user:eve", "viewer", "vault:audit-worm"));

        Assert.True(withCustom.Allowed);
        Assert.False(withoutCustom.Allowed);
    }

    [Fact]
    public void MaxDepthBound_PreventsUnboundedChainTraversal()
    {
        var deepTuples = new List<RelationTuple>
        {
            new("user:deep", "member", "group:g1"),
            new("group:g1#member", "member", "group:g2"),
            new("group:g2#member", "member", "group:g3"),
            new("group:g3#member", "member", "group:g4"),
            new("group:g4#member", "viewer", "vault:deep-vault"),
        };

        var shallow = _engine.Check(new RebacCheckRequest("user:deep", "viewer", "vault:deep-vault", deepTuples, true, MaxDepth: 2));
        var adequate = _engine.Check(new RebacCheckRequest("user:deep", "viewer", "vault:deep-vault", deepTuples, true, MaxDepth: 10));

        Assert.False(shallow.Allowed);
        Assert.True(adequate.Allowed);
    }
}
