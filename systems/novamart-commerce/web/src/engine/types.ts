export type Lang = 'vi' | 'en';
export type Currency = 'VND' | 'USD';

export type ProductCategory =
  | 'all'
  | 'electronics'
  | 'fashion'
  | 'home'
  | 'beauty'
  | 'sports'
  | 'accessories';

export type Model3DKind =
  | 'headphones'
  | 'sneaker'
  | 'smartwatch'
  | 'espresso'
  | 'speaker'
  | 'perfume';

export type MainTab = 'mall' | 'live' | 'studio3d' | 'seller' | 'concurrency';

export interface BilingualText {
  readonly vi: string;
  readonly en: string;
}

export interface ProductColorway {
  readonly id: string;
  readonly name: BilingualText;
  readonly primaryHex: string;
  readonly accentHex: string;
  readonly surfaceHex: string;
}

export interface ShopProfile {
  readonly id: string;
  readonly name: string;
  readonly city: string;
  readonly isMall: boolean;
  readonly rating: number;
  readonly responseRate: number;
  readonly followers: number;
  readonly accentHex: string;
  readonly badgeText: BilingualText;
}

export interface ProductReview {
  readonly id: string;
  readonly author: string;
  readonly rating: number;
  readonly variant: string;
  readonly comment: BilingualText;
  readonly verified: boolean;
  readonly date: string;
  readonly helpfulCount: number;
}

export interface MarketplaceProduct {
  readonly id: string;
  readonly shopId: string;
  readonly name: BilingualText;
  readonly shortName: BilingualText;
  readonly description: BilingualText;
  readonly category: Exclude<ProductCategory, 'all'>;
  readonly priceVnd: number;
  readonly originalPriceVnd: number;
  readonly shippingFeeVnd: number;
  readonly rating: number;
  readonly reviewCount: number;
  readonly soldCount: number;
  readonly stock: number;
  readonly isFlashSale: boolean;
  readonly flashSaleQuota: number;
  readonly flashSaleSold: number;
  readonly freeshipXtra: boolean;
  readonly livePinned: boolean;
  readonly model3d: Model3DKind;
  readonly artworkTone: string;
  readonly specs: readonly BilingualText[];
  readonly colorways: readonly ProductColorway[];
  readonly sizes?: readonly string[];
  readonly rowVersion: number;
}

export type VoucherLayer = 'shop' | 'platform' | 'freeship';
export type DiscountKind = 'fixed' | 'percent-capped';

export interface VoucherDef {
  readonly code: string;
  readonly layer: VoucherLayer;
  readonly shopId: string | null;
  readonly kind: DiscountKind;
  readonly value: number;
  readonly maxDiscountVnd: number;
  readonly minSpendVnd: number;
  readonly title: BilingualText;
  readonly subtitle: BilingualText;
  readonly liveOnly?: boolean;
}

export interface CartItem {
  readonly key: string;
  readonly productId: string;
  readonly shopId: string;
  readonly variantLabel: string;
  readonly colorHex: string;
  readonly unitPriceVnd: number;
  readonly originalPriceVnd: number;
  readonly shippingFeeVnd: number;
  readonly quantity: number;
  readonly selected: boolean;
}

export interface QuoteLineInput {
  readonly shopId: string;
  readonly productId: string;
  readonly unitPriceVnd: number;
  readonly quantity: number;
  readonly shippingFeeVnd: number;
}

export interface ShopQuoteBreakdown {
  readonly shopId: string;
  readonly merchandiseSubtotalVnd: number;
  readonly shippingFeeVnd: number;
  readonly shopDiscountVnd: number;
  readonly appliedShopVoucher: string | null;
}

export interface CartQuoteResult {
  readonly merchandiseSubtotalVnd: number;
  readonly shippingSubtotalVnd: number;
  readonly shopDiscountVnd: number;
  readonly platformDiscountVnd: number;
  readonly freeshipDiscountVnd: number;
  readonly novaXuDiscountVnd: number;
  readonly grandTotalVnd: number;
  readonly totalSavingsVnd: number;
  readonly shops: readonly ShopQuoteBreakdown[];
}

export type OrderStage = 0 | 1 | 2 | 3 | 4;

export interface SubOrderItem {
  readonly productId: string;
  readonly name: BilingualText;
  readonly variantLabel: string;
  readonly quantity: number;
  readonly unitPriceVnd: number;
}

export interface SubOrder {
  readonly subOrderId: string;
  readonly shopId: string;
  readonly shopName: string;
  readonly payableVnd: number;
  readonly trackingCode: string;
  readonly stage: OrderStage;
  readonly items: readonly SubOrderItem[];
}

export interface OrderGroup {
  readonly orderGroupId: string;
  readonly idempotencyKey: string;
  readonly createdAt: string;
  readonly customerName: string;
  readonly address: string;
  readonly paymentMethod: 'VIETQR' | 'COD' | 'NOVAPAY';
  readonly grandTotalVnd: number;
  readonly totalSavingsVnd: number;
  readonly vietQrPayload: string;
  readonly subOrders: readonly SubOrder[];
}

export interface LiveChatMessage {
  readonly id: string;
  readonly user: string;
  readonly role: 'buyer' | 'host' | 'system';
  readonly text: string;
  readonly timestamp: string;
}

export interface ConcurrencyStressResult {
  readonly productId: string;
  readonly quota: number;
  readonly attemptedRequests: number;
  readonly acceptedOrders: number;
  readonly rejectedConflict409: number;
  readonly rejectedDuplicateKey409: number;
  readonly finalRemainingQuota: number;
  readonly zeroOversellVerified: boolean;
  readonly p50Ms: number;
  readonly p99Ms: number;
  readonly throughputRps: number;
  readonly sampleLog: readonly {
    readonly reqId: string;
    readonly key: string;
    readonly status: 200 | 409;
    readonly reason: string;
    readonly latencyMs: number;
  }[];
}
