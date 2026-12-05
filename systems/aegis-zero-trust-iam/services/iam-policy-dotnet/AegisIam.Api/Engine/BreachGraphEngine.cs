using AegisIam.Api.Models;

namespace AegisIam.Api.Engine;

public sealed class BreachGraphEngine(ZanzibarRebacEngine rebacEngine)
{
    public BreachSimulationResponse Simulate(BreachSimulationRequest request)
    {
        ArgumentNullException.ThrowIfNull(request);

        var entryNode = EnterpriseTopology.FindNode(request.CompromisedIdentityId)
            ?? EnterpriseTopology.Nodes[0];

        var mode = NormalizeMode(request.ArchitectureMode);
        var authInfo = SpiffeAuthEngine.GetAuthMethodScore(request.AuthMethod);
        var svidTtl = Math.Clamp(request.SvidTtlMinutes <= 0 ? 15 : request.SvidTtlMinutes, 1, 129_600);

        var flatBaseline = RunBfs(
            entryNode,
            mode: "flat-vpn",
            authInfo: authInfo,
            svidTtlMinutes: 129_600,
            requireMtls: false,
            enforceRebac: false,
            enforcePasskeyStepUp: false,
            customTuples: request.CustomTuples);

        var zeroTrustBaseline = RunBfs(
            entryNode,
            mode: "zero-trust-spiffe-rebac",
            authInfo: authInfo,
            svidTtlMinutes: Math.Min(svidTtl, 15),
            requireMtls: true,
            enforceRebac: true,
            enforcePasskeyStepUp: true,
            customTuples: request.CustomTuples);

        var activeMetrics = mode switch
        {
            "flat-vpn" => flatBaseline,
            "zero-trust-spiffe-rebac" when request.RequireMtls && request.EnforceRebac && request.EnforcePasskeyStepUp && svidTtl <= 15 => zeroTrustBaseline,
            _ => RunBfs(
                entryNode,
                mode: mode,
                authInfo: authInfo,
                svidTtlMinutes: svidTtl,
                requireMtls: request.RequireMtls,
                enforceRebac: request.EnforceRebac,
                enforcePasskeyStepUp: request.EnforcePasskeyStepUp,
                customTuples: request.CustomTuples),
        };

        var totalAssetReduction = flatBaseline.ReachableAssets > 0
            ? Math.Round(((double)(flatBaseline.ReachableAssets - zeroTrustBaseline.ReachableAssets) / flatBaseline.ReachableAssets) * 100.0, 1)
            : 0.0;

        var crownJewelReduction = flatBaseline.ReachableCrownJewels > 0
            ? Math.Round(((double)(flatBaseline.ReachableCrownJewels - zeroTrustBaseline.ReachableCrownJewels) / flatBaseline.ReachableCrownJewels) * 100.0, 1)
            : 0.0;

        var avoidedLoss = Math.Max(0.0, Math.Round(flatBaseline.EstimatedBreachCostUsd - zeroTrustBaseline.EstimatedBreachCostUsd, 2));

        var initialBlocked = authInfo.CryptographicOriginBound &&
                             string.Equals(mode, "zero-trust-spiffe-rebac", StringComparison.Ordinal) &&
                             authInfo.PhishingResistanceScore >= 97.0;

        return new BreachSimulationResponse(
            CompromisedIdentityId: entryNode.Id,
            ActiveArchitectureMode: mode,
            AuthMethod: authInfo.MethodId,
            SvidTtlMinutes: svidTtl,
            ActiveMetrics: activeMetrics,
            FlatVpnBaseline: flatBaseline,
            ZeroTrustComparison: zeroTrustBaseline,
            TotalAssetReductionPercent: totalAssetReduction,
            CrownJewelReductionPercent: crownJewelReduction,
            AvoidedLossUsd: avoidedLoss,
            PhishingResistanceScore: authInfo.PhishingResistanceScore,
            InitialAuthBlockedByPasskey: initialBlocked);
    }

    private ModeBlastMetrics RunBfs(
        IdentityNode entryNode,
        string mode,
        AuthMethodPhishingScore authInfo,
        int svidTtlMinutes,
        bool requireMtls,
        bool enforceRebac,
        bool enforcePasskeyStepUp,
        IReadOnlyList<RelationTuple>? customTuples)
    {
        var totalInfra = EnterpriseTopology.InfrastructureAssetCount;
        var totalCrownJewels = EnterpriseTopology.CrownJewelCount;
        var passkeyVerified = authInfo.CryptographicOriginBound && authInfo.PhishingResistanceScore >= 97.0;

        var adjacency = EnterpriseTopology.Edges
            .GroupBy(e => e.From, StringComparer.Ordinal)
            .ToDictionary(g => g.Key, g => g.ToList(), StringComparer.Ordinal);

        var visited = new HashSet<string>(StringComparer.Ordinal) { entryNode.Id };
        var queue = new Queue<(string NodeId, int Hop, List<string> Path)>();
        queue.Enqueue((entryNode.Id, 0, [entryNode.Id]));

        var reachableAssets = new List<ReachableAsset>();
        var blockedEdges = new List<BlockedLateralEdge>();
        var seenBlockedEdge = new HashSet<string>(StringComparer.Ordinal);

        while (queue.Count > 0)
        {
            var (currentId, hop, path) = queue.Dequeue();

            if (!adjacency.TryGetValue(currentId, out var outgoingEdges))
            {
                continue;
            }

            foreach (var edge in outgoingEdges)
            {
                var targetNode = EnterpriseTopology.FindNode(edge.To);
                if (targetNode is null)
                {
                    continue;
                }

                var edgeKey = $"{edge.From}->{edge.To}";

                if (string.Equals(mode, "flat-vpn", StringComparison.Ordinal))
                {
                    if (edge.FlatVpnAllowed && visited.Add(targetNode.Id))
                    {
                        var nextPath = new List<string>(path) { targetNode.Id };
                        if (targetNode.Ring >= 1)
                        {
                            reachableAssets.Add(new ReachableAsset(
                                targetNode.Id,
                                targetNode.Label,
                                targetNode.Tier,
                                targetNode.IsCrownJewel,
                                hop + 1,
                                nextPath,
                                targetNode.EstimatedBreachImpactUsd));
                        }

                        queue.Enqueue((targetNode.Id, hop + 1, nextPath));
                    }

                    continue;
                }

                // Zero-Trust or Partial-RBAC hop verification
                var (allowed, gate, reason) = EvaluateEdgePolicy(
                    entryNode,
                    targetNode,
                    edge,
                    mode,
                    svidTtlMinutes,
                    requireMtls,
                    enforceRebac,
                    enforcePasskeyStepUp,
                    passkeyVerified,
                    customTuples);

                if (!allowed)
                {
                    if (seenBlockedEdge.Add(edgeKey))
                    {
                        blockedEdges.Add(new BlockedLateralEdge(
                            From: edge.From,
                            To: edge.To,
                            PolicyGate: gate,
                            BlockReason: reason,
                            AttemptedHop: hop + 1));
                    }

                    continue;
                }

                if (visited.Add(targetNode.Id))
                {
                    var nextPath = new List<string>(path) { targetNode.Id };
                    if (targetNode.Ring >= 1)
                    {
                        reachableAssets.Add(new ReachableAsset(
                            targetNode.Id,
                            targetNode.Label,
                            targetNode.Tier,
                            targetNode.IsCrownJewel,
                            hop + 1,
                            nextPath,
                            targetNode.EstimatedBreachImpactUsd));
                    }

                    queue.Enqueue((targetNode.Id, hop + 1, nextPath));
                }
            }
        }

        // In Flat VPN mode, legacy east-west peer routing exposes remaining flat RFC1918 assets if not directly linked from entry gateway
        if (string.Equals(mode, "flat-vpn", StringComparison.Ordinal))
        {
            foreach (var node in EnterpriseTopology.Nodes.Where(n => n.Ring >= 1 && !visited.Contains(n.Id)))
            {
                visited.Add(node.Id);
                reachableAssets.Add(new ReachableAsset(
                    node.Id,
                    node.Label,
                    node.Tier,
                    node.IsCrownJewel,
                    Math.Max(2, node.Ring + 1),
                    [entryNode.Id, "gw:edge-envoy", node.Id],
                    node.EstimatedBreachImpactUsd));
            }
        }

        var reachableCrownCount = reachableAssets.Count(a => a.IsCrownJewel);
        var exposureScore = totalInfra > 0
            ? Math.Round(((double)reachableAssets.Count / totalInfra) * 100.0, 1)
            : 0.0;
        var breachCost = Math.Round(reachableAssets.Sum(a => a.RiskImpactUsd), 2);
        var containmentSec = mode switch
        {
            "flat-vpn" => 18_316_800.0, // 212 days industry mean dwell time
            "partial-rbac" => 14_400.0, // 4 hours manual SOC revoke
            _ => Math.Round(4.2 + (svidTtlMinutes * 0.15), 1),
        };

        return new ModeBlastMetrics(
            Mode: mode,
            TotalInfrastructureAssets: totalInfra,
            ReachableAssets: reachableAssets.Count,
            TotalCrownJewels: totalCrownJewels,
            ReachableCrownJewels: reachableCrownCount,
            ExposureScorePercent: exposureScore,
            EstimatedBreachCostUsd: breachCost,
            MeanContainmentSeconds: containmentSec,
            CompromisedNodes: reachableAssets,
            BlockedEdges: blockedEdges);
    }

    private (bool Allowed, string PolicyGate, string BlockReason) EvaluateEdgePolicy(
        IdentityNode entryNode,
        IdentityNode targetNode,
        TopologyEdge edge,
        string mode,
        int svidTtlMinutes,
        bool requireMtls,
        bool enforceRebac,
        bool enforcePasskeyStepUp,
        bool passkeyVerified,
        IReadOnlyList<RelationTuple>? customTuples)
    {
        // Gate 1: SPIFFE mTLS peer verification and short-lived SVID enforcement
        if (requireMtls && edge.MtlsRequired)
        {
            if (string.Equals(edge.Protocol, "L4-Flat-Bridge", StringComparison.Ordinal))
            {
                return (false, "SPIFFE_MTLS_MESH", "Lateral gateway bridge disabled: explicit SPIFFE workload peer trust required.");
            }

            if (svidTtlMinutes > 60 && targetNode.Ring >= 1)
            {
                return (false, "SPIFFE_SVID_TTL", $"Rejected stale credential TTL ({svidTtlMinutes}m > 60m policy ceiling) at {targetNode.Id}.");
            }
        }

        // Gate 2: Passkey FIDO2/WebAuthn step-up for sensitive gateways and Crown-Jewel HSMs
        if (enforcePasskeyStepUp && targetNode.RequiresPasskeyStepUp && !passkeyVerified)
        {
            return (false, "FIDO2_PASSKEY_STEPUP", $"Phishing-resistant FIDO2/WebAuthn AAL3 step-up required for {targetNode.Id}.");
        }

        // Gate 3: Zanzibar ReBAC relation-tuple authorization check
        if (enforceRebac)
        {
            var check = rebacEngine.Check(new RebacCheckRequest(
                Subject: entryNode.Id,
                Relation: edge.RequiredRelation,
                ObjectId: targetNode.Id,
                AdditionalTuples: customTuples,
                Context: new CaveatContext(
                    MtlsVerified: requireMtls,
                    SvidTtlMinutes: svidTtlMinutes,
                    PasskeyVerified: passkeyVerified)));

            if (!check.Allowed)
            {
                return (
                    false,
                    "ZANZIBAR_REBAC",
                    $"ReBAC denied ({entryNode.Id}, {edge.RequiredRelation}, {targetNode.Id}): {check.DeniedReason ?? "NO_RELATION_PATH"}.");
            }
        }
        else if (string.Equals(mode, "partial-rbac", StringComparison.Ordinal) && targetNode.Ring >= 4)
        {
            return (false, "HSM_QUORUM_GATE", $"Citadel HSM {targetNode.Id} requires dual-control cryptographic quorum.");
        }

        return (true, "ALLOWED", "Verified by SPIFFE mTLS + Zanzibar ReBAC.");
    }

    private static string NormalizeMode(string? mode) =>
        (mode ?? string.Empty).Trim().ToLowerInvariant() switch
        {
            "flat-vpn" => "flat-vpn",
            "partial-rbac" => "partial-rbac",
            _ => "zero-trust-spiffe-rebac",
        };

    public static double ComputeBlastGraphRiskScore(ModeBlastMetrics metrics)
    {
        ArgumentNullException.ThrowIfNull(metrics);
        var assetRatio = metrics.TotalInfrastructureAssets > 0
            ? (double)metrics.ReachableAssets / metrics.TotalInfrastructureAssets
            : 0.0;
        var crownRatio = metrics.TotalCrownJewels > 0
            ? (double)metrics.ReachableCrownJewels / metrics.TotalCrownJewels
            : 0.0;
        return Math.Round(((assetRatio * 0.45) + (crownRatio * 0.55)) * 100.0, 1, MidpointRounding.AwayFromZero);
    }
}
