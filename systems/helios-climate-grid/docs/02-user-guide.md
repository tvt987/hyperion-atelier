# 02 - Hướng Dẫn Sử Dụng / User Guide

Tài liệu này hướng dẫn từng bước cách vận hành **Helios Climate Grid** — từ điều khiển sân khấu 3D, tương tác 4 pha Thế Giới Sống ngoài khơi Biển Bắc, tinh chỉnh tham số vật lý khí quyển/điện gió, cho tới kiểm định tổ hợp 10 ngày và xuất gói dữ liệu khoa học.

This guide provides a step-by-step operational walkthrough of the **Helios Climate Grid** Mission Command Workbench across both its 3D spatial theater and analytical inspector modules.

---

## 1. Bố Cục Đài Chỉ Huy / Mission Command Layout

Giao diện được thiết kế theo mô hình **Persistent 3D Theater** không cuộn tràn ngang trên cả màn hình máy tính (`1440x900`) và thiết bị di động (`390x844`):

1. **Thanh Tiêu Đề Trên Cùng (`cmd-masthead`, 48px):**
   - **Bên trái:** Biểu tượng Helios, tên hệ thống, nhãn phiên bản (`v5.0 SYNOPTIC`), trạng thái bộ giải (`DETERMINISTIC TWIN` hoặc `LIVE API`) và thẻ xác thực `REPLAY` khi mở từ liên kết `?replay=`.
   - **Ở giữa (Desktop > 1160px):** Dải 4 chỉ số KPI thời gian thực gồm `Jet Core` (`m/s`), `AI Skill` (`d`), `Yaw AEP` (`%`) và `Clean Grid` (`%`).
   - **Bên phải:** Các nút thao tác nhanh: `Hide` / `Controls` (ẩn/hiện thanh điều khiển trái), `Pause` / `Play`, `Reset`, `Docs & Tech` / `Tài Liệu` (mở trình đọc hồ sơ kỹ thuật 4 tab), `VI` / `EN` (đổi song ngữ tức thì) và nút Phím Tắt (`?`).
2. **Thanh Điều Khiển Trái (`left-control-rail`, 256px):** Chứa 4 kịch bản mẫu một chạm và các thanh trượt tham số cho Khí Quyển Rossby và Điện Gió Biển Bắc.
3. **Sân Khấu 3D Trung Tâm (`center-stage-pane`):** Hiển thị liên tục mô hình Trái Đất quỹ đạo ISS hoặc Trang Trại Gió Biển Bắc cùng 4 lớp HUD gọn gàng (Context Pill góc trên trái, FPS Telemetry Pill góc trên phải, Thanh Đạo Diễn 4 Pha phía dưới, Dải Thông Số phía dưới trái và Thanh Mở Nhanh 4 tab phân tích bên phải).
4. **Thanh Điều Khiển Dưới Cùng (`cmd-bottom-dock`, 52px):** Chọn 4 góc camera, chuyển chế độ trục thời gian `24h Grid` / `10d Skill` và chọn 3 chế độ ánh sáng tự nhiên.

---

## 2. Điều Khiển Sân Khấu 3D & Chọn Đối Tượng Trực Tiếp / 3D Controls & Raycast Picking

### 2.1 Thao Tác Camera 3D
- **Xoay quỹ đạo (Orbit):** Nhấn giữ chuột trái trên vùng 3D và kéo để xoay góc nhìn quanh mục tiêu.
- **Thu phóng an toàn (Zoom):** Giữ phím `Ctrl`, `Meta` hoặc `Alt` kết hợp lăn bánh xe chuột. Cuộn chuột thông thường không bao giờ bị khóa kẹt trang.
- **Đặt lại góc nhìn:** Nhấn nút `Reset` trên thanh tiêu đề hoặc nhấn phím `R`.

### 2.2 Nhấp Chọn Trực Tiếp Vật Thể 3D (Direct 3D Raycast Picking)
Khi rê chuột lên vật thể hỗ trợ tương tác, con trỏ chuyển sang dạng bàn tay (`pointer`) và hiển thị thẻ thông số nổi không chồng lấn:

- **Ở góc nhìn Quỹ Đạo (`ISS Horizon` / `Cyclone`):**
  - Nhấp vào **Tâm Bão (Cyclone Eye):** Hạ áp suất tâm bão theo từng bước `12 hPa` (xoay vòng tại `<= 900 hPa`), chuyển góc nhìn cận cảnh `Cyclone` và mở tab `Ensemble` để xem mặt cắt gió Holland `V(r)`.
  - Nhấp vào **Vòng Định Vị Dogger Bank (`North Sea Hub`):** Bay thẳng xuống chế độ `North Sea` 20 tuabin và mở tab `Wake`.
- **Ở góc nhìn Ngoài Khơi (`North Sea` / `Grid Flow`):**
  - Nhấp vào **Bất kỳ tuabin nào (`WTG-R1C1` đến `WTG-R4C5`):** Chọn tuabin đó, bật vòng sáng định vị và hiển thị chi tiết tốc độ gió vào (`inflow`), tỷ lệ suy hao (`deficit`), góc xoay (`yaw`) và công suất (`MW`) trong tab `Wake`.
  - Nhấp vào **Trạm Biến Áp HVDC & BESS (`HVDC-BESS-HUB-01`):** Chuyển góc camera `Grid Flow` và mở tab `Grid 24h`.

---

## 3. Đạo Diễn 4 Pha Thế Giới Sống / Wave 18 Living World Choreography Bar

Thanh đạo diễn nằm ngay phía trên dải thông số góc dưới trái sân khấu 3D (`director-bar`), điều khiển trực tiếp chuỗi hoạt động vận hành tại trạm HVDC Biển Bắc. Ở chế độ mặc định (`Auto: ON`), hệ thống tự động luân chuyển mỗi `8.5 giây`. Nhấp vào bất kỳ pha nào sẽ chuyển ngay sang pha đó và tắt tự động chuyển pha để bạn quan sát chi tiết:

| Pha / Phase | Nhãn Nút (EN / VI) | Diễn Biến 3D & Đồng Bộ Vật Lý |
| :--- | :--- | :--- |
| **Pha 1 (`approach`)** | `01 Heli Approach` / `01 Trực Thăng Tiếp Cận Trạm` | Trực thăng Airbus H145 bay nghiêng dọc luồng đèn quang học HAPI xanh ngọc tiếp cận bãi đáp; cần cẩu đế trụ tự động xoay tránh an toàn khỏi bãi đáp; cột Doppler LiDAR quét gió; tàu DP2 SOV rẽ sóng áp mạn trạm HVDC; xung điện HVDC chảy đều. |
| **Pha 2 (`touchdown`)** | `02 Helipad Touchdown` / `02 Hạ Cánh Bãi Đáp Trạm HVDC` | Camera tự căn góc `Grid Flow`; trực thăng hạ cánh phẳng tuyệt đối lên tâm chữ `H` trong vòng `< 0.6s`, rotor giảm tốc về chế độ chờ mặt đất (`ground-idle`); cần cẩu giữ góc gập an toàn; tàu DP2 SOV khóa vị trí và vươn cầu Walk-to-Work bù sóng kết nối trực tiếp vào mạn phải trạm HVDC. |
| **Pha 3 (`gale_feather`)** | `03 Gale Feather` / `03 Bảo Vệ Cánh Quạt Bão Cấp 11` | Bão cấp 11 (`28.4 m/s` trên SCADA); `18` vệt gió hổ phách quét ngang công viên gió; cả 20 tuabin xoay góc lá cánh bảo vệ (`blade feather`) và giảm tốc quay xuống `0.12x`; trực thăng neo chặt trên bãi đáp; cần cẩu gập khóa chống bão; đèn HAPI nháy vàng; tàu SOV thu cầu và lùi ra vị trí chờ bão an toàn. |
| **Pha 4 (`clean_dispatch`)** | `04 100% Clean Dispatch` / `04 Phát Lưới Sạch 100% HVDC` | Hào quang cân bằng lưới sạch màu ngọc lục bảo bừng sáng quanh trạm HVDC; `36` xung điện HVDC tăng tốc cực đại (`0.96`); 20 tuabin đạt tốc độ đỉnh (`1.24x`); trực thăng cất cánh tuần tra; cần cẩu xoay sang mạn phải vươn cáp nâng cụm thiết bị dự phòng HVDC phía trên tàu SOV. |

- **Nút `Auto: ON` / `Auto: OFF`:** Bật hoặc tắt chu kỳ tự động `8.5s`.
- **Hỗ trợ `prefers-reduced-motion`:** Nếu hệ điều hành bật chế độ giảm chuyển động, toàn bộ tư thế diễn viên sẽ chuyển dứt khoát tới trạng thái mục tiêu mà không rung lắc liên tục.

---

## 4. Góc Camera, Ánh Sáng & Thanh Thời Gian / Camera, Lighting & Scrubber Dock

### 4.1 4 Góc Camera Chuẩn (`cmd-bottom-dock` bên trái)
1. **`ISS Horizon` (Phím `1`):** Góc nhìn quỹ đạo toàn cảnh đường chân trời Trái Đất, tầng mây, dải dòng tia Rossby 250 hPa và vệ tinh Meteosat-12.
2. **`North Sea` (Phím `2` — Mặc định khi tải trang):** Toàn cảnh trang trại điện gió 20 tuabin Biển Bắc, luồng đuôi gió Jensen, trạm HVDC, cần cẩu đế trụ, cột Doppler LiDAR, tàu dịch vụ DP2 SOV và trực thăng H145.
3. **`Cyclone` (Phím `3`):** Cận cảnh mắt bão xoáy thuận Holland trên bề mặt hành tinh kèm trường gió xoắn ngược/thuận theo bán cầu.
4. **`Grid Flow` (Phím `4`):** Góc nhìn cận cảnh trạm chuyển đổi HVDC, bãi đáp trực thăng 'H', đèn HAPI, màn hình SCADA, cột mức pin LFP BESS và cầu tàu Walk-to-Work SOV.

### 4.2 Thanh Thời Gian Hai Chế Độ (Giữa thanh dock)
- **`24h Grid` (`00:00` - `23:00`):** Quét từng giờ trong ngày để quan sát biểu đồ mặt trời PV, gió ngoài khơi, sạc/xả pin LFP BESS và chiều cao cột năng lượng BESS ngay trên mô hình 3D trạm HVDC.
- **`10d Skill` (`D1` - `D10`):** Di chuyển con trỏ ngày dự báo trên biểu đồ Anomaly Correlation Coefficient (`ACC`) để so sánh sự phân rã độ chính xác giữa AI Graph-Ensemble và NWP vật lý.

### 4.3 3 Chế Độ Ánh Sáng Thiên Văn (`cmd-bottom-dock` bên phải)
- **`Golden`:** Hoàng hôn đường ranh giới ngày-đêm (`17:15`), nổi bật tán xạ vàng hổ phách và bóng đổ dài.
- **`Noon` (Mặc định):** Ánh sáng đồng đẳng ban trưa Biển Bắc (`12:30`), độ rõ nét cao nhất cho cánh tuabin, cần cẩu đế trụ, tàu SOV và bề mặt SCADA.
- **`Night`:** Ban đêm (`20:30`), làm nổi bật đèn đô thị trên quả cầu, đèn cảnh báo hàng không trên 20 tuabin, đèn viền bãi đáp và xung truyền tải HVDC.

---

## 5. Kịch Bản Mẫu & Tham Số Mô Phỏng / Scenarios & Physics Controls

### 5.1 4 Kịch Bản Một Chạm (Mission Scenarios)
- **`North Sea`:** Khôi phục cấu hình chuẩn Biển Bắc (`lat = 45 deg`, gió `9.8 m/s`, `yaw = 18.5 deg`, ánh sáng `Noon`).
- **`Cat-5 Eye`:** Kích hoạt siêu bão cấp 5 (`890 hPa`, vĩ độ `24 deg`, dòng nền `56 m/s`), tự động chuyển sang camera `Cyclone` và mở biểu đồ Holland.
- **`Retrograde`:** Thiết lập sóng Rossby cực dài (`m = 2`, `l = 0.4`, `U = 16 m/s`) tạo vận tốc pha âm (`c_p < 0`, chế độ `RETROGRADING_TROUGH`).
- **`Staggered`:** Bật bố trí tuabin so le kết hợp điều hướng `yaw = 18.5 deg` và lớp đối chiếu `A/B Wake Diff` để thấy sản lượng tăng lên `200.13 MW`.

### 5.2 Tinh Chỉnh Thanh Trượt
- **Khối Synoptic & Rossby:** Vĩ độ (`-65` đến `65 deg` — đổi dấu lực Coriolis giữa Bắc và Nam bán cầu), Gradient 250 hPa (`0.6 - 4.8`), Số sóng Rossby `m` (`2 - 9`), Dòng nền `U` (`15 - 85 m/s`), Áp suất tâm bão (`885 - 1008 hPa`), Số thành viên AI Ensemble (`12 - 150`).
- **Khối North Sea Wind:** Chọn bố trí `Aligned` / `Staggered`, bật/tắt `Yaw ON` / `Yaw OFF`, bật `A/B Wake` (hiển thị đồng thời luồng đuôi gió chưa lái dạng bóng mờ để đối chiếu trực quan), tốc độ gió tự do `v0` (`3.5 - 24.0 m/s`) và góc lái Yaw (`0 - 28 deg`).

---

## 6. Ngăn Phân Tích Chuyên Sâu / Right Analytical Drawer (4 Tabs)

Nhấp các nút dọc cạnh phải sân khấu 3D (`Ensemble`, `Wake`, `Grid 24h`, `Export`) để mở ngăn phân tích rộng `344px`:

1. **Tab `Ensemble`:** Biểu đồ SVG 10 ngày Z500 ACC (đường AI Ensemble kèm dải phương sai và đường NWP vật lý cùng ngưỡng chuẩn `0.60`), biểu đồ mặt cắt gió/áp suất Holland (1980) `V(r)` / `P(r)` và các chỉ số `Coriolis f`, `Rossby cx`, `Holland Vmax`, `D5 RMSE Drop`.
2. **Tab `Wake`:** Bảng so sánh 3 chiến lược (`Aligned 0 deg` vs `Yaw Steered` vs `Staggered`), huy hiệu kiểm soát giới hạn Betz (`16/27`), thanh trượt chuyên sâu (`Spacing D`, `Wake Decay k`, `Ct`, `Cp`, hướng gió) và **ma trận 20 ô tuabin** có thể nhấp chọn trực tiếp.
3. **Tab `Grid 24h`:** Biểu đồ xếp chồng 24 giờ (`Wind`, `Solar`, `Hydro`, `BESS`, `Firming` so với đường `Demand` và đường `SoC %`), bộ trượt quy mô công suất GW/GWh, độ che phủ mây và kiểm chứng bảo toàn năng lượng `< 1e-3 MWh`.
4. **Tab `Export`:**
   - Nhập `Scenario ID` và tọa độ tâm trạm (`Hub Lat`, `Hub Lon`).
   - Tải xuống tệp **RFC 7946 GeoJSON**, **CF-1.10 NetCDF JSON**, hoặc **Copy Bundle**.
   - Nhấn **`Copy ?replay= Proof`** để tạo liên kết tái lập mật mã có thể chia sẻ cho đồng nghiệp kiểm chứng lại chính xác cùng một tổ hợp tham số.
   - Nhấn **`A4 Print Brief`** để mở hộp thoại in báo cáo PDF khổ A4.
   - Nhấn **`Verify Live API`** nếu đang chạy backend FastAPI cục bộ qua reverse proxy cùng origin `/api/v1/health`.

---

## 7. Bảng Phím Tắt Nhanh / Keyboard Shortcuts Reference

Toàn bộ phím tắt đều được bảo vệ khỏi việc kích hoạt nhầm khi con trỏ đang nhập liệu trong ô `input`, `textarea` hoặc `select`:

| Phím / Key | Chức Năng (Vietnamese) | Function (English) |
| :--- | :--- | :--- |
| `1`, `2`, `3`, `4` | Chuyển nhanh 4 góc camera: `ISS Horizon`, `North Sea`, `Cyclone`, `Grid Flow` | Switch camera presets: ISS Horizon, North Sea, Cyclone, Grid Flow |
| `Space` | Tạm dừng hoặc tiếp tục chuyển động mô phỏng 3D | Pause or resume live 3D simulation animation |
| `D` | Bật/tắt lớp đối chiếu `A/B Wake Diff` ngoài khơi | Toggle A/B unsteered vs yaw-steered 3D wake overlay |
| `R` | Đặt lại camera quỹ đạo và khôi phục toàn bộ thông số chuẩn | Reset camera orbit and restore default baseline parameters |
| `L` | Chuyển đổi tức thì giữa Tiếng Anh (`EN`) và Tiếng Việt (`VI`) | Toggle immediately between English and Vietnamese UI |
| `?` | Mở hoặc đóng hộp thoại danh sách phím tắt | Toggle keyboard shortcuts help modal |
| `Esc` | Đóng hộp thoại phím tắt, trình đọc Tài Liệu hoặc ngăn phân tích | Close shortcuts modal, Docs reader, or analytical drawer |
