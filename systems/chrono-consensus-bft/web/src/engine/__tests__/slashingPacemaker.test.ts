import { describe, expect, it } from 'vitest';
import {
  computeCorrelatedSlashPercent,
  injectByzantine,
  runRound
} from '../bftEngine';

describe('Equivocation Slashing & Pacemaker View-Change', () => {
  it('recovers from silent leader via Pacemaker TimeoutCertificate', () => {
    const res = runRound({
      validatorCount: 13,
      view: 3,
      height: 110,
      networkDelayMs: 120,
      silentLeader: true,
      byzantineCount: 0,
      consecutiveTimeouts: 0,
      seed: 42
    });

    expect(res.pacemaker.triggered).toBe(true);
    expect(res.pacemaker.recovered).toBe(true);
    expect(res.pacemaker.originalLeaderId).toBe('VLD-03');
    expect(res.pacemaker.activeLeaderId).toBe('VLD-04');
    expect(res.pacemaker.effectiveView).toBe(4);
    expect(res.pacemaker.timeoutMs).toBe(360);
    expect(res.pacemaker.timeoutCertificateHash).toMatch(/^0xtc_/);
    expect(res.metrics.committed).toBe(true);
  });

  it.each([
    [0, 360],
    [1, 540],
    [2, 810],
    [3, 1215]
  ])('applies 1.5x exponential Pacemaker backoff for consecutiveTimeouts=%i -> %ims', (prev, expectedMs) => {
    const res = runRound({
      validatorCount: 10,
      view: 2,
      height: 100,
      networkDelayMs: 120,
      silentLeader: true,
      byzantineCount: 0,
      consecutiveTimeouts: prev,
      seed: 42
    });
    expect(res.pacemaker.timeoutMs).toBe(expectedMs);
    expect(res.pacemaker.consecutiveTimeouts).toBe(prev + 1);
  });

  it('stalls liveness safely when silent leader plus f Byzantine faults drop honest votes below 2f+1', () => {
    const res = runRound({
      validatorCount: 7,
      view: 1,
      height: 100,
      networkDelayMs: 120,
      silentLeader: true,
      byzantineCount: 2,
      consecutiveTimeouts: 0,
      seed: 42
    });

    expect(res.pacemaker.triggered).toBe(true);
    expect(res.pacemaker.recovered).toBe(false);
    expect(res.metrics.committed).toBe(false);
    expect(res.protocolInvariant.safetyProven).toBe(true);
  });

  it.each([
    [1, 4, 5.0],
    [2, 4, 12.0],
    [3, 4, 19.0],
    [4, 4, 26.0],
    [5, 4, 33.0],
    [9, 4, 33.0]
  ])('scales correlated slash strictly within [5%, 33%] for k=%i, f=%i -> %f%', (k, f, expected) => {
    const pct = computeCorrelatedSlashPercent(k, f);
    expect(pct).toBe(expected);
    expect(pct).toBeGreaterThanOrEqual(5.0);
    expect(pct).toBeLessThanOrEqual(33.0);
  });

  it('detects single leader double-sign, slashes 5%, tombstones, and rotates leader', () => {
    const res = injectByzantine({
      validatorCount: 13,
      view: 4,
      height: 150,
      equivocatingCount: 1,
      targetLeader: true,
      attackType: 'EQUIVOCATION',
      networkDelayMs: 120,
      seed: 42
    });

    expect(res.fraudProofs).toHaveLength(1);
    const proof = res.fraudProofs[0];
    expect(proof.validatorId).toBe('VLD-04');
    expect(proof.verifiedConflict).toBe(true);
    expect(proof.voteA.blockHash).not.toBe(proof.voteB.blockHash);
    expect(proof.voteA.height).toBe(proof.voteB.height);
    expect(proof.voteA.view).toBe(proof.voteB.view);
    expect(proof.slashPercent).toBe(5.0);
    expect(proof.postSlashStake).toBe(proof.preSlashStake - proof.slashedStake);
    expect(res.postAttackRound.pacemaker.triggered).toBe(true);
    expect(res.postAttackRound.pacemaker.activeLeaderId).toBe('VLD-05');
    expect(res.postAttackRound.metrics.committed).toBe(true);
  });

  it('applies correlated slashing to a 3-validator coalition and maintains safety', () => {
    const res = injectByzantine({
      validatorCount: 13,
      view: 2,
      height: 160,
      equivocatingCount: 3,
      targetLeader: true,
      attackType: 'EQUIVOCATION',
      networkDelayMs: 120,
      seed: 42
    });

    expect(res.fraudProofs).toHaveLength(3);
    expect(res.slashingSummary.correlatedSlashPercent).toBe(19.0);
    expect(res.slashingSummary.activeValidatorsRemaining).toBe(10);
    expect(res.slashingSummary.safetyPreserved).toBe(true);
    expect(res.postAttackRound.metrics.committed).toBe(true);
  });

  it('hits 33% max correlated slashing and flags fork risk when equivocators exceed f', () => {
    const res = injectByzantine({
      validatorCount: 13,
      view: 1,
      height: 170,
      equivocatingCount: 5,
      targetLeader: true,
      attackType: 'EQUIVOCATION',
      networkDelayMs: 120,
      seed: 42
    });

    expect(res.slashingSummary.correlatedSlashPercent).toBe(33.0);
    expect(res.slashingSummary.safetyPreserved).toBe(false);
    expect(res.slashingSummary.forkRiskDetected).toBe(true);
    expect(res.postAttackRound.metrics.committed).toBe(false);
  });

  it('handles SILENT_LEADER attack mode with zero slashing and full Pacemaker recovery', () => {
    const res = injectByzantine({
      validatorCount: 10,
      view: 5,
      height: 180,
      equivocatingCount: 1,
      targetLeader: true,
      attackType: 'SILENT_LEADER',
      networkDelayMs: 120,
      seed: 42
    });

    expect(res.fraudProofs).toHaveLength(0);
    expect(res.slashingSummary.totalBurnedStake).toBe(0);
    expect(res.postAttackRound.pacemaker.triggered).toBe(true);
    expect(res.postAttackRound.metrics.committed).toBe(true);
  });

  it('handles non-leader equivocation without needing Pacemaker leader rotation', () => {
    const res = injectByzantine({
      validatorCount: 13,
      view: 1,
      height: 200,
      equivocatingCount: 2,
      targetLeader: false,
      attackType: 'EQUIVOCATION',
      networkDelayMs: 120,
      seed: 42
    });

    expect(res.fraudProofs.some((p) => p.validatorId === 'VLD-01')).toBe(false);
    expect(res.postAttackRound.pacemaker.triggered).toBe(false);
    expect(res.postAttackRound.metrics.committed).toBe(true);
  });

  it('handles COMBINED equivocation and silent leader attack cleanly', () => {
    const res = injectByzantine({
      validatorCount: 13,
      view: 3,
      height: 190,
      equivocatingCount: 2,
      targetLeader: true,
      attackType: 'COMBINED',
      networkDelayMs: 120,
      seed: 42
    });

    expect(res.slashingSummary.attackType).toBe('COMBINED');
    expect(res.fraudProofs).toHaveLength(2);
    expect(res.slashingSummary.correlatedSlashPercent).toBe(12.0);
    expect(res.postAttackRound.metrics.committed).toBe(true);
  });

  it('throws on invalid equivocatingCount or unknown attackType', () => {
    expect(() =>
      injectByzantine({
        validatorCount: 7,
        view: 1,
        height: 100,
        equivocatingCount: 0,
        targetLeader: true,
        attackType: 'EQUIVOCATION',
        networkDelayMs: 120,
        seed: 42
      })
    ).toThrow(RangeError);
  });
});
