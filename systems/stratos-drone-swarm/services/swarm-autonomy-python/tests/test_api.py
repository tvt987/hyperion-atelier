from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_health_endpoint_ok() -> None:
    resp = client.get("/api/v1/health")
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "operational"
    assert body["service"] == "stratos-swarm-autonomy"
    assert body["engine_version"] == "3.0.0"
    assert body["min_drones"] == 16
    assert body["max_drones"] == 64
    assert len(body["supported_formations"]) == 4


def test_formations_endpoint_ok() -> None:
    resp = client.get("/api/v1/formations")
    assert resp.status_code == 200
    body = resp.json()
    assert len(body["formations"]) == 4
    ids = [f["id"] for f in body["formations"]]
    assert ids == ["v_wedge", "geodesic_dome", "search_grid", "orbit_ring"]


def test_simulate_swarm_default_payload() -> None:
    resp = client.post("/api/v1/simulate-swarm", json={})
    assert resp.status_code == 200
    body = resp.json()
    assert body["drone_count"] == 32
    assert body["formation"] == "v_wedge"
    assert body["collision_free"] is True
    assert len(body["drones"]) == 32
    assert len(body["telemetry"]) == 48
    assert body["uwb_covariance"]["active_anchors"] == 4
    assert body["consensus"]["quorum_safe"] is True


@pytest.mark.parametrize("formation", ["v_wedge", "geodesic_dome", "search_grid", "orbit_ring"])
def test_simulate_swarm_all_formations(formation: str) -> None:
    resp = client.post(
        "/api/v1/simulate-swarm",
        json={"drone_count": 24, "formation": formation, "steps": 24, "byzantine_count": 2},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["formation"] == formation
    assert body["collision_free"] is True
    assert body["consensus"]["quarantined_nodes"] == 2


def test_simulate_swarm_max_64_drones() -> None:
    resp = client.post(
        "/api/v1/simulate-swarm",
        json={"drone_count": 64, "formation": "geodesic_dome", "steps": 16, "byzantine_count": 4},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["drone_count"] == 64
    assert body["collision_free"] is True
    assert body["consensus"]["quarantined_nodes"] == 4


def test_simulate_swarm_rejects_out_of_range_drone_count() -> None:
    low = client.post("/api/v1/simulate-swarm", json={"drone_count": 8})
    high = client.post("/api/v1/simulate-swarm", json={"drone_count": 128})
    assert low.status_code == 422
    assert high.status_code == 422


def test_simulate_swarm_rejects_invalid_formation() -> None:
    resp = client.post("/api/v1/simulate-swarm", json={"formation": "triangle_invalid"})
    assert resp.status_code == 422


def test_inject_jamming_endpoint_shows_uwb_resilience_and_isolation() -> None:
    resp = client.post(
        "/api/v1/inject-jamming",
        json={
            "drone_count": 32,
            "formation": "v_wedge",
            "jamming_center": {"x": 4.0, "y": 40.0, "z": -6.0},
            "jamming_radius_m": 30.0,
            "jamming_power_dbm": 54.0,
            "byzantine_count": 3,
            "steps": 32,
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["collision_free_under_jamming"] is True
    assert body["jammed_gps_rmse_cm"] > body["baseline_gps_rmse_cm"]
    assert body["jammed_uwb_slam_rmse_cm"] < body["jammed_gps_rmse_cm"]
    assert body["localization_resilience_gain_x"] > 2.0
    assert len(body["quarantined_byzantine_ids"]) == 3
    assert body["quorum_safe"] is True


def test_inject_jamming_rejects_excessive_power() -> None:
    resp = client.post("/api/v1/inject-jamming", json={"jamming_power_dbm": 99.0})
    assert resp.status_code == 422


def test_export_mavlink_endpoint_returns_valid_qgc_plan() -> None:
    resp = client.post(
        "/api/v1/export-mavlink",
        json={
            "drone_count": 32,
            "formation": "orbit_ring",
            "home_lat": 10.7769,
            "home_lon": 106.7009,
            "home_alt_m": 8.0,
            "cruise_speed_mps": 13.5,
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["format"] == "QGroundControl.plan"
    assert body["geofence_nfz_included"] is True
    assert body["waypoint_count"] >= 18
    assert body["qgc_plan"]["mission"]["plannedHomePosition"] == [10.7769, 106.7009, 8.0]


def test_export_mavlink_rejects_invalid_coordinates() -> None:
    resp = client.post("/api/v1/export-mavlink", json={"home_lat": 120.0})
    assert resp.status_code == 422


def test_cors_allows_github_pages_origin() -> None:
    resp = client.options(
        "/api/v1/health",
        headers={
            "Origin": "https://tvt987.github.io",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert resp.status_code == 200
    assert resp.headers.get("access-control-allow-origin") == "https://tvt987.github.io"
