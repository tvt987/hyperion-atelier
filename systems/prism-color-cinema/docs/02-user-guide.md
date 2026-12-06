# 02 - Hướng Dẫn Sử Dụng / User Guide

## 1. Bố Cục Giao Diện Phòng Tối DI (Studio Workspace Layout)

**Tiếng Việt:** Giao diện **Prism Color Cinema v4.0** được thiết kế theo chuẩn nền xám trung tính 18% (**SMPTE RP-166 `#161618`**) giúp mắt người chỉnh màu không bị sai lệch thích nghi sắc độ.
**English:** The workspace follows the **SMPTE RP-166 `#161618`** neutral darkroom standard, divided into four ergonomic zones:

1. **Thanh Tiêu Đề Mastering (Top Header Bar):** Hiển thị nhãn pipeline (`AP0 / AP1 · ACEScct · OKLab`), trạng thái **Deterministic Twin** (nhiệt độ đèn & preset đang chạy), bộ chuyển chuẩn màn hình đích (`SDR 100` | `PQ 1000` | `PQ 4000`), nút mở **Tài Liệu Dự Án (`Docs & Tech`)**, bảng phím tắt (`?`), và chuyển ngôn ngữ tức thì **`EN / VI`**.
2. **Sân Khấu 3D DI & Thanh Biểu Đồ Sống (Left 75% Stage + Live Scopes Dock):** Gồm thanh góc máy, thanh điều phối 4 pha Living World (`DI SUITE DIRECTOR`), khung WebGL2 3D, thanh bật/tắt 7 lớp không gian màu, và cụm 3 biểu đồ thời gian thực (**RGB Parade**, **OKLab Vectorscope**, **Luma Histogram**).
3. **Bàn Chỉnh Màu Chính (Right 322px DI Grading Console Rail):** Chứa 5 bộ màu điện ảnh, thanh kéo Wipe / Halation / Grain, chọn không gian làm việc & chuẩn đích, thanh trượt phơi sáng/nhiệt độ màu/tương phản/bão hòa, cụm bi lăn **Lift / Gamma / Gain**, và thông số **ASC-CDL v1.2**.
4. **Bàn Kiểm Định Chuyên Sâu Bên Dưới (Below-the-Fold Diagnostics & Export Workbench):** Tải lười (lazy-loaded) sau khi khung 3D hiển thị xong, gồm 4 phân khu có thanh nhảy nhanh: `01 Scopes & HDR Tone Scale`, `02 ColorChecker CIEDE2000 QC`, `03 ACEScct & Trilinear LUT Probe`, và `04 33x33x33 .cube & A4 QC Export`.

---

## 2. Điều Khiển Sân Khấu 3D & Tương Tác Raycast (3D Stage Controls)

### 2.1 Bốn Góc Máy DI Chuyên Dụng (Camera Presets)

| Phím Tắt | Nút Trên Thanh Điều Khiển | Góc Nhìn 3D (Camera Target) | Mục Đích Kiểm Định |
| :---: | :--- | :--- | :--- |
| `1` | **DI Dual 58/42** (`DUAL_HERO`) | Toàn cảnh phòng tối: màn 4K cong bên trái, bệ OKLab bên phải, Colorist & bàn bi lăn phía trước | Cân đối tổng thể giữa hình ảnh chiếu rạp và biến dạng không gian màu |
| `2` | **4K Wall Macro** (`WALL_WIPE`) | Cận cảnh trực diện màn chiếu tham chiếu 4K HDR cong | So sánh từng chi tiết giữa phim thô `ACEScct RAW` và bản `ACES 2.0 GRADED` qua thanh Wipe |
| `3` | **OKLab Gamut** (`GAMUT_MACRO`) | Cận cảnh bệ hiệu chuẩn quang học & 4 lớp vỏ thủy tinh Fresnel | Quan sát mức độ bao phủ giữa `sRGB`, `Display P3`, `Rec.2020`, `ACEScg` và vị trí 24 ô màu |
| `4` | **LUT Warp View** (`LUT_WARP`) | Góc nhìn trên cao xuống mạng lưới LUT 3D `9x9x9` | Đánh giá độ cong, nén vùng sáng và các điểm vượt gamut (out-of-gamut) trên 729 nút LUT |

### 2.2 Thao Tác Chuột & Cảm Ứng Trực Tiếp Trên Canvas 3D
- **Xoay góc nhìn (Orbit):** Giữ chuột trái và kéo trên khung 3D để xoay quanh phòng tối DI.
- **Thu phóng an toàn không cướp cuộn trang (Rule 12 Zoom):** Dùng hai nút **`-` / `+`** trên thanh điều khiển hoặc giữ **`Ctrl` / `Cmd` / `Alt` + Cuộn chuột**. Cuộn chuột bình thường luôn cuộn trang xuống bàn kiểm định bên dưới một cách mượt mà.
- **Kéo thanh chia Wipe trực tiếp trên màn 4K:** Rê chuột tới đường kẻ màu hổ phách (Kodak Amber) trên màn 4K cong, nhấn giữ và kéo sang trái/phải (`5%` đến `95%`), hoặc nhấp trực tiếp vào vị trí bất kỳ trên khung hình phía trên để đặt thanh Wipe.
- **Chọn 24 ô MacBeth ColorChecker bằng Raycast:** Nhấp vào bất kỳ ô màu nào ở dải 24 ô dưới đáy màn 4K **hoặc** nhấp trực tiếp vào 24 hạt cầu màu 3D bên trong khối OKLab để cô lập ô đó, xem giá trị `dE00` trên thanh callout và trên bảng đèn QC.
- **Chọn bi lăn vật lý trên bàn 3D:** Nhấp vào 1 trong 3 bi lăn **Lift / Gamma / Gain** trên bàn chỉnh màu 3D để tự động chuyển tab bi lăn tương ứng bên cột phải.
- **Đổi ánh sáng phòng tối & Chế độ so sánh:**
  - Nút **Tungsten Lighting / D65 Lighting:** Chuyển phòng tối giữa ánh sáng chuẩn **D65 6500K** (Teal & Amber) và phòng in phim **Tungsten 3200K** (Kodak 2383 + Halation 82% + Wipe 16%).
  - Nút **Split Compare:** Kích hoạt nhanh bộ màu tương phản cao **Bleach Bypass Noir** (Grain 55%, Wipe 18%) và lia máy sang góc **LUT Warp View** để kiểm tra nén độ bão hòa trên lưới 3D.
- **7 Chip Bật/Tắt Lớp (Layer Chips):** Bật/tắt độc lập `ACEScg`, `Rec.2020`, `Display P3`, `sRGB`, `9x9x9 LUT`, `Patches 24`, và `Film Gate` (chùm tia máy chiếu & 44 hạt bụi quang học).

---

## 3. Điều Phối 4 Pha Thế Giới Sống (Living World Choreography Walkthrough)

Thanh **`DI SUITE DIRECTOR`** ngay trên khung 3D cho phép theo dõi tự động hoặc chọn thủ công từng bước trong quy trình hậu kỳ DI:

| Pha | Tên Tiếng Anh / Tiếng Việt | Vị Trí Wipe | Chuyển Động Của Các Thực Thể 3D (Live Choreography) |
| :---: | :--- | :---: | :--- |
| **01** | **01 Log Ingest** / Nạp Phim RAW ACEScg | `74%` | Tay trái Colorist gõ phím nạp RAW có đèn nền, tay phải đặt trên vòng Gamma; đầu dò bay tuần tra chờ phía trên bệ quang học; tia chiếu xanh mát ACEScct |
| **02** | **02 Gamut Probe** / Hiệu Chuẩn Đầu Dò HDR | `48%` | Drone đầu dò CIE/ACES hạ xuống quét zíc-zắc toàn màn hình 4K HDR 1000-nit với vòng quang phổ cyan/gold; Colorist dõi mắt theo quỹ đạo đầu dò |
| **03** | **03 Color Grade** / Chỉnh Màu Trackball 3D | `28%` | Colorist cúi người vào bàn điều khiển, hai tay lăn đối xứng hai bi **Gamma & Gain** làm 3 bi lăn 3D quay nhanh và vòng sáng GLSL nhịp theo; drone bay vòng kiểm định quanh khối OKLab; chùm laser chuyển sắc hổ phách ấm |
| **04** | **04 Master Lock** / Xuất Bản Chiếu Rạp DCI-P3 | `8%` | Tay phải Colorist nâng bảng **ACES 2.0 Approval Slate** gõ nhịp clapperboard rõ nét; **Dolby Vision / ACES 2.0 Master Seal** bên cánh phải nâng lên, xoay hào quang và phát sáng vàng rực |

- **Nút `Auto Cycle` / `Manual`:** Khi bật `Auto Cycle`, hệ thống tự động chuyển lần lượt qua 4 pha sau mỗi **`8.5 giây`** (tự dừng khi tab trình duyệt ẩn). Nhấp vào bất kỳ nút pha nào sẽ khóa ở pha đó và chuyển sang `Manual`.
- **Nút `PAUSE` / `PLAY` (hoặc phím `Space`):** Tạm dừng hoặc chạy tiếp chuyển động xoay bệ Gamut và diễn hoạt của các nhân vật 3D.

---

## 4. Quy Trình Chỉnh Màu & Xuất Sản Phẩm (Core Grading & Export Workflows)

### Bước 1: Chọn Bộ Màu Khởi Đầu & Chuẩn Màn Hình Đích
- Trên cột phải **`DI GRADING CONSOLE`**, chọn một trong 5 bộ màu điện ảnh chuẩn hóa:
  1. **ACES 2.0 Reference** (trung tính chuẩn 1:1)
  2. **Teal & Amber Blockbuster** (mặc định khởi tạo, vùng tối xanh ngọc, vùng sáng hổ phách)
  3. **Kodak 2383 Print Film** (tương phản phim nhựa cổ điển)
  4. **Bleach Bypass Noir** (bão hòa thấp `42%`, tương phản cao `1.46x`)
  5. **HDR 4000 Specular Master** (không gian làm việc `Rec2020`, đích `HDR_PQ_4000`)
- Chọn không gian làm việc (`Working Space`) và chuẩn màn hình đích (`SDR 100`, `PQ 1000`, `PQ 4000`) ở cột phải hoặc ngay trên thanh tiêu đề.

### Bước 2: Tinh Chỉnh Quang Học, Thông Số Sơ Cấp & Bi Lăn RGB
- Kéo các thanh trượt **Split Wipe**, **35mm Halation** (quầng đỏ-cam quanh đèn HDR > 4.0 linear), và **Optical Grain** (hạt bạc 35mm).
- Điều chỉnh **Exposure (`-2.5` đến `+2.5 EV`)**, **Kelvin Temp (`3000K` đến `10000K`)**, **Contrast (`0.60x` đến `1.80x`)**, và **Saturation (`0%` đến `220%`)**.
- Chuyển qua 3 tab **LIFT** (`-0.25..+0.25`), **GAMMA** (`0.55..1.65`), **GAIN** (`0.50..1.80`) để tinh chỉnh từng kênh `R / G / B` và quan sát điểm định vị di chuyển trên vòng bi lăn vector cùng bộ tham số **ASC-CDL (`SLOPE`, `OFFSET`, `POWER`)** cập nhật tức thời.

### Bước 3: Kiểm Định Scopes, 24 Ô ColorChecker & ACEScct Probe
- Quan sát trực tiếp 3 biểu đồ dưới sân khấu 3D: **RGB Parade (IRE)** (kèm `% cháy / % bệt`), **OKLab Vectorscope** (có trục chuẩn màu da **I-LINE SKIN**), và **Luma Histogram** (16 dải độ sáng neo tại `18% MID`).
- Cuộn xuống phần **Workbench**:
  - `01 Scopes & HDR Tone Scale`: Xem biểu đồ móng ngựa sắc độ **CIE 1931 xy** (quỹ tích phổ `380-700nm`), đường cong **ACES 2.0 EV (`-6.5` đến `+10 EV`)**, và dạng sóng 6 vùng chiếu rạp.
  - `02 ColorChecker CIEDE2000 QC`: Nhấp từng ô trong 24 ô **MacBeth** để so sánh `REF vs GRADED`, phân tích chuyển không gian **Bradford D60/D65**, và kiểm tra biểu đồ cột `dE00` so với giới hạn điện ảnh (`1.0`) và phát sóng (`2.0`).
  - `03 ACEScct & Trilinear LUT Probe`: Kéo 3 thanh `R / G / B` tuyến tính AP1 để kiểm chứng sai số khứ hồi mã hóa **ACEScct**, phép biến đổi sang **ACES2065-1 (AP0)**, và độ lệch tối đa giữa nội suy tam tuyến `.cube 17x17x17` với giải tích ACES 2.0.

### Bước 4: Xuất Tệp `.cube` 3D LUT, `.cdl` XML, Báo Cáo PDF A4 & Đối Soát FastAPI
- Tại mục `04 33x33x33 .cube & A4 QC Export`:
  1. Nhập **LUT Identifier / Title** (tối đa 64 ký tự) và chọn độ phân giải **`33x33x33` (35,937 điểm)** hoặc **`17x17x17` (4,913 điểm)**.
  2. Kiểm tra tức thì mã băm toàn vẹn **SHA-256** (tính qua WebCrypto `crypto.subtle.digest`), độ lệch RGB trung bình (`MEAN RGB DELTA`), và tỷ lệ nút chạm ngưỡng (`CLIPPED NODES`).
  3. Bấm **`Download .cube`**, **`Download .cdl`**, **`Copy XML`**, hoặc **`Print A4 QC PDF`** (tự động ẩn thanh điều khiển theo `@media print` để in hồ sơ QC sạch đẹp).
  4. Khi chạy kèm máy chủ cục bộ `uvicorn app.main:app --port 8000`, bấm **`Verify Local FastAPI (:8000)`** để xác thực SHA-256 khớp 1:1 với backend Python 3.12.

---

## 5. Bảng Phím Tắt Nhanh (Keyboard Shortcuts)

| Phím | Chức Năng (EN / VI) |
| :---: | :--- |
| `1` - `4` | Chuyển nhanh 4 góc máy 3D DI (`DUAL_HERO`, `WALL_WIPE`, `GAMUT_MACRO`, `LUT_WARP`) |
| `Space` | Chạy / Dừng diễn hoạt Living World & xoay bệ OKLab |
| `R` | Đặt lại góc máy về toàn cảnh `DI Dual 58/42` |
| `L` | Đổi ngôn ngữ giao diện `EN / VI` |
| `?` | Mở / Đóng hộp chú giải phím tắt |
| `Esc` | Đóng bảng phím tắt hoặc ngăn đọc tài liệu `Docs & Tech` |
