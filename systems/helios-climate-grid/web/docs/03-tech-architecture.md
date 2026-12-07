# 03 - Công Nghệ Bên Trong / Tech Stack & Architecture

Tài liệu này mô tả chi tiết cấu trúc kỹ thuật, phiên bản thư viện chính xác từ mã nguồn, các bộ giải toán-vật lý song ngữ 1:1, pipeline đồ họa Three.js/GLSL tối ưu 60 FPS trên cả phần cứng lẫn SwiftShader và các lớp bảo mật OWASP CSP của **Helios Climate Grid**.

---

## 1. Ngăn Xếp Công Nghệ Chính Xác / Exact Tech Stack

### 1.1 Frontend Observatory (`web/package.json`)
| Thành Phần / Component | Phiên Bản Khóa | Vai Trò Kiến Trúc |
| :--- | :--- | :--- |
| **React & React DOM** | `^19.0.0` | Giao diện phản hồi đồng thời với `useDeferredValue`, `startTransition`, `React.lazy`, `createPortal`. |
| **Three.js** | `^0.170.0` | Động cơ dựng hình WebGL, `InstancedMesh`, `ShaderMaterial`, `PMREMGenerator`, `DataTexture`. |
| **TypeScript** | `^5.7.2` | Kiểu tĩnh nghiêm ngặt (`strict: true`, `noUnusedLocals`, `noUnusedParameters`, `noFallthroughCasesInSwitch`). |
| **Vite & `@vitejs/plugin-react`** | `^6.0.3` / `^4.3.4` | Đóng gói ES2020 không sourcemap production, chia chunk thủ công (`manualChunks`) và nạp raw Markdown (`?raw`). |
| **Vitest** | `^2.1.8` | Kiểm thử đơn vị vật lý, đối chiếu Golden Vectors, kiểm thử máy trạng thái và kiểm toán tĩnh mã nguồn. |

### 1.2 Backend Physics API (`services/climate-grid-python/requirements.txt`)
| Thành Phần / Component | Phiên Bản Khóa | Vai Trò Kiến Trúc |
| :--- | :--- | :--- |
| **Python Runtime** | `3.12-slim` | Hình ảnh Docker nhẹ không ghi bytecode (`PYTHONDONTWRITEBYTECODE=1`), tích hợp `HEALTHCHECK`. |
| **FastAPI** | `0.115.6` | REST API chuẩn OpenAPI 3.1.0 gồm 5 endpoint `/api/v1/*` kèm CORS whitelist rõ ràng. |
| **Pydantic v2** | `2.10.4` | Xác thực biên vật lý cho request/response (`AtmosphereRequest`, `WakeArrayRequest`, `GridBalanceRequest`, `ExportForecastRequest`). |
| **Uvicorn `[standard]`** | `0.34.0` | Máy chủ ASGI hiệu năng cao chạy tại cổng `8000`. |
| **Pytest & HTTPX** | `8.3.4` / `0.28.1` | Kiểm thử tích hợp API, đối chiếu Golden Vectors Python-TypeScript và kiểm chứng hợp đồng OpenAPI (`pyyaml 6.0.2`). |

---

## 2. Kiến Trúc Monorepo Mô-Đun / Modular Monorepo Architecture

```text
helios-climate-grid/
|-- openapi/openapi.yaml                  # Đặc tả OpenAPI 3.1.0 (5 REST endpoints)
|-- tests/golden_vectors.json             # Bộ véc-tơ vàng khóa độ khớp Python <-> TypeScript
|-- docker-compose.yml                    # Điều phối dịch vụ FastAPI kèm healthcheck 30s
|-- docs/                                 # ADR-001, ADR-002 + 4 tài liệu kỹ thuật gốc
|-- services/climate-grid-python/
|   |-- app/main.py                       # 5 endpoint: /health, /simulate-atmosphere,
|   |                                     # /wake-array, /balance-grid, /export-forecast
|   |-- app/models.py                     # Schema Pydantic v2 ràng buộc miền vật lý
|   |-- app/physics.py                    # Bộ giải vật lý chuẩn tham chiếu (Python)
|   `-- tests/                            # Bộ test Pytest xác thực vật lý & API
`-- web/
    |-- index.html                        # Strict OWASP CSP meta & app bootstrap
    |-- vite.config.ts                    # Chia chunk thủ công (vendor-react, vendor-three,
    |                                     # graphics-aaa, workbench-deep) + cấu hình Vitest
    |-- docs/                             # 4 tài liệu .md nhúng trực tiếp qua Vite ?raw
    `-- src/
        |-- App.tsx                       # Đài chỉ huy A3, state phân tách, lazy mounts
        |-- engine/
        |   |-- climatePhysics.ts         # Bản sao vật lý 1:1 khớp tuyệt đối physics.py
        |   |-- apiClient.ts              # Zero-Error client (mặc định Deterministic Twin)
        |   `-- deterministicReplayCodec.ts # Codec ?replay= SplitMix32 + FNV-1a + SHA-256
        |-- engines/
        |   |-- heliosSceneEngine.ts      # Cảnh 3D đa tỷ lệ ISS + Biển Bắc + Raycast Picking
        |   `-- climateActivityDirector.ts # Máy trạng thái 4 pha Thế Giới Sống (Wave 18)
        |-- graphics/
        |   |-- studioStageRuntime.ts     # Runtime v2 thích ứng GPU/SwiftShader & HUD timing
        |   |-- planetaryShaders.ts       # DataTexture Trái Đất + 6 custom GLSL shaders
        |   |-- glslShaderLibrary.ts      # WaterFresnel, AtmosphericSky, VolumetricField
        |   |-- proceduralPbrFoundry.ts   # PBR 256x256 procedural + DisposableRegistry
        |   |-- proceduralPmrem.ts        # SkyDiurnalPMREM 4-keyframe IBL cache
        |   |-- livingClimateActors.ts    # H145, Cẩu HVDC, HAPI, LiDAR, Tàu DP2 SOV, 36 xung HVDC
        |   `-- spatialToolsOverlay.ts    # HoverCalloutManager chống chồng lấn thẻ nổi
        `-- components/
            |-- HeliosClimateStage3D.tsx  # Wrapper React giữ WebGL sống liên tục (0 unmount)
            |-- AnalyticsDrawer.tsx       # Ngăn 4 tab phân tích + xuất NetCDF/GeoJSON/Print
            |-- ForecastCharts.tsx        # 3 biểu đồ SVG thuần không phụ thuộc thư viện ngoài
            |-- ShortcutsModal.tsx        # Hộp thoại phím tắt
            `-- ProjectDocsDrawer.tsx     # Trình đọc 4 tài liệu Markdown thuần JSX (lazy)
```

---

## 3. Bộ Giải Vật Lý & Toàn Vẹn Mật Mã / Physics Solvers & Cryptographic Parity

### 3.1 Khí Quyển Hành Tinh, Rossby & Bão Holland (1980)
- **Mật độ khí quyển theo độ cao:** `rho(z) = 1.225 * exp(-z / 8.4 km)`.
- **Coriolis & Gió địa chuyển:** `f = 2 * Omega * sin(phi)` với `Omega = 7.2921159e-5 rad/s`, có bộ bảo vệ kỳ dị xích đạo (`|phi| >= 5 deg`), `v_g = (dP/dn) / (rho * |f|)`.
- **Phân tán sóng Rossby:** `beta = 2 * Omega * cos(phi) / R_E`, vận tốc pha `c_p = U - beta / (k^2 + l^2)`.
- **Mặt cắt bão Holland (1980):** Tham số hình dạng `B = clamp(1.0 + 0.011 * dP, 1.0, 2.4)`, tính vận tốc gió gradient xuyên tâm `V(r)` và áp suất mực biển `P(r)` tại 12 bán kính từ `0 km` tới `360 km`.
- **Độ chính xác tổ hợp 10 ngày:** Mô hình hóa sai số địa thế vị `Z500 RMSE` tiến về bão hòa khí hậu (`115 m`), quy đổi sang `ACC = 1 - 0.5 * (RMSE / 95)^2` và tính ngày cắt ngưỡng kỹ năng `ACC = 0.60`.

### 3.2 Đuôi Gió Ngoài Khơi Jensen-Jimenez-Katic
- **Đuôi gió đơn Jensen Park (1983):**
  `v(x) = v0 * (1 - (1 - sqrt(1 - Ct_eff)) / (1 + 2 * k * x / D)^2)` với lực đẩy hiệu dụng `Ct_eff = Ct * cos^2(yaw)`.
- **Độ lệch ngang Jimenez & Giao cắt giải tích:** Độ lệch tâm đuôi gió `dy(x) = xi_0 * x / (1 + k * x / D)` kết hợp hàm `circleOverlapArea(r1, r2, d)` tính chính xác diện tích chồng lấp đĩa rotor.
- **Tổng hợp nhiều đuôi gió Katic (1986):** Cộng gộp suy hao động năng dạng căn tổng bình phương `dv_total = min(0.75, sqrt(sum(dv_i^2)))`.
- **Giới hạn Betz & Công suất bậc ba:** Cưỡng chế `Cp <= 16/27 (~0.592593)` trên mọi tuabin, áp dụng suy giảm công suất thượng nguồn `cos^1.88(yaw)`, cắt gió dưới `3.0 m/s` và cắt bảo vệ bão trên `25.0 m/s`.

### 3.3 Điều Độ Lưới 24 Giờ & Mã Hóa Replay (`?replay=`)
- **Bảo toàn năng lượng LFP BESS:** Với hiệu suất một chiều `eta = sqrt(eta_rt)`, mỗi giờ thỏa mãn phương trình `SoC_t - SoC_{t-1} = eta * Charge_t - Discharge_t / eta` với sai số tuyệt đối `< 1e-3 MWh` được kiểm chứng tự động qua `wave11GoldenParity.test.ts`.
- **Codec `?replay=` (`deterministicReplayCodec.ts`):** Chuẩn hóa số nguyên micro (`1e-6`), khóa thứ tự khóa JSON chính tắc, sinh vân tay PRNG `SplitMix32 + FNV-1a` (8 hex), ký toàn vẹn bằng WebCrypto `SHA-256` có tiền tố miền `TVT-REPLAY-V1\n`, so sánh chuỗi hex theo thời gian hằng số (`timingSafeHexEqual`) và loại bỏ khóa độc hại (`__proto__`, `constructor`, `prototype`) ngay trong `JSON.parse` reviver.

---

## 4. Pipeline Đồ Họa 3D & Chiến Lược Chống Lag 60 FPS / SwiftShader

### 4.1 6 Shader GLSL Tùy Biến & Batching InstancedMesh
- **6 Shader hành tinh & đuôi gió (`planetaryShaders.ts`):** `createPlanetaryEarthMaterial`, `createPlanetaryCloudDeckMaterial`, `createNorthSeaHubRingMaterial`, `createPlanetaryRayleighLimbMaterial`, `createCycloneVortexMaterial`, `createJensenWakePlumeMaterial` — kết hợp `AtmosphericSky` và `WaterFresnel` trong `glslShaderLibrary.ts`. Tất cả đều tuân thủ giới hạn `<= 3` octave FBM cho SwiftShader và kết thúc bằng `#include <tonemapping_fragment>` cùng `#include <colorspace_fragment>`.
- **Tổng hợp địa hình Trái Đất `< 20ms`:** `createPlanetaryEarthDataTexture` sử dụng bảng tra `HASH_LUT` 256x256 và lọc trước các thùy lục địa theo từng dòng vĩ độ (loại bỏ `85%` phép kiểm tra vòng lặp trong), tự động chọn `512x256` trên SwiftShader và `1024x512` trên GPU.
- **Tối ưu Draw Calls:** Toàn bộ 20 tuabin gió ngoài khơi (monopile, tháp côn, nacelle, cụm 3 cánh khí động học gộp 1 lưới, đèn hàng không) chỉ tiêu tốn **5 draw calls** nhờ `THREE.InstancedMesh`; 36 xung năng lượng HVDC dùng **1 draw call**; trường sao quỹ đạo 1,800 điểm dùng **1 draw call**.

### 4.2 Kiến Trúc Zero PointLights & Chống Nghẽn Frame (`StudioStageRuntime`)
1. **Tuyệt đối `0 THREE.PointLight`:** Hệ thống ánh sáng chỉ dùng 4-keyframe cached `SkyDiurnalPMREM` + 2 `DirectionalLight` (Mặt trời & Mặt trăng) + 1 `HemisphereLight`. Toàn bộ đèn báo, gậy dẫn đường, màn hình SCADA và vòng bãi đáp dùng vật liệu emissive/additive có chi phí tính toán hằng số.
2. **Nhận diện Tier GPU / SwiftShader tự động (`detectRenderTier`):**
   - **Software / SwiftShader (`balanced-swiftshader`):** Khóa `maxDpr = 1.0`, `shadowMapSize = 512`, `PCFShadowMap`, `enableBloom = false`, giãn nhịp khung hình `swiftshaderMinFrameIntervalMs = 150ms`, lưới đại dương giảm từ `64x64` xuống `28x28`.
   - **Hardware GPU (`high-gpu`):** `maxDpr = 1.25` (GPU tích hợp) hoặc `1.5` (GPU rời), `shadowMapSize = 1024`, `PCFSoftShadowMap`, kèm hạ bậc DPR thích ứng mượt (`1.0 -> 0.85 -> 0.72`).
3. **Bóng đổ theo yêu cầu & Zero Allocation rAF:** `renderer.shadowMap.autoUpdate = false` trên mọi tier (chỉ cập nhật khi ánh sáng đổi). Toàn bộ vòng `requestAnimationFrame` dùng `StageScratchPool` và `Float32Array` cấp phát sẵn một lần, khóa chặt `dt <= 0.05s`, không gọi `setState` liên tục trong rAF (cập nhật bộ đếm FPS trực tiếp qua DOM ref mỗi `500ms`).
4. **Ngắt GPU 0% Khi Ẩn Hoặc Mở Hộp Thoại:** Tự động dừng rAF qua `visibilitychange`, `IntersectionObserver`, và sự kiện `tvt:pause-bg-webgl` khi mở hộp thoại Phím Tắt hoặc Trình Đọc Tài Liệu (`ProjectDocsDrawer`).
5. **Không dùng CSS `backdrop-filter`:** Được kiểm định tự động trong test để ngăn trình duyệt phải đọc lại framebuffer WebGL mỗi khung hình.
6. **Giải phóng VRAM đầy đủ (`DisposableRegistry`):** Theo dõi và gọi `.dispose()` cho toàn bộ geometry, material, texture, PMREM và renderer khi unmount.

### 4.3 Chiến Lược Tách Chunk & Tải Lười (Code Splitting)
- `vite.config.ts` phân tách rạch ròi 4 nhóm chunk: `vendor-react`, `vendor-three`, `graphics-aaa`, `workbench-deep`.
- Các mô-đun nặng (`HeliosClimateStage3D`, `AnalyticsDrawer`, `ShortcutsModal`, `ProjectDocsDrawer`, và codec `deterministicReplayCodec`) đều được tải lười (`React.lazy` hoặc dynamic `import()`), giữ dung lượng tải ban đầu `T=0` tối ưu.

---

## 5. Bảo Mật Ứng Dụng & OWASP Strict CSP / Security Posture

- **Content Security Policy (CSP) nghiêm ngặt trong `web/index.html`:**
  ```text
  default-src 'self';
  script-src 'self';
  style-src 'self' 'unsafe-inline';
  font-src 'self';
  img-src 'self' data: blob:;
  connect-src 'self';
  object-src 'none';
  base-uri 'self';
  form-action 'self';
  ```
- **Zero XSS Sink:** Toàn bộ ứng dụng React (kể cả trình biên dịch Markdown trong `ProjectDocsDrawer.tsx`) chỉ dựng cây phần tử React JSX thuần túy — tuyệt đối không sử dụng `dangerouslySetInnerHTML`, `innerHTML`, `eval` hay `new Function`.
- **Zero-Error Static Deployment (`apiClient.ts`):** Không bao giờ bắn yêu cầu `fetch('http://localhost:...')` mù khi chạy trên GitHub Pages, loại bỏ 100% lỗi `ERR_CONNECTION_REFUSED` và vi phạm `connect-src`. Kết nối `/api/v1/health` cùng origin chỉ kích hoạt khi người dùng chủ động truyền `?api=live` hoặc nhấn nút `Verify Live API`.
- **CI/CD Gating (`.github/workflows/ci-and-deploy.yml`):** Triển khai GitHub Pages (`deploy-pages`) chỉ được phép chạy khi cả hai job `backend-test` (Python 3.12 Pytest) và `frontend-test-and-build` (Node 22 Vitest + `tsc && vite build`) cùng đạt 100% xanh.
