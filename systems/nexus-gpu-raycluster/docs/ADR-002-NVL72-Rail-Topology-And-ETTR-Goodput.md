# ADR-002: NVL72 Rail-Optimized Topology, 3D Parallelism Overlap & ETTR Goodput

- **Status:** Accepted
- **Date:** 2026-12-04
- **System:** `nexus-gpu-raycluster` v3.0

## Context

Training frontier foundation models (70B–405B+ parameters) across liquid-cooled NVL72 SuperPOD clusters faces three compounding architectural failure modes:

1. **Tensor Parallelism (TP) Domain Spill:** Extending `TP` beyond a single NVLink domain (`TP > 8` on HGX8 or `TP > 72` on NVL72) forces per-layer activation AllReduce across inter-node RDMA rails, collapsing Model FLOPs Utilization (`MFU %`).
2. **Non-Rail-Optimized Spine Congestion & RoCEv2 PFC Storms:** Without rail-aligned fat-tree switching (`NCCL_CROSS_NIC=0`), inter-rack gradient flows traverse oversubscribed spine links, cutting effective bandwidth by ~22% and amplifying hop latency by ~35%. Under RoCEv2, unmitigated ECN/PFC pause frames further degrade tail latency compared to credit-based InfiniBand flow control.
3. **Straggler Barrier Amplification & Checkpoint Downtime:** Synchronous AllReduce behaves as a global barrier—a single thermally throttled GPU blade or flapping QSFP-DD optical transceiver stalls all `N` GPUs. Meanwhile, cluster MTBF scales inversely as `MTBF_gpu / N`, making synchronous NFS checkpoint stalls and 20-minute cold restarts unsustainable at 1,024–4,096+ GPUs.

## Decision

1. **3D Parallelism MFU Solver:** Model `TP x PP x DP` step execution as `T_step = T_kernel + T_pp_bubble + T_tp_exposed + T_pp_p2p + T_dp_exposed`, accounting for 1F1B interleaved pipeline bubbles, asynchronous compute-communication overlap, FP8 tensor throughput/activation compression, and ZeRO-1 sharded HBM capacity validation (`192 GB` GB200 vs `80 GB` H100).
2. **Straggler Auto-Drain & Hot-Spare Failover:** Quantify global barrier tail amplification (`1 + severity * (1 + 0.08 * log2(N/8))`) and model automated hot-spare blade drain + adaptive optical rail rerouting, cutting steady-state straggler impact by 92% and flap stalls by 80%.
3. **Young-Daly ETTR Goodput Engine:** Compare `ASYNC_IN_MEMORY` (host DRAM / peer NVMe non-blocking snapshot: `0.12 min` stall, `1.8 min` failover restore) against `SYNC_NFS_STORAGE` (`4.8 min` blocking flush, `11.5–22 min` restart) and expose the analytical optimal Young-Daly checkpoint cadence `T_opt = sqrt(2 * C_write * MTBF_cluster)`.
4. **Defense-in-Depth Manifest Export:** Strictly sanitize user-supplied cluster identifiers (`[A-Za-z0-9_-]`) prior to embedding into generated Slurm `sbatch` scripts and NCCL environment profiles.

## Consequences

- Engineers can immediately diagnose `TP_SPILLS_OVER_RDMA`, `HBM_CAPACITY_EXCEEDED`, `PIPELINE_BUBBLE_BOUND`, and `CRITICAL_STRAGGLER` regimes before allocating multi-million-dollar GPU reservations.
- Live 3D SuperPOD visualization maps telemetry states directly to physical NVLink copper backplanes, InfiniBand cyan optical spines, and magenta-to-emerald straggler auto-drain transitions.
