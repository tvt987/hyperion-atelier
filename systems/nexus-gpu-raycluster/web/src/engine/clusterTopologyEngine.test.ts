import { describe, expect, it } from "vitest";
import {
  BLADES_PER_RACK,
  buildNcclFlamegraph,
  buildScheduledReplayEvents,
  evaluateCollectiveForReplay,
  evaluateStepReplay,
  formatBladeId,
  formatOpticLinkId,
  HOT_SPARE_BLADE_ID,
  RACK_COUNT,
  seededUnitFloat,
  TOTAL_BLADES,
  type BladeFaultType,
} from "./clusterTopologyEngine";
import {
  exportNcclManifest,
  MODEL_PRESETS,
  simulateAllReduce,
  simulateFinOpsFrontier,
  simulateParallelismMfu,
  simulatePolicyAbComparison,
  type ExtendedCollectiveAlgo,
} from "./fabricEngine";
import { probeBackendMode, shouldProbeLiveApi } from "./apiClient";

describe("72-Blade Thermal Twin, Chaos Injector, Step Replay & Flamegraph", () => {
  it("models exactly 4 NVL72 racks x 18 compute blades = 72 addressable GPU blades", () => {
    expect(RACK_COUNT).toBe(4);
    expect(BLADES_PER_RACK).toBe(18);
    expect(TOTAL_BLADES).toBe(72);

    const snap = evaluateStepReplay({
      seed: 42,
      step: 50,
      baseStepTimeMs: 850,
      checkpointIntervalSteps: 100,
      autoFailoverEnabled: false,
      collectiveAlgo: "RING",
      interconnect: "IB_XDR_800",
      nvlinkDomain: "NVLINK5_NVL72",
      injectedFaults: {},
      injectedLinkFlaps: {},
    });

    expect(snap.blades).toHaveLength(72);
    expect(snap.racks).toHaveLength(4);
    expect(snap.opticLinks).toHaveLength(4);
    expect(snap.blades[0].id).toBe("R0-B00");
    expect(snap.blades[71].id).toBe("R3-B17");
    expect(snap.blades.some((b) => b.id === HOT_SPARE_BLADE_ID && b.isHotSpare)).toBe(true);
  });

  it("is bit-exact deterministic for the same seed and step", () => {
    const req = {
      seed: 1337,
      step: 320,
      baseStepTimeMs: 800,
      checkpointIntervalSteps: 100,
      autoFailoverEnabled: false,
      collectiveAlgo: "RING" as const,
      interconnect: "IB_XDR_800" as const,
      nvlinkDomain: "NVLINK5_NVL72" as const,
      injectedFaults: { "R2-B11": "THERMAL_THROTTLE_89C" as BladeFaultType },
      injectedLinkFlaps: { "OPTIC-01": true },
    };
    const a = evaluateStepReplay(req);
    const b = evaluateStepReplay(req);
    expect(a).toEqual(b);
  });

  it.each<[number, number]>([
    [42, 0],
    [42, 17],
    [1337, 71],
    [2026, 105],
  ])("seededUnitFloat(%d, %d) stays strictly in [0, 1)", (seed, idx) => {
    const v = seededUnitFloat(seed, idx);
    expect(v).toBeGreaterThanOrEqual(0);
    expect(v).toBeLessThan(1);
  });

  it.each<[BladeFaultType, number]>([
    ["THERMAL_THROTTLE_89C", 88],
    ["OPTIC_LINK_FLAP", 70],
    ["HBM_ECC_XID79", 90],
  ])("injecting %s raises blade junction temperature above %d C and triggers barrier stall", (fault, minTemp) => {
    const clean = evaluateStepReplay({
      seed: 42,
      step: 40,
      baseStepTimeMs: 850,
      checkpointIntervalSteps: 100,
      autoFailoverEnabled: false,
      collectiveAlgo: "RING",
      interconnect: "IB_XDR_800",
      nvlinkDomain: "NVLINK5_NVL72",
      injectedFaults: {},
      injectedLinkFlaps: {},
    });
    const faulted = evaluateStepReplay({
      seed: 42,
      step: 40,
      baseStepTimeMs: 850,
      checkpointIntervalSteps: 100,
      autoFailoverEnabled: false,
      collectiveAlgo: "RING",
      interconnect: "IB_XDR_800",
      nvlinkDomain: "NVLINK5_NVL72",
      injectedFaults: { "R1-B08": fault },
      injectedLinkFlaps: {},
    });
    const target = faulted.blades.find((b) => b.id === "R1-B08")!;
    expect(target.junctionTempC).toBeGreaterThan(minTemp);
    expect(faulted.activeFaultCount).toBe(1);
    expect(faulted.barrierStallMs).toBeGreaterThan(clean.barrierStallMs + 100);
    expect(faulted.effectiveStepTimeMs).toBeGreaterThan(clean.effectiveStepTimeMs + 100);
  });

  it("drains faulted blade and eliminates barrier stall when auto-failover is armed", () => {
    const staticSnap = evaluateStepReplay({
      seed: 42,
      step: 40,
      baseStepTimeMs: 850,
      checkpointIntervalSteps: 100,
      autoFailoverEnabled: false,
      collectiveAlgo: "RING",
      interconnect: "IB_XDR_800",
      nvlinkDomain: "NVLINK5_NVL72",
      injectedFaults: { "R2-B11": "THERMAL_THROTTLE_89C" },
      injectedLinkFlaps: {},
    });
    const drainSnap = evaluateStepReplay({
      seed: 42,
      step: 40,
      baseStepTimeMs: 850,
      checkpointIntervalSteps: 100,
      autoFailoverEnabled: true,
      collectiveAlgo: "RING",
      interconnect: "IB_XDR_800",
      nvlinkDomain: "NVLINK5_NVL72",
      injectedFaults: { "R2-B11": "THERMAL_THROTTLE_89C" },
      injectedLinkFlaps: {},
    });

    const bladeDrained = drainSnap.blades.find((b) => b.id === "R2-B11")!;
    expect(bladeDrained.isDrained).toBe(true);
    expect(bladeDrained.junctionTempC).toBeLessThan(60);
    expect(drainSnap.hotSpareActive).toBe(true);
    expect(drainSnap.barrierStallMs).toBeLessThan(staticSnap.barrierStallMs * 0.25);
  });

  it("computes HBM XID-79 checkpoint rollback loss and cuts it sharply with auto-failover", () => {
    const baseReq = {
      seed: 42,
      step: 785,
      baseStepTimeMs: 850,
      checkpointIntervalSteps: 100,
      collectiveAlgo: "RING" as const,
      interconnect: "IB_XDR_800" as const,
      nvlinkDomain: "NVLINK5_NVL72" as const,
      injectedFaults: { "R1-B06": "HBM_ECC_XID79" as BladeFaultType },
      injectedLinkFlaps: {},
    };
    const staticSnap = evaluateStepReplay({ ...baseReq, autoFailoverEnabled: false });
    const drainSnap = evaluateStepReplay({ ...baseReq, autoFailoverEnabled: true });

    expect(staticSnap.lastCheckpointStep).toBe(700);
    expect(staticSnap.rollbackStepsLost).toBe(85);
    expect(drainSnap.rollbackStepsLost).toBe(2);
  });

  it("degrades InfiniBand optic link effective bandwidth and BER when link flap is injected", () => {
    const snap = evaluateStepReplay({
      seed: 42,
      step: 30,
      baseStepTimeMs: 850,
      checkpointIntervalSteps: 100,
      autoFailoverEnabled: false,
      collectiveAlgo: "RING",
      interconnect: "IB_XDR_800",
      nvlinkDomain: "NVLINK5_NVL72",
      injectedFaults: {},
      injectedLinkFlaps: { "OPTIC-02": true },
    });
    const link = snap.opticLinks.find((l) => l.id === "OPTIC-02")!;
    expect(link.status).toBe("FLAPPING");
    expect(link.berExponent).toBe(-7);
    expect(link.effectiveGbs).toBeLessThan(40);
    expect(snap.activeFlapLinkCount).toBe(1);
  });

  it("builds 5 deterministic ordered replay milestone events across Step 0..1000", () => {
    const events = buildScheduledReplayEvents(42);
    expect(events).toHaveLength(5);
    expect(events[0].step).toBe(0);
    for (let i = 1; i < events.length; i++) {
      expect(events[i].step).toBeGreaterThan(events[i - 1].step);
      expect(events[i].step).toBeLessThanOrEqual(1000);
    }
  });

  it.each<ExtendedCollectiveAlgo>(["RING", "DOUBLE_BINARY_TREE", "HIERARCHICAL_NVLS"])(
    "builds synced 4-rack NCCL flamegraph waterfall spans for %s",
    (algo) => {
      const ar = simulateAllReduce({
        gpuCount: 512,
        messageSizeMb: 256,
        interconnect: "IB_XDR_800",
        nvlinkDomain: "NVLINK5_NVL72",
        railOptimized: true,
        ecnCongestionRatio: 0.05,
      });
      const par = simulateParallelismMfu({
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
      const snap = evaluateStepReplay({
        seed: 42,
        step: 220,
        baseStepTimeMs: par.stepTimeMs,
        checkpointIntervalSteps: 100,
        autoFailoverEnabled: false,
        collectiveAlgo: algo,
        interconnect: "IB_XDR_800",
        nvlinkDomain: "NVLINK5_NVL72",
        injectedFaults: { "R2-B11": "THERMAL_THROTTLE_89C" },
        injectedLinkFlaps: {},
      });
      const spans = buildNcclFlamegraph(ar, par, snap, algo, false);
      expect(spans.length).toBeGreaterThanOrEqual(16);
      expect(spans.some((s) => s.phase === "BARRIER_STALL")).toBe(true);
      expect(spans.some((s) => s.phase === "DP_COLLECTIVE")).toBe(true);
    }
  );

  it("penalizes collective latency via ECN amplification when optical links flap", () => {
    const clean = evaluateCollectiveForReplay(512, 256, "ROCEV2_800", "NVLINK5_NVL72", true, 0.05, 0);
    const flapping = evaluateCollectiveForReplay(512, 256, "ROCEV2_800", "NVLINK5_NVL72", true, 0.05, 2);
    expect(flapping.ringTotalLatencyMs).toBeGreaterThan(clean.ringTotalLatencyMs);
    expect(flapping.effectiveInterNodeRailGbs).toBeLessThan(clean.effectiveInterNodeRailGbs);
  });

  it("formats blade and optic link identifiers consistently", () => {
    expect(formatBladeId(0, 0)).toBe("R0-B00");
    expect(formatBladeId(2, 11)).toBe("R2-B11");
    expect(formatOpticLinkId(3)).toBe("OPTIC-03");
  });
});

describe("v4.0 Policy A/B, FinOps Frontier, 4D Parallelism & Zero-Error API Client", () => {
  it("evaluates all 3 foundation model presets (70B, 405B, 1T MoE) fitting HBM3e on NVL72", () => {
    expect(MODEL_PRESETS).toHaveLength(3);
    for (const preset of MODEL_PRESETS) {
      const res = simulateParallelismMfu({
        modelParamsBillions: preset.modelParamsBillions,
        tensorParallel: preset.recommendedTp,
        pipelineParallel: preset.recommendedPp,
        dataParallel: preset.recommendedDp,
        contextParallel: preset.recommendedCp,
        moeActiveRatio: preset.moeActiveRatio,
        microBatchCount: preset.recommendedMicroBatches,
        seqLength: preset.recommendedSeqLength,
        globalBatchTokensM: preset.recommendedGlobalBatchTokensM,
        interconnect: "IB_XDR_800",
        nvlinkDomain: "NVLINK5_NVL72",
        railOptimized: true,
        fp8Enabled: true,
        overlapCommEnabled: true,
      });
      expect(res.vramFitsHbm, `${preset.id} should fit 192 GB HBM3e`).toBe(true);
      expect(res.mfuPct).toBeGreaterThan(25);
      expect(res.tokensPerSec).toBeGreaterThan(10000);
    }
  });

  it("models Ring-Attention Context Parallelism (CP > 1) reducing activation VRAM per GPU", () => {
    const base = {
      modelParamsBillions: 405,
      tensorParallel: 8,
      pipelineParallel: 8,
      dataParallel: 8,
      microBatchCount: 64,
      seqLength: 65536,
      globalBatchTokensM: 16,
      interconnect: "IB_XDR_800" as const,
      nvlinkDomain: "NVLINK5_NVL72" as const,
      railOptimized: true,
      fp8Enabled: true,
      overlapCommEnabled: true,
    };
    const cp1 = simulateParallelismMfu({ ...base, contextParallel: 1 });
    const cp4 = simulateParallelismMfu({ ...base, contextParallel: 4 });
    expect(cp4.totalGpus).toBe(cp1.totalGpus * 4);
    expect(cp4.cpExposedCommMs).toBeGreaterThan(0);
    expect(cp4.vramPerGpuGb).toBeLessThan(cp1.vramPerGpuGb);
  });

  it("quantifies positive ETTR lift, MFU lift, and daily USD savings in Policy A/B Lab", () => {
    const ab = simulatePolicyAbComparison({
      gpuCount: 1024,
      baseStepTimeMs: 850,
      stragglerSeverityPct: 50,
      opticalFlapRatePerHour: 0.8,
      mtbfHoursPerGpu: 4500,
      checkpointIntervalMin: 30,
      checkpointMode: "ASYNC_IN_MEMORY",
      autoFailoverEnabled: true,
      gpuHourlyRateUsd: 3.85,
      nominalMfuPct: 55,
    });
    expect(ab.ettrDeltaPct).toBeGreaterThan(20);
    expect(ab.mfuDeltaPct).toBeGreaterThan(10);
    expect(ab.savedGpuHoursPerDay).toBeGreaterThan(4000);
    expect(ab.savedUsdPerDay).toBeGreaterThan(15000);
    expect(ab.recoverySpeedupRatio).toBeGreaterThan(3);
  });

  it("computes FinOps $/1M tokens, straggler dollar waste, and non-empty Pareto frontier", () => {
    const fin = simulateFinOpsFrontier({
      modelParamsBillions: 405,
      tensorParallel: 8,
      pipelineParallel: 8,
      dataParallel: 8,
      contextParallel: 1,
      moeActiveRatio: 1.0,
      microBatchCount: 64,
      seqLength: 8192,
      globalBatchTokensM: 16,
      targetTokensTrillions: 15,
      gpuHourlyRateUsd: 3.85,
      powerCostPerKwhUsd: 0.095,
      pue: 1.12,
      interconnect: "IB_XDR_800",
      nvlinkDomain: "NVLINK5_NVL72",
      railOptimized: true,
      fp8Enabled: true,
      overlapCommEnabled: true,
      stragglerSeverityPct: 45,
      opticalFlapRatePerHour: 0.4,
      mtbfHoursPerGpu: 4500,
      checkpointIntervalMin: 30,
      checkpointMode: "ASYNC_IN_MEMORY",
      autoFailoverEnabled: false,
    });
    expect(fin.costPerMillionTokensUsd).toBeGreaterThan(fin.idealCostPerMillionTokensUsd);
    expect(fin.stragglerWasteUsdPerDay).toBeGreaterThan(5000);
    expect(fin.frontierPoints).toHaveLength(8);
    expect(fin.frontierPoints.some((p) => p.isParetoOptimal)).toBe(true);
  });

  it("exports valid Kubernetes VolcanoJob YAML and A4 Audit Markdown without shell injection", () => {
    const exp = exportNcclManifest({
      clusterName: "prod-nvl72; rm -rf /",
      gpuCount: 512,
      tensorParallel: 8,
      pipelineParallel: 8,
      dataParallel: 8,
      contextParallel: 2,
      interconnect: "IB_XDR_800",
      nvlinkDomain: "NVLINK5_NVL72",
      railOptimized: true,
      checkpointMode: "ASYNC_IN_MEMORY",
      autoFailoverEnabled: true,
      messageSizeMb: 256,
    });
    expect(exp.volcanoJobYaml).toContain("apiVersion: batch.volcano.sh/v1alpha1");
    expect(exp.volcanoJobYaml).toContain("kind: Job");
    expect(exp.volcanoJobYaml).toContain("nvidia.com/gpu");
    expect(exp.volcanoJobYaml).not.toContain(";");
    expect(exp.auditReportMarkdown).toContain("NEXUS GPU RAYCLUSTER v4.0");
    expect(exp.slurmSbatchScript).toContain("--context-parallel-size=2");
  });

  it("never triggers live fetch without explicit ?api=live query parameter", async () => {
    let called = false;
    const mockFetch = (async () => {
      called = true;
      return new Response("{}", { status: 200 });
    }) as unknown as typeof fetch;

    expect(shouldProbeLiveApi("")).toBe(false);
    expect(shouldProbeLiveApi("?mode=demo")).toBe(false);
    expect(shouldProbeLiveApi("?api=live")).toBe(true);

    const resDefault = await probeBackendMode(mockFetch, "");
    expect(resDefault.mode).toBe("DETERMINISTIC_TWIN");
    expect(called).toBe(false);

    const resLive = await probeBackendMode(mockFetch, "?api=live");
    expect(resLive.mode).toBe("LIVE_API");
    expect(called).toBe(true);
  });
});
