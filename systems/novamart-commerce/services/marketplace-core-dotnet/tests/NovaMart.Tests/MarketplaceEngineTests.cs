using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using NovaMart.Api.Domain;
using NovaMart.Api.Engines;
using NovaMart.Api.Services;
using Xunit;

namespace NovaMart.Tests;

public sealed class MarketplaceEngineTests : IClassFixture<WebApplicationFactory<Program>>
{
    private readonly WebApplicationFactory<Program> _factory;

    public MarketplaceEngineTests(WebApplicationFactory<Program> factory)
    {
        _factory = factory;
    }

    private static string ResolveGoldenVectorsPath()
    {
        var dir = new DirectoryInfo(AppContext.BaseDirectory);
        while (dir is not null)
        {
            var candidate = Path.Combine(dir.FullName, "tests", "golden_vectors.json");
            if (File.Exists(candidate)) return candidate;
            dir = dir.Parent;
        }
        throw new FileNotFoundException("Could not locate tests/golden_vectors.json upward from BaseDirectory.");
    }

    [Fact]
    public void GoldenVectors_MatchDotNetVoucherStackingAndVietQrExactly()
    {
        var root = ResolveGoldenVectorsPath();
        Assert.True(File.Exists(root), $"Missing golden vectors at {root}");

        using var doc = JsonDocument.Parse(File.ReadAllText(root));
        foreach (var vec in doc.RootElement.GetProperty("voucherStackingVectors").EnumerateArray())
        {
            var lines = vec.GetProperty("lines").EnumerateArray().Select(l => new CartLineRequest(
                l.GetProperty("shopId").GetString()!,
                l.GetProperty("productId").GetString()!,
                l.GetProperty("unitPriceVnd").GetInt64(),
                l.GetProperty("quantity").GetInt32(),
                l.GetProperty("shippingFeeVnd").GetInt64())).ToList();

            var shopVouchers = new Dictionary<string, string>(StringComparer.Ordinal);
            foreach (var prop in vec.GetProperty("shopVoucherIds").EnumerateObject())
            {
                shopVouchers[prop.Name] = prop.Value.GetString()!;
            }

            var req = new CartQuoteRequest(
                lines,
                shopVouchers,
                vec.GetProperty("platformVoucherId").GetString(),
                vec.GetProperty("freeshipVoucherId").GetString(),
                vec.GetProperty("useNovaXu").GetBoolean(),
                vec.GetProperty("availableNovaXu").GetInt64());

            var actual = VoucherStackingEngine.CalculateQuote(req);
            var exp = vec.GetProperty("expected");

            Assert.Equal(exp.GetProperty("merchandiseSubtotalVnd").GetInt64(), actual.MerchandiseSubtotalVnd);
            Assert.Equal(exp.GetProperty("shippingSubtotalVnd").GetInt64(), actual.ShippingSubtotalVnd);
            Assert.Equal(exp.GetProperty("shopDiscountVnd").GetInt64(), actual.ShopDiscountVnd);
            Assert.Equal(exp.GetProperty("platformDiscountVnd").GetInt64(), actual.PlatformDiscountVnd);
            Assert.Equal(exp.GetProperty("freeshipDiscountVnd").GetInt64(), actual.FreeshipDiscountVnd);
            Assert.Equal(exp.GetProperty("novaXuDiscountVnd").GetInt64(), actual.NovaXuDiscountVnd);
            Assert.Equal(exp.GetProperty("grandTotalVnd").GetInt64(), actual.GrandTotalVnd);
        }

        var qrVec = doc.RootElement.GetProperty("vietQrVector");
        var payload = VoucherStackingEngine.BuildVietQrPayload(
            qrVec.GetProperty("bankBin").GetString()!,
            qrVec.GetProperty("accountNo").GetString()!,
            qrVec.GetProperty("amountVnd").GetInt64(),
            qrVec.GetProperty("orderCode").GetString()!);

        Assert.StartsWith(qrVec.GetProperty("expectedPrefix").GetString()!, payload, StringComparison.Ordinal);
        Assert.Contains(qrVec.GetProperty("expectedCrcHex").GetString()!, payload, StringComparison.Ordinal);
        var bodyWithoutCrc = payload[..^4];
        var crcHex = payload[^4..];
        Assert.Equal(VoucherStackingEngine.ComputeCrc16Ccitt(bodyWithoutCrc).ToString("X4", System.Globalization.CultureInfo.InvariantCulture), crcHex);
    }

    [Fact]
    public void FlashSaleConcurrency_ZeroOversellUnder250ConcurrentThreads()
    {
        var result = FlashSaleConcurrencyEngine.RunIsolatedStressTest(
            new FlashSaleStressRequest("novapods-anc", 250, 15, 0.25));

        Assert.True(result.ZeroOversellVerified);
        Assert.Equal(15, result.AcceptedOrders);
        Assert.Equal(0, result.FinalRemainingQuota);
        Assert.Equal(250, result.AcceptedOrders + result.RejectedConflict409 + result.RejectedDuplicateKey409);
        Assert.True(result.RejectedDuplicateKey409 > 0);
        Assert.True(result.ThroughputRps >= 5000.0);
    }

    [Fact]
    public void FlashSale_RejectsStaleRowVersionAndDuplicateIdempotencyWith409()
    {
        var engine = new FlashSaleConcurrencyEngine();
        engine.UpsertSlot("sku-1", 5, 0, 1);

        var ok = engine.TryReserve(new FlashSaleReserveRequest("sku-1", 1, "key-A", 1));
        Assert.True(ok.Accepted);
        Assert.Equal(200, ok.HttpStatus);
        Assert.Equal(2, ok.NewRowVersion);

        var stale = engine.TryReserve(new FlashSaleReserveRequest("sku-1", 1, "key-B", 1));
        Assert.False(stale.Accepted);
        Assert.Equal(409, stale.HttpStatus);
        Assert.Equal("STALE_ROW_VERSION", stale.ReasonCode);

        var dup = engine.TryReserve(new FlashSaleReserveRequest("sku-1", 1, "key-A", 2));
        Assert.False(dup.Accepted);
        Assert.Equal(409, dup.HttpStatus);
        Assert.Equal("DUPLICATE_IDEMPOTENCY_KEY", dup.ReasonCode);
    }

    [Fact]
    public void Checkout_SplitsMultiShopOrderAndBlocksDoubleSubmit409()
    {
        var store = new MarketplaceStore();
        var req = new CheckoutRequest(
            "checkout-idem-001",
            "Trương Văn Tình",
            "TP.HCM",
            "VIETQR",
            new CartQuoteRequest(
                [
                    new("shop-audio", "novapods-anc", 2_190_000, 1, 30_000),
                    new("shop-sport", "aerostride-carbon", 1_690_000, 1, 35_000),
                ],
                new Dictionary<string, string> { ["shop-audio"] = "SHOP-AUDIO-120K" },
                "NOVA-MEGA-10PCT",
                "FREESHIP-MAX-50K",
                true,
                40_000));

        var first = store.Checkout(req);
        Assert.True(first.Accepted);
        Assert.NotNull(first.Order);
        Assert.Equal(2, first.Order!.SubOrders.Count);
        Assert.Equal(first.Order.GrandTotalVnd, first.Order.SubOrders.Sum(s => s.PayableVnd));
        Assert.StartsWith("000201010212", first.Order.VietQrPayload, StringComparison.Ordinal);

        var second = store.Checkout(req);
        Assert.False(second.Accepted);
        Assert.Equal(409, second.StatusCode);
        Assert.Equal("DUPLICATE_CHECKOUT_KEY", second.Reason);
    }

    [Fact]
    public void SellerRestock_UpdatesStockAndFlashQuotaAtomically()
    {
        var store = new MarketplaceStore();
        var updated = store.RestockProduct(new SellerRestockRequest("novapods-anc", 40, 140));
        Assert.NotNull(updated);
        Assert.Equal(104, updated!.Stock);
        Assert.Equal(140, updated.FlashSaleQuota);
        Assert.Equal(2, updated.RowVersion);
    }

    [Fact]
    public async Task ApiEndpoints_HealthCatalogQuoteAndStressReturnExpectedStatus()
    {
        using var client = _factory.CreateClient();

        var health = await client.GetAsync("/health");
        Assert.Equal(HttpStatusCode.OK, health.StatusCode);

        var catalog = await client.GetAsync("/api/catalog");
        Assert.Equal(HttpStatusCode.OK, catalog.StatusCode);

        var stressRes = await client.PostAsJsonAsync(
            "/api/flash-sale/stress-test",
            new FlashSaleStressRequest("novapods-anc", 120, 10, 0.2));
        Assert.Equal(HttpStatusCode.OK, stressRes.StatusCode);
        var stressBody = await stressRes.Content.ReadFromJsonAsync<FlashSaleStressResponse>();
        Assert.NotNull(stressBody);
        Assert.True(stressBody!.ZeroOversellVerified);
        Assert.Equal(10, stressBody.AcceptedOrders);

        var badReserve = await client.PostAsJsonAsync(
            "/api/flash-sale/reserve",
            new FlashSaleReserveRequest("novapods-anc", 1, "api-test-key", 999));
        Assert.Equal(HttpStatusCode.Conflict, badReserve.StatusCode);
    }

    [Fact]
    public void CheckoutPersonalInfoValidation_EnforcesVnPhoneEmailAddressVatAndLuhn()
    {
        var valid = AuthCheckoutValidator.ValidatePersonalInfo(new CheckoutPersonalInfo(
            "Trương Văn Tình",
            "0931467024",
            "tinhkun102@gmail.com",
            "TP. Hồ Chí Minh",
            "Quận 1",
            "123 Lê Lợi, Bến Nghé",
            true,
            "Công Ty TNHH TVT Studio",
            "0316889921",
            "CARD",
            "4532015112830366"));
        Assert.True(valid.IsValid);
        Assert.Empty(valid.Errors);

        var invalid = AuthCheckoutValidator.ValidatePersonalInfo(new CheckoutPersonalInfo(
            "A",
            "12345",
            "bad-email",
            "",
            "",
            "12",
            true,
            "",
            "999",
            "CARD",
            "4111111111111112"));
        Assert.False(invalid.IsValid);
        Assert.Contains("INVALID_VN_PHONE", invalid.Errors);
        Assert.Contains("INVALID_EMAIL", invalid.Errors);
        Assert.Contains("INVALID_VN_TAX_CODE", invalid.Errors);
        Assert.Contains("INVALID_CARD_LUHN", invalid.Errors);
    }

    [Fact]
    public void DisputeResolution_EscrowInvariantsFullRefundAndEvidenceArbitration()
    {
        var engine = new DisputeResolutionEngine();
        var opened = engine.OpenDispute(new OpenDisputeRequest(
            "NM2612061001-S1",
            "shop-audio",
            "buyer@novamart.vn",
            2_190_000,
            DisputeReason.DamagedItem,
            "Hộp bị móp, tai nghe bên trái mất chống ồn",
            HasUnboxVideo: true,
            HasCarrierWeightMismatch: true,
            RequestedRefundVnd: 2_190_000));
        Assert.Equal(EscrowStatus.DisputeOpened, opened.Status);

        var escalated = engine.SellerRespond(new SellerDisputeActionRequest(
            opened.DisputeId,
            "ESCALATE_ARBITER",
            null,
            ProvidedPackingCctv: false,
            "Shop kiểm tra kỹ trước khi gửi"));
        Assert.NotNull(escalated);
        Assert.Equal(EscrowStatus.EscalatedToArbiter, escalated!.Status);

        var verdict = engine.ArbitrateDispute(opened.DisputeId);
        Assert.NotNull(verdict);
        Assert.Equal(EscrowStatus.RefundedFull, verdict!.Status);
        Assert.Equal(2_190_000, verdict.FinalBuyerRefundVnd);
        Assert.Equal(0, verdict.FinalSellerPayoutVnd);
        Assert.Equal(verdict.EscrowAmountVnd, verdict.FinalBuyerRefundVnd + verdict.FinalSellerPayoutVnd);
        Assert.Equal(3, verdict.AuditTrail.Count);
    }

    [Fact]
    public void DisputeResolution_SellerCctvWithoutBuyerVideoReleasesEscrowToSeller()
    {
        var engine = new DisputeResolutionEngine();
        var opened = engine.OpenDispute(new OpenDisputeRequest(
            "NM2612061002-S1",
            "shop-sport",
            "buyer@novamart.vn",
            1_690_000,
            DisputeReason.NotAsDescribed3D,
            "Không thích màu",
            HasUnboxVideo: false,
            HasCarrierWeightMismatch: false,
            RequestedRefundVnd: 1_690_000));

        engine.SellerRespond(new SellerDisputeActionRequest(
            opened.DisputeId, "ESCALATE_ARBITER", null, ProvidedPackingCctv: true, "Có CCTV đóng gói nguyên seal + đúng SKU"));

        var verdict = engine.ArbitrateDispute(opened.DisputeId)!;
        Assert.Equal(EscrowStatus.ReleasedToSeller, verdict.Status);
        Assert.Equal(0, verdict.FinalBuyerRefundVnd);
        Assert.Equal(1_690_000, verdict.FinalSellerPayoutVnd);
    }
}
