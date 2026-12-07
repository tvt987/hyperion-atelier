# 03. Công Nghệ Bên Trong / Tech Stack & Architecture — Forge K8s Scheduler v3.0

**Kiến Trúc Monorepo Bản Sao Số 1:1, Toán Học Lập Lịch GPU, Đồ Họa WebGL2 PBR/GLSL & Kỹ Thuật 60 FPS Không Lag**
**Deterministic 1:1 Monorepo Architecture, GPU Scheduling Mathematics, WebGL2 PBR/GLSL Pipeline & 60 FPS Anti-Lag Engineering**

---

## 1. Bảng Công Nghệ Chính Xác / Exact Technology Stack

Toàn bộ phiên bản thư viện được đối chiếu trực tiếp từ `web/package.json`, `services/k8s-scheduler-dotnet/ForgeK8s.Api/ForgeK8s.Api.csproj`, và `.github/workflows/ci-and-deploy.yml`:

| Tầng / Layer | Công Nghệ & Phiên Bản | Vai Trò Trong Hệ Thống |
| :--- | :--- | :--- |
| **Frontend UI** | `React ^19.0.0`, `React DOM ^19.0.0` | Giao diện Swiss Daylight Studio, `React.lazy` + `Suspense`, `createPortal` |
| **3D Graphics** | `Three.js ^0.170.0` (`OrbitControls`, WebGL2) | Sân khấu 3D Multi-AZ, 5 GLSL shader tùy biến, Procedural PBR & PMREM IBL |
| **Ngôn Ngữ FE** | `TypeScript ^5.7.2` (`strict: true`, `noUnusedLocals`, `noUnusedParameters`) | Bản sao số bộ lập lịch 100% kiểu tĩnh, zero runtime UI framework |
| **Build & Bundler** | `Vite ^6.0.6`, `@vitejs/plugin-react ^4.3.4`, `es2022` | Manual chunking (`react`, `three`, `k8s-stage`, `workbench-deep`), plugin `copy-spa-404` |
| **Kiểm Thử FE** | `Vitest ^2.1.8` (`environment: "node"`) | Kiểm thử đơn vị, golden vectors parity, kiểm toán Wave 11 & tài liệu dự án |
| **Backend API** | `.NET 10` (`net10.0`) ASP.NET Core Minimal API | 6 REST endpoints `/api/v1/*`, `TreatWarningsAsErrors=true`, `AnalysisLevel=latest` |
| **Kiểm Thử BE** | `xUnit` (`ForgeK8s.Tests`, Release build) | `90` test case xUnit kiểm chứng API integration, engine & golden vectors parity |
| **Đặc Tả & Hạ Tầng** | `OpenAPI 3.1.0` (`openapi/openapi.yaml`), `Docker Compose`, GitHub Actions | Hợp đồng API chuẩn, container `k8s-scheduler-api:5080` + `forge-web:4173`, CI/CD Pages |

---

## 2. Kiến Trúc Mô-Đun Monorepo & Bản Sao Số 1:1 / Modular Twin Architecture

```text
forge-k8s-scheduler/
├── services/k8s-scheduler-dotnet/ForgeK8s.Api/    # .NET 10 Minimal API (6 endpoints)
│   ├── Engine/KubeSchedulerEngine.cs              <== 1:1 ==>  web/src/engine/schedulerTwin.ts
│   ├── Engine/GangSchedulerEngine.cs              <== 1:1 ==>  web/src/engine/gangConsolidatorTwin.ts
│   ├── Engine/KarpenterConsolidator.cs            <== 1:1 ==>  web/src/engine/gangConsolidatorTwin.ts
│   ├── Engine/PdbDrainEvaluator.cs                <== 1:1 ==>  web/src/engine/pdbDrainTwin.ts
│   ├── Engine/K8sManifestExporter.cs              <== 1:1 ==>  web/src/engine/manifestExporter.ts
│   └── Engine/GpuClusterTemplates.cs              <== 1:1 ==>  web/src/engine/clusterPresets.ts
├── tests/golden_vectors.json                      # Shared cross-language parity oracle (v11.0.0)
├── web/src/
│   ├── App.tsx                                    # Shell + Control Rail + Lazy Stage/Workbench/Docs
│   ├── components/ClusterScene3D.tsx              # Persistent WebGL2 3D Observatory
│   ├── components/WorkbenchDeep.tsx               # Deferred (+200ms) 5-Lab Engineering Workbench
│   ├── components/ProjectDocsDrawer.tsx           # Lazy Pure-React JSX Markdown Dossier Reader
│   ├── engines/clusterActivityDirector.ts         # Deterministic 4-Phase Kinematics FSM
│   └── graphics/
│       ├── livingClusterActors.ts                 # 6 Sculpted 3D Living World Actors
│       ├── proceduralPbrFoundry.ts                # 8 Periodic Noise/Sobel PBR Stacks + DisposableRegistry
│       ├── proceduralPmrem.ts                     # ClinicalDaylightPMREM (3 Pre-baked IBL Presets)
│       ├── k8sShaders.ts                          # 5 Custom GLSL Shaders
│       └── clientPerfTelemetryGuard.ts            # RenderTier, UnifiedPerfClock, FencePacer, 5-Ray LOS
├── docs/                                          # ADR-001, ADR-002 + Mirrored 01..04 Dossier
└── web/docs/                                      # Standalone 01..04 Markdown imported via Vite ?raw
```

### Danh Mục 6 REST Endpoints (`.NET 10` `Program.cs`)

| Phương Thức | Đường Dẫn | Chức Năng & Ràng Buộc Kiểm Hợp Lệ (Validation Guards) |
| :---: | :--- | :--- |
| `GET` | `/api/v1/health` | Trả về metadata dịch vụ (`3.0.0`), 7 scheduler plugins, GPU/MIG profiles và 4 kịch bản |
| `POST` | `/api/v1/schedule-workload` | Chạy `Filter` + `Score` (`CustomPods <= 256`, `CustomNodes <= 64`) |
| `POST` | `/api/v1/consolidate-cluster` | Chạy Karpenter consolidation & Spot right-sizing (`UnderutilizedGpuThresholdPct` trong `5..99`) |
| `POST` | `/api/v1/gang-deadlock-compare` | So sánh Naive pod-by-pod vs Atomic Gang (`AvailableH100Nodes` trong `2..8`) |
| `POST` | `/api/v1/export-manifests` | Xuất 4 tài liệu YAML (`MinMember` `1..16`, `GpusPerPod` `1..8`, sanitize tên chuẩn RFC-1123) |
| `POST` | `/api/v1/evaluate-drain-pdb` | Đánh giá quorum `PodDisruptionBudget` & mô phỏng di trú Pod (bắt buộc `TargetNodeId`) |

---

## 3. Động Cơ Thuật Toán & Công Thức Toán Học / Core Scheduling Engine Math

### 3.1 Quy Trình Hai Pha `Filter -> Score` (`schedulerTwin.ts` / `KubeSchedulerEngine.cs`)
1. **Filter Pipeline (loại trừ cứng):**
   - `NodeUnschedulable`: loại node ở trạng thái `PoweredDown` hoặc `Draining`.
   - `TaintToleration`: đối chiếu mọi taint `NoSchedule` (`nvidia.com/gpu=h100|b200:NoSchedule`) với toán tử `Equal` hoặc `Exists`.
   - `NodeAffinity`: khớp kiến trúc `H100_80GB` hoặc `B200_192GB`.
   - `NodeResourcesFit`: kiểm tra đồng thời `usedCpu + podCpu <= totalCpu`, `usedRam + podRam <= totalRam`, và khe GPU/MIG trống (`findAllocatableGpuSlots` ưu tiên khe MIG đã mở có `usedSlices` lớn nhất để nén chặt).
   - `NVLinkTopologyFilter`: xác minh nhu cầu GPU liền kề không vượt sức chứa khay `totalGpus = 8`.
2. **Weighted Score Pipeline (`0..100`):**

```text
vectorUtil        = 0.20 * postCpuRatio + 0.25 * postRamRatio + 0.55 * postGpuRatio
ResourcesFit      = MostAllocated ? clamp(vectorUtil * 100, 0, 100)
                                  : clamp((1 - vectorUtil) * 100, 0, 100)
WeightedTotal     = 0.45 * ResourcesFit
                  + 0.25 * NVLinkLocalityScore
                  + 0.15 * TopologySpreadScore
                  + 0.15 * MigPackingScore
```

3. **Dung Lượng MIG Hiệu Dụng & Chỉ Số Phân Mảnh / Kẹt GPU:**
   - `Mig1g10gb`: tối đa `7` lát cắt/GPU, nhu cầu hiệu dụng `1/7` GPU mỗi Pod.
   - `Mig3g40gb`: tối đa `2` lát cắt/GPU, nhu cầu hiệu dụng `3/7` GPU mỗi Pod.
   - `FragmentationIndex = clamp(0.60 * (strandedOnPartial / occupiedCap) + 0.25 * partialNodeRatio + 0.15 * (migWaste / occupiedCap), 0, 1)`.
   - `StrandingRatio = clamp(strandedGpuCapacity / totalOccupiedGpuCapacity, 0, 1)`.
4. **Giao Dịch Gang Nguyên Tử & Kiểm Định PDB:**
   - Trước khi cấp phát một `PodGroup`, động cơ chụp bản sao sâu `states.map(cloneNodeState)` và chọn miền NVLink tối ưu (`pickBestNvLinkDomainForGang`). Bất kỳ thành viên nào không gán được sẽ khôi phục toàn bộ mảng `states` về bản chụp và phát lý do `GangAtomicRollback`.
   - Bộ đánh giá PDB (`pdbDrainTwin.ts`) tính `effectiveMin = minAvailable ?? max(0, totalReplicas - maxUnavailable)`, kiểm tra `evicting <= max(0, currentHealthy - effectiveMin)`. Nếu toàn bộ quorum đạt, gọi `rescheduleEvictedPods` đặt node mục tiêu về trạng thái `Draining` và kiểm chứng khả năng gán lại `100%` Pod sang node khác.

---

## 4. Đường Ống Đồ Họa WebGL2, Procedural PBR & 5 Custom GLSL Shaders

1. **Procedural PBR Foundry (`proceduralPbrFoundry.ts`):**
   - Sinh hoàn toàn trên CPU bằng thuật toán nhiễu tuần hoàn `fbmPeriodic`, Worley và bộ lọc pháp tuyến Sobel cho **8 họ vật liệu PBR** (tạo `>= 22` texture độc nhất, không tải file ảnh ngoài): `ArchitecturalConcrete`, `ItalianTravertine`, `BrushedTitanium`, `AnodizedObsidian`, `ChampagneGold`, `CurtainWallMullion` (có `emissiveMap`), `CopperPcb`, và `OpticalBreadboard`.
   - Mọi geometry, material, texture và render target đều đăng ký vào `DisposableRegistry` để gọi `.dispose()` triệt để khi unmount, đảm bảo `0` rò rỉ VRAM.
   - Chuẩn hóa tọa độ UV chiếu phẳng theo pháp tuyến world-space trên hình khối vát cạnh (`createRoundedBlockGeometry`, `createBeveledBlockGeometry`) để viền bên không bao giờ bị kéo giãn.
2. **Pre-Baked Multi-Preset IBL (`proceduralPmrem.ts`):**
   - Lớp `ClinicalDaylightPMREM` dựng sẵn 3 bộ ánh sáng môi trường (`daylight`, `inspection`, `twilight`) một lần duy nhất khi khởi tạo bằng `THREE.PMREMGenerator`, kèm kiểm tra dirty-check (`this.activePreset !== preset`) trước khi gán `scene.environment` giúp chuyển ánh sáng `0ms` không giật khung hình.
3. **5 Shader GLSL Tùy Biến (`k8sShaders.ts`):**
   - `NvLinkFabricPulseGLSL`: xung quang kép ngược chiều + Fresnel trên thanh bus NVLink và cung ống di trú Pod khi Drain.
   - `MigCartridgeGlassGLSL`: kính mờ vát cạnh có lưới vi mạch, đường quét tensor và hỗ trợ `USE_INSTANCING_COLOR` để tô màu từng lát cắt MIG trên một `InstancedMesh` duy nhất.
   - `TaintBarrierFieldGLSL`: lưới lục giác SDF (`hexEdge`) với sóng quét đứng, đổi từ xanh lam sang đỏ cảnh báo (`uAlertLevel = 1.0`) khi PDB chặn xả node.
   - `FragmentationHeatmapGLSL`: trường Gaussian RBF nội suy từ 8 mảng uniform (`uNodeUtil[8]`, `uNodeFrag[8]`, `uNodePower[8]`, `uNodePosXZ[8]`) kèm đường đồng mức kiến trúc trên mặt sàn.
   - `DaylightSkylightDomeGLSL`: vòm trời studio có dải trần lấy sáng tự nhiên phản chiếu đồng bộ theo `uLightMix`.
4. **Máy Trạng Thái Động Học Living World (`clusterActivityDirector.ts`):**
   - Hàm thuần khiết `stepClusterActivity` và `evaluateClusterKinematics` tính tọa độ cầu trục kép Alpha/Beta `(trolleyX, bridgeZ, hoistDrop, secondaryTrolleyX, secondaryBridgeZ)`, góc ngàm kẹp `clawOpen`, tọa độ và chiều cao bàn nâng/càng nạp khay của robot tự hành AGV `(agvX, agvZ, agvLiftHeight, agvForkExtend)`, vị trí thanh quét nhiệt `thermalScanX`, trạng thái 3 Pod chờ, xung cảnh báo sơ tán và độ sáng ấn ngọc lục bảo bằng `smoothstep` và `clampActivityDt` (`MAX_SIM_DT = 0.05s`).

---

## 5. Chiến Lược 60 FPS Anti-Lag, SwiftShader Pacing & Zero PointLights

Mọi quy tắc hiệu năng được khóa cứng bằng bài kiểm thử tự động `wave9Quality.test.ts`:

| Quy Tắc Kỹ Thuật | Triển Khai Thực Tế Trong Mã Nguồn |
| :--- | :--- |
| **0 PointLights & 0 Clearcoat** | Sân khấu chỉ dùng `1 HemisphereLight` + `2 DirectionalLight` (chỉ `keyLight` đổ bóng) + `ClinicalDaylightPMREM` IBL — triệt tiêu hoàn toàn chi phí fragment shader nặng của đèn điểm và lớp phủ clearcoat. |
| **Phân Tầng Phần Cứng / SwiftShader** | `detectRenderTier(gl)` kiểm tra chuỗi renderer (`WEBGL_debug_renderer_info`). Trên GPU thật (`high-gpu`): `maxDpr: 2.0`, `shadowMapSize: 2048`, `shadowAutoUpdate: true`. Trên phần mềm (`balanced-swiftshader`): `maxDpr: 1.0`, `shadowMapSize: 512`, `shadowAutoUpdate: false`, nhường CPU qua `setTimeout(..., 48ms)` kết hợp `WebGL2FencePacer` (`gl.fenceSync` + `clientWaitSync`). |
| **Zero Allocation & Zero `setState` Trong `rAF`** | Toàn bộ `Vector3`, `Quaternion`, `Matrix4`, `Color`, `Raycaster`, `Vector2` được cấp phát 1 lần ngoài vòng lặp. HUD FPS và Hover Callout cập nhật trực tiếp qua `ref.current.textContent` / `style.transform`. |
| **Đồng Hồ Telemetry Nhất Quán** | `UnifiedPerfClock(3, 0.22)` bỏ qua 3 khung biên dịch shader đầu tiên để tránh nhiễu EMA, tính `displayedFps` và `displayedMs` từ cùng một mẫu CPU render. |
| **Đóng Băng GPU Về 0% Khi Nhàn Rỗi** | Tự động tạm dừng vòng render qua `document.visibilitychange`, `IntersectionObserver` (`threshold: 0.05`), `preserveDrawingBuffer: false`, và sự kiện tùy biến `tvt:pause-bg-webgl` (kích hoạt mỗi khi mở ngăn **Docs & Tech**). |
| **Kiểm Toán Tầm Nhìn 5 Tia** | `evaluateHeroLineOfSight` bắn 5 tia frustum tới `Rack-02` và xuất `heroLineOfSightRatio` / `heroLineOfSightClear` lên `window.__TVT_STAGE_METRICS__`. |

---

## 6. Tối Ưu Chunk, An Toàn Bảo Mật OWASP CSP & Chống Scroll-Trap

1. **Chiến Lược Chia Gói Tải Nhanh (`vite.config.ts` & `App.tsx`):**
   - `manualChunks` tách gọn `react`, `three`, `k8s-stage`, `workbench-deep` (trì hoãn tải sau `+200ms` bằng `setWorkbenchReady(true)` để khung nhìn đầu tiên T=0 đạt ngân sách tải tối thiểu).
   - `ProjectDocsDrawer` được tách hoàn toàn qua `React.lazy(() => import("./components/ProjectDocsDrawer"))` + `<Suspense fallback={null}>` nên 4 tài liệu Markdown (`?raw`) chỉ tải về khi người dùng bấm mở nút **Docs & Tech**.
   - Cấu hình `base: "./"` cùng plugin `copy-spa-404` tự động sao chép `dist/index.html` sang `dist/404.html` cho GitHub Pages.
2. **Bảo Mật OWASP Strict CSP & Zero-XSS (`index.html`):**
   - Khóa chặt thẻ meta `Content-Security-Policy` nghiêm ngặt: `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self';`.
   - Tuyệt đối không cho phép dynamic code evaluation, không gọi CDN/font ngoài, không chèn HTML thô vào DOM (zero raw HTML injection, zero runtime script parsing). Trình đọc Markdown trong `ProjectDocsDrawer.tsx` phân tích cú pháp hoàn toàn sang cây phần tử React JSX thuần túy.
3. **Chống Giật Compositor & Chống Bẫy Cuộn:**
   - Không sử dụng bộ lọc làm mờ nền CSS nặng hay hiệu ứng làm mờ SVG/SMIL để tránh stall trình tổng hợp trên SwiftShader.
   - `html, body` dùng `overflow-x: clip`, không dùng `overscroll-behavior: contain` hay `scroll-behavior: smooth`; `OrbitControls` khóa `enableZoom = false` và chỉ phóng to khi nhấn phím bổ trợ (`Ctrl`/`Meta`/`Alt`).
