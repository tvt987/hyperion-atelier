"""Comprehensive physics invariant & FastAPI TestClient integration tests (64 tests)."""

from __future__ import annotations

import math

import pytest
from fastapi.testclient import TestClient

from app.engine import (
    compute_auv_swath_and_budget,
    compute_sound_speed_profile,
    export_bathymetry_bundle,
    find_sofar_axis,
    mackenzie_sound_speed,
    resolve_province_config,
    seabed_depth_m,
    sound_speed_at_depth,
    sound_speed_gradient,
    thorp_absorption_db_per_km,
    trace_acoustic_rays,
    transmission_loss_db,
    wenz_ambient_noise_spectral_db,
)
from app.main import app
from app.models import (
    AuvSwathRequest,
    ExportBathymetryRequest,
    OceanProvince,
    RayTraceRequest,
    SitePreset,
    SoundSpeedRequest,
)

client = TestClient(app)


# ---------------------------------------------------------------------------
# 1. Mackenzie (1981) Sound Speed Equation & Vertical Profiles (14 tests)
# ---------------------------------------------------------------------------


def test_mackenzie_reference_zero_temp_surface() -> None:
    c = mackenzie_sound_speed(0.0, 35.0, 0.0)
    assert c == pytest.approx(1448.96, abs=1e-6)


def test_mackenzie_reference_temperate_surface() -> None:
    # T=20 C, S=35 PSU, z=0 m => 1448.96 + 91.82 - 21.216 + 1.8992 = 1521.4632 m/s
    c = mackenzie_sound_speed(20.0, 35.0, 0.0)
    assert c == pytest.approx(1521.4632, abs=1e-4)


def test_mackenzie_reference_abyssal_pressure() -> None:
    # T=2 C, S=35 PSU, z=4000 m
    c = mackenzie_sound_speed(2.0, 35.0, 4000.0)
    expected = (
        1448.96
        + 4.591 * 2.0
        - 5.304e-2 * 4.0
        + 2.374e-4 * 8.0
        + 1.630e-2 * 4000.0
        + 1.675e-7 * (4000.0**2)
        - 7.139e-13 * 2.0 * (4000.0**3)
    )
    assert c == pytest.approx(expected, abs=1e-6)
    assert 1520.0 < c < 1530.0


def test_mackenzie_increases_monotonically_with_depth_at_constant_ts() -> None:
    depths = [0.0, 500.0, 1000.0, 2000.0, 4000.0, 6000.0]
    speeds = [mackenzie_sound_speed(2.0, 34.7, z) for z in depths]
    assert all(speeds[i] < speeds[i + 1] for i in range(len(speeds) - 1))


def test_mackenzie_increases_with_salinity() -> None:
    c_low = mackenzie_sound_speed(10.0, 30.0, 500.0)
    c_high = mackenzie_sound_speed(10.0, 38.0, 500.0)
    assert c_high > c_low + 8.0


def test_mackenzie_increases_with_temperature() -> None:
    c_cold = mackenzie_sound_speed(2.0, 35.0, 100.0)
    c_warm = mackenzie_sound_speed(25.0, 35.0, 100.0)
    assert c_warm > c_cold + 65.0


def test_pacific_temperate_exhibits_sofar_channel_around_1000m() -> None:
    res = compute_sound_speed_profile(SoundSpeedRequest(province="PACIFIC_TEMPERATE"))
    assert 750.0 <= res.sofar_axis_depth_m <= 1350.0
    assert res.sofar_min_speed_ms < res.surface_speed_ms - 25.0
    assert res.sofar_min_speed_ms < res.bottom_speed_ms - 25.0


def test_north_atlantic_has_deeper_sofar_axis_than_equatorial() -> None:
    atl = compute_sound_speed_profile(SoundSpeedRequest(province="NORTH_ATLANTIC_DEEP"))
    eq = compute_sound_speed_profile(SoundSpeedRequest(province="EQUATORIAL_TRENCH"))
    assert atl.sofar_axis_depth_m > eq.sofar_axis_depth_m


def test_polar_arctic_forms_surface_upward_refracting_duct() -> None:
    polar = compute_sound_speed_profile(SoundSpeedRequest(province="POLAR_ARCTIC_DUCT"))
    assert polar.sofar_axis_depth_m <= 50.0
    assert polar.bottom_speed_ms > polar.surface_speed_ms + 50.0


@pytest.mark.parametrize(
    "province",
    ["PACIFIC_TEMPERATE", "NORTH_ATLANTIC_DEEP", "EQUATORIAL_TRENCH", "POLAR_ARCTIC_DUCT"],
)
def test_all_provinces_return_valid_ordered_samples(province: OceanProvince) -> None:
    res = compute_sound_speed_profile(
        SoundSpeedRequest(province=province, max_depth_m=4000.0, depth_step_m=100.0)
    )
    assert len(res.samples) == 41
    assert res.samples[0].depth_m == 0.0
    assert res.samples[-1].depth_m == 4000.0
    assert all(
        res.samples[i].depth_m < res.samples[i + 1].depth_m
        for i in range(len(res.samples) - 1)
    )


def test_mixed_layer_creates_positive_sonic_layer_depth() -> None:
    res = compute_sound_speed_profile(
        SoundSpeedRequest(province="PACIFIC_TEMPERATE", mixed_layer_depth_m=140.0)
    )
    assert res.sonic_layer_depth_m > 20.0
    assert res.thermocline_max_gradient_s_inv < -0.02


def test_sound_speed_gradient_sign_flips_across_sofar_axis() -> None:
    cfg = resolve_province_config("PACIFIC_TEMPERATE")
    axis_z, _ = find_sofar_axis(cfg, 4000.0)
    assert sound_speed_gradient(axis_z - 350.0, cfg) < 0.0
    assert sound_speed_gradient(axis_z + 600.0, cfg) > 0.0


def test_custom_surface_temp_override_changes_surface_speed() -> None:
    cool = compute_sound_speed_profile(
        SoundSpeedRequest(province="PACIFIC_TEMPERATE", surface_temp_c=14.0)
    )
    warm = compute_sound_speed_profile(
        SoundSpeedRequest(province="PACIFIC_TEMPERATE", surface_temp_c=28.0)
    )
    assert warm.surface_speed_ms > cool.surface_speed_ms + 30.0


# ---------------------------------------------------------------------------
# 2. Snell's Law Acoustic Ray Tracing & Shadow Zone (12 tests)
# ---------------------------------------------------------------------------


def test_ray_trace_conserves_snell_invariant_to_high_precision() -> None:
    res = trace_acoustic_rays(
        RayTraceRequest(
            province="PACIFIC_TEMPERATE",
            source_depth_m=1050.0,
            max_range_km=40.0,
            fan_half_angle_deg=10.0,
            num_rays=11,
            step_m=100.0,
        )
    )
    assert res.max_snell_invariant_drift < 1e-4
    assert len(res.rays) == 11


def test_source_on_sofar_axis_traps_waveguide_rays() -> None:
    cfg = resolve_province_config("PACIFIC_TEMPERATE")
    axis_z, _ = find_sofar_axis(cfg, 4000.0)
    res = trace_acoustic_rays(
        RayTraceRequest(
            province="PACIFIC_TEMPERATE",
            source_depth_m=axis_z,
            max_range_km=40.0,
            fan_half_angle_deg=10.0,
            num_rays=11,
        )
    )
    assert res.sofar_trapped_count >= 9
    assert res.sofar_trapped_ratio >= 0.8
    assert any(ray.turning_points >= 1 for ray in res.rays)


def test_sofar_rays_oscillate_without_boundary_bounces() -> None:
    res = trace_acoustic_rays(
        RayTraceRequest(
            province="PACIFIC_TEMPERATE",
            source_depth_m=1050.0,
            max_range_km=40.0,
            fan_half_angle_deg=8.0,
            num_rays=9,
        )
    )
    sofar_rays = [r for r in res.rays if r.ray_class == "SOFAR_DUCTED"]
    assert len(sofar_rays) >= 7
    for ray in sofar_rays:
        assert ray.surface_bounces == 0
        assert ray.bottom_bounces == 0
        assert ray.min_depth_m > 0.0
        assert ray.max_depth_m < 4000.0


def test_steep_launch_angles_produce_bottom_bounce_rays() -> None:
    res = trace_acoustic_rays(
        RayTraceRequest(
            province="PACIFIC_TEMPERATE",
            source_depth_m=1050.0,
            max_range_km=40.0,
            fan_half_angle_deg=24.0,
            num_rays=15,
        )
    )
    assert res.bottom_bounce_count >= 2
    assert any(r.ray_class == "BOTTOM_BOUNCE" and r.bottom_bounces > 0 for r in res.rays)


def test_shallow_source_in_equatorial_thermocline_creates_shadow_zone() -> None:
    res = trace_acoustic_rays(
        RayTraceRequest(
            province="EQUATORIAL_TRENCH",
            source_depth_m=180.0,
            max_range_km=35.0,
            fan_half_angle_deg=6.0,
            num_rays=9,
        )
    )
    assert res.shadow_zone.detected is True
    assert res.shadow_zone.shadow_fraction > 0.12
    assert res.shadow_zone.end_range_km > res.shadow_zone.start_range_km


def test_polar_arctic_shallow_rays_form_surface_duct() -> None:
    res = trace_acoustic_rays(
        RayTraceRequest(
            province="POLAR_ARCTIC_DUCT",
            source_depth_m=40.0,
            max_range_km=25.0,
            fan_half_angle_deg=6.0,
            num_rays=9,
        )
    )
    assert any(r.surface_bounces >= 1 for r in res.rays)


def test_ray_points_start_at_source_and_reach_max_range() -> None:
    res = trace_acoustic_rays(
        RayTraceRequest(source_depth_m=950.0, max_range_km=30.0, num_rays=7)
    )
    for ray in res.rays:
        assert ray.points[0].range_km == 0.0
        assert ray.points[0].depth_m == pytest.approx(950.0, abs=0.1)
        assert ray.points[-1].range_km == pytest.approx(30.0, abs=0.05)


def test_ray_travel_time_matches_physical_bounds() -> None:
    res = trace_acoustic_rays(
        RayTraceRequest(source_depth_m=1000.0, max_range_km=40.0, num_rays=5)
    )
    # 40 km at ~1480-1525 m/s => ~26.2 to 29.5 seconds
    for ray in res.rays:
        assert 25.5 <= ray.travel_time_s <= 31.0


def test_ray_depths_never_leave_ocean_bounds() -> None:
    res = trace_acoustic_rays(
        RayTraceRequest(max_depth_m=3500.0, fan_half_angle_deg=25.0, num_rays=13)
    )
    for ray in res.rays:
        for pt in ray.points:
            assert 0.0 <= pt.depth_m <= 3500.0


def test_zero_degree_ray_from_sofar_axis_stays_near_axis() -> None:
    cfg = resolve_province_config("PACIFIC_TEMPERATE")
    axis_z, _ = find_sofar_axis(cfg, 4000.0)
    res = trace_acoustic_rays(
        RayTraceRequest(
            province="PACIFIC_TEMPERATE",
            source_depth_m=axis_z,
            fan_half_angle_deg=4.0,
            num_rays=5,
        )
    )
    center_ray = next(r for r in res.rays if abs(r.launch_angle_deg) < 1e-6)
    assert abs(center_ray.max_depth_m - axis_z) < 40.0
    assert abs(center_ray.min_depth_m - axis_z) < 40.0


def test_source_speed_in_response_matches_mackenzie_profile() -> None:
    cfg = resolve_province_config("NORTH_ATLANTIC_DEEP")
    res = trace_acoustic_rays(
        RayTraceRequest(province="NORTH_ATLANTIC_DEEP", source_depth_m=1200.0, num_rays=5)
    )
    assert res.source_sound_speed_ms == pytest.approx(
        sound_speed_at_depth(1200.0, cfg), abs=1e-3
    )


def test_ray_angles_are_symmetric_around_zero() -> None:
    res = trace_acoustic_rays(RayTraceRequest(fan_half_angle_deg=12.0, num_rays=9))
    assert res.rays[0].launch_angle_deg == pytest.approx(-12.0, abs=1e-3)
    assert res.rays[4].launch_angle_deg == pytest.approx(0.0, abs=1e-3)
    assert res.rays[-1].launch_angle_deg == pytest.approx(12.0, abs=1e-3)


# ---------------------------------------------------------------------------
# 3. Thorp Absorption & Active Sonar Equation Budget (13 tests)
# ---------------------------------------------------------------------------


def test_thorp_absorption_strictly_increases_across_12_to_400_khz() -> None:
    freqs = [12.0, 24.0, 50.0, 100.0, 200.0, 300.0, 400.0]
    alphas = [thorp_absorption_db_per_km(f) for f in freqs]
    assert all(alphas[i] < alphas[i + 1] for i in range(len(alphas) - 1))


def test_thorp_absorption_matches_textbook_values() -> None:
    assert 1.4 <= thorp_absorption_db_per_km(12.0) <= 1.9
    assert 32.0 <= thorp_absorption_db_per_km(100.0) <= 36.0
    assert 84.0 <= thorp_absorption_db_per_km(400.0) <= 90.0


def test_wenz_noise_increases_with_sea_state_at_12khz() -> None:
    calm = wenz_ambient_noise_spectral_db(12.0, 0)
    rough = wenz_ambient_noise_spectral_db(12.0, 6)
    assert rough > calm + 15.0


def test_wenz_thermal_noise_dominates_at_400khz() -> None:
    calm_hi = wenz_ambient_noise_spectral_db(400.0, 0)
    rough_hi = wenz_ambient_noise_spectral_db(400.0, 5)
    # At 400 kHz molecular thermal agitation dominates wind noise
    assert abs(rough_hi - calm_hi) < 1.5
    assert calm_hi > 35.0


def test_transmission_loss_ducted_lower_than_spherical_beyond_transition() -> None:
    tl_sph = transmission_loss_db(2000.0, 30.0, "SPHERICAL")
    tl_duct = transmission_loss_db(2000.0, 30.0, "DUCTED")
    assert tl_duct < tl_sph - 6.0


def test_active_sonar_equation_exact_arithmetic() -> None:
    req = AuvSwathRequest(
        frequency_khz=100.0,
        source_level_db=226.0,
        target_strength_db=-10.0,
        sea_state=2,
        bandwidth_hz=5000.0,
        directivity_index_db=24.0,
        detection_threshold_db=11.0,
        target_range_m=500.0,
    )
    res = compute_auv_swath_and_budget(req).sonar_budget
    expected_el = req.source_level_db - 2.0 * res.transmission_loss_db + req.target_strength_db
    expected_snr = expected_el - (res.ambient_noise_level_db - req.directivity_index_db)
    expected_se = expected_snr - req.detection_threshold_db
    assert res.echo_level_db == pytest.approx(expected_el, abs=1e-2)
    assert res.snr_db == pytest.approx(expected_snr, abs=1e-2)
    assert res.signal_excess_db == pytest.approx(expected_se, abs=1e-2)
    assert res.detected is (res.signal_excess_db >= 0.0)


def test_higher_frequency_reduces_max_detection_range() -> None:
    low_f = compute_auv_swath_and_budget(AuvSwathRequest(frequency_khz=12.0)).sonar_budget
    mid_f = compute_auv_swath_and_budget(AuvSwathRequest(frequency_khz=120.0)).sonar_budget
    hi_f = compute_auv_swath_and_budget(AuvSwathRequest(frequency_khz=400.0)).sonar_budget
    assert low_f.max_detection_range_m > mid_f.max_detection_range_m > hi_f.max_detection_range_m


def test_higher_source_level_extends_max_detection_range() -> None:
    low_sl = compute_auv_swath_and_budget(AuvSwathRequest(source_level_db=205.0)).sonar_budget
    high_sl = compute_auv_swath_and_budget(AuvSwathRequest(source_level_db=235.0)).sonar_budget
    assert high_sl.max_detection_range_m > low_sl.max_detection_range_m


def test_ducted_spreading_extends_max_detection_range() -> None:
    sph = compute_auv_swath_and_budget(
        AuvSwathRequest(frequency_khz=24.0, spreading_mode="SPHERICAL")
    ).sonar_budget
    duct = compute_auv_swath_and_budget(
        AuvSwathRequest(frequency_khz=24.0, spreading_mode="DUCTED")
    ).sonar_budget
    assert duct.max_detection_range_m > sph.max_detection_range_m


def test_snr_curve_is_monotonically_decreasing_with_range() -> None:
    budget = compute_auv_swath_and_budget(AuvSwathRequest()).sonar_budget
    assert len(budget.snr_curve) == 37
    assert all(
        budget.snr_curve[i].snr_db > budget.snr_curve[i + 1].snr_db
        for i in range(len(budget.snr_curve) - 1)
    )


def test_frequency_tradeoff_covers_12_to_400_khz() -> None:
    budget = compute_auv_swath_and_budget(AuvSwathRequest()).sonar_budget
    assert budget.frequency_tradeoff[0].frequency_khz == 12.0
    assert budget.frequency_tradeoff[-1].frequency_khz == 400.0
    assert (
        budget.frequency_tradeoff[0].max_detection_range_m
        > budget.frequency_tradeoff[-1].max_detection_range_m
    )


def test_detection_flag_flips_false_beyond_max_range() -> None:
    probe = compute_auv_swath_and_budget(AuvSwathRequest(frequency_khz=300.0)).sonar_budget
    beyond = compute_auv_swath_and_budget(
        AuvSwathRequest(
            frequency_khz=300.0,
            target_range_m=min(12000.0, probe.max_detection_range_m + 300.0),
        )
    ).sonar_budget
    assert beyond.detected is False
    assert beyond.signal_excess_db < 0.0


def test_detection_flag_true_well_within_max_range() -> None:
    close = compute_auv_swath_and_budget(
        AuvSwathRequest(frequency_khz=100.0, target_range_m=150.0)
    ).sonar_budget
    assert close.detected is True
    assert close.signal_excess_db > 10.0


# ---------------------------------------------------------------------------
# 4. Multibeam AUV Swath Geometry & Abyssal Bathymetry Terrain (12 tests)
# ---------------------------------------------------------------------------


def test_swath_width_exact_trigonometry() -> None:
    req = AuvSwathRequest(auv_altitude_m=150.0, swath_angle_deg=120.0)
    swath = compute_auv_swath_and_budget(req).swath_geometry
    expected_w = 2.0 * 150.0 * math.tan(math.radians(60.0))
    assert swath.swath_width_m == pytest.approx(expected_w, abs=0.05)
    assert swath.outer_grazing_angle_deg == pytest.approx(30.0, abs=0.01)


def test_outer_footprint_wider_than_nadir_footprint() -> None:
    swath = compute_auv_swath_and_budget(
        AuvSwathRequest(auv_altitude_m=120.0, swath_angle_deg=130.0)
    ).swath_geometry
    assert swath.outer_footprint_across_m > swath.nadir_footprint_across_m * 3.0


def test_higher_altitude_widens_swath_and_reduces_ping_rate() -> None:
    low_alt = compute_auv_swath_and_budget(AuvSwathRequest(auv_altitude_m=60.0)).swath_geometry
    hi_alt = compute_auv_swath_and_budget(AuvSwathRequest(auv_altitude_m=240.0)).swath_geometry
    assert hi_alt.swath_width_m == pytest.approx(low_alt.swath_width_m * 4.0, rel=1e-3)
    assert hi_alt.max_ping_rate_hz < low_alt.max_ping_rate_hz


def test_higher_auv_speed_increases_drag_power_cubically_and_cuts_endurance() -> None:
    slow = compute_auv_swath_and_budget(AuvSwathRequest(auv_speed_ms=1.5)).swath_geometry
    fast = compute_auv_swath_and_budget(AuvSwathRequest(auv_speed_ms=3.0)).swath_geometry
    assert fast.propulsion_power_w == pytest.approx(slow.propulsion_power_w * 8.0, rel=1e-3)
    assert fast.endurance_hours < slow.endurance_hours


def test_beam_fan_is_ordered_port_to_starboard() -> None:
    swath = compute_auv_swath_and_budget(AuvSwathRequest(swath_angle_deg=120.0)).swath_geometry
    assert len(swath.beams) == 33
    assert swath.beams[0].beam_angle_deg == pytest.approx(-60.0, abs=0.01)
    assert swath.beams[16].beam_angle_deg == pytest.approx(0.0, abs=0.01)
    assert swath.beams[-1].beam_angle_deg == pytest.approx(60.0, abs=0.01)
    assert all(
        swath.beams[i].across_track_m < swath.beams[i + 1].across_track_m
        for i in range(len(swath.beams) - 1)
    )


def test_nadir_backscatter_stronger_than_outer_grazing_backscatter() -> None:
    swath = compute_auv_swath_and_budget(AuvSwathRequest(swath_angle_deg=130.0)).swath_geometry
    nadir = swath.beams[16]
    outer = swath.beams[0]
    assert nadir.backscatter_db > outer.backscatter_db + 5.0


def test_mariana_hydrothermal_trench_deeper_than_seamount_peak() -> None:
    trench_depth = seabed_depth_m(-175.0, 0.0, "MARIANA_HYDROTHERMAL")
    seamount_depth = seabed_depth_m(205.0, -35.0, "MARIANA_HYDROTHERMAL")
    assert trench_depth > 3700.0
    assert seamount_depth < 2600.0
    assert trench_depth - seamount_depth > 1100.0


def test_mid_atlantic_ridge_rift_valley_deeper_than_flanks() -> None:
    rift = seabed_depth_m(0.0, 0.0, "MID_ATLANTIC_RIDGE")
    west = seabed_depth_m(-245.0, 0.0, "MID_ATLANTIC_RIDGE")
    east = seabed_depth_m(245.0, 0.0, "MID_ATLANTIC_RIDGE")
    assert rift > west + 800.0
    assert rift > east + 800.0


def test_submarine_canyon_channel_deeper_than_levees() -> None:
    axis = seabed_depth_m(0.0, 0.0, "SUBMARINE_CANYON")
    levee = seabed_depth_m(-210.0, 0.0, "SUBMARINE_CANYON")
    assert axis > levee + 600.0


@pytest.mark.parametrize(
    "site_preset",
    ["MARIANA_HYDROTHERMAL", "MID_ATLANTIC_RIDGE", "SUBMARINE_CANYON"],
)
def test_export_bathymetry_geotiff_schema_and_stats(site_preset: SitePreset) -> None:
    res = export_bathymetry_bundle(
        ExportBathymetryRequest(site_preset=site_preset, grid_size=20, extent_m=1200.0)
    )
    assert res.geotiff_metadata.driver == "GTiff"
    assert res.geotiff_metadata.crs_epsg == "EPSG:4326"
    assert len(res.geotiff_metadata.geotransform) == 6
    assert res.geotiff_metadata.geotransform[1] > 0.0
    assert res.geotiff_metadata.geotransform[5] < 0.0
    assert len(res.elevation_grid_m) == 20
    assert len(res.elevation_grid_m[0]) == 20
    assert res.stats.sounding_count == 400
    assert res.stats.min_depth_m < res.stats.mean_depth_m < res.stats.max_depth_m
    assert res.stats.relief_m == pytest.approx(
        res.stats.max_depth_m - res.stats.min_depth_m, abs=0.05
    )


def test_export_xyz_preview_format_and_lawnmower_track() -> None:
    res = export_bathymetry_bundle(ExportBathymetryRequest(grid_size=16))
    assert res.xyz_total_points == 256
    assert len(res.xyz_preview_lines) == 18
    for line in res.xyz_preview_lines:
        parts = line.split(",")
        assert len(parts) == 4
        lon, lat, neg_depth, bs = [float(p) for p in parts]
        assert -180.0 <= lon <= 180.0
        assert -90.0 <= lat <= 90.0
        assert neg_depth < -1000.0
        assert bs < 0.0
    assert len(res.survey_track) >= 4
    assert len(res.survey_track) % 2 == 0


# ---------------------------------------------------------------------------
# 5. FastAPI TestClient REST Integration & Validation Tests (13 tests)
# ---------------------------------------------------------------------------


def test_api_health_endpoint() -> None:
    resp = client.get("/api/v1/health")
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "ok"
    assert body["version"] == "3.0.0"
    assert len(body["endpoints"]) == 5


def test_api_sound_speed_default_request() -> None:
    resp = client.post("/api/v1/sound-speed", json={})
    assert resp.status_code == 200
    body = resp.json()
    assert body["province"] == "PACIFIC_TEMPERATE"
    assert 750.0 <= body["sofar_axis_depth_m"] <= 1350.0
    assert len(body["samples"]) >= 20


def test_api_sound_speed_north_atlantic() -> None:
    resp = client.post(
        "/api/v1/sound-speed",
        json={"province": "NORTH_ATLANTIC_DEEP", "max_depth_m": 4500.0, "depth_step_m": 150.0},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["province"] == "NORTH_ATLANTIC_DEEP"
    assert body["samples"][-1]["depth_m"] == 4500.0


def test_api_sound_speed_validation_rejects_bad_temp() -> None:
    resp = client.post("/api/v1/sound-speed", json={"surface_temp_c": 45.0})
    assert resp.status_code == 422


def test_api_trace_rays_default_request() -> None:
    resp = client.post("/api/v1/trace-rays", json={})
    assert resp.status_code == 200
    body = resp.json()
    assert len(body["rays"]) == 15
    assert body["max_snell_invariant_drift"] < 1e-4
    assert body["sofar_trapped_count"] >= 5


def test_api_trace_rays_shallow_shadow_zone() -> None:
    resp = client.post(
        "/api/v1/trace-rays",
        json={
            "province": "EQUATORIAL_TRENCH",
            "source_depth_m": 160.0,
            "fan_half_angle_deg": 6.0,
            "num_rays": 9,
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["shadow_zone"]["detected"] is True


def test_api_trace_rays_validation_rejects_invalid_rays() -> None:
    resp = client.post("/api/v1/trace-rays", json={"num_rays": 1})
    assert resp.status_code == 422


def test_api_auv_swath_default_request() -> None:
    resp = client.post("/api/v1/auv-swath", json={})
    assert resp.status_code == 200
    body = resp.json()
    assert body["sonar_budget"]["frequency_khz"] == 120.0
    assert body["swath_geometry"]["swath_width_m"] > 350.0
    assert len(body["swath_geometry"]["beams"]) == 33


def test_api_auv_swath_high_frequency_400khz() -> None:
    resp = client.post(
        "/api/v1/auv-swath",
        json={
            "frequency_khz": 400.0,
            "auv_altitude_m": 60.0,
            "swath_angle_deg": 110.0,
            "site_preset": "MID_ATLANTIC_RIDGE",
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["sonar_budget"]["absorption_db_per_km"] > 80.0
    assert body["swath_geometry"]["site_preset"] == "MID_ATLANTIC_RIDGE"


def test_api_auv_swath_validation_rejects_out_of_band_frequency() -> None:
    resp = client.post("/api/v1/auv-swath", json={"frequency_khz": 900.0})
    assert resp.status_code == 422


def test_api_export_bathymetry_default_request() -> None:
    resp = client.post("/api/v1/export-bathymetry", json={})
    assert resp.status_code == 200
    body = resp.json()
    assert body["geotiff_metadata"]["driver"] == "GTiff"
    assert body["stats"]["sounding_count"] == 24 * 24
    assert len(body["xyz_preview_lines"]) == 18


def test_api_export_bathymetry_submarine_canyon() -> None:
    resp = client.post(
        "/api/v1/export-bathymetry",
        json={"site_preset": "SUBMARINE_CANYON", "grid_size": 12, "extent_m": 1600.0},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["site_preset"] == "SUBMARINE_CANYON"
    assert body["stats"]["sounding_count"] == 144


def test_api_export_bathymetry_validation_rejects_oversized_grid() -> None:
    resp = client.post("/api/v1/export-bathymetry", json={"grid_size": 512})
    assert resp.status_code == 422
