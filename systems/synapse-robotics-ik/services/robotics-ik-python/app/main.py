"""FastAPI REST API for Synapse Robotics IK (System #62)."""

from __future__ import annotations

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.kinematics import (
    COBOT_JOINTS,
    MAX_REACH_M,
    compare_ik_solvers,
    compute_joint_dynamics,
    export_urdf_and_ros2,
    optimize_cycle_safety_margin,
    plan_trajectory,
    solve_inverse_kinematics,
)
from app.schemas import (
    CompareSolversRequest,
    ExportUrdfRequest,
    JointDynamicsRequest,
    OptimizeCycleRequest,
    PlanTrajectoryRequest,
    SolveIKRequest,
)

app = FastAPI(
    title="Synapse Robotics IK API",
    version="4.0.0",
    description=(
        "6-DOF Articulated Cobot Denavit-Hartenberg Forward Kinematics, "
        "Damped Least-Squares / FABRIK Inverse Kinematics, Yoshikawa Manipulability, "
        "Collision-Free Minimum-Jerk Trajectory Planner, Joint Torque Dynamics & URDF/ROS 2 Exporter."
    ),
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:4262",
        "http://127.0.0.1:4262",
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "https://tvt987.github.io",
    ],
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type"],
)


@app.get("/api/v1/health")
def health() -> dict[str, object]:
    return {
        "status": "ok",
        "service": "synapse-robotics-ik",
        "version": "4.0.0",
        "dof": len(COBOT_JOINTS),
        "max_reach_m": round(MAX_REACH_M, 3),
        "solvers": ["dls", "fabrik_hybrid"],
        "profiles": ["quintic", "cubic"],
    }


@app.post("/api/v1/solve-ik")
def api_solve_ik(req: SolveIKRequest) -> dict[str, object]:
    return solve_inverse_kinematics(
        target_position=req.target_position,
        target_euler_deg=req.target_euler_deg,
        seed_joints_deg=req.seed_joints_deg,
        solver_mode=req.solver_mode,
        damping=req.damping,
        orientation_weight=req.orientation_weight,
        max_iterations=req.max_iterations,
    )


@app.post("/api/v1/plan-trajectory")
def api_plan_trajectory(req: PlanTrajectoryRequest) -> dict[str, object]:
    return plan_trajectory(
        start_position=req.start_position,
        goal_position=req.goal_position,
        start_euler_deg=req.start_euler_deg,
        goal_euler_deg=req.goal_euler_deg,
        obstacle_center=req.obstacle_center,
        obstacle_radius_m=req.obstacle_radius_m,
        safety_margin_m=req.safety_margin_m,
        duration_s=req.duration_s,
        samples=req.samples,
        profile=req.profile,
        payload_kg=req.payload_kg,
        solver_mode=req.solver_mode,
        damping=req.damping,
        seed_joints_deg=req.seed_joints_deg,
    )


@app.post("/api/v1/joint-dynamics")
def api_joint_dynamics(req: JointDynamicsRequest) -> dict[str, object]:
    return compute_joint_dynamics(
        joints_deg=req.joints_deg,
        payload_kg=req.payload_kg,
        joint_velocities_deg_s=req.joint_velocities_deg_s,
        joint_accelerations_deg_s2=req.joint_accelerations_deg_s2,
        ambient_temp_c=req.ambient_temp_c,
    )


@app.post("/api/v1/export-urdf")
def api_export_urdf(req: ExportUrdfRequest) -> dict[str, object]:
    traj = None
    if req.include_trajectory:
        traj = plan_trajectory(
            start_position=req.start_position,
            goal_position=req.goal_position,
            obstacle_center=req.obstacle_center,
            obstacle_radius_m=req.obstacle_radius_m,
            safety_margin_m=req.safety_margin_m,
            duration_s=req.duration_s,
            samples=req.samples,
            profile=req.profile,
            payload_kg=req.payload_kg,
        )
    return export_urdf_and_ros2(
        joints_deg=req.joints_deg,
        payload_kg=req.payload_kg,
        trajectory=traj,
        robot_name=req.robot_name,
    )


@app.post("/api/v1/compare-solvers")
def api_compare_solvers(req: CompareSolversRequest) -> dict[str, object]:
    return compare_ik_solvers(
        target_position=req.target_position,
        target_euler_deg=req.target_euler_deg,
        seed_joints_deg=req.seed_joints_deg,
        damping=req.damping,
        orientation_weight=req.orientation_weight,
        max_iterations=req.max_iterations,
    )


@app.post("/api/v1/optimize-cycle")
def api_optimize_cycle(req: OptimizeCycleRequest) -> dict[str, object]:
    return optimize_cycle_safety_margin(
        start_position=req.start_position,
        goal_position=req.goal_position,
        obstacle_center=req.obstacle_center,
        obstacle_radius_m=req.obstacle_radius_m,
        safety_margin_m=req.safety_margin_m,
        payload_kg=req.payload_kg,
        ambient_temp_c=req.ambient_temp_c,
        profile=req.profile,
        solver_mode=req.solver_mode,
        damping=req.damping,
        max_util_limit_pct=req.max_util_limit_pct,
        max_winding_temp_c=req.max_winding_temp_c,
        min_clearance_mm=req.min_clearance_mm,
    )
