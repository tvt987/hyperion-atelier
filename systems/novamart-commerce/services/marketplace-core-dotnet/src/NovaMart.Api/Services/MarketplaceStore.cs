using System.Collections.Concurrent;
using System.Globalization;
using NovaMart.Api.Domain;
using NovaMart.Api.Engines;

namespace NovaMart.Api.Services;

public sealed class MarketplaceStore
{
    private readonly object _orderLock = new();
    private readonly Dictionary<string, ShopRecord> _shops = new(StringComparer.Ordinal);
    private readonly Dictionary<string, ProductRecord> _products = new(StringComparer.Ordinal);
    private readonly HashSet<string> _checkoutKeys = new(StringComparer.Ordinal);
    private readonly ConcurrentQueue<CheckoutResponse> _orders = new();
    private int _orderSeq = 1000;

    public FlashSaleConcurrencyEngine FlashSale { get; } = new();

    public MarketplaceStore()
    {
        SeedCatalog();
    }

    private void SeedCatalog()
    {
        ShopRecord[] shops =
        [
            new("shop-audio", "NovaAudio Flagship Mall", "TP.HCM", true, 4.9, 184_200),
            new("shop-sport", "AeroStride Official Store", "Hà Nội", true, 4.9, 142_800),
            new("shop-tech", "PulseGear Titanium Mall", "TP.HCM", true, 4.8, 219_500),
            new("shop-home", "BaristaLab Home Studio", "Đà Nẵng", true, 4.9, 96_400),
            new("shop-beauty", "Lumière Saigon Atelier", "TP.HCM", true, 4.9, 168_900),
            new("shop-style", "UrbanCraft Lifestyle", "Hà Nội", false, 4.8, 78_300),
        ];
        foreach (var s in shops) _shops[s.Id] = s;

        ProductRecord[] products =
        [
            new("novapods-anc", "shop-audio", "Tai Nghe Chụp Tai NovaPods Studio ANC Titanium", "electronics", 2_190_000, 3_990_000, 64, 4_820, true, 100, 86, 1),
            new("aerostride-carbon", "shop-sport", "Giày Chạy Bộ AeroStride Carbon X Pro", "sports", 1_690_000, 2_890_000, 48, 3_640, true, 80, 69, 1),
            new("pulsewatch-ultra", "shop-tech", "Đồng Hồ Thông Minh PulseWatch Titanium Ultra", "electronics", 3_490_000, 5_990_000, 35, 2_910, true, 60, 52, 1),
            new("barista-espresso", "shop-home", "Máy Pha Cà Phê Barista Pro 15-Bar PID", "home", 2_890_000, 4_590_000, 29, 1_940, true, 50, 41, 1),
            new("soniccube-360", "shop-audio", "Loa Bluetooth SonicCube 360 Spatial Bass", "electronics", 1_290_000, 2_190_000, 72, 5_120, true, 120, 94, 1),
            new("lumiere-edp", "shop-beauty", "Nước Hoa Lumière de Saigon EDP 100ml", "beauty", 690_000, 1_190_000, 95, 6_410, true, 150, 118, 1),
            new("mechkey-75-pro", "shop-tech", "Bàn Phím Cơ CNC NovaKey 75% Gasket Hot-Swap", "electronics", 1_450_000, 2_190_000, 88, 3_210, false, 0, 0, 1),
            new("silk-blazer-vn", "shop-style", "Áo Khoác Blazer Linen Cao Cấp Form Hàn", "fashion", 790_000, 1_290_000, 110, 2_840, false, 0, 0, 1),
            new("serum-vitc-20", "shop-beauty", "Tinh Chất Serum Vitamin C 20% Ferulic Sáng Da", "beauty", 420_000, 680_000, 210, 9_850, false, 0, 0, 1),
            new("airfryer-glass", "shop-home", "Nồi Chiên Không Dầu Thủy Tinh 6.5L RapidAir", "home", 1_590_000, 2_490_000, 54, 4_120, false, 0, 0, 1),
            new("gan-charger-140w", "shop-tech", "Củ Sạc Nhanh GaN 140W 4 Cổng PD 3.1", "accessories", 890_000, 1_390_000, 145, 7_320, false, 0, 0, 1),
            new("yoga-mat-pro", "shop-sport", "Thảm Tập Yoga Cao Su Tự Nhiên Chống Trượt 6mm", "sports", 540_000, 890_000, 132, 3_490, false, 0, 0, 1),
        ];

        foreach (var p in products)
        {
            _products[p.Id] = p;
            if (p.IsFlashSale)
            {
                FlashSale.UpsertSlot(p.Id, p.FlashSaleQuota, p.FlashSaleSold, p.RowVersion);
            }
        }
    }

    public IReadOnlyList<ShopRecord> GetShops() => _shops.Values.OrderBy(s => s.Id, StringComparer.Ordinal).ToList();

    public IReadOnlyList<ProductRecord> GetProducts()
    {
        lock (_orderLock)
        {
            var list = new List<ProductRecord>(_products.Count);
            foreach (var p in _products.Values.OrderBy(x => x.Id, StringComparer.Ordinal))
            {
                var snap = FlashSale.GetSlotSnapshot(p.Id);
                list.Add(snap.HasValue
                    ? p with { FlashSaleQuota = snap.Value.Quota, FlashSaleSold = snap.Value.Sold, RowVersion = snap.Value.RowVersion }
                    : p);
            }
            return list;
        }
    }

    public ProductRecord? RestockProduct(SellerRestockRequest req)
    {
        ArgumentNullException.ThrowIfNull(req);
        lock (_orderLock)
        {
            if (!_products.TryGetValue(req.ProductId, out var existing))
            {
                return null;
            }

            int nextStock = Math.Max(0, existing.Stock + req.AddStock);
            long nextVersion = existing.RowVersion + 1;
            int nextQuota = req.NewFlashSaleQuota.HasValue
                ? Math.Max(existing.FlashSaleSold, req.NewFlashSaleQuota.Value)
                : existing.FlashSaleQuota;
            bool nextFlash = req.NewFlashSaleQuota.HasValue ? nextQuota > 0 : existing.IsFlashSale;

            var updated = existing with
            {
                Stock = nextStock,
                IsFlashSale = nextFlash,
                FlashSaleQuota = nextQuota,
                RowVersion = nextVersion
            };
            _products[req.ProductId] = updated;

            if (nextFlash)
            {
                var snap = FlashSale.GetSlotSnapshot(req.ProductId);
                FlashSale.UpsertSlot(req.ProductId, nextQuota, snap?.Sold ?? updated.FlashSaleSold, nextVersion);
            }

            return updated;
        }
    }

    public (bool Accepted, int StatusCode, string Reason, CheckoutResponse? Order) Checkout(CheckoutRequest req)
    {
        ArgumentNullException.ThrowIfNull(req);
        if (string.IsNullOrWhiteSpace(req.IdempotencyKey) || req.Cart.Lines.Count == 0)
        {
            return (false, 400, "EMPTY_CART_OR_MISSING_KEY", null);
        }

        lock (_orderLock)
        {
            if (!_checkoutKeys.Add(req.IdempotencyKey))
            {
                return (false, 409, "DUPLICATE_CHECKOUT_KEY", null);
            }

            var quote = VoucherStackingEngine.CalculateQuote(req.Cart);
            int seq = ++_orderSeq;
            string orderGroupId = string.Create(CultureInfo.InvariantCulture, $"NM261206{seq:D4}");

            long totalPostShop = quote.Shops.Sum(s => Math.Max(0, s.MerchandiseSubtotalVnd - s.ShopDiscountVnd));
            long sharedReduction = quote.PlatformDiscountVnd + quote.NovaXuDiscountVnd;

            var subOrders = new List<SubOrderRecord>(quote.Shops.Count);
            long allocated = 0;
            for (int i = 0; i < quote.Shops.Count; i++)
            {
                var shop = quote.Shops[i];
                long basePay = Math.Max(0, shop.MerchandiseSubtotalVnd - shop.ShopDiscountVnd);
                long share = i == quote.Shops.Count - 1
                    ? Math.Max(0, quote.GrandTotalVnd - allocated)
                    : totalPostShop > 0
                        ? Math.Max(0, basePay - (sharedReduction * basePay) / totalPostShop)
                        : 0;
                allocated += share;

                string subId = string.Create(CultureInfo.InvariantCulture, $"{orderGroupId}-S{i + 1}");
                string tracking = string.Create(CultureInfo.InvariantCulture, $"NVXVN{seq:D4}{i + 1:D2}");
                subOrders.Add(new SubOrderRecord(subId, shop.ShopId, share, tracking, "CONFIRMED"));
            }

            string vietQr = VoucherStackingEngine.BuildVietQrPayload("970436", "1029876543", quote.GrandTotalVnd, orderGroupId);
            var response = new CheckoutResponse(orderGroupId, quote.GrandTotalVnd, req.PaymentMethod, vietQr, subOrders);
            _orders.Enqueue(response);
            return (true, 200, "ORDER_CONFIRMED", response);
        }
    }
}
