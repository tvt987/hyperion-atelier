# Chrono BFT v3.0 — HotStuff / Tendermint 3f+1 Consensus & Slashing Lab

**Live Demo:** [https://tvt987.github.io/chrono-consensus-bft/](https://tvt987.github.io/chrono-consensus-bft/)

Chrono BFT is an institutional-grade distributed consensus laboratory modeling **HotStuff 3-Chain** and **Tendermint / CometBFT `3f+1`** Byzantine Fault-Tolerant consensus, linear `O(n)` BLS12-381 Quorum Certificate aggregation, Pacemaker view-change recovery, automatic double-sign equivocation fraud-proof detection with correlated `5%`–`33%` stake slashing, and formal quorum-intersection analysis.

## Architecture Overview

| Layer | Stack | Highlights |
| :--- | :--- | :--- |
| **Backend Consensus API** | `.NET 10` Minimal API (`ChronoBft.sln`) | `<TreatWarningsAsErrors>true</TreatWarningsAsErrors>`, 5 REST endpoints, 74 xUnit unit + `WebApplicationFactory` integration tests |
| **Frontend 3D Observatory** | Vite 6 + React 19 + TypeScript + Three.js | Exact 1:1 deterministic TypeScript twin, 61 Vitest tests, Three.js 3D Validator Quorum Ring + SVG fallback, full EN / VI bilingual UI |
| **Analytical Visualizations** | Pure Vector SVG | HotStuff `O(n)` vs PBFT `O(n^2)` finality latency curves & Safety/Liveness phase diagram across Byzantine fraction `f/n` |
| **Compliance & Security** | OpenAPI 3.1.0 + Strict OWASP CSP + Docker | Multi-stage `.NET 10` non-root container, zero `unsafe-eval`, zero SAST sinks, code-split entry JS `< 50 kB` |

## Core Protocol Capabilities

1. **Deterministic `3f + 1` HotStuff 3-Chain State Machine**
   - Executes `PREPARE -> PRE_COMMIT -> COMMIT -> DECIDE` Quorum Certificates (`QC >= 2f+1` validator cardinality AND `> 2/3` epoch voting power).
   - Verifies `SafeNode` locking semantics (`lockedQC` vs `highQC`) and deterministic SHA-256 / BLS12-381 aggregate signatures matching byte-for-byte between C# and TypeScript.
2. **Pacemaker View-Change Recovery**
   - Detects silent or tombstoned leaders with exponential backoff (`3 * Delta * 1.5^(c-1)`), aggregates `>= 2f+1` `NEW_VIEW` votes into a `TimeoutCertificate (TC)`, and rotates cleanly to the next honest proposer.
3. **Byzantine Equivocation & Correlated Stake Slashing (`5%`–`33%`)**
   - Automatically verifies conflicting double-sign votes (`VoteA.BlockHash != VoteB.BlockHash` at identical `Height`, `View`, and `Phase`).
   - Computes correlated stake burn from `5.0%` (isolated equivocator) up to `33.0%` (safety-threatening coalition `k > f`), tombstones offenders, and updates active voting power.
4. **Network Partition Safety/Liveness Proof & CometBFT Export**
   - Proves Quorum Intersection (`|Q1 ∩ Q2| >= 2(2f+1) - n = f + 1`), guaranteeing at least `1` honest validator in every pair of valid QCs.
   - Exports CometBFT v0.38 `genesis.json` and ABCI `tendermint/DuplicateVoteEvidence` slashing bundles with deterministic SHA-256 integrity checksums.

## REST API Surface (`services/bft-consensus-dotnet`)

| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/v1/health` | Service health and `3f+1` quorum rule metadata |
| `POST` | `/api/v1/run-round` | Run deterministic HotStuff 3-chain round with optional silent leader or faults |
| `POST` | `/api/v1/inject-byzantine` | Inject double-signing equivocation / leader stall and apply `5%`–`33%` correlated slashing |
| `POST` | `/api/v1/partition-matrix` | Generate quorum intersection proof, `O(n)` vs `O(n^2)` latency curve, and safety/liveness phase matrix |
| `POST` | `/api/v1/export-evidence` | Export CometBFT v0.38 genesis JSON and signed `DuplicateVoteEvidence` bundle |

Full schema specification: [`openapi/openapi.yaml`](openapi/openapi.yaml).

## Architecture Decision Records

- [`docs/ADR-001-HotStuff-ThreeChain-QC-Safety.md`](docs/ADR-001-HotStuff-ThreeChain-QC-Safety.md)
- [`docs/ADR-002-Equivocation-Slashing-And-Pacemaker.md`](docs/ADR-002-Equivocation-Slashing-And-Pacemaker.md)

## Quick Start

### Backend (.NET 10)
```bash
cd services/bft-consensus-dotnet
dotnet test ChronoBft.sln -c Release
dotnet run --project src/ChronoBft.Api/ChronoBft.Api.csproj
```

### Frontend (Vite 6 + React 19 + Three.js)
```bash
cd web
npm ci
npm test
npm run build
npm run dev
```

### Full Stack via Docker Compose
```bash
docker compose up --build
```
