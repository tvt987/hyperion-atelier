import { describe, expect, it } from "vitest";
import { simulateBreach } from "../breachGraphTwin";
import { CROWN_JEWEL_COUNT, ENTERPRISE_EDGES, ENTERPRISE_NODES, INFRASTRUCTURE_ASSET_COUNT } from "../presets";

describe("BreachGraphTwin (Attack-Graph BFS Blast-Radius Analyzer)", () => {
  it("contains compromised contractor Dave to 2/22 assets (-90.9%) and 0/11 crown jewels (-100%)", () => {
    const res = simulateBreach({
      compromisedIdentityId: "user:dave",
      architectureMode: "zero-trust-spiffe-rebac",
      authMethod: "sms-otp",
      svidTtlMinutes: 15,
    });
    expect(res.flatVpnBaseline.reachableAssets).toBe(22);
    expect(res.flatVpnBaseline.reachableCrownJewels).toBe(11);
    expect(res.zeroTrustComparison.reachableAssets).toBe(2);
    expect(res.zeroTrustComparison.reachableCrownJewels).toBe(0);
    expect(res.totalAssetReductionPercent).toBe(90.9);
    expect(res.crownJewelReductionPercent).toBe(100);
    expect(res.avoidedLossUsd).toBeGreaterThan(30_000_000);
    expect(res.activeMetrics.blockedEdges.length).toBeGreaterThan(0);
  });

  it("contains compromised Payments Engineer Bob to 1/11 crown jewels (-90.9% crown reduction)", () => {
    const res = simulateBreach({
      compromisedIdentityId: "user:bob",
      architectureMode: "zero-trust-spiffe-rebac",
      authMethod: "platform-passkey",
      svidTtlMinutes: 15,
    });
    expect(res.zeroTrustComparison.reachableCrownJewels).toBe(1);
    expect(res.crownJewelReductionPercent).toBe(90.9);
    expect(res.zeroTrustComparison.compromisedNodes.some((n) => n.nodeId === "vault:ledger-db")).toBe(true);
    expect(res.zeroTrustComparison.compromisedNodes.some((n) => n.nodeId === "vault:kms-root-hsm")).toBe(false);
  });

  it("contains SOC analyst Carol to audit-worm only (-90.9% crown reduction)", () => {
    const res = simulateBreach({
      compromisedIdentityId: "user:carol",
      architectureMode: "zero-trust-spiffe-rebac",
      authMethod: "totp",
      svidTtlMinutes: 15,
    });
    expect(res.zeroTrustComparison.reachableAssets).toBe(3);
    expect(res.zeroTrustComparison.reachableCrownJewels).toBe(1);
    expect(res.crownJewelReductionPercent).toBe(90.9);
    expect(res.zeroTrustComparison.blockedEdges.some((e) => e.policyGate === "FIDO2_PASSKEY_STEPUP")).toBe(true);
  });

  it("contains CI/CD OIDC runner to 2/22 assets (-90.9%) and 0/11 crown jewels", () => {
    const res = simulateBreach({
      compromisedIdentityId: "workload:ci-runner",
      architectureMode: "zero-trust-spiffe-rebac",
      authMethod: "spiffe-svid",
      svidTtlMinutes: 15,
    });
    expect(res.zeroTrustComparison.reachableAssets).toBe(2);
    expect(res.zeroTrustComparison.reachableCrownJewels).toBe(0);
    expect(res.totalAssetReductionPercent).toBe(90.9);
    expect(res.crownJewelReductionPercent).toBe(100);
  });

  it("blocks SRE Alice at admin-bastion when phishable SMS OTP lacks FIDO2 step-up", () => {
    const res = simulateBreach({
      compromisedIdentityId: "user:alice",
      architectureMode: "zero-trust-spiffe-rebac",
      authMethod: "sms-otp",
      svidTtlMinutes: 15,
    });
    expect(res.zeroTrustComparison.reachableAssets).toBe(0);
    expect(
      res.zeroTrustComparison.blockedEdges.some(
        (e) => e.to === "gw:admin-bastion" && e.policyGate === "FIDO2_PASSKEY_STEPUP"
      )
    ).toBe(true);
  });

  it("flags initialAuthBlockedByPasskey when FIDO2 hardware passkey is enforced in Zero-Trust", () => {
    const res = simulateBreach({
      compromisedIdentityId: "user:alice",
      architectureMode: "zero-trust-spiffe-rebac",
      authMethod: "fido2-hardware-passkey",
      svidTtlMinutes: 15,
    });
    expect(res.initialAuthBlockedByPasskey).toBe(true);
    expect(res.phishingResistanceScore).toBe(99.4);
  });

  it("exposes all 22 infrastructure assets and 11 crown jewels in Flat Perimeter VPN mode", () => {
    const res = simulateBreach({
      compromisedIdentityId: "user:dave",
      architectureMode: "flat-vpn",
      authMethod: "sms-otp",
      svidTtlMinutes: 129_600,
    });
    expect(res.activeArchitectureMode).toBe("flat-vpn");
    expect(res.activeMetrics.reachableAssets).toBe(22);
    expect(res.activeMetrics.reachableCrownJewels).toBe(11);
    expect(res.activeMetrics.exposureScorePercent).toBe(100);
    expect(res.activeMetrics.blockedEdges).toHaveLength(0);
  });

  it("triggers SPIFFE_SVID_TTL block gate when credential TTL exceeds 60m ceiling", () => {
    const res = simulateBreach({
      compromisedIdentityId: "user:bob",
      architectureMode: "zero-trust-spiffe-rebac",
      authMethod: "platform-passkey",
      svidTtlMinutes: 1440,
    });
    expect(res.activeMetrics.blockedEdges.some((e) => e.policyGate === "SPIFFE_SVID_TTL")).toBe(true);
  });

  it("places partial-rbac between zero-trust and flat-vpn exposure", () => {
    const res = simulateBreach({
      compromisedIdentityId: "user:bob",
      architectureMode: "partial-rbac",
      authMethod: "platform-passkey",
      svidTtlMinutes: 15,
      requireMtls: true,
      enforceRebac: false,
      enforcePasskeyStepUp: false,
    });
    expect(res.activeMetrics.reachableAssets).toBeGreaterThan(res.zeroTrustComparison.reachableAssets);
    expect(res.activeMetrics.reachableAssets).toBeLessThan(res.flatVpnBaseline.reachableAssets);
    expect(res.activeMetrics.blockedEdges.some((e) => e.policyGate === "HSM_QUORUM_GATE")).toBe(true);
  });

  it("reflects custom Zanzibar tuples dynamically in BFS reachability", () => {
    const res = simulateBreach({
      compromisedIdentityId: "user:dave",
      architectureMode: "zero-trust-spiffe-rebac",
      authMethod: "platform-passkey",
      svidTtlMinutes: 15,
      customTuples: [
        { subject: "user:dave", relation: "viewer", objectId: "vault:pii-directory", condition: "valid_spiffe_svid" },
      ],
    });
    expect(res.zeroTrustComparison.compromisedNodes.some((n) => n.nodeId === "vault:pii-directory")).toBe(true);
  });

  it.each(["user:dave", "user:bob", "user:carol", "user:alice", "workload:ci-runner"])(
    "guarantees Zero-Trust strictly dominates Flat VPN for %s",
    (id) => {
      const res = simulateBreach({ compromisedIdentityId: id });
      expect(res.zeroTrustComparison.reachableAssets).toBeLessThan(res.flatVpnBaseline.reachableAssets);
      expect(res.zeroTrustComparison.reachableCrownJewels).toBeLessThan(res.flatVpnBaseline.reachableCrownJewels);
      expect(res.zeroTrustComparison.meanContainmentSeconds).toBeLessThan(15);
      expect(res.flatVpnBaseline.meanContainmentSeconds).toBeGreaterThan(15_000_000);
    }
  );

  it("maintains exact topology graph invariants (27 nodes, 22 infra, 11 crown jewels)", () => {
    expect(ENTERPRISE_NODES).toHaveLength(27);
    expect(INFRASTRUCTURE_ASSET_COUNT).toBe(22);
    expect(CROWN_JEWEL_COUNT).toBe(11);
    const idSet = new Set(ENTERPRISE_NODES.map((n) => n.id));
    expect(idSet.size).toBe(27);
    for (const edge of ENTERPRISE_EDGES) {
      expect(idSet.has(edge.from)).toBe(true);
      expect(idSet.has(edge.to)).toBe(true);
    }
  });
});
