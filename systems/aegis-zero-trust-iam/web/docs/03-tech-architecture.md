# 03 — Công Nghệ Bên Trong / Tech Stack & Architecture

## 1. Bảng Ngăn Xếp Công Nghệ Thực Tế / Exact Tech Stack Inventory

Toàn bộ phiên bản dưới đây được đối chiếu trực tiếp từ `web/package.json`, `services/iam-policy-dotnet/AegisIam.Api/AegisIam.Api.csproj`, `AegisIam.Tests.csproj` và `.github/workflows/ci-and-deploy.yml`:

| Lớp Hệ Thống / Layer | Công Nghệ & Phiên Bản / Technology & Version | Cấu Hình Thực Tế / Concrete Configuration |
| :--- | :--- | :--- |
| Frontend UI | `React ^19.0.0`, `React DOM ^19.0.0` | `jsx: "react-jsx"`, `createPortal` cho modal tài liệu, `React.lazy` + `Suspense` |
| Ngôn ngữ Frontend | `TypeScript ^5.7.2` | `target: "ES2022"`, `strict: true`, `noUnusedLocals: true`, `noUnusedParameters: true` |
| Động cơ 3D / WebGL2 | `Three.js ^0.170.0`, `@types/three ^0.170.0` | `OrbitControls`, `InstancedMesh`, `LineSegments`, 5 custom GLSL shaders, procedural PBR & PMREM |
| Build & Bundler | `Vite ^6.0.6`, `@vitejs/plugin-react ^4.3.4` | `base: "./"`, `modulePreload: false`, `sourcemap: false`, plugin `copy-spa-404`, `manualChunks` |
| Kiểm thử Frontend | `Vitest ^2.1.8` (`vitest run`) | `environment: "node"`, 114+ tests gồm parity với `tests/golden_vectors.json` |
| Backend Policy API | `.NET 10.0` (`TargetFramework: net10.0`) | ASP.NET Core Minimal API, `Nullable: enable`, `TreatWarningsAsErrors: true`, `AnalysisLevel: latest` |
| Kiểm thử Backend | `xUnit 2.9.3`, `Microsoft.AspNetCore.Mvc.Testing 10.0.0` | 122 Release tests (unit + API integration + golden-vector parity) |
| Hợp đồng API & Hạ tầng | `OpenAPI 3.1.0` (`openapi/openapi.yaml`), `Docker Compose` | Container `aegis-iam-policy-api` cổng `5080:5080` kèm healthcheck `/api/v1/health` |
| CI/CD Pipeline | GitHub Actions (`ci-and-deploy.yml`) | Song song `.NET 10` xUnit + Node 22 Vitest/Vite Build -> cổng kiểm duyệt trước `deploy-pages` |

---

## 2. Kiến Trúc Bản Sao Số Song Song 1:1 / Dual-Runtime 1:1 Digital Twin Architecture

```text
+---------------------------------------------------------------------------------+
|  SHARED VERIFICATION CONTRACT: tests/golden_vectors.json (Schema v11.0.0)       |
|  12+ ReBAC | 8+ Precedence | 8+ SVID Chain | 6+ Blast-Radius | Rotation Bench   |
+-----------------------------------+---------------------------------------------+
                                    |
          +-------------------------+-------------------------+
          |                                                   |
          v                                                   v
+----------------------------------------+  +-------------------------------------+
| BACKEND: .NET 10 Minimal API           |  | FRONTEND: React 19 + TS Digital Twin|
| services/iam-policy-dotnet/            |  | web/src/engine/                     |
|  - EnterpriseTopology.cs               |  |  - presets.ts (27 nodes, 42 edges)  |
|  - ZanzibarRebacEngine.cs              |  |  - zanzibarTwin.ts                  |
|  - PolicyPrecedenceEngine.cs           |  |  - policyPrecedenceTwin.ts          |
|  - SpiffeAuthEngine.cs                 |  |  - spiffeAuthTwin.ts                |
|  - BreachGraphEngine.cs                |  |  - breachGraphTwin.ts               |
|  - PolicyExporter.cs                   |  |  - policyExporter.ts                |
|  - Program.cs (7 REST endpoints)       |  |  - CitadelStage3D + WorkbenchDeep   |
+----------------------------------------+  +-------------------------------------+
```

### Bảy Điểm Cuối REST API (`.NET 10 Minimal API` — `Program.cs`)
Cả 5 động cơ được đăng ký Singleton qua DI (`AddSingleton<T>()`) phục vụ hợp đồng OpenAPI 3.1.0:
1. `GET /api/v1/health` — Trả về siêu dữ liệu dịch vụ (`v3.0.0`) và bất biến tô-pô (`27` nút, `22` tài sản hạ tầng, `11` kho lõi, `29` bộ ReBAC mặc định).
2. `POST /api/v1/check-rebac` — Đánh giá Zanzibar ReBAC (`direct -> userset -> computed -> TTU`), kiểm tra caveats và bộ chống vòng lặp, xuất `ProofTrace`.
3. `POST /api/v1/evaluate-policy` — Chấm điểm ma trận ưu tiên `EXPLICIT_DENY > REBAC_DENIED > EXPLICIT_ALLOW > DEFAULT_DENY`.
4. `POST /api/v1/verify-svid-chain` — Xác thực chuỗi X.509 SPIFFE SVID (SAN URI regex, trust domain, CRL/OCSP revocation, chain depth `[2..4]`, pinned Root CA, cửa sổ thời gian và cờ tái cấp phát 50% TTL).
5. `POST /api/v1/svid-rotation` — Phân tích cửa sổ phơi bày theo phân phối mũ (`lambda = ln(2) / medianPivot`) và bảng chuẩn NIST SP 800-63B.
6. `POST /api/v1/simulate-breach` — Chạy BFS tấn công di chuyển ngang so sánh `flat-vpn`, `partial-rbac`, và `zero-trust-spiffe-rebac`.
7. `POST /api/v1/export-policy` — Xuất đồng bộ OpenFGA 1.1 DSL, OPA Rego v1 và SPIFFE Trust Bundle JSON.

---

## 3. Phân Tách Module & Chiến Lược Tải Lười / Modular Bundle & Lazy-Loading Strategy

Tệp `web/vite.config.ts` chuẩn hóa đường dẫn Windows (`id.split("\\").join("/")`) để chia mã nguồn thành các chunk độc lập tối ưu thời gian vẽ khung đầu tiên (**T=0 <= 4 eager chunks**):

- **`react` chunk:** `react`, `react-dom`, `scheduler`.
- **`three` chunk:** Toàn bộ lõi `three` và `OrbitControls`.
- **`citadel-stage` chunk:** `CitadelStage3D.tsx`, `src/graphics/*`, và `src/engines/citadelActivityDirector.ts` (nạp lười qua `React.lazy`).
- **`workbench-deep` chunk:** `WorkbenchDeep.tsx`, `ZanzibarRebacTab.tsx`, `BreachBlastRadiusTab.tsx`, `PolicyExportTab.tsx`, `IdentityChartsSvg.tsx`, `policyExporter.ts`, `policyPrecedenceTwin.ts` — **chỉ được mount sau khung hình đầu tiên + 220ms (`workbenchMounted`)** để giải phóng luồng chính khi dựng cảnh 3D.
- **`project-docs` chunk:** `ProjectDocsDrawer.tsx` cùng 4 tệp `.md?raw` — **chỉ tải khi người dùng nhấn nút `Docs & Tech`**, thêm `0 byte` vào ngân sách tải T=0.
- **GitHub Pages SPA Plugin (`copy-spa-404`):** Tự động nhân bản `dist/index.html` thành `dist/404.html` trong hook `closeBundle()` kết hợp `base: "./"`.

---

## 4. Kiến Trúc Đồ Họa 3D, Vật Liệu PBR & 5 Shader GLSL Tùy Biến

### 4.1 Gom Lệnh Vẽ (Draw-Call Batching) & Hình Học Tối Ưu
- **InstancedMesh Batching (giảm mạnh draw calls):**
  - 27 khối trụ định danh kính-titan vát cạnh (`createBeveledMonolithGeometry` + chuẩn hóa UV không gian thế giới `normalizeBoxUvs` loại bỏ sọc ngựa vằn trên mặt đứng `ExtrudeGeometry`) — **1 draw call**.
  - 27 đế đồng phay (`crownInst`) và 27 tinh thể trạng thái bát diện (`beaconInst`) — **2 draw calls**.
  - 16 tấm vách ngăn chống di chuyển ngang (`bulkheadInst`, 8 tấm vành ngoài `r=5.82` + 8 tấm vành trong `r=3.45`) nâng hạ theo giảm chấn mượt — **1 draw call**.
  - 8 lăng trụ quyền Zanzibar ReBAC (`prismInst`) bay quỹ đạo `r=3.48` — **1 draw call**.
  - Tối đa 56 gói tin SVID/tấn công (`packetInst`) di chuyển dọc các cung parabol — **1 draw call**.
  - 15 cột đá travertine hậu cảnh (`colonnadeInst`, chỉ phủ cung sau `150 độ` để giữ đường nhìn chính diện thoáng 100%) — **1 draw call**.
- **Batched `THREE.LineSegments`:** Toàn bộ 42 cung mTLS và đường tấn công (`ARC_SUBDIVS = 14`, tổng 1,176 đỉnh) cập nhật màu đỉnh tại chỗ (`vertexColors: true`, `DynamicDrawUsage`) trong **1 draw call duy nhất**.

### 4.2 Xưởng Vật Liệu PBR Thủ Tục (`proceduralPbrFoundry.ts`) & PMREM IBL
- Khởi tạo **6 bộ kết cấu PBR thủ tục** (`256x256` `DataTexture` sinh từ nhiễu tuần hoàn có hạt giống fBM/Sobel): `createItalianTravertinePbr`, `createArchitecturalConcretePbr`, `createBrushedMetalPbr` (`champagne-gold` và `brushed-titanium`), `createCurtainWallMullionPbr`, và `createOpticalBreadboardPbr` — tạo hơn **20 kết cấu PBR trực tiếp** không cần tải tệp ảnh ngoài.
- Mọi kết cấu tuân thủ `normalStrength <= 0.45` và `normalScale <= 0.22` (không dùng clearcoat nặng trên phần mềm). Toàn bộ tài nguyên đăng ký trong `DisposableRegistry` để thu hồi sạch VRAM khi unmount.
- Hai bộ môi trường ánh sáng IBL được dựng sẵn một lần (`ClinicalDaylightPMREM` và `AtelierSoftboxPMREM`), chuyển đổi qua kiểm tra thay đổi (`dirty-check`) mà không cấp phát lại cubemap.

### 4.3 Năm Shader GLSL Tùy Biến
1. **`AirlockGateShockwaveGLSL` (`citadelShaders.ts`):** Vòm bảo vệ lục giác giải tích kèm hiệu ứng Schlick Fresnel, dải quét xác thực ngọc bích và sóng xung kích nứt đỏ thẫm định hướng theo góc phương vị (`uImpactUv`, `uImpactTime`, `uBlocked`) tại điểm bị tấn công.
2. **`SvidTokenStreamGLSL` (`citadelShaders.ts`):** Hai vòng dẫn năng lượng xoay (`r=4.55`, `r=2.38`) thể hiện tốc độ luân chuyển chứng chỉ SVID (nhanh ở `15m`, chậm cảnh báo khi TTL cao).
3. **`RotundaSkylightDomeGLSL` (`citadelShaders.ts`):** Vòm bầu trời phòng trưng bày Thụy Sĩ với giếng trời oculus đỉnh đầu, chuyển mượt sang sắc đêm kiểm toán (`uDuskFactor`).
4. **`SectionCutawayGLSL` (`glslShaderLibrary.ts`):** Cắt mặt phẳng ngang trống bảo vệ lõi HSM kèm mảng mặt cắt đặc (poche) và viền cắt đồng phay ấm.
5. **`VolumetricFieldGLSL` (`glslShaderLibrary.ts`):** Lõi tinh thể SPIFFE Trust Anchor và đĩa sóng quét chính sách trên sàn rotunda.

---

## 5. Chiến Lược Hiệu Năng 60 FPS & Chống Giật SwiftShader (`StudioStageRuntime`)

`src/graphics/studioStageRuntime.ts` hiện thực hóa bộ quản trị vòng đời WebGL2 chuẩn chống giật trên cả GPU rời lẫn trình kết xuất phần mềm SwiftShader:

| Kỹ Thuật Tối Ưu / Engineering Guard | Chi Tiết Triển Khai Thực Tế / Concrete Implementation |
| :--- | :--- |
| **Chính sách 0 `PointLight`** | Tuyệt đối `0` `THREE.PointLight` trong toàn bộ cảnh và dàn thiết bị mật mã sống (được kiểm thử tự động trong `citadelActivityDirector.test.ts`). Chỉ sử dụng `HemisphereLight` + `DirectionalLight` chính + `DirectionalLight` viền + vật liệu phát sáng emissive. |
| **Phân tầng GPU tự động (`detectRenderTier`)** | Nhận diện `SwiftShader`, `llvmpipe`, `softpipe`, `Mesa`, `swrast` qua `WEBGL_debug_renderer_info` để tách 2 hồ sơ: `high-gpu` (`2048px` `PCFSoftShadowMap`, DPR tối đa `1.5`, thích ứng giảm bậc `hwDprScale` khi phát hiện 6 khung chậm liên tiếp `> 24ms`) và `balanced-swiftshader` (`maxDpr = 1.0`, `512px` `PCFShadowMap`). |
| **WebGL2 `fenceSync` & Nhịp Pacing** | Thiết lập `preserveDrawingBuffer: false`, chèn hàng rào đồng bộ `gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)` kiểm tra `SIGNALED` trước khung kế tiếp và nghỉ `140ms` (`swiftshaderMinFrameIntervalMs`) giữa các khung trên SwiftShader để giải phóng luồng compositor. |
| **Bóng Đổ Có Bộ Nhớ Đệm** | Trên SwiftShader tắt `shadowMap.autoUpdate = false` và chỉ bật `shadowMap.needsUpdate = true` qua `invalidateShadows()` khi trạng thái tấn công, ánh sáng hoặc pha thay đổi. |
| **Vòng Lặp Không Cấp Phát (Zero-Alloc rAF)** | Mọi vector, ma trận, quaternion và raycaster tái sử dụng từ `StageScratchPool`; `CitadelActivityDirector` ghi đè tại chỗ trên cùng một tham chiếu `CitadelDirectorSnapshot` (0 GC pause); bộ đếm FPS (`fpsPillRef`) và thẻ hover (`calloutRef`) ghi trực tiếp DOM không gọi React `setState` trong `rAF`. |
| **Cổng Tạm Dừng GPU Đa Tầng** | Tự động dừng `rAF` khi chuyển tab (`visibilitychange` / `document.hidden`), khi cuộn khỏi vùng nhìn (`IntersectionObserver` ngưỡng `0.05`), khi cuộn trang nhanh (`scrollingUntilMs = now + 220ms`), và **dừng 0% GPU khi mở Trình Đọc Tài Liệu** qua sự kiện `window.dispatchEvent(new CustomEvent('tvt:pause-bg-webgl', { detail: { paused } }))`. |
| **Vệ Sinh Compositor CSS (Rule 11 & 12)** | **Tuyệt đối `0` `backdrop-filter`** trong `src/styles.css`, dùng `overflow-x: clip`, `content-visibility: auto`, chống kẹt cuộn canvas (`enableZoom = false`), và bám trần đo FPS `<= 60` (bỏ qua 2 khung khởi động biên dịch shader). |

---

## 6. Bảo Mật OWASP Strict CSP & An Toàn Trình Đọc Tài Liệu

1. **Chính Sách Bảo Mật Nội Dung Nghiêm Ngặt (`web/index.html`):**
   ```text
   default-src 'self';
   script-src 'self';
   style-src 'self' 'unsafe-inline';
   font-src 'self' data:;
   img-src 'self' data: blob:;
   connect-src 'self';
   object-src 'none';
   base-uri 'self';
   form-action 'self';
   ```
2. **Không Phụ Thuộc CDN Ngoài (Zero External CDNs):** Không tải Google Fonts, không mã phân tích bên thứ ba, không `unsafe-eval`. Biểu tượng favicon được nhúng trực tiếp bằng SVG data URI hợp lệ.
3. **Chống XSS Tuyệt Đối (Zero SAST Hits):** Trình đọc tài liệu `ProjectDocsDrawer.tsx` chuyển đổi chuỗi Markdown từ Vite `?raw` sang cây **React JSX thuần** (hỗ trợ tiêu đề, danh sách có/không thứ tự, bảng, khối mã có viền, mã nội dòng và chữ đậm) — **0 `dangerouslySetInnerHTML`, 0 `innerHTML`, 0 `eval`, 0 `new Function`**, và **0 emoji/dingbat giao diện**. Toàn bộ ràng buộc này được khóa chặt trong `wave9Quality.test.ts`, `citadelActivityDirector.test.ts` và `projectDocs.test.ts`.
