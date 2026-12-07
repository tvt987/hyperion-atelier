# 04 - Kỹ Năng Kỹ Thuật Đã Dùng / Engineering Skills Matrix

> Hồ sơ năng lực thực chứng ở cấp độ **Solution Architect & Principal/Senior Engineer** được thể hiện trực tiếp qua mã nguồn, toán học, kiến trúc đồ họa và kỷ luật kiểm thử của dự án **Stratos Drone Swarm**.

---

## 1. Kiến Trúc Hệ Thống & Thiết Kế Phân Tán / Systems Architecture & Distributed Engineering

| Kỹ năng / Skill | Bằng chứng thực tế trong `stratos-drone-swarm` / Codebase Proof | Cấp độ / Level |
| :--- | :--- | :--- |
| **Cross-Language Deterministic Twin Architecture** | Xây dựng đồng thời hai động cơ Python (`services/swarm-autonomy-python/app/`) và TypeScript (`web/src/engine/`) khớp toán học `1:1` nhờ `LCG-32`, kiểm chứng chéo bằng bộ test `goldenVectors.test.ts` và hợp đồng `openapi/openapi.yaml`. | Solution Architect |
| **Byzantine Fault-Tolerant Distributed Consensus** | Thiết kế giao thức lai **Raft-Gossip** kết hợp xác thực tầng vật lý UWB (`consensus.ts` / `consensus.py`): tách bạch lỗi bị nhiễu RF khỏi hành vi giả mạo Byzantine, duy trì bất biến `f <= floor((N - 1) / 3)` và failover thủ lĩnh không gián đoạn. | Senior / Master |
| **Architecture Decision Records (ADRs)** | Văn bản hóa rõ ràng bối cảnh, đánh đổi (`O(N^2)` cho `N <= 64`, phụ tải `+14 W` cho UWB fallback) và hệ quả kiến trúc tại `docs/ADR-001` và `docs/ADR-002`. | Solution Architect |
| **Contract-First REST API & Containerization** | Thiết kế API FastAPI + Pydantic v2 theo chuẩn OpenAPI 3.1.0, CORS giới hạn chặt, cùng `docker-compose.yml` có healthcheck phụ thuộc dịch vụ giữa backend Python `8051` và frontend Node 22 `5173`. | Senior Backend |
| **SRE Observability & Chaos Engineering** | Tự cài đặt **Gil Tene HDR Latency Histogram** (`2,560` bucket `BigUint64Array` bằng phép toán bit thuần, chống tràn `UINT64`) + bộ tiêm lỗi 4 vector `SplitMix32` + cảnh báo đốt ngân sách lỗi đa cửa sổ Google SRE (`chaosSloStressEngine.ts`). | Staff / SRE |

---

## 2. Toán Học Ứng Dụng, Robotics & Thuật Toán / Applied Math, Robotics & Algorithms

| Kỹ năng / Skill | Bằng chứng thực tế trong mã nguồn / Codebase Proof |
| :--- | :--- |
| **3D Optimal Reciprocal Collision Avoidance (ORCA)** | Cài đặt từ gốc hình nón vật cản vận tốc cắt cụt 3D (`computeOrcaVelocity3d`), chiếu nửa mặt phẳng lặp 2 vòng với trọng số hợp tác `0.52` vs tránh đơn phương `1.00`. |
| **Control Barrier Functions (CBF) Forward Invariance** | Ràng buộc an toàn hình học cứng `h(x) = ||p - c||^2 - R_safe^2 >= 0` cho cả cặp UAV (`evaluateCbfBarrierMargins`) lẫn vùng xâm nhập RF Wave 18 (`enforceCbfClearance3d`). |
| **Statistical Estimation & Sensor Fusion (EKF / Fisher Matrix)** | Xây dựng Ma trận Thông tin Fisher trọng số `I = H^T W H + P_imu^{-1}` và nghịch đảo giải tích ma trận đối xứng `3x3` (`invert3x3Symmetric`) tính `P_xx/P_yy/P_zz`, RMSE 3D và `GDOP / HDOP / VDOP`. |
| **Combinatorial Optimization (Kuhn-Munkres / Hungarian)** | Triển khai bộ giải gán tuyến tính tối ưu `O(N^3)` (`solveHungarianAssignment`) trên `Float64Array`/`Int32Array` để tối thiểu hóa tổng quãng đường chuyển đội hình. |
| **Spectral Graph Theory (Cyclic Jacobi Eigensolver)** | Tự viết bộ giải trị riêng Jacobi tuần hoàn không phụ thuộc thư viện ngoài (`computeAlgebraicConnectivityLambda2`) để đo trị riêng Fiedler `lambda_2` trên mạng RF UWB. |
| **Geodesy & Flight Planning Standards** | Chuyển đổi hệ tọa độ cục bộ ENU sang kinh vĩ độ **WGS-84** và biên dịch chuỗi lệnh chuẩn **MAVLink v2 / QGroundControl `.plan`** + **RFC 7946 GeoJSON** (`mavlinkExport.ts` / `mavlink.py`). |

---

## 3. Đồ Họa 3D WebGL2, GLSL Shaders & Tối Ưu 60 FPS / 3D Graphics & Performance Engineering

- **Custom GLSL Shader Engineering (`stratosShaders.ts`, `glslShaderLibrary.ts`):** Viết 5+ shader GLSL gồm bầu trời khí quyển 3 thời điểm (`predawn`, `noon`, `nvg-night`), địa hình pha trộn độ cao kèm sương mù, sông băng với đạo hàm riêng giải tích, vòm nhiễu Fresnel hình lục giác, tia gió/LiDAR thể tích và chế độ cắt lớp VIO.
- **Procedural PBR Material Foundry & PMREM IBL (`proceduralPbrFoundry.ts`, `proceduralPmrem.ts`):** Tạo `>= 23` bản đồ texture PBR hoàn toàn bằng thuật toán (0 file ảnh ngoài, 0 CDN) kết hợp `SkyDiurnalPMREM` và kiến trúc **0 PointLights** để đạt chất lượng hình ảnh điện ảnh mà không nặng GPU.
- **Zero-GC Frame Loop & GPU Tier Adaptation (`studioStageRuntime.ts`, `swarmActivityDirector.ts`):**
  - Tiền cấp phát toàn bộ `StageScratchPool` (`Vector3`, `Matrix4`, `Quaternion`, `Raycaster`) và mảng trạng thái diễn tập để loại bỏ rác bộ nhớ (GC pause) trong `rAF`.
  - Hỗ trợ `WebGL2 fenceSync`, lưu đệm shadow map (`shadowMap.autoUpdate = false`), thích ứng DPR 3 nấc trên GPU thật, và dừng hoàn toàn vòng lặp vẽ qua `tvt:pause-bg-webgl`, `visibilitychange`, và `IntersectionObserver`.
- **Procedural 3D Autonomous Hardware & Living World Choreography (`livingSwarmActors.ts`, `swarmActivityDirector.ts`):** Thiết kế Trạm Phóng UAV Tự Hành 4 khoang có cửa vỏ sò thủy lực + khay nâng UAV dự bị, Tháp Radar Mảng Pha Chống Nhiễu AESA tự bám mục tiêu 3D, Xe Bánh Xích Tiếp Sóng UGV có cột laser khớp động + LiDAR 360 độ, màn hình radar `CanvasTexture` cập nhật tiết chế (`~6 Hz`), và cỗ máy trạng thái 4 pha tất định với `dt` kẹp `[0, 0.05]`.
- **React 19 Concurrency & Bundle Hygiene (`App.tsx`, `vite.config.ts`):** Sử dụng `useDeferredValue`, `startTransition`, `React.lazy`, `IntersectionObserver` cho phần dưới nếp gấp, và tách `manualChunks` (`three`, `react`, `graphics-aaa`, `workbench-deep`, lazy `ProjectDocsDrawer`) giữ tốc độ nạp ban đầu `T=0` tối ưu.

---

## 4. Bảo Mật, Kiểm Thử Tự Động & Kỷ Luật Chất Lượng / Security, Testing & Quality Rigor

- **Cryptographic Replay Verification (`deterministicReplayCodec.ts`):** Triển khai cơ chế chống giả mạo `?replay=` dùng `WebCrypto SHA-256`, so sánh chuỗi thời gian hằng số (`timingSafeHexEqual`), canonical JSON và bộ lọc chống prototype pollution.
- **Automated SAST & Policy-as-Code Test Suite:**
  - `i18nAndSecurity.test.ts`: Quét tĩnh toàn bộ `web/src` xác nhận 100% đối xứng song ngữ `EN / VI`, `0` UI emoji, `0` lỗ hổng DOM/eval sink, `replaceChildren()` cho WebGL mount và OWASP CSP nghiêm ngặt không `unsafe-eval`.
  - `wave9Smoothness.test.ts`: Khóa cứng các chuẩn chống giật (`preserveDrawingBuffer: false`, `fenceSync`, `shadowMap.autoUpdate = false`, `0 backdrop-filter`, `overflow-x: clip`, anti-scroll-trap wheel).
  - `swarmPhysics.test.ts`, `uwbSlam.test.ts`, `consensus.test.ts`, `goldenVectors.test.ts`, `mavlinkExport.test.ts`, `graphicsAndTerrain.test.ts`, `swarmActivityDirector.test.ts`, và `projectDocs.test.ts`: Phủ kiểm thử đơn vị toàn bộ chuỗi từ vật lý, toán học, đồ họa, diễn tập Living World cho tới bộ tài liệu nhúng.
- **Zero-Proxy Visual & Responsive Verification:** Xác minh trực tiếp bản dựng production bằng Playwright headless Chromium (SwiftShader) trên cả màn hình desktop (`1440x900`) và di động (`390x844`), kiểm soát `0` lỗi console/pageerror và `0px` tràn ngang (horizontal overflow).
