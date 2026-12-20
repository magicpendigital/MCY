# S1-ui-brand — Đánh giá UI, thị giác, thương hiệu (20/12/2026)

**Vai, giả định, phạm vi.** Tôi là nhà thiết kế sản phẩm độc lập, xem **ảnh chụp thật** của giao diện học viên. Giả định (*có thể sai*): người xem chính là N1 (điện thoại 360–390 px, mạng 4G) và N2 (40–60 tuổi, chữ nhỏ là vấn đề). Bản dựng cục bộ `http://127.0.0.1:5199/` ở chế độ khách, không backend; bản live `https://motchutyoga.magicpendigital.com/` chỉ dùng để đối chiếu màn chào và Khám phá (giống hệt bản cục bộ), không bấm Phát, không tạo tài khoản. Công cụ: Playwright (Chromium, vi-VN), đọc mã và tài liệu brand. Cách đếm: các ảnh trong `reports/assets/S1-ui-brand/` (20 tệp). Ghi chú: điểm mạnh buộc ghi `severity: S3` chỉ vì sơ đồ JSON bắt buộc trường này (loại `strength`). **CHƯA CHẠY:** ảnh YouTube thật, phát video, màn đồng ý trong luồng đăng ký thật, thiết bị thật (iPhone iOS 15, Android 13), TalkBack, cỡ chữ hệ thống lớn, chuyển cảnh/vi tương tác, giao diện staff.

## 1. Bảng 8 tiêu chí (0–4)

| # | Tiêu chí | Điểm | Ghi chú chính | Bằng chứng |
|---|---|---|---|---|
| 1 | Phân cấp thị giác và một CTA chính | **3.0** | Welcome và Khám phá có CTA rõ; Hôm nay không có nút chính nền đặc, ảnh lớn không bấm được. | F-S1-01, F-S1-08, F-S1-12, F-S1-13 |
| 2 | Nhất quán brand (màu, serif, khoảng thở) | **3.0** | Màu, serif, khoảng thở đúng brand; lệch ở ảnh OG, lock-up dấu, font trang tĩnh. | F-S1-06, F-S1-07, F-S1-18, F-S1-19, F-S1-25 |
| 3 | Bố cục và mật độ (điện thoại hẹp / máy tính) | **3.0** | Điện thoại 390 tốt; ≤375 px chữ đè ảnh welcome; máy tính 1280 chưa gọn. | F-S1-11, F-S1-17, F-S1-22 |
| 4 | Chữ Việt có dấu | **3.5** | Không thấy cắt dấu/đè dòng ở app; trang tĩnh rơi về serif hệ thống. | F-S1-06, F-S1-19 |
| 5 | Hình ảnh, ảnh thu nhỏ, nhãn AI | **2.5** | Ảnh welcome chất lượng; Khám phá thiên về chữ; thumbnail thật chưa xác minh; chưa thấy nhãn AI/nguồn ảnh (nhãn 'HÌNH AI' chỉ có ở màn đọc, mã). | F-S1-14, F-S1-23, F-S1-25 |
| 6 | Vi tương tác, chuyển cảnh, phản hồi chạm | **3.0** | Chỉ có ảnh tĩnh + mã; chưa đo. | F-S1-29, F-S1-27 |
| 7 | Trạng thái rỗng / lỗi / tải | **2.5** | Trạng thái rỗng rất tốt; lỗi video thiếu phản hồi. | F-S1-04, F-S1-16 |
| 8 | Nielsen 10 heuristics | **3.0** | Mạnh ở H3/H5/H7; yếu ở H1/H4/H9. | F-S1-03, F-S1-16, F-S1-20, F-S1-27 |

**Điểm trung bình 8 tiêu chí: 2.94** (chỉ để tham khảo; điều phối viên áp ngưỡng ở CHARTER mục 9).

## 2. Điểm mạnh đã xác nhận (có ảnh)

- **F-S1-01 · Màn chào có một CTA duy nhất, rõ và đúng thương hiệu** (S3, bằng chứng A, ảnh hưởng N1, N2)
  - *Quan sát:* Ở 390×844 màn chào có đúng một nút nền đất nung 'Trải nghiệm thử' (350×48 px, chữ ngà #FFFCF7 trên #8E4B35), khối tên + khẩu hiệu bằng serif, ba dòng lợi ích và ảnh chân dung ánh sáng cửa sổ. Hai lối phụ (Tạo tài khoản, Đăng nhập) tách khỏi CTA chính.
  - *Diễn giải:* Người mới nhìn một lần là biết bấm đâu để bắt đầu mà không cần tạo tài khoản; đúng quy tắc 'một CTA chính mỗi màn' của design system.
  - *Khuyến nghị:* Giữ nguyên bố cục CTA; chỉ xử lý các điểm F-S1-10 và F-S1-11. (công sức S)
  - *Bằng chứng:* assets/S1-ui-brand/live390-welcome.png; design-system/DESIGN_SYSTEM.md:22

- **F-S1-02 · Đường vào bài đầu tiên đúng 3 chạm và màn phát gọn** (S3, bằng chứng A, ảnh hưởng N1)
  - *Quan sát:* Welcome → 'Trải nghiệm thử' (1) → thẻ 'Cổ và vai' (2) → 'Phát' (3). Màn phát có tiêu đề bài, 'Bài 1 trên 4', thời gian còn lại, nút 'Phát' đất nung giữa khung video, lối 'Dừng chuỗi' luôn thấy.
  - *Diễn giải:* Mục tiêu 'bắt đầu bài trong ≤3 chạm' đạt về mặt giao diện (bản local; đã đối chiếu bản live ở màn chào và Khám phá, giống hệt).
  - *Khuyến nghị:* Giữ nguyên; bổ sung trạng thái lỗi video (F-S1-16). (công sức S)
  - *Bằng chứng:* assets/S1-ui-brand/tap390-0.png; src/screens/chut/ChutSequenceScreen.tsx:243-249

- **F-S1-03 · Màn 'Tôi đang đau hoặc khó chịu' đặt an toàn lên trước, rõ nguồn nội dung** (S3, bằng chứng A, ảnh hưởng N2)
  - *Quan sát:* Nhãn 'Câu cố định · không do AI viết', câu 'Nếu bạn đang đau hoặc khó chịu, hãy dừng lại và nghỉ. Mình không thay được người hướng dẫn.', một nút đất nung 'Tìm cơ sở y tế gần nhất', mục 'Bài nhẹ' thu gọn và nút phụ 'Về Hôm nay'.
  - *Diễn giải:* Người thận trọng thấy lời dừng-và-đi-khám trước khi thấy bài tập; chữ serif lớn dễ đọc, không dùng ngôn ngữ chữa bệnh.
  - *Khuyến nghị:* Giữ nguyên. Cân nhắc giảm khoảng trống dưới màn (nửa dưới trống) để không trông 'cụt'. (công sức S)
  - *Bằng chứng:* assets/S1-ui-brand/pain390-0.png

- **F-S1-04 · Trạng thái rỗng của Hành trình trung thực, ấm và có một hành động tiếp theo** (S3, bằng chứng A, ảnh hưởng N3, N2)
  - *Quan sát:* Dải tuần 'Tuần này chưa có buổi tập nào. Một chút là đủ.' không phạt, thẻ 'Chưa có bản ghi nào' kèm nút 'Ghi nhận cơ thể hôm nay', dòng chú thích 'MCY không tự ước tính hoặc gọi đó là tiến bộ'.
  - *Diễn giải:* Giữ đúng quy tắc trung thực của sản phẩm và giọng 'không phán xét' của brand; không tạo áp lực streak.
  - *Khuyến nghị:* Giữ nguyên. (công sức S)
  - *Bằng chứng:* assets/S1-ui-brand/jr390-0.png; brand/BRAND_GUIDELINES.md:101

- **F-S1-05 · Check-in có bản đồ cơ thể lẫn danh sách vùng, chân trang cố định nền đặc** (S3, bằng chứng A, ảnh hưởng N2, N3)
  - *Quan sát:* Màn check-in có bộ đếm Thân mình/Tay/Chân, hình cơ thể nhìn từ sau, danh sách 'Hoặc chọn một vùng' có chữ, trạng thái chung 'Bình thường/Mệt/Khó chịu', ghi chú 'Đây không phải đánh giá sức khỏe', chân trang 'Tìm bài phù hợp' nền đặc có lề, không đè nội dung.
  - *Diễn giải:* Hai đường vào (chạm hình / chọn chữ) đúng design system; chân trang không che nội dung cuộn.
  - *Khuyến nghị:* Giữ nguyên; xem F-S1-21 về chồng vùng chạm. (công sức S)
  - *Bằng chứng:* assets/S1-ui-brand/ci390-0.png; design-system/DESIGN_SYSTEM.md:54-55

- **F-S1-06 · Màu, serif Source Serif 4 và dấu tiếng Việt nhất quán, không thấy lỗi cắt dấu** (S3, bằng chứng A, ảnh hưởng N1, N2, N3)
  - *Quan sát:* Trên mọi màn đã chụp (390, 360, 375, 320, 1280) nền ngà, chữ xanh rừng, CTA đất nung, tiêu đề serif lớn, dòng gọn; các dấu chồng (ổ, ề, ẩ, ạ) trong 'Một chút thời gian cho chính mình', 'Chuyển động cổ và lưng trên', 'Hành trình của bạn' hiển thị đủ, không bị cắt hay đè dòng. Mục tiêu bấm chính ≥48 px (nút 48, thẻ vùng 64, tab dưới 61).
  - *Diễn giải:* Cảm giác 'yên, sạch, có chủ đích' đúng lời hứa thương hiệu và khác biệt rõ với giao diện thể hình tông nóng.
  - *Khuyến nghị:* Giữ nguyên token; mở rộng sang các trang công khai (F-S1-19). (công sức S)
  - *Bằng chứng:* assets/S1-ui-brand/home390-0.png; assets/S1-ui-brand/kp390-0.png; assets/S1-ui-brand/jr390-0.png

- **F-S1-07 · Biểu tượng ứng dụng và màn khởi động Android khớp bản vẽ gốc Khoảng mở** (S3, bằng chứng A, ảnh hưởng N1)
  - *Quan sát:* ic_launcher (xxxhdpi) là nền xanh rừng với cung hở và chấm ở góc trên-phải; splash dọc là cung xanh + chấm trên nền ngà; cả hai khớp brand/assets/mark-forest.svg (cung hở bên phải, chấm góc trên-phải).
  - *Diễn giải:* Người cài từ Play thấy nhận diện nhất quán từ biểu tượng tới màn chào trong ứng dụng.
  - *Khuyến nghị:* Giữ nguyên. (công sức S)
  - *Bằng chứng:* android/app/src/main/res/mipmap-xxxhdpi/ic_launcher.png; android/app/src/main/res/drawable-port-xxhdpi/splash.png; brand/assets/mark-forest.svg

- **F-S1-08 · Khám phá có một CTA chính rõ (Bắt đầu ngày 1) và bộ lọc nhanh** (S3, bằng chứng A, ảnh hưởng N1, N3)
  - *Quan sát:* Thẻ '7 ngày làm quen' đứng đầu với nút đất nung 'Bắt đầu ngày 1' và nút phụ 'Xem cả chương trình'; bên dưới là 'Tìm nhanh một bài', có gợi ý 'Cuộn xuống để xem thêm'; ba nhóm khoá học có số bài và nhãn 'Miễn phí'.
  - *Diễn giải:* Người mới có lối đi có hướng dẫn (7 ngày) và người đã biết mình cần gì có bộ lọc; thông tin 'miễn phí' hiện sớm, giảm rào cản.
  - *Khuyến nghị:* Giữ nguyên. (công sức S)
  - *Bằng chứng:* assets/S1-ui-brand/kp390-0.png; assets/S1-ui-brand/kp390-1.png


## 3. Phát hiện theo màn hình

### Màn chào

- **F-S1-10 · Lối phụ 'Tạo tài khoản', 'Đăng nhập' và công tắc 'VI / EN*' quá nhỏ** (S2, bằng chứng A, ảnh hưởng N1, N2)
  - *Quan sát:* Đo ở 390×844: 'Tạo tài khoản' 88×32 px chữ 11 px; 'Đăng nhập' 74×32 px chữ 11 px; 'VI / EN*' 60×32 px chữ 10 px. Dòng ghi chú dưới cùng cũng cỡ nhỏ và xám.
  - *Diễn giải:* Dưới mức 44 pt/48 dp mà design system đặt làm mục tiêu và chữ 10–11 px khó đọc với người 40–60 tuổi; người đã có tài khoản là nhóm quay lại, dễ bấm trượt.
  - *Khuyến nghị:* Nâng vùng chạm tối thiểu 44–48 px (có thể giữ chữ, chỉ nới padding) và chữ ≥12–13 px cho hai lối phụ; chỉnh 'VI / EN*' tương tự. (công sức S)
  - *Bằng chứng:* assets/S1-ui-brand/live390-welcome.png; design-system/DESIGN_SYSTEM.md:64; design-system/DESIGN_SYSTEM.md:29

- **F-S1-11 · Trên điện thoại hẹp/ngắn, dòng lợi ích chạy đè lên mặt và vai người mẫu** (S2, bằng chứng A, ảnh hưởng N1)
  - *Quan sát:* Ở 360×740, 375×667 và 320×568 các dòng 'Khám phá cơ thể…', 'Lắng nghe cơ thể…', 'Chọn lộ trình riêng…' (chữ 12 px) kéo tới sát hoặc qua khuôn mặt, tóc và vai; ở 390×844 thì còn khoảng trắng. Brand skill yêu cầu 'giữ wordmark trong vùng ảnh yên tĩnh, để chữ và ảnh co theo màn ngắn'.
  - *Diễn giải:* Máy tầm trung Android 360 px và iPhone SE là máy phổ biến của N1; chữ nhỏ đè ảnh làm giảm đọc và làm mất cảm giác 'yên'. Ba dòng lợi ích là câu Owner đã chốt: chỉ đề xuất chỉnh bố cục/ảnh, không sửa chữ.
  - *Khuyến nghị:* Dịch tâm ảnh sang phải/xuống hoặc thêm lớp mờ ngà nhẹ sau khối chữ ở viewport ≤375 px; kiểm lại ở 320, 360, 375, 390, 412. (công sức M, cần Owner)
  - *Bằng chứng:* assets/S1-ui-brand/m360-welcome.png; assets/S1-ui-brand/m320-welcome.png; .claude/skills/mcy-brand-ux/SKILL.md:24

- **F-S1-18 · Dấu Khoảng mở và chữ tên không tạo thành lock-up thống nhất** (S3, bằng chứng A, ảnh hưởng N1)
  - *Quan sát:* Dấu nằm phía trên, lệch phải khỏi mép trái của 'Một chút yoga' ở mọi viewport; không dùng logo-lockup-vi.svg theo mục 'Do' của hướng dẫn. Các màn trong app chỉ dùng chữ 'Một chút yoga' ở thanh trên.
  - *Diễn giải:* Nhận diện nhìn như hai mảnh rời. Mức độ nhẹ vì đây là mark làm việc chưa duyệt thương hiệu cuối.
  - *Khuyến nghị:* Căn dấu thẳng mép chữ hoặc dùng lock-up ngang đã có trong brand/assets. (công sức S, cần Owner)
  - *Bằng chứng:* assets/S1-ui-brand/m360-welcome.png; brand/BRAND_GUIDELINES.md:22-33

### Hôm nay

- **F-S1-12 · Hôm nay không có nút chính nền đặc; 'Bắt đầu check-in' chỉ là chữ liên kết, ảnh lớn không bấm được** (S2, bằng chứng A, ảnh hưởng N1, N3)
  - *Quan sát:* Ở 390×844, vùng nhìn đầu tiên là tiêu đề serif lớn và thẻ Chút; các lựa chọn vùng là thẻ viền mảnh (hành động thật của màn), 'Tôi đang đau…' và 'Bắt đầu check-in' là chữ đất nung không nền. Ảnh lớn có chú thích 'Một bài học miễn phí, do bạn tự chọn' nằm trong một SPAN không phải nút (đã kiểm DOM), nhìn giống thẻ bấm.
  - *Diễn giải:* Màn chủ không có điểm nhấn hành động mạnh như welcome; ảnh lớn gợi ý bấm nhưng không phản hồi (vi phạm 'khả năng nhận biết' của Nielsen). Với N1 điều này làm 3 chạm kém rõ hơn thực tế.
  - *Khuyến nghị:* Làm rõ thứ bậc: giữ thẻ vùng là CTA, đưa 'Bắt đầu check-in' thành nút phụ có viền; biến ảnh thành lối vào thật (ví dụ mở 7 ngày) hoặc bỏ chú thích kiểu CTA. (công sức M, cần Owner)
  - *Bằng chứng:* assets/S1-ui-brand/home390-0.png; assets/S1-ui-brand/home390-1.png

### Hôm nay / Phát bài

- **F-S1-16 · Khi khung YouTube không tải được nhưng trình duyệt báo có mạng, màn phát là một khối tối trống, không thông báo** (S2, bằng chứng A, ảnh hưởng N1, N2, N3)
  - *Quan sát:* Sau khi bấm 'Phát', khung video là khối xanh đen trống ≥16 s, không có chữ giải thích hay nút thử lại; chỉ có nút 'Bài tiếp'. Mã chỉ hiện thông báo 'Chưa có mạng nên chưa phát được video' khi navigator.onLine=false hoặc iframe chưa kích hoạt sự kiện load sau 12 s. GIỚI HẠN: đây là môi trường chặn YouTube (iframe có thể đã báo load với trang lỗi), nên chưa xác nhận người dùng thật gặp đúng như vậy.
  - *Diễn giải:* Mạng 4G chập chờn, mạng công ty/trường chặn YouTube, hoặc WebView lỗi sẽ làm người dùng thấy 'app hỏng' đúng ở khoảnh khắc quan trọng nhất của luồng chính. Vi phạm Nielsen H1/H9 (trạng thái hệ thống, khôi phục lỗi).
  - *Khuyến nghị:* Thêm trạng thái 'Đang mở video…' và hết thời gian thì hiện thông báo + 'Thử lại'/'Mở trên YouTube', dựa trên tín hiệu player (onError/onReady) chứ không chỉ onLine. (công sức M)
  - *Bằng chứng:* assets/S1-ui-brand/videofail390-16s.png; src/screens/chut/ChutSequenceScreen.tsx:23; src/screens/chut/ChutSequenceScreen.tsx:194; src/screens/chut/ChutSequenceScreen.tsx:208

### Khám phá

- **F-S1-14 · Khám phá thiên về chữ: không ảnh/ảnh thu nhỏ khả dụng cho nhóm khoá và danh sách bài** (S2, bằng chứng A, ảnh hưởng N1, N3)
  - *Quan sát:* Ba thẻ nhóm khoá chỉ có vòng số (18, 13, 07) và chữ; danh sách 18 bài dùng ô nền sage đồng nhất với biểu tượng play. Ảnh thu nhỏ lấy từ i.ytimg.com (src/courses/lessonThumbnail.ts:2-5), host này bị chặn ở môi trường kiểm nên KHÔNG xác minh được hình thật người dùng sẽ thấy.
  - *Diễn giải:* Quyết định sản phẩm coi video là trọng tâm Khám phá nhưng trang không cho thấy khung hình nào. Nếu ảnh YouTube hiển thị thật thì bớt trống; nếu YouTube bị chặn/chậm thì danh sách là 18 ô giống hệt nhau, khó phân biệt. Điểm này cần kiểm trên thiết bị thật.
  - *Khuyến nghị:* Kiểm danh sách bài với mạng thật (CHƯA CHẠY ở đây). Cân nhắc ảnh bìa riêng cho 3 nhóm khoá và tiêu đề rút gọn, khác nhau để người dùng quét nhanh. (công sức M, cần Owner)
  - *Bằng chứng:* assets/S1-ui-brand/kp390-1.png; assets/S1-ui-brand/course390-1.png; src/courses/lessonThumbnail.ts:2-5

- **F-S1-27 · Nhóm chip bộ lọc trộn vùng cơ thể, 'Tư thế' và độ dài, không có nhãn nhóm; nút 'Video trước' bị vô hiệu lại nổi hơn 'Video tiếp theo'** (S3, bằng chứng A, ảnh hưởng N1, N3)
  - *Quan sát:* 'Tìm nhanh một bài' đặt cả 'Cổ và vai/Lưng/Hông và chân/Toàn thân', 'Tư thế' và 'Dưới 30 giây/30 giây – 1 phút' trong cùng một khối chip. Ở bài 1, 'Video trước' disabled nhưng nền sage đậm hơn nút 'Video tiếp theo' (nền ngà, đang bật).
  - *Diễn giải:* Người dùng khó hiểu 'Tư thế' là loại lọc nào; trạng thái vô hiệu trông như 'đang chọn' làm lệch tín hiệu. Nielsen H4/H6.
  - *Khuyến nghị:* Chia thành hàng có nhãn (Vùng · Độ dài · Loại); đổi kiểu disabled thành nhạt, không đậm. (công sức S)
  - *Bằng chứng:* assets/S1-ui-brand/kp390-0.png; assets/S1-ui-brand/course390-1.png

### Khám phá / Phát bài

- **F-S1-15 · Số thứ tự nội bộ của clip lộ ra tên bài và bị lặp** (S3, bằng chứng A, ảnh hưởng N1, N2)
  - *Quan sát:* Tên hiển thị dạng '06 · Chuyển động cổ và lưng trên' và dòng danh sách '01 · 0:43' ngay trên '01 · Thư giãn nhẹ'; có cặp gần trùng '06 · …' và '07 · … · bài ngắn'. Tiêu đề màn phát cũng mang tiền tố số.
  - *Diễn giải:* Số là mã nguồn clip chứ không phải thứ tự người học cần; lặp số làm danh sách dài trông như dữ liệu thô, giảm cảm giác 'chọn một chút'.
  - *Khuyến nghị:* Ẩn tiền tố số khỏi tiêu đề hiển thị (giữ ở dữ liệu), chỉ để thứ tự trong danh sách; đổi tên cặp 'bài ngắn' thành mô tả khác biệt. (công sức S, cần Owner)
  - *Bằng chứng:* assets/S1-ui-brand/course390-1.png; assets/S1-ui-brand/tap390-0.png

### Check-in

- **F-S1-21 · Vùng chạm của các điểm '+' trên hình cơ thể chồng lên nhau; nút phụ 'Chỉ ghi lại' trông như bị vô hiệu** (S2, bằng chứng A, ảnh hưởng N2, N3)
  - *Quan sát:* Đo 7 điểm '+' mỗi điểm 48×48 px nhưng cách nhau 16–37 px ở vùng cổ, vai, lưng trên, lưng dưới, mông nên các hộp chạm chồng nhau; quầng tròn mờ cũng chồng. 'Chỉ ghi lại' disabled, opacity 0.5, còn 'Tìm bài phù hợp' luôn bật ngay cả khi chưa chọn vùng. Có hai lối bỏ qua: 'Bỏ qua phần cảm nhận' và 'Bỏ qua ghi nhận cơ thể'.
  - *Diễn giải:* Chạm nhầm vùng cổ/vai gây bực và ghi sai dữ liệu tự báo; design system cấm vùng chạm kề nhau chồng lên. Nhãn hai lối bỏ qua gần giống nhau dễ gây rối. Danh sách chữ 'Hoặc chọn một vùng' là đường vòng tốt nhưng nằm sau màn cuộn.
  - *Khuyến nghị:* Chỉnh khoảng cách/kích thước điểm hoặc để người chạm chọn vùng gần nhất rồi hiện xác nhận; thống nhất một lối 'Bỏ qua'; nêu rõ vì sao 'Chỉ ghi lại' khoá (cần chọn vùng). (công sức M, cần Owner)
  - *Bằng chứng:* assets/S1-ui-brand/ci390-0.png; assets/S1-ui-brand/m320-checkin.png; design-system/DESIGN_SYSTEM.md:64

### Cá nhân

- **F-S1-09 · Tên tab 'Cá nhân' lệch với tài liệu và với lời trong app ('hồ sơ')** (S3, bằng chứng A, ảnh hưởng N1, N3)
  - *Quan sát:* Thanh dưới ghi 'Cá nhân', trong khi design system gọi tab thứ 4 là 'Hồ sơ' và nhiều dòng trong app nói 'Đăng nhập để lưu hồ sơ', 'Hồ sơ, lựa chọn quyền và check-in…' (Hôm nay, Cá nhân).
  - *Diễn giải:* Người dùng đọc 'hồ sơ' trong thông báo nhưng tìm tab 'Cá nhân'; nhỏ nhưng ảnh hưởng nhất quán thuật ngữ (S3-copy sẽ xét sâu hơn).
  - *Khuyến nghị:* Chọn một tên (Cá nhân hoặc Hồ sơ) và dùng thống nhất ở tab, tiêu đề màn và các dòng hướng dẫn; cập nhật design system nếu đổi. (công sức S, cần Owner)
  - *Bằng chứng:* assets/S1-ui-brand/pf390-0.png; design-system/DESIGN_SYSTEM.md:41; src/app/BottomNav.tsx:19

- **F-S1-13 · Hành động tài khoản chính của khách chỉ là một dòng chữ nhỏ** (S3, bằng chứng A, ảnh hưởng N1, N3)
  - *Quan sát:* Thẻ 'Lưu hành trình trên tài khoản của bạn' kết thúc bằng 'Tạo tài khoản hoặc đăng nhập' dạng chữ đất nung cỡ nhỏ, trong khi các mục menu bên dưới có độ nổi bật ngang hoặc hơn.
  - *Diễn giải:* Đây là điểm chuyển đổi khách → tài khoản; độ nổi thấp làm giảm đăng ký sau trải nghiệm (cần S4 đo phễu để xác nhận).
  - *Khuyến nghị:* Dùng nút phụ (viền) ≥48 px trong thẻ tài khoản; giữ nút nền đặc cho 'Trải nghiệm thử' ở chỗ khác. (công sức S)
  - *Bằng chứng:* assets/S1-ui-brand/pf390-0.png

### Đồng ý / quyền riêng tư

- **F-S1-20 · Công tắc đồng ý rất nhỏ, nhãn không nhất quán; khối chữ dày đặc** (S2, bằng chứng A, ảnh hưởng N1, N2, N3)
  - *Quan sát:* Bốn công tắc đo 56×30 px, chữ 9 px, không có role switch/checked (chỉ aria-pressed). Nhãn của mục AI là 'Đồng ý' (hành động) còn ba mục khác là 'Tắt' (trạng thái). Mục 'Dùng check-in với trợ lý AI' vẫn hiện trong khi toàn app ghi 'chưa dùng AI'. Chú thích 'bản rà soát, chưa phải văn bản pháp lý cuối cùng' dài và cỡ rất nhỏ.
  - *Diễn giải:* Đây là màn lòng tin; người 40–60 tuổi khó đọc chữ 9 px và dễ hiểu sai nút nào đang bật. Hiển thị lựa chọn AI khi AI chưa bật dễ gây hỏi ngược. Nhãn chưa-chốt có trên màn công khai là rủi ro uy tín (S3-copy/T2 đánh giá thêm).
  - *Khuyến nghị:* Dùng công tắc có nhãn trạng thái nhất quán (Bật/Tắt), tối thiểu 44 px, chữ ≥12 px; cân nhắc ẩn mục AI khi cổng AI đóng; tách phần giải thích thành dòng 'Xem chi tiết'. (công sức M, cần Owner)
  - *Bằng chứng:* assets/S1-ui-brand/consent390-1.png

### Màn chào / Tài khoản

- **F-S1-24 · Công tắc ngôn ngữ 'VI / EN*' và nhãn song ngữ lộ bản xem trước chưa hoàn chỉnh ra công khai** (S3, bằng chứng A, ảnh hưởng N1)
  - *Quan sát:* Welcome hiện chip 'VI / EN*' cỡ 10 px; bấm vào ra màn tiếng Anh gắn nhãn 'ENGLISH PREVIEW · SOME SCREENS REMAIN IN VIETNAMESE'. Màn tạo tài khoản có nhãn 'Ngôn ngữ email / Email language'.
  - *Diễn giải:* Quyết định Owner: production chỉ tiếng Việt, tiếng Anh là bản xem trước nội bộ. Việc để chip hiện ra cho khách tạo rủi ro: người dùng chuyển tiếng Anh và gặp màn lẫn ngôn ngữ ngay khi truyền thông. Không coi là lỗi triển khai.
  - *Khuyến nghị:* Owner cân nhắc ẩn chip ở production cho tới khi bản tiếng Anh hoàn chỉnh, hoặc chỉ hiện ở chế độ review. (công sức S, cần Owner)
  - *Bằng chứng:* assets/S1-ui-brand/live390-welcome.png; AGENTS.md (Release 1.0 scope: production Vietnamese-only)

### Trang công khai

- **F-S1-19 · Trang chính sách công khai dùng font 'Source Serif 4' nhưng không tải font, tiêu đề rơi về serif hệ thống** (S3, bằng chứng B, ảnh hưởng N1, N2)
  - *Quan sát:* privacy.html khai h1/h2 bằng 'Source Serif 4', Georgia, 'Times New Roman' nhưng không có @font-face; ảnh chụp trên máy kiểm cho tiêu đề mục (1., 2.…) dạng Times đậm, lệch giọng với ứng dụng. Brand cấm dựa vào serif hệ thống vì dấu chồng tiếng Việt bị tách rời trên Android.
  - *Diễn giải:* Trang này được Play và mạng xã hội trỏ tới; khác biệt font làm giảm độ tin cậy nhẹ và có thể làm hỏng dấu trên một số máy Android.
  - *Khuyến nghị:* Nhúng cùng bản subset Source Serif 4 hoặc đổi sang sans cho các trang tĩnh; kiểm trên Android thật. (công sức S)
  - *Bằng chứng:* public/privacy.html:14; public/privacy.html:15; assets/S1-ui-brand/privacy390.png; brand/BRAND_GUIDELINES.md:84

### Chia sẻ / OG

- **F-S1-25 · Ảnh xem trước khi chia sẻ (og-*.png) dùng dạng dấu khác bản gốc Khoảng mở** (S2, bằng chứng A, ảnh hưởng N1)
  - *Quan sát:* public/share/og-co-vai.png và og-toan-than.png vẽ một vòm cung đối xứng mở phía dưới với chấm tròn hồng đất nung nằm dưới giữa, cả logo nhỏ lẫn hình lớn; bản gốc (brand/assets/mark-forest.svg), icon Android và welcome là cung hở bên phải có chấm nhỏ ở góc trên-phải. Hướng dẫn: 'giữ hướng mở, vị trí chấm, không vẽ lại cho từng chỗ đặt'.
  - *Diễn giải:* Ảnh xem trước là bề mặt đầu tiên người dùng thấy khi link /tap/* được chia sẻ trên Zalo/Facebook; nhận diện lệch có thể làm người dùng nghĩ là hai thương hiệu và vi phạm quy tắc brand đã khai.
  - *Khuyến nghị:* Xuất lại 4 ảnh OG từ SVG gốc, giữ màu ivory trên xanh rừng, chấm không dùng màu lạ. (công sức S, cần Owner)
  - *Bằng chứng:* public/share/og-co-vai.png; public/share/og-toan-than.png; brand/assets/mark-forest.svg; brand/BRAND_GUIDELINES.md:33

- **F-S1-26 · Liên kết gốc (trang chủ) không có thẻ Open Graph/Twitter, chỉ các liên kết /tap/* có** (S2, bằng chứng B, ảnh hưởng N1)
  - *Quan sát:* index.html có description, theme-color, favicon nhưng không có og:title, og:image hay twitter:card (đã đọc đầu tệp); các trang public/tap/*.html có đủ og:image 1200×630. Quảng cáo và bài đăng thường trỏ về trang chủ.
  - *Diễn giải:* Dán link trang chủ vào mạng xã hội sẽ ra thẻ xem trước trống hoặc tự sinh, làm mất cơ hội gây ấn tượng bằng ảnh thương hiệu đã có.
  - *Khuyến nghị:* Thêm og:title/description/image/locale và twitter:card cho trang chủ (cùng bộ ảnh OG). (công sức S)
  - *Bằng chứng:* index.html:1-12; public/tap/co-vai.html:9-20

### Hình ảnh

- **F-S1-23 · Hình người mẫu chỉ một kiểu người (trẻ, dáng gầy) xuyên suốt; chưa thấy tài liệu nguồn gốc ảnh** (S3, bằng chứng A, ảnh hưởng N2)
  - *Quan sát:* Ảnh welcome, ảnh lớn Hôm nay và hình cơ thể đều cùng một mẫu nữ trẻ, dáng gầy. Hướng dẫn brand yêu cầu 'phạm vi cơ thể, độ tuổi, khả năng vận động đáng tin'. Trong brand/, design-system/ và các tệp trạng thái tôi duyệt không tìm thấy ghi chú nguồn gốc/giấy phép hoặc nhãn AI cho ảnh welcome (chưa kiểm kỹ toàn repo).
  - *Diễn giải:* N2 (40–60 tuổi, đau mỏi) có thể thấy mình không nằm trong hình ảnh; nguồn gốc ảnh quảng bá quan trọng khi chạy truyền thông. Đây là khoảng trống so với brand đã tự đặt, không phải lỗi.
  - *Khuyến nghị:* Bổ sung 1–2 ảnh đa dạng độ tuổi/dáng cho truyền thông và Khám phá; ghi nguồn gốc/giấy phép ảnh vào brand/. (công sức M, cần Owner)
  - *Bằng chứng:* assets/S1-ui-brand/live390-welcome.png; brand/BRAND_GUIDELINES.md:92-94

### Web máy tính 1280×900

- **F-S1-17 · Khung web trên máy tính: độ rộng nội dung đổi theo tab, thanh dưới kéo giãn, màn chào có chân trang lệch** (S2, bằng chứng A, ảnh hưởng N1, N3)
  - *Quan sát:* Ở 1280×900: Hôm nay và Hành trình dùng cột ~570 px ở giữa, Khám phá dùng ~1056 px; thanh tab dưới trải ~1200 px và ô tab đang chọn kéo thành ~300 px; trên màn chào, khối nút (hẹp hơn khung) nằm như một tấm trắng dưới ảnh, dấu Khoảng mở lệch phải so với mép chữ tên, chip 'VI / EN*' nổi giữa màn thay vì sát góc.
  - *Diễn giải:* Mạng xã hội và quảng cáo trỏ link mở trên máy tính; bố cục 'điện thoại phóng to' khiến web trông chưa hoàn thiện ngay ấn tượng đầu, dù chức năng dùng được.
  - *Khuyến nghị:* Giới hạn độ rộng cột đồng nhất (≈560–640 px), thu thanh tab về độ rộng cột, căn dấu Khoảng mở và chip ngôn ngữ vào khung chữ; giữ nguyên cho điện thoại. (công sức M, cần Owner)
  - *Bằng chứng:* assets/S1-ui-brand/d1280-welcome.png; assets/S1-ui-brand/d1280-home.png; assets/S1-ui-brand/d1280-kp.png

### Toàn cục

- **F-S1-22 · Cỡ chữ nhỏ lặp lại ở mọi màn: nhãn mục 10 px, tab dưới 11 px, chú thích 11–12 px** (S2, bằng chứng A, ảnh hưởng N2)
  - *Quan sát:* Đo ở màn Hôm nay (360 và 390): nhãn in hoa 10 px ('MỖI BUỔI BẮT ĐẦU TỪ HÔM NAY', 'BẠN SẼ ĐI QUA'), nhãn tab 11 px, mô tả thẻ 12 px, chú thích 11 px; welcome dùng 12 px cho ba câu lợi ích.
  - *Diễn giải:* Design system cho phép chú thích ≥11 px nhưng thân văn 14–16 px; người 40–60 tuổi (N2) và màn sáng ngoài trời khó đọc. Chưa xét cỡ chữ hệ thống lớn (S2-a11y).
  - *Khuyến nghị:* Nâng nhãn in hoa lên ≥12 px, tab ≥12 px, mô tả thẻ ≥13 px; kiểm ở cỡ chữ hệ thống 130%. (công sức S)
  - *Bằng chứng:* assets/S1-ui-brand/home390-0.png; design-system/DESIGN_SYSTEM.md:29

- **F-S1-28 · Một số tinh chỉnh chữ và biểu tượng nhỏ** (S3, bằng chứng A, ảnh hưởng N1, N2)
  - *Quan sát:* (a) Dòng 'Chào bạn. Hôm nay bạn muốn tập gì?' rơi chữ lẻ 'gì?' xuống dòng riêng ở 360, 375 và 390. (b) Biểu tượng tab 'Hành trình' là các vạch dọc, dễ đọc thành biểu đồ âm thanh/mã vạch (cần kiểm với người dùng, mức C). (c) Danh sách 'BẠN SẼ ĐI QUA' căn lệch giữa số lớn và dòng chữ. (d) Thẻ trong màn đồng ý dùng tiêu đề sans đậm thay vì serif như các thẻ khác.
  - *Diễn giải:* Các lệch nhỏ làm giảm độ tinh tế của một sản phẩm 'tinh giản, tĩnh tại'.
  - *Khuyến nghị:* Dùng text-wrap/ngắt dòng có kiểm soát; thử icon dạng đường cong/hoa văn khác cho Hành trình; căn baseline cho mục 01/02/03; thống nhất kiểu tiêu đề thẻ. (công sức S)
  - *Bằng chứng:* assets/S1-ui-brand/home390-1.png; assets/S1-ui-brand/home390-0.png; assets/S1-ui-brand/consent390-1.png

- **F-S1-29 · Vi tương tác và chuyển cảnh chưa được đo** (S3, bằng chứng B, ảnh hưởng N1, N2, N3)
  - *Quan sát:* Chỉ có ảnh tĩnh nên không đánh giá được độ mượt chuyển cảnh, phản hồi khi chạm hay bản vẽ cung khi mở. Mã có 14 quy tắc prefers-reduced-motion trong src và hiệu ứng chuyển trạng thái trên tab dưới (src/app/styles/p09-L0260.css:2).
  - *Diễn giải:* Không kết luận tốt hay xấu; điểm 6 chỉ dựa vào mã và ảnh tĩnh.
  - *Khuyến nghị:* Quay video 10 s trên máy Android 13 tầm trung và iPhone iOS 15 thật (CHƯA CHẠY). (công sức S)
  - *Bằng chứng:* src/app/styles/p09-L0260.css:2


## 4. Nielsen 10 heuristics (vi phạm và điểm tốt, có ảnh)

| Heuristic | Nhận xét | Finding | Ảnh |
|---|---|---|---|
| H1 Hiển thị trạng thái hệ thống | Yếu ở khung video lỗi/chậm | F-S1-16 | assets/S1-ui-brand/videofail390-16s.png |
| H2 Khớp thế giới thực | Số mã clip lộ trong tên bài | F-S1-15 | assets/S1-ui-brand/course390-1.png |
| H3 Kiểm soát và tự do | Tốt: nút quay lại, 'Dừng chuỗi', chuyển tự động có 3 giây để dừng | F-S1-02 | assets/S1-ui-brand/tap390-0.png |
| H4 Nhất quán | Nhãn công tắc 'Đồng ý' và 'Tắt'; font trang công khai; kiểu disabled | F-S1-20, F-S1-19, F-S1-27 | assets/S1-ui-brand/consent390-1.png |
| H5 Ngăn lỗi | Tốt ở màn 'đau'; vùng chạm chồng ở check-in | F-S1-03, F-S1-21 | assets/S1-ui-brand/pain390-0.png |
| H6 Nhận biết hơn ghi nhớ | Chip lọc chưa nhóm; icon Hành trình mơ hồ | F-S1-27, F-S1-28 | assets/S1-ui-brand/kp390-0.png |
| H7 Linh hoạt và hiệu quả | Tốt: bộ lọc nhanh, 7 ngày, liên kết chia sẻ mở thẳng chuỗi | F-S1-08 | assets/S1-ui-brand/kp390-0.png |
| H8 Thẩm mỹ tối giản | Tốt ở Hôm nay/Hành trình; dày ở màn đồng ý | F-S1-04, F-S1-20 | assets/S1-ui-brand/consent390-1.png |
| H9 Giúp khôi phục lỗi | Video không có 'Thử lại' trong tình huống đo | F-S1-16 | assets/S1-ui-brand/videofail390-16s.png |
| H10 Trợ giúp | CHƯA CHẠY nội dung 'Hướng dẫn và liên hệ' (chỉ thấy lối vào) | — | assets/S1-ui-brand/pf390-0.png |

## 5. Quyết định đã chốt và sở thích cá nhân (phân loại)
- *Lệch brand đã khai (bằng chứng A/B):* F-S1-18 (lock-up), F-S1-19 (font trang tĩnh), F-S1-25 (dấu ở ảnh OG), F-S1-23 (đa dạng ảnh), F-S1-20/F-S1-21 (vùng chạm).
- *Quyết định Owner, chỉ ghi rủi ro:* F-S1-24 (`decision-risk`, chip VI/EN). Ba dòng lợi ích welcome là chữ đã chốt: F-S1-11 chỉ đề xuất đổi bố cục/ảnh, **không** đổi chữ.
- *Sở thích cá nhân (mức C, đã nhẹ tay):* biểu tượng tab Hành trình (F-S1-28b) và độ nổi của 'Bắt đầu check-in' (F-S1-12) cần kiểm với người dùng thật trước khi coi là lỗi.

## 6. Trước khi truyền thông cần sửa vs để sau
| Cần sửa trước (rẻ, rủi ro thấp, tác động ấn tượng đầu) | Finding | Kênh |
|---|---|---|
| Thông báo và 'Thử lại' khi khung video không tải | F-S1-16 | K-web, K-and-closed, K-and-prod |
| Xuất lại ảnh OG theo dấu gốc + thêm thẻ OG cho trang chủ | F-S1-25, F-S1-26 | K-web (quảng cáo, chia sẻ) |
| Nới vùng chạm và chữ cho 'Tạo tài khoản', 'Đăng nhập', 'VI / EN*' | F-S1-10 | tất cả |
| Công tắc đồng ý: cỡ, nhãn nhất quán, ẩn mục AI khi cổng đóng | F-S1-20 | tất cả (lòng tin) |
| Cân lại bố cục web máy tính (độ rộng cột, thanh tab, chân trang welcome) | F-S1-17 | K-web |
| Chữ welcome đè ảnh ở ≤375 px (chỉ đổi bố cục/ảnh) | F-S1-11 | tất cả |

| Để sau (kiểm soát được, sửa trong lúc truyền thông thử) | Finding |
|---|---|
| Làm rõ thứ bậc Hôm nay, ảnh lớn thành lối vào thật | F-S1-12 |
| Nút chuyển đổi tài khoản ở Cá nhân | F-S1-13 |
| Ảnh bìa/ảnh thu nhỏ Khám phá và ẩn số mã clip | F-S1-14, F-S1-15 |
| Chồng vùng chạm hình cơ thể, thống nhất lối bỏ qua | F-S1-21 |
| Cỡ chữ nhỏ toàn cục | F-S1-22 |
| Đa dạng ảnh người mẫu, ghi nguồn gốc ảnh | F-S1-23 |
| Font trang tĩnh, lock-up, chip lọc, tinh chỉnh chữ | F-S1-18, F-S1-19, F-S1-27, F-S1-28 |
| Quay video đo vi tương tác trên thiết bị thật | F-S1-29 |

## 7. Giới hạn bằng chứng và điều có thể sai
- Môi trường chặn `i.ytimg.com` và `youtube.com`: danh sách bài chỉ thấy ô thay thế; tôi không biết ảnh thật trông thế nào. F-S1-14 và F-S1-16 vì vậy được ghi là `gap`/`defect` có giới hạn, chưa kết luận mạnh hơn.
- Bản chạy ở chế độ khách không backend: dòng 'Backend chưa kết nối…' ở màn tạo tài khoản là hiệu ứng của môi trường, **không** tính là lỗi.
- Đo cỡ chữ/vùng chạm bằng `getBoundingClientRect` và `getComputedStyle` trên Chromium Linux; Safari iOS và WebView Android có thể khác.
- Ảnh xem trước OG chỉ xem 2 trong 4 tệp (co-vai, toan-than); hai tệp còn lại (lung, hong-chan) cùng thư mục và cùng mẫu thiết kế nhưng chưa mở.

```json
{
 "agent": "S1-ui-brand",
 "model": "sonnet",
 "evidence_scope": "Ảnh chụp thật bản dựng cục bộ (Vite dev, chế độ khách, không backend) ở 390×844, 360×740, 375×667, 320×568, 1280×900 và đối chiếu bản live (màn chào + Khám phá, giống hệt); đo DOM bằng Playwright; đọc mã/brand. Không kiểm: đăng nhập, đồng bộ, dữ liệu thật, ảnh YouTube thật, iPhone/Android thật, TalkBack, chuyển cảnh.",
 "scores": {
  "1 Phân cấp thị giác và một CTA chính": {
   "score": 3.0,
   "evidence": [
    "F-S1-01",
    "F-S1-08",
    "F-S1-12",
    "F-S1-13"
   ]
  },
  "2 Nhất quán brand (màu, serif, khoảng thở)": {
   "score": 3.0,
   "evidence": [
    "F-S1-06",
    "F-S1-07",
    "F-S1-18",
    "F-S1-19",
    "F-S1-25"
   ]
  },
  "3 Bố cục và mật độ (điện thoại hẹp / máy tính)": {
   "score": 3.0,
   "evidence": [
    "F-S1-11",
    "F-S1-17",
    "F-S1-22"
   ]
  },
  "4 Chữ Việt có dấu": {
   "score": 3.5,
   "evidence": [
    "F-S1-06",
    "F-S1-19"
   ]
  },
  "5 Hình ảnh, ảnh thu nhỏ, nhãn AI": {
   "score": 2.5,
   "evidence": [
    "F-S1-14",
    "F-S1-23",
    "F-S1-25"
   ]
  },
  "6 Vi tương tác, chuyển cảnh, phản hồi chạm": {
   "score": 3.0,
   "evidence": [
    "F-S1-29",
    "F-S1-27"
   ]
  },
  "7 Trạng thái rỗng / lỗi / tải": {
   "score": 2.5,
   "evidence": [
    "F-S1-04",
    "F-S1-16"
   ]
  },
  "8 Nielsen 10 heuristics": {
   "score": 3.0,
   "evidence": [
    "F-S1-03",
    "F-S1-16",
    "F-S1-20",
    "F-S1-27"
   ]
  }
 },
 "channel_view": {
  "K-web": "conditional",
  "K-and-closed": "go",
  "K-and-prod": "conditional"
 },
 "findings": [
  {
   "id": "F-S1-01",
   "title": "Màn chào có một CTA duy nhất, rõ và đúng thương hiệu",
   "severity": "S3",
   "evidence_grade": "A",
   "affected": [
    "N1",
    "N2"
   ],
   "type": "strength",
   "observation": "Ở 390×844 màn chào có đúng một nút nền đất nung 'Trải nghiệm thử' (350×48 px, chữ ngà #FFFCF7 trên #8E4B35), khối tên + khẩu hiệu bằng serif, ba dòng lợi ích và ảnh chân dung ánh sáng cửa sổ. Hai lối phụ (Tạo tài khoản, Đăng nhập) tách khỏi CTA chính.",
   "interpretation": "Người mới nhìn một lần là biết bấm đâu để bắt đầu mà không cần tạo tài khoản; đúng quy tắc 'một CTA chính mỗi màn' của design system.",
   "recommendation": "Giữ nguyên bố cục CTA; chỉ xử lý các điểm F-S1-10 và F-S1-11.",
   "effort": "S",
   "needs_owner": false,
   "evidence": [
    "assets/S1-ui-brand/live390-welcome.png",
    "design-system/DESIGN_SYSTEM.md:22"
   ]
  },
  {
   "id": "F-S1-02",
   "title": "Đường vào bài đầu tiên đúng 3 chạm và màn phát gọn",
   "severity": "S3",
   "evidence_grade": "A",
   "affected": [
    "N1"
   ],
   "type": "strength",
   "observation": "Welcome → 'Trải nghiệm thử' (1) → thẻ 'Cổ và vai' (2) → 'Phát' (3). Màn phát có tiêu đề bài, 'Bài 1 trên 4', thời gian còn lại, nút 'Phát' đất nung giữa khung video, lối 'Dừng chuỗi' luôn thấy.",
   "interpretation": "Mục tiêu 'bắt đầu bài trong ≤3 chạm' đạt về mặt giao diện (bản local; đã đối chiếu bản live ở màn chào và Khám phá, giống hệt).",
   "recommendation": "Giữ nguyên; bổ sung trạng thái lỗi video (F-S1-16).",
   "effort": "S",
   "needs_owner": false,
   "evidence": [
    "assets/S1-ui-brand/tap390-0.png",
    "src/screens/chut/ChutSequenceScreen.tsx:243-249"
   ]
  },
  {
   "id": "F-S1-03",
   "title": "Màn 'Tôi đang đau hoặc khó chịu' đặt an toàn lên trước, rõ nguồn nội dung",
   "severity": "S3",
   "evidence_grade": "A",
   "affected": [
    "N2"
   ],
   "type": "strength",
   "observation": "Nhãn 'Câu cố định · không do AI viết', câu 'Nếu bạn đang đau hoặc khó chịu, hãy dừng lại và nghỉ. Mình không thay được người hướng dẫn.', một nút đất nung 'Tìm cơ sở y tế gần nhất', mục 'Bài nhẹ' thu gọn và nút phụ 'Về Hôm nay'.",
   "interpretation": "Người thận trọng thấy lời dừng-và-đi-khám trước khi thấy bài tập; chữ serif lớn dễ đọc, không dùng ngôn ngữ chữa bệnh.",
   "recommendation": "Giữ nguyên. Cân nhắc giảm khoảng trống dưới màn (nửa dưới trống) để không trông 'cụt'.",
   "effort": "S",
   "needs_owner": false,
   "evidence": [
    "assets/S1-ui-brand/pain390-0.png"
   ]
  },
  {
   "id": "F-S1-04",
   "title": "Trạng thái rỗng của Hành trình trung thực, ấm và có một hành động tiếp theo",
   "severity": "S3",
   "evidence_grade": "A",
   "affected": [
    "N3",
    "N2"
   ],
   "type": "strength",
   "observation": "Dải tuần 'Tuần này chưa có buổi tập nào. Một chút là đủ.' không phạt, thẻ 'Chưa có bản ghi nào' kèm nút 'Ghi nhận cơ thể hôm nay', dòng chú thích 'MCY không tự ước tính hoặc gọi đó là tiến bộ'.",
   "interpretation": "Giữ đúng quy tắc trung thực của sản phẩm và giọng 'không phán xét' của brand; không tạo áp lực streak.",
   "recommendation": "Giữ nguyên.",
   "effort": "S",
   "needs_owner": false,
   "evidence": [
    "assets/S1-ui-brand/jr390-0.png",
    "brand/BRAND_GUIDELINES.md:101"
   ]
  },
  {
   "id": "F-S1-05",
   "title": "Check-in có bản đồ cơ thể lẫn danh sách vùng, chân trang cố định nền đặc",
   "severity": "S3",
   "evidence_grade": "A",
   "affected": [
    "N2",
    "N3"
   ],
   "type": "strength",
   "observation": "Màn check-in có bộ đếm Thân mình/Tay/Chân, hình cơ thể nhìn từ sau, danh sách 'Hoặc chọn một vùng' có chữ, trạng thái chung 'Bình thường/Mệt/Khó chịu', ghi chú 'Đây không phải đánh giá sức khỏe', chân trang 'Tìm bài phù hợp' nền đặc có lề, không đè nội dung.",
   "interpretation": "Hai đường vào (chạm hình / chọn chữ) đúng design system; chân trang không che nội dung cuộn.",
   "recommendation": "Giữ nguyên; xem F-S1-21 về chồng vùng chạm.",
   "effort": "S",
   "needs_owner": false,
   "evidence": [
    "assets/S1-ui-brand/ci390-0.png",
    "design-system/DESIGN_SYSTEM.md:54-55"
   ]
  },
  {
   "id": "F-S1-06",
   "title": "Màu, serif Source Serif 4 và dấu tiếng Việt nhất quán, không thấy lỗi cắt dấu",
   "severity": "S3",
   "evidence_grade": "A",
   "affected": [
    "N1",
    "N2",
    "N3"
   ],
   "type": "strength",
   "observation": "Trên mọi màn đã chụp (390, 360, 375, 320, 1280) nền ngà, chữ xanh rừng, CTA đất nung, tiêu đề serif lớn, dòng gọn; các dấu chồng (ổ, ề, ẩ, ạ) trong 'Một chút thời gian cho chính mình', 'Chuyển động cổ và lưng trên', 'Hành trình của bạn' hiển thị đủ, không bị cắt hay đè dòng. Mục tiêu bấm chính ≥48 px (nút 48, thẻ vùng 64, tab dưới 61).",
   "interpretation": "Cảm giác 'yên, sạch, có chủ đích' đúng lời hứa thương hiệu và khác biệt rõ với giao diện thể hình tông nóng.",
   "recommendation": "Giữ nguyên token; mở rộng sang các trang công khai (F-S1-19).",
   "effort": "S",
   "needs_owner": false,
   "evidence": [
    "assets/S1-ui-brand/home390-0.png",
    "assets/S1-ui-brand/kp390-0.png",
    "assets/S1-ui-brand/jr390-0.png"
   ]
  },
  {
   "id": "F-S1-07",
   "title": "Biểu tượng ứng dụng và màn khởi động Android khớp bản vẽ gốc Khoảng mở",
   "severity": "S3",
   "evidence_grade": "A",
   "affected": [
    "N1"
   ],
   "type": "strength",
   "observation": "ic_launcher (xxxhdpi) là nền xanh rừng với cung hở và chấm ở góc trên-phải; splash dọc là cung xanh + chấm trên nền ngà; cả hai khớp brand/assets/mark-forest.svg (cung hở bên phải, chấm góc trên-phải).",
   "interpretation": "Người cài từ Play thấy nhận diện nhất quán từ biểu tượng tới màn chào trong ứng dụng.",
   "recommendation": "Giữ nguyên.",
   "effort": "S",
   "needs_owner": false,
   "evidence": [
    "android/app/src/main/res/mipmap-xxxhdpi/ic_launcher.png",
    "android/app/src/main/res/drawable-port-xxhdpi/splash.png",
    "brand/assets/mark-forest.svg"
   ]
  },
  {
   "id": "F-S1-08",
   "title": "Khám phá có một CTA chính rõ (Bắt đầu ngày 1) và bộ lọc nhanh",
   "severity": "S3",
   "evidence_grade": "A",
   "affected": [
    "N1",
    "N3"
   ],
   "type": "strength",
   "observation": "Thẻ '7 ngày làm quen' đứng đầu với nút đất nung 'Bắt đầu ngày 1' và nút phụ 'Xem cả chương trình'; bên dưới là 'Tìm nhanh một bài', có gợi ý 'Cuộn xuống để xem thêm'; ba nhóm khoá học có số bài và nhãn 'Miễn phí'.",
   "interpretation": "Người mới có lối đi có hướng dẫn (7 ngày) và người đã biết mình cần gì có bộ lọc; thông tin 'miễn phí' hiện sớm, giảm rào cản.",
   "recommendation": "Giữ nguyên.",
   "effort": "S",
   "needs_owner": false,
   "evidence": [
    "assets/S1-ui-brand/kp390-0.png",
    "assets/S1-ui-brand/kp390-1.png"
   ]
  },
  {
   "id": "F-S1-09",
   "title": "Tên tab 'Cá nhân' lệch với tài liệu và với lời trong app ('hồ sơ')",
   "severity": "S3",
   "evidence_grade": "A",
   "affected": [
    "N1",
    "N3"
   ],
   "type": "defect",
   "observation": "Thanh dưới ghi 'Cá nhân', trong khi design system gọi tab thứ 4 là 'Hồ sơ' và nhiều dòng trong app nói 'Đăng nhập để lưu hồ sơ', 'Hồ sơ, lựa chọn quyền và check-in…' (Hôm nay, Cá nhân).",
   "interpretation": "Người dùng đọc 'hồ sơ' trong thông báo nhưng tìm tab 'Cá nhân'; nhỏ nhưng ảnh hưởng nhất quán thuật ngữ (S3-copy sẽ xét sâu hơn).",
   "recommendation": "Chọn một tên (Cá nhân hoặc Hồ sơ) và dùng thống nhất ở tab, tiêu đề màn và các dòng hướng dẫn; cập nhật design system nếu đổi.",
   "effort": "S",
   "needs_owner": true,
   "evidence": [
    "assets/S1-ui-brand/pf390-0.png",
    "design-system/DESIGN_SYSTEM.md:41",
    "src/app/BottomNav.tsx:19"
   ]
  },
  {
   "id": "F-S1-10",
   "title": "Lối phụ 'Tạo tài khoản', 'Đăng nhập' và công tắc 'VI / EN*' quá nhỏ",
   "severity": "S2",
   "evidence_grade": "A",
   "affected": [
    "N1",
    "N2"
   ],
   "type": "defect",
   "observation": "Đo ở 390×844: 'Tạo tài khoản' 88×32 px chữ 11 px; 'Đăng nhập' 74×32 px chữ 11 px; 'VI / EN*' 60×32 px chữ 10 px. Dòng ghi chú dưới cùng cũng cỡ nhỏ và xám.",
   "interpretation": "Dưới mức 44 pt/48 dp mà design system đặt làm mục tiêu và chữ 10–11 px khó đọc với người 40–60 tuổi; người đã có tài khoản là nhóm quay lại, dễ bấm trượt.",
   "recommendation": "Nâng vùng chạm tối thiểu 44–48 px (có thể giữ chữ, chỉ nới padding) và chữ ≥12–13 px cho hai lối phụ; chỉnh 'VI / EN*' tương tự.",
   "effort": "S",
   "needs_owner": false,
   "evidence": [
    "assets/S1-ui-brand/live390-welcome.png",
    "design-system/DESIGN_SYSTEM.md:64",
    "design-system/DESIGN_SYSTEM.md:29"
   ]
  },
  {
   "id": "F-S1-11",
   "title": "Trên điện thoại hẹp/ngắn, dòng lợi ích chạy đè lên mặt và vai người mẫu",
   "severity": "S2",
   "evidence_grade": "A",
   "affected": [
    "N1"
   ],
   "type": "defect",
   "observation": "Ở 360×740, 375×667 và 320×568 các dòng 'Khám phá cơ thể…', 'Lắng nghe cơ thể…', 'Chọn lộ trình riêng…' (chữ 12 px) kéo tới sát hoặc qua khuôn mặt, tóc và vai; ở 390×844 thì còn khoảng trắng. Brand skill yêu cầu 'giữ wordmark trong vùng ảnh yên tĩnh, để chữ và ảnh co theo màn ngắn'.",
   "interpretation": "Máy tầm trung Android 360 px và iPhone SE là máy phổ biến của N1; chữ nhỏ đè ảnh làm giảm đọc và làm mất cảm giác 'yên'. Ba dòng lợi ích là câu Owner đã chốt: chỉ đề xuất chỉnh bố cục/ảnh, không sửa chữ.",
   "recommendation": "Dịch tâm ảnh sang phải/xuống hoặc thêm lớp mờ ngà nhẹ sau khối chữ ở viewport ≤375 px; kiểm lại ở 320, 360, 375, 390, 412.",
   "effort": "M",
   "needs_owner": true,
   "evidence": [
    "assets/S1-ui-brand/m360-welcome.png",
    "assets/S1-ui-brand/m320-welcome.png",
    ".claude/skills/mcy-brand-ux/SKILL.md:24"
   ]
  },
  {
   "id": "F-S1-12",
   "title": "Hôm nay không có nút chính nền đặc; 'Bắt đầu check-in' chỉ là chữ liên kết, ảnh lớn không bấm được",
   "severity": "S2",
   "evidence_grade": "A",
   "affected": [
    "N1",
    "N3"
   ],
   "type": "defect",
   "observation": "Ở 390×844, vùng nhìn đầu tiên là tiêu đề serif lớn và thẻ Chút; các lựa chọn vùng là thẻ viền mảnh (hành động thật của màn), 'Tôi đang đau…' và 'Bắt đầu check-in' là chữ đất nung không nền. Ảnh lớn có chú thích 'Một bài học miễn phí, do bạn tự chọn' nằm trong một SPAN không phải nút (đã kiểm DOM), nhìn giống thẻ bấm.",
   "interpretation": "Màn chủ không có điểm nhấn hành động mạnh như welcome; ảnh lớn gợi ý bấm nhưng không phản hồi (vi phạm 'khả năng nhận biết' của Nielsen). Với N1 điều này làm 3 chạm kém rõ hơn thực tế.",
   "recommendation": "Làm rõ thứ bậc: giữ thẻ vùng là CTA, đưa 'Bắt đầu check-in' thành nút phụ có viền; biến ảnh thành lối vào thật (ví dụ mở 7 ngày) hoặc bỏ chú thích kiểu CTA.",
   "effort": "M",
   "needs_owner": true,
   "evidence": [
    "assets/S1-ui-brand/home390-0.png",
    "assets/S1-ui-brand/home390-1.png"
   ]
  },
  {
   "id": "F-S1-13",
   "title": "Hành động tài khoản chính của khách chỉ là một dòng chữ nhỏ",
   "severity": "S3",
   "evidence_grade": "A",
   "affected": [
    "N1",
    "N3"
   ],
   "type": "defect",
   "observation": "Thẻ 'Lưu hành trình trên tài khoản của bạn' kết thúc bằng 'Tạo tài khoản hoặc đăng nhập' dạng chữ đất nung cỡ nhỏ, trong khi các mục menu bên dưới có độ nổi bật ngang hoặc hơn.",
   "interpretation": "Đây là điểm chuyển đổi khách → tài khoản; độ nổi thấp làm giảm đăng ký sau trải nghiệm (cần S4 đo phễu để xác nhận).",
   "recommendation": "Dùng nút phụ (viền) ≥48 px trong thẻ tài khoản; giữ nút nền đặc cho 'Trải nghiệm thử' ở chỗ khác.",
   "effort": "S",
   "needs_owner": false,
   "evidence": [
    "assets/S1-ui-brand/pf390-0.png"
   ]
  },
  {
   "id": "F-S1-14",
   "title": "Khám phá thiên về chữ: không ảnh/ảnh thu nhỏ khả dụng cho nhóm khoá và danh sách bài",
   "severity": "S2",
   "evidence_grade": "A",
   "affected": [
    "N1",
    "N3"
   ],
   "type": "gap",
   "observation": "Ba thẻ nhóm khoá chỉ có vòng số (18, 13, 07) và chữ; danh sách 18 bài dùng ô nền sage đồng nhất với biểu tượng play. Ảnh thu nhỏ lấy từ i.ytimg.com (src/courses/lessonThumbnail.ts:2-5), host này bị chặn ở môi trường kiểm nên KHÔNG xác minh được hình thật người dùng sẽ thấy.",
   "interpretation": "Quyết định sản phẩm coi video là trọng tâm Khám phá nhưng trang không cho thấy khung hình nào. Nếu ảnh YouTube hiển thị thật thì bớt trống; nếu YouTube bị chặn/chậm thì danh sách là 18 ô giống hệt nhau, khó phân biệt. Điểm này cần kiểm trên thiết bị thật.",
   "recommendation": "Kiểm danh sách bài với mạng thật (CHƯA CHẠY ở đây). Cân nhắc ảnh bìa riêng cho 3 nhóm khoá và tiêu đề rút gọn, khác nhau để người dùng quét nhanh.",
   "effort": "M",
   "needs_owner": true,
   "evidence": [
    "assets/S1-ui-brand/kp390-1.png",
    "assets/S1-ui-brand/course390-1.png",
    "src/courses/lessonThumbnail.ts:2-5"
   ]
  },
  {
   "id": "F-S1-15",
   "title": "Số thứ tự nội bộ của clip lộ ra tên bài và bị lặp",
   "severity": "S3",
   "evidence_grade": "A",
   "affected": [
    "N1",
    "N2"
   ],
   "type": "defect",
   "observation": "Tên hiển thị dạng '06 · Chuyển động cổ và lưng trên' và dòng danh sách '01 · 0:43' ngay trên '01 · Thư giãn nhẹ'; có cặp gần trùng '06 · …' và '07 · … · bài ngắn'. Tiêu đề màn phát cũng mang tiền tố số.",
   "interpretation": "Số là mã nguồn clip chứ không phải thứ tự người học cần; lặp số làm danh sách dài trông như dữ liệu thô, giảm cảm giác 'chọn một chút'.",
   "recommendation": "Ẩn tiền tố số khỏi tiêu đề hiển thị (giữ ở dữ liệu), chỉ để thứ tự trong danh sách; đổi tên cặp 'bài ngắn' thành mô tả khác biệt.",
   "effort": "S",
   "needs_owner": true,
   "evidence": [
    "assets/S1-ui-brand/course390-1.png",
    "assets/S1-ui-brand/tap390-0.png"
   ]
  },
  {
   "id": "F-S1-16",
   "title": "Khi khung YouTube không tải được nhưng trình duyệt báo có mạng, màn phát là một khối tối trống, không thông báo",
   "severity": "S2",
   "evidence_grade": "A",
   "affected": [
    "N1",
    "N2",
    "N3"
   ],
   "type": "defect",
   "observation": "Sau khi bấm 'Phát', khung video là khối xanh đen trống ≥16 s, không có chữ giải thích hay nút thử lại; chỉ có nút 'Bài tiếp'. Mã chỉ hiện thông báo 'Chưa có mạng nên chưa phát được video' khi navigator.onLine=false hoặc iframe chưa kích hoạt sự kiện load sau 12 s. GIỚI HẠN: đây là môi trường chặn YouTube (iframe có thể đã báo load với trang lỗi), nên chưa xác nhận người dùng thật gặp đúng như vậy.",
   "interpretation": "Mạng 4G chập chờn, mạng công ty/trường chặn YouTube, hoặc WebView lỗi sẽ làm người dùng thấy 'app hỏng' đúng ở khoảnh khắc quan trọng nhất của luồng chính. Vi phạm Nielsen H1/H9 (trạng thái hệ thống, khôi phục lỗi).",
   "recommendation": "Thêm trạng thái 'Đang mở video…' và hết thời gian thì hiện thông báo + 'Thử lại'/'Mở trên YouTube', dựa trên tín hiệu player (onError/onReady) chứ không chỉ onLine.",
   "effort": "M",
   "needs_owner": false,
   "evidence": [
    "assets/S1-ui-brand/videofail390-16s.png",
    "src/screens/chut/ChutSequenceScreen.tsx:23",
    "src/screens/chut/ChutSequenceScreen.tsx:194",
    "src/screens/chut/ChutSequenceScreen.tsx:208"
   ]
  },
  {
   "id": "F-S1-17",
   "title": "Khung web trên máy tính: độ rộng nội dung đổi theo tab, thanh dưới kéo giãn, màn chào có chân trang lệch",
   "severity": "S2",
   "evidence_grade": "A",
   "affected": [
    "N1",
    "N3"
   ],
   "type": "defect",
   "observation": "Ở 1280×900: Hôm nay và Hành trình dùng cột ~570 px ở giữa, Khám phá dùng ~1056 px; thanh tab dưới trải ~1200 px và ô tab đang chọn kéo thành ~300 px; trên màn chào, khối nút (hẹp hơn khung) nằm như một tấm trắng dưới ảnh, dấu Khoảng mở lệch phải so với mép chữ tên, chip 'VI / EN*' nổi giữa màn thay vì sát góc.",
   "interpretation": "Mạng xã hội và quảng cáo trỏ link mở trên máy tính; bố cục 'điện thoại phóng to' khiến web trông chưa hoàn thiện ngay ấn tượng đầu, dù chức năng dùng được.",
   "recommendation": "Giới hạn độ rộng cột đồng nhất (≈560–640 px), thu thanh tab về độ rộng cột, căn dấu Khoảng mở và chip ngôn ngữ vào khung chữ; giữ nguyên cho điện thoại.",
   "effort": "M",
   "needs_owner": true,
   "evidence": [
    "assets/S1-ui-brand/d1280-welcome.png",
    "assets/S1-ui-brand/d1280-home.png",
    "assets/S1-ui-brand/d1280-kp.png"
   ]
  },
  {
   "id": "F-S1-18",
   "title": "Dấu Khoảng mở và chữ tên không tạo thành lock-up thống nhất",
   "severity": "S3",
   "evidence_grade": "A",
   "affected": [
    "N1"
   ],
   "type": "defect",
   "observation": "Dấu nằm phía trên, lệch phải khỏi mép trái của 'Một chút yoga' ở mọi viewport; không dùng logo-lockup-vi.svg theo mục 'Do' của hướng dẫn. Các màn trong app chỉ dùng chữ 'Một chút yoga' ở thanh trên.",
   "interpretation": "Nhận diện nhìn như hai mảnh rời. Mức độ nhẹ vì đây là mark làm việc chưa duyệt thương hiệu cuối.",
   "recommendation": "Căn dấu thẳng mép chữ hoặc dùng lock-up ngang đã có trong brand/assets.",
   "effort": "S",
   "needs_owner": true,
   "evidence": [
    "assets/S1-ui-brand/m360-welcome.png",
    "brand/BRAND_GUIDELINES.md:22-33"
   ]
  },
  {
   "id": "F-S1-19",
   "title": "Trang chính sách công khai dùng font 'Source Serif 4' nhưng không tải font, tiêu đề rơi về serif hệ thống",
   "severity": "S3",
   "evidence_grade": "B",
   "affected": [
    "N1",
    "N2"
   ],
   "type": "defect",
   "observation": "privacy.html khai h1/h2 bằng 'Source Serif 4', Georgia, 'Times New Roman' nhưng không có @font-face; ảnh chụp trên máy kiểm cho tiêu đề mục (1., 2.…) dạng Times đậm, lệch giọng với ứng dụng. Brand cấm dựa vào serif hệ thống vì dấu chồng tiếng Việt bị tách rời trên Android.",
   "interpretation": "Trang này được Play và mạng xã hội trỏ tới; khác biệt font làm giảm độ tin cậy nhẹ và có thể làm hỏng dấu trên một số máy Android.",
   "recommendation": "Nhúng cùng bản subset Source Serif 4 hoặc đổi sang sans cho các trang tĩnh; kiểm trên Android thật.",
   "effort": "S",
   "needs_owner": false,
   "evidence": [
    "public/privacy.html:14",
    "public/privacy.html:15",
    "assets/S1-ui-brand/privacy390.png",
    "brand/BRAND_GUIDELINES.md:84"
   ]
  },
  {
   "id": "F-S1-20",
   "title": "Công tắc đồng ý rất nhỏ, nhãn không nhất quán; khối chữ dày đặc",
   "severity": "S2",
   "evidence_grade": "A",
   "affected": [
    "N1",
    "N2",
    "N3"
   ],
   "type": "defect",
   "observation": "Bốn công tắc đo 56×30 px, chữ 9 px, không có role switch/checked (chỉ aria-pressed). Nhãn của mục AI là 'Đồng ý' (hành động) còn ba mục khác là 'Tắt' (trạng thái). Mục 'Dùng check-in với trợ lý AI' vẫn hiện trong khi toàn app ghi 'chưa dùng AI'. Chú thích 'bản rà soát, chưa phải văn bản pháp lý cuối cùng' dài và cỡ rất nhỏ.",
   "interpretation": "Đây là màn lòng tin; người 40–60 tuổi khó đọc chữ 9 px và dễ hiểu sai nút nào đang bật. Hiển thị lựa chọn AI khi AI chưa bật dễ gây hỏi ngược. Nhãn chưa-chốt có trên màn công khai là rủi ro uy tín (S3-copy/T2 đánh giá thêm).",
   "recommendation": "Dùng công tắc có nhãn trạng thái nhất quán (Bật/Tắt), tối thiểu 44 px, chữ ≥12 px; cân nhắc ẩn mục AI khi cổng AI đóng; tách phần giải thích thành dòng 'Xem chi tiết'.",
   "effort": "M",
   "needs_owner": true,
   "evidence": [
    "assets/S1-ui-brand/consent390-1.png"
   ]
  },
  {
   "id": "F-S1-21",
   "title": "Vùng chạm của các điểm '+' trên hình cơ thể chồng lên nhau; nút phụ 'Chỉ ghi lại' trông như bị vô hiệu",
   "severity": "S2",
   "evidence_grade": "A",
   "affected": [
    "N2",
    "N3"
   ],
   "type": "defect",
   "observation": "Đo 7 điểm '+' mỗi điểm 48×48 px nhưng cách nhau 16–37 px ở vùng cổ, vai, lưng trên, lưng dưới, mông nên các hộp chạm chồng nhau; quầng tròn mờ cũng chồng. 'Chỉ ghi lại' disabled, opacity 0.5, còn 'Tìm bài phù hợp' luôn bật ngay cả khi chưa chọn vùng. Có hai lối bỏ qua: 'Bỏ qua phần cảm nhận' và 'Bỏ qua ghi nhận cơ thể'.",
   "interpretation": "Chạm nhầm vùng cổ/vai gây bực và ghi sai dữ liệu tự báo; design system cấm vùng chạm kề nhau chồng lên. Nhãn hai lối bỏ qua gần giống nhau dễ gây rối. Danh sách chữ 'Hoặc chọn một vùng' là đường vòng tốt nhưng nằm sau màn cuộn.",
   "recommendation": "Chỉnh khoảng cách/kích thước điểm hoặc để người chạm chọn vùng gần nhất rồi hiện xác nhận; thống nhất một lối 'Bỏ qua'; nêu rõ vì sao 'Chỉ ghi lại' khoá (cần chọn vùng).",
   "effort": "M",
   "needs_owner": true,
   "evidence": [
    "assets/S1-ui-brand/ci390-0.png",
    "assets/S1-ui-brand/m320-checkin.png",
    "design-system/DESIGN_SYSTEM.md:64"
   ]
  },
  {
   "id": "F-S1-22",
   "title": "Cỡ chữ nhỏ lặp lại ở mọi màn: nhãn mục 10 px, tab dưới 11 px, chú thích 11–12 px",
   "severity": "S2",
   "evidence_grade": "A",
   "affected": [
    "N2"
   ],
   "type": "defect",
   "observation": "Đo ở màn Hôm nay (360 và 390): nhãn in hoa 10 px ('MỖI BUỔI BẮT ĐẦU TỪ HÔM NAY', 'BẠN SẼ ĐI QUA'), nhãn tab 11 px, mô tả thẻ 12 px, chú thích 11 px; welcome dùng 12 px cho ba câu lợi ích.",
   "interpretation": "Design system cho phép chú thích ≥11 px nhưng thân văn 14–16 px; người 40–60 tuổi (N2) và màn sáng ngoài trời khó đọc. Chưa xét cỡ chữ hệ thống lớn (S2-a11y).",
   "recommendation": "Nâng nhãn in hoa lên ≥12 px, tab ≥12 px, mô tả thẻ ≥13 px; kiểm ở cỡ chữ hệ thống 130%.",
   "effort": "S",
   "needs_owner": false,
   "evidence": [
    "assets/S1-ui-brand/home390-0.png",
    "design-system/DESIGN_SYSTEM.md:29"
   ]
  },
  {
   "id": "F-S1-23",
   "title": "Hình người mẫu chỉ một kiểu người (trẻ, dáng gầy) xuyên suốt; chưa thấy tài liệu nguồn gốc ảnh",
   "severity": "S3",
   "evidence_grade": "A",
   "affected": [
    "N2"
   ],
   "type": "gap",
   "observation": "Ảnh welcome, ảnh lớn Hôm nay và hình cơ thể đều cùng một mẫu nữ trẻ, dáng gầy. Hướng dẫn brand yêu cầu 'phạm vi cơ thể, độ tuổi, khả năng vận động đáng tin'. Trong brand/, design-system/ và các tệp trạng thái tôi duyệt không tìm thấy ghi chú nguồn gốc/giấy phép hoặc nhãn AI cho ảnh welcome (chưa kiểm kỹ toàn repo).",
   "interpretation": "N2 (40–60 tuổi, đau mỏi) có thể thấy mình không nằm trong hình ảnh; nguồn gốc ảnh quảng bá quan trọng khi chạy truyền thông. Đây là khoảng trống so với brand đã tự đặt, không phải lỗi.",
   "recommendation": "Bổ sung 1–2 ảnh đa dạng độ tuổi/dáng cho truyền thông và Khám phá; ghi nguồn gốc/giấy phép ảnh vào brand/.",
   "effort": "M",
   "needs_owner": true,
   "evidence": [
    "assets/S1-ui-brand/live390-welcome.png",
    "brand/BRAND_GUIDELINES.md:92-94"
   ]
  },
  {
   "id": "F-S1-24",
   "title": "Công tắc ngôn ngữ 'VI / EN*' và nhãn song ngữ lộ bản xem trước chưa hoàn chỉnh ra công khai",
   "severity": "S3",
   "evidence_grade": "A",
   "affected": [
    "N1"
   ],
   "type": "decision-risk",
   "observation": "Welcome hiện chip 'VI / EN*' cỡ 10 px; bấm vào ra màn tiếng Anh gắn nhãn 'ENGLISH PREVIEW · SOME SCREENS REMAIN IN VIETNAMESE'. Màn tạo tài khoản có nhãn 'Ngôn ngữ email / Email language'.",
   "interpretation": "Quyết định Owner: production chỉ tiếng Việt, tiếng Anh là bản xem trước nội bộ. Việc để chip hiện ra cho khách tạo rủi ro: người dùng chuyển tiếng Anh và gặp màn lẫn ngôn ngữ ngay khi truyền thông. Không coi là lỗi triển khai.",
   "recommendation": "Owner cân nhắc ẩn chip ở production cho tới khi bản tiếng Anh hoàn chỉnh, hoặc chỉ hiện ở chế độ review.",
   "effort": "S",
   "needs_owner": true,
   "evidence": [
    "assets/S1-ui-brand/live390-welcome.png",
    "AGENTS.md (Release 1.0 scope: production Vietnamese-only)"
   ]
  },
  {
   "id": "F-S1-25",
   "title": "Ảnh xem trước khi chia sẻ (og-*.png) dùng dạng dấu khác bản gốc Khoảng mở",
   "severity": "S2",
   "evidence_grade": "A",
   "affected": [
    "N1"
   ],
   "type": "defect",
   "observation": "public/share/og-co-vai.png và og-toan-than.png vẽ một vòm cung đối xứng mở phía dưới với chấm tròn hồng đất nung nằm dưới giữa, cả logo nhỏ lẫn hình lớn; bản gốc (brand/assets/mark-forest.svg), icon Android và welcome là cung hở bên phải có chấm nhỏ ở góc trên-phải. Hướng dẫn: 'giữ hướng mở, vị trí chấm, không vẽ lại cho từng chỗ đặt'.",
   "interpretation": "Ảnh xem trước là bề mặt đầu tiên người dùng thấy khi link /tap/* được chia sẻ trên Zalo/Facebook; nhận diện lệch có thể làm người dùng nghĩ là hai thương hiệu và vi phạm quy tắc brand đã khai.",
   "recommendation": "Xuất lại 4 ảnh OG từ SVG gốc, giữ màu ivory trên xanh rừng, chấm không dùng màu lạ.",
   "effort": "S",
   "needs_owner": true,
   "evidence": [
    "public/share/og-co-vai.png",
    "public/share/og-toan-than.png",
    "brand/assets/mark-forest.svg",
    "brand/BRAND_GUIDELINES.md:33"
   ]
  },
  {
   "id": "F-S1-26",
   "title": "Liên kết gốc (trang chủ) không có thẻ Open Graph/Twitter, chỉ các liên kết /tap/* có",
   "severity": "S2",
   "evidence_grade": "B",
   "affected": [
    "N1"
   ],
   "type": "gap",
   "observation": "index.html có description, theme-color, favicon nhưng không có og:title, og:image hay twitter:card (đã đọc đầu tệp); các trang public/tap/*.html có đủ og:image 1200×630. Quảng cáo và bài đăng thường trỏ về trang chủ.",
   "interpretation": "Dán link trang chủ vào mạng xã hội sẽ ra thẻ xem trước trống hoặc tự sinh, làm mất cơ hội gây ấn tượng bằng ảnh thương hiệu đã có.",
   "recommendation": "Thêm og:title/description/image/locale và twitter:card cho trang chủ (cùng bộ ảnh OG).",
   "effort": "S",
   "needs_owner": false,
   "evidence": [
    "index.html:1-12",
    "public/tap/co-vai.html:9-20"
   ]
  },
  {
   "id": "F-S1-27",
   "title": "Nhóm chip bộ lọc trộn vùng cơ thể, 'Tư thế' và độ dài, không có nhãn nhóm; nút 'Video trước' bị vô hiệu lại nổi hơn 'Video tiếp theo'",
   "severity": "S3",
   "evidence_grade": "A",
   "affected": [
    "N1",
    "N3"
   ],
   "type": "defect",
   "observation": "'Tìm nhanh một bài' đặt cả 'Cổ và vai/Lưng/Hông và chân/Toàn thân', 'Tư thế' và 'Dưới 30 giây/30 giây – 1 phút' trong cùng một khối chip. Ở bài 1, 'Video trước' disabled nhưng nền sage đậm hơn nút 'Video tiếp theo' (nền ngà, đang bật).",
   "interpretation": "Người dùng khó hiểu 'Tư thế' là loại lọc nào; trạng thái vô hiệu trông như 'đang chọn' làm lệch tín hiệu. Nielsen H4/H6.",
   "recommendation": "Chia thành hàng có nhãn (Vùng · Độ dài · Loại); đổi kiểu disabled thành nhạt, không đậm.",
   "effort": "S",
   "needs_owner": false,
   "evidence": [
    "assets/S1-ui-brand/kp390-0.png",
    "assets/S1-ui-brand/course390-1.png"
   ]
  },
  {
   "id": "F-S1-28",
   "title": "Một số tinh chỉnh chữ và biểu tượng nhỏ",
   "severity": "S3",
   "evidence_grade": "A",
   "affected": [
    "N1",
    "N2"
   ],
   "type": "defect",
   "observation": "(a) Dòng 'Chào bạn. Hôm nay bạn muốn tập gì?' rơi chữ lẻ 'gì?' xuống dòng riêng ở 360, 375 và 390. (b) Biểu tượng tab 'Hành trình' là các vạch dọc, dễ đọc thành biểu đồ âm thanh/mã vạch (cần kiểm với người dùng, mức C). (c) Danh sách 'BẠN SẼ ĐI QUA' căn lệch giữa số lớn và dòng chữ. (d) Thẻ trong màn đồng ý dùng tiêu đề sans đậm thay vì serif như các thẻ khác.",
   "interpretation": "Các lệch nhỏ làm giảm độ tinh tế của một sản phẩm 'tinh giản, tĩnh tại'.",
   "recommendation": "Dùng text-wrap/ngắt dòng có kiểm soát; thử icon dạng đường cong/hoa văn khác cho Hành trình; căn baseline cho mục 01/02/03; thống nhất kiểu tiêu đề thẻ.",
   "effort": "S",
   "needs_owner": false,
   "evidence": [
    "assets/S1-ui-brand/home390-1.png",
    "assets/S1-ui-brand/home390-0.png",
    "assets/S1-ui-brand/consent390-1.png"
   ]
  },
  {
   "id": "F-S1-29",
   "title": "Vi tương tác và chuyển cảnh chưa được đo",
   "severity": "S3",
   "evidence_grade": "B",
   "affected": [
    "N1",
    "N2",
    "N3"
   ],
   "type": "gap",
   "observation": "Chỉ có ảnh tĩnh nên không đánh giá được độ mượt chuyển cảnh, phản hồi khi chạm hay bản vẽ cung khi mở. Mã có 14 quy tắc prefers-reduced-motion trong src và hiệu ứng chuyển trạng thái trên tab dưới (src/app/styles/p09-L0260.css:2).",
   "interpretation": "Không kết luận tốt hay xấu; điểm 6 chỉ dựa vào mã và ảnh tĩnh.",
   "recommendation": "Quay video 10 s trên máy Android 13 tầm trung và iPhone iOS 15 thật (CHƯA CHẠY).",
   "effort": "S",
   "needs_owner": false,
   "evidence": [
    "src/app/styles/p09-L0260.css:2"
   ]
  }
 ],
 "not_run": [
  "Ảnh thu nhỏ YouTube thật (host i.ytimg.com và youtube bị chặn ở môi trường kiểm)",
  "Phát video thật và đo độ giật/độ trễ",
  "Màn đồng ý trong luồng tạo tài khoản thật (cần backend; chỉ xem bản trong Cá nhân > Quyền riêng tư)",
  "Giao diện giảng viên staff.html (thuộc P4-staff)",
  "Chuyển cảnh, vi tương tác, reduced-motion, ảnh động mở màn",
  "Thiết bị thật: iPhone iOS 15, Android 13 tầm trung, cỡ chữ hệ thống lớn, chế độ tối/độ sáng ngoài trời",
  "Trang Hướng dẫn và liên hệ, Thông tin cá nhân, màn lỗi mạng của đăng nhập",
  "Nội dung màn tiếng Anh đầy đủ (chỉ xem màn chào bản EN)"
 ]
}
```
