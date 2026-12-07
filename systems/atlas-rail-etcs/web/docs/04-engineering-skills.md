# 04 - Kỹ Năng Kỹ Thuật Đã Dùng / Engineering Skills Matrix

> **Ma trận năng lực Solution Architect & Senior/Master Full-Stack / 3D Performance Engineering được chứng minh trực tiếp trong mã nguồn `atlas-rail-etcs`**
>
> *Concrete Solution Architect & Principal Engineering competencies demonstrated in the real `atlas-rail-etcs` monorepo*

---

## 1. Kiến Trúc Hệ Thống & Đồng Bộ Liên Ngôn Ngữ / Systems Architecture & Parity Engineering

| Năng Lực Kỹ Thuật / Competency | Minh Chứng Thực Tế Trong Mã Nguồn (`atlas-rail-etcs`) | Mức Độ Thành Thạo |
| :--- | :--- | :--- |
| **Dual-Runtime Bit-Exact Parity (`.NET 10` <-> `TypeScript`)** | Xây dựng song song `EtcsPhysicsEngine.cs` (`.NET 10` Minimal API) và `etcsEngine.ts` (TypeScript), khóa chặt từng dấu phẩy động (`MidpointRounding.AwayFromZero`) và chữ ký FIPS 180-4 SHA-256 thông qua `tests/golden_vectors.json` v4. | Principal / Architect |
| **API Contract-First & Resilient Offline-First Design** | Thiết kế hợp đồng `openapi/openapi.yaml`, `EtcsContracts.cs` bằng C# immutable `record`, và `apiClient.ts` không gọi `localhost` mù (mặc định `deterministic-twin`, bật live API qua `?api=live` có fallback mượt). | Senior / Architect |
| **Architecture Decision Records (ADR)** | Chuẩn hóa quyết định kiến trúc có cơ sở toán học trong `docs/ADR-001-ETCS-Level3-MovingBlock-BrakingCurves.md` và `docs/ADR-002-Regenerative-Traction-And-Timetable-Recovery.md`. | Solution Architect |
| **Persistent 3D Theater UI Architecture** | Thiết kế bố cục `Archetype A3` giữ nguyên WebGL context không bị unmount qua mọi lần chuyển tab/drawer, đồng thời tối ưu kích thước bundle T=0 bằng `React.lazy`, `Suspense` và Rollup `manualChunks`. | Principal Frontend |

---

## 2. Toán Ứng Dụng, Vật Lý Miền Đường Sắt & Tiêu Chuẩn Quốc Tế / Applied Math & Domain Physics

- **Mô hình hóa Động học Phanh UNISIG SUBSET-026 Baseline 3 R2:** Giải phương trình bậc hai dạng đóng cho 4 đường cong giám sát tốc độ `P`, `W`, `SBI`, `EBI` với thời gian phản ứng cộng dồn (`t_eb = 2.0 s`, `t_sbi = 2.5 s`, `t_w = 2.0 s`, `t_p = 4.0 s`), vùng chồng lấp nguy hiểm `OVERLAP_SVL_M = 150 m`, và bất biến an toàn `0 <= v_P <= v_W <= v_SBI <= v_EBI`.
- **Phương trình Lực Cản Davis & Độ Dốc Lượng Giác Chính Xác:** Thay thế xấp xỉ góc nhỏ bằng `sin(theta) = g_permille / sqrt(1,000,000 + g_permille^2)` đảm bảo độ chính xác trên dốc Alpine tới `+/- 40 permille`.
- **Tích Phân Giải Tích Đóng Năng Lượng Phanh Tái Sinh `25 kV AC`:** Tích phân trực tiếp đa thức Davis `E_drag = (1/a_sb_eff) * [A*v0^2/2 + B*v0^3/3 + C*v0^4/4]` kết hợp động năng quay `0.5 * rho * m * v0^2` và thế năng độ dốc, kiểm soát trần quá áp **EN 50163 (`<= 27.5 kV`)**.
- **Lý Thuyết Năng Lực Tuyến UIC 406 & Biểu Đồ Marey:** Mô phỏng 8 đoàn tàu (`IC-501..IC-508`) qua 5 ga (`ZUE -> LUG`), thực thi ràng buộc giãn cách tối thiểu tại mọi nhà ga và kiểm toán chuẩn đúng giờ **SBB <= 3.0 phút**.
- **Chuẩn Dữ Liệu Công Nghiệp Đường Sắt & GIS:** Tự sinh XML chuẩn **RailML 3.2** (kèm thuộc tính `EN-50163` và `tsrKmh`), JSON **ETCS Packet 15 Movement Authorities**, và **RFC 7946 GeoJSON FeatureCollection** gồm 13 feature (tuyến ray, 5 ga, 6 tàu, sự cố).

---

## 3. Đồ Họa 3D Thời Gian Thực, GLSL Shaders & Procedural Content / 3D Graphics & Shaders

- **Lập Trình 4 Custom GLSL Shaders:** Tự viết vertex/fragment shader cho địa hình phân tầng `TerrainSplatFogGLSL`, sông băng phản chiếu `WaterFresnelGLSL`, bầu trời ngày-đêm `AtmosphericSkyGLSL`, và trường năng lượng thể tích `VolumetricFieldGLSL` có tích hợp `#include <tonemapping_fragment>` và `#include <colorspace_fragment>`.
- **Tổng Hợp Vật Liệu PBR Thủ Tục Không Tài Nguyên Ngoài (`proceduralPbrFoundry.ts`):** Tạo deterministically từ nhiễu tuần hoàn `fbmPeriodic` / `valueNoisePeriodic` các bộ texture `map`, `normalMap` (kẹp `normalStrength <= 0.65`), `roughnessMap`, `metalnessMap` cho bê tông, granite Gotthard, đá ba-lát và kim loại chải xước, kèm `SkyDiurnalPMREM`.
- **Điêu Khắc Địa Hình Giải Tích & Dựng Hạ Tầng Đường Sắt Tương Tác 3D:** Thiết kế hàm chiều cao `sampleGotthardHeight(x, z)` khoét khe hầm chính xác tới từng mét; xây dựng `LivingRailActorsRig` gồm giàn tín hiệu tay đòn SBB ETCS-3 + cột phát sóng GSM-R bắn vòng sóng Packet 15 thẳng xuống nóc tàu Frecciarossa, bảng LED ma trận & tủ RBC `512x256` trên `CanvasTexture`, bộ phát đáp Eurobalise vàng chớp quang học khi tàu đi qua và trực thăng kiểm tra lưới `25 kV` khóa chùm nhiệt/LiDAR vào dây tiếp xúc & pantograph.
- **Kỹ Thuật Tương Tác Không Gian 3D-to-2D:** `OrbitControls`, Raycasting chọn 8 thực thể, `HoverCalloutManager` chiếu neo 3D thành thẻ gọi gọn gàng tránh chồng chéo nhãn, và `evaluateHeroSightline` bắn 5 tia stencil kiểm định tầm nhìn chủ thể.

---

## 4. Kỹ Nghệ Hiệu Năng 60 FPS & Quản Trị Bộ Nhớ / Performance & Memory Systems Engineering

| Kỹ Thuật Tối Ưu / Technique | Vấn Đề Giải Quyết | Triển Khai Trong Dự Án |
| :--- | :--- | :--- |
| **Zero-Allocation Hot Loop** | Loại bỏ GC pause trong vòng lặp 60 FPS | `StageScratchPool`, `stepRailDirectorInPlace`, `writeDroneKinematics`, scratch `Vector3/Quaternion/Color` trong `LivingRailActorsRig` (khóa bằng unit test cấm `new THREE.` trong `onFrame`/`update`) |
| **WebGL2 `fenceSync` Backpressure** | Ngăn tràn hàng đợi lệnh GPU trên CPU/iGPU | `glCtx.fenceSync` + `clientWaitSync` giới hạn tối đa `<= 1` frame đang bay |
| **Static Geometry Batching** | Giảm draw call từ hàng trăm xuống `~50 - 60` | `mergePositionedGeometries` gom lưới cùng vật liệu lúc init |
| **GPU/SwiftShader Auto-Tiering** | Mượt 60 FPS trên GPU thực và ổn định trên SwiftShader | `detectRenderTier` tách `high-gpu` (adaptive DPR `1.0 -> 0.85 -> 0.72`) vs `balanced-swiftshader` (`1.0` DPR, `512px PCFShadowMap`, `130ms` yield) |
| **0% Background GPU Idle Policy** | Tiết kiệm pin & giải phóng CPU khi đọc tài liệu | `visibilitychange`, `IntersectionObserver (0.05)`, scroll yield `220ms`, `tvt:pause-bg-webgl` event khi mở Docs/Shortcuts |
| **Zero-Re-render Live Telemetry** | Cập nhật kim tốc độ Cab DMI mà không làm React render lại | `EtcsCabDmiOverlay` dùng `forwardRef` + `useImperativeHandle` cập nhật trực tiếp SVG/DOM `ref` |
| **Code Splitting & Deferred State** | Giữ gói tải T=0 nhẹ và thanh trượt không khựng | `React.lazy` cho `CorridorScene3D`, `WorkbenchDrawer`, `ProjectDocsDrawer`; `useDeferredValue` cho cấu hình vật lý |

---

## 5. Bảo Mật Ứng Dụng, Mật Mã & Thiết Kế UX Không Phụ Thuộc / Security & Zero-Dependency UX

- **OWASP Strict Content Security Policy:** Khóa `script-src 'self'`, `connect-src 'self'`, `object-src 'none'`, loại trừ 100% `unsafe-eval`.
- **Zero-SAST & Pure-React Markdown Engine:** Tự xây dựng bộ phân tích Markdown-to-JSX không dùng bất kỳ thư viện ngoài hay `dangerouslySetInnerHTML`/`innerHTML`, kiểm duyệt giao thức URL (`http://`/`https://`).
- **Xác Thực Replay Chống Giả Mạo (`deterministicReplayCodec.ts`):** Kết hợp `SplitMix32`, `FNV-1a`, phòng thủ Prototype Pollution (`Object.create(null)`) và kiểm tra chữ ký **WebCrypto SHA-256** thời gian hằng.
- **Hệ Thống Thiết Kế Swiss Railway Daylight & Song Ngữ Hoàn Chỉnh:** Bộ token màu SBB tương phản cao (`#F5F6F8`, `#FFFFFF`, `#DC2626`, `#1D4ED8`, `#059669`, `#D97706`), 0px tràn ngang trên cả Desktop `1440x900` và Mobile `390x844`, hỗ trợ `prefers-reduced-motion`, đối xứng 100% khóa dịch `EN / VI` và chính sách **Zero UI Emojis**.

---

## 6. Kỷ Luật Kiểm Thử & Tự Động Hóa CI/CD / Testing Rigor & CI/CD Quality Gates

- **Kiểm Thử Đa Tầng Tự Động (`Vitest` + `xUnit`):**
  - **Backend `.NET 10`:** Biên dịch với `TreatWarningsAsErrors=true`, kiểm thử đơn vị `EtcsPhysicsEngineTests`, kiểm thử tích hợp HTTP `EtcsApiIntegrationTests`, và `GoldenVectorsParityTests`.
  - **Frontend `Vitest` (113+ test cases):** Bao phủ toán học phanh/năng lực/Marey (`etcsEngine.test.ts`), đối soát liên ngôn ngữ (`goldenVectors.test.ts`), chất lượng đồ họa & anti-lag (`wave9Quality.test.ts`, `wave11Craft.test.ts`), đạo diễn Living World 4 pha (`railActivityDirector.test.ts`), song ngữ/CSP/SAST/zero-emoji (`qualityAndI18n.test.ts`), và tính toàn vẹn bộ hồ sơ Markdown (`projectDocs.test.ts`).
- **Tự Động Hóa CI/CD & Kiểm Định Trực Quan Playwright:**
  - Pipeline `.github/workflows/ci-and-deploy.yml` chạy song song job `dotnet-etcs-ci` và `web-ci-and-build` trước khi cổng `deploy-pages` phát hành lên GitHub Pages.
  - Kiểm định trực quan trình duyệt thực qua Playwright Chromium (`1440x900` & `390x844`, kiểm tra `0` lỗi console/pageerror, `0px` horizontal overflow, tương tác mở Docs Drawer & chuyển đủ 4 tab).
