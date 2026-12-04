# ADR-002: Minimum-Jerk Trajectory Planning, 3D Spherical Obstacle Avoidance & Joint Torque Thermal Dynamics

## Status
Accepted — v3.0.0 (Synapse Robotics IK, System #62)

## Context
Industrial pick-and-place and cleanroom cobot workcells must move smoothly between Cartesian waypoints without exciting mechanical resonance (infinite jerk at start/stop), must avoid fixtures or human workspace envelopes modeled as 3D bounding spheres, and must stay within actuator peak torque (`150 N·m` base/shoulder/elbow, `28 N·m` wrist axes) and Class-F motor winding thermal limits (`110 C` ceiling).

## Decision
1. **Quintic Minimum-Jerk & Cubic Polynomial Time Scaling:**
   - Default `quintic` profile applies `s(tau) = 10*tau^3 - 15*tau^4 + 6*tau^5` (`tau = t / T`), guaranteeing zero initial and final velocity (`s'(0)=s'(1)=0`) and zero initial and final acceleration (`s''(0)=s''(1)=0`), minimizing integrated squared jerk.
   - Optional `cubic` profile `s(tau) = 3*tau^2 - 2*tau^3` allows engineers to compare lower mid-span peak velocity (`1.5x` vs `1.875x` average) against non-zero boundary acceleration impulses.

2. **3D Spherical Obstacle Avoidance via Raised Bezier Detour & Link Clearance Checks:**
   - Before sampling, the planner computes the exact point-to-segment distance from the obstacle sphere center to the direct start-goal chord against `R_safe = radius_m + safety_margin_m`.
   - When clearance is insufficient, an outward upward-biased control point `P_ctrl` is synthesized within the reachable workspace shell (`r_xy <= 0.78 m`, `z in [0.12, 0.92] m`) to form a smooth quadratic Bezier arc `B(u)`.
   - Every waypoint solves continuous warm-started IK and verifies exact 3D point-to-segment clearance across all articulated links (`J1->J2` through `J5->J6`), reporting signed `min_clearance_m` and `collision_free`.

3. **Static Gravity, Payload & Dynamic Torque + Thermal Duty Model:**
   - Using virtual work across the DH kinematic chain, each joint `i` computes static link gravity torque `tau_links,i = -sum_{k>=i} z_i . ((p_com,k - p_i) x (m_k * g))` plus TCP payload torque `tau_payload,i`, plus dynamic inertial and viscous damping torque `I_eff * q_ddot + b * q_dot`.
   - Motor phase current `I = |tau| / K_t` drives copper `I^2 R` dissipation and steady-state winding temperature rise relative to ambient (`28 C`) against the `110 C` Class-F insulation ceiling (`thermal_load_pct`).

4. **Standards-Compliant URDF & ROS 2 MoveIt2 Export:**
   - All DH kinematics, joint limits, inertias, and timed trajectory points (`positions`, `velocities`, `accelerations`, `effort`, `time_from_start`) serialize directly to URDF XML and `moveit_msgs/msg/RobotTrajectory` JSON.

## Consequences
- Smooth, resonance-free cobot transitions verifiable in both 3D animation and joint angle/velocity SVG profiles.
- Immediate engineering visibility into torque bottlenecks (`J2` shoulder pitch under heavy extended payloads) and thermal derating margins before deploying to ROS 2 MoveIt2 hardware controllers.
