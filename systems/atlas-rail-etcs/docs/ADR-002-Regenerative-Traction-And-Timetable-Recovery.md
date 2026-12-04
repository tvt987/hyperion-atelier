# ADR-002: 25 kV Catenary Regenerative Braking Recovery & Cascading Timetable Dispatch

## Status
Accepted (v3.0 Production Specification)

## Context
Modern high-speed Electric Multiple Units (EMUs) store roughly `400-600 kWh` of translational and rotational kinetic energy at `300 km/h`. Under rheostatic or pneumatic friction braking, this energy is wasted as heat in tunnels and brake discs. Simultaneously, dense high-speed timetables are vulnerable to secondary knock-on delay cascades when a single service incurs a primary disruption on fixed-block infrastructure.

## Decision
1. **Exact Closed-Form Regenerative Kinetic Integral:**
   Rather than approximating drag losses with midpoint velocity, integrate the Davis resistance polynomial analytically over uniform service deceleration from `v_0` to `0`:
   `E_drag = (1 / a_sb_eff) * [ (A * v_0^2)/2 + (B * v_0^3)/3 + (C * v_0^4)/4 ]`
   Combine with rotational kinetic energy (`0.5 * rho * m * v_0^2`) and gravitational potential (`-m * g * d_brake * sin(theta)`), then apply EMU inverter efficiency (`eta_regen`, `78%-84%`) and 25 kV AC catenary grid receptivity (`0.25-1.00`).
2. **EN 50163 25 kV Catenary Voltage Compliance:**
   Track instantaneous peak regenerative feed-back power (`MW`) and modeled overhead line voltage rise bounded by the EN 50163 continuous `27.5 kV` ceiling. Higher grid receptivity (reversible traction substations + adjacent accelerating trains) both maximizes daily `MWh` recovered and dampens catenary voltage excursions.
3. **Marey Stringline Cascading Delay & Swiss 3-Minute Punctuality SLA:**
   Simulate an 8-train (`IC-501..IC-508`) timetable across the 180 km 5-station Alpine Gotthard corridor (`ZUE -> ZUG -> GOT -> BEL -> LUG`). Compare Level-2 Fixed-Block knock-on propagation (wider minimum headway + yellow-aspect braking penalties) against Level-3 Moving-Block dynamic green-wave recovery, evaluating SBB punctuality compliance (`final delay <= 3.0 min`).
4. **RailML 3.2 + ETCS Packet 15 Export Contract:**
   Serialize active Movement Authorities (`NID_ENGINE`, `Q_SCALE`, `d_EOA`, `d_SVL`, `v_Permitted`, `v_EBI`, `regenCatenaryKw`) alongside the recovered timetable and a deterministic SHA-256 integrity digest.

## Consequences
- Operators can quantify both operational capacity (`+42% trains/hr`) and decarbonization ROI (`MWh/day`, `GWh/yr`, `tCO2/yr`) in a single unified simulation.
- Timetable recovery trajectories render directly onto an analytical SVG Marey Time-Distance diagram with zero external charting dependencies.
