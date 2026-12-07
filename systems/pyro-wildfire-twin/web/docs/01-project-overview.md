# 01. Tổng Quan Dự Án / Project Overview — PyroTwin (Sierra Nevada Wildfire Digital Twin)

> **Hệ thống:** PyroTwin v4.0 (Web GIS Theater `v3.0.0` + Python FastAPI Physics Kernel `v3.0.0`)
> **Kho mã nguồn:** `pyro-wildfire-twin` | **Bản triển khai tĩnh:** `https://tvt987.github.io/pyro-wildfire-twin/`
> **Chế độ vận hành:** Song song **Deterministic Digital Twin** (trên trình duyệt, 0 phụ thuộc mạng) và **Live FastAPI Microservice** (`?api=live`) với đối soát SHA-256 từng bit (`Python = TypeScript`).

---

## 1. Bài Toán Thực Tế / Real-World Domain Problem

### Tiếng Việt
Cháy rừng vùng giao thoa đô thị - rừng (Wildland-Urban Interface — **WUI**) tại các hẻm núi dốc như Sierra Nevada diễn biến phi tuyến cực nhanh khi gió nóng Santa Ana kết hợp địa hình dốc và nhiên liệu bụi rậm khô hạn (chaparral). Các công cụ chỉ huy truyền thống thường gặp 3 điểm nghẽn chí mạng:

1. **Độ trễ giữa mô phỏng vật lý và ra quyết định không chiến:** Chạy mô hình lan truyền bề mặt (BehavePlus / FARSITE) tách rời khỏi bảng điều phối đội bay chữa cháy (VLAT DC-10, LAT BAe-146, SEAT AT-802F, trực thăng CH-47D) khiến chỉ huy khó lượng hóa tức thì biên an toàn thời gian (`arrival_margin_min`) và số hecta cứu được (`hectares_saved`) khi đổi cự ly thả chất chống cháy Phos-Chek.
2. **Thiếu trực quan hóa không gian 3D theo thời gian thực:** Các bản đồ 2D tĩnh không thể hiện rõ tương quan giữa độ dốc cục bộ, hướng gió 6 m, tầm bay tàn lửa đối lưu (`spotting_distance_m`), đường cản lửa Phos-Chek và cụm nhà dân WUI.
3. **Đứt gãy khả năng kiểm toán và liên thông GIS:** Khi triển khai ở vùng thực địa mất kết nối máy chủ, bản tính toán ngoại tuyến trên trình duyệt thường cho sai số so với backend Python, gây rủi ro khi xuất báo cáo NWCG ICS-209 hoặc gói cảnh báo sơ tán CAP v1.2.

### English
Wildland-Urban Interface (**WUI**) wildfires in steep granite canyons such as the Sierra Nevada exhibit severe nonlinear fire behavior when high winds, steep slopes, and low dead-fuel moisture converge. Operational incident command workflows face three critical bottlenecks:

1. **Decoupled Physics vs. Aerial Logistics:** Surface spread calculators are frequently isolated from airtanker dispatch optimizers, preventing incident commanders from evaluating first-drop arrival margins, USFS Phos-Chek LC95A liquid loading (`0.40746 L/m2` per coverage level), and cost-per-hectare-saved trade-offs in real time.
2. **Static 2D Situational Blind Spots:** Flat contour charts fail to communicate ridge-line sightlines, upslope flame lengths, convective ember spotting trajectories, and proximity to sheltered WUI timber communities.
3. **Cross-Runtime Audit Drift:** Offline field workbenches often diverge numerically from server-side scientific kernels, undermining trust when exporting RFC 7946 GeoJSON perimeters, CAP v1.2 evacuation alerts, and NWCG ICS-209 situation reports.

---

## 2. Mục Tiêu Hệ Thống / System Goals

| Trụ Cột / Pillar | Mục Tiêu Kỹ Thuật / Engineering Objective | Cơ Chế Kiểm Chứng / Verification Mechanism |
| :--- | :--- | :--- |
| **Vật Lý Chuẩn Khoa Học** | Hiện thực đầy đủ phương trình **Rothermel (1972) INT-115**, **Albini (1976)**, **Byram (1959)** và mô hình elip **Anderson (1982/1983)** trên 4 mô hình nhiên liệu chuẩn (`FM1`, `FM4`, `FM8`, `FM12`). | Bộ `tests/golden_vectors.json` khóa kết quả giữa Python và TypeScript. |
| **Đối Soát SHA-256 1:1** | Đảm bảo đầu ra số học và mã băm 64 ký tự hex **trùng khớp tuyệt đối** giữa FastAPI (`hashlib`) và trình duyệt (`src/physics/sha256.ts` chuẩn FIPS 180-4). | Chuẩn hóa làm tròn nửa-lên `rFixed` + định dạng chuỗi thập phân cố định. |
| **Sân Khấu 3D GIS Bền Vững** | Khung giao diện Archetype A3 giữ nguyên `<canvas>` 3D không bao giờ unmount khi mở ngăn phân tích, duy trì **60 FPS** trên GPU thực và chống giật trên SwiftShader. | `StudioStageRuntime` + `window.__TVT_STAGE_METRICS__` + `wave9Smoothness.test.ts`. |
| **Thế Giới Sống 4 Pha** | Kịch bản diễn xuất 3D tự động/chủ động (`LivingWildfireActors` + `wildfireActivityDirector.ts`) minh họa đầy đủ chu trình trinh sát — thả chất chống cháy — gió giật — khống chế vành đai. | 8 bài kiểm thử đơn vị động học trong `wildfireActivityDirector.test.ts`. |
| **An Ninh & Liên Thông Chuẩn** | Chính sách **OWASP Strict CSP** (`default-src 'self'; script-src 'self'; style-src 'self'`), 0 lỗ hổng SAST, xuất chuẩn RFC 7946 GeoJSON, CAP v1.2 và bản in PDF NWCG ICS-209. | Kiểm thử tự động trong `quality.test.ts` + CI GitHub Actions. |

---

## 3. Các Năng Lực Nổi Bật / Flagship Capabilities

### 3.1 Động Cơ Vật Lý Cháy Rừng & Bất Định Gió / Wildfire Physics & Uncertainty Kernel
- **4 Mô hình nhiên liệu Anderson (1982):**
  - `FM1_SHORT_GRASS` (Cỏ khô thấp, tải trọng nhẹ, tốc độ lan rất nhanh `46.65 m/min` ở tham số chuẩn).
  - `FM4_CHAPARRAL` (Bụi rậm Chaparral dày, cường độ Byram cực đại `9,389.44 kW/m`, ngọn lửa `5.21 m`, tầm tàn lửa `339.76 m`).
  - `FM8_TIMBER_LITTER` (Thảm lá rừng kín, lan chậm `1.65 m/min`, phù hợp đánh trực tiếp bằng lực lượng bộ binh).
  - `FM12_SLASH` (Cành gỗ khô sau khai thác, tải nhiên liệu nặng, cường độ `4,823.94 kW/m`).
- **Tắt lửa tuyệt đối tại ngưỡng ẩm (`M_f >= M_x`):** Hệ số tắt ẩm bậc 3 `eta_M = 0` cưỡng bức `ROS = 0`, `Byram = 0`, `Flame = 0` và gắn cờ `extinguished = true`.
- **Dải bất định P10 / P50 / P90 (`computeForecastUncertainty`):** Đánh giá đồng thời kịch bản gió lặng (P10), trung vị (P50) và gió giật (P90) trên khung thời gian dự báo `0-240 phút`, đối chiếu trực tiếp với đường diện tích đã chặn bằng Phos-Chek.

### 3.2 Tối Ưu Hóa Đội Bay Chữa Cháy / Aerial Phos-Chek LC95A Dispatch Optimizer
- Mô hình hóa chính xác định mức chất chống cháy USFS Phos-Chek LC95A (`0.40746 L/m2` cho mỗi cấp độ phủ `L1-L8`) cùng 4 dòng máy bay chuyên dụng:
  - **VLAT DC-10 (`VLAT_DC10`):** Dung tích `35,580 L`, bề rộng vệt thả `30 m`, tốc độ hành trình `590 km/h`.
  - **LAT BAe-146 (`LAT_BAE146`):** Dung tích `11,356 L`, bề rộng vệt thả `22 m`, tốc độ `510 km/h`.
  - **SEAT AT-802F (`SEAT_AT802`):** Dung tích `3,028 L`, bề rộng vệt thả `15 m`, tốc độ `310 km/h`.
  - **Helitanker CH-47D (`HELI_CH47`):** Dung tích `10,000 L`, bề rộng `18 m`, đóng quân bãi đáp tiền phương ở `40%` cự ly sân bay căn cứ với vòng quay `9 phút`.
- So sánh trực quan **3 học thuyết tác chiến** (`BALANCED`, `VLAT_HEAVY`, `RAPID_ATTACK`) theo tổng chi phí USD, xác suất giữ tuyến (`barrier_holding_probability_pct`), rủi ro tàn lửa vượt tuyến (`spotting_breach_risk_pct`) và chi phí trên mỗi hecta bảo vệ được (`USD/ha`).

### 3.3 Tương Tác Trực Tiếp Trên Địa Hình 3D & 4 Lớp Phủ Chiến Thuật
- **3 Công cụ nhấp chuột trực tiếp trên địa hình (`TerrainClickTool`):**
  1. `Drop Line` (Cản lửa): Nhấp lên sống núi 3D để vẽ tuyến Phos-Chek ngay tại tọa độ raycast và tự động cập nhật cự ly chặn (`retardant_drop_distance_m`).
  2. `Ignition` (Tâm cháy): Dời điểm khởi phát cháy và tự động lấy mẫu độ dốc cục bộ (`sampleSierraNormalAndSlope`).
  3. `Wind Shift` (Gió): Xoay góc phương vị gió (`wind_azimuth_deg`) xuôi theo hướng nhấp chuột từ tâm cháy.
- **4 Lớp phủ chiến thuật GPU (Shader `TerrainSplatFogGLSL`):** `Visual` (Thực tế PBR sinh cảnh Sierra Nevada), `FLIR IR` (Ảnh nhiệt giả màu Ironbow), `Byram kW/m` (Bản đồ mật độ năng lượng tuyến lửa), `Spotting` (Phạm vi cảnh báo rơi tàn lửa xuôi gió).

---

## 4. Hệ Sinh Thái Diễn Viên 3D Thế Giới Sống / Living World 3D Actors

Hệ thống `LivingWildfireActors` (`src/graphics/livingWildfireActors.ts`) kết hợp bộ đạo diễn động học xác định `wildfireActivityDirector.ts` vận hành đồng bộ các thực thể 3D trong hẻm núi Sierra Nevada (`128 x 128` đơn vị thế giới, tương đương `4.86 km x 4.86 km` ở tỷ lệ `38 m/unit`):

| Thực Thể 3D / 3D Actor | Chi Tiết Dựng Hình & Kỹ Thuật / Sculpting & Rendering Craft | Vai Trò Trong 4 Pha Hoạt Cảnh / Role Across 4 Phases |
| :--- | :--- | :--- |
| **DC-10-30 VLAT Airtanker** | Thân máy bay `LatheGeometry`, cánh xuôi `ExtrudeGeometry`, động cơ đuôi #2 đặc trưng trijet, 2 động cơ dưới cánh, bụng chứa RADS-XXL 12,000 gal, bộ đèn nhấp nháy cánh (`buildVlatStrobeKit`). | Bay vòng giữ độ cao (Pha 1), bổ nhào thấp thả màn Phos-Chek đỏ thẫm qua sống núi (Pha 2), nghiêng cánh chống gió giật (Pha 3), bay diễu hành chào mừng (Pha 4). |
| **Trực Thăng Trinh Sát Bell-412** | Ghép hình học tĩnh (`mergeGeometries`) còn đúng 9 draw call, cánh quạt chính 4 lá + cánh đuôi quay liên tục, chùm quét **Thermal IR LiDAR** viết bằng GLSL (`LidarScanConeGLSL`) + vòng quét bám pháp tuyến địa hình. | Quét IR màu xanh cyan (Pha 1), dẫn đường chỉ điểm cho DC-10 (Pha 2), chống gió ngược với tia cảnh báo hổ phách (Pha 3), xác nhận ngọc lục bảo 100% an toàn (Pha 4). |
| **Xe Radar Doppler Khí Tượng Cháy & Cột Phong Tốc Sống Núi** | Đặt tại mỏm đá Đông Nam `(-3.2, 26.2)` trên bệ sỏi granite san phẳng gồm xe tác chiến USFS 6x6 đỏ-vàng hổ phách, chảo **Doppler X-Band** quay quét/bám mục tiêu trên tháp thủy lực, cột phong tốc kế 3 chén + mũi tên hướng gió Rothermel phát sáng, màn hình bản đồ `CanvasTexture 512x320` gắn thân xe và **3 vòng cung tín hiệu (`TelemetryUplinkArcGLSL`)** nối trực tiếp lên Bell-412, DC-10 và Xe Ủi. | Quét 360 độ (Pha 1), khóa góc phương vị bám sát DC-10 thả chất chặn (Pha 2), quay tốc độ cao cảnh báo gió giật (Pha 3), quét kiểm tra xanh ngọc lục bảo (Pha 4). |
| **Xe Ủi Đường Băng Cản Lửa Tự Hành (Autonomous Fire-Line Dozer)** | Xe ủi bánh xích tự hành USFS (vỏ giáp vàng-xám, khung ROPS/FOPS không người lái, LiDAR 360 độ + GPS RTK trên nóc, lưỡi ủi thép cong điều khiển thủy lực) hoạt động dọc sườn phòng thủ `(-1.8, 17.6) -> (-10.8, 27.0)`, trực tiếp mở dải đất khoáng cản lửa và cuộn bụi đất tại mép lưỡi. | Hạ lưỡi ủi san đường băng đất khoáng (Pha 1), neo điểm nối với tuyến Phos-Chek của DC-10 (Pha 2), đẩy công suất cao chặn sườn gió Santa Ana (Pha 3), nâng lưỡi ủi khóa trạng thái an toàn (Pha 4). |
| **Vành Đai Ngọc Lục Bảo & Cảnh Quan Sierra** | Vòm năng lượng `EmeraldContainmentCrownGLSL` + 7 trụ đèn định vị `InstancedMesh`, kết hợp `265` cây thông Ponderosa 3 tầng tán (`InstancedMesh`), `12` nhà gỗ làng WUI, Tháp Canh Lửa đỉnh Đông Bắc `(34, -34)`, `48` tảng đá granite, `160` tàn lửa nổi và dòng suối phản chiếu giữa thung lũng. | Phản ứng trực tiếp theo pha cháy, độ ẩm, độ dốc địa hình và ánh sáng 4 thời điểm trong ngày (`Dawn`, `Noon`, `Sunset`, `Night`). |

---

## 5. Giá Trị Nghiệp Vụ & Kỹ Thuật / Business & Engineering ROI

- **Tác động vận hành (Operational ROI):** Trong kịch bản chuẩn `FM4_CHAPARRAL` (gió `24 km/h`, dốc `16 deg`, độ ẩm `7%`, khung `240 phút`), việc tối ưu thả Phos-Chek cấp `L5` ở cự ly `680 m` cắt giảm diện tích cháy từ `1,332.16 ha` xuống `527.25 ha`, **bảo vệ trực tiếp `804.91 ha` rừng và khu dân cư WUI** với chi phí đội bay `BALANCED` chỉ `$24,900` (~`$31/ha` được cứu).
- **Hiệu quả hạ tầng (Zero-Cost Static Reliability):** Nhờ thiết kế bản sao vật lý 1:1 giữa Python và TypeScript, hệ thống có thể vận hành 100% trên CDN/GitHub Pages với chi phí máy chủ bằng `0`, đồng thời sẵn sàng cắm nóng vào cụm microservice FastAPI Docker khi cần lưu trữ trung tâm hoặc tích hợp hệ thống CAD/GIS doanh nghiệp.
- **Chuẩn hóa hồ sơ chỉ huy:** Rút ngắn thời gian lập gói báo cáo liên thông từ hàng chục phút thủ công xuống 1 cú nhấp chuột (RFC 7946 GeoJSON 5 lớp vector, CAP v1.2 JSON và bản in PDF chuẩn NWCG ICS-209 kèm dấu vân tay kiểm toán SHA-256).
