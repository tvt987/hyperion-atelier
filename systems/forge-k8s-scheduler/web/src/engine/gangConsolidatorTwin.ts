import {
  DEFAULT_SCENARIO_ID,
  createDefaultClusterNodes,
  createDefaultDeadlockGangs,
  createScenarioWorkloads,
} from "./clusterPresets";
import { buildResponseFromSnapshots, scheduleWorkload } from "./schedulerTwin";
import type {
  ConsolidateClusterRequest,
  ConsolidateClusterResponse,
  ConsolidationAction,
  GangDeadlockCompareRequest,
  GangDeadlockCompareResponse,
  GangJobOutcome,
  GangJobSpec,
  GangSimulationModeResult,
  NodeAllocationSnapshot,
} from "./types";

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

export function consolidateCluster(
  request: ConsolidateClusterRequest = {}
): ConsolidateClusterResponse {
  const scenarioId =
    (request.scenarioId ?? DEFAULT_SCENARIO_ID).trim().toLowerCase() ||
    DEFAULT_SCENARIO_ID;
  const enableSpot = request.enableSpotRightSizing ?? true;
  const enforceNvLink = request.enforceNvLinkTopology ?? true;

  const nodeSpecs =
    request.customNodes && request.customNodes.length > 0
      ? request.customNodes
      : createDefaultClusterNodes();
  const pods =
    request.customPods && request.customPods.length > 0
      ? request.customPods
      : createScenarioWorkloads(scenarioId);

  const beforeFragmented = scheduleWorkload({
    scenarioId,
    strategy: "LeastAllocated",
    enableGangScheduling: false,
    enableMigPacking: false,
    enforceNvLinkTopology: false,
    customNodes: nodeSpecs,
    customPods: pods,
  });

  const packed = scheduleWorkload({
    scenarioId,
    strategy: "MostAllocated",
    enableGangScheduling: true,
    enableMigPacking: true,
    enforceNvLinkTopology: enforceNvLink,
    customNodes: nodeSpecs,
    customPods: pods,
  });

  const actions: ConsolidationAction[] = [];
  const podLookup = new Map(pods.map((p) => [p.podId, p]));
  const nodeSpecLookup = new Map(nodeSpecs.map((n) => [n.nodeId, n]));
  const beforePodNodeMap = new Map<string, string>();
  for (const p of beforeFragmented.placements) {
    if (p.scheduled && p.assignedNodeId) {
      beforePodNodeMap.set(p.podId, p.assignedNodeId);
    }
  }

  let podsRepacked = 0;
  let nodesPoweredDown = 0;
  let nodesConvertedToSpot = 0;

  for (const placement of packed.placements) {
    if (!placement.scheduled || !placement.assignedNodeId) continue;
    const prevNode = beforePodNodeMap.get(placement.podId);
    if (prevNode && prevNode !== placement.assignedNodeId) {
      podsRepacked++;
      actions.push({
        actionType: "EvictAndRepackPod",
        targetId: placement.podId,
        fromNodeId: prevNode,
        toNodeId: placement.assignedNodeId,
        reason: `Karpenter bin-packed pod onto ${placement.assignedNodeId} (${placement.assignedNvLinkDomain}) to eliminate fragmentation.`,
        hourlySavingsUsd: 0,
      });
    }
  }

  const consolidatedNodes: NodeAllocationSnapshot[] = packed.nodes.map((node) => {
    const spec = nodeSpecLookup.get(node.nodeId)!;
    if (node.assignedPodIds.length === 0) {
      nodesPoweredDown++;
      actions.push({
        actionType: "PowerDownEmptyNode",
        targetId: node.nodeId,
        fromNodeId: node.nodeId,
        toNodeId: null,
        reason: `Karpenter WhenEmptyOrUnderutilized terminated idle ${spec.instanceType} node after 30s consolidation window.`,
        hourlySavingsUsd: round2(spec.onDemandHourlyUsd),
      });
      return {
        ...node,
        powerState: "PoweredDown",
        hourlyCostUsd: 0,
      };
    }

    const allSpotEligible =
      enableSpot &&
      node.assignedPodIds.every((pid) => podLookup.get(pid)?.spotEligible === true);

    if (allSpotEligible && node.capacityType !== "Spot") {
      nodesConvertedToSpot++;
      const delta = round2(spec.onDemandHourlyUsd - spec.spotHourlyUsd);
      actions.push({
        actionType: "RightSizeToSpot",
        targetId: node.nodeId,
        fromNodeId: node.nodeId,
        toNodeId: node.nodeId,
        reason: `All ${node.assignedPodIds.length} pods on ${node.nodeId} are Spot-eligible; Karpenter drifted ${spec.instanceType} to Spot capacity.`,
        hourlySavingsUsd: delta,
      });
      return {
        ...node,
        capacityType: "Spot",
        hourlyCostUsd: round2(spec.spotHourlyUsd),
      };
    }

    return node;
  });

  const afterConsolidated = buildResponseFromSnapshots(
    scenarioId,
    "MostAllocated",
    true,
    true,
    consolidatedNodes,
    packed.placements
  );

  const hourlySavings = round2(
    Math.max(
      0,
      beforeFragmented.summary.totalHourlyCostUsd -
        afterConsolidated.summary.totalHourlyCostUsd
    )
  );
  const costSavingsPct =
    beforeFragmented.summary.totalHourlyCostUsd > 0
      ? round2((hourlySavings / beforeFragmented.summary.totalHourlyCostUsd) * 100.0)
      : 0;

  return {
    scenarioId,
    beforeFragmented,
    afterConsolidated,
    actions,
    nodesPoweredDown,
    podsEvictedAndRepacked: podsRepacked,
    nodesConvertedToSpot,
    hourlySavingsUsd: hourlySavings,
    costSavingsPct,
    monthlySavingsUsd: round2(hourlySavings * 730.0),
    annualSavingsUsd: round2(hourlySavings * 8760.0),
    gpuUtilizationGainPct: round2(
      afterConsolidated.summary.clusterGpuUtilizationPct -
        beforeFragmented.summary.clusterGpuUtilizationPct
    ),
    fragmentationReductionPct: round2(
      (beforeFragmented.summary.fragmentationIndex -
        afterConsolidated.summary.fragmentationIndex) *
        100.0
    ),
  };
}

function runNaivePodByPod(
  nodeCount: number,
  gangs: GangJobSpec[]
): GangSimulationModeResult {
  const freeGpusPerNode = Array.from({ length: nodeCount }, () => 8);
  const nodeNames = Array.from({ length: nodeCount }, (_, i) => `gpu-h100-n${i + 1}`);
  const assignedNodes = new Map<string, string[]>(
    gangs.map((g) => [g.podGroupName, []])
  );
  const scheduledCount = new Map<string, number>(
    gangs.map((g) => [g.podGroupName, 0])
  );
  const timeline: string[] = [];

  const maxMembers = Math.max(...gangs.map((g) => g.minMember));
  for (let round = 0; round < maxMembers; round++) {
    for (const gang of gangs) {
      if (round >= gang.minMember) continue;
      let candidateIdx = -1;
      let maxFree = -1;
      for (let n = 0; n < nodeCount; n++) {
        if (freeGpusPerNode[n] >= gang.gpusPerPod && freeGpusPerNode[n] > maxFree) {
          maxFree = freeGpusPerNode[n];
          candidateIdx = n;
        }
      }
      if (candidateIdx >= 0) {
        freeGpusPerNode[candidateIdx] -= gang.gpusPerPod;
        scheduledCount.set(
          gang.podGroupName,
          (scheduledCount.get(gang.podGroupName) ?? 0) + 1
        );
        assignedNodes.get(gang.podGroupName)!.push(nodeNames[candidateIdx]);
        timeline.push(
          `[T+${round * 5 + 1}s] Naive bound ${gang.podGroupName}-pod-${round} (${gang.gpusPerPod} GPU) -> ${nodeNames[candidateIdx]}`
        );
      } else {
        timeline.push(
          `[T+${round * 5 + 2}s] PENDING ${gang.podGroupName}-pod-${round} (${gang.gpusPerPod} GPU): fragmented cluster, no node fits`
        );
      }
    }
  }

  const outcomes: GangJobOutcome[] = [];
  let admitted = 0;
  let deadlocked = 0;
  let queued = 0;
  let productiveGpus = 0;
  let wastedGpus = 0;

  for (const gang of gangs) {
    const placed = scheduledCount.get(gang.podGroupName) ?? 0;
    const nodes = assignedNodes.get(gang.podGroupName) ?? [];
    if (placed === gang.minMember) {
      admitted++;
      const gpus = placed * gang.gpusPerPod;
      productiveGpus += gpus;
      const distinctNodes = new Set(nodes).size;
      outcomes.push({
        podGroupName: gang.podGroupName,
        modelName: gang.modelName,
        minMember: gang.minMember,
        scheduledMembers: placed,
        status: "Running",
        wastedDeadlockedGpus: 0,
        allReduceEfficiencyPct: distinctNodes <= 2 ? 91.5 : 82.0,
        assignedNodes: nodes,
      });
    } else if (placed > 0) {
      deadlocked++;
      const wasted = placed * gang.gpusPerPod;
      wastedGpus += wasted;
      timeline.push(
        `[DEADLOCK] ${gang.podGroupName} holds ${wasted} GPUs (${placed}/${gang.minMember} pods) waiting indefinitely for NCCL peer barrier`
      );
      outcomes.push({
        podGroupName: gang.podGroupName,
        modelName: gang.modelName,
        minMember: gang.minMember,
        scheduledMembers: placed,
        status: "Deadlocked",
        wastedDeadlockedGpus: wasted,
        allReduceEfficiencyPct: 0,
        assignedNodes: nodes,
      });
    } else {
      queued++;
      outcomes.push({
        podGroupName: gang.podGroupName,
        modelName: gang.modelName,
        minMember: gang.minMember,
        scheduledMembers: 0,
        status: "Queued",
        wastedDeadlockedGpus: 0,
        allReduceEfficiencyPct: 0,
        assignedNodes: [],
      });
    }
  }

  const totalClusterGpus = nodeCount * 8;
  return {
    mode: "NaivePodByPod",
    admittedGangs: admitted,
    deadlockedGangs: deadlocked,
    queuedGangs: queued,
    preemptedPods: 0,
    productiveGpus,
    deadlockedWastedGpus: wastedGpus,
    effectiveClusterGoodputPct: round2((productiveGpus / totalClusterGpus) * 100.0),
    jobOutcomes: outcomes,
    timelineEvents: timeline,
  };
}

function runAtomicGangScheduler(
  nodeCount: number,
  gangs: GangJobSpec[],
  allowPreemption: boolean
): GangSimulationModeResult {
  let freeGpusPerNode = Array.from({ length: nodeCount }, () => 8);
  const nodeNames = Array.from({ length: nodeCount }, (_, i) => `gpu-h100-n${i + 1}`);
  const timeline: string[] = [];
  const outcomes: GangJobOutcome[] = [];

  const prioritized = [...gangs].sort((a, b) => {
    if (b.priority !== a.priority) return b.priority - a.priority;
    return b.minMember * b.gpusPerPod - a.minMember * a.gpusPerPod;
  });

  let admitted = 0;
  let queued = 0;
  let preemptedPods = 0;
  let productiveGpus = 0;

  const lowPrioritySeed = [...prioritized].reverse().find((g) => g.priority <= 400);
  if (allowPreemption && lowPrioritySeed && nodeCount >= 2) {
    preemptedPods = lowPrioritySeed.minMember;
    timeline.push(
      `[T+0s] Kueue Preemption: gracefully checkpointed & evicted ${lowPrioritySeed.podGroupName} (priority ${lowPrioritySeed.priority}) to clear contiguous NVLink tray.`
    );
  }

  let step = 1;
  for (const gang of prioritized) {
    const trialFree = [...freeGpusPerNode];
    const pickedNodes: string[] = [];
    let canFitAll = true;

    for (let m = 0; m < gang.minMember; m++) {
      let bestIdx = -1;
      let bestFree = Number.MAX_SAFE_INTEGER;
      for (let n = 0; n < nodeCount; n++) {
        if (trialFree[n] >= gang.gpusPerPod && trialFree[n] < bestFree) {
          bestFree = trialFree[n];
          bestIdx = n;
        }
      }
      if (bestIdx < 0) {
        canFitAll = false;
        break;
      }
      trialFree[bestIdx] -= gang.gpusPerPod;
      pickedNodes.push(nodeNames[bestIdx]);
    }

    if (canFitAll) {
      freeGpusPerNode = trialFree;
      admitted++;
      const gpus = gang.minMember * gang.gpusPerPod;
      productiveGpus += gpus;
      timeline.push(
        `[T+${step * 3}s] Atomic ADMIT ${gang.podGroupName} (${gang.minMember}x${gang.gpusPerPod}=${gpus} GPUs) on [${pickedNodes.join(", ")}]`
      );
      outcomes.push({
        podGroupName: gang.podGroupName,
        modelName: gang.modelName,
        minMember: gang.minMember,
        scheduledMembers: gang.minMember,
        status: "Running",
        wastedDeadlockedGpus: 0,
        allReduceEfficiencyPct: gang.requireNvLink ? 98.4 : 95.0,
        assignedNodes: pickedNodes,
      });
    } else {
      queued++;
      timeline.push(
        `[T+${step * 3}s] QUEUED ${gang.podGroupName} (${gang.minMember}x${gang.gpusPerPod} GPUs) in Kueue ClusterQueue: 0 GPUs wasted (atomic all-or-nothing guard)`
      );
      outcomes.push({
        podGroupName: gang.podGroupName,
        modelName: gang.modelName,
        minMember: gang.minMember,
        scheduledMembers: 0,
        status: "Queued",
        wastedDeadlockedGpus: 0,
        allReduceEfficiencyPct: 0,
        assignedNodes: [],
      });
    }
    step++;
  }

  const totalClusterGpus = nodeCount * 8;
  return {
    mode: "AtomicGangScheduler",
    admittedGangs: admitted,
    deadlockedGangs: 0,
    queuedGangs: queued,
    preemptedPods,
    productiveGpus,
    deadlockedWastedGpus: 0,
    effectiveClusterGoodputPct: round2((productiveGpus / totalClusterGpus) * 100.0),
    jobOutcomes: outcomes,
    timelineEvents: timeline,
  };
}

export function compareGangDeadlock(
  request: GangDeadlockCompareRequest = {}
): GangDeadlockCompareResponse {
  const scenarioId =
    (request.scenarioId ?? DEFAULT_SCENARIO_ID).trim().toLowerCase() ||
    DEFAULT_SCENARIO_ID;
  const nodeCount = Math.min(8, Math.max(2, request.availableH100Nodes ?? 4));
  const allowPreemption = request.allowPreemption ?? true;
  const gangs =
    request.customGangs && request.customGangs.length > 0
      ? request.customGangs
      : createDefaultDeadlockGangs();

  const naivePodByPod = runNaivePodByPod(nodeCount, gangs);
  const atomicGangScheduler = runAtomicGangScheduler(nodeCount, gangs, allowPreemption);

  return {
    scenarioId,
    totalClusterGpus: nodeCount * 8,
    naivePodByPod,
    atomicGangScheduler,
    deadlocksEliminated: Math.max(
      0,
      naivePodByPod.deadlockedGangs - atomicGangScheduler.deadlockedGangs
    ),
    wastedGpusRecovered: Math.max(
      0,
      naivePodByPod.deadlockedWastedGpus - atomicGangScheduler.deadlockedWastedGpus
    ),
    goodputGainPct: round2(
      atomicGangScheduler.effectiveClusterGoodputPct -
        naivePodByPod.effectiveClusterGoodputPct
    ),
  };
}
