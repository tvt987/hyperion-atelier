# 03 - Công Nghệ Bên Trong / Tech Stack & Architecture

> Phân tích toàn diện kiến trúc kỹ thuật của **Synapse Robotics v4.0 (`synapse-robotics-ik`)**: phiên bản ngăn xếp công nghệ thực tế từ `package.json` & `requirements.txt`, cấu trúc mô-đun monorepo, động cơ toán học 6-DOF 1:1, đường ống PBR/GLSL WebGL, chiến lược chống giật `60 FPS` (Real-GPU Adaptive + SwiftShader, 0 `PointLight`) và lớp phòng thủ bảo mật OWASP Strict CSP.

---

## 1. Bảng Công Nghệ Thực Tế / Verified Tech Stack

### Frontend Studio (`web/package.json` — `synapse-robotics-ik-web@3.0.0`, Studio UI `v4.0`)
| Thành Phần / Layer | Công Nghệ & Phiên Bản Thực Tế | Vai Trò Trong Hệ Thống / Architectural Role |
| :--- | :--- | :--- |
| **UI Runtime** | `react ^19.0.0`, `react-dom ^19.0.0` | Giao diện CAD/CAE bền vững 4 vùng, `React.lazy`, `Suspense`, `createPortal`, trạng thái bất biến tối ưu bằng `useMemo`/`useCallback`. |
| **3D WebGL Engine** | `three ^0.174.0` (`@types/three ^0.174.0`) | Dựng buồng phòng sạch ISO-4, cánh tay 6-DOF, PMREM IBL, 6 PBR stacks, 6 GLSL shaders, `OrbitControls`, `Raycaster`, `InstancedMesh`. |
| **Language & Compiler** | `typescript ^5.7.3` (`target: ES2022`, `strict: true`) | Kiểm tra kiểu nghiêm ngặt (`noUnusedLocals`, `noUnusedParameters`, `noFallthroughCasesInSwitch`) cho động cơ toán học và UI. |
| **Build & Bundler** | `vite ^6.2.0`, `@vitejs/plugin-react ^4.3.4` | Đóng gói ESM tối ưu với `base: '/synapse-robotics-ik/'`, proxy dev `/api/v1 -> 127.0.0.1:8062` và phân tách `manualChunks`. |
| **Test Framework** | `vitest ^3.0.9` (`environment: 'node'`) | Chạy toàn bộ bộ kiểm thử động học, golden vectors 1:1, bảo mật CSP/SAST, song ngữ EN/VI, Wave 9/11/18 craft & tài liệu. |

### Backend Robotics Service (`services/robotics-ik-python/requirements.txt` — API `v4.0.0`)
| Thành Phần / Layer | Công Nghệ & Phiên Bản Thực Tế | Vai Trò Trong Hệ Thống / Architectural Role |
| :--- | :--- | :--- |
| **Runtime & Container** | `python:3.12-slim` (non-root user `robotics`) | Dịch vụ tính toán động học thuần Python không phụ thuộc BLAS/LAPACK ngoài, kèm Docker `HEALTHCHECK` cổng `:8062`. |
| **REST Framework** | `fastapi >=0.115.0,<1.0.0`, `uvicorn[standard] >=0.32.0` | Cung cấp 7 điểm cuối `/api/v1/*` chuẩn OpenAPI 3.1.0 (`openapi/openapi.yaml`) với danh sách CORS giới hạn chặt. |
| **Validation & Serialization** | `pydantic >=2.9.0,<3.0.0`, `pyyaml >=6.0.2` | Kiểm tra biên tọa độ, góc khớp `[-180, 180] deg`, tải trọng `0..12 kg`, bán kính vật cản và xuất cấu hình MoveIt2 YAML. |
| **Backend Testing** | `pytest >=8.3.0`, `httpx >=0.27.0` | 102 bài kiểm thử tự động (`test_kinematics_engine.py`, `test_golden_vectors.py`, `test_robotics_api.py`). |

---

## 2. Kiến Trúc Monorepo & Phân Tầng Mô-đun / Modular Architecture

```text
synapse-robotics-ik/
|-- docs/                                    # ADRs (ADR-001, ADR-002) & 4-part Bilingual Dossier
|-- openapi/openapi.yaml                     # OpenAPI 3.1.0 API Contract (7 endpoints)
|-- tests/golden_vectors.json                # Canonical cross-language parity schema v1
|-- docker-compose.yml                       # Local orchestration: API (:8062) + Web (:4262)
|-- .github/workflows/ci-and-deploy.yml      # Parallel Pytest + Vitest/Build -> GitHub Pages
|-- services/robotics-ik-python/
|   |-- Dockerfile                           # Non-root python:3.12-slim + active healthcheck
|   |-- app/kinematics.py                    # 1:1 Python DH/DLS/FABRIK/Min-Jerk/Torque engine
|   |-- app/schemas.py                       # Pydantic v2 strict bounds & validators
|   |-- app/main.py                          # FastAPI v4.0.0 REST service
|   `-- tests/                               # 102 pytest cases (engine + golden vectors + API)
`-- web/
    |-- index.html                           # Strict OWASP CSP meta tag (zero external CDNs)
    |-- vite.config.ts                       # manualChunks splitting incl. lazy project-docs
    |-- docs/                                # 4 standalone .md files imported via Vite ?raw
    `-- src/
        |-- App.tsx                          # Persistent Archetype A2 layout & shortcuts
        |-- engine/roboticsEngine.ts         # 1:1 TypeScript twin (1,954 LOC)
        |-- engine/apiClient.ts              # Zero-error static-first / opt-in ?api=live client
        |-- engines/roboticsActivityDirector.ts # Wave 18 4-phase ISO-15066 choreography engine
        |-- graphics/studioStageRuntime.ts   # Adaptive GPU/SwiftShader runtime + WebGL2 fenceSync
        |-- graphics/cleanroomWorkcellEngine.ts # 6-DOF cobot, PMREM, 6 PBR stacks, 5 GLSL shaders
        |-- graphics/livingRoboticsActors.ts # AMR-07 wafer shuttle, overhead vision gantry, conveyor, ISO-15066 pillars, QC crown
        |-- graphics/glslShaderLibrary.ts    # Reusable VolumetricField & physical GLSL library
        |-- graphics/proceduralPbrFoundry.ts # Zero-CDN procedural PBR DataTexture generator
        |-- graphics/proceduralPmrem.ts      # ClinicalDaylightPMREM & ObsidianLabPMREM
        |-- graphics/spatialToolsOverlay.ts  # HoverCalloutManager & MeasurementRulerTool
        |-- components/                      # Viewport, Tree, Inspector, Oscilloscope, DocsDrawer
        `-- i18n/translations.ts             # 100% key-parity EN/VI dictionary
```

### Danh Sách 7 Điểm Cuối REST API (`services/robotics-ik-python/app/main.py`)
1. `GET /api/v1/health` — Trạng thái dịch vụ, số bậc tự do (`dof=6`), tầm với tối đa (`max_reach_m=1.012`), bộ giải & quy luật hỗ trợ.
2. `POST /api/v1/solve-ik` — Giải IK (`dls` hoặc `fabrik_hybrid`), trả về góc khớp, sai số TCP (mm/deg), ma trận `T_06` và báo cáo Yoshikawa.
3. `POST /api/v1/plan-trajectory` — Hoạch định quỹ đạo `quintic` / `cubic`, tạo đường vòng Bezier tránh trụ vật cản và kiểm tra khoảng cách SDF.
4. `POST /api/v1/joint-dynamics` — Tính mô-men tĩnh trọng lực, tải trọng, quán tính động, dòng pha, tổn hao điện năng và nhiệt cuộn dây Class-F.
5. `POST /api/v1/export-urdf` — Xuất gói URDF XML, MoveIt2 YAML, MoveIt2 `RobotTrajectory` JSON, bảng DH và biên bản nghiệm thu `.md`.
6. `POST /api/v1/compare-solvers` — Chạy đối chứng A/B song song giữa `DLS` và `FABRIK + DLS Hybrid` kèm khuyến nghị bộ giải tối ưu.
7. `POST /api/v1/optimize-cycle` — Quét đường biên Pareto tìm chu kỳ an toàn ngắn nhất thỏa đồng thời giới hạn mô-men, nhiệt và khoảng cách SDF.

---

## 3. Động Cơ Toán Học Động Học, Quỹ Đạo & Nhiệt Học / Kinematics & Physics Engine

### 3.1 Bảng Thông Số Denavit-Hartenberg (DH) & Phần Cứng Khớp 6-DOF
Mỗi khâu biến đổi theo công thức chuẩn `A_i = R_z(theta_i) * T_z(d_i) * T_x(a_i) * R_x(alpha_i)` (tầm với tối đa `MAX_REACH_M = 0.425 + 0.392 + 0.100 + 0.095 = 1.012 m`, góc khởi tạo chuẩn `DEFAULT_HOME_JOINTS_DEG = [15, 62, -78, -14, -78, 10]`):

| Khớp | Tên ROS 2 | `a_i` (m) | `d_i` (m) | `alpha_i` (deg) | Mô-men Đỉnh / Liên Tục (N.m) | Khối Lượng Khâu (kg) | `K_t` (N.m/A) | `R_w` (Ohm) |
| :--- | :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `J1` | `shoulder_pan_joint` | `0.000` | `0.180` | `+90.0` | `150.0 / 97.5` | `3.70` | `12.5` | `0.48` |
| `J2` | `shoulder_lift_joint` | `0.425` | `0.000` | `0.0` | `150.0 / 97.5` | `8.39` | `12.5` | `0.48` |
| `J3` | `elbow_joint` | `0.392` | `0.000` | `0.0` | `150.0 / 97.5` | `2.33` | `11.0` | `0.52` |
| `J4` | `wrist_1_joint` | `0.000` | `0.133` | `+90.0` | `28.0 / 18.2` | `1.22` | `4.2` | `1.15` |
| `J5` | `wrist_2_joint` | `0.000` | `0.100` | `-90.0` | `28.0 / 18.2` | `1.22` | `4.2` | `1.15` |
| `J6` | `wrist_3_joint` | `0.000` | `0.095` | `0.0` | `28.0 / 18.2` | `0.25` | `3.8` | `1.25` |

### 3.2 Giải Tích Jacobian, Yoshikawa & Động Học Ngược DLS + FABRIK
- **Jacobian hình học `6x6`:** Lắp trực tiếp từ trục khớp `z_j` và gốc hệ tọa độ `p_j`: `J_v[:, j] = z_j x (p_e - p_j)`, `J_w[:, j] = z_j` (được kiểm chứng sai khác `< 1e-5` so với sai phân trung tâm).
- **Trị riêng & Elip Yoshikawa:** Dùng bộ giải trị riêng đối xứng Jacobi tuần hoàn (không cần BLAS/LAPACK) trên `J * J^T` để tính `w = sqrt(det(J * J^T))`, phổ `sigma_1 .. sigma_6`, hệ số điều kiện `k = sigma_1 / sigma_6`, và trên `J_v * J_v^T` cho 3 bán trục elip tịnh tiến 3D.
- **DLS Levenberg-Marquardt thích nghi:** Giải hệ `(J_eff * J_eff^T + lambda_eff^2 * I) y = e_eff`, cập nhật `dq = J_eff^T y` có giới hạn bước `<= 0.35 rad` và kẹp góc `[-180, 180] deg`. Sai số hướng dùng ánh xạ logarit trục-góc trên `SO(3)` (`log(R_target * R_curr^T)`) kèm dự phòng tích có hướng Siciliano gần `180 deg`. Khi `w < 0.015`, `lambda_eff` tự động nâng cao để chống bùng nổ vận tốc.
- **Khởi động ấm FABRIK Hybrid:** Trong chế độ `fabrik_hybrid`, bước lặp FABRIK 3D giải tam giác vai-khuỷu-cổ tay (`a_2 = 0.425 m`, `a_3 = 0.392 m`) rồi bàn giao nghiệm khởi tạo cho DLS tinh chỉnh đạt sai số dưới milimét.

### 3.3 Quỹ Đạo Minimum-Jerk, Tránh Vật Cản SDF & Nhiệt Học Class-F
- **Quy luật thời gian:** `quintic` dùng `s(tau) = 10*tau^3 - 15*tau^4 + 6*tau^5` triệt tiêu hoàn toàn vận tốc và gia tốc hai đầu mút; `cubic` dùng `s(tau) = 3*tau^2 - 2*tau^3`.
- **Tránh vật cản Bezier 3D & kiểm tra từng khâu:** Nếu dây cung thẳng cắt bán kính an toàn `R_safe = obstacleRadiusM + safetyMarginM`, hệ thống tổng hợp điểm điều khiển nâng `P_ctrl` bên trong vỏ làm việc (`r_xy <= 0.78 m`, `z in [0.12, 0.92] m`) tạo đường cong Bezier bậc hai, sau đó đo khoảng cách hình học chính xác từ tâm vật cản tới toàn bộ các đoạn khâu `J1->J2 .. J5->J6`.
- **Mô-men công ảo & nhiệt cuộn dây:** Tổng hợp `tau_links` (trọng lực từng khâu) + `tau_payload` (tải trọng TCP `g = 9.80665 m/s^2`) + `I_eff * q_ddot + b * q_dot`; từ đó suy ra dòng điện `I = |tau| / K_t`, tổn hao đồng `I^2 * R_w` và nhiệt độ trạng thái ổn định so với nhiệt độ môi trường (`28 C`) và trần Class-F (`110 C`).

---

## 4. Đường Ống Đồ Họa 3D PBR, Custom GLSL & Kiến Trúc Chống Giật 60 FPS

### 4.1 Đồ Họa Thủ Tục Không Phụ Thuộc CDN (Zero External Assets)
- **Pre-baked PMREM IBL:** Dựng trước đồng thời `ClinicalDaylightPMREM` và `ObsidianLabPMREM` lúc khởi tạo; việc chuyển chế độ ánh sáng chỉ trỏ lại `scene.environment` trong `0 ms`.
- **6 Bộ Kết Cấu PBR Thủ Tục (`proceduralPbrFoundry.ts`):** `createOpticalBreadboardPbr`, `createBrushedMetalPbr` (brushed-titanium & anodized-obsidian), `createForgedCarbonPbr`, `createCopperPcbPbr`, `createArchitecturalConcretePbr` (tổng 24 `DataTexture` cục bộ).
- **6 Custom GLSL Shaders Đang Hoạt Động:**
  1. `VolumetricFieldGLSL` chế độ `streamline-ribbon` (dải quỹ đạo thể tích 3D).
  2. `VolumetricFieldGLSL` chế độ `fresnel-barrier` (vỏ cầu SDF quanh trụ đo quang `OB-1`).
  3. `VolumetricFieldGLSL` chế độ `von-mises-fea` (phủ nhiệt/ứng suất trên khối elip & cấu trúc).
  4. `ActuatorTorqueHaloGLSL` (vòng hào quang mô-men động theo tải trên 6 khớp harmonic-drive).
  5. `TcpLaserSightGLSL` (tia laser định vị lục bảo cộng hưởng tại đầu `Tool0 TCP`).
  6. `IsoSafetyCurtainGLSL` (hàng rào laser an toàn ISO-15066 dùng `NormalBlending` nổi bật cả dưới ánh sáng phòng sạch ban ngày).
- **Hình Học Điêu Khắc & Nén Draw Call:** Dùng `ExtrudeGeometry` (thân xe tự hành AMR-07 bo cạnh, cánh tay cobot, cụm camera lập thể), `LatheGeometry` (ống kính đo xa giàn quang học, khớp harmonic-drive), `TubeGeometry` cùng các khối `InstancedMesh` (8 thanh nâng cắt kéo AMR, 6 con lăn nạp, 4 tấm wafer FOUP, 40 mắt diode trụ rèm laser, 14 thanh băng tải, 20 tia laser an toàn ngang, 24 vạch du xích vương miện QC). Màn hình console (`512x320`) và màn hình LCD trên xe AMR-07 (`256x144`) vẽ bằng `CanvasTexture` chỉ cập nhật lại khi chữ ký trạng thái thay đổi.

### 4.2 Chiến Lược 60 FPS, Zero PointLights & Chống Nghẽn SwiftShader (`StudioStageRuntime`)
1. **Tuyệt Đối 0 `PointLight` (Zero PointLights):** Toàn bộ buồng phòng sạch và tập thực thể sống chỉ sử dụng đúng 1 `HemisphereLight` + 2 `DirectionalLight` (1 đèn chính đổ bóng + 1 đèn viền xanh) — được khóa cứng bằng kiểm thử hồi quy tự động (`expect(src).not.toContain('PointLight')`).
2. **Tự Động Phân Tầng GPU Thật vs. Phần Mềm SwiftShader (`detectRenderTier`):**
   - **`high-gpu` (GPU rời):** `maxDpr <= 2` (giới hạn thực tế `1.5`, GPU tích hợp Intel/AMD `1.25`), shadow map `2048px` (`PCFSoftShadowMap`), selective half-resolution `UnrealBloomPass` (chỉ bật trên GPU rời, tự tắt trên iGPU). Nếu EMA thời gian khung vượt `24 ms` trong 6 khung liên tiếp, `stepDownHardwareQuality()` tự động ngắt `shadowMap.autoUpdate`, gỡ bloom và hạ `hwDprScale` (`1.0 -> 0.85 -> 0.72`).
   - **`balanced-swiftshader` (Headless/Software):** `maxDpr = 0.85`, shadow map `512px/1024px` (`PCFShadowMap`), `shadowMap.autoUpdate = false` (chỉ bake lại bóng qua `invalidateShadows()` khi scene đổi pha/vật cản/ánh sáng), tắt bloom và giữ nhịp gửi lệnh `>= 110 ms` chống nghẽn hàng đợi Chromium GPU.
3. **Đồng Bộ Không Khóa & Nhường Băng Thông Tương Tác:**
   - **WebGL2 `fenceSync` + `clientWaitSync`:** Ngăn hàng đợi lệnh GPU dồn đống mà không chặn luồng chính (timeout tự xả `160 ms`).
   - **Scroll-Burst Yield (`220 ms`):** Tạm nhường 100% băng thông compositor khi người dùng cuộn bánh xe chuột.
   - **Tạm Dừng Hoàn Toàn Khi Ẩn Hoặc Mở Modal (0% GPU):** Tự động dừng vòng `rAF` theo `document.visibilitychange`, `IntersectionObserver({ threshold: 0.05 })` và sự kiện tùy biến **`tvt:pause-bg-webgl`** do ngăn kéo Tài Liệu (`ProjectDocsDrawer`) phát ra khi mở/đóng.
   - **Vòng Lặp Nóng Zero-GC & Không `backdrop-filter`:** Tái sử dụng toàn bộ buffer `Vector3`/`Matrix4`/`Quaternion`/`sweepJointEntries`, kiểm tra chữ ký tư thế `poseSig` để bỏ qua rebuild FK dư thừa, cập nhật FPS pill qua DOM `ref` mỗi `500 ms` và cấm tuyệt đối `backdrop-filter` trong CSS để tránh tốn chi phí blur composite.

---

## 5. Bảo Mật OWASP Strict CSP & Tối Ưu Phân Tách Bundle / Security & Code Splitting

- **OWASP Strict CSP (`web/index.html`):**
  ```text
  default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline';
  img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self';
  object-src 'none'; base-uri 'self'; form-action 'self'
  ```
- **Zero-SAST Invariant:** Bộ test `securityAndI18n.test.ts` quét toàn bộ mã nguồn `.ts`, `.tsx`, `.css` bảo đảm không tồn tại `dangerouslySetInnerHTML`, `.innerHTML =`, `.outerHTML =`, `document.write(`, `eval(`, `new Function(`, hay ký tự emoji/dingbat. Trình đọc tài liệu `ProjectDocsDrawer.tsx` chuyển đổi Markdown sang cây React JSX thuần 100%.
- **Phân Tách Gói Tối Ưu (`vite.config.ts` `manualChunks`):** Tách độc lập `react-vendor`, `three-vendor`, `robotics-engine`, `graphics-aaa`, `workbench-deep`, `i18n-dict` và đặc biệt là gói **`project-docs`** (chứa `ProjectDocsDrawer.tsx` cùng 4 tệp `.md?raw`), chỉ tải lười (`React.lazy` + `Suspense`) khi người dùng bấm nút `Docs & Tech`, giữ nguyên 100% ngân sách tải ban đầu tại `T = 0`.
