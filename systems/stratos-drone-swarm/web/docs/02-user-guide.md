# 02 - Hướng Dẫn Sử Dụng / User Guide

> Tài liệu này hướng dẫn từng bước cách điều khiển sân khấu 3D hẻm núi Alpine, bộ chỉ đạo 4 pha Living World, bảng chỉ huy C2 (Command & Control) và phòng thí nghiệm phân tích chuyên sâu của **Stratos Drone Swarm**.

---

## 1. Bố Cục Giao Diện Chính / Workspace Layout

1. **Thanh Tiêu Đề Chiến Thuật (Top Tactical Masthead):**
   - Hiển thị 5 chỉ số sống thời gian thực: **FLEET** (số lượng UAV), **MIN SEP** (giãn cách nhỏ nhất toàn đội hình), **UWB RMSE** (sai số định vị 3D UWB-VIO), **LAMBDA-2** (độ liên thông đại số của mạng UWB), và **QUORUM** (trạng thái an toàn đồng thuận BFT).
   - Các nút chức năng bên phải: **Docs & Tech** (mở bộ tài liệu kỹ thuật tương tác này), **`?`** (bảng phím tắt nhanh), và công tắc song ngữ **`EN / VI`**.
2. **Sân Khấu 3D Hẻm Núi Alpine (Persistent 3D Stage - Trái):**
   - Chiếm phần lớn khung nhìn trên nếp gấp (above the fold), hiển thị đồng thời bầy 16-64 UAV, xe gây nhiễu EW 8x8, 4 trạm neo UWB, trạm radar tiền phương và tổ hợp Wave 18 Living World tại bãi phóng GCS.
3. **Bảng Điều Khiển C2 (Tactical C2 Deck - Phải):**
   - Điều chỉnh trực tiếp đội hình, quy mô đội bay, bán kính an toàn ORCA, vòm gây nhiễu RF, số lượng nút Byzantine và chạy kịch bản tiêm lỗi.
4. **Phòng Thí Nghiệm Chuyên Sâu (Deep Autonomy Workbench - Phía Dưới):**
   - Tự động tải lười (lazy-mount) khi người dùng cuộn xuống để giữ tải trang ban đầu siêu nhẹ, gồm 6 thẻ KPI và 3 phân khu: **ORCA & UWB Lab**, **BFT Quorum Lab**, và **MAVLink & Export**.

---

## 2. Thao Tác Trực Tiếp Trên Sân Khấu 3D / Direct 3D Stage Controls

### Điều khiển Camera & Không Gian
- **Xoay góc nhìn (Orbit):** Giữ chuột trái và kéo trên khung hình 3D.
- **Dịch chuyển khung nhìn (Pan):** Giữ chuột phải và kéo.
- **Thu phóng an toàn không kẹt cuộn trang (Anti-Scroll-Trap Zoom):**
  - Cuộn chuột thường luôn cuộn trang tự nhiên xuống phòng thí nghiệm phía dưới.
  - Để phóng to / thu nhỏ camera 3D, giữ **`Ctrl` / `Alt` / `Cmd` + Cuộn chuột**, hoặc bấm nút **`+`** / **`-`** trên thanh góc nhìn góc trên bên phải sân khấu.
- **4 Góc Nhìn Cài Sẵn (Camera Presets):**
  - `Canyon Hero` (Phím `1`): Góc nhìn toàn cảnh qua Trạm Phóng UAV Tự Hành (Swarm Hive Pod), Tháp Radar Chống Nhiễu AESA, Xe Bánh Xích UGV và toàn bộ hẻm núi.
  - `Chase POV` (Phím `2`): Bám đuôi theo thủ lĩnh đội hình và tâm bầy UAV.
  - `Jammer Macro` (Phím `3`): Cận cảnh xe gây nhiễu EW 8x8 và vòm Fresnel RF đỏ thẫm.
  - `Top-Down` (Phím `4`): Góc nhìn chiến thuật từ trên xuống tương đương bản đồ radar.

### Chế Độ Ánh Sáng & Xuyên Thấu VIO
- **3 Bối Cảnh Khí Quyển (Atmosphere Lighting):** Chuyển đổi nhanh giữa `05:45 Dawn` (Bình minh sương lạnh vùng núi Bắc Âu), `12:30 Noon` (Trưa nắng cao độ rõ địa hình tuyết đá), và `21:00 NVG` (Đêm kính nhìn đêm với bầu trời sao và chân trời phốt-pho xanh ngọc).
- **Nút `VIO Cutaway`:** Kích hoạt shader cắt lớp nội thất quang học (`VioFailoverCutawayGLSL`) để làm nổi bật cơ chế dự phòng UWB-VIO khi mất GPS.

### Tương Tác Click Raycast Trực Tiếp
- **Click vào địa hình hẻm núi:** Lập tức điều động **xe gây nhiễu điện tử 8x8** cùng vòm RF tới vị trí vừa chọn và kích hoạt bẻ quỹ đạo ORCA thời gian thực.
- **Click vào bất kỳ UAV nào:** Bật/tắt trạng thái **lỗi giả mạo Byzantine** cho chính UAV đó; hover chuột lên UAV sẽ hiển thị thẻ gọi 3D (`HoverCalloutManager`) cập nhật trực tiếp không gây giật khung hình.

---

## 3. Bộ Chỉ Đạo 4 Pha Living World / 4-Phase Choreography Bar

Nằm ở cạnh dưới sân khấu 3D (`LIVE OPS` / `TRỰC CHIẾN`), thanh điều khiển cho phép quan sát hoặc chủ động khóa từng pha diễn tập của Trạm Phóng Hive Tự Hành, Radar AESA Chống Nhiễu, Xe Bánh Xích UGV và 3 UAV chủ lực `SAR-01..03`:

| Nút Pha / Phase Button | Thời lượng mặc định | Diễn biến trực quan trên sân khấu 3D & Bàn Radar |
| :--- | :---: | :--- |
| **01 Hive Launch (01 Swarm Launch)** | `8.5 s` | Nắp vỏ sò Trạm Hive mở rộng (`~73 deg`), khay nâng UAV dự bị vươn cao, đèn bãi phóng xanh ngọc (`emerald_launch`), `SAR-01..03` cất cánh tạo mũi tên chữ V dưới tia đồng bộ UGV. |
| **02 LiDAR & UGV Sweep** | `9.0 s` | Đèn chuyển xanh băng (`sar_cyan`); 3 UAV dàn hàng ngang quét nón LiDAR thể tích dọc bờ sông băng, đồng bộ với Xe Bánh Xích UGV tuần tra toàn vành đai và quét tia chỉ thị laser. |
| **03 Anti-Jam CBF Evade (03 CBF Evade)** | `9.5 s` | Nắp Trạm Hive khép góc giáp bảo vệ; Tháp Radar Mảng Pha AESA xoay khóa cứng hướng vòm gây nhiễu RF/CBF đỏ thẫm (`R = 9.5 m`, biên `+3.8 m`); UAV nhấp nháy cảnh báo vàng cam (`cbf_amber_alert`) lượn tiếp tuyến bảo toàn `h(p) >= 0`. |
| **04 Target Lock & RTB** | `8.5 s` | Cửa khoang Trạm Hive mở rộng đón hạ cánh; `SAR-01..02` cùng laser UGV khóa phao nạn nhân xanh ngọc; `SAR-03` hạ cánh vào vòng vương miện RTB trên bãi phóng. |
| **Auto: ON / OFF** | Tuần hoàn `35.5 s` | Khi chọn thủ công một pha, chế độ tự động tạm tắt để bạn quan sát kỹ; bấm **`Auto: ON`** để tiếp tục chu trình khép kín. |

---

## 4. Điều Khiển Bảng Chỉ Huy C2 / Tactical C2 Deck Walkthrough

1. **Chọn Đội Hình (`FORMATION`):** Chuyển tức thì giữa `V-Wedge` (Mũi tên), `Geodesic` (Vòm cầu Fibonacci), `SAR Grid` (Lưới bàn cờ 2 tầng), và `Orbit Ring` (Hai vòng quay ngược chiều).
2. **Quy Mô Đội Bay (`Fleet Size`):** Trượt từ `16` đến `64` UAV (bước nhảy `4`). Hệ thống tự giới hạn trần nút Byzantine không vượt quá giới hạn BFT `floor((N - 1) / 3)`.
3. **Vòng An Toàn ORCA (`ORCA Safety`):** Chỉnh bán kính giãn cách tối thiểu từ `2.5 m` đến `7.5 m`.
4. **Gây Nhiễu RF (`RF JAMMER - GPS L1`):**
   - Bật/tắt vòm nhiễu (`JAMMER ON / CLEAR RF`), bật/tắt hiển thị đường liên kết `UWB Mesh` và dải gió/LiDAR `LiDAR + Wind`.
   - Điều chỉnh công suất phát **`Jammer ERP` (`24 - 60 dBm`)**, bán kính **`Dome Radius` (`14 - 42 m`)**, hoặc chọn nhanh khu vực đe dọa (`Core`, `East`, `Apex`).
5. **Tiêm Lỗi & Tái Tạo Kịch Bản:**
   - Trượt **`Byzantine Faults` (`0 - 10`)** để quan sát quá trình cách ly nút giả mạo.
   - Bấm **`Inject Fault`** để kích hoạt ngay kịch bản tấn công đỉnh (`54 dBm`, bán kính `32 m`, bật `VIO Cutaway`, tăng nút Byzantine).
   - Bấm **`RUNNING / PAUSED`** (hoặc phím `Space`) để dừng/chạy động học 3D; bấm **`Reseed`** để sinh hạt giống tất định LCG-32 mới.

---

## 5. Quy Trình Phân Tích Phòng Thí Nghiệm & Xuất Dữ Liệu / Deep Workbench Workflows

Cuộn xuống dưới sân khấu 3D và chọn mô-đun cần kiểm tra (`All Labs`, `ORCA & UWB Lab`, `BFT Quorum Lab`, `MAVLink & Export`):

1. **ORCA & UWB Lab:**
   - Theo dõi biểu đồ **Min Inter-UAV Separation (m)** đối chiếu với đường biên ORCA và sàn va chạm cứng.
   - So sánh biểu đồ **UWB-VIO RMSE (cm)** so với **GPS L1 RMSE (cm)** trong cửa sổ gây nhiễu.
   - Kiểm tra trực tiếp ma trận hiệp phương sai `3x3` (`P_xx`, `P_yy`, `P_zz`, `Trace`, `GDOP/HDOP/VDOP`) và lọc bảng từng UAV (`All UAVs`, `UWB-VIO`, `Isolated`).
2. **BFT Quorum Lab:**
   - Đối chiếu bảng **Clear Baseline vs Jamming + BFT** trên cùng một seed LCG-32.
   - Xem biểu đồ cột phần dư khoảng cách UWB của từng UAV so với đường ngưỡng cách ly **`2.40 m`**, nhật ký sự kiện Raft-Gossip, và thẻ **Gil Tene HDR Latency (`p50 / p99 / p99.9`) & Error-Budget Burn-Rate**.
3. **MAVLink & Export:**
   - Chọn khu vực địa lý mẫu (`Nordic Fjord SAR`, `Moffett Sector`, `Saigon Corridor`) hoặc nhập tọa độ WGS-84 tùy chỉnh.
   - Sao chép mã `.plan` (`Copy .plan`), tải tệp QGroundControl **`Download .plan`**, tải bản đồ **`Download GeoJSON`**, in báo cáo chiến thuật **`A4 Debrief PDF`**, hoặc bấm **`Copy ?replay= Proof`** để nhận đường link tái lập có chữ ký SHA-256.

---

## 6. Phím Tắt Nhanh / Keyboard Shortcuts

| Phím / Key | Chức năng / Action |
| :---: | :--- |
| `1` - `4` | Chuyển nhanh 4 góc nhìn camera (`Canyon Hero`, `Chase POV`, `Jammer Macro`, `Top-Down`) |
| `Space` | Chạy / Tạm dừng chuyển động đội hình 3D (tự bỏ qua khi đang gõ trong ô nhập liệu) |
| `R` | Đặt lại camera về góc nhìn mặc định `Canyon Hero` |
| `L` | Chuyển nhanh giao diện song ngữ Tiếng Anh (`EN`) / Tiếng Việt (`VI`) |
| `?` | Bật / Tắt bảng gợi ý phím tắt |
| `Esc` | Đóng bảng tài liệu / bảng phím tắt và bỏ chọn UAV hiện tại |
