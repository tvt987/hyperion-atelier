# 01 - Tổng Quan Dự Án / Project Overview

## QuakeSeismic Twin - Đài Quan Trắc Địa Chấn 3D, Cảnh Báo Sớm EEW & Cách Chấn Gốc LRB

**Hệ thống / System:** `quake-seismic-twin` (Full-Stack Monorepo - API v4.0 / Living 3D Observatory v5.0)
**Triển khai trực tuyến / Live Observatory:** `https://tvt987.github.io/quake-seismic-twin/`
**Hệ thống thiết kế / Design System:** Alabaster Daylight (`#F8FAF9` / `#FFFFFF` / `#DCE7E3` / `#0F766E` / `#4F46E5` / `#E11D48` / `#D97706`) kèm ánh sáng `15:30 Coastal Pacific Clarity`
**Hỗ trợ song ngữ / Bilingual UI:** Chuyển đổi tức thì Tiếng Anh (`EN`) và Tiếng Việt (`VI`), 0 UI emoji, 0 cắt chữ thanh bên.

---

## 1. Bài Toán Thực Tế & Bối Cảnh Nghiệp Vụ (Real-World Domain Problem)

Tại các đô thị ven biển nằm dọc Vành đai Lửa Thái Bình Dương (San Andreas, Tohoku, Hayward, Cascadia), thiệt hại nặng nề nhất do động đất bắt nguồn từ chuỗi rủi ro liên hoàn giữa địa vật lý và động lực học kết cấu:

1. **Khuếch đại nền đất yếu bồn địa (Alluvial Basin Amplification):** Các khu trung tâm xây trên tầng trầm tích phù sa mềm (`Vs30 = 180 - 310 m/s`, phân loại `NEHRP D/E`) khuếch đại gia tốc nền cực đại (`PGA`) và vận tốc nền (`PGV`) mạnh hơn rõ rệt so với nền đá gốc chuẩn (`Vs30 = 760 m/s`), đồng thời kéo dài rung lắc chu kỳ dài.
2. **Cửa sổ vàng vài giây của Cảnh báo Sớm (Earthquake Early Warning - EEW):** Sóng nén sơ cấp `P-wave` (`Vp ~ 6.0 km/s`) truyền nhanh hơn sóng cắt phá hoại `S-wave` (`Vs ~ 3.5 km/s`). Sau khi trừ độ trễ phát hiện và truyền tin (`t_detect = 2.5 s`), mỗi trạm chỉ còn từ vài giây (hoặc `0 s` nếu nằm trong vùng mù chấn tâm `Blind Zone`) để tự động phanh tàu cao tốc, cắt trạm biến áp, thu đầu quang khắc bán dẫn và khóa van khí đốt.
3. **Phá hoại lệch tầng ở nhà cao tầng móng ngàm cứng (Fixed-Base Drift Failure):** Khung nhà cao tầng ngàm cứng truyền thống (`T_fixed = 0.085 * N^0.88`, độ cản `zeta = 5%`) rơi thẳng vào vùng đỉnh phổ gia tốc đàn hồi, khiến độ lệch giữa các tầng vượt ngưỡng `LIFE_SAFETY` hoặc `COLLAPSE_PREVENTION` theo chuẩn `FEMA 356` / `ASCE 7`.

**English Executive Summary:**
`quake-seismic-twin` bridges computational seismology and structural earthquake engineering in a single deterministic 3D digital twin. Engineers, urban planners, and civil-defense operators can simulate tectonic rupture mechanics, inspect nonlinear `Vs30` soft-soil basin amplification, measure net P-to-S EEW countdown margins, and compare Fixed-Base vs Lead-Rubber Bearing (LRB) base-isolated skyscrapers side by side in real time.

---

## 2. Mục Tiêu Hệ Thống & Kỷ Luật Song Hành (System Goals & Dual-Runtime Parity)

Dự án được kiến trúc theo mô hình **bản sao số tất định song ngữ lập trình (cross-language deterministic twin)** đảm bảo độ chính xác khớp `1:1` giữa backend `Python 3.12 FastAPI` (`services/seismic-physics-python`) và bộ giải `TypeScript + Three.js WebGL2` chạy ngay trên trình duyệt (`web/`):

- **Khớp số học chuẩn xác (`< 1e-4` parity):** Cả hai engine đều vượt qua cùng bộ kiểm chứng chuẩn `tests/golden_vectors.json` gồm 6 kịch bản (`san_andreas_m73`, `tohoku_m88`, `hayward_m68`, `cascadia_m82`, `normal_basin_m65`, `near_field_blind_zone`), trùng khớp tới từng ký tự chuỗi băm `SHA-256` của tệp `QuakeML 1.2 XML`.
- **Chế độ vận hành không lỗi (`DETERMINISTIC TWIN` vs `LIVE API`):** Khi chạy tĩnh trên GitHub Pages hoặc `vite preview`, ứng dụng mặc định dùng `DETERMINISTIC TWIN` với 0 lời gọi `localhost` mù và 0 lỗi CSP. Khi triển khai kèm Docker/Nginx và bật cờ `?api=live`, giao diện tự động gọi same-origin `/api/v1/*` và chuyển về bộ giải tất định nếu mạng gián đoạn.
- **Sân khấu 3D bền vững (Persistent A3 Mission Theater):** Khung WebGL2 mặt cắt địa tầng ven biển không bao giờ bị unmount khi đổi kịch bản, đóng/mở ngăn phân tích phải hay chuyển ngôn ngữ `EN`/`VI`.

---

## 3. Các Tính Năng Chủ Lực (Flagship Capabilities)

| Phân hệ / Module | Năng lực cốt lõi / Core Capabilities | Chuẩn kỹ thuật / Standards |
| :--- | :--- | :--- |
| **Nguồn Đứt Gãy & Suy Hao GMPE** | Tính mô-men địa chấn `M0`, độ lớn mô-men `Mw`, năng lượng bức xạ `Es`, ứng suất sụt Brune, độ khuếch đại nền đất `Vs30` và đường cong suy hao 14 điểm `5 - 200 km` | Hanks & Kanamori (1979), NGA-West2 `Vs30` GMPE, Worden et al. (2012) MMI |
| **Cảnh Báo Sớm EEW & Gia Tốc Đồ** | Tính thời điểm sóng P/S/mặt, bán kính vùng mù chấn tâm, ma trận tự ngắt 5 hạ tầng trọng yếu và gia tốc đồ 3 thành phần `BHZ/BHN/BHE` (180 mẫu) | JMA / USGS ShakeAlert Kinematics |
| **Tháp Đôi Cách Chấn Gốc LRB** | Đối chiếu MDOF Móng ngàm cứng vs Cách chấn LRB theo từng tầng, phổ gia tốc `Sa(T)` 40 điểm và bộ tối ưu Pareto 45 cấu hình khe hào - độ lệch | ASCE 7 / Eurocode 8 / FEMA 356 |
| **4 Siêu Động Đất & Chạm Raycast 3D** | Chuyển nhanh 4 kịch bản lịch sử (`SAF M7.3`, `TOH M8.8`, `HAY M6.8`, `CAS M8.2`), chạm trực tiếp vào mặt cắt địa tầng, mặt đứt gãy hoặc hai tòa tháp 3D | WebGL2 Direct Spatial Picking |
| **Xuất Chuẩn & Bằng Chứng Replay** | Xuất `QuakeML 1.2 XML`, `RFC 7946 GeoJSON ShakeMap` (5 vòng đẳng chấn `10/20/40/80/150 km`), mã hóa liên kết `?replay=` ký `WebCrypto SHA-256` và in báo cáo A4 | QuakeML 1.2, RFC 7946, WebCrypto SHA-256 |

---

## 4. Thế Giới Sống 3D & Các Diễn Viên Tương Tác (Living World 3D Actors)

Mô-đun `LivingSeismicActors` (`web/src/graphics/livingSeismicActors.ts`) kết hợp máy trạng thái tất định `SeismicActivityDirector` (`web/src/engine/seismicActivityDirector.ts`) kiến tạo câu chuyện ứng phó địa chấn sống động với **0 đèn `PointLight`**:

1. **Trạm Địa Chấn Hố Khoan Tự Động JMA & Đèn Phát Sóng EEW Mảng Pha (Automated JMA Borehole Seismometer Observatory Tower & Phased-Array EEW Beacon):** Tháp quan trắc thép xước - hổ phách gắn ống hố khoan xuyên đáy vịnh, bảng đo đơn khối 3 trục `CanvasTexture` (`512x256`) hiển thị sống 3 kênh gia tốc `BHZ/BHN/BHE` kèm thanh cột biên độ vật lý, đĩa VHF/vi ba tự động xoay hướng bắn vòng sóng cảnh báo sớm sóng P màu lam thẳng về phía cầu cạn Shinkansen và đèn trạng thái khóa địa chấn xanh/đỏ trên đỉnh tháp.
2. **Đoàn Tàu Shinkansen 3 Toa & Cổng Tín Hiệu Phanh Khẩn Tự Động (Elevated Viaduct Rail & Emergency-Brake Signal Gantry):** Tàu Shinkansen chạy đều `270 km/h` đối chiều cùng tàu shuttle. Khi sóng P kích hoạt EEW ở Pha 2, cổng tín hiệu tự động phía trước mũi tàu chớp chuỗi vòng cung phanh hổ phách-đỏ dọc đường ray và phanh từ tính tái sinh giảm tốc về `0 km/h [SAFE STOP]` hoàn toàn trước lúc sóng S ập đến.
3. **Cặp Tháp Đôi Ven Biển - Ngàm Cứng vs Cách Chấn LRB (Dual Waterfront Towers):** Tháp A (Ngàm cứng) bật vòng cảnh báo đỏ và biến dạng lệch tầng mạnh; Tháp B (Cách chấn LRB) thắp sáng hào quang vàng kim quanh lớp gối cao su lõi chì (`lrbMoatHaloMesh`) kết hợp khối giảm chấn con lắc trên mái (`Rooftop TMD`) triệt tiêu rung lắc.
4. **Drone Kiểm Định Kết Cấu Tự Hành Tích Hợp LiDAR (Autonomous Structural-Inspection Quadcopter Drone):** Cất cánh từ bãi đáp chữ H trên cầu cảng quan trắc, triển khai nón tia quét `LiDAR` đo biến dạng cắt dọc các tòa nhà cách chấn LRB ngay trong Pha 3 (sóng S) và chuyển sang quét `LiDAR` xanh ngọc xác nhận an toàn `ALL_CLEAR` ở Pha 4.

---

## 5. Giá Trị Kỹ Thuật & Hiệu Quả Kinh Doanh (Engineering & Business ROI)

Kết quả kiểm chứng trực tiếp trên kịch bản chuẩn `San Andreas Strike-Slip M7.3` (`L = 65 km`, `W = 18 km`, `D = 2.8 m`, `R = 38 km`, `Vs30 = 260 m/s`, tòa nhà 10 tầng, `T_b = 2.6 s`, `zeta_b = 20%`):

| Chỉ số kỹ thuật / Metric | Móng Ngàm Cứng (Fixed-Base) | Cách Chấn LRB (Base-Isolated) | Giá trị cải thiện / ROI |
| :--- | :--- | :--- | :--- |
| **Độ lớn & Gia tốc nền** | `Mw 7.31` / `PGA 0.2782 g` (`MMI VIII`) | `Mw 7.31` / `PGA 0.2782 g` (`MMI VIII`) | Khuếch đại nền phù sa `1.487x` so với đá gốc (`0.1871 g`) |
| **Chu kỳ dao động cơ bản** | `T_fixed = 0.645 s` (`zeta = 5%`) | `T_iso = 2.679 s` (`zeta = 20%`) | Kéo giãn chu kỳ `4.15x`, thoát khỏi đỉnh phổ cộng hưởng |
| **Độ lệch tầng cực đại** | `1.438%` (`LIFE_SAFETY`) | `0.402%` (`OPERATIONAL`) | **Giảm 72.0% độ lệch tầng**, công trình hoạt động ngay sau động đất |
| **Lực cắt đáy kết cấu** | 100% tải trọng cắt nền chuẩn | Giảm còn 28% tải trọng cắt nền | **Giảm 72.0% lực cắt đáy**, bảo vệ phòng mổ bệnh viện & xưởng chip |
| **Hành trình gối & Khe hào** | Không áp dụng | Hành trình `19.37 cm`, khe hào `24.21 cm` (`1.25x`) | Định lượng chính xác ngân sách khe co giãn địa chấn |
| **Cảnh báo sớm EEW** | `P = 6.64 s`, `S = 11.39 s` (`S-P = 4.74 s`) | Thời gian hành động ròng `2.24 s` | Đủ kích hoạt cắt trạm biến áp (`1.5 s`) & thu đầu quang khắc (`2.0 s`) |

Ngoài giá trị mô phỏng chuyên ngành, dự án còn minh họa trọn vẹn năng lực kiến trúc giải pháp: tính toán vật lý song ngữ chính xác tuyệt đối, đồ họa WebGL2 60 FPS chống lag trên máy cấu hình thấp, bảo mật OWASP CSP nghiêm ngặt và quy trình CI/CD tự động hóa hoàn chỉnh.
