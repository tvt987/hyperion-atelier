import { describe, expect, it } from 'vitest';
import {
  computeHotStuffMessages,
  computeMaxFaults,
  computePbftMessages,
  computeQuorumThreshold,
  computeStakeQuorumThreshold,
  createGenesisValidators,
  runRound
} from '../bftEngine';
import {
  aggregateBlsSignature,
  buildSignerBitmask,
  deriveBlsPublicKey,
  sha256Hex,
  signPartialBls
} from '../crypto';

describe('Crypto & HotStuff 3-Chain BFT Engine', () => {
  it('computes exact RFC 6234 SHA-256 digests matching .NET SHA256.HashData', () => {
    expect(sha256Hex('')).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
    expect(sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });

  it.each([
    [4, 1, 3],
    [7, 2, 5],
    [10, 3, 7],
    [13, 4, 9],
    [16, 5, 11],
    [19, 6, 13],
    [22, 7, 15]
  ])('satisfies 3f+1 quorum math for n=%i -> f=%i, QC=%i', (n, expectedF, expectedQ) => {
    expect(computeMaxFaults(n)).toBe(expectedF);
    expect(computeQuorumThreshold(n)).toBe(expectedQ);
    expect(n).toBeGreaterThanOrEqual(3 * expectedF + 1);
  });

  it.each([4, 7, 10, 13, 16, 19, 22])(
    'guarantees worst-case 2f+1 subset exceeds 2/3 epoch stake for n=%i',
    (n) => {
      const validators = createGenesisValidators(n, 42);
      const q = computeQuorumThreshold(n);
      const totalStake = validators.reduce((s, v) => s + v.initialStake, 0);
      const stakeThreshold = computeStakeQuorumThreshold(totalStake);
      const smallestQuorum = [...validators]
        .sort((a, b) => a.initialStake - b.initialStake)
        .slice(0, q)
        .reduce((s, v) => s + v.initialStake, 0);

      expect(smallestQuorum).toBeGreaterThanOrEqual(stakeThreshold);
    }
  );

  it('commits all four HotStuff phases in a nominal 13-validator round', () => {
    const res = runRound({
      validatorCount: 13,
      view: 1,
      height: 100,
      networkDelayMs: 120,
      silentLeader: false,
      byzantineCount: 0,
      consecutiveTimeouts: 0,
      seed: 42
    });

    expect(res.metrics.committed).toBe(true);
    expect(res.metrics.safeNodeVerified).toBe(true);
    expect(res.phases).toHaveLength(4);
    expect(res.phases.every((p) => p.quorumMet)).toBe(true);
    expect(res.phases[0].signerBitmask).toBe('1111111111111');
    expect(res.metrics.lockedQcHash).toBe(res.phases[1].blsAggregateSignature);
    expect(res.metrics.highQcHash).toBe(res.phases[3].blsAggregateSignature);
  });

  it('produces identical deterministic outputs across repeated calls', () => {
    const req = {
      validatorCount: 13,
      view: 5,
      height: 210,
      networkDelayMs: 140,
      silentLeader: false,
      byzantineCount: 1,
      consecutiveTimeouts: 0,
      seed: 77
    };
    const a = runRound(req);
    const b = runRound(req);

    expect(a.metrics.committedBlockHash).toBe(b.metrics.committedBlockHash);
    expect(a.metrics.lockedQcHash).toBe(b.metrics.lockedQcHash);
    expect(a.validators[0].blsPublicKey).toBe(b.validators[0].blsPublicKey);
  });

  it('commits safely with exactly f Byzantine faults (n=13, f=4)', () => {
    const res = runRound({
      validatorCount: 13,
      view: 2,
      height: 105,
      networkDelayMs: 120,
      silentLeader: false,
      byzantineCount: 4,
      consecutiveTimeouts: 0,
      seed: 42
    });

    expect(res.protocolInvariant.safetyProven).toBe(true);
    expect(res.protocolInvariant.livenessPossible).toBe(true);
    expect(res.metrics.committed).toBe(true);
    expect(res.phases[0].signerCount).toBe(9);
  });

  it('halts and flags safety breach when Byzantine faults exceed f (n=13, b=5)', () => {
    const res = runRound({
      validatorCount: 13,
      view: 2,
      height: 105,
      networkDelayMs: 120,
      silentLeader: false,
      byzantineCount: 5,
      consecutiveTimeouts: 0,
      seed: 42
    });

    expect(res.protocolInvariant.safetyProven).toBe(false);
    expect(res.protocolInvariant.livenessPossible).toBe(false);
    expect(res.metrics.committed).toBe(false);
    expect(res.metrics.committedBlockHash).toBe('');
  });

  it('computes O(n) HotStuff messages strictly lower than O(n^2) PBFT messages', () => {
    expect(computeHotStuffMessages(16)).toBe(64);
    expect(computePbftMessages(16)).toBe(528);

    const res = runRound({
      validatorCount: 16,
      view: 1,
      height: 100,
      networkDelayMs: 120,
      silentLeader: false,
      byzantineCount: 0,
      consecutiveTimeouts: 0,
      seed: 42
    });
    expect(res.metrics.messageSpeedupRatio).toBeGreaterThan(8);
  });

  it('rotates proposer deterministically by view modulo validatorCount', () => {
    const base = {
      validatorCount: 7,
      height: 100,
      networkDelayMs: 100,
      silentLeader: false,
      byzantineCount: 0,
      consecutiveTimeouts: 0,
      seed: 42
    };
    expect(runRound({ ...base, view: 1 }).pacemaker.activeLeaderId).toBe('VLD-01');
    expect(runRound({ ...base, view: 2 }).pacemaker.activeLeaderId).toBe('VLD-02');
    expect(runRound({ ...base, view: 8 }).pacemaker.activeLeaderId).toBe('VLD-01');
  });

  it('maintains 4-node 3-chain lineage linked by parentHash', () => {
    const res = runRound({
      validatorCount: 10,
      view: 6,
      height: 120,
      networkDelayMs: 120,
      silentLeader: false,
      byzantineCount: 0,
      consecutiveTimeouts: 0,
      seed: 42
    });

    expect(res.threeChain).toHaveLength(4);
    expect(res.threeChain[3].parentHash).toBe(res.threeChain[2].blockHash);
    expect(res.threeChain[2].parentHash).toBe(res.threeChain[1].blockHash);
    expect(res.threeChain[1].parentHash).toBe(res.threeChain[0].blockHash);
  });

  it('aggregates BLS partial signatures independently of input order', () => {
    const s1 = signPartialBls('VLD-01', 'PREPARE', 100, 1, '0xabc');
    const s2 = signPartialBls('VLD-02', 'PREPARE', 100, 1, '0xabc');
    expect(aggregateBlsSignature([s1, s2], 'PREPARE', 1, '0xabc')).toBe(
      aggregateBlsSignature([s2, s1], 'PREPARE', 1, '0xabc')
    );
  });

  it('formats BLS public keys and signer bitmasks correctly', () => {
    expect(deriveBlsPublicKey(0, 42)).toMatch(/^0xbls1_[0-9a-f]{40}$/);
    expect(buildSignerBitmask(7, new Set([0, 2, 4, 6]))).toBe('1010101');
  });

  it('rejects out-of-range validator count, view, delay, or Byzantine count', () => {
    const base = {
      validatorCount: 13,
      view: 1,
      height: 100,
      networkDelayMs: 120,
      silentLeader: false,
      byzantineCount: 0,
      consecutiveTimeouts: 0,
      seed: 42
    };
    expect(() => runRound({ ...base, validatorCount: 3 })).toThrow(RangeError);
    expect(() => runRound({ ...base, validatorCount: 23 })).toThrow(RangeError);
    expect(() => runRound({ ...base, view: 0 })).toThrow(RangeError);
    expect(() => runRound({ ...base, networkDelayMs: 5 })).toThrow(RangeError);
    expect(() => runRound({ ...base, byzantineCount: 14 })).toThrow(RangeError);
  });
});
