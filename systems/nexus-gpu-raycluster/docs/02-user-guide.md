# 02 — Hướng Dẫn Sử Dụng / User Guide

> **Mục tiêu / Purpose:** Hướng dẫn thao tác từng bước trên phòng tác chiến **Nexus GPU RayCluster v4.0 NOC War-Room** — từ điều khiển sân khấu 3D NVL72, kịch bản 4 pha Living World, tiêm lỗi Chaos trên 72 blade đến phân tích FinOps Pareto và xuất cấu hình sản xuất.

---

## 1. Bố Cục Phòng Tác Chiến (NOC War-Room Layout)

Ứng dụng được tổ chức thành một không gian làm việc liên tục (persistent workbench) tối ưu cho màn hình `1440x900` và tự động xếp chồng gọn gàng không tràn ngang trên thiết bị di động (`390x844`):

1. **Thanh Lệnh & KPI Trực Tiếp Trên Cùng (52px Top Command Strip):**
   - **Nhận diện & Chế độ động cơ:** Hiển thị tên hệ thống, thẻ phiên bản `v4.0 SUPERPOD NOC`, và trạng thái động cơ `DETERMINISTIC TWIN` (hoặc `LIVE API` khi mở với `?api=live`).
   - **5 chỉ số KPI thời gian thực:** `BusBW` (GB/s băng thông bus), `Collective` (ms độ trễ bước đồng bộ), `ETTR` (% hiệu suất huấn luyện hữu ích), `MFU` (% tận dụng FLOPs mô hình), và `$/1M Tok` (chi phí huấn luyện trên mỗi triệu token).
   - **Cụm nút điều khiển nhanh bên phải:**
     - `BARRIER STALL` / `AUTO-DRAIN ARMED`: Bật/tắt nhanh cơ chế cô lập nóng & chuyển mạch dự phòng.
     - `VI` / `EN`: Chuyển đổi ngôn ngữ giao diện tức thì.
     - `Keys (?)`: Mở bảng tra cứu phím tắt.
     - `Docs & Tech` (`Tài Liệu`): Mở trình đọc tài liệu kỹ thuật tích hợp (tự động tạm dừng WebGL nền để tiết kiệm 100% GPU khi đọc).
2. **Cột Trái — Cây Cấu Trúc SuperPOD (`TopologyHierarchyRail`):**
   - Liệt kê 4 tủ `RACK-00` .. `RACK-03` kèm nhiệt độ đỉnh (`C`), công suất (`kW`), trạng thái lỗi và lưới nhiệt `18` ô nhỏ đại diện cho `72` blade GPU.
   - Danh sách 4 tuyến quang `OPTIC-00` .. `OPTIC-03` (băng thông thực tế `GB/s`) và trạng thái `2x 120kW CDU Active | Supply 24.5 C`.
   - Nút `<<` / `>>` để thu gọn thành thanh mini-pill `R0..R3`, mở rộng thêm chiều ngang cho sân khấu 3D.
3. **Cột Giữa — Sân Khấu 3D NVL72 + Thanh Kịch Bản Living World + Biểu Đồ Lửa NCCL:**
   - **Phía trên:** Sân khấu WebGL 3D `SuperPodFabric3D` (không bao giờ tải lại khi chuyển tab công cụ).
   - **Ngay dưới khung 3D:** Thanh `LIVE STAGE` (`KỊCH BẢN 3D`) chọn 4 pha hoạt động và nút `Auto-Cycle` / `Manual`.
   - **Phía dưới:** `NcclFlamegraphDock` hiển thị thác thời gian 4 tủ rack và thanh tua bước huấn luyện `Step 0..1000`.
4. **Cột Phải — Thanh Kiểm Tra Chuyên Sâu 5 Tab (`NocInspectorDrawer`):**
   - Gồm 5 tab: `Blade` (Chaos), `NCCL` (Collectives), `Compare` (Policy A/B), `FinOps` (4D Parallelism & Pareto), `Export` (Manifests & A4 Audit).
   - Hỗ trợ nút `Expand` / `Dock` (mở rộng bảng nổi `470px`) và `>>` / `<<` để thu gọn hoàn toàn.

---

## 2. Điều Khiển Sân Khấu 3D SuperPOD (3D Stage Controls)

### Thao Tác Chuột & Tương Tác Phần Cứng (Orbit & Raycast Picking)
- **Kéo chuột trái:** Xoay quỹ đạo camera quanh phòng máy (`OrbitControls` với giảm chấn mượt `dampingFactor = 0.065`).
- **Cuộn chuột:** Phóng to / thu nhỏ trong khoảng `2.8` đến `26.0` đơn vị thế giới.
- **Di chuột qua blade hoặc tuyến quang:** Hiển thị thẻ ghim tọa độ 3D (callout pin) không chồng lấn báo nhiệt độ lõi, dung lượng `HBM3e`, số làn `NVLink 5.0` hoặc tỷ lệ lỗi bit `BER`.
- **Nhấp vào bất kỳ blade GPU nào (hoặc ô nhiệt ở cột trái):**
  - Cửa kính đục lỗ của tủ chứa blade đó tự động mở ra mượt mà.
  - Khay blade trượt thẳng về phía trước `1.18m`, làm lộ cụm phần cứng chi tiết bên trong gồm bảng mạch đồng, 2 tấm làm mát đồng Blackwell, 8 chồng `HBM3e` phát sáng theo mức sử dụng bộ nhớ và thanh kết nối `NVLink 5.0` phía sau.
  - Thanh bên phải tự động chuyển sang tab `Blade` để kiểm tra thông số và tiêm lỗi trực tiếp.
- **Nhấp vào tuyến quang cong phía trên tủ rack:** Chọn tuyến `OPTIC-00..03` để kiểm tra `BER` và bật/tắt sự cố nhấp nháy quang (`Link Flap`).

### Thanh Công Cụ HUD Phía Trên Khung 3D
| Nhóm Điều Khiển | Các Chế Độ (Modes / Presets) | Tác Dụng Trực Quan (Visual Behavior) |
| :--- | :--- | :--- |
| **Góc Camera (Camera Presets)** | `SuperPOD`, `Macro`, `NVSwitch`, `Spine`, `CDU` | Chuyển góc nhìn theo hàm mũ mượt (`1 - exp(-5.8*dt)`). `Macro` tự động lấy nét cận cảnh đúng blade đang chọn; `CDU` quay sang bộ phân phối làm mát bên hông. |
| **Mặt Cắt (Cutaway)** | `Cutaway` (`Mặt Cắt`) | Kích hoạt mặt phẳng cắt GLSL (`y = 2.45`) xuyên vỏ hông tủ rack, mở toàn bộ 4 cửa tủ và chuyển camera về góc cận `BLADE-MACRO`. |
| **Ánh Sáng Phòng Máy (Hall Lighting)** | `Cryo-Ops`, `Light Mode`, `Thermal-IR` | `Cryo-Ops`: phòng máy tối tương phản đồng-lam (`ObsidianLabPMREM`). `Light Mode` (`SERVICE_BAY`): ánh sáng bảo trì trắng rõ (`ClinicalDaylightPMREM`). `Thermal-IR`: chế độ nhiệt hồng ngoại FLIR kèm vầng nhiệt và vòng đẳng nhiệt trên sàn. |
| **Điều Khiển Dòng Chảy** | `Play` / `Pause` + Chip `FPS` | Tạm dừng hoặc tiếp tục toàn bộ gói tin quang, chuyển động tàu con thoi và nhân vật; chip bên phải hiển thị tốc độ khung hình thực (`60 FPS` hoặc `SW-PACED`). |

---

## 3. Hướng Dẫn Kịch Bản Thế Giới Sống 4 Pha (Living World Choreography)

Thanh công cụ `LIVE STAGE` ngay bên dưới khung 3D cho phép theo dõi tự động (`Auto-Cycle`, mỗi pha kéo dài `10 giây`) hoặc khóa thủ công bất kỳ pha nào:

| Pha | Nút Chọn (EN / VI) | Diễn Biến 3D & Đồng Bộ Hệ Thống |
| :--- | :--- | :--- |
| **Pha 1** | `01 Tensor Train` / `01 Huấn Luyện NVLink 5` | Robot thay blade gắn ray tuần tra cùng trạm đo telemetry mang sẵn blade dự phòng lạnh lục bảo; drone IR quét nhiệt dọc `RACK-00..03`; đồng hồ lưu lượng CDU chạy ổn định `24.5 C`; thuật toán 3D đặt ở `RING`. |
| **Pha 2** | `02 Ring AllReduce` / `02 Đồng Bộ Gradient AllReduce` | 16 tàu con thoi quang trên trần tăng tốc `2.35x` kèm ánh sáng đồng-lam cường độ cao; cột gantry nâng tầm căn chỉnh quang học; bơm lưu lượng CDU tăng áp và drone bay quét toàn dải 4 tủ rack. |
| **Pha 3** | `03 Hot-Spare Swap` / `03 Robot Thay Blade Dự Phòng` | Tủ `RACK-02` mở cửa kính & bật cảnh báo `R2-B11` `89.4 C`; robot chạy ray khóa chốt trước `RACK-02`, nâng cột lồng ống lên tầng `B11`, vươn 2 càng thủy lực rút blade quá nhiệt và nạp blade lạnh lục bảo dự phòng; drone IR khóa chùm quét hổ phách-lam xuống `RACK-02` và 6 tàu con thoi chuyển nhánh sang `RACK-03`. |
| **Pha 4** | `04 99.4% Goodput` / `04 Khóa Hiệu Suất 99.4%` | Chuyển thuật toán sang `HIERARCHICAL_NVLS`; vương miện hào quang ngọc lục bảo-vàng `99.4% GOODPUT LOCK` và 4 cột ánh sáng hội tụ xuất hiện trên đỉnh SuperPOD; robot và cột kính CDU chuyển sang trạng thái xác nhận lục bảo ổn định. |

---

## 4. Năm Quy Trình Thực Chiến Cho Kỹ Sư (Core Engineering Workflows)

### Quy Trình 1: Tiêm Lỗi Chaos & Kiểm Chứng Auto-Failover (Tab `1 - Blade`)
1. Chọn một blade (mặc định `R2-B11` đang bị quá nhiệt `THERMAL_THROTTLE_89C`) từ khung 3D hoặc cột trái.
2. Quan sát các chỉ số: `Junction Temp`, `Coolant Delta-T`, `HBM3e Footprint`, `NVLink 5.0 Lanes`, `Blade Power Draw`.
3. Nhấn `Inject Thermal 89 C`, `Inject Optic Flap`, hoặc `Inject HBM XID-79` để tiêm lỗi; hoặc chọn một tuyến `OPTIC-0x` rồi nhấn `Inject Link Flap` (quan sát tuyến quang chuyển sang đỏ thẫm trong 3D và `BER` rơi từ `1e-15` xuống `1e-7`).
4. Bật công tắc `Hot-Spare Auto-Failover Drain`: quan sát blade lỗi được cô lập (`DRAINED`), tuyến rẽ dự phòng màu ngọc lục bảo xuất hiện phía trên tủ rack, và thanh hồng `NCCL Barrier Stall` trong biểu đồ lửa bên dưới co rút mạnh.
5. Nhấn `Zoom Blade Macro` để soi sát bên trong khay GPU hoặc `Clear All Faults` để đưa cả 72 blade về trạng thái sạch.

### Quy Trình 2: Phân Tích Biểu Đồ Lửa NCCL & Tua Bước Huấn Luyện (Bottom Dock)
1. Chọn thuật toán đồng bộ trực tiếp trên dock: `Ring AllReduce`, `Double-Binary Tree`, hoặc `Hierarchical NVLS` — cấu trúc tuyến quang 3D phía trên sẽ chuyển đổi tức thì giữa vòng khép kín và nhánh cây nối hai công tắc `IB-XDR Spine`.
2. Đổi hạt giống xác định (`Seed`: `#42`, `#1337`, `#2026`) để sinh lịch sự cố phần cứng khác nhau trên tiến trình `Step 0..1000`.
3. Nhấn `Replay` để tua tự động (`+10 steps / 600ms`), kéo thanh trượt thủ công, hoặc bấm trực tiếp vào các mốc sự kiện `S0`, `S140+` (quá nhiệt), `S390+` (nhấp nháy quang), `S660+` (lỗi `HBM XID-79`), và mốc phục hồi checkpoint để kiểm tra số bước bị quay lui (`Rollback Loss`).

### Quy Trình 3: So Sánh Quy Mô Thuật Toán AllReduce (Tab `2 - NCCL`)
1. Điều chỉnh `Cluster Scale (GPUs)` (`8 -> 4,096`), `Gradient Bucket (MB)`, mạng liên nút (`IB_XDR_800`, `IB_NDR_400`, `ROCEV2_800`, `ROCEV2_400`) và miền nội nút (`NVLINK5_NVL72` vs `NVLINK4_HGX8`).
2. Bật/tắt `Rail-Optimized Fat-Tree` và kéo thanh `ECN / PFC Congestion` (`0%..50%`) để thấy sự khác biệt rõ rệt giữa InfiniBand (điều khiển luồng theo tín chỉ) và RoCEv2 (nhạy cảm với tắc nghẽn ECN/PFC).
3. Theo dõi biểu đồ giao điểm SVG `Latency vs Scale (8 -> 4,096 GPUs)` để xác định chính xác ngưỡng GPU mà `Double-Binary Tree` và `NVLS+SHARP` vượt qua `Ring`.

### Quy Trình 4: Thí Nghiệm A/B Chính Sách Phục Hồi & Đường Cong Young-Daly (Tab `3 - Compare`)
1. Điều chỉnh `Straggler Severity (%)`, `Optic Flaps / Hr`, `Checkpoint Cadence (Min)` và chọn cơ chế `Async In-Memory (DRAM/NVMe)` vs `Sync Blocking NFS / Lustre`.
2. So sánh hai cột `Policy A: Static Barrier` và `Policy B: Auto-Failover Drain`: xem mức tăng `ETTR Goodput Gain`, `Effective MFU Lift`, `Saved GPU-Hrs / Day`, `Saved Budget / Day`, và `MTTR Speedup`.
3. Đối chiếu biểu đồ đường cong **Young-Daly ETTR** và giá trị chu kỳ tối ưu `Young-Daly Optimal`, sau đó nhấn `Arm Auto-Failover in 3D` để áp dụng ngay lên sân khấu.

### Quy Trình 5: Tối Ưu FinOps 4D Parallelism & Xuất Cấu Hình Production (Tab `4 - FinOps` & Tab `5 - Export`)
1. Trong tab `FinOps`, chọn nhanh một preset mô hình: `Llama-3 70B Dense`, `Llama-3 405B Dense`, hoặc `Frontier 1T MoE (125B Active)`.
2. Thử nghiệm tổ hợp `TP x PP x DP x CP`, `Micro-Batches`, `Context Length`, bật/tắt `FP8 Tensor Engine` và `Async Comm Overlap`, cùng ngân sách `Training Budget (T Tokens)` và `GPU Rate ($/hr)`.
3. Kiểm tra thẻ chẩn đoán tự động (phát hiện ngay nếu `TP` tràn miền NVLink hoặc vượt `192 GB / 80 GB` HBM) và biểu đồ **Cost-Goodput Pareto Frontier** đánh dấu các cấu hình `PARETO OPTIMAL`.
4. Chuyển sang tab `Export`, nhập tên cụm hợp lệ (tự động lọc sạch ASCII `[A-Za-z0-9_-]`), xem trước và `Copy` / `Download` 4 tập tin: `nccl.env`, `slurm.sbatch`, `volcano.yaml`, `manifest.json`; tải bảng `CSV (UTF-8 BOM)`; hoặc mở `A4 Audit Report` để in/lưu PDF.

---

## 5. Bảng Phím Tắt Phòng Tác Chiến (Keyboard Shortcuts)

Tất cả phím tắt đều có cơ chế bảo vệ chống xung đột khi đang gõ trong ô `INPUT`, `TEXTAREA`, `SELECT` hoặc khi trình đọc tài liệu đang mở:

| Phím (Key) | Chức Năng (Action) |
| :--- | :--- |
| `1` - `5` | Mở nhanh 5 tab của thanh kiểm tra bên phải (`1: Blade`, `2: NCCL`, `3: Compare`, `4: FinOps`, `5: Export`) |
| `Space` | Tạm dừng hoặc tiếp tục luồng gói tin quang 3D và chuyển động Living World |
| `C` | Bật/tắt mặt cắt nhiệt GLSL 3D (`SectionCutaway`) và mở cửa 4 tủ NVL72 |
| `T` | Chuyển vòng tròn 3 chế độ ánh sáng (`Cryo-Ops` -> `Thermal-IR` -> `Service-Bay`) |
| `R` | Đưa camera quay mượt về góc tổng quan `SUPERPOD` |
| `L` | Chuyển đổi giao diện Tiếng Anh (`EN`) / Tiếng Việt (`VI`) |
| `?` | Mở hoặc đóng hộp thoại hướng dẫn phím tắt |
| `Esc` | Đóng các hộp thoại đang mở (Shortcuts, A4 Audit, Project Docs) |
