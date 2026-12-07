# 04 - Kỹ Năng Kỹ Thuật Đã Dùng / Engineering Skills Matrix

## Hồ Sơ Năng Lực Solution Architect & Principal Full-Stack Thể Hiện Trong `quake-seismic-twin`

Tài liệu này ánh xạ trực tiếp từng năng lực kỹ thuật cấp Solution Architect / Senior-Master vào các mô-đun, thuật toán, tệp nguồn và cổng kiểm thử có thật trong kho mã nguồn `quake-seismic-twin`.

---

## 1. Kiến Trúc Hệ Thống & Thiết Kế Hướng Hợp Đồng (System Architecture & Contract-Driven Design)

| Kỹ năng / Skill | Bằng chứng thực thi trong mã nguồn / Codebase Evidence | Tác động kỹ thuật / Impact |
| :--- | :--- | :--- |
| **Cross-Language Numerical Parity** | Đồng bộ 1:1 giữa `services/seismic-physics-python/app/physics.py` và `web/src/engine/seismicPhysics.ts`, kiểm chứng qua `tests/golden_vectors.json` | Đảm bảo kết quả vật lý và chữ ký `QuakeML SHA-256` trùng khớp tuyệt đối giữa server Python và trình duyệt |
| **Graceful Dual-Runtime Resilience** | `web/src/engine/apiClient.ts` (`DETERMINISTIC TWIN` mặc định, opt-in `?api=live`, timeout `AbortController 2500 ms` + fallback không lỗi) | 0 lỗi mạng `ERR_CONNECTION_REFUSED` trên GitHub Pages tĩnh, vẫn sẵn sàng nối trực tiếp FastAPI dưới Docker/Nginx |
| **OpenAPI 3.1.0 & ADR Documentation** | `openapi/openapi.yaml`, `docs/ADR-001-...md`, `docs/ADR-002-...md`, `services/seismic-physics-python/app/schemas.py` | Chuẩn hóa hợp đồng schema Pydantic v2 và lý giải minh bạch mọi đánh đổi kiến trúc |
| **Persistent A3 Stage Shell Pattern** | `web/src/App.tsx` + `web/src/components/ObservatoryWorkbenchDrawer.tsx` | Tách biệt hoàn toàn vòng đời WebGL2 với ngăn phân tích lazy-load để tránh khởi tạo lại GPU context |

---

## 2. Địa Vật Lý Tính Toán, Động Lực Học Kết Cấu & Tối Ưu Hóa (Computational Science & Optimization)

- **Mô hình nguồn địa chấn & suy hao sóng:** Hiện thực hóa trực tiếp công thức Hanks & Kanamori (1979), Gutenberg-Richter năng lượng bức xạ, ứng suất sụt vòng tròn Brune, mô hình suy hao NGA-West2 có độ bão hòa gần đứt gãy và khuếch đại nền đất phi tuyến theo `Vs30` (`classify_nehrp_soil`), cùng quy đổi cường độ Worden et al. (2012).
- **Động học Cảnh báo Sớm EEW & Tổng hợp tín hiệu:** Giải bài toán khoảng cách chấn tiêu 3D, bán kính vùng mù chấn tâm, đánh giá biên an toàn cho 5 hệ thống điều khiển công nghiệp và tổng hợp gia tốc đồ 3 trục `BHZ/BHN/BHE` tất định có đường bao tăng-suy giảm sóng P/S riêng biệt.
- **Động lực học đa bậc tự do (MDOF) & Tối ưu Pareto:** Xây dựng mô hình so sánh Tháp Ngàm Cứng vs Tháp Cách Chấn Gối Cao Su Lõi Chì (LRB) theo phổ thiết kế `ASCE 7` / `Eurocode 8`, phân loại mức hư hại `FEMA 356` và cài đặt bộ quét tối ưu có ràng buộc khe hào 45 điểm (`optimize_base_isolation` / `seismicAnalytics.ts`).
- **Chuẩn hóa dữ liệu địa không gian:** Tạo tệp `QuakeML 1.2 XML` có thoát ký tự XML chuẩn và sinh đa giác vòng đẳng chấn `RFC 7946 GeoJSON` theo phép chiếu cầu cục bộ (`cos(lat)`).

---

## 3. Đồ Họa 3D Thời Gian Thực, GLSL Shaders & Sinh Nội Dung Thủ Tục (3D Graphics & Shaders)

| Kỹ năng / Skill | Triển khai thực tế / Implementation |
| :--- | :--- |
| **Custom GLSL Shader Engineering** | Viết và điều phối các bộ shader chuyên dụng trong `seismicShaders.ts` và `glslShaderLibrary.ts` (`SeismicWavefieldGLSL`, `CrustalStrataCutawayGLSL`, `DistantHeadlandGLSL`, `WaterFresnelGLSL`, `BayWaterCutawayGLSL`, `AtmosphericSkyGLSL`, `InteriorParallaxGLSL`, `VolumetricFieldGLSL`) có đầy đủ `#include <tonemapping_fragment>` và `#include <colorspace_fragment>` |
| **Procedural PBR & PMREM IBL** | Tự sinh 6 bộ texture PBR `256x256` không cần tài nguyên ảnh nặng (`proceduralPbrFoundry.ts`) kết hợp bản đồ chiếu sáng môi trường theo 4 khung giờ `SkyDiurnalPMREM` (`proceduralPmrem.ts`) |
| **Procedural Geometry & UV Craft** | Tạo địa hình cắt lát kín nước, sàn vát cạnh chuẩn hóa UV phẳng `normalizePlanarBoxUvs` chống aliasing (`seismicGeometryBuilders.ts`) và quy hoạch 18 tòa nhà đô thị ven vịnh giữ đường nhìn thông thoáng 100% (`seismicUrbanContext.ts`) |
| **Living World Kinematics & Choreography** | Thiết kế máy trạng thái 4 pha thuần tất định có chặn bước nhảy `dt <= 0.05 s` (`seismicActivityDirector.ts`) điều phối trạm địa chấn hố khoan JMA & đĩa phát sóng EEW mảng pha, cổng tín hiệu phanh khẩn tàu Shinkansen kèm vòng cung cảnh báo dọc ray, bảng đo 3 trục `CanvasTexture` tiết lưu `6.5 Hz` cùng drone quét LiDAR (`livingSeismicActors.ts`) |

---

## 4. Kỹ Thuật Tối Ưu Hiệu Năng Trình Duyệt (WebGL2 & Frontend Performance Engineering)

- **GPU Queue Pacing & Anti-Lag Runtime:** Kiểm soát khung hình bay bằng `WebGL2 fenceSync` / `clientWaitSync`, tự động phát hiện GPU phần mềm SwiftShader, hạ DPR thích ứng mượt trên laptop iGPU mà không khóa chết khung hình (`studioStageRuntime.ts`).
- **Zero-Allocation Render Loop:** Cấp phát sẵn bộ đệm tái sử dụng (`StageScratchPool`, scratch `Color`/`Matrix4`/`Vector3`) và cập nhật UI đồng hồ bằng DOM refs thay vì kích hoạt React re-render 60 lần/giây.
- **Code Splitting & Bundle Budgeting:** Cấu hình `manualChunks` trong `vite.config.ts` (chuẩn hóa dấu gạch chéo Windows `id.replace(/\\/g, '/')`) kết hợp `React.lazy` cho `Seismic3DViewport`, `ObservatoryWorkbenchDrawer`, `deterministicReplayCodec` và `ProjectDocsDrawer`, giữ gói khởi động T=0 dưới `35 kB`.
- **UX Công thái học & Khả năng tiếp cận:** Thực thi Rule 12 chống bẫy cuộn trang (chỉ zoom bằng `Ctrl/Meta/Alt + Scroll` hoặc nút `+/-`), hỗ trợ `prefers-reduced-motion`, bộ phím tắt bỏ qua trường nhập liệu và quản trị vòng đời tài nguyên GPU bằng `DisposableRegistry`.

---

## 5. Bảo Mật Ứng Dụng & Mật Mã Học Thực Chiến (AppSec / OWASP & WebCrypto)

- **Chính sách CSP nghiêm ngặt không ngoại lệ:** Chặn hoàn toàn `unsafe-eval`, `object-src 'none'`, không tải script/font ngoài nguồn (`web/index.html`), được bảo vệ bằng bộ test hồi quy trong `securityAndI18n.test.ts`.
- **Thiết kế Zero-Sink (Chống XSS toàn diện):** Cấm `dangerouslySetInnerHTML`, `innerHTML`, `eval`, `new Function` trên toàn bộ mã nguồn; tự xây bộ phân tích Markdown sang thuần React JSX trong `ProjectDocsDrawer.tsx` kèm lọc giao thức liên kết an toàn.
- **Toàn vẹn mật mã cho `?replay=` (`deterministicReplayCodec.ts`):** Kết hợp bộ sinh số giả ngẫu nhiên `SplitMix32`, dấu vân tay `FNV-1a`, kiểm tra biểu diễn dây chuẩn tắc (canonical wire check), chặn Prototype Pollution trong `JSON.parse` reviver và đối soát băm `WebCrypto SHA-256` hằng thời gian (`timingSafeHexEqual`).

---

## 6. Kiểm Thử Tự Động, Đảm Bảo Chất Lượng & DevOps (Testing, QA & CI/CD)

| Lớp kiểm chứng / Verification Layer | Công cụ & Phạm vi / Tools & Scope |
| :--- | :--- |
| **Backend Unit & API Tests** | `Pytest` + `HTTPX` trong `services/seismic-physics-python/tests/` (`test_physics_engine.py`, `test_seismic_api.py`, `test_golden_vectors.py`) |
| **Frontend Physics, Security & Craft Tests** | `Vitest` trong `web/src/`: `seismicPhysics.test.ts` (49), `goldenVectors.test.ts` (25), `wave11Craft.test.ts` (12), `securityAndI18n.test.ts` (9), `seismicActivityDirector.test.ts` (6), `wave9Quality.test.ts` (5) và `projectDocs.test.ts` |
| **Visual & Responsive Headless QA** | Kịch bản `Playwright` kiểm tra lỗi console/pageerror `= 0`, tràn ngang `0 px` ở `1440x900` & `390x844` và nghiệm thu trực tiếp ảnh chụp màn hình |
| **CI/CD & Containerization** | `GitHub Actions` (`.github/workflows/ci-and-deploy.yml`) chạy song song `backend-pytest` (Python 3.12) và `frontend-vitest-and-build` (Node 22) trước khi triển khai GitHub Pages; `docker-compose.yml` cấu hình `healthcheck` tự động |
