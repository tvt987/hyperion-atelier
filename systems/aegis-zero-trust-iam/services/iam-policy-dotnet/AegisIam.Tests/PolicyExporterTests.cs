using System.Text.Json;
using AegisIam.Api.Engine;
using AegisIam.Api.Models;
using Xunit;

namespace AegisIam.Tests;

public sealed class PolicyExporterTests
{
    private readonly PolicyExporter _exporter = new();

    [Fact]
    public void ExportDefault_GeneratesOpenFgaRegoAndValidSpiffeJson()
    {
        var result = _exporter.Export(new PolicyExportRequest());

        Assert.Equal("aegis.corp", result.TrustDomain);
        Assert.Equal(15, result.MaxSvidTtlMinutes);
        Assert.Equal(EnterpriseTopology.DefaultTuples.Count, result.TupleCount);

        Assert.Contains("schema 1.1", result.OpenFgaDsl, StringComparison.Ordinal);
        Assert.Contains("condition valid_spiffe_svid", result.OpenFgaDsl, StringComparison.Ordinal);
        Assert.Contains("condition passkey_aal3", result.OpenFgaDsl, StringComparison.Ordinal);

        Assert.Contains("package aegis.zerotrust.authz", result.OpaRegoV1, StringComparison.Ordinal);
        Assert.Contains("import rego.v1", result.OpaRegoV1, StringComparison.Ordinal);
        Assert.Contains("max_svid_ttl_minutes := 15", result.OpaRegoV1, StringComparison.Ordinal);

        using var doc = JsonDocument.Parse(result.SpiffeTrustBundleJson);
        Assert.Equal("aegis.corp", doc.RootElement.GetProperty("trust_domain").GetString());
        Assert.Equal(900, doc.RootElement.GetProperty("rotation_policy").GetProperty("x509_svid_ttl_seconds").GetInt32());
    }

    [Fact]
    public void ExportCustomTrustDomainAndTtl_PropagatesAcrossAllThreeArtifacts()
    {
        var result = _exporter.Export(new PolicyExportRequest(
            TrustDomain: "zero.zurich.vault",
            MaxSvidTtlMinutes: 10,
            RequireFido2ForCrownJewels: true,
            EnforceMtls: true));

        Assert.Contains("zero.zurich.vault", result.OpenFgaDsl, StringComparison.Ordinal);
        Assert.Contains("svid_ttl_minutes <= 10", result.OpenFgaDsl, StringComparison.Ordinal);
        Assert.Contains("trusted_domain := \"zero.zurich.vault\"", result.OpaRegoV1, StringComparison.Ordinal);
        Assert.Contains("max_svid_ttl_minutes := 10", result.OpaRegoV1, StringComparison.Ordinal);
        Assert.Contains("spiffe://zero.zurich.vault/", result.SpiffeTrustBundleJson, StringComparison.Ordinal);

        using var doc = JsonDocument.Parse(result.SpiffeTrustBundleJson);
        Assert.Equal(600, doc.RootElement.GetProperty("rotation_policy").GetProperty("x509_svid_ttl_seconds").GetInt32());
    }

    [Fact]
    public void ExportWithAdditionalTuples_IncrementsTupleCount()
    {
        var extra = new List<RelationTuple>
        {
            new("user:eve", "auditor", "vault:audit-worm", "valid_spiffe_svid"),
            new("user:eve", "member", "group:compliance"),
        };

        var result = _exporter.Export(new PolicyExportRequest(AdditionalTuples: extra));

        Assert.Equal(EnterpriseTopology.DefaultTuples.Count + 2, result.TupleCount);
    }

    [Fact]
    public void ExportWithRelaxedFlags_ReflectsBooleansInRegoAndOpenFga()
    {
        var result = _exporter.Export(new PolicyExportRequest(
            RequireFido2ForCrownJewels: false,
            EnforceMtls: false));

        Assert.Contains("require_mtls := false", result.OpaRegoV1, StringComparison.Ordinal);
        Assert.Contains("require_fido2_crown_jewels := false", result.OpaRegoV1, StringComparison.Ordinal);
        Assert.Contains("define quorum_signer: [user, group#member with valid_spiffe_svid]", result.OpenFgaDsl, StringComparison.Ordinal);
    }

    [Fact]
    public void ExportSpiffeBundle_IncludesP384AuthorityAndRegistrationEntries()
    {
        var result = _exporter.Export(new PolicyExportRequest());
        using var doc = JsonDocument.Parse(result.SpiffeTrustBundleJson);

        var authorities = doc.RootElement.GetProperty("x509_authorities");
        Assert.Equal(1, authorities.GetArrayLength());
        Assert.Equal("P-384", authorities[0].GetProperty("crv").GetString());

        var entries = doc.RootElement.GetProperty("registration_entries");
        Assert.Equal(8, entries.GetArrayLength());
    }

    [Theory]
    [InlineData(0, 15)]
    [InlineData(-5, 15)]
    [InlineData(5000, 1440)]
    public void ExportInvalidTtl_ClampsSafely(int requestedTtl, int expectedTtl)
    {
        var result = _exporter.Export(new PolicyExportRequest(MaxSvidTtlMinutes: requestedTtl));

        Assert.Equal(expectedTtl, result.MaxSvidTtlMinutes);
    }
}
