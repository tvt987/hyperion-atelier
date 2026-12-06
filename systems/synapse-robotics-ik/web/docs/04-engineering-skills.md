# 04 - Kỹ Năng Kỹ Thuật Đã Dùng / Engineering Skills Matrix

> Bản đồ năng lực kỹ thuật cấp độ **Solution Architect & Senior/Master Full-Stack Robotics Engineer** được chứng minh trực tiếp qua từng tệp mã nguồn, công thức thuật toán, kiến trúc hiệu năng GPU và quy trình kiểm chứng tự động trong kho mã nguồn **`synapse-robotics-ik`**.

---

## 1. Ma Trận Năng Lực Tổng Quan / Master Engineering Competency Matrix

| Lĩnh Vực Năng Lực / Competency Domain | Kỹ Năng Cốt Lõi / Concrete Skills Demonstrated | Bằng Chứng Trực Tiếp Trong Codebase / Verified Codebase Artifacts |
| :--- | :--- | :--- |
| **Solution & System Architecture** | Thiết kế Bản Sao Số 1:1 đa ngôn ngữ (Python 3.12 + TypeScript ES2022), API Contract-First OpenAPI 3.1.0, ADRs chuẩn hóa quyết định kỹ thuật, chế độ vận hành tĩnh-không-lỗi tự nâng cấp sang Live FastAPI. | `docs/ADR-001-*.md`, `docs/ADR-002-*.md`, `openapi/openapi.yaml`, `web/src/engine/apiClient.ts`, `docker-compose.yml` |
| **Robotics Math & Numerical Control** | Động học thuận DH `4x4`, `SO(3)` axis-angle logarithm, Jacobian giải tích `6x6`, trị riêng Jacobi tuần hoàn (0 BLAS), DLS Levenberg-Marquardt thích nghi + FABRIK 3D hybrid, hoạch định minimum-jerk bậc 5/3, khoảng cách có dấu SDF, động lực học công ảo & nhiệt cuộn dây Class-F, tối ưu Pareto chu kỳ. | `web/src/engine/roboticsEngine.ts`, `services/robotics-ik-python/app/kinematics.py`, `tests/golden_vectors.json` |
| **Real-Time 3D Graphics & GPU Perf** | Three.js PBR thủ tục (0 CDN), PMREM IBL hoán đổi `0 ms`, viết 6 Custom GLSL Shaders, nén draw call bằng `InstancedMesh`, thiết kế ánh sáng 0 `PointLight`, WebGL2 `fenceSync`, phân tầng GPU/SwiftShader thích nghi, vòng lặp rAF Zero-GC, quản trị giải phóng bộ nhớ GPU triệt để. | `web/src/graphics/studioStageRuntime.ts`, `cleanroomWorkcellEngine.ts`, `livingRoboticsActors.ts`, `glslShaderLibrary.ts`, `proceduralPbrFoundry.ts`, `proceduralPmrem.ts` |
| **Frontend UI/UX & Engineering Craft** | Kiến trúc React 19 CAD/CAE bền vững (3D canvas bất biến không unmount), code-splitting `React.lazy` + `manualChunks`, trình đọc Markdown JSX thuần (0 `dangerouslySetInnerHTML`), song ngữ EN/VI khóa cấu trúc khóa 100%, responsive không tràn ngang `1440x900` & `390x844`, phím tắt có bảo vệ ô nhập liệu. | `web/src/App.tsx`, `Robotics3DViewport.tsx`, `RightCadInspector.tsx`, `TrajectoryOscilloscopeDock.tsx`, `KinematicTreePanel.tsx`, `ProjectDocsDrawer.tsx`, `translations.ts`, `robotics.css` |
| **Security, Testing & DevOps CI/CD** | OWASP Strict CSP không `unsafe-eval` / không CDN, kiểm thử SAST tĩnh tự động, kiểm thử tương đương chéo ngôn ngữ bằng Golden Vectors, kiểm thử backend FastAPI/Pydantic v2 (`102 pytest`) + frontend (`104+ Vitest`), đóng gói Docker non-root + healthcheck, GitHub Actions CI song song & triển khai GitHub Pages có cổng chặn. | `web/index.html`, `securityAndI18n.test.ts`, `goldenVectors.test.ts`, `wave9Quality.test.ts`, `wave11Craft.test.ts`, `roboticsActivityDirector.test.ts`, `projectDocs.test.ts`, `Dockerfile`, `.github/workflows/ci-and-deploy.yml` |

---

## 2. Chiều Sâu Kiến Trúc & Thiết Kế Hệ Thống / Architecture & Solution Design Depth

### 2.1 Kiến Trúc Bản Sao Số Xác Định 1:1 (Cross-Language Deterministic Twin)
- **Bài toán kiến trúc:** Làm sao cung cấp trải nghiệm CAD 3D mượt `60 FPS` khi kéo mục tiêu/vật cản trên trình duyệt mà không tạo ra "hai phiên bản toán học lệch nhau" giữa giao diện và máy chủ sản xuất?
- **Giải pháp đã triển khai:** Xây dựng hai động cơ tính toán song song thuần túy (zero native BLAS dependency) tại `services/robotics-ik-python/app/kinematics.py` và `web/src/engine/roboticsEngine.ts`, sau đó khóa chặt độ chính xác số học bằng bộ vector chuẩn `tests/golden_vectors.json` (`schemaVersion: "synapse-robotics-ik-golden-v1"`). Mọi nhánh tính toán — từ `forwardKinematics`, `singularityProbes`, `inverseKinematicsComparison` (6 mốc), `jointDynamics`, `trajectories` cho tới `cycleOptimizer` — đều chạy đối soát tự động ở cả `pytest` lẫn `Vitest`.
- **Chuyển mạch tĩnh/động không lỗi (`apiClient.ts`):** Trên triển khai tĩnh GitHub Pages (`*.github.io`), ứng dụng không bao giờ gọi mù về `localhost:8062` (tránh lỗi Console `ERR_CONNECTION_REFUSED` và vi phạm CSP `connect-src 'self'`). Chỉ khi người dùng bật cờ `?api=live` hoặc chạy sau reverse proxy cùng nguồn, client mới thực thi `fetch('/api/v1/health')` kèm `AbortController` timeout.

### 2.2 Đóng Gói Chuẩn Công Nghiệp & Chuỗi Dữ Liệu ROS 2 MoveIt2
- Thay vì chỉ xuất hình ảnh trực quan, động cơ sinh trực tiếp trọn bộ hồ sơ triển khai nhà máy chuẩn hóa:
  - **URDF XML** khai báo đủ phần tử `<inertial>`, `<visual>`, `<collision>`, `<joint type="revolute">` kèm `<limit effort velocity>`.
  - **MoveIt2 YAML** cấu hình `ros2_distro: jazzy`, `kdl_kinematics_plugin/KDLKinematicsPlugin`, giới hạn vị trí/vận tốc/gia tốc/mô-men cho `shoulder_pan_joint .. wrist_3_joint`.
  - **MoveIt2 `RobotTrajectory` JSON** chứa từng điểm thời gian (`sec`, `nanosec`, `positions`, `velocities`, `accelerations`, `effort`).
  - **Biên Bản Nghiệm Thu Phòng Sạch ISO-Class-4 (`.md`)** tổng hợp KPI, bảng DH và kiểm toán nhiệt cuộn dây từng khớp.

---

## 3. Chiều Sâu Toán Học Robot & Đồ Họa Thời Gian Thực / Math & 3D Graphics Mastery

### 3.1 Toán Học Tuyến Tính & Điều Khiển Chuyển Động Không Thư Viện Ngoài
- **Giải tích `SO(3)` & Chống Kỳ Dị:** Cài đặt trực tiếp phép toán ma trận quay ZYX, ánh xạ logarit trục-góc trên nhóm Lie `SO(3)` (kèm dự phòng Siciliano tại biên quay `180 deg`), và phép phân rã trị riêng đối xứng Jacobi tuần hoàn ngay trong Python thuần và TypeScript thuần.
- **Kỹ thuật lai hình học + giải tích (`FABRIK + DLS`):** Kết hợp tốc độ hội tụ toàn cục của FABRIK 3D (xử lý tam giác `a_2 = 0.425 m`, `a_3 = 0.392 m`) với độ chính xác hướng 6 bậc tự do của Levenberg-Marquardt DLS có thích nghi hệ số giảm chấn theo chỉ số Yoshikawa `w`.
- **Hình học va chạm 3D chuẩn xác:** Đo khoảng cách nhỏ nhất từ tâm hình cầu vật cản tới đoạn thẳng của từng khâu cơ khí thay vì chỉ kiểm tra điểm đầu TCP, đồng thời lập quỹ đạo vòng cung Bezier nằm trong vỏ tầm với hợp lệ.

### 3.2 Kỹ Thuật Đồ Họa 3D & Tối Ưu Hiệu Năng GPU (Performance Engineering)
- **Kỷ luật Zero-Allocation trong vòng lặp `requestAnimationFrame`:** Toàn bộ vector, ma trận, quaternion và mảng `sweepJointEntries` được cấp phát đúng 1 lần trước vòng lặp (`StudioStageRuntime.scratch`, `LivingRoboticsActors` scratch vectors), tránh hoàn toàn đợt dừng thu gom rác (GC pause) giữa các khung hình.
- **Lập trình GLSL Shader trực tiếp:** Tự viết 6 shader vertex/fragment tích hợp `#include <tonemapping_fragment>` và `#include <colorspace_fragment>` tuân thủ ACES Filmic HDR + sRGB, xử lý chiếu sáng Fresnel, sóng quét tia laser, dải tốc độ dòng chảy và phủ nhiệt mô-men không cần texture ngoài.
- **Quản trị tài nguyên GPU & Chống nghẽn khung hình:**
  - `DisposableRegistry` theo dõi tập trung mọi `BufferGeometry`, `Material`, `Texture`, `PMREM` để thu hồi 100% VRAM khi unmount.
  - Tự động nhận diện phần cứng (`high-gpu` vs `balanced-swiftshader`), kiểm soát áp lực hàng đợi bằng WebGL2 `fenceSync`, tắt hoàn toàn `PointLight`, tắt `backdrop-filter`, và tạm dừng WebGL bằng sự kiện `tvt:pause-bg-webgl` khi mở ngăn kéo tài liệu.

---

## 4. Kỷ Luật Kiểm Thử, Bảo Mật & Vận Hành CI/CD / Testing, Security & DevOps Rigor

| Tầng Kiểm Định / Verification Layer | Công Cụ & Tập Tin Kiểm Thử | Phạm Vi Bảo Chứng / What Is Proven |
| :--- | :--- | :--- |
| **Backend Unit & API Contract** | `pytest -q` (`services/robotics-ik-python/tests/`: `102 passed`) | Độ chính xác DH/IK/Trajectory/Dynamics, kiểm tra biên Pydantic v2 (`422` cho input lỗi), toàn bộ 7 điểm cuối REST API và đối soát `golden_vectors.json`. |
| **Frontend Kinematics & Parity** | `Vitest` (`roboticsEngine.test.ts` — 45 tests, `goldenVectors.test.ts` — 24 tests) | Trùng khớp 1:1 với backend Python trên sai số vị trí, góc khớp, mô-men, nhiệt độ, năng lượng chu kỳ và Pareto optimizer. |
| **Living World Choreography** | `Vitest` (`roboticsActivityDirector.test.ts` — 9 tests) | Kẹp `dt <= 0.05s`, chuyển đủ 4 pha tự động và thủ công, giảm lực ISO-15066 `< 70 N`, nâng vương miện QC `<= 0.02 mm`, khóa bất biến 0 `PointLight` & 0 `backdrop-filter`. |
| **Craft, 60 FPS & Accessibility** | `Vitest` (`wave9Quality.test.ts` — 7 tests, `wave11Craft.test.ts` — 10 tests) | Camera lerp hàm mũ, tạm dừng `visibilitychange`/`IntersectionObserver`, `prefers-reduced-motion`, 5+ PBR stacks, 4+ GLSL shaders, vòng lặp rAF không cấp phát `new THREE.Vector3`. |
| **OWASP Security, i18n & Docs** | `Vitest` (`securityAndI18n.test.ts` — 9 tests, `projectDocs.test.ts`) | Strict CSP không `unsafe-eval`, 0 sink XSS/SAST, 0 emoji/dingbat, 100% khóa song ngữ EN/VI trùng khớp, 4 tệp tài liệu độc lập nạp đầy đủ và sạch thẻ HTML nguy hiểm. |
| **CI/CD & Headless Visual QA** | `.github/workflows/ci-and-deploy.yml` + Playwright `qa_docs.py` | Chạy song song `backend-pytest` (Python 3.12) & `frontend-vitest-and-build` (Node 22) trước khi cấp quyền `deploy-pages`; kiểm chứng trực quan Playwright ở `1440x900` và `390x844` với `0` lỗi Console và `0px` tràn ngang. |
