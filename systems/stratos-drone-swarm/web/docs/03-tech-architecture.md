# 03 - Công Nghệ Bên Trong / Tech Stack & Architecture

> Tài liệu phân tích chi tiết ngăn xếp công nghệ, kiến trúc mô-đun monorepo, các động cơ toán học/đồ họa cốt lõi, chiến lược giữ vững **60 FPS** trên GPU thực & SwiftShader và chuẩn phòng thủ bảo mật **OWASP CSP** của `stratos-drone-swarm`.

---

## 1. Ngăn Xếp Công Nghệ Chính Xác / Exact Tech Stack Versions

### Frontend 3D Digital Twin (`web/package.json`)
| Thành phần / Package | Phiên bản / Version | Vai trò kiến trúc / Architectural Role |
| :--- | :--- | :--- |
| `react` / `react-dom` | `^19.0.0` | Giao diện C2 bất đồng bộ với `useDeferredValue`, `startTransition`, `React.lazy`, `createPortal` |
| `three` | `^0.172.0` | Bộ máy đồ họa WebGL2, `InstancedMesh`, `LineSegments`, `ShaderMaterial`, `PMREMGenerator` |
| `typescript` | `~5.7.2` | Kiểm tra kiểu tĩnh nghiêm ngặt (`strict`, `noUnusedLocals`, `noUnusedParameters`) |
| `vite` | `^6.0.7` | Đóng gói ES2022, tách chunk thủ công (`manualChunks`), nhập tài liệu tĩnh `?raw` |
| `vitest` | `^3.0.4` | Bộ kiểm thử đơn vị tốc độ cao (Node environment) bảo vệ parity toán học, shader và SAST |

### Backend Autonomy Service (`services/swarm-autonomy-python/requirements.txt`)
| Thành phần / Package | Phiên bản / Version | Vai trò kiến trúc / Architectural Role |
| :--- | :--- | :--- |
| `Python` + `fastapi` | `3.12` / `0.115.6` | Dịch vụ REST API tự hành (port `8051`), đặc tả OpenAPI 3.1.0 (`openapi/openapi.yaml`) |
| `pydantic` | `2.10.4` | Xác thực lược đồ dữ liệu nghiêm ngặt cho payload mô phỏng, tiêm nhiễu và xuất MAVLink |
| `uvicorn[standard]` | `0.34.0` | Máy chủ ASGI hiệu năng cao |
| `httpx` / `pytest` / `PyYAML` | `0.28.1` / `8.3.4` / `6.0.2` | Kiểm thử tích hợp API và đối chiếu contract OpenAPI |
| `Docker Compose` | `node:22-alpine` + Python | Điều phối 2 container `stratos-swarm-autonomy` (healthcheck `/api/v1/health`) và `stratos-web-console` |

---

## 2. Kiến Trúc Mô-Đun Monorepo / Modular Architecture Breakdown

```text
stratos-drone-swarm/
|-- docs/                               # 4 tai lieu Wave 18 + ADR-001 (ORCA) + ADR-002 (UWB/BFT)
|-- openapi/openapi.yaml                # Hop dong REST API OpenAPI 3.1.0 (5 endpoints)
|-- services/swarm-autonomy-python/
|   `-- app/
|       |-- main.py                     # FastAPI endpoints: /health, /formations, /simulate-swarm, /inject-jamming, /export-mavlink
|       |-- physics.py                  # Boids + 3D ORCA + LCG-32 (khop 1:1 voi swarmPhysics.ts)
|       |-- uwb_slam.py                 # Fisher Information 3x3 + UWB DS-TWR SLAM
|       |-- consensus.py                # Raft-Gossip BFT + cach ly Byzantine theo phan du UWB
|       |-- analytics.py                # Hungarian O(N^3) + Jacobi lambda_2 + CBF + Pin 6S LiPo
|       `-- mavlink.py                  # Chuyen doi ENU -> WGS-84 QGroundControl .plan + SHA-256
`-- web/
    |-- index.html                      # OWASP Strict CSP meta tag (0 CDN ngoai, 0 unsafe-eval)
    |-- vite.config.ts                  # base: './', manualChunks: three, react, graphics-aaa, workbench-deep
    |-- docs/                           # 4 tai lieu Markdown (?raw) nhung truc tiep vao ung dung
    `-- src/
        |-- App.tsx                     # Vo C2, Lazy Suspense cho 3D Stage, Deep Labs & ProjectDocsDrawer
        |-- engine/                     # Dong co toan hoc 1:1 + Chaos SLO HDR + ?replay= SHA-256 codec
        |-- engines/                    # swarmActivityDirector.ts (Bo chi dao 4 pha Wave 18, 0 allocation)
        |-- graphics/                   # studioStageRuntime.ts, stratosShaders.ts, glslShaderLibrary.ts,
        |                               # proceduralPbrFoundry.ts, proceduralPmrem.ts, livingSwarmActors.ts
        `-- components/                 # TacticalAirspaceScene, WorkbenchDeepLabs, OrcaUwbSlamTab,
                                        # AntiJammingConsensusTab, MavlinkExportTab, ProjectDocsDrawer
```

---

## 3. Các Động Cơ Toán Học, Vật Lý & Chịu Lỗi Cốt Lõi / Core Mathematical & Autonomy Engines

### 3.1. Parity Tất Định 1:1 & Điều Khiển Boids + 3D ORCA (`swarmPhysics.ts` / `physics.py`)
- Dùng chung bộ sinh số giả ngẫu nhiên **32-bit LCG**: `s_{k+1} = (1664525 * s_k + 1013904223) mod 2^32`.
- 4 công thức hình học đội hình: `v_wedge` (chữ V phân tầng chống downwash), `geodesic_dome` (bán cầu xoắn ốc Fibonacci với góc vàng `2.3999632297 rad`), `search_grid` (ma trận bàn cờ 2 độ cao `36 m / 43 m`), và `orbit_ring` (2 vòng quay ngược chiều `34 m / 52 m`).
- **ORCA 3D cắt cụt (`computeOrcaVelocity3d`):** Chiếu nửa mặt phẳng vận tốc trên tầm nhìn `tau = 2.4 s`, bán kính kết hợp `R_comb = 1.15 * safety_radius_m`, giới hạn gia tốc `14.0 m/s^2`, sàn độ cao `8.0 m`. Chia sẻ trách nhiệm tránh `0.52` cho UAV khỏe mạnh và tự nâng lên `1.00` (né đơn phương hoàn toàn) khi gặp nút `QUARANTINED`.

### 3.2. Định Vị UWB DS-TWR SLAM & Ma Trận Fisher 3x3 (`uwbSlam.ts` / `uwb_slam.py`)
- Mô hình suy hao GPS L1 C/A (`-130 dBm`) so với băng rộng cực ngắn **UWB 6.5 GHz** (`500 MHz` xung, `29.5 dB` độ lợi khử nhiễu băng hẹp, độ lệch chuẩn đo khoảng cách `4.8 cm`).
- Tổ hợp Ma trận Thông tin Fisher `I = H^T W H + P_imu^{-1}` từ 4 trạm neo mặt đất `(+-68, 4, +-68) m` và tối đa `8` UAV lân cận khỏe mạnh nhất trong tầm `uwb_range_m`, sau đó nghịch đảo giải tích ma trận đối xứng `3x3` (`invert3x3Symmetric`) để thu được `(P_xx, P_yy, P_zz)`, RMSE 3D và `GDOP / HDOP / VDOP`.

### 3.3. Gán Vị Trí Hungarian, Đồ Thị Fiedler `lambda_2`, CBF & Pin (`swarmAnalytics.ts`)
- **Kuhn-Munkres (`solveHungarianAssignment`):** Thuật toán `O(N^3)` cực tiểu hóa tổng quãng đường chuyển đổi đội hình `N x N`.
- **Trị Riêng Laplacian (`computeAlgebraicConnectivityLambda2`):** Quét Jacobi tuần hoàn (`48` lượt, `eps = 1e-10`, không thư viện ngoài) tìm trị riêng nhỏ thứ hai `lambda_2` của Laplacian `L = D - A` trên đồ thị suy hao đường truyền UWB (`-94 dBm` độ nhạy thu, `48 dB` FSPL chuẩn, `-6.5 dB` suy hao vùng nhiễu).
- **Control Barrier Function (`evaluateCbfBarrierMargins` & `enforceCbfClearance3d`):** Đảm bảo tính bất biến tiến `h(x) = ||p_i - p_j||^2 - r_safe^2 >= 0` và `dh/dt + alpha * h >= 0` (`alpha = 1.2`).
- **Mô hình pin đa cánh quạt (`evaluateBatteryEndurance`):** Pin `6S LiPo 222 Wh`, công suất treo `248 W`, lực cản khí động lập phương theo vận tốc gió, điện tử nền `28 W` cộng thêm `+14 W` khi chạy UWB-VIO.

### 3.4. Đồng Thuận Raft-Gossip BFT, SRE Chaos HDR & Proof Replay
- **Raft-Gossip BFT (`consensus.ts`):** Phần dư đo UWB vượt `2.40 m` trong `2` vòng liên tiếp sẽ cách ly nút Byzantine mà không phạt nhầm UAV bị nhiễu GPS (`~0.24 m`). Duy trì bất biến `f <= floor((N - 1) / 3)` và bầu cử thủ lĩnh theo điểm `(jamBonus + trust * 2 + battery / 100)`.
- **Gil Tene HDR Latency Histogram (`chaosSloStressEngine.ts`):** `2,560` ô đếm `BigUint64Array` bằng phép dịch bit số nguyên (`0 .. 60,000,000 us`, sai số lượng tử hóa `<= 0.78125%`, không dùng `Math.log`), kết hợp bộ tiêm lỗi 4 vector `SplitMix32` và cảnh báo đa cửa sổ Google SRE (`OK`, `TICKET_2X`, `PAGE_6X`, `CRITICAL_14.4X`).
- **Replay Proof Codec (`deterministicReplayCodec.ts`):** Mã hóa Base64URL cho `?replay=<token>`, dấu vân tay `SplitMix32 + FNV-1a`, JSON chuẩn hóa vi-nguyên, chặn tấn công prototype pollution (`__proto__`, `constructor`, `prototype`), và kiểm chứng `WebCrypto SHA-256` theo thời gian hằng số (`timingSafeHexEqual`).

---

## 4. Kiến Trúc Đồ Họa 3D, Chiến Lược 60 FPS & Chống Giật SwiftShader

| Kỹ thuật tối ưu / Optimization | Triển khai cụ thể trong `src/graphics/` & `TacticalAirspaceScene.tsx` |
| :--- | :--- |
| **0 PointLights (Zero Dynamic Point Lights)** | Toàn cảnh chỉ dùng `SkyDiurnalPMREM` (IBL môi trường), 2 `DirectionalLight` (Mặt trời có bóng + Mặt trăng) và 1 `HemisphereLight`; mọi đèn LED, vương miện RTB, tia LiDAR và bảng radar dùng vật liệu tự phát sáng (`emissive` / `MeshBasicMaterial`) để loại bỏ hoàn toàn gánh nặng shader ánh sáng điểm. |
| **Gộp Lệnh Vẽ Bằng InstancedMesh & LineSegments** | Tối đa 64 UAV, 256 đĩa cánh quạt, 64 đèn nháy, 14 tảng đá Alpine và 44 cây vân sam + thân cây được gộp thành các `THREE.InstancedMesh`; toàn bộ mạng liên kết UWB, đường truyền GCS và đường gióng cao độ dùng duy nhất 1 `THREE.LineSegments` (`MAX_LINE_SEGMENTS = 640`). |
| **6 Ngăn PBR Thủ Tục & 5+ Shader GLSL Tùy Biến** | Địa hình `112x112` (`25,088` tam giác) + `512x512 DataTexture` dựng sẵn; `>= 23` texture PBR thủ tục (`forged carbon`, `anodized obsidian`, `brushed titanium`, `concrete`, `emerald PCB`, `alpine-fjord`); các shader GLSL gồm `AtmosphericSkyGLSL`, `TerrainSplatFogGLSL`, `AlpineGlacialWaterGLSL` (đạo hàm riêng giải tích), `VolumetricFieldGLSL:fresnel-barrier`, `WindShearLidarGLSL`, và `VioFailoverCutawayGLSL`. |
| **Adaptive Render Tier & SwiftShader FenceSync** | `StudioStageRuntime.ts` tự phân biệt `high-gpu` (`maxDpr <= 1.5`, `shadowMap = 1024`, `PCFSoftShadowMap`, giảm DPR thích ứng `[1.0, 0.85, 0.72]`) và `balanced-swiftshader` (`maxDpr = 1.0`, `shadowMap = 512`, `minFrameIntervalMs = 130`, đồng bộ GPU bằng `WebGL2 fenceSync`). |
| **Zero-Allocation rAF & Pause Thông Minh** | `preserveDrawingBuffer: false`; bóng đổ lưu đệm (`shadowMap.autoUpdate = false`); `dt` kẹp chặt trong `[0, 0.05]`; không gọi `setState` trong vòng lặp `rAF` (cập nhật FPS pill và thẻ 3D `HoverCalloutManager` qua DOM ref trực tiếp); tự ngắt hoàn toàn `rAF` khi chuyển tab (`visibilitychange`), cuộn khỏi khung nhìn (`IntersectionObserver threshold: 0.05`), đang cuộn trang, hoặc nhận sự kiện `tvt:pause-bg-webgl` lúc mở Tài liệu / Phím tắt (`0% GPU`). |
| **Tách Chunk T=0 & Chống Kẹt Cuộn** | `vite.config.ts` tách riêng `three`, `react`, `graphics-aaa`, `workbench-deep`; `WorkbenchDeepLabs` chỉ tải khi cuộn gần và `ProjectDocsDrawer` chỉ tải khi người dùng bấm mở. `controls.enableZoom = false` kết hợp `Ctrl+Wheel` (Rule 12) và `0` thuộc tính `backdrop-filter` (Rule 11). |

---

## 5. Bảo Mật Ứng Dụng & Chuẩn OWASP / Security & OWASP CSP Hygiene

- **Strict OWASP CSP (`web/index.html`):**
  ```text
  default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline';
  img-src 'self' data: blob:; font-src 'self'; connect-src 'self';
  worker-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'self';
  ```
- **Zero Unsafe DOM/Eval Sinks (Kiểm thử tự động tại `i18nAndSecurity.test.ts`):** Toàn bộ mã nguồn `web/src` (bao gồm cả bộ đọc Markdown `ProjectDocsDrawer.tsx` dựng thuần bằng React JSX) đạt `0` điểm rủi ro tiêm mã HTML/JS, dùng `container.replaceChildren()` khi gắn WebGL canvas kèm cơ chế dự phòng SVG 2D khi WebGL không khả dụng.
- **CORS Thu Hẹp Ở Backend (`main.py`):** Chỉ cho phép các origin xác định (`localhost:5173`, `127.0.0.1:5173`, `https://tvt987.github.io`) với `allow_credentials=False` và chỉ mở phương thức `GET`, `POST`, `OPTIONS`.
