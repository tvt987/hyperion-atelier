using System.Runtime.InteropServices;
using AtlasRail.Api.Engine;
using AtlasRail.Api.Models;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddCors(options =>
{
    options.AddPolicy("AtlasRailCors", policy =>
    {
        policy
            .WithOrigins(
                "http://localhost:5173",
                "http://127.0.0.1:5173",
                "http://localhost:4173",
                "http://127.0.0.1:4173",
                "https://tvt987.github.io")
            .AllowAnyHeader()
            .AllowAnyMethod();
    });
});

var app = builder.Build();
app.UseCors("AtlasRailCors");

app.MapGet("/api/v1/health", () =>
{
    var response = new HealthResponse(
        Status: "healthy",
        Service: "atlas-rail-etcs-api",
        Version: "3.0.0",
        Runtime: RuntimeInformation.FrameworkDescription,
        EtcsBaseline: "UNISIG SUBSET-026 Baseline 3 R2",
        FleetCount: EtcsPhysicsEngine.GetFleet().Count,
        CorridorStations: EtcsPhysicsEngine.GetCorridorStations().Count,
        TimestampUtc: DateTimeOffset.UtcNow.ToString("O"));

    return Results.Ok(response);
});

app.MapPost("/api/v1/braking-curve", (BrakingCurveRequest request) =>
{
    try
    {
        var result = EtcsPhysicsEngine.ComputeBrakingCurve(request);
        return Results.Ok(result);
    }
    catch (ArgumentException ex)
    {
        return Results.BadRequest(new { error = ex.Message });
    }
});

app.MapPost("/api/v1/corridor-capacity", (CorridorCapacityRequest request) =>
{
    try
    {
        var result = EtcsPhysicsEngine.ComputeCorridorCapacity(request);
        return Results.Ok(result);
    }
    catch (ArgumentException ex)
    {
        return Results.BadRequest(new { error = ex.Message });
    }
});

app.MapPost("/api/v1/recover-timetable", (TimetableRecoveryRequest request) =>
{
    try
    {
        var result = EtcsPhysicsEngine.ComputeTimetableRecovery(request);
        return Results.Ok(result);
    }
    catch (ArgumentException ex)
    {
        return Results.BadRequest(new { error = ex.Message });
    }
});

app.MapPost("/api/v1/export-railml", (RailMlExportRequest request) =>
{
    try
    {
        var result = EtcsPhysicsEngine.ExportRailMl(request);
        return Results.Ok(result);
    }
    catch (ArgumentException ex)
    {
        return Results.BadRequest(new { error = ex.Message });
    }
});

app.Run();

public partial class Program;
