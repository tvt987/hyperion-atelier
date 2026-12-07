# 03. Công Nghệ Bên Trong / Tech Stack & Architecture — Aurora Fusion v4.0

> **Kiến trúc kỹ thuật chi tiết của monorepo Aurora Fusion: Ngăn xếp công nghệ chính xác, hệ thống tính toán WebGPU 50K MHD + WebGL2 Fallback, 5 Custom GLSL Shaders, chiến lược chống giật 60 FPS SwiftShader và chuẩn bảo mật OWASP CSP.**

---

## 1. Ngăn Xếp Công Nghệ Chính Xác / Verified Technology Stack

Tất cả phiên bản dưới đây được trích xuất trực tiếp từ `web/package.json`, `services/tokamak-physics-python/requirements.txt`, `docker-compose.yml` và `.github/workflows/ci-and-deploy.yml`:

| Tầng Hệ Thống / Layer | Công Nghệ & Phiên Bản / Technology & Version | Vai Trò Trong Hệ Thống / System Role |
| :--- | :--- | :--- |
| **Frontend Runtime** | `React ^19.0.0`, `React DOM ^19.0.0`, `TypeScript ^5.7.2` (`ES2022`, `strict: true`) | Giao diện phòng điều khiển song ngữ EN/VI, quản lý trạng thái tất định, pure JSX rendering. |
| **3D Graphics & Compute** | `Three.js ^0.170.0`, WebGL2 + WebGPU WGSL (`TOKAMAK_MHD_WGSL`) | Dựng cảnh 3D Cadarache Bioshield Hall, 5 custom GLSL shaders, InstancedMesh, PMREM IBL, 50K MHD compute. |
| **Build & Bundler** | `Vite ^6.0.7`, `@vitejs/plugin-react ^4.3.4`, `base: "./"`, Rollup `manualChunks` | Tách 4+ chunk theo nhu cầu (`react`, `three`, `graphics-aaa`, `workbench-deep`, lazy `ProjectDocsDrawer`). |
| **Frontend Testing** | `Vitest ^2.1.8` (runtime `2.1.9`), `Node.js 22` | Kiểm thử đơn vị vật lý, parity `golden_vectors.json`, hợp đồng WGSL, Living World & Wave 9 anti-lag. |
| **Backend API Service** | `Python 3.12`, `FastAPI 0.115.6`, `Pydantic 2.10.4`, `Uvicorn[standard] 0.34.0` | 5 REST endpoint vật lý (`/api/v1/health`, `simulate-plasma`, `lawson-sweep`, `mitigate-disruption`, `export-imas`). |
| **Backend Testing & Spec** | `Pytest 8.3.4`, `HTTPX 0.28.1`, `PyYAML 6.0.2`, `OpenAPI 3.1.0` (`openapi/openapi.yaml`) | `101` bài kiểm thử pytest (unit + FastAPI `TestClient` + golden vectors + SplitMix32 parity). |
| **Container & CI/CD** | `Docker Compose`, `GitHub Actions` (`ci-and-deploy.yml`), `GitHub Pages` | Chạy song song `tokamak-physics-api:8057` (có healthcheck) + `aurora-fusion-web:5157`; tự động test & deploy Pages. |

---

## 2. Sơ Đồ Kiến Trúc Mô-đun / Modular Monorepo Architecture

```text
aurora-fusion-tokamak/
|-- services/tokamak-physics-python/     # Python 3.12 FastAPI Reference Physics Twin
|   `-- app/
|       |-- main.py                      # 5 FastAPI REST routes + CORS
|       |-- models.py                    # Pydantic v2 strict bounds validation
|       |-- physics.py                   # Bosch-Hale, Lawson, IPB98(y,2), MHD, IMAS SHA-256
|       `-- splitmix32.py                # Cross-runtime deterministic 32-bit PRNG
|-- tests/golden_vectors.json            # Shared bit-exact Python === TypeScript parity contract
|-- openapi/openapi.yaml                 # OpenAPI 3.1.0 REST schema
|-- docs/                                # ADRs + 4 Standalone Engineering Dossier Docs
`-- web/
    |-- index.html                       # Strict OWASP CSP meta tag
    |-- vite.config.ts                   # manualChunks code-splitting configuration
    `-- src/
        |-- App.tsx                      # Single-stage Control Room + lazy 3D/Workbench/Docs
        |-- engine/
        |   |-- tokamakPhysics.ts        # 1:1 TypeScript physics twin (20-shell + IMAS)
        |   |-- tokamakComputeBridge.ts  # Dual-tier WebGPU 50K WGSL + WebGL2 Float32 fallback
        |   |-- wgslContractValidator.ts # Static WGSL alignment, binding & safety validator
        |   `-- splitmix32.ts            # Exact 32-bit PRNG parity with Python
        |-- engines/
        |   `-- tokamakActivityDirector.ts # 4-phase choreography FSM (clamped dt <= 0.05s)
        |-- graphics/
        |   |-- studioStageRuntime.ts    # Tiered 60 FPS / SwiftShader anti-lag rAF engine
        |   |-- tokamakShaders.ts        # 5 custom GLSL shaders (Plasma, Divertor, Field, Poche, Dome)
        |   |-- proceduralPbrFoundry.ts  # Periodic fBM procedural PBR texture generator + Registry
        |   |-- proceduralPmrem.ts       # Baked ObsidianLabPMREM studio IBL environment
        |   |-- livingTokamakActors.ts   # ITER RH Boom, D-T Pellet Injector, MGI Emitter, NBI, Drone, Crown
        |   `-- spatialToolsOverlay.ts   # World-to-screen 3D hover callout projection
        `-- components/
            |-- TokamakScene3D.tsx       # Lazy 3D Cadarache Tokamak stage + raycasting
            |-- DeepWorkbench.tsx        # Below-the-fold lazy analytics workbench (4 tabs)
            `-- ProjectDocsDrawer.tsx    # Lazy pure-JSX Markdown dossier reader (tvt:pause-bg-webgl)
```

---

## 3. Nhân Tính Toán WebGPU 50K MHD & Tương Đương Vật Lý / Physics & Compute Engines

### 3.1 Tính Toán Song Song WebGPU WGSL (`tokamakComputeBridge.ts`)
Hệ thống triển khai mô hình tính toán hai tầng không làm đóng băng khung hình khởi tạo (`0 ms T=0 stall`):

- **Tầng Phần Cứng WebGPU (`TokamakWebGpuComputeRunner`):** Biên dịch shader `TOKAMAK_MHD_WGSL` với `@compute @workgroup_size(128)` (`391` workgroups cho tối đa **`50,000` hạt plasma MHD**). Hai bộ đệm ping-pong `GPUBuffer` (`srcParticles`, `dstParticles`, stride 32 byte: `pos: vec4<f32>`, `vel: vec4<f32>`) và uniform `TokamakUniforms` căn chỉnh đúng 32 byte bội số 16 (`dt`, `majorRadiusR0`, `minorRadiusA`, `safetyFactorQ`, `toroidalOmega`, `radialConfinement`, `particleCount`, `pad0`).
- **Xác Thực Hợp Đồng WGSL Tĩnh (`wgslContractValidator.ts`):** Phân tích cấu trúc WGSL ngay trong CI để chặn mọi bẫy căn chỉnh `vec3<f32>`, kiểu `f64` không hợp lệ, kích thước workgroup sai chuẩn, dấu ngoặc không cân bằng, cũng như kiểm tra chống tràn số `NaN` / `-1` (ngăn lỗi wrap-around thành `4294967295` trên `u32`).
- **Tầng Dự Phòng WebGL2 / SwiftShader Không Cấp Phát (`stepTokamakParticlesInPlace`):** Thực thi cùng phương trình `Math.fround` tại chỗ trên một `Float32Array` duy nhất (`2,400` hạt trên WebGL2 phần cứng, `320` hạt trên `balanced-swiftshader`) đạt sai số **`0 ULP`** so với hàm tham chiếu vô hướng `stepTokamakParticleCpu`.

### 3.2 Bộ 5 Custom GLSL Shaders & Xưởng Vật Liệu PBR Thủ Tục
1. **`TokamakMhdPlasmaGLSL`:** Biến dạng đỉnh trực tiếp theo góc xuyến `aPhi` và góc poloidal `aTheta` cho mode xoắn `m/n = 2/1` + `3/2`, gợn sóng ballooning ELM phía ngoài, sợi từ thông xoắn đúng hệ số `q95`, và sóng dập tắt bức xạ Neon MGI. Khi chạy trên software rasterizer (`SW_FAST_TIER`), shader tự rút gọn bậc điều hòa đơn không dùng `pow()` để giảm tải fragment shader.
2. **`TungstenDivertorThermalGLSL`:** Vẽ lưới gạch Vonfram gia công cơ khí trên `54` khối cassette `InstancedMesh` với 2 dải nhiệt Gaussian X-point đổi từ cam nóng sang đỏ rực khi `q_div > 10 MW/m^2` và chuyển xanh ngọc khi kích hoạt bức xạ MGI.
3. **`VolumetricFieldGLSL`:** Hai chế độ `beam` (luồng hạt 1 MeV NBI và tia khí lạnh Neon MGI) và `separatrix` (lồng từ thông Fresnel xung quanh plasma).
4. **`CryostatPocheCutawayGLSL`:** Tạo mặt cắt kỹ thuật gạch chéo CAD 45 độ đặc khối cho vỏ Cryostat 270 độ và hai nắp đầu buồng chân không mà **tuyệt đối không sử dụng WebGL `clippingPlanes`** (tránh biên giấy rỗng và chi phí loại bỏ mảnh).
5. **`BioshieldHallDomeGLSL`:** Mái vòm hầm bê tông Cadarache với vành đèn trần và phản xạ xích đạo (xóa bỏ hoàn toàn khoảng không đen đặc).
6. **Procedural PBR Foundry + Baked PMREM (`proceduralPbrFoundry.ts`, `proceduralPmrem.ts`):** Tổng hợp 7 bộ texture PBR tuần hoàn (`map`, `normalMap`, `roughnessMap`, `metalnessMap`, `emissiveMap`) bằng nhiễu fBM tuần hoàn ở kích thước `256x256` kèm môi trường phản chiếu `ObsidianLabPMREM` nướng sẵn một lần và theo dõi thu hồi bộ nhớ GPU qua `DisposableRegistry`.

---

## 4. Chiến Lược 60 FPS & Chống Lag SwiftShader / Anti-Lag Performance Architecture

Toàn bộ vòng đời đồ họa được kiểm soát chặt chẽ bởi `StudioStageRuntime` (`web/src/graphics/studioStageRuntime.ts`):

- **0 `THREE.PointLight` Trên Toàn Cảnh:** Ánh sáng sử dụng đúng 1 `HemisphereLight` + 3 `DirectionalLight` (chỉ 1 nguồn đổ bóng chính `keyLight`) kết hợp `ObsidianLabPMREM` IBL và vật liệu phát xạ emissive, giúp giảm mạnh chi phí tô bóng đa nguồn sáng.
- **0 `backdrop-filter` Trong Toàn Bộ CSS:** Mọi thẻ nổi 3D, HUD đáy, hộp thoại phím tắt và cửa sổ `ProjectDocsDrawer` đều dùng nền đặc độ tương phản cao (`>= 7:1`), triệt tiêu hoàn toàn hiện tượng giật compositor khi phủ lên WebGL canvas.
- **Nhận Diện Tầng GPU & Chống Nghẽn Hàng Đợi SwiftShader:**
  - `preserveDrawingBuffer: false`, `shadowMap.autoUpdate = false` (chỉ đặt `shadowMap.needsUpdate = true` qua `invalidateShadows()` khi trạng thái thực sự đổi).
  - Trên `balanced-swiftshader`: giới hạn `DPR = 1.0`, bản đồ bóng `512x512` (`PCFShadowMap`), dùng **non-blocking WebGL2 `fenceSync` + `clientWaitSync(0)`** có thời hạn 180 ms để không bao giờ xếp chồng khung hình vào hàng đợi trình duyệt, cùng khoảng nghỉ `130 ms` qua `setTimeout` giữ luồng UI phản hồi tức thì.
  - Trên GPU tích hợp (`high-gpu`): tự động theo dõi chuỗi khung hình chậm (`hwSlowStreak >= 6`) và hạ thang `hwDprScale` mượt (`1.0 -> 0.85 -> 0.72`).
- **Tạm Dừng GPU Thông Minh (`0%` GPU Khi Không Nhìn Hoặc Khi Đọc Tài Liệu):**
  - Tự động tạm dừng `rAF` qua `visibilitychange` (`document.hidden`), `IntersectionObserver({ threshold: 0.05 })`, nhường băng thông compositor `240 ms` khi người dùng cuộn trang (`scrollingUntilMs`), và lắng nghe sự kiện **`tvt:pause-bg-webgl`**. Khi `ProjectDocsDrawer` mở, sự kiện `{ detail: { paused: true } }` lập tức đóng băng vòng lặp WebGL phía sau và khôi phục ngay khi đóng.
- **Không Cấp Phát Bộ Nhớ Trong `rAF` & Nội Suy Độc Lập Tốc Độ Khung Hình:** Sử dụng `StageScratchPool` cấp phát sẵn, giảm chấn mũ `1 - Math.exp(-speed * dt)` với `dt <= 0.05 s`, cập nhật thẻ nổi 3D qua DOM ref trực tiếp (0 React `setState` trong `rAF`), và đo FPS theo đồng hồ thống nhất Rule 14 (`deriveRule14Fps`).
- **Chiến Lược Tách Gói (Code Splitting):** `TokamakScene3D`, `DeepWorkbench` (chỉ kích hoạt qua `IntersectionObserver` khi cuộn tới hoặc bấm `Deep Lab`), và `ProjectDocsDrawer` (chỉ tải khi bấm `Docs & Tech`) đều bọc trong `React.lazy` + `Suspense`, bảo toàn gói tải ban đầu T=0 gọn nhẹ.

---

## 5. Bảo Mật OWASP & Kiểm Soát Tĩnh / OWASP Security & Static Quality Gates

- **Strict OWASP Content Security Policy (`web/index.html`):**
  ```text
  default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline';
  img-src 'self' data: blob:; font-src 'self'; connect-src 'self';
  object-src 'none'; base-uri 'self'; form-action 'self';
  ```
  Không cho phép `unsafe-eval`, không nạp script bên ngoài, không dùng `object`/`embed`.
- **Zero-SAST & Pure React JSX Rendering:** Toàn bộ giao diện — bao gồm bộ phân tích Markdown tích hợp trong `ProjectDocsDrawer.tsx` — sinh cây phần tử React JSX thuần túy (lọc chặt URL chỉ chấp nhận `http://` hoặc `https://`), tuyệt đối không sử dụng các sink chèn HTML thô hay thực thi mã động.
- **Cổng Kiểm Định Tự Động Trong CI:** Mỗi lần chạy `npm test` đều quét toàn bộ mã nguồn `.ts`, `.tsx`, `.css`, `index.html` và 4 tệp tài liệu `.md` để đảm bảo 0 SAST sinks, 0 UI emojis/dingbats và 100% tương đương toán học với backend Python.
