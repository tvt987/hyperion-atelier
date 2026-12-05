# QuakeSeismic v4.0 — 3D Stratified Coastal Basin Cutaway, EEW ShakeMap & Base-Isolation Twin

**Live Observatory Twin:** `https://tvt987.github.io/quake-seismic-twin/`  
**Design System:** Seismic Observatory Alabaster Daylight + `15:30` Coastal Pacific Clarity (`#F8FAF9` / `#FFFFFF` / `#DCE7E3` / `#0F766E` / `#4F46E5` / `#E11D48` / `#D97706`)  
**Bilingual Support:** Full English (`EN`) and Vietnamese (`VI`) UI toggle with zero UI emojis and zero-ellipsis sidebar discipline.

## Architecture Overview

`quake-seismic-twin` is a full-stack deterministic seismology and structural dynamics digital twin with exact 1:1 cross-language parity verified against shared `tests/golden_vectors.json` between its Python 3.12 FastAPI backend and browser-side TypeScript + Three.js WebGL2 engine:

| Layer | Technology | Responsibility |
| :--- | :--- | :--- |
| **Backend API** | Python 3.12, FastAPI, Pydantic v2 (`services/seismic-physics-python`) | Hanks-Kanamori $M_w$, Brune stress drop, NGA-West2 $V_{S30}$ GMPE, EEW kinematics, MDOF Lead-Rubber Base Isolation, Pareto LRB optimization, QuakeML 1.2 XML & GeoJSON ShakeMap export |
| **Frontend Observatory** | React 19, TypeScript, Vite 6, Three.js WebGL2 + PMREM IBL (`web/`) | Sculpted 3D stratified coastal basin cutaway, dipping fault & hypocenter slip vectors, 6 custom GLSL shaders (`SeismicWavefieldGLSL`, `TerrainSplatFogGLSL`, `WaterFresnelGLSL`, `BayWaterCutawayGLSL`, `InteriorParallaxGLSL`, `VolumetricFieldGLSL`), dual-tower live sway comparison, 3-component `Z/N/E` accelerogram, and LRB Pareto optimizer |
| **Contract & Infra** | Shared `tests/golden_vectors.json`, OpenAPI 3.1.0, Docker Compose, GitHub Actions CI | Cross-language bit-identical numerical parity (`190` FE+BE tests) and reproducible container deployment |

## Core Physics Models

1. **Tectonic Rupture & Moment Magnitude (Hanks & Kanamori, 1979)**
   - Seismic moment $M_0 = \mu \cdot L \cdot W \cdot D$ ($\text{N}\cdot\text{m}$), converted to $\text{dyn}\cdot\text{cm}$ ($10^7\times$), yielding:
     $$M_w = \frac{2}{3}\log_{10}(M_{0,\text{dyn}\cdot\text{cm}}) - 10.7$$
   - Radiated seismic energy $\log_{10}(E_s\text{ [J]}) = 1.5 M_w + 4.8$, Brune stress drop, and rupture duration $\tau_r = L / (0.8 V_s)$.

2. **P-Wave vs S-Wave Arrival & Earthquake Early Warning (EEW)**
   - Fast compressional P-wave ($V_p \approx 6.0\text{ km/s}$) triggers telemetry ahead of destructive shear S-wave ($V_s \approx 3.5\text{ km/s}$):
     $$\Delta t_{\text{sp}} = R_{\text{hyp}} \left(\frac{1}{V_s} - \frac{1}{V_p}\right), \quad \Delta t_{\text{net}} = \max(0, \Delta t_{\text{sp}} - t_{\text{detect}})$$
   - Evaluates epicentral blind-zone radius and automated shutdown actuation for 5 critical infrastructure systems (grid substations, semiconductor lithography, gas valves, high-speed rail, hospital elevators).

3. **Ground Motion Prediction Equation (GMPE) & $V_{S30}$ Basin Amplification**
   - Computes reference rock ($V_{S30} = 760\text{ m/s}$) and soft-soil amplified PGA ($g$), PGV ($\text{cm/s}$), and Worden et al. (2012) Modified Mercalli Intensity (`MMI I–X`) across `5–200 km` epicentral distance.

4. **MDOF Structural Dynamics: Fixed-Base vs Lead-Rubber Base Isolation**
   - Compares conventional fixed-base frames ($T_{\text{fixed}} = 0.085 N^{0.88}$, $\zeta = 5\%$) against Lead-Rubber Bearing (LRB) base-isolated twins ($T_{\text{iso}} = \sqrt{T_{\text{fixed}}^2 + T_b^2}$, $\zeta_b = 20\%$), delivering **~72% peak inter-story drift reduction** on canonical San Andreas M7.3 shaking while quantifying isolator stroke and `1.25x` seismic moat clearance.

## REST API Endpoints (`services/seismic-physics-python`)

- `GET /api/v1/health` — Service metadata, version `4.0.0`, and supported geophysical standards.
- `POST /api/v1/simulate-rupture` — Fault rupture source physics, $M_w$, GMPE site shaking, and 14-point `5–200 km` attenuation curve.
- `POST /api/v1/early-warning` — P/S/surface arrival kinematics, net EEW lead time, blind-zone flag, mitigation matrix, and 180-sample `Z/N/E` seismogram.
- `POST /api/v1/building-isolation` — Per-story MDOF Fixed-Base vs LRB Base-Isolated response, drift reduction, FEMA 356 states, and 40-point damped response spectrum.
- `POST /api/v1/optimize-isolation` — Pareto moat-vs-drift Lead-Rubber Bearing period/damping optimizer.
- `POST /api/v1/export-quakeml` — Standards-compliant QuakeML 1.2 XML + RFC 7946 GeoJSON ShakeMap FeatureCollection + canonical SHA-256 verification digest.

## Local Development & Verification

### Backend (FastAPI + Pytest)
```bash
cd services/seismic-physics-python
pip install -r requirements.txt
PYTHONPATH=. pytest -v
uvicorn app.main:app --host 0.0.0.0 --port 8059
```

### Frontend (React 19 + Three.js + Vitest)
```bash
cd web
npm ci
npm test
npm run build
npx vite preview --port 4159
```

### Architecture Decision Records
- [ADR-001: Seismic Wave Propagation & Vs30 GMPE](docs/ADR-001-Seismic-Wave-Propagation-And-GMPE.md)
- [ADR-002: Earthquake Early Warning & Base Isolation MDOF Twin](docs/ADR-002-Earthquake-Early-Warning-And-Base-Isolation.md)
- [OpenAPI 3.1.0 Specification](openapi/openapi.yaml)
