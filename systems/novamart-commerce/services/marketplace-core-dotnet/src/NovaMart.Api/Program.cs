using NovaMart.Api.Domain;
using NovaMart.Api.Engines;
using NovaMart.Api.Services;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddSingleton<MarketplaceStore>();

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

app.Run();

public partial class Program;
