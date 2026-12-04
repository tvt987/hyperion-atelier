import {
  DEFAULT_REBAC_TUPLES,
  DEFAULT_TRUST_DOMAIN,
  ENTERPRISE_NODES,
} from "./presets";
import type { PolicyExportRequest, PolicyExportResponse, RelationTuple } from "./types";

export function exportPolicyBundle(
  request: PolicyExportRequest = {}
): PolicyExportResponse {
  const trustDomain =
    (request.trustDomain ?? DEFAULT_TRUST_DOMAIN).trim() || DEFAULT_TRUST_DOMAIN;
  const maxSvidTtlMinutes = Math.min(
    1440,
    Math.max(
      1,
      request.maxSvidTtlMinutes && request.maxSvidTtlMinutes > 0
        ? request.maxSvidTtlMinutes
        : 15
    )
  );
  const requireFido2 = request.requireFido2ForCrownJewels ?? true;
  const enforceMtls = request.enforceMtls ?? true;

  const tuples: RelationTuple[] = [
    ...DEFAULT_REBAC_TUPLES,
    ...(request.additionalTuples ?? []),
  ];

  const openFgaLines = [
    "model",
    "  schema 1.1",
    "",
    "type user",
    "type workload",
    "",
    "type group",
    "  relations",
    "    define member: [user, workload, group#member]",
    "",
    "type org",
    "  relations",
    "    define owner: [user]",
    "    define viewer: owner",
    "",
    "type gateway",
    "  relations",
    "    define invoke: [user, workload, group#member with valid_spiffe_svid, group#member with passkey_aal3]",
    "",
    "type service",
    "  relations",
    "    define parent: [org]",
    "    define owner: [user, group#member with passkey_aal3]",
    "    define operator: [user, workload, group#member with valid_spiffe_svid] or owner",
    "    define editor: [user, group#member with valid_spiffe_svid] or owner",
    "    define viewer: [user, group#member with valid_spiffe_svid] or editor or operator or viewer from parent",
    "",
    "type vault",
    "  relations",
    "    define parent: [service]",
    requireFido2
      ? "    define quorum_signer: [user with passkey_aal3, group#member with passkey_aal3]"
      : "    define quorum_signer: [user, group#member with valid_spiffe_svid]",
    "    define admin: [user, group#member with passkey_aal3] or quorum_signer",
    "    define operator: [user, group#member with valid_spiffe_svid] or admin or operator from parent",
    "    define editor: [user, group#member with valid_spiffe_svid] or admin",
    "    define auditor: [user, group#member with valid_spiffe_svid] or admin or viewer from parent",
    "    define viewer: [user, group#member with valid_spiffe_svid] or editor or operator or viewer from parent",
    "",
    "condition valid_spiffe_svid(mtls_verified: bool, svid_ttl_minutes: int, trust_domain: string) {",
    `  mtls_verified == true && svid_ttl_minutes <= ${maxSvidTtlMinutes} && trust_domain == "${trustDomain}"`,
    "}",
    "",
    "condition passkey_aal3(mtls_verified: bool, passkey_verified: bool, aal_level: int) {",
    "  mtls_verified == true && passkey_verified == true && aal_level >= 3",
    "}",
    "",
    `# Active Zanzibar Tuples (${tuples.length})`,
    ...tuples.slice(0, 10).map((t) => {
      const cond = t.condition ? ` [${t.condition}]` : "";
      return `# (${t.subject}, ${t.relation}, ${t.objectId})${cond}`;
    }),
  ];

  const opaRegoLines = [
    "package aegis.zerotrust.authz",
    "",
    "import rego.v1",
    "",
    "default allow := false",
    "",
    `trusted_domain := "${trustDomain}"`,
    `max_svid_ttl_minutes := ${maxSvidTtlMinutes}`,
    `require_mtls := ${enforceMtls ? "true" : "false"}`,
    `require_fido2_crown_jewels := ${requireFido2 ? "true" : "false"}`,
    "",
    "spiffe_svid_valid if {",
    "    not require_mtls",
    "}",
    "",
    "spiffe_svid_valid if {",
    "    input.mtls.verified == true",
    '    startswith(input.mtls.spiffe_id, sprintf("spiffe://%s/", [trusted_domain]))',
    "    input.mtls.svid_ttl_minutes <= max_svid_ttl_minutes",
    "}",
    "",
    "passkey_stepup_satisfied if {",
    "    not input.resource.is_crown_jewel",
    "}",
    "",
    "passkey_stepup_satisfied if {",
    "    not require_fido2_crown_jewels",
    "}",
    "",
    "passkey_stepup_satisfied if {",
    '    input.auth.method in {"fido2-hardware-passkey", "platform-passkey"}',
    "    input.auth.origin_bound == true",
    "    input.auth.nist_aal >= 3",
    "}",
    "",
    "allow if {",
    "    spiffe_svid_valid",
    "    passkey_stepup_satisfied",
    "    input.rebac.allowed == true",
    "    input.rebac.cycle_detected == false",
    "}",
    "",
    "deny_reasons contains msg if {",
    "    not spiffe_svid_valid",
    '    msg := "SPIFFE mTLS SVID missing, wrong trust domain, or TTL exceeds ceiling"',
    "}",
    "",
    "deny_reasons contains msg if {",
    "    not passkey_stepup_satisfied",
    '    msg := "Crown-jewel vault requires phishing-resistant FIDO2/WebAuthn AAL3"',
    "}",
    "",
    "deny_reasons contains msg if {",
    "    input.rebac.allowed != true",
    '    msg := "Zanzibar ReBAC relation check denied"',
    "}",
  ];

  const ttlSeconds = maxSvidTtlMinutes * 60;
  const registrationEntries = ENTERPRISE_NODES.filter((n) => n.ring >= 1)
    .slice(0, 8)
    .map((n) => ({
      spiffe_id: n.spiffeId.replace(DEFAULT_TRUST_DOMAIN, trustDomain),
      parent_id: `spiffe://${trustDomain}/spire/agent/k8s_psat/prod-cluster-eu`,
      x509_svid_ttl: ttlSeconds,
      jwt_svid_ttl: Math.min(300, ttlSeconds),
      selectors: [`k8s:ns:${n.tier}`, `k8s:sa:${n.id.replace(/:/g, "-")}`],
      crown_jewel: n.isCrownJewel,
    }));

  const spiffeBundle = {
    spiffe_refresh_hint: Math.max(60, Math.floor(ttlSeconds / 2)),
    trust_domain: trustDomain,
    x509_authorities: [
      {
        kty: "EC",
        crv: "P-384",
        use: "x509-svid",
        kid: `aegis-root-${trustDomain.replace(/\./g, "-")}-2026`,
        x: "vR7xM1kQp9L2nT4zW8cB6dF0hJ3mN5pQ9rS2tU4vW6xY8zA1bC3dE5fG7hI9jK0l",
        y: "mN5pQ9rS2tU4vW6xY8zA1bC3dE5fG7hI9jK0lvR7xM1kQp9L2nT4zW8cB6dF0hJ3",
      },
    ],
    rotation_policy: {
      x509_svid_ttl_seconds: ttlSeconds,
      renewal_trigger_ratio: 0.5,
      zero_static_secrets: true,
      workload_attestor: "k8s_psat + tpm_devid",
    },
    registration_entries: registrationEntries,
  };

  return {
    trustDomain,
    maxSvidTtlMinutes,
    tupleCount: tuples.length,
    openFgaDsl: openFgaLines.join("\n"),
    opaRegoV1: opaRegoLines.join("\n"),
    spiffeTrustBundleJson: JSON.stringify(spiffeBundle, null, 2),
  };
}
