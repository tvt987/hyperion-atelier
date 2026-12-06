import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { INITIAL_PRODUCTS, SHOPS, VOUCHERS } from '../engine/catalogData';
import {
  buildVietQrPayload,
  calculateCartQuote,
  computeCrc16Ccitt,
  filterAndSortProducts,
  formatMoney,
  generateDeterministicQrMatrix,
  getDiscountPercent,
  runFlashSaleConcurrencySim,
} from '../engine/marketplaceEngine';
import { clampDeltaTime, detectRenderTier } from '../graphics/studioStageRuntime';

describe('NovaMart Live v3.0 — Cross-Language Golden Vectors & Concurrency', () => {
  it('matches shared tests/golden_vectors.json identically with .NET 10 backend', () => {
    const raw = readFileSync(resolve(process.cwd(), '../tests/golden_vectors.json'), 'utf-8');
    const doc = JSON.parse(raw) as {
      voucherStackingVectors: Array<{
        name: string;
        lines: Array<{ shopId: string; productId: string; unitPriceVnd: number; quantity: number; shippingFeeVnd: number }>;
        shopVoucherIds: Record<string, string>;
        platformVoucherId: string | null;
        freeshipVoucherId: string | null;
        useNovaXu: boolean;
        availableNovaXu: number;
        expected: {
          merchandiseSubtotalVnd: number;
          shippingSubtotalVnd: number;
          shopDiscountVnd: number;
          platformDiscountVnd: number;
          freeshipDiscountVnd: number;
          novaXuDiscountVnd: number;
          grandTotalVnd: number;
        };
      }>;
      vietQrVector: {
        bankBin: string;
        accountNo: string;
        amountVnd: number;
        orderCode: string;
        expectedPrefix: string;
        expectedCrcHex: string;
      };
    };

    for (const vec of doc.voucherStackingVectors) {
      const actual = calculateCartQuote({
        lines: vec.lines,
        shopVoucherIds: vec.shopVoucherIds,
        platformVoucherId: vec.platformVoucherId,
        freeshipVoucherId: vec.freeshipVoucherId,
        useNovaXu: vec.useNovaXu,
        availableNovaXu: vec.availableNovaXu,
      });
      expect(actual.merchandiseSubtotalVnd, vec.name).toBe(vec.expected.merchandiseSubtotalVnd);
      expect(actual.shippingSubtotalVnd, vec.name).toBe(vec.expected.shippingSubtotalVnd);
      expect(actual.shopDiscountVnd, vec.name).toBe(vec.expected.shopDiscountVnd);
      expect(actual.platformDiscountVnd, vec.name).toBe(vec.expected.platformDiscountVnd);
      expect(actual.freeshipDiscountVnd, vec.name).toBe(vec.expected.freeshipDiscountVnd);
      expect(actual.novaXuDiscountVnd, vec.name).toBe(vec.expected.novaXuDiscountVnd);
      expect(actual.grandTotalVnd, vec.name).toBe(vec.expected.grandTotalVnd);
    }

    const q = doc.vietQrVector;
    const payload = buildVietQrPayload(q.bankBin, q.accountNo, q.amountVnd, q.orderCode);
    expect(payload.startsWith(q.expectedPrefix)).toBe(true);
    expect(payload).toContain(q.expectedCrcHex);
    const body = payload.slice(0, -4);
    const crcHex = payload.slice(-4);
    expect(computeCrc16Ccitt(body).toString(16).toUpperCase().padStart(4, '0')).toBe(crcHex);
    const matrix = generateDeterministicQrMatrix(payload, 21);
    expect(matrix).toHaveLength(21);
    expect(matrix[0]).toHaveLength(21);
  });

  it('enforces zero oversell and 409 anti-double-spend under 1,000 concurrent buyers', () => {
    const sim = runFlashSaleConcurrencySim({
      productId: 'novapods-anc',
      quota: 25,
      concurrentBuyers: 1000,
      duplicateRatio: 0.3,
    });
    expect(sim.zeroOversellVerified).toBe(true);
    expect(sim.acceptedOrders).toBe(25);
    expect(sim.finalRemainingQuota).toBe(0);
    expect(sim.acceptedOrders + sim.rejectedConflict409 + sim.rejectedDuplicateKey409).toBe(1000);
    expect(sim.rejectedDuplicateKey409).toBeGreaterThan(0);
    expect(sim.throughputRps).toBeGreaterThanOrEqual(5000);
  });

  it('supports Vietnamese diacritic-insensitive search, category, Mall & Flash filters across 18 SKUs', () => {
    expect(SHOPS).toHaveLength(6);
    expect(INITIAL_PRODUCTS).toHaveLength(18);
    expect(VOUCHERS.length).toBeGreaterThanOrEqual(11);

    const mallSet = new Set(SHOPS.filter((s) => s.isMall).map((s) => s.id));
    const searchHits = filterAndSortProducts(INITIAL_PRODUCTS, {
      category: 'all',
      query: 'tai nghe',
      mallOnly: true,
      flashOnly: false,
      freeshipOnly: false,
      sort: 'popular',
      mallShopIds: mallSet,
    });
    expect(searchHits.some((p) => p.id === 'novapods-anc')).toBe(true);

    const flashOnly = filterAndSortProducts(INITIAL_PRODUCTS, {
      category: 'all',
      query: '',
      mallOnly: false,
      flashOnly: true,
      freeshipOnly: false,
      sort: 'price-asc',
      mallShopIds: mallSet,
    });
    expect(flashOnly).toHaveLength(6);
    expect(flashOnly[0].priceVnd).toBeLessThanOrEqual(flashOnly[flashOnly.length - 1].priceVnd);
  });

  it('formats VND/USD prices and clamps anti-lag runtime deltaTime + detects tiers safely', () => {
    expect(formatMoney(2190000, 'VND')).toContain('2.190.000');
    expect(formatMoney(2520000, 'USD')).toBe('$100');
    expect(getDiscountPercent(2190000, 3990000)).toBe(45);

    expect(clampDeltaTime(-0.5)).toBe(0);
    expect(clampDeltaTime(2.5)).toBe(0.05);
    expect(clampDeltaTime(0.016)).toBe(0.016);
    expect(detectRenderTier(null).tier).toBe('balanced-swiftshader');
  });

  it('enforces Wave 15 / Round 17 zero-blur, zero-PointLight & strict CSP invariants', () => {
    const html = readFileSync(resolve(process.cwd(), 'index.html'), 'utf-8');
    expect(html).toContain('Content-Security-Policy');
    const stageSrc = readFileSync(resolve(process.cwd(), 'src/components/ProductStage3D.tsx'), 'utf-8');
    expect(stageSrc).not.toContain('new THREE.PointLight');
    const artSrc = readFileSync(resolve(process.cwd(), 'src/components/ProductArtwork.tsx'), 'utf-8');
    expect(artSrc).not.toContain('<feGaussianBlur');
    const rtSrc = readFileSync(resolve(process.cwd(), 'src/graphics/studioStageRuntime.ts'), 'utf-8');
    expect(rtSrc).toContain('probeSoftwareWebGLRenderer');
    expect(rtSrc).toContain('2400');
    expect(rtSrc).toContain('tvt:pause-bg-webgl');
  });
});
