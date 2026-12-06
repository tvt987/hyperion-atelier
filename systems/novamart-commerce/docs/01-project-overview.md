# 01 — Tổng Quan Dự Án / Project Overview

> **NovaMart Live v4.0 Enterprise** — Sàn Thương Mại Điện Tử Đa Gian Hàng & Live-Commerce 3D Hiệu Năng Cao
> Multi-Vendor Marketplace, 3D Live-Commerce Studio & High-Concurrency Core (`.NET 10` + `React 19` + `Three.js`)

---

## 1. Bối Cảnh & Bài Toán Thực Tế / Real-World Domain Problem

### Tiếng Việt
Các siêu ứng dụng thương mại điện tử hiện đại kết hợp mô hình **Shopee Mall** (nhiều gian hàng, xếp tầng voucher phức tạp, tách đơn giao vận) và **TikTok Shop Live** (phát sóng trực tiếp, giỏ hàng vàng, săn deal theo giây) thường đối mặt với 4 bài toán kỹ thuật sống còn:

1. **Bán vượt tồn kho (Overselling) & Tiêu đúp Voucher khi Flash Sale đạt 5,000+ RPS:** Cơ chế đọc-trước-ghi-sau thông thường dễ gây ra race condition khiến `Sold > Quota`, hoặc người dùng/bot spam gửi lặp cùng một yêu cầu đặt hàng làm thất thoát ngân sách khuyến mãi.
2. **Độ phức tạp tài chính đa gian hàng (Multi-Seller Settlement):** Một giỏ hàng chứa nhiều Shop cần tính toán chính xác tuyệt đối bằng số nguyên VND qua 3 tầng mã giảm giá (Voucher Shop + Voucher Sàn + Freeship Xtra) kèm điểm thưởng NovaXu, tự động tách thành nhiều đơn con có mã vận đơn riêng nhưng vẫn xuất một mã thanh toán VietQR duy nhất.
3. **Khoảng cách niềm tin & Gian lận hoàn trả:** Người mua lo ngại hàng lỗi/không giống mô tả, trong khi chủ Shop lo ngại gian lận hoàn hàng. Hệ thống bắt buộc phải giữ tiền tại **Ký Quỹ Sàn (Escrow)** và cung cấp quy trình phân xử minh bạch dựa trên bằng chứng đối chiếu.
4. **Giới hạn trải nghiệm hình ảnh 2D tĩnh:** Ảnh sản phẩm phẳng làm tăng tỷ lệ hoàn hàng do sai kỳ vọng về màu sắc, vật liệu và cấu tạo linh kiện.

### English
Modern super-app marketplaces combining **Shopee Mall** (multi-vendor catalog, stacked promotions, sub-order splitting) and **TikTok Shop Live** (vertical broadcast shopping, pinned golden bag, real-time drops) must solve four mission-critical engineering challenges:

1. **Flash Sale Overselling & Voucher Double-Spending at 5,000+ RPS:** Naive read-then-write checkouts fail under burst traffic, producing `Sold > Quota` inventory leaks and duplicate promotion redemptions.
2. **Deterministic Multi-Seller Financial Settlement:** A single cart spanning multiple independent shops must apply 3-layer stacked discounts (Shop + Platform + Freeship) plus loyalty coins in exact integer VND, split totals cleanly into per-shop sub-orders, and produce a unified EMVCo/NAPAS247 VietQR payload.
3. **Buyer/Seller Trust & Dispute Arbitration:** Payments must remain locked in Platform Escrow until verified delivery or evidence-weighted dispute settlement with full audit traceability.
4. **Static 2D Merchandising Limits:** Flat photos fail to communicate material finish, colorway nuance, and internal engineering quality — driving avoidable returns.

---

## 2. Mục Tiêu Hệ Thống & Tính Năng Cốt Lõi / System Goals & Flagship Capabilities

| Miền Nghiệp Vụ / Domain | Năng Lực Thực Thi Trong Mã Nguồn / Implemented Capabilities | Tệp Cốt Lõi / Source Modules |
| :--- | :--- | :--- |
| **Multi-Vendor Marketplace** | 6 gian hàng Mall/Preferred (`NovaAudio`, `AeroStride`, `PulseGear`, `BaristaLab`, `Lumiere`, `UrbanCraft`), 18 SKU thuộc 6 ngành hàng, tìm kiếm tiếng Việt không dấu (`normalizeVietnamese`), 11 mã giảm giá 3 tầng. | `web/src/engine/catalogData.ts`, `marketplaceEngine.ts`, `MarketplaceStore.cs` |
| **3D Live-Commerce Studio** | Phòng phát sóng dọc 9:16 với nhân vật MC 3D **MC Bảo Trâm**, bàn đá marble, đèn ring light, bệ xoay sản phẩm 3D thực, 3 góc máy camera, chat trực tiếp tự động phản hồi theo tồn kho thực, giỏ hàng vàng 6 deal ghim. | `LiveHostStage3D.tsx`, `liveStudioHostBuilder.ts`, `LiveAndSellerViews.tsx` |
| **360-Degree 3D Product Lab** | 6 nguyên mẫu sản phẩm điêu khắc 3D PBR (`headphones`, `sneaker`, `smartwatch`, `espresso`, `speaker`, `perfume`), xoay kéo 360 độ, tách lớp linh kiện (`Explode 3D`), đổi phối màu trực tiếp và 3 bối cảnh ánh sáng. | `ProductStage3D.tsx`, `productSculptBuilder.ts`, `studioStageRuntime.ts` |
| **5,000+ RPS Flash Sale Guard** | Khóa lạc quan `RowVersion` + kiểm soát `Idempotency-Key` trả về `HTTP 409 Conflict` cho mọi request trùng khóa, lệch phiên bản hoặc hết suất; đi kèm phòng Lab stress-test 50-1,500 người mua đồng thời. | `FlashSaleConcurrencyEngine.cs`, `marketplaceEngine.ts`, `LiveAndSellerViews.tsx` |
| **Auth & Validated Checkout** | Đăng nhập/đăng ký 3 vai trò (`Buyer` / `Seller` / `Arbiter`), kiểm định SĐT Việt Nam, Email, địa chỉ hành chính, hóa đơn VAT (MST 10 chữ số), kiểm định thẻ Visa/MC thuật toán **Luhn**, Ví **NovaPay**, và **EMVCo VietQR**. | `AuthModal.tsx`, `CartCheckoutModal.tsx`, `accountAndDisputeEngine.ts`, `AuthCheckoutValidator.cs` |
| **7-State Escrow & Disputes** | Vòng đời Ký Quỹ 7 trạng thái, SLA phản hồi 48 giờ, đề xuất hoàn một phần, leo thang Trọng Tài Sàn với ma trận chấm điểm bằng chứng (Video Unbox, lệch cân ĐVVC, CCTV đóng gói) và nhật ký kiểm toán bất biến. | `DisputeCenterView.tsx`, `accountAndDisputeEngine.ts`, `DisputeResolutionEngine.cs` |
| **Multi-Shop Seller Center** | Quản trị tập trung 6 gian hàng: KPI doanh thu giải ngân vs tiền đang giữ Escrow, đẩy tiến độ giao vận 5 bước (`0 -> 4`), đăng bán SKU mới lên sàn tức thì, nhập kho và mở thêm suất Flash Sale. | `LiveAndSellerViews.tsx`, `MarketplaceStore.cs` |

---

## 3. Thế Giới Sống 3D & Đạo Diễn Hoạt Động / Living World 3D Actors & Live Choreography

### MC Bảo Trâm · NovaLive (`liveStudioHostBuilder.ts` + `LiveHostStage3D.tsx`)
Khác với các bản demo thương mại điện tử tĩnh, sân khấu Live của NovaMart vận hành một không gian trường quay 3D sống động với nhiều lớp chuyển động đồng bộ theo thời gian thực:

- **Nhân vật 3D MC Bảo Trâm:** Được điêu khắc thủ công hoàn toàn bằng hình học Three.js (`SphereGeometry`, `CylinderGeometry`, `CapsuleGeometry`, `TorusGeometry`) với áo blazer san hô, áo lụa trắng cổ V, vòng ngọc trai, tai nghe micro không dây và biểu cảm khuôn mặt đầy đủ (mắt có catchlight từ ring light, mi mắt, má hồng, môi cử động).
- **Biên đạo chuyển động liên tục (Continuous Choreography):**
  - *Head & Gaze Cadence:* Đầu gật nhẹ và quay góc tự nhiên theo hàm lượng giác đa tần (`elapsed * 1.1`, `2.1`, `0.8`).
  - *Expressive Lip-Sync:* Nhịp đóng mở môi mô phỏng hội thoại trực tiếp (`speechPulse = 0.55 + |sin(7.8t) * cos(3.1t)| * 1.35`).
  - *Natural Blinking Cycle:* Chu kỳ chớp mắt mỗi `3.4` giây (`blinkCycle > 3.24`) cho cảm giác sống động tự nhiên.
  - *Dual-Arm Presenter Gestures:* Tay trái vẫy chào khán giả trong khi tay phải chỉ hướng trực tiếp về phía sản phẩm 3D đang xoay trên bàn phát sóng.
- **Bối cảnh trường quay & Bệ sản phẩm (Live Turntable):** Bảng hiệu `ON AIR · MEGA LIVE 12.12 · NOVAMART STUDIO` vẽ bằng `CanvasTexture`, kệ trưng bày có dải LED phát sáng, đèn ring light tròn, micro condenser gắn cần boom và bàn xoay neon giữ mẫu 3D sản phẩm thực (nhấp nhô và xoay `0.85 rad/s`).
- **Luồng cạnh tranh Flash Sale thực tế (Live Traffic Director):** Trong tab Sàn Mua Sắm và Live, bộ mô phỏng lưu lượng (`off` / `normal` / `peak`) tạo nhịp giao dịch từ các tài khoản khách hàng thực khóa suất thành công (`HTTP 200`, tăng `RowVersion`) xen kẽ bot spam gửi trùng khóa (`bot.spam***`) bị chặn tức thì bằng `HTTP 409 DUPLICATE_KEY`.

---

## 4. Giá Trị Kinh Doanh & Hiệu Quả Kỹ Thuật / Business & Engineering ROI

| Chỉ Số / Metric | Cơ Chế Bảo Đảm / Engineering Mechanism | Giá Trị Thực Tế / Measurable Outcome |
| :--- | :--- | :--- |
| **Chống bán lố Flash Sale** | `RowVersion` + `Idempotency-Key` + khóa phân mảnh theo SKU | Đảm bảo tuyệt đối `Sold <= Quota` (`ZeroOversellVerified = true`) ở tải 5,000+ RPS |
| **Đồng nhất tài chính 2 ngôn ngữ** | Bộ test chuẩn `tests/golden_vectors.json` chạy song song C# `.NET 10` và TypeScript | 0 sai số làm tròn VND giữa Frontend Quote và Backend Settlement |
| **Bảo toàn dòng tiền Escrow** | Bất biến kế toán `FinalBuyerRefundVnd + FinalSellerPayoutVnd == EscrowAmountVnd` | Chống thất thoát tiền ký quỹ trong cả hòa giải một phần và phán quyết Trọng Tài |
| **Hiệu năng đồ họa đa thiết bị** | `StudioStageRuntime`: phát hiện GPU/SwiftShader, 0 PointLights, GPU Fence Sync, tự dừng WebGL khi mở modal | Giữ mượt 60 FPS trên GPU rời và không giật/đơ giao diện trên CPU SwiftShader |
| **Chi phí vận hành & Bảo mật** | 0 CDN ảnh bên ngoài, 0 thư viện thừa, OWASP Strict CSP trong `index.html` | Triển khai tĩnh 0 VND/tháng cho web + container `.NET 10` gọn nhẹ cổng `8085` |
