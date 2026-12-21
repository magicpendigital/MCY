# NHÁP — Chính sách quyền riêng tư 0.8: các mục thêm / sửa so với 0.7

> **21/12/2026:** phần Góp ý (không có đo lường) đã chuyển vào `public/privacy.html` 0.8 theo PL-02, chờ gộp PR. Các đoạn về đo lường ẩn danh **chưa** vào trang (thuộc 0.9 / PL-03). Tệp này chỉ là nhật ký nguồn, không sửa thêm.

**NHÁP cho Owner xem. Không phải bản đã duyệt, không phải ý kiến pháp lý.** Soạn 19/12/2026. Tệp `public/privacy.html` (0.7, 3/12/2026) **chưa được sửa**; Owner (hoặc người Owner giao) chép các đoạn dưới vào HTML sau khi đã đọc, sửa và tự chốt ngày phiên bản. Mọi chỗ ghi **[CHƯA KIỂM]** là điều chưa xác minh được từ mã: Owner kiểm hoặc bỏ câu đó đi, không giữ nguyên rồi để người đọc tin.

Quy ước: `+` thêm mới, `~` sửa câu có sẵn, `=` giữ nguyên, kèm tệp mã làm căn cứ. Chữ nằm trong khung trích dẫn là chữ đề xuất đưa vào trang.

---

## 0. Đầu trang
~ "Phiên bản 0.7 · cập nhật 3/12/2026" → "Phiên bản 0.8 · cập nhật **{{NGAY_OWNER_CHOT}}**".

## 1. Mục 1 "Bạn có thể dùng mà không cần tài khoản" — danh sách "chỉ lưu trên máy"
+ Thêm một dòng (chỉ đúng khi bản phát hành có đo lường, tức RC2):
> **Lựa chọn đo lường ẩn danh và một mã ngẫu nhiên** (chỉ khi bạn đồng ý): lưu riêng trên máy, không đồng bộ, không gắn với tài khoản.

+ Thêm một dòng về bản nháp góp ý đang gõ dở (căn cứ: `src/feedback/feedbackDraft.ts`, `draftKey.ts`; kiểm lại khi viết xem bản nháp có thật sự lưu bền trên máy không):
> **Bản nháp góp ý** bạn đang gõ dở được giữ trên máy cho tới khi bạn gửi hoặc xóa. **[CHƯA KIỂM: Owner/Claude đọc `feedbackDraft.ts` xác nhận nơi lưu]**

= Câu "Nhật ký buổi tập là của máy..." giữ nguyên; nó vẫn đúng.

## 2. Mục 2 "Dữ liệu khi bạn tạo tài khoản" — bảng
Bảng 0.7 **đã có** các dòng: tài khoản, check-in, buổi tập và câu trả lời sau buổi (12 tháng), bài đã lưu (trần 200, bỏ lưu giữ 90 ngày), nhật ký đồng ý, dữ liệu kỹ thuật. Phần dưới là phần **thiếu hoặc cần sửa**.

+ Dòng mới "Góp ý trong ứng dụng" (căn cứ: `src/feedback/FeedbackScreen.tsx`, `supabase/functions/_shared/feedbackContract.ts`, `supabase/migrations/20261208172917_user_feedback.sql`):

| Loại dữ liệu | Ví dụ | Để làm gì |
|---|---|---|
| Góp ý bạn chủ động gửi (kể cả khi chưa đăng nhập) | Loại góp ý (ý tưởng, chưa thích, lỗi), nội dung bạn viết (tối đa 1.000 ký tự). Nếu bạn bật "kèm thông tin màn hình": tên màn đang mở, số phiên bản ứng dụng, ngôn ngữ. Nếu bạn đã đăng nhập và cho phép liên hệ: email của tài khoản. Đã đăng nhập thì góp ý gắn với tài khoản của bạn. | Đọc và sửa lỗi, cải thiện ứng dụng, và trả lời bạn nếu bạn cho phép liên hệ |

+ Đoạn giải thích đặt ngay dưới bảng:
> **Về góp ý.** Hãy đừng viết thông tin sức khỏe, tên hay số điện thoại vào ô góp ý; ô này là văn bản tự do và chúng tôi đọc được mọi thứ bạn gõ. Góp ý được giữ tối đa 12 tháng rồi xóa. Góp ý của tài khoản bị xóa khi bạn xóa tài khoản. Góp ý gửi lúc chưa đăng nhập không gắn với ai, nên chúng tôi không thể tìm lại để xóa riêng theo yêu cầu của bạn; chúng vẫn tự xóa sau 12 tháng. Góp ý không được gửi cho AI hay công cụ phân tích. Để giảm gửi lặp lại, máy chủ dùng một giá trị băm một chiều của địa chỉ mạng cho góp ý của khách, đổi mỗi ngày và chỉ giữ tối đa khoảng hai ngày; chúng tôi không lưu địa chỉ mạng gốc trong dữ liệu này.

  Ghi chú căn cứ: migration nói "no raw IP reaches the database", muối đổi theo ngày và xóa lười, bộ đếm giữ tối thiểu 48 giờ. "12 tháng" là **cận trên chỉ khi dịch vụ còn được dùng** (xóa lười, không có tác vụ nền): giữ cụm "tối đa" hoặc thêm "việc xóa chạy khi có người dùng dịch vụ". Câu "không thể tìm lại để xóa riêng" suy từ việc hàng của khách không có `user_id`; Owner có thể muốn cho phép xóa theo yêu cầu qua email nếu người gửi nêu nguyên văn; đó là quyết định của Owner (xem câu hỏi A3).

~ Dòng "Nhật ký đồng ý": giữ nguyên chữ, thêm một câu chỉ khi đã quyết (căn cứ: đồng ý đo lường **không** ghi vào sổ này, kế hoạch đo lường mục 3 "Cố ý không đụng"):
> Lựa chọn đo lường ẩn danh **không** nằm trong nhật ký đồng ý của tài khoản; nó chỉ nằm trên máy bạn.

~ Dòng "Bài đã lưu": 0.7 viết "tối đa 200 bài (ứng dụng chặn ở 60 bài)". Giữ, nhưng Owner kiểm xem muốn công khai con số 200/60 hay chỉ nói "giới hạn số bài" (con số nội bộ có thể đổi). **[Owner quyết]**

~ Dòng "Dữ liệu kỹ thuật": 0.7 viết "Địa chỉ IP, loại thiết bị và trình duyệt trong nhật ký của nhà cung cấp hạ tầng". Giữ. Thêm để khớp mục đo lường: "Phần này áp dụng cả khi bạn gửi số đo ẩn danh hoặc góp ý: nhà cung cấp có thể ghi địa chỉ mạng của kết nối. Mức ghi và thời hạn giữ **[CHƯA KIỂM: Owner đọc cài đặt nhật ký Supabase/Vercel và điền]**."

## 3. Mục 3 "Những điều chúng tôi không làm"
= Giữ "không dùng công cụ phân tích hành vi của bên thứ ba" (vẫn đúng nếu đo lường tự vận hành, đúng như kế hoạch).
~ Sửa câu "Chúng tôi đếm số lần link được mở, không biết ai mở và ai gửi." Đúng với `invite-open` (Edge công khai, đếm theo chủ đề/loại/mã). Giữ nguyên.
+ Thêm một dòng nếu bản phát hành có đo lường:
> Không gắn số đo ẩn danh với tài khoản, email hay tên của bạn.

## 4. Mục MỚI "Đo lường ẩn danh (chỉ khi bạn đồng ý)" (đề xuất chèn sau mục 3, đánh số lại các mục sau)
Căn cứ: `plans/active/2026-12-18-anonymous-measurement-p1-1.md` mục 4.2–4.6 và 6.2. Chỉ đưa vào bản phát hành thật sự có đo lường. Chữ đồng ý trong ứng dụng nay là `measurement-review-0.2` = **Phương án A** mà Owner chọn ngày 20/12 (chat), nguyên văn ở [measurement-consent-copy-review.md](measurement-consent-copy-review.md) mục 3; vẫn là chữ rà, không phải phê duyệt pháp lý. Đoạn dưới là bản đầy đủ của cùng nội dung và đã được đối chiếu với 0.2: cùng năm việc đếm, cùng danh sách "Không gửi", mã ngẫu nhiên của máy không nối với tài khoản, chỉ chúng tôi xem số tổng hợp, giữ tối đa 90 ngày, tắt trong **Cá nhân → Quyền riêng tư** thì mã trên máy và số đã gửi từ máy này đều bị xóa, không đồng ý vẫn dùng bình thường. Chữ trong ứng dụng không dùng "ẩn danh" ở câu mở đầu; tiêu đề mục dưới giữ "ẩn danh" kèm giải thích ngay sau (Owner quyết có đổi tiêu đề không).

Bản trong ứng dụng (0.2) để so khi rà trang:
> **Giúp chúng tôi biết ứng dụng có ích không** · Nếu bạn đồng ý, ứng dụng gửi các con số đếm, không gửi gì khác: có mở ứng dụng trong ngày không; có bắt đầu hoặc xem xong một bài không; đã xong ngày thứ mấy của chương trình 7 ngày; có mở và lưu check-in không (không gửi nội dung); có bấm chia sẻ không. **Không gửi:** tên, email, nội dung check-in, vùng cơ thể, cảm nhận, tên bài bạn xem. Các số đi kèm một mã ngẫu nhiên của máy này, không nối với tài khoản của bạn. Chỉ chúng tôi xem số tổng hợp để cải thiện ứng dụng. Số được giữ tối đa 90 ngày. Bạn tắt lúc nào cũng được trong **Cá nhân → Quyền riêng tư**: mã trên máy bị xóa và các số đã gửi từ máy này cũng bị xóa. Không đồng ý, ứng dụng vẫn dùng như bình thường.

> **Đo lường ẩn danh (chỉ khi bạn đồng ý)**
> Mặc định ứng dụng **không** gửi số đo nào. Nếu bạn đồng ý, ứng dụng gửi tới máy chủ của chúng tôi các con số đếm sau và không gì khác: có mở ứng dụng trong ngày không; có bắt đầu hoặc xem xong một bài không, kèm bạn vào từ đâu (Hôm nay, Khám phá, gợi ý của Chút, khóa học, chương trình 7 ngày hay link rủ bạn); đã xong ngày thứ mấy của chương trình 7 ngày; có mở và có lưu một check-in không; có bấm chia sẻ không (thẻ hoặc link rủ bạn). Kèm theo là nền tảng (web, Android hoặc iOS) và số phiên bản ứng dụng.
> **Chúng tôi không gửi:** tên, email, nội dung check-in, vùng cơ thể, cảm nhận, tên hay mã của bài bạn xem, và không gửi bất kỳ chữ nào bạn gõ.
> **Mã ngẫu nhiên.** Các số này gắn với một mã ngẫu nhiên do máy bạn tự sinh sau khi bạn đồng ý, không gắn với tài khoản và không đồng bộ giữa các máy. Chúng tôi cất trên máy chủ một giá trị băm của mã đó, không cất chính mã. Mã đổi sau mỗi 90 ngày. Đây là số **ẩn danh theo nghĩa không có tên, email hay tài khoản**, nhưng vẫn là một mã riêng cho từng máy; chúng tôi không nói là không thể liên hệ các số cùng một máy với nhau.
> **Địa chỉ mạng.** Hệ thống của chúng tôi không đọc và không lưu địa chỉ mạng (IP) trong dữ liệu này. Nhà cung cấp hạ tầng (Supabase) có thể ghi địa chỉ mạng trong nhật ký kỹ thuật của họ khi nhận yêu cầu **[CHƯA KIỂM: mức ghi và thời hạn của nhật ký cho hàm này]**.
> **Ai xem.** Chỉ chúng tôi (người vận hành ứng dụng) xem số tổng hợp để cải thiện ứng dụng. Không bán, không chia sẻ, không gửi cho AI hay công cụ phân tích của bên thứ ba.
> **Tắt và xóa.** Bạn tắt lúc nào cũng được trong Cá nhân → Quyền riêng tư. Khi tắt, mã trên máy bị xóa và các số đã gửi từ máy này cũng bị xóa (ứng dụng gửi yêu cầu xóa tới máy chủ trước, rồi hủy mã). Không đồng ý, ứng dụng vẫn dùng như bình thường. Nếu lúc đó không có mạng, yêu cầu xóa được thử lại khi bạn mở ứng dụng. Gỡ ứng dụng không xóa ngay số đã gửi; chúng tự xóa sau 90 ngày không hoạt động.
> **Giữ bao lâu.** Số đo được giữ tối đa 90 ngày. Việc xóa chạy khi dịch vụ được dùng nên có thể chậm hơn nếu một thời gian không ai dùng.

Điều CHƯA ĐÚNG được nếu viết (đừng đưa vào trang): "ẩn danh tuyệt đối", "không thể truy ngược", "không có IP ở đâu cả", "xóa đúng 90 ngày". Căn cứ: kế hoạch đo lường mục 6.4.

Thêm vào chỗ này một câu trung thực về giới hạn kiểm soát (Owner quyết có giữ không, xem A5):
> Vì không có tài khoản, máy chủ không tự biết máy nào đã bấm đồng ý; ứng dụng chỉ gửi sau khi bạn đồng ý, và Owner là người bật việc thu số đo ở phía máy chủ.

## 5. Mục MỚI nhỏ "Link rủ bạn tập"
= Đã nằm ở mục 3 (đúng với `invite-open`). Không cần đổi.

## 6. Mục 4 "Bên xử lý dữ liệu"
= Supabase, Resend, Vercel giữ nguyên. Khi đo lường được bật, Supabase cũng xử lý dữ liệu đo (không thêm bên mới).
~ YouTube: 0.7 đã nói ảnh xem trước tải từ `i.ytimg.com` khi danh sách hiện ra và trình phát `youtube-nocookie.com` chỉ tải khi nhấn Phát. Giữ nguyên chữ. Căn cứ mã: `src/courses/lessonThumbnail.ts`, `CourseDetailScreen.tsx`, `ChutSequenceScreen.tsx`. Cần kiểm: ảnh xem trước tải **ngay khi danh sách hiện** hay chỉ khi cuộn tới (chữ "ngay lúc đó" đang khẳng định hành vi). **[CHƯA KIỂM: đọc `lessonThumbnail.ts` / mở mạng thật]**
+ Thêm hai câu: "Google/YouTube xử lý theo chính sách riêng của họ, chúng tôi không điều khiển được. Khi bạn mở một bài, YouTube có thể đặt hoặc đọc dữ liệu trên thiết bị của bạn theo chính sách đó." **[CHƯA KIỂM: `youtube-nocookie.com` giảm nhưng không loại bỏ dấu vết; Owner/Claude kiểm bằng cách mở một bài trong trình duyệt sạch và xem các cookie/lưu trữ được đặt]**

## 7. Mục 5 "Thời gian lưu và xóa dữ liệu"
+ Thêm gạch đầu dòng (hoặc câu) cho góp ý và đo lường, nhắc lại 12 tháng / 90 ngày như mục 2 và 4 ở trên.
~ "Khi xóa, hồ sơ, check-in, lựa chọn đồng ý và dữ liệu liên quan trên máy chủ bị xóa": thêm "gồm buổi tập, bài đã lưu và góp ý gắn với tài khoản". Căn cứ: feedback `on delete cascade`; practice_entries cascade (migration 20261130030555); saved lessons theo tài khoản. **[Owner/Claude xác nhận lại bằng RPC xóa tài khoản `delete_my_account` thật trên staging: CHƯA CHẠY]**
~ Trang `delete-account.html` mục "Dữ liệu nào bị xóa" hiện chỉ liệt kê tài khoản, hồ sơ, check-in, nhật ký đồng ý. **Cần đồng bộ** thêm buổi tập, bài đã lưu, góp ý gắn với tài khoản (tệp này nằm ngoài gói này; chỉ báo).

## 8. Mục 6 "Quyền của bạn"
+ "Rút đồng ý đo lường ẩn danh trong Cá nhân → Quyền riêng tư."
+ "Góp ý gửi khi chưa đăng nhập: xem mục 2 về giới hạn xóa theo yêu cầu."

## 9. Mục 7 "Bảo mật"
~ Câu "Kết nối được mã hóa" giữ. Câu "mỗi tài khoản chỉ đọc và ghi được dữ liệu của chính mình" đúng cho dữ liệu tài khoản; **không** khẳng định điều đó cho số đo ẩn danh (không có tài khoản). Giữ như cũ, đừng gộp.

## 10. Mục 9 "Giảng viên và thông tin hiển thị công khai"
= Đã đủ chi tiết (ảnh chân dung, chứng chỉ bản công khai, tên tệp ngẫu nhiên, gỡ). Hai điểm cho Owner đối chiếu, không phải thay đổi bắt buộc:
- Ảnh chân dung và video giới thiệu giảng viên cũng nằm ở bộ nhớ công khai và học viên (kể cả khách) thấy, giống chứng chỉ; 0.7 đã nói "ảnh chân dung và video giới thiệu nếu giảng viên gửi". Thêm một câu "Ảnh chân dung công khai có tên tệp ngẫu nhiên; người có đường dẫn đều mở được" nếu đúng với bucket thật. **[CHƯA KIỂM: tên bucket và quyền đọc công khai của ảnh chân dung]**
- Quyền hình ảnh người xuất hiện trong clip: không thuộc chính sách riêng tư; thuộc hồ sơ quyền nội dung (Q3 của hồ sơ Play).

## 11. Mục 10 "Thay đổi chính sách"
= Giữ. Nếu 0.8 thêm đo lường, đây là thay đổi **cần đồng ý mới** (đo lường mặc định tắt, người dùng cũ gặp màn hỏi đồng ý mới theo thiết kế); bản 0.8 không tự coi ai là đã đồng ý.

---

## Danh sách câu hỏi Owner phải trả lời trước khi chép vào `privacy.html`

Owner 20/12/2026 (chat): đồng ý thêm Góp ý vào 0.8 theo đề xuất (giữ 1.000 ký tự, 12 tháng, khách gửi được); đây vẫn chỉ là bản nháp, chưa sửa `public/privacy.html`.

- **A1.** Ngày chốt 0.8, và bản đo lường vào RC2 hay 1.0? (Nếu đo lường chưa có trong bản phát hành thì **không** đưa mục 4 vào trang.)
- **A2.** Có giữ con số cụ thể (200/60 bài, 1.000 ký tự, 12 tháng) trên trang công khai không?
- **A3.** Góp ý của khách: chấp nhận "không xóa riêng được, tự xóa sau 12 tháng", hay muốn có đường yêu cầu xóa qua email?
- **A4.** Địa chỉ mạng ở nhật ký hạ tầng: ai kiểm Supabase/Vercel (mức ghi, số ngày giữ) để điền hoặc bỏ các chỗ CHƯA KIỂM?
- **A5.** Có giữ câu thừa nhận "máy chủ không tự biết máy nào đã đồng ý" không?
- **A6.** Chữ cuối của mục đo lường: Owner (và luật sư nếu Owner quyết, theo rủi ro đã nhận 3/12) duyệt; tệp này không thay phê duyệt đó.

## Không đổi / ngoài phạm vi gói này
`public/terms.html`, `public/delete-account.html` (chỉ báo cần đồng bộ ở mục 7), mọi chữ "đã chốt" trong ứng dụng, `scripts/check-legal-placeholders.mjs` (quét `[[...]]` trong ba trang; bản nháp này không dùng cú pháp đó, chỗ cần điền ghi `{{...}}` hoặc CHƯA KIỂM và **phải gỡ hết trước khi sửa HTML**).
