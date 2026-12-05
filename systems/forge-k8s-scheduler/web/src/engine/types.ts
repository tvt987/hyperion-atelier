export type ScoringStrategy = "MostAllocated" | "LeastAllocated";
export type GpuArchitecture = "H100_80GB" | "B200_192GB";
export type MigProfile = "None" | "Mig1g10gb" | "Mig3g40gb";
export type CapacityType = "OnDemand" | "Spot";
export type NodePowerState = "Active" | "Draining" | "PoweredDown";

export interface TaintSpec {
  key: string;
  value: string;
  effect: string;
}

export interface TolerationSpec {
  key: string;
  value: string;
  operator: "Equal" | "Exists";
  effect: string;
}

export interface TopologySpreadSpec {
  topologyKey: string;
  maxSkew: number;
  whenUnsatisfiable?: string;
}

export interface GpuSlotState {
  slotIndex: number;
  mode: "Idle" | "FullGpu" | "Mig1g10gb" | "Mig3g40gb";
  usedSlices: number;
  maxSlices: number;
  podIds: string[];
}

export interface ClusterNodeSpec {
  nodeId: string;
  rackId: string;
  zone: string;
  nvLinkDomain: string;
  gpuArch: GpuArchitecture;
  totalGpus: number;
  gpuVramGiB: number;
  nvLinkBandwidthGBps: number;
  totalCpuCores: number;
  totalRamGiB: number;
  instanceType: string;
  onDemandHourlyUsd: number;
  spotHourlyUsd: number;
  capacityType: CapacityType;
  taints: TaintSpec[];
}

export interface WorkloadPodSpec {
  podId: string;
  workloadName: string;
  namespace: string;
  podGroupName: string | null;
  priority: number;
  cpuCores: number;
  ramGiB: number;
  gpuCount: number;
  migProfile: MigProfile;
  requiredGpuArch: GpuArchitecture;
  requireNvLinkDomain: boolean;
  spotEligible: boolean;
  tolerations: TolerationSpec[];
  topologySpread?: TopologySpreadSpec;
}

export interface PluginScoreBreakdown {
  nodeId: string;
  nodeResourcesFitScore: number;
  nvLinkLocalityScore: number;
  topologySpreadScore: number;
  migPackingScore: number;
  weightedTotalScore: number;
}

export interface FilterRejection {
  nodeId: string;
  pluginName: string;
  reason: string;
}

export interface PodPlacementDecision {
  podId: string;
  workloadName: string;
  podGroupName: string | null;
  scheduled: boolean;
  assignedNodeId: string | null;
  assignedNvLinkDomain: string | null;
  assignedGpuSlots: number[];
  migProfile: MigProfile;
  winningScore: number;
  reason: string;
  filterRejections: FilterRejection[];
  candidateScores: PluginScoreBreakdown[];
}

export interface NodeAllocationSnapshot {
  nodeId: string;
  rackId: string;
  zone: string;
  nvLinkDomain: string;
  gpuArch: GpuArchitecture;
  instanceType: string;
  capacityType: CapacityType;
  powerState: NodePowerState;
  totalCpuCores: number;
  usedCpuCores: number;
  totalRamGiB: number;
  usedRamGiB: number;
  totalGpus: number;
  effectiveUsedGpus: number;
  allocatedPhysicalGpus: number;
  cpuUtilizationPct: number;
  ramUtilizationPct: number;
  gpuUtilizationPct: number;
  hourlyCostUsd: number;
  assignedPodIds: string[];
  gpuSlots: GpuSlotState[];
}

export interface ClusterMetricsSummary {
  activeNodes: number;
  poweredDownNodes: number;
  totalNodes: number;
  scheduledPods: number;
  pendingPods: number;
  clusterCpuUtilizationPct: number;
  clusterRamUtilizationPct: number;
  clusterGpuUtilizationPct: number;
  fragmentationIndex: number;
  nvLinkLocalityPct: number;
  totalHourlyCostUsd: number;
  projectedMonthlyCostUsd: number;
  spotNodeCount: number;
  onDemandNodeCount: number;
}

export interface ScheduleWorkloadRequest {
  scenarioId?: string;
  strategy?: ScoringStrategy;
  enableGangScheduling?: boolean;
  enableMigPacking?: boolean;
  enforceNvLinkTopology?: boolean;
  customNodes?: ClusterNodeSpec[];
  customPods?: WorkloadPodSpec[];
}

export interface ScheduleWorkloadResponse {
  scenarioId: string;
  strategy: ScoringStrategy;
  gangSchedulingEnabled: boolean;
  migPackingEnabled: boolean;
  placements: PodPlacementDecision[];
  nodes: NodeAllocationSnapshot[];
  summary: ClusterMetricsSummary;
}

export interface ConsolidationAction {
  actionType: "EvictAndRepackPod" | "PowerDownEmptyNode" | "RightSizeToSpot";
  targetId: string;
  fromNodeId: string | null;
  toNodeId: string | null;
  reason: string;
  hourlySavingsUsd: number;
}

export interface ConsolidateClusterRequest {
  scenarioId?: string;
  enableSpotRightSizing?: boolean;
  enforceNvLinkTopology?: boolean;
  underutilizedGpuThresholdPct?: number;
  customNodes?: ClusterNodeSpec[];
  customPods?: WorkloadPodSpec[];
}

export interface ConsolidateClusterResponse {
  scenarioId: string;
  beforeFragmented: ScheduleWorkloadResponse;
  afterConsolidated: ScheduleWorkloadResponse;
  actions: ConsolidationAction[];
  nodesPoweredDown: number;
  podsEvictedAndRepacked: number;
  nodesConvertedToSpot: number;
  hourlySavingsUsd: number;
  costSavingsPct: number;
  monthlySavingsUsd: number;
  annualSavingsUsd: number;
  gpuUtilizationGainPct: number;
  fragmentationReductionPct: number;
}

export interface GangJobSpec {
  podGroupName: string;
  modelName: string;
  minMember: number;
  gpusPerPod: number;
  cpuPerPod: number;
  ramGiBPerPod: number;
  priority: number;
  gpuArch: GpuArchitecture;
  requireNvLink: boolean;
}

export interface GangJobOutcome {
  podGroupName: string;
  modelName: string;
  minMember: number;
  scheduledMembers: number;
  status: "Running" | "Deadlocked" | "Queued";
  wastedDeadlockedGpus: number;
  allReduceEfficiencyPct: number;
  assignedNodes: string[];
}

export interface GangSimulationModeResult {
  mode: "NaivePodByPod" | "AtomicGangScheduler";
  admittedGangs: number;
  deadlockedGangs: number;
  queuedGangs: number;
  preemptedPods: number;
  productiveGpus: number;
  deadlockedWastedGpus: number;
  effectiveClusterGoodputPct: number;
  jobOutcomes: GangJobOutcome[];
  timelineEvents: string[];
}

export interface GangDeadlockCompareRequest {
  scenarioId?: string;
  availableH100Nodes?: number;
  allowPreemption?: boolean;
  customGangs?: GangJobSpec[];
}

export interface GangDeadlockCompareResponse {
  scenarioId: string;
  totalClusterGpus: number;
  naivePodByPod: GangSimulationModeResult;
  atomicGangScheduler: GangSimulationModeResult;
  deadlocksEliminated: number;
  wastedGpusRecovered: number;
  goodputGainPct: number;
}

export interface ExportManifestsRequest {
  scenarioId?: string;
  namespace?: string;
  podGroupName?: string;
  minMember?: number;
  gpusPerPod?: number;
  gpuArch?: GpuArchitecture;
  inferenceMigProfile?: MigProfile;
  scoringStrategy?: ScoringStrategy;
  enableSpotConsolidation?: boolean;
  consolidateAfterSeconds?: number;
}

export interface ManifestDocumentSummary {
  apiVersion: string;
  kind: string;
  name: string;
  namespace: string;
}

export interface ExportManifestsResponse {
  scenarioId: string;
  generatedAtUtc: string;
  documents: ManifestDocumentSummary[];
  combinedYaml: string;
}

export interface PodDisruptionBudgetSpec {
  pdbName: string;
  workloadName: string;
  minAvailable?: number | null;
  maxUnavailable?: number | null;
}

export interface PdbEvaluationItem {
  pdbName: string;
  workloadName: string;
  totalReplicas: number;
  currentHealthy: number;
  evictingOnNode: number;
  effectiveMinAvailable: number;
  disruptionsAllowed: number;
  remainingHealthyAfterDrain: number;
  quorumSatisfied: boolean;
  reason: string;
}

export interface PodMigrationRoute {
  podId: string;
  workloadName: string;
  fromNodeId: string;
  toNodeId: string | null;
  gpuCount: number;
  migProfile: MigProfile;
  rescheduled: boolean;
  reason: string;
}

export interface ClusterStrandingMetrics {
  occupiedNodes: number;
  totalOccupiedGpuCapacity: number;
  allocatedPhysicalGpus: number;
  effectiveUsedGpus: number;
  strandedGpuCapacity: number;
  migPackingWasteGpus: number;
  clusterUtilizationPct: number;
  strandingRatio: number;
}

export interface EvaluateNodeDrainRequest {
  scenarioId?: string;
  targetNodeId: string;
  strategy?: ScoringStrategy;
  enableGangScheduling?: boolean;
  enableMigPacking?: boolean;
  enforceNvLinkTopology?: boolean;
  pdbs?: PodDisruptionBudgetSpec[];
  customNodes?: ClusterNodeSpec[];
  customPods?: WorkloadPodSpec[];
}

export interface EvaluateNodeDrainResponse {
  scenarioId: string;
  targetNodeId: string;
  drainAllowed: boolean;
  podsOnTargetNode: number;
  evictedAndRescheduled: number;
  pdbBlockedPods: number;
  capacityStrandedPods: number;
  pdbChecks: PdbEvaluationItem[];
  migrationRoutes: PodMigrationRoute[];
  beforeStranding: ClusterStrandingMetrics;
  afterStranding: ClusterStrandingMetrics;
  summaryReason: string;
}
