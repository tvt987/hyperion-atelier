"""FastAPI TestClient integration & contract tests for Synapse Robotics IK API."""

from __future__ import annotations

import xml.etree.ElementTree as ET
import pytest
from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


# --- 1. /api/v1/health ---


def test_health_endpoint_returns_200_metadata() -> None:
    resp = client.get("/api/v1/health")
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "ok"
    assert body["service"] == "synapse-robotics-ik"
    assert body["version"] == "3.0.0"
    assert body["dof"] == 6
    assert "dls" in body["solvers"]
    assert "fabrik_hybrid" in body["solvers"]
    assert "quintic" in body["profiles"]
    assert "cubic" in body["profiles"]


def test_cors_allows_local_vite_preview_origin() -> None:
    resp = client.options(
        "/api/v1/health",
        headers={
            "Origin": "http://127.0.0.1:4262",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert resp.status_code == 200
    assert resp.headers.get("access-control-allow-origin") == "http://127.0.0.1:4262"


# --- 2. /api/v1/solve-ik ---


def test_solve_ik_default_payload_succeeds() -> None:
    resp = client.post("/api/v1/solve-ik", json={})
    assert resp.status_code == 200
    data = resp.json()
    assert data["converged"] is True
    assert data["position_error_mm"] < 1.5
    assert len(data["joints_deg"]) == 6
    assert len(data["joint_positions"]) == 7
    assert len(data["end_effector_transform"]) == 4
    assert "yoshikawa_w" in data["manipulability"]


@pytest.mark.parametrize("solver_mode", ["dls", "fabrik_hybrid"])
def test_solve_ik_both_solver_modes(solver_mode: str) -> None:
    resp = client.post(
        "/api/v1/solve-ik",
        json={
            "target_position": [0.44, -0.18, 0.42],
            "target_euler_deg": [180.0, 0.0, -10.0],
            "solver_mode": solver_mode,
            "damping": 0.04,
            "orientation_weight": 0.35,
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["solver_mode"] == solver_mode
    assert data["converged"] is True
    assert data["position_error_mm"] < 1.5


def test_solve_ik_respects_custom_seed_joints() -> None:
    resp = client.post(
        "/api/v1/solve-ik",
        json={
            "target_position": [0.46, 0.14, 0.44],
            "seed_joints_deg": [12.0, 58.0, -76.0, -12.0, -80.0, 5.0],
        },
    )
    assert resp.status_code == 200
    assert resp.json()["converged"] is True


def test_solve_ik_rejects_out_of_bounds_target_position() -> None:
    resp = client.post("/api/v1/solve-ik", json={"target_position": [5.0, 0.0, 0.5]})
    assert resp.status_code == 422


def test_solve_ik_rejects_out_of_range_seed_joints() -> None:
    resp = client.post(
        "/api/v1/solve-ik",
        json={"seed_joints_deg": [220.0, 0.0, 0.0, 0.0, 0.0, 0.0]},
    )
    assert resp.status_code == 422


def test_solve_ik_rejects_invalid_damping() -> None:
    resp = client.post("/api/v1/solve-ik", json={"damping": 0.0001})
    assert resp.status_code == 422


def test_solve_ik_rejects_invalid_solver_mode() -> None:
    resp = client.post("/api/v1/solve-ik", json={"solver_mode": "ccd_unknown"})
    assert resp.status_code == 422


def test_solve_ik_rejects_wrong_target_length() -> None:
    resp = client.post("/api/v1/solve-ik", json={"target_position": [0.4, 0.2]})
    assert resp.status_code == 422


def test_solve_ik_ellipsoid_and_singular_values_present() -> None:
    resp = client.post("/api/v1/solve-ik", json={"target_position": [0.45, 0.12, 0.48]})
    assert resp.status_code == 200
    m = resp.json()["manipulability"]
    assert len(m["singular_values"]) == 6
    assert len(m["ellipsoid_radii"]) == 3
    assert len(m["ellipsoid_axes"]) == 3
    assert m["singularity_status"] in {"nominal", "caution", "critical"}


# --- 3. /api/v1/plan-trajectory ---


def test_plan_trajectory_default_collision_free_detour() -> None:
    resp = client.post("/api/v1/plan-trajectory", json={})
    assert resp.status_code == 200
    data = resp.json()
    assert data["profile"] == "quintic"
    assert data["samples"] == 33
    assert data["detour_applied"] is True
    assert data["collision_free"] is True
    assert data["min_clearance_m"] >= 0.0
    assert len(data["waypoints"]) == 33


@pytest.mark.parametrize("profile", ["quintic", "cubic"])
def test_plan_trajectory_supports_both_profiles(profile: str) -> None:
    resp = client.post(
        "/api/v1/plan-trajectory",
        json={"profile": profile, "samples": 21, "duration_s": 2.4},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["profile"] == profile
    assert len(data["waypoints"]) == 21
    assert data["waypoints"][0]["time_s"] == 0.0
    assert abs(data["waypoints"][-1]["time_s"] - 2.4) < 1e-3


def test_plan_trajectory_waypoint_schema_completeness() -> None:
    resp = client.post("/api/v1/plan-trajectory", json={"samples": 15})
    assert resp.status_code == 200
    wp = resp.json()["waypoints"][7]
    for key in (
        "index",
        "time_s",
        "s_param",
        "target_position",
        "end_effector_position",
        "joints_deg",
        "joint_positions",
        "joint_velocities_deg_s",
        "joint_accelerations_deg_s2",
        "joint_torques_nm",
        "yoshikawa_w",
        "clearance_m",
    ):
        assert key in wp


def test_plan_trajectory_rejects_too_few_samples() -> None:
    resp = client.post("/api/v1/plan-trajectory", json={"samples": 5})
    assert resp.status_code == 422


def test_plan_trajectory_rejects_invalid_duration() -> None:
    resp = client.post("/api/v1/plan-trajectory", json={"duration_s": 0.1})
    assert resp.status_code == 422


def test_plan_trajectory_rejects_invalid_obstacle_radius() -> None:
    resp = client.post("/api/v1/plan-trajectory", json={"obstacle_radius_m": 0.9})
    assert resp.status_code == 422


def test_plan_trajectory_rejects_excessive_payload() -> None:
    resp = client.post("/api/v1/plan-trajectory", json={"payload_kg": 25.0})
    assert resp.status_code == 422


# --- 4. /api/v1/joint-dynamics ---


def test_joint_dynamics_default_payload_succeeds() -> None:
    resp = client.post("/api/v1/joint-dynamics", json={})
    assert resp.status_code == 200
    data = resp.json()
    assert data["payload_kg"] == 2.5
    assert len(data["joints"]) == 6
    assert data["peak_torque_nm"] > 0.0
    assert data["max_utilization_pct"] > 0.0
    assert "manipulability" in data


def test_joint_dynamics_high_payload_raises_utilization_and_thermal() -> None:
    r_light = client.post("/api/v1/joint-dynamics", json={"joints_deg": [0, 15, -20, 0, -90, 0], "payload_kg": 0.5})
    r_heavy = client.post("/api/v1/joint-dynamics", json={"joints_deg": [0, 15, -20, 0, -90, 0], "payload_kg": 9.5})
    assert r_light.status_code == 200
    assert r_heavy.status_code == 200
    assert r_heavy.json()["peak_torque_nm"] > r_light.json()["peak_torque_nm"]
    assert r_heavy.json()["max_thermal_load_pct"] > r_light.json()["max_thermal_load_pct"]


def test_joint_dynamics_with_velocities_and_accelerations() -> None:
    resp = client.post(
        "/api/v1/joint-dynamics",
        json={
            "joints_deg": [15.0, 55.0, -75.0, -10.0, -80.0, 10.0],
            "payload_kg": 3.0,
            "joint_velocities_deg_s": [45.0, 30.0, -40.0, 25.0, 15.0, 20.0],
            "joint_accelerations_deg_s2": [100.0, 80.0, -90.0, 60.0, 40.0, 50.0],
            "ambient_temp_c": 32.0,
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["total_electrical_power_w"] > 10.0
    assert all(j["winding_temp_c"] >= 32.0 for j in data["joints"])


def test_joint_dynamics_rejects_joint_outside_limits() -> None:
    resp = client.post(
        "/api/v1/joint-dynamics",
        json={"joints_deg": [0.0, 195.0, 0.0, 0.0, 0.0, 0.0]},
    )
    assert resp.status_code == 422


def test_joint_dynamics_rejects_negative_payload() -> None:
    resp = client.post("/api/v1/joint-dynamics", json={"payload_kg": -1.0})
    assert resp.status_code == 422


def test_joint_dynamics_rejects_wrong_velocity_length() -> None:
    resp = client.post("/api/v1/joint-dynamics", json={"joint_velocities_deg_s": [1.0, 2.0]})
    assert resp.status_code == 422


# --- 5. /api/v1/export-urdf ---


def test_export_urdf_with_trajectory_returns_xml_and_ros2_json() -> None:
    resp = client.post(
        "/api/v1/export-urdf",
        json={
            "joints_deg": [15.0, 60.0, -75.0, -15.0, -80.0, 10.0],
            "payload_kg": 3.0,
            "robot_name": "synapse_cobot_6dof",
            "include_trajectory": True,
            "samples": 15,
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["robot_name"] == "synapse_cobot_6dof"
    root = ET.fromstring(data["urdf_xml"])
    assert root.tag == "robot"
    assert len(data["dh_table"]) == 6
    assert len(data["ros2_moveit_trajectory"]["joint_trajectory"]["points"]) == 15


def test_export_urdf_without_trajectory_returns_single_waypoint() -> None:
    resp = client.post(
        "/api/v1/export-urdf",
        json={"include_trajectory": False, "payload_kg": 1.5},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert len(data["ros2_moveit_trajectory"]["joint_trajectory"]["points"]) == 1


def test_export_urdf_rejects_too_short_robot_name() -> None:
    resp = client.post("/api/v1/export-urdf", json={"robot_name": "a"})
    assert resp.status_code == 422


def test_openapi_schema_exposes_all_5_v1_routes() -> None:
    resp = client.get("/openapi.json")
    assert resp.status_code == 200
    paths = resp.json()["paths"]
    for route in (
        "/api/v1/health",
        "/api/v1/solve-ik",
        "/api/v1/plan-trajectory",
        "/api/v1/joint-dynamics",
        "/api/v1/export-urdf",
    ):
        assert route in paths
