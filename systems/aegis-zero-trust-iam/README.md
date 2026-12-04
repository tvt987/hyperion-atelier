# Aegis Zero-Trust IAM v3.0

**3D Enterprise Zero-Trust IAM — Passkey WebAuthn / SPIFFE mTLS Identity Graph, Google Zanzibar ReBAC Policy Engine & Lateral-Movement Blast-Radius Containment Twin.**

Live Demo: `https://tvt987.github.io/aegis-zero-trust-iam/`

## Architecture Overview

Aegis Zero-Trust IAM pairs a `.NET 10` Minimal API cryptographic policy engine (`services/iam-policy-dotnet`) with a 1:1 TypeScript + React 19 + Three.js interactive 3D digital twin (`web/`), styled in the **Swiss Vault Alabaster Daylight** visual system (`#F8F9FB` alabaster, `#1E3A8A` Cryptographic Navy, `#047857` Passkey Emerald, `#0D9488` SPIFFE Teal, `#DC2626` Breach Crimson) with complete **EN / VI** bilingual support.

### Core Capabilities

1. **Google Zanzibar / OpenFGA ReBAC Relation-Tuple Graph Evaluator**
   - Evaluates `Check(subject, relation, object)` over direct tuples, transitive userset references (`group:payments-eng#member`), computed relation hierarchies (`owner -> editor -> viewer`, `quorum_signer -> admin -> operator`), and Tuple-to-Userset (`parent`) propagation.
   - Enforces contextual cryptographic caveats (`valid_spiffe_svid`, `passkey_aal3`).
   - Deterministic cycle guard tracks per-branch active visitation keys (`objectId#relation`) and bounded depth, breaking mutual or self-referential group loops cleanly while emitting full cryptographic proof traces.

2. **SPIFFE/SPIRE X.509 SVID mTLS Rotation & FIDO2 Passkey Engine**
   - Quantifies credential exposure windows for `15m` SPIFFE X.509 SVIDs (renewed at 50% TTL) vs `60m` OIDC tokens, `24h` Cloud IAM sessions, and `90d` static API keys (**8,640x exposure window reduction / -99.988%**).
   - Evaluates exponential post-theft exploitation hazard curves and NIST SP 800-63B phishing-resistance scores comparing FIDO2/WebAuthn Hardware Passkeys (`99.4/100`, TLS origin-bound AAL3) against Platform Passkeys (`97.2`), TOTP (`46.0`), SMS OTP (`18.5`), and Static Keys (`4.0`).

3. **Lateral-Movement Attack-Graph BFS Blast-Radius Analyzer**
   - Models a 27-node concentric enterprise security topology (5 Edge Identities, 4 Zero-Trust Gateways, 7 SPIFFE Microservices, 8 Crown-Jewel Data Vaults, 3 Central Citadel Cryptographic HSMs — 22 infrastructure assets and 11 crown jewels).
   - Compares **Flat Perimeter VPN** (`22/22` reachable infrastructure assets, `11/11` crown jewels) against **Zero-Trust Micro-Segmented SPIFFE + ReBAC** (`-90.9%` / `-91%` blast-radius reduction, blocking compromised credentials dead at the SPIFFE/ReBAC containment ring).

4. **Interactive 3D Swiss Vault Trust Graph (Wave 9 60 FPS Standard)**
   - Concentric Three.js architectural vault with `OrbitControls` damping, smooth exponential camera presets (`GRAPH`, `BREACH RING`, `CROWN VAULT`), live **"Inject Stolen Credential"** crimson lateral-movement simulation halted at glowing emerald containment shields, `visibilitychange` + `IntersectionObserver` rAF lifecycle gating, throttled `500ms` DOM-ref FPS telemetry pill, `prefers-reduced-motion` support, clean SVG fallback, and input-guarded keyboard shortcuts (`1-4`, `Space`, `R`, `L`, `?`, `Esc`).

5. **Executable Policy-as-Code Export**
   - Generates synchronized **OpenFGA 1.1 DSL**, **OPA Rego v1**, and **SPIFFE/SPIRE Trust Bundle JSON** ready for GitOps deployment.

## REST API Endpoints (`.NET 10`)

- `GET /api/v1/health` — Service telemetry and topology invariants
- `POST /api/v1/check-rebac` — Zanzibar ReBAC evaluation with proof trace & cycle guard
- `POST /api/v1/simulate-breach` — Attack-Graph BFS Flat VPN vs Zero-Trust comparison
- `POST /api/v1/svid-rotation` — SVID TTL exposure profiles & NIST AAL phishing matrix
- `POST /api/v1/export-policy` — OpenFGA 1.1 DSL, OPA Rego v1 & SPIFFE Trust Bundle JSON

See [openapi/openapi.yaml](openapi/openapi.yaml) for the complete OpenAPI 3.1.0 contract and [docs/ADR-001-Zanzibar-ReBAC-Tuple-Graph-Evaluation.md](docs/ADR-001-Zanzibar-ReBAC-Tuple-Graph-Evaluation.md) / [docs/ADR-002-SPIFFE-mTLS-And-Blast-Radius-Containment.md](docs/ADR-002-SPIFFE-mTLS-And-Blast-Radius-Containment.md) for architectural decisions.

## Quick Start

### Backend (`.NET 10`)
```bash
cd services/iam-policy-dotnet
dotnet test AegisZeroTrustIam.sln -c Release
dotnet run --project AegisIam.Api
```

### Frontend (`Vite 6 + React 19 + Three.js`)
```bash
cd web
npm ci
npm test
npm run build
npx vite preview --port 4263
```

### Containerized Run
```bash
docker compose up --build
```
