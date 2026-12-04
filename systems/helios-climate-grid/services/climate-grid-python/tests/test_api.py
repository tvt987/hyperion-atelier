"""FastAPI TestClient integration tests for all 5 Helios Climate Grid endpoints."""

from __future__ import annotations

import pathlib
import yaml
from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


# --- 1. Health Endpoint ---

def test_health_endpoint_ok() -> None:
    resp = client.get("/api/v1/health")
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "ok"
    assert data["service"] == "helios-climate-grid-python"
    assert data["version"] == "3.0.0"
    assert abs(data["betz_limit"] - 16.0 / 27.0) < 1e-5
    assert abs(data["earth_omega_rad_s"] - 7.2921159e-5) < 1e-10


def test_health_method_not_allowed_on_post() -> None:
    resp = client.post("/api/v1/health")
    assert resp.status_code == 405


# --- 2. Simulate Atmosphere Endpoint ---

def test_simulate_atmosphere_default_payload() -> None:
    resp = client.post("/api/v1/simulate-atmosphere", json={})
    assert resp.status_code == 200
    body = resp.json()
    assert body["coriolis_deflection"] == "RIGHT_NORTHERN"
    assert body["geostrophic_wind_ms"] > 40.0
    assert len(body["ensemble_skill"]) == 10
    assert body["ai_skillful_days"] > body["nwp_skillful_days"]


def test_simulate_atmosphere_southern_hemisphere() -> None:
    resp = client.post(
        "/api/v1/simulate-atmosphere",
        json={"latitude_deg": -38.0, "pressure_gradient_hpa_per_100km": 2.6, "rossby_wavenumber": 4},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["coriolis_f_rad_s"] < 0
    assert body["coriolis_deflection"] == "LEFT_SOUTHERN"


def test_simulate_atmosphere_extreme_cyclone() -> None:
    resp = client.post(
        "/api/v1/simulate-atmosphere",
        json={"cyclone_central_pressure_hpa": 885.0, "ambient_pressure_hpa": 1015.0},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["cyclone_category"] == "CAT_5_EXTREME"
    assert body["cyclone_peak_wind_ms"] > 70.0


def test_simulate_atmosphere_rejects_invalid_latitude() -> None:
    resp = client.post("/api/v1/simulate-atmosphere", json={"latitude_deg": 95.0})
    assert resp.status_code == 422


def test_simulate_atmosphere_rejects_invalid_wavenumber() -> None:
    resp = client.post("/api/v1/simulate-atmosphere", json={"rossby_wavenumber": 15})
    assert resp.status_code == 422


def test_simulate_atmosphere_rejects_negative_gradient() -> None:
    resp = client.post("/api/v1/simulate-atmosphere", json={"pressure_gradient_hpa_per_100km": -1.0})
    assert resp.status_code == 422


def test_simulate_atmosphere_rejects_excessive_altitude() -> None:
    resp = client.post("/api/v1/simulate-atmosphere", json={"altitude_km": 40.0})
    assert resp.status_code == 422


# --- 3. Wake Array Endpoint ---

def test_wake_array_default_payload() -> None:
    resp = client.post("/api/v1/wake-array", json={})
    assert resp.status_code == 200
    body = resp.json()
    assert body["turbine_count"] == 20
    assert 11.0 <= body["yaw_steering_aep_gain_pct"] <= 12.0
    assert body["betz_capped"] is False
    assert len(body["turbines"]) == 20


def test_wake_array_staggered_layout() -> None:
    resp = client.post(
        "/api/v1/wake-array",
        json={"layout": "staggered", "yaw_steering_enabled": True, "yaw_angle_deg": 18.5},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["layout"] == "staggered"
    assert body["total_power_mw"] > body["aligned_yaw_steered_power_mw"]
    assert body["total_gain_vs_aligned_pct"] > body["yaw_steering_aep_gain_pct"]


def test_wake_array_unsteered_aligned_matches_baseline() -> None:
    resp = client.post(
        "/api/v1/wake-array",
        json={"layout": "aligned", "yaw_steering_enabled": False},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["total_power_mw"] == body["baseline_aligned_power_mw"]
    assert body["total_gain_vs_aligned_pct"] == 0.0


def test_wake_array_betz_cap_enforced_via_api() -> None:
    resp = client.post("/api/v1/wake-array", json={"power_coeff_cp": 0.72})
    assert resp.status_code == 200
    body = resp.json()
    assert body["betz_capped"] is True
    assert abs(body["effective_cp"] - 16.0 / 27.0) < 1e-5


def test_wake_array_angled_wind_direction() -> None:
    resp = client.post("/api/v1/wake-array", json={"wind_direction_deg": 22.0})
    assert resp.status_code == 200
    body = resp.json()
    assert body["total_power_mw"] > 0.0
    assert body["avg_inflow_ms"] <= 9.8


def test_wake_array_rejects_invalid_layout() -> None:
    resp = client.post("/api/v1/wake-array", json={"layout": "hexagonal"})
    assert resp.status_code == 422


def test_wake_array_rejects_out_of_range_yaw() -> None:
    resp = client.post("/api/v1/wake-array", json={"yaw_angle_deg": 60.0})
    assert resp.status_code == 422


def test_wake_array_rejects_too_many_rows() -> None:
    resp = client.post("/api/v1/wake-array", json={"rows": 25})
    assert resp.status_code == 422


# --- 4. Grid Balance Endpoint ---

def test_balance_grid_default_payload() -> None:
    resp = client.post("/api/v1/balance-grid", json={})
    assert resp.status_code == 200
    body = resp.json()
    assert len(body["hourly"]) == 24
    assert body["total_demand_gwh"] > 100.0
    assert body["renewable_penetration_pct"] > 50.0


def test_balance_grid_high_renewable_tier1_grade() -> None:
    resp = client.post(
        "/api/v1/balance-grid",
        json={
            "wind_capacity_gw": 11.0,
            "solar_capacity_gw": 8.0,
            "bess_power_gw": 5.0,
            "bess_energy_gwh": 24.0,
            "peak_demand_gw": 9.5,
            "cloud_cover_pct": 10.0,
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["renewable_penetration_pct"] >= 90.0
    assert body["grid_stability_grade"] == "OPTIMAL_TIER_1"


def test_balance_grid_low_renewable_reserve_watch() -> None:
    resp = client.post(
        "/api/v1/balance-grid",
        json={
            "wind_capacity_gw": 1.2,
            "solar_capacity_gw": 0.5,
            "bess_power_gw": 0.5,
            "bess_energy_gwh": 2.0,
            "peak_demand_gw": 15.0,
            "cloud_cover_pct": 85.0,
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["renewable_penetration_pct"] < 55.0
    assert body["grid_stability_grade"] == "RESERVE_WATCH"


def test_balance_grid_rejects_invalid_soc_range() -> None:
    resp = client.post(
        "/api/v1/balance-grid",
        json={"min_soc_pct": 35.0, "max_soc_pct": 85.0, "initial_soc_pct": 92.0},
    )
    assert resp.status_code == 422


def test_balance_grid_rejects_zero_bess_energy() -> None:
    resp = client.post("/api/v1/balance-grid", json={"bess_energy_gwh": 0.0})
    assert resp.status_code == 422


# --- 5. Export Forecast Endpoint ---

def test_export_forecast_default_payload() -> None:
    resp = client.post("/api/v1/export-forecast", json={})
    assert resp.status_code == 200
    body = resp.json()
    assert body["scenario_name"] == "HELIOS-NORTH-SEA-2026"
    assert body["netcdf_metadata"]["conventions"] == "CF-1.10"
    assert body["geojson"]["type"] == "FeatureCollection"
    assert body["summary"]["feature_count"] == 23


def test_export_forecast_custom_scenario_and_dimensions() -> None:
    resp = client.post(
        "/api/v1/export-forecast",
        json={
            "scenario_name": "SOUTH-CHINA-SEA-TYPHOON",
            "origin_lat_deg": 11.4,
            "origin_lon_deg": 109.2,
            "wake_array": {"rows": 3, "cols": 4, "layout": "staggered"},
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["scenario_name"] == "SOUTH-CHINA-SEA-TYPHOON"
    assert body["netcdf_metadata"]["dimensions"]["turbine"] == 12
    assert body["summary"]["feature_count"] == 15


def test_export_forecast_rejects_short_scenario_name() -> None:
    resp = client.post("/api/v1/export-forecast", json={"scenario_name": "X"})
    assert resp.status_code == 422


def test_export_forecast_manifest_digest_is_deterministic() -> None:
    r1 = client.post("/api/v1/export-forecast", json={"scenario_name": "DET-CHECK-01"}).json()
    r2 = client.post("/api/v1/export-forecast", json={"scenario_name": "DET-CHECK-01"}).json()
    assert r1["netcdf_metadata"]["sha256_manifest_digest"] == r2["netcdf_metadata"]["sha256_manifest_digest"]


# --- 6. Specs & Infrastructure YAML Validity ---

def test_openapi_yaml_valid_3_1_0() -> None:
    root = pathlib.Path(__file__).resolve().parents[3]
    spec_path = root / "openapi" / "openapi.yaml"
    assert spec_path.exists(), "openapi/openapi.yaml must exist"
    spec = yaml.safe_load(spec_path.read_text(encoding="utf-8"))
    assert spec["openapi"] == "3.1.0"
    expected_paths = {
        "/api/v1/health",
        "/api/v1/simulate-atmosphere",
        "/api/v1/wake-array",
        "/api/v1/balance-grid",
        "/api/v1/export-forecast",
    }
    assert expected_paths.issubset(set(spec["paths"].keys()))


def test_docker_compose_yaml_valid() -> None:
    root = pathlib.Path(__file__).resolve().parents[3]
    compose_path = root / "docker-compose.yml"
    assert compose_path.exists(), "docker-compose.yml must exist"
    compose = yaml.safe_load(compose_path.read_text(encoding="utf-8"))
    assert "services" in compose
    assert "climate-grid-api" in compose["services"]
