import { describe, expect, it } from "vitest";
import {
  ETTR_SWEEP_INTERVALS,
  INTERCONNECT_SPECS,
  NVLINK_DOMAIN_SPECS,
  SCALE_SWEEP_GPUS,
  exportNcclManifest,
  sanitizeClusterName,
  simulateAllReduce,
  simulateParallelismMfu,
  simulateStragglerEttr,
  type InterconnectId,
  type NvlinkDomainId,
} from "./fabricEngine";

describe("Nexus GPU Fabric Engine — 1:1 Distributed Collective & ETTR Twin", () => {
  it.each<[InterconnectId, number, boolean]>([
    ["IB_XDR_800", 100.0, false],
    ["IB_NDR_400", 50.0, false],
    ["ROCEV2_800", 100.0, true],
    ["ROCEV2_400", 50.0, true],
  ])("exposes accurate spec for interconnect %s", (id, bw, isRoce) => {
    expect(INTERCONNECT_SPECS[id].railBandwidthGbs).toBe(bw);
    expect(INTERCONNECT_SPECS[id].isRoce).toBe(isRoce);
  });

  it.each<[NvlinkDomainId, number, number, number]>([
    ["NVLINK5_NVL72", 72, 1800, 192],
    ["NVLINK4_HGX8", 8, 900, 80],
  ])("exposes accurate hardware domain spec for %s", (id, domainSize, biBw, hbm) => {
    expect(NVLINK_DOMAIN_SPECS[id].domainSize).toBe(domainSize);
    expect(NVLINK_DOMAIN_SPECS[id].bidirectionalGbs).toBe(biBw);
    expect(NVLINK_DOMAIN_SPECS[id].hbmCapacityGb).toBe(hbm);
  });

  it("keeps single NVL72 domain entirely on 1.8 TB/s NVLink 5.0", () => {
    const res = simulateAllReduce({
      gpuCount: 64,
      messageSizeMb: 1024,
      interconnect: "IB_XDR_800",
      nvlinkDomain: "NVLINK5_NVL72",
      railOptimized: true,
      ecnCongestionRatio: 0.02,
    });
    expect(res.effectiveDomainCount).toBe(1);
    expect(res.domainSize).toBe(72);
    expect(res.ringBusBwGbs).toBeGreaterThan(750);
    expect(res.recommendedAlgorithm).toBe("RING");
  });

  it("selects DOUBLE_BINARY_TREE over RING at 4096 GPUs for latency-sensitive buckets", () => {
    const res = simulateAllReduce({
      gpuCount: 4096,
      messageSizeMb: 16,
      interconnect: "IB_NDR_400",
      nvlinkDomain: "NVLINK4_HGX8",
      railOptimized: true,
      ecnCongestionRatio: 0.04,
    });
    expect(res.recommendedAlgorithm).toBe("DOUBLE_BINARY_TREE");
    expect(res.treeTotalLatencyMs).toBeLessThan(res.ringTotalLatencyMs);
    expect(res.treeLatencyTermMs).toBeLessThan(res.ringLatencyTermMs);
    expect(res.speedupPct).toBeGreaterThan(20);
  });

  it("selects RING over DOUBLE_BINARY_TREE for small rank count with large 1 GB payload", () => {
    const res = simulateAllReduce({
      gpuCount: 16,
      messageSizeMb: 1024,
      interconnect: "IB_XDR_800",
      nvlinkDomain: "NVLINK4_HGX8",
      railOptimized: true,
      ecnCongestionRatio: 0.01,
    });
    expect(res.recommendedAlgorithm).toBe("RING");
    expect(res.ringTotalLatencyMs).toBeLessThan(res.treeTotalLatencyMs);
    expect(res.ringBusBwGbs).toBeGreaterThan(res.treeBusBwGbs);
  });

  it("satisfies canonical 2*(N-1)/N bus-bandwidth relation for Ring and Tree", () => {
    const res = simulateAllReduce({
      gpuCount: 256,
      messageSizeMb: 512,
      interconnect: "IB_XDR_800",
      nvlinkDomain: "NVLINK5_NVL72",
      railOptimized: true,
      ecnCongestionRatio: 0.05,
    });
    const factor = (2 * (256 - 1)) / 256;
    expect(res.ringBusBwGbs).toBeCloseTo(res.ringAlgoBwGbs * factor, 0);
    expect(res.treeBusBwGbs).toBeCloseTo(res.treeAlgoBwGbs * factor, 0);
  });

  it("penalizes bandwidth and latency when rail optimization is disabled", () => {
    const railOn = simulateAllReduce({
      gpuCount: 512,
      messageSizeMb: 256,
      interconnect: "IB_XDR_800",
      nvlinkDomain: "NVLINK5_NVL72",
      railOptimized: true,
      ecnCongestionRatio: 0.05,
    });
    const railOff = simulateAllReduce({
      gpuCount: 512,
      messageSizeMb: 256,
      interconnect: "IB_XDR_800",
      nvlinkDomain: "NVLINK5_NVL72",
      railOptimized: false,
      ecnCongestionRatio: 0.05,
    });
    expect(railOn.effectiveInterNodeRailGbs).toBeGreaterThan(railOff.effectiveInterNodeRailGbs);
    expect(railOn.ringTotalLatencyMs).toBeLessThan(railOff.ringTotalLatencyMs);
    expect(railOn.treeTotalLatencyMs).toBeLessThan(railOff.treeTotalLatencyMs);
  });

  it("models InfiniBand credit flow-control resilience vs RoCEv2 ECN congestion", () => {
    const ib = simulateAllReduce({
      gpuCount: 1024,
      messageSizeMb: 256,
      interconnect: "IB_NDR_400",
      nvlinkDomain: "NVLINK4_HGX8",
      railOptimized: true,
      ecnCongestionRatio: 0.3,
    });
    const roce = simulateAllReduce({
      gpuCount: 1024,
      messageSizeMb: 256,
      interconnect: "ROCEV2_400",
      nvlinkDomain: "NVLINK4_HGX8",
      railOptimized: true,
      ecnCongestionRatio: 0.3,
    });
    expect(ib.effectiveInterNodeRailGbs).toBeGreaterThan(roce.effectiveInterNodeRailGbs);
    expect(ib.treeTotalLatencyMs).toBeLessThan(roce.treeTotalLatencyMs);
  });

  it("produces 10-point scale sweep spanning 8 to 4096 GPUs", () => {
    const res = simulateAllReduce({
      gpuCount: 512,
      messageSizeMb: 256,
      interconnect: "IB_XDR_800",
      nvlinkDomain: "NVLINK5_NVL72",
      railOptimized: true,
      ecnCongestionRatio: 0.05,
    });
    expect(res.scaleCurve).toHaveLength(SCALE_SWEEP_GPUS.length);
    expect(res.scaleCurve[0].gpuCount).toBe(8);
    expect(res.scaleCurve[res.scaleCurve.length - 1].gpuCount).toBe(4096);
    for (const pt of res.scaleCurve) {
      expect(pt.ringLatencyMs).toBeGreaterThan(0);
      expect(pt.treeLatencyMs).toBeGreaterThan(0);
      expect(pt.ringBusBwGbs).toBeGreaterThan(0);
      expect(pt.treeBusBwGbs).toBeGreaterThan(0);
    }
  });

  it.each([16, 64, 256, 1024])("monotonically increases latency with message size above %d MB", (mb) => {
    const small = simulateAllReduce({
      gpuCount: 512,
      messageSizeMb: mb,
      interconnect: "IB_XDR_800",
      nvlinkDomain: "NVLINK5_NVL72",
      railOptimized: true,
      ecnCongestionRatio: 0.05,
    });
    const big = simulateAllReduce({
      gpuCount: 512,
      messageSizeMb: mb * 2,
      interconnect: "IB_XDR_800",
      nvlinkDomain: "NVLINK5_NVL72",
      railOptimized: true,
      ecnCongestionRatio: 0.05,
    });
    expect(big.ringTotalLatencyMs).toBeGreaterThan(small.ringTotalLatencyMs);
    expect(big.treeTotalLatencyMs).toBeGreaterThan(small.treeTotalLatencyMs);
  });

  it("evaluates balanced 405B 3D sharding on NVL72 with healthy MFU and HBM fit", () => {
    const res = simulateParallelismMfu({
      modelParamsBillions: 405,
      tensorParallel: 8,
      pipelineParallel: 8,
      dataParallel: 8,
      microBatchCount: 64,
      seqLength: 8192,
      globalBatchTokensM: 16,
      interconnect: "IB_XDR_800",
      nvlinkDomain: "NVLINK5_NVL72",
      railOptimized: true,
      fp8Enabled: false,
      overlapCommEnabled: true,
    });
    expect(res.totalGpus).toBe(512);
    expect(res.tpCrossesNvlinkDomain).toBe(false);
    expect(res.vramFitsHbm).toBe(true);
    expect(res.mfuPct).toBeGreaterThan(35);
    expect(res.bottleneckDiagnosis).toBe("COMPUTE_OPTIMAL_BALANCED");
  });

  it("diagnoses TP_SPILLS_OVER_RDMA when TP > 8 on HGX8 but stays intra-NVLink on NVL72", () => {
    const hgx = simulateParallelismMfu({
      modelParamsBillions: 175,
      tensorParallel: 16,
      pipelineParallel: 4,
      dataParallel: 8,
      microBatchCount: 64,
      seqLength: 8192,
      globalBatchTokensM: 16,
      interconnect: "ROCEV2_400",
      nvlinkDomain: "NVLINK4_HGX8",
      railOptimized: true,
      fp8Enabled: false,
      overlapCommEnabled: true,
    });
    const nvl = simulateParallelismMfu({
      modelParamsBillions: 175,
      tensorParallel: 16,
      pipelineParallel: 4,
      dataParallel: 8,
      microBatchCount: 64,
      seqLength: 8192,
      globalBatchTokensM: 16,
      interconnect: "ROCEV2_400",
      nvlinkDomain: "NVLINK5_NVL72",
      railOptimized: true,
      fp8Enabled: false,
      overlapCommEnabled: true,
    });
    expect(hgx.tpCrossesNvlinkDomain).toBe(true);
    expect(hgx.bottleneckDiagnosis).toBe("TP_SPILLS_OVER_RDMA");
    expect(nvl.tpCrossesNvlinkDomain).toBe(false);
    expect(nvl.tpExposedCommMs).toBeLessThan(hgx.tpExposedCommMs);
  });

  it("boosts throughput and lowers HBM footprint when FP8 is enabled", () => {
    const base = {
      modelParamsBillions: 405,
      tensorParallel: 8,
      pipelineParallel: 8,
      dataParallel: 8,
      microBatchCount: 64,
      seqLength: 8192,
      globalBatchTokensM: 16,
      interconnect: "IB_XDR_800" as const,
      nvlinkDomain: "NVLINK5_NVL72" as const,
      railOptimized: true,
      overlapCommEnabled: true,
    };
    const bf16 = simulateParallelismMfu({ ...base, fp8Enabled: false });
    const fp8 = simulateParallelismMfu({ ...base, fp8Enabled: true });
    expect(fp8.tokensPerSec).toBeGreaterThan(bf16.tokensPerSec);
    expect(fp8.vramPerGpuGb).toBeLessThan(bf16.vramPerGpuGb);
    expect(fp8.gpuPeakTflops).toBeGreaterThan(bf16.gpuPeakTflops);
  });

  it("improves MFU when async communication overlap is enabled", () => {
    const base = {
      modelParamsBillions: 405,
      tensorParallel: 8,
      pipelineParallel: 8,
      dataParallel: 8,
      microBatchCount: 64,
      seqLength: 8192,
      globalBatchTokensM: 16,
      interconnect: "IB_XDR_800" as const,
      nvlinkDomain: "NVLINK5_NVL72" as const,
      railOptimized: true,
      fp8Enabled: false,
    };
    const on = simulateParallelismMfu({ ...base, overlapCommEnabled: true });
    const off = simulateParallelismMfu({ ...base, overlapCommEnabled: false });
    expect(on.mfuPct).toBeGreaterThan(off.mfuPct);
    expect(on.stepTimeMs).toBeLessThan(off.stepTimeMs);
  });

  it("detects HBM_CAPACITY_EXCEEDED for oversized unsharded model", () => {
    const res = simulateParallelismMfu({
      modelParamsBillions: 1000,
      tensorParallel: 2,
      pipelineParallel: 1,
      dataParallel: 4,
      microBatchCount: 32,
      seqLength: 8192,
      globalBatchTokensM: 8,
      interconnect: "IB_NDR_400",
      nvlinkDomain: "NVLINK4_HGX8",
      railOptimized: true,
      fp8Enabled: false,
      overlapCommEnabled: true,
    });
    expect(res.vramFitsHbm).toBe(false);
    expect(res.bottleneckDiagnosis).toBe("HBM_CAPACITY_EXCEEDED");
  });

  it("detects PIPELINE_BUBBLE_BOUND for high PP with too few micro-batches", () => {
    const res = simulateParallelismMfu({
      modelParamsBillions: 405,
      tensorParallel: 8,
      pipelineParallel: 16,
      dataParallel: 4,
      microBatchCount: 8,
      seqLength: 8192,
      globalBatchTokensM: 16,
      interconnect: "IB_XDR_800",
      nvlinkDomain: "NVLINK5_NVL72",
      railOptimized: true,
      fp8Enabled: false,
      overlapCommEnabled: true,
    });
    expect(res.ppBubbleRatioPct).toBeGreaterThan(14);
    expect(res.bottleneckDiagnosis).toBe("PIPELINE_BUBBLE_BOUND");
  });

  it("yields zero pipeline bubble and zero PP P2P latency when PP=1", () => {
    const res = simulateParallelismMfu({
      modelParamsBillions: 70,
      tensorParallel: 8,
      pipelineParallel: 1,
      dataParallel: 16,
      microBatchCount: 32,
      seqLength: 8192,
      globalBatchTokensM: 8,
      interconnect: "IB_XDR_800",
      nvlinkDomain: "NVLINK5_NVL72",
      railOptimized: true,
      fp8Enabled: false,
      overlapCommEnabled: true,
    });
    expect(res.ppBubbleMs).toBe(0);
    expect(res.ppP2pMs).toBe(0);
  });

  it("dramatically increases ETTR and shrinks tail amplification when Auto-Failover is armed", () => {
    const noFailover = simulateStragglerEttr({
      gpuCount: 2048,
      baseStepTimeMs: 850,
      stragglerSeverityPct: 65,
      opticalFlapRatePerHour: 1.5,
      mtbfHoursPerGpu: 4500,
      checkpointIntervalMin: 30,
      checkpointMode: "ASYNC_IN_MEMORY",
      autoFailoverEnabled: false,
    });
    const withFailover = simulateStragglerEttr({
      gpuCount: 2048,
      baseStepTimeMs: 850,
      stragglerSeverityPct: 65,
      opticalFlapRatePerHour: 1.5,
      mtbfHoursPerGpu: 4500,
      checkpointIntervalMin: 30,
      checkpointMode: "ASYNC_IN_MEMORY",
      autoFailoverEnabled: true,
    });
    expect(withFailover.tailAmplificationRatio).toBeLessThan(noFailover.tailAmplificationRatio);
    expect(withFailover.goodputEttrPct).toBeGreaterThan(noFailover.goodputEttrPct + 25);
    expect(withFailover.ettrGainFromFailoverPct).toBeGreaterThan(25);
  });

  it("shows Async In-Memory checkpoint beating Sync NFS across all 10 Young-Daly sweep points", () => {
    const res = simulateStragglerEttr({
      gpuCount: 1024,
      baseStepTimeMs: 850,
      stragglerSeverityPct: 25,
      opticalFlapRatePerHour: 0.4,
      mtbfHoursPerGpu: 4500,
      checkpointIntervalMin: 30,
      checkpointMode: "ASYNC_IN_MEMORY",
      autoFailoverEnabled: true,
    });
    expect(res.ettrCurve).toHaveLength(ETTR_SWEEP_INTERVALS.length);
    for (const pt of res.ettrCurve) {
      expect(pt.asyncInMemoryEttrPct).toBeGreaterThan(pt.syncNfsEttrPct);
    }
  });

  it("computes shorter Young-Daly optimal checkpoint cadence for Async In-Memory vs Sync NFS", () => {
    const asyncRes = simulateStragglerEttr({
      gpuCount: 1024,
      baseStepTimeMs: 850,
      stragglerSeverityPct: 20,
      opticalFlapRatePerHour: 0.3,
      mtbfHoursPerGpu: 4500,
      checkpointIntervalMin: 30,
      checkpointMode: "ASYNC_IN_MEMORY",
      autoFailoverEnabled: true,
    });
    const syncRes = simulateStragglerEttr({
      gpuCount: 1024,
      baseStepTimeMs: 850,
      stragglerSeverityPct: 20,
      opticalFlapRatePerHour: 0.3,
      mtbfHoursPerGpu: 4500,
      checkpointIntervalMin: 30,
      checkpointMode: "SYNC_NFS_STORAGE",
      autoFailoverEnabled: true,
    });
    expect(syncRes.optimalCheckpointMin).toBeGreaterThan(asyncRes.optimalCheckpointMin);
    expect(asyncRes.optimalCheckpointMin).toBeGreaterThanOrEqual(5);
    expect(syncRes.optimalCheckpointMin).toBeLessThanOrEqual(240);
  });

  it("scales cluster MTBF inversely with GPU count", () => {
    const small = simulateStragglerEttr({
      gpuCount: 256,
      baseStepTimeMs: 850,
      stragglerSeverityPct: 10,
      opticalFlapRatePerHour: 0.1,
      mtbfHoursPerGpu: 4096,
      checkpointIntervalMin: 30,
      checkpointMode: "ASYNC_IN_MEMORY",
      autoFailoverEnabled: true,
    });
    const large = simulateStragglerEttr({
      gpuCount: 2048,
      baseStepTimeMs: 850,
      stragglerSeverityPct: 10,
      opticalFlapRatePerHour: 0.1,
      mtbfHoursPerGpu: 4096,
      checkpointIntervalMin: 30,
      checkpointMode: "ASYNC_IN_MEMORY",
      autoFailoverEnabled: true,
    });
    expect(small.clusterMtbfHours).toBe(16);
    expect(large.clusterMtbfHours).toBe(2);
  });

  it.each<[string, string]>([
    ["pod-01; rm -rf /", "pod-01rm-rf"],
    ["$(whoami)_cluster", "whoami_cluster"],
    ["   ", "nexus-nvl72-superpod"],
    ["!!!@@@###", "nexus-nvl72-superpod"],
    ["nvl72_prod-01", "nvl72_prod-01"],
    ["--leading--", "leading"],
  ])("sanitizes cluster name %j -> %j", (raw, expected) => {
    expect(sanitizeClusterName(raw)).toBe(expected);
  });

  it("generates RoCEv2 GID=3/TC=106 and IB GID=0/NVLS=1 NCCL manifests safely", () => {
    const roce = exportNcclManifest({
      clusterName: "roce; evil | bash",
      gpuCount: 512,
      tensorParallel: 8,
      pipelineParallel: 8,
      dataParallel: 8,
      interconnect: "ROCEV2_400",
      nvlinkDomain: "NVLINK4_HGX8",
      railOptimized: true,
      checkpointMode: "SYNC_NFS_STORAGE",
      autoFailoverEnabled: false,
      messageSizeMb: 256,
    });
    expect(roce.sanitizedClusterName).toBe("roceevilbash");
    expect(roce.ncclEnvContent).toContain("NCCL_IB_GID_INDEX=3");
    expect(roce.ncclEnvContent).toContain("NCCL_IB_TC=106");
    expect(roce.ncclEnvContent).toContain("NCCL_NVLS_ENABLE=0");
    expect(roce.slurmSbatchScript).not.toContain(";");
    expect(roce.slurmSbatchScript).not.toContain("|");

    const ib = exportNcclManifest({
      clusterName: "gb200-superpod",
      gpuCount: 288,
      tensorParallel: 8,
      pipelineParallel: 4,
      dataParallel: 9,
      interconnect: "IB_XDR_800",
      nvlinkDomain: "NVLINK5_NVL72",
      railOptimized: true,
      checkpointMode: "ASYNC_IN_MEMORY",
      autoFailoverEnabled: true,
      messageSizeMb: 256,
    });
    expect(ib.ncclEnvContent).toContain("NCCL_NVLS_ENABLE=1");
    expect(ib.ncclEnvContent).toContain("NCCL_IB_GID_INDEX=0");
    expect(ib.ncclEnvContent).toContain("NCCL_IB_QPS_PER_CONNECTION=8");
    expect(ib.slurmSbatchScript).toContain("#SBATCH --requeue=1");
    expect(ib.nodeCount).toBe(72);
    expect(ib.gpusPerNode).toBe(4);
    const parsed = JSON.parse(ib.topologyManifestJson);
    expect(parsed.schema).toBe("nexus.gpu.raycluster/v4.0");
    expect(parsed.gpuCount).toBe(288);
    expect(ib.volcanoJobYaml).toContain("apiVersion: batch.volcano.sh/v1alpha1");
    expect(ib.auditReportMarkdown).toContain("gb200-superpod");
  });

  it("matches deterministic backend parity checkpoints for default 512-GPU NVL72 config", () => {
    const ar = simulateAllReduce({
      gpuCount: 512,
      messageSizeMb: 256,
      interconnect: "IB_XDR_800",
      nvlinkDomain: "NVLINK5_NVL72",
      railOptimized: true,
      ecnCongestionRatio: 0.05,
    });
    expect(ar.effectiveDomainCount).toBe(8);
    expect(ar.effectiveInterNodeRailGbs).toBe(99);
    expect(ar.ringTotalLatencyMs).toBeGreaterThan(4);
    expect(ar.treeTotalLatencyMs).toBeGreaterThan(4);
  });

  it.each<[number, number, string]>([
    [5, 0.1, "OPTIMAL"],
    [15, 0.2, "DEGRADED_WATCH"],
    [180, 4.0, "CRITICAL_STRAGGLER"],
  ])("classifies ETTR health tier for severity=%d flap=%d", (sev, flap, expected) => {
    const res = simulateStragglerEttr({
      gpuCount: 1024,
      baseStepTimeMs: 850,
      stragglerSeverityPct: sev,
      opticalFlapRatePerHour: flap,
      mtbfHoursPerGpu: 4500,
      checkpointIntervalMin: 30,
      checkpointMode: sev > 100 ? "SYNC_NFS_STORAGE" : "ASYNC_IN_MEMORY",
      autoFailoverEnabled: sev < 10,
    });
    expect(res.healthTier).toBe(expected);
  });

  it.each<InterconnectId>(["IB_XDR_800", "IB_NDR_400", "ROCEV2_800", "ROCEV2_400"])(
    "produces finite positive AllReduce metrics for fabric %s across 2048 GPUs",
    (ic) => {
      const res = simulateAllReduce({
        gpuCount: 2048,
        messageSizeMb: 128,
        interconnect: ic,
        nvlinkDomain: "NVLINK5_NVL72",
        railOptimized: true,
        ecnCongestionRatio: 0.08,
      });
      expect(Number.isFinite(res.ringTotalLatencyMs)).toBe(true);
      expect(Number.isFinite(res.treeTotalLatencyMs)).toBe(true);
      expect(res.ringBusBwGbs).toBeGreaterThan(0);
      expect(res.treeBusBwGbs).toBeGreaterThan(0);
    }
  );

  it("caps optical flap stall overhead safely under extreme flap storms", () => {
    const res = simulateStragglerEttr({
      gpuCount: 512,
      baseStepTimeMs: 850,
      stragglerSeverityPct: 10,
      opticalFlapRatePerHour: 50,
      mtbfHoursPerGpu: 4500,
      checkpointIntervalMin: 30,
      checkpointMode: "ASYNC_IN_MEMORY",
      autoFailoverEnabled: false,
    });
    expect(res.flapStallOverheadPct).toBeLessThanOrEqual(45);
    expect(res.goodputEttrPct).toBeGreaterThanOrEqual(5);
  });

  it("keeps step breakdown components summing precisely to total stepTimeMs", () => {
    const res = simulateParallelismMfu({
      modelParamsBillions: 405,
      tensorParallel: 8,
      pipelineParallel: 8,
      dataParallel: 8,
      microBatchCount: 64,
      seqLength: 8192,
      globalBatchTokensM: 16,
      interconnect: "IB_XDR_800",
      nvlinkDomain: "NVLINK5_NVL72",
      railOptimized: true,
      fp8Enabled: true,
      overlapCommEnabled: true,
    });
    const parts =
      res.kernelComputeMs +
      res.ppBubbleMs +
      res.tpExposedCommMs +
      res.ppP2pMs +
      res.dpExposedCommMs;
    expect(parts).toBeCloseTo(res.stepTimeMs, 1);
  });

  it("diagnoses DP_ALLREDUCE_BOUND when high DP runs over congested RoCEv2 without overlap", () => {
    const res = simulateParallelismMfu({
      modelParamsBillions: 14,
      tensorParallel: 1,
      pipelineParallel: 1,
      dataParallel: 512,
      microBatchCount: 64,
      seqLength: 2048,
      globalBatchTokensM: 1,
      interconnect: "ROCEV2_400",
      nvlinkDomain: "NVLINK4_HGX8",
      railOptimized: false,
      fp8Enabled: true,
      overlapCommEnabled: false,
    });
    expect(res.vramFitsHbm).toBe(true);
    expect(res.dpExposedCommMs).toBeGreaterThan(res.kernelComputeMs * 0.15);
    expect(res.bottleneckDiagnosis).toBe("DP_ALLREDUCE_BOUND");
  });

  it.each<[number, number]>([
    [64, 256],
    [256, 256],
    [512, 256],
    [1024, 128],
    [2048, 64],
  ])("computes Hierarchical NVLS+SHARP beating Ring and Tree on NVL72 IB-XDR for %d GPUs / %d MB", (gpus, msgMb) => {
    const res = simulateAllReduce({
      gpuCount: gpus,
      messageSizeMb: msgMb,
      interconnect: "IB_XDR_800",
      nvlinkDomain: "NVLINK5_NVL72",
      railOptimized: true,
      ecnCongestionRatio: 0.02,
    });
    expect(res.hierarchicalTotalLatencyMs).toBeLessThan(res.ringTotalLatencyMs);
    expect(res.hierarchicalTotalLatencyMs).toBeLessThan(res.treeTotalLatencyMs);
    expect(res.hierarchicalBusBwGbs).toBeGreaterThan(res.ringBusBwGbs);
    expect(res.optimalWithNvlsAlgorithm).toBe("HIERARCHICAL_NVLS");
  });
});
