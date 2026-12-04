# Atlas Rail ETCS v3.0

**High-Speed Rail ETCS Level-3 Moving-Block 3D Corridor, Regenerative Braking Energy Recovery & Timetable Dispatch Digital Twin**

Live Demo: [https://tvt987.github.io/atlas-rail-etcs/](https://tvt987.github.io/atlas-rail-etcs/)

## Overview

Atlas Rail ETCS v3.0 is a full-stack European railway signaling and traction digital twin modeled in a **Swiss Railway Daylight** (`SBB CFF FFS` International Typographic Style) interface with full **English / Vietnamese (`EN / VI`)** bilingual localization. It pairs a `.NET 10` Minimal API physics backend with a 1:1 deterministic TypeScript + React 19 + Three.js browser twin.

## Engineering Capabilities

1. **ETCS Level-3 Moving-Block vs Level-2 Fixed-Block Signaling (`UNISIG SUBSET-026 B3 R2`):**
   - Exact kinematic supervision profiles: **Permitted (`P`)**, **Warning (`W`)**, **Service Brake Intervention (`SBI`, `0.9 m/s^2`)**, and **Emergency Brake Intervention (`EBI`, `1.2 m/s^2` + `150 m` SVL danger point overlap)**.
   - Dynamic wheel-rail adhesion degradation (`dry`, `wet`, `frost`) and Alpine track gradient compensation (`+/- 25 permille`).
   - UIC 406 corridor capacity modeling demonstrating **`+42.0%` headway throughput boost** (`20.81 -> 29.55 trains/hour/track` at `300 km/h`) under Level-3 Moving-Block versus legacy `2,200 m` fixed-block sections.
2. **Davis Aerodynamic & Gradient Traction Resistance:**
   - Computes `F_r(v, theta) = A + B*v + C*v^2 + m*g*sin(theta)` across four European high-speed EMUs (`Frecciarossa ETR 1000`, `SBB RABe 501 Giruno`, `Alstom TGV-M Avelia Horizon`, `Siemens ICE 4 BR 412`).
3. **25 kV AC Regenerative Braking Grid Recovery (`EN 50163`):**
   - Exact closed-form analytical integral of Davis aerodynamic drag over uniform braking deceleration, rotational kinetic energy recovery, downhill potential energy gain, 25 kV catenary voltage excursion monitoring (`<= 27.5 kV`), daily `MWh` / annual `GWh` recovery, and annual CO2 displacement.
4. **Cascading Delay Timetable Recovery & RailML 3.2 Export:**
   - 8-train (`IC-501..IC-508`) x 5-station Gotthard-Alpine corridor (`ZUE -> ZUG -> GOT -> BEL -> LUG`, `180 km`) Marey time-distance stringline diagram comparing Level-2 knock-on cascades against Level-3 Moving-Block recovery and Swiss 3-minute punctuality SLA compliance.
   - Deterministic **RailML 3.2 + ETCS Packet 15 Movement Authority JSON** exporter with FIPS 180-4 SHA-256 digest.
5. **Interactive 3D Swiss Viaduct Corridor (Three.js):**
   - Twin-track concrete box-girder viaduct, 25 kV catenary portals, four aerodynamic EMU bullet trains gliding at `300 km/h`, glowing emerald/amber Moving-Block safety ribbons, animated 25 kV catenary regenerative energy pulses, `OrbitControls`, and `CORRIDOR / CAB VIEW / TOP-DOWN` camera presets.

## Architecture & Repository Layout

```text
atlas-rail-etcs/
├── .github/workflows/ci-and-deploy.yml
├── docker-compose.yml
├── openapi/openapi.yaml
├── docs/
│   ├── ADR-001-ETCS-Level3-MovingBlock-BrakingCurves.md
│   └── ADR-002-Regenerative-Traction-And-Timetable-Recovery.md
├── services/rail-etcs-dotnet/
│   ├── AtlasRail.sln
│   ├── Dockerfile
│   ├── src/AtlasRail.Api/
│   └── tests/AtlasRail.Tests/
└── web/
    ├── index.html
    ├── vite.config.ts
    └── src/
```

## REST API Endpoints (`.NET 10` Minimal API)

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/v1/health` | Service health, `.NET 10` runtime, and ERTMS baseline info |
| `POST` | `/api/v1/braking-curve` | Davis drag breakdown and 41-point `EBI/SBI/W/P` curves |
| `POST` | `/api/v1/corridor-capacity` | L2 vs L3 headway boost (`+42%`), speed sweep, and 25 kV regen `MWh` |
| `POST` | `/api/v1/recover-timetable` | 8-train Marey stringline trajectories and Swiss 3-min SLA metrics |
| `POST` | `/api/v1/export-railml` | Deterministic RailML 3.2 + ETCS Packet 15 JSON snapshot |

## Local Development & Verification

```bash
# Backend (.NET 10 Release build + xUnit)
dotnet build services/rail-etcs-dotnet/AtlasRail.sln --configuration Release
dotnet test services/rail-etcs-dotnet/AtlasRail.sln --configuration Release --no-build

# Frontend (React 19 + Three.js + Vitest)
cd web
npm ci
npm test
npm run build

# Full Stack via Docker Compose
docker compose up --build
```
