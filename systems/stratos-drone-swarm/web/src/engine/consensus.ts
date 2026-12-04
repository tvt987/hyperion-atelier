import type { ConsensusEvent, ConsensusRole, ConsensusSummary } from './types';
import { roundTo } from './uwbSlam';

export const UWB_RESIDUAL_BYZANTINE_THRESHOLD_M = 2.4;

export interface ConsensusEngineState {
  term: number;
  formationEpoch: number;
  leaderIdx: number;
  leaderFailovers: number;
  suspectStrikes: number[];
  quarantined: boolean[];
  trustScores: number[];
  uwbResidualsM: number[];
  events: ConsensusEvent[];
  rerouteCommitted: boolean;
}

export function initConsensusState(
  droneCount: number,
  byzantineIndices: ReadonlySet<number>
): ConsensusEngineState {
  const quorumReq = Math.floor(droneCount / 2) + 1;
  return {
    term: 1,
    formationEpoch: 1,
    leaderIdx: 0,
    leaderFailovers: 0,
    suspectStrikes: Array(droneCount).fill(0),
    quarantined: Array(droneCount).fill(false),
    trustScores: Array(droneCount).fill(1.0),
    uwbResidualsM: Array(droneCount).fill(0.06),
    rerouteCommitted: false,
    events: [
      {
        round: 0,
        term: 1,
        event_type: 'LEADER_ELECTED',
        actor_id: 'UAV-01',
        detail: 'Initial Raft-Gossip leader established for formation epoch 1.',
        quorum_votes: droneCount - byzantineIndices.size,
        quorum_required: quorumReq,
      },
    ],
  };
}

export function stepConsensusRound(
  state: ConsensusEngineState,
  roundNum: number,
  droneIds: readonly string[],
  jammedFlags: readonly boolean[],
  byzantineIndices: ReadonlySet<number>,
  batteryPcts: readonly number[],
  jammingActive: boolean,
  stepNoise: readonly number[]
): { roles: ConsensusRole[]; quorumVotes: number; quorumRequired: number } {
  const n = droneIds.length;
  const quorumReq = Math.floor(n / 2) + 1;

  for (let i = 0; i < n; i++) {
    const baseNoise = Math.abs(stepNoise[i]) * 0.14;
    let residual: number;
    if (byzantineIndices.has(i)) {
      residual = 3.45 + baseNoise * 4.5 + (jammingActive ? 0.8 : 0.0);
    } else if (jammedFlags[i]) {
      residual = 0.24 + baseNoise * 1.4;
    } else {
      residual = 0.07 + baseNoise * 0.5;
    }

    state.uwbResidualsM[i] = roundTo(residual, 3);

    if (residual > UWB_RESIDUAL_BYZANTINE_THRESHOLD_M) {
      state.suspectStrikes[i] += 1;
      state.trustScores[i] = Math.max(0.05, roundTo(state.trustScores[i] - 0.38, 3));
      if (state.suspectStrikes[i] >= 2 && !state.quarantined[i]) {
        state.quarantined[i] = true;
        const activeVoters = state.quarantined.filter((q) => !q).length;
        state.events.push({
          round: roundNum,
          term: state.term,
          event_type: 'BYZANTINE_QUARANTINED',
          actor_id: droneIds[i],
          detail: `UWB residual ${residual.toFixed(2)}m exceeded 2.40m threshold for 2 rounds; node isolated from formation gossip.`,
          quorum_votes: activeVoters,
          quorum_required: quorumReq,
        });
      }
    } else {
      const decay = jammedFlags[i] ? 0.02 : 0.0;
      state.trustScores[i] = Math.min(
        1.0,
        Math.max(0.65, roundTo(state.trustScores[i] + 0.03 - decay, 3))
      );
    }
  }

  const leaderCompromised =
    state.quarantined[state.leaderIdx] || (jammingActive && jammedFlags[state.leaderIdx]);

  if (leaderCompromised) {
    const oldLeaderId = droneIds[state.leaderIdx];
    state.term += 1;
    state.leaderFailovers += 1;

    let bestIdx = -1;
    let bestScore = -1.0;
    for (let i = 0; i < n; i++) {
      if (state.quarantined[i]) continue;
      const jamBonus = jammedFlags[i] ? 0.0 : 1.5;
      const score = jamBonus + state.trustScores[i] * 2.0 + batteryPcts[i] / 100.0;
      if (score > bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }

    if (bestIdx >= 0) {
      const eligibleVotes = state.quarantined.filter((q) => !q).length;
      state.events.push({
        round: roundNum,
        term: state.term,
        event_type: 'ELECTION_TRIGGERED',
        actor_id: oldLeaderId,
        detail: `Leader ${oldLeaderId} degraded/quarantined; Raft election initiated.`,
        quorum_votes: eligibleVotes,
        quorum_required: quorumReq,
      });
      state.leaderIdx = bestIdx;
      state.events.push({
        round: roundNum,
        term: state.term,
        event_type: 'LEADER_ELECTED',
        actor_id: droneIds[bestIdx],
        detail: `${droneIds[bestIdx]} won term ${state.term} election with ${eligibleVotes}/${n} quorum votes.`,
        quorum_votes: eligibleVotes,
        quorum_required: quorumReq,
      });
    }
  }

  const activeHealthyVotes = state.quarantined.filter((q) => !q).length;
  if (jammingActive && !state.rerouteCommitted) {
    state.rerouteCommitted = true;
    state.formationEpoch += 1;
    state.events.push({
      round: roundNum,
      term: state.term,
      event_type: 'JAMMING_REROUTE_COMMIT',
      actor_id: droneIds[state.leaderIdx],
      detail: `Committed formation epoch ${state.formationEpoch}: ORCA NFZ dome bypass + UWB SLAM fallback active.`,
      quorum_votes: activeHealthyVotes,
      quorum_required: quorumReq,
    });
  } else if (roundNum > 0 && roundNum % 16 === 0) {
    state.events.push({
      round: roundNum,
      term: state.term,
      event_type: 'QUORUM_VERIFIED',
      actor_id: droneIds[state.leaderIdx],
      detail: `Periodic gossip digest verified across ${activeHealthyVotes}/${n} active UAVs.`,
      quorum_votes: activeHealthyVotes,
      quorum_required: quorumReq,
    });
  }

  const roles: ConsensusRole[] = [];
  for (let i = 0; i < n; i++) {
    if (state.quarantined[i]) {
      roles.push('QUARANTINED');
    } else if (i === state.leaderIdx) {
      roles.push('LEADER');
    } else {
      roles.push('FOLLOWER');
    }
  }

  return { roles, quorumVotes: activeHealthyVotes, quorumRequired: quorumReq };
}

export function buildConsensusSummary(
  state: ConsensusEngineState,
  droneIds: readonly string[],
  jammedFlags: readonly boolean[]
): ConsensusSummary {
  const n = droneIds.length;
  let quarantinedCount = 0;
  let jammedCount = 0;
  for (let i = 0; i < n; i++) {
    if (state.quarantined[i]) {
      quarantinedCount += 1;
    } else if (jammedFlags[i]) {
      jammedCount += 1;
    }
  }
  const healthyCount = n - quarantinedCount;
  const quorumReq = Math.floor(n / 2) + 1;
  const maxByz = Math.floor((n - 1) / 3);
  const quorumSafe = quarantinedCount <= maxByz && healthyCount >= quorumReq;

  const hops = Math.max(2.0, Math.ceil(Math.log2(Math.max(2, healthyCount))));
  const gossipMs = roundTo(hops * 14.5 + (jammedCount > 0 ? 11.0 : 0.0), 1);

  return {
    protocol: 'Raft-Gossip Hybrid (UWB Residual BFT Guard)',
    term: state.term,
    leader_id: droneIds[state.leaderIdx],
    formation_epoch: state.formationEpoch,
    total_nodes: n,
    healthy_nodes: healthyCount,
    jammed_nodes: jammedCount,
    quarantined_nodes: quarantinedCount,
    max_byzantine_tolerable: maxByz,
    quorum_required: quorumReq,
    quorum_achieved: healthyCount,
    quorum_safe: quorumSafe,
    gossip_convergence_ms: gossipMs,
    events: state.events.slice(-24),
  };
}
