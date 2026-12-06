# NovaMart Live v3.0 — Multi-Vendor Marketplace & Live-Commerce Flagship

> Full-Stack `.NET 10` High-Concurrency Marketplace + `React 19` + `Three.js` 3D Product & Live-Commerce Studio (Shopee × TikTok Shop Architecture).

## Highlights
- **Multi-Seller Marketplace (Shopee Mall Grade):** 6 verified Mall/Preferred shops, 18 rich consumer SKUs across 6 categories, per-shop cart grouping, 3-layer stacked vouchers (Shop + Platform + Freeship + NovaXu), and automatic multi-shop sub-order splitting.
- **TikTok Shop Live-Commerce Studio:** Vertical live stream stage powered by live interactive 3D PBR product rendering, pinned golden shopping bag, live interactive viewer chat, flash voucher drops, and 1-click live checkout.
- **5,000+ RPS Concurrency & Anti-Double-Spend Core (`.NET 10`):** Optimistic concurrency (`RowVersion` + `Idempotency-Key` → HTTP `409 Conflict`) preventing Flash Sale overselling and voucher double-spending, plus deterministic EMVCo/NAPAS247 CRC16-CCITT VietQR settlement.
- **Seller Center & 3D Product Lab:** Live shop GMV analytics, SKU restocking, Flash Sale launcher, and 360° Three.js PBR colorway/cutaway studio running smoothly on both hardware GPU (`60 FPS`) and CPU SwiftShader.

## Quick Verification
```bash
cd services/marketplace-core-dotnet && dotnet test --configuration Release
cd ../../web && npm ci && npm test && npm run build
```
