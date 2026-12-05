using AegisIam.Api.Models;

namespace AegisIam.Api.Engine;

public sealed class PolicyPrecedenceEngine
{
    public static IReadOnlyList<PolicyRule> DefaultRules { get; } =
    [
        new(
            "DENY-CONTRACTOR-CROWN-VAULTS",
            "Explicit deny: external contractors can never access crown vaults or Citadel HSMs",
            "DENY",
            "group:external-contractors",
            "*",
            "vault:*"),
        new(
            "DENY-WORKLOAD-HSM-QUORUM",
            "Explicit deny: autonomous CI workloads cannot sign Citadel HSM quorum operations",
            "DENY",
            "group:ci-workloads",
            "quorum_signer",
            "vault:*"),
        new(
            "ALLOW-HSM-QUORUM-AAL3",
            "Allow HSM quorum signing with verified mTLS, <=15m SVID, and FIDO2 AAL3 hardware passkey",
            "ALLOW",
            "group:hsm-quorum",
            "quorum_signer",
            "vault:*",
            RequireMtls: true,
            MaxSvidTtlMinutes: 15,
            RequirePasskeyAal3: true,
            MinTrustLevel: 3),
        new(
            "ALLOW-PAYMENTS-LEDGER-MTLS",
            "Allow payments engineering services/users with verified SPIFFE mTLS <= 60m",
            "ALLOW",
            "group:payments-eng",
            "viewer",
            "vault:ledger-db",
            RequireMtls: true,
            MaxSvidTtlMinutes: 60,
            RequirePasskeyAal3: false,
            MinTrustLevel: 2),
        new(
            "ALLOW-PAYMENTS-LEDGER-EDIT",
            "Allow payments engineers to edit settlement ledger core with SPIFFE mTLS",
            "ALLOW",
            "group:payments-eng",
            "editor",
            "svc:ledger-core",
            RequireMtls: true,
            MaxSvidTtlMinutes: 60,
            RequirePasskeyAal3: false,
            MinTrustLevel: 2),
        new(
            "ALLOW-SOC-AUDIT-WORM",
            "Allow SOC analysts read/audit access to immutable WORM compliance store",
            "ALLOW",
            "group:soc-analysts",
            "auditor",
            "vault:audit-worm",
            RequireMtls: true,
            MaxSvidTtlMinutes: 60,
            RequirePasskeyAal3: false,
            MinTrustLevel: 2),
        new(
            "ALLOW-CONTRACTOR-PORTAL",
            "Allow external contractors read-only customer portal via Edge PEP",
            "ALLOW",
            "group:external-contractors",
            "viewer",
            "svc:customer-portal",
            RequireMtls: true,
            MaxSvidTtlMinutes: 30,
            RequirePasskeyAal3: false,
            MinTrustLevel: 1),
        new(
            "ALLOW-SRE-OPERATOR-MESH",
            "Allow Platform SRE operational control over services and secret KV",
            "ALLOW",
            "group:platform-sre",
            "operator",
            "vault:secret-kv",
            RequireMtls: true,
            MaxSvidTtlMinutes: 60,
            RequirePasskeyAal3: false,
            MinTrustLevel: 2),
    ];

    public PolicyEvaluationResponse Evaluate(PolicyEvaluationRequest request)
    {
        ArgumentNullException.ThrowIfNull(request);

        var rules = request.Rules is { Count: > 0 } ? request.Rules : DefaultRules;
        var groups = request.Groups ?? [];

        var matchedDeny = new List<string>();
        var matchedAllow = new List<string>();
        var failedConstraints = new List<string>();
        var failedSet = new HashSet<string>(StringComparer.Ordinal);

        void RecordFailure(string code)
        {
            if (failedSet.Add(code))
            {
                failedConstraints.Add(code);
            }
        }

        // Phase 1: Explicit DENY scan (highest precedence — overrides any ALLOW or ReBAC grant)
        foreach (var rule in rules)
        {
            if (!string.Equals(rule.Effect, "DENY", StringComparison.Ordinal))
            {
                continue;
            }

            if (MatchesSubject(rule.SubjectPattern, request.Subject, groups) &&
                MatchesPattern(rule.Action, request.Action) &&
                MatchesPattern(rule.ResourcePattern, request.Resource))
            {
                matchedDeny.Add(rule.Id);
            }
        }

        // Phase 2: Candidate ALLOW scan with ABAC attribute verification
        foreach (var rule in rules)
        {
            if (!string.Equals(rule.Effect, "ALLOW", StringComparison.Ordinal))
            {
                continue;
            }

            if (!MatchesSubject(rule.SubjectPattern, request.Subject, groups) ||
                !MatchesPattern(rule.Action, request.Action) ||
                !MatchesPattern(rule.ResourcePattern, request.Resource))
            {
                continue;
            }

            var constraintsOk = true;
            if (rule.RequireMtls && !request.MtlsVerified)
            {
                RecordFailure("MTLS_REQUIRED");
                constraintsOk = false;
            }

            if (rule.MaxSvidTtlMinutes is > 0 && request.SvidTtlMinutes > rule.MaxSvidTtlMinutes.Value)
            {
                RecordFailure("SVID_TTL_EXCEEDED");
                constraintsOk = false;
            }

            if (rule.RequirePasskeyAal3 && !request.PasskeyVerified)
            {
                RecordFailure("PASSKEY_AAL3_REQUIRED");
                constraintsOk = false;
            }

            if (rule.MinTrustLevel.HasValue && request.TrustLevel < rule.MinTrustLevel.Value)
            {
                RecordFailure("INSUFFICIENT_TRUST_LEVEL");
                constraintsOk = false;
            }

            if (constraintsOk)
            {
                matchedAllow.Add(rule.Id);
            }
        }

        // Precedence 1: Explicit Deny ALWAYS wins
        if (matchedDeny.Count > 0)
        {
            return new PolicyEvaluationResponse(
                Effect: "DENY",
                PrecedenceOutcome: "EXPLICIT_DENY",
                WinningRuleId: matchedDeny[0],
                MatchedDenyRules: matchedDeny,
                MatchedAllowRules: matchedAllow,
                FailedAbacConstraints: failedConstraints,
                Summary: $"EXPLICIT DENY ({matchedDeny[0]}): overrides {matchedAllow.Count} allow rule(s) for {request.Subject} -> {request.Action} on {request.Resource}.");
        }

        // Precedence 2: Mandatory Zanzibar ReBAC relation check
        if (request.RequireRebac && !request.RebacAllowed)
        {
            return new PolicyEvaluationResponse(
                Effect: "DENY",
                PrecedenceOutcome: "REBAC_DENIED",
                WinningRuleId: null,
                MatchedDenyRules: matchedDeny,
                MatchedAllowRules: matchedAllow,
                FailedAbacConstraints: failedConstraints,
                Summary: $"REBAC DENIED: {request.Subject} lacks verified Zanzibar relation '{request.Action}' on {request.Resource}.");
        }

        // Precedence 3: Verified Explicit Allow
        if (matchedAllow.Count > 0)
        {
            return new PolicyEvaluationResponse(
                Effect: "ALLOW",
                PrecedenceOutcome: "EXPLICIT_ALLOW",
                WinningRuleId: matchedAllow[0],
                MatchedDenyRules: matchedDeny,
                MatchedAllowRules: matchedAllow,
                FailedAbacConstraints: [],
                Summary: $"ALLOWED ({matchedAllow[0]}): {request.Subject} authorized for '{request.Action}' on {request.Resource} under zero-trust ABAC + ReBAC.");
        }

        // Precedence 4: Fail-Closed Default Deny
        var summary = failedConstraints.Count > 0
            ? $"DEFAULT DENY: ABAC constraints failed ({string.Join(", ", failedConstraints)}) for {request.Subject} on {request.Resource}."
            : $"DEFAULT DENY: No matching RBAC/ABAC allow rule for {request.Subject} -> {request.Action} on {request.Resource}.";

        return new PolicyEvaluationResponse(
            Effect: "DENY",
            PrecedenceOutcome: "DEFAULT_DENY",
            WinningRuleId: null,
            MatchedDenyRules: matchedDeny,
            MatchedAllowRules: matchedAllow,
            FailedAbacConstraints: failedConstraints,
            Summary: summary);
    }

    private static bool MatchesPattern(string pattern, string value)
    {
        var p = pattern.Trim();
        if (string.Equals(p, "*", StringComparison.Ordinal))
        {
            return true;
        }

        if (p.EndsWith('*'))
        {
            return value.StartsWith(p[..^1], StringComparison.Ordinal);
        }

        return string.Equals(p, value, StringComparison.Ordinal);
    }

    private static bool MatchesSubject(string pattern, string subject, IReadOnlyList<string> groups)
    {
        var p = pattern.Trim();
        if (string.Equals(p, "*", StringComparison.Ordinal) ||
            string.Equals(p, subject, StringComparison.Ordinal))
        {
            return true;
        }

        if (p.StartsWith("group:", StringComparison.Ordinal))
        {
            return groups.Contains(p, StringComparer.Ordinal);
        }

        return MatchesPattern(p, subject);
    }
}
