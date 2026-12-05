import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { createDefaultClusterNodes } from "../clusterPresets";
import { compareGangDeadlock, consolidateCluster } from "../gangConsolidatorTwin";
import { computeStrandingMetrics, evaluateNodeDrain } from "../pdbDrainTwin";
import { scheduleWorkload } from "../schedulerTwin";
import type { ScoringStrategy, TolerationSpec, WorkloadPodSpec } from "../types";

const VECTORS_PATH = resolve(__dirname, "../../../../tests/golden_vectors.json");

interface GoldenVectorsSchema {
  schemaVersion: string;
  project: string;
  scoringWeights: {
    resourcesFit: number;
    nvLinkLocality: number;
    topologySpread: number;
    migPacking: number;
    vectorCpu: number;
    vectorRam: number;
    vectorGpu: number;
  };
  filterPipelineVectors: Array<{
    id: string;
    plugin: string;
    h100OnlyNodes?: boolean;
    pod: WorkloadPodSpec;
    expectedScheduled: boolean;
    expectedRejectionPlugin: string | null;
    expectedReasonSubstring?: string;
  }>;
  weightedScoreVectors: Array<{
    id: string;
    nodeIndex: number;
    strategy: ScoringStrategy;
    pod: WorkloadPodSpec;
    expected: {
      nodeId: string;
      nodeResourcesFitScore: number;
      nvLinkLocalityScore: number;
      topologySpreadScore: number;
      migPackingScore: number;
      weightedTotalScore: number;
    };
  }>;
  migCompactionVectors: Array<{
    id: string;
    count1g10gb: number;
    count3g40gb: number;
    expectedUnpackedPhysicalGpus: number;
    expectedPackedPhysicalGpus: number;
    expectedPhysicalGpuSavingsPct: number;
    expectedEffectiveUsedGpus: number;
  }>;
  gangSchedulingVectors: [
    {
      id: string;
      availableH100Nodes: number;
      allowPreemption: boolean;
      expectedTotalClusterGpus: number;
      expectedNaiveDeadlockedGangs: number;
      expectedNaiveWastedGpus: number;
      expectedNaiveGoodputPct: number;
      expectedAtomicAdmittedGangs: number;
      expectedAtomicDeadlockedGangs: number;
      expectedAtomicQueuedGangs: number;
      expectedAtomicPreemptedPods: number;
      expectedAtomicProductiveGpus: number;
      expectedAtomicGoodputPct: number;
      expectedDeadlocksEliminated: number;
      expectedWastedGpusRecovered: number;
      expectedGoodputGainPct: number;
    },
    {
      id: string;
      nodeCount: number;
      gangMembers: number;
      gpusPerMember: number;
      expectedAtomicScheduledPods: number;
      expectedAtomicAssignedGpus: number;
      expectedNaiveScheduledPods: number;
      expectedNaivePendingPods: number;
    },
  ];
  pdbDrainVectors: Array<{
    id: string;
    scenarioId: string;
    targetNodeId: string;
    expectedDrainAllowed: boolean;
    expectedPodsOnTargetNode: number;
    expectedPdbBlockedPods: number;
    expectedEvictedAndRescheduled: number;
    expectedCapacityStrandedPods: number;
    expectedDestinationNodeId?: string;
    expectedAfterClusterUtilPct?: number;
    expectedAfterStrandingRatio?: number;
  }>;
  karpenterConsolidationAndStrandingVectors: {
    flagshipScenario: string;
    beforeFragmented: {
      occupiedNodes: number;
      allocatedPhysicalGpus: number;
      effectiveUsedGpus: number;
      strandedGpuCapacity: number;
      migPackingWasteGpus: number;
      clusterGpuUtilizationPct: number;
      fragmentationIndex: number;
      strandingRatio: number;
      totalHourlyCostUsd: number;
    };
    afterConsolidated: {
      activeNodes: number;
      poweredDownNodes: number;
      occupiedNodes: number;
      allocatedPhysicalGpus: number;
      effectiveUsedGpus: number;
      strandedGpuCapacity: number;
      migPackingWasteGpus: number;
      clusterGpuUtilizationPct: number;
      fragmentationIndex: number;
      strandingRatio: number;
      nvLinkLocalityPct: number;
      totalHourlyCostUsd: number;
      spotNodeCount: number;
      onDemandNodeCount: number;
    };
    savings: {
      nodesPoweredDown: number;
      podsEvictedAndRepacked: number;
      nodesConvertedToSpot: number;
      hourlySavingsUsd: number;
      costSavingsPct: number;
      monthlySavingsUsd: number;
      annualSavingsUsd: number;
      gpuUtilizationGainPct: number;
      fragmentationReductionPct: number;
    };
  };
}

const VECTORS = JSON.parse(readFileSync(VECTORS_PATH, "utf-8")) as GoldenVectorsSchema;

const h100Tol = (): TolerationSpec[] => [
  { key: "nvidia.com/gpu", value: "h100", operator: "Equal", effect: "NoSchedule" },
];

describe("Shared tests/golden_vectors.json Cross-Language Parity (FE Vitest === .NET 10 xUnit)", () => {
  it("validates golden_vectors.json schema metadata and exact scoring weight sums", () => {
    expect(VECTORS.schemaVersion).toBe("11.0.0");
    expect(VECTORS.project).toBe("forge-k8s-scheduler");
    const w = VECTORS.scoringWeights;
    expect(w.resourcesFit + w.nvLinkLocality + w.topologySpread + w.migPacking).toBeCloseTo(1.0, 6);
    expect(w.vectorCpu + w.vectorRam + w.vectorGpu).toBeCloseTo(1.0, 6);
  });

  it.each(VECTORS.filterPipelineVectors)(
    "Filter pipeline vector [$id] enforces $plugin identically",
    (vec) => {
      const nodes = vec.h100OnlyNodes
        ? createDefaultClusterNodes().filter((n) => n.gpuArch === "H100_80GB")
        : createDefaultClusterNodes();

      const res = scheduleWorkload({
        scenarioId: "golden-filter",
        strategy: "MostAllocated",
        enableGangScheduling: false,
        enableMigPacking: true,
        enforceNvLinkTopology: true,
        customNodes: nodes,
        customPods: [vec.pod],
      });

      expect(res.placements).toHaveLength(1);
      const decision = res.placements[0];
      expect(decision.scheduled).toBe(vec.expectedScheduled);

      if (vec.expectedRejectionPlugin) {
        expect(
          decision.filterRejections.some((r) => r.pluginName === vec.expectedRejectionPlugin)
        ).toBe(true);
      }
      if (vec.expectedReasonSubstring) {
        expect(
          decision.filterRejections.some((r) => r.reason.includes(vec.expectedReasonSubstring!))
        ).toBe(true);
      }
    }
  );

  it.each(VECTORS.weightedScoreVectors)(
    "Weighted score formula vector [$id] matches exact plugin breakdown",
    (vec) => {
      const singleNode = [createDefaultClusterNodes()[vec.nodeIndex]];
      const res = scheduleWorkload({
        scenarioId: "golden-score",
        strategy: vec.strategy,
        enableGangScheduling: false,
        enableMigPacking: true,
        enforceNvLinkTopology: true,
        customNodes: singleNode,
        customPods: [vec.pod],
      });

      expect(res.placements).toHaveLength(1);
      expect(res.placements[0].scheduled).toBe(true);
      const score = res.placements[0].candidateScores[0];

      expect(score.nodeId).toBe(vec.expected.nodeId);
      expect(score.nodeResourcesFitScore).toBeCloseTo(vec.expected.nodeResourcesFitScore, 2);
      expect(score.nvLinkLocalityScore).toBeCloseTo(vec.expected.nvLinkLocalityScore, 2);
      expect(score.topologySpreadScore).toBeCloseTo(vec.expected.topologySpreadScore, 2);
      expect(score.migPackingScore).toBeCloseTo(vec.expected.migPackingScore, 2);
      expect(score.weightedTotalScore).toBeCloseTo(vec.expected.weightedTotalScore, 2);
    }
  );

  it.each(VECTORS.migCompactionVectors)(
    "MIG compaction vector [$id] achieves exact physical GPU reduction",
    (vec) => {
      const pods: WorkloadPodSpec[] = [];
      for (let i = 0; i < vec.count1g10gb; i++) {
        pods.push({
          podId: `m1-${i}`,
          workloadName: "embed",
          namespace: "serving",
          podGroupName: null,
          priority: 500,
          cpuCores: 4,
          ramGiB: 32,
          gpuCount: 1,
          migProfile: "Mig1g10gb",
          requiredGpuArch: "H100_80GB",
          requireNvLinkDomain: false,
          spotEligible: true,
          tolerations: h100Tol(),
        });
      }
      for (let i = 0; i < vec.count3g40gb; i++) {
        pods.push({
          podId: `m3-${i}`,
          workloadName: "vlm",
          namespace: "serving",
          podGroupName: null,
          priority: 600,
          cpuCores: 16,
          ramGiB: 128,
          gpuCount: 1,
          migProfile: "Mig3g40gb",
          requiredGpuArch: "H100_80GB",
          requireNvLinkDomain: false,
          spotEligible: true,
          tolerations: h100Tol(),
        });
      }

      const singleNode = [createDefaultClusterNodes()[0]];
      const packed = scheduleWorkload({
        scenarioId: "mig-packed",
        strategy: "MostAllocated",
        enableGangScheduling: false,
        enableMigPacking: true,
        enforceNvLinkTopology: false,
        customNodes: singleNode,
        customPods: pods,
      });
      const unpacked = scheduleWorkload({
        scenarioId: "mig-unpacked",
        strategy: "LeastAllocated",
        enableGangScheduling: false,
        enableMigPacking: false,
        enforceNvLinkTopology: false,
        customNodes: singleNode,
        customPods: pods,
      });

      const packedPhys = packed.nodes[0].allocatedPhysicalGpus;
      const unpackedPhys = unpacked.nodes[0].allocatedPhysicalGpus;
      const savingsPct = Math.round(((unpackedPhys - packedPhys) / unpackedPhys) * 10000) / 100;

      expect(unpackedPhys).toBe(vec.expectedUnpackedPhysicalGpus);
      expect(packedPhys).toBe(vec.expectedPackedPhysicalGpus);
      expect(savingsPct).toBeCloseTo(vec.expectedPhysicalGpuSavingsPct, 2);
      expect(packed.nodes[0].effectiveUsedGpus).toBeCloseTo(vec.expectedEffectiveUsedGpus, 4);
    }
  );

  it("Gang deadlock elimination vector matches exact Naive vs Atomic goodput", () => {
    const vec = VECTORS.gangSchedulingVectors[0];
    const res = compareGangDeadlock({
      scenarioId: "llm-training-mig-mix",
      availableH100Nodes: vec.availableH100Nodes,
      allowPreemption: vec.allowPreemption,
    });

    expect(res.totalClusterGpus).toBe(vec.expectedTotalClusterGpus);
    expect(res.naivePodByPod.deadlockedGangs).toBe(vec.expectedNaiveDeadlockedGangs);
    expect(res.naivePodByPod.deadlockedWastedGpus).toBe(vec.expectedNaiveWastedGpus);
    expect(res.naivePodByPod.effectiveClusterGoodputPct).toBeCloseTo(vec.expectedNaiveGoodputPct, 2);
    expect(res.atomicGangScheduler.admittedGangs).toBe(vec.expectedAtomicAdmittedGangs);
    expect(res.atomicGangScheduler.deadlockedGangs).toBe(vec.expectedAtomicDeadlockedGangs);
    expect(res.atomicGangScheduler.queuedGangs).toBe(vec.expectedAtomicQueuedGangs);
    expect(res.atomicGangScheduler.preemptedPods).toBe(vec.expectedAtomicPreemptedPods);
    expect(res.atomicGangScheduler.productiveGpus).toBe(vec.expectedAtomicProductiveGpus);
    expect(res.atomicGangScheduler.effectiveClusterGoodputPct).toBeCloseTo(vec.expectedAtomicGoodputPct, 2);
    expect(res.deadlocksEliminated).toBe(vec.expectedDeadlocksEliminated);
    expect(res.wastedGpusRecovered).toBe(vec.expectedWastedGpusRecovered);
    expect(res.goodputGainPct).toBeCloseTo(vec.expectedGoodputGainPct, 2);
  });

  it("Gang atomic rollback vector leaves 0 leaked GPUs when oversized", () => {
    const vec = VECTORS.gangSchedulingVectors[1];
    const nodes = createDefaultClusterNodes().slice(0, vec.nodeCount);
    const gangPods: WorkloadPodSpec[] = Array.from({ length: vec.gangMembers }, (_, i) => ({
      podId: `rb-${i}`,
      workloadName: "train-oversized",
      namespace: "ml",
      podGroupName: "pg-rb",
      priority: 1000,
      cpuCores: 128,
      ramGiB: 1024,
      gpuCount: vec.gpusPerMember,
      migProfile: "None",
      requiredGpuArch: "H100_80GB",
      requireNvLinkDomain: true,
      spotEligible: false,
      tolerations: h100Tol(),
    }));

    const atomic = scheduleWorkload({
      scenarioId: "rb-atomic",
      strategy: "MostAllocated",
      enableGangScheduling: true,
      enableMigPacking: true,
      enforceNvLinkTopology: true,
      customNodes: nodes,
      customPods: gangPods,
    });
    const naive = scheduleWorkload({
      scenarioId: "rb-naive",
      strategy: "LeastAllocated",
      enableGangScheduling: false,
      enableMigPacking: false,
      enforceNvLinkTopology: false,
      customNodes: nodes,
      customPods: gangPods,
    });

    expect(atomic.summary.scheduledPods).toBe(vec.expectedAtomicScheduledPods);
    expect(atomic.nodes.reduce((s, n) => s + n.allocatedPhysicalGpus, 0)).toBe(
      vec.expectedAtomicAssignedGpus
    );
    expect(naive.summary.scheduledPods).toBe(vec.expectedNaiveScheduledPods);
    expect(naive.summary.pendingPods).toBe(vec.expectedNaivePendingPods);
  });

  it.each(VECTORS.pdbDrainVectors)(
    "PDB safe drain quorum vector [$id] enforces quorum & migration identically",
    (vec) => {
      const res = evaluateNodeDrain({
        scenarioId: vec.scenarioId,
        targetNodeId: vec.targetNodeId,
      });

      expect(res.drainAllowed).toBe(vec.expectedDrainAllowed);
      expect(res.podsOnTargetNode).toBe(vec.expectedPodsOnTargetNode);
      expect(res.pdbBlockedPods).toBe(vec.expectedPdbBlockedPods);
      expect(res.evictedAndRescheduled).toBe(vec.expectedEvictedAndRescheduled);
      expect(res.capacityStrandedPods).toBe(vec.expectedCapacityStrandedPods);

      if (vec.expectedDestinationNodeId) {
        expect(res.migrationRoutes.length).toBeGreaterThan(0);
        for (const r of res.migrationRoutes) {
          expect(r.toNodeId).toBe(vec.expectedDestinationNodeId);
        }
      }
      if (vec.expectedAfterClusterUtilPct !== undefined) {
        expect(res.afterStranding.clusterUtilizationPct).toBeCloseTo(
          vec.expectedAfterClusterUtilPct,
          2
        );
      }
      if (vec.expectedAfterStrandingRatio !== undefined) {
        expect(res.afterStranding.strandingRatio).toBeCloseTo(
          vec.expectedAfterStrandingRatio,
          4
        );
      }
    }
  );

  it("Karpenter consolidation & cluster stranding vector matches exact before/after parity", () => {
    const k = VECTORS.karpenterConsolidationAndStrandingVectors;
    const cons = consolidateCluster({
      scenarioId: k.flagshipScenario,
      enableSpotRightSizing: true,
      enforceNvLinkTopology: true,
    });

    const beforeStr = computeStrandingMetrics(cons.beforeFragmented.nodes);
    const afterStr = computeStrandingMetrics(cons.afterConsolidated.nodes);

    expect(beforeStr.occupiedNodes).toBe(k.beforeFragmented.occupiedNodes);
    expect(beforeStr.allocatedPhysicalGpus).toBe(k.beforeFragmented.allocatedPhysicalGpus);
    expect(beforeStr.effectiveUsedGpus).toBeCloseTo(k.beforeFragmented.effectiveUsedGpus, 4);
    expect(beforeStr.strandedGpuCapacity).toBeCloseTo(k.beforeFragmented.strandedGpuCapacity, 4);
    expect(beforeStr.migPackingWasteGpus).toBeCloseTo(k.beforeFragmented.migPackingWasteGpus, 4);
    expect(cons.beforeFragmented.summary.clusterGpuUtilizationPct).toBeCloseTo(
      k.beforeFragmented.clusterGpuUtilizationPct,
      2
    );
    expect(cons.beforeFragmented.summary.fragmentationIndex).toBeCloseTo(
      k.beforeFragmented.fragmentationIndex,
      3
    );
    expect(beforeStr.strandingRatio).toBeCloseTo(k.beforeFragmented.strandingRatio, 4);
    expect(cons.beforeFragmented.summary.totalHourlyCostUsd).toBeCloseTo(
      k.beforeFragmented.totalHourlyCostUsd,
      2
    );

    expect(cons.afterConsolidated.summary.activeNodes).toBe(k.afterConsolidated.activeNodes);
    expect(cons.afterConsolidated.summary.poweredDownNodes).toBe(k.afterConsolidated.poweredDownNodes);
    expect(afterStr.occupiedNodes).toBe(k.afterConsolidated.occupiedNodes);
    expect(afterStr.allocatedPhysicalGpus).toBe(k.afterConsolidated.allocatedPhysicalGpus);
    expect(afterStr.effectiveUsedGpus).toBeCloseTo(k.afterConsolidated.effectiveUsedGpus, 4);
    expect(afterStr.strandedGpuCapacity).toBeCloseTo(k.afterConsolidated.strandedGpuCapacity, 4);
    expect(afterStr.migPackingWasteGpus).toBeCloseTo(k.afterConsolidated.migPackingWasteGpus, 4);
    expect(cons.afterConsolidated.summary.clusterGpuUtilizationPct).toBeCloseTo(
      k.afterConsolidated.clusterGpuUtilizationPct,
      2
    );
    expect(cons.afterConsolidated.summary.fragmentationIndex).toBeCloseTo(
      k.afterConsolidated.fragmentationIndex,
      3
    );
    expect(afterStr.strandingRatio).toBeCloseTo(k.afterConsolidated.strandingRatio, 4);
    expect(cons.afterConsolidated.summary.nvLinkLocalityPct).toBeCloseTo(
      k.afterConsolidated.nvLinkLocalityPct,
      2
    );
    expect(cons.afterConsolidated.summary.totalHourlyCostUsd).toBeCloseTo(
      k.afterConsolidated.totalHourlyCostUsd,
      2
    );
    expect(cons.afterConsolidated.summary.spotNodeCount).toBe(k.afterConsolidated.spotNodeCount);
    expect(cons.afterConsolidated.summary.onDemandNodeCount).toBe(k.afterConsolidated.onDemandNodeCount);

    expect(cons.nodesPoweredDown).toBe(k.savings.nodesPoweredDown);
    expect(cons.podsEvictedAndRepacked).toBe(k.savings.podsEvictedAndRepacked);
    expect(cons.nodesConvertedToSpot).toBe(k.savings.nodesConvertedToSpot);
    expect(cons.hourlySavingsUsd).toBeCloseTo(k.savings.hourlySavingsUsd, 2);
    expect(cons.costSavingsPct).toBeCloseTo(k.savings.costSavingsPct, 2);
    expect(cons.monthlySavingsUsd).toBeCloseTo(k.savings.monthlySavingsUsd, 2);
    expect(cons.annualSavingsUsd).toBeCloseTo(k.savings.annualSavingsUsd, 2);
    expect(cons.gpuUtilizationGainPct).toBeCloseTo(k.savings.gpuUtilizationGainPct, 2);
    expect(cons.fragmentationReductionPct).toBeCloseTo(k.savings.fragmentationReductionPct, 2);
  });
});
