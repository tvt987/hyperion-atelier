from __future__ import annotations

import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.analytics import (
    assign_formation_slots_hungarian,
    compute_algebraic_connectivity_lambda2,
    compute_rf_link_budget,
    evaluate_battery_endurance,
    evaluate_cbf_barrier_margins,
    solve_hungarian_assignment,
)
from app.main import app
from app.models import SwarmSimulationRequest
from app.physics import DeterministicRng, run_swarm_simulation

REPO_ROOT = Path(__file__).resolve().parents[3]
GOLDEN_PATH = REPO_ROOT / "tests" / "golden_vectors.json"
GOLDEN = json.loads(GOLDEN_PATH.read_text(encoding="utf-8"))

client = TestClient(app)


class TestLcg32Parity:
    def test_seed_51042_sequence(self) -> None:
        rng = DeterministicRng(51042)
        actual = [round(rng.next_float(), 8) for _ in range(8)]
        assert actual == GOLDEN["lcg32_prng"]["seed_51042"]

    def test_seed_7777_sequence(self) -> None:
        rng = DeterministicRng(7777)
        actual = [round(rng.next_float(), 8) for _ in range(6)]
        assert actual == GOLDEN["lcg32_prng"]["seed_7777"]


class TestHungarianAssignmentParity:
    def test_matrix_4x4(self) -> None:
        case = GOLDEN["hungarian_assignment"]["matrix_4x4"]
        res = solve_hungarian_assignment(case["matrix"])
        assert res.assignment == case["expected"]["assignment"]
        assert res.total_cost == pytest.approx(case["expected"]["total_cost"], abs=1e-4)

    def test_matrix_5x5(self) -> None:
        case = GOLDEN["hungarian_assignment"]["matrix_5x5"]
        res = solve_hungarian_assignment(case["matrix"])
        assert res.assignment == case["expected"]["assignment"]
        assert res.total_cost == pytest.approx(case["expected"]["total_cost"], abs=1e-4)

    def test_slots_3d_beats_naive(self) -> None:
        case = GOLDEN["hungarian_assignment"]["slots_3d"]
        positions = [tuple(p) for p in case["positions"]]
        slots = [tuple(s) for s in case["slots"]]
        res = assign_formation_slots_hungarian(positions, slots)
        assert res.assignment == case["expected"]["assignment"]
        assert res.hungarian_total_cost_m == pytest.approx(
            case["expected"]["hungarian_total_cost_m"], abs=1e-2
        )
        assert res.hungarian_total_cost_m <= res.naive_total_cost_m

    def test_empty_and_singleton_matrices(self) -> None:
        assert solve_hungarian_assignment([]).total_cost == 0.0
        singleton = solve_hungarian_assignment([[9.25]])
        assert singleton.assignment == [0]
        assert singleton.total_cost == 9.25


class TestRfPathLossAndAlgebraicConnectivity:
    @pytest.mark.parametrize("case", GOLDEN["rf_path_loss"])
    def test_rf_link_budget_golden(self, case: dict) -> None:
        res = compute_rf_link_budget(
            distance_m=case["distance_m"],
            uwb_range_m=case["uwb_range_m"],
            jam_enabled=case["jam_enabled"],
            mid_dist_to_jam_m=case["mid_dist_to_jam_m"],
            jam_radius_m=case["jam_radius_m"],
        )
        exp = case["expected"]
        assert res.fspl_db == pytest.approx(exp["fspl_db"], abs=0.02)
        assert res.rssi_dbm == pytest.approx(exp["rssi_dbm"], abs=0.02)
        assert res.link_margin_db == pytest.approx(exp["link_margin_db"], abs=0.02)
        assert res.connected is exp["connected"]

    @pytest.mark.parametrize(
        "name,case", list(GOLDEN["algebraic_connectivity"].items())
    )
    def test_algebraic_connectivity_lambda2_golden(self, name: str, case: dict) -> None:
        edges = [tuple(e) for e in case["edges"]]
        res = compute_algebraic_connectivity_lambda2(case["n"], edges)
        exp = case["expected"]
        assert res.lambda2 == pytest.approx(exp["lambda2"], abs=1e-3), name
        assert res.max_eigenvalue == pytest.approx(exp["max_eigenvalue"], abs=1e-3)
        assert res.avg_degree == pytest.approx(exp["avg_degree"], abs=1e-3)
        assert res.connected is exp["connected"]


class TestEnduranceProfileParity:
    @pytest.mark.parametrize("case", GOLDEN["endurance_profile"])
    def test_endurance_golden(self, case: dict) -> None:
        res = evaluate_battery_endurance(
            ground_speed_mps=case["ground_speed_mps"],
            battery_soc_pct=case["battery_soc_pct"],
            uwb_vio_active=case["uwb_vio_active"],
            headwind_mps=case["headwind_mps"],
        )
        exp = case["expected"]
        assert res.power_watts == pytest.approx(exp["power_watts"], abs=0.1)
        assert res.endurance_min == pytest.approx(exp["endurance_min"], abs=0.1)
        assert res.range_km == pytest.approx(exp["range_km"], abs=0.02)
        assert res.wh_per_km == pytest.approx(exp["wh_per_km"], abs=0.1)

    def test_uwb_vio_penalty_and_dash_drag(self) -> None:
        hover_clean = evaluate_battery_endurance(0.0, 100.0, False, 0.0)
        hover_vio = evaluate_battery_endurance(0.0, 100.0, True, 0.0)
        dash = evaluate_battery_endurance(18.0, 100.0, False, 0.0)
        assert hover_vio.power_watts - hover_clean.power_watts == pytest.approx(14.0, abs=0.01)
        assert dash.power_watts > hover_clean.power_watts * 1.8


class TestSwarmScenariosGoldenParity:
    @pytest.mark.parametrize("name,vec", list(GOLDEN["swarm_scenarios"].items()))
    def test_full_swarm_scenario_parity(self, name: str, vec: dict) -> None:
        req = SwarmSimulationRequest.model_validate(vec["request"])
        exp = vec["expected"]
        res = run_swarm_simulation(req)

        assert res.collision_free is exp["collision_free"], name
        assert res.min_separation_overall_m == pytest.approx(
            exp["min_separation_overall_m"], abs=0.02
        )
        assert res.min_separation_overall_m >= req.safety_radius_m * 0.96 - 0.01
        min_alt = min(d.position.y for d in res.drones)
        assert min_alt >= 8.0
        assert min_alt == pytest.approx(exp["min_altitude_m"], abs=0.02)
        assert res.uwb_slam_rmse_final_cm < 15.0
        assert res.uwb_slam_rmse_final_cm == pytest.approx(
            exp["uwb_slam_rmse_final_cm"], abs=0.1
        )
        assert res.consensus.quorum_safe is exp["quorum_safe"]
        assert res.consensus.quarantined_nodes == exp["quarantined_nodes"]
        assert res.consensus.leader_id == exp["leader_id"]
        assert res.consensus.term == exp["consensus_term"]
        assert res.analytics.algebraic_connectivity_lambda2 == pytest.approx(
            exp["analytics"]["algebraic_connectivity_lambda2"], abs=0.02
        )
        assert res.analytics.hungarian_total_cost_m == pytest.approx(
            exp["analytics"]["hungarian_total_cost_m"], abs=0.1
        )
        assert res.analytics.cbf_safe_pairs_pct == pytest.approx(
            exp["analytics"]["cbf_safe_pairs_pct"], abs=0.1
        )

    def test_api_simulate_swarm_exposes_wave11_analytics_and_forced_byzantine(self) -> None:
        resp = client.post(
            "/api/v1/simulate-swarm",
            json={
                "drone_count": 24,
                "formation": "v_wedge",
                "steps": 24,
                "byzantine_count": 0,
                "forced_byzantine_indices": [4],
                "seed": 51042,
            },
        )
        assert resp.status_code == 200
        body = resp.json()
        assert body["analytics"]["algebraic_connectivity_lambda2"] > 0.0
        assert body["analytics"]["hungarian_total_cost_m"] > 0.0
        assert body["analytics"]["cbf_safe_pairs_pct"] >= 99.0
        assert body["drones"][4]["is_byzantine"] is True
        assert body["drones"][4]["role"] == "QUARANTINED"

    def test_cbf_barrier_margin_helper(self) -> None:
        cbf = evaluate_cbf_barrier_margins(
            [(0.0, 32.0, 0.0), (12.0, 32.0, 0.0), (6.0, 40.0, 8.0)],
            [(0.0, 0.0, 1.0), (0.0, 0.0, 1.0), (0.0, 0.0, 1.0)],
            4.2,
        )
        assert cbf.safe_pairs_pct == 100.0
        assert cbf.min_barrier_h > 0.0
