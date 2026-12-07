# 01 — Tổng Quan Dự Án / Project Overview

> **Hệ thống / System:** Nexus GPU RayCluster v4.0 — Cryo-Copper Liquid-Cooled NVL72 SuperPOD NOC War-Room & Distributed AI Fabric Twin  
> **Phạm vi / Scope:** Full-Stack Distributed AI Infrastructure Simulator (`.NET 10` Minimal API + `React 19` + `TypeScript 5.7` + `Three.js` 60 FPS Digital Twin)  
> **Live Deployment:** `https://tvt987.github.io/nexus-gpu-raycluster/`

---

## 1. Tóm Tắt Điều Hành (Executive Summary)

### Tiếng Việt
**Nexus GPU RayCluster v4.0** là nền tảng bản sao số (Digital Twin) và trung tâm tác chiến hạ tầng AI (NOC War-Room) mô phỏng toàn diện cụm huấn luyện mô hình nền tảng quy mô lớn sử dụng tủ tính toán làm mát chất lỏng trực tiếp **NVL72 SuperPOD** (`4 tủ x 18 blade = 72 compute trays`). Hệ thống kết hợp hai động cơ tính toán đồng nhất từng bit (bit-exact parity): dịch vụ vật lý phân tán viết bằng **.NET 10 Minimal API** (`services/fabric-sim-dotnet`) và bảng điều khiển kỹ thuật 3D 60 FPS xây dựng trên **React 19 + TypeScript + Vite 6 + Three.js** (`web/`).

Dự án giúp kỹ sư hạ tầng AI, kiến trúc sư giải pháp (Solution Architect) và đội ngũ FinOps kiểm chứng trước cấu hình song song hóa 4 chiều (`TP x PP x DP x CP`), thuật toán đồng bộ gradient **NCCL AllReduce** (`Ring` vs `Double-Binary-Tree` vs `Hierarchical NVLS+SHARP`), tác động nghẽn rào chắn do nút chậm nhiệt (thermal straggler) và biên tối ưu chi phí `$/1M tokens` trước khi cam kết ngân sách thuê cụm GPU hàng triệu USD.

### English
**Nexus GPU RayCluster v4.0** is a full-stack distributed AI training fabric simulator and liquid-cooled **NVL72 SuperPOD NOC War-Room** digital twin modeling 4 compute racks (`72 GPU compute blades`), 4 inter-rack InfiniBand XDR 800G optical spine links, and 2x 120 kW Coolant Distribution Units (CDUs). It pairs a deterministic **.NET 10 Minimal API** analytical backend (`services/fabric-sim-dotnet`) with a persistent 3-column **React 19 + TypeScript + Three.js** 60 FPS interactive workbench (`web/`).

Built with bit-exact cross-language mathematical parity verified through shared golden vectors (`tests/golden_vectors.json` v4.0.0), the system enables AI infrastructure architects to diagnose collective communication bottlenecks, simulate thermal/optical/HBM XID-79 chaos faults, quantify **Young-Daly ETTR Goodput** gains from automated hot-spare failover, and export production-ready **NCCL 2.23+**, **Slurm**, and **Kubernetes VolcanoJob** deployment artifacts.

---

## 2. Bài Toán Thực Tế Trong Huấn Luyện AI Quy Mô Lớn (Real-World Domain Problem)

Việc huấn luyện các mô hình nền tảng lớn như **Llama-3 70B Dense**, **Llama-3 405B Dense** hay **Frontier 1T MoE (125B Active)** trên quy mô từ `512` đến `4,096+ GPU` đối mặt với 4 điểm nghẽn kiến trúc gây thất thoát nghiêm trọng hiệu suất tính toán (**MFU %**) và ngân sách điện toán:

| # | Điểm Nghẽn Thực Tế (Failure Mode) | Cơ Chế Vật Lý & Hệ Quả (Root Cause & Impact) | Giải Pháp Trong Nexus GPU RayCluster |
| :--- | :--- | :--- | :--- |
| **01** | **Trễ đồng bộ AllReduce tăng tuyến tính** | Thuật toán `Ring AllReduce` tối ưu băng thông cho gói lớn nhưng độ trễ khởi động tăng `2*(K-1)*alpha`, làm phình thời gian mỗi bước ở quy mô `1,024-4,096 GPU`. | Bộ giải phân cấp `alpha-beta` so sánh trực tiếp `Ring`, `Double-Binary-Tree` (`O(log2 K)`) và `Hierarchical NVLS+SHARP` trên lưới quét `8 -> 4,096 GPU`. |
| **02** | **Tràn miền Tensor Parallelism & bão PFC** | Đặt `TP > 8` trên `HGX8` hoặc `TP > 72` trên `NVL72` đẩy giao tiếp activation qua mạng RDMA liên nút; mạng không tối ưu rail (`NCCL_CROSS_NIC=1`) giảm `~22%` băng thông và tăng `~35%` độ trễ hop, đặc biệt nghiêm trọng dưới `RoCEv2 ECN/PFC`. | Bộ giải 4D Parallelism (`TP x PP x DP x CP`) tự động phát hiện 5 trạng thái nghẽn (`TP_SPILLS_OVER_RDMA`, `HBM_CAPACITY_EXCEEDED`, `PIPELINE_BUBBLE_BOUND`, `DP_ALLREDUCE_BOUND`, `COMPUTE_OPTIMAL_BALANCED`). |
| **03** | **Khuếch đại đuôi nghẽn rào chắn (Straggler Barrier Stall)** | AllReduce đồng bộ hoạt động như rào chắn toàn cục: chỉ 1 blade quá nhiệt `89.4 C` (`R2-B11`), 1 tuyến quang `OSFP` nhấp nháy (`BER 1e-7`), hoặc 1 lỗi `HBM3e ECC XID-79` sẽ kéo chậm toàn bộ `N` GPU theo hệ số `1 + severity * (1 + 0.08 * log2(N/8))`. | Bộ tiêm lỗi Chaos 3D kết hợp mô phỏng `Auto-Failover Drain` tự động cô lập blade lỗi, định tuyến qua rack dự phòng nóng `R3-B03`, cắt giảm `92%` tác động straggler và `80%` nghẽn nhấp nháy quang. |
| **04** | **Suy giảm Cluster MTBF & chi phí Checkpoint** | Thời gian trung bình giữa hai lỗi cụm giảm tỷ lệ nghịch số GPU (`MTBF_gpu / N`). Lưu checkpoint đồng bộ lên `NFS/Lustre` (`4.8 phút` chặn ghi, `22 phút` khởi động lại) làm sụt mạnh **ETTR Goodput**. | Động cơ **Young-Daly ETTR** đối chiếu `ASYNC_IN_MEMORY` (`0.12 phút` stall, `1.8 phút` khôi phục) với `SYNC_NFS_STORAGE` và tính chu kỳ checkpoint tối ưu `T_opt = sqrt(2 * C_write * MTBF_cluster)`. |

---

## 3. Năng Lực Cốt Lõi Của Hệ Thống (Flagship Capabilities)

1. **Phòng Tác Chiến 3D Bất Biến (Persistent 3-Column NOC War-Room):**
   - Khung lưới 3 cột (`TopologyHierarchyRail` | `SuperPodFabric3D` + `NcclFlamegraphDock` | `NocInspectorDrawer`) giữ nguyên ngữ cảnh WebGL 3D không bao giờ bị unmount khi chuyển qua lại giữa 5 phân hệ phân tích.
   - Chế độ song ngữ **EN / VI** đồng bộ 100% hơn 150 khóa dịch (`TRANSLATIONS`) không bỏ sót nhãn kỹ thuật.
2. **Bản Sao Số 72-Blade Tương Tác Trực Tiếp (Interactive 72-Blade Thermal & Chaos Twin):**
   - Raycaster 3 tầng chọn chính xác từng blade trong `72` khay `InstancedMesh` (trượt khay ra `1.18m` lộ bộ tản nhiệt đồng Blackwell kép + 8 chồng bộ nhớ `HBM3e` + đầu nối `NVLink 5.0`), 4 tuyến cáp quang liên tủ, hoặc từng tủ rack (tự động mở cửa kính đục lỗ có bản lề).
   - 3 chế độ ánh sáng phòng máy (`Cryo-Ops`, `Service-Bay Light Mode`, `Thermal-IR` FLIR) và mặt cắt nhiệt GLSL (`SectionCutaway`).
3. **Biểu Đồ Lửa NCCL & Tua Bước Xác Định (Live NCCL Flamegraph & Deterministic Step Replay):**
   - Hiển thị thác thời gian 4 tủ rack (`FP8/BF16 GEMM`, `NVLink5 TP`, `1F1B Pipeline Bubble`, `NCCL Barrier Stall` / `Hot-Spare Bypass Drain`, `DP Collective`) đồng bộ với thanh tua `Step 0..1000` theo hạt giống LCG 32-bit (`#42`, `#1337`, `#2026`).
4. **Phòng Lab So Sánh A/B & Biên FinOps Pareto (Policy A/B & FinOps Frontier):**
   - Đối chiếu trực diện `Policy A: Static Barrier` và `Policy B: Auto-Failover Drain` với định lượng `ETTR Gain`, `Effective MFU Lift`, `Saved GPU-Hours/Day`, `Saved USD/Day`, và `MTTR Speedup`.
   - Tính toán 8 cấu hình ứng viên trên đường biên Pareto (`$/1M Tokens` vs `Effective Tokens/s`) kèm công suất điện cơ sở (`PUE 1.12`) cho các preset `Llama-3 70B`, `Llama-3 405B`, và `Frontier 1T MoE`.
5. **Xuất Tập Tin Production & Báo Cáo Kiểm Toán A4 (Production Exporters & A4 Audit):**
   - Sinh tự động `nccl.env`, `slurm.sbatch`, `volcano.yaml` (Kubernetes VolcanoJob), `manifest.json`, bảng dữ liệu `CSV (UTF-8 BOM)` và hộp thoại `A4 Audit Report` hỗ trợ in/lưu PDF, với bộ lọc chống tiêm lệnh ASCII nghiêm ngặt `[A-Za-z0-9_-]`.

---

## 4. Thế Giới Sống 3D Tự Hành (Autonomous NVL72 Datacenter Robotics)

Khác với các mô hình phòng máy tĩnh, `superpodActivityDirector.ts` và `livingSuperpodActors.ts` điều phối 5 thực thể tự hành đậm chất siêu máy tính AI hoạt động nhịp nhàng theo chu kỳ 4 pha (`10.0 giây/pha` hoặc chọn thủ công):

- **Robot Thủy Lực Thay Blade Dự Phòng Chạy Ray (Rail-Mounted Autonomous Hot-Spare GPU Blade-Swapper Robot):** Gantry công nghiệp khung obsidian & đồng cryo chạy trên tuyến ray thép đôi phía trước (`z = 3.88`, tách biệt hoàn toàn với góc mở cửa tủ), trang bị bàn xoay 360°, cột nâng thủy lực lồng ống 2 tầng, 2 càng rút thủy lực mạ chrome và khoang đôi chứa sẵn blade dự phòng lạnh màu lục bảo. Trong pha `Hot-Spare Swap`, robot tự khóa ray trước `RACK-02`, nâng cột lên tầng `R2-B11`, rút blade quá nhiệt `89.4 C` ra khay cách ly và nạp blade lạnh dự phòng vào tủ không gián đoạn.
- **Trạm Đo Telemetry NVLink Gắn Ray (Rail-Coupled Diagnostic Telemetry Console):** Di chuyển đồng bộ cạnh robot qua tay nối nguồn-quang bọc đồng, hiển thị màn hình `CanvasTexture 512x320` vẽ biểu đồ nhiệt 4 tủ rack, lưu lượng CDU và dạng sóng AllReduce (chỉ vẽ lại khi đổi pha, `0` cấp phát bộ nhớ trên mỗi khung hình).
- **Thanh Bus Quang Đồng-Lam & 16 Tàu Con Thoi Gradient (Overhead Bus Bars & 16 Luminous Shuttles):** 16 gói gradient `InstancedMesh` chạy hai chiều dọc trần tủ rack, tăng tốc `2.35x` ở pha `Ring AllReduce`, và 6 gói cuối tự động nhảy lên nhánh rẽ ngọc lục bảo sang Rack 3 khi kích hoạt `Hot-Spare Swap`.
- **Drone Quét Nhiệt Hồng Ngoại Tự Hành (Autonomous Thermal-IR Inspection Quadcopter):** Quad-rotor 4 cánh quạt bọc ống mang cụm gimbal FLIR/laser 2 khẩu độ phát nón nhiệt hồng ngoại hổ phách-lam quét liên tục trên `RACK-00..03`; trong pha `Hot-Spare Swap`, drone áp sát khóa mục tiêu `RACK-02` đang cảnh báo `89.4 C` đồng thời phối hợp cùng robot thay blade.
- **Đồng Hồ Lưu Lượng & Cột Kính CDU Làm Mát Chất Lỏng + Hào Quang `99.4% GOODPUT LOCK`:** Hai tủ CDU hai bên tích hợp cột kính lưu lượng, cánh quạt tuabin quay liên tục, đồng hồ áp suất kim dao động theo tải nhiệt và 32 xung chất lỏng chạy dọc ống góp 4 tủ; ở pha 4, vương miện hào quang ngọc lục bảo-vàng cùng 4 cột ánh sáng hội tụ xác nhận hội tụ AllReduce + Async Checkpoint.

---

## 5. Giá Trị Kinh Doanh & Hiệu Quả Kỹ Thuật (Business & Engineering ROI)

So sánh điển hình trên cấu hình cụm `1,024 GPU` (`NVLink 5.0 NVL72`, `IB_XDR_800`, mức chậm straggler `45%`, tỷ lệ nhấp nháy quang `0.4/giờ`, đơn giá `$3.85/GPU-giờ`, chu kỳ checkpoint `30 phút`):

| Chỉ Số Vận Hành (Operational Metric) | Policy A: Static Barrier + Sync NFS | Policy B: Auto-Failover Drain + Async In-Memory | Tác Động ROI (Engineering & FinOps Gain) |
| :--- | :--- | :--- | :--- |
| **Tác động Straggler thực tế** | Khuếch đại toàn rào chắn (`100%` độ trễ đuôi) | Giảm xuống còn `8%` nhờ cô lập nóng (`-92%`) | Triệt tiêu hiện tượng cả nghìn GPU chờ 1 blade quá nhiệt |
| **Suy hao do nhấp nháy quang (Flap Drag)** | Giảm tốc tuyến tính trên toàn nhánh đồng bộ | Giảm xuống còn `20%` nhờ nhánh dự phòng (`-80%`) | Ổn định băng thông BusBW khi OSFP transceiver suy hao BER |
| **Thời gian dừng ghi Checkpoint** | `4.80 phút` chặn tính toán trên NFS/Lustre | `0.12 phút` chụp bất đồng bộ DRAM/NVMe (`40x` nhanh hơn) | Cho phép rút ngắn chu kỳ checkpoint theo công thức Young-Daly |
| **Thời gian khôi phục sự cố (MTTR)** | `22.0 phút` khởi động lại toàn job | `1.8 phút` chuyển mạch hot-spare (`12.2x` nhanh hơn) | Bảo toàn tối đa thời gian huấn luyện hữu ích (**ETTR**) |
| **Rủi ro cấu hình sai trước khi thuê cụm** | Chỉ phát hiện OOM/RDMA spill sau khi cấp phát GPU | Phát hiện tức thì trên Digital Twin trước giờ chạy | Ngăn thất thoát hàng chục nghìn USD/ngày trên cụm 1K-4K GPU |

---

## 6. Triển Khai Hai Chế Độ Không Lỗi (Zero-Error Dual Runtime)

- **Chế độ Mặc Định (`DETERMINISTIC_TWIN`):** Hoạt động hoàn toàn phía trình duyệt (tĩnh trên GitHub Pages), không gửi các yêu cầu `fetch` mù tới `localhost:5080`, đảm bảo **0 lỗi console**, **0 lỗi CSP**, tốc độ phản hồi `< 1 ms`.
- **Chế độ Kết Nối Backend (`.NET 10 LIVE_API`):** Khi chạy cùng `docker-compose.yml` hoặc proxy ngược Nginx với tham số `?api=live`, `apiClient.ts` tự động kiểm tra `/api/v1/health` cùng nguồn (`same-origin`) và ủy quyền toàn bộ 7 điểm cuối tính toán cho dịch vụ `.NET 10` với cơ chế tự động quay về bản sao TypeScript nếu mất kết nối.
