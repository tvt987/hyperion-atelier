from __future__ import annotations

from app.consensus import (
    build_consensus_summary,
    init_consensus_state,
    step_consensus_round,
)
from app.models import ConsensusRole


def test_initial_consensus_state_elects_uav01_term_1() -> None:
    st = init_consensus_state(16, {3, 7})
    assert st.term == 1
    assert st.leader_idx == 0
    assert len(st.events) == 1
    assert st.events[0].event_type == "LEADER_ELECTED"
    assert st.events[0].actor_id == "UAV-01"


def test_byzantine_node_quarantined_after_two_strikes() -> None:
    n = 16
    ids = [f"UAV-{i + 1:02d}" for i in range(n)]
    byz = {4, 9}
    st = init_consensus_state(n, byz)
    bats = [95.0] * n
    noise = [0.2] * n

    # Round 1: 1st strike -> not quarantined yet
    roles1, _, _ = step_consensus_round(st, 1, ids, [False] * n, byz, bats, False, noise)
    assert roles1[4] != ConsensusRole.QUARANTINED

    # Round 2: 2nd strike -> quarantined!
    roles2, votes, req = step_consensus_round(st, 2, ids, [False] * n, byz, bats, False, noise)
    assert roles2[4] == ConsensusRole.QUARANTINED
    assert roles2[9] == ConsensusRole.QUARANTINED
    assert votes == 14
    assert req == 9
    assert st.trust_scores[4] < 0.35


def test_jammed_honest_nodes_are_not_falsely_quarantined() -> None:
    n = 16
    ids = [f"UAV-{i + 1:02d}" for i in range(n)]
    st = init_consensus_state(n, set())
    jammed = [i in (2, 3, 5) for i in range(n)]
    for rnd in range(1, 8):
        roles, _, _ = step_consensus_round(st, rnd, ids, jammed, set(), [92.0] * n, True, [0.3] * n)
    assert all(r != ConsensusRole.QUARANTINED for r in roles)
    summary = build_consensus_summary(st, ids, jammed)
    assert summary.quarantined_nodes == 0
    assert summary.jammed_nodes == 3
    assert summary.quorum_safe is True


def test_leader_failover_when_leader_is_jammed() -> None:
    n = 16
    ids = [f"UAV-{i + 1:02d}" for i in range(n)]
    st = init_consensus_state(n, set())
    jammed = [i == 0 for i in range(n)]
    bats = [90.0 + (i * 0.2) for i in range(n)]
    roles, _, _ = step_consensus_round(st, 1, ids, jammed, set(), bats, True, [0.1] * n)
    assert st.term == 2
    assert st.leader_idx != 0
    assert roles[st.leader_idx] == ConsensusRole.LEADER
    event_types = [e.event_type for e in st.events]
    assert "ELECTION_TRIGGERED" in event_types
    assert "LEADER_ELECTED" in event_types


def test_leader_failover_when_leader_is_byzantine() -> None:
    n = 16
    ids = [f"UAV-{i + 1:02d}" for i in range(n)]
    st = init_consensus_state(n, {0})
    bats = [95.0] * n
    step_consensus_round(st, 1, ids, [False] * n, {0}, bats, False, [0.1] * n)
    roles, _, _ = step_consensus_round(st, 2, ids, [False] * n, {0}, bats, False, [0.1] * n)
    assert roles[0] == ConsensusRole.QUARANTINED
    assert st.term == 2
    assert st.leader_idx != 0


def test_jamming_reroute_commits_new_formation_epoch_once() -> None:
    n = 16
    ids = [f"UAV-{i + 1:02d}" for i in range(n)]
    st = init_consensus_state(n, set())
    for rnd in range(1, 6):
        step_consensus_round(st, rnd, ids, [False] * n, set(), [94.0] * n, True, [0.1] * n)
    reroute_events = [e for e in st.events if e.event_type == "JAMMING_REROUTE_COMMIT"]
    assert len(reroute_events) == 1
    assert st.formation_epoch == 2


def test_quorum_safety_fails_when_byzantine_exceeds_one_third() -> None:
    n = 16  # max_byz = (16-1)//3 = 5
    ids = [f"UAV-{i + 1:02d}" for i in range(n)]
    byz = {1, 2, 3, 4, 5, 6}  # 6 > 5 violates f < N/3
    st = init_consensus_state(n, byz)
    for rnd in range(1, 4):
        step_consensus_round(st, rnd, ids, [False] * n, byz, [95.0] * n, False, [0.1] * n)
    summary = build_consensus_summary(st, ids, [False] * n)
    assert summary.quarantined_nodes == 6
    assert summary.max_byzantine_tolerable == 5
    assert summary.quorum_safe is False


def test_gossip_convergence_scales_logarithmically_with_fleet() -> None:
    ids16 = [f"UAV-{i + 1:02d}" for i in range(16)]
    ids64 = [f"UAV-{i + 1:02d}" for i in range(64)]
    s16 = build_consensus_summary(init_consensus_state(16, set()), ids16, [False] * 16)
    s64 = build_consensus_summary(init_consensus_state(64, set()), ids64, [False] * 64)
    assert s64.gossip_convergence_ms > s16.gossip_convergence_ms
    # 4x fleet size increases O(log N) latency by < 2x
    assert s64.gossip_convergence_ms < s16.gossip_convergence_ms * 1.8


def test_periodic_quorum_verification_logged_at_round_16() -> None:
    n = 16
    ids = [f"UAV-{i + 1:02d}" for i in range(n)]
    st = init_consensus_state(n, set())
    for rnd in range(1, 17):
        step_consensus_round(st, rnd, ids, [False] * n, set(), [94.0] * n, False, [0.05] * n)
    assert any(e.event_type == "QUORUM_VERIFIED" and e.round == 16 for e in st.events)
