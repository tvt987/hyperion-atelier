"""Cross-language golden_vectors.json verification for Python kinematics & FastAPI HTTP endpoints."""

from __future__ import annotations

import json
import math
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.kinematics import (
    DEFAULT_HOME_JOINTS_DEG,
    compare_ik_solvers,
    compute_jacobian,
    compute_joint_dynamics,
    compute_manipulability,
    export_urdf_and_ros2,
    forward_kinematics,
    optimize_cycle_safety_margin,
    plan_trajectory,
)
from app.main import app

GOLDEN_PATH = Path(__file__).resolve().parents[3] / "tests" / "golden_vectors.json"
GOLDEN: dict[str, Any] = json.loads(GOLDEN_PATH.read_text(encoding="utf-8"))
TOL = GOLDEN["tolerances"]
client = TestClient(app)


def test_golden_vectors_schema_is_loaded() -> None:
    assert GOLDEN["schemaVersion"] == "synapse-robotics-ik-golden-v1"
    assert len(GOLDEN["forwardKinematics"]) >= 5
    assert len(GOLDEN["inverseKinematicsComparison"]) == 6


@pytest.mark.parametrize("vec", GOLDEN["forwardKinematics"], ids=lambda v: v["id"])
def test_golden_forward_kinematics_and_manipulability(vec: dict[str, Any]) -> None:
    fk = forward_kinematics(vec["jointsDeg"])
    manip = compute_manipulability(compute_jacobian(fk))
    assert fk["joints_deg"] == vec["expectedJointsDeg"]
    for i in range(3):
        assert math.isclose(fk["end_effector_position"][i], vec["expectedTcpPos"][i], abs_tol=TOL["positionM"])
        assert math.isclose(manip["ellipsoid_radii"][i], vec["expectedEllipsoidRadii"][i], abs_tol=TOL["manipulability"])
    assert math.isclose(manip["yoshikawa_w"], vec["expectedYoshikawaW"], abs_tol=TOL["manipulability"])
    assert manip["singularity_status"] == vec["expectedSingularityStatus"]


@pytest.mark.parametrize("vec", GOLDEN["singularityProbes"], ids=lambda v: v["id"])
def test_golden_singularity_probes(vec: dict[str, Any]) -> None:
    manip = compute_manipulability(compute_jacobian(forward_kinematics(vec["jointsDeg"])))
    assert manip["singularity_status"] == vec["expectedSingularityStatus"]
    assert math.isclose(manip["yoshikawa_w"], vec["expectedYoshikawaW"], abs_tol=1e-4)
    assert math.isclose(manip["min_singular_value"], vec["expectedMinSingularValue"], abs_tol=1e-4)


@pytest.mark.parametrize("vec", GOLDEN["inverseKinematicsComparison"], ids=lambda v: v["id"])
def test_golden_ik_ab_comparison_engine_and_api(vec: dict[str, Any]) -> None:
    cmp_res = compare_ik_solvers(
        target_position=vec["targetPosition"],
        target_euler_deg=vec["targetEulerDeg"],
        damping=vec["damping"],
        orientation_weight=vec["orientationWeight"],
    )
    assert cmp_res["dls"]["converged"] is vec["expectedDls"]["converged"]
    assert cmp_res["fabrik_hybrid"]["converged"] is vec["expectedFabrik"]["converged"]
    assert cmp_res["recommended_solver"] == vec["expectedRecommendedSolver"]
    assert math.isclose(cmp_res["max_joint_delta_deg"], vec["expectedMaxJointDeltaDeg"], abs_tol=0.05)

    # Also verify live FastAPI /api/v1/compare-solvers HTTP contract
    resp = client.post(
        "/api/v1/compare-solvers",
        json={
            "target_position": vec["targetPosition"],
            "target_euler_deg": vec["targetEulerDeg"],
            "damping": vec["damping"],
            "orientation_weight": vec["orientationWeight"],
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["recommended_solver"] == vec["expectedRecommendedSolver"]
    assert body["dls"]["converged"] is vec["expectedDls"]["converged"]
    assert body["fabrik_hybrid"]["converged"] is vec["expectedFabrik"]["converged"]


@pytest.mark.parametrize("vec", GOLDEN["jointDynamics"], ids=lambda v: v["id"])
def test_golden_joint_dynamics_engine_and_api(vec: dict[str, Any]) -> None:
    dyn = compute_joint_dynamics(
        vec["jointsDeg"],
        payload_kg=vec["payloadKg"],
        joint_velocities_deg_s=vec["velDegS"],
        joint_accelerations_deg_s2=vec["accDegS2"],
        ambient_temp_c=vec["ambientTempC"],
    )
    assert math.isclose(dyn["peak_torque_nm"], vec["expectedPeakTorqueNm"], abs_tol=TOL["torqueNm"])
    assert math.isclose(dyn["max_utilization_pct"], vec["expectedMaxUtilPct"], abs_tol=0.1)
    assert math.isclose(dyn["total_electrical_power_w"], vec["expectedTotalPowerW"], abs_tol=0.2)
    for j in range(6):
        assert math.isclose(dyn["joints"][j]["total_torque_nm"], vec["expectedJointTorquesNm"][j], abs_tol=TOL["torqueNm"])
        assert math.isclose(dyn["joints"][j]["winding_temp_c"], vec["expectedWindingTempsC"][j], abs_tol=TOL["tempC"])


@pytest.mark.parametrize("vec", GOLDEN["trajectories"], ids=lambda v: v["id"])
def test_golden_trajectories_jerk_and_clearance(vec: dict[str, Any]) -> None:
    inp = vec["input"]
    exp = vec["expected"]
    plan = plan_trajectory(
        start_position=inp["startPosition"],
        goal_position=inp["goalPosition"],
        obstacle_center=inp["obstacleCenter"],
        obstacle_radius_m=inp["obstacleRadiusM"],
        safety_margin_m=inp["safetyMarginM"],
        duration_s=inp["durationS"],
        samples=inp["samples"],
        profile=inp["profile"],
        payload_kg=inp["payloadKg"],
        solver_mode=inp["solverMode"],
        damping=inp["damping"],
    )
    assert plan["detour_applied"] is exp["detourApplied"]
    assert plan["collision_free"] is exp["collisionFree"]
    assert math.isclose(plan["min_clearance_m"], exp["minClearanceM"], abs_tol=0.002)
    assert math.isclose(plan["path_length_m"], exp["pathLengthM"], abs_tol=0.002)
    assert math.isclose(plan["peak_joint_jerk_deg_s3"], exp["peakJointJerkDegS3"], abs_tol=5.0)
    assert math.isclose(plan["peak_winding_temp_c"], exp["peakWindingTempC"], abs_tol=0.2)
    assert math.isclose(plan["total_energy_j"], exp["totalEnergyJ"], abs_tol=2.0)


@pytest.mark.parametrize("vec", GOLDEN["cycleOptimizer"], ids=lambda v: v["id"])
def test_golden_cycle_optimizer_engine_and_api(vec: dict[str, Any]) -> None:
    inp = vec["input"]
    exp = vec["expected"]
    opt = optimize_cycle_safety_margin(
        start_position=inp["startPosition"],
        goal_position=inp["goalPosition"],
        obstacle_center=inp["obstacleCenter"],
        obstacle_radius_m=inp["obstacleRadiusM"],
        safety_margin_m=inp["safetyMarginM"],
        payload_kg=inp["payloadKg"],
    )
    assert opt["optimal_duration_s"] == exp["optimalDurationS"]
    assert opt["all_constraints_satisfied"] is exp["allConstraintsSatisfied"]
    assert len(opt["candidates"]) == exp["candidateCount"]

    resp = client.post(
        "/api/v1/optimize-cycle",
        json={
            "start_position": inp["startPosition"],
            "goal_position": inp["goalPosition"],
            "obstacle_center": inp["obstacleCenter"],
            "obstacle_radius_m": inp["obstacleRadiusM"],
            "safety_margin_m": inp["safetyMarginM"],
            "payload_kg": inp["payloadKg"],
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["optimal_duration_s"] == exp["optimalDurationS"]
    assert body["all_constraints_satisfied"] is exp["allConstraintsSatisfied"]


def test_export_urdf_api_includes_moveit_yaml_and_commissioning_report() -> None:
    resp = client.post(
        "/api/v1/export-urdf",
        json={
            "joints_deg": list(DEFAULT_HOME_JOINTS_DEG),
            "payload_kg": 3.0,
            "robot_name": "synapse_iso4_cobot",
            "include_trajectory": True,
            "samples": 15,
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert "ros2_moveit_yaml" in body
    assert "kinematics_solver: kdl_kinematics_plugin/KDLKinematicsPlugin" in body["ros2_moveit_yaml"]
    assert "commissioning_report_md" in body
    assert "ISO-Class-4 Workcell Commissioning Certificate" in body["commissioning_report_md"]


def test_export_urdf_function_yaml_and_report_parity() -> None:
    exp = export_urdf_and_ros2(DEFAULT_HOME_JOINTS_DEG, payload_kg=4.0, robot_name="cobot_cert_test")
    assert "robot_name: cobot_cert_test" in exp["ros2_moveit_yaml"]
    assert "shoulder_lift_joint:" in exp["ros2_moveit_yaml"]
    assert "Joint Servo Torque & Class-F Thermal Audit" in exp["commissioning_report_md"]


def test_optimize_cycle_endpoint_rejects_out_of_range_payload() -> None:
    resp = client.post("/api/v1/optimize-cycle", json={"payload_kg": 25.0})
    assert resp.status_code == 422


def test_compare_solvers_endpoint_rejects_invalid_damping() -> None:
    resp = client.post("/api/v1/compare-solvers", json={"damping": 0.0001})
    assert resp.status_code == 422


def test_openapi_schema_exposes_wave11_v1_routes() -> None:
    resp = client.get("/openapi.json")
    assert resp.status_code == 200
    paths = resp.json()["paths"]
    assert "/api/v1/compare-solvers" in paths
    assert "/api/v1/optimize-cycle" in paths
