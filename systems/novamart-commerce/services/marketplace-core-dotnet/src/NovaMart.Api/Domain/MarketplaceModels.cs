namespace NovaMart.Api.Domain;

public enum VoucherLayer
{
    Shop = 0,
    Platform = 1,
    Freeship = 2
}

public enum DiscountKind
{
    FixedVnd = 0,
    PercentCapped = 1
}

public sealed record VoucherDefinition(
    string Code,
    VoucherLayer Layer,
    string? ShopId,
    DiscountKind Kind,
    long Value,
    long MaxDiscountVnd,
    long MinSpendVnd,
    bool SingleUseOnly = true);

public sealed record CartLineRequest(
    string ShopId,
    string ProductId,
    long UnitPriceVnd,
    int Quantity,
    long ShippingFeeVnd);

public sealed record CartQuoteRequest(
    IReadOnlyList<CartLineRequest> Lines,
    IReadOnlyDictionary<string, string>? ShopVoucherIds,
    string? PlatformVoucherId,
    string? FreeshipVoucherId,
    bool UseNovaXu,
    long AvailableNovaXu);

public sealed record ShopQuoteBreakdown(
    string ShopId,
    long MerchandiseSubtotalVnd,
    long ShippingFeeVnd,
    long ShopDiscountVnd,
    string? AppliedShopVoucher);

public sealed record CartQuoteResponse(
    long MerchandiseSubtotalVnd,
    long ShippingSubtotalVnd,
    long ShopDiscountVnd,
    long PlatformDiscountVnd,
    long FreeshipDiscountVnd,
    long NovaXuDiscountVnd,
    long GrandTotalVnd,
    IReadOnlyList<ShopQuoteBreakdown> Shops);

public sealed record ShopRecord(
    string Id,
    string Name,
    string City,
    bool IsMall,
    double Rating,
    int FollowersCount);

public sealed record ProductRecord(
    string Id,
    string ShopId,
    string Name,
    string Category,
    long PriceVnd,
    long OriginalPriceVnd,
    int Stock,
    int SoldCount,
    bool IsFlashSale,
    int FlashSaleQuota,
    int FlashSaleSold,
    long RowVersion);

public sealed record FlashSaleReserveRequest(
    string ProductId,
    int Quantity,
    string IdempotencyKey,
    long? ExpectedRowVersion = null);

public sealed record FlashSaleReserveResult(
    bool Accepted,
    int HttpStatus,
    string ReasonCode,
    string ProductId,
    int RemainingQuota,
    long NewRowVersion);

public sealed record FlashSaleStressRequest(
    string ProductId,
    int ConcurrentBuyers,
    int QuotaOverride,
    double DuplicateRatio);

public sealed record FlashSaleStressResponse(
    string ProductId,
    int Quota,
    int AttemptedRequests,
    int AcceptedOrders,
    int RejectedConflict409,
    int RejectedDuplicateKey409,
    int FinalRemainingQuota,
    bool ZeroOversellVerified,
    double SimulatedP50Ms,
    double SimulatedP99Ms,
    double ThroughputRps);

public sealed record CheckoutRequest(
    string IdempotencyKey,
    string CustomerName,
    string City,
    string PaymentMethod,
    CartQuoteRequest Cart);

public sealed record SubOrderRecord(
    string SubOrderId,
    string ShopId,
    long PayableVnd,
    string TrackingCode,
    string Status);

public sealed record CheckoutResponse(
    string OrderGroupId,
    long GrandTotalVnd,
    string PaymentMethod,
    string VietQrPayload,
    IReadOnlyList<SubOrderRecord> SubOrders);

public sealed record SellerRestockRequest(
    string ProductId,
    int AddStock,
    int? NewFlashSaleQuota);
