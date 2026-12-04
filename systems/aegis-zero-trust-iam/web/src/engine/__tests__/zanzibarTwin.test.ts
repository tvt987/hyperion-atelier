import { describe, expect, it } from "vitest";
import { checkCaveat, checkRebac } from "../zanzibarTwin";
import type { RelationTuple } from "../types";

describe("ZanzibarRebacTwin (1:1 .NET Parity)", () => {
  it("allows direct owner tuple on org:aegis", () => {
    const res = checkRebac({ subject: "user:alice", relation: "owner", objectId: "org:aegis" });
    expect(res.allowed).toBe(true);
    expect(res.cycleDetected).toBe(false);
    expect(res.proofTrace).toHaveLength(1);
    expect(res.proofTrace[0].ruleType).toBe("direct_tuple");
  });

  it("allows userset rewrite for payments engineer on svc:ledger-core", () => {
    const res = checkRebac({ subject: "user:bob", relation: "editor", objectId: "svc:ledger-core" });
    expect(res.allowed).toBe(true);
    expect(res.proofTrace.some((s) => s.ruleType === "userset_rewrite")).toBe(true);
  });

  it("expands computed userset editor -> viewer", () => {
    const res = checkRebac({ subject: "user:bob", relation: "viewer", objectId: "svc:ledger-core" });
    expect(res.allowed).toBe(true);
    expect(res.proofTrace.some((s) => s.ruleType === "computed_userset")).toBe(true);
  });

  it("resolves nested transitive group membership", () => {
    const res = checkRebac({ subject: "user:bob", relation: "member", objectId: "group:engineering-all" });
    expect(res.allowed).toBe(true);
    expect(res.proofTrace.length).toBeGreaterThanOrEqual(2);
  });

  it("propagates tuple-to-userset viewer from parent org:aegis to svc:audit-indexer", () => {
    const res = checkRebac({ subject: "user:alice", relation: "viewer", objectId: "svc:audit-indexer" });
    expect(res.allowed).toBe(true);
    expect(res.proofTrace.some((s) => s.ruleType === "tuple_to_userset")).toBe(true);
  });

  it("denies contractor access to svc:ledger-core and vault:pci-cards", () => {
    const ledger = checkRebac({ subject: "user:dave", relation: "editor", objectId: "svc:ledger-core" });
    const pci = checkRebac({ subject: "user:dave", relation: "admin", objectId: "vault:pci-cards" });
    expect(ledger.allowed).toBe(false);
    expect(ledger.deniedReason).toBe("NO_MATCHING_RELATION_TUPLE");
    expect(pci.allowed).toBe(false);
  });

  it("denies payments engineer quorum_signer on vault:kms-root-hsm", () => {
    const res = checkRebac({ subject: "user:bob", relation: "quorum_signer", objectId: "vault:kms-root-hsm" });
    expect(res.allowed).toBe(false);
    expect(res.proofTrace).toHaveLength(0);
  });

  it("enforces valid_spiffe_svid caveat when mTLS is unverified", () => {
    const res = checkRebac({
      subject: "user:bob",
      relation: "editor",
      objectId: "svc:ledger-core",
      context: { mtlsVerified: false, svidTtlMinutes: 15, passkeyVerified: true },
    });
    expect(res.allowed).toBe(false);
    expect(res.deniedReason).toBe("CAVEAT_FAILED_MTLS_UNVERIFIED");
  });

  it("enforces valid_spiffe_svid caveat when SVID TTL exceeds 60m ceiling", () => {
    const res = checkRebac({
      subject: "user:bob",
      relation: "editor",
      objectId: "svc:ledger-core",
      context: { mtlsVerified: true, svidTtlMinutes: 1440, passkeyVerified: true },
    });
    expect(res.allowed).toBe(false);
    expect(res.deniedReason).toContain("CAVEAT_FAILED_SVID_TTL_EXCEEDED");
  });

  it("enforces passkey_aal3 caveat on Citadel HSM quorum_signer", () => {
    const denied = checkRebac({
      subject: "user:alice",
      relation: "quorum_signer",
      objectId: "vault:kms-root-hsm",
      context: { mtlsVerified: true, svidTtlMinutes: 15, passkeyVerified: false },
    });
    const allowed = checkRebac({
      subject: "user:alice",
      relation: "quorum_signer",
      objectId: "vault:kms-root-hsm",
      context: { mtlsVerified: true, svidTtlMinutes: 15, passkeyVerified: true },
    });
    expect(denied.allowed).toBe(false);
    expect(denied.deniedReason).toBe("CAVEAT_FAILED_FIDO2_PASSKEY_REQUIRED");
    expect(allowed.allowed).toBe(true);
  });

  it("terminates cleanly on mutual group cycles with cycleDetected = true", () => {
    const cyclic: RelationTuple[] = [
      { subject: "group:alpha#member", relation: "member", objectId: "group:beta" },
      { subject: "group:beta#member", relation: "member", objectId: "group:alpha" },
      { subject: "group:alpha#member", relation: "viewer", objectId: "vault:cycle-test" },
    ];
    const res = checkRebac({
      subject: "user:ghost",
      relation: "viewer",
      objectId: "vault:cycle-test",
      additionalTuples: cyclic,
      replaceDefaultTuples: true,
    });
    expect(res.allowed).toBe(false);
    expect(res.cycleDetected).toBe(true);
    expect(res.cyclesBroken).toBeGreaterThanOrEqual(1);
    expect(res.deniedReason).toBe("NO_VALID_PATH_CYCLE_GUARD_TRIGGERED");
  });

  it("finds valid acyclic derivation path alongside cyclic peer groups", () => {
    const mixed: RelationTuple[] = [
      { subject: "group:a#member", relation: "member", objectId: "group:b" },
      { subject: "group:b#member", relation: "member", objectId: "group:a" },
      { subject: "user:carol", relation: "member", objectId: "group:b" },
      { subject: "group:a#member", relation: "viewer", objectId: "vault:mixed" },
    ];
    const res = checkRebac({
      subject: "user:carol",
      relation: "viewer",
      objectId: "vault:mixed",
      additionalTuples: mixed,
      replaceDefaultTuples: true,
    });
    expect(res.allowed).toBe(true);
    expect(res.proofTrace.length).toBeGreaterThanOrEqual(2);
  });

  it("breaks self-referential group cycles safely", () => {
    const res = checkRebac({
      subject: "user:dave",
      relation: "member",
      objectId: "group:self",
      additionalTuples: [{ subject: "group:self#member", relation: "member", objectId: "group:self" }],
      replaceDefaultTuples: true,
    });
    expect(res.allowed).toBe(false);
    expect(res.cycleDetected).toBe(true);
    expect(res.cyclesBroken).toBe(1);
  });

  it.each([
    ["", "viewer", "vault:ledger-db"],
    ["user:bob", "", "vault:ledger-db"],
    ["user:bob", "viewer", ""],
  ])("rejects blank check arguments (%s, %s, %s)", (subject, relation, objectId) => {
    const res = checkRebac({ subject, relation, objectId });
    expect(res.allowed).toBe(false);
    expect(res.deniedReason).toBe("INVALID_CHECK_INPUT");
  });

  it("enforces maxDepth bound on deep chains", () => {
    const chain: RelationTuple[] = [
      { subject: "user:deep", relation: "member", objectId: "group:g1" },
      { subject: "group:g1#member", relation: "member", objectId: "group:g2" },
      { subject: "group:g2#member", relation: "member", objectId: "group:g3" },
      { subject: "group:g3#member", relation: "viewer", objectId: "vault:deep" },
    ];
    const shallow = checkRebac({
      subject: "user:deep",
      relation: "viewer",
      objectId: "vault:deep",
      additionalTuples: chain,
      replaceDefaultTuples: true,
      maxDepth: 1,
    });
    const full = checkRebac({
      subject: "user:deep",
      relation: "viewer",
      objectId: "vault:deep",
      additionalTuples: chain,
      replaceDefaultTuples: true,
      maxDepth: 8,
    });
    expect(shallow.allowed).toBe(false);
    expect(full.allowed).toBe(true);
  });

  it("evaluates checkCaveat directly for unknown and empty conditions", () => {
    const ctx = { mtlsVerified: true, svidTtlMinutes: 15, passkeyVerified: true, trustDomain: "aegis.corp" };
    expect(checkCaveat(null, ctx).passed).toBe(true);
    expect(checkCaveat("custom_extension", ctx).passed).toBe(true);
  });

  it("preserves default tuple immutability when additional tuples are passed", () => {
    const granted = checkRebac({
      subject: "user:eve",
      relation: "viewer",
      objectId: "vault:audit-worm",
      additionalTuples: [{ subject: "user:eve", relation: "viewer", objectId: "vault:audit-worm" }],
    });
    const baseline = checkRebac({ subject: "user:eve", relation: "viewer", objectId: "vault:audit-worm" });
    expect(granted.allowed).toBe(true);
    expect(baseline.allowed).toBe(false);
  });
});
