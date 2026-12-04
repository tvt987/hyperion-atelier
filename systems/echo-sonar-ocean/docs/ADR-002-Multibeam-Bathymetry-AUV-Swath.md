# ADR-002: Multibeam Bathymetry, Thorp Active Sonar Budget & AUV Swath Architecture

- **Status:** Accepted
- **Date:** 2026-12-04
- **Service:** `services/sonar-acoustics-python` & `web/src/engine/sonarAcoustics.ts`

## Context

Autonomous Underwater Vehicles (AUVs) mapping abyssal trenches and hydrothermal seamounts must simultaneously balance four tightly coupled physical constraints:

1. **Frequency vs. Absorption Attenuation:** High frequencies (`200–400 kHz`) deliver narrow angular beamwidths and centimeter-scale seafloor footprints, but suffer severe seawater absorption governed by **Thorp (1967)** (`~51 dB/km` at `200 kHz`, `~87 dB/km` at `400 kHz`), sharply curtailing slant range.
2. **Active Sonar Link Margin:** Reliable seafloor detection requires positive Signal Excess `SE = SL - 2*TL(r, f) + TS - (NL - DI) - DT >= 0`, where ambient noise `NL` transitions from Knudsen sea-state wind noise below `~50 kHz` to molecular thermal agitation noise above `~100 kHz`.
3. **Multibeam Swath Geometry:** Raising AUV altitude `h` expands swath width `W = 2 h tan(Phi / 2)` and area coverage rate, but widens the nadir footprint `2 h tan(psi / 2)`, stretches outer-beam footprints by `sec^2(Phi / 2)`, and lowers maximum non-ambiguous ping rate `f_ping = c / (2 R_slant * 1.15)`.
4. **Hydrodynamic Battery Endurance:** Propulsion drag scales cubically with surge velocity (`P_prop = k * v^3`), creating a sharp mission-endurance trade-off against survey speed.

## Decision

1. **Unified `/api/v1/auv-swath` Endpoint:** Compute the Thorp/Wenz active sonar budget (`12–400 kHz`), bisection-solved maximum detection range, cross-track 33-beam sounding fan over deterministic abyssal terrain (`MARIANA_HYDROTHERMAL`, `MID_ATLANTIC_RIDGE`, `SUBMARINE_CANYON`), and cubic-drag AUV endurance in one deterministic payload.
2. **GeoTIFF-Compatible & ASCII XYZ Exporter (`/api/v1/export-bathymetry`):** Output standard GDAL 6-element WGS84 (`EPSG:4326`) affine `geotransform` metadata (`Float32`, `EGM2008_MSL`), gridded elevation matrices, lawnmower corridor waypoints spaced by effective overlapped swath width, and `lon,lat,depth_m,backscatter_db` ASCII XYZ point clouds downloadable directly in the browser via Blob URLs.
3. **Client-Side Security & CSP Hardening:** Perform all file exports locally through `URL.createObjectURL(new Blob(...))` with strict OWASP Content-Security-Policy (`script-src 'self'`, zero `unsafe-eval`, zero `innerHTML`).

## Consequences

- Mission planners can interactively explore the full 4-dimensional trade space (frequency, altitude, swath sector angle, survey speed) with instant 3D Three.js visual feedback and deterministic backend verification.
- Exported JSON/XYZ payloads ingest directly into QGIS, GDAL, MB-System, or downstream hydrographic GIS pipelines without manual coordinate transformation.
