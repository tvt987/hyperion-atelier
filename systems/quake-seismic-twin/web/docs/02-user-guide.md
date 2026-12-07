# 02 - Hướng Dẫn Sử Dụng / User Guide

## Lộ Trình Tương Tác Đài Quan Trắc QuakeSeismic Twin (Step-by-Step Interactive Walkthrough)

Hướng dẫn này mô tả chi tiết từng khu vực điều khiển trên màn hình, cách khai thác sân khấu 3D mặt cắt địa tầng, kịch bản Thế Giới Sống 4 pha, bộ thanh trượt tham số và 4 ngăn phân tích chuyên sâu trên cả hai ngôn ngữ Tiếng Anh (`EN`) và Tiếng Việt (`VI`).

---

## 1. Thanh Tiêu Đề Đài Quan Trắc (Top Observatory Masthead)

Thanh tiêu đề một hàng gọn gàng (`48 px` trên máy tính, tự động dàn dòng gọn `0px` tràn ngang trên di động `<= 960 px`) tập hợp các chỉ báo và thao tác nhanh:

1. **Dải chỉ số đo trực tiếp (Telemetry KPI Ribbon):** Cập nhật tức thì 5 thông số trọng tâm: độ lớn mô-men `Mw`, gia tốc nền `PGA (g)`, cấp cường độ `MMI`, thời gian cảnh báo ròng `EEW (s)` và mức giảm lệch tầng `LRB (-%)`.
2. **4 Kịch Bản Siêu Động Đất Lịch Sử (Historical Fault Presets):**
   - `SAF M7.3`: Đứt gãy trượt bằng San Andreas (`L = 65 km`, `h = 12 km`, `R = 38 km`, `Vs30 = 260 m/s`, 10 tầng).
   - `TOH M8.8`: Siêu động đất hút chìm Tohoku (`L = 320 km`, `W = 95 km`, `D = 14.0 m`, `R = 95 km`, 14 tầng).
   - `HAY M6.8`: Đứt gãy đô thị nông Hayward (`L = 36 km`, `h = 8 km`, `R = 14 km`, `Vs30 = 210 m/s`, 8 tầng - minh họa tình huống sát vùng mù EEW).
   - `CAS M8.2`: Đới hút chìm Cascadia (`L = 185 km`, `W = 60 km`, `D = 6.4 m`, `R = 64 km`, 12 tầng).
3. **Tiện ích góc phải (Masthead Utilities):**
   - Huy hiệu chế độ kết nối: `DETERMINISTIC TWIN` / `MÔ PHỎNG TẤT ĐỊNH` (hoặc `LIVE API` / `API TRỰC TIẾP` khi mở với `?api=live`).
   - Nút **`Docs & Tech` / `Tài Liệu`**: Mở trình đọc 4 tài liệu kỹ thuật nhúng trực tiếp trong ứng dụng (tự động tạm dừng WebGL nền qua sự kiện `tvt:pause-bg-webgl` để tiết kiệm 100% GPU khi đọc).
   - Nút **`?`**: Mở bảng tra cứu phím tắt.
   - Bộ chuyển ngôn ngữ **`EN` | `VI`**: Đổi toàn bộ giao diện song ngữ ngay lập tức mà không reset camera hay khung 3D.

---

## 2. Thanh Điều Khiển Đứt Gãy & Nền Đất Bên Trái (Left Fault & Site Rail)

Thanh điều khiển bên trái (`256 px`, có thể thu gọn bằng nút `Hide` / `Ẩn` để mở rộng tối đa sân khấu 3D và mở lại bằng nút `Fault` / `Thông số`) chia thành 4 khối rõ ràng:

### A. Chế Độ Chạm 3D Trực Tiếp (3D Click Probe Modes)
- **`Epicenter` / `Chấn tâm`**: Nhấp chuột lên bề mặt bồn địa hoặc mặt phẳng đứt gãy 3D để dời chấn tiêu (`focalDepthKm`, `epicentralDistanceKm`) và phát lại sóng P/S từ `T+2.0s`.
- **`Site Vs30` / `Nền Vs30`**: Nhấp vào bất kỳ điểm nào từ vùng đồi đá granite phía Tây sang vùng phù sa ven vịnh để lấy mẫu vận tốc sóng cắt `Vs30` thực địa.
- **`Inspect` / `Quan sát`**: Nhấp vào Tháp Ngàm Cứng hoặc Tháp Cách Chấn LRB để bật thẻ ghim tọa độ 3D và mở thẳng ngăn phân tích `LRB Lab`.

### B. 4 Lớp Shader Địa Chất (Crustal Layer Overlays)
- **`P/S Waves` / `Sóng P/S`**: Hiển thị mặt sóng nén P (xanh chàm) và sóng cắt S (đỏ san hô) đồng bộ với đồng hồ đứt gãy.
- **`ShakeMap`**: Phủ trường cường độ rung lắc `PGA / MMI` lên địa hình đô thị và bồn địa trầm tích.
- **`Vs30 Basin` / `Nền Vs30`**: Trực quan hóa độ mềm nền đất phù sa so với nền đá gốc vùng cao phía Tây.
- **`Drift X-Ray` / `Lệch X-Ray`**: Làm nổi bật lớp vỏ cắt kết cấu và thanh đo độ lệch từng tầng của cặp tháp đôi.

### C. Cơ Chế Đứt Gãy & 8 Thanh Trượt Tham Số (Mechanism & Sliders)
- Chọn cơ chế đứt gãy: `Strike-Slip` (Trượt bằng), `Reverse` (Nghịch), `Normal` (Thuận).
- Tinh chỉnh 8 thông số vật lý (có bộ chống giật debounce `140 ms`):
  1. `Length (L)`: `10 - 400 km` (chiều dài vết đứt gãy).
  2. `Slip (D)`: `0.2 - 20.0 m` (độ trượt trung bình).
  3. `Depth (h)`: `3 - 65 km` (độ sâu chấn tiêu).
  4. `Dist (R)`: `5 - 200 km` (cự ly chấn tâm tới cặp tháp đôi).
  5. `Basin Vs30`: `150 - 1150 m/s` (vận tốc sóng cắt lớp đất 30 m mặt).
  6. `Tower Floors`: `3 - 24 F` (số tầng thực của hai tòa tháp 3D).
  7. `LRB Period`: `1.80 - 3.60 s` (chu kỳ dao động gối cao su lõi chì).
  8. `LRB Damping`: `10% - 32%` (tỷ số cản trễ lõi chì).

---

## 3. Thanh Kịch Bản Thế Giới Sống 4 Pha (Living World Choreography Bar)

Thanh điều khiển nằm ở góc dưới-trái ngay trên chú thích sóng cho phép nhảy tức thì vào từng giai đoạn ứng phó hoặc kích hoạt chế độ tự động xoay vòng (`Auto` / `Tự động`):

| Pha / Phase | Nhãn nút (EN / VI) | Mốc đồng hồ đồng bộ (`T+`) | Diễn biến 3D quan sát được / Live 3D Staging |
| :--- | :--- | :--- | :--- |
| **01** | `01 Urban Transit` / `01 Đô Thị & Tàu Shinkansen` | Trước `P-arrival` (`2.4 - 4.6 s`) | Tàu Shinkansen chạy `270 km/h`, trạm hố khoan JMA TK-09 bật đèn xanh `NOMINAL`, cổng tín hiệu hiển thị đèn thông đường và drone chờ tại bãi đáp trên cầu cảng. |
| **02** | `02 P-Wave EEW Brake` / `02 Sóng P & Phanh Tàu Tự Động` | Giữa sóng P và S (`P + 1.6 s`) | Trạm JMA TK-09 khóa đĩa vi ba mảng pha bắn vòng sóng EEW màu lam thẳng sang cầu cạn, đèn đỉnh chuyển đỏ-hổ phách, cổng tín hiệu chớp chuỗi vòng cung phanh hổ phách-đỏ trước mũi tàu và Shinkansen phanh từ tính về `0 km/h`. |
| **03** | `03 S-Wave Dampen` / `03 Giảm Chấn LRB & Quét LiDAR` | Sau `S-arrival` (`S + 2.4 s`) | Đoàn tàu đã dừng an toàn (`SAFE STOP`). Sóng S đánh vào bờ: Tháp ngàm cứng bật vòng cảnh báo đỏ; Tháp LRB sáng hào quang vàng kim + khối TMD cân bằng lực; drone tự hành triển khai nón tia `LiDAR` quét biến dạng dọc tháp LRB. |
| **04** | `04 Drone Inspect` / `04 Drone Kiểm Định An Toàn` | Hậu chấn (`>= 28.5 s`) | Drone bay quét nón tia `LiDAR` xanh ngọc dọc mặt đứng hai tòa tháp, bảng đơn khối báo `DRONE: LIDAR OK`, đèn trạm JMA chuyển xanh ngọc và tàu khởi hành thận trọng trở lại. |

*Mẹo sử dụng:* Khi bật `Auto` (`Auto ON`), `SeismicActivityDirector` luân phiên tự động qua cả 4 pha (`9.0 s` -> `8.5 s` -> `9.5 s` -> `9.5 s`). Khi người dùng chọn tay bất kỳ pha nào, `Auto` sẽ tự tắt để giữ nguyên góc khảo sát.

---

## 4. Điều Khiển Camera 3D, Ánh Sáng & Thanh Thời Gian (3D Controls & Bottom Dock)

- **Xoay quỹ đạo & dịch chuyển:** Kéo chuột trái để xoay quanh bồn địa (`OrbitControls`), kéo chuột phải để di chuyển khung nhìn.
- **Quy tắc chống bẫy cuộn trang (Rule 12 Anti-Scroll-Trap):** Lăn con lăn chuột thông thường sẽ không bị canvas khóa lại. Để phóng to/thu nhỏ mô hình 3D, giữ phím `Ctrl` / `Meta` / `Alt` + lăn chuột, hoặc bấm nút **`+`** / **`-`** ở góc dưới-phải khung 3D.
- **4 Góc Nhìn Đặt Sẵn (Camera Presets):** `Basin` (toàn cảnh bồn địa và cầu cảng), `Fault` (cận cảnh mặt đứt gãy và chấn tiêu ngầm), `LRB` (cận cảnh khe hào và lớp gối cao su lõi chì dưới chân tháp), `Aerial` (nhìn từ trên cao). Chuyển góc nhìn mượt mà bằng nội suy hàm mũ (`1 - exp(-6.5 * dt)`).
- **4 Khung Giờ Ánh Sáng (Diurnal Lighting):** `Dawn` (`06:12`), `Coastal` (`15:30` mặc định), `Golden` (`17:15`), `Night` (`20:30` bật ánh sáng nội thất parallax đô thị).
- **Thanh Trượt Đồng Hồ Đứt Gãy (`0 - 45 s`):** Bấm `Play` / `Pause`, `Replay` (quay về `T+0.0s`) hoặc kéo trực tiếp con trượt để dừng hình ở bất kỳ thời điểm nào của quá trình lan truyền sóng P/S.

---

## 5. 4 Ngăn Phân Tích Chuyên Sâu (Observatory Analytical Workbench)

Mở từ thanh nút góc trên-phải sân khấu 3D (`EEW`, `LRB Lab`, `Compare`, `Export`) hoặc nhấn phím `1` - `4`:

1. **`EEW` (Cảnh báo sớm):** Xem gia tốc đồ 3 thành phần `BHZ / BHN / BHE` đồng bộ con trỏ đồng hồ, đường cong suy hao `PGA` theo cự ly `5 - 200 km` (đất nền `Vs30` vs đá gốc `760 m/s`), điều chỉnh `EEW Latency` và theo dõi trạng thái tự ngắt 5 hạ tầng (`ARMED`, `SCRAMMED`, `BLIND`, `STANDBY`).
2. **`LRB Lab` (Cách chấn):** So sánh chi tiết hai tòa tháp (chu kỳ `T`, cắt đáy, lệch tầng, gia tốc mái, hành trình LRB, khe hào `1.25x`), biểu đồ độ lệch từng tầng so với chuẩn `ASCE 7` (`IO 0.7%`, `LS 2.0%`), phổ gia tốc đàn hồi `Sa(T)` và **Bộ tối ưu Pareto khe hào - độ lệch** (kéo giới hạn khe hào rồi bấm `Apply Optimal` để áp dụng thẳng vào tòa nhà 3D).
3. **`Compare` (So sánh):** Bảng đối chiếu trực quan 4 siêu động đất lịch sử kèm nút `Load 3D` nạp ngay lên khung 3D.
4. **`Export` (Xuất tệp):** Sao chép hoặc tải `QuakeML 1.2 (.xml)`, `GeoJSON ShakeMap (.geojson)` kèm mã băm `SHA-256`, sao chép liên kết bằng chứng `?replay=` có xác thực mật mã, hoặc bấm `Print A4 PDF` để in báo cáo kỹ thuật.

---

## 6. Bảng Phím Tắt & Tham Số URL (Keyboard Shortcuts & Query Flags)

| Phím / Tham số | Chức năng / Behavior |
| :--- | :--- |
| `1`, `2`, `3`, `4` | Mở nhanh ngăn `EEW`, `LRB Lab`, `Compare`, `Export` |
| `Space` | Chạy / Tạm dừng đồng hồ lan truyền sóng đứt gãy |
| `R` | Đặt lại góc nhìn camera 3D về preset `Basin` |
| `L` | Chuyển đổi ngôn ngữ giao diện giữa `EN` và `VI` |
| `?` | Bật / Tắt bảng tra cứu phím tắt |
| `Esc` | Đóng hộp thoại Tài liệu, bảng phím tắt hoặc ngăn phân tích phải |
| `?api=live` | Kích hoạt chế độ truy vấn backend FastAPI cùng nguồn `/api/v1/*` |
| `?replay=<token>` | Tự động giải mã, kiểm tra chữ ký `SHA-256` và khôi phục kịch bản đã lưu |
