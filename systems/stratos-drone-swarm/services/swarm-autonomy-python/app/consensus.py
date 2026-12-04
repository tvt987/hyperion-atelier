from __future__ import annotations

import math
from dataclasses import dataclass, field
from typing import Sequence

from .models import ConsensusEvent, ConsensusRole, ConsensusSummary


UWB_RESIDUAL_BYZANTINE_THRESHOLD_M = 2.4


@dataclass
class ConsensusEngineState:
    term: int = 1
    formation_epoch: int = 1
    leader_idx: int = 0
    leader_failovers: int = 0
    suspect_strikes: list[int] = field(default_factory=list)
    quarantined: list[bool] = field(default_factory=list)
    trust_scores: list[float] = field(default_factory=list)
    uwb_residuals_m: list[float] = field(default_factory=list)
    events: list[ConsensusEvent] = field(default_factory=list)
    reroute_committed: bool = False


def init_consensus_state(drone_count: int, byzantine_indices: set[int]) -> ConsensusEngineState:
    state = ConsensusEngineState(
        term=1,
        formation_epoch=1,
        leader_idx=0,
        suspect_strikes=[0] * drone_count,
        quarantined=[False] * drone_count,
        trust_scores=[1.0] * drone_count,
        uwb_residuals_m=[0.06] * drone_count,
        events=[],
        reroute_committed=False,
    )
    quorum_req = (drone_count // 2) + 1
    state.events.append(
        ConsensusEvent(
            round=0,
            term=1,
            event_type="LEADER_ELECTED",
            actor_id="UAV-01",
            detail="Initial Raft-Gossip leader established for formation epoch 1.",
            quorum_votes=drone_count - len(byzantine_indices),
            quorum_required=quorum_req,
        )
    )
    return state


def step_consensus_round(
    state: ConsensusEngineState,
    round_num: int,
    drone_ids: Sequence[str],
    jammed_flags: Sequence[bool],
    byzantine_indices: set[int],
    battery_pcts: Sequence[float],
    jamming_active: bool,
    step_noise: Sequence[float],
) -> tuple[list[ConsensusRole], int, int]:
    """Execute one decentralized Raft/Gossip heartbeat, UWB residual check & isolation round."""
    n = len(drone_ids)
    quorum_req = (n // 2) + 1

    # 1. Cross-check advertised positions against UWB DS-TWR neighbor ranging residuals
    for i in range(n):
        base_noise = abs(step_noise[i]) * 0.14
        if i in byzantine_indices:
            # Spoofed/equivocating node advertises conflicting formation coordinates
            residual = 3.45 + base_noise * 4.5 + (0.8 if jamming_active else 0.0)
        elif jammed_flags[i]:
            # Jammed node retains tight UWB residual (only mild multipath increase)
            residual = 0.24 + base_noise * 1.4
        else:
            residual = 0.07 + base_noise * 0.5

        state.uwb_residuals_m[i] = round(residual, 3)

        if residual > UWB_RESIDUAL_BYZANTINE_THRESHOLD_M:
            state.suspect_strikes[i] += 1
            state.trust_scores[i] = max(0.05, round(state.trust_scores[i] - 0.38, 3))
            if state.suspect_strikes[i] >= 2 and not state.quarantined[i]:
                state.quarantined[i] = True
                active_voters = sum(1 for q in state.quarantined if not q)
                state.events.append(
                    ConsensusEvent(
                        round=round_num,
                        term=state.term,
                        event_type="BYZANTINE_QUARANTINED",
                        actor_id=drone_ids[i],
                        detail=(
                            f"UWB residual {residual:.2f}m exceeded 2.40m threshold for 2 rounds; "
                            "node isolated from formation gossip."
                        ),
                        quorum_votes=active_voters,
                        quorum_required=quorum_req,
                    )
                )
        else:
            # Healthy or UWB-fallback node slowly recovers trust
            decay = 0.02 if jammed_flags[i] else 0.0
            state.trust_scores[i] = min(1.0, max(0.65, round(state.trust_scores[i] + 0.03 - decay, 3)))

    # 2. Check leader liveness (failover if leader is quarantined or severely jammed)
    leader_compromised = state.quarantined[state.leader_idx] or (
        jamming_active and jammed_flags[state.leader_idx]
    )
    if leader_compromised:
        old_leader_id = drone_ids[state.leader_idx]
        state.term += 1
        state.leader_failovers += 1

        # Select candidate with highest composite score: non-quarantined, non-jammed, trust + battery
        best_idx = -1
        best_score = -1.0
        for i in range(n):
            if state.quarantined[i]:
                continue
            jam_bonus = 0.0 if jammed_flags[i] else 1.5
            score = jam_bonus + state.trust_scores[i] * 2.0 + (battery_pcts[i] / 100.0)
            if score > best_score:
                best_score = score
                best_idx = i

        if best_idx >= 0:
            eligible_votes = sum(1 for i in range(n) if not state.quarantined[i])
            state.events.append(
                ConsensusEvent(
                    round=round_num,
                    term=state.term,
                    event_type="ELECTION_TRIGGERED",
                    actor_id=old_leader_id,
                    detail=f"Leader {old_leader_id} degraded/quarantined; Raft election initiated.",
                    quorum_votes=eligible_votes,
                    quorum_required=quorum_req,
                )
            )
            state.leader_idx = best_idx
            state.events.append(
                ConsensusEvent(
                    round=round_num,
                    term=state.term,
                    event_type="LEADER_ELECTED",
                    actor_id=drone_ids[best_idx],
                    detail=(
                        f"{drone_ids[best_idx]} won term {state.term} election "
                        f"with {eligible_votes}/{n} quorum votes."
                    ),
                    quorum_votes=eligible_votes,
                    quorum_required=quorum_req,
                )
            )

    # 3. Commit jamming reroute formation epoch once jamming activates
    active_healthy_votes = sum(1 for i in range(n) if not state.quarantined[i])
    if jamming_active and not state.reroute_committed:
        state.reroute_committed = True
        state.formation_epoch += 1
        state.events.append(
            ConsensusEvent(
                round=round_num,
                term=state.term,
                event_type="JAMMING_REROUTE_COMMIT",
                actor_id=drone_ids[state.leader_idx],
                detail=(
                    f"Committed formation epoch {state.formation_epoch}: "
                    "ORCA NFZ dome bypass + UWB SLAM fallback active."
                ),
                quorum_votes=active_healthy_votes,
                quorum_required=quorum_req,
            )
        )
    elif round_num > 0 and round_num % 16 == 0:
        state.events.append(
            ConsensusEvent(
                round=round_num,
                term=state.term,
                event_type="QUORUM_VERIFIED",
                actor_id=drone_ids[state.leader_idx],
                detail=f"Periodic gossip digest verified across {active_healthy_votes}/{n} active UAVs.",
                quorum_votes=active_healthy_votes,
                quorum_required=quorum_req,
            )
        )

    roles: list[ConsensusRole] = []
    for i in range(n):
        if state.quarantined[i]:
            roles.append(ConsensusRole.QUARANTINED)
        elif i == state.leader_idx:
            roles.append(ConsensusRole.LEADER)
        else:
            roles.append(ConsensusRole.FOLLOWER)

    return roles, active_healthy_votes, quorum_req


def build_consensus_summary(
    state: ConsensusEngineState,
    drone_ids: Sequence[str],
    jammed_flags: Sequence[bool],
) -> ConsensusSummary:
    n = len(drone_ids)
    quarantined_count = sum(1 for q in state.quarantined if q)
    jammed_count = sum(1 for i in range(n) if jammed_flags[i] and not state.quarantined[i])
    healthy_count = n - quarantined_count
    quorum_req = (n // 2) + 1
    max_byz = (n - 1) // 3
    quorum_safe = (quarantined_count <= max_byz) and (healthy_count >= quorum_req)

    # Gossip O(log2 N) epidemic propagation latency in ms (~14ms per UWB hop)
    hops = max(2.0, math.ceil(math.log2(max(2, healthy_count))))
    gossip_ms = round(hops * 14.5 + (11.0 if jammed_count > 0 else 0.0), 1)

    return ConsensusSummary(
        protocol="Raft-Gossip Hybrid (UWB Residual BFT Guard)",
        term=state.term,
        leader_id=drone_ids[state.leader_idx],
        formation_epoch=state.formation_epoch,
        total_nodes=n,
        healthy_nodes=healthy_count,
        jammed_nodes=jammed_count,
        quarantined_nodes=quarantined_count,
        max_byzantine_tolerable=max_byz,
        quorum_required=quorum_req,
        quorum_achieved=healthy_count,
        quorum_safe=quorum_safe,
        gossip_convergence_ms=gossip_ms,
        events=state.events[-24:],
    )
