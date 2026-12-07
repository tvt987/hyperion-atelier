# 02 - Hướng Dẫn Sử Dụng / User Guide

> Tài liệu hướng dẫn thao tác chi tiết từng bước trên Studio CAD/CAE **Synapse Robotics v4.0**, bao gồm điều khiển khung 3D phòng sạch, 4 pha hoạt cảnh buồng robot sống, các công cụ kéo thả trực tiếp, 4 mô-đun thanh kiểm tra CAD phải, dao động ký 6 trục và chế độ kết nối FastAPI trực tiếp.

---

## 1. Cấu Trúc Giao Diện 4 Vùng Bền Vững / Persistent CAD/CAE Workbench Layout

Giao diện được tổ chức theo bố cục kỹ thuật **Archetype A2** với khung cảnh 3D luôn duy trì hoạt động liên tục (không bao giờ tải lại WebGL khi chuyển tab):

1. **Thanh Công Cụ Đỉnh (`50px`, Top Toolbar):** Logo & chuẩn `6-DOF DH | DLS + FABRIK`, 4 kịch bản mẫu buồng robot, 4 góc máy camera (`CELL`, `WRIST`, `TOP-DOWN`, `CLOSE-UP`), nút chuyển ánh sáng (`Daylight Cleanroom` / `Night-Shift Thermal`), huy hiệu chế độ động cơ (`DETERMINISTIC TWIN` / `LIVE FASTAPI`), nút mở **Tài Liệu (`Docs & Tech`)**, bảng phím tắt (`?`) và nút chuyển ngôn ngữ **EN / VI**.
2. **Cây Buồng Robot Trái (`214px`, Left Kinematic Tree — có thể thu gọn):** Hiển thị chuỗi động học `J1..J6` kèm góc khớp, mô-men, thanh tải %; tọa độ `Tool0 TCP Laser`; bộ tuần tự 6 mốc (`WP-1` đến `WP-6`) và trạng thái vùng va chạm trụ quang `OB-1` (`CLEAR` / `INTRUSION`).
3. **Khung 3D Phòng Sạch Trung Tâm (`>=62%` chiều rộng, Center 3D Viewport):** Nơi tương tác trực tiếp với cánh tay 6-DOF, xe tự hành AMR nâng khay wafer, giàn quét quang học trên cao, băng tải wafer, trụ rèm laser ISO-15066, dải quỹ đạo thể tích và thanh điều khiển hoạt cảnh 4 pha.
4. **Thanh Kiểm Tra CAD/CAE Phải (`292px`, Right CAD Inspector — có thể thu gọn):** Chứa 4 mô-đun chuyên sâu chuyển đổi bằng chuột hoặc phím `1 - 4`.
5. **Dao Động Ký & Thanh Tua Quỹ Đạo Dưới (`226px`, Bottom Trajectory Oscilloscope Dock):** Điều khiển phát/dừng, tua từng khung hình và quan sát đồ thị 6 trục theo thời gian thực.

---

## 2. Bước 1 — Chọn Kịch Bản Buồng Robot / Workcell Scenario Presets

Nhấn vào một trong 4 nút kịch bản trên thanh công cụ đỉnh để nạp trọn bộ tọa độ đích, vật cản, tải trọng và bộ giải mẫu:

| Kịch Bản / Preset | Bộ Giải / Solver | Quy Luật / Profile | Tải & Nhiệt / Payload & Ambient | Mục Đích Kiểm Thử / Intended Workflow |
| :--- | :--- | :--- | :--- | :--- |
| **Cleanroom Pick & Place** (`cleanroom_pick`) | `DLS` (`lambda=0.045`) | `Quintic` (`3.2 s`) | `2.5 kg` / `28 C` | Chu trình gắp đặt wafer tiêu chuẩn vượt nhẹ trụ `OB-1` (`R=0.10 m`, đệm SDF `0.04 m`). |
| **Obstacle Vault** (`obstacle_vault`) | `FABRIK + DLS` (`lambda=0.04`) | `Quintic` (`3.6 s`) | `3.2 kg` / `28 C` | Vượt chướng ngại lớn hơn (`R=0.135 m`, đệm `0.045 m`) bằng đường cong Bezier 3D nâng cao. |
| **8.5 kg Heavy Pallet** (`heavy_pallet`) | `DLS` (`lambda=0.05`) | `Cubic` (`4.0 s`) | `8.5 kg` / `34 C` | Kiểm tra ngưỡng chịu tải nặng ở tầm vươn `X=0.64 m`, quan sát mô-men `J2` và gia nhiệt cuộn dây Class-F. |
| **Singularity Probe** (`singularity_probe`) | `DLS` (`lambda=0.075`) | `Quintic` (`3.0 s`) | `1.8 kg` / `28 C` | Đưa TCP sát biên tầm với (`X=0.76 m`, `Z=0.46 m`) để quan sát elip Yoshikawa dẹt lại và cảnh báo hệ số điều kiện `k`. |

---

## 3. Bước 2 — Điều Khiển Góc Máy, Ánh Sáng & Tương Tác Trực Tiếp Trong 3D

### 3.1 Góc Máy Camera & Ánh Sáng Phòng Sạch
- **4 Góc Máy Camera (nội suy hàm mũ mượt `1 - exp(-7.5 * dt)`):**
  - `CELL` (`TOÀN CẢNH`): Bao quát toàn bộ cánh tay 6-DOF, xe tự hành AMR nâng khay wafer, giàn quét quang học trên cao, băng tải wafer và bảng telemetry.
  - `WRIST` (`CỔ TAY`): Khóa cận cảnh cụm cổ tay `J4-J6`, kẹp gắp và elip Yoshikawa quanh TCP.
  - `TOP-DOWN` (`TỪ TRÊN`): Góc chiếu bằng kiểm tra đường vòng tránh vật cản `OB-1` trên mặt phẳng XY.
  - `CLOSE-UP` (`CẬN CẢNH`): Góc iso trung cận tập trung vào cụm khớp vai/khuỷu và trụ đo quang.
- **Chuyển Ánh Sáng (`Daylight Cleanroom` <-> `Night-Shift Thermal`, phím `N`):** Hoán đổi tức thì giữa môi trường phòng sạch ban ngày (`ClinicalDaylightPMREM`) và chế độ ca đêm nhiệt học (`ObsidianLabPMREM`) với độ trễ `0 ms`, giúp các vòng phủ nhiệt mô-men và tia laser nổi bật tối đa.

### 3.2 Các Lớp Hiển Thị Kỹ Thuật (Góc Trên Phải Khung 3D)
- **Thermal Cutaway (`T`):** Bật chế độ phủ nhiệt mô-men trực tiếp lên các khớp `J1..J6` theo mức tải và nhiệt độ cuộn dây Class-F (tự động đưa camera sang `WRIST` khi kích hoạt từ nút).
- **A/B Solver Diff (`D`):** Hiển thị cánh tay bóng ma 3D và quỹ đạo đối chứng của bộ giải còn lại (`DLS` so với `FABRIK + DLS`) để đánh giá trực quan độ lệch tư thế.
- **Ellipsoid:** Bật/tắt khối elip linh hoạt tịnh tiến Yoshikawa tại đầu TCP.
- **SDF Shell:** Bật/tắt vỏ cầu đệm an toàn (`R + safetyMargin`) quanh trụ đo quang `OB-1`.

### 3.3 Công Cụ Thao Tác Trực Tiếp 3D (Góc Dưới Trái Khung 3D)
- **Orbit / Pick:** Kéo chuột trái để xoay quỹ đạo camera, cuộn chuột để thu phóng; nhấp trực tiếp vào bất kỳ khớp `J1..J6` hoặc mốc `WP-1..WP-6` trong 3D để chọn; rê chuột lên khớp/trụ/mốc để xem thẻ chú thích nổi (`HoverCalloutManager`).
- **Drag Target:** Kéo thả trực tiếp điểm đích TCP ngay trên mặt phẳng làm việc 3D (`X in [0.20, 0.78] m`, `Y in [-0.48, 0.48] m`); hệ thống tự chuyển sang chế độ `IK Lock` và giải lại động học ngược tức thời.
- **Drag Obstacle:** Kéo thả trực tiếp vị trí trụ đo quang `OB-1` (`X in [0.20, 0.70] m`, `Y in [-0.34, 0.34] m`); quỹ đạo Bezier tránh vật cản và khoảng cách SDF tự động tính lại theo thời gian thực.
- **3D Ruler:** Kích hoạt thước đo không gian chiếu 3D-sang-2D (`MeasurementRulerTool`), hiển thị đồng thời hai đoạn đo khoảng cách tầm với `REACH` (từ đế robot tới TCP) và `OBS-TCP` (từ TCP tới tâm vật cản `OB-1`).

---

## 4. Bước 3 — Điều Khiển Hoạt Cảnh Buồng Robot Sống (4 Pha Choreography)

Thanh công cụ hoạt cảnh nằm ở phía dưới bên trái khung 3D (`data-testid="living-choreography-bar"`) cho phép theo dõi tự động hoặc chốt thủ công từng pha sản xuất chuẩn ISO-15066:

| Mã Pha / Phase | Thời Lượng Tự Động | Diễn Biến Đồng Bộ Trong Khung 3D / Synchronized 3D Choreography | Thông Số ISO-15066 |
| :--- | :--- | :--- | :--- |
| **01 Conveyor Feed** (`conveyor_feed`) | `7.5 s` | Xe tự hành AMR-07 trượt vào bến nạp, nâng bàn cắt kéo hai tầng bàn giao khay wafer sang băng tải 14 thanh đai qua cổng quang học; giàn camera quét dẫn hướng lam. | Lực `150 N` · Tốc độ `920 mm/s` · Cobot `0.95x` |
| **02 6-DOF Pick** (`six_dof_pick`) | `8.0 s` | Băng tải giảm tốc định vị phôi tại trạm đo (`Z=0.02 m`); giàn quang học lập thể & vòng laser metrology khóa tâm, nhấc nhẹ phôi và bật tia laser đồng bộ TCP. | Lực `140 N` · Tốc độ `860 mm/s` · Cobot `1.18x` |
| **03 ISO Safe Guard** (`iso_safe_guard`) | `8.0 s` | Xe AMR-07 cơ động vào vùng biên nạp; cặp trụ rèm laser an toàn ISO-15066 (shader + 20 tia ngang + 40 mắt diode + đèn tháp) chuyển cam hổ phách, AMR phanh giữ khoảng cách và bóp tốc độ cobot về ngưỡng an toàn. | Lực `65 N` · Tốc độ `250 mm/s` · Cobot `0.24x` |
| **04 0.02mm QC Pass** (`qc_pass`) | `7.5 s` | Giàn camera quang học khóa tâm ngắm lục bảo trên khay kiểm định, vương miện `+/- 0.02 mm REPEATABILITY` cùng 24 vạch du xích hiện lên và xe AMR-07 nâng hết hành trình tiếp nhận khay wafer đạt chuẩn. | Lực `150 N` · Tốc độ `780 mm/s` · Sai số `0.018 mm` |

- Nhấn trực tiếp nút pha bất kỳ để khóa xem riêng pha đó (chế độ tự động chuyển sang `Auto: OFF`).
- Nhấn nút **`Auto: ON / OFF`** (`data-testid="choreo-auto-toggle"`) để bật lại vòng tuần hoàn khép kín `31.0 s` qua cả 4 pha.

---

## 5. Bước 4 — Khai Thác 4 Mô-đun Thanh Kiểm Tra Phải & Dao Động Ký 6 Trục

### 5.1 Thanh Kiểm Tra CAD/CAE Phải (`RightCadInspector`)
1. **Tab `1` — IK & A/B Diff:**
   - Chọn bộ giải chủ lực (`DLS Levenberg-Marquardt` hoặc `FABRIK + DLS Hybrid`) và đọc bảng so sánh A/B (`TCP Residual`, `Iterations`, `Condition k`, `Yoshikawa w`, `Max Joint Delta`, `Recommended`).
   - Chọn quy luật thời gian (`Quintic Min-Jerk` hoặc `Cubic Spline`), điều chỉnh tọa độ TCP (`X, Y, Z, Yaw`), hệ số giảm chấn `Lambda`, trọng số hướng `Orientation Weight`, tải trọng `TCP Payload (kg)`, nhiệt phòng sạch `Cleanroom Temp (C)`, tọa độ/bán kính/đệm SDF của trụ `OB-1` và thời gian chu kỳ `Cycle Duration (s)`.
2. **Tab `2` — Optimizer (Tối Ưu Tải Trọng & Chu Kỳ):**
   - Đặt 3 trần an toàn: `Max Servo (%)` (mặc định `85%`), `Max Temp (C)` (mặc định `90 C`), `Min SDF Clearance (mm)` (mặc định `20 mm`).
   - Quan sát biểu đồ đường biên Pareto (Torque Utilization vs. Cycle Time) và bảng ứng viên, sau đó nhấn **`Apply Optimal Cycle`** để áp dụng ngay chu kỳ tối ưu vào quỹ đạo hiện hành.
3. **Tab `3` — Torque & T06:**
   - Xem biểu đồ mô-men từng khớp so với ngưỡng đỉnh (`150 N.m` cho `J1-J3`, `28 N.m` cho `J4-J6`) và vạch tải liên tục `65%`.
   - Kiểm tra nhiệt độ cuộn dây Class-F (`110 C Max`), tổng công suất điện servo (W), phổ 6 giá trị kỳ dị `sigma_1 .. sigma_6` và ma trận đồng nhất `4x4` `T_06`.
4. **Tab `4` — Export & Cert (Xuất Chuẩn Sản Xuất):**
   - Đổi `Robot ID` (ví dụ `synapse_cobot_6dof`) và xem trước / sao chép / tải xuống 5 định dạng: `URDF XML (.urdf)`, `MoveIt YAML (.yaml)`, `MoveIt JSON (.json)`, bảng `DH Table` và `Cert Report (.md)`.

### 5.2 Thanh Cây Trái & Dao Động Ký 6 Trục Dưới
- **Cây Trái (`KinematicTreePanel`):** Nhấp vào `J1..J6` để làm nổi bật khớp tương ứng trên cả mô hình 3D và đồ thị dao động ký; nhấn **`Step Next WP`** để đi lần lượt qua 6 mốc `WP-1 Pick Wafer` -> `WP-6 Place Nest`; nhấn thẻ trụ `OB-1` để chuyển nhanh sang công cụ kéo vật cản.
- **Dao Động Ký Dưới (`TrajectoryOscilloscopeDock`):** Chuyển đổi giữa 2 chế độ **`Sweep`** (quét liên tục dọc quỹ đạo) và **`IK Lock`** (khóa theo tọa độ đích hiện tại); dùng nút `Play / Pause`, `Prev Frame / Next Frame` hoặc thanh trượt scrubber để soi từng thời điểm qua 6 kênh đo: `Angles (deg)`, `Velocity (deg/s)`, `Torque (N.m)`, `Jerk (deg/s3)`, `Winding (C)` và `SDF Clearance (m)`.

---

## 6. Phím Tắt & Khởi Chạy Full-Stack Cục Bộ / Keyboard Shortcuts & Local Live API

Tất cả phím tắt tự động vô hiệu hóa khi con trỏ đang nhập liệu trong ô `input`, `textarea`, `select` hoặc khi đang mở hộp thoại Tài Liệu:

| Phím / Key | Chức Năng (Tiếng Việt) | Action (English) |
| :--- | :--- | :--- |
| `1` - `4` | Chuyển nhanh 4 mô-đun của thanh kiểm tra CAD phải | Switch Right CAD Inspector module (1-4) |
| `Space` | Chạy hoặc tạm dừng phát quỹ đạo minimum-jerk | Play / pause minimum-jerk trajectory |
| `R` | Đưa góc máy 3D mượt về toàn cảnh `CELL` | Smoothly reset camera to `CELL` framing |
| `T` | Bật / tắt chế độ phủ nhiệt mô-men 3D (`Thermal Cutaway`) | Toggle 3D Joint Torque Thermal Cutaway |
| `D` | Bật / tắt lớp bóng ma so sánh A/B (`DLS` vs `FABRIK`) | Toggle 3D DLS vs FABRIK Ghost Diff Overlay |
| `N` | Chuyển đổi ánh sáng `Daylight Cleanroom` / `Night-Shift Thermal` | Toggle Daylight Cleanroom / Night-Shift Thermal |
| `L` | Chuyển đổi giao diện song ngữ Anh (`EN`) / Việt (`VI`) | Toggle English / Vietnamese interface |
| `?` | Mở hoặc đóng bảng tham chiếu phím tắt | Open or close keyboard shortcut reference |
| `Esc` | Đóng hộp thoại phím tắt hoặc ngăn kéo tài liệu đang mở | Dismiss active modal or docs drawer |

### Chạy Chế Độ Kết Nối FastAPI Trực Tiếp (Tùy Chọn Cục Bộ / Optional Live FastAPI Mode)
Mặc định trên bản web tĩnh, hệ thống chạy **Deterministic Twin** để đảm bảo 0 lỗi mạng. Khi chạy full-stack qua Docker Compose hoặc Vite dev proxy:

```bash
# Khởi chạy đồng thời FastAPI (:8062) và Web Studio (:4262)
docker compose up --build

# Hoặc chạy kiểm tra trực tiếp cùng nguồn với cờ ?api=live:
# http://localhost:5173/synapse-robotics-ik/?api=live
```

Nhấn vào huy hiệu `DETERMINISTIC TWIN` trên thanh công cụ đỉnh (ở môi trường local proxy) để dò `/api/v1/health` và chuyển trạng thái sang `LIVE FASTAPI`.
