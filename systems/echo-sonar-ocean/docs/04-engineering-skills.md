# 04. Kỹ Năng Kỹ Thuật Đã Dùng / Engineering Skills Matrix — Echo Sonar v4.0

> **Hồ Sơ Năng Lực Kiến Trúc Sư Giải Pháp & Kỹ Sư Chuyên Sâu Được Chứng Minh Trực Tiếp Qua Mã Nguồn `echo-sonar-ocean`**
> **Concrete Solution Architect & Senior/Master Engineering Competencies Demonstrated in the `echo-sonar-ocean` Codebase**

---

## 1. Định Vị Năng Lực Kỹ Thuật / Solution Architect Competency Profile

Dự án **Echo Sonar v4.0** là bằng chứng thực chiến cho tư duy **Solution Architect & Full-Stack Graphics/Simulation Engineer**: kết hợp toán vật lý tính toán chính xác giữa hai ngôn ngữ (Python + TypeScript), đồ họa WebGL2 tùy biến ở cấp độ shader, tối ưu hiệu năng đa tầng GPU/SwiftShader, kiểm thử đối xứng tự động và kỷ luật bảo mật OWASP.

---

## 2. Ma Trận Kỹ Năng Theo Nhóm Chuyên Môn / Categorized Engineering Skills Matrix

### A. Kiến Trúc Hệ Thống & Thiết Kế Song Sinh / System Architecture & Parity Design

| Kỹ Năng / Competency | Áp Dụng Thực Tế Trong Dự Án / Concrete Implementation | Bằng Chứng Mã Nguồn / Evidence |
| :--- | :--- | :--- |
| **Dual-Runtime Deterministic Twin** | Xây dựng động cơ vật lý chạy song song 1:1 giữa Python FastAPI và TypeScript client, mặc định 0 độ trễ mạng trên bản tĩnh và kích hoạt proxy `?api=live` cùng nguồn không lỗi CSP. | `web/src/engine/apiClient.ts`, `web/src/engine/sonarAcoustics.ts`, `services/sonar-acoustics-python/app/engine.py` |
| **Cross-Language Golden Vector Contract** | Thiết kế nguồn chân lý JSON dùng chung xác minh sai số số học `< 1e-4` đến `< 1e-6` giữa Pytest và Vitest trên mọi mô hình vật lý. | `tests/golden_vectors.json`, `web/src/engine/goldenVectors.test.ts`, `services/.../tests/test_golden_vectors.py` |
| **API-First & OpenAPI 3.1.0** | Chuẩn hóa 7 endpoint REST với Pydantic v2 schema nghiêm ngặt, CORS whitelist rõ ràng và kiểm tra YAML tự động trong CI. | `openapi/openapi.yaml`, `services/sonar-acoustics-python/app/main.py`, `app/models.py` |
| **Architecture Decision Records (ADR)** | Ghi nhận có hệ thống bối cảnh, đánh đổi toán học và hệ quả kiến trúc cho mô hình SOFAR và MBES. | `docs/ADR-001-Mackenzie-SSP-And-SOFAR-RayTracing.md`, `docs/ADR-002-Multibeam-Bathymetry-AUV-Swath.md` |
| **Persistent 3D Theater Shell (A3)** | Tách biệt vòng đời sân khấu WebGL2 khỏi các ngăn phân tích và hộp thoại lazy-loaded để không bao giờ gây mất ngữ cảnh WebGL. | `web/src/App.tsx`, `web/src/components/BathymetryCanvas3D.tsx` |

### B. Toán Ứng Dụng & Vật Lý Tính Toán / Applied Mathematics & Computational Physics

| Kỹ Năng / Competency | Áp Dụng Thực Tế Trong Dự Án / Concrete Implementation | Bằng Chứng Mã Nguồn / Evidence |
| :--- | :--- | :--- |
| **Phương Trình Trạng Thái Hải Dương Học** | Triển khai phương trình Mackenzie (1981) 9 số hạng, hồ sơ lớp nhiệt trơn `C^1` softplus và chuẩn Munk (1974) giải tích kèm đạo hàm `dc/dz`. | `mackenzieSoundSpeed`, `munkSoundSpeed`, `computeSoundSpeedProfile` (`sonarAcoustics.ts`) |
| **Tích Phân ODE Runge-Kutta Bậc 4 (RK4)** | Giải hệ Eikonal độ dài cung không kỳ dị tại điểm ngoặt ngang, theo dõi bất biến Snell `p = cos(theta)/c(z)` đạt độ trôi `< 1e-6`. | `traceSingleRay`, `traceAcousticRays` (`sonarAcoustics.ts` & `engine.py`) |
| **Giải Nghiệm Phi Tuyến & Tối Ưu Hóa** | Bộ giải chia đôi (bisection) 60 bước xác định tầm phát hiện tối đa từ phương trình Urick + suy hao Thorp (1967) + tổng công suất nhiễu Wenz. | `solveMaxDetectionRangeM`, `thorpAbsorptionDbPerKm`, `wenzAmbientNoiseSpectralDb` |
| **Hình Học Đo Đạc & Hệ Tọa Độ GIS** | Tính dải quét `2H tan(Phi/2)`, độ giãn `sec^2`, góc lướt, phản xạ Lambertian, kéo thủy động bậc ba và biến đổi affine WGS84 (`EPSG:4326`). | `computeAuvSwathAndBudget`, `exportBathymetryBundle`, `buildFullXyzCsv` |

### C. Đồ Họa 3D, WebGL2 GLSL Shaders & Tạo Hình Thủ Tục / 3D Graphics & Procedural Craft

| Kỹ Năng / Competency | Áp Dụng Thực Tế Trong Dự Án / Concrete Implementation | Bằng Chứng Mã Nguồn / Evidence |
| :--- | :--- | :--- |
| **Lập Trình GLSL WebGL2 Chuyên Sâu** | Viết 4 shader tùy biến (`BathymetrySonarGLSL`, `HydrothermalPlumeGLSL`, `WaterFresnelGLSL`, `VolumetricFieldGLSL:mbes-swath`) hỗ trợ ACES Filmic, Beer-Lambert và `fwidth()` contour anti-aliasing. | `web/src/graphics/abyssalSonarShaders.ts` |
| **Tối Ưu Dữ Liệu Địa Chất Bằng DataTexture** | Nướng trước cao độ, độ dốc, nứt bazan và mật độ sulfide vào 1 `DataTexture RGBA 512x512` triệt tiêu hoàn toàn nhiễu fragment đa tầng. | `bakeSiteBathymetryDataTexture` (`abyssalSceneEngine.ts`) |
| **Procedural PBR & Cached PMREM IBL** | Tổng hợp texture kim loại phay xước, đá bazan (`256x256`, `normalStrength <= 0.58`) và cubemap IBL `ObsidianLabPMREM` không tái dựng khi kéo thanh trượt. | `web/src/graphics/proceduralPbrFoundry.ts`, `web/src/graphics/proceduralPmrem.ts` |
| **Tạo Hình CAD 3D & Hoạt Ảnh Khớp Nối** | Dựng đội hình đôi tàu HUGIN-6000 AUV, Trạm Đáy Thủy Âm Ba Chân (dàn thủy âm xoay, strobe thu hồi, cánh tay lấy lõi trầm tích 3-DOF), cá đuối Manta vỗ cánh lệch pha, Mực Khổng Lồ 8 xúc tu khớp nối và 3 ống khói đen bằng `LatheGeometry` / `ExtrudeGeometry` chuẩn hóa UV phẳng. | `web/src/graphics/livingAbyssalActors.ts`, `normalizePlanarUvs` (`abyssalSceneEngine.ts`) |
| **Tương Tác 3D Raycasting & Callout 2D** | Raycast đa mục tiêu (9 tác nhân + đáy biển + mặt phẳng cột nước) và chiếu tọa độ 3D sang thẻ chú thích 2D chống chồng lấn. | `HoverCalloutManager` (`spatialToolsOverlay.ts`), `handlePointerUp` (`abyssalSceneEngine.ts`) |

### D. Kỹ Thuật Hiệu Năng & Chống Lag / Performance & Runtime Engineering

| Kỹ Năng / Competency | Áp Dụng Thực Tế Trong Dự Án / Concrete Implementation | Bằng Chứng Mã Nguồn / Evidence |
| :--- | :--- | :--- |
| **Dual-Tier GPU / SwiftShader Runtime** | Tự động phân tầng `high-gpu` vs `balanced-swiftshader`, kiểm soát DPR, bóng `512px PCFShadowMap`, giãn nhịp khung hình và đồng bộ `WebGL2 fenceSync`. | `web/src/graphics/studioStageRuntime.ts` |
| **Zero-Allocation Hot Loop & Damping** | Cấp phát sẵn `StageScratchPool` và `LivingAbyssalKinematics`, kẹp `dt <= 0.05s`, nội suy camera hàm mũ `1 - exp(-k * dt)` không giật khung. | `abyssalActivityDirector.ts`, `abyssalSceneEngine.ts` |
| **Lifecycle GPU Power Gating** | Tạm dừng WebGL tự động theo `visibilitychange`, `IntersectionObserver`, scroll burst và sự kiện tùy biến `tvt:pause-bg-webgl`, kèm `DisposableRegistry` chống rò rỉ VRAM. | `StudioStageRuntime.attachLifecycleObservers`, `ProjectDocsDrawer.tsx` |
| **Code Splitting & T=0 Bundle Discipline** | Tách chunk chiến lược (`react-vendor`, `three`, `graphics-aaa`, `workbench-deep`) và `React.lazy` cho ngăn Workbench & Docs Reader. | `web/vite.config.ts`, `web/src/App.tsx` |

### E. Bảo Mật, Kiểm Thử Tự Động & DevOps / Security, Testing & CI/CD Rigor

| Kỹ Năng / Competency | Áp Dụng Thực Tế Trong Dự Án / Concrete Implementation | Bằng Chứng Mã Nguồn / Evidence |
| :--- | :--- | :--- |
| **OWASP CSP & Zero-Sink React UI** | Khóa chặt `Content-Security-Policy` (`script-src 'self'`, `object-src 'none'`), dựng trình đọc Markdown thuần JSX không dùng HTML sink, xuất tệp qua Blob URL. | `web/index.html`, `web/src/components/ProjectDocsDrawer.tsx` |
| **Kiểm Thử Đa Tầng (166+ Test Cases)** | Kết hợp 102+ bài kiểm thử Vitest (vật lý, đối xứng golden vectors, Wave 9/11/18 craft & SAST, docs) với 64+ bài Pytest backend và Playwright QA trực quan `1440x900` + `390x844`. | `web/src/**/*.test.ts`, `services/.../tests/*.py` |
| **Song Ngữ Quốc Tế & Responsive A11y** | Kiểm chứng tự động 100% khớp khóa dịch EN/VI, 0 tràn ngang desktop & mobile, 0 emoji/dingbat UI, hỗ trợ `prefers-reduced-motion` và chế độ in `@media print` A4. | `web/src/i18n/translations.ts`, `web/src/styles/app.css` |
| **Container & CI/CD Automation** | Dockerfile non-root (`USER sonar`, `HEALTHCHECK`), Docker Compose, và pipeline GitHub Actions 3 job (`backend-tests`, `frontend-build`, `deploy-pages`). | `services/.../Dockerfile`, `docker-compose.yml`, `.github/workflows/ci-and-deploy.yml` |

---

## 3. Tóm Tắt Giá Trị Bàn Giao Thực Chiến / Production Delivery Summary

- **Độ tin cậy số học 1:1:** Mọi kết quả từ Mackenzie (1981), Munk (1974), Snell RK4, Thorp (1967) và MBES đều kiểm chứng chéo bằng `tests/golden_vectors.json` giữa Python 3.12 và TypeScript.
- **Đồ họa kỹ thuật 60 FPS bền vững:** 4 custom GLSL shaders + 0 `PointLight` + `InstancedMesh` + `StudioStageRuntime` 2 tầng giúp ứng dụng chạy mượt cả trên GPU rời lẫn Chromium SwiftShader headless.
- **Sẵn sàng triển khai doanh nghiệp:** OWASP Strict CSP, 0 SAST sink, tài liệu song ngữ EN/VI trực tiếp trong ứng dụng, xuất dữ liệu GIS chuẩn GDAL và CI/CD tự động toàn trình.

