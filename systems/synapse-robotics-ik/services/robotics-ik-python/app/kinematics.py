"""Synapse Robotics IK — Pure-Python 6-DOF Kinematics, DLS/FABRIK IK,
Minimum-Jerk Obstacle-Avoiding Trajectory Planner & Joint Torque Dynamics.

Designed as an exact 1:1 deterministic twin of web/src/engine/roboticsEngine.ts
with zero native linear-algebra runtime dependencies.
"""

from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Any, Literal

DEG_TO_RAD = math.pi / 180.0
RAD_TO_DEG = 180.0 / math.pi
GRAVITY_M_S2 = 9.80665

SolverMode = Literal["dls", "fabrik_hybrid"]
TrajectoryProfile = Literal["quintic", "cubic"]


@dataclass(frozen=True)
class JointSpec:
    index: int
    name: str
    ros_name: str
    a_m: float
    d_m: float
    alpha_rad: float
    theta_offset_rad: float
    min_deg: float
    max_deg: float
    max_vel_deg_s: float
    peak_torque_nm: float
    continuous_torque_nm: float
    link_mass_kg: float
    inertia_kg_m2: float
    viscous_friction: float
    kt_nm_per_a: float
    winding_resistance_ohm: float
    thermal_resistance_c_per_w: float


# 6-DOF Industrial Collaborative Robot Arm (UR5e-class articulated cobot)
COBOT_JOINTS: tuple[JointSpec, ...] = (
    JointSpec(
        index=0,
        name="J1 Base Yaw",
        ros_name="shoulder_pan_joint",
        a_m=0.0,
        d_m=0.180,
        alpha_rad=math.pi / 2.0,
        theta_offset_rad=0.0,
        min_deg=-180.0,
        max_deg=180.0,
        max_vel_deg_s=180.0,
        peak_torque_nm=150.0,
        continuous_torque_nm=97.5,
        link_mass_kg=3.70,
        inertia_kg_m2=0.18,
        viscous_friction=0.42,
        kt_nm_per_a=12.5,
        winding_resistance_ohm=0.48,
        thermal_resistance_c_per_w=0.95,
    ),
    JointSpec(
        index=1,
        name="J2 Shoulder Pitch",
        ros_name="shoulder_lift_joint",
        a_m=0.425,
        d_m=0.0,
        alpha_rad=0.0,
        theta_offset_rad=0.0,
        min_deg=-180.0,
        max_deg=180.0,
        max_vel_deg_s=180.0,
        peak_torque_nm=150.0,
        continuous_torque_nm=97.5,
        link_mass_kg=8.39,
        inertia_kg_m2=0.46,
        viscous_friction=0.55,
        kt_nm_per_a=12.5,
        winding_resistance_ohm=0.48,
        thermal_resistance_c_per_w=0.95,
    ),
    JointSpec(
        index=2,
        name="J3 Elbow Pitch",
        ros_name="elbow_joint",
        a_m=0.392,
        d_m=0.0,
        alpha_rad=0.0,
        theta_offset_rad=0.0,
        min_deg=-180.0,
        max_deg=180.0,
        max_vel_deg_s=180.0,
        peak_torque_nm=150.0,
        continuous_torque_nm=97.5,
        link_mass_kg=2.33,
        inertia_kg_m2=0.22,
        viscous_friction=0.38,
        kt_nm_per_a=11.0,
        winding_resistance_ohm=0.52,
        thermal_resistance_c_per_w=1.05,
    ),
    JointSpec(
        index=3,
        name="J4 Wrist 1 Pitch",
        ros_name="wrist_1_joint",
        a_m=0.0,
        d_m=0.133,
        alpha_rad=math.pi / 2.0,
        theta_offset_rad=0.0,
        min_deg=-180.0,
        max_deg=180.0,
        max_vel_deg_s=180.0,
        peak_torque_nm=28.0,
        continuous_torque_nm=18.2,
        link_mass_kg=1.22,
        inertia_kg_m2=0.045,
        viscous_friction=0.14,
        kt_nm_per_a=4.2,
        winding_resistance_ohm=1.15,
        thermal_resistance_c_per_w=1.35,
    ),
    JointSpec(
        index=4,
        name="J5 Wrist 2 Yaw",
        ros_name="wrist_2_joint",
        a_m=0.0,
        d_m=0.100,
        alpha_rad=-math.pi / 2.0,
        theta_offset_rad=0.0,
        min_deg=-180.0,
        max_deg=180.0,
        max_vel_deg_s=180.0,
        peak_torque_nm=28.0,
        continuous_torque_nm=18.2,
        link_mass_kg=1.22,
        inertia_kg_m2=0.038,
        viscous_friction=0.12,
        kt_nm_per_a=4.2,
        winding_resistance_ohm=1.15,
        thermal_resistance_c_per_w=1.35,
    ),
    JointSpec(
        index=5,
        name="J6 Wrist 3 Roll",
        ros_name="wrist_3_joint",
        a_m=0.0,
        d_m=0.095,
        alpha_rad=0.0,
        theta_offset_rad=0.0,
        min_deg=-180.0,
        max_deg=180.0,
        max_vel_deg_s=180.0,
        peak_torque_nm=28.0,
        continuous_torque_nm=18.2,
        link_mass_kg=0.25,
        inertia_kg_m2=0.015,
        viscous_friction=0.08,
        kt_nm_per_a=3.8,
        winding_resistance_ohm=1.25,
        thermal_resistance_c_per_w=1.45,
    ),
)

MAX_REACH_M = 0.425 + 0.392 + 0.100 + 0.095  # 1.012 m theoretical envelope
AMBIENT_TEMP_C = 28.0
MAX_WINDING_TEMP_C = 110.0

DEFAULT_HOME_JOINTS_DEG: tuple[float, ...] = (15.0, 62.0, -78.0, -14.0, -78.0, 10.0)


def clamp(value: float, low: float, high: float) -> float:
    return max(low, min(high, value))


def vec3_add(a: tuple[float, float, float], b: tuple[float, float, float]) -> tuple[float, float, float]:
    return (a[0] + b[0], a[1] + b[1], a[2] + b[2])


def vec3_sub(a: tuple[float, float, float], b: tuple[float, float, float]) -> tuple[float, float, float]:
    return (a[0] - b[0], a[1] - b[1], a[2] - b[2])


def vec3_scale(a: tuple[float, float, float], s: float) -> tuple[float, float, float]:
    return (a[0] * s, a[1] * s, a[2] * s)


def vec3_dot(a: tuple[float, float, float], b: tuple[float, float, float]) -> float:
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]


def vec3_cross(a: tuple[float, float, float], b: tuple[float, float, float]) -> tuple[float, float, float]:
    return (
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
    )


def vec3_norm(a: tuple[float, float, float]) -> float:
    return math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2])


def vec3_normalize(a: tuple[float, float, float]) -> tuple[float, float, float]:
    n = vec3_norm(a)
    if n < 1e-12:
        return (0.0, 0.0, 1.0)
    return (a[0] / n, a[1] / n, a[2] / n)


def mat4_identity() -> list[list[float]]:
    return [
        [1.0, 0.0, 0.0, 0.0],
        [0.0, 1.0, 0.0, 0.0],
        [0.0, 0.0, 1.0, 0.0],
        [0.0, 0.0, 0.0, 1.0],
    ]


def mat4_mul(a: list[list[float]], b: list[list[float]]) -> list[list[float]]:
    out = [[0.0] * 4 for _ in range(4)]
    for i in range(4):
        ai0, ai1, ai2, ai3 = a[i][0], a[i][1], a[i][2], a[i][3]
        for j in range(4):
            out[i][j] = ai0 * b[0][j] + ai1 * b[1][j] + ai2 * b[2][j] + ai3 * b[3][j]
    return out


def dh_matrix(a: float, alpha: float, d: float, theta: float) -> list[list[float]]:
    """Standard Denavit-Hartenberg 4x4 homogeneous transform."""
    ct = math.cos(theta)
    st = math.sin(theta)
    ca = math.cos(alpha)
    sa = math.sin(alpha)
    return [
        [ct, -st * ca, st * sa, a * ct],
        [st, ct * ca, -ct * sa, a * st],
        [0.0, sa, ca, d],
        [0.0, 0.0, 0.0, 1.0],
    ]


def euler_zyx_to_rot(roll_rad: float, pitch_rad: float, yaw_rad: float) -> list[list[float]]:
    """Convert ZYX Euler angles (roll X, pitch Y, yaw Z) to 3x3 rotation matrix."""
    cr, sr = math.cos(roll_rad), math.sin(roll_rad)
    cp, sp = math.cos(pitch_rad), math.sin(pitch_rad)
    cy, sy = math.cos(yaw_rad), math.sin(yaw_rad)
    return [
        [cy * cp, cy * sp * sr - sy * cr, cy * sp * cr + sy * sr],
        [sy * cp, sy * sp * sr + cy * cr, sy * sp * cr - cy * sr],
        [-sp, cp * sr, cp * cr],
    ]


def rot_to_euler_zyx(rot: list[list[float]]) -> tuple[float, float, float]:
    """Extract ZYX Euler angles [roll, pitch, yaw] in radians from a 3x3 rotation matrix."""
    sp = clamp(-rot[2][0], -1.0, 1.0)
    pitch = math.asin(sp)
    if abs(math.cos(pitch)) > 1e-6:
        roll = math.atan2(rot[2][1], rot[2][2])
        yaw = math.atan2(rot[1][0], rot[0][0])
    else:
        roll = math.atan2(-rot[1][2], rot[1][1])
        yaw = 0.0
    return (roll, pitch, yaw)


def orientation_error_axis_angle(r_curr: list[list[float]], r_target: list[list[float]]) -> tuple[float, float, float]:
    """Compute smooth 3D orientation error vector in base frame rotating R_curr toward R_target."""
    # R_err = R_target * R_curr^T
    r_err = [[0.0] * 3 for _ in range(3)]
    for i in range(3):
        for j in range(3):
            r_err[i][j] = (
                r_target[i][0] * r_curr[j][0]
                + r_target[i][1] * r_curr[j][1]
                + r_target[i][2] * r_curr[j][2]
            )
    trace = r_err[0][0] + r_err[1][1] + r_err[2][2]
    cos_theta = clamp(0.5 * (trace - 1.0), -1.0, 1.0)
    theta = math.acos(cos_theta)

    if theta < 1e-6:
        return (
            0.5 * (r_err[2][1] - r_err[1][2]),
            0.5 * (r_err[0][2] - r_err[2][0]),
            0.5 * (r_err[1][0] - r_err[0][1]),
        )

    sin_theta = math.sin(theta)
    if abs(sin_theta) > 1e-5:
        scale = theta / (2.0 * sin_theta)
        return (
            scale * (r_err[2][1] - r_err[1][2]),
            scale * (r_err[0][2] - r_err[2][0]),
            scale * (r_err[1][0] - r_err[0][1]),
        )

    # Near 180 deg: fallback to Siciliano column cross-product vector
    c0 = (r_curr[0][0], r_curr[1][0], r_curr[2][0])
    c1 = (r_curr[0][1], r_curr[1][1], r_curr[2][1])
    c2 = (r_curr[0][2], r_curr[1][2], r_curr[2][2])
    d0 = (r_target[0][0], r_target[1][0], r_target[2][0])
    d1 = (r_target[0][1], r_target[1][1], r_target[2][1])
    d2 = (r_target[0][2], r_target[1][2], r_target[2][2])
    e0 = vec3_cross(c0, d0)
    e1 = vec3_cross(c1, d1)
    e2 = vec3_cross(c2, d2)
    raw = (0.5 * (e0[0] + e1[0] + e2[0]), 0.5 * (e0[1] + e1[1] + e2[1]), 0.5 * (e0[2] + e1[2] + e2[2]))
    n = vec3_norm(raw)
    if n > 1e-9:
        return vec3_scale(raw, theta / n)
    return (theta, 0.0, 0.0)


def forward_kinematics(joints_deg: list[float] | tuple[float, ...]) -> dict[str, Any]:
    """Compute exact 4x4 DH homogeneous transforms T_0..T_6 for the 6-DOF arm."""
    if len(joints_deg) != 6:
        raise ValueError(f"Expected 6 joint angles, received {len(joints_deg)}")

    clamped_deg = [
        clamp(float(joints_deg[i]), COBOT_JOINTS[i].min_deg, COBOT_JOINTS[i].max_deg)
        for i in range(6)
    ]
    transforms: list[list[list[float]]] = [mat4_identity()]
    t_acc = mat4_identity()

    for i, spec in enumerate(COBOT_JOINTS):
        theta = clamped_deg[i] * DEG_TO_RAD + spec.theta_offset_rad
        a_mat = dh_matrix(spec.a_m, spec.alpha_rad, spec.d_m, theta)
        t_acc = mat4_mul(t_acc, a_mat)
        transforms.append(t_acc)

    joint_positions = [[t[0][3], t[1][3], t[2][3]] for t in transforms]
    joint_axes = [[t[0][2], t[1][2], t[2][2]] for t in transforms[:-1]]
    ee_transform = transforms[6]
    ee_rot = [row[:3] for row in ee_transform[:3]]
    roll, pitch, yaw = rot_to_euler_zyx(ee_rot)

    return {
        "joints_deg": clamped_deg,
        "transforms": transforms,
        "joint_positions": joint_positions,
        "joint_axes": joint_axes,
        "end_effector_position": [ee_transform[0][3], ee_transform[1][3], ee_transform[2][3]],
        "end_effector_euler_deg": [roll * RAD_TO_DEG, pitch * RAD_TO_DEG, yaw * RAD_TO_DEG],
        "end_effector_rotation": ee_rot,
        "end_effector_transform": ee_transform,
    }


def compute_jacobian(fk: dict[str, Any]) -> list[list[float]]:
    """Compute exact 6x6 geometric Jacobian J = [Jv; Jw] in base frame."""
    positions = fk["joint_positions"]
    axes = fk["joint_axes"]
    p_e = (positions[6][0], positions[6][1], positions[6][2])
    jac = [[0.0] * 6 for _ in range(6)]

    for j in range(6):
        p_j = (positions[j][0], positions[j][1], positions[j][2])
        z_j = (axes[j][0], axes[j][1], axes[j][2])
        jv = vec3_cross(z_j, vec3_sub(p_e, p_j))
        jac[0][j] = jv[0]
        jac[1][j] = jv[1]
        jac[2][j] = jv[2]
        jac[3][j] = z_j[0]
        jac[4][j] = z_j[1]
        jac[5][j] = z_j[2]
    return jac


def symmetric_jacobi_eigen(matrix: list[list[float]], max_sweeps: int = 50) -> tuple[list[float], list[list[float]]]:
    """Compute eigenvalues and orthonormal eigenvectors of a real symmetric NxN matrix."""
    n = len(matrix)
    a = [[float(matrix[i][j]) for j in range(n)] for i in range(n)]
    v = [[1.0 if i == j else 0.0 for j in range(n)] for i in range(n)]

    for _ in range(max_sweeps):
        max_off = 0.0
        p, q = 0, 1
        for i in range(n):
            for j in range(i + 1, n):
                val = abs(a[i][j])
                if val > max_off:
                    max_off = val
                    p, q = i, j
        if max_off < 1e-12:
            break

        app = a[p][p]
        aqq = a[q][q]
        apq = a[p][q]
        tau = (aqq - app) / (2.0 * apq)
        t = (1.0 / (tau + math.sqrt(1.0 + tau * tau))) if tau >= 0.0 else (-1.0 / (-tau + math.sqrt(1.0 + tau * tau)))
        c = 1.0 / math.sqrt(1.0 + t * t)
        s = t * c

        a[p][p] = app - t * apq
        a[q][q] = aqq + t * apq
        a[p][q] = 0.0
        a[q][p] = 0.0

        for k in range(n):
            if k != p and k != q:
                akp = a[k][p]
                akq = a[k][q]
                a[k][p] = c * akp - s * akq
                a[p][k] = a[k][p]
                a[k][q] = s * akp + c * akq
                a[q][k] = a[k][q]

        for k in range(n):
            vkp = v[k][p]
            vkq = v[k][q]
            v[k][p] = c * vkp - s * vkq
            v[k][q] = s * vkp + c * vkq

    order = sorted(range(n), key=lambda idx: a[idx][idx], reverse=True)
    eigenvalues = [a[idx][idx] for idx in order]
    eigenvectors = [[v[row][idx] for idx in order] for row in range(n)]
    return eigenvalues, eigenvectors


def mat_det(matrix: list[list[float]]) -> float:
    """Compute determinant of an NxN matrix via Gaussian elimination with partial pivoting."""
    n = len(matrix)
    a = [[float(matrix[i][j]) for j in range(n)] for i in range(n)]
    det = 1.0
    for col in range(n):
        pivot_row = max(range(col, n), key=lambda r: abs(a[r][col]))
        pivot_val = a[pivot_row][col]
        if abs(pivot_val) < 1e-15:
            return 0.0
        if pivot_row != col:
            a[col], a[pivot_row] = a[pivot_row], a[col]
            det = -det
        det *= pivot_val
        for r in range(col + 1, n):
            factor = a[r][col] / pivot_val
            for c in range(col + 1, n):
                a[r][c] -= factor * a[col][c]
    return det


def solve_linear_system(a_in: list[list[float]], b_in: list[float]) -> list[float]:
    """Solve Ax = b using Gaussian elimination with partial pivoting."""
    n = len(b_in)
    a = [[float(a_in[i][j]) for j in range(n)] for i in range(n)]
    b = [float(x) for x in b_in]

    for col in range(n):
        pivot_row = max(range(col, n), key=lambda r: abs(a[r][col]))
        if abs(a[pivot_row][col]) < 1e-12:
            a[pivot_row][col] = 1e-12
        if pivot_row != col:
            a[col], a[pivot_row] = a[pivot_row], a[col]
            b[col], b[pivot_row] = b[pivot_row], b[col]
        piv = a[col][col]
        for r in range(col + 1, n):
            factor = a[r][col] / piv
            for c in range(col + 1, n):
                a[r][c] -= factor * a[col][c]
            b[r] -= factor * b[col]

    x = [0.0] * n
    for r in range(n - 1, -1, -1):
        s = b[r]
        for c in range(r + 1, n):
            s -= a[r][c] * x[c]
        x[r] = s / a[r][r]
    return x


def compute_manipulability(jac: list[list[float]]) -> dict[str, Any]:
    """Compute Yoshikawa manipulability index w = sqrt(det(J*J^T)), singular values,
    condition number, singularity risk status, and 3D translational ellipsoid axes.
    """
    jjt = [[0.0] * 6 for _ in range(6)]
    for i in range(6):
        for j in range(6):
            jjt[i][j] = sum(jac[i][k] * jac[j][k] for k in range(6))

    det_jjt = max(0.0, mat_det(jjt))
    yoshikawa_w = math.sqrt(det_jjt)

    eigvals_6, _ = symmetric_jacobi_eigen(jjt)
    singular_values = [math.sqrt(max(0.0, ev)) for ev in eigvals_6]
    sigma_max = singular_values[0]
    sigma_min = singular_values[-1]
    condition_number = min(999.0, sigma_max / max(sigma_min, 1e-6))

    # Translational manipulability ellipsoid from Jv * Jv^T (3x3)
    jv_jvt = [[0.0] * 3 for _ in range(3)]
    for i in range(3):
        for j in range(3):
            jv_jvt[i][j] = sum(jac[i][k] * jac[j][k] for k in range(6))
    det_v = max(0.0, mat_det(jv_jvt))
    translational_w = math.sqrt(det_v)
    eigvals_3, eigvecs_3 = symmetric_jacobi_eigen(jv_jvt)
    ellipsoid_radii = [math.sqrt(max(0.0, ev)) for ev in eigvals_3]
    ellipsoid_axes = [[eigvecs_3[r][c] for r in range(3)] for c in range(3)]

    if yoshikawa_w < 0.004 or sigma_min < 0.025:
        status = "critical"
    elif yoshikawa_w < 0.018 or sigma_min < 0.065:
        status = "caution"
    else:
        status = "nominal"

    return {
        "yoshikawa_w": round(yoshikawa_w, 6),
        "translational_w": round(translational_w, 6),
        "singular_values": [round(sv, 5) for sv in singular_values],
        "min_singular_value": round(sigma_min, 5),
        "condition_number": round(condition_number, 3),
        "singularity_status": status,
        "ellipsoid_radii": [round(r, 5) for r in ellipsoid_radii],
        "ellipsoid_axes": [[round(x, 5) for x in axis] for axis in ellipsoid_axes],
    }


def fabrik_geometric_warm_start(
    target_pos: tuple[float, float, float],
    target_rot: list[list[float]],
    elbow_up: bool = True,
) -> list[float]:
    """Run a 3D FABRIK geometric chain pass to warm-start (J1, J2, J3, J4, J5, J6)
    toward the wrist center before exact DLS 6-DOF DH refinement.
    """
    # Wrist center backed off along tool approach axis z_6 by d6
    z6 = (target_rot[0][2], target_rot[1][2], target_rot[2][2])
    p_wc = vec3_sub(target_pos, vec3_scale(z6, COBOT_JOINTS[5].d_m))

    # Base yaw J1 accounting for wrist lateral offset d4
    xy_dist = math.hypot(p_wc[0], p_wc[1])
    d4 = COBOT_JOINTS[3].d_m
    base_angle = math.atan2(p_wc[1], p_wc[0])
    if xy_dist > d4 + 0.02:
        phi = math.asin(clamp(d4 / xy_dist, -0.95, 0.95))
        q1 = base_angle + phi
    else:
        q1 = base_angle

    # Planar FABRIK in the rotated shoulder plane (r, z_rel)
    l1 = COBOT_JOINTS[1].a_m  # 0.425
    l2 = COBOT_JOINTS[2].a_m  # 0.392
    r_plane = max(0.05, math.sqrt(max(0.0, xy_dist * xy_dist - d4 * d4)) if xy_dist > d4 else xy_dist)
    z_plane = p_wc[2] - COBOT_JOINTS[0].d_m

    # Iterative FABRIK on 3-node chain: P0=(0,0), P1, P2=(r_target, z_target)
    p0 = (0.0, 0.0)
    p1 = (l1 * 0.5, l1 * 0.866 if elbow_up else -l1 * 0.866)
    p2 = (p1[0] + l2 * 0.866, p1[1] - l2 * 0.5)
    target_2d = (r_plane, z_plane)

    dist_2d = math.hypot(target_2d[0], target_2d[1])
    if dist_2d >= (l1 + l2 - 1e-4):
        scale = (l1 + l2 - 0.005) / max(dist_2d, 1e-6)
        target_2d = (target_2d[0] * scale, target_2d[1] * scale)

    for _ in range(12):
        # Backward reaching
        p2 = target_2d
        dx, dz = p1[0] - p2[0], p1[1] - p2[1]
        d = max(math.hypot(dx, dz), 1e-9)
        p1 = (p2[0] + dx * (l2 / d), p2[1] + dz * (l2 / d))
        # Forward reaching
        dx0, dz0 = p1[0] - p0[0], p1[1] - p0[1]
        d0 = max(math.hypot(dx0, dz0), 1e-9)
        p1 = (p0[0] + dx0 * (l1 / d0), p0[1] + dz0 * (l1 / d0))
        dx1, dz1 = p2[0] - p1[0], p2[1] - p1[1]
        d1 = max(math.hypot(dx1, dz1), 1e-9)
        p2 = (p1[0] + dx1 * (l2 / d1), p1[1] + dz1 * (l2 / d1))

    q2 = math.atan2(p1[1], p1[0])
    q23 = math.atan2(p2[1] - p1[1], p2[0] - p1[0])
    q3 = q23 - q2
    # Keep elbow-up bias if requested
    if elbow_up and q3 > 0.0:
        q2_alt = 2.0 * math.atan2(target_2d[1], target_2d[0]) - q2
        q3_alt = -q3
        q2, q3 = q2_alt, q3_alt

    q4 = -(q2 + q3)
    q5 = -math.pi / 2.0
    q6 = 0.0

    raw_deg = [q * RAD_TO_DEG for q in (q1, q2, q3, q4, q5, q6)]
    return [
        clamp(((ang + 180.0) % 360.0) - 180.0, COBOT_JOINTS[i].min_deg, COBOT_JOINTS[i].max_deg)
        for i, ang in enumerate(raw_deg)
    ]


def _run_dls_from_seed(
    target_pos: tuple[float, float, float],
    target_rot: list[list[float]],
    seed_deg: list[float],
    damping: float,
    orientation_weight: float,
    max_iterations: int,
    pos_tol_m: float,
    ori_tol_rad: float,
) -> dict[str, Any]:
    q_deg = [
        clamp(float(seed_deg[i]), COBOT_JOINTS[i].min_deg, COBOT_JOINTS[i].max_deg)
        for i in range(6)
    ]
    iterations = 0
    pos_err_m = 999.0
    ori_err_rad = 999.0
    converged = False
    fk = forward_kinematics(q_deg)
    jac = compute_jacobian(fk)

    for it in range(1, max_iterations + 1):
        iterations = it
        fk = forward_kinematics(q_deg)
        p_curr = (
            fk["end_effector_position"][0],
            fk["end_effector_position"][1],
            fk["end_effector_position"][2],
        )
        e_p = vec3_sub(target_pos, p_curr)
        pos_err_m = vec3_norm(e_p)

        e_o = orientation_error_axis_angle(fk["end_effector_rotation"], target_rot)
        ori_err_rad = vec3_norm(e_o)

        ori_ok = (orientation_weight <= 1e-6) or (ori_err_rad <= ori_tol_rad)
        if pos_err_m <= pos_tol_m and ori_ok:
            converged = True
            jac = compute_jacobian(fk)
            break

        jac = compute_jacobian(fk)

        # Weighted 6D Jacobian and error vector
        w_ori = clamp(orientation_weight, 0.0, 1.0)
        j_eff = [
            jac[0][:],
            jac[1][:],
            jac[2][:],
            [w_ori * x for x in jac[3]],
            [w_ori * x for x in jac[4]],
            [w_ori * x for x in jac[5]],
        ]
        err_vec = [e_p[0], e_p[1], e_p[2], w_ori * e_o[0], w_ori * e_o[1], w_ori * e_o[2]]

        # Compute J_eff * J_eff^T and adaptive singularity damping (Levenberg-Marquardt)
        jjt = [[0.0] * 6 for _ in range(6)]
        for r in range(6):
            for c in range(6):
                jjt[r][c] = sum(j_eff[r][k] * j_eff[c][k] for k in range(6))

        det_raw = max(0.0, mat_det(jjt))
        w_proxy = math.sqrt(det_raw)
        lam_eff = damping
        if w_proxy < 0.015:
            ratio = w_proxy / 0.015
            lam_eff = math.sqrt(damping * damping + (1.0 - ratio * ratio) * 0.0049)

        lam_sq = lam_eff * lam_eff
        for d_idx in range(6):
            jjt[d_idx][d_idx] += lam_sq

        y = solve_linear_system(jjt, err_vec)
        dq_rad = [sum(j_eff[r][col] * y[r] for r in range(6)) for col in range(6)]

        # Step clamping for numerical stability
        max_dq = max(abs(x) for x in dq_rad)
        step_cap = 0.35
        if max_dq > step_cap:
            scale = step_cap / max_dq
            dq_rad = [x * scale for x in dq_rad]

        for j in range(6):
            q_deg[j] = clamp(
                q_deg[j] + dq_rad[j] * RAD_TO_DEG,
                COBOT_JOINTS[j].min_deg,
                COBOT_JOINTS[j].max_deg,
            )

    fk = forward_kinematics(q_deg)
    p_final = (
        fk["end_effector_position"][0],
        fk["end_effector_position"][1],
        fk["end_effector_position"][2],
    )
    pos_err_m = vec3_norm(vec3_sub(target_pos, p_final))
    ori_err_rad = vec3_norm(orientation_error_axis_angle(fk["end_effector_rotation"], target_rot))
    ori_ok = (orientation_weight <= 1e-6) or (ori_err_rad <= ori_tol_rad)
    converged = (pos_err_m <= pos_tol_m) and ori_ok
    jac = compute_jacobian(fk)

    return {
        "joints_deg": q_deg,
        "fk": fk,
        "jacobian": jac,
        "iterations": iterations,
        "converged": converged,
        "position_error_mm": pos_err_m * 1000.0,
        "orientation_error_deg": ori_err_rad * RAD_TO_DEG,
        "score": pos_err_m + 0.12 * clamp(orientation_weight, 0.0, 1.0) * ori_err_rad,
    }


def solve_inverse_kinematics(
    target_position: list[float] | tuple[float, float, float],
    target_euler_deg: list[float] | tuple[float, float, float] = (180.0, 0.0, 0.0),
    seed_joints_deg: list[float] | tuple[float, ...] | None = None,
    solver_mode: SolverMode = "dls",
    damping: float = 0.045,
    orientation_weight: float = 0.35,
    max_iterations: int = 90,
) -> dict[str, Any]:
    """Solve 6-DOF Inverse Kinematics via Damped Least-Squares (Levenberg-Marquardt)
    or FABRIK-warm-started Hybrid DLS respecting [-180, 180] deg joint limits.
    """
    t_pos = (float(target_position[0]), float(target_position[1]), float(target_position[2]))
    t_rot = euler_zyx_to_rot(
        float(target_euler_deg[0]) * DEG_TO_RAD,
        float(target_euler_deg[1]) * DEG_TO_RAD,
        float(target_euler_deg[2]) * DEG_TO_RAD,
    )
    base_seed = list(seed_joints_deg) if seed_joints_deg is not None else list(DEFAULT_HOME_JOINTS_DEG)

    pos_tol_m = 0.0015  # 1.5 mm industrial cobot tolerance
    ori_tol_rad = 1.2 * DEG_TO_RAD

    if solver_mode == "fabrik_hybrid":
        fabrik_seed = fabrik_geometric_warm_start(t_pos, t_rot, elbow_up=True)
        candidates = [fabrik_seed, base_seed]
    else:
        candidates = [base_seed]

    best = _run_dls_from_seed(
        t_pos, t_rot, candidates[0], damping, orientation_weight, max_iterations, pos_tol_m, ori_tol_rad
    )

    if not best["converged"]:
        extra_seeds = candidates[1:] + [
            fabrik_geometric_warm_start(t_pos, t_rot, elbow_up=True),
            fabrik_geometric_warm_start(t_pos, t_rot, elbow_up=False),
            list(DEFAULT_HOME_JOINTS_DEG),
        ]
        for cand in extra_seeds:
            trial = _run_dls_from_seed(
                t_pos, t_rot, cand, damping, orientation_weight, max_iterations, pos_tol_m, ori_tol_rad
            )
            if trial["score"] < best["score"]:
                best = trial
            if best["converged"]:
                break

    manip = compute_manipulability(best["fk"] and best["jacobian"])
    reach_dist = math.sqrt(t_pos[0] ** 2 + t_pos[1] ** 2 + (t_pos[2] - COBOT_JOINTS[0].d_m) ** 2)
    reachable = reach_dist <= (MAX_REACH_M - 0.02) and t_pos[2] >= 0.02

    return {
        "solver_mode": solver_mode,
        "converged": best["converged"],
        "reachable_estimate": reachable,
        "iterations": best["iterations"],
        "joints_deg": [round(x, 4) for x in best["joints_deg"]],
        "position_error_mm": round(best["position_error_mm"], 4),
        "orientation_error_deg": round(best["orientation_error_deg"], 4),
        "end_effector_position": [round(x, 5) for x in best["fk"]["end_effector_position"]],
        "end_effector_euler_deg": [round(x, 3) for x in best["fk"]["end_effector_euler_deg"]],
        "joint_positions": [[round(c, 5) for c in pt] for pt in best["fk"]["joint_positions"]],
        "end_effector_transform": [[round(v, 5) for v in row] for row in best["fk"]["end_effector_transform"]],
        "manipulability": manip,
    }


def point_to_segment_distance(
    point: tuple[float, float, float],
    seg_a: tuple[float, float, float],
    seg_b: tuple[float, float, float],
) -> float:
    """Exact Euclidean distance from a 3D point to line segment AB."""
    ab = vec3_sub(seg_b, seg_a)
    ap = vec3_sub(point, seg_a)
    ab_len_sq = vec3_dot(ab, ab)
    if ab_len_sq < 1e-12:
        return vec3_norm(ap)
    t = clamp(vec3_dot(ap, ab) / ab_len_sq, 0.0, 1.0)
    closest = vec3_add(seg_a, vec3_scale(ab, t))
    return vec3_norm(vec3_sub(point, closest))


def compute_arm_obstacle_clearance(
    joint_positions: list[list[float]],
    obstacle_center: tuple[float, float, float],
    obstacle_radius_m: float,
    safety_margin_m: float,
) -> float:
    """Minimum signed clearance (m) across all articulated arm links to obstacle safety shell."""
    r_safe = obstacle_radius_m + safety_margin_m
    min_dist = 999.0
    # Check active links J1->J2, J2->J3, J3->J4, J4->J5, J5->J6
    for i in range(1, len(joint_positions) - 1):
        a = (joint_positions[i][0], joint_positions[i][1], joint_positions[i][2])
        b = (joint_positions[i + 1][0], joint_positions[i + 1][1], joint_positions[i + 1][2])
        d = point_to_segment_distance(obstacle_center, a, b)
        if d < min_dist:
            min_dist = d
    return min_dist - r_safe


def compute_joint_dynamics(
    joints_deg: list[float] | tuple[float, ...],
    payload_kg: float = 2.5,
    joint_velocities_deg_s: list[float] | tuple[float, ...] | None = None,
    joint_accelerations_deg_s2: list[float] | tuple[float, ...] | None = None,
    ambient_temp_c: float = AMBIENT_TEMP_C,
) -> dict[str, Any]:
    """Compute static gravity + payload torque (N·m), dynamic inertia/friction torque,
    servo peak utilization %, motor current (A), and Class-F thermal load % per joint.
    """
    fk = forward_kinematics(joints_deg)
    jac = compute_jacobian(fk)
    manip = compute_manipulability(jac)
    positions = fk["joint_positions"]
    axes = fk["joint_axes"]
    vel_rad = [
        (float(joint_velocities_deg_s[i]) * DEG_TO_RAD) if joint_velocities_deg_s else 0.0
        for i in range(6)
    ]
    acc_rad = [
        (float(joint_accelerations_deg_s2[i]) * DEG_TO_RAD) if joint_accelerations_deg_s2 else 0.0
        for i in range(6)
    ]

    g_vec = (0.0, 0.0, -GRAVITY_M_S2)
    # Link COM midpoints between O_k and O_{k+1}
    link_coms = [
        (
            0.5 * (positions[k][0] + positions[k + 1][0]),
            0.5 * (positions[k][1] + positions[k + 1][1]),
            0.5 * (positions[k][2] + positions[k + 1][2]),
        )
        for k in range(6)
    ]
    tcp = (positions[6][0], positions[6][1], positions[6][2])

    joint_reports: list[dict[str, Any]] = []
    total_power_w = 0.0
    max_util_pct = 0.0
    max_thermal_pct = 0.0
    peak_torque_nm = 0.0

    for i, spec in enumerate(COBOT_JOINTS):
        p_i = (positions[i][0], positions[i][1], positions[i][2])
        z_i = (axes[i][0], axes[i][1], axes[i][2])

        # Gravity torque from own + downstream links
        tau_links = 0.0
        for k in range(i, 6):
            r_k = vec3_sub(link_coms[k], p_i)
            f_k = vec3_scale(g_vec, COBOT_JOINTS[k].link_mass_kg)
            tau_links += -vec3_dot(z_i, vec3_cross(r_k, f_k))

        # Payload gravity torque at TCP
        r_pay = vec3_sub(tcp, p_i)
        f_pay = vec3_scale(g_vec, payload_kg)
        tau_payload = -vec3_dot(z_i, vec3_cross(r_pay, f_pay))

        # Dynamic inertial + viscous damping torque
        eff_inertia = spec.inertia_kg_m2 + (0.04 * payload_kg * (vec3_norm(r_pay) ** 2) if i < 3 else 0.008 * payload_kg)
        tau_dynamic = eff_inertia * acc_rad[i] + spec.viscous_friction * vel_rad[i]

        tau_total = tau_links + tau_payload + tau_dynamic
        abs_tau = abs(tau_total)
        util_pct = (abs_tau / spec.peak_torque_nm) * 100.0
        current_a = abs_tau / spec.kt_nm_per_a

        copper_loss_w = (current_a ** 2) * spec.winding_resistance_ohm
        mech_power_w = abs(tau_total * vel_rad[i])
        # Steady-state winding thermal rise against Class-F 110 C ceiling
        winding_temp_c = ambient_temp_c + copper_loss_w * spec.thermal_resistance_c_per_w * 1.45 + 0.06 * mech_power_w
        thermal_load_pct = clamp(
            ((winding_temp_c - ambient_temp_c) / (MAX_WINDING_TEMP_C - ambient_temp_c)) * 100.0,
            0.0,
            150.0,
        )

        if util_pct >= 90.0 or thermal_load_pct >= 90.0:
            status = "overload"
        elif util_pct >= 68.0 or thermal_load_pct >= 68.0:
            status = "elevated"
        else:
            status = "nominal"

        total_power_w += copper_loss_w + mech_power_w
        max_util_pct = max(max_util_pct, util_pct)
        max_thermal_pct = max(max_thermal_pct, thermal_load_pct)
        peak_torque_nm = max(peak_torque_nm, abs_tau)

        joint_reports.append(
            {
                "joint_index": i + 1,
                "name": spec.name,
                "ros_name": spec.ros_name,
                "angle_deg": round(fk["joints_deg"][i], 3),
                "gravity_torque_nm": round(tau_links, 3),
                "payload_torque_nm": round(tau_payload, 3),
                "dynamic_torque_nm": round(tau_dynamic, 3),
                "total_torque_nm": round(tau_total, 3),
                "peak_limit_nm": spec.peak_torque_nm,
                "continuous_limit_nm": spec.continuous_torque_nm,
                "utilization_pct": round(util_pct, 2),
                "motor_current_a": round(current_a, 3),
                "thermal_load_pct": round(thermal_load_pct, 2),
                "winding_temp_c": round(winding_temp_c, 2),
                "status": status,
            }
        )

    return {
        "payload_kg": round(payload_kg, 3),
        "total_electrical_power_w": round(total_power_w, 2),
        "peak_torque_nm": round(peak_torque_nm, 3),
        "max_utilization_pct": round(max_util_pct, 2),
        "max_thermal_load_pct": round(max_thermal_pct, 2),
        "manipulability": manip,
        "joints": joint_reports,
    }


def _time_scaling(tau: float, profile: TrajectoryProfile) -> float:
    u = clamp(tau, 0.0, 1.0)
    if profile == "cubic":
        return 3.0 * u * u - 2.0 * u * u * u
    # Minimum-jerk quintic polynomial: s(0)=0, s(1)=1, s'(0)=s'(1)=s''(0)=s''(1)=0
    u3 = u * u * u
    return 10.0 * u3 - 15.0 * u3 * u + 6.0 * u3 * u * u


def _quad_bezier(
    p0: tuple[float, float, float],
    p_ctrl: tuple[float, float, float],
    p1: tuple[float, float, float],
    u: float,
) -> tuple[float, float, float]:
    om = 1.0 - u
    return (
        om * om * p0[0] + 2.0 * om * u * p_ctrl[0] + u * u * p1[0],
        om * om * p0[1] + 2.0 * om * u * p_ctrl[1] + u * u * p1[1],
        om * om * p0[2] + 2.0 * om * u * p_ctrl[2] + u * u * p1[2],
    )


def plan_trajectory(
    start_position: list[float] | tuple[float, float, float],
    goal_position: list[float] | tuple[float, float, float],
    start_euler_deg: list[float] | tuple[float, float, float] = (180.0, 0.0, -24.0),
    goal_euler_deg: list[float] | tuple[float, float, float] = (180.0, 0.0, 24.0),
    obstacle_center: list[float] | tuple[float, float, float] = (0.36, 0.0, 0.42),
    obstacle_radius_m: float = 0.11,
    safety_margin_m: float = 0.04,
    duration_s: float = 3.2,
    samples: int = 33,
    profile: TrajectoryProfile = "quintic",
    payload_kg: float = 2.5,
    solver_mode: SolverMode = "dls",
    damping: float = 0.045,
    seed_joints_deg: list[float] | tuple[float, ...] | None = None,
    ambient_temp_c: float = AMBIENT_TEMP_C,
) -> dict[str, Any]:
    """Plan a cubic or quintic minimum-jerk 3D trajectory avoiding a spherical obstacle."""
    p0 = (float(start_position[0]), float(start_position[1]), float(start_position[2]))
    p1 = (float(goal_position[0]), float(goal_position[1]), float(goal_position[2]))
    obs_c = (float(obstacle_center[0]), float(obstacle_center[1]), float(obstacle_center[2]))
    r_safe = obstacle_radius_m + safety_margin_m
    n = int(clamp(samples, 11, 101))
    dur = max(0.4, float(duration_s))

    # Determine if direct chord violates the obstacle safety shell
    direct_dist = point_to_segment_distance(obs_c, p0, p1)
    mid_pt = vec3_scale(vec3_add(p0, p1), 0.5)
    p_ctrl = mid_pt
    detour_applied = False

    if direct_dist < r_safe + 0.025:
        detour_applied = True
        chord = vec3_sub(p1, p0)
        chord_len_sq = max(vec3_dot(chord, chord), 1e-8)
        t_proj = clamp(vec3_dot(vec3_sub(obs_c, p0), chord) / chord_len_sq, 0.1, 0.9)
        closest_on_chord = vec3_add(p0, vec3_scale(chord, t_proj))

        # Construct outward avoidance vector biased upward (+Z)
        away = vec3_sub(closest_on_chord, obs_c)
        if vec3_norm(away) < 0.03:
            up_vec = (0.0, 0.0, 1.0)
            side = vec3_cross(chord, up_vec)
            away = vec3_cross(side, chord)
            if vec3_norm(away) < 1e-6 or away[2] < 0.0:
                away = (0.0, 0.0, 1.0)
        else:
            away = vec3_add(vec3_normalize(away), (0.0, 0.0, 0.85))
        avoid_dir = vec3_normalize(away)

        # Quadratic Bezier midpoint sits at 0.5*mid + 0.5*p_ctrl -> offset control point by 2x required lift
        needed_lift = max(0.08, (r_safe + 0.065) - direct_dist)
        candidate = vec3_add(obs_c, vec3_scale(avoid_dir, r_safe + needed_lift + 0.09))
        # Clamp control point within safe workspace shell
        c_z = clamp(candidate[2], 0.12, 0.92)
        c_xy = math.hypot(candidate[0], candidate[1])
        if c_xy > 0.78:
            scale_xy = 0.78 / c_xy
            p_ctrl = (candidate[0] * scale_xy, candidate[1] * scale_xy, c_z)
        else:
            p_ctrl = (candidate[0], candidate[1], c_z)

    # Sample Cartesian curve & solve continuous warm-started IK
    raw_waypoints: list[dict[str, Any]] = []
    prev_q = list(seed_joints_deg) if seed_joints_deg is not None else list(DEFAULT_HOME_JOINTS_DEG)
    path_length_m = 0.0
    prev_pos: tuple[float, float, float] | None = None

    for k in range(n):
        tau = k / (n - 1)
        u = _time_scaling(tau, profile)
        pos = _quad_bezier(p0, p_ctrl, p1, u) if detour_applied else vec3_add(p0, vec3_scale(vec3_sub(p1, p0), u))
        euler = (
            start_euler_deg[0] + u * (goal_euler_deg[0] - start_euler_deg[0]),
            start_euler_deg[1] + u * (goal_euler_deg[1] - start_euler_deg[1]),
            start_euler_deg[2] + u * (goal_euler_deg[2] - start_euler_deg[2]),
        )

        # Ensure TCP stays strictly outside safety shell when detour is active
        if detour_applied:
            d_obs = vec3_norm(vec3_sub(pos, obs_c))
            if d_obs < r_safe + 0.015:
                push = vec3_normalize(vec3_sub(pos, obs_c))
                pos = vec3_add(obs_c, vec3_scale(push, r_safe + 0.02))

        if prev_pos is not None:
            path_length_m += vec3_norm(vec3_sub(pos, prev_pos))
        prev_pos = pos

        ik = solve_inverse_kinematics(
            target_position=pos,
            target_euler_deg=euler,
            seed_joints_deg=prev_q,
            solver_mode=solver_mode,
            damping=damping,
            orientation_weight=0.35,
            max_iterations=65,
        )
        prev_q = ik["joints_deg"]
        clearance_m = compute_arm_obstacle_clearance(
            ik["joint_positions"], obs_c, obstacle_radius_m, safety_margin_m
        )

        raw_waypoints.append(
            {
                "index": k,
                "time_s": round(tau * dur, 4),
                "s_param": round(u, 5),
                "target_position": [round(pos[0], 5), round(pos[1], 5), round(pos[2], 5)],
                "end_effector_position": ik["end_effector_position"],
                "joints_deg": ik["joints_deg"],
                "joint_positions": ik["joint_positions"],
                "position_error_mm": ik["position_error_mm"],
                "yoshikawa_w": ik["manipulability"]["yoshikawa_w"],
                "singularity_status": ik["manipulability"]["singularity_status"],
                "clearance_m": round(clearance_m, 4),
            }
        )

    # Finite-difference joint velocities, accelerations, jerks, and torque/thermal profiles
    dt = dur / (n - 1)
    peak_vel_deg_s = 0.0
    peak_jerk_deg_s3 = 0.0
    peak_torque_nm = 0.0
    peak_winding_temp_c = float(ambient_temp_c)
    total_energy_j = 0.0
    min_clearance_m = 999.0
    min_manip = 999.0

    for k in range(n):
        if k == 0 or k == n - 1:
            vel = [0.0] * 6
        else:
            q_prev = raw_waypoints[k - 1]["joints_deg"]
            q_next = raw_waypoints[k + 1]["joints_deg"]
            vel = [(q_next[j] - q_prev[j]) / (2.0 * dt) for j in range(6)]
        raw_waypoints[k]["joint_velocities_deg_s"] = [round(v, 3) for v in vel]
        peak_vel_deg_s = max(peak_vel_deg_s, max(abs(v) for v in vel))

    for k in range(n):
        if k == 0 or k == n - 1:
            acc = [0.0] * 6
        else:
            v_prev = raw_waypoints[k - 1]["joint_velocities_deg_s"]
            v_next = raw_waypoints[k + 1]["joint_velocities_deg_s"]
            acc = [(v_next[j] - v_prev[j]) / (2.0 * dt) for j in range(6)]
        raw_waypoints[k]["joint_accelerations_deg_s2"] = [round(a, 3) for a in acc]

        dyn = compute_joint_dynamics(
            raw_waypoints[k]["joints_deg"],
            payload_kg=payload_kg,
            joint_velocities_deg_s=raw_waypoints[k]["joint_velocities_deg_s"],
            joint_accelerations_deg_s2=raw_waypoints[k]["joint_accelerations_deg_s2"],
            ambient_temp_c=ambient_temp_c,
        )
        torques = [jr["total_torque_nm"] for jr in dyn["joints"]]
        temps = [jr["winding_temp_c"] for jr in dyn["joints"]]
        raw_waypoints[k]["joint_torques_nm"] = torques
        raw_waypoints[k]["joint_winding_temps_c"] = temps
        peak_torque_nm = max(peak_torque_nm, dyn["peak_torque_nm"])
        peak_winding_temp_c = max(peak_winding_temp_c, max(temps))
        total_energy_j += dyn["total_electrical_power_w"] * dt
        min_clearance_m = min(min_clearance_m, raw_waypoints[k]["clearance_m"])
        min_manip = min(min_manip, raw_waypoints[k]["yoshikawa_w"])

    for k in range(n):
        if k == 0 or k == n - 1:
            jerk = [0.0] * 6
        else:
            a_prev = raw_waypoints[k - 1]["joint_accelerations_deg_s2"]
            a_next = raw_waypoints[k + 1]["joint_accelerations_deg_s2"]
            jerk = [round((a_next[j] - a_prev[j]) / (2.0 * dt), 2) for j in range(6)]
        raw_waypoints[k]["joint_jerks_deg_s3"] = jerk
        peak_jerk_deg_s3 = max(peak_jerk_deg_s3, max(abs(jv) for jv in jerk))

    return {
        "profile": profile,
        "duration_s": round(dur, 3),
        "samples": n,
        "detour_applied": detour_applied,
        "via_control_point": [round(c, 4) for c in p_ctrl],
        "collision_free": min_clearance_m >= 0.0,
        "min_clearance_m": round(min_clearance_m, 4),
        "path_length_m": round(path_length_m, 4),
        "peak_joint_velocity_deg_s": round(peak_vel_deg_s, 3),
        "peak_joint_jerk_deg_s3": round(peak_jerk_deg_s3, 2),
        "peak_torque_nm": round(peak_torque_nm, 3),
        "peak_winding_temp_c": round(peak_winding_temp_c, 2),
        "total_energy_j": round(total_energy_j, 2),
        "min_manipulability": round(min_manip, 6),
        "waypoints": raw_waypoints,
    }


def compare_ik_solvers(
    target_position: list[float] | tuple[float, float, float],
    target_euler_deg: list[float] | tuple[float, float, float] = (180.0, 0.0, 0.0),
    seed_joints_deg: list[float] | tuple[float, ...] | None = None,
    damping: float = 0.045,
    orientation_weight: float = 0.35,
    max_iterations: int = 90,
) -> dict[str, Any]:
    """Compare DLS Levenberg-Marquardt vs FABRIK+DLS Hybrid solvers on identical target pose."""
    dls = solve_inverse_kinematics(
        target_position=target_position,
        target_euler_deg=target_euler_deg,
        seed_joints_deg=seed_joints_deg,
        solver_mode="dls",
        damping=damping,
        orientation_weight=orientation_weight,
        max_iterations=max_iterations,
    )
    fabrik = solve_inverse_kinematics(
        target_position=target_position,
        target_euler_deg=target_euler_deg,
        seed_joints_deg=seed_joints_deg,
        solver_mode="fabrik_hybrid",
        damping=damping,
        orientation_weight=orientation_weight,
        max_iterations=max_iterations,
    )
    joint_deltas = [round(fabrik["joints_deg"][i] - dls["joints_deg"][i], 4) for i in range(6)]
    max_joint_delta = round(max(abs(d) for d in joint_deltas), 4)
    residual_delta = round(fabrik["position_error_mm"] - dls["position_error_mm"], 4)
    iter_delta = int(fabrik["iterations"]) - int(dls["iterations"])
    cond_delta = round(
        fabrik["manipulability"]["condition_number"] - dls["manipulability"]["condition_number"],
        3,
    )
    yosh_delta = round(
        fabrik["manipulability"]["yoshikawa_w"] - dls["manipulability"]["yoshikawa_w"],
        6,
    )

    recommended: SolverMode = "dls"
    if fabrik["converged"] and not dls["converged"]:
        recommended = "fabrik_hybrid"
    elif dls["converged"] and not fabrik["converged"]:
        recommended = "dls"
    elif abs(residual_delta) > 0.05:
        recommended = "fabrik_hybrid" if residual_delta < 0 else "dls"
    elif abs(yosh_delta) > 0.0005:
        recommended = "fabrik_hybrid" if yosh_delta > 0 else "dls"
    elif iter_delta < 0:
        recommended = "fabrik_hybrid"

    return {
        "dls": dls,
        "fabrik_hybrid": fabrik,
        "residual_delta_mm": residual_delta,
        "iteration_delta": iter_delta,
        "condition_number_delta": cond_delta,
        "yoshikawa_delta": yosh_delta,
        "max_joint_delta_deg": max_joint_delta,
        "joint_deltas_deg": joint_deltas,
        "recommended_solver": recommended,
    }


DEFAULT_OPTIMIZER_DURATIONS_S: tuple[float, ...] = (1.2, 1.6, 2.0, 2.5, 3.2, 4.0, 5.0, 6.0)


def optimize_cycle_safety_margin(
    start_position: list[float] | tuple[float, float, float],
    goal_position: list[float] | tuple[float, float, float],
    obstacle_center: list[float] | tuple[float, float, float],
    obstacle_radius_m: float = 0.10,
    safety_margin_m: float = 0.04,
    payload_kg: float = 2.5,
    ambient_temp_c: float = AMBIENT_TEMP_C,
    profile: TrajectoryProfile = "quintic",
    solver_mode: SolverMode = "dls",
    damping: float = 0.045,
    max_util_limit_pct: float = 85.0,
    max_winding_temp_c: float = 90.0,
    min_clearance_mm: float = 20.0,
    candidate_durations_s: list[float] | tuple[float, ...] = DEFAULT_OPTIMIZER_DURATIONS_S,
) -> dict[str, Any]:
    """Sweep candidate cycle durations to identify minimum safe cycle time satisfying torque,
    Class-F winding temperature, velocity, and SDF obstacle clearance limits."""
    clamped_payload = clamp(float(payload_kg), 0.5, 12.0)
    # Solve geometric 21-sample IK path ONCE (duration-invariant spatial poses -> 8x speedup!)
    base_plan = plan_trajectory(
        start_position=start_position,
        goal_position=goal_position,
        obstacle_center=obstacle_center,
        obstacle_radius_m=obstacle_radius_m,
        safety_margin_m=safety_margin_m,
        duration_s=float(candidate_durations_s[0] if candidate_durations_s else 2.0),
        samples=21,
        profile=profile,
        payload_kg=clamped_payload,
        solver_mode=solver_mode,
        damping=damping,
        ambient_temp_c=ambient_temp_c,
    )
    base_wps = base_plan["waypoints"]
    n = len(base_wps)
    clr_mm = round(base_plan["min_clearance_m"] * 1000.0, 2)
    candidates: list[dict[str, Any]] = []

    for dur in candidate_durations_s:
        dt = max(0.4, float(dur)) / max(1, n - 1)
        vels: list[list[float]] = [[0.0] * 6 for _ in range(n)]
        peak_vel_deg_s = 0.0
        for k in range(1, n - 1):
            q_prev = base_wps[k - 1]["joints_deg"]
            q_next = base_wps[k + 1]["joints_deg"]
            vel = [round((q_next[j] - q_prev[j]) / (2.0 * dt), 3) for j in range(6)]
            vels[k] = vel
            peak_vel_deg_s = max(peak_vel_deg_s, max(abs(v) for v in vel))

        peak_torque_nm = 0.0
        max_util = 0.0
        peak_winding_temp_c = float(ambient_temp_c)
        total_energy_j = 0.0

        for k in range(n):
            if 0 < k < n - 1:
                v_prev = vels[k - 1]
                v_next = vels[k + 1]
                acc = [round((v_next[j] - v_prev[j]) / (2.0 * dt), 3) for j in range(6)]
            else:
                acc = [0.0] * 6

            dyn = compute_joint_dynamics(
                base_wps[k]["joints_deg"],
                payload_kg=clamped_payload,
                joint_velocities_deg_s=vels[k],
                joint_accelerations_deg_s2=acc,
                ambient_temp_c=ambient_temp_c,
            )
            peak_torque_nm = max(peak_torque_nm, dyn["peak_torque_nm"])
            total_energy_j += dyn["total_electrical_power_w"] * dt
            for j in range(6):
                u = (abs(dyn["joints"][j]["total_torque_nm"]) / COBOT_JOINTS[j].peak_torque_nm) * 100.0
                if u > max_util:
                    max_util = u
                if dyn["joints"][j]["winding_temp_c"] > peak_winding_temp_c:
                    peak_winding_temp_c = dyn["joints"][j]["winding_temp_c"]

        feasible = bool(
            base_plan["collision_free"]
            and clr_mm >= min_clearance_mm
            and max_util <= max_util_limit_pct
            and peak_winding_temp_c <= max_winding_temp_c
            and peak_vel_deg_s <= 180.0
        )

        util_headroom = clamp((max_util_limit_pct - max_util) / max(max_util_limit_pct, 1.0), 0.0, 1.0)
        thermal_headroom = clamp(
            (max_winding_temp_c - peak_winding_temp_c) / max(max_winding_temp_c - ambient_temp_c, 1.0),
            0.0,
            1.0,
        )
        vel_headroom = clamp((180.0 - peak_vel_deg_s) / 180.0, 0.0, 1.0)
        clr_headroom = clamp(clr_mm / max(min_clearance_mm * 2.0, 1.0), 0.0, 1.0)
        score = round(
            (util_headroom * 0.35 + thermal_headroom * 0.25 + vel_headroom * 0.20 + clr_headroom * 0.20) * 100.0,
            2,
        )

        candidates.append(
            {
                "duration_s": round(float(dur), 2),
                "peak_torque_nm": round(peak_torque_nm, 3),
                "max_utilization_pct": round(max_util, 2),
                "peak_winding_temp_c": round(peak_winding_temp_c, 2),
                "peak_joint_velocity_deg_s": round(peak_vel_deg_s, 3),
                "min_clearance_mm": clr_mm,
                "total_energy_j": round(total_energy_j, 2),
                "collision_free": base_plan["collision_free"],
                "feasible": feasible,
                "safety_margin_score": score,
            }
        )

    feasible_list = sorted([c for c in candidates if c["feasible"]], key=lambda c: c["duration_s"])
    chosen = (
        feasible_list[0]
        if feasible_list
        else sorted(candidates, key=lambda c: c["safety_margin_score"], reverse=True)[0]
    )

    return {
        "payload_kg": round(clamped_payload, 2),
        "max_util_limit_pct": round(float(max_util_limit_pct), 1),
        "max_winding_temp_c": round(float(max_winding_temp_c), 1),
        "min_clearance_mm": round(float(min_clearance_mm), 1),
        "optimal_duration_s": chosen["duration_s"],
        "optimal_peak_torque_nm": chosen["peak_torque_nm"],
        "optimal_max_util_pct": chosen["max_utilization_pct"],
        "optimal_peak_temp_c": chosen["peak_winding_temp_c"],
        "optimal_min_clearance_mm": chosen["min_clearance_mm"],
        "all_constraints_satisfied": len(feasible_list) > 0,
        "candidates": candidates,
    }


def export_urdf_and_ros2(
    joints_deg: list[float] | tuple[float, ...],
    payload_kg: float = 2.5,
    trajectory: dict[str, Any] | None = None,
    robot_name: str = "synapse_cobot_6dof",
) -> dict[str, Any]:
    """Generate standards-compliant URDF XML and ROS 2 MoveIt2 JointTrajectory JSON."""
    safe_name = "".join(ch if (ch.isalnum() or ch == "_") else "_" for ch in robot_name) or "synapse_cobot_6dof"
    dyn = compute_joint_dynamics(joints_deg, payload_kg=payload_kg)
    fk = forward_kinematics(joints_deg)

    urdf_lines = [
        '<?xml version="1.0"?>',
        f'<robot name="{safe_name}">',
        '  <material name="ceramic_silver"><color rgba="0.89 0.91 0.94 1.0"/></material>',
        '  <material name="servo_cobalt"><color rgba="0.145 0.388 0.922 1.0"/></material>',
        '  <material name="lidar_emerald"><color rgba="0.020 0.588 0.412 1.0"/></material>',
        '  <link name="base_link">',
        "    <inertial><mass value=\"4.20\"/><inertia ixx=\"0.03\" ixy=\"0\" ixz=\"0\" iyy=\"0.03\" iyz=\"0\" izz=\"0.04\"/></inertial>",
        '    <visual><geometry><cylinder radius="0.095" length="0.06"/></geometry><material name="servo_cobalt"/></visual>',
        "  </link>",
    ]

    parent_link = "base_link"
    for spec in COBOT_JOINTS:
        child_link = f"link_{spec.index + 1}"
        length = max(spec.a_m, spec.d_m, 0.08)
        urdf_lines.extend(
            [
                f'  <link name="{child_link}">',
                f'    <inertial><mass value="{spec.link_mass_kg:.2f}"/><inertia ixx="{spec.inertia_kg_m2:.4f}" ixy="0" ixz="0" iyy="{spec.inertia_kg_m2:.4f}" iyz="0" izz="{spec.inertia_kg_m2 * 0.5:.4f}"/></inertial>',
                f'    <visual><geometry><cylinder radius="0.045" length="{length:.3f}"/></geometry><material name="ceramic_silver"/></visual>',
                f'    <collision><geometry><cylinder radius="0.052" length="{length:.3f}"/></geometry></collision>',
                "  </link>",
                f'  <joint name="{spec.ros_name}" type="revolute">',
                f'    <parent link="{parent_link}"/>',
                f'    <child link="{child_link}"/>',
                f'    <origin xyz="{spec.a_m:.4f} 0.0000 {spec.d_m:.4f}" rpy="{spec.alpha_rad:.5f} 0.0000 0.0000"/>',
                '    <axis xyz="0 0 1"/>',
                f'    <limit lower="{spec.min_deg * DEG_TO_RAD:.5f}" upper="{spec.max_deg * DEG_TO_RAD:.5f}" effort="{spec.peak_torque_nm:.1f}" velocity="{spec.max_vel_deg_s * DEG_TO_RAD:.4f}"/>',
                "  </joint>",
            ]
        )
        parent_link = child_link

    urdf_lines.extend(
        [
            '  <link name="tool0_tcp">',
            f'    <inertial><mass value="{payload_kg:.3f}"/><inertia ixx="0.004" ixy="0" ixz="0" iyy="0.004" iyz="0" izz="0.004"/></inertial>',
            '    <visual><geometry><sphere radius="0.024"/></geometry><material name="lidar_emerald"/></visual>',
            "  </link>",
            '  <joint name="flange_to_tool0" type="fixed">',
            f'    <parent link="{parent_link}"/>',
            '    <child link="tool0_tcp"/>',
            '    <origin xyz="0 0 0.045" rpy="0 0 0"/>',
            "  </joint>",
            "</robot>",
        ]
    )
    urdf_xml = "\n".join(urdf_lines)

    # ROS 2 MoveIt2 JointTrajectory payload
    points = []
    if trajectory and trajectory.get("waypoints"):
        for wp in trajectory["waypoints"]:
            sec = int(math.floor(wp["time_s"]))
            nanosec = int(round((wp["time_s"] - sec) * 1_000_000_000))
            points.append(
                {
                    "positions": [round(q * DEG_TO_RAD, 5) for q in wp["joints_deg"]],
                    "velocities": [round(v * DEG_TO_RAD, 5) for v in wp["joint_velocities_deg_s"]],
                    "accelerations": [round(a * DEG_TO_RAD, 5) for a in wp["joint_accelerations_deg_s2"]],
                    "effort": wp["joint_torques_nm"],
                    "time_from_start": {"sec": sec, "nanosec": nanosec},
                }
            )
    else:
        points.append(
            {
                "positions": [round(q * DEG_TO_RAD, 5) for q in fk["joints_deg"]],
                "velocities": [0.0] * 6,
                "accelerations": [0.0] * 6,
                "effort": [jr["total_torque_nm"] for jr in dyn["joints"]],
                "time_from_start": {"sec": 0, "nanosec": 0},
            }
        )

    ros2_moveit = {
        "schema": "moveit_msgs/msg/RobotTrajectory",
        "ros2_distro": "jazzy",
        "robot_name": safe_name,
        "joint_trajectory": {
            "header": {"frame_id": "base_link"},
            "joint_names": [spec.ros_name for spec in COBOT_JOINTS],
            "points": points,
        },
        "payload_kg": round(payload_kg, 3),
        "tcp_pose_m_deg": {
            "position_m": [round(c, 5) for c in fk["end_effector_position"]],
            "euler_zyx_deg": [round(a, 3) for a in fk["end_effector_euler_deg"]],
        },
    }

    dh_table = [
        {
            "joint": f"J{spec.index + 1}",
            "ros_name": spec.ros_name,
            "a_m": spec.a_m,
            "d_m": spec.d_m,
            "alpha_deg": round(spec.alpha_rad * RAD_TO_DEG, 1),
            "limit_deg": [spec.min_deg, spec.max_deg],
            "peak_torque_nm": spec.peak_torque_nm,
            "link_mass_kg": spec.link_mass_kg,
        }
        for spec in COBOT_JOINTS
    ]

    yaml_lines = [
        f"# ROS 2 MoveIt2 Configuration & Joint Limits ({safe_name})",
        f"robot_name: {safe_name}",
        "ros2_distro: jazzy",
        "kinematics:",
        "  manipulator:",
        "    kinematics_solver: kdl_kinematics_plugin/KDLKinematicsPlugin",
        "    kinematics_solver_search_resolution: 0.005",
        "    kinematics_solver_timeout: 0.05",
        "    position_only_ik: false",
        f"    payload_kg: {round(payload_kg, 3):.3f}",
        "joint_limits:",
    ]
    for spec in COBOT_JOINTS:
        yaml_lines.extend(
            [
                f"  {spec.ros_name}:",
                "    has_position_limits: true",
                f"    min_position: {round(spec.min_deg * DEG_TO_RAD, 5)}",
                f"    max_position: {round(spec.max_deg * DEG_TO_RAD, 5)}",
                "    has_velocity_limits: true",
                f"    max_velocity: {round(spec.max_vel_deg_s * DEG_TO_RAD, 4)}",
                "    has_acceleration_limits: true",
                "    max_acceleration: 4.5",
                "    has_effort_limits: true",
                f"    max_effort: {spec.peak_torque_nm:.1f}",
            ]
        )
    traj_dur = float(trajectory["duration_s"]) if trajectory else 0.0
    traj_free = bool(trajectory["collision_free"]) if trajectory else True
    traj_clr = float(trajectory["min_clearance_m"]) if trajectory else 0.0
    traj_torque = float(trajectory["peak_torque_nm"]) if trajectory else float(dyn["peak_torque_nm"])
    yaml_lines.extend(
        [
            "trajectory_summary:",
            f"  waypoints_count: {len(points)}",
            f"  duration_s: {traj_dur:.3f}",
            f"  collision_free: {'true' if traj_free else 'false'}",
            f"  min_clearance_m: {traj_clr:.4f}",
            f"  peak_torque_nm: {traj_torque:.3f}",
        ]
    )
    ros2_moveit_yaml = "\n".join(yaml_lines)

    peak_temp_c = max(j["winding_temp_c"] for j in dyn["joints"])
    ee_pos_str = ", ".join(f"{c:.4f}" for c in fk["end_effector_position"])
    ee_eul_str = ", ".join(f"{a:.1f}" for a in fk["end_effector_euler_deg"])
    report_lines = [
        f"# ISO-Class-4 Workcell Commissioning Certificate — {safe_name}",
        "",
        "## 1. Executive Certification Summary",
        f"- **Kinematic Chain**: 6-DOF Articulated Industrial Cobot (Max Reach: {MAX_REACH_M:.3f} m)",
        f"- **Active TCP Pose**: [{ee_pos_str}] m | ZYX [{ee_eul_str}] deg",
        f"- **Payload & Power**: {payload_kg:.2f} kg | Total Servo Electrical Power: {dyn['total_electrical_power_w']:.1f} W",
        f"- **Yoshikawa Manipulability**: w = {dyn['manipulability']['yoshikawa_w']:.5f} | Cond k = {dyn['manipulability']['condition_number']:.2f} | Status: {dyn['manipulability']['singularity_status'].upper()}",
        f"- **Peak Joint Torque / Thermal**: {dyn['peak_torque_nm']:.2f} N.m ({dyn['max_utilization_pct']:.1f}% peak) | Max Winding Temp: {peak_temp_c:.1f} C / 110.0 C Class-F",
    ]
    if trajectory:
        report_lines.append(
            f"- **Minimum-Jerk Trajectory**: {trajectory['profile'].upper()} | {trajectory['duration_s']:.2f} s | Arc {trajectory['path_length_m']:.3f} m | Min Clearance {trajectory['min_clearance_m'] * 1000.0:.1f} mm ({'PASS' if trajectory['collision_free'] else 'INTRUSION'})"
        )
    report_lines.extend(
        [
            "",
            "## 2. Standard Denavit-Hartenberg Parameter Table",
            "| Joint | ROS 2 Joint | a_i (m) | d_i (m) | alpha_i (deg) | Peak Limit (N.m) | Mass (kg) |",
            "|---|---|---:|---:|---:|---:|---:|",
        ]
    )
    for row in dh_table:
        report_lines.append(
            f"| {row['joint']} | {row['ros_name']} | {row['a_m']:.3f} | {row['d_m']:.3f} | {row['alpha_deg']:.1f} | {row['peak_torque_nm']:.1f} | {row['link_mass_kg']:.2f} |"
        )
    report_lines.extend(
        [
            "",
            "## 3. Joint Servo Torque & Class-F Thermal Audit",
            "| Joint | Angle (deg) | Total Torque (N.m) | Peak Util (%) | Current (A) | Winding Temp (C) | State |",
            "|---|---:|---:|---:|---:|---:|---|",
        ]
    )
    for j in dyn["joints"]:
        report_lines.append(
            f"| J{j['joint_index']} | {j['angle_deg']:.2f} | {j['total_torque_nm']:.2f} | {j['utilization_pct']:.1f}% | {j['motor_current_a']:.2f} | {j['winding_temp_c']:.1f} | {j['status'].upper()} |"
        )
    commissioning_report_md = "\n".join(report_lines)

    return {
        "robot_name": safe_name,
        "urdf_xml": urdf_xml,
        "ros2_moveit_trajectory": ros2_moveit,
        "ros2_moveit_yaml": ros2_moveit_yaml,
        "commissioning_report_md": commissioning_report_md,
        "dh_table": dh_table,
    }
