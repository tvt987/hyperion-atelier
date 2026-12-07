# 04 — Kỹ Năng Kỹ Thuật Đã Dùng / Engineering Skills Matrix

## 1. Hồ Sơ Năng Lực Kiến Trúc Sư Giải Pháp / Solution Architect Competency Dossier

Dự án **Aegis Zero-Trust IAM (`aegis-zero-trust-iam`)** thể hiện năng lực thiết kế và thực thi toàn diện ở cấp độ **Solution Architect & Senior/Master Full-Stack Systems Engineer** — kết nối chặt chẽ giữa mật mã học bảo mật doanh nghiệp, kiến trúc backend `.NET 10`, đồ họa WebGL2/GLSL thời gian thực, tối ưu hiệu năng trình duyệt và kỷ luật kiểm thử đa nền tảng.

---

## 2. Ma Trận Kỹ Năng Kỹ Thuật Chi Tiết / Detailed Engineering Skills Matrix

| Miền Năng Lực / Domain | Kỹ Năng & Mẫu Thiết Kế Cụ Thể / Concrete Skills & Patterns | Bằng Chứng Mã Nguồn / Verified Codebase Evidence | Giá Trị & Kết Quả Thực Tế / Measurable Outcome |
| :--- | :--- | :--- | :--- |
| **1. Kiến Trúc Bảo Mật & IAM (Zero-Trust & Cryptography)** | Google Zanzibar / OpenFGA ReBAC đệ quy (`direct -> userset -> computed -> TTU`), chống vòng lặp đồ thị có giới hạn độ sâu (`maxDepth <= 32`), điều kiện mật mã fail-closed (`valid_spiffe_svid`, `passkey_aal3`), ma trận ưu tiên `Explicit-Deny > ReBAC > Allow > Default-Deny`, kiểm định chuỗi X.509 SPIFFE SVID & ghim Root CA, mô hình hóa xác suất khai thác mũ & NIST SP 800-63B AAL3, sinh mã Policy-as-Code (OpenFGA 1.1, OPA Rego v1, SPIFFE JSON). | `zanzibarTwin.ts`, `ZanzibarRebacEngine.cs`, `policyPrecedenceTwin.ts`, `PolicyPrecedenceEngine.cs`, `spiffeAuthTwin.ts`, `SpiffeAuthEngine.cs`, `breachGraphTwin.ts`, `BreachGraphEngine.cs`, `policyExporter.ts`, `PolicyExporter.cs` | Cắt giảm **-90.9%** bán kính tấn công tài sản hạ tầng, **-100%** xâm nhập kho lõi cho tài khoản nhà thầu, thu hẹp cửa sổ chứng chỉ **8,640x** (`15m` vs `90d`), xuất trực tiếp chính sách GitOps. |
| **2. Kiến Trúc Hệ Thống Song Song & Backend `.NET 10`** | Thiết kế bản sao số xác định 1:1 giữa C# và TypeScript; `.NET 10` Minimal API với Singleton DI, record DTO bất biến, bật cứng `TreatWarningsAsErrors` và `AnalysisLevel: latest`; thiết kế hợp đồng `OpenAPI 3.1.0`; đóng gói Docker Compose kèm healthcheck; ghi nhận quyết định kiến trúc chuẩn ADR. | `services/iam-policy-dotnet/AegisIam.Api/Program.cs`, `AegisIam.Api.csproj`, `openapi/openapi.yaml`, `docker-compose.yml`, `docs/ADR-001-*.md`, `docs/ADR-002-*.md` | **122/122** kiểm thử xUnit Release vượt qua không cảnh báo; đồng bộ tuyệt đối đầu ra giữa máy chủ `.NET 10` và trình duyệt qua `tests/golden_vectors.json` v11.0.0. |
| **3. Đồ Họa 3D Thời Gian Thực, GLSL & PBR Thủ Tục** | Gom draw call bằng `THREE.InstancedMesh` và `THREE.LineSegments`; chuẩn hóa box-UV không gian thế giới (`normalizeBoxUvs`) cho `ExtrudeGeometry`; viết 5 shader GLSL tùy biến (sóng xung kích Fresnel lục giác, cắt mặt cắt poche, dòng token quỹ đạo, trường thể tích, vòm bầu trời); sinh 6 bộ kết cấu PBR `DataTexture` bằng nhiễu tuần hoàn có hạt giống; tiền dựng ánh sáng PMREM IBL; dựng cơ cấu phần cứng mật mã có khớp động học (cặp tháp laser lục giác, 4 con thoi SVID xoay vòng X.509, lồng cách ly từ tính 6 ngàm hạ thả trong `livingCitadelActors.ts`). | `CitadelStage3D.tsx`, `citadelShaders.ts`, `glslShaderLibrary.ts`, `proceduralPbrFoundry.ts`, `proceduralPmrem.ts`, `livingCitadelActors.ts`, `citadelActivityDirector.ts` | Hơn **20 kết cấu PBR trực tiếp** không phụ thuộc tài sản ngoài; cảnh pháo đài 27 khối + 42 cung + 16 vách ngăn + 3 cụm thiết bị mật mã tương tác chạy mượt không rò rỉ VRAM (`DisposableRegistry`). |
| **4. Kỹ Thuật Tối Ưu Hiệu Năng GPU & Luồng Chính** | Nhận diện phần cứng vs SwiftShader (`detectRenderTier`), chính sách `0 PointLight`, đồng bộ hàng rào WebGL2 `fenceSync`, nhịp pacing `140ms`, bộ nhớ đệm shadow map có chọn lọc (`invalidateShadows`), vòng lặp 0 cấp phát bộ nhớ (`StageScratchPool` + đột biến tại chỗ `CitadelDirectorSnapshot`), ghi DOM trực tiếp bằng `useRef` (0 React `setState` trong `rAF`), tạm dừng GPU theo vòng đời (`visibilitychange`, `IntersectionObserver`, scroll burst, `tvt:pause-bg-webgl`), phân tách chunk `manualChunks` + tải lười `React.lazy`. | `studioStageRuntime.ts`, `CitadelStage3D.tsx`, `citadelActivityDirector.ts`, `vite.config.ts`, `App.tsx`, `ProjectDocsDrawer.tsx` | Ổn định **60 FPS** trên GPU thực và phản hồi mượt trên SwiftShader không nghẽn compositor; giữ nguyên ngân sách chunk T=0 và **0% GPU** khi mở hộp thoại tài liệu. |
| **5. Kiến Trúc Frontend, Trải Nghiệm & Bảo Mật OWASP** | React 19 + TypeScript strict; thiết kế hệ thống trực quan Swiss Alabaster Daylight nhất quán; xây dựng bộ phân tích Markdown sang React JSX thuần 0 phụ thuộc ngoài (miễn nhiễm XSS); hỗ trợ song ngữ EN/VI đầy đủ có kiểm thử đồng bộ khóa; phím tắt được bảo vệ nhập liệu; hỗ trợ `prefers-reduced-motion`, dự phòng SVG khi thiếu WebGL, bố cục responsive `390px - 1440px` không tràn ngang và chế độ in báo cáo A4 `@media print`; OWASP Strict CSP không CDN ngoài. | `App.tsx`, `ProjectDocsDrawer.tsx`, `WorkbenchDeep.tsx`, `IdentityChartsSvg.tsx`, `translations.ts`, `styles.css`, `index.html` | **0px** tràn ngang trên cả desktop `1440x900` và mobile `390x844`; **0** `backdrop-filter`; **0** `dangerouslySetInnerHTML`/`eval`/emoji giao diện. |
| **6. Kiểm Thử Tự Động, Guardrail Kiến Trúc & CI/CD** | Kiểm thử hợp đồng đa ngôn ngữ bằng kho vector vàng (`goldenVectors.test.ts` + `GoldenVectorParityTests.cs`); viết kiểm thử tĩnh khóa bất biến kiến trúc (`wave9Quality.test.ts`, `citadelActivityDirector.test.ts`, `projectDocs.test.ts`); kiểm chứng trình duyệt thực bằng Playwright Chromium (`qa_docs.py`) kiểm tra console error, overflow và ảnh chụp thực tế; đường ống GitHub Actions song song có cổng chặn triển khai. | `web/src/engine/__tests__/*.test.ts`, `web/src/engines/__tests__/*.test.ts`, `web/src/components/__tests__/projectDocs.test.ts`, `services/.../AegisIam.Tests/*.cs`, `.github/workflows/ci-and-deploy.yml` | Tổng cộng **236+ ca kiểm thử tự động** (.NET 10 xUnit + Vitest) kết hợp kiểm định thị giác Playwright đầu-cuối (`errors=0`). |

---

## 3. Tư Duy Đánh Đổi Kiến Trúc (Architectural Trade-Offs & ADRs)

Kỹ năng ở tầm Solution Architect không chỉ nằm ở việc chọn công nghệ mà ở khả năng **nhận diện và kiểm soát đánh đổi thực tế**, được ghi nhận rõ trong hai hồ sơ ADR của kho mã:

1. **Độ sâu duyệt đồ thị ReBAC vs Độ trễ kiểm tra (`ADR-001`):**
   - *Quyết định:* Hỗ trợ đầy đủ userset lồng nhau và TTU theo quan hệ `parent`, nhưng cấm thừa kế ngầm cho `quorum_signer` trên HSM và giới hạn cứng `maxDepth <= 32` kèm tập phát hiện chu trình theo nhánh.
   - *Đánh đổi & Hướng mở rộng sản xuất:* Khi đồ thị nhóm lồng nhiều tầng ở quy mô lớn, độ trễ duyệt tăng tuyến tính theo số nút thăm (`18.5 + visited * 14.2 + depth * 6.8 us`). Khi triển khai production cần bổ sung bộ nhớ đệm cây con `(object#relation)` gắn token nhất quán snapshot kiểu Zanzibar **Zookie**.
2. **Vòng đời SVID siêu ngắn 15 phút vs Độ sẵn sàng Control Plane (`ADR-002`):**
   - *Quyết định:* Thu hẹp TTL X.509 SVID xuống 15 phút (tái cấp ở 50% TTL = 450 giây), loại bỏ 100% khóa API tĩnh trong biến môi trường hoặc tệp cấu hình.
   - *Đánh đổi & Biện pháp giảm thiểu:* Tăng tần suất cấp phát lên `96 lần/ngày/workload`, đòi hỏi cụm **SPIRE Server chạy chế độ HA đa vùng**, Root CA đặt trong HSM phần cứng, và đồng bộ đồng hồ **NTP chặt chẽ** trên toàn bộ node để tránh từ chối nhầm `SVID_NOT_YET_VALID` hoặc `SVID_EXPIRED`.
3. **Chất lượng hình ảnh 3D AAA vs Khả năng chạy mượt trên mọi thiết bị (`StudioStageRuntime`):**
   - *Quyết định:* Không dựa vào hậu kỳ nặng (bloom/SSAO/backdrop-blur) hay đèn `PointLight` động; thay bằng PBR thủ tục chuẩn năng lượng, PMREM IBL dựng sẵn, shader GLSL đơn lượt (single-pass) và cơ chế tự hạ bậc DPR / pacing `fenceSync` trên SwiftShader.
   - *Lợi ích:* Đảm bảo trải nghiệm nhất quán từ máy trạm GPU rời đến môi trường trình duyệt không tăng tốc phần cứng và CI headless.

---

## 4. Quy Trình Đảm Bảo Chất Lượng Đầu-Cuối / End-to-End Verification Rigor

Mỗi thay đổi trên hệ thống đều phải vượt qua 4 cổng nghiệm thu không ngoại lệ:

1. **Cổng 1 — Kiểm thử đơn vị & Đồng bộ đa ngôn ngữ:** `dotnet test -c Release` (122 tests) và `npm test` (Vitest 114+ tests bao gồm `golden_vectors.json` parity và kiểm định tài liệu `projectDocs.test.ts`).
2. **Cổng 2 — Kiểm tra biên dịch nghiêm ngặt & Đóng gói:** `tsc --noEmit && vite build` đạt 0 lỗi TypeScript, 0 cảnh báo chunk quá cỡ, bảo toàn cấu trúc chunk tải lười.
3. **Cổng 3 — Rà soát tĩnh SAST & Vệ sinh UI:** Tự động xác minh CSP chặt, 0 `dangerouslySetInnerHTML`, 0 `innerHTML`, 0 `eval`, 0 `backdrop-filter`, 0 `PointLight`, 0 emoji/dingbat giao diện và 100% đồng bộ bản dịch EN/VI.
4. **Cổng 4 — Nghiệm thu trình duyệt thực & Thị giác (Playwright Visual QA):** Chạy Chromium thực trên bản dựng `web/dist` ở cả `1440x900` và `390x844`, xác nhận `errs=0`, `desktop_overflow=0px`, `mobile_overflow=0px`, mở/chuyển đủ 4 tab tài liệu và kiểm định trực tiếp bằng mắt qua ảnh chụp màn hình.
