# NHÁP — Ma trận Google Play Data safety (đối chiếu mã)

**NHÁP cho Owner. Chỉ Owner nhập Console. Không phải ý kiến pháp lý.** Soạn 19/12/2026 từ mã trong `main` tại `6d28fd7`. **Tôi không truy cập Play Console**: trạng thái Console lấy từ nhật ký 25–27/10 (đã cũ gần 8 tuần) và [hồ sơ Play 1.0](../PLAY_LISTING_PRODUCTION_1_0.vi.md) mục 0 và 1.3. Tên nhóm dữ liệu và định nghĩa "thu thập", "chia sẻ" của Play: **[đối chiếu Console]**, không phải số liệu đã kiểm. Đo lường ẩn danh (P1-1) **chưa có mã client** trong worktree này (chỉ có đặc tả); các dòng của nó dựa vào đặc tả `plans/active/2026-12-18-anonymous-measurement-p1-1.md` và đánh dấu "đặc tả".

Quy ước: "Mã hóa khi truyền" = HTTPS tới Supabase/Vercel. Bên xử lý thay mặt (Supabase, Resend, Vercel) không tính là "chia sẻ" theo quy ước nhật ký 27/10; **cần Owner xác nhận quy ước đó với định nghĩa hiện hành**. "Xóa được" = người dùng có đường xóa trong ứng dụng hoặc trang web.

## 1. Bảng

| # | Loại dữ liệu (nhóm Play) | Thu thập? | Chia sẻ? | Tùy chọn? | Mục đích | Mã hóa khi truyền | Xóa được? | Tệp chứng minh |
|---|---|---|---|---|---|---|---|---|
| 1 | Tên hiển thị (Thông tin cá nhân → Tên) | Có, chỉ khi có tài khoản và nhập | Không | Tùy chọn | Chức năng ứng dụng; quản lý tài khoản | Có | Có (sửa; xóa tài khoản) | `public/privacy.html` mục 2 (bảng "Tài khoản"); hồ sơ Play 1.3 |
| 2 | Email (→ Địa chỉ email) | Có, chỉ khi tạo tài khoản | Không (Resend gửi thay mặt) | Tài khoản là tùy chọn; bắt buộc nếu muốn có tài khoản | Chức năng ứng dụng; quản lý tài khoản; gửi mã đăng nhập | Có | Có (xóa tài khoản) | `privacy.html` mục 2 và 4; `android/app/src/main/AndroidManifest.xml` (chỉ `INTERNET`) |
| 3 | Mã người dùng (→ Mã định danh người dùng) | Có (`auth.users.id`) | Không | Như dòng 2 | Quản lý tài khoản | Có | Có (xóa tài khoản) | `supabase/migrations/20261208172917_user_feedback.sql` (khóa ngoại `auth.users`); `20261130030555_practice_entries.sql` |
| 4 | Lựa chọn hình minh họa cơ thể | Có, trong hồ sơ | Không | Tùy chọn | Chức năng ứng dụng | Có | Có | `privacy.html` mục 2. Không khai là "giới tính" (là lựa chọn hiển thị): **Owner quyết (Q7)** |
| 5 | Check-in cơ thể (Sức khỏe và thể dục → Thông tin sức khỏe) | Có, **chỉ** khi đăng nhập và đồng ý riêng "dữ liệu sức khỏe" | Không | Tùy chọn | Chức năng ứng dụng | Có | Có (rút đồng ý; xóa dữ liệu đã lưu; xóa tài khoản) | `privacy.html` mục 1, 2; hồ sơ Play 1.3 |
| 6 | Nhật ký buổi tập và câu trả lời sau buổi (→ Thông tin thể dục) | Có, **chỉ** khi đăng nhập và đồng ý dữ liệu sức khỏe; giữ 12 tháng; không gồm ghi chú | Không | Tùy chọn | Chức năng ứng dụng | Có | Có ("Xóa dữ liệu đã lưu"; xóa tài khoản) | `supabase/migrations/20261130030555_practice_entries.sql` (giữ 365 ngày, xóa khi lưu và khi đọc, cascade); `src/chut/practiceSync.ts`; `privacy.html` mục 2 |
| 7 | Bài đã lưu theo tài khoản (Hoạt động trong ứng dụng → Tương tác với ứng dụng) | Có, khi đã đăng nhập; không có công tắc riêng (bài đã lưu trên máy được thêm vào tài khoản lúc đăng nhập) | Không | Tùy chọn (cần đăng nhập) | Chức năng ứng dụng | Có | Có | `supabase/migrations/20261201044104_saved_lessons_by_account.sql`; `src/sync/accountSync.ts`; `privacy.html` mục 2 |
| 8 | Nhật ký đồng ý (Hoạt động trong ứng dụng → Hành động khác) | Có, với tài khoản | Không | Bắt buộc với tài khoản | Quản lý tài khoản; tuân thủ | Có | Có (xóa tài khoản) | `privacy.html` mục 2; Owner quyết có khai riêng hay coi là quản lý tài khoản (hồ sơ Play Q7) |
| 9 | **Góp ý** (Tin nhắn → Tin nhắn khác trong ứng dụng): loại, nội dung ≤ 1.000 ký tự | Có, kể cả **khách** chưa đăng nhập; giữ 12 tháng | Không | Tùy chọn (người dùng chủ động gửi) | Chức năng ứng dụng (sửa lỗi, hỗ trợ) | Có | Có cho góp ý của tài khoản (cascade khi xóa tài khoản). **Không** cho góp ý của khách (không gắn người); tự xóa sau 12 tháng | `supabase/functions/_shared/feedbackContract.ts` (`bodyMaxChars: 1000`, `retentionMonths: 12`); `20261208172917_user_feedback.sql` (`user_id` null cho khách; cascade); `src/feedback/FeedbackScreen.tsx` |
| 10 | Góp ý: ngữ cảnh tùy chọn (Thông tin và hiệu suất → Chẩn đoán): khóa màn, số phiên bản, ngôn ngữ | Có, khi người dùng giữ công tắc "kèm thông tin màn hình" (mặc định bật trong mã: `includeContext: true`) | Không | Tùy chọn (tắt được) | Chức năng ứng dụng | Có | Như dòng 9 | `src/feedback/feedbackDraft.ts` (`includeContext: true`); `feedbackContract.ts` (`FEEDBACK_SCREEN_HINT`, `APP_VERSION`, `LOCALE`). **Lưu ý:** mặc định bật, nên coi là "thu thập" chứ không "chỉ khi bật" nếu Console hỏi mặc định |
| 11 | Góp ý: email liên hệ (chỉ tài khoản, chỉ khi người dùng cho phép liên hệ) | Có, tùy chọn | Không | Tùy chọn (`allowContact` mặc định tắt) | Chức năng ứng dụng (trả lời) | Có | Có (xóa tài khoản) | `feedbackDraft.ts` (`allowContact: false`); `FeedbackScreen.tsx` dòng 122 (`signedIn && allowContact`); migration (`contact_email` chỉ khi có `user_id`) |
| 12 | Góp ý: giá trị băm một chiều của địa chỉ mạng (chống gửi lặp của khách) | Có, **chỉ băm**, muối đổi mỗi ngày, giữ ≈ 2 ngày; không lưu IP gốc | Không | — | Bảo mật; chống lạm dụng | Có | Tự xóa trong ≈ 2 ngày | Migration `20261208172917_user_feedback.sql` (bảng `mcy_feedback_guest_buckets`, `mcy_feedback_daily_salt`, "no raw IP reaches the database"). Có thể coi là **mã định danh gián tiếp ngắn hạn**: Owner đối chiếu với định nghĩa Play (mục 3, việc 4) |
| 13 | Lượt mở link rủ bạn (Tương tác với ứng dụng) | Đếm không định danh (chủ đề, loại, mã link); không biết ai mở | Không | — | Phân tích (đếm) | Có | Không có gì gắn với người nên không áp dụng | `supabase/migrations/20261130030511_invite_open_count.sql`; `privacy.html` mục 3 |
| 14 | **Đo lường ẩn danh** — sự kiện (Tương tác với ứng dụng): mở app, bắt đầu/xong bài (kèm lối vào), xong ngày chương trình, mở/lưu check-in, bấm chia sẻ; nền tảng, số phiên bản | **Chỉ khi đồng ý** (đặc tả; **chưa có mã client**). Máy chủ mặc định tắt | Không | Tùy chọn | Phân tích | Có | Có (tắt trong app gửi `forget`; tự xóa 90 ngày không hoạt động) | `plans/active/2026-12-18-anonymous-measurement-p1-1.md` mục 4.2–4.4 (đặc tả; migration và Edge **chưa áp**) |
| 15 | **Đo lường ẩn danh** — mã ngẫu nhiên theo bản cài đặt (Mã thiết bị hoặc mã khác) | **Có**, nếu đo lường vào bản phát hành: UUID ngẫu nhiên, đổi mỗi 90 ngày, máy chủ giữ băm | Không | Tùy chọn | Phân tích | Có | Có | Đặc tả mục 4.3 và 6.3. **Phải khai là có**, không khai là "không thu thập mã": Owner xác nhận với biểu mẫu hiện hành |
| 16 | Ảnh chọn cho thẻ chia sẻ (Ảnh và video) | **Không rời máy**: vẽ thẻ trên máy; chỉ lưu bản nhỏ trên máy khi bật "Nhớ ảnh này" | Không | — | — | — | Có (Bỏ ảnh; xóa mọi ghi nhận trên máy) | `privacy.html` mục 1 và 5; `src/share/`. **[Owner xác nhận định nghĩa "xử lý chỉ trên máy" với Console]** |
| 17 | Video YouTube nhúng; ảnh xem trước từ `i.ytimg.com`; trình phát `youtube-nocookie.com` khi nhấn Phát | Google xử lý trực tiếp địa chỉ mạng và thông tin thiết bị khi tải (không qua máy chủ của chúng tôi) | **Rủi ro cao nhất:** Play có thể coi là chia sẻ với bên thứ ba; **Q6** | — | Chức năng ứng dụng (phát bài) | Có | Không (do Google) | `src/courses/lessonThumbnail.ts`; `CourseDetailScreen.tsx`; `ChutSequenceScreen.tsx`; `privacy.html` mục 4. Hồ sơ Play 1.3 dòng "Chia sẻ với bên thứ ba" |
| 18 | Ảnh chân dung / chứng chỉ **giảng viên** (hiển thị cho học viên) | Học viên chỉ xem; không tải từ ứng dụng Android | — | — | — | Có | Giảng viên gỡ qua workspace hoặc email | `privacy.html` mục 9. Đổi nếu giảng viên tải từ app Android |
| 19 | Dữ liệu chỉ trên máy: check-in khách, nhật ký buổi tập, bài học đã mở, cài đặt, phiên đăng nhập | Không gửi đi | — | — | — | — | Có (xóa mọi ghi nhận; xóa dữ liệu ứng dụng) | `privacy.html` mục 1 và 5 |
| 20 | Vị trí, danh bạ, lịch, âm thanh, tệp, SMS, lịch sử duyệt, thông tin tài chính, ID quảng cáo | Không | — | — | — | — | — | `AndroidManifest.xml`: chỉ `uses-permission INTERNET` (đã đọc dòng 47); không SDK quảng cáo. **Đọc lại manifest gộp của AAB cuối** (chưa kiểm) |
| 21 | Báo lỗi/crash tự động | Không có SDK báo lỗi (theo hồ sơ Play); chưa tự kiểm lại | — | — | — | — | — | Hồ sơ Play 1.3 "Chẩn đoán". **[CHƯA KIỂM: grep `package.json`, `android/app/build.gradle` tìm SDK crash/analytics]** |

**Cập nhật 25/12/2026:** nhánh iOS/Android thêm rung nhẹ (`@capacitor/haptics`), nên bản Android kế tiếp có thêm quyền thường `android.permission.VIBRATE` (không hỏi người dùng, không thu thập dữ liệu). Câu "chỉ có `INTERNET`" ở dòng 2 và 20 đúng tới RC1, không còn đúng từ bản có thay đổi này: đọc lại manifest gộp trước khi khai.

**Cập nhật 28/12/2026 (G2/G3, đối chiếu mã):** nhắc tập do người dùng đặt (`@capacitor/local-notifications`) và đọc khi mất mạng không gửi gì đi: giờ và ngày nhắc, cùng chữ của 5 bài đọc mở gần nhất, chỉ nằm trên máy (cùng nhóm với dòng 19), nên **không thêm dòng khai nào**. Cỡ chữ (`@capacitor/text-zoom`) chỉ đọc cài đặt của máy. Manifest gộp có thêm `POST_NOTIFICATIONS` (hỏi người dùng, sau khi bấm "Bật nhắc"), `RECEIVE_BOOT_COMPLETED` và `WAKE_LOCK` (đặt lại lời nhắc sau khi khởi động máy); app gỡ `SCHEDULE_EXACT_ALARM` mà plugin khai, nên không có quyền "Báo thức và lời nhắc". Không dùng Firebase/push.

## 2. Phần "Bảo mật" của biểu mẫu
- Mã hóa khi truyền: Có (HTTPS). Căn cứ: các URL Supabase/Vercel; **chưa kiểm** bằng bắt gói.
- Cách yêu cầu xóa: (a) trong ứng dụng: Cá nhân → Bảo mật tài khoản → Xóa tài khoản; Cá nhân → Quyền riêng tư và đồng ý → Xóa dữ liệu đã lưu (xóa một phần, không xóa tài khoản); (b) URL `https://motchutyoga.magicpendigital.com/delete-account.html` (miền Production còn chờ quyết B1/B2). Căn cứ: `privacy.html` mục 5; `delete-account.html`.
- **Trang `delete-account.html` chưa liệt kê** buổi tập, bài đã lưu, góp ý gắn với tài khoản trong "Dữ liệu nào bị xóa" (đã đọc dòng 38–48). Nên đồng bộ trước khi nộp (ngoài phạm vi gói này).
- "Đã đánh giá bảo mật độc lập": không tự nhận.
- Tuân thủ Families: không áp dụng.

## 3. Owner phải tự kiểm trong Console (trạng thái Console là của 27/10, đã cũ)

Cập nhật 20/12/2026: Owner đã quyết "theo đề xuất" (mục 8 hồ sơ Play); danh sách bước từng màn Console cho 11 mục dưới đây ở [console-checklist.vi.md](console-checklist.vi.md).

1. **Đọc lại toàn bộ mục Data safety** như đang lưu: nhật ký chỉ ghi tên, email, mã người dùng, thông tin sức khỏe tự báo. Thiếu so với mã: dòng 6, 7, 8, 9, 10, 11, 12, 13, và 14–15 khi có đo lường.
2. **Định nghĩa hiện hành của Play** cho "thu thập", "chia sẻ", "xử lý tạm thời", "xử lý chỉ trên máy" (dòng 16, 17). Nội dung bên thứ ba nhúng (YouTube) có bị tính là chia sẻ không?
3. **Tên nhóm dữ liệu** có đúng như cột 2 không (đặc biệt "Tin nhắn khác trong ứng dụng", "Hành động khác", "Mã thiết bị hoặc mã khác").
4. **Giá trị băm địa chỉ mạng** trong chống gửi lặp của góp ý (dòng 12) có phải khai như mã/dữ liệu liên quan IP không.
5. **Mặc định công tắc "kèm thông tin màn hình" đang bật** (dòng 10): khai theo mặc định bật.
6. **Quy ước "bên xử lý không phải chia sẻ"** với Supabase Singapore, Resend, Vercel.
7. **Hạng mục Sức khỏe** đã khai gồm "giảm căng thẳng" (25/10): giữ hay chỉ "hoạt động/thể dục"? (hồ sơ Play Q5)
8. **Nút "Gửi ứng dụng đi xem xét"** có còn khóa không (đã khóa tới 27/10).
9. **Thời điểm cập nhật Data safety**: cùng ngày tải bản có đo lường (RC2); Play so khai báo với hành vi bản đang chạy.
10. **Đo lường vào RC2 hay chưa**: nếu chưa, **không khai** dòng 14–15 (khai thừa cũng là khai sai).
11. **Hành vi thật của APK**: chưa có bằng chứng bản APK có màn Góp ý (hồ sơ Play 0.1: "chưa kiểm trên APK dựng").

## 4. Việc tôi chưa làm / không biết
- Không mở Console; không đối chiếu quy định hiện hành của Play.
- Không bắt gói mạng để xác nhận chỉ các miền đã nêu được gọi.
- Không đọc mã client đo lường vì **chưa tồn tại** trong worktree này.
- Không kiểm nhật ký hạ tầng Supabase/Vercel (mức ghi IP, thời hạn).
- Không chạy `delete_my_account` thật để xác nhận cascade; chỉ đọc khai báo khóa ngoại trong migration.
