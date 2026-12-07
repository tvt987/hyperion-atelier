# 01 — Tổng Quan Dự Án / Project Overview

## 1. Tóm Tắt Điều Hành / Executive Summary

**Aegis Zero-Trust IAM v3.0 (`aegis-zero-trust-iam`)** là hệ thống mô phỏng và kiểm định kiến trúc **Zero-Trust Identity & Access Management** cấp doanh nghiệp, kết hợp song song động cơ thực thi chính sách mã hóa viết bằng **.NET 10 Minimal API** (`services/iam-policy-dotnet`) và bản sao kỹ thuật số 3D tương tác viết bằng **React 19 + TypeScript + Three.js WebGL2** (`web/`).

**Aegis Zero-Trust IAM v3.0** pairs a `.NET 10` Minimal API cryptographic policy engine with a deterministic 1:1 browser Digital Twin styled in the **Swiss Alabaster, Honed Travertine & Brushed Brass Daylight** design system (`#F4F1EA` alabaster, `#1E3A8A` Cryptographic Navy, `#047857` Passkey Emerald, `#0D9488` SPIFFE Teal, `#9A742C` Brushed Brass, `#DC2626` Breach Crimson) with complete **Vietnamese / English (EN / VI)** bilingual parity.

---

## 2. Bài Toán Doanh Nghiệp Thực Tế / Real-World Domain Problem

Các kiến trúc mạng biên truyền thống (**Flat Perimeter VPN**) tồn tại ba lỗ hổng chí mạng trong hệ thống tài chính, ngân hàng và microservices quy mô lớn:

1. **Tin cậy phẳng Đông-Tây (Flat RFC1918 East-West Trust):** Khi một tài khoản nhà thầu (`user:dave`) hoặc kỹ sư bị chiếm đoạt qua proxy lừa đảo **Adversary-in-the-Middle (AiTM)** như Evilginx2, kẻ tấn công di chuyển ngang không giới hạn qua các cầu nối L4 (`L4-Flat-Bridge`) tới toàn bộ **22/22 tài sản hạ tầng** và **11/11 kho dữ liệu lõi (Crown Jewels)**.
2. **Bùng nổ vai trò & Khóa tĩnh dài hạn (Role Explosion & Static Keys):** Mô hình RBAC thô sinh ra quyền wildcard quá rộng, kết hợp với API key tĩnh có vòng đời **90 ngày (129,600 phút)** và xác thực MFA dễ bị lừa đảo (`SMS OTP` 18.5/100, `TOTP` 46.0/100), kéo dài thời gian ẩn náu (dwell time) trung bình lên **212 ngày (18,316,800 giây)**.
3. **Thiếu bằng chứng kiểm toán xác định (Non-Deterministic Auditability):** Doanh nghiệp tuân thủ PCI-DSS, SOC 2 và ISO 27001 cần chứng minh tường minh lý do từng quyết định `ALLOW` / `DENY`, bảo đảm tách biệt tuyệt đối khóa gốc HSM (`quorum_signer`) không bị thừa kế ngầm từ quan hệ `owner` hay `parent`.

Legacy perimeter VPNs collapse under AiTM credential phishing and static 90-day bearer keys. **Aegis Zero-Trust IAM** solves this by enforcing per-hop workload attestation (**SPIFFE/SPIRE 15-minute X.509 SVID mTLS**), **FIDO2/WebAuthn NIST SP 800-63B AAL3** hardware passkeys, **Google Zanzibar / OpenFGA ReBAC** tuple-graph evaluation with cycle guards, and strict **Explicit-Deny > ReBAC > Explicit-Allow > Default-Deny** policy precedence.

---

## 3. Cấu Trúc Tô-pô Pháo Đài 27 Nút / 27-Node Concentric Citadel Topology

Toàn bộ hạ tầng doanh nghiệp được mô hình hóa đồng nhất giữa `EnterpriseTopology.cs` (.NET 10) và `presets.ts` (TypeScript) trên **5 vòng đồng tâm**, **27 nút định danh**, **42 cạnh giao tiếp có hướng** (gồm 3 cầu nối phẳng `L4-Flat-Bridge`), và **29 bộ quan hệ Zanzibar mặc định (`DEFAULT_REBAC_TUPLES`)**:

| Vòng / Ring | Tầng Kiến Trúc / Tier | Số Lượng / Count | Các Định Danh Thực Tế / Concrete Node IDs | Vai Trò & Bảo Vệ / Role & Protection |
| :--- | :--- | :---: | :--- | :--- |
| Ring 0 (`r=9.25`) | Edge Identities | 5 | `user:dave`, `user:bob`, `user:carol`, `user:alice`, `workload:ci-runner` | Điểm xâm nhập mô phỏng (Contractor, Payments Eng, SOC, SRE, CI Runner) |
| Ring 1 (`r=6.85`) | Zero-Trust PEP Gateways | 4 | `gw:edge-envoy`, `gw:api-payments`, `gw:admin-bastion`, `gw:ci-relay` | Cổng thực thi chính sách biên (mTLS, FIDO2 step-up trên `admin-bastion`) |
| Ring 2 (`r=4.55`) | SPIFFE Microservices | 7 | `svc:customer-portal`, `svc:ledger-core`, `svc:fx-clearing`, `svc:card-tokenizer`, `svc:identity-broker`, `svc:audit-indexer`, `svc:deploy-controller` | Lưới dịch vụ gRPC/mTLS Đông-Tây với định danh `spiffe://aegis.corp/ns/*/sa/*` |
| Ring 3 (`r=2.38`) | Crown-Jewel Data Vaults | 8 | `vault:ledger-db`, `vault:pci-cards`, `vault:pii-directory`, `vault:audit-worm`, `vault:fx-settlement`, `vault:customer-kyc`, `vault:secret-kv`, `vault:billing-warehouse` | Kho dữ liệu lõi ($1.1M - $3.6M thiệt hại/kho nếu rò rỉ) |
| Ring 4 (`r=0.94`) | Central Citadel HSMs | 3 | `vault:kms-root-hsm`, `vault:spire-ca-root`, `vault:webauthn-hsm` | Khối mật mã gốc ($3.9M - $5.5M/HSM), bắt buộc `quorum_signer` + FIDO2 AAL3 |

- **Tổng tài sản hạ tầng (Infrastructure Assets, Ring >= 1):** `22` nút.
- **Tổng kho dữ liệu lõi (Crown Jewels, Ring 3 + Ring 4):** `11` nút.

---

## 4. Năm Năng Lực Cốt Lõi / Five Flagship Capabilities

### 4.1 Bộ Đánh Giá Đồ Thị Quyền Google Zanzibar / OpenFGA ReBAC
- Đánh giá `Check(subject, relation, object)` theo thứ tự viết lại xác định: **Direct Tuple -> Userset Reference (`group:payments-eng#member`) -> Computed Userset Hierarchy (`owner -> editor -> viewer`, `quorum_signer -> admin -> operator`) -> Tuple-to-Userset (TTU) qua quan hệ `parent`**.
- Cấm thừa kế ngầm quyền tối cao `quorum_signer` vào các HSM lõi (`vault:kms-root-hsm`, `vault:spire-ca-root`, `vault:webauthn-hsm`).
- Thực thi điều kiện mật mã thời gian thực (**Contextual Caveats**): `valid_spiffe_svid` (`mtlsVerified == true` và `svidTtlMinutes <= 60`) và `passkey_aal3` (`mtlsVerified == true` và `passkeyVerified == true`).
- **Bộ Chống Vòng Lặp Xác Định (Deterministic Cycle Guard):** Duy trì tập thăm theo nhánh `objectId#relation` với độ sâu giới hạn `maxDepth <= 32`, ngắt an toàn chu trình nhóm vòng lặp (`group:alpha#member <-> group:beta#member`), ghi nhận `cyclesBroken` và xuất chuỗi bằng chứng kiểm toán `ProofTrace`.

### 4.2 Ma Trận Ưu Tiên Chính Sách Explicit-Deny & Kiểm Định Chuỗi X.509 SVID
- Động cơ `PolicyPrecedenceEngine` (`policyPrecedenceTwin.ts`) áp dụng thứ tự ưu tiên tuyệt đối: **1. `EXPLICIT_DENY` -> 2. `REBAC_DENIED` -> 3. `EXPLICIT_ALLOW` (đạt đủ ràng buộc ABAC) -> 4. `DEFAULT_DENY` (Fail-Closed)**.
- Ví dụ thực tế: `DENY-CONTRACTOR-CROWN-VAULTS` chặn cứng `group:external-contractors` trên mọi tài nguyên `vault:*` ngay cả khi chủ thể đồng thời thuộc `group:payments-eng` và có phiếu ReBAC hợp lệ.
- Bộ kiểm định `verifySvidChain` xác thực định dạng SPIFFE SAN URI (`^spiffe://([a-z0-9.-]+)/ns/([a-z0-9-]+)/sa/([a-z0-9-]+)$`), miền tin cậy `aegis.corp`, danh sách thu hồi CRL/OCSP (`revokedSerials`), độ sâu chuỗi chứng chỉ `[2..4]`, ghim Root CA (`aegis-root-ca-p384`), cửa sổ hiệu lực thời gian, trần TTL và cờ tái cấp phát tại mốc 50% TTL (`needsRotation`).

### 4.3 Phân Tích Xoay Vòng SPIFFE SVID & Ma Trận Chống Lừa Đảo NIST SP 800-63B
- So sánh cửa sổ phơi bày chứng chỉ giữa **15m SPIFFE X.509 SVID** (xoay 96 lần/ngày, tái cấp tại 450s), **60m OIDC Token**, **24h Cloud IAM**, và **90d Static API Key** dưới mô hình xác suất khai thác hàm mũ với trung vị di chuyển ngang của kẻ tấn công là `45 phút` (`lambda = ln(2) / 45`).
- Bảng chuẩn **NIST SP 800-63B** lượng hóa khả năng chống lừa đảo và chống AiTM proxy cho 6 phương thức xác thực từ `SPIFFE X.509 SVID` (`99.7`) và `FIDO2 Hardware Passkey` (`99.4`, AAL3, ràng buộc TLS origin) xuống tới `SMS OTP` (`18.5`) và `Static 90d API Key` (`4.0`).

### 4.4 Phân Tích Bán Kính Tấn Công BFS (Attack-Graph Blast-Radius Analyzer)
- Chạy thuật toán **Breadth-First Search (BFS)** trên 42 cạnh có hướng để đối chiếu tức thì 3 kiến trúc: **Zero-Trust (SPIFFE + ReBAC)**, **Partial RBAC**, và **Flat Perimeter VPN**.
- Tính toán điểm rủi ro đồ thị có trọng số: `RiskScore = (0.45 * assetRatio + 0.55 * crownRatio) * 100` và tổng thiệt hại tài chính tránh được (`avoidedLossUsd`).

### 4.5 Xuất Chính Sách Thực Thi GitOps & Hồ Sơ Kiểm Toán A4 PDF
- Sinh đồng bộ 3 định dạng sẵn sàng triển khai sản xuất từ trạng thái trực tiếp của hệ thống: **OpenFGA 1.1 DSL (`aegis-zanzibar.fga`)**, **OPA Rego v1 (`aegis-zerotrust.rego`)**, và **SPIFFE/SPIRE Trust Bundle JSON (`spiffe-trust-bundle.json`)** (ECDSA P-384, `k8s_psat + tpm_devid`), kèm chế độ in hồ sơ kiểm toán A4 (`@media print`).

---

## 5. Thế Giới Phần Cứng Mật Mã Sống 3D / Living 3D Cryptographic Hardware Actors

Bên cạnh 27 khối trụ kính-titan và 16 vách ngăn chống di chuyển ngang (`InstancedMesh`), sân khấu 3D `CitadelStage3D` tích hợp dàn thiết bị mật mã & cơ khí bảo mật tương tác (`livingCitadelActors.ts`) chế tác bằng gốm alabaster, titan anot phay xước, obsidian mờ và đồng cổ do `CitadelActivityDirector` điều phối liên tục qua 4 pha nghiệp vụ:

- **Twin Automated Hex-Laser Gatekeeper Turrets & Optical SVID Verifier Gate (Cặp Tháp Laser Lục Giác & Cổng Quang Kiểm Định SVID):** Cụm đôi tháp kiểm định mTLS/SPIFFE có khớp xoay phương vị/góc ngẩng, mống mắt lục giác 6 cánh co giãn động, cặp vòng chuẩn trực quang học bằng đồng xoay ngược chiều, dải đèn LED chữ V và quạt tia laser lục lam/ngọc bích tự động bám theo con thoi định danh — lập tức khóa tia đỏ thẫm khi phát hiện tác nhân xâm nhập tại đài kiểm định tiền cảnh (`x=2.95, z=8.95`). Đi kèm màn hình `CanvasTexture` độ phân giải `512x320` cập nhật trực tiếp theo pha (`SVID`, `GATE`, `CAGE`, `SEAL`).
- **4 Autonomous SPIFFE SVID Key-Courier Shuttles (4 Con Thoi Chuyển Khóa SVID Tự Hành):** 4 khoang chuyển khóa gốm trắng-viền đồng vát cạnh trượt dọc tuyến quỹ đạo dẫn từ `r = 7.95` phát sáng qua 3 cổng xác thực mTLS, mang cụm vòng chứng chỉ X.509 xoay liên tục (tỏa sáng xanh ngọc bích khi hợp lệ, chuyển xung hổ phách trong nhịp xoay khóa TTL ngắn hạn rồi bật lại xanh ngọc bích sau khi tái cấp).
- **Drop-Down Magnetic Quarantine Vault Cage (Lồng Cách Ly Từ Tính Hạ Thả Tự Động):** Cụm vòng lục giác titan-đồng treo trên không phía trên bệ neo từ tính (`x=-1.85, z=9.25`) với 6 ngàm phát từ thò thụt và màn lưới trường năng lượng lục giác trong suốt; tự động hạ xuống và kẹp chặt nút workload bị xâm nhập trong pha `03 Quarantine Drop` (hoặc khi kích hoạt `Inject Stolen Credential`), phát vòng cung khóa đỏ thẫm-vàng đồng cho đến khi được giải tỏa.
- **3 Cổng Xác Thực mTLS Bằng Đồng-Ngọc Bích (mTLS Verification Archways):** Đặt dọc tuyến hành lang quỹ đạo `r = 7.95` (gồm cổng chính phía trước `z=+6.65` và 2 cổng Đông/Tây), phát xung xác thực khi 4 con thoi SVID lướt qua.
- **Ấn Vương Miện Zero-Trust (Emerald Verified Crown Seal):** Vòng ấn ngọc bích 6 đỉnh xoay phía trên lõi HSM trung tâm xác nhận trạng thái xoay khóa hoàn tất và bảo vệ toàn vẹn 11/11 kho lõi trong pha `04 Key Rotate & Seal`.

---

## 6. Giá Trị Kinh Doanh & Hiệu Quả Kỹ Thuật / Business & Engineering ROI

| Chỉ Số Đo Lường / Metric | Flat Perimeter VPN (Legacy) | Aegis Zero-Trust (SPIFFE + ReBAC) | Mức Cải Thiện / Delta |
| :--- | :---: | :---: | :---: |
| Tài sản hạ tầng bị lộ (`user:dave` bị phishing) | `22 / 22` tài sản (100%) | `2 / 22` tài sản (`gw:edge-envoy`, `svc:customer-portal`) | **-90.9% bán kính tấn công** |
| Kho dữ liệu lõi (Crown Jewels) bị xâm nhập (`user:dave`) | `11 / 11` kho lõi (100%) | `0 / 11` kho lõi (0%) | **-100.0% rủi ro kho lõi** |
| Kho dữ liệu lõi bị xâm nhập (Kỹ sư `user:bob`) | `11 / 11` kho lõi (100%) | `1 / 11` kho lõi được phép (`vault:ledger-db`) | **-90.9% phạm vi rò rỉ** |
| Cửa sổ phơi bày chứng chỉ (15m SVID vs 90d Static Key) | `129,600 phút` (90 ngày) | `15 phút` (tái cấp tại 7.5 phút) | **Thu hẹp 8,640x (-99.988%)** |
| Xác suất khai thác sau đánh cắp (median pivot 45m) | `100.0%` | `10.9%` (trước khi tính lớp chặn ReBAC) | **-89.1 điểm phần trăm** |
| Thời gian cô lập trung bình (Mean Containment Time) | `212 ngày` (`18,316,800s`) | `6.5 giây` (tự động thu hồi SVID) | **Nhanh hơn > 2.8 triệu lần** |
| Điểm chống lừa đảo (NIST SP 800-63B) | `18.5 / 100` (SMS OTP) | `99.4 / 100` (FIDO2 HW) / `99.7` (SPIFFE) | **Chặn 99.8% AiTM Proxy** |
| Độ tin cậy song song Backend / Frontend | Mô phỏng độc lập dễ lệch | 122 xUnit (.NET 10) + 114+ Vitest (shared golden vectors) | **100% đồng bộ xác định 1:1** |
