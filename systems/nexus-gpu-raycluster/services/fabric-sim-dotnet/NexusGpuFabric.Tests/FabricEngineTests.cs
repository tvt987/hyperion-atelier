using NexusGpuFabric.Api.Engine;
using NexusGpuFabric.Api.Models;
using Xunit;

namespace NexusGpuFabric.Tests;

public sealed class FabricEngineTests
{
    [Theory]
    [InlineData("IB_XDR_800", 100.0)]
    [InlineData("IB_NDR_400", 50.0)]
    [InlineData("ROCEV2_800", 100.0)]
    [InlineData("ROCEV2_400", 50.0)]
    public void InterconnectSpecsExposeExpectedLineRates(string id, double expectedGbs)
    {
        Assert.True(FabricSimEngine.InterconnectSpecs.TryGetValue(id, out var spec));
        Assert.Equal(expectedGbs, spec.RailBandwidthGbs);
    }

    [Theory]
    [InlineData("NVLINK5_NVL72", 72, 1800.0, 192.0)]
    [InlineData("NVLINK4_HGX8", 8, 900.0, 80.0)]
    public void NvlinkDomainSpecsMatchHardwareCapabilities(string id, int domainSize, double biGbs, double hbmGb)
    {
        Assert.True(FabricSimEngine.NvlinkDomainSpecs.TryGetValue(id, out var spec));
        Assert.Equal(domainSize, spec.DomainSize);
        Assert.Equal(biGbs, spec.BidirectionalGbs);
        Assert.Equal(hbmGb, spec.HbmCapacityGb);
    }

    [Fact]
    public void IntraNvl72SingleDomainUsesHighBandwidthNvlink5()
    {
        var resLarge = FabricSimEngine.SimulateAllReduce(new AllReduceRequest(
            GpuCount: 64,
            MessageSizeMb: 1024,
            Interconnect: "IB_XDR_800",
            NvlinkDomain: "NVLINK5_NVL72"));

        Assert.Equal(1, resLarge.EffectiveDomainCount);
        Assert.Equal(72, resLarge.DomainSize);
        Assert.True(resLarge.RingBusBwGbs > 750.0, $"Expected >750 GB/s inside NVL72, got {resLarge.RingBusBwGbs}");
        Assert.Equal("RING", resLarge.RecommendedAlgorithm);

        var resLatencyBound = FabricSimEngine.SimulateAllReduce(new AllReduceRequest(
            GpuCount: 64,
            MessageSizeMb: 64,
            Interconnect: "IB_XDR_800",
            NvlinkDomain: "NVLINK5_NVL72"));

        Assert.Equal("DOUBLE_BINARY_TREE", resLatencyBound.RecommendedAlgorithm);
    }

    [Fact]
    public void LargeClusterLatencyBoundPrefersDoubleBinaryTreeOverRing()
    {
        var res = FabricSimEngine.SimulateAllReduce(new AllReduceRequest(
            GpuCount: 4096,
            MessageSizeMb: 16,
            Interconnect: "IB_NDR_400",
            NvlinkDomain: "NVLINK4_HGX8",
            RailOptimized: true,
            EcnCongestionRatio: 0.04));

        Assert.Equal("DOUBLE_BINARY_TREE", res.RecommendedAlgorithm);
        Assert.True(res.TreeTotalLatencyMs < res.RingTotalLatencyMs);
        Assert.True(res.TreeLatencyTermMs < res.RingLatencyTermMs);
        Assert.True(res.SpeedupPct > 20.0);
    }

    [Fact]
    public void SmallScaleLargePayloadPrefersRingOverTree()
    {
        var res = FabricSimEngine.SimulateAllReduce(new AllReduceRequest(
            GpuCount: 16,
            MessageSizeMb: 1024,
            Interconnect: "IB_XDR_800",
            NvlinkDomain: "NVLINK4_HGX8",
            RailOptimized: true,
            EcnCongestionRatio: 0.01));

        Assert.Equal("RING", res.RecommendedAlgorithm);
        Assert.True(res.RingTotalLatencyMs < res.TreeTotalLatencyMs);
        Assert.True(res.RingBusBwGbs > res.TreeBusBwGbs);
    }

    [Fact]
    public void BusBandwidthFollowsCanonicalTwoNMinusOneOverNRelation()
    {
        var res = FabricSimEngine.SimulateAllReduce(new AllReduceRequest(
            GpuCount: 256,
            MessageSizeMb: 512,
            Interconnect: "IB_XDR_800",
            NvlinkDomain: "NVLINK5_NVL72"));

        double factor = 2.0 * (256.0 - 1.0) / 256.0;
        Assert.InRange(res.RingBusBwGbs, res.RingAlgoBwGbs * factor - 0.5, res.RingAlgoBwGbs * factor + 0.5);
        Assert.InRange(res.TreeBusBwGbs, res.TreeAlgoBwGbs * factor - 0.5, res.TreeAlgoBwGbs * factor + 0.5);
    }

    [Fact]
    public void NonRailOptimizedTopologyDegradesInterNodeBandwidthAndLatency()
    {
        var railOn = FabricSimEngine.SimulateAllReduce(new AllReduceRequest(
            GpuCount: 512, MessageSizeMb: 256, Interconnect: "IB_XDR_800", NvlinkDomain: "NVLINK5_NVL72", RailOptimized: true));
        var railOff = FabricSimEngine.SimulateAllReduce(new AllReduceRequest(
            GpuCount: 512, MessageSizeMb: 256, Interconnect: "IB_XDR_800", NvlinkDomain: "NVLINK5_NVL72", RailOptimized: false));

        Assert.True(railOn.EffectiveInterNodeRailGbs > railOff.EffectiveInterNodeRailGbs);
        Assert.True(railOn.RingTotalLatencyMs < railOff.RingTotalLatencyMs);
        Assert.True(railOn.TreeTotalLatencyMs < railOff.TreeTotalLatencyMs);
    }

    [Fact]
    public void InfiniBandCreditFlowControlResistsCongestionBetterThanRoceV2()
    {
        var ib = FabricSimEngine.SimulateAllReduce(new AllReduceRequest(
            GpuCount: 1024, MessageSizeMb: 256, Interconnect: "IB_NDR_400", NvlinkDomain: "NVLINK4_HGX8", EcnCongestionRatio: 0.25));
        var roce = FabricSimEngine.SimulateAllReduce(new AllReduceRequest(
            GpuCount: 1024, MessageSizeMb: 256, Interconnect: "ROCEV2_400", NvlinkDomain: "NVLINK4_HGX8", EcnCongestionRatio: 0.25));

        Assert.True(ib.EffectiveInterNodeRailGbs > roce.EffectiveInterNodeRailGbs);
        Assert.True(ib.RingTotalLatencyMs < roce.RingTotalLatencyMs);
        Assert.True(ib.TreeTotalLatencyMs < roce.TreeTotalLatencyMs);
    }

    [Fact]
    public void ScaleCurveSpansEightToFourThousandNinetySixGpus()
    {
        var res = FabricSimEngine.SimulateAllReduce(new AllReduceRequest());
        Assert.Equal(10, res.ScaleCurve.Count);
        Assert.Equal(8, res.ScaleCurve[0].GpuCount);
        Assert.Equal(4096, res.ScaleCurve[^1].GpuCount);
        for (int i = 1; i < res.ScaleCurve.Count; i++)
        {
            Assert.True(res.ScaleCurve[i].GpuCount > res.ScaleCurve[i - 1].GpuCount);
            Assert.True(res.ScaleCurve[i].RingLatencyMs > 0);
            Assert.True(res.ScaleCurve[i].TreeLatencyMs > 0);
        }
    }

    [Theory]
    [InlineData(16)]
    [InlineData(128)]
    [InlineData(512)]
    [InlineData(2048)]
    public void LargerMessageSizeMonotonicallyIncreasesAllReduceLatency(double msgMb)
    {
        var smaller = FabricSimEngine.SimulateAllReduce(new AllReduceRequest(GpuCount: 512, MessageSizeMb: msgMb));
        var larger = FabricSimEngine.SimulateAllReduce(new AllReduceRequest(GpuCount: 512, MessageSizeMb: msgMb * 2.0));

        Assert.True(larger.RingTotalLatencyMs > smaller.RingTotalLatencyMs);
        Assert.True(larger.TreeTotalLatencyMs > smaller.TreeTotalLatencyMs);
    }

    [Fact]
    public void Balanced405BOnNvl72AchievesHealthyMfuAndFitsHbm()
    {
        var res = FabricSimEngine.SimulateParallelismMfu(new ParallelismMfuRequest(
            ModelParamsBillions: 405,
            TensorParallel: 8,
            PipelineParallel: 8,
            DataParallel: 8,
            MicroBatchCount: 64,
            SeqLength: 8192,
            GlobalBatchTokensM: 16.0,
            Interconnect: "IB_XDR_800",
            NvlinkDomain: "NVLINK5_NVL72",
            Fp8Enabled: false,
            OverlapCommEnabled: true));

        Assert.Equal(512, res.TotalGpus);
        Assert.False(res.TpCrossesNvlinkDomain);
        Assert.True(res.VramFitsHbm);
        Assert.InRange(res.MfuPct, 35.0, 80.0);
        Assert.Equal("COMPUTE_OPTIMAL_BALANCED", res.BottleneckDiagnosis);
    }

    [Fact]
    public void TensorParallelExceedingHgx8DomainTriggersRdmaSpillDiagnosis()
    {
        var res = FabricSimEngine.SimulateParallelismMfu(new ParallelismMfuRequest(
            ModelParamsBillions: 175,
            TensorParallel: 16,
            PipelineParallel: 4,
            DataParallel: 8,
            NvlinkDomain: "NVLINK4_HGX8",
            Interconnect: "ROCEV2_400"));

        Assert.True(res.TpCrossesNvlinkDomain);
        Assert.Equal("TP_SPILLS_OVER_RDMA", res.BottleneckDiagnosis);

        var sameOnNvl72 = FabricSimEngine.SimulateParallelismMfu(new ParallelismMfuRequest(
            ModelParamsBillions: 175,
            TensorParallel: 16,
            PipelineParallel: 4,
            DataParallel: 8,
            NvlinkDomain: "NVLINK5_NVL72",
            Interconnect: "ROCEV2_400"));

        Assert.False(sameOnNvl72.TpCrossesNvlinkDomain);
        Assert.True(sameOnNvl72.TpExposedCommMs < res.TpExposedCommMs);
    }

    [Fact]
    public void CommOverlapImprovesMfuAndReducesStepTime()
    {
        var withOverlap = FabricSimEngine.SimulateParallelismMfu(new ParallelismMfuRequest(OverlapCommEnabled: true));
        var noOverlap = FabricSimEngine.SimulateParallelismMfu(new ParallelismMfuRequest(OverlapCommEnabled: false));

        Assert.True(withOverlap.StepTimeMs < noOverlap.StepTimeMs);
        Assert.True(withOverlap.MfuPct > noOverlap.MfuPct);
        Assert.True(withOverlap.TokensPerSec > noOverlap.TokensPerSec);
    }

    [Fact]
    public void Fp8PrecisionBoostsThroughputAndReducesVramFootprint()
    {
        var bf16 = FabricSimEngine.SimulateParallelismMfu(new ParallelismMfuRequest(Fp8Enabled: false));
        var fp8 = FabricSimEngine.SimulateParallelismMfu(new ParallelismMfuRequest(Fp8Enabled: true));

        Assert.True(fp8.TokensPerSec > bf16.TokensPerSec);
        Assert.True(fp8.VramPerGpuGb < bf16.VramPerGpuGb);
        Assert.True(fp8.GpuPeakTflops > bf16.GpuPeakTflops);
    }

    [Fact]
    public void SmallMicroBatchCountCreatesPipelineBubbleBoundDiagnosis()
    {
        var res = FabricSimEngine.SimulateParallelismMfu(new ParallelismMfuRequest(
            ModelParamsBillions: 405,
            TensorParallel: 8,
            PipelineParallel: 16,
            DataParallel: 4,
            MicroBatchCount: 8,
            NvlinkDomain: "NVLINK5_NVL72"));

        Assert.True(res.PpBubbleRatioPct > 14.0);
        Assert.Equal("PIPELINE_BUBBLE_BOUND", res.BottleneckDiagnosis);
    }

    [Fact]
    public void HugeModelWithTinyShardingExceedsHbmCapacity()
    {
        var res = FabricSimEngine.SimulateParallelismMfu(new ParallelismMfuRequest(
            ModelParamsBillions: 1000,
            TensorParallel: 2,
            PipelineParallel: 1,
            DataParallel: 4,
            NvlinkDomain: "NVLINK4_HGX8"));

        Assert.False(res.VramFitsHbm);
        Assert.Equal("HBM_CAPACITY_EXCEEDED", res.BottleneckDiagnosis);
    }

    [Fact]
    public void SingleStagePipelineHasZeroBubbleAndZeroP2pOverhead()
    {
        var res = FabricSimEngine.SimulateParallelismMfu(new ParallelismMfuRequest(
            ModelParamsBillions: 70,
            TensorParallel: 8,
            PipelineParallel: 1,
            DataParallel: 16));

        Assert.Equal(0.0, res.PpBubbleMs);
        Assert.Equal(0.0, res.PpBubbleRatioPct);
        Assert.Equal(0.0, res.PpP2pMs);
    }

    [Fact]
    public void AutoFailoverDramaticallySuppressesStragglerTailAmplification()
    {
        var noFailover = FabricSimEngine.SimulateStragglerEttr(new StragglerEttrRequest(
            GpuCount: 2048,
            StragglerSeverityPct: 65,
            OpticalFlapRatePerHour: 1.5,
            CheckpointMode: "ASYNC_IN_MEMORY",
            AutoFailoverEnabled: false));

        var withFailover = FabricSimEngine.SimulateStragglerEttr(new StragglerEttrRequest(
            GpuCount: 2048,
            StragglerSeverityPct: 65,
            OpticalFlapRatePerHour: 1.5,
            CheckpointMode: "ASYNC_IN_MEMORY",
            AutoFailoverEnabled: true));

        Assert.True(withFailover.EffectiveStepTimeMs < noFailover.EffectiveStepTimeMs);
        Assert.True(withFailover.TailAmplificationRatio < noFailover.TailAmplificationRatio);
        Assert.True(withFailover.GoodputEttrPct > noFailover.GoodputEttrPct + 25.0);
        Assert.True(withFailover.EttrGainFromFailoverPct > 25.0);
    }

    [Fact]
    public void AsyncInMemoryCheckpointOutperformsSyncNfsAcrossAllIntervals()
    {
        var res = FabricSimEngine.SimulateStragglerEttr(new StragglerEttrRequest(
            GpuCount: 1024,
            StragglerSeverityPct: 20,
            OpticalFlapRatePerHour: 0.3,
            CheckpointMode: "ASYNC_IN_MEMORY",
            AutoFailoverEnabled: true));

        Assert.Equal(10, res.EttrCurve.Count);
        foreach (var pt in res.EttrCurve)
        {
            Assert.True(pt.AsyncInMemoryEttrPct > pt.SyncNfsEttrPct,
                $"Expected Async ({pt.AsyncInMemoryEttrPct}) > Sync NFS ({pt.SyncNfsEttrPct}) at {pt.CheckpointIntervalMin}m");
        }
    }

    [Fact]
    public void OptimalYoungDalyCheckpointIntervalIsLongerForSyncNfsThanAsync()
    {
        var asyncRes = FabricSimEngine.SimulateStragglerEttr(new StragglerEttrRequest(CheckpointMode: "ASYNC_IN_MEMORY"));
        var syncRes = FabricSimEngine.SimulateStragglerEttr(new StragglerEttrRequest(CheckpointMode: "SYNC_NFS_STORAGE"));

        Assert.True(syncRes.OptimalCheckpointMin > asyncRes.OptimalCheckpointMin);
        Assert.InRange(asyncRes.OptimalCheckpointMin, 5.0, 240.0);
        Assert.InRange(syncRes.OptimalCheckpointMin, 5.0, 240.0);
    }

    [Theory]
    [InlineData(5, true, "OPTIMAL")]
    [InlineData(180, false, "CRITICAL_STRAGGLER")]
    public void HealthTierReflectsGoodputEttrThresholds(double severity, bool failover, string expectedTier)
    {
        var res = FabricSimEngine.SimulateStragglerEttr(new StragglerEttrRequest(
            GpuCount: 1024,
            StragglerSeverityPct: severity,
            OpticalFlapRatePerHour: failover ? 0.1 : 3.0,
            CheckpointMode: failover ? "ASYNC_IN_MEMORY" : "SYNC_NFS_STORAGE",
            AutoFailoverEnabled: failover));

        Assert.Equal(expectedTier, res.HealthTier);
    }

    [Fact]
    public void ClusterMtbfScalesInverselyWithGpuCount()
    {
        var small = FabricSimEngine.SimulateStragglerEttr(new StragglerEttrRequest(GpuCount: 256, MtbfHoursPerGpu: 4096));
        var large = FabricSimEngine.SimulateStragglerEttr(new StragglerEttrRequest(GpuCount: 2048, MtbfHoursPerGpu: 4096));

        Assert.Equal(16.0, small.ClusterMtbfHours);
        Assert.Equal(2.0, large.ClusterMtbfHours);
    }

    [Theory]
    [InlineData("pod-01; rm -rf /", "pod-01rm-rf")]
    [InlineData("$(whoami)_cluster", "whoami_cluster")]
    [InlineData("   ", "nexus-nvl72-superpod")]
    [InlineData("!!!###", "nexus-nvl72-superpod")]
    [InlineData("nvl72_prod-01", "nvl72_prod-01")]
    public void SanitizeClusterNameEliminatesShellMetacharacters(string input, string expected)
    {
        Assert.Equal(expected, FabricSimEngine.SanitizeClusterName(input));
    }

    [Fact]
    public void ExportNcclGeneratesRoceV2SpecificEcnParameters()
    {
        var roce = FabricSimEngine.ExportNcclManifest(new ExportNcclRequest(
            ClusterName: "roce-pod",
            GpuCount: 512,
            Interconnect: "ROCEV2_400",
            NvlinkDomain: "NVLINK4_HGX8",
            RailOptimized: true));

        Assert.Contains("NCCL_IB_GID_INDEX=3", roce.NcclEnvContent, StringComparison.Ordinal);
        Assert.Contains("NCCL_IB_TC=106", roce.NcclEnvContent, StringComparison.Ordinal);
        Assert.Contains("NCCL_CROSS_NIC=0", roce.NcclEnvContent, StringComparison.Ordinal);
        Assert.Contains("NCCL_NVLS_ENABLE=0", roce.NcclEnvContent, StringComparison.Ordinal);
        Assert.Equal(64, roce.NodeCount);
        Assert.Equal(8, roce.GpusPerNode);
    }

    [Fact]
    public void ExportNcclEnablesNvlsSharpForNvl72InfiniBand()
    {
        var ib = FabricSimEngine.ExportNcclManifest(new ExportNcclRequest(
            ClusterName: "gb200-superpod",
            GpuCount: 288,
            Interconnect: "IB_XDR_800",
            NvlinkDomain: "NVLINK5_NVL72",
            RailOptimized: true,
            AutoFailoverEnabled: true));

        Assert.Contains("NCCL_NVLS_ENABLE=1", ib.NcclEnvContent, StringComparison.Ordinal);
        Assert.Contains("NCCL_IB_GID_INDEX=0", ib.NcclEnvContent, StringComparison.Ordinal);
        Assert.Contains("NCCL_IB_QPS_PER_CONNECTION=8", ib.NcclEnvContent, StringComparison.Ordinal);
        Assert.Contains("#SBATCH --requeue=1", ib.SlurmSbatchScript, StringComparison.Ordinal);
        Assert.Contains("--straggler-auto-drain=true", ib.SlurmSbatchScript, StringComparison.Ordinal);
        Assert.Equal(72, ib.NodeCount);
        Assert.Equal(4, ib.GpusPerNode);
    }

    [Theory]
    [InlineData(1, 256, "IB_XDR_800", "NVLINK5_NVL72", 0.05, "INVALID_GPU_COUNT")]
    [InlineData(65536, 256, "IB_XDR_800", "NVLINK5_NVL72", 0.05, "INVALID_GPU_COUNT")]
    [InlineData(512, 0.0, "IB_XDR_800", "NVLINK5_NVL72", 0.05, "INVALID_MESSAGE_SIZE")]
    [InlineData(512, 256, "ETHERNET_10G", "NVLINK5_NVL72", 0.05, "INVALID_INTERCONNECT")]
    [InlineData(512, 256, "IB_XDR_800", "PCIE_GEN3", 0.05, "INVALID_NVLINK_DOMAIN")]
    [InlineData(512, 256, "IB_XDR_800", "NVLINK5_NVL72", 0.85, "INVALID_ECN_CONGESTION")]
    public void ValidateAllReduceRejectsInvalidInputs(
        int gpus, double msgMb, string ic, string nv, double ecn, string expectedCode)
    {
        var err = FabricSimEngine.ValidateAllReduce(new AllReduceRequest(gpus, msgMb, ic, nv, true, ecn));
        Assert.NotNull(err);
        Assert.Equal(expectedCode, err.Code);
    }

    [Theory]
    [InlineData(0.5, 8, 8, 8, 64, 8192, 16.0, "INVALID_MODEL_PARAMS")]
    [InlineData(405, 0, 8, 8, 64, 8192, 16.0, "INVALID_TP")]
    [InlineData(405, 8, 0, 8, 64, 8192, 16.0, "INVALID_PP")]
    [InlineData(405, 8, 8, 0, 64, 8192, 16.0, "INVALID_DP")]
    [InlineData(405, 8, 8, 8, 0, 8192, 16.0, "INVALID_MICROBATCH")]
    [InlineData(405, 8, 8, 8, 64, 128, 16.0, "INVALID_SEQ_LEN")]
    [InlineData(405, 8, 8, 8, 64, 8192, 0.1, "INVALID_BATCH_TOKENS")]
    public void ValidateParallelismRejectsOutOfRangeParameters(
        double paramsB, int tp, int pp, int dp, int mb, int seq, double batchM, string expectedCode)
    {
        var err = FabricSimEngine.ValidateParallelism(new ParallelismMfuRequest(paramsB, tp, pp, dp, mb, seq, batchM));
        Assert.NotNull(err);
        Assert.Equal(expectedCode, err.Code);
    }

    [Theory]
    [InlineData(4, 850, 45, 0.4, 4500, 30, "ASYNC_IN_MEMORY", "INVALID_GPU_COUNT")]
    [InlineData(512, 2, 45, 0.4, 4500, 30, "ASYNC_IN_MEMORY", "INVALID_STEP_TIME")]
    [InlineData(512, 850, -5, 0.4, 4500, 30, "ASYNC_IN_MEMORY", "INVALID_STRAGGLER")]
    [InlineData(512, 850, 45, 99, 4500, 30, "ASYNC_IN_MEMORY", "INVALID_FLAP_RATE")]
    [InlineData(512, 850, 45, 0.4, 20, 30, "ASYNC_IN_MEMORY", "INVALID_MTBF")]
    [InlineData(512, 850, 45, 0.4, 4500, 1, "ASYNC_IN_MEMORY", "INVALID_CKPT_INTERVAL")]
    [InlineData(512, 850, 45, 0.4, 4500, 30, "S3_GLACIER", "INVALID_CKPT_MODE")]
    public void ValidateStragglerEttrRejectsInvalidInputs(
        int gpus, double stepMs, double sev, double flap, double mtbf, double ckpt, string mode, string expectedCode)
    {
        var err = FabricSimEngine.ValidateStragglerEttr(new StragglerEttrRequest(gpus, stepMs, sev, flap, mtbf, ckpt, mode, true));
        Assert.NotNull(err);
        Assert.Equal(expectedCode, err.Code);
    }
}
