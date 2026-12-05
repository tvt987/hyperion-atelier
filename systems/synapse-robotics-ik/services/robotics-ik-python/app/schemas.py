"""Pydantic v2 request and response schemas for Synapse Robotics IK API."""

from __future__ import annotations

from typing import Literal
from pydantic import BaseModel, Field, field_validator


class SolveIKRequest(BaseModel):
    target_position: list[float] = Field(
        default=[0.46, 0.14, 0.44],
        min_length=3,
        max_length=3,
        description="Target TCP position [x, y, z] in meters.",
    )
    target_euler_deg: list[float] = Field(
        default=[180.0, 0.0, 15.0],
        min_length=3,
        max_length=3,
        description="Target TCP ZYX Euler orientation [roll, pitch, yaw] in degrees.",
    )
    seed_joints_deg: list[float] | None = Field(
        default=None,
        min_length=6,
        max_length=6,
        description="Optional 6-element seed joint vector in degrees [-180, 180].",
    )
    solver_mode: Literal["dls", "fabrik_hybrid"] = Field(default="dls")
    damping: float = Field(default=0.045, ge=0.005, le=0.5)
    orientation_weight: float = Field(default=0.35, ge=0.0, le=1.0)
    max_iterations: int = Field(default=90, ge=5, le=250)

    @field_validator("target_position")
    @classmethod
    def validate_target_bounds(cls, v: list[float]) -> list[float]:
        if not (-1.2 <= v[0] <= 1.2 and -1.2 <= v[1] <= 1.2 and -0.2 <= v[2] <= 1.3):
            raise ValueError("Target position must stay within [-1.2, 1.2]m XY and [-0.2, 1.3]m Z.")
        return v

    @field_validator("seed_joints_deg")
    @classmethod
    def validate_seed_limits(cls, v: list[float] | None) -> list[float] | None:
        if v is not None:
            for angle in v:
                if angle < -180.0 or angle > 180.0:
                    raise ValueError("Seed joint angles must be within [-180, 180] degrees.")
        return v


class PlanTrajectoryRequest(BaseModel):
    start_position: list[float] = Field(default=[0.42, -0.26, 0.36], min_length=3, max_length=3)
    goal_position: list[float] = Field(default=[0.42, 0.28, 0.42], min_length=3, max_length=3)
    start_euler_deg: list[float] = Field(default=[180.0, 0.0, -25.0], min_length=3, max_length=3)
    goal_euler_deg: list[float] = Field(default=[180.0, 0.0, 25.0], min_length=3, max_length=3)
    obstacle_center: list[float] = Field(default=[0.42, 0.0, 0.40], min_length=3, max_length=3)
    obstacle_radius_m: float = Field(default=0.11, ge=0.02, le=0.35)
    safety_margin_m: float = Field(default=0.04, ge=0.0, le=0.20)
    duration_s: float = Field(default=3.2, ge=0.4, le=15.0)
    samples: int = Field(default=33, ge=11, le=101)
    profile: Literal["quintic", "cubic"] = Field(default="quintic")
    payload_kg: float = Field(default=2.5, ge=0.0, le=12.0)
    solver_mode: Literal["dls", "fabrik_hybrid"] = Field(default="dls")
    damping: float = Field(default=0.045, ge=0.005, le=0.5)
    seed_joints_deg: list[float] | None = Field(default=None, min_length=6, max_length=6)


class JointDynamicsRequest(BaseModel):
    joints_deg: list[float] = Field(
        default=[15.0, 62.0, -78.0, -14.0, -78.0, 10.0],
        min_length=6,
        max_length=6,
    )
    payload_kg: float = Field(default=2.5, ge=0.0, le=12.0)
    joint_velocities_deg_s: list[float] | None = Field(default=None, min_length=6, max_length=6)
    joint_accelerations_deg_s2: list[float] | None = Field(default=None, min_length=6, max_length=6)
    ambient_temp_c: float = Field(default=28.0, ge=0.0, le=60.0)

    @field_validator("joints_deg")
    @classmethod
    def validate_joint_range(cls, v: list[float]) -> list[float]:
        for angle in v:
            if angle < -180.0 or angle > 180.0:
                raise ValueError("Joint angles must be within [-180, 180] degrees.")
        return v


class ExportUrdfRequest(BaseModel):
    joints_deg: list[float] = Field(
        default=[15.0, 62.0, -78.0, -14.0, -78.0, 10.0],
        min_length=6,
        max_length=6,
    )
    payload_kg: float = Field(default=2.5, ge=0.0, le=12.0)
    robot_name: str = Field(default="synapse_cobot_6dof", min_length=2, max_length=64)
    include_trajectory: bool = Field(default=True)
    start_position: list[float] = Field(default=[0.42, -0.26, 0.36], min_length=3, max_length=3)
    goal_position: list[float] = Field(default=[0.42, 0.28, 0.42], min_length=3, max_length=3)
    obstacle_center: list[float] = Field(default=[0.42, 0.0, 0.40], min_length=3, max_length=3)
    obstacle_radius_m: float = Field(default=0.11, ge=0.02, le=0.35)
    safety_margin_m: float = Field(default=0.04, ge=0.0, le=0.20)
    duration_s: float = Field(default=3.2, ge=0.4, le=15.0)
    samples: int = Field(default=21, ge=11, le=101)
    profile: Literal["quintic", "cubic"] = Field(default="quintic")


class CompareSolversRequest(BaseModel):
    target_position: list[float] = Field(default=[0.46, 0.16, 0.44], min_length=3, max_length=3)
    target_euler_deg: list[float] = Field(default=[180.0, 0.0, 16.0], min_length=3, max_length=3)
    seed_joints_deg: list[float] | None = Field(default=None, min_length=6, max_length=6)
    damping: float = Field(default=0.045, ge=0.005, le=0.5)
    orientation_weight: float = Field(default=0.35, ge=0.0, le=1.0)
    max_iterations: int = Field(default=90, ge=5, le=250)


class OptimizeCycleRequest(BaseModel):
    start_position: list[float] = Field(default=[0.44, -0.28, 0.34], min_length=3, max_length=3)
    goal_position: list[float] = Field(default=[0.44, 0.28, 0.38], min_length=3, max_length=3)
    obstacle_center: list[float] = Field(default=[0.44, 0.0, 0.38], min_length=3, max_length=3)
    obstacle_radius_m: float = Field(default=0.10, ge=0.02, le=0.35)
    safety_margin_m: float = Field(default=0.04, ge=0.0, le=0.20)
    payload_kg: float = Field(default=2.5, ge=0.5, le=12.0)
    ambient_temp_c: float = Field(default=28.0, ge=0.0, le=60.0)
    profile: Literal["quintic", "cubic"] = Field(default="quintic")
    solver_mode: Literal["dls", "fabrik_hybrid"] = Field(default="dls")
    damping: float = Field(default=0.045, ge=0.005, le=0.5)
    max_util_limit_pct: float = Field(default=85.0, ge=25.0, le=100.0)
    max_winding_temp_c: float = Field(default=90.0, ge=45.0, le=110.0)
    min_clearance_mm: float = Field(default=20.0, ge=0.0, le=250.0)
