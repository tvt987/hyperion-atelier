import {
  DEFAULT_SCENARIO_ID,
  createDefaultClusterNodes,
  createScenarioWorkloads,
} from "./clusterPresets";
import type {
  CapacityType,
  ClusterMetricsSummary,
  ClusterNodeSpec,
  FilterRejection,
  GpuSlotState,
  MigProfile,
  NodeAllocationSnapshot,
  NodePowerState,
  PluginScoreBreakdown,
  PodPlacementDecision,
  ScheduleWorkloadRequest,
  ScheduleWorkloadResponse,
  ScoringStrategy,
  WorkloadPodSpec,
} from "./types";

const WEIGHT_RESOURCES_FIT = 0.45;
const WEIGHT_NVLINK_LOCALITY = 0.25;
const WEIGHT_TOPOLOGY_SPREAD = 0.15;
const WEIGHT_MIG_PACKING = 0.15;

interface MutableNodeState {
  spec: ClusterNodeSpec;
  capacityType: CapacityType;
  powerState: NodePowerState;
  usedCpuCores: number;
  usedRamGiB: number;
  assignedPodIds: string[];
  assignedPods: WorkloadPodSpec[];
  gpuSlots: GpuSlotState[];
}

export function maxSlicesForMig(profile: MigProfile): number {
  switch (profile) {
    case "Mig1g10gb":
      return 7;
    case "Mig3g40gb":
      return 2;
    default:
      return 1;
  }
}

export function modeNameForMig(
  profile: MigProfile
): "FullGpu" | "Mig1g10gb" | "Mig3g40gb" {
  switch (profile) {
    case "Mig1g10gb":
      return "Mig1g10gb";
    case "Mig3g40gb":
      return "Mig3g40gb";
    default:
      return "FullGpu";
  }
}

export function effectiveGpuDemand(pod: WorkloadPodSpec): number {
  switch (pod.migProfile) {
    case "Mig1g10gb":
      return pod.gpuCount / 7.0;
    case "Mig3g40gb":
      return pod.gpuCount * (3.0 / 7.0);
    default:
      return pod.gpuCount;
  }
}

function roundTo(value: number, decimals: number): number {
  const factor = Math.pow(10, decimals);
  return Math.round(value * factor) / factor;
}

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

function createMutableNode(spec: ClusterNodeSpec): MutableNodeState {
  return {
    spec,
    capacityType: spec.capacityType,
    powerState: "Active",
    usedCpuCores: 0,
    usedRamGiB: 0,
    assignedPodIds: [],
    assignedPods: [],
    gpuSlots: Array.from({ length: spec.totalGpus }, (_, i) => ({
      slotIndex: i,
      mode: "Idle",
      usedSlices: 0,
      maxSlices: 1,
      podIds: [],
    })),
  };
}

function cloneNodeState(node: MutableNodeState): MutableNodeState {
  return {
    spec: node.spec,
    capacityType: node.capacityType,
    powerState: node.powerState,
    usedCpuCores: node.usedCpuCores,
    usedRamGiB: node.usedRamGiB,
    assignedPodIds: [...node.assignedPodIds],
    assignedPods: [...node.assignedPods],
    gpuSlots: node.gpuSlots.map((s) => ({ ...s, podIds: [...s.podIds] })),
  };
}

function effectiveUsedGpus(node: MutableNodeState): number {
  let total = 0;
  for (const slot of node.gpuSlots) {
    if (slot.mode === "Idle") continue;
    if (slot.mode === "FullGpu") total += 1.0;
    else if (slot.mode === "Mig1g10gb") total += slot.usedSlices / 7.0;
    else if (slot.mode === "Mig3g40gb") total += slot.usedSlices * (3.0 / 7.0);
  }
  return roundTo(total, 4);
}

function allocatedPhysicalGpus(node: MutableNodeState): number {
  return node.gpuSlots.filter((s) => s.mode !== "Idle").length;
}

function currentHourlyCost(node: MutableNodeState): number {
  if (node.powerState === "PoweredDown") return 0;
  return node.capacityType === "Spot"
    ? node.spec.spotHourlyUsd
    : node.spec.onDemandHourlyUsd;
}

function checkTaintToleration(
  node: ClusterNodeSpec,
  pod: WorkloadPodSpec
): { ok: boolean; reason: string } {
  for (const taint of node.taints) {
    if (taint.effect.toLowerCase() !== "noschedule") continue;
    const tolerated = pod.tolerations.some(
      (tol) =>
        tol.key.toLowerCase() === taint.key.toLowerCase() &&
        (tol.operator.toLowerCase() === "exists" ||
          tol.value.toLowerCase() === taint.value.toLowerCase()) &&
        (!tol.effect || tol.effect.toLowerCase() === taint.effect.toLowerCase())
    );
    if (!tolerated) {
      return {
        ok: false,
        reason: `Pod does not tolerate node taint ${taint.key}=${taint.value}:${taint.effect}.`,
      };
    }
  }
  return { ok: true, reason: "" };
}

function findAllocatableGpuSlots(
  node: MutableNodeState,
  pod: WorkloadPodSpec,
  enableMigPacking: boolean
): number[] | null {
  if (pod.gpuCount <= 0) return [];
  if (pod.migProfile === "None") {
    const idleSlots = node.gpuSlots
      .filter((s) => s.mode === "Idle")
      .slice(0, pod.gpuCount)
      .map((s) => s.slotIndex);
    return idleSlots.length === pod.gpuCount ? idleSlots : null;
  }

  const targetMode = modeNameForMig(pod.migProfile);
  const maxSlices = maxSlicesForMig(pod.migProfile);

  if (enableMigPacking) {
    const compatible = node.gpuSlots
      .filter(
        (s) => s.mode === targetMode && s.usedSlices + pod.gpuCount <= s.maxSlices
      )
      .sort((a, b) => b.usedSlices - a.usedSlices);
    if (compatible.length > 0) {
      return [compatible[0].slotIndex];
    }
  }

  if (pod.gpuCount <= maxSlices) {
    const idle = node.gpuSlots.find((s) => s.mode === "Idle");
    if (idle) return [idle.slotIndex];
  }
  return null;
}

function scoreCandidate(
  node: MutableNodeState,
  allNodes: MutableNodeState[],
  pod: WorkloadPodSpec,
  strategy: ScoringStrategy,
  enableMigPacking: boolean,
  preferredNvLinkDomain: string | null
): PluginScoreBreakdown {
  const postCpuRatio = (node.usedCpuCores + pod.cpuCores) / node.spec.totalCpuCores;
  const postRamRatio = (node.usedRamGiB + pod.ramGiB) / node.spec.totalRamGiB;
  const postGpuRatio = Math.min(
    1.0,
    (effectiveUsedGpus(node) + effectiveGpuDemand(pod)) / node.spec.totalGpus
  );

  const vectorUtil = 0.2 * postCpuRatio + 0.25 * postRamRatio + 0.55 * postGpuRatio;
  const resourcesFitScore =
    strategy === "MostAllocated"
      ? clamp(vectorUtil * 100.0, 0, 100)
      : clamp((1.0 - vectorUtil) * 100.0, 0, 100);

  let nvLinkScore: number;
  if (preferredNvLinkDomain) {
    nvLinkScore =
      node.spec.nvLinkDomain.toLowerCase() === preferredNvLinkDomain.toLowerCase()
        ? 100.0
        : 35.0;
  } else if (pod.podGroupName) {
    const hasSibling = allNodes.some(
      (n) =>
        n.spec.nvLinkDomain.toLowerCase() === node.spec.nvLinkDomain.toLowerCase() &&
        n.assignedPods.some(
          (p) =>
            p.podGroupName?.toLowerCase() === pod.podGroupName?.toLowerCase()
        )
    );
    nvLinkScore = hasSibling ? 100.0 : pod.requireNvLinkDomain ? 80.0 : 60.0;
  } else {
    nvLinkScore = pod.requireNvLinkDomain
      ? node.spec.nvLinkBandwidthGBps >= 1800
        ? 95.0
        : 85.0
      : 60.0;
  }

  let topologyScore: number;
  if (pod.topologySpread) {
    const zoneCounts = new Map<string, number>();
    for (const n of allNodes) {
      const current = zoneCounts.get(n.spec.zone) ?? 0;
      const matches = n.assignedPods.filter(
        (p) => p.workloadName.toLowerCase() === pod.workloadName.toLowerCase()
      ).length;
      zoneCounts.set(n.spec.zone, current + matches);
    }
    const minZoneCount = Math.min(...zoneCounts.values());
    const afterCount = (zoneCounts.get(node.spec.zone) ?? 0) + 1;
    const skew = Math.max(0, afterCount - minZoneCount - 1);
    topologyScore =
      skew <= pod.topologySpread.maxSkew
        ? clamp(100.0 - (afterCount - minZoneCount) * 20.0, 20, 100)
        : clamp(30.0 - skew * 15.0, 0, 30);
  } else if (strategy === "LeastAllocated") {
    const podsInZone = allNodes
      .filter((n) => n.spec.zone === node.spec.zone)
      .reduce((acc, n) => acc + n.assignedPodIds.length, 0);
    topologyScore = clamp(100.0 - podsInZone * 12.0, 10, 100);
  } else {
    topologyScore = node.assignedPodIds.length > 0 ? 80.0 : 50.0;
  }

  let migScore: number;
  if (pod.migProfile !== "None") {
    const targetMode = modeNameForMig(pod.migProfile);
    const hasCompatibleSlot = node.gpuSlots.some(
      (s) => s.mode === targetMode && s.usedSlices + pod.gpuCount <= s.maxSlices
    );
    if (enableMigPacking && hasCompatibleSlot) {
      migScore = 100.0;
    } else if (strategy === "MostAllocated") {
      migScore = node.assignedPodIds.length > 0 ? 70.0 : 30.0;
    } else {
      migScore = node.assignedPodIds.length === 0 ? 85.0 : 40.0;
    }
  } else {
    const hasMigSlots = node.gpuSlots.some((s) => s.mode.startsWith("Mig"));
    migScore = hasMigSlots ? 40.0 : 70.0;
  }

  const weighted = roundTo(
    resourcesFitScore * WEIGHT_RESOURCES_FIT +
      nvLinkScore * WEIGHT_NVLINK_LOCALITY +
      topologyScore * WEIGHT_TOPOLOGY_SPREAD +
      migScore * WEIGHT_MIG_PACKING,
    2
  );

  return {
    nodeId: node.spec.nodeId,
    nodeResourcesFitScore: roundTo(resourcesFitScore, 2),
    nvLinkLocalityScore: roundTo(nvLinkScore, 2),
    topologySpreadScore: roundTo(topologyScore, 2),
    migPackingScore: roundTo(migScore, 2),
    weightedTotalScore: weighted,
  };
}

function commitPlacement(
  node: MutableNodeState,
  pod: WorkloadPodSpec,
  slotIndices: number[],
  enableMigPacking: boolean
): void {
  node.usedCpuCores += pod.cpuCores;
  node.usedRamGiB += pod.ramGiB;
  node.assignedPodIds.push(pod.podId);
  node.assignedPods.push(pod);

  if (pod.migProfile === "None") {
    for (const idx of slotIndices) {
      const slot = node.gpuSlots[idx];
      slot.mode = "FullGpu";
      slot.maxSlices = 1;
      slot.usedSlices = 1;
      slot.podIds.push(pod.podId);
    }
  } else if (slotIndices.length > 0) {
    const slot = node.gpuSlots[slotIndices[0]];
    slot.mode = modeNameForMig(pod.migProfile);
    slot.maxSlices = enableMigPacking ? maxSlicesForMig(pod.migProfile) : 1;
    slot.usedSlices += enableMigPacking ? pod.gpuCount : 1;
    slot.podIds.push(pod.podId);
  }
}

function tryScheduleSinglePod(
  states: MutableNodeState[],
  pod: WorkloadPodSpec,
  strategy: ScoringStrategy,
  enableMigPacking: boolean,
  enforceNvLinkTopology: boolean,
  preferredNvLinkDomain: string | null
): PodPlacementDecision {
  const rejections: FilterRejection[] = [];
  const candidates: Array<{ node: MutableNodeState; slots: number[] }> = [];

  for (const node of states) {
    if (node.powerState !== "Active") {
      rejections.push({
        nodeId: node.spec.nodeId,
        pluginName: "NodeUnschedulable",
        reason: "Node is powered down or draining.",
      });
      continue;
    }

    const taintCheck = checkTaintToleration(node.spec, pod);
    if (!taintCheck.ok) {
      rejections.push({
        nodeId: node.spec.nodeId,
        pluginName: "TaintToleration",
        reason: taintCheck.reason,
      });
      continue;
    }

    if (node.spec.gpuArch !== pod.requiredGpuArch) {
      rejections.push({
        nodeId: node.spec.nodeId,
        pluginName: "NodeAffinity",
        reason: `GPU architecture mismatch: node has ${node.spec.gpuArch}, pod requires ${pod.requiredGpuArch}.`,
      });
      continue;
    }

    if (node.usedCpuCores + pod.cpuCores > node.spec.totalCpuCores) {
      rejections.push({
        nodeId: node.spec.nodeId,
        pluginName: "NodeResourcesFit",
        reason: `Insufficient CPU: need ${pod.cpuCores} cores, free ${node.spec.totalCpuCores - node.usedCpuCores}.`,
      });
      continue;
    }

    if (node.usedRamGiB + pod.ramGiB > node.spec.totalRamGiB) {
      rejections.push({
        nodeId: node.spec.nodeId,
        pluginName: "NodeResourcesFit",
        reason: `Insufficient RAM: need ${pod.ramGiB} GiB, free ${node.spec.totalRamGiB - node.usedRamGiB} GiB.`,
      });
      continue;
    }

    const slots = findAllocatableGpuSlots(node, pod, enableMigPacking);
    if (!slots) {
      rejections.push({
        nodeId: node.spec.nodeId,
        pluginName: "NodeResourcesFit",
        reason: `Insufficient GPU/MIG slots for ${pod.gpuCount}x ${pod.migProfile}.`,
      });
      continue;
    }

    if (enforceNvLinkTopology && pod.requireNvLinkDomain && pod.gpuCount > node.spec.totalGpus) {
      rejections.push({
        nodeId: node.spec.nodeId,
        pluginName: "NVLinkTopologyFilter",
        reason: `Pod requires ${pod.gpuCount} contiguous NVLink GPUs exceeding tray capacity ${node.spec.totalGpus}.`,
      });
      continue;
    }

    candidates.push({ node, slots });
  }

  if (candidates.length === 0) {
    return {
      podId: pod.podId,
      workloadName: pod.workloadName,
      podGroupName: pod.podGroupName,
      scheduled: false,
      assignedNodeId: null,
      assignedNvLinkDomain: null,
      assignedGpuSlots: [],
      migProfile: pod.migProfile,
      winningScore: 0,
      reason: "Unschedulable: 0 nodes passed Filter pipeline.",
      filterRejections: rejections,
      candidateScores: [],
    };
  }

  const scored = candidates.map((c) => ({
    node: c.node,
    slots: c.slots,
    breakdown: scoreCandidate(
      c.node,
      states,
      pod,
      strategy,
      enableMigPacking,
      preferredNvLinkDomain
    ),
  }));

  scored.sort((a, b) => {
    if (b.breakdown.weightedTotalScore !== a.breakdown.weightedTotalScore) {
      return b.breakdown.weightedTotalScore - a.breakdown.weightedTotalScore;
    }
    return a.node.spec.nodeId.localeCompare(b.node.spec.nodeId);
  });

  const winner = scored[0];
  commitPlacement(winner.node, pod, winner.slots, enableMigPacking);

  return {
    podId: pod.podId,
    workloadName: pod.workloadName,
    podGroupName: pod.podGroupName,
    scheduled: true,
    assignedNodeId: winner.node.spec.nodeId,
    assignedNvLinkDomain: winner.node.spec.nvLinkDomain,
    assignedGpuSlots: winner.slots,
    migProfile: pod.migProfile,
    winningScore: winner.breakdown.weightedTotalScore,
    reason: `Bound via ${strategy} (Score ${winner.breakdown.weightedTotalScore.toFixed(1)}/100, NVLink ${winner.node.spec.nvLinkDomain}).`,
    filterRejections: rejections,
    candidateScores: scored.map((s) => s.breakdown),
  };
}

function pickBestNvLinkDomainForGang(
  states: MutableNodeState[],
  members: WorkloadPodSpec[],
  strategy: ScoringStrategy,
  enforceNvLinkTopology: boolean
): string | null {
  if (!enforceNvLinkTopology || !members.some((m) => m.requireNvLinkDomain)) {
    return null;
  }

  const requiredArch = members[0].requiredGpuArch;
  const totalNeeded = members.reduce((sum, m) => sum + m.gpuCount, 0);

  const domains = new Map<string, { freeGpus: number; activeCount: number }>();
  for (const s of states) {
    if (s.powerState !== "Active" || s.spec.gpuArch !== requiredArch) continue;
    const entry = domains.get(s.spec.nvLinkDomain) ?? { freeGpus: 0, activeCount: 0 };
    entry.freeGpus += s.gpuSlots.filter((sl) => sl.mode === "Idle").length;
    if (s.assignedPodIds.length > 0) entry.activeCount += 1;
    domains.set(s.spec.nvLinkDomain, entry);
  }

  const eligible = Array.from(domains.entries())
    .filter(([, info]) => info.freeGpus >= totalNeeded)
    .sort((a, b) => {
      const activeA = strategy === "MostAllocated" ? a[1].activeCount : -a[1].activeCount;
      const activeB = strategy === "MostAllocated" ? b[1].activeCount : -b[1].activeCount;
      if (activeB !== activeA) return activeB - activeA;
      return a[1].freeGpus - b[1].freeGpus;
    });

  return eligible.length > 0 ? eligible[0][0] : null;
}

function toSnapshot(state: MutableNodeState): NodeAllocationSnapshot {
  const effGpus = effectiveUsedGpus(state);
  return {
    nodeId: state.spec.nodeId,
    rackId: state.spec.rackId,
    zone: state.spec.zone,
    nvLinkDomain: state.spec.nvLinkDomain,
    gpuArch: state.spec.gpuArch,
    instanceType: state.spec.instanceType,
    capacityType: state.capacityType,
    powerState: state.powerState,
    totalCpuCores: state.spec.totalCpuCores,
    usedCpuCores: state.usedCpuCores,
    totalRamGiB: state.spec.totalRamGiB,
    usedRamGiB: state.usedRamGiB,
    totalGpus: state.spec.totalGpus,
    effectiveUsedGpus: effGpus,
    allocatedPhysicalGpus: allocatedPhysicalGpus(state),
    cpuUtilizationPct: roundTo((state.usedCpuCores / state.spec.totalCpuCores) * 100.0, 2),
    ramUtilizationPct: roundTo((state.usedRamGiB / state.spec.totalRamGiB) * 100.0, 2),
    gpuUtilizationPct: roundTo((effGpus / state.spec.totalGpus) * 100.0, 2),
    hourlyCostUsd: roundTo(currentHourlyCost(state), 2),
    assignedPodIds: [...state.assignedPodIds],
    gpuSlots: state.gpuSlots.map((s) => ({ ...s, podIds: [...s.podIds] })),
  };
}

export function buildResponseFromSnapshots(
  scenarioId: string,
  strategy: ScoringStrategy,
  gangEnabled: boolean,
  migEnabled: boolean,
  nodeSnapshots: NodeAllocationSnapshot[],
  decisions: PodPlacementDecision[]
): ScheduleWorkloadResponse {
  const activeNodes = nodeSnapshots.filter((n) => n.powerState === "Active");
  const poweredDown = nodeSnapshots.filter((n) => n.powerState === "PoweredDown").length;

  const totalActiveCpu = Math.max(1, activeNodes.reduce((s, n) => s + n.totalCpuCores, 0));
  const totalActiveRam = Math.max(1, activeNodes.reduce((s, n) => s + n.totalRamGiB, 0));
  const totalActiveGpus = Math.max(1, activeNodes.reduce((s, n) => s + n.totalGpus, 0));

  const usedCpu = activeNodes.reduce((s, n) => s + n.usedCpuCores, 0);
  const usedRam = activeNodes.reduce((s, n) => s + n.usedRamGiB, 0);
  const usedEffGpus = activeNodes.reduce((s, n) => s + n.effectiveUsedGpus, 0);

  const occupiedNodes = activeNodes.filter((n) => n.allocatedPhysicalGpus > 0);
  let fragScore = 0;
  if (occupiedNodes.length > 0) {
    const totalOccupiedCap = occupiedNodes.reduce((s, n) => s + n.totalGpus, 0);
    const strandedOnPartial = occupiedNodes
      .filter((n) => n.gpuUtilizationPct < 99.0)
      .reduce((s, n) => s + Math.max(0, n.totalGpus - n.effectiveUsedGpus), 0);
    const partialRatio =
      occupiedNodes.filter((n) => n.gpuUtilizationPct < 85.0).length /
      occupiedNodes.length;
    const migWaste = occupiedNodes.reduce(
      (s, n) => s + Math.max(0, n.allocatedPhysicalGpus - n.effectiveUsedGpus),
      0
    );
    fragScore = clamp(
      (strandedOnPartial / totalOccupiedCap) * 0.6 +
        partialRatio * 0.25 +
        (migWaste / totalOccupiedCap) * 0.15,
      0,
      1
    );
  }

  const scheduled = decisions.filter((d) => d.scheduled);
  const groups = new Map<string, Set<string>>();
  for (const p of scheduled) {
    if (!p.podGroupName || !p.assignedNvLinkDomain) continue;
    const set = groups.get(p.podGroupName) ?? new Set<string>();
    set.add(p.assignedNvLinkDomain);
    groups.set(p.podGroupName, set);
  }
  let nvLinkLocalityPct = 100.0;
  if (groups.size > 0) {
    const coherent = Array.from(groups.values()).filter((s) => s.size === 1).length;
    nvLinkLocalityPct = roundTo((coherent / groups.size) * 100.0, 2);
  }

  const totalHourly = roundTo(
    nodeSnapshots.reduce((s, n) => s + n.hourlyCostUsd, 0),
    2
  );

  const summary: ClusterMetricsSummary = {
    activeNodes: activeNodes.length,
    poweredDownNodes: poweredDown,
    totalNodes: nodeSnapshots.length,
    scheduledPods: scheduled.length,
    pendingPods: decisions.length - scheduled.length,
    clusterCpuUtilizationPct: roundTo((usedCpu / totalActiveCpu) * 100.0, 2),
    clusterRamUtilizationPct: roundTo((usedRam / totalActiveRam) * 100.0, 2),
    clusterGpuUtilizationPct: roundTo((usedEffGpus / totalActiveGpus) * 100.0, 2),
    fragmentationIndex: roundTo(fragScore, 3),
    nvLinkLocalityPct,
    totalHourlyCostUsd: totalHourly,
    projectedMonthlyCostUsd: roundTo(totalHourly * 730.0, 2),
    spotNodeCount: activeNodes.filter((n) => n.capacityType === "Spot").length,
    onDemandNodeCount: activeNodes.filter((n) => n.capacityType === "OnDemand").length,
  };

  return {
    scenarioId,
    strategy,
    gangSchedulingEnabled: gangEnabled,
    migPackingEnabled: migEnabled,
    placements: decisions,
    nodes: nodeSnapshots,
    summary,
  };
}

export function scheduleWorkload(
  request: ScheduleWorkloadRequest = {}
): ScheduleWorkloadResponse {
  const scenarioId = (request.scenarioId ?? DEFAULT_SCENARIO_ID).trim().toLowerCase() || DEFAULT_SCENARIO_ID;
  const strategy: ScoringStrategy = request.strategy ?? "MostAllocated";
  const enableGang = request.enableGangScheduling ?? true;
  const enableMig = request.enableMigPacking ?? true;
  const enforceNvLink = request.enforceNvLinkTopology ?? true;

  const nodeSpecs =
    request.customNodes && request.customNodes.length > 0
      ? request.customNodes
      : createDefaultClusterNodes();
  const pods =
    request.customPods && request.customPods.length > 0
      ? request.customPods
      : createScenarioWorkloads(scenarioId);

  let states = nodeSpecs.map(createMutableNode);
  const decisions: PodPlacementDecision[] = [];

  if (!enableGang) {
    for (const pod of pods) {
      decisions.push(
        tryScheduleSinglePod(states, pod, strategy, enableMig, enforceNvLink, null)
      );
    }
  } else {
    const grouped = new Map<string, WorkloadPodSpec[]>();
    const units: Array<{ groupName: string | null; members: WorkloadPodSpec[] }> = [];

    for (const pod of pods) {
      if (pod.podGroupName) {
        let list = grouped.get(pod.podGroupName);
        if (!list) {
          list = [];
          grouped.set(pod.podGroupName, list);
          units.push({ groupName: pod.podGroupName, members: list });
        }
        list.push(pod);
      } else {
        units.push({ groupName: null, members: [pod] });
      }
    }

    const ordered = units
      .map((u) => ({
        ...u,
        priority: Math.max(...u.members.map((m) => m.priority)),
        totalDemand: u.members.reduce((sum, m) => sum + effectiveGpuDemand(m), 0),
      }))
      .sort((a, b) => {
        if (b.priority !== a.priority) return b.priority - a.priority;
        return b.totalDemand - a.totalDemand;
      });

    for (const unit of ordered) {
      if (!unit.groupName || unit.members.length === 1) {
        decisions.push(
          tryScheduleSinglePod(
            states,
            unit.members[0],
            strategy,
            enableMig,
            enforceNvLink,
            null
          )
        );
        continue;
      }

      const snapshot = states.map(cloneNodeState);
      const gangDecisions: PodPlacementDecision[] = [];
      let lockedDomain = pickBestNvLinkDomainForGang(
        states,
        unit.members,
        strategy,
        enforceNvLink
      );
      let allScheduled = true;

      for (const member of unit.members) {
        const dec = tryScheduleSinglePod(
          states,
          member,
          strategy,
          enableMig,
          enforceNvLink,
          lockedDomain
        );
        gangDecisions.push(dec);
        if (!dec.scheduled) {
          allScheduled = false;
          break;
        }
        if (!lockedDomain) {
          lockedDomain = dec.assignedNvLinkDomain;
        }
      }

      if (allScheduled) {
        decisions.push(...gangDecisions);
      } else {
        states = snapshot;
        for (const member of unit.members) {
          decisions.push({
            podId: member.podId,
            workloadName: member.workloadName,
            podGroupName: member.podGroupName,
            scheduled: false,
            assignedNodeId: null,
            assignedNvLinkDomain: null,
            assignedGpuSlots: [],
            migProfile: member.migProfile,
            winningScore: 0,
            reason: `GangAtomicRollback: PodGroup '${unit.groupName}' requires ${unit.members.length} members atomically; rolling back to prevent deadlock.`,
            filterRejections: [],
            candidateScores: [],
          });
        }
      }
    }
  }

  return buildResponseFromSnapshots(
    scenarioId,
    strategy,
    enableGang,
    enableMig,
    states.map(toSnapshot),
    decisions
  );
}

export function rescheduleEvictedPods(
  nodeSpecs: ClusterNodeSpec[],
  allPods: WorkloadPodSpec[],
  currentSchedule: ScheduleWorkloadResponse,
  drainingNodeId: string,
  request: ScheduleWorkloadRequest
): { nodes: NodeAllocationSnapshot[]; evictionDecisions: PodPlacementDecision[] } {
  const strategy: ScoringStrategy = request.strategy ?? "MostAllocated";
  const enableMig = request.enableMigPacking ?? true;
  const enforceNvLink = request.enforceNvLinkTopology ?? true;

  const podLookup = new Map(allPods.map((p) => [p.podId, p]));
  const states = nodeSpecs.map(createMutableNode);
  const stateLookup = new Map(states.map((s) => [s.spec.nodeId, s]));

  for (const snap of currentSchedule.nodes) {
    const st = stateLookup.get(snap.nodeId);
    if (!st) continue;
    st.capacityType = snap.capacityType;
    if (snap.nodeId.toLowerCase() === drainingNodeId.toLowerCase()) {
      st.powerState = "Draining";
      continue;
    }
    st.powerState = snap.powerState;
    st.usedCpuCores = snap.usedCpuCores;
    st.usedRamGiB = snap.usedRamGiB;
    st.assignedPodIds.push(...snap.assignedPodIds);
    for (const pid of snap.assignedPodIds) {
      const pSpec = podLookup.get(pid);
      if (pSpec) st.assignedPods.push(pSpec);
    }
    for (let i = 0; i < Math.min(st.gpuSlots.length, snap.gpuSlots.length); i++) {
      st.gpuSlots[i].mode = snap.gpuSlots[i].mode;
      st.gpuSlots[i].usedSlices = snap.gpuSlots[i].usedSlices;
      st.gpuSlots[i].maxSlices = snap.gpuSlots[i].maxSlices;
      st.gpuSlots[i].podIds.push(...snap.gpuSlots[i].podIds);
    }
  }

  const targetSnap = currentSchedule.nodes.find(
    (n) => n.nodeId.toLowerCase() === drainingNodeId.toLowerCase()
  );
  const evictedPods = (targetSnap?.assignedPodIds ?? [])
    .map((pid) => podLookup.get(pid))
    .filter((p): p is WorkloadPodSpec => p !== undefined)
    .sort((a, b) => {
      if (b.priority !== a.priority) return b.priority - a.priority;
      return a.podId < b.podId ? -1 : a.podId > b.podId ? 1 : 0;
    });

  const evictionDecisions: PodPlacementDecision[] = [];
  for (const pod of evictedPods) {
    evictionDecisions.push(
      tryScheduleSinglePod(states, pod, strategy, enableMig, enforceNvLink, null)
    );
  }

  return {
    nodes: states.map(toSnapshot),
    evictionDecisions,
  };
}
