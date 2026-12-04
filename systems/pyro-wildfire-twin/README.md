# PyroTwin v3.0 — Rothermel Wildfire Spread Physics, 3D Wind-Slope Terrain Twin & Aerial Dispatch

[![CI & Deploy GitHub Pages](https://github.com/tvt987/pyro-wildfire-twin/actions/workflows/ci-and-deploy.yml/badge.svg)](https://github.com/tvt987/pyro-wildfire-twin/actions/workflows/ci-and-deploy.yml)
[![Live Demo](https://img.shields.io/badge/Live_3D_Twin-GitHub_Pages-F97316?style=flat-square)](https://tvt987.github.io/pyro-wildfire-twin/)

**PyroTwin v3.0** is an interactive full-stack wildfire physics digital twin combining **Rothermel (1972) INT-115** surface fire spread equations, **Byram (1959)** fireline intensity & flame length modeling, convective ember spotting transport, **VLAT DC-10 / LAT BAe-146 / SEAT AT-802F / CH-47D Helitanker** USFS Phos-Chek LC95A aerial containment optimization, and an interactive **Three.js 3D Topographic Canyon Twin** — engineered with bit-for-bit Python FastAPI and TypeScript SHA-256 parity.

## Live Deployment
- **Interactive 3D Wildfire Twin (GitHub Pages):** https://tvt987.github.io/pyro-wildfire-twin/
- **Bilingual Tactical UI:** Full **English (EN)** / **Vietnamese (VI)** toggle in **Topographic Terrain Dark** (`#0E1114` / `#161B22` / Ember Orange `#F97316` / Thermal Amber `#FBBF24` / Retardant Cyan `#38BDF8` / Forest Sage `#22C55E`).

## Architecture Overview
```text
pyro-wildfire-twin/
├── services/wildfire-physics-python/  # Python 3.12 FastAPI + Pydantic v2 Rothermel Physics API (73 pytest)
│   ├── app/
│   │   ├── models.py                  # Strict Pydantic v2 schemas & NWCG / CAP types
│   │   ├── physics.py                 # Rothermel (1972), Albini (1976), Byram (1959), Phos-Chek optimizer, GeoJSON/CAP
│   │   └── main.py                    # 5 REST endpoints + OpenAPI 3.1.0
│   ├── tests/                         # Physics invariants + FastAPI TestClient suites
│   └── Dockerfile                     # Hardened Python 3.12-slim non-root container
├── web/                               # Vite 6 + React 19 + TypeScript + Three.js (50+ Vitest)
│   ├── src/
│   │   ├── physics/rothermel.ts       # Exact 1:1 TypeScript physics twin + SHA-256 verification
│   │   ├── components/
│   │   │   ├── TerrainScene3D.tsx     # Three.js canyon heightfield, ember firefront, wind streamlines, cyan retardant wall
│   │   │   ├── PhysicsTab.tsx         # Rothermel intermediates + ROS vs Wind/Slope & Hectares vs Time SVG charts
│   │   │   ├── TankerTab.tsx          # VLAT/LAT/SEAT/Helitanker Phos-Chek dispatch optimizer
│   │   │   └── ExportTab.tsx          # NWCG hauling envelope, CAP v1.2 banner, GeoJSON contour map & export
│   │   └── i18n/translations.ts       # Complete EN / VI tactical copy (zero UI emojis)
├── openapi/openapi.yaml               # OpenAPI 3.1.0 contract across all 5 endpoints
├── docs/
│   ├── ADR-001-Rothermel-Surface-Spread-Physics.md
│   └── ADR-002-Aerial-Retardant-Containment-Dispatch.md
├── docker-compose.yml                 # Local full-stack container orchestration
└── .github/workflows/ci-and-deploy.yml
```

## Physics Model Highlights
- **Anderson (1982) Fuel Models:** `FM1_SHORT_GRASS`, `FM4_CHAPARRAL`, `FM8_TIMBER_LITTER`, `FM12_SLASH`.
- **Rothermel (1972) Core:** Computes packing ratio `beta / beta_op`, Albini reaction velocity `Gamma'`, cubic moisture damping `eta_M` (exact zero at moisture of extinction `M_x`), mineral damping `eta_s`, reaction intensity `I_R` (`kW/m^2`), propagating flux ratio `xi`, midflame wind coefficient `phi_w` (bounded by `0.9 * I_R`), and quadratic terrain slope factor `phi_s = 5.275 * beta^-0.3 * tan^2(theta)`.
- **Byram (1959) & Spotting:** Computes fireline intensity `I_B = H_A * R / 60` (`kW/m`), flame length `L_f = 0.0775 * I_B^0.46` (`m`), Anderson elliptical length-to-breadth growth `L/B`, Ramanujan perimeter, and convective spotting ember transport distance (`m`).
- **Aerial Phos-Chek Containment:** Models USFS Phos-Chek LC95A liquid loading (`0.40746 L/m^2` per coverage level `1-8`), fleet arrival margins vs firefront ETA, spotting breach risk, and hectares saved.

## REST API Endpoints (`openapi/openapi.yaml`)
| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/v1/health` | Service health & physics kernel status |
| `GET` | `/api/v1/fuel-models` | List calibrated Anderson (1982) surface fuel models |
| `POST` | `/api/v1/simulate-spread` | Run Rothermel surface spread & uncontained vs contained timeline |
| `POST` | `/api/v1/dispatch-tankers` | Optimize VLAT/LAT/SEAT/Helitanker Phos-Chek corridor plan |
| `POST` | `/api/v1/export-geojson` | Export RFC 7946 GeoJSON FeatureCollection + CAP v1.2 alert |

## Local Development & Verification
### Python FastAPI Backend
```bash
cd services/wildfire-physics-python
pip install -r requirements.txt
PYTHONPATH=. pytest -v
uvicorn app.main:app --reload --port 8000
```

### React 19 + Three.js Frontend
```bash
cd web
npm ci
npm test
npm run build
npm run dev
```

### Full-Stack Docker Compose
```bash
docker compose up --build
```

## Security & Performance Standards
- **Strict OWASP CSP `<meta>`:** `default-src 'self'; script-src 'self'` (zero `unsafe-eval`, zero `unsafe-inline` script execution).
- **Zero SAST Findings:** Safe DOM lifecycle via `replaceChildren()` + clean SVG topographic fallback when WebGL is unavailable.
- **Code Splitting:** `React.lazy` + `Suspense` across 3D Terrain viewport and Tabs 02-04, with Rollup `manualChunks` isolating `vendor-three` and `vendor-react` to keep initial entry JS well under `50 kB`.
