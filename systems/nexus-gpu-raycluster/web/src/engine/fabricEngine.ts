export type InterconnectId = "IB_XDR_800" | "IB_NDR_400" | "ROCEV2_800" | "ROCEV2_400";
export type NvlinkDomainId = "NVLINK5_NVL72" | "NVLINK4_HGX8";
export type CheckpointMode = "ASYNC_IN_MEMORY" | "SYNC_NFS_STORAGE";
export type CollectiveAlgo = "RING" | "DOUBLE_BINARY_TREE";
export type HealthTier = "OPTIMAL" | "DEGRADED_WATCH" | "CRITICAL_STRAGGLER";
export type BottleneckDiagnosis =
  | "TP_SPILLS_OVER_RDMA"
  | "HBM_CAPACITY_EXCEEDED"
  | "PIPELINE_BUBBLE_BOUND"
  | "DP_ALLREDUCE_BOUND"
  | "COMPUTE_OPTIMAL_BALANCED";

export interface InterconnectSpec {
  id: InterconnectId;
  label: string;
  railBandwidthGbs: number;
  hopLatencyUs: number;
  baseCongestionOverhead: number;
  isRoce: boolean;
}

export interface NvlinkDomainSpec {
  id: NvlinkDomainId;
  label: string;
  domainSize: number;
  bidirectionalGbs: number;
  unidirectionalGbs: number;
  intraLatencyUs: number;
  bf16PeakTflops: number;
  hbmCapacityGb: number;
  rackPowerKw: number;
}

export const INTERCONNECT_SPECS: Record<InterconnectId, InterconnectSpec> = {
  IB_XDR_800: {
    id: "IB_XDR_800",
    label: "InfiniBand XDR 800G",
    railBandwidthGbs: 100.0,
    hopLatencyUs: 1.4,
    baseCongestionOverhead: 0.004,
    isRoce: false,
  },
  IB_NDR_400: {
    id: "IB_NDR_400",
    label: "InfiniBand NDR 400G",
    railBandwidthGbs: 50.0,
    hopLatencyUs: 1.8,
    baseCongestionOverhead: 0.008,
    isRoce: false,
  },
  ROCEV2_800: {
    id: "ROCEV2_800",
    label: "RDMA RoCEv2 800GbE",
    railBandwidthGbs: 100.0,
    hopLatencyUs: 2.1,
    baseCongestionOverhead: 0.032,
    isRoce: true,
  },
  ROCEV2_400: {
    id: "ROCEV2_400",
    label: "RDMA RoCEv2 400GbE",
    railBandwidthGbs: 50.0,
    hopLatencyUs: 2.6,
    baseCongestionOverhead: 0.065,
    isRoce: true,
  },
};

export const NVLINK_DOMAIN_SPECS: Record<NvlinkDomainId, NvlinkDomainSpec> = {
  NVLINK5_NVL72: {
    id: "NVLINK5_NVL72",
    label: "NVLink 5.0 NVL72 (1.8 TB/s)",
    domainSize: 72,
    bidirectionalGbs: 1800.0,
    unidirectionalGbs: 900.0,
    intraLatencyUs: 0.38,
    bf16PeakTflops: 2500.0,
    hbmCapacityGb: 192.0,
    rackPowerKw: 120.0,
  },
  NVLINK4_HGX8: {
    id: "NVLINK4_HGX8",
    label: "NVLink 4.0 HGX8 (900 GB/s)",
    domainSize: 8,
    bidirectionalGbs: 900.0,
    unidirectionalGbs: 450.0,
    intraLatencyUs: 0.65,
    bf16PeakTflops: 989.0,
    hbmCapacityGb: 80.0,
    rackPowerKw: 10.2,
  },
};

export const SCALE_SWEEP_GPUS: readonly number[] = [8, 16, 32, 64, 128, 256, 512, 1024, 2048, 4096];
export const ETTR_SWEEP_INTERVALS: readonly number[] = [5, 10, 15, 20, 30, 45, 60, 90, 120, 180];

export interface AllReduceRequest {
  gpuCount: number;
  messageSizeMb: number;
  interconnect: InterconnectId;
  nvlinkDomain: NvlinkDomainId;
  railOptimized: boolean;
  ecnCongestionRatio: number;
}

export interface ScaleSweepPoint {
  gpuCount: number;
  ringLatencyMs: number;
  treeLatencyMs: number;
  ringBusBwGbs: number;
  treeBusBwGbs: number;
  winner: CollectiveAlgo;
}

export interface AllReduceResponse {
  gpuCount: number;
  domainSize: number;
  effectiveDomainCount: number;
  messageSizeMb: number;
  interconnect: InterconnectId;
  nvlinkDomain: NvlinkDomainId;
  railOptimized: boolean;
  nvlinkBidirectionalGbs: number;
  effectiveInterNodeRailGbs: number;
  ringLatencyTermMs: number;
  ringBandwidthTermMs: number;
  ringTotalLatencyMs: number;
  ringAlgoBwGbs: number;
  ringBusBwGbs: number;
  treeLatencyTermMs: number;
  treeBandwidthTermMs: number;
  treeTotalLatencyMs: number;
  treeAlgoBwGbs: number;
  treeBusBwGbs: number;
  recommendedAlgorithm: CollectiveAlgo;
  speedupPct: number;
  scaleCurve: ScaleSweepPoint[];
}

export interface ParallelismMfuRequest {
  modelParamsBillions: number;
  tensorParallel: number;
  pipelineParallel: number;
  dataParallel: number;
  microBatchCount: number;
  seqLength: number;
  globalBatchTokensM: number;
  interconnect: InterconnectId;
  nvlinkDomain: NvlinkDomainId;
  railOptimized: boolean;
  fp8Enabled: boolean;
  overlapCommEnabled: boolean;
}

export interface ParallelismMfuResponse {
  totalGpus: number;
  modelParamsBillions: number;
  tensorParallel: number;
  pipelineParallel: number;
  dataParallel: number;
  gpuPeakTflops: number;
  achievedTflopsPerGpu: number;
  mfuPct: number;
  tokensPerSec: number;
  stepTimeMs: number;
  kernelComputeMs: number;
  ppBubbleMs: number;
  ppBubbleRatioPct: number;
  tpExposedCommMs: number;
  ppP2pMs: number;
  dpExposedCommMs: number;
  commOverheadPct: number;
  tpCrossesNvlinkDomain: boolean;
  vramPerGpuGb: number;
  hbmCapacityGb: number;
  vramFitsHbm: boolean;
  bottleneckDiagnosis: BottleneckDiagnosis;
}

export interface StragglerEttrRequest {
  gpuCount: number;
  baseStepTimeMs: number;
  stragglerSeverityPct: number;
  opticalFlapRatePerHour: number;
  mtbfHoursPerGpu: number;
  checkpointIntervalMin: number;
  checkpointMode: CheckpointMode;
  autoFailoverEnabled: boolean;
}

export interface EttrCurvePoint {
  checkpointIntervalMin: number;
  asyncInMemoryEttrPct: number;
  syncNfsEttrPct: number;
}

export interface StragglerEttrResponse {
  gpuCount: number;
  baseStepTimeMs: number;
  effectiveStepTimeMs: number;
  effectiveStragglerPenaltyPct: number;
  flapStallOverheadPct: number;
  tailAmplificationRatio: number;
  clusterMtbfHours: number;
  checkpointIntervalMin: number;
  optimalCheckpointMin: number;
  ckptWriteStallMin: number;
  recoveryDowntimeMin: number;
  wastedRollbackMin: number;
  rawAvailabilityPct: number;
  goodputEttrPct: number;
  baselineNoFailoverEttrPct: number;
  ettrGainFromFailoverPct: number;
  checkpointMode: CheckpointMode;
  autoFailoverEnabled: boolean;
  healthTier: HealthTier;
  ettrCurve: EttrCurvePoint[];
}

export interface ExportNcclRequest {
  clusterName: string;
  gpuCount: number;
  tensorParallel: number;
  pipelineParallel: number;
  dataParallel: number;
  interconnect: InterconnectId;
  nvlinkDomain: NvlinkDomainId;
  railOptimized: boolean;
  checkpointMode: CheckpointMode;
  autoFailoverEnabled: boolean;
  messageSizeMb: number;
}

export interface ExportNcclResponse {
  sanitizedClusterName: string;
  recommendedNcclAlgo: CollectiveAlgo;
  ncclEnvContent: string;
  slurmSbatchScript: string;
  topologyManifestJson: string;
  nodeCount: number;
  gpusPerNode: number;
}

function roundTo(val: number, digits: number): number {
  const factor = Math.pow(10, digits);
  return Math.round((val + Number.EPSILON) * factor) / factor;
}

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

interface AllReduceCoreMetrics {
  effectiveDomainCount: number;
  effInterGbs: number;
  ringLatencyTermMs: number;
  ringBandwidthTermMs: number;
  ringTotalLatencyMs: number;
  ringAlgoBwGbs: number;
  ringBusBwGbs: number;
  treeLatencyTermMs: number;
  treeBandwidthTermMs: number;
  treeTotalLatencyMs: number;
  treeAlgoBwGbs: number;
  treeBusBwGbs: number;
  recommendedAlgorithm: CollectiveAlgo;
  speedupPct: number;
}

function computeAllReduceCore(
  gpuCount: number,
  messageSizeMb: number,
  ic: InterconnectSpec,
  nv: NvlinkDomainSpec,
  railOptimized: boolean,
  ecnCongestionRatio: number
): AllReduceCoreMetrics {
  const safeGpus = Math.max(2, Math.floor(gpuCount));
  const safeMsgMb = Math.max(0.25, messageSizeMb);
  const safeEcn = clamp(ecnCongestionRatio, 0, 0.5);

  const effectiveDomainCount = Math.max(1, Math.ceil(safeGpus / nv.domainSize));
  const localGroupSize = Math.min(safeGpus, nv.domainSize);

  const congestionPenalty = ic.isRoce
    ? ic.baseCongestionOverhead + safeEcn * 0.65
    : ic.baseCongestionOverhead + safeEcn * 0.12;

  const congestionFactor = Math.max(0.25, 1.0 - congestionPenalty);
  const railFactor = railOptimized ? 1.0 : 0.78;
  const effInterGbs = Math.max(4.0, ic.railBandwidthGbs * congestionFactor * railFactor);
  const effAlphaInterUs =
    ic.hopLatencyUs *
    (railOptimized ? 1.0 : 1.35) *
    (1.0 + safeEcn * (ic.isRoce ? 1.8 : 0.35));

  const msgGb = safeMsgMb / 1024.0;
  const ringFactor = (2.0 * (safeGpus - 1.0)) / safeGpus;
  const nvEffGbs = nv.unidirectionalGbs * 0.92;

  let ringLatencyTermMs: number;
  let ringBandwidthTermMs: number;
  let treeLatencyTermMs: number;
  let treeBandwidthTermMs: number;

  if (effectiveDomainCount === 1) {
    const localFactor = (2.0 * (localGroupSize - 1.0)) / localGroupSize;
    const intraBwMs = ((localFactor * msgGb) / nvEffGbs) * 1000.0;
    ringLatencyTermMs = (2.0 * (localGroupSize - 1.0) * nv.intraLatencyUs) / 1000.0;
    ringBandwidthTermMs = intraBwMs;

    const treeLocalDepth = Math.ceil(Math.log2(Math.max(2, localGroupSize)));
    treeLatencyTermMs = (2.0 * treeLocalDepth * nv.intraLatencyUs * 1.15) / 1000.0;
    treeBandwidthTermMs = intraBwMs * 1.04;
  } else {
    const interFactor = (2.0 * (effectiveDomainCount - 1.0)) / effectiveDomainCount;
    const localDepth = Math.ceil(Math.log2(Math.max(2, localGroupSize)));
    const interTreeDepth = Math.ceil(Math.log2(effectiveDomainCount));

    ringLatencyTermMs =
      (2.0 * (effectiveDomainCount - 1.0) * effAlphaInterUs +
        2.0 * (localGroupSize - 1.0) * nv.intraLatencyUs) /
      1000.0;
    ringBandwidthTermMs =
      ((interFactor * msgGb) / effInterGbs + (msgGb / nvEffGbs) * 0.5) * 1000.0;

    treeLatencyTermMs =
      (2.0 * interTreeDepth * effAlphaInterUs * 1.18 +
        2.0 * localDepth * nv.intraLatencyUs) /
      1000.0;
    treeBandwidthTermMs =
      ((interFactor * msgGb) / (effInterGbs * 0.96) + (msgGb / nvEffGbs) * 0.52) * 1000.0;
  }

  const ringTotalLatencyMs = Math.max(0.0001, ringLatencyTermMs + ringBandwidthTermMs);
  const treeTotalLatencyMs = Math.max(0.0001, treeLatencyTermMs + treeBandwidthTermMs);

  const ringAlgoBwGbs = msgGb / (ringTotalLatencyMs / 1000.0);
  const ringBusBwGbs = ringFactor * ringAlgoBwGbs;
  const treeAlgoBwGbs = msgGb / (treeTotalLatencyMs / 1000.0);
  const treeBusBwGbs = ringFactor * treeAlgoBwGbs;

  const recommendedAlgorithm: CollectiveAlgo =
    treeTotalLatencyMs < ringTotalLatencyMs ? "DOUBLE_BINARY_TREE" : "RING";
  const slower = Math.max(ringTotalLatencyMs, treeTotalLatencyMs);
  const faster = Math.min(ringTotalLatencyMs, treeTotalLatencyMs);
  const speedupPct = ((slower - faster) / slower) * 100.0;

  return {
    effectiveDomainCount,
    effInterGbs,
    ringLatencyTermMs,
    ringBandwidthTermMs,
    ringTotalLatencyMs,
    ringAlgoBwGbs,
    ringBusBwGbs,
    treeLatencyTermMs,
    treeBandwidthTermMs,
    treeTotalLatencyMs,
    treeAlgoBwGbs,
    treeBusBwGbs,
    recommendedAlgorithm,
    speedupPct,
  };
}

export function simulateAllReduce(req: AllReduceRequest): AllReduceResponse {
  const ic = INTERCONNECT_SPECS[req.interconnect];
  const nv = NVLINK_DOMAIN_SPECS[req.nvlinkDomain];

  const single = computeAllReduceCore(
    req.gpuCount,
    req.messageSizeMb,
    ic,
    nv,
    req.railOptimized,
    req.ecnCongestionRatio
  );

  const scaleCurve: ScaleSweepPoint[] = SCALE_SWEEP_GPUS.map((gpus) => {
    const pt = computeAllReduceCore(
      gpus,
      req.messageSizeMb,
      ic,
      nv,
      req.railOptimized,
      req.ecnCongestionRatio
    );
    return {
      gpuCount: gpus,
      ringLatencyMs: roundTo(pt.ringTotalLatencyMs, 4),
      treeLatencyMs: roundTo(pt.treeTotalLatencyMs, 4),
      ringBusBwGbs: roundTo(pt.ringBusBwGbs, 2),
      treeBusBwGbs: roundTo(pt.treeBusBwGbs, 2),
      winner: pt.recommendedAlgorithm,
    };
  });

  return {
    gpuCount: req.gpuCount,
    domainSize: nv.domainSize,
    effectiveDomainCount: single.effectiveDomainCount,
    messageSizeMb: roundTo(req.messageSizeMb, 3),
    interconnect: ic.id,
    nvlinkDomain: nv.id,
    railOptimized: req.railOptimized,
    nvlinkBidirectionalGbs: roundTo(nv.bidirectionalGbs, 2),
    effectiveInterNodeRailGbs: roundTo(single.effInterGbs, 2),
    ringLatencyTermMs: roundTo(single.ringLatencyTermMs, 4),
    ringBandwidthTermMs: roundTo(single.ringBandwidthTermMs, 4),
    ringTotalLatencyMs: roundTo(single.ringTotalLatencyMs, 4),
    ringAlgoBwGbs: roundTo(single.ringAlgoBwGbs, 2),
    ringBusBwGbs: roundTo(single.ringBusBwGbs, 2),
    treeLatencyTermMs: roundTo(single.treeLatencyTermMs, 4),
    treeBandwidthTermMs: roundTo(single.treeBandwidthTermMs, 4),
    treeTotalLatencyMs: roundTo(single.treeTotalLatencyMs, 4),
    treeAlgoBwGbs: roundTo(single.treeAlgoBwGbs, 2),
    treeBusBwGbs: roundTo(single.treeBusBwGbs, 2),
    recommendedAlgorithm: single.recommendedAlgorithm,
    speedupPct: roundTo(single.speedupPct, 2),
    scaleCurve,
  };
}

export function simulateParallelismMfu(req: ParallelismMfuRequest): ParallelismMfuResponse {
  const ic = INTERCONNECT_SPECS[req.interconnect];
  const nv = NVLINK_DOMAIN_SPECS[req.nvlinkDomain];

  const tp = Math.max(1, Math.floor(req.tensorParallel));
  const pp = Math.max(1, Math.floor(req.pipelineParallel));
  const dp = Math.max(1, Math.floor(req.dataParallel));
  const totalGpus = tp * pp * dp;
  const gpuPeakTflops = nv.bf16PeakTflops * (req.fp8Enabled ? 1.65 : 1.0);

  const flopsPerStep =
    6.0 *
    req.modelParamsBillions *
    1e9 *
    (req.globalBatchTokensM * 1e6) *
    (1.0 + 0.000012 * req.seqLength);
  const idealComputeMs = (flopsPerStep / (totalGpus * gpuPeakTflops * 1e12)) * 1000.0;
  const kernelComputeMs = idealComputeMs / 0.78;

  const ppBubbleRatio =
    pp > 1 ? (pp - 1.0) / (pp - 1.0 + req.microBatchCount * 1.5) : 0.0;
  const ppBubbleMs = kernelComputeMs * ppBubbleRatio;

  const congestionFactor = Math.max(0.25, 1.0 - ic.baseCongestionOverhead);
  const effInterGbs = Math.max(
    4.0,
    ic.railBandwidthGbs * congestionFactor * (req.railOptimized ? 1.0 : 0.78)
  );

  const tpCrossesNvlinkDomain = tp > nv.domainSize;
  const tpBwGbs = tpCrossesNvlinkDomain ? effInterGbs * 0.9 : nv.unidirectionalGbs * 0.88;
  const tpVolumeGb =
    req.modelParamsBillions *
    0.042 *
    (req.seqLength / 8192.0) *
    (req.fp8Enabled ? 0.55 : 1.0);
  const tpRawCommMs =
    tp > 1 ? (((2.0 * (tp - 1.0)) / tp) * tpVolumeGb / tpBwGbs) * 1000.0 : 0.0;
  const tpExposedCommMs = tpRawCommMs * (req.overlapCommEnabled ? 0.55 : 1.0);

  const ppP2pMs =
    pp > 1
      ? ((req.modelParamsBillions *
          0.006 *
          (req.seqLength / 8192.0) *
          (req.fp8Enabled ? 0.55 : 1.0)) /
          effInterGbs) *
        1000.0 *
        (req.overlapCommEnabled ? 0.35 : 1.0)
      : 0.0;

  let dpExposedCommMs = 0.0;
  if (dp > 1) {
    const dpPayloadGb = (2.0 * req.modelParamsBillions) / (tp * pp);
    const dpPayloadMb = Math.max(1.0, dpPayloadGb * 1024.0);
    const dpAllReduce = computeAllReduceCore(dp, dpPayloadMb, ic, nv, req.railOptimized, 0.03);
    const dpRawCommMs = Math.min(dpAllReduce.ringTotalLatencyMs, dpAllReduce.treeTotalLatencyMs);
    dpExposedCommMs = dpRawCommMs * (req.overlapCommEnabled ? 0.28 : 1.0);
  }

  const stepTimeMs = kernelComputeMs + ppBubbleMs + tpExposedCommMs + ppP2pMs + dpExposedCommMs;
  const achievedTflopsPerGpu = flopsPerStep / (stepTimeMs / 1000.0) / (totalGpus * 1e12);
  const mfuPct = clamp((achievedTflopsPerGpu / gpuPeakTflops) * 100.0, 1.0, 95.0);
  const tokensPerSec = (req.globalBatchTokensM * 1e6) / (stepTimeMs / 1000.0);
  const commOverheadPct =
    ((ppBubbleMs + tpExposedCommMs + ppP2pMs + dpExposedCommMs) / stepTimeMs) * 100.0;

  const paramsPerRankB = req.modelParamsBillions / (tp * pp);
  const weightsAndGradsGb = paramsPerRankB * (req.fp8Enabled ? 3.0 : 4.0);
  const optimizerShardedGb = (paramsPerRankB * 12.0) / Math.max(1, dp);
  const activationsGb = Math.max(
    4.0,
    ((req.seqLength / 8192.0) * (req.modelParamsBillions / 40.0)) / Math.max(1, tp)
  );
  const vramPerGpuGb = weightsAndGradsGb + optimizerShardedGb + activationsGb;
  const vramFitsHbm = vramPerGpuGb <= nv.hbmCapacityGb;

  let bottleneckDiagnosis: BottleneckDiagnosis;
  if (tpCrossesNvlinkDomain) {
    bottleneckDiagnosis = "TP_SPILLS_OVER_RDMA";
  } else if (!vramFitsHbm) {
    bottleneckDiagnosis = "HBM_CAPACITY_EXCEEDED";
  } else if (ppBubbleRatio > 0.14) {
    bottleneckDiagnosis = "PIPELINE_BUBBLE_BOUND";
  } else if (
    dpExposedCommMs > tpExposedCommMs &&
    dpExposedCommMs > ppBubbleMs &&
    dpExposedCommMs > kernelComputeMs * 0.15
  ) {
    bottleneckDiagnosis = "DP_ALLREDUCE_BOUND";
  } else {
    bottleneckDiagnosis = "COMPUTE_OPTIMAL_BALANCED";
  }

  return {
    totalGpus,
    modelParamsBillions: roundTo(req.modelParamsBillions, 2),
    tensorParallel: tp,
    pipelineParallel: pp,
    dataParallel: dp,
    gpuPeakTflops: roundTo(gpuPeakTflops, 1),
    achievedTflopsPerGpu: roundTo(achievedTflopsPerGpu, 1),
    mfuPct: roundTo(mfuPct, 2),
    tokensPerSec: roundTo(tokensPerSec, 1),
    stepTimeMs: roundTo(stepTimeMs, 2),
    kernelComputeMs: roundTo(kernelComputeMs, 2),
    ppBubbleMs: roundTo(ppBubbleMs, 2),
    ppBubbleRatioPct: roundTo(ppBubbleRatio * 100.0, 2),
    tpExposedCommMs: roundTo(tpExposedCommMs, 2),
    ppP2pMs: roundTo(ppP2pMs, 2),
    dpExposedCommMs: roundTo(dpExposedCommMs, 2),
    commOverheadPct: roundTo(commOverheadPct, 2),
    tpCrossesNvlinkDomain,
    vramPerGpuGb: roundTo(vramPerGpuGb, 2),
    hbmCapacityGb: roundTo(nv.hbmCapacityGb, 1),
    vramFitsHbm,
    bottleneckDiagnosis,
  };
}

interface EttrCoreMetrics {
  effectiveStepTimeMs: number;
  effectiveStragglerPenaltyPct: number;
  flapStallOverheadPct: number;
  tailAmplificationRatio: number;
  clusterMtbfHours: number;
  optimalCheckpointMin: number;
  ckptWriteStallMin: number;
  recoveryDowntimeMin: number;
  wastedRollbackMin: number;
  rawAvailabilityPct: number;
  goodputEttrPct: number;
}

function computeEttrCore(
  gpuCount: number,
  baseStepTimeMs: number,
  stragglerSeverityPct: number,
  opticalFlapRatePerHour: number,
  mtbfHoursPerGpu: number,
  checkpointIntervalMin: number,
  isAsyncInMemory: boolean,
  autoFailoverEnabled: boolean
): EttrCoreMetrics {
  const safeGpus = Math.max(8, Math.floor(gpuCount));
  const safeBaseMs = Math.max(10, baseStepTimeMs);
  const safeSeverity = Math.max(0, stragglerSeverityPct);
  const safeFlaps = Math.max(0, opticalFlapRatePerHour);
  const safeMtbf = Math.max(100, mtbfHoursPerGpu);
  const safeCkptMin = clamp(checkpointIntervalMin, 2, 360);

  const scaleJitter = 1.0 + 0.08 * Math.log2(Math.max(2.0, safeGpus / 8.0));
  const rawStragglerPenalty = safeSeverity * scaleJitter;
  const rawFlapOverhead = Math.min(45.0, safeFlaps * 1.85);

  const effectiveStragglerPenaltyPct = autoFailoverEnabled
    ? rawStragglerPenalty * 0.08
    : rawStragglerPenalty;
  const flapStallOverheadPct = autoFailoverEnabled
    ? rawFlapOverhead * 0.2
    : rawFlapOverhead;

  const effectiveStepTimeMs =
    safeBaseMs *
    (1.0 + effectiveStragglerPenaltyPct / 100.0) *
    (1.0 + flapStallOverheadPct / 100.0);
  const tailAmplificationRatio = effectiveStepTimeMs / safeBaseMs;

  const clusterMtbfHours = Math.max(0.25, safeMtbf / safeGpus);
  const clusterMtbfMin = clusterMtbfHours * 60.0;

  const ckptWriteStallMin = isAsyncInMemory ? 0.12 : 4.8;
  let recoveryDowntimeMin: number;
  if (isAsyncInMemory && autoFailoverEnabled) {
    recoveryDowntimeMin = 1.8;
  } else if (isAsyncInMemory) {
    recoveryDowntimeMin = 6.5;
  } else if (autoFailoverEnabled) {
    recoveryDowntimeMin = 11.5;
  } else {
    recoveryDowntimeMin = 22.0;
  }

  const wastedRollbackMin = 0.5 * safeCkptMin;
  const numCkpts = clusterMtbfMin / safeCkptMin;
  const ckptStallTotalMin = numCkpts * ckptWriteStallMin;

  const rawAvailability = clamp(
    (clusterMtbfMin - wastedRollbackMin - ckptStallTotalMin) /
      (clusterMtbfMin + recoveryDowntimeMin),
    0.05,
    0.998
  );

  const goodputEttrPct = clamp((rawAvailability / tailAmplificationRatio) * 100.0, 5.0, 99.5);
  const optimalCheckpointMin = clamp(Math.sqrt(2.0 * ckptWriteStallMin * clusterMtbfMin), 5.0, 240.0);

  return {
    effectiveStepTimeMs,
    effectiveStragglerPenaltyPct,
    flapStallOverheadPct,
    tailAmplificationRatio,
    clusterMtbfHours,
    optimalCheckpointMin,
    ckptWriteStallMin,
    recoveryDowntimeMin,
    wastedRollbackMin,
    rawAvailabilityPct: rawAvailability * 100.0,
    goodputEttrPct,
  };
}

export function simulateStragglerEttr(req: StragglerEttrRequest): StragglerEttrResponse {
  const isAsync = req.checkpointMode === "ASYNC_IN_MEMORY";

  const current = computeEttrCore(
    req.gpuCount,
    req.baseStepTimeMs,
    req.stragglerSeverityPct,
    req.opticalFlapRatePerHour,
    req.mtbfHoursPerGpu,
    req.checkpointIntervalMin,
    isAsync,
    req.autoFailoverEnabled
  );

  const baseline = computeEttrCore(
    req.gpuCount,
    req.baseStepTimeMs,
    req.stragglerSeverityPct,
    req.opticalFlapRatePerHour,
    req.mtbfHoursPerGpu,
    req.checkpointIntervalMin,
    isAsync,
    false
  );

  const ettrCurve: EttrCurvePoint[] = ETTR_SWEEP_INTERVALS.map((interval) => {
    const asyncPt = computeEttrCore(
      req.gpuCount,
      req.baseStepTimeMs,
      req.stragglerSeverityPct,
      req.opticalFlapRatePerHour,
      req.mtbfHoursPerGpu,
      interval,
      true,
      req.autoFailoverEnabled
    );
    const syncPt = computeEttrCore(
      req.gpuCount,
      req.baseStepTimeMs,
      req.stragglerSeverityPct,
      req.opticalFlapRatePerHour,
      req.mtbfHoursPerGpu,
      interval,
      false,
      req.autoFailoverEnabled
    );
    return {
      checkpointIntervalMin: interval,
      asyncInMemoryEttrPct: roundTo(asyncPt.goodputEttrPct, 2),
      syncNfsEttrPct: roundTo(syncPt.goodputEttrPct, 2),
    };
  });

  const healthTier: HealthTier =
    current.goodputEttrPct >= 88.0
      ? "OPTIMAL"
      : current.goodputEttrPct >= 70.0
        ? "DEGRADED_WATCH"
        : "CRITICAL_STRAGGLER";

  return {
    gpuCount: req.gpuCount,
    baseStepTimeMs: roundTo(req.baseStepTimeMs, 2),
    effectiveStepTimeMs: roundTo(current.effectiveStepTimeMs, 2),
    effectiveStragglerPenaltyPct: roundTo(current.effectiveStragglerPenaltyPct, 2),
    flapStallOverheadPct: roundTo(current.flapStallOverheadPct, 2),
    tailAmplificationRatio: roundTo(current.tailAmplificationRatio, 4),
    clusterMtbfHours: roundTo(current.clusterMtbfHours, 2),
    checkpointIntervalMin: roundTo(req.checkpointIntervalMin, 1),
    optimalCheckpointMin: roundTo(current.optimalCheckpointMin, 1),
    ckptWriteStallMin: roundTo(current.ckptWriteStallMin, 2),
    recoveryDowntimeMin: roundTo(current.recoveryDowntimeMin, 2),
    wastedRollbackMin: roundTo(current.wastedRollbackMin, 2),
    rawAvailabilityPct: roundTo(current.rawAvailabilityPct, 2),
    goodputEttrPct: roundTo(current.goodputEttrPct, 2),
    baselineNoFailoverEttrPct: roundTo(baseline.goodputEttrPct, 2),
    ettrGainFromFailoverPct: roundTo(current.goodputEttrPct - baseline.goodputEttrPct, 2),
    checkpointMode: req.checkpointMode,
    autoFailoverEnabled: req.autoFailoverEnabled,
    healthTier,
    ettrCurve,
  };
}

export function sanitizeClusterName(raw: string): string {
  const cleaned = raw
    .replace(/[^A-Za-z0-9_-]/g, "")
    .slice(0, 48)
    .replace(/^[-_]+|[-_]+$/g, "");
  return cleaned.length > 0 ? cleaned : "nexus-nvl72-superpod";
}

export function exportNcclManifest(req: ExportNcclRequest): ExportNcclResponse {
  const ic = INTERCONNECT_SPECS[req.interconnect];
  const nv = NVLINK_DOMAIN_SPECS[req.nvlinkDomain];
  const safeName = sanitizeClusterName(req.clusterName);

  const sim = simulateAllReduce({
    gpuCount: req.gpuCount,
    messageSizeMb: req.messageSizeMb,
    interconnect: req.interconnect,
    nvlinkDomain: req.nvlinkDomain,
    railOptimized: req.railOptimized,
    ecnCongestionRatio: ic.isRoce ? 0.05 : 0.01,
  });

  const ncclAlgo = sim.recommendedAlgorithm === "DOUBLE_BINARY_TREE" ? "Tree" : "Ring";
  const gpusPerNode = nv.domainSize === 72 ? 4 : 8;
  const nodeCount = Math.max(1, Math.ceil(req.gpuCount / gpusPerNode));
  const isAsync = req.checkpointMode === "ASYNC_IN_MEMORY";

  const ncclEnvContent = [
    "# Nexus GPU RayCluster v3.0 — Production NCCL 2.21+ Fabric Profile",
    `# Cluster: ${safeName} | GPUs: ${req.gpuCount} | Fabric: ${ic.id} | Domain: ${nv.id}`,
    `export NCCL_ALGO=${ncclAlgo}`,
    "export NCCL_PROTO=Simple",
    `export NCCL_NVLS_ENABLE=${nv.domainSize === 72 ? 1 : 0}`,
    "export NCCL_IB_DISABLE=0",
    `export NCCL_IB_GID_INDEX=${ic.isRoce ? 3 : 0}`,
    `export NCCL_IB_TC=${ic.isRoce ? 106 : 0}`,
    `export NCCL_IB_SL=${ic.isRoce ? 3 : 0}`,
    `export NCCL_IB_QPS_PER_CONNECTION=${ic.railBandwidthGbs >= 100.0 ? 8 : 4}`,
    `export NCCL_CROSS_NIC=${req.railOptimized ? 0 : 1}`,
    "export NCCL_NET_GDR_LEVEL=SYS",
    "export NCCL_ASYNC_ERROR_HANDLING=1",
    `export TORCH_NCCL_HEARTBEAT_TIMEOUT_SEC=${req.autoFailoverEnabled ? 45 : 300}`,
    `export NEXUS_CKPT_MODE=${isAsync ? "ASYNC_IN_MEMORY" : "SYNC_NFS_STORAGE"}`,
    "",
  ].join("\n");

  const slurmSbatchScript = [
    "#!/usr/bin/env bash",
    `#SBATCH --job-name=${safeName}`,
    `#SBATCH --nodes=${nodeCount}`,
    `#SBATCH --ntasks-per-node=${gpusPerNode}`,
    `#SBATCH --gpus-per-node=${gpusPerNode}`,
    "#SBATCH --exclusive",
    "#SBATCH --switches=1@00:15:00",
    `#SBATCH --requeue=${req.autoFailoverEnabled ? "1" : "0"}`,
    "",
    "set -euo pipefail",
    "source ./nccl.env",
    "",
    "srun --kill-on-bad-exit=1 \\",
    "  torchrun \\",
    `    --nnodes=${nodeCount} \\`,
    `    --nproc_per_node=${gpusPerNode} \\`,
    "    --rdzv_backend=c10d \\",
    "    train_megatron_ray.py \\",
    `    --tensor-model-parallel-size=${req.tensorParallel} \\`,
    `    --pipeline-model-parallel-size=${req.pipelineParallel} \\`,
    `    --data-parallel-size=${req.dataParallel} \\`,
    `    --checkpoint-backend=${isAsync ? "async-dram-nvme" : "sync-nfs"} \\`,
    `    --straggler-auto-drain=${req.autoFailoverEnabled ? "true" : "false"}`,
    "",
  ].join("\n");

  const manifestObj = {
    schema: "nexus.gpu.raycluster/v3.0",
    clusterName: safeName,
    gpuCount: req.gpuCount,
    nodeCount,
    gpusPerNode,
    parallelism: {
      tp: req.tensorParallel,
      pp: req.pipelineParallel,
      dp: req.dataParallel,
    },
    fabric: {
      interconnect: ic.id,
      nvlinkDomain: nv.id,
      railOptimized: req.railOptimized,
      recommendedCollective: sim.recommendedAlgorithm,
      projectedBusBwGbs:
        sim.recommendedAlgorithm === "DOUBLE_BINARY_TREE" ? sim.treeBusBwGbs : sim.ringBusBwGbs,
    },
    resilience: {
      checkpointMode: isAsync ? "ASYNC_IN_MEMORY" : "SYNC_NFS_STORAGE",
      autoFailoverEnabled: req.autoFailoverEnabled,
    },
  };

  return {
    sanitizedClusterName: safeName,
    recommendedNcclAlgo: sim.recommendedAlgorithm,
    ncclEnvContent,
    slurmSbatchScript,
    topologyManifestJson: JSON.stringify(manifestObj, null, 2),
    nodeCount,
    gpusPerNode,
  };
}
