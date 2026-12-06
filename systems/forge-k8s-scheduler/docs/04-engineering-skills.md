# 04. Kỹ Năng Kỹ Thuật Đã Dùng / Engineering Skills Matrix — Forge K8s Scheduler v3.0

**Hồ Sơ Năng Lực Kiến Trúc Sư Giải Pháp & Kỹ Sư Cấp Cao Thể Hiện Trực Tiếp Trong Mã Nguồn**
**Solution Architect & Principal Engineering Competencies Demonstrated Directly in This Codebase**

---

## 1. Kiến Trúc Hệ Thống & Hạ Tầng Cloud-Native AI/ML / Solution Architecture & Distributed Systems

- **Thiết Kế Kiến Trúc Kubernetes Scheduling Framework:**
  Hiện thực hóa trọn vẹn hai pha `Filter` và `Score` theo chuẩn mở rộng của `kube-scheduler` với 5 plugin lọc (`NodeUnschedulable`, `TaintToleration`, `NodeAffinity`, `NodeResourcesFit`, `NVLinkTopologyFilter`) và 4 plugin chấm điểm đa mục tiêu có trọng số (`0.45 / 0.25 / 0.15 / 0.15`), cho phép đối chiếu định lượng giữa chiến lược đóng gói `MostAllocated` và rải đều `LeastAllocated`.
- **Kỹ Thuật Hạ Tầng GPU AI Quy Mô Lớn (NVIDIA H100/B200, NVLink & MIG):**
  Mô hình hóa chính xác đặc tính phần cứng `p5.48xlarge` (H100 SXM5 `900 GB/s` NVLink 4.0) và `p6-b200.48xlarge` (B200 SXM6 `1800 GB/s` NVLink 5.0), cơ chế chia lát phần cứng NVIDIA MIG (`1g.10gb` 7 lát/GPU, `3g.40gb` 2 lát/GPU) và ràng buộc đồng miền NVSwitch cho huấn luyện LLM phân tán FSDP/TP8.
- **Lập Lịch Giao Dịch Gang & Quản Trị Độ Tin Cậy SRE:**
  Thiết kế giao dịch `All-or-Nothing` kiểu Kueue/Volcano (`cloneNodeState` + `GangAtomicRollback`) kèm thu hồi ưu tiên (`Priority Preemption`) giúp triệt tiêu `100%` deadlock rào chắn NCCL; xây dựng động cơ đánh giá `PodDisruptionBudget` (`minAvailable` / `maxUnavailable`) và kiểm chứng năng lực di trú Pod trước khi xả node.
- **Cloud FinOps & Điều Khiển Hợp Nhất Tự Động (Karpenter):**
  Xây dựng vòng lặp hợp nhất `WhenEmptyOrUnderutilized` gồm di dời Pod chống phân mảnh, tắt node trống (`$0/hr`), chuyển tải chịu lỗi sang Spot (`RightSizeToSpot`), và sinh bộ YAML chuẩn production (`PodGroup`, `NodePool`, `EC2NodeClass`, `Deployment`).
- **Quản Trị Quyết Định Kiến Trúc (ADR & API-First):**
  Ghi nhận rõ bối cảnh, đánh đổi và hệ quả trong `docs/ADR-001` và `docs/ADR-002`, đặc tả hợp đồng REST bằng `OpenAPI 3.1.0` (`openapi/openapi.yaml`), và khóa đồng bộ 1:1 giữa `.NET 10` và `TypeScript` thông qua bộ `tests/golden_vectors.json`.

---

## 2. Kỹ Thuật Backend Doanh Nghiệp (`.NET 10` / C#) / Enterprise Backend Engineering

- **ASP.NET Core `.NET 10` Minimal APIs:**
  Tổ chức gọn nhẹ 6 endpoint dưới nhóm `/api/v1` (`Program.cs`), tiêm phụ thuộc 5 engine bất biến (`Singleton`: `KubeSchedulerEngine`, `GangSchedulerEngine`, `KarpenterConsolidator`, `PdbDrainEvaluator`, `K8sManifestExporter`) với `JsonStringEnumConverter` và kiểm hợp lệ biên chặt chẽ (HTTP `400 BadRequest` cho tải vượt ngưỡng).
- **Kỷ Luật Chất Lượng Mã Nguồn Không Cảnh Báo:**
  Bật đồng thời `<Nullable>enable</Nullable>`, `<TreatWarningsAsErrors>true</TreatWarningsAsErrors>`, và `<AnalysisLevel>latest</AnalysisLevel>` trong `ForgeK8s.Api.csproj`, bảo đảm biên dịch Release không có dù chỉ 1 cảnh báo tĩnh.
- **Đóng Gói Container & Healthcheck Production:**
  Cấu hình đa dịch vụ `docker-compose.yml` với `Dockerfile` tối ưu cho `.NET 10` cùng kiểm tra sức khỏe tự động `curl -fsS http://localhost:5080/api/v1/health`.

---

## 3. Toán Học Ứng Dụng, Đồ Họa 3D WebGL2 & GLSL / Applied Math, 3D Graphics & Shaders

- **Tối Ưu Hóa Đóng Gói Vector & Đo Lường Phân Mảnh:**
  Xây dựng hàm mục tiêu tích vô hướng 3 chiều (`0.20*CPU + 0.25*RAM + 0.55*GPU`), mô hình hóa đại lượng `effectiveUsedGpus` phân số (`1/7`, `3/7`), `FragmentationIndex` đa nhân tố và `StrandingRatio`.
- **Động Học Thời Gian Thực & Hình Học Tham Số:**
  Viết bộ điều phối hoạt cảnh thuần toán học `clusterActivityDirector.ts` sử dụng nội suy `smoothstep`, giảm chấn hàm mũ bất biến theo tốc độ khung hình (`1 - exp(-k * dt)`), đường cong Bezier bậc 2 (`QuadraticBezierCurve3` + `TubeGeometry`) cho cung di trú Pod, và chiếu tọa độ 3D -> 2D (`Vector3.project`) phục vụ thẻ hover trực tiếp.
- **Tổng Hợp Vật Liệu PBR Thủ Tục & 5 Shader GLSL Tùy Biến:**
  Lập trình nhiễu tuần hoàn `fbmPeriodic`, tế bào Worley và toán tử Sobel tạo pháp tuyến trên `THREE.DataTexture` cho 8 chất liệu kiến trúc; biên soạn 5 shader GLSL (`NvLinkFabricPulseGLSL`, `MigCartridgeGlassGLSL`, `TaintBarrierFieldGLSL`, `FragmentationHeatmapGLSL`, `DaylightSkylightDomeGLSL`) ứng dụng Fresnel, Hex SDF, nội suy trường Gaussian RBF 8 node và `USE_INSTANCING_COLOR`.

---

## 4. Kỹ Thuật Tối Ưu Hiệu Năng Runtime / Performance & Systems Engineering

- **Vòng Lặp Render Zero-Allocation & Zero-React-Rerender:**
  Cấp phát trước toàn bộ scratch vectors/matrices/raycaster bên ngoài `requestAnimationFrame`; cập nhật thông số FPS và nhãn hover trực tiếp vào DOM refs thay vì `setState`, giữ khung hình ổn định và tránh rác GC.
- **Tối Ưu Hóa Đa Tầng GPU & SwiftShader Headless:**
  Tự động nhận diện phần mềm render qua `detectRenderTier`, hạ `maxDpr` về `1.0`, tắt `shadowMap.autoUpdate`, kết hợp `WebGL2FencePacer` (`gl.fenceSync`/`clientWaitSync`) và `setTimeout` yield để tránh tồn đọng lệnh trên Chromium SwiftShader.
- **Quản Trị Vòng Đời Tài Nguyên GPU & Tiết Kiệm Năng Lượng:**
  Áp dụng `DisposableRegistry` dọn sạch toàn bộ geometry/material/texture/PMREM khi hủy component; tạm dừng hoàn toàn WebGL qua `visibilitychange`, `IntersectionObserver`, và sự kiện `tvt:pause-bg-webgl` khi mở ngăn tài liệu.
- **Tối Ưu Gói Tải (Code Splitting & Lazy Loading):**
  Phân tách thủ công chunk `react`, `three`, `k8s-stage`, trì hoãn `workbench-deep` sau `+200ms`, và lazy-load `ProjectDocsDrawer` cùng 4 tệp Markdown `?raw` chỉ khi người dùng yêu cầu.

---

## 5. Frontend React 19, Thiết Kế UI/UX & Bảo Mật Ứng Dụng / Frontend & AppSec

- **Kiến Trúc React 19 & TypeScript Nghiêm Ngặt:**
  Xây dựng ứng dụng không phụ thuộc thư viện UI ngoài; thiết kế bộ phân tích & hiển thị Markdown sang **React JSX thuần túy** (hỗ trợ tiêu đề, bảng, danh sách, khối mã, in đậm, mã nội tuyến, nhảy mục nhanh, sao chép nguồn) loại bỏ tuyệt đối bề mặt tấn công XSS (zero raw HTML injection, zero dynamic code execution).
- **Trải Nghiệm Đa Thiết Bị, Song Ngữ & Khả Năng Tiếp Cận (A11y):**
  Hỗ trợ song ngữ `EN / VI` nhất quán 100% khóa dịch; bố cục đáp ứng mượt mà từ màn hình rộng `1440x900` đến di động `390x844` với `0px` tràn ngang; hỗ trợ `prefers-reduced-motion`, phím tắt an toàn bỏ qua ô nhập liệu, và kiểu in chuyên biệt `@media print` cho báo cáo A4.
- **Phòng Thủ OWASP CSP & Vệ Sinh Chuỗi Cung Ứng:**
  Khóa chặt `Content-Security-Policy` trong `index.html` (`object-src 'none'`, cấm đánh giá mã động, không CDN bên thứ ba) và kiểm định tự động trong bộ test bảo mật.

---

## 6. Kiểm Thử Tự Động & Kỷ Luật CI/CD / Testing, Verification & DevOps Rigor

- **Kiểm Thử Đồng Nhất Đa Ngôn Ngữ (Cross-Language Parity Testing):**
  Cùng một tệp `tests/golden_vectors.json` chạy đồng thời trên **`.NET 10` xUnit (`90` tests passed)** và **`TypeScript` Vitest (`118+` tests passed)**, xác minh từng chữ số thập phân của Filter, Score, MIG Compaction, Atomic Gang, PDB Drain và Karpenter FinOps.
- **Hàng Rào Kiểm Định Hồi Quy (Field-Hardening Guardrails):**
  `wave9Quality.test.ts` tự động xác minh toàn bộ 14 quy tắc sản xuất (chunk splitting, `0` PointLight, `0` clearcoat, cấm làm mờ nền compositor, Anti-Scroll-Trap, 5-ray line-of-sight, OWASP CSP, không emoji UI, song ngữ đầy đủ); `projectDocs.test.ts` kiểm định tính toàn vẹn của 4 tài liệu độc lập.
- **Kiểm Chứng Trực Quan Playwright & CI/CD GitHub Actions:**
  Pipeline `.github/workflows/ci-and-deploy.yml` chạy song song hai cổng kiểm tra `backend-dotnet` (`dotnet test -c Release`) và `frontend-web` (`npm ci`, `npm test`, `npm run build`), chỉ cho phép triển khai lên GitHub Pages khi cả hai đạt 100% xanh; kết hợp kịch bản Playwright kiểm tra lỗi console, tràn ngang desktop/mobile và ảnh chụp trực quan.

---

## 7. Ma Trận Tổng Hợp Kỹ Năng / Master Engineering Skills Matrix

| Nhóm Năng Lực / Domain | Bằng Chứng Cụ Thể Trong Dự Án / Concrete Codebase Evidence | Giá Trị Tạo Ra / Business & Technical Impact |
| :--- | :--- | :--- |
| **K8s & AI Infra Architecture** | `schedulerTwin.ts`, `KubeSchedulerEngine.cs`, `ADR-001`, `ADR-002` | Giảm `75%` GPU vật lý cho MIG; đạt `100%` cục bộ NVLink |
| **Distributed Concurrency & Reliability** | `gangConsolidatorTwin.ts`, `pdbDrainTwin.ts`, `GangSchedulerEngine.cs` | Triệt tiêu `100%` deadlock NCCL (`+62.5%` goodput); bảo vệ quorum PDB |
| **Cloud FinOps Engineering** | `KarpenterConsolidator.cs`, `manifestExporter.ts`, A4 PDF Export | Giảm `51.15%` chi phí giờ (`-$440.88/hr`, `~$3.86M/năm`) |
| **Enterprise .NET 10 Backend** | `Program.cs`, `ForgeK8s.Api.csproj`, `90` xUnit tests, `OpenAPI 3.1` | API chuẩn hóa, zero compiler warnings, sẵn sàng container |
| **3D WebGL2, PBR & GLSL** | `ClusterScene3D.tsx`, `k8sShaders.ts`, `proceduralPbrFoundry.ts`, `livingClusterActors.ts` | Quan sát trực quan 64 GPU + 6 thực thể 3D không cần asset ngoài |
| **60 FPS Runtime Optimization** | `clientPerfTelemetryGuard.ts`, `proceduralPmrem.ts`, `vite.config.ts` | Mượt trên cả GPU lẫn SwiftShader; `0%` GPU nền khi đọc tài liệu |
| **AppSec, React 19 & QA/CI** | `ProjectDocsDrawer.tsx`, `wave9Quality.test.ts`, `ci-and-deploy.yml` | OWASP Strict CSP, 0 XSS, `208+` automated tests + Playwright QA |
