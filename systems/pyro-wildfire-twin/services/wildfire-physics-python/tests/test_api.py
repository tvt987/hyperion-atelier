"""FastAPI TestClient integration & validation tests for all 5 PyroTwin v3.0 REST endpoints."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_health_endpoint_returns_200():
    resp = client.get("/api/v1/health")
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "healthy"
    assert body["service"] == "wildfire-physics-python"
    assert body["version"] == "3.0.0"
    assert body["fuel_models_loaded"] == 4


def test_fuel_models_endpoint_returns_4_anderson_models():
    resp = client.get("/api/v1/fuel-models")
    assert resp.status_code == 200
    models = resp.json()
    assert len(models) == 4
    ids = {m["id"] for m in models}
    assert ids == {"FM1_SHORT_GRASS", "FM4_CHAPARRAL", "FM8_TIMBER_LITTER", "FM12_SLASH"}


def test_simulate_spread_default_payload():
    resp = client.post("/api/v1/simulate-spread", json={})
    assert resp.status_code == 200
    data = resp.json()
    assert data["fuel_model"]["id"] == "FM4_CHAPARRAL"
    assert data["rate_of_spread_m_min"] > 0
    assert len(data["timeline"]) == 13
    assert len(data["sha256_digest"]) == 64


@pytest.mark.parametrize(
    "fuel_id",
    ["FM1_SHORT_GRASS", "FM4_CHAPARRAL", "FM8_TIMBER_LITTER", "FM12_SLASH"],
)
def test_simulate_spread_all_fuel_models_via_http(fuel_id: str):
    resp = client.post(
        "/api/v1/simulate-spread",
        json={
            "fuel_model_id": fuel_id,
            "wind_speed_kmh": 26.0,
            "wind_azimuth_deg": 60.0,
            "slope_deg": 14.0,
            "fuel_moisture_pct": 6.0,
            "duration_minutes": 90,
            "retardant_deployed": True,
            "retardant_drop_distance_m": 450.0,
            "retardant_coverage_level": 4,
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["fuel_model"]["id"] == fuel_id
    assert body["extinguished"] is False


def test_simulate_spread_extinguished_high_moisture_http():
    resp = client.post(
        "/api/v1/simulate-spread",
        json={"fuel_model_id": "FM1_SHORT_GRASS", "fuel_moisture_pct": 18.0},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["extinguished"] is True
    assert body["rate_of_spread_m_min"] == 0.0


def test_simulate_spread_without_retardant_saves_zero_hectares():
    resp = client.post(
        "/api/v1/simulate-spread",
        json={"retardant_deployed": False, "duration_minutes": 120},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["hectares_saved"] == 0.0
    assert body["final_area_contained_ha"] == body["final_area_uncontained_ha"]


@pytest.mark.parametrize(
    "invalid_payload",
    [
        {"fuel_model_id": "UNKNOWN_FUEL"},
        {"wind_speed_kmh": -5.0},
        {"wind_speed_kmh": 150.0},
        {"slope_deg": 65.0},
        {"fuel_moisture_pct": 0.5},
        {"duration_minutes": 5},
        {"retardant_coverage_level": 12},
        {"retardant_drop_distance_m": 50.0},
    ],
)
def test_simulate_spread_rejects_out_of_bounds_inputs_422(invalid_payload: dict):
    resp = client.post("/api/v1/simulate-spread", json=invalid_payload)
    assert resp.status_code == 422


@pytest.mark.parametrize("strategy", ["BALANCED", "VLAT_HEAVY", "RAPID_ATTACK"])
def test_dispatch_tankers_endpoint_all_strategies(strategy: str):
    resp = client.post(
        "/api/v1/dispatch-tankers",
        json={
            "fuel_model_id": "FM12_SLASH",
            "wind_speed_kmh": 34.0,
            "slope_deg": 20.0,
            "retardant_drop_distance_m": 750.0,
            "retardant_coverage_level": 6,
            "airtanker_base_distance_km": 55.0,
            "strategy": strategy,
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["strategy"] == strategy
    assert body["total_sorties"] >= 1
    assert len(body["allocations"]) >= 1
    assert body["deployed_line_length_m"] >= body["required_line_length_m"] * 0.99


@pytest.mark.parametrize(
    "invalid_dispatch",
    [
        {"strategy": "INVALID_MODE"},
        {"airtanker_base_distance_km": 2.0},
        {"airtanker_base_distance_km": 500.0},
        {"retardant_coverage_level": 0},
    ],
)
def test_dispatch_tankers_rejects_invalid_payloads_422(invalid_dispatch: dict):
    resp = client.post("/api/v1/dispatch-tankers", json=invalid_dispatch)
    assert resp.status_code == 422


def test_export_geojson_endpoint_returns_valid_geojson_and_cap():
    resp = client.post(
        "/api/v1/export-geojson",
        json={
            "incident_name": "CALDOR-SECTOR-48",
            "origin_lat": 38.7420,
            "origin_lon": -120.4180,
            "fuel_model_id": "FM4_CHAPARRAL",
            "wind_speed_kmh": 36.0,
            "wind_azimuth_deg": 55.0,
            "slope_deg": 22.0,
            "retardant_deployed": True,
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["incident_name"] == "CALDOR-SECTOR-48"
    assert body["geojson"]["type"] == "FeatureCollection"
    assert len(body["geojson"]["features"]) == 5
    assert body["cap_alert"]["identifier"] == "CAP-PYROTWIN-CALDOR-SECTOR-48"
    assert body["cap_alert"]["msg_type"] == "Alert"
    assert len(body["sha256_digest"]) == 64


def test_export_geojson_rejects_invalid_coordinates_422():
    resp = client.post(
        "/api/v1/export-geojson",
        json={"origin_lat": 95.0, "incident_name": "BAD-LAT"},
    )
    assert resp.status_code == 422


def test_export_geojson_rejects_short_incident_name_422():
    resp = client.post(
        "/api/v1/export-geojson",
        json={"incident_name": "X"},
    )
    assert resp.status_code == 422


def test_openapi_schema_endpoint_exposes_all_5_paths():
    resp = client.get("/api/v1/openapi.json")
    assert resp.status_code == 200
    paths = resp.json()["paths"]
    for expected in (
        "/api/v1/health",
        "/api/v1/fuel-models",
        "/api/v1/simulate-spread",
        "/api/v1/dispatch-tankers",
        "/api/v1/export-geojson",
    ):
        assert expected in paths
