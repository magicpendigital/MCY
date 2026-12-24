# Báo cáo UI/UX ứng dụng Một chút yoga

Ngày 23/12/2026 · mã `45ed068` · khung điện thoại 390×844 (thêm 320, 360, 1366) · chỉ đọc và chụp, chưa sửa mã.
Kế hoạch làm: [IMPLEMENTATION-PLAN.vi.md](IMPLEMENTATION-PLAN.vi.md) · Báo cáo SEO: [SEO-AI-REPORT.vi.md](SEO-AI-REPORT.vi.md)

**Giới hạn phải đọc trước.** 127 màn và trạng thái (206 ảnh kể cả phần cuộn), chụp bằng dữ liệu mẫu trên máy chủ phát triển; YouTube và ảnh thu nhỏ bị chặn. **Chưa thử** máy thật, iOS 15, TalkBack, video thật, mất mạng, bàn phím mở, người dùng thật. Số lần chạm suy từ ảnh và mã. Chưa chụp: danh sách thông báo có dữ liệu, màn AI và "Buổi học hôm nay", màn dừng khi tự gây hại, đồng bộ và chia sẻ, trạng thái đang tải và ngoại tuyến, màn sửa của nhân sự. Màn nhân sự chỉ xem lướt.

**Ký hiệu độ chắc:** **A** tôi tự kiểm lại (ảnh hoặc mã) · **B** agent rà soát thấy trong ảnh hoặc mã · **C** nhận định chuyên môn, chưa có số liệu người dùng.
**Mức:** S0 chặn dùng hoặc gây hại · S1 hỏng luồng chính, mất ghi chép, mất niềm tin · S2 dễ nhầm, tốn công · S3 nhỏ.

## 1. Kết luận

**Ứng dụng chưa được tối ưu.** Đường "mở app, tập một chút" tốt. Các đường còn lại (check-in, khóa video, hành trình, tài khoản) chưa nối với nhau, và điểm mạnh đáng quảng bá đang nằm ở chỗ ít người thấy. Không thấy lỗi S0.

| Câu hỏi | Đánh giá | Lý do chính |
|---|---|---|
| Trình bày | Đạt một phần | Phong cách ấm, thống nhất, một nút chính rõ. Nhưng tên app bị cắt chân chữ, chuông đè lời chào, nút đè lên lời "dừng khi", nhiều chữ 8–11 px, nhiều khối chữ dài |
| Liên kết giữa màn và tính năng | **Chưa đạt** | Hai việc ghi chép bị mất (mục 3, lỗi 1 và 2); Hành trình vì vậy báo "chưa có gì"; nút Back Android chưa xử lý |
| Luồng cho người dùng mục tiêu | Đạt cho đường Chút | Khách 3 chạm, người quay lại 2. Đường check-in, tập, ghi nhận khoảng 12 chạm và kết thúc ở màn trống |
| Đủ thông tin, hấp dẫn | Đủ để tập, chưa đủ để muốn tập | Thiếu: ai dạy, tư thế, dụng cụ, mô tả từng bài. Thừa: chữ về AI đang tắt, chữ kỹ thuật, chữ "miễn phí" lặp |

Người dùng mục tiêu dùng để chấm: người trưởng thành (từ 16 tuổi), người mới hoặc đang mỏi/đau, ít thời gian, dùng điện thoại. Đây là **giả định** từ tài liệu rà soát 20/12, chưa phải nghiên cứu người dùng.

![Bốn màn chính: chào, Hôm nay, Khám phá, chi tiết bài](assets/1-man-chinh.jpg)

*A chào · B Hôm nay (khách) · C Khám phá · D chi tiết bài. Khung video trống do môi trường chụp chặn YouTube.*

## 2. Điểm đang tốt, giữ nguyên

- Thẻ Chút 4 vùng cơ thể, ghi số bài và số phút; một chạm là vào chuỗi.
- Gợi ý có nút "Vì sao"; nói rõ đã dựa vào gì.
- Màn "Tôi đang đau hoặc khó chịu" ngắn, rõ, có lối tới người chuyên môn.
- Dừng giữa chừng không bị coi là thất bại; không chuỗi ngày, không so sánh, không phần trăm tiến bộ.
- Chữ trung thực về quyền riêng tư; ghi chép trên máy xóa được.
- Bảng màu, phông chữ Việt, thanh 4 tab có nhãn.

## 3. Vấn đề phải xử lý trước

| # | Vấn đề | Mức | Chắc | Bằng chứng | Cách sửa đề xuất |
|---|---|---|---|---|---|
| 1 | **Khách ghi cảm nhận sau bài video thì không được lưu.** Hành trình vẫn "Chưa có bản ghi nào"; màn sau phản hồi nói "Bạn chưa cho phép lưu" dù chưa từng hỏi. Chuỗi Chút và check-in thì có lưu | S1 | A | `src/app/reflectionSave.ts` (chỉ ghi khi có đồng ý); ảnh B, C dưới | Ghi vào nhật ký trên máy giống Chút; sửa chữ |
| 2 | **Check-in: nút chính "Xem bài học" đi tiếp mà không lưu**; chỉ nút phụ "Chỉ ghi lại" lưu. Đúng theo thiết kế X0 Owner duyệt 29/11, nhưng dòng "lưu trên máy này" dễ làm người dùng tin là đã lưu | S1 | A | `CheckinFooter.tsx`; ảnh A dưới | Lưu vùng đã chọn rồi mới đi tiếp, báo "Đã lưu". **Cần Owner đồng ý đổi** |
| 3 | **Nút Back của Android nhiều khả năng không làm gì** ở mọi màn (không lùi, không thoát). Trên web, Back rời khỏi trang. `RC1_DEVICE_TEST_LIST` hàng 12 đòi Back chạy được | S1 | A (đọc mã, **chưa thử máy**) | Không có `backButton`/`popstate` trong `src/`; plugin `@capacitor/app` chỉ `goBack()` khi có lịch sử | Lắng nghe `backButton`: đóng tờ trượt, lùi màn, về Hôm nay, thoát. Không đụng `src/mobile/` |
| 4 | Màn đồng ý bắt buộc **không có liên kết điều khoản và riêng tư**, ghi "phiên bản 0.1", có khối AI dù AI tắt, rất dài | S1 | A | `ConsentScreen.tsx:18`; ảnh C mục 3.1 | PL-03 và PL-11 (đã có kế hoạch, chưa làm) |
| 5 | Vẫn mời dùng AI ở Quyền riêng tư, Điều được nhớ, bài trợ giúp | S1 | B | OD-15 đã quyết | PL-11 |
| 6 | Chuỗi "Lưng" và ngày 2 của 7 ngày có bài **"Lăn lưng với vòng"** mà không báo trước cần dụng cụ | S2 | A | `src/chut/sequences.ts:17` | Thêm dòng "Cần: vòng" hoặc đổi bài (PL-16; Owner quyết) |
| 7 | Bài đọc: hai nút cuối trang không có nền, **đè lên khung "dừng khi"** lúc chưa cuộn hết | S2 | A | Ảnh B mục 3.1 | Cho chân trang nền đặc hoặc chừa lề |
| 8 | Trả lời "Khó chịu hơn" sau chuỗi chỉ có câu khuyên nghỉ, **không có nút tới màn đau** (nút đó chỉ ở nhánh dừng sớm) | S2 | A | `ChutEndScreen.tsx:200` và `:223` | Thêm đúng nút đã có |
| 9 | Tên app "Một chút yoga" và tên màn bị cắt chân chữ g, y, dấu nặng | S2 | A | `.mcy-header-title`: chữ 22 px, dòng cao 22 px, ẩn phần tràn | Tăng `line-height` |
| 10 | Chuông thông báo đè lời chào ở Cá nhân (đã đăng nhập) | S2 | A | Ảnh A mục 3.1 | Chừa chỗ cho chuông |
| 11 | Chữ 8–11 px và nút nhỏ hơn 44 px ở nhiều màn (liên kết chính sách cao 14 px) | S2 | B | Số đo trong lượt chụp | PL-06 bản giới hạn theo OD-03: chữ an toàn, pháp lý, điều hướng ≥ 12 px và lối vào tài khoản ≥ 44 px; phần còn lại chưa quyết |

![Đường mất ghi chép: check-in, sau phản hồi, Hành trình trống](assets/2-mat-ghi-chep.jpg)

*A check-in: nút chính không lưu · B khách được báo chỉ giữ tạm · C Hành trình trống ngay sau khi xem xong một bài.*

### 3.1 Lỗi hiển thị

![Ba lỗi: chuông đè lời chào, nút đè lời dừng, màn đồng ý](assets/3-loi-hien-thi.jpg)

*A chuông đè tên · B hai nút đè lên lời "dừng khi" · C màn đồng ý không có liên kết điều khoản.*

### 3.2 Đã quyết 20/12 nhưng chưa thấy trong bản `45ed068`

PL-03 (liên kết và phiên bản ở màn đồng ý) · OD-15 (ẩn mời AI) · OD-14 (đổi tên "Lưu ý an toàn và lợi ích") · OD-13 (bỏ "chưa dùng AI", cần Owner ký chữ) · PL-06 bản giới hạn (chữ an toàn, pháp lý, điều hướng ≥ 12 px; lối vào tài khoản ≥ 44 px). Đã có: PL-01, PL-18, lối "đang đau" khi phát chuỗi.

## 4. Theo từng màn

| Màn | Đang tốt | Vấn đề | Mức | Đề xuất |
|---|---|---|---|---|
| Chào | Một nút chính | Không nói bài ngắn, miễn phí, không cần tài khoản; chữ rất nhỏ; ở 320 px ảnh chạy sau chữ | S2 | Chữ đã chốt giữ nguyên (OD-10); sửa bố cục (PL-20) |
| Hôm nay, khách | Chút đứng đầu | Tiêu đề lớn đẩy nội dung; thẻ ảnh trông bấm được nhưng là khối tĩnh; "Bạn sẽ đi qua" không dẫn đi đâu; check-in nằm cuối; không thấy 7 ngày | S2 | Phác thảo ở mục 7.2 |
| Hôm nay, quay lại | Gợi ý ngắn, "Vì sao", tuần này | Người chỉ check-in vẫn thấy màn lần đầu; ghi chú "Khi đăng nhập…" hiện cả khi đã đăng nhập | S3 | Ẩn ghi chú; coi check-in là đã quay lại |
| Đau / khó chịu | Ngắn, rõ | Không đáng kể | | Giữ |
| Phát chuỗi | "Dừng chuỗi", đếm ngược, "Sắp tới" | Chọn vùng xong còn bấm "Phát"; khung video chiếm gần hết | S3 | PL-14: chữ "Đang mở video…", phân biệt mất mạng |
| Kết thúc chuỗi | Câu hỏi trung thực, có "Bỏ qua" | Sau trả lời có tới 5 hành động xếp dọc; thiếu nút đau khi "Khó chịu hơn" | S2 | Một nút "Xong" nổi; chia sẻ và mời gộp một hàng |
| Check-in | Bản đồ cơ thể trực quan | Không lưu khi đi tiếp; 3 cách nhập, 2 lối bỏ qua; ghi chú đè mép khung; thẻ nhắc dừng có thể ngoài tầm mắt | S1 | Lỗi 2; tự cuộn tới thẻ nhắc; gộp lối bỏ qua |
| Khám phá | Lọc theo vùng, độ dài | Đầu trang toàn chữ; nhóm video (trọng tâm) nằm dưới màn đầu | S2 | Rút đoạn dẫn; đến từ check-in thì đưa gợi ý lên đầu |
| Chi tiết khóa | Phát trong app, lưu bài | Khung video rất cao, danh sách xa; hai kiểu đánh số; 4 nhãn "miễn phí" | S2 | Video thấp hơn, một kiểu số, một nhãn |
| Đang xem | | "Tôi đã thực hành" hiện ngay khi vừa bấm Phát | S3 | Chỉ làm nổi khi hết bài |
| Phản hồi sau bài | Không bắt buộc | Form dài, hai hình trống, danh sách 13 vùng | S2 | Một câu hỏi chính, phần còn lại thu gọn |
| Sau phản hồi | Lối về rõ | Lỗi 1; tiêu đề kiểu hệ thống "Phản hồi cho phiên này…" | S1 | Lưu và viết lại chữ |
| Hành trình | Khoảng trống không bị gọi là tiến bộ | "Thử lần quay lại tiếp theo" thật ra mở check-in; "lần ghi" và "buổi tập" lẫn nhau; chữ 8 px, nhãn ngày tràn | S2 | "Ghi nhận lại hôm nay"; tách hai khái niệm; màn trống có "Tập một chút" |
| Bài đọc | "Dừng khi cần" nổi bật | Lỗi 7 | S2 | Nền cho chân trang |
| Giảng viên, huy hiệu | Giải thích rõ huy hiệu | Không đáng kể | | Giữ |
| Cá nhân, khách | Nhóm mục rõ | Tiêu đề nói về riêng tư, không nói lợi ích; "Tạo tài khoản" là dòng chữ cao 21 px | S2 | Nút thật kèm một câu lợi ích |
| Bảo mật, khách | | "Chưa đăng nhập · chưa đăng nhập", vẫn có "Đổi email" | S2 | Khách chỉ thấy Tạo tài khoản / Đăng nhập |
| Hỗ trợ | Bài ngắn | Ghi "chưa thể gửi yêu cầu" trong khi có màn Góp ý; không có kênh liên hệ | S2 | PL-17 |
| Đăng nhập | "Bước 1/3", lỗi rõ | Nhãn song ngữ; bước 3 không ghi 3/3 | S3 | Một ngôn ngữ |
| Xóa tài khoản | Xác nhận rõ, nhận cả "XOA" | Hàng ở Cá nhân mở Bảo mật trước, phải bấm lần nữa | S3 | Mở thẳng hộp xác nhận |
| Khôi phục phiên lỗi | Có "Thử lại" | "Trải nghiệm thử" vào như khách mà không báo | S3 | Một dòng báo |
| Máy tính 1366 px | Không vỡ | Cột hẹp khoảng 480 px, nhiều khoảng trống | S3 | PL-40, sau M1 |

## 5. Hành trình người dùng

| Hành trình | Đường đi | Chạm | Chỗ rơi |
|---|---|---|---|
| J1 Mở lần đầu, tập | Trải nghiệm thử → vùng → Phát | **3** | Ổn (YouTube có thể đòi thêm một chạm, chưa thử) |
| J1b Vào 7 ngày | Trải nghiệm thử → Khám phá → Bắt đầu ngày 1 → Phát | 4 | Hôm nay của khách mới không nhắc 7 ngày |
| J2 Quay lại | Gợi ý → Phát | **2** | Tốt |
| J3 Check-in → tập → ghi nhận → Hành trình | Cuộn → check-in → vùng → mức → Lưu vùng → Xem bài học → gợi ý → bài → Phát → đã thực hành → cảm nhận → Hành trình | ~12 | Với khách: **Hành trình trống** |
| J4 Khám phá → khóa → bài | Tab → nhóm → Phát → cuộn → bài khác → Phát | 3–5 | Danh sách xa video, số lộn xộn |
| J5 Khách → tài khoản | Cá nhân → liên kết nhỏ → email → **rời app lấy mã** → đồng ý → mật khẩu → làm quen | 9–11 | Màn đồng ý dài; nhật ký khách không theo vào tài khoản |

## 6. Nội dung và sức hút

### 6.1 Cần biết gì, khi nào

| Lúc | Người dùng cần biết | Hiện có |
|---|---|---|
| 10 giây đầu | Video yoga rất ngắn, miễn phí, không cần tài khoản, bấm đâu | Chỉ ba câu cảm xúc |
| Trước bài đầu | Bao lâu, ngồi/đứng/nằm, cần gì, ai dạy, khi nào dừng | Có số bài, số phút, nút đau. Thiếu tư thế, dụng cụ, người dạy |
| Quay lại | Hôm nay làm gì, lần trước làm gì, dữ liệu còn không | Gợi ý tốt; bài trong khóa không hiện ở Hành trình |

### 6.2 Thiếu

- Người hướng dẫn (chỉ hiện khi giảng viên có hồ sơ đã kích hoạt và đồng ý).
- Mô tả riêng từng bài: mọi bài đang chung một câu. Tên như "Chuỗi tư thế cơ bản · bài 32–38" không giúp chọn.
- Lối vào 7 ngày cho khách mới ở Hôm nay.
- Ảnh và chữ xem trước khi dán link trang chủ vào Zalo, Facebook (chỉ `/tap/*` có).
- Chữ cam kết "bài miễn phí lúc ra mắt vẫn miễn phí" (OD-12 đã đồng ý hướng, chưa có câu).

### 6.3 Thừa hoặc nên rút

| Nội dung | Xử lý |
|---|---|
| "· chưa dùng AI" | Bỏ ở Hôm nay (OD-13, cần chữ Owner ký). Chữ này còn ở chuỗi, kết thúc chuỗi và chương trình: Owner quyết có bỏ luôn không |
| Thẻ "Dùng thử sớm Trợ lý Chút"; khối và bài viết về AI | Ẩn (đã quyết OD-15) |
| "Bạn sẽ đi qua 01/02/03"; khung "Khi đăng nhập…" ở Hôm nay | Bỏ hoặc chuyển sang Cá nhân |
| Lời giải thích dài trước khi phát chuỗi | Còn một dòng "Dừng nếu đau tăng" và "Nghỉ 3 giây giữa các bài" |
| "Miễn phí" lặp 4 lần và hai nhãn nguồn video ở chi tiết khóa | Giữ mỗi thứ một lần |
| "Trình phát YouTube đã mở… MCY ghi nhớ tiến độ…" (lặp hai nơi) | Bỏ, đã có ở nút (i) |
| "Cách chọn bài học video" đọc như lời xin lỗi | Viết lại 3 gạch đầu dòng hoặc bỏ |
| "Ngôn ngữ email / Email language" | Ẩn trong bản chỉ tiếng Việt |

**Giữ:** nút đau, năm câu trả lời sau buổi, "Vì sao gợi ý này", cảnh báo dừng, lưu ý an toàn của khóa.

### 6.4 Điểm mạnh đang bị giấu

| Điểm mạnh | Đang nằm ở đâu | Nên đưa lên | Câu đề xuất (Owner duyệt) | Cần xác nhận |
|---|---|---|---|---|
| Bài rất ngắn (clip 17–64 giây) | Chữ nhỏ trên 4 ô | Ảnh cửa hàng, thẻ link, thẻ 7 ngày | "Một chuỗi khoảng 2 phút." | Thời lượng trên danh mục thật |
| Không tài khoản, bản web không cần cài | Cuối thẻ mời sau buổi đầu | Cửa hàng, bài đăng, ảnh xem trước | "Mở link, bấm Phát là tập." | Thử iPhone thật |
| Miễn phí và giữ miễn phí | Chip trong khóa | Cửa hàng, cuối chương trình | "Bài đang miễn phí lúc ra mắt sẽ vẫn miễn phí." | Owner ký chữ và phạm vi |
| Không chuỗi ngày, không trách | Dưới ngày 7 | Đầu trang 7 ngày | "Nghỉ vài ngày không mất gì." | |
| Không chấm điểm | Chữ xám cuối Hành trình | Ảnh cửa hàng | "Không chấm điểm. Bạn ghi đúng điều mình cảm thấy." | |
| Gợi ý nào cũng nói vì sao | Link từ lần thứ hai | Ảnh cửa hàng | "Mỗi gợi ý đều nói vì sao." | Không gọi là AI |
| Chạm vào chỗ thấy mỏi | Link cuối Hôm nay | Ảnh cửa hàng số 2 | "Chạm vào chỗ bạn thấy mỏi." | Hình AI phải ghi nhãn |
| Riêng tư | Trang chính sách | Cửa hàng, trang giới thiệu | "Chưa đăng nhập thì check-in ở lại trên máy bạn." | Không nói "không theo dõi" (video là YouTube) |
| Giảng viên đã gửi chứng chỉ | Trang giảng viên | Thẻ bài, giới thiệu | "MCY đã xem chứng chỉ giảng viên gửi." | Đồng ý của giảng viên |

**Không quảng cáo:** số bài, "lộ trình riêng", nhắc tập, dùng ngoại tuyến, "không cần dụng cụ", "tập tại bàn", có trên iPhone, lớp trực tuyến, AI, "chuyên gia thẩm định".

### 6.5 Thứ bậc thông điệp

**Một lời hứa:** "Vài phút yoga nhẹ cho mình, mở là bắt đầu được." (khẩu hiệu "Vạn chút an yên" đứng cạnh)
**Ba bằng chứng:** ngắn thật · không rào cản (miễn phí, không cần tài khoản) · không ép, không chấm điểm.
Màn chào "đã chốt" không đổi; thông điệp đặt ở ảnh xem trước, hồ sơ cửa hàng, trang giới thiệu (OD-10).

| Nơi | Đang viết | Đề xuất |
|---|---|---|
| Mô tả link trang chủ | "Vạn chút an yên. Check-in, chọn một buổi tập nhẹ nhàng…" | "Vạn chút an yên. Vài phút yoga nhẹ, miễn phí, không cần tài khoản." |
| Play, mô tả ngắn | "Chọn một bài yoga nhẹ nhàng cho hôm nay…" | "Yoga nhẹ vài phút một lần. Miễn phí, không cần tài khoản, theo nhịp của bạn." |
| Ảnh `/tap/co-vai` | "Vài phút tập nhẹ · mở là tập" | "Khoảng 2 phút · 4 bài ngắn · Không cần cài app" |
| Khách sau khi ghi cảm nhận | "Bạn chưa cho phép lưu check-in…" | "Đã ghi trên máy này. Xem lại trong Hành trình." (sau khi sửa lỗi 1) |
| Trước khi phát | "Bạn tự bấm Phát ở bài đầu" | "Bấm Phát để bắt đầu. Cần: … · Tư thế: …" |

## 7. Phương án tối ưu

### 7.1 Bốn gói

| Gói | Gồm | Mục tiêu đo được | Khi nào |
|---|---|---|---|
| **G1 Sửa lỗi và việc đã quyết** | Lỗi 3–5, 7–11; OD-13/14 | 0 chữ bị cắt hoặc đè ở 320–430 px; Back đi đúng 100% màn đã liệt kê; 0 lời mời AI; chữ an toàn ≥ 12 px | Trước RC2 |
| **G2 Nối luồng ghi chép** | Lỗi 1, 2; nút đau; chữ Hành trình | Mọi buổi tập và check-in của khách xuất hiện ở Hành trình | Trước RC2 |
| **G3 Nội dung và truyền thông** | Ảnh và thẻ xem trước, hồ sơ cửa hàng, rút chữ thừa, "Cần: …" | Link gốc có ảnh xem trước; 5 người mới nói lại được "ngắn, miễn phí, không cần tài khoản" sau 10 giây | Ngoài app: ngay; trong app: trước M1 nếu Owner duyệt chữ |
| **G4 Thiết kế lại có chọn lọc** | Hôm nay gọn và thẻ 7 ngày; trang khóa; phản hồi một câu; gộp nhật ký khách; màn gập và máy tính | J1b còn 2 chạm; J3 còn ≤ 8 chạm | Sau M1 (thẻ 7 ngày: cần ngoại lệ nếu muốn sớm) |

Ngưỡng ở cột mục tiêu là đề xuất của tôi để nghiệm thu, không phải chuẩn ngành.

### 7.2 Phác thảo (cần bản vẽ trên canvas và Owner duyệt trước khi viết mã)

Hôm nay, khách mới:

```
┌ Một chút yoga ─────────────────┐
│ Một chút thời gian cho chính mình.      (cỡ chữ nhỏ hơn, bỏ dòng phụ trên)
│ ┌ Chút · Gợi ý theo quy tắc ─┐ │
│ │ Chọn một vùng, khoảng 2 phút│ │
│ │ [Cổ và vai]   [Lưng]        │ │
│ │ [Hông, chân]  [Toàn thân]   │ │
│ │ Tôi đang đau hoặc khó chịu →│ │
│ └─────────────────────────────┘ │
│ ┌ 7 ngày làm quen · ~0,5–1,5 phút/ngày →┐   (mới, cần ngoại lệ)
│ Chạm vào chỗ bạn thấy mỏi →             (check-in, thấy ngay không cần cuộn)
└ Hôm nay · Hành trình · Khám phá · Cá nhân ┘
```

Sau mọi buổi tập (Chút hay bài trong khóa), một khuôn chung:

```
Cơ thể bạn thế nào?
[Dễ chịu hơn] [Như cũ] [Khó chịu hơn] [Chưa rõ]      Bỏ qua
→ Đã ghi trên máy này.        (Khó chịu hơn: thêm "Tôi đang đau hoặc khó chịu →")
[Xong, về Hôm nay]            Ghi thêm theo vùng ▸ · Chia sẻ
```

## 8. Xu hướng thiết kế và công nghệ mobile 2026

| Xu hướng / thay đổi nền tảng | Áp cho MCY | Android / iOS / web | iOS 15 | Cỡ | Khi |
|---|---|---|---|---|---|
| Back dự đoán (Android 16 bật mặc định) | **Có**, lỗi 3 | Android; web thêm lịch sử sau | không liên quan | M | Ngay |
| Tràn viền (edge-to-edge) bắt buộc | **Có**: kiểm thanh hệ thống, bàn phím, chân trang; cấu hình `StatusBar` cũ trong `capacitor.config.ts` không còn tác dụng từ Android 15 | Android 15+ | an toàn | S–M | Thử trước RC2 (U10); sửa ở D4, sớm hơn nếu thử thấy lỗi |
| Phản hồi nhấn nhẹ (thu 98,5%, 100–140 ms) | **Có** | cả ba | chạy được | S | Sau M1 (D5) |
| Cân dòng tiêu đề tiếng Việt (`text-wrap: balance`) | **Có** | cả ba | tự bỏ qua | S | Sau M1 (D5) |
| Một hành động chính mỗi màn, ghi thời lượng trên nút | **Có** | cả ba | | S | Sau M1 (D1) |
| Giữ màn hình sáng khi tập (Wake Lock) | Có, **sau khi thử** thấy màn tắt thật | Android, iOS 18.4+ | bỏ qua | S | Sau M1 (D5) |
| Manifest web (icon, tên khi ghim), không popup ép cài | **Có** | web | meta cơ bản | S | Bậc SEO A (S1) |
| Thích ứng màn gập và máy lớn (hạn Google Play **4/2027**) | **Có** | Android, iPad, web | media query | M | Trước 3/2027 |
| targetSdk 37 (hạn **8/2027**) | Có | Android | | M | Sau M1 |
| Build bằng SDK iOS 27 (hạn App Store **4/2027**) | Khi phát hành iOS; vẫn được hỗ trợ từ iOS 15 | iOS | giữ | M | Cùng dự án iOS |
| Chuyển cảnh chung phần tử (View Transitions) | Để sau | Android 111+, iOS 18+ | đổi màn ngay | M | Sau |
| Nhắc giờ tập do người dùng tự đặt | Để sau, không lời lẽ gây áy náy | Android, iOS | | M | Sau |
| Widget, Live Activities, shortcut | Để sau (cần mã native) | | | L | Sau |
| Material 3 Expressive / Liquid Glass | **Không sao chép**: app là giao diện web có bản sắc riêng, chỉ lấy nguyên tắc rõ ràng, phản hồi, vùng an toàn | | | | |
| Streak, huy hiệu, số người dùng giả | **Không** | | | | |

Hạn nền tảng và phiên bản hỗ trợ lấy từ [bài Android Developers ngày 18/11/2026](https://developer.android.com/blog/posts/google-play-adaptive-quality-standards), [thay đổi Android 16](https://developer.android.com/about/versions/16/behavior-changes-16), [yêu cầu nộp App Store](https://developer.apple.com/app-store/submissions/) và dữ liệu `@mdn/browser-compat-data` 8.1.14. Cần đọc lại trước khi lên lịch phát hành.

## 9. Owner cần quyết

1. Lỗi 2: cho "Xem bài học" lưu check-in trước khi đi tiếp? *Đề xuất: có.*
2. Lỗi 1 và 3 có được coi là **sửa lỗi** (không phải ngoại lệ đóng băng) và vào RC2? *Đề xuất: có.*
3. Bài cần vòng ở ngày 2: ghi "Cần: vòng" hay thay bài? *Đề xuất: thay bài cho người mới.*
4. Thẻ "7 ngày" ở Hôm nay trước M1 (ngoại lệ) hay sau? *Đề xuất: sau, trừ khi Closed testing cho thấy người mới không tìm ra.*
5. Ký các câu chữ ở mục 6 và OD-13.
6. Giảng viên có đồng ý nêu tên, dùng hình trong quảng cáo?
