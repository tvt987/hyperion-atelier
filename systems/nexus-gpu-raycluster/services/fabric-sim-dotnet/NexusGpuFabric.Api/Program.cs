using System.Globalization;
using NexusGpuFabric.Api.Engine;
using NexusGpuFabric.Api.Models;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddCors(options =>
{
    options.AddPolicy("FabricCors", policy =>
    {
        policy.WithOrigins(
                "http://localhost:5173",
                "http://127.0.0.1:5173",
                "http://localhost:4173",
                "http://127.0.0.1:4173",
                "http://localhost:4261",
                "http://127.0.0.1:4261",
                "https://tvt987.github.io")
            .WithMethods("GET", "POST", "OPTIONS")
            .WithHeaders("Content-Type", "Accept");
    });
});

var app = builder.Build();

app.UseCors("FabricCors");

app.Use(async (context, next) =>
{
    context.Response.Headers["X-Content-Type-Options"] = "nosniff";
    context.Response.Headers["X-Frame-Options"] = "DENY";
    context.Response.Headers["Referrer-Policy"] = "strict-origin-when-cross-origin";
    await next().ConfigureAwait(false);
});

app.MapGet("/api/v1/health", () =>
{
    var response = new HealthResponse(
        "nexus-gpu-raycluster-fabric-sim",
        "healthy",
        "4.0.0",
        ".NET 10",
        DateTimeOffset.UtcNow.ToString("O", CultureInfo.InvariantCulture),
        FabricSimEngine.InterconnectSpecs.Keys.OrderBy(k => k, StringComparer.Ordinal).ToArray(),
        FabricSimEngine.NvlinkDomainSpecs.Keys.OrderBy(k => k, StringComparer.Ordinal).ToArray());

    return Results.Ok(response);
});

app.MapPost("/api/v1/simulate-allreduce", (AllReduceRequest request) =>
{
    var error = FabricSimEngine.ValidateAllReduce(request);
    if (error is not null)
    {
        return Results.BadRequest(error);
    }

    return Results.Ok(FabricSimEngine.SimulateAllReduce(request));
});

app.MapPost("/api/v1/parallelism-mfu", (ParallelismMfuRequest request) =>
{
    var error = FabricSimEngine.ValidateParallelism(request);
    if (error is not null)
    {
        return Results.BadRequest(error);
    }

    return Results.Ok(FabricSimEngine.SimulateParallelismMfu(request));
});

app.MapPost("/api/v1/straggler-ettr", (StragglerEttrRequest request) =>
{
    var error = FabricSimEngine.ValidateStragglerEttr(request);
    if (error is not null)
    {
        return Results.BadRequest(error);
    }

    return Results.Ok(FabricSimEngine.SimulateStragglerEttr(request));
});

app.MapPost("/api/v1/policy-ab", (PolicyAbRequest request) =>
{
    var error = FabricSimEngine.ValidatePolicyAb(request);
    if (error is not null)
    {
        return Results.BadRequest(error);
    }

    return Results.Ok(FabricSimEngine.SimulatePolicyAbComparison(request));
});

app.MapPost("/api/v1/finops-frontier", (FinOpsFrontierRequest request) =>
{
    var error = FabricSimEngine.ValidateFinOpsFrontier(request);
    if (error is not null)
    {
        return Results.BadRequest(error);
    }

    return Results.Ok(FabricSimEngine.SimulateFinOpsFrontier(request));
});

app.MapPost("/api/v1/step-replay", (StepReplayRequest request) =>
{
    var error = ClusterTopologyEngine.ValidateStepReplay(request);
    if (error is not null)
    {
        return Results.BadRequest(error);
    }

    return Results.Ok(ClusterTopologyEngine.EvaluateStepReplay(request));
});

app.MapPost("/api/v1/export-nccl", (ExportNcclRequest request) =>
{
    var error = FabricSimEngine.ValidateExportNccl(request);
    if (error is not null)
    {
        return Results.BadRequest(error);
    }

    return Results.Ok(FabricSimEngine.ExportNcclManifest(request));
});

app.Run();

public partial class Program;
