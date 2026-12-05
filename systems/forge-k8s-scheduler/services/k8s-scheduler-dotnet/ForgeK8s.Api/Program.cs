using System.Text.Json.Serialization;
using ForgeK8s.Api.Engine;
using ForgeK8s.Api.Models;

var builder = WebApplication.CreateBuilder(args);

builder.Services.ConfigureHttpJsonOptions(options =>
{
    options.SerializerOptions.Converters.Add(new JsonStringEnumConverter());
});

builder.Services.AddSingleton<KubeSchedulerEngine>();
builder.Services.AddSingleton<GangSchedulerEngine>();
builder.Services.AddSingleton<KarpenterConsolidator>();
builder.Services.AddSingleton<PdbDrainEvaluator>();
builder.Services.AddSingleton<K8sManifestExporter>();

builder.Services.AddCors(options =>
{
    options.AddDefaultPolicy(policy =>
        policy.AllowAnyOrigin().AllowAnyHeader().AllowAnyMethod());
});

var app = builder.Build();
app.UseCors();

var api = app.MapGroup("/api/v1");

api.MapGet("/health", () =>
{
    var health = new HealthResponse(
        Service: "forge-k8s-scheduler",
        Version: "3.0.0",
        Status: "healthy",
        Runtime: $".NET {Environment.Version}",
        SchedulerPlugins:
        [
            "NodeResourcesFit(MostAllocated|LeastAllocated)",
            "TaintToleration",
            "TopologySpreadConstraints",
            "NVLinkTopologyFilter",
            "MigSlicePacking(1g.10gb|3g.40gb)",
            "KueueVolcanoGangReservation",
            "KarpenterConsolidator(WhenEmptyOrUnderutilized)"
        ],
        SupportedGpuProfiles: ["H100-80GB (NVLink 4.0 900 GB/s)", "B200-192GB (NVLink 5.0 1800 GB/s)"],
        SupportedMigProfiles: ["None (Full GPU)", "1g.10gb (7 slices/GPU)", "3g.40gb (2 slices/GPU)"],
        Scenarios: GpuClusterTemplates.AvailableScenarios
    );
    return Results.Ok(health);
});

api.MapPost("/schedule-workload", (ScheduleWorkloadRequest? request, KubeSchedulerEngine engine) =>
{
    var payload = request ?? new ScheduleWorkloadRequest(GpuClusterTemplates.DefaultScenarioId);
    if (payload.CustomPods is { Count: > 256 })
    {
        return Results.BadRequest(new { error = "CustomPods cannot exceed 256 pods per scheduling cycle." });
    }
    if (payload.CustomNodes is { Count: > 64 })
    {
        return Results.BadRequest(new { error = "CustomNodes cannot exceed 64 GPU nodes per scheduling cycle." });
    }
    var result = engine.Schedule(payload);
    return Results.Ok(result);
});

api.MapPost("/consolidate-cluster", (ConsolidateClusterRequest? request, KarpenterConsolidator consolidator) =>
{
    var payload = request ?? new ConsolidateClusterRequest(GpuClusterTemplates.DefaultScenarioId);
    if (payload.UnderutilizedGpuThresholdPct is < 5.0 or > 99.0)
    {
        return Results.BadRequest(new { error = "UnderutilizedGpuThresholdPct must be between 5 and 99." });
    }
    var result = consolidator.Consolidate(payload);
    return Results.Ok(result);
});

api.MapPost("/gang-deadlock-compare", (GangDeadlockCompareRequest? request, GangSchedulerEngine gangEngine) =>
{
    var payload = request ?? new GangDeadlockCompareRequest(GpuClusterTemplates.DefaultScenarioId);
    if (payload.AvailableH100Nodes is < 2 or > 8)
    {
        return Results.BadRequest(new { error = "AvailableH100Nodes must be between 2 and 8." });
    }
    var result = gangEngine.Compare(payload);
    return Results.Ok(result);
});

api.MapPost("/export-manifests", (ExportManifestsRequest? request, K8sManifestExporter exporter) =>
{
    var payload = request ?? new ExportManifestsRequest(GpuClusterTemplates.DefaultScenarioId);
    if (payload.MinMember is < 1 or > 16)
    {
        return Results.BadRequest(new { error = "MinMember must be between 1 and 16." });
    }
    if (payload.GpusPerPod is < 1 or > 8)
    {
        return Results.BadRequest(new { error = "GpusPerPod must be between 1 and 8." });
    }
    var result = exporter.Export(payload);
    return Results.Ok(result);
});

api.MapPost("/evaluate-drain-pdb", (EvaluateNodeDrainRequest? request, PdbDrainEvaluator evaluator) =>
{
    if (request is null || string.IsNullOrWhiteSpace(request.TargetNodeId))
    {
        return Results.BadRequest(new { error = "TargetNodeId is required to evaluate PodDisruptionBudget drain safety." });
    }
    var result = evaluator.Evaluate(request);
    return Results.Ok(result);
});

app.Run();

public partial class Program;
