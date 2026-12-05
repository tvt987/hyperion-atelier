using System.Text.Json;
using NexusGpuFabric.Api.Engine;
using NexusGpuFabric.Api.Models;
using Xunit;

namespace NexusGpuFabric.Tests;

public sealed class GoldenParityTests
{
    private static readonly JsonDocument GoldenDoc = LoadGoldenDocument();

    private static JsonDocument LoadGoldenDocument()
    {
        string? dir = AppContext.BaseDirectory;
        while (!string.IsNullOrEmpty(dir))
        {
            string candidate = Path.Combine(dir, "tests", "golden_vectors.json");
            if (File.Exists(candidate))
            {
                return JsonDocument.Parse(File.ReadAllText(candidate));
            }
            dir = Directory.GetParent(dir)?.FullName;
        }
        throw new FileNotFoundException("Could not locate shared tests/golden_vectors.json from test output directory.");
    }

    [Fact]
    public void SharedGoldenVectorsSchemaIsV4WithAllDomains()
    {
        var root = GoldenDoc.RootElement;
        Assert.Equal("4.0.0", root.GetProperty("version").GetString());
        Assert.True(root.GetProperty("allReduce").GetArrayLength() >= 3);
        Assert.True(root.GetProperty("parallelism").GetArrayLength() >= 3);
        Assert.True(root.GetProperty("policyAb").GetArrayLength() >= 2);
        Assert.True(root.GetProperty("finOps").GetArrayLength() >= 1);
        Assert.True(root.GetProperty("stepReplay").GetArrayLength() >= 2);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(1)]
    [InlineData(2)]
    public void AllReduceGoldenVectorMatchesTypeScriptBitExact(int idx)
    {
        var item = GoldenDoc.RootElement.GetProperty("allReduce")[idx];
        var inp = item.GetProperty("input");
        var exp = item.GetProperty("expected");

        var actual = FabricSimEngine.SimulateAllReduce(new AllReduceRequest(
            GpuCount: inp.GetProperty("gpuCount").GetInt32(),
            MessageSizeMb: inp.GetProperty("messageSizeMb").GetDouble(),
            Interconnect: inp.GetProperty("interconnect").GetString()!,
            NvlinkDomain: inp.GetProperty("nvlinkDomain").GetString()!,
            RailOptimized: inp.GetProperty("railOptimized").GetBoolean(),
            EcnCongestionRatio: inp.GetProperty("ecnCongestionRatio").GetDouble()));

        Assert.Equal(exp.GetProperty("effectiveDomainCount").GetInt32(), actual.EffectiveDomainCount);
        Assert.Equal(exp.GetProperty("effectiveInterNodeRailGbs").GetDouble(), actual.EffectiveInterNodeRailGbs, 2);
        Assert.Equal(exp.GetProperty("ringTotalLatencyMs").GetDouble(), actual.RingTotalLatencyMs, 3);
        Assert.Equal(exp.GetProperty("treeTotalLatencyMs").GetDouble(), actual.TreeTotalLatencyMs, 3);
        Assert.Equal(exp.GetProperty("hierarchicalTotalLatencyMs").GetDouble(), actual.HierarchicalTotalLatencyMs, 3);
        Assert.Equal(exp.GetProperty("ringBusBwGbs").GetDouble(), actual.RingBusBwGbs, 2);
        Assert.Equal(exp.GetProperty("treeBusBwGbs").GetDouble(), actual.TreeBusBwGbs, 2);
        Assert.Equal(exp.GetProperty("hierarchicalBusBwGbs").GetDouble(), actual.HierarchicalBusBwGbs, 2);
        Assert.Equal(exp.GetProperty("recommendedAlgorithm").GetString(), actual.RecommendedAlgorithm);
        Assert.Equal(exp.GetProperty("optimalWithNvlsAlgorithm").GetString(), actual.OptimalWithNvlsAlgorithm);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(1)]
    [InlineData(2)]
    public void FourDParallelismGoldenVectorMatchesTypeScriptBitExact(int idx)
    {
        var item = GoldenDoc.RootElement.GetProperty("parallelism")[idx];
        var inp = item.GetProperty("input");
        var exp = item.GetProperty("expected");

        var actual = FabricSimEngine.SimulateParallelismMfu(new ParallelismMfuRequest(
            ModelParamsBillions: inp.GetProperty("modelParamsBillions").GetDouble(),
            TensorParallel: inp.GetProperty("tensorParallel").GetInt32(),
            PipelineParallel: inp.GetProperty("pipelineParallel").GetInt32(),
            DataParallel: inp.GetProperty("dataParallel").GetInt32(),
            MicroBatchCount: inp.GetProperty("microBatchCount").GetInt32(),
            SeqLength: inp.GetProperty("seqLength").GetInt32(),
            GlobalBatchTokensM: inp.GetProperty("globalBatchTokensM").GetDouble(),
            Interconnect: inp.GetProperty("interconnect").GetString()!,
            NvlinkDomain: inp.GetProperty("nvlinkDomain").GetString()!,
            RailOptimized: inp.GetProperty("railOptimized").GetBoolean(),
            Fp8Enabled: inp.GetProperty("fp8Enabled").GetBoolean(),
            OverlapCommEnabled: inp.GetProperty("overlapCommEnabled").GetBoolean(),
            ContextParallel: inp.GetProperty("contextParallel").GetInt32(),
            MoeActiveRatio: inp.GetProperty("moeActiveRatio").GetDouble()));

        Assert.Equal(exp.GetProperty("totalGpus").GetInt32(), actual.TotalGpus);
        Assert.Equal(exp.GetProperty("activeParamsBillions").GetDouble(), actual.ActiveParamsBillions, 2);
        Assert.Equal(exp.GetProperty("mfuPct").GetDouble(), actual.MfuPct, 2);
        Assert.Equal(exp.GetProperty("stepTimeMs").GetDouble(), actual.StepTimeMs, 2);
        Assert.Equal(exp.GetProperty("cpExposedCommMs").GetDouble(), actual.CpExposedCommMs, 2);
        Assert.Equal(exp.GetProperty("vramPerGpuGb").GetDouble(), actual.VramPerGpuGb, 2);
        Assert.Equal(exp.GetProperty("vramFitsHbm").GetBoolean(), actual.VramFitsHbm);
        Assert.Equal(exp.GetProperty("bottleneckDiagnosis").GetString(), actual.BottleneckDiagnosis);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(1)]
    public void PolicyAbGoldenVectorMatchesTypeScriptBitExact(int idx)
    {
        var item = GoldenDoc.RootElement.GetProperty("policyAb")[idx];
        var inp = item.GetProperty("input");
        var exp = item.GetProperty("expected");

        var actual = FabricSimEngine.SimulatePolicyAbComparison(new PolicyAbRequest(
            GpuCount: inp.GetProperty("gpuCount").GetInt32(),
            BaseStepTimeMs: inp.GetProperty("baseStepTimeMs").GetDouble(),
            StragglerSeverityPct: inp.GetProperty("stragglerSeverityPct").GetDouble(),
            OpticalFlapRatePerHour: inp.GetProperty("opticalFlapRatePerHour").GetDouble(),
            MtbfHoursPerGpu: inp.GetProperty("mtbfHoursPerGpu").GetDouble(),
            CheckpointIntervalMin: inp.GetProperty("checkpointIntervalMin").GetDouble(),
            CheckpointMode: inp.GetProperty("checkpointMode").GetString()!,
            GpuHourlyRateUsd: inp.GetProperty("gpuHourlyRateUsd").GetDouble(),
            NominalMfuPct: inp.GetProperty("nominalMfuPct").GetDouble()));

        Assert.Equal(exp.GetProperty("ettrDeltaPct").GetDouble(), actual.EttrDeltaPct, 2);
        Assert.Equal(exp.GetProperty("effectiveMfuStaticPct").GetDouble(), actual.EffectiveMfuStaticPct, 2);
        Assert.Equal(exp.GetProperty("effectiveMfuFailoverPct").GetDouble(), actual.EffectiveMfuFailoverPct, 2);
        Assert.Equal(exp.GetProperty("savedGpuHoursPerDay").GetDouble(), actual.SavedGpuHoursPerDay, 1);
        Assert.Equal(exp.GetProperty("savedUsdPerDay").GetDouble(), actual.SavedUsdPerDay, 1);
        Assert.Equal(exp.GetProperty("recoverySpeedupRatio").GetDouble(), actual.RecoverySpeedupRatio, 2);
    }

    [Fact]
    public void FinOpsFrontierGoldenVectorMatchesTypeScriptBitExact()
    {
        var item = GoldenDoc.RootElement.GetProperty("finOps")[0];
        var inp = item.GetProperty("input");
        var exp = item.GetProperty("expected");

        var actual = FabricSimEngine.SimulateFinOpsFrontier(new FinOpsFrontierRequest(
            ModelParamsBillions: inp.GetProperty("modelParamsBillions").GetDouble(),
            TensorParallel: inp.GetProperty("tensorParallel").GetInt32(),
            PipelineParallel: inp.GetProperty("pipelineParallel").GetInt32(),
            DataParallel: inp.GetProperty("dataParallel").GetInt32(),
            ContextParallel: inp.GetProperty("contextParallel").GetInt32(),
            MoeActiveRatio: inp.GetProperty("moeActiveRatio").GetDouble(),
            MicroBatchCount: inp.GetProperty("microBatchCount").GetInt32(),
            SeqLength: inp.GetProperty("seqLength").GetInt32(),
            GlobalBatchTokensM: inp.GetProperty("globalBatchTokensM").GetDouble(),
            TargetTokensTrillions: inp.GetProperty("targetTokensTrillions").GetDouble(),
            GpuHourlyRateUsd: inp.GetProperty("gpuHourlyRateUsd").GetDouble(),
            PowerCostPerKwhUsd: inp.GetProperty("powerCostPerKwhUsd").GetDouble(),
            Pue: inp.GetProperty("pue").GetDouble(),
            Interconnect: inp.GetProperty("interconnect").GetString()!,
            NvlinkDomain: inp.GetProperty("nvlinkDomain").GetString()!,
            RailOptimized: inp.GetProperty("railOptimized").GetBoolean(),
            Fp8Enabled: inp.GetProperty("fp8Enabled").GetBoolean(),
            OverlapCommEnabled: inp.GetProperty("overlapCommEnabled").GetBoolean(),
            StragglerSeverityPct: inp.GetProperty("stragglerSeverityPct").GetDouble(),
            OpticalFlapRatePerHour: inp.GetProperty("opticalFlapRatePerHour").GetDouble(),
            MtbfHoursPerGpu: inp.GetProperty("mtbfHoursPerGpu").GetDouble(),
            CheckpointIntervalMin: inp.GetProperty("checkpointIntervalMin").GetDouble(),
            CheckpointMode: inp.GetProperty("checkpointMode").GetString()!,
            AutoFailoverEnabled: inp.GetProperty("autoFailoverEnabled").GetBoolean()));

        Assert.Equal(exp.GetProperty("totalGpus").GetInt32(), actual.TotalGpus);
        Assert.Equal(exp.GetProperty("clusterPowerKw").GetDouble(), actual.ClusterPowerKw, 2);
        Assert.Equal(exp.GetProperty("clusterHourlyTotalUsd").GetDouble(), actual.ClusterHourlyTotalUsd, 2);
        Assert.Equal(exp.GetProperty("costPerMillionTokensUsd").GetDouble(), actual.CostPerMillionTokensUsd, 3);
        Assert.Equal(exp.GetProperty("stragglerWasteUsdPerDay").GetDouble(), actual.StragglerWasteUsdPerDay, 1);
        Assert.Equal(exp.GetProperty("totalRunCostUsd").GetDouble(), actual.TotalRunCostUsd, 1);
        Assert.Equal(exp.GetProperty("frontierPoints").GetArrayLength(), actual.FrontierPoints.Count);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(1)]
    public void StepReplay72BladeGoldenVectorMatchesTypeScriptBitExact(int idx)
    {
        var item = GoldenDoc.RootElement.GetProperty("stepReplay")[idx];
        var inp = item.GetProperty("input");
        var exp = item.GetProperty("expected");

        var faults = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        foreach (var prop in inp.GetProperty("injectedFaults").EnumerateObject())
        {
            faults[prop.Name] = prop.Value.GetString()!;
        }

        var flaps = new Dictionary<string, bool>(StringComparer.OrdinalIgnoreCase);
        foreach (var prop in inp.GetProperty("injectedLinkFlaps").EnumerateObject())
        {
            flaps[prop.Name] = prop.Value.GetBoolean();
        }

        var actual = ClusterTopologyEngine.EvaluateStepReplay(new StepReplayRequest(
            Seed: inp.GetProperty("seed").GetInt32(),
            Step: inp.GetProperty("step").GetInt32(),
            BaseStepTimeMs: inp.GetProperty("baseStepTimeMs").GetDouble(),
            CheckpointIntervalSteps: inp.GetProperty("checkpointIntervalSteps").GetInt32(),
            AutoFailoverEnabled: inp.GetProperty("autoFailoverEnabled").GetBoolean(),
            CollectiveAlgo: inp.GetProperty("collectiveAlgo").GetString()!,
            Interconnect: inp.GetProperty("interconnect").GetString()!,
            NvlinkDomain: inp.GetProperty("nvlinkDomain").GetString()!,
            InjectedFaults: faults,
            InjectedLinkFlaps: flaps));

        Assert.Equal(72, actual.Blades.Count);
        Assert.Equal(4, actual.Racks.Count);
        Assert.Equal(4, actual.OpticLinks.Count);
        Assert.Equal(exp.GetProperty("effectiveStepTimeMs").GetDouble(), actual.EffectiveStepTimeMs, 2);
        Assert.Equal(exp.GetProperty("barrierStallMs").GetDouble(), actual.BarrierStallMs, 2);
        Assert.Equal(exp.GetProperty("activeFaultCount").GetInt32(), actual.ActiveFaultCount);
        Assert.Equal(exp.GetProperty("activeFlapLinkCount").GetInt32(), actual.ActiveFlapLinkCount);
        Assert.Equal(exp.GetProperty("lastCheckpointStep").GetInt32(), actual.LastCheckpointStep);
        Assert.Equal(exp.GetProperty("rollbackStepsLost").GetInt32(), actual.RollbackStepsLost);
        Assert.Equal(exp.GetProperty("maxJunctionTempC").GetDouble(), actual.MaxJunctionTempC, 1);
        Assert.Equal(exp.GetProperty("totalClusterPowerKw").GetDouble(), actual.TotalClusterPowerKw, 2);
        Assert.Equal(exp.GetProperty("blades")[47].GetProperty("junctionTempC").GetDouble(), actual.Blades[47].JunctionTempC, 1);
    }

    [Theory]
    [InlineData("THERMAL_THROTTLE_89C", false, 88.0)]
    [InlineData("OPTIC_LINK_FLAP", false, 70.0)]
    [InlineData("HBM_ECC_XID79", false, 90.0)]
    public void DirectBladeChaosFaultElevatesJunctionTempAndBarrierStall(string fault, bool failover, double minTemp)
    {
        var snap = ClusterTopologyEngine.EvaluateStepReplay(new StepReplayRequest(
            Seed: 42,
            Step: 40,
            BaseStepTimeMs: 850.0,
            CheckpointIntervalSteps: 100,
            AutoFailoverEnabled: failover,
            InjectedFaults: new Dictionary<string, string> { ["R1-B08"] = fault }));

        var blade = snap.Blades.Single(b => b.Id == "R1-B08");
        Assert.True(blade.JunctionTempC > minTemp);
        Assert.True(snap.BarrierStallMs > 100.0);
        Assert.Equal(1, snap.ActiveFaultCount);
    }

    [Fact]
    public void AutoFailoverDrainsFaultedBladeAndActivatesHotSpare()
    {
        var drained = ClusterTopologyEngine.EvaluateStepReplay(new StepReplayRequest(
            Seed: 42,
            Step: 40,
            BaseStepTimeMs: 850.0,
            CheckpointIntervalSteps: 100,
            AutoFailoverEnabled: true,
            InjectedFaults: new Dictionary<string, string> { ["R2-B11"] = "THERMAL_THROTTLE_89C" }));

        var blade = drained.Blades.Single(b => b.Id == "R2-B11");
        Assert.True(blade.IsDrained);
        Assert.True(blade.JunctionTempC < 60.0);
        Assert.True(drained.HotSpareActive);
    }

    [Theory]
    [InlineData(70, 4, 2, 16, 1, 1.0)]
    [InlineData(405, 8, 8, 8, 1, 1.0)]
    [InlineData(1000, 8, 8, 8, 2, 0.125)]
    public void FoundationModelPresetsFit192GbHbmOnNvl72WithFp8(
        double paramsB, int tp, int pp, int dp, int cp, double moeRatio)
    {
        var res = FabricSimEngine.SimulateParallelismMfu(new ParallelismMfuRequest(
            ModelParamsBillions: paramsB,
            TensorParallel: tp,
            PipelineParallel: pp,
            DataParallel: dp,
            MicroBatchCount: 64,
            SeqLength: 8192,
            GlobalBatchTokensM: 16.0,
            Interconnect: "IB_XDR_800",
            NvlinkDomain: "NVLINK5_NVL72",
            RailOptimized: true,
            Fp8Enabled: true,
            OverlapCommEnabled: true,
            ContextParallel: cp,
            MoeActiveRatio: moeRatio));

        Assert.True(res.VramFitsHbm);
        Assert.Equal(tp * pp * dp * cp, res.TotalGpus);
        Assert.True(res.MfuPct > 25.0);
    }
}
