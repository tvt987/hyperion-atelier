using System.Globalization;
using System.Text;
using System.Text.Json;
using NexusGpuFabric.Api.Models;

namespace NexusGpuFabric.Api.Engine;

public sealed record InterconnectSpec(
    string Id,
    double RailBandwidthGbs,
    double HopLatencyUs,
    double BaseCongestionOverhead,
    bool IsRoce
);

public sealed record NvlinkDomainSpec(
    string Id,
    int DomainSize,
    double BidirectionalGbs,
    double UnidirectionalGbs,
    double IntraLatencyUs,
    double Bf16PeakTflops,
    double HbmCapacityGb,
    double RackPowerKw
);

public static class FabricSimEngine
{
    private static readonly int[] ScaleSweepGpus = [8, 16, 32, 64, 128, 256, 512, 1024, 2048, 4096];
    private static readonly double[] EttrSweepIntervals = [5, 10, 15, 20, 30, 45, 60, 90, 120, 180];
    private static readonly JsonSerializerOptions IndentedJsonOptions = new() { WriteIndented = true };

    public static readonly IReadOnlyDictionary<string, InterconnectSpec> InterconnectSpecs =
        new Dictionary<string, InterconnectSpec>(StringComparer.OrdinalIgnoreCase)
        {
            ["IB_XDR_800"] = new("IB_XDR_800", 100.0, 1.4, 0.004, false),
            ["IB_NDR_400"] = new("IB_NDR_400", 50.0, 1.8, 0.008, false),
            ["ROCEV2_800"] = new("ROCEV2_800", 100.0, 2.1, 0.032, true),
            ["ROCEV2_400"] = new("ROCEV2_400", 50.0, 2.6, 0.065, true)
        };

    public static readonly IReadOnlyDictionary<string, NvlinkDomainSpec> NvlinkDomainSpecs =
        new Dictionary<string, NvlinkDomainSpec>(StringComparer.OrdinalIgnoreCase)
        {
            ["NVLINK5_NVL72"] = new("NVLINK5_NVL72", 72, 1800.0, 900.0, 0.38, 2500.0, 192.0, 120.0),
            ["NVLINK4_HGX8"] = new("NVLINK4_HGX8", 8, 900.0, 450.0, 0.65, 989.0, 80.0, 10.2)
        };

    public static ValidationErrorResponse? ValidateAllReduce(AllReduceRequest req)
    {
        if (req.GpuCount < 2 || req.GpuCount > 16384)
        {
            return new("INVALID_GPU_COUNT", "GpuCount must be between 2 and 16384.", nameof(req.GpuCount));
        }

        if (double.IsNaN(req.MessageSizeMb) || double.IsInfinity(req.MessageSizeMb) || req.MessageSizeMb < 0.25 || req.MessageSizeMb > 16384.0)
        {
            return new("INVALID_MESSAGE_SIZE", "MessageSizeMb must be between 0.25 and 16384 MB.", nameof(req.MessageSizeMb));
        }

        if (!InterconnectSpecs.ContainsKey(req.Interconnect))
        {
            return new("INVALID_INTERCONNECT", "Unsupported interconnect fabric.", nameof(req.Interconnect));
        }

        if (!NvlinkDomainSpecs.ContainsKey(req.NvlinkDomain))
        {
            return new("INVALID_NVLINK_DOMAIN", "Unsupported NVLink domain profile.", nameof(req.NvlinkDomain));
        }

        if (double.IsNaN(req.EcnCongestionRatio) || double.IsInfinity(req.EcnCongestionRatio) || req.EcnCongestionRatio < 0.0 || req.EcnCongestionRatio > 0.5)
        {
            return new("INVALID_ECN_CONGESTION", "EcnCongestionRatio must be between 0.0 and 0.5.", nameof(req.EcnCongestionRatio));
        }

        return null;
    }

    public static ValidationErrorResponse? ValidateParallelism(ParallelismMfuRequest req)
    {
        if (double.IsNaN(req.ModelParamsBillions) || req.ModelParamsBillions < 1.0 || req.ModelParamsBillions > 4000.0)
        {
            return new("INVALID_MODEL_PARAMS", "ModelParamsBillions must be between 1 and 4000.", nameof(req.ModelParamsBillions));
        }

        if (req.TensorParallel < 1 || req.TensorParallel > 64)
        {
            return new("INVALID_TP", "TensorParallel must be between 1 and 64.", nameof(req.TensorParallel));
        }

        if (req.PipelineParallel < 1 || req.PipelineParallel > 64)
        {
            return new("INVALID_PP", "PipelineParallel must be between 1 and 64.", nameof(req.PipelineParallel));
        }

        if (req.DataParallel < 1 || req.DataParallel > 2048)
        {
            return new("INVALID_DP", "DataParallel must be between 1 and 2048.", nameof(req.DataParallel));
        }

        long totalGpus = (long)req.TensorParallel * req.PipelineParallel * req.DataParallel;
        if (totalGpus < 1 || totalGpus > 32768)
        {
            return new("INVALID_CLUSTER_SCALE", "Total GPUs (TP * PP * DP) must be between 1 and 32768.", "TotalGpus");
        }

        if (req.MicroBatchCount < 1 || req.MicroBatchCount > 1024)
        {
            return new("INVALID_MICROBATCH", "MicroBatchCount must be between 1 and 1024.", nameof(req.MicroBatchCount));
        }

        if (req.SeqLength < 512 || req.SeqLength > 262144)
        {
            return new("INVALID_SEQ_LEN", "SeqLength must be between 512 and 262144.", nameof(req.SeqLength));
        }

        if (double.IsNaN(req.GlobalBatchTokensM) || req.GlobalBatchTokensM < 0.25 || req.GlobalBatchTokensM > 128.0)
        {
            return new("INVALID_BATCH_TOKENS", "GlobalBatchTokensM must be between 0.25 and 128.0 million tokens.", nameof(req.GlobalBatchTokensM));
        }

        if (!InterconnectSpecs.ContainsKey(req.Interconnect))
        {
            return new("INVALID_INTERCONNECT", "Unsupported interconnect fabric.", nameof(req.Interconnect));
        }

        if (!NvlinkDomainSpecs.ContainsKey(req.NvlinkDomain))
        {
            return new("INVALID_NVLINK_DOMAIN", "Unsupported NVLink domain profile.", nameof(req.NvlinkDomain));
        }

        return null;
    }

    public static ValidationErrorResponse? ValidateStragglerEttr(StragglerEttrRequest req)
    {
        if (req.GpuCount < 8 || req.GpuCount > 32768)
        {
            return new("INVALID_GPU_COUNT", "GpuCount must be between 8 and 32768.", nameof(req.GpuCount));
        }

        if (double.IsNaN(req.BaseStepTimeMs) || req.BaseStepTimeMs < 10.0 || req.BaseStepTimeMs > 60000.0)
        {
            return new("INVALID_STEP_TIME", "BaseStepTimeMs must be between 10 and 60000 ms.", nameof(req.BaseStepTimeMs));
        }

        if (double.IsNaN(req.StragglerSeverityPct) || req.StragglerSeverityPct < 0.0 || req.StragglerSeverityPct > 500.0)
        {
            return new("INVALID_STRAGGLER", "StragglerSeverityPct must be between 0 and 500.", nameof(req.StragglerSeverityPct));
        }

        if (double.IsNaN(req.OpticalFlapRatePerHour) || req.OpticalFlapRatePerHour < 0.0 || req.OpticalFlapRatePerHour > 60.0)
        {
            return new("INVALID_FLAP_RATE", "OpticalFlapRatePerHour must be between 0 and 60.", nameof(req.OpticalFlapRatePerHour));
        }

        if (double.IsNaN(req.MtbfHoursPerGpu) || req.MtbfHoursPerGpu < 100.0 || req.MtbfHoursPerGpu > 100000.0)
        {
            return new("INVALID_MTBF", "MtbfHoursPerGpu must be between 100 and 100000 hours.", nameof(req.MtbfHoursPerGpu));
        }

        if (double.IsNaN(req.CheckpointIntervalMin) || req.CheckpointIntervalMin < 2.0 || req.CheckpointIntervalMin > 360.0)
        {
            return new("INVALID_CKPT_INTERVAL", "CheckpointIntervalMin must be between 2 and 360 minutes.", nameof(req.CheckpointIntervalMin));
        }

        if (!string.Equals(req.CheckpointMode, "ASYNC_IN_MEMORY", StringComparison.OrdinalIgnoreCase) &&
            !string.Equals(req.CheckpointMode, "SYNC_NFS_STORAGE", StringComparison.OrdinalIgnoreCase))
        {
            return new("INVALID_CKPT_MODE", "CheckpointMode must be ASYNC_IN_MEMORY or SYNC_NFS_STORAGE.", nameof(req.CheckpointMode));
        }

        return null;
    }

    public static ValidationErrorResponse? ValidateExportNccl(ExportNcclRequest req)
    {
        if (req.GpuCount < 2 || req.GpuCount > 32768)
        {
            return new("INVALID_GPU_COUNT", "GpuCount must be between 2 and 32768.", nameof(req.GpuCount));
        }

        if (req.TensorParallel < 1 || req.PipelineParallel < 1 || req.DataParallel < 1)
        {
            return new("INVALID_PARALLELISM", "TP, PP, and DP must each be >= 1.", "Parallelism");
        }

        if (!InterconnectSpecs.ContainsKey(req.Interconnect))
        {
            return new("INVALID_INTERCONNECT", "Unsupported interconnect fabric.", nameof(req.Interconnect));
        }

        if (!NvlinkDomainSpecs.ContainsKey(req.NvlinkDomain))
        {
            return new("INVALID_NVLINK_DOMAIN", "Unsupported NVLink domain profile.", nameof(req.NvlinkDomain));
        }

        if (!string.Equals(req.CheckpointMode, "ASYNC_IN_MEMORY", StringComparison.OrdinalIgnoreCase) &&
            !string.Equals(req.CheckpointMode, "SYNC_NFS_STORAGE", StringComparison.OrdinalIgnoreCase))
        {
            return new("INVALID_CKPT_MODE", "CheckpointMode must be ASYNC_IN_MEMORY or SYNC_NFS_STORAGE.", nameof(req.CheckpointMode));
        }

        return null;
    }

    public static AllReduceResponse SimulateAllReduce(AllReduceRequest req)
    {
        var ic = InterconnectSpecs[req.Interconnect];
        var nv = NvlinkDomainSpecs[req.NvlinkDomain];

        var single = ComputeAllReducePoint(
            req.GpuCount,
            req.MessageSizeMb,
            ic,
            nv,
            req.RailOptimized,
            req.EcnCongestionRatio);

        var curve = new List<ScaleSweepPoint>(ScaleSweepGpus.Length);
        foreach (int gpus in ScaleSweepGpus)
        {
            var pt = ComputeAllReducePoint(
                gpus,
                req.MessageSizeMb,
                ic,
                nv,
                req.RailOptimized,
                req.EcnCongestionRatio);

            curve.Add(new ScaleSweepPoint(
                gpus,
                Round(pt.RingTotalLatencyMs, 4),
                Round(pt.TreeTotalLatencyMs, 4),
                Round(pt.RingBusBwGbs, 2),
                Round(pt.TreeBusBwGbs, 2),
                pt.RecommendedAlgorithm));
        }

        return new AllReduceResponse(
            req.GpuCount,
            nv.DomainSize,
            single.EffectiveDomainCount,
            Round(req.MessageSizeMb, 3),
            ic.Id,
            nv.Id,
            req.RailOptimized,
            Round(nv.BidirectionalGbs, 2),
            Round(single.EffInterGbs, 2),
            Round(single.RingLatencyTermMs, 4),
            Round(single.RingBandwidthTermMs, 4),
            Round(single.RingTotalLatencyMs, 4),
            Round(single.RingAlgoBwGbs, 2),
            Round(single.RingBusBwGbs, 2),
            Round(single.TreeLatencyTermMs, 4),
            Round(single.TreeBandwidthTermMs, 4),
            Round(single.TreeTotalLatencyMs, 4),
            Round(single.TreeAlgoBwGbs, 2),
            Round(single.TreeBusBwGbs, 2),
            single.RecommendedAlgorithm,
            Round(single.SpeedupPct, 2),
            curve);
    }

    private sealed record AllReduceCoreMetrics(
        int EffectiveDomainCount,
        double EffInterGbs,
        double RingLatencyTermMs,
        double RingBandwidthTermMs,
        double RingTotalLatencyMs,
        double RingAlgoBwGbs,
        double RingBusBwGbs,
        double TreeLatencyTermMs,
        double TreeBandwidthTermMs,
        double TreeTotalLatencyMs,
        double TreeAlgoBwGbs,
        double TreeBusBwGbs,
        string RecommendedAlgorithm,
        double SpeedupPct
    );

    private static AllReduceCoreMetrics ComputeAllReducePoint(
        int gpuCount,
        double messageSizeMb,
        InterconnectSpec ic,
        NvlinkDomainSpec nv,
        bool railOptimized,
        double ecnCongestionRatio)
    {
        int effectiveDomainCount = Math.Max(1, (int)Math.Ceiling((double)gpuCount / nv.DomainSize));
        int localGroupSize = Math.Min(gpuCount, nv.DomainSize);

        double congestionPenalty = ic.IsRoce
            ? ic.BaseCongestionOverhead + ecnCongestionRatio * 0.65
            : ic.BaseCongestionOverhead + ecnCongestionRatio * 0.12;

        double congestionFactor = Math.Max(0.25, 1.0 - congestionPenalty);
        double railFactor = railOptimized ? 1.0 : 0.78;
        double effInterGbs = Math.Max(4.0, ic.RailBandwidthGbs * congestionFactor * railFactor);
        double effAlphaInterUs = ic.HopLatencyUs * (railOptimized ? 1.0 : 1.35) * (1.0 + ecnCongestionRatio * (ic.IsRoce ? 1.8 : 0.35));

        double msgGb = messageSizeMb / 1024.0;
        double ringFactor = 2.0 * (gpuCount - 1.0) / gpuCount;
        double nvEffGbs = nv.UnidirectionalGbs * 0.92;

        double ringLatencyTermMs;
        double ringBandwidthTermMs;
        double treeLatencyTermMs;
        double treeBandwidthTermMs;

        if (effectiveDomainCount == 1)
        {
            double localFactor = 2.0 * (localGroupSize - 1.0) / localGroupSize;
            double intraBwMs = (localFactor * msgGb / nvEffGbs) * 1000.0;
            ringLatencyTermMs = (2.0 * (localGroupSize - 1.0) * nv.IntraLatencyUs) / 1000.0;
            ringBandwidthTermMs = intraBwMs;

            double treeLocalDepth = Math.Ceiling(Math.Log2(Math.Max(2, localGroupSize)));
            treeLatencyTermMs = (2.0 * treeLocalDepth * nv.IntraLatencyUs * 1.15) / 1000.0;
            treeBandwidthTermMs = intraBwMs * 1.04;
        }
        else
        {
            double interFactor = 2.0 * (effectiveDomainCount - 1.0) / effectiveDomainCount;
            double localDepth = Math.Ceiling(Math.Log2(Math.Max(2, localGroupSize)));
            double interTreeDepth = Math.Ceiling(Math.Log2(effectiveDomainCount));

            ringLatencyTermMs = (2.0 * (effectiveDomainCount - 1.0) * effAlphaInterUs + 2.0 * (localGroupSize - 1.0) * nv.IntraLatencyUs) / 1000.0;
            ringBandwidthTermMs = ((interFactor * msgGb / effInterGbs) + (msgGb / nvEffGbs) * 0.5) * 1000.0;

            treeLatencyTermMs = (2.0 * interTreeDepth * effAlphaInterUs * 1.18 + 2.0 * localDepth * nv.IntraLatencyUs) / 1000.0;
            treeBandwidthTermMs = ((interFactor * msgGb / (effInterGbs * 0.96)) + (msgGb / nvEffGbs) * 0.52) * 1000.0;
        }

        double ringTotalMs = Math.Max(0.0001, ringLatencyTermMs + ringBandwidthTermMs);
        double treeTotalMs = Math.Max(0.0001, treeLatencyTermMs + treeBandwidthTermMs);

        double ringAlgoBw = msgGb / (ringTotalMs / 1000.0);
        double ringBusBw = ringFactor * ringAlgoBw;
        double treeAlgoBw = msgGb / (treeTotalMs / 1000.0);
        double treeBusBw = ringFactor * treeAlgoBw;

        string winner = treeTotalMs < ringTotalMs ? "DOUBLE_BINARY_TREE" : "RING";
        double slower = Math.Max(ringTotalMs, treeTotalMs);
        double faster = Math.Min(ringTotalMs, treeTotalMs);
        double speedupPct = ((slower - faster) / slower) * 100.0;

        return new AllReduceCoreMetrics(
            effectiveDomainCount,
            effInterGbs,
            ringLatencyTermMs,
            ringBandwidthTermMs,
            ringTotalMs,
            ringAlgoBw,
            ringBusBw,
            treeLatencyTermMs,
            treeBandwidthTermMs,
            treeTotalMs,
            treeAlgoBw,
            treeBusBw,
            winner,
            speedupPct);
    }

    public static ParallelismMfuResponse SimulateParallelismMfu(ParallelismMfuRequest req)
    {
        var ic = InterconnectSpecs[req.Interconnect];
        var nv = NvlinkDomainSpecs[req.NvlinkDomain];

        int totalGpus = req.TensorParallel * req.PipelineParallel * req.DataParallel;
        double gpuPeakTflops = nv.Bf16PeakTflops * (req.Fp8Enabled ? 1.65 : 1.0);

        double flopsPerStep = 6.0 * req.ModelParamsBillions * 1e9 * (req.GlobalBatchTokensM * 1e6) * (1.0 + 0.000012 * req.SeqLength);
        double idealComputeMs = (flopsPerStep / (totalGpus * gpuPeakTflops * 1e12)) * 1000.0;
        double kernelComputeMs = idealComputeMs / 0.78;

        double ppBubbleRatio = req.PipelineParallel > 1
            ? (req.PipelineParallel - 1.0) / (req.PipelineParallel - 1.0 + req.MicroBatchCount * 1.5)
            : 0.0;
        double ppBubbleMs = kernelComputeMs * ppBubbleRatio;

        double congestionFactor = Math.Max(0.25, 1.0 - ic.BaseCongestionOverhead);
        double effInterGbs = Math.Max(4.0, ic.RailBandwidthGbs * congestionFactor * (req.RailOptimized ? 1.0 : 0.78));

        bool tpCrossesNvlink = req.TensorParallel > nv.DomainSize;
        double tpBwGbs = tpCrossesNvlink ? effInterGbs * 0.90 : nv.UnidirectionalGbs * 0.88;
        double tpVolumeGb = req.ModelParamsBillions * 0.042 * (req.SeqLength / 8192.0) * (req.Fp8Enabled ? 0.55 : 1.0);
        double tpRawCommMs = req.TensorParallel > 1
            ? ((2.0 * (req.TensorParallel - 1.0) / req.TensorParallel) * tpVolumeGb / tpBwGbs) * 1000.0
            : 0.0;
        double tpExposedCommMs = tpRawCommMs * (req.OverlapCommEnabled ? 0.55 : 1.0);

        double ppP2pMs = req.PipelineParallel > 1
            ? ((req.ModelParamsBillions * 0.006 * (req.SeqLength / 8192.0) * (req.Fp8Enabled ? 0.55 : 1.0)) / effInterGbs) * 1000.0 * (req.OverlapCommEnabled ? 0.35 : 1.0)
            : 0.0;

        double dpExposedCommMs = 0.0;
        if (req.DataParallel > 1)
        {
            double dpPayloadGb = (2.0 * req.ModelParamsBillions) / (req.TensorParallel * req.PipelineParallel);
            double dpPayloadMb = Math.Max(1.0, dpPayloadGb * 1024.0);
            var dpAllReduce = ComputeAllReducePoint(
                req.DataParallel,
                dpPayloadMb,
                ic,
                nv,
                req.RailOptimized,
                0.03);
            double dpRawCommMs = Math.Min(dpAllReduce.RingTotalLatencyMs, dpAllReduce.TreeTotalLatencyMs);
            dpExposedCommMs = dpRawCommMs * (req.OverlapCommEnabled ? 0.28 : 1.0);
        }

        double stepTimeMs = kernelComputeMs + ppBubbleMs + tpExposedCommMs + ppP2pMs + dpExposedCommMs;
        double achievedTflops = (flopsPerStep / (stepTimeMs / 1000.0)) / (totalGpus * 1e12);
        double mfuPct = Math.Clamp((achievedTflops / gpuPeakTflops) * 100.0, 1.0, 95.0);
        double tokensPerSec = (req.GlobalBatchTokensM * 1e6) / (stepTimeMs / 1000.0);
        double commOverheadPct = ((ppBubbleMs + tpExposedCommMs + ppP2pMs + dpExposedCommMs) / stepTimeMs) * 100.0;

        double paramsPerRankB = req.ModelParamsBillions / (req.TensorParallel * req.PipelineParallel);
        double weightsAndGradsGb = paramsPerRankB * (req.Fp8Enabled ? 3.0 : 4.0);
        double optimizerShardedGb = (paramsPerRankB * 12.0) / Math.Max(1, req.DataParallel);
        double activationsGb = Math.Max(4.0, (req.SeqLength / 8192.0) * (req.ModelParamsBillions / 40.0) / Math.Max(1, req.TensorParallel));
        double vramPerGpuGb = weightsAndGradsGb + optimizerShardedGb + activationsGb;
        bool vramFitsHbm = vramPerGpuGb <= nv.HbmCapacityGb;

        string diagnosis;
        if (tpCrossesNvlink)
        {
            diagnosis = "TP_SPILLS_OVER_RDMA";
        }
        else if (!vramFitsHbm)
        {
            diagnosis = "HBM_CAPACITY_EXCEEDED";
        }
        else if (ppBubbleRatio > 0.14)
        {
            diagnosis = "PIPELINE_BUBBLE_BOUND";
        }
        else if (dpExposedCommMs > tpExposedCommMs && dpExposedCommMs > ppBubbleMs && dpExposedCommMs > kernelComputeMs * 0.15)
        {
            diagnosis = "DP_ALLREDUCE_BOUND";
        }
        else
        {
            diagnosis = "COMPUTE_OPTIMAL_BALANCED";
        }

        return new ParallelismMfuResponse(
            totalGpus,
            Round(req.ModelParamsBillions, 2),
            req.TensorParallel,
            req.PipelineParallel,
            req.DataParallel,
            Round(gpuPeakTflops, 1),
            Round(achievedTflops, 1),
            Round(mfuPct, 2),
            Round(tokensPerSec, 1),
            Round(stepTimeMs, 2),
            Round(kernelComputeMs, 2),
            Round(ppBubbleMs, 2),
            Round(ppBubbleRatio * 100.0, 2),
            Round(tpExposedCommMs, 2),
            Round(ppP2pMs, 2),
            Round(dpExposedCommMs, 2),
            Round(commOverheadPct, 2),
            tpCrossesNvlink,
            Round(vramPerGpuGb, 2),
            Round(nv.HbmCapacityGb, 1),
            vramFitsHbm,
            diagnosis);
    }

    public static StragglerEttrResponse SimulateStragglerEttr(StragglerEttrRequest req)
    {
        bool isAsync = string.Equals(req.CheckpointMode, "ASYNC_IN_MEMORY", StringComparison.OrdinalIgnoreCase);
        var current = ComputeEttrMetrics(
            req.GpuCount,
            req.BaseStepTimeMs,
            req.StragglerSeverityPct,
            req.OpticalFlapRatePerHour,
            req.MtbfHoursPerGpu,
            req.CheckpointIntervalMin,
            isAsync,
            req.AutoFailoverEnabled);

        var baselineNoFailover = ComputeEttrMetrics(
            req.GpuCount,
            req.BaseStepTimeMs,
            req.StragglerSeverityPct,
            req.OpticalFlapRatePerHour,
            req.MtbfHoursPerGpu,
            req.CheckpointIntervalMin,
            isAsync,
            false);

        var curve = new List<EttrCurvePoint>(EttrSweepIntervals.Length);
        foreach (double interval in EttrSweepIntervals)
        {
            var asyncPt = ComputeEttrMetrics(
                req.GpuCount,
                req.BaseStepTimeMs,
                req.StragglerSeverityPct,
                req.OpticalFlapRatePerHour,
                req.MtbfHoursPerGpu,
                interval,
                true,
                req.AutoFailoverEnabled);

            var syncPt = ComputeEttrMetrics(
                req.GpuCount,
                req.BaseStepTimeMs,
                req.StragglerSeverityPct,
                req.OpticalFlapRatePerHour,
                req.MtbfHoursPerGpu,
                interval,
                false,
                req.AutoFailoverEnabled);

            curve.Add(new EttrCurvePoint(
                interval,
                Round(asyncPt.GoodputEttrPct, 2),
                Round(syncPt.GoodputEttrPct, 2)));
        }

        string healthTier = current.GoodputEttrPct >= 88.0
            ? "OPTIMAL"
            : current.GoodputEttrPct >= 70.0
                ? "DEGRADED_WATCH"
                : "CRITICAL_STRAGGLER";

        return new StragglerEttrResponse(
            req.GpuCount,
            Round(req.BaseStepTimeMs, 2),
            Round(current.EffectiveStepTimeMs, 2),
            Round(current.EffectiveStragglerPenaltyPct, 2),
            Round(current.FlapStallOverheadPct, 2),
            Round(current.TailAmplificationRatio, 4),
            Round(current.ClusterMtbfHours, 2),
            Round(req.CheckpointIntervalMin, 1),
            Round(current.OptimalCheckpointMin, 1),
            Round(current.CkptWriteStallMin, 2),
            Round(current.RecoveryDowntimeMin, 2),
            Round(current.WastedRollbackMin, 2),
            Round(current.RawAvailabilityPct, 2),
            Round(current.GoodputEttrPct, 2),
            Round(baselineNoFailover.GoodputEttrPct, 2),
            Round(current.GoodputEttrPct - baselineNoFailover.GoodputEttrPct, 2),
            isAsync ? "ASYNC_IN_MEMORY" : "SYNC_NFS_STORAGE",
            req.AutoFailoverEnabled,
            healthTier,
            curve);
    }

    private sealed record EttrCoreMetrics(
        double EffectiveStepTimeMs,
        double EffectiveStragglerPenaltyPct,
        double FlapStallOverheadPct,
        double TailAmplificationRatio,
        double ClusterMtbfHours,
        double OptimalCheckpointMin,
        double CkptWriteStallMin,
        double RecoveryDowntimeMin,
        double WastedRollbackMin,
        double RawAvailabilityPct,
        double GoodputEttrPct
    );

    private static EttrCoreMetrics ComputeEttrMetrics(
        int gpuCount,
        double baseStepTimeMs,
        double stragglerSeverityPct,
        double opticalFlapRatePerHour,
        double mtbfHoursPerGpu,
        double checkpointIntervalMin,
        bool isAsyncInMemory,
        bool autoFailoverEnabled)
    {
        double scaleJitter = 1.0 + 0.08 * Math.Log2(Math.Max(2.0, gpuCount / 8.0));
        double rawStragglerPenalty = stragglerSeverityPct * scaleJitter;
        double rawFlapOverhead = Math.Min(45.0, opticalFlapRatePerHour * 1.85);

        double effStragglerPenalty = autoFailoverEnabled ? rawStragglerPenalty * 0.08 : rawStragglerPenalty;
        double effFlapOverhead = autoFailoverEnabled ? rawFlapOverhead * 0.20 : rawFlapOverhead;

        double effectiveStepTimeMs = baseStepTimeMs * (1.0 + effStragglerPenalty / 100.0) * (1.0 + effFlapOverhead / 100.0);
        double tailAmplification = effectiveStepTimeMs / baseStepTimeMs;

        double clusterMtbfHours = Math.Max(0.25, mtbfHoursPerGpu / gpuCount);
        double clusterMtbfMin = clusterMtbfHours * 60.0;

        double ckptWriteStallMin = isAsyncInMemory ? 0.12 : 4.8;
        double recoveryDowntimeMin = (isAsyncInMemory, autoFailoverEnabled) switch
        {
            (true, true) => 1.8,
            (true, false) => 6.5,
            (false, true) => 11.5,
            (false, false) => 22.0
        };

        double wastedRollbackMin = 0.5 * checkpointIntervalMin;
        double numCkpts = clusterMtbfMin / checkpointIntervalMin;
        double ckptStallTotalMin = numCkpts * ckptWriteStallMin;

        double rawAvailability = Math.Clamp(
            (clusterMtbfMin - wastedRollbackMin - ckptStallTotalMin) / (clusterMtbfMin + recoveryDowntimeMin),
            0.05,
            0.998);

        double goodputEttrPct = Math.Clamp((rawAvailability / tailAmplification) * 100.0, 5.0, 99.5);
        double optimalCheckpointMin = Math.Clamp(Math.Sqrt(2.0 * ckptWriteStallMin * clusterMtbfMin), 5.0, 240.0);

        return new EttrCoreMetrics(
            effectiveStepTimeMs,
            effStragglerPenalty,
            effFlapOverhead,
            tailAmplification,
            clusterMtbfHours,
            optimalCheckpointMin,
            ckptWriteStallMin,
            recoveryDowntimeMin,
            wastedRollbackMin,
            rawAvailability * 100.0,
            goodputEttrPct);
    }

    public static string SanitizeClusterName(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw))
        {
            return "nexus-nvl72-superpod";
        }

        var sb = new StringBuilder(raw.Length);
        foreach (char c in raw)
        {
            if (char.IsAsciiLetterOrDigit(c) || c == '-' || c == '_')
            {
                sb.Append(c);
            }
            if (sb.Length >= 48)
            {
                break;
            }
        }

        string cleaned = sb.ToString().Trim('-', '_');
        return string.IsNullOrEmpty(cleaned) ? "nexus-nvl72-superpod" : cleaned;
    }

    public static ExportNcclResponse ExportNcclManifest(ExportNcclRequest req)
    {
        var ic = InterconnectSpecs[req.Interconnect];
        var nv = NvlinkDomainSpecs[req.NvlinkDomain];
        string safeName = SanitizeClusterName(req.ClusterName);

        var sim = SimulateAllReduce(new AllReduceRequest(
            req.GpuCount,
            req.MessageSizeMb,
            req.Interconnect,
            req.NvlinkDomain,
            req.RailOptimized,
            ic.IsRoce ? 0.05 : 0.01));

        string ncclAlgo = sim.RecommendedAlgorithm == "DOUBLE_BINARY_TREE" ? "Tree" : "Ring";
        int gpusPerNode = nv.DomainSize == 72 ? 4 : 8;
        int nodeCount = Math.Max(1, (int)Math.Ceiling((double)req.GpuCount / gpusPerNode));
        bool isAsync = string.Equals(req.CheckpointMode, "ASYNC_IN_MEMORY", StringComparison.OrdinalIgnoreCase);

        var envSb = new StringBuilder();
        envSb.AppendLine("# Nexus GPU RayCluster v3.0 — Production NCCL 2.21+ Fabric Profile");
        envSb.AppendLine(FormattableString.Invariant($"# Cluster: {safeName} | GPUs: {req.GpuCount} | Fabric: {ic.Id} | Domain: {nv.Id}"));
        envSb.AppendLine(FormattableString.Invariant($"export NCCL_ALGO={ncclAlgo}"));
        envSb.AppendLine("export NCCL_PROTO=Simple");
        envSb.AppendLine(FormattableString.Invariant($"export NCCL_NVLS_ENABLE={(nv.DomainSize == 72 ? 1 : 0)}"));
        envSb.AppendLine(FormattableString.Invariant($"export NCCL_IB_DISABLE=0"));
        envSb.AppendLine(FormattableString.Invariant($"export NCCL_IB_GID_INDEX={(ic.IsRoce ? 3 : 0)}"));
        envSb.AppendLine(FormattableString.Invariant($"export NCCL_IB_TC={(ic.IsRoce ? 106 : 0)}"));
        envSb.AppendLine(FormattableString.Invariant($"export NCCL_IB_SL={(ic.IsRoce ? 3 : 0)}"));
        envSb.AppendLine(FormattableString.Invariant($"export NCCL_IB_QPS_PER_CONNECTION={(ic.RailBandwidthGbs >= 100.0 ? 8 : 4)}"));
        envSb.AppendLine(FormattableString.Invariant($"export NCCL_CROSS_NIC={(req.RailOptimized ? 0 : 1)}"));
        envSb.AppendLine("export NCCL_NET_GDR_LEVEL=SYS");
        envSb.AppendLine("export NCCL_ASYNC_ERROR_HANDLING=1");
        envSb.AppendLine(FormattableString.Invariant($"export TORCH_NCCL_HEARTBEAT_TIMEOUT_SEC={(req.AutoFailoverEnabled ? 45 : 300)}"));
        envSb.AppendLine(FormattableString.Invariant($"export NEXUS_CKPT_MODE={(isAsync ? "ASYNC_IN_MEMORY" : "SYNC_NFS_STORAGE")}"));

        var slurmSb = new StringBuilder();
        slurmSb.AppendLine("#!/usr/bin/env bash");
        slurmSb.AppendLine(FormattableString.Invariant($"#SBATCH --job-name={safeName}"));
        slurmSb.AppendLine(FormattableString.Invariant($"#SBATCH --nodes={nodeCount}"));
        slurmSb.AppendLine(FormattableString.Invariant($"#SBATCH --ntasks-per-node={gpusPerNode}"));
        slurmSb.AppendLine(FormattableString.Invariant($"#SBATCH --gpus-per-node={gpusPerNode}"));
        slurmSb.AppendLine("#SBATCH --exclusive");
        slurmSb.AppendLine("#SBATCH --switches=1@00:15:00");
        slurmSb.AppendLine(FormattableString.Invariant($"#SBATCH --requeue={(req.AutoFailoverEnabled ? "1" : "0")}"));
        slurmSb.AppendLine();
        slurmSb.AppendLine("set -euo pipefail");
        slurmSb.AppendLine("source ./nccl.env");
        slurmSb.AppendLine();
        slurmSb.AppendLine("srun --kill-on-bad-exit=1 \\");
        slurmSb.AppendLine("  torchrun \\");
        slurmSb.AppendLine(FormattableString.Invariant($"    --nnodes={nodeCount} \\"));
        slurmSb.AppendLine(FormattableString.Invariant($"    --nproc_per_node={gpusPerNode} \\"));
        slurmSb.AppendLine("    --rdzv_backend=c10d \\");
        slurmSb.AppendLine("    train_megatron_ray.py \\");
        slurmSb.AppendLine(FormattableString.Invariant($"    --tensor-model-parallel-size={req.TensorParallel} \\"));
        slurmSb.AppendLine(FormattableString.Invariant($"    --pipeline-model-parallel-size={req.PipelineParallel} \\"));
        slurmSb.AppendLine(FormattableString.Invariant($"    --data-parallel-size={req.DataParallel} \\"));
        slurmSb.AppendLine(FormattableString.Invariant($"    --checkpoint-backend={(isAsync ? "async-dram-nvme" : "sync-nfs")} \\"));
        slurmSb.AppendLine(FormattableString.Invariant($"    --straggler-auto-drain={(req.AutoFailoverEnabled ? "true" : "false")}"));

        var manifestObj = new
        {
            schema = "nexus.gpu.raycluster/v3.0",
            clusterName = safeName,
            gpuCount = req.GpuCount,
            nodeCount,
            gpusPerNode,
            parallelism = new { tp = req.TensorParallel, pp = req.PipelineParallel, dp = req.DataParallel },
            fabric = new
            {
                interconnect = ic.Id,
                nvlinkDomain = nv.Id,
                railOptimized = req.RailOptimized,
                recommendedCollective = sim.RecommendedAlgorithm,
                projectedBusBwGbs = sim.RecommendedAlgorithm == "DOUBLE_BINARY_TREE" ? sim.TreeBusBwGbs : sim.RingBusBwGbs
            },
            resilience = new
            {
                checkpointMode = isAsync ? "ASYNC_IN_MEMORY" : "SYNC_NFS_STORAGE",
                autoFailoverEnabled = req.AutoFailoverEnabled
            }
        };

        string manifestJson = JsonSerializer.Serialize(manifestObj, IndentedJsonOptions);

        return new ExportNcclResponse(
            safeName,
            sim.RecommendedAlgorithm,
            envSb.ToString(),
            slurmSb.ToString(),
            manifestJson,
            nodeCount,
            gpusPerNode);
    }

    private static double Round(double value, int digits) =>
        Math.Round(value, digits, MidpointRounding.AwayFromZero);
}
