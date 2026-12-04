import { describe, expect, it } from 'vitest';
import {
  buildConsensusSummary,
  initConsensusState,
  stepConsensusRound,
} from '../consensus';

describe('decentralized Raft-Gossip anti-jamming consensus', () => {
  it('initializes with UAV-01 as term 1 leader', () => {
    const st = initConsensusState(16, new Set([3, 7]));
    expect(st.term).toBe(1);
    expect(st.leaderIdx).toBe(0);
    expect(st.events[0].event_type).toBe('LEADER_ELECTED');
    expect(st.events[0].actor_id).toBe('UAV-01');
  });

  it('quarantines Byzantine spoofers after 2 consecutive high-residual rounds', () => {
    const n = 16;
    const ids = Array.from({ length: n }, (_, i) => `UAV-${String(i + 1).padStart(2, '0')}`);
    const byz = new Set([4, 9]);
    const st = initConsensusState(n, byz);
    const bats = Array(n).fill(95.0);
    const noise = Array(n).fill(0.2);

    const r1 = stepConsensusRound(st, 1, ids, Array(n).fill(false), byz, bats, false, noise);
    expect(r1.roles[4]).not.toBe('QUARANTINED');

    const r2 = stepConsensusRound(st, 2, ids, Array(n).fill(false), byz, bats, false, noise);
    expect(r2.roles[4]).toBe('QUARANTINED');
    expect(r2.roles[9]).toBe('QUARANTINED');
    expect(r2.quorumVotes).toBe(14);
    expect(r2.quorumRequired).toBe(9);
  });

  it('never falsely quarantines honest UAVs experiencing RF GPS jamming', () => {
    const n = 16;
    const ids = Array.from({ length: n }, (_, i) => `UAV-${String(i + 1).padStart(2, '0')}`);
    const st = initConsensusState(n, new Set());
    const jammed = Array.from({ length: n }, (_, i) => i === 2 || i === 3 || i === 5);

    let lastRoles: string[] = [];
    for (let rnd = 1; rnd <= 7; rnd++) {
      lastRoles = stepConsensusRound(
        st,
        rnd,
        ids,
        jammed,
        new Set(),
        Array(n).fill(92.0),
        true,
        Array(n).fill(0.3)
      ).roles;
    }
    expect(lastRoles.every((r) => r !== 'QUARANTINED')).toBe(true);
    const summary = buildConsensusSummary(st, ids, jammed);
    expect(summary.quarantined_nodes).toBe(0);
    expect(summary.jammed_nodes).toBe(3);
    expect(summary.quorum_safe).toBe(true);
  });

  it('executes deterministic leader failover when leader enters jamming dome', () => {
    const n = 16;
    const ids = Array.from({ length: n }, (_, i) => `UAV-${String(i + 1).padStart(2, '0')}`);
    const st = initConsensusState(n, new Set());
    const jammed = Array.from({ length: n }, (_, i) => i === 0);
    const bats = Array.from({ length: n }, (_, i) => 90 + i * 0.2);

    const r1 = stepConsensusRound(st, 1, ids, jammed, new Set(), bats, true, Array(n).fill(0.1));
    expect(st.term).toBe(2);
    expect(st.leaderIdx).not.toBe(0);
    expect(r1.roles[st.leaderIdx]).toBe('LEADER');
    expect(st.events.some((e) => e.event_type === 'ELECTION_TRIGGERED')).toBe(true);
  });

  it('elects new leader when initial leader acts Byzantine', () => {
    const n = 16;
    const ids = Array.from({ length: n }, (_, i) => `UAV-${String(i + 1).padStart(2, '0')}`);
    const byz = new Set([0]);
    const st = initConsensusState(n, byz);
    stepConsensusRound(st, 1, ids, Array(n).fill(false), byz, Array(n).fill(95), false, Array(n).fill(0.1));
    const r2 = stepConsensusRound(st, 2, ids, Array(n).fill(false), byz, Array(n).fill(95), false, Array(n).fill(0.1));
    expect(r2.roles[0]).toBe('QUARANTINED');
    expect(st.term).toBe(2);
    expect(st.leaderIdx).not.toBe(0);
  });

  it('commits jamming reroute formation epoch exactly once', () => {
    const n = 16;
    const ids = Array.from({ length: n }, (_, i) => `UAV-${String(i + 1).padStart(2, '0')}`);
    const st = initConsensusState(n, new Set());
    for (let rnd = 1; rnd <= 5; rnd++) {
      stepConsensusRound(st, rnd, ids, Array(n).fill(false), new Set(), Array(n).fill(94), true, Array(n).fill(0.1));
    }
    expect(st.events.filter((e) => e.event_type === 'JAMMING_REROUTE_COMMIT')).toHaveLength(1);
    expect(st.formationEpoch).toBe(2);
  });

  it('marks quorum unsafe when Byzantine nodes breach f <= floor((N-1)/3)', () => {
    const n = 16;
    const ids = Array.from({ length: n }, (_, i) => `UAV-${String(i + 1).padStart(2, '0')}`);
    const byz = new Set([1, 2, 3, 4, 5, 6]); // 6 > 5
    const st = initConsensusState(n, byz);
    for (let rnd = 1; rnd <= 3; rnd++) {
      stepConsensusRound(st, rnd, ids, Array(n).fill(false), byz, Array(n).fill(95), false, Array(n).fill(0.1));
    }
    const summary = buildConsensusSummary(st, ids, Array(n).fill(false));
    expect(summary.quarantined_nodes).toBe(6);
    expect(summary.max_byzantine_tolerable).toBe(5);
    expect(summary.quorum_safe).toBe(false);
  });

  it('scales gossip convergence latency logarithmically with fleet size', () => {
    const ids16 = Array.from({ length: 16 }, (_, i) => `UAV-${i + 1}`);
    const ids64 = Array.from({ length: 64 }, (_, i) => `UAV-${i + 1}`);
    const s16 = buildConsensusSummary(initConsensusState(16, new Set()), ids16, Array(16).fill(false));
    const s64 = buildConsensusSummary(initConsensusState(64, new Set()), ids64, Array(64).fill(false));
    expect(s64.gossip_convergence_ms).toBeGreaterThan(s16.gossip_convergence_ms);
    expect(s64.gossip_convergence_ms).toBeLessThan(s16.gossip_convergence_ms * 1.8);
  });

  it('logs periodic QUORUM_VERIFIED digest on round 16', () => {
    const n = 16;
    const ids = Array.from({ length: n }, (_, i) => `UAV-${String(i + 1).padStart(2, '0')}`);
    const st = initConsensusState(n, new Set());
    for (let rnd = 1; rnd <= 16; rnd++) {
      stepConsensusRound(st, rnd, ids, Array(n).fill(false), new Set(), Array(n).fill(94), false, Array(n).fill(0.05));
    }
    expect(st.events.some((e) => e.event_type === 'QUORUM_VERIFIED' && e.round === 16)).toBe(true);
  });
});
