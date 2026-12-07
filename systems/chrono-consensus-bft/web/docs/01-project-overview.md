# 01 — Tổng Quan Dự Án / Project Overview: Chrono BFT v3.0

> **Chrono BFT (`chrono-consensus-bft`)** là phòng thí nghiệm và đài quan sát đồng thuận Byzantine Fault-Tolerant (BFT) chuẩn tổ chức, mô phỏng song song 1:1 giữa backend `.NET 10` và bản sao xác định TypeScript trên trình duyệt cho **HotStuff 3-Chain**, **Tendermint / CometBFT `3f+1`**, **Hybrid Logical Clock (Kulkarni HLC)**, phục hồi chuyển view **Pacemaker** và cơ chế cắt phạt tương quan (**Correlated Slashing `5%`–`33%`**).
>
> **Chrono BFT (`chrono-consensus-bft`)** is an institutional-grade Byzantine Fault-Tolerant (BFT) consensus laboratory and real-time 3D observatory built with exact 1:1 cryptographic determinism across a `.NET 10` Minimal API backend and a browser-side TypeScript engine, modeling **HotStuff 3-Chain**, **Tendermint / CometBFT `3f+1`** safety, **Kulkarni Hybrid Logical Clocks (HLC)**, **Pacemaker** view-change recovery, and **correlated `5%`–`33%` equivocation slashing**.

---

## 1. Bài Toán Thực Tế / Real-World Domain Problem

### Tiếng Việt
Các mạng lưới chuỗi khối tài chính, hệ thống thanh toán liên ngân hàng và cụm cơ sở dữ liệu phân tán phải đạt **chốt khối tức thì (deterministic instant finality)** ngay cả khi tối đa `f = floor((n - 1) / 3)` nút xác thực (validator) bị xâm nhập, im lặng hoặc cố tình ký đúp tạo phân nhánh (double-sign equivocation). Trong thực tế triển khai, đội ngũ kỹ sư hạ tầng đối mặt bốn nút thắt cốt lõi:

1. **Bùng nổ thông điệp `O(n^2)` / `O(n^3)` của PBFT cổ điển**: Khi số lượng validator `n` tăng từ `4` lên `22` hoặc `40`, cơ chế phát tán toàn mạng (all-to-all broadcast) tạo `2n^2 + n` thông điệp mỗi vòng và `O(n^3)` khi đổi leader, đẩy độ trễ đuôi tăng vọt.
2. **Rủi ro phân tách mạng (Split-Brain Partition)**: Khi mạng bị chia cắt (ví dụ `70/30`, `60/40`, `50/50`), giao thức phải chứng minh toán học rằng nhánh thiểu số không thể tự chốt khối trái chiều, giữ vững tính **An Toàn (Safety)** thay vì đánh đổi lấy **Tính Sống (Liveness)**.
3. **Liên minh gian lận ký đúp (Coordinated Byzantine Cartels)**: Mức phạt cố định quá thấp không răn đe được liên minh tấn công sát ngưỡng `f`, trong khi phạt cực đoan với một lỗi cấu hình đơn lẻ lại gây rủi ro vận hành không cần thiết.
4. **Lệch đồng hồ vật lý & Tấn công thời gian (Byzantine Clock Skew)**: Các máy chủ phân tán có độ lệch NTP; kẻ tấn công có thể phát tán dấu thời gian giả lệch xa thực tại để phá vỡ thứ tự nhân quả sự kiện.

### English
Institutional settlement chains, custody consortiums, and replicated state machines require **deterministic instant finality** even when up to `f = floor((n - 1) / 3)` validators crash, censor proposals, or collude to equivocate. Production consensus teams confront four recurring architectural challenges:

1. **PBFT Quadratic & Cubic Bottlenecks**: Classical PBFT incurs `2n^2 + n` messages per normal round and `O(n^3)` during view changes, degrading tail latency as validator sets scale beyond small committees.
2. **Network Partition Split-Brain Risk**: During asymmetric partitions (`70/30`, `60/40`, `50/50`), operators must verify mathematically that minority partitions halt safely rather than finalizing diverging state roots.
3. **Correlated Equivocation Economics**: Flat slashing either under-deters coordinated cartels approaching `f` or over-penalizes isolated operator misconfigurations.
4. **Distributed Clock Skew**: Physical wall clocks drift across data centers; malicious peers can inject forged future timestamps unless bounded by a monotonic causal clock guard.

---

## 2. Mục Tiêu Hệ Thống & Nguyên Lý Bản Sao 1:1 / System Goals & Dual-Twin Parity

| Mục Tiêu / Goal | Triển Khai Thực Tế Trong Mã Nguồn / Grounded Implementation |
| :--- | :--- |
| **Bản sao mật mã 1:1 (C# <-> TS)** | Mọi hàm băm RFC 6234 SHA-256 (`crypto.ts` <-> `BftCryptography.cs`), chữ ký BLS12-381 tổng hợp, `TimeoutCertificate` và bằng chứng gian lận khớp từng byte qua bộ vector chung `tests/golden_vectors.json`. |
| **Độ phức tạp tuyến tính `O(n)`** | HotStuff 3-Chain chỉ tốn `4n` thông điệp mỗi vòng (so với `2n^2 + n` của PBFT), đạt mức giảm thông điệp `> 6.75x` tại `n = 13` và `> 20x` tại `n = 40`. |
| **Kiểm chứng Quorum kép** | Bắt buộc đồng thời hai điều kiện: số nút ký `|Q| >= 2f + 1` VÀ tổng stake biểu quyết `>= floor(2 * S_epoch / 3) + 1`. |
| **Chống lệch đồng hồ HLC** | Triển khai đồng hồ lai Kulkarni HLC (`hlc.ts` <-> `HybridLogicalClock.cs`) với 4 nhánh hợp nhất đơn điệu và tường lửa từ chối lệch đồng hồ Byzantine `> 60,000 ms`. |
| **Xuất chuẩn CometBFT v0.38** | Sinh trực tiếp `genesis.json` và gói bằng chứng ABCI `tendermint/DuplicateVoteEvidence` kèm checksum SHA-256 và báo cáo in A4 PDF. |

---

## 3. Các Năng Lực Chủ Lực / Flagship Capabilities

1. **Máy Trạng Thái HotStuff 3-Chain Xác Định (`bftEngine.ts` & `BftConsensusEngine.cs`)**
   - Chạy trọn chu trình 4 pha `PREPARE -> PRE_COMMIT -> COMMIT -> DECIDE` cho tập `n = 4..22` validator với stake khởi tạo trong dải `[10,000 .. 11,000] CHR`.
   - Khóa an toàn `SafeNode` (`lockedQC` tại pha `PRE_COMMIT`, `highQC` cập nhật theo chứng chỉ cao nhất) và theo dõi phả hệ 4 khối ống dẫn (`DECIDED -> COMMITTED -> PRE_COMMITTED -> LIVE/HALTED`).
2. **Pacemaker Chuyển View & Lùi Lũy Thừa (`ADR-002`)**
   - Tự động phát hiện Leader im lặng hoặc đã bị tombstoned, tính thời gian chờ theo công thức `timeout = (3 * Delta) * 1.5^min(6, c - 1)`.
   - Tổng hợp `>= 2f + 1` phiếu `NEW_VIEW` thành `TimeoutCertificate (0xtc_...)` và xoay vòng sang Leader trung thực kế tiếp mà không cần can thiệp thủ công.
3. **Phát Hiện Ký Đúp & Cắt Phạt Tương Quan `5%`–`33%`**
   - Xác minh xung đột mật mã khi cùng validator ký hai khối khác nhau (`voteA.blockHash != voteB.blockHash`) tại cùng `(height, view, phase)`.
   - Áp dụng đường cong cắt phạt `slashPct(k, f)` từ `5.0%` (`k = 1`, sự cố đơn lẻ) tăng tuyến tính lên tối đa `33.0%` (`k > f`, liên minh đe dọa an toàn), cách ly vĩnh viễn (`TOMBSTONED`) và cập nhật lại tỷ trọng stake toàn mạng.
4. **Phân Tích Ma Trận Phân Tách & Chứng Minh Giao Nhau Quorum (`partitionMatrix.ts`)**
   - Chứng minh trực tiếp bổ đề `|Q1 cap Q2| >= 2(2f + 1) - n = f + 1`, đảm bảo tối thiểu `>= 1` validator trung thực trong mọi cặp Quorum Certificate hợp lệ.
   - Quét ma trận chế độ `SAFE_AND_LIVE`, `SAFE_HALTED`, `SAFETY_BREACH` qua các mức chia cắt `100/0`, `80/20`, `70/30`, `60/40`, `50/50`.
5. **Xưởng Kiểm Chứng Đa Chế Độ & Song Ngữ EN / VI**
   - Chuyển đổi tức thời giữa Tiếng Anh và Tiếng Việt trên toàn giao diện, đi kèm 3 chế độ chiếu sáng phòng thu (`Obsidian`, `Light Mode / Swiss Daylight`, `Eclipse / Midnight Audit`) và xuất báo cáo in A4.

---

## 4. Thế Giới Sống 3D & Các Tác Nhân Tương Tác / Living World 3D Actors

Khác với các bảng biểu tĩnh thông thường, `ConsensusObservatoryScene.ts`, `livingConsensusActors.ts` (`LivingConsensusActorsRig`) và `consensusActivityDirector.ts` (`ConsensusActivityDirector`) dựng một **Đài Quan Sát Đồng Thuận 3D sống động** chạy mượt ở 60 FPS với 6 cụm thực thể phối hợp theo 4 pha kịch bản:

| Thực Thể 3D / 3D Actor | Vai Trò Kỹ Thuật & Trực Quan / Engineering & Visual Role |
| :--- | :--- |
| **Khán Đài Byzantine Hình Móng Ngựa 220 Độ** | 3 tầng bậc đá bazan / đá vôi Thụy Sĩ với viền đồng thau và tối đa `22` cột obelisk validator dùng `InstancedMesh` (`O(1)` draw calls). Bệ vàng dưới chân cột hạ thấp vật lý tương ứng phần trăm stake bị slash. |
| **Tháp Chốt Khối Ziggurat 3-Chain & Vòng Pacemaker** | 4 tầng khối bát giác phát sáng theo pha đồng thuận, đỉnh lăng kính `QcPrismCoreGLSL` và vòng đồng hồ Pacemaker bằng đồng thau với `48` răng bánh xe cơ khí quay tăng tốc khi xảy ra view-change. |
| **Cỗ Xe Leader Đồng Thau & Bệ Đồng Hồ Quorum (`Brass Leader-Baton Carriage & Quorum Pedestal`)** | Cỗ xe cơ khí đồng thau-sapphire trượt quanh đường ray đôi Pacemaker, chiếu chùm tia laser chứng chỉ Quorum ngọc lục bảo-vàng trực tiếp vào trụ Leader và lõi Ziggurat; đồng bộ tia quang học với bệ đồng hồ tourbillon và màn hình `CanvasTexture` (`512x288`) trên bục chỉ huy phía trước-phải. |
| **2 Vệ Tinh Chuyển Tiếp Quorum & 6 Tàu Chứng Chỉ BLS (`Relay Satellites & QC Shuttles`)** | `2` vệ tinh cơ khí đồng thau-lam bay quỹ đạo đối xứng trên khán đài chiếu chùm tia chuyển tiếp phiếu BLS giữa trụ validator và tháp trung tâm, phối hợp cùng `6` tàu cánh xanh-đồng chở chữ ký ngưỡng. |
| **Lồng Khóa Slashing Cơ Khí & 22 Khiên Ngọc Aegis `2f+1`** | Khi kích hoạt `03 Byzantine Trap`, các vòng khóa Slashing đồng thau-đỏ thẫm quay ngược chiều hạ thẳng từ trên xuống khóa chặt ngay lên từng trụ validator ký đúp gian lận trong `0.35s`, đồng thời tối đa `22` khiên lục giác ngọc lục bảo và dải liên kết sáng lên bảo vệ cụm nút trung thực. |
| **Vương Miện Chốt Khối Ngọc Lục Bảo (Finality Crown Seal)** | Hạ xuống niêm phong lõi Ziggurat trong pha `04 Finality Lock`, đi kèm vòng hào quang và quỹ đạo ăn mừng của đội tàu QC. |

---

## 5. Giá Trị Kinh Doanh & Kỹ Thuật (ROI) / Business & Engineering ROI

- **Kiểm Toán & Chứng Minh An Toàn Trước Triển Khai**: Giúp kiến trúc sư hệ thống và bộ phận quản trị rủi ro mô phỏng chính xác ngưỡng chịu lỗi `f`, hệ quả phân tách mạng `60/40` và tổn thất stake trước khi thay đổi tham số mạng thật (CometBFT / Cosmos SDK / HotStuff).
- **Truy Vết Pháp Lý Mật Mã (Governance Forensics)**: Tạo sẵn gói `tendermint/DuplicateVoteEvidence` có checksum SHA-256 để kiểm thử đường ống xử lý bằng chứng ABCI và báo cáo tuân thủ dạng PDF A4.
- **Đào Tạo Vận Hành Validator & Giảm Độ Trễ Học Giao Thức**: Biến các định lý đồng thuận trừu tượng (`SafeNode`, `lockedQC`, `TimeoutCertificate`, `HLC`) thành trải nghiệm 3D trực quan có thể bấm trực tiếp vào từng nút để thử slash, khôi phục hoặc tiêm lệch đồng hồ.
- **Sẵn Sàng Sản Xuất Toàn Diện**: Backend `.NET 10` không cảnh báo biên dịch (`TreatWarningsAsErrors`), OpenAPI 3.1.0, container Docker phi-root và bộ kiểm thử tự động hai ngôn ngữ (85 xUnit + 140+ Vitest) đảm bảo chất lượng chuẩn doanh nghiệp.
