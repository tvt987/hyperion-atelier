"""Comprehensive pytest suite (65+ tests) for Aurora Fusion v3.0 Tokamak Physics & FastAPI API."""

from __future__ import annotations

import math

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.models import (
    DisruptionMitigationRequest,
    ImasExportRequest,
    LawsonSweepRequest,
    MitigationMode,
    PlasmaSimulationRequest,
    ReactorPresetId,
)
from app.physics import (
    bosch_hale_dt_reactivity,
    compute_greenwald_limit,
    compute_ipb98_tau_e,
    compute_lawson_sweep,
    compute_safety_factor_q95,
    export_imas_discharge,
    generate_miller_flux_contours,
    lawson_triple_product_for_q,
    mitigate_disruption,
    simulate_plasma,
)

client = TestClient(app)


# ---------------------------------------------------------------------------
# 1. Bosch-Hale (1992) D-T Fusion Reactivity Tests
# ---------------------------------------------------------------------------


def test_bosch_hale_10kev_literature_value():
    sv = bosch_hale_dt_reactivity(10.0)
    # Bosch-Hale (1992) table at 10 keV: ~1.136e-22 m^3/s
    assert 1.05e-22 < sv < 1.22e-22


def test_bosch_hale_20kev_literature_value():
    sv = bosch_hale_dt_reactivity(20.0)
    # Bosch-Hale (1992) table at 20 keV: ~4.24e-22 m^3/s
    assert 4.0e-22 < sv < 4.5e-22


def test_bosch_hale_increases_from_1_to_50_kev():
    vals = [bosch_hale_dt_reactivity(t) for t in [1.0, 2.0, 5.0, 10.0, 15.0, 20.0, 35.0, 50.0]]
    assert all(vals[i] < vals[i + 1] for i in range(len(vals) - 1))


def test_bosch_hale_peaks_around_64_kev():
    sv_40 = bosch_hale_dt_reactivity(40.0)
    sv_64 = bosch_hale_dt_reactivity(64.0)
    sv_95 = bosch_hale_dt_reactivity(95.0)
    assert sv_64 > sv_40
    assert sv_64 > sv_95


def test_bosch_hale_reactivity_per_t2_peaks_near_14_to_16_kev():
    temps = [float(t) for t in range(4, 41)]
    ratios = [(t, bosch_hale_dt_reactivity(t) / (t * t)) for t in temps]
    best_t, _ = max(ratios, key=lambda pair: pair[1])
    assert 13.0 <= best_t <= 16.0


def test_bosch_hale_clamps_extreme_temperatures():
    assert bosch_hale_dt_reactivity(-5.0) == bosch_hale_dt_reactivity(0.2)
    assert bosch_hale_dt_reactivity(250.0) == bosch_hale_dt_reactivity(100.0)
    assert bosch_hale_dt_reactivity(0.2) > 0.0


# ---------------------------------------------------------------------------
# 2. Lawson Triple Product & Bremsstrahlung Tests
# ---------------------------------------------------------------------------


def test_lawson_ordering_q1_less_than_q10_less_than_ignition():
    for t in [10.0, 15.0, 20.0, 30.0]:
        q1 = lawson_triple_product_for_q(t, 1.0, 1.65)
        q10 = lawson_triple_product_for_q(t, 10.0, 1.65)
        ign = lawson_triple_product_for_q(t, None, 1.65)
        assert q1 < q10 < ign


def test_lawson_ignition_minimum_near_3e21():
    ign_15 = lawson_triple_product_for_q(15.0, None, 1.65)
    assert 2.5e21 < ign_15 < 3.8e21


def test_lawson_zeff_bremsstrahlung_increases_threshold():
    clean = lawson_triple_product_for_q(15.0, None, 1.0)
    dirty = lawson_triple_product_for_q(15.0, None, 2.8)
    assert dirty > clean


def test_lawson_low_temperature_bremsstrahlung_barrier():
    # Below ~4.4 keV radiation exceeds alpha heating -> ignition unreachable (capped at 1e24)
    assert lawson_triple_product_for_q(2.5, None, 1.65) >= 1.0e23


def test_lawson_sweep_structure_and_optimal_temp():
    sw = compute_lawson_sweep(LawsonSweepRequest(t_min_kev=3.0, t_max_kev=60.0, points=36, z_eff=1.65))
    assert len(sw.curve) == 36
    assert 13.0 <= sw.optimal_ignition_temp_kev <= 18.0
    assert 2.5e21 < sw.min_ignition_triple_product < 3.8e21
    assert len(sw.benchmarks) == 4
    ids = {b.id for b in sw.benchmarks}
    assert ids == {"JET_DTE2", "SPARC_HF", "ITER_Q10", "DEMO_IGNITION"}


def test_lawson_sweep_monotonic_temperatures():
    sw = compute_lawson_sweep(LawsonSweepRequest(t_min_kev=4.0, t_max_kev=50.0, points=20))
    temps = [pt.temp_kev for pt in sw.curve]
    assert all(temps[i] < temps[i + 1] for i in range(len(temps) - 1))


# ---------------------------------------------------------------------------
# 3. IPB98(y,2) Confinement Scaling, q95 & Greenwald Limit Tests
# ---------------------------------------------------------------------------


def test_ipb98_positive_scaling_with_current_and_field():
    base = compute_ipb98_tau_e(15.0, 5.3, 1.0, 100.0, 6.2, 2.0, 1.7, 1.0)
    higher_ip = compute_ipb98_tau_e(18.0, 5.3, 1.0, 100.0, 6.2, 2.0, 1.7, 1.0)
    higher_bt = compute_ipb98_tau_e(15.0, 7.0, 1.0, 100.0, 6.2, 2.0, 1.7, 1.0)
    assert higher_ip > base
    assert higher_bt > base


def test_ipb98_power_degradation_scaling():
    low_p = compute_ipb98_tau_e(15.0, 5.3, 1.0, 50.0, 6.2, 2.0, 1.7, 1.0)
    high_p = compute_ipb98_tau_e(15.0, 5.3, 1.0, 150.0, 6.2, 2.0, 1.7, 1.0)
    assert high_p < low_p
    expected_ratio = (150.0 / 50.0) ** -0.69
    assert math.isclose(high_p / low_p, expected_ratio, rel_tol=1e-6)


def test_ipb98_linear_with_h98_factor():
    t1 = compute_ipb98_tau_e(15.0, 5.3, 1.0, 100.0, 6.2, 2.0, 1.7, 1.0)
    t12 = compute_ipb98_tau_e(15.0, 5.3, 1.0, 100.0, 6.2, 2.0, 1.7, 1.2)
    assert math.isclose(t12 / t1, 1.2, rel_tol=1e-6)


def test_safety_factor_q95_iter_baseline_near_3():
    q95 = compute_safety_factor_q95(6.2, 2.0, 1.7, 0.33, 5.3, 15.0)
    assert 2.95 <= q95 <= 3.05


def test_safety_factor_q95_scales_with_bt_and_inversely_with_ip():
    q_base = compute_safety_factor_q95(6.2, 2.0, 1.7, 0.33, 5.3, 15.0)
    q_2bt = compute_safety_factor_q95(6.2, 2.0, 1.7, 0.33, 10.6, 15.0)
    q_2ip = compute_safety_factor_q95(6.2, 2.0, 1.7, 0.33, 5.3, 30.0)
    assert math.isclose(q_2bt / q_base, 2.0, rel_tol=1e-6)
    assert math.isclose(q_2ip / q_base, 0.5, rel_tol=1e-6)


def test_greenwald_limit_exact_formula():
    ng = compute_greenwald_limit(15.0, 2.0)
    assert math.isclose(ng, 15.0 / (math.pi * 4.0), rel_tol=1e-9)


def test_greenwald_limit_sparc_compact_high_density():
    ng_sparc = compute_greenwald_limit(8.7, 0.57)
    assert ng_sparc > 8.0  # Compact radius enables very high density limit


# ---------------------------------------------------------------------------
# 4. Miller Equilibrium Flux Contours Tests
# ---------------------------------------------------------------------------


def test_miller_flux_contours_five_nested_surfaces():
    contours = generate_miller_flux_contours(6.2, 2.0, 1.7, 0.33)
    assert len(contours) == 5
    assert [c.rho for c in contours] == [0.2, 0.4, 0.6, 0.8, 1.0]
    for c in contours:
        assert len(c.points) == 49
        assert c.points[0] == c.points[-1]


def test_miller_separatrix_has_lower_x_point_extension():
    contours = generate_miller_flux_contours(6.2, 2.0, 1.7, 0.33)
    sep = contours[-1]
    max_z = max(pt[1] for pt in sep.points)
    min_z = min(pt[1] for pt in sep.points)
    # Lower X-point pulls min_z deeper than max_z
    assert abs(min_z) > max_z


# ---------------------------------------------------------------------------
# 5. Full Preset Plasma Simulation Tests
# ---------------------------------------------------------------------------


def test_preset_iter_q10_burning_plasma():
    res = simulate_plasma(PlasmaSimulationRequest(preset=ReactorPresetId.ITER_Q10))
    assert res.reactor_label.startswith("ITER Q=10")
    assert 450.0 <= res.fusion_power_mw <= 680.0
    assert res.energy_gain_q >= 10.0
    assert res.ignition_regime == "BURNING_PLASMA"
    assert 2.9 <= res.safety_factor_q95 <= 3.1
    assert res.greenwald_fraction < 0.90
    assert res.mhd_stability_status == "STABLE"
    assert res.divertor_heat_load_mw_m2 < res.divertor_limit_mw_m2


def test_preset_sparc_compact_high_field_q_over_10():
    res = simulate_plasma(PlasmaSimulationRequest(preset=ReactorPresetId.SPARC_HF))
    assert 110.0 <= res.fusion_power_mw <= 200.0
    assert res.energy_gain_q >= 10.0
    assert res.plasma_volume_m3 < 30.0
    assert res.greenwald_fraction < 0.50
    assert res.mhd_stability_status == "STABLE"


def test_preset_jet_dte2_sub_breakeven():
    res = simulate_plasma(PlasmaSimulationRequest(preset=ReactorPresetId.JET_DTE2))
    assert res.energy_gain_q < 1.0
    assert res.ignition_regime == "SUB_BREAKEVEN"
    assert res.fusion_power_mw < 25.0


def test_preset_demo_reaches_ignition_regime():
    res = simulate_plasma(PlasmaSimulationRequest(preset=ReactorPresetId.DEMO_IGNITION))
    assert res.energy_gain_q >= 25.0
    assert res.ignition_regime == "IGNITION"
    assert res.fusion_power_mw > 1000.0
    assert res.tau_e_ipb98_s > 3.0


def test_preset_iter_mhd_fault_triggers_disruption_imminent():
    res = simulate_plasma(PlasmaSimulationRequest(preset=ReactorPresetId.ITER_MHD_FAULT))
    assert res.greenwald_fraction > 1.0
    assert res.safety_factor_q95 < 2.3
    assert res.normalized_beta_n > 3.0
    assert res.mhd_stability_status == "DISRUPTION_IMMINENT"
    assert res.disruption_risk_score >= 85.0
    assert res.kink_wobble_amplitude > 0.70


def test_preset_override_enables_mitigation_on_mhd_fault():
    unmit = simulate_plasma(PlasmaSimulationRequest(preset=ReactorPresetId.ITER_MHD_FAULT))
    mit = simulate_plasma(
        PlasmaSimulationRequest(
            preset=ReactorPresetId.ITER_MHD_FAULT,
            mitigation_mode=MitigationMode.HYBRID_AI_MGI,
        )
    )
    assert mit.disruption_risk_score < unmit.disruption_risk_score * 0.5
    assert mit.kink_wobble_amplitude < unmit.kink_wobble_amplitude * 0.25
    assert mit.divertor_heat_load_mw_m2 < unmit.divertor_heat_load_mw_m2 * 0.5


def test_alpha_power_is_20_percent_of_fusion_power():
    res = simulate_plasma(PlasmaSimulationRequest(preset=ReactorPresetId.ITER_Q10))
    ratio = res.alpha_power_mw / res.fusion_power_mw
    assert math.isclose(ratio, 3.52 / 17.59, rel_tol=1e-3)


def test_radial_profile_decreases_from_core_to_edge():
    res = simulate_plasma(PlasmaSimulationRequest(preset=ReactorPresetId.ITER_Q10))
    assert len(res.radial_profile) >= 10
    assert res.radial_profile[0].temp_kev > res.radial_profile[-1].temp_kev
    assert res.radial_profile[0].density_1e20 > res.radial_profile[-1].density_1e20
    assert res.radial_profile[0].pressure_kpa > res.radial_profile[-1].pressure_kpa


def test_higher_density_increases_fusion_power_quadratically():
    low_n = simulate_plasma(PlasmaSimulationRequest(electron_density_1e20=0.6))
    high_n = simulate_plasma(PlasmaSimulationRequest(electron_density_1e20=1.2))
    assert math.isclose(high_n.fusion_power_mw / low_n.fusion_power_mw, 4.0, rel_tol=1e-2)


def test_higher_zeff_dilutes_fusion_power_and_increases_bremsstrahlung():
    pure = simulate_plasma(PlasmaSimulationRequest(z_eff=1.1))
    impure = simulate_plasma(PlasmaSimulationRequest(z_eff=2.8))
    assert impure.fusion_power_mw < pure.fusion_power_mw
    assert impure.bremsstrahlung_mw > pure.bremsstrahlung_mw


def test_energy_gain_regime_classification_boundaries():
    # Low temp -> SUB_BREAKEVEN
    r_sub = simulate_plasma(PlasmaSimulationRequest(core_temp_kev=5.0, aux_heating_mw=100.0))
    assert r_sub.ignition_regime == "SUB_BREAKEVEN"
    # High temp & low aux -> IGNITION
    r_ign = simulate_plasma(PlasmaSimulationRequest(core_temp_kev=26.0, aux_heating_mw=15.0))
    assert r_ign.ignition_regime == "IGNITION"


# ---------------------------------------------------------------------------
# 6. MHD Disruption Mitigation Tests
# ---------------------------------------------------------------------------


def test_mitigation_none_yields_zero_reduction():
    res = mitigate_disruption(
        DisruptionMitigationRequest(
            plasma=PlasmaSimulationRequest(
                preset=ReactorPresetId.ITER_MHD_FAULT,
                mitigation_mode=MitigationMode.NONE,
            )
        )
    )
    assert res.risk_reduction_pct == 0.0
    assert res.kink_suppression_pct == 0.0
    assert res.baseline_risk_score == res.mitigated_risk_score


def test_magnetic_feedback_suppresses_kink_and_raises_troyon_limit():
    res = mitigate_disruption(
        DisruptionMitigationRequest(
            plasma=PlasmaSimulationRequest(
                preset=ReactorPresetId.ITER_MHD_FAULT,
                mitigation_mode=MitigationMode.MAGNETIC_FEEDBACK,
            ),
            saddle_coil_current_ka=60.0,
        )
    )
    assert res.effective_troyon_limit >= 3.45
    assert res.kink_suppression_pct >= 70.0
    assert res.mitigated_kink_wobble < res.baseline_kink_wobble * 0.3


def test_mgi_shattered_pellet_slashes_divertor_heat_and_runaways():
    res = mitigate_disruption(
        DisruptionMitigationRequest(
            plasma=PlasmaSimulationRequest(
                preset=ReactorPresetId.ITER_MHD_FAULT,
                mitigation_mode=MitigationMode.MGI_SHATTERED_PELLET,
            ),
            mgi_neon_kpa_m3=6.5,
        )
    )
    assert res.radiated_energy_fraction >= 0.80
    assert res.mitigated_divertor_heat_mw_m2 < res.baseline_divertor_heat_mw_m2 * 0.3
    assert res.runaway_suppression_pct >= 55.0


def test_hybrid_ai_mgi_achieves_strongest_protection():
    fault_base = PlasmaSimulationRequest(preset=ReactorPresetId.ITER_MHD_FAULT)
    mag = mitigate_disruption(
        DisruptionMitigationRequest(
            plasma=fault_base.model_copy(update={"mitigation_mode": MitigationMode.MAGNETIC_FEEDBACK}),
            mgi_neon_kpa_m3=6.0,
            saddle_coil_current_ka=60.0,
        )
    )
    mgi = mitigate_disruption(
        DisruptionMitigationRequest(
            plasma=fault_base.model_copy(update={"mitigation_mode": MitigationMode.MGI_SHATTERED_PELLET}),
            mgi_neon_kpa_m3=6.0,
            saddle_coil_current_ka=60.0,
        )
    )
    hyb = mitigate_disruption(
        DisruptionMitigationRequest(
            plasma=fault_base.model_copy(update={"mitigation_mode": MitigationMode.HYBRID_AI_MGI}),
            mgi_neon_kpa_m3=6.0,
            saddle_coil_current_ka=60.0,
        )
    )
    assert hyb.mitigated_risk_score < mag.mitigated_risk_score
    assert hyb.mitigated_risk_score < mgi.mitigated_risk_score
    assert hyb.mitigated_halo_force_mn < hyb.unmitigated_halo_force_mn * 0.4


def test_faster_ai_trigger_latency_improves_mitigation():
    fault_hyb = PlasmaSimulationRequest(
        preset=ReactorPresetId.ITER_MHD_FAULT,
        mitigation_mode=MitigationMode.HYBRID_AI_MGI,
    )
    fast = mitigate_disruption(DisruptionMitigationRequest(plasma=fault_hyb, response_latency_ms=5.0))
    slow = mitigate_disruption(DisruptionMitigationRequest(plasma=fault_hyb, response_latency_ms=45.0))
    assert fast.risk_reduction_pct > slow.risk_reduction_pct
    assert fast.mitigated_divertor_heat_mw_m2 < slow.mitigated_divertor_heat_mw_m2


def test_mitigation_timeline_has_11_chronological_points():
    res = mitigate_disruption(DisruptionMitigationRequest())
    assert len(res.timeline) == 11
    assert res.timeline[0].time_ms == 0.0
    assert res.timeline[-1].time_ms == 50.0
    assert all(res.timeline[i].time_ms < res.timeline[i + 1].time_ms for i in range(10))


def test_mitigation_protected_verdict_on_iter_q10_hybrid():
    res = mitigate_disruption(
        DisruptionMitigationRequest(
            plasma=PlasmaSimulationRequest(preset=ReactorPresetId.ITER_Q10, mitigation_mode=MitigationMode.HYBRID_AI_MGI),
            mgi_neon_kpa_m3=5.0,
            saddle_coil_current_ka=50.0,
        )
    )
    assert res.vessel_integrity_verdict == "PROTECTED"


# ---------------------------------------------------------------------------
# 7. IMAS IDS Export Tests
# ---------------------------------------------------------------------------


def test_imas_export_deterministic_sha256():
    req = ImasExportRequest(shot_number=134173, run_id=1, plasma=PlasmaSimulationRequest(preset=ReactorPresetId.ITER_Q10))
    ex1 = export_imas_discharge(req)
    ex2 = export_imas_discharge(req)
    assert ex1.discharge_sha256 == ex2.discharge_sha256
    assert len(ex1.discharge_sha256) == 64
    assert ex1.imas_version == "3.41.0"


def test_imas_export_changes_hash_when_shot_changes():
    ex1 = export_imas_discharge(ImasExportRequest(shot_number=134173))
    ex2 = export_imas_discharge(ImasExportRequest(shot_number=134174))
    assert ex1.discharge_sha256 != ex2.discharge_sha256


def test_imas_export_contains_required_ids_sections():
    ex = export_imas_discharge(ImasExportRequest(plasma=PlasmaSimulationRequest(preset=ReactorPresetId.SPARC_HF)))
    payload = ex.ids_payload
    assert set(payload.keys()) == {
        "ids_properties",
        "equilibrium",
        "core_profiles",
        "summary",
        "mhd_disruption_mitigation",
    }
    assert payload["equilibrium"]["vacuum_toroidal_field"]["b0_t"] == 12.2
    assert payload["summary"]["energy_gain_q"] >= 10.0


# ---------------------------------------------------------------------------
# 8. FastAPI TestClient Integration Tests (All 5 Endpoints + Validation)
# ---------------------------------------------------------------------------


def test_api_health_endpoint():
    resp = client.get("/api/v1/health")
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "ok"
    assert body["service"] == "aurora-fusion-tokamak-physics"
    assert body["version"] == "3.0.0"
    assert len(body["physics_models"]) >= 6
    assert "ITER_Q10" in body["presets_available"]
    assert "SPARC_HF" in body["presets_available"]


@pytest.mark.parametrize("preset", ["ITER_Q10", "SPARC_HF", "JET_DTE2", "DEMO_IGNITION", "ITER_MHD_FAULT"])
def test_api_simulate_plasma_all_presets(preset: str):
    resp = client.post("/api/v1/simulate-plasma", json={"preset": preset})
    assert resp.status_code == 200
    data = resp.json()
    assert data["fusion_power_mw"] > 0.0
    assert data["tau_e_ipb98_s"] > 0.0
    assert data["safety_factor_q95"] > 1.0
    assert len(data["flux_contours"]) == 5
    assert len(data["radial_profile"]) >= 10


def test_api_simulate_plasma_default_payload():
    resp = client.post("/api/v1/simulate-plasma", json={})
    assert resp.status_code == 200
    data = resp.json()
    assert data["energy_gain_q"] >= 10.0
    assert data["reactor_label"] == "Custom Tokamak Discharge"


def test_api_simulate_plasma_custom_parameters():
    resp = client.post(
        "/api/v1/simulate-plasma",
        json={
            "major_radius_m": 5.5,
            "minor_radius_m": 1.8,
            "toroidal_field_t": 7.5,
            "plasma_current_ma": 14.0,
            "electron_density_1e20": 1.1,
            "core_temp_kev": 21.0,
            "aux_heating_mw": 40.0,
            "mitigation_mode": "MAGNETIC_FEEDBACK",
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["energy_gain_q"] > 12.0
    assert data["troyon_limit_beta_n"] > 3.0


@pytest.mark.parametrize(
    "bad_payload",
    [
        {"major_radius_m": 0.2},
        {"major_radius_m": 50.0},
        {"minor_radius_m": 0.05},
        {"toroidal_field_t": 0.5},
        {"plasma_current_ma": 99.0},
        {"electron_density_1e20": 0.0},
        {"core_temp_kev": 150.0},
        {"aux_heating_mw": -10.0},
        {"h98_factor": 5.0},
        {"z_eff": 10.0},
        {"mitigation_mode": "INVALID_MODE"},
        {"preset": "UNKNOWN_REACTOR"},
    ],
)
def test_api_simulate_plasma_rejects_invalid_inputs(bad_payload: dict):
    resp = client.post("/api/v1/simulate-plasma", json=bad_payload)
    assert resp.status_code == 422


def test_api_lawson_sweep_default():
    resp = client.post("/api/v1/lawson-sweep", json={})
    assert resp.status_code == 200
    data = resp.json()
    assert len(data["curve"]) == 36
    assert len(data["benchmarks"]) == 4
    assert 13.0 <= data["optimal_ignition_temp_kev"] <= 18.0


def test_api_lawson_sweep_custom_points_and_zeff():
    resp = client.post("/api/v1/lawson-sweep", json={"t_min_kev": 5.0, "t_max_kev": 45.0, "points": 24, "z_eff": 2.2})
    assert resp.status_code == 200
    data = resp.json()
    assert len(data["curve"]) == 24
    assert data["z_eff"] == 2.2


def test_api_lawson_sweep_rejects_out_of_range_points():
    resp = client.post("/api/v1/lawson-sweep", json={"points": 2})
    assert resp.status_code == 422


@pytest.mark.parametrize(
    "mode",
    ["NONE", "MAGNETIC_FEEDBACK", "MGI_SHATTERED_PELLET", "HYBRID_AI_MGI"],
)
def test_api_mitigate_disruption_all_modes(mode: str):
    resp = client.post(
        "/api/v1/mitigate-disruption",
        json={
            "plasma": {"preset": "ITER_MHD_FAULT", "mitigation_mode": mode},
            "mgi_neon_kpa_m3": 6.0,
            "saddle_coil_current_ka": 55.0,
            "response_latency_ms": 8.0,
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["mitigation_mode"] == mode
    assert len(data["timeline"]) == 11
    if mode == "NONE":
        assert data["risk_reduction_pct"] == 0.0
    else:
        assert data["risk_reduction_pct"] > 10.0


def test_api_mitigate_disruption_rejects_invalid_latency():
    resp = client.post("/api/v1/mitigate-disruption", json={"response_latency_ms": 500.0})
    assert resp.status_code == 422


def test_api_export_imas_endpoint():
    resp = client.post(
        "/api/v1/export-imas",
        json={
            "shot_number": 204810,
            "run_id": 3,
            "plasma": {"preset": "ITER_Q10"},
            "mgi_neon_kpa_m3": 5.0,
            "saddle_coil_current_ka": 48.0,
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["shot_number"] == 204810
    assert data["run_id"] == 3
    assert data["imas_version"] == "3.41.0"
    assert len(data["discharge_sha256"]) == 64
    assert data["ids_payload"]["summary"]["energy_gain_q"] >= 10.0


def test_api_export_imas_rejects_zero_shot():
    resp = client.post("/api/v1/export-imas", json={"shot_number": 0})
    assert resp.status_code == 422


# ---------------------------------------------------------------------------
# 9. Shared tests/golden_vectors.json Cross-Language Parity & SplitMix32
# ---------------------------------------------------------------------------

import json
from pathlib import Path
from app.splitmix32 import SplitMix32

_GOLDEN_PATH = Path(__file__).resolve().parents[3] / "tests" / "golden_vectors.json"
_GOLDEN = json.loads(_GOLDEN_PATH.read_text(encoding="utf-8"))


@pytest.mark.parametrize("row", _GOLDEN["boschHale"])
def test_golden_bosch_hale_reactivity_parity(row: dict):
    sv = bosch_hale_dt_reactivity(row["tempKev"])
    assert math.isclose(sv, row["reactivityM3S"], rel_tol=1e-5)


@pytest.mark.parametrize("row", _GOLDEN["lawson"])
def test_golden_lawson_triple_product_parity(row: dict):
    q1 = lawson_triple_product_for_q(row["tempKev"], 1.0, row["zEff"])
    q10 = lawson_triple_product_for_q(row["tempKev"], 10.0, row["zEff"])
    ign = lawson_triple_product_for_q(row["tempKev"], None, row["zEff"])
    assert math.isclose(q1, row["q1"], rel_tol=1e-3)
    assert math.isclose(q10, row["q10"], rel_tol=1e-3)
    assert math.isclose(ign, row["ignition"], rel_tol=1e-3)


@pytest.mark.parametrize("preset_name,expected", list(_GOLDEN["presets"].items()))
def test_golden_preset_full_physics_parity(preset_name: str, expected: dict):
    res = simulate_plasma(PlasmaSimulationRequest(preset=ReactorPresetId(preset_name)))
    assert math.isclose(res.plasma_volume_m3, expected["plasmaVolumeM3"], rel_tol=1e-4)
    assert math.isclose(res.fusion_power_mw, expected["fusionPowerMw"], rel_tol=1e-4)
    assert math.isclose(res.alpha_power_mw, expected["alphaPowerMw"], rel_tol=1e-4)
    assert math.isclose(res.bremsstrahlung_mw, expected["bremsstrahlungMw"], rel_tol=1e-4)
    assert math.isclose(res.energy_gain_q, expected["energyGainQ"], rel_tol=1e-4)
    assert res.ignition_regime == expected["ignitionRegime"]
    assert math.isclose(res.tau_e_ipb98_s, expected["tauEIpb98S"], rel_tol=1e-4)
    assert math.isclose(res.lawson_triple_product_kev_s_m3, expected["lawsonTripleProductKevSM3"], rel_tol=1e-3)
    assert math.isclose(res.safety_factor_q95, expected["safetyFactorQ95"], rel_tol=1e-4)
    assert math.isclose(res.greenwald_limit_1e20, expected["greenwaldLimit1e20"], rel_tol=1e-4)
    assert math.isclose(res.greenwald_fraction, expected["greenwaldFraction"], rel_tol=1e-4)
    assert math.isclose(res.normalized_beta_n, expected["normalizedBetaN"], rel_tol=1e-4)
    assert math.isclose(res.troyon_limit_beta_n, expected["troyonLimitBetaN"], rel_tol=1e-4)
    assert math.isclose(res.divertor_heat_load_mw_m2, expected["divertorHeatLoadMwM2"], rel_tol=1e-4)
    assert math.isclose(res.disruption_risk_score, expected["disruptionRiskScore"], rel_tol=1e-4)
    assert res.mhd_stability_status == expected["mhdStabilityStatus"]


@pytest.mark.parametrize("case", _GOLDEN["mitigationCases"])
def test_golden_mhd_mitigation_and_halo_reduction(case: dict):
    res = mitigate_disruption(
        DisruptionMitigationRequest(
            plasma=PlasmaSimulationRequest(
                preset=ReactorPresetId(case["preset"]),
                mitigation_mode=MitigationMode(case["mitigationMode"]),
            ),
            mgi_neon_kpa_m3=case["mgiNeonKpaM3"],
            saddle_coil_current_ka=case["saddleCoilCurrentKa"],
            response_latency_ms=case["responseLatencyMs"],
        )
    )
    assert math.isclose(res.mitigated_risk_score, case["mitigatedRiskScore"], rel_tol=1e-4)
    assert math.isclose(res.mitigated_divertor_heat_mw_m2, case["mitigatedDivertorHeatMwM2"], rel_tol=1e-4)
    assert math.isclose(res.mitigated_halo_force_mn, case["mitigatedHaloForceMn"], rel_tol=1e-4)
    assert res.vessel_integrity_verdict == case["vesselIntegrityVerdict"]
    if case["mitigationMode"] in ("MGI_SHATTERED_PELLET", "HYBRID_AI_MGI"):
        halo_red = (res.unmitigated_halo_force_mn - res.mitigated_halo_force_mn) / res.unmitigated_halo_force_mn
        heat_red = (res.baseline_divertor_heat_mw_m2 - res.mitigated_divertor_heat_mw_m2) / res.baseline_divertor_heat_mw_m2
        assert halo_red >= 0.45
        assert heat_red >= 0.45


@pytest.mark.parametrize("row", _GOLDEN["imasChecksums"])
def test_golden_imas_sha256_checksum_parity(row: dict):
    ex = export_imas_discharge(
        ImasExportRequest(
            shot_number=row["shotNumber"],
            run_id=row["runId"],
            plasma=PlasmaSimulationRequest(preset=ReactorPresetId(row["preset"])),
            mgi_neon_kpa_m3=row["mgiNeonKpaM3"],
            saddle_coil_current_ka=row["saddleCoilCurrentKa"],
        )
    )
    assert ex.discharge_sha256 == row["dischargeSha256"]


def test_golden_splitmix32_cross_runtime_parity():
    expected = _GOLDEN["splitmix32"]
    digest = SplitMix32.compute_parity_digest(expected["seed"], expected["count"])
    assert digest.first5_uint32 == expected["first5_uint32"]
    assert digest.last5_uint32 == expected["last5_uint32"]
    assert digest.checksum_xor == expected["checksum_xor"]
    assert digest.sha256_le_hex == expected["sha256_le_hex"]

