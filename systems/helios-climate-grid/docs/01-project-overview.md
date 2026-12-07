# 01 - Tổng Quan Dự Án / Project Overview

## 1. Giới Thiệu Hệ Thống (Vietnamese Overview)

**Helios Climate Grid** (phiên bản hệ thống v4.0 / giao diện Synoptic v5.0) là một nền tảng **Bản Sao Số Khí Hậu, Điện Gió Ngoài Khơi & Điều Độ Lưới Tái Tạo 3D (Full-Stack Climate, Offshore Wind Wake & Renewable Grid Digital Twin)** kết nối liền mạch từ động lực học khí quyển quy mô hành tinh đến vận hành lưới điện siêu cao áp ngoài khơi Biển Bắc (Dogger Bank, `54.15 deg N, 2.85 deg E`).

Hệ thống giải quyết bài toán cốt lõi của ngành năng lượng tái tạo và khí tượng hiện đại bằng cách kết hợp một **bộ giải vật lý xác định 1:1 (Deterministic Physics Twin)** chạy song song với độ chính xác tương đương từng bit giữa **Python 3.12 FastAPI** ở backend và **TypeScript + Three.js WebGL** ngay trong trình duyệt:

- **Bài toán thực tế 1 — Tổn thất đuôi gió ngoài khơi (Offshore Wake Loss):** Tại tầng biên khí quyển biển có độ rối thấp (`k = 0.04 - 0.055`), vùng suy giảm vận tốc gió (wake) phía sau tuabin kéo dài vượt quá `10D` đường kính cánh quạt, làm sụt giảm `15% - 35%` sản lượng điện năm (AEP) khi gió thổi thẳng hàng qua các cụm tuabin.
- **Bài toán thực tế 2 — Độ trễ giữa dự báo khí quyển và điều độ lưới điện:** Các đơn vị vận hành lưới truyền tải (TSO) cần liên kết trực tiếp diễn biến dòng tia 250 hPa (Rossby wave, chế độ chặn Omega, rãnh nghịch pha, xoáy thuận nhiệt đới Holland) với tầm dự báo 10 ngày (`ACC >= 0.60`) và bài toán cân bằng công suất 24 giờ cho Điện Gió + Điện Mặt Trời PV + Thủy Điện + Pin Lưu Trữ LFP BESS.
- **Bài toán thực tế 3 — Khoảng cách giữa dashboard tĩnh và nhận thức không gian 3D:** Phần lớn hệ thống giám sát chỉ hiển thị biểu đồ 2D rời rạc, thiếu khả năng mô phỏng trực quan tương tác theo thời gian thực ở tốc độ 60 FPS mà vẫn đảm bảo bằng chứng kiểm chứng mật mã (SHA-256, `?replay=`).

---

## 2. Executive Summary (English Overview)

**Helios Climate Grid** is an enterprise-grade full-stack observatory digital twin unifying **planetary atmospheric circulation**, **10-day NWP vs AI Graph-Ensemble forecast skill**, **offshore wind farm Jensen-Jimenez-Katic wake physics with active yaw steering**, and **24-hour multi-GW renewable + LFP BESS grid balancing** inside a persistent dual-scale Three.js 3D theater.

Every analytical solver runs identically in both the containerized **Python 3.12 FastAPI** backend (`services/climate-grid-python/app/physics.py`) and the browser **TypeScript** twin (`web/src/engine/climatePhysics.ts`), locked together by shared cross-language golden vectors (`tests/golden_vectors.json`) and canonical SHA-256 export digests.

---

## 3. Các Năng Lực Chủ Lực / Flagship Capabilities

### 3.1 Nhà Hát 3D Đa Tỷ Lệ Liên Tục (Persistent Dual-Scale 3D Theater)
- **Tỷ lệ Quỹ đạo ISS (`ISS Horizon` & `Cyclone`):** Quả cầu Trái Đất tổng hợp bằng procedural DataTexture (địa hình lục địa, độ sâu đại dương, thềm lục địa, ánh đèn đô thị ban đêm), tầng mây 3D trôi nổi, viền tán xạ khí quyển Rayleigh 2 lớp, dải dòng tia Rossby 250 hPa, tâm xoáy bão Holland, vòng định vị Dogger Bank và vệ tinh khí tượng EUMETSAT Meteosat-12 (MTG-I1) phủ vàng MLI.
- **Tỷ lệ Trang Trại Gió Biển Bắc (`North Sea` & `Grid Flow`):** Cụm 20 tuabin ngoài khơi `4x5` công suất `15 MW` (tổng `300 MW`, đường kính rotor `D = 236 m`) dựng bằng `InstancedMesh`, luồng đuôi gió GLSL Jensen có chế độ đối chiếu A/B ghost plume, đại dương sóng Fresnel phản xạ và trạm biến áp chuyển đổi HVDC tích hợp khối pin lưu trữ LFP BESS sống động.
- **Không tháo gỡ ngữ cảnh WebGL (Zero Unmount):** Toàn bộ 4 góc camera và 4 tab phân tích dùng chung một WebGL context duy nhất để chuyển cảnh mượt mà bằng phép giảm chấn hàm mũ `1 - Math.exp(-k * dt)`.

### 3.2 Bộ Giải Vật Lý Khí Hậu & Năng Lượng Chuẩn Khoa Học
- **Khí quyển & Bão Holland (1980):** Mật độ khí quyển phân tầng `rho(z) = 1.225 * exp(-z / 8.4 km)`, tham số Coriolis có dấu `f = 2 * Omega * sin(phi)` kèm bảo vệ xích đạo, vận tốc gió địa chuyển `v_g`, phân tán sóng Rossby `c_p = U - beta / (k^2 + l^2)`, phân loại 4 chế độ thời tiết (`BLOCKING_OMEGA`, `RETROGRADING_TROUGH`, `ZONAL_JET_SURGE`, `PROGRESSIVE_ROSSBY`) và mặt cắt vận tốc/áp suất bão Holland `V(r)`, `P(r)`.
- **Độ Chính Xác Tổ Hợp 10 Ngày (ACC & Z500 RMSE):** So sánh trực tiếp mô hình vật lý NWP truyền thống với AI Graph-Ensemble (12 đến 150 thành viên), lượng hóa mức mở rộng tầm dự báo hữu ích (`ACC >= 0.60`) thêm `+1.4` đến `+2.0` ngày và mức giảm RMSE Ngày 5 vượt `12%`.
- **Đuôi Gió Jensen-Jimenez-Katic & Giới Hạn Betz:** Áp dụng công thức Jensen Park (1983), độ lệch ngang Jimenez, diện tích giao cắt hình tròn giải tích chính xác, tổng hợp nhiều đuôi gió Katic (1986) dạng RSS, khóa cứng giới hạn Betz (`Cp <= 16/27`) và tự động đặt góc xoay yaw hàng cuối cùng về `0 deg`.
- **Điều Độ Lưới Tái Tạo 24 Giờ:** Giải bài toán cân bằng công suất hàng giờ (Điện Gió + PV + Thủy Điện + LFP BESS + Nguồn Dự Phòng) với sai số bảo toàn năng lượng pin `< 1e-3 MWh`, theo dõi lượng CO2 cắt giảm (`kt/day`) và độ lệch tần số lưới quanh `50.00 Hz`.

### 3.3 Chuẩn Xuất Dữ Liệu Khoa Học & Bằng Chứng Replay Mật Mã
- **CF-1.10 NetCDF-4 & RFC 7946 GeoJSON:** Xuất gói chuẩn gồm `23` đối tượng địa không gian mặc định (`20` tuabin ngoài khơi, đường `LineString` dòng tia hành tinh, điểm `Point` tâm bão và trạm chuyển đổi HVDC/BESS) kèm mã băm đối chiếu SHA-256.
- **Liên Kết Tái Lập Xác Định (`?replay=`):** Đóng gói tham số mô phỏng tổ hợp 51 thành viên thành mã Base64URL tích hợp dấu vân tay `SplitMix32 + FNV-1a` và chữ ký kiểm tra toàn vẹn WebCrypto SHA-256, chống giả mạo và chặn tấn công prototype pollution.
- **Báo Cáo In A4 (Print Brief):** Định dạng `@media print` chuyên biệt cho báo cáo điều độ lưới điện.

---

## 4. Thực Thể 3D Thế Giới Sống / Wave 18 Living World 3D Actors

Được điều phối bởi máy trạng thái xác định `ClimateActivityDirector` (`web/src/engines/climateActivityDirector.ts`) và dựng hình không cấp phát bộ nhớ theo frame trong `LivingClimateActorsRig` (`web/src/graphics/livingClimateActors.ts`):

| Thực Thể 3D / Actor | Mô Tả Kiến Trúc & Hành Vi Trong Cảnh Biển Bắc |
| :--- | :--- |
| **Trực Thăng Bảo Trì Airbus H145** | Sơn cam-trắng nhận diện bờ biển độ tương phản cao, buồng lái kính sapphire toàn cảnh, rotor chính và rotor đuôi Fenestron quay độc lập, đèn rọi hạ cánh động, tiếp đất phẳng tuyệt đối tại `HELIPAD_DECK_TOP_Y = 6.59`. |
| **Cần Cẩu Thủy Lực Đế Trụ Ngoài Khơi & Đèn Quang Học HAPI** | Cần cẩu khớp gập màu hổ phách-xám đặt trên sàn trạm HVDC tự động xoay tránh khỏi hành lang trực thăng trong pha tiếp cận/hạ cánh, gập chống bão ở pha bão cấp 11 và vươn ra nâng phụ tùng ở pha phát lưới sạch; đi kèm cụm đèn quang học HAPI (xanh ngọc - hổ phách) và cột khí tượng Doppler LiDAR / phong tốc kế 3 chén quay theo gió. |
| **Tàu Bảo Trì Tự Hành DP2 SOV & Cầu Walk-to-Work** | Tàu dịch vụ điện gió mũi X-BOW sơn cam-trắng tự động định vị động DP2 áp mạn chân đế trạm HVDC kèm hai dải bọt sóng đuôi động, radar băng X quay liên tục và cầu dẫn Walk-to-Work bù sóng chủ động tự động vươn nối khóa vào sàn tiếp nhận trạm HVDC đồng bộ theo 4 pha. |
| **Bãi Đáp Trực Thăng 'H' (`12t HELIOS-01`)** | Bề mặt `CanvasTexture` 512x512 chống trượt chuẩn ICAO, vòng viền xanh lá phát sáng, 4 trụ đèn trạng thái HSL góc và 12 đèn nháy chu vi đổi màu theo pha vận hành (xanh tiếp cận, khóa hạ cánh, vàng cảnh báo bão cấp 11, ngọc lục bảo phát lưới sạch 100%). |
| **Trạm SCADA Động & 36 Xung HVDC** | Màn hình SCADA 512x320 cập nhật thời gian thực tần số lưới (`50.00 Hz` / `49.94 Hz`), tốc độ gió, ma trận 20 tuabin, dung lượng LFP BESS; đi kèm `36` xung năng lượng `InstancedMesh` truyền dọc cáp thu gom HVDC, `18` vệt gió bão màu hổ phách và hào quang Net-Zero màu ngọc lục bảo. |

---

## 5. Giá Trị Kinh Doanh & Hiệu Quả Kỹ Thuật / Business & Engineering ROI

| Chỉ Số Đo Lường / Metric | Giá Trị Thực Tế Trong Codebase | Ý Nghĩa Vận Hành & Kinh Doanh |
| :--- | :--- | :--- |
| **Tăng Sản Lượng Từ Điều Hướng Yaw** | `139.88 MW` -> `155.89 MW` (`+11.45%` AEP) | Tăng doanh thu phát điện mà không cần xây thêm tuabin mới trên nền trang trại `4x5` 15 MW chuẩn Biển Bắc. |
| **Tối Ưu Hình Học So Le + Yaw** | Lên tới `200.13 MW` (`+43.07%` so với thẳng hàng 0 độ) | Hỗ trợ giai đoạn quy hoạch bố trí móng trụ ngoài khơi trước khi đầu tư CAPEX hàng tỷ USD. |
| **Mở Rộng Tầm Dự Báo AI Ensemble** | `+1.4` đến `+2.0` ngày vượt ngưỡng `ACC = 0.60` | Tăng cửa sổ lập kế hoạch điều độ thị trường điện ngày tới và lịch bay trực thăng bảo trì ngoài khơi an toàn. |
| **Độ Chính Xác Bảo Toàn Pin BESS** | Sai số `< 1e-3 MWh` suốt 24 giờ | Đảm bảo sổ kế toán năng lượng pin LFP đáng tin cậy, loại bỏ rò rỉ tính toán khi đấu thầu dịch vụ phụ trợ tần số. |
| **Hiệu Năng 3D Không Nghẽn GPU** | `0 PointLights`, `5 draw calls` cho 20 tuabin, SwiftShader `<= 1.0 DPR` | Vận hành mượt trên cả máy trạm đồ họa lẫn trình duyệt laptop tích hợp và môi trường CI không có GPU rời. |
| **Chi Phí Hạ Tầng Demo Tĩnh** | `0 USD` máy chủ bắt buộc (Deterministic Twin 1:1) | Chạy tức thì trên GitHub Pages với 0 lỗi mạng, đồng thời kết nối FastAPI Docker khi triển khai nội bộ doanh nghiệp. |
