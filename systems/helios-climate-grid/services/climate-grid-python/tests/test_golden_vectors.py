"""Cross-language golden_vectors.json parity tests for Helios Climate Grid v4.0 FastAPI backend."""

from __future__ import annotations

import json
import math
import pathlib
import pytest
import yaml
from fastapi.testclient import TestClient

from app.main import app
from app.models import (
    AtmosphereRequest,
    ExportForecastRequest,
    GridBalanceRequest,
    WakeArrayRequest,
)
from app.physics import (
    BETZ_LIMIT,
    TROPICAL_SURFACE_DENSITY_KG_M3,
    balance_grid,
    export_forecast,
    holland_radial_pressure_hpa,
    holland_radial_wind_ms,
    holland_shape_parameter_b,
    jensen_single_wake_velocity,
    simulate_atmosphere,
    simulate_wake_array,
)

ROOT = pathlib.Path(__file__).resolve().parents[3]
GOLDEN = json.loads((ROOT / "tests" / "golden_vectors.json").read_text(encoding="utf-8"))
client = TestClient(app)


def _camel_to_snake_atmo(d: dict[str, object]) -> dict[str, object]:
    return {
        "latitude_deg": d["latitudeDeg"],
        "pressure_gradient_hpa_per_100km": d["pressureGradientHpaPer100km"],
        "altitude_km": d["altitudeKm"],
        "rossby_wavenumber": d["rossbyWavenumber"],
        "meridional_wavenumber": d["meridionalWavenumber"],
        "cyclone_central_pressure_hpa": d["cycloneCentralPressureHpa"],
        "ambient_pressure_hpa": d["ambientPressureHpa"],
        "ensemble_members": d["ensembleMembers"],
        "jet_base_speed_ms": d["jetBaseSpeedMs"],
    }


def _camel_to_snake_wake(d: dict[str, object]) -> dict[str, object]:
    return {
        "freestream_wind_ms": d["freestreamWindMs"],
        "rows": d["rows"],
        "cols": d["cols"],
        "rotor_diameter_m": d["rotorDiameterM"],
        "streamwise_spacing_d": d["streamwiseSpacingD"],
        "crosswind_spacing_d": d["crosswindSpacingD"],
        "wake_decay_k": d["wakeDecayK"],
        "thrust_coeff_ct": d["thrustCoeffCt"],
        "power_coeff_cp": d["powerCoeffCp"],
        "rated_power_mw": d["ratedPowerMw"],
        "air_density_kg_m3": d["airDensityKgM3"],
        "layout": d["layout"],
        "yaw_steering_enabled": d["yawSteeringEnabled"],
        "yaw_angle_deg": d["yawAngleDeg"],
        "wind_direction_deg": d["windDirectionDeg"],
    }


def _camel_to_snake_grid(d: dict[str, object]) -> dict[str, object]:
    return {
        "wind_capacity_gw": d["windCapacityGw"],
        "solar_capacity_gw": d["solarCapacityGw"],
        "hydro_capacity_gw": d.get("hydroCapacityGw", 0.0),
        "bess_power_gw": d["bessPowerGw"],
        "bess_energy_gwh": d["bessEnergyGwh"],
        "initial_soc_pct": d["initialSocPct"],
        "min_soc_pct": d["minSocPct"],
        "max_soc_pct": d["maxSocPct"],
        "round_trip_efficiency": d["roundTripEfficiency"],
        "peak_demand_gw": d["peakDemandGw"],
        "cloud_cover_pct": d["cloudCoverPct"],
        "wind_capacity_factor": d["windCapacityFactor"],
        "wake_steering_boost_pct": d["wakeSteeringBoostPct"],
    }


def test_golden_vectors_metadata_and_constants() -> None:
    assert GOLDEN["schemaVersion"] == "4.0.0"
    assert math.isclose(GOLDEN["constants"]["betzLimit"], BETZ_LIMIT, abs_tol=1e-6)
    assert GOLDEN["constants"]["bessConservationToleranceMwh"] == 1e-3


def test_openapi_version_aligned_to_4_0_0() -> None:
    spec = yaml.safe_load((ROOT / "openapi" / "openapi.yaml").read_text(encoding="utf-8"))
    assert spec["info"]["version"] == "4.0.0"


@pytest.mark.parametrize("vec", GOLDEN["rossbyAndGeostrophic"], ids=lambda v: v["id"])
def test_golden_rossby_geostrophic_physics_and_api(vec: dict) -> None:
    payload = _camel_to_snake_atmo(vec["input"])
    res = simulate_atmosphere(AtmosphereRequest(**payload))
    api_resp = client.post("/api/v1/simulate-atmosphere", json=payload)
    assert api_resp.status_code == 200
    api_body = api_resp.json()
    exp = vec["expected"]

    if "airDensityKgM3" in exp:
        assert math.isclose(res.air_density_kg_m3, exp["airDensityKgM3"], abs_tol=1e-4)
        assert math.isclose(api_body["air_density_kg_m3"], exp["airDensityKgM3"], abs_tol=1e-4)
    if "coriolisFRadS" in exp:
        assert math.isclose(res.coriolis_f_rad_s, exp["coriolisFRadS"], abs_tol=1e-8)
    if "coriolisDeflection" in exp:
        assert res.coriolis_deflection == exp["coriolisDeflection"]
    if "geostrophicWindMs" in exp:
        assert math.isclose(res.geostrophic_wind_ms, exp["geostrophicWindMs"], abs_tol=1e-2)
    if "rossbyWavelengthKm" in exp:
        assert math.isclose(res.rossby_wavelength_km, exp["rossbyWavelengthKm"], abs_tol=0.1)
    if "rossbyPhaseSpeedMs" in exp:
        assert math.isclose(res.rossby_phase_speed_ms, exp["rossbyPhaseSpeedMs"], abs_tol=1e-2)
    if exp.get("mustBeRetrograde"):
        assert res.rossby_phase_speed_ms < 0.0
        assert api_body["rossby_phase_speed_ms"] < 0.0
    if "synopticRegime" in exp:
        assert res.synoptic_regime == exp["synopticRegime"]
    if "hollandB" in exp:
        assert math.isclose(res.holland_b, exp["hollandB"], abs_tol=1e-4)
    if "hollandPeakWindMs" in exp:
        assert math.isclose(res.holland_peak_wind_ms, exp["hollandPeakWindMs"], abs_tol=1e-2)


@pytest.mark.parametrize("prof", GOLDEN["hollandCycloneProfiles"], ids=lambda p: p["id"])
def test_golden_holland_1980_radial_profile(prof: dict) -> None:
    b_val = holland_shape_parameter_b(prof["pressureDeficitHpa"])
    assert math.isclose(b_val, prof["hollandB"], abs_tol=1e-4)

    for sample in prof["samples"]:
        v = holland_radial_wind_ms(
            radius_km=sample["radiusKm"],
            rmw_km=prof["rmwKm"],
            pressure_deficit_hpa=prof["pressureDeficitHpa"],
            coriolis_f_rad_s=prof["coriolisFRadS"],
            air_density_kg_m3=TROPICAL_SURFACE_DENSITY_KG_M3,
            holland_b=b_val,
        )
        assert math.isclose(v, sample["windMs"], abs_tol=1e-3)


def test_holland_radial_pressure_monotonic_recovery() -> None:
    p0 = holland_radial_pressure_hpa(0.0, 35.0, 948.0, 1013.25)
    p1 = holland_radial_pressure_hpa(35.0, 35.0, 948.0, 1013.25)
    p2 = holland_radial_pressure_hpa(280.0, 35.0, 948.0, 1013.25)
    assert p0 == 948.0
    assert p0 < p1 < p2 <= 1013.25


def test_atmosphere_api_includes_12_point_holland_radial_profile() -> None:
    resp = client.post("/api/v1/simulate-atmosphere", json={})
    assert resp.status_code == 200
    body = resp.json()
    assert len(body["cyclone_radial_profile"]) == 12
    assert body["cyclone_radial_profile"][0]["wind_ms"] == 0.0
    assert body["holland_peak_wind_ms"] > 45.0


@pytest.mark.parametrize("vec", GOLDEN["jensenJimenezWake"], ids=lambda v: v["id"])
def test_golden_jensen_jimenez_wake_and_betz_cap(vec: dict) -> None:
    payload = _camel_to_snake_wake(vec["input"])
    res = simulate_wake_array(WakeArrayRequest(**payload))
    api_resp = client.post("/api/v1/wake-array", json=payload)
    assert api_resp.status_code == 200
    api_body = api_resp.json()
    exp = vec["expected"]

    assert res.effective_cp <= BETZ_LIMIT + 1e-6
    assert api_body["effective_cp"] <= BETZ_LIMIT + 1e-6

    if "totalPowerMw" in exp:
        assert math.isclose(res.total_power_mw, exp["totalPowerMw"], abs_tol=1e-2)
        assert math.isclose(api_body["total_power_mw"], exp["totalPowerMw"], abs_tol=1e-2)
    if "baselineAlignedPowerMw" in exp:
        assert math.isclose(res.baseline_aligned_power_mw, exp["baselineAlignedPowerMw"], abs_tol=1e-2)
    if "alignedYawSteeredPowerMw" in exp:
        assert math.isclose(res.aligned_yaw_steered_power_mw, exp["alignedYawSteeredPowerMw"], abs_tol=1e-2)
    if "yawSteeringAepGainPct" in exp:
        assert math.isclose(res.yaw_steering_aep_gain_pct, exp["yawSteeringAepGainPct"], abs_tol=1e-2)
    if "betzCapped" in exp:
        assert res.betz_capped is exp["betzCapped"]
    if exp.get("deltaPowerMwPositive"):
        assert (res.aligned_yaw_steered_power_mw - res.baseline_aligned_power_mw) > 0.0
    if exp.get("row4YawDeg") == 0.0:
        last_row = [t for t in res.turbines if t.row == vec["input"]["rows"] - 1]
        assert all(t.yaw_deg == 0.0 for t in last_row)
    if "singleWakeAt1000m" in exp:
        v_single = jensen_single_wake_velocity(
            vec["input"]["freestreamWindMs"],
            vec["input"]["thrustCoeffCt"],
            vec["input"]["wakeDecayK"],
            1000.0,
            vec["input"]["rotorDiameterM"],
        )
        assert math.isclose(v_single, exp["singleWakeAt1000m"], abs_tol=1e-5)


@pytest.mark.parametrize("vec", GOLDEN["gridBalance24h"], ids=lambda v: v["id"])
def test_golden_grid_24h_bess_conservation_under_1e_3_mwh(vec: dict) -> None:
    payload = _camel_to_snake_grid(vec["input"])
    res = balance_grid(GridBalanceRequest(**payload))
    api_resp = client.post("/api/v1/balance-grid", json=payload)
    assert api_resp.status_code == 200
    api_body = api_resp.json()
    exp = vec["expected"]

    tol = GOLDEN["constants"]["bessConservationToleranceMwh"]
    assert res.max_bess_conservation_error_mwh < tol
    assert api_body["max_bess_conservation_error_mwh"] < tol

    eta = math.sqrt(vec["input"]["roundTripEfficiency"])
    prev_mwh = (vec["input"]["initialSocPct"] / 100.0) * vec["input"]["bessEnergyGwh"] * 1000.0
    for pt in res.hourly:
        expected_delta = eta * pt.bess_charge_mwh - pt.bess_discharge_mwh / eta
        residual = abs((pt.soc_mwh - prev_mwh) - expected_delta)
        assert residual < tol
        assert pt.bess_conservation_error_mwh < tol
        prev_mwh = pt.soc_mwh

    if "renewablePenetrationPct" in exp:
        assert math.isclose(res.renewable_penetration_pct, exp["renewablePenetrationPct"], abs_tol=1e-2)
    if "avoidedCo2Kt" in exp:
        assert math.isclose(res.avoided_co2_kt, exp["avoidedCo2Kt"], abs_tol=1e-2)
    if "totalHydroGwh" in exp:
        assert math.isclose(res.total_hydro_gwh, exp["totalHydroGwh"], abs_tol=1e-2)
    if "gridStabilityGrade" in exp:
        assert res.grid_stability_grade == exp["gridStabilityGrade"]


def test_golden_export_sha256_parity_digest_and_api() -> None:
    ep = GOLDEN["exportParity"]
    req = ExportForecastRequest(
        scenario_name=ep["scenarioName"],
        origin_lat_deg=ep["originLatDeg"],
        origin_lon_deg=ep["originLonDeg"],
    )
    res = export_forecast(req)
    api_resp = client.post(
        "/api/v1/export-forecast",
        json={
            "scenario_name": ep["scenarioName"],
            "origin_lat_deg": ep["originLatDeg"],
            "origin_lon_deg": ep["originLonDeg"],
        },
    )
    assert api_resp.status_code == 200
    api_body = api_resp.json()
    assert res.summary["feature_count"] == ep["featureCount"]
    assert res.summary["sha256_parity_digest"] == ep["sha256ParityDigest"]
    assert api_body["summary"]["sha256_parity_digest"] == ep["sha256ParityDigest"]
    assert len(api_body["summary"]["sha256_parity_digest"]) == 64
