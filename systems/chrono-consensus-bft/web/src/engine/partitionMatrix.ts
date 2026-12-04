import {
  computeHotStuffMessages,
  computeMaxFaults,
  computePbftMessages,
  computeQuorumThreshold,
  validateValidatorCount
} from './bftEngine';
import type {
  LatencyScalingPoint,
  PartitionMatrixRequest,
  PartitionMatrixResult,
  SafetyLivenessPoint,
  SafetyRegime
} from './types';

const PARTITION_MAJOR_PERCENTAGES = [100, 80, 70, 60, 50];

function roundTo(val: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(val * factor) / factor;
}

export function analyzePartitionMatrix(request: PartitionMatrixRequest): PartitionMatrixResult {
  validateValidatorCount(request.validatorCount);
  if (request.networkDelayMs < 10 || request.networkDelayMs > 5000) {
    throw new RangeError('NetworkDelayMs must be between 10 and 5000.');
  }

  const n = request.validatorCount;
  const f = computeMaxFaults(n);
  const q = computeQuorumThreshold(n);

  const minIntersection = 2 * q - n;
  const honestOverlapLowerBound = minIntersection - f;
  const intersectionGuaranteed = honestOverlapLowerBound >= 1;

  const maxCurveN = Math.min(64, Math.max(22, request.maxValidatorsForCurve ?? 40));
  const latencyCurve: LatencyScalingPoint[] = [];

  for (let size = 4; size <= maxCurveN; size += 3) {
    const sf = computeMaxFaults(size);
    const sq = computeQuorumThreshold(size);
    const hsMsg = computeHotStuffMessages(size);
    const pbftMsg = computePbftMessages(size);

    const hsLatency = roundTo(request.networkDelayMs * 3.45 + size * 3.4, 2);
    const pbftLatency = roundTo(request.networkDelayMs * 3.0 + size * size * 0.65 + size * 2.2, 2);
    const reduction = roundTo(pbftMsg / hsMsg, 2);

    latencyCurve.push({
      validatorCount: size,
      maxFaultsF: sf,
      quorumThreshold: sq,
      hotStuffMessages: hsMsg,
      pbftMessages: pbftMsg,
      hotStuffLatencyMs: hsLatency,
      pbftLatencyMs: pbftLatency,
      messageReductionFactor: reduction
    });
  }

  const phaseDiagram: SafetyLivenessPoint[] = [];
  const maxSweepByzantine = Math.min(n, Math.ceil(n * 0.67));

  for (let b = 0; b <= maxSweepByzantine; b++) {
    const frac = roundTo(b / n, 4);
    const totalHonest = n - b;

    for (const majorPct of PARTITION_MAJOR_PERCENTAGES) {
      const minorPct = 100 - majorPct;
      const majorHonest = Math.round(totalHonest * (majorPct / 100.0));
      const safetyHolds = b <= f;
      const canFormQuorum = majorHonest >= q;
      const livenessHolds = safetyHolds && canFormQuorum;

      const regime: SafetyRegime = !safetyHolds
        ? 'SAFETY_BREACH'
        : livenessHolds
          ? 'SAFE_AND_LIVE'
          : 'SAFE_HALTED';

      phaseDiagram.push({
        byzantineCount: b,
        byzantineFraction: frac,
        partitionMajorPct: majorPct,
        partitionMinorPct: minorPct,
        majorPartitionHonestNodes: majorHonest,
        canFormQuorum,
        safetyHolds,
        livenessHolds,
        regime
      });
    }
  }

  return {
    invariantProof: {
      validatorCount: n,
      maxFaultsF: f,
      quorumThreshold: q,
      minQuorumIntersection: minIntersection,
      honestOverlapLowerBound,
      intersectionGuaranteed,
      formula: `|Q1 ∩ Q2| >= 2(${q}) - ${n} = ${minIntersection}; honest overlap >= ${minIntersection} - ${f} = ${honestOverlapLowerBound} >= 1`
    },
    latencyCurve,
    phaseDiagram,
    criticalThresholdFraction: roundTo(f / n, 4),
    theoreticalByzantineLimit: 0.3333
  };
}
