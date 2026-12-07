# 03. Công Nghệ Bên Trong / Tech Stack & Architecture — PyroTwin

> Tài liệu mô tả chính xác phiên bản công nghệ, kiến trúc monorepo đa ngôn ngữ, động cơ đồ họa 3D WebGL/GLSL, chiến lược giữ mượt 60 FPS trên GPU thực lẫn SwiftShader và phòng thủ bảo mật OWASP CSP đang chạy trong `pyro-wildfire-twin`.

---

## 1. Ngăn Xếp Công Nghệ Chính Xác / Exact Tech Stack Inventory

### Frontend Web GIS Theater (`web/package.json`)
| Thành Phần / Component | Phiên Bản / Version | Vai Trò Kiến Trúc / Architectural Role |
| :--- | :--- | :--- |
| **React & React DOM** | `^19.0.0` | Giao diện chỉ huy Archetype A3, `React.lazy` + `Suspense`, `createPortal`, zero-inline-style JSX. |
| **Three.js** | `^0.172.0` (`@types/three ^0.172.0`) | Sân khấu 3D hẻm núi Sierra Nevada, `OrbitControls`, `InstancedMesh`, 7 shader GLSL tùy biến, PMREM IBL. |
| **TypeScript** | `^5.7.2` | Kiểm tra kiểu nghiêm ngặt (`strict`, `noUnusedLocals`, `noUnusedParameters`, `noFallthroughCasesInSwitch`). |
| **Vite & React Plugin** | `^6.1.0` / `^4.3.4` | Build ES2020 không sourcemap production, chia chunk thủ công (`manualChunks`), import tài liệu `?raw`. |
| **Vitest** | `^3.0.5` | Kiểm thử vật lý Rothermel, golden vectors SHA-256, động học Living World, mượt 60 FPS & bảo mật CSP. |

### Backend Scientific Microservice (`services/wildfire-physics-python/`)
| Thành Phần / Component | Phiên Bản / Version | Vai Trò Kiến Trúc / Architectural Role |
| :--- | :--- | :--- |
| **Python Runtime** | `python:3.12-slim` (Docker non-root `pyrouser`) | Môi trường container tối giản có `HEALTHCHECK` tự động gọi `/api/v1/health`. |
| **FastAPI & Uvicorn** | `fastapi >=0.115.0,<1.0.0` / `uvicorn[standard] >=0.30.0` | Cung cấp 6 REST endpoint chuẩn OpenAPI 3.1.0 với CORS giới hạn nguồn gốc rõ ràng. |
| **Pydantic v2** | `pydantic >=2.7.0,<3.0.0` | Kiểm duyệt chặt biên vật lý đầu vào/đầu ra và tự sinh schema OpenAPI. |
| **Pytest & HTTPX & PyYAML** | `pytest >=8.0.0`, `httpx >=0.27.0`, `pyyaml >=6.0.0` | Kiểm thử bất biến vật lý, FastAPI `TestClient`, đối chiếu `tests/golden_vectors.json` và xác thực YAML. |

---

## 2. Kiến Trúc Mô-Đun Monorepo / Modular Architecture Breakdown

```text
pyro-wildfire-twin/
├── services/wildfire-physics-python/
│   ├── app/
│   │   ├── models.py                      # Schema Pydantic v2 (Spread, Dispatch, Uncertainty, GeoJSON/CAP)
│   │   ├── physics.py                     # Hạt nhân Rothermel (1972), Albini (1976), Byram (1959), Phos-Chek
│   │   └── main.py                        # 6 endpoints /api/v1/* + CORS allowlist
│   ├── tests/                             # test_physics.py, test_api.py, test_golden_vectors.py
│   └── Dockerfile                         # Container non-root python:3.12-slim
├── tests/golden_vectors.json              # Tập vector khóa kết quả SHA-256 chung giữa Python & TypeScript
├── openapi/openapi.yaml                   # Hợp đồng API OpenAPI 3.1.0
├── docker-compose.yml                     # Điều phối 2 dịch vụ: wildfire-physics (:8000) & wildfire-web (:5173)
├── docs/                                  # ADR-001, ADR-002 & bộ 4 tài liệu Wave 18 đồng bộ 1:1
└── web/
    ├── index.html                         # Strict OWASP CSP meta tag (zero unsafe-inline, zero unsafe-eval)
    ├── vite.config.ts                     # base: "/pyro-wildfire-twin/" + 4 manualChunks
    ├── docs/                              # 4 tài liệu Markdown nguồn nhúng trực tiếp qua Vite ?raw
    └── src/
        ├── App.tsx                        # Khung GIS Archetype A3 + lazy CanyonTheater3D, IncidentDrawer, ProjectDocsDrawer
        ├── physics/
        │   ├── rothermel.ts               # Bản sao vật lý 1:1 với physics.py
        │   ├── sha256.ts                  # Hàm băm FIPS 180-4 thuần TypeScript + canonical JSON serializer
        │   └── apiClient.ts               # Dual-mode (deterministic-twin mặc định, ?api=live cùng nguồn gốc)
        ├── engines/
        │   ├── sierraCanyonEngine.ts      # Bộ điều phối scene Three.js, raycast địa hình, camera preset, diễn viên
        │   └── wildfireActivityDirector.ts# Máy trạng thái 4 pha thuần TS, dt clamp <= 0.05s, 0 cấp phát rác
        ├── graphics/
        │   ├── studioStageRuntime.ts      # Vòng lặp rAF thích ứng 2 tầng GPU/SwiftShader, WebGL2 fenceSync, dispose()
        │   ├── sierraTerrain.ts           # Hàm độ cao 128x128 (112x112 lưới = 25,088 tris) & bake DataTexture 512x512
        │   ├── wildfireShaders.ts         # TerrainSplatFogGLSL, WildfireFrontGLSL, PhosChekCurtainGLSL
        │   ├── glslShaderLibrary.ts       # AtmosphericSkyGLSL, VolumetricFieldGLSL & các shader thư viện chuẩn
        │   ├── livingWildfireActors.ts    # Bell-412 + LidarScanConeGLSL, Xe Radar Doppler 6x6, Xe Ủi Tự Hành, TelemetryUplinkArcGLSL, EmeraldCrownGLSL
        │   ├── proceduralPmrem.ts         # SkyDiurnalPMREM bản đồ phản xạ môi trường theo 4 khung giờ
        │   ├── proceduralPbrFoundry.ts    # Sinh 6 bộ texture PBR (gỗ, vỏ thông, lá kim, titan xước, granite, kính)
        │   └── spatialToolsOverlay.ts     # HoverCalloutManager chiếu điểm 3D sang overlay SVG không inline style
        └── components/
            ├── CanyonTheater3D.tsx        # Host <canvas> bất biến + fallback SVG vector khi WebGL lỗi
            ├── ProjectDocsDrawer.tsx      # Trình đọc tài liệu 4 tab thuần React JSX (lazy-loaded)
            └── workbench/                 # IncidentDrawer.tsx (4 ngăn) + Ics209PrintReport.tsx (@media print)
```

### 6 REST API Endpoints (`services/wildfire-physics-python/app/main.py`)
| Phương Thức | Đường Dẫn / Endpoint | Chức Năng / Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/v1/health` | Kiểm tra sức khỏe dịch vụ, phiên bản hạt nhân `Rothermel-1972-Albini-1976-Byram-1959` và số mô hình nhiên liệu. |
| `GET` | `/api/v1/fuel-models` | Trả về danh sách 4 mô hình Anderson đã hiệu chuẩn (`FM1`, `FM4`, `FM8`, `FM12`). |
| `POST` | `/api/v1/simulate-spread` | Tính toán lan truyền bề mặt Rothermel, cường độ Byram, tầm tàn lửa và chuỗi 13 mốc thời gian kèm SHA-256. |
| `POST` | `/api/v1/dispatch-tankers` | Tối ưu hóa đội bay VLAT/LAT/SEAT/CH-47D theo học thuyết `BALANCED`, `VLAT_HEAVY` hoặc `RAPID_ATTACK`. |
| `POST` | `/api/v1/export-geojson` | Xuất gói 5 lớp **RFC 7946 GeoJSON** + cảnh báo **CAP v1.2** kèm SHA-256 đối soát. |
| `POST` | `/api/v1/forecast-uncertainty` | Tính dải bất định gió `P10 / P50 / P90` so với đường diện tích đã khống chế bằng Phos-Chek. |

---

## 3. Động Cơ Đồ Họa 3D, Vật Lý & Bộ Shader GLSL / Rendering & Physics Pipeline

### 3.1 Hạt Nhân Vật Lý Đối Soát Từng Bit (`physics.py` = `rothermel.ts`)
- **Rothermel (1972) + Albini (1976):** Tính tỷ số nén `beta / beta_op`, vận tốc phản ứng cực đại `Gamma'`, hệ số tắt ẩm bậc 3 `eta_M` (triệt tiêu chính xác `0.0` khi `M_f >= M_x`), hệ số khoáng `eta_s`, cường độ phản ứng `I_R`, hệ số gió giữa ngọn lửa `phi_w` (chặn trần vật lý `0.9 * I_R`) và hệ số nung nóng theo độ dốc `phi_s = 5.275 * beta^-0.3 * tan^2(slope)`.
- **Byram (1959) & Elip Anderson (1983):** Tính cường độ tuyến lửa `I_B = H_A * R / 60`, chiều dài ngọn lửa `L_f = 0.0775 * I_B^0.46`, tỷ số chiều dài/bề rộng elip `L/B`, chu vi Ramanujan và cự ly nhảy tàn lửa đối lưu (giới hạn vật lý `4,500 m`).
- **Chuẩn Hóa Đối Soát SHA-256:** Dùng cùng quy tắc làm tròn nửa-lên `rFixed` và tuần tự hóa số thập phân cố định trước khi băm SHA-256 (`hashlib` trong Python và `src/physics/sha256.ts` trong TypeScript), đảm bảo độ lệch bằng `0` trên toàn bộ `tests/golden_vectors.json`.

### 3.2 Hệ Thống 8 Custom GLSL Shaders & Instanced Geometry
1. **`AtmosphericSkyGLSL`:** Bầu trời tán xạ Rayleigh/Mie đồng bộ 1:1 màu chân trời (`horizonColorHex === fogColorHex`) theo hàm `evaluateWildfireAtmosphere` ở 4 khung giờ (`Dawn`, `Noon`, `Sunset`, `Night`).
2. **`TerrainSplatFogGLSL`:** Pha trộn sinh cảnh Sierra Nevada (rêu ven suối, bụi chaparral, rừng thông, vách granite) từ cặp `DataTexture 512x512` đã bake sẵn 1 lần lúc khởi tạo (0 chi phí FBM nặng mỗi pixel), phủ động vết cháy elip Rothermel, dải Phos-Chek đỏ thẫm và 4 lớp phủ chiến thuật (`Visual`, `FLIR IR` bảng màu Ironbow, `Byram kW/m`, `Spotting`).
3. **`WildfireFrontGLSL`:** Hai lớp màn lửa elip đồng tâm (`outer` & `inner`) biến dạng theo gió và tự tắt dần phía sau tuyến Phos-Chek.
4. **`PhosChekCurtainGLSL`:** Màn dung dịch slurry đỏ thẫm rơi liên tục từ bụng RADS-XXL của DC-10 xuống sống núi.
5. **`VolumetricFieldGLSL`:** 4 dải ống luồng gió (`TubeGeometry`) uốn lượn theo trường gió-dốc hẻm núi.
6. **`LidarScanConeGLSL`:** Hình nón quét nhiệt Fresnel + dải sóng quét chạy dọc từ gimbal mũi trực thăng Bell-412 xuống bề mặt địa hình.
7. **`EmeraldContainmentCrownGLSL`:** Vòm sóng năng lượng ngọc lục bảo xuất hiện dọc sống núi khi chuyển sang Pha 4 (`line_held`).
8. **`TelemetryUplinkArcGLSL`:** Ba vòng cung truyền dẫn dữ liệu vô tuyến phát xung nhịp động nối trực tiếp chảo **Xe Radar Doppler 6x6** lên **Bell-412**, **DC-10 VLAT** và **Xe Ủi Đường Băng Tự Hành**.

### 3.3 Tối Ưu Draw Calls & Chính Sách 0 PointLights
- **Tuyệt đối 0 `THREE.PointLight`:** Toàn cảnh chỉ dùng **1 `HemisphereLight`** + **1 `DirectionalLight`** duy nhất đổ bóng mặt trời, kết hợp bản đồ môi trường **`SkyDiurnalPMREM`** (`scene.environment !== null`, 0 ms khi chuyển khung giờ). Mọi hiệu ứng phát sáng cục bộ (đèn cánh DC-10, thanh đèn khẩn cấp xe Radar, tia LiDAR, vòng cung uplink, tàn lửa, đèn trụ vành đai, màn hình Rothermel trên thân xe) đều dùng `MeshBasicMaterial` / `ShaderMaterial` với `toneMapped: false` và `ACESFilmicToneMapping` — loại bỏ hoàn toàn gánh nặng tính toán đa nguồn sáng trên fragment shader.
- **Gom Lô Hình Học (`mergeGeometries` & `InstancedMesh`):**
  - `265` cây thông Ponderosa 3 tầng tán chỉ tốn **2 draw calls** (thân + tán).
  - `12` nhà gỗ WUI chỉ tốn **3 draw calls** (tường + mái + cửa sổ phát sáng).
  - `48` tảng đá granite (**1 draw call**), `160` tàn lửa nổi (**1 draw call**), `8` cụm bụi lưỡi ủi (**1 draw call**), `7` trụ đèn ngọc lục bảo (**3 draw calls**).
  - Trực thăng Bell-412 được gom lô tĩnh còn đúng **9 draw calls**; Xe Radar Doppler 6x6 và Xe Ủi bánh xích tự hành gom lô theo chất liệu giúp giảm 3x số draw call.

---

## 4. Chiến Lược 60 FPS, Chống Giật SwiftShader & Adaptive Real-GPU (`StudioStageRuntime`)

`src/graphics/studioStageRuntime.ts` hiện thực cơ chế phòng vệ hiệu năng đa tầng:

1. **Nhận Diện 2 Tầng Phần Cứng (`detectRenderTier`):**
   - **`high-gpu` (GPU thực):** `PCFSoftShadowMap`, shadow map `2048px`, `maxDpr` tự điều chỉnh (`<= 1.25` trên GPU tích hợp Intel UHD/Iris/Radeon Vega và `<= 1.5` trên GPU rời), tùy chọn half-res bloom chỉ bật trên GPU rời. Nếu `frameMsEma > 24 ms` trong 6 khung liên tiếp, tự động hạ cấp mượt (`stepDownHardwareQuality`): tắt `shadowMap.autoUpdate`, gỡ bloom và giảm dần `hwDprScale` (`0.85` -> `0.72`).
   - **`balanced-swiftshader` (Software Rasterizer / Headless Playwright):** `PCFShadowMap`, shadow map `512px`, `shadowMap.autoUpdate = false` (chỉ render bóng khi gọi `invalidateShadows()`), `maxDpr = 0.85`, tắt bloom và giãn nhịp khung hình `minFrameIntervalMs = 110 ms` (~9 FPS) bằng `setTimeout` để hàng đợi lệnh GPU Chromium không bao giờ tắc nghẽn.
2. **Chống Nghẽn Hàng Đợi GPU & Cuộn Mượt:**
   - Dùng **WebGL2 `fenceSync` + `clientWaitSync(..., 0, 0)`** không chặn luồng chính (non-blocking) nhằm ngăn GPU command queue bị dồn toa.
   - Khi người dùng cuộn chuột (`wheel`/`scroll`), tạm nhường băng thông GPU trong `220 ms` (`scrollingUntilMs`) để thao tác UI phản hồi tức thì.
3. **Zero-Allocation Loop & Clamped `dt`:**
   - Mọi vector/matrix/raycaster dùng lại từ `StageScratchPool` và các biến scratch tiền cấp phát trong `LivingWildfireActors` & `wildfireActivityDirector` (0 GC pause mỗi frame).
   - Thời gian bước `dt` bị kẹp chặt `<= 0.05 s` (`clampDeltaTime` & `clampDirectorDt`) kết hợp giảm chấn không phụ thuộc FPS `1 - exp(-k * dt)`.
4. **Tự Động Đóng Băng 0% GPU Khi Không Hiển Thị Hoặc Đang Đọc Tài Liệu:**
   - Tự động dừng vòng `requestAnimationFrame` qua `document.visibilitychange`, `IntersectionObserver({ threshold: 0.05 })` và sự kiện tùy chỉnh **`tvt:pause-bg-webgl`** (do `ProjectDocsDrawer` phát ra khi mở/đóng hộp thoại tài liệu).
   - Giải phóng sạch 100% tài nguyên GPU qua `DisposableRegistry` + duyệt `scene.traverse` + `renderer.dispose()`.

---

## 5. Bảo Mật OWASP Strict CSP & Tách Gói Tải Nhanh / Security & Bundle Strategy

- **Chính Sách Content-Security-Policy Nghiêm Ngặt (`web/index.html`):**
  ```text
  default-src 'self'; script-src 'self'; style-src 'self'; font-src 'self';
  img-src 'self' data: blob:; connect-src 'self'; object-src 'none';
  base-uri 'self'; form-action 'self';
  ```
- **Zero-SAST & Zero Inline Styles:** Tuyệt đối không dùng `innerHTML`, `outerHTML`, `dangerouslySetInnerHTML`, `document.write`, `eval()`, `new Function()` hay thuộc tính JSX `style={{ ... }}` ở bất kỳ file `.tsx` nào — được khóa cứng bởi `src/i18n/__tests__/quality.test.ts`. Trình đọc Markdown tích hợp (`ProjectDocsDrawer.tsx`) phân tích và kết xuất hoàn toàn bằng cây phần tử React JSX thuần túy.
- **Zero `backdrop-filter`:** Khóa bởi `wildfireActivityDirector.test.ts` nhằm tránh suy giảm khung hình trên phần mềm rasterizer và GPU tích hợp.
- **Tối Ưu Gói Tải (`vite.config.ts`):**
  - Tách 4 chunk lõi: `react`, `three`, `graphics-aaa`, `workbench-deep`.
  - Tải lười (`React.lazy` + `Suspense`) toàn bộ `CanyonTheater3D`, `IncidentDrawer` và `ProjectDocsDrawer` (kèm 4 file Markdown `?raw`), đảm bảo gói khởi động ban đầu tại `T=0` luôn siêu gọn.
