using System.Text;
using ForgeK8s.Api.Models;

namespace ForgeK8s.Api.Engine;

public sealed class K8sManifestExporter
{
    public ExportManifestsResponse Export(ExportManifestsRequest request)
    {
        var scenarioId = string.IsNullOrWhiteSpace(request.ScenarioId)
            ? GpuClusterTemplates.DefaultScenarioId
            : request.ScenarioId.Trim().ToLowerInvariant();

        var ns = SanitizeK8sName(request.Namespace, "ml-training");
        var pgName = SanitizeK8sName(request.PodGroupName, "llama3-70b-fsdp-gang");
        var minMember = Math.Clamp(request.MinMember, 1, 16);
        var gpusPerPod = Math.Clamp(request.GpusPerPod, 1, 8);
        var consolidateAfter = Math.Clamp(request.ConsolidateAfterSeconds, 10, 600);

        var gpuLabel = request.GpuArch == GpuArchitecture.B200_192GB ? "b200" : "h100";
        var instanceFamily = request.GpuArch == GpuArchitecture.B200_192GB ? "p6-b200.48xlarge" : "p5.48xlarge";
        var nvLinkGen = request.GpuArch == GpuArchitecture.B200_192GB ? "nvlink-5.0-1800gbps" : "nvlink-4.0-900gbps";
        var migResourceKey = request.InferenceMigProfile switch
        {
            MigProfile.Mig1g10gb => "nvidia.com/mig-1g.10gb",
            MigProfile.Mig3g40gb => "nvidia.com/mig-3g.40gb",
            _ => "nvidia.com/gpu"
        };
        var capacityTypesYaml = request.EnableSpotConsolidation
            ? "            - spot\n            - on-demand"
            : "            - on-demand";

        var nodePoolName = $"forge-gpu-{gpuLabel}-pool";
        var nodeClassName = $"forge-{gpuLabel}-nvlink-class";
        var inferenceDeployName = $"{pgName}-mig-serving";

        var sb = new StringBuilder();

        // Document 1: Volcano / Kueue PodGroup (Atomic Gang Scheduling)
        sb.AppendLine("apiVersion: scheduling.volcano.sh/v1beta1");
        sb.AppendLine("kind: PodGroup");
        sb.AppendLine("metadata:");
        sb.AppendLine($"  name: {pgName}");
        sb.AppendLine($"  namespace: {ns}");
        sb.AppendLine("  labels:");
        sb.AppendLine("    app.kubernetes.io/managed-by: forge-k8s-scheduler");
        sb.AppendLine($"    forge.k8s.io/scenario: {scenarioId}");
        sb.AppendLine($"    forge.k8s.io/nvlink-fabric: {nvLinkGen}");
        sb.AppendLine("  annotations:");
        sb.AppendLine($"    kueue.x-k8s.io/queue-name: gpu-{gpuLabel}-cluster-queue");
        sb.AppendLine($"    forge.k8s.io/scoring-plugin: {request.ScoringStrategy}");
        sb.AppendLine("spec:");
        sb.AppendLine($"  minMember: {minMember}");
        sb.AppendLine("  minTaskMember:");
        sb.AppendLine($"    worker: {minMember}");
        sb.AppendLine("  queue: gpu-high-priority");
        sb.AppendLine("  priorityClassName: gpu-gang-critical");
        sb.AppendLine("  minResources:");
        sb.AppendLine($"    cpu: \"{minMember * gpusPerPod * 16}\"");
        sb.AppendLine($"    memory: \"{minMember * gpusPerPod * 192}Gi\"");
        sb.AppendLine($"    nvidia.com/gpu: \"{minMember * gpusPerPod}\"");

        // Document 2: Karpenter NodePool (Bin-Packing Consolidation + Spot/On-Demand)
        sb.AppendLine("---");
        sb.AppendLine("apiVersion: karpenter.sh/v1");
        sb.AppendLine("kind: NodePool");
        sb.AppendLine("metadata:");
        sb.AppendLine($"  name: {nodePoolName}");
        sb.AppendLine("  labels:");
        sb.AppendLine("    app.kubernetes.io/managed-by: forge-k8s-scheduler");
        sb.AppendLine("spec:");
        sb.AppendLine("  template:");
        sb.AppendLine("    metadata:");
        sb.AppendLine("      labels:");
        sb.AppendLine($"        nvidia.com/gpu.family: {gpuLabel}");
        sb.AppendLine($"        forge.k8s.io/nvlink-fabric: {nvLinkGen}");
        sb.AppendLine("    spec:");
        sb.AppendLine("      nodeClassRef:");
        sb.AppendLine("        group: karpenter.k8s.aws");
        sb.AppendLine("        kind: EC2NodeClass");
        sb.AppendLine($"        name: {nodeClassName}");
        sb.AppendLine("      taints:");
        sb.AppendLine("        - key: nvidia.com/gpu");
        sb.AppendLine($"          value: {gpuLabel}");
        sb.AppendLine("          effect: NoSchedule");
        sb.AppendLine("      requirements:");
        sb.AppendLine("        - key: karpenter.sh/capacity-type");
        sb.AppendLine("          operator: In");
        sb.AppendLine("          values:");
        sb.AppendLine(capacityTypesYaml);
        sb.AppendLine("        - key: node.kubernetes.io/instance-type");
        sb.AppendLine("          operator: In");
        sb.AppendLine("          values:");
        sb.AppendLine($"            - {instanceFamily}");
        sb.AppendLine("        - key: topology.kubernetes.io/zone");
        sb.AppendLine("          operator: In");
        sb.AppendLine("          values:");
        sb.AppendLine("            - us-east-1a");
        sb.AppendLine("            - us-east-1b");
        sb.AppendLine("            - us-east-1c");
        sb.AppendLine("  limits:");
        sb.AppendLine("    cpu: \"1536\"");
        sb.AppendLine("    memory: \"16384Gi\"");
        sb.AppendLine("    nvidia.com/gpu: \"64\"");
        sb.AppendLine("  disruption:");
        sb.AppendLine("    consolidationPolicy: WhenEmptyOrUnderutilized");
        sb.AppendLine($"    consolidateAfter: {consolidateAfter}s");
        sb.AppendLine("    budgets:");
        sb.AppendLine("      - nodes: \"25%\"");
        sb.AppendLine("        reasons:");
        sb.AppendLine("          - Empty");
        sb.AppendLine("          - Underutilized");

        // Document 3: Karpenter EC2NodeClass
        sb.AppendLine("---");
        sb.AppendLine("apiVersion: karpenter.k8s.aws/v1");
        sb.AppendLine("kind: EC2NodeClass");
        sb.AppendLine("metadata:");
        sb.AppendLine($"  name: {nodeClassName}");
        sb.AppendLine("spec:");
        sb.AppendLine("  amiFamily: AL2023");
        sb.AppendLine("  role: ForgeKarpenterGpuNodeRole");
        sb.AppendLine("  subnetSelectorTerms:");
        sb.AppendLine("    - tags:");
        sb.AppendLine("        karpenter.sh/discovery: forge-gpu-cluster");
        sb.AppendLine("  securityGroupSelectorTerms:");
        sb.AppendLine("    - tags:");
        sb.AppendLine("        karpenter.sh/discovery: forge-gpu-cluster");
        sb.AppendLine("  blockDeviceMappings:");
        sb.AppendLine("    - deviceName: /dev/xvda");
        sb.AppendLine("      ebs:");
        sb.AppendLine("        volumeSize: 500Gi");
        sb.AppendLine("        volumeType: gp3");
        sb.AppendLine("        iops: 12000");

        // Document 4: MIG Inference Deployment with TopologySpreadConstraints
        sb.AppendLine("---");
        sb.AppendLine("apiVersion: apps/v1");
        sb.AppendLine("kind: Deployment");
        sb.AppendLine("metadata:");
        sb.AppendLine($"  name: {inferenceDeployName}");
        sb.AppendLine($"  namespace: {ns}");
        sb.AppendLine("spec:");
        sb.AppendLine("  replicas: 4");
        sb.AppendLine("  selector:");
        sb.AppendLine("    matchLabels:");
        sb.AppendLine($"      app: {inferenceDeployName}");
        sb.AppendLine("  template:");
        sb.AppendLine("    metadata:");
        sb.AppendLine("      labels:");
        sb.AppendLine($"        app: {inferenceDeployName}");
        sb.AppendLine("    spec:");
        sb.AppendLine("      schedulerName: forge-k8s-scheduler");
        sb.AppendLine("      tolerations:");
        sb.AppendLine("        - key: nvidia.com/gpu");
        sb.AppendLine($"          value: {gpuLabel}");
        sb.AppendLine("          operator: Equal");
        sb.AppendLine("          effect: NoSchedule");
        sb.AppendLine("      topologySpreadConstraints:");
        sb.AppendLine("        - maxSkew: 1");
        sb.AppendLine("          topologyKey: topology.kubernetes.io/zone");
        sb.AppendLine("          whenUnsatisfiable: ScheduleAnyway");
        sb.AppendLine("          labelSelector:");
        sb.AppendLine("            matchLabels:");
        sb.AppendLine($"              app: {inferenceDeployName}");
        sb.AppendLine("      containers:");
        sb.AppendLine("        - name: inference-worker");
        sb.AppendLine("          image: nvcr.io/nvidia/tritonserver:24.10-py3");
        sb.AppendLine("          resources:");
        sb.AppendLine("            limits:");
        sb.AppendLine("              cpu: \"8\"");
        sb.AppendLine("              memory: \"48Gi\"");
        sb.AppendLine($"              {migResourceKey}: \"1\"");

        var documents = new List<ManifestDocumentSummary>
        {
            new("scheduling.volcano.sh/v1beta1", "PodGroup", pgName, ns),
            new("karpenter.sh/v1", "NodePool", nodePoolName, "cluster-scoped"),
            new("karpenter.k8s.aws/v1", "EC2NodeClass", nodeClassName, "cluster-scoped"),
            new("apps/v1", "Deployment", inferenceDeployName, ns)
        };

        return new ExportManifestsResponse(
            ScenarioId: scenarioId,
            GeneratedAtUtc: DateTimeOffset.UtcNow.ToString("O"),
            Documents: documents,
            CombinedYaml: sb.ToString()
        );
    }

    private static string SanitizeK8sName(string? raw, string fallback)
    {
        if (string.IsNullOrWhiteSpace(raw)) return fallback;
        var chars = raw.Trim().ToLowerInvariant()
            .Select(c => (c is >= 'a' and <= 'z') || (c is >= '0' and <= '9') || c == '-' ? c : '-')
            .ToArray();
        var cleaned = new string(chars).Trim('-');
        return string.IsNullOrEmpty(cleaned) ? fallback : cleaned;
    }
}
