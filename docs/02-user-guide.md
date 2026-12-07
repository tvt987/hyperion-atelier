# 02 // User Guide — Hyperion Atelier v20.0 (Hướng Dẫn Sử Dụng)

> Tài liệu hướng dẫn từng bước cách tương tác với toàn bộ **Hyperion Atelier v20.0**: từ sân khấu 3D WebGL2 ở Hero, bộ lọc 68 ứng dụng live, Thiên hà 3D Constellation, Phòng Tác Chiến 4 Miền, Phòng Lab Hệ Thống Phân Tán Web Worker cho tới AI Digital Twin và Trình đọc Tài Liệu Wave 18.

---

## 1. Thanh Điều Hướng & Phím Tắt Nhanh / Header Dock & VIP Keyboard Shortcuts

Thanh nổi phía trên (`Liquid Glass Navigation Dock`) và thanh phóng nhanh phía dưới (`FlagshipDock` với hiệu ứng phóng đại Gaussian theo vị trí con trỏ) giúp di chuyển tức thì tới mọi phân khu:

| Phím Tắt / Shortcut | Nút Giao Diện / UI Control | Chức Năng / Action |
| :--- | :--- | :--- |
| `Cmd+K` / `Ctrl+K` | Nút `Cmd+K` góc phải trên | Mở **Command Palette** tìm kiếm mờ (fuzzy search) toàn bộ 68 App Live + 38 Pro Tools v9.0 + lệnh nhanh |
| `/` | Nút `Ask AI` trên Header | Mở **AI Digital Twin & Smart Architecture Matcher** (chế độ hỏi đáp & chấm điểm khớp JD) |
| `L` | Nút `EN` / `VI` | Chuyển đổi tức thì toàn giao diện giữa **Tiếng Anh** và **Tiếng Việt** |
| `?` | Nút trong Command Palette | Mở bảng tra cứu phím tắt nhanh |
| `ESC` | Nút `ESC` / Click nền tối | Đóng mọi modal, drawer hoặc Live Inspector đang mở và tự khôi phục WebGL2 nền |
| Click `Docs` | Nút `Docs` / `Tài Liệu` trên Header | Mở **Wave 18 Documentation Dossier** gồm 4 tài liệu Markdown độc lập (tự tạm dừng GPU nền) |
| Click `Light` / `Dark` | Nút đổi giao diện | Chuyển đổi bằng hiệu ứng **View Transitions Circular Wipe** giữa *Obsidian Dark* và *Paper Monograph Light* |

---

## 2. Tương Tác Sân Khấu 3D Hero / Interacting with the WebGL2 Hero Stage

Khu vực bên phải màn hình đầu tiên (`HeroFlagshipShowcase`) vận hành một bối cảnh Three.js WebGL2 duy nhất với **3 chế độ trình diễn** chọn trực tiếp ở góc trên bên phải khung 3D:

1. **Chế độ `Monoliths` (3D Monolith & Hyperion Command Bridge):**
   - Hiển thị 3 khối màn hình cong titan-obsidian của **12 hệ thống vô địch Wave 11 AAA** (từ *Aurora Fusion Tokamak*, *Vortex CFD Aero*, *Chronos 3D Watch*, *Velox EV Motors* đến *GridPulse VPP*), kết hợp bộ 3 khí cụ chỉ huy quang-cơ 3D ở tiền cảnh: **Floating Neural-Core Gyroscope** (vòng gimbal 3 trục đồng champagne & lõi đa diện pha lê), **6 Orbiting Probe Drones** (quét quỹ đạo 6 miền hệ sinh thái), và **Articulated Telemetry HUD Wings** (2 cánh màn hình kính mờ hiển thị `68 LIVE SYSTEMS · 60 FPS · 100% CI GREEN` cùng cặp cánh tay hiệu chuẩn quang học).
   - **Thanh 4 Pha Điều Phối (`bridge-choreography-bar`), Auto-Cycle, 4-Stop Guided Tour & Foley Sound:** Chuyển trực tiếp giữa `01 Neural Core` (kích hoạt lõi Gyroscope), `02 6-Probe Sweep` (6 drone quét cận cảnh & bật lưới liên kết lục giác), `03 HUD Calibration` (cánh HUD bung mở & phóng cung quét hội tụ), và `04 68/68 Equilibrium` (khóa cân bằng lục bảo-vàng kim). Nhấn `Tour` để vào 4 trạm góc máy điện ảnh (Trạm 01 đóng khung trực diện Lõi Gyroscope, 6 Drone & 2 Cánh HUD) và nhấn `Sound` để bật âm thanh Web Audio Foley thủ tục (mặc định tắt).
   - **Thao tác chuột:** Kéo chuột trái trên sân khấu để xoay góc nhìn camera (orbit yaw/pitch). Rê chuột hoặc click lên bất kỳ Drone quỹ đạo nào trong 6 miền để soi thông số và mở ngay flagship tương ứng; click cánh màn hình trái/phải để xoay vòng carousel; click khối trung tâm để mở **Split-Screen Live Inspector**.
   - **Thanh chọn nhanh bên dưới:** Click tên bất kỳ hệ thống Champion nào để nạp ngay ảnh WebP thực tế lên mặt kính cong 3D.
2. **Chế độ `68-Star` (68 Sao 3D Orrery):**
   - Camera tự động chuyển quỹ đạo mượt sang góc nhìn toàn cảnh thiên hà 68 ứng dụng.
   - Rê chuột lên từng ngôi sao để đọc thông tin raycast (tên hệ thống, stack, huy hiệu CI); click vào ngôi sao để mở ngay Live Inspector của ứng dụng đó.
3. **Chế độ `API Proof`:**
   - Dựng 8 cột tháp đo độ trễ 3D (xanh Cobalt cho `.NET 10`, xanh Emerald cho `FastAPI`) biểu diễn 8 endpoint Release HTTP 200 đo thực tế (`P50`, `P95`, `P99`).
   - Click trực tiếp lên cột 3D hoặc các thẻ dịch vụ phía dưới (ví dụ `AegisPulse (1.26ms)`, `MedCore FHIR R4 (1.91ms)`) để soi endpoint chi tiết và mở ứng dụng tương ứng.

---

## 3. Duyệt 68 Ứng Dụng: Chế Độ Lưới & Thiên Hà 3D / Exploring Works (Grid vs 3D Constellation)

Tại phân khu **01 · Selected Works (`#sec-works`)**:

1. **Lọc đa chiều không giật (`GalleryFilterBar`):**
   - Lọc theo **6 lĩnh vực**: *All (67)*, *SaaS, EHR & FinTech*, *AI & Hybrid RAG*, *GIS, IoT & Core*, *3D & Luxury*, *CAD & Design*.
   - Lọc theo **Stack / Wave**: `.NET 10`, `FastAPI`, `Three.js 3D`, `Wave 10 Crown Jewels`, `Monorepo`.
   - Ô tìm kiếm từ khóa sử dụng `useDeferredValue` của React 19 giúp gõ mượt 60 FPS kể cả khi lọc toàn bộ 67 thẻ dự án.
2. **Chuyển sang `3D Constellation` (`EcosystemConstellation3D`):**
   - Nhấn tab `3D Constellation` để mở thiên hà tương tác 68 node phân cụm rõ `.NET 10 (38)`, `FastAPI (27)`, `Core Hubs (3)`.
   - Sử dụng **5 Camera Focus Presets** ở thanh trên cùng: *All Galaxy*, *.NET 10*, *FastAPI*, *Core Hubs*, *Wave 10*.
   - **Điều khiển 3D không bẫy cuộn trang (Rule 12):** Kéo chuột để xoay 3D; giữ `Ctrl`/`Cmd`/`Alt` + cuộn chuột hoặc nhấn nút `+` / `-` góc trên phải để phóng to/thu nhỏ; cuộn chuột bình thường luôn cuộn trang mượt mà.
3. **Mở Split-Screen Live Inspector (`LiveInspectorDrawer`):**
   - Click bất kỳ thẻ dự án nào ở chế độ Lưới hoặc bất kỳ ngôi sao nào ở chế độ 3D Constellation.
   - Chuyển nhanh giữa 3 khung màn hình thử nghiệm: `Desktop (1440px)`, `Tablet (768px)`, `Mobile (390px)`.
   - Dùng phím mũi tên trái/phải (`ArrowLeft` / `ArrowRight`) để lướt qua toàn bộ 67 ứng dụng, xem X-Ray OpenAPI 3.1.0 / Docker Compose, hoặc nhấn **Request Similar Architecture** để nạp sẵn brief vào AI Matcher.

---

## 4. Phòng Tác Chiến 4 Miền / Using the 4-Domain Crisis War-Room

Nhấn nút **`4-Domain War-Room`** ở Hero (hoặc `WAR` trên thanh Dock, hoặc tìm trong `Cmd+K`):

1. **Bật/Tắt kịch bản khủng hoảng Biển Đỏ:** Chuyển đổi giữa *CALM BASELINE: Suez Corridor (10,000 nm)* và *ACTIVE: Bab el-Mandeb Severed + Cape Reroute*.
2. **Tinh chỉnh 4 thanh trượt vật lý thời gian thực:**
   - `SMF-28 Optical Detour (0 – 22,000 km)`: Quan sát độ trễ RTT quang học tăng thêm, số chặng EDFA và suy hao OSNR.
   - `Vessel Speed (12 – 22 kn)`: Quan sát định luật lập phương Admiralty (`v^3`) làm thay đổi nhiên liệu VLSFO và số ngày hành trình.
   - `EU ETS Carbon Price (EUR 50 – 150/t)` và nút `CBAM +10% Default`: Tính tức thì xếp hạng IMO CII (`A` đến `E`) và nghĩa vụ thuế EU CBAM 2026.
   - `Markowitz Risk Aversion (1 – 12)`: Quan sát phép chiếu simplex giới hạn (T-Bill cap `<= 15.0%`), tỷ số Sharpe và độ giãn spread L3 HFT.
3. **Chia sẻ & Chuyển tiếp sâu (`?cascade=`):** Nhấn `Share ?cascade=` để sao chép đường link mang trọn trạng thái tham số, hoặc click liên kết `Handoff ->` trên từng thẻ miền để nhảy thẳng sang bản sao số 3D chuyên biệt tương ứng.

---

## 5. Phòng Lab Mô Phỏng Web Worker / Interactive Distributed Systems Lab

Tại phân khu **02 · Interactive Compute Lab (`#sec-lab`)**, toàn bộ toán học chạy trên một **Dedicated Web Worker** độc lập khỏi luồng giao diện chính:

1. **Tab `[01] Consistent Hashing Ring`:**
   - Click trực tiếp vào bất kỳ node shard `S01`–`S08` nào trên vòng tròn để giả lập chết shard (`DEAD`) hoặc hồi phục, hoặc nhấn **`Inject Dual-Shard Outage`**.
   - Quan sát các gói tin (màu cam khi tái định tuyến) tự động chuyển theo chiều kim đồng hồ qua 12 virtual ring tokens/shard với cam kết **`0% PACKET LOSS`**.
2. **Tab `[02] Raft Consensus Quorum`:**
   - Click vào node đang giữ vai trò **`LEADER`** (hoặc nhấn **`Assassinate Raft Leader`**) để quan sát vòng đếm election timeout, xung `REQUEST_VOTE` và bầu cử nhiệm kỳ (`TERM`) mới.
   - Thử tắt từ 3/5 node trở lên để kiểm chứng cơ chế an toàn nhất quán CP (`NO QUORUM (<3/5) · CP HALTED`).
3. **Tab `[03] HNSW 384-d Vector Graph`:**
   - Click vào bất kỳ tọa độ nào trên mặt phẳng ngữ nghĩa để phóng vector truy vấn `QUERY_VEC[384d]` và quan sát đường duyệt tham lam đa tầng `Layer-2 -> Layer-1 -> Layer-0` tìm Top 3 Runbook gần nhất.
   - Nhấn nút chạy **Hardware Micro-Benchmark** ở cột phải để đo trực tiếp số phép tính dot-product, consistent-hash lookup và CAS transitions/giây trên máy của bạn.

---

## 6. AI Digital Twin, Inspector 2026 APIs & Trình Đọc Tài Liệu / AI Twin, Hardware Inspector & Docs Dossier

- **AI Digital Twin & Arch Matcher (`/`):** Tab *Digital Twin* trả lời câu hỏi về kinh nghiệm thực chiến (Con Cung 5,000+ RPS, MCP/A2A, tỷ giá B2B, dự án live). Tab *Architecture Matcher* cung cấp 4 nút Quick-Brief mẫu hoặc nhận JD/yêu cầu của bạn để xếp hạng **Top 5 hệ thống live phù hợp nhất**, chấm điểm Fit Score và tải về tệp Markdown Proposal.
- **GPU / 2026 APIs Inspector:** Click nút `GPU / 2026 APIs` trên Header để mở Native HTML Popover kiểm tra 11 API trình duyệt hiện đại, bật/tắt tùy chọn trường hạt WebGPU WGSL (32K hạt) hoặc dòng chảy Navier-Stokes FBO, tùy biến màu điểm nhấn (EyeDropper / swatch) và theo dõi phổ FFT âm thanh không gian.
- **Wave 18 Docs Reader (`Docs` / `Tài Liệu`):** Chuyển qua 4 tab `01 Tổng Quan`, `02 Hướng Dẫn`, `03 Công Nghệ`, `04 Kỹ Năng`, dùng thanh nhảy mục nhanh (*Quick Section Jump*) để đi tới từng phần hoặc nhấn **`Copy Markdown`** để sao chép nguyên văn tài liệu gốc.
