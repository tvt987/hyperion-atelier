# ADR-001: Denavit-Hartenberg Forward Kinematics, Damped Least-Squares (Levenberg-Marquardt) & FABRIK Hybrid Inverse Kinematics

## Status
Accepted — v3.0.0 (Synapse Robotics IK, System #62)

## Context
Industrial 6-DOF collaborative robot manipulators (UR5e / KUKA LBR iiwa class) require deterministic, sub-millimeter inverse kinematics across a spherical workspace while smoothly navigating internal wrist singularities (`J5 -> 0 deg`), elbow boundary singularities (`J3 -> 0 deg`), and joint angle hard stops (`[-180, 180] deg`). Furthermore, our platform requires an exact 1:1 computational twin between the Python 3.12 FastAPI service and the browser-side TypeScript engine so real-time 60 FPS WebGL interaction never stalls on network round-trips.

## Decision
1. **Standard Denavit-Hartenberg (DH) Forward Kinematics:**
   - Each joint transform is evaluated as `A_i = R_z(theta_i) * T_z(d_i) * T_x(a_i) * R_x(alpha_i)` across 6 revolute joints (`J1` Base Yaw through `J6` Wrist Roll), yielding exact `4x4` homogeneous transforms `T_0 .. T_6` with right-handed orthonormal rotation blocks `SO(3)`.
   - Robotics Z-up world coordinates `(X_rob, Y_rob, Z_rob)` map into Three.js Y-up space via the proper rigid rotation `(X_rob, Z_rob, -Y_rob)` (`det = +1`).

2. **Geometric Jacobian & Yoshikawa Manipulability Ellipsoid:**
   - The `6x6` geometric Jacobian `J = [J_v; J_w]` is assembled analytically from each frame origin `p_j` and joint axis `z_j`: `J_v[:, j] = z_j x (p_e - p_j)` and `J_w[:, j] = z_j`, verified against central finite differences to `< 1e-5`.
   - The Yoshikawa manipulability index `w = sqrt(det(J * J^T))` and full singular spectrum (`sigma_1 .. sigma_6`) are computed via cyclic Jacobi symmetric eigendecomposition on `J * J^T` (plus `J_v * J_v^T` for the 3D translational manipulability ellipsoid rendered around the TCP).

3. **Adaptive Damped Least-Squares (Levenberg-Marquardt) & FABRIK Hybrid Solver:**
   - Standard pseudoinverse IK (`J^+ e`) explodes near singularities as `sigma_min -> 0`. We solve `(J_eff * J_eff^T + lambda_eff^2 * I) y = e_eff`, `dq = J_eff^T y`, where `lambda_eff` adapts automatically when `w < 0.015`.
   - Orientation residual uses the singularity-free `SO(3)` axis-angle logarithm map `log(R_target * R_curr^T)` with Siciliano column cross-product fallback near `180 deg`.
   - In `fabrik_hybrid` mode, a 3D geometric FABRIK pass solves the major shoulder-elbow-wrist triangle (`a_2 = 0.425 m`, `a_3 = 0.392 m`) to warm-start DLS, eliminating local minima on large reconfigurations.
   - Every iteration clamps step magnitude (`<= 0.35 rad`) and enforces hard joint limits `[-180, 180] deg`.

## Consequences
- Zero native BLAS/LAPACK runtime dependency; identical deterministic floating-point execution in Python 3.12 and TypeScript ES2022.
- Sub-1.5 mm convergence across reachable workspace poses and bounded joint steps even on unreachable or singular boundary probes.
- Direct real-time visualization of the 3D manipulability ellipsoid and singular value spectrum without server round-trip latency.
