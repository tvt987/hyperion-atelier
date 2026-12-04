using System.Net;
using System.Net.Http.Json;
using AtlasRail.Api.Models;
using Microsoft.AspNetCore.Mvc.Testing;

namespace AtlasRail.Tests;

public sealed class EtcsApiIntegrationTests : IClassFixture<WebApplicationFactory<Program>>
{
    private readonly HttpClient _client;

    public EtcsApiIntegrationTests(WebApplicationFactory<Program> factory)
    {
        _client = factory.CreateClient();
    }

    [Fact]
    public async Task HealthEndpoint_ReturnsOkWithBaselineMetadata()
    {
        var response = await _client.GetAsync("/api/v1/health");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var body = await response.Content.ReadFromJsonAsync<HealthResponse>();
        Assert.NotNull(body);
        Assert.Equal("healthy", body.Status);
        Assert.Equal("atlas-rail-etcs-api", body.Service);
        Assert.Equal("3.0.0", body.Version);
        Assert.Equal(4, body.FleetCount);
        Assert.Equal(5, body.CorridorStations);
        Assert.Contains("SUBSET-026", body.EtcsBaseline);
    }

    [Fact]
    public async Task BrakingCurveEndpoint_DefaultPayload_ReturnsOkWith41CurvePoints()
    {
        var response = await _client.PostAsJsonAsync("/api/v1/braking-curve", new BrakingCurveRequest());
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var body = await response.Content.ReadFromJsonAsync<BrakingCurveResponse>();
        Assert.NotNull(body);
        Assert.Equal("FRECCIAROSSA-1000", body.TrainId);
        Assert.Equal("L3", body.EtcsLevel);
        Assert.Equal(41, body.CurvePoints.Count);
        Assert.True(body.L3MovingBlockSpacingM < body.L2FixedBlockSpacingM);
    }

    [Theory]
    [InlineData("SBB-GIRUNO-EC250", 250.0, 12.5, "wet", "L2")]
    [InlineData("TGV-M-AVELIA", 320.0, -10.0, "dry", "L3")]
    [InlineData("ICE4-BR412", 265.0, 5.0, "frost", "L3")]
    public async Task BrakingCurveEndpoint_AcceptsAllFleetAndAdhesionCombinations(
        string trainId,
        double speed,
        double grade,
        string adhesion,
        string level)
    {
        var req = new BrakingCurveRequest(
            TrainId: trainId,
            CruiseSpeedKmh: speed,
            GradePermille: grade,
            AdhesionMode: adhesion,
            EtcsLevel: level);

        var response = await _client.PostAsJsonAsync("/api/v1/braking-curve", req);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var body = await response.Content.ReadFromJsonAsync<BrakingCurveResponse>();
        Assert.NotNull(body);
        Assert.Equal(trainId, body.TrainId);
        Assert.Equal(level, body.EtcsLevel);
        Assert.Equal(adhesion, body.AdhesionMode);
    }

    [Fact]
    public async Task BrakingCurveEndpoint_UnknownTrain_ReturnsBadRequest()
    {
        var response = await _client.PostAsJsonAsync("/api/v1/braking-curve", new BrakingCurveRequest(TrainId: "NON-EXISTENT"));
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task BrakingCurveEndpoint_InvalidEtcsLevel_ReturnsBadRequest()
    {
        var response = await _client.PostAsJsonAsync("/api/v1/braking-curve", new BrakingCurveRequest(EtcsLevel: "L9"));
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task BrakingCurveEndpoint_SpeedOutOfRange_ReturnsBadRequest()
    {
        var response = await _client.PostAsJsonAsync("/api/v1/braking-curve", new BrakingCurveRequest(CruiseSpeedKmh: 500.0));
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task CorridorCapacityEndpoint_DefaultPayload_Returns42PercentBoostAndRegenMwh()
    {
        var response = await _client.PostAsJsonAsync("/api/v1/corridor-capacity", new CorridorCapacityRequest());
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var body = await response.Content.ReadFromJsonAsync<CorridorCapacityResponse>();
        Assert.NotNull(body);
        Assert.InRange(body.ThroughputBoostPercent, 41.0, 43.0);
        Assert.True(body.RegenerativeBraking.DailyCorridorRecoveryMwh > 140.0);
        Assert.Equal(8, body.SpeedSweep.Count);
    }

    [Theory]
    [InlineData("FRECCIAROSSA-1000", 300.0, 0.86)]
    [InlineData("SBB-GIRUNO-EC250", 250.0, 0.92)]
    [InlineData("TGV-M-AVELIA", 320.0, 0.80)]
    [InlineData("ICE4-BR412", 265.0, 0.75)]
    public async Task CorridorCapacityEndpoint_AllTrainProfilesReturnValidCapacityAndRegen(
        string trainId,
        double speed,
        double receptivity)
    {
        var req = new CorridorCapacityRequest(
            TrainId: trainId,
            CruiseSpeedKmh: speed,
            GridReceptivity: receptivity);

        var response = await _client.PostAsJsonAsync("/api/v1/corridor-capacity", req);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var body = await response.Content.ReadFromJsonAsync<CorridorCapacityResponse>();
        Assert.NotNull(body);
        Assert.True(body.L3TrainsPerHour > body.L2TrainsPerHour);
        Assert.InRange(body.RegenerativeBraking.CatenaryVoltageKv, 25.0, 27.5);
    }

    [Fact]
    public async Task CorridorCapacityEndpoint_InvalidReceptivity_ReturnsBadRequest()
    {
        var response = await _client.PostAsJsonAsync("/api/v1/corridor-capacity", new CorridorCapacityRequest(GridReceptivity: 1.5));
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task RecoverTimetableEndpoint_DefaultPayload_Returns8TrainsAndDelayReduction()
    {
        var response = await _client.PostAsJsonAsync("/api/v1/recover-timetable", new TimetableRecoveryRequest());
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var body = await response.Content.ReadFromJsonAsync<TimetableRecoveryResponse>();
        Assert.NotNull(body);
        Assert.Equal(8, body.Trains.Count);
        Assert.Equal(5, body.CorridorStations.Count);
        Assert.True(body.DelayReductionPercent > 0.0);
        Assert.True(body.PunctualitySlaL3Percent >= body.PunctualitySlaL2Percent);
    }

    [Theory]
    [InlineData(4.0, 6.0, 0, 1)]
    [InlineData(5.0, 10.0, 2, 2)]
    [InlineData(6.0, 12.0, 1, 0)]
    public async Task RecoverTimetableEndpoint_HandlesMultipleDisruptionScenarios(
        double headway,
        double delay,
        int trainIdx,
        int stationIdx)
    {
        var req = new TimetableRecoveryRequest(
            ScheduledHeadwayMin: headway,
            PrimaryDelayMin: delay,
            DisruptedTrainIndex: trainIdx,
            DisruptionStationIndex: stationIdx);

        var response = await _client.PostAsJsonAsync("/api/v1/recover-timetable", req);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var body = await response.Content.ReadFromJsonAsync<TimetableRecoveryResponse>();
        Assert.NotNull(body);
        Assert.Equal($"IC-{501 + trainIdx}", body.DisruptedTrainNumber);
        Assert.True(body.TotalKnockOnDelayL3Min <= body.TotalKnockOnDelayL2Min);
    }

    [Fact]
    public async Task RecoverTimetableEndpoint_NegativeDelay_ReturnsBadRequest()
    {
        var response = await _client.PostAsJsonAsync("/api/v1/recover-timetable", new TimetableRecoveryRequest(PrimaryDelayMin: -5.0));
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task ExportRailMlEndpoint_DefaultPayload_ReturnsPacket15AndChecksum()
    {
        var response = await _client.PostAsJsonAsync("/api/v1/export-railml", new RailMlExportRequest());
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var body = await response.Content.ReadFromJsonAsync<RailMlExportResponse>();
        Assert.NotNull(body);
        Assert.Equal("railml-3.2+etcs-packet15", body.Schema);
        Assert.Equal(6, body.MovementAuthorities.Count);
        Assert.Equal(8, body.RecoveredTimetable.Count);
        Assert.Equal(64, body.ChecksumSha256.Length);
    }

    [Fact]
    public async Task ExportRailMlEndpoint_Level2Payload_ReturnsL2Authorities()
    {
        var response = await _client.PostAsJsonAsync("/api/v1/export-railml", new RailMlExportRequest(EtcsLevel: "L2"));
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var body = await response.Content.ReadFromJsonAsync<RailMlExportResponse>();
        Assert.NotNull(body);
        Assert.Equal("L2", body.EtcsLevel);
        Assert.All(body.MovementAuthorities, ma => Assert.Equal("L2", ma.EtcsLevel));
    }

    [Fact]
    public async Task ExportRailMlEndpoint_InvalidTrain_ReturnsBadRequest()
    {
        var response = await _client.PostAsJsonAsync("/api/v1/export-railml", new RailMlExportRequest(TrainId: "INVALID-EMU"));
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task CorsHeaders_AllowConfiguredGitHubPagesOrigin()
    {
        using var req = new HttpRequestMessage(HttpMethod.Get, "/api/v1/health");
        req.Headers.Add("Origin", "https://tvt987.github.io");
        var response = await _client.SendAsync(req);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.True(response.Headers.TryGetValues("Access-Control-Allow-Origin", out var values));
        Assert.Contains("https://tvt987.github.io", values);
    }
}
