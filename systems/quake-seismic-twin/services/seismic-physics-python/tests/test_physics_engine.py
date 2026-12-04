"""Unit and physical invariant tests for QuakeSeismic v3.0 physics engine."""

from __future__ import annotations

import math
import xml.etree.ElementTree as ET

import pytest

from app.physics import (
    ATTENUATION_DISTANCES_KM,
    classify_nehrp_soil,
    compute_building_isolation,
    compute_early_warning,
    compute_gmpe_site,
    compute_moment_magnitude,
    export_quakeml_and_shakemap,
    simulate_rupture,
)
from app.schemas import (
    BuildingIsolationRequest,
    EarlyWarningRequest,
    ExportQuakeMLRequest,
    RuptureRequest,
)


# ---------------------------------------------------------------------------
# 1. Hanks & Kanamori Moment Magnitude & Rupture Source Physics
# ---------------------------------------------------------------------------
def test_hanks_kanamori_exact_moment_magnitude_formula() -> None:
    area_km2, m0_nm, m0_dyn_cm, mw = compute_moment_magnitude(65.0, 18.0, 2.8, 32.0)
    expected_area_m2 = 65_000.0 * 18_000.0
    expected_m0_nm = 32e9 * expected_area_m2 * 2.8
    expected_m0_dyn = expected_m0_nm * 1e7
    expected_mw = (2.0 / 3.0) * math.log10(expected_m0_dyn) - 10.7

    assert area_km2 == pytest.approx(1170.0)
    assert m0_nm == pytest.approx(expected_m0_nm, rel=1e-9)
    assert m0_dyn_cm == pytest.approx(expected_m0_dyn, rel=1e-9)
    assert mw == pytest.approx(expected_mw, rel=1e-9)
    assert 7.25 < mw < 7.38


def test_moment_magnitude_scales_by_two_thirds_decade_per_10x_slip() -> None:
    _, _, _, mw_1 = compute_moment_magnitude(50.0, 15.0, 1.0, 30.0)
    _, _, _, mw_10 = compute_moment_magnitude(50.0, 15.0, 10.0, 30.0)
    assert (mw_10 - mw_1) == pytest.approx(2.0 / 3.0, abs=1e-9)


def test_moment_magnitude_scales_monotonically_with_fault_dimensions() -> None:
    _, _, _, mw_small = compute_moment_magnitude(20.0, 10.0, 0.8, 30.0)
    _, _, _, mw_mid = compute_moment_magnitude(65.0, 18.0, 2.8, 32.0)
    _, _, _, mw_mega = compute_moment_magnitude(350.0, 95.0, 16.0, 38.0)
    assert mw_small < mw_mid < mw_mega
    assert mw_mega > 8.6


def test_radiated_energy_increases_by_31_6x_per_unit_magnitude() -> None:
    res_a = simulate_rupture(RuptureRequest(fault_length_km=20.0, fault_width_km=10.0, average_slip_m=0.8))
    res_b = simulate_rupture(RuptureRequest(fault_length_km=200.0, fault_width_km=50.0, average_slip_m=6.0))
    dm = res_b.moment_magnitude - res_a.moment_magnitude
    ratio = res_b.radiated_energy_j / res_a.radiated_energy_j
    assert ratio == pytest.approx(10.0 ** (1.5 * dm), rel=0.05)


def test_rupture_duration_matches_fault_length_over_rupture_speed() -> None:
    req = RuptureRequest(fault_length_km=84.0, vs_km_s=3.5)
    res = simulate_rupture(req)
    assert res.rupture_duration_s == pytest.approx(84.0 / (0.8 * 3.5), abs=0.02)


def test_stress_drop_positive_and_increases_with_slip() -> None:
    low = simulate_rupture(RuptureRequest(average_slip_m=1.0))
    high = simulate_rupture(RuptureRequest(average_slip_m=5.0))
    assert low.stress_drop_mpa > 0
    assert high.stress_drop_mpa == pytest.approx(low.stress_drop_mpa * 5.0, rel=1e-2)


@pytest.mark.parametrize(
    ("vs30", "expected_prefix"),
    [
        (1600.0, "NEHRP A"),
        (800.0, "NEHRP B"),
        (450.0, "NEHRP C"),
        (260.0, "NEHRP D"),
        (140.0, "NEHRP E"),
    ],
)
def test_nehrp_soil_classification(vs30: float, expected_prefix: str) -> None:
    assert classify_nehrp_soil(vs30).startswith(expected_prefix)


# ---------------------------------------------------------------------------
# 2. GMPE Attenuation, Vs30 Basin Amplification & MMI ShakeMap
# ---------------------------------------------------------------------------
def test_gmpe_attenuation_strictly_decreases_with_distance() -> None:
    res = simulate_rupture(RuptureRequest())
    assert len(res.attenuation_profile) == len(ATTENUATION_DISTANCES_KM)
    pgas = [pt.pga_g for pt in res.attenuation_profile]
    pgvs = [pt.pgv_cm_s for pt in res.attenuation_profile]
    mmis = [pt.mmi for pt in res.attenuation_profile]
    assert all(pgas[i] > pgas[i + 1] for i in range(len(pgas) - 1))
    assert all(pgvs[i] > pgvs[i + 1] for i in range(len(pgvs) - 1))
    assert all(mmis[i] >= mmis[i + 1] for i in range(len(mmis) - 1))


def test_soft_soil_basin_amplifies_pga_and_pgv_over_rock() -> None:
    soft = compute_gmpe_site(7.2, 35.0, 12.0, 220.0, "strike_slip")
    rock = compute_gmpe_site(7.2, 35.0, 12.0, 760.0, "strike_slip")
    hard_rock = compute_gmpe_site(7.2, 35.0, 12.0, 1150.0, "strike_slip")
    assert float(soft["site_amplification_factor"]) > 1.35
    assert float(rock["site_amplification_factor"]) == pytest.approx(1.0, abs=1e-6)
    assert float(hard_rock["site_amplification_factor"]) < 1.0
    assert float(soft["pga_g"]) > float(rock["pga_g"]) > float(hard_rock["pga_g"])
    assert float(soft["pgv_cm_s"]) > float(rock["pgv_cm_s"])


def test_reverse_fault_produces_higher_pga_than_strike_slip_and_normal() -> None:
    rev = compute_gmpe_site(7.0, 30.0, 12.0, 360.0, "reverse")
    ss = compute_gmpe_site(7.0, 30.0, 12.0, 360.0, "strike_slip")
    norm = compute_gmpe_site(7.0, 30.0, 12.0, 360.0, "normal")
    assert float(rev["pga_g"]) > float(ss["pga_g"]) > float(norm["pga_g"])


def test_deeper_hypocenter_reduces_near_field_pga() -> None:
    shallow = compute_gmpe_site(7.0, 10.0, 5.0, 360.0, "strike_slip")
    deep = compute_gmpe_site(7.0, 10.0, 55.0, 360.0, "strike_slip")
    assert float(shallow["pga_g"]) > float(deep["pga_g"]) * 2.0


def test_mmi_bounded_between_one_and_ten_with_valid_roman() -> None:
    weak = compute_gmpe_site(4.2, 240.0, 40.0, 1100.0, "normal")
    extreme = compute_gmpe_site(9.1, 5.0, 8.0, 160.0, "reverse")
    assert 1.0 <= float(weak["mmi"]) <= 10.0
    assert 1.0 <= float(extreme["mmi"]) <= 10.0
    assert weak["mmi_roman"] in {"I", "II", "III"}
    assert extreme["mmi_roman"] in {"IX", "X"}


def test_nonlinear_soil_damping_reduces_amplification_under_extreme_rock_pga() -> None:
    moderate = compute_gmpe_site(6.0, 60.0, 12.0, 200.0, "strike_slip")
    intense = compute_gmpe_site(8.5, 8.0, 8.0, 200.0, "reverse")
    assert float(intense["site_amplification_factor"]) < float(moderate["site_amplification_factor"])


# ---------------------------------------------------------------------------
# 3. P-Wave / S-Wave Arrival Physics & Earthquake Early Warning (EEW)
# ---------------------------------------------------------------------------
def test_p_and_s_wave_arrival_exact_kinematics() -> None:
    req = EarlyWarningRequest(
        epicentral_distance_km=40.0,
        focal_depth_km=30.0,
        vp_km_s=6.0,
        vs_km_s=3.5,
        detection_latency_s=2.5,
    )
    res = compute_early_warning(req)
    assert res.hypocentral_distance_km == pytest.approx(50.0, abs=0.01)
    assert res.p_arrival_s == pytest.approx(50.0 / 6.0, abs=0.02)
    assert res.s_arrival_s == pytest.approx(50.0 / 3.5, abs=0.02)
    expected_sp = 50.0 * ((1.0 / 3.5) - (1.0 / 6.0))
    assert res.sp_interval_s == pytest.approx(expected_sp, abs=0.02)
    assert res.net_warning_lead_s == pytest.approx(expected_sp - 2.5, abs=0.02)
    assert res.p_arrival_s < res.s_arrival_s < res.surface_arrival_s


def test_blind_zone_detected_when_sp_interval_below_detection_latency() -> None:
    req = EarlyWarningRequest(
        epicentral_distance_km=5.0,
        focal_depth_km=6.0,
        vp_km_s=6.0,
        vs_km_s=3.5,
        detection_latency_s=3.5,
        moment_magnitude=7.1,
    )
    res = compute_early_warning(req)
    assert res.in_blind_zone is True
    assert res.net_warning_lead_s == 0.0
    assert all(action.status == "BLIND_ZONE" for action in res.mitigation_actions)


def test_far_station_triggers_all_mitigation_systems_when_shaking_high() -> None:
    req = EarlyWarningRequest(
        epicentral_distance_km=75.0,
        focal_depth_km=12.0,
        vp_km_s=6.0,
        vs_km_s=3.5,
        detection_latency_s=2.0,
        moment_magnitude=7.8,
        vs30_m_s=220.0,
    )
    res = compute_early_warning(req)
    assert res.in_blind_zone is False
    assert res.net_warning_lead_s > 6.5
    assert all(action.status == "TRIGGERED" for action in res.mitigation_actions)


def test_low_mmi_puts_mitigation_systems_in_standby() -> None:
    req = EarlyWarningRequest(
        epicentral_distance_km=220.0,
        focal_depth_km=35.0,
        moment_magnitude=4.8,
        vs30_m_s=900.0,
    )
    res = compute_early_warning(req)
    assert res.alert_tier == "MONITORING"
    assert all(action.status == "STANDBY" for action in res.mitigation_actions)


def test_seismogram_has_180_samples_and_s_wave_dominates_horizontal_channels() -> None:
    res = compute_early_warning(EarlyWarningRequest(epicentral_distance_km=42.0, moment_magnitude=7.3))
    assert len(res.seismogram) == 180
    pre_p = [s for s in res.seismogram if s.time_s < res.p_arrival_s - 0.5]
    p_window = [s for s in res.seismogram if res.p_arrival_s <= s.time_s < res.s_arrival_s]
    s_window = [s for s in res.seismogram if s.time_s >= res.s_arrival_s]
    assert len(pre_p) > 0 and len(p_window) > 0 and len(s_window) > 0

    max_pre = max(abs(s.n_g) for s in pre_p)
    max_p_z = max(abs(s.z_g) for s in p_window)
    max_s_n = max(abs(s.n_g) for s in s_window)
    assert max_p_z > max_pre * 5.0
    assert max_s_n > max_p_z * 2.5


def test_eew_lead_time_in_attenuation_profile_grows_with_distance() -> None:
    res = simulate_rupture(RuptureRequest())
    leads = [pt.eew_lead_time_s for pt in res.attenuation_profile]
    assert all(leads[i] < leads[i + 1] for i in range(len(leads) - 1))


# ---------------------------------------------------------------------------
# 4. MDOF Building Structural Dynamics: Fixed-Base vs Lead-Rubber Base Isolation
# ---------------------------------------------------------------------------
def test_default_base_isolation_achieves_approx_72pct_drift_reduction() -> None:
    rup = simulate_rupture(RuptureRequest())
    iso = compute_building_isolation(
        BuildingIsolationRequest(
            pga_g=rup.pga_g,
            moment_magnitude=rup.moment_magnitude,
            vs30_m_s=260.0,
            stories=10,
            isolator_period_s=2.6,
            isolator_damping_ratio=0.20,
        )
    )
    assert 68.0 <= iso.drift_reduction_pct <= 76.0
    assert iso.isolated_peak_drift_pct < iso.fixed_peak_drift_pct
    assert iso.isolated_base_shear_kn < iso.fixed_base_shear_kn
    assert iso.isolated_peak_roof_accel_g < iso.fixed_peak_roof_accel_g
    assert iso.period_shift_ratio > 3.0


def test_longer_isolator_period_reduces_drift_more_but_requires_wider_moat() -> None:
    stiff_iso = compute_building_isolation(BuildingIsolationRequest(pga_g=0.35, isolator_period_s=2.0))
    soft_iso = compute_building_isolation(BuildingIsolationRequest(pga_g=0.35, isolator_period_s=3.4))
    assert soft_iso.drift_reduction_pct > stiff_iso.drift_reduction_pct
    assert soft_iso.isolator_displacement_cm > stiff_iso.isolator_displacement_cm
    assert soft_iso.moat_clearance_required_cm == pytest.approx(
        soft_iso.isolator_displacement_cm * 1.25, abs=0.05
    )


def test_higher_isolator_damping_reduces_bearing_displacement() -> None:
    low_damp = compute_building_isolation(BuildingIsolationRequest(pga_g=0.35, isolator_damping_ratio=0.10))
    high_damp = compute_building_isolation(BuildingIsolationRequest(pga_g=0.35, isolator_damping_ratio=0.28))
    assert high_damp.isolator_displacement_cm < low_damp.isolator_displacement_cm
    assert high_damp.sa_isolated_g < low_damp.sa_isolated_g


def test_story_profiles_match_requested_story_count_and_monotonic_elevation() -> None:
    for stories in (4, 10, 20):
        iso = compute_building_isolation(BuildingIsolationRequest(stories=stories, story_height_m=3.5))
        assert len(iso.story_profiles) == stories
        assert iso.total_height_m == pytest.approx(stories * 3.5)
        assert iso.story_profiles[-1].elevation_m == pytest.approx(stories * 3.5)
        disps = [s.fixed_displacement_cm for s in iso.story_profiles]
        assert all(disps[i] < disps[i + 1] for i in range(len(disps) - 1))


def test_response_spectrum_has_40_points_and_higher_damping_always_lower() -> None:
    iso = compute_building_isolation(BuildingIsolationRequest(pga_g=0.30, isolator_damping_ratio=0.22))
    assert len(iso.response_spectrum) == 40
    assert iso.response_spectrum[0].period_s == pytest.approx(0.1)
    assert iso.response_spectrum[-1].period_s == pytest.approx(4.0)
    assert all(pt.sa_isolated_damping_g < pt.sa_fixed_damping_g for pt in iso.response_spectrum)


def test_damage_state_improves_under_severe_shaking_with_isolation() -> None:
    iso = compute_building_isolation(BuildingIsolationRequest(pga_g=0.65, moment_magnitude=7.8, stories=12))
    severity_order = [
        "OPERATIONAL",
        "IMMEDIATE_OCCUPANCY",
        "LIFE_SAFETY",
        "COLLAPSE_PREVENTION",
        "STRUCTURAL_FAILURE",
    ]
    assert severity_order.index(iso.isolated_damage_state) < severity_order.index(iso.fixed_damage_state)


# ---------------------------------------------------------------------------
# 5. QuakeML 1.2 XML & GeoJSON ShakeMap Export
# ---------------------------------------------------------------------------
def test_export_quakeml_produces_valid_xml_and_rfc7946_geojson() -> None:
    out = export_quakeml_and_shakemap(ExportQuakeMLRequest())
    root = ET.fromstring(out.quakeml_xml)
    assert root.tag.endswith("quakeml")
    assert len(out.sha256_digest) == 64

    gj = out.geojson_shakemap
    assert gj["type"] == "FeatureCollection"
    assert len(gj["features"]) == 8  # epicenter + fault trace + station + 5 contours
    roles = {f["properties"]["role"] for f in gj["features"]}
    assert roles == {"epicenter", "fault_trace", "station", "shakemap_contour"}

    for feat in gj["features"]:
        if feat["geometry"]["type"] == "Polygon":
            ring = feat["geometry"]["coordinates"][0]
            assert ring[0] == ring[-1]
            assert len(ring) == 25


def test_export_quakeml_escapes_xml_special_characters() -> None:
    req = ExportQuakeMLRequest(
        rupture=RuptureRequest(event_name="Fault <North & South> \"Test\""),
    )
    out = export_quakeml_and_shakemap(req)
    root = ET.fromstring(out.quakeml_xml)
    assert root.tag.endswith("quakeml")
    assert "&lt;North &amp; South&gt;" in out.quakeml_xml


def test_export_quakeml_is_deterministic_same_sha256() -> None:
    req = ExportQuakeMLRequest()
    a = export_quakeml_and_shakemap(req)
    b = export_quakeml_and_shakemap(req)
    assert a.sha256_digest == b.sha256_digest
    assert a.quakeml_xml == b.quakeml_xml
