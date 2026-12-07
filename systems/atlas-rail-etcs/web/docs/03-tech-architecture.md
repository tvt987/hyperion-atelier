# 03 - Công Nghệ Bên Trong / Tech Stack & System Architecture

> **Kiến trúc song song .NET 10 Minimal API + React 19 / Three.js 0.174, bốn shader GLSL tùy biến, kỹ nghệ chống giật 60 FPS SwiftShader/Real-GPU và bảo mật OWASP Strict CSP**
>
> *Dual-runtime 1:1 parity architecture (.NET 10 + TypeScript), custom GLSL shading pipeline, zero-allocation 60 FPS frame runtime, and OWASP security hardening*

---

## 1. Bảng Công Nghệ Chính Xác / Exact Technology Stack

Toàn bộ phiên bản thư viện được đối soát trực tiếp từ `web/package.json`, `services/rail-etcs-dotnet/src/AtlasRail.Api/AtlasRail.Api.csproj` và `.github/workflows/ci-and-deploy.yml`:

| Tầng / Layer | Công Nghệ & Phiên Bản Chính Xác | Vai Trò Trong Hệ Thống / Role |
| :--- | :--- | :--- |
| Frontend UI | `React ^19.0.0`, `React DOM ^19.0.0`, `TypeScript ^5.7.3` | Giao diện Swiss Railway Daylight (`strict: true`, `noUnusedLocals`, `noUnusedParameters`), `useDeferredValue`, `startTransition`, `React.lazy` + `Suspense`, `createPortal` |
| 3D Graphics & Shaders | `Three.js ^0.174.0`, `OrbitControls`, `GLSL` tùy biến | Sân khấu 3D hẻm núi Gotthard-Alpine, 4 custom GLSL shaders, procedural PBR `DataTexture`, `PMREMGenerator` ngày-đêm, raycast picking & 3D Living World actors |
| Build & Bundling | `Vite ^6.2.0`, `@vitejs/plugin-react ^4.3.4` (`target: es2022`) | Chia chunk chiến lược (`manualChunks`), nhúng `?raw` tài liệu Markdown lười tải (`lazy`), base `/atlas-rail-etcs/` |
| Frontend Testing | `Vitest ^3.0.9` (Node runner, 0 DOM flake) | Kiểm thử vật lý ETCS, cross-language `golden_vectors.json`, kiểm định shader/PBR/anti-lag/CSP/zero-emoji & Docs integrity |
| Backend Physics API | `.NET 10.0` (`net10.0`), ASP.NET Core Minimal API | 5 REST endpoint vật lý ETCS (`TreatWarningsAsErrors=true`, `Nullable=enable`, CORS whitelist, Dockerized cổng `5188:8080`) |
| Backend Testing | `xUnit 2.9.3`, `Microsoft.AspNetCore.Mvc.Testing 10.0.0`, `coverlet.collector 6.0.4` | Unit test vật lý C#, kiểm thử tích hợp HTTP endpoint qua `WebApplicationFactory` và parity vector |
| Contract & DevOps | `OpenAPI 3.1` (`openapi/openapi.yaml`), `Docker Compose`, `GitHub Actions` (`Node 22` + `.NET 10`) | Xây dựng CI song song `.NET 10` & `Web`, xuất bản tự động lên GitHub Pages |

---

## 2. Kiến Trúc Mô-Đun & Đồng Bộ Song Song 1:1 / Dual-Runtime Modular Architecture

```text
atlas-rail-etcs/
├── docs/                                   # 4 hồ sơ Wave 18 + ADR-001 & ADR-002
├── openapi/openapi.yaml                    # Đặc tả OpenAPI cho 5 REST endpoint
├── tests/golden_vectors.json               # Bộ vector kiểm chuẩn chung v4 (C# <-> TS)
├── services/rail-etcs-dotnet/
│   └── src/AtlasRail.Api/
│       ├── Program.cs                      # .NET 10 Minimal API + CORS whitelist
│       ├── Engine/EtcsPhysicsEngine.cs     # Lõi tính toán C# chuẩn UNISIG / UIC 406 / EN 50163
│       └── Models/EtcsContracts.cs         # Hợp đồng DTO bất biến (records)
└── web/
    ├── index.html                          # OWASP Strict CSP (0 unsafe-eval)
    ├── vite.config.ts                      # Windows-safe manualChunks splitting
    └── src/
        ├── App.tsx                         # Persistent Mission Theater (0 unmount 3D)
        ├── engine/
        │   ├── etcsEngine.ts               # Bản sao tất định 1:1 của EtcsPhysicsEngine.cs
        │   ├── apiClient.ts                # Không gọi localhost mù; mặc định deterministic-twin
        │   ├── alpineCorridor3dEngine.ts   # Động cơ 3D Gotthard-Alpine (0 alloc trong onFrame)
        │   ├── railActivityDirector.ts     # Bộ đạo diễn 4 pha Living World (in-place state)
        │   ├── exportGenerators.ts         # RailML 3.2 XML, RFC 7946 GeoJSON, Fleet comparator
        │   └── deterministicReplayCodec.ts # Base64URL + SplitMix32/FNV-1a + WebCrypto SHA-256
        ├── graphics/
        │   ├── studioStageRuntime.ts       # Bộ quản trị rAF, tier GPU/SW, WebGL2 fenceSync
        │   ├── glslShaderLibrary.ts        # 4 shader GLSL tùy biến (tonemapping + sRGB)
        │   ├── proceduralPbrFoundry.ts     # Tạo stack map/normal/roughness/metalness tại bộ nhớ
        │   ├── proceduralPmrem.ts          # Khí quyển ngày-đêm Alpine & SkyDiurnalPMREM
        │   ├── spatialToolsOverlay.ts      # Chiếu tọa độ 3D-to-2D (HoverCalloutManager)
        │   └── livingRailActors.ts         # Giàn tín hiệu SBB RBC, GSM-R RF, Eurobalise & Heli-Drone 25 kV
        └── components/
            ├── SwissStationHeader.tsx      # Masthead 50px + SBB Clock + Docs Launcher
            ├── CorridorScene3D.tsx         # Host WebGL bền vững + Choreography Bar
            ├── EtcsCabDmiOverlay.tsx       # Đồng hồ DMI trực tiếp qua DOM ref (0 setState/rAF)
            ├── WorkbenchDrawer.tsx         # Lazy chunk workbench-deep (4 thẻ phân tích)
            └── ProjectDocsDrawer.tsx       # Lazy pure-JSX Markdown Docs Reader (createPortal)
```

### Quy Tắc Đồng Bộ 1:1 Giữa `.NET 10` và `TypeScript`
- **Làm tròn nhất quán:** Hàm `roundN(value, decimals)` trong `etcsEngine.ts` tái lập chính xác `Math.Round(value, decimals, MidpointRounding.AwayFromZero)` của C#.
- **Chữ ký băm SHA-256 giống nhau từng bit:** Cả hai runtime tính cùng digest FIPS 180-4 (`6dbebea1c8dc3485115fd97d628bbc8294befffd4415d12a5edba7af97e9a0ce` cho cấu hình gốc) và đều được kiểm chứng tự động qua `tests/golden_vectors.json`.
- **Chiến lược API an toàn (`apiClient.ts`):** Không bao giờ gọi `localhost` hay `127.0.0.1` cứng trong bundle tĩnh. Mặc định chạy chế độ `deterministic-twin`; chỉ kích hoạt gọi same-origin `/api/v1/*` khi URL chứa `?api=live` (và tự động fallback sạch về bản sao tất định nếu mạng gián đoạn).

| Method | Endpoint (`.NET 10 Minimal API`) | Chức Năng |
| :--- | :--- | :--- |
| `GET` | `/api/v1/health` | Trạng thái dịch vụ, phiên bản `4.0.0`, runtime `.NET 10`, baseline UNISIG |
| `POST` | `/api/v1/braking-curve` | Lực cản Davis + 41 điểm đường cong `P / W / SBI / EBI` và giãn cách L2/L3 |
| `POST` | `/api/v1/corridor-capacity` | Quét năng lực `UIC 406` (`+42.03%`) + phanh tái sinh `25 kV` (`EN 50163`) |
| `POST` | `/api/v1/recover-timetable` | Mô phỏng 8 tàu x 5 ga Marey & tuân thủ chuẩn đúng giờ SBB 3 phút |
| `POST` | `/api/v1/export-railml` | Xuất `RailML 3.2 + ETCS Packet 15` kèm checksum SHA-256 |

---

## 3. Động Cơ Đồ Họa 3D, Shader GLSL & Vật Lý Thời Gian Thực / 3D Rendering & Physics Engines

1. **Địa Hình Hẻm Núi Gotthard & Nướng Bản Đồ Splat Một Lần (`buildBakedTerrainAndSplatMap`):**
   - Lưới địa hình `360 x 320` (`96 x 96` phân đoạn = `18,432` tam giác) điêu khắc bằng `sampleGotthardHeight(x, z)` tạo lòng sông băng (`< -15 m`), khối núi Đông (`> 35 m`), vách núi Bắc và khe hầm khoét chuẩn xác (`x = 34..64.6`) tránh 100% lỗi cắt hình học cửa hầm.
   - Bản đồ `256x256` RGBA `DataTexture` lưu sẵn `(elevation, slope, strata, micro)` qua lưới `heightGrid` 1 lượt tại thời điểm khởi tạo (tăng tốc tải T=0 gấp 12 lần).
2. **Bốn Shader GLSL Tùy Biến (`glslShaderLibrary.ts`):**
   - `TERRAIN_SPLAT_FOG_FRAGMENT_SHADER`: Pha trộn đá sông băng, đồng cỏ subalpine, vách đá gneiss Gotthard, tuyết đỉnh núi, sương băng `uFrostFactor`, đường đồng mức `uShowContours` và sương mù cự ly khóa 1:1 theo màu chân trời.
   - `WATER_FRESNEL_FRAGMENT_SHADER`: Dòng sông băng phản chiếu Fresnel động theo ánh sáng ngày-đêm.
   - `ATMOSPHERIC_SKY_FRAGMENT_SHADER`: Bầu trời tán xạ Rayleigh/Mie đồng bộ với `evaluateDiurnalAtmosphere` (Noon `12:30` / Golden Dusk `17:15` / Starry Night `20:45`).
   - `VOLUMETRIC_FIELD_FRAGMENT_SHADER`: Dải băng bảo vệ Moving-Block, cổng phân khu L2 và sóng điện năng phanh tái sinh `25 kV`.
   - Tất cả 4 shader đều tích hợp `#include <tonemapping_fragment>` và `#include <colorspace_fragment>` cho đồng nhất màu **ACESFilmic + sRGB**.
3. **Xưởng PBR Thủ Tục (`proceduralPbrFoundry.ts`) & Gom Draw Call (`mergePositionedGeometries`):**
   - Tự tổng hợp hoàn toàn trong RAM các stack texture bê tông kiến trúc, đá granite Gotthard, đá ba-lát Alpine và kim loại chải xước (`normalStrength <= 0.65`, không cần tải file ảnh ngoài, quản lý vòng đời qua `DisposableRegistry`).
   - Gom các hình học tĩnh cùng vật liệu lúc khởi tạo bằng `mergePositionedGeometries` giúp giữ tổng số draw call ở mức rất thấp (`~50 - 60`, dưới ngưỡng `105`).

---

## 4. Chiến Lược 60 FPS Chống Giật SwiftShader & Real-GPU / 60 FPS Anti-Lag Architecture

Được thực thi tập trung trong `StudioStageRuntime` (`src/graphics/studioStageRuntime.ts`), `AlpineCorridor3DEngine` và `LivingRailActorsRig`:

- **Tự động phân tầng GPU (`detectRenderTier`):**
  - **`balanced-swiftshader` (CPU software rasterizer / CI headless):** Khóa `maxDpr = 1.0`, bóng đổ `512px PCFShadowMap`, nhịp nghỉ `minFrameIntervalMs = 130 ms` nhường luồng chính để UI phản hồi tức thì.
  - **`high-gpu` (GPU tích hợp / rời):** `maxDpr` `1.25` (iGPU) hoặc `1.5` (dGPU), `1024px PCFSoftShadowMap`, tự động hạ bước DPR mượt theo mảng `[1.0, 0.85, 0.72]` khi phát hiện 6 frame liên tiếp chậm (`> 22 ms`) mà không bao giờ tụt xuống chế độ 7 FPS.
- **0 `PointLight`, 0 `clearcoat`, 0 `backdrop-filter`:**
  - Loại bỏ hoàn toàn đèn điểm `THREE.PointLight` (thay bằng đèn hiệu `MeshBasicMaterial` + `SkyDiurnalPMREM` + 1 nguồn sáng mặt trời định hướng duy nhất có bản đồ bóng đổ cache `shadowMap.autoUpdate = false`).
  - Cấm `clearcoat` và CSS `backdrop-filter` nhằm triệt tiêu hiện tượng nghẽn pixel fill-rate trên SwiftShader và iGPU laptop.
- **Kiểm soát luồng khung hình WebGL2 (`fenceSync`) & Ngắt GPU 0% khi nhàn rỗi:**
  - Áp dụng `glCtx.fenceSync(SYNC_GPU_COMMANDS_COMPLETE)` + `clientWaitSync` không chặn để giữ tối đa `<= 1` frame GPU đang xử lý trong hàng đợi.
  - Tự động tạm dừng vòng `rAF` qua `visibilitychange` (`document.hidden`), `IntersectionObserver` (`threshold: 0.05`), nhường `220 ms` khi cuộn trang (`passive` scroll/wheel), và lắng nghe sự kiện `tvt:pause-bg-webgl` (đưa GPU nền về **0%** khi người dùng mở **Docs Reader** hoặc bảng **Shortcuts**).
- **0 Cấp Phát Bộ Nhớ Trong Vòng Lặp 60 FPS (Zero-Allocation Hot Loop):**
  - `onFrame()`, `stepRailDirectorInPlace()`, `writeDroneKinematics()` và `LivingRailActorsRig.update()` tái sử dụng toàn bộ `StageScratchPool` & scratch `Vector3`/`Quaternion`/`Color` (được bảo vệ bằng test tự động cấm `new THREE.` trong thân vòng lặp).
  - Màn hình Console 3D (`512x256`) chỉ vẽ lại khi đổi pha hoặc mỗi `0.9 s`; đồng hồ buồng lái `EtcsCabDmiOverlay` cập nhật trực tiếp qua DOM/SVG `ref` (0 `React.setState` trong `rAF`).
- **Tối ưu gói tải T=0 (`vite.config.ts`):** Tách riêng `react-vendor`, `three-vendor`, `graphics-aaa`, `workbench-deep` và chunk lười tải riêng cho `ProjectDocsDrawer` + 4 tài liệu `.md?raw`.

---

## 5. Bảo Mật OWASP Strict CSP & Xác Thực Mật Mã / Security & Cryptographic Proofs

1. **Chính Sách Bảo Mật Nội Dung Nghiêm Ngặt (`web/index.html`):**
   ```text
   default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline';
   img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self';
   object-src 'none'; base-uri 'self'; form-action 'self'
   ```
   - Không có `unsafe-eval`, không tải script/font bên thứ ba.
2. **Không Tồn Tại Lỗ Hổng DOM SAST:**
   - Cấm tuyệt đối `innerHTML`, `dangerouslySetInnerHTML`, `eval()`, `new Function()` trên toàn bộ mã nguồn (được kiểm tra tự động trong `qualityAndI18n.test.ts`).
   - Gắn và gỡ canvas WebGL an toàn bằng `container.replaceChildren(canvas)` / `replaceChildren()`.
   - Trình đọc tài liệu `ProjectDocsDrawer` biên dịch Markdown sang **Pure React JSX AST**, chỉ cho phép liên kết `http://` hoặc `https://`.
3. **Token Tái Hiện Kịch Bản `?replay=` Chống Giả Mạo (`deterministicReplayCodec.ts`):**
   - Chuẩn hóa JSON số nguyên micro (`1e-6`), chống tấn công **Prototype Pollution** (`Object.create(null)`, chặn `__proto__`, `constructor`, `prototype`), sinh dấu vân tay `SplitMix32 + FNV-1a` và xác minh bằng **WebCrypto SHA-256** so sánh hằng thời gian.
