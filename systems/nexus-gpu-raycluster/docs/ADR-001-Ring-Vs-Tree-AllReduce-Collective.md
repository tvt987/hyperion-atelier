# ADR-001: Ring-AllReduce vs Double-Binary-Tree AllReduce Collective Selection

- **Status:** Accepted
- **Date:** 2026-12-04
- **System:** `nexus-gpu-raycluster` v3.0

## Context

Synchronous data-parallel and FSDP/ZeRO gradient synchronization across multi-node GPU training clusters relies on collective `AllReduce` operations over hierarchical interconnects (intra-domain NVLink 5.0 at 1.8 TB/s bidirectional and inter-node InfiniBand XDR/NDR or RDMA RoCEv2 at 400–800 Gbps per rail).

Using a single static collective algorithm degrades training throughput across scales:
- **Ring-AllReduce** achieves optimal asymptotic bandwidth utilization (`2 * (N - 1) / N * M / B`) for large gradient buckets on small-to-medium rank counts, but its startup latency grows linearly as `2 * (N - 1) * alpha`, causing severe step-time inflation at 1,024 to 4,096+ GPUs.
- **Double-Binary-Tree AllReduce** (NCCL 2.4+ pipelined dual trees) reduces hop latency complexity from `O(K)` to `O(log2 K)` across inter-node domains while preserving near-peak pipelined bus bandwidth via complementary leaf/internal role mapping across the two trees.

## Decision

We implement a deterministic hierarchical α-β collective cost model in both `.NET 10` (`FabricSimEngine.cs`) and TypeScript (`fabricEngine.ts`) that decomposes intra-domain NVLink traffic from inter-domain RDMA traffic:

1. **Intra-Domain Hierarchy:** Collapse `L = min(N, D)` local ranks inside each NVLink domain (`D = 72` for NVL72 GB200, `D = 8` for HGX H100) before crossing inter-domain RDMA rails (`K = ceil(N / D)` domains).
2. **Ring Cost Model:** `T_ring = (2*(K-1)*alpha_inter + 2*(L-1)*alpha_intra) + ((2*(K-1)/K)*M / B_inter_eff + 0.5*M / B_nvlink_eff)`.
3. **Double-Binary-Tree Cost Model:** `T_tree = (2*ceil(log2 K)*1.18*alpha_inter + 2*ceil(log2 L)*alpha_intra) + ((2*(K-1)/K)*M / (0.96*B_inter_eff) + 0.52*M / B_nvlink_eff)`.
4. **Canonical Bus Bandwidth:** Compute `BusBW = 2 * (N - 1) / N * (M / T_total)` to provide hardware-normalized utilization comparable against NVLink / RDMA physical line rates.
5. **Automatic Collective Recommendation:** Select `DOUBLE_BINARY_TREE` whenever `T_tree < T_ring`, otherwise `RING`, and propagate the chosen setting (`NCCL_ALGO=Tree` or `NCCL_ALGO=Ring`) directly into generated NCCL environment exports.

## Consequences

- Operators visualize the exact GPU-scale crossover point across `8 -> 4,096` GPUs as a function of bucket size (`MB`), interconnect fabric (`IB XDR/NDR` vs `RoCEv2`), and ECN/PFC congestion.
- Both backend API and interactive frontend twin guarantee bit-consistent analytical parity across unit and integration test suites.
