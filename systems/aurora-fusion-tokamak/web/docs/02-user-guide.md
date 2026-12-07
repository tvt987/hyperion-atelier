# 02. Hướng Dẫn Sử Dụng / User Guide — Aurora Fusion v4.0

> **Tài liệu thao tác từng bước cho Sân khấu 3D Tokamak Cadarache, Bộ điều phối Kịch bản 4 Pha Living Stage, Bảng điều khiển Vật lý Plasma và Phòng Lab Phân tích Chuyên sâu.**

---

## 1. Khởi Động & Điều Khiển Cơ Bản / Quick Start & Stage Navigation

### 1.1 Bố Cục Màn Hình (Single-Stage Control Room)
Khi mở ứng dụng, không gian làm việc được chia thành ba vùng chính giúp quan sát đồng thời mô hình 3D và số liệu vật lý mà không cần chuyển trang:

1. **Thanh Tiêu Đề (Top Masthead):** Hiển thị hệ số khuếch đại `Q`, chế độ đánh lửa, trạng thái ổn định MHD, chế độ sân khấu hiện tại, tầng tính toán (`WebGPU · 50K MHD` hoặc `WebGL2 · Fallback`), đồng hồ hiệu năng `FPS / ms`, nút **Docs & Tech** (mở bộ tài liệu kỹ thuật này), bảng phím tắt **`?`** và công tắc ngôn ngữ **`EN / VI`**.
2. **Sân Khấu 3D Cadarache (Trái, >= 66% chiều rộng):** Gồm thanh công cụ Camera & Ánh sáng, thanh **Living Stage 4 Pha**, khung 3D tương tác trực tiếp và dải 6 chỉ số telemetry cốt lõi (`P_fus`, `Q`, `Lawson n*T*tau`, `q95`, `Greenwald f_G`, `Divertor q_div`).
3. **Bảng Điều Khiển & Chẩn Đoán (Phải) + Phòng Lab Chuyên Sâu (Phía Dưới):** Chứa 5 cấu hình lò mẫu, 4 chế độ lớp phủ vật lý 3D, 6 thanh trượt thông số plasma, 4 chế độ chống đứt gãy MHD, ngăn kéo nhanh `Deep Lab` và khu vực `DeepWorkbench` bên dưới.

### 1.2 Thao Tác Chuột & Phím Tắt Studio (Mouse & Keyboard Shortcuts)
Ứng dụng tuân thủ nguyên tắc điều hướng không cản trở cuộn trang tự nhiên:

- **Kéo chuột trái trên khung 3D:** Xoay quỹ đạo tự do (`OrbitControls` có giảm chấn mượt).
- **Cuộn con lăn chuột bình thường:** Cuộn trang web tự nhiên xuống khu vực `DeepWorkbench` (không bị khóa kẹt vào canvas 3D).
- **Phóng to / Thu nhỏ mô hình 3D:** Giữ **`Ctrl` / `Cmd` / `Alt` + Cuộn chuột**, hoặc nhấn nút **`+`** / **`-`** trên thanh công cụ sân khấu.
- **Nhấp trực tiếp vào bộ phận 3D (Direct Raycasting):** Di chuột để xem thẻ thông số nổi theo tọa độ 3D và nhấp để kích hoạt hành động tức thì (chi tiết tại Mục 4).

| Phím Tắt / Key | Chức Năng (Tiếng Việt) | Function (English) |
| :--- | :--- | :--- |
| `1`, `2`, `3`, `4` | Chuyển nhanh 4 góc nhìn Camera (`Hero`, `Cutaway`, `Divertor`, `Top View`) | Switch across 4 camera presets |
| `Space` | Tạm dừng / Tiếp tục mô phỏng plasma và diễn hoạt 3D | Play / Pause plasma & actor simulation |
| `R` | Đặt lại góc camera về `Hero` và mở góc cắt Cryostat 270 độ | Reset camera to Hero & 270-deg cutaway |
| `L` | Chuyển đổi tức thì ngôn ngữ `EN` / `VI` | Toggle English / Vietnamese locale |
| `?` | Mở / Đóng bảng chú giải phím tắt | Toggle keyboard shortcut legend |
| `Esc` | Đóng cửa sổ Tài Liệu, bảng phím tắt hoặc ngăn kéo `Deep Lab` | Close Docs drawer, shortcut popover, or Deep Lab |

*(Lưu ý: Toàn bộ phím tắt tự động bỏ qua khi con trỏ đang nhập liệu trong ô `INPUT`, `TEXTAREA` hoặc `SELECT`.)*

---

## 2. Góc Nhìn Camera, Ánh Sáng & Vỏ Cắt Cryostat / Cameras & Lighting

### 2.1 Bốn Góc Nhìn Camera Chuyên Dụng
1. **`Hero` (Phím `1`):** Toàn cảnh hầm lò Cadarache 3/4 nhìn thẳng vào cửa sổ cắt 90 độ, thấy trọn bộ lõi plasma, 18 cuộn D, Tay Máy Xử Lý Từ Xa ITER, Súng Bắn Viên Nhiên Liệu D-T siêu lạnh và Drone quét từ thông.
2. **`Cutaway` / `POLOIDAL` (Phím `2`):** Cận cảnh mặt cắt chữ D poloidal; hệ thống tự động ẩn 3 cuộn từ trường TF phía trước cửa sổ cắt để lộ rõ mặt cắt lớp vỏ chăn Beryllium và đường sức xoắn `q95`.
3. **`Divertor` (Phím `3`):** Hạ góc nhìn xuống rãnh X-point đáy lò để quan sát cận cảnh 54 khối cassette Divertor Vonfram phát sáng theo thông lượng nhiệt `q_div`.
4. **`Top View` / `NBI_TOP` (Phím `4`):** Góc nhìn từ trên cao xuống đỉnh lò, phù hợp theo dõi hướng bơm tiếp tuyến của 2 chùm hạt NBI và vòng vương miện đánh lửa `Q > 10`.

### 2.2 Ba Chế Độ Ánh Sáng Hầm Lò & Nút Cắt Vỏ Cryostat
- **`Burn Mode` (`CADARACHE_BURN`):** Bầu không khí vận hành chuẩn nền tím obsidian tôn nổi ánh plasma Cherenkov-Violet / Magenta và ánh cam Vonfram.
- **`Hall Noon` (`HALL_INSPECTION`):** Tăng cường độ đèn trần công nghiệp (`keyLight 4.2`, PMREM `1.52`) để kiểm tra chi tiết cơ khí bê tông, cuộn đồng `Nb3Sn` và mặt cắt poché.
- **`Cryo Quench` (`CRYO_QUENCH`):** Chuyển ánh sáng hầm lò sang tông xanh lạnh và kích hoạt ngay hiệu ứng sóng bức xạ phun khí Neon MGI.
- **`Cutaway 270` / `Closed 360`:** Đóng hoặc mở cánh cửa 90 độ của lớp vỏ ngoài Cryostat Titan để quan sát lò ở trạng thái khép kín hoàn toàn hoặc cắt lớp kỹ thuật.

---

## 3. Kịch Bản Living Stage 4 Pha / 4-Phase Choreography Walkthrough

Thanh **`LIVING STAGE`** (hoặc **`KỊCH BẢN`** khi bật `VI`) nằm ngay phía trên khung 3D điều khiển đồng bộ cả thông số vật lý lẫn toàn bộ diễn viên 3D:

| Pha / Phase | Nhãn Hiển Thị | Thời Lượng | Diễn Biến Vật Lý & Chuyển Động 3D Tương Ứng |
| :--- | :--- | :--- | :--- |
| **01** | `01 RH Boom & Coils` / `01 Tay Máy & Cuộn TF` | `8.5 s` | Nạp dòng siêu dẫn 4.5K `Nb3Sn` (`5.3 T`, `15.0 MA`, `16.5 keV`). Tay Máy Xử Lý Từ Xa ITER vươn dài vào cửa sổ cắt quét laser ngọc lục bảo lên các tấm Divertor Vonfram/Beryllium; dải ống cryo sáng rực và tự thu gọn trước khi gia nhiệt. |
| **02** | `02 Pellet & NBI` / `02 Viên D-T & NBI` | `8.5 s` | Tay máy RH khóa kín trong vỏ bọc chắn bức xạ. Súng bắn viên nhiên liệu D-T siêu lạnh phóng `12` viên phát quang cyan xuyên vào xuyến plasma, đồng thời hai chùm NBI tiếp tuyến (`P_aux = 78 MW`) và `16` gói xung ion đẩy nhiệt lõi đạt `150M °C`. |
| **03** | `03 MGI & ELM Clamp` / `03 Phun MGI & ELM` | `8.5 s` | Kích hoạt nhiễu bất ổn biên (`kinkPerturbation = 0.56`) cùng chế độ `HYBRID_AI_MGI`. Đầu phun MGI dao động xả đám mây `18` mảnh tinh thể Neon lạnh vào vùng biên, kết hợp `18` tia cảnh báo ELM hổ phách bị `6` cung kẹp từ trường phản hồi màu cyan khống chế. |
| **04** | `04 Ignition Q>10` / `04 Đánh Lửa Q>10` | `9.0 s` | Đạt cân bằng nhiệt hạch tự cháy (`6.2 T`, `16.4 MA`, `20.5 keV`, `n_e = 1.08e20`). Súng viên D-T duy trì nhịp cấp liệu ổn định, vòng vương miện Ngọc Lục Bảo - Vàng cùng `12` đèn hiệu trên đỉnh lò rực sáng, Drone nâng độ cao (`y = 2.86 m`) quét hào quang đánh lửa. |

- **Chế độ `Auto: ON`:** Tự động luân chuyển liên tục cả 4 pha theo chu kỳ `34.5 giây`.
- **Chọn pha thủ công:** Nhấn trực tiếp vào bất kỳ nút pha `01..04` nào để khóa cảnh tại pha đó (`Auto` chuyển sang `OFF`) và tự động nạp cấu hình vật lý gợi ý cho pha. Nhấn **`Auto: OFF`** để bật lại vòng lặp tự động bất kỳ lúc nào.

---

## 4. Tương Tác Trực Tiếp Trên Mô Hình 3D / Direct 3D Picking Workflows

Di chuột lên các cụm thiết bị bên trong khung 3D để xem thẻ thông số sống động, sau đó nhấp chuột để kích hoạt lệnh điều khiển thực tế:

1. **Nhấp vào Lõi Plasma (`D-T Burning Plasma Core`):** Bơm ngay kịch bản sự cố `ITER_MHD_FAULT` (`m/n = 2/1` kink wobble, `f_G > 1.0`, chế độ phòng thủ `NONE`). Quan sát vòng plasma lập tức rung lắc dữ dội và chuyển sang cảnh báo cam-đỏ.
2. **Nhấp vào Van Phun Khí Lạnh (`Neon MGI / SPI Valve` ở góc phải trên vỏ Cryostat):** Kích hoạt tức thì chế độ **`HYBRID_AI_MGI`** (`60 kA` cuộn yên ngựa, `6.5 kPa*m^3` Neon, độ trễ `7.5 ms`). Quan sát tia phun Neon xanh ngọc bùng ra, dập tắt rung lắc kink và làm mát tức thì dải nhiệt Divertor.
3. **Nhấp vào Dải Divertor đáy lò (`Tungsten Divertor 54x`):** Tự động chuyển camera sang góc cận cảnh `DIVERTOR` để kiểm tra tải nhiệt `q_div` so với ngưỡng `10.0 MW/m^2`.
4. **Nhấp vào Cổng Bơm Chùm Hạt (`1 MeV D0 Neutral Beam`):** Tăng thêm `+15 MW` công suất gia nhiệt phụ `P_aux` (tối đa `120 MW`) để quan sát ảnh hưởng tức thì lên nhiệt độ, `Q` và suy giảm `tau_E`.
5. **Nhấp vào Cuộn D Siêu Dẫn (`18x Nb3Sn D-Coils`):** Bật lớp phủ **`Flux Surfaces`** làm nổi bật lồng từ thông separatrix và các đường sức từ xoắn `q95`.

---

## 5. Bảng Điều Khiển Vật Lý & Phòng Lab Chuyên Sâu / Controls & Deep Workbench

### 5.1 Bảng Điều Khiển Bên Phải (`Plasma & Magnetics Deck`)
- **5 Nút Cấu Hình Lò (`REACTOR BASELINE`):** Chuyển nhanh giữa `ITER Q=10`, `SPARC 12.2T`, `JET DTE2`, `EU-DEMO` và `MHD FAULT`.
- **4 Lớp Phủ Vật Lý 3D:** `Plasma Burn`, `Flux Surfaces`, `ELM Kink`, `Neon MGI`.
- **2 Nút Tác Chiến Nhanh:** `Inject 2/1 Kink` (bơm sự cố) và `Fire Neon MGI` (kích hoạt dập xung lai AI+MGI).
- **6 Thanh Trượt Thông Số Lõi:**
  - Từ trường xuyến `B_T`: `2.0 – 14.0 T`
  - Dòng điện plasma `I_p`: `2.0 – 22.0 MA`
  - Nhiệt độ ion lõi `T_i0`: `4.0 – 40.0 keV`
  - Mật độ electron `n_e`: `0.30 – 3.60 x10^20 m^-3`
  - Công suất gia nhiệt phụ `P_aux`: `5.0 – 120.0 MW`
  - Điện tích tạp chất hiệu dụng `Z_eff`: `1.00 – 3.00`
- **4 Chế Độ Giảm Thiểu MHD:** `Open-Loop`, `3D Saddle AI`, `MGI / SPI Neon`, `Hybrid AI+MGI`.

### 5.2 Quy Trình Khám Phá 4 Mô-đun `DeepWorkbench` (Phía Dưới / Nút `Deep Lab`)
Cuộn xuống dưới khung 3D hoặc nhấn nút **`Deep Lab`** để mở ngăn kéo tóm tắt và truy cập đầy đủ 4 tab phân tích:

1. **`Lawson Q>10` (`LawsonAnalyticsTab`):** Phân tích đồ thị log-log đường cong đánh lửa Lawson (`Q=1`, `Q=10`, `Q=inf`), mặt cắt từ thông Miller 5 lớp (`PoloidalFluxSvg`), bảng biên dạng xuyên tâm 1D từ `rho = 0` đến `rho = 1` và cán cân công suất nhiệt (`P_fus`, `P_alpha`, `P_brem`, `P_loss`, `tau_E`).
2. **`4-Machine Compare`:** Bảng đối chiếu trực tiếp 4 lò `ITER Q=10`, `SPARC 12.2T`, `JET DTE2`, `EU-DEMO` về `R0/a`, `B_T`, `I_p`, `P_fus`, `Q`, `q95`, `f_G`, `q_div`, `n*T*tau` kèm nút nạp một chạm.
3. **`MHD Quench Lab` (`MhdControlTab`):** Điều chỉnh dòng cuộn yên ngựa (`0–120 kA`), lượng khí Neon MGI (`0–15 kPa*m^3`), độ trễ dự báo AI (`ms`) và xem biểu đồ suy giảm sốc nhiệt + dao động kink trong `0–50 ms` (`QuenchTimelineSvg`) cùng kết luận toàn vẹn buồng lò (`PROTECTED` / `ELEVATED_STRESS` / `THERMAL_QUENCH_HAZARD`).
4. **`IMAS & A4 Report` (`ImasExportTab`):** Nhập `Shot Number` (mặc định `134173`) và `Run ID`, kiểm tra mã băm xác thực `Canonical SHA-256 Digest`, bấm **`Copy IMAS JSON`** hoặc **`Download .json`** (tệp `imas_ids_shot_<shot>_run_<run>.json`), hoặc bấm **`Print A4 Pulse PDF`** để in bản tóm tắt xung chuẩn khổ giấy A4.
