# ADR-001: Rothermel (1972) Surface Fire Spread Physics & 1:1 Browser Digital Twin Parity

- **Status:** Accepted
- **Date:** 2026-12-04
- **Owners:** PyroTwin Systems Architecture (`tvt987/pyro-wildfire-twin`)

## Context
Wildfire tactical incident commanders and aerial dispatchers require sub-second sensitivity analysis across terrain slope, 20-ft open wind speed, dead fuel moisture, and fuel-bed structure. Purely empirical sliders or black-box ML regressors fail to reproduce physically critical nonlinearities such as moisture-of-extinction cutoff (`eta_M = 0` for `M_f >= M_x`), quadratic slope preheating (`phi_s ~ tan^2(theta)`), and Rothermel's midflame wind effectiveness ceiling (`0.9 * I_R`).

Additionally, PyroTwin must run both as a containerized FastAPI microservice (`services/wildfire-physics-python`) and as a zero-backend static WebGL workbench on GitHub Pages (`web/`) with **bit-for-bit deterministic parity** between Python and TypeScript.

## Decision
1. **Rothermel (1972) INT-115 + Albini (1976) Formulation:**
   - Implement exact packing ratio (`beta`, `beta_op`), Albini reaction velocity exponent `A = 133 * sigma^-0.7913`, cubic moisture damping `eta_M`, mineral damping `eta_s`, reaction intensity `I_R`, propagating flux ratio `xi`, wind factor `phi_w` (with Rothermel's `0.9 * I_R` effective wind limit), and slope factor `phi_s = 5.275 * beta^-0.3 * tan^2(slope)`.
   - Calibrate four canonical Anderson (1982) INT-122 surface fuel models: `FM1_SHORT_GRASS`, `FM4_CHAPARRAL`, `FM8_TIMBER_LITTER`, and `FM12_SLASH`, verifying benchmark ROS and Byram flame lengths against published USFS BehavePlus tables.
2. **Byram (1959) Fireline Intensity, Elliptical Growth & Spotting:**
   - Derive `I_B = H_A * R / 60` (`kW/m`) and `L_f = 0.0775 * I_B^0.46` (`m`), classifying operations against the four NWCG Hauling Chart suppression regimes (`DIRECT_HAND`, `DOZER_SEAT`, `LAT_VLAT_INDIRECT`, `EXTREME_CROWN`).
   - Compute Anderson (1983) elliptical length-to-breadth ratios `L/B`, Ramanujan perimeter approximations, and convective ember spotting transport distances capped physically at `4500 m`.
3. **Cross-Runtime SHA-256 Parity Guarantee:**
   - Standardize IEEE-754 half-up rounding (`r_fixed`) and canonical fixed-decimal serialization (`_fmt`) before SHA-256 hashing so Python 3.12 (`hashlib`) and TypeScript (`Web Crypto` / pure SHA-256) emit identical 64-character hex digests across all 4 fuel models and simulation regimes.

## Consequences
- **Positive:** Offline browser users on GitHub Pages experience identical scientific fidelity to the FastAPI container, continuously enforced by automated pytest + Vitest golden-vector SHA-256 parity tests.
- **Trade-off:** Single-class characteristic surface loading abstracts live-herbaceous/live-woody sub-strata into calibrated effective bed parameters rather than solving coupled multi-strata crown transitions (Rothermel 1991 / Van Wagner 1977), which remains a planned v4.0 extension.
