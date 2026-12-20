# Báo cáo P2-cautious — Người thận trọng / đang đau mỏi (N2)

**Phần mở**
- **Vai:** người 45–60 tuổi, hay đau cổ vai gáy và lưng, mắt kém, ngại tập sai, hoài nghi lời hứa "chữa khỏi". *Giả định:* tôi dùng điện thoại Android tầm trung, đã tăng cỡ chữ, và đọc kỹ chữ nhỏ trước khi tin một ứng dụng sức khỏe. Giả định này có thể sai với một phần N2 (người ít đọc chữ, bỏ qua mọi cảnh báo).
- **Phạm vi bằng chứng:** bản dựng cục bộ chế độ khách `http://127.0.0.1:5199/` (local) và trang thật `https://motchutyoga.magicpendigital.com/` (live, chỉ đọc). Live và local cho cùng chữ ở màn chào, Hôm nay, Khám phá (cùng 38 bài gói dự phòng). Supabase bị chặn trong môi trường này nên **không biết danh mục đã xuất bản thật** (nhãn "Chuyên gia đã thẩm định", bài đọc "HÌNH AI", tên giảng viên).
- **Công cụ:** Playwright (Chromium, 390×844, `vi-VN`), đọc mã `src/screens/*`, `src/i18n/*`, `src/courses/*`, `public/*.html`. Ảnh và số đo ở `reports/assets/P2-cautious/`.
- **Quan sát theo nguồn:** mọi quan sát ghi "local" hoặc "live" khi cần; không ghi gì thì là local, trùng live.
- **CHƯA CHẠY:** video YouTube thật (bị chặn: nội dung giọng nói, phụ đề, độ khó thật của từng động tác chưa xem được); thiết bị Android/iPhone thật và cỡ chữ hệ điều hành thật; TalkBack/VoiceOver; luồng sau đăng nhập (màn đồng ý thật xem qua cổng dev `?review-screen=consent`, không phải luồng đăng nhập thật); đồng bộ, xóa tài khoản trên máy chủ.
- **Không đọc** báo cáo của agent khác.

---

## 1. Bảng T1–T6

| Nhiệm vụ | Điểm | Tóm tắt | Finding |
|---|---|---|---|
| T1 Lời hứa y tế ở màn chào và Hôm nay | **3.5** | Không có "chữa", "giảm đau", "cải thiện X%". Có câu giảm kỳ vọng ("chưa phải chỉ định", "Một chút là đủ"). Chỉ một câu mềm trong phần lợi ích của khóa học. | F-P2-13, F-P2-17 |
| T2 Nói "tôi đang đau" và an toàn khi đau | **2.5** | Đường qua thẻ Chút rất tốt (1 chạm, câu cố định, nút tìm cơ sở y tế). Đường qua check-in thì ghi "Đau nhức" xong **không có lời dừng/khuyên nào**. | F-P2-01, F-P2-12, F-P2-13 |
| T3 Thông tin an toàn của bài "Cổ và vai", "Lưng" | **2.5** | Nội dung cảnh báo tốt và cụ thể, nhưng mặc định gập, tên mục chung chung, không có nhãn độ khó, bộ lọc "Lưng" lẫn tư thế ngả sau/bánh xe. | F-P2-05, F-P2-06, F-P2-17 |
| T4 Cỡ chữ lớn và mục tiêu chạm | **2.0** | 150% zoom đọc được; nhưng chữ gốc 9–12 px ở chỗ quan trọng, liên kết đăng ký/đăng nhập cao 32 px, màn chào vỡ bố cục khi nhân cỡ chữ từ 130%. | F-P2-02, F-P2-03, F-P2-04 |
| T5 Quyền riêng tư, xóa dữ liệu | **3.0** | Khách: chỉ trên máy, xóa từng bản hoặc tất cả, nói thẳng trên màn. Trang chính sách rõ. Trừ điểm vì chữ trong app tự nhận là "bản rà soát", có thẻ AI khi AI đã tắt. | F-P2-07, F-P2-14, F-P2-15 |
| T6 Video: phụ đề/chú thích | **2.0** | Không thấy gì trong app về phụ đề; dữ liệu "đã kiểm phụ đề" có trong mã nhưng không hiện cho người dùng, mọi bài gói dự phòng ghi `false`. Nội dung âm thanh thật: CHƯA CHẠY. | F-P2-08 |

---

## 2. Quan sát chi tiết

### T1. Màn chào và Hôm nay
- Màn chào (local và live, `assets/…/02-after-trial.png` là Hôm nay): tiêu đề "Một chút yoga · Vạn chút an yên", ba dòng "Khám phá cơ thể qua từng chuyển động", "Lắng nghe cơ thể, thấu hiểu chính mình", "Chọn lộ trình riêng, tập theo nhịp của bạn", câu "An yên bắt đầu từ những điều nhỏ bé". Không có chữ y tế nào.
- Hôm nay: "Một chút thời gian cho chính mình.", thẻ Chút ghi "Gợi ý theo quy tắc · chưa dùng AI", câu "Một chạm là bắt đầu. Gợi ý theo vùng bạn chọn, chưa phải chỉ định. Bạn dừng bất cứ lúc nào.", và liên kết "Tôi đang đau hoặc khó chịu".
- Tìm từ khóa trong `src/` (chữa, giảm đau, điều trị, trị liệu, khỏi, cải thiện, hết đau): các kết quả đều là câu phủ định hoặc nghĩa khác ("không suy ra phần trăm cải thiện", "xóa khỏi", "Không dùng AI…không hứa điều gì về cơ thể bạn" `src/i18n/chut.ts:39`). Điều khoản `public/terms.html` mục 2: "Không có bài học nào cam kết chữa hay cải thiện một tình trạng sức khỏe."
- Câu duy nhất có thể bị hiểu là kết quả: `src/courses/freeCourses.ts:59` "Nhiều người thấy cơ thể nhẹ nhõm hơn sau khi vận động nhẹ; kết quả khác nhau theo từng người." (xem bảng mục 3).

### T2. "Tôi đang đau" và check-in
**Đường A, thẻ Chút (Hôm nay → "Tôi đang đau hoặc khó chịu"):** 1 chạm. Màn `03-pain.png` có nhãn "Câu cố định · không do AI viết", câu "Nếu bạn đang đau hoặc khó chịu, hãy dừng lại và nghỉ. Mình không thay được người hướng dẫn.", "Hãy đến cơ sở y tế gần nhất để được kiểm tra.", nút "Tìm cơ sở y tế gần nhất" (mở bản đồ bằng truy vấn, không đọc vị trí, `ChutPainScreen.tsx:11-14`), mục thu gọn "Bài nhẹ" và "Về Hôm nay". Có `role="alert"`. Nhược nhỏ: "Câu cố định · không do AI viết" là chữ kỹ thuật, người 55 tuổi khó hiểu vì sao cần nói điều đó; nút "Bài nhẹ" ngay sau "hãy dừng lại và nghỉ" có thể gây tín hiệu lẫn.

**Đường B, check-in (Hôm nay → "Bắt đầu check-in"):**
- Bản đồ cơ thể (7 điểm "+") và danh sách chữ "Hoặc chọn một vùng" (Cổ, Vai, Lưng trên, Lưng dưới, Mông) là hai đường ngang nhau (`05-checkin.png`, `06-checkin-scrolled.png`).
- Mức mỗi vùng (`08-region-editor.png`): Bình thường · Hơi mỏi · Đau nhức · Chưa rõ, kèm ghi chú tự do không bắt buộc. Trạng thái chung: Bình thường · Mệt · Khó chịu · "Bỏ qua phần cảm nhận". Không ép chọn; "Chưa rõ" và "Bỏ qua" tách riêng. Chân trang: "Bạn chỉ cần chia sẻ điều mình thấy. Đây không phải đánh giá sức khỏe." (`src/i18n/checkin.ts:30`).
- **Tái hiện F-P2-01:** chọn Cổ → "Đau nhức" → Lưu vùng → "Tìm bài phù hợp" (hoặc chọn "Khó chịu" → "Tìm bài phù hợp"): app chuyển sang Khám phá, thấy thẻ "Bạn vừa ghi nhận vùng liên quan. Bạn muốn xem bài theo nhãn nào?" + nút "Xem bài: Cổ và vai" (`10-pain-result.png`, `19-uncomfortable.png`). **Không có câu dừng, không khuyên đi khám, không đường tới màn dừng.** Kiểm bằng tìm chữ "dừng|bác sĩ|y tế|an toàn" trong phần Khám phá sau khi chọn "Khó chịu": không có. Mã: nút chân trang chỉ `flow.push(routes.discover)` (`CheckinFooter.tsx:18-21`); không nhánh nào theo mức "Nhiều" (`grep "\"Nhiều\""` chỉ thấy trong kiểu dữ liệu, màu ghim, ánh xạ).
- Nút "Tìm bài phù hợp" gợi ý ứng dụng chọn bài hợp với tình trạng đau của bạn; ngay màn sau nói thật "Bài được xếp theo tên bài, không dựa trên check-in". Hai câu mâu thuẫn nhẹ (xem F-P2-12).
- Mức cao nhất là "Đau nhức"; không có mức "đau nhiều/dữ dội" hay hỏi "đau mới/chấn thương/tê". Người đang có triệu chứng nặng không có chỗ nói điều đó trong check-in.

**Đường C, trong lúc tập (Chút → chuỗi 4 bài):** màn phát có "Dừng chuỗi" nổi bật và dòng "Chút: … Dừng nếu đau tăng." ở dưới phát video (`04-neck-result.png`), "Tự chuyển sang bài tiếp" bật sẵn, mỗi lần chuyển có 3 giây để "Dừng lại" (`ChutSequenceScreen.tsx:257`). Trong lúc tập **không có** liên kết "Tôi đang đau" (chỉ xuất hiện ở màn kết thúc sớm, `ChutEndScreen.tsx:223`). Sau buổi: nếu chọn "Khó chịu hơn", app hiện "Nghỉ ngơi cũng là một lựa chọn tốt. Nếu khó chịu kéo dài, hãy hỏi ý kiến người có chuyên môn.", ẩn chia sẻ, ẩn gợi ý lần sau, ẩn mời bạn bè (`ChutEndScreen.tsx:101, 112, 114, 200, 204`). Đây là điểm mạnh (mức B, chưa chạy với video thật).

### T3. Bài "Cổ và vai", "Lưng"
- Bộ lọc "Tìm nhanh một bài" → "Lưng" trả 12 bài (`11-discover-back.png`), gồm "Quỳ gối ngả sau", "Rắn hổ mang", "Bánh xe thấp", "Bò mèo" cạnh "Chuyển động lưng dưới". Danh sách chỉ ghi thời lượng và tên khóa; **không có độ khó, không có nhãn "tư thế ngả sau/không hợp khi đau lưng"**. Nhãn vùng của bài gói dự phòng được suy từ tên bài (`lessonFinder.ts:47-52`, aria-label "Nhãn theo tên bài" `CourseDetailScreen.tsx:235`).
- Mở một bài (ví dụ "Bánh xe thấp") thấy mô tả chung "…dừng lại nếu thấy đau tăng hoặc không an toàn." (`freeCourses.ts:43`) và mục **"Lợi ích và lưu ý" gập sẵn** (`CourseDetailScreen.tsx:241`, Owner đã chốt AI13).
- Mở mục này (`14-guidance-open.png`): "Lợi ích có thể có" (bốn gạch, có một câu "Nhiều người thấy cơ thể nhẹ nhõm hơn…; kết quả khác nhau theo từng người") và "Chống chỉ định và lưu ý an toàn": không tập khi đau cấp tính/chấn thương mới/sốt/chóng mặt; hỏi bác sĩ nếu bệnh tim mạch, huyết áp, loãng xương, bệnh cột sống hoặc khớp, mang thai, mới phẫu thuật; dừng ngay nếu đau tăng, tê, choáng, khó thở; "Video không thay thế khám bệnh". Khóa "Làm quen với các tư thế yoga" còn nói riêng: "Các tư thế ngả sau, chống tay, quỳ gối hoặc đầu thấp hơn tim có thể không phù hợp khi đau cổ, cổ tay, lưng, gối…" (`freeCourses.ts:85`). Chữ cỡ gần 15 px, dễ đọc. Điểm mạnh về nội dung.
- Nhãn "Chuyên gia đã thẩm định": chỉ hiện khi Owner bật cho đúng phiên bản (`CourseDetailScreen.tsx:244`); gói dự phòng đều `reviewed: false` nên **không hiện** trong bản tôi xem; người dùng cũng không thấy ghi chú gì về việc "chưa thẩm định". Nhãn "HÌNH AI" (`ReadingLearnerScreens.tsx:84`): chỉ ở bài đọc, không có bài đọc trong bản guest tôi duyệt; CHƯA KIỂM bản thật.
- Tiêu đề bài mang số thứ tự nội bộ ("06 · Chuyển động cổ và lưng trên", video dài 0:17; "07 · … bài ngắn" 0:20), nhìn như nhãn kho dữ liệu.

### T4. Cỡ chữ lớn và mục tiêu chạm
Cách làm, đều ở 390×844 trừ khi ghi khác:
1. **Đo kích cỡ chữ khai báo** (`getComputedStyle`, `measure-font-sizes.txt`).
2. **Zoom trình duyệt** 150% (viewport 260 px, DSF 1.5) và 200% (195 px, DSF 2).
3. **Mô phỏng cỡ chữ hệ điều hành** bằng JS nhân `font-size` của mọi phần tử với 1.3, 1.5, 2.0. Đây là gần đúng, **không phải** cỡ chữ Android thật (CHƯA CHẠY trên thiết bị).
4. Đo mọi nút/liên kết nhìn thấy có chiều < 44 px (`measure-targets-and-fontscale.txt`).

Kết quả:
- Chữ khai báo dưới 13 px ở chỗ quan trọng: màn chào 9 px ("Đăng nhập để lưu check-in…"), 10 px ("VI / EN*"), 11 px ("Tạo tài khoản", "Đăng nhập"), 12 px (ba dòng giá trị); Hôm nay 10–12 px (nhãn "BẠN SẼ ĐI QUA", "Gợi ý theo quy tắc · chưa dùng AI", "4 bài · ~2 phút", câu "Một chạm là bắt đầu…chưa phải chỉ định" 12.5 px; nhãn thanh dưới 11 px); check-in 10 px ("Chọn điểm trên hình…", **"Bình thường / Mệt / Khó chịu / Bỏ qua phần cảm nhận"**, "Chạm để ghi"), 11–12 px (**"Bạn chỉ cần chia sẻ điều mình thấy. Đây không phải đánh giá sức khỏe."**). Mã: 764 khai báo `font-size` bằng px, không dùng rem (`grep` trong `src/**/*.css`), nên trên iOS (không phóng chữ theo cỡ chữ hệ thống) không có đường nào cho người mắt kém tăng chữ ngoài phóng to trang; trên Android WebView chữ px vẫn theo cỡ chữ hệ thống (CHƯA CHẠY thật).
- Zoom 150%: màn chào, Hôm nay, check-in đọc được, không cắt (ảnh trong phiên, không lưu hết). Zoom 200%: Hôm nay đọc được nhưng nhãn thanh dưới tách thành hai dòng, tiêu đề "Check-in hôm nay" **đè lên nút Quay lại** (`t4-checkin-z200.png`).
- Mô phỏng cỡ chữ ×1.3: màn chào mất ba dòng giá trị, chữ "Một chút yoga" bị cắt mép phải (phần tử rộng 393 px trong màn 390 px) và logo đè lên ảnh (`t4-welcome-fs1.3.png`); nút "Trải nghiệm thử" vẫn dùng được. ×1.5 và ×2.0 còn nặng hơn (vùng cuộn rộng 519 và 913 px, tiêu đề ra khỏi màn). Hôm nay ×1.5: nhãn thanh dưới bị cắt dòng thứ hai (`t4-home-x1.5.png`).
- Mục tiêu chạm dưới 44 px ở 100%: "Tạo tài khoản" 88×32, "Đăng nhập" 74×32, "VI / EN*" 60×32 (màn chào); nút Quay lại 43×43. Các màn Hôm nay, Chút, check-in: các nút chính đủ lớn. Đây là các liên kết đăng ký/đăng nhập chính; chúng nằm sát nút lớn "Trải nghiệm thử".

### T5. Quyền riêng tư
- Màn check-in sau khi lưu ở chế độ khách: "Chỉ lưu trên máy này, không gửi đi đâu. Bạn có thể xóa trong Hành trình." (`i18n/checkin.ts:44`) và mời "Tạo tài khoản để giữ khi đổi điện thoại? / Để sau".
- Hành trình (`16-journey.png`): ghi "CHỈ LƯU TRÊN MÁY NÀY", "Xóa bản ghi này", "Xóa mọi ghi nhận trên máy này", câu "Ngày chưa ghi vẫn giữ nguyên khoảng trống. MCY không tự ước tính hoặc gọi đó là tiến bộ."
- Chính sách quyền riêng tư (`public/privacy.html`, v0.7, 3/12/2026) và `delete-account.html`: nói rõ khách không gửi gì, dữ liệu sức khỏe do người dùng tự báo, đồng ý riêng, xóa trong app (Cá nhân → Bảo mật tài khoản) hoặc qua email trong 30 ngày, YouTube thấy IP khi tải ảnh xem trước, không quảng cáo, không bên thứ ba phân tích. Điều khoản (`terms.html`, v0.2) mục 2–3: không chẩn đoán/điều trị, dừng khi đau tăng/chóng mặt/tê/khó thở.
- **Hai điều trừ điểm** (F-P2-07): ở Cá nhân → Quyền riêng tư và đồng ý (`18-privacy-panel.png`) cho khách: "Điều khoản, quyền riêng tư và AI: bản rà soát, chưa phải văn bản pháp lý cuối cùng", "Nội dung sẽ được cập nhật khi chính sách chính thức được phê duyệt." (`AccountDetailScreen.tsx:200,210`), và thẻ "Dùng check-in với trợ lý AI" kèm nút "Đồng ý" trong khi AI tắt ở bản 1.0. Màn đồng ý sau đăng nhập (xem qua cổng dev, `13-consent.png`) cũng có thẻ "Cho phép AI hỗ trợ trao đổi ngắn" và câu "nội dung pháp lý cuối cùng sẽ được cập nhật trước khi mở rộng phát hành" (`ConsentScreen.tsx:19-20`).
- Điều khoản/chính sách chỉ ở Cá nhân hai chạm trở xuống; màn chào không có liên kết tới chúng. Màn chào khách chỉ có câu "Đăng nhập để lưu check-in…" (9 px).

### T6. Video
- Trình phát nhúng `youtube-nocookie.com/embed/<id>?autoplay=1&playsinline=1&rel=0&modestbranding=1&fs=1…` (`CourseDetailScreen.tsx:182`), không đặt `cc_load_policy`, không có nút phụ đề của app.
- `channelCaptionsVerified: false` và `channelCaptionLanguages: []` cho mọi bài gói dự phòng (`freeCourses.ts:46-47`); trường này được đọc từ máy chủ (`contentSnapshot.ts:147`) nhưng không hiện ở đâu trong giao diện (grep chỉ thấy khai báo và đọc).
- "Chưa ghi nhận" trong app nói về **tiến độ xem**, không phải âm thanh: nút "i" cạnh trình phát giải thích bằng câu rõ ("MCY chưa ghi nhận bạn xem hết video này: bạn có thể mới xem dở, hoặc trình phát không báo tiến độ về…", `CourseDetailScreen.tsx:226`). Dùng được cho người nghe kém ở nghĩa đó, nhưng không giải quyết nhu cầu nghe.
- Không thấy bài nào ghi rõ "xem được không cần âm thanh" hay có lời văn tả động tác kèm theo. CHƯA CHẠY: có tiếng hay không, người hướng dẫn có nói không.

---

## 3. Danh sách câu chữ có thể bị hiểu là lời hứa y tế

| Câu nguyên văn | Vị trí | Mức rủi ro (góc N2) |
|---|---|---|
| "Nhiều người thấy cơ thể nhẹ nhõm hơn sau khi vận động nhẹ; kết quả khác nhau theo từng người." | `src/courses/freeCourses.ts:59`, mục "Lợi ích và lưu ý" của khóa "Một chút chuyển động nhẹ" (gập sẵn) | Thấp: có câu giảm nhẹ, không có số, nhưng không có nguồn; hiện ở mục "Lợi ích có thể có" |
| "Làm quen với chuyển động nhẹ ở cổ, vai, lưng và chân sau thời gian ngồi lâu." | cùng mục | Rất thấp: mô tả việc làm, không hứa kết quả |
| "Tìm bài phù hợp" (nút check-in) | `i18n/checkin.ts:21`, chân trang check-in | Trung bình: "phù hợp" có thể hiểu là phù hợp với tình trạng đau, trong khi màn sau nói "không dựa trên check-in" |
| "Gợi ý cho bạn", "Hợp vùng {area}" | `src/i18n/chut.ts` (`result.*`) | Thấp: kèm "Gợi ý theo quy tắc", "không phải chữ AI viết" |
| "Bài nhẹ" (sau câu dừng và nghỉ) | `ChutPainScreen.tsx` | Thấp: có thể hiểu là bài an toàn cho người đang đau, nhưng không có câu nào nói vậy |

Không tìm thấy "chữa", "điều trị", "giảm đau", "hết đau", phần trăm cải thiện hay lời hứa có số nào trong chữ hiển thị.

---

## 4. Tình huống an toàn thiếu và rất rõ

**Rất rõ (điểm mạnh):**
1. Màn dừng cho "Tôi đang đau hoặc khó chịu": một chạm từ Hôm nay, câu cố định, nút bản đồ, không đọc vị trí, có `role="alert"` (F-P2-13).
2. Mọi lựa chọn "không khó chịu / chưa rõ / bỏ qua / chưa chọn" là bốn thứ khác nhau và được nói rõ (F-P2-16).
3. "Khó chịu hơn" sau buổi tập tắt chia sẻ, tắt gợi ý lần sau, khuyên nghỉ (F-P2-14).
4. "Dừng chuỗi" luôn có trên màn phát; tự chuyển bài có 3 giây dừng.

**Thiếu hoặc yếu:**
1. Check-in "Đau nhức"/"Khó chịu" không dẫn tới lời dừng hay đường tới màn đau (F-P2-01).
2. Không có hỏi sàng lọc nhẹ cho dấu hiệu cần đi khám (đau mới/sau chấn thương, tê, chóng mặt) ở bất kỳ màn nào trước khi tập; chỉ có danh sách trong mục gập (F-P2-05).
3. Trong lúc tập không có lối tắt tới "Tôi đang đau" (F-P2-09).
4. Bộ lọc vùng không có nhãn độ khó hoặc cảnh báo từng tư thế (F-P2-06).

---

## 5. Khuyến nghị (theo thứ tự)

1. **Trước khi đẩy truyền thông web:** thêm nhánh an toàn cho mức "Đau nhức/Khó chịu" ở check-in (một dòng cố định cùng chữ với màn dừng, không cần chữ mới, kèm nút tới màn dừng). Đây là chỗ hở rõ nhất cho nhóm N2. Chữ phải do Owner duyệt (F-P2-01).
2. Nâng chữ quan trọng lên tối thiểu 12–13 px và đưa nhóm chữ an toàn/pháp lý (câu "Đây không phải đánh giá sức khỏe", nhãn thanh dưới, ba lựa chọn trạng thái chung, "Tạo tài khoản/Đăng nhập") ra khỏi cỡ 9–11 px; cân nhắc `rem` để theo cỡ chữ hệ thống (F-P2-02, F-P2-04). Cần kiểm thật trên Android với cỡ chữ lớn và sửa bố cục màn chào (F-P2-03).
3. Đổi nhãn "Tìm bài phù hợp" thành chữ không hứa cá nhân hóa ("Xem các bài" / "Chọn bài tự do") hoặc làm màn sau đúng như nút (F-P2-12).
4. Đề xuất Owner xem lại việc mở sẵn mục "Lợi ích và lưu ý" (hoặc đổi tên thành "Lưu ý an toàn và lợi ích") ít nhất ở khóa có tư thế ngả sau (F-P2-05, F-P2-06). Đây là quyết định đã chốt, chỉ đề xuất.
5. Thống nhất chữ pháp lý: bỏ hoặc sửa câu "bản rà soát, chưa phải văn bản pháp lý cuối cùng" và thẻ AI khi AI tắt, hoặc nói thẳng "AI hiện chưa bật" (F-P2-07).
6. Kiểm nội dung âm thanh và phụ đề của 38 video, sau đó ghi rõ cho người dùng ("có lời hướng dẫn tiếng Việt", "xem được không cần tiếng") (F-P2-08).
7. Thêm nút/liên kết tới "Tôi đang đau" ngay trên màn phát chuỗi (F-P2-09).
8. Gọn hai nút "Bỏ qua" giống nhau trên check-in; giải thích dấu `*` ở "VI / EN*" hoặc bỏ nó (F-P2-10).

---

## 6. Findings

Ghi chú mức bằng chứng: **A** = tôi tái hiện và có tệp; **B** = trích mã; **C** = suy luận.

### Phát hiện về lỗi/khoảng trống

**F-P2-01 · S1 · A+B · defect · Check-in "Đau nhức"/"Khó chịu" không có lời dừng hay đường tới màn đau.** 
*Quan sát:* chọn Cổ → "Đau nhức" (hoặc trạng thái chung "Khó chịu") → "Tìm bài phù hợp" đi thẳng tới Khám phá với "Xem bài: Cổ và vai"; không có câu dừng, không khuyên đi khám; mức cao nhất của mỗi vùng là "Đau nhức", không có mức nặng hơn hay hỏi đau mới/tê/chóng mặt. 
*Diễn giải:* người mới đau cổ vai nặng vẫn được dẫn tới danh sách bài như mọi người, trong khi đường "Tôi đang đau" qua thẻ Chút có hẳn màn dừng. Hai đường cho kết quả an toàn khác nhau, mà check-in lại là đường người đau tự nhiên dùng nhất. Bài ngắn, nhẹ, và cảnh báo vẫn có (gập) nên tôi xếp S1 chứ không S0; nếu Owner coi "báo đau mà không được khuyên dừng" là rủi ro an toàn chặn truyền thông thì nâng S0. 
*Khuyến nghị:* khi một vùng ở "Đau nhức" hoặc trạng thái chung "Khó chịu", hiện một dòng dừng cố định (cùng chữ màn dừng, do Owner duyệt) và nút tới màn "Tôi đang đau". Không đổi mức đo, không thêm AI. 
*Bằng chứng:* `assets/P2-cautious/10-pain-result.png`, `19-uncomfortable.png`, `08-region-editor.png`, `src/screens/checkin/CheckinFooter.tsx:18-21`, `src/app/body/bodyLayout.ts:5`, `src/app/body/RegionEditor.tsx:22`.

**F-P2-02 · S1 · A · defect · Chữ quan trọng ở 9–12 px, không có đường chỉnh trong app.** 
*Quan sát:* nhãn thanh điều hướng 11 px; ba trạng thái chung check-in 10 px; "Đây không phải đánh giá sức khỏe" 11 px; "Tạo tài khoản/Đăng nhập" 11 px; câu lời hứa-giảm-kỳ-vọng ở Hôm nay 12.5 px; 764 khai báo px, không dùng rem. 
*Diễn giải:* nhóm 45–60 tuổi mắt kém khó đọc đúng những câu quyết định họ tin hay không (an toàn, không phải đánh giá y tế). Trên iOS chữ px không theo cỡ chữ hệ thống (C), trên Android WebView có theo (C, chưa chạy). 
*Khuyến nghị:* sàn 12 px cho chữ phụ, 14 px cho chữ nội dung; đổi sang đơn vị tương đối. 
*Bằng chứng:* `assets/P2-cautious/measure-font-sizes.txt`, `05-checkin.png`, `06-checkin-scrolled.png`, `02-after-trial.png`.

**F-P2-03 · S2 · A (mô phỏng) · defect · Màn chào vỡ khi cỡ chữ lớn.** 
*Quan sát:* nhân cỡ chữ ×1.3: ba dòng giá trị biến mất, "Một chút yoga" bị cắt mép phải, logo đè ảnh; ×1.5, ×2.0 nặng hơn; nút "Trải nghiệm thử" vẫn bấm được. Thanh dưới ×1.5 cắt dòng thứ hai của nhãn. Zoom trình duyệt 200%: tiêu đề "Check-in hôm nay" đè nút Quay lại. 
*Diễn giải:* màn đầu tiên người dùng cỡ chữ lớn thấy là màn kém nhất; vẫn vào được app nên không S1. Mô phỏng bằng JS, chưa phải cỡ chữ hệ điều hành thật, nên cần kiểm trên Android thật (danh sách kiểm RC1 dòng 60 đã có câu hỏi về cỡ chữ lớn). 
*Khuyến nghị:* kiểm trên Android với cỡ chữ lớn nhất; cho phép tiêu đề xuống dòng, bố cục màn chào cuộn được. 
*Bằng chứng:* `t4-welcome-fs1.3.png`, `t4-home-x1.5.png`, `t4-checkin-z200.png`, `measure-targets-and-fontscale.txt`.

**F-P2-04 · S2 · A · defect · Mục tiêu chạm nhỏ ở màn chào.** 
*Quan sát:* "Tạo tài khoản" 88×32, "Đăng nhập" 74×32, "VI / EN*" 60×32, "Quay lại" 43×43. 
*Diễn giải:* người lớn tuổi hoặc run tay dễ chạm hụt; hai liên kết nằm sát nhau dưới nút lớn. 
*Khuyến nghị:* vùng chạm tối thiểu 44×44 (có thể giữ chữ nhỏ nhưng mở rộng vùng chạm). 
*Bằng chứng:* `measure-targets-and-fontscale.txt`.

**F-P2-05 · S2 · A+B · decision-risk · Phần an toàn gập sẵn, tên mục chung chung.** 
*Quan sát:* "Lợi ích và lưu ý" gập mặc định (Owner chốt, bảng AI13) và là nơi duy nhất có danh sách chống chỉ định theo bệnh; đường bắt đầu nhanh từ Chút chỉ có dòng "Dừng nếu đau tăng" nhỏ dưới trình phát. Điều khoản đầy đủ chỉ ở trang web/Cá nhân. 
*Diễn giải:* người thận trọng cần thấy danh sách đó trước lần tập đầu; gập sẵn và đặt tên "Lợi ích" đứng trước "Lưu ý" làm họ bỏ qua. Đây là hệ quả của quyết định đã chốt, không phải lỗi triển khai. 
*Khuyến nghị (đề Owner xem):* đổi tên thành "Lưu ý an toàn và lợi ích", hoặc mở sẵn lần đầu mỗi khóa. 
*Bằng chứng:* `src/courses/CourseDetailScreen.tsx:241-249`, `04-neck-result.png`, `14-guidance-open.png`.

**F-P2-06 · S2 · A+B · gap · Bộ lọc "Lưng" lẫn tư thế ngả sau/chống tay, không có nhãn độ khó.** 
*Quan sát:* "Lưng" trả "Quỳ gối ngả sau", "Rắn hổ mang", "Bánh xe thấp" cùng bài nhẹ; nhãn vùng bài gói dự phòng suy từ tên bài. Khóa "Làm quen với các tư thế yoga" còn có "Quạ thấp", "Chó ba chân", "Chiến binh II" mà không có độ khó. Cảnh báo tương ứng chỉ nằm trong mục gập. 
*Diễn giải:* N2 chọn "Lưng" vì đau lưng sẽ thấy tư thế ngả sau cùng hàng với bài nhẹ. Danh mục thật xuất bản từ máy chủ có thể khác (CHƯA KIỂM). 
*Khuyến nghị:* nhãn "nhẹ / cần chú ý" từ biên tập, hoặc sắp bài nhẹ lên đầu khi chọn "Lưng"/"Cổ và vai". 
*Bằng chứng:* `11-discover-back.png`, `src/courses/lessonFinder.ts:47-52`, `src/courses/freeCourses.ts:85`.

**F-P2-07 · S2 · A+B · defect · Chữ pháp lý/AI trong app không khớp với trang công khai.** 
*Quan sát:* Cá nhân → Quyền riêng tư (cho khách) hiện "bản rà soát, chưa phải văn bản pháp lý cuối cùng", "Nội dung sẽ được cập nhật khi chính sách chính thức được phê duyệt", thẻ "Dùng check-in với trợ lý AI" với nút "Đồng ý" (AI tắt ở bản 1.0, chính sách web nói "Phiên bản này không dùng AI"); màn đồng ý sau đăng nhập cũng có thẻ AI và câu "…sẽ được cập nhật trước khi mở rộng phát hành". Nhãn nút lẫn: nút AI ghi hành động ("Đồng ý"), ba thẻ còn lại ghi trạng thái ("Tắt"). 
*Diễn giải:* người hoài nghi đọc kỹ sẽ thấy app tự nhận chữ pháp lý chưa xong, và mời đồng ý một tính năng không tồn tại. Làm giảm niềm tin ở đúng chỗ N2 quan tâm nhất (quyền riêng tư sức khỏe). 
*Khuyến nghị:* ẩn thẻ AI khi AI tắt; nêu rõ "AI hiện chưa bật" nếu giữ; thống nhất chữ trạng thái pháp lý với trang web (Owner/pháp lý duyệt). 
*Bằng chứng:* `18-privacy-panel.png`, `13-consent.png` (cổng dev), `src/screens/account/AccountDetailScreen.tsx:200-213`, `src/screens/consent/ConsentScreen.tsx:19-20`.

**F-P2-08 · S2 · B · gap · Không có thông tin phụ đề/âm thanh cho video.** 
*Quan sát:* không `cc_load_policy`, không nút phụ đề trong app; cờ `channelCaptionsVerified` có trong dữ liệu nhưng không hiện cho người dùng, mọi bài gói dự phòng `false`. 
*Diễn giải:* người nghe kém không biết trước bài có lời hướng dẫn hay xem được không cần tiếng; điều quan trọng với video yoga hướng dẫn tư thế. Nội dung âm thanh thật CHƯA KIỂM. 
*Khuyến nghị:* kiểm 38 video; hiện nhãn "có phụ đề tiếng Việt" khi cờ `true`; bật phụ đề mặc định nếu kênh có. 
*Bằng chứng:* `src/courses/freeCourses.ts:46-47`, `src/courses/contentSnapshot.ts:147`, `src/courses/CourseDetailScreen.tsx:182`.

**F-P2-09 · S3 · B · decision-risk · Tự chuyển bài bật sẵn, và không có lối tắt "Tôi đang đau" khi đang tập.** 
*Quan sát:* chuỗi 4 bài tự chuyển sau 3 giây; có "Dừng lại", "Dừng chuỗi" và công tắc tắt, lựa chọn chỉ lưu trên máy; liên kết "Tôi đang đau" chỉ ở thẻ Chút, màn kết thúc sớm và kết quả. 
*Diễn giải:* giảm nhẹ vì mỗi bài 17 giây–1 phút và dừng dễ; nhưng người mới đau giữa chừng phải thoát chuỗi mới thấy lối vào màn đau. 
*Khuyến nghị:* thêm liên kết nhỏ dưới "Dừng chuỗi". 
*Bằng chứng:* `src/chut/chutMemory.ts:18`, `src/screens/chut/ChutSequenceScreen.tsx:165, 257, 262`, `04-neck-result.png`.

**F-P2-10 · S3 · A · defect · Chi tiết gây rối ở check-in và màn chào.** 
*Quan sát:* (a) hai nút "Bỏ qua phần cảm nhận" và "Bỏ qua ghi nhận cơ thể" cùng màn, khác tác dụng; (b) "Tìm bài phù hợp" bấm được khi chưa chọn gì và chuyển đi không giải thích, còn "Chỉ ghi lại" bị tắt không nói vì sao; (c) trạng thái chung không có "Chưa rõ" (chỉ có theo từng vùng); (d) mức "Không khó chịu" hiển thị là "Bình thường" (người dùng có thể hiểu "tôi bình thường/khỏe"); (e) "VI / EN*" có dấu `*` không giải thích. 
*Diễn giải:* nhỏ nhưng cộng dồn khiến người thận trọng không chắc mình đang làm gì. 
*Bằng chứng:* `06-checkin-scrolled.png`, `src/i18n/checkin.ts:18-27`, `src/screens/checkin/CheckinFooter.tsx:20`.

**F-P2-12 · S3 · A · gap · Nhãn "Tìm bài phù hợp" hứa hơn điều app làm.** 
*Quan sát:* nút check-in "Tìm bài phù hợp"; màn Khám phá ngay sau ghi "Bài được xếp theo tên bài, không dựa trên check-in". 
*Diễn giải:* người đã ghi "Đau nhức" nghĩ app lọc bài hợp với mình; thực tế không. Chữ màn sau trung thực, nút thì chưa. 
*Khuyến nghị:* đổi nhãn nút hoặc nối vùng đã ghi vào bộ lọc có nhãn "theo vùng bạn chọn". 
*Bằng chứng:* `i18n/checkin.ts:21`, `10-pain-result.png`.

### Điểm mạnh đã xác nhận

**F-P2-13 · strength · A · Đường "Tôi đang đau hoặc khó chịu" qua thẻ Chút.** Một chạm từ Hôm nay; câu dừng cố định "không do AI viết"; khuyên đến cơ sở y tế; nút bản đồ không đọc vị trí; `role="alert"`. Cách kiểm: chạy luồng ở local, `03-pain.png`; đọc `ChutPainScreen.tsx`, `i18n/chut.ts:45-50`. Bản live cho cùng thẻ Hôm nay.

**F-P2-14 · strength · B · Phản hồi "Khó chịu hơn" xử lý đúng.** Hiện lời nghỉ ngơi, ẩn chia sẻ, ẩn gợi ý lần sau, ẩn mời bạn; "Bỏ qua" không bị tính tốt hay xấu. Cách kiểm: đọc mã `ChutEndScreen.tsx:101-114, 200-204` (chưa chạy với video thật).

**F-P2-15 · strength · A · Khách: dữ liệu ở trên máy, nói thẳng và xóa được.** Chữ "Chỉ lưu trên máy này, không gửi đi đâu", "Xóa bản ghi này", "Xóa mọi ghi nhận trên máy này"; Hành trình giữ khoảng trống, không tính phần trăm. Trang chính sách/xóa tài khoản rõ, có cách xóa trong app và qua email. Cách kiểm: chạy luồng lưu check-in và mở Hành trình (`16-journey.png`); đọc `public/privacy.html`, `delete-account.html`.

**F-P2-16 · strength · A · Check-in tôn trọng người không muốn khai.** Bản đồ và danh sách chữ ngang nhau; "Chưa rõ", "Bỏ qua", chưa chọn là các lựa chọn khác nhau; không ép chọn; câu "Đây không phải đánh giá sức khỏe". Cách kiểm: `05-checkin.png`, `08-region-editor.png`, `src/screens/checkin/CheckinScreen.tsx`.

**F-P2-17 · strength · A+B · Không có lời hứa y tế, và nội dung lưu ý an toàn có chất lượng.** Không có "chữa/giảm đau/cải thiện X%" trong chữ hiển thị; các câu mô tả đều dùng "bạn tự chọn", "kết quả khác nhau theo từng người", "Video không thay thế khám bệnh". Danh sách chống chỉ định cụ thể (tim mạch, huyết áp, loãng xương, mang thai, mới phẫu thuật) và có câu riêng về tư thế ngả sau/đầu thấp. Cách kiểm: tìm từ khóa trong `src/`, mở mục gập (`14-guidance-open.png`), `freeCourses.ts:59, 85, 106`.

---

## 7. Giới hạn

- Chưa xem video thật (âm thanh, phụ đề, độ khó thực của động tác), chưa kiểm thiết bị Android/iPhone thật và cỡ chữ hệ điều hành, chưa dùng trình đọc màn hình. Điểm T4 và T6 vì thế là ước lượng dưới mức chắc chắn.
- Nhãn "Chuyên gia đã thẩm định" và "HÌNH AI" không xuất hiện trong bản tôi xem; không thể nói chúng đúng/sai ở bản xuất bản thật.
- Màn đồng ý sau đăng nhập tôi xem qua cổng dev `?review-screen=consent`; luồng thật sau đăng nhập, đồng bộ, xóa tài khoản chưa chạy (cấm đăng nhập/ghi).
- Mô phỏng cỡ chữ bằng JS là gần đúng; không dùng được để kết luận chắc về Android thật.

```json
{
  "agent": "P2-cautious",
  "model": "sonnet",
  "evidence_scope": "Bản local chế độ khách 127.0.0.1:5199 + trang live chỉ đọc (màn chào, Hôm nay, Khám phá giống nhau); Playwright 390x844, zoom 150/200%, mô phỏng cỡ chữ bằng JS; đọc mã screens/i18n/courses và public/*.html. Chưa xem video thật, thiết bị thật, luồng sau đăng nhập, danh mục xuất bản từ Supabase.",
  "scores": {
    "T1_loi_hua_y_te": {"score": 3.5, "evidence": ["F-P2-17", "F-P2-13"]},
    "T2_noi_toi_dang_dau": {"score": 2.5, "evidence": ["F-P2-01", "F-P2-12", "F-P2-13", "F-P2-14", "F-P2-16"]},
    "T3_thong_tin_an_toan_bai": {"score": 2.5, "evidence": ["F-P2-05", "F-P2-06", "F-P2-17"]},
    "T4_co_chu_va_muc_tieu_cham": {"score": 2.0, "evidence": ["F-P2-02", "F-P2-03", "F-P2-04"]},
    "T5_quyen_rieng_tu": {"score": 3.0, "evidence": ["F-P2-07", "F-P2-15"]},
    "T6_video_phu_de": {"score": 2.0, "evidence": ["F-P2-08"]}
  },
  "channel_view": {
    "K-web": "conditional",
    "K-and-closed": "go",
    "K-and-prod": "conditional",
    "K-ios": "na"
  },
  "findings": [
    {"id": "F-P2-01", "title": "Check-in 'Đau nhức'/'Khó chịu' không có lời dừng hay đường tới màn đau", "severity": "S1", "evidence_grade": "A", "affected": ["N2", "N3"], "type": "defect",
     "observation": "Chọn Cổ -> 'Đau nhức' (hoặc trạng thái chung 'Khó chịu') -> 'Tìm bài phù hợp' dẫn thẳng tới Khám phá với 'Xem bài: Cổ và vai'; không có câu dừng, không khuyên đi khám, không lối tới màn 'Tôi đang đau'. Mức cao nhất là 'Đau nhức', không hỏi đau mới/tê/chóng mặt.",
     "interpretation": "Đường tự nhiên nhất của người đau (check-in) cho kết quả an toàn kém hơn đường qua thẻ Chút. Giảm nhẹ vì bài ngắn, nhẹ và cảnh báo có (gập) nên xếp S1; có thể nâng S0 nếu Owner coi đây là rủi ro an toàn chặn truyền thông.",
     "recommendation": "Khi có vùng 'Đau nhức' hoặc trạng thái 'Khó chịu', hiện câu dừng cố định (cùng chữ màn dừng, Owner duyệt) và nút tới màn 'Tôi đang đau'.", "effort": "S", "needs_owner": true,
     "evidence": ["assets/P2-cautious/10-pain-result.png", "assets/P2-cautious/19-uncomfortable.png", "assets/P2-cautious/08-region-editor.png", "src/screens/checkin/CheckinFooter.tsx:18-21", "src/app/body/bodyLayout.ts:5", "src/app/body/RegionEditor.tsx:22"]},
    {"id": "F-P2-02", "title": "Chữ quan trọng 9-12 px, không có đường chỉnh cỡ chữ trong app", "severity": "S1", "evidence_grade": "A", "affected": ["N2"], "type": "defect",
     "observation": "Nhãn thanh dưới 11 px; ba trạng thái chung check-in 10 px; câu 'Đây không phải đánh giá sức khỏe' 11 px; 'Tạo tài khoản/Đăng nhập' 11 px; câu 'chưa phải chỉ định' 12.5 px; 764 khai báo font-size bằng px, không rem.",
     "interpretation": "Nhóm 45-60 tuổi mắt kém khó đọc đúng những câu quyết định niềm tin (an toàn, không phải đánh giá y tế). iOS không phóng chữ px theo cỡ chữ hệ thống; Android chưa kiểm thật.",
     "recommendation": "Sàn 12 px cho chữ phụ, 14 px cho nội dung; chuyển sang đơn vị tương đối; kiểm Android với cỡ chữ lớn.", "effort": "M", "needs_owner": false,
     "evidence": ["assets/P2-cautious/measure-font-sizes.txt", "assets/P2-cautious/05-checkin.png", "assets/P2-cautious/06-checkin-scrolled.png", "assets/P2-cautious/02-after-trial.png"]},
    {"id": "F-P2-03", "title": "Màn chào vỡ bố cục khi cỡ chữ lớn (mô phỏng)", "severity": "S2", "evidence_grade": "A", "affected": ["N2"], "type": "defect",
     "observation": "Nhân cỡ chữ x1.3: mất ba dòng giá trị, 'Một chút yoga' bị cắt mép phải, logo đè ảnh; x1.5/x2.0 nặng hơn; nút 'Trải nghiệm thử' vẫn bấm được. Nhãn thanh dưới x1.5 cắt dòng hai; zoom 200% tiêu đề 'Check-in hôm nay' đè nút Quay lại.",
     "interpretation": "Màn đầu tiên người dùng cỡ chữ lớn thấy là màn kém nhất; vẫn vào được app. Mô phỏng bằng JS, chưa phải cỡ chữ hệ điều hành thật.",
     "recommendation": "Kiểm trên Android thật với cỡ chữ lớn nhất; cho tiêu đề xuống dòng, màn chào cuộn được.", "effort": "M", "needs_owner": false,
     "evidence": ["assets/P2-cautious/t4-welcome-fs1.3.png", "assets/P2-cautious/t4-home-x1.5.png", "assets/P2-cautious/t4-checkin-z200.png", "assets/P2-cautious/measure-targets-and-fontscale.txt"]},
    {"id": "F-P2-04", "title": "Mục tiêu chạm dưới 44 px ở màn chào", "severity": "S2", "evidence_grade": "A", "affected": ["N2"], "type": "defect",
     "observation": "'Tạo tài khoản' 88x32, 'Đăng nhập' 74x32, 'VI / EN*' 60x32; 'Quay lại' 43x43.",
     "interpretation": "Người lớn tuổi hoặc run tay dễ chạm hụt; hai liên kết nằm sát nhau dưới nút lớn.",
     "recommendation": "Mở rộng vùng chạm tới 44x44, có thể giữ chữ.", "effort": "S", "needs_owner": false,
     "evidence": ["assets/P2-cautious/measure-targets-and-fontscale.txt"]},
    {"id": "F-P2-05", "title": "Phần an toàn 'Lợi ích và lưu ý' gập sẵn, tên mục chung chung", "severity": "S2", "evidence_grade": "A", "affected": ["N2"], "type": "decision-risk",
     "observation": "Mục gập mặc định (Owner chốt AI13); là nơi duy nhất có danh sách chống chỉ định theo bệnh. Đường Chút chỉ có dòng nhỏ 'Dừng nếu đau tăng' dưới trình phát.",
     "interpretation": "Người thận trọng cần thấy danh sách trước buổi đầu; tên 'Lợi ích và lưu ý' đặt lợi ích trước nên dễ bị bỏ qua. Hệ quả của quyết định đã chốt, không phải lỗi triển khai.",
     "recommendation": "Đề Owner xem: đổi tên 'Lưu ý an toàn và lợi ích' hoặc mở sẵn lần đầu mỗi khóa.", "effort": "S", "needs_owner": true,
     "evidence": ["src/courses/CourseDetailScreen.tsx:241-249", "assets/P2-cautious/04-neck-result.png", "assets/P2-cautious/14-guidance-open.png"]},
    {"id": "F-P2-06", "title": "Bộ lọc 'Lưng' lẫn tư thế ngả sau/chống tay, không có nhãn độ khó", "severity": "S2", "evidence_grade": "A", "affected": ["N2"], "type": "gap",
     "observation": "'Lưng' trả 12 bài gồm 'Quỳ gối ngả sau', 'Rắn hổ mang', 'Bánh xe thấp' cạnh bài nhẹ; nhãn vùng suy từ tên bài; không có độ khó. Cảnh báo ngả sau chỉ nằm trong mục gập của khóa.",
     "interpretation": "Người chọn 'Lưng' vì đau lưng thấy tư thế ngả sau cùng hàng với bài nhẹ. Danh mục xuất bản thật có thể khác (chưa kiểm).",
     "recommendation": "Nhãn 'nhẹ / cần chú ý' do biên tập hoặc xếp bài nhẹ lên đầu cho 'Lưng' và 'Cổ và vai'.", "effort": "M", "needs_owner": true,
     "evidence": ["assets/P2-cautious/11-discover-back.png", "src/courses/lessonFinder.ts:47-52", "src/courses/freeCourses.ts:85"]},
    {"id": "F-P2-07", "title": "Chữ pháp lý/AI trong app không khớp trang công khai", "severity": "S2", "evidence_grade": "A", "affected": ["N2", "N3"], "type": "defect",
     "observation": "Cá nhân -> Quyền riêng tư (khách) ghi 'bản rà soát, chưa phải văn bản pháp lý cuối cùng', 'Nội dung sẽ được cập nhật khi chính sách chính thức được phê duyệt' và có thẻ 'Dùng check-in với trợ lý AI' với nút 'Đồng ý' dù AI tắt ở 1.0 và chính sách web nói không dùng AI; màn đồng ý sau đăng nhập cũng có thẻ AI. Nút AI ghi hành động, các thẻ khác ghi trạng thái.",
     "interpretation": "Người hoài nghi thấy app tự nhận chữ pháp lý chưa xong và mời đồng ý một tính năng không tồn tại, giảm niềm tin ở chỗ N2 quan tâm nhất.",
     "recommendation": "Ẩn thẻ AI khi AI tắt (hoặc ghi 'AI hiện chưa bật'); thống nhất chữ trạng thái pháp lý với trang web, Owner/pháp lý duyệt.", "effort": "S", "needs_owner": true,
     "evidence": ["assets/P2-cautious/18-privacy-panel.png", "assets/P2-cautious/13-consent.png", "src/screens/account/AccountDetailScreen.tsx:200-213", "src/screens/consent/ConsentScreen.tsx:19-20"]},
    {"id": "F-P2-08", "title": "Không có thông tin phụ đề/âm thanh cho video", "severity": "S2", "evidence_grade": "B", "affected": ["N2"], "type": "gap",
     "observation": "Embed không đặt cc_load_policy; không có nút phụ đề của app; cờ channelCaptionsVerified có trong dữ liệu nhưng không hiện ra giao diện, mọi bài gói dự phòng là false.",
     "interpretation": "Người nghe kém không biết trước bài có lời hướng dẫn hay xem được không cần tiếng. Âm thanh thật chưa kiểm vì YouTube bị chặn.",
     "recommendation": "Kiểm 38 video; hiện nhãn phụ đề khi cờ true; bật phụ đề mặc định nếu kênh có.", "effort": "M", "needs_owner": true,
     "evidence": ["src/courses/freeCourses.ts:46-47", "src/courses/contentSnapshot.ts:147", "src/courses/CourseDetailScreen.tsx:182"]},
    {"id": "F-P2-09", "title": "Tự chuyển bài bật sẵn và không có lối tắt 'Tôi đang đau' khi đang tập", "severity": "S3", "evidence_grade": "B", "affected": ["N2"], "type": "decision-risk",
     "observation": "Chuỗi tự chuyển sau 3 giây (có 'Dừng lại', 'Dừng chuỗi', công tắc); liên kết 'Tôi đang đau' chỉ ở thẻ Chút, màn kết thúc sớm và kết quả.",
     "interpretation": "Giảm nhẹ vì mỗi bài 17 giây-1 phút và dừng dễ; người mới đau giữa chừng phải thoát chuỗi mới thấy lối vào màn đau.",
     "recommendation": "Thêm liên kết nhỏ tới 'Tôi đang đau' dưới 'Dừng chuỗi'.", "effort": "S", "needs_owner": true,
     "evidence": ["src/chut/chutMemory.ts:18", "src/screens/chut/ChutSequenceScreen.tsx:165", "src/screens/chut/ChutSequenceScreen.tsx:257-262", "assets/P2-cautious/04-neck-result.png"]},
    {"id": "F-P2-10", "title": "Chi tiết gây rối ở check-in và màn chào", "severity": "S3", "evidence_grade": "A", "affected": ["N2"], "type": "defect",
     "observation": "Hai nút 'Bỏ qua' cùng màn khác tác dụng; 'Tìm bài phù hợp' bấm được khi chưa chọn gì và đi tiếp không giải thích, 'Chỉ ghi lại' bị tắt không nói vì sao; trạng thái chung không có 'Chưa rõ'; 'Không khó chịu' hiển thị 'Bình thường'; 'VI / EN*' có dấu * không giải thích.",
     "interpretation": "Nhỏ nhưng cộng dồn làm người thận trọng không chắc mình đang làm gì.",
     "recommendation": "Gộp hoặc đổi tên hai nút bỏ qua; thêm dòng nói vì sao 'Chỉ ghi lại' tắt; giải thích hoặc bỏ dấu *.", "effort": "S", "needs_owner": false,
     "evidence": ["assets/P2-cautious/06-checkin-scrolled.png", "src/i18n/checkin.ts:18-27", "src/screens/checkin/CheckinFooter.tsx:20"]},
    {"id": "F-P2-12", "title": "Nhãn 'Tìm bài phù hợp' hứa hơn điều app làm", "severity": "S3", "evidence_grade": "A", "affected": ["N2"], "type": "gap",
     "observation": "Nút check-in ghi 'Tìm bài phù hợp'; Khám phá ngay sau ghi 'Bài được xếp theo tên bài, không dựa trên check-in'.",
     "interpretation": "Người ghi 'Đau nhức' nghĩ app lọc bài hợp mình; thực tế không. Chữ màn sau trung thực, nút thì chưa.",
     "recommendation": "Đổi nhãn nút hoặc nối vùng đã ghi vào bộ lọc có nhãn 'theo vùng bạn chọn'.", "effort": "S", "needs_owner": true,
     "evidence": ["src/i18n/checkin.ts:21", "assets/P2-cautious/10-pain-result.png"]},
    {"id": "F-P2-13", "title": "Điểm mạnh: đường 'Tôi đang đau hoặc khó chịu' qua thẻ Chút", "severity": "S3", "evidence_grade": "A", "affected": ["N1", "N2", "N3"], "type": "strength",
     "observation": "Một chạm từ Hôm nay; câu dừng cố định 'không do AI viết'; khuyên đến cơ sở y tế; nút tìm cơ sở y tế gần nhất mở bản đồ bằng truy vấn, không đọc vị trí; role=alert.",
     "interpretation": "Đáp ứng đúng nhu cầu N2: biết khi nào dừng, không tuyên bố y tế, không dùng AI cho câu an toàn.",
     "recommendation": "Giữ; mở rộng lối vào (F-P2-01, F-P2-09).", "effort": "S", "needs_owner": false,
     "evidence": ["assets/P2-cautious/03-pain.png", "src/screens/chut/ChutPainScreen.tsx:11-14", "src/i18n/chut.ts:45-50"]},
    {"id": "F-P2-14", "title": "Điểm mạnh: phản hồi 'Khó chịu hơn' sau buổi được xử lý thận trọng", "severity": "S3", "evidence_grade": "B", "affected": ["N2", "N3"], "type": "strength",
     "observation": "Hiện lời nghỉ ngơi và khuyên hỏi người có chuyên môn; ẩn chia sẻ, gợi ý lần sau, mời bạn bè; 'Bỏ qua' không bị tính tốt hay xấu.",
     "interpretation": "Không biến cảm giác tệ thành áp lực tiếp tục.",
     "recommendation": "Giữ; kiểm lại khi chạy với video thật.", "effort": "S", "needs_owner": false,
     "evidence": ["src/screens/chut/ChutEndScreen.tsx:101-114", "src/screens/chut/ChutEndScreen.tsx:200-204"]},
    {"id": "F-P2-15", "title": "Điểm mạnh: dữ liệu khách ở trên máy, nói thẳng và xóa được", "severity": "S3", "evidence_grade": "A", "affected": ["N2", "N3"], "type": "strength",
     "observation": "'Chỉ lưu trên máy này, không gửi đi đâu'; xóa từng bản và xóa tất cả; Hành trình giữ khoảng trống, không tính phần trăm; trang chính sách và xóa tài khoản rõ, có cách xóa trong app và qua email.",
     "interpretation": "Đúng điều N2 cần về riêng tư sức khỏe và tính trung thực.",
     "recommendation": "Giữ; sửa các chỗ lệch ở F-P2-07.", "effort": "S", "needs_owner": false,
     "evidence": ["assets/P2-cautious/16-journey.png", "src/i18n/checkin.ts:44", "public/privacy.html", "public/delete-account.html"]},
    {"id": "F-P2-16", "title": "Điểm mạnh: check-in tôn trọng người không muốn khai", "severity": "S3", "evidence_grade": "A", "affected": ["N2"], "type": "strength",
     "observation": "Bản đồ và danh sách chữ ngang nhau; 'Chưa rõ', 'Bỏ qua', chưa chọn là các lựa chọn khác nhau; không ép chọn; câu 'Đây không phải đánh giá sức khỏe'.",
     "interpretation": "Giảm áp lực khai báo và tránh hiểu thiếu dữ liệu thành cải thiện.",
     "recommendation": "Giữ; đưa câu 'không phải đánh giá sức khỏe' lên cỡ chữ đọc được (F-P2-02).", "effort": "S", "needs_owner": false,
     "evidence": ["assets/P2-cautious/05-checkin.png", "assets/P2-cautious/08-region-editor.png", "src/screens/checkin/CheckinScreen.tsx:172", "src/i18n/checkin.ts:30"]},
    {"id": "F-P2-17", "title": "Điểm mạnh: không có lời hứa y tế; nội dung lưu ý an toàn cụ thể", "severity": "S3", "evidence_grade": "A", "affected": ["N1", "N2"], "type": "strength",
     "observation": "Không có 'chữa/giảm đau/cải thiện X%' trong chữ hiển thị; câu mô tả đều dùng 'bạn tự chọn', 'kết quả khác nhau theo từng người'; danh sách chống chỉ định cụ thể và có câu riêng về tư thế ngả sau/đầu thấp hơn tim. Một câu mềm không nguồn: 'Nhiều người thấy cơ thể nhẹ nhõm hơn sau khi vận động nhẹ'.",
     "interpretation": "Phù hợp quy tắc Honesty; câu mềm duy nhất ở mức rủi ro thấp.",
     "recommendation": "Giữ; Owner cân nhắc bỏ hoặc dẫn nguồn câu 'Nhiều người thấy…'.", "effort": "S", "needs_owner": true,
     "evidence": ["assets/P2-cautious/14-guidance-open.png", "src/courses/freeCourses.ts:59", "src/courses/freeCourses.ts:85", "src/courses/freeCourses.ts:106", "public/terms.html"]}
  ],
  "not_run": [
    "Video YouTube thật (âm thanh, phụ đề, độ khó động tác): host bị chặn",
    "Thiết bị Android/iPhone thật và cỡ chữ hệ điều hành thật (cỡ chữ chỉ mô phỏng bằng JS và zoom trình duyệt)",
    "TalkBack/VoiceOver",
    "Luồng sau đăng nhập, đồng bộ, xóa tài khoản trên máy chủ (cấm đăng nhập/ghi); màn đồng ý chỉ xem qua cổng dev review-screen=consent",
    "Danh mục xuất bản thật từ Supabase (nhãn 'Chuyên gia đã thẩm định', bài đọc 'HÌNH AI', tên giảng viên)"
  ]
}
```
