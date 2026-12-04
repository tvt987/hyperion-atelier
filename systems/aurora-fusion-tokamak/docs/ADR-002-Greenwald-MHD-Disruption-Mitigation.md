# ADR-002: Greenwald Density Limit, Troyon Beta Stability & Hybrid AI Saddle-Coil / MGI Disruption Mitigation

- **Status:** Accepted
- **Date:** 2026-12-04
- **Context:** Aurora Fusion v3.0 MHD Stability & Disruption Mitigation Subsystem

## 1. Decision

Unmitigated major disruptions in reactor-scale tokamaks ($W_{\text{th}} > 300\text{ MJ}$, $I_p = 15\text{ MA}$) can melt tungsten divertor monoblocks ($> 100\text{ MW/m}^2$ transient thermal quench), generate multi-mega-ampere relativistic runaway electron (RE) beams, and induce $> 40\text{ MN}$ electromagnetic halo forces on the vacuum vessel.

We model three coupled MHD operational boundaries and four deterministic control modes:

1. **Operational Stability Boundaries:**
   - **Edge Safety Factor ($q_{95}$):** Shaped cylindrical + toroidicity ITER approximation. Crossing $q_{95} < 2.5$ elevates external kink risk; $q_{95} < 2.0$ triggers catastrophic $m=2/n=1$ kink lock.
   - **Greenwald Density Limit ($n_G = I_p / (\pi a^2)$):** Edge radiative collapse accelerates above $f_G = n_{20} / n_G > 0.85$ and breaches stability at $f_G \ge 1.0$.
   - **Troyon Normalized Beta Limit ($\beta_N = \beta_T(\%) a B_T / I_p$):** No-wall Resistive Wall Mode (RWM) limit at $\beta_N = 2.8$, extendable up to $\beta_N = 3.55$ with active 3D saddle-coil feedback.
   - **Eich (2013) SOL Divertor Heat Load ($q_{\text{div}}$):** Computes scrape-off layer width $\lambda_q \propto B_{\text{pol}}^{-1.19}$ and wetted strike-point area against the $10\text{ MW/m}^2$ tungsten steady-state engineering limit.

2. **Disruption Mitigation Control Architecture:**
   - `NONE`: Open-loop discharge; full runaway kink wobble and unmitigated divertor thermal quench.
   - `MAGNETIC_FEEDBACK`: 3D non-axisymmetric saddle coils ($0\text{–}120\text{ kA}$) driven by real-time AI precursor prediction ($< 10\text{ ms}$ latency) damp $n=1$ kink/RWM wobble by up to $78\%$ and lift the effective Troyon ceiling without terminating the plasma burn.
   - `MGI_SHATTERED_PELLET`: Massive Gas Injection / Shattered Pellet Injection of cryogenic Neon/Deuterium ($0\text{–}15\text{ kPa}\cdot\text{m}^3$) radiates up to $94\%$ of thermal energy isotropically onto the first wall, slashing peak divertor strike heat flux and suppressing runaway electron avalanche growth.
   - `HYBRID_AI_MGI`: Combines continuous magnetic feedback damping with armed sub-10 ms SPI/MGI radiation shielding for maximum vessel protection (`PROTECTED` verdict) and immediate visual stabilization of the 3D plasma torus.

3. **IMAS IDS Discharge Traceability:**
   - Every simulated discharge and mitigation trajectory exports to an ITER **IMAS Data Dictionary 3.41.0** JSON structure (`ids_properties`, `equilibrium`, `core_profiles`, `summary`, `mhd_disruption_mitigation`) sealed with a canonical SHA-256 digest for reproducible post-shot verification.

## 2. Consequences

- **Positive:** Operators and engineers can inject an active `ITER_MHD_FAULT` ($f_G = 1.08$, $q_{95} = 2.08$, $\beta_N = 3.46$) and immediately inspect both the 3D helical kink wobble and quantitative 0–50 ms quench timeline attenuation across all four mitigation strategies.
- **Positive:** Explicitly models actuation latency (`response_latency_ms`), demonstrating why sub-12 ms AI disruption prediction is mission-critical ahead of a 22 ms thermal quench peak.
