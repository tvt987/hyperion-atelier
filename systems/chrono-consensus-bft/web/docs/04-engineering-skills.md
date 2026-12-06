# 04 — Kỹ Năng Kỹ Thuật Đã Dùng / Engineering Skills Matrix

> Hồ sơ năng lực kỹ thuật cấp **Solution Architect & Senior/Master Full-Stack Systems Engineer** được chứng minh trực tiếp bằng mã nguồn, thuật toán, tài liệu ADR và bộ kiểm thử tự động trong dự án **Chrono BFT v3.0 (`chrono-consensus-bft`)**.
>
> This dossier maps the concrete **Solution Architect & Senior/Master Engineering** competencies demonstrated directly through production code, formal ADRs, 3D shaders, and cross-runtime automated test suites in **Chrono BFT v3.0**.

---

## 1. Kiến Trúc Hệ Thống Phân Tán & Giao Thức Đồng Thuận / Distributed Systems & Consensus

| Kỹ Năng / Competency | Mức Độ | Bằng Chứng Cụ Thể Trong Mã Nguồn / Verified Codebase Evidence |
| :--- | :--- | :--- |
| **Thiết Kế Giao Thức BFT `3f+1` (HotStuff & CometBFT)** | Master | Triển khai đầy đủ 4 pha `PREPARE -> PRE_COMMIT -> COMMIT -> DECIDE`, khóa an toàn `SafeNode` (`lockedQC` vs `highQC`), chứng minh toán học giao nhau Quorum (`ADR-001`) và kiểm tra kép cardinality `>= 2f+1` + stake `> 2/3`. |
| **Phục Hồi Liveness Với Pacemaker** | Master | Thiết kế bộ đếm lùi lũy thừa `3 * Delta * 1.5^min(6, c-1)`, bỏ qua validator đã `TOMBSTONED`, tổng hợp `TimeoutCertificate` (`0xtc_...`) và chuyển Leader không cần can thiệp thủ công (`ADR-002`). |
| **Cơ Chế Kinh Tế An Toàn (Accountable Slashing)** | Senior/Master | Tự động xác minh bằng chứng xung đột `VoteA.BlockHash != VoteB.BlockHash` và tính toán đường cong phạt tương quan `5.0%`–`33.0%` theo quy mô liên minh `(k, f)`, xuất định dạng ABCI `tendermint/DuplicateVoteEvidence`. |
| **Đồng Hồ Lai Nhân Quả (Kulkarni HLC)** | Master | Cài đặt 4 nhánh hợp nhất đơn điệu chuẩn Kulkarni cùng bộ chặn tấn công lệch đồng hồ Byzantine `> 60,000 ms` trong `hlc.ts` và `HybridLogicalClock.cs`. |
| **Kiến Trúc Bản Sao Xác Định Đa Ngôn Ngữ (Dual-Twin)** | Master | Đồng bộ byte-for-byte giữa `.NET 10` C# (`SHA256.HashData`) và TypeScript RFC 6234 SHA-256 thuần đồng bộ, kiểm chứng tự động qua tệp chung `tests/golden_vectors.json`. |

---

## 2. Kỹ Thuật Backend & Hợp Đồng API (`.NET 10`) / Backend & Contract Engineering

| Kỹ Năng / Competency | Mức Độ | Bằng Chứng Cụ Thể Trong Mã Nguồn / Verified Codebase Evidence |
| :--- | :--- | :--- |
| **ASP.NET Core `.NET 10` Minimal API** | Master | `services/bft-consensus-dotnet/src/ChronoBft.Api/Program.cs` cung cấp 6 endpoint RESTful (`/health`, `/run-round`, `/inject-byzantine`, `/partition-matrix`, `/export-evidence`, `/hlc-merge`) tiêm phụ thuộc Singleton sạch và xử lý lỗi đầu vào `400 BadRequest` nhất quán. |
| **Kỷ Luật Biên Dịch Nghiêm Ngặt** | Senior/Master | `ChronoBft.Api.csproj` kích hoạt `<Nullable>enable</Nullable>`, `<TreatWarningsAsErrors>true</TreatWarningsAsErrors>` và `<AnalysisLevel>latest</AnalysisLevel>` — không tồn tại cảnh báo biên dịch. |
| **Thiết Kế API Contract-First (OpenAPI 3.1.0)** | Senior/Master | Đặc tả đầy đủ request/response schema trong `openapi/openapi.yaml` khớp chính xác bản ghi `BftModels.cs` và `web/src/engine/types.ts`. |
| **Đóng Gói Container An Toàn (Docker Hardening)** | Senior | `Dockerfile` đa tầng (`sdk:10.0` -> `aspnet:10.0`), chạy dưới tài khoản phi-root `USER app`, mở đúng cổng `5053`, tích hợp `HEALTHCHECK` kiểm tra `/api/v1/health`, điều phối bằng `docker-compose.yml`. |

---

## 3. Đồ Họa 3D Thời Gian Thực, GLSL & Hoạt Hình Thủ Tục / Real-Time 3D & Shaders

| Kỹ Năng / Competency | Mức Độ | Bằng Chứng Cụ Thể Trong Mã Nguồn / Verified Codebase Evidence |
| :--- | :--- | :--- |
| **Lập Trình Shader GLSL Tùy Biến** | Master | Viết 5 shader chuyên biệt (`PacketStreamBusGLSL`, `QuorumWaveRingGLSL`, `QcPrismCoreGLSL`, `PartitionFirewallGLSL`, `SlashingLightningGLSL`) sử dụng Schlick Fresnel, caustic giải tích, hex-lattice SDF và dịch chuyển đỉnh hình sin. |
| **Tổng Hợp Vật Liệu PBR & PMREM Thủ Tục** | Master | `proceduralPbrFoundry.ts` tạo 7 bộ `DataTexture` PBR không phụ thuộc ảnh ngoài; `proceduralPmrem.ts` nướng sẵn 3 môi trường IBL (`Obsidian`, `ClinicalDaylight`, `MidnightAudit`) giúp chuyển đèn `0 ms`; xử lý UV đều mặt vát với `applyBoxWorldUVs`. |
| **Kiến Trúc Render Tối Ưu `O(1)` & `0 PointLights`** | Master | Toàn bộ obelisk validator, răng bánh xe Pacemaker và xung phiếu dùng `InstancedMesh`; ánh sáng thuần `HemisphereLight` + `2 DirectionalLight` kết hợp quản lý giải phóng bộ nhớ GPU qua `DisposableRegistry`. |
| **Đạo Diễn Hoạt Hình 3D Thế Giới Sống** | Senior/Master | Xây dựng nhân vật 3D có khớp vai/khuỷu/đầu/mí mắt (`LivingConsensusActorsRig`), màn hình `CanvasTexture` động, lồng laser 8 thanh và 22 khiên Aegis điều khiển bởi máy trạng thái giảm chấn mũ `ConsensusActivityDirector`. |

---

## 4. Kỹ Thuật Hiệu Năng & Runtime Trình Duyệt / Browser Performance Engineering

| Kỹ Năng / Competency | Mức Độ | Bằng Chứng Cụ Thể Trong Mã Nguồn / Verified Codebase Evidence |
| :--- | :--- | :--- |
| **Vòng Lặp Không Cấp Phát Bộ Nhớ (Zero-GC rAF)** | Master | Tạo `StageScratchPool` dùng chung `Vector3`, `Matrix4`, `Raycaster` và mảng `Float32Array` cấp phát trước; không gọi React `setState` trong `requestAnimationFrame` (cập nhật hover callout và FPS pill bằng direct-DOM). |
| **Đồng Bộ WebGL2 Fence & Thích Ứng Phần Cứng** | Master | `studioStageRuntime.ts` tách tầng `high-gpu` vs `balanced-swiftshader`, dùng `gl.fenceSync` / `clientWaitSync` chống tràn hàng đợi SwiftShader, tự hạ DPR khi gặp khung chậm, và tạm dừng `0%` GPU khi cuộn nhanh, ẩn tab hoặc mở modal (`tvt:pause-bg-webgl`). |
| **Đo Đạc Hiệu Năng Nhất Quán (Telemetry Guard)** | Senior/Master | `clientPerfTelemetryGuard.ts` (`ClientPerfTelemetryGuard`) bỏ qua khung warmup biên dịch shader, dùng bộ đệm vòng `Float32Array` và kiểm chứng toán học Rule 14 (`fps <= min(60, ceil(1000 / ms))`). |
| **Tối Ưu Gói Tải & Chống Bẫy Cuộn** | Senior/Master | Phân tách chunk có chủ đích trong `vite.config.ts` (`vendor-react`, `vendor-three`, `observatory-stage`, `workbench-deep`) + `React.lazy` cho workbench và docs reader; mở khóa cuộn trang tự nhiên trên canvas 3D (Rule 12). |

---

## 5. Kỹ Thuật Frontend, Bảo Mật & Trải Nghiệm Người Dùng / Frontend, Security & UX

| Kỹ Năng / Competency | Mức Độ | Bằng Chứng Cụ Thể Trong Mã Nguồn / Verified Codebase Evidence |
| :--- | :--- | :--- |
| **React 19 + Strict TypeScript Architecture** | Master | Tách biệt hoàn toàn lớp mô phỏng thuần (`engine/`), điều phối hoạt cảnh (`engines/`), đồ họa (`graphics/`) và trình bày (`components/`), biên dịch `tsc --noEmit` đạt `0` lỗi với chế độ nghiêm ngặt tối đa. |
| **Bảo Mật Ứng Dụng Web (OWASP Strict CSP & Zero-XSS)** | Master | Chính sách CSP chặt trong `web/index.html` (không `unsafe-eval`, `object-src 'none'`); trình đọc tài liệu `ProjectDocsDrawer.tsx` phân tích Markdown sang React JSX thuần (không `dangerouslySetInnerHTML`, không `innerHTML`, chỉ cho phép URL `http://` và `https://`). |
| **Thiết Kế Hệ Thống Chủ Đề & Đa Ngôn Ngữ** | Senior | Hai bảng màu tương phản cao (`Obsidian` + `Swiss Daylight`), chuyển ngữ EN/VI tức thì với kiểm thử tự động đảm bảo 100% khớp khóa dịch và `0` emoji UI. |
| **Khả Năng Tiếp Cận, Responsive & In Ấn A4** | Senior | Hỗ trợ `prefers-reduced-motion`, điều hướng phím tắt (`Space`, `R`, `L`, `?`, `Esc`), không tràn ngang `0 px` ở cả desktop `1440x900` lẫn mobile `390x844`, và stylesheet `@media print` cho báo cáo A4 PDF. |

---

## 6. Kỷ Luật Kiểm Thử, Xác Minh & CI/CD / Verification Rigor & DevOps

| Lớp Kiểm Thử / Verification Layer | Công Cụ / Tooling | Phạm Vi Bảo Phủ Thực Tế / Verified Coverage |
| :--- | :--- | :--- |
| **Kiểm Thử Đơn Vị & Tích Hợp Backend** | `xUnit` + `WebApplicationFactory` (`.NET 10`) | **85 tests passed** (`ApiEndpointsTests`, `ConsensusEngineTests`, `GoldenVectorParityTests`, `PartitionAndExportTests`, `SlashingAndPacemakerTests`). |
| **Kiểm Thử Giao Thức, Kiến Trúc & Tài Liệu Web** | `Vitest` (`TypeScript`) | **8 test files / 140+ tests passed** phủ BFT engine, Slashing/Pacemaker, Partition Matrix, CometBFT Export, 63 Golden Vector parity checks, Wave 11–14 Smoothness/CSP/Scroll guards, Wave 18 Activity Director & Docs Integrity. |
| **Kiểm Định Thị Giác Tự Động (Visual QA)** | `Playwright` (Chromium + SwiftShader) | Xác minh trực tiếp `0` console/pageerror, `0 px` overflow trên `1440x900` và `390x844`, mở đóng trình đọc tài liệu, chuyển đủ 4 tab và nghiệm thu ảnh chụp màn hình. |
| **Đường Ống CI/CD Hai Cổng** | GitHub Actions (`ci-and-deploy.yml`) | Chạy song song `dotnet test -c Release` (`.NET 10`) và `npm ci && npm test && npm run build` (`Node 22`); chỉ triển khai lên GitHub Pages khi cả hai cổng đều vượt qua `100%`. |
