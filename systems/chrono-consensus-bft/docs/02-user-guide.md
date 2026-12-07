# 02 — Hướng Dẫn Sử Dụng / User Guide

> Tài liệu này hướng dẫn từng bước cách vận hành **Chrono BFT v3.0**: từ điều khiển sân khấu 3D, kích hoạt 4 pha kịch bản Thế Giới Sống (Living World Choreography), mô phỏng tấn công Byzantine & cắt phạt Slashing, đến kiểm chứng đồng hồ HLC và xuất gói CometBFT v0.38.
>
> This guide walks step-by-step through operating **Chrono BFT v3.0**, covering the 3D observatory controls, the 4-phase Living World choreography bar, Byzantine attack and correlated slashing simulations, Hybrid Logical Clock skew testing, and CometBFT v0.38 forensic exports.

---

## 1. Thanh Tiêu Đề & Điều Khiển Toàn Cục / Top Masthead & Global Controls

Ngay trên thanh tiêu đề (`HeaderBar.tsx`), hệ thống hiển thị các chỉ báo bất biến trực tiếp:

- **Dải bất biến giao thức (`n · f · QC >= 2f+1`)**: Cập nhật tức thời mỗi khi bạn thay đổi số validator hoặc tiêm lỗi.
- **Nhãn chế độ (`DETERMINISTIC TWIN` / `BẢN SAO XÁC ĐỊNH`)**: Xác nhận động cơ TypeScript chạy đồng bộ thuật toán 1:1 với backend `.NET 10`.
- **Chỉ báo an toàn (`SAFETY PROVEN` màu xanh ngọc / `SAFETY BREACH` màu đỏ)**: Đổi sang đỏ ngay lập tức khi số nút gian lận `k > f`.
- **Chuyển ngôn ngữ `EN / VI`**: Chuyển toàn bộ giao diện giữa Tiếng Anh và Tiếng Việt (hoặc bấm phím `L`).
- **Nút Tài Liệu (`Docs & Tech` / `Tài Liệu`)**: Mở trình đọc 4 tài liệu kỹ thuật tích hợp; tự động phát sự kiện `tvt:pause-bg-webgl` để tạm dừng WebGL nền (`0%` GPU khi đang đọc).
- **Nút Phím Tắt (`?`)**: Mở bảng tra cứu nhanh các phím điều khiển.

---

## 2. Điều Hướng Sân Khấu 3D & Phím Tắt / 3D Stage Navigation & Shortcuts

| Thao Tác / Action | Phím / Cử Chỉ / Input | Kết Quả / Behavior |
| :--- | :--- | :--- |
| **Xoay góc nhìn khán đài** | Kéo chuột trái trên khung 3D | Xoay quỹ đạo quanh khán đài hình móng ngựa 220 độ (`OrbitControls` có giảm chấn `0.07`). |
| **Phóng to / Thu nhỏ 3D** | `Ctrl / Meta / Alt + Cuộn chuột` hoặc nút `+` / `-` | Thu phóng camera trong dải `6.2..26.0` mà **không bao giờ khóa cuộn trang tự nhiên** (Cuộn chuột thường luôn cuộn trang mượt). |
| **Soi nhanh nút Validator** | Rê chuột lên bất kỳ cột obelisk nào | Hiện thẻ callout trực tiếp (ID, tên định danh, stake hiện tại, trạng thái/slash) với 0 lần re-render React. |
| **Chọn & Tác động nút** | Nhấp chuột trái vào cột obelisk | Khóa vòng sáng mặt đất lên cột đã chọn, đồng bộ sang thẻ góc dưới-phải và bảng Hồ Sơ Mật Mã bên dưới. |
| **Chạy / Dừng chuyển động** | Phím `Space` hoặc nút `Live / Paused` | Tạm dừng hoặc tiếp tục toàn bộ chuyển động 3D và đồng hồ đo FPS. |
| **Đặt lại camera chuẩn** | Phím `R` | Trượt camera mượt về góc nhìn toàn cảnh `Hero`. |
| **Chuyển EN / VI** | Phím `L` | Đổi ngôn ngữ giao diện tức thì. |
| **Bảng phím tắt / Đóng hộp thoại** | Phím `?` và `Esc` | Mở/đóng bảng phím tắt hoặc đóng hộp thoại tài liệu đang mở. |

---

## 3. Thanh Kịch Bản Thế Giới Sống 4 Pha / 4-Phase Living World Choreography

Ở góc dưới-trái sân khấu 3D (`ConsensusObservatoryStage.tsx`), thanh kịch bản cho phép bạn xem chu trình tự động hoặc bấm chọn thủ công từng pha (`ConsensusActivityDirector`):

| Pha / Phase | Thời Lượng / Duration | Màu Chủ Đạo | Chuyển Động 3D Đồng Bộ / Synchronized 3D Choreography |
| :--- | :--- | :--- | :--- |
| **`01 Leader Propose`** (`01 Đề Xuất Khối Mới`) | `6.0s` | `#f5b841` (Vàng) | Cỗ xe Leader đồng thau trượt trên đường ray Pacemaker chiếu chùm tia laser QC ngọc-vàng lên trụ Leader và đỉnh Ziggurat; bệ đồng hồ tourbillon đồng bộ tia quang học và màn hình console chuyển thẻ `PHASE 01`. |
| **`02 2f+1 Vote`** (`02 Biểu Quyết Quorum 2f+1`) | `6.2s` | `#38bdf8` (Xanh lam) | Cỗ xe Leader quét trọn vòng 360 độ cùng `2` vệ tinh chuyển tiếp đồng thau-lam và `6` tàu chứng chỉ Quorum tăng tốc `1.55x` gom chữ ký BLS giữa Leader và các nút trung thực. |
| **`03 Byzantine Trap`** (`03 Cô Lập Nút Gian Lận BFT`) | `6.5s` | `#ef4444` (Đỏ) | Lồng khóa Slashing cơ khí đồng thau-đỏ thẫm quay ngược chiều hạ trực tiếp xuống khóa chặt từng trụ validator ký đúp trong `0.35s`, đồng thời tối đa `22` khiên ngọc lục bảo cùng dải liên kết sáng rực bảo vệ cụm `2f+1` nút trung thực. |
| **`04 Finality Lock`** (`04 Chốt Khối Bất Biến`) | `6.0s` | `#10b981` (Ngọc lục bảo) | Vương miện chốt khối ngọc lục bảo hạ xuống niêm phong lõi Ziggurat; cỗ xe Leader đồng thau khóa đối xứng phía trước chiếu chùm tia xác nhận và đội tàu QC bay quỹ đạo vòng ăn mừng. |

- **Nút `Auto On / Auto Off`**: Khi bấm chọn một pha bất kỳ, chế độ tự chạy sẽ tạm dừng để bạn quan sát kỹ pha đó; bấm lại `Auto On` để tiếp tục chu trình tuần hoàn 4 pha. Nếu hệ điều hành bật `prefers-reduced-motion: reduce`, hệ thống tự giảm biên độ chuyển động và tắt tự chuyển pha.

---

## 4. Thanh Công Cụ Sân Khấu 3D / Stage Command Toolbar

Nằm ngay phía trên khung 3D, thanh công cụ cung cấp các bộ chuyển trạng thái tức thời:

1. **4 Góc Camera (`Hero`, `Leader`, `Macro`, `Top`)**:
   - `Hero`: Góc toàn cảnh không che khuất bao trọn khán đài 220 độ, tháp Ziggurat, cỗ xe Leader đồng thau và bệ đồng hồ Quorum.
   - `Leader`: Bám sát cột obelisk của Leader hiện tại và vương miện quỹ đạo vàng.
   - `Macro`: Cận cảnh tháp 3-Chain Ziggurat, vòng bánh răng Pacemaker và lăng kính QC.
   - `Top`: Nhìn thẳng từ trên xuống để đối chiếu hình học lưới `O(n)` vs `O(n^2)` và ranh giới phân tách mạng.
2. **3 Chế Độ Chiếu Sáng Phòng Thu (`Obsidian`, `Light Mode`, `Eclipse`)**:
   - Đổi môi trường PMREM đã nướng sẵn trong `0ms`: `Obsidian` (nền hắc diện-vàng mặc định), `Light Mode` (chủ đề sáng đá vôi Thụy Sĩ `SWISS_DAYLIGHT` đổi đồng bộ toàn bộ CSS và sàn 3D), và `Eclipse` (`MIDNIGHT_AUDIT` tương phản cao cho kiểm toán đêm).
3. **Chuyển Lưới Giao Thức (`HotStuff O(n)` <-> `PBFT O(n^2)`)**:
   - So sánh trực quan chùm tia hình sao tuyến tính `4n` hội tụ vào Leader so với lưới chằng chịt toàn mạng `2n^2 + n` của PBFT.
4. **Mặt Cắt Phân Tách Mạng (`Cutaway 60/40`)**:
   - Chuyển vòng `100/0 -> 60/40 -> 50/50 -> 100/0`, kích hoạt bức tường lửa lục giác `PartitionFirewallGLSL` cắt ngang khán đài để tách nhánh đa số và thiểu số.
5. **Chạy/Dừng (`Live`/`Paused`) & Tự Xoay (`Orbit On`/`Orbit Off`)**:
   - Bật/tắt nhịp lắc điện ảnh `+/- 14 độ` của camera `Hero`.

---

## 5. Thanh Điều Khiển Quorum Bên Trái / Left Quorum Control Rail

Thanh `ControlRail.tsx` cho phép cấu hình toàn bộ tham số toán học của vòng đồng thuận:

1. **Thước Đo Quyền Biểu Quyết (`Active Voting Power`)**: Hiển thị tỷ lệ stake trung thực khả dụng so với vạch vàng `2/3 + 1` (`66.67%`).
2. **3 Thanh Trượt Tham Số**:
   - `Validators (n)`: Chọn từ `4` đến `22` nút xác thực (tự động tính lại `f = floor((n - 1) / 3)` và ngưỡng `q = 2f + 1`).
   - `Net Delay (Delta)`: Điều chỉnh độ trễ mạng từ `20 ms` đến `400 ms` (ảnh hưởng trực tiếp đến thời gian chốt khối và độ trễ Pacemaker).
   - `Byzantine Faults (k)`: Đặt quy mô liên minh gian lận từ `1` đến `min(n - 1, f + 3)` (hiển thị cảnh báo đỏ khi `k > f`).
3. **Nút Chọn Phân Tách Mạng (`100/0`, `70/30`, `60/40`, `50/50`)**: Mô phỏng mạng nguyên vẹn hoặc chia tách đa số/thiểu số.
4. **2 Công Tắc Tấn Công**:
   - `Silent Leader Timeout`: Giả lập Leader hiện tại không phát đề xuất, kích hoạt Pacemaker chuyển view.
   - `Target Active Leader`: Đưa chính Leader đương nhiệm vào nhóm bị tiêm lỗi ký đúp.
5. **4 Kịch Bản Mẫu Một Chạm (`Scenarios`)**:
   - `Nominal 3-Chain (OK)`: Trạng thái chuẩn chốt khối đầy đủ 4 pha.
   - `Pacemaker Recovery (TC)`: Leader im lặng, tổng hợp `TimeoutCertificate` và xoay Leader an toàn.
   - `Equivocation (k=2)`: Tiêm liên minh 2 nút ký đúp trong ngưỡng chịu lỗi `k <= f`.
   - `Breach Stress (k>f)`: Tiêm liên minh vượt ngưỡng `f + 1` để kiểm chứng kịch bản phạt kịch trần `33%` và dừng chốt an toàn.
6. **Các Nút Hành Động Chính**:
   - `Advance Round`: Tăng `height + 1`, `view + 1`, xoay Leader kế tiếp và nhích đồng hồ HLC.
   - `Inject Fault & Slash`: Thực thi kịch bản tấn công, bật tia sét `SlashingLightningGLSL`, chuyển camera `Leader` và sinh bằng chứng `DuplicateVoteEvidence`.
   - `Pacemaker View-Change`: Tăng bộ đếm timeout liên tiếp (tối đa `4`) để quan sát độ trễ lùi lũy thừa `1.5^(c-1)`.
   - `Reset Epoch`: Đưa toàn bộ mô phỏng về Genesis (`n=13`, `V1`, `H100`, `120 ms`).
   - `Jump to Ledger`: Cuộn tức thì xuống Xưởng Kiểm Chứng Giao Thức bên dưới.
7. **Thao Tác Nhanh Trên Thẻ Góc Dưới-Phải (`Slash Node` / `Restore Node`)**:
   - Nhấp bất kỳ cột obelisk nào trong 3D rồi bấm `Slash Node` để cách ly thủ công nút đó (hoặc `Restore Node` để khôi phục), quan sát bệ vàng hạ thấp và Quorum Gauge cập nhật tức thì.

---

## 6. Xưởng Kiểm Chứng Giao Thức Bên Dưới / Deep Verification Workbench

Kéo xuống dưới khung 3D (hoặc bấm `Jump to Ledger`) để dùng 4 tab phân tích chuyên sâu (`WorkbenchDeep.tsx`):

### Thanh KPI & Hồ Sơ Mật Mã Validator
- Theo dõi 4 chỉ số thời gian thực: **Độ trễ chốt khối (HotStuff vs PBFT)**, **Quorum hiện tại**, **Hệ số giảm tin nhắn (`O(n)` vs `O(n^2)`)**, và **Chiều cao / View (`H / V`)**.
- Bấm chọn bất kỳ mã nút nào (`VLD-01 .. VLD-22`) để kiểm tra tên định danh, trạng thái, stake hiện tại/gốc, mức phạt slash, khóa công khai **BLS12-381** và chữ ký cục bộ gần nhất.

### 4 Tab Phân Tích Chuyên Sâu
1. **Tab `3-Chain QC` (`Chuỗi QC`)**:
   - Sơ đồ SVG phả hệ 4 khối ống dẫn (`DECIDED -> COMMITTED -> PRE_COMMITTED -> DECIDED/HALTED`).
   - 4 thẻ pha QC có thể bấm chọn để đồng bộ hiệu ứng tầng tháp Ziggurat 3D, xem tỷ lệ nút ký, stake ký và **mặt nạ bit người ký (`signerBitmask`)**.
   - Bảng Nhật Ký Kiểm Toán Đồng Thuận liệt kê từng bước thời gian `t (ms)`, pha, tác nhân và mã băm digest.
2. **Tab `Scaling & HLC` (`Tải & HLC`)**:
   - Biểu đồ SVG đường cong độ trễ HotStuff `O(n)` so với PBFT `O(n^2)` mở rộng tới `n = 40`.
   - **Phòng thí nghiệm Kulkarni HLC**: Kéo thanh trượt `Injected Remote Clock Skew` từ `-5,000 ms` đến `+75,000 ms`. Khi lệch `<= 60,000 ms`, hệ thống hiển thị mốc HLC hợp nhất, nhánh thuật toán đã chọn (`LOCAL_PHYSICAL_DOMINANT`, `REMOTE_CAUSAL_CATCHUP`, `TIED_PHYSICAL_MAX_LOGICAL_INC`, `WALL_CLOCK_ADVANCE_RESET`) và mã băm nhân quả; khi vượt `+60,000 ms`, tường lửa **Byzantine Clock-Skew Defense** tự động từ chối gói tin.
3. **Tab `Slashing Ledger` (`Sổ Slashing`)**:
   - Chọn vector tấn công (`EQUIVOCATION`, `SILENT_LEADER`, `COMBINED`) và bấm thực thi.
   - Xem bảng tóm tắt Pacemaker (`Original -> Effective View`, `Leader`, `Timeout ms`, số phiếu `NEW_VIEW`), biểu đồ SVG đường cong phạt tương quan `5%`–`33%` theo `k`, và từng bằng chứng xung đột mật mã đối chiếu `Vote A` (nhánh chính) vs `Vote B` (nhánh xung đột).
4. **Tab `Partition & Export` (`Phân Tách & Xuất`)**:
   - Đọc chứng minh công thức giao nhau Quorum (`|Q1 cap Q2| >= f + 1`), biểu đồ ma trận pha An Toàn / Khả Dụng theo `f/n` và biểu đồ độ trễ.
   - Chuyển đổi xem 3 định dạng JSON (`Genesis JSON`, `Fraud Evidence`, `Full Bundle`) kèm **SHA-256 Checksum**, bấm **Copy JSON**, **Download `.json`** hoặc **A4 Safety Proof PDF** để in trực tiếp báo cáo chuẩn khổ A4.
