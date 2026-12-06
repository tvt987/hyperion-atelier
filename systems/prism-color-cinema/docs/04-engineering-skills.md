# 04 - Kỹ Năng Kỹ Thuật Đã Dùng / Engineering Skills Matrix

## 1. Tổng Quan Năng Lực Kiến Trúc Sư & Kỹ Sư Cấp Cao (Engineering Profile)

**Tiếng Việt:** Dự án **Prism Color Cinema v4.0** thể hiện trực tiếp năng lực thực chiến ở tầm **Solution Architect / Principal Full-Stack & Graphics Engineer** của **Trương Văn Tình**: kết hợp toán học khoa học màu chính xác tuyệt đối, kiến trúc đa ngôn ngữ đồng nhất từng bit, kỹ thuật đồ họa WebGL2/GLSL hiệu năng cao, bảo mật OWASP và kỷ luật kiểm thử tự động khép kín.

**English:** **Prism Color Cinema v4.0** demonstrates hands-on **Solution Architect** and **Senior/Master Full-Stack & Graphics Engineering** capabilities: exact computational colorimetry, bit-exact polyglot twin architecture, real-time WebGL2/GLSL engineering, browser runtime hardening, OWASP application security, and automated verification rigor.

---

## 2. Ma Trận Kỹ Năng Chuyên Sâu Theo Lĩnh Vực (Domain Skills Matrix)

### 2.1 Kiến Trúc Hệ Thống & Thiết Kế Giải Pháp (System & Solution Architecture)
- **Kiến trúc Deterministic 1:1 Polyglot Twin:** Thiết kế song song lõi xử lý **Python 3.12 FastAPI** (`services/color-science-python/app/color_engine.py`) và bản sao **TypeScript** (`web/src/engine/colorScience.ts`) tuân thủ chung bộ hợp đồng kiểm chứng `tests/golden_vectors.json`, đạt độ trùng khớp **SHA-256 bit-for-bit** cho `.cube` LUT (`3c2a1ac51dfb5066...`).
- **Offline-First & Progressive Backend Sync:** Ứng dụng chạy toàn phần ngay trên trình duyệt với độ trễ `0 ms` khi không có máy chủ, đồng thời hỗ trợ nút đối soát kiểm toán trực tiếp tới REST API `:8000` qua `fetch` chuẩn hóa.
- **Contract-First API & Architectural Governance:** Đặc tả đầy đủ 7 endpoint trong `openapi/openapi.yaml` (OpenAPI 3.1.0), ghi nhận quyết định thiết kế rõ ràng qua các tài liệu chuẩn **ADR-001** (ACES 2.0, Bradford & OKLab) và **ADR-002** (S-Curve Tone Mapping & `.cube`/ASC-CDL).
- **Lazy Module & Chunk Budgeting:** Phân hoạch ranh giới tải động bằng `React.lazy`, `Suspense` và Rollup `manualChunks` (`react`, `three`, `graphics-aaa`, `workbench-deep`, `project-docs`) nhằm bảo vệ thời gian hiển thị khung đầu tiên (FCP / T=0 budget).

### 2.2 Toán Học Ứng Dụng & Khoa Học Màu Điện Ảnh (Applied Math & Color Science)
- **Đại số tuyến tính 3x3 giải tích đóng:** Dẫn xuất trực tiếp ma trận `RGB <-> XYZ`, `AP0 <-> AP1`, nghịch đảo ma trận kèm kiểm tra suy biến (`det < 1e-15`) bằng số thực dấu phẩy động IEEE-754 thuần không cần `numpy`.
- **Thích nghi sắc độ Bradford (`D60 <-> D65`):** Xây dựng phép biến đổi đáp ứng tế bào nón von Kries `CAT = M_BFD^-1 * diag(LMS_dst / LMS_src) * M_BFD` bảo toàn trục xám trung tính với sai số `< 1e-10`.
- **Hình học màu cảm nhận (Perceptual Geometry):** Cài đặt biến đổi thuận/nghịch **Bjorn Ottosson OKLab / OKLCh**, tích phân thể tích Jacobian 3D (`mL^3`), và toàn bộ chuẩn **ISO/CIE CIEDE2000** (Sharma, Wu, Dalal 2005) kiểm định trên 24 ô MacBeth ColorChecker Classic.
- **Hàm truyền tải HDR & Nội suy 3D LUT:** Cài đặt hàm Log **AMPAS S-2016-001 ACEScct**, đường cong **ACES 2.0 Michaelis-Menten + shadow-toe** neo 18% middle gray, lượng tử hóa cảm nhận **SMPTE ST 2084 PQ** (`100 / 1000 / 4000 nits`), bộ phân tích cú pháp `.cube` và thuật toán **nội suy tam tuyến 8 đỉnh** (trilinear cube interpolation).

### 2.3 Đồ Họa Thời Gian Thực 3D, GLSL & Động Học (Real-Time 3D Graphics & Kinematics)
- **Lập trình Shader GLSL tùy biến (5 Custom Shaders):** Viết trực tiếp `OpticalBrdfWipeGLSL` (dựng ảnh tham chiếu Lookdev + tách màn hình ACEScct/ACES 2.0 + Halation + hạt phim 35mm trong một pass không FBO), `GamutFresnelHullGLSL`, `OpticalFilmGateProjectionGLSL`, `DarkroomBiasHaloGLSL`, và `ConsoleTrackballGlowGLSL`.
- **Tổng hợp PBR Thủ Tục (Procedural PBR Foundry):** Viết bộ sinh vật liệu toán học không cần tệp ảnh (nhiễu FBM chu kỳ, bản đồ pháp tuyến Sobel, bản đồ độ nhám và kim loại) cho 5 bề mặt kiến trúc (18 `DataTexture`) và hệ thống **PMREM IBL** tiền nướng 2 chế độ ánh sáng.
- **Động học ngược & Diễn hoạt nhân vật 3D:** Tự cài đặt bộ giải **2-Bone Arm IK giải tích** (định lý cosin + hướng khuỷu tay `poleDir`) và máy trạng thái `CinemaActivityDirector` điều khiển mượt mà Colorist, Drone đầu dò quang phổ, chùm chiếu Dual-Laser và huy hiệu Master Seal.
- **Tối ưu Draw Calls bằng Instancing:** Gom 729 nút LUT, 52 thanh lam gỗ óc chó, 44 hạt lăng kính bụi quang học, 24 điểm ColorChecker, 24 phím bàn chỉnh màu và 12 núm xoay đồng vào `THREE.InstancedMesh`.

### 2.4 Kỹ Thuật Hiệu Năng & Tối Ưu Trình Duyệt (Performance Engineering)
- **Zero-Allocation Frame Loop:** Dùng bộ đệm tái sử dụng (`StageScratchPool`, `Float32Array`, `THREE.Object3D` scratch) trong vòng lặp `rAF` để loại bỏ GC jitter.
- **Kiến trúc WebGL2 chịu tải trên CPU (SwiftShader Hardening):** Tự phát hiện GPU phần mềm, áp dụng `fenceSync(SYNC_GPU_COMMANDS_COMPLETE)`, chia nhịp `145ms @ DPR 1.0`, tắt `shadowMap.autoUpdate`, và tự hạ DPR linh hoạt trên GPU tích hợp.
- **Quản trị vòng đời GPU & Tránh Layout Thrashing:** Tập trung giải phóng tài nguyên qua `DisposableRegistry`, cập nhật HUD FPS/callout trực tiếp qua DOM ref (0 React `setState` trong `rAF`), và tạm dừng hoàn toàn render nền (`tvt:pause-bg-webgl`, `IntersectionObserver`, `visibilitychange`).

### 2.5 Bảo Mật Ứng Dụng & Kiến Trúc An Toàn (OWASP AppSec)
- **Strict Content Security Policy:** Thiết lập CSP `script-src 'self'`, `object-src 'none'`, 0 `unsafe-eval`, 0 phụ thuộc CDN ngoài.
- **Zero-XSS React Architecture:** Tự xây dựng bộ phân tích và kết xuất Markdown hoàn toàn bằng React JSX thuần (bảng, khối mã, danh sách, liên kết lọc giao thức an toàn), loại bỏ hoàn toàn các điểm xâm nhập XSS và SAST sinks.
- **An toàn dữ liệu & Container:** Thoát thực thể XML trong trình xuất ASC-CDL v1.2, giới hạn CORS tường minh trên FastAPI, và chạy container Docker dưới quyền `prism` non-root.

### 2.6 Kỹ Thuật Chất Lượng, Kiểm Thử Tự Động & CI/CD (Quality & DevOps Rigor)
- **Kiểm thử chéo hai ngôn ngữ (Cross-Language Parity Testing):** Hơn **120 bài kiểm thử Vitest** (color science, golden parity, Wave 11 hardening 12 quy tắc, Living World kinematics, zero-emoji/SAST, docs dossier) song hành với **59 hàm pytest** (bao phủ toàn bộ toán học, API và golden parity).
- **Kiểm thử trực quan tự động bằng Playwright:** Xác minh trình duyệt thực với Chromium + SwiftShader trên hai độ phân giải **Desktop `1440x900`** và **Mobile `390x844`**, đảm bảo `0` lỗi console/pageerror và `0px` tràn ngang.
- **Đường ống CI/CD khép kín:** GitHub Actions chạy song song `backend-tests` (Python 3.12) và `frontend-build` (Node 22 + `tsc --noEmit` + `vite build` + SPA 404 fallback) trước khi phát hành tự động lên GitHub Pages.

---

## 3. Bảng Ánh Xạ Năng Lực Vào Bằng Chứng Mã Nguồn (Skills-to-Codebase Traceability)

| Nhóm Kỹ Năng | Minh Chứng Mã Nguồn Thực Tế | Chỉ Số Nghiệm Thu Đã Xác Minh |
| :--- | :--- | :--- |
| **Color Science & Polyglot Parity** | `app/color_engine.py`, `src/engine/colorScience.ts`, `tests/golden_vectors.json` | Sai số khứ hồi Bradford/ACEScct `< 1e-10`; khớp **SHA-256 bit-for-bit** cho `.cube` LUT |
| **3D WebGL2 & Custom GLSL** | `src/graphics/cinemaShaders.ts`, `buildDiTheaterScene.ts`, `proceduralPbrFoundry.ts` | 5 shader GLSL tùy biến, 19 texture PBR (0 ảnh tĩnh ngoài), **0 PointLights** |
| **Kinematics & Living World** | `src/engines/cinemaActivityDirector.ts`, `src/graphics/livingCinemaActors.ts` | 4 pha diễn hoạt 8.5s/pha, 2-Bone Arm IK không cấp phát, 100% GPU disposal |
| **60 FPS & Runtime Hardening** | `src/graphics/studioStageRuntime.ts`, `src/components/DiTheaterViewport.tsx` | WebGL2 `fenceSync`, 0 `backdrop-filter`, 0 `setState` trong `rAF`, `tvt:pause-bg-webgl` |
| **UI/UX, Accessibility & i18n** | `src/App.tsx`, `src/components/ProjectDocsDrawer.tsx`, `src/i18n/translations.ts` | Song ngữ EN/VI đối xứng 100%, 0 UI emoji, điều hướng bàn phím đầy đủ, `0px` overflow |
| **Security, Testing & CI/CD** | `web/index.html`, `src/tests/*.test.ts`, `.github/workflows/ci-and-deploy.yml` | Strict OWASP CSP, 0 SAST sinks, Vitest + Pytest + Playwright QA 100% xanh |
