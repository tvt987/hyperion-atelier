# 01 - Tổng Quan Dự Án / Project Overview

## 1. Giới Thiệu Hệ Thống (Executive Summary)

**Tiếng Việt:**
**Prism Color Cinema v4.0** là phòng tối chỉnh màu kỹ thuật số chuẩn Hollywood Digital Intermediate (**DI Mastering Suite**) tích hợp mô phỏng không gian 3D thời gian thực, đường ống màu **ACES 2.0 (AP0 / AP1)**, không gian cảm nhận **OKLab / OKLCh**, kiểm định sai lệch màu **ISO/CIE CIEDE2000** trên bảng chuẩn 24 ô **MacBeth ColorChecker Classic**, và trình xuất bảng tra cứu màu 3D **Iridas `.cube` (`33x33x33` = 35,937 điểm)** kèm tệp phụ trợ **ASC-CDL v1.2 XML**.

**English:**
**Prism Color Cinema v4.0** is a Hollywood Digital Intermediate (**DI Mastering Suite**) combining a persistent real-time WebGL2 3D darkroom stage, a full **ACES 2.0 (AP0 / AP1)** color pipeline, **OKLab / OKLCh** perceptual gamut geometry, **ISO/CIE CIEDE2000** verification across all **24 MacBeth ColorChecker Classic** reference patches, and production-grade **Iridas `.cube` (`33x33x33` = 35,937 entries)** and **ASC-CDL v1.2 XML** mastering export.

---

## 2. Bài Toán Thực Tế Trong Hậu Kỳ Điện Ảnh (Real-World DI Domain Problem)

| Thách Thức Thực Tế (Domain Challenge) | Rủi Ro Khi Xử Lý Sai (Failure Mode) | Giải Pháp Trong Prism Color Cinema (Engineered Solution) |
| :--- | :--- | :--- |
| Chuyển đổi giữa **ACEScg (AP1, điểm trắng D60)** và màn hình **Display P3 / Rec.2020 / sRGB (D65)** | Lệch trục xám trung tính sang vàng ấm, hỏng cân bằng trắng trên vùng sáng (highlights) | Ma trận 3x3 dẫn xuất giải tích đóng từ tọa độ sắc độ CIE 1931 + thích nghi sắc độ **Bradford D60 <-> D65** sai số khứ hồi `< 1e-10` |
| Phân phối một bản chỉnh màu duy nhất ra nhiều chuẩn dải tương phản (**SDR 100 / HDR PQ 1000 / HDR PQ 4000 nits**) | Cháy chi tiết vùng sáng (+4 EV đến +10 EV), bệt vùng tối hoặc lệch sắc độ (hue skew) trên đèn neon/tungsten | Đường cong chữ S đơn điệu **ACES 2.0 Michaelis-Menten + shadow-toe** neo cứng xám 18% tại `18 / 20 / 22 nits` kèm nén độ bão hòa **path-to-white** và mã hóa **SMPTE ST 2084 PQ** |
| Trực quan hóa thể tích không gian màu (Gamut Volume) và biến dạng LUT 3D | Không gian CIE L*a*b* truyền thống bị dịch tím (purple shift) ở vùng xanh lam bão hòa | Hình học vỏ tinh thể Fresnel 3D trong không gian **Bjorn Ottosson OKLab** kết hợp lưới **LUT `9x9x9` (729 nút)** biến dạng trực tiếp theo từng thao tác chỉnh màu |
| Sai khác kết quả giữa công cụ xem trước trên trình duyệt và máy chủ xuất LUT sản xuất | LUT xuất ra lệch màu so với bản duyệt DI của đạo diễn hình ảnh (DOP / Colorist) | Kiến trúc **Deterministic 1:1 Twin**: backend **Python 3.12 FastAPI** và **TypeScript Browser Twin** chia sẻ bộ `golden_vectors.json` và khớp **SHA-256 từng bit** cho tệp `.cube` |

---

## 3. Mục Tiêu Hệ Thống & Tính Năng Chủ Lực (System Goals & Flagship Capabilities)

### 3.1 Đường Ống Khoa Học Màu Chuẩn Điện Ảnh (Color Science Core)
- **Dẫn xuất ma trận gốc đóng (Closed-Form 3x3 Primaries):** Tự tính trực tiếp các ma trận `RGB <-> XYZ` từ tọa độ sơ cấp chuẩn SMPTE/ITU/AMPAS cho `sRGB / Rec.709`, `Display P3`, `Rec.2020`, `ACEScg (AP1)`, và `ACES2065-1 (AP0)` thay vì dùng hằng số làm tròn 4 chữ số.
- **Thích nghi sắc độ Bradford (`D60 <-> D65`):** Bảo toàn chính xác điểm trắng trung tính `(1, 1, 1)` qua mọi cầu nối không gian màu.
- **Định lượng thể tích OKLab & diện tích CIE 1931:** Đo đạc trực tiếp độ phủ sắc độ (`sRGB 33.91%`, `ACEScg 68.18%` CIE 1931) và thể tích 3D OKLab (`sRGB 48.33`, `Display P3 65.72`, `Rec.2020 95.88`, `ACEScg 102.12 mL^3`).
- **Kiểm định 24 ô MacBeth ColorChecker Classic:** Tính toàn bộ công thức Sharma/Wu/Dalal (2005) **CIEDE2000** (`S_L`, `S_C`, `S_H`, `R_T`), đánh giá ngưỡng chuẩn điện ảnh (`dE00 <= 1.0`) và chuẩn phát sóng (`dE00 <= 2.0`), cùng chỉ số Mean / Max / P95 và đếm số ô vượt gamut (OOG).
- **Truyền tải Log AMPAS S-2016-001 ACEScct & Nội suy Tam tuyến `.cube`:** Kiểm thử khứ hồi ACEScct (`CUT1 = 0.0078125`, trần half-float `65504.0`) và đối chiếu nội suy tam tuyến 8 đỉnh `.cube` `17x17x17` với hàm giải tích ACES 2.0.

### 3.2 Phòng Tối DI 3D Trực Quan (Hollywood DI 3D Mastering Stage)
- **Bố cục sân khấu 58/42 (`DUAL_HERO`):**
  - **58% bên trái:** Màn chiếu tham chiếu **4K HDR cong** chạy shader đơn lượt không dùng FBO (`OpticalBrdfWipeGLSL`) chia đôi trực tiếp giữa phim thô **ACEScct RAW** và bản chỉnh màu **ACES 2.0 GRADED**, có hiệu ứng quầng sáng phim 35mm (**Halation**), hạt phim bạc quang học (**Optical Film Grain**), bộ cầu hiệu chuẩn Lookdev (Chrome HDR, Skin-Tone SSS, 18% Middle Gray) và dải 24 ô ColorChecker bấm chọn trực tiếp bằng raycast.
  - **42% bên phải:** Bệ hiệu chuẩn quang học gắn 4 lớp vỏ thủy tinh Fresnel 3D **OKLab** (`sRGB`, `Display P3`, `Rec.2020`, `ACEScg`), lưới **LUT `9x9x9` (729 nút / 1,944 cạnh)** biến dạng tức thời, và 24 điểm định vị ColorChecker kèm vector dịch chuyển.
  - **Tiền cảnh:** Bàn điều khiển DI vật lý mặt gỗ óc chó và nhôm anod hóa với 3 bi lăn (**Lift / Gamma / Gain**) có vòng sáng GLSL phản ứng màu trực tiếp, 12 núm xoay đồng phay và 24 phím nền hổ phách.
- **Chiếu sáng hai chế độ chuẩn SMPTE RP-166 (`DarkroomDiPMREM`):** Chuyển đổi 0ms giữa **D65 Mastering (6500K)** và **Kodak Tungsten Print (3200K)**.

---

## 4. Thế Giới Sống 3D - Wave 18 Living World Actors

Hệ thống `CinemaActivityDirector` (`src/engines/cinemaActivityDirector.ts`) và `buildLivingCinemaActors` (`src/graphics/livingCinemaActors.ts`) điều phối 4 thực thể 3D tương tác đồng bộ theo chu kỳ sản xuất DI gồm 4 pha (`01 Log Ingest` -> `02 Gamut Probe` -> `03 Color Grade` -> `04 Master Lock`):

1. **Chuyên gia Chỉnh màu DI Cao cấp (`di-master-colorist`):** Ngồi trên ghế xoay bọc da gỗ óc chó ở góc nhìn 3/4 mở rõ khuôn mặt, sử dụng bộ giải động học ngược 2 khớp tay giải tích (**2-Bone Arm IK**, định lý cosin không cấp phát bộ nhớ) để gõ phím nạp Log RAW, quan sát đầu dò HDR, xoay đồng thời hai bi lăn **Gamma & Gain** ở pha chỉnh màu, và nâng bảng khóa chuẩn **ACES 2.0 Approval Clapperboard Slate** có bản lề gõ nhịp ở pha chốt bản chiếu rạp.
2. **Buồng chiếu Dual-Laser 4K & Sóng sắc độ ACEScg (`dual-laser-beam-living`):** Khung kính chiếu trên trần nhà cùng chùm tia quang học (`OpticalFilmGateProjectionGLSL`), **44 hạt lăng kính bụi quang học** vẽ bằng 1 `InstancedMesh` duy nhất, và **3 dải sóng quang phổ ACEScg** gợn nhịp từ thấu kính tới màn 4K cong.
3. **Drone Đầu dò Quang phổ CIE / ACES (`cie-gamut-probe-drone`):** Thiết bị đo màu bay tự hành có hai vòng ổn định gimbal quay ngược chiều, nón quét quang học và vòng chữ thập cyan/gold thực hiện quỹ đạo zíc-zắc đo màn hình HDR 1000-nit (giữ khoảng cách an toàn trước màn cong, không bao giờ cắt xuyên bề mặt) và bay quỹ đạo kiểm định quanh bệ OKLab 3D.
4. **Huy hiệu Chứng nhận Dolby Vision / ACES 2.0 Master Lock (`dolby-aces-master-seal`):** Đặt trên cánh phải bàn chỉnh màu; giữ trạng thái chờ ở pha 1-3, sau đó nâng cao, xoay vòng hào quang và phát sáng vàng rực khi chốt bản chiếu rạp DCI-P3 ở pha 4.

---

## 5. Giá Trị Kinh Doanh & Hiệu Quả Kỹ Thuật (Business & Engineering ROI)

- **Triệt tiêu sai lệch từ phòng dựng sang phòng chiếu (Zero Online/Offline Drift):** Tệp `.cube` 35,937 điểm và `.cdl` XML tuân thủ đúng thứ tự Iridas Red-fastest và chuẩn `urn:ASC:CDL:v1.01`, nhập trực tiếp vào **DaVinci Resolve**, **Baselight**, **Nuke** và hộp LUT hiện trường.
- **Vận hành ngoại tuyến 0ms kết hợp đối soát API:** Người dùng chỉnh màu, xem scopes (RGB Parade, OKLab Vectorscope, Luma Histogram) và xuất LUT ngay trên trình duyệt mà không cần chờ máy chủ; khi cần kiểm toán tập trung, một nút bấm đối chiếu trực tiếp SHA-256 với dịch vụ **Python 3.12 FastAPI (`:8000`)**.
- **Chi phí triển khai tối thiểu, độ tin cậy tối đa:** Backend viết hoàn toàn bằng thư viện chuẩn Python IEEE-754 (không lệ thuộc thư viện C nặng như `numpy`), đóng gói Docker non-root gọn nhẹ; frontend build tĩnh chạy mượt trên GitHub Pages và cả môi trường SwiftShader CPU.
