# 01 - Tổng Quan Dự Án / Project Overview

> **Synapse Robotics v4.0 (`synapse-robotics-ik`) — Crown Jewel System #62**
> Studio CAD/CAE mô phỏng cánh tay robot cộng tác 6 bậc tự do (6-DOF Articulated Cobot) trong phòng sạch chuẩn ISO-Class-4, kết hợp bản sao số (Digital Twin) chuẩn ROS 2 MoveIt2 giữa Python 3.12 FastAPI và TypeScript ES2022 + WebGL Three.js 60 FPS.

---

## 1. Bối Cảnh & Bài Toán Thực Tế / Domain Problem Statement

### Tiếng Việt
Trong các dây chuyền sản xuất bán dẫn phòng sạch (ISO-Class-4) và lắp ráp cơ khí hàng không chính xác cao, việc vận hành cánh tay robot công nghiệp 6 bậc tự do (nhóm UR5e / KUKA LBR iiwa) thường xuyên đối mặt với 5 nút thắt kỹ thuật chí mạng trước khi đưa vào chạy thật (commissioning):

1. **Suy biến điểm kỳ dị (Kinematic Singularities):** Khi khớp cổ tay `J5` tiến về `0 deg` hoặc khuỷu tay `J3` duỗi thẳng ở biên tầm với (`MAX_REACH_M = 1.012 m`), phép nghịch đảo Jacobian thông thường (`J^+`) làm vận tốc khớp bùng nổ, gây giật cơ khí hoặc dừng khẩn cấp (E-Stop).
2. **Cộng hưởng rung chấn do độ giật vô hạn (Infinite Jerk Resonance):** Quỹ đạo nội suy tuyến tính hoặc bậc thấp tạo bước nhảy gia tốc tại điểm xuất phát và dừng, gây rung lắc khay wafer bán dẫn hoặc chi tiết đo quang học.
3. **Va chạm không gian với trụ đo quang & vật cản động:** Kiểm tra va chạm chỉ tại điểm đầu công tác (TCP) là chưa đủ; toàn bộ các đoạn khâu cơ khí từ `J1 -> J2` đến `J5 -> J6` phải bảo toàn khoảng cách có dấu (Signed Distance Field — SDF) quanh trụ vật cản `OB-1`.
4. **Quá tải mô-men khớp & suy giảm nhiệt cuộn dây Class-F:** Dưới tải nặng (`8.5 kg`) ở tư thế vươn xa và nhiệt độ môi trường tăng cao, khớp vai `J2` dễ vượt ngưỡng liên tục (`97.5 N.m`, 65% định mức đỉnh `150.0 N.m`) và đẩy nhiệt độ cuộn dây động cơ tiệm cận trần cách điện Class-F (`110.0 C`).
5. **Độ trễ vòng lặp mạng phá vỡ tương tác CAD/CAE:** Các công cụ mô phỏng phụ thuộc hoàn toàn vào lời gọi REST từ xa không thể đáp ứng thao tác kéo thả điểm đích 3D mượt ở `60 FPS`, cũng như khó triển khai dưới dạng cổng kiểm thử tĩnh không cần hạ tầng máy chủ phức tạp.

### English
In ISO-Class-4 semiconductor cleanrooms and precision aerospace assembly cells, commissioning 6-DOF articulated collaborative robots (UR5e / KUKA LBR iiwa class) faces five recurring engineering risks:

1. **Kinematic Singularities:** Near wrist alignment (`J5 -> 0 deg`) or elbow extension (`MAX_REACH_M = 1.012 m`), standard Jacobian pseudoinverses diverge, causing actuator velocity spikes and protective stops.
2. **Jerk-Induced Mechanical Resonance:** Naive interpolation introduces acceleration discontinuities at trajectory boundaries, exciting structural vibration in sensitive wafer and optical metrology fixtures.
3. **Full-Link Obstacle Collisions:** Checking only the Tool Center Point (TCP) misses elbow or forearm intrusions; every articulated link segment (`J1 -> J2` through `J5 -> J6`) must maintain positive signed clearance around workspace fixtures (`OB-1`).
4. **Servo Torque Saturation & Class-F Thermal Derating:** Extended heavy-payload transfers (`8.5 kg`) stress `J2` Shoulder Pitch against its `150.0 N.m` peak / `97.5 N.m` continuous limits and drive `I^2 R` motor winding heating toward the `110.0 C` Class-F insulation ceiling.
5. **Network Latency vs. Interactive CAD Fluidity:** Server-bound kinematics tools stall direct 3D viewport manipulation, whereas browser-only prototypes diverge mathematically from production Python/ROS 2 backends.

---

## 2. Mục Tiêu Hệ Thống & Nguyên Lý Bản Sao Số 1:1 / System Goals & 1:1 Deterministic Twin

**Synapse Robotics v4.0** giải quyết triệt để các bài toán trên bằng kiến trúc **Bản Sao Tính Toán Xác Định 1:1 (Exact 1:1 Deterministic Computational Twin)**:

| Trụ Cột / Pillar | Triển Khai Thực Tế Trong Mã Nguồn / Verified Codebase Implementation | Giá Trị Kỹ Thuật / Engineering Value |
| :--- | :--- | :--- |
| **1:1 Math Parity** | `services/robotics-ik-python/app/kinematics.py` và `web/src/engine/roboticsEngine.ts` dùng chung cùng bảng DH, bộ giải DLS/FABRIK, Jacobi eigensolver và mô hình nhiệt. | Đối soát tự động qua `tests/golden_vectors.json` (`synapse-robotics-ik-golden-v1`), đảm bảo sai lệch giữa trình duyệt và FastAPI backend ở mức vi lượng. |
| **Persistent CAD/CAE Workbench** | Bố cục Archetype A2 giữ nguyên khung 3D `Robotics3DViewport` luôn gắn kết (không bao giờ unmount khi đổi tab kiểm tra), kèm cây động học trái, bảng tham số phải và dao động ký 6 trục phía dưới. | Trải nghiệm liền mạch chuẩn phần mềm kỹ thuật chuyên nghiệp ở `60 FPS`, không mất ngữ cảnh camera hay rò rỉ bộ nhớ GPU. |
| **Zero-Error Static + Live Hybrid** | `web/src/engine/apiClient.ts` mặc định chạy chế độ `DETERMINISTIC TWIN` không phát sinh lỗi mạng trên GitHub Pages, chỉ kích hoạt `LIVE FASTAPI` khi gọi cùng nguồn qua `?api=live` hoặc nút kiểm tra chủ động. | Hoạt động 100% offline/static lẫn triển khai full-stack Docker Compose (`:8062` FastAPI + `:4262` Web). |
| **ISO-15066 Lights-Out Workcell** | Hệ thống đạo diễn 4 pha `src/engines/roboticsActivityDirector.ts` + tập thực thể tự hành 3D `src/graphics/livingRoboticsActors.ts`. | Biến buồng robot thành dây chuyền phòng sạch tự hành không người (lights-out ISO-5) có xe tự hành AMR nâng khay wafer, giàn camera quang học trên cao, trụ rèm laser ISO-15066 và kiểm định sai số `+/- 0.02 mm`. |

---

## 3. Các Năng Lực Chủ Lực / Flagship Capabilities

- **Động Học Thuận DH 6-DOF (Standard Denavit-Hartenberg FK):** Tính chính xác chuỗi ma trận biến đổi đồng nhất `4x4` từ `T_0` đến `T_6` với 6 khớp quay (`J1` Base Yaw đến `J6` Wrist 3 Roll), giới hạn cứng `[-180, 180] deg`, ánh xạ hệ tọa độ robot Z-up `(X, Y, Z)` sang Three.js Y-up `(X, Z, -Y)` có định thức `det = +1`.
- **Bộ Giải IK Kép & So Sánh Bóng Ma 3D A/B (DLS vs. FABRIK+DLS Hybrid):**
  - **DLS (Levenberg-Marquardt thích nghi):** Tự động tăng hệ số giảm chấn `lambda_eff` khi chỉ số linh hoạt Yoshikawa `w < 0.015`, dùng sai số hướng `SO(3)` dạng logarit trục-góc không kỳ dị.
  - **FABRIK + DLS Hybrid:** Khởi động ấm hình học 3D cho tam giác vai-khuỷu-cổ tay (`a_2 = 0.425 m`, `a_3 = 0.392 m`) trước khi tinh chỉnh DLS, tránh cực tiểu cục bộ khi đổi cấu hình lớn.
  - **A/B Solver Diff:** So sánh trực tiếp sai số TCP (mm), số vòng lặp, hệ số điều kiện `k`, `w` và hiển thị đồng thời cánh tay bóng ma 3D (`3D Ghost Diff`).
- **Phân Tích Kỳ Dị & Elip Linh Hoạt Yoshikawa 3D:** Tự cài đặt thuật toán phân rã trị riêng Jacobi tuần hoàn trên `J * J^T` và `J_v * J_v^T` để xuất phổ 6 giá trị kỳ dị `sigma_1 .. sigma_6`, hệ số điều kiện `k`, trạng thái `Nominal / Caution / Critical` và khối elip 3D trực quan ngay tại đầu TCP.
- **Lập Kế Hoạch Quỹ Đạo Minimum-Jerk Tránh Vật Cản SDF 3D:** Hỗ trợ quy luật thời gian bậc 5 (`10*tau^3 - 15*tau^4 + 6*tau^5`) và bậc 3 (`3*tau^2 - 2*tau^3`), tự động tạo đường cong Bezier bậc hai vượt qua trụ đo quang `OB-1` và kiểm tra khoảng cách có dấu tới từng đoạn khâu cơ khí.
- **Động Lực Học Mô-men Khớp, Nhiệt Cuộn Dây Class-F & Phủ Nhiệt 3D (Thermal Cutaway):** Tính mô-men tĩnh trọng lực khâu, mô-men tải trọng TCP (`0..12 kg`), mô-men quán tính động + ma sát nhớt, dòng điện pha `I = |tau| / K_t`, tổn hao đồng `I^2 R` và nhiệt độ cuộn dây so với trần `110 C`.
- **Bộ Tối Ưu Chu Kỳ & Biên An Toàn (Payload & Cycle-Time Optimizer):** Quét đường biên Pareto giữa thời gian chu kỳ (`durationS`) với 3 ràng buộc kỹ thuật: tải đỉnh servo (%), nhiệt độ cuộn dây trần (C) và khoảng cách an toàn SDF tối thiểu (mm).
- **Xuất Chuẩn Sản Xuất & Nghiệm Thu ROS 2 MoveIt2:** Tạo trực tiếp tệp **URDF XML**, **MoveIt2 YAML** (`ros2_distro: jazzy`, `KDLKinematicsPlugin`), **MoveIt2 `RobotTrajectory` JSON**, bảng thông số DH và **Biên Bản Nghiệm Thu Phòng Sạch ISO-Class-4 (`.md`)**.

---

## 4. Thế Giới Sống 3D Trong Buồng Phòng Sạch / Living World 3D Actors

Được điều phối bởi `web/src/engines/roboticsActivityDirector.ts` và dựng hình hoàn toàn bằng hình học thủ tục trong `web/src/graphics/livingRoboticsActors.ts` (0 tài sản ngoài, 0 `PointLight`), không gian buồng robot gồm 5 cụm thực thể tương tác đồng bộ theo chu trình 4 pha dài `31.0 s`:

1. **Xe Tự Hành AMR/AGV Chở Khay Wafer & Bàn Nâng Cắt Kéo (`autonomous-amr-wafer-shuttle`):** Thân gốm trắng viền xanh cobalt với 4 bánh xe phòng sạch (`InstancedMesh`), hai cụm LiDAR an toàn 270 độ, cơ cấu nâng cắt kéo hai tầng (8 thanh titan phay xước + trục vít me cobalt), sàn con lăn cơ giới mang hộp cassette FOUP 4 tấm wafer phát sáng và màn hình LCD telemetry `AMR-07` cập nhật trực tiếp hành trình nâng (`+mm`).
2. **Giàn Camera Quét Quang Học Lập Thể Trên Cao (`overhead-vision-inspection-gantry`):** Cầu trượt nhôm phay xước hai trục XY vượt thoáng phía trên bàn làm việc, mang cụm camera đo xa hai ống kính (`LatheGeometry`) kèm đèn vòng đồng trục và lưới tâm ngắm laser lục bảo/lam quét trực tiếp lên từng tấm wafer do cổ tay robot 6-DOF đặt xuống.
3. **Băng Tải Chính Xác, Cổng Đo Quang & Bảng Telemetry (`precision-cleanroom-conveyor` & `cleanroom-amr-dock-bay`):** Gồm 14 thanh đai gân dùng `InstancedMesh` (1 draw call), con lăn quay đồng bộ, vòng định vị laser đo lường, tia laser đồng bộ vòng kín nối từ TCP tới phôi và màn hình console `512x320` hiển thị 6 thanh tải mô-men `J1..J6`, giới hạn lực `ISO-15066 (N)` cùng độ nâng AMR.
4. **Cặp Trụ Phát Rèm Laser An Toàn Tự Động ISO-15066 (`iso-15066-safety-curtain`):** Gồm hai trụ phát rèm laser cửa nạp AMR cùng 3 trụ biên bàn quang học với 40 mắt diode quang (`InstancedMesh`), 5 đèn tháp 360 độ, shader GLSL `IsoSafetyCurtainGLSL` (`NormalBlending`) và 20 tia laser ngang. Khi xe AMR cơ động qua vùng đệm an toàn ở Pha 03, toàn bộ rèm chuyển cam hổ phách, AMR phanh giữ cự ly an toàn và cobot tự động hạ giới hạn lực từ `150 N` xuống `65 N`, tốc độ TCP từ `920 mm/s` xuống `250 mm/s` (`0.24x`).
5. **Vương Miện Kiểm Định Sai Số `+/- 0.02 mm` (`qc-verified-crown`):** Xuất hiện ở Pha 04 với hai vòng lục bảo quay ngược chiều, 24 vạch du xích (`InstancedMesh`) và bảng chứng nhận `ISO-5 LIGHTS-OUT QC VERIFIED | +/- 0.02 mm REPEATABILITY`, đồng thời giàn quang học khóa tâm lục bảo và xe AMR nâng hết hành trình để tiếp nhận khay wafer đạt chuẩn.

---

## 5. Giá Trị Kinh Doanh & Hiệu Quả Kỹ Thuật / Business & Engineering ROI

| Hạng Mục Đánh Giá / Dimension | Quy Trình Truyền Thống / Legacy Commissioning | Với Synapse Robotics v4.0 / With Synapse Robotics v4.0 |
| :--- | :--- | :--- |
| **Phát hiện kỳ dị & va chạm** | Thử sai trực tiếp trên robot thật hoặc dựng môi trường ROS/Gazebo nặng nề. | Kiểm chứng tức thì trên trình duyệt với elip Yoshikawa 3D, vỏ SDF và so sánh bóng ma A/B trước khi xuất file MoveIt2. |
| **Tối ưu thời gian chu kỳ (Cycle Time)** | Chỉnh tay tốc độ an toàn quá thận trọng (lãng phí năng suất) hoặc chạy quá tải gây ngắt nhiệt. | Quét đường biên Pareto tự động tìm chu kỳ nhanh nhất vẫn đạt đồng thời giới hạn mô-men, nhiệt Class-F và khoảng cách SDF. |
| **Độ tin cậy bàn giao phần mềm** | Bản demo frontend thường dùng công thức gần đúng khác backend. | 206+ bài kiểm thử tự động (`102 pytest` + `104+ Vitest`) kèm kiểm định `golden_vectors.json` khóa chặt độ trùng khớp 1:1. |
| **Chi phí hạ tầng & bảo mật** | Cần GPU server đắt đỏ hoặc tải CDN bên thứ ba kém an toàn. | Zero external CDN, Strict OWASP CSP, tự động nhận diện GPU thật hay SwiftShader để chạy mượt trên mọi thiết bị. |
