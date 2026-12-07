# 01. Tổng Quan Dự Án / Project Overview — Forge K8s Scheduler v3.0

**Hệ Thống Lập Lịch Đóng Gói GPU Kubernetes 3D, Lập Lịch Nhóm Nguyên Tử NVLink & Hợp Nhất Chi Phí Karpenter**
**3D Kubernetes GPU Cluster Bin-Packing Scheduler, NVLink Topology-Aware Gang Scheduling & Karpenter FinOps Consolidator**

---

## 1. Tóm Tắt Điều Hành / Executive Summary

**Tiếng Việt:**
**Forge K8s Scheduler v3.0** là nền tảng mô phỏng kỹ thuật và bảng điều khiển 3D đa vùng khả dụng (**Multi-AZ Swiss Daylight Observatory**) dành cho cụm máy chủ GPU AI/ML quy mô doanh nghiệp. Hệ thống giải quyết triệt để ba điểm nghẽn tốn kém nhất trên hạ tầng Kubernetes chạy GPU NVIDIA H100 SXM5 và Blackwell B200 SXM6: phân mảnh tài nguyên GPU (GPU stranding), tắc nghẽn đồng bộ rào chắn NCCL khi huấn luyện phân tán (distributed training deadlock), và lãng phí ngân sách đám mây từ các node nhàn rỗi chưa được hợp nhất. Toàn bộ thuật toán lập lịch được xây dựng theo kiến trúc **Bản Sao Số 1:1 (Deterministic 1:1 Digital Twin)** giữa Backend **.NET 10 Minimal API** (`ForgeK8s.Api`) và Frontend **React 19 + Three.js + TypeScript**, khóa chéo chính xác từng số thập phân bằng bộ kiểm thử đồng nhất đa ngôn ngữ `tests/golden_vectors.json` (`schemaVersion: 11.0.0`).

**English:**
**Forge K8s Scheduler v3.0** is an enterprise-grade Kubernetes GPU cluster scheduling engine and interactive **Multi-AZ 3D Daylight Observatory** built for large-scale AI/ML infrastructure. It directly resolves the three costliest failure modes on NVIDIA H100 SXM5 and Blackwell B200 SXM6 clusters: multi-dimensional GPU stranding, distributed training NCCL barrier deadlocks, and cloud FinOps leakage from underutilized On-Demand nodes. Every scheduling, MIG compaction, PDB drain quorum, and Karpenter consolidation rule is implemented as a **Deterministic 1:1 Digital Twin** shared between a **.NET 10 Minimal API** backend (`ForgeK8s.Api`) and a zero-dependency **TypeScript / React 19 / Three.js** client twin, cross-verified byte-for-byte via `tests/golden_vectors.json`.

---

## 2. Bài Toán Thực Tế / Real-World Domain Problem

Trong môi trường vận hành cụm AI/ML thực tế sử dụng các máy chủ tăng tốc mật độ cao như AWS `p5.48xlarge` (8x NVIDIA H100 80GB SXM5, 192 vCPU, 2048 GiB RAM, băng thông NVLink 4.0 `900 GB/s`, giá `$98.32/giờ` On-Demand / `$44.20/giờ` Spot) và `p6-b200.48xlarge` (8x NVIDIA B200 192GB SXM6, 256 vCPU, 3072 GiB RAM, băng thông NVLink 5.0 `1800 GB/s`, giá `$136.00/giờ` On-Demand / `$64.80/giờ` Spot), bộ lập lịch `kube-scheduler` mặc định bộc lộ bốn lỗ hổng nghiêm trọng:

1. **Phân Mảnh GPU Do Chính Sách `LeastAllocated` (GPU Stranding):**
   Chính sách rải đều mặc định của Kubernetes đặt các Pod suy luận nhỏ hoặc các lát cắt NVIDIA MIG (`1g.10gb`, `3g.40gb`) rải rác trên nhiều khay 8-GPU trống. Khi một tác vụ huấn luyện phân tán (`Llama-3 70B FSDP` 16-GPU hoặc `DeepSeek-R1 FP4` 8-GPU) cần trọn vẹn 8 GPU liền kề trên cùng một miền NVSwitch, bộ lập lịch không thể cấp phát dù cụm vẫn còn dư hơn 24 GPU rảnh nằm rời rạc.
2. **Deadlock Rào Chắn NCCL Trong Huấn Luyện Phân Tán (Partial Gang Placement Deadlock):**
   Khi hai hay nhiều tác vụ huấn luyện đa node cùng cạnh tranh tài nguyên dưới cơ chế lập lịch từng Pod (pod-by-pod), mỗi tác vụ chiếm một phần số GPU cần thiết rồi treo vĩnh viễn tại rào chắn khởi tạo `NCCL AllReduce` để chờ các Pod đồng đội đang ở trạng thái `Pending`. Kết quả là một nửa cụm GPU bị giữ chết ở mức thông lượng hữu ích `0%`.
3. **Mất An Toàn Dịch Vụ Khi Xả Node (Unsafe Node Drain Without PDB Quorum):**
   Việc hợp nhất hoặc bảo trì node GPU nếu bỏ qua `PodDisruptionBudget` (`minAvailable` / `maxUnavailable`) sẽ phá vỡ quorum của các cụm suy luận HA (`vllm-qwen-72b`) hoặc đánh sập các bước huấn luyện FSDP chưa checkpoint.
4. **Rò Rỉ Chi Phí Cloud FinOps (Idle & On-Demand Cost Leakage):**
   Các máy chủ GPU có mức sử dụng dưới `55%` vẫn bị tính phí `100%` giá On-Demand theo giờ, trong khi các tác vụ batch có checkpoint, đánh giá mô hình (MMLU eval) và suy luận MIG hoàn toàn đủ điều kiện chạy trên năng lực Spot để tiết kiệm hơn một nửa chi phí.

---

## 3. Mục Tiêu Hệ Thống & Phạm Vi Cụm 3D / System Goals & Multi-AZ Topology

Hệ thống mô hình hóa trực quan một cụm Kubernetes GPU gồm **3 Availability Zones**, **4 Compute Racks**, và **8 khay máy chủ 8-GPU NVSwitch (tổng cộng 64 GPU vật lý)**:

| Availability Zone | Compute Rack | Node IDs | Kiến Trúc GPU & Băng Thông | Instance Type | On-Demand / Spot |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `us-east-1a` (AZ-1A) | `rack-01` | `gpu-h100-a1`, `gpu-h100-a2` | 8x H100 80GB (`900 GB/s` NVLink 4.0) | `p5.48xlarge` | `$98.32/hr` / `$44.20/hr` |
| `us-east-1b` (AZ-1B Core) | `rack-02` | `gpu-h100-b1`, `gpu-h100-b2` | 8x H100 80GB (`900 GB/s` NVLink 4.0) | `p5.48xlarge` | `$98.32/hr` / `$44.20/hr` |
| `us-east-1b` / `1c` (Core) | `rack-03` | `gpu-b200-c1`, `gpu-b200-c2` | 8x B200 192GB (`1800 GB/s` NVLink 5.0) | `p6-b200.48xlarge` | `$136.00/hr` / `$64.80/hr` |
| `us-east-1c` (AZ-1C Pool) | `rack-04` | `gpu-h100-d1`, `gpu-h100-d2` | 8x H100 80GB (`900 GB/s` NVLink 4.0) | `p5.48xlarge` | `$98.32/hr` / `$44.20/hr` |

---

## 4. Năm Năng Lực Cốt Lõi / Five Flagship Capabilities

### 4.1 Đóng Gói GPU Đa Chiều (`kube-scheduler` Filter & Weighted Score)
- Thực thi tuần tự 5 bộ lọc phần cứng (`NodeUnschedulable`, `TaintToleration`, `NodeAffinity`, `NodeResourcesFit`, `NVLinkTopologyFilter`) kết hợp công thức chấm điểm trọng số `0..100`:
  - `NodeResourcesFit` (`45%`): tích vô hướng tài nguyên `0.20*CPU + 0.25*RAM + 0.55*GPU`, cho phép so sánh trực tiếp `MostAllocated` với `LeastAllocated`.
  - `NVLinkLocalityScore` (`25%`): cộng điểm tối đa (`100`) khi đồng định vị các Pod cùng `PodGroup` trên một miền NVSwitch (`nvlink-domain-a..d`).
  - `TopologySpreadConstraints` (`15%`): đảm bảo phân bổ đa vùng `maxSkew` cho dịch vụ suy luận sẵn sàng cao (`vllm-qwen-72b`).
  - `MigPackingScore` (`15%`): ưu tiên `100` điểm khi ghép lát cắt MIG vào GPU vật lý đã phân vùng cùng hồ sơ.

### 4.2 Nén Lát Cắt Phần Cứng NVIDIA MIG (`1g.10gb` & `3g.40gb`)
- Gom tối đa **7 lát cắt `1g.10gb`** (`1/7` GPU hiệu dụng mỗi Pod) hoặc **2 lát cắt `3g.40gb`** (`3/7` GPU hiệu dụng mỗi Pod) vào cùng một GPU vật lý H100.
- Kết quả chuẩn xác từ `golden_vectors.json`:
  - Kịch bản hỗn hợp `6x 1g.10gb + 2x 3g.40gb`: giảm từ **8 GPU vật lý xuống 2 GPU vật lý (`-75.0%`)** với `1.7143` GPU hiệu dụng.
  - Kịch bản `7x 1g.10gb`: giảm từ **7 GPU xuống 1 GPU (`-85.71%`)**.

### 4.3 Lập Lịch Nhóm Nguyên Tử Kueue / Volcano (`Atomic Gang Scheduling`)
- Mọi nhóm Pod (`PodGroup` có `minMember`) được xếp thứ tự ưu tiên giảm dần và đánh giá trên bản sao trạng thái giao dịch (`cloneNodeState`). Nếu không đủ GPU liền kề cho toàn bộ thành viên, bộ lập lịch kích hoạt `GangAtomicRollback` hoàn tác về `0` GPU đã giữ.
- Trên benchmark tranh chấp **4 node H100 (32 GPU)** với 4 tác vụ cạnh tranh (`Llama-3 70B FSDP`, `DeepSeek-MoE TP8`, `Qwen2.5-32B DPO`, `Eval Batch`):
  - **Naive Pod-by-Pod:** `2` nhóm bị deadlock, lãng phí `16` GPU, thông lượng hữu ích chỉ đạt **`37.5%`**.
  - **Atomic Gang + Priority Preemption:** `0` deadlock, thu hồi **`16` GPU kẹt**, thông lượng đạt **`100.0%` (`+62.5%` goodput gain)**.

### 4.4 Kiểm Định Quorum Xả Node An Toàn (`PodDisruptionBudget` Drain Evaluator)
- Đánh giá trước `minAvailable` / `maxUnavailable` trên 8 chính sách PDB mặc định (`pdb-llama3-fsdp`, `pdb-vllm-qwen-ha`, `pdb-bge-m3-embed`, `pdb-qwen2-vl-7b`, `pdb-deepseek-fp4`, `pdb-rlhf-reward`, `pdb-mixtral-train`, `pdb-blackwell-405b`) và mô phỏng trước lộ trình di trú Pod sang các node lân cận.
- Bảo vệ tức thì: chặn xả đối với `gpu-h100-a1` (FSDP), `gpu-h100-b1` (vLLM HA), `gpu-b200-c1` (DeepSeek FP4), đồng thời phê duyệt và vẽ tia di trú 3D an toàn cho 8 Pod MIG từ `gpu-h100-b2` sang `gpu-h100-d1`.

### 4.5 Hợp Nhất Karpenter (`WhenEmptyOrUnderutilized`) & Xuất Manifest YAML Chuẩn Production
- Tự động dồn tải, tắt toàn bộ node trống về `$0.00/giờ` (`PowerDownEmptyNode`), chuyển các node chỉ chứa Pod chịu lỗi sang Spot (`RightSizeToSpot`), và xuất bộ YAML đa tài liệu hoàn chỉnh gồm `scheduling.volcano.sh/v1beta1` `PodGroup`, `karpenter.sh/v1` `NodePool`, `karpenter.k8s.aws/v1` `EC2NodeClass`, và `apps/v1` MIG `Deployment`, kèm chế độ in **Báo Cáo Kiểm Toán FinOps A4 PDF**.

---

## 5. Sáu Thực Thể 3D Thế Giới Sống (Wave 18 Living World 3D Actors)

Để biến các con số lập lịch trừu tượng thành một trung tâm điều hành trực quan sống động (`web/src/graphics/livingClusterActors.ts` & `web/src/engines/clusterActivityDirector.ts`), sân khấu 3D tích hợp **6 thực thể động có khớp nối cơ học** vận hành ở 60 FPS không cấp phát bộ nhớ trong vòng lặp:

| # | Thực Thể 3D / 3D Actor | Vị Trí & Cơ Chế Hoạt Động |
| :-: | :--- | :--- |
| 1 | **Autonomous AGV GPU-Sled Shuttle & Rack-Loader Fork** | Robot vận chuyển khay GPU tự hành bằng thép chải & xanh cobalt tuần tra dọc hành lang trung tâm cạnh trạm điều phối (`x=4.88, z=2.48` -> tuyến dẫn quang học `z=2.06`), trang bị 4 bánh mecanum xoay theo vận tốc, cụm tháp LiDAR 360 độ, bàn nâng cắt kéo chữ X đồng bộ động học và càng nâng khay đôi có tia laser căn chỉnh khoang rack trong các pha `02 Bin-Pack Crane` và `03 Node Evict`. |
| 2 | **Kube-Scheduler Control-Plane Telemetry Kiosk** | Trạm hiển thị đứng nghiêng (`x=3.16, z=2.94`) vẽ trực tiếp bằng `CanvasTexture` (`512x320`, dirty-checked chống vẽ thừa), hiển thị bản đồ nhiệt 8 node `GPU-A1..D2`, chỉ số `PACK EFFICIENCY`, tọa độ cầu trục kép `A/B`, chế độ & chiều cao nâng của `AGV-01` và huy hiệu pha thời gian thực. |
| 3 | **Pod Intake Staging Dock** | Trạm tiếp nhận Pod phía trước-trái (`x=-4.68, z=2.64`) chứa 3 khối GPU Pod phát sáng đặt trên đế vòng năng lượng cùng thanh quét laser cyan di chuyển dọc trục Z. |
| 4 | **Dual Overhead Gantry Pod-Cranes & Optical Thermal-Scan Rail** | Hệ thống cầu trục giàn kép (nhịp `11.96m`, cầu Alpha `y=5.60m` & cầu Beta `y=5.34m`) có hai xe con nâng từ tính độc lập, ngàm kẹp khí nén, chùm tia khóa từ tính gắp-xếp Pod FSDP/MIG vào từng khay B200/H100, kết hợp thanh ray quét nhiệt quang học (`y=4.66m`) lướt ngang 4 tủ rack. |
| 5 | **Node-Eviction Amber Beacon & Rescue Trajectory Arc** | Đèn cảnh báo hổ phách và vòng hào quang nhấp nháy trên nóc `rack-01` (`gpu-h100-a1`) kết hợp đường cong Bezier bậc 2 dẫn gói dữ liệu giải cứu sang khay Blackwell khỏe mạnh `gpu-b200-c2` trong pha `03 Node Evict`. |
| 6 | **Emerald Cluster Balance Crown Seal** | Ấn cân bằng cụm hình lục giác Kubernetes Helm ngọc lục bảo lơ lửng tại trung tâm (`y=4.86`) với 2 vòng đồng tâm xoay ngược chiều khi mật độ đóng gói đạt đỉnh `99.2%` ở pha `04 Optimal Pack`. |

---

## 6. Giá Trị ROI Kinh Doanh & Kỹ Thuật / Verified Business & Engineering ROI

Số liệu nghiệm thu trực tiếp từ kịch bản flagship `llm-training-mig-mix` trong `tests/golden_vectors.json`:

| Chỉ Số Vận Hành / Operational Metric | Trước Hợp Nhất (`LeastAllocated`) | Sau Hợp Nhất (`MostAllocated` + Karpenter + Spot) | Chênh Lệch / Impact |
| :--- | :---: | :---: | :---: |
| **Số Node Hoạt Động / Tắt Chờ** | `8` ON / `0` OFF | `5` ON / `3` OFF | **`-3` node (`$0/hr`)** |
| **GPU Vật Lý Đã Chiếm / Hiệu Dụng** | `40` / `33.7143` GPU | `34` / `33.7143` GPU | **`-6` GPU lãng phí MIG** |
| **Mật Độ Sử Dụng GPU Cụm** | `52.68%` | `84.29%` | **`+31.61%` utilization** |
| **Tỷ Lệ Kẹt GPU (`Stranding Ratio`)** | `0.4732` | `0.1571` | **`-66.8%` stranding** |
| **Chỉ Số Phân Mảnh (`Fragmentation Index`)** | `0.486` | `0.145` | **`-34.1%` fragmentation** |
| **Độ Cục Bộ NVLink (`PodGroup` Locality)** | Phân mảnh đa miền | `100.0%` | **Tối ưu AllReduce** |
| **Chi Phí Theo Giờ (`Hourly Burn`)** | `$861.92/hr` | `$421.04/hr` (2 Spot + 3 On-Demand) | **`-$440.88/hr` (`-51.15%`)** |
| **Tiết Kiệm Dự Phóng Tháng / Năm** | Baseline `$629,201.60/mo` | `$307,359.20/mo` | **`$321,842.40/mo` / `$3.86M/yr`** |
