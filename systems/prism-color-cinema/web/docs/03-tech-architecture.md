# 03 - Công Nghệ Bên Trong / Tech Stack & Architecture

## 1. Ngăn Xếp Công Nghệ Thực Tế (Verified Tech Stack)

Toàn bộ phiên bản dưới đây được đối soát trực tiếp từ `web/package.json`, `services/color-science-python/requirements.txt`, `Dockerfile`, và `.github/workflows/ci-and-deploy.yml`:

| Tầng Kiến Trúc (Layer) | Công Nghệ & Phiên Bản Chính Xác | Vai Trò Trong Hệ Thống |
| :--- | :--- | :--- |
| **Frontend UI & Runtime** | **React `^19.0.0`**, **React DOM `^19.0.0`**, **TypeScript `^5.7.2`** (`strict: true`, target `ES2022`) | Giao diện DI phản hồi nhanh, quản lý trạng thái chỉnh màu không gây re-render khung WebGL2, song ngữ EN/VI |
| **3D Graphics & Shaders** | **Three.js `^0.170.0`** (`WebGLRenderer`, `OrbitControls`, `PMREMGenerator`, `InstancedMesh`, custom GLSL) | Dựng phòng tối Hollywood DI 3D, 5 shader GLSL chuyên biệt, 18 procedural PBR `DataTexture` và 4 thực thể Living World |
| **Bundler & Unit Testing** | **Vite `^6.0.7`**, **`@vitejs/plugin-react ^4.3.4`**, **Vitest `^2.1.8`** (Node 22 CI) | Phân tách chunk có kiểm soát (`manualChunks`), tải lười `.md?raw`, chạy bộ kiểm thử parity, hardening & SAST |
| **Backend Color API** | **Python `3.12-slim`**, **FastAPI `0.115.6`**, **Pydantic `2.10.4`**, **Uvicorn `0.34.0`** | Dịch vụ REST 7 endpoint viết bằng toán học IEEE-754 thuần thư viện chuẩn (0 phụ thuộc C-extension) |
| **Backend Verification** | **Pytest `8.3.4`**, **HTTPX `0.28.1`**, **PyYAML `6.0.2`**, **OpenAPI `3.1.0`** | Kiểm thử toán học, kiểm thử tích hợp `TestClient`, đối soát `tests/golden_vectors.json` |
| **Containers & CI/CD** | **Docker Compose**, **GitHub Actions** (`backend-tests`, `frontend-build`, `deploy-pages`) | Triển khai đa container (`:8000` + `:5173`) với healthcheck & phát hành tự động lên GitHub Pages |

---

## 2. Cấu Trúc Monorepo & Phân Tầng Mô-Đun (Modular Architecture)

```text
prism-color-cinema/
├── services/color-science-python/      # Backend Python 3.12 FastAPI (Non-root user `prism`)
│   ├── app/color_engine.py             # Lõi toán học ACES 2.0, Bradford, OKLab, CIEDE2000, .cube
│   ├── app/main.py                     # 7 REST endpoints (/api/v1/*) + CORS khóa chặt origin
│   ├── app/models.py                   # Lược đồ dữ liệu Pydantic v2 nghiêm ngặt
│   └── tests/                          # test_api.py (16), test_color_engine.py (30), test_golden_parity.py (13)
├── web/                                # Ứng dụng Web Studio (Vite 6 + React 19 + Three.js)
│   ├── docs/                           # 4 tài liệu Markdown song ngữ (đồng bộ SHA-256 với /docs/)
│   ├── src/engine/colorScience.ts      # Bản sao 1:1 TypeScript Color Twin (1,740 dòng, khớp SHA-256)
│   ├── src/engines/cinemaActivityDirector.ts # Bộ đạo diễn động học Living World 4 pha (0-allocation)
│   ├── src/graphics/
│   │   ├── studioStageRuntime.ts       # Runtime WebGL2 chống giật, fenceSync, adaptive DPR, disposal
│   │   ├── buildDiTheaterScene.ts      # Kiến trúc phòng tối DI, màn 4K cong, bệ OKLab, bàn bi lăn
│   │   ├── livingCinemaActors.ts       # Colorist 2-Bone IK, Dual-Laser Prisms, Probe Drone, Master Seal
│   │   ├── cinemaShaders.ts            # 5 shader GLSL sản xuất có định danh `tvtCustomShader`
│   │   ├── darkroomPmrem.ts            # PMREM IBL 2 chế độ (D65 6500K / Tungsten 3200K) pre-baked
│   │   └── proceduralPbrFoundry.ts     # Sinh 18 DataTexture PBR chu kỳ + DisposableRegistry
│   ├── src/components/                 # DiTheaterViewport, GradingConsole, LiveScopesDock, WorkbenchDeep, ProjectDocsDrawer
│   └── src/tests/                      # goldenParity, colorScience, wave11Hardening, livingCinemaWorld
├── tests/golden_vectors.json           # Hợp đồng vector chuẩn chung cho cả Python và TypeScript
├── openapi/openapi.yaml                # Đặc tả OpenAPI 3.1.0
└── docs/                               # ADR-001, ADR-002 + 4 tài liệu Wave 18 đồng bộ
```

### 2.1 Bảy REST Endpoints Trên FastAPI (`services/color-science-python/app/main.py`)
1. `GET /api/v1/health` — Kiểm tra tình trạng dịch vụ, danh sách không gian màu và chuẩn đích hỗ trợ.
2. `POST /api/v1/transform-color` — Chuyển đổi đa không gian RGB/XYZ/xyY/OKLab/OKLCh/CIELAB kèm thích nghi Bradford D60/D65.
3. `POST /api/v1/gamut-coverage` — Tính diện tích CIE 1931 xy, % độ phủ Pointer, thể tích OKLab 3D và độ chồng lấp theo cặp.
4. `POST /api/v1/grade-pipeline` — Chạy toàn bộ Lift/Gamma/Gain + ASC-CDL + ACES 2.0 cho 24 ô ColorChecker, đường cong 34 điểm EV, 48 cột Parade và lưới LUT `9x9x9`.
5. `POST /api/v1/export-lut` — Sinh `.cube` `33x33x33` / `17x17x17` kèm mã băm SHA-256 và sidecar ASC-CDL v1.2 XML.
6. `POST /api/v1/acescct` — Mã hóa và giải mã khứ hồi AMPAS S-2016-001 ACEScct cùng ma trận AP0/AP1.
7. `POST /api/v1/lut-eval` — Đánh giá nội suy tam tuyến 8 đỉnh trên bảng tra `.cube` với vector đầu vào tùy chọn.

### 2.2 Chiến Lược Phân Tách Gói & Ngân Sách Tải Đầu Trang (`vite.config.ts`)
- Thiết lập `base: "./"` và chuẩn hóa đường dẫn Windows (`split("\\").join("/")`) để chạy ổn định trên mọi subpath GitHub Pages.
- Phân tách tường minh qua `manualChunks`: `react`, `three`, `graphics-aaa`, `workbench-deep`, và `project-docs`.
- **T=0 Budget Protection:** `WorkbenchDeep` được trì hoãn gắn sau `220ms` (`setMountWorkbench(true)`), còn `ProjectDocsDrawer` chỉ nạp động qua `React.lazy` khi người dùng bấm nút mở `Docs & Tech` — giữ nguyên ngân sách tải khởi đầu `<= 4` JS bundles.

---

## 3. Lõi Đồ Họa WebGL2, 5 Custom GLSL Shaders & Động Học Thực Thời

### 3.1 Năm Shader GLSL Chuyên Dụng (`src/graphics/cinemaShaders.ts`)
1. **`OpticalBrdfWipeGLSL`:** Dựng toàn bộ khung hình tham chiếu 4K HDR (cảnh vịnh đêm Bắc Âu, kiến trúc kính tungsten, 3 quả cầu Lookdev Chrome/Skin-SSS/18%-Gray, đèn HDR > 4.5 linear, bậc thang xám 6 mức EV, dải 24 ô ColorChecker) và thực hiện phân tách trực tiếp `ACEScct RAW` vs `ACES 2.0 + ASC-CDL + Halation + 35mm Grain` trong **một pass duy nhất không cần FBO phụ**.
2. **`GamutFresnelHullGLSL`:** Mô phỏng 4 vỏ tinh thể thủy tinh bán trong suốt (`sRGB`, `Display P3`, `Rec.2020`, `ACEScg`) với hiệu ứng viền Fresnel và đường vĩ độ độ sáng (luminance latitude bands).
3. **`OpticalFilmGateProjectionGLSL`:** Nón ánh sáng máy chiếu 4K Dual-Laser từ trần nhà xuống màn cong có gợn hạt bụi quang học dạng cộng (`AdditiveBlending`).
4. **`DarkroomBiasHaloGLSL`:** Vầng sáng hắt tường sau màn chiếu chuẩn SMPTE RP-166 kèm khử banding bằng dither 1/255.
5. **`ConsoleTrackballGlowGLSL`:** Ba vòng phát sáng dưới 3 bi lăn Lift/Gamma/Gain đổi màu và nhịp sáng trực tiếp theo giá trị RGB và tốc độ lăn của Colorist.

### 3.2 Xưởng Vật Liệu PBR Thủ Tục & Bộ Giải Động Học Không Cấp Phát
- **`proceduralPbrFoundry.ts`:** Sinh 5 bộ vật liệu PBR hoàn toàn bằng thuật toán nhiễu FBM chu kỳ (0 tệp ảnh ngoài): bê tông phòng tối (`concrete`), lam gỗ óc chó (`walnut-slat`), nhôm anod hóa đen (`anodized-obsidian`), đồng phay rãnh (`fluted-bronze`), và mặt bàn quang học (`optical-breadboard`) — tổng cộng **18 `DataTexture`** + **1 PMREM IBL** = **19 texture PBR**.
- **`DisposableRegistry`:** Theo dõi tập trung toàn bộ geometry, material, texture và render target để giải phóng 100% tài nguyên GPU khi unmount (`registry.disposeAll()`).
- **Zero-Allocation Hot Loop:** `StudioStageRuntime.scratch`, `CinemaActivityDirector` (cập nhật in-place trên một `CinemaKinematicsFrame` duy nhất), và bộ giải **2-Bone Arm IK** trong `livingCinemaActors.ts` tái sử dụng hoàn toàn vector/quaternion cấp phát sẵn — triệt tiêu rác bộ nhớ (GC pauses) trong vòng lặp `requestAnimationFrame`.

---

## 4. Chiến Lược 60 FPS & Chống Lag SwiftShader (Wave 11 & Wave 15 Hardening)

| Cơ Chế Tối Ưu | Thông Số / Cài Đặt Thực Tế Trong Mã Nguồn | Tác Dụng Hiệu Năng |
| :--- | :--- | :--- |
| **Nhận diện phần cứng tự động** | `detectRenderTier(gl)` đọc `WEBGL_debug_renderer_info` phân nhánh `high-gpu` vs `balanced-swiftshader` | Tự điều chỉnh chất lượng mà không làm treo CPU trên máy không có GPU rời |
| **Điều tiết khung hình SwiftShader** | `minFrameIntervalMs: 145`, `maxDpr: 1.0`, `shadowMapSize: 512`, `shadowMap.autoUpdate = false` | Giữ luồng chính mượt, tránh nghẽn compositor khi chạy WebGL phần mềm |
| **Đồng bộ WebGL2 `fenceSync`** | `gl2.fenceSync(SYNC_GPU_COMMANDS_COMPLETE, 0)` + `setTimeout` nhả compositor slice | Ngăn hàng đợi lệnh GPU bị dồn ứ gây giật khung hình |
| **Tối ưu GPU thực (Wave 15 v2)** | Tự hạ `hwDprScale` (`1.0 -> 0.85 -> 0.72`) nếu chuỗi khung chậm; nhường khung `220ms` khi cuộn (`handleScrollBurst`) | Giữ ổn định `<= 60 FPS` (bỏ 2 khung compile shader đầu khi tính EMA) |
| **0 PointLights & 0 Backdrop-Filter** | Chỉ dùng 1 `HemisphereLight` + 1 `DirectionalLight` + PMREM IBL pre-baked; cấm tuyệt đối `backdrop-filter` | Cắt giảm chi phí đổ bóng đa hướng và tránh ép trình duyệt rasterize lại lớp nền |
| **0 React `setState` trong `rAF`** | Cập nhật `fpsPillRef.current.textContent` và `calloutRef.current.textContent` trực tiếp | Triệt tiêu hoàn toàn React reconciliation trong vòng lặp dựng hình |
| **Tạm dừng 0% GPU thông minh** | `IntersectionObserver (threshold: 0.05)`, `visibilitychange`, và sự kiện `tvt:pause-bg-webgl` khi mở ngăn tài liệu | GPU tiêu thụ `0%` khi cuộn qua khung 3D, đổi tab, hoặc đọc tài liệu |
| **Vệ sinh cuộn trang (Rule 12)** | `controls.enableZoom = false`, chỉ zoom khi giữ `Ctrl/Cmd/Alt`, `overflow-x: clip` | Đảm bảo cuộn trang tự nhiên và `0px` tràn ngang trên cả Desktop 1440px và Mobile 390px |

---

## 5. Bảo Mật Ứng Dụng & OWASP Strict CSP (Security Architecture)

- **Content Security Policy khóa chặt (`web/index.html`):**
  - `default-src 'self'`, `script-src 'self'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`.
  - Không dùng `unsafe-eval`, không nhúng bất kỳ CDN bên thứ ba nào (`fonts.googleapis.com`, `unpkg.com`, `cdn.jsdelivr.net` đều bị chặn bằng unit test).
- **Zero-XSS & Zero-SAST Sinks:** Toàn bộ mã nguồn `.ts`/`.tsx` — bao gồm cả bộ dựng Markdown thuần React JSX trong `ProjectDocsDrawer.tsx` — bị kiểm soát chặt bởi bộ test quét tĩnh (cấm chèn HTML thô, cấm thực thi chuỗi động). Trình xuất ASC-CDL XML tự thoát các ký tự đặc biệt (`&`, `<`, `>`, `"`, `'`) để chặn XML injection.
- **Container Hardening:** `Dockerfile` sử dụng ảnh `python:3.12-slim`, tạo người dùng hệ thống không quyền root (`USER prism`), cấu hình `HEALTHCHECK` cục bộ và giới hạn CORS ở danh sách origin cho phép trong `app/main.py`.
