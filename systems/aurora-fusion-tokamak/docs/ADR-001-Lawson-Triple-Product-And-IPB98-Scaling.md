# ADR-001: Bosch-Hale D-T Reactivity, Lawson Triple Product & IPB98(y,2) Confinement Scaling

- **Status:** Accepted
- **Date:** 2026-12-04
- **Context:** Aurora Fusion v3.0 Tokamak Plasma Digital Twin (`services/tokamak-physics-python` & `web/src/engine`)

## 1. Decision

We adopt an exact, deterministic 1D profile-integrated magnetic confinement fusion physics kernel shared 1:1 between the Python 3.12 FastAPI backend and the TypeScript client twin:

1. **Bosch-Hale (1992) D-T Fusion Reactivity (`Nucl. Fusion 32, 611`):**
   - Evaluates $\langle \sigma v \rangle(T_i)$ across $0.2 \le T_i \le 100\text{ keV}$ using the 7-coefficient rational-Padé Gamow parameterization ($B_G = 34.3827\text{ keV}^{1/2}$, $m_r c^2 = 1124656\text{ keV}$).
   - Preserves exact optimal reactivity-per-pressure-squared ($\langle \sigma v \rangle / T^2$) peaking at $14\text{–}16\text{ keV}$, driving the true minimum of the Lawson ignition boundary around $3.07 \times 10^{21}\text{ keV}\cdot\text{s}/\text{m}^3$.

2. **Lawson Triple-Product Criterion with Bremsstrahlung Penalty:**
   - Computes required $(n T \tau_E)_Q(T)$ for $Q = 1$ (scientific breakeven), $Q = 10$ (ITER burning plasma), and $Q \to \infty$ (self-sustained ignition):
     $$(n T \tau_E)_Q(T) = \frac{12 k_B T^2}{E_\alpha \left(1 + \frac{5}{Q}\right) \langle \sigma v \rangle(T) - 4 C_B Z_{\text{eff}} \sqrt{T}}$$
   - Explicitly captures the radiative cutoff near $T \approx 4.4\text{ keV}$ where Bremsstrahlung power exceeds D-T alpha self-heating.

3. **20-Shell Radial Profile Integration:**
   - Integrates parabolic H-mode density ($\alpha_n = 0.25$) and temperature ($\alpha_T = 1.45$) profiles over normalized minor radius $\rho \in [0, 1]$ with helium ash and beryllium/tungsten impurity dilution $f_{\text{DT}} = \max(0.45, 1 - 0.25(Z_{\text{eff}} - 1))$.
   - Reproduces published machine baselines simultaneously:
     - **ITER Q=10 ($R_0=6.2\text{ m}, B_T=5.3\text{ T}, I_p=15\text{ MA}$):** $P_{\text{fus}} \approx 565\text{ MW}$, $Q \approx 11.3$, $q_{95} = 3.00$, $f_G = 0.85$.
     - **SPARC Compact HTS ($R_0=1.85\text{ m}, B_T=12.2\text{ T}, I_p=8.7\text{ MA}$):** $P_{\text{fus}} \approx 151\text{ MW}$, $Q \approx 13.6$, $f_G = 0.36$.
     - **JET DTE2 ($R_0=2.96\text{ m}, B_T=3.45\text{ T}, I_p=3.5\text{ MA}$):** $P_{\text{fus}} \approx 11\text{ MW}$, $Q \approx 0.35$.

4. **IPB98(y,2) H-Mode Thermal Energy Confinement Scaling (`Nucl. Fusion 39, 2175`):**
   $$\tau_{E,98(y,2)} = H_{98} \cdot 0.0562 \cdot I_p^{0.93} B_T^{0.15} n_{19}^{0.41} P_{\text{loss}}^{-0.69} R_0^{1.97} \kappa^{0.78} \epsilon^{0.58} M^{0.19}$$
   - Captures realistic power degradation ($P_{\text{loss}}^{-0.69}$) and machine size advantage ($R_0^{1.97}$) across compact HTS and reactor-scale tokamaks.

## 2. Consequences

- **Positive:** Zero empirical fudge tables per machine; moving any single engineering control ($B_T, I_p, n_e, T_i, P_{\text{aux}}, Z_{\text{eff}}$) propagates physically across $P_{\text{fus}}$, $P_\alpha$, $\tau_E$, $n T \tau_E$, $\beta_N$, and divertor heat load.
- **Positive:** 1:1 deterministic parity between FastAPI Python and browser TypeScript guarantees offline GitHub Pages interactivity without server latency while preserving exact numerical equivalence verified by CI golden parity tests.
- **Trade-off:** Uses 0D/1D prescribed parabolic profiles rather than full 2D Grad-Shafranov free-boundary transport (JINTRAC/TRANSP), trading multi-minute HPC runtime for sub-millisecond interactive control.
