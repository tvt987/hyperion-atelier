"""Cross-language mathematical parity tests loaded from shared tests/golden_vectors.json."""

from __future__ import annotations

import json
import math
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.engine import (
    compute_auv_swath_and_budget,
    compute_munk_benchmark,
    compute_sound_speed_profile,
    evaluate_beacon_detection,
    mackenzie_sound_speed,
    munk_sound_speed,
    munk_sound_speed_gradient,
    thorp_absorption_db_per_km,
    trace_acoustic_rays,
)
from app.main import app
from app.models import (
    AuvSwathRequest,
    BeaconEvalRequest,
    MunkBenchmarkRequest,
    OceanProvince,
    RayTraceRequest,
    SoundSpeedRequest,
)

GOLDEN_PATH = Path(__file__).resolve().parents[3] / "tests" / "golden_vectors.json"
GOLDEN = json.loads(GOLDEN_PATH.read_text(encoding="utf-8"))
client = TestClient(app)


@pytest.mark.parametrize("vec", GOLDEN["mackenzie_1981"])
def test_golden_mackenzie_1981_nine_term(vec: dict[str, float]) -> None:
    actual = mackenzie_sound_speed(vec["temp_c"], vec["salinity_psu"], vec["depth_m"])
    assert actual == pytest.approx(vec["expected_c_ms"], abs=1e-4)


@pytest.mark.parametrize("vec", GOLDEN["munk_1974_canonical"])
def test_golden_munk_1974_canonical_profile(vec: dict[str, float]) -> None:
    c_val = munk_sound_speed(vec["depth_m"])
    g_val = munk_sound_speed_gradient(vec["depth_m"])
    assert c_val == pytest.approx(vec["expected_c_ms"], abs=1e-4)
    assert g_val == pytest.approx(vec["expected_grad_s_inv"], abs=1e-6)


def test_golden_munk_strict_minimum_at_canonical_axis() -> None:
    c_axis = munk_sound_speed(1300.0)
    assert c_axis == pytest.approx(1500.0, abs=1e-9)
    assert munk_sound_speed(1200.0) > c_axis
    assert munk_sound_speed(1400.0) > c_axis
    assert munk_sound_speed_gradient(1200.0) < 0.0
    assert munk_sound_speed_gradient(1300.0) == pytest.approx(0.0, abs=1e-12)
    assert munk_sound_speed_gradient(1400.0) > 0.0


def test_golden_munk_pacific_benchmark_parity() -> None:
    res = compute_munk_benchmark(MunkBenchmarkRequest(province="PACIFIC_TEMPERATE"))
    ref = GOLDEN["munk_pacific_benchmark"]
    assert res.rms_delta_ms == pytest.approx(ref["rms_delta_ms"], abs=1e-3)
    assert res.max_abs_delta_ms == pytest.approx(ref["max_abs_delta_ms"], abs=1e-3)
    assert len(res.samples) == 41


@pytest.mark.parametrize("province", list(GOLDEN["provinces"].keys()))
def test_golden_province_sofar_axes(province: OceanProvince) -> None:
    ref = GOLDEN["provinces"][province]
    res = compute_sound_speed_profile(SoundSpeedRequest(province=province))
    assert res.sofar_axis_depth_m == pytest.approx(ref["sofar_axis_depth_m"], abs=1e-2)
    assert res.sofar_min_speed_ms == pytest.approx(ref["sofar_min_speed_ms"], abs=1e-3)
    assert res.surface_speed_ms == pytest.approx(ref["surface_speed_ms"], abs=1e-3)
    assert res.bottom_speed_ms == pytest.approx(ref["bottom_speed_ms"], abs=1e-3)


def test_golden_rk4_snell_invariant_and_sofar_rays() -> None:
    ref = GOLDEN["rk4_snell_sofar"]
    rt = trace_acoustic_rays(
        RayTraceRequest(
            province=ref["province"],
            source_depth_m=ref["source_depth_m"],
            max_range_km=ref["max_range_km"],
            fan_half_angle_deg=ref["fan_half_angle_deg"],
            num_rays=ref["num_rays"],
        )
    )
    assert rt.max_snell_invariant_drift < ref["max_snell_invariant_drift_ceiling"]
    assert rt.sofar_trapped_count == ref["sofar_trapped_count"]
    assert rt.bottom_bounce_count == ref["bottom_bounce_count"]
    assert rt.rays[7].travel_time_s == pytest.approx(ref["center_ray_travel_time_s"], abs=1e-3)
    assert rt.rays[0].points[-1].depth_m == pytest.approx(ref["ray0_end_depth_m"], abs=0.1)


def test_golden_equatorial_shadow_zone() -> None:
    ref = GOLDEN["equatorial_shadow"]
    rt = trace_acoustic_rays(
        RayTraceRequest(
            province=ref["province"],
            source_depth_m=ref["source_depth_m"],
            fan_half_angle_deg=ref["fan_half_angle_deg"],
            num_rays=ref["num_rays"],
        )
    )
    assert rt.shadow_zone.detected is ref["detected"]
    assert rt.shadow_zone.shadow_fraction == pytest.approx(ref["shadow_fraction"], abs=1e-4)
    assert rt.shadow_zone.start_range_km == pytest.approx(ref["start_range_km"], abs=1e-2)
    assert rt.shadow_zone.end_range_km == pytest.approx(ref["end_range_km"], abs=1e-2)


@pytest.mark.parametrize("vec", GOLDEN["thorp_1967"])
def test_golden_thorp_1967_absorption(vec: dict[str, float]) -> None:
    actual = thorp_absorption_db_per_km(vec["frequency_khz"])
    assert actual == pytest.approx(vec["expected_alpha_db_km"], abs=1e-4)


def test_golden_thorp_strictly_monotonic() -> None:
    alphas = [thorp_absorption_db_per_km(v["frequency_khz"]) for v in GOLDEN["thorp_1967"]]
    assert all(alphas[i] < alphas[i + 1] for i in range(len(alphas) - 1))


def test_golden_active_sonar_equation_and_mbes_swath() -> None:
    ref = GOLDEN["active_sonar_and_mbes"]
    res = compute_auv_swath_and_budget(
        AuvSwathRequest(
            frequency_khz=ref["frequency_khz"],
            auv_altitude_m=ref["auv_altitude_m"],
            swath_angle_deg=ref["swath_angle_deg"],
        )
    )
    b = res.sonar_budget
    s = res.swath_geometry
    assert b.absorption_db_per_km == pytest.approx(ref["absorption_db_per_km"], abs=1e-3)
    assert b.ambient_noise_level_db == pytest.approx(ref["ambient_noise_level_db"], abs=1e-2)
    assert b.transmission_loss_db == pytest.approx(ref["transmission_loss_db"], abs=1e-2)
    assert b.snr_db == pytest.approx(ref["snr_db"], abs=1e-2)
    assert b.signal_excess_db == pytest.approx(ref["signal_excess_db"], abs=1e-2)
    assert b.max_detection_range_m == pytest.approx(ref["max_detection_range_m"], abs=0.05)

    exact_w = 2.0 * ref["auv_altitude_m"] * math.tan(math.radians(ref["swath_angle_deg"] * 0.5))
    assert s.swath_width_m == pytest.approx(exact_w, abs=0.05)
    assert s.swath_width_m == pytest.approx(ref["swath_width_m"], abs=0.05)
    assert s.outer_grazing_angle_deg == pytest.approx(ref["outer_grazing_angle_deg"], abs=0.01)
    assert s.max_ping_rate_hz == pytest.approx(ref["max_ping_rate_hz"], abs=1e-3)
    assert s.area_coverage_rate_km2_hr == pytest.approx(ref["area_coverage_rate_km2_hr"], abs=1e-3)
    assert s.endurance_hours == pytest.approx(ref["endurance_hours"], abs=0.05)
    assert s.propulsion_power_w == pytest.approx(ref["propulsion_power_w"], abs=0.1)


def test_golden_beacon_sofar_duct_hit_12khz() -> None:
    ref = GOLDEN["beacon_detection"]["sofar_hit"]
    res = evaluate_beacon_detection(
        BeaconEvalRequest(
            province=ref["province"],
            source_depth_m=ref["source_depth_m"],
            target_range_km=ref["target_range_km"],
            target_depth_m=ref["target_depth_m"],
            fan_half_angle_deg=ref["fan_half_angle_deg"],
            num_rays=ref["num_rays"],
            frequency_khz=ref["frequency_khz"],
        )
    )
    assert res.verdict == ref["verdict"]
    assert res.closest_ray_class == ref["closest_ray_class"]
    assert res.min_ray_miss_m == pytest.approx(ref["min_ray_miss_m"], abs=0.1)
    assert res.arrival_time_s == pytest.approx(ref["arrival_time_s"], abs=1e-3)
    assert res.transmission_loss_db == pytest.approx(ref["transmission_loss_db"], abs=0.05)
    assert res.signal_excess_db == pytest.approx(ref["signal_excess_db"], abs=0.05)


def test_golden_beacon_sofar_duct_hit_low_freq_detected() -> None:
    ref = GOLDEN["beacon_detection"]["sofar_hit_lf"]
    res = evaluate_beacon_detection(
        BeaconEvalRequest(
            province=ref["province"],
            source_depth_m=ref["source_depth_m"],
            target_range_km=ref["target_range_km"],
            target_depth_m=ref["target_depth_m"],
            fan_half_angle_deg=ref["fan_half_angle_deg"],
            num_rays=ref["num_rays"],
            frequency_khz=ref["frequency_khz"],
        )
    )
    assert res.verdict == "SOFAR_DUCT_HIT"
    assert res.detected is True
    assert res.signal_excess_db == pytest.approx(ref["signal_excess_db"], abs=0.05)


def test_golden_beacon_acoustic_shadow_zone() -> None:
    ref = GOLDEN["beacon_detection"]["shadow_zone"]
    res = evaluate_beacon_detection(
        BeaconEvalRequest(
            province=ref["province"],
            source_depth_m=ref["source_depth_m"],
            target_range_km=ref["target_range_km"],
            target_depth_m=ref["target_depth_m"],
            fan_half_angle_deg=ref["fan_half_angle_deg"],
            num_rays=ref["num_rays"],
            frequency_khz=ref["frequency_khz"],
        )
    )
    assert res.verdict == "ACOUSTIC_SHADOW_ZONE"
    assert res.detected is False
    assert res.min_ray_miss_m == pytest.approx(ref["min_ray_miss_m"], abs=0.5)
    assert res.signal_excess_db == pytest.approx(ref["signal_excess_db"], abs=0.05)


def test_api_munk_benchmark_endpoint() -> None:
    resp = client.post("/api/v1/munk-benchmark", json={"province": "PACIFIC_TEMPERATE"})
    assert resp.status_code == 200
    body = resp.json()
    assert body["rms_delta_ms"] == pytest.approx(
        GOLDEN["munk_pacific_benchmark"]["rms_delta_ms"], abs=1e-3
    )
    assert len(body["samples"]) == 41


def test_api_beacon_eval_endpoint_sofar_and_shadow() -> None:
    hit_resp = client.post(
        "/api/v1/beacon-eval",
        json={
            "province": "PACIFIC_TEMPERATE",
            "source_depth_m": 1020.0,
            "target_range_km": 18.0,
            "target_depth_m": 1020.0,
            "fan_half_angle_deg": 12.0,
            "num_rays": 15,
            "frequency_khz": 1.5,
        },
    )
    assert hit_resp.status_code == 200
    assert hit_resp.json()["verdict"] == "SOFAR_DUCT_HIT"
    assert hit_resp.json()["detected"] is True

    sh_resp = client.post(
        "/api/v1/beacon-eval",
        json={
            "province": "EQUATORIAL_TRENCH",
            "source_depth_m": 170.0,
            "target_range_km": 14.0,
            "target_depth_m": 300.0,
            "fan_half_angle_deg": 6.0,
            "num_rays": 9,
            "frequency_khz": 12.0,
        },
    )
    assert sh_resp.status_code == 200
    assert sh_resp.json()["verdict"] == "ACOUSTIC_SHADOW_ZONE"
    assert sh_resp.json()["detected"] is False
