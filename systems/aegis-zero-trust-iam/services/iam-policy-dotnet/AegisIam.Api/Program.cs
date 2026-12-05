using AegisIam.Api.Engine;
using AegisIam.Api.Models;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddSingleton<ZanzibarRebacEngine>();
builder.Services.AddSingleton<SpiffeAuthEngine>();
builder.Services.AddSingleton<BreachGraphEngine>();
builder.Services.AddSingleton<PolicyExporter>();
builder.Services.AddSingleton<PolicyPrecedenceEngine>();

var app = builder.Build();

app.MapGet("/api/v1/health", () => Results.Ok(new HealthResponse(
    Service: "aegis-zero-trust-iam",
    Version: "3.0.0",
    Status: "healthy",
    Architecture: "Zanzibar ReBAC + SPIFFE/SPIRE mTLS + FIDO2 Passkey + Attack-Graph BFS",
    TotalTopologyNodes: EnterpriseTopology.Nodes.Count,
    InfrastructureAssetCount: EnterpriseTopology.InfrastructureAssetCount,
    CrownJewelCount: EnterpriseTopology.CrownJewelCount,
    DefaultRebacTupleCount: EnterpriseTopology.DefaultTuples.Count,
    Endpoints:
    [
        "GET /api/v1/health",
        "POST /api/v1/check-rebac",
        "POST /api/v1/simulate-breach",
        "POST /api/v1/svid-rotation",
        "POST /api/v1/export-policy",
        "POST /api/v1/evaluate-policy",
        "POST /api/v1/verify-svid-chain",
    ])));

app.MapPost("/api/v1/check-rebac", (RebacCheckRequest request, ZanzibarRebacEngine engine) =>
{
    var response = engine.Check(request);
    return Results.Ok(response);
});

app.MapPost("/api/v1/simulate-breach", (BreachSimulationRequest request, BreachGraphEngine engine) =>
{
    var response = engine.Simulate(request);
    return Results.Ok(response);
});

app.MapPost("/api/v1/svid-rotation", (SvidRotationRequest request, SpiffeAuthEngine engine) =>
{
    var response = engine.EvaluateRotation(request);
    return Results.Ok(response);
});

app.MapPost("/api/v1/export-policy", (PolicyExportRequest request, PolicyExporter exporter) =>
{
    var response = exporter.Export(request);
    return Results.Ok(response);
});

app.MapPost("/api/v1/evaluate-policy", (PolicyEvaluationRequest request, PolicyPrecedenceEngine engine) =>
{
    var response = engine.Evaluate(request);
    return Results.Ok(response);
});

app.MapPost("/api/v1/verify-svid-chain", (SvidChainVerificationRequest request, SpiffeAuthEngine engine) =>
{
    var response = engine.VerifySvidChain(request);
    return Results.Ok(response);
});

app.Run();

public partial class Program;
