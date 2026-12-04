from __future__ import annotations

import math
import pytest

from app.models import FormationType, JammingConfig, SwarmSimulationRequest, Vec3
from app.physics import (
    DeterministicRng,
    adjust_slot_around_jamming,
    compute_orca_velocity_3d,
    compute_quadrotor_power_watts,
    generate_formation_slots,
    get_formations_catalog,
    run_swarm_simulation,
)


def _dist(a: tuple[float, float, float], b: tuple[float, float, float]) -> float:
    return math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2)


def test_prng_is_bit_deterministic() -> None:
    r1 = DeterministicRng(51042)
    r2 = DeterministicRng(51042)
    seq1 = [r1.next_float() for _ in range(25)]
    seq2 = [r2.next_float() for _ in range(25)]
    assert seq1 == seq2
    assert all(0.0 <= x < 1.0 for x in seq1)


def test_prng_signed_bounds() -> None:
    r = DeterministicRng(9991)
    vals = [r.next_signed() for _ in range(100)]
    assert min(vals) >= -1.0
    assert max(vals) <= 1.0
    assert any(v < 0 for v in vals) and any(v > 0 for v in vals)


@pytest.mark.parametrize(
    "formation",
    [
        FormationType.V_WEDGE,
        FormationType.GEODESIC_DOME,
        FormationType.SEARCH_GRID,
        FormationType.ORBIT_RING,
    ],
)
@pytest.mark.parametrize("drone_count", [16, 32, 64])
def test_formation_slots_count_and_minimum_spacing(
    formation: FormationType, drone_count: int
) -> None:
    slots = generate_formation_slots(formation, drone_count, 0.0)
    assert len(slots) == drone_count
    min_pair = min(
        _dist(slots[i], slots[j])
        for i in range(drone_count)
        for j in range(i + 1, drone_count)
    )
    assert min_pair > 4.0, f"{formation} at N={drone_count} had overlapping slots: {min_pair}"
    assert all(s[1] >= 18.0 for s in slots)


def test_orbit_ring_advances_over_time() -> None:
    s0 = generate_formation_slots(FormationType.ORBIT_RING, 24, 0.0)
    s1 = generate_formation_slots(FormationType.ORBIT_RING, 24, 2.0)
    assert s0[0] != s1[0]
    # Inner and outer radii remain constant across rotation
    r0 = math.hypot(s0[0][0], s0[0][2])
    r1 = math.hypot(s1[0][0], s1[0][2])
    assert math.isclose(r0, r1, rel_tol=1e-2)


def test_adjust_slot_around_jamming_pushes_outside_clearance() -> None:
    center = (10.0, 38.0, 0.0)
    inside = (12.0, 38.0, 2.0)
    pushed = adjust_slot_around_jamming(inside, True, center, 26.0)
    assert _dist(pushed, center) >= 32.0
    # Outside slot untouched
    outside = (-60.0, 42.0, -50.0)
    assert adjust_slot_around_jamming(outside, True, center, 26.0) == outside
    # Disabled jamming leaves inside slot untouched
    assert adjust_slot_around_jamming(inside, False, center, 26.0) == inside


def test_orca_head_on_collision_avoidance_alters_velocity() -> None:
    positions = [(0.0, 30.0, 0.0), (5.5, 30.0, 0.0)]
    velocities = [(8.0, 0.0, 0.0), (-8.0, 0.0, 0.0)]
    v_new, adjusted = compute_orca_velocity_3d(
        idx=0,
        positions=positions,
        velocities=velocities,
        v_pref=(8.0, 0.0, 0.0),
        quarantined=[False, False],
        safety_radius_m=4.2,
        max_speed_mps=14.0,
        dt=0.15,
    )
    assert adjusted is True
    assert v_new[0] < 8.0


def test_orca_encroachment_pushes_away_from_neighbor() -> None:
    positions = [(0.0, 30.0, 0.0), (2.2, 30.0, 0.0)]
    velocities = [(0.0, 0.0, 0.0), (0.0, 0.0, 0.0)]
    v_new, adjusted = compute_orca_velocity_3d(
        idx=0,
        positions=positions,
        velocities=velocities,
        v_pref=(1.0, 0.0, 0.0),
        quarantined=[False, False],
        safety_radius_m=4.2,
        max_speed_mps=14.0,
        dt=0.15,
    )
    assert adjusted is True
    assert v_new[0] < 0.0


def test_orca_takes_full_responsibility_against_quarantined_peer() -> None:
    positions = [(0.0, 30.0, 0.0), (3.0, 30.0, 0.0)]
    velocities = [(0.0, 0.0, 0.0), (0.0, 0.0, 0.0)]
    v_coop, _ = compute_orca_velocity_3d(
        idx=0,
        positions=positions,
        velocities=velocities,
        v_pref=(0.0, 0.0, 0.0),
        quarantined=[False, False],
        safety_radius_m=4.2,
        max_speed_mps=14.0,
        dt=0.15,
    )
    v_quar, _ = compute_orca_velocity_3d(
        idx=0,
        positions=positions,
        velocities=velocities,
        v_pref=(0.0, 0.0, 0.0),
        quarantined=[False, True],
        safety_radius_m=4.2,
        max_speed_mps=14.0,
        dt=0.15,
    )
    assert abs(v_quar[0]) > abs(v_coop[0])


def test_quadrotor_power_increases_with_speed_and_uwb_fallback() -> None:
    p_hover = compute_quadrotor_power_watts(0.0, False)
    p_fast = compute_quadrotor_power_watts(12.0, False)
    p_uwb = compute_quadrotor_power_watts(12.0, True)
    assert p_fast > p_hover
    assert math.isclose(p_uwb - p_fast, 14.0, abs_tol=1e-6)


def test_full_simulation_determinism_and_collision_free() -> None:
    req = SwarmSimulationRequest(drone_count=32, formation=FormationType.V_WEDGE, steps=36, seed=777)
    r1 = run_swarm_simulation(req)
    r2 = run_swarm_simulation(req)
    assert r1.model_dump() == r2.model_dump()
    assert r1.collision_free is True
    assert r1.min_separation_overall_m >= req.safety_radius_m * 0.85
    assert len(r1.drones) == 32
    assert len(r1.telemetry) == 36


def test_simulation_battery_monotonically_drains_and_endurance_positive() -> None:
    req = SwarmSimulationRequest(drone_count=20, formation=FormationType.SEARCH_GRID, steps=30)
    res = run_swarm_simulation(req)
    assert res.telemetry[-1].avg_battery_pct < res.telemetry[0].avg_battery_pct
    assert 10.0 < res.fleet_endurance_min < 90.0


def test_formations_catalog_covers_all_four_types() -> None:
    cat = get_formations_catalog()
    ids = {f.id for f in cat.formations}
    assert ids == {
        FormationType.V_WEDGE,
        FormationType.GEODESIC_DOME,
        FormationType.SEARCH_GRID,
        FormationType.ORBIT_RING,
    }
    for spec in cat.formations:
        assert len(spec.sample_slots_16) == 16
        assert spec.altitude_band_m[1] > spec.altitude_band_m[0]


def test_jamming_triggers_uwb_fallback_and_keeps_collision_free() -> None:
    req = SwarmSimulationRequest(
        drone_count=32,
        formation=FormationType.GEODESIC_DOME,
        steps=40,
        jamming=JammingConfig(
            enabled=True,
            center=Vec3(x=0.0, y=42.0, z=0.0),
            radius_m=30.0,
            power_dbm=52.0,
            activation_step=8,
        ),
        byzantine_count=2,
    )
    res = run_swarm_simulation(req)
    assert res.collision_free is True
    assert res.gps_rmse_final_cm > res.uwb_slam_rmse_final_cm
    assert res.uwb_improvement_ratio > 2.0
