# 02 — Hướng Dẫn Sử Dụng / User Guide

> Tài liệu hướng dẫn từng bước cách vận hành **Cortex Neuro BCI** từ Đài Quan sát Vỏ não 3D, thanh đạo diễn vòng kín 4 pha Living World cho tới 4 phòng thí nghiệm phân tích chuyên sâu bên dưới.

---

## 1. Bố Cục Không Gian Làm Việc / Workspace Layout

Giao diện theo phong cách **Swiss Clinical Lab Daylight** được tổ chức thành 3 tầng rõ ràng:

1. **Thanh Tiêu Đề Lâm Sàng (Top Masthead)**:
   - Hiển thị nhãn cấu hình cảm biến (`64-CH EEG | 1024-TH`) và trạng thái bộ song sinh (`DETERMINISTIC TWIN`).
   - Nút **`Docs & Tech` / `Tài Liệu`** mở trình đọc tài liệu kỹ thuật tích hợp (tự động tạm dừng WebGL nền để tiết kiệm `100%` GPU khi đọc).
   - Nút **`?`** bật/tắt bảng phím tắt nhanh; bộ chuyển ngôn ngữ **`EN / VI`** đổi song ngữ toàn bộ giao diện tức thì.
2. **Khu Vực Hero Chia Đôi (Above-the-Fold Studio Split)**:
   - **Trái (`>= 66%` chiều rộng)**: Đài Quan Sát Vỏ Não 3D Zurich (`CorticalViewport3D`) kèm thanh HUD góc nhìn, chế độ chiếu sáng, thông số điện cực và thanh đạo diễn vòng kín 4 pha Living World.
   - **Phải (`368 px`)**: Bảng Điều Khiển Thu Nhận (`Cortical Acquisition Console`) chứa 5 tác vụ BCI, 4 chỉ số KPI lâm sàng, chuỗi lọc RBJ Biquad, tóm tắt Kalman và thanh công suất 5 dải sóng.
3. **Phòng Thí Nghiệm Chuyên Sâu 4 Mô-đun (Below-the-Fold Clinical Workbench)**:
   - Tải bất đồng bộ qua `React.lazy` sau nhịp khởi động T=0 (`+180 ms`), gồm 4 thẻ: **Spectral FFT & 64-Ch**, **Kalman & 1024-Ch Spikes**, **Motor CSP & P300**, và **Impedance & BIDS**.

---

## 2. Điều Khiển Đài Quan Sát Vỏ Não 3D / 3D Observatory Controls

### 2.1 Năm Góc Máy Định Sẵn (Camera Presets)

| Nút Bấm (EN / VI) | Mã Preset | Mục Đích Quan Sát / Inspection Focus |
| :--- | :--- | :--- |
| **`HERO`** / **`TOÀN CẢNH`** | `hero` | Góc nhìn tổng thể vỏ não 3D, robot cấy vi sợi 6-DOF, trạm telemetry và bàn tay sinh học |
| **`MOTOR C3/C4`** / **`VẬN ĐỘNG`** | `motor` | Cận cảnh dải vỏ não vận động sơ cấp `C3/C4` và 64 vi sợi polymer nội vỏ não |
| **`X-RAY`** / **`X-QUANG`** | `connectome` | Làm mờ bán trong suốt vỏ não để lộ mạng lưới sợi chất trắng (`WhiteMatterConnectomeGLSL`) và bó vỏ-tủy |
| **`CUTAWAY`** / **`MẶT CẮT`** | `cutaway` | Cắt dọc mặt phẳng sagittal phơi bày lớp chất xám, chất trắng, thể chai và lõi lưỡng cực (`DipoleFieldVolumeGLSL`) |
| **`TOP 10-10`** / **`TRÊN XUỐNG`** | `top` | Chiếu đỉnh từ trên xuống chuẩn 10-10 giúp so sánh đối xứng trái-phải `C3/C4` và đỉnh `Cz` |

### 2.2 Chiếu Sáng, Tương Tác Chuột & Tiêm Lỗi Điện Cực Trực Tiếp

- **Chế độ ánh sáng (`DAYLIGHT` / `DARK-FIELD`)**: Chuyển đổi tức thì giữa phòng lab ban ngày (`ClinicalDaylightPMREM`) và trường tối phẫu thuật (`ObsidianLabPMREM`) với ánh sáng nổi bật cho xung thần kinh.
- **Xoay và Thu Phóng An Toàn (Scroll-Safe Navigation)**:
  - Kéo chuột trái trên khung 3D để xoay quỹ đạo (`OrbitControls` có giảm chấn mượt `dampingFactor = 0.08`).
  - Cuộn chuột thông thường sẽ **cuộn trang web tự nhiên** (không bị kẹt bẫy cuộn). Để thu phóng camera 3D, giữ phím **`Ctrl` / `Cmd` / `Alt` + Cuộn chuột** hoặc bấm nút **`+`** / **`-`** trên HUD.
- **Bấm Trực Tiếp Điện Cực 3D (Raycast Click-to-Mutate)**:
  1. **Nhấp lần 1** vào bất kỳ điện cực vàng khô nào trong 64 cảm biến để chọn kênh đó; thẻ thông số góc dưới trái sẽ hiển thị tên kênh, thùy não, bán cầu (`L / M / R`), `ERD (%)` và trở kháng (`kOhm`).
  2. **Nhấp lần 2** vào chính điện cực đang chọn — hoặc bấm nút **`Inject Hum Fault` / `Tiêm Nhiễu 50/60Hz`** — để tiêm sự cố tiếp xúc điện cực (`> 20 kOhm`). Bản đồ điện thế 3D sẽ chuyển sang đỏ san hô tại vị trí lỗi và vòng cảnh báo EMG màu hổ phách trên cầu nối thần kinh sẽ rung mạnh.
  3. Bấm **`Clear Lead Fault` / `Gỡ Nhiễu Kênh`** để khôi phục kênh về trạng thái tốt (`GOOD`).

---

## 3. Đạo Diễn Vòng Kín 4 Pha Living World / 4-Phase Choreography

Thanh **Neuro-Bionic Loop** ngay dưới khung 3D điều khiển bộ máy trạng thái `NeuroActivityDirector` qua 4 pha tuần tự (mặc định tự chuyển sau mỗi `7.0 s`):

1. **`01 Spike Listen` (`01 Thu Tín Hiệu Nơ-ron`)** — Độ trễ `26.5 ms` · Tần số `42 Hz`:
   - Robot cấy vi sợi 6-DOF căn chỉnh đầu kim quang học ngay trên dải vận động `C3/C4` cùng bộ vòng dẫn hướng tím-lục lam phát xung; vòng nhiễu EMG màu hổ phách dao động mạnh (`emgArtifactLevel = 0.78`); bàn tay sinh học mở nhẹ ở tư thế chờ.
2. **`02 Kalman Decode` (`02 Giải Mã Ý Định Vận Động`)** — Độ trễ `17.8 ms` · Tần số `68 Hz`:
   - Vòng giải mã Kalman Holographic tăng tốc quay (`1.95x`), nhiễu EMG giảm mạnh (`0.46`), 5 ngón tay sinh học bắt đầu uốn định hình trước quanh quả cầu hiệu chuẩn.
3. **`03 Bionic Grasp` (`03 Điều Khiển Tay Sinh Học`)** — Độ trễ `13.6 ms` · Tần số `94 Hz`:
   - Mật độ xung đạt cực đại (`1.0`), 4 ngón và ngón cái đối diện nắm chặt và nâng quả cầu hiệu chuẩn (`+0.135`), toàn bộ LED đầu ngón chuyển sang xanh ngọc xác nhận tiếp xúc xúc giác (`0.94`).
4. **`04 Closed-Loop` (`04 Vòng Kín Phản Hồi 12ms`)** — Độ trễ `11.8 ms` · Tần số `82 Hz`:
   - **Vương Miện Khóa 12ms màu Ngọc Lục Bảo** đóng khớp, nhiễu EMG bị triệt tiêu còn `0.04`, đồng thời 6 xung phản hồi xúc giác màu xanh ngọc chạy ngược từ bàn tay sinh học về lại vỏ não.

- **Chuyển thủ công & Tự động**: Bấm trực tiếp vào bất kỳ nút pha `01..04` nào để nhảy ngay tới tư thế đó (tự tắt auto-cycle để dễ quan sát); bấm nút **`AUTO ON` / `AUTO OFF`** để bật lại chu trình tự động.

---

## 4. Quy Trình Điều Chỉnh DSP Trên Bảng Điều Khiển Phải / Acquisition Rail

1. **Chọn Tác Vụ Thần Kinh (BCI Task Paradigm)**:
   - `Left Hand MI`: Tự động chọn điện cực đối bên `C4` (suy giảm Mu `ERD < -50%`), góc mục tiêu Kalman `135 deg`.
   - `Right Hand MI`: Tự động chọn điện cực đối bên `C3`, góc mục tiêu Kalman `45 deg`.
   - `P300 Oddball`: Chuyển trọng tâm sang thùy đỉnh `Pz`, kích hoạt lưỡng cực P300 và góc `90 deg`.
   - `Resting Alpha`: Tăng mạnh sóng Alpha vùng chẩm `Oz`, góc `270 deg`.
   - `Focus Gamma`: Tăng mật độ sóng Gamma vùng trán `Fz`, góc `0 deg`.
2. **Thử Nghiệm Bộ Lọc RBJ Biquad Không Trễ Pha**:
   - Bật/tắt **`0.5-45 Hz + Notch ON`** vs **`Raw Unfiltered EEG`** để quan sát ngay tác động lên chỉ số `Signal Quality` và độ suy hao nhiễu lưới điện (`dB`).
   - Chuyển đổi giữa **`50 Hz`** (châu Âu/Việt Nam) và **`60 Hz`** (Bắc Mỹ).
   - Kéo thanh trượt **`Bandpass High` (`30–80 Hz`)** và **`EMG / Thermal Noise` (`0.10x–1.50x`)** để kiểm tra khả năng chịu nhiễu của bộ lọc và bộ giải mã.
   - Bấm **`New Epoch #seed`** để tạo phiên dữ liệu tất định mới.

---

## 5. Khai Thác 4 Phòng Thí Nghiệm Chuyên Sâu / Deep Workbench Guide

### Tab 1: `Spectral FFT & 64-Ch` (Phổ FFT & 64 Kênh)
- Xem dải sóng EEG lâm sàng 8 chuyển đạo chuẩn 10-20 (`50 uV / div`, `256 Hz`).
- So sánh đồ thị **Welch PSD** giữa đường chưa lọc (có đỉnh nhọn tại 50/60 Hz) và đường đã lọc.
- Lọc bảng 64 điện cực theo 6 thùy não (`All`, `Prefrontal`, `Frontal`, `Motor`, `Parietal`, `Occipital`, `Temporal`); nhấp vào bất kỳ dòng nào để đồng bộ điểm chọn lên vỏ não 3D.

### Tab 2: `Kalman & 1024-Ch Spikes` (Kalman & Xung 1024 Kênh)
- Bấm chọn 1 trong 8 góc đích (`0, 45, 90, 135, 180, 225, 270, 315 deg`) trên vòng mục tiêu `80 mm` để so sánh quỹ đạo thực, quỹ đạo nhiễu thô và quỹ đạo mượt **ReFIT-Kalman**, theo dõi `Kalman Velocity Gain`, `MSE Suppression (%)` và trạng thái `TARGET LOCKED`.
- Quan sát dạng sóng điện thế hoạt động 3 cụm đơn vị ngoại bào (`48` mẫu, cửa sổ `2.4 ms`), phân cụm PCA và ngưỡng lọc Quiroga MAD của mảng 1024 điểm đo.
- Kiểm tra biểu đồ đáp ứng biên độ **Butterworth bậc 2** (1 chiều `-3 dB` vs không trễ pha `-6 dB` tại tần số cắt và hố khử Notch `> 60 dB`).

### Tab 3: `Motor CSP & P300` (Vận Động CSP & P300)
- **Motor Imagery CSP**: Chọn tác vụ (`Left Hand MI`, `Right Hand MI`, `Resting Alpha`), điều chỉnh thời lượng thử (`1.5–8.0 s`) để xem sự thay đổi của **Wolpaw ITR**, xác suất hậu nghiệm 3 lớp và bảng trọng số không gian `W` trên 8 điện cực `FC3..CP4`.
- **P300 Speller `6x6`**: Nhấp vào bất kỳ ký tự nào trong bảng 36 ký tự (`A–Z`, `1–9`, `_`), chỉnh số lượt nháy `K` (`1–15`) và chu kỳ `SOA (ms)` để khảo sát đánh đổi tốc độ-độ chính xác, xem đường cong ERP `-200..+800 ms` và ghép chuỗi bằng **`Append Symbol`**.

### Tab 4: `Impedance & BIDS` (Trở Kháng & BIDS)
- Kiểm tra bản đồ trở kháng 64 điện cực (ngưỡng lâm sàng `<= 12 kOhm`, tham chiếu `CAR-64`).
- Nhập `Subject ID` (ví dụ `sub-01`), `Session ID` (`ses-01`), chọn `BIDS Task Paradigm`, xem trước tệp sidecar và mã toàn vẹn `SHA-256`.
- Tải xuống trực tiếp **`_eeg.json`**, **`_channels.tsv`**, **`_events.tsv`** hoặc bấm **`Print A4 Clinical PDF`** để xuất phiếu hiệu chuẩn lâm sàng.

---

## 6. Bảng Phím Tắt Studio / Keyboard Shortcuts

| Phím Tắt | Chức Năng (Tiếng Việt) | Function (English) |
| :--- | :--- | :--- |
| **`1` .. `4`** | Chuyển nhanh 4 mô-đun phòng Lab bên dưới | Switch below-the-fold Workbench Lab (`1-4`) |
| **`Space`** | Chạy / Tạm dừng mô phỏng sóng & hoạt ảnh 3D | Play / Pause cortical waves & 3D actors |
| **`R`** | Đặt lại góc máy 3D về preset `HERO` | Reset 3D camera back to `HERO` preset |
| **`L`** | Chuyển đổi ngôn ngữ `EN / VI` | Toggle bilingual interface (`EN / VI`) |
| **`?`** | Bật / tắt bảng chú giải phím tắt | Toggle keyboard shortcut legend |
| **`Esc`** | Đóng bảng phím tắt hoặc cửa sổ Tài Liệu Dự Án | Close shortcut legend or Project Docs drawer |
