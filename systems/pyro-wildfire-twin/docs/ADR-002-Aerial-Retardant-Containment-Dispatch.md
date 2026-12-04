# ADR-002: Aerial Phos-Chek LC95A Containment Corridor & VLAT/LAT Tanker Dispatch Optimization

- **Status:** Accepted
- **Date:** 2026-12-04
- **Owners:** PyroTwin Aerial Operations Architecture (`tvt987/pyro-wildfire-twin`)

## Context
Aerial retardant drops are among the highest-cost, highest-leverage tactical resources in wildland fire containment. Dropping retardant too close to a fast-moving chaparral head fire results in overrun before aircraft arrive on station; applying insufficient USFS coverage levels against tall flame lengths (`> 3.5 m`) or ignoring downwind ember spotting leads to barrier breach and wasted sorties.

## Decision
1. **Physical Retardant Line Sizing:**
   - Compute firefront arrival ETA at the designated standoff distance (`t_arr = d_drop / R`), evaluate the advancing Anderson elliptical breadth at `t_arr`, and require a `1.25x` flank anchor safety margin (`required_line_m >= 240 m`).
   - Use exact USFS Phos-Chek LC95A liquid loading (`0.40746 L/m^2` per coverage level `1..8`, equivalent to `1 gal / 100 ft^2`) to compute drop line length per aircraft sortie: `L_drop = Capacity_L / (Swath_Width_m * Applied_L_per_m2)`.
2. **Heterogeneous Fleet Catalog & Three Dispatch Strategies:**
   - Model four operational aerial assets: `VLAT_DC10` (`35,580 L`, `30 m` swath, `590 km/h`), `LAT_BAE146` (`11,356 L`, `22 m` swath, `510 km/h`), `SEAT_AT802` (`3,028 L`, `15 m` swath, `310 km/h`), and forward-staged `HELI_CH47` (`10,000 L`, `18 m` swath, `9 min` turnaround from forward dip pads at `40%` base distance).
   - Provide three deterministic dispatch strategies:
     - `BALANCED`: Heavy VLAT anchor on extreme intensity/long flanks paired with LAT wing extensions and Helitanker spot-fire mopup.
     - `VLAT_HEAVY`: Fixed-wing maximum retardant wall density from main air tanker base (`VLAT_DC10` + `LAT_BAE146`).
     - `RAPID_ATTACK`: Forward-staged `HELI_CH47` + `SEAT_AT802` minimizing first-drop ETA when firefront arrival margins are tight.
3. **Barrier Holding Probability & RFC 7946 / CAP v1.2 Interoperability:**
   - Fuse arrival timing margin, line coverage ratio, Phos-Chek depth adequacy (`applied / required_coverage`), and ember spotting jump penalty into an explicit `barrier_holding_probability_pct` and three-tier status (`HOLDING_HIGH`, `MARGINAL_REINFORCE`, `BREACH_LIKELY`).
   - Emit standards-compliant RFC 7946 GeoJSON polygons/linestrings and Common Alerting Protocol (CAP v1.2) incident advisories for downstream GIS/CAD ingestion.

## Consequences
- **Positive:** Commanders immediately quantify hectares saved, arrival margin in minutes, retardant volume in liters, and sortie cost in USD alongside live 3D visual confirmation of the glowing cyan retardant corridor arresting spread across canyon topography.
- **Trade-off:** Aircraft turnaround and cruise times assume VFR visibility and unobstructed canyon ingress; smoke-column TFR ceilings and turbulent ridge downdraft restrictions are surfaced via tactical recommendations rather than 3D CFD flight-path planning.
