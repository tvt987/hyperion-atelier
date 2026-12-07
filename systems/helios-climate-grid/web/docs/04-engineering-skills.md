# 04 - Kỹ Năng Kỹ Thuật Đã Dùng / Engineering Skills Matrix

Tài liệu này tổng hợp hệ thống năng lực cấp **Solution Architect & Senior/Principal Engineer** được chứng minh trực tiếp thông qua mã nguồn, kiến trúc, thuật toán và quy trình kiểm định của dự án **Helios Climate Grid**.

This engineering dossier maps concrete **Solution Architect** and **Senior/Master Engineering** competencies directly to verifiable source artifacts inside `helios-climate-grid`.

---

## 1. Kiến Trúc Hệ Thống & Thiết Kế Giải Pháp / Solution & Systems Architecture

- **Kiến trúc Bản Sao Số Song Ngữ 1:1 (Dual-Runtime Deterministic Twin):** Thiết kế đồng bộ cấu trúc dữ liệu, hằng số vật lý và đầu ra giữa dịch vụ backend **Python 3.12 FastAPI** (`services/climate-grid-python/app/physics.py`) và mô-đun trình duyệt **TypeScript** (`web/src/engine/climatePhysics.ts`), cho phép trải nghiệm tương tác không cần máy chủ ở edge đồng thời sẵn sàng kiểm chứng qua REST API doanh nghiệp.
- **Thiết kế Hợp Đồng API & ADR Chuẩn Doanh Nghiệp:** Duy trì đặc tả **OpenAPI 3.1.0** (`openapi/openapi.yaml`), xác thực dữ liệu **Pydantic v2** (`app/models.py`) và bộ tài liệu quyết định kiến trúc **ADR-001 / ADR-002** giải trình rõ bối cảnh, công thức toán học, hệ quả và đánh đổi kỹ thuật.
- **Kiến trúc Sân Khấu 3D Không Tái Khởi Tạo (Persistent WebGL Workbench):** Tách biệt hoàn toàn vòng đời của `HeliosSceneEngine` khỏi vòng đời re-render của React UI; chuyển đổi giữa 4 chế độ camera và 4 module phân tích mà không hủy ngữ cảnh WebGL hay cấp phát lại bộ đệm GPU.
- **Tối Ưu Hóa Phân Mảnh Gói Tải (Bundle & Chunk Architecture):** Thiết kế `manualChunks` có chủ đích trong `vite.config.ts` (`vendor-react`, `vendor-three`, `graphics-aaa`, `workbench-deep`) kết hợp `React.lazy` + dynamic `import()` cho các tính năng sâu (Analytics, Shortcuts, Replay Codec, Docs Reader) nhằm giữ ngân sách tải `T=0` tinh gọn.

---

## 2. Vật Lý Ứng Dụng, Phương Pháp Số & Khoa Học Dữ Liệu / Applied Physics & Numerical Computing

- **Động Lực Học Chất Lưu Địa Vật Lý (Geophysical Fluid Dynamics):** Cài đặt chuẩn xác mật độ khí quyển theo độ cao chuẩn (`H = 8.4 km`), lực Coriolis có dấu với cơ chế chống kỳ dị tại xích đạo, cân bằng địa chuyển, phương trình phân tán sóng Rossby trên mặt phẳng beta và mô hình bão trục đối xứng **Holland (1980)** với tham số hình dạng `B`.
- **Khí Động Lực Học Trang Trại Điện Gió (Wind Farm Aerodynamics):** Triển khai đầy đủ chuỗi mô hình **Jensen Park (1983)** + độ lệch ngang **Jimenez** + diện tích giao cắt hai hình tròn giải tích (`circleOverlapArea`) + chồng chập nhiều đuôi gió **Katic (1986) RSS** + giới hạn lý thuyết **Betz (`16/27`)** và suy giảm công suất theo góc lệch `cos^1.88(yaw)`.
- **Mô Hình Hóa Hệ Thống Năng Lượng & Tối Ưu Pin Lưu Trữ:** Giải bài toán điều độ 24 giờ đa nguồn (`Wind + Solar PV + Hydro + LFP BESS`) với ràng buộc cứng biên công suất inverter, dải trạng thái sạc `[minSoc, maxSoc]`, hiệu suất hai chiều tách đối xứng `sqrt(eta_rt)` và sai số bảo toàn năng lượng `< 1e-3 MWh`.
- **Chuẩn Hóa Dữ Liệu Địa Không Gian & Khí Tượng:** Sinh metadata chuẩn **CF-1.10 NetCDF-4** và tập thực thể **RFC 7946 GeoJSON `FeatureCollection`** tọa độ WGS-84 hợp lệ.

---

## 3. Đồ Họa 3D Thời Gian Thực, GLSL & Thủ Công Procedural / Real-Time 3D Graphics & Procedural Craft

- **Lập Trình Shader GLSL Chuyên Sâu:** Viết 6 `ShaderMaterial` tùy biến (`planetaryShaders.ts`) và thư viện shader môi trường (`glslShaderLibrary.ts`) tích hợp tán xạ Rayleigh đường chân trời, mây 3D, xoáy bão có hướng quay theo bán cầu, luồng đuôi gió Jensen thể tích và sóng đại dương Fresnel phản xạ đa nguồn.
- **Dựng Hình Học Procedural & Quản Lý UV:** Xây dựng hình học kỹ thuật không cần file `.glb` nặng ngoài mạng: trụ monopile và tháp tuabin bằng `LatheGeometry`, nacelle vát cạnh bằng `ExtrudeGeometry` chuẩn hóa UV phẳng (triệt tiêu răng cưa sọc), cụm rotor 3 cánh xoắn khí động học hợp nhất 1 lưới duy nhất, cùng cần cẩu đế trụ khớp gập, cột khí tượng Doppler LiDAR, tàu dịch vụ DP2 SOV có cầu Walk-to-Work bù sóng chủ động và trực thăng H145 trong `livingClimateActors.ts`.
- **Kỹ Thuật Instancing & Kết Cấu Procedural:** Gom nhóm 20 tuabin thành 5 `InstancedMesh` (5 draw calls), 36 xung năng lượng HVDC thành 1 `InstancedMesh`, tổng hợp bản đồ Trái Đất `DataTexture` dưới `20ms` bằng `HASH_LUT`, cùng `CanvasTexture` 512x512 cho bãi đáp ICAO và bảng SCADA động.
- **Máy Trạng Thái Đạo Diễn Xác Định (Deterministic Choreography Engine):** Thiết kế `ClimateActivityDirector` tách rời hoàn toàn khỏi Three.js (100% thuần TypeScript, kiểm thử được trong môi trường Node), dùng giảm chấn hàm mũ độc lập tốc độ khung hình (`1 - Math.exp(-k * dt)`) và hỗ trợ chuẩn tiếp cận `prefers-reduced-motion`.

---

## 4. Kỹ Thuật Tối Ưu Hiệu Năng / Performance Engineering

- **Vòng Lặp Không Cấp Phát (Zero-Allocation Render Loop):** Triệt tiêu rác GC trong `requestAnimationFrame` bằng `StageScratchPool` dùng chung và các mảng định kiểu `Float32Array` / `Uint8Array` cố định.
- **Chịu Tải Đa Tầng GPU & SwiftShader:** Tự động phát hiện trình dựng phần mềm (`detectRenderTier`), áp dụng hồ sơ giới hạn DPR, kích thước bản đồ bóng đổ (`512px` vs `1024px`), phân giải lưới đại dương, giãn nhịp khung hình SwiftShader và khóa bóng đổ cập nhật theo sự kiện (`shadowMap.autoUpdate = false`).
- **Tối Ưu React 19 Concurrent & GPU Lifecycle:** Kết hợp `useDeferredValue` và `startTransition` giúp kéo thanh trượt mượt mà không gây nghẽn khung hình 3D; cập nhật chỉ số FPS qua DOM ref mỗi `500ms` thay vì `setState`; ngắt 100% tải GPU khi ẩn tab (`visibilitychange`), khuất màn hình (`IntersectionObserver`) hoặc mở hộp thoại đọc tài liệu (`tvt:pause-bg-webgl`).
- **Quản Trị Tài Nguyên GPU Không Rò Rỉ:** Tập trung hóa vòng đời tài nguyên WebGL qua `DisposableRegistry`, giải phóng toàn bộ geometry, texture, material, PMREM và DOM listener khi hủy component.

---

## 5. Bảo Mật Ứng Dụng & Toàn Vẹn Dữ Liệu / Security & Cryptographic Engineering

- **Phòng Thủ Chiều Sâu Trình Duyệt (Browser Defense-in-Depth):** Áp dụng Strict OWASP CSP (`default-src 'self'`, `script-src 'self'`, `object-src 'none'`), loại bỏ tuyệt đối mọi điểm tiêm mã DOM (`dangerouslySetInnerHTML`, `innerHTML`, `eval`) kể cả trong bộ phân tích Markdown thuần React JSX.
- **Toàn Vẹn Mật Mã Xuyên Ngôn Ngữ:** Triển khai thuật toán băm `SHA-256` đồng bộ giữa `hashlib.sha256` (Python) và bản cài đặt TypeScript xác thực gói xuất dữ liệu; xây dựng giao thức `?replay=` dùng WebCrypto `SHA-256`, `SplitMix32`, `FNV-1a`, so sánh hằng thời gian `timingSafeHexEqual`, xác thực khung dây chính tắc và chặn prototype pollution (`__proto__`, `constructor`, `prototype`).

---

## 6. Kiểm Thử Tự Động, Đảm Bảo Chất Lượng & CI/CD / Testing & DevOps Rigor

- **Kiểm Thử Đối Chiếu Véc-Tơ Vàng (Golden Vector Parity Testing):** Khóa chặt độ chính xác số học giữa Python Pytest và TypeScript Vitest thông qua tệp chung `tests/golden_vectors.json` cho cả 4 miền (Rossby/Geostrophic, Holland V(r), Jensen-Jimenez-Katic, 24h BESS & SHA-256).
- **Kiểm Toán Tĩnh Kiến Trúc Trong Unit Test:** Tự động quét mã nguồn bằng Vitest để bảo vệ các bất biến kỹ thuật quan trọng: `0 PointLight`, `0 backdrop-filter`, `0` ký tự emoji/dingbat trong giao diện và tài liệu, đồng bộ 100% khóa song ngữ EN/VI, và giới hạn độ dài nhãn chống cắt chữ.
- **Tự Động Hóa CI/CD & Kiểm Định Trực Quan Playwright:** Quy trình GitHub Actions (`ci-and-deploy.yml`) tách 3 giai đoạn kiểm soát chặt (`backend-test` -> `frontend-test-and-build` -> `deploy-pages`), đóng gói Docker sẵn sàng production (`Dockerfile` + `docker-compose.yml`), và kiểm chứng trình duyệt thực bằng Playwright SwiftShader trên cả Desktop (`1440x900`) và Mobile (`390x844`) với `0` lỗi console và `0px` tràn ngang.

---

## 7. Ma Trận Minh Chứng Kỹ Năng / Competency Evidence Matrix

| Nhóm Kỹ Năng / Domain | Kỹ Năng Cốt Lõi | Tệp Minh Chứng Thực Tế | Bằng Chứng Định Lượng |
| :--- | :--- | :--- | :--- |
| **Backend & API** | Python 3.12, FastAPI, Pydantic v2, OpenAPI 3.1.0, Docker | `services/climate-grid-python/app/{main,models,physics}.py`, `openapi/openapi.yaml` | 5 REST endpoints, healthcheck 30s, 100% khớp Golden Vectors |
| **Frontend & UI/UX** | React 19 Concurrent, TypeScript Strict, Bilingual i18n, Accessible Portals | `web/src/App.tsx`, `web/src/components/{AnalyticsDrawer,ProjectDocsDrawer}.tsx`, `web/src/data/i18n.ts` | 0px overflow trên `1440x900` & `390x844`, song ngữ EN/VI đầy đủ |
| **Scientific Computing** | GFD, Holland (1980), Jensen-Jimenez-Katic, Betz, BESS Conservation | `web/src/engine/climatePhysics.ts`, `tests/golden_vectors.json` | `+11.45%` yaw AEP gain, `< 1e-3 MWh` sai số BESS, `Cp <= 16/27` |
| **3D Graphics & GLSL** | Three.js, 6 Custom Shaders, InstancedMesh, Procedural PBR & PMREM | `web/src/graphics/{planetaryShaders,livingClimateActors,studioStageRuntime}.ts` | 0 PointLights, 5 draw calls / 20 tuabin, `< 20ms` Earth bake |
| **Security & Integrity** | OWASP Strict CSP, SHA-256 Parity, Tamper-Evident `?replay=`, Zero XSS | `web/index.html`, `web/src/engine/deterministicReplayCodec.ts` | Constant-time hex compare, prototype pollution guard, 0 `innerHTML` |
| **Testing & CI/CD** | Vitest, Pytest, Static Contract Guards, GitHub Actions, Playwright QA | `web/src/**/*.test.ts`, `.github/workflows/ci-and-deploy.yml` | 91+ frontend tests + docs tests + 0 console errors in Playwright |
