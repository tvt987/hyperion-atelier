# 02 · Hướng Dẫn Sử Dụng / User Guide — Ledger SEPA ISO v3.0

> **Hướng dẫn thao tác tương tác từng bước: Sân khấu 3D Frankfurt ECB, Đạo diễn 4 pha Living World, Bàn điều phối SEPA Instant & 4 phân hệ Phân tích Chuyên sâu**
> **Step-by-step interactive walkthrough covering the 3D Frankfurt ECB Clearing Stage, 4-phase Living World choreography, Corridor Desk, and Deferred Deep Workbench**

---

## 1. Bố Cục Không Gian Làm Việc / Workspace Layout Overview

Khi mở ứng dụng **Ledger SEPA ISO v3.0**, giao diện được tổ chức thành 3 vùng rõ ràng không chồng lấn:

1. **Thanh Tiêu Đề Cố Định (Sticky Masthead — `sepa-topbar`)**:
   - Biểu trưng dự án `Ledger SEPA ISO v3.0` cùng nhãn quy chuẩn `EPC SCT INST 2025 / ISO 20022`.
   - Đèn trạng thái `TIPS RTGS ENGINE READY`.
   - Nút **Docs & Tech / Tài Liệu Dự Án** mở bộ hồ sơ kỹ thuật tương tác 4 phần (tự động tạm dừng WebGL nền để tiết kiệm GPU trong lúc đọc).
   - Nút **Shortcuts (`?`)** mở bảng phím tắt Studio và bộ chuyển ngữ tức thì **EN / VI**.
2. **Khu Vực Sân Khấu Chính Trên Nếp Gấp (Above-the-Fold Hero Split)**:
   - **Bên trái (~69% chiều rộng desktop)**: Sân khấu 3D WebGL2 Frankfurt ECB (`ClearingHub3D`) cao `604px`, thanh HUD chế độ phía trên, thanh đạo diễn 4 pha Living World và thanh góc máy camera ở đáy.
   - **Bên phải (~31% chiều rộng desktop)**: Bàn điều phối **SEPA Instant Corridor Desk** hiển thị 4 KPI trực tiếp, bảng chọn 10 ngân hàng Cánh Bắc/Cánh Nam, 5 nút kích hoạt kịch bản quy tắc và biên lai `pacs.002` trực tiếp.
3. **Bàn Phân Tích Chuyên Sâu Tải Theo Nhu Cầu (Below-the-Fold Deferred Deep Workbench)**:
   - Nằm phía dưới sân khấu 3D và được tách chunk tải lười (`workbench-deep`, `0 B` tải tại `T=0`). Nhấp bất kỳ nút thẻ nào (`03 Liquidity Netting`, `02 SCT Inst <10s Pipeline`, `01 3D Clearing & AML Graph`, `04 ISO 20022 XML Export`) hoặc nhấn phím `1–4` để mở rộng tức thì.

---

## 2. Điều Khiển Sân Khấu 3D & Camera / 3D Stage & Camera Controls

### Thao tác chuột & cảm ứng (Pointer & Modifier-Gated Zoom)
- **Xoay góc nhìn (Orbit)**: Nhấn giữ chuột trái và kéo trên vùng canvas 3D (giới hạn phương vị `+/-0.85 rad`, góc cực `-0.32..+0.38 rad` với giảm chấn mũ mượt `1 - exp(-10.5 * dt)`).
- **Thu phóng an toàn (Zoom — Không chiếm cuộn trang)**:
  - Cuộn con lăn chuột bình thường sẽ **cuộn trang web tự nhiên** (không bị kẹt trên canvas).
  - Giữ **`Ctrl + Cuộn`** (hoặc `Cmd/Alt + Cuộn`), hoặc bấm trực tiếp hai nút **`+`** / **`-`** ở góc dưới phải canvas để phóng to/thu nhỏ (`0.62x` đến `1.48x`).
- **Tương tác nhấp chọn 3D (3D Raycast Pick, ngưỡng dịch chuyển `< 6px`)**:
  - **Nhấp vào bất kỳ tòa nhà ngân hàng nào trong 2x5 Euro-Corridor**: Tự động luân phiên gán ngân hàng đó làm **Bên gửi (`DBTR`)** hoặc **Bên nhận (`CDTR`)** và phát ngay một lệnh `pacs.008` trị giá `EUR 58.400,00` kèm tia hồ quang sáng trực tiếp giữa hai tòa tháp.
  - **Nhấp vào Máy Ép Bù Trừ Cơ Khí (Mechanical Netting Press)**: Kích hoạt ngay chế độ **Multilateral Netting (`-76.3%`)** và đưa góc máy về trục bù trừ.
  - **Nhấp vào Lăng Kính Quang Học AML (Optical AML Prism) hoặc Buồng Laser Đỏ AML Cage**: Kích hoạt ngay chế độ **AML Quarantine (`RR04`)** và đưa camera tới góc `AML Cage`.
  - **Nhấp vào Hầm Lõi ECB TIPS Vault**: Di chuyển camera tới góc `ECB Core` (`TIPS_VAULT`) và bật/tắt chế độ **Section Cutaway** để quan sát trục lõi cobalt cùng 3 vòng gimbal bên trong.

### Thanh HUD Chế Độ, Ánh Sáng & 4 Góc Máy Camera
- **3 Chế độ sân khấu (Top-Left HUD)**: `Gross Clearing` (Thanh toán gộp tia xanh cobalt), `Multilateral Netting` (Bù trừ đa phương trục vàng `-76.3%`), `AML Quarantine` (Cách ly vòng rửa tiền `RR04`).
- **Chuyển ánh sáng & Mặt cắt (Top-Right HUD)**:
  - `Night Audit` / `Daylight D65`: Chuyển tức thì giữa ánh sáng ban ngày Frankfurt D65 (`ClinicalDaylightPMREM`) và chế độ Kiểm toán đêm 21:00 (`ObsidianLabPMREM`) có đèn nội thất văn phòng ấm.
  - `Section Cutaway`: Bật mặt phẳng cắt kiến trúc `SectionCutawayGLSL` với viền cắt màu vàng hổ phách trên hầm lõi ECB.
  - `Deep Workbench`: Mở nhanh Bàn Phân tích Chuyên sâu ở thẻ Bù trừ Thanh khoản.
  - Nhãn Telemetry góc phải: Hiển thị tốc độ khung hình thực và bậc dựng (`GPU` hoặc `SW` cho SwiftShader).
- **4 Góc máy Camera (Bottom-Right Strip)**: `Promenade` (Toàn cảnh đại lộ 2x5), `ECB Core` (Cận cảnh lõi TIPS Vault), `Netting Spine` (Trục nén thanh khoản vàng), `AML Cage` (Buồng cách ly 4 bước), cùng các nút `Pause 3D / Play 3D` và `Reset Cam`.

---

## 3. Đạo Diễn Kịch Bản Living World 4 Pha / 4-Phase Living World Choreography

Thanh **Living Clearing Choreography** nằm ngay dưới khung 3D cho phép theo dõi tự động (chu kỳ trọn vòng **24,8 giây**) hoặc khóa thủ công từng pha nghiệp vụ:

| Pha / Phase | Mã Nút & Màu | Thời Lượng | Diễn Biến Thực Thể 3D / 3D Actor Choreography |
| :--- | :--- | :--- | :--- |
| **01 Rail-Shuttle Ingest** | `01` · Cobalt | `5.8s` | 4 tàu con thoi ray đồng–sứ lướt tốc độ cao dọc vòng ray Eurosystem nạp lệnh `pacs.008`; Lăng Kính AML quét tia laser cobalt và màn hình TARGET2 hiển thị `RAIL ACTIVE`. |
| **02 Netting Press** | `02` · Gold | `6.2s` | Máy Ép Bù Trừ Cơ Khí hạ bàn ép thủy lực, khép hai ngàm đồng và xoay nhanh 8 bánh răng giảm tốc (`InstancedMesh`), nén thanh khoản gộp `-76.3%` về trạng thái cân bằng tổng 0 (`Sum Ni = 0.00 EUR`). |
| **03 AML Prism Scan** | `03` · Crimson | `6.8s` | Lăng Kính Quang Học AML tăng tốc xoay vòng vernier, phóng chùm tia khóa hổ phách–đỏ thẫm sang Cổng Khiên AML giữ chặt con thoi `RR04` trong khi luồng sạch vượt qua `< 1.4s`. |
| **04 TARGET2 Finality** | `04` · Emerald | `6.0s` | Màn hình chuyển `ACSC SEALED`; Vương miện Niêm phong Ngọc lục bảo trên đỉnh ECB Vault sáng rực, phát sóng xung quyết toán không thể hủy ngang và nhuộm xanh toàn bộ tàu ray con thoi. |

- Nhấp nút **`Tour`** (phím `T`) để khởi chạy hành trình camera mượt 4 điểm nhìn (**01 Lăng Kính AML & Tàu Ray Con Thoi** -> **02 Máy Ép Bù Trừ & Lõi Kho ECB** -> **03 Tia Khóa AML & Cổng Khiên** -> **04 Toàn Cảnh Sảnh Frankfurt**).
- Nhấp nút **`Sound: OFF / Sound: ON`** (phím `M`) để kích hoạt tùy chọn âm thanh Web Audio tổng hợp thuần (`0` tệp ngoài) đồng bộ nhịp tàu ray, khóa bánh răng máy ép bù trừ, quét laser AML và chuông chốt quyết toán TIPS.
- Nhấp nút **`Auto: ON / Auto: OFF`** (`data-testid="director-auto-toggle"`) để bật lại vòng chạy tự động hoặc giữ cố định ở một pha phục vụ thuyết trình/kiểm toán.

---

## 4. Quy Trình Bàn Điều Phối SEPA Tức Thời / Corridor Desk Workflows

Bên phải sân khấu 3D, **SEPA Instant Corridor Desk** cung cấp luồng thao tác 1 chạm:

1. **Giám sát 4 KPI thời gian thực**:
   - `E2E Clearing Latency`: Xanh khi `< 10.000 ms`, đỏ thẫm nếu vi phạm trần EPC.
   - `Multilateral Netting Saved`: Phần trăm vốn dự trữ giải phóng (`-76.3%` trên lô Frankfurt Morning Peak).
   - `AML Graph Quarantine`: Số giao dịch bị cách ly và mã lý do (`RR04` hoặc `OK`).
   - `Active Corridor Volume`: Tổng khối lượng thanh toán của kịch bản hiện tại tính theo nghìn EUR.
2. **Chọn tuyến ngân hàng nhanh (2x5 Pavilions)**: Nhấp các nút quốc gia ở **North Wing (`DE, FR, NL, ES, IT`)** hoặc **South Wing (`BE, AT, IE, PT, FI`)** để đổi cặp `DBTR -> CDTR`.
3. **5 Nút Kích Hoạt Kịch Bản Quy Tắc & Stress Test**:
   - **`Dispatch pacs.008 (<1.8s)`**: Chạy giao dịch hợp lệ `EUR 64.500,00` (Siemens -> Airbus), tải `1.0x`, trả về `ACSC`.
   - **`Run Netting (-76.3%)`**: Nạp lô `frankfurt_peak`, chuyển sân khấu sang trục bù trừ vàng và camera `Netting Spine`.
   - **`Over-Limit EUR 100,001 (AM02)`**: Kiểm thử vượt trần EPC `EUR 100.000,00`, trả về `RJCT · AM02` và đổi màu hồ quang sang đỏ.
   - **`SLA Timeout >10s (TM01)`**: Đặt hệ số tải mạng `14.5x` khiến độ trễ vượt `10.000 ms`, kích hoạt từ chối `RJCT · TM01`.
   - **`4-Hop AML Ring (RR04)`**: Kích hoạt kịch bản `layering_ring` với `Auto-Quarantine` bật sẵn, đưa camera thẳng vào Buồng AML và cô lập toàn bộ 4 giao dịch rửa tiền.

---

## 5. Hướng Dẫn 4 Thẻ Bàn Phân Tích Chuyên Sâu / Deep Workbench Tabs

### Thẻ 03 · Bộ Giải Bù Trừ Thanh Khoản (`Liquidity Netting Solver`)
- Chuyển giữa 3 lô nghĩa vụ liên ngân hàng: **Frankfurt Morning Peak** (`16` nghĩa vụ, `10` ngân hàng, `-76.3%`), **Cross-Border Eurozone Rush** (`16` nghĩa vụ), và **Circular Gridlock Resolution** (`9` nghĩa vụ giải tỏa tắc nghẽn vòng tròn).
- Quan sát biểu đồ cột SVG so sánh **Gross RTGS**, **Bilateral Net**, và **Multilateral TIPS Net**, huy hiệu xác thực bảo toàn `Sum Ni = EUR 0.00`, danh sách các chu trình 2–3 ngân hàng bị triệt tiêu và bảng vị thế chi tiết từng ngân hàng (`NET PAYER`, `NET RECEIVER`, `BALANCED`).

### Thẻ 02 · Luồng SCT Inst `<10s` & Kiểm Định IBAN (`SCT Inst <10s Pipeline`)
- Tự chỉnh ngân hàng khởi tạo/thụ hưởng, tên đơn vị, số IBAN, giá trị EUR, thanh trượt **TIPS Network Load Multiplier** (`0.6x` đến `15.0x`, bước `0.5x`), nội dung chuyển khoản và hộp kiểm **Enforce EPC EUR 100,000 SCT Inst Limit**.
- Dùng 5 nút tiêm lỗi nhanh ở góc trên thẻ:
  - `Generate Valid Mod-97 IBANs`: Sinh cặp IBAN mới đạt `Mod-97 = 1`.
  - `Corrupt Check Digit (AC01)`: Phá hỏng 2 chữ số kiểm soát IBAN để quan sát chẩn đoán số dư Mod-97 khác `1` và mã từ chối `AC01`.
  - `Inject OFAC Fuzzy Name (RR04)`: Tiêm tên sai chính tả có chủ đích `"Vektr Ofshore Holding"` để kích hoạt bộ so khớp mờ OFAC/EU (`RR04`).
  - `Exceed 100k Ceiling (AM02)` & `SLA Timeout >10s (TM01)`.
- Đọc biểu đồ **End-to-End Clearing Latency Waterfall (ms)** 5 chặng so với vạch mục tiêu `1.800 ms` và trần cứng `10.000 ms`.

### Thẻ 01 · Đồ Thị Bù Trừ & Sàng Lọc AML (`3D Clearing & AML Graph`)
- Chuyển nhanh giữa 4 kịch bản giám sát: `Normal Euro Clearing`, `Inject 4-Hop AML Ring` (`AML-RING-901..904`), `Inject Smurfing (<10k)` (4 lệnh chia nhỏ `9.410–9.840 EUR` trong `112s` tới cùng tài khoản thụ hưởng), và `OFAC / EU Fuzzy Hit` (`"Nordic Shel Syndicate GmbH"`, `"Kaspian Maritim Trade"`).
- Bật/tắt nút `Auto-Quarantine: ENGAGED / MONITOR` để so sánh chế độ chặn tự động (`RJCT RR04 QUARANTINED`) với chế độ chỉ cảnh báo (`AML ALERT`) trên bảng sổ cái lệnh `pacs.008 -> pacs.002`.

### Thẻ 04 · Xuất Bản Tin XML Chuẩn ISO 20022 (`ISO 20022 XML Export`)
- Chuyển đổi giữa **`pacs.008.001.08`** (Chuyển khoản liên ngân hàng `FIToFICstmrCdtTrf`) và **`camt.053.001.08`** (Sao kê tài khoản `BkToCstmrStmt` với số dư đầu kỳ `OPBD` và cuối kỳ `CLBD`).
- Tích chọn `Include Active Pipeline Payment` để gộp giao dịch vừa nhập ở Thẻ 02 vào lô XML.
- Kiểm tra 4 dấu xác nhận tuân thủ EPC (`LclInstrm/Cd = INST`, `ChrgBr = SLEV`, `Mod-97 = 1`, thoát ký tự UTF-8 XML an toàn), sau đó bấm **`Copy XML`** hoặc **`Download .xml`**.

---

## 6. Phím Tắt Studio & Khởi Chạy Cục Bộ / Shortcuts & Local Startup

| Phím / Key | Chức Năng / Action | Ghi Chú / Notes |
| :--- | :--- | :--- |
| `1` – `4` | Mở và chuyển đổi 4 thẻ Deep Workbench | Tự động bỏ qua khi đang gõ trong `INPUT`, `TEXTAREA`, `SELECT` hoặc khi mở Hộp Tài Liệu |
| `Space` | Tạm dừng / Tiếp tục mô phỏng 3D (`Play / Pause`) | Dừng chuyển động tàu ray con thoi, lăng kính AML, máy ép bù trừ và vòng quay |
| `T` | Bật / Tắt Tour 4 điểm nhìn 3D (`Guided Tour`) | Tự động lướt camera mượt qua 4 cụm khí tài trọng tâm, hủy ngay khi kéo chuột |
| `M` | Bật / Tắt âm thanh phòng thanh toán ECB (`Audio Foley`) | Tắt mặc định (`0` AudioContext), tự tắt tiếng khi mở Tài Liệu hoặc ẩn tab |
| `R` | Đặt lại góc máy 3D về `Promenade` mặc định | Tắt `Section Cutaway` và đặt lại góc xoay/thu phóng |
| `L` | Chuyển nhanh song ngữ `EN / VI` | Cập nhật tức thì toàn bộ nhãn UI và bảng điều khiển |
| `?` | Bật / Tắt bảng chú giải phím tắt | Hiển thị popover phím tắt ở góc dưới phải |
| `Esc` | Đóng Hộp Tài Liệu Dự Án hoặc Popover Phím Tắt | Khôi phục vòng lặp WebGL 3D ngay khi đóng Tài Liệu |

### Khởi chạy nhanh môi trường cục bộ / Local Quick Start

```bash
# 1. Chay .NET 10 Minimal API & bo kiem thu xUnit (cong 5056)
cd services/sepa-clearing-dotnet
dotnet test LedgerSepa.sln -c Release --nologo
dotnet run --project src/LedgerSepa.Api --urls http://localhost:5056

# 2. Chay giao dien React 19 + Three.js & Vitest (cong 5173)
cd web
npm ci
npm test
npm run build
npm run dev

# 3. Hoac khoi dong dong bo toan bo stack bang Docker Compose
docker compose up --build
```
