# 03 — Công Nghệ Bên Trong / Tech Stack & Architecture

> **Mục tiêu / Purpose:** Giải phẫu chi tiết ngăn xếp công nghệ, kiến trúc song song bit-exact `.NET 10 <-> TypeScript`, pipeline đồ họa 3D GLSL/PBR, chiến lược chống giật lag 60 FPS / SwiftShader và các tầng bảo mật OWASP trong **Nexus GPU RayCluster v4.0**.

---

## 1. Ngăn Xếp Công Nghệ Thực Tế (Verified Tech Stack)

Toàn bộ phiên bản dưới đây được đối chiếu trực tiếp từ `web/package.json`, `web/tsconfig.json`, `services/fabric-sim-dotnet/NexusGpuFabric.Api/NexusGpuFabric.Api.csproj`, `openapi/openapi.yaml` và `.github/workflows/ci-and-deploy.yml`:

| Tầng Kiến Trúc (Layer) | Công Nghệ & Phiên Bản (Exact Stack) | Vai Trò & Cấu Hình Trọng Tâm |
| :--- | :--- | :--- |
| **Frontend UI** | `React ^19.0.0`, `React DOM ^19.0.0` | Giao diện 3 cột bất biến, `React.lazy` + `Suspense`, `createPortal` cho modal, 0 phụ thuộc UI bên ngoài |
| **Ngôn Ngữ & Kiểm Tra Kiểu** | `TypeScript ^5.7.2` | `strict: true`, `noUnusedLocals: true`, `noUnusedParameters: true`, `target: ES2022`, `moduleResolution: bundler` |
| **3D Graphics & Shaders** | `Three.js ^0.170.0` (`@types/three ^0.170.0`) | WebGL2 ACES Filmic HDR, 5 custom GLSL shaders, procedural PBR `DataTexture` + PMREM IBL, `InstancedMesh` |
| **Bundler & Code-Splitting** | `Vite ^6.0.6`, `@vitejs/plugin-react ^4.3.4` | `base: "/nexus-gpu-raycluster/"`, `manualChunks` phân tách 6 cụm chính + lazy chunks + hook sao chép SPA `404.html` |
| **Frontend Testing** | `Vitest ^2.1.8` (runtime `v2.1.9`) | Kiểm thử vật lý mạng, topology 72 blade, Living World kinematics, parity Golden Vectors, bảo mật SAST/CSP/emoji |
| **Backend API** | `.NET 10` (`net10.0`, `Microsoft.NET.Sdk.Web`) | Minimal API 8 endpoint, `Nullable: enable`, `TreatWarningsAsErrors: true`, `AnalysisLevel: latest` |
| **Backend Testing & Contract** | `xUnit` (`NexusGpuFabric.Tests`), `OpenAPI 3.1.0` | Kiểm thử đơn vị, endpoint HTTP, và đối chiếu bit-exact với `tests/golden_vectors.json` v4.0.0 |
| **Container & CI/CD** | `Docker`, `docker-compose.yml`, `GitHub Actions` | 3 job tự động: `backend-dotnet` (`.NET 10 Release`) + `frontend-web` (`Node 22`, Vitest, Vite build) -> `deploy-pages` |

---

## 2. Kiến Trúc Mô-Đun Toàn Ngăn Xếp (Modular Full-Stack Architecture)

```text
+---------------------------------------------------------------------------------+
|  React 19 Persistent NOC War-Room (web/src/App.tsx)                             |
|  +-- Header Strip (KPIs, Auto-Drain Toggle, EN/VI, Keys, Lazy Docs Launcher)    |
|  +-- Left Rail (lazy TopologyHierarchyRail: 4 Racks / 72 Blades / 4 Optics)     |
|  +-- Center Stage (SuperPodFabric3D [NEVER unmounts] + lazy NcclFlamegraphDock) |
|  +-- Right Drawer (lazy NocInspectorDrawer: Chaos/NCCL/PolicyAB/FinOps/Export)  |
|  +-- Portal Docs Reader (lazy ProjectDocsDrawer + 4 standalone .md?raw files)   |
+---------------------------------------+-----------------------------------------+
                                        |
         +------------------------------+------------------------------+
         |                                                             |
         v                                                             v
+----------------------------------------+    +-----------------------------------+
| 3D Graphics & Living World Runtime     |    | Deterministic Physics & API Layer |
| - superpodHall3dEngine.ts (WebGL Hall) |    | - fabricEngine.ts (AllReduce/MFU) |
| - superpodActivityDirector.ts (4-Phase)|    | - clusterTopologyEngine.ts (72B)  |
| - livingSuperpodActors.ts (5 Actors)   |    | - apiClient.ts (Twin vs ?api=live)|
| - studioStageRuntime.ts (Anti-Lag GPU) |    +-----------------+-----------------+
| - proceduralPbrFoundry.ts & PMREM      |                      | Same-origin
| - superpodShaders.ts & glslShaderLib   |                      | /api/v1/* (opt-in)
+----------------------------------------+                      v
                                              +-----------------------------------+
                                              | .NET 10 Minimal API (Port 5080)   |
                                              | - Program.cs (8 REST Endpoints)   |
                                              | - FabricSimEngine.cs              |
                                              | - ClusterTopologyEngine.cs        |
                                              +-----------------+-----------------+
                                                                ^
                                                                | Bit-Exact Parity
                                              +-----------------+-----------------+
                                              | tests/golden_vectors.json v4.0.0  |
                                              | (Verified by xUnit AND Vitest)    |
                                              +-----------------------------------+
```

### Danh Sách 8 Điểm Cuối REST API (`.NET 10` `Program.cs`)
- `GET /api/v1/health` — Kiểm tra tình trạng dịch vụ và danh mục interconnect / miền NVLink hỗ trợ.
- `POST /api/v1/simulate-allreduce` — Bộ giải `Ring` vs `Double-Binary-Tree` vs `Hierarchical NVLS` và đường cong quét `8 -> 4,096 GPU`.
- `POST /api/v1/parallelism-mfu` — Phân rã độ trễ bước 4D Parallelism (`TP x PP x DP x CP`), MFU %, HBM3e và phân loại điểm nghẽn.
- `POST /api/v1/straggler-ettr` — Mô hình khuếch đại đuôi straggler và đường cong **Young-Daly ETTR** (`Async In-Memory` vs `Sync NFS`).
- `POST /api/v1/policy-ab` — So sánh định lượng A/B (`Static Barrier` vs `Auto-Failover Drain`) quy đổi ra giờ GPU và USD tiết kiệm mỗi ngày.
- `POST /api/v1/finops-frontier` — Tính chi phí `$/1M tokens`, công suất điện (`PUE`), và tập điểm **Pareto Optimal** trên 8 ứng viên kiến trúc.
- `POST /api/v1/step-replay` — Đánh giá trạng thái nhiệt, điện năng, sự cố và rollback của toàn bộ 72 blade ở bước `0..1000` theo seed LCG 32-bit.
- `POST /api/v1/export-nccl` — Sinh tập tin đã lọc an toàn: `nccl.env`, `slurm.sbatch`, `volcano.yaml`, `manifest.json` và báo cáo Markdown.

### Phân Tách Bundle Bằng Rollup (`web/vite.config.ts`)
Cấu hình `manualChunks` tách rõ các lớp thực thi để tối ưu bộ nhớ đệm trình duyệt và giữ ngân sách tải ban đầu ở mức thấp:
- `three`: Thư viện lõi Three.js và OrbitControls / Postprocessing.
- `react`: `react`, `react-dom`, `scheduler`.
- `graphics-aaa`: Toàn bộ `src/graphics/*` (shaders, PBR foundry, PMREM, stage runtime, Living World actors).
- `superpod-3d-engine`: Bộ dựng phòng máy 3D (`src/engine/superpodHall3dEngine.ts`).
- `fabric-engine`: Động cơ vật lý mạng, 4D parallelism, FinOps và 72-blade replay.
- `i18n`: Danh mục bản dịch song ngữ `EN / VI`.
- **Lazy Async Chunks:** `TopologyHierarchyRail`, `NcclFlamegraphDock`, `NocInspectorDrawer` và `ProjectDocsDrawer` (kèm 4 tệp `.md?raw` chỉ tải khi người dùng bấm mở tài liệu).

---

## 3. Động Cơ Toán Học & Vật Lý Phân Tán (Analytical Simulation Engines)

### 3.1 Bộ Giải Phân Cấp AllReduce (`fabricEngine.ts` / `FabricSimEngine.cs`)
Mô hình tách biệt lưu lượng nội miền NVLink (`D = 72` cho `NVLINK5_NVL72` `1.8 TB/s` hoặc `D = 8` cho `NVLINK4_HGX8` `900 GB/s`) khỏi lưu lượng liên miền RDMA (`K = ceil(N / D)`):
- Băng thông RDMA hiệu dụng chịu phạt nghẽn ECN/PFC mạnh hơn trên `RoCEv2` (`base + 0.65 * ecn`) so với InfiniBand (`base + 0.12 * ecn`) và giảm `22%` nếu tắt `Rail-Optimized Fat-Tree`.
- **Băng thông Bus chuẩn hóa (Canonical BusBW):** `BusBW = (2 * (N - 1) / N) * (M_GB / T_total_s)`.
- **Độ phức tạp độ trễ:** `Ring` tăng tuyến tính `O(K)`, `Double-Binary-Tree` giảm xuống `O(log2 K)`, trong khi `Hierarchical NVLS+SHARP` cộng thêm gia tốc switch NVLink (`1.18x`) và SHARP liên nút (`1.12x` trên IB).

### 3.2 Song Song Hóa 4D, Young-Daly ETTR & LCG Xác Định
- **Thời gian 1 bước huấn luyện:** `T_step = T_kernel + T_pp_bubble + T_tp_exposed + T_pp_p2p + T_dp_exposed + T_cp_exposed` với hệ số chồng lấp giao tiếp (`overlapCommEnabled`) và tăng tốc tensor `FP8` (`1.65x` đỉnh TFLOPs, nén hoạt hóa `0.55x`).
- **Chu kỳ Checkpoint tối ưu Young-Daly:** `T_opt = clamp(sqrt(2 * C_write * MTBF_cluster_min), 5, 240)` với `MTBF_cluster = max(0.25h, MTBF_gpu / N)`.
- **Đồng nhất từng bit LCG 32-bit (`seededUnitFloat`):** Sử dụng phép nhân 32-bit có dấu/không dấu khớp tuyệt đối giữa `Math.imul(...) >>> 0` trong JavaScript và kiểu `uint` trong C#, đảm bảo cả 72 blade cho ra cùng nhiệt độ tới chữ số thập phân thứ nhất trên cả trình duyệt lẫn server.

---

## 4. Pipeline Đồ Họa 3D, Custom GLSL Shaders & Procedural PBR

1. **5 Bộ Đổ Bóng GLSL Tùy Biến (`superpodShaders.ts` & `glslShaderLibrary.ts`):**
   - `SuperPodCoolantFloorGLSL`: Sàn nâng chống tĩnh điện bóng gương, rãnh làm mát cung-hồi phát sáng dưới sàn, phản xạ Fresnel dải LED trần, vầng nhiệt FLIR và vòng đẳng nhiệt động quanh 4 tủ rack.
   - `NvlinkBackplanePulseGLSL`: 18 làn xung tín hiệu hai chiều trên bo mạch lưng `NVLink 5.0` của từng tủ, tự động giảm tốc `0.25x` và nhấp nháy đỏ khi tủ phát sinh sự cố chưa cô lập.
   - `VolumetricFieldGLSL` (`streamline-ribbon`): Dải quang học thể tích chảy dọc các cung cong `QuadraticBezierCurve3` cho `Ring`, `Tree A/B`, tuyến `Hot-Spare Bypass` xanh ngọc và tuyến `Flap Alert` đỏ thẫm.
   - `VolumetricFieldGLSL` (`fresnel-barrier`): Lồng năng lượng bao vây tủ rack đang gặp sự cố hoặc đang được chọn kèm sóng xung kích bán kính mở rộng.
   - `SectionCutawayGLSL`: Mặt phẳng cắt giải phẫu vỏ hông tủ rack kèm viền phát sáng đồng `#f59e0b`.
2. **Xưởng Vật Liệu PBR Thủ Tục (`proceduralPbrFoundry.ts`) & PMREM IBL (`proceduralPmrem.ts`):**
   - Sinh 6 bộ `DataTexture` không lặp vết nối (periodic fBM + Sobel normals + roughness + metalness): `fluted-bronze`, `anodized-obsidian`, `brushed-titanium`, `copper-pcb`, `optical-breadboard`, `curtain-wall-mullion` (độ phân giải tự co giãn `512px` trên GPU phần cứng và `256px` trên SwiftShader).
   - Chiếu sáng dựa trên ảnh môi trường (IBL) tạo thủ tục: `ObsidianLabPMREM` cho `Cryo-Ops` / `Thermal-IR` và `ClinicalDaylightPMREM` nạp lười khi chuyển sang `Service-Bay`.
3. **Gộp Lệnh Vẽ Bằng `InstancedMesh`:**
   - Gộp 72 khay blade, 72 thanh LED nhiệt, 144 khớp nối ống đồng, 32 cổng quang `OSFP 800G`, 28 gói tin HDR, 16 tàu con thoi bus quang, 6 xung chuyển mạch, 34 bậc thang cáp trần và 28 lá tản nhiệt CDU để giữ số lệnh vẽ (draw calls) cực gọn.

---

## 5. Chiến Lược 60 FPS & Chống Lag SwiftShader (`StudioStageRuntime`)

| Cơ Chế Tối Ưu (Performance Strategy) | Triển Khai Thực Tế Trong Mã Nguồn |
| :--- | :--- |
| **Tự nhận diện 2 tầng GPU** | `detectRenderTier()` kiểm tra `WEBGL_debug_renderer_info`: tách `high-gpu` (`maxDpr <= 1.5`, bóng `2048`, half-res `UnrealBloomPass` chỉ cho GPU rời) và `balanced-swiftshader` (`maxDpr: 0.8`, bóng `1024`, không bloom, giãn nhịp `260ms`). |
| **0 `THREE.PointLight` trong toàn cảnh** | Chỉ dùng 1 `HemisphereLight` + 3 `DirectionalLight` (duy nhất `keyLight` đổ bóng; trên SwiftShader tắt `shadowMap.autoUpdate` và chỉ nướng lại bóng theo yêu cầu qua `invalidateShadows()`). |
| **0 `backdrop-filter` trong CSS** | Toàn bộ bề mặt kính mờ dùng nền đặc độ tương phản cao (`rgba(9..18, ...)`), tránh gây nghẽn trình tổng hợp GPU trên trình duyệt headless và laptop đồ họa tích hợp. |
| **0 cấp phát bộ nhớ trong `rAF`** | Tái sử dụng hoàn toàn `StageScratchPool` (`vec3A..D`, `mat4A..B`, `quatA`, `colorA..B`, `raycaster`) và bộ biến đệm cố định trong `livingSuperpodActors.ts`; kẹp `dt <= 0.05s`. |
| **Chống tắc hàng đợi GPU WebGL2** | `fenceSync(SYNC_GPU_COMMANDS_COMPLETE)` + kiểm tra không chặn `clientWaitSync` trước khi nộp khung mới; nhường GPU `220ms` khi cuộn trang (`wheel`/`scroll`); tự hạ `hwDprScale` nếu EMA vượt `24ms` trong 6 khung liên tiếp. |
| **Tạm dừng WebGL nền (`0% GPU`)** | Tự động dừng `rAF` khi ẩn tab (`visibilitychange` / `document.hidden`), ra khỏi khung nhìn (`IntersectionObserver` ngưỡng `0.05`), hoặc khi modal tài liệu phát sự kiện `tvt:pause-bg-webgl`. |
| **Giải phóng tài nguyên triệt để** | `DisposableRegistry.disposeAll()` + duyệt `scene.traverse()` + `renderer.renderLists.dispose()` + hủy toàn bộ event listeners khi unmount. |
| **Cập nhật FPS không kích hoạt React** | Ghi trực tiếp vào `fpsRef.current.textContent` mỗi `500ms`, triệt tiêu hoàn toàn re-render không cần thiết. |

---

## 6. Bảo Mật OWASP & Phòng Thủ Chiều Sâu (Security Architecture)

1. **Strict Content-Security-Policy (`web/index.html`):**
   ```text
   default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline';
   font-src 'self'; img-src 'self' data: blob:; connect-src 'self';
   object-src 'none'; base-uri 'self'; form-action 'self';
   ```
   Tuyệt đối không dùng `unsafe-eval`, không tải font/script từ CDN bên ngoài (`unpkg`, `jsdelivr`, `cdnjs`).
2. **Làm Sạch Dữ Liệu Xuất Production (`sanitizeClusterName`):** Lọc bỏ mọi ký tự ngoài `[A-Za-z0-9_-]`, cắt tối đa `48` ký tự và bỏ dấu gạch đầu/cuối trước khi nhúng vào `#SBATCH --job-name`, `nccl.env`, và `volcano.yaml`, ngăn chặn tuyệt đối lỗi Shell Injection và YAML Injection.
3. **Pure React JSX — 0 Nguy Cơ XSS:** Toàn bộ giao diện và trình đọc Markdown nội bộ (`ProjectDocsDrawer.tsx`) kết xuất thuần cây phần tử React JSX; kiểm thử tự động `wave9AndSecurity.test.ts` khẳng định **0 `dangerouslySetInnerHTML`**, **0 `.innerHTML`**, **0 `eval(`**, **0 `new Function(`**, **0 `document.write(`**.
4. **Header Bảo Mật API `.NET 10`:** Middleware gắn `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin` cùng chính sách CORS danh sách trắng (`FabricCors`).
