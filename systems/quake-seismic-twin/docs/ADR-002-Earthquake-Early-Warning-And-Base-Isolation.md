# ADR-002: Earthquake Early Warning Kinematics & Lead-Rubber Base Isolation MDOF Twin

- **Status:** Accepted
- **Date:** 2026-12-04
- **System:** `quake-seismic-twin` (v3.0 VIP Pro Gold Standard)

## Context

Earthquake damage mitigation relies on two complementary physical defenses:
1. **Temporal defense (EEW)**: Exploiting the velocity differential between fast compressional P-waves ($V_p \approx 6.0\text{ km/s}$) and slower destructive shear S-waves ($V_s \approx 3.5\text{ km/s}$) to trigger automated industrial shutdowns before strong shaking arrives.
2. **Structural defense (Seismic Base Isolation)**: Decoupling a superstructure from high-frequency horizontal ground acceleration using Lead-Rubber Bearings (LRB) to elongate the fundamental period and inject hysteretic damping.

## Decision

1. **EEW Arrival & Blind-Zone Model**:
   - Hypocentral distance $R = \sqrt{R_{\text{epi}}^2 + h^2}$ governs P-arrival ($R/V_p$), S-arrival ($R/V_s$), and surface wave arrival ($R/(0.91 V_s)$).
   - Net actionable lead-time subtracts telemetry/algorithm detection latency $t_{\text{detect}}$ from the S-P interval: $\Delta t_{\text{net}} = \max(0, R(1/V_s - 1/V_p) - t_{\text{detect}})$.
   - Stations inside the epicentral blind-zone radius $R_{\text{blind}}$ are explicitly flagged as `BLIND_ZONE`, while actionable stations evaluate five industrial control triggers (substation breakers, lithography retract, gas valves, high-speed rail braking, hospital elevator homing).
   - A deterministic 180-sample 3-component (`Z / N / E`) accelerogram illustrates vertical-dominant P-wave onset followed by horizontal-dominant S-wave shear energy.

2. **MDOF Fixed-Base vs Lead-Rubber Base Isolation Comparison**:
   - Fixed-base fundamental period $T_{\text{fixed}} = 0.085 N^{0.88}$ ($\zeta = 5\%$) is shifted to $T_{\text{iso}} = \sqrt{T_{\text{fixed}}^2 + T_b^2}$ with LRB effective damping $\zeta_b = 20\%$ (configurable `8%–35%`).
   - Spectral demand follows an ASCE 7 / Eurocode 8 damped design spectrum with soil-and-magnitude corner period $T_c$, plus a `0.114 * Sa_fixed` lead-core yield harmonic floor.
   - At canonical 10-story alluvial basin parameters ($T_b = 2.6\text{ s}, \zeta_b = 0.20$), base isolation reduces peak inter-story drift by **~72%**, shifting the building from `LIFE_SAFETY` / `COLLAPSE_PREVENTION` into `OPERATIONAL` while reporting exact isolator bearing displacement and `1.25x` seismic moat clearance requirements.

## Consequences

- **Positive:** Engineers and students directly observe the structural tradeoff between isolator period elongation (lower superstructure drift) and bearing moat displacement (wider architectural gap).
- **Compliance:** Outputs map cleanly to FEMA 356 / ASCE 41 performance tiers and export alongside QuakeML 1.2 XML and GeoJSON ShakeMap telemetry.
