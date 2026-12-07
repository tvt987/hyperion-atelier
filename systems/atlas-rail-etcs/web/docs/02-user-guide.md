# 02 - Hướng Dẫn Sử Dụng / Interactive User Guide

> **Hướng dẫn từng bước vận hành buồng điều độ 3D Gotthard-Alpine, kịch bản Living World 4 pha, tiêm sự cố trên tuyến và phòng phân tích UNISIG ETCS**
>
> *Step-by-step operator walkthrough covering the persistent 3D viaduct theater, 4-phase Living World choreography, track incident injection, camera presets, and Engineering Lab workflows*

---

## 1. Cấu Trúc Màn Hình Điều Độ / Workspace Anatomy

Giao diện **Archetype A3 Persistent Mission Command Shell** giữ sân khấu WebGL 3D hoạt động liên tục (không bao giờ unmount khi mở/đóng bảng phân tích):

1. **Thanh Tiêu Đề Ga Thụy Sĩ (`SwissStationHeader`, cao `50px`):**
   - Đồng hồ ga SBB kim giây đầu tròn màu đỏ chuyển động thực, huy hiệu `RBC-SBB-GOT-01`, nhãn chuẩn `UNISIG B3 R2`, và chế độ runtime (`DETERMINISTIC TWIN` hoặc `LIVE API`).
   - 4 chỉ số telemetry trực tiếp: **Capacity (`tr/h`)**, **L3 Boost (`+42.0%`)**, **25 kV Regen (`MWh`)**, và **Delay Cut (`-%`)**.
   - Nhóm nút tác vụ nhanh bên phải: **Lab** (mở/đóng phòng phân tích bên phải), **Docs** (mở trình đọc hồ sơ kỹ thuật 4 tab này), **? Keys** (bảng phím tắt), và bộ chuyển song ngữ **EN / VI**.
2. **Thanh Điều Độ Bên Trái (`SBB Dispatch Controls`, rộng `252px`, thu gọn được còn `40px`):**
   - Chứa toàn bộ bộ chọn đội tàu EMU, chế độ tín hiệu ETCS (`L3`, `L2`, `A/B Split`), công cụ click 3D, các thanh trượt vật lý hành lang và nút **Reset SBB Baseline**.
3. **Sân Khấu 3D Gotthard-Alpine Trung Tâm (`CorridorScene3D`):**
   - Hiển thị cầu cạn đôi 6 nhịp, sông băng, vách đá hoa cương Gotthard, cửa hầm Bắc Erstfeld, trạm biến áp `25 kV`, 3 đoàn tàu cao tốc EMU và 3 nhóm chủ thể Living World.
   - Góc trên trái: thanh trạng thái tàu, chế độ tín hiệu, thời điểm ánh sáng và bộ đếm `FPS · ms · GPU/SW`.
   - Góc trên phải: giãn cách an toàn hiện hành (`m`), điện áp dây tiếp xúc `25 kV`, và hệ số bám ray `mu`.
   - Phía dưới: thanh **Kịch Bản Hoạt Động ETCS 3D (4 Pha Living World)** + nút **Auto**.
4. **Dải Thẻ / Ngăn Phân Tích Bên Phải (`WorkbenchDrawer`):**
   - Thu gọn thành 4 nút dọc (`Braking`, `Regen`, `Marey`, `Export`) hoặc mở rộng thành ngăn phân tích chuyên sâu.
5. **Thanh Lệnh Camera & Ánh Sáng Phía Dưới (`Bottom Command Dock`, cao `50px`):**
   - Chứa 4 góc máy camera, 3 chế độ ánh sáng ngày-đêm + thanh trượt giờ Alpine, 3 lớp phủ phân tích 3D, nút Zoom `+`/`-`, Play/Pause và Reset Camera.

---

## 2. Điều Khiển Kịch Bản Living World 4 Pha / 4-Phase Living World Choreography

Thanh **ETCS Living World Choreography** ở cạnh dưới sân khấu 3D điều khiển trực tiếp `railActivityDirector.ts`, đồng bộ nhịp nhàng giữa tốc độ hai đoàn tàu Frecciarossa, dải băng bảo vệ Moving-Block, giàn tín hiệu tay đòn SBB + cột phát sóng GSM-R, các bộ phát đáp Eurobalise vàng và trực thăng kiểm tra lưới `25 kV`:

| Pha / Phase | Nhãn EN / VI | Thời Lượng Tự Động | Trạng Thái RBC | Diễn Biến 3D Trực Quan / Visual Choreography |
| :--- | :--- | ---: | :--- | :--- |
| **01** | `01 Cruise 300` / `01 Hành Trình 300 km/h` | `7.5 s` | `FS 300 KM/H · L3 NOMINAL` | Tàu chạy hành trình chuẩn `1.0x`, đèn LED giàn tín hiệu SBB bật xanh lục `300 KM/H`, sóng GSM-R phát đều vào nóc tàu, trực thăng quét nón nhiệt/LiDAR hổ phách dọc dây tiếp xúc `25 kV`. |
| **02** | `02 Balise Handover` / `02 Chuyển Giao Eurobalise` | `7.0 s` | `BG-764 HANDOVER · PKT-15 SYNC` | Tàu giảm nhẹ `0.88x`, đèn tín hiệu chuyển hổ phách `BG-764`, cột GSM-R tăng tốc xung sóng Packet 15 vào nóc tàu, cặp Eurobalise vàng dưới giàn phát chớp quang học-RF liên hoàn, drone hạ thấp quét lưới `25 kV`. |
| **03** | `03 Auto Brake` / `03 Phanh Khẩn Cấp ETCS-3` | `6.5 s` | `ETCS-3 EBI · 25KV REGEN MAX` | Kích hoạt can thiệp phanh khẩn cấp (`0.24x` tốc độ), đèn tín hiệu SBB nháy đỏ `000 EBI`, dải băng Moving-Block chuyển đỏ rực, sóng phanh tái sinh `25 kV` bùng sáng quanh pantograph (`26.8 kV +`), drone khóa nón nhiệt/LiDAR trực diện cần tiếp điện `IC-501`. |
| **04** | `04 Clear Block` / `04 Mở Luồng An Toàn` | `7.0 s` | `BLOCK CLEAR · MA EXTENDED` | Đường thông thoáng, đoàn tàu tăng tốc `1.12x`, bảng LED hiện `320 MAX`, dải băng xanh kéo dài mở rộng EOA cùng sóng xác nhận GSM-R và chùm LiDAR xanh lục kiểm chứng hành lang. |

- **Nút `Auto` / `Tự Động`:** Khi bật, hệ thống tự động tuần hoàn liên tục qua cả 4 pha (`01 -> 02 -> 03 -> 04 -> 01`). Khi bạn click thủ công bất kỳ pha nào, chế độ `Auto` sẽ tạm tắt để bạn quan sát chi tiết pha đó.

---

## 3. Góc Máy Camera, Ánh Sáng Alpine & Lớp Phủ 3D / Camera, Lighting & Overlays

### Góc Máy Camera (Camera Presets)
- **`Viaduct` / `Cầu Cạn` (Mặc định):** Góc rộng điện ảnh nhìn bao quát toàn bộ cầu cạn 6 nhịp Gotthard, giàn tín hiệu tay đòn SBB RBC ở trung tâm, đoàn tàu `IC-501/IC-502` đối hướng, trực thăng kiểm tra dây tiếp xúc `25 kV` và cửa hầm Gotthard phía xa. Hỗ trợ kéo chuột xoay (`OrbitControls`) và phóng to/thu nhỏ (`Ctrl + Cuộn chuột` hoặc nút `+` / `-`).
- **`Cab DMI` / `Buồng Lái`:** Khóa 1:1 vào tầm mắt lái tàu trên kính chắn gió `IC-501` (`y = 2.48 m`) lao thẳng về phía cửa hầm Gotthard, tự động kích hoạt **Đồng Hồ Tốc Độ ETCS DMI Tròn (`EtcsCabDmiOverlay`)** hiển thị tốc độ thực, cung Permitted/Warning/EBI, cột khoảng cách tới EOA (`m`) và công suất phanh tái sinh (`MW`).
- **`Portal` / `Cửa Hầm`:** Cận cảnh cửa hầm Bắc Erstfeld (NEAT `57 km`), tín hiệu cửa hầm và sự chuyển tiếp vào đường hầm.
- **`Gorge` / `Toàn Cảnh`:** Góc cao toàn cảnh hẻm núi băng Gotthard, sông băng phản chiếu Fresnel và trạm biến áp kéo `25 kV`.

### Ánh Sáng Ngày-Đêm (Diurnal Lighting) & Lớp Phủ 3D
- **Chuyển nhanh ánh sáng:** `Noon` (`12:30`), `Dusk` (`17:15` Alpenglow), `Night` (`20:45` bật đèn pha đầu tàu và bầu trời sao) hoặc kéo thanh trượt liên tục từ `06:15` đến `21:30`.
- **`A/B L3|L2`:** Chia đôi so sánh trực tiếp Track 1 chạy **ETCS Level-3 Moving-Block** (xanh lục) và Track 2 chạy **ETCS Level-2 Fixed-Block** (hổ phách + cổng phân khu cố định thể tích).
- **`Contours` / `Đường Mức`:** Bật/tắt đường đồng mức địa hình trực tiếp trong shader `TerrainSplatFogGLSL`.
- **`25kV Wave` / `Sóng 25kV`:** Bật/tắt vòng hào quang và sóng phản hồi điện năng phanh tái sinh dọc dây tiếp xúc `25 kV`.

---

## 4. Tác Vụ Click 3D & Tiêm Sự Cố Trên Tuyến / 3D Picking & Incident Injection

Chọn một trong 4 chế độ ở mục **3D Track Click Action** (thanh trái), sau đó di chuột hoặc click lên bất kỳ thực thể nào trong 8 thực thể tương tác của sân khấu 3D (`IC-501`, `IC-503`, `IC-502`, `Gotthard Viaduct`, `Gotthard North Portal`, `25 kV Substation`, `SBB Signal Gantry`, `Alpine Catenary Drone`):

1. **`Inspect` / `Xem`:** Hiển thị thẻ thông số chi tiết gắn tọa độ 3D-to-2D (tốc độ, cự ly phanh SB/EBI, giãn cách L3, công suất tái sinh hoặc trạng thái pha RBC) mà không gây rối màn hình.
2. **`EBI Trip` / `Phanh EBI`:** Tiêm sự cố dừng khẩn cấp tại vị trí đối tượng được click, tự động đặt tốc độ mục tiêu về `0 km/h`, nâng trễ sơ cấp lên tối thiểu `+11.5 phút`, bật cảnh báo đỏ trên HUD và thu hẹp tốc độ tàu 3D.
3. **`Frost` / `Băng`:** Mô phỏng băng giá Alpine (`adhesionMode = frost`, `mu = 0.78`, dốc xuống `-15.0 permille`), phủ sương băng lên địa hình 3D và kéo dài tức thì đường cong phanh UNISIG.
4. **`TSR 120`:** Áp đặt hạn chế tốc độ tạm thời `120 km/h` (`Temporary Speed Restriction`) lên phân đoạn được click và cập nhật đồng hồ Cab DMI + file xuất RailML 3.2 XML (`tsrKmh="120"`).
- Nhấn nút **`Clear` / `Xóa`** trên dải cảnh báo sự cố hoặc **`Reset SBB Baseline`** để khôi phục ngay trạng thái chuẩn SBB.

---

## 5. Quy Trình Phân Tích Trong Phòng Lab 4 Thẻ / 4-Tab Engineering Lab Workflows

Nhấn nút **`Lab`** (hoặc phím tắt `1` - `4`) để mở ngăn phân tích bên phải:

1. **Thẻ 1 - `Braking` / `Phanh` (`BrakingCurvePanel`):**
   - Biểu đồ SVG 41 điểm so sánh 4 đường cong **Permitted (P)**, **Warning (W)**, **SBI**, **EBI** và bậc thang **L2 Stepped**.
   - Bảng phân rã lực cản **Davis** (`Rolling A`, `Mechanical B*v`, `Aerodynamic C*v^2`, `Grade m*g*sin(theta)`), tổng lực kéo (`MW`), mức tải biến tần (`%`), và so sánh cự ly giãn cách L2 vs L3.
2. **Thẻ 2 - `Regen` / `Tái Sinh` (`RegenGridPanel`):**
   - Biểu đồ quét năng lực hành lang **UIC 406** theo tốc độ (`L3 Moving` vs `L2 Fixed`).
   - Cân bằng điện năng từng lần dừng & toàn hành lang (`kWh/lần`, tổn hao Davis, thế năng dốc, hoàn lưới `MWh/ngày`, `GWh/năm`, `tCO2/năm`, điện áp bus `<= 27.5 kV`).
   - Bảng **4-EMU European Fleet Benchmark**: click trực tiếp vào một dòng tàu trong bảng để chuyển đổi tức thì sang mẫu tàu đó cả trên sân khấu 3D lẫn đồ thị.
3. **Thẻ 3 - `Marey` / `Biểu Đồ` (`TimetableExportPanel` - mode `timetable`):**
   - Đồ thị thời gian - cự ly **Marey Stringline** mô phỏng 8 đoàn tàu (`IC-501 .. IC-508`) qua 5 nhà ga (`ZUE -> LUG`), đối chiếu trực tiếp dây chuyền trễ **L2 Knock-On** với khả năng phục hồi **L3 Recovered** và tỷ lệ đạt chuẩn **SBB SLA <= 3 phút**.
4. **Thẻ 4 - `Export` / `Xuất` (`TimetableExportPanel` - mode `export`):**
   - Xem trước, sao chép (`Copy`) hoặc tải xuống (`Download`) 3 định dạng chuẩn công nghiệp: **RailML 3.2 XML**, **ETCS Packet 15 JSON**, và **RFC 7946 GeoJSON**.
   - **`Copy ?replay= Proof`:** Tạo liên kết URL chứa token Base64URL đã ký **SHA-256** để đồng nghiệp mở lại đúng 100% kịch bản mô phỏng hiện tại.
   - **`A4 Audit PDF`:** Gọi hộp thoại in với bố cục `@media print` sạch sẽ chuẩn báo cáo kiểm toán SBB khổ A4.

---

## 6. Bảng Phím Tắt Điều Độ / Keyboard Shortcuts

Các phím tắt tự động bỏ qua khi con trỏ đang nhập liệu trong `INPUT`, `TEXTAREA`, `SELECT` hoặc vùng `contentEditable`:

| Phím / Key | Chức Năng (Tiếng Việt) | Action (English) |
| :--- | :--- | :--- |
| `1`, `2`, `3`, `4` | Mở trực tiếp thẻ `Phanh` / `Tái Sinh` / `Biểu Đồ` / `Xuất` | Open Braking / Regen / Marey / Export lab tab |
| `Space` | Chạy / Tạm dừng chuyển động đoàn tàu 3D | Play / Pause high-speed 3D consists |
| `R` | Đặt lại góc máy camera theo preset đang chọn | Reset 3D Alpine camera view |
| `L` | Chuyển nhanh ngôn ngữ `EN` <-> `VI` | Toggle `EN / VI` localization |
| `?` | Bật / Tắt bảng phím tắt nhanh | Toggle keyboard shortcut legend |
| `Esc` | Đóng hộp thoại tài liệu / bảng phím tắt / bỏ chọn thực thể 3D | Close Docs Reader, shortcut popover, or entity selection |
