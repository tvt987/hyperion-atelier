# Forge K8s Scheduler v3.0

**3D Kubernetes GPU Cluster Bin-Packing Scheduler, NVLink Topology-Aware Gang Scheduling & Karpenter Consolidator**

Built with a deterministic **1:1 `.NET 10` Minimal API + `React 19` / `Three.js` TypeScript Twin**, Cloud Platform Graphite UI, full **EN / VI** bilingual localization, and zero-dependency client-side simulation.

---

## Key Capabilities

1. **Multi-Dimensional GPU Vector Bin-Packing (`kube-scheduler` Filter & Score Pipeline):**
   - Evaluates `CPU cores`, `RAM GiB`, `H100-80GB / B200-192GB GPU sockets`, `NVLink Switch Domains` (`900 GB/s` NVLink 4.0 & `1800 GB/s` NVLink 5.0), `TaintToleration`, `TopologySpreadConstraints`, and NVIDIA `MIG 1g.10gb` (7 slices/GPU) / `3g.40gb` (2 slices/GPU) packing.
   - Contrasts `NodeResourcesFit` **`MostAllocated`** (tight bin-packing) against **`LeastAllocated`** (default spread fragmentation).
2. **Atomic Gang Scheduling (`Kueue` / `Volcano` `PodGroup`):**
   - All-or-nothing transactional gang placement with rollback (`GangAtomicRollback`) eliminating distributed LLM training NCCL barrier deadlocks (`0` deadlocks, `100%` effective cluster goodput on 4-node contention benchmarks).
   - Supports priority-ordered admission and graceful low-priority batch preemption.
3. **Karpenter `WhenEmptyOrUnderutilized` Consolidator & Spot FinOps Engine:**
   - Evicts and repacks workloads onto consolidated NVLink racks, powers down empty GPU nodes (`$0/hr`), and right-sizes spot-eligible nodes (`p5.48xlarge` Spot `$44.20/hr` vs On-Demand `$98.32/hr`), delivering **`> 38%` hourly cloud cost reduction**.
4. **Interactive 3D GPU Cluster Rack Visualizer (`Three.js` + `OrbitControls`):**
   - 4 multi-rack H100/B200 cabinets (`CLUSTER` / `NVLINK RACK` / `TOP-DOWN` camera presets) where 3D workload pods and stacked MIG micro-slices animate cleanly into 8-GPU NVSwitch trays while idle nodes visually dim down on consolidation.
5. **Production Kubernetes YAML Exporter:**
   - Exports multi-document YAML (`scheduling.volcano.sh/v1beta1` `PodGroup`, `karpenter.sh/v1` `NodePool`, `karpenter.k8s.aws/v1` `EC2NodeClass`, and `apps/v1` MIG `Deployment`).

---

## Architecture & Repository Layout

```text
forge-k8s-scheduler/
├── services/k8s-scheduler-dotnet/   # .NET 10 Minimal API + 66 xUnit tests (TreatWarningsAsErrors=true)
├── web/                             # React 19 + Vite 6 + Three.js 3D Console + 55 Vitest tests
├── openapi/openapi.yaml             # OpenAPI 3.1.0 specification (5 REST endpoints)
├── docs/                            # ADR-001 (Bin-Packing & NVLink) & ADR-002 (Gang & Karpenter)
├── docker-compose.yml               # Full-stack containerized stack
└── .github/workflows/ci-and-deploy.yml
```

## REST API Endpoints (`.NET 10`)

| Method | Path | Description |
| :--- | :--- | :--- |
| `GET` | `/api/v1/health` | Service metadata, active plugins, GPU & MIG profiles |
| `POST` | `/api/v1/schedule-workload` | Run `Filter` + `Score` bin-packing pipeline (`MostAllocated` vs `LeastAllocated`) |
| `POST` | `/api/v1/consolidate-cluster` | Run Karpenter consolidation + Spot FinOps right-sizing comparison |
| `POST` | `/api/v1/gang-deadlock-compare` | Side-by-side Naive pod-by-pod vs Atomic Gang deadlock benchmark |
| `POST` | `/api/v1/export-manifests` | Export multi-document `PodGroup` + `NodePool` + `EC2NodeClass` + `Deployment` YAML |

## Local Development & Verification

```bash
# 1. Backend (.NET 10, 66 xUnit tests)
cd services/k8s-scheduler-dotnet
dotnet test ForgeK8s.sln -c Release

# 2. Frontend (React 19 + Vite 6 + Three.js, 55 Vitest tests)
cd web
npm ci
npm test
npm run build
```
