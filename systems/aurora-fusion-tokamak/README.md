# Aurora Fusion v3.0 — 3D Tokamak Magnetic Confinement Plasma & MHD Disruption Twin

> Interactive **ITER / SPARC / JET / EU-DEMO** Deuterium-Tritium (D-T) magnetic confinement fusion digital twin featuring a real-time **Three.js 3D superconducting D-coil tokamak torus**, **Bosch-Hale (1992)** fusion reactivity, **Lawson Triple-Product (`Q > 10`)** ignition analytics, **IPB98(y,2)** confinement scaling, **AI saddle-coil + MGI/SPI MHD disruption defense**, and **ITER IMAS IDS 3.41.0** discharge export.

**Live Interactive Twin:** `https://tvt987.github.io/aurora-fusion-tokamak/`

---

## Core Physics & Engineering Capabilities

1. **Real ITER / SPARC D-T Fusion Physics Kernel (1:1 Python FastAPI + TypeScript Parity):**
   - **Bosch-Hale (1992) D-T Reactivity:** Exact 7-coefficient Gamow-Padé parameterization of $\langle \sigma v \rangle(T)$ across $0.2\text{–}100\text{ keV}$, capturing the optimal $\langle \sigma v \rangle / T^2$ ignition valley around $14\text{–}16\text{ keV}$.
   - **Lawson Triple Product with Bremsstrahlung:** Computes required $(n T \tau_E)_Q$ contours for $Q = 1$ (scientific breakeven), $Q = 10$ (ITER burning plasma), and $Q \to \infty$ (self-sustained ignition) including $Z_{\text{eff}}$ radiative losses.
   - **IPB98(y,2) H-Mode Confinement Scaling:** Full 8-parameter ITER Physics Basis scaling for $\tau_E$, radial 20-shell profile integration ($P_{\text{fus}}, P_\alpha, P_{\text{brem}}, W_{\text{th}}$), and energy gain $Q = P_{\text{fus}} / P_{\text{aux}}$.
   - **MHD Operational Limits & Divertor Load:** Shaped edge safety factor $q_{95}$, Greenwald density limit $n_G = I_p / (\pi a^2)$, Troyon normalized beta $\beta_N$, Miller D-shaped poloidal flux contours with lower single-null X-point, and Eich (2013) SOL tungsten divertor heat flux $q_{\text{div}}$ ($\text{MW/m}^2$).
   - **Active MHD Disruption Defense:** Evaluates `NONE`, `MAGNETIC_FEEDBACK` (3D saddle-coil RWM/kink damping), `MGI_SHATTERED_PELLET` (cryogenic Neon/D2 radiative quench shielding), and `HYBRID_AI_MGI` across a 0–50 ms thermal quench timeline with runaway electron and halo force attenuation.
   - **ITER IMAS IDS 3.41.0 Export:** Generates deterministic structured IMAS discharge JSON sealed with a canonical SHA-256 checksum (bit-identical between Python `hashlib` and browser TypeScript).

2. **Interactive Three.js 3D Tokamak Viewport (`Plasma Physics Obsidian` Theme):**
   - 18 superconducting Princeton D-shaped toroidal field (TF) coils, central solenoid column, 6 poloidal field (PF) rings, outboard 3D RWM saddle control coils, and tungsten divertor cassette ring.
   - Luminous twisting violet-magenta D-T burning plasma torus with live `q95`-driven helical magnetic field lines and 260 streaming fusion particles.
   - Real-time `m=2/n=1` + `m=3/n=1` runaway kink instability wobble under `ITER_MHD_FAULT` that visibly stabilizes into smooth magnetic confinement the instant `Engage AI + MGI` is triggered.
   - `TORUS` / `CUTAWAY` / `POLOIDAL` camera presets (hiding front TF coils in cutaway/poloidal views), `OrbitControls`, and zero-SAST SVG fallback.
   - Full **EN / VI** bilingual switch, Strict OWASP CSP (`script-src 'self'`, 0 `unsafe-eval`), 0 UI emojis, and code-split bundles (`< 50 kB` initial entry JS).

---

## Repository Layout

```text
aurora-fusion-tokamak/
├── services/tokamak-physics-python/
│   ├── app/
│   │   ├── main.py              # FastAPI 5-endpoint REST service
│   │   ├── models.py            # Pydantic v2 schemas & parameter bounds
│   │   └── physics.py           # Bosch-Hale, Lawson, IPB98, MHD & IMAS kernel
│   ├── tests/
│   │   └── test_tokamak_physics.py  # 72 pytest unit + TestClient integration tests
│   ├── Dockerfile
│   └── requirements.txt
├── web/
│   ├── src/
│   │   ├── engine/
│   │   │   ├── tokamakPhysics.ts       # Exact 1:1 TypeScript physics twin
│   │   │   └── tokamakPhysics.test.ts  # 50+ Vitest parity & security tests
│   │   ├── components/
│   │   │   ├── TokamakScene3D.tsx      # Lazy-loaded Three.js 3D torus
│   │   │   ├── LawsonChartSvg.tsx      # Log-log Lawson ignition curve SVG
│   │   │   ├── PoloidalFluxSvg.tsx     # Miller flux surfaces & divertor load SVG
│   │   │   ├── QuenchTimelineSvg.tsx   # 0-50 ms thermal quench attenuation SVG
│   │   │   ├── LawsonAnalyticsTab.tsx
│   │   │   ├── MhdControlTab.tsx
│   │   │   └── ImasExportTab.tsx
│   │   ├── i18n/translations.ts        # Full EN / VI bilingual dictionary
│   │   ├── App.tsx
│   │   └── styles.css                  # Plasma Physics Obsidian design system
│   ├── index.html                      # Strict OWASP CSP meta tag
│   └── vite.config.ts                  # React.lazy + manualChunks code-splitting
├── openapi/openapi.yaml                # OpenAPI 3.1.0 specification
├── docs/
│   ├── ADR-001-Lawson-Triple-Product-And-IPB98-Scaling.md
│   └── ADR-002-Greenwald-MHD-Disruption-Mitigation.md
├── docker-compose.yml
└── .github/workflows/ci-and-deploy.yml
```

---

## Quick Start

### Python 3.12 FastAPI Backend
```bash
cd services/tokamak-physics-python
pip install -r requirements.txt
PYTHONPATH=. pytest -v
uvicorn app.main:app --reload --port 8057
```

### React 19 + Three.js Frontend
```bash
cd web
npm ci
npm test
npm run build
npx vite preview --port 4157
```

### Docker Compose Full Stack
```bash
docker compose up --build
```
