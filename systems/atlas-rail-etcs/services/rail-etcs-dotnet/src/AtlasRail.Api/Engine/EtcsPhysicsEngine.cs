using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using AtlasRail.Api.Models;

namespace AtlasRail.Api.Engine;

public static class EtcsPhysicsEngine
{
    public const double Gravity = 9.80665;
    public const double TEbBuildUpSec = 2.0;
    public const double TSbiMarginSec = 2.5;
    public const double TWarningSec = 2.0;
    public const double TPermittedSec = 4.0;
    public const double OverlapSvlM = 150.0;
    public const double MovingBlockSafetyMarginM = 200.0;
    public const double SwissPunctualitySlaMin = 3.0;
    public const double Co2KgPerMwh = 285.0;

    private static readonly IReadOnlyList<RollingStockProfile> FleetCatalog =
    [
        new RollingStockProfile(
            Id: "FRECCIAROSSA-1000",
            Name: "Frecciarossa ETR 1000",
            Operator: "Trenitalia / Euro-HSR",
            MassTonnes: 454.0,
            LengthM: 202.0,
            MaxSpeedKmh: 360.0,
            DavisAKn: 4.5,
            DavisBKnPerMs: 0.062,
            DavisCKnPerMs2: 0.0072,
            MaxPowerMw: 9.8,
            RegenEfficiency: 0.81,
            RotatingMassFactor: 1.06),
        new RollingStockProfile(
            Id: "SBB-GIRUNO-EC250",
            Name: "SBB RABe 501 Giruno",
            Operator: "SBB CFF FFS",
            MassTonnes: 380.0,
            LengthM: 202.0,
            MaxSpeedKmh: 250.0,
            DavisAKn: 3.9,
            DavisBKnPerMs: 0.055,
            DavisCKnPerMs2: 0.0064,
            MaxPowerMw: 6.0,
            RegenEfficiency: 0.84,
            RotatingMassFactor: 1.05),
        new RollingStockProfile(
            Id: "TGV-M-AVELIA",
            Name: "Alstom Avelia Horizon TGV-M",
            Operator: "SNCF Voyageurs",
            MassTonnes: 385.0,
            LengthM: 202.0,
            MaxSpeedKmh: 320.0,
            DavisAKn: 4.1,
            DavisBKnPerMs: 0.058,
            DavisCKnPerMs2: 0.0068,
            MaxPowerMw: 8.0,
            RegenEfficiency: 0.82,
            RotatingMassFactor: 1.05),
        new RollingStockProfile(
            Id: "ICE4-BR412",
            Name: "Siemens ICE 4 BR 412 (12-Car)",
            Operator: "DB Fernverkehr",
            MassTonnes: 670.0,
            LengthM: 346.0,
            MaxSpeedKmh: 265.0,
            DavisAKn: 5.8,
            DavisBKnPerMs: 0.082,
            DavisCKnPerMs2: 0.0086,
            MaxPowerMw: 9.9,
            RegenEfficiency: 0.78,
            RotatingMassFactor: 1.06),
    ];

    private static readonly IReadOnlyList<StationNode> GotthardCorridorStations =
    [
        new StationNode("ZUE", "Zurich HB", 0.0, 408.0, 0.0),
        new StationNode("ZUG", "Arth-Goldau", 42.0, 510.0, 1.5),
        new StationNode("GOT", "Erstfeld North Portal", 78.0, 472.0, 1.5),
        new StationNode("BEL", "Bellinzona", 144.0, 241.0, 1.5),
        new StationNode("LUG", "Lugano Centrale", 180.0, 335.0, 0.0),
    ];

    public static IReadOnlyList<RollingStockProfile> GetFleet() => FleetCatalog;

    public static IReadOnlyList<StationNode> GetCorridorStations() => GotthardCorridorStations;

    public static RollingStockProfile ResolveTrain(string? trainId)
    {
        if (string.IsNullOrWhiteSpace(trainId))
        {
            return FleetCatalog[0];
        }

        foreach (var profile in FleetCatalog)
        {
            if (string.Equals(profile.Id, trainId.Trim(), StringComparison.OrdinalIgnoreCase))
            {
                return profile;
            }
        }

        throw new ArgumentException($"Unknown rolling stock profile '{trainId}'.", nameof(trainId));
    }

    public static double ResolveAdhesionFactor(string? mode)
    {
        var normalized = (mode ?? "dry").Trim().ToLowerInvariant();
        return normalized switch
        {
            "dry" => 1.00,
            "wet" => 0.88,
            "frost" => 0.78,
            _ => throw new ArgumentException($"Unsupported adhesion mode '{mode}'. Use 'dry', 'wet', or 'frost'.", nameof(mode)),
        };
    }

    public static string NormalizeEtcsLevel(string? level)
    {
        var normalized = (level ?? "L3").Trim().ToUpperInvariant();
        return normalized switch
        {
            "L2" => "L2",
            "L3" => "L3",
            _ => throw new ArgumentException($"Unsupported ETCS level '{level}'. Use 'L2' or 'L3'.", nameof(level)),
        };
    }

    public static double ComputeSinTheta(double gradePermille)
    {
        var clamped = Math.Clamp(gradePermille, -40.0, 40.0);
        return clamped / Math.Sqrt(1_000_000.0 + clamped * clamped);
    }

    public static DavisResistanceBreakdown ComputeDavisResistance(
        RollingStockProfile train,
        double speedKmh,
        double gradePermille)
    {
        var speed = Math.Clamp(speedKmh, 0.0, 400.0);
        var v = speed / 3.6;
        var sinTheta = ComputeSinTheta(gradePermille);

        var rollingKn = train.DavisAKn;
        var mechanicalKn = train.DavisBKnPerMs * v;
        var aerodynamicKn = train.DavisCKnPerMs2 * v * v;
        var gradientKn = train.MassTonnes * Gravity * sinTheta;
        var totalKn = rollingKn + mechanicalKn + aerodynamicKn + gradientKn;
        var tractionMw = Math.Max(0.0, (totalKn * v) / 1000.0);
        var utilPct = train.MaxPowerMw > 0.0 ? (tractionMw / train.MaxPowerMw) * 100.0 : 0.0;
        var gradDecel = Gravity * sinTheta;

        return new DavisResistanceBreakdown(
            RollingKn: RoundN(rollingKn, 3),
            MechanicalKn: RoundN(mechanicalKn, 3),
            AerodynamicKn: RoundN(aerodynamicKn, 3),
            GradientKn: RoundN(gradientKn, 3),
            TotalResistanceKn: RoundN(totalKn, 3),
            TractionPowerMw: RoundN(tractionMw, 3),
            PowerUtilizationPercent: RoundN(utilPct, 2),
            GradientDecelAdjustMs2: RoundN(gradDecel, 4));
    }

    public static BrakingCurveResponse ComputeBrakingCurve(BrakingCurveRequest request)
    {
        var train = ResolveTrain(request.TrainId);
        var etcsLevel = NormalizeEtcsLevel(request.EtcsLevel);
        var adhesionMode = (request.AdhesionMode ?? "dry").Trim().ToLowerInvariant();
        var adhesionFactor = ResolveAdhesionFactor(adhesionMode);

        ValidateSpeedAndDecel(request.CruiseSpeedKmh, request.TargetSpeedKmh, request.ServiceDecelMs2, request.EmergencyDecelMs2, request.BlockLengthM);

        var cruiseKmh = request.CruiseSpeedKmh;
        var targetKmh = Math.Min(request.TargetSpeedKmh, cruiseKmh);
        var grade = Math.Clamp(request.GradePermille, -40.0, 40.0);
        var blockLengthM = request.BlockLengthM;

        var davis = ComputeDavisResistance(train, cruiseKmh, grade);
        var sinTheta = ComputeSinTheta(grade);
        var aGrad = Gravity * sinTheta;

        var aSbEff = Math.Clamp(request.ServiceDecelMs2 * adhesionFactor + aGrad, 0.35, 1.80);
        var aEbEff = Math.Max(aSbEff + 0.15, Math.Clamp(request.EmergencyDecelMs2 * adhesionFactor + aGrad, 0.50, 2.20));

        var v0 = cruiseKmh / 3.6;
        var vt = targetKmh / 3.6;
        var tPermTotal = TSbiMarginSec + TWarningSec + TPermittedSec;
        var tWarnTotal = TSbiMarginSec + TWarningSec;

        var deltaV2 = Math.Max(0.0, v0 * v0 - vt * vt);
        var serviceDistM = v0 * tPermTotal + deltaV2 / (2.0 * aSbEff);
        var emergencyDistM = Math.Max(0.0, v0 * TEbBuildUpSec + deltaV2 / (2.0 * aEbEff) - OverlapSvlM);

        var l2SpacingM = Math.Ceiling(serviceDistM / blockLengthM) * blockLengthM + blockLengthM + train.LengthM;
        var l3SpacingM = serviceDistM + train.LengthM + MovingBlockSafetyMarginM;
        var spacingSavingsPct = l2SpacingM > 0.0 ? ((l2SpacingM - l3SpacingM) / l2SpacingM) * 100.0 : 0.0;

        var maxPlotDistM = Math.Max(6000.0, Math.Ceiling((serviceDistM * 1.25) / 500.0) * 500.0);
        const int sampleCount = 40;
        var stepM = maxPlotDistM / sampleCount;

        var vCeilPerm = cruiseKmh / 3.6;
        var vCeilWarn = (cruiseKmh + 5.0) / 3.6;
        var vCeilSbi = (cruiseKmh + 10.0) / 3.6;
        var vCeilEbi = (cruiseKmh + 15.0) / 3.6;

        var points = new List<BrakingCurvePoint>(sampleCount + 1);
        for (var i = 0; i <= sampleCount; i++)
        {
            var d = i * stepM;
            var vEbi = Math.Min(vCeilEbi, SolveCurveSpeedMs(aEbEff, TEbBuildUpSec, vt, d + OverlapSvlM));
            var vSbi = Math.Min(vCeilSbi, Math.Min(vEbi, SolveCurveSpeedMs(aSbEff, TSbiMarginSec, vt, d)));
            var vWarn = Math.Min(vCeilWarn, Math.Min(vSbi, SolveCurveSpeedMs(aSbEff, tWarnTotal, vt, d)));
            var vPerm = Math.Min(vCeilPerm, Math.Min(vWarn, SolveCurveSpeedMs(aSbEff, tPermTotal, vt, d)));

            // ETCS L2 fixed-block stepped speed ceiling quantized to blockLengthM
            var quantizedDist = Math.Floor(d / blockLengthM) * blockLengthM;
            var vFixedBlock = Math.Min(vCeilPerm, SolveCurveSpeedMs(aSbEff, tPermTotal, vt, quantizedDist));

            points.Add(new BrakingCurvePoint(
                DistanceToEoaM: RoundN(d, 1),
                PermittedKmh: RoundN(vPerm * 3.6, 2),
                WarningKmh: RoundN(vWarn * 3.6, 2),
                SbiKmh: RoundN(vSbi * 3.6, 2),
                EbiKmh: RoundN(vEbi * 3.6, 2),
                FixedBlockTargetKmh: RoundN(vFixedBlock * 3.6, 2)));
        }

        return new BrakingCurveResponse(
            TrainId: train.Id,
            TrainName: train.Name,
            EtcsLevel: etcsLevel,
            AdhesionMode: adhesionMode,
            AdhesionFactor: RoundN(adhesionFactor, 2),
            CruiseSpeedKmh: RoundN(cruiseKmh, 1),
            TargetSpeedKmh: RoundN(targetKmh, 1),
            GradePermille: RoundN(grade, 2),
            EffectiveServiceDecelMs2: RoundN(aSbEff, 4),
            EffectiveEmergencyDecelMs2: RoundN(aEbEff, 4),
            ServiceBrakingDistanceM: RoundN(serviceDistM, 1),
            EmergencyBrakingDistanceM: RoundN(emergencyDistM, 1),
            L2FixedBlockSpacingM: RoundN(l2SpacingM, 1),
            L3MovingBlockSpacingM: RoundN(l3SpacingM, 1),
            SpacingSavingsPercent: RoundN(spacingSavingsPct, 2),
            DavisResistance: davis,
            CurvePoints: points);
    }

    public static CorridorCapacityResponse ComputeCorridorCapacity(CorridorCapacityRequest request)
    {
        var train = ResolveTrain(request.TrainId);
        var adhesionFactor = ResolveAdhesionFactor(request.AdhesionMode);

        if (request.CruiseSpeedKmh < 80.0 || request.CruiseSpeedKmh > 380.0)
        {
            throw new ArgumentOutOfRangeException(nameof(request.CruiseSpeedKmh), "CruiseSpeedKmh must be between 80 and 380 km/h.");
        }

        if (request.ServiceDecelMs2 < 0.45 || request.ServiceDecelMs2 > 1.40)
        {
            throw new ArgumentOutOfRangeException(nameof(request.ServiceDecelMs2), "ServiceDecelMs2 must be between 0.45 and 1.40 m/s^2.");
        }

        if (request.BlockLengthM < 500.0 || request.BlockLengthM > 6000.0)
        {
            throw new ArgumentOutOfRangeException(nameof(request.BlockLengthM), "BlockLengthM must be between 500 and 6000 m.");
        }

        if (request.DailyTrains < 10 || request.DailyTrains > 600)
        {
            throw new ArgumentOutOfRangeException(nameof(request.DailyTrains), "DailyTrains must be between 10 and 600.");
        }

        if (request.StopsPerTrip < 1 || request.StopsPerTrip > 20)
        {
            throw new ArgumentOutOfRangeException(nameof(request.StopsPerTrip), "StopsPerTrip must be between 1 and 20.");
        }

        if (request.GridReceptivity < 0.25 || request.GridReceptivity > 1.0)
        {
            throw new ArgumentOutOfRangeException(nameof(request.GridReceptivity), "GridReceptivity must be between 0.25 and 1.0.");
        }

        var grade = Math.Clamp(request.GradePermille, -40.0, 40.0);
        var sinTheta = ComputeSinTheta(grade);
        var aGrad = Gravity * sinTheta;
        var aSbEff = Math.Clamp(request.ServiceDecelMs2 * adhesionFactor + aGrad, 0.35, 1.80);

        var (l2HeadwaySec, l3HeadwaySec, l2Tph, l3Tph, boostPct) = ComputeHeadwayMetrics(
            train,
            request.CruiseSpeedKmh,
            aSbEff,
            request.BlockLengthM);

        var regen = ComputeRegenerativeEnergy(
            train,
            request.CruiseSpeedKmh,
            grade,
            aSbEff,
            request.DailyTrains,
            request.StopsPerTrip,
            request.CorridorLengthKm,
            request.GridReceptivity);

        var sweepSpeeds = new[] { 120.0, 160.0, 200.0, 240.0, 280.0, 300.0, 320.0, 350.0 };
        var sweep = new List<SpeedHeadwayPoint>(sweepSpeeds.Length);
        foreach (var sp in sweepSpeeds)
        {
            var m = ComputeHeadwayMetrics(train, sp, aSbEff, request.BlockLengthM);
            sweep.Add(new SpeedHeadwayPoint(
                SpeedKmh: sp,
                L2HeadwaySec: RoundN(m.L2HeadwaySec, 2),
                L3HeadwaySec: RoundN(m.L3HeadwaySec, 2),
                L2TrainsPerHour: RoundN(m.L2Tph, 2),
                L3TrainsPerHour: RoundN(m.L3Tph, 2),
                BoostPercent: RoundN(m.BoostPct, 2)));
        }

        return new CorridorCapacityResponse(
            TrainId: train.Id,
            TrainName: train.Name,
            CruiseSpeedKmh: RoundN(request.CruiseSpeedKmh, 1),
            BlockLengthM: RoundN(request.BlockLengthM, 1),
            L2HeadwaySec: RoundN(l2HeadwaySec, 2),
            L3HeadwaySec: RoundN(l3HeadwaySec, 2),
            L2TrainsPerHour: RoundN(l2Tph, 2),
            L3TrainsPerHour: RoundN(l3Tph, 2),
            ThroughputBoostPercent: RoundN(boostPct, 2),
            ExtraTrainsPerHour: RoundN(l3Tph - l2Tph, 2),
            RegenerativeBraking: regen,
            SpeedSweep: sweep);
    }

    public static TimetableRecoveryResponse ComputeTimetableRecovery(TimetableRecoveryRequest request)
    {
        var train = ResolveTrain(request.TrainId);
        if (request.CruiseSpeedKmh < 120.0 || request.CruiseSpeedKmh > 380.0)
        {
            throw new ArgumentOutOfRangeException(nameof(request.CruiseSpeedKmh), "CruiseSpeedKmh must be between 120 and 380 km/h.");
        }

        if (request.ScheduledHeadwayMin < 2.0 || request.ScheduledHeadwayMin > 20.0)
        {
            throw new ArgumentOutOfRangeException(nameof(request.ScheduledHeadwayMin), "ScheduledHeadwayMin must be between 2 and 20 minutes.");
        }

        if (request.PrimaryDelayMin < 0.0 || request.PrimaryDelayMin > 30.0)
        {
            throw new ArgumentOutOfRangeException(nameof(request.PrimaryDelayMin), "PrimaryDelayMin must be between 0 and 30 minutes.");
        }

        const int trainCount = 8;
        var disruptedTrainIdx = Math.Clamp(request.DisruptedTrainIndex, 0, trainCount - 1);
        var disruptionStationIdx = Math.Clamp(request.DisruptionStationIndex, 0, GotthardCorridorStations.Count - 2);

        var grade = Math.Clamp(request.GradePermille, -40.0, 40.0);
        var aSbEff = Math.Clamp(request.ServiceDecelMs2 + Gravity * ComputeSinTheta(grade), 0.35, 1.80);
        var headway = ComputeHeadwayMetrics(train, request.CruiseSpeedKmh, aSbEff, request.BlockLengthM);

        // Minimum safe inter-train separation on corridor (minutes)
        var minHeadwayL2Min = headway.L2HeadwaySec / 60.0;
        var minHeadwayL3Min = headway.L3HeadwaySec / 60.0;

        // Commercial speed with timetable recovery allowance (88% of cruise speed)
        var commercialSpeedKmh = request.CruiseSpeedKmh * 0.88;
        const double baseStartMin = 480.0; // 08:00:00

        var stationCount = GotthardCorridorStations.Count;
        var scheduledMatrix = new double[trainCount, stationCount];
        var l2Matrix = new double[trainCount, stationCount];
        var l3Matrix = new double[trainCount, stationCount];

        // Segment nominal travel times (minutes)
        var segNominalMin = new double[stationCount];
        segNominalMin[0] = 0.0;
        for (var s = 1; s < stationCount; s++)
        {
            var distKm = GotthardCorridorStations[s].Kilometer - GotthardCorridorStations[s - 1].Kilometer;
            segNominalMin[s] = (distKm / commercialSpeedKmh) * 60.0 + GotthardCorridorStations[s - 1].DwellMinutes;
        }

        // Compute scheduled matrix
        for (var t = 0; t < trainCount; t++)
        {
            var dep = baseStartMin + t * request.ScheduledHeadwayMin;
            scheduledMatrix[t, 0] = dep;
            for (var s = 1; s < stationCount; s++)
            {
                scheduledMatrix[t, s] = scheduledMatrix[t, s - 1] + segNominalMin[s];
            }
        }

        // Recovery margin per segment: L3 Moving-Block dynamic green-wave achieves higher catch-up
        // because there are no restrictive yellow-aspect block speed drops.
        var l2CatchupFraction = 0.075; // 7.5% of segment time recoverable under fixed-block
        var l3CatchupFraction = 0.145; // 14.5% of segment time recoverable under L3 + speed reserve
        var l2AspectPenaltyMin = 0.75; // Fixed-block approach-yellow braking penalty on conflict

        for (var t = 0; t < trainCount; t++)
        {
            for (var s = 0; s < stationCount; s++)
            {
                var sched = scheduledMatrix[t, s];
                double tL2;
                double tL3;

                if (s == 0)
                {
                    tL2 = sched;
                    tL3 = sched;
                }
                else
                {
                    var prevDelayL2 = Math.Max(0.0, l2Matrix[t, s - 1] - scheduledMatrix[t, s - 1]);
                    var prevDelayL3 = Math.Max(0.0, l3Matrix[t, s - 1] - scheduledMatrix[t, s - 1]);

                    var segRecoverL2 = segNominalMin[s] * l2CatchupFraction;
                    var segRecoverL3 = segNominalMin[s] * l3CatchupFraction;

                    tL2 = scheduledMatrix[t, s] + Math.Max(0.0, prevDelayL2 - segRecoverL2);
                    tL3 = scheduledMatrix[t, s] + Math.Max(0.0, prevDelayL3 - segRecoverL3);
                }

                // Inject primary disruption
                if (t == disruptedTrainIdx && s == disruptionStationIdx)
                {
                    tL2 += request.PrimaryDelayMin;
                    tL3 += request.PrimaryDelayMin;
                }

                // Enforce headway against preceding train (t - 1)
                if (t > 0)
                {
                    var minAllowedL2 = l2Matrix[t - 1, s] + minHeadwayL2Min;
                    if (tL2 < minAllowedL2)
                    {
                        tL2 = minAllowedL2 + l2AspectPenaltyMin;
                    }

                    var minAllowedL3 = l3Matrix[t - 1, s] + minHeadwayL3Min;
                    if (tL3 < minAllowedL3)
                    {
                        tL3 = minAllowedL3;
                    }
                }

                // Monotonic guarantee along corridor
                if (s > 0)
                {
                    var minRunL2 = segNominalMin[s] * (1.0 - l2CatchupFraction);
                    var minRunL3 = segNominalMin[s] * (1.0 - l3CatchupFraction);
                    tL2 = Math.Max(tL2, l2Matrix[t, s - 1] + minRunL2);
                    tL3 = Math.Max(tL3, l3Matrix[t, s - 1] + minRunL3);
                }

                l2Matrix[t, s] = tL2;
                l3Matrix[t, s] = tL3;
            }
        }

        var trajectories = new List<TrainTimetableTrajectory>(trainCount);
        var totalKnockOnL2 = 0.0;
        var totalKnockOnL3 = 0.0;
        var onTimeL2Count = 0;
        var onTimeL3Count = 0;
        var recoveryStationCode = GotthardCorridorStations[^1].Code;

        for (var t = 0; t < trainCount; t++)
        {
            var trainNo = $"IC-{501 + t}";
            var passes = new List<StationPassTiming>(stationCount);
            for (var s = 0; s < stationCount; s++)
            {
                var dL2 = Math.Max(0.0, l2Matrix[t, s] - scheduledMatrix[t, s]);
                var dL3 = Math.Max(0.0, l3Matrix[t, s] - scheduledMatrix[t, s]);

                if (t == disruptedTrainIdx && s > disruptionStationIdx && dL3 <= SwissPunctualitySlaMin && recoveryStationCode == GotthardCorridorStations[^1].Code)
                {
                    recoveryStationCode = GotthardCorridorStations[s].Code;
                }

                passes.Add(new StationPassTiming(
                    StationCode: GotthardCorridorStations[s].Code,
                    StationName: GotthardCorridorStations[s].Name,
                    Kilometer: GotthardCorridorStations[s].Kilometer,
                    ScheduledMin: RoundN(scheduledMatrix[t, s], 2),
                    Level2Min: RoundN(l2Matrix[t, s], 2),
                    Level3Min: RoundN(l3Matrix[t, s], 2),
                    DelayL2Min: RoundN(dL2, 2),
                    DelayL3Min: RoundN(dL3, 2)));
            }

            var finalL2 = passes[^1].DelayL2Min;
            var finalL3 = passes[^1].DelayL3Min;

            if (t != disruptedTrainIdx)
            {
                totalKnockOnL2 += finalL2;
                totalKnockOnL3 += finalL3;
            }

            var slaL2 = finalL2 <= SwissPunctualitySlaMin;
            var slaL3 = finalL3 <= SwissPunctualitySlaMin;
            if (slaL2) onTimeL2Count++;
            if (slaL3) onTimeL3Count++;

            trajectories.Add(new TrainTimetableTrajectory(
                TrainNumber: trainNo,
                TrainIndex: t,
                IsPrimaryDisrupted: t == disruptedTrainIdx,
                FinalDelayL2Min: finalL2,
                FinalDelayL3Min: finalL3,
                OnTimeSlaL2: slaL2,
                OnTimeSlaL3: slaL3,
                Stations: passes));
        }

        // Also include terminal delay of all trains for meaningful overall delay reduction even if knock-on is small
        var sumTerminalL2 = trajectories.Sum(x => x.FinalDelayL2Min);
        var sumTerminalL3 = trajectories.Sum(x => x.FinalDelayL3Min);
        var delayReductionPct = sumTerminalL2 > 0.001
            ? Math.Max(0.0, ((sumTerminalL2 - sumTerminalL3) / sumTerminalL2) * 100.0)
            : 0.0;

        return new TimetableRecoveryResponse(
            TrainId: train.Id,
            CorridorName: "Gotthard-Alpine HSR Corridor (ZUE-LUG)",
            CorridorLengthKm: 180.0,
            PrimaryDelayMin: RoundN(request.PrimaryDelayMin, 2),
            DisruptedTrainNumber: $"IC-{501 + disruptedTrainIdx}",
            DisruptionStationCode: GotthardCorridorStations[disruptionStationIdx].Code,
            MinHeadwayL2Min: RoundN(minHeadwayL2Min, 2),
            MinHeadwayL3Min: RoundN(minHeadwayL3Min, 2),
            TotalKnockOnDelayL2Min: RoundN(totalKnockOnL2, 2),
            TotalKnockOnDelayL3Min: RoundN(totalKnockOnL3, 2),
            DelayReductionPercent: RoundN(delayReductionPct, 2),
            PunctualitySlaL2Percent: RoundN((onTimeL2Count / (double)trainCount) * 100.0, 1),
            PunctualitySlaL3Percent: RoundN((onTimeL3Count / (double)trainCount) * 100.0, 1),
            RecoveryStationCode: recoveryStationCode,
            CorridorStations: GotthardCorridorStations,
            Trains: trajectories);
    }

    public static RailMlExportResponse ExportRailMl(RailMlExportRequest request)
    {
        var etcsLevel = NormalizeEtcsLevel(request.EtcsLevel);
        var curve = ComputeBrakingCurve(new BrakingCurveRequest(
            TrainId: request.TrainId,
            CruiseSpeedKmh: request.CruiseSpeedKmh,
            TargetSpeedKmh: 0.0,
            GradePermille: request.GradePermille,
            AdhesionMode: request.AdhesionMode,
            ServiceDecelMs2: request.ServiceDecelMs2,
            EmergencyDecelMs2: request.EmergencyDecelMs2,
            BlockLengthM: request.BlockLengthM,
            EtcsLevel: etcsLevel));

        var capacity = ComputeCorridorCapacity(new CorridorCapacityRequest(
            TrainId: request.TrainId,
            CruiseSpeedKmh: request.CruiseSpeedKmh,
            GradePermille: request.GradePermille,
            AdhesionMode: request.AdhesionMode,
            ServiceDecelMs2: request.ServiceDecelMs2,
            BlockLengthM: request.BlockLengthM,
            DailyTrains: request.DailyTrains,
            StopsPerTrip: 4,
            CorridorLengthKm: 180.0,
            GridReceptivity: request.GridReceptivity));

        var timetable = ComputeTimetableRecovery(new TimetableRecoveryRequest(
            TrainId: request.TrainId,
            CruiseSpeedKmh: request.CruiseSpeedKmh,
            GradePermille: request.GradePermille,
            ServiceDecelMs2: request.ServiceDecelMs2,
            BlockLengthM: request.BlockLengthM,
            ScheduledHeadwayMin: 5.0,
            DisruptedTrainIndex: request.DisruptedTrainIndex,
            DisruptionStationIndex: request.DisruptionStationIndex,
            PrimaryDelayMin: request.PrimaryDelayMin));

        var safeSepM = etcsLevel == "L3" ? curve.L3MovingBlockSpacingM : curve.L2FixedBlockSpacingM;
        var throughput = etcsLevel == "L3" ? capacity.L3TrainsPerHour : capacity.L2TrainsPerHour;

        var authorities = new List<MovementAuthorityPacket>(6);
        var positionsKm = new[] { 154.0, 128.5, 102.0, 74.5, 45.0, 18.0 };
        for (var i = 0; i < positionsKm.Length; i++)
        {
            var isBraking = i == 1 || i == 4;
            var currentSpeed = isBraking ? request.CruiseSpeedKmh * 0.72 : request.CruiseSpeedKmh * 0.98;
            var dEoa = isBraking ? curve.ServiceBrakingDistanceM * 0.82 : safeSepM * 1.45;
            var permitted = isBraking ? request.CruiseSpeedKmh * 0.78 : request.CruiseSpeedKmh;
            var ebi = Math.Min(request.CruiseSpeedKmh + 15.0, permitted + 14.0);
            var regenKw = isBraking ? capacity.RegenerativeBraking.PeakRegenPowerMw * 1000.0 * 0.85 : 0.0;

            authorities.Add(new MovementAuthorityPacket(
                TrainNumber: $"IC-{501 + i}",
                NidEngine: 218001 + i,
                EtcsLevel: etcsLevel,
                RbcId: "RBC-SBB-GOT-01",
                QScale: 1,
                PositionKm: RoundN(positionsKm[i], 2),
                CurrentSpeedKmh: RoundN(currentSpeed, 1),
                PermittedSpeedKmh: RoundN(permitted, 1),
                EbiSpeedKmh: RoundN(ebi, 1),
                DistanceToEoaM: RoundN(dEoa, 1),
                DangerPointOverlapM: OverlapSvlM,
                SafeSeparationM: RoundN(safeSepM, 1),
                SupervisionStatus: isBraking ? "CSM-REGEN-BRAKING" : "FS-MOVING-AUTHORITY",
                RegenCatenaryKw: RoundN(regenKw, 1)));
        }

        var canonicalSeed = string.Create(
            CultureInfo.InvariantCulture,
            $"railml-3.2|{etcsLevel}|{curve.TrainId}|{request.CruiseSpeedKmh:F1}|{request.GradePermille:F2}|{safeSepM:F1}|{capacity.RegenerativeBraking.DailyCorridorRecoveryMwh:F2}|{timetable.DelayReductionPercent:F2}");

        var checksum = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(canonicalSeed))).ToLowerInvariant();

        return new RailMlExportResponse(
            Schema: "railml-3.2+etcs-packet15",
            Specification: "UNISIG SUBSET-026 Baseline 3 R2 / EN 50163",
            CorridorId: "CH-SBB-GOT-HSR-01",
            CorridorName: timetable.CorridorName,
            RbcCenterId: "RBC-SBB-GOT-01",
            EtcsLevel: etcsLevel,
            TrainId: curve.TrainId,
            TrainName: curve.TrainName,
            ChecksumSha256: checksum,
            ActiveTrainCount: authorities.Count,
            CorridorThroughputTrainsPerHour: throughput,
            DailyRegenRecoveryMwh: capacity.RegenerativeBraking.DailyCorridorRecoveryMwh,
            DelayReductionPercent: timetable.DelayReductionPercent,
            MovementAuthorities: authorities,
            RecoveredTimetable: timetable.Trains);
    }

    private static (double L2HeadwaySec, double L3HeadwaySec, double L2Tph, double L3Tph, double BoostPct) ComputeHeadwayMetrics(
        RollingStockProfile train,
        double speedKmh,
        double aSbEff,
        double blockLengthM)
    {
        var v = speedKmh / 3.6;
        var tPermTotal = TSbiMarginSec + TWarningSec + TPermittedSec;
        var serviceDistM = v * tPermTotal + (v * v) / (2.0 * aSbEff);

        var l2SpacingM = Math.Ceiling(serviceDistM / blockLengthM) * blockLengthM + blockLengthM + train.LengthM;
        var l3SpacingM = serviceDistM + train.LengthM + MovingBlockSafetyMarginM;

        // UIC 406 blocking time additions: track-circuit release (14s) + RBC/Balise (6s) + operational buffer (45s)
        var l2HeadwaySec = l2SpacingM / v + 14.0 + 6.0 + 45.0;
        // ETCS L3 Moving-Block: TIMS train integrity (4s) + FRMCS/RBC continuous update (3s) + dwell/buffer (55.2s)
        var l3HeadwaySec = l3SpacingM / v + 4.0 + 3.0 + 45.0 + 10.2;

        var l2Tph = 3600.0 / l2HeadwaySec;
        var l3Tph = 3600.0 / l3HeadwaySec;
        var boostPct = l2Tph > 0.0 ? ((l3Tph - l2Tph) / l2Tph) * 100.0 : 0.0;

        return (l2HeadwaySec, l3HeadwaySec, l2Tph, l3Tph, boostPct);
    }

    private static RegenEnergySummary ComputeRegenerativeEnergy(
        RollingStockProfile train,
        double speedKmh,
        double gradePermille,
        double aSbEff,
        int dailyTrains,
        int stopsPerTrip,
        double corridorLengthKm,
        double gridReceptivity)
    {
        var v0 = speedKmh / 3.6;
        var mKg = train.MassTonnes * 1000.0;
        var sinTheta = ComputeSinTheta(gradePermille);

        var eKineticJ = 0.5 * train.RotatingMassFactor * mKg * v0 * v0;
        var dPureBrake = (v0 * v0) / (2.0 * aSbEff);
        // Descending grade (-permille) adds gravitational energy to wheel-rail regen; uphill absorbs it
        var ePotentialJ = -mKg * Gravity * dPureBrake * sinTheta;

        // Exact closed-form integral of Davis resistance over uniform deceleration v0 -> 0
        var aN = train.DavisAKn * 1000.0;
        var bN = train.DavisBKnPerMs * 1000.0;
        var cN = train.DavisCKnPerMs2 * 1000.0;
        var eDragJ = (1.0 / aSbEff) * (
            (aN * Math.Pow(v0, 2)) / 2.0
            + (bN * Math.Pow(v0, 3)) / 3.0
            + (cN * Math.Pow(v0, 4)) / 4.0);

        var eMechAvailJ = Math.Max(0.0, eKineticJ + ePotentialJ - eDragJ);
        var eKineticKwh = eKineticJ / 3_600_000.0;
        var eDragKwh = eDragJ / 3_600_000.0;
        var ePotentialKwh = ePotentialJ / 3_600_000.0;
        var eRegenStopKwh = (eMechAvailJ / 3_600_000.0) * train.RegenEfficiency * gridReceptivity;
        var recoveryRatioPct = eKineticKwh > 0.0 ? (eRegenStopKwh / eKineticKwh) * 100.0 : 0.0;

        var peakRegenMw = Math.Min(
            train.MaxPowerMw * 0.92,
            (mKg * aSbEff * v0 * 0.72 * train.RegenEfficiency) / 1_000_000.0);

        // EN 50163 25 kV AC 50 Hz catenary voltage envelope (25.0 kV nominal, max 27.5 kV continuous)
        var catenaryVoltageKv = Math.Min(27.5, 25.0 + peakRegenMw * 0.18 * (1.0 + (1.0 - gridReceptivity)));

        // Gross traction energy per corridor trip: cruise resistance + stops acceleration
        var davis = ComputeDavisResistance(train, speedKmh, gradePermille);
        var cruiseForceN = Math.Max(train.DavisAKn * 1000.0, davis.TotalResistanceKn * 1000.0);
        var cruiseEnergyKwh = (cruiseForceN * corridorLengthKm * 1000.0) / (3_600_000.0 * 0.88);
        var accelEnergyKwh = (stopsPerTrip * eKineticKwh) / 0.86;
        var tractionTripKwh = cruiseEnergyKwh + accelEnergyKwh;
        var regenTripKwh = stopsPerTrip * eRegenStopKwh;
        var netSavingsPct = tractionTripKwh > 0.0 ? (regenTripKwh / tractionTripKwh) * 100.0 : 0.0;

        var dailyMwh = (regenTripKwh * dailyTrains) / 1000.0;
        var annualGwh = (dailyMwh * 365.0) / 1000.0;
        var co2Tonnes = (annualGwh * 1000.0 * Co2KgPerMwh) / 1000.0;

        return new RegenEnergySummary(
            KineticEnergyPerStopKwh: RoundN(eKineticKwh, 2),
            DragLossPerStopKwh: RoundN(eDragKwh, 2),
            PotentialEnergyPerStopKwh: RoundN(ePotentialKwh, 2),
            RecoveredPerStopKwh: RoundN(eRegenStopKwh, 2),
            RecoveryRatioPercent: RoundN(recoveryRatioPct, 2),
            PeakRegenPowerMw: RoundN(peakRegenMw, 2),
            CatenaryVoltageKv: RoundN(catenaryVoltageKv, 2),
            TractionEnergyPerTripKwh: RoundN(tractionTripKwh, 1),
            NetEnergySavingsPercent: RoundN(netSavingsPct, 2),
            DailyCorridorRecoveryMwh: RoundN(dailyMwh, 2),
            AnnualCorridorRecoveryGwh: RoundN(annualGwh, 2),
            Co2AvoidedTonnesPerYear: RoundN(co2Tonnes, 1));
    }

    private static double SolveCurveSpeedMs(double decelMs2, double reactionSec, double targetSpeedMs, double distanceM)
    {
        var d = Math.Max(0.0, distanceM);
        var term = decelMs2 * reactionSec;
        var discriminant = term * term + targetSpeedMs * targetSpeedMs + 2.0 * decelMs2 * d;
        var solved = -term + Math.Sqrt(discriminant);
        return Math.Max(targetSpeedMs, solved);
    }

    private static void ValidateSpeedAndDecel(
        double cruiseKmh,
        double targetKmh,
        double serviceDecel,
        double emergencyDecel,
        double blockLengthM)
    {
        if (cruiseKmh < 60.0 || cruiseKmh > 380.0)
        {
            throw new ArgumentOutOfRangeException(nameof(cruiseKmh), "CruiseSpeedKmh must be between 60 and 380 km/h.");
        }

        if (targetKmh < 0.0 || targetKmh > cruiseKmh)
        {
            throw new ArgumentOutOfRangeException(nameof(targetKmh), "TargetSpeedKmh must be between 0 and CruiseSpeedKmh.");
        }

        if (serviceDecel < 0.45 || serviceDecel > 1.40)
        {
            throw new ArgumentOutOfRangeException(nameof(serviceDecel), "ServiceDecelMs2 must be between 0.45 and 1.40 m/s^2.");
        }

        if (emergencyDecel < serviceDecel || emergencyDecel > 2.00)
        {
            throw new ArgumentOutOfRangeException(nameof(emergencyDecel), "EmergencyDecelMs2 must be >= ServiceDecelMs2 and <= 2.00 m/s^2.");
        }

        if (blockLengthM < 500.0 || blockLengthM > 6000.0)
        {
            throw new ArgumentOutOfRangeException(nameof(blockLengthM), "BlockLengthM must be between 500 and 6000 m.");
        }
    }

    public static double RoundN(double value, int decimals)
    {
        return Math.Round(value, decimals, MidpointRounding.AwayFromZero);
    }
}
