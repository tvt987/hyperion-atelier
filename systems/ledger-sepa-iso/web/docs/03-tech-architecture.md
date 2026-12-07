# 03 · Công Nghệ Bên Trong / Tech Stack & Architecture — Ledger SEPA ISO v3.0

> **Phân tích kiến trúc chuyên sâu: Monorepo .NET 10 Minimal API + React 19 + Three.js WebGL2, 6 Shader GLSL, Chiến lược 60 FPS SwiftShader (0 PointLights) & Bảo mật OWASP Strict CSP**
> **Deep architectural breakdown: .NET 10 Minimal API + React 19 + Three.js WebGL2 monorepo, 6 custom GLSL shaders, 60 FPS SwiftShader anti-lag strategy, 0 PointLights, and OWASP Strict CSP**

---

## 1. Bảng Công Nghệ Chính Xác / Exact Technology Stack

### Frontend Web Lab (`web/package.json` & `web/tsconfig.json`)

| Thành Phần / Component | Phiên Bản Thực Tế / Exact Version | Vai Trò Kiến Trúc / Architectural Role |
| :--- | :--- | :--- |
| **React & React DOM** | `^19.0.0` | Giao diện điều phối, `React.lazy` + `Suspense`, `createPortal` cho Hộp Tài Liệu |
| **Three.js** | `^0.174.0` | Kết xuất WebGL2 3D Frankfurt ECB, `InstancedMesh`, `LatheGeometry`, `PMREMGenerator` |
| **TypeScript** | `^5.8.2` | `strict: true`, `target: ES2022`, `noUnusedLocals`, `noUnusedParameters`, `noEmit` |
| **Vite & React Plugin** | `^6.2.2` / `^4.3.4` | Đóng gói `base: './'`, tách chunk thủ công và loại trừ preload cho chunk lười |
| **Vitest** | `^3.0.9` | Bộ kiểm thử đơn vị & đối chứng chuẩn vàng (`69+` tests, môi trường `node`) |
| **Thư viện UI/Chart/MD ngoài** | **0 dependencies** | Tự xây dựng biểu đồ SVG, hệ thống CSS token thuần và bộ dựng Markdown JSX thuần |

### Backend Clearing Engine (`services/sepa-clearing-dotnet/`)

| Thành Phần / Component | Phiên Bản / Specification | Vai Trò Kiến Trúc / Architectural Role |
| :--- | :--- | :--- |
| **.NET Runtime & SDK** | `net10.0` (`mcr.microsoft.com/dotnet/aspnet:10.0`) | ASP.NET Core Minimal API (`TreatWarningsAsErrors: true`, `AnalysisLevel: latest`) |
| **OpenAPI Specification** | `OpenAPI 3.1.0` (`openapi/openapi.yaml`) | Hợp đồng REST chuẩn cho 5 endpoint dưới `/api/v1/*` |
| **XML & Cryptography** | `System.Xml.Linq` (`XDocument`) + `SHA256` | Xuất `pacs.008.001.08` & `camt.053.001.08` chống XML injection kèm chữ ký SHA-256 |
| **Testing Framework** | `xUnit 2.9.3`, `Mvc.Testing 10.0.0` | `DomainEngineTests`, `GoldenVectorsParityTests`, `SepaApiIntegrationTests` |
| **Container & Orchestration** | Multi-stage `Dockerfile` + `docker-compose.yml` | Chạy non-root `USER app`, cổng `5056`, `HEALTHCHECK` tự động mỗi `30s` |

---

## 2. Kiến Trúc Mô-Đun Monorepo / Modular Monorepo Architecture

```text
+-----------------------------------------------------------------------------+
|                    ledger-sepa-iso (v3.0 Monorepo)                          |
+--------------------------------------+--------------------------------------+
|  .NET 10 Minimal API (:5056)         |  React 19 + Three.js Web Lab (:5173) |
|  services/sepa-clearing-dotnet/      |  web/src/                            |
|  - GET  /api/v1/health               |  - engine/sepaEngine.ts (1:1 Twin)   |
|  - POST /api/v1/clear-payment        |  - engines/clearingActivityDirector  |
|  - POST /api/v1/screen-aml           |  - graphics/studioStageRuntime.ts    |
|  - POST /api/v1/net-liquidity        |  - graphics/frankfurtSepaScene.ts    |
|  - POST /api/v1/export-pacs008       |  - graphics/livingClearingActors.ts  |
|  - Domain/{IbanBic,SepaClearing,     |  - graphics/sepaShaders.ts (6 GLSL)  |
|    AmlSanctions,LiquidityNetting,    |  - components/ClearingHub3D.tsx      |
|    Iso20022XmlExporter}.cs           |  - components/DeepWorkbench (lazy)   |
|                                      |  - components/ProjectDocsDrawer (lazy)|
+------------------+-------------------+------------------+-------------------+
                   |                                      |
                   +------> tests/golden_vectors.json <---+
                    (100% Cross-Language Parity: xUnit + Vitest)
```

### Chiến Lược Tách Chunk & Không Phình Gói T=0 (`web/vite.config.ts`)
- Chuẩn hóa đường dẫn đa hệ điều hành Windows/POSIX (`id.split('\\').join('/')`) trước khi phân chunk.
- 5 phân vùng chunk rõ ràng:
  1. `vendor-react`: `react`, `react-dom`, `scheduler`.
  2. `vendor-three`: lõi thư viện `three`.
  3. `stage-webgl`: `src/graphics/`, `src/engine/`, `src/engines/`, `ClearingHub3D`.
  4. `workbench-deep` (**Lazy + Excluded from `modulePreload`**): `DeepWorkbench`, `SctPipelineTab`, `LiquidityNettingTab`, `IsoXmlExportTab`, `LatencyWaterfallChart`, `LiquidityComparisonChart`.
  5. `project-docs` (**Lazy + Excluded from `modulePreload`**): `ProjectDocsDrawer`, `src/docs/`, và toàn bộ 4 tệp `docs/*.md?raw` — tiêu thụ **0 B** mạng tại thời điểm khởi tải `T=0`.

---

## 3. Các Động Cơ Nghiệp Vụ & Toán Học Lõi / Core Domain & Mathematical Engines

### 3.1 Streaming ISO 13616 Mod-97-10 & ISO 9362 BIC
- Thay vì cấp phát số nguyên lớn (`BigInt`), hàm `computeMod97()` / `IbanBicValidator.ComputeMod97()` duyệt tuyến tính từng ký tự sau khi xoay 4 ký tự đầu ra đuôi, quy đổi `A..Z -> 10..35` và cập nhật `remainder = (remainder * 10 + digit) % 97` với bộ nhớ hằng số `O(1)`.
- Kiểm tra nghiêm ngặt độ dài chuẩn của 12 quốc gia SEPA (`DE=22, FR=27, NL=18, ES=24, IT=27, BE=16, AT=20, IE=22, LU=20, FI=18, PT=25, GR=27`) và chỉ chấp nhận khi `mod97Remainder === 1`.

### 3.2 Luồng Quyết Toán 5 Chặng & Thứ Tự Ưu Tiên Mã Lý Do ISO 20022
- Hàm `clearPayment()` / `SepaClearingEngine.ClearPayment()` đánh giá quy tắc theo thứ tự nghiêm ngặt:
  `AC03` (khác `EUR`) -> `AC01` (lỗi IBAN Mod-97) -> `RC01` (lỗi BIC) -> `AM09` (số tiền `<= 0`) -> `AM02` (vượt `EUR 100.000,00`) -> `RR04` (trùng cấm vận nội tuyến) -> `AM04` (thiếu thanh khoản TIPS) -> `TM01` (tổng thời gian vượt `10.000 ms`).
- Độ trễ 5 chặng mô phỏng sát thực tế tải hệ thống: các chặng biên (`Originator PSP`, `pacs.008 Parse`, `Beneficiary Credit`) tăng theo `sqrt(loadFactor)`, trong khi hai chặng lõi (`OFAC/EU Sanctions`, `ECB TIPS RTGS`) tăng tuyến tính theo `loadFactor`, sử dụng hàm băm xác định (`Math.imul(hash, 31)`) để tái lập 100% kết quả giữa C# và TypeScript.

### 3.3 Động Cơ Sàng Lọc Đồ Thị AML & Cấm Vận (`AmlSanctionsEngine` / `screenAmlGraph`)
- **So khớp mờ thực thể (Fuzzy Entity Screening)**: Kết hợp `0.55 * JaroWinkler + 0.45 * LevenshteinSimilarity` (quy hoạch động 2 mảng `O(min(m, n))` bộ nhớ) trên cả tên đầy đủ và tên đã bóc tách hậu tố pháp lý (`LTD, GMBH, SA, AG, NV, SPA, LLC, DAC, SPV`), bắt trúng các biến thể cố tình sai chính tả như `"Vektr Ofshore Holding"` so với `"VEKTOR OFFSHORE HOLDINGS LTD"` tại ngưỡng `>= 0.80`.
- **Phát hiện vòng xoay vỏ bọc (3–5 Hop Elementary Cycle DFS)**: Duyệt DFS có chặn theo thứ tự từ điển (`next > startNode`), tạo chữ ký chu trình chuẩn hóa xoay về nút nhỏ nhất (`canonicalCycleSignature`) để tránh đếm trùng, và cách ly `RR04` mọi chu trình có tỷ lệ giữ giá trị `minAmt / maxAmt >= 0.72`.
- **Phát hiện chia nhỏ giao dịch (Smurfing Burst)**: Gom theo IBAN thụ hưởng các giao dịch nằm trong dải `78%..100%` ngưỡng `EUR 10.000` (`EUR 7.800..9.999,99`), kích hoạt cách ly khi có `>= 3` lệnh trong cửa sổ `<= 900 giây` có tổng `> EUR 22.000`.

### 3.4 Bộ Giải Bù Trừ Thanh Khoản Đa Phương (`LiquidityNettingEngine` / `solveMultilateralNetting`)
- Tính đồng thời 3 chuẩn mực thanh khoản từ ma trận nghĩa vụ có hướng `(u -> v, a_uv)`:
  - Gross RTGS: `L_gross = Sum(a_uv)` (`EUR 400,00M` trên `frankfurt_peak`).
  - Bilateral Net: `L_bilateral = Sum_{u < v} |Sum(a_uv) - Sum(a_vu)|`.
  - Multilateral TIPS Net: `N_i = In_i - Out_i`, `L_multi = Sum_{N_i < 0} |N_i|` (`EUR 94,80M`, tiết kiệm **EUR 305,20M = -76,3%**).
- Kiểm chứng bất biến bảo toàn `|Sum(N_i)| < 0.01` và trích xuất tham lam các chu trình bù trừ 2 ngân hàng và 3 ngân hàng có giá trị `>= EUR 10.000`.

---

## 4. Kiến Trúc Đồ Họa WebGL2, 6 Shader GLSL & Chiến Lược 60 FPS SwiftShader

### 4.1 Nguyên Tắc Chiếu Sáng `0 PointLights` & Procedural PBR / PMREM
- Toàn bộ sân khấu 3D **tuyệt đối không sử dụng bất kỳ `PointLight` nào (`0 PointLights`)** (được bảo vệ tự động trong `livingClearingDirector.test.ts`), tránh bùng nổ chi phí tính bóng và lặp nguồn sáng trong fragment shader.
- Hệ chiếu sáng tối giản nhưng đạt độ chân thực kiến trúc nhờ:
  - `1 DirectionalLight` (bóng `<= 1024x1024 PCFSoftShadowMap` trên `high-gpu`, hạ xuống `512x512 BasicShadowMap` trên `balanced-swiftshader`).
  - `1 HemisphereLight` mô phỏng tán xạ bầu trời và đá vôi.
  - Hai bộ bản đồ môi trường IBL tạo sinh bằng `PMREMGenerator` trong `proceduralPmrem.ts`: `ClinicalDaylightPMREM` (Daylight D65) và `ObsidianLabPMREM` (Night Audit 21:00) có dirty-check tránh bind lại vật liệu thừa.
  - Toàn bộ thực thể cơ–quang học Living World (Lăng Kính Quang Học AML & 16 vạch vernier `InstancedMesh`, 24 trụ ray nâng cấp `InstancedMesh` + 4 tàu con thoi ray đồng–sứ, Máy Ép Bù Trừ Cơ Khí + 8 bánh răng giảm tốc đồng `InstancedMesh`) sử dụng vật liệu PBR phát xạ kết hợp PMREM IBL thay vì `PointLight`.
- Kho vật liệu PBR tạo sinh `proceduralPbrFoundry.ts` sinh `DataTexture` 256px (FBM tuần hoàn + bộ lọc Sobel tạo normal map giới hạn `normalStrength <= 0.65`) kết hợp chuẩn hóa tọa độ UV hộp không gian thế giới `normalizeGeometryWorldBoxUv()`.

### 4.2 Sáu Shader GLSL Tùy Biến (`web/src/graphics/sepaShaders.ts`)

| # | Tên Shader (`tvtCustomShader`) | Kỹ Thuật GLSL Nổi Bật / GLSL Highlights |
| :--- | :--- | :--- |
| 1 | `EuroClearingGlassGLSL` | Tương thích `USE_INSTANCING` & `USE_INSTANCING_COLOR`, lưới kính Low-E Schlick Fresnel (`F0 = 0.08`), ánh sáng nội thất chuyển mượt Ngày/Đêm |
| 2 | `TipsPaymentArcGLSL` | Xung gói tin `pacs.008` chạy dọc UV (`fract(vUv.x * uPulseDensity - uTime * uSpeed)`), làm mềm hai đầu ống |
| 3 | `PromenadeLimestoneGLSL` | Đổ bóng tiếp xúc giải tích (`rectContactAo`) dưới 10 tòa tháp + ECB Vault + AML Bay, sương mù phối cảnh khớp 1:1 màu chân trời |
| 4 | `SectionCutawayGLSL` | Cắt mặt phẳng động `dot(vWorldPos, uClipPlane.xyz) + uClipPlane.w < 0.0` (`discard`), tô mặt trong (`!gl_FrontFacing`) và viền cắt vàng hổ phách |
| 5 | `AmlQuarantineCageGLSL` | Lăng trụ laser cách ly `RR04` với thanh quét dọc, viền Fresnel và nhịp cảnh báo |
| 6 | `SkyAtmosphereDomeGLSL` | Vòm khí quyển chia sẻ chính xác `uHorizonColor` sau ACES Filmic tonemapping (triệt tiêu hoàn toàn đường cắt chân trời) |

### 4.3 Chiến Lược Chống Lag 60 FPS Trên Cả GPU Thật & SwiftShader (`StudioStageRuntime`)
- **Phát hiện tầng kết xuất (`detectRenderTier`)**: Kiểm tra `WEBGL_debug_renderer_info` phân loại `high-gpu` với `balanced-swiftshader` (`SwiftShader`, `llvmpipe`, `softpipe`, `Mesa`, `Microsoft Basic Render`).
- **Đồng bộ GPU không khóa luồng (WebGL2 `fenceSync`)**: Trên SwiftShader, phát `gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)` và kiểm tra `gl.SYNC_STATUS === gl.SIGNALED` không chặn (nhường `32ms`, quá hạn `450ms`), kết hợp chu kỳ nhường compositor `145ms`, `maxDpr: 1.0`, `shadowMap.autoUpdate = false` (chỉ cập nhật khi ánh sáng/mặt cắt đổi).
- **Tối ưu GPU tích hợp (Real-GPU Adaptive Smoothness)**: Tự động giới hạn DPR `1.25` trên Intel UHD/Iris / AMD Vega / Mali / Adreno, theo dõi chuỗi khung chậm (`> 24ms` liên tiếp 6 khung) để hạ bậc DPR mượt (`1.0 -> 0.85 -> 0.72`), và tạm nghỉ `220ms` khi người dùng đang cuộn trang (`handleScrollBurst`).
- **0% GPU khi không cần thiết**: Tự động dừng `rAF` theo `document.visibilitychange`, `IntersectionObserver (threshold: 0.05)`, `prefers-reduced-motion: reduce`, và sự kiện **`tvt:pause-bg-webgl`** (được `ProjectDocsDrawer` phát khi mở/đóng Tài Liệu).
- **Vòng lặp 0 cấp phát rác GC (Zero-Allocation Hot Loop)**: Dùng `StageScratchPool` cấp sẵn `Vector3/Matrix4/Quaternion/Raycaster`, `ClearingChoreographySnapshot` ghi đè tại chỗ, bộ đệm vòng `Float32Array` trong `ClientPerfTelemetryGuard` (bỏ qua `skipFirstN: 6` khung khởi động, kiểm chứng nhất quán Rule 14 giữa FPS và `ms`), và giải phóng toàn diện `scene.traverse` + `DisposableRegistry` + `renderer.dispose()` khi unmount.

---

## 5. Bảo Mật OWASP, Strict CSP & Kỷ Luật Chất Lượng / Security & Compliance

- **Strict Content Security Policy (`web/index.html`)**:
  ```text
  default-src 'self';
  script-src 'self';
  style-src 'self' 'unsafe-inline';
  img-src 'self' data: blob:;
  font-src 'self' data:;
  connect-src 'self' http://localhost:5056 http://127.0.0.1:5056;
  object-src 'none';
  base-uri 'self';
  form-action 'self';
  ```
- **Chống XSS & SAST tuyệt đối**: `0` `unsafe-eval`, `0` `dangerouslySetInnerHTML`, `0` `innerHTML`, `0` `eval()`, `0` `new Function()`, bộ đọc tài liệu Markdown dựng 100% bằng phần tử React JSX thuần.
- **Chống XML Injection**: Backend `.NET 10` xây cây DOM qua `XDocument`/`XElement`; Frontend thoát đủ 5 thực thể XML (`&amp;`, `&lt;`, `&gt;`, `&quot;`, `&apos;`).
- **Kỷ luật CSS hiệu năng cao**: `0` `backdrop-filter` trong toàn bộ `styles.css`, dùng `overflow-x: clip` trên `html/body`, `content-visibility: auto` cho bảng dữ liệu, `preserveDrawingBuffer: false` trên WebGLRenderer, và **0 emoji UI** trên toàn hệ thống.
