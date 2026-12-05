"""FastAPI TestClient integration & contract tests for QuakeSeismic v3.0 API."""

from __future__ import annotations

import xml.etree.ElementTree as ET
from pathlib import Path

import pytest
import yaml
from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


# ---------------------------------------------------------------------------
# 1. GET /api/v1/health
# ---------------------------------------------------------------------------
def test_health_endpoint_returns_200_and_metadata() -> None:
    resp = client.get("/api/v1/health")
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "ok"
    assert body["service"] == "quake-seismic-physics"
    assert body["version"] == "4.0.0"
    assert len(body["standards"]) >= 4
    assert body["timestamp_utc"].endswith("Z")


# ---------------------------------------------------------------------------
# 2. POST /api/v1/simulate-rupture
# ---------------------------------------------------------------------------
def test_simulate_rupture_default_payload() -> None:
    resp = client.post("/api/v1/simulate-rupture", json={})
    assert resp.status_code == 200
    data = resp.json()
    assert data["moment_magnitude"] == pytest.approx(7.31, abs=0.05)
    assert data["pga_g"] > data["pga_rock_g"]
    assert data["mmi_roman"] in {"VI", "VII", "VIII"}
    assert len(data["attenuation_profile"]) == 14


@pytest.mark.parametrize(
    ("name", "length", "width", "slip", "fault_type", "min_mw", "max_mw"),
    [
        ("San Andreas Strike-Slip", 65.0, 18.0, 2.8, "strike_slip", 7.1, 7.5),
        ("Tohoku Megathrust", 320.0, 95.0, 14.0, "reverse", 8.5, 9.1),
        ("Hayward Urban Shallow", 36.0, 12.0, 1.5, "strike_slip", 6.6, 7.0),
        ("Cascadia Subduction", 180.0, 60.0, 6.2, "reverse", 7.8, 8.4),
        ("Basin & Range Normal", 28.0, 11.0, 1.1, "normal", 6.3, 6.8),
    ],
)
def test_simulate_rupture_canonical_earthquakes(
    name: str,
    length: float,
    width: float,
    slip: float,
    fault_type: str,
    min_mw: float,
    max_mw: float,
) -> None:
    resp = client.post(
        "/api/v1/simulate-rupture",
        json={
            "event_name": name,
            "fault_length_km": length,
            "fault_width_km": width,
            "average_slip_m": slip,
            "fault_type": fault_type,
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["event_name"] == name
    assert min_mw <= body["moment_magnitude"] <= max_mw
    assert body["pga_g"] > 0


@pytest.mark.parametrize(
    "bad_payload",
    [
        {"fault_length_km": 1.0},
        {"fault_width_km": 0.5},
        {"average_slip_m": 0.0},
        {"vs30_m_s": 50.0},
        {"fault_type": "oblique_invalid"},
        {"vp_km_s": 4.8, "vs_km_s": 4.2},
        {"epicentral_distance_km": 500.0},
        {"latitude": 120.0},
    ],
)
def test_simulate_rupture_rejects_invalid_inputs_422(bad_payload: dict) -> None:
    resp = client.post("/api/v1/simulate-rupture", json=bad_payload)
    assert resp.status_code == 422


# ---------------------------------------------------------------------------
# 3. POST /api/v1/early-warning
# ---------------------------------------------------------------------------
def test_early_warning_default_payload() -> None:
    resp = client.post("/api/v1/early-warning", json={})
    assert resp.status_code == 200
    body = resp.json()
    assert body["p_arrival_s"] < body["s_arrival_s"] < body["surface_arrival_s"]
    assert body["sp_interval_s"] == pytest.approx(body["s_arrival_s"] - body["p_arrival_s"], abs=0.03)
    assert body["net_warning_lead_s"] > 0
    assert len(body["mitigation_actions"]) == 5
    assert len(body["seismogram"]) == 180


@pytest.mark.parametrize(
    ("distance_km", "expected_blind"),
    [
        (4.0, True),
        (80.0, False),
        (160.0, False),
    ],
)
def test_early_warning_blind_zone_vs_actionable(distance_km: float, expected_blind: bool) -> None:
    resp = client.post(
        "/api/v1/early-warning",
        json={
            "epicentral_distance_km": distance_km,
            "focal_depth_km": 6.0,
            "detection_latency_s": 2.5,
            "moment_magnitude": 7.2,
        },
    )
    assert resp.status_code == 200
    assert resp.json()["in_blind_zone"] is expected_blind


@pytest.mark.parametrize(
    "bad_payload",
    [
        {"vp_km_s": 5.0, "vs_km_s": 4.5},
        {"detection_latency_s": 0.1},
        {"moment_magnitude": 11.0},
        {"epicentral_distance_km": 0.2},
    ],
)
def test_early_warning_rejects_invalid_inputs_422(bad_payload: dict) -> None:
    resp = client.post("/api/v1/early-warning", json=bad_payload)
    assert resp.status_code == 422


# ---------------------------------------------------------------------------
# 4. POST /api/v1/building-isolation
# ---------------------------------------------------------------------------
def test_building_isolation_default_payload() -> None:
    resp = client.post("/api/v1/building-isolation", json={})
    assert resp.status_code == 200
    body = resp.json()
    assert body["stories"] == 10
    assert 65.0 <= body["drift_reduction_pct"] <= 78.0
    assert body["base_shear_reduction_pct"] > 60.0
    assert body["accel_reduction_pct"] > 50.0
    assert len(body["story_profiles"]) == 10
    assert len(body["response_spectrum"]) == 40


@pytest.mark.parametrize("stories", [3, 8, 14, 24])
def test_building_isolation_scales_across_story_heights(stories: int) -> None:
    resp = client.post(
        "/api/v1/building-isolation",
        json={"stories": stories, "pga_g": 0.38, "moment_magnitude": 7.4},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert len(body["story_profiles"]) == stories
    assert body["isolated_peak_drift_pct"] < body["fixed_peak_drift_pct"]


@pytest.mark.parametrize(
    "bad_payload",
    [
        {"stories": 1},
        {"stories": 50},
        {"pga_g": 4.0},
        {"isolator_period_s": 0.5},
        {"isolator_damping_ratio": 0.9},
    ],
)
def test_building_isolation_rejects_invalid_inputs_422(bad_payload: dict) -> None:
    resp = client.post("/api/v1/building-isolation", json=bad_payload)
    assert resp.status_code == 422


# ---------------------------------------------------------------------------
# 5. POST /api/v1/export-quakeml
# ---------------------------------------------------------------------------
def test_export_quakeml_endpoint_returns_valid_xml_and_geojson() -> None:
    resp = client.post(
        "/api/v1/export-quakeml",
        json={
            "rupture": {
                "event_name": "Tohoku Offshore Test",
                "fault_length_km": 220.0,
                "fault_width_km": 75.0,
                "average_slip_m": 8.0,
                "fault_type": "reverse",
            },
            "stories": 12,
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["moment_magnitude"] > 8.0
    assert len(body["sha256_digest"]) == 64
    ET.fromstring(body["quakeml_xml"])
    assert body["geojson_shakemap"]["type"] == "FeatureCollection"
    station_feats = [
        f for f in body["geojson_shakemap"]["features"] if f["properties"]["role"] == "station"
    ]
    assert len(station_feats) == 1
    assert station_feats[0]["properties"]["drift_reduction_pct"] > 50.0


def test_export_quakeml_rejects_invalid_nested_rupture_422() -> None:
    resp = client.post("/api/v1/export-quakeml", json={"rupture": {"fault_length_km": 0.1}})
    assert resp.status_code == 422


# ---------------------------------------------------------------------------
# 6. End-to-End Pipeline Consistency & CORS
# ---------------------------------------------------------------------------
def test_e2e_pipeline_rupture_to_eew_to_isolation_consistency() -> None:
    rup = client.post(
        "/api/v1/simulate-rupture",
        json={
            "fault_length_km": 95.0,
            "fault_width_km": 24.0,
            "average_slip_m": 3.5,
            "epicentral_distance_km": 32.0,
            "focal_depth_km": 10.0,
            "vs30_m_s": 240.0,
            "fault_type": "reverse",
        },
    ).json()
    eew = client.post(
        "/api/v1/early-warning",
        json={
            "epicentral_distance_km": 32.0,
            "focal_depth_km": 10.0,
            "moment_magnitude": rup["moment_magnitude"],
            "vs30_m_s": 240.0,
            "fault_type": "reverse",
        },
    ).json()
    iso = client.post(
        "/api/v1/building-isolation",
        json={
            "pga_g": rup["pga_g"],
            "moment_magnitude": rup["moment_magnitude"],
            "vs30_m_s": 240.0,
            "stories": 10,
        },
    ).json()
    assert eew["pga_g"] == pytest.approx(rup["pga_g"], abs=0.006)
    assert eew["mmi_roman"] == rup["mmi_roman"]
    assert iso["drift_reduction_pct"] > 60.0


def test_cors_preflight_allows_github_pages_origin() -> None:
    resp = client.options(
        "/api/v1/simulate-rupture",
        headers={
            "Origin": "https://tvt987.github.io",
            "Access-Control-Request-Method": "POST",
        },
    )
    assert resp.status_code == 200
    assert resp.headers.get("access-control-allow-origin") == "https://tvt987.github.io"


def test_openapi_and_docker_compose_yaml_valid_if_present() -> None:
    repo_root = Path(__file__).resolve().parents[3]
    openapi_path = repo_root / "openapi" / "openapi.yaml"
    compose_path = repo_root / "docker-compose.yml"
    if openapi_path.exists():
        spec = yaml.safe_load(openapi_path.read_text(encoding="utf-8"))
        assert spec["openapi"] == "3.1.0"
        for route in (
            "/api/v1/health",
            "/api/v1/simulate-rupture",
            "/api/v1/early-warning",
            "/api/v1/building-isolation",
            "/api/v1/optimize-isolation",
            "/api/v1/export-quakeml",
        ):
            assert route in spec["paths"]
    if compose_path.exists():
        compose = yaml.safe_load(compose_path.read_text(encoding="utf-8"))
        assert "services" in compose


def test_optimize_isolation_endpoint_and_quakeml_sha256() -> None:
    opt = client.post(
        "/api/v1/optimize-isolation",
        json={"pga_g": 0.35, "moment_magnitude": 7.31, "stories": 10, "max_moat_clearance_cm": 48.0},
    )
    assert opt.status_code == 200
    body = opt.json()
    assert 2.0 <= body["optimal_period_s"] <= 3.6
    assert 0.12 <= body["optimal_damping_ratio"] <= 0.28
    assert body["optimal_drift_reduction_pct"] >= 60.0
    assert body["optimal_moat_clearance_cm"] <= 48.01
    assert len(body["candidates"]) >= 10

    bad = client.post("/api/v1/optimize-isolation", json={"max_moat_clearance_cm": 5.0})
    assert bad.status_code == 422

    exp = client.post("/api/v1/export-quakeml", json={}).json()
    assert len(exp["quakeml_sha256"]) == 64
