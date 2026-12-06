# 04 — Kỹ Năng Kỹ Thuật Đã Dùng / Engineering Skills Matrix

> **Hồ sơ năng lực / Capability Dossier:** Tổng hợp các nhóm kỹ năng ở cấp độ **Solution Architect & Principal/Senior Engineer** được chứng minh trực tiếp bằng mã nguồn thực thi, bài kiểm thử và tài liệu kiến trúc trong dự án **Nexus GPU RayCluster v4.0**.

---

## 1. Ma Trận Tổng Hợp Năng Lực (Master Skills Overview)

| Miền Năng Lực (Domain) | Cấp Độ Thể Hiện | Bằng Chứng Trực Tiếp Trong Codebase (Ground-Truth Artifacts) |
| :--- | :--- | :--- |
| **Distributed AI Infrastructure & HPC Networking** | Solution Architect | `fabricEngine.ts`, `FabricSimEngine.cs`, `ADR-001`, `ADR-002`, `openapi/openapi.yaml` |
| **Full-Stack `.NET 10` + `React 19` Systems** | Senior / Principal | `Program.cs`, `apiClient.ts`, `App.tsx`, `golden_vectors.json` (C# <-> TS parity) |
| **Real-Time 3D WebGL, Custom GLSL & PBR** | Graphics Specialist | `superpodHall3dEngine.ts`, `superpodShaders.ts`, `proceduralPbrFoundry.ts`, `livingSuperpodActors.ts` |
| **Performance Engineering & 60 FPS Runtime** | Principal | `studioStageRuntime.ts`, `vite.config.ts` (`manualChunks`), `superpodActivityDirector.ts` |
| **UI/UX Architecture, i18n & Accessibility** | Staff Frontend | `cryoCopper.css`, `translations.ts`, `NcclFlamegraphDock.tsx`, `ProjectDocsDrawer.tsx` |
| **AppSec (OWASP), Testing & CI/CD Rigor** | DevSecOps / Architect | `wave9AndSecurity.test.ts`, `goldenParity.test.ts`, `ci-and-deploy.yml`, `docker-compose.yml` |

---

## 2. Kiến Trúc Hạ Tầng AI Phân Tán & HPC (Distributed AI Systems)

### Tiếng Việt
- **Mô hình hóa truyền thông tập thể (Collective Communication Modeling):** Thiết kế và triển khai mô hình phân cấp `alpha-beta` tách miền nội nút (`NVLink 5.0 NVL72 1.8 TB/s` vs `NVLink 4.0 HGX8 900 GB/s`) và liên nút (`InfiniBand XDR 800G`, `NDR 400G`, `RDMA RoCEv2 800/400GbE`), tính toán băng thông bus chuẩn hóa và điểm giao cắt thuật toán `Ring` / `Double-Binary-Tree` / `Hierarchical NVLS+SHARP`.
- **Thiết kế phân mảnh 4 chiều & bộ nhớ HBM (4D Parallelism & Memory Budgeting):** Mô hình hóa đồng thời `TP x PP x DP x CP (Ring-Attention)` cùng tỷ lệ tham số kích hoạt `MoE Active Ratio`, bong bóng pipeline `1F1B`, chồng lấp giao tiếp bất đồng bộ, `FP8 Tensor Engine` và kiểm tra tràn `HBM3e` (`192 GB` vs `80 GB`) với bộ phân loại 5 nguyên nhân nghẽn.
- **Độ tin cậy hệ thống lớn & FinOps (Reliability & Pareto Optimization):** Ứng dụng định lý **Young-Daly** cho bài toán checkpoint bất đồng bộ `DRAM/NVMe` so với `NFS/Lustre`, mô hình hóa khuếch đại đuôi rào chắn do nút chậm nhiệt/nhấp nháy quang, và giải thuật loại trội (Pareto dominance) trên 8 ứng viên kiến trúc theo `$/1M tokens` và thông lượng thực.
- **Tự động hóa cấu hình vận hành (Production HPC/K8s Automation):** Sinh cấu hình thực chiến cho `NCCL 2.23+` (`NCCL_ALGO`, `NCCL_NVLS_ENABLE`, `NCCL_CROSS_NIC`, `TORCH_NCCL_HEARTBEAT_TIMEOUT_SEC`), `Slurm sbatch` với `torchrun` và `Kubernetes VolcanoJob` (`batch.volcano.sh/v1alpha1`), kèm ghi chép quyết định kiến trúc chuẩn **ADR** (`ADR-001`, `ADR-002`).

### English
- **Collective Topology & Network Physics:** Engineered hierarchical alpha-beta analytical solvers comparing `Ring`, `Double-Binary-Tree`, and `Hierarchical NVLS+SHARP` across `8 -> 4,096 GPUs`, modeling rail-optimized fat-trees vs non-rail spine contention and credit-based InfiniBand vs ECN/PFC-sensitive RoCEv2.
- **4D Sharding, Resilience & FinOps:** Implemented end-to-end `TP x PP x DP x CP` step-time decomposition, ZeRO-1 HBM3e validation, Young-Daly optimal checkpointing (`T_opt = sqrt(2 * C_write * MTBF_cluster)`), Policy A/B ROI calculators, and Pareto frontier dominance ranking.

---

## 3. Kỹ Nghệ Full-Stack Đa Ngôn Ngữ & Hợp Đồng API (Cross-Language Engineering)

- **`.NET 10` Minimal API Chuẩn Sản Xuất:** Xây dựng dịch vụ tính toán hiệu năng cao bằng C# `.NET 10` bật nghiêm ngặt `Nullable: enable`, `TreatWarningsAsErrors: true` và `AnalysisLevel: latest`, kèm bộ kiểm thử `xUnit` xác thực đầu vào (`Validate*` -> HTTP `400 ValidationErrorResponse`) và logic vật lý.
- **Đảm Bảo Đồng Nhất Từng Bit Giữa C# và TypeScript:**
  - Thiết kế bộ dữ liệu chuẩn chung `tests/golden_vectors.json` v4.0.0 phủ đủ 5 miền toán học (`AllReduce`, `Parallelism`, `PolicyAb`, `FinOps`, `StepReplay`).
  - Triển khai bộ sinh giả ngẫu nhiên LCG 32-bit đồng nhất toán học giữa `Math.imul(...) >>> 0` (TS) và `uint` (C#), được kiểm chứng tự động ở cả hai phía (`GoldenParityTests.cs` và `goldenParity.test.ts`).
- **Kiến Trúc Client An Toàn Không Lỗi (`apiClient.ts`):** Thiết kế cơ chế vận hành kép `DETERMINISTIC_TWIN` mặc định (0 lỗi mạng trên trang tĩnh) và kích hoạt `LIVE_API` cùng nguồn thông qua `?api=live`, có fallback mượt mà không làm gián đoạn trải nghiệm người dùng.
- **Hợp Đồng OpenAPI 3.1.0 & Containerization:** Mô tả đầy đủ lược đồ yêu cầu/phản hồi trong `openapi/openapi.yaml` và đóng gói đa dịch vụ có healthcheck trong `docker-compose.yml`.

---

## 4. Đồ Họa 3D Thời Gian Thực, GLSL & Hoạt Hình Thủ Tục (3D & Shaders)

- **Lập Trình GLSL Trực Tiếp (Custom Vertex & Fragment Shaders):**
  - Viết 5 shader WebGL tùy biến cho phản xạ Fresnel sàn nâng phòng máy, bản đồ nhiệt FLIR + vòng đẳng nhiệt động, xung tín hiệu 18 làn `NVLink 5.0`, luồng quang học thể tích, lồng năng lượng Fresnel khi xảy ra lỗi, và mặt cắt giải phẫu tủ rack (`SectionCutawayGLSL`).
- **Tổng Hợp Vật Liệu PBR & Ánh Sáng Môi Trường Không Cần Asset Nặng:**
  - Tự sinh hoàn toàn bằng toán học các kênh `map`, `normalMap` (lọc Sobel từ trường chiều cao fBM tuần hoàn), `roughnessMap`, `metalnessMap`, `emissiveMap` thông qua `proceduralPbrFoundry.ts` và môi trường phản xạ `ObsidianLabPMREM` / `ClinicalDaylightPMREM` (`0` tệp `.hdr` hay `.png` dung lượng lớn phải tải mạng).
- **Động Học Thủ Tục & Tương Tác Không Gian 3D:**
  - Thiết kế máy trạng thái `SuperPodActivityDirector` thuần TypeScript (tách biệt hoàn toàn khỏi Three.js để kiểm thử đơn vị độc lập) điều khiển dáng đi, nhịp thở, chớp mắt, cử chỉ cánh tay kỹ sư 3D, góc nghiêng roll/pitch/yaw của drone theo vận tốc ngang và quỹ đạo tàu con thoi.
  - Kết hợp `Raycaster` phân cấp 3 lớp (`InstancedMesh` 72 blade -> ống quang -> hộp tủ rack) với phép chiếu tọa độ màn hình `HoverCalloutManager` tránh chồng lấn nhãn.

---

## 5. Kỹ Nghệ Hiệu Năng 60 FPS & Tối Ưu Vòng Đời GPU (Performance Engineering)

- **Kiến Trúc Chống Lag Đa Tầng (`StudioStageRuntime`):**
  - Tự động phát hiện GPU phần cứng hay bộ dựng phần mềm SwiftShader để điều chỉnh DPR, kích thước shadow map, bật/tắt half-res `UnrealBloomPass` và nhịp gửi khung.
  - Sử dụng `WebGL2 fenceSync` không chặn ngăn dồn ứ hàng đợi lệnh GPU, kết hợp hạ tải DPR tự động khi frame-time tăng cao và nhường băng thông compositor khi người dùng cuộn chuột.
- **Kỷ Luật Cấp Phát Bộ Nhớ Bằng 0 & Batching:**
  - Tái sử dụng `StageScratchPool` xuyên suốt vòng lặp `requestAnimationFrame`, kẹp chặt bước thời gian `dt <= 0.05s`, gộp hàng trăm khối phần cứng thành `InstancedMesh`, tuân thủ tuyệt đối **0 `THREE.PointLight`** và **0 `backdrop-filter`**.
- **Quản Trị Vòng Đời & Tài Nguyên GPU:**
  - Dừng hoàn toàn `rAF` theo `visibilitychange`, `IntersectionObserver(0.05)` và sự kiện `tvt:pause-bg-webgl` khi mở hộp thoại tài liệu; giải phóng triệt để mọi geometry, material, texture và `renderLists` qua `DisposableRegistry`.
- **Tối Ưu Khởi Tải & React Reconciliation:**
  - Tách 6 chunk độc lập qua Rollup `manualChunks`, nạp lười toàn bộ bảng công cụ phụ và trình đọc tài liệu bằng `React.lazy`, đồng thời cập nhật bộ đếm FPS trực tiếp vào DOM ref theo chu kỳ `500ms`.

---

## 6. Kiến Trúc UI/UX, Bảo Mật OWASP & Kỷ Luật Kiểm Thử (UX, AppSec & QA)

- **Thiết Kế Trải Nghiệm NOC Chuyên Nghiệp:**
  - Bố cục 3 cột giữ bất biến khung 3D, hỗ trợ phím tắt toàn cục có bảo vệ ô nhập liệu (`1-5`, `Space`, `C`, `T`, `R`, `L`, `?`, `Esc`), tôn trọng `prefers-reduced-motion` ở cả CSS lẫn động cơ 3D, và đảm bảo **0px tràn ngang** từ màn hình `1440x900` đến di động `390x844`.
  - Song ngữ `EN / VI` đối xứng 100% khóa dịch và tích hợp trình đọc tài liệu Markdown thuần React JSX (`ProjectDocsDrawer.tsx`) không dùng HTML thô.
- **Phòng Thủ Bảo Mật Tích Hợp (Security by Design):**
  - Chính sách CSP nghiêm ngặt không `unsafe-eval`, không CDN ngoài; lọc dữ liệu đầu vào chống Shell/YAML injection (`sanitizeClusterName`); kiểm thử SAST tự động quét mọi tập tin nguồn chặn `dangerouslySetInnerHTML`, `.innerHTML`, `eval`, `new Function`, và ký tự emoji/dingbat không chuẩn.
- **Tự Động Hóa Kiểm Thử & Triển Khai Liên Tục (CI/CD):**
  - Hơn **127+ bài kiểm thử Vitest** phía frontend kết hợp bộ kiểm thử **xUnit `.NET 10`** phía backend, đối soát tự động bằng `golden_vectors.json`, đo lường thực thi WebGL trực tiếp qua `window.__TVT_STAGE_METRICS__` trong Playwright, và quy trình GitHub Actions (`ci-and-deploy.yml`) tự động kiểm chứng toàn bộ trước khi phát hành lên GitHub Pages.
