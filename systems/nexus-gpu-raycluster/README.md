# Nexus GPU RayCluster v3.0 — 3D Multi-Node AI Training Fabric & ETTR Twin

**Crown Jewel System #61** | **v3.0 VIP Pro Ultra + Wave 9 60 FPS Standard**

Live Demo: `https://tvt987.github.io/nexus-gpu-raycluster/`

## Architecture Overview

`nexus-gpu-raycluster` is a full-stack distributed AI training fabric simulator and 3D liquid-cooled NVL72 SuperPOD digital twin combining a deterministic **.NET 10 Minimal API** physics backend (`services/fabric-sim-dotnet`) with a **React 19 + TypeScript + Vite 6 + Three.js** 60 FPS visual engineering console (`web/`).

### Key Capabilities

1. **01 3D SuperPOD Fabric (`SuperPodFabric3D`)**
   - Luminous 4-cabinet liquid-cooled **NVL72 SuperPOD** cluster in **Datacenter Cryo-Copper Dark** (`#090B10` obsidian, `#121622` telemetry cards, `#F59E0B` NVLink Copper backplanes, `#06B6D4` InfiniBand optical spine arcs, `#10B981` liquid cooling manifolds, `#EC4899` thermal straggler blade).
   - Real-time switching between **Ring-AllReduce** and **Double-Binary-Tree** optical gradient packet trajectories.
   - Live **Auto-Failover Straggler Drain**: isolates the degraded `Node-2 / Blade-5` straggler, activates the emerald hot-spare blade, and engages the overhead optical failover bypass arc.
   - Smooth exponential camera presets (`SUPERPOD / NVSWITCH / RING-FLOW`), `OrbitControls` with damping, `visibilitychange` + `IntersectionObserver` rAF pause/resume, clamped `dt <= 0.05`, deduplicated `scene.traverse()` disposal, and throttled `500ms` DOM-ref Live FPS telemetry pill.

2. **02 Ring vs Tree AllReduce (`AllReduceLabTab`)**
   - Hierarchical NVLink 5.0 (`1.8 TB/s`) + InfiniBand XDR/NDR (`400–800 Gbps`) / RDMA RoCEv2 (`400–800 GbE`) analytical α-β latency and canonical bus-bandwidth (`2*(N-1)/N * M / T`) engine.
   - Interactive SVG crossover chart spanning `8 -> 4,096 GPUs` with rail-optimization and ECN/PFC congestion modeling.

3. **03 3D Parallelism & ETTR (`ParallelismEttrTab`)**
   - `TP x PP x DP` step-time decomposition (Kernel Compute, 1F1B Pipeline Bubble, TP AllReduce, PP P2P, DP Gradient Sync), MFU %, FP8 tensor engine toggle, and ZeRO-1 HBM capacity validation (`192 GB` GB200 vs `80 GB` H100).
   - Straggler barrier tail-latency amplification and Young-Daly **ETTR Goodput** comparison comparing **Async In-Memory Checkpointing** vs **Synchronous NFS Restart**.

4. **04 NCCL & Slurm Export (`NcclExportTab`)**
   - Generates shell-sanitized `nccl.env`, `slurm_superpod.sbatch`, and `fabric_manifest.json` artifacts synchronized with active topology and resilience settings.

## Backend API (`.NET 10`)

- `GET /api/v1/health` — Service health & supported fabric inventory
- `POST /api/v1/simulate-allreduce` — Ring vs Double-Binary-Tree collective & scale sweep
- `POST /api/v1/parallelism-mfu` — 3D parallelism overlap, MFU %, and HBM diagnosis
- `POST /api/v1/straggler-ettr` — Straggler tail amplification & Young-Daly ETTR curve
- `POST /api/v1/export-nccl` — Production NCCL 2.21+, Slurm sbatch, and JSON manifest exporter

OpenAPI 3.1.0 contract: [`openapi/openapi.yaml`](openapi/openapi.yaml)
Architecture Decision Records: [`docs/ADR-001-Ring-Vs-Tree-AllReduce-Collective.md`](docs/ADR-001-Ring-Vs-Tree-AllReduce-Collective.md), [`docs/ADR-002-NVL72-Rail-Topology-And-ETTR-Goodput.md`](docs/ADR-002-NVL72-Rail-Topology-And-ETTR-Goodput.md)

## Quick Start

```bash
# Backend (.NET 10, 80 xUnit tests, 0 warnings)
cd services/fabric-sim-dotnet
dotnet test NexusGpuFabric.sln -c Release

# Frontend (React 19 + Vite 6 + Three.js, 66 Vitest tests)
cd ../../web
npm ci
npm test
npm run build
npx vite preview --port 4261
```

## Keyboard Shortcuts

- `1`–`4`: Switch active engineering workspace tab
- `Space`: Play / pause 3D gradient packet flow
- `R`: Smooth exponential reset to `SUPERPOD` camera
- `L`: Toggle **EN / VI** bilingual interface
- `?`: Toggle keyboard shortcuts legend
- `Esc`: Close open overlays
