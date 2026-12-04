# Echo Sonar v3.0 (`echo-sonar-ocean`)

**3D Deep-Sea Bathymetric Multibeam Sonar, SOFAR Channel Acoustic Ray-Bending & Autonomous AUV Survey Twin**

[![Live Demo](https://img.shields.io/badge/Live_Demo-GitHub_Pages-06B6D4?style=flat-square)](https://tvt987.github.io/echo-sonar-ocean/)
[![Python 3.12](https://img.shields.io/badge/Backend-FastAPI_Python_3.12-14B8A6?style=flat-square)](./services/sonar-acoustics-python)
[![React 19 + Three.js](https://img.shields.io/badge/Frontend-React_19_+_Three.js-F59E0B?style=flat-square)](./web)
[![OpenAPI 3.1](https://img.shields.io/badge/Contract-OpenAPI_3.1.0-0EA5E9?style=flat-square)](./openapi/openapi.yaml)

---

## Overview

**Echo Sonar v3.0** is an interactive oceanographic acoustics & subsea robotics engineering digital twin combining a **Python 3.12 FastAPI + Pydantic v2** underwater physics service with a **1:1 TypeScript + React 19 + Three.js** client twin styled in **Bathymetric Abyss Dark** (`#040D14` abyssal midnight, `#0A1926` sonar panels, Hydrophone Cyan `#06B6D4`, Bathymetry Teal `#14B8A6`, Thermocline Amber `#F59E0B`, Ridge Coral `#F43F5E`) with full **EN / VI** bilingual localization.

### Core Physical & Engineering Models

1. **Mackenzie (1981) Sound Speed Profile `c(T, S, z)`:** Nine-term seawater velocity equation over smooth mixed-layer + permanent thermocline profiles across four canonical ocean provinces (`Pacific Temperate`, `North Atlantic Deep`, `Equatorial Trench`, `Polar Arctic Duct`), resolving the **SOFAR channel axis** (`~950–1,200 m`), sonic layer depth, and critical depth.
2. **Snell's Law RK4 SOFAR Acoustic Ray Tracer:** Singularity-free arc-length Eikonal ODE solver conserving Snell's parameter `p = cos(theta) / c(z)` to `< 1e-5`, distinguishing **SOFAR Waveguide Ducting**, **Surface Ducts**, **Convergence Zones**, **Bottom Bounces**, and **Acoustic Shadow Zones**.
3. **Active Sonar Equation & Thorp (1967) Absorption (`12–400 kHz`):** Full monostatic Urick link budget (`SL - 2*TL + TS - (NL - DI) >= DT`) with Wenz wind + thermal ambient noise crossover, bisection-solved maximum detection range, and frequency-vs-range trade-off curves.
4. **Multibeam AUV Bathymetry & GeoTIFF/XYZ Exporter:** Cross-track swath geometry (`W = 2h tan(Phi/2)`, nadir vs `sec^2`-stretched outer-beam resolution, two-way ping rate ceiling, cubic-drag battery endurance) over three deterministic abyssal terrains (`Mariana Hydrothermal Trench`, `Mid-Atlantic Rift Ridge`, `Submarine Canyon`), exporting valid GDAL **GeoTIFF metadata JSON** (`EPSG:4326`), **ASCII XYZ point clouds**, and **GeoJSON survey tracks**.

---

## Architecture

```text
echo-sonar-ocean/
├── services/sonar-acoustics-python/   # Python 3.12 FastAPI + Pydantic v2 + 67 pytest tests
│   ├── app/
│   │   ├── engine.py                  # Mackenzie SSP, Snell RK4, Thorp SNR, MBES & GeoTIFF
│   │   ├── models.py                  # Strict Pydantic v2 contracts
│   │   └── main.py                    # 5 REST endpoints (/api/v1/*)
│   ├── tests/test_acoustics_api.py    # Physics invariants + TestClient integration suite
│   ├── Dockerfile
│   └── requirements.txt
├── web/                               # Vite 6 + React 19 + TypeScript + Three.js + Vitest
│   ├── src/
│   │   ├── engine/sonarAcoustics.ts   # Exact 1:1 TypeScript acoustics twin
│   │   ├── components/                # Lazy-loaded 3D Bathymetry Canvas + SVG analytical tabs
│   │   └── i18n/translations.ts       # Full EN / VI bilingual dictionary
│   └── index.html                     # Strict OWASP CSP (0 unsafe-eval)
├── openapi/openapi.yaml               # OpenAPI 3.1.0 specification
├── docs/
│   ├── ADR-001-Mackenzie-SSP-And-SOFAR-RayTracing.md
│   └── ADR-002-Multibeam-Bathymetry-AUV-Swath.md
├── docker-compose.yml
└── .github/workflows/ci-and-deploy.yml
```

---

## REST API Endpoints

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/v1/health` | Service status, version `3.0.0`, and active physics models |
| `POST` | `/api/v1/sound-speed` | Mackenzie (1981) sound speed profile `c(z)`, SOFAR axis & critical depth |
| `POST` | `/api/v1/trace-rays` | Snell RK4 ray fan trajectories, ray classifications & shadow-zone detection |
| `POST` | `/api/v1/auv-swath` | Active sonar equation (`12–400 kHz` Thorp) + multibeam AUV swath geometry |
| `POST` | `/api/v1/export-bathymetry` | GeoTIFF metadata JSON (`EPSG:4326`), elevation grid, track & XYZ preview |

---

## Quick Start

### Backend (FastAPI + Pytest)
```bash
cd services/sonar-acoustics-python
pip install -r requirements.txt
PYTHONPATH=. pytest -v
uvicorn app.main:app --reload --port 8000
```

### Frontend (React 19 + Three.js + Vitest)
```bash
cd web
npm ci
npm test
npm run build
npm run dev
```

### Docker Compose
```bash
docker compose up --build
```
