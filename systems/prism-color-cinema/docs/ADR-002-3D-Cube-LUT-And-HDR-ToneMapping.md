# ADR-002: ACES 2.0 Monotonic S-Curve HDR/SDR Tone Mapping & Iridas 33x33x33 `.cube` / ASC-CDL Export

- **Status:** Accepted
- **Date:** 2026-12-04
- **Owners:** Prism Color Cinema Engineering

## Context
Modern DI grading pipelines must master a single scene-referred ACEScg grade to multiple luminance envelopes—**SDR 100 nits (Rec.709)**, **HDR PQ 1,000 nits (Rec.2020 ST 2084)**, and **HDR PQ 4,000 nits (Dolby Vision / Rec.2020 ST 2084)**—while exporting portable look packages (`.cube` 3D LUTs and ASC-CDL XML sidecars) consumable by DaVinci Resolve, Baselight, Nuke, and onset LUT boxes.

## Decision
1. **Middle-Gray-Anchored ACES 2.0 S-Curve Tone Scale:** We implement a smooth, strictly monotonic Michaelis-Menten highlight roll-off coupled with a shadow-flare toe:
   $$L_{\text{nits}}(x) = L_{\text{peak}} \cdot \frac{x^p}{x^p + \sigma^p} \cdot \frac{x}{x + t_{\text{toe}}}$$
   where $\sigma$ is solved in closed form so that `18%` scene-referred middle gray (`0.18`) anchors deterministically to `18.0 nits` (`SDR_100`), `20.0 nits` (`HDR_PQ_1000`), and `22.0 nits` (`HDR_PQ_4000`). A luminance-weighted path-to-white highlight desaturation prevents unnatural hue skew on high-intensity speculars (`+4 EV` to `+10 EV`).
2. **SMPTE ST 2084 Perceptual Quantizer (PQ):** HDR targets encode Rec.2020 display luminance directly via exact ST 2084 OETF constants (`m1 = 2610/16384`, `m2 = 2523/4096 * 128`, `c1 = 3424/4096`, `c2 = 2413/4096 * 32`, `c3 = 2392/4096 * 32`), verified against published reference points (`100 nits ~ 0.5081`, `1,000 nits ~ 0.7518`, `4,000 nits ~ 0.9026`).
3. **Iridas `.cube` 3D LUT (`33x33x33` = 35,937 entries) & ASC-CDL v1.2 XML:**
   - The `.cube` generator iterates in strict Iridas **Red-fastest, Green-middle, Blue-slowest** order with `DOMAIN_MIN 0.000000 0.000000 0.000000`, `DOMAIN_MAX 1.000000 1.000000 1.000000`, sanitized `TITLE`, and SHA-256 content digest.
   - Lift/Gamma/Gain + Exposure + Kelvin/Tint + Contrast + Saturation parameters map cleanly into an XML-escaped **ASC-CDL v1.01/v1.2** `<ColorDecisionList>` containing `<SOPNode>` (`Slope`, `Offset`, `Power`) and `<SatNode>` (`Saturation`).

## Consequences
- Generated `.cube` and `.cdl` deliverables pass strict structural, Red-fastest ordering, and XML well-formedness tests in both Python pytest and browser Vitest suites.
- Interactive grading changes deform the `9x9x9` (729-node) Three.js 3D LUT lattice in under 4 ms per frame while full `33x33x33` mastering exports complete in `< 150 ms`.
