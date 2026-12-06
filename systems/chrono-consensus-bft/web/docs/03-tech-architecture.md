# 03 — Công Nghệ Bên Trong / Tech Stack & Architecture

> Tài liệu này trình bày chi tiết toàn bộ ngăn xếp công nghệ (đúng phiên bản thực tế), kiến trúc monorepo hai tầng `.NET 10` + `React 19 / Three.js`, các động cơ đồng thuận/mật mã 1:1, 5 bộ đổ bóng GLSL tùy biến, chiến lược giữ mượt 60 FPS trên cả GPU thật lẫn SwiftShader, và tiêu chuẩn bảo mật OWASP CSP.
>
> This document details the exact production tech stack, dual-runtime `.NET 10` + `React 19 / Three.js` monorepo architecture, 1:1 deterministic consensus and HLC engines, 5 custom GLSL shaders, hardware/SwiftShader 60 FPS anti-lag architecture, and strict OWASP CSP posture.

---

## 1. Ngăn Xếp Công Nghệ Chính Xác / Exact Tech Stack Versions

| Tầng / Layer | Công Nghệ / Technology | Phiên Bản / Version | Vai Trò & Cấu Hình Thực Tế / Verified Role |
| :--- | :--- | :--- | :--- |
| **Frontend UI** | `react`, `react-dom` | `^19.0.0` | Giao diện điều khiển phản ứng tức thời, `React.lazy` + `Suspense`, `createPortal` cho modal tài liệu. |
| **3D Graphics** | `three`, `@types/three` | `^0.174.0` | Đài quan sát WebGL2, `OrbitControls`, `InstancedMesh`, 5 `ShaderMaterial` GLSL, 7 bộ PBR `DataTexture`, 3 PMREM IBL. |
| **Ngôn Ngữ Web** | `typescript` | `^5.8.2` | `strict: true`, `noUnusedLocals: true`, `noUnusedParameters: true`, `noFallthroughCasesInSwitch: true`, target `ES2022`. |
| **Build & Bundler** | `vite`, `@vitejs/plugin-react` | `^6.2.2`, `^4.3.4` | `base: './'`, `sourcemap: false`, chuẩn hóa đường dẫn Windows trong `manualChunks`, tải `.md?raw` lazy. |
| **Kiểm Thử Web** | `vitest` | `^3.0.9` (runtime `3.2.7`) | 8 bộ test (`140+` assertions) phủ thuật toán BFT, HLC, Golden Vectors, quy tắc mượt Wave 11–18 và tài liệu. |
| **Backend API** | `.NET 10` (`net10.0`) | ASP.NET Core Minimal API | `ChronoBft.Api`: `<TreatWarningsAsErrors>true</TreatWarningsAsErrors>`, `<AnalysisLevel>latest</AnalysisLevel>`, 6 REST endpoints, 85 xUnit tests. |
| **Đặc Tả & Hạ Tầng** | OpenAPI, Docker, GitHub Actions | `OpenAPI 3.1.0`, `Node 22`, `dotnet 10.0` | `openapi/openapi.yaml`, multi-stage container phi-root (`USER app`, cổng `5053`, `HEALTHCHECK`), CI/CD deploy GitHub Pages. |

---

## 2. Kiến Trúc Monorepo & Bản Sao Song Hành / Monorepo Architecture

```text
chrono-consensus-bft/
├── services/bft-consensus-dotnet/      # .NET 10 Minimal API + 85 xUnit unit/integration tests
│   ├── src/ChronoBft.Api/
│   │   ├── Program.cs                  # 6 REST endpoints + CORS policy + DI Singletons
│   │   ├── Models/BftModels.cs         # Immutable protocol record contracts
│   │   └── Engine/                     # BftConsensusEngine, BftCryptography, HybridLogicalClock,
│   │                                   # PartitionAnalyzer, EvidenceExporter
│   └── Dockerfile                      # Multi-stage net10.0 SDK -> aspnet:10.0 non-root runtime
├── tests/golden_vectors.json           # Shared C# <-> TypeScript byte-exact parity vectors
├── openapi/openapi.yaml                # OpenAPI 3.1.0 formal schema specification
├── docs/                               # Repo-root ADRs (ADR-001, ADR-002) + 4 Wave 18 Dossier docs
└── web/                                # Vite 6 + React 19 + Three.js 3D Observatory
    ├── docs/                           # 4 standalone bilingual Markdown docs (mirrored 1:1 with root docs/)
    └── src/
        ├── engine/                     # 1:1 TypeScript twin (bftEngine, crypto, hlc, partitionMatrix, evidenceExport)
        ├── engines/                    # consensusActivityDirector.ts (4-phase Living World choreography FSM)
        ├── graphics/                   # ConsensusObservatoryScene, livingConsensusActors, bftShaders,
        │                               # proceduralPbrFoundry, proceduralPmrem, studioStageRuntime,
        │                               # clientPerfTelemetryGuard
        ├── components/                 # HeaderBar, ControlRail, ConsensusObservatoryStage,
        │                               # WorkbenchDeep (lazy), AnalyticsCharts, ProjectDocsDrawer (lazy)
        ├── i18n/translations.ts        # 100% key-parity EN/VI dictionary (0 UI emojis)
        └── styles/tokens.css           # Obsidian + Swiss Daylight CSS variables (0 backdrop-filter)
```

### Bề Mặt REST API Backend (`.NET 10` — `Program.cs`)

| Phương Thức | Đường Dẫn / Endpoint | Engine Xử Lý / Singleton Service | Chức Năng / Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/health` | `Program.cs` | Kiểm tra sức khỏe dịch vụ, phiên bản `3.0.0`, bất biến `n >= 3f + 1` và luật Quorum kép. |
| `POST` | `/api/v1/run-round` | `BftConsensusEngine` | Chạy 1 vòng HotStuff 3-Chain xác định (`PREPARE -> PRE_COMMIT -> COMMIT -> DECIDE`) kèm tùy chọn Leader im lặng / nút bị slash. |
| `POST` | `/api/v1/inject-byzantine` | `BftConsensusEngine` | Tiêm lỗi `EQUIVOCATION`, `SILENT_LEADER`, hoặc `COMBINED`; sinh `EquivocationFraudProof` và áp dụng mức phạt tương quan `5%`–`33%`. |
| `POST` | `/api/v1/partition-matrix` | `PartitionAnalyzer` | Chứng minh giao nhau Quorum, đường cong độ trễ `O(n)` vs `O(n^2)` tới `n = 64`, ma trận pha Safety/Liveness. |
| `POST` | `/api/v1/export-evidence` | `EvidenceExporter` | Xuất `cometBftGenesis` v0.38, danh sách `tendermint/DuplicateVoteEvidence` và checksum SHA-256. |
| `POST` | `/api/v1/hlc-merge` | `HybridLogicalClock` | Hợp nhất mốc thời gian Kulkarni HLC giữa cục bộ và nút từ xa với chặn lệch đồng hồ Byzantine `60,000 ms`. |

---

## 3. Động Cơ Đồng Thuận, Mật Mã & HLC 1:1 / Deterministic Protocol Engines

### 3.1 Toán Học Đồng Thuận HotStuff 3-Chain & Slashing (`bftEngine.ts`)
- **Bất biến chịu lỗi**: `f = floor((n - 1) / 3)`, ngưỡng số nút `q = 2f + 1`, ngưỡng stake biểu quyết `stakeQuorum = floor(2 * S_epoch / 3) + 1`.
- **So sánh độ phức tạp**: HotStuff tuyến tính `4n` thông điệp so với PBFT toàn phương `2n^2 + n` thông điệp.
- **Lùi lũy thừa Pacemaker**: `timeoutMs = round((3 * networkDelayMs) * 1.5^min(6, consecutiveTimeouts - 1))`. Tự động bỏ qua các validator đã `TOMBSTONED` khi tìm Leader kế nhiệm.
- **Đường cong phạt tương quan**:
  ```ts
  // Isolated equivocator (k = 1) -> 5.0%; scales linearly toward 33.0% as k approaches f+1
  const ratio = Math.min(1.0, (k - 1.0) / Math.max(1.0, f));
  const slashPct = clamp(5.0 + 28.0 * ratio, 5.0, 33.0);
  ```

### 3.2 Mật Mã Đồng Bộ RFC 6234 (`crypto.ts` <-> `BftCryptography.cs`)
- `crypto.ts` cài đặt **RFC 6234 SHA-256 thuần đồng bộ** trên `Uint32Array` và `DataView` (không phụ thuộc async WebCrypto) để khớp từng byte với `SHA256.HashData` của `.NET 10`.
- Chuẩn hóa sắp xếp từ điển (`lexicographical sort`) trước khi băm chữ ký tổng hợp `0xagg_...`, `TimeoutCertificate` `0xtc_...`, và bằng chứng xung đột `0xevd_...` giúp kết quả bất biến trước thứ tự đến của gói tin mạng.

### 3.3 Đồng Hồ Lai Kulkarni HLC (`hlc.ts` <-> `HybridLogicalClock.cs`)
- Triển khai đủ 4 nhánh hợp nhất đơn điệu chuẩn Kulkarni:
  1. `TIED_PHYSICAL_MAX_LOGICAL_INC`: `nextPhysical == local.physicalMs == remote.physicalMs` -> `max(l_local, l_remote) + 1`.
  2. `LOCAL_PHYSICAL_DOMINANT`: đồng hồ vật lý cục bộ dẫn đầu -> `local.logical + 1`.
  3. `REMOTE_CAUSAL_CATCHUP`: đồng hồ nút từ xa dẫn đầu -> `remote.logical + 1`.
  4. `WALL_CLOCK_ADVANCE_RESET`: đồng hồ tường vượt cả hai -> reset `logical = 0`.
- Bảo vệ chống tấn công đẩy thời gian tương lai: ném ngoại lệ ngay khi `driftMs = nextPhysical - wallNowMs > 60,000 ms`.

---

## 4. Pipeline Đồ Họa 3D WebGL2 & 5 Shader GLSL / 3D Graphics Architecture

### 4.1 5 Bộ Đổ Bóng GLSL Tùy Biến (`web/src/graphics/bftShaders.ts`)
| Tên Shader (`tvtCustomShader`) | Kỹ Thuật GLSL / Shader Mechanics | Ứng Dụng Trong Cảnh 3D |
| :--- | :--- | :--- |
| `PacketStreamBusGLSL` | Xung ánh sáng định hướng đa tần + Fresnel và 4 chế độ màu (`0..3`), `AdditiveBlending`. | Đường ống cáp quang Bezier từ Leader lên đỉnh Ziggurat & đường ray trong vòng Pacemaker. |
| `QuorumWaveRingGLSL` | 3 sóng Gaussian đồng tâm lan truyền, 3 vòng đo cự ly chính xác (`r = 2.65, 5.15, 7.55`), `36` vạch kinh tuyến. | Sàn quang học toàn khán đài thay đổi màu theo pha `Prepare -> Commit -> Decide / Breach`. |
| `QcPrismCoreGLSL` | Phản xạ Schlick Fresnel (`F0 = 0.08`), khúc xạ caustic giải tích không dùng FBM nặng, tán sắc phổ cạnh. | Lõi lăng kính bát diện đỉnh tháp Ziggurat và viên ngọc trên vương miện Leader. |
| `PartitionFirewallGLSL` | Lưới lục giác SDF (`hexEdge`), tia quét dọc và ánh sáng viền khi chuyển chế độ `HALTED`. | Tấm màng tường lửa chia cắt nhánh đa số / thiểu số ở chế độ Cutaway `60/40` & `50/50`. |
| `SlashingLightningGLSL` | Biến dạng đỉnh hình sin theo hàm bao `sin(uv.x * pi)` + lõi tia chớp Gaussian đỏ-trắng. | Dải sét đánh từ các cột obelisk bị cách ly về đe chứng cứ gian lận trên tháp Ziggurat. |

### 4.2 Vật Liệu PBR Thủ Tục, PMREM & Quy Tắc `0 PointLights`
- **7 Bộ Texture PBR Thủ Tục (`proceduralPbrFoundry.ts`)**: Sinh trực tiếp `DataTexture` (albedo, normal, roughness, metalness) cho đá bazan kiến trúc, đá vôi Thụy Sĩ, hợp kim obsidian anodized, vàng champagne, đồng thau sọc rãnh (`16` gân), titan phay xước và sợi carbon rèn; toàn bộ quản lý vòng đời qua `DisposableRegistry` và trải UV đẳng hướng bằng `applyBoxWorldUVs`.
- **3 Bộ Chiếu Sáng PMREM IBL Nướng Sẵn (`proceduralPmrem.ts`)**: `ObsidianLabPMREM`, `ClinicalDaylightPMREM`, `MidnightAuditPMREM` được nướng một lần duy nhất lúc khởi tạo giúp chuyển chế độ sáng trong `0 ms`.
- **Tuyệt Đối `0 THREE.PointLight`**: Toàn bộ cảnh chỉ dùng `1 HemisphereLight` + `2 DirectionalLight` (key có shadow + rim), triệt tiêu chi phí tính ánh sáng đa nguồn trên fragment shader.
- **Gộp Vẽ `O(1)` (`InstancedMesh`)**: Toàn bộ tối đa `22` bệ vàng, thân cột obelisk, lăng kính QC, vòng cổ trạng thái, vòng cách ly đỏ, `48` răng bánh xe Pacemaker và `36` xung phiếu quang học đều vẽ bằng `InstancedMesh`.

### 4.3 Kịch Bản Thế Giới Sống (`consensusActivityDirector.ts` & `livingConsensusActors.ts`)
- `ConsensusActivityDirector` là máy trạng thái hữu hạn độc lập khung hình: giới hạn `dt <= 0.05s` (`MAX_ACTIVITY_DT_SEC`), làm mượt trọng số theo hàm mũ `1 - exp(-speed * dt)`, chỉ phát callback sang React khi đổi pha rời rạc (`emitDiscreteChange`), **tuyệt đối không `setState` trong vòng lặp rAF**.
- `LivingConsensusActorsRig` tái sử dụng hoàn toàn vector nháp (zero per-frame heap allocation) và chỉ vẽ lại `CanvasTexture` (`512x288`) của màn hình console khi chữ ký trạng thái `(phaseId|lightingMode|view|height|active|total|committed)` thực sự thay đổi.

---

## 5. Chiến Lược Chống Lag 60 FPS (GPU Thật & SwiftShader) / Anti-Lag Runtime

`studioStageRuntime.ts` và `clientPerfTelemetryGuard.ts` triển khai kiến trúc bảo vệ hiệu năng đa tầng:

1. **Tự Động Nhận Diện Tầng Render (`detectRenderTier`)**:
   - **`high-gpu`**: `maxDpr <= 2` (tự giới hạn `1.25x` với GPU tích hợp Intel/Iris/Vega/Mali/Adreno, `1.5x` GPU rời), `shadowMapSize = 2048`, `PCFSoftShadowMap`. Tự hạ chất lượng theo bậc (`stepDownHardwareQuality`) khi phát hiện chuỗi 6 khung chậm liên tiếp (`> 24 ms`).
   - **`balanced-swiftshader`**: Khóa `maxDpr = 1.0`, `shadowMapSize = 512`, `PCFShadowMap`, `shadowMap.autoUpdate = false` (chỉ làm mới shadow khi cấu trúc cảnh/đèn thực sự đổi qua chữ ký `lastShadowLayoutSig`).
2. **Đồng Bộ Hàng Rào WebGL2 (`fenceSync` + `clientWaitSync`)**:
   - Trên SwiftShader, sau mỗi lệnh `render()` đặt một `WebGLSync` fence và giữ khoảng nghỉ tối thiểu `110 ms` sau khung thứ 10, chỉ vẽ khung mới khi fence hoàn tất — chặn đứng tình trạng dồn hàng đợi GPU gây đơ trình duyệt.
3. **Tạm Dừng Thông Minh `0%` GPU Nền**:
   - Tự dừng vòng lặp khi: tab bị ẩn (`visibilitychange`), khung 3D cuộn ra khỏi màn hình (`IntersectionObserver`), người dùng đang cuộn nhanh (`220 ms` scroll-burst pause), hoặc khi mở trình đọc tài liệu qua sự kiện tùy biến `window.dispatchEvent(new CustomEvent('tvt:pause-bg-webgl', { detail: { paused } }))`.
4. **Đo Đạc FPS Không Gây Re-Render (`ClientPerfTelemetryGuard`)**:
   - Ghi trực tiếp `textContent` lên badge `data-testid="fps-telemetry-pill"`, bỏ qua 6 khung warmup biên dịch shader đầu tiên, tính trung bình cửa sổ trượt trên `Float32Array` và kiểm chứng bất biến Rule 14 (`assertRule14Consistency`).
5. **Chống Khóa Cuộn & Tầm Nhìn Hero (Rule 12 & Rule 13)**:
   - `OrbitControls.enableZoom = false`, chỉ cho phép zoom khi giữ `Ctrl`/`Meta`/`Alt`, `overflow-x: clip`, `.scroll-contain` cục bộ, và kiểm chứng 5 tia chiếu tầm nhìn Hero (`evaluateHeroLineOfSight`).

---

## 6. Bảo Mật OWASP CSP & Phân Tách Gói / Security & Code Splitting

- **Strict OWASP Content-Security-Policy (`web/index.html`)**:
  ```text
  default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline';
  img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self';
  object-src 'none'; base-uri 'self'; form-action 'self';
  ```
  Hoàn toàn **không `unsafe-eval`**, **không `dangerouslySetInnerHTML`**, **không `innerHTML`**, **không `eval`**. Ngay cả trình đọc tài liệu `ProjectDocsDrawer.tsx` cũng phân tích Markdown thành cây React JSX thuần và lọc nghiêm ngặt giao thức liên kết (`http://` / `https://`).
- **Rule 11 — Không `backdrop-filter`**: Toàn bộ lớp phủ HUD và hộp thoại tài liệu dùng màu nền bán trong suốt độ tương phản cao, loại bỏ 100% chi phí làm mờ GPU.
- **Chiến Lược Phân Tách Chunk (`web/vite.config.ts`)**:
  - `vendor-react`, `vendor-three`, `observatory-stage`, `workbench-deep` (trì hoãn `220 ms` sau lần dựng đầu tiên qua `React.lazy`) và chunk riêng tự động cho `ProjectDocsDrawer` + 4 tệp `.md?raw` (chỉ tải khi người dùng bấm mở nút tài liệu), giữ nguyên ngân sách gói khởi đầu `T = 0` nhỏ gọn.
