import {
  CROWN_JEWEL_COUNT,
  ENTERPRISE_EDGES,
  ENTERPRISE_NODES,
  INFRASTRUCTURE_ASSET_COUNT,
  findTopologyNode,
} from "./presets";
import { getAuthMethodScore } from "./spiffeAuthTwin";
import { checkRebac } from "./zanzibarTwin";
import type {
  ArchitectureMode,
  AuthMethodPhishingScore,
  BlockedLateralEdge,
  BreachSimulationRequest,
  BreachSimulationResponse,
  IdentityNode,
  ModeBlastMetrics,
  ReachableAsset,
  RelationTuple,
  TopologyEdge,
} from "./types";

function normalizeMode(mode?: string): ArchitectureMode {
  const m = (mode ?? "").trim().toLowerCase();
  if (m === "flat-vpn") return "flat-vpn";
  if (m === "partial-rbac") return "partial-rbac";
  return "zero-trust-spiffe-rebac";
}

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

/**
 * Weighted lateral-movement blast-radius graph risk score (0..100):
 * 45% infrastructure asset breadth + 55% crown-jewel vault reachability.
 */
export function computeBlastGraphRiskScore(metrics: ModeBlastMetrics): number {
  const assetRatio =
    metrics.totalInfrastructureAssets > 0
      ? metrics.reachableAssets / metrics.totalInfrastructureAssets
      : 0;
  const crownRatio =
    metrics.totalCrownJewels > 0
      ? metrics.reachableCrownJewels / metrics.totalCrownJewels
      : 0;
  return round1((assetRatio * 0.45 + crownRatio * 0.55) * 100);
}

function evaluateEdgePolicy(
  entryNode: IdentityNode,
  targetNode: IdentityNode,
  edge: TopologyEdge,
  mode: ArchitectureMode,
  svidTtlMinutes: number,
  requireMtls: boolean,
  enforceRebac: boolean,
  enforcePasskeyStepUp: boolean,
  passkeyVerified: boolean,
  customTuples?: RelationTuple[]
): { allowed: boolean; policyGate: string; blockReason: string } {
  if (requireMtls && edge.mtlsRequired) {
    if (edge.protocol === "L4-Flat-Bridge") {
      return {
        allowed: false,
        policyGate: "SPIFFE_MTLS_MESH",
        blockReason:
          "Lateral gateway bridge disabled: explicit SPIFFE workload peer trust required.",
      };
    }

    if (svidTtlMinutes > 60 && targetNode.ring >= 1) {
      return {
        allowed: false,
        policyGate: "SPIFFE_SVID_TTL",
        blockReason: `Rejected stale credential TTL (${svidTtlMinutes}m > 60m policy ceiling) at ${targetNode.id}.`,
      };
    }
  }

  if (enforcePasskeyStepUp && targetNode.requiresPasskeyStepUp && !passkeyVerified) {
    return {
      allowed: false,
      policyGate: "FIDO2_PASSKEY_STEPUP",
      blockReason: `Phishing-resistant FIDO2/WebAuthn AAL3 step-up required for ${targetNode.id}.`,
    };
  }

  if (enforceRebac) {
    const check = checkRebac({
      subject: entryNode.id,
      relation: edge.requiredRelation,
      objectId: targetNode.id,
      additionalTuples: customTuples,
      context: {
        mtlsVerified: requireMtls,
        svidTtlMinutes,
        passkeyVerified,
      },
    });

    if (!check.allowed) {
      return {
        allowed: false,
        policyGate: "ZANZIBAR_REBAC",
        blockReason: `ReBAC denied (${entryNode.id}, ${edge.requiredRelation}, ${targetNode.id}): ${check.deniedReason ?? "NO_RELATION_PATH"}.`,
      };
    }
  } else if (mode === "partial-rbac" && targetNode.ring >= 4) {
    return {
      allowed: false,
      policyGate: "HSM_QUORUM_GATE",
      blockReason: `Citadel HSM ${targetNode.id} requires dual-control cryptographic quorum.`,
    };
  }

  return {
    allowed: true,
    policyGate: "ALLOWED",
    blockReason: "Verified by SPIFFE mTLS + Zanzibar ReBAC.",
  };
}

function runBfs(
  entryNode: IdentityNode,
  mode: ArchitectureMode,
  authInfo: AuthMethodPhishingScore,
  svidTtlMinutes: number,
  requireMtls: boolean,
  enforceRebac: boolean,
  enforcePasskeyStepUp: boolean,
  customTuples?: RelationTuple[]
): ModeBlastMetrics {
  const passkeyVerified =
    authInfo.cryptographicOriginBound && authInfo.phishingResistanceScore >= 97.0;

  const adjacency = new Map<string, TopologyEdge[]>();
  for (const edge of ENTERPRISE_EDGES) {
    const bucket = adjacency.get(edge.from);
    if (bucket) {
      bucket.push(edge);
    } else {
      adjacency.set(edge.from, [edge]);
    }
  }

  const visited = new Set<string>([entryNode.id]);
  const queue: Array<{ nodeId: string; hop: number; path: string[] }> = [
    { nodeId: entryNode.id, hop: 0, path: [entryNode.id] },
  ];

  const compromisedNodes: ReachableAsset[] = [];
  const blockedEdges: BlockedLateralEdge[] = [];
  const seenBlocked = new Set<string>();

  while (queue.length > 0) {
    const current = queue.shift()!;
    const outgoing = adjacency.get(current.nodeId);
    if (!outgoing) continue;

    for (const edge of outgoing) {
      const targetNode = findTopologyNode(edge.to);
      if (!targetNode) continue;

      const edgeKey = `${edge.from}->${edge.to}`;

      if (mode === "flat-vpn") {
        if (edge.flatVpnAllowed && !visited.has(targetNode.id)) {
          visited.add(targetNode.id);
          const nextPath = [...current.path, targetNode.id];
          if (targetNode.ring >= 1) {
            compromisedNodes.push({
              nodeId: targetNode.id,
              label: targetNode.label,
              tier: targetNode.tier,
              isCrownJewel: targetNode.isCrownJewel,
              hopDistance: current.hop + 1,
              attackPath: nextPath,
              riskImpactUsd: targetNode.estimatedBreachImpactUsd,
            });
          }
          queue.push({ nodeId: targetNode.id, hop: current.hop + 1, path: nextPath });
        }
        continue;
      }

      const decision = evaluateEdgePolicy(
        entryNode,
        targetNode,
        edge,
        mode,
        svidTtlMinutes,
        requireMtls,
        enforceRebac,
        enforcePasskeyStepUp,
        passkeyVerified,
        customTuples
      );

      if (!decision.allowed) {
        if (!seenBlocked.has(edgeKey)) {
          seenBlocked.add(edgeKey);
          blockedEdges.push({
            from: edge.from,
            to: edge.to,
            policyGate: decision.policyGate,
            blockReason: decision.blockReason,
            attemptedHop: current.hop + 1,
          });
        }
        continue;
      }

      if (!visited.has(targetNode.id)) {
        visited.add(targetNode.id);
        const nextPath = [...current.path, targetNode.id];
        if (targetNode.ring >= 1) {
          compromisedNodes.push({
            nodeId: targetNode.id,
            label: targetNode.label,
            tier: targetNode.tier,
            isCrownJewel: targetNode.isCrownJewel,
            hopDistance: current.hop + 1,
            attackPath: nextPath,
            riskImpactUsd: targetNode.estimatedBreachImpactUsd,
          });
        }
        queue.push({ nodeId: targetNode.id, hop: current.hop + 1, path: nextPath });
      }
    }
  }

  if (mode === "flat-vpn") {
    for (const node of ENTERPRISE_NODES) {
      if (node.ring >= 1 && !visited.has(node.id)) {
        visited.add(node.id);
        compromisedNodes.push({
          nodeId: node.id,
          label: node.label,
          tier: node.tier,
          isCrownJewel: node.isCrownJewel,
          hopDistance: Math.max(2, node.ring + 1),
          attackPath: [entryNode.id, "gw:edge-envoy", node.id],
          riskImpactUsd: node.estimatedBreachImpactUsd,
        });
      }
    }
  }

  const reachableCrownJewels = compromisedNodes.filter((a) => a.isCrownJewel).length;
  const exposureScorePercent =
    INFRASTRUCTURE_ASSET_COUNT > 0
      ? round1((compromisedNodes.length / INFRASTRUCTURE_ASSET_COUNT) * 100)
      : 0;
  const estimatedBreachCostUsd =
    Math.round(compromisedNodes.reduce((sum, a) => sum + a.riskImpactUsd, 0) * 100) / 100;
  const meanContainmentSeconds =
    mode === "flat-vpn"
      ? 18_316_800
      : mode === "partial-rbac"
        ? 14_400
        : round1(4.2 + svidTtlMinutes * 0.15);

  return {
    mode,
    totalInfrastructureAssets: INFRASTRUCTURE_ASSET_COUNT,
    reachableAssets: compromisedNodes.length,
    totalCrownJewels: CROWN_JEWEL_COUNT,
    reachableCrownJewels,
    exposureScorePercent,
    estimatedBreachCostUsd,
    meanContainmentSeconds,
    compromisedNodes,
    blockedEdges,
  };
}

export function simulateBreach(
  request: BreachSimulationRequest
): BreachSimulationResponse {
  const entryNode =
    findTopologyNode(request.compromisedIdentityId) ?? ENTERPRISE_NODES[0];
  const mode = normalizeMode(request.architectureMode);
  const authInfo = getAuthMethodScore(request.authMethod ?? "sms-otp");
  const svidTtl = Math.min(
    129_600,
    Math.max(1, request.svidTtlMinutes && request.svidTtlMinutes > 0 ? request.svidTtlMinutes : 15)
  );
  const requireMtls = request.requireMtls ?? true;
  const enforceRebac = request.enforceRebac ?? true;
  const enforcePasskeyStepUp = request.enforcePasskeyStepUp ?? true;

  const flatVpnBaseline = runBfs(
    entryNode,
    "flat-vpn",
    authInfo,
    129_600,
    false,
    false,
    false,
    request.customTuples
  );

  const zeroTrustComparison = runBfs(
    entryNode,
    "zero-trust-spiffe-rebac",
    authInfo,
    Math.min(svidTtl, 15),
    true,
    true,
    true,
    request.customTuples
  );

  const activeMetrics =
    mode === "flat-vpn"
      ? flatVpnBaseline
      : mode === "zero-trust-spiffe-rebac" &&
          requireMtls &&
          enforceRebac &&
          enforcePasskeyStepUp &&
          svidTtl <= 15
        ? zeroTrustComparison
        : runBfs(
            entryNode,
            mode,
            authInfo,
            svidTtl,
            requireMtls,
            enforceRebac,
            enforcePasskeyStepUp,
            request.customTuples
          );

  const totalAssetReductionPercent =
    flatVpnBaseline.reachableAssets > 0
      ? round1(
          ((flatVpnBaseline.reachableAssets - zeroTrustComparison.reachableAssets) /
            flatVpnBaseline.reachableAssets) *
            100
        )
      : 0;

  const crownJewelReductionPercent =
    flatVpnBaseline.reachableCrownJewels > 0
      ? round1(
          ((flatVpnBaseline.reachableCrownJewels - zeroTrustComparison.reachableCrownJewels) /
            flatVpnBaseline.reachableCrownJewels) *
            100
        )
      : 0;

  const avoidedLossUsd = Math.max(
    0,
    Math.round(
      (flatVpnBaseline.estimatedBreachCostUsd - zeroTrustComparison.estimatedBreachCostUsd) *
        100
    ) / 100
  );

  const initialAuthBlockedByPasskey =
    authInfo.cryptographicOriginBound &&
    mode === "zero-trust-spiffe-rebac" &&
    authInfo.phishingResistanceScore >= 97.0;

  return {
    compromisedIdentityId: entryNode.id,
    activeArchitectureMode: mode,
    authMethod: authInfo.methodId,
    svidTtlMinutes: svidTtl,
    activeMetrics,
    flatVpnBaseline,
    zeroTrustComparison,
    totalAssetReductionPercent,
    crownJewelReductionPercent,
    avoidedLossUsd,
    phishingResistanceScore: authInfo.phishingResistanceScore,
    initialAuthBlockedByPasskey,
  };
}
