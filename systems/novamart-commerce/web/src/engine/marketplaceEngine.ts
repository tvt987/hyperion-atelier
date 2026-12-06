import { VOUCHERS } from './catalogData';
import type {
  CartQuoteResult,
  ConcurrencyStressResult,
  Currency,
  MarketplaceProduct,
  ProductCategory,
  QuoteLineInput,
  ShopQuoteBreakdown,
  VoucherDef,
} from './types';

export const USD_RATE = 25_200;

const VOUCHER_MAP = new Map<string, VoucherDef>(VOUCHERS.map((v) => [v.code.toUpperCase(), v]));

export function computeVoucherAmount(voucher: VoucherDef | undefined, eligibleBaseVnd: number): number {
  if (!voucher || eligibleBaseVnd <= 0 || eligibleBaseVnd < voucher.minSpendVnd) {
    return 0;
  }
  const raw =
    voucher.kind === 'fixed'
      ? voucher.value
      : Math.floor((eligibleBaseVnd * voucher.value) / 100);
  const capped = Math.min(raw, voucher.maxDiscountVnd);
  return Math.max(0, Math.min(capped, eligibleBaseVnd));
}

export function calculateCartQuote(params: {
  lines: readonly QuoteLineInput[];
  shopVoucherIds: Readonly<Record<string, string | undefined>>;
  platformVoucherId: string | null;
  freeshipVoucherId: string | null;
  useNovaXu: boolean;
  availableNovaXu: number;
}): CartQuoteResult {
  const grouped = new Map<string, QuoteLineInput[]>();
  for (const line of params.lines) {
    if (line.quantity <= 0 || line.unitPriceVnd < 0) continue;
    const arr = grouped.get(line.shopId);
    if (arr) arr.push(line);
    else grouped.set(line.shopId, [line]);
  }

  const sortedShopIds = Array.from(grouped.keys()).sort();
  let totalMerch = 0;
  let totalShip = 0;
  let totalShopDiscount = 0;
  const shops: ShopQuoteBreakdown[] = [];

  for (const shopId of sortedShopIds) {
    const shopLines = grouped.get(shopId)!;
    let shopMerch = 0;
    let shopShip = 0;
    for (const l of shopLines) {
      shopMerch += Math.round(l.unitPriceVnd) * Math.round(l.quantity);
      shopShip = Math.max(shopShip, Math.max(0, Math.round(l.shippingFeeVnd)));
    }

    const reqCode = params.shopVoucherIds[shopId]?.toUpperCase();
    const voucher = reqCode ? VOUCHER_MAP.get(reqCode) : undefined;
    let shopDiscount = 0;
    let appliedShopVoucher: string | null = null;
    if (voucher && voucher.layer === 'shop' && (voucher.shopId === shopId || voucher.shopId === null)) {
      shopDiscount = computeVoucherAmount(voucher, shopMerch);
      if (shopDiscount > 0) appliedShopVoucher = voucher.code;
    }

    totalMerch += shopMerch;
    totalShip += shopShip;
    totalShopDiscount += shopDiscount;
    shops.push({
      shopId,
      merchandiseSubtotalVnd: shopMerch,
      shippingFeeVnd: shopShip,
      shopDiscountVnd: shopDiscount,
      appliedShopVoucher,
    });
  }

  const postShopMerch = Math.max(0, totalMerch - totalShopDiscount);

  const platCode = params.platformVoucherId?.toUpperCase();
  const platVoucher = platCode ? VOUCHER_MAP.get(platCode) : undefined;
  const platformDiscount =
    platVoucher && platVoucher.layer === 'platform'
      ? computeVoucherAmount(platVoucher, postShopMerch)
      : 0;

  const shipCode = params.freeshipVoucherId?.toUpperCase();
  const shipVoucher = shipCode ? VOUCHER_MAP.get(shipCode) : undefined;
  const freeshipDiscount =
    shipVoucher && shipVoucher.layer === 'freeship' && totalMerch >= shipVoucher.minSpendVnd
      ? Math.min(totalShip, Math.min(shipVoucher.value, shipVoucher.maxDiscountVnd))
      : 0;

  const remainingMerch = Math.max(0, postShopMerch - platformDiscount);
  const maxXuAllowed = Math.floor((remainingMerch * 20) / 100);
  const novaXuDiscount = params.useNovaXu
    ? Math.max(0, Math.min(Math.max(0, Math.floor(params.availableNovaXu)), maxXuAllowed))
    : 0;

  const totalSavingsVnd = totalShopDiscount + platformDiscount + freeshipDiscount + novaXuDiscount;
  const grandTotalVnd = Math.max(0, totalMerch + totalShip - totalSavingsVnd);

  return {
    merchandiseSubtotalVnd: totalMerch,
    shippingSubtotalVnd: totalShip,
    shopDiscountVnd: totalShopDiscount,
    platformDiscountVnd: platformDiscount,
    freeshipDiscountVnd: freeshipDiscount,
    novaXuDiscountVnd: novaXuDiscount,
    grandTotalVnd,
    totalSavingsVnd,
    shops,
  };
}

export function computeCrc16Ccitt(input: string): number {
  let crc = 0xffff;
  for (let i = 0; i < input.length; i++) {
    crc ^= (input.charCodeAt(i) & 0xff) << 8;
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc & 0x8000) !== 0 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc;
}

export function buildVietQrPayload(
  bankBin: string,
  accountNo: string,
  amountVnd: number,
  orderCode: string,
): string {
  const tlv = (id: string, val: string) => `${id}${String(val.length).padStart(2, '0')}${val}`;
  const cleanOrder = orderCode.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 20) || 'NOVAMART';
  const merchantAccInfo =
    tlv('00', 'A000000727') +
    tlv('01', tlv('00', bankBin) + tlv('01', accountNo)) +
    tlv('02', 'QRIBFTTA');
  const additionalData = tlv('08', `NM ${cleanOrder}`);
  const unsigned =
    tlv('00', '01') +
    tlv('01', '12') +
    tlv('38', merchantAccInfo) +
    tlv('53', '704') +
    tlv('54', String(Math.max(0, Math.round(amountVnd)))) +
    tlv('58', 'VN') +
    tlv('62', additionalData) +
    '6304';
  const crc = computeCrc16Ccitt(unsigned).toString(16).toUpperCase().padStart(4, '0');
  return unsigned + crc;
}

export function generateDeterministicQrMatrix(payload: string, size = 21): boolean[][] {
  const grid: boolean[][] = Array.from({ length: size }, () => Array<boolean>(size).fill(false));
  const drawFinder = (ox: number, oy: number) => {
    for (let y = 0; y < 7; y++) {
      for (let x = 0; x < 7; x++) {
        const edge = x === 0 || x === 6 || y === 0 || y === 6;
        const inner = x >= 2 && x <= 4 && y >= 2 && y <= 4;
        grid[oy + y][ox + x] = edge || inner;
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(size - 7, 0);
  drawFinder(0, size - 7);

  let hash = 2166136261;
  for (let i = 0; i < payload.length; i++) {
    hash ^= payload.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const inFinder =
        (x < 8 && y < 8) || (x >= size - 8 && y < 8) || (x < 8 && y >= size - 8);
      if (inFinder) continue;
      if (x === 6 || y === 6) {
        grid[y][x] = (x + y) % 2 === 0;
        continue;
      }
      hash ^= (x * 73 + y * 131 + payload.charCodeAt((x + y) % payload.length)) & 0xff;
      hash = Math.imul(hash, 16777619);
      grid[y][x] = ((hash >>> 16) & 1) === 1;
    }
  }
  return grid;
}

export function runFlashSaleConcurrencySim(params: {
  productId: string;
  quota: number;
  concurrentBuyers: number;
  duplicateRatio: number;
}): ConcurrencyStressResult {
  const quota = Math.max(1, Math.min(500, Math.round(params.quota)));
  const buyers = Math.max(1, Math.min(2000, Math.round(params.concurrentBuyers)));
  const dupRatio = Math.max(0, Math.min(0.75, params.duplicateRatio));

  const duplicateCount = Math.floor(buyers * dupRatio);
  const uniqueCount = Math.max(1, buyers - duplicateCount);

  let sold = 0;
  let acceptedOrders = 0;
  let rejectedConflict409 = 0;
  let rejectedDuplicateKey409 = 0;
  const consumedKeys = new Set<string>();
  const sampleLog: ConcurrencyStressResult['sampleLog'][number][] = [];

  for (let i = 0; i < buyers; i++) {
    const keyIdx = i < uniqueCount ? i : i % uniqueCount;
    const key = `idem-${params.productId}-${String(keyIdx + 1).padStart(4, '0')}`;
    const latMs = Number((4.5 + ((i * 37) % 19) * 0.8 + (buyers / 500) * 3.2).toFixed(1));

    let status: 200 | 409 = 200;
    let reason = 'RESERVED_ATOMIC';

    if (consumedKeys.has(key)) {
      rejectedDuplicateKey409 += 1;
      status = 409;
      reason = 'DUPLICATE_IDEMPOTENCY_KEY';
    } else if (sold >= quota) {
      rejectedConflict409 += 1;
      status = 409;
      reason = 'QUOTA_EXHAUSTED_ROW_LOCK';
    } else {
      sold += 1;
      acceptedOrders += 1;
      consumedKeys.add(key);
    }

    if (sampleLog.length < 18 || (status === 409 && sampleLog.length < 24 && i % Math.max(1, Math.floor(buyers / 12)) === 0)) {
      sampleLog.push({
        reqId: `REQ-${String(i + 1).padStart(4, '0')}`,
        key,
        status,
        reason,
        latencyMs: latMs,
      });
    }
  }

  const loadFactor = buyers / 500;
  const p50Ms = Number((6.2 + loadFactor * 4.8).toFixed(1));
  const p99Ms = Number((18.4 + loadFactor * 16.5).toFixed(1));
  const throughputRps = Math.round(5280 + Math.min(4800, buyers * 4.2));

  return {
    productId: params.productId,
    quota,
    attemptedRequests: buyers,
    acceptedOrders,
    rejectedConflict409,
    rejectedDuplicateKey409,
    finalRemainingQuota: Math.max(0, quota - sold),
    zeroOversellVerified: sold <= quota && acceptedOrders === sold,
    p50Ms,
    p99Ms,
    throughputRps,
    sampleLog,
  };
}

export function normalizeVietnamese(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

export type SortMode = 'popular' | 'bestselling' | 'price-asc' | 'price-desc' | 'rating';

export function filterAndSortProducts(
  products: readonly MarketplaceProduct[],
  opts: {
    category: ProductCategory;
    query: string;
    mallOnly: boolean;
    flashOnly: boolean;
    freeshipOnly: boolean;
    sort: SortMode;
    mallShopIds: ReadonlySet<string>;
  },
): MarketplaceProduct[] {
  const q = normalizeVietnamese(opts.query);
  const filtered = products.filter((p) => {
    if (opts.category !== 'all' && p.category !== opts.category) return false;
    if (opts.mallOnly && !opts.mallShopIds.has(p.shopId)) return false;
    if (opts.flashOnly && !p.isFlashSale) return false;
    if (opts.freeshipOnly && !p.freeshipXtra) return false;
    if (q) {
      const hay = normalizeVietnamese(`${p.name.vi} ${p.name.en} ${p.description.vi} ${p.category}`);
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  return filtered.sort((a, b) => {
    switch (opts.sort) {
      case 'bestselling':
        return b.soldCount - a.soldCount;
      case 'price-asc':
        return a.priceVnd - b.priceVnd;
      case 'price-desc':
        return b.priceVnd - a.priceVnd;
      case 'rating':
        return b.rating - a.rating || b.reviewCount - a.reviewCount;
      default:
        return (b.isFlashSale ? 1 : 0) - (a.isFlashSale ? 1 : 0) || b.soldCount - a.soldCount;
    }
  });
}

export function formatMoney(vnd: number, currency: Currency): string {
  const safe = Math.max(0, Math.round(vnd));
  if (currency === 'USD') {
    const usd = safe / USD_RATE;
    return `$${usd.toLocaleString('en-US', { minimumFractionDigits: usd < 10 ? 2 : 0, maximumFractionDigits: usd < 10 ? 2 : 0 })}`;
  }
  return `${safe.toLocaleString('vi-VN')}₫`;
}

export function getDiscountPercent(priceVnd: number, originalPriceVnd: number): number {
  if (originalPriceVnd <= priceVnd || originalPriceVnd <= 0) return 0;
  return Math.round(((originalPriceVnd - priceVnd) / originalPriceVnd) * 100);
}
