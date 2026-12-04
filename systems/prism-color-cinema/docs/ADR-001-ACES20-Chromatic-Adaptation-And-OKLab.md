# ADR-001: ACES 2.0 AP1 Primary Derivation, Bradford D60/D65 Chromatic Adaptation & OKLab Perceptual Geometry

- **Status:** Accepted
- **Date:** 2026-12-04
- **Owners:** Prism Color Cinema Engineering

## Context
Feature film Digital Intermediate (DI) mastering operates in scene-referred linear **ACEScg (AP1)** anchored to the **ACES D60** white point `(0.32168, 0.33767)`, whereas theatrical/broadcast mastering deliverables target **Display P3**, **ITU-R BT.2020**, and **Rec.709 / sRGB** anchored to **CIE D65** `(0.3127, 0.3290)`. Converting directly between XYZ spaces without chromatic adaptation introduces a warm yellow-amber bias on neutral highlights and breaks visual gray-axis neutrality. Additionally, CIE 1976 L*a*b* suffers from blue-hue non-linearity ("purple shift" when desaturating blues), making it sub-optimal for 3D volumetric gamut visualization.

## Decision
1. **Closed-Form Primary Matrix Derivation:** Instead of hardcoding rounded 4-decimal primary matrices that fail white-point preservation, both the Python 3.12 backend (`app/color_engine.py`) and TypeScript 1:1 twin (`web/src/engine/colorScience.ts`) derive exact IEEE-754 `3x3` `RGB -> XYZ` and `XYZ -> RGB` matrices directly from SMPTE/ITU/AMPAS chromaticity coordinates `(xr, yr), (xg, yg), (xb, yb)` and exact white-point tristimulus `W = (xw/yw, 1, (1-xw-yw)/yw)`.
2. **Bradford Cone-Response Adaptation (`D60 <-> D65`):** Every cross-whitepoint transform uses the Bradford von Kries cone response matrix `M_BFD` with diagonal LMS scaling `CAT = M_BFD^-1 * diag(LMS_dst / LMS_src) * M_BFD`, guaranteeing round-trip error `< 1e-10` and preserving neutral gray `(1, 1, 1)` identically across ACEScg and D65 display spaces.
3. **Dual Perceptual Spaces (OKLab + CIEDE2000):**
   - **Bjorn Ottosson OKLab / OKLCh** drives the interactive Three.js 3D volumetric gamut hulls (`sRGB`, `Display P3`, `Rec.2020`, `ACEScg`) and Jacobian 3D gamut volume integration (`milli-OKLab^3`) because OKLab preserves perceptual hue linearity across saturated cinema blues and reds.
   - **ISO/CIE CIEDE2000 ($\Delta E_{00}$)** (Sharma, Wu, Dalal 2005 full formulation with $S_L, S_C, S_H, R_T$) drives the 24-patch MacBeth ColorChecker Classic verification table for industry-standard QC tolerances (`<= 1.0` cinema reference, `<= 2.0` broadcast tolerance).

## Consequences
- Zero drift between Python REST API calculations and browser-side interactive 3D rendering (`< 1e-6` parity across all 24 ColorChecker patches).
- Pure IEEE-754 math requires zero C-extension binary lock-in (`numpy` / `colour-science`), keeping the FastAPI container lightweight and deterministic across Linux CI and Windows local workstations.
