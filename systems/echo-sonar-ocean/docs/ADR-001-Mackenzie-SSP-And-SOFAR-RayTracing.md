# ADR-001: Mackenzie (1981) Sound Speed Profile and Snell RK4 SOFAR Ray Tracing

- **Status:** Accepted
- **Date:** 2026-12-04
- **Service:** `services/sonar-acoustics-python` & `web/src/engine/sonarAcoustics.ts`

## Context

Deep-ocean acoustic propagation cannot be approximated with a constant sound speed (`1500 m/s`). Vertical variations in temperature `T(z)`, salinity `S(z)`, and hydrostatic pressure `z` bend acoustic wavefronts according to Snell's law, creating two critical physical regimes:

1. **SOFAR (Sound Fixing and Ranging) Waveguide:** Around `850–1,250 m` depth in mid-latitude oceans, cooling through the permanent thermocline lowers `c(z)` while increasing hydrostatic pressure raises `c(z)` below the thermocline. Rays launched near this velocity minimum refract continuously back toward the axis and propagate tens to thousands of kilometers without boundary loss.
2. **Acoustic Shadow Zones:** When a shallow transmitter operates above a steep thermocline, rays bend steeply downward away from the upper ocean, leaving mid-range depth corridors with near-zero acoustic ensonification.

## Decision

1. **Equation of State:** Implement the **Mackenzie (1981)** nine-term empirical formula:
   `c(T, S, z) = 1448.96 + 4.591T - 5.304e-2 T^2 + 2.374e-4 T^3 + 1.340(S - 35) + 1.630e-2 z + 1.675e-7 z^2 - 1.025e-2 T(S - 35) - 7.139e-13 T z^3`
   paired with a `C^1`-smooth softplus mixed-layer + exponential thermocline profile across four canonical ocean provinces (`PACIFIC_TEMPERATE`, `NORTH_ATLANTIC_DEEP`, `EQUATORIAL_TRENCH`, `POLAR_ARCTIC_DUCT`).
2. **Singularity-Free RK4 Ray Integrator:** Rather than integrating `dz/dr = tan(theta)` (which suffers stiffness near horizontal turning points), integrate the arc-length Eikonal ODE system:
   `dr/ds = cos(theta)`, `dz/ds = sin(theta)`, `dtheta/ds = -(cos(theta) / c(z)) * (dc/dz)`
   using 4th-order Runge-Kutta (`ds = 100 m` default).
3. **Numerical Invariant Verification:** Track the Snell ray parameter `p = cos(theta) / c(z)` along every non-bouncing step and report `max_snell_invariant_drift` directly in the API response (enforced `< 1e-4` in automated tests).
4. **Exact Python / TypeScript Parity:** Mirror every province constant, finite-difference gradient step (`h = 0.5 m`), and RK4 coefficient 1:1 in `web/src/engine/sonarAcoustics.ts` so static GitHub Pages deployments deliver bit-consistent physics with zero external API latency.

## Consequences

- Smooth `C^1` vertical profiles prevent spurious numerical kinks at the mixed-layer boundary.
- Both SOFAR sinusoidal waveguide ducting and shallow-source acoustic shadow zones emerge organically from first principles rather than scripted animations.
- Future extensions (range-dependent bathymetric reflection slopes or Munk canonical profiles) can be added cleanly by swapping `sound_speed_at_depth(z, cfg)`.
