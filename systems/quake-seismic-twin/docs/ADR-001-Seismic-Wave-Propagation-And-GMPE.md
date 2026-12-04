# ADR-001: Deterministic Seismic Wave Propagation & Vs30 GMPE Engine

- **Status:** Accepted
- **Date:** 2026-12-04
- **System:** `quake-seismic-twin` (v3.0 VIP Pro Gold Standard)

## Context

Real-time Earthquake Early Warning (EEW) digital twins and structural vulnerability simulators require deterministic, low-latency ground motion predictions that simultaneously run on the Python FastAPI backend (`services/seismic-physics-python`) and locally in the browser (`web/src/engine/seismicPhysics.ts`) so GitHub Pages static deployments remain 100% interactive without requiring a live backend server.

## Decision

1. **Hanks & Kanamori (1979) Moment Magnitude Source Model**:
   - Compute seismic moment directly from physical fault geometry and crustal shear modulus:
     $$M_0\text{ [N}\cdot\text{m]} = \mu \cdot L \cdot W \cdot D, \quad M_w = \frac{2}{3}\log_{10}(M_0 \cdot 10^7) - 10.7$$
   - Radiated seismic energy uses the Gutenberg-Richter relation $\log_{10}(E_s\text{ [J]}) = 1.5 M_w + 4.8$, paired with a Brune circular-equivalent stress drop estimate and rupture duration $\tau_r = L / (0.8 V_s)$.

2. **NGA-West2 Calibrated GMPE with Nonlinear $V_{S30}$ Basin Amplification**:
   - Compute reference rock ($V_{S30,\text{ref}} = 760\text{ m/s}$) $\ln(\text{PGA}_{\text{rock}})$ using magnitude-dependent near-fault saturation $h_{\text{sat}}(M_w)$, geometric spreading ($-1.22 \ln R_{\text{eff}}$), anelastic attenuation ($-0.0035 R_{\text{eff}}$), and style-of-faulting adjustment (`reverse` > `strike_slip` > `normal`).
   - Apply basin site amplification $A_{\text{lin}} = (760 / V_{S30})^{0.42}$ modulated by high-strain nonlinear soil damping $f_{\text{nl}} = (1 + 0.45 \cdot \text{PGA}_{\text{rock}} \cdot s_{\text{soil}})^{-1}$ so soft alluvial basins amplify moderate motions realistically while saturating under extreme near-fault shaking.

3. **Worden et al. (2012) Combined PGA/PGV ShakeMap MMI**:
   - Blend PGA-derived and PGV-derived intensity estimates (`0.45 * MMI_pga + 0.55 * MMI_pgv`) clamped to `[1.0, 10.0]` (`I–X`) across a 14-point attenuation profile (`5–200 km`) and RFC 7946 GeoJSON concentric isoseismal contours.

## Consequences

- **Positive:** Identical deterministic outputs (`< 1e-4` parity) across FastAPI and React/Three.js; sub-millisecond evaluation enables 60 FPS interactive slider feedback and 3D wavefront synchronization.
- **Trade-off:** Uses an analytical closed-form GMPE rather than 3D finite-difference wavefield grids (SPECFEM3D), prioritizing interactive educational and engineering transparency over basin-edge 3D scattering simulations.
