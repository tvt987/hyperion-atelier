# 04. Kỹ Năng Kỹ Thuật Đã Dùng / Engineering Skills Matrix — PyroTwin

> Hồ sơ năng lực kiến trúc sư giải pháp (Solution Architect) và kỹ sư cao cấp (Senior/Master Engineer) được chứng minh trực tiếp qua mã nguồn thực tế trong dự án `pyro-wildfire-twin`.

---

## 1. Kiến Trúc Hệ Thống & Thiết Kế Đa Ngôn Ngữ / Solution & Systems Architecture

| Năng Lực / Competency | Minh Chứng Thực Tế Trong Mã Nguồn / Grounded Evidence in Codebase | Giá Trị Kiến Trúc / Architectural Impact |
| :--- | :--- | :--- |
| **Dual-Runtime Deterministic Digital Twin** | Song hành `services/wildfire-physics-python/app/physics.py` (Python 3.12 FastAPI) và `web/src/physics/rothermel.ts` (TypeScript) với `apiClient.ts` mặc định `deterministic-twin` và chuyển nóng `?api=live`. | Chạy 0đ trên GitHub Pages mà không bao giờ gọi mù `localhost` gây `ERR_CONNECTION_REFUSED`, vẫn giữ chuẩn microservice doanh nghiệp. |
| **Cross-Runtime Cryptographic Audit Parity** | Cài đặt thuật toán **FIPS 180-4 SHA-256** thuần TS (`src/physics/sha256.ts`), chuẩn hóa làm tròn nửa-lên `rFixed` + tuần tự hóa cố định thập phân, khóa bằng `tests/golden_vectors.json`. | Đảm bảo đầu ra số học và mã băm 64-hex khớp 100% từng bit giữa Python và JavaScript trên mọi kịch bản cháy, đội bay và xuất GIS. |
| **Contract-First API & Interoperability** | Hợp đồng **OpenAPI 3.1.0** (`openapi/openapi.yaml`), schema kiểm duyệt chặt Pydantic v2 (`models.py`), xuất **RFC 7946 GeoJSON** 5 lớp, **CAP v1.2** Alert và bản in **NWCG ICS-209** (`@media print`). | Dễ dàng tích hợp trực tiếp vào hệ thống GIS/CAD chỉ huy khẩn cấp hoặc quy trình nghiệp vụ thực địa. |
| **Architecture Decision Records (ADR)** | Hai bản ghi quyết định kiến trúc chuẩn hóa tại `docs/ADR-001-Rothermel-Surface-Spread-Physics.md` và `docs/ADR-002-Aerial-Retardant-Containment-Dispatch.md`. | Ghi rõ bối cảnh, đánh đổi kỹ thuật (trade-offs) và ranh giới vật lý cho đội ngũ kế thừa. |
| **Persistent 3D GIS Shell (Archetype A3)** | `App.tsx` giữ `<CanyonTheater3D />` sống xuyên suốt trong suốt phiên làm việc; các ngăn phân tích và tài liệu trượt/nổi qua `React.lazy`, `Suspense` và `createPortal`. | Chuyển tab phân tích tức thì 0 ms mà không mất ngữ cảnh WebGL hay vị trí camera 3D. |

---

## 2. Toán Học Ứng Dụng, Vật Lý & Đồ Họa 3D / Applied Math, Physics & 3D Graphics

### 2.1 Mô Hình Hóa Vật Lý & Tối Ưu Hóa Nghiệp Vụ
- **Phương trình vi phân/đại số phi tuyến cháy rừng:** Hiện thực hoàn chỉnh bộ phương trình **Rothermel (1972) INT-115**, hiệu chỉnh **Albini (1976)**, cường độ tuyến lửa **Byram (1959)**, hình học elip tăng trưởng theo gió **Anderson (1983)** và xấp xỉ chu vi **Ramanujan**.
- **Mô phỏng bất định & tối ưu hóa hậu cần:** Xây dựng bộ dự báo dải bất định gió `P10 / P50 / P90` (`computeForecastUncertainty`) và bài toán phân bổ đa đội bay (`VLAT_DC10`, `LAT_BAE146`, `SEAT_AT802`, `HELI_CH47`) cân bằng độ dài tuyến yêu cầu (`1.25x` biên an toàn cánh lửa), tải lượng Phos-Chek (`0.40746 L/m2/level`), biên thời gian đến (`arrival_margin_min`) và chi phí USD/ha.

### 2.2 Lập Trình Shader GLSL & Dựng Hình Thủ Tục (Procedural 3D Craft)
- **8 Custom GLSL Shaders:** Tự viết vertex/fragment shader tích hợp `#include <tonemapping_fragment>` và `#include <colorspace_fragment>` (`TerrainSplatFogGLSL`, `WildfireFrontGLSL`, `PhosChekCurtainGLSL`, `AtmosphericSkyGLSL`, `VolumetricFieldGLSL`, `LidarScanConeGLSL`, `EmeraldContainmentCrownGLSL`, `TelemetryUplinkArcGLSL`).
- **Địa hình thủ tục & Tiền nướng dữ liệu (Pre-Baked DataTextures):** Hàm nhiễu `ridgedFbm` 4 quãng tám kết hợp rãnh suối hàm mũ và mặt bằng làng WUI trong `sierraTerrain.ts`, nướng trước 1 lần vào cặp `DataTexture 512x512` (độ cao, độ dốc, độ cong, kênh suối và pháp tuyến vi hạt đá) giúp giảm chi phí pixel shader về mức tối thiểu.
- **Dựng hình đa giác thủ tục không cần file `.glb` nặng:** Tạo hình máy bay `DC-10-30 VLAT` bằng `LatheGeometry` + `ExtrudeGeometry`, trực thăng `Bell-412`, tán thông Ponderosa 3 tầng tự tính pháp tuyến mặt nghiêng (`buildSculptedConiferCrownGeometry`), **Xe Radar Doppler Khí Tượng Cháy 6x6** có chảo radar quay bám mục tiêu & màn hình `CanvasTexture` 4 chế độ, và **Xe Ủi Đường Băng Cản Lửa Tự Hành** bám pháp tuyến sườn dốc với lưỡi ủi thủy lực và rãnh đất khoáng động.
- **Hệ chiếu sáng PBR & PMREM IBL:** Tự tổng hợp `SkyDiurnalPMREM` và 6 bộ vật liệu PBR thủ tục (`proceduralPbrFoundry.ts`) hoạt động dưới không gian tuyến tính + ACES Filmic Tone Mapping.

---

## 3. Kỹ Thuật Tối Ưu Hiệu Năng & Khả Năng Chịu Tải / Performance Engineering

| Kỹ Thuật / Technique | Triển Khai Cụ Thể / Concrete Implementation | Kết Quả Đo Đạc / Measurable Outcome |
| :--- | :--- | :--- |
| **Dual-Tier GPU / SwiftShader Adaptive Runtime** | `StudioStageRuntime` phát hiện phần cứng qua `WEBGL_debug_renderer_info`, tự chọn shadow map (`2048px` vs `512px`), tự hạ bậc `hwDprScale` khi `frameMsEma > 24 ms`. | 60 FPS ổn định trên GPU rời/tích hợp, 0 đứng hình trên SwiftShader headless. |
| **WebGL2 Non-Blocking Fence Sync** | Dùng `gl.fenceSync(SYNC_GPU_COMMANDS_COMPLETE, 0)` + `clientWaitSync(..., 0, 0)` kết hợp nhường băng thông `220 ms` khi cuộn chuột. | Ngăn dồn toa GPU command queue mà không block main thread. |
| **Draw-Call Batching & Instancing** | `InstancedMesh` cho `265` cây thông, `12` nhà WUI, `48` tảng đá, `160` tàn lửa, `8` cụm bụi lưỡi ủi, `7` trụ đèn; `mergeGeometries` gom lô toàn bộ phần tĩnh của Bell-412, Xe Radar Doppler và Xe Ủi tự hành. | Giữ tổng lưới địa hình đúng `25,088 tris` (`112x112`) và draw call tối giản; 0 `PointLight`. |
| **Zero-GC Frame Execution** | Tiền cấp phát `StageScratchPool`, buffer `createChoreographyFrameBuffer()` và các vector scratch trong `LivingWildfireActors`, kẹp `dt <= 0.05 s`. | Không phát sinh cấp phát bộ nhớ trên heap trong vòng lặp 60 Hz. |
| **GPU Power Gating** | Tạm dừng hoàn toàn vòng lặp vẽ qua `visibilitychange`, `IntersectionObserver`, và sự kiện `tvt:pause-bg-webgl` khi mở hộp thoại tài liệu. | Tiêu thụ 0% GPU khi người dùng chuyển tab hoặc đọc tài liệu. |
| **Aggressive Code Splitting** | 4 `manualChunks` trong `vite.config.ts` (`react`, `three`, `graphics-aaa`, `workbench-deep`) + `React.lazy` cho sân khấu 3D, ngăn phân tích và trình đọc tài liệu. | Giữ bundle khởi tạo ban đầu nhẹ, tăng tốc FCP/TTI. |

---

## 4. Bảo Mật, Kiểm Thử Tự Động & CI/CD / Security, Testing & DevOps Rigor

### 4.1 Phòng Thủ Bảo Mật Ứng Dụng (OWASP Hardening)
- **Strict Content-Security-Policy:** Chặn hoàn toàn thực thi script/style nội tuyến (`script-src 'self'; style-src 'self'`), không `unsafe-eval`, không `object-src`, không rò rỉ `localhost` trong `connect-src`.
- **Zero-SAST Coding Standard:** Xây dựng trình phân tích Markdown thuần React JSX (`ProjectDocsDrawer.tsx`) không dùng `dangerouslySetInnerHTML`, lọc nghiêm ngặt giao thức liên kết (`http://` / `https://`), và không dùng bất kỳ thuộc tính `style={{ ... }}` nào trên toàn bộ mã `.tsx`.
- **Container Hardening:** `Dockerfile` sử dụng `python:3.12-slim`, tạo người dùng không đặc quyền `pyrouser`, thiết lập `PYTHONDONTWRITEBYTECODE=1`, `PYTHONUNBUFFERED=1` và cơ chế `HEALTHCHECK` chuẩn.

### 4.2 Ma Trận Kiểm Thử Đa Tầng & CI/CD (`.github/workflows/ci-and-deploy.yml`)
- **Backend Python (`pytest`):** 3 bộ kiểm thử (`test_physics.py`, `test_api.py`, `test_golden_vectors.py`) kiểm chứng bất biến vật lý, biên HTTP 200/422, và đối soát `golden_vectors.json`, cộng bước xác thực cú pháp `openapi/openapi.yaml` & `docker-compose.yml`.
- **Frontend TypeScript (`Vitest`):** 6 bộ kiểm thử tự động bao phủ:
  1. `rothermel.test.ts` (`35` tests): Bất biến vật lý Rothermel/Byram, NIST SHA-256, làm tròn nửa-lên, điều phối đội bay và xuất RFC 7946 / CAP v1.2.
  2. `goldenVectors.test.ts` (`27` tests): Đối soát từng bit `Python = TypeScript` qua `tests/golden_vectors.json`, kiểm chứng địa hình `112x112`, shader và chế độ API.
  3. `quality.test.ts` (`11` tests): Độ phủ từ điển song ngữ `EN / VI` 100%, không emoji Unicode, Strict CSP, Zero-SAST, Zero inline styles, 4 `manualChunks` và responsive breakpoints.
  4. `wildfireActivityDirector.test.ts` (`9` tests): 4 pha Living World, `dt` clamp `<= 0.05s`, động học DC-10/Bell-412/Xe Radar Doppler/Xe Ủi tự hành, khóa 0 `PointLight`, 0 `backdrop-filter` và 0 nhân vật hoạt hình lệch tỷ lệ.
  5. `wave9Smoothness.test.ts` (`4` tests): Kiểm soát `visibilitychange`, `IntersectionObserver`, `setSize(..., false)`, `dispose()`, `prefers-reduced-motion` và phím tắt.
  6. `projectDocs.test.ts`: Xác thực 4 tài liệu Markdown nhúng trực tiếp đều đầy đủ nội dung, chuẩn cấu trúc và tuyệt đối không chứa emoji/dingbat hay thẻ tiêm nhiễm HTML.
- **Visual & Responsive Verification (Playwright):** Kiểm định trực tiếp trên Chromium SwiftShader ở độ phân giải Desktop (`1440x900`) và Mobile (`390x844`) với tiêu chí `0` lỗi console/pageerror và `0px` tràn ngang (`scrollWidth - clientWidth === 0`).
- **Automated Deployment Pipeline:** GitHub Actions chạy song song `backend-test` (Python 3.12) và `frontend-test-and-build` (Node 22), chỉ cho phép `deploy-pages` khi cả hai job xanh 100%.
