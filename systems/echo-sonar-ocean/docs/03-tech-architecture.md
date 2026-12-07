# 03. Công Nghệ Bên Trong / Tech Stack & Architecture — Echo Sonar v4.0

> **Phân Tích Kiến Trúc Mô-Đun Song Sinh, Động Cơ Vật Lý Thủy Âm, 4 Shader WebGL2, Chiến Lược 60 FPS SwiftShader & Bảo Mật OWASP**
> **Modular 1:1 Twin Architecture, Underwater Acoustics Physics Engine, 4 Custom WebGL2 Shaders, 60 FPS SwiftShader Strategy & OWASP Hardening**

---

## 1. Bảng Công Nghệ Thực Tế / Verified Technology Stack

Toàn bộ phiên bản dưới đây được đối chiếu trực tiếp từ `web/package.json`, `services/sonar-acoustics-python/requirements.txt`, `Dockerfile`, `openapi/openapi.yaml` và `.github/workflows/ci-and-deploy.yml`:

| Tầng / Layer | Công Nghệ & Phiên Bản Thực Tế / Exact Stack & Version | Vai Trò Trong Hệ Thống / System Role |
| :--- | :--- | :--- |
| **Frontend UI** | React `^19.0.0`, React DOM `^19.0.0`, TypeScript `^5.7.2` (`strict: true`) | Giao diện Persistent A3 Theater, ngăn Physics Lab và trình đọc Docs thuần JSX |
| **3D Graphics** | Three.js `^0.170.0` (`OrbitControls`, `EffectComposer`, `UnrealBloomPass`, `WebGL2`) | Sân khấu vực sâu 3D, 4 shader GLSL tùy biến, PMREM IBL và Living World Actors |
| **Build & Bundler** | Vite `^6.0.7`, `@vitejs/plugin-react ^4.3.4`, Node.js `22` (CI) | Tách chunk thủ công (`manualChunks`), tải lười `React.lazy`, nạp tài liệu `?raw` |
| **Frontend Testing** | Vitest `^2.1.8` (`vitest run`) | 102+ bài kiểm thử (đối xứng golden vector, vật lý thủy âm, Wave 9/11/18, SAST, Docs) |
| **Backend Service** | Python `3.12-slim`, FastAPI `>=0.115.0,<1.0.0`, Uvicorn `[standard] >=0.32.0` | Dịch vụ REST API thủy âm 7 endpoint (`/api/v1/*`) với container non-root `sonar` |
| **Data Validation** | Pydantic `>=2.9.0,<3.0.0`, OpenAPI `3.1.0`, PyYAML `>=6.0.0` | Hợp đồng kiểu nghiêm ngặt cho đầu vào/ra vật lý và đặc tả `openapi/openapi.yaml` |
| **Backend Testing** | Pytest `>=8.3.0`, HTTPX `>=0.27.0` (`TestClient`) | Kiểm thử bất biến vật lý và tích hợp API (`test_acoustics_api.py`, `test_golden_vectors.py`) |
| **CI/CD & Container** | Docker Compose (`docker-compose.yml`), GitHub Actions (`ci-and-deploy.yml`) | Kiểm thử song song Backend + Frontend và triển khai tự động GitHub Pages (`/echo-sonar-ocean/`) |

---

## 2. Kiến Trúc Mô-Đun Song Sinh 1:1 / Modular 1:1 Twin Architecture

```text
echo-sonar-ocean/
├── services/sonar-acoustics-python/      # Backend FastAPI Python 3.12 (port 8000)
│   └── app/
│       ├── main.py                       # 7 REST endpoints (/api/v1/*) + CORS whitelist
│       ├── models.py                     # Pydantic v2 request/response contracts
│       └── engine.py                     # Mackenzie, Munk, Snell RK4, Thorp, MBES, GeoTIFF
├── tests/golden_vectors.json             # Bộ vector chuẩn kiểm chứng đối xứng FE <-> BE
├── openapi/openapi.yaml                  # Đặc tả OpenAPI 3.1.0 chuẩn hóa 7 endpoint
├── docs/                                 # 01..04 Dossier + ADR-001 & ADR-002
└── web/                                  # Frontend Vite 6 + React 19 + Three.js
    ├── index.html                        # OWASP Strict CSP (0 unsafe-eval)
    ├── vite.config.ts                    # base: "/echo-sonar-ocean/" + manualChunks
    ├── docs/                             # 4 tài liệu Markdown nguồn (mirror 1:1 với /docs/)
    └── src/
        ├── App.tsx                       # Persistent A3 Shell (lazy 3D, Workbench, Docs)
        ├── engine/
        │   ├── apiClient.ts              # Zero-Error Dual Mode (DETERMINISTIC_TWIN | LIVE_API)
        │   ├── sonarAcoustics.ts         # Bản sao TypeScript 1:1 khớp từng công thức Python
        │   ├── abyssalSceneEngine.ts     # Bộ điều khiển cảnh 3D, địa hình, AUV, raycast, camera
        │   └── abyssalActivityDirector.ts# Bộ đạo diễn 4 pha (zero-alloc, dt <= 0.05s)
        ├── graphics/
        │   ├── studioStageRuntime.ts     # Runtime 2 tầng GPU/SwiftShader, fenceSync, telemetry
        │   ├── abyssalSonarShaders.ts    # 4 WebGL2 GLSL custom shaders (ACES Filmic)
        │   ├── livingAbyssalActors.ts    # Benthic Lander, Wingman AUV, Manta, Giant Squid, 24 Lanternfish
        │   ├── proceduralPbrFoundry.ts   # Tạo map PBR 256x256 + DisposableRegistry
        │   ├── proceduralPmrem.ts        # ObsidianLabPMREM IBL (cache 0 ms rebuild)
        │   └── spatialToolsOverlay.ts    # HoverCalloutManager chiếu thẻ 3D -> 2D
        └── components/
            ├── BathymetryCanvas3D.tsx    # Mount WebGL bền vững + fallback SVG 2D
            ├── AcousticsWorkbenchDrawer.tsx # Ngăn phân tích 4 tab (lazy chunk workbench-deep)
            └── ProjectDocsDrawer.tsx     # Trình đọc tài liệu 4 tab thuần JSX (lazy chunk)
```

### Tách Gói Thủ Công & Tải Lười (`web/vite.config.ts`)
Cấu hình `manualChunks` chuẩn hóa đường dẫn Windows/POSIX (`id.replace(/\\/g, "/")`) giữ gói tải ban đầu T=0 gọn nhẹ dưới giới hạn `chunkSizeWarningLimit: 650`:
- `react-vendor`: `react`, `react-dom`, `scheduler`
- `three`: `node_modules/three`
- `graphics-aaa`: `/src/graphics/`, `/src/engine/abyssalSceneEngine`, `/src/components/BathymetryCanvas3D`
- `workbench-deep`: `/src/components/AcousticsWorkbenchDrawer` (chỉ tải khi người dùng mở ngăn Physics Lab)
- Lazy chunk tự động cho `ProjectDocsDrawer` cùng 4 file Markdown `?raw` (chỉ tải khi bấm nút `Docs & Tech`).

### Hợp Đồng 7 REST API Endpoints (`services/sonar-acoustics-python/app/main.py`)
| Phương Thức | Đường Dẫn | Chức Năng |
| :--- | :--- | :--- |
| `GET` | `/api/v1/health` | Trạng thái dịch vụ `4.0.0`, danh sách 7 mô hình vật lý & 7 endpoint |
| `POST` | `/api/v1/sound-speed` | Tính hồ sơ vận tốc âm Mackenzie (1981) `c(z)`, trục SOFAR & độ sâu tới hạn |
| `POST` | `/api/v1/munk-benchmark` | So sánh hồ sơ Mackenzie của từng lưu vực với đường chuẩn Munk (1974) (`rmsDeltaMs`) |
| `POST` | `/api/v1/trace-rays` | Dò chùm tia Snell RK4, thống kê tỷ lệ bẫy SOFAR, sai lệch Snell & vùng bóng âm |
| `POST` | `/api/v1/beacon-eval` | Đánh giá phao đích (`SOFAR_DUCT_HIT` / `DIRECT_OR_BOUNCE_HIT` / `ACOUSTIC_SHADOW_ZONE`) |
| `POST` | `/api/v1/auv-swath` | Tính ngân sách sonar chủ động Urick/Thorp (`12-400 kHz`) và hình học 33 tia AUV |
| `POST` | `/api/v1/export-bathymetry` | Xuất metadata GeoTIFF (`EPSG:4326`), ma trận độ sâu, tuyến lawnmower & xem trước XYZ |

---

## 3. Động Cơ Vật Lý Thủy Âm & 4 Shader WebGL2 / Physics & WebGL2 Shader Engines

### Các Phương Trình Vật Lý Cốt Lõi (`sonarAcoustics.ts` & `engine.py`)
1. **Mackenzie (1981) 9 Số Hạng:**
   ```text
   c(T, S, z) = 1448.96 + 4.591*T - 5.304e-2*T^2 + 2.374e-4*T^3
              + 1.340*(S - 35) + 1.630e-2*z + 1.675e-7*z^2
              - 1.025e-2*T*(S - 35) - 7.139e-13*T*z^3
   ```
   Kết hợp hồ sơ nhiệt lớp xáo trộn trơn `C^1` (`TRANSITION_WIDTH_M = 35.0 m`) và chuẩn **Munk (1974)** `c(z) = c_axis * (1 + eps * (eta + exp(-eta) - 1))` với `c_axis = 1500 m/s`, `z_axis = 1300 m`, `B = 1300 m`, `eps = 0.00737`.
2. **Hệ Phương Trình Vi Phân Eikonal Không Kỳ Dị (Snell RK4):**
   ```text
   dr/ds = cos(theta),   dz/ds = sin(theta),   dtheta/ds = -(cos(theta) / c(z)) * (dc/dz)
   ```
   Tích phân Runge-Kutta bậc 4 theo độ dài cung (`ds = 100 m`, sai phân trung tâm `h = 0.5 m`), giám sát bất biến Snell `p = cos(theta)/c(z)` trên từng bước không phản xạ.
3. **Hấp Thụ Thorp (1967), Nhiễu Nền Wenz & Phương Trình Urick:**
   ```text
   alpha(f) = 0.11*f^2/(1 + f^2) + 44*f^2/(4100 + f^2) + 2.75e-4*f^2 + 0.003   [dB/km]
   SE       = SL - 2*TL(r, f) + TS - (NL - DI) - DT
   ```
   Tầm phát hiện tối đa `maxDetectionRangeM` được giải bằng thuật toán chia đôi (bisection) 60 vòng lặp trên đoạn `[1 m, 50.000 m]`.

### 4 Shader GLSL WebGL2 Tùy Biến (`src/graphics/abyssalSonarShaders.ts`)
Cả 4 shader đều gắn định danh đo đạc `userData.tvtCustomShader` và kết thúc chuẩn màu HDR `#include <tonemapping_fragment>` + `#include <colorspace_fragment>`:

1. **`BathymetrySonarGLSL`:** Đọc `DataTexture 512x512` (nướng 1 lần duy nhất khi đổi địa hình với `R=elevNorm`, `G=slope`, `B=basaltFracture`, `A=sulfideWeight`), **không dùng nhiễu đa tầng trong fragment shader**. Thực hiện suy hao quang phổ Beer-Lambert, khe nứt magma quanh 3 ống khói đen, sơn dải quét MBES 128 tia theo vị trí AUV, tán xạ ngược Kongsberg, đường đồng mức NOAA khử răng cưa bằng `fwidth()` và vòng khóa phao ôm sát đáy biển.
2. **`HydrothermalPlumeGLSL`:** Biến dạng đỉnh theo sóng nhiệt đối lưu và dòng chảy đáy sâu, cắt mây bằng đúng **2 octave `fbm2`** kèm hòa tan biên Fresnel (`abs(dot(N, V))^1.65`) loại bỏ hoàn toàn cạnh trụ cứng.
3. **`WaterFresnelGLSL` (`createPelagicSurfaceMaterial`):** Mặt trần đại dương nhìn từ dưới đáy lên với biên phản xạ toàn phần **Snell's Window**, gợn sóng và vệt sóng đuôi tàu nghiên cứu R/V Falkor.
4. **`VolumetricFieldGLSL:mbes-swath` (`createSonarSwathFanMaterial`):** Màng quạt đa tia hòa trộn cộng tính (`AdditiveBlending`) với xung sóng ping chạy dọc tia và chuyển sắc theo tần số `12-400 kHz`.

---

## 4. Chiến Lược 60 FPS, Chống Lag SwiftShader & Bảo Mật OWASP / 60 FPS Strategy & OWASP Security

### Kiến Trúc Chống Nghẽn GPU & SwiftShader (`StudioStageRuntime` trong `studioStageRuntime.ts` & `abyssalSceneEngine.ts`)
- **Tuyệt đối 0 `THREE.PointLight`, 0 `clearcoat`, 0 `backdrop-filter`:** Hệ chiếu sáng chỉ dùng 1 `HemisphereLight`, 2 `DirectionalLight` (Key + Rim), môi trường IBL `ObsidianLabPMREM` lưu đệm sẵn và vật liệu phát sáng emissive/basic. Quy tắc này được khóa cứng bằng kiểm thử tự động trong `wave11Craft.test.ts` và `wave18LivingWorld.test.ts`.
- **Trần Đa Giác & Gộp Lệnh Vẽ (Instancing):** Lưới địa hình khóa cứng `SEAFLOOR_GRID_SEGMENTS = 112` (`25.088` tam giác); 92 tảng đá bazan, 85 cụm sulfide, 220 hạt tuyết biển, 24 xung SOFAR và 18 cá đèn lồng đều gộp bằng `InstancedMesh`; toàn bộ 15 tia SOFAR vẽ trong 1 lệnh `LineSegments` duy nhất.
- **Tự Động Nhận Diện 2 Tầng GPU (`detectRenderTier`):**
  - **`balanced-swiftshader` (Playwright / GPU phần mềm):** Khóa `maxDpr = 1.0`, bản đồ bóng `512px` dùng `THREE.PCFShadowMap`, tắt `shadowMap.autoUpdate` (chỉ nướng lại qua `invalidateShadows()` khi đổi địa hình), tắt hậu kỳ bloom, giãn nhịp khung hình `220 ms` bằng `setTimeout` để nhường luồng `BeginMainFrame` cho Chromium và dùng hàng rào `WebGL2 fenceSync` chống dồn hàng đợi lệnh GPU.
  - **`high-gpu` (GPU phần cứng):** Bản đồ bóng `2048px` `PCFSoftShadowMap`, bloom chọn lọc độ phân giải nửa (`0.5x`, tự tắt trên iGPU tích hợp) và van giảm cấp tự động (`stepDownHardwareQuality`) nếu thời gian khung hình vượt `24 ms` trong 6 khung liên tiếp.
- **Vòng Lặp Không Cấp Phát Bộ Nhớ (Zero-GC rAF):** Mọi vector/ma trận tạm nằm trong `StageScratchPool`, `LivingAbyssalKinematics` là đối tượng cấp phát sẵn một lần duy nhất, kẹp `dt <= 0.05s` (`clampDeltaTime`) tránh nhảy khung khi chuyển tab.
- **Tạm Dừng Tự Động 0% GPU & Giải Phóng Triệt Để:** Tự động dừng vòng lặp `requestAnimationFrame` khi `document.hidden` (`visibilitychange`), khi canvas ra khỏi khung nhìn (`IntersectionObserver` ngưỡng `0.05`), khi cuộn trang nhanh và đặc biệt khi nhận sự kiện `tvt:pause-bg-webgl` (khi mở hộp thoại Docs). Khi hủy, `DisposableRegistry`, `livingWorld.dispose()` và `runtime.dispose()` giải phóng toàn bộ bộ đệm GPU.

### Bảo Mật OWASP Strict CSP & SAST
- **Content-Security-Policy (`web/index.html`):**
  ```text
  default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline';
  font-src 'self' data:; img-src 'self' data: blob:; connect-src 'self';
  object-src 'none'; base-uri 'self'; form-action 'self';
  ```
- **0 Lỗ Hổng Tiêm Mã DOM (Zero SAST Sinks):** Kiểm thử `sonarAcoustics.test.ts` quét toàn bộ mã nguồn đảm bảo 0 sink tiêm HTML trực tiếp, 0 `eval`, 0 `new Function`, 0 `document.write`; ngay cả trình đọc Markdown `ProjectDocsDrawer.tsx` cũng phân tích và dựng 100% bằng phần tử React JSX thuần túy.
- **Zero-Fetch T=0 & Container An Toàn:** `apiClient.ts` không bao giờ gọi mù `localhost:8000` khi chạy bản tĩnh; Docker backend chạy dưới tài khoản hệ thống không quyền root (`USER sonar`) kèm `HEALTHCHECK` tới `/api/v1/health`.
