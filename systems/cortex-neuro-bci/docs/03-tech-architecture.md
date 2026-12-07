# 03 — Công Nghệ Bên Trong / Tech Stack & Architecture

> Phân tích kiến trúc hệ thống, phiên bản công nghệ thực tế, động cơ xử lý tín hiệu song sinh Python-TypeScript, 4 bộ đổ bóng GLSL, kỹ thuật giữ vững 60 FPS trên SwiftShader/GPU và lớp phòng thủ bảo mật OWASP CSP của **Cortex Neuro BCI**.

---

## 1. Ngăn Xếp Công Nghệ Thực Tế / Verified Technology Stack

Mọi phiên bản bên dưới được đối soát trực tiếp từ `web/package.json`, `services/neuro-dsp-python/requirements.txt`, `Dockerfile` và `.github/workflows/ci-and-deploy.yml`:

| Lớp / Layer | Công Nghệ & Phiên Bản | Vai Trò Trong Hệ Thống |
| :--- | :--- | :--- |
| **Frontend UI** | `React 19.0.0`, `react-dom 19.0.0`, `TypeScript 5.7.2` (`strict: true`) | Giao diện lâm sàng song ngữ EN/VI, `React.lazy` tách gói thông minh, Zero-HTML-Injection |
| **3D & Shaders** | `Three.js 0.170.0` (`WebGL2`, `OrbitControls`, `PMREMGenerator`) | Vỏ não 3D giải phẫu, 4 Custom GLSL Shaders, Procedural PBR Foundry, Living World 3D |
| **Build & Test FE** | `Vite 6.0.7`, `@vitejs/plugin-react 4.3.4`, `Vitest 2.1.8` | Phân mảnh `manualChunks`, đường dẫn tương đối `base: "./"`, 123+ unit/parity/security tests |
| **Backend API** | `Python 3.12-slim`, `FastAPI 0.115.6`, `Pydantic 2.10.4`, `Uvicorn 0.34.0` | Microservice DSP 64 kênh với 8 REST endpoints, kiểm định schema nghiêm ngặt |
| **Backend Test** | `pytest 8.3.4`, `httpx 0.28.1`, `PyYAML 6.0.2` | 86 bài kiểm thử vật lý tín hiệu, FastAPI TestClient & parity với `golden_vectors.json` |
| **API & Data Std** | `OpenAPI 3.1.0`, `BIDS v1.9.0`, `EDF+`, `FIPS 180-4 SHA-256` | Chuẩn hóa hợp đồng API (`openapi/openapi.yaml`) và xuất dữ liệu nghiên cứu thần kinh |
| **DevOps & CI/CD** | `Docker` (non-root UID `10001`), `Docker Compose`, `GitHub Actions`, `Node 22` | Tự động chạy `pytest` + `Vitest` + `tsc --noEmit` + `vite build` và triển khai GitHub Pages |

---

## 2. Sơ Đồ Kiến Trúc Mô-Đun / Modular Monorepo Architecture

```text
cortex-neuro-bci/
├── tests/golden_vectors.json               <-- Hợp đồng số học 1:1 (Schema v11.0.0)
├── openapi/openapi.yaml                    <-- Đặc tả OpenAPI 3.1.0
├── services/neuro-dsp-python/              <-- Microservice Python 3.12 (FastAPI + Pydantic v2)
│   ├── app/dsp_engine.py                   <-- Mulberry32, RBJ filtfilt, Welch FFT, CSP, P300, Kalman, Spikes
│   ├── app/models.py                       <-- Pydantic v2 request/response schemas
│   └── app/main.py                         <-- 8 REST endpoints + CORS + HTTP Security Headers
└── web/                                    <-- Ứng dụng React 19 + Three.js WebGL2 (Vite 6)
    ├── index.html                          <-- Strict OWASP CSP (0 unsafe-eval, 0 external CDN)
    ├── docs/01..04-*.md                    <-- 4 tài liệu độc lập nạp qua Vite ?raw (bản sao y hệt tại /docs)
    └── src/
        ├── engine/neuroDsp.ts              <-- Bộ Song Sinh DSP TypeScript 1:1 (khớp từng chữ số với Python)
        ├── engines/neuroActivityDirector.ts<-- Máy trạng thái 4 pha Living World (clamped dt <= 0.05s)
        ├── graphics/
        │   ├── studioStageRuntime.ts       <-- Quản lý vòng lặp WebGL2, SwiftShader fenceSync, DPR thích ứng
        │   ├── buildNeuroCortexScene.ts    <-- Điêu khắc bán cầu, tiểu não, thân não, mũ 64 kênh, 1024 vi sợi
        │   ├── livingNeuroActors.ts        <-- Robot vi sợi 6-DOF, trạm Telemetry, tay sinh học 5 ngón, cầu nối
        │   ├── corticalShaders.ts          <-- 4 Custom GLSL ShaderMaterials
        │   ├── proceduralPbrFoundry.ts     <-- 6 chuỗi vật liệu PBR thủ tục (>= 22 GPU DataTexture)
        │   └── proceduralPmrem.ts          <-- 2 giàn IBL PMREM (Daylight & Obsidian Dark-Field)
        └── components/
            ├── CorticalViewport3D.tsx      <-- Khung 3D chính + SVG Fallback + Raycast + HUD
            ├── WorkbenchDeep.tsx           <-- Gói lazy duy nhất cho 4 phòng lab phân tích sâu
            └── ProjectDocsDrawer.tsx       <-- Trình đọc tài liệu React JSX thuần nạp lazy theo yêu cầu
```

---

## 3. Bề Mặt REST API & Bảo Mật Backend (`services/neuro-dsp-python`)

`app/main.py` cung cấp đầy đủ 8 endpoint có kiểm tra kiểu dữ liệu Pydantic v2, giới hạn CORS tường minh (`localhost:5173`, `127.0.0.1:5173`, `tvt987.github.io`) và middleware chèn 3 header bảo mật (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`):

| Method | Endpoint | Nhóm / Tag | Chức Năng Chính |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/health` | System | Trạng thái dịch vụ, montage 64 kênh 10-10, tần số `256 Hz` |
| `POST` | `/api/v1/analyze-eeg` | Spectral DSP | Lọc không trễ pha, Welch PSD, 5 dải sóng, 8 chuyển đạo, cung nối thần kinh |
| `POST` | `/api/v1/butterworth-response` | Spectral DSP | Đáp ứng biên độ `|H(f)|` song tuyến Butterworth bậc 2 (1 chiều & zero-phase) |
| `POST` | `/api/v1/kalman-cursor` | Prosthetic Decoder | Bộ lọc vận tốc trạng thái ReFIT-Kalman 2D trên 40 bước (`dt = 0.05 s`) |
| `POST` | `/api/v1/spike-sorting` | Intracortical Array | Phân loại xung 1024 điểm đo (`64x16`), ngưỡng Quiroga MAD, dạng sóng `2.4 ms`, PCA |
| `POST` | `/api/v1/decode-motor-imagery` | Motor Imagery CSP | Bộ giải mã Ramoser `8x8` Jacobi CSP, `C3/C4 ERD%`, Laterality Index, Wolpaw ITR |
| `POST` | `/api/v1/p300-speller` | P300 Speller | Trung bình hóa ERP `-200..+800 ms`, giải mã ma trận `6x6` Farwell-Donchin |
| `POST` | `/api/v1/export-bids` | BIDS Export | Xuất sidecar `_eeg.json`, `_channels.tsv`, `_events.tsv`, EDF+ và băm `SHA-256` |

---

## 4. Bộ Song Sinh Xử Lý Tín Hiệu Tất Định 1:1 / Deterministic DSP Engine

Cả `dsp_engine.py` và `neuroDsp.ts` đều triển khai thuật toán toán học thuần túy (không phụ thuộc sai số nội bộ của SciPy) để đạt độ trùng khớp số học tuyệt đối:

- **Mulberry32 PRNG + Box-Muller**: Dãy mẫu đầu tiên tại `seed = 42` khớp tới `1e-9`: `[0.6011037519, 0.448290559, 0.8524657935, 0.6697340414, 0.1748138987]`.
- **Chuỗi lọc RBJ Biquad `filtfilt`**: Ghép nối lọc thông cao `0.5 Hz` (`Q = 0.7071`), thông thấp `30–80 Hz`, và lọc chắn dải Notch `50/60 Hz` (`Q = 6.0`), chạy xuôi rồi chạy ngược với phần đệm phản chiếu `pad = 48` giúp **triệt tiêu 100% độ trễ nhóm (`0.0 samples`)** và khử nhiễu lưới điện `59.76 dB`.
- **Welch FFT**: Cooley-Tukey Radix-2 lặp (`256-pt` cửa sổ Hann, chồng lấp `50%`), tách 5 dải sóng lâm sàng (Delta `0.5–4`, Theta `4–8`, Alpha/Mu `8–13`, Beta `13–30`, Gamma `30–80 Hz`).
- **Ramoser (2000) CSP & Wolpaw ITR**: Khai triển đồng thời ma trận hiệp phương sai `8x8` bằng phép quay Jacobi trực giao, kết hợp công thức Wolpaw `B(N, P)` tính tốc độ truyền tin `bits/min`.
- **2D ReFIT-Kalman & 1024-Ch Spike Sorting**: Tối ưu hóa ma trận hiệp phương sai trạng thái vị trí-vận tốc (`K_v = 0.29405` ở mức nhiễu `0.35x`, giảm `79.78%` MSE quỹ đạo) và phát hiện gai điện thế theo ước lượng độ lệch chuẩn bền vững `sigma_MAD = 5.2428 uV`.

---

## 5. Đồ Họa 3D Thủ Tục & 4 Bộ Đổ Bóng GLSL / Custom Shaders & PBR

### 5.1 Bốn Bộ Đổ Bóng GLSL Tùy Chỉnh (`corticalShaders.ts`)
1. **`CorticalTopographyGLSL`**: Đọc trực tiếp thuộc tính đỉnh `aVoltage` và `aSulcus` theo độ phức tạp **`O(1)` trên mỗi pixel** (tuyệt đối không chạy vòng lặp 64 kênh trong fragment shader!). Kết hợp bản đồ pháp tuyến/AO hồi rãnh `512x512`, sóng truyền pha Alpha/Beta/Gamma, hiệu ứng tán xạ dưới bề mặt (Fresnel SSS), chế độ X-Ray trong suốt và mặt cắt sagittal phơi bày ranh giới chất xám/chất trắng.
2. **`WhiteMatterConnectomeGLSL`**: Kết xuất toàn bộ các bó sợi liên bán cầu và bó vỏ-tủy trong **1 lần gọi vẽ duy nhất (`1 draw call`)** bằng `BufferGeometry` gộp kèm thuộc tính `aPhase`, `aStrength`, `aFiberColor`.
3. **`DipoleFieldVolumeGLSL`**: Vỏ đồng điện thế thể tích phát sáng đồng tâm quanh tâm lưỡng cực hoạt hóa.
4. **`NeuroCradleHaloGLSL`**: Vòng chia độ định vị lập thể 72 vạch khắc quang học trên sàn đài quan sát.

### 5.2 Xưởng Vật Liệu PBR Thủ Tục (`proceduralPbrFoundry.ts`) & IBL (`proceduralPmrem.ts`)
- Sinh toàn bộ `>= 22` kết cấu `THREE.DataTexture` ngay trong RAM trình duyệt bằng nhiễu giá trị tuần hoàn (`fBm`), tế bào Worley và toán tử Sobel cho 6 chất liệu: hồi rãnh vỏ não (`512x512`), sứ alabaster (`512x512`), titanium xước (`256x256`), vàng champagne (`256x256`), carbon đúc (`256x256`) và mạch đồng ENIG (`256x256`).
- **Quy tắc chống gắt bề mặt**: Giới hạn chặt `normalStrength <= 0.65` và `normalScale <= 0.28`.
- **Hai giàn chiếu sáng IBL PMREM dựng sẵn**: `ClinicalDaylightPMREM` và `ObsidianLabPMREM` có kiểm tra bẩn (`dirty-check`) trước khi gán `scene.environment`.

---

## 6. Chiến Lược Chống Lag 60 FPS & Tối Ưu SwiftShader / Performance Engineering

Lớp `StudioStageRuntime` (`web/src/graphics/studioStageRuntime.ts`) thực thi kỷ luật hiệu năng cấp studio:

- **Tuyệt Đối `0 PointLight`**: Toàn bộ cảnh 3D (bao gồm cả 4 cụm tác nhân Living World) chỉ dùng `HemisphereLight`, 2 `DirectionalLight` và `PMREM` IBL — tránh hoàn toàn chi phí đổ bóng đa hướng nặng nề trên phần mềm giả lập GPU.
- **Phân Tầng Tự Động (`detectRenderTier`)**:
  - **`balanced-swiftshader`** (CPU / Headless Chromium): Khóa `DPR = 1.0`, bản đồ bóng `512 px` (`PCFShadowMap`), `shadowMap.autoUpdate = false`, nhịp nghỉ `140 ms` giữa các khung hình và đồng bộ ngược áp lực GPU bằng **WebGL2 `gl.fenceSync(SYNC_GPU_COMMANDS_COMPLETE)`** để không bao giờ làm nghẽn hàng đợi compositor.
  - **`high-gpu`** (GPU phần cứng): `DPR` tới `1.5` (`1.25` trên iGPU tích hợp), bản đồ bóng `2048 px` (`PCFSoftShadowMap`), tự động hạ bậc `hwDprScale` (`0.85 -> 0.72`) nếu phát hiện 6 khung hình chậm liên tiếp (`> 24 ms`).
- **Tạm Dừng Thông Minh (`0% GPU` Khi Không Nhìn Thấy)**:
  - Dừng `requestAnimationFrame` khi ẩn tab (`document.visibilitychange`), khi khung 3D trượt khỏi màn hình (`IntersectionObserver`, `threshold: 0.05`), nhường luồng `220 ms` trong cơn cuộn trang (`handleScrollBurst`), và **lắng nghe sự kiện `tvt:pause-bg-webgl`** do `ProjectDocsDrawer` phát ra để đưa tải GPU về `0%` lúc người dùng đọc tài liệu.
- **Không Cấp Phát Bộ Nhớ Trong Vòng Lặp Khung Hình**: Tái sử dụng `StageScratchPool` (`vec3A..C`, `mat4A`, `quatA`, `raycaster`) và cập nhật thông số FPS trực tiếp vào DOM `textContent` (bỏ qua 2 khung hình biên dịch shader khởi động, kẹp `dt <= 0.05 s`, **0 lần gọi React `setState` mỗi khung hình**).
- **Quy Tắc CSS & Tách Gói JS (`vite.config.ts`)**:
  - **Cấm `backdrop-filter`** và `feGaussianBlur` trên toàn bộ CSS/TSX để tránh tổn hao composite blur.
  - Phân tách gói rõ ràng: `react`, `three`, `graphics-aaa`, `workbench-deep` (trì hoãn `+180 ms` sau T=0), và `ProjectDocsDrawer` (chỉ tải khi người dùng bấm mở tài liệu).

---

## 7. Bảo Mật OWASP & Strict CSP / Security Posture

- **Chính sách CSP nghiêm ngặt (`web/index.html`)**:
  ```http
  default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline';
  font-src 'self'; img-src 'self' data: blob:; connect-src 'self';
  object-src 'none'; base-uri 'self'; form-action 'self';
  ```
- **0 CDN bên ngoài**: Không tải font hay thư viện từ Google Fonts, unpkg hay jsDelivr.
- **Kiểm định SAST tự động trong Vitest**: Quét toàn bộ mã nguồn `web/src` bảo đảm `0` lỗ hổng DOM XSS (`0` `innerHTML`, `0` `dangerouslySetInnerHTML`, `0` `eval`, `0` `new Function`, `0` `document.write`) — ngay cả trình đọc Markdown tích hợp cũng phân tích cú pháp hoàn toàn sang phần tử React JSX thuần túy.
- **Container hóa an toàn**: `services/neuro-dsp-python/Dockerfile` chạy dưới người dùng không đặc quyền `neuro` (`uid 10001`) kèm `HEALTHCHECK` kiểm tra `/api/v1/health`.
