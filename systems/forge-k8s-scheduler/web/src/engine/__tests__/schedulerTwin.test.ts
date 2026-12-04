import { describe, expect, it } from "vitest";
import {
  AVAILABLE_SCENARIOS,
  createDefaultClusterNodes,
  createScenarioWorkloads,
} from "../clusterPresets";
import {
  effectiveGpuDemand,
  maxSlicesForMig,
  modeNameForMig,
  scheduleWorkload,
} from "../schedulerTwin";
import type { TolerationSpec, WorkloadPodSpec } from "../types";

const h100Tol = (): TolerationSpec[] => [
  { key: "nvidia.com/gpu", value: "h100", operator: "Equal", effect: "NoSchedule" },
];

describe("KubeSchedulerEngine TypeScript Twin", () => {
  it("packs onto fewer active nodes under MostAllocated than LeastAllocated", () => {
    const most = scheduleWorkload({
      scenarioId: "llm-training-mig-mix",
      strategy: "MostAllocated",
      enableGangScheduling: true,
      enableMigPacking: true,
      enforceNvLinkTopology: true,
    });
    const least = scheduleWorkload({
      scenarioId: "llm-training-mig-mix",
      strategy: "LeastAllocated",
      enableGangScheduling: false,
      enableMigPacking: false,
      enforceNvLinkTopology: false,
    });

    const mostUsed = most.nodes.filter((n) => n.assignedPodIds.length > 0).length;
    const leastUsed = least.nodes.filter((n) => n.assignedPodIds.length > 0).length;
    expect(mostUsed).toBeLessThan(leastUsed);
    expect(most.summary.scheduledPods).toBe(least.summary.scheduledPods);
  });

  it("achieves lower fragmentation index under MostAllocated than LeastAllocated", () => {
    const most = scheduleWorkload({
      scenarioId: "llm-training-mig-mix",
      strategy: "MostAllocated",
      enableGangScheduling: true,
      enableMigPacking: true,
    });
    const least = scheduleWorkload({
      scenarioId: "llm-training-mig-mix",
      strategy: "LeastAllocated",
      enableGangScheduling: false,
      enableMigPacking: false,
    });
    expect(most.summary.fragmentationIndex).toBeLessThan(
      least.summary.fragmentationIndex
    );
  });

  it("rejects pod missing NoSchedule taint toleration", () => {
    const pod: WorkloadPodSpec = {
      podId: "untolerated",
      workloadName: "app",
      namespace: "default",
      podGroupName: null,
      priority: 500,
      cpuCores: 8,
      ramGiB: 64,
      gpuCount: 1,
      migProfile: "None",
      requiredGpuArch: "H100_80GB",
      requireNvLinkDomain: false,
      spotEligible: true,
      tolerations: [],
    };
    const res = scheduleWorkload({ customPods: [pod], enableGangScheduling: false });
    expect(res.placements[0].scheduled).toBe(false);
    expect(
      res.placements[0].filterRejections.some((r) => r.pluginName === "TaintToleration")
    ).toBe(true);
  });

  it("allows Exists operator toleration on tainted GPU nodes", () => {
    const pod: WorkloadPodSpec = {
      podId: "exists-tol",
      workloadName: "app",
      namespace: "default",
      podGroupName: null,
      priority: 500,
      cpuCores: 8,
      ramGiB: 64,
      gpuCount: 1,
      migProfile: "None",
      requiredGpuArch: "H100_80GB",
      requireNvLinkDomain: false,
      spotEligible: true,
      tolerations: [
        { key: "nvidia.com/gpu", value: "", operator: "Exists", effect: "NoSchedule" },
      ],
    };
    const res = scheduleWorkload({ customPods: [pod], enableGangScheduling: false });
    expect(res.placements[0].scheduled).toBe(true);
  });

  it("rejects B200 pod when only H100 nodes exist", () => {
    const h100Nodes = createDefaultClusterNodes().filter(
      (n) => n.gpuArch === "H100_80GB"
    );
    const b200Pod: WorkloadPodSpec = {
      podId: "b200-pod",
      workloadName: "fp4",
      namespace: "ml",
      podGroupName: null,
      priority: 900,
      cpuCores: 64,
      ramGiB: 512,
      gpuCount: 4,
      migProfile: "None",
      requiredGpuArch: "B200_192GB",
      requireNvLinkDomain: true,
      spotEligible: false,
      tolerations: [
        { key: "nvidia.com/gpu", value: "b200", operator: "Equal", effect: "NoSchedule" },
      ],
    };
    const res = scheduleWorkload({
      customNodes: h100Nodes,
      customPods: [b200Pod],
      enableGangScheduling: false,
    });
    expect(res.placements[0].scheduled).toBe(false);
  });

  it("rejects pod requesting more CPU cores than node capacity", () => {
    const pod: WorkloadPodSpec = {
      podId: "cpu-overflow",
      workloadName: "cpu",
      namespace: "ml",
      podGroupName: null,
      priority: 500,
      cpuCores: 512,
      ramGiB: 64,
      gpuCount: 1,
      migProfile: "None",
      requiredGpuArch: "H100_80GB",
      requireNvLinkDomain: false,
      spotEligible: true,
      tolerations: h100Tol(),
    };
    const res = scheduleWorkload({ customPods: [pod], enableGangScheduling: false });
    expect(res.placements[0].scheduled).toBe(false);
    expect(
      res.placements[0].filterRejections.some((r) => r.reason.includes("CPU"))
    ).toBe(true);
  });

  it("rejects pod requesting more RAM GiB than node capacity", () => {
    const pod: WorkloadPodSpec = {
      podId: "ram-overflow",
      workloadName: "ram",
      namespace: "ml",
      podGroupName: null,
      priority: 500,
      cpuCores: 16,
      ramGiB: 4096,
      gpuCount: 1,
      migProfile: "None",
      requiredGpuArch: "H100_80GB",
      requireNvLinkDomain: false,
      spotEligible: true,
      tolerations: h100Tol(),
    };
    const res = scheduleWorkload({ customPods: [pod], enableGangScheduling: false });
    expect(res.placements[0].scheduled).toBe(false);
    expect(
      res.placements[0].filterRejections.some((r) => r.reason.includes("RAM"))
    ).toBe(true);
  });

  it("rejects single pod requesting more than 8 GPUs per tray", () => {
    const pod: WorkloadPodSpec = {
      podId: "gpu-16",
      workloadName: "oversized",
      namespace: "ml",
      podGroupName: null,
      priority: 500,
      cpuCores: 64,
      ramGiB: 512,
      gpuCount: 16,
      migProfile: "None",
      requiredGpuArch: "H100_80GB",
      requireNvLinkDomain: true,
      spotEligible: false,
      tolerations: h100Tol(),
    };
    const res = scheduleWorkload({ customPods: [pod], enableGangScheduling: false });
    expect(res.placements[0].scheduled).toBe(false);
  });

  it("packs 7 MIG 1g.10gb pods onto 1 physical GPU when MIG packing is enabled", () => {
    const singleNode = [createDefaultClusterNodes()[0]];
    const migPods: WorkloadPodSpec[] = Array.from({ length: 7 }, (_, i) => ({
      podId: `mig-${i}`,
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
    }));
    const res = scheduleWorkload({
      customNodes: singleNode,
      customPods: migPods,
      strategy: "MostAllocated",
      enableMigPacking: true,
      enableGangScheduling: false,
    });
    expect(res.placements.every((p) => p.scheduled)).toBe(true);
    expect(res.nodes[0].allocatedPhysicalGpus).toBe(1);
    expect(res.nodes[0].gpuSlots[0].usedSlices).toBe(7);
    expect(res.nodes[0].gpuSlots[0].mode).toBe("Mig1g10gb");
  });

  it("consumes 7 physical GPUs for 7 MIG pods when MIG packing is disabled", () => {
    const singleNode = [createDefaultClusterNodes()[0]];
    const migPods: WorkloadPodSpec[] = Array.from({ length: 7 }, (_, i) => ({
      podId: `mig-${i}`,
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
    }));
    const res = scheduleWorkload({
      customNodes: singleNode,
      customPods: migPods,
      strategy: "LeastAllocated",
      enableMigPacking: false,
      enableGangScheduling: false,
    });
    expect(res.nodes[0].allocatedPhysicalGpus).toBe(7);
  });

  it("packs 2 MIG 3g.40gb pods onto 1 GPU and spills 3rd onto next slot", () => {
    const singleNode = [createDefaultClusterNodes()[0]];
    const pods: WorkloadPodSpec[] = Array.from({ length: 3 }, (_, i) => ({
      podId: `vlm-${i}`,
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
    }));
    const res = scheduleWorkload({
      customNodes: singleNode,
      customPods: pods,
      strategy: "MostAllocated",
      enableMigPacking: true,
      enableGangScheduling: false,
    });
    expect(res.nodes[0].allocatedPhysicalGpus).toBe(2);
    expect(res.nodes[0].gpuSlots[0].usedSlices).toBe(2);
    expect(res.nodes[0].gpuSlots[1].usedSlices).toBe(1);
  });

  it("prevents full-GPU pod from sharing a MIG-partitioned physical GPU", () => {
    const singleNode = [createDefaultClusterNodes()[0]];
    const pods: WorkloadPodSpec[] = [
      {
        podId: "mig-0",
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
      },
      {
        podId: "full-8",
        workloadName: "train",
        namespace: "ml",
        podGroupName: null,
        priority: 900,
        cpuCores: 64,
        ramGiB: 512,
        gpuCount: 8,
        migProfile: "None",
        requiredGpuArch: "H100_80GB",
        requireNvLinkDomain: true,
        spotEligible: false,
        tolerations: h100Tol(),
      },
    ];
    const res = scheduleWorkload({
      customNodes: singleNode,
      customPods: pods,
      enableGangScheduling: false,
      enableMigPacking: true,
    });
    expect(res.placements[0].scheduled).toBe(true);
    expect(res.placements[1].scheduled).toBe(false);
  });

  it("spreads HA replicas across distinct availability zones via TopologySpreadConstraints", () => {
    const pods: WorkloadPodSpec[] = Array.from({ length: 3 }, (_, i) => ({
      podId: `ha-${i}`,
      workloadName: "ha-api",
      namespace: "prod",
      podGroupName: null,
      priority: 800,
      cpuCores: 16,
      ramGiB: 128,
      gpuCount: 1,
      migProfile: "None",
      requiredGpuArch: "H100_80GB",
      requireNvLinkDomain: false,
      spotEligible: false,
      tolerations: h100Tol(),
      topologySpread: { topologyKey: "topology.kubernetes.io/zone", maxSkew: 1 },
    }));
    const res = scheduleWorkload({
      customPods: pods,
      strategy: "LeastAllocated",
      enableGangScheduling: false,
    });
    const nodeMap = new Map(res.nodes.map((n) => [n.nodeId, n.zone]));
    const zones = new Set(
      res.placements.map((p) => nodeMap.get(p.assignedNodeId!)).filter(Boolean)
    );
    expect(zones.size).toBe(3);
  });

  it("places multi-node gang inside same NVLink switch domain", () => {
    const gang: WorkloadPodSpec[] = [0, 1].map((i) => ({
      podId: `gang-${i}`,
      workloadName: "llama-fsdp",
      namespace: "ml",
      podGroupName: "pg-nvlink",
      priority: 1000,
      cpuCores: 128,
      ramGiB: 1024,
      gpuCount: 8,
      migProfile: "None",
      requiredGpuArch: "H100_80GB",
      requireNvLinkDomain: true,
      spotEligible: false,
      tolerations: h100Tol(),
    }));
    const res = scheduleWorkload({
      customPods: gang,
      strategy: "MostAllocated",
      enableGangScheduling: true,
      enforceNvLinkTopology: true,
    });
    expect(res.placements.every((p) => p.scheduled)).toBe(true);
    expect(res.placements[0].assignedNvLinkDomain).toBe(
      res.placements[1].assignedNvLinkDomain
    );
    expect(res.summary.nvLinkLocalityPct).toBe(100);
  });

  it("rolls back entire PodGroup atomically when cluster lacks capacity for all members", () => {
    const twoNodes = createDefaultClusterNodes().slice(0, 2);
    const oversizedGang: WorkloadPodSpec[] = [0, 1, 2].map((i) => ({
      podId: `g-${i}`,
      workloadName: "huge",
      namespace: "ml",
      podGroupName: "pg-24gpu",
      priority: 1000,
      cpuCores: 128,
      ramGiB: 1024,
      gpuCount: 8,
      migProfile: "None",
      requiredGpuArch: "H100_80GB",
      requireNvLinkDomain: true,
      spotEligible: false,
      tolerations: h100Tol(),
    }));
    const res = scheduleWorkload({
      customNodes: twoNodes,
      customPods: oversizedGang,
      enableGangScheduling: true,
    });
    expect(res.placements.every((p) => !p.scheduled)).toBe(true);
    expect(
      res.placements.every((p) => p.reason.includes("GangAtomicRollback"))
    ).toBe(true);
    expect(res.nodes.every((n) => n.assignedPodIds.length === 0)).toBe(true);
  });

  it("allows partial placement when gang scheduling is disabled", () => {
    const twoNodes = createDefaultClusterNodes().slice(0, 2);
    const oversizedGang: WorkloadPodSpec[] = [0, 1, 2].map((i) => ({
      podId: `g-${i}`,
      workloadName: "huge",
      namespace: "ml",
      podGroupName: "pg-24gpu",
      priority: 1000,
      cpuCores: 128,
      ramGiB: 1024,
      gpuCount: 8,
      migProfile: "None",
      requiredGpuArch: "H100_80GB",
      requireNvLinkDomain: true,
      spotEligible: false,
      tolerations: h100Tol(),
    }));
    const res = scheduleWorkload({
      customNodes: twoNodes,
      customPods: oversizedGang,
      enableGangScheduling: false,
    });
    expect(res.summary.scheduledPods).toBe(2);
    expect(res.summary.pendingPods).toBe(1);
  });

  it("computes MIG helper metadata and effective GPU demand accurately", () => {
    expect(maxSlicesForMig("Mig1g10gb")).toBe(7);
    expect(maxSlicesForMig("Mig3g40gb")).toBe(2);
    expect(maxSlicesForMig("None")).toBe(1);
    expect(modeNameForMig("Mig1g10gb")).toBe("Mig1g10gb");
    expect(modeNameForMig("Mig3g40gb")).toBe("Mig3g40gb");
    expect(modeNameForMig("None")).toBe("FullGpu");

    const base = createScenarioWorkloads("llm-training-mig-mix")[0];
    expect(effectiveGpuDemand(base)).toBe(8);
    expect(effectiveGpuDemand({ ...base, gpuCount: 1, migProfile: "Mig1g10gb" })).toBeCloseTo(
      1 / 7,
      5
    );
    expect(effectiveGpuDemand({ ...base, gpuCount: 1, migProfile: "Mig3g40gb" })).toBeCloseTo(
      3 / 7,
      5
    );
  });

  it("keeps all plugin score breakdowns within [0, 100]", () => {
    const res = scheduleWorkload({ scenarioId: "llm-training-mig-mix" });
    for (const p of res.placements) {
      expect(p.winningScore).toBeGreaterThanOrEqual(0);
      expect(p.winningScore).toBeLessThanOrEqual(100);
      for (const s of p.candidateScores) {
        expect(s.nodeResourcesFitScore).toBeGreaterThanOrEqual(0);
        expect(s.nodeResourcesFitScore).toBeLessThanOrEqual(100);
        expect(s.weightedTotalScore).toBeGreaterThanOrEqual(0);
        expect(s.weightedTotalScore).toBeLessThanOrEqual(100);
      }
    }
  });

  it.each(AVAILABLE_SCENARIOS)(
    "schedules all pods cleanly for built-in scenario %s",
    (scenarioId) => {
      const res = scheduleWorkload({
        scenarioId,
        strategy: "MostAllocated",
        enableGangScheduling: true,
        enableMigPacking: true,
      });
      expect(res.scenarioId).toBe(scenarioId);
      expect(res.summary.pendingPods).toBe(0);
      expect(res.summary.scheduledPods).toBeGreaterThan(0);
      expect(res.summary.totalNodes).toBe(8);
    }
  );
});
