# Ledger SEPA ISO v3.0 — SEPA Instant (<10s) Clearing, 3D AML Graph & Liquidity Netting Engine

[![CI & Deploy Ledger SEPA ISO](https://github.com/tvt987/ledger-sepa-iso/actions/workflows/ci-and-deploy.yml/badge.svg)](https://github.com/tvt987/ledger-sepa-iso/actions/workflows/ci-and-deploy.yml)
[![Live Demo](https://img.shields.io/badge/Live_Demo-GitHub_Pages-1E3A8A)](https://tvt987.github.io/ledger-sepa-iso/)

**Ledger SEPA ISO v3.0** is an interactive European interbank clearing, compliance, and TARGET2/TIPS liquidity netting workbench engineered with a **.NET 10 Minimal API** clearing engine and a **React 19 + TypeScript + Three.js** 1:1 digital twin styled in the **Frankfurt Euro Ivory Daylight** design system (`#FAF9F6` parchment ivory, `#1E3A8A` ECB Royal Blue, `#047857` Clearing Emerald, `#B45309` Euro Gold, `#BE123C` AML Crimson) with complete **English / Vietnamese (EN / VI)** bilingual support.

---

## Key Engineering Capabilities

1. **ISO 13616 IBAN Mod-97 & ISO 9362 BIC Verification**
   - Streaming piecewise Mod-97-10 checksum generator & validator covering 12 Eurozone SEPA registries (`DE`, `FR`, `NL`, `ES`, `IT`, `BE`, `AT`, `IE`, `LU`, `FI`, `PT`, `GR`).
   - Strict ISO 9362 8/11-character BIC verification and Tier-1 European participant directory resolution (Frankfurt, Paris, Amsterdam, Madrid, Milan).

2. **EPC SCT Inst (`< 10s`) Real-Time Clearing Pipeline (`pacs.008` -> `pacs.002`)**
   - Deterministic 5-stage end-to-end latency waterfall (`Originator PSP -> ISO pacs.008 Parse -> OFAC/EU Sanctions & Graph -> ECB TIPS RTGS -> Beneficiary Credit`) targeting `< 1,800 ms` against the mandatory `10,000 ms` EPC timeout.
   - Authoritative ISO 20022 `pacs.002.001.10` disposition (`ACSC` settled vs `RJCT`) with standard external reason codes (`AC01`, `RC01`, `AC03`, `AM02`, `AM04`, `AM09`, `RR04`, `TM01`).

3. **Real-Time AML / OFAC / EU Sanctions & Multi-Hop Shell Graph Screening**
   - Composite fuzzy entity matching (55% Jaro-Winkler + 45% Levenshtein with corporate suffix stripping) catching obfuscated typos against EU CFSP & OFAC SDN watchlists.
   - Bounded elementary DFS cycle detector isolating 3-to-5-hop shell-account layering rings with high value retention (`>= 72%`).
   - Sub-threshold smurfing/structuring burst detector flagging split deposits below `EUR 10,000` aggregating above regulatory thresholds within short time windows.

4. **TARGET2 / TIPS Multilateral Liquidity Netting Solver**
   - Evaluates **Gross RTGS**, **Bilateral Netting**, and **Multilateral Central Counterparty Netting** simultaneously, reducing gross settlement liquidity requirements by **62%–78%** on realistic European interbank batches.
   - Verifies exact algebraic zero-sum conservation ($\sum_i N_i = 0.00\text{ EUR}$) and surfaces offsetting 2-bank and 3-bank liquidity loops.

5. **Standards-Compliant ISO 20022 XML Exporter (`pacs.008.001.08` & `camt.053.001.08`)**
   - Generates well-formed, escaped ISO 20022 `FIToFICstmrCdtTrf` (`pacs.008.001.08`) and `BkToCstmrStmt` (`camt.053.001.08`) XML documents with `LclInstrm/Cd=INST`, `ChrgBr=SLEV`, exact `CtrlSum`, opening/closing booked balances (`OPBD`/`CLBD`), and SHA-256 payload digest.

6. **3D Frankfurt ECB Daylight Euro-Corridor Clearing Stage (Three.js WebGL2)**
   - Architectural **Linear `2x5` Euro-Corridor Bank Promenade** (`DE, FR, NL, ES, IT` North Wing; `BE, AT, IE, PT, FI` South Wing — batched `InstancedMesh` curtain-wall pavilions with planar UVs) leading to a monumental **Crystalline ECB TIPS RTGS Vault** (`ClinicalDaylightPMREM` default + `Frankfurt Night Audit` toggle + `SectionCutawayGLSL` vault cutaway), **Golden Multilateral Netting Compression Conduit (`-76.3%`)**, and recessed **Crimson `RR04` 4-Hop AML Quarantine Laser Cage** (`EuroClearingGlassGLSL`, `TipsPaymentArcGLSL`, `PromenadeLimestoneGLSL`, `SectionCutawayGLSL`, `AmlQuarantineCageGLSL`), backed by shared `tests/golden_vectors.json` `.NET 10` xUnit + Vitest cross-language parity.

---

## Repository Structure

```text
ledger-sepa-iso/
├── services/sepa-clearing-dotnet/   # .NET 10 Minimal API + LedgerSepa.sln + xUnit (73 tests)
│   ├── src/LedgerSepa.Api/          # IBAN/BIC, SCT Inst, AML Graph, Netting, ISO 20022 XML
│   ├── tests/LedgerSepa.Tests/      # Domain unit tests + WebApplicationFactory HTTP tests
│   └── Dockerfile                   # Multi-stage .NET 10 SDK -> ASP.NET runtime
├── web/                             # Vite 6 + React 19 + TypeScript + Three.js + Vitest
│   ├── src/engine/                  # 1:1 TypeScript twin of .NET 10 clearing & AML engines
│   ├── src/components/              # Lazy-loaded 3D Clearing Hub, SVG Waterfall/Liquidity charts
│   ├── src/i18n/                    # Full EN / VI bilingual dictionary (zero UI emojis)
│   └── src/__tests__/               # Vitest suite covering parity, AML, netting & XML
├── openapi/openapi.yaml             # OpenAPI 3.1.0 specification for all 5 REST endpoints
├── docs/                            # ADR-001 (SCT Inst & IBAN) & ADR-002 (Netting & AML)
├── docker-compose.yml               # Local full-stack container orchestration
└── .github/workflows/ci-and-deploy.yml
```

---

## Quick Start

### Run .NET 10 Backend & xUnit Tests
```bash
cd services/sepa-clearing-dotnet
dotnet test LedgerSepa.sln -c Release --nologo
dotnet run --project src/LedgerSepa.Api --urls http://localhost:5056
```

### Run React 19 + Three.js Web Lab & Vitest Tests
```bash
cd web
npm ci
npm test
npm run build
npm run dev
```

### Run Full Stack with Docker Compose
```bash
docker compose up --build
```

---

## REST API Surface (`/api/v1`)

| Method | Path | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/v1/health` | Service status, EPC SCT Inst SLA metadata, registered Eurozone banks |
| `POST` | `/api/v1/clear-payment` | Execute `<10s` SCT Inst clearing pipeline, IBAN Mod-97, inline AML, `pacs.002` receipt |
| `POST` | `/api/v1/screen-aml` | Run OFAC/EU fuzzy watchlist matching, shell cycle DFS, and smurfing burst detection |
| `POST` | `/api/v1/net-liquidity` | Solve TARGET2/TIPS multilateral netting vs gross/bilateral benchmarks & zero-sum proof |
| `POST` | `/api/v1/export-pacs008` | Export well-formed ISO 20022 `pacs.008.001.08` & `camt.053.001.08` XML + SHA-256 |

---

## Architecture Decision Records

- [ADR-001: SCT Inst (<10s) ISO 20022 Clearing & ISO 13616 IBAN Mod-97](docs/ADR-001-SCT-Inst-ISO20022-Clearing-And-IBAN.md)
- [ADR-002: Multilateral TARGET2/TIPS Liquidity Netting & Real-Time AML Graph Screening](docs/ADR-002-Multilateral-Liquidity-Netting-And-AML.md)
