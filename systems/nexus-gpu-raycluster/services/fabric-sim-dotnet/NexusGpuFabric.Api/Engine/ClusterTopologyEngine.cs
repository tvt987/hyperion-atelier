using System.Globalization;
using NexusGpuFabric.Api.Models;

namespace NexusGpuFabric.Api.Engine;

public static class ClusterTopologyEngine
{
    public const int RackCount = 4;
    public const int BladesPerRack = 18;
    public const int TotalBlades = RackCount * BladesPerRack;
    public const string HotSpareBladeId = "R3-B03";

    public static ValidationErrorResponse? ValidateStepReplay(StepReplayRequest req)
    {
        if (req.Step < 0 || req.Step > 1000)
        {
            return new("INVALID_STEP", "Step must be between 0 and 1000.", nameof(req.Step));
        }

        if (double.IsNaN(req.BaseStepTimeMs) || req.BaseStepTimeMs < 10.0 || req.BaseStepTimeMs > 60000.0)
        {
            return new("INVALID_STEP_TIME", "BaseStepTimeMs must be between 10 and 60000 ms.", nameof(req.BaseStepTimeMs));
        }

        if (req.CheckpointIntervalSteps < 10 || req.CheckpointIntervalSteps > 250)
        {
            return new("INVALID_CKPT_STEPS", "CheckpointIntervalSteps must be between 10 and 250.", nameof(req.CheckpointIntervalSteps));
        }

        if (!FabricSimEngine.InterconnectSpecs.ContainsKey(req.Interconnect))
        {
            return new("INVALID_INTERCONNECT", "Unsupported interconnect fabric.", nameof(req.Interconnect));
        }

        if (!FabricSimEngine.NvlinkDomainSpecs.ContainsKey(req.NvlinkDomain))
        {
            return new("INVALID_NVLINK_DOMAIN", "Unsupported NVLink domain profile.", nameof(req.NvlinkDomain));
        }

        return null;
    }

    public static double SeededUnitFloat(int seed, int index)
    {
        unchecked
        {
            uint s = (uint)(seed ^ unchecked((int)0x9e3779b9));
            uint state = s * 1664525u + (uint)(index + 1) * 1013904223u;
            state = state * 1664525u + 1013904223u;
            return (state >> 8) / 16777216.0;
        }
    }

    public static string FormatBladeId(int rackIndex, int bladeIndex) =>
        string.Create(CultureInfo.InvariantCulture, $"R{rackIndex}-B{bladeIndex:D2}");

    public static string FormatOpticLinkId(int index) =>
        string.Create(CultureInfo.InvariantCulture, $"OPTIC-0{index}");

    public static IReadOnlyList<ReplayEventMarker> BuildScheduledReplayEvents(int seed)
    {
        int s = Math.Abs(seed);
        if (s == 0)
        {
            s = 42;
        }

        int thermalStep = 140 + (int)Math.Floor(SeededUnitFloat(s, 1) * 90.0);
        int flapStep = 390 + (int)Math.Floor(SeededUnitFloat(s, 2) * 110.0);
        int xidStep = 660 + (int)Math.Floor(SeededUnitFloat(s, 3) * 130.0);
        int recoverStep = Math.Min(960, xidStep + 75);

        int thermalBlade = 9 + (int)Math.Floor(SeededUnitFloat(s, 4) * 5.0);
        int xidBlade = 4 + (int)Math.Floor(SeededUnitFloat(s, 5) * 6.0);
        int flapLinkIdx = (int)Math.Floor(SeededUnitFloat(s, 6) * 4.0) % 4;

        string thermalId = FormatBladeId(2, thermalBlade);
        string xidId = FormatBladeId(1, xidBlade);
        string flapId = FormatOpticLinkId(flapLinkIdx);

        return
        [
            new(0, "CLUSTER", "NONE", "INFO", FormattableString.Invariant($"Seed #{s} Training Run Initialized (72 NVL72 Trays Online)")),
            new(thermalStep, thermalId, "THERMAL_THROTTLE_89C", "WARN", FormattableString.Invariant($"{thermalId} Coolant Micro-Foul -> 89.4 C Thermal Throttle")),
            new(flapStep, flapId, "OPTIC_LINK_FLAP", "WARN", FormattableString.Invariant($"{flapId} InfiniBand XDR OSFP Transceiver Flap")),
            new(xidStep, xidId, "HBM_ECC_XID79", "CRITICAL", FormattableString.Invariant($"{xidId} Uncorrectable HBM3e ECC XID-79 Fault")),
            new(recoverStep, HotSpareBladeId, "NONE", "RECOVERY", FormattableString.Invariant($"Checkpoint Restored & Hot-Spare {HotSpareBladeId} Re-Joined Mesh"))
        ];
    }

    public static StepReplaySnapshot EvaluateStepReplay(StepReplayRequest req)
    {
        int safeStep = Math.Clamp(req.Step, 0, 1000);
        int safeCkptInterval = Math.Clamp(req.CheckpointIntervalSteps, 10, 250);
        double safeBaseMs = Math.Max(10.0, req.BaseStepTimeMs);
        var events = BuildScheduledReplayEvents(req.Seed);

        var effectiveBladeFaults = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        var effectiveLinkFlaps = new Dictionary<string, bool>(StringComparer.OrdinalIgnoreCase);

        if (req.InjectedFaults is not null)
        {
            foreach (var kv in req.InjectedFaults)
            {
                if (!string.Equals(kv.Value, "NONE", StringComparison.OrdinalIgnoreCase))
                {
                    effectiveBladeFaults[kv.Key] = kv.Value;
                }
            }
        }

        if (req.InjectedLinkFlaps is not null)
        {
            foreach (var kv in req.InjectedLinkFlaps)
            {
                if (kv.Value)
                {
                    effectiveLinkFlaps[kv.Key] = true;
                }
            }
        }

        var thermalEvt = events[1];
        var flapEvt = events[2];
        var xidEvt = events[3];
        var recoverEvt = events[4];

        if (safeStep >= thermalEvt.Step && safeStep < recoverEvt.Step && !effectiveBladeFaults.ContainsKey(thermalEvt.TargetId))
        {
            effectiveBladeFaults[thermalEvt.TargetId] = "THERMAL_THROTTLE_89C";
        }
        if (safeStep >= flapEvt.Step && safeStep < recoverEvt.Step)
        {
            effectiveLinkFlaps[flapEvt.TargetId] = true;
        }
        if (safeStep >= xidEvt.Step && safeStep < recoverEvt.Step && !effectiveBladeFaults.ContainsKey(xidEvt.TargetId))
        {
            effectiveBladeFaults[xidEvt.TargetId] = "HBM_ECC_XID79";
        }

        bool isNvl72 = string.Equals(req.NvlinkDomain, "NVLINK5_NVL72", StringComparison.OrdinalIgnoreCase);
        double hbmCap = isNvl72 ? 192.0 : 80.0;
        double maxNvlinkBw = isNvl72 ? 1800.0 : 900.0;
        var blades = new List<GpuBladeTelemetry>(TotalBlades);

        int activeFaultCount = 0;
        double maxSlowdownPct = 0.0;
        bool hasXidFault = false;
        bool anyDrained = false;
        double sumTemp = 0.0;
        double maxTemp = 0.0;
        double totalPowerW = 0.0;

        for (int r = 0; r < RackCount; r++)
        {
            for (int b = 0; b < BladesPerRack; b++)
            {
                int globalIndex = r * BladesPerRack + b;
                string id = FormatBladeId(r, b);
                bool isHotSpare = string.Equals(id, HotSpareBladeId, StringComparison.Ordinal);
                string fault = isHotSpare ? "NONE" : (effectiveBladeFaults.TryGetValue(id, out var f) ? f : "NONE");
                bool isDrained = !string.Equals(fault, "NONE", StringComparison.Ordinal) && req.AutoFailoverEnabled;

                double jitter = SeededUnitFloat(req.Seed, globalIndex + 100);
                double stepWave = Math.Sin(safeStep * 0.09 + globalIndex * 0.45) * 1.4;
                double rackThermalGradient = b * 0.48 + r * 0.85;
                double coolantInletC = FabricSimEngine.Round(24.5 + r * 0.4, 1);

                double junctionTempC = 43.2 + rackThermalGradient + jitter * 5.2 + stepWave;
                double coolantDeltaTC = 8.4 + jitter * 2.1 + b * 0.14;
                double hbmUsedGb = hbmCap * (0.68 + jitter * 0.16);
                int nvlinkLanesActive = 18;
                double powerWatts = 1480.0 + jitter * 190.0;
                double slowdownPct = 0.0;

                if (string.Equals(fault, "THERMAL_THROTTLE_89C", StringComparison.OrdinalIgnoreCase))
                {
                    activeFaultCount++;
                    if (isDrained)
                    {
                        anyDrained = true;
                        junctionTempC = 51.8 + jitter * 2.2;
                        coolantDeltaTC = 6.2;
                        hbmUsedGb = 8.0;
                        nvlinkLanesActive = 0;
                        powerWatts = 240.0;
                        slowdownPct = 3.5;
                    }
                    else
                    {
                        junctionTempC = 89.2 + jitter * 3.4;
                        coolantDeltaTC = 18.6 + jitter * 2.4;
                        powerWatts = 1120.0;
                        slowdownPct = 46.0 + jitter * 14.0;
                    }
                }
                else if (string.Equals(fault, "OPTIC_LINK_FLAP", StringComparison.OrdinalIgnoreCase))
                {
                    activeFaultCount++;
                    if (isDrained)
                    {
                        anyDrained = true;
                        junctionTempC = 47.4 + jitter * 1.8;
                        hbmUsedGb = 12.0;
                        nvlinkLanesActive = 12;
                        powerWatts = 310.0;
                        slowdownPct = 4.0;
                    }
                    else
                    {
                        junctionTempC = 72.5 + jitter * 4.5;
                        coolantDeltaTC = 13.4 + jitter * 1.5;
                        nvlinkLanesActive = 11;
                        slowdownPct = 34.0 + jitter * 10.0;
                    }
                }
                else if (string.Equals(fault, "HBM_ECC_XID79", StringComparison.OrdinalIgnoreCase))
                {
                    activeFaultCount++;
                    hasXidFault = true;
                    if (isDrained)
                    {
                        anyDrained = true;
                        junctionTempC = 41.0 + jitter * 1.5;
                        coolantDeltaTC = 3.4;
                        hbmUsedGb = 0.0;
                        nvlinkLanesActive = 0;
                        powerWatts = 145.0;
                        slowdownPct = 6.0;
                    }
                    else
                    {
                        junctionTempC = 91.6 + jitter * 1.8;
                        coolantDeltaTC = 19.8;
                        hbmUsedGb = hbmCap * 0.98;
                        nvlinkLanesActive = 6;
                        powerWatts = 1790.0;
                        slowdownPct = 92.0;
                    }
                }
                else if (isHotSpare)
                {
                    bool activeLoad = anyDrained || (req.AutoFailoverEnabled && activeFaultCount > 0);
                    junctionTempC = activeLoad ? 54.5 + jitter * 3.0 : 34.8 + jitter * 1.6;
                    coolantDeltaTC = activeLoad ? 9.6 : 3.2;
                    hbmUsedGb = activeLoad ? hbmCap * 0.74 : 6.4;
                    powerWatts = activeLoad ? 1560.0 : 210.0;
                }

                if (slowdownPct > maxSlowdownPct)
                {
                    maxSlowdownPct = slowdownPct;
                }

                double nvlinkBw = FabricSimEngine.Round((nvlinkLanesActive / 18.0) * maxNvlinkBw, 1);
                double roundedTemp = FabricSimEngine.Round(junctionTempC, 1);
                sumTemp += roundedTemp;
                if (roundedTemp > maxTemp)
                {
                    maxTemp = roundedTemp;
                }
                totalPowerW += powerWatts;

                blades.Add(new GpuBladeTelemetry(
                    id,
                    r,
                    b,
                    globalIndex,
                    string.Create(CultureInfo.InvariantCulture, $"RACK-0{r}"),
                    string.Create(CultureInfo.InvariantCulture, $"BLADE-{b:D2}"),
                    roundedTemp,
                    coolantInletC,
                    FabricSimEngine.Round(coolantDeltaTC, 1),
                    FabricSimEngine.Round(hbmUsedGb, 1),
                    hbmCap,
                    nvlinkLanesActive,
                    nvlinkBw,
                    (int)Math.Round(powerWatts, MidpointRounding.AwayFromZero),
                    fault,
                    isHotSpare,
                    isDrained,
                    FabricSimEngine.Round(slowdownPct, 1)));
            }
        }

        double lineRateGbs =
            string.Equals(req.Interconnect, "IB_XDR_800", StringComparison.OrdinalIgnoreCase) ||
            string.Equals(req.Interconnect, "ROCEV2_800", StringComparison.OrdinalIgnoreCase)
                ? 100.0
                : 50.0;

        (int From, int To, int Spine)[] linkTopology =
        [
            (0, 1, 0),
            (1, 2, 0),
            (2, 3, 1),
            (3, 0, 1)
        ];

        int activeFlapLinkCount = 0;
        var opticLinks = new List<OpticLinkTelemetry>(4);
        for (int idx = 0; idx < linkTopology.Length; idx++)
        {
            var lt = linkTopology[idx];
            string id = FormatOpticLinkId(idx);
            bool isFlapping = effectiveLinkFlaps.TryGetValue(id, out bool active) && active;
            if (isFlapping)
            {
                activeFlapLinkCount++;
            }

            string status = !isFlapping ? "NOMINAL" : req.AutoFailoverEnabled ? "DRAINED_BYPASS" : "FLAPPING";
            double effGbs = status == "NOMINAL" ? lineRateGbs * 0.98 : status == "DRAINED_BYPASS" ? lineRateGbs * 0.88 : lineRateGbs * 0.32;
            opticLinks.Add(new OpticLinkTelemetry(
                id,
                string.Create(CultureInfo.InvariantCulture, $"IB-XDR Spine-{lt.Spine} (R{lt.From} <-> R{lt.To})"),
                lt.From,
                lt.To,
                lt.Spine,
                lineRateGbs,
                FabricSimEngine.Round(effGbs, 1),
                status == "FLAPPING" ? -7 : -15,
                status,
                isFlapping ? 3 + (idx % 3) : 0));
        }

        var racks = new List<RackSummaryTelemetry>(RackCount);
        for (int r = 0; r < RackCount; r++)
        {
            var rackBlades = blades.GetRange(r * BladesPerRack, BladesPerRack);
            double rMaxTemp = rackBlades.Max(x => x.JunctionTempC);
            double rAvgTemp = rackBlades.Average(x => x.JunctionTempC);
            double rPowerKw = rackBlades.Sum(x => x.PowerWatts) / 1000.0;
            int rFaults = rackBlades.Count(x => !string.Equals(x.Fault, "NONE", StringComparison.Ordinal));
            int rDrained = rackBlades.Count(x => x.IsDrained);

            string rStatus = "OPTIMAL";
            if (rFaults > 0 && rDrained == rFaults)
            {
                rStatus = "DRAINED";
            }
            else if (rMaxTemp >= 85.0 || rFaults > 0)
            {
                rStatus = "CRITICAL";
            }
            else if (rMaxTemp >= 70.0)
            {
                rStatus = "WARNING";
            }

            racks.Add(new RackSummaryTelemetry(
                r,
                string.Create(CultureInfo.InvariantCulture, $"RACK-0{r}"),
                FabricSimEngine.Round(rMaxTemp, 1),
                FabricSimEngine.Round(rAvgTemp, 1),
                FabricSimEngine.Round(rPowerKw, 2),
                FabricSimEngine.Round(88.0 + rPowerKw * 1.45, 1),
                rFaults,
                rDrained,
                rStatus));
        }

        double flapDragPct = activeFlapLinkCount > 0
            ? (req.AutoFailoverEnabled ? activeFlapLinkCount * 2.5 : activeFlapLinkCount * 18.0)
            : 0.0;
        double effectiveStragglerSeverity = FabricSimEngine.Round(maxSlowdownPct, 1);
        double barrierStallMs = FabricSimEngine.Round(safeBaseMs * ((maxSlowdownPct + flapDragPct) / 100.0), 2);
        double effectiveStepTimeMs = FabricSimEngine.Round(safeBaseMs + barrierStallMs, 2);

        int lastCheckpointStep = (safeStep / safeCkptInterval) * safeCkptInterval;
        int stepsSinceCkpt = safeStep - lastCheckpointStep;
        int rollbackStepsLost = hasXidFault
            ? (req.AutoFailoverEnabled ? Math.Min(2, stepsSinceCkpt) : stepsSinceCkpt)
            : 0;

        return new StepReplaySnapshot(
            req.Seed,
            safeStep,
            effectiveStepTimeMs,
            barrierStallMs,
            activeFaultCount,
            activeFlapLinkCount,
            effectiveStragglerSeverity,
            FabricSimEngine.Round(0.2 + activeFlapLinkCount * 1.4, 2),
            lastCheckpointStep,
            rollbackStepsLost,
            req.AutoFailoverEnabled && (activeFaultCount > 0 || activeFlapLinkCount > 0),
            FabricSimEngine.Round(maxTemp, 1),
            FabricSimEngine.Round(sumTemp / TotalBlades, 1),
            FabricSimEngine.Round(totalPowerW / 1000.0, 2),
            blades,
            racks,
            opticLinks,
            events);
    }
}
