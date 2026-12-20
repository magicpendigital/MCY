# S3-copy — Nội dung, ngôn ngữ và tuyên bố an toàn (20/12/2026)

**Vai:** chuyên gia nội dung, ngôn ngữ, tuyên bố an toàn. Mô hình Sonnet 5.5, effort high. Chỉ đọc; chỉ ghi tệp này và `reports/assets/S3/`.
**Giả định (có thể sai):** người đọc là N1 (25–38 tuổi, mạng 4G, từ quảng cáo) và N2 (40–60 tuổi, chữ nhỏ là vấn đề, nhạy với tuyên bố y tế); họ đọc chữ trước, ít khi đọc trang pháp lý. Tôi không đóng vai luật sư: chỗ nào chạm pháp lý tôi chỉ nêu "chữ nói khác việc" và chuyển T2.
**Phạm vi bằng chứng:** (1) `src/i18n/*.ts` bản vi-VN, chữ nằm thẳng trong `src/screens`, `src/courses`, `src/share`, `src/library`, `src/earlyAccess`, `src/feedback`; (2) `public/privacy.html`, `terms.html`, `delete-account.html`, `public/tap/*.html`, `index.html`; (3) `docs/release/PLAY_LISTING_PRODUCTION_1_0.vi.md`; (4) bản dựng cục bộ `127.0.0.1:5199` (khách, 390×844) và trang thật `motchutyoga.magicpendigital.com` (chỉ đọc, không tạo tài khoản, không gửi form). Mỗi quan sát ghi nguồn `local` hoặc `live`.
**Công cụ:** Playwright (trích `innerText` và ảnh), `grep`/`rg` theo từ khoá, đọc tệp. Ảnh và bản trích chữ ở `reports/assets/S3/`.
**CHƯA CHẠY (không suy đoán):** màn có đăng nhập (Hành trình có dữ liệu, Phản hồi sau tập, Dùng thử sớm khi đã có chương trình mở, Lớp của tôi, thông báo); bản Android/iOS; thiết bị thật; hộp "Viết cho Chút" (đang tắt bằng `AI_CLIENT_ENABLED=false`); trang giảng viên (chưa có hồ sơ nào được kích hoạt); 13 mẫu email Resend; phát video YouTube (host bị chặn trong môi trường này); gói nội dung thật có thể ghi đè chữ (`setScreenOverrides`): so bản live với local thì màn Khám phá, Hôm nay, Cá nhân khớp nhau chữ-theo-chữ.
**Lưu ý độc lập:** một lệnh `grep` rộng của tôi vô tình in ra hai dòng từ một tệp trong `reports/` của agent khác. Tôi không mở tệp đó và không dùng nội dung đó.

---

## 1. Bảng kiểm kê tuyên bố (trích nguyên văn)

Mức rủi ro: **Thấp** = nói điều đúng, có rào; **Vừa** = có thể bị hiểu như hứa kết quả/y tế hoặc nói khác thực tế; **Cao** = nói khác thực tế ở chỗ người dùng ra quyết định.

| # | Nguyên văn | Vị trí | Rủi ro | Ghi chú |
|---|---|---|---|---|
| 1 | "Gợi ý theo vùng bạn chọn, chưa phải chỉ định. Bạn dừng bất cứ lúc nào." | `ChutCard.tsx:116`; `programme.health` (`programme.ts:16`) | Thấp | Rào đúng chỗ, lặp ở Hôm nay và 7 ngày |
| 2 | "Nếu bạn đang đau hoặc khó chịu, hãy dừng lại và nghỉ. Mình không thay được người hướng dẫn." / "Hãy đến cơ sở y tế gần nhất để được kiểm tra." | `chut.stop.sentence`, `chut.stop.facility` (`chut.ts:46-47`) | Thấp (nội dung) / Vừa (thiếu dòng khẩn cấp, xem F-S3-15) | Nút "Tìm cơ sở y tế gần nhất" mở Google Maps |
| 3 | "Bạn đã chọn “Khó chịu hơn”. MCY sẽ không tự gợi bài để xử lý cảm giác này…" | `reflection.alert` (`reflection.ts:16`) | Thấp | Đúng nguyên tắc không xử lý triệu chứng |
| 4 | "“Đã tập” chỉ có nghĩa là bạn đã xem hết cả hai bài… Không phải bạn đã khá hơn." | `programme.end.honest` (`programme.ts:34`) | Thấp | Điểm mạnh về trung thực |
| 5 | "Nhiều người thấy cơ thể nhẹ nhõm hơn sau khi vận động nhẹ; kết quả khác nhau theo từng người." | `freeCourses.ts:59` (mục "Lợi ích có thể có", `reviewed:false`) | **Vừa** | Câu nói về kết quả, không nguồn, nằm trong khối chưa duyệt |
| 6 | "Chuyên gia đã thẩm định — Phần này đã được chuyên gia xem lại. Vẫn là gợi ý chung, không phải lời khuyên y tế." | `CourseDetailScreen.tsx:244` | Vừa (khi bật) | Chỉ hiện khi `reviewed===true` và Owner bật cho đúng phiên bản; không nêu ai/chuyên môn gì. Hiện chưa thấy bật |
| 7 | "Vạn chút an yên" / "An yên bắt đầu từ những điều nhỏ bé" | `brand.slogan`, `welcome.quote` | Thấp (decision-risk) | Khẩu hiệu "đã chốt"; mang tính khát vọng, không hứa kết quả cụ thể |
| 8 | "Lắng nghe cơ thể, thấu hiểu chính mình" | `welcome.benefit2` | Thấp–Vừa | Gợi ý "hiểu mình" nhưng app không chẩn đoán; chấp nhận được |
| 9 | "Chọn lộ trình riêng, tập theo nhịp của bạn" | `welcome.benefit3` (`welcome.ts:5`) | **Vừa** | Thực tế: 4 vùng theo luật + chương trình 7 ngày cố định (F-S3-07) |
| 10 | "Gợi ý theo quy tắc · chưa dùng AI" | `ChutCard.tsx:120` | Thấp (nội dung) / Thấp (decision-risk F-S3-19) | Trung thực, nhưng "chưa" gợi ý sẽ có AI |
| 11 | "Trợ lý chỉ hoạt động khi máy chủ xác nhận sẵn sàng và bạn đồng ý riêng. AI nhận lựa chọn được xác nhận…" kèm nút **Đồng ý** | `AI_OFF_PRIVACY_DETAIL` (`accountData.ts:6`), `AccountDetailScreen.tsx:201` | **Cao** | Hiện cho cả khách trên live, trái với "chưa dùng AI" (F-S3-01) |
| 12 | "Trợ lý AI … Đồng ý cho xử lý khi tính năng được mở" | `AccountDetailScreen.tsx:190` (màn "Điều được nhớ") | **Cao** | Xin đồng ý trước cho tính năng chưa có |
| 13 | "Dùng thử Trợ lý Chút trước khi mở cho mọi người." | `ea.intro` (`earlyAccess.ts:6`); hàng "Dùng thử sớm" ở Cá nhân | Vừa | Live hiện cho khách (F-S3-02) |
| 14 | "Điều khoản, quyền riêng tư và AI: bản rà soát, chưa phải văn bản pháp lý cuối cùng" / "Nội dung sẽ được cập nhật khi chính sách chính thức được phê duyệt." | `AccountDetailScreen.tsx:195-212`; `ConsentScreen.tsx:15` | Vừa (niềm tin) | Chữ nội bộ lộ ra người dùng (F-S3-06) |
| 15 | "Chuyên gia đã thẩm định" (không hiện), "Hồ sơ đã được MCY kiểm tra" (dấu giảng viên, chưa hiện), "Đã xem chứng chỉ… không phải lời bảo đảm về kết quả tập" | `teacher.ts:36-44` | Thấp | Rào phủ định rõ; chưa có hồ sơ giảng viên nào bật |
| 16 | "HÌNH AI … Chỉ để minh hoạ." | `ReadingLearnerScreens.tsx:84` | Thấp | Nhãn luôn hiện cho ảnh bài đọc, không có công tắc tắt |
| 17 | "Lần trước bạn nói nhịp hơi nhanh. Lần này bạn có thể chọn chậm hơn." | Hôm nay (khi có dữ liệu) | Thấp | Do người dùng tự nói, không suy diễn |
| 18 | "Check-in không thay cho chẩn đoán." / "Đây không phải đánh giá sức khỏe." | `checkin.disclaimer` (`checkin.ts:30`); hướng dẫn "Cách chọn bài học video" | Thấp | Rào đúng |
| 19 | "Một chạm là bắt đầu." | `ChutCard.tsx:116` | Thấp | Thực tế: chạm vùng, rồi bấm Phát (F-S3-20) |
| 20 | "Vài phút tập nhẹ, mở là tập. Không cần cài app." | `public/tap/*.html` (og:description) | Thấp | Khớp thực tế (bản web chạy ngay) |

**Cụm từ cấm trong hồ sơ Play** ("giảm đau", "chữa", "điều trị", "cải thiện bệnh", "ngủ ngon", "giảm căng thẳng", "xác nhận/xác minh bởi chuyên gia"): `grep` toàn bộ chữ người học (i18n, screens, practice, courses, share, library, app) chỉ ra các câu ở hàng 4, 5, 15 và hai câu "cải thiện app" (đo lường, không phải sức khỏe). **Không thấy** "giảm đau", "chữa", "điều trị" dùng như lời hứa. Cách đã kiểm: `rg -P` với danh sách từ trên, loại dòng chú thích, đọc từng kết quả.

## 2. Lỗi ngôn ngữ và nhất quán

Xem chi tiết ở F-S3-11 đến F-S3-14. Tóm tắt:
- **Từ nội bộ lộ ra người học:** "Owner" (live, màn Góp ý), "body map", "đồng bộ", "sổ đồng ý", "sự kiện đồng ý", "Điều được nhớ", "Backend chưa được cấu hình…" (chỉ khi thiếu cấu hình, hiếm trên live).
- **Dấu và chính tả:** "xoá"/"minh hoạ" (kiểu cũ) lẫn với "xóa"/"minh họa" (kiểu mới, 42 lần "xóa" so với 3 lần "xoá"); nhãn điều hướng sai "xoá ở Tài khoản" trong khi tab tên là "Cá nhân" (`journey.ts:72`).
- **Đại từ:** "Mình" (giọng Chút), "Tôi" (nút của người dùng, bình thường), "Chúng tôi" (đo lường, chính sách), "MCY" (tự xưng trong app), "Owner" (góp ý). Brand quy định "mình/bạn".
- **Tên tab:** runbook ghi "Hồ sơ" nhưng app dùng "Cá nhân" (đúng với `journey.nav.profile`); không phải lỗi app.
- **Dấu tiếng Việt hiển thị:** ảnh chụp 390 px cho thấy dấu đúng ở các màn đã xem (ảnh `assets/S3/`); không thấy dấu tách rời ở tiêu đề serif. Kiểm trên Android thật: CHƯA CHẠY.

## 3. Mâu thuẫn hứa–thực

| Chỗ nói | Thực tế quan sát | Finding |
|---|---|---|
| Hôm nay: "chưa dùng AI"; privacy.html: "Phiên bản này không dùng AI"; Play: "Không có tính năng AI" | Cá nhân → Quyền riêng tư có công tắc "Dùng check-in với trợ lý AI" (nút **Đồng ý**); "Điều được nhớ" có "Đồng ý cho xử lý khi tính năng được mở"; Hướng dẫn có bài "AI dùng check-in trong phạm vi nào?" | F-S3-01 |
| Màn chào: "Chọn lộ trình riêng" | 4 vùng chọn tay + 7 ngày cố định; không có lộ trình cá nhân hoá | F-S3-07 |
| Màn chào/Play: "bài học", "bài yoga" | Clip 0:17–1:04 (khoá 1), chuỗi gợi ý "~2 phút"; màn chào và mô tả Play không nói độ dài | F-S3-08 |
| Play (bản nháp): "cùng một số bài đọc ngắn" | Live: Khám phá không có "ĐỌC THÊM" (cần Owner bật từng bài) | F-S3-09 |
| Check-in: nút "Tìm bài phù hợp" | Dẫn tới danh sách Khám phá; Khám phá ghi "không dựa trên check-in", Hướng dẫn ghi "MCY chưa chọn bài dựa trên check-in" | F-S3-10 |
| Cá nhân: "Hướng dẫn và liên hệ — … cách liên hệ MCY" | Không có email/kênh nào trong app; màn Hỗ trợ ghi "hiện chưa có kênh gửi yêu cầu" | F-S3-05 |
| privacy.html 0.7 | Không nhắc Góp ý (khách gửi được văn bản tự do), không nhắc đo lường; còn liệt kê "mức năng lượng" (bước đã bỏ 24/11) | F-S3-04 |
| Màn đồng ý "phiên bản 0.1" | Web: điều khoản 0.2, chính sách 0.7; màn không có liên kết tới hai trang đó | F-S3-03 |

## 4. Điểm mạnh đã xác nhận (cùng độ chặt với lỗi)

- **F-S3-21 Giọng điệu đúng brand.** Ấm, ngắn, "mình/bạn", không ép. Kiểm: `grep` dấu "!" trong chữ vi-VN của i18n và emoji trong thư mục người học: 0 kết quả; đọc toàn bộ `innerText` các màn chào, Hôm nay, Chút, Khám phá, 7 ngày, Hành trình rỗng, Cá nhân (local và live). Ví dụ: "Một chút là đủ, khi nào bạn muốn." "Nghỉ vài ngày không mất gì, không có “chuỗi” để giữ."
- **F-S3-22 Trung thực dữ liệu ở Hành trình, 7 ngày, phản hồi.** "Chưa ghi không phải mức 0", "MCY không tự ước tính hoặc gọi đó là tiến bộ", "Chút không tính phần trăm và không so sánh bạn với ai", năm đáp án sau tập gồm "Như cũ", "Chưa rõ", "Bỏ qua".
- **F-S3-23 Rào an toàn nhiều tầng:** thẻ Hôm nay, màn dừng, cảnh báo khi chọn "Khó chịu hơn", dòng an toàn ở Góp ý, `terms.html` mục 2–3 ("Không có bài học nào cam kết chữa hay cải thiện một tình trạng sức khỏe").
- **F-S3-24 Bản EN* không lọt ra người dùng:** nút "VI / EN*" chỉ hiện khi `import.meta.env.DEV` (`WelcomeScreen.tsx:21`); live: màn chào không có nút, Cá nhân → Ngôn ngữ chỉ còn "Tiếng Việt" (A, ảnh/trích live). Chữ tiếng Anh nằm trong bảng vi (`course.englishNote`) chỉ hiện khi locale là en-US (`CourseDetailScreen.tsx:178`).
- **F-S3-25 Nhãn có điều kiện đúng:** "HÌNH AI" luôn hiện cho ảnh bài đọc; "Chuyên gia đã thẩm định" chỉ khi Owner bật cho đúng phiên bản; dấu giảng viên kèm phủ định "không phải lời bảo đảm".
- **F-S3-26 Lỗi và trạng thái rỗng có bước tiếp theo:** ngoại tuyến ("Chưa có mạng nên chưa phát được video. Bạn thử lại khi có mạng."), video không tải (hai hướng xử lý), góp ý không gửi được (chữ vẫn còn, nút Thử lại), khôi phục phiên, thư viện không mở được ("Thử tải lại"), Hành trình rỗng ("Nhìn lại…", nút "Ghi nhận cơ thể hôm nay"), khung dự phòng trong `index.html` ("Ứng dụng chưa mở được trên trình duyệt này").
- **F-S3-27 Trang công khai và link mời viết rõ:** `privacy.html`, `terms.html`, `delete-account.html` dùng câu ngắn, có bảng dữ liệu; `public/tap/*.html` có og:title, og:description, og:image đúng chủ đề.

## 5. Phát hiện chi tiết (quan sát → diễn giải → khuyến nghị)

Quy ước: mọi **bản viết lại** dưới đây là **đề xuất để Owner ký**, không tự áp dụng. Chữ "đã chốt" chỉ được ghi nhận và đề xuất xem lại.

### Nhóm S1

**F-S3-01 · S1 · A · defect — Chữ về AI còn hiện cho mọi người trong khi bản 1.0 "chưa dùng AI".**
*Quan sát (live):* Cá nhân → Quyền riêng tư và đồng ý có thẻ "Dùng check-in với trợ lý AI" với nút **Đồng ý**; Cá nhân → Điều được nhớ có "Trợ lý AI … Đồng ý cho xử lý khi tính năng được mở"; Hướng dẫn có bài "AI dùng check-in trong phạm vi nào?". Hôm nay ghi "chưa dùng AI". `privacy.html` mục 3: "Phiên bản này không dùng AI". Hồ sơ Play (bản nháp) trả "Có tính năng AI hướng người dùng? Không" và rủi ro #10 tự ghi "Gỡ mọi dòng/mã còn hiện AI cho học viên nếu có". `AI_CLIENT_ENABLED=false` đã ẩn hộp "Viết cho Chút" nhưng không ẩn các dòng này.
*Diễn giải:* N2 (cẩn trọng với dữ liệu sức khoẻ) thấy nút xin đồng ý cho AI dù app nói không dùng AI: hai câu trái nhau cạnh nhau. Bấm "Đồng ý" còn ghi một sự kiện đồng ý cho tính năng chưa tồn tại. Phần pháp lý/Play để T2 đánh giá; tôi chỉ nêu chữ nói khác việc.
*Khuyến nghị:* ẩn thẻ AI, mục "Trợ lý AI" ở Điều được nhớ và bài hướng dẫn `ai-scope` khi `AI_CLIENT_ENABLED=false` (đổi tên hàng "Điều được nhớ" nếu không còn gì để nhớ). Nếu Owner muốn giữ để minh bạch, thay bằng một dòng chỉ-đọc: "Bản này không dùng AI. Nếu sau này có, mình sẽ hỏi bạn trước." (Owner duyệt.)
*Công sức:* S. *Cần Owner:* có.

**F-S3-03 · S1 · B · defect — Bước đồng ý bắt buộc sau khi tạo tài khoản không dẫn tới văn bản, ghi phiên bản khác bản web, còn nhắc "năng lượng" và AI.**
*Quan sát:* `ConsentScreen.tsx` không có liên kết `privacy.html`/`terms.html` (rg `href` trong `src/screens/{consent,auth,welcome,onboarding}`: 0 kết quả). Nút: "Tôi đồng ý điều khoản và thông báo · phiên bản 0.1" (`terms-review-0.1`), trong khi web là điều khoản 0.2 và chính sách 0.7. Thẻ khác: "Lưu check-in cơ thể và năng lượng" và "Cho phép AI hỗ trợ trao đổi ngắn … chỉ thời lượng, năng lượng, mục tiêu, mã vùng và sở thích hiện tại được gửi tới dịch vụ AI bên ngoài" (bước năng lượng đã bỏ 24/11; AI đóng). Đoạn dẫn: "nội dung pháp lý cuối cùng sẽ được cập nhật trước khi mở rộng phát hành". Ảnh `local-09` là bản dựng cục bộ qua `?review-screen=consent`; luồng thật sau xác minh email: CHƯA CHẠY.
*Diễn giải:* người dùng đồng ý một điều khoản họ không được đọc ngay tại chỗ; chữ mô tả tính năng không còn tồn tại làm N2 nghi ngờ.
*Khuyến nghị:* thêm hai liên kết ngay trên nút; đưa số phiên bản về một hệ (hoặc bỏ "phiên bản 0.1" khỏi chữ người dùng); bỏ "năng lượng" và thẻ AI khi AI đóng. Đề xuất: "Tôi đã đọc và đồng ý [Điều khoản sử dụng] và [Chính sách quyền riêng tư]."
*Công sức:* S. *Cần Owner:* có (chữ pháp lý).

**F-S3-04 · S1 · A · gap — `privacy.html` 0.7 (live) nói thiếu so với app đang chạy.**
*Quan sát (live, đọc trang):* "Phiên bản 0.7 · cập nhật 3/12/2026"; không có từ "góp ý" hay "đo lường"; có "mức năng lượng (không bắt buộc)"; mục 5 dẫn "Cá nhân → Xóa dữ liệu đã lưu" trong khi mục khác dẫn "Quyền riêng tư và đồng ý → Xóa dữ liệu đã lưu". Live app có Góp ý: khách gửi được văn bản tự do tới 1.000 ký tự (xem `fb.*`). Hồ sơ Play mục 0.1 và 1.5 đã tự ghi chỗ này.
*Diễn giải:* trang người dùng đọc nói thiếu việc app thật làm. Đây là mâu thuẫn hứa–thực ở văn bản công khai; mức pháp lý để T2 quyết.
*Khuyến nghị:* ra bản 0.8 như kế hoạch trước khi truyền thông; bỏ dòng "mức năng lượng"; thống nhất đường dẫn xoá dữ liệu.
*Công sức:* M. *Cần Owner:* có.

**F-S3-05 · S1 · A · gap — Không có kênh liên hệ trong app, dù hàng menu hứa "liên hệ".**
*Quan sát:* hàng "Hướng dẫn và liên hệ — Đọc hướng dẫn và cách liên hệ MCY" dẫn tới màn Hỗ trợ ghi "Hiện chưa thể gửi yêu cầu tài khoản từ ứng dụng", "Chưa thể gửi yêu cầu trong ứng dụng … hiện chưa có nội dung nào được gửi tới đội ngũ hỗ trợ", bài hướng dẫn kết "hiện chưa có kênh gửi yêu cầu trong ứng dụng". `rg "magicpendigital@gmail" src`: 0 kết quả. Email chỉ có ở `privacy.html`, `terms.html`, `delete-account.html`. Góp ý nói "Owner … không trả lời từng góp ý". Màn Bảo mật bảo "hãy liên hệ kênh hỗ trợ của MCY" mà không nêu kênh nào.
*Diễn giải:* N2 và N3 gặp sự cố tài khoản (mất email, nghi bị dùng trộm) bị chỉ tới một kênh không tồn tại; N1 sau quảng cáo sẽ hỏi "gửi cho ai?".
*Khuyến nghị:* hiện địa chỉ liên hệ công khai (đã có trên Console) ngay trong màn Hỗ trợ và Bảo mật, hoặc đổi nhãn hàng thành "Hướng dẫn". Đề xuất chữ: "Cần giúp thêm? Gửi email tới magicpendigital@gmail.com. Chúng mình đọc mọi thư nhưng có thể trả lời chậm." (Owner xác nhận địa chỉ và cam kết thời gian.)
*Công sức:* S. *Cần Owner:* có.

### Nhóm S2

**F-S3-02 · S2 · A (hàng của khách) · decision-risk — "Dùng thử sớm … Trợ lý Chút" mời thử một tính năng AI mà bản 1.0 không có.**
*Quan sát (live):* Cá nhân có hàng "Dùng thử sớm — Đăng nhập để xem chương trình đang mở"; mở ra: "Dùng thử Trợ lý Chút trước khi mở cho mọi người." Khi đã có chương trình, màn này nói "Trước khi gửi câu cho AI, Chút vẫn hỏi bạn đồng ý riêng" (`ea.bullet.consent`), không gated bởi `AI_CLIENT_ENABLED`. Màn khi đã đăng nhập và có chương trình mở: CHƯA CHẠY.
*Diễn giải:* trái với "chưa dùng AI" và với phạm vi 1.0; dễ khiến người dùng hiểu Chút hiện tại đã là "trợ lý AI".
*Khuyến nghị:* Owner quyết: ẩn hàng này tới khi mở AI, hoặc đổi chữ trung tính. *Công sức:* S. *Cần Owner:* có.

**F-S3-06 · S2 · A · decision-risk — Chữ "bản rà soát, chưa phải văn bản pháp lý cuối cùng" hiện cho người dùng.**
*Quan sát (live):* thẻ "Điều khoản dịch vụ: Chưa ghi nhận đồng ý trong tài khoản. Nội dung sẽ được cập nhật khi chính sách chính thức được phê duyệt." và dòng nhỏ "Điều khoản, quyền riêng tư và AI: bản rà soát, chưa phải văn bản pháp lý cuối cùng". AGENTS.md ghi "Consent copy is review text, not legal approval", nên đây là quyết định có chủ ý.
*Diễn giải:* trung thực, nhưng làm N2 giảm tin cậy ngay trước khi cho dữ liệu sức khoẻ; và khi Owner đã duyệt chữ thì dòng này cần gỡ.
*Khuyến nghị:* gỡ khi Owner đã ký văn bản; trước đó giữ nhưng viết mềm: "Điều khoản và chính sách này đang được hoàn thiện. Bạn xem bản đầy đủ ở hai liên kết bên dưới." *Công sức:* S. *Cần Owner:* có.

**F-S3-07 · S2 · A · gap — Ba dòng lợi ích ở màn chào mơ hồ và một dòng nói quá.**
*Quan sát (live+local):* "Khám phá cơ thể qua từng chuyển động" (biểu tượng phát), "Lắng nghe cơ thể, thấu hiểu chính mình" (trái tim), "Chọn lộ trình riêng, tập theo nhịp của bạn" (biểu tượng **khoá**). Không có chữ "miễn phí", "video ngắn", "không cần tài khoản". Thực tế: chọn 1 trong 4 vùng; chương trình 7 ngày cố định; không có lộ trình cá nhân hoá. Không tìm thấy ghi "đã chốt" cho ba dòng này trong tài liệu sản phẩm (rg ngoài `docs/status`), nhưng khẩu hiệu và nút "Trải nghiệm thử" là chữ Owner.
*Diễn giải:* N1 từ quảng cáo không hiểu nhận được gì trong 5 giây; N3 thấy "lộ trình riêng" nhưng không có. Biểu tượng khoá gợi bảo mật hơn là lộ trình.
*Khuyến nghị (đề xuất Owner ký):* "Video yoga ngắn, miễn phí, mở là tập" · "Lắng nghe cơ thể, chọn bài hợp với hôm nay" · "Tập theo nhịp của bạn, dừng lúc nào cũng được". *Công sức:* S. *Cần Owner:* có.

**F-S3-08 · S2 · A/B · gap — Độ dài thật của bài không được nói ở nơi người ta quyết định tải.**
*Quan sát:* khoá "Một chút chuyển động nhẹ": bài từ 0:17 đến 1:04; Hôm nay "4 bài · ~2 phút"; 7 ngày "2 bài · khoảng 1 phút". Màn chào và mô tả Play (mục 2.2) không nói độ dài (Play cố ý không nêu số bài). Mới đo khoá 1; hai khoá còn lại chưa đo, nhưng bộ lọc "Dưới 30 giây" và "30 giây – 1 phút" cho thấy toàn kho là clip ngắn.
*Diễn giải:* người nghĩ "bài yoga" là 15–30 phút sẽ thất vọng sau lần đầu; ngược lại, nếu biết trước là "một chút" thì đó là điểm bán đúng tên app.
*Khuyến nghị:* thêm vào mô tả Play và màn chào: "Mỗi bài chỉ khoảng một phút, một chuỗi gợi ý vài phút." (số phút đối chiếu bản thật trước khi viết.) *Công sức:* S. *Cần Owner:* có (mô tả Play).

**F-S3-09 · S2 · A+B · gap — Mô tả Play (nháp) hứa "bài đọc ngắn" mà live không hiện.**
*Quan sát:* `PLAY_LISTING…vi.md` mục 2.2: "cùng một số bài đọc ngắn" và ảnh chụp #4 có nhãn "ĐỌC THÊM". Live Khám phá: không có "ĐỌC THÊM" (`ReadingEntry` chỉ hiện khi Owner bật từng bài; AGENTS: đọc là phụ).
*Khuyến nghị:* bỏ cụm này khỏi mô tả hoặc chỉ viết khi đã có bài bật. *Công sức:* S. *Cần Owner:* có.

**F-S3-10 · S2 · A+B · gap — Nút "Tìm bài phù hợp" sau check-in hứa khớp, nhưng danh sách không dựa trên check-in.**
*Quan sát:* `checkin.guest.find` → `browseFreeLessons`; Khám phá: "Bài được xếp theo tên bài, không dựa trên check-in"; Hướng dẫn: "MCY chưa chọn bài dựa trên check-in".
*Diễn giải:* nhãn nói "phù hợp", thực tế là danh sách chung; N2 vừa khai vùng đau có thể tin rằng app đã chọn bài an toàn cho mình.
*Khuyến nghị:* "Xem bài học" (trung tính). *Công sức:* S. *Cần Owner:* có (chữ trên nút).

**F-S3-11 · S2 · A · defect — Từ nội bộ "Owner" và chữ hành chính ở màn người học.**
*Quan sát (live Góp ý):* "Góp ý giúp Owner sửa lỗi… Owner đọc mọi góp ý nhưng không trả lời từng góp ý.", "Cho phép Owner liên hệ qua email", "Báo lỗi, điều chưa hài lòng hoặc ý tưởng cho Owner" (`feedback.ts:5,23,25,28,30,31,45`); `chut.pool.usedLessons`, `result.whyRule`: "Owner đã xem lại".
*Diễn giải:* "Owner" là từ tiếng Anh nội bộ; người dùng không biết đó là ai. Giọng "Owner không trả lời từng góp ý" nghe lạnh so với brand.
*Khuyến nghị (Owner ký):* "Góp ý giúp đội Một chút yoga sửa lỗi và làm app tốt hơn. Chúng mình đọc mọi góp ý, nhưng không trả lời từng góp ý." · "Cho phép chúng mình liên hệ qua email". *Công sức:* S. *Cần Owner:* có.

**F-S3-12 · S2 · A · defect — Chữ ở Cá nhân khó hiểu với người không quen công nghệ.**
*Quan sát:* "Điều được nhớ — Chưa có thông tin được nhớ"; "Quyền riêng tư và đồng ý — Mỗi mục đích, phiên bản và cách thay đổi"; "Đăng nhập bằng email để đồng bộ hồ sơ, quyền dữ liệu và check-in có đồng ý"; "Các lựa chọn đã đăng nhập được ghi thành sự kiện vào sổ đồng ý"; "Hình body map"; "Không có suy luận sức khỏe dài hạn. Một phản hồi khó chịu hơn không thành sở thích mặc định."; chân trang "Nếu một tính năng chưa có kết nối…". Nút trạng thái không nhất quán: thẻ AI hiện nút "Đồng ý" (hành động), các thẻ khác hiện "Tắt" (trạng thái).
*Diễn giải:* N2 (40–60 tuổi) không đoán được "đồng bộ", "mục đích", "sổ đồng ý"; nhãn nút lẫn hành động và trạng thái dễ bấm nhầm.
*Khuyến nghị (Owner ký):* "Điều được nhớ" → "Chút nhớ gì từ bạn"; "Mỗi mục đích, phiên bản và cách thay đổi" → "Chọn dữ liệu nào được lưu hoặc chia sẻ. Đổi lúc nào cũng được."; "đồng bộ hồ sơ, quyền dữ liệu và check-in" → "lưu hồ sơ và check-in để xem lại khi đổi điện thoại"; "Hình body map" → "Hình cơ thể minh hoạ"; mọi công tắc dùng một kiểu: trạng thái "Bật/Tắt" kèm nhãn hành động cho trình đọc màn hình. *Công sức:* M. *Cần Owner:* có.

**F-S3-13 · S2 · A · defect — Tên bài mang số thứ tự nội bộ và bị đánh số lệch.**
*Quan sát:* chuỗi Cổ và vai hiện "Bài 1 trên 4" nhưng tiêu đề là "06 · Chuyển động cổ và lưng trên", rồi "07 …", "11 …", "14 …". Khoá 1 có "17 · Chuyển động nhẹ · bài 17", "18 · Chuyển động nhẹ · bài 18", nhiều bài gần như cùng tên ("10 · Chuyển động nhẹ toàn thân", "13 · Chuyển động nhẹ toàn thân"), "gân kheo", "Lăn lưng với vòng" không nói cần vòng, mô tả của mọi bài cùng một câu chung.
*Diễn giải:* hai hệ số ("Bài 1 trên 4" và "06 ·") làm N1 tưởng mình nhảy bài; tên trùng khó chọn; từ chuyên môn xa lạ.
*Khuyến nghị:* hiện tên bài không số thứ tự kho, hoặc dùng số của chuỗi; đặt tên mô tả khác nhau; thêm "Cần: vòng" khi có dụng cụ. Việc này nằm ở nội dung kênh/giảng viên (Owner xử lý), không đụng JSON bài đã duyệt. *Công sức:* M. *Cần Owner:* có.

**F-S3-15 · S2 · B (+A local) · decision-risk — Màn dừng khi đau không có dòng gọi cấp cứu, trừ nhánh tự làm hại.**
*Quan sát:* "Tôi đang đau hoặc khó chịu" → "Nếu bạn đang đau… hãy dừng lại và nghỉ. Mình không thay được người hướng dẫn." + "Hãy đến cơ sở y tế gần nhất để được kiểm tra." + nút bản đồ + "Bài nhẹ". Dòng "Nếu bạn đang gặp nguy hiểm ngay, hãy gọi 115" (`chut.stop.urgent`) chỉ hiện khi nhánh tự làm hại được kích hoạt (`ChutPainScreen.tsx:61`), nhánh này phụ thuộc đường AI đang đóng. Bảy chữ này do Owner duyệt 6/12 ("đã chốt").
*Diễn giải:* nhãn nút gộp "đau hoặc khó chịu" rất rộng: mỏi nhẹ và đau ngực dùng chung màn. Với N2, thiếu dấu hiệu "khi nào cần gọi ngay" là chỗ an toàn yếu nhất của app. Ngược lại, "đến cơ sở y tế" cho mọi cơn mỏi có thể làm người dùng lo quá mức.
*Khuyến nghị (cần người có chuyên môn y và Owner duyệt):* thêm dòng luôn hiện: "Nếu bạn đau ngực, khó thở, choáng váng, tê hoặc đau dữ dội đột ngột, hãy gọi 115 hoặc nhờ người bên cạnh giúp." và tách "Nếu chỉ hơi mỏi, bạn có thể nghỉ và thử bài nhẹ." *Công sức:* S. *Cần Owner:* có.

**F-S3-16 · S2 · B · defect — Khối "Lợi ích có thể có" chưa duyệt có câu về kết quả, và nhãn "Chuyên gia" không nêu ai.**
*Quan sát:* `freeCourses.ts:59` (`reviewed:false`): "Nhiều người thấy cơ thể nhẹ nhõm hơn sau khi vận động nhẹ…" hiển thị như nội dung thường, không có chữ "bản nháp chưa duyệt" (chú thích mã ghi "the screen says so", nhưng quy tắc 30/11 là không hiện nhãn nào khi tắt). Khi bật, nhãn "Chuyên gia đã thẩm định" không nêu tên hoặc chuyên môn. Hồ sơ Play tự ghi quy tắc "không 'đã được chuyên gia xác nhận'".
*Diễn giải:* câu "nhẹ nhõm hơn" là câu nói về kết quả; "chuyên gia" vô danh khó kiểm chứng. Phần bật nhãn live: CHƯA CHẠY.
*Khuyến nghị:* bỏ câu "Nhiều người thấy…" hoặc thay bằng "Bài rất ngắn, bạn tự chọn và dừng khi muốn."; khi bật nhãn, nêu vai trò người duyệt (ví dụ "bác sĩ phục hồi chức năng", đúng với người thật) hoặc không dùng nhãn. *Công sức:* S. *Cần Owner:* có.

**F-S3-17 · S2 · B (+A) · gap — Ảnh người ở màn chào và Hôm nay không có nhãn AI trong app.**
*Quan sát:* hồ sơ Play (mục 1.2, câu hỏi Q4) ghi ảnh đầu trang, màn chào, sơ đồ cơ thể do AI tạo và "đã gắn nhãn" trên Console; trong app, màn chào và Hôm nay không có chữ nào về nguồn ảnh (chỉ alt text "Người ngồi thư giãn trên thảm yoga"). Nhãn "HÌNH AI" chỉ nằm ở bài đọc (`ReadingLearnerScreens.tsx:84`); PRODUCT_DECISIONS nói nhãn "luôn hiện" nhưng chỉ nói về loại bài đọc. Tôi không tự xác minh nguồn ảnh, chỉ dựa vào hồ sơ Play.
*Diễn giải:* N2 có thể tin người trong ảnh là giảng viên hoặc người dùng thật.
*Khuyến nghị:* thêm dòng nhỏ "Hình minh hoạ do AI tạo" ở màn chào/Hôm nay, hoặc thay ảnh bằng ảnh thật có đồng ý. *Công sức:* S–M. *Cần Owner:* có.

**F-S3-18 · S2 · A · gap — Địa chỉ gốc của web không có thẻ xem trước khi chia sẻ.**
*Quan sát (live):* `index.html` chỉ có `description` ("Vạn chút an yên. Check-in, chọn một buổi tập nhẹ nhàng và ghi lại hành trình theo cách của bạn.") và không có `og:*`, `twitter:*`; ngược lại `public/tap/*.html` có đủ og với câu rất tốt. Mô tả mở bằng "Check-in" (từ lạ với N1), không nói "miễn phí", "video ngắn".
*Diễn giải:* kênh K-web chủ yếu chia sẻ địa chỉ gốc; xem trước trên mạng xã hội sẽ trống. Giao cho S4 đánh giá mặt kỹ thuật; tôi chỉ đánh giá chữ.
*Khuyến nghị:* thêm og và đổi mô tả: "Video yoga ngắn, miễn phí. Chọn một vùng, tập vài phút, không cần tài khoản." *Công sức:* S. *Cần Owner:* có (chữ).

### Nhóm S3 (nhẹ)

**F-S3-14 · S3 · A/B · defect — Chính tả và nhất quán.** (a) "Chỉ xoá trên máy này. Buổi trong tài khoản xoá ở Tài khoản." (`journey.ts:72`): kiểu dấu cũ và gọi sai nơi: tab là "Cá nhân"; (b) "minh hoạ" (`ReadingLearnerScreens.tsx:62,84`, `freeCourses.ts:85`) lẫn "minh họa"; (c) Hướng dẫn ghi đáp án "không thay đổi" còn giao diện ghi "Như cũ"; (d) tự xưng lẫn "Mình/Chúng tôi/MCY/Owner"; (e) chuỗi chữ chết `dialogue.*` ("TRỢ LÝ AI") còn trong bảng i18n nhưng không có màn nào dùng (rg: 0 nơi dùng) — để dọn kẻo ai đó bật lại. *Khuyến nghị:* thống nhất "xóa/họa"; sửa "ở Cá nhân"; dùng "Như cũ" ở mọi nơi. *Công sức:* S.

**F-S3-19 · S3 · B · decision-risk — "chưa dùng AI" và "an yên".** "chưa" hàm ý AI sẽ đến; hồ sơ Play (mục 3.1) tự đặt câu hỏi có nên dùng "chưa dùng AI". Khẩu hiệu "Vạn chút an yên" mang tính khát vọng, không hứa kết quả, phù hợp brand. *Khuyến nghị (Owner xem xét):* giữ "Gợi ý theo quy tắc" và bỏ "· chưa dùng AI" nếu không muốn gợi ý có AI sắp tới; hoặc giữ vì tính minh bạch. Không coi là lỗi.

**F-S3-20 · S3 · A · gap — "Một chạm là bắt đầu."** Chạm một vùng mở màn chuỗi; còn phải bấm **Phát** ("Bạn tự bấm Phát ở bài đầu"), tổng từ màn chào là 3 chạm. Nhẹ, đúng tinh thần; có thể đổi "Chạm một vùng là vào bài ngay."

## 6. Bản viết lại đề xuất (tổng hợp, để Owner ký)

| Vị trí | Hiện tại | Đề xuất |
|---|---|---|
| Màn chào, dòng 1 | Khám phá cơ thể qua từng chuyển động | Video yoga ngắn, miễn phí, mở là tập |
| Màn chào, dòng 3 | Chọn lộ trình riêng, tập theo nhịp của bạn | Tập theo nhịp của bạn, dừng lúc nào cũng được |
| Nút sau check-in | Tìm bài phù hợp | Xem bài học |
| Hàng Cá nhân | Hướng dẫn và liên hệ | Hướng dẫn và liên hệ (kèm email thật) hoặc chỉ "Hướng dẫn" |
| Góp ý | …giúp Owner… Owner đọc mọi góp ý… | …giúp đội Một chút yoga… Chúng mình đọc mọi góp ý… |
| Đồng ý bắt buộc | Tôi đồng ý điều khoản và thông báo · phiên bản 0.1 | Tôi đã đọc và đồng ý [Điều khoản sử dụng] và [Chính sách quyền riêng tư] |
| Điều được nhớ | Điều được nhớ | Chút nhớ gì từ bạn |
| Quyền riêng tư (chi tiết) | Mỗi mục đích, phiên bản và cách thay đổi | Chọn dữ liệu nào được lưu hoặc chia sẻ. Đổi lúc nào cũng được. |
| Màn dừng khi đau (thêm dòng) | (không có) | Nếu bạn đau ngực, khó thở, choáng váng, tê hoặc đau dữ dội đột ngột, hãy gọi 115 hoặc nhờ người bên cạnh giúp. |
| Lợi ích khoá 1 | Nhiều người thấy cơ thể nhẹ nhõm hơn sau khi vận động nhẹ… | Bài rất ngắn, bạn tự chọn và dừng khi muốn. |
| Mô tả Play (thêm) | (không nói độ dài) | Mỗi bài chỉ khoảng một phút; một chuỗi gợi ý vài phút. |
| `index.html` description | Check-in, chọn một buổi tập nhẹ nhàng… | Video yoga ngắn, miễn phí. Chọn một vùng, tập vài phút, không cần tài khoản. |

## 7. Giới hạn của kết luận

- Thấy chữ ≠ thấy người dùng thật: chưa có thử nghiệm đọc hiểu với N1/N2; điểm "độ rõ" dựa trên đọc và đối chiếu thuật ngữ.
- Live đọc với tư cách khách; phần chữ dành cho tài khoản (đồng ý sau xác minh email, Dùng thử sớm khi có chương trình, Lớp trực tuyến, thông báo) chỉ đọc qua mã.
- Tuyên bố pháp lý và Play: tôi chỉ nêu chữ nói khác việc; kết luận thuộc T2.

```json
{
  "agent": "S3-copy",
  "model": "sonnet",
  "evidence_scope": "Chữ vi-VN trong src/i18n, src/screens, src/courses, src/share, src/library, src/earlyAccess, src/feedback; public/{privacy,terms,delete-account}.html, public/tap/*.html, index.html; PLAY_LISTING_PRODUCTION_1_0.vi.md; bản dựng local 5199 (khách) và trang live (khách, chỉ đọc). Chưa chạy: màn có đăng nhập, Android/iOS, thiết bị thật, Dùng thử sớm khi có chương trình.",
  "scores": {
    "giong_dieu_dung_brand": {"score": 3.5, "evidence": ["F-S3-21", "F-S3-11", "F-S3-14"]},
    "tuyen_bo_suc_khoe_an_toan": {"score": 3.0, "evidence": ["F-S3-23", "F-S3-15", "F-S3-16"]},
    "trung_thuc_du_lieu_AI_nhan": {"score": 2.0, "evidence": ["F-S3-01", "F-S3-17", "F-S3-22", "F-S3-25"]},
    "do_ro_thuat_ngu_chinh_ta": {"score": 2.5, "evidence": ["F-S3-11", "F-S3-12", "F-S3-13", "F-S3-14"]},
    "nhat_quan_chao_play_thuc_te": {"score": 2.5, "evidence": ["F-S3-04", "F-S3-07", "F-S3-08", "F-S3-09", "F-S3-10"]},
    "ban_EN_khong_lot_ra_nguoi_dung": {"score": 4.0, "evidence": ["F-S3-24"]},
    "loi_va_trang_thai_rong_co_buoc_tiep": {"score": 3.0, "evidence": ["F-S3-26", "F-S3-05"]},
    "luong_chinh_chu_dan_duong_hieu_app_den_bai_dau": {"score": 3.0, "evidence": ["F-S3-07", "F-S3-20", "F-S3-21"]}
  },
  "channel_view": {
    "K-web": "conditional",
    "K-and-closed": "conditional",
    "K-and-prod": "not_ready"
  },
  "findings": [
    {"id": "F-S3-01", "title": "Chữ về AI (công tắc Đồng ý, Điều được nhớ, bài hướng dẫn) còn hiện trong khi bản 1.0 'chưa dùng AI'", "severity": "S1", "evidence_grade": "A", "affected": ["N1", "N2", "N3"], "type": "defect",
     "observation": "Live: Cá nhân > Quyền riêng tư có thẻ 'Dùng check-in với trợ lý AI' với nút Đồng ý; Điều được nhớ có 'Đồng ý cho xử lý khi tính năng được mở'; Hướng dẫn có bài về AI. Hôm nay ghi 'chưa dùng AI'; privacy.html: 'Phiên bản này không dùng AI'. AI_CLIENT_ENABLED=false không ẩn các dòng này.",
     "interpretation": "Hai câu trái nhau cạnh nhau làm N2 mất tin cậy; bấm Đồng ý ghi sự kiện đồng ý cho tính năng chưa có. Mức pháp lý/Play để T2.",
     "recommendation": "Ẩn các thẻ AI khi AI_CLIENT_ENABLED=false, hoặc thay bằng một dòng chỉ-đọc 'Bản này không dùng AI. Nếu sau này có, mình sẽ hỏi bạn trước.' (Owner duyệt).",
     "effort": "S", "needs_owner": true,
     "evidence": ["src/screens/account/AccountDetailScreen.tsx:190", "src/screens/account/AccountDetailScreen.tsx:201", "src/screens/account/accountData.ts:6", "src/screens/help/articles.ts", "reports/assets/S3/live-03-privacy-ai-toggle.png", "reports/assets/S3/text-live-welcome-home-profile-privacy.txt"]},
    {"id": "F-S3-02", "title": "Hàng 'Dùng thử sớm' mời thử 'Trợ lý Chút' (AI) trên bản live dù 1.0 không có AI", "severity": "S2", "evidence_grade": "A", "affected": ["N1", "N3"], "type": "decision-risk",
     "observation": "Live (khách): Cá nhân có 'Dùng thử sớm', mở ra 'Dùng thử Trợ lý Chút trước khi mở cho mọi người.'; chữ chương trình nhắc 'gửi câu cho AI'. Không gated bởi AI_CLIENT_ENABLED. Màn khi đã đăng nhập và có chương trình: CHƯA CHẠY.",
     "interpretation": "Trái với phạm vi 1.0 và 'chưa dùng AI'; dễ hiểu nhầm Chút hiện tại là trợ lý AI.",
     "recommendation": "Owner quyết: ẩn hàng cho tới khi mở AI hoặc đổi chữ trung tính.",
     "effort": "S", "needs_owner": true,
     "evidence": ["src/i18n/earlyAccess.ts:6", "src/earlyAccess/EarlyAccessEntry.tsx", "reports/assets/S3/live-06-early-access-guest.png"]},
    {"id": "F-S3-03", "title": "Bước đồng ý bắt buộc không có liên kết tới điều khoản, ghi 'phiên bản 0.1', còn nhắc 'năng lượng' và AI", "severity": "S1", "evidence_grade": "B", "affected": ["N1", "N2", "N3"], "type": "defect",
     "observation": "ConsentScreen không có liên kết privacy/terms; nút 'phiên bản 0.1' trong khi web là điều khoản 0.2 và chính sách 0.7; thẻ 'Lưu check-in cơ thể và năng lượng' và 'Cho phép AI hỗ trợ trao đổi ngắn' nêu 'năng lượng' (bước đã bỏ) và dịch vụ AI bên ngoài. Hiển thị qua ?review-screen=consent (local); luồng thật CHƯA CHẠY.",
     "interpretation": "Người dùng đồng ý điều khoản họ không đọc được tại chỗ; chữ tả tính năng không tồn tại gây nghi ngờ.",
     "recommendation": "Thêm hai liên kết ngay trên nút, thống nhất số phiên bản, bỏ 'năng lượng' và thẻ AI khi AI đóng. Đề xuất: 'Tôi đã đọc và đồng ý [Điều khoản sử dụng] và [Chính sách quyền riêng tư].'",
     "effort": "S", "needs_owner": true,
     "evidence": ["src/screens/consent/ConsentScreen.tsx:15", "src/screens/consent/ConsentScreen.tsx:18", "src/backend/learnerData.ts:25", "reports/assets/S3/local-09-consent-review-screen.png"]},
    {"id": "F-S3-04", "title": "privacy.html 0.7 (live) thiếu Góp ý và đo lường, còn liệt kê 'mức năng lượng'", "severity": "S1", "evidence_grade": "A", "affected": ["N2", "N3"], "type": "gap",
     "observation": "Live privacy.html: 'Phiên bản 0.7 · cập nhật 3/12/2026', không có 'góp ý' hay 'đo lường', có 'mức năng lượng'; mục 5 dẫn hai đường khác nhau tới 'Xóa dữ liệu đã lưu'. Live app có Góp ý cho khách (văn bản tự do tới 1.000 ký tự).",
     "interpretation": "Trang công khai nói thiếu việc app thật làm; mức pháp lý do T2 quyết.",
     "recommendation": "Ra bản 0.8 trước truyền thông: thêm Góp ý và đo lường (nếu bật), bỏ 'mức năng lượng', thống nhất đường dẫn xoá dữ liệu.",
     "effort": "M", "needs_owner": true,
     "evidence": ["public/privacy.html", "docs/release/PLAY_LISTING_PRODUCTION_1_0.vi.md (mục 0.1, 1.5)", "src/i18n/feedback.ts"]},
    {"id": "F-S3-05", "title": "Không có kênh liên hệ trong app dù hàng menu ghi 'liên hệ'", "severity": "S1", "evidence_grade": "A", "affected": ["N1", "N2", "N3"], "type": "gap",
     "observation": "Hàng 'Hướng dẫn và liên hệ' dẫn tới màn ghi 'hiện chưa có kênh gửi yêu cầu trong ứng dụng'; không có email trong src (rg 0 kết quả); email chỉ ở 3 trang web pháp lý; Góp ý ghi không trả lời từng góp ý; màn Bảo mật bảo 'liên hệ kênh hỗ trợ của MCY' không nêu kênh.",
     "interpretation": "Người gặp sự cố tài khoản hoặc cần hỏi sau quảng cáo không biết gửi cho ai.",
     "recommendation": "Hiện địa chỉ liên hệ công khai ngay ở Hỗ trợ và Bảo mật hoặc đổi nhãn hàng thành 'Hướng dẫn'. Đề xuất: 'Cần giúp thêm? Gửi email tới magicpendigital@gmail.com. Chúng mình đọc mọi thư nhưng có thể trả lời chậm.' (Owner xác nhận).",
     "effort": "S", "needs_owner": true,
     "evidence": ["src/screens/account/AccountDetailScreen.tsx:223", "src/screens/help/HelpArticleScreen.tsx:17", "src/screens/account/ProfileScreen.tsx:105", "reports/assets/S3/text-local-programme-help-privacy.txt"]},
    {"id": "F-S3-06", "title": "Chữ 'bản rà soát, chưa phải văn bản pháp lý cuối cùng' hiện cho người dùng", "severity": "S2", "evidence_grade": "A", "affected": ["N2", "N3"], "type": "decision-risk",
     "observation": "Live Quyền riêng tư: 'Nội dung sẽ được cập nhật khi chính sách chính thức được phê duyệt.' và 'Điều khoản, quyền riêng tư và AI: bản rà soát, chưa phải văn bản pháp lý cuối cùng'. AGENTS.md: consent copy là review text.",
     "interpretation": "Trung thực nhưng giảm tin cậy ngay lúc xin dữ liệu sức khoẻ; cần gỡ khi Owner đã ký văn bản.",
     "recommendation": "Gỡ khi đã duyệt; trước đó viết mềm: 'Điều khoản và chính sách này đang được hoàn thiện. Bạn xem bản đầy đủ ở hai liên kết bên dưới.'",
     "effort": "S", "needs_owner": true,
     "evidence": ["src/screens/account/AccountDetailScreen.tsx:195", "src/screens/account/AccountDetailScreen.tsx:212", "reports/assets/S3/live-04-privacy-disclaimer.png"]},
    {"id": "F-S3-07", "title": "Ba dòng lợi ích ở màn chào mơ hồ; 'Chọn lộ trình riêng' nói quá thực tế (biểu tượng khoá)", "severity": "S2", "evidence_grade": "A", "affected": ["N1", "N3"], "type": "gap",
     "observation": "Live và local: ba dòng không nói miễn phí, video ngắn, không cần tài khoản; dòng 3 'Chọn lộ trình riêng' kèm biểu tượng khoá, trong khi thực tế là 4 vùng theo luật và chương trình 7 ngày cố định.",
     "interpretation": "N1 không hiểu nhận gì trong vài giây; N3 kỳ vọng lộ trình cá nhân hoá không có.",
     "recommendation": "Đề xuất (Owner ký): 'Video yoga ngắn, miễn phí, mở là tập' / 'Lắng nghe cơ thể, chọn bài hợp với hôm nay' / 'Tập theo nhịp của bạn, dừng lúc nào cũng được'.",
     "effort": "S", "needs_owner": true,
     "evidence": ["src/i18n/welcome.ts:3-5", "src/screens/welcome/WelcomeScreen.tsx:22", "reports/assets/S3/live-01-welcome.png"]},
    {"id": "F-S3-08", "title": "Độ dài thật của bài (khoảng một phút) không được nói ở màn chào hay mô tả Play", "severity": "S2", "evidence_grade": "A", "affected": ["N1", "N3"], "type": "gap",
     "observation": "Khoá 1: bài 0:17 đến 1:04; Hôm nay '4 bài · ~2 phút'; 7 ngày '2 bài · khoảng 1 phút'. Màn chào và mô tả Play không nói độ dài. Chỉ đo khoá 1.",
     "interpretation": "Người nghĩ 'bài yoga' là buổi dài sẽ thất vọng; nếu biết trước là 'một chút' thì khớp tên app.",
     "recommendation": "Thêm vào Play và màn chào: 'Mỗi bài chỉ khoảng một phút; một chuỗi gợi ý vài phút.' (đối chiếu số thật).",
     "effort": "S", "needs_owner": true,
     "evidence": ["reports/assets/S3/text-local-programme-help-privacy.txt", "docs/release/PLAY_LISTING_PRODUCTION_1_0.vi.md (mục 2.2)"]},
    {"id": "F-S3-09", "title": "Mô tả Play nháp hứa 'bài đọc ngắn' mà live không hiện", "severity": "S2", "evidence_grade": "A", "affected": ["N1", "N3"], "type": "gap",
     "observation": "Play mục 2.2: 'cùng một số bài đọc ngắn'; live Khám phá không có 'ĐỌC THÊM' (ReadingEntry chỉ hiện khi Owner bật từng bài).",
     "interpretation": "Hứa nội dung chưa có; AGENTS coi bài đọc là phụ.",
     "recommendation": "Bỏ cụm này khỏi mô tả hoặc chỉ giữ khi đã bật ít nhất một bài.",
     "effort": "S", "needs_owner": true,
     "evidence": ["docs/release/PLAY_LISTING_PRODUCTION_1_0.vi.md (mục 2.2, 3.1)", "src/courses/DiscoverScreen.tsx:49", "reports/assets/S3/text-local-journey-discover-profile.txt"]},
    {"id": "F-S3-10", "title": "Nút 'Tìm bài phù hợp' sau check-in hứa khớp bài, nhưng danh sách không dựa trên check-in", "severity": "S2", "evidence_grade": "A", "affected": ["N2", "N3"], "type": "gap",
     "observation": "checkin.guest.find dẫn tới danh sách Khám phá; Khám phá ghi 'không dựa trên check-in'; Hướng dẫn ghi 'MCY chưa chọn bài dựa trên check-in'.",
     "interpretation": "N2 vừa khai vùng khó chịu có thể tin app đã chọn bài an toàn cho mình.",
     "recommendation": "Đổi nhãn thành 'Xem bài học' (Owner ký).",
     "effort": "S", "needs_owner": true,
     "evidence": ["src/i18n/checkin.ts:21", "src/screens/checkin/CheckinFooter.tsx:27", "reports/assets/S3/text-local-programme-help-privacy.txt"]},
    {"id": "F-S3-11", "title": "Từ nội bộ 'Owner' hiện cho người học (màn Góp ý live)", "severity": "S2", "evidence_grade": "A", "affected": ["N1", "N2", "N3"], "type": "defect",
     "observation": "Live Góp ý: 'Góp ý giúp Owner sửa lỗi… Owner đọc mọi góp ý nhưng không trả lời từng góp ý', 'Cho phép Owner liên hệ qua email', hàng Cá nhân 'cho Owner'; thêm 'Owner' trong chut.pool.usedLessons, result.whyRule.",
     "interpretation": "Từ tiếng Anh nội bộ, người dùng không biết là ai; giọng lạnh so với brand.",
     "recommendation": "Đề xuất: 'Góp ý giúp đội Một chút yoga sửa lỗi và làm app tốt hơn. Chúng mình đọc mọi góp ý, nhưng không trả lời từng góp ý.'",
     "effort": "S", "needs_owner": true,
     "evidence": ["src/i18n/feedback.ts:5", "src/i18n/feedback.ts:23-31", "src/i18n/feedback.ts:45", "reports/assets/S3/live-05-feedback-owner.png"]},
    {"id": "F-S3-12", "title": "Chữ hành chính và thuật ngữ khó hiểu ở Cá nhân; nút công tắc lẫn hành động và trạng thái", "severity": "S2", "evidence_grade": "A", "affected": ["N1", "N2"], "type": "defect",
     "observation": "'Điều được nhớ', 'Mỗi mục đích, phiên bản và cách thay đổi', 'đồng bộ hồ sơ, quyền dữ liệu', 'sổ đồng ý', 'Hình body map', 'Không có suy luận sức khỏe dài hạn…'; thẻ AI hiện nút 'Đồng ý' (hành động) còn thẻ khác hiện 'Tắt' (trạng thái).",
     "interpretation": "N2 không đoán được nghĩa; nhãn nút không nhất quán dễ bấm nhầm.",
     "recommendation": "Viết lại bằng từ thường: 'Chút nhớ gì từ bạn', 'Chọn dữ liệu nào được lưu hoặc chia sẻ. Đổi lúc nào cũng được.', 'Hình cơ thể minh hoạ'; thống nhất công tắc Bật/Tắt.",
     "effort": "M", "needs_owner": true,
     "evidence": ["src/screens/account/ProfileScreen.tsx:92-93", "src/screens/account/AccountDetailScreen.tsx:189-201", "reports/assets/S3/local-10-profile.png"]},
    {"id": "F-S3-13", "title": "Tên bài mang số thứ tự kho và lệch với 'Bài 1 trên 4'; tên trùng; từ chuyên môn", "severity": "S2", "evidence_grade": "A", "affected": ["N1", "N2"], "type": "defect",
     "observation": "Chuỗi Cổ và vai: 'Bài 1 trên 4' nhưng tiêu đề '06 · …', rồi '07', '11', '14'; khoá 1 có '17 · Chuyển động nhẹ · bài 17', '18 · …bài 18', nhiều tên gần giống ('10/13 · Chuyển động nhẹ toàn thân'), 'gân kheo', 'Lăn lưng với vòng' không nói cần vòng; mô tả mọi bài cùng một câu.",
     "interpretation": "Hai hệ số làm N1 tưởng nhảy bài; tên trùng khó chọn.",
     "recommendation": "Hiện tên không có số kho hoặc dùng số của chuỗi; đặt tên mô tả khác nhau; thêm 'Cần: vòng' khi có dụng cụ. Việc ở nội dung kênh (Owner), không sửa JSON bài đã duyệt.",
     "effort": "M", "needs_owner": true,
     "evidence": ["reports/assets/S3/local-08-chut-sequence.png", "reports/assets/S3/text-local-programme-help-privacy.txt"]},
    {"id": "F-S3-14", "title": "Chính tả và nhất quán: 'xoá'/'minh hoạ' lẫn kiểu mới, nhãn điều hướng sai 'ở Tài khoản', 'không thay đổi' vs 'Như cũ', đại từ lẫn lộn, chuỗi i18n chết 'TRỢ LÝ AI'", "severity": "S3", "evidence_grade": "B", "affected": ["N1", "N2", "N3"], "type": "defect",
     "observation": "journey.ts:72 'Chỉ xoá trên máy này. Buổi trong tài khoản xoá ở Tài khoản.' (tab là Cá nhân); 'minh hoạ' ở ReadingLearnerScreens và freeCourses; Hướng dẫn 'không thay đổi' vs giao diện 'Như cũ'; tự xưng Mình/Chúng tôi/MCY/Owner; dialogue.* không có màn nào dùng.",
     "interpretation": "Lỗi nhỏ nhưng làm giảm độ chỉn chu; nhãn điều hướng sai làm người tìm nút xoá lạc đường.",
     "recommendation": "Thống nhất 'xóa/họa'; sửa 'ở Cá nhân'; dùng 'Như cũ' mọi nơi; dọn chuỗi chết.",
     "effort": "S", "needs_owner": false,
     "evidence": ["src/i18n/journey.ts:72", "src/library/ReadingLearnerScreens.tsx:62", "src/courses/freeCourses.ts:85", "src/screens/help/articles.ts", "src/i18n/dialogue.ts"]},
    {"id": "F-S3-15", "title": "Màn dừng khi đau không có dòng gọi cấp cứu, trừ nhánh tự làm hại (đang đóng)", "severity": "S2", "evidence_grade": "B", "affected": ["N2"], "type": "decision-risk",
     "observation": "Nút 'Tôi đang đau hoặc khó chịu' dẫn tới 'hãy dừng lại và nghỉ… đến cơ sở y tế gần nhất'; dòng gọi 115 (chut.stop.urgent) chỉ hiện khi selfHarm (ChutPainScreen.tsx:61), phụ thuộc đường AI đóng. Chữ do Owner duyệt 6/12. Ảnh local xác nhận màn.",
     "interpretation": "Mỏi nhẹ và đau ngực dùng chung một màn; thiếu dấu hiệu 'khi nào cần gọi ngay' là chỗ an toàn yếu nhất cho N2.",
     "recommendation": "Cần người có chuyên môn y và Owner duyệt: thêm dòng luôn hiện 'Nếu bạn đau ngực, khó thở, choáng váng, tê hoặc đau dữ dội đột ngột, hãy gọi 115 hoặc nhờ người bên cạnh giúp.' và tách trường hợp chỉ hơi mỏi.",
     "effort": "S", "needs_owner": true,
     "evidence": ["src/i18n/chut.ts:46-48", "src/screens/chut/ChutPainScreen.tsx:61", "reports/assets/S3/local-07-pain-stop.png"]},
    {"id": "F-S3-16", "title": "Khối 'Lợi ích có thể có' chưa duyệt có câu về kết quả; nhãn 'Chuyên gia đã thẩm định' không nêu ai", "severity": "S2", "evidence_grade": "B", "affected": ["N2"], "type": "defect",
     "observation": "freeCourses.ts:59 (reviewed:false): 'Nhiều người thấy cơ thể nhẹ nhõm hơn sau khi vận động nhẹ…' hiện như nội dung thường; khi Owner bật, nhãn 'Chuyên gia đã thẩm định' không nêu tên hay chuyên môn. Hồ sơ Play tự đặt quy tắc không dùng 'đã được chuyên gia xác nhận'. Bản bật nhãn live: CHƯA CHẠY.",
     "interpretation": "Câu về kết quả không nguồn; 'chuyên gia' vô danh khó kiểm chứng.",
     "recommendation": "Bỏ hoặc thay bằng 'Bài rất ngắn, bạn tự chọn và dừng khi muốn.'; khi bật nhãn, nêu vai trò người duyệt đúng sự thật.",
     "effort": "S", "needs_owner": true,
     "evidence": ["src/courses/freeCourses.ts:59", "src/courses/CourseDetailScreen.tsx:244"]},
    {"id": "F-S3-17", "title": "Ảnh người ở màn chào và Hôm nay không có nhãn AI trong app (theo hồ sơ Play là ảnh AI)", "severity": "S2", "evidence_grade": "B", "affected": ["N1", "N2"], "type": "gap",
     "observation": "Hồ sơ Play ghi ảnh đầu trang/chào/sơ đồ cơ thể do AI tạo và gắn nhãn trên Console; trong app các màn đó không có chữ về nguồn ảnh (chỉ alt text). 'HÌNH AI' chỉ ở bài đọc. Tôi không tự xác minh nguồn ảnh.",
     "interpretation": "N2 có thể tin người trong ảnh là giảng viên hoặc người dùng thật.",
     "recommendation": "Thêm dòng nhỏ 'Hình minh hoạ do AI tạo' hoặc thay bằng ảnh thật có đồng ý.",
     "effort": "S", "needs_owner": true,
     "evidence": ["docs/release/PLAY_LISTING_PRODUCTION_1_0.vi.md (mục 1.2, Q4)", "src/screens/welcome/WelcomeScreen.tsx:20", "src/library/ReadingLearnerScreens.tsx:84", "reports/assets/S3/live-01-welcome.png"]},
    {"id": "F-S3-18", "title": "Địa chỉ gốc của web không có thẻ og; mô tả mở bằng 'Check-in'", "severity": "S2", "evidence_grade": "A", "affected": ["N1"], "type": "gap",
     "observation": "Live: chỉ có description 'Vạn chút an yên. Check-in, chọn một buổi tập nhẹ nhàng…'; không og:*, twitter:*. Ngược lại public/tap/*.html có og đầy đủ.",
     "interpretation": "Kênh K-web chủ yếu chia sẻ địa chỉ gốc; xem trước trống. Mặt kỹ thuật giao S4.",
     "recommendation": "Thêm og và đổi mô tả: 'Video yoga ngắn, miễn phí. Chọn một vùng, tập vài phút, không cần tài khoản.'",
     "effort": "S", "needs_owner": true,
     "evidence": ["index.html:7", "public/tap/co-vai.html", "reports/assets/S3/text-live-welcome-home-profile-privacy.txt"]},
    {"id": "F-S3-19", "title": "'chưa dùng AI' hàm ý AI sắp tới; khẩu hiệu 'an yên' mang tính khát vọng", "severity": "S3", "evidence_grade": "B", "affected": ["N1", "N2"], "type": "decision-risk",
     "observation": "Thẻ Chút ghi 'Gợi ý theo quy tắc · chưa dùng AI'; Play mục 3.1 tự hỏi có nên dùng chữ này. Khẩu hiệu 'Vạn chút an yên' và câu trích 'An yên bắt đầu từ những điều nhỏ bé' là chữ đã chốt.",
     "interpretation": "Không phải lỗi: 'chưa' trung thực nhưng gợi AI sắp có; khẩu hiệu không hứa kết quả cụ thể.",
     "recommendation": "Owner xem xét giữ 'Gợi ý theo quy tắc' và bỏ '· chưa dùng AI' nếu không muốn báo trước AI.",
     "effort": "S", "needs_owner": true,
     "evidence": ["src/screens/chut/ChutCard.tsx:120", "brand/BRAND_GUIDELINES.md", "docs/release/PLAY_LISTING_PRODUCTION_1_0.vi.md (mục 3.1)"]},
    {"id": "F-S3-20", "title": "'Một chạm là bắt đầu' hơi nói quá (còn phải bấm Phát)", "severity": "S3", "evidence_grade": "A", "affected": ["N1"], "type": "gap",
     "observation": "Chạm một vùng mở màn chuỗi, rồi 'Bạn tự bấm Phát ở bài đầu'; từ màn chào tổng 3 chạm.",
     "interpretation": "Nhẹ; đúng tinh thần ≤ 3 chạm.",
     "recommendation": "Đề xuất: 'Chạm một vùng là vào bài ngay.'",
     "effort": "S", "needs_owner": true,
     "evidence": ["src/screens/chut/ChutCard.tsx:116", "reports/assets/S3/local-08-chut-sequence.png"]},
    {"id": "F-S3-21", "title": "Giọng điệu nhất quán, dịu, đúng brand; không dấu chấm than, không emoji", "severity": "S3", "evidence_grade": "A", "affected": ["N1", "N2", "N3"], "type": "strength",
     "observation": "rg dấu '!' trong chữ vi-VN i18n: 0; emoji trong thư mục người học: 0; đọc innerText toàn bộ các màn chào, Hôm nay, Chút, Khám phá, 7 ngày, Hành trình rỗng, Cá nhân (local+live): 'mình/bạn', 'Một chút là đủ, khi nào bạn muốn', 'không có “chuỗi” để giữ'.",
     "interpretation": "Giữ đúng 'không ép, không áp lực' của brand.",
     "recommendation": "Giữ; dùng làm mẫu khi viết lại các màn Cá nhân.",
     "effort": "S", "needs_owner": false,
     "evidence": ["src/i18n/programme.ts", "src/i18n/journey.ts", "reports/assets/S3/text-local-journey-discover-profile.txt"]},
    {"id": "F-S3-22", "title": "Trung thực về tiến bộ ở Hành trình, 7 ngày, phản hồi sau tập", "severity": "S3", "evidence_grade": "A", "affected": ["N2", "N3"], "type": "strength",
     "observation": "'Chưa ghi không phải mức 0', 'MCY không tự ước tính hoặc gọi đó là tiến bộ', '“Đã tập” … Không phải bạn đã khá hơn', 'Chút không tính phần trăm', 5 đáp án gồm Như cũ/Chưa rõ/Bỏ qua.",
     "interpretation": "Đúng nguyên tắc Honesty của AGENTS; hiếm trong app sức khoẻ.",
     "recommendation": "Giữ nguyên.",
     "effort": "S", "needs_owner": false,
     "evidence": ["src/i18n/journey.ts:38", "src/i18n/journey.ts:53", "src/i18n/programme.ts:34", "src/i18n/reflection.ts:48"]},
    {"id": "F-S3-23", "title": "Rào an toàn nhiều tầng ở Hôm nay, màn dừng, phản hồi và điều khoản", "severity": "S3", "evidence_grade": "A", "affected": ["N2"], "type": "strength",
     "observation": "Thẻ Hôm nay 'chưa phải chỉ định'; màn dừng; cảnh báo khi chọn 'Khó chịu hơn' không tự gợi bài; dòng an toàn ở Góp ý; terms.html mục 2–3 'Không có bài học nào cam kết chữa hay cải thiện một tình trạng sức khỏe'.",
     "interpretation": "Không có từ 'chữa', 'điều trị', 'giảm đau' dùng như lời hứa (rg danh sách từ khoá).",
     "recommendation": "Giữ; xử lý F-S3-15 và F-S3-16 để hoàn thiện.",
     "effort": "S", "needs_owner": false,
     "evidence": ["src/screens/chut/ChutCard.tsx:116", "src/i18n/reflection.ts:16", "src/i18n/feedback.ts:26", "public/terms.html"]},
    {"id": "F-S3-24", "title": "Bản EN* (xem trước nội bộ) không lọt ra người dùng production", "severity": "S3", "evidence_grade": "A", "affected": ["N1", "N2", "N3"], "type": "strength",
     "observation": "Nút 'VI / EN*' chỉ khi import.meta.env.DEV; live: màn chào không có nút, Cá nhân > Ngôn ngữ chỉ 'Tiếng Việt'; chữ en trong bảng vi chỉ hiện khi locale en-US. Local dev hiện nút do chế độ dev.",
     "interpretation": "Đúng quyết định chỉ-tiếng-Việt ở production.",
     "recommendation": "Giữ; thêm test chặn nếu muốn bền.",
     "effort": "S", "needs_owner": false,
     "evidence": ["src/screens/welcome/WelcomeScreen.tsx:21", "src/courses/CourseDetailScreen.tsx:178", "reports/assets/S3/text-live-welcome-home-profile-privacy.txt"]},
    {"id": "F-S3-25", "title": "Nhãn có điều kiện đúng: 'HÌNH AI' luôn hiện ở bài đọc; 'Chuyên gia đã thẩm định' chỉ khi Owner bật", "severity": "S3", "evidence_grade": "B", "affected": ["N2", "N4"], "type": "strength",
     "observation": "ReadingLearnerScreens.tsx:84 luôn hiện 'HÌNH AI'; CourseDetailScreen.tsx:244 chỉ hiện nhãn chuyên gia khi guidance.reviewed===true; dấu giảng viên kèm phủ định 'không phải lời bảo đảm về kết quả tập'. Chưa có bài đọc hay hồ sơ giảng viên nào hiện trên live nên chưa thấy nhãn chạy thật.",
     "interpretation": "Điều kiện hiển thị khớp lời hứa trung thực; khi bật cần giữ đúng.",
     "recommendation": "Giữ; xem F-S3-16 về việc nêu danh tính người duyệt.",
     "effort": "S", "needs_owner": false,
     "evidence": ["src/library/ReadingLearnerScreens.tsx:84", "src/courses/CourseDetailScreen.tsx:244", "src/i18n/teacher.ts:36-44"]},
    {"id": "F-S3-26", "title": "Lỗi và trạng thái rỗng có bước tiếp theo", "severity": "S3", "evidence_grade": "B", "affected": ["N1", "N2", "N3"], "type": "strength",
     "observation": "Ngoại tuyến: 'Chưa có mạng nên chưa phát được video. Bạn thử lại khi có mạng.'; video không tải: hai hướng xử lý; Góp ý lỗi giữ chữ + Thử lại; khôi phục phiên có Thử lại; thư viện không mở có 'Thử tải lại'; Hành trình rỗng có nút; index.html có khung dự phòng. Chưa kích hoạt từng lỗi trên máy (chỉ đọc mã và thấy trạng thái rỗng).",
     "interpretation": "Đủ cho luồng chính; trừ lỗi 'Backend chưa được cấu hình…' (jargon, hiếm gặp trên live).",
     "recommendation": "Đổi câu backend thành 'Chưa kết nối được. Bạn thử lại sau.'",
     "effort": "S", "needs_owner": false,
     "evidence": ["src/screens/chut/ChutSequenceScreen.tsx", "src/i18n/discover.ts:30-31", "src/i18n/feedback.ts:37-41", "index.html:43", "src/screens/auth/AuthEmailScreen.tsx:35"]},
    {"id": "F-S3-27", "title": "Trang pháp lý và trang link mời viết rõ, câu ngắn", "severity": "S3", "evidence_grade": "A", "affected": ["N1", "N2"], "type": "strength",
     "observation": "privacy/terms/delete-account dùng câu ngắn, có bảng dữ liệu và hai cách xoá tài khoản; public/tap/*.html có og:title, og:description 'Vài phút tập nhẹ, mở là tập. Không cần cài app.' và ảnh og.",
     "interpretation": "Phần chữ của kênh chia sẻ link mời đã sẵn sàng.",
     "recommendation": "Dùng cùng giọng cho địa chỉ gốc (F-S3-18).",
     "effort": "S", "needs_owner": false,
     "evidence": ["public/tap/co-vai.html", "public/delete-account.html", "public/terms.html"]}
  ],
  "not_run": [
    "Màn có đăng nhập: Hành trình có dữ liệu, Phản hồi sau tập, Dùng thử sớm khi có chương trình mở, Lớp của tôi, thông báo, màn đồng ý sau xác minh email (chỉ xem qua ?review-screen=consent ở bản dev)",
    "Bản Android Closed testing và iOS; thiết bị thật; dấu tiếng Việt trên WebView Android",
    "Hộp 'Viết cho Chút' và thẻ free-tier AI (tắt bằng AI_CLIENT_ENABLED=false)",
    "Trang giảng viên (chưa có hồ sơ nào kích hoạt); nhãn 'Chuyên gia đã thẩm định' trên live",
    "Phát video YouTube (host bị chặn trong môi trường này); độ dài clip chỉ đo cho khoá 1",
    "13 mẫu email Resend và chữ trong staff.html (không phải người học cuối)",
    "Thử đọc hiểu với người dùng thật N1/N2"
  ]
}
```
