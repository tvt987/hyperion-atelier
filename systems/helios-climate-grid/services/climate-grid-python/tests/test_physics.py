"""Unit & invariant physics tests for Helios Climate Grid backend."""

from __future__ import annotations

import math
import pytest

from app.models import (
    AtmosphereRequest,
    ExportForecastRequest,
    GridBalanceRequest,
    WakeArrayRequest,
)
from app.physics import (
    BETZ_LIMIT,
    EARTH_OMEGA_RAD_S,
    balance_grid,
    betz_capped_turbine_power_mw,
    circle_overlap_area,
    export_forecast,
    jensen_single_wake_velocity,
    simulate_atmosphere,
    simulate_wake_array,
)


# --- Geometry & Core Jensen / Betz Unit Physics ---

def test_circle_overlap_disjoint_returns_zero() -> None:
    assert circle_overlap_area(100.0, 100.0, 250.0) == 0.0


def test_circle_overlap_tangent_returns_zero() -> None:
    assert circle_overlap_area(100.0, 100.0, 200.0) == 0.0


def test_circle_overlap_concentric_returns_smaller_area() -> None:
    assert math.isclose(circle_overlap_area(150.0, 100.0, 0.0), math.pi * 100.0**2, rel_tol=1e-9)


def test_circle_overlap_partial_monotonic_decrease() -> None:
    a1 = circle_overlap_area(120.0, 100.0, 40.0)
    a2 = circle_overlap_area(120.0, 100.0, 110.0)
    a3 = circle_overlap_area(120.0, 100.0, 180.0)
    assert a1 > a2 > a3 > 0.0


def test_jensen_single_wake_exact_formula() -> None:
    v0, ct, k, x, d = 10.0, 0.80, 0.05, 1000.0, 200.0
    expected = v0 * (1.0 - (1.0 - math.sqrt(1.0 - ct)) / ((1.0 + 2.0 * k * x / d) ** 2))
    assert math.isclose(jensen_single_wake_velocity(v0, ct, k, x, d), expected, rel_tol=1e-12)


def test_jensen_wake_recovers_monotonically_with_distance() -> None:
    v_near = jensen_single_wake_velocity(11.0, 0.82, 0.05, 400.0, 200.0)
    v_mid = jensen_single_wake_velocity(11.0, 0.82, 0.05, 1000.0, 200.0)
    v_far = jensen_single_wake_velocity(11.0, 0.82, 0.05, 2500.0, 200.0)
    assert v_near < v_mid < v_far < 11.0


def test_jensen_higher_decay_recovers_faster() -> None:
    v_offshore = jensen_single_wake_velocity(10.0, 0.80, 0.04, 1200.0, 236.0)
    v_onshore = jensen_single_wake_velocity(10.0, 0.80, 0.08, 1200.0, 236.0)
    assert v_onshore > v_offshore


def test_jensen_zero_thrust_no_deficit() -> None:
    assert math.isclose(jensen_single_wake_velocity(12.0, 0.0, 0.05, 1000.0, 200.0), 12.0, rel_tol=1e-12)


def test_betz_power_below_cut_in_is_zero() -> None:
    assert betz_capped_turbine_power_mw(2.99, 1.225, 236.0, 0.48, 15.0) == 0.0


def test_betz_power_above_cut_out_is_zero() -> None:
    assert betz_capped_turbine_power_mw(25.1, 1.225, 236.0, 0.48, 15.0) == 0.0


def test_betz_limit_strictly_caps_cp() -> None:
    p_betz = betz_capped_turbine_power_mw(8.0, 1.225, 236.0, BETZ_LIMIT, 20.0)
    p_over = betz_capped_turbine_power_mw(8.0, 1.225, 236.0, 0.90, 20.0)
    assert math.isclose(p_betz, p_over, rel_tol=1e-12)


def test_turbine_power_caps_at_rated_mw() -> None:
    p = betz_capped_turbine_power_mw(18.0, 1.225, 236.0, 0.48, 15.0)
    assert p == 15.0


def test_turbine_power_cubic_velocity_scaling_below_rated() -> None:
    p1 = betz_capped_turbine_power_mw(5.0, 1.225, 236.0, 0.45, 15.0)
    p2 = betz_capped_turbine_power_mw(10.0, 1.225, 236.0, 0.45, 15.0)
    assert math.isclose(p2 / p1, 8.0, rel_tol=1e-6)


def test_turbine_power_yaw_cosine_reduction() -> None:
    p0 = betz_capped_turbine_power_mw(9.0, 1.225, 236.0, 0.48, 15.0, yaw_angle_deg=0.0)
    p20 = betz_capped_turbine_power_mw(9.0, 1.225, 236.0, 0.48, 15.0, yaw_angle_deg=20.0)
    expected_ratio = math.cos(math.radians(20.0)) ** 1.88
    assert math.isclose(p20 / p0, expected_ratio, rel_tol=1e-6)


# --- Atmospheric Circulation, Coriolis, Rossby & 10-Day Ensemble Skill ---

def test_coriolis_northern_vs_southern_hemisphere_sign() -> None:
    north = simulate_atmosphere(AtmosphereRequest(latitude_deg=45.0))
    south = simulate_atmosphere(AtmosphereRequest(latitude_deg=-45.0))
    assert north.coriolis_f_rad_s > 0
    assert south.coriolis_f_rad_s < 0
    assert math.isclose(north.coriolis_f_rad_s, -south.coriolis_f_rad_s, rel_tol=1e-6)
    assert north.coriolis_deflection == "RIGHT_NORTHERN"
    assert south.coriolis_deflection == "LEFT_SOUTHERN"


def test_coriolis_parameter_exact_magnitude_at_30deg() -> None:
    res = simulate_atmosphere(AtmosphereRequest(latitude_deg=30.0))
    expected_f = 2.0 * EARTH_OMEGA_RAD_S * 0.5
    assert math.isclose(res.coriolis_f_rad_s, expected_f, rel_tol=1e-5)


def test_geostrophic_wind_scales_linearly_with_pressure_gradient() -> None:
    low = simulate_atmosphere(AtmosphereRequest(pressure_gradient_hpa_per_100km=1.5))
    high = simulate_atmosphere(AtmosphereRequest(pressure_gradient_hpa_per_100km=3.0))
    assert math.isclose(high.geostrophic_wind_ms / low.geostrophic_wind_ms, 2.0, rel_tol=1e-3)


def test_geostrophic_wind_increases_with_altitude_lower_density() -> None:
    surface = simulate_atmosphere(AtmosphereRequest(altitude_km=0.5))
    jet = simulate_atmosphere(AtmosphereRequest(altitude_km=10.5))
    assert jet.air_density_kg_m3 < surface.air_density_kg_m3
    assert jet.geostrophic_wind_ms > surface.geostrophic_wind_ms


def test_geostrophic_wind_kmh_conversion() -> None:
    res = simulate_atmosphere(AtmosphereRequest())
    assert math.isclose(res.geostrophic_wind_kmh, res.geostrophic_wind_ms * 3.6, rel_tol=1e-2)


def test_equatorial_latitude_avoids_coriolis_singularity() -> None:
    res = simulate_atmosphere(AtmosphereRequest(latitude_deg=0.0))
    assert math.isfinite(res.geostrophic_wind_ms)
    assert res.geostrophic_wind_ms > 0.0


def test_rossby_wavelength_decreases_with_higher_wavenumber() -> None:
    m3 = simulate_atmosphere(AtmosphereRequest(rossby_wavenumber=3))
    m7 = simulate_atmosphere(AtmosphereRequest(rossby_wavenumber=7))
    assert m7.rossby_wavelength_km < m3.rossby_wavelength_km


def test_rossby_retrograding_regime_on_low_wavenumber_low_jet() -> None:
    res = simulate_atmosphere(
        AtmosphereRequest(rossby_wavenumber=2, meridional_wavenumber=0.4, jet_base_speed_ms=16.0)
    )
    assert res.rossby_phase_speed_ms < 0.0
    assert res.synoptic_regime == "RETROGRADING_TROUGH"


def test_rossby_zonal_jet_surge_regime() -> None:
    res = simulate_atmosphere(
        AtmosphereRequest(pressure_gradient_hpa_per_100km=3.5, jet_base_speed_ms=65.0, rossby_wavenumber=6)
    )
    assert res.geostrophic_wind_ms > 65.0
    assert res.synoptic_regime == "ZONAL_JET_SURGE"


def test_cyclone_intensity_increases_with_deeper_central_pressure() -> None:
    mild = simulate_atmosphere(AtmosphereRequest(cyclone_central_pressure_hpa=995.0))
    super_typhoon = simulate_atmosphere(AtmosphereRequest(cyclone_central_pressure_hpa=905.0))
    assert super_typhoon.cyclone_pressure_deficit_hpa > mild.cyclone_pressure_deficit_hpa
    assert super_typhoon.cyclone_peak_wind_ms > mild.cyclone_peak_wind_ms
    assert super_typhoon.cyclone_rmw_km < mild.cyclone_rmw_km
    assert super_typhoon.cyclone_category in {"CAT_4_SUPER", "CAT_5_EXTREME"}


def test_cyclone_zero_deficit_when_ambient_below_central() -> None:
    res = simulate_atmosphere(
        AtmosphereRequest(cyclone_central_pressure_hpa=1012.0, ambient_pressure_hpa=1008.0)
    )
    assert res.cyclone_pressure_deficit_hpa == 0.0
    assert res.cyclone_peak_wind_ms == 0.0
    assert res.cyclone_category == "TROPICAL_DEPRESSION"


def test_ensemble_skill_has_10_days_and_monotonic_acc_decay() -> None:
    res = simulate_atmosphere(AtmosphereRequest())
    assert len(res.ensemble_skill) == 10
    for idx in range(9):
        assert res.ensemble_skill[idx].nwp_acc >= res.ensemble_skill[idx + 1].nwp_acc
        assert res.ensemble_skill[idx].ai_acc >= res.ensemble_skill[idx + 1].ai_acc
        assert res.ensemble_skill[idx].nwp_rmse_m < res.ensemble_skill[idx + 1].nwp_rmse_m
        assert res.ensemble_skill[idx].ai_rmse_m < res.ensemble_skill[idx + 1].ai_rmse_m


def test_ai_graph_ensemble_outperforms_nwp_every_day() -> None:
    res = simulate_atmosphere(AtmosphereRequest())
    for day in res.ensemble_skill:
        assert day.ai_rmse_m < day.nwp_rmse_m
        assert day.ai_acc > day.nwp_acc
        assert day.ai_crps_m < day.nwp_crps_m
        assert day.acc_gain > 0.0
    assert res.ai_skillful_days > res.nwp_skillful_days
    assert res.skill_horizon_gain_days > 0.8
    assert res.day5_rmse_reduction_pct > 10.0


def test_larger_ensemble_reduces_rmse() -> None:
    small = simulate_atmosphere(AtmosphereRequest(ensemble_members=15))
    large = simulate_atmosphere(AtmosphereRequest(ensemble_members=120))
    assert large.ensemble_skill[4].ai_rmse_m < small.ensemble_skill[4].ai_rmse_m


# --- Offshore Wind Farm Jensen Wake & Yaw Steering ---

def test_default_wake_steering_achieves_calibrated_11_4_pct_aep_gain() -> None:
    res = simulate_wake_array(WakeArrayRequest())
    assert 11.0 <= res.yaw_steering_aep_gain_pct <= 12.0
    assert res.total_power_mw > res.baseline_aligned_power_mw
    assert res.aep_gain_gwh > 0.0


def test_staggered_outperforms_aligned_in_headwind() -> None:
    aligned = simulate_wake_array(WakeArrayRequest(layout="aligned", yaw_steering_enabled=False))
    staggered = simulate_wake_array(WakeArrayRequest(layout="staggered", yaw_steering_enabled=False))
    assert staggered.total_power_mw > aligned.total_power_mw
    assert staggered.wake_loss_pct < aligned.wake_loss_pct


def test_yaw_steering_deflects_upstream_wake_cones_and_zero_on_last_row() -> None:
    res = simulate_wake_array(WakeArrayRequest(layout="aligned", yaw_steering_enabled=True, yaw_angle_deg=18.5))
    last_row = 3
    for t in res.turbines:
        if t.row == last_row:
            assert t.yaw_deg == 0.0
            assert t.wake_deflection_m == 0.0
        else:
            assert t.yaw_deg > 0.0
            assert t.wake_deflection_m > 0.0


def test_yaw_steering_disabled_has_zero_yaw_and_zero_deflection() -> None:
    res = simulate_wake_array(WakeArrayRequest(layout="aligned", yaw_steering_enabled=False))
    assert all(t.yaw_deg == 0.0 for t in res.turbines)
    assert all(t.wake_deflection_m == 0.0 for t in res.turbines)
    assert res.total_gain_vs_aligned_pct == 0.0


def test_first_row_turbines_have_zero_wake_deficit_at_zero_wind_dir() -> None:
    res = simulate_wake_array(WakeArrayRequest(wind_direction_deg=0.0))
    row0 = [t for t in res.turbines if t.row == 0]
    assert len(row0) == 5
    assert all(t.wake_deficit_pct == 0.0 for t in row0)
    assert all(math.isclose(t.inflow_ms, 9.8, rel_tol=1e-4) for t in row0)


def test_wake_array_betz_cap_flag_triggers_above_16_27() -> None:
    capped = simulate_wake_array(WakeArrayRequest(power_coeff_cp=0.68))
    uncapped = simulate_wake_array(WakeArrayRequest(power_coeff_cp=0.48))
    assert capped.betz_capped is True
    assert math.isclose(capped.effective_cp, BETZ_LIMIT, rel_tol=1e-5)
    assert uncapped.betz_capped is False
    assert math.isclose(uncapped.effective_cp, 0.48, rel_tol=1e-5)


def test_wider_streamwise_spacing_reduces_wake_loss() -> None:
    tight = simulate_wake_array(WakeArrayRequest(streamwise_spacing_d=4.0, yaw_steering_enabled=False))
    wide = simulate_wake_array(WakeArrayRequest(streamwise_spacing_d=9.0, yaw_steering_enabled=False))
    assert wide.wake_loss_pct < tight.wake_loss_pct
    assert wide.total_power_mw > tight.total_power_mw


def test_turbine_count_matches_rows_times_cols() -> None:
    res = simulate_wake_array(WakeArrayRequest(rows=3, cols=6))
    assert res.turbine_count == 18
    assert len(res.turbines) == 18
    assert res.installed_capacity_mw == 18 * 15.0


def test_wake_array_high_wind_reaches_rated_power_plateau() -> None:
    res = simulate_wake_array(WakeArrayRequest(freestream_wind_ms=20.0, yaw_steering_enabled=False))
    assert res.total_power_mw <= res.installed_capacity_mw
    assert res.capacity_factor_pct > 90.0


def test_wake_array_above_cutout_shuts_down() -> None:
    res = simulate_wake_array(WakeArrayRequest(freestream_wind_ms=27.5, layout="staggered", yaw_steering_enabled=False))
    row0 = [t for t in res.turbines if t.row == 0]
    assert all(t.power_mw == 0.0 for t in row0)


# --- 24h Renewable Grid Balancing & LFP BESS Solver ---

def test_grid_balance_returns_24_hours_0_to_23() -> None:
    res = balance_grid(GridBalanceRequest())
    assert len(res.hourly) == 24
    assert [h.hour for h in res.hourly] == list(range(24))


def test_grid_balance_hourly_power_conservation() -> None:
    res = balance_grid(GridBalanceRequest())
    for pt in res.hourly:
        supply = pt.offshore_wind_gw + pt.solar_pv_gw + pt.bess_discharge_gw + pt.residual_firming_gw
        sink = pt.demand_gw + pt.bess_charge_gw + pt.curtailment_gw
        assert math.isclose(supply, sink, abs_tol=0.005)


def test_grid_balance_soc_stays_strictly_within_limits() -> None:
    req = GridBalanceRequest(min_soc_pct=15.0, max_soc_pct=90.0, initial_soc_pct=50.0)
    res = balance_grid(req)
    for pt in res.hourly:
        assert 14.99 <= pt.soc_pct <= 90.01


def test_grid_balance_bess_power_limits_never_exceeded() -> None:
    req = GridBalanceRequest(bess_power_gw=1.8)
    res = balance_grid(req)
    for pt in res.hourly:
        assert pt.bess_charge_gw <= 1.801
        assert pt.bess_discharge_gw <= 1.801
        assert not (pt.bess_charge_gw > 0 and pt.bess_discharge_gw > 0)


def test_grid_balance_solar_is_zero_at_night() -> None:
    res = balance_grid(GridBalanceRequest())
    for h in [0, 1, 2, 3, 4, 5, 19, 20, 21, 22, 23]:
        assert res.hourly[h].solar_pv_gw == 0.0
    assert res.hourly[12].solar_pv_gw > 0.0


def test_grid_balance_higher_cloud_cover_reduces_solar() -> None:
    clear = balance_grid(GridBalanceRequest(cloud_cover_pct=5.0))
    overcast = balance_grid(GridBalanceRequest(cloud_cover_pct=90.0))
    assert overcast.total_solar_gwh < clear.total_solar_gwh


def test_grid_balance_wake_steering_boost_increases_wind_and_reduces_firming() -> None:
    base = balance_grid(GridBalanceRequest(wake_steering_boost_pct=0.0))
    steered = balance_grid(GridBalanceRequest(wake_steering_boost_pct=11.45))
    assert steered.total_wind_gwh > base.total_wind_gwh
    assert steered.renewable_penetration_pct >= base.renewable_penetration_pct


def test_grid_balance_larger_bess_reduces_curtailment_and_firming() -> None:
    small_bess = balance_grid(GridBalanceRequest(bess_power_gw=0.3, bess_energy_gwh=1.0, wind_capacity_gw=9.0, solar_capacity_gw=7.0))
    big_bess = balance_grid(GridBalanceRequest(bess_power_gw=4.0, bess_energy_gwh=20.0, wind_capacity_gw=9.0, solar_capacity_gw=7.0))
    assert big_bess.total_curtailment_gwh <= small_bess.total_curtailment_gwh
    assert big_bess.total_residual_firming_gwh <= small_bess.total_residual_firming_gwh


def test_grid_balance_co2_avoided_and_penetration_bounds() -> None:
    res = balance_grid(GridBalanceRequest())
    assert 0.0 <= res.renewable_penetration_pct <= 100.0
    assert res.avoided_co2_kt > 0.0
    assert res.grid_stability_grade in {"OPTIMAL_TIER_1", "STABLE_NOMINAL", "RESERVE_WATCH"}


def test_grid_balance_invalid_soc_bounds_rejected() -> None:
    with pytest.raises(ValueError):
        GridBalanceRequest(min_soc_pct=30.0, max_soc_pct=80.0, initial_soc_pct=20.0)


# --- NetCDF Metadata & GeoJSON Export ---

def test_export_forecast_netcdf_cf110_and_geojson_structure() -> None:
    res = export_forecast(ExportForecastRequest())
    assert res.schema_version == "3.0.0"
    assert res.netcdf_metadata["conventions"] == "CF-1.10"
    assert res.netcdf_metadata["dimensions"]["time"] == 24
    assert res.netcdf_metadata["dimensions"]["lead_day"] == 10
    assert res.netcdf_metadata["dimensions"]["turbine"] == 20
    assert res.geojson["type"] == "FeatureCollection"
    # 20 turbines + 1 jetstream LineString + 1 cyclone Point + 1 HVDC BESS hub = 23 features
    assert len(res.geojson["features"]) == 23


def test_export_forecast_geojson_roles_and_coordinates_valid() -> None:
    res = export_forecast(ExportForecastRequest())
    roles = {f["properties"]["role"] for f in res.geojson["features"]}
    assert roles == {"offshore_turbine", "planetary_jetstream", "cyclone_eye", "hvdc_bess_substation"}
    for feat in res.geojson["features"]:
        geom = feat["geometry"]
        if geom["type"] == "Point":
            lon, lat = geom["coordinates"]
            assert -180.0 <= lon <= 180.0
            assert -90.0 <= lat <= 90.0
        elif geom["type"] == "LineString":
            assert len(geom["coordinates"]) >= 25
            for lon, lat in geom["coordinates"]:
                assert -180.0 <= lon <= 180.0
                assert -90.0 <= lat <= 90.0
