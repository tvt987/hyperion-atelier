using System.Globalization;
using System.Text;
using System.Text.Json;
using AegisIam.Api.Models;

namespace AegisIam.Api.Engine;

public sealed class PolicyExporter
{
    private static readonly JsonSerializerOptions PrettyJson = new() { WriteIndented = true };

    public PolicyExportResponse Export(PolicyExportRequest request)
    {
        ArgumentNullException.ThrowIfNull(request);

        var trustDomain = string.IsNullOrWhiteSpace(request.TrustDomain)
            ? EnterpriseTopology.DefaultTrustDomain
            : request.TrustDomain.Trim();
        var maxTtl = Math.Clamp(request.MaxSvidTtlMinutes <= 0 ? 15 : request.MaxSvidTtlMinutes, 1, 1440);

        var tuples = new List<RelationTuple>(EnterpriseTopology.DefaultTuples);
        if (request.AdditionalTuples is { Count: > 0 })
        {
            tuples.AddRange(request.AdditionalTuples);
        }

        var openFga = BuildOpenFgaDsl(trustDomain, maxTtl, request.RequireFido2ForCrownJewels, tuples);
        var opaRego = BuildOpaRego(trustDomain, maxTtl, request.RequireFido2ForCrownJewels, request.EnforceMtls);
        var spiffeBundle = BuildSpiffeBundleJson(trustDomain, maxTtl);

        return new PolicyExportResponse(
            TrustDomain: trustDomain,
            MaxSvidTtlMinutes: maxTtl,
            TupleCount: tuples.Count,
            OpenFgaDsl: openFga,
            OpaRegoV1: opaRego,
            SpiffeTrustBundleJson: spiffeBundle);
    }

    private static string BuildOpenFgaDsl(
        string trustDomain,
        int maxTtl,
        bool requireFido2,
        IReadOnlyList<RelationTuple> tuples)
    {
        var sb = new StringBuilder();
        sb.AppendLine("model");
        sb.AppendLine("  schema 1.1");
        sb.AppendLine();
        sb.AppendLine("type user");
        sb.AppendLine("type workload");
        sb.AppendLine();
        sb.AppendLine("type group");
        sb.AppendLine("  relations");
        sb.AppendLine("    define member: [user, workload, group#member]");
        sb.AppendLine();
        sb.AppendLine("type org");
        sb.AppendLine("  relations");
        sb.AppendLine("    define owner: [user]");
        sb.AppendLine("    define viewer: owner");
        sb.AppendLine();
        sb.AppendLine("type gateway");
        sb.AppendLine("  relations");
        sb.AppendLine("    define invoke: [user, workload, group#member with valid_spiffe_svid, group#member with passkey_aal3]");
        sb.AppendLine();
        sb.AppendLine("type service");
        sb.AppendLine("  relations");
        sb.AppendLine("    define parent: [org]");
        sb.AppendLine("    define owner: [user, group#member with passkey_aal3]");
        sb.AppendLine("    define operator: [user, workload, group#member with valid_spiffe_svid] or owner");
        sb.AppendLine("    define editor: [user, group#member with valid_spiffe_svid] or owner");
        sb.AppendLine("    define viewer: [user, group#member with valid_spiffe_svid] or editor or operator or viewer from parent");
        sb.AppendLine();
        sb.AppendLine("type vault");
        sb.AppendLine("  relations");
        sb.AppendLine("    define parent: [service]");
        sb.AppendLine(requireFido2
            ? "    define quorum_signer: [user with passkey_aal3, group#member with passkey_aal3]"
            : "    define quorum_signer: [user, group#member with valid_spiffe_svid]");
        sb.AppendLine("    define admin: [user, group#member with passkey_aal3] or quorum_signer");
        sb.AppendLine("    define operator: [user, group#member with valid_spiffe_svid] or admin or operator from parent");
        sb.AppendLine("    define editor: [user, group#member with valid_spiffe_svid] or admin");
        sb.AppendLine("    define auditor: [user, group#member with valid_spiffe_svid] or admin or viewer from parent");
        sb.AppendLine("    define viewer: [user, group#member with valid_spiffe_svid] or editor or operator or viewer from parent");
        sb.AppendLine();
        sb.AppendLine("condition valid_spiffe_svid(mtls_verified: bool, svid_ttl_minutes: int, trust_domain: string) {");
        sb.AppendLine(string.Format(
            CultureInfo.InvariantCulture,
            "  mtls_verified == true && svid_ttl_minutes <= {0} && trust_domain == \"{1}\"",
            maxTtl,
            trustDomain));
        sb.AppendLine("}");
        sb.AppendLine();
        sb.AppendLine("condition passkey_aal3(mtls_verified: bool, passkey_verified: bool, aal_level: int) {");
        sb.AppendLine("  mtls_verified == true && passkey_verified == true && aal_level >= 3");
        sb.AppendLine("}");
        sb.AppendLine();
        sb.AppendLine(string.Format(CultureInfo.InvariantCulture, "# Active Zanzibar Tuples ({0})", tuples.Count));
        foreach (var t in tuples.Take(10))
        {
            var cond = string.IsNullOrEmpty(t.Condition) ? string.Empty : $" [{t.Condition}]";
            sb.AppendLine($"# ({t.Subject}, {t.Relation}, {t.ObjectId}){cond}");
        }

        return sb.ToString().TrimEnd();
    }

    private static string BuildOpaRego(
        string trustDomain,
        int maxTtl,
        bool requireFido2,
        bool enforceMtls)
    {
        var sb = new StringBuilder();
        sb.AppendLine("package aegis.zerotrust.authz");
        sb.AppendLine();
        sb.AppendLine("import rego.v1");
        sb.AppendLine();
        sb.AppendLine("default allow := false");
        sb.AppendLine();
        sb.AppendLine($"trusted_domain := \"{trustDomain}\"");
        sb.AppendLine(string.Format(CultureInfo.InvariantCulture, "max_svid_ttl_minutes := {0}", maxTtl));
        sb.AppendLine($"require_mtls := {(enforceMtls ? "true" : "false")}");
        sb.AppendLine($"require_fido2_crown_jewels := {(requireFido2 ? "true" : "false")}");
        sb.AppendLine();
        sb.AppendLine("spiffe_svid_valid if {");
        sb.AppendLine("    not require_mtls");
        sb.AppendLine("}");
        sb.AppendLine();
        sb.AppendLine("spiffe_svid_valid if {");
        sb.AppendLine("    input.mtls.verified == true");
        sb.AppendLine("    startswith(input.mtls.spiffe_id, sprintf(\"spiffe://%s/\", [trusted_domain]))");
        sb.AppendLine("    input.mtls.svid_ttl_minutes <= max_svid_ttl_minutes");
        sb.AppendLine("}");
        sb.AppendLine();
        sb.AppendLine("passkey_stepup_satisfied if {");
        sb.AppendLine("    not input.resource.is_crown_jewel");
        sb.AppendLine("}");
        sb.AppendLine();
        sb.AppendLine("passkey_stepup_satisfied if {");
        sb.AppendLine("    not require_fido2_crown_jewels");
        sb.AppendLine("}");
        sb.AppendLine();
        sb.AppendLine("passkey_stepup_satisfied if {");
        sb.AppendLine("    input.auth.method in {\"fido2-hardware-passkey\", \"platform-passkey\"}");
        sb.AppendLine("    input.auth.origin_bound == true");
        sb.AppendLine("    input.auth.nist_aal >= 3");
        sb.AppendLine("}");
        sb.AppendLine();
        sb.AppendLine("allow if {");
        sb.AppendLine("    spiffe_svid_valid");
        sb.AppendLine("    passkey_stepup_satisfied");
        sb.AppendLine("    input.rebac.allowed == true");
        sb.AppendLine("    input.rebac.cycle_detected == false");
        sb.AppendLine("}");
        sb.AppendLine();
        sb.AppendLine("deny_reasons contains msg if {");
        sb.AppendLine("    not spiffe_svid_valid");
        sb.AppendLine("    msg := \"SPIFFE mTLS SVID missing, wrong trust domain, or TTL exceeds ceiling\"");
        sb.AppendLine("}");
        sb.AppendLine();
        sb.AppendLine("deny_reasons contains msg if {");
        sb.AppendLine("    not passkey_stepup_satisfied");
        sb.AppendLine("    msg := \"Crown-jewel vault requires phishing-resistant FIDO2/WebAuthn AAL3\"");
        sb.AppendLine("}");
        sb.AppendLine();
        sb.AppendLine("deny_reasons contains msg if {");
        sb.AppendLine("    input.rebac.allowed != true");
        sb.AppendLine("    msg := \"Zanzibar ReBAC relation check denied\"");
        sb.AppendLine("}");

        return sb.ToString().TrimEnd();
    }

    private static string BuildSpiffeBundleJson(string trustDomain, int maxTtl)
    {
        var ttlSeconds = maxTtl * 60;
        var entries = EnterpriseTopology.Nodes
            .Where(n => n.Ring >= 1)
            .Take(8)
            .Select(n => new
            {
                spiffe_id = n.SpiffeId.Replace(EnterpriseTopology.DefaultTrustDomain, trustDomain, StringComparison.Ordinal),
                parent_id = $"spiffe://{trustDomain}/spire/agent/k8s_psat/prod-cluster-eu",
                x509_svid_ttl = ttlSeconds,
                jwt_svid_ttl = Math.Min(300, ttlSeconds),
                selectors = new[]
                {
                    $"k8s:ns:{n.Tier}",
                    $"k8s:sa:{n.Id.Replace(':', '-')}",
                },
                crown_jewel = n.IsCrownJewel,
            })
            .ToArray();

        var bundle = new
        {
            spiffe_refresh_hint = Math.Max(60, ttlSeconds / 2),
            trust_domain = trustDomain,
            x509_authorities = new[]
            {
                new
                {
                    kty = "EC",
                    crv = "P-384",
                    use = "x509-svid",
                    kid = $"aegis-root-{trustDomain.Replace('.', '-')}-2026",
                    x = "vR7xM1kQp9L2nT4zW8cB6dF0hJ3mN5pQ9rS2tU4vW6xY8zA1bC3dE5fG7hI9jK0l",
                    y = "mN5pQ9rS2tU4vW6xY8zA1bC3dE5fG7hI9jK0lvR7xM1kQp9L2nT4zW8cB6dF0hJ3",
                },
            },
            rotation_policy = new
            {
                x509_svid_ttl_seconds = ttlSeconds,
                renewal_trigger_ratio = 0.5,
                zero_static_secrets = true,
                workload_attestor = "k8s_psat + tpm_devid",
            },
            registration_entries = entries,
        };

        return JsonSerializer.Serialize(bundle, PrettyJson);
    }
}
