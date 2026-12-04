from __future__ import annotations

import math

from app.models import NavMode
from app.uwb_slam import (
    UWB_GROUND_ANCHORS,
    compute_jamming_js_db,
    evaluate_uwb_slam_network,
    invert_3x3_symmetric,
)


def test_jamming_js_disabled_returns_floor() -> None:
    assert compute_jamming_js_db((0.0, 30.0, 0.0), False, (0.0, 30.0, 0.0), 25.0, 50.0) == -12.0


def test_jamming_js_decreases_with_distance() -> None:
    near = compute_jamming_js_db((5.0, 38.0, 0.0), True, (0.0, 38.0, 0.0), 26.0, 48.0)
    mid = compute_jamming_js_db((24.0, 38.0, 0.0), True, (0.0, 38.0, 0.0), 26.0, 48.0)
    far = compute_jamming_js_db((80.0, 38.0, 0.0), True, (0.0, 38.0, 0.0), 26.0, 48.0)
    assert near > mid > far


def test_jamming_js_increases_with_tx_power() -> None:
    low = compute_jamming_js_db((15.0, 38.0, 0.0), True, (0.0, 38.0, 0.0), 26.0, 28.0)
    high = compute_jamming_js_db((15.0, 38.0, 0.0), True, (0.0, 38.0, 0.0), 26.0, 55.0)
    assert high > low


def test_invert_3x3_symmetric_diagonal() -> None:
    p_xx, p_yy, p_zz = invert_3x3_symmetric(4.0, 0.0, 0.0, 5.0, 0.0, 10.0)
    assert math.isclose(p_xx, 0.25, rel_tol=1e-6)
    assert math.isclose(p_yy, 0.20, rel_tol=1e-6)
    assert math.isclose(p_zz, 0.10, rel_tol=1e-6)


def test_invert_3x3_symmetric_coupled_spd() -> None:
    # Matrix [[2, 1, 0], [1, 2, 0], [0, 0, 4]] -> inv diag (2/3, 2/3, 1/4)
    p_xx, p_yy, p_zz = invert_3x3_symmetric(2.0, 1.0, 0.0, 2.0, 0.0, 4.0)
    assert math.isclose(p_xx, 2.0 / 3.0, rel_tol=1e-6)
    assert math.isclose(p_yy, 2.0 / 3.0, rel_tol=1e-6)
    assert math.isclose(p_zz, 0.25, rel_tol=1e-6)


def test_invert_3x3_singular_fallback() -> None:
    assert invert_3x3_symmetric(0.0, 0.0, 0.0, 0.0, 0.0, 0.0) == (1.0, 1.0, 1.0)


def test_uwb_slam_network_nominal_gps_fused() -> None:
    positions = [(-15.0, 35.0, -10.0), (15.0, 38.0, -10.0), (0.0, 42.0, 12.0), (5.0, 34.0, 0.0)]
    ids = ["UAV-01", "UAV-02", "UAV-03", "UAV-04"]
    metrics, links, cov = evaluate_uwb_slam_network(
        positions=positions,
        drone_ids=ids,
        quarantined_flags=[False] * 4,
        uwb_range_m=45.0,
        jam_enabled=False,
        jam_center=(0.0, 35.0, 0.0),
        jam_radius_m=25.0,
        jam_power_dbm=45.0,
    )
    assert len(metrics) == 4
    assert len(links) == 6  # complete K4 within 45m
    assert cov.active_anchors == len(UWB_GROUND_ANCHORS)
    assert all(m.nav_mode == NavMode.GPS_FUSED for m in metrics)
    assert cov.rmse_cm < 20.0
    assert cov.gdop > 0.0 and cov.hdop > 0.0 and cov.vdop > 0.0


def test_uwb_slam_under_severe_gps_jamming_stays_sub_30cm() -> None:
    positions = [
        (2.0, 38.0, 2.0),
        (-8.0, 41.0, 4.0),
        (10.0, 36.0, -6.0),
        (0.0, 46.0, 8.0),
        (-6.0, 34.0, -8.0),
    ]
    ids = [f"UAV-0{i + 1}" for i in range(5)]
    metrics, _links, cov = evaluate_uwb_slam_network(
        positions=positions,
        drone_ids=ids,
        quarantined_flags=[False] * 5,
        uwb_range_m=45.0,
        jam_enabled=True,
        jam_center=(0.0, 38.0, 0.0),
        jam_radius_m=32.0,
        jam_power_dbm=54.0,
    )
    assert all(m.nav_mode == NavMode.UWB_SLAM_FALLBACK for m in metrics)
    assert all(m.gps_rmse_cm > 300.0 for m in metrics)
    assert all(m.uwb_rmse_cm < 30.0 for m in metrics)
    assert cov.rmse_cm < 30.0


def test_quarantined_drone_marks_links_unhealthy_and_enters_dead_reckoning() -> None:
    positions = [(0.0, 36.0, 0.0), (10.0, 36.0, 0.0), (0.0, 36.0, 10.0)]
    ids = ["UAV-01", "UAV-02", "UAV-03"]
    metrics, links, _cov = evaluate_uwb_slam_network(
        positions=positions,
        drone_ids=ids,
        quarantined_flags=[False, True, False],
        uwb_range_m=45.0,
        jam_enabled=False,
        jam_center=(0.0, 36.0, 0.0),
        jam_radius_m=20.0,
        jam_power_dbm=40.0,
    )
    assert metrics[1].nav_mode == NavMode.DEAD_RECKONING_GUARD
    unhealthy = [lk for lk in links if not lk.healthy]
    assert len(unhealthy) == 2
    assert all("UAV-02" in (lk.source_id, lk.target_id) for lk in unhealthy)


def test_uwb_range_cutoff_filters_distant_pairs() -> None:
    positions = [(-60.0, 30.0, 0.0), (60.0, 30.0, 0.0)]
    ids = ["UAV-01", "UAV-02"]
    _metrics, links, cov = evaluate_uwb_slam_network(
        positions=positions,
        drone_ids=ids,
        quarantined_flags=[False, False],
        uwb_range_m=40.0,
        jam_enabled=False,
        jam_center=(0.0, 30.0, 0.0),
        jam_radius_m=20.0,
        jam_power_dbm=40.0,
    )
    assert len(links) == 0
    assert cov.mesh_links_count == 0


def test_covariance_trace_equals_sum_of_axes() -> None:
    positions = [(0.0, 35.0, 0.0), (14.0, 42.0, 8.0), (-12.0, 30.0, -9.0), (4.0, 50.0, -5.0)]
    ids = [f"UAV-0{i + 1}" for i in range(4)]
    _, _, cov = evaluate_uwb_slam_network(
        positions=positions,
        drone_ids=ids,
        quarantined_flags=[False] * 4,
        uwb_range_m=45.0,
        jam_enabled=True,
        jam_center=(0.0, 35.0, 0.0),
        jam_radius_m=22.0,
        jam_power_dbm=44.0,
    )
    assert math.isclose(cov.trace_cm2, cov.p_xx_cm2 + cov.p_yy_cm2 + cov.p_zz_cm2, abs_tol=0.1)
    assert math.isclose(cov.rmse_cm, math.sqrt(cov.trace_cm2), abs_tol=0.1)
