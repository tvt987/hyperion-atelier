using System.Globalization;
using System.Text;
using NovaMart.Api.Domain;

namespace NovaMart.Api.Engines;

public static class VoucherStackingEngine
{
    public static readonly IReadOnlyDictionary<string, VoucherDefinition> DefaultVouchers =
        new Dictionary<string, VoucherDefinition>(StringComparer.OrdinalIgnoreCase)
        {
            ["SHOP-AUDIO-120K"] = new("SHOP-AUDIO-120K", VoucherLayer.Shop, "shop-audio", DiscountKind.FixedVnd, 120_000, 120_000, 1_000_000),
            ["SHOP-SPORT-150K"] = new("SHOP-SPORT-150K", VoucherLayer.Shop, "shop-sport", DiscountKind.FixedVnd, 150_000, 150_000, 1_500_000),
            ["SHOP-HOME-100K"] = new("SHOP-HOME-100K", VoucherLayer.Shop, "shop-home", DiscountKind.FixedVnd, 100_000, 100_000, 800_000),
            ["SHOP-BEAUTY-100K"] = new("SHOP-BEAUTY-100K", VoucherLayer.Shop, "shop-beauty", DiscountKind.FixedVnd, 100_000, 100_000, 900_000),
            ["SHOP-TECH-180K"] = new("SHOP-TECH-180K", VoucherLayer.Shop, "shop-tech", DiscountKind.FixedVnd, 180_000, 180_000, 1_800_000),
            ["SHOP-STYLE-80K"] = new("SHOP-STYLE-80K", VoucherLayer.Shop, "shop-style", DiscountKind.FixedVnd, 80_000, 80_000, 600_000),
            ["NOVA-MEGA-10PCT"] = new("NOVA-MEGA-10PCT", VoucherLayer.Platform, null, DiscountKind.PercentCapped, 10, 200_000, 500_000),
            ["NOVA-LIVE-250K"] = new("NOVA-LIVE-250K", VoucherLayer.Platform, null, DiscountKind.FixedVnd, 250_000, 250_000, 2_000_000),
            ["NOVA-FLASH-150K"] = new("NOVA-FLASH-150K", VoucherLayer.Platform, null, DiscountKind.FixedVnd, 150_000, 150_000, 1_200_000),
            ["FREESHIP-XTRA-30K"] = new("FREESHIP-XTRA-30K", VoucherLayer.Freeship, null, DiscountKind.FixedVnd, 30_000, 30_000, 150_000),
            ["FREESHIP-MAX-50K"] = new("FREESHIP-MAX-50K", VoucherLayer.Freeship, null, DiscountKind.FixedVnd, 50_000, 50_000, 500_000),
        };

    public static long ComputeVoucherAmount(VoucherDefinition? voucher, long eligibleBaseVnd)
    {
        if (voucher is null || eligibleBaseVnd <= 0 || eligibleBaseVnd < voucher.MinSpendVnd)
        {
            return 0;
        }

        long raw = voucher.Kind switch
        {
            DiscountKind.FixedVnd => voucher.Value,
            DiscountKind.PercentCapped => (eligibleBaseVnd * voucher.Value) / 100L,
            _ => 0
        };

        long capped = Math.Min(raw, voucher.MaxDiscountVnd);
        return Math.Max(0, Math.Min(capped, eligibleBaseVnd));
    }

    public static CartQuoteResponse CalculateQuote(
        CartQuoteRequest request,
        IReadOnlyDictionary<string, VoucherDefinition>? catalog = null)
    {
        ArgumentNullException.ThrowIfNull(request);
        var vouchers = catalog ?? DefaultVouchers;

        var grouped = request.Lines
            .Where(l => l.Quantity > 0 && l.UnitPriceVnd >= 0)
            .GroupBy(l => l.ShopId, StringComparer.Ordinal)
            .OrderBy(g => g.Key, StringComparer.Ordinal)
            .ToList();

        long totalMerch = 0;
        long totalShip = 0;
        long totalShopDiscount = 0;
        var shopBreakdowns = new List<ShopQuoteBreakdown>(grouped.Count);

        foreach (var group in grouped)
        {
            long shopMerch = 0;
            long shopShip = 0;
            foreach (var line in group)
            {
                shopMerch += line.UnitPriceVnd * line.Quantity;
                shopShip = Math.Max(shopShip, Math.Max(0, line.ShippingFeeVnd));
            }

            long shopDiscount = 0;
            string? appliedCode = null;
            if (request.ShopVoucherIds is not null
                && request.ShopVoucherIds.TryGetValue(group.Key, out var requestedCode)
                && !string.IsNullOrWhiteSpace(requestedCode)
                && vouchers.TryGetValue(requestedCode, out var voucher)
                && voucher.Layer == VoucherLayer.Shop
                && string.Equals(voucher.ShopId, group.Key, StringComparison.Ordinal))
            {
                shopDiscount = ComputeVoucherAmount(voucher, shopMerch);
                if (shopDiscount > 0)
                {
                    appliedCode = voucher.Code;
                }
            }

            totalMerch += shopMerch;
            totalShip += shopShip;
            totalShopDiscount += shopDiscount;
            shopBreakdowns.Add(new ShopQuoteBreakdown(group.Key, shopMerch, shopShip, shopDiscount, appliedCode));
        }

        long postShopMerch = Math.Max(0, totalMerch - totalShopDiscount);

        long platformDiscount = 0;
        if (!string.IsNullOrWhiteSpace(request.PlatformVoucherId)
            && vouchers.TryGetValue(request.PlatformVoucherId, out var platVoucher)
            && platVoucher.Layer == VoucherLayer.Platform)
        {
            platformDiscount = ComputeVoucherAmount(platVoucher, postShopMerch);
        }

        long freeshipDiscount = 0;
        if (!string.IsNullOrWhiteSpace(request.FreeshipVoucherId)
            && vouchers.TryGetValue(request.FreeshipVoucherId, out var shipVoucher)
            && shipVoucher.Layer == VoucherLayer.Freeship
            && totalMerch >= shipVoucher.MinSpendVnd)
        {
            freeshipDiscount = Math.Min(totalShip, Math.Min(shipVoucher.Value, shipVoucher.MaxDiscountVnd));
        }

        long remainingMerch = Math.Max(0, postShopMerch - platformDiscount);
        long maxXuAllowed = (remainingMerch * 20L) / 100L;
        long novaXuDiscount = request.UseNovaXu
            ? Math.Max(0, Math.Min(Math.Max(0, request.AvailableNovaXu), maxXuAllowed))
            : 0;

        long grandTotal = Math.Max(
            0,
            totalMerch + totalShip - totalShopDiscount - platformDiscount - freeshipDiscount - novaXuDiscount);

        return new CartQuoteResponse(
            MerchandiseSubtotalVnd: totalMerch,
            ShippingSubtotalVnd: totalShip,
            ShopDiscountVnd: totalShopDiscount,
            PlatformDiscountVnd: platformDiscount,
            FreeshipDiscountVnd: freeshipDiscount,
            NovaXuDiscountVnd: novaXuDiscount,
            GrandTotalVnd: grandTotal,
            Shops: shopBreakdowns);
    }

    public static string BuildVietQrPayload(string bankBin, string accountNo, long amountVnd, string orderCode)
    {
        static string Tlv(string id, string value)
            => string.Create(CultureInfo.InvariantCulture, $"{id}{value.Length:D2}{value}");

        var cleanOrder = string.Concat(orderCode.Where(char.IsLetterOrDigit)).ToUpperInvariant();
        if (cleanOrder.Length > 20) cleanOrder = cleanOrder[..20];
        if (cleanOrder.Length == 0) cleanOrder = "NOVAMART";

        var merchantAccInfo = Tlv("00", "A000000727")
            + Tlv("01", Tlv("00", bankBin) + Tlv("01", accountNo))
            + Tlv("02", "QRIBFTTA");

        var additionalData = Tlv("08", $"NM {cleanOrder}");

        var body = new StringBuilder();
        body.Append(Tlv("00", "01"));
        body.Append(Tlv("01", "12"));
        body.Append(Tlv("38", merchantAccInfo));
        body.Append(Tlv("53", "704"));
        body.Append(Tlv("54", Math.Max(0, amountVnd).ToString(CultureInfo.InvariantCulture)));
        body.Append(Tlv("58", "VN"));
        body.Append(Tlv("62", additionalData));
        body.Append("6304");

        var unsignedPayload = body.ToString();
        var crc = ComputeCrc16Ccitt(unsignedPayload);
        return string.Concat(unsignedPayload, crc.ToString("X4", CultureInfo.InvariantCulture));
    }

    public static ushort ComputeCrc16Ccitt(string input)
    {
        ushort crc = 0xFFFF;
        foreach (byte b in Encoding.ASCII.GetBytes(input))
        {
            crc ^= (ushort)(b << 8);
            for (int bit = 0; bit < 8; bit++)
            {
                crc = (crc & 0x8000) != 0
                    ? (ushort)((crc << 1) ^ 0x1021)
                    : (ushort)(crc << 1);
            }
        }
        return crc;
    }
}
