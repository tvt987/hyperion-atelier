# 04 — Kỹ Năng Kỹ Thuật Đã Dùng / Engineering Skills Matrix

> Hồ sơ năng lực Solution Architect & Senior/Master Full-Stack được chứng minh trực tiếp qua từng dòng mã nguồn, thuật toán và bài kiểm thử tự động trong dự án **NovaMart Live v4.0 Enterprise**.

---

## 1. Ma Trận Năng Lực Kỹ Thuật / Competency Evidence Matrix

| Nhóm Kỹ Năng / Competency | Kỹ Thuật Cốt Lõi Áp Dụng / Concrete Techniques Applied | Bằng Chứng Mã Nguồn / Source Evidence | Chỉ Số Nghiệm Thu / Verified Proof |
| :--- | :--- | :--- | :--- |
| **High-Concurrency & Distributed Locking** | Optimistic Concurrency (`RowVersion`), `Idempotency-Key` deduplication, HTTP `409 Conflict`, per-SKU lock sharding (`ConcurrentDictionary` + `SyncRoot`), `Parallel.For` + `Interlocked` stress proofing | `FlashSaleConcurrencyEngine.cs`, `MarketplaceStore.cs`, `docs/ADR-001-*.md` | `ZeroOversellVerified = true` dưới 250 luồng C# & 1,000 lượt mua TS (`>= 5,000 RPS`) |
| **Fintech & Monetary Engineering** | Integer-only VND arithmetic (`long` / integer `number`), 3-layer deterministic voucher precedence, remainder-safe multi-shop order splitting, EMVCo/NAPAS247 TLV + `CRC16-CCITT`, Luhn mod-10 card validation, 7-state Escrow FSM | `VoucherStackingEngine.cs`, `AuthCheckoutValidator.cs`, `DisputeResolutionEngine.cs`, `marketplaceEngine.ts`, `accountAndDisputeEngine.ts` | 100% khớp `tests/golden_vectors.json` giữa `.NET 10` và `TypeScript`; bảo toàn tuyệt đối tổng tiền Escrow |
| **Real-Time 3D Graphics & Procedural Rigging** | Procedural 3D product modeling (`CatmullRomCurve3`, `TubeGeometry`, `ExtrudeGeometry`, `MeshPhysicalMaterial`), articulated 3D MC host (`MC Bảo Trâm` lip-sync, periodic blinking, arm kinematics), `CanvasTexture` HUD dials, 0 PointLights PBR lighting | `productSculptBuilder.ts`, `liveStudioHostBuilder.ts`, `ProductStage3D.tsx`, `LiveHostStage3D.tsx` | 6 nguyên mẫu sản phẩm 3D + trường quay Live MC 3D chạy mượt 60 FPS GPU & không giật trên SwiftShader |
| **GPU Performance & Anti-Lag Engineering** | Pre-probe software WebGL2 detection, dual-tier DPR/shadow scaling, `gl.fenceSync` GPU back-pressure, passive scroll-burst deferral, `IntersectionObserver` + `visibilitychange` + `tvt:pause-bg-webgl` pause bus, `clampDeltaTime` | `studioStageRuntime.ts`, `App.tsx`, `ProjectDocsDrawer.tsx` | `0%` GPU nền khi mở modal/drawer; giải phóng tài nguyên WebGL không rò rỉ bộ nhớ |
| **Frontend Architecture & Zero-XSS UI/UX** | `React 19` + `TypeScript 5.8` strict mode, clean separation (`engine/` vs `graphics/` vs `components/`), `React.lazy` + `Suspense` chunk splitting, pure-JSX Markdown AST renderer (0 `dangerouslySetInnerHTML`), responsive CSS Grid (`minmax(0, 1fr)`) | `App.tsx`, `ProjectDocsDrawer.tsx`, `styles.css`, `vite.config.ts` | `0px` horizontal overflow trên Desktop `1440x900` & Mobile `390x844`; bundle phân tách `react` + `three` + lazy docs |
| **Security, Testing & Enterprise DevOps** | OWASP Strict CSP (`index.html`), `.NET 10` `[GeneratedRegex]` + `SHA256.HashData`, `TreatWarningsAsErrors`, architectural invariant tests, `OpenAPI 3.1.0`, multi-stage `Dockerfile` + `docker-compose.yml` healthcheck | `index.html`, `NovaMart.Api.csproj`, `MarketplaceEngineTests.cs`, `marketplaceEngine.test.ts`, `projectDocs.test.ts`, `Dockerfile` | `0` cảnh báo biên dịch; toàn bộ Vitest + xUnit + Playwright visual QA đạt 100% xanh |

---

## 2. Tư Duy Kiến Trúc Cấp Solution Architect / Architectural Rigor Demonstrated

### 1. Thiết Kế Hướng Bất Biến (Invariant-Driven Engineering)
Thay vì chỉ kiểm thử giao diện bề mặt, các quy tắc nghiệp vụ quan trọng nhất đều được mã hóa thành bất biến toán học và kiểm chứng tự động ở cả tầng backend lẫn frontend:
- **Bất biến tồn kho Flash Sale:** `0 <= Sold <= Quota` và `AcceptedOrders + RejectedConflict409 + RejectedDuplicateKey409 == AttemptedRequests`.
- **Bất biến tách đơn đa gian hàng:** `Sum(SubOrder.PayableVnd) == OrderGroup.GrandTotalVnd` (triệt tiêu thất thoát tiền lẻ khi phân bổ giảm giá sàn và NovaXu).
- **Bất biến Ký Quỹ Escrow:** Mọi vụ tranh chấp sau tất toán đều thỏa `FinalBuyerRefundVnd + FinalSellerPayoutVnd == EscrowAmountVnd` kèm nhật ký `AuditTrail` chỉ thêm mới (append-only).

### 2. Hợp Đồng Đồng Nhất Đa Ngôn Ngữ (Cross-Language Contract Parity)
- Định nghĩa nguồn chân lý duy nhất `tests/golden_vectors.json` cho cả 3 kịch bản xếp tầng voucher phức tạp (đơn 1 shop đủ 3 tầng + Xu, đơn đa shop có mức trần, và đơn dưới ngưỡng `MinSpendVnd`) cùng vector `EMVCo VietQR` + `CRC16-CCITT`.
- Cả **xUnit (`.NET 10`)** và **Vitest (`TypeScript`)** đọc trực tiếp cùng một tệp JSON này trong quy trình CI, đảm bảo báo giá trên trình duyệt luôn trùng khớp từng đồng với máy chủ thanh toán.
- Ghi lại các quyết định kiến trúc cốt lõi dưới dạng **ADR** (`ADR-001` và `ADR-002`) song hành cùng đặc tả `OpenAPI 3.1.0`.

### 3. Toán Học Đồ Họa & Kỹ Nghệ Trình Duyệt (WebGL2 Systems Engineering)
- Tự xây dựng 6 bộ điêu khắc sản phẩm 3D và nhân vật MC 3D bằng hình học tham số thay vì phụ thuộc tệp `.glb` nặng hàng chục MB — giúp thời gian tải trang tức thì và chạy 100% offline.
- Xử lý tận gốc vấn đề nghẽn trình duyệt trên máy không có GPU rời (hoặc môi trường headless SwiftShader) thông qua **pre-probe WebGL2 context**, **WebGL2 GPU Fence Sync**, **scroll-burst deferral** và **event-driven WebGL pausing** (`tvt:pause-bg-webgl`).

### 4. Kỷ Luật Kiểm Thử & Chống Hồi Quy (Regression-Proof Quality Gates)
- Tự động quét mã nguồn ngay trong unit test (`marketplaceEngine.test.ts` và `projectDocs.test.ts`) để bảo vệ các ranh giới kiến trúc: cấm `THREE.PointLight`, cấm `feGaussianBlur`, bắt buộc có `Content-Security-Policy`, bắt buộc có `tvt:pause-bg-webgl`, cấm emoji/dingbats và cấm chèn thẻ HTML thô trong bộ tài liệu.
- Nghiệm thu trực quan bằng Playwright trên cả khung nhìn Desktop (`1440x900`) và Mobile (`390x844`), xác nhận `0` console error, `0` page error và `0px` tràn ngang trước khi hoàn tất bàn giao.
