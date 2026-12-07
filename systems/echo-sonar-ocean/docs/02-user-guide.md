# 02. Hướng Dẫn Sử Dụng / User Guide — Echo Sonar v4.0

> **Hướng Dẫn Tương Tác Từng Bước Nhà Hát Khảo Sát Biển Sâu A3, Biên Đạo 4 Pha & Ngăn Phân Tích Thủy Âm**
> **Step-by-Step Interactive Walkthrough of the A3 Abyssal Theater, 4-Phase Living World & Physics Workbench**

---

## 1. Bố Cục Giao Diện Nhà Hát A3 / Persistent A3 Theater Workspace

Giao diện **Echo Sonar v4.0** được tổ chức theo bố cục 5 vùng không chồng lấn, giữ cho sân khấu WebGL2 3D luôn sống liên tục trên cả màn hình máy tính (`1440x900`) và thiết bị di động (`390x844`, `0px` tràn ngang):

1. **Thanh Tiêu Đề Lệnh 50px (Top Command Masthead):**
   - Bên trái: Biểu trưng radar sonar, tiêu đề `ECHO SONAR`, nhãn phiên bản `v4.0 A3` và trạng thái động cơ (`DETERMINISTIC TWIN` hoặc `LIVE API` khi mở URL kèm `?api=live`).
   - Bên phải: Dải thông số thời gian thực (`DEPTH` độ sâu đáy tại điểm nadir, `SOFAR` độ sâu trục kênh âm, `SWATH` bề rộng dải quét, `SE` dư tín hiệu chủ động), nhãn nhịp khung hình `FPS | ms | GPU/SW`, nút đổi chế độ hiển thị `Pelagic / Backscatter`, nút mở tài liệu **`Docs & Tech`**, nút bảng phím tắt `?` và bộ chuyển ngôn ngữ tức thì `EN / VI`.
2. **Cột Điều Khiển Chiến Thuật Bên Trái 248px (Left Tactical Mission Rail):**
   - Có thể thu gọn bằng nút `Hide Rail` (`Ẩn Cột`) và mở lại bằng nút nổi `Controls` (`Điều Khiển`) để mở rộng tối đa khung nhìn 3D.
   - Chứa lựa chọn **Khu Vực Địa Hình** (3 địa hình), **Vùng Hải Dương** (4 lưu vực), **Chế Độ Chạm 3D** (`Beacon / Source / Inspect`), **4 Lớp Phủ Thủy Âm**, **4 Thanh Trượt AUV & MBES** và **Thẻ Phán Quyết Phao Đích** (kèm 2 nút nạp nhanh `SOFAR Hit` và `Shadow`).
3. **Sân Khấu Biển Sâu 3D Trung Tâm (Persistent Full-Bleed 3D Stage):**
   - Hiển thị địa hình vực sâu cắt lớp địa chất, đội hình đôi tàu lặn HUGIN-6000 AUV (dẫn đường + hộ tống quét song song), Trạm Đáy Thủy Âm Ba Chân Tự Hành (Benthic Acoustic Lander), cá đuối Manta, mực khổng lồ phát quang, đàn 24 cá đèn lồng, ống khói đen `380C`, chùm tia SOFAR RK4 và mặt trần đại dương.
   - Góc trên trái là thẻ ngữ cảnh chế độ/vùng biển; góc trên phải là **Thanh Biên Đạo 4 Pha Thế Giới Sống** cùng nút **Tour 4 Điểm** và **Âm Thanh Foley**; góc dưới trái là bảng chú giải màu địa hình & thủy âm.
4. **Thanh Khởi Động Ngăn Phân Tích Bên Phải 44px (Right Physics Lab Strip):**
   - Bốn nút dọc `SOFAR`, `Budget`, `4 Provs`, `Export` mở ngăn trượt `AcousticsWorkbenchDrawer` rộng `372px` ở cạnh phải mà **không tắt hoặc khởi tạo lại sân khấu 3D**.
5. **Thanh Tiến Độ & Camera Dưới Cùng 52px (Bottom Mission Scrubber & Camera Dock):**
   - Chứa 4 góc nhìn camera mượt + nút `Reset`, nút `Pause / Scan` và thanh kéo tiến độ hành trình AUV `0-100%`, 3 chỉ số hiệu suất (`Coverage km2/h`, `Ping Hz`, `Battery h`), nút mở nhanh `Physics Lab` và nút in báo cáo `A4 PDF`.

---

## 2. Điều Khiển Sân Khấu 3D, Camera & Chế Độ Chạm / 3D Stage Controls & Camera Presets

### Thao Tác Chuột & Quỹ Đạo Camera (OrbitControls)
- **Kéo chuột trái:** Xoay quỹ đạo 3D tự do quanh vực sâu (góc cực được giới hạn mượt để giữ phối cảnh đại dương ổn định).
- **Cuộn con lăn chuột:** Thu phóng trong dải khoảng cách `5.5` đến `48.0` đơn vị sân khấu.
- **Kéo chuột phải:** Dịch chuyển tâm nhìn (pan). Khi bạn tự xoay chuột, hệ thống lập tức nhả chế độ nội suy camera tự động để không giằng tay người dùng.

### 4 Góc Nhìn Camera Nội Suy Hàm Mũ (Zero-Snap Exponential Camera Presets)
Tất cả các nút ở góc dưới trái thanh dock đều dịch chuyển camera bằng nội suy hàm mũ độc lập tốc độ khung hình (`1 - exp(-7.2 * dt)`):

| Nút Camera | Mã Preset | Mục Đích Quan Sát / Inspection Focus |
| :--- | :--- | :--- |
| **Trench** (`Vực Sâu`) | `TRENCH` | Góc nhìn toàn cảnh 3/4 bao quát địa hình đáy vực, đội hình đôi AUV, Trạm Đáy Ba Chân, Manta, Mực Khổng Lồ và ống khói đen. |
| **AUV Chase** (`Theo AUV`) | `AUV_CHASE` | Camera bám đuổi phía sau tàu lặn HUGIN-6000 theo hướng di chuyển (độ mượt `1 - exp(-3.8 * dt)`). |
| **Chimney** (`Ống Khói`) | `CHIMNEY_MACRO` | Cận cảnh ống khói đen thủy nhiệt `380C` chính cùng luồng khói khoáng sulfide và khe nứt magma. |
| **SOFAR Side** (`Mặt Cắt`) | `SOFAR_PROFILE` | Góc nhìn cắt ngang toàn bộ cột nước từ mặt biển `0 m` xuống `4.000 m` để quan sát đường cong khúc xạ tia RK4. |
| **Reset** (`Đặt Lại`) | Phím `R` | Trả camera mượt mà về góc nhìn chuẩn `TRENCH`. |

### Chuyển Chế Độ Hiển Thị Vật Lý (Visual Modes)
Nhấn nút `Pelagic / Backscatter` trên thanh tiêu đề hoặc bấm phím `B`:
- **Pelagic (`ABYSSAL_PELAGIC`):** Ánh sáng biển sâu với suy hao quang phổ Beer-Lambert, dải màu địa hình theo độ sâu và tia sáng mặt biển xuyên qua cửa sổ Snell.
- **Backscatter (`SONAR_BACKSCATTER`):** Chế độ cường độ tán xạ ngược thủy âm chuẩn Kongsberg — làm tối môi trường nước để nổi bật độ phản xạ đá bazan dốc (vàng đồng) so với bùn trầm tích mềm (lục lam đậm).

### 3 Chế Độ Tương Tác Chạm 3D (3D Click Placement)
Chọn chế độ trong mục **3D Click Placement** ở cột trái rồi nhấp trực tiếp lên sân khấu 3D:

1. **Beacon (`TARGET_BEACON` — mặc định):** Nhấp vào bất kỳ điểm nào trên đáy biển hoặc cột nước để thả **Phao Đích Thủy Âm**. Động cơ lập tức chiếu vị trí sang cự ly ngang `3-38 km` và độ sâu mục tiêu, chạy bộ đánh giá `evaluateBeaconDetection` để trả về kết quả `SOFAR DUCT HIT` (ngọc lam), `RAY BOUNCE HIT` (hổ phách) hoặc `SHADOW ZONE` (đỏ san hô) kèm sai số tia gần nhất và thời gian truyền âm.
2. **Source (`SOFAR_SOURCE`):** Nhấp vào cột nước để dời độ sâu nguồn phát SOFAR (`40-2.800 m`) và dò lại tức thì toàn bộ 15 tia RK4 trong không gian 3D.
3. **Inspect (`INSPECT`):** Rê chuột hoặc nhấp vào 1 trong 9 đối tượng 3D có vùng bắt tia (`HUGIN-6000 AUV`, `HUGIN-6000 Wingman`, `Benthic Acoustic Lander`, `Black Smoker 380C`, `Acoustic Beacon`, `SOFAR UUV Glider`, `R/V Falkor Surface`, `Bioluminescent Manta`, `Abyssal Giant Squid`) để ghim thẻ thông số kèm đường dẫn chiếu 3D-to-2D.

---

## 3. Biên Đạo 4 Pha Thế Giới Sống & Tour 4 Điểm / 4-Phase Living World Choreography & Guided Tour

Ở góc trên phải khung hình 3D là thanh điều khiển `Abyssal Activity Choreography` (`living-activity-bar`). Ở chế độ `Auto` (bật mặc định), bộ đạo diễn `AbyssalActivityDirector` tự động luân chuyển mượt mà mỗi **`10,5 giây`** qua 4 pha. Bạn có thể nhấp trực tiếp vào từng nút pha để khóa cố định cảnh diễn, bấm `Tour` (phím `T`) để khởi chạy hành trình máy quay 4 điểm tự động, hoặc bấm `Auto` để chạy lại chu kỳ:

1. **`01 Dual-AUV Deploy` (`SUB_DIVE` — AUV Kép & Trạm Đáy):**
   - Trạm Đáy Thủy Âm Ba Chân (Autonomous Benthic Acoustic Lander) ổn định trên sống đá bazan Mariana với dàn thủy âm 4 nhánh quay tròn và đèn nhấp nháy thu hồi; đội hình đôi HUGIN-6000 AUV (tàu vàng dẫn đường + tàu hộ tống Wingman) hạ độ cao đồng bộ USBL dọc sườn vực.
2. **`02 Multibeam Ping` (`MULTIBEAM_PING` — Quét Sonar Đa Tia):**
   - Hai tàu HUGIN-6000 giãn cự ly ngang thành hành lang quét đôi 128 tia song song (`+58%` cường độ sáng), 3 vòng sóng ping lục lam - ngọc lục bảo lan tỏa từ bụng AUV xuống đáy biển; dàn thủy âm Trạm Đáy tăng tốc xoay và màn hình thác nước spectrogram tăng nhịp quét.
3. **`03 Bio Contact` (`BIO_CONTACT` — Sinh Vật Biển Sâu):**
   - Cá đuối Manta phát quang và Mực Khổng Lồ kênh SOFAR lượn vào trung tâm vùng quét kèm vòng sóng gợn phát quang bùng sáng khi dải tia 128 chùm quét qua; đàn 24 cá đèn lồng tăng tốc quay quanh trong khi tia liên kết thủy âm từ Trạm Đáy chuyển sang màu ngọc lam bám theo phản hồi sinh học.
4. **`04 Seabed Lock` (`SEABED_LOCK` — Khóa Đáy Đại Dương):**
   - Cánh tay thủy lực 3 bậc tự do của Trạm Đáy tự động hạ thẳng đứng ống lấy lõi trầm tích polycarbonate cắm vào đáy bazan kèm vòng laser ngọc lục bảo; cụm khóa phao ngọc lục bảo (2 vòng xoay ngược chiều + cột sáng telemetry) khóa chặt tọa độ Phao Đích và các ống khói đen thủy nhiệt tăng áp suất phun khói (`1,34x`).

---

## 4. Quy Trình Sử Dụng Thanh Trượt & Ngăn Physics Lab / Simulation Sliders & Workbench Workflows

### Điều Chỉnh Nhanh Trên Cột Trái (Left Rail)
- **Bathymetric Site:** Chuyển đổi giữa *Mariana Trench & Black Smokers*, *Mid-Atlantic Axial Rift Ridge* và *Abyssal Turbidity Canyon* — tự động tái nướng `DataTexture 512x512`, lưới đáy `112x112`, đá bazan và vị trí ống khói đen.
- **Acoustic Layers (4 lớp phủ bật/tắt độc lập):** `MBES Swath` (quạt đa tia + vệt sơn đáy), `Contours` (đường đồng mức NOAA khử răng cưa `fwidth`), `SOFAR Rays` (15 tia RK4 + 24 xung sóng âm chạy dọc tia), `Shadow Mask` (khung cảnh báo vùng bóng âm và vùng suy hao Thorp).
- **AUV & MBES Rig Sliders:**
  - `Altitude H`: `40-300 m` (bước `5 m`) — điều chỉnh trực tiếp độ cao bay và bề rộng dải quét `W`.
  - `Swath Sector`: `60-150 deg` (bước `2 deg`) — điều chỉnh góc mở quạt đa tia.
  - `Carrier Freq`: `12-400 kHz` (bước `4 kHz`) — thay đổi suy hao Thorp và màu sắc tần số của chùm tia.
  - `Surge Speed`: `1.0-4.0 m/s` (bước `0.1 m/s`) — điều chỉnh tốc độ hành trình AUV, tốc độ chân vịt và mức tiêu hao pin bậc ba.
- **Thử Nghiệm Nhanh Phao Đích:** Nhấp `SOFAR Hit` để đưa nguồn và phao về trục kênh Thái Bình Dương (`1.020 m`, cự ly `18 km`), hoặc nhấp `Shadow` để kích hoạt kịch bản Vùng Bóng Âm Xích Đạo (`170 m`, góc chùm `6 deg`, tự bật `Shadow Mask`).

### 4 Tab Chuyên Sâu Trong Ngăn `AcousticsWorkbenchDrawer`
1. **Tab `SOFAR` (Phím `1`):** Quan sát biểu đồ vận tốc âm `c(z)` (so sánh trực tiếp với đường chuẩn **Munk 1974** và chỉ số `Munk RMS`) cùng mặt cắt 2D tia Snell RK4. Tinh chỉnh `Source Depth`, `Launch Fan`, `Max Range`, `Surface Temp` và `Mixed Layer`, hoặc dùng nút `Snap SOFAR` / `Shadow Preset`.
2. **Tab `Budget` (Phím `2`):** Phân tích phương trình sonar chủ động Urick (`SE = SL - 2*TL + TS - (NL - DI) - DT`) với thanh trượt `SL`, `TS`, `Slant Range`, `Sea State`, `DI`, `DT`, chọn luật lan truyền `Spherical` vs `Ducted`, theo dõi biểu đồ `SNR vs Slant Range` và `Thorp Attenuation & Range (12-400 kHz)`.
3. **Tab `4 Provs` (Phím `3`):** Bảng so sánh song song 4 lưu vực đại dương (độ sâu trục SOFAR, tốc độ cực tiểu, tỷ lệ bẫy tia, vùng bóng âm, sai lệch Munk RMS). Nhấp vào bất kỳ thẻ lưu vực nào để nạp ngay lên sân khấu 3D.
4. **Tab `Export` (Phím `4`):** Kiểm tra mặt cắt ngang 33 tia qua địa hình đáy biển và bản đồ raster WGS84 kèm tuyến quét lawnmower; tinh chỉnh `Grid Res`, `Corridor`, `Overlap`, `Battery`. Tải xuống tức thì **`XYZ CSV`**, **`GeoJSON`**, **`GeoTIFF`** (metadata JSON chuẩn GDAL), sao chép JSON (`Copy JSON`), hoặc mở **`A4 PDF`** để in/lưu báo cáo khảo sát thủy văn 4 phần.

---

## 5. Phím Tắt Studio & Khả Năng Truy Cập / Keyboard Shortcuts & Accessibility

Tất cả phím tắt tự động bỏ qua khi con trỏ đang nhập liệu trong ô `INPUT`, `TEXTAREA` hoặc `SELECT`:

| Phím Tắt / Key | Chức Năng / Action |
| :--- | :--- |
| `1`, `2`, `3`, `4` | Mở trực tiếp các tab `SOFAR`, `Budget`, `4 Provs`, `Export` trong ngăn Physics Lab |
| `Space` | Tạm dừng / Tiếp tục hành trình quét của AUV trên tuyến khảo sát |
| `R` | Đặt lại góc nhìn camera 3D về chế độ `TRENCH` mượt mà |
| `B` | Chuyển nhanh giữa chế độ chiếu sáng `Pelagic` và `Backscatter` |
| `L` | Chuyển nhanh ngôn ngữ giao diện Tiếng Anh (`EN`) / Tiếng Việt (`VI`) |
| `?` | Bật / Tắt bảng hướng dẫn phím tắt |
| `Esc` | Đóng ngăn Physics Lab, bảng phím tắt, báo cáo A4 hoặc hộp thoại Tài Liệu Dự Án |

- **Hỗ trợ `prefers-reduced-motion`:** Tự động giảm biên độ hoạt ảnh, giữ đèn strobe ở mức tĩnh an toàn thị giác, khóa nhịp xoay ống kính tour và đẩy nhanh tốc độ hội tụ camera cho người nhạy cảm chuyển động.
- **Chế độ dự phòng 2D không cần WebGL:** Nếu trình duyệt hoặc GPU không khởi tạo được ngữ cảnh WebGL, thành phần `BathymetryCanvas3D` tự động chuyển sang mặt cắt địa hình phân tích 2D bằng SVG sạch.
- **Tối ưu GPU khi đọc tài liệu:** Khi mở hộp thoại `Docs & Tech`, ứng dụng phát sự kiện `tvt:pause-bg-webgl` để tạm dừng hoàn toàn vòng lặp WebGL nền (`0% GPU`) và tự động khôi phục ngay khi đóng.
