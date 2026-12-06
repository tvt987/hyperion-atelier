# 04 — Kỹ Năng Kỹ Thuật Đã Dùng / Engineering Skills Matrix

> Ma trận năng lực kỹ thuật cấp **Solution Architect & Senior/Master Full-Stack Engineer** được chứng minh trực tiếp bằng mã nguồn, thuật toán toán học và hệ thống kiểm thử tự động trong dự án **Cortex Neuro BCI**.

---

## 1. Ma Trận Tổng Hợp Năng Lực / Core Competency Matrix

| Nhóm Năng Lực / Domain | Kỹ Năng Chuyên Sâu | Hiện Thực Hóa Trong `cortex-neuro-bci` | Bằng Chứng Kiểm Chứng / Proof |
| :--- | :--- | :--- | :--- |
| **Kiến Trúc Hệ Thống** | Full-Stack Monorepo, API-First Design, ADR Documentation | FastAPI + React 19 + OpenAPI `3.1.0` + `ADR-001` & `ADR-002` | `openapi/openapi.yaml`, `services/neuro-dsp-python/app/main.py` |
| **Song Sinh Số Học 1:1** | Cross-Language Deterministic Parity (Python <-> TypeScript) | Triển khai đồng bộ `dsp_engine.py` & `neuroDsp.ts` không phụ thuộc thư viện hộp đen | `tests/golden_vectors.json` (`v11.0.0`), 100% khớp tới `1e-9` |
| **Toán Ứng Dụng & DSP** | IIR Filter Design, FFT, Linear Algebra, State-Space Estimation | RBJ `filtfilt`, Radix-2 Welch FFT, Jacobi `8x8` CSP, ReFIT-Kalman, Quiroga MAD | 86 `pytest` + 111 `Vitest` kiểm định bất biến vật lý |
| **Đồ Họa 3D & Shaders** | Three.js WebGL2, Custom GLSL, Procedural PBR, PMREM IBL | 4 Custom GLSL shaders, 6 chuỗi PBR (`>= 22` `DataTexture`), 2 giàn PMREM | `corticalShaders.ts`, `proceduralPbrFoundry.ts`, `proceduralPmrem.ts` |
| **Hoạt Ảnh & Động Học** | State Machine Choreography, Hierarchical Skeletal Rigging | `NeuroActivityDirector` 4 pha + tay sinh học 5 ngón đa đốt + nhân vật 3D | `neuroActivityDirector.ts`, `livingNeuroActors.ts` |
| **Tối Ưu Hiệu Năng Web** | GPU/SwiftShader Tiering, WebGL2 Sync, Code Splitting | `fenceSync` backpressure, `0 PointLight`, `0 backdrop-filter`, lazy chunks | `studioStageRuntime.ts`, `vite.config.ts`, `wave9Smoothness.test.ts` |
| **Bảo Mật & DevSecOps** | OWASP CSP, SAST Guardrails, Non-Root Docker, CI/CD | Strict CSP, SAST scanner trong Vitest, non-root UID `10001`, GitHub Actions | `index.html`, `Dockerfile`, `.github/workflows/ci-and-deploy.yml` |

---

## 2. Kiến Trúc Giải Pháp & Hệ Thống Phân Tán / Solution Architecture

- **Chiến Lược Bộ Song Sinh Tất Định (Deterministic Edge Twin Pattern)**:
  - Thay vì buộc bản trình diễn web phải phụ thuộc vào máy chủ GPU tốn kém hay chấp nhận sai lệch giữa bản demo và backend thật, kiến trúc tách rạch ròi lớp mô hình toán học thuần túy giữa `services/neuro-dsp-python/app/dsp_engine.py` và `web/src/engine/neuroDsp.ts`, khóa chặt bằng tập vector chuẩn `tests/golden_vectors.json`.
- **Hợp Đồng Dữ Liệu Nghiêm Ngặt (Contract-First API)**:
  - Mọi payload đầu vào/đầu ra qua 8 REST endpoint FastAPI đều được ràng buộc bằng `Pydantic v2` (`app/models.py`) và mô tả đầy đủ trong `openapi/openapi.yaml` (`OpenAPI 3.1.0`).
- **Tư Duy Ghi Chép Quyết Định Kiến Trúc (ADR Rigor)**:
  - Lý giải rõ bối cảnh, quyết định và hệ quả kỹ thuật cho chuỗi lọc không trễ pha, CSP và chuẩn BIDS v1.9.0 trong `docs/ADR-001` và `docs/ADR-002`.

---

## 3. Toán Học Ứng Dụng, DSP Lâm Sàng & Kỹ Thuật Thần Kinh / Applied Math & Neuro-DSP

- **Thiết Kế Bộ Lọc Số Không Trễ Pha (Zero-Phase IIR Filtering)**:
  - Tự tính hệ số song tuyến Robert Bristow-Johnson (RBJ) cho bộ lọc thông cao, thông thấp Butterworth bậc 2 và bộ lọc Notch `50/60 Hz`; triển khai `filtfilt` với phần đệm phản chiếu (`pad = 48`) giữ nguyên tuyệt đối độ trễ đỉnh ERP (`0.0 samples` group delay).
- **Phân Tích Phổ & Đại Số Tuyến Tính Số Học**:
  - Tự cài đặt biến đổi Cooley-Tukey Radix-2 FFT lặp (`O(N log N)`), ước lượng mật độ phổ Welch cửa sổ Hann chồng lấp `50%`, và bộ giải trị riêng đối xứng **Jacobi `8x8`** bảo toàn vết ma trận và tính trực chuẩn của vector riêng cho thuật toán **Ramoser (2000) Common Spatial Patterns**.
- **Ước Lượng Trạng Thái & Lý Thuyết Thông Tin**:
  - Giải phương trình lọc trạng thái **2D ReFIT-Kalman** theo thời gian rời rạc (`dt = 0.05 s`), kiểm chứng hội tụ hệ số lợi vận tốc Riccati (`K_v`) và giảm sai số MSE `> 50%` trên cả 8 hướng vươn tay giả (`79.78%` tại `45 deg`, `88.96%` ở kịch bản nhiễu cao `180 deg`).
  - Áp dụng thống kê bền vững **Quiroga MAD** (`-4 * sigma_MAD`) cho mảng 1024 điểm đo ngoại bào, trích xuất đặc trưng PCA và tính tốc độ truyền tin **Wolpaw ITR (`bits/min`)**.
- **Chuẩn Hóa Dữ Liệu Y Sinh**:
  - Tự triển khai băm toàn vẹn mật mã học FIPS 180-4 `SHA-256` đồng nhất trên cả Python và TypeScript để ký kiểm tra bộ hồ sơ **BIDS v1.9.0** (`_eeg.json`, `_channels.tsv`, `_events.tsv`) và tiêu đề **EDF+**.

---

## 4. Đồ Họa Thời Gian Thực, GLSL & Động Học 3D / Real-Time 3D Graphics

- **Lập Trình Shader GLSL Chuyên Sâu (`O(1)` Fragment Complexity)**:
  - Chuyển phép nội suy không gian 64 điện cực lên thuộc tính đỉnh `aVoltage` (chỉ tính lại khi trạng thái thần kinh thay đổi), giúp `CorticalTopographyGLSL` kết xuất mượt tán xạ dưới bề mặt, sóng truyền pha và mặt cắt giải phẫu ở chi phí cố định mỗi pixel.
- **Điêu Khắc Hình Học Giải Phẫu & Tổng Hợp PBR Thủ Tục**:
  - Mô hình hóa hai bán cầu đại não với biến dạng miền đa tần tạo rãnh trung tâm (Central Sulcus) và khe Sylvius (`evaluateGyralFold`), tiểu não có nếp gấp folia ngang, thân não `LatheGeometry` và bệ quan sát bước cấp mà không cần tải tệp mô hình `.glb` nặng hàng chục megabyte.
  - Tổng hợp 6 hệ vật liệu PBR (`map`, `normalMap`, `roughnessMap`, `aoMap`, `metalnessMap`, `emissiveMap`) bằng nhiễu fBm tuần hoàn, tế bào Worley và đạo hàm Sobel ngay trên trình duyệt.
- **Kỹ Thuật Batching & Quản Lý Vòng Đời Tài Nguyên GPU**:
  - Gộp toàn bộ bó sợi chất trắng vào 1 `BufferGeometry`, kết xuất 64 điện cực vàng khô, 12 thanh raster và 30 xung điện thế qua `THREE.InstancedMesh`.
  - Theo dõi và hủy 100% hình học, vật liệu, kết cấu và bộ đệm PMREM qua `DisposableRegistry` và hàm duyệt đồ thị cảnh (`scene.traverse`) chống rò rỉ VRAM.
- **Máy Trạng Thái Động Học Mượt Độc Lập Tốc Độ Khung Hình**:
  - `NeuroActivityDirector` dùng nội suy giảm chấn mũ (`1 - exp(-speed * dt)`) với `dt` kẹp chặt trong `[0, 0.05]`, điều phối đồng bộ cử động chớp mắt tự nhiên, nhịp thở, góc quay đầu, 5 ngón tay sinh học khớp nối phân cấp và các vòng phản hồi điện sinh học.

---

## 5. Kỹ Thuật Hiệu Năng Web & Trải Nghiệm Người Dùng / Performance & UX Engineering

- **Kiến Trúc Chịu Lỗi & Thích Ứng Phần Cứng (`StudioStageRuntime`)**:
  - Tự nhận diện SwiftShader vs GPU thật qua `WEBGL_debug_renderer_info`, tự điều tiết khung hình bằng WebGL2 `fenceSync`, hạ bậc DPR động trên iGPU tích hợp, tạm dừng WebGL khi ẩn tab / ra khỏi viewport / mở modal (`tvt:pause-bg-webgl`), và cung cấp chế độ dự phòng **2D SVG Topography** khi WebGL không khả dụng.
- **Tối Ưu Hóa Tải Ban Đầu (T=0 Budget Discipline)**:
  - Thiết lập `manualChunks` trong `vite.config.ts` tương thích đường dẫn Windows/Linux, trì hoãn nạp `WorkbenchDeep` qua `React.lazy` và chỉ tải `ProjectDocsDrawer` cùng 4 tệp Markdown `?raw` khi người dùng chủ động mở.
- **Công Thái Học Cuộn & Khả Năng Tiếp Cận (A11y & Scroll Hygiene)**:
  - Vô hiệu hóa cuộn phóng mặc định của `OrbitControls` (chỉ cho phép phóng khi giữ `Ctrl/Cmd/Alt`), áp dụng `overflow-x: clip`, `overscroll-behavior: contain` trong vùng cuộn nội bộ, hỗ trợ `@media (prefers-reduced-motion: reduce)` trong cả CSS lẫn vòng lặp JS, và cung cấp phím tắt chuẩn studio.

---

## 6. Bảo Mật, Kiểm Thử Tự Động & CI/CD / Security, Testing & DevOps

- **Phòng Thủ Chiều Sâu (Defense-in-Depth Frontend & Backend)**:
  - Thiết lập **Strict OWASP CSP** không `unsafe-eval`, loại bỏ hoàn toàn tài nguyên CDN ngoài, viết bộ phân tích Markdown sang React JSX thuần túy không dùng chèn chuỗi HTML thô, và chạy Docker container không đặc quyền `uid 10001`.
- **Chiến Lược Kiểm Thử Đa Tầng (Multi-Layer Quality Gates)**:
  - **Backend (`pytest`)**: 86 bài kiểm thử đơn vị DSP + tích hợp FastAPI `TestClient`.
  - **Frontend (`Vitest`)**: 5 bộ kiểm thử bao phủ: (1) Golden Parity Python-TS, (2) Bất biến vật lý DSP/Kalman/Spike/Butterworth, (3) Thủ tục PBR/GLSL/Runtime, (4) Kiến trúc hiệu năng, SAST, CSP, cấm emoji & đối xứng song ngữ EN/VI, (5) Động học Living World & tính toàn vẹn 4 tài liệu dự án.
  - **Visual & Responsive E2E (`Playwright`)**: Kiểm chứng tự động hiển thị trên màn hình Desktop (`1440x900`) và Mobile (`390x844`) với điều kiện `0` lỗi console, `0px` tràn ngang và tương tác mở/chuyển đủ 4 tab tài liệu.
- **Tích Hợp & Triển Khai Liên Tục (`GitHub Actions`)**:
  - Đường ống 3 giai đoạn trong `.github/workflows/ci-and-deploy.yml`: `backend-tests` (Python 3.12) + `frontend-build` (Node 22, `npm test`, `tsc --noEmit`, `vite build`, SPA `404.html`) -> `deploy-pages` chỉ kích hoạt khi cả hai nhánh kiểm thử đạt 100% xanh.
