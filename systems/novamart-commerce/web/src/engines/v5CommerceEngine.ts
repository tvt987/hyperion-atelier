import type {
  CartQuoteResult,
  Lang,
  MarketplaceProduct,
} from '../engine/types';

export interface DiscountBreakdownLine {
  readonly id: string;
  readonly label: string;
  readonly detail: string;
  readonly amountVnd: number;
  readonly kind: 'subtotal' | 'shipping' | 'discount' | 'total';
}

export interface IdempotencyCheckResult {
  readonly accepted: boolean;
  readonly status: 200 | 409;
  readonly token: string;
  readonly reason: 'ACCEPTED_FRESH_KEY' | 'DUPLICATE_IDEMPOTENCY_KEY';
  readonly nextConsumed: ReadonlySet<string>;
}

export interface FlashSaleCampaignDraft {
  readonly productId: string;
  readonly discountPercent: number;
  readonly stockCap: number;
  readonly durationMinutes: number;
  readonly campaignTitle?: string;
}

export interface FlashSaleCampaignRecord {
  readonly campaignId: string;
  readonly productId: string;
  readonly shopId: string;
  readonly productShortName: string;
  readonly title: string;
  readonly discountPercent: number;
  readonly flashPriceVnd: number;
  readonly originalPriceVnd: number;
  readonly stockCap: number;
  readonly durationMinutes: number;
  readonly rowVersion: number;
  readonly launchedAt: string;
}

export interface LaunchFlashSaleResult {
  readonly valid: boolean;
  readonly error?: string;
  readonly campaign?: FlashSaleCampaignRecord;
  readonly updatedProducts?: readonly MarketplaceProduct[];
  readonly countdownSeconds?: number;
  readonly liveBroadcastMessage?: { readonly vi: string; readonly en: string };
}

function fnv1aHex(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).toUpperCase().padStart(8, '0');
}

export function generateCheckoutIdempotencyToken(params: {
  readonly buyerEmail: string;
  readonly cartSignature: string;
  readonly grandTotalVnd: number;
  readonly voucherCodes: readonly string[];
  readonly nonce: number;
}): string {
  const normalizedCodes = [...params.voucherCodes]
    .map((c) => c.trim().toUpperCase())
    .filter(Boolean)
    .sort()
    .join('+');
  const raw = `${params.buyerEmail.trim().toLowerCase()}|${params.cartSignature}|${Math.round(params.grandTotalVnd)}|${normalizedCodes}|${params.nonce}`;
  const digest = fnv1aHex(raw);
  return `IDEM-NM5-${digest}-N${Math.max(1, Math.floor(params.nonce))}`;
}

export function tryConsumeIdempotencyToken(
  consumed: ReadonlySet<string>,
  token: string,
): IdempotencyCheckResult {
  const clean = token.trim().toUpperCase();
  if (!clean || consumed.has(clean)) {
    return {
      accepted: false,
      status: 409,
      token: clean,
      reason: 'DUPLICATE_IDEMPOTENCY_KEY',
      nextConsumed: consumed,
    };
  }
  const next = new Set(consumed);
  next.add(clean);
  return {
    accepted: true,
    status: 200,
    token: clean,
    reason: 'ACCEPTED_FRESH_KEY',
    nextConsumed: next,
  };
}

export function buildLineByLineDiscountBreakdown(params: {
  readonly quote: CartQuoteResult;
  readonly platformVoucherCode: string | null;
  readonly freeshipVoucherCode: string | null;
  readonly useNovaXu: boolean;
  readonly lang: Lang;
}): readonly DiscountBreakdownLine[] {
  const { quote, platformVoucherCode, freeshipVoucherCode, useNovaXu, lang } = params;
  const appliedShopCodes = quote.shops
    .map((s) => s.appliedShopVoucher)
    .filter((code): code is string => Boolean(code));

  return [
    {
      id: 'merch-subtotal',
      label: lang === 'vi' ? 'Tạm tính tiền hàng' : 'Merchandise Subtotal',
      detail: lang === 'vi' ? `${quote.shops.length} gian hàng` : `${quote.shops.length} shop(s)`,
      amountVnd: quote.merchandiseSubtotalVnd,
      kind: 'subtotal',
    },
    {
      id: 'shipping-subtotal',
      label: lang === 'vi' ? 'Phí vận chuyển tiêu chuẩn' : 'Shipping Subtotal',
      detail: lang === 'vi' ? 'Gộp vận đơn đa Shop' : 'Multi-shop logistics',
      amountVnd: quote.shippingSubtotalVnd,
      kind: 'shipping',
    },
    {
      id: 'layer-1-shop',
      label: lang === 'vi' ? 'Tầng 1 · Voucher Shop' : 'Layer 1 · Shop Voucher',
      detail:
        appliedShopCodes.length > 0
          ? appliedShopCodes.join(', ')
          : lang === 'vi'
            ? 'Chưa áp dụng'
            : 'Not applied',
      amountVnd: -quote.shopDiscountVnd,
      kind: 'discount',
    },
    {
      id: 'layer-2-platform',
      label: lang === 'vi' ? 'Tầng 2 · Voucher Sàn NovaMart' : 'Layer 2 · Platform Voucher',
      detail:
        quote.platformDiscountVnd > 0 && platformVoucherCode
          ? platformVoucherCode
          : lang === 'vi'
            ? 'Chưa áp dụng'
            : 'Not applied',
      amountVnd: -quote.platformDiscountVnd,
      kind: 'discount',
    },
    {
      id: 'layer-3-freeship',
      label: lang === 'vi' ? 'Tầng 3 · Platform FreeShip' : 'Layer 3 · Platform FreeShip',
      detail:
        quote.freeshipDiscountVnd > 0 && freeshipVoucherCode
          ? freeshipVoucherCode
          : lang === 'vi'
            ? 'Chưa áp dụng'
            : 'Not applied',
      amountVnd: -quote.freeshipDiscountVnd,
      kind: 'discount',
    },
    {
      id: 'layer-4-coins',
      label: lang === 'vi' ? 'Tầng 4 · Đổi Xu Thưởng (NovaXu)' : 'Layer 4 · Loyalty Coins (NovaXu)',
      detail:
        useNovaXu && quote.novaXuDiscountVnd > 0
          ? lang === 'vi'
            ? 'Tối đa 20% đơn hàng'
            : 'Capped at 20% net merch'
          : lang === 'vi'
            ? 'Đang tắt'
            : 'Disabled',
      amountVnd: -quote.novaXuDiscountVnd,
      kind: 'discount',
    },
    {
      id: 'grand-total',
      label: lang === 'vi' ? 'Tổng Thanh Toán Ký Quỹ Escrow' : 'Escrow Grand Total',
      detail: lang === 'vi' ? 'Bảo toàn số nguyên VND' : 'Exact integer VND',
      amountVnd: quote.grandTotalVnd,
      kind: 'total',
    },
  ];
}

export function launchFlashSaleCampaign(
  products: readonly MarketplaceProduct[],
  draft: FlashSaleCampaignDraft,
  seq = 1,
  launchedAt = 'LIVE',
): LaunchFlashSaleResult {
  const target = products.find((p) => p.id === draft.productId);
  if (!target) {
    return { valid: false, error: 'SKU không tồn tại trong danh mục.' };
  }

  const discountPercent = Math.round(draft.discountPercent);
  const stockCap = Math.round(draft.stockCap);
  const durationMinutes = Math.round(draft.durationMinutes);

  if (!Number.isFinite(discountPercent) || discountPercent < 10 || discountPercent > 70) {
    return { valid: false, error: 'Mức giảm Flash Sale phải từ 10% đến 70%.' };
  }
  if (!Number.isFinite(stockCap) || stockCap < 5 || stockCap > 200) {
    return { valid: false, error: 'Giới hạn suất Flash Sale phải từ 5 đến 200 sản phẩm.' };
  }
  if (!Number.isFinite(durationMinutes) || durationMinutes < 1 || durationMinutes > 240) {
    return { valid: false, error: 'Thời lượng chiến dịch phải từ 1 đến 240 phút.' };
  }

  const baseOriginal = Math.max(target.originalPriceVnd, target.priceVnd);
  const rawFlashPrice = (baseOriginal * (100 - discountPercent)) / 100;
  const flashPriceVnd = Math.max(50_000, Math.round(rawFlashPrice / 1000) * 1000);
  const nextRowVersion = target.rowVersion + 1;

  const updatedSku: MarketplaceProduct = {
    ...target,
    priceVnd: flashPriceVnd,
    originalPriceVnd: baseOriginal,
    stock: Math.max(target.stock, stockCap),
    isFlashSale: true,
    flashSaleQuota: stockCap,
    flashSaleSold: 0,
    livePinned: true,
    rowVersion: nextRowVersion,
  };

  // Pin newly launched campaign SKU to the top so Buyer Mall + Live Studio spotlight it immediately
  const updatedProducts: MarketplaceProduct[] = [
    updatedSku,
    ...products.filter((p) => p.id !== target.id),
  ];

  const title =
    draft.campaignTitle && draft.campaignTitle.trim().length >= 3
      ? draft.campaignTitle.trim()
      : `Flash Drop -${discountPercent}% · ${target.shortName.vi}`;

  const campaign: FlashSaleCampaignRecord = {
    campaignId: `CMP-FS-${String(seq).padStart(3, '0')}`,
    productId: target.id,
    shopId: target.shopId,
    productShortName: target.shortName.vi,
    title,
    discountPercent,
    flashPriceVnd,
    originalPriceVnd: baseOriginal,
    stockCap,
    durationMinutes,
    rowVersion: nextRowVersion,
    launchedAt,
  };

  return {
    valid: true,
    campaign,
    updatedProducts,
    countdownSeconds: durationMinutes === 1 ? 99 : durationMinutes * 60,
    liveBroadcastMessage: {
      vi: `CHIẾN DỊCH LIVE MỚI: ${target.shortName.vi} giảm thẳng -${discountPercent}% (${stockCap} suất · ${durationMinutes} phút) vừa lên sóng MC Bảo Trâm!`,
      en: `NEW LIVE CAMPAIGN: ${target.shortName.en} dropped -${discountPercent}% (${stockCap} units · ${durationMinutes}m) live with MC Bao Tram!`,
    },
  };
}
