using AtlasRail.Api.Engine;
using AtlasRail.Api.Models;

namespace AtlasRail.Tests;

public sealed class EtcsPhysicsEngineTests
{
    [Fact]
    public void FleetCatalog_ContainsFourEuropeanHighSpeedTrainsets()
    {
        var fleet = EtcsPhysicsEngine.GetFleet();
        Assert.Equal(4, fleet.Count);
        Assert.Contains(fleet, t => t.Id == "FRECCIAROSSA-1000");
        Assert.Contains(fleet, t => t.Id == "SBB-GIRUNO-EC250");
        Assert.Contains(fleet, t => t.Id == "TGV-M-AVELIA");
        Assert.Contains(fleet, t => t.Id == "ICE4-BR412");
    }

    [Fact]
    public void CorridorStations_Span180KmGotthardAlpineCorridor()
    {
        var stations = EtcsPhysicsEngine.GetCorridorStations();
        Assert.Equal(5, stations.Count);
        Assert.Equal("ZUE", stations[0].Code);
        Assert.Equal(0.0, stations[0].Kilometer);
        Assert.Equal("LUG", stations[^1].Code);
        Assert.Equal(180.0, stations[^1].Kilometer);
        for (var i = 1; i < stations.Count; i++)
        {
            Assert.True(stations[i].Kilometer > stations[i - 1].Kilometer);
        }
    }

    [Theory]
    [InlineData("FRECCIAROSSA-1000")]
    [InlineData("frecciarossa-1000")]
    [InlineData("SBB-GIRUNO-EC250")]
    [InlineData("TGV-M-AVELIA")]
    [InlineData("ICE4-BR412")]
    public void ResolveTrain_ResolvesCaseInsensitively(string trainId)
    {
        var train = EtcsPhysicsEngine.ResolveTrain(trainId);
        Assert.Equal(trainId.ToUpperInvariant(), train.Id);
    }

    [Fact]
    public void ResolveTrain_DefaultsToFrecciarossa_WhenBlank()
    {
        var train = EtcsPhysicsEngine.ResolveTrain("");
        Assert.Equal("FRECCIAROSSA-1000", train.Id);
    }

    [Fact]
    public void ResolveTrain_ThrowsOnUnknownProfile()
    {
        Assert.Throws<ArgumentException>(() => EtcsPhysicsEngine.ResolveTrain("SHINKANSEN-UNKNOWN"));
    }

    [Theory]
    [InlineData("dry", 1.00)]
    [InlineData("DRY", 1.00)]
    [InlineData("wet", 0.88)]
    [InlineData("frost", 0.78)]
    public void ResolveAdhesionFactor_MatchesStandardWheelRailMu(string mode, double expected)
    {
        Assert.Equal(expected, EtcsPhysicsEngine.ResolveAdhesionFactor(mode), precision: 4);
    }

    [Fact]
    public void ResolveAdhesionFactor_ThrowsOnInvalidMode()
    {
        Assert.Throws<ArgumentException>(() => EtcsPhysicsEngine.ResolveAdhesionFactor("oil"));
    }

    [Theory]
    [InlineData("L2", "L2")]
    [InlineData("l2", "L2")]
    [InlineData("L3", "L3")]
    [InlineData("l3", "L3")]
    public void NormalizeEtcsLevel_AcceptsL2AndL3(string raw, string expected)
    {
        Assert.Equal(expected, EtcsPhysicsEngine.NormalizeEtcsLevel(raw));
    }

    [Fact]
    public void NormalizeEtcsLevel_ThrowsOnUnsupportedLevel()
    {
        Assert.Throws<ArgumentException>(() => EtcsPhysicsEngine.NormalizeEtcsLevel("L1"));
    }

    [Fact]
    public void DavisResistance_At300KmhFlatTrack_MatchesExactQuadraticEquation()
    {
        var train = EtcsPhysicsEngine.ResolveTrain("FRECCIAROSSA-1000");
        var davis = EtcsPhysicsEngine.ComputeDavisResistance(train, 300.0, 0.0);

        var v = 300.0 / 3.6;
        Assert.Equal(4.5, davis.RollingKn, precision: 3);
        Assert.Equal(Math.Round(0.062 * v, 3, MidpointRounding.AwayFromZero), davis.MechanicalKn);
        Assert.Equal(Math.Round(0.0072 * v * v, 3, MidpointRounding.AwayFromZero), davis.AerodynamicKn);
        Assert.Equal(0.0, davis.GradientKn, precision: 3);
        Assert.True(davis.AerodynamicKn > davis.RollingKn + davis.MechanicalKn);
        Assert.InRange(davis.TractionPowerMw, 4.5, 5.5);
    }

    [Fact]
    public void DavisResistance_Uphill12Point5Permille_IncreasesTotalResistanceSignificantly()
    {
        var train = EtcsPhysicsEngine.ResolveTrain("FRECCIAROSSA-1000");
        var flat = EtcsPhysicsEngine.ComputeDavisResistance(train, 300.0, 0.0);
        var uphill = EtcsPhysicsEngine.ComputeDavisResistance(train, 300.0, 12.5);

        Assert.True(uphill.GradientKn > 50.0);
        Assert.True(uphill.TotalResistanceKn > flat.TotalResistanceKn + 50.0);
        Assert.True(uphill.TractionPowerMw > flat.TractionPowerMw);
        Assert.True(uphill.GradientDecelAdjustMs2 > 0.10);
    }

    [Fact]
    public void DavisResistance_DownhillNegativeGrade_ReducesResistanceAndProducesNegativeGradAdjust()
    {
        var train = EtcsPhysicsEngine.ResolveTrain("SBB-GIRUNO-EC250");
        var downhill = EtcsPhysicsEngine.ComputeDavisResistance(train, 250.0, -15.0);

        Assert.True(downhill.GradientKn < -50.0);
        Assert.True(downhill.GradientDecelAdjustMs2 < -0.14);
    }

    [Fact]
    public void BrakingCurve_EnforcesStrictSafetyHierarchy_PermittedLeqWarningLeqSbiLeqEbi()
    {
        var res = EtcsPhysicsEngine.ComputeBrakingCurve(new BrakingCurveRequest());

        Assert.Equal(41, res.CurvePoints.Count);
        Assert.Equal(0.0, res.CurvePoints[0].DistanceToEoaM);
        Assert.Equal(0.0, res.CurvePoints[0].PermittedKmh);
        Assert.True(res.CurvePoints[0].EbiKmh > 0.0); // Because of 150m SVL danger point overlap

        foreach (var pt in res.CurvePoints)
        {
            Assert.True(pt.PermittedKmh <= pt.WarningKmh + 0.001, $"Permitted > Warning at d={pt.DistanceToEoaM}");
            Assert.True(pt.WarningKmh <= pt.SbiKmh + 0.001, $"Warning > SBI at d={pt.DistanceToEoaM}");
            Assert.True(pt.SbiKmh <= pt.EbiKmh + 0.001, $"SBI > EBI at d={pt.DistanceToEoaM}");
            Assert.True(pt.FixedBlockTargetKmh <= pt.PermittedKmh + 0.001, $"FixedBlock > Permitted at d={pt.DistanceToEoaM}");
        }
    }

    [Fact]
    public void BrakingCurve_CurvePointsAreMonotonicallyNonDecreasingWithDistance()
    {
        var res = EtcsPhysicsEngine.ComputeBrakingCurve(new BrakingCurveRequest(CruiseSpeedKmh: 300.0));
        for (var i = 1; i < res.CurvePoints.Count; i++)
        {
            var prev = res.CurvePoints[i - 1];
            var curr = res.CurvePoints[i];
            Assert.True(curr.DistanceToEoaM > prev.DistanceToEoaM);
            Assert.True(curr.PermittedKmh >= prev.PermittedKmh);
            Assert.True(curr.WarningKmh >= prev.WarningKmh);
            Assert.True(curr.SbiKmh >= prev.SbiKmh);
            Assert.True(curr.EbiKmh >= prev.EbiKmh);
        }
    }

    [Fact]
    public void BrakingCurve_EmergencyDistanceIsShorterThanServiceBrakingDistance()
    {
        var res = EtcsPhysicsEngine.ComputeBrakingCurve(new BrakingCurveRequest(
            CruiseSpeedKmh: 300.0,
            ServiceDecelMs2: 0.9,
            EmergencyDecelMs2: 1.2));

        Assert.True(res.EmergencyBrakingDistanceM < res.ServiceBrakingDistanceM);
        Assert.InRange(res.ServiceBrakingDistanceM, 4400.0, 4700.0);
        Assert.InRange(res.EmergencyBrakingDistanceM, 2800.0, 3100.0);
    }

    [Fact]
    public void BrakingCurve_Level3MovingBlockRequiresSubstantiallyLessSpacingThanLevel2FixedBlock()
    {
        var res = EtcsPhysicsEngine.ComputeBrakingCurve(new BrakingCurveRequest());

        Assert.True(res.L3MovingBlockSpacingM < res.L2FixedBlockSpacingM);
        Assert.InRange(res.SpacingSavingsPercent, 35.0, 55.0);
    }

    [Fact]
    public void BrakingCurve_WetAndFrostAdhesionExtendBrakingDistance()
    {
        var dry = EtcsPhysicsEngine.ComputeBrakingCurve(new BrakingCurveRequest(AdhesionMode: "dry"));
        var wet = EtcsPhysicsEngine.ComputeBrakingCurve(new BrakingCurveRequest(AdhesionMode: "wet"));
        var frost = EtcsPhysicsEngine.ComputeBrakingCurve(new BrakingCurveRequest(AdhesionMode: "frost"));

        Assert.True(wet.ServiceBrakingDistanceM > dry.ServiceBrakingDistanceM);
        Assert.True(frost.ServiceBrakingDistanceM > wet.ServiceBrakingDistanceM);
        Assert.True(frost.EffectiveServiceDecelMs2 < wet.EffectiveServiceDecelMs2);
    }

    [Fact]
    public void BrakingCurve_DownhillGradeLengthensBrakingDistanceComparedToUphill()
    {
        var uphill = EtcsPhysicsEngine.ComputeBrakingCurve(new BrakingCurveRequest(GradePermille: 15.0));
        var flat = EtcsPhysicsEngine.ComputeBrakingCurve(new BrakingCurveRequest(GradePermille: 0.0));
        var downhill = EtcsPhysicsEngine.ComputeBrakingCurve(new BrakingCurveRequest(GradePermille: -15.0));

        Assert.True(uphill.ServiceBrakingDistanceM < flat.ServiceBrakingDistanceM);
        Assert.True(downhill.ServiceBrakingDistanceM > flat.ServiceBrakingDistanceM);
    }

    [Fact]
    public void BrakingCurve_NonZeroTargetSpeedReducesBrakingDistance()
    {
        var fullStop = EtcsPhysicsEngine.ComputeBrakingCurve(new BrakingCurveRequest(CruiseSpeedKmh: 300.0, TargetSpeedKmh: 0.0));
        var slowDown = EtcsPhysicsEngine.ComputeBrakingCurve(new BrakingCurveRequest(CruiseSpeedKmh: 300.0, TargetSpeedKmh: 160.0));

        Assert.True(slowDown.ServiceBrakingDistanceM < fullStop.ServiceBrakingDistanceM);
        Assert.Equal(160.0, slowDown.CurvePoints[0].PermittedKmh, precision: 1);
    }

    [Theory]
    [InlineData(50.0, 0.0, 0.9, 1.2, 2200.0)]
    [InlineData(420.0, 0.0, 0.9, 1.2, 2200.0)]
    [InlineData(300.0, 320.0, 0.9, 1.2, 2200.0)]
    [InlineData(300.0, 0.0, 0.3, 1.2, 2200.0)]
    [InlineData(300.0, 0.0, 1.1, 0.9, 2200.0)]
    [InlineData(300.0, 0.0, 0.9, 1.2, 300.0)]
    public void BrakingCurve_RejectsOutOfBoundsInputs(
        double cruise,
        double target,
        double sb,
        double eb,
        double blockLen)
    {
        Assert.Throws<ArgumentOutOfRangeException>(() => EtcsPhysicsEngine.ComputeBrakingCurve(
            new BrakingCurveRequest(
                CruiseSpeedKmh: cruise,
                TargetSpeedKmh: target,
                ServiceDecelMs2: sb,
                EmergencyDecelMs2: eb,
                BlockLengthM: blockLen)));
    }

    [Fact]
    public void CorridorCapacity_Default300Kmh_DeliversApprox42PercentMovingBlockThroughputBoost()
    {
        var cap = EtcsPhysicsEngine.ComputeCorridorCapacity(new CorridorCapacityRequest());

        Assert.True(cap.L3HeadwaySec < cap.L2HeadwaySec);
        Assert.True(cap.L3TrainsPerHour > cap.L2TrainsPerHour);
        Assert.InRange(cap.ThroughputBoostPercent, 41.0, 43.0);
        Assert.InRange(cap.L2TrainsPerHour, 20.0, 22.0);
        Assert.InRange(cap.L3TrainsPerHour, 28.5, 30.5);
        Assert.Equal(8, cap.SpeedSweep.Count);
    }

    [Fact]
    public void CorridorCapacity_LongerFixedBlocksAmplifyLevel3Advantage()
    {
        var shortBlock = EtcsPhysicsEngine.ComputeCorridorCapacity(new CorridorCapacityRequest(BlockLengthM: 1200.0));
        var longBlock = EtcsPhysicsEngine.ComputeCorridorCapacity(new CorridorCapacityRequest(BlockLengthM: 3200.0));

        Assert.True(longBlock.ThroughputBoostPercent > shortBlock.ThroughputBoostPercent);
        Assert.Equal(shortBlock.L3TrainsPerHour, longBlock.L3TrainsPerHour);
    }

    [Fact]
    public void CorridorCapacity_RegenerativeBrakingRecoversRealisticMwhInto25kVCatenary()
    {
        var cap = EtcsPhysicsEngine.ComputeCorridorCapacity(new CorridorCapacityRequest());
        var r = cap.RegenerativeBraking;

        Assert.True(r.KineticEnergyPerStopKwh > r.RecoveredPerStopKwh);
        Assert.True(r.DragLossPerStopKwh > 0.0);
        Assert.InRange(r.RecoveredPerStopKwh, 250.0, 340.0);
        Assert.InRange(r.RecoveryRatioPercent, 55.0, 72.0);
        Assert.InRange(r.DailyCorridorRecoveryMwh, 140.0, 200.0);
        Assert.InRange(r.PeakRegenPowerMw, 5.0, 9.5);
        Assert.InRange(r.CatenaryVoltageKv, 25.0, 27.5);
        Assert.True(r.Co2AvoidedTonnesPerYear > 10000.0);
    }

    [Fact]
    public void CorridorCapacity_DownhillBrakingIncreasesRegenerativeRecoveryComparedToUphill()
    {
        var downhill = EtcsPhysicsEngine.ComputeCorridorCapacity(new CorridorCapacityRequest(GradePermille: -12.0));
        var flat = EtcsPhysicsEngine.ComputeCorridorCapacity(new CorridorCapacityRequest(GradePermille: 0.0));
        var uphill = EtcsPhysicsEngine.ComputeCorridorCapacity(new CorridorCapacityRequest(GradePermille: 12.0));

        Assert.True(downhill.RegenerativeBraking.RecoveredPerStopKwh > flat.RegenerativeBraking.RecoveredPerStopKwh);
        Assert.True(flat.RegenerativeBraking.RecoveredPerStopKwh > uphill.RegenerativeBraking.RecoveredPerStopKwh);
        Assert.True(downhill.RegenerativeBraking.PotentialEnergyPerStopKwh > 0.0);
        Assert.True(uphill.RegenerativeBraking.PotentialEnergyPerStopKwh < 0.0);
    }

    [Fact]
    public void CorridorCapacity_HigherGridReceptivityIncreasesMwhRecoveredAndStabilizesVoltage()
    {
        var lowRec = EtcsPhysicsEngine.ComputeCorridorCapacity(new CorridorCapacityRequest(GridReceptivity: 0.50));
        var highRec = EtcsPhysicsEngine.ComputeCorridorCapacity(new CorridorCapacityRequest(GridReceptivity: 0.95));

        Assert.True(highRec.RegenerativeBraking.DailyCorridorRecoveryMwh > lowRec.RegenerativeBraking.DailyCorridorRecoveryMwh);
        Assert.True(highRec.RegenerativeBraking.CatenaryVoltageKv <= lowRec.RegenerativeBraking.CatenaryVoltageKv);
    }

    [Fact]
    public void CorridorCapacity_HeavierIce4StoresMoreKineticEnergyThanGiruno()
    {
        var ice4 = EtcsPhysicsEngine.ComputeCorridorCapacity(new CorridorCapacityRequest(TrainId: "ICE4-BR412", CruiseSpeedKmh: 250.0));
        var giruno = EtcsPhysicsEngine.ComputeCorridorCapacity(new CorridorCapacityRequest(TrainId: "SBB-GIRUNO-EC250", CruiseSpeedKmh: 250.0));

        Assert.True(ice4.RegenerativeBraking.KineticEnergyPerStopKwh > giruno.RegenerativeBraking.KineticEnergyPerStopKwh);
    }

    [Theory]
    [InlineData(60.0, 0.9, 2200.0, 140, 4, 0.86)]
    [InlineData(300.0, 0.3, 2200.0, 140, 4, 0.86)]
    [InlineData(300.0, 0.9, 300.0, 140, 4, 0.86)]
    [InlineData(300.0, 0.9, 2200.0, 5, 4, 0.86)]
    [InlineData(300.0, 0.9, 2200.0, 140, 0, 0.86)]
    [InlineData(300.0, 0.9, 2200.0, 140, 4, 0.10)]
    public void CorridorCapacity_RejectsInvalidBounds(
        double speed,
        double decel,
        double blockM,
        int daily,
        int stops,
        double receptivity)
    {
        Assert.Throws<ArgumentOutOfRangeException>(() => EtcsPhysicsEngine.ComputeCorridorCapacity(
            new CorridorCapacityRequest(
                CruiseSpeedKmh: speed,
                ServiceDecelMs2: decel,
                BlockLengthM: blockM,
                DailyTrains: daily,
                StopsPerTrip: stops,
                GridReceptivity: receptivity)));
    }

    [Fact]
    public void TimetableRecovery_ProducesEightTrainsAcrossFiveStationsWithMonotonicTimes()
    {
        var tt = EtcsPhysicsEngine.ComputeTimetableRecovery(new TimetableRecoveryRequest());

        Assert.Equal(8, tt.Trains.Count);
        Assert.Equal(5, tt.CorridorStations.Count);
        Assert.Equal("IC-502", tt.DisruptedTrainNumber);
        Assert.Equal("ZUG", tt.DisruptionStationCode);

        foreach (var train in tt.Trains)
        {
            Assert.Equal(5, train.Stations.Count);
            for (var s = 1; s < train.Stations.Count; s++)
            {
                Assert.True(train.Stations[s].ScheduledMin > train.Stations[s - 1].ScheduledMin);
                Assert.True(train.Stations[s].Level2Min > train.Stations[s - 1].Level2Min);
                Assert.True(train.Stations[s].Level3Min > train.Stations[s - 1].Level3Min);
            }
        }
    }

    [Fact]
    public void TimetableRecovery_Level3ReducesKnockOnDelayAndImprovesSwissPunctualitySla()
    {
        var tt = EtcsPhysicsEngine.ComputeTimetableRecovery(new TimetableRecoveryRequest(
            ScheduledHeadwayMin: 4.0,
            PrimaryDelayMin: 9.0,
            DisruptedTrainIndex: 1,
            DisruptionStationIndex: 1));

        Assert.True(tt.MinHeadwayL3Min < tt.MinHeadwayL2Min);
        Assert.True(tt.TotalKnockOnDelayL3Min < tt.TotalKnockOnDelayL2Min);
        Assert.True(tt.DelayReductionPercent > 30.0);
        Assert.True(tt.PunctualitySlaL3Percent >= tt.PunctualitySlaL2Percent);
    }

    [Fact]
    public void TimetableRecovery_ZeroPrimaryDelayYieldsZeroKnockOnAnd100PercentPunctuality()
    {
        var tt = EtcsPhysicsEngine.ComputeTimetableRecovery(new TimetableRecoveryRequest(PrimaryDelayMin: 0.0));

        Assert.Equal(0.0, tt.TotalKnockOnDelayL2Min);
        Assert.Equal(0.0, tt.TotalKnockOnDelayL3Min);
        Assert.Equal(100.0, tt.PunctualitySlaL2Percent);
        Assert.Equal(100.0, tt.PunctualitySlaL3Percent);
    }

    [Fact]
    public void TimetableRecovery_RespectsMinimumHeadwaySeparationBetweenConsecutiveTrains()
    {
        var tt = EtcsPhysicsEngine.ComputeTimetableRecovery(new TimetableRecoveryRequest(
            ScheduledHeadwayMin: 3.5,
            PrimaryDelayMin: 10.0));

        for (var t = 1; t < tt.Trains.Count; t++)
        {
            for (var s = 0; s < 5; s++)
            {
                var sepL2 = tt.Trains[t].Stations[s].Level2Min - tt.Trains[t - 1].Stations[s].Level2Min;
                var sepL3 = tt.Trains[t].Stations[s].Level3Min - tt.Trains[t - 1].Stations[s].Level3Min;
                Assert.True(sepL2 >= tt.MinHeadwayL2Min - 0.02, $"L2 headway violation train {t} station {s}: {sepL2}");
                Assert.True(sepL3 >= tt.MinHeadwayL3Min - 0.02, $"L3 headway violation train {t} station {s}: {sepL3}");
            }
        }
    }

    [Theory]
    [InlineData(100.0, 5.0, 7.5)]
    [InlineData(300.0, 1.0, 7.5)]
    [InlineData(300.0, 5.0, -1.0)]
    [InlineData(300.0, 5.0, 45.0)]
    public void TimetableRecovery_RejectsInvalidParameters(double speed, double headwayMin, double delayMin)
    {
        Assert.Throws<ArgumentOutOfRangeException>(() => EtcsPhysicsEngine.ComputeTimetableRecovery(
            new TimetableRecoveryRequest(
                CruiseSpeedKmh: speed,
                ScheduledHeadwayMin: headwayMin,
                PrimaryDelayMin: delayMin)));
    }

    [Fact]
    public void ExportRailMl_GeneratesValidPacket15AuthoritiesAndDeterministicSha256()
    {
        var exportA = EtcsPhysicsEngine.ExportRailMl(new RailMlExportRequest());
        var exportB = EtcsPhysicsEngine.ExportRailMl(new RailMlExportRequest());

        Assert.Equal("railml-3.2+etcs-packet15", exportA.Schema);
        Assert.Equal("CH-SBB-GOT-HSR-01", exportA.CorridorId);
        Assert.Equal("RBC-SBB-GOT-01", exportA.RbcCenterId);
        Assert.Equal(6, exportA.ActiveTrainCount);
        Assert.Equal(6, exportA.MovementAuthorities.Count);
        Assert.Equal(8, exportA.RecoveredTimetable.Count);
        Assert.Equal(64, exportA.ChecksumSha256.Length);
        Assert.Equal(exportA.ChecksumSha256, exportB.ChecksumSha256);

        var regenTrains = exportA.MovementAuthorities.Where(m => m.RegenCatenaryKw > 0.0).ToList();
        Assert.Equal(2, regenTrains.Count);
        Assert.All(regenTrains, t => Assert.Equal("CSM-REGEN-BRAKING", t.SupervisionStatus));
    }

    [Fact]
    public void ExportRailMl_ChangesChecksumAndThroughputBetweenLevel2AndLevel3()
    {
        var l2 = EtcsPhysicsEngine.ExportRailMl(new RailMlExportRequest(EtcsLevel: "L2"));
        var l3 = EtcsPhysicsEngine.ExportRailMl(new RailMlExportRequest(EtcsLevel: "L3"));

        Assert.NotEqual(l2.ChecksumSha256, l3.ChecksumSha256);
        Assert.True(l3.CorridorThroughputTrainsPerHour > l2.CorridorThroughputTrainsPerHour);
        Assert.True(l3.MovementAuthorities[0].SafeSeparationM < l2.MovementAuthorities[0].SafeSeparationM);
    }

    [Fact]
    public void GoldenParityVector_Default300KmhFrecciarossa_MatchesDeterministicValues()
    {
        var curve = EtcsPhysicsEngine.ComputeBrakingCurve(new BrakingCurveRequest());
        var cap = EtcsPhysicsEngine.ComputeCorridorCapacity(new CorridorCapacityRequest());
        var export = EtcsPhysicsEngine.ExportRailMl(new RailMlExportRequest());

        Assert.Equal(59.667, curve.DavisResistance.TotalResistanceKn, precision: 3);
        Assert.Equal(4.972, curve.DavisResistance.TractionPowerMw, precision: 3);
        Assert.Equal(4566.4, curve.ServiceBrakingDistanceM, precision: 1);
        Assert.Equal(2910.2, curve.EmergencyBrakingDistanceM, precision: 1);
        Assert.Equal(9002.0, curve.L2FixedBlockSpacingM, precision: 1);
        Assert.Equal(4968.4, curve.L3MovingBlockSpacingM, precision: 1);
        Assert.Equal(42.03, cap.ThroughputBoostPercent, precision: 2);
        Assert.Equal(29.55, cap.L3TrainsPerHour, precision: 2);
        Assert.Equal(20.81, cap.L2TrainsPerHour, precision: 2);
        Assert.Equal("6dbebea1c8dc3485115fd97d628bbc8294befffd4415d12a5edba7af97e9a0ce", export.ChecksumSha256);
    }
}
