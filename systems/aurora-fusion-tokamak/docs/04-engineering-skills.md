# 04. Kỹ Năng Kỹ Thuật Đã Dùng / Engineering Skills Matrix — Aurora Fusion v4.0

> **Hồ sơ năng lực Solution Architect & Senior/Master Full-Stack / 3D Graphics Engineer được chứng minh trực tiếp qua mã nguồn, bài kiểm thử và kiến trúc vận hành của dự án Aurora Fusion.**

---

## 1. Ma Trận Năng Lực Kỹ Thuật / Core Competency Matrix

| Lĩnh Vực Chuyên Môn / Domain | Kỹ Năng Thực Chiến Đã Chứng Minh / Demonstrated Engineering Skills | Bằng Chứng Trong Mã Nguồn / Codebase Evidence |
| :--- | :--- | :--- |
| **Kiến Trúc Bản Sao Số Đa Ngôn Ngữ (Solution Architecture)** | Thiết kế kiến trúc Dual-Runtime Deterministic Twin giữ tương đương toán học 1:1 giữa Python 3.12 FastAPI và TypeScript ES2022; thiết kế ADR kỹ thuật & hợp đồng OpenAPI 3.1.0; đóng gói Docker Compose có healthcheck. | `services/tokamak-physics-python/app/physics.py`, `web/src/engine/tokamakPhysics.ts`, `tests/golden_vectors.json`, `docs/ADR-001..002.md`, `openapi/openapi.yaml` |
| **Vật Lý Tính Toán & Mô Hình Số (Scientific Computing)** | Cài đặt công thức Bosch-Hale (1992) Gamow-Pade 7 hệ số, tích phân số biên dạng 20 vỏ xuyên tâm, luật tỷ lệ H-Mode IPB98(y,2), cân bằng mặt từ thông D-shaped Miller (X-point), truyền nhiệt biên Eich (2013), và mô hình suy giảm sốc nhiệt MHD 0–50 ms. | `web/src/engine/tokamakPhysics.ts`, `services/tokamak-physics-python/app/physics.py`, `PoloidalFluxSvg.tsx`, `LawsonChartSvg.tsx`, `QuenchTimelineSvg.tsx` |
| **Đồ Họa 3D Thời Gian Thực & Shader (Three.js / GLSL / WebGPU)** | Lập trình 5 custom GLSL shaders (biến dạng đỉnh MHD kink/ELM, tải nhiệt Vonfram, trường thể tích NBI/separatrix, mặt cắt poché không dùng `clippingPlanes`, vòm hầm); viết compute shader WebGPU WGSL `50,000` hạt + bộ xác thực tĩnh cấu trúc bộ nhớ 16-byte; tổng hợp PBR fBM thủ tục & PMREM IBL; tối ưu `InstancedMesh`. | `tokamakShaders.ts`, `tokamakComputeBridge.ts`, `wgslContractValidator.ts`, `proceduralPbrFoundry.ts`, `proceduralPmrem.ts`, `TokamakScene3D.tsx` |
| **Kỹ Nghệ Diễn Hoạt & Kinematics 3D (Living World Rigging)** | Xây dựng máy trạng thái điều phối 4 pha (`TokamakActivityDirector`) với giảm chấn mũ độc lập FPS (`expDamp`) và cụm diễn viên 3D phân cấp khớp (`LivingTokamakActorsRig`: nhân vật có khớp vai/khuỷu/đầu/mí mắt, `CanvasTexture` động, drone quét từ thông, chùm hạt NBI, vòng ELM, vương miện `Q>10`). | `web/src/engines/tokamakActivityDirector.ts`, `web/src/graphics/livingTokamakActors.ts`, `tokamakActivityDirector.test.ts` |
| **Tối Ưu Hiệu Năng Trình Duyệt 60 FPS (Performance Engineering)** | Kiến trúc phân tầng Hardware GPU vs `balanced-swiftshader`, đồng bộ không chặn WebGL2 `fenceSync`, 0 `PointLight`, 0 `backdrop-filter`, 0 cấp phát heap trong `rAF`, quản lý vòng đời GPU (`visibilitychange`, `IntersectionObserver`, `tvt:pause-bg-webgl`), thu hồi tài nguyên GPU triệt để và code-splitting Rollup `manualChunks`. | `web/src/graphics/studioStageRuntime.ts`, `web/vite.config.ts`, `web/src/engine/wave9Quality.test.ts` |
| **Bảo Mật Ứng Dụng, UX Doanh Nghiệp & Kiểm Thử (AppSec & QA)** | Áp dụng Strict OWASP CSP, trình đọc Markdown thuần React JSX không lỗ hổng XSS, song ngữ EN/VI không cắt chữ (zero-ellipsis), hỗ trợ `prefers-reduced-motion`, công thái học cuộn trang (`Ctrl+Wheel`), kiểm thử parity đa ngôn ngữ (`101` pytest + `107+` Vitest) và CI/CD GitHub Actions tự động. | `web/index.html`, `web/src/components/ProjectDocsDrawer.tsx`, `web/src/i18n/translations.ts`, `tokamakPhysics.test.ts`, `.github/workflows/ci-and-deploy.yml` |

---

## 2. Phân Tích Sâu Các Quyết Định Kỹ Thuật Cấp Solution Architect

### 2.1 Tính Tất Định Tuyệt Đối Xuyên Môi Trường (Cross-Runtime Determinism)
Một rủi ro kinh điển của các hệ thống mô phỏng khoa học web là kết quả trên trình duyệt lệch khỏi backend Python theo thời gian. Dự án giải quyết tận gốc bằng ba lớp khóa kỹ thuật:

1. **Tập Vector Vàng Dùng Chung (`tests/golden_vectors.json`):** Cả `pytest` lẫn `vitest` cùng đọc một nguồn chân lý duy nhất để xác minh Bosch-Hale, đường cong Lawson, cả 5 cấu hình lò, kịch bản giảm thiểu đứt gãy (`>= 45%` giảm tải nhiệt & lực Halo) và mã băm SHA-256 của gói ITER IMAS IDS `3.41.0`.
2. **PRNG `SplitMix32` Trùng Bit Từng Byte:** Sử dụng phép nhân 32-bit không dấu `Math.imul` bên TypeScript và mặt nạ `& 0xFFFFFFFF` bên Python (`app/splitmix32.py`), khóa chặt chuỗi 1,000 số ngẫu nhiên theo định dạng little-endian bằng mã băm SHA-256 giống nhau 100%.
3. **Sàn Tính Toán `Math.fround` Khớp WGSL `f32`:** Bộ bước hạt WebGL2 fallback dùng `Math.fround` ở mọi phép toán trung gian nhằm giữ sai số `0 ULP` với kernel vô hướng và gần như đồng nhất với GPU WGSL.

### 2.2 Tư Duy Kỹ Thuật Phòng Ngự (Defensive Systems Engineering)
- **Xác Thực Hợp Đồng WGSL Trước Khi Chạy (`wgslContractValidator.ts`):** Thay vì chờ lỗi im lặng trên GPU người dùng, bộ phân tích tĩnh tự kiểm tra kích thước byte, offset từng trường trong `TokamakUniforms` (chặn bẫy căn chỉnh `vec3<f32>`), cấm `f64`, xác minh `@workgroup_size(128)` và có bộ fuzz test phủ định trong `tokamakWgslContract.test.ts`.
- **Chặn Tràn Dữ Liệu Đầu Vào Biên (`packTokamakUniforms`):** Xử lý chủ động `NaN`, `Infinity` và số lượng hạt âm (`-1` không bao giờ cuộn thành `4294967295` trên `Uint32Array`).
- **Tự Phục Hồi Khi Thiếu Phần Cứng:** Nếu trình duyệt không có `navigator.gpu` hoặc `requestAdapter()` trả về `null` / ném ngoại lệ sandbox, ứng dụng hạ cấp liền mạch xuống WebGL2 Fallback; nếu WebGL context không khả dụng, giao diện hiển thị chế độ dự phòng an toàn mà không sập React tree.

### 2.3 Kỷ Luật Quản Trị Bộ Nhớ & Vòng Đời GPU (GPU Resource Hygiene)
- Mọi texture PBR thủ tục, môi trường PMREM, geometry và material trong `TokamakScene3D` lẫn `LivingTokamakActorsRig` đều đăng ký thu hồi tường minh trong `DisposableRegistry` và hàm `dispose()` khi unmount.
- Bất kỳ hộp thoại phủ nào (như `ProjectDocsDrawer`) đều phát tín hiệu `tvt:pause-bg-webgl` để đưa mức tiêu thụ GPU nền về `0%` trong lúc người dùng đọc tài liệu kỹ thuật.

---

## 3. Quy Trình Kiểm Thử & Tự Động Hóa CI/CD / Testing & DevOps Rigor

Hệ thống áp dụng kiểm chứng đa tầng khép kín trước khi phát hành lên GitHub Pages:

1. **Tầng Backend (`services/tokamak-physics-python`):**
   - `PYTHONPATH=. pytest -v` thực thi **`101` kiểm thử** phủ kín Bosch-Hale, Lawson, IPB98(y,2), giới hạn Greenwald/Troyon/Eich, 5 REST endpoint qua `FastAPI TestClient`, xác thực biên Pydantic v2, kiểm định mã băm IMAS SHA-256 và đối chứng `golden_vectors.json`.
2. **Tầng Frontend (`web/`):**
   - `npm test` (`vitest run`) chạy toàn bộ các suite:
     - `tokamakPhysics.test.ts`: `89` test vật lý, đối chứng golden vector, kiểm tra CSP, zero-SAST sinks, zero-emoji và song ngữ EN/VI.
     - `tokamakWgslContract.test.ts`: `7` test hợp đồng WGSL, alignment 32-byte, fuzz test phủ định, `0 ULP` parity 1,000 hạt và SplitMix32 SHA-256.
     - `tokamakActivityDirector.test.ts`: `7` test máy trạng thái 4 pha, khóa `dt <= 0.05s`, vùng bay Drone trong hành lang cắt 90 độ, hành vi `prefers-reduced-motion` và ràng buộc kỹ nghệ diễn viên 3D.
     - `wave9Quality.test.ts`: `4` test chống thoái hóa 60 FPS (`fenceSync`, `shadowMap.autoUpdate = false`, 0 `PointLight`, 0 `clippingPlanes`, 0 `backdrop-filter`, Rule 14 FPS, phím tắt Studio).
     - `projectDocs.test.ts`: Kiểm chứng cả 4 tài liệu Markdown độc lập, bộ phân tích JSX thuần và chuẩn bảo mật tài liệu tích hợp.
   - `npm run build`: Kiểm tra kiểu nghiêm ngặt `tsc --noEmit` (`noUnusedLocals`, `noUnusedParameters`, `strict`) trước khi đóng gói production bundle bằng Vite 6.
3. **Tầng Kiểm Định Hình Ảnh Đầu-Cuối (Playwright Visual & Overflow QA):**
   - Xác minh trực tiếp trên trình duyệt Chromium (SwiftShader) ở độ phân giải Desktop `1440x900` và Mobile `390x844`: `0` lỗi console/pageerror, `0px` tràn ngang, mở thành công Docs Drawer và chuyển mượt qua toàn bộ 4 tab tài liệu.
