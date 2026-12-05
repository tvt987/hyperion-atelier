import {
  DEFAULT_SCENARIO_ID,
  createDefaultClusterNodes,
  createScenarioWorkloads,
} from "./clusterPresets";
import { rescheduleEvictedPods, scheduleWorkload } from "./schedulerTwin";
import type {
  ClusterStrandingMetrics,
  EvaluateNodeDrainRequest,
  EvaluateNodeDrainResponse,
  NodeAllocationSnapshot,
  PdbEvaluationItem,
  PodDisruptionBudgetSpec,
  PodMigrationRoute,
  ScheduleWorkloadRequest,
} from "./types";

function roundTo(val: number, decimals: number): number {
  const factor = Math.pow(10, decimals);
  return Math.round(val * factor) / factor;
}

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

function ordinalCompare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function createDefaultPdbs(): PodDisruptionBudgetSpec[] {
  return [
    { pdbName: "pdb-llama3-fsdp", workloadName: "llama3-70b-fsdp", minAvailable: 2, maxUnavailable: null },
    { pdbName: "pdb-vllm-qwen-ha", workloadName: "vllm-qwen-72b", minAvailable: 1, maxUnavailable: null },
    { pdbName: "pdb-bge-m3-embed", workloadName: "bge-m3-embed", minAvailable: null, maxUnavailable: 6 },
    { pdbName: "pdb-qwen2-vl-7b", workloadName: "qwen2-vl-7b", minAvailable: null, maxUnavailable: 2 },
    { pdbName: "pdb-deepseek-fp4", workloadName: "deepseek-r1-fp4", minAvailable: 2, maxUnavailable: null },
    { pdbName: "pdb-rlhf-reward", workloadName: "rlhf-reward-v2", minAvailable: 0, maxUnavailable: 1 },
    { pdbName: "pdb-mixtral-train", workloadName: "mixtral-8x22b-train", minAvailable: 2, maxUnavailable: null },
    { pdbName: "pdb-blackwell-405b", workloadName: "frontier-405b-fp4", minAvailable: 1, maxUnavailable: null },
  ];
}

export function computeStrandingMetrics(
  nodes: readonly NodeAllocationSnapshot[]
): ClusterStrandingMetrics {
  const activeNodes = nodes.filter((n) => n.powerState === "Active");
  const occupied = activeNodes.filter((n) => n.allocatedPhysicalGpus > 0);

  const totalActiveCap = Math.max(1, activeNodes.reduce((s, n) => s + n.totalGpus, 0));
  const totalOccupiedCap = occupied.reduce((s, n) => s + n.totalGpus, 0);
  const allocatedPhys = occupied.reduce((s, n) => s + n.allocatedPhysicalGpus, 0);
  const effectiveUsed = roundTo(
    occupied.reduce((s, n) => s + n.effectiveUsedGpus, 0),
    4
  );
  const strandedCap = roundTo(
    occupied.reduce((s, n) => s + Math.max(0, n.totalGpus - n.effectiveUsedGpus), 0),
    4
  );
  const migWaste = roundTo(
    occupied.reduce(
      (s, n) => s + Math.max(0, n.allocatedPhysicalGpus - n.effectiveUsedGpus),
      0
    ),
    4
  );
  const clusterUtilPct = roundTo((effectiveUsed / totalActiveCap) * 100.0, 2);
  const strandingRatio =
    totalOccupiedCap > 0
      ? roundTo(clamp(strandedCap / totalOccupiedCap, 0.0, 1.0), 4)
      : 0.0;

  return {
    occupiedNodes: occupied.length,
    totalOccupiedGpuCapacity: totalOccupiedCap,
    allocatedPhysicalGpus: allocatedPhys,
    effectiveUsedGpus: effectiveUsed,
    strandedGpuCapacity: strandedCap,
    migPackingWasteGpus: migWaste,
    clusterUtilizationPct: clusterUtilPct,
    strandingRatio,
  };
}

export function evaluateNodeDrain(
  request: EvaluateNodeDrainRequest
): EvaluateNodeDrainResponse {
  const scenarioId =
    (request.scenarioId ?? DEFAULT_SCENARIO_ID).trim().toLowerCase() ||
    DEFAULT_SCENARIO_ID;
  const strategy = request.strategy ?? "MostAllocated";
  const enableGangScheduling = request.enableGangScheduling ?? true;
  const enableMigPacking = request.enableMigPacking ?? true;
  const enforceNvLinkTopology = request.enforceNvLinkTopology ?? true;

  const nodeSpecs =
    request.customNodes && request.customNodes.length > 0
      ? request.customNodes
      : createDefaultClusterNodes();
  const pods =
    request.customPods && request.customPods.length > 0
      ? request.customPods
      : createScenarioWorkloads(scenarioId);

  const schedReq: ScheduleWorkloadRequest = {
    scenarioId,
    strategy,
    enableGangScheduling,
    enableMigPacking,
    enforceNvLinkTopology,
    customNodes: nodeSpecs,
    customPods: pods,
  };

  const beforeSchedule = scheduleWorkload(schedReq);
  const beforeStranding = computeStrandingMetrics(beforeSchedule.nodes);

  const targetNode = beforeSchedule.nodes.find(
    (n) => n.nodeId.toLowerCase() === request.targetNodeId.toLowerCase()
  );

  if (!targetNode || targetNode.assignedPodIds.length === 0) {
    return {
      scenarioId,
      targetNodeId: request.targetNodeId,
      drainAllowed: true,
      podsOnTargetNode: 0,
      evictedAndRescheduled: 0,
      pdbBlockedPods: 0,
      capacityStrandedPods: 0,
      pdbChecks: [],
      migrationRoutes: [],
      beforeStranding,
      afterStranding: beforeStranding,
      summaryReason: !targetNode
        ? `Node '${request.targetNodeId}' not found; 0 pods affected.`
        : `Node '${targetNode.nodeId}' hosts 0 pods; safe immediate Karpenter drain.`,
    };
  }

  const podLookup = new Map(pods.map((p) => [p.podId, p]));
  const scheduledByWorkload = new Map<string, number>();
  for (const p of beforeSchedule.placements) {
    if (!p.scheduled) continue;
    const key = p.workloadName.toLowerCase();
    scheduledByWorkload.set(key, (scheduledByWorkload.get(key) ?? 0) + 1);
  }

  const evictingByWorkload = new Map<string, number>();
  for (const pid of targetNode.assignedPodIds) {
    const spec = podLookup.get(pid);
    if (!spec) continue;
    const key = spec.workloadName.toLowerCase();
    evictingByWorkload.set(key, (evictingByWorkload.get(key) ?? 0) + 1);
  }

  const pdbs =
    request.pdbs && request.pdbs.length > 0 ? request.pdbs : createDefaultPdbs();
  const pdbChecks: PdbEvaluationItem[] = [];
  const blockedWorkloads = new Map<string, string>();

  for (const pdb of pdbs) {
    const wKey = pdb.workloadName.toLowerCase();
    const evicting = evictingByWorkload.get(wKey) ?? 0;
    const totalReplicas = scheduledByWorkload.get(wKey) ?? 0;
    if (evicting === 0 && totalReplicas === 0) continue;

    const currentHealthy = totalReplicas;
    let effectiveMin = 0;
    if (pdb.minAvailable !== null && pdb.minAvailable !== undefined) {
      effectiveMin = Math.max(0, pdb.minAvailable);
    } else if (pdb.maxUnavailable !== null && pdb.maxUnavailable !== undefined) {
      effectiveMin = Math.max(0, totalReplicas - Math.max(0, pdb.maxUnavailable));
    }

    const disruptionsAllowed = Math.max(0, currentHealthy - effectiveMin);
    const remainingHealthy = Math.max(0, currentHealthy - evicting);
    const satisfied = evicting <= disruptionsAllowed;

    const reason =
      evicting === 0
        ? `No pods of '${pdb.workloadName}' on ${targetNode.nodeId} (quorum untouched).`
        : satisfied
          ? `Quorum safe: evicting ${evicting} leaves ${remainingHealthy}/${totalReplicas} healthy >= minAvailable ${effectiveMin}.`
          : `PDB BLOCKED: evicting ${evicting} drops healthy to ${remainingHealthy} < minAvailable ${effectiveMin} (allowed ${disruptionsAllowed}).`;

    pdbChecks.push({
      pdbName: pdb.pdbName,
      workloadName: pdb.workloadName,
      totalReplicas,
      currentHealthy,
      evictingOnNode: evicting,
      effectiveMinAvailable: effectiveMin,
      disruptionsAllowed,
      remainingHealthyAfterDrain: remainingHealthy,
      quorumSatisfied: satisfied,
      reason,
    });

    if (!satisfied) {
      blockedWorkloads.set(wKey, pdb.pdbName);
    }
  }

  const pdbBlockedPods = pdbChecks
    .filter((c) => !c.quorumSatisfied)
    .reduce((sum, c) => sum + c.evictingOnNode, 0);

  if (pdbBlockedPods > 0) {
    const blockedRoutes: PodMigrationRoute[] = targetNode.assignedPodIds
      .map((pid) => podLookup.get(pid))
      .filter((p): p is NonNullable<typeof p> => p !== undefined)
      .sort((a, b) => {
        if (b.priority !== a.priority) return b.priority - a.priority;
        return ordinalCompare(a.podId, b.podId);
      })
      .map((p) => {
        const pname = blockedWorkloads.get(p.workloadName.toLowerCase());
        return {
          podId: p.podId,
          workloadName: p.workloadName,
          fromNodeId: targetNode.nodeId,
          toNodeId: null,
          gpuCount: p.gpuCount,
          migProfile: p.migProfile,
          rescheduled: false,
          reason: pname
            ? `Blocked by PodDisruptionBudget '${pname}' quorum.`
            : "Drain aborted because co-located PDB quorum failed.",
        };
      });

    return {
      scenarioId,
      targetNodeId: targetNode.nodeId,
      drainAllowed: false,
      podsOnTargetNode: targetNode.assignedPodIds.length,
      evictedAndRescheduled: 0,
      pdbBlockedPods,
      capacityStrandedPods: 0,
      pdbChecks,
      migrationRoutes: blockedRoutes,
      beforeStranding,
      afterStranding: beforeStranding,
      summaryReason: `Drain BLOCKED on ${targetNode.nodeId}: ${pdbBlockedPods} pod(s) protected by PodDisruptionBudget quorum.`,
    };
  }

  const { nodes: afterNodes, evictionDecisions } = rescheduleEvictedPods(
    nodeSpecs,
    pods,
    beforeSchedule,
    targetNode.nodeId,
    schedReq
  );

  const routes: PodMigrationRoute[] = evictionDecisions.map((d) => {
    const spec = podLookup.get(d.podId)!;
    return {
      podId: d.podId,
      workloadName: d.workloadName,
      fromNodeId: targetNode.nodeId,
      toNodeId: d.assignedNodeId,
      gpuCount: spec.gpuCount,
      migProfile: d.migProfile,
      rescheduled: d.scheduled,
      reason: d.scheduled
        ? `Evicted from ${targetNode.nodeId} and bound to ${d.assignedNodeId} (Score ${d.winningScore.toFixed(1)}).`
        : `Unschedulable after drain: ${d.reason}`,
    };
  });

  const rescheduledCount = routes.filter((r) => r.rescheduled).length;
  const strandedCount = routes.filter((r) => !r.rescheduled).length;
  const drainAllowed = strandedCount === 0;
  const afterStranding = drainAllowed
    ? computeStrandingMetrics(afterNodes)
    : beforeStranding;

  return {
    scenarioId,
    targetNodeId: targetNode.nodeId,
    drainAllowed,
    podsOnTargetNode: targetNode.assignedPodIds.length,
    evictedAndRescheduled: rescheduledCount,
    pdbBlockedPods: 0,
    capacityStrandedPods: strandedCount,
    pdbChecks,
    migrationRoutes: routes,
    beforeStranding,
    afterStranding,
    summaryReason: drainAllowed
      ? `Safe drain APPROVED on ${targetNode.nodeId}: ${rescheduledCount}/${targetNode.assignedPodIds.length} pod(s) migrated with PDB quorum intact.`
      : `Drain DEFERRED on ${targetNode.nodeId}: PDB passed, but ${strandedCount} pod(s) lack spare GPU capacity on peer nodes.`,
  };
}
