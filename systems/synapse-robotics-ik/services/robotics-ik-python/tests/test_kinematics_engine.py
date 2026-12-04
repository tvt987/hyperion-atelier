"""Deep physics & numerical verification tests for Synapse Robotics 6-DOF kinematics engine."""

from __future__ import annotations

import math
import xml.etree.ElementTree as ET
import pytest

from app.kinematics import (
    COBOT_JOINTS,
    DEG_TO_RAD,
    DEFAULT_HOME_JOINTS_DEG,
    MAX_REACH_M,
    compute_arm_obstacle_clearance,
    compute_jacobian,
    compute_joint_dynamics,
    compute_manipulability,
    dh_matrix,
    euler_zyx_to_rot,
    export_urdf_and_ros2,
    fabrik_geometric_warm_start,
    forward_kinematics,
    mat4_mul,
    mat_det,
    orientation_error_axis_angle,
    plan_trajectory,
    point_to_segment_distance,
    rot_to_euler_zyx,
    solve_inverse_kinematics,
    solve_linear_system,
    symmetric_jacobi_eigen,
)


def _rot_det(r: list[list[float]]) -> float:
    return mat_det(r)


def _is_orthonormal(r: list[list[float]], tol: float = 1e-9) -> bool:
    for i in range(3):
        for j in range(3):
            dot = r[0][i] * r[0][j] + r[1][i] * r[1][j] + r[2][i] * r[2][j]
            expected = 1.0 if i == j else 0.0
            if abs(dot - expected) > tol:
                return False
    return abs(_rot_det(r) - 1.0) < tol


# --- 1. DH Forward Kinematics & Linear Algebra Tests ---


def test_cobot_has_6_dof_with_symmetric_180_limits() -> None:
    assert len(COBOT_JOINTS) == 6
    for spec in COBOT_JOINTS:
        assert spec.min_deg == -180.0
        assert spec.max_deg == 180.0
        assert spec.peak_torque_nm > 0.0


def test_dh_matrix_is_proper_se3_transform() -> None:
    m = dh_matrix(0.425, math.pi / 2.0, 0.180, 0.65)
    assert m[3] == [0.0, 0.0, 0.0, 1.0]
    rot = [row[:3] for row in m[:3]]
    assert _is_orthonormal(rot)


def test_euler_zyx_roundtrip_multiple_angles() -> None:
    cases = [
        (0.0, 0.0, 0.0),
        (0.4, -0.3, 0.8),
        (-1.2, 0.5, -0.7),
        (2.4, -0.2, 1.5),
    ]
    for r, p, y in cases:
        rot = euler_zyx_to_rot(r, p, y)
        assert _is_orthonormal(rot)
        r2, p2, y2 = rot_to_euler_zyx(rot)
        assert math.isclose(r, r2, abs_tol=1e-7)
        assert math.isclose(p, p2, abs_tol=1e-7)
        assert math.isclose(y, y2, abs_tol=1e-7)


def test_orientation_error_zero_for_identical_rotations() -> None:
    rot = euler_zyx_to_rot(0.5, -0.4, 1.1)
    err = orientation_error_axis_angle(rot, rot)
    assert math.sqrt(sum(c * c for c in err)) < 1e-10


def test_orientation_error_matches_known_z_rotation() -> None:
    r0 = euler_zyx_to_rot(0.0, 0.0, 0.0)
    r1 = euler_zyx_to_rot(0.0, 0.0, 0.6)
    err = orientation_error_axis_angle(r0, r1)
    assert abs(err[0]) < 1e-8
    assert abs(err[1]) < 1e-8
    assert math.isclose(err[2], 0.6, abs_tol=1e-6)


def test_forward_kinematics_zero_angles_exact_geometry() -> None:
    fk = forward_kinematics([0.0, 0.0, 0.0, 0.0, 0.0, 0.0])
    assert len(fk["transforms"]) == 7
    assert len(fk["joint_positions"]) == 7
    assert fk["joint_positions"][0] == [0.0, 0.0, 0.0]
    assert math.isclose(fk["joint_positions"][1][2], 0.180, abs_tol=1e-9)
    # Fully stretched horizontal along +X for J2, J3
    assert math.isclose(fk["joint_positions"][2][0], 0.425, abs_tol=1e-9)
    assert math.isclose(fk["joint_positions"][3][0], 0.425 + 0.392, abs_tol=1e-9)
    assert _is_orthonormal(fk["end_effector_rotation"])


def test_forward_kinematics_clamps_out_of_range_joints() -> None:
    fk = forward_kinematics([250.0, -240.0, 45.0, -20.0, 300.0, -181.0])
    assert fk["joints_deg"][0] == 180.0
    assert fk["joints_deg"][1] == -180.0
    assert fk["joints_deg"][4] == 180.0
    assert fk["joints_deg"][5] == -180.0


def test_forward_kinematics_rejects_wrong_dof_count() -> None:
    with pytest.raises(ValueError):
        forward_kinematics([0.0, 10.0, 20.0])


def test_forward_kinematics_base_yaw_rotates_xy_cleanly() -> None:
    fk0 = forward_kinematics([0.0, 50.0, -70.0, 0.0, -90.0, 0.0])
    fk90 = forward_kinematics([90.0, 50.0, -70.0, 0.0, -90.0, 0.0])
    p0 = fk0["end_effector_position"]
    p90 = fk90["end_effector_position"]
    assert math.isclose(p90[0], -p0[1], abs_tol=1e-6)
    assert math.isclose(p90[1], p0[0], abs_tol=1e-6)
    assert math.isclose(p90[2], p0[2], abs_tol=1e-6)


def test_jacobian_linear_part_matches_central_finite_difference() -> None:
    q0 = [22.0, 58.0, -72.0, -18.0, -82.0, 14.0]
    fk0 = forward_kinematics(q0)
    jac = compute_jacobian(fk0)
    eps_rad = 1e-5
    eps_deg = eps_rad / DEG_TO_RAD

    for j in range(6):
        qp = list(q0)
        qm = list(q0)
        qp[j] += eps_deg
        qm[j] -= eps_deg
        pp = forward_kinematics(qp)["end_effector_position"]
        pm = forward_kinematics(qm)["end_effector_position"]
        for axis in range(3):
            fd = (pp[axis] - pm[axis]) / (2.0 * eps_rad)
            assert math.isclose(jac[axis][j], fd, abs_tol=1e-5)


def test_symmetric_jacobi_eigen_recovers_diagonal_values() -> None:
    mat = [[5.0, 0.0, 0.0], [0.0, 2.0, 0.0], [0.0, 0.0, 9.0]]
    vals, vecs = symmetric_jacobi_eigen(mat)
    assert math.isclose(vals[0], 9.0, abs_tol=1e-9)
    assert math.isclose(vals[1], 5.0, abs_tol=1e-9)
    assert math.isclose(vals[2], 2.0, abs_tol=1e-9)
    assert _is_orthonormal(vecs) or abs(abs(_rot_det(vecs)) - 1.0) < 1e-8


def test_solve_linear_system_exact() -> None:
    a = [[4.0, 1.0, 2.0], [3.0, 5.0, 1.0], [1.0, 1.0, 3.0]]
    b = [4.0, 7.0, 3.0]
    x = solve_linear_system(a, b)
    for r in range(3):
        lhs = sum(a[r][c] * x[c] for c in range(3))
        assert math.isclose(lhs, b[r], abs_tol=1e-10)


def test_mat4_mul_associative() -> None:
    a = dh_matrix(0.2, 0.4, 0.1, 0.3)
    b = dh_matrix(0.3, -0.5, 0.2, -0.4)
    c = dh_matrix(0.1, 0.2, 0.3, 0.5)
    lhs = mat4_mul(mat4_mul(a, b), c)
    rhs = mat4_mul(a, mat4_mul(b, c))
    for i in range(4):
        for j in range(4):
            assert math.isclose(lhs[i][j], rhs[i][j], abs_tol=1e-12)


# --- 2. Yoshikawa Manipulability & Singularity Tests ---


def test_yoshikawa_manipulability_nominal_at_home_pose() -> None:
    fk = forward_kinematics(DEFAULT_HOME_JOINTS_DEG)
    manip = compute_manipulability(compute_jacobian(fk))
    assert manip["yoshikawa_w"] > 0.015
    assert manip["translational_w"] > 0.01
    assert manip["singularity_status"] == "nominal"
    assert len(manip["singular_values"]) == 6
    assert manip["singular_values"] == sorted(manip["singular_values"], reverse=True)


def test_yoshikawa_manipulability_drops_to_zero_at_wrist_singularity() -> None:
    # When J5 = 0 deg, J4 and J6 axes align -> wrist singularity!
    fk_sing = forward_kinematics([0.0, 45.0, -60.0, 15.0, 0.0, 0.0])
    manip = compute_manipulability(compute_jacobian(fk_sing))
    assert manip["yoshikawa_w"] < 0.002
    assert manip["singularity_status"] == "critical"


def test_yoshikawa_manipulability_drops_at_fully_extended_elbow_singularity() -> None:
    # When J3 = 0 deg, shoulder + elbow fully extended -> reach boundary singularity!
    fk_ext = forward_kinematics([0.0, 10.0, 0.0, -10.0, -90.0, 0.0])
    manip = compute_manipulability(compute_jacobian(fk_ext))
    assert manip["yoshikawa_w"] < 0.004
    assert manip["singularity_status"] == "critical"


def test_ellipsoid_radii_positive_and_ordered() -> None:
    fk = forward_kinematics([20.0, 55.0, -80.0, -15.0, -85.0, 5.0])
    manip = compute_manipulability(compute_jacobian(fk))
    radii = manip["ellipsoid_radii"]
    assert len(radii) == 3
    assert radii[0] >= radii[1] >= radii[2] >= 0.0
    assert len(manip["ellipsoid_axes"]) == 3


# --- 3. DLS & FABRIK Inverse Kinematics Tests ---


@pytest.mark.parametrize(
    "target_pos",
    [
        [0.45, 0.15, 0.42],
        [0.38, -0.24, 0.36],
        [0.52, 0.05, 0.55],
        [0.32, 0.30, 0.48],
        [0.48, -0.18, 0.28],
    ],
)
def test_dls_ik_converges_across_workspace_targets(target_pos: list[float]) -> None:
    res = solve_inverse_kinematics(target_position=target_pos, solver_mode="dls")
    assert res["converged"] is True
    assert res["position_error_mm"] < 1.5
    assert all(-180.0 <= q <= 180.0 for q in res["joints_deg"])


@pytest.mark.parametrize(
    "target_pos",
    [
        [0.44, 0.18, 0.44],
        [0.36, -0.22, 0.38],
        [0.50, -0.05, 0.52],
    ],
)
def test_fabrik_hybrid_ik_converges_cleanly(target_pos: list[float]) -> None:
    res = solve_inverse_kinematics(target_position=target_pos, solver_mode="fabrik_hybrid")
    assert res["solver_mode"] == "fabrik_hybrid"
    assert res["converged"] is True
    assert res["position_error_mm"] < 1.5
    assert all(-180.0 <= q <= 180.0 for q in res["joints_deg"])


def test_ik_roundtrip_from_known_fk_pose() -> None:
    true_q = [28.0, 52.0, -76.0, -10.0, -84.0, 18.0]
    fk = forward_kinematics(true_q)
    res = solve_inverse_kinematics(
        target_position=fk["end_effector_position"],
        target_euler_deg=fk["end_effector_euler_deg"],
        seed_joints_deg=[20.0, 60.0, -70.0, -15.0, -80.0, 10.0],
        orientation_weight=0.5,
    )
    assert res["converged"] is True
    assert res["position_error_mm"] < 1.5
    assert res["orientation_error_deg"] < 1.2


def test_ik_handles_unreachable_target_gracefully_without_nan() -> None:
    res = solve_inverse_kinematics(target_position=[1.15, 0.0, 0.50], damping=0.05)
    assert res["reachable_estimate"] is False
    assert res["converged"] is False
    assert all(math.isfinite(q) for q in res["joints_deg"])
    assert all(-180.0 <= q <= 180.0 for q in res["joints_deg"])


def test_fabrik_warm_start_produces_valid_joint_limits() -> None:
    rot = euler_zyx_to_rot(math.pi, 0.0, 0.2)
    seed = fabrik_geometric_warm_start((0.46, 0.14, 0.40), rot, elbow_up=True)
    assert len(seed) == 6
    assert all(-180.0 <= q <= 180.0 for q in seed)


def test_ik_position_only_mode_orientation_weight_zero() -> None:
    res = solve_inverse_kinematics(
        target_position=[0.46, 0.10, 0.45],
        orientation_weight=0.0,
    )
    assert res["converged"] is True
    assert res["position_error_mm"] < 1.5


# --- 4. Trajectory Planning & 3D Spherical Obstacle Avoidance Tests ---


def test_point_to_segment_distance_exact() -> None:
    assert math.isclose(point_to_segment_distance((0.5, 1.0, 0.0), (0.0, 0.0, 0.0), (1.0, 0.0, 0.0)), 1.0, abs_tol=1e-9)
    assert math.isclose(point_to_segment_distance((2.0, 0.0, 0.0), (0.0, 0.0, 0.0), (1.0, 0.0, 0.0)), 1.0, abs_tol=1e-9)
    assert math.isclose(point_to_segment_distance((0.0, 0.0, 0.0), (0.0, 0.0, 0.0), (0.0, 0.0, 0.0)), 0.0, abs_tol=1e-9)


def test_quintic_trajectory_triggers_detour_and_avoids_central_obstacle() -> None:
    plan = plan_trajectory(
        start_position=[0.42, -0.26, 0.36],
        goal_position=[0.42, 0.26, 0.38],
        obstacle_center=[0.42, 0.0, 0.38],
        obstacle_radius_m=0.10,
        safety_margin_m=0.03,
        duration_s=3.0,
        samples=31,
        profile="quintic",
    )
    assert plan["detour_applied"] is True
    assert plan["collision_free"] is True
    assert plan["min_clearance_m"] >= 0.0
    assert plan["path_length_m"] > 0.52  # Curved arc longer than straight chord


def test_trajectory_no_detour_when_obstacle_far_away() -> None:
    plan = plan_trajectory(
        start_position=[0.42, -0.22, 0.40],
        goal_position=[0.42, 0.22, 0.42],
        obstacle_center=[-0.55, 0.0, 0.35],
        obstacle_radius_m=0.08,
        safety_margin_m=0.03,
        samples=21,
        profile="quintic",
    )
    assert plan["detour_applied"] is False
    assert plan["collision_free"] is True
    assert plan["min_clearance_m"] > 0.4


def test_quintic_boundary_conditions_zero_start_and_end_velocity_acceleration() -> None:
    plan = plan_trajectory(
        start_position=[0.40, -0.20, 0.42],
        goal_position=[0.40, 0.20, 0.42],
        obstacle_center=[-0.6, 0.0, 0.4],
        samples=25,
        profile="quintic",
    )
    wps = plan["waypoints"]
    assert wps[0]["s_param"] == 0.0
    assert wps[-1]["s_param"] == 1.0
    assert wps[0]["joint_velocities_deg_s"] == [0.0] * 6
    assert wps[-1]["joint_velocities_deg_s"] == [0.0] * 6
    assert wps[0]["joint_accelerations_deg_s2"] == [0.0] * 6
    assert wps[-1]["joint_accelerations_deg_s2"] == [0.0] * 6


def test_cubic_vs_quintic_profiles_differ_in_mid_velocity() -> None:
    args = dict(
        start_position=[0.42, -0.24, 0.42],
        goal_position=[0.42, 0.24, 0.42],
        obstacle_center=[-0.6, 0.0, 0.4],
        duration_s=2.5,
        samples=25,
    )
    quintic = plan_trajectory(**args, profile="quintic")
    cubic = plan_trajectory(**args, profile="cubic")
    # Quintic has steeper mid-span peak velocity (1.875x vs 1.5x average)
    assert quintic["peak_joint_velocity_deg_s"] > cubic["peak_joint_velocity_deg_s"]


def test_shorter_duration_increases_peak_joint_velocity() -> None:
    slow = plan_trajectory(
        start_position=[0.42, -0.24, 0.40],
        goal_position=[0.42, 0.24, 0.40],
        obstacle_center=[-0.6, 0.0, 0.4],
        duration_s=4.0,
        samples=21,
    )
    fast = plan_trajectory(
        start_position=[0.42, -0.24, 0.40],
        goal_position=[0.42, 0.24, 0.40],
        obstacle_center=[-0.6, 0.0, 0.4],
        duration_s=1.5,
        samples=21,
    )
    assert fast["peak_joint_velocity_deg_s"] > slow["peak_joint_velocity_deg_s"] * 2.0


def test_arm_obstacle_clearance_detects_collision_when_sphere_on_link() -> None:
    fk = forward_kinematics(DEFAULT_HOME_JOINTS_DEG)
    mid_upper = [
        0.5 * (fk["joint_positions"][1][k] + fk["joint_positions"][2][k])
        for k in range(3)
    ]
    clearance = compute_arm_obstacle_clearance(
        fk["joint_positions"], (mid_upper[0], mid_upper[1], mid_upper[2]), 0.08, 0.02
    )
    assert clearance < 0.0


# --- 5. Joint Torque, Payload & Thermal Dynamics Tests ---


def test_base_yaw_joint_has_zero_static_gravity_torque() -> None:
    # J1 axis is strictly vertical (0, 0, 1) parallel to gravity -> zero static gravity moment!
    dyn = compute_joint_dynamics([25.0, 40.0, -65.0, 10.0, -85.0, 15.0], payload_kg=5.0)
    j1 = dyn["joints"][0]
    assert abs(j1["gravity_torque_nm"]) < 1e-6
    assert abs(j1["payload_torque_nm"]) < 1e-6


def test_shoulder_torque_increases_monotonically_with_payload() -> None:
    q = [0.0, 15.0, -25.0, 0.0, -90.0, 0.0]
    d0 = compute_joint_dynamics(q, payload_kg=0.0)
    d4 = compute_joint_dynamics(q, payload_kg=4.0)
    d8 = compute_joint_dynamics(q, payload_kg=8.0)
    t0 = abs(d0["joints"][1]["total_torque_nm"])
    t4 = abs(d4["joints"][1]["total_torque_nm"])
    t8 = abs(d8["joints"][1]["total_torque_nm"])
    assert t8 > t4 > t0
    assert d8["joints"][1]["thermal_load_pct"] > d0["joints"][1]["thermal_load_pct"]


def test_extended_arm_produces_higher_shoulder_torque_than_vertical_arm() -> None:
    q_horizontal = [0.0, 0.0, 0.0, 0.0, -90.0, 0.0]
    q_vertical = [0.0, 90.0, 0.0, 0.0, -90.0, 0.0]
    d_horiz = compute_joint_dynamics(q_horizontal, payload_kg=4.0)
    d_vert = compute_joint_dynamics(q_vertical, payload_kg=4.0)
    assert abs(d_horiz["joints"][1]["total_torque_nm"]) > abs(d_vert["joints"][1]["total_torque_nm"]) * 5.0


def test_dynamic_acceleration_adds_inertial_torque() -> None:
    q = DEFAULT_HOME_JOINTS_DEG
    static = compute_joint_dynamics(q, payload_kg=2.0)
    accel = compute_joint_dynamics(
        q,
        payload_kg=2.0,
        joint_velocities_deg_s=[60.0, 40.0, -50.0, 30.0, 20.0, 40.0],
        joint_accelerations_deg_s2=[180.0, 120.0, -150.0, 90.0, 60.0, 100.0],
    )
    assert abs(accel["joints"][0]["dynamic_torque_nm"]) > 0.5
    assert accel["total_electrical_power_w"] > static["total_electrical_power_w"]


def test_dynamics_reports_all_6_joints_and_valid_thermal_temps() -> None:
    dyn = compute_joint_dynamics(DEFAULT_HOME_JOINTS_DEG, payload_kg=3.0, ambient_temp_c=25.0)
    assert len(dyn["joints"]) == 6
    for j in dyn["joints"]:
        assert j["winding_temp_c"] >= 25.0
        assert 0.0 <= j["thermal_load_pct"] <= 150.0
        assert j["status"] in {"nominal", "elevated", "overload"}


# --- 6. URDF XML & ROS 2 MoveIt Exporter Tests ---


def test_export_urdf_xml_is_well_formed_with_6_revolute_joints() -> None:
    exp = export_urdf_and_ros2(DEFAULT_HOME_JOINTS_DEG, payload_kg=3.5, robot_name="synapse_test_arm")
    root = ET.fromstring(exp["urdf_xml"])
    assert root.tag == "robot"
    assert root.attrib["name"] == "synapse_test_arm"
    joints = root.findall("joint")
    revolute = [j for j in joints if j.attrib.get("type") == "revolute"]
    assert len(revolute) == 6
    assert any(j.attrib.get("type") == "fixed" for j in joints)


def test_export_ros2_moveit_contains_timed_trajectory_points() -> None:
    traj = plan_trajectory(
        start_position=[0.40, -0.20, 0.38],
        goal_position=[0.40, 0.20, 0.42],
        samples=15,
    )
    exp = export_urdf_and_ros2(DEFAULT_HOME_JOINTS_DEG, payload_kg=2.5, trajectory=traj)
    moveit = exp["ros2_moveit_trajectory"]
    assert moveit["schema"] == "moveit_msgs/msg/RobotTrajectory"
    jt = moveit["joint_trajectory"]
    assert len(jt["joint_names"]) == 6
    assert len(jt["points"]) == 15
    assert jt["points"][0]["time_from_start"] == {"sec": 0, "nanosec": 0}
    assert jt["points"][-1]["time_from_start"]["sec"] >= 3


def test_export_sanitizes_robot_name() -> None:
    exp = export_urdf_and_ros2(DEFAULT_HOME_JOINTS_DEG, robot_name="cobot<script>1")
    assert "<script>" not in exp["urdf_xml"]
    assert exp["robot_name"] == "cobot_script_1"


def test_max_reach_constant_matches_dh_link_sum() -> None:
    assert math.isclose(MAX_REACH_M, 1.012, abs_tol=1e-6)
