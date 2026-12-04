# ADR-001: Multi-Dimensional Vector GPU Bin-Packing, MIG Slicing & NVLink Topology Affinity

- **Status:** Accepted
- **Date:** 2026-12-04
- **Component:** `ForgeK8s.Api` (`KubeSchedulerEngine`) & `web/src/engine/schedulerTwin.ts`

## Context

Default Kubernetes `kube-scheduler` uses the `NodeResourcesFit` plugin configured with `LeastAllocated` scoring. While spreading CPU-bound stateless microservices across nodes improves fault isolation, it causes severe GPU stranding on multi-GPU accelerator clusters (`p5.48xlarge` 8x H100 SXM5 and `p6-b200.48xlarge` 8x B200 SXM6):

1. Single-GPU inference pods and NVIDIA Multi-Instance GPU (MIG) workloads (`1g.10gb`, `3g.40gb`) scatter across otherwise empty 8-GPU NVSwitch server trays.
2. Distributed training jobs requiring 8 contiguous GPUs inside a single NVLink domain (`900 GB/s` NVLink 4.0 or `1800 GB/s` NVLink 5.0) fail to schedule even when 24+ GPUs sit idle across partially fragmented hosts.
3. Mixing CPU, RAM, and GPU capacity without weighted multi-dimensional scoring causes resource imbalance where host memory (`2048–3072 GiB`) or vCPU cores exhaust before all 8 GPUs are utilized.

## Decision

We implement a deterministic two-phase Kubernetes Scheduling Framework (`Filter` -> `Score`) mirrored identically in `.NET 10` and `TypeScript`:

1. **Filter Pipeline:**
   - `TaintToleration`: enforces `NoSchedule` taints (`nvidia.com/gpu=h100:NoSchedule`, `nvidia.com/gpu=b200:NoSchedule`) with `Equal` and `Exists` operators.
   - `NodeAffinity`: matches pod GPU architecture (`H100_80GB` vs `B200_192GB`).
   - `NodeResourcesFit`: verifies vector capacity across CPU cores, RAM GiB, and exact physical GPU / MIG slice slots (`1g.10gb` up to 7 slices/GPU, `3g.40gb` up to 2 slices/GPU, full-GPU exclusivity).
   - `NVLinkTopologyFilter`: enforces single-tray contiguous NVSwitch feasibility for multi-GPU pods (`<= 8` GPUs/tray) and domain coherence for multi-node training gangs.
2. **Weighted Score Pipeline (0–100):**
   - `NodeResourcesFit` (weight `0.45`): weighted vector dot-product `0.20 * CPU + 0.25 * RAM + 0.55 * GPU` evaluated under `MostAllocated` (bin-packing) vs `LeastAllocated` (spread).
   - `NVLinkLocalityScore` (weight `0.25`): awards `100` points when co-locating `PodGroup` members inside the same NVLink switch domain (`nvlink-domain-a..d`).
   - `TopologySpreadConstraints` (weight `0.15`): enforces `topology.kubernetes.io/zone` `maxSkew` for HA serving pods while permitting tight rack packing for training jobs.
   - `MigPackingScore` (weight `0.15`): awards `100` points when placing a `1g.10gb` or `3g.40gb` pod onto a physical GPU already partitioned in the identical MIG profile, eliminating whole-GPU stranding.

## Consequences

- Packing 6x `1g.10gb` embedding pods and 2x `3g.40gb` VLM pods shrinks their physical footprint from 8 physical GPUs down to 2 physical GPUs (`-75%` physical GPU footprint).
- Full 8-GPU trays remain intact for `Llama-3 70B FSDP` and `DeepSeek-R1 FP4` workloads, boosting NVLink AllReduce locality to `100%`.
- Trade-off: tight packing reduces spare burst headroom on active nodes, which is explicitly mitigated by Karpenter auto-provisioning on burst and `TopologySpreadConstraints` for HA inference services.
