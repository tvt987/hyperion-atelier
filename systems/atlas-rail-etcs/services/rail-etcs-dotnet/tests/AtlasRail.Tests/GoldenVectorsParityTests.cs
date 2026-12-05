using System.Text.Json;
using AtlasRail.Api.Engine;
using AtlasRail.Api.Models;

namespace AtlasRail.Tests;

public sealed class GoldenVectorsParityTests
{
    private static readonly JsonDocument GoldenDoc = LoadGoldenVectors();

    private static JsonDocument LoadGoldenVectors()
    {
        var dir = new DirectoryInfo(AppContext.BaseDirectory);
        while (dir is not null)
        {
            var candidate = Path.Combine(dir.FullName, "tests", "golden_vectors.json");
            if (File.Exists(candidate))
            {
                return JsonDocument.Parse(File.ReadAllText(candidate));
            }
            dir = dir.Parent;
        }
        throw new FileNotFoundException("Could not locate shared tests/golden_vectors.json from test output directory.");
    }

    public static IEnumerable<object[]> DavisVectorCases()
    {
        foreach (var el in GoldenDoc.RootElement.GetProperty("davisVectors").EnumerateArray())
        {
            yield return [el.GetProperty("id").GetString()!];
        }
    }

    public static IEnumerable<object[]> BrakingVectorCases()
    {
        foreach (var el in GoldenDoc.RootElement.GetProperty("brakingVectors").EnumerateArray())
        {
            yield return [el.GetProperty("id").GetString()!];
        }
    }

    public static IEnumerable<object[]> CapacityVectorCases()
    {
        foreach (var el in GoldenDoc.RootElement.GetProperty("capacityAndRegenVectors").EnumerateArray())
        {
            yield return [el.GetProperty("id").GetString()!];
        }
    }

    public static IEnumerable<object[]> InvariantGridCases()
    {
        var grid = GoldenDoc.RootElement.GetProperty("invariantGrid");
        foreach (var gradeEl in grid.GetProperty("gradesPermille").EnumerateArray())
        {
            var grade = gradeEl.GetDouble();
            foreach (var adhEl in grid.GetProperty("adhesionModes").EnumerateArray())
            {
                yield return [grade, adhEl.GetProperty("mode").GetString()!, adhEl.GetProperty("mu").GetDouble()];
            }
        }
    }

    [Fact]
    public void GoldenVectorsSchema_MatchesV4Contract()
    {
        var root = GoldenDoc.RootElement;
        Assert.Equal("atlas-rail-etcs-golden-vectors-v4", root.GetProperty("schema").GetString());
        Assert.True(root.GetProperty("davisVectors").GetArrayLength() >= 4);
        Assert.True(root.GetProperty("brakingVectors").GetArrayLength() >= 5);
        Assert.True(root.GetProperty("capacityAndRegenVectors").GetArrayLength() >= 3);
    }

    [Theory]
    [MemberData(nameof(DavisVectorCases))]
    public void DavisResistance_MatchesSharedGoldenVector(string id)
    {
        var tol = GoldenDoc.RootElement.GetProperty("tolerance").GetProperty("forceKn").GetDouble();
        var vec = GoldenDoc.RootElement.GetProperty("davisVectors")
            .EnumerateArray()
            .Single(x => x.GetProperty("id").GetString() == id);

        var train = EtcsPhysicsEngine.ResolveTrain(vec.GetProperty("trainId").GetString());
        var res = EtcsPhysicsEngine.ComputeDavisResistance(
            train,
            vec.GetProperty("speedKmh").GetDouble(),
            vec.GetProperty("gradePermille").GetDouble());

        var exp = vec.GetProperty("expected");
        Assert.True(Math.Abs(res.RollingKn - exp.GetProperty("rollingKn").GetDouble()) <= tol);
        Assert.True(Math.Abs(res.MechanicalKn - exp.GetProperty("mechanicalKn").GetDouble()) <= tol);
        Assert.True(Math.Abs(res.AerodynamicKn - exp.GetProperty("aerodynamicKn").GetDouble()) <= tol);
        Assert.True(Math.Abs(res.GradientKn - exp.GetProperty("gradientKn").GetDouble()) <= tol);
        Assert.True(Math.Abs(res.TotalResistanceKn - exp.GetProperty("totalResistanceKn").GetDouble()) <= tol);
        Assert.True(Math.Abs(res.TractionPowerMw - exp.GetProperty("tractionPowerMw").GetDouble()) <= tol);
    }

    [Theory]
    [MemberData(nameof(BrakingVectorCases))]
    public void BrakingCurves_MatchSharedGoldenVectorAndEnforceUnisigOrdering(string id)
    {
        var tol = GoldenDoc.RootElement.GetProperty("tolerance");
        var distTol = tol.GetProperty("distanceM").GetDouble();
        var decelTol = tol.GetProperty("decelMs2").GetDouble();
        var pctTol = tol.GetProperty("percent").GetDouble();

        var vec = GoldenDoc.RootElement.GetProperty("brakingVectors")
            .EnumerateArray()
            .Single(x => x.GetProperty("id").GetString() == id);

        var req = vec.GetProperty("request");
        var res = EtcsPhysicsEngine.ComputeBrakingCurve(new BrakingCurveRequest(
            TrainId: req.GetProperty("trainId").GetString()!,
            CruiseSpeedKmh: req.GetProperty("cruiseSpeedKmh").GetDouble(),
            TargetSpeedKmh: req.GetProperty("targetSpeedKmh").GetDouble(),
            GradePermille: req.GetProperty("gradePermille").GetDouble(),
            AdhesionMode: req.GetProperty("adhesionMode").GetString()!,
            ServiceDecelMs2: req.GetProperty("serviceDecelMs2").GetDouble(),
            EmergencyDecelMs2: req.GetProperty("emergencyDecelMs2").GetDouble(),
            BlockLengthM: req.GetProperty("blockLengthM").GetDouble(),
            EtcsLevel: req.GetProperty("etcsLevel").GetString()!));

        var exp = vec.GetProperty("expected");
        Assert.Equal(exp.GetProperty("adhesionFactor").GetDouble(), res.AdhesionFactor, precision: 2);
        Assert.True(Math.Abs(res.EffectiveServiceDecelMs2 - exp.GetProperty("effectiveServiceDecelMs2").GetDouble()) <= decelTol);
        Assert.True(Math.Abs(res.EffectiveEmergencyDecelMs2 - exp.GetProperty("effectiveEmergencyDecelMs2").GetDouble()) <= decelTol);
        Assert.True(Math.Abs(res.ServiceBrakingDistanceM - exp.GetProperty("serviceBrakingDistanceM").GetDouble()) <= distTol);
        Assert.True(Math.Abs(res.EmergencyBrakingDistanceM - exp.GetProperty("emergencyBrakingDistanceM").GetDouble()) <= distTol);
        Assert.True(Math.Abs(res.L2FixedBlockSpacingM - exp.GetProperty("l2FixedBlockSpacingM").GetDouble()) <= distTol);
        Assert.True(Math.Abs(res.L3MovingBlockSpacingM - exp.GetProperty("l3MovingBlockSpacingM").GetDouble()) <= distTol);
        Assert.True(Math.Abs(res.SpacingSavingsPercent - exp.GetProperty("spacingSavingsPercent").GetDouble()) <= pctTol);
        Assert.Equal(exp.GetProperty("curvePointCount").GetInt32(), res.CurvePoints.Count);

        foreach (var pt in res.CurvePoints)
        {
            Assert.True(pt.PermittedKmh >= 0.0);
            Assert.True(pt.PermittedKmh <= pt.WarningKmh + 1e-6);
            Assert.True(pt.WarningKmh <= pt.SbiKmh + 1e-6);
            Assert.True(pt.SbiKmh <= pt.EbiKmh + 1e-6);
        }
    }

    [Theory]
    [MemberData(nameof(CapacityVectorCases))]
    public void CapacityAndRegen_MatchSharedGoldenVectorAndEn50163Ceiling(string id)
    {
        var tol = GoldenDoc.RootElement.GetProperty("tolerance");
        var pctTol = tol.GetProperty("percent").GetDouble();
        var mwhTol = tol.GetProperty("energyMwh").GetDouble();

        var vec = GoldenDoc.RootElement.GetProperty("capacityAndRegenVectors")
            .EnumerateArray()
            .Single(x => x.GetProperty("id").GetString() == id);

        var req = vec.GetProperty("request");
        var res = EtcsPhysicsEngine.ComputeCorridorCapacity(new CorridorCapacityRequest(
            TrainId: req.GetProperty("trainId").GetString()!,
            CruiseSpeedKmh: req.GetProperty("cruiseSpeedKmh").GetDouble(),
            GradePermille: req.GetProperty("gradePermille").GetDouble(),
            AdhesionMode: req.GetProperty("adhesionMode").GetString()!,
            ServiceDecelMs2: req.GetProperty("serviceDecelMs2").GetDouble(),
            BlockLengthM: req.GetProperty("blockLengthM").GetDouble(),
            DailyTrains: req.GetProperty("dailyTrains").GetInt32(),
            StopsPerTrip: req.GetProperty("stopsPerTrip").GetInt32(),
            CorridorLengthKm: req.GetProperty("corridorLengthKm").GetDouble(),
            GridReceptivity: req.GetProperty("gridReceptivity").GetDouble()));

        var exp = vec.GetProperty("expected");
        Assert.True(res.L3TrainsPerHour > res.L2TrainsPerHour);
        Assert.True(Math.Abs(res.L2TrainsPerHour - exp.GetProperty("l2TrainsPerHour").GetDouble()) <= pctTol);
        Assert.True(Math.Abs(res.L3TrainsPerHour - exp.GetProperty("l3TrainsPerHour").GetDouble()) <= pctTol);
        Assert.True(Math.Abs(res.ThroughputBoostPercent - exp.GetProperty("throughputBoostPercent").GetDouble()) <= pctTol);
        Assert.InRange(
            res.RegenerativeBraking.CatenaryVoltageKv,
            exp.GetProperty("catenaryVoltageKvMin").GetDouble(),
            exp.GetProperty("catenaryVoltageKvMax").GetDouble());

        if (exp.TryGetProperty("catenaryVoltageKvExact", out var exactKv))
        {
            Assert.Equal(exactKv.GetDouble(), res.RegenerativeBraking.CatenaryVoltageKv, precision: 2);
        }
        if (exp.TryGetProperty("dailyCorridorRecoveryMwh", out var dailyMwh))
        {
            Assert.True(Math.Abs(res.RegenerativeBraking.DailyCorridorRecoveryMwh - dailyMwh.GetDouble()) <= mwhTol);
        }
    }

    [Fact]
    public void RailMlExport_MatchesSharedGoldenSha256Checksum()
    {
        var vec = GoldenDoc.RootElement.GetProperty("railMlParityVectors").EnumerateArray().First();
        var req = vec.GetProperty("request");
        var res = EtcsPhysicsEngine.ExportRailMl(new RailMlExportRequest(
            TrainId: req.GetProperty("trainId").GetString()!,
            CruiseSpeedKmh: req.GetProperty("cruiseSpeedKmh").GetDouble(),
            GradePermille: req.GetProperty("gradePermille").GetDouble(),
            AdhesionMode: req.GetProperty("adhesionMode").GetString()!,
            ServiceDecelMs2: req.GetProperty("serviceDecelMs2").GetDouble(),
            EmergencyDecelMs2: req.GetProperty("emergencyDecelMs2").GetDouble(),
            BlockLengthM: req.GetProperty("blockLengthM").GetDouble(),
            EtcsLevel: req.GetProperty("etcsLevel").GetString()!,
            PrimaryDelayMin: req.GetProperty("primaryDelayMin").GetDouble(),
            DisruptedTrainIndex: req.GetProperty("disruptedTrainIndex").GetInt32(),
            DisruptionStationIndex: req.GetProperty("disruptionStationIndex").GetInt32(),
            DailyTrains: req.GetProperty("dailyTrains").GetInt32(),
            GridReceptivity: req.GetProperty("gridReceptivity").GetDouble()));

        var exp = vec.GetProperty("expected");
        Assert.Equal(exp.GetProperty("checksumSha256").GetString(), res.ChecksumSha256);
        Assert.Equal(exp.GetProperty("corridorThroughputTrainsPerHour").GetDouble(), res.CorridorThroughputTrainsPerHour, precision: 2);
        Assert.Equal(exp.GetProperty("activeTrainCount").GetInt32(), res.ActiveTrainCount);
    }

    [Theory]
    [MemberData(nameof(InvariantGridCases))]
    public void InvariantGrid_EnforcesUnisigOrderingHeadwayAndEn50163Voltage(double grade, string mode, double expectedMu)
    {
        var maxKv = GoldenDoc.RootElement.GetProperty("invariantGrid").GetProperty("en50163MaxVoltageKv").GetDouble();
        Assert.Equal(expectedMu, EtcsPhysicsEngine.ResolveAdhesionFactor(mode), precision: 3);

        var curve = EtcsPhysicsEngine.ComputeBrakingCurve(new BrakingCurveRequest(
            GradePermille: grade,
            AdhesionMode: mode));
        var cap = EtcsPhysicsEngine.ComputeCorridorCapacity(new CorridorCapacityRequest(
            GradePermille: grade,
            AdhesionMode: mode,
            GridReceptivity: 0.30));

        foreach (var pt in curve.CurvePoints)
        {
            Assert.True(pt.PermittedKmh >= 0.0);
            Assert.True(pt.PermittedKmh <= pt.WarningKmh + 1e-6);
            Assert.True(pt.WarningKmh <= pt.SbiKmh + 1e-6);
            Assert.True(pt.SbiKmh <= pt.EbiKmh + 1e-6);
        }

        Assert.True(cap.L3TrainsPerHour > cap.L2TrainsPerHour);
        Assert.True(cap.RegenerativeBraking.CatenaryVoltageKv <= maxKv);
    }
}
