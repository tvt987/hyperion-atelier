using ForgeK8s.Api.Models;

namespace ForgeK8s.Api.Engine;

public static class GpuClusterTemplates
{
    public const string DefaultScenarioId = "llm-training-mig-mix";

    public static readonly IReadOnlyList<string> AvailableScenarios =
    [
        "llm-training-mig-mix",
        "multi-tenant-deadlock",
        "b200-nvlink5-burst",
        "spot-finops-consolidate"
    ];

    public static IReadOnlyList<ClusterNodeSpec> CreateDefaultClusterNodes() =>
    [
        new ClusterNodeSpec(
            NodeId: "gpu-h100-a1",
            RackId: "rack-01",
            Zone: "us-east-1a",
            NvLinkDomain: "nvlink-domain-a",
            GpuArch: GpuArchitecture.H100_80GB,
            TotalGpus: 8,
            GpuVramGiB: 80,
            NvLinkBandwidthGBps: 900,
            TotalCpuCores: 192,
            TotalRamGiB: 2048,
            InstanceType: "p5.48xlarge",
            OnDemandHourlyUsd: 98.32,
            SpotHourlyUsd: 44.20,
            CapacityType: CapacityType.OnDemand,
            Taints: [new TaintSpec("nvidia.com/gpu", "h100", "NoSchedule")]
        ),
        new ClusterNodeSpec(
            NodeId: "gpu-h100-a2",
            RackId: "rack-01",
            Zone: "us-east-1a",
            NvLinkDomain: "nvlink-domain-a",
            GpuArch: GpuArchitecture.H100_80GB,
            TotalGpus: 8,
            GpuVramGiB: 80,
            NvLinkBandwidthGBps: 900,
            TotalCpuCores: 192,
            TotalRamGiB: 2048,
            InstanceType: "p5.48xlarge",
            OnDemandHourlyUsd: 98.32,
            SpotHourlyUsd: 44.20,
            CapacityType: CapacityType.OnDemand,
            Taints: [new TaintSpec("nvidia.com/gpu", "h100", "NoSchedule")]
        ),
        new ClusterNodeSpec(
            NodeId: "gpu-h100-b1",
            RackId: "rack-02",
            Zone: "us-east-1b",
            NvLinkDomain: "nvlink-domain-b",
            GpuArch: GpuArchitecture.H100_80GB,
            TotalGpus: 8,
            GpuVramGiB: 80,
            NvLinkBandwidthGBps: 900,
            TotalCpuCores: 192,
            TotalRamGiB: 2048,
            InstanceType: "p5.48xlarge",
            OnDemandHourlyUsd: 98.32,
            SpotHourlyUsd: 44.20,
            CapacityType: CapacityType.OnDemand,
            Taints: [new TaintSpec("nvidia.com/gpu", "h100", "NoSchedule")]
        ),
        new ClusterNodeSpec(
            NodeId: "gpu-h100-b2",
            RackId: "rack-02",
            Zone: "us-east-1b",
            NvLinkDomain: "nvlink-domain-b",
            GpuArch: GpuArchitecture.H100_80GB,
            TotalGpus: 8,
            GpuVramGiB: 80,
            NvLinkBandwidthGBps: 900,
            TotalCpuCores: 192,
            TotalRamGiB: 2048,
            InstanceType: "p5.48xlarge",
            OnDemandHourlyUsd: 98.32,
            SpotHourlyUsd: 44.20,
            CapacityType: CapacityType.OnDemand,
            Taints: [new TaintSpec("nvidia.com/gpu", "h100", "NoSchedule")]
        ),
        new ClusterNodeSpec(
            NodeId: "gpu-b200-c1",
            RackId: "rack-03",
            Zone: "us-east-1b",
            NvLinkDomain: "nvlink-domain-c",
            GpuArch: GpuArchitecture.B200_192GB,
            TotalGpus: 8,
            GpuVramGiB: 192,
            NvLinkBandwidthGBps: 1800,
            TotalCpuCores: 256,
            TotalRamGiB: 3072,
            InstanceType: "p6-b200.48xlarge",
            OnDemandHourlyUsd: 136.00,
            SpotHourlyUsd: 64.80,
            CapacityType: CapacityType.OnDemand,
            Taints: [new TaintSpec("nvidia.com/gpu", "b200", "NoSchedule")]
        ),
        new ClusterNodeSpec(
            NodeId: "gpu-b200-c2",
            RackId: "rack-03",
            Zone: "us-east-1c",
            NvLinkDomain: "nvlink-domain-c",
            GpuArch: GpuArchitecture.B200_192GB,
            TotalGpus: 8,
            GpuVramGiB: 192,
            NvLinkBandwidthGBps: 1800,
            TotalCpuCores: 256,
            TotalRamGiB: 3072,
            InstanceType: "p6-b200.48xlarge",
            OnDemandHourlyUsd: 136.00,
            SpotHourlyUsd: 64.80,
            CapacityType: CapacityType.OnDemand,
            Taints: [new TaintSpec("nvidia.com/gpu", "b200", "NoSchedule")]
        ),
        new ClusterNodeSpec(
            NodeId: "gpu-h100-d1",
            RackId: "rack-04",
            Zone: "us-east-1c",
            NvLinkDomain: "nvlink-domain-d",
            GpuArch: GpuArchitecture.H100_80GB,
            TotalGpus: 8,
            GpuVramGiB: 80,
            NvLinkBandwidthGBps: 900,
            TotalCpuCores: 192,
            TotalRamGiB: 2048,
            InstanceType: "p5.48xlarge",
            OnDemandHourlyUsd: 98.32,
            SpotHourlyUsd: 44.20,
            CapacityType: CapacityType.OnDemand,
            Taints: [new TaintSpec("nvidia.com/gpu", "h100", "NoSchedule")]
        ),
        new ClusterNodeSpec(
            NodeId: "gpu-h100-d2",
            RackId: "rack-04",
            Zone: "us-east-1c",
            NvLinkDomain: "nvlink-domain-d",
            GpuArch: GpuArchitecture.H100_80GB,
            TotalGpus: 8,
            GpuVramGiB: 80,
            NvLinkBandwidthGBps: 900,
            TotalCpuCores: 192,
            TotalRamGiB: 2048,
            InstanceType: "p5.48xlarge",
            OnDemandHourlyUsd: 98.32,
            SpotHourlyUsd: 44.20,
            CapacityType: CapacityType.OnDemand,
            Taints: [new TaintSpec("nvidia.com/gpu", "h100", "NoSchedule")]
        )
    ];

    public static IReadOnlyList<WorkloadPodSpec> CreateScenarioWorkloads(string? scenarioId)
    {
        var key = string.IsNullOrWhiteSpace(scenarioId) ? DefaultScenarioId : scenarioId.Trim().ToLowerInvariant();
        return key switch
        {
            "multi-tenant-deadlock" => CreateMultiTenantDeadlockWorkloads(),
            "b200-nvlink5-burst" => CreateB200NvLinkBurstWorkloads(),
            "spot-finops-consolidate" => CreateSpotFinOpsWorkloads(),
            _ => CreateLlmTrainingMigMixWorkloads()
        };
    }

    private static IReadOnlyList<TolerationSpec> H100Tolerations() =>
        [new TolerationSpec("nvidia.com/gpu", "h100", "Equal", "NoSchedule")];

    private static IReadOnlyList<TolerationSpec> B200Tolerations() =>
        [new TolerationSpec("nvidia.com/gpu", "b200", "Equal", "NoSchedule")];

    private static IReadOnlyList<WorkloadPodSpec> CreateLlmTrainingMigMixWorkloads() =>
    [
        // 2x8 H100 Gang: Llama-3 70B FSDP distributed training (16 GPUs, NVLink mandatory)
        new WorkloadPodSpec("llama3-fsdp-0", "llama3-70b-fsdp", "ml-training", "pg-llama3-fsdp", 1000, 144, 1536, 8, MigProfile.None, GpuArchitecture.H100_80GB, true, false, H100Tolerations()),
        new WorkloadPodSpec("llama3-fsdp-1", "llama3-70b-fsdp", "ml-training", "pg-llama3-fsdp", 1000, 144, 1536, 8, MigProfile.None, GpuArchitecture.H100_80GB, true, false, H100Tolerations()),
        // 4-GPU H100 RLHF Reward Model (Spot eligible checkpointed training)
        new WorkloadPodSpec("rlhf-reward-0", "rlhf-reward-v2", "ml-training", "pg-rlhf", 800, 80, 768, 4, MigProfile.None, GpuArchitecture.H100_80GB, true, true, H100Tolerations()),
        // 2-GPU H100 vLLM Tensor-Parallel Inference
        new WorkloadPodSpec("vllm-tp2-0", "vllm-qwen-72b", "ml-serving", null, 700, 32, 320, 2, MigProfile.None, GpuArchitecture.H100_80GB, true, true, H100Tolerations(), new TopologySpreadSpec("topology.kubernetes.io/zone", 1)),
        new WorkloadPodSpec("vllm-tp2-1", "vllm-qwen-72b", "ml-serving", null, 700, 32, 320, 2, MigProfile.None, GpuArchitecture.H100_80GB, true, true, H100Tolerations(), new TopologySpreadSpec("topology.kubernetes.io/zone", 1)),
        // 6x MIG 1g.10gb Embedding & Reranker Microservices (pack onto 1 GPU under MostAllocated vs 6 GPUs under Naive!)
        new WorkloadPodSpec("embed-mig-0", "bge-m3-embed", "ml-serving", null, 500, 8, 48, 1, MigProfile.Mig1g10gb, GpuArchitecture.H100_80GB, false, true, H100Tolerations()),
        new WorkloadPodSpec("embed-mig-1", "bge-m3-embed", "ml-serving", null, 500, 8, 48, 1, MigProfile.Mig1g10gb, GpuArchitecture.H100_80GB, false, true, H100Tolerations()),
        new WorkloadPodSpec("embed-mig-2", "bge-m3-embed", "ml-serving", null, 500, 8, 48, 1, MigProfile.Mig1g10gb, GpuArchitecture.H100_80GB, false, true, H100Tolerations()),
        new WorkloadPodSpec("embed-mig-3", "bge-m3-embed", "ml-serving", null, 500, 8, 48, 1, MigProfile.Mig1g10gb, GpuArchitecture.H100_80GB, false, true, H100Tolerations()),
        new WorkloadPodSpec("embed-mig-4", "bge-m3-embed", "ml-serving", null, 500, 8, 48, 1, MigProfile.Mig1g10gb, GpuArchitecture.H100_80GB, false, true, H100Tolerations()),
        new WorkloadPodSpec("embed-mig-5", "bge-m3-embed", "ml-serving", null, 500, 8, 48, 1, MigProfile.Mig1g10gb, GpuArchitecture.H100_80GB, false, true, H100Tolerations()),
        // 2x MIG 3g.40gb Vision-Language Models (pack onto 1 GPU!)
        new WorkloadPodSpec("vlm-mig-0", "qwen2-vl-7b", "ml-serving", null, 600, 16, 128, 1, MigProfile.Mig3g40gb, GpuArchitecture.H100_80GB, false, true, H100Tolerations()),
        new WorkloadPodSpec("vlm-mig-1", "qwen2-vl-7b", "ml-serving", null, 600, 16, 128, 1, MigProfile.Mig3g40gb, GpuArchitecture.H100_80GB, false, true, H100Tolerations()),
        // 2x4 B200 NVLink-5 Blackwell Inference / Distillation (8 GPUs total -> packs onto 1 B200 node, powering down the 2nd B200!)
        new WorkloadPodSpec("b200-fp4-0", "deepseek-r1-fp4", "ml-serving", "pg-b200-fp4", 950, 96, 1024, 4, MigProfile.None, GpuArchitecture.B200_192GB, true, false, B200Tolerations()),
        new WorkloadPodSpec("b200-fp4-1", "deepseek-r1-fp4", "ml-serving", "pg-b200-fp4", 950, 96, 1024, 4, MigProfile.None, GpuArchitecture.B200_192GB, true, false, B200Tolerations())
    ];

    private static IReadOnlyList<WorkloadPodSpec> CreateMultiTenantDeadlockWorkloads() =>
    [
        new WorkloadPodSpec("tenant-a-0", "mixtral-8x22b-train", "tenant-alpha", "pg-tenant-a", 950, 128, 1400, 8, MigProfile.None, GpuArchitecture.H100_80GB, true, false, H100Tolerations()),
        new WorkloadPodSpec("tenant-a-1", "mixtral-8x22b-train", "tenant-alpha", "pg-tenant-a", 950, 128, 1400, 8, MigProfile.None, GpuArchitecture.H100_80GB, true, false, H100Tolerations()),
        new WorkloadPodSpec("tenant-b-0", "code-llm-34b-sft", "tenant-beta", "pg-tenant-b", 850, 96, 960, 4, MigProfile.None, GpuArchitecture.H100_80GB, true, true, H100Tolerations()),
        new WorkloadPodSpec("tenant-b-1", "code-llm-34b-sft", "tenant-beta", "pg-tenant-b", 850, 96, 960, 4, MigProfile.None, GpuArchitecture.H100_80GB, true, true, H100Tolerations()),
        new WorkloadPodSpec("tenant-c-0", "batch-eval-h100", "tenant-gamma", null, 400, 32, 256, 2, MigProfile.None, GpuArchitecture.H100_80GB, false, true, H100Tolerations()),
        new WorkloadPodSpec("tenant-c-1", "batch-eval-h100", "tenant-gamma", null, 400, 32, 256, 2, MigProfile.None, GpuArchitecture.H100_80GB, false, true, H100Tolerations()),
        new WorkloadPodSpec("tenant-d-0", "rerank-mig-s1", "tenant-delta", null, 450, 8, 64, 1, MigProfile.Mig1g10gb, GpuArchitecture.H100_80GB, false, true, H100Tolerations()),
        new WorkloadPodSpec("tenant-d-1", "rerank-mig-s2", "tenant-delta", null, 450, 8, 64, 1, MigProfile.Mig1g10gb, GpuArchitecture.H100_80GB, false, true, H100Tolerations()),
        new WorkloadPodSpec("tenant-d-2", "rerank-mig-s3", "tenant-delta", null, 450, 8, 64, 1, MigProfile.Mig1g10gb, GpuArchitecture.H100_80GB, false, true, H100Tolerations()),
        new WorkloadPodSpec("b200-moe-0", "moe-405b-distill", "tenant-alpha", "pg-b200-moe", 980, 180, 2048, 8, MigProfile.None, GpuArchitecture.B200_192GB, true, false, B200Tolerations())
    ];

    private static IReadOnlyList<WorkloadPodSpec> CreateB200NvLinkBurstWorkloads() =>
    [
        new WorkloadPodSpec("blackwell-tp8-0", "frontier-405b-fp4", "ml-frontier", "pg-blackwell-405b", 1000, 200, 2400, 8, MigProfile.None, GpuArchitecture.B200_192GB, true, false, B200Tolerations()),
        new WorkloadPodSpec("blackwell-tp4-0", "speculative-decode", "ml-frontier", "pg-blackwell-spec", 880, 96, 1100, 4, MigProfile.None, GpuArchitecture.B200_192GB, true, true, B200Tolerations()),
        new WorkloadPodSpec("blackwell-tp4-1", "speculative-decode", "ml-frontier", "pg-blackwell-spec", 880, 96, 1100, 4, MigProfile.None, GpuArchitecture.B200_192GB, true, true, B200Tolerations()),
        new WorkloadPodSpec("h100-lora-0", "lora-adapter-pool", "ml-serving", null, 600, 48, 512, 2, MigProfile.None, GpuArchitecture.H100_80GB, true, true, H100Tolerations()),
        new WorkloadPodSpec("h100-lora-1", "lora-adapter-pool", "ml-serving", null, 600, 48, 512, 2, MigProfile.None, GpuArchitecture.H100_80GB, true, true, H100Tolerations()),
        new WorkloadPodSpec("h100-lora-2", "lora-adapter-pool", "ml-serving", null, 600, 48, 512, 2, MigProfile.None, GpuArchitecture.H100_80GB, true, true, H100Tolerations()),
        new WorkloadPodSpec("h100-mig3g-0", "audio-whisper-v3", "ml-serving", null, 550, 16, 128, 1, MigProfile.Mig3g40gb, GpuArchitecture.H100_80GB, false, true, H100Tolerations()),
        new WorkloadPodSpec("h100-mig3g-1", "audio-whisper-v3", "ml-serving", null, 550, 16, 128, 1, MigProfile.Mig3g40gb, GpuArchitecture.H100_80GB, false, true, H100Tolerations()),
        new WorkloadPodSpec("h100-mig1g-0", "guardrail-cls-0", "ml-serving", null, 500, 8, 48, 1, MigProfile.Mig1g10gb, GpuArchitecture.H100_80GB, false, true, H100Tolerations()),
        new WorkloadPodSpec("h100-mig1g-1", "guardrail-cls-1", "ml-serving", null, 500, 8, 48, 1, MigProfile.Mig1g10gb, GpuArchitecture.H100_80GB, false, true, H100Tolerations())
    ];

    private static IReadOnlyList<WorkloadPodSpec> CreateSpotFinOpsWorkloads() =>
    [
        new WorkloadPodSpec("batch-syn-0", "synthetic-data-gen", "ml-batch", "pg-synth", 700, 72, 768, 4, MigProfile.None, GpuArchitecture.H100_80GB, true, true, H100Tolerations()),
        new WorkloadPodSpec("batch-syn-1", "synthetic-data-gen", "ml-batch", "pg-synth", 700, 72, 768, 4, MigProfile.None, GpuArchitecture.H100_80GB, true, true, H100Tolerations()),
        new WorkloadPodSpec("eval-suite-0", "mmlu-pro-eval", "ml-batch", null, 600, 40, 384, 2, MigProfile.None, GpuArchitecture.H100_80GB, false, true, H100Tolerations()),
        new WorkloadPodSpec("eval-suite-1", "mmlu-pro-eval", "ml-batch", null, 600, 40, 384, 2, MigProfile.None, GpuArchitecture.H100_80GB, false, true, H100Tolerations()),
        new WorkloadPodSpec("eval-suite-2", "mmlu-pro-eval", "ml-batch", null, 600, 40, 384, 2, MigProfile.None, GpuArchitecture.H100_80GB, false, true, H100Tolerations()),
        new WorkloadPodSpec("prod-api-0", "chat-api-ha", "ml-prod", null, 950, 48, 512, 2, MigProfile.None, GpuArchitecture.H100_80GB, true, false, H100Tolerations()),
        new WorkloadPodSpec("mig-ocr-0", "doc-ocr-mig", "ml-batch", null, 500, 8, 64, 1, MigProfile.Mig1g10gb, GpuArchitecture.H100_80GB, false, true, H100Tolerations()),
        new WorkloadPodSpec("mig-ocr-1", "doc-ocr-mig", "ml-batch", null, 500, 8, 64, 1, MigProfile.Mig1g10gb, GpuArchitecture.H100_80GB, false, true, H100Tolerations()),
        new WorkloadPodSpec("mig-ocr-2", "doc-ocr-mig", "ml-batch", null, 500, 8, 64, 1, MigProfile.Mig1g10gb, GpuArchitecture.H100_80GB, false, true, H100Tolerations()),
        new WorkloadPodSpec("mig-ocr-3", "doc-ocr-mig", "ml-batch", null, 500, 8, 64, 1, MigProfile.Mig1g10gb, GpuArchitecture.H100_80GB, false, true, H100Tolerations()),
        new WorkloadPodSpec("mig-vlm-0", "caption-3g-0", "ml-batch", null, 520, 16, 128, 1, MigProfile.Mig3g40gb, GpuArchitecture.H100_80GB, false, true, H100Tolerations()),
        new WorkloadPodSpec("mig-vlm-1", "caption-3g-1", "ml-batch", null, 520, 16, 128, 1, MigProfile.Mig3g40gb, GpuArchitecture.H100_80GB, false, true, H100Tolerations()),
        new WorkloadPodSpec("b200-distill-0", "b200-batch-fp4", "ml-batch", null, 750, 96, 1024, 4, MigProfile.None, GpuArchitecture.B200_192GB, true, true, B200Tolerations())
    ];

    public static IReadOnlyList<GangJobSpec> CreateDefaultDeadlockGangs() =>
    [
        new GangJobSpec(
            PodGroupName: "pg-llama3-70b-fsdp",
            ModelName: "Llama-3 70B FSDP Pre-Training",
            MinMember: 2,
            GpusPerPod: 8,
            CpuPerPod: 144,
            RamGiBPerPod: 1536,
            Priority: 1000,
            GpuArch: GpuArchitecture.H100_80GB,
            RequireNvLink: true
        ),
        new GangJobSpec(
            PodGroupName: "pg-deepseek-v3-tp8",
            ModelName: "DeepSeek-MoE TP8 Training",
            MinMember: 2,
            GpusPerPod: 8,
            CpuPerPod: 144,
            RamGiBPerPod: 1536,
            Priority: 900,
            GpuArch: GpuArchitecture.H100_80GB,
            RequireNvLink: true
        ),
        new GangJobSpec(
            PodGroupName: "pg-qwen-32b-dpo",
            ModelName: "Qwen2.5-32B DPO Alignment",
            MinMember: 2,
            GpusPerPod: 4,
            CpuPerPod: 72,
            RamGiBPerPod: 768,
            Priority: 700,
            GpuArch: GpuArchitecture.H100_80GB,
            RequireNvLink: true
        ),
        new GangJobSpec(
            PodGroupName: "pg-eval-batch-low",
            ModelName: "Low-Priority Checkpoint Eval",
            MinMember: 1,
            GpusPerPod: 4,
            CpuPerPod: 64,
            RamGiBPerPod: 512,
            Priority: 300,
            GpuArch: GpuArchitecture.H100_80GB,
            RequireNvLink: false
        )
    ];
}
