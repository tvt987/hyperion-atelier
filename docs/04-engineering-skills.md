# 04 // Engineering Skills Matrix — Hyperion Atelier v20.0 (Kỹ Năng Kỹ Thuật Đã Dùng)

> Ma trận năng lực **Principal Solution Architect & Full-Stack / Applied AI / Graphics Engineer** được chứng minh trực tiếp trong mã nguồn của **Hyperion Atelier v20.0** và toàn bộ hệ sinh thái **68 ứng dụng live (65 hệ thống Full-Stack .NET 10 & Python FastAPI)**.

---

## 1. Kiến Trúc Hệ Thống & Thiết Kế Chịu Tải / Solution Architecture & Distributed Systems

| Năng Lực / Engineering Skill | Bằng Chứng Cụ Thể Trong Dự Án / Concrete Codebase Evidence | Tầm Ảnh Hưởng / Impact |
| :--- | :--- | :--- |
| **Monorepo & Multi-Repo Governance** | Quản lý đồng nhất `49` repo độc lập + `16` hệ thống trong `systems/` qua một `ECOSYSTEM_MANIFEST` duy nhất và pipeline 32-job Matrix CI | Đồng bộ 68 app live và 10,989+ test CI không lệch cấu hình |
| **High-Concurrency & Distributed Algorithms** | Hiện thực thuần xác định trong `src/engines/simulationCore.ts`: Consistent Hashing (`8` shards x `12` FNV-1a vnodes), Raft 5-node Quorum + CP split-brain halt, HNSW 3-layer 384-d beam search | Chạy thật ở 60Hz trong Dedicated Web Worker và phủ 100% unit test Vitest |
| **Enterprise Production Heritage** | Kết nối kinh nghiệm thực chiến Con Cung (`700+` siêu thị, `.NET 8/10`, Dapper, SQL Server, Redis Lua atomic quota, Keycloak OIDC, `5,000+ RPS`) vào kiến trúc 38 dịch vụ `.NET 10` | 7/8 endpoint đo thực tế đạt P50 từ `1.26ms` tới `1.95ms` |
| **Federated Cross-Domain Modeling** | `src/engines/federatedCascadeKernel.ts` liên kết toán học quang học SMF-28 (`n_g = 1.4682`), định luật lập phương Admiralty (`v^3`), IMO CII + EU CBAM 2026 và tối ưu KKT Capped Simplex (`56`-step water-filling bisection, sai số `< 1e-14`) | Chứng minh khả năng chuyển hóa yêu cầu liên ngành thành mô hình định lượng chính xác |
| **Micro-Frontend & Sandboxed Embedding** | `LiveInspectorDrawer.tsx` nạp trực tiếp các hệ thống triển khai độc lập với `sandbox="allow-scripts allow-same-origin allow-forms"` và 3 viewport preset | Thẩm định trực quan 67 hệ thống mà không rời khỏi Hub |

---

## 2. Đồ Họa Thời Gian Thực, Toán Học 3D & Hiệu Năng / Real-Time 3D Graphics, Math & Performance Engineering

- **Three.js WebGL2, Custom GLSL & Khí Cụ 3D Khớp Cơ (`HeroShowcaseStage3D.tsx`, `livingCommandBridgeActors.ts`):**
  - Viết trực tiếp 4 bộ Vertex/Fragment GLSL shaders (`SHOWCASE_PRISM`, `CONSTELLATION_ORB`, `STARFIELD_LATTICE`, `ORBITAL_RING`) xử lý Fresnel, specular sweep, phục hồi sRGB gamma và `InstancedMesh` color instancing.
  - Điêu khắc 3 cụm khí cụ 3D phi-nhân-vật chuẩn bối cảnh trong `livingCommandBridgeActors.ts`: *HyperionNeuralGyroCore* (gimbal 3 trục `outerGimbal`/`midGimbal`/`innerVernierRing` kèm 24 vạch `InstancedMesh`, lõi pha lê đa diện, cặp vòng flux lục bảo/cyan & cột phát quang), *LiveSystemProbeFleet* (6 drone quỹ đạo obsidian-vàng champagne có raycast tương tác & 24 gói tin `InstancedMesh`), và *ArticulatedTelemetryHudWings* (cặp cánh HUD khớp servo hiển thị `CanvasTexture` thời gian thực cùng cặp cánh tay hiệu chuẩn quang học).
  - Tạo hình học cong tham số (`createCurvedMonolithGeometry`, `createCurvedChassisGeometry`) và bản đồ PBR thủ tục trên Canvas (`brushed titanium`, `radial roughness`, `micro-grid normal`).
  - Thiết lập ánh sáng studio `PMREMGenerator` + `RoomEnvironment` với **0 `PointLight`** và **0 `MeshPhysicalMaterial`**.
- **60 FPS Frame-Pacing & SwiftShader Anti-Lag Engineering:**
  - Chặn tốc độ theo khung hình (`dt = Math.min(0.05, ...)`) và giảm chấn hàm mũ `1 - Math.exp(-k * dt)` chống bug chạy nhanh gấp đôi trên màn hình 120Hz/144Hz.
  - Quản lý đồng bộ GPU không chặn bằng WebGL2 `fenceSync` / `clientWaitSync`, adaptive DPR stepping (`1.5 -> 1.25 -> 1.0 -> 0.85`), scroll-burst throttle `240ms`, và cơ chế dừng nền tức thì qua sự kiện `tvt:pause-bg-webgl`.
  - Lưu cache `getBoundingClientRect()` với cờ `rectDirty` tránh layout thrashing trên `pointermove`; cập nhật FPS trực tiếp vào DOM ref (`>= 500ms`) không tạo React re-render 60Hz.
- **Tối Ưu Trình Duyệt Hiện Đại (Modern Web Platform APIs):**
  - Áp dụng đồng bộ **11 Browser APIs**: WebGPU WGSL Compute (`webgpuShaders.ts`), WebGL2 Navier-Stokes FBO (`NavierStokesFluidCanvas.tsx`), View Transitions API (`themeTransition.ts`), Native HTML Popover + CSS Anchor Positioning (`PlatformInspectorPopover.tsx`), CSS Scroll-Driven Animations (`animation-timeline: scroll()`), Speculation Rules prefetch (`index.html`), Web Speech API (`voicePilot.ts`), Procedural Spatial Web Audio DSP (`ambientAudio.ts`, `tactileAudio.ts`), EyeDropper API (`accentEngine.ts`), và `content-visibility: auto`.

---

## 3. AI Ứng Dụng & Kỹ Thuật Truy Hồi / Applied AI, Hybrid RAG & Protocols

- **On-Device AI + Deterministic Fallback (`aiTwinEngine.ts`):**
  - Dò khả năng `LanguageModel` của Chrome Built-in AI (`chrome-nano`) và vận hành bộ truy hồi cục bộ **Hybrid BM25 RAG** phản hồi 0ms khi ngoại tuyến hoặc trình duyệt chưa bật Nano.
  - Xây dựng bộ chấm điểm khớp JD (`analyzeJdFit`) và bộ xếp hạng Top 5 hệ thống thực tế (`matchTopProvenSystems`) tự động sinh tài liệu Markdown Proposal hoàn chỉnh kèm bằng chứng CI.
- **Hệ Sinh Thái AI Chuyên Sâu (27 dịch vụ Python 3.12 FastAPI):**
  - Bao phủ toàn chuỗi AI hiện đại: MCP Server 2.0, A2A Protocol, AG-UI SSE, LangGraph multi-agent orchestration, Hybrid RAG (`BM25 + Dense + RRF`), Qdrant vector search, OWASP LLM01/ASI agent firewall (`sentinel-agent-firewall`), GPU roofline / NVL72 training fabric (`nexus-gpu-raycluster`, `tensor-roofline-studio`), và sinh học cấu trúc 3D (`helix-protein-forge`).

---

## 4. Thiết Kế UI/UX, React 19 & Bảo Mật Ứng Dụng / React 19 Architecture, UI/UX & Application Security

- **React 19 Concurrent & Aggressive Lazy-Splitting:**
  - Tách 10 mô-đun nặng bằng `React.lazy` + `<Suspense fallback={null}>` (bao gồm cả `ProjectDocsDrawer` ở Wave 18) kết hợp Rollup `manualChunks` giữ gói khởi tạo cực nhẹ.
  - Sử dụng `useDeferredValue` và `startTransition` trên bộ lọc 67 hệ thống và thanh trượt vật lý War-Room để đầu vào bàn phím/chuột không bao giờ bị trễ.
- **Song Ngữ & Hai Bề Mặt Thiết Kế (Obsidian Dark + Swiss Paper Monograph Light):**
  - Hệ thống CSS Custom Properties đầy đủ cho độ tương phản cao trên cả hai nền tối/sáng, hỗ trợ `prefers-reduced-motion` và thiết kế đáp ứng `0px` tràn ngang từ mobile `390px` đến desktop `1440px+`.
- **An Toàn Ứng Dụng (OWASP & Pure-JSX Rendering):**
  - Trình đọc tài liệu `ProjectDocsDrawer.tsx` cài đặt bộ phân tích cú pháp Markdown (tiêu đề, bảng, danh sách, khối mã, in đậm, mã nội dòng) xuất **100% React JSX** — không dùng `dangerouslySetInnerHTML`, không phụ thuộc thư viện phân tích ngoài, miễn nhiễm XSS theo thiết kế.
  - Làm cứng bộ giải mã URL `?cascade=` chống Prototype Pollution và ép Strict CSP tại `index.html`.

---

## 5. Kỷ Luật Kiểm Thử & Vận Hành CI/CD / Testing Rigor, Visual QA & DevOps

| Lớp Kiểm Định / Verification Layer | Công Cụ & Tập Tin / Tooling & Suites | Quy Tắc Khóa Chặn / Enforced Gates |
| :--- | :--- | :--- |
| **Algorithm & Physics Unit Tests** | `simulationCore.test.ts`, `atelierV4.test.ts`, `atelierV5.test.ts`, `galleryFilter.test.ts` | Khóa chính xác thuật toán Consistent Hash, Raft, HNSW, AI Twin RAG, JD Fit, Voice Pilot, 8 API benchmarks |
| **Smoothness & SAST Regression Gates** | `wave9Smoothness.test.ts`, `hyperionV20WarRoomAndPolish.test.ts` | Cấm emoji/dingbat UI, cấm `+= 0.016`, cấm `PointLight`/`MeshPhysicalMaterial`/`backdrop-blur`, cấm `eval`/`innerHTML`, khóa `visibilitychange` + `IntersectionObserver` + `scene.traverse()` dispose |
| **Ecosystem & Docs Integrity Gates** | `livingPortfolioOsV18.test.ts`, `projectDocs.test.ts` | Kiểm chứng tồn tại thực tế 68 ảnh WebP `> 10 kB`, 16 hệ thống Monorepo (`OpenAPI` + `Docker` + lockfile), và kiểm chứng 4 tài liệu Markdown Wave 18 sạch 100% |
| **Automated Playwright Visual QA** | Headless Chromium SwiftShader (`1440x900` + `390x844`) | Xác nhận `0` console/page errors, `0px` horizontal overflow desktop/mobile, và thẩm định ảnh chụp thực tế bằng mắt |
| **Multi-Runtime GitHub Actions** | `ci-and-deploy.yml` + `wave8-systems-ci.yml` | Build + Test tự động trên `Node 22`, `.NET 10`, `Python 3.12` và triển khai zero-downtime lên GitHub Pages |
