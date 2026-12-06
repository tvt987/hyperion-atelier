# ADR-002: 3-Layer Multi-Seller Voucher Stacking & Unified Live-Commerce Stage

- **Status:** Accepted
- **Date:** 2026-12-06
- **Context:** Super-app marketplaces (Shopee × TikTok Shop) combine multi-shop baskets with stacked Shop + Platform + Freeship + Loyalty Coin discounts and vertical live-stream shopping.
- **Decision:**
  1. All monetary arithmetic uses integer VND (`long` in `.NET 10`, integer `number` in TypeScript) with deterministic rounding (`Math.Floor`) verified against shared `tests/golden_vectors.json`.
  2. Discount order is strictly deterministic: `ShopVoucher` (per shop subtotal) → `PlatformVoucher` (combined post-shop subtotal) → `FreeshipVoucher` (capped at shipping total) → `NovaXu` (max 20% of remaining merchandise payable, 1 Xu = 1 VND).
  3. Checkout splits a multi-seller basket into one sub-order per shop (`N` tracking numbers) while issuing a single unified EMVCo/NAPAS247 CRC16-CCITT VietQR transfer payload.
  4. A single hardware-adaptive Three.js WebGL2 canvas powers both the Mall 3D Hero showcase, the 360° Product Lab, and the 9:16 TikTok Live-Commerce stage, automatically pausing background WebGL when drawers/modals open (`modalGL = 0`).
