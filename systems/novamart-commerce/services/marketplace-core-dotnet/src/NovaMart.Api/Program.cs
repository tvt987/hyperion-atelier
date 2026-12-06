using NovaMart.Api.Domain;
using NovaMart.Api.Engines;
using NovaMart.Api.Services;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddSingleton<MarketplaceStore>();
builder.Services.AddSingleton<DisputeResolutionEngine>();

var app = builder.Build();

app.MapGet("/health", (MarketplaceStore store) => Results.Ok(new
{
    status = "ok",
    service = "novamart-marketplace-core",
    version = "3.0.0",
    shops = store.GetShops().Count,
    products = store.GetProducts().Count
}));

app.MapGet("/api/catalog", (MarketplaceStore store) => Results.Ok(new
{
    shops = store.GetShops(),
    products = store.GetProducts(),
    vouchers = VoucherStackingEngine.DefaultVouchers.Values
}));

app.MapPost("/api/cart/quote", (CartQuoteRequest request) =>
{
    var quote = VoucherStackingEngine.CalculateQuote(request);
    return Results.Ok(quote);
});

app.MapPost("/api/flash-sale/reserve", (FlashSaleReserveRequest request, MarketplaceStore store) =>
{
    var result = store.FlashSale.TryReserve(request);
    return result.HttpStatus switch
    {
        200 => Results.Ok(result),
        409 => Results.Conflict(result),
        404 => Results.NotFound(result),
        _ => Results.BadRequest(result)
    };
});

app.MapPost("/api/flash-sale/stress-test", (FlashSaleStressRequest request) =>
{
    var result = FlashSaleConcurrencyEngine.RunIsolatedStressTest(request);
    return Results.Ok(result);
});

app.MapPost("/api/orders/checkout", (CheckoutRequest request, MarketplaceStore store) =>
{
    var (accepted, statusCode, reason, order) = store.Checkout(request);
    if (accepted && order is not null)
    {
        return Results.Ok(order);
    }

    return statusCode == 409
        ? Results.Conflict(new { error = reason })
        : Results.BadRequest(new { error = reason });
});

app.MapPost("/api/seller/restock", (SellerRestockRequest request, MarketplaceStore store) =>
{
    var updated = store.RestockProduct(request);
    return updated is null ? Results.NotFound(new { error = "PRODUCT_NOT_FOUND" }) : Results.Ok(updated);
});

app.MapPost("/api/checkout/validate", (CheckoutPersonalInfo info) =>
{
    var outcome = AuthCheckoutValidator.ValidatePersonalInfo(info);
    return outcome.IsValid ? Results.Ok(outcome) : Results.BadRequest(outcome);
});

app.MapGet("/api/disputes", (DisputeResolutionEngine disputes) => Results.Ok(disputes.ListCases()));

app.MapPost("/api/disputes/open", (OpenDisputeRequest req, DisputeResolutionEngine disputes) =>
    Results.Ok(disputes.OpenDispute(req)));

app.MapPost("/api/disputes/seller-respond", (SellerDisputeActionRequest req, DisputeResolutionEngine disputes) =>
{
    var updated = disputes.SellerRespond(req);
    return updated is null ? Results.NotFound(new { error = "DISPUTE_NOT_FOUND" }) : Results.Ok(updated);
});

app.MapPost("/api/disputes/{disputeId}/arbitrate", (string disputeId, DisputeResolutionEngine disputes) =>
{
    var resolved = disputes.ArbitrateDispute(disputeId);
    return resolved is null ? Results.NotFound(new { error = "DISPUTE_NOT_FOUND" }) : Results.Ok(resolved);
});

app.Run();

public partial class Program;
