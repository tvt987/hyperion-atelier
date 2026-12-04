using ChronoBft.Api.Models;

namespace ChronoBft.Api.Engine;

public sealed class PartitionAnalyzer
{
    private static readonly int[] PartitionMajorPercentages = [100, 80, 70, 60, 50];

    public PartitionMatrixResult Analyze(PartitionMatrixRequest request)
    {
        BftConsensusEngine.ValidateValidatorCount(request.ValidatorCount);
        if (request.NetworkDelayMs < 10 || request.NetworkDelayMs > 5000)
        {
            throw new ArgumentOutOfRangeException(nameof(request), "NetworkDelayMs must be between 10 and 5000.");
        }

        int n = request.ValidatorCount;
        int f = BftConsensusEngine.ComputeMaxFaults(n);
        int q = BftConsensusEngine.ComputeQuorumThreshold(n);

        // Quorum intersection lemma: |Q1 ∩ Q2| >= 2q - n; honest overlap >= (2q - n) - f >= 1
        int minIntersection = (2 * q) - n;
        int honestOverlapLowerBound = minIntersection - f;
        bool intersectionGuaranteed = honestOverlapLowerBound >= 1;

        QuorumIntersectionProof proof = new(
            ValidatorCount: n,
            MaxFaultsF: f,
            QuorumThreshold: q,
            MinQuorumIntersection: minIntersection,
            HonestOverlapLowerBound: honestOverlapLowerBound,
            IntersectionGuaranteed: intersectionGuaranteed,
            Formula: $"|Q1 ∩ Q2| >= 2({q}) - {n} = {minIntersection}; honest overlap >= {minIntersection} - {f} = {honestOverlapLowerBound} >= 1"
        );

        int maxCurveN = Math.Clamp(request.MaxValidatorsForCurve, 22, 64);
        List<LatencyScalingPoint> curve = [];
        for (int size = 4; size <= maxCurveN; size += 3)
        {
            int sf = BftConsensusEngine.ComputeMaxFaults(size);
            int sq = BftConsensusEngine.ComputeQuorumThreshold(size);
            int hsMsg = BftConsensusEngine.ComputeHotStuffMessages(size);
            int pbftMsg = BftConsensusEngine.ComputePbftMessages(size);

            // HotStuff O(n): 3.45*Delta + linear BLS aggregation overhead
            double hsLatency = Math.Round(request.NetworkDelayMs * 3.45 + size * 3.4, 2);
            // PBFT O(n^2): 3.0*Delta + quadratic all-to-all broadcast congestion
            double pbftLatency = Math.Round(request.NetworkDelayMs * 3.0 + size * size * 0.65 + size * 2.2, 2);
            double reduction = Math.Round(pbftMsg / (double)hsMsg, 2);

            curve.Add(new LatencyScalingPoint(
                ValidatorCount: size,
                MaxFaultsF: sf,
                QuorumThreshold: sq,
                HotStuffMessages: hsMsg,
                PbftMessages: pbftMsg,
                HotStuffLatencyMs: hsLatency,
                PbftLatencyMs: pbftLatency,
                MessageReductionFactor: reduction
            ));
        }

        List<SafetyLivenessPoint> phaseDiagram = [];
        int maxSweepByzantine = Math.Min(n, (int)Math.Ceiling(n * 0.67));

        for (int b = 0; b <= maxSweepByzantine; b++)
        {
            double frac = Math.Round(b / (double)n, 4);
            int totalHonest = n - b;

            foreach (int majorPct in PartitionMajorPercentages)
            {
                int minorPct = 100 - majorPct;
                int majorHonest = (int)Math.Round(totalHonest * (majorPct / 100.0), MidpointRounding.AwayFromZero);
                bool safetyHolds = b <= f;
                bool canFormQuorum = majorHonest >= q;
                bool livenessHolds = safetyHolds && canFormQuorum;

                string regime = !safetyHolds
                    ? "SAFETY_BREACH"
                    : livenessHolds
                        ? "SAFE_AND_LIVE"
                        : "SAFE_HALTED";

                phaseDiagram.Add(new SafetyLivenessPoint(
                    ByzantineCount: b,
                    ByzantineFraction: frac,
                    PartitionMajorPct: majorPct,
                    PartitionMinorPct: minorPct,
                    MajorPartitionHonestNodes: majorHonest,
                    CanFormQuorum: canFormQuorum,
                    SafetyHolds: safetyHolds,
                    LivenessHolds: livenessHolds,
                    Regime: regime
                ));
            }
        }

        return new PartitionMatrixResult(
            InvariantProof: proof,
            LatencyCurve: curve,
            PhaseDiagram: phaseDiagram,
            CriticalThresholdFraction: Math.Round(f / (double)n, 4),
            TheoreticalByzantineLimit: 0.3333
        );
    }
}
