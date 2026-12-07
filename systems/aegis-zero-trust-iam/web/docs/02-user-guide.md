# 02 — Hướng Dẫn Sử Dụng / Interactive User Guide

## 1. Khởi Động Nhanh & Điều Hướng Thanh Tiêu Đề / Studio Masthead & Quick Start

Khi truy cập ứng dụng **Aegis Zero-Trust IAM**, màn hình chính hiển thị bố cục hai cột phía trên nếp gấp (above-the-fold): **Pháo đài 3D SPIFFE mTLS (`CitadelStage3D`)** ở bên trái và **Thanh Điều Khiển Cô Lập Tác Chiến (`control-rail`)** ở bên phải, phía dưới là **Bàn Kiểm Định Chuyên Sâu (`WorkbenchDeep`)** với 4 phân hệ kỹ thuật.

### Thanh Tiêu Đề Studio (`studio-masthead`)
- **4 Góc Nhìn Camera 3D (Camera Presets):** Chuyển mượt theo nội suy hàm mũ (`1 - exp(-5.8 * dt)`):
  - `Citadel Hero` (phím `1`): Góc nhìn tổng thể toàn pháo đài `[0, 10.2, 20.8]`.
  - `Breach Ring` (phím `2`): Cận cảnh vành đai chặn xâm nhập và đài chỉ huy `[5.2, 4.8, 14.2]`.
  - `Crown HSM` (phím `3`): Tập trung vào lõi HSM trung tâm và vòm bảo vệ `[0.6, 4.1, 6.0]`.
  - `Top-Down` (phím `4`): Góc nhìn đồ thị từ trên xuống quan sát đủ 5 vòng đồng tâm `[0, 20.8, 4.1]`.
- **Ánh Sáng Môi Trường (`Daylight` / `Audit Dusk`, phím `D`):** Chuyển đổi tức thì giữa hai bộ ánh sáng PMREM được dựng sẵn (`ClinicalDaylightPMREM` ban ngày và `AtelierSoftboxPMREM` kiểm toán ban đêm) với độ trễ dựng lại 0ms.
- **`Policy Workbench`:** Cuộn thẳng xuống Bàn Kiểm Định Chuyên Sâu (tự mở tab Ma trận Ưu tiên Chính sách & Chuỗi SVID).
- **`Docs & Tech` / `Tài Liệu`:** Mở trình đọc tài liệu kỹ thuật tích hợp (4 tab tài liệu độc lập, tự động tạm dừng WebGL nền qua sự kiện `tvt:pause-bg-webgl` để tiết kiệm 100% GPU khi đọc).
- **Chuyển Ngôn Ngữ (`EN` / `VI`, phím `L`):** Chuyển đổi song ngữ toàn bộ giao diện, nhãn pha 3D, bảng phân tích và chú giải.
- **Phím Tắt (`?`):** Mở hộp thoại tra cứu nhanh toàn bộ phím tắt bàn phím.

---

## 2. Điều Khiển Sân Khấu 3D & Tương Tác Trực Tiếp / 3D Stage Controls & Direct Raycasting

Sân khấu `CitadelStage3D` được thiết kế chuẩn chống kẹt cuộn (**Anti-Scroll-Trap**):

1. **Xoay Quỹ Đạo (Orbit Drag):** Giữ chuột trái và kéo trên khung 3D để xoay góc quan sát với độ giảm chấn mượt (`dampingFactor = 0.07`).
2. **Cuộn Trang Tự Nhiên & Thu Phóng Có Điều Kiện (Modifier-Gated Zoom):**
   - Lăn con lăn chuột bình thường sẽ **luôn cuộn trang web mượt mà** (`controls.enableZoom = false`).
   - Để thu phóng khung 3D, giữ **`Ctrl` / `Meta` / `Alt` + Cuộn chuột**, hoặc nhấn trực tiếp nút **`+`**, **`-`**, và **`Reset`** (phím `R`) ở góc dưới bên phải sân khấu.
3. **Chế Độ Mặt Cắt Kiến Trúc (`Cutaway`, phím `C`):** Kích hoạt shader `SectionCutawayGLSL`, cắt ngang trống bảo vệ lõi HSM (`cutHeight = 1.72`) với viền cắt màu đồng phay, đồng thời đưa camera về góc `Crown HSM` để quan sát trực diện 3 HSM gốc bên trong.
4. **Di Chuột & Nhấn Chọn Khối 3D (3D Hover Callout & Click-to-Mutate):**
   - **Di chuột (Hover)** qua bất kỳ khối nào trong 27 khối trụ: hiển thị thẻ định vị nổi theo tọa độ màn hình (ID nút, tên, SPIFFE URI, quan hệ yêu cầu, TTL SVID, và trạng thái `ENTRY BREACH` / `COMPROMISED` / `CROWN PROTECTED` / `SPIFFE VERIFIED`).
   - **Nhấn chuột (Click)** vào khối bất kỳ: cập nhật thẻ **Khối Đang Chọn (`Selected Monolith`)** ở thanh bên phải. Nếu khối thuộc **Vòng 0 (Edge Identity)**, hệ thống tự động đổi điểm xâm nhập sang danh tính đó và kích hoạt mô phỏng tấn công ngang tức thì.
5. **Dải Chỉ Số Thời Gian Thực Trên Sân Khấu:**
   - Góc trên trái: Trạng thái lưới (`ACTIVE LATERAL BREACH` hoặc `VERIFIED SPIFFE mTLS`) và đồng hồ hiệu năng trực tiếp (`FPS · ms | GPU/SW`).
   - Góc dưới trái: 4 chỉ số cô lập trực tiếp: **Giảm Bán Kính (`-90.9%`)**, **Tài Sản Lộ (`2/22`)**, **Kho Lõi An Toàn (`11/11`)**, và **Vòng Đời SVID (`15m`)**.

---

## 3. Điều Phối Kịch Bản Phần Cứng Mật Mã 4 Pha & Tham Quan 4 Điểm / 4-Phase Choreography & Guided Tour

Ngay bên dưới khung 3D là thanh **`LIVE CHOREOGRAPHY` (`stage-director-bar`)** điều khiển trực tiếp `CitadelActivityDirector`, kết hợp thanh công cụ **`Tour`** (phím `T`, 4 góc máy điện ảnh đồng bộ pha) và **`Sound`** (phím `M`, âm thanh Web Audio thủ tục tắt mặc định). Bạn có thể chọn thủ công từng pha hoặc bật/tắt chế độ tự động tuần hoàn (`Auto-Cycle: ON/OFF`):

| Pha / Phase | Mã & Thời Lượng | Chế Độ Phần Cứng | Diễn Biến Trên Sân Khấu 3D / What Happens Live |
| :--- | :--- | :--- | :--- |
| **01 SVID Courier** | `svid-issue` (`8.5s`) | `svid-courier-attest` | Tia cấp phát SVID xanh ngọc truyền từ lõi HSM sang Cổng Quang Kiểm Định SVID; 4 con thoi SVID xoay vòng chứng chỉ X.509 xanh ngọc bích (`TTL 15m · ECDSA-P384`). |
| **02 Hex-Laser Gate** | `mtls-verify` (`8.0s`) | `hex-laser-gate-scan` | Cặp Tháp Laser Lục Giác mở rộng mống mắt, tăng tốc vòng chuẩn trực đồng và quét quạt laser lục lam/ngọc bích bám theo 4 con thoi lướt qua 3 cổng xác thực mTLS (`r = 7.95`). |
| **03 Quarantine Drop** | `rogue-trap` (`9.0s`) | `magnetic-cage-drop` | Lồng Cách Ly Từ Tính 6 ngàm tự động hạ từ trên không (`y=3.68 -> 2.58`), kẹp chặt nút workload xâm nhập vào bệ neo (`-1.85, +9.25`) cùng màn lưới lục giác và cặp tia khóa đỏ thẫm từ 2 tháp laser. |
| **04 Key Rotate & Seal** | `citadel-lock` (`8.0s`) | `key-rotation-seal` | Lồng cách ly thu hồi lên vị trí trực chiến, sóng xoay khóa TTL ngắn hạn chuyển 4 vòng chứng chỉ con thoi sang xung hổ phách rồi bật xanh ngọc bích; Ấn Vương Miện Ngọc Bích niêm phong 11/11 kho lõi. |

- Nhấn chọn bất kỳ nút pha nào sẽ **tự động tắt `Auto-Cycle`** để bạn quan sát kỹ pha đó mà không bị chuyển cảnh đột ngột.
- Nhấn nút **`Tour`** (hoặc phím `T`) để di chuyển mượt qua 4 điểm nhìn điện ảnh: `01 Twin Hex-Laser Turrets & Optical SVID Gate`, `02 SPIFFE CA Vault & Courier Transit Arc`, `03 Drop-Down Magnetic Quarantine Vault Cage`, và `04 Zero-Trust Citadel & Key Rotation Seal`.
- Nhấn nút **`Auto-Cycle`** để tiếp tục chu trình 4 pha liên tục (33.5 giây/chu kỳ).

---

## 4. Quy Trình Mô Phỏng Tấn Công Trên Thanh Điều Khiển Phải / Tactical Containment Rail

Thực hiện quy trình 4 bước để đối chiếu hiệu quả Zero-Trust ngay trên màn hình chính:

1. **Bật / Tắt Xâm Nhập (`Inject Stolen Credential` / `Restore Steady mTLS`, phím `Space`):** Chuyển đổi giữa trạng thái vận hành mTLS sạch và kịch bản kẻ tấn công đánh cắp phiên đăng nhập. Khi có tấn công bị chặn, 16 vách ngăn bọc thép nhô lên khỏi rãnh sàn và vòm `AirlockGateShockwaveGLSL` phát sóng xung kích đỏ thẫm tại điểm va chạm.
2. **So Sánh 3 Kiến Trúc Bằng 1 Cú Nhấn:**
   - **`Zero-Trust`:** Bật đủ SPIFFE mTLS + FIDO2 Passkey Step-Up + Zanzibar ReBAC. Với `user:dave`, chỉ 2/22 tài sản bị chạm tới và 0/11 kho lõi bị lộ.
   - **`Partial RBAC`:** Tắt ReBAC chi tiết và FIDO2 Step-Up, chỉ giữ mTLS cơ bản và cổng HSM vòng 4 -> bán kính tấn công mở rộng mạnh sang các microservice và kho dữ liệu vòng 3.
   - **`Flat VPN`:** Toàn bộ vách ngăn hạ xuống, vòm bảo vệ sụp đổ, 0 điểm chặn nội bộ -> kẻ tấn công quét sạch `22/22` tài sản và `11/11` kho lõi (điểm rủi ro đồ thị `100.0`).
3. **Thay Đổi Tham Số Kịch Bản:**
   - **Compromised Identity:** Chọn 1 trong 5 danh tính Vòng 0 (`user:dave`, `user:bob`, `user:carol`, `user:alice`, `workload:ci-runner`).
   - **Stolen Auth Factor:** Thử từ `SMS OTP (18.5)` và `App TOTP (46.0)` đến `Passkey (97.2)`, `FIDO2 HW (99.4)` và `SPIFFE (99.7)` để thấy tác động lên cổng `FIDO2_PASSKEY_STEPUP`.
   - **SVID Rotation TTL:** Tăng từ `15m SPIFFE` lên `60m OIDC`, `24h IAM`, hoặc `90d Static`. Lưu ý: khi TTL vượt trần chính sách `60 phút` trong chế độ Zero-Trust, cổng `SPIFFE_SVID_TTL` lập tức chặn đứng các bước nhảy tiếp theo.
4. **Theo Dõi Bảng `Containment Intercepts`:** Xem danh sách trực tiếp các cạnh bị chặn (`from -> to`), mã cổng chặn (`SPIFFE_MTLS_MESH`, `SPIFFE_SVID_TTL`, `FIDO2_PASSKEY_STEPUP`, `ZANZIBAR_REBAC`) và lý do chặn chi tiết.

---

## 5. Sử Dụng 4 Phân Hệ Của Bàn Kiểm Định Chuyên Sâu / Deep Engineering Workbench

Cuộn xuống vùng `#deep-workbench` (hoặc nhấn `Policy Workbench` trên thanh tiêu đề) để sử dụng 4 tab chuyên sâu:

### Tab 1: `Zanzibar ReBAC` (Đánh Giá Đồ Thị Quan Hệ)
- **Thử nhanh 4 kịch bản mẫu (Presets):**
  - `Bob -> Ledger DB`: Chứng minh duyệt bắc cầu qua nhóm (`user:bob -> group:payments-eng#member -> vault:ledger-db`) với caveat `valid_spiffe_svid`.
  - `Contractor -> HSM`: Chứng minh `user:dave` bị từ chối `quorum_signer` trên `vault:kms-root-hsm`.
  - `Alice -> Root HSM`: Chứng minh `user:alice` được phép khi bật đủ `SPIFFE mTLS Verified` + `FIDO2 Passkey AAL3` (tắt một trong hai ô sẽ fail-closed ngay).
  - `Cycle Guard Test`: Tiêm chu trình nhóm `group:alpha#member <-> group:beta#member` cho `user:ghost` và quan sát trạng thái `CYCLE BROKEN` không treo trình duyệt.
- **Tiêm Bộ Quan Hệ Tùy Chỉnh (`Inject Relation Tuple`):** Nhập `(Subject, Relation, Object, Caveat)` rồi nhấn `Add Tuple` — bộ quan hệ mới đồng bộ ngay vào cả bộ kiểm tra ReBAC, mô phỏng 3D và trình xuất OpenFGA! Nhấn `Reset Defaults` để trở về 29 bộ mặc định.

### Tab 2: `Policy & SVID Chain` (Ưu Tiên Chính Sách & Chuỗi Chứng Chỉ mTLS)
- **Cột trái — Policy Precedence Verdict:** Nhập Subject, Action, Resource, danh sách Groups phân tách dấu phẩy và các cờ mTLS / Passkey AAL3 / ReBAC / TTL. Thử preset **`Explicit Deny Override`** để kiểm chứng quy tắc `DENY-CONTRACTOR-CROWN-VAULTS` luôn thắng quy tắc `ALLOW-PAYMENTS-LEDGER-MTLS` dù ReBAC = OK.
- **Cột phải — SPIFFE mTLS Chain Verification:** Kiểm định trực tiếp SAN URI, chọn Root CA (`aegis-root-ca-p384` hợp lệ vs `mitm-rogue-ca` bị từ chối `UNTRUSTED_ROOT_CA`), trần TTL (`15m`/`60m`/`120m`), thời gian đã trôi qua (`300s` tươi, `500s` kích cờ `ROTATION DUE` vì qua mốc 50% TTL, `950s` hết hạn `SVID_EXPIRED`), và ô đánh dấu thu hồi chứng chỉ CRL/OCSP (`SVID_REVOKED`).

### Tab 3: `Blast & Phishing` (Phân Tích Bán Kính & Ma Trận NIST)
- Xem 2 biểu đồ SVG phân tích sắc nét: **Bán kính tài sản & kho lõi (Flat VPN vs Zero-Trust)** và **Thang đo Log10 cửa sổ phơi bày SVID** kèm xác suất khai thác `P(exploit)`.
- Đọc bảng đối chiếu 6 phương thức xác thực **NIST SP 800-63B** (dòng đang chọn được tô nổi).
- Đối chiếu song song bảng **Đường Xâm Nhập (`Reachable Paths`)** kèm thiệt hại USD và bảng **Cổng Đã Chặn (`Blocked Containment Gates`)** kèm thời gian cô lập trung bình.

### Tab 4: `Rego / OpenFGA / PDF` (Xuất Policy-as-Code & In Kiểm Toán)
- Tùy biến **SPIFFE Trust Domain** (mặc định `aegis.corp`), **Max X.509 SVID TTL** (`5m`, `15m`, `30m`, `60m`), cờ yêu cầu FIDO2 AAL3 trên kho lõi và cờ bắt buộc mTLS Đông-Tây.
- Chuyển qua lại 3 tab mã nguồn: **`OpenFGA 1.1 DSL`**, **`OPA Rego v1`**, và **`SPIFFE Bundle JSON`**.
- Nhấn **`Copy Code`** để sao chép, **`Download`** để tải tệp (`.fga`, `.rego`, `.json`), hoặc **`Print A4 Audit PDF`** ở góc trên phải Bàn Kiểm Định để in báo cáo kiểm toán chuẩn A4.

---

## 6. Bảng Phím Tắt Studio / Studio Keyboard Shortcuts

Mọi phím tắt đều được bảo vệ chống xung đột khi đang gõ trong `INPUT`, `TEXTAREA`, `SELECT` hoặc phần tử `contentEditable`, và tự động tạm ngừng khi đang mở Trình Đọc Tài Liệu (`ProjectDocsDrawer`):

| Phím / Key | Chức Năng / Action |
| :---: | :--- |
| `1` - `4` | Chuyển nhanh 4 góc nhìn Camera 3D (`Citadel Hero`, `Breach Ring`, `Crown HSM`, `Top-Down`) |
| `Space` | Bật / Tắt mô phỏng tấn công di chuyển ngang (`Inject Stolen Credential` / `Restore Steady mTLS`) |
| `C` | Bật / Tắt chế độ mặt cắt kiến trúc lõi HSM (`SectionCutawayGLSL`) |
| `D` | Chuyển đổi ánh sáng `Daylight` (Ban ngày) / `Audit Dusk` (Kiểm toán tối) |
| `R` | Đặt lại góc nhìn Camera 3D về vị trí mặc định |
| `L` | Chuyển ngôn ngữ giao diện `EN` / `VI` |
| `?` | Mở / Đóng bảng hướng dẫn phím tắt |
| `Esc` | Đóng hộp thoại phím tắt hoặc trình đọc tài liệu đang mở |
