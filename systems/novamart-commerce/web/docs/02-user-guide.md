# 02 — Hướng Dẫn Sử Dụng / Interactive User Guide

> Hướng dẫn từng bước khai thác trọn vẹn 6 phân hệ của **NovaMart Live v4.0 Enterprise**: Đăng nhập đa vai trò, Sân khấu MC 3D Live Studio, Phòng xoay 3D 360°, Thanh toán kiểm định VAT/Luhn/VietQR, Săn Flash Sale 409 thời gian thực và Trọng Tài Tranh Chấp Escrow 7 trạng thái.

---

## 1. Đăng Nhập, Đăng Ký & Chuyển Đổi 3 Vai Trò / Auth & Role Mode Switching

Thanh tiện ích trên cùng (`nm-utility-bar`) cho phép chuyển đổi tức thì giữa 3 góc nhìn hệ thống mà không cần tải lại trang:

1. **Chuyển chế độ tài khoản (Mode Switcher):**
   - **Người Mua Hàng (`Buyer Mode`):** Giao diện màu San Hô (`#EE4D2D`), mở toàn bộ sàn mua sắm, Live Studio, giỏ hàng và mở tranh chấp.
   - **Người Bán Hàng (`Seller Mode`):** Giao diện tự đổi sang Xanh Ngọc (`#059669`) và chuyển thẳng vào `Kênh Người Bán (6 Shop)` để xử lý đơn con, đăng bán SKU mới và nhập kho Flash Sale.
   - **Trọng Tài Tranh Chấp (`Arbiter Mode`):** Giao diện chuyển sang Chàm (`#4F46E5`) và mở `Trung Tâm Tranh Chấp & Escrow` với quyền ban hành phán quyết cuối cùng.
2. **Cổng Đăng Nhập / Đăng Ký (`AuthModal`):**
   - Bấm vào tên tài khoản ở góc phải trên cùng (hoặc `Đăng xuất` rồi bấm `Đăng Nhập / Đăng Ký Tài Khoản`).
   - **Đăng nhập nhanh 1 chạm (3 tài khoản thực chiến):**
     - `buyer@novamart.vn` (`NovaMart@2026`) — Thành Viên Kim Cương, Ví NovaPay `12.500.000₫`, `65.000 NovaXu`, 2 địa chỉ đã lưu.
     - `seller@novaaudio.vn` (`Seller@2026`) — Chủ Gian Hàng Mall, Ví `48.200.000₫`.
     - `arbiter@novamart.vn` (`Arbiter@2026`) — Trọng Tài Escrow Sàn.
   - **Đăng ký tài khoản mới:** Chuyển tab `Đăng Ký Mới`, chọn loại tài khoản `Người Mua` hoặc `Chủ Gian Hàng`, nhập Họ tên (`>= 3` ký tự), Email duy nhất, SĐT Việt Nam (`03/05/07/08/09` + 8 số) và Mật khẩu (`>= 6` ký tự). Tài khoản mới được tặng sẵn `6.000.000₫` Ví Demo và `50.000 NovaXu`.
3. **Chuyển đổi Ngôn ngữ & Tiền tệ:** Dùng 2 nút `VI / EN` và `VND / USD` (tỷ giá quy đổi `25,200 VND/USD`) trên thanh Header chính.

---

## 2. Sàn Mua Sắm Mall, Sân Khấu 3D Hero & Flash Sale Real-Time (`mall` tab)

### A. Tương Tác Sân Khấu 3D PBR Hero (`ProductStage3D`)
- **Xoay 360 độ:** Nhấn giữ chuột trái (hoặc chạm tay) và kéo trực tiếp trên sân khấu 3D để thay đổi góc ngang (`yaw`) và độ cao (`pitch`). Thả tay ra để sản phẩm tự quay trình diễn mượt mà.
- **Đổi ánh sáng Studio:** Chọn 1 trong 3 chế độ `Sáng` (`daylight`), `Ấm` (`golden`), hoặc `Live` (`neon-live`).
- **Tách Lớp Linh Kiện (`Tách Lớp 3D / Explode 3D`):** Bấm nút ở góc trên phải sân khấu để tách rời từng thành phần 3D theo vector nội suy mượt (ví dụ: tách đế PEBAX + tấm sợi Carbon của giày `AeroStride`, tách tay pha gỗ óc chó + đồng hồ `9 BAR` của máy `Barista Pro`).
- **Đổi sản phẩm & Phối màu:** Chọn nhanh 6 mẫu flagship ở dải thumbnail bên dưới sân khấu và bấm các chấm màu (`swatches`) để nhuộm vật liệu PBR ngay lập tức.

### B. Săn Flash Sale Real-Time & Luồng Đua HTTP 200 / 409
- **Điều khiển tốc độ cạnh tranh:** Bấm 3 nút `Tĩnh` (`off`), `Live` (`normal` — 4.8s/nhịp), hoặc `Đỉnh 5K` (`peak` — 2.4s/nhịp) ở góc phải thẻ `FLASH SALE REAL-TIME`.
- **Theo dõi Race Ticker:** Dải nhật ký trực tiếp hiển thị các giao dịch khóa suất thành công (`200`, tăng `RowVersion v#`) và các lượt `bot.spam***` gửi trùng `Idempotency-Key` bị chặn ngay bằng `409 DUPLICATE_KEY`.
- **Giữ Suất (Optimistic Hold Token):** Bấm `Giữ Suất / Hold` trên deal còn hàng để nhận mã giữ chỗ `HOLD-XXXX-V#` có hiệu lực `05:00` trong giỏ hàng. Khi suất về `0`, hệ thống khóa nút và báo `CHÁY HÀNG (409)`.
- **Tìm kiếm & Lọc thông minh:** Nhập từ khóa không dấu (ví dụ `tai nghe`, `giay`, `espresso`), lọc theo 6 danh mục, tick `NovaMall` / `Flash Sale` / `Freeship Xtra` và sắp xếp theo 5 tiêu chí.

---

## 3. Phòng Phát Sóng 3D MC Bảo Trâm (`live` tab — TikTok Live Studio)

Chuyển sang tab **`Live & Video (MC 3D)`** để trải nghiệm phòng phát sóng thương mại điện tử 9:16 tích hợp WebGL2 thực:

1. **Điều khiển góc máy & Bàn Live 3D (`LiveHostStage3D`):**
   - Quan sát **MC Bảo Trâm** giới thiệu trực tiếp sản phẩm đang ghim với cử chỉ tay, nhịp nói, chớp mắt tự nhiên và phụ đề chào bán (`MC LIVE`).
   - Chuyển nhanh **3 góc camera mượt (Lerp):**
     - `MC + SP` (`host-wide`): Toàn cảnh MC Bảo Trâm và sản phẩm xoay trên bàn đá marble.
     - `Cận 3D` (`product-closeup`): Phóng cận vào mẫu 3D trên bệ xoay đèn neon.
     - `Studio` (`studio-angle`): Góc nghiêng toàn cảnh trường quay với ring light, kệ hàng và micro condenser.
   - Kéo chuột ngang trên khung video để xoay góc nhìn camera (`orbitYawOffset` từ `-0.55` đến `+0.55` rad).
   - Bấm các chấm phối màu ở góc dưới khung Live để đổi màu mẫu 3D ngay trên sóng.
2. **Giỏ Hàng Vàng (`Golden Bag`) & Mã LIVE -250K:**
   - Cột phải liệt kê 6 deal đang ghim Live. Bấm vào bất kỳ dòng nào để MC Bảo Trâm lập tức đổi mẫu 3D trên bàn Live và cập nhật lời dẫn pitch tương ứng.
   - Bấm `Lưu Mã -250K` (`NOVA-LIVE-250K`) ở cột giữa để xếp tầng cùng Voucher Shop và Freeship 50K.
   - Nhắn tin trực tiếp vào khung `Bình Luận Trực Tiếp Với MC Bảo Trâm` — hệ thống tự động phản hồi tức thì với số suất tồn kho thực còn lại của sản phẩm đang trình chiếu.
   - Bấm `Chốt Đơn Ngay / Buy Live` để giữ suất và mở thẳng ngăn thanh toán.

---

## 4. Giỏ Hàng Đa Gian Hàng & Thanh Toán Kiểm Định (`CartCheckoutModal`)

Bấm nút **`Giỏ Hàng`** trên góc phải Header (hoặc `Mua Ngay`) để mở ngăn thanh toán 2 bước:

### Bước 1 — Xếp Tầng 3 Lớp Voucher + NovaXu
- Các sản phẩm tự động gom nhóm theo từng Shop (`NovaAudio Flagship Mall`, `AeroStride Official Store`...).
- Chọn **Tầng 1 (Voucher Shop)** riêng cho từng gian hàng, **Tầng 2 (Voucher Sàn NovaMart)**, **Tầng 3 (Mã Freeship Xtra)** và bật **NovaXu** (giảm tối đa `20%` giá trị hàng hóa còn lại, `1 Xu = 1 VND`).
- Nếu đã khóa suất Flash Sale, thanh vàng trên đầu ngăn hiển thị mã `HOLD-...` cùng số `RowVersion`.

### Bước 2 — Thông Tin Cá Nhân, Hóa Đơn VAT & 4 Cổng Thanh Toán Escrow
1. **Thông tin giao nhận (bắt buộc qua kiểm định):**
   - Chọn nhanh địa chỉ đã lưu hoặc nhập tay: **Họ tên** (`>= 3` ký tự), **SĐT Việt Nam** (`03/05/07/08/09` + 8 số hoặc `+84...`), **Email nhận hóa đơn**, **Tỉnh/Thành phố -> Quận/Huyện** liên động (`TP. Hồ Chí Minh`, `Hà Nội`, `Đà Nẵng`, `Cần Thơ`), **Số nhà & tên đường** (`>= 5` ký tự).
   - Chọn tốc độ vận chuyển: `Hỏa Tốc 2H (+25K)`, `Nhanh Chuẩn (0đ)`, hoặc `Tiết Kiệm (-8K)`.
2. **Hóa Đơn Điện Tử VAT Doanh Nghiệp (tùy chọn):** Tick checkbox để mở ô `Tên công ty` và `Mã số thuế` (kiểm định chuẩn `10 chữ số` hoặc `10-3 số` như `0316889921`).
3. **Chọn 1 trong 4 phương thức thanh toán được Ký Quỹ Escrow bảo vệ 100%:**
   - **VietQR 24/7:** Tự sinh ma trận QR 21x21 xác định và chuỗi chuẩn **EMVCo/NAPAS247 CRC16-CCITT** (Vietcombank `970436` / `1029876543`) kèm nút sao chép chuỗi.
   - **Ví NovaPay:** Kiểm tra số dư khả dụng >= tổng thanh toán, trừ tiền vào Ký Quỹ Sàn khi đặt hàng.
   - **Visa / MC (`CARD`):** Kiểm định số thẻ theo thuật toán **Luhn modulo-10**, định dạng `MM/YY`, mã `CVV` 3-4 số và tên chủ thẻ. Có sẵn nút `Điền thẻ test chuẩn Luhn` (`4532 0151 1283 0366`) để thử nghiệm nhanh.
   - **COD:** Thanh toán khi nhận hàng.
4. Bấm **`Xác Nhận Đặt Hàng & Ký Quỹ An Toàn`**: Đơn hàng tự động tách thành `N` đơn con (`NM261206xxxx-S1`, `-S2`...) với mã vận đơn riêng (`NVXVN...`) và mở ngay `Đơn Hàng & Bảo Vệ Ký Quỹ` (`OrdersModal`).

---

## 5. Trung Tâm Tranh Chấp & Trọng Tài Escrow 7 Trạng Thái (`disputes` tab)

Mở tab **`Tranh Chấp & Escrow`** và dùng bộ chuyển 3 góc nhìn ở góc phải trên cùng (`Góc Người Mua` / `Góc Chủ Shop` / `Góc Trọng Tài Sàn`) để trải nghiệm trọn vẹn quy trình:

1. **Góc Người Mua (`Buyer View`) — Mở Khiếu Nại:**
   - Chọn một đơn con đang ở trạng thái `HELD_IN_ESCROW`.
   - Chọn lý do (`Hàng lỗi/móp vỡ`, `Giao sai màu/size`, `Không đúng mẫu 3D/Live`, `Chưa nhận hàng`), kéo thanh mức hoàn tiền (`20% - 100%`), nhập mã bằng chứng và tick các bằng chứng kèm theo:
     - `Video mở hộp liền mạch` (`+45 điểm bằng chứng`).
     - `Sai lệch cân nặng ĐVVC` (`+35 điểm bằng chứng`).
   - Bấm **`Gửi Khiếu Nại & Đóng Băng Ký Quỹ`** -> trạng thái chuyển sang `DISPUTE_OPENED` (SLA 48H).
2. **Góc Chủ Shop (`Seller View`) — Phản Hồi Trong 48H:**
   - Chuyển sang `Góc Chủ Shop`. Với hồ sơ `DISPUTE_OPENED`, Shop có 3 lựa chọn:
     - `Chấp Nhận Hoàn 100%` -> kết thúc ngay (`REFUNDED_FULL`), hoàn toàn bộ tiền vào Ví NovaPay người mua.
     - `Đề Xuất Hoàn X%` (`10% - 90%`) -> chuyển sang `SELLER_RESPONDED` chờ người mua duyệt hòa giải.
     - `Kháng Nghị · Đẩy Trọng Tài Sàn` (có thể tick đính kèm `CCTV đóng gói nguyên seal +45 điểm`) -> chuyển sang `ESCALATED_ARBITER`.
3. **Hòa Giải Người Mua (khi `SELLER_RESPONDED`):** Quay lại `Góc Người Mua` để bấm `Đồng Ý Nhận Hoàn Một Phần` (`REFUNDED_PARTIAL`) hoặc `Từ Chối · Yêu Cầu Trọng Tài Phán Quyết`.
4. **Góc Trọng Tài Sàn (`Arbiter View`) — Phán Quyết Minh Bạch:**
   - Xem Ma Trận Điểm Bằng Chứng (`Buyer Score` vs `Seller Score`) hiển thị công khai trên từng thẻ hồ sơ.
   - Bấm **`Ban Hành Phán Quyết & Chuyển Tiền Escrow Ngay`**:
     - Chênh lệch `>= 20 điểm` nghiêng về Người Mua -> `REFUNDED_FULL` (hoàn 100% về Ví NovaPay).
     - Chênh lệch `>= 20 điểm` nghiêng về Shop -> `RELEASED_TO_SELLER` (giải ngân 100% cho Shop).
     - Chênh lệch `< 20 điểm` -> `REFUNDED_PARTIAL` (chia sẻ rủi ro 50/50, bảo toàn tuyệt đối tổng tiền Escrow).
   - Mọi bước đều ghi vào **Nhật Ký Kiểm Toán Tranh Chấp (`Audit Trail`)** bất biến.

---

## 6. Kênh Người Bán (`seller` tab) & Phòng Lab 5K RPS (`concurrency` tab)

- **Kênh Người Bán (`Seller Center`):** Chuyển đổi giữa 6 gian hàng, theo dõi doanh thu đã giải ngân vs tiền đang ký quỹ Escrow, bấm nút đẩy tiến độ đơn con từ `B0` -> `B4` (đồng bộ trực tiếp sang `OrdersModal` của Người Mua), điền form **Đăng Bán Sản Phẩm Mới** (chọn ngành hàng, mẫu 3D, giá bán, tồn kho — sản phẩm xuất hiện ngay trên Sàn và Giỏ Vàng Live), hoặc bấm `+25 Kho` / `+30 Flash Sale` để tăng tồn kho và `RowVersion`.
- **Phòng Lab Flash Sale 5K RPS (`5K RPS Lab`):** Kéo 3 thanh trượt **Suất Flash Sale (`5-100`)**, **Lượt Tranh Mua Đồng Thời (`50-1,500`)** và **Tỷ Lệ Spam/Double-Submit (`0%-60%`)** để quan sát trực quan chứng minh toán học `ZERO OVERSELL VERIFIED`, thông lượng `> 5,000 RPS`, độ trễ `p50/p99` và bảng nhật ký `200 OK` vs `409 CONFLICT`.
