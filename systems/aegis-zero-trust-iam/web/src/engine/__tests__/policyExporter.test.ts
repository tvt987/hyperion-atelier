import { describe, expect, it } from "vitest";
import { exportPolicyBundle } from "../policyExporter";
import { DEFAULT_REBAC_TUPLES } from "../presets";

describe("PolicyExporter (OpenFGA 1.1 + OPA Rego v1 + SPIFFE Trust Bundle)", () => {
  it("generates complete default OpenFGA, OPA Rego v1, and valid SPIFFE JSON", () => {
    const res = exportPolicyBundle();
    expect(res.trustDomain).toBe("aegis.corp");
    expect(res.maxSvidTtlMinutes).toBe(15);
    expect(res.tupleCount).toBe(DEFAULT_REBAC_TUPLES.length);

    expect(res.openFgaDsl).toContain("schema 1.1");
    expect(res.openFgaDsl).toContain("condition valid_spiffe_svid");
    expect(res.openFgaDsl).toContain("condition passkey_aal3");

    expect(res.opaRegoV1).toContain("package aegis.zerotrust.authz");
    expect(res.opaRegoV1).toContain("import rego.v1");
    expect(res.opaRegoV1).toContain("max_svid_ttl_minutes := 15");

    const parsed = JSON.parse(res.spiffeTrustBundleJson);
    expect(parsed.trust_domain).toBe("aegis.corp");
    expect(parsed.rotation_policy.x509_svid_ttl_seconds).toBe(900);
    expect(parsed.x509_authorities[0].crv).toBe("P-384");
    expect(parsed.registration_entries).toHaveLength(8);
  });

  it("propagates custom trustDomain and TTL across all 3 artifacts", () => {
    const res = exportPolicyBundle({
      trustDomain: "vault.swiss.prod",
      maxSvidTtlMinutes: 10,
      requireFido2ForCrownJewels: true,
      enforceMtls: true,
    });
    expect(res.openFgaDsl).toContain('trust_domain == "vault.swiss.prod"');
    expect(res.openFgaDsl).toContain("svid_ttl_minutes <= 10");
    expect(res.opaRegoV1).toContain('trusted_domain := "vault.swiss.prod"');
    expect(res.opaRegoV1).toContain("max_svid_ttl_minutes := 10");
    expect(res.spiffeTrustBundleJson).toContain("spiffe://vault.swiss.prod/");
  });

  it("reflects relaxed FIDO2 and mTLS booleans accurately", () => {
    const res = exportPolicyBundle({
      requireFido2ForCrownJewels: false,
      enforceMtls: false,
    });
    expect(res.opaRegoV1).toContain("require_mtls := false");
    expect(res.opaRegoV1).toContain("require_fido2_crown_jewels := false");
    expect(res.openFgaDsl).toContain(
      "define quorum_signer: [user, group#member with valid_spiffe_svid]"
    );
  });

  it("includes additional tuples in exported tuple count", () => {
    const res = exportPolicyBundle({
      additionalTuples: [
        { subject: "user:eve", relation: "auditor", objectId: "vault:audit-worm" },
      ],
    });
    expect(res.tupleCount).toBe(DEFAULT_REBAC_TUPLES.length + 1);
  });

  it.each([
    [0, 15],
    [-10, 15],
    [9999, 1440],
  ])("clamps out-of-range TTL %i -> %i", (requested, expected) => {
    const res = exportPolicyBundle({ maxSvidTtlMinutes: requested });
    expect(res.maxSvidTtlMinutes).toBe(expected);
  });
});
