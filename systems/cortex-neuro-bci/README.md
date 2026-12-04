# Cortex Neuro BCI v3.0

**64-Channel EEG Brain-Computer Interface, Welch FFT Bandpower Decoder, 3D Cortical Scalp Topography & P300 Speller DSP**

[![CI & GitHub Pages Deploy](https://github.com/tvt987/cortex-neuro-bci/actions/workflows/ci-and-deploy.yml/badge.svg)](https://github.com/tvt987/cortex-neuro-bci/actions/workflows/ci-and-deploy.yml)
[![Live Demo](https://img.shields.io/badge/Live_Demo-GitHub_Pages-6D28D9)](https://tvt987.github.io/cortex-neuro-bci/)
[![OpenAPI 3.1.0](https://img.shields.io/badge/OpenAPI-3.1.0-0D9488)](openapi/openapi.yaml)
[![BIDS v1.9.0](https://img.shields.io/badge/Neuroimaging-BIDS_v1.9.0-E11D48)](docs/ADR-002-P300-Evoked-Potential-BCI-Pipeline.md)

**Live Studio:** [https://tvt987.github.io/cortex-neuro-bci/](https://tvt987.github.io/cortex-neuro-bci/)

---

## Clinical Architecture Overview

Cortex Neuro BCI v3.0 is a deterministic full-stack clinical neurophysiology and Brain-Computer Interface (BCI) monorepo combining a **Python 3.12 FastAPI + Pydantic v2** neural DSP backend with a **1:1 TypeScript DSP Twin**, **React 19 + Three.js** 3D cortical viewport, and full **EN / VI** bilingual clinical UI styled in a **Clinical Lab Daylight** aesthetic (`#F9FAFB` sterile canvas, Neural Violet `#6D28D9`, Clinical Teal `#0D9488`, Evoked Coral `#E11D48`, Precision Slate `#111827`).

### Core Scientific Capabilities

1. **64-Channel International 10-10 Scalp Montage & Zero-Phase DSP (`0.5-45 Hz` + `50/60 Hz` Notch)**
   - Deterministic Mulberry32 + Box-Muller physiological synthesis across 64 standardized spherical scalp electrodes (`Fp1..Iz`, `256 Hz`).
   - Zero-phase forward-backward RBJ biquad filter cascade (`filtfilt` with mirror padding and DC steady-state `zi`) delivering `> 55 dB` mains-hum rejection with zero ERP latency distortion.
2. **Welch FFT Power Spectral Density (`Delta`, `Theta`, `Alpha/Mu`, `Beta`, `Gamma`)**
   - Iterative radix-2 Cooley-Tukey FFT (`256-pt` Hann window, `50%` overlap, `1.0 Hz` resolution) decomposing clinical rhythms and displaying raw vs filtered spectral notch attenuation.
3. **Ramoser (2000) Common Spatial Patterns (CSP) Motor Imagery Decoder**
   - Real `8x8` Jacobi symmetric eigensolver over bilateral motor-strip electrodes (`FC3, FC4, C5, C3, C4, C6, CP3, CP4`), extracting zero-centered log-variance spatial features, contralateral C3/C4 Mu & Beta ERD/ERS percentages, Laterality Index, and **Wolpaw Information Transfer Rate (`ITR`, bits/min)**.
4. **Farwell-Donchin 6x6 P300 Oddball Speller (`-200 ms .. +800 ms`)**
   - Coherent epoch averaging (`1/sqrt(K)` noise suppression across `1..15` flash repetitions), `+300 ms` centroparietal `Pz` evoked dipole detection, SNR (`dB`), 36-class row/column matched-filter decoding, and Wolpaw ITR.
5. **Interactive 3D Cortical Scalp Topography (Three.js + SVG Fallback)**
   - Translucent clinical scalp dome, dual cerebral hemisphere gyral meshes, 64 live color-mapped electrodes, firing inter-hemispheric Bezier neural arcs with traveling action-potential pulses, `OrbitControls`, and `CORTEX / MOTOR STRIP / TOP-DOWN` camera presets.
6. **BIDS v1.9.0 & EDF+ Clinical Metadata Exporter**
   - Generates interoperable `_eeg.json` sidecar, 64-row `_channels.tsv`, `_events.tsv`, EDF+ technical header summary, and deterministic FIPS 180-4 SHA-256 integrity digest.

---

## REST API Surface (`services/neuro-dsp-python`)

Documented in [`openapi/openapi.yaml`](openapi/openapi.yaml) (OpenAPI `3.1.0`):

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/v1/health` | Service health, 64-channel 10-10 montage status, supported paradigms |
| `POST` | `/api/v1/analyze-eeg` | 64-ch zero-phase filtering, Welch FFT PSD, 5-band power, 8-lead strip & neural arcs |
| `POST` | `/api/v1/decode-motor-imagery` | 8-ch Ramoser CSP decoder, C3/C4 ERD%, Laterality Index, accuracy & Wolpaw ITR |
| `POST` | `/api/v1/p300-speller` | 6x6 Farwell-Donchin P300 oddball ERP (`-200..+800ms`), `+300ms` peak, SNR & ITR |
| `POST` | `/api/v1/export-bids` | BIDS v1.9.0 JSON sidecar, 64-ch TSV, events TSV, EDF+ header & SHA-256 digest |

---

## Monorepo Layout

```text
cortex-neuro-bci/
├── .github/workflows/ci-and-deploy.yml        # Pytest + Vitest + Vite build + GitHub Pages deploy
├── docker-compose.yml                         # FastAPI DSP backend + Vite clinical studio
├── docs/
│   ├── ADR-001-EEG-Spectral-Bandpower-And-CSP-Decoding.md
│   └── ADR-002-P300-Evoked-Potential-BCI-Pipeline.md
├── openapi/
│   └── openapi.yaml                           # OpenAPI 3.1.0 specification
├── services/neuro-dsp-python/
│   ├── Dockerfile                             # Non-root Python 3.12 container with healthcheck
│   ├── requirements.txt
│   ├── app/
│   │   ├── dsp_engine.py                      # Deterministic 64-ch EEG DSP, CSP & P300 engine
│   │   ├── main.py                            # FastAPI application + security headers
│   │   └── models.py                          # Pydantic v2 schemas & validators
│   └── tests/
│       └── test_neuro_dsp.py                  # 64 pytest tests (DSP physics + FastAPI TestClient)
└── web/
    ├── index.html                             # Strict OWASP CSP meta (0 unsafe-eval)
    ├── vite.config.ts                         # Code-splitting + manualChunks (< 50 kB entry JS)
    └── src/
        ├── App.tsx                            # 4-Tab Clinical Lab Daylight studio (React.lazy)
        ├── engine/neuroDsp.ts                 # Exact 1:1 TypeScript DSP twin
        ├── components/
        │   ├── CorticalViewport3D.tsx         # Three.js 3D cortical topography + SVG fallback
        │   ├── EegCharts.tsx                  # 8-Lead Strip, Welch PSD, P300 ERP & Impedance SVG
        │   ├── SpectralChannelsTab.tsx
        │   ├── MotorP300Tab.tsx
        │   └── CalibrationExportTab.tsx
        ├── i18n/translations.ts               # Complete EN / VI clinical dictionary
        └── tests/neuroDsp.test.ts             # Vitest parity, physics, SAST & CSP test suite
```

---

## Local Development & Verification

### Backend (Python 3.12 FastAPI)
```bash
cd services/neuro-dsp-python
pip install -r requirements.txt
PYTHONPATH=. pytest -v
uvicorn app.main:app --reload --port 8000
```

### Frontend (Vite 6 + React 19 + Three.js)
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
