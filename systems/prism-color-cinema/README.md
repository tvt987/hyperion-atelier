# Prism Color Cinema v3.0

**ACES 2.0 Cinema Color Pipeline, 3D CIE-xyY / OKLab Gamut Volume & `33x33x33` 3D LUT Mastering Studio**

- **Live Studio:** `https://tvt987.github.io/prism-color-cinema/`
- **Design System:** DaVinci Grading Charcoal (`#111214` D65 neutral reference dark, `#1A1C20` scope bays, ACES Gold `#F59E0B`, Rec.2020 Cyan `#06B6D4`, P3 Magenta `#EC4899`, Neutral Silver `#E5E7EB`) with full **EN / VI** bilingual UI.

---

## Architecture Overview

```text
prism-color-cinema/
├── services/color-science-python/   # Python 3.12 FastAPI + Pydantic v2 + Dockerfile
│   ├── app/color_engine.py          # Closed-form primaries, Bradford D60/D65, OKLab, CIEDE2000, ACES 2.0, .cube
│   ├── app/main.py                  # 5 REST endpoints (/api/v1/health, transform-color, gamut-coverage, grade-pipeline, export-lut)
│   └── tests/                       # 84 pytest tests (unit math + FastAPI TestClient)
├── web/                             # Vite 6 + React 19 + TypeScript + Three.js
│   ├── src/engine/colorScience.ts   # Exact 1:1 TypeScript color science twin (bit-for-bit SHA-256 .cube parity)
│   ├── src/components/              # 4 lazy-loaded studio modules + Three.js 3D Gamut/LUT viewport + SVG scopes
│   └── src/tests/                   # 50+ Vitest parity, CIEDE2000, CSP, SAST & zero-emoji tests
├── openapi/openapi.yaml             # OpenAPI 3.1.0 specification
├── docker-compose.yml               # Local multi-container stack (API + Web Studio)
├── docs/                            # ADR-001 (ACES 2.0 & OKLab) and ADR-002 (3D .cube LUT & HDR PQ)
└── .github/workflows/ci-and-deploy.yml
```

## Core Color Science Capabilities

1. **Exact `3x3` Primary Matrices & Bradford Chromatic Adaptation (`D60 <-> D65`)**
   - Closed-form derivation from CIE 1931 chromaticity coordinates for **ACEScg (AP1, D60)**, **Rec.2020 (D65)**, **Display P3 (D65)**, and **sRGB / Rec.709 (D65)**.
   - Full Bradford cone-response transform preserving neutral white `(1, 1, 1)` across D60/D65 with `< 1e-10` round-trip error.
2. **Perceptual Color Geometry (OKLab / OKLCh & ISO CIEDE2000)**
   - Bjorn Ottosson OKLab / OKLCh forward & inverse transforms verified against published reference vectors, powering interactive 3D volumetric gamut hulls and Jacobian 3D volume integration (`mL³`).
   - Full Sharma/Wu/Dalal (2005) **CIEDE2000 ($\Delta E_{00}$)** perceptual color difference across all **24 MacBeth ColorChecker Classic** reference patches.
3. **ACES 2.0 Filmic S-Curve & SMPTE ST 2084 PQ HDR Mastering**
   - Strictly monotonic Michaelis-Menten + shadow-toe curve anchored at `18%` scene-referred middle gray (`18 nits` SDR 100, `20 nits` HDR PQ 1000, `22 nits` HDR PQ 4000) with smooth path-to-white highlight desaturation.
4. **Interactive Three.js 3D Gamut & Deformable `9x9x9` RGB LUT Lattice**
   - Compares nested volumetric OKLab gamut shells (`sRGB`, `Display P3`, `Rec.2020`, `ACEScg`) alongside a live 729-node / 1,944-edge LUT lattice that deforms smoothly as you adjust Exposure, Kelvin/Tint, Contrast, Saturation, and Lift/Gamma/Gain.
5. **Iridas `33x33x33` `.cube` 3D LUT (35,937 Entries) & ASC-CDL v1.2 XML Exporter**
   - Spec-compliant Red-fastest `.cube` mastering export with SHA-256 content verification (100% bit-for-bit identical between Python FastAPI and TypeScript browser twin) plus XML-escaped `<ColorDecisionList>` sidecars.

## REST API Endpoints (`FastAPI`)

| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/v1/health` | Pipeline capabilities and health telemetry |
| `POST` | `/api/v1/transform-color` | Multi-space RGB/XYZ/xyY/OKLab/OKLCh/CIELAB transform with Bradford D60/D65 |
| `POST` | `/api/v1/gamut-coverage` | CIE 1931 xy area %, Pointer coverage, 3D OKLab volumes & pairwise overlap |
| `POST` | `/api/v1/grade-pipeline` | Lift/Gamma/Gain + ASC-CDL + ACES 2.0 tone map across 24 ColorChecker patches, scopes & 9x9x9 lattice |
| `POST` | `/api/v1/export-lut` | Generates `33x33x33` / `17x17x17` Iridas `.cube` 3D LUT + SHA-256 + ASC-CDL XML |

## Quick Start

```bash
# Backend (Python 3.12 FastAPI + pytest)
cd services/color-science-python
pip install -r requirements.txt
PYTHONPATH=. pytest -v
uvicorn app.main:app --reload --port 8000

# Frontend (React 19 + Three.js + Vitest)
cd web
npm ci
npm test
npm run build
npm run dev
```

## Architecture Decision Records
- [ADR-001: ACES 2.0 Primary Derivation, Bradford D60/D65 Adaptation & OKLab Geometry](docs/ADR-001-ACES20-Chromatic-Adaptation-And-OKLab.md)
- [ADR-002: ACES 2.0 Monotonic S-Curve Tone Mapping & Iridas 33x33x33 .cube Export](docs/ADR-002-3D-Cube-LUT-And-HDR-ToneMapping.md)
