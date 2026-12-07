# 02. Hướng Dẫn Sử Dụng / User Guide — Forge K8s Scheduler v3.0

**Hướng Dẫn Tương Tác Trực Tiếp Sân Khấu 3D Multi-AZ, Đạo Diễn 4 Pha, Thanh Điều Khiển & 5 Phòng Lab Kỹ Thuật**
**Interactive Walkthrough: 3D Multi-AZ Observatory, 4-Phase Living World Choreography, Control Rail & 5 Engineering Labs**

---

## 1. Bố Cục Giao Diện & Thanh Tiêu Đề / Layout & Topbar Controls

Giao diện **Swiss Daylight Studio** chia thành 3 vùng làm việc rõ ràng giúp bạn quan sát ngay lập tức toàn bộ cụm 64-GPU ngay trên màn hình đầu tiên (above-the-fold) mà không bị che khuất:

1. **Thanh Tiêu Đề Trên Cùng (`studio-topbar`, cao 50px):**
   - **Thương hiệu & Huy hiệu Bản Sao Số:** hiển thị `FORGE K8S SCHEDULER`, phụ đề chế độ đa vùng và thẻ `DETERMINISTIC TWIN`.
   - **Thẻ Trạng Thái FinOps Trực Tiếp:** hiển thị màu ngọc lục bảo `KARPENTER -51.1%` khi bật chế độ hợp nhất hoặc màu đỏ `FRAGMENTED 0.49` khi bật chế độ rải đều phân mảnh.
   - **Bộ Chuyển Ngôn Ngữ `EN / VI`:** chuyển tức thì toàn bộ nhãn UI, kịch bản tải, phòng lab và trạng thái đạo diễn 3D giữa Tiếng Anh và Tiếng Việt có dấu đầy đủ.
   - **Nút Tài Liệu Dự Án (`Docs & Tech`):** mở ngăn đọc tài liệu kỹ thuật 4 phần tích hợp ngay trong ứng dụng (tự động tạm dừng WebGL nền về `0%` GPU để đọc mượt mà).
   - **Nút Phím Tắt (`?`):** mở bảng tra cứu nhanh các phím tắt Studio.
2. **Sân Khấu Quan Sát 3D Multi-AZ + Thanh Đạo Diễn 4 Pha (bên trái, chiếm `>= 70%` chiều rộng).**
3. **Thanh Điều Khiển & Telemetry Bên Phải (`control-rail`, rộng `372px`)** cùng **Bàn Kỹ Thuật Chuyên Sâu 5 Phòng Lab** nằm phía dưới.

---

## 2. Điều Khiển Sân Khấu 3D Multi-AZ / 3D Observatory Controls

### 2.1 Điều Hướng Camera Không Bẫy Cuộn (Anti-Scroll-Trap Navigation)
- **Xoay góc nhìn (Orbit):** giữ chuột trái trên khung 3D và kéo mượt quanh 4 tủ máy chủ.
- **Dịch chuyển khung hình (Pan):** giữ chuột phải (hoặc `Shift + chuột trái`) và kéo.
- **Cuộn trang tự nhiên:** lăn con lăn chuột bình thường sẽ cuộn trang web mượt mà xuống Bàn Kỹ Thuật — khung 3D **không bao giờ** khóa cuộn trang (`OrbitControls.enableZoom = false`).
- **Phóng to / Thu nhỏ (Zoom):** giữ `Ctrl` / `Cmd` / `Alt` + lăn con lăn chuột, hoặc bấm trực tiếp hai nút **`+`** / **`-`** ở góc trên-phải sân khấu 3D.
- **Các nút HUD góc trên-phải:**
  - `Orbit`: bật/tắt tự động xoay chậm (`autoRotateSpeed = 0.65`) quanh trung tâm cụm.
  - `Pause` / `Play`: dừng hoặc tiếp tục vòng mô phỏng 3D và chuyển động cần trục.
  - `Reset`: trả camera êm ái về góc toàn cảnh lối đi `Aisle Hero` (`HERO`).

### 2.2 Tương Tác Raycast Trực Tiếp Trên 8 Khay GPU NVSwitch
- **Rê chuột (Hover):** trỏ vào bất kỳ khay máy chủ nào (`gpu-h100-a1..d2`, `gpu-b200-c1..c2`) để hiện thẻ nổi trực tiếp tại tọa độ 3D chiếu lên màn hình (hiển thị tên node, `instanceType`, `% GPU`, `OnDemand`/`Spot` hoặc `Karpenter Standby · $0.00/hr`).
- **Nhấp chuột (Click):** nhấp vào một khay GPU để trượt khay đó ra phía trước khỏi tủ rack bằng giảm chấn hàm mũ, lộ rõ 8 socket GPU vật lý, mạch đồng PCB, thanh dẫn NVLink và các hộp kính mờ lát cắt MIG xếp tầng (`1g.10gb` / `3g.40gb`).

---

## 3. Đạo Diễn Hoạt Cảnh 4 Pha (Wave 18 Living World Choreography)

Ngay phía dưới khung WebGL là thanh đạo diễn tương tác 4 pha (`activity-director-bar`) kèm nút bật/tắt **`Auto-Cycle: ON/OFF`**. Mỗi pha kéo dài chuẩn `7.5` giây khi chạy tự động; nhấp vào bất kỳ pha nào sẽ nhảy ngay đến hoạt cảnh đó và tắt chu trình tự động để bạn quan sát kỹ:

| Pha / Phase | Nút Điều Khiển | Diễn Biến Cơ Học Trong Không Gian 3D | Hiệu Suất Hiển Thị |
| :--- | :--- | :--- | :---: |
| **Pha 1** | `01 Pod Intake` | Cầu trục Alpha tiến về trạm tiếp nhận phía trước-trái (`x=-4.68, z=2.64`); thanh laser cyan quét 3 khối GPU Pod đang chờ và khóa khối Pod xanh dương; cầu trục Beta kiểm tra khoang B200, thanh quét nhiệt lướt ngang 4 tủ rack và robot AGV chuẩn bị khay GPU cạnh trạm Kiosk. | `84.2% -> 87.8%` |
| **Pha 2** | `02 Bin-Pack Crane` | Cầu trục kép Alpha & Beta đồng bộ gắp xếp khối Pod FSDP/MIG vào khoang tối ưu giữa `rack-02` và `rack-03`, trong khi robot AGV nâng bàn cắt kéo chữ X, vươn càng nạp khay có tia laser căn chỉnh và di chuyển dọc tuyến dẫn hành lang trung tâm để bàn giao khay GPU. | `88.4% -> 96.4%` |
| **Pha 3** | `03 Node Evict` | Đèn báo động hổ phách và vòng hào quang nhấp nháy trên khay quá tải `gpu-h100-a1` (`rack-01`); cung di tản Bezier hiện lên kết nối tới khay Blackwell khỏe mạnh `gpu-b200-c2`; cầu trục lập tức gắp Pod giải cứu và bàn giao an toàn. | `89.1% -> 95.2%` |
| **Pha 4** | `04 Optimal Pack` | Cầu trục lùi về trung tâm phía trên; ấn cân bằng cụm lục giác **Emerald Cluster Balance Crown Seal** phát sáng và xoay đồng tâm trên đỉnh cụm; màn hình console chuyển xanh lục bảo xác nhận mật độ tối ưu. | `99.2%` |

---

## 4. Thanh Telemetry & Điều Khiển Bên Phải / Right Control Rail Walkthrough

1. **4 Thẻ KPI Thời Gian Thực (Lưới 2x2):**
   - `HOURLY BURN`: tổng chi phí cụm theo giờ (`$/hr`) kèm mức tiết kiệm tháng (`-$322k/mo`) hoặc số node On-Demand đang chạy.
   - `GPU PACKING`: phần trăm GPU hiệu dụng trên các node đang bật (`ON / OFF`).
   - `STRANDING RATIO`: tỷ lệ dung lượng GPU bị kẹt (`0.000..1.000`) và tỷ lệ nén MIG (`8->2 (-75%)` khi hợp nhất so với `8->8 (0%)` khi phân mảnh).
   - `NVLINK LOCALITY`: tỷ lệ các `PodGroup` giữ trọn vẹn kết nối nội miền `900-1800 GB/s`.
2. **Chọn Kịch Bản Tải (`WORKLOAD SCENARIO`):**
   - `LLM Training + MIG Mix` (`llm-training-mig-mix` — mặc định): `Llama-3 70B FSDP` 16-GPU + `DeepSeek-R1 FP4` 8-GPU B200 + `vLLM Qwen-72B` HA + 6x `1g.10gb` (`bge-m3-embed`) & 2x `3g.40gb` (`qwen2-vl-7b`).
   - `Multi-Tenant Deadlock` (`multi-tenant-deadlock`): 4 nhóm khách thuê cạnh tranh `Mixtral 8x22B`, `Code-LLM 34B`, `B200 MoE 405B`, batch eval và rerank MIG.
   - `B200 NVLink-5 Burst` (`b200-nvlink5-burst`): đợt tải cao điểm Blackwell `405B FP4` + speculative decode TP4 + H100 LoRA + Whisper v3 MIG.
   - `Spot FinOps Consolidate` (`spot-finops-consolidate`): khối lượng batch tổng hợp, MMLU Pro eval, OCR MIG và chat API HA để kiểm chứng tỷ lệ chuyển đổi sang Spot.
3. **Chính Sách Lập Lịch & Spot (`SCHEDULER POLICY`):**
   - Chuyển nhanh giữa **`Bin-Pack + Karpenter`** (`MostAllocated` + MIG + Gang + PowerDown) và **`LeastAllocated Spread`** (phân mảnh mặc định). Quan sát lập tức 3 node dư thừa tắt sang trạng thái kính chờ (`Karpenter Standby`) trong 3D và bản đồ nhiệt sàn đổi từ cam/đỏ sang lục bảo!
   - Bật/tắt hộp kiểm **`Spot Right-Sizing`** để xem tác động tài chính khi chuyển các khay chỉ chạy tải chịu lỗi sang giá Spot.
4. **4 Góc Máy Cắt Lớp (`CAMERA CUTAWAY`):**
   - `Aisle Hero` (`1`): toàn cảnh hành lang 3 vùng AZ, 4 tủ rack và tất cả 6 thực thể Living World.
   - `Sled Slide-Out` (`2`): góc cận trung tập trung vào khay máy chủ đang được chọn trượt ra ngoài.
   - `MIG Macro` (`3`): góc siêu cận soi các hộp kính mờ lát cắt `1g.10gb` / `3g.40gb` trên từng GPU.
   - `Top-Down` (`4`): góc nhìn kiến trúc từ trên cao xuống bản đồ nhiệt phân mảnh sàn và vị trí 4 tủ.
5. **3 Chế Độ Ánh Sáng Studio (`STUDIO LIGHTING`):**
   - `Daylight D65`: ánh sáng ban ngày Thụy Sĩ chuẩn độ tương phản cao (mặc định).
   - `Studio 5000K`: ánh sáng xưởng kiểm định trung tính làm nổi bật khối kim loại xước.
   - `Audit Dusk`: chế độ đêm kiểm toán tối nền giúp tia xung NVLink, rào Taint và bản đồ nhiệt nổi bật tối đa.
6. **Lưới Chọn 8 Khay Sled, Xả Node PDB & Lớp Phủ 3D:**
   - Chọn nhanh một trong 8 khay (`h100-a1` đến `h100-d2`).
   - Bấm **`Drain Node (PDB)`**:
     - Thử trên **`gpu-h100-a1`** hoặc **`gpu-b200-c1`**: hệ thống báo đỏ **`PDB QUORUM BLOCKED`** và bật tường năng lượng cảnh báo đỏ quanh vùng AZ để bảo vệ quorum huấn luyện.
     - Thử trên **`gpu-h100-b2`** (đang chứa 8 Pod MIG): hệ thống báo xanh **`PDB SAFE DRAIN: 8 MIGRATED`** và phóng các cung ống phát sáng 3D dẫn toàn bộ 8 Pod di trú sang `gpu-h100-d1`!
   - Bật/tắt **`Taint Fields`** (lớp lưới lục giác `NoSchedule`) và **`Frag Heatmap`** (bản đồ nhiệt sàn).

---

## 5. Bàn Kỹ Thuật Chuyên Sâu 5 Phòng Lab / Deep Engineering Workbench

Cuộn xuống (hoặc bấm nút **`Engineering Workbench`** ở đáy thanh bên phải) để mở 5 phòng thí nghiệm tương tác độc lập:

| Phòng Lab | Công Cụ & Thao Tác Chính |
| :--- | :--- |
| **`01 Filter & Score`** | Bật/tắt độc lập `MostAllocated`/`LeastAllocated`, `MIG Packing`, `Atomic Gang`, `NVLink Strict`. Theo dõi bảng trọng số 4 plugin (`45% / 25% / 15% / 15%`), bảng quyết định gán từng Pod (`BOUND`/`PENDING`, điểm số, miền NVLink) và nhật ký từ chối chi tiết của từng Filter plugin. |
| **`02 MIG Lab`** | Kéo 2 thanh trượt số lượng Pod `1g.10gb` và `3g.40gb` để so sánh trực tiếp số GPU vật lý tiêu thụ giữa **MIG Packing ON** và **MIG Packing OFF**, kèm tỷ lệ GPU tiết kiệm và chỉ số stranding. |
| **`03 Gang & PDB`** | Điều chỉnh thanh trượt `H100 Nodes` (`2..8`) và công tắc `Priority Preemption` để đối chiếu dòng thời gian từng giây giữa **Naive Pod-by-Pod** (deadlock NCCL) và **Atomic Gang Scheduler** (100% goodput). Bên dưới là bảng kiểm toán `PodDisruptionBudget` chi tiết theo từng chính sách quorum. |
| **`04 FinOps & Charts`** | Xem biểu đồ cột mật độ GPU & RAM của từng khay Sled, biểu đồ chi phí theo giờ & tích lũy 24 giờ (Before vs After + dự phóng năm), và **Sổ Cái Hành Động Hợp Nhất Karpenter** (`EvictAndRepackPod`, `PowerDownEmptyNode`, `RightSizeToSpot`). |
| **`05 YAML & Audit`** | Tùy biến `Namespace`, `PodGroup`, `minMember`, `GPUs / Pod`, `GPU Family` (`H100_80GB` / `B200_192GB`), `MIG Profile`, thời gian `Consolidate (s)` và `Spot + On-Demand`. Bấm `Copy YAML`, `Download .yaml`, hoặc nút **`A4 FinOps PDF`** để in báo cáo kiểm toán chuẩn khổ giấy A4 dọc. |

---

## 6. Bảng Phím Tắt Nhanh / Studio Keyboard Shortcuts

Mọi phím tắt đều tự động bỏ qua khi con trỏ đang nhập liệu trong `INPUT`, `TEXTAREA` hoặc `SELECT`:

| Phím / Key | Chức Năng / Action |
| :---: | :--- |
| `1`, `2`, `3`, `4` | Chuyển tức thì giữa 4 góc máy: `HERO`, `SLED`, `MIG`, `TOPDOWN` |
| `Space` | Tạm dừng (`Pause`) hoặc tiếp tục (`Play`) hoạt ảnh 3D và đạo diễn 4 pha |
| `R` | Đặt lại camera mượt về góc toàn cảnh `Aisle Hero` |
| `L` | Chuyển đổi nhanh ngôn ngữ giao diện `EN <-> VI` |
| `?` | Mở / đóng hộp thoại hướng dẫn phím tắt |
| `Esc` | Đóng hộp thoại phím tắt hoặc ngăn Tài Liệu Dự Án (`ProjectDocsDrawer`) |

---

## 7. Chạy Cục Bộ & Kiểm Thử API / Running Locally

```bash
# 1. Khởi chạy giao diện 3D React 19 + Vite 6 (cổng 5173)
cd web
npm ci
npm run dev

# 2. Khởi chạy Backend .NET 10 Minimal API (cổng 5080)
cd services/k8s-scheduler-dotnet/ForgeK8s.Api
dotnet run --urls http://localhost:5080

# 3. Hoặc chạy toàn bộ monorepo bằng Docker Compose
docker compose up --build
```
