# 01 - Tổng Quan Dự Án / Project Overview: Atlas Rail ETCS v4.0

> **Hệ thống Bản Sao Số 3D Điều Độ Đường Sắt Cao Tốc Châu Âu ETCS Level-3 Moving-Block, Lưới Phanh Tái Sinh 25 kV AC & Phục Hồi Biểu Đồ Chạy Tàu Gotthard-Alpine**
>
> *High-Speed Rail ETCS Level-3 Moving-Block 3D Corridor, 25 kV AC Regenerative Braking Energy Recovery & Marey Timetable Dispatch Digital Twin*

---

## 1. Bối Cảnh & Bài Toán Thực Tế / Real-World Domain Problem

### Tiếng Việt
Các hành lang đường sắt cao tốc huyết mạch của Châu Âu như trục **Gotthard-Alpine** (`Zurich HB -> Arth-Goldau -> Erstfeld North Portal -> Bellinzona -> Lugano Centrale`, dài `180 km`, mã hành lang `CH-SBB-GOT-HSR-01`) vận hành ở dải tốc độ `250 - 320 km/h` đang chạm trần năng lực thông qua dưới hệ thống tín hiệu khối cố định **ETCS Level-2 (Fixed-Block)** truyền thống:

- **Lãng phí không gian ray do lượng tử hóa mạch đường ray (Track-Circuit Quantization):** Với chiều dài phân khu cố định `2,200 m`, điểm kết thúc quyền chạy tàu (**EOA - End of Authority**) bị làm tròn theo ranh giới phân khu cộng thêm một phân khu đệm đang bị chiếm dụng. Ở `300 km/h`, đoàn tàu **Frecciarossa ETR 1000** cần tới `9,002 m` giãn cách an toàn dưới ETCS Level-2 so với chỉ `4,968.4 m` dưới ETCS Level-3 Moving-Block.
- **Hiệu ứng dây chuyền trễ tàu (Cascading Knock-On Delays):** Khi một đoàn tàu phát sinh sự cố ban đầu (ví dụ `IC-502` trễ `+7.5 phút` tại ga `ZUG - Arth-Goldau`), giãn cách tối thiểu lớn của Level-2 kích hoạt phản ứng dây chuyền sang các đoàn tàu nối tiếp (`IC-503 .. IC-508`), phá vỡ chuẩn đúng giờ **SBB 3.0 phút (Swiss Punctuality SLA)**.
- **Thất thoát động năng phanh thành nhiệt thải:** Một đoàn tàu cao tốc EMU nặng `380 - 670 tấn` chạy ở `300 km/h` tích trữ khoảng `400 - 600 kWh` động năng tịnh tiến và quay. Nếu dùng phanh điện trở hoặc phanh ma sát khí nén, toàn bộ năng lượng này biến thành nhiệt trong hầm Gotthard dài `57 km` thay vì hoàn trả về lưới điện kéo `25 kV AC` theo giới hạn quá áp **EN 50163 (`<= 27.5 kV`)**.

### English
Europe's flagship high-speed railway corridors -- exemplified by the **180 km Gotthard-Alpine axis** (`ZUE -> ZUG -> GOT -> BEL -> LUG`, corridor ID `CH-SBB-GOT-HSR-01`) operating at `250 - 320 km/h` -- confront three interlocking engineering limits under legacy **ETCS Level-2 Fixed-Block** signaling:

- **Fixed-Block Capacity Ceiling:** Discrete track-circuit sections (`2,200 m` baseline) quantize End of Authority (EOA) release and require an extra occupied safety section. At `300 km/h`, a `Frecciarossa ETR 1000` requires `9,002 m` longitudinal spacing under Level-2 versus `4,968.4 m` under continuous **ETCS Level-3 Moving-Block** (`-44.8%` track footprint).
- **Cascading Timetable Disruptions:** A single primary disruption (e.g., `+7.5 min` delay to `IC-502` at `ZUG`) propagates secondary knock-on delays across downstream services (`IC-503 .. IC-508`), eroding compliance with the **Swiss SBB 3.0-minute punctuality SLA**.
- **Wasted Braking Kinetic Energy & Catenary Overvoltage:** Braking a `380 - 670 t` high-speed EMU from `300 km/h` dissipates `400 - 600 kWh` per stop. Capturing this energy back into the `25 kV AC` overhead catenary requires balancing traction inverter efficiency (`78% - 84%`), grid receptivity, and **EN 50163** continuous ceiling voltage (`<= 27.5 kV`).

---

## 2. Mục Tiêu Hệ Thống & Phạm Vi Bản Sao Số / System Goals

**Atlas Rail ETCS v4.0** là một bản sao số full-stack kết hợp giao diện **Swiss Railway Daylight** (`SBB CFF FFS` International Typographic Style), hỗ trợ song ngữ hoàn chỉnh **Tiếng Việt / Tiếng Anh (`VI / EN`)**, và đồng bộ 1:1 tất định (bit-exact parity) giữa backend **.NET 10 Minimal API** (`EtcsPhysicsEngine.cs`) và lõi vật lý trình duyệt **TypeScript** (`etcsEngine.ts`):

1. **Giám sát đường cong phanh chuẩn UNISIG SUBSET-026 Baseline 3 R2:** Tính toán chính xác 41 điểm của 4 đường bao tốc độ **Permitted (`P`)**, **Warning (`W`)**, **Service Brake Intervention (`SBI`)**, và **Emergency Brake Intervention (`EBI` + `150 m` SVL danger-point overlap)** với bất biến an toàn tuyệt đối `0 <= v_P(d) <= v_W(d) <= v_SBI(d) <= v_EBI(d)`.
2. **Định lượng năng lực thông qua UIC 406 & Phanh tái sinh 25 kV AC:** Kết hợp phương trình lực cản khí động học Davis chính xác theo độ dốc lượng giác `sin(theta)` (không xấp xỉ góc nhỏ) với tích phân giải tích đóng của tổn hao khí động học trong suốt quá trình giảm tốc.
3. **Sân khấu 3D Living World Gotthard-Alpine bền vững 60 FPS:** Mô phỏng trực tiếp hẻm núi băng Gotthard, cầu cạn hộp bê tông đôi 6 nhịp, cửa hầm Bắc Erstfeld, trạm biến áp kéo `25 kV`, 3 đoàn tàu cao tốc EMU chạy đối hướng, dải băng bảo vệ Moving-Block thể tích và hệ thống nhân vật Living World tương tác 4 pha.
4. **Xuất chuẩn công nghiệp có kiểm toán mật mã:** Tạo dữ liệu chuẩn **RailML 3.2 XML**, gói quyền chạy tàu **ETCS Packet 15 Movement Authority JSON**, bản đồ tuyến **RFC 7946 GeoJSON**, liên kết kiểm chứng `?replay=` ký số WebCrypto **SHA-256**, và bản in kiểm toán **A4 SBB Dispatch Audit PDF**.

---

## 3. Đội Tàu Cao Tốc Châu Âu & Tuyến Gotthard / Rolling Stock Fleet & Corridor

Hệ thống chuẩn hóa 4 dòng tàu EMU cao tốc Châu Âu thực tế trong `FLEET_CATALOG` (`etcsEngine.ts` & `EtcsPhysicsEngine.cs`):

| Mã Đoàn Tàu (`trainId`) | Tên Thương Mại / Model | Khối Lượng (`t`) | Chiều Dài (`m`) | Vmax (`km/h`) | Công Suất (`MW`) | Hiệu Suất Tái Sinh (`eta`) | Hệ Số Khối Quay (`rho`) |
| :--- | :--- | ---: | ---: | ---: | ---: | ---: | ---: |
| `FRECCIAROSSA-1000` | Frecciarossa ETR 1000 (`Trenitalia`) | 454.0 | 202.0 | 360.0 | 9.8 | 81% | 1.06 |
| `SBB-GIRUNO-EC250` | SBB RABe 501 Giruno (`SBB CFF FFS`) | 380.0 | 202.0 | 250.0 | 6.0 | 84% | 1.05 |
| `TGV-M-AVELIA` | Alstom Avelia Horizon TGV-M (`SNCF`) | 385.0 | 202.0 | 320.0 | 8.0 | 82% | 1.05 |
| `ICE4-BR412` | Siemens ICE 4 BR 412 12-Car (`DB`) | 670.0 | 346.0 | 265.0 | 9.9 | 78% | 1.06 |

Hành lang 5 nhà ga chuẩn `GOTTHARD_STATIONS` dài `180 km`:

| Mã Ga | Tên Ga / Station | Lý Trình (`km`) | Cao Độ (`m ASL`) | Thời Gian Dừng (`phút`) |
| :--- | :--- | ---: | ---: | ---: |
| `ZUE` | Zurich HB | 0.0 | 408.0 | 0.0 |
| `ZUG` | Arth-Goldau | 42.0 | 510.0 | 1.5 |
| `GOT` | Erstfeld North Portal | 78.0 | 472.0 | 1.5 |
| `BEL` | Bellinzona | 144.0 | 241.0 | 1.5 |
| `LUG` | Lugano Centrale | 180.0 | 335.0 | 0.0 |

---

## 4. Các Chủ Thể 3D Living World / Living World 3D Actors

Được xây dựng trong `src/graphics/livingRailActors.ts` và điều phối không cấp phát bộ nhớ bởi `src/engine/railActivityDirector.ts`:

1. **Giàn Tín Hiệu Tay Đòn SBB ETCS Level-3 & Trạm Phát Đáp GSM-R / RBC (`etcs-signal-gantry`):**
   - Neo trực tiếp trên sàn bê tông công-xôn cạnh lan can cầu cạn Gotthard tại `(6.75, 0.0, 5.5)`, kết cấu giàn thép chải xước và viền đỏ Thụy Sĩ SBB vươn vượt qua cả hai đường ray cao tốc ở độ cao an toàn trên dây tiếp xúc `25 kV`.
   - **Cụm Đèn Tín Hiệu LED ETCS 3 Trạng Thái & Bảng Ma Trận Tốc Độ:** Hiển thị trực quan quang học 3 pha (`300 km/h` xanh lục, `BG-764 Handover` vàng hổ phách, `000 EBI Auto-Brake` đỏ rực), tích hợp tủ điều khiển liên khóa ven đường **RBC-SBB-GOT-01** có màn hình `512x256` procedural `CanvasTexture` vẽ đường cong phanh và điện áp `25 kV`.
   - **Cột Ăng-ten Định Hướng GSM-R / RBC:** Tự động xoay khóa mục tiêu theo nóc buồng lái đoàn tàu Frecciarossa ETR 1000 đang chạy qua, phát chuỗi vòng sóng vô tuyến **Movement Authority (Packet 15)** trực tiếp xuống nóc tàu theo thời gian thực.
2. **Hệ Thống Bộ Phát Đáp Đường Ray Eurobalise Vàng Chủ Động (`ACTIVE_BALISE_XS`):**
   - Bố trí dọc tuyến Track 1 và Track 2 tại các mốc `x = [-34, -18, -2, 6.75, 22, 38]` (kèm cặp **BG-764** ngay bên dưới giàn tín hiệu SBB).
   - Phát chớp quang học/RF màu vàng kim - cyan và vòng xung mặt ray ngay khi đoàn tàu cao tốc đi qua đầu dò dưới gầm tàu (`computeBaliseProximity`).
3. **Trực Thăng Không Người Lái Kiểm Tra Lưới Điện 25 kV Alpine (`alpine-patrol-drone`):**
   - Sải cánh `3.0 m` có vòng bảo vệ cánh quạt ngược chiều, cụm cảm biến nhiệt/LiDAR hai ống kính gắn gimbal dưới bụng chiếu chùm nón quét thể tích màu hổ phách dọc theo dây tiếp xúc `25 kV` (`y = 5.35 m`) và cần tiếp điện pantograph của đoàn tàu Frecciarossa.
4. **Ba Đoàn Tàu Cao Tốc EMU Tương Tác (`IC-501`, `IC-503`, `IC-502`):**
   - Bố trí lệch trục dọc trên hai ray đối hướng (`TRACK_1_Z = -2.35`, `TRACK_2_Z = +2.35`), tích hợp cần tiếp điện pantograph dao động bám dây tiếp xúc (`CONTACT_WIRE_Y = 5.35`), dải băng Moving-Block thể tích đổi chiều dài và màu theo mức cảnh báo, cùng vòng sóng năng lượng phanh tái sinh `25 kV`.

---

## 5. Giá Trị Kinh Doanh & Hiệu Quả Kỹ Thuật / Business & Engineering ROI

Các chỉ số định lượng dưới đây được khóa chặt trong bộ vector kiểm chuẩn liên ngôn ngữ `tests/golden_vectors.json` (cấu hình gốc: `FRECCIAROSSA-1000`, `300 km/h`, `2,200 m` khối cố định L2, `0.9 m/s^2` phanh dịch vụ, `140` chuyến/ngày, `4` điểm dừng/chuyến, độ tiếp nhận lưới `86%`):

| Chỉ Số Vận Hành / Operational KPI | ETCS Level-2 (Fixed-Block) | ETCS Level-3 (Moving-Block) | Giá Trị Cải Thiện / ROI |
| :--- | ---: | ---: | :--- |
| Năng lực thông qua hành lang (`UIC 406`) | `20.81` tàu/giờ/tuyến | `29.55` tàu/giờ/tuyến | **`+42.03%` công suất tuyến** không cần mở rộng hạ tầng ray |
| Giãn cách an toàn giữa 2 đoàn tàu (`300 km/h`) | `9,002.0 m` | `4,968.4 m` | **`-44.81%` cự ly chiếm dụng ray** |
| Quãng đường phanh dịch vụ (`SB`) / Khẩn cấp (`EBI`) | `4,566.4 m` / `2,910.2 m` | `4,566.4 m` / `2,910.2 m` | Tuân thủ tuyệt đối biên an toàn **UNISIG SUBSET-026** |
| Điện năng phanh tái sinh hoàn lưới `25 kV AC` | Phanh cơ/điện trở tổn hao | `> 140 MWh/ngày` (`> 50 GWh/năm`) | Tiết kiệm hàng chục GWh/năm và cắt giảm **`> 10,000 tấn CO2/năm`** |
| Điện áp dây tiếp xúc `25 kV AC` (`EN 50163`) | Biến động tải đỉnh | `<= 27.50 kV` (tuân chuẩn liên tục) | Bảo vệ thiết bị kéo & trạm biến áp kéo Alpine |
| Giảm trễ dây chuyền (`+9.0 phút` sự cố, giãn cách `4.0 phút`) | Lan truyền mạnh toàn tuyến | Phục hồi sóng xanh Moving-Block | **`> 30%` cắt giảm tổng phút trễ dây chuyền**, nâng tỷ lệ đạt chuẩn **SBB <= 3 phút** |
| Tính xác thực dữ liệu kiểm toán (`RailML 3.2`) | Báo cáo rời rạc | Hash SHA-256 bit-exact FE & BE | Xác minh tức thì giữa `.NET 10` và trình duyệt qua `?replay=` |
