# 03 // Tech Stack & Architecture — Hyperion Atelier v20.0 (Công Nghệ Bên Trong)

> Bản thiết kế kiến trúc nội bộ của **Hyperion Atelier v20.0**: từ phiên bản công nghệ thực tế trong `package.json`, đường ống đồ họa WebGL2/GLSL 0-PointLight đạt 60 FPS ổn định cả trên SwiftShader, chiến lược tách chunk Vite Rollup, hệ thống CI ma trận 32 job cho 16 hệ thống Monorepo, cho đến kỷ luật bảo mật OWASP Strict CSP.

---

## 1. Công Nghệ Cốt Lõi Thực Tế / Exact Verified Tech Stack

Trích xuất chính xác từ `package.json`, `tsconfig.json`, `vite.config.ts` và `.github/workflows/`:

| Tầng / Layer | Công Nghệ & Phiên Bản / Exact Dependency | Vai Trò Kiến Trúc / Architectural Role |
| :--- | :--- | :--- |
| **UI Runtime** | `react ^19.0.0`, `react-dom ^19.0.0` | Concurrent rendering (`startTransition`, `useDeferredValue`), `createPortal` cho modal/drawer |
| **3D Graphics Engine** | `three ^0.174.0` (`WebGLRenderer`, `PMREMGenerator`, `RoomEnvironment`) | Sân khấu WebGL2 bền bỉ 4 custom GLSL shaders + Thiên hà 68-star 3D Constellation |
| **Language & Strictness** | `typescript ~5.7.3` (`strict`, `noUnusedLocals`, `noUnusedParameters`, `ES2022`) | Kiểm soát kiểu tĩnh nghiêm ngặt không lỗi biên dịch (`tsc -b`) |
| **Bundler & CSS** | `vite ^6.2.2`, `@vitejs/plugin-react ^4.3.4`, `tailwindcss ^4.0.14`, `@tailwindcss/vite ^4.0.14` | Manual Rollup code-splitting, ES Module Web Worker, Zero-CDN Tailwind v4 CSS tokens |
| **Test Framework** | `vitest ^3.0.9` (engine `v3.2.7`) | Kiểm thử đơn vị, hồi quy 60 FPS, kiểm thử vật lý đa miền & SAST tự động |
| **Monorepo Backends** | `.NET 10.0` (`xUnit` Release) & `Python 3.12 FastAPI` (`pytest`) | 7 backend `.NET 10` + 9 backend `FastAPI` trong `systems/` + 49 repo độc lập |
| **CI/CD & Edge Delivery** | GitHub Actions (`Node 22`, `.NET 10`, `Python 3.12`) + GitHub Pages Static CDN | Triển khai tự động tại `tvt987.github.io` với `404.html` SPA fallback |

> **Chủ đích tinh giản Zero-Bloat:** Đã loại bỏ hoàn toàn `lenis` (không chiếm quyền cuộn trang gốc), loại bỏ `gsap` thừa, và loại bỏ 100% external font CDN (`fonts.googleapis.com` / `fonts.gstatic.com`) để đạt Strict OWASP CSP và độ trễ khởi tải tối thiểu.

---

## 2. Phân Rã Kiến Trúc Mô-Đun / Modular Architecture Breakdown

```text
hyperion-atelier/
|-- docs/                              # 4 standalone Wave 18 bilingual Markdown dossiers
|   |-- 01-project-overview.md
|   |-- 02-user-guide.md
|   |-- 03-tech-architecture.md
|   `-- 04-engineering-skills.md
|-- src/
|   |-- App.tsx                        # Root Living Portfolio OS orchestrator & modal pause hub
|   |-- index.css                      # Obsidian / Paper Monograph tokens, zero backdrop-filter
|   |-- docs/markdown.d.ts             # TypeScript declaration for Vite ?raw Markdown imports
|   |-- data/
|   |   |-- atelierContent.ts          # Single-source ECOSYSTEM_MANIFEST, 67 works, 8 API benchmarks
|   |   `-- proToolsCatalog.ts         # 38 Free Pro Tools v9.0 registry (22 Eng + 16 Biz)
|   |-- engines/                       # Pure TypeScript deterministic math & compute kernels
|   |   |-- simulationCore.ts          # Consistent Hash, Raft Quorum, HNSW 384-d + benchmark
|   |   |-- simulation.worker.ts       # Dedicated 60Hz off-main-thread Web Worker wrapper
|   |   |-- federatedCascadeKernel.ts  # 4-domain physics + 56-step KKT simplex + hardened ?cascade=
|   |   |-- aiTwinEngine.ts            # Chrome LanguageModel probe + 0ms BM25 RAG + JD Scorer
|   |   |-- constellationLayout.ts     # Deterministic 68-node 3D galaxy coordinates & 5 camera presets
|   |   |-- hyperionActivityDirector.ts # Deterministic 4-phase choreography, 4-stop tour & 6 probe specs
|   |   |-- hyperionAudioFoley.ts      # Opt-in procedural Web Audio command bridge foley (muted default)
|   |   |-- galleryFilter.ts           # Multi-facet filtering & wave/stack classification
|   |   |-- ambientAudio.ts / tactileAudio.ts / voicePilot.ts / themeTransition.ts / accentEngine.ts
|   |-- graphics/
|   |   `-- livingCommandBridgeActors.ts # HyperionNeuralGyroCore, 6 Probe Drones & Articulated HUD Wings
|   `-- components/                    # Eager hero shell + strictly lazy-loaded heavy drawers
|       |-- HeroShowcaseStage3D.tsx    # Persistent WebGL2 monoliths + 68-star orrery + API beacons
|       |-- EcosystemConstellation3D.tsx # Lazy 3D galaxy + interactive SVG fallback
|       |-- DistributedSystemsLab.tsx  # Lazy Canvas2D + Web Worker interactive compute lab
|       |-- GlobalCrisisWarRoomDrawer.tsx # Lazy 4-domain physics cascade drawer
|       |-- LiveInspectorDrawer.tsx    # Lazy sandboxed split-screen iframe inspector
|       |-- AskTinhModal.tsx / CommandPaletteModal.tsx / PlatformInspectorPopover.tsx
|       `-- ProjectDocsDrawer.tsx      # Lazy pure-React JSX Markdown dossier reader (Vite ?raw)
|-- systems/                           # 16 Wave 8-10 full-stack monorepo systems (API + Web + OpenAPI + Docker)
`-- .github/workflows/
    |-- ci-and-deploy.yml              # Root Vitest + tsc -b + Vite build -> GitHub Pages
    `-- wave8-systems-ci.yml           # 32-job matrix CI (7 .NET 10 + 9 FastAPI + 16 Web frontends)
```

---

## 3. Đường Ống WebGL2 60 FPS & Chiến Lược Chống Lag SwiftShader / 60 FPS WebGL2 & SwiftShader Anti-Lag Pipeline

Hyperion Atelier áp dụng kỷ luật đồ họa thời gian thực nghiêm ngặt, được khóa tự động bằng unit test trong `wave9Smoothness.test.ts` và `hyperionV20WarRoomAndPolish.test.ts`:

### A. 4 Custom GLSL Shaders & 0 PointLights / 0 MeshPhysicalMaterial
- **`ShowcasePrismSheenGLSL`**: Khôi phục chuẩn gamma sRGB cho các ảnh preview WebP cục bộ (`./previews/*.webp`), viền vát titan-obsidian kết hợp đường chỉ đồng hồng 18K và phản xạ quang học Fresnel.
- **`ConstellationOrbGLSL`**: Vẽ toàn bộ 68 ngôi sao trên một `InstancedMesh` duy nhất có màu theo từng stack (`USE_INSTANCING_COLOR`) và nhịp halo Fresnel.
- **`StarfieldLatticeGLSL`**: Sàn đài thiên văn hướng tâm kèm sóng quét radar và vòng phản chiếu specular dưới bệ đỡ.
- **`OrbitalTelemetryRingGLSL`**: Hai vòng quỹ đạo nghiêng siêu mảnh mang gói tin ánh sáng chuyển động ngược chiều.
- **Chiếu sáng, Vật liệu & Khí Cụ Command Bridge tối ưu:** Sử dụng `PMREMGenerator` + `RoomEnvironment` kết hợp duy nhất `2 DirectionalLight` + `1 HemisphereLight` (**0 `PointLight`**), 100% vật liệu `MeshStandardMaterial` / `MeshBasicMaterial` (**0 `MeshPhysicalMaterial`**), bản đồ đổ bóng `PCFShadowMap` với `autoUpdate = false` (chỉ cập nhật khi đổi mode). Trong `livingCommandBridgeActors.ts`, 24 vạch chia vernier đồng trên `innerVernierRing` và 24 gói tin quang học của `LiveSystemProbeFleet` đều dùng `InstancedMesh` (1 draw call mỗi nhóm), chia sẻ hình học/vật liệu cho 6 Drone và 2 cánh HUD khớp cơ với biến tạm cấp phát sẵn (0 allocation/frame).

### B. Cơ Chế Chống Lag Đa Tầng (Hardware + SwiftShader)
1. **Nhận diện GPU thực tế qua `WEBGL_debug_renderer_info`:** Tự động phân tầng giới hạn DPR (`SwiftShader: 0.72`, `Integrated GPU: 1.25`, `Discrete GPU: 1.5`) và số phân đoạn lưới (`radSeg`, `tubeSeg`). Trên GPU thật, bộ điều phối tự hạ bước DPR (`1.5 -> 1.25 -> 1.0 -> 0.85`) nếu `rawDtMs > 24ms` liên tục 6 khung hình.
2. **Non-blocking WebGL2 `fenceSync` Guard:** Dùng `gl.fenceSync` + `gl.clientWaitSync(..., 0, 0)` để không bao giờ xếp hàng lệnh GPU gây nghẽn compositor.
3. **Scroll-Burst GPU Throttle (`240ms`):** Khi người dùng cuộn bánh xe chuột nhanh, sân khấu WebGL2 nhường 100% băng thông cho compositor trình duyệt; sau đó tiếp tục mượt mà.
4. **Dừng Tuyệt Đối Khi Mở Modal / Ẩn Tab / Ra Khỏi Khung Nhìn:** Mọi vòng lặp WebGL2 và Canvas2D đều gắn `visibilitychange`, `IntersectionObserver`, `prefers-reduced-motion`, và lắng nghe sự kiện `tvt:pause-bg-webgl` (kích hoạt ngay khi mở *ProjectDocsDrawer*, *War-Room*, *Ask AI*, *Live Inspector*, hoặc *Cmd+K*) giúp GPU nền về `0%`.
5. **Chống Rò Rỉ Bộ Nhớ (0 WebGL Leaks) & Không Giật React:** Giải phóng khử trùng lặp qua `scene.traverse()` (`BufferGeometry`, `Material`, `Texture`, `PMREMGenerator`, `WebGLRenderer`). Nhãn đo FPS cập nhật trực tiếp qua `useRef` với chu kỳ `>= 500ms` (không gây re-render React 60Hz).
6. **Zero `backdrop-filter` & Zero SVG Filter Paint Thrash:** `.liquid-glass` dùng nền đặc độ tương phản cao thay cho `backdrop-filter: blur(...)`, loại bỏ `<feGaussianBlur>` / `<feTurbulence>`, và dùng `content-visibility: auto` trên 67 thẻ dự án (`flagship-card-slot`).

---

## 4. Chiến Lược Tách Chunk & Kiến Trúc Monorepo 16 Hệ Thống / Code-Splitting & 16-System Matrix Monorepo

### Rollup `manualChunks` (`vite.config.ts`)
- **`react`**: Tách riêng `react`, `react-dom`, `scheduler` tối ưu bộ nhớ đệm trình duyệt.
- **`three`**: Tách riêng `three` và `HeroShowcaseStage3D` tải lười sau khung hình đầu tiên.
- **`data`**: Chứa `atelierContent`, `proToolsCatalog` và các engine nhẹ.
- **`crisis-war-room`**: Tách riêng `GlobalCrisisWarRoomDrawer` + `federatedCascadeKernel` (`0 B` tải ban đầu).
- **`workbench-deep`**: Nhóm các mô-đun tương tác sâu (`AskTinhModal`, `CommandPaletteModal`, `DistributedSystemsLab`, `LiveInspectorDrawer`, `PlatformInspectorPopover`, `WebGpuAmbientField`, `NavierStokesFluidCanvas`).
- **Async Wave 18 Docs Chunk**: `ProjectDocsDrawer.tsx` cùng 4 tệp `.md?raw` được nạp động chỉ khi người dùng nhấn nút `Docs`, bảo toàn nguyên vẹn ngân sách bundle khởi tạo `T=0`.

### GitHub Actions 32-Job Matrix CI (`wave8-systems-ci.yml`)
Mỗi lần đẩy mã vào `systems/**`, GitHub Actions chạy song song với `fail-fast: false`:
- **7 jobs `.NET 10 Backend`**: `dotnet test --configuration Release --nologo` (`chrono-consensus-bft`, `ledger-sepa-iso`, `atlas-rail-etcs`, `forge-k8s-scheduler`, `nexus-gpu-raycluster`, `aegis-zero-trust-iam`, `novamart-commerce`).
- **9 jobs `Python 3.12 Backend`**: `PYTHONPATH=. pytest -q` (`pyro-wildfire-twin`, `cortex-neuro-bci`, `stratos-drone-swarm`, `echo-sonar-ocean`, `prism-color-cinema`, `aurora-fusion-tokamak`, `quake-seismic-twin`, `synapse-robotics-ik`, `helios-climate-grid`).
- **16 jobs `Web Frontend`**: `npm ci && npm test && npm run build` trên Node 22.

---

## 5. Bảo Mật OWASP & Chuẩn An Toàn Mã Nguồn / OWASP Strict CSP & SAST Hardening

- **Strict Content Security Policy (`index.html`):**
  ```text
  default-src 'self';
  script-src 'self' 'inline-speculation-rules';
  style-src 'self' 'unsafe-inline';
  font-src 'self' data:;
  img-src 'self' data: blob:;
  frame-src 'self' https://tvt987.github.io;
  connect-src 'self' https://api.github.com;
  worker-src 'self' blob:;
  object-src 'none';
  base-uri 'self';
  ```
- **Zero Unsafe Sinks (đã kiểm định tự động trong CI):** Cấm tuyệt đối `dangerouslySetInnerHTML`, `.innerHTML =`, `eval(`, `new Function(`. Trình đọc tài liệu `ProjectDocsDrawer.tsx` phân tích cú pháp Markdown và dựng hoàn toàn bằng cây phần tử React JSX an toàn.
- **Anti-Prototype-Pollution Deep-Link Codec:** Hàm `decodeCascadeState()` và `buildCascadeDeepLink()` từ chối khóa `__proto__` / `constructor` / `prototype`, giới hạn biên số hữu hạn và chỉ cho phép chuyển hướng tới tập slug nằm trong allowlist `CASCADE_TARGET_SLUGS`.
