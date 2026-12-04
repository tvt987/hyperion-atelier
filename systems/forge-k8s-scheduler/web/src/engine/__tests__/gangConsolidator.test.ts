import { describe, expect, it } from "vitest";
import { AVAILABLE_SCENARIOS, createScenarioWorkloads } from "../clusterPresets";
import { compareGangDeadlock, consolidateCluster } from "../gangConsolidatorTwin";

describe("GangScheduler & KarpenterConsolidator TypeScript Twin", () => {
  it("demonstrates >= 2 deadlocked gangs under Naive vs 0 under Atomic Gang Scheduler", () => {
    const res = compareGangDeadlock({ availableH100Nodes: 4, allowPreemption: true });
    expect(res.totalClusterGpus).toBe(32);
    expect(res.naivePodByPod.deadlockedGangs).toBeGreaterThanOrEqual(2);
    expect(res.naivePodByPod.deadlockedWastedGpus).toBeGreaterThanOrEqual(16);
    expect(res.atomicGangScheduler.deadlockedGangs).toBe(0);
    expect(res.atomicGangScheduler.deadlockedWastedGpus).toBe(0);
    expect(res.deadlocksEliminated).toBeGreaterThanOrEqual(2);
    expect(res.goodputGainPct).toBeGreaterThan(30);
    expect(res.atomicGangScheduler.effectiveClusterGoodputPct).toBe(100);
  });

  it.each([2, 3, 4, 5, 6, 8])(
    "never deadlocks under Atomic Gang Scheduler on %i H100 nodes",
    (nodes) => {
      const res = compareGangDeadlock({ availableH100Nodes: nodes, allowPreemption: true });
      expect(res.totalClusterGpus).toBe(nodes * 8);
      expect(res.atomicGangScheduler.deadlockedGangs).toBe(0);
      expect(res.atomicGangScheduler.deadlockedWastedGpus).toBe(0);
      expect(res.atomicGangScheduler.effectiveClusterGoodputPct).toBeGreaterThanOrEqual(
        res.naivePodByPod.effectiveClusterGoodputPct
      );
    }
  );

  it("clamps node count into valid [2, 8] range", () => {
    expect(compareGangDeadlock({ availableH100Nodes: 0 }).totalClusterGpus).toBe(16);
    expect(compareGangDeadlock({ availableH100Nodes: 20 }).totalClusterGpus).toBe(64);
  });

  it("respects allowPreemption toggle", () => {
    const withPreempt = compareGangDeadlock({ availableH100Nodes: 4, allowPreemption: true });
    const noPreempt = compareGangDeadlock({ availableH100Nodes: 4, allowPreemption: false });
    expect(withPreempt.atomicGangScheduler.preemptedPods).toBeGreaterThanOrEqual(1);
    expect(noPreempt.atomicGangScheduler.preemptedPods).toBe(0);
  });

  it("emits descriptive deadlock and atomic admission timeline events", () => {
    const res = compareGangDeadlock({ availableH100Nodes: 4, allowPreemption: true });
    expect(res.naivePodByPod.timelineEvents.some((e) => e.includes("DEADLOCK"))).toBe(true);
    expect(
      res.atomicGangScheduler.timelineEvents.some((e) => e.includes("Atomic ADMIT"))
    ).toBe(true);
  });

  it("handles custom competing gangs with 0 deadlocks atomically", () => {
    const res = compareGangDeadlock({
      availableH100Nodes: 3,
      allowPreemption: true,
      customGangs: [
        {
          podGroupName: "pg-a",
          modelName: "Model A",
          minMember: 2,
          gpusPerPod: 8,
          cpuPerPod: 128,
          ramGiBPerPod: 1024,
          priority: 1000,
          gpuArch: "H100_80GB",
          requireNvLink: true,
        },
        {
          podGroupName: "pg-b",
          modelName: "Model B",
          minMember: 2,
          gpusPerPod: 8,
          cpuPerPod: 128,
          ramGiBPerPod: 1024,
          priority: 800,
          gpuArch: "H100_80GB",
          requireNvLink: true,
        },
        {
          podGroupName: "pg-c",
          modelName: "Model C",
          minMember: 2,
          gpusPerPod: 4,
          cpuPerPod: 64,
          ramGiBPerPod: 512,
          priority: 600,
          gpuArch: "H100_80GB",
          requireNvLink: true,
        },
      ],
    });
    expect(res.naivePodByPod.deadlockedGangs).toBeGreaterThanOrEqual(2);
    expect(res.atomicGangScheduler.deadlockedGangs).toBe(0);
    expect(res.atomicGangScheduler.productiveGpus).toBe(24);
  });

  it("saves >= 38% FinOps cost and powers down >= 2 idle nodes on flagship scenario", () => {
    const res = consolidateCluster({
      scenarioId: "llm-training-mig-mix",
      enableSpotRightSizing: true,
      enforceNvLinkTopology: true,
    });
    expect(res.nodesPoweredDown).toBeGreaterThanOrEqual(2);
    expect(res.costSavingsPct).toBeGreaterThanOrEqual(38.0);
    expect(res.hourlySavingsUsd).toBeGreaterThan(300);
    expect(res.gpuUtilizationGainPct).toBeGreaterThan(15);
    expect(res.fragmentationReductionPct).toBeGreaterThan(0);
  });

  it.each(AVAILABLE_SCENARIOS)(
    "reduces hourly cost and powers down idle nodes for %s",
    (scenarioId) => {
      const res = consolidateCluster({ scenarioId, enableSpotRightSizing: true });
      expect(res.afterConsolidated.summary.totalHourlyCostUsd).toBeLessThan(
        res.beforeFragmented.summary.totalHourlyCostUsd
      );
      expect(res.nodesPoweredDown).toBeGreaterThanOrEqual(1);
      expect(res.afterConsolidated.summary.pendingPods).toBe(0);
    }
  );

  it("keeps zero Spot conversions when enableSpotRightSizing is false while still consolidating nodes", () => {
    const res = consolidateCluster({
      scenarioId: "llm-training-mig-mix",
      enableSpotRightSizing: false,
    });
    expect(res.nodesConvertedToSpot).toBe(0);
    expect(res.afterConsolidated.summary.spotNodeCount).toBe(0);
    expect(res.nodesPoweredDown).toBeGreaterThanOrEqual(2);
    expect(res.hourlySavingsUsd).toBeGreaterThan(200);
  });

  it("sets hourly cost of powered-down nodes to exactly $0", () => {
    const res = consolidateCluster({ scenarioId: "llm-training-mig-mix" });
    const poweredDown = res.afterConsolidated.nodes.filter(
      (n) => n.powerState === "PoweredDown"
    );
    expect(poweredDown.length).toBeGreaterThan(0);
    for (const node of poweredDown) {
      expect(node.hourlyCostUsd).toBe(0);
      expect(node.assignedPodIds.length).toBe(0);
    }
  });

  it("never drifts a node hosting non-spot-eligible pods onto Spot capacity", () => {
    const res = consolidateCluster({
      scenarioId: "llm-training-mig-mix",
      enableSpotRightSizing: true,
    });
    const podMap = new Map(
      createScenarioWorkloads("llm-training-mig-mix").map((p) => [p.podId, p])
    );
    for (const node of res.afterConsolidated.nodes.filter(
      (n) => n.capacityType === "Spot"
    )) {
      expect(node.assignedPodIds.length).toBeGreaterThan(0);
      for (const pid of node.assignedPodIds) {
        expect(podMap.get(pid)?.spotEligible).toBe(true);
      }
    }
  });

  it("computes exact 730h monthly and 8760h annual FinOps savings", () => {
    const res = consolidateCluster({ scenarioId: "spot-finops-consolidate" });
    expect(res.monthlySavingsUsd).toBeCloseTo(res.hourlySavingsUsd * 730, 1);
    expect(res.annualSavingsUsd).toBeCloseTo(res.hourlySavingsUsd * 8760, 1);
  });

  it("tracks consistent action counts across EvictAndRepackPod, PowerDownEmptyNode & RightSizeToSpot", () => {
    const res = consolidateCluster({ scenarioId: "llm-training-mig-mix" });
    expect(
      res.actions.filter((a) => a.actionType === "PowerDownEmptyNode").length
    ).toBe(res.nodesPoweredDown);
    expect(
      res.actions.filter((a) => a.actionType === "EvictAndRepackPod").length
    ).toBe(res.podsEvictedAndRepacked);
    expect(
      res.actions.filter((a) => a.actionType === "RightSizeToSpot").length
    ).toBe(res.nodesConvertedToSpot);
  });
});
