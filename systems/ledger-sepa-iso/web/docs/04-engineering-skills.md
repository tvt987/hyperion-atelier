# 04 · Kỹ Năng Kỹ Thuật Đã Dùng / Engineering Skills Matrix — Ledger SEPA ISO v3.0

> **Hồ sơ năng lực Solution Architect & Senior/Master Engineering được chứng minh trực tiếp trong mã nguồn Ledger SEPA ISO v3.0**
> **Concrete Solution Architect & Principal Engineering skills demonstrated directly inside the Ledger SEPA ISO v3.0 codebase**

---

## 1. Kiến Trúc Giải Pháp & Miền Tài Chính Ngân Hàng / Solution Architecture & FinTech Domain Mastery

- **Thiết kế hệ thống chuẩn quy định châu Âu (European Banking & Payments Standards)**:
  - Áp dụng đầy đủ đặc tả **EPC SCT Inst 2025**, **EU Instant Payments Regulation (EU 2024/886)**, chuẩn bản tin **ISO 20022** (`pacs.008.001.08`, `pacs.002.001.10`, `camt.053.001.08`), kiểm soát tài khoản **ISO 13616 Mod-97-10**, mã định danh ngân hàng **ISO 9362 BIC8/BIC11**, cùng hệ thống mã lý do ngoài chuẩn quốc tế (`AC01, RC01, AC03, AM02, AM04, AM09, RR04, TM01`).
- **Kiến trúc Song Sinh Số Đa Ngôn Ngữ (Cross-Language Digital Twin & Contract-First)**:
  - Thiết kế đồng nhất giữa `.NET 10 Minimal API` (C# `decimal`, `XDocument`, `SHA256`) và lõi `TypeScript 5.8` thuần trên trình duyệt, gắn kết bằng hợp đồng **OpenAPI 3.1.0** (`openapi/openapi.yaml`), bộ chuẩn vàng dùng chung `tests/golden_vectors.json`, và 2 tài liệu quyết định kiến trúc chính thức (**ADR-001** và **ADR-002**).
- **Kỷ luật chính xác tài chính (Financial Precision & Ledger Conservation)**:
  - Dùng kiểu thập phân `decimal` ở backend .NET và quy tắc làm tròn chuẩn xác từng cent cùng kiểm chứng bất biến sổ cái kép `Sum(Ni) = 0.00 EUR` (`Math.abs(sumNet) < 1e-9`) trong mọi lô bù trừ thanh khoản.

---

## 2. Thuật Toán, Đồ Thị & Toán Học Ứng Dụng / Algorithms, Graph Theory & Applied Mathematics

- **Số học mô-đun luồng không cấp phát (Constant-Space Streaming Modular Arithmetic)**:
  - Cài đặt thuật toán kiểm tra và sinh mã kiểm soát IBAN Mod-97 trong không gian `O(1)` không cần `BigInt`, loại bỏ hoàn toàn áp lực bộ nhớ heap trên đường nóng xác thực biên.
- **So khớp chuỗi mờ kết hợp & Chuẩn hóa thực thể (Composite Fuzzy Entity Resolution)**:
  - Tự cài đặt cả **Jaro-Winkler** (`55%`) và **Levenshtein** tối ưu 2 hàng quy hoạch động `O(min(m, n))` (`45%`), kết hợp tách hậu tố pháp nhân (`LTD, GMBH, SA, AG, NV, SPA, LLC, DAC, SPV`) để phát hiện trốn cấm vận OFAC/EU mà vẫn đạt `0%` dương tính giả trên doanh nghiệp châu Âu sạch.
- **Thuật toán đồ thị phát hiện rửa tiền (Bounded Elementary Cycle DFS & Temporal Bursting)**:
  - Triển khai DFS cắt tỉa thứ tự từ điển (kiểu Johnson, `next > startNode`) giới hạn `3–5` bước với chữ ký chu trình chuẩn hóa để cô lập vòng vỏ bọc giữ giá trị `>= 72%`, song song với thuật toán gom cụm cửa sổ thời gian (`<= 900s`) phát hiện hành vi chia nhỏ dưới ngưỡng báo cáo `EUR 10.000`.
- **Tối ưu hóa dòng thanh khoản đa phương (Multilateral Netting & Loop Decomposition)**:
  - So sánh định lượng 3 mô hình Gross / Bilateral / Multilateral và tách tham lam chu trình 2–3 ngân hàng nhằm giải thích trực quan mức nén `-76,3%` (`EUR 305,20M` giải phóng trên `EUR 400,00M`).
- **Toán học hình học & điều khiển chuyển động 3D**:
  - Đường cong Bezier bậc hai cho quỹ đạo con thoi, giảm chấn mũ độc lập tốc độ khung hình `1 - Math.exp(-speed * dt)`, bộ kiểm tra tầm nhìn chủ thể 5 tia `evaluateHeroLineOfSight` (Frustum Line-of-Sight Stencil), bộ lọc Sobel chuyển bản đồ độ cao sang normal map và nhiễu tuần hoàn FBM không đường nối.

---

## 3. Đồ Họa 3D WebGL2 & Kỹ Thuật Tối Ưu Hiệu Năng / 3D Graphics & Performance Engineering

- **Lập trình GLSL ES tùy biến (6 Custom Shaders)**:
  - Tự viết toàn bộ 6 shader (`EuroClearingGlassGLSL`, `TipsPaymentArcGLSL`, `PromenadeLimestoneGLSL`, `SectionCutawayGLSL`, `AmlQuarantineCageGLSL`, `SkyAtmosphereDomeGLSL`) từ kính Low-E Fresnel, bóng tiếp xúc giải tích đến mặt cắt kiến trúc thời gian thực và ghép chân trời không vết nối sau ACES Filmic tonemapping.
- **Tối ưu Draw Call & Vòng Đời Bộ Nhớ GPU**:
  - Gom 10 tòa tháp kính, 10 bệ đá, 12 cột dự trữ, 16 vạch chia đồng vernier trên Lăng Kính AML, 24 trụ ray nâng cấp Eurosystem và 8 bánh răng giảm tốc có răng trên Máy Ép Bù Trừ vào `InstancedMesh`; hợp nhất hình học tĩnh bằng `mergeGeometries`, dựng sẵn 4 `CanvasTexture` màn hình console (`0` redraw/frame), và đảm bảo dọn sạch 100% tài nguyên WebGL qua `DisposableRegistry` + `scene.traverse`.
- **Kỹ thuật chống giật khung hình đa tầng phần cứng (60 FPS & SwiftShader Engineering)**:
  - Phát hiện GPU thật so với software rasterizer (`WEBGL_debug_renderer_info`), điều phối không chặn bằng WebGL2 `fenceSync`, chiến lược `0 PointLights`, hạ DPR tự thích ứng cho GPU tích hợp, dừng vòng lặp khi cuộn/ẩn tab/mở hộp thoại (`tvt:pause-bg-webgl`), vòng lặp nóng không cấp phát (`StageScratchPool`), đo đạc FPS chống nhiễu khởi động (`ClientPerfTelemetryGuard`, `skipFirstN: 6`, kiểm định Rule 14).
- **Tối ưu kích thước tải ban đầu (Zero-Bloat Code Splitting)**:
  - Cấu hình `vite.config.ts` tách rời `workbench-deep` và `project-docs`, loại bỏ khỏi `modulePreload` để tải `0 B` tài liệu và phân hệ chuyên sâu tại thời điểm `T=0`.

---

## 4. Giao Diện Doanh Nghiệp, Khả Năng Truy Cập & Bảo Mật / Enterprise UI/UX, Accessibility & Security

- **UI/UX thuần React 19 + TypeScript Strict không phụ thuộc nặng**:
  - Tự thiết kế biểu đồ thác độ trễ (`LatencyWaterfallChart.tsx`), biểu đồ so sánh thanh khoản (`LiquidityComparisonChart.tsx`), hệ thống CSS token Frankfurt Euro Ivory Daylight (hỗ trợ cả Daylight D65 và Night Audit 21:00) và bộ dựng Markdown sang React JSX thuần (`ProjectDocsDrawer.tsx`) bằng `createPortal`.
- **Trải nghiệm tương tác & Khả năng truy cập (Ergonomics & A11y)**:
  - Hỗ trợ đầy đủ song ngữ **EN / VI** với `0` emoji rác giao diện, thu phóng 3D yêu cầu phím bổ trợ tránh cướp cuộn trang, bộ phím tắt Studio có bộ lọc bảo vệ ô nhập liệu (`INPUT/TEXTAREA/SELECT`), thuộc tính ARIA (`role="dialog"`, `role="tablist"`, `aria-pressed`) và tuân thủ `@media (prefers-reduced-motion: reduce)`.
- **Kỹ nghệ bảo mật OWASP tích hợp sẵn (Security by Construction)**:
  - Chính sách **Strict CSP** không `unsafe-eval`, không gọi CDN ngoài; cấm tuyệt đối `dangerouslySetInnerHTML`, `innerHTML`, `eval`, `new Function`; bảo vệ chống XML injection ở cả .NET và TypeScript; container chạy tài khoản không đặc quyền `USER app`.

---

## 5. Kiểm Thử Tự Động, Cổng Chất Lượng & DevOps / Testing Rigor & CI/CD

- **Tháp kiểm thử đa lớp có cổng chặn tự động (Automated Quality Gates)**:
  - **Backend `.NET 10` xUnit (`73` tests)**: kiểm thử đơn vị miền nghiệp vụ, kiểm chứng đối xứng chuẩn vàng `GoldenVectorsParityTests`, và kiểm thử tích hợp HTTP đầu-cuối qua `WebApplicationFactory` (`SepaApiIntegrationTests`).
  - **Frontend Vitest (`73+` tests)**: kiểm thử toán học `sepaEngine.test.ts`, đối chứng đa ngôn ngữ `goldenVectors.test.ts`, động học 4 pha `livingClearingDirector.test.ts`, bảo vệ chống thoái hóa AAA/CSP/SAST/Zero-Emoji/Zero-PointLight `wave9Quality.test.ts`, và xác thực bộ hồ sơ tài liệu `projectDocs.test.ts`.
  - **Kiểm thử trình duyệt thực tế bằng Playwright**: kiểm chứng ảnh chụp thực tế trên `1440x900` Desktop và `390x844` Mobile dưới góc nhìn SwiftShader với yêu cầu `0` lỗi console/pageerror và `0px` tràn ngang.
- **Đường ống CI/CD & Container hóa**:
  - GitHub Actions `.github/workflows/ci-and-deploy.yml` chạy song song 2 job độc lập (`test-dotnet-backend` trên .NET 10 và `build-and-test-web` trên Node 22) trước khi kích hoạt job `deploy` lên GitHub Pages; đi kèm `Dockerfile` đa tầng và `docker-compose.yml` có `healthcheck`.

---

## 6. Ma Trận Năng Lực Tổng Hợp / Consolidated Engineering Competency Matrix

| Lĩnh Vực Năng Lực / Domain | Cấp Độ Thể Hiện / Demonstrated Level | Bằng Chứng Trực Tiếp Trong Mã Nguồn / Codebase Evidence |
| :--- | :--- | :--- |
| **FinTech & Payment Architecture** | Solution Architect / Principal | `ADR-001`, `ADR-002`, `openapi/openapi.yaml`, `tests/golden_vectors.json` |
| **Backend .NET 10 & API Engineering** | Senior / Master | `services/sepa-clearing-dotnet/src/LedgerSepa.Api/*` (`net10.0`, `TreatWarningsAsErrors`) |
| **Algorithms, Graph & Applied Math** | Senior / Principal | `IbanBicValidator`, `AmlSanctionsEngine`, `LiquidityNettingEngine`, `sepaEngine.ts` |
| **3D WebGL2, GLSL & PBR Graphics** | Principal Graphics Engineer | `sepaShaders.ts` (6 GLSL), `proceduralPbrFoundry.ts`, `proceduralPmrem.ts`, `livingClearingActors.ts` |
| **Runtime Performance Engineering** | Principal Performance Engineer | `studioStageRuntime.ts` (`fenceSync`, adaptive DPR, `0 PointLights`), `clientPerfTelemetryGuard.ts`, `vite.config.ts` |
| **Frontend React 19 & Security** | Senior / Staff Frontend | `App.tsx`, `ClearingHub3D.tsx`, `ProjectDocsDrawer.tsx`, Strict CSP `index.html`, pure-JSX renderer |
| **QA Automation & DevOps CI/CD** | Senior / Staff | xUnit + `WebApplicationFactory`, Vitest parity & SAST suites, Playwright QA, `ci-and-deploy.yml`, Docker |
