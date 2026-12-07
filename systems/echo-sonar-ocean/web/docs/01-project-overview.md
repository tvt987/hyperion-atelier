# 01. Tổng Quan Dự Án / Project Overview — Echo Sonar v4.0 (`echo-sonar-ocean`)

> **Bản Sao Số Thủy Âm Biển Sâu 3D, Dò Tia Kênh Âm SOFAR & Khảo Sát Đa Chùm Tia AUV**
> **3D Deep-Sea Bathymetric Multibeam Sonar, SOFAR Channel Acoustic Ray-Bending & Autonomous AUV Survey Digital Twin**

---

## 1. Bài Toán Thực Tế & Bối Cảnh Ngành / Real-World Domain Problem

### Tiếng Việt
Trong kỹ thuật hải dương học và robot lặn tự hành (AUV), sóng âm dưới biển sâu **không bao giờ truyền thẳng với vận tốc hằng số 1.500 m/s**. Sự biến thiên theo độ sâu của nhiệt độ `T(z)`, độ mặn `S(z)` và áp suất thủy tĩnh `z` làm khúc xạ chùm tia âm theo định luật Snell, tạo ra hai hiện tượng vật lý sống còn ảnh hưởng trực tiếp tới tìm kiếm cứu nạn, định vị thủy âm và lập bản đồ đáy biển:

1. **Kênh Dẫn Sóng Âm SOFAR (Sound Fixing and Ranging):** Tại độ sâu cực tiểu vận tốc âm (khoảng `941 m` ở Vực Xích Đạo, `1.023 m` ở Thái Bình Dương ôn đới và `1.204 m` ở Bắc Đại Tây Dương), tia âm bị khúc xạ liên tục quay về trục kênh mà không chạm mặt biển hay đáy biển, truyền đi hàng chục đến hàng nghìn kilomet với suy hao cực thấp.
2. **Vùng Bóng Âm (Acoustic Shadow Zone):** Khi nguồn phát nông đặt trên lớp đột biến nhiệt dốc mạnh (như `170 m` tại Vực Xích Đạo), các tia âm bị bẻ cong mạnh xuống sâu, bỏ lại vùng trống thủy âm chiếm tới `63,9%` mặt cắt tầng nước giữa khiến sonar bỏ sót mục tiêu.
3. **Bài Toán Đánh Đổi 4 Chiều Của AUV Đa Tia (Multibeam Echosounder - MBES):** Đội vận hành AUV hạng `HUGIN-6000` phải đồng thời tối ưu bốn ràng buộc vật lý đối nghịch nhau:
   - **Tần số sóng mang (`12-400 kHz`) và hấp thụ Thorp (1967):** Tần số cao (`200-400 kHz`) cho độ phân giải địa hình sắc nét nhưng suy hao tăng vọt từ `1,0 dB/km` (`12 kHz`) lên `38,32 dB/km` (`120 kHz`) và gần `87 dB/km` (`400 kHz`), cắt giảm mạnh tầm phát hiện tối đa.
   - **Hình học dải quét MBES:** Tăng độ cao bay `H` mở rộng dải quét `W = 2H tan(Phi/2)` và diện tích phủ `km2/h`, nhưng làm giãn dấu chân tia ngoài theo tỷ lệ `sec^2(Phi/2)` và hạ trần tần số phát xung không nhập nhằng `f_ping = c / (2 * R_slant * 1,15)`.
   - **Ngân sách tuyến sonar chủ động Urick:** Yêu cầu dư tín hiệu `SE = SL - 2*TL + TS - (NL - DI) - DT >= 0` trong điều kiện nhiễu nền Wenz chuyển từ nhiễu gió cấp sóng (`< 50 kHz`) sang nhiễu nhiệt phân tử (`> 100 kHz`).
   - **Lực cản thủy động bậc ba và thời lượng pin:** Công suất đẩy tỷ lệ lập phương với tốc độ hành trình (`P_prop = 115 * v^3` W cộng `340 W` tải thiết bị), khiến tốc độ tăng gấp đôi làm công suất đẩy tăng 8 lần và giảm sâu thời gian hoạt động trên bộ pin `48 kWh`.

### English
In ocean acoustics and subsea robotics, sound in the deep ocean **cannot be modeled as straight rays at a constant 1,500 m/s**. Vertical gradients in temperature `T(z)`, salinity `S(z)`, and hydrostatic pressure `z` bend acoustic wavefronts via Snell's law, producing two mission-critical regimes:

1. **SOFAR Waveguide Ducting:** Around the sound-speed minimum (`941 m` in the Equatorial Trench, `1,023 m` in Pacific Temperate waters, and `1,204 m` in the North Atlantic Deep), refracted rays oscillate continuously about the channel axis with zero surface or seabed bounce loss.
2. **Acoustic Shadow Zones:** A shallow transmitter positioned above a steep permanent thermocline refracts rays steeply downward, creating un-ensonified mid-water shadow corridors (up to `63.9%` of the evaluated cross-section in Equatorial Trench shallow-source runs) where targets evade detection.
3. **4D Autonomous AUV Multibeam Trade Space:** Deep-sea `HUGIN-6000` survey planners must balance carrier frequency (`12-400 kHz` Thorp seawater absorption), altitude-driven swath width (`W = 2H tan(Phi/2)`) vs `sec^2` outer-beam footprint stretching, two-way travel-time ping rate limits, Urick active link budget margins (`SE >= 0 dB`), and cubic hydrodynamic drag (`P_prop = 115 * v^3` W) against onboard battery reserves.

---

## 2. Mục Tiêu Hệ Thống & Giá Trị Kỹ Thuật / System Goals & Engineering ROI

**Echo Sonar v4.0** giải quyết đồng thời bài toán mô phỏng vật lý chuẩn học thuật, trực quan hóa 3D thời gian thực 60 FPS và xuất dữ liệu thủy văn tiêu chuẩn GIS:

- **Kiến trúc Bản Sao Song Sinh 1:1 (Exact 1:1 Python + TypeScript Twin):** Dịch vụ backend **Python 3.12 FastAPI + Pydantic v2** (`services/sonar-acoustics-python/`) và động cơ **TypeScript Deterministic Twin** (`web/src/engine/sonarAcoustics.ts`) dùng chung công thức và kiểm chứng đối xứng trên bộ `tests/golden_vectors.json`.
- **Vận hành Kép Không Lỗi Mạng (Zero-Error Dual Mode):** Mặc định chạy chế độ `DETERMINISTIC_TWIN` cho độ trễ 0 ms và 0 lỗi mạng/CSP trên GitHub Pages; tự động bật chế độ `LIVE_API` khi người dùng chỉ định `?api=live` qua proxy cùng nguồn `/api/v1/*`.
- **Nhà Hát Điều Hành A3 Bền Vững (Persistent A3 Mission Command Theater):** Sân khấu WebGL2 3D ở trung tâm **không bao giờ unmount** khi mở ngăn phân tích Physics Lab, đổi tab hoặc thay đổi địa hình, bảo toàn ngữ cảnh GPU và duy trì trạng thái khảo sát liền mạch.
- **Bàn Giao Trực Tiếp Sang Quy Trình GIS Thủy Văn (Production GIS ROI):** Xuất tức thì siêu dữ liệu **GeoTIFF GDAL** (`EPSG:4326`, `Float32`, `EGM2008_MSL`, ma trận `geotransform` 6 phần tử), đám mây điểm **ASCII XYZ CSV**, tuyến quét lawnmower **GeoJSON** và **Báo Cáo Khảo Sát A4 PDF** sẵn sàng in ấn.

---

## 3. Năng Lực Cốt Lõi / Flagship Capabilities

| Năng Lực / Capability | Mô Hình Vật Lý & Kỹ Thuật / Underlying Model | Chỉ Số Kiểm Chứng Thực Tế / Verified Metric |
| :--- | :--- | :--- |
| **Hồ Sơ Vận Tốc Âm SSP** | Mackenzie (1981) 9 số hạng + hồ sơ nhiệt/mặn `C^1` + chuẩn Munk (1974) | `c(20C, 35PSU, 1000m) = 1537.9164 m/s`; Munk cực tiểu tại `1300 m = 1500.0 m/s` |
| **Dò Tia Kênh Âm SOFAR** | Tích phân ODE Eikonal độ dài cung RK4 (`ds = 100 m`, `h = 0,5 m`) | Độ trôi bất biến Snell `maxSnellInvariantDrift < 1e-6` (mặc định Thái Bình Dương), ngưỡng CI `< 1e-4` |
| **Đánh Giá Phao Đích 3D** | Đặt phao trực tiếp trên đáy biển hoặc cột nước 3D (`TARGET_BEACON`) | Phân loại `SOFAR_DUCT_HIT`, `DIRECT_OR_BOUNCE_HIT`, `ACOUSTIC_SHADOW_ZONE` với ngưỡng sai lệch tia `220 m` |
| **Ngân Sách Sonar Chủ Động** | Phương trình Urick + hấp thụ Thorp (1967) + nhiễu Wenz + chia đôi 60 bước | Tại `120 kHz`: `alpha = 38.3216 dB/km`, `NL = 63.267 dB`, `R_max = 615.41 m` |
| **Hình Học Đa Tia AUV MBES** | 33 tia mẫu (hệ 256 tia), độ giãn `sec^2`, kéo thủy động `115 * v^3` W | Tại `H = 120 m`, `Phi = 120 deg`: `W = 415.69 m`, `2.732 Hz`, `2.394 km2/h`, pin `38.1 h` |
| **4 Vùng Biển & 3 Địa Hình** | 4 Ocean Provinces + 3 địa hình đáy biển tất định | Mariana Hydrothermal (`2532.9-3895.4 m`), Mid-Atlantic Rift Ridge, Submarine Canyon |
| **Xuất Dữ Liệu Thủy Văn** | GDAL GeoTIFF JSON + ASCII XYZ CSV + GeoJSON + A4 Print Report | Tạo file cục bộ bằng `Blob` URL, 0 kết nối ngoài, tuân thủ OWASP CSP |

---

## 4. Thế Giới Sống 3D & Các Tác Nhân Biển Sâu Tự Hành / Context-Authentic Non-Human 3D Actors (Wave 21A)

Thay vì một biểu đồ địa hình tĩnh hay nhân vật hoạt hình lạc ngữ cảnh, sân khấu 3D trong `web/src/graphics/livingAbyssalActors.ts` và `web/src/engine/abyssalSceneEngine.ts` xây dựng một hệ sinh thái robot biển sâu và sinh vật phát quang sống động với **0 PointLight** (tối ưu 60 FPS), biên đạo xuyên suốt 4 pha bởi `AbyssalActivityDirector`:

1. **Trạm Đáy Thủy Âm Ba Chân Tự Hành (Autonomous Benthic Acoustic Lander Tripod):**
   - Khung ba chân titan vươn rộng đặt trực tiếp lên sườn đá bazan vực Mariana với 3 đế đệm bùn chống lún, 3 cầu nổi kính syntactic màu hổ phách đặc trưng thiết bị hải dương học sâu và khối pin áp suất titan dưới gầm.
   - Đỉnh cột mang **dàn đầu dò thủy âm 4 nhánh xoay 360 độ** kèm vòng sóng thu âm lục lam lan tỏa, **đèn nhấp nháy quang học thu hồi (optical recovery strobe)** hai nhịp mỗi `2,4 s`, mô-đun modem thủy âm hiển thị thác nước spectrogram dựng bằng `CanvasTexture` `256x128`, và **cánh tay lấy lõi trầm tích thủy lực 3 bậc tự do** (ống lấy mẫu polycarbonate trong suốt + vòng laser đo độ cao ngọc lục bảo tự hạ thẳng đứng cắm vào đáy biển ở pha `SEABED_LOCK`).
2. **Đội Hình Đôi Tàu Lặn Tự Hành HUGIN-6000 (Lead & Wingman Dual-Swath Formation):**
   - **Tàu dẫn đường HUGIN-6000 màu vàng** kết hợp cùng **tàu hộ tống Wingman HUGIN-6000 vỏ titan-ngọc lam** bay đồng bộ theo đội hình quét song song hai dải tia, nối liền qua cột thu phát USBL bằng tia đồng bộ thủy âm liên tàu.
   - Cả hai tàu đều điêu khắc thân thủy động `LatheGeometry`, khoang đầu dò MBES 128 tia gắn bụng (`ExtrudeGeometry` chuẩn hóa UV phẳng), 4 cánh lái đuôi chữ X góc `+-45 deg`, ống dẫn Kort và chân vịt đồng 5 cánh quay tỷ lệ tốc độ; kéo theo hai màn quạt chùm tia đồng bộ bám sát địa hình đáy và 3 vòng sóng ping lan truyền xuống đáy vực.
3. **Hệ Sinh Thái Biển Sâu Phát Quang Phản Hồi Theo Dải Sóng (Swath-Reactive Bioluminescent Fauna):**
   - **Cá đuối Manta phát quang biển sâu:** Cặp cánh ngực hai đoạn vỗ theo sóng truyền lệch pha (`sin(phase)` và `sin(phase - 0.88)`), đuôi roi hai khớp, vạch phát quang dọc sống lưng và vòng sóng gợn phát quang bùng sáng ngay khi dải quét 128 tia quét ngang qua.
   - **Mực Khổng Lồ Phát Quang Kênh SOFAR (Bioluminescent Giant Squid):** Lướt qua ống dẫn sóng âm SOFAR với thân áo thuôn `LatheGeometry` co bóp phản lực, 4 dải photophore phát sáng dọc thân, cặp vây đỉnh uốn lượn và 8 xúc tu khớp nối hai đoạn kèm vòng gợn phát quang phản hồi sóng sonar.
   - **Đàn 24 Cá Đèn Lồng (Lanternfish School):** Bơi lượn thành đàn dọc ống dẫn SOFAR quanh Manta và Mực Khổng Lồ với cơ quan photophore chớp theo sóng quét, tối ưu tuyệt đối chỉ bằng **2 lệnh vẽ `InstancedMesh`**.
4. **Hệ Thống Ống Khói Đen Thủy Nhiệt `380C` & Cụm Khóa Phao Ngọc Lục Bảo:**
   - Ba ống khói khoáng sulfide nhiều tầng (`LatheGeometry`) phun luồng khói thủy nhiệt `HydrothermalPlumeGLSL` nhiễu loạn 2 octave, bao quanh bởi 92 tảng đá bazan và 85 cụm khoáng sulfide dựng bằng `InstancedMesh`.
   - Phao đích thủy âm ba chân titan liên kết trực tiếp với hệ khóa ngọc lục bảo (hai vòng xoay ngược chiều + cột sáng telemetry) ở pha `SEABED_LOCK`, nối liền với cột thủy âm Trạm Đáy bằng tia liên kết thủy âm động (Uplink Beam).
5. **Tàu Nghiên Cứu Mặt Biển R/V Falkor & Tàu Lượn Kênh SOFAR (UUV Glider):**
   - Tàu khảo sát mặt nước nhấp nhô trên mặt trần đại dương `WaterFresnelGLSL` (hiệu ứng cửa sổ Snell và vệt sóng đuôi tàu) kèm khung chữ A đuôi tàu thả dây đo CTD.
   - Tàu lượn UUV cánh xuôi tuần tra dọc đúng độ sâu trục kênh âm SOFAR đang chọn.
