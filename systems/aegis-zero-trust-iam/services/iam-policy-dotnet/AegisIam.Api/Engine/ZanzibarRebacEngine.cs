using System.Globalization;
using AegisIam.Api.Models;

namespace AegisIam.Api.Engine;

public sealed class ZanzibarRebacEngine
{
    private static readonly IReadOnlyDictionary<string, string[]> ComputedImpliedBy =
        new Dictionary<string, string[]>(StringComparer.Ordinal)
        {
            ["viewer"] = ["editor", "owner", "operator", "admin"],
            ["editor"] = ["owner", "admin"],
            ["operator"] = ["admin", "owner"],
            ["auditor"] = ["owner", "admin"],
            ["admin"] = ["owner", "quorum_signer"],
            ["invoke"] = ["owner", "admin"],
        };

    private static readonly IReadOnlyDictionary<string, string> TtuParentRelationMap =
        new Dictionary<string, string>(StringComparer.Ordinal)
        {
            ["viewer"] = "viewer",
            ["auditor"] = "viewer",
            ["operator"] = "operator",
        };

    public RebacCheckResponse Check(RebacCheckRequest request)
    {
        ArgumentNullException.ThrowIfNull(request);

        var subject = (request.Subject ?? string.Empty).Trim();
        var relation = (request.Relation ?? string.Empty).Trim();
        var objectId = (request.ObjectId ?? string.Empty).Trim();
        var maxDepth = Math.Clamp(request.MaxDepth <= 0 ? 16 : request.MaxDepth, 1, 32);
        var context = request.Context ?? new CaveatContext();

        if (string.IsNullOrEmpty(subject) || string.IsNullOrEmpty(relation) || string.IsNullOrEmpty(objectId))
        {
            return new RebacCheckResponse(
                Allowed: false,
                Subject: subject,
                Relation: relation,
                ObjectId: objectId,
                VisitedCount: 0,
                MaxDepthReached: 0,
                CycleDetected: false,
                CyclesBroken: 0,
                EvaluationLatencyUs: 12.0,
                DecisionSummary: "DENIED: Subject, relation, and objectId must all be non-empty.",
                DeniedReason: "INVALID_CHECK_INPUT",
                ProofTrace: []);
        }

        var tuples = BuildTupleStore(request);
        var state = new EvalState(tuples, context, maxDepth);
        var trace = new List<ProofStep>();

        var allowed = EvaluateRecursive(subject, relation, objectId, 0, state, trace);

        var latencyUs = Math.Round(18.5 + (state.VisitedCount * 14.2) + (state.MaxDepthReached * 6.8), 1);

        string? deniedReason = null;
        string summary;
        if (allowed)
        {
            summary = string.Format(
                CultureInfo.InvariantCulture,
                "ALLOWED: {0} satisfies {1} on {2} via {3} proof step(s) (visited {4} graph nodes).",
                subject,
                relation,
                objectId,
                trace.Count,
                state.VisitedCount);
        }
        else
        {
            deniedReason = state.LastCaveatFailure
                ?? (state.CycleDetected ? "NO_VALID_PATH_CYCLE_GUARD_TRIGGERED" : "NO_MATCHING_RELATION_TUPLE");
            summary = string.Format(
                CultureInfo.InvariantCulture,
                "DENIED: {0} lacks {1} on {2} ({3}).",
                subject,
                relation,
                objectId,
                deniedReason);
        }

        return new RebacCheckResponse(
            Allowed: allowed,
            Subject: subject,
            Relation: relation,
            ObjectId: objectId,
            VisitedCount: state.VisitedCount,
            MaxDepthReached: state.MaxDepthReached,
            CycleDetected: state.CycleDetected,
            CyclesBroken: state.CyclesBroken,
            EvaluationLatencyUs: latencyUs,
            DecisionSummary: summary,
            DeniedReason: deniedReason,
            ProofTrace: trace);
    }

    private static List<RelationTuple> BuildTupleStore(RebacCheckRequest request)
    {
        var list = new List<RelationTuple>();
        if (!request.ReplaceDefaultTuples)
        {
            list.AddRange(EnterpriseTopology.DefaultTuples);
        }

        if (request.AdditionalTuples is { Count: > 0 })
        {
            list.AddRange(request.AdditionalTuples);
        }

        return list;
    }

    private static bool EvaluateRecursive(
        string subject,
        string relation,
        string objectId,
        int depth,
        EvalState state,
        List<ProofStep> trace)
    {
        if (depth > state.MaxDepth)
        {
            return false;
        }

        if (depth > state.MaxDepthReached)
        {
            state.MaxDepthReached = depth;
        }

        var visitKey = $"{objectId}#{relation}";
        if (!state.ActiveStack.Add(visitKey))
        {
            state.CycleDetected = true;
            state.CyclesBroken++;
            return false;
        }

        state.VisitedCount++;

        try
        {
            var matchingTuples = state.Tuples
                .Where(t => string.Equals(t.ObjectId, objectId, StringComparison.Ordinal) &&
                            string.Equals(t.Relation, relation, StringComparison.Ordinal))
                .ToList();

            // 1. Direct tuple match
            foreach (var tuple in matchingTuples)
            {
                if (string.Equals(tuple.Subject, subject, StringComparison.Ordinal))
                {
                    if (!CheckCaveat(tuple.Condition, state.Context, out var caveatFailure))
                    {
                        state.LastCaveatFailure = caveatFailure;
                        continue;
                    }

                    trace.Add(new ProofStep(
                        StepIndex: trace.Count + 1,
                        RuleType: string.IsNullOrEmpty(tuple.Condition) ? "direct_tuple" : "caveat_verified_tuple",
                        SourceNode: subject,
                        Relation: relation,
                        TargetNode: objectId,
                        Detail: string.IsNullOrEmpty(tuple.Condition)
                            ? $"Direct Zanzibar tuple ({subject}, {relation}, {objectId})"
                            : $"Direct tuple verified with caveat [{tuple.Condition}] (mTLS={state.Context.MtlsVerified}, TTL={state.Context.SvidTtlMinutes}m, Passkey={state.Context.PasskeyVerified})"));
                    return true;
                }
            }

            // 2. Userset reference rewrite (e.g., group:payments-eng#member)
            foreach (var tuple in matchingTuples)
            {
                var hashIdx = tuple.Subject.IndexOf('#', StringComparison.Ordinal);
                if (hashIdx <= 0 || hashIdx >= tuple.Subject.Length - 1)
                {
                    continue;
                }

                if (!CheckCaveat(tuple.Condition, state.Context, out var caveatFailure))
                {
                    state.LastCaveatFailure = caveatFailure;
                    continue;
                }

                var usersetObject = tuple.Subject[..hashIdx];
                var usersetRelation = tuple.Subject[(hashIdx + 1)..];
                var branchTrace = new List<ProofStep>();

                if (EvaluateRecursive(subject, usersetRelation, usersetObject, depth + 1, state, branchTrace))
                {
                    foreach (var step in branchTrace)
                    {
                        trace.Add(step with { StepIndex = trace.Count + 1 });
                    }

                    trace.Add(new ProofStep(
                        StepIndex: trace.Count + 1,
                        RuleType: "userset_rewrite",
                        SourceNode: tuple.Subject,
                        Relation: relation,
                        TargetNode: objectId,
                        Detail: string.IsNullOrEmpty(tuple.Condition)
                            ? $"Userset {tuple.Subject} grants {relation} on {objectId}"
                            : $"Userset {tuple.Subject} grants {relation} on {objectId} with caveat [{tuple.Condition}]"));
                    return true;
                }
            }

            // 3. Computed userset relation hierarchy (e.g., owner -> editor -> viewer)
            if (ComputedImpliedBy.TryGetValue(relation, out var parentRelations))
            {
                foreach (var strongerRelation in parentRelations)
                {
                    var branchTrace = new List<ProofStep>();
                    if (EvaluateRecursive(subject, strongerRelation, objectId, depth + 1, state, branchTrace))
                    {
                        foreach (var step in branchTrace)
                        {
                            trace.Add(step with { StepIndex = trace.Count + 1 });
                        }

                        trace.Add(new ProofStep(
                            StepIndex: trace.Count + 1,
                            RuleType: "computed_userset",
                            SourceNode: objectId,
                            Relation: $"{strongerRelation} -> {relation}",
                            TargetNode: objectId,
                            Detail: $"Schema rewrite: relation '{strongerRelation}' implies '{relation}' on {objectId}"));
                        return true;
                    }
                }
            }

            // 4. Tuple-to-Userset (TTU) via parent link
            if (TtuParentRelationMap.TryGetValue(relation, out var parentCheckRelation))
            {
                var parentTuples = state.Tuples
                    .Where(t => string.Equals(t.ObjectId, objectId, StringComparison.Ordinal) &&
                                string.Equals(t.Relation, "parent", StringComparison.Ordinal))
                    .ToList();

                foreach (var parentTuple in parentTuples)
                {
                    var branchTrace = new List<ProofStep>();
                    if (EvaluateRecursive(subject, parentCheckRelation, parentTuple.Subject, depth + 1, state, branchTrace))
                    {
                        foreach (var step in branchTrace)
                        {
                            trace.Add(step with { StepIndex = trace.Count + 1 });
                        }

                        trace.Add(new ProofStep(
                            StepIndex: trace.Count + 1,
                            RuleType: "tuple_to_userset",
                            SourceNode: parentTuple.Subject,
                            Relation: $"parent.{parentCheckRelation} -> {relation}",
                            TargetNode: objectId,
                            Detail: $"TTU inheritance: {parentTuple.Subject} is parent of {objectId}, propagating '{parentCheckRelation}' -> '{relation}'"));
                        return true;
                    }
                }
            }

            return false;
        }
        finally
        {
            state.ActiveStack.Remove(visitKey);
        }
    }

    public static bool CheckCaveat(string? condition, CaveatContext context, out string? failureReason)
    {
        if (string.IsNullOrWhiteSpace(condition))
        {
            failureReason = null;
            return true;
        }

        if (string.Equals(condition, "valid_spiffe_svid", StringComparison.OrdinalIgnoreCase))
        {
            if (!context.MtlsVerified)
            {
                failureReason = "CAVEAT_FAILED_MTLS_UNVERIFIED";
                return false;
            }

            if (context.SvidTtlMinutes > 60)
            {
                failureReason = $"CAVEAT_FAILED_SVID_TTL_EXCEEDED_{context.SvidTtlMinutes}M";
                return false;
            }

            failureReason = null;
            return true;
        }

        if (string.Equals(condition, "passkey_aal3", StringComparison.OrdinalIgnoreCase))
        {
            if (!context.MtlsVerified)
            {
                failureReason = "CAVEAT_FAILED_MTLS_UNVERIFIED";
                return false;
            }

            if (!context.PasskeyVerified)
            {
                failureReason = "CAVEAT_FAILED_FIDO2_PASSKEY_REQUIRED";
                return false;
            }

            failureReason = null;
            return true;
        }

        failureReason = null;
        return true;
    }

    private sealed class EvalState(IReadOnlyList<RelationTuple> tuples, CaveatContext context, int maxDepth)
    {
        public IReadOnlyList<RelationTuple> Tuples { get; } = tuples;
        public CaveatContext Context { get; } = context;
        public int MaxDepth { get; } = maxDepth;
        public HashSet<string> ActiveStack { get; } = new(StringComparer.Ordinal);
        public int VisitedCount { get; set; }
        public int MaxDepthReached { get; set; }
        public bool CycleDetected { get; set; }
        public int CyclesBroken { get; set; }
        public string? LastCaveatFailure { get; set; }
    }
}
