# 02. Hướng Dẫn Sử Dụng / User Guide — PyroTwin GIS Command Theater

> Tài liệu này hướng dẫn từng bước cách vận hành **PyroTwin v4.0** — từ điều khiển sân khấu 3D Sierra Nevada, tương tác trực tiếp trên địa hình, điều phối 4 pha Living World cho tới phân tích đồ thị Rothermel, tối ưu đội bay chữa cháy và xuất báo cáo NWCG ICS-209.

---

## 1. Bố Cục Giao Diện Chỉ Huy / Command Shell Layout

PyroTwin sử dụng kiến trúc **Archetype A3 Persistent Mission Command GIS Shell** (tối ưu toàn màn hình `1440x900` và tự động xếp tầng sạch `0px` tràn ngang trên di động `390x844`):

1. **Thanh Tiêu Đề Trên Cùng (`50px` Command Masthead):**
   - Bên trái: Tên hệ thống `PYROTWIN`, trạng thái tuyến lửa (`ACTIVE FRONT` / `EXTINGUISHED`), chế độ động cơ (`DETERMINISTIC TWIN` hoặc `LIVE API`).
   - Giữa: Bộ chuyển **4 lớp phủ chiến thuật** (`Visual`, `FLIR IR`, `Byram kW/m`, `Spotting`).
   - Bên phải: Bộ mở **4 ngăn phân tích trượt ngang** (`Rothermel`, `Tankers`, `4 Fuels`, `ICS-209`), nút mở **Tài liệu kỹ thuật (`Docs` / `Tài liệu`)**, nút thu gọn thanh điều khiển trái, bảng phím tắt (`?`) và nút chuyển ngôn ngữ tức thì **`EN / VI`**.
2. **Thanh Điều Khiển Trái (`256px` Left Control Rail):** Chứa 3 công cụ nhấp 3D, 3 kịch bản mẫu nhanh, nút kích hoạt tuyến Phos-Chek, 4 mô hình nhiên liệu Anderson, 6 thanh trượt khí tượng/chặn lửa và 4 mốc ánh sáng trong ngày.
3. **Sân Khấu 3D Hẻm Núi Sierra Nevada (Giữa, Full-Bleed):** Không bao giờ bị khởi tạo lại (zero unmount) khi đóng/mở các ngăn phân tích. Góc trên trái là **Dải thông số trực tiếp** (`ROS`, `Byram`, `Flame`, `Saved`, `Hold Eff.`); góc dưới trái là **Thanh Điều Phối Hoạt Cảnh 4 Pha (Living World Choreography Bar)**.
4. **Thanh Thời Gian & Camera Dưới Cùng (`52px` Timeline & Camera Dock):** Nút `PLAY`/`PAUSE`, thanh trượt dự báo `T+5m` đến `T+240m`, biên bất định `P10-P90`, 4 góc máy camera định sẵn và bộ đếm hiệu năng `FPS | Draw Calls`.

---

## 2. Điều Khiển Sân Khấu 3D & Góc Máy / 3D Stage & Camera Controls

### Thao Tác Chuột Trên Hẻm Núi 3D / Mouse & Orbit Navigation
- **Kéo chuột trái (Left-Drag):** Xoay quỹ đạo camera quanh tâm hẻm núi (OrbitControls với giảm chấn mượt theo hàm mũ `dampFactor`).
- **Cuộn chuột (Mouse Wheel):** Thu phóng mượt trong phạm vi an toàn `16` đến `128` đơn vị thế giới (trong khi cuộn nhanh, bộ chống giật Wave 14 tự động nhường băng thông compositor để UI không bao giờ khựng).
- **Kéo chuột phải (Right-Drag):** Dịch ngang (Pan) dọc theo lòng thung lũng và sống núi.
- **Di chuột qua các điểm neo (Hover Callouts):** Hiển thị thẻ vector chú thích gọn gàng (chống rối chữ) cho các vị trí trọng yếu như tâm cháy, làng WUI, tháp canh lửa và tuyến Phos-Chek.
- **Nhấp chuột đơn (Single Click):** Thực thi công cụ tương tác đang chọn trong mục **3D Canyon Click Tool** (cần kéo dưới ngưỡng di chuyển để phân biệt nhấp chọn và xoay camera).

### 4 Góc Máy Chiến Thuật / Camera Presets (Thanh Dưới Cùng)
| Nút Camera (EN / VI) | Tọa Độ & Hành Vi / Behavior | Ứng Dụng Tác Chiến / Best Use Case |
| :--- | :--- | :--- |
| **`Hero` / `Toàn cảnh`** | Vị trí `(-43, 18.0, 42)` nhìn về `(8, 9.6, -9)`. | Bao quát đồng thời Xe Radar Doppler sống núi, Xe Ủi tự hành, tuyến lửa, rừng thông, màn thả Phos-Chek và cụm nhà WUI. |
| **`VLAT` / `DC-10`** | Camera bám động theo máy bay DC-10-30 VLAT. | Quan sát cận cảnh góc nghiêng cánh, động cơ trijet và màn dung dịch chống cháy trút xuống sống núi. |
| **`Ridge` / `Sống núi`** | Vị trí `(24, 15.8, 35)` nhìn dọc sống núi phòng thủ. | Đánh giá độ che phủ của tuyến Phos-Chek và rủi ro tàn lửa bay qua sống núi vào khu dân cư. |
| **`Top-Down` / `Vệ tinh`** | Vị trí `(2, 74, 18)` nhìn trực diện từ trên cao. | Kết hợp hoàn hảo với lớp phủ `FLIR IR` hoặc `Spotting` để đọc hình học elip cháy Anderson `L/B`. |

---

## 3. Quy Trình Tương Tác Địa Hình & Tham Số Mô Phỏng / Simulation Workflows

### Bước 1: Chọn Nhanh Kịch Bản Hoặc Mô Hình Nhiên Liệu
Trong thanh điều khiển trái:
- **3 Kịch bản định sẵn (Scenario Presets):**
  1. **`Red Flag` / `Báo Đỏ`:** `FM4_CHAPARRAL`, gió `24 km/h` hướng `45 deg`, dốc `16 deg`, độ ẩm `7%`, tuyến chặn Phos-Chek `L5` tại `680 m`, mốc `T+36m`.
  2. **`Santa Ana`:** `FM1_SHORT_GRASS`, gió cực mạnh `52 km/h` hướng `55 deg`, dốc `24 deg`, độ ẩm `4%`, độ ẩm không khí `10%`, tuyến chặn `L6` tại `1,120 m`, mốc `T+28m`.
  3. **`Timber` / `Rừng Kín`:** `FM8_TIMBER_LITTER`, gió nhẹ `12 km/h`, dốc `9 deg`, độ ẩm `12%`, tuyến chặn `L3` tại `380 m`, mốc `T+95m`.
- **4 Nút mô hình Anderson:** Chuyển trực tiếp giữa `FM1` (Grass), `FM4` (Shrub), `FM8` (Timber), `FM12` (Slash) và quan sát ngọn lửa + thông số HUD thay đổi tức thì.

### Bước 2: Vẽ Tuyến Chặn, Dời Tâm Cháy & Đổi Hướng Gió Bằng Nhấp Chuột 3D
Chọn một trong 3 nút ở khối **3D Canyon Click Tool**:
1. **`Drop Line` / `Cản lửa`:** Nhấp vào bất kỳ điểm sống núi nào phía xuôi gió để neo trực tiếp tuyến Phos-Chek đỏ thẫm. Thanh thông báo góc dưới sẽ báo khoảng cách chặn tính bằng mét (`Phos-Chek line painted at ...m`).
2. **`Ignition` / `Tâm cháy`:** Nhấp vào sườn núi bất kỳ để dời tâm cháy; hệ thống tự đo độ dốc địa hình thực tế tại điểm nhấp (`0-40 deg`) và cập nhật thanh trượt `Canyon Slope`.
3. **`Wind Shift` / `Gió`:** Nhấp một điểm trên địa hình để xoay mũi tên dòng khí và trục chính elip cháy hướng thẳng từ tâm cháy về điểm bạn vừa chọn.

### Bước 3: Tinh Chỉnh 6 Thanh Trượt Khí Tượng & Chặn Lửa
- **20-ft Wind Speed (`0-80 km/h`):** Điều chỉnh tốc độ gió mở độ cao 6 m, ảnh hưởng phi tuyến lên `phi_w`, tỷ số `L/B` và tầm bay tàn lửa.
- **Wind Azimuth (`0-355 deg`, bước `5 deg`):** Xoay hướng gió chính xác theo la bàn.
- **Canyon Slope (`0-40 deg`):** Thay đổi trực tiếp biên độ dốc lưới địa hình 3D (`updateSierraTerrainGeometry`) và hệ số nung nóng sườn dốc `phi_s ~ tan^2(slope)`.
- **Fuel Moisture (`2.0%-32.0%`, bước `0.5%`):** Khi kéo vượt ngưỡng tắt lửa `M_x` của mô hình nhiên liệu (ví dụ `>= 20%` với FM4 hoặc `>= 12%` với FM1), lửa tắt hẳn (`EXTINGUISHED`).
- **Drop Standoff (`200-2,000 m`, bước `20 m`):** Điều chỉnh cự ly thả tuyến Phos-Chek phía trước tâm cháy.
- **Phos-Chek Level (`L1-L8`):** Tăng mật độ dung dịch (`0.40746 L/m2` mỗi cấp) để nâng khả năng giữ tuyến trước ngọn lửa cao.

### Bước 4: Đổi Lớp Phủ Chiến Thuật & Ánh Sáng Trong Ngày
- Chọn **`Visual`**, **`FLIR IR`**, **`Byram kW/m`** hoặc **`Spotting`** trên thanh trên cùng để chuyển shader địa hình tức thì.
- Chọn **`Dawn` (`06:12`)**, **`Noon` (`12:30`)**, **`Sunset` (`17:21`)** hoặc **`Night` (`20:48`)** trong mục `Atmosphere` — chọn `Night` sẽ tự động kích hoạt chế độ ảnh nhiệt `FLIR IR` để quan sát tuyến lửa rõ nét trong đêm.
- Dùng **Thanh trượt dự báo (`Forecast Scrubber`)** ở dưới cùng từ `T+5m` đến `T+240m` để tua tiến độ lan truyền diện tích cháy tự do so với diện tích đã bị tuyến Phos-Chek chặn đứng.

---

## 4. Điều Phối 4 Pha Hoạt Cảnh Thế Giới Sống / Living World Choreography Phases

Thanh **Living World Activity Director** ở góc dưới trái sân khấu 3D cho phép kích hoạt thủ công từng pha hoặc nhấn **`Auto` / `Tự động`** để tự chạy tuần hoàn khép kín (`41.5 giây/vòng`):

| Pha / Phase | Thời Lượng Tự Động | Diễn Biến 3D Đồng Bộ / Synchronized 3D Choreography |
| :--- | :--- | :--- |
| **`01 Doppler Recon`** (`01 Radar Doppler & IR`) | `10.5s` | **Xe Radar Doppler 6x6** trên sống núi quét chảo X-Band 360 độ phát vòng cung tín hiệu tới trực thăng **Bell-412** (đang quét **IR LiDAR xanh cyan**); **Xe Ủi tự hành** hạ lưỡi san mở đường băng đất khoáng dọc sườn núi; màn hình bản đồ trên thân xe hiện chế độ `BELL-412 IR LOCK`. |
| **`02 VLAT & Dozer`** (`02 DC-10 & Xe Ủi Chặn`) | `11.0s` | **DC-10-30 VLAT** hạ độ cao (`~8.4` đơn vị trên mặt đất) băng ngang sống núi, xả màn slurry **Phos-Chek** phủ ướt sườn núi; chảo **Radar Doppler** tự động xoay khóa góc bám theo DC-10 với vòng cung uplink rực sáng; **Xe Ủi tự hành** san điểm neo nối tuyến đất khoáng vào vành đai Phos-Chek; hệ thống tự bật cờ `retardant_deployed = true` khi người dùng chọn thủ công. |
| **`03 Wind Gust`** (`03 Gió Giật Santa Ana`) | `9.5s` | Gió tăng cường `2.45x`, tàn lửa bùng mạnh `2.15x`, ngọn lửa phồng `1.36x`, phong tốc kế quay `11.5 rad/s` và chảo Radar Doppler chuyển chế độ quét bão tốc độ cao (`4.35 rad/s`) kèm đèn cảnh báo hổ phách; tia LiDAR chuyển **hổ phách (amber)**; **Xe Ủi tự hành** đẩy công suất cực đại gia cố sườn phòng thủ. |
| **`04 Line Held`** (`04 Khống Chế Vành Đai`) | `10.5s` | Ngọn lửa và tàn lửa suy giảm dần về `0.06x`; **Vòm Vành Đai Ngọc Lục Bảo** (`EmeraldContainmentCrownGLSL`) và `7` trụ đèn phát sáng dọc tuyến chặn; Bell-412 quét xác nhận xanh lục bảo; DC-10 bay chào cánh ngang; **Xe Ủi tự hành** hoàn tất tuyến đất khoáng, nâng lưỡi ủi và chuyển đèn LiDAR sang xanh ngọc lục bảo. |

---

## 5. Sử Dụng 4 Ngăn Phân Tích Chuyên Sâu / Deep Analysis Drawers

Nhấn các nút trên thanh tiêu đề hoặc dùng phím tắt **`1` - `4`** để mở ngăn phân tích bên phải mà không làm gián đoạn khung hình 3D:

1. **`Rothermel` (Phím `1`):**
   - Biểu đồ quạt bất định `0-240m` (`P10` / `P50` / `P90`) so sánh với đường diện tích đã chặn Phos-Chek và vạch dọc đồng bộ theo `forecastMinute`.
   - Biểu đồ tốc độ lan `ROS vs Wind` qua 3 mức độ dốc (`0 deg`, `15 deg`, `30 deg`) kèm chấm xanh đánh dấu trạng thái hiện tại.
   - Bảng 12 biến trạng thái Rothermel (`I_R`, `phi_w`, `phi_s`, `eta_M`, `eta_s`, `beta/op`, `xi`, `H_A`, `Q_ig`, `t_r`, `U_mid`, `L/B`).
2. **`Tankers` (Phím `2`):**
   - Ma trận so sánh 3 học thuyết (`Balanced`, `VLAT Wall`, `Rapid Air`) với tổng chi phí, tỷ lệ giữ tuyến và `USD/ha`.
   - Thanh trượt khoảng cách sân bay căn cứ (`10-200 km`), thanh đo xác suất giữ tuyến vs rủi ro tàn lửa vượt tuyến, biên thời gian đến (`arrival_margin_min`) và bảng chi tiết từng phi vụ máy bay (`Sorties`, `Line`, `ETA`, `USD`).
3. **`4 Fuels` (Phím `3`):**
   - Ma trận đối chiếu đồng thời cả 4 mô hình Anderson dưới điều kiện khí tượng hiện tại — nhấp vào bất kỳ thẻ mô hình nào để áp dụng ngay lên hẻm núi 3D.
   - Biểu đồ khung chế ngự **NWCG Hauling Chart** (`< 350`, `350-1700`, `1700-3500`, `> 3500 kW/m`).
4. **`ICS-209` (Phím `4`):**
   - Bản đồ xem trước vector **RFC 7946 GeoJSON** (điểm tâm cháy, đa giác cháy tự do, đa giác đã chặn, tuyến Phos-Chek, vùng rơi tàn lửa).
   - Ô nhập mã sự cố (`Incident ID`), hộp cảnh báo **CAP v1.2** (mức độ nghiêm trọng & bán kính sơ tán), mã băm kiểm toán **SHA-256** (`Py = TS`), cùng 4 thao tác xuất: **Tải `.geojson`**, **Tải `.cap.json`**, **Sao chép JSON** và **In Báo Cáo NWCG ICS-209 PDF** (`window.print()`).

---

## 6. Bảng Phím Tắt Chỉ Huy / Keyboard Shortcuts

Các phím tắt tự động bỏ qua khi con trỏ đang nhập liệu trong ô `<input>` hoặc `<textarea>`:

| Phím / Key | Chức Năng / Action |
| :--- | :--- |
| **`1` / `2` / `3` / `4`** | Bật/tắt nhanh ngăn `Rothermel`, `Tankers`, `4 Fuels`, `ICS-209`. |
| **`Space`** | Chạy / Tạm dừng mô phỏng tuyến lửa và đồng hồ hoạt cảnh. |
| **`R`** | Đặt lại góc máy về chế độ chuẩn `Hero`. |
| **`L`** | Chuyển đổi ngôn ngữ tức thì giữa Tiếng Anh (`EN`) và Tiếng Việt (`VI`). |
| **`?`** | Bật/tắt bảng tra cứu nhanh phím tắt ở góc dưới phải. |
| **`Esc`** | Đóng hộp thoại tài liệu, bảng phím tắt hoặc ngăn phân tích đang mở. |

---

## 7. Kết Nối Chế Độ Live FastAPI Backend (Tùy Chọn)

Mặc định ứng dụng chạy ở chế độ **`DETERMINISTIC TWIN`** hoàn toàn ngoại tuyến với kết quả trùng khớp từng bit so với backend Python. Khi chạy cục bộ kèm backend qua `docker compose up --build` hoặc `uvicorn app.main:app --port 8000` sau reverse-proxy cùng nguồn gốc, mở URL với tham số `?api=live` để chuyển sang chế độ **`LIVE API`** (tự động fallback mượt về `deterministic-twin` nếu máy chủ không phản hồi).
