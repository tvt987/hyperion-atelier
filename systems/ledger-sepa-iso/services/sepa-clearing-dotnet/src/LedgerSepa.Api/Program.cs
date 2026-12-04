using System.Globalization;
using System.Text.Json;
using System.Text.Json.Serialization;
using LedgerSepa.Api.Domain;
using LedgerSepa.Api.Models;

var builder = WebApplication.CreateBuilder(args);

builder.Services.ConfigureHttpJsonOptions(options =>
{
    options.SerializerOptions.PropertyNamingPolicy = JsonNamingPolicy.CamelCase;
    options.SerializerOptions.DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull;
});

builder.Services.AddCors(options =>
{
    options.AddDefaultPolicy(policy =>
    {
        policy.AllowAnyOrigin().AllowAnyHeader().AllowAnyMethod();
    });
});

var app = builder.Build();
app.UseCors();

app.MapGet("/api/v1/health", () =>
{
    var response = new HealthResponse(
        Service: "ledger-sepa-iso-clearing",
        Version: "3.0.0",
        Status: "healthy",
        Scheme: "EPC SCT Inst 2025 / ISO 20022 (pacs.008 / pacs.002 / camt.053)",
        TargetSlaMs: SepaClearingEngine.TargetSlaMs,
        HardEpcLimitMs: SepaClearingEngine.HardEpcLimitMs,
        RegisteredEuroBanks: IbanBicValidator.EuroParticipants.Count(p => !p.IsShellEntity),
        TimestampUtc: DateTime.UtcNow.ToString("O", CultureInfo.InvariantCulture)
    );
    return Results.Ok(response);
});

app.MapPost("/api/v1/clear-payment", (ClearPaymentRequest request) =>
{
    if (request is null)
    {
        return Results.BadRequest(new { error = "Payment clearing payload is required." });
    }
    ClearPaymentResponse result = SepaClearingEngine.ClearPayment(request);
    return Results.Ok(result);
});

app.MapPost("/api/v1/screen-aml", (ScreenAmlRequest request) =>
{
    if (request is null || request.Transfers is null)
    {
        return Results.BadRequest(new { error = "Transfers collection is required for AML graph screening." });
    }
    ScreenAmlResponse result = AmlSanctionsEngine.ScreenGraph(request);
    return Results.Ok(result);
});

app.MapPost("/api/v1/net-liquidity", (NetLiquidityRequest request) =>
{
    if (request is null || request.Obligations is null)
    {
        return Results.BadRequest(new { error = "Obligations collection is required for TARGET2/TIPS liquidity netting." });
    }
    NetLiquidityResponse result = LiquidityNettingEngine.SolveMultilateralNetting(request);
    return Results.Ok(result);
});

app.MapPost("/api/v1/export-pacs008", (ExportIsoXmlRequest request) =>
{
    if (request is null || request.Payments is null || request.Payments.Count == 0)
    {
        return Results.BadRequest(new { error = "At least one payment instruction is required to export ISO 20022 XML." });
    }
    ExportIsoXmlResponse result = Iso20022XmlExporter.ExportBundle(request);
    return Results.Ok(result);
});

app.Run();

public partial class Program;
