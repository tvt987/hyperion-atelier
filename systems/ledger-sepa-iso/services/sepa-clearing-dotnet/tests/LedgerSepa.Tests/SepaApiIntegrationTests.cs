using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Xml.Linq;
using LedgerSepa.Api.Domain;
using LedgerSepa.Api.Models;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace LedgerSepa.Tests;

public sealed class SepaApiIntegrationTests : IClassFixture<WebApplicationFactory<Program>>
{
    private readonly HttpClient _client;
    private static readonly JsonSerializerOptions JsonOpts = new(JsonSerializerDefaults.Web);

    public SepaApiIntegrationTests(WebApplicationFactory<Program> factory)
    {
        _client = factory.CreateClient();
    }

    [Fact]
    public async Task HealthEndpoint_ReturnsHealthyEurosystemMetadata()
    {
        HttpResponseMessage resp = await _client.GetAsync("/api/v1/health");
        Assert.Equal(HttpStatusCode.OK, resp.StatusCode);

        HealthResponse? body = await resp.Content.ReadFromJsonAsync<HealthResponse>(JsonOpts);
        Assert.NotNull(body);
        Assert.Equal("healthy", body.Status);
        Assert.Equal("3.0.0", body.Version);
        Assert.Equal(1800.0, body.TargetSlaMs);
        Assert.Equal(10000.0, body.HardEpcLimitMs);
        Assert.Equal(10, body.RegisteredEuroBanks);
    }

    [Fact]
    public async Task ClearPaymentEndpoint_SettlesValidSctInstUnder1800ms()
    {
        EuroBankParticipant db = IbanBicValidator.EuroParticipants[0];
        EuroBankParticipant bnp = IbanBicValidator.EuroParticipants[2];

        var payload = new ClearPaymentRequest(
            "MSG-API-01", "E2E-API-01",
            "BMW Group Treasury", db.SampleIban, db.Bic,
            "Schneider Electric SE", bnp.SampleIban, bnp.Bic,
            58_400.00m
        );

        HttpResponseMessage resp = await _client.PostAsJsonAsync("/api/v1/clear-payment", payload);
        Assert.Equal(HttpStatusCode.OK, resp.StatusCode);

        ClearPaymentResponse? body = await resp.Content.ReadFromJsonAsync<ClearPaymentResponse>(JsonOpts);
        Assert.NotNull(body);
        Assert.Equal("ACSC", body.Pacs002Status);
        Assert.True(body.MeetsTargetSla);
        Assert.True(body.DebtorIbanCheck.IsValid);
        Assert.True(body.CreditorIbanCheck.IsValid);
        Assert.Equal(5, body.LatencyWaterfall.Count);
    }

    [Fact]
    public async Task ClearPaymentEndpoint_RejectsCorruptIbanWithAc01()
    {
        EuroBankParticipant bnp = IbanBicValidator.EuroParticipants[2];
        var payload = new ClearPaymentRequest(
            null, null,
            "Invalid Client", "DE00500700100175526300", "DEUTDEFFXXX",
            "BNP Client", bnp.SampleIban, bnp.Bic,
            2_500.00m
        );

        HttpResponseMessage resp = await _client.PostAsJsonAsync("/api/v1/clear-payment", payload);
        Assert.Equal(HttpStatusCode.OK, resp.StatusCode);

        ClearPaymentResponse? body = await resp.Content.ReadFromJsonAsync<ClearPaymentResponse>(JsonOpts);
        Assert.NotNull(body);
        Assert.Equal("RJCT", body.Pacs002Status);
        Assert.Equal("AC01", body.IsoReasonCode);
    }

    [Fact]
    public async Task ClearPaymentEndpoint_RejectsSanctionedCounterpartyWithRr04()
    {
        EuroBankParticipant db = IbanBicValidator.EuroParticipants[0];
        EuroBankParticipant shl = IbanBicValidator.EuroParticipants[10];

        var payload = new ClearPaymentRequest(
            null, null,
            "Siemens AG", db.SampleIban, db.Bic,
            "Nordic Shell Syndicat GmbH", shl.SampleIban, shl.Bic,
            19_500.00m
        );

        HttpResponseMessage resp = await _client.PostAsJsonAsync("/api/v1/clear-payment", payload);
        Assert.Equal(HttpStatusCode.OK, resp.StatusCode);

        ClearPaymentResponse? body = await resp.Content.ReadFromJsonAsync<ClearPaymentResponse>(JsonOpts);
        Assert.NotNull(body);
        Assert.Equal("RJCT", body.Pacs002Status);
        Assert.Equal("RR04", body.IsoReasonCode);
        Assert.Equal("QUARANTINED", body.AmlTier);
    }

    [Fact]
    public async Task ClearPaymentEndpoint_RejectsOverLimitWithAm02()
    {
        EuroBankParticipant db = IbanBicValidator.EuroParticipants[0];
        EuroBankParticipant ing = IbanBicValidator.EuroParticipants[4];

        var payload = new ClearPaymentRequest(
            null, null,
            "SAP SE", db.SampleIban, db.Bic,
            "ASML NV", ing.SampleIban, ing.Bic,
            100_000.01m
        );

        HttpResponseMessage resp = await _client.PostAsJsonAsync("/api/v1/clear-payment", payload);
        ClearPaymentResponse? body = await resp.Content.ReadFromJsonAsync<ClearPaymentResponse>(JsonOpts);
        Assert.NotNull(body);
        Assert.Equal("RJCT", body.Pacs002Status);
        Assert.Equal("AM02", body.IsoReasonCode);
    }

    [Fact]
    public async Task ClearPaymentEndpoint_RejectsBadBicWithRc01()
    {
        EuroBankParticipant db = IbanBicValidator.EuroParticipants[0];
        EuroBankParticipant ing = IbanBicValidator.EuroParticipants[4];

        var payload = new ClearPaymentRequest(
            null, null,
            "SAP SE", db.SampleIban, "BAD12",
            "ASML NV", ing.SampleIban, ing.Bic,
            5_000.00m
        );

        HttpResponseMessage resp = await _client.PostAsJsonAsync("/api/v1/clear-payment", payload);
        ClearPaymentResponse? body = await resp.Content.ReadFromJsonAsync<ClearPaymentResponse>(JsonOpts);
        Assert.NotNull(body);
        Assert.Equal("RJCT", body.Pacs002Status);
        Assert.Equal("RC01", body.IsoReasonCode);
    }

    [Fact]
    public async Task ScreenAmlEndpoint_QuarantinesCombinedLayeringAndSanctionsRing()
    {
        string a = IbanBicValidator.EuroParticipants[10].SampleIban;
        string b = IbanBicValidator.EuroParticipants[11].SampleIban;
        string c = IbanBicValidator.EuroParticipants[12].SampleIban;

        var req = new ScreenAmlRequest(
        [
            new GraphTransferEdge("T1", a, "SHLALULLXXX", "Vektr Ofshore Holdings", b, "SHLBNL2AXXX", "Nordic Transit", 32_000m, 0),
            new GraphTransferEdge("T2", b, "SHLBNL2AXXX", "Nordic Transit", c, "SHLCIE2DXXX", "Kaspian Conduit", 31_500m, 15),
            new GraphTransferEdge("T3", c, "SHLCIE2DXXX", "Kaspian Conduit", a, "SHLALULLXXX", "Vektr Ofshore Holdings", 30_900m, 34)
        ]);

        HttpResponseMessage resp = await _client.PostAsJsonAsync("/api/v1/screen-aml", req);
        Assert.Equal(HttpStatusCode.OK, resp.StatusCode);

        ScreenAmlResponse? body = await resp.Content.ReadFromJsonAsync<ScreenAmlResponse>(JsonOpts);
        Assert.NotNull(body);
        Assert.Equal("QUARANTINED", body.RiskTier);
        Assert.True(body.QuarantineActivated);
        Assert.NotEmpty(body.SanctionsHits);
        Assert.Single(body.LayeringCycles);
        Assert.Equal(3, body.QuarantinedTxIds.Count);
    }

    [Fact]
    public async Task ScreenAmlEndpoint_DetectsSmurfingOverHttp()
    {
        string target = IbanBicValidator.EuroParticipants[11].SampleIban;
        var req = new ScreenAmlRequest(
        [
            new GraphTransferEdge("S1", IbanBicValidator.EuroParticipants[0].SampleIban, "DEUTDEFFXXX", "Sender 1", target, "SHLBNL2AXXX", "Structuring Hub", 9_700m, 10),
            new GraphTransferEdge("S2", IbanBicValidator.EuroParticipants[2].SampleIban, "BNPAFRPPXXX", "Sender 2", target, "SHLBNL2AXXX", "Structuring Hub", 9_500m, 40),
            new GraphTransferEdge("S3", IbanBicValidator.EuroParticipants[4].SampleIban, "INGBNL2AXXX", "Sender 3", target, "SHLBNL2AXXX", "Structuring Hub", 9_850m, 75)
        ]);

        HttpResponseMessage resp = await _client.PostAsJsonAsync("/api/v1/screen-aml", req);
        ScreenAmlResponse? body = await resp.Content.ReadFromJsonAsync<ScreenAmlResponse>(JsonOpts);
        Assert.NotNull(body);
        Assert.Single(body.SmurfingBursts);
        Assert.True(body.QuarantineActivated);
    }

    [Fact]
    public async Task ScreenAmlEndpoint_RespectsAutoQuarantineFalse()
    {
        string target = IbanBicValidator.EuroParticipants[11].SampleIban;
        var req = new ScreenAmlRequest(
        [
            new GraphTransferEdge("S1", IbanBicValidator.EuroParticipants[0].SampleIban, "DEUTDEFFXXX", "Sender 1", target, "SHLBNL2AXXX", "Structuring Hub", 9_700m, 10),
            new GraphTransferEdge("S2", IbanBicValidator.EuroParticipants[2].SampleIban, "BNPAFRPPXXX", "Sender 2", target, "SHLBNL2AXXX", "Structuring Hub", 9_500m, 40),
            new GraphTransferEdge("S3", IbanBicValidator.EuroParticipants[4].SampleIban, "INGBNL2AXXX", "Sender 3", target, "SHLBNL2AXXX", "Structuring Hub", 9_850m, 75)
        ], AutoQuarantine: false);

        HttpResponseMessage resp = await _client.PostAsJsonAsync("/api/v1/screen-aml", req);
        ScreenAmlResponse? body = await resp.Content.ReadFromJsonAsync<ScreenAmlResponse>(JsonOpts);
        Assert.NotNull(body);
        Assert.Single(body.SmurfingBursts);
        Assert.False(body.QuarantineActivated);
        Assert.Empty(body.QuarantinedTxIds);
    }

    [Fact]
    public async Task NetLiquidityEndpoint_ComputesMultilateralSavingsAndZeroSumInvariant()
    {
        var req = new NetLiquidityRequest(
        [
            new NettingObligation("N1", "DEUTDEFFXXX", "BNPAFRPPXXX", 50_000_000m),
            new NettingObligation("N2", "BNPAFRPPXXX", "INGBNL2AXXX", 46_000_000m),
            new NettingObligation("N3", "INGBNL2AXXX", "BSCHESMMXXX", 42_000_000m),
            new NettingObligation("N4", "BSCHESMMXXX", "DEUTDEFFXXX", 44_000_000m),
            new NettingObligation("N5", "DEUTDEFFXXX", "INGBNL2AXXX", 15_000_000m),
            new NettingObligation("N6", "BNPAFRPPXXX", "BSCHESMMXXX", 12_000_000m)
        ]);

        HttpResponseMessage resp = await _client.PostAsJsonAsync("/api/v1/net-liquidity", req);
        Assert.Equal(HttpStatusCode.OK, resp.StatusCode);

        NetLiquidityResponse? body = await resp.Content.ReadFromJsonAsync<NetLiquidityResponse>(JsonOpts);
        Assert.NotNull(body);
        Assert.True(body.ZeroSumVerified);
        Assert.Equal(209_000_000m, body.GrossLiquidityRequiredEur);
        Assert.True(body.MultilateralSavingsPct >= 62.0);
        Assert.Equal(4, body.ActiveBankCount);
    }

    [Fact]
    public async Task ExportPacs008Endpoint_ReturnsParseableIso20022XmlAndCamt053()
    {
        EuroBankParticipant db = IbanBicValidator.EuroParticipants[0];
        EuroBankParticipant bnp = IbanBicValidator.EuroParticipants[2];

        var req = new ExportIsoXmlRequest(
            "MSG-EXP-77", "STMT-EXP-77", db.Bic, db.SampleIban, 10_000_000m,
            [
                new ClearPaymentRequest(null, "E2E-EXP-1", "Deutsche Treasury", db.SampleIban, db.Bic, "Paris Energy SA", bnp.SampleIban, bnp.Bic, 75_000m)
            ]
        );

        HttpResponseMessage resp = await _client.PostAsJsonAsync("/api/v1/export-pacs008", req);
        Assert.Equal(HttpStatusCode.OK, resp.StatusCode);

        ExportIsoXmlResponse? body = await resp.Content.ReadFromJsonAsync<ExportIsoXmlResponse>(JsonOpts);
        Assert.NotNull(body);
        Assert.Equal("MSG-EXP-77", body.Pacs008MessageId);
        Assert.Equal(75_000m, body.ControlSumEur);
        Assert.Equal(9_925_000m, body.ClosingBalanceEur);

        XDocument pacs = XDocument.Parse(body.Pacs008Xml);
        XDocument camt = XDocument.Parse(body.Camt053Xml);
        Assert.NotNull(pacs.Root);
        Assert.NotNull(camt.Root);
    }

    [Fact]
    public async Task ExportPacs008Endpoint_ReturnsBadRequestOnEmptyPayments()
    {
        EuroBankParticipant db = IbanBicValidator.EuroParticipants[0];
        var req = new ExportIsoXmlRequest("M1", "S1", db.Bic, db.SampleIban, 1000m, []);

        HttpResponseMessage resp = await _client.PostAsJsonAsync("/api/v1/export-pacs008", req);
        Assert.Equal(HttpStatusCode.BadRequest, resp.StatusCode);
    }

    [Theory]
    [InlineData("DEUTDEFFXXX", "COBADEFFXXX", 12_450.25)]
    [InlineData("BNPAFRPPXXX", "SOGEFRPPXXX", 49_999.99)]
    [InlineData("INGBNL2AXXX", "ABNANL2AXXX", 85_000.00)]
    [InlineData("BBVAESMMXXX", "BSCHESMMXXX", 3_210.50)]
    [InlineData("BCITITMMXXX", "UNCRITMMXXX", 99_500.00)]
    public async Task ClearPaymentEndpoint_AllTier1EuroCorridorsClearUnderSla(string fromBic, string toBic, double amount)
    {
        EuroBankParticipant from = IbanBicValidator.LookupBank(fromBic)!;
        EuroBankParticipant to = IbanBicValidator.LookupBank(toBic)!;

        var req = new ClearPaymentRequest(
            null, null,
            $"{from.City} Industrial AG", from.SampleIban, from.Bic,
            $"{to.City} Logistics SA", to.SampleIban, to.Bic,
            (decimal)amount
        );

        HttpResponseMessage resp = await _client.PostAsJsonAsync("/api/v1/clear-payment", req);
        ClearPaymentResponse? body = await resp.Content.ReadFromJsonAsync<ClearPaymentResponse>(JsonOpts);

        Assert.NotNull(body);
        Assert.Equal("ACSC", body.Pacs002Status);
        Assert.True(body.MeetsTargetSla);
        Assert.True(body.TotalLatencyMs < 1800.0);
    }
}
