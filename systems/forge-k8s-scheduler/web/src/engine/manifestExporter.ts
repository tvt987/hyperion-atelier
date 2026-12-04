import { DEFAULT_SCENARIO_ID } from "./clusterPresets";
import type {
  ExportManifestsRequest,
  ExportManifestsResponse,
  ManifestDocumentSummary,
} from "./types";

function sanitizeK8sName(raw: string | undefined, fallback: string): string {
  if (!raw || !raw.trim()) return fallback;
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "-")
    .replace(/^-+|-+$/g, "");
  return cleaned || fallback;
}

export function exportKubernetesManifests(
  request: ExportManifestsRequest = {}
): ExportManifestsResponse {
  const scenarioId =
    (request.scenarioId ?? DEFAULT_SCENARIO_ID).trim().toLowerCase() ||
    DEFAULT_SCENARIO_ID;
  const ns = sanitizeK8sName(request.namespace, "ml-training");
  const pgName = sanitizeK8sName(request.podGroupName, "llama3-70b-fsdp-gang");
  const minMember = Math.min(16, Math.max(1, request.minMember ?? 2));
  const gpusPerPod = Math.min(8, Math.max(1, request.gpusPerPod ?? 8));
  const consolidateAfter = Math.min(
    600,
    Math.max(10, request.consolidateAfterSeconds ?? 30)
  );

  const gpuArch = request.gpuArch ?? "H100_80GB";
  const migProfile = request.inferenceMigProfile ?? "Mig1g10gb";
  const scoringStrategy = request.scoringStrategy ?? "MostAllocated";
  const enableSpot = request.enableSpotConsolidation ?? true;

  const gpuLabel = gpuArch === "B200_192GB" ? "b200" : "h100";
  const instanceFamily =
    gpuArch === "B200_192GB" ? "p6-b200.48xlarge" : "p5.48xlarge";
  const nvLinkGen =
    gpuArch === "B200_192GB" ? "nvlink-5.0-1800gbps" : "nvlink-4.0-900gbps";
  const migResourceKey =
    migProfile === "Mig1g10gb"
      ? "nvidia.com/mig-1g.10gb"
      : migProfile === "Mig3g40gb"
        ? "nvidia.com/mig-3g.40gb"
        : "nvidia.com/gpu";

  const capacityTypesYaml = enableSpot
    ? "            - spot\n            - on-demand"
    : "            - on-demand";

  const nodePoolName = `forge-gpu-${gpuLabel}-pool`;
  const nodeClassName = `forge-${gpuLabel}-nvlink-class`;
  const inferenceDeployName = `${pgName}-mig-serving`;

  const lines = [
    "apiVersion: scheduling.volcano.sh/v1beta1",
    "kind: PodGroup",
    "metadata:",
    `  name: ${pgName}`,
    `  namespace: ${ns}`,
    "  labels:",
    "    app.kubernetes.io/managed-by: forge-k8s-scheduler",
    `    forge.k8s.io/scenario: ${scenarioId}`,
    `    forge.k8s.io/nvlink-fabric: ${nvLinkGen}`,
    "  annotations:",
    `    kueue.x-k8s.io/queue-name: gpu-${gpuLabel}-cluster-queue`,
    `    forge.k8s.io/scoring-plugin: ${scoringStrategy}`,
    "spec:",
    `  minMember: ${minMember}`,
    "  minTaskMember:",
    `    worker: ${minMember}`,
    "  queue: gpu-high-priority",
    "  priorityClassName: gpu-gang-critical",
    "  minResources:",
    `    cpu: "${minMember * gpusPerPod * 16}"`,
    `    memory: "${minMember * gpusPerPod * 192}Gi"`,
    `    nvidia.com/gpu: "${minMember * gpusPerPod}"`,
    "---",
    "apiVersion: karpenter.sh/v1",
    "kind: NodePool",
    "metadata:",
    `  name: ${nodePoolName}`,
    "  labels:",
    "    app.kubernetes.io/managed-by: forge-k8s-scheduler",
    "spec:",
    "  template:",
    "    metadata:",
    "      labels:",
    `        nvidia.com/gpu.family: ${gpuLabel}`,
    `        forge.k8s.io/nvlink-fabric: ${nvLinkGen}`,
    "    spec:",
    "      nodeClassRef:",
    "        group: karpenter.k8s.aws",
    "        kind: EC2NodeClass",
    `        name: ${nodeClassName}`,
    "      taints:",
    "        - key: nvidia.com/gpu",
    `          value: ${gpuLabel}`,
    "          effect: NoSchedule",
    "      requirements:",
    "        - key: karpenter.sh/capacity-type",
    "          operator: In",
    "          values:",
    capacityTypesYaml,
    "        - key: node.kubernetes.io/instance-type",
    "          operator: In",
    "          values:",
    `            - ${instanceFamily}`,
    "        - key: topology.kubernetes.io/zone",
    "          operator: In",
    "          values:",
    "            - us-east-1a",
    "            - us-east-1b",
    "            - us-east-1c",
    "  limits:",
    '    cpu: "1536"',
    '    memory: "16384Gi"',
    '    nvidia.com/gpu: "64"',
    "  disruption:",
    "    consolidationPolicy: WhenEmptyOrUnderutilized",
    `    consolidateAfter: ${consolidateAfter}s`,
    "    budgets:",
    '      - nodes: "25%"',
    "        reasons:",
    "          - Empty",
    "          - Underutilized",
    "---",
    "apiVersion: karpenter.k8s.aws/v1",
    "kind: EC2NodeClass",
    "metadata:",
    `  name: ${nodeClassName}`,
    "spec:",
    "  amiFamily: AL2023",
    "  role: ForgeKarpenterGpuNodeRole",
    "  subnetSelectorTerms:",
    "    - tags:",
    "        karpenter.sh/discovery: forge-gpu-cluster",
    "  securityGroupSelectorTerms:",
    "    - tags:",
    "        karpenter.sh/discovery: forge-gpu-cluster",
    "  blockDeviceMappings:",
    "    - deviceName: /dev/xvda",
    "      ebs:",
    "        volumeSize: 500Gi",
    "        volumeType: gp3",
    "        iops: 12000",
    "---",
    "apiVersion: apps/v1",
    "kind: Deployment",
    "metadata:",
    `  name: ${inferenceDeployName}`,
    `  namespace: ${ns}`,
    "spec:",
    "  replicas: 4",
    "  selector:",
    "    matchLabels:",
    `      app: ${inferenceDeployName}`,
    "  template:",
    "    metadata:",
    "      labels:",
    `        app: ${inferenceDeployName}`,
    "    spec:",
    "      schedulerName: forge-k8s-scheduler",
    "      tolerations:",
    "        - key: nvidia.com/gpu",
    `          value: ${gpuLabel}`,
    "          operator: Equal",
    "          effect: NoSchedule",
    "      topologySpreadConstraints:",
    "        - maxSkew: 1",
    "          topologyKey: topology.kubernetes.io/zone",
    "          whenUnsatisfiable: ScheduleAnyway",
    "          labelSelector:",
    "            matchLabels:",
    `              app: ${inferenceDeployName}`,
    "      containers:",
    "        - name: inference-worker",
    "          image: nvcr.io/nvidia/tritonserver:24.10-py3",
    "          resources:",
    "            limits:",
    '              cpu: "8"',
    '              memory: "48Gi"',
    `              ${migResourceKey}: "1"`,
    "",
  ];

  const documents: ManifestDocumentSummary[] = [
    {
      apiVersion: "scheduling.volcano.sh/v1beta1",
      kind: "PodGroup",
      name: pgName,
      namespace: ns,
    },
    {
      apiVersion: "karpenter.sh/v1",
      kind: "NodePool",
      name: nodePoolName,
      namespace: "cluster-scoped",
    },
    {
      apiVersion: "karpenter.k8s.aws/v1",
      kind: "EC2NodeClass",
      name: nodeClassName,
      namespace: "cluster-scoped",
    },
    {
      apiVersion: "apps/v1",
      kind: "Deployment",
      name: inferenceDeployName,
      namespace: ns,
    },
  ];

  return {
    scenarioId,
    generatedAtUtc: new Date().toISOString(),
    documents,
    combinedYaml: lines.join("\n"),
  };
}
