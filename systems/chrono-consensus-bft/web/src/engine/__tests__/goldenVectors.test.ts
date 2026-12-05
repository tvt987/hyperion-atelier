// @ts-expect-error Node built-in module available in Vitest runtime
import { readFileSync } from 'node:fs';
// @ts-expect-error Node built-in module available in Vitest runtime
import { dirname, resolve } from 'node:path';
// @ts-expect-error Node built-in module available in Vitest runtime
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  computeHotStuffMessages,
  computeMaxFaults,
  computePbftMessages,
  computeQuorumThreshold,
  computeStakeQuorumThreshold,
  createGenesisValidators,
  injectByzantine,
  runRound
} from '../bftEngine';
import {
  compareHlc,
  computeHlcCausalDigest,
  formatHlcCompact,
  mergeHlcRemote,
  simulateConsensusHlcTrace,
  tickHlcLocal
} from '../hlc';
import { analyzePartitionMatrix } from '../partitionMatrix';
import type { AttackType, HlcTimestamp } from '../types';

const CURRENT_DIR = dirname(fileURLToPath(import.meta.url));
const GOLDEN_PATH = resolve(CURRENT_DIR, '..', '..', '..', '..', 'tests', 'golden_vectors.json');

interface GoldenVectors {
  schemaVersion: string;
  quorumAndIntersection: Array<{
    n: number;
    f: number;
    q: number;
    minIntersection: number;
    honestOverlapLowerBound: number;
    totalGenesisStake: number;
    stakeQuorumThreshold: number;
    smallestQuorumStake: number;
    stakeQuorumSatisfied: boolean;
  }>;
  safetyVsLiveness: Array<{
    n: number;
    byzantineCount: number;
    majorPct: number;
    expectedSafetyHolds: boolean;
    expectedLivenessHolds: boolean;
    expectedRegime: string;
    roundCommitted: boolean;
    roundSafetyProven: boolean;
  }>;
  viewChangeAndThreeChain: Array<{
    name: string;
    request: {
      validatorCount: number;
      view: number;
      height: number;
      networkDelayMs: number;
      silentLeader: boolean;
      byzantineCount: number;
      consecutiveTimeouts: number;
      seed: number;
      slashedValidatorIds?: string[];
    };
    expected: {
      originalLeaderId: string;
      activeLeaderId: string;
      effectiveView: number;
      pacemakerTriggered: boolean;
      pacemakerRecovered: boolean;
      timeoutMs: number;
      timeoutCertificateHash: string;
      committed: boolean;
      safeNodeVerified: boolean;
      committedBlockHash: string;
      lockedQcHash: string;
      highQcHash: string;
      prepareAggSig: string;
      preCommitAggSig: string;
      commitAggSig: string;
      decideAggSig: string;
      prepareSignerBitmask: string;
      threeChainStages: string[];
    };
  }>;
  hlcCausality: {
    localTicks: Array<{
      name: string;
      current: HlcTimestamp;
      wallNowMs: number;
      maxDriftMs: number;
      expected: HlcTimestamp;
      expectedCompact: string;
      expectedDigest: string;
    }>;
    remoteMerges: Array<{
      name: string;
      local: HlcTimestamp;
      remote: HlcTimestamp;
      wallNowMs: number;
      maxDriftMs: number;
      expected: {
        merged: HlcTimestamp;
        compact: string;
        causalDigest: string;
        branchTaken: string;
        driftMs: number;
        strictlyMonotonicOverLocal: boolean;
        strictlyMonotonicOverRemote: boolean;
      };
    }>;
    driftRejections: Array<{
      name: string;
      local: HlcTimestamp;
      remote: HlcTimestamp;
      wallNowMs: number;
      maxDriftMs: number;
    }>;
  };
  messageComplexityScaling: Array<{
    n: number;
    hotStuffMessages: number;
    pbftMessages: number;
    messageReductionFactor: number;
  }>;
  correlatedSlashing: Array<{
    request: {
      validatorCount: number;
      view: number;
      height: number;
      equivocatingCount: number;
      targetLeader: boolean;
      attackType: AttackType;
      networkDelayMs: number;
      seed: number;
    };
    expected: {
      totalEquivocators: number;
      correlatedSlashPercent: number;
      totalBurnedStake: number;
      safetyPreserved: boolean;
      forkRiskDetected: boolean;
      firstEvidenceHash: string;
      postAttackCommitted: boolean;
    };
  }>;
}

const GOLDEN: GoldenVectors = JSON.parse(readFileSync(GOLDEN_PATH, 'utf-8'));

describe('Shared Golden Vectors Cross-Language Parity (TS FE <-> .NET 10 BE)', () => {
  it('loads wave11-chrono-bft-v1 golden vectors cleanly', () => {
    expect(GOLDEN.schemaVersion).toBe('wave11-chrono-bft-v1');
    expect(GOLDEN.quorumAndIntersection.length).toBe(19);
  });

  describe('1. Quorum 2f+1, Intersection |Q1 ∩ Q2| >= f+1 & Stake Guard across N in [4..22]', () => {
    for (const vec of GOLDEN.quorumAndIntersection) {
      it(`matches exact quorum & stake threshold for N=${vec.n}`, () => {
        const f = computeMaxFaults(vec.n);
        const q = computeQuorumThreshold(vec.n);
        const genesis = createGenesisValidators(vec.n, 42);
        const totalStake = genesis.reduce((acc, v) => acc + v.initialStake, 0);
        const stakeThreshold = computeStakeQuorumThreshold(totalStake);
        const smallestQuorum = [...genesis]
          .sort((a, b) => a.initialStake - b.initialStake)
          .slice(0, q)
          .reduce((acc, v) => acc + v.initialStake, 0);
        const minIntersection = 2 * q - vec.n;

        expect(f).toBe(vec.f);
        expect(q).toBe(vec.q);
        expect(minIntersection).toBe(vec.minIntersection);
        // Stake-weighted supermajority (N - f) always intersects in >= f + 1 nodes for every N >= 4
        expect(vec.n - 2 * f).toBeGreaterThanOrEqual(f + 1);
        // Canonical 3f + 1 rings satisfy exact cardinality intersection |Q1 ∩ Q2| >= f + 1 with >= 1 honest overlap
        if (vec.n === 3 * f + 1) {
          expect(minIntersection).toBeGreaterThanOrEqual(f + 1);
          expect(minIntersection - f).toBeGreaterThanOrEqual(1);
        }
        expect(minIntersection - f).toBe(vec.honestOverlapLowerBound);
        expect(totalStake).toBe(vec.totalGenesisStake);
        expect(stakeThreshold).toBe(vec.stakeQuorumThreshold);
        expect(smallestQuorum).toBe(vec.smallestQuorumStake);
        expect(smallestQuorum >= stakeThreshold).toBe(vec.stakeQuorumSatisfied);
      });
    }
  });

  describe('2. Liveness vs Safety Violation at f >= N/3 & Network Partitions', () => {
    for (const vec of GOLDEN.safetyVsLiveness) {
      it(`verifies regime=${vec.expectedRegime} at N=${vec.n}, b=${vec.byzantineCount}, split=${vec.majorPct}%`, () => {
        const matrix = analyzePartitionMatrix({
          validatorCount: vec.n,
          networkDelayMs: 120,
          maxValidatorsForCurve: 40
        });
        const pt = matrix.phaseDiagram.find(
          (p) => p.byzantineCount === vec.byzantineCount && p.partitionMajorPct === vec.majorPct
        );
        expect(pt).toBeDefined();
        expect(pt?.safetyHolds).toBe(vec.expectedSafetyHolds);
        expect(pt?.livenessHolds).toBe(vec.expectedLivenessHolds);
        expect(pt?.regime).toBe(vec.expectedRegime);

        const round = runRound({
          validatorCount: vec.n,
          view: 2,
          height: 105,
          networkDelayMs: 120,
          silentLeader: false,
          byzantineCount: vec.byzantineCount,
          consecutiveTimeouts: 0,
          seed: 42
        });
        expect(round.metrics.committed).toBe(vec.roundCommitted);
        expect(round.protocolInvariant.safetyProven).toBe(vec.roundSafetyProven);
      });
    }
  });

  describe('3. View-Change Leader Rotation & 3-Chain Lock Byte-for-Byte SHA-256 Parity', () => {
    for (const vec of GOLDEN.viewChangeAndThreeChain) {
      it(`matches byte-for-byte hashes for scenario ${vec.name}`, () => {
        const res = runRound(vec.request);
        expect(res.pacemaker.originalLeaderId).toBe(vec.expected.originalLeaderId);
        expect(res.pacemaker.activeLeaderId).toBe(vec.expected.activeLeaderId);
        expect(res.pacemaker.effectiveView).toBe(vec.expected.effectiveView);
        expect(res.pacemaker.triggered).toBe(vec.expected.pacemakerTriggered);
        expect(res.pacemaker.recovered).toBe(vec.expected.pacemakerRecovered);
        expect(res.pacemaker.timeoutMs).toBe(vec.expected.timeoutMs);
        expect(res.pacemaker.timeoutCertificateHash).toBe(vec.expected.timeoutCertificateHash);
        expect(res.metrics.committed).toBe(vec.expected.committed);
        expect(res.metrics.safeNodeVerified).toBe(vec.expected.safeNodeVerified);
        expect(res.metrics.committedBlockHash).toBe(vec.expected.committedBlockHash);
        expect(res.metrics.lockedQcHash).toBe(vec.expected.lockedQcHash);
        expect(res.metrics.highQcHash).toBe(vec.expected.highQcHash);
        expect(res.phases[0].blsAggregateSignature).toBe(vec.expected.prepareAggSig);
        expect(res.phases[1].blsAggregateSignature).toBe(vec.expected.preCommitAggSig);
        expect(res.phases[2].blsAggregateSignature).toBe(vec.expected.commitAggSig);
        expect(res.phases[3].blsAggregateSignature).toBe(vec.expected.decideAggSig);
        expect(res.phases[0].signerBitmask).toBe(vec.expected.prepareSignerBitmask);
        expect(res.threeChain.map((b) => b.pipelineStage)).toEqual(vec.expected.threeChainStages);
      });
    }
  });

  describe('4. Hybrid Logical Clock (HLC) Monotonic Causality & Byzantine Skew Guard', () => {
    for (const vec of GOLDEN.hlcCausality.localTicks) {
      it(`matches local HLC tick: ${vec.name}`, () => {
        const next = tickHlcLocal(vec.current, vec.wallNowMs, vec.maxDriftMs);
        expect(next).toEqual(vec.expected);
        expect(compareHlc(next, vec.current)).toBeGreaterThan(0);
        expect(formatHlcCompact(next)).toBe(vec.expectedCompact);
        expect(computeHlcCausalDigest(next)).toBe(vec.expectedDigest);
      });
    }

    for (const vec of GOLDEN.hlcCausality.remoteMerges) {
      it(`matches remote HLC causal merge: ${vec.name}`, () => {
        const res = mergeHlcRemote({
          local: vec.local,
          remote: vec.remote,
          wallNowMs: vec.wallNowMs,
          maxDriftMs: vec.maxDriftMs
        });
        expect(res.merged).toEqual(vec.expected.merged);
        expect(res.compact).toBe(vec.expected.compact);
        expect(res.causalDigest).toBe(vec.expected.causalDigest);
        expect(res.branchTaken).toBe(vec.expected.branchTaken);
        expect(res.driftMs).toBe(vec.expected.driftMs);
        expect(res.strictlyMonotonicOverLocal).toBe(true);
        expect(res.strictlyMonotonicOverRemote).toBe(true);
      });
    }

    for (const vec of GOLDEN.hlcCausality.driftRejections) {
      it(`rejects excessive clock skew: ${vec.name}`, () => {
        expect(() =>
          mergeHlcRemote({
            local: vec.local,
            remote: vec.remote,
            wallNowMs: vec.wallNowMs,
            maxDriftMs: vec.maxDriftMs
          })
        ).toThrow(RangeError);
      });
    }

    it('maintains strict monotonic causal ordering across a 4-hop consensus trace', () => {
      const trace = simulateConsensusHlcTrace(
        'VLD-01',
        ['VLD-01', 'VLD-02', 'VLD-03', 'VLD-04', 'VLD-05'],
        1_764_800_000_000,
        120
      );
      expect(trace.length).toBe(4);
      for (let i = 0; i < trace.length; i++) {
        expect(trace[i].result.strictlyMonotonicOverLocal).toBe(true);
        expect(trace[i].result.strictlyMonotonicOverRemote).toBe(true);
        if (i > 0) {
          expect(compareHlc(trace[i].result.merged, trace[i - 1].result.merged)).toBeGreaterThan(0);
        }
      }
    });
  });

  describe('5. HotStuff O(N) vs PBFT O(N^2) Threshold-Signature Complexity Scaling', () => {
    for (const vec of GOLDEN.messageComplexityScaling) {
      it(`matches exact message complexity & reduction at N=${vec.n}`, () => {
        const hs = computeHotStuffMessages(vec.n);
        const pbft = computePbftMessages(vec.n);
        const ratio = Math.round((pbft / hs) * 100) / 100;
        expect(hs).toBe(vec.hotStuffMessages);
        expect(pbft).toBe(vec.pbftMessages);
        expect(ratio).toBe(vec.messageReductionFactor);
        if (vec.n === 13) expect(ratio).toBeGreaterThanOrEqual(6.0);
        if (vec.n === 16) expect(ratio).toBeGreaterThan(8.0);
      });
    }
  });

  describe('6. Correlated Slashing (5%-33%) & DuplicateVoteEvidence Hash Parity', () => {
    for (const vec of GOLDEN.correlatedSlashing) {
      it(`matches slashing summary for k=${vec.request.equivocatingCount}`, () => {
        const res = injectByzantine(vec.request);
        expect(res.slashingSummary.totalEquivocators).toBe(vec.expected.totalEquivocators);
        expect(res.slashingSummary.correlatedSlashPercent).toBe(vec.expected.correlatedSlashPercent);
        expect(res.slashingSummary.totalBurnedStake).toBe(vec.expected.totalBurnedStake);
        expect(res.slashingSummary.safetyPreserved).toBe(vec.expected.safetyPreserved);
        expect(res.slashingSummary.forkRiskDetected).toBe(vec.expected.forkRiskDetected);
        expect(res.fraudProofs[0]?.evidenceHash).toBe(vec.expected.firstEvidenceHash);
        expect(res.postAttackRound.metrics.committed).toBe(vec.expected.postAttackCommitted);
      });
    }
  });
});
