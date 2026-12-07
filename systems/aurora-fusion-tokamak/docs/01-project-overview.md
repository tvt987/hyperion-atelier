# 01. Tổng Quan Dự Án / Project Overview — Aurora Fusion v4.0

> **Cadarache ITER / SPARC / JET / EU-DEMO 3D Magnetic Confinement Tokamak & MHD Disruption Digital Twin**
>
> **Hệ thống Bản sao số (Digital Twin) Lò Phản Ứng Nhiệt Hạch Tokamak 3D chuẩn Cadarache & Kiểm soát Đứt gãy Từ Thủy Động Lực Học (MHD)**

---

## 1. Bài Toán Thực Tế / Real-World Domain Problem

### Tiếng Việt
Năng lượng nhiệt hạch giam giữ từ trường Deuterium-Tritium (D-T) là bài toán kỹ thuật khắt khe bậc nhất trong vật lý năng lượng hiện đại. Để đạt trạng thái **plasma tự cháy (`Q >= 10`)** như mục tiêu của lò **ITER (Cadarache, Pháp)** hay lò siêu dẫn từ trường cao **SPARC (12.2 T)**, kỹ sư vật lý plasma phải đồng thời giải quyết bốn thách thức sống còn:

1. **Rào cản bức xạ Bremsstrahlung (4.4 keV):** Dưới ngưỡng nhiệt độ ion lõi ~4.4 keV, tổn hao bức xạ hãm do tạp chất (`Z_eff`) lớn hơn nhiệt tự gia nhiệt hạt Alpha (`3.52 MeV`), khiến plasma không thể tự duy trì phản ứng.
2. **Tích ba Lawson (`n * T * tau_E`):** Đạt ngưỡng đánh lửa tối thiểu `~3.07e21 keV*s/m^3` tại thung lũng phản ứng tối ưu `14–16 keV` theo hàm Bosch-Hale (1992), đồng thời chịu suy giảm thời gian giam giữ năng lượng theo định luật tỷ lệ H-Mode **IPB98(y,2)** (`P_loss^-0.69`).
3. **Giới hạn ổn định MHD & Đứt gãy lớn (Major Disruptions):** Khi vượt giới hạn mật độ **Greenwald (`f_G >= 1.0`)**, hệ số an toàn biên **q95 < 2.0**, hoặc giới hạn áp suất chuẩn hóa **Troyon (`beta_N > 2.8`)**, sóng bất ổn xoắn `m/n = 2/1` và chế độ biên ELM có thể giải phóng `> 300 MJ` năng lượng nhiệt chỉ trong `~20 ms`, gây lực điện từ Halo `> 40 MN` và dòng electron chạy trốn (Runaway Electrons) nhiều mega-ampe.
4. **Tải nhiệt lên tấm giáp Divertor Vonfram:** Thông lượng nhiệt lớp biên SOL theo mô hình **Eich (2013)** không được vượt ngưỡng thiết kế liên tục `10 MW/m^2` của 54 khối cassette Divertor bằng Vonfram.

Các bộ mô phỏng truyền tải cân bằng 2D/3D truyền thống (JINTRAC, TRANSP) đòi hỏi nhiều phút đến nhiều giờ trên cụm máy tính HPC, gây trở ngại cho việc huấn luyện vận hành, đối chiếu nhanh giữa nhiều thiết kế lò, hoặc kiểm chứng trực quan cơ chế can thiệp MHD theo thời gian thực.

### English
Deuterium-Tritium (D-T) magnetic confinement fusion is one of the most demanding coupled multiphysics control problems in energy engineering. Achieving a **burning plasma (`Q >= 10`)** at **ITER (Cadarache)** or high-field HTS **SPARC (12.2 T)** requires navigating four tightly coupled operational cliffs simultaneously:

1. **Bremsstrahlung Radiation Wall (~4.4 keV):** Below ~4.4 keV, impurity-driven radiative losses (`Z_eff`) exceed D-T alpha self-heating (`3.52 MeV`), preventing net energy gain.
2. **Lawson Triple-Product Ignition Valley:** Reaching `n * T * tau_E >= 3.07e21 keV*s/m^3` around the optimal `14–16 keV` Bosch-Hale reactivity window while contending with **IPB98(y,2)** H-mode confinement degradation (`P_loss^-0.69`).
3. **MHD Stability Boundaries & Disruptions:** Breaching the **Greenwald density limit (`f_G >= 1.0`)**, edge safety factor (`q95 < 2.0`), or **Troyon no-wall beta limit (`beta_N > 2.8`)** triggers `m/n = 2/1` helical kink and ELM instabilities capable of dumping `> 300 MJ` in milliseconds, creating `> 40 MN` halo forces and multi-MA runaway electron avalanches.
4. **Tungsten Divertor Thermal Ceiling:** Scrape-off layer heat flux (`q_div`, Eich 2013 scaling) must stay within the `10.0 MW/m^2` steady-state limit across all 54 lower X-point tungsten cassettes.

Aurora Fusion v4.0 closes the gap between offline HPC codes and interactive control-room engineering by delivering a deterministic, sub-millisecond **Dual-Runtime Physics Digital Twin** paired with a **60 FPS 3D Cadarache Bioshield Tokamak Studio**.

---

## 2. Mục Tiêu Hệ Thống & Kiến Trúc Bản Sao Số / System Goals

| Mục Tiêu / Goal | Thực Thi Thực Tế Trong Codebase / Verified Implementation |
| :--- | :--- |
| **Tương đương vật lý 1:1 Backend & Frontend** | Nhân vật lý chạy giống hệt nhau giữa **Python 3.12 FastAPI** (`services/tokamak-physics-python/app/physics.py`) và **TypeScript** (`web/src/engine/tokamakPhysics.ts`), khóa kiểm chứng bằng `tests/golden_vectors.json` và PRNG `SplitMix32` trùng mã băm SHA-256 từng bit. |
| **Mô phỏng trực quan 3D chuẩn Cadarache 60 FPS** | Hầm chắn bức xạ bê tông ITER đường kính 32m, vỏ Cryostat cắt 270 độ không dùng `clippingPlanes`, 18 cuộn D siêu dẫn `Nb3Sn`, 54 cassette Divertor Vonfram, 5 custom GLSL shaders, và WebGPU `50,000` hạt MHD có fallback WebGL2 không cấp phát bộ nhớ. |
| **Kịch bản Living World 4 pha tương tác** | Bộ điều phối `TokamakActivityDirector` + cụm diễn viên 3D `LivingTokamakActorsRig` tái hiện trọn vẹn chu trình đánh lửa 34.5 giây từ nạp cuộn siêu dẫn đến khóa vương miện nhiệt hạch `Q > 10`. |
| **Truy xuất chuẩn ITER IMAS IDS 3.41.0** | Xuất trực tiếp hồ sơ lượt phóng điện JSON chuẩn IMAS DD `3.41.0` kèm mã băm SHA-256 tất định và báo cáo xung định dạng in A4. |
| **Bảo mật OWASP & Chạy tĩnh Zero-Cost** | Chính sách CSP nghiêm ngặt (`script-src 'self'`, 0 `unsafe-eval`), 0 UI emoji, chạy 100% client-side trên GitHub Pages hoặc kết nối API Docker Compose (`port 8057`). |

---

## 3. Các Năng Lực Cốt Lõi / Flagship Capabilities

### 3.1 Nhân Vật Lý Nhiệt Hạch Đa Mô Hình (Multi-Model D-T Fusion Kernel)
- **Bosch-Hale (1992) D-T Reactivity:** Tham số hóa 7 hệ số Gamow-Pade (`C1..C7`, `BG = 34.3827`, `MRC2 = 1124656`) trên dải `0.2–100 keV`.
- **Tích phân biên dạng xuyên tâm 20 vỏ (`RADIAL_SHELLS = 20`):** Tính mật độ công suất nhiệt hạch `P_fus`, công suất tự gia nhiệt Alpha `P_alpha`, bức xạ Bremsstrahlung `P_brem`, năng lượng nhiệt tích trữ `W_th` và áp suất plasma theo biên dạng parabol H-Mode (`alpha_n = 0.25`, `alpha_T = 1.45`).
- **5 Cấu Hình Lò Chuẩn Hóa (`REACTOR_PRESETS`):**

| Cấu Hình / Preset | `R0 / a` (m) | `B_T` (T) | `I_p` (MA) | `T_i0` (keV) | Vai Trò Kiểm Chứng / Benchmark Role |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `ITER_Q10` | `6.20 / 2.00` | `5.30` | `15.0` | `18.2` | Cấu hình cơ sở Cadarache `Q >= 10` Burning Plasma (`P_fus ~ 565 MW`, `q95 = 3.00`, `f_G = 0.85`). |
| `SPARC_HF` | `1.85 / 0.57` | `12.20` | `8.7` | `17.5` | Lò siêu dẫn nhiệt độ cao HTS nhỏ gọn từ trường siêu mạnh (`Q > 10`, biên độ Greenwald rộng `f_G = 0.36`). |
| `JET_DTE2` | `2.96 / 0.96` | `3.45` | `3.5` | `12.0` | Đối chứng thực nghiệm kỷ lục DTE2 Culham (chế độ Sub-Breakeven `Q ~ 0.35`). |
| `DEMO_IGNITION` | `9.00 / 2.90` | `5.90` | `19.6` | `25.5` | Lò phát điện EU-DEMO tiến vào vùng tự duy trì Ignition (`Q > 25`). |
| `ITER_MHD_FAULT` | `6.20 / 2.00` | `4.05` | `16.5` | `23.0` | Kịch bản sự cố đứt gãy kép (`f_G > 1.0`, `q95 ~ 2.08`, `kinkPerturbation = 0.85`, chế độ `NONE`). |

- **Phòng Thủ Đứt Gãy MHD 4 Chế Độ (`mitigateDisruption`):** So sánh định lượng trên trục thời gian `0–50 ms` (11 điểm mẫu) giữa `NONE` (vòng hở), `MAGNETIC_FEEDBACK` (cuộn yên ngựa 3D AI giảm dao động kink tới 78% và nâng trần Troyon tới `3.55`), `MGI_SHATTERED_PELLET` (phun khí/viên Neon lạnh bức xạ tới `94%` năng lượng đẳng hướng), và `HYBRID_AI_MGI` (kết hợp giảm `>= 45%` tải nhiệt divertor & lực Halo).

### 3.2 Hệ Sinh Thái Thiết Bị Tương Tác Chuẩn ITER 3D (Wave 21A Non-Human Reactor Machinery)
Đặt trong `web/src/graphics/livingTokamakActors.ts` và điều khiển theo thời gian thực bởi `web/src/engines/tokamakActivityDirector.ts` (tuyệt đối không đặt con người đứng cạnh lõi nhiệt hạch 150 triệu độ C):

1. **Tay Máy Xử Lý Từ Xa Đa Năng ITER (Articulated Multi-Purpose Remote-Handling Boom & Cask):** Đặt trên bệ ray chống chấn ngoài vành đai an toàn `6.42 m`, tích hợp màn hình telemetry `512x256 CanvasTexture` gắn hông vỏ bọc chắn bức xạ. Trong pha `01 RH Boom & Coils`, tay máy vonfram-titan 5 trục vươn sâu qua cửa sổ cắt xích đạo giữa hai cuộn TF chiếu quạt laser đo đạc màu ngọc lục bảo quét trực tiếp các tấm gạch Divertor Beryllium/Vonfram, sau đó tự động thu gọn an toàn vào vỏ bọc khóa liên động trước khi đánh lửa plasma.
2. **Súng Bắn Viên Nhiên Liệu D-T Siêu Lạnh & Đầu Phun MGI Dao Động (Cryogenic D-T Pellet Injector & Oscillating MGI Emitter):** Hệ thống bình Dewar heli lỏng và nòng gia tốc điện từ phóng `12` viên nhiên liệu D-T phát quang màu cyan (`InstancedMesh`) xuyên thẳng vào lõi plasma kèm vầng bốc hơi bóc tách; kết hợp đầu phun MGI dao động phóng `18` mảnh tinh thể Neon lạnh (`InstancedMesh`) dập tắt bất ổn MHD ở pha `03 MGI & ELM Clamp`.
3. **Hệ Thống Chùm Hạt Trung Hòa Kép NBI-1 & NBI-2 (1 MeV D0):** Hai ống gia tốc tiếp tuyến phun chùm ion siêu nhiệt kèm `16` gói xung ion (`InstancedMesh`) tăng tốc vào lõi plasma ở pha `02 Pellet & NBI`.
4. **Drone Tự Hành Quét Từ Thông Cryostat:** Quad-rotor tuần tra an toàn bên trong hành lang mở góc cắt 90 độ (`radius 5.22–5.52 m`), chiếu chùm quét hình nón chẩn đoán trực diện vào cuộn TF và lõi plasma, đổi màu tín hiệu theo pha (Cyan -> Amber -> Emerald).
5. **Vành Ổn Định Bất Ổn ELM & 6 Cung Khóa Từ Trường Phản Hồi:** Gồm `18` tia cảnh báo ELM màu hổ phách (`InstancedMesh`) và `6` cung kẹp từ trường màu xanh ngọc phản ứng mạnh trong pha `03 MGI & ELM Clamp`.
6. **Vương Miện Nhiệt Hạch Ngọc Lục Bảo - Vàng (`Q > 10 Crown Seal`):** Vòng xoay kép đặt tại cao độ `y = +3.55 m` cùng `12` đèn hiệu cộng hưởng (`InstancedMesh`) chỉ rực sáng khi lò khóa thành công chế độ đánh lửa `04 Ignition Q>10`.

---

## 4. Giá Trị Kỹ Thuật & Hiệu Quả Đầu Tư (Engineering & Business ROI)

- **Giảm thời gian lặp kịch bản từ hàng giờ xuống dưới 1 mili-giây:** Cho phép nhóm nghiên cứu và kỹ sư kiểm soát thử nghiệm tức thì hàng trăm tổ hợp `(B_T, I_p, n_e, T_i0, P_aux, Z_eff)` và độ trễ kích hoạt AI (`responseLatencyMs`) trước khi đưa vào mô phỏng HPC chi phí cao.
- **Chuẩn hóa trao đổi dữ liệu liên tổ chức:** Xuất JSON tương thích **ITER IMAS Data Dictionary 3.41.0** với mã băm SHA-256 tất định giúp tái lập kết quả kiểm toán giữa Frontend, FastAPI Backend và quy trình CI/CD.
- **Chi phí vận hành tối ưu:** Phiên bản Web triển khai tĩnh 100% trên GitHub Pages với 0 chi phí máy chủ, trong khi dịch vụ Python FastAPI đóng gói sẵn Docker sẵn sàng tích hợp vào hạ tầng microservice doanh nghiệp hoặc hệ thống SCADA/telemetry.
