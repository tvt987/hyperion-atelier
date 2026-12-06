# 03 - Công Nghệ Bên Trong / Tech Stack & Architecture

## Kiến Trúc Toàn Diện, Đồ Họa WebGL2 60 FPS & An Toàn Ứng Dụng (Technical Architecture Deep-Dive)

Tài liệu này phân tích chính xác ngăn xếp công nghệ, kiến trúc mô-đun full-stack, các bộ giải vật lý - đồ họa tùy biến, chiến lược giữ mượt 60 FPS trên cả GPU thực lẫn SwiftShader và lớp phòng thủ bảo mật OWASP đang vận hành trong `quake-seismic-twin`.

---

## 1. Ngăn Xếp Công Nghệ Chính Xác (Verified Tech Stack)

Toàn bộ phiên bản dưới đây được trích xuất trực tiếp từ `web/package.json`, `services/seismic-physics-python/requirements.txt`, `openapi/openapi.yaml`, `docker-compose.yml` và `.github/workflows/ci-and-deploy.yml`:

| Tầng hệ thống / Layer | Công nghệ & Phiên bản chính xác | Vai trò kiến trúc / Responsibility |
| :--- | :--- | :--- |
| **Frontend UI & Typing** | `React 19.0.0`, `React DOM 19.0.0`, `TypeScript 5.7.3` (strict mode) | Sân khấu 3D bền vững, 4 ngăn phân tích lazy-load, trình đọc tài liệu JSX thuần |
| **Build & Bundling** | `Vite 6.2.0`, `@vitejs/plugin-react 4.3.4`, `es2022` | Đường dẫn tương đối `base: './'`, chia chunk `manualChunks` chuẩn hóa đường dẫn Windows |
| **3D Rendering Engine** | `Three.js 0.174.0`, `OrbitControls`, `WebGL2`, Custom `GLSL` | Mặt cắt địa tầng ven biển 3D, `SkyDiurnalPMREM` IBL, 6+ shader tùy biến, `LivingSeismicActors` |
| **Backend Microservice** | `Python 3.12`, `FastAPI >=0.115.0`, `Pydantic >=2.7.0`, `Uvicorn >=0.30.0` | 6 REST endpoints chuẩn `OpenAPI 3.1.0` tại cổng `8059`, CORS kiểm soát chặt |
| **Testing & Parity** | `Vitest 3.0.9` (FE), `Pytest >=8.0.0` + `HTTPX >=0.27.0` (BE), `Playwright` | 106+ test FE + test BE đối chiếu cùng `tests/golden_vectors.json` + QA thị giác `1440x900` & `390x844` |
| **Container & CI/CD** | `Docker Compose`, `Node 22 Alpine`, `GitHub Actions` | Healthcheck tự động trên `/api/v1/health`, tự động build & deploy lên GitHub Pages |

---

## 2. Kiến Trúc Mô-Đun Full-Stack & Đồng Bộ 1:1 (Modular Architecture)

```text
+-----------------------------------------------------------------------------+
|  quake-seismic-twin Monorepo                                                |
|                                                                             |
|  [Browser SPA: web/src/]                 [FastAPI Service: services/.../]   |
|   App.tsx (A3 Persistent Theater)         app/main.py (OpenAPI 3.1.0 :8059) |
|    |-- apiClient.ts (Twin | ?api=live) ------> /api/v1/health               |
|    |-- engine/seismicPhysics.ts  <== 1:1 ==>   /api/v1/simulate-rupture     |
|    |-- engine/seismicAnalytics.ts   Parity     /api/v1/early-warning        |
|    |-- engine/deterministicReplayCodec.ts      /api/v1/building-isolation   |
|    |-- engine/seismicActivityDirector.ts       /api/v1/optimize-isolation   |
|    |-- components/Seismic3DViewport.tsx        /api/v1/export-quakeml       |
|    |    |-- engine/seismicBasin3dEngine.ts           |                      |
|    |    |-- graphics/studioStageRuntime.ts           v                      |
|    |    |-- graphics/livingSeismicActors.ts   [Shared Golden Contract]      |
|    |    |-- graphics/seismicShaders.ts        tests/golden_vectors.json     |
|    |    |-- graphics/glslShaderLibrary.ts     (6 scenarios + SHA-256 XML)   |
|    |-- components/ObservatoryWorkbenchDrawer.tsx (lazy workbench-deep)      |
|    |-- components/ProjectDocsDrawer.tsx          (lazy pure-JSX docs)       |
+-----------------------------------------------------------------------------+
```

### Đặc tả 6 REST Endpoints (`services/seismic-physics-python/app/main.py`)
- `GET /api/v1/health`: Trạng thái dịch vụ `quake-seismic-physics` v`4.0.0` và danh mục chuẩn địa vật lý hỗ trợ.
- `POST /api/v1/simulate-rupture`: Nguồn đứt gãy Hanks-Kanamori, Brune stress drop, GMPE `Vs30` và 14 điểm suy hao `5 - 200 km`.
- `POST /api/v1/early-warning`: Thời điểm đến sóng P/S/mặt, vùng mù chấn tâm, 5 hành động tự ngắt và gia tốc đồ `Z/N/E` 180 mẫu.
- `POST /api/v1/building-isolation`: Đáp ứng MDOF từng tầng (ngàm cứng vs LRB), trạng thái hư hại `FEMA 356` và phổ gia tốc 40 điểm.
- `POST /api/v1/optimize-isolation`: Quét Pareto 45 tổ hợp (`9 chu kỳ Tb: 2.0 - 3.6 s` x `5 độ cản: 12% - 28%`) theo ràng buộc khe hào.
- `POST /api/v1/export-quakeml`: Tạo `QuakeML 1.2 XML`, `RFC 7946 GeoJSON ShakeMap` và mã băm xác thực `SHA-256`.

---

## 3. Động Cơ Vật Lý Địa Chấn & Động Lực Học Kết Cấu (Physics & MDOF Core)

Cả `services/seismic-physics-python/app/physics.py` và `web/src/engine/seismicPhysics.ts` triển khai chính xác cùng chuỗi công thức (được ghi nhận trong `ADR-001` và `ADR-002`):

1. **Nguồn đứt gãy Hanks & Kanamori (1979):**
   - `M0 [N.m] = mu * L * W * D`, đổi sang `dyn.cm` (`* 10^7`), suy ra `Mw = (2/3) * log10(M0_dyn_cm) - 10.7`.
   - Năng lượng bức xạ `log10(Es [J]) = 1.5 * Mw + 4.8`, thời gian lan truyền đứt gãy `tau_r = L / (0.8 * Vs)`, ứng suất sụt Brune `delta_sigma = (7/16) * (M0 / r_eq^3)`.
2. **NGA-West2 `Vs30` GMPE & Worden et al. (2012) MMI:**
   - Tính `ln(PGA_rock)` tại đá gốc tham chiếu `Vs30 = 760 m/s` có bão hòa gần đứt gãy `h_sat(Mw)`, suy giảm hình học `-1.22 * ln(R_eff)`, tiêu tán không đàn hồi `-0.0035 * R_eff` và hệ số cơ chế đứt gãy (`reverse: +0.14`, `strike_slip: 0.0`, `normal: -0.09`).
   - Hệ số khuếch đại nền đất phi tuyến: `A_lin = (760 / Vs30)^0.42`, điều biến bởi giảm chấn biến dạng lớn `f_nl = 1 / (1 + 0.45 * PGA_rock * s_soil)`.
   - Kết hợp `MMI = 0.45 * MMI_pga + 0.55 * MMI_pgv` giới hạn trong `[1.0, 10.0]` (`I - X`).
3. **MDOF Tháp Ngàm Cứng vs Cách Chấn Gốc LRB:**
   - Chu kỳ ngàm cứng `T_fixed = 0.085 * N^0.88` (`zeta = 5%`); chu kỳ cách chấn `T_iso = sqrt(T_fixed^2 + T_b^2)` (`zeta_b = 10% - 32%`).
   - Dạng dao động cơ bản cắt-uốn `phi(z) = sin(0.5 * pi * z / H)`, tính trực tiếp chuyển vị từng tầng, độ lệch tầng phần trăm, gia tốc sàn, hành trình gối LRB và yêu cầu khe hào `1.25x`.

---

## 4. Đường Ống Đồ Họa 3D & Custom GLSL Shaders

`SeismicBasin3DEngine` (`web/src/engine/seismicBasin3dEngine.ts`) xây dựng khối địa tầng cắt lát ven biển kích thước `64 x 44 x 17.5` đơn vị thế giới kết hợp các kỹ thuật đồ họa thời gian thực:

- **Hình học thủ tục chuẩn hóa UV (`seismicGeometryBuilders.ts`):** Bề mặt địa hình bồn địa `96 x 68` đỉnh (`<= 112x112` hard cap), váy cắt lát 4 mặt kín nước (`createWatertightCutawaySkirtGeometry`), sàn vát cạnh có chiếu UV phẳng `normalizePlanarBoxUvs` loại bỏ hoàn toàn vết sọc aliasing, mũi đất xa bờ, cây thông 3 tầng và tàu khảo sát.
- **DataTexture nung sẵn 1 lần (`bakeCrustalTerrainDataTextures`):** Nung độ cao, độ dốc, độ mềm phù sa `Vs30` và lưới đường đô thị vào texture `256x256` RGBA ngay lúc khởi tạo để fragment shader không phải tính đa quãng nhiễu địa hình trên từng pixel.
- **6+ Custom GLSL Shaders tích hợp chuẩn ACES ToneMapping & sRGB Output:**
  - `SeismicWavefieldGLSL`: Lan truyền vòng sóng P/S, bản đồ nhiệt ShakeMap và lớp nền `Vs30` trên bề mặt bồn địa.
  - `CrustalStrataCutawayGLSL`: Địa tầng trầm tích - đá móng trên 4 vách cắt lát ngầm.
  - `DistantHeadlandGLSL`: Dãy núi ven bờ xa với sương mù khí quyển đồng bộ.
  - `WaterFresnelGLSL` & `BayWaterCutawayGLSL`: Sóng Gerstner 4 quãng đạo hàm giải tích, phản chiếu Schlick Fresnel, vệt sóng chữ V Kelvin từ tàu khảo sát và mặt cắt nước vịnh kín nước.
  - `AtmosphericSkyGLSL`, `InteriorParallaxGLSL`, `VolumetricFieldGLSL`: Bầu trời theo 4 khung giờ kết hợp `SkyDiurnalPMREM` IBL, cửa sổ nội thất parallax cho 18 cao ốc ven vịnh và lớp vỏ đo biến dạng X-Ray.
- **InstancedMesh & Procedural PBR (`proceduralPbrFoundry.ts`):** 6 bộ PBR `256x256` sinh thủ tục (bê tông kiến trúc, đá travertine, titan xước, đồng, obsidian, khung kính) và mảng `InstancedMesh` cho tối đa 24 tầng của hai tòa tháp nhằm tối thiểu hóa số draw calls.

---

## 5. Chiến Lược Chống Lag 60 FPS & Gia Cố SwiftShader (Performance Hardening)

`StudioStageRuntime` (`web/src/graphics/studioStageRuntime.ts`) thực thi kỷ luật mượt tuyệt đối trên cả GPU rời, GPU tích hợp lẫn bộ dựng phần mềm SwiftShader:

1. **0 đèn `PointLight` trong toàn bộ cảnh 3D:** Ánh sáng sử dụng đúng 2 `DirectionalLight` (mặt trời có đổ bóng + mặt trăng không đổ bóng), 1 `HemisphereLight`, bản đồ môi trường `SkyDiurnalPMREM` và vật liệu PBR `emissive`. Kiểm thử `seismicActivityDirector.test.ts` khóa cứng `pointLightCount === 0`.
2. **Đồng bộ hàng đợi GPU WebGL2 `fenceSync` + `clientWaitSync`:** Đảm bảo tại mọi thời điểm chỉ có tối đa `<= 1` khung hình GPU đang chờ xử lý, triệt tiêu nghẽn hàng đợi lệnh.
3. **Bóng đổ lưu đệm theo khóa thay đổi (`shadowMap.autoUpdate = false`):** Chỉ cập nhật lại shadow map khi khung giờ ánh sáng hoặc số tầng tòa nhà thay đổi; không bao giờ vẽ lại bóng đổ theo nhịp đồng hồ sóng.
4. **Phân tầng phần cứng tự động (`high-gpu` vs `balanced-swiftshader`):**
   - Trên GPU thực: `maxDpr` `1.25 - 1.5` (tự động hạ nấc `1.0 -> 0.85 -> 0.72` nếu chuỗi 6 khung hình chậm liên tiếp, không bao giờ rơi bẫy xuống chế độ phần mềm).
   - Trên SwiftShader/phần mềm: `maxDpr = 0.5`, nhịp tối thiểu `380 ms`, nhường luồng chính `460 ms` khi người dùng bấm nút/kéo slider và `560 ms` khi cuộn trang để giao diện DOM phản hồi `< 18 ms`.
5. **Không gọi React `setState` liên tục trong `requestAnimationFrame`:** Đồng hồ `T+`, thanh trượt và huy hiệu pha cập nhật trực tiếp qua DOM refs (`clockTextRef`, `dockClockRef`, `dockScrubberRef`, `phasePillRef`).
6. **Tạm dừng tự động & dọn sạch VRAM:** Tự dừng `rAF` khi chuyển tab (`visibilitychange`), khuất khung nhìn (`IntersectionObserver` ngưỡng `0.05`) hoặc mở hộp thoại (`tvt:pause-bg-webgl`), và giải phóng toàn bộ geometry/material/texture qua `DisposableRegistry`.

---

## 6. Bảo Mật OWASP, Chia Chunk Tối Ưu & Toàn Vẹn Replay (Security & Bundling)

- **Strict OWASP CSP (`web/index.html`):**
  `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'` — tuyệt đối không `unsafe-eval`, không CDN bên ngoài.
- **Zero-SAST & Zero-Blur Discipline:** Kiểm thử tự động cấm tuyệt đối `dangerouslySetInnerHTML`, `.innerHTML =`, `.outerHTML =`, `document.write`, `eval`, `new Function`, `backdrop-filter` và `scroll-behavior: smooth`. Trình đọc tài liệu `ProjectDocsDrawer.tsx` phân tích Markdown sang thuần cây phần tử React JSX.
- **Chống giả mạo `?replay=` (`deterministicReplayCodec.ts`):** Dùng `SplitMix32` + dấu vân tay `FNV-1a`, chuẩn hóa số nguyên micro-JSON, lọc khóa chống Prototype Pollution (`__proto__`, `constructor`, `prototype`), và kiểm tra chữ ký `WebCrypto SHA-256` bằng so sánh hằng thời gian (`timingSafeHexEqual`).
- **Tách chunk Vite `manualChunks` (`vite.config.ts`):** Cô lập `three-vendor`, `react-vendor`, `graphics-aaa`, `workbench-deep` và tải lười `ProjectDocsDrawer` (`React.lazy` + `<Suspense fallback={null}>`) nên gói tải ban đầu T=0 giữ nguyên độ gọn ~`33 kB`.
