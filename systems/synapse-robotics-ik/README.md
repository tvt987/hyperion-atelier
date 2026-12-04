# Synapse Robotics v3.0 (`synapse-robotics-ik`)

**Crown Jewel System #62** — 3D 6-DOF Articulated Robot Arm Inverse Kinematics (DLS Levenberg-Marquardt & FABRIK Hybrid), Collision-Free Minimum-Jerk Trajectory Planner, Yoshikawa Manipulability Ellipsoid Singularity Detector, and Joint Torque Thermal Dynamics Lab.

## Highlights

- **Precision Robotics Ceramic Daylight UI:** Cleanroom ceramic `#F7F8FA`, telemetry white `#FFFFFF`, precision grid `#DCE3EC`, Servo Cobalt `#2563EB`, Lidar Emerald `#059669`, Torque Orange `#EA580C`, Singularity Crimson `#DC2626`. Zero UI emojis, zero dingbats, full **EN / VI** bilingual parity.
- **Exact 1:1 Python + TypeScript Robotics Engine:**
  - Standard Denavit-Hartenberg (DH) `4x4` homogeneous forward kinematics (`T_0 .. T_6`) for a 6-DOF industrial cobot arm (`J1` Base Yaw through `J6` Wrist Roll).
  - Adaptive Damped Least-Squares (Levenberg-Marquardt) Jacobian IK + 3D FABRIK geometric warm-start hybrid solver enforcing `[-180, 180] deg` joint limits.
  - Analytical `6x6` geometric Jacobian, cyclic Jacobi symmetric eigensolver, Yoshikawa manipulability index `w = sqrt(det(J*J^T))`, singular value spectrum `sigma_1 .. sigma_6`, and 3D translational manipulability ellipsoid.
  - Quintic minimum-jerk (`10t^3 - 15t^4 + 6t^5`) and cubic (`3t^2 - 2t^3`) trajectory planner with automated 3D spherical obstacle avoidance Bezier detours and exact link-to-sphere signed clearance checks.
  - Virtual-work static link gravity + TCP payload torque (`N.m`), dynamic inertia/friction torque, Class-F motor winding thermal load (`28 C` ambient to `110 C` rating), and URDF XML / ROS 2 MoveIt2 `RobotTrajectory` JSON exporter.
- **Wave 9 60 FPS WebGL Viewport:** `OrbitControls` with damping, silky exponential camera lerp (`CELL / WRIST / TOP-DOWN`), `devicePixelRatio <= 2`, `visibilitychange` + `IntersectionObserver({ threshold: 0.05 })` rAF pause/resume, clamped `dt <= 0.05s`, deduplicated `scene.traverse()` disposal, throttled `500ms` Live FPS pill, `prefers-reduced-motion` support, and input-guarded keyboard shortcuts (`1-4`, `Space`, `R`, `L`, `?`, `Esc`).

## Architecture

- `services/robotics-ik-python/` — Python 3.12 FastAPI + Pydantic v2 REST service (`/api/v1/health`, `/api/v1/solve-ik`, `/api/v1/plan-trajectory`, `/api/v1/joint-dynamics`, `/api/v1/export-urdf`) with `pytest` test suite and non-root `Dockerfile`.
- `web/` — Vite 6 + React 19 + TypeScript + Three.js interactive lab (`base: '/synapse-robotics-ik/'`, strict OWASP CSP, `React.lazy` + `manualChunks`, Vitest suite).
- `openapi/openapi.yaml` — OpenAPI 3.1.0 contract.
- `docker-compose.yml` — Full-stack local orchestration (API on `:8062`, Web on `:4262`).
- `docs/` — Architectural Decision Records (`ADR-001`, `ADR-002`).

## Quickstart

```bash
# Backend tests (plain pytest -q via pytest.ini)
cd services/robotics-ik-python
pytest -q

# Frontend tests & production build
cd ../../web
npm ci
npm test
npm run build
npx vite preview --port 4262
```
