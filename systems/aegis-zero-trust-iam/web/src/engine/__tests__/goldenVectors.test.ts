import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { computeBlastGraphRiskScore, simulateBreach } from "../breachGraphTwin";
import { evaluatePolicyPrecedence } from "../policyPrecedenceTwin";
import { evaluateSvidRotation, verifySvidChain } from "../spiffeAuthTwin";
import type {
  ArchitectureMode,
  AuthMethodId,
  PolicyEvaluationRequest,
  RelationTuple,
  SvidChainVerificationRequest,
} from "../types";
import { checkRebac } from "../zanzibarTwin";

interface GoldenVectorsFile {
  schemaVersion: string;
  system: string;
  rebacVectors: Array<{
    id: string;
    subject: string;
    relation: string;
    objectId: string;
    replaceDefaultTuples: boolean;
    additionalTuples: RelationTuple[];
    context: {
      mtlsVerified: boolean;
      svidTtlMinutes: number;
      passkeyVerified: boolean;
      trustDomain: string;
    };
    expectedAllowed: boolean;
    expectedRuleType: string | null;
    expectedCycleDetected: boolean;
    expectedMinCyclesBroken: number;
    expectedDeniedReason: string | null;
  }>;
  policyPrecedenceVectors: Array<{
    id: string;
    request: PolicyEvaluationRequest;
    expectedEffect: "ALLOW" | "DENY";
    expectedOutcome: string;
    expectedWinningRuleId: string | null;
    expectedFailedConstraint?: string;
  }>;
  svidChainVectors: Array<{
    id: string;
    request: SvidChainVerificationRequest;
    expectedValid: boolean;
    expectedReasonCode: string;
    expectedNeedsRotation: boolean;
    expectedTtlMinutes: number;
  }>;
  svidRotationBenchmarks: {
    activeSvidTtlMinutes: number;
    staticKeyTtlDays: number;
    attackerMedianPivotMinutes: number;
    expectedReductionFactorVsStatic: number;
    expectedExposureReductionPercent: number;
    expectedActiveExploitProbPercent: number;
    expectedStaticExploitProbPercent: number;
  };
  blastRadiusVectors: Array<{
    id: string;
    compromisedIdentityId: string;
    architectureMode: ArchitectureMode;
    authMethod: AuthMethodId;
    svidTtlMinutes: number;
    expectedFlatVpnReachableAssets: number;
    expectedFlatVpnCrownJewels: number;
    expectedActiveReachableAssets: number;
    expectedActiveCrownJewels: number;
    expectedAssetReductionPercent: number;
    expectedCrownJewelReductionPercent: number;
    expectedAvoidedLossUsd: number;
    expectedActiveGraphRiskScore: number;
    expectedFlatVpnGraphRiskScore: number;
  }>;
}

const GOLDEN_PATH = resolve(__dirname, "../../../../tests/golden_vectors.json");
const GOLDEN: GoldenVectorsFile = JSON.parse(readFileSync(GOLDEN_PATH, "utf-8"));

describe("Shared tests/golden_vectors.json Parity (FE Vitest <-> .NET 10 xUnit)", () => {
  it("loads golden_vectors.json v11 schema cleanly", () => {
    expect(GOLDEN.schemaVersion).toBe("11.0.0");
    expect(GOLDEN.system).toBe("aegis-zero-trust-iam");
    expect(GOLDEN.rebacVectors.length).toBeGreaterThanOrEqual(12);
    expect(GOLDEN.policyPrecedenceVectors.length).toBeGreaterThanOrEqual(8);
    expect(GOLDEN.svidChainVectors.length).toBeGreaterThanOrEqual(8);
    expect(GOLDEN.blastRadiusVectors.length).toBeGreaterThanOrEqual(6);
  });

  describe("Zanzibar ReBAC transitive relation, precedence, HSM guard, caveats & cycle guard", () => {
    it.each(GOLDEN.rebacVectors)("$id", (vec) => {
      const res = checkRebac({
        subject: vec.subject,
        relation: vec.relation,
        objectId: vec.objectId,
        replaceDefaultTuples: vec.replaceDefaultTuples,
        additionalTuples: vec.additionalTuples,
        context: vec.context,
      });

      expect(res.allowed).toBe(vec.expectedAllowed);
      expect(res.cycleDetected).toBe(vec.expectedCycleDetected);
      expect(res.cyclesBroken).toBeGreaterThanOrEqual(vec.expectedMinCyclesBroken);
      expect(res.deniedReason).toBe(vec.expectedDeniedReason);
      if (vec.expectedRuleType) {
        expect(res.proofTrace.some((s) => s.ruleType === vec.expectedRuleType)).toBe(true);
      } else {
        expect(res.proofTrace).toHaveLength(0);
      }
    });
  });

  describe("RBAC/ABAC Policy Evaluation Precedence (Explicit Deny Overrides Allow)", () => {
    it.each(GOLDEN.policyPrecedenceVectors)("$id", (vec) => {
      const res = evaluatePolicyPrecedence(vec.request);

      expect(res.effect).toBe(vec.expectedEffect);
      expect(res.precedenceOutcome).toBe(vec.expectedOutcome);
      expect(res.winningRuleId).toBe(vec.expectedWinningRuleId);
      if (vec.expectedFailedConstraint) {
        expect(res.failedAbacConstraints).toContain(vec.expectedFailedConstraint);
      }
    });
  });

  describe("SPIFFE X.509 SVID Chain & mTLS Verification", () => {
    it.each(GOLDEN.svidChainVectors)("$id", (vec) => {
      const res = verifySvidChain(vec.request);

      expect(res.valid).toBe(vec.expectedValid);
      expect(res.reasonCode).toBe(vec.expectedReasonCode);
      expect(res.needsRotation).toBe(vec.expectedNeedsRotation);
      expect(res.ttlMinutes).toBeCloseTo(vec.expectedTtlMinutes, 2);
    });

    it("matches exact 15m vs 90d rotation exposure benchmark", () => {
      const b = GOLDEN.svidRotationBenchmarks;
      const res = evaluateSvidRotation({
        activeSvidTtlMinutes: b.activeSvidTtlMinutes,
        staticKeyTtlDays: b.staticKeyTtlDays,
        attackerMedianPivotMinutes: b.attackerMedianPivotMinutes,
      });

      expect(res.activeReductionFactorVsStatic).toBe(b.expectedReductionFactorVsStatic);
      expect(res.activeExposureReductionPercent).toBe(b.expectedExposureReductionPercent);
      expect(res.activeExploitationProbabilityPercent).toBe(b.expectedActiveExploitProbPercent);
      expect(res.staticExploitationProbabilityPercent).toBe(b.expectedStaticExploitProbPercent);
    });
  });

  describe("Lateral-Movement Blast-Radius Containment & Graph Risk Score", () => {
    it.each(GOLDEN.blastRadiusVectors)("$id", (vec) => {
      const res = simulateBreach({
        compromisedIdentityId: vec.compromisedIdentityId,
        architectureMode: vec.architectureMode,
        authMethod: vec.authMethod,
        svidTtlMinutes: vec.svidTtlMinutes,
        requireMtls: vec.architectureMode !== "flat-vpn",
        enforceRebac: vec.architectureMode === "zero-trust-spiffe-rebac",
        enforcePasskeyStepUp: vec.architectureMode === "zero-trust-spiffe-rebac",
      });

      expect(res.flatVpnBaseline.reachableAssets).toBe(vec.expectedFlatVpnReachableAssets);
      expect(res.flatVpnBaseline.reachableCrownJewels).toBe(vec.expectedFlatVpnCrownJewels);
      expect(res.activeMetrics.reachableAssets).toBe(vec.expectedActiveReachableAssets);
      expect(res.activeMetrics.reachableCrownJewels).toBe(vec.expectedActiveCrownJewels);
      expect(res.totalAssetReductionPercent).toBe(vec.expectedAssetReductionPercent);
      expect(res.crownJewelReductionPercent).toBe(vec.expectedCrownJewelReductionPercent);
      expect(res.avoidedLossUsd).toBe(vec.expectedAvoidedLossUsd);
      expect(computeBlastGraphRiskScore(res.activeMetrics)).toBe(vec.expectedActiveGraphRiskScore);
      expect(computeBlastGraphRiskScore(res.flatVpnBaseline)).toBe(
        vec.expectedFlatVpnGraphRiskScore,
      );
    });
  });

  describe("Edge-Case Hardening for Policy Precedence & SVID Chain Verifier", () => {
    it("rejects malformed SPIFFE SAN URI cleanly", () => {
      const res = verifySvidChain({
        spiffeId: "https://aegis.corp/workload/ledger",
        expectedTrustDomain: "aegis.corp",
        issuedAtEpochSec: 1000,
        expiresAtEpochSec: 1900,
        nowEpochSec: 1200,
        maxAllowedTtlMinutes: 60,
        chainCertTrustAnchors: ["leaf", "root"],
        pinnedRootAnchor: "root",
        serialNumber: "AA:BB",
      });
      expect(res.valid).toBe(false);
      expect(res.reasonCode).toBe("INVALID_SPIFFE_URI");
    });

    it("rejects not-yet-valid future SVID certificate", () => {
      const res = verifySvidChain({
        spiffeId: "spiffe://aegis.corp/ns/fin/sa/ledger-core",
        expectedTrustDomain: "aegis.corp",
        issuedAtEpochSec: 2000,
        expiresAtEpochSec: 2900,
        nowEpochSec: 1500,
        maxAllowedTtlMinutes: 60,
        chainCertTrustAnchors: ["leaf", "root"],
        pinnedRootAnchor: "root",
        serialNumber: "AA:BB",
      });
      expect(res.valid).toBe(false);
      expect(res.reasonCode).toBe("SVID_NOT_YET_VALID");
    });

    it("rejects excessive certificate chain depth > 4", () => {
      const res = verifySvidChain({
        spiffeId: "spiffe://aegis.corp/ns/fin/sa/ledger-core",
        expectedTrustDomain: "aegis.corp",
        issuedAtEpochSec: 1000,
        expiresAtEpochSec: 1900,
        nowEpochSec: 1200,
        maxAllowedTtlMinutes: 60,
        chainCertTrustAnchors: ["c1", "c2", "c3", "c4", "root"],
        pinnedRootAnchor: "root",
        serialNumber: "AA:BB",
      });
      expect(res.valid).toBe(false);
      expect(res.reasonCode).toBe("INVALID_CHAIN_DEPTH");
    });

    it("fails closed on insufficient ABAC trust level", () => {
      const res = evaluatePolicyPrecedence({
        subject: "user:bob",
        groups: ["group:payments-eng"],
        action: "viewer",
        resource: "vault:ledger-db",
        mtlsVerified: true,
        svidTtlMinutes: 15,
        passkeyVerified: false,
        trustLevel: 1,
        rebacAllowed: true,
      });
      expect(res.effect).toBe("DENY");
      expect(res.failedAbacConstraints).toContain("INSUFFICIENT_TRUST_LEVEL");
    });

    it("custom wildcard emergency DENY rule overrides custom ALLOW rule", () => {
      const res = evaluatePolicyPrecedence({
        subject: "user:alice",
        groups: ["group:platform-sre"],
        action: "operator",
        resource: "vault:secret-kv",
        mtlsVerified: true,
        svidTtlMinutes: 10,
        passkeyVerified: true,
        trustLevel: 3,
        rebacAllowed: true,
        rules: [
          {
            id: "ALLOW-ALL-SRE",
            description: "Allow SRE",
            effect: "ALLOW",
            subjectPattern: "group:platform-sre",
            action: "*",
            resourcePattern: "vault:*",
          },
          {
            id: "DENY-FREEZE-ALL-VAULTS",
            description: "Incident freeze",
            effect: "DENY",
            subjectPattern: "*",
            action: "*",
            resourcePattern: "vault:*",
          },
        ],
      });
      expect(res.effect).toBe("DENY");
      expect(res.precedenceOutcome).toBe("EXPLICIT_DENY");
      expect(res.winningRuleId).toBe("DENY-FREEZE-ALL-VAULTS");
      expect(res.matchedAllowRules).toContain("ALLOW-ALL-SRE");
    });

    it("allows contractor read-only access to customer portal under valid mTLS", () => {
      const res = evaluatePolicyPrecedence({
        subject: "user:dave",
        groups: ["group:external-contractors"],
        action: "viewer",
        resource: "svc:customer-portal",
        mtlsVerified: true,
        svidTtlMinutes: 15,
        passkeyVerified: false,
        trustLevel: 1,
        rebacAllowed: true,
      });
      expect(res.effect).toBe("ALLOW");
      expect(res.winningRuleId).toBe("ALLOW-CONTRACTOR-PORTAL");
    });
  });
});
