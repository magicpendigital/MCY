# Kế hoạch triển khai: giao diện (U) và SEO/trợ lý AI (S)

Ngày 23/12/2026 · **Đề xuất, chưa làm gì.** Dựa trên [UIUX-REPORT.vi.md](UIUX-REPORT.vi.md) và [SEO-AI-REPORT.vi.md](SEO-AI-REPORT.vi.md). Kế hoạch này không thay kế hoạch chủ tới M1; việc được duyệt phải vào `PLAN.md` và có tệp riêng trong `plans/active/`.

## 1. Nguyên tắc

1. **Không viết mã giao diện trước khi Owner duyệt bản vẽ** (cổng thiết kế). Lỗi hiển thị thuần CSS cũng cần ảnh trước và sau.
2. **Đóng băng tính năng tới M1:** đợt 0–2 chỉ sửa lỗi và làm việc đã quyết; việc mới ghi "cần ngoại lệ".
3. **iOS 15.0:** `npm run check:ios15` PASS trước mọi lần đẩy; không nới cổng.
4. **Tệp runtime bảo vệ không đụng**, trừ khi Owner yêu cầu rõ.
5. Mỗi việc một PR nhỏ, một người viết vào `src/Prototype.tsx` tại một thời điểm.
6. Chữ "đã chốt" và bản duyệt nội dung: chỉ Owner.

## 2. Lộ trình

Mốc theo `PLAN.md`: Closed testing đã mở 10/12 (khoảng 2 tester); RC2 (`versionCode` 11) dự kiến tới khoảng 12/1; từ 14/1 tới trước 3/2 (hoặc sau 15/2) là giai đoạn đủ 12 người × 14 ngày và nộp Production; M1 đầu–giữa 2/2027. Ngày trong bảng là đề xuất.

| Đợt | Thời gian | Nội dung | Cổng ra đợt |
|---|---|---|---|
| **0. Quyết và vẽ** | 24/12–29/12 | Owner trả lời mục 6; bản vẽ cho U1–U8 và ảnh xem trước; chốt chữ | Bản vẽ được duyệt |
| **1. Sửa và nối luồng** | 29/12–9/1 | U1–U9, S1–S2 | `verify` + 4 phần `runtime` xanh; `check:ios15` PASS; Owner xem Preview |
| **2. Vào RC2** | 9/1–13/1 | U10 kiểm máy thật; dựng RC2 (`versionCode` 11) | Danh sách thử máy đạt, gồm Back và chữ bị cắt |
| **3. Ra mắt** | 14/1–M1 | S3, T1–T2; S4–S6 nếu có ngoại lệ | Closed testing không phát sinh S0/S1 mới |
| **4. Sau M1** | Tháng 3–4/2027 | D1–D5, S7–S9; màn gập trước hạn 4/2027 | Theo từng kế hoạch |
| **5. Nền tảng** | Trước 8/2027 | targetSdk 37; dự án iOS với SDK 27 khi Owner mở | |

Nếu đợt 1 trễ, thứ tự giữ lại là: U1, U2, U3, U5, rồi mới tới phần còn lại.

## 3. Đội sub-agent

Người điều phối là phiên Claude chính: giao việc, giữ lịch, kiểm lại kết quả, gộp nhánh theo lệnh Owner. Không agent nào được tự duyệt việc của mình, tự ghi bản duyệt thay Owner, gộp `main`, deploy, áp migration hay tải Play.

| Vai | Model | Effort | Nhiệm vụ | Mục tiêu phải đạt | Được sửa |
|---|---|---|---|---|---|
| A1 Thiết kế | Sonnet 5.6 | high | Bản vẽ trên canvas cho mọi việc người dùng thấy; rà người dùng mục tiêu, hiệu năng, bảo mật | Mỗi việc U/S có bản vẽ ở 320 và 390 px trước khi giao mã | canvas, `plans/active/` |
| A2 Viết nội dung | Sonnet 5.6 | medium | Câu chữ app, trang công khai, hồ sơ cửa hàng | Đề xuất kèm bằng chứng cho từng khẳng định; 0 từ cấm | `content/public-pages/` (nháp), tài liệu |
| A3 Mã ứng dụng | Opus 5.6 | high | U1, U2, U4, U5, U7 (luồng ghi chép, đồng ý, Back, chữ đã quyết) | Test mới fail trước, pass sau; không đụng runtime bảo vệ | `src/` theo từng việc |
| A4 Mã giao diện nhỏ | Opus 5.6 | medium | U3, U6, U8, U9 | 0 chữ cắt hoặc đè ở 320/390/430 px; CSS có fallback iOS 15 | `src/*.css`, màn liên quan |
| A5 Mã web/SEO | Opus 5.6 | high | S1, S2, S4, S5, S7, S8 | Script chạy 2 lần ra tệp giống nhau; `dist` thường không có trang mới | `scripts/`, `public/`, `index.html`, `vercel.json` |
| A6 Phân tích số liệu | Opus 5.6 | high | Đọc số đo ẩn danh, Search Console; so trước/sau | Báo cáo mỗi 2 tuần, ghi rõ cỡ mẫu, không suy diễn | `docs/status/` |
| A7 Kiểm thử | Sonnet 5.6 | high | Viết kịch bản, chạy Playwright, chụp ảnh trước/sau, kiểm curl trang công khai | Mỗi việc có PASS/FAIL/CHƯA CHẠY kèm lệnh, nơi chạy, commit | `tests/`, `test-results/` |
| A8 Sửa lỗi | Sonnet 5.6 | medium (tăng high nếu lỗi tái diễn) | Sửa lỗi A7 và Closed testing báo | Mỗi lỗi có test giữ; tìm nguyên nhân, không nới test | theo lỗi |
| A9 Rà soát độc lập | Opus 5.6 | xhigh cho U2/U4/S4, còn lại high | Đọc diff không xem kết luận của người viết | 0 phát hiện đúng/sai nghiêm trọng còn mở khi gộp | chỉ đọc |

Model và effort theo yêu cầu: mã và phân tích phức tạp dùng Opus 5.6; ý tưởng, viết, kiểm thử, sửa lỗi dùng Sonnet 5.6. Chỉ chạy song song các việc khác vùng tệp; tối đa 3 agent viết mã cùng lúc.

## 4. Danh sách việc

Cỡ: S nhỏ, M vừa, L lớn (tương đối, chưa gồm thời gian chờ Owner). Rủi ro R0–R3 theo `mcy-change-review`.

### Luồng U: giao diện

| Mã | Việc | Tiêu chí nghiệm thu | Agent | Rủi ro | Cỡ | Phụ thuộc |
|---|---|---|---|---|---|---|
| U1 | Lưu cảm nhận của khách sau bài video vào nhật ký trên máy; sửa chữ màn sau phản hồi | Khách: xem bài → ghi → Hành trình có bản ghi, còn sau khi tải lại; tài khoản không đổi hành vi | A3 | R2 | M | Owner quyết 2 |
| U2 | Check-in: "Xem bài học" lưu rồi mới đi tiếp | Bản ghi có trong Hành trình; không lưu hai lần; chưa chọn gì thì không tạo bản ghi; có đồng ý mới đồng bộ | A3 | R2 | S | Owner quyết 1 |
| U3 | Sửa cắt và đè: tiêu đề, chuông, chân bài đọc, ghi chú check-in | Test đo `scrollHeight ≤ clientHeight` và không chồng khung | A4 | R1 | S | Bản vẽ |
| U4 | Màn đồng ý: liên kết, đúng phiên bản; ẩn mọi lời mời AI (PL-03, PL-11) | Theo tiêu chí trong PL1; đồng ý vẫn ép ở máy chủ | A3 | R3 | M | Chữ Owner |
| U5 | Back Android: đóng tờ trượt, lùi màn, về Hôm nay, thoát | Bảng ca thử đạt trên Android 13 và 16; web không đổi | A3 | R2 | M | Owner quyết 2 |
| U6 | Nút đau sau "Khó chịu hơn"; "Ghi nhận lại hôm nay"; màn trống có "Tập một chút" | Test đi đúng màn. Nút "Tập một chút" là hành động mới: cần Owner đồng ý | A4 | R2 | S | Chữ Owner |
| U7 | OD-13, OD-14; bỏ chữ thừa mục 6.3 | So chữ trước/sau trong PR | A3 | R1 | S | Chữ Owner |
| U8 | PL-06 bản giới hạn theo OD-03 (chữ an toàn, pháp lý, điều hướng ≥ 12 px; lối vào tài khoản ≥ 44 px); Cá nhân khách và Bảo mật khách | Đo tự động ở 320/390 px | A4 | R1 | M | Bản vẽ |
| U9 | Dòng "Cần: …" hoặc thay bài cần vòng (PL-16) | Khớp video thật do Owner xem | A2, A4 | R3 | S | Owner quyết 3 |
| U10 | Thử máy thật: Back, tràn viền, bàn phím, màn tắt khi tập, iOS qua web | Biên bản có ảnh; iOS 15.0 ghi CHƯA CHẠY nếu không có máy | A7 + Owner | R2 | S | RC2 |
| D1 | Hôm nay gọn, thẻ 7 ngày cho khách mới | J1b còn 2 chạm | A1, A3 | R2 | M | Sau M1 |
| D2 | Một khuôn ghi nhận chung; gộp nhật ký khách vào tài khoản (PL-42) | J3 ≤ 8 chạm | A3 | R3 | L | Sau M1 |
| D3 | Trang khóa: video thấp hơn, danh sách gần, tên và mô tả từng bài | Nút phát và 2 bài kế trên màn đầu | A4, A2 | R1 | M | Nội dung giảng viên |
| D4 | Màn gập, máy tính, tràn viền (Play 4/2027) | Không letterbox, giữ vị trí khi gập/xoay; 3 ảnh foldable | A4, A7 | R2 | M | Trước 3/2027 |
| D5 | Phản hồi nhấn, cân dòng, giữ màn sáng | Tắt được theo giảm chuyển động | A4 | R1 | S | |

### Luồng S: web và trợ lý AI

| Mã | Việc | Tiêu chí nghiệm thu (lệnh kiểm được) | Agent | Rủi ro | Cỡ | Phụ thuộc |
|---|---|---|---|---|---|---|
| S1 | Thẻ `<head>` trang gốc, `robots.txt`, sitemap, 404, biểu tượng, web manifest (PL-12) | `/robots.txt`, `/sitemap.xml` trả 200; đúng 1 canonical; URL lạ trả 404 HTML | A5 | R1 | S | Chữ và ảnh Owner |
| S2 | `noindex` trang nhân sự và đăng nhập; cache tệp có mã băm; header an toàn (PL-24) | `curl -sI "/?workspace=owner"` có `noindex`, `/` không; đăng nhập vẫn chạy trên Preview | A5, A9 | R2 | S | Thử Preview |
| S3 | Search Console, Bing + IndexNow, Cốc Cốc; đo mốc 8 câu hỏi | Kiểm tra URL đọc được trang; bảng mốc lưu trong `docs/status/` | A6 + Owner | R0 | S | Owner đăng ký |
| S4 | Cổng duyệt nội dung công khai theo mã băm | Trang thiếu duyệt không được xuất; chặn từ cấm, mã YouTube, tên chưa đồng ý | A5 | R3 | M | Owner chốt quy trình |
| S5 | `scripts/build-public-pages.mjs`, mẫu trang, JSON-LD, sitemap | Mỗi trang 1 H1, 1 canonical, JSON-LD hợp lệ, không `<script src>`, link không gãy | A5 | R2 | M | S4, bản vẽ |
| S6 | 4 trang bậc SEO B | ≥ 250 từ khi không chạy JS; số phút khớp `programme.ts`; LCP mô phỏng < 2,5 giây | A2, A7 | R3 | M | Owner duyệt từng trang; trang 7 ngày chờ Owner xác nhận 15 clip (PL-05) |
| S7 | 5 trang bài tập | Số bài, giây khớp `sequences.ts`; ≥ 400 từ viết riêng mỗi vùng; có khối an toàn | A2, A5 | R3 | L | Owner xác nhận D1–D4 cho 15 clip (phần còn mở của PL-05), người duyệt |
| S8 | Bài đọc đã bật; link từ app ra web | Tắt bài thì trang mất sau build; có `<a href>` thật | A5, A3 | R3 | L | Owner đồng ý đưa lên web |
| S9 | Trang giảng viên | Chỉ người đồng ý phần B; rút đồng ý thì mất | A5 | R3 | M | Chính sách mới |

Cấu hình Vercel đề xuất cho S2/S5 (chưa thử): `buildCommand: "npm run build && npm run build:public"`, `outputDirectory: "dist/client"`, header `X-Robots-Tag: noindex` cho `/?workspace` và `/auth/callback`, cache `immutable` chỉ cho tệp có mã băm, giữ hai rewrite hiện có, **không** bật `cleanUrls` (sẽ đổi địa chỉ `privacy.html` mà hồ sơ Play đang trỏ tới).

### Luồng T: truyền thông (không sửa app)

| Mã | Việc | Nghiệm thu | Agent | Phụ thuộc |
|---|---|---|---|---|
| T1 | Ảnh và chữ xem trước link; chữ, ảnh `/tap`; dấu thương hiệu đúng bản chuẩn | Xem thử trên Zalo, Facebook thật | A2, A1, A5 | Owner duyệt |
| T2 | Hồ sơ cửa hàng: mô tả ngắn, 6 ảnh chụp mới có chú thích | Mọi khẳng định có bằng chứng; hình AI có nhãn | A2, A7 | Sau đợt 1; đồng ý giảng viên |

## 5. Điều phối, chất lượng, tiến độ

**Trình tự mỗi việc:** bản vẽ và chữ được duyệt → test viết trước (khi là lỗi) → mã → `check:quick` → A7 chạy kiểm → A9 rà độc lập → điều phối đọc diff và ảnh → Owner xem Preview → gộp khi Owner yêu cầu.

**Cổng chất lượng (không qua thì không gộp):**
- CI: `verify` và `runtime (1/4…4/4)` xanh.
- `npm run check:ios15` PASS tại commit sẽ phát hành.
- Ảnh trước/sau ở 320 và 390 px cho việc nhìn thấy được.
- Không còn phát hiện nghiêm trọng của A9 chưa xử lý.
- Kết quả ghi đúng PASS / FAIL / CHƯA CHẠY; dữ liệu mẫu không chứng minh quyền, máy thật hay iOS.

**Theo dõi:** điều phối báo Owner hai lần mỗi tuần (thứ Ba, thứ Sáu): việc xong, việc kẹt, câu chờ quyết. Một việc kẹt quá 2 ngày làm việc thì đổi thứ tự, không chờ im lặng. Một agent thất bại 2 lần ở cùng việc thì điều phối xem lại đề bài trước khi giao lại.

**Hoàn tác:** mỗi việc một PR nên gỡ bằng revert; trang tĩnh tắt bằng cách bỏ `build:public`; RC lỗi thì giữ RC trước, `versionCode` vẫn tăng.

## 6. Owner cần quyết trước khi bắt đầu

| # | Câu hỏi | Đề xuất |
|---|---|---|
| 1 | "Xem bài học" lưu check-in trước khi đi tiếp? | Có |
| 2 | U1 và U5 là sửa lỗi, được vào RC2? | Có |
| 3 | Ngày 2 có bài cần vòng: ghi chú hay thay bài? | Thay bài |
| 4 | Trang tĩnh bậc SEO B (S4–S6) làm trước M1 (ngoại lệ)? | Có, vì không đụng app và APK |
| 5 | Tiêu đề và mô tả trang chủ ở báo cáo SEO mục 4.4 | Duyệt hoặc sửa |
| 6 | Cho bot huấn luyện AI đọc trang công khai? | Cho |
| 7 | Bài đọc đang bật có được lên web? Ai là người duyệt có tên? | Owner quyết |
| 8 | Giữ kho GitHub công khai? Đổi ô trang chủ kho sang tên miền chính? | Đổi ô trang chủ; cân nhắc để riêng |
| 9 | Thẻ "7 ngày" ở Hôm nay trước M1 (ngoại lệ) hay sau (D1)? | Sau |
| 10 | Giảng viên có đồng ý nêu tên, dùng hình trong quảng cáo (T1, T2, S9)? | Hỏi và ghi nhận bằng màn thỏa thuận |

### Owner đã trả lời (chat, 24/12/2026)

| Câu ở bảng trên | Trả lời |
|---|---|
| 1 | Có: "Xem bài học" lưu check-in trước khi đi tiếp |
| 2 | Có: U1 và U5 vào RC2 |
| 3 | Thay bài |
| 9 (thẻ "7 ngày") | Theo đề xuất: sau M1 |
| 4 (trang tĩnh trước M1) | Theo đề xuất: có (chat, câu trả lời thứ hai ngày 24/12) |
| 5 (tiêu đề, mô tả trang chủ) | Theo đề xuất: dùng chữ ở báo cáo SEO mục 4.4 (đã có trong `index.html`) |
| 6 (bot huấn luyện AI) | Theo đề xuất: cho; `robots.txt` đang cho mọi bot nên không đổi |
| 7 (bài đọc lên web, người duyệt có tên) | Có đưa lên web, giảng viên soạn đứng tên; "Các bài học tạo trước đây khi chưa có giảng viên hãy xóa hết" (chat, 24/12, lượt sau). Danh sách xóa chờ Owner xác nhận; phần web cần bản vẽ trước khi viết mã |
| 8 (kho công khai, ô trang chủ kho) | Theo đề xuất: đổi ô trang chủ sang `https://motchutyoga.magicpendigital.com` (Owner tự đổi trên GitHub; phiên làm việc không được phép). Để kho riêng chưa quyết |
| Câu chữ ở mục 6 UIUX-REPORT và OD-13 | Đồng ý theo đề xuất |
| 10 | Giảng viên đồng ý nêu tên, dùng hình trong quảng cáo (bản ghi chính thức vẫn đi qua màn thỏa thuận) |

Owner cho phép vẽ bản vẽ đợt 1 ([kế hoạch](../../../plans/done/2026-12-24-uiux-dot1-ban-ve.md)); ngày 24/12 Owner duyệt bản vẽ ("Duyệt đợt 1 theo đề xuất") nên được viết mã theo [kế hoạch](../../../plans/active/2026-12-24-uiux-dot1-code.md). Câu 4–8 được trả lời sau đó, xem bảng.

