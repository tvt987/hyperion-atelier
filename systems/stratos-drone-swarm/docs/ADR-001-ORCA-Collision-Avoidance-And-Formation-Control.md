# ADR-001: 3D ORCA Reciprocal Velocity Obstacles & Multi-Tier Formation Control

- **Status:** Accepted
- **Date:** 2026-12-04
- **Owners:** Stratos Autonomy Engineering (`tvt987`)

## Context

Coordinating `16` to `64` autonomous multirotor UAVs in dense 3D tactical airspace presents three coupled control hazards:

1. **Reciprocal Oscillation:** Pure Reynolds Boids separation forces oscillate when two quadrotors converge head-on during formation morphing (`V-Wedge` to `Geodesic Dome` or `Orbit Ring`), leading to transient safety-envelope violations (`d < 4.0 m`).
2. **Downwash Vortex Interaction:** Multirotors flying directly above another rotor disk experience severe turbulent air entrainment, causing sudden altitude drops.
3. **Dynamic RF Jamming No-Fly-Zone (NFZ) Rerouting:** When a crimson RF jamming sphere activates mid-flight, dozens of drones simultaneously bend around the spherical boundary, creating localized high-density pinch points.

## Decision

We adopt a **two-layer hybrid velocity controller** replicated deterministically (`1:1` float-parity) in Python (`services/swarm-autonomy-python/app/physics.py`) and TypeScript (`web/src/engine/swarmPhysics.ts`):

1. **Preferred Velocity Synthesis (`v_pref`):**
   - Springs toward echelon-staggered 3D formation slots (vertical staggering of `3.2 m` to `8.5 m` across wings and checkerboard grid cells mitigates downwash).
   - Blends Reynolds Boids cohesion (`w = 0.14`), velocity alignment (`w = 0.22`), and soft proximity repulsion.
   - Adds tangential + radial avoidance around active RF jamming spheres (`guard_r = 1.18 * jam_radius`) with a positive altitude climb bias to preserve UWB line-of-sight over the jammer dome.

2. **3D ORCA Half-Plane Projection (`compute_orca_velocity_3d`):**
   - For every neighbor within `18.0 m`, constructs the truncated 3D velocity obstacle over time horizon `tau = 2.4 s` using expanded safety radius `R_comb = 1.15 * safety_radius_m`.
   - Applies a **reciprocal responsibility split**: `0.52` against healthy cooperative peers, automatically escalating to `1.00` full unilateral avoidance responsibility against `QUARANTINED` (Byzantine or unresponsive) UAVs.
   - Solves violated half-planes iteratively, enforces quadrotor acceleration bounds (`14.0 m/s^2`), speed cap (`max_speed_mps`), and hard altitude floor (`8.0 m`), followed by a hard-clearance relaxation invariant pass.

## Consequences

- **Positive:** Guarantees collision-free trajectories (`min_separation_overall_m >= 0.96 * safety_radius_m`) across all 4 formations up to 64 UAVs, even when an RF jamming sphere forces simultaneous lateral rerouting.
- **Positive:** Bit-deterministic execution via a shared 32-bit LCG (`1664525 * s + 1013904223`) guarantees identical telemetry across FastAPI backend tests and the browser 3D WebGL twin.
- **Trade-off:** Pairwise neighbor evaluation is `O(N^2)` per tick (`4096` checks at `N = 64`), which executes in sub-millisecond time for `N <= 64` without spatial hashing complexity; scaling beyond `250` UAVs would require an octree or uniform spatial hash grid.
