# ADR-002: Planetary Ensemble Weather Forecasting & 24h Renewable Grid Dispatch

## Status
Accepted (v3.0.0)

## Context
Integrating multi-GW offshore wind and utility-scale solar PV into national transmission grids depends on bridging planetary atmospheric dynamics (Coriolis geostrophic jetstreams, Rossby wave blocking, and extratropical/tropical cyclone evolution) with medium-range ensemble weather skill and hourly Lithium Iron Phosphate (LFP) Battery Energy Storage System (BESS) dispatch.

## Decision
1. **Planetary Circulation & Rossby Dispersion Solver:**
   - Compute altitude-stratified density `rho(z) = 1.225 * exp(-z / 8.4 km)`, signed Coriolis parameter `f = 2 * Omega * sin(phi)` with equatorial guard (`|phi| >= 5 deg`), and geostrophic wind `v_g = (dP/dn) / (rho * |f|)`.
   - Compute Rossby parameter `beta = 2 * Omega * cos(phi) / R_E`, Rossby phase speed `c_p = U - beta / (k^2 + l^2)`, and synoptic regime classification (`BLOCKING_OMEGA`, `RETROGRADING_TROUGH`, `ZONAL_JET_SURGE`, `PROGRESSIVE_ROSSBY`).
   - Model cyclone eye intensity via Holland-calibrated pressure-deficit scaling `v_cyc = 3.92 * dP^0.644`.
2. **10-Day Physics NWP vs AI Graph-Ensemble Skill (`ACC` & Z500 RMSE):**
   - Model Z500 geopotential RMSE growth toward climatological saturation (`115 m`) modulated by synoptic Rossby complexity and ensemble member count, converting to Anomaly Correlation Coefficient `ACC = 1 - 0.5 * (RMSE / 95)^2`.
   - Quantify skillful forecast horizon crossing `ACC = 0.60`, capturing the `+1.4` to `+2.0` day forecast horizon extension delivered by AI Graph-Ensemble architectures over traditional NWP.
3. **24-Hour Multi-GW Renewable + LFP BESS Dispatch Solver:**
   - Enforce strict hourly energy conservation (`Wind + Solar + BESS_Discharge + Firming == Demand + BESS_Charge + Curtailment`) with symmetric one-way efficiency `eta = sqrt(eta_rt)`, hard SoC bounds `[min_soc, max_soc]`, and converter power ceilings.
   - Export integrated telemetry as CF-1.10 NetCDF-4 metadata descriptors and RFC 7946 GeoJSON `FeatureCollection` bundles.

## Consequences
- Grid operators can trace how upstream synoptic jetstream shifts and offshore yaw wake-steering directly propagate into 24-hour curtailment reduction, avoided CO2 emissions (`kt/day`), and grid frequency stability margins (`mHz`).
- All outputs are deterministic, schema-validated via Pydantic v2 and OpenAPI 3.1.0, and mirrored identically in the interactive WebGL/SVG frontend.
