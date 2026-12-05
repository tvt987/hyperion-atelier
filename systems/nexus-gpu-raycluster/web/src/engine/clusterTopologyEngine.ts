import {
  roundTo,
  simulateAllReduce,
  type AllReduceResponse,
  type ExtendedCollectiveAlgo,
  type InterconnectId,
  type NvlinkDomainId,
  type ParallelismMfuResponse,
} from "./fabricEngine";

export type BladeFaultType =
  | "NONE"
  | "THERMAL_THROTTLE_89C"
  | "OPTIC_LINK_FLAP"
  | "HBM_ECC_XID79";

export type OpticLinkStatus = "NOMINAL" | "FLAPPING" | "DRAINED_BYPASS";

export interface GpuBladeTelemetry {
  id: string;
  rackIndex: number; // 0..3
  bladeIndex: number; // 0..17 (18 compute trays per NVL72 rack -> 72 total)
  globalIndex: number; // 0..71
  rackLabel: string;
  bladeLabel: string;
  junctionTempC: number;
  coolantInletC: number;
  coolantDeltaTC: number;
  hbmUsedGb: number;
  hbmCapacityGb: number;
  nvlinkLanesActive: number; // max 18 NVLink 5.0 lanes = 1800 GB/s bi-dir
  nvlinkBandwidthGbs: number;
  powerWatts: number;
  fault: BladeFaultType;
  isHotSpare: boolean;
  isDrained: boolean;
  slowdownPct: number;
}

export interface OpticLinkTelemetry {
  id: string;
  label: string;
  fromRack: number;
  toRack: number;
  spineIndex: number; // 0 or 1
  lineRateGbs: number;
  effectiveGbs: number;
  berExponent: number; // e.g., -15 healthy vs -7 flapping
  status: OpticLinkStatus;
  flapCount: number;
}

export interface RackSummaryTelemetry {
  rackIndex: number;
  rackId: string;
  maxTempC: number;
  avgTempC: number;
  totalPowerKw: number;
  coolantFlowLpm: number;
  activeFaults: number;
  drainedBlades: number;
  status: "OPTIMAL" | "WARNING" | "CRITICAL" | "DRAINED";
}

export interface NcclFlameSpan {
  id: string;
  rackIndex: number;
  laneLabel: string;
  phase: "COMPUTE" | "TP_NVLINK" | "PP_BUBBLE" | "DP_COLLECTIVE" | "BARRIER_STALL" | "FAILOVER_DRAIN";
  startMs: number;
  durationMs: number;
  label: string;
  colorHex: string;
}

export interface ReplayEventMarker {
  step: number;
  targetId: string;
  fault: BladeFaultType;
  severity: "INFO" | "WARN" | "CRITICAL" | "RECOVERY";
  summary: string;
}

export interface StepReplayRequest {
  seed: number;
  step: number; // 0..1000
  baseStepTimeMs: number;
  checkpointIntervalSteps: number;
  autoFailoverEnabled: boolean;
  collectiveAlgo: ExtendedCollectiveAlgo;
  interconnect: InterconnectId;
  nvlinkDomain: NvlinkDomainId;
  injectedFaults: Record<string, BladeFaultType>;
  injectedLinkFlaps: Record<string, boolean>;
}

export interface StepReplaySnapshot {
  seed: number;
  step: number;
  effectiveStepTimeMs: number;
  barrierStallMs: number;
  activeFaultCount: number;
  activeFlapLinkCount: number;
  effectiveStragglerSeverityPct: number;
  effectiveFlapRatePerHour: number;
  lastCheckpointStep: number;
  rollbackStepsLost: number;
  hotSpareActive: boolean;
  maxJunctionTempC: number;
  avgJunctionTempC: number;
  totalClusterPowerKw: number;
  blades: GpuBladeTelemetry[];
  racks: RackSummaryTelemetry[];
  opticLinks: OpticLinkTelemetry[];
  events: ReplayEventMarker[];
}

export const RACK_COUNT = 4;
export const BLADES_PER_RACK = 18;
export const TOTAL_BLADES = RACK_COUNT * BLADES_PER_RACK; // 72 GPU compute trays
export const HOT_SPARE_BLADE_ID = "R3-B03";
export const DEFAULT_STRAGGLER_BLADE_ID = "R2-B11";

/**
 * Deterministic 32-bit LCG (exact arithmetic parity with C# uint implementation).
 */
export function seededUnitFloat(seed: number, index: number): number {
  let state = (Math.imul((seed | 0) ^ 0x9e3779b9, 1664525) + Math.imul((index | 0) + 1, 1013904223)) >>> 0;
  state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
  return (state >>> 8) / 16777216.0;
}

export function formatBladeId(rackIndex: number, bladeIndex: number): string {
  const b = String(bladeIndex).padStart(2, "0");
  return `R${rackIndex}-B${b}`;
}

export function formatOpticLinkId(index: number): string {
  return `OPTIC-0${index}`;
}

/**
 * Deterministic timeline of scheduled hardware events across Step 0..1000
 * derived strictly from the training seed.
 */
export function buildScheduledReplayEvents(seed: number): ReplayEventMarker[] {
  const s = Math.abs(Math.floor(seed)) || 42;
  const thermalStep = 140 + Math.floor(seededUnitFloat(s, 1) * 90); // ~140..230
  const flapStep = 390 + Math.floor(seededUnitFloat(s, 2) * 110); // ~390..500
  const xidStep = 660 + Math.floor(seededUnitFloat(s, 3) * 130); // ~660..790
  const recoverStep = Math.min(960, xidStep + 75);

  const thermalRack = 2;
  const thermalBlade = 9 + Math.floor(seededUnitFloat(s, 4) * 5); // R2-B09..13
  const xidRack = 1;
  const xidBlade = 4 + Math.floor(seededUnitFloat(s, 5) * 6); // R1-B04..09
  const flapLinkIdx = Math.floor(seededUnitFloat(s, 6) * 4) % 4;

  return [
    {
      step: 0,
      targetId: "CLUSTER",
      fault: "NONE",
      severity: "INFO",
      summary: `Seed #${s} Training Run Initialized (72 NVL72 Trays Online)`,
    },
    {
      step: thermalStep,
      targetId: formatBladeId(thermalRack, thermalBlade),
      fault: "THERMAL_THROTTLE_89C",
      severity: "WARN",
      summary: `${formatBladeId(thermalRack, thermalBlade)} Coolant Micro-Foul -> 89.4 C Thermal Throttle`,
    },
    {
      step: flapStep,
      targetId: formatOpticLinkId(flapLinkIdx),
      fault: "OPTIC_LINK_FLAP",
      severity: "WARN",
      summary: `${formatOpticLinkId(flapLinkIdx)} InfiniBand XDR OSFP Transceiver Flap`,
    },
    {
      step: xidStep,
      targetId: formatBladeId(xidRack, xidBlade),
      fault: "HBM_ECC_XID79",
      severity: "CRITICAL",
      summary: `${formatBladeId(xidRack, xidBlade)} Uncorrectable HBM3e ECC XID-79 Fault`,
    },
    {
      step: recoverStep,
      targetId: HOT_SPARE_BLADE_ID,
      fault: "NONE",
      severity: "RECOVERY",
      summary: `Checkpoint Restored & Hot-Spare ${HOT_SPARE_BLADE_ID} Re-Joined Mesh`,
    },
  ];
}

export function evaluateStepReplay(req: StepReplayRequest): StepReplaySnapshot {
  const safeStep = Math.max(0, Math.min(1000, Math.floor(req.step)));
  const safeCkptInterval = Math.max(10, Math.min(250, Math.floor(req.checkpointIntervalSteps)));
  const safeBaseMs = Math.max(10, req.baseStepTimeMs);
  const events = buildScheduledReplayEvents(req.seed);

  // Merge user-injected faults with active scheduled timeline faults at current step
  const effectiveBladeFaults: Record<string, BladeFaultType> = {};
  const effectiveLinkFlaps: Record<string, boolean> = {};

  for (const [id, f] of Object.entries(req.injectedFaults)) {
    if (f !== "NONE") {
      effectiveBladeFaults[id] = f;
    }
  }
  for (const [id, active] of Object.entries(req.injectedLinkFlaps)) {
    if (active) {
      effectiveLinkFlaps[id] = true;
    }
  }

  // Activate scheduled replay events once step crosses event trigger
  const thermalEvt = events[1];
  const flapEvt = events[2];
  const xidEvt = events[3];
  const recoverEvt = events[4];

  if (safeStep >= thermalEvt.step && safeStep < recoverEvt.step) {
    if (!effectiveBladeFaults[thermalEvt.targetId]) {
      effectiveBladeFaults[thermalEvt.targetId] = "THERMAL_THROTTLE_89C";
    }
  }
  if (safeStep >= flapEvt.step && safeStep < recoverEvt.step) {
    effectiveLinkFlaps[flapEvt.targetId] = true;
  }
  if (safeStep >= xidEvt.step && safeStep < recoverEvt.step) {
    if (!effectiveBladeFaults[xidEvt.targetId]) {
      effectiveBladeFaults[xidEvt.targetId] = "HBM_ECC_XID79";
    }
  }

  const hbmCap = req.nvlinkDomain === "NVLINK5_NVL72" ? 192.0 : 80.0;
  const maxNvlinkBw = req.nvlinkDomain === "NVLINK5_NVL72" ? 1800.0 : 900.0;
  const blades: GpuBladeTelemetry[] = [];

  let activeFaultCount = 0;
  let maxSlowdownPct = 0;
  let hasXidFault = false;
  let anyDrained = false;
  let sumTemp = 0;
  let maxTemp = 0;
  let totalPowerW = 0;

  for (let r = 0; r < RACK_COUNT; r++) {
    for (let b = 0; b < BLADES_PER_RACK; b++) {
      const globalIndex = r * BLADES_PER_RACK + b;
      const id = formatBladeId(r, b);
      const isHotSpare = id === HOT_SPARE_BLADE_ID;
      const fault: BladeFaultType = isHotSpare ? "NONE" : (effectiveBladeFaults[id] ?? "NONE");
      const isDrained = fault !== "NONE" && req.autoFailoverEnabled;

      const jitter = seededUnitFloat(req.seed, globalIndex + 100);
      const stepWave = Math.sin((safeStep * 0.09 + globalIndex * 0.45)) * 1.4;
      const rackThermalGradient = b * 0.48 + r * 0.85; // upper trays run slightly warmer
      const coolantInletC = roundTo(24.5 + r * 0.4, 1);

      let junctionTempC = 43.2 + rackThermalGradient + jitter * 5.2 + stepWave;
      let coolantDeltaTC = 8.4 + jitter * 2.1 + b * 0.14;
      let hbmUsedGb = hbmCap * (0.68 + jitter * 0.16);
      let nvlinkLanesActive = 18;
      let powerWatts = 1480 + jitter * 190;
      let slowdownPct = 0;

      if (fault === "THERMAL_THROTTLE_89C") {
        activeFaultCount += 1;
        if (isDrained) {
          anyDrained = true;
          junctionTempC = 51.8 + jitter * 2.2;
          coolantDeltaTC = 6.2;
          hbmUsedGb = 8.0;
          nvlinkLanesActive = 0;
          powerWatts = 240;
          slowdownPct = 3.5;
        } else {
          junctionTempC = 89.2 + jitter * 3.4;
          coolantDeltaTC = 18.6 + jitter * 2.4;
          powerWatts = 1120; // thermal power cap
          slowdownPct = 46.0 + jitter * 14.0;
        }
      } else if (fault === "OPTIC_LINK_FLAP") {
        activeFaultCount += 1;
        if (isDrained) {
          anyDrained = true;
          junctionTempC = 47.4 + jitter * 1.8;
          hbmUsedGb = 12.0;
          nvlinkLanesActive = 12;
          powerWatts = 310;
          slowdownPct = 4.0;
        } else {
          junctionTempC = 72.5 + jitter * 4.5;
          coolantDeltaTC = 13.4 + jitter * 1.5;
          nvlinkLanesActive = 11;
          slowdownPct = 34.0 + jitter * 10.0;
        }
      } else if (fault === "HBM_ECC_XID79") {
        activeFaultCount += 1;
        hasXidFault = true;
        if (isDrained) {
          anyDrained = true;
          junctionTempC = 41.0 + jitter * 1.5;
          coolantDeltaTC = 3.4;
          hbmUsedGb = 0.0;
          nvlinkLanesActive = 0;
          powerWatts = 145;
          slowdownPct = 6.0;
        } else {
          junctionTempC = 91.6 + jitter * 1.8;
          coolantDeltaTC = 19.8;
          hbmUsedGb = hbmCap * 0.98;
          nvlinkLanesActive = 6;
          powerWatts = 1790;
          slowdownPct = 92.0;
        }
      } else if (isHotSpare) {
        // Standby until draining takes over
        const activeLoad = anyDrained || (req.autoFailoverEnabled && activeFaultCount > 0);
        junctionTempC = activeLoad ? 54.5 + jitter * 3.0 : 34.8 + jitter * 1.6;
        coolantDeltaTC = activeLoad ? 9.6 : 3.2;
        hbmUsedGb = activeLoad ? hbmCap * 0.74 : 6.4;
        powerWatts = activeLoad ? 1560 : 210;
      }

      if (slowdownPct > maxSlowdownPct) {
        maxSlowdownPct = slowdownPct;
      }

      const nvlinkBandwidthGbs = roundTo((nvlinkLanesActive / 18.0) * maxNvlinkBw, 1);
      const roundedTemp = roundTo(junctionTempC, 1);
      sumTemp += roundedTemp;
      if (roundedTemp > maxTemp) {
        maxTemp = roundedTemp;
      }
      totalPowerW += powerWatts;

      blades.push({
        id,
        rackIndex: r,
        bladeIndex: b,
        globalIndex,
        rackLabel: `RACK-0${r}`,
        bladeLabel: `BLADE-${String(b).padStart(2, "0")}`,
        junctionTempC: roundedTemp,
        coolantInletC,
        coolantDeltaTC: roundTo(coolantDeltaTC, 1),
        hbmUsedGb: roundTo(hbmUsedGb, 1),
        hbmCapacityGb: hbmCap,
        nvlinkLanesActive,
        nvlinkBandwidthGbs,
        powerWatts: Math.round(powerWatts),
        fault,
        isHotSpare,
        isDrained,
        slowdownPct: roundTo(slowdownPct, 1),
      });
    }
  }

  // Evaluate 4 Inter-Rack InfiniBand / RoCEv2 Optical Spine Links
  const lineRateGbs =
    req.interconnect === "IB_XDR_800" || req.interconnect === "ROCEV2_800" ? 100.0 : 50.0;
  const linkTopology: ReadonlyArray<{ from: number; to: number; spine: number }> = [
    { from: 0, to: 1, spine: 0 },
    { from: 1, to: 2, spine: 0 },
    { from: 2, to: 3, spine: 1 },
    { from: 3, to: 0, spine: 1 },
  ];

  let activeFlapLinkCount = 0;
  const opticLinks: OpticLinkTelemetry[] = linkTopology.map((lt, idx) => {
    const id = formatOpticLinkId(idx);
    const isFlapping = Boolean(effectiveLinkFlaps[id]);
    if (isFlapping) {
      activeFlapLinkCount += 1;
    }
    const status: OpticLinkStatus = !isFlapping
      ? "NOMINAL"
      : req.autoFailoverEnabled
        ? "DRAINED_BYPASS"
        : "FLAPPING";

    const effGbs =
      status === "NOMINAL"
        ? lineRateGbs * 0.98
        : status === "DRAINED_BYPASS"
          ? lineRateGbs * 0.88
          : lineRateGbs * 0.32;

    return {
      id,
      label: `IB-XDR Spine-${lt.spine} (R${lt.from} <-> R${lt.to})`,
      fromRack: lt.from,
      toRack: lt.to,
      spineIndex: lt.spine,
      lineRateGbs,
      effectiveGbs: roundTo(effGbs, 1),
      berExponent: status === "FLAPPING" ? -7 : -15,
      status,
      flapCount: isFlapping ? 3 + (idx % 3) : 0,
    };
  });

  // Aggregate per-rack telemetry
  const racks: RackSummaryTelemetry[] = [];
  for (let r = 0; r < RACK_COUNT; r++) {
    const rackBlades = blades.slice(r * BLADES_PER_RACK, (r + 1) * BLADES_PER_RACK);
    const rMaxTemp = Math.max(...rackBlades.map((b) => b.junctionTempC));
    const rAvgTemp =
      rackBlades.reduce((acc, b) => acc + b.junctionTempC, 0) / rackBlades.length;
    const rPowerKw = rackBlades.reduce((acc, b) => acc + b.powerWatts, 0) / 1000.0;
    const rFaults = rackBlades.filter((b) => b.fault !== "NONE").length;
    const rDrained = rackBlades.filter((b) => b.isDrained).length;

    let status: RackSummaryTelemetry["status"] = "OPTIMAL";
    if (rFaults > 0 && rDrained === rFaults) {
      status = "DRAINED";
    } else if (rMaxTemp >= 85 || rFaults > 0) {
      status = "CRITICAL";
    } else if (rMaxTemp >= 70) {
      status = "WARNING";
    }

    racks.push({
      rackIndex: r,
      rackId: `RACK-0${r}`,
      maxTempC: roundTo(rMaxTemp, 1),
      avgTempC: roundTo(rAvgTemp, 1),
      totalPowerKw: roundTo(rPowerKw, 2),
      coolantFlowLpm: roundTo(88.0 + rPowerKw * 1.45, 1),
      activeFaults: rFaults,
      drainedBlades: rDrained,
      status,
    });
  }

  const flapDragPct =
    activeFlapLinkCount > 0
      ? req.autoFailoverEnabled
        ? activeFlapLinkCount * 2.5
        : activeFlapLinkCount * 18.0
      : 0;
  const effectiveStragglerSeverityPct = roundTo(maxSlowdownPct, 1);
  const barrierStallMs = roundTo(
    safeBaseMs * ((maxSlowdownPct + flapDragPct) / 100.0),
    2
  );
  const effectiveStepTimeMs = roundTo(safeBaseMs + barrierStallMs, 2);

  const lastCheckpointStep = Math.floor(safeStep / safeCkptInterval) * safeCkptInterval;
  const stepsSinceCkpt = safeStep - lastCheckpointStep;
  const rollbackStepsLost = hasXidFault
    ? req.autoFailoverEnabled
      ? Math.min(2, stepsSinceCkpt)
      : stepsSinceCkpt
    : 0;

  return {
    seed: req.seed,
    step: safeStep,
    effectiveStepTimeMs,
    barrierStallMs,
    activeFaultCount,
    activeFlapLinkCount,
    effectiveStragglerSeverityPct,
    effectiveFlapRatePerHour: roundTo(0.2 + activeFlapLinkCount * 1.4, 2),
    lastCheckpointStep,
    rollbackStepsLost,
    hotSpareActive: req.autoFailoverEnabled && (activeFaultCount > 0 || activeFlapLinkCount > 0),
    maxJunctionTempC: roundTo(maxTemp, 1),
    avgJunctionTempC: roundTo(sumTemp / TOTAL_BLADES, 1),
    totalClusterPowerKw: roundTo(totalPowerW / 1000.0, 2),
    blades,
    racks,
    opticLinks,
    events,
  };
}

/**
 * Generates synchronized per-rack NCCL Collective Trace Flamegraph waterfall spans
 * driven directly by the active AllReduce algorithm, 3D parallelism breakdown, and live faults.
 */
export function buildNcclFlamegraph(
  allReduce: AllReduceResponse,
  parallelism: ParallelismMfuResponse,
  replay: StepReplaySnapshot,
  activeAlgo: ExtendedCollectiveAlgo,
  autoFailoverEnabled: boolean
): NcclFlameSpan[] {
  const spans: NcclFlameSpan[] = [];
  const collectiveMs =
    activeAlgo === "HIERARCHICAL_NVLS"
      ? allReduce.hierarchicalTotalLatencyMs
      : activeAlgo === "DOUBLE_BINARY_TREE"
        ? allReduce.treeTotalLatencyMs
        : allReduce.ringTotalLatencyMs;

  const dpScaledMs = Math.max(collectiveMs, parallelism.dpExposedCommMs);
  const baseCompute = parallelism.kernelComputeMs;
  const tpMs = parallelism.tpExposedCommMs;
  const ppBubble = parallelism.ppBubbleMs;

  for (let r = 0; r < RACK_COUNT; r++) {
    const rack = replay.racks[r];
    const hasUnmitigatedFault = rack.activeFaults > 0 && rack.drainedBlades < rack.activeFaults;
    const isDrainedRack = rack.activeFaults > 0 && rack.drainedBlades === rack.activeFaults;
    const rackCompute = hasUnmitigatedFault
      ? baseCompute + replay.barrierStallMs * 0.85
      : baseCompute * (0.98 + (r % 2) * 0.02);

    let cursor = 0;
    spans.push({
      id: `r${r}-compute`,
      rackIndex: r,
      laneLabel: rack.rackId,
      phase: "COMPUTE",
      startMs: roundTo(cursor, 2),
      durationMs: roundTo(rackCompute, 2),
      label: hasUnmitigatedFault
        ? `GEMM Throttle (${rack.maxTempC.toFixed(0)}C)`
        : "FP8/BF16 GEMM Kernel",
      colorHex: hasUnmitigatedFault ? "#f43f5e" : "#10b981",
    });
    cursor += rackCompute;

    if (tpMs > 0.1) {
      spans.push({
        id: `r${r}-tp`,
        rackIndex: r,
        laneLabel: rack.rackId,
        phase: "TP_NVLINK",
        startMs: roundTo(cursor, 2),
        durationMs: roundTo(tpMs, 2),
        label: "NVLink5 TP AllReduce",
        colorHex: "#f59e0b",
      });
      cursor += tpMs;
    }

    if (ppBubble > 0.1) {
      spans.push({
        id: `r${r}-pp`,
        rackIndex: r,
        laneLabel: rack.rackId,
        phase: "PP_BUBBLE",
        startMs: roundTo(cursor, 2),
        durationMs: roundTo(ppBubble, 2),
        label: "1F1B Pipeline Bubble",
        colorHex: "#8b5cf6",
      });
      cursor += ppBubble;
    }

    // Barrier wait on healthy racks waiting for slowest straggler rack
    if (replay.barrierStallMs > 2.0 && !hasUnmitigatedFault) {
      if (autoFailoverEnabled && isDrainedRack) {
        spans.push({
          id: `r${r}-drain`,
          rackIndex: r,
          laneLabel: rack.rackId,
          phase: "FAILOVER_DRAIN",
          startMs: roundTo(cursor, 2),
          durationMs: roundTo(Math.max(4.5, replay.barrierStallMs * 0.25), 2),
          label: "Hot-Spare Bypass Drain",
          colorHex: "#34d399",
        });
        cursor += Math.max(4.5, replay.barrierStallMs * 0.25);
      } else if (!autoFailoverEnabled) {
        spans.push({
          id: `r${r}-stall`,
          rackIndex: r,
          laneLabel: rack.rackId,
          phase: "BARRIER_STALL",
          startMs: roundTo(cursor, 2),
          durationMs: roundTo(replay.barrierStallMs * 0.82, 2),
          label: "NCCL Barrier Stall Wait",
          colorHex: "#ec4899",
        });
        cursor += replay.barrierStallMs * 0.82;
      }
    }

    const algoTag =
      activeAlgo === "HIERARCHICAL_NVLS"
        ? "NVLS+SHARP AllReduce"
        : activeAlgo === "DOUBLE_BINARY_TREE"
          ? "DB-Tree AllReduce"
          : "Ring AllReduce";

    spans.push({
      id: `r${r}-dp`,
      rackIndex: r,
      laneLabel: rack.rackId,
      phase: "DP_COLLECTIVE",
      startMs: roundTo(cursor, 2),
      durationMs: roundTo(dpScaledMs, 2),
      label: algoTag,
      colorHex:
        activeAlgo === "HIERARCHICAL_NVLS"
          ? "#38bdf8"
          : activeAlgo === "DOUBLE_BINARY_TREE"
            ? "#06b6d4"
            : "#f59e0b",
    });
  }

  return spans;
}

/**
 * Computes direct cross-language parity AllReduce snapshot for step telemetry.
 */
export function evaluateCollectiveForReplay(
  gpuCount: number,
  messageSizeMb: number,
  interconnect: InterconnectId,
  nvlinkDomain: NvlinkDomainId,
  railOptimized: boolean,
  ecnCongestionRatio: number,
  activeFlapLinks: number
): AllReduceResponse {
  const effectiveEcn = Math.min(0.45, ecnCongestionRatio + activeFlapLinks * 0.06);
  return simulateAllReduce({
    gpuCount,
    messageSizeMb,
    interconnect,
    nvlinkDomain,
    railOptimized,
    ecnCongestionRatio: effectiveEcn,
  });
}
