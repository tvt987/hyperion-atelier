import { describe, expect, it } from "vitest";
import { AVAILABLE_SCENARIOS, createDefaultClusterNodes } from "../clusterPresets";
import {
  computeStrandingMetrics,
  createDefaultPdbs,
  evaluateNodeDrain,
} from "../pdbDrainTwin";
import { scheduleWorkload } from "../schedulerTwin";
import type { PodDisruptionBudgetSpec, TolerationSpec, WorkloadPodSpec } from "../types";

const h100Tol = (): TolerationSpec[] => [
  { key: "nvidia.com/gpu", value: "h100", operator: "Equal", effect: "NoSchedule" },
];

describe("PodDisruptionBudget Safe Drain Quorum & Stranding Ratio Engine", () => {
  it("provides deterministic built-in PDB rules covering FSDP, vLLM, MIG, and Blackwell workloads", () => {
    const pdbs = createDefaultPdbs();
    expect(pdbs.length).toBeGreaterThanOrEqual(8);
    expect(pdbs.some((p) => p.pdbName === "pdb-llama3-fsdp" && p.minAvailable === 2)).toBe(true);
    expect(pdbs.some((p) => p.pdbName === "pdb-vllm-qwen-ha" && p.minAvailable === 1)).toBe(true);
    expect(pdbs.some((p) => p.pdbName === "pdb-bge-m3-embed" && p.maxUnavailable === 6)).toBe(true);
  });

  it("blocks draining gpu-h100-a1 when pdb-llama3-fsdp requires minAvailable 2/2", () => {
    const res = evaluateNodeDrain({
      scenarioId: "llm-training-mig-mix",
      targetNodeId: "gpu-h100-a1",
    });
    expect(res.drainAllowed).toBe(false);
    expect(res.pdbBlockedPods).toBe(1);
    expect(res.evictedAndRescheduled).toBe(0);
    expect(res.summaryReason).toContain("BLOCKED");
    const fsdpCheck = res.pdbChecks.find((c) => c.pdbName === "pdb-llama3-fsdp");
    expect(fsdpCheck?.quorumSatisfied).toBe(false);
    expect(fsdpCheck?.disruptionsAllowed).toBe(0);
    expect(fsdpCheck?.remainingHealthyAfterDrain).toBe(1);
  });

  it("blocks draining gpu-h100-a2 for symmetric FSDP gang protection", () => {
    const res = evaluateNodeDrain({
      scenarioId: "llm-training-mig-mix",
      targetNodeId: "gpu-h100-a2",
    });
    expect(res.drainAllowed).toBe(false);
    expect(res.pdbBlockedPods).toBe(1);
  });

  it("allows draining gpu-h100-b2 and migrates all 8 MIG pods onto peer H100 node", () => {
    const res = evaluateNodeDrain({
      scenarioId: "llm-training-mig-mix",
      targetNodeId: "gpu-h100-b2",
    });
    expect(res.drainAllowed).toBe(true);
    expect(res.podsOnTargetNode).toBe(8);
    expect(res.evictedAndRescheduled).toBe(8);
    expect(res.pdbBlockedPods).toBe(0);
    expect(res.capacityStrandedPods).toBe(0);
    expect(res.migrationRoutes.every((r) => r.rescheduled && r.toNodeId === "gpu-h100-d1")).toBe(
      true
    );
  });

  it("allows draining gpu-h100-a1 when custom PDB relaxes minAvailable from 2 to 1", () => {
    const relaxedPdbs: PodDisruptionBudgetSpec[] = [
      { pdbName: "pdb-llama3-relaxed", workloadName: "llama3-70b-fsdp", minAvailable: 1 },
    ];
    const res = evaluateNodeDrain({
      scenarioId: "llm-training-mig-mix",
      targetNodeId: "gpu-h100-a1",
      pdbs: relaxedPdbs,
    });
    expect(res.drainAllowed).toBe(true);
    expect(res.evictedAndRescheduled).toBe(1);
    expect(res.migrationRoutes[0].toNodeId).toBe("gpu-h100-d1");
  });

  it("blocks draining when maxUnavailable is 0", () => {
    const strictPdb: PodDisruptionBudgetSpec[] = [
      { pdbName: "pdb-zero-disrupt", workloadName: "bge-m3-embed", maxUnavailable: 0 },
    ];
    const res = evaluateNodeDrain({
      scenarioId: "llm-training-mig-mix",
      targetNodeId: "gpu-h100-b2",
      pdbs: strictPdb,
    });
    expect(res.drainAllowed).toBe(false);
    expect(res.pdbBlockedPods).toBe(6);
    expect(res.pdbChecks[0].disruptionsAllowed).toBe(0);
    expect(res.pdbChecks[0].effectiveMinAvailable).toBe(6);
  });

  it("defers drain when PDB passes but peer nodes lack spare GPU capacity", () => {
    const singleNode = [createDefaultClusterNodes()[0]];
    const pod: WorkloadPodSpec = {
      podId: "solo-gpu-pod",
      workloadName: "solo-svc",
      namespace: "prod",
      podGroupName: null,
      priority: 700,
      cpuCores: 32,
      ramGiB: 256,
      gpuCount: 4,
      migProfile: "None",
      requiredGpuArch: "H100_80GB",
      requireNvLinkDomain: false,
      spotEligible: true,
      tolerations: h100Tol(),
    };
    const res = evaluateNodeDrain({
      targetNodeId: "gpu-h100-a1",
      customNodes: singleNode,
      customPods: [pod],
      pdbs: [{ pdbName: "pdb-solo", workloadName: "solo-svc", minAvailable: 0 }],
    });
    expect(res.drainAllowed).toBe(false);
    expect(res.pdbBlockedPods).toBe(0);
    expect(res.capacityStrandedPods).toBe(1);
    expect(res.summaryReason).toContain("DEFERRED");
  });

  it("handles empty idle node drain cleanly with 0 migrations", () => {
    const res = evaluateNodeDrain({
      scenarioId: "llm-training-mig-mix",
      targetNodeId: "gpu-h100-d1",
    });
    expect(res.drainAllowed).toBe(true);
    expect(res.podsOnTargetNode).toBe(0);
    expect(res.migrationRoutes).toHaveLength(0);
  });

  it("handles unknown targetNodeId gracefully without throwing", () => {
    const res = evaluateNodeDrain({
      scenarioId: "llm-training-mig-mix",
      targetNodeId: "non-existent-node-99",
    });
    expect(res.drainAllowed).toBe(true);
    expect(res.podsOnTargetNode).toBe(0);
    expect(res.summaryReason).toContain("not found");
  });

  it.each(AVAILABLE_SCENARIOS)(
    "computes strictly lower strandingRatio under MostAllocated+MIG vs LeastAllocated for %s",
    (scenarioId) => {
      const packed = scheduleWorkload({
        scenarioId,
        strategy: "MostAllocated",
        enableGangScheduling: true,
        enableMigPacking: true,
      });
      const fragmented = scheduleWorkload({
        scenarioId,
        strategy: "LeastAllocated",
        enableGangScheduling: false,
        enableMigPacking: false,
      });

      const packedMetrics = computeStrandingMetrics(packed.nodes);
      const fragMetrics = computeStrandingMetrics(fragmented.nodes);

      expect(packedMetrics.strandingRatio).toBeLessThan(fragMetrics.strandingRatio);
      expect(packedMetrics.strandingRatio).toBeGreaterThanOrEqual(0);
      expect(packedMetrics.strandingRatio).toBeLessThanOrEqual(1);
      expect(packedMetrics.migPackingWasteGpus).toBeLessThanOrEqual(fragMetrics.migPackingWasteGpus);
    }
  );

  it("returns zero stranding ratio when cluster has zero occupied nodes", () => {
    const empty = scheduleWorkload({
      customPods: [
        {
          podId: "blocked",
          workloadName: "blocked",
          namespace: "default",
          podGroupName: null,
          priority: 100,
          cpuCores: 8,
          ramGiB: 64,
          gpuCount: 1,
          migProfile: "None",
          requiredGpuArch: "H100_80GB",
          requireNvLinkDomain: false,
          spotEligible: true,
          tolerations: [],
        },
      ],
      enableGangScheduling: false,
    });
    const stranding = computeStrandingMetrics(empty.nodes);
    expect(stranding.occupiedNodes).toBe(0);
    expect(stranding.strandingRatio).toBe(0);
    expect(stranding.effectiveUsedGpus).toBe(0);
  });

  it.each(["gpu-h100-a1", "gpu-h100-a2", "gpu-h100-b1", "gpu-h100-b2", "gpu-b200-c1", "gpu-b200-c2", "gpu-h100-d1", "gpu-h100-d2"])(
    "evaluates PDB drain deterministically on every cluster sled (%s)",
    (nodeId) => {
      const res = evaluateNodeDrain({
        scenarioId: "llm-training-mig-mix",
        targetNodeId: nodeId,
      });
      expect(res.targetNodeId).toBe(nodeId);
      expect(res.evictedAndRescheduled + res.pdbBlockedPods + res.capacityStrandedPods).toBeLessThanOrEqual(
        res.podsOnTargetNode
      );
      expect(res.beforeStranding.occupiedNodes).toBe(5);
    }
  );
});
