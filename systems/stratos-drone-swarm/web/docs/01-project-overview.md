# 01 - Tổng Quan Dự Án / Project Overview

> **Hệ thống / System:** Stratos Drone Swarm (`stratos-drone-swarm`)
> **Phiên bản / Version:** Engine v3.0.0 / Studio Twin v5.0 (Wave 18 Living World)
> **Live Demo:** `https://tvt987.github.io/stratos-drone-swarm/`
> **Tác giả / Author:** Trương Văn Tình (Truong Van Tinh - Solution Architect / Full-Stack & Autonomy Engineer)

---

## 1. Bối Cảnh Bài Toán Thực Tế / Real-World Domain Problem

### Tiếng Việt
Trong các nhiệm vụ tìm kiếm cứu nạn (SAR - Search and Rescue), trinh sát địa hình hẻm núi cao (Alpine Canyon) hoặc bảo vệ cơ sở hạ tầng trọng yếu trong môi trường điện từ bị tranh chấp, việc vận hành đồng thời từ **16 đến 64 UAV tự hành** đối mặt đồng thời với 4 rủi ro kỹ thuật sống còn:

1. **Mất tín hiệu GPS L1 do gây nhiễu RF cục bộ (Localized RF Jamming):** Tín hiệu GPS L1 C/A (`1575.42 MHz`, công suất thu khoảng `-130 dBm`) bị suy giảm nghiêm trọng khi tỷ số nhiễu trên tín hiệu `J/S >= 18 dB`, đẩy sai số định vị 3D (RMSE) từ mức danh định `42 cm` lên tới `500 - 2,200 cm`, làm sụp đổ hoàn toàn đội hình bay.
2. **Dao động tránh va chạm và nhiễu động luồng khí (Reciprocal Oscillation & Downwash):** Thuật toán Reynolds Boids thuần túy dễ sinh dao động đối đầu khi hai UAV đổi vị trí đội hình, còn bay chồng tầng trực tiếp gây hút luồng khí cánh quạt (downwash vortex) dẫn đến tụt độ cao đột ngột.
3. **Nút độc hại hoặc giả mạo tọa độ (Byzantine Spoofing):** Trong mạng đội hình phi tập trung, một UAV bị chiếm quyền hoặc lỗi cảm biến có thể phát tán tọa độ giả qua giao thức Gossip, gây đâm va dây chuyền hoặc đánh sập đồng thuận bầu thủ lĩnh (Leader Election).
4. **Độ trễ chuyển đổi sang kế hoạch bay thực địa:** Thiếu cầu nối chuẩn hóa từ mô phỏng toán học sang định dạng trạm mặt đất QGroundControl (`MAVLink v2 .plan`) và dữ liệu bản đồ `RFC 7946 GeoJSON` kèm chữ ký kiểm toàn.

### English
Operating a fleet of **16 to 64 autonomous multirotor UAVs** inside steep Alpine canyon corridors for Search-and-Rescue (SAR) and contested-spectrum missions introduces four tightly coupled engineering failures:

1. **GPS L1 Denial under RF Jamming:** Narrowband GPS L1 C/A (`1575.42 MHz`, `-130 dBm` nominal RX) degrades catastrophically above `J/S >= 18 dB`, blowing 3D position RMSE from `42 cm` up to `2,200 cm`.
2. **Mid-Air Collision Risk & Rotor Downwash:** Naive Boids repulsion oscillates under head-on formation morphs and creates high-density pinch points when an entire fleet bends simultaneously around a pulsing RF No-Fly Zone (NFZ).
3. **Byzantine Coordinate Spoofing:** Malicious or faulty swarm members can broadcast forged coordinates over peer gossip, poisoning cooperative navigation unless cross-verified at the physical ranging layer.
4. **Simulation-to-Field Disconnect:** Operators require auditable, deterministic flight corridors exportable straight to QGroundControl `.plan` (`MAVLink v2`), `GeoJSON`, and cryptographically verifiable replay bundles.

---

## 2. Mục Tiêu Hệ Thống & Năng Lực Cốt Lõi / System Goals & Flagship Capabilities

Stratos được thiết kế như một **Bản Sao Số Chiến Thuật Tất Định (Deterministic Tactical Digital Twin)** có độ khớp toán học `1:1` giữa backend Python FastAPI (`services/swarm-autonomy-python`) và giao diện 3D WebGL2 trên trình duyệt (`web/`):

| Trụ cột / Pillar | Triển khai thực tế trong mã nguồn / Codebase Implementation | Giá trị đo lường / Measurable Outcome |
| :--- | :--- | :--- |
| **Điều khiển đội hình & tránh va chạm 3D** | `swarmPhysics.ts` / `physics.py`: Reynolds Boids + 3D ORCA (`tau = 2.4 s`) + CBF barrier `h(x) >= 0` + gán vị trí tối ưu Hungarian `O(N^3)` | Bảo toàn khoảng cách an toàn `>= 0.96 * safety_radius_m` cho 16-64 UAV; tiết kiệm chi phí dịch chuyển đội hình so với gán tuần tự |
| **Định vị UWB-VIO SLAM khi mất GPS** | `uwbSlam.ts` / `uwb_slam.py`: 4 trạm neo mặt đất + tối đa 8 UAV lân cận trên băng thông `6.5 GHz` (`29.5 dB` khử nhiễu băng hẹp), nghịch đảo giải tích Ma trận Thông tin Fisher `3x3` | Duy trì RMSE 3D ở mức `7 - 26 cm` ngay trong vùng nhiễu GPS (`>10x` độ lợi chống nhiễu so với GPS L1 bị phá sóng) |
| **Đồng thuận chống nhiễu Raft-Gossip BFT** | `consensus.ts` / `consensus.py`: Kiểm tra chéo phần dư đo khoảng cách vật lý UWB (`ngưỡng 2.40 m` trong `2` vòng liên tiếp), cách ly nút Byzantine, chuyển giao thủ lĩnh tất định | Phân biệt chính xác nút Byzantine (`QUARANTINED`) với UAV trung thực bị nhiễu GPS (`~0.24 m`), đảm bảo bất biến BFT `f <= floor((N - 1) / 3)` |
| **Phân tích Đồ thị RF & SRE Chaos SLO** | `swarmAnalytics.ts` & `chaosSloStressEngine.ts`: Bộ giải trị riêng Jacobi tuần hoàn tính `lambda_2` (Fiedler), mô hình pin 6S LiPo `222 Wh`, Gil Tene HDR Histogram (`2,560` bucket) | Giám sát liên thông mạng UWB thời gian thực, dự báo thời lượng bay hover/cruise (`+14 W` tải UWB), và cảnh báo đốt ngân sách lỗi SRE (`2x / 6x / 14.4x`) |
| **Xuất kế hoạch MAVLink v2 & Proof Replay** | `mavlinkExport.ts`, `mavlink.py`, `deterministicReplayCodec.ts`: QGroundControl `.plan`, `RFC 7946 GeoJSON`, báo cáo A4 PDF, và token `?replay=` ký SHA-256 | Tự động loại bỏ UAV bị cách ly khỏi waypoint, nhúng vòng cấm bay NFZ WGS-84, và tái lập chính xác mọi kịch bản bằng một đường link có chữ ký |

---

## 3. Thế Giới Sống 3D Wave 18 / Wave 18 Living World 3D Ensemble

Khác với các bảng điều khiển radar phẳng tĩnh, sân khấu 3D hẻm núi Alpine (`TacticalAirspaceScene.tsx` + `livingSwarmActors.ts` + `swarmActivityDirector.ts`) vận hành một hệ sinh thái thực địa sống động kết hợp trực tiếp giữa bầy 16-64 UAV mô phỏng và tổ hợp chỉ huy tiền phương:

- **Bãi phóng Trạm Đỉnh Núi Tự Hành (Autonomous Swarm Hive Ridge Overlook):** Neo cố định trên sườn núi Đông Nam (`[77.6, 67.8]`) bằng khối bê tông cốt thép ăn sâu địa hình, tích hợp vòng đèn báo LED đổi màu theo pha nhiệm vụ, vạch chữ `H`, làn tuần tra chu vi UGV và vương miện hạ cánh an toàn (Emerald Safe RTB Crown).
- **Trạm Phóng UAV Đa Khoang Tự Hành (Autonomous Mobile Swarm-Carrier Hive Pod) & Radar Mảng Pha Chống Nhiễu (Phased-Array Anti-Jam UWB Radar Dish):** Tổ hợp container phóng UAV 4 khoang màu xanh ô-liu chiến thuật với nắp vỏ sò thủy lực tự động đóng/mở (`clam-shell roof doors`), khay nâng kéo-cắt mang UAV dự bị, đèn đồng bộ UWB xanh ngọc/lam, kết hợp tháp radar AESA chống nhiễu xoay liên tục bám chặt đội hình 32 UAV và vòm gây nhiễu RF cam.
- **Xe Bánh Xích Tiếp Sóng Tự Hành (Autonomous Tracked Alpine Relay Rover - UGV):** Tuần tra dọc vành đai ngoài bãi phóng với hệ bánh xích cao su + 8 bánh tỳ titan quay theo vận tốc thực, LiDAR 360 độ xoay nóc và cột chỉ thị mục tiêu laser khớp động đồng bộ trực tiếp với đợt quét LiDAR SAR trên không.
- **Màn Hình Radar Hive-AESA Tự Phát Sáng (Integrated Procedural Radar Display):** Màn hình `CanvasTexture` `512x384` gắn trực tiếp mặt trước Trạm Hive cập nhật theo chu kỳ `~6 Hz`, hiển thị tia quét phốt-pho, góc mở cửa khoang Hive, vòng cấm bay CBF, trạng thái AESA/UGV và 3 vector vận tốc UAV chủ lực.
- **3 UAV Tìm Kiếm Cứu Nạn Chủ Lực (`SAR-01`, `SAR-02`, `SAR-03`):** Khung X carbon 4 cánh quạt quay ngược chiều độc lập, đèn LED dẫn đường theo trạng thái và nón quét LiDAR thể tích chiếu xuống lòng sông băng.
- **4 Pha Diễn Tập Tự Động (`SwarmActivityDirector`, chu kỳ `35.5 s`):**
  1. `01 Swarm Launch` (`8.5 s`): Cất cánh phân tầng đội hình chữ V từ bãi phóng GCS.
  2. `02 LiDAR SAR Sweep` (`9.0 s`): Quét tìm kiếm song song dọc lòng hẻm núi với nón LiDAR mở rộng.
  3. `03 CBF Evade` (`9.5 s`): Xuất hiện vùng xâm nhập / nhiễu RF đỏ thẫm (`R = 9.5 m`, biên an toàn CBF `3.8 m`), 3 UAV nghiêng cánh lượn tiếp tuyến tuyệt đối không chạm rào cản `h(p) >= 0`.
  4. `04 Target & RTB` (`8.5 s`): `SAR-01` và `SAR-02` khóa chùm tia xanh ngọc lên phao nạn nhân `[22, 38]`, trong khi `SAR-03` hạ độ cao chuẩn xác vào vương miện RTB trên bãi phóng GCS.

---

## 4. Giá Trị Kỹ Thuật & Kinh Doanh / Engineering & Business ROI

- **Zero-Drift Digital Twin (Không sai lệch giữa Backend và Frontend):** Mọi kiểm chứng thuật toán tại FastAPI `pytest` và trình diễn trực quan trên trình duyệt dùng chung bộ sinh ngẫu nhiên `LCG-32(1664525, 1013904223)` và công thức vật lý y hệt, rút ngắn thời gian điều tra sự cố (post-mortem) và thử nghiệm tiền bay.
- **0 VND Chi Phí Hạ Tầng Trình Diễn:** Toàn bộ ứng dụng frontend chạy tĩnh 100% không cần CDN ngoài, đạt chuẩn OWASP CSP nghiêm ngặt, đồng thời sẵn sàng đóng gói Docker Compose cùng dịch vụ FastAPI `port 8051` cho triển khai nội bộ doanh nghiệp.
- **Tối Ưu 60 FPS Trên Mọi Phần Cứng:** Kiến trúc `InstancedMesh` + `LineSegments` gộp lệnh vẽ, `0 PointLights`, và cơ chế tự tạm dừng WebGL khi người dùng đọc tài liệu hoặc cuộn xuống phòng thí nghiệm giúp vận hành mượt cả trên GPU tích hợp lẫn trình duyệt headless SwiftShader.
