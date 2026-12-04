import { describe, expect, it } from 'vitest';
import { analyzePartitionMatrix } from '../partitionMatrix';

describe('Partition Matrix & Complexity Scaling Analysis', () => {
  it.each([
    [4, 1, 3, 2, 1],
    [7, 2, 5, 3, 1],
    [10, 3, 7, 4, 1],
    [13, 4, 9, 5, 1],
    [16, 5, 11, 6, 1],
    [19, 6, 13, 7, 1],
    [22, 7, 15, 8, 1]
  ])(
    'proves quorum intersection honest overlap >= 1 for n=%i',
    (n, expectedF, expectedQ, expectedMinInter, expectedHonest) => {
      const res = analyzePartitionMatrix({ validatorCount: n, networkDelayMs: 120 });

      expect(res.invariantProof.maxFaultsF).toBe(expectedF);
      expect(res.invariantProof.quorumThreshold).toBe(expectedQ);
      expect(res.invariantProof.minQuorumIntersection).toBe(expectedMinInter);
      expect(res.invariantProof.honestOverlapLowerBound).toBeGreaterThanOrEqual(expectedHonest);
      expect(res.invariantProof.intersectionGuaranteed).toBe(true);
    }
  );

  it('demonstrates PBFT O(n^2) latency and message divergence vs HotStuff O(n)', () => {
    const res = analyzePartitionMatrix({
      validatorCount: 13,
      networkDelayMs: 120,
      maxValidatorsForCurve: 40
    });

    expect(res.latencyCurve.length).toBeGreaterThanOrEqual(10);
    const first = res.latencyCurve[0];
    const last = res.latencyCurve[res.latencyCurve.length - 1];

    expect(last.pbftLatencyMs).toBeGreaterThan(last.hotStuffLatencyMs);
    expect(last.messageReductionFactor).toBeGreaterThan(first.messageReductionFactor);
    expect(last.pbftMessages).toBeGreaterThan(last.hotStuffMessages * 10);
  });

  it('classifies SAFE_AND_LIVE, SAFE_HALTED, and SAFETY_BREACH phase regimes accurately', () => {
    const res = analyzePartitionMatrix({ validatorCount: 13, networkDelayMs: 120 });

    const healthy = res.phaseDiagram.find((p) => p.byzantineCount === 0 && p.partitionMajorPct === 100);
    const split50 = res.phaseDiagram.find((p) => p.byzantineCount === 0 && p.partitionMajorPct === 50);
    const breach = res.phaseDiagram.find((p) => p.byzantineCount === 5 && p.partitionMajorPct === 100);

    expect(healthy?.regime).toBe('SAFE_AND_LIVE');
    expect(split50?.regime).toBe('SAFE_HALTED');
    expect(split50?.safetyHolds).toBe(true);
    expect(split50?.livenessHolds).toBe(false);
    expect(breach?.regime).toBe('SAFETY_BREACH');
    expect(breach?.safetyHolds).toBe(false);
  });

  it('reports theoretical 1/3 Byzantine limit and exact critical threshold fraction', () => {
    const res = analyzePartitionMatrix({ validatorCount: 13, networkDelayMs: 120 });
    expect(res.theoreticalByzantineLimit).toBe(0.3333);
    expect(res.criticalThresholdFraction).toBeCloseTo(4 / 13, 3);
  });

  it('validates networkDelayMs bounds', () => {
    expect(() => analyzePartitionMatrix({ validatorCount: 13, networkDelayMs: 5 })).toThrow(RangeError);
    expect(() => analyzePartitionMatrix({ validatorCount: 13, networkDelayMs: 9000 })).toThrow(RangeError);
  });
});
