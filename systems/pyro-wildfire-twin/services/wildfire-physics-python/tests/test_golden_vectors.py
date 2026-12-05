"""Shared tests/golden_vectors.json cross-language verification for FastAPI backend."""

from __future__ import annotations

import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.models import ExportGeoJsonRequest, SpreadSimulationRequest, TankerDispatchRequest
from app.physics import (
    compute_forecast_uncertainty,
    dispatch_tankers,
    export_incident_geojson,
    simulate_spread,
)

GOLDEN_PATH = Path(__file__).resolve().parents[3] / "tests" / "golden_vectors.json"
GOLDEN = json.loads(GOLDEN_PATH.read_text(encoding="utf-8"))
client = TestClient(app)


@pytest.mark.parametrize("case", GOLDEN["spread_vectors"], ids=lambda c: c["id"])
def test_golden_spread_vectors_exact_parity(case: dict):
    req = SpreadSimulationRequest(**case["request"])
    res = simulate_spread(req)
    exp = case["expected"]
    assert res.extinguished is exp["extinguished"]
    assert res.rate_of_spread_m_min == exp["rate_of_spread_m_min"]
    assert res.byram_intensity_kw_m == exp["byram_intensity_kw_m"]
    assert res.flame_length_m == exp["flame_length_m"]
    assert res.spotting_distance_m == exp["spotting_distance_m"]
    assert res.length_to_breadth_ratio == exp["length_to_breadth_ratio"]
    assert res.final_area_uncontained_ha == exp["final_area_uncontained_ha"]
    assert res.final_area_contained_ha == exp["final_area_contained_ha"]
    assert res.hectares_saved == exp["hectares_saved"]
    assert res.sha256_digest == exp["sha256_digest"]


@pytest.mark.parametrize("case", GOLDEN["extinction_vectors"], ids=lambda c: c["id"])
def test_golden_extinction_cutoff_vectors(case: dict):
    req = SpreadSimulationRequest(**case["request"])
    res = simulate_spread(req)
    exp = case["expected"]
    assert res.extinguished is True
    assert res.intermediates.moisture_damping_eta_m == 0.0
    assert res.rate_of_spread_m_min == 0.0
    assert res.byram_intensity_kw_m == 0.0
    assert res.flame_length_m == 0.0
    assert res.sha256_digest == exp["sha256_digest"]


@pytest.mark.parametrize("case", GOLDEN["elliptical_lb_vectors"], ids=lambda c: f"wind_{c['wind_speed_kmh']}")
def test_golden_elliptical_lb_vectors(case: dict):
    req = SpreadSimulationRequest(
        fuel_model_id="FM4_CHAPARRAL",
        wind_speed_kmh=case["wind_speed_kmh"],
        slope_deg=0.0,
    )
    res = simulate_spread(req)
    assert res.length_to_breadth_ratio == case["expected_lb_ratio"]
    assert res.rate_of_spread_m_min == case["expected_ros_m_min"]
    assert res.sha256_digest == case["expected_sha256"]


@pytest.mark.parametrize("case", GOLDEN["uncertainty_vectors"], ids=lambda c: c["id"])
def test_golden_forecast_uncertainty_vectors_and_http(case: dict):
    req = SpreadSimulationRequest(**case["request"])
    unc = compute_forecast_uncertainty(req)
    exp = case["expected"]
    assert unc.p10_ros_m_min == exp["p10_ros_m_min"]
    assert unc.p50_ros_m_min == exp["p50_ros_m_min"]
    assert unc.p90_ros_m_min == exp["p90_ros_m_min"]
    assert unc.p10_ros_m_min < unc.p50_ros_m_min < unc.p90_ros_m_min
    assert unc.p10_final_area_ha == exp["p10_final_area_ha"]
    assert unc.p50_final_area_ha == exp["p50_final_area_ha"]
    assert unc.p90_final_area_ha == exp["p90_final_area_ha"]
    assert unc.sha256_digest == exp["sha256_digest"]

    resp = client.post("/api/v1/forecast-uncertainty", json=case["request"])
    assert resp.status_code == 200
    assert resp.json()["sha256_digest"] == exp["sha256_digest"]


@pytest.mark.parametrize("case", GOLDEN["dispatch_vectors"], ids=lambda c: c["id"])
def test_golden_dispatch_vectors_exact_parity(case: dict):
    req = TankerDispatchRequest(**case["request"])
    res = dispatch_tankers(req)
    exp = case["expected"]
    assert res.required_line_length_m == exp["required_line_length_m"]
    assert res.deployed_line_length_m == exp["deployed_line_length_m"]
    assert res.barrier_holding_probability_pct == exp["barrier_holding_probability_pct"]
    assert res.total_mission_cost_usd == exp["total_mission_cost_usd"]
    assert res.sha256_digest == exp["sha256_digest"]


@pytest.mark.parametrize("case", GOLDEN["export_vectors"], ids=lambda c: c["id"])
def test_golden_export_vectors_exact_parity(case: dict):
    req = ExportGeoJsonRequest(**case["request"])
    exp_res = export_incident_geojson(req)
    exp = case["expected"]
    assert exp_res.cap_alert.severity == exp["severity"]
    assert exp_res.cap_alert.evacuation_radius_m == exp["evacuation_radius_m"]
    assert len(exp_res.geojson["features"]) == exp["feature_count"]
    assert exp_res.sha256_digest == exp["sha256_digest"]
