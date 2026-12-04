import { describe, expect, it } from 'vitest';
import { exportEvidenceBundle } from '../evidenceExport';

describe('CometBFT Genesis & Slashing Evidence Exporter', () => {
  it('exports CometBFT v0.38 genesis JSON and DuplicateVoteEvidence bundle', () => {
    const bundle = exportEvidenceBundle({
      validatorCount: 13,
      chainId: 'chrono-bft-audit-1',
      view: 6,
      height: 500,
      equivocatingCount: 2,
      targetLeader: true,
      seed: 42
    });

    expect(bundle.formatVersion).toBe('cometbft-v0.38-hotstuff-v3.0');
    expect(bundle.bundleChecksumSha256).toMatch(/^[0-9a-f]{64}$/);
    expect(bundle.cometBftGenesis.chain_id).toBe('chrono-bft-audit-1');
    expect(bundle.cometBftGenesis.initial_height).toBe('500');
    expect(bundle.cometBftGenesis.validators).toHaveLength(13);
    expect(bundle.slashingEvidenceBundle).toHaveLength(2);
    for (const ev of bundle.slashingEvidenceBundle) {
      expect(ev.type).toBe('tendermint/DuplicateVoteEvidence');
      expect(ev.slash_bps).toBe(1200);
      expect(ev.vote_a.blockHash).not.toBe(ev.vote_b.blockHash);
      expect(ev.burned_stake).toBeGreaterThan(0);
    }
  });

  it('exports clean genesis with empty evidence array when equivocatingCount=0', () => {
    const bundle = exportEvidenceBundle({
      validatorCount: 7,
      chainId: 'chrono-clean-1',
      view: 1,
      height: 100,
      equivocatingCount: 0,
      targetLeader: false,
      seed: 42
    });

    expect(bundle.cometBftGenesis.validators).toHaveLength(7);
    expect(bundle.slashingEvidenceBundle).toHaveLength(0);
    expect(bundle.quorumInvariant.safetyProven).toBe(true);
  });

  it('defaults empty chainId to chrono-bft-mainnet-1', () => {
    const bundle = exportEvidenceBundle({
      validatorCount: 7,
      chainId: '   ',
      view: 1,
      height: 100,
      equivocatingCount: 0,
      targetLeader: false,
      seed: 42
    });

    expect(bundle.cometBftGenesis.chain_id).toBe('chrono-bft-mainnet-1');
  });

  it('computes deterministic SHA-256 bundle checksums', () => {
    const req = {
      validatorCount: 10,
      chainId: 'chrono-det-1',
      view: 3,
      height: 250,
      equivocatingCount: 1,
      targetLeader: true,
      seed: 7
    };
    const first = exportEvidenceBundle(req);
    const second = exportEvidenceBundle(req);
    expect(first.bundleChecksumSha256).toBe(second.bundleChecksumSha256);
  });

  it('formats CometBFT validator addresses as 40-char uppercase hex with BLS pubkeys', () => {
    const bundle = exportEvidenceBundle({
      validatorCount: 10,
      view: 1,
      height: 100,
      equivocatingCount: 0,
      targetLeader: false,
      seed: 42
    });

    for (const v of bundle.cometBftGenesis.validators) {
      expect(v.address).toMatch(/^[0-9A-F]{40}$/);
      expect(v.pub_key.type).toBe('tendermint/PubKeyBls12_381');
      expect(v.pub_key.value).toMatch(/^0xbls1_/);
      expect(Number(v.power)).toBeGreaterThanOrEqual(10_000);
    }
  });

  it('throws on invalid validator count', () => {
    expect(() =>
      exportEvidenceBundle({
        validatorCount: 2,
        view: 1,
        height: 100,
        equivocatingCount: 0,
        targetLeader: false,
        seed: 42
      })
    ).toThrow(RangeError);
  });
});
