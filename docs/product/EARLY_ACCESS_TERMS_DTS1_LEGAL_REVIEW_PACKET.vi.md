# Gói hồ sơ nhờ luật sư xem: Điều khoản dùng thử sớm dts-1, hộp góp ý và luồng dữ liệu cá nhân

Soạn ngày 9/12/2026, do Claude (trợ lý lập trình) soạn cho Owner để gửi luật sư hoặc người tư vấn về dữ liệu cá nhân.

**Đây không phải ý kiến pháp lý và không phải bản duyệt.** Người soạn không phải luật sư. Mọi nhận định về luật bên dưới đều **cần luật sư xác nhận**. Tài liệu này không ghi nhận việc duyệt hay xem xét nào thay cho Owner hay cho luật sư.

Cách đọc:
- Phần A tóm tắt chương trình, hộp góp ý và đường đi của dữ liệu. Mỗi ý đã được đối chiếu với mã nguồn, có ghi đường dẫn file.
- Phần B chép nguyên văn dts-1.
- Phần C là các câu hỏi cho luật sư.
- Phần D liệt kê chỗ phải sửa nếu luật sư đổi chữ.
- Phần E liệt kê chỗ chữ dts-1 nói khác với những gì phần mềm thực sự làm. Đây là phần quan trọng nhất.

Phạm vi kiểm: mã nguồn trên nhánh hiện tại (commit `49716c9`). Ba migration đã chạy trên môi trường thử (staging) ngày 9/12. Chưa có gì chạy cho người dùng thật. Người soạn không gọi tới cơ sở dữ liệu, chỉ đọc mã.

---

## A. Tóm tắt một trang

### A1. Chương trình dùng thử sớm là gì

- Owner mở từng "đợt" (chương trình). Mỗi đợt cho người học có tài khoản đã xác nhận email dùng thử một tính năng mới, hiện là Trợ lý Chút (AI gợi ý bài tập).
- Mỗi đợt có số chỗ từ 1 đến 500 và ngày đóng bắt buộc. Ngày đóng cách ngày mở tối đa 90 ngày.
- Hết chỗ thì người đăng ký sau vào hàng chờ theo thứ tự, và được nhận tự động khi có chỗ trống.
- Nguồn: `supabase/migrations/20261208172747_early_access_programs.sql` (bảng `private.mcy_programs`, hàm `mcy_program_check_window`).
- Dòng ngay trên nút ghi: "Bấm “Tham gia” là bạn đồng ý Điều khoản dùng thử sớm, phiên bản dts-1." Bấm nút được tính là đồng ý.
- Máy chủ lưu mã phiên bản (`consent_version`) và giờ đồng ý (`consented_at`). Máy chủ từ chối nếu mã phiên bản ứng dụng gửi lên khác mã của đợt (lỗi `consent_version_mismatch`).
- Ứng dụng không có bản chữ của một phiên bản thì nút bị khóa (`src/earlyAccess/terms.ts`, `src/earlyAccess/EarlyAccessScreen.tsx`).
- Công tắc "Cho phép Owner liên hệ qua email" mặc định tắt. Người học bật hoặc tắt được khi đang ở trong đợt hoặc đang chờ (`mcy_program_set_contact`).
- Tham gia không bật AI. Để dùng AI, người học phải đồng ý riêng: mục "Dùng check-in với trợ lý AI" trong phần quyền riêng tư của màn Tài khoản, phiên bản `ai-processing-review-1.0`. Máy chủ kiểm lại đồng ý này trước mỗi lần gọi nhà cung cấp AI (`supabase/functions/_shared/practiceAssistant.ts`).
- Theo quyết định sản phẩm hiện tại, AI vẫn tắt và chỉ chạy trên staging.

### A2. Hộp góp ý

- Ai cũng gửi được góp ý (ý tưởng, điều không thích, lỗi), kể cả khách chưa đăng nhập. Mỗi góp ý tối đa 1000 ký tự (`supabase/migrations/20261208172917_user_feedback.sql`).
- Công tắc "bối cảnh" bật thì kèm màn hình đang đứng, phiên bản app và ngôn ngữ.
- Người đã đăng nhập, đã xác nhận email và tự bật "Cho phép Owner liên hệ qua email" thì góp ý kèm một bản chụp email tài khoản tại lúc gửi.
- Giới hạn số lần gửi của khách (`supabase/functions/_shared/feedbackSubmit.ts`):
  - Lấy địa chỉ IP từ mục đầu tiên của header `X-Forwarded-For`. IPv6 rút về khối /64.
  - Máy chủ Edge băm (sha256 với một tiền tố cố định, không có muối bí mật) rồi gửi bản băm vào cơ sở dữ liệu.
  - Cơ sở dữ liệu băm lần nữa với muối riêng của từng ngày. Muối bị xóa từ ngày hôm sau; "xô đếm" bị xóa sau khoảng 48 giờ.
  - Mức giới hạn: khách 3 lần/ngày/xô, mọi khách cộng lại 200/ngày; tài khoản 5 lần/24 giờ, mọi tài khoản cộng lại 1000/ngày.
- Góp ý cũ hơn 12 tháng bị xóa, nhưng chỉ khi có người gửi góp ý mới hoặc khi Owner mở hộp thư góp ý (xóa "lười", không có lịch chạy tự động).

### A3. Owner xem và chép email

- Owner xem danh sách thành viên của đợt. Riêng người đã bật liên hệ, Owner thấy cả tên hiển thị và email (`mcy_program_member_json`).
- Có nút "Chép email" cho thành viên và cho góp ý (`supabase/migrations/20261209015848_owner_contact_copy_audit.sql`).
  - Mỗi lần chép ghi một dòng nhật ký: ai chép, nguồn, mã tài khoản người học, thời điểm. Nhật ký không lưu email.
  - Tối đa 200 lần chép trong 24 giờ.
  - Nhật ký giữ 12 tháng rồi xóa lười.
- Owner tự bôi đen và chép email đang hiện trên màn hình thì không được ghi nhật ký.

### A4. Dữ liệu đi đâu

| Dữ liệu | Lưu ở đâu | Ai thấy | Xóa khi nào |
|---|---|---|---|
| Tư cách thành viên (đợt, trạng thái, giờ đăng ký / nhận chỗ / rời đi, mã phiên bản và giờ đồng ý, có cho liên hệ không, nguồn nhận chỗ, lý do Owner rút ra, cờ cấm đăng ký lại) | `private.mcy_program_members` trên Supabase | Owner (qua hàm máy chủ); người học thấy trạng thái của mình, không thấy lý do bị rút ra | Xóa tài khoản: xóa ngay (cascade). Nếu không: xóa lười khi Owner mở danh sách đợt, với đợt có ngày đóng **dự kiến** đã qua 12 tháng |
| Nhật ký đợt (ai làm gì, trước/sau, không có email hay tên) | `private.mcy_program_audit` | Owner | Xóa tài khoản: mã người dùng bị đặt về rỗng, dòng vẫn còn. Xóa hẳn cùng đợt khi đợt bị dọn |
| Góp ý (nội dung, loại, bối cảnh, bản chụp email nếu cho phép, ghi chú của Owner) | `private.mcy_feedback` | Owner | Xóa tài khoản: xóa ngay. Nếu không: cũ hơn 12 tháng thì xóa lười. Góp ý của khách không gắn với ai nên không tìm lại được để xóa theo yêu cầu |
| Bản băm IP của khách | `mcy_feedback_guest_buckets`, `mcy_feedback_daily_salt` | Không ai đọc trực tiếp | Khoảng 48 giờ |
| Nhật ký chép email | `private.mcy_owner_contact_copies` | Owner (chưa có màn xem) | 12 tháng, xóa lười |
| Câu hỏi gửi AI (thời lượng, mức năng lượng, mục tiêu, **mã vùng cơ thể**, các bài đã duyệt) — chỉ khi đã đồng ý AI và AI được bật | Gửi qua máy chủ Edge tới OpenRouter (`openrouter.ai`, có yêu cầu `data_collection: "deny"`, `zdr: true`), Anthropic (`api.anthropic.com`) hoặc Google Gemini (`generativelanguage.googleapis.com`) | Nhà cung cấp AI | Tùy nhà cung cấp. Theo ghi chú nội bộ (`src/staff/aiAckTexts.ts`), Google giữ nhật ký chống lạm dụng 55 ngày, và ở gói miễn phí Google có thể dùng nội dung |

Nhà cung cấp hạ tầng nêu trong `public/privacy.html` v0.7: Supabase (máy chủ Singapore), Resend (gửi email), Vercel (web), YouTube (video). Như vậy dữ liệu ra khỏi Việt Nam.

### A5. Những gì app có và không có

- **Có:** xóa tài khoản ngay trong app và qua trang công khai `public/delete-account.html`. Xóa tài khoản kéo theo mọi dòng thành viên và góp ý (`supabase/migrations/20261023171210_delete_my_account.sql`).
- **Có:** rút khỏi đợt; rút đồng ý AI.
- **Không có:**
  - Màn để người học xem hay tải toàn bộ dữ liệu của mình.
  - Cách xem hay xóa từng góp ý đã gửi.
  - Cách tắt "cho liên hệ" sau khi đã rời đợt.
- **Không có cổng kiểm tuổi.** `public/privacy.html` và `public/terms.html` chỉ ghi "không dành cho người dưới 16 tuổi". Riêng đồng ý dùng văn bản tự do với AI (`ai-free-text-review-1.0`) có câu tự khai "tôi từ 16 tuổi trở lên" (`src/backend/learnerData.ts`).
- **Trang chính sách công khai đã cũ.** `public/privacy.html` v0.7 (3/12/2026) vẫn ghi "Phiên bản này không dùng AI". Trang này chưa nói gì về: dùng thử sớm, hộp góp ý, bản băm IP, việc Owner thấy và chép email, nhật ký chép email, và tên các nhà cung cấp AI.

---

## B. Nguyên văn dts-1

Chép đúng từng chữ từ `docs/product/EARLY_ACCESS_TERMS_DTS1_DRAFT.vi.md`. Trong app, bản này nằm ở `src/earlyAccess/terms.ts`, cùng chữ; app dùng dấu ngoặc kép thẳng.

> **1. Đây là gì.** Dùng thử sớm là chương trình cho một nhóm nhỏ dùng thử một tính năng mới của Một chút yoga (hiện là Trợ lý Chút) trước khi mở cho mọi người. Mỗi chương trình có số chỗ và ngày kết thúc.
>
> **2. Không phải mua bán.** Trong thời gian thử, bạn dùng tính năng không mất phí. Khi chương trình kết thúc, tính năng có thể ngừng hoặc trở thành tính năng trả phí. Chúng tôi không hứa tiếp tục miễn phí.
>
> **3. Chúng tôi lưu gì.** Tài khoản của bạn đã tham gia chương trình nào, giờ đăng ký, giờ nhận chỗ, giờ rút lui, phiên bản điều khoản bạn đã đồng ý, và lựa chọn "Cho phép Owner liên hệ qua email". Email của bạn chỉ hiện cho Owner khi bạn tự bật lựa chọn đó. Chúng tôi không đưa dữ liệu này cho bên thứ ba.
>
> **4. AI là mục riêng.** Tham gia không bật AI và không gửi gì cho nhà cung cấp AI. Trước khi gửi lựa chọn của bạn cho AI, Chút hỏi đồng ý riêng ở màn Tài khoản; bạn rút đồng ý bất cứ lúc nào.
>
> **5. Chỗ và hàng chờ.** Hết chỗ thì bạn vào hàng chờ theo thứ tự đăng ký và được nhận tự động khi có chỗ trống. Không chắc sẽ tới lượt trước khi chương trình đóng.
>
> **6. Rút lui và rút ra.** Bạn rút lui bất cứ lúc nào. Owner có thể rút bạn khỏi chương trình, ví dụ khi dùng sai mục đích hoặc theo yêu cầu của bạn; Owner có thể không cho đăng ký lại chương trình đó.
>
> **7. Có thể thay đổi hoặc dừng.** Tính năng đang thử, có thể sai, thay đổi hoặc tạm dừng. Trợ lý Chút không thay lời khuyên của người có chuyên môn y tế; khi đau lúc tập, hãy dừng lại.
>
> **8. Xóa dữ liệu.** Xóa tài khoản thì dòng tham gia của bạn bị xóa ngay. Nếu không, chúng tôi giữ tối đa 12 tháng sau khi chương trình kết thúc rồi xóa.
>
> **9. Liên hệ.** Magicpen Digital, theo thông tin hỗ trợ trong app.

Tóm tắt 3 dòng trên thẻ mời:
- "Tham gia chỉ cho biết bạn muốn dùng thử. Trước khi gửi câu cho AI, Chút vẫn hỏi bạn đồng ý riêng."
- "Hết chỗ thì người đăng ký sau vào hàng chờ theo thứ tự."
- "Tính năng có thể thay đổi hoặc tạm dừng trong thời gian thử."

Dòng đồng ý: "Bấm “Tham gia” là bạn đồng ý Điều khoản dùng thử sớm, phiên bản dts-1." Ở màn hết chỗ: "Bấm “Vào hàng chờ” …".

Chữ trên hộp góp ý (`src/i18n/feedback.ts`):
- "Cho phép Owner liên hệ qua email" / "Mặc định tắt. Tắt thì góp ý không kèm email."
- Khi bật: "Owner thấy email tài khoản của bạn cho góp ý này. Không có nghĩa là sẽ trả lời."
- Bối cảnh: "Giúp tìm lỗi nhanh hơn. Không gửi bài tập, Hành trình hay vị trí."
- Một dòng nhắc không dùng góp ý cho việc khẩn cấp hay sức khỏe.

Hộp góp ý **không** nhắc tới IP hay thời gian lưu.

---

## C. Câu hỏi cho luật sư (14 câu)

### Nguồn đã đọc

Đọc ngày 9/12/2026. Người soạn trích điều khoản trực tiếp từ bản Công báo PDF; chỉ ghi số điều thấy tận mắt trong văn bản.

- **Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15**, thông qua 26/6/2025, hiệu lực 01/01/2026.
  - Công báo số 971+972 ngày 24/7/2025: https://congbaocdn.chinhphu.vn/CongBaoCP/VanBan/2025/6/45578/57730-1-2025971-97291-2025-qh15.pdf
  - Trang văn bản: https://vanban.chinhphu.vn/?docid=214590&pageid=27160
  - Cơ sở dữ liệu Bộ Công an (ghi "còn hiệu lực"): https://vanban.bocongan.gov.vn/co-so-du-lieu-van-ban/luat-bao-ve-du-lieu-ca-nhan-1753688803
- **Nghị định 356/2025/NĐ-CP** quy định chi tiết Luật này, hiệu lực 01/01/2026. Theo Điều 42 của Nghị định, Nghị định 13/2023/NĐ-CP hết hiệu lực từ ngày đó.
  - Công báo số 18 ngày 18/01/2026: https://congbaocdn.chinhphu.vn/180507251028987904/2026/1/17/356signed-1768638052103952849513.pdf
  - Trang văn bản: https://vanban.chinhphu.vn/?docid=216387&pageid=27160
- Bài giới thiệu luật (Cổng Chính phủ): https://xaydungchinhsach.chinhphu.vn/quoc-hoi-da-thong-qua-luat-bao-ve-du-lieu-ca-nhan-119250626153701582.htm

Giới hạn của người soạn:
- Không đọc các luật khác có thể liên quan: Luật Trẻ em, Bộ luật Dân sự, Luật Bảo vệ quyền lợi người tiêu dùng, Luật Giao dịch điện tử, quy định về quảng cáo hay về y tế, và các quy định xử phạt hành chính.
- Không biết có văn bản nào ban hành hoặc sửa đổi sau tháng 1/2026 hay không.
- Phần đọc hiểu bên dưới chỉ là cách người không chuyên đọc văn bản. **Cần luật sư xác nhận.**

### Nhóm 1 — Đồng ý và minh bạch

**C1. "Bấm Tham gia là đồng ý" có phải là một sự đồng ý hợp lệ không?**
- Điều 9 Luật 91/2025 yêu cầu:
  - đồng ý phải tự nguyện;
  - người dùng phải biết rõ loại dữ liệu, mục đích, bên kiểm soát dữ liệu, quyền và nghĩa vụ của mình (khoản 2);
  - đồng ý cho từng mục đích, không kèm điều kiện phải đồng ý mục đích khác (khoản 4);
  - im lặng không được coi là đồng ý.
- Điều 6 Nghị định 356 yêu cầu:
  - kiểm chứng được ai đồng ý, lúc nào, với nội dung gì;
  - bên kiểm soát lưu bằng chứng đồng ý;
  - không đặt sẵn mặc định là đồng ý.
- App hiện lưu mã phiên bản và thời điểm đồng ý. Nút "Tham gia" vừa là nút đăng ký vừa là hành vi đồng ý.
- dts-1 chưa có mục nói về quyền của người dùng, và chưa nêu rõ ai là bên kiểm soát dữ liệu (chỉ ghi "Magicpen Digital").
- Câu hỏi:
  - Cách làm này có đủ không?
  - Có cần một ô đánh dấu riêng không?
  - Có cần thêm mục "quyền của bạn" vào dts không?

**C2. Công tắc cho Owner liên hệ qua email.** Công tắc mặc định tắt và là một mục đích riêng. Khi bật, Owner thấy **cả tên hiển thị và email**, chép được email, và mỗi lần chép được ghi nhật ký kèm mã tài khoản.
- Chữ trên công tắc có đủ là "đồng ý riêng cho từng mục đích" theo khoản 4 Điều 9 không?
- Có phải nói thêm về tên hiển thị và về nhật ký chép email không?

**C3. Thông báo cho khách gửi góp ý.** App dùng bản băm IP của khách để giới hạn số lần gửi, mà không xin đồng ý và không thông báo.
- Bản băm IP (kể cả sau khi băm, giữ khoảng 48 giờ) có là dữ liệu cá nhân không?
- Nếu có, việc này dựa vào căn cứ nào? Điều 19 Luật 91/2025 liệt kê các trường hợp không cần đồng ý; người soạn không chắc trường hợp này có thuộc diện đó không.
- Cần thông báo ở đâu: trên hộp góp ý, hay trong `privacy.html`?

### Nhóm 2 — Lưu giữ và quyền của người dùng

**C4. Thời hạn lưu giữ.** dts-1 hứa "tối đa 12 tháng sau khi chương trình kết thúc".
- Thực tế việc xóa phụ thuộc vào hành động của Owner và tính từ ngày đóng dự kiến (xem E1).
- Khoản 1 Điều 14 Luật 91/2025 có trường hợp xóa khi "đã hoàn thành mục đích xử lý".
- Câu hỏi:
  - 12 tháng có hợp lý cho mục đích này không?
  - Câu chữ nên hứa thời hạn cứng, hay mô tả cách xóa thật?
  - Nhật ký đã bỏ mã người dùng có còn là dữ liệu cá nhân không? Khoản 1 Điều 2 nói dữ liệu đã khử nhận dạng thì không còn là dữ liệu cá nhân; cần xác nhận các dòng nhật ký này có đạt mức "khử nhận dạng" đó không.

**C5. Quyền xem, sửa, xóa, rút đồng ý và hạn trả lời.**
- Điều 4 Luật 91/2025 liệt kê các quyền. Điều 5 Nghị định 356 đặt hạn:
  - phản hồi trong 02 ngày làm việc;
  - rút đồng ý hoặc hạn chế xử lý: thực hiện trong 15 ngày;
  - xem hoặc sửa: 10 ngày;
  - xóa hoặc cung cấp: 20 ngày;
  - mỗi loại được gia hạn một lần;
  - bên kiểm soát phải có quy trình và biểu mẫu rõ ràng.
- App hiện:
  - có xóa tài khoản;
  - không có màn xem hay tải dữ liệu;
  - không cho tắt "cho liên hệ" sau khi đã rời đợt;
  - không xóa được góp ý của khách theo yêu cầu, vì không có gì để nhận ra người gửi.
- `privacy.html` chỉ ghi "gửi email từ địa chỉ đã đăng ký".
- Câu hỏi:
  - Như vậy có đủ không?
  - Có cần biểu mẫu hoặc quy trình viết thành văn không?
  - Hạn 02 ngày làm việc có áp dụng cho một đơn vị một người như Magicpen Digital không?

### Nhóm 3 — Chuyển dữ liệu ra nước ngoài và AI

**C6. Lưu trữ ở nước ngoài.**
- Khoản 1 Điều 20 Luật 91/2025 coi việc dùng nền tảng ngoài lãnh thổ để xử lý dữ liệu thu thập tại Việt Nam là chuyển xuyên biên giới.
- Khoản 2 cùng điều yêu cầu lập hồ sơ đánh giá tác động chuyển dữ liệu xuyên biên giới và gửi bản chính trong 60 ngày. Điều 18 Nghị định 356 quy định thủ tục.
- Toàn bộ dữ liệu nằm trên Supabase (Singapore), Vercel và Resend.
- Câu hỏi:
  - Magicpen Digital có phải lập hồ sơ này không?
  - Có trường hợp miễn nào áp dụng được không (khoản 6 Điều 20 Luật, khoản 3 Điều 17 Nghị định)?
  - Điều 38 Luật chỉ cho doanh nghiệp nhỏ lựa chọn với Điều 21 và Điều 22. Người soạn đọc thấy không nhắc tới Điều 20; cần xác nhận.

**C7. Gửi dữ liệu cho nhà cung cấp AI.** Các nhà cung cấp là OpenRouter (Mỹ), Anthropic (Mỹ) và Google Gemini.
- Dữ liệu gửi đi: lựa chọn check-in, gồm mã vùng cơ thể, mức năng lượng và mục tiêu.
- Khoản 3 Điều 10 Nghị định 356: phải thông báo việc xử lý tự động, giải thích nguyên tắc của thuật toán và cho người dùng lựa chọn không tham gia.
- Câu hỏi:
  - Đồng ý AI hiện tại (`ai-processing-review-1.0`) có cần nêu tên từng nhà cung cấp và nước nhận không?
  - Có cần tách đồng ý riêng cho gói miễn phí của Gemini không? Ở gói này Google có thể dùng nội dung.
  - Có cần nêu thời gian nhà cung cấp lưu dữ liệu không?

### Nhóm 4 — Dữ liệu nhạy cảm và đánh giá tác động

**C8. Dữ liệu sức khỏe và dữ liệu hành vi.**
- Điều 4 Nghị định 356 xếp vào dữ liệu nhạy cảm, trong số các mục khác:
  - "Tình trạng sức khỏe" (điểm d);
  - "Dữ liệu theo dõi hành vi, hoạt động sử dụng … các dịch vụ khác trên không gian mạng" (điểm l).
- Khoản 4 Điều 6 Nghị định yêu cầu báo cho người dùng biết khi dữ liệu là nhạy cảm.
- Điều 26 Luật 91/2025 nói về thông tin sức khỏe và ứng dụng y tế.
- App có check-in theo vùng cơ thể (đau hoặc khó chịu do người học tự báo), lịch sử tập luyện, và bối cảnh màn hình trong góp ý.
- Câu hỏi:
  - Những dữ liệu này có thuộc "tình trạng sức khỏe" hay "dữ liệu theo dõi hành vi" không?
  - Nếu có, cần thêm câu chữ gì?

**C9. Có phải lập hồ sơ đánh giá tác động xử lý dữ liệu cá nhân không?**
- Điều 21 Luật 91/2025: lập hồ sơ và gửi bản chính trong 60 ngày kể từ ngày đầu xử lý. Điều 22: cập nhật định kỳ 6 tháng khi có thay đổi. Điều 19 Nghị định 356 quy định thủ tục.
- Điều 38 Luật và Điều 41 Nghị định:
  - Doanh nghiệp nhỏ hoặc khởi nghiệp được chọn làm hay không làm trong 5 năm.
  - Hộ kinh doanh và doanh nghiệp siêu nhỏ được miễn.
  - Cả hai trường hợp đều **trừ** khi trực tiếp xử lý dữ liệu nhạy cảm hoặc xử lý dữ liệu của từ 100 nghìn người trở lên.
- Câu hỏi:
  - Magicpen Digital là loại chủ thể nào (cá nhân, hộ kinh doanh hay doanh nghiệp)?
  - Nếu C8 kết luận có dữ liệu nhạy cảm, quyền miễn hoặc quyền lựa chọn có còn không?

### Nhóm 5 — Người vận hành, thương mại và trẻ em

**C10. Danh tính bên vận hành.**
- Mọi chỗ trong app chỉ ghi "Magicpen Digital" và một địa chỉ Gmail.
- Owner chịu trách nhiệm về pháp lý và chính sách.
- Câu hỏi:
  - Như vậy có đủ để xác định "bên kiểm soát dữ liệu cá nhân" theo điểm b khoản 2 Điều 9 Luật 91/2025 không?
  - Có phải ghi tên pháp lý đầy đủ, mã số đăng ký hoặc địa chỉ không?

**C11. "Có thể trở thành tính năng trả phí".** dts-1 nói đây "không phải mua bán" và không hứa miễn phí tiếp.
- Câu chữ này có gây rủi ro theo luật bảo vệ người tiêu dùng hay luật quảng cáo không? Người soạn chưa đọc các luật đó.
- Cần báo trước bao lâu khi chuyển sang thu phí?

**C12. Quyền rút thành viên ra và cấm đăng ký lại.**
- Owner rút được người học ra với lý do chọn từ danh sách. Người học không bao giờ thấy lý do, chỉ thấy mình bị chặn.
- Câu hỏi:
  - Có phải nêu lý do cho người học không?
  - Có phải cho người học khiếu nại không?
  - Có phải nói rõ là app lưu lý do không?

**C13. Trẻ em.**
- App không có bước kiểm tuổi. Trang chính sách chỉ ghi "không dành cho người dưới 16 tuổi".
- Điều 24 Luật 91/2025:
  - với trẻ em, người đại diện theo pháp luật thay mặt thực hiện các quyền;
  - riêng việc công bố hoặc tiết lộ đời sống riêng tư của trẻ em từ đủ 7 tuổi phải có đồng ý của cả trẻ và người đại diện.
- Điều khoản của Gemini (theo ghi chú nội bộ) yêu cầu người dùng từ 18 tuổi.
- Câu hỏi:
  - Tự khai 16+ có đủ không?
  - Có cần bước xác nhận tuổi trước khi dùng thử sớm hoặc AI không?
  - Độ tuổi nào được coi là "trẻ em" theo luật?

**C14. Câu chữ gần với sức khỏe.**
- Mục 7 dts-1: "không thay lời khuyên của người có chuyên môn y tế; khi đau lúc tập, hãy dừng lại."
- `terms.html` cũng nói không phải tư vấn y tế.
- Câu hỏi:
  - Câu chữ như vậy đã đủ để app không bị coi là "ứng dụng về y tế" theo khoản 3 Điều 26 Luật, hay dịch vụ "chăm sóc sức khỏe, theo dõi sức khỏe" theo khoản 4 Điều 21 Nghị định 356, chưa?
  - Có cần thêm cảnh báo không?

---

## D. Nếu luật sư sửa chữ: những chỗ phải đổi

Quy tắc đã chốt: đổi chữ thì đổi mã phiên bản (ví dụ `dts-2`). Mã phiên bản đang được ghim ở:

1. `docs/product/EARLY_ACCESS_TERMS_DTS1_DRAFT.vi.md`: bản gốc. Tạo bản mới, giữ bản cũ làm bằng chứng.
2. `src/earlyAccess/terms.ts`: `EARLY_ACCESS_TERMS["dts-1"]`. Thêm khóa mới và **giữ** khóa cũ, vì người đã đồng ý dts-1 vẫn phải đọc lại được bản họ đã đồng ý. App không có bản chữ của một phiên bản thì khóa nút tham gia.
3. `src/staff/earlyAccessOwner.ts:15`: `DTS_VERSION = "dts-1"`, phiên bản duy nhất mà Owner chọn được khi mở đợt mới. Dòng 370: ghi chú về thời hạn lưu.
4. `src/i18n/earlyAccess.ts`: dòng đồng ý (`ea.consent.join`, `ea.consent.wait`, `ea.consent.done`, `ea.consent.unknown`), ba dòng tóm tắt (`ea.bullet.*`), công tắc liên hệ (`ea.contact.*`), tiêu đề tờ điều khoản (`ea.terms.title`), có cả bản tiếng Anh.
5. `src/i18n/feedback.ts`: chữ trên hộp góp ý, nếu luật sư yêu cầu thông báo về IP, thời hạn lưu hoặc nhật ký chép email.
6. Cơ sở dữ liệu: mỗi đợt mang `consent_text_version` riêng; mỗi thành viên mang `consent_version` của lúc đồng ý (`supabase/migrations/20261208172747_early_access_programs.sql`). Đợt đang mở với dts-1 vẫn chạy dts-1. Người soạn **chưa kiểm** có cách nào đổi phiên bản của một đợt đang mở và xin đồng ý lại không. Nếu luật sư yêu cầu xin đồng ý lại thì cần thêm mã mới (một migration mới, theo quy trình `mcy-supabase-rollout`).
7. `public/privacy.html` (v0.7) và `public/terms.html` (v0.2): cần cập nhật dù dts-1 có đổi hay không (xem A5).
8. Các bài kiểm có ghim chữ `dts-1` hoặc dòng đồng ý: `tests/early-access-client.test.mjs`, `tests/early-access-handler.test.mjs`, `tests/early-access-learner.spec.ts`, `tests/early-access-rehearsal.cjs`, `tests/early-access-ui.test.mjs`, `tests/owner-contact-copy-rehearsal.cjs`, `tests/owner-early-access-ui.test.mjs`, `tests/owner-early-access.spec.ts`, `tests/support/earlyAccessOwnerFake.ts`.
9. Thiết kế đã duyệt trên canvas thiết kế (theo cổng thiết kế, skill `mcy-design-gate`): sửa nếu số dòng tóm tắt hoặc vị trí ô đồng ý thay đổi.

---

## E. Chỗ dts-1 nói khác với những gì phần mềm làm

Đây là đối chiếu kỹ thuật, không phải nhận định pháp lý. Mỗi mục cần Owner chọn: sửa mã, hay sửa chữ.

**E1. Mục 8 hứa "giữ tối đa 12 tháng sau khi chương trình kết thúc rồi xóa". Phần mềm không bảo đảm được điều này.**
- Việc dọn (`private.mcy_program_purge`) chỉ chạy khi Owner mở danh sách đợt (`mcy_program_owner_list`). Không có lịch chạy tự động. Owner không mở thì dữ liệu nằm lại quá 12 tháng.
- Mốc 12 tháng tính từ ngày đóng **dự kiến** (`closes_at`), không tính từ ngày Owner đóng sớm (`closed_at`). Đợt đóng sớm có thể bị giữ thêm tới khoảng 90 ngày.
- Góp ý, nhật ký chép email và muối IP đều xóa lười theo cùng kiểu. Phần chú thích đầu migration góp ý cũng thừa nhận 12 tháng chỉ là giới hạn trên khi dịch vụ còn có người dùng.

**E2. Mục 8 nói "xóa tài khoản thì dòng tham gia bị xóa ngay". Đúng với dòng thành viên, nhưng chưa đủ.**
- Các dòng nhật ký đợt (`mcy_program_audit`) và nhật ký chép email vẫn còn, chỉ có mã người dùng bị đặt về rỗng.
- Nhật ký đợt còn tới khi đợt bị dọn. Nhật ký chép email còn tới 12 tháng.
- Mục 8 không nói điều này.

**E3. Mục 3 nói "email chỉ hiện cho Owner khi bạn tự bật lựa chọn đó". Có ba chỗ lệch.**
- Owner còn thấy **tên hiển thị**. Mục 3 không nói.
- Sau khi người học rút lui hoặc bị rút ra, máy chủ **vẫn gửi email và tên** về máy của Owner trong danh sách "đã rời" (`mcy_program_member_json` không xét trạng thái; `src/staff/earlyAccessOwner.ts:79` giữ lại các trường này). Màn hình không hiển thị, nhưng dữ liệu có trong phản hồi mạng.
- Người học **không tắt được** lựa chọn này sau khi đã rời đợt: `mcy_program_set_contact` từ chối với lỗi `member_not_live`. Kết quả là một lựa chọn người học không còn sửa được vẫn tiếp tục để lộ email cho Owner.
- Gợi ý kỹ thuật, chưa làm: chỉ trả email cho thành viên đang ở trong đợt hoặc đang chờ (cách nút "Chép email" đang làm), hoặc tự tắt lựa chọn khi người học rời đợt.

**E4. Danh sách ở mục 3 thiếu một số dữ liệu app thực sự lưu:**
- lý do Owner rút ra (`removed_reason`);
- cờ cấm đăng ký lại (`blocked_reenroll`);
- nguồn nhận chỗ (`admit_source`);
- giờ đồng ý;
- nhật ký đợt (ai làm gì, lúc nào);
- nhật ký chép email, ghi mã tài khoản người học mỗi lần Owner chép email.

**E5. Mục 3 nói "không đưa dữ liệu này cho bên thứ ba".**
- Dữ liệu nằm trên Supabase ở Singapore. Khoản 10 Điều 2 Luật 91/2025 định nghĩa "bên thứ ba" không bao gồm bên xử lý dữ liệu, nên câu này có thể đúng về nghĩa pháp lý.
- Tuy vậy, người đọc thường sẽ hiểu là dữ liệu không rời khỏi Magicpen Digital. Việc chuyển ra nước ngoài không được nhắc tới. Cần luật sư chọn câu chữ.

**E6. Mục 4 nói "Chút hỏi đồng ý riêng ở màn Tài khoản".**
- Trong mã, công tắc nằm ở phần quyền riêng tư của màn Tài khoản (`src/screens/account/AccountDetailScreen.tsx`). Về cơ bản là đúng.
- Có thêm một đồng ý riêng nữa cho gói miễn phí của Gemini, và một đồng ý cho văn bản tự do. Mục 4 không nói.

**E7. Chưa có văn bản nào cho người dùng biết về các việc sau:**
- hộp góp ý: thời gian lưu, bản băm IP, bản chụp email;
- nhật ký chép email;
- tên các nhà cung cấp AI.

dts-1 chỉ nói về dùng thử sớm. `privacy.html` v0.7 còn ghi "không dùng AI", nên sẽ sai ngay khi AI được bật, kể cả trong đợt dùng thử.

**E8. Khác biệt về tuổi.**
- Trang công khai ghi 16+ nhưng không có bước kiểm.
- Gemini yêu cầu 18+ (theo ghi chú nội bộ).
- Không có văn bản nào cho người học biết điều này.

**E9. Một số điểm kỹ thuật cần lưu ý khi trả lời luật sư:**
- Bản băm IP ở máy chủ Edge không có muối bí mật, nên một địa chỉ IPv4 có thể bị dò ngược trong lúc truyền. Cơ sở dữ liệu chỉ lưu bản đã băm thêm với muối của từng ngày.
- Việc lấy mục đầu tiên của `X-Forwarded-For` có thể bị giả mạo. Chưa kiểm trên môi trường thật (ghi chú trong `feedbackSubmit.ts`).

---

## Chưa kiểm (CHƯA CHẠY)

- Chưa đọc dữ liệu thật trên staging hay production. Mọi mô tả trên đều đọc từ mã nguồn và migration.
- Chưa kiểm hành vi trên thiết bị thật.
- Chưa đọc các luật ngoài Luật 91/2025 và Nghị định 356/2025.
- Chưa kiểm có văn bản sửa đổi nào sau tháng 1/2026 hay không.
- Chưa có ý kiến luật sư.
