"""Cross-language golden vector parity tests against shared tests/golden_vectors.json."""

from __future__ import annotations

import json
from pathlib import Path

import pytest

from app.physics import (
    compute_building_isolation,
    compute_early_warning,
    compute_gmpe_site,
    export_quakeml_and_shakemap,
    optimize_base_isolation,
    simulate_rupture,
)
from app.schemas import (
    BuildingIsolationRequest,
    EarlyWarningRequest,
    ExportQuakeMLRequest,
    OptimizeIsolationRequest,
    RuptureRequest,
)

GOLDEN_PATH = Path(__file__).resolve().parents[3] / "tests" / "golden_vectors.json"
GOLDEN = json.loads(GOLDEN_PATH.read_text(encoding="utf-8"))
SCENARIOS = GOLDEN["scenarios"]


def test_vs30_monotonic_amplification_invariant() -> None:
    inv = GOLDEN["invariants"]["vs30_monotonic_pair"]
    soft = compute_gmpe_site(
        inv["moment_magnitude"],
        inv["epicentral_distance_km"],
        inv["focal_depth_km"],
        inv["soft_vs30_m_s"],
        inv["fault_type"],
    )
    rock = compute_gmpe_site(
        inv["moment_magnitude"],
        inv["epicentral_distance_km"],
        inv["focal_depth_km"],
        inv["rock_vs30_m_s"],
        inv["fault_type"],
    )
    hard = compute_gmpe_site(
        inv["moment_magnitude"],
        inv["epicentral_distance_km"],
        inv["focal_depth_km"],
        inv["hard_vs30_m_s"],
        inv["fault_type"],
    )
    assert soft["pga_g"] > rock["pga_g"] > hard["pga_g"]
    assert soft["site_amplification_factor"] > 1.0
    assert rock["site_amplification_factor"] == pytest.approx(1.0, abs=1e-5)
    assert hard["site_amplification_factor"] < 1.0


@pytest.mark.parametrize("scenario", SCENARIOS, ids=[s["id"] for s in SCENARIOS])
def test_golden_rupture_and_gmpe(scenario: dict) -> None:
    inp = scenario["input"]
    exp = scenario["expected"]
    req = RuptureRequest(
        event_name=inp["event_name"],
        fault_length_km=inp["fault_length_km"],
        fault_width_km=inp["fault_width_km"],
        average_slip_m=inp["average_slip_m"],
        shear_modulus_gpa=inp["shear_modulus_gpa"],
        focal_depth_km=inp["focal_depth_km"],
        epicentral_distance_km=inp["epicentral_distance_km"],
        vs30_m_s=inp["vs30_m_s"],
        fault_type=inp["fault_type"],
        vp_km_s=inp["vp_km_s"],
        vs_km_s=inp["vs_km_s"],
        latitude=inp["latitude"],
        longitude=inp["longitude"],
    )
    rup = simulate_rupture(req)
    assert rup.rupture_area_km2 == pytest.approx(exp["rupture_area_km2"], abs=1e-2)
    assert rup.moment_magnitude == pytest.approx(exp["moment_magnitude"], abs=1e-2)
    assert rup.stress_drop_mpa == pytest.approx(exp["stress_drop_mpa"], abs=1e-2)
    assert rup.site_amplification_factor == pytest.approx(exp["site_amplification_factor"], abs=1e-3)
    assert rup.pga_rock_g == pytest.approx(exp["pga_rock_g"], abs=1e-3)
    assert rup.pga_g == pytest.approx(exp["pga_g"], abs=1e-3)
    assert rup.pgv_cm_s == pytest.approx(exp["pgv_cm_s"], abs=0.1)
    assert rup.mmi == pytest.approx(exp["mmi"], abs=0.02)
    assert rup.mmi_roman == exp["mmi_roman"]


@pytest.mark.parametrize("scenario", SCENARIOS, ids=[s["id"] for s in SCENARIOS])
def test_golden_early_warning(scenario: dict) -> None:
    inp = scenario["input"]
    exp = scenario["expected"]
    eew = compute_early_warning(
        EarlyWarningRequest(
            epicentral_distance_km=inp["epicentral_distance_km"],
            focal_depth_km=inp["focal_depth_km"],
            vp_km_s=inp["vp_km_s"],
            vs_km_s=inp["vs_km_s"],
            detection_latency_s=inp["detection_latency_s"],
            moment_magnitude=exp["moment_magnitude"],
            vs30_m_s=inp["vs30_m_s"],
            fault_type=inp["fault_type"],
        )
    )
    assert eew.p_arrival_s == pytest.approx(exp["p_arrival_s"], abs=0.02)
    assert eew.s_arrival_s == pytest.approx(exp["s_arrival_s"], abs=0.02)
    assert eew.sp_interval_s == pytest.approx(exp["sp_interval_s"], abs=0.02)
    assert eew.net_warning_lead_s == pytest.approx(exp["net_warning_lead_s"], abs=0.02)
    assert eew.blind_zone_radius_km == pytest.approx(exp["blind_zone_radius_km"], abs=0.05)
    assert eew.in_blind_zone is exp["in_blind_zone"]
    assert eew.alert_tier == exp["alert_tier"]


@pytest.mark.parametrize("scenario", SCENARIOS, ids=[s["id"] for s in SCENARIOS])
def test_golden_isolation_and_optimizer_and_quakeml_sha256(scenario: dict) -> None:
    inp = scenario["input"]
    exp = scenario["expected"]
    iso = compute_building_isolation(
        BuildingIsolationRequest(
            stories=inp["stories"],
            story_height_m=inp["story_height_m"],
            story_mass_tons=inp["story_mass_tons"],
            pga_g=exp["pga_g"],
            moment_magnitude=exp["moment_magnitude"],
            vs30_m_s=inp["vs30_m_s"],
            isolator_period_s=inp["isolator_period_s"],
            isolator_damping_ratio=inp["isolator_damping_ratio"],
        )
    )
    assert iso.fixed_period_s == pytest.approx(exp["fixed_period_s"], abs=0.002)
    assert iso.isolated_period_s == pytest.approx(exp["isolated_period_s"], abs=0.002)
    assert iso.fixed_peak_drift_pct == pytest.approx(exp["fixed_peak_drift_pct"], abs=0.003)
    assert iso.isolated_peak_drift_pct == pytest.approx(exp["isolated_peak_drift_pct"], abs=0.003)
    assert iso.drift_reduction_pct == pytest.approx(exp["drift_reduction_pct"], abs=0.2)
    assert iso.moat_clearance_required_cm == pytest.approx(exp["moat_clearance_required_cm"], abs=0.05)
    assert iso.fixed_damage_state == exp["fixed_damage_state"]
    assert iso.isolated_damage_state == exp["isolated_damage_state"]
    if inp["isolator_period_s"] >= 2.5:
        assert iso.drift_reduction_pct >= GOLDEN["invariants"]["lrb_min_drift_reduction_pct_at_tb_ge_2_5"]

    opt = optimize_base_isolation(
        OptimizeIsolationRequest(
            stories=inp["stories"],
            story_height_m=inp["story_height_m"],
            story_mass_tons=inp["story_mass_tons"],
            pga_g=exp["pga_g"],
            moment_magnitude=exp["moment_magnitude"],
            vs30_m_s=inp["vs30_m_s"],
            max_moat_clearance_cm=inp["max_moat_clearance_cm"],
        )
    )
    assert opt.optimal_period_s == pytest.approx(exp["optimal_period_s"], abs=0.02)
    assert opt.optimal_damping_ratio == pytest.approx(exp["optimal_damping_ratio"], abs=0.02)
    assert opt.optimal_drift_pct == pytest.approx(exp["optimal_drift_pct"], abs=0.003)
    assert opt.optimal_moat_clearance_cm == pytest.approx(exp["optimal_moat_clearance_cm"], abs=0.05)

    exported = export_quakeml_and_shakemap(
        ExportQuakeMLRequest(
            rupture=RuptureRequest(
                event_name=inp["event_name"],
                fault_length_km=inp["fault_length_km"],
                fault_width_km=inp["fault_width_km"],
                average_slip_m=inp["average_slip_m"],
                shear_modulus_gpa=inp["shear_modulus_gpa"],
                focal_depth_km=inp["focal_depth_km"],
                epicentral_distance_km=inp["epicentral_distance_km"],
                vs30_m_s=inp["vs30_m_s"],
                fault_type=inp["fault_type"],
                vp_km_s=inp["vp_km_s"],
                vs_km_s=inp["vs_km_s"],
                latitude=inp["latitude"],
                longitude=inp["longitude"],
            ),
            detection_latency_s=inp["detection_latency_s"],
            stories=inp["stories"],
            isolator_period_s=inp["isolator_period_s"],
            isolator_damping_ratio=inp["isolator_damping_ratio"],
            origin_time_utc=inp["origin_time_utc"],
        )
    )
    assert exported.quakeml_sha256 == exp["quakeml_sha256"]
