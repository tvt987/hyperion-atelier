# 03 — Công Nghệ Bên Trong / Tech Stack & Architecture

> Giải phẫu chi tiết kiến trúc Full-Stack của **NovaMart Live v4.0 Enterprise**: `.NET 10` High-Concurrency Marketplace Core, `React 19` + `TypeScript 5.8` Strict SPA, bộ máy đồ họa `Three.js 0.174` thích ứng GPU/SwiftShader 60 FPS (0 PointLights), và chuẩn bảo mật OWASP Strict CSP.

---

## 1. Bảng Công Nghệ Chính Xác / Exact Tech Stack Versions

| Tầng / Layer | Công Nghệ & Phiên Bản / Stack & Version | Cấu Hình Thực Tế Trong Repo / Verified Repo Configuration |
| :--- | :--- | :--- |
| **Frontend UI** | `React 19.0.0`, `React DOM 19.0.0`, `TypeScript 5.8.2` | `tsconfig.json`: `strict: true`, `noUnusedLocals`, `noUnusedParameters`, `noFallthroughCasesInSwitch`, `target: ES2022` |
| **3D Graphics Engine** | `Three.js 0.174.0` (`@types/three ^0.174.0`) | WebGL2 PBR (`ACESFilmicToneMapping`, `SRGBColorSpace`), 0 `PointLight`, 0 SVG `feGaussianBlur`, adaptive GPU/SwiftShader runtime |
| **Build & Bundler** | `Vite 6.2.2`, `@vitejs/plugin-react 4.3.4` | `base: './'`, `sourcemap: false`, manual Rollup chunks (`react`, `three`), `React.lazy` code-splitting cho `ProjectDocsDrawer` |
| **Frontend Testing** | `Vitest 3.0.9` | `vitest.config.ts` (`environment: 'node'`), kiểm thử đồng nhất `tests/golden_vectors.json`, Escrow, Luhn/VAT, CSP/0-PointLight |
| **Backend Runtime** | `.NET 10` (`net10.0`, ASP.NET Core Minimal APIs) | `NovaMart.Api.csproj`: `Nullable: enable`, `TreatWarningsAsErrors: true`, `AnalysisLevel: latest` |
| **Backend Testing** | `xUnit 2.9.3`, `Microsoft.AspNetCore.Mvc.Testing 10.0.0`, `Microsoft.NET.Test.Sdk 17.14.1` | 9 test tích hợp & đơn vị trong `MarketplaceEngineTests.cs` (`WebApplicationFactory<Program>`) |
| **API Contract & Container** | `OpenAPI 3.1.0` (`openapi/openapi.yaml`), `Docker` Multi-stage (`sdk:10.0` -> `aspnet:10.0`) | `docker-compose.yml` ánh xạ cổng `8085:8080`, healthcheck `/health` chu kỳ `15s` |

---

## 2. Kiến Trúc Tổng Thể / Modular System Architecture

```text
+---------------------------------------------------------------------------------+
|  BROWSER CLIENT — React 19 + TypeScript 5.8 + Vite 6 (web/src/)                 |
|  +---------------------------------+  +---------------------------------------+ |
|  | App.tsx (3 Role Modes + 6 Tabs) |  | Lazy Interactive Dossier              | |
|  |  - Mall / Live / Studio3D       |  |  - ProjectDocsDrawer.tsx (React.lazy) | |
|  |  - Disputes / Seller / 5K Lab   |  |  - 4 raw .md imports (?raw), 0-XSS    | |
|  |  - Auth / Cart / Orders Modals  |  |  - dispatches tvt:pause-bg-webgl      | |
|  +----------------+----------------+  +---------------------------------------+ |
|                   |                                                             |
|  +----------------v----------------+  +---------------------------------------+ |
|  | Pure Functional Domain Engines  |  | WebGL2 3D Graphics Subsystem          | |
|  |  - marketplaceEngine.ts         |  |  - StudioStageRuntime.ts (GPU/SW)     | |
|  |  - accountAndDisputeEngine.ts   |  |  - productSculptBuilder.ts (6 SKUs)   | |
|  |  - catalogData.ts (6 shops/18)  |  |  - liveStudioHostBuilder.ts (MC 3D)   | |
|  +----------------+----------------+  +---------------------------------------+ |
+-------------------|-------------------------------------------------------------+
                    | Cross-Language Parity Contract:
                    |   tests/golden_vectors.json  +  openapi/openapi.yaml
+-------------------v-------------------------------------------------------------+
|  .NET 10 HIGH-CONCURRENCY CORE — ASP.NET Core Minimal API (port 8085:8080)      |
|  - Program.cs (11 REST endpoints: /health, /api/catalog, /api/cart/quote,       |
|    /api/flash-sale/*, /api/orders/checkout, /api/seller/restock,                |
|    /api/checkout/validate, /api/disputes/*)                                     |
|  - FlashSaleConcurrencyEngine.cs (Sharded SKU Lock + RowVersion + Idempotency)  |
|  - VoucherStackingEngine.cs (Integer VND 3-Layer + EMVCo CRC16-CCITT VietQR)    |
|  - AuthCheckoutValidator.cs ([GeneratedRegex] VN Phone/Email/VAT + Luhn/SHA256) |
|  - DisputeResolutionEngine.cs (7-State Escrow FSM + Evidence Arbitration)       |
|  - MarketplaceStore.cs (Multi-Shop Order Splitting + Atomic Restock)            |
+---------------------------------------------------------------------------------+
```

---

## 3. Phân Tích Các Engine Lõi `.NET 10` & TypeScript / Core Engines Deep Dive

### A. Flash Sale Optimistic Concurrency (`FlashSaleConcurrencyEngine.cs` & `ADR-001`)
- **Phân mảnh khóa theo SKU (Per-SKU Lock Sharding):** Lưu `ConcurrentDictionary<string, SlotState>` trong đó mỗi SKU sở hữu `SyncRoot`, `Quota`, `Sold`, `RowVersion` (kiểu `long` tăng đơn điệu) và `HashSet<string> ConsumedKeys`.
- **Chặn 3 lớp trả về `HTTP 409 Conflict`:**
  1. `DUPLICATE_IDEMPOTENCY_KEY`: Chặn mọi yêu cầu lặp lại cùng `IdempotencyKey` (chống double-click, retry storm và bot spam).
  2. `STALE_ROW_VERSION`: Nếu client truyền `ExpectedRowVersion` không khớp `slot.RowVersion`, từ chối ngay để tránh ghi đè mù.
  3. `QUOTA_EXHAUSTED`: Khi `Quota - Sold < Quantity`, từ chối tuyệt đối nhằm giữ bất biến `Sold <= Quota`.
- **Kiểm chứng đa luồng thực:** `RunIsolatedStressTest` dùng `Parallel.For` kết hợp `Interlocked.Increment` chạy trực tiếp hàng trăm luồng tranh mua đồng thời và xác minh `ZeroOversellVerified = true`.

### B. 3-Layer Voucher Stacking & EMVCo VietQR (`VoucherStackingEngine.cs` & `ADR-002`)
- **Số học số nguyên VND 100% (`long` trong C#, integer `number` trong TS):** Không sử dụng số thực dấu phẩy động (`float`/`double`) cho tiền tệ để triệt tiêu sai số làm tròn.
- **Thứ tự xếp tầng bất biến:**
  1. `ShopVoucher` (áp riêng từng Shop nếu đạt `MinSpendVnd`).
  2. `PlatformVoucher` (áp trên `postShopMerch = totalMerch - totalShopDiscount`).
  3. `FreeshipVoucher` (giảm phí vận chuyển tối đa bằng `totalShip`).
  4. `NovaXu` (tối đa `20%` phần giá trị hàng hóa còn lại, làm tròn xuống `Math.floor`).
- **Tách đơn đa gian hàng không thất thoát:** Khi tách thành `N` đơn con trong `MarketplaceStore.Checkout` và `App.handleConfirmOrder`, đơn con cuối hấp thụ phần dư làm tròn (`GrandTotalVnd - allocated`) nên tổng tiền các đơn con luôn bằng `GrandTotalVnd` tuyệt đối.
- **EMVCo / NAPAS247 VietQR:** Chuỗi TLV chuẩn định danh `A000000727`, mã dịch vụ `QRIBFTTA`, mã tiền tệ `704` (VND), quốc gia `VN`, trường `6304` + kiểm tra toàn vẹn `CRC16-CCITT` (`polynomial 0x1021`, `init 0xFFFF`). Cả backend và frontend đều kiểm tra khớp 100% qua `tests/golden_vectors.json`.

### C. Kiểm Định Checkout & Bảo Mật Xác Thực (`AuthCheckoutValidator.cs` & `accountAndDisputeEngine.ts`)
- **Compiled Regex không cấp phát động:** Dùng `[GeneratedRegex]` của `.NET 10` cho SĐT Việt Nam (`^(0|\+84)(3|5|7|8|9)\d{8}$`), Email và Mã số thuế VAT (`^\d{10}(-\d{3})?$`).
- **Thuật toán Luhn Modulo-10 (`VerifyLuhn` / `verifyLuhnCard`):** Kiểm định số thẻ quốc tế từ 13-19 chữ số trước khi chấp nhận giao dịch thẻ.
- **Băm mật khẩu có muối (Salted Hashing):** Backend sử dụng `SHA256.HashData(Encoding.UTF8.GetBytes($"{salt}:{password}"))`; frontend demo sử dụng hàm băm xác định có salt theo email để không lưu mật khẩu rõ.

### D. Máy Trạng Thái Ký Quỹ Escrow 7 Trạng Thái (`DisputeResolutionEngine.cs`)
- **7 trạng thái (`EscrowStatus`):** `HeldInEscrow (0)` -> `DisputeOpened (1)` -> `SellerResponded (2)` / `EscalatedToArbiter (3)` -> các trạng thái kết thúc `RefundedFull (4)` / `RefundedPartial (5)` / `ReleasedToSeller (6)`.
- **Công thức Trọng Tài xác định (Deterministic Evidence Scoring):**
  - `buyerScore = 20 + (hasUnboxVideo ? 45 : 0) + (hasCarrierWeightMismatch ? 35 : 0) + (reason == NeverDelivered ? 30 : 0)`
  - `sellerScore = 25 + (sellerProvidedPackingCctv ? 45 : 0) + (!hasUnboxVideo ? 20 : 0)`
  - Chênh lệch `>= 20` quyết định 100% cho bên thắng; chênh lệch `< 20` chia đôi `50/50` (`buyerRefund = escrow / 2`, `sellerPayout = escrow - buyerRefund`).

---

## 4. Chiến Lược Đồ Họa 60 FPS & Chống Giật SwiftShader (`StudioStageRuntime.ts`)

| Kỹ Thuật Tối Ưu / Optimization | Cơ Chế Thực Thi Trong Mã Nguồn / Actual Implementation |
| :--- | :--- |
| **Pre-Probe Software Renderer** | `probeSoftwareWebGLRenderer()` dò chuỗi `WEBGL_debug_renderer_info` trước khi khởi tạo `THREE.WebGLRenderer`, tắt `antialias` ngay từ đầu nếu phát hiện `swiftshader|llvmpipe|softpipe|mesa offscreen|microsoft basic render`. |
| **Dual Adaptive Render Tiers** | `high-gpu`: `maxDpr = 1.5`, `shadowMapSize = 1024`, `PCFSoftShadowMap`, `autoUpdate = true`, `segScale = 1.0`. `balanced-swiftshader`: `maxDpr = 0.62` (`0.60` trên Live), `shadowMapSize = 512`, `PCFShadowMap`, `autoUpdate = false` (chỉ bake bóng khi đổi mẫu/ánh sáng qua `invalidateShadows()`), `segScale = 0.65`, pacing `155-160ms`. |
| **Zero PointLights Discipline** | Cả `ProductStage3D` và `LiveHostStage3D` chỉ dùng `1 HemisphereLight + 3 DirectionalLight` (0 `THREE.PointLight`), tránh nhân đa nguồn bóng tốn kém. `ProductArtwork.tsx` dùng vector SVG với **0 `feGaussianBlur`**. |
| **WebGL2 GPU Fence Back-Pressure** | Sau mỗi `renderer.render`, chèn `gl.fenceSync(SYNC_GPU_COMMANDS_COMPLETE, 0)` và kiểm tra `clientWaitSync` trước khung tiếp theo (ngưỡng `2400ms` SwiftShader / `180ms` GPU), triệt tiêu 100% tình trạng nghẽn hàng đợi lệnh GPU. |
| **Pause Bus & Scroll Deferral** | Tự động tạm dừng render khi cuộn trang (`scrollingUntilMs = now + 260ms`), khi ra khỏi màn hình (`IntersectionObserver`), khi ẩn tab (`visibilitychange`), và khi bất kỳ modal/drawer nào mở thông qua sự kiện `window.dispatchEvent(new CustomEvent('tvt:pause-bg-webgl', { detail: { paused } }))` (0% tải GPU nền khi đọc tài liệu hoặc thanh toán). |
| **Delta-Time Clamping & Disposal** | `clampDeltaTime(rawDt, 0.05)` chặn nhảy khung khi quay lại tab; hàm `dispose()` giải phóng đầy đủ geometry, material, `CanvasTexture`, `WebGLSync`, observer và event listener. |

---

## 5. Bảo Mật Ứng Dụng & OWASP Strict CSP / Application Security

- **Strict Content Security Policy (`web/index.html`):**
  ```text
  default-src 'self';
  script-src 'self';
  style-src 'self' 'unsafe-inline';
  img-src 'self' data: blob:;
  font-src 'self' data:;
  connect-src 'self' http://localhost:8085;
  object-src 'none';
  base-uri 'self';
  ```
- **Zero-XSS Rendering Pipeline:** Tuyệt đối không dùng `dangerouslySetInnerHTML`, `innerHTML`, hay `eval` trong toàn bộ ứng dụng. `StudioStageRuntime` gắn canvas bằng `container.replaceChildren(canvas)` và trình đọc tài liệu `ProjectDocsDrawer.tsx` phân tích Markdown trực tiếp sang cây React JSX thuần (chỉ cho phép liên kết `http://`, `https://`, `#`).
