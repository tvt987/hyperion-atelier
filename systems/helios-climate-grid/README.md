# Helios Climate Grid v3.0

**3D Planetary Atmospheric Circulation, Multi-Horizon Weather Ensemble Forecast, Offshore Wind Farm Jensen Wake Physics & Renewable Grid Balancing Twin.**

Live Studio (GitHub Pages): `https://tvt987.github.io/helios-climate-grid/`

---

## Architecture Overview

Helios Climate Grid couples a deterministic Python 3.12 FastAPI simulation engine with an identical 1:1 browser TypeScript + Three.js observatory digital twin.

### 1. Backend Service (`services/climate-grid-python`)
- **Stack:** Python 3.12, FastAPI, Pydantic v2, Uvicorn, Pytest (`pytest.ini` configured for direct `pytest -q`).
- **Physics Solvers (`app/physics.py`):**
  - **Coriolis & Rossby Circulation:** Altitude-stratified atmospheric density (`rho(z) = 1.225 * exp(-z / 8.4 km)`), signed Coriolis parameter `f = 2 * Omega * sin(phi)` with equatorial guard, geostrophic wind `v_g`, Rossby wave dispersion `c_p = U - beta / (k^2 + l^2)`, synoptic blocking classification, and Holland-calibrated cyclone peak tangential wind.
  - **10-Day Forecast Skill (`ACC` & Z500 RMSE):** Compares Physics NWP against AI Graph-Ensemble across Days 1-10, quantifying anomaly correlation decay (`ACC >= 0.60` horizon extension) and CRPS improvement.
  - **Offshore Wind Farm Jensen Park (1983) Wake & Yaw Steering:** Computes single-wake recovery `v = v0 * (1 - (1 - sqrt(1 - Ct)) / (1 + 2*k*x/D)^2)`, Jimenez lateral wake deflection, exact circle-circle partial rotor overlap, Katic (1986) RSS multi-wake superposition, and Betz-capped (`Cp <= 16/27`) cubic turbine power (`+11.45%` AEP yaw wake-steering gain on aligned 4x5 15 MW offshore baseline; additional staggered-layout lift).
  - **24-Hour Renewable Grid Dispatch:** Solves hourly Offshore Wind + Utility Solar PV + LFP BESS optimal charging/discharging with strict power conservation, round-trip efficiency, SoC envelope enforcement, curtailment accounting, avoided CO2 (`kt/day`), and grid frequency droop margin (`mHz`).
  - **CF-1.10 NetCDF-4 & RFC 7946 GeoJSON Exporter:** Emits CF-1.10 metadata headers with deterministic manifest digest and GeoJSON `FeatureCollection` covering turbines, planetary jetstream `LineString`, cyclone eye `Point`, and HVDC/BESS substation hub.
- **REST Endpoints:**
  - `GET /api/v1/health`
  - `POST /api/v1/simulate-atmosphere`
  - `POST /api/v1/wake-array`
  - `POST /api/v1/balance-grid`
  - `POST /api/v1/export-forecast`

### 2. Frontend Observatory (`web/`)
- **Stack:** Vite 6, React 19, TypeScript (strict), Three.js (`OrbitControls`), Vitest.
- **Design System:** Atmospheric Observatory Dark (`#07111A` deep atmosphere navy, `#0F1E2E` forecast cards, `#14B8A6` Jetstream Teal, `#F59E0B` Solar Gold, `#06B6D4` Offshore Cyan, `#F43F5E` Cyclone Coral), EN / VI bilingual interface, zero UI emojis or dingbats, strict OWASP CSP `<meta>`.
- **Interactive 3D Stage & Wave 9 60 FPS Standard:**
  - Switchable `PLANET`, `OFFSHORE ARRAY`, and `CYCLONE` views with smooth exponential camera interpolation (`1 - Math.exp(-k * dt)`).
  - Luminous planetary globe with animated Coriolis Rossby jetstream ribbons, flowing tracer particles, and spiraling Cyclone Coral eyewall; close-up 20-turbine 3D offshore wind farm with live spinning blades and deflecting translucent cyan Jensen wake cones.
  - `devicePixelRatio <= 2`, `visibilitychange` + `IntersectionObserver` rAF gating with clamped `dt <= 0.05s`, full deduplicated `scene.traverse()` `.dispose()`, 500ms DOM-ref Live FPS telemetry pill, `prefers-reduced-motion` support, and input-guarded keyboard shortcuts (`1-4`, `Space`, `R`, `L`, `?`, `Esc`).

---

## Local Quick Start

### Backend (FastAPI + Pytest)
```bash
cd services/climate-grid-python
pip install -r requirements.txt
pytest -q
uvicorn app.main:app --reload --port 8000
```

### Frontend (Vite + Vitest)
```bash
cd web
npm ci
npm test
npm run build
npx vite preview --port 4264
```

### Docker Compose
```bash
docker compose up --build
```

---

## Architecture Decision Records & API Specification
- [OpenAPI 3.1.0 Specification](openapi/openapi.yaml)
- [ADR-001: Jensen Park (1983) Offshore Wake Physics & Yaw Steering](docs/ADR-001-Jensen-Wake-Physics-And-Yaw-Steering.md)
- [ADR-002: Planetary Ensemble Weather Forecasting & 24h Renewable Dispatch](docs/ADR-002-Ensemble-Weather-And-Renewable-Dispatch.md)
