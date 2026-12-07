# 01 — Tổng Quan Dự Án / Project Overview

> **Cortex Neuro BCI** — Hệ thống Giao diện Não-Máy tính (BCI) Lâm sàng 64 Kênh EEG 10-10, Mảng Vi sợi Nội vỏ não 1024 Kênh, Bộ giải mã ReFIT-Kalman 2D và Đài Quan sát Vỏ não 3D WebGL2 song sinh tất định (Deterministic Full-Stack Clinical Neuro-BCI Twin).

---

## 1. Tóm Tắt Điều Hành / Executive Summary

### Tiếng Việt
**Cortex Neuro BCI** là một hệ thống monorepo full-stack chuyên sâu về sinh lý thần kinh lâm sàng (clinical neurophysiology) và giao diện Não-Máy tính (Brain-Computer Interface). Dự án kết hợp chặt chẽ giữa:

1. **Dịch vụ Backend Xử lý Tín hiệu Thần kinh (Python 3.12 + FastAPI + Pydantic v2)** đặt tại `services/neuro-dsp-python/` với 8 REST endpoint chuẩn OpenAPI `3.1.0`.
2. **Bộ Song Sinh DSP TypeScript 1:1 (`web/src/engine/neuroDsp.ts`)** khớp số học chính xác từng chữ số thập phân với backend Python thông qua bộ vector chuẩn chung `tests/golden_vectors.json` (schema `11.0.0`), giúp bản triển khai tĩnh trên GitHub Pages vận hành độc lập mà không phát sinh sai số giữa NumPy/SciPy và trình duyệt.
3. **Đài Quan Sát Vỏ Não 3D Zurich (`web/src/components/CorticalViewport3D.tsx`)** xây dựng trên React 19 + Three.js WebGL2, tích hợp 4 bộ đổ bóng GLSL tùy chỉnh, 6 tổ hợp vật liệu PBR thủ tục (`>= 22` GPU `DataTexture`) và hệ thống **Living World 3D Wave 18** mô phỏng vòng kín điều khiển bàn tay robot sinh học độ trễ `11.8 ms`.

### English
**Cortex Neuro BCI** is a deterministic full-stack clinical neurophysiology and Brain-Computer Interface (BCI) monorepo. It unifies three core layers into a single reproducible platform:

1. **Python 3.12 FastAPI + Pydantic v2 Neural DSP Service** (`services/neuro-dsp-python/`) exposing 8 typed REST endpoints documented under OpenAPI `3.1.0`.
2. **Exact 1:1 TypeScript Neural DSP Twin** (`web/src/engine/neuroDsp.ts`) verified bit-for-bit against the Python backend via shared `tests/golden_vectors.json` (`schema_version: 11.0.0`), guaranteeing zero numerical drift between server-side clinical processing and static browser execution.
3. **Zurich 3D Cortical Observatory** (`web/src/components/CorticalViewport3D.tsx`) built with React 19 and Three.js `0.170.0`, featuring 4 custom GLSL shaders, procedural PBR texture synthesis, and the **Wave 18 Living World** closed-loop neuro-prosthetic choreography operating down to `11.8 ms` decoder latency.

---

## 2. Bài Toán Thực Tế / Real-World Domain Problem

Trong môi trường đo điện não đồ (EEG) lâm sàng và điều khiển chi giả thần kinh (neuro-prosthetics), các kỹ sư và nhà nghiên cứu đối mặt với 5 thách thức kỹ thuật cốt lõi:

| Thách Thức / Challenge | Tác Động Lâm Sàng / Clinical Impact | Giải Pháp Trong Cortex Neuro BCI |
| :--- | :--- | :--- |
| **Nhiễu điện lưới 50/60 Hz & trôi DC** | Tín hiệu lưới điện (`12–20 uV`) lấn át hoàn toàn dải sóng Beta/Gamma và gây lệch nền | Chuỗi lọc RBJ Biquad 2 chiều không trễ pha (`filtfilt`, `0.5–45/80 Hz` + Notch `50/60 Hz`, `Q = 6.0`, suy hao `59.76 dB`) |
| **Méo pha ở bộ lọc nhân quả (Causal IIR)** | Bộ lọc IIR 1 chiều làm dịch chuyển đỉnh sóng P300 (`+300 ms`), gây sai lệch thời điểm kích thích | Áp dụng `filtfilt` forward-backward với phần đệm phản chiếu `pad = 48`, độ trễ nhóm bằng `0.0 samples` |
| **Nhiễu cơ EMG & lỗi tiếp xúc điện cực** | Trở kháng vượt `> 12–20 kOhm` làm sụp đổ độ chính xác phân loại Motor Imagery | Giám sát trở kháng 64 điện cực chuẩn 10-10 (`CAR-64`), cho phép tiêm/gỡ lỗi nhiễu trực tiếp bằng raycast 3D |
| **Tích phân xung thô gây trôi quỹ đạo** | Tích phân trực tiếp tốc độ bắn nơ-ron gây nhiễu rung mạnh (`284–443 mm2` MSE) trên con trỏ tay giả | Bộ giải mã trạng thái **2D ReFIT-Kalman** hội tụ Riccati, giảm `79.78%` đến `88.96%` sai số MSE |
| **Sai lệch giữa Backend Python và Web UI** | Khó kiểm chứng tái lập nghiên cứu khi thuật toán backend và frontend viết khác công thức | Bộ sinh giả ngẫu nhiên `Mulberry32` + thuật toán thuần 1:1 kiểm định qua `tests/golden_vectors.json` |

---

## 3. Năng Lực Cốt Lõi / Flagship Scientific Capabilities

1. **Thu Nhận & Lọc EEG 64 Kênh Chuẩn Quốc Tế 10-10 (`Fp1..Iz`, `256 Hz`)**
   - Phân bố 64 điện cực trên mặt cầu đơn vị bao phủ 6 thùy não (`Prefrontal`, `Frontal`, `Motor`, `Parietal`, `Occipital`, `Temporal`), đối xứng tuyệt đối cặp điện cực vận động `C3 / C4` quanh đỉnh `Cz (0, 1, 0)`.
   - Tích hợp 5 kịch bản trạng thái thần kinh: `Left Hand MI`, `Right Hand MI`, `P300 Oddball`, `Resting Alpha` và `Focus Gamma`.

2. **Phân Tích Phổ Welch FFT (`Delta`, `Theta`, `Alpha/Mu`, `Beta`, `Gamma`)**
   - Biến đổi Cooley-Tukey Radix-2 FFT (`256-pt` cửa sổ Hann, chồng lấp `50%`, độ phân giải `1.0 Hz`), đối chiếu trực tiếp phổ thô (Raw PSD) và phổ đã lọc (Filtered PSD) trên dải `0.5–80 Hz`.

3. **Giải Mã Tưởng Tượng Vận Động Ramoser (2000) CSP `8x8`**
   - Sử dụng bộ giải trị riêng đối xứng Jacobi `8x8` trên 8 điện cực dải vận động đối xứng (`FC3, FC4, C5, C3, C4, C6, CP3, CP4`).
   - Trích xuất 4 đặc trưng log-variance, tính chỉ số đối bên (Laterality Index), phần trăm suy giảm đồng bộ Mu/Beta (`C3/C4 ERD%`) và tốc độ truyền thông tin **Wolpaw ITR (`bits/min`)**.

4. **Bảng Đánh Vần P300 Farwell-Donchin `6x6` (`-200 ms .. +800 ms`)**
   - Trung bình hóa đồng bộ theo hệ số khử nhiễu `1/sqrt(K)` qua `1..15` lượt nháy hàng/cột trên ma trận 36 ký tự (`A–Z`, `1–9`, `_`), phát hiện đỉnh lưỡng cực P300 vùng đỉnh `Pz` (`+12.236 uV` tại `288.28 ms`, SNR `26.85 dB`, ITR `24.10 bits/min`).

5. **Bộ Giải Mã Con Trỏ Giả Lập 2D ReFIT-Kalman & Mảng Vi Sợi 1024 Kênh**
   - Lọc vận tốc vòng kín 40 bước (`dt = 0.05 s`) trên vòng mục tiêu bán kính `80 mm` (8 góc `0..315 deg`), đạt sai số điểm đích `5.952 mm` tại góc `45 deg`.
   - Mô phỏng mảng vi sợi polymer nội vỏ não `64 threads x 16 sites = 1024 sites` lấy mẫu ngoại bào `20 kHz`, phân loại 3 cụm đơn vị thần kinh bằng ngưỡng Quiroga MAD (`-4 * sigma_MAD = -20.971 uV`), đạt SNR trung bình `19.973 dB` và ITR quần thể `99.09 bits/min`.

6. **Xuất Chuẩn Dữ Liệu Nghiên Cứu BIDS v1.9.0 & EDF+**
   - Tự động sinh tệp sidecar `_eeg.json`, bảng kênh `_channels.tsv` (64 dòng kèm cờ trở kháng), bảng sự kiện `_events.tsv`, tiêu đề kỹ thuật `EDF+` và mã băm toàn vẹn FIPS 180-4 `SHA-256`.

---

## 4. Các Tác Nhân 3D Living World Wave 18 / Living World 3D Actors

Không gian 3D trong `web/src/graphics/livingNeuroActors.ts` kết nối trực quan giữa vỏ não, thuật toán DSP và phản hồi cơ điện sinh học qua 4 cụm tác nhân tương tác theo thời gian thực (tất cả `0 PointLight`, `100%` giải phóng bộ nhớ qua `DisposableRegistry`):

- **Robot Cấy Vi Sợi Phẫu Thuật 6-DOF (`micro-thread-surgical-robot`)**: Cánh tay định vị lập thể vỏ gốm trắng phòng sạch & titanium (phong cách Neuralink R1) giải động học ngược 2 khớp phân tích theo thời gian thực, tự động căn chỉnh đầu kim vi phẫu quang học 4 camera và bộ vòng dẫn hướng siêu chính xác màu tím-lục lam ngay trên hồi vỏ não vận động `C3/C4`.
- **Trạm Telemetry Phân Loại Xung & Kalman (`bci-telemetry-console`)**: Màn hình nghiêng tích hợp biểu đồ raster 12 kênh bằng `InstancedMesh` (1 draw call) cùng vòng vận tốc và con trỏ Kalman 2D chuyển động theo tốc độ bắn nơ-ron.
- **Bàn Tay Robot Sinh Học 5 Ngón Khớp Động (`bionic-hand-prosthesis`)**: Chế tác từ titanium và carbon obsidian trên bệ hiệu chuẩn xúc giác có cổ tay nâng hạ 2 bậc tự do, 4 ngón đa đốt (`MCP / PIP / DIP`) cùng ngón cái đối diện (`CMC / MCP / IP`) gắn LED xúc giác đầu ngón, thực hiện thao tác nắm/nâng quả cầu hiệu chuẩn màu ngọc lục bảo kèm 3 vòng sóng phản hồi lực vòng kín đồng bộ trực tiếp với ý định `Left/Right Hand MI`.
- **Cầu Nối Thần Kinh-Vận Động 3D (`neural-motor-bridge`)**: Gồm 30 xung điện thế hoạt động (`InstancedMesh`) truyền từ vỏ não vận động `C4` qua **Vòng Giải Mã Kalman Holographic**, **Vòng Cảnh Báo Nhiễu EMG màu Hổ Phách**, **Vương Miện Khóa Vòng Kín 12ms màu Ngọc Lục Bảo** tới tay sinh học, và 6 xung phản hồi xúc giác (somatosensory return) quay ngược về vỏ não ở Pha 04.

---

## 5. Giá Trị Kinh Doanh & Kỹ Thuật / Engineering & Clinical ROI

| Trụ Cột Giá Trị | Bằng Chứng Kỹ Thuật Trong Mã Nguồn |
| :--- | :--- |
| **Tái Lập Khoa Học Tuyệt Đối** | 86 bài kiểm thử `pytest` + 123+ bài kiểm thử `Vitest` kiểm chứng đồng bộ `golden_vectors.json` |
| **Chi Phí Vận Hành Hạ Tầng `0 VND`** | Toàn bộ bộ giải mã DSP & 3D WebGL2 chạy bản địa trên trình duyệt ở bản tĩnh GitHub Pages, đồng thời sẵn sàng chạy Docker Compose khi cần microservice FastAPI |
| **Tương Thích Chuẩn Quốc Tế** | Xuất trực tiếp định dạng **BIDS v1.9.0** và **EDF+** nạp thẳng vào MNE-Python và EEGLAB |
| **An Toàn & Tối Ưu Hiệu Năng** | Chính sách OWASP CSP nghiêm ngặt (`0 unsafe-eval`, `0 CDN ngoài`), tự thích ứng SwiftShader/GPU giữ mượt `60 FPS` |
