# ADR-001: Jensen Park (1983) Offshore Wake Physics & Active Yaw Wake-Steering

## Status
Accepted (v3.0.0)

## Context
Offshore multi-GW wind farms operate in low-turbulence marine atmospheric boundary layers (`k = 0.04 - 0.055`), causing downstream wind-turbine wakes to persist beyond `10D` and reducing array Annual Energy Production (AEP) by `15% - 35%` in aligned inflow conditions. Real-time digital twins require an analytical wake solver that runs sub-millisecond in both Python FastAPI services and the browser TypeScript twin while preserving aerodynamic invariants (Betz limit, momentum conservation, wake superposition, and yaw deflection).

## Decision
1. **Single-Wake Deficit (Jensen Park, 1983):**
   Compute axial velocity recovery at downstream distance `x` using:
   `v(x) = v0 * (1 - (1 - sqrt(1 - Ct_eff)) / (1 + 2 * k * x / D)^2)`
   with yaw-adjusted thrust `Ct_eff = Ct * cos^2(yaw)`.
2. **Lateral Wake Deflection (Jimenez Momentum Balance):**
   Compute initial wake skew angle `xi_0 = 0.5 * cos^2(yaw) * sin(yaw) * Ct` and lateral centerline deflection `dy(x) = xi_0 * x / (1 + k * x / D)`. Partial rotor interaction is resolved using exact analytical circle-circle overlap area `A_overlap(Rw, R0, d_lat) / A_rotor`.
3. **Multi-Wake Superposition (Katic, 1986):**
   Accumulate overlapping upstream velocity deficits using root-sum-square (RSS) kinetic-energy deficit superposition:
   `dv_total = min(0.75, sqrt(sum(dv_i^2)))`.
4. **Betz-Capped Cubic Power Curve & Yaw Trade-Off:**
   Enforce `Cp <= 16/27 (~0.592593)` strictly on every turbine, apply `cos^1.88(yaw)` upstream power derating, and automatically set last-row yaw to `0 deg` (zero downstream benefit).

## Consequences
- Under baseline North Sea offshore conditions (`v0 = 9.8 m/s`, `4x5` 15 MW array, `D = 236 m`, `6.2D x 4.5D`, `k = 0.05`, `yaw = 18.5 deg`), pure active yaw wake-steering lifts aligned-array output from `139.88 MW` to `155.89 MW` (`+11.45%` AEP wake-steering gain), while staggered array geometry lifts output further to `200.13 MW`.
- Exact 1:1 parity between `services/climate-grid-python/app/physics.py` and `web/src/engine/climatePhysics.ts` enables deterministic offline browser simulation alongside server-side verification and NetCDF/GeoJSON export.
