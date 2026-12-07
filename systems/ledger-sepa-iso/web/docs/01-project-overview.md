# 01 · Tổng Quan Dự Án / Project Overview — Ledger SEPA ISO v3.0

> **Hệ thống thanh toán liên ngân hàng SEPA Instant (<10s), Sàng lọc Đồ thị AML 3D & Bộ giải Bù trừ Thanh khoản Đa phương TARGET2/TIPS**
> **European Interbank SEPA Instant (<10s SCT Inst) Clearing, 3D AML Graph Screening & TARGET2/TIPS Multilateral Liquidity Netting Workbench**

---

## 1. Bài Toán Thực Tế Ngành Ngân Hàng Châu Âu / Real-World European Banking Problem

### Tiếng Việt
Theo quy định **EU Instant Payments Regulation (Regulation (EU) 2024/886)** và bộ quy tắc **EPC SEPA Instant Credit Transfer (SCT Inst 2025)**, các ngân hàng và nhà cung cấp dịch vụ thanh toán (PSP) trong khu vực đồng Euro bắt buộc phải vận hành thanh toán tức thời **24/7/365** qua hạ tầng **Eurosystem TARGET Instant Payment Settlement (TIPS)** với hai giới hạn cứng:

- **Thời hạn quyết toán tối đa (Hard EPC Timeout)**: **10.000 ms (10 giây)** từ lúc khởi tạo điện `pacs.008` cho tới khi ghi có tài khoản thụ hưởng và phản hồi biên lai `pacs.002.001.10`, trong khi SLA vận hành nội bộ tại Frankfurt hướng tới **< 1.800 ms**.
- **Trần giá trị mỗi giao dịch (SCT Inst Ceiling)**: **EUR 100.000,00** trên một chỉ thị thanh toán đơn lẻ bằng đồng `EUR`.

Hai áp lực kiến trúc đối nghịch phát sinh đồng thời trong vận hành thực tế:

1. **Áp lực vốn dự trữ thanh khoản trong ngày (Intraday RTGS Liquidity Lock-up)**: Thanh toán gộp theo thời gian thực (Gross RTGS) triệt tiêu rủi ro tín dụng quyết toán nhưng buộc các ngân hàng cấp 1 (Deutsche Bank, BNP Paribas, ING, Santander, Intesa Sanpaolo, UniCredit...) phải ký quỹ hàng trăm triệu EUR thanh khoản dự phòng (ví dụ: **EUR 400,00M** thanh khoản gộp chỉ trong một phiên cao điểm sáng tại Frankfurt).
2. **Áp lực tuân thủ AML/Cấm vận dưới ngưỡng 10 giây (Sub-10s Irrevocability Risk)**: Vì quyết toán TIPS là không thể hủy ngang (irrevocable), hệ thống phải hoàn tất kiểm tra cấu trúc **ISO 13616 IBAN Mod-97**, **ISO 9362 BIC**, đối chiếu mờ danh sách cấm vận **OFAC SDN / EU CFSP**, phát hiện **vòng xoay tài khoản vỏ bọc 3–5 bước (multi-hop shell layering)** và **cụm chia nhỏ giao dịch dưới EUR 10.000 (smurfing/structuring)** ngay trong đường nóng thanh toán trước khi tiền rời lõi RTGS.

### English
Under the **EU Instant Payments Regulation (Regulation (EU) 2024/886)** and the **European Payments Council (EPC) SCT Inst 2025 Rulebook**, Eurozone payment service providers must settle real-time euro transfers **24/7/365** over Eurosystem **TIPS** within a strict **10,000 ms (10s)** hard timeout (targeting **< 1,800 ms** median finality) and a **EUR 100,000.00** single-transfer scheme limit.

Production clearing hubs face two simultaneous architectural tensions:

1. **Intraday Reserve Capital Lock-up**: Gross RTGS removes settlement credit risk but forces Tier-1 banks to prefund massive central bank liquidity balances (`EUR 400.00M` gross obligation volume in the Frankfurt Morning Peak batch alone).
2. **Compressed Pre-Settlement Compliance Window**: Because TIPS settlement finality (`pacs.002` `ACSC`) is irrevocable within seconds, IBAN Mod-97 validation, BIC resolution, fuzzy OFAC/EU sanctions matching, multi-hop shell layering ring isolation, and `< EUR 10,000` smurfing detection must execute deterministically inside the real-time clearing path.

---

## 2. Mục Tiêu Hệ Thống & Thiết Kế Song Sinh Số / System Goals & 1:1 Digital Twin Design

**Ledger SEPA ISO v3.0** được xây dựng dưới dạng **monorepo song sinh số 1:1 (Cross-Language Digital Twin)**:

- **Lõi Backend `.NET 10 Minimal API`** (`services/sepa-clearing-dotnet`): Cung cấp 5 REST endpoint chuẩn OpenAPI 3.1.0 (`/api/v1/health`, `/api/v1/clear-payment`, `/api/v1/screen-aml`, `/api/v1/net-liquidity`, `/api/v1/export-pacs008`) với số học tiền tệ `decimal`, bộ tạo XML DOM `System.Xml.Linq.XDocument`, mã băm `SHA-256` và bộ kiểm thử `xUnit` (tích hợp `WebApplicationFactory`).
- **Bản sao Tương tác Web (`React 19 + TypeScript 5.8 + Three.js 0.174`)** (`web/`): Tái hiện chính xác 1:1 toàn bộ thuật toán thanh toán, sàng lọc AML, bù trừ đa phương và xuất XML ISO 20022 ngay trên trình duyệt để vận hành độc lập trên GitHub Pages, đồng thời tương thích gọi trực tiếp API cục bộ tại `http://localhost:5056`.
- **Đối chứng Song ngữ Toán học (Golden Vector Parity)**: Cả C# `.NET 10` và TypeScript đều kiểm định trên cùng một bộ chuẩn vàng `tests/golden_vectors.json`, đảm bảo độ sai lệch `0.00 EUR` và mã trạng thái ISO 20022 trùng khớp 100%.
- **Ngôn ngữ thiết kế Frankfurt Euro Ivory Daylight**: Bảng màu giấy ngân hàng châu Âu (`#F4F7FB` / `#FAF9F6`), Xanh Hoàng gia ECB (`#1D4ED8` / `#1E3A8A`), Ngọc lục bảo Quyết toán (`#047857`), Vàng Bù trừ (`#B45309`) và Đỏ Thẫm Cách ly AML (`#DC2626`), hỗ trợ chuyển đổi **Daylight D65 / Night Audit 21:00** và song ngữ **EN / VI** hoàn chỉnh.

---

## 3. Sáu Năng Lực Kỹ Thuật Cốt Lõi / Six Flagship Capabilities

| # | Phân Hệ / Subsystem | Tiêu Chuẩn & Thuật Toán / Standards & Algorithms | Đầu Ra Chính / Key Output |
| :--- | :--- | :--- | :--- |
| 01 | **IBAN & BIC Verifier** | ISO 13616 Streaming Mod-97-10 (12 quốc gia Eurozone: `DE, FR, NL, ES, IT, BE, AT, IE, LU, FI, PT, GR`), ISO 9362 BIC8/BIC11 | Kiểm định `mod 97 === 1`, sinh mã kiểm soát `98 - rem`, mã lỗi `AC01` / `RC01` |
| 02 | **SCT Inst `<10s` Pipeline** | Luồng quyết toán 5 chặng (`Originator PSP -> pacs.008 Parse -> Sanctions/Graph -> TIPS RTGS -> Beneficiary Credit`) | Biên lai `pacs.002.001.10` (`ACSC` / `RJCT`) kèm 8 mã lý do chuẩn (`AC01, RC01, AC03, AM02, AM04, AM09, RR04, TM01`) |
| 03 | **Real-Time AML & Sanctions** | So khớp mờ tổng hợp (`55% Jaro-Winkler + 45% Levenshtein`, bóc tách hậu tố pháp lý), DFS chu trình 3–5 bước (`retention >= 72%`), cụm chia nhỏ `< EUR 10.000` | Điểm rủi ro `0–100`, phân tầng `CLEAR / REVIEW / HIGH_RISK / QUARANTINED`, mã cách ly `RR04` |
| 04 | **Multilateral Netting Solver** | Ma trận nghĩa vụ có hướng so sánh đồng thời Gross RTGS vs Bilateral vs Multilateral TIPS + tách chu trình 2–3 ngân hàng | Giảm **62%–78%** thanh khoản (đạt chuẩn **-76,3%** trên lô Frankfurt Peak), chứng minh tổng ròng `Sum Ni = 0.00 EUR` |
| 05 | **ISO 20022 XML Exporter** | Lược đồ `pacs.008.001.08` (`FIToFICstmrCdtTrf`) & `camt.053.001.08` (`BkToCstmrStmt`), `LclInstrm=INST`, `ChrgBr=SLEV` | Tài liệu XML UTF-8 mã hóa ký tự an toàn, cân đối `CtrlSum`, số dư `OPBD`/`CLBD`, chữ ký băm 64-hex |
| 06 | **3D Frankfurt Clearing Stage** | Three.js WebGL2, 6 GLSL shader tùy biến, Procedural PBR & PMREM IBL, bộ đạo diễn 4 pha Living World | Trực quan hóa thời gian thực hành lang 2x5 ngân hàng, lõi ECB TIPS, trục vàng bù trừ và buồng laser AML |

---

## 4. Hệ Sinh Thái Thực Thể Sống 3D / Living World 3D Actors

Sân khấu 3D (`src/graphics/frankfurtSepaScene.ts` và `src/graphics/livingClearingActors.ts`) không chỉ là mô hình tĩnh mà là một **thế giới vận hành sống (Living World)** được điều phối liên tục theo 4 pha bởi `ClearingActivityDirector`:

1. **Đại Lộ 2x5 Ngân Hàng Châu Âu (2x5 Euro-Corridor Bank Promenade)**:
   - **Cánh Bắc (North Wing)**: `DE` Deutsche Bank (Frankfurt), `FR` BNP Paribas (Paris), `NL` ING Bank (Amsterdam), `ES` Banco Santander (Madrid), `IT` Intesa Sanpaolo (Milan).
   - **Cánh Nam (South Wing)**: `BE` KBC Bank (Brussels), `AT` UniCredit Bank Austria (Vienna), `IE` Allied Irish Banks (Dublin), `PT` Caixa Geral de Depositos (Lisbon), `FI` Nordea Bank (Helsinki).
   - Toàn bộ 10 tòa tháp kính Low-E và bệ đá vôi Jura được gom vẽ bằng `InstancedMesh` với biển hiệu ngân hàng sắc nét và hỗ trợ nhấp chọn 3D (raycast).
2. **Hầm Lõi Crystalline ECB TIPS RTGS Vault & Vương Miện Quyết Toán Ngọc Lục Bảo**:
   - Lõi trục quay `LatheGeometry` mạ cobalt, 3 vòng gimbal quyết toán xoay đa trục, 12 cột dự trữ `InstancedMesh`, vỏ kính cắt mặt `SectionCutawayGLSL` cho phép mổ xẻ cấu trúc nội thất và **Emerald Instant Finality Seal Crown** (vòng xoay 12 khối bát diện phát xung ánh sáng cộng dồn khi khóa quyết toán `ACSC`).
3. **Lăng Kính Quang Học Quét Đồ Thị AML & Bệ Tuân Thủ ISO 20022 (Rotating Optical AML Graph-Scanner Prism & TARGET2 Console)**:
   - Bệ đá travertine bát giác mạ đồng sâm-panh đặt cạnh bàn điều khiển TARGET2 nâng đỡ tháp lăng kính sapphire cắt giác treo trong vòng gimbal đồng hai trục, đi kèm 2 vòng vernier xoay ngược chiều (`16` vạch chia đồng `InstancedMesh`) và chùm tia laser chuẩn trực xanh cobalt/ngọc lục bảo quét từng gói tin `pacs.008` — lập tức phóng chùm tia khóa liên động hổ phách–đỏ thẫm sang Cổng Khiên AML khi phát hiện bất thường cấm vận `RR04`.
   - Màn hình cảm ứng nghiêng của bàn TARGET2 chuyển đổi tức thì giữa 4 `CanvasTexture` dựng sẵn (`INGEST`, `NETTING`, `AML_HOLD`, `FINALITY`) với **0 lần vẽ lại mỗi khung hình**.
4. **Hệ Thống Tàu Ray Con Thoi Thanh Khoản Euro Tự Động (Automated High-Speed Euro Clearing Rail-Shuttles)**:
   - 4 tàu con thoi khí nén vỏ sứ ngà–đồng thau sâm-panh lướt tốc độ cao dọc tuyến đường ray nâng cấp Eurosystem nối trực tiếp 10 ngân hàng thương mại với vòng quyết toán trung tâm TARGET2/TIPS, nhấp nháy vạch chỉ báo ngọc lục bảo/vàng khi giao dịch RTGS hoàn tất `< 10s`, đồng bộ với 10 tàu con thoi `pacs.008` trên các vòm thanh toán liên ngân hàng.
5. **Máy Ép Bù Trừ Đa Phương Cơ Khí & Bộ Thoát Cân Bằng Thanh Khoản (Mechanical Bilateral-to-Multilateral Netting Press & Escapement)**:
   - Khung cầu ép đồng–thép đặt trên trục thanh khoản trung tâm với ngàm ép thủy lực đồng bộ, **8 bánh răng giảm tốc đồng có răng xoay ngược chiều (`InstancedMesh`)**, 3 vòng nén thanh khoản phát sáng ngọc lục bảo/vàng và cân thoát cân bằng `Sum Ni = 0.00 EUR` hạ ngàm nén nghĩa vụ gộp song phương xuống còn dòng quyết toán ròng đa phương (`-76,3%`).
6. **Cổng Khiên Tuân Thủ AML/OFAC & Buồng Laser Cách Ly `RR04` (Sanctions Shield Gate & AML Quarantine Cage)**:
   - Khung đá travertine–đồng thau kết hợp hai vòng định vị hổ phách–đỏ thẫm xoay ngược chiều, tiếp nhận trực tiếp chùm tia khóa từ Lăng Kính AML, quét laser và giữ chặt con thoi giao dịch vi phạm rung lắc giữa vòm cổng trước khi cô lập về buồng `RR04 · AML CAGE`.

---

## 5. Giá Trị Kinh Doanh & Hiệu Quả Kỹ Thuật / Business & Engineering ROI

| Chỉ Số Đo Kiểm / Benchmark Metric | Kết Quả Thực Tế Trong Hệ Thống / Verified Result | Ý Nghĩa Kinh Doanh & Kỹ Thuật / Business & Engineering Impact |
| :--- | :--- | :--- |
| **Nén Thanh Khoản Đa Phương (Frankfurt Peak)** | Giảm từ **EUR 400,00M** gộp xuống **EUR 94,80M** ròng (giải phóng **EUR 305,20M**, tức **-76,3%**) | Giảm mạnh chi phí vốn dự trữ trong ngày tại ngân hàng trung ương mà vẫn giữ quyết toán tức thời |
| **Bất Biến Bảo Toàn Tổng Bằng 0** | Residual `Sum Ni = 0.00 EUR` (`abs < 1e-9` trong kiểm thử) | Đảm bảo toàn vẹn sổ cái kép tuyệt đối, không rò rỉ hay tạo tiền ảo trong bù trừ |
| **Độ Trễ Quyết Toán Đầu-Cuối** | Mục tiêu **< 1.800 ms** (điển hình ~1.100–1.250 ms ở tải `1.0x`), trần cứng **10.000 ms** | Tuân thủ chặt EU Regulation 2024/886 và phát hiện sớm nguy cơ quá hạn `TM01` ở tải `14.5x` |
| **Phát Hiện Rửa Tiền 4 Bước (Golden Vector)** | Chặn 100% 4 giao dịch (`EUR 187.500`, tỷ lệ giữ giá trị **95,42%**) với mã `RR04` | Ngăn chặn dòng tiền vỏ bọc xoay vòng trước khi quyết toán TIPS trở thành không thể hủy ngang |
| **Độ Tin Cậy Kiểm Thử Đa Ngôn Ngữ** | **73** test `.NET 10` xUnit + **69+** test Vitest + Playwright visual QA (`0` lỗi, `0px` tràn) | Loại bỏ sai lệch giữa tài liệu đặc tả, backend API và giao diện mô phỏng trực quan |
