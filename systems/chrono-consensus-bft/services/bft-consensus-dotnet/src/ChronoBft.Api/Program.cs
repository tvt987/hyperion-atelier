using ChronoBft.Api.Engine;
using ChronoBft.Api.Models;

WebApplicationBuilder builder = WebApplication.CreateBuilder(args);

builder.Services.AddSingleton<BftConsensusEngine>();
builder.Services.AddSingleton<PartitionAnalyzer>();
builder.Services.AddSingleton<EvidenceExporter>();
builder.Services.AddSingleton<HybridLogicalClock>();

builder.Services.AddCors(options =>
{
    options.AddPolicy("ChronoBftCors", policy =>
    {
        policy
            .WithOrigins(
                "http://localhost:5173",
                "http://127.0.0.1:5173",
                "http://localhost:4173",
                "https://tvt987.github.io"
            )
            .AllowAnyHeader()
            .AllowAnyMethod();
    });
});

WebApplication app = builder.Build();

app.UseCors("ChronoBftCors");

app.MapGet("/api/v1/health", () => Results.Ok(new HealthResponse(
    Status: "healthy",
    Service: "chrono-consensus-bft",
    Version: "3.0.0",
    Protocol: "HotStuff-3Chain / Tendermint-BFT / HLC",
    Invariant: "n >= 3f + 1",
    QuorumRule: "QC >= 2f + 1 && stake > 2/3",
    TimestampUtc: DateTimeOffset.UtcNow.ToString("O")
)));

app.MapPost("/api/v1/run-round", (RunRoundRequest request, BftConsensusEngine engine) =>
{
    try
    {
        RoundExecutionResult result = engine.RunRound(request);
        return Results.Ok(result);
    }
    catch (ArgumentException ex)
    {
        return Results.BadRequest(new { error = ex.Message });
    }
});

app.MapPost("/api/v1/inject-byzantine", (InjectByzantineRequest request, BftConsensusEngine engine) =>
{
    try
    {
        ByzantineInjectionResult result = engine.InjectByzantine(request);
        return Results.Ok(result);
    }
    catch (ArgumentException ex)
    {
        return Results.BadRequest(new { error = ex.Message });
    }
});

app.MapPost("/api/v1/partition-matrix", (PartitionMatrixRequest request, PartitionAnalyzer analyzer) =>
{
    try
    {
        PartitionMatrixResult result = analyzer.Analyze(request);
        return Results.Ok(result);
    }
    catch (ArgumentException ex)
    {
        return Results.BadRequest(new { error = ex.Message });
    }
});

app.MapPost("/api/v1/export-evidence", (ExportEvidenceRequest request, EvidenceExporter exporter) =>
{
    try
    {
        EvidenceExportBundle result = exporter.Export(request);
        return Results.Ok(result);
    }
    catch (ArgumentException ex)
    {
        return Results.BadRequest(new { error = ex.Message });
    }
});

app.MapPost("/api/v1/hlc-merge", (HlcMergeRequest request, HybridLogicalClock hlc) =>
{
    try
    {
        HlcMergeResult result = hlc.MergeRemote(request);
        return Results.Ok(result);
    }
    catch (ArgumentException ex)
    {
        return Results.BadRequest(new { error = ex.Message });
    }
});

app.Run();

public partial class Program;
