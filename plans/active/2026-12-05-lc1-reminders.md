<!-- plan-template v1 -->
# Kế hoạch — LC1: nhắc lịch và mốc quan trọng cho học viên và giảng viên lớp trực tuyến / PT

Trạng thái: chờ duyệt. Lập **trước khi sửa code**; đây cũng là phiếu tiếp nhận (intake) theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md). Kiểm bằng `npm run check:plan plans/active/2026-12-05-lc1-reminders.md`. Khi xong, cập nhật `PLAN.md`.

## 1. Mục tiêu
Owner (3/12): "Nên có hệ thống thông báo nhắc lịch và các mốc quan trọng cho giảng viên và học viên để việc trao đổi thông tin và sử dụng MCY hiệu quả hơn." Owner đồng ý lập kế hoạch + mock trước ([chương trình](2026-12-03-chut-and-online-courses.md), Progress). Kế hoạch này chốt **một danh mục thông báo nhỏ**, kênh gửi, đồng ý và tùy chọn, thiết kế backend (bản nháp) và cách thử, cho lớp trực tuyến LC0 (web, thử miễn phí, Owner cấp quyền học bằng tay). Người dùng: học viên đã ghi danh (có tài khoản), giảng viên của đợt, Owner.

Quyết định đã có, kế hoạch này giữ nguyên:
- live-class §7 và §12 (25–26/11): đổi giờ hoặc hủy buổi **luôn báo trong app lẫn email**; nhắc trước giờ **chỉ khi học viên bật thông báo**; email lớp **không** dùng 13 mẫu email Auth, đi đường riêng (Resend API qua Edge, có hàng đợi và giới hạn).
- R2/R3 (Owner duyệt 30/11): chuông và trung tâm thông báo trong app cho học viên (Cá nhân) và nhân sự; mỗi người chỉ đọc của mình; không thông báo tiếp thị nếu chưa đồng ý riêng; gộp nhiều lần đổi trong 5 phút thành một thư; thư bị giới hạn tốc độ thì thử lại có kiểm soát.
- Rà soát sản phẩm (HV-06, K3): không chuỗi ngày (streak), không thông báo gây áy náy, nhắc tập tối đa 1 lần/ngày.
- LC0 (đã áp staging 3/12, `20261203141401`): link phòng học chỉ trả qua RPC cho người còn quyền, từ 15 phút trước tới 30 phút sau giờ học; giảng viên chỉ thêm/dời/hủy buổi khi còn ≥ 24 giờ; Owner không bị giới hạn (hủy sát giờ ghi `late_notice`).

## 2. Tiêu chí xong
LC1 chia hai lát. **LC1a** (trong app) làm trước; **LC1b** (email) chỉ làm khi Owner duyệt chữ thư và cho phép đường gửi.
- LC1a: học viên đã ghi danh thấy chuông có chấm mới ở Cá nhân, mở ra thấy đúng các mục của mình (đổi giờ, hủy, đã ghi danh, nhắc 1 ngày trước nếu đã bật). Dời một buổi trên staging (dữ liệu giả) thì mục "đổi giờ" hiện, mục nhắc cũ của buổi đó biến mất.
- LC1a: "Lớp của tôi" hiện dòng trạng thái nhắc cho buổi tới ("Nhắc 1 ngày trước · trong app" / "Nhắc đang tắt") và nút "Thêm vào lịch" tải tệp `.ics` **không chứa link phòng học**.
- LC1a: giảng viên thấy "Ngày mai có buổi · chưa có link" trong trung tâm thông báo workspace khi buổi trong 24 giờ chưa có link; Owner thấy cùng cảnh báo.
- LC1a: tắt thông báo (đồng ý `notifications`) thì không có nhắc nào được tạo; thông báo đổi/hủy vẫn hiện (thư giao dịch, theo quyết định 25–26/11).
- LC1b: khi Owner bật thư, thư đổi/hủy tới hộp thư thử trong ≤ 10 phút, không có link phòng học, không có lý do tự do của giảng viên, không có dữ liệu sức khỏe; quá hạn mức thì dừng và Owner thấy cảnh báo.
- Xóa tài khoản học viên xóa hết thông báo, hàng gửi thư và tùy chọn của người đó (test PGlite).
- Lệnh kiểm xanh: `npm run check:quick`, `npm run test:unit` (kèm test mới đăng ký trong `scripts/run-suite.mjs`), `npm run test:live-classes`, `npm run check:ios15`, spec Playwright mới với dữ liệu giả.

## 3. Phạm vi sửa
- Backend: **một migration mới** `supabase/migrations/<ngày>_class_notifications.sql` (bản nháp, **CHƯA áp**; đổi tên theo số phiên bản máy chủ khi Owner cho áp). Edge: `supabase/functions/_shared/liveClasses.ts` (thao tác đọc/đánh dấu đã đọc/tùy chọn), `supabase/functions/_shared/ownerControlPlane.ts` (công tắc và nhật ký gửi của Owner); LC1b thêm một hàm Edge mới gửi thư (tên nháp `class-notify`) và `supabase/functions/_shared/classNotifyEmail.ts` dùng lại `createResendSender` của `teacherInviteEmail.ts`.
- Client: vùng Client ↔ backend `src/backend/` (gọi RPC qua Edge); vùng Học viên `src/classes/` (Lớp của tôi, tạo `.ics`), màn thông báo và chuông ở Cá nhân, `src/screens/account/AccountDetailScreen.tsx` (khung "Nhắc tập" thêm nhóm "Lớp học"); vùng Staff `src/staff/` (trung tâm thông báo, công tắc và nhật ký Owner). `src/Prototype.tsx` chỉ thêm tuyến màn (tệp nóng: một người viết một lúc).
- Tests: `tests/class-notify-migration.test.mjs` (PGlite), `tests/class-notify-handler.test.mjs`, `tests/class-ics.test.mjs`, một spec Playwright học viên + staff với dữ liệu giả; đăng ký trong `scripts/run-suite.mjs`.
- Mức rủi ro cao nhất: **R3** theo [review matrix](../../.claude/skills/mcy-change-review/references/review-matrix.md), vì có bảng `private` mới, RPC `security definer`, đồng ý (bản mới của mục đích `notifications`), dữ liệu theo người nhận, thao tác ra ngoài (gửi email qua Resend, hẹn giờ trên máy chủ).
- Thiết kế (cổng [mcy-design-gate](../../.claude/skills/mcy-design-gate/SKILL.md)): khuôn chuông và danh sách thông báo theo R2 (điểm 4–5) và R3 (điểm 2) **đã duyệt 30/11**; phần riêng của LC1 **chưa có, đã vẽ nháp** ba bảng `LC1-Hoc-vien-thong-bao`, `LC1-Giang-vien-Owner`, `LC1-Danh-gia` (trang "lop-truc-tuyen", chờ đưa lên bảng vẽ và Owner duyệt). Mọi chữ trên bảng là chữ nháp.
- Hiện trạng: commit `c1b04fb` trên `main`. Tệp đang dở của người khác: có (`plans/active/2026-12-04-chut-l1-upgrade.md` sửa dở; `plans/active/2026-12-05-editors-choice.md`, `plans/active/2026-12-05-lc2-teacher-created-classes.md` mới, chưa commit; `tmp/`): không đụng. Hành vi phải giữ: mọi RPC và quy tắc LC0; cửa sổ link 15/30 phút; khung "Nhắc tập" hiện có (đồng ý `notifications` bản `notifications-review-0.1`, `marketing`); 13 mẫu email Auth và công tắc của chúng; thư mời giảng viên.

## 4. Cố ý không đụng
- **Đối tượng LC0 đã áp** (bảng `mcy_live_*`, `mcy_entitlements`, mọi RPC và trigger guard): không thay thân hàm, không thêm trigger lên bảng LC0. LC1 **suy ra** thông báo từ trạng thái hiện tại (status, revision, starts_at, valid_until) và từ `private.audit_events` (LC0 đã ghi `live.session_reschedule`, `live.session_cancel`, `live.cohort_update`, `entitlement.grant`, có `by_role`). Lý do: lỗi ở LC1 không bao giờ làm hỏng thao tác dời/hủy/cấp quyền của LC0. Có thể thêm chỉ mục mới (cộng thêm, không đổi hành vi) nếu đo thấy cần.
- **`private.notification_preferences`** (có sẵn từ `20260925182506`, chưa dùng ở đâu): không dùng lại, vì mặc định `practice_reminders = true`, `product_updates = true` trái với "tắt cho tới khi đồng ý", và cột `marketing` trùng mục đích đồng ý `marketing`. LC1 tạo bảng tùy chọn riêng; việc dọn bảng cũ đưa vào backlog, không làm trong LC1.
- **`private.job_runs`**: không dùng làm hàng đợi thư, vì không có khóa ngoại tới người nhận nên xóa tài khoản không tự xóa hàng; LC1 giữ trạng thái gửi trong bảng nối với thông báo (xóa dây chuyền).
- **`private.push_endpoints`, `private.user_devices`**: không dùng; đẩy web, thông báo cục bộ Android, Zalo/SMS hoãn (mục 5, Kênh).
- Thông báo trạng thái duyệt bài (R3, việc riêng): không làm ở đây; bảng thông báo LC1 dùng tên loại có tiền tố (`class.*`, `teach.*`, `owner.*`) để việc đó gắn vào sau.
- Nhắc tập hằng ngày (K3/HV-06): việc riêng, không thuộc LC1.
- 13 mẫu email Auth, cấu hình SMTP, danh sách redirect Auth: không đụng.
- Ứng dụng Android: LC0 chỉ web; LC1 cũng chỉ web.

## 5. Ảnh hưởng
### Danh mục thông báo (giữ nhỏ; mỗi loại có lý do)
| Mã (nháp) | Người nhận | Khi nào | Loại | Kênh | Lý do giữ |
|---|---|---|---|---|---|
| `class.session_moved` | học viên còn quyền của đợt | buổi chuyển sang `rescheduled` (mỗi revision một lần) | giao dịch | trong app luôn; thư khi Owner bật | Owner 25–26/11: đổi giờ luôn báo. Không biết thì vắng buổi. |
| `class.session_cancelled` | học viên còn quyền | buổi chuyển `cancelled` | giao dịch | như trên | Như trên; nêu "sẽ có buổi bù" chỉ khi Owner/giảng viên đã tạo buổi bù. |
| `class.cohort_changed` | học viên còn quyền | cả đợt `cancelled`, hoặc đổi giảng viên (LC2) | giao dịch | như trên | Một mục thay cho nhiều mục hủy buổi; học viên có quyền biết ai dạy. |
| `class.enrolled` | học viên | Owner cấp quyền đợt (sau thời điểm bật LC1) | giao dịch | trong app; thư kèm `.ics` khi bật | Xác nhận ghi danh, chỉ chỗ xem lịch; thay email tay của Owner ở LC0. |
| `class.reminder_day` | học viên còn quyền, **đã bật thông báo** | 24 giờ trước buổi | nhắc | trong app; thư nếu học viên chọn và Owner bật | Owner 25/11 "nhắc trước 24 giờ". |
| `class.reminder_hour` | như trên | 1 giờ trước | nhắc | **chỉ thư** (học viên tự chọn) | Trong app một mục "còn 1 giờ" chỉ thấy khi đã mở app, lúc đó thẻ Lớp của tôi đã hiện "Bắt đầu sau 45 phút"; không tạo mục trùng. |
| `class.access_ending` | học viên, **đã bật thông báo** | còn 7 ngày tới `valid_until`; PT còn buổi chưa dùng thì thêm mốc 1 ngày | nhắc | trong app; thư nếu chọn | Tránh mất buổi PT chưa dùng. Không nút mua, không giá. |
| `class.pt_left` | học viên PT, **đã bật thông báo** | còn 1 buổi; đã dùng hết | mốc | trong app | Biết gói sắp hết mà không phải đếm. |
| `teach.tomorrow` | giảng viên của đợt | 24 giờ trước mỗi buổi; ghi rõ có link hay **chưa có link** | vận hành | trong app; thư khi Owner bật | Gộp "nhắc giảng viên" và "thiếu link" thành một mục. Link vẫn đặt được sau mốc 24 giờ (LC0 chỉ chặn dời/hủy). |
| `teach.learner_joined` | giảng viên của đợt | có người mới được cấp quyền | vận hành | chỉ trong app | Biết sĩ số để chuẩn bị. Tên hiện **lúc đọc** và chỉ khi `teacher_sharing` còn hiệu lực; không thì chỉ số đếm. |
| `teach.changed_by_owner` | giảng viên của đợt | Owner dời/hủy buổi hoặc đổi đợt của giảng viên | vận hành | trong app; thư khi bật | Giảng viên không tự thấy thay đổi người khác làm. |
| `owner.link_missing` | Owner | buổi trong 12 giờ tới vẫn chưa có link | vận hành | trong app | Owner là lưới an toàn cuối khi giảng viên quên. |
| `owner.delivery_problem` | Owner | thư lỗi sau hết lượt thử, chạm hạn mức ngày, hoặc Resend trả 429 | vận hành | trong app | Owner biết đường thư có vấn đề. |

**Không gửi** (và lý do): không nhắc "bạn đã bỏ lỡ buổi", không chuỗi ngày, không câu gây áy náy (HV-06); không quảng cáo khóa mới hay ưu đãi (đồng ý `marketing` riêng, không thuộc LC1); không nhắc tập hằng ngày (K3); không báo thu hồi quyền tự động (thường sau một cuộc trao đổi; Owner liên hệ trực tiếp, học viên thấy trạng thái ở Lớp của tôi); không báo "đã học" (`held`), đợt mở/đang học/kết thúc; không bản sao mọi thay đổi cho Owner (đã có nhật ký); không thông báo nhận xét, bài tập, bản ghi (P2/LC4); không AI; **không bao giờ** chứa link phòng học, lý do tự do (`status_reason`), ghi chú Owner, dữ liệu sức khỏe hay check-in.

### Kênh
- **Trong app (chính):** chuông + danh sách ở Cá nhân (học viên, theo R2), trung tâm thông báo workspace (giảng viên, Owner, theo R3). Chỉ người có tài khoản; khách không có thông báo (Lớp của tôi cần tài khoản sẵn).
- **Email qua Resend API (LC1b):** do Owner bật, **mặc định tắt**. Ba lớp công tắc: biến môi trường Edge (nháp `MCY_CLASS_EMAIL_ENABLED`), cờ DB `email_enabled`, công tắc từng loại. Thư chỉ có: tên đợt, số buổi, ngày giờ kèm "giờ Việt Nam", chữ trạng thái cố định, một nút mở app (đường dẫn sâu vào Lớp của tôi, **không** token đăng nhập). Không link phòng học, không tên giảng viên, không lý do tự do.
- **`.ics`:** nút "Thêm vào lịch" trên Lớp của tôi tạo tệp ngay trên máy (không cần máy chủ); thư `class.enrolled` đính kèm khi LC1b bật. Nội dung: `SUMMARY` tên đợt + buổi, `DTSTART`/`DURATION`, `UID` theo mã buổi, `SEQUENCE` theo revision, `LOCATION` "Trong app Một chút yoga", `URL` là đường dẫn vào app. **Không** link phòng học.
- **Hoãn:** đẩy web (cần service worker, quyền trình duyệt, iOS 16.4+ mới có, iOS 15 không có), thông báo cục bộ Android (LC0 chưa có Android), Zalo/SMS (tốn phí, cần hợp đồng, thêm bên xử lý dữ liệu).

### Đồng ý và tùy chọn
- Cửa chính: mục đích đồng ý **`notifications`** đã có. Bản hiện tại `notifications-review-0.1` chỉ nói "Nhắc tập trong ứng dụng"; LC1 cần **bản mới** (nháp `notifications-review-0.2`) nói rõ có nhắc lịch lớp. Máy chủ kiểm phiên bản như LC0 kiểm `teacher_sharing` (hàm kiểu `mcy_live_sharing_current`, phiên bản lưu trong cài đặt LC1). Người đã đồng ý bản 0.1 phải bật lại.
- Đồng ý chỉ cần cho **nhắc** (`reminder_day`, `reminder_hour`, `access_ending`, `pt_left`). Thông báo **giao dịch** (đổi, hủy, đợt thay đổi, ghi danh) luôn hiện trong app với người còn quyền của đợt.
- Công tắc theo nhóm (bảng `mcy_notify_prefs`, mặc định khi học viên mới bật đồng ý): Nhắc 1 ngày trước **bật**; Nhắc 1 giờ trước qua thư **tắt**; Sắp hết hạn quyền học **bật**; Số buổi PT còn lại **bật**; Nhận nhắc qua email **tắt**. Thư giao dịch (khi Owner bật thư) không có công tắc tắt (Owner câu 3).
- Giờ yên lặng (chỉ áp cho thư, và cho đẩy sau này): mặc định 21:30–07:00, múi giờ `Asia/Ho_Chi_Minh` (khớp `timezone` mặc định của đợt). Thư rơi vào giờ yên lặng thì chờ tới 07:00; ngoại lệ: đổi/hủy buổi diễn ra trước 10:00 hôm sau thì gửi ngay. Mọi giờ hiển thị kèm "giờ Việt Nam".
- Giảng viên và Owner: thông báo vận hành trong app không cần đồng ý (việc của vai trò); thư cho nhân sự theo quyết định R3, có công tắc tắt trong cài đặt.

### Backend (bản nháp, mọi tên đều nháp, migration CHƯA áp)
- `private.mcy_notify_settings` (một dòng): `in_app_enabled` false, `email_enabled` false, `enabled_at` (mốc: không tạo thông báo cho việc xảy ra trước lúc bật, tránh dồn hàng loạt), `consent_version`, hạn mức (`in_app_daily_per_user` 10, `email_daily_per_user` 3, `email_daily_total` 50, `email_batch` 20), giờ yên lặng mặc định, `revision`. Owner đổi qua RPC có `expected_revision`, ghi nhật ký `notify.settings_update`.
- `private.mcy_notifications`: `id`, `recipient_id` (khóa ngoại `auth.users`, **on delete cascade**), `kind` (check theo danh mục), `subject_kind` (session/cohort/entitlement), `subject_id`, `dedupe_key` **unique** (ví dụ `class.session_moved:<session>:<revision>`, `class.reminder_day:<session>:<starts_at>`), `payload` jsonb chỉ chứa mã và mốc giờ (không tên, không chữ tự do), `created_at`, `read_at`, `state` shown/cancelled. Chữ hiển thị được dựng **lúc đọc** từ dữ liệu hiện tại và quyền hiện tại.
- `private.mcy_notify_deliveries` (LC1b): `notification_id` (khóa ngoại, **on delete cascade**), `channel` email, `state` queued/sending/sent/failed/skipped/cancelled, `attempts`, `next_attempt_at`, `locked_until`, `provider_ref` (mã thư của Resend, không phải dữ liệu cá nhân), `error_code`. Địa chỉ email **không** lưu ở đây: lấy từ `auth.users` lúc gửi.
- `private.mcy_notify_prefs`: `user_id` khóa chính (**on delete cascade**), các công tắc ở trên, giờ yên lặng, `revision`.
- Tạo thông báo: hàm `private.mcy_notify_materialise(p_user)` thêm các mục đến hạn với `insert … on conflict (dedupe_key) do nothing` và hủy mục cũ không còn đúng (buổi đã dời/hủy, quyền hết, đồng ý tắt). Gọi **lúc người dùng đọc** (RPC đọc của chính họ) nên LC1a **không cần bộ hẹn giờ**. LC1b gọi cùng hàm cho mọi người đến hạn trong mỗi nhịp hẹn giờ.
- Chống trùng: `dedupe_key` theo (loại, người nhận, đối tượng, phiên bản); khóa tư vấn theo người nhận khi tạo; thứ tự khóa theo LC0 (idempotency → hạn mức người dùng → dòng đợt → khóa giảng viên → dòng quyền) và LC1 chỉ đọc bảng LC0, không khóa dòng LC0.
- Nhắc cũ tự hủy: mục nhắc mang `starts_at` trong khóa; lúc đọc và lúc gửi đều đọc lại buổi: khác giờ, đã hủy, đã học, hết quyền hoặc tắt đồng ý thì mục chuyển `cancelled`, không gửi.
- Gửi thư (LC1b): hàm Edge `class-notify` nhận lệnh từ bộ hẹn giờ bằng một bí mật dùng chung (so sánh thời gian hằng), gọi RPC `mcy_notify_claim(p_limit)` (khóa `for update skip locked`, thuê 5 phút) rồi gửi qua `createResendSender`, gọi `mcy_notify_mark(...)`. Thử lại: 5 phút, 30 phút, 2 giờ; hết 4 lượt thì `failed` + `owner.delivery_problem`. Resend trả 429: dừng cả lượt chạy, không gửi dồn, chờ nhịp sau; ba lần liền thì báo Owner. Gửi kèm khóa idempotency của Resend nếu Resend hỗ trợ (bước 2 kiểm tài liệu); nếu không, chấp nhận hiếm khi trùng thư khi đứt mạng sau lúc Resend đã nhận.
- Hạn mức: trong app tối đa 10 mục mới/người/ngày (quá thì gộp "và N thay đổi khác của Đợt 1"); thư 3/người/ngày và 50/ngày toàn hệ thống; gộp các thay đổi cùng đợt trong 5 phút thành một thư (R3).
- **Bộ hẹn giờ: chưa chọn được bằng chứng.** Repo không có `pg_cron`, `cron.schedule`, `pg_net` hay lịch trong `supabase/config.toml`. Đề xuất: `pg_cron` + `pg_net` gọi `class-notify` mỗi 5 phút, bí mật để trong Vault; phương án dự phòng: lịch chạy của GitHub Actions gọi cùng hàm. Bước 0 kiểm **chỉ đọc** danh sách extension của mcy-staging (cần Owner cho phép). LC1a không phụ thuộc quyết định này.
- Nhật ký không có dữ liệu cá nhân: `private.audit_events` ghi `notify.settings_update`, `notify.email_failed`, `notify.limit_reached` với mã thông báo, loại, mã lỗi; không email, không tên. Nhật ký gửi Owner xem đọc từ `mcy_notify_deliveries`: giờ, loại, vai người nhận, trạng thái, mã lỗi.
- Giữ dữ liệu: thông báo 90 ngày, hàng gửi 30 ngày (xóa trong nhịp hẹn giờ hoặc khi đọc), Owner câu 10. Xóa tài khoản xóa dây chuyền thông báo, hàng gửi, tùy chọn.
- Đọc qua Edge: `liveClasses.ts` thêm `notifications.read`, `notifications.mark_read`, `notifications.prefs_get/set`; `ownerControlPlane.ts` thêm `notify.settings_set`, `notify.deliveries_read`.

### Bảng ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| Bảng và RPC LC0 | Chỉ đọc; không trigger, không thay hàm | Owner, giảng viên, học viên; mọi quy tắc 24 giờ, cửa sổ link, hạn mức | Migration `20261203141401` đã đọc; `npm run test:live-classes` phải xanh như trước |
| `private.audit_events` | Đọc dòng `live.*`, `entitlement.grant` sau `enabled_at`; ghi `notify.*` | Nhật ký Owner LC0 (`mcy_owner_live_audit_read` lọc `live.%`, `entitlement.%`, nên `notify.*` không lẫn vào) | Đọc hàm đọc nhật ký LC0 |
| Đồng ý `notifications` | Bản mới 0.2; máy chủ kiểm phiên bản | Khung "Nhắc tập" hiện có; người đã bật 0.1 phải bật lại | `src/backend/learnerData.ts` dòng 36; `AccountDetailScreen.tsx` |
| Cá nhân: chuông, màn Thông báo | Mới theo R2 | Học viên có tài khoản; khách không thấy chuông | R2 điểm 4–5 đã duyệt |
| Lớp của tôi | Dòng trạng thái nhắc, nút "Thêm vào lịch" | Bố cục LC0 giữ nguyên | Bảng LC0 Lớp của tôi |
| Workspace staff | Trung tâm thông báo, công tắc và nhật ký gửi của Owner | Giảng viên thấy chỉ đợt của mình; tên học viên theo `teacher_sharing` | R3 điểm 2 đã duyệt |
| Edge `owner-control-plane`, `teacher-collaboration` | Thêm thao tác | Hợp đồng cũ giữ nguyên | test handler |
| Edge mới `class-notify` + Resend (LC1b) | Đường gửi thư mới | Thư mời giảng viên dùng chung `RESEND_API_KEY`; không đụng SMTP Auth | `teacherInviteEmail.ts` |
| Xóa tài khoản | Thêm bảng có `on delete cascade` | `20261023171210_delete_my_account.sql` (xóa người dùng Auth, dây chuyền) | test PGlite |
| iOS 15 | Màn mới; tạo `.ics` bằng Blob | Không `:has`, `@container`, `dvh` mới; không `.at()`, `structuredClone`, `crypto.randomUUID` thô | `npm run check:ios15`; thiết bị thật CHƯA CHẠY |
| Android, Play | Không đổi (LC1 chỉ web) | Data safety không đổi lúc này | LC0 chỉ web |
| privacy.html | Owner thêm dòng: Resend xử lý địa chỉ email để gửi thư lớp (LC1b) | Chữ pháp lý của Owner | Owner câu 12 |

Xét: giao diện/điều hướng/ngôn ngữ/trợ năng (chuông, màn thông báo, chữ nháp tiếng Việt, `role="status"` cho số mới, ≥ 44 px), lưu trữ/dữ liệu/API/schema (bốn bảng mới, RPC), danh tính/vai trò/đồng ý (bản đồng ý mới, `teacher_sharing` lúc đọc), nội dung/media/AI (không AI), web/native/runtime bảo vệ (không đụng), build/cấu hình (env Edge mới, bí mật hẹn giờ), iOS 15 (cổng trước push), quy trình (áp migration, deploy, gửi thư đều cần Owner yêu cầu riêng).

### Giọng văn, trợ năng, iOS 15
- Giọng MCY: bình tĩnh, ngắn, không chấm than, không "đừng bỏ lỡ", không đếm ngày liên tục, không hứa kết quả sức khỏe. Ví dụ nháp: "Buổi 4 đổi sang Thứ Sáu 22/1, 19:30 (giờ Việt Nam)."; "Ngày mai 19:30 có Buổi 5 · Đợt 1."; "Quyền học Đợt 1 còn 7 ngày, đến 12/3. Lịch đã qua vẫn xem được."
- Trợ năng: trạng thái bằng chữ, không chỉ chấm màu; chuông có nhãn "Thông báo, 2 mới"; danh sách là `list`, mục chưa đọc có chữ "Mới"; nút ≥ 44 px; không hoạt ảnh lắc chuông.
- iOS 15: không `:has()`, `@container`, `dvh` mới; định dạng ngày bằng `Intl.DateTimeFormat` với `timeZone: 'Asia/Ho_Chi_Minh'` (iOS 15 có); tạo `.ics` bằng `Blob` + thẻ `a download` (Safari iOS 15 mở hộp "Thêm vào Lịch" hay tải tệp: cần thử thiết bị thật, CHƯA CHẠY); dùng `src/compat` cho mã ngẫu nhiên.

## 6. Bảo mật
- Bốn bảng mới trong `private`: bật RLS, thu hồi mọi quyền của `anon`, `authenticated`, `PUBLIC` và `service_role` trên bảng; chỉ đi qua RPC `security definer`, `search_path = ''`, EXECUTE chỉ `service_role`, gọi qua Edge; mã người gọi lấy từ JWT ở Edge và kiểm lại trong SQL (`private.mcy_live_actor`). Kiểm quyền hiệu lực sau khi áp, kể cả `TRUNCATE`, `PUBLIC`.
- Mỗi người chỉ đọc và đánh dấu thông báo của mình; giảng viên chỉ đợt của mình; Owner đọc nhật ký gửi không có địa chỉ email.
- Xung đột nghiệp vụ dùng `PT409` (sửa cài đặt cũ, `stale_revision`), không `40001`/`40P01` (INC-002).
- Không link phòng học trong thông báo, thư, `.ics`; link chỉ qua `mcy_live_meeting_link` như LC0. Test khẳng định thân thư và `.ics` không chứa giá trị nào của `mcy_live_meeting_links`.
- Không chữ tự do trong thông báo/thư (ngăn tên học viên trong `status_reason` lọt ra, QC G-6 của LC0).
- Thư: không token đăng nhập trong đường dẫn; tiêu đề thư không chứa tên người nhận; đường dẫn không chứa dữ liệu cá nhân.
- Bí mật: `RESEND_API_KEY` đã có ở dự án; bí mật hẹn giờ mới do Owner đặt trong Vault và env Edge; không ghi vào mã, tài liệu, bảng vẽ, chat.
- Khóa legacy hết hạn cuối 2026: hàm Edge mới dùng cùng cách lấy khóa như các hàm hiện có; ghi vào kế hoạch chuyển khóa chung.
- Không thư viện mới (tạo `.ics` bằng mã vài chục dòng, có test).

## 7. Hoàn tác
- Tắt nhanh: cờ DB `in_app_enabled = false` (RPC trả `feature_disabled`, chuông ẩn), `email_enabled = false` hoặc gỡ env `MCY_CLASS_EMAIL_ENABLED` (thư dừng ngay, hàng chờ giữ nguyên; bật lại thì mục quá hạn tự hủy, không gửi bù thư cũ). Tắt bộ hẹn giờ bằng `cron.unschedule`.
- Mã client: revert commit; không đổi đối tượng LC0 nên LC0 chạy như trước.
- Schema: chỉ gỡ bằng migration tiến (drop RPC rồi drop bảng) khi Owner yêu cầu; không sửa migration đã áp.
- Giới hạn: thư đã gửi không thu hồi được; bản đồng ý 0.2 đã ghi vẫn nằm trong `consent_events`.

## 8. Các bước
| Bước | Nội dung | Ai làm (agent/mca) | Cỡ |
|---|---|---|---|
| 0 | Owner xem ba bảng vẽ LC1, trả lời mục 12; cho phép kiểm chỉ đọc extension (`pg_cron`, `pg_net`) của mcy-staging | Owner + agent | S |
| 1 | Chốt chữ: bản đồng ý `notifications` mới, chữ thông báo trong app (Owner duyệt chữ) | agent soạn, Owner duyệt | S |
| 2 | Migration nháp LC1a: settings, notifications, prefs, materialise, RPC đọc/đánh dấu/tùy chọn, thu hồi quyền; diễn tập PGlite (quyền, chống trùng, nhắc cũ tự hủy, dây chuyền xóa, hạn mức, phiên bản đồng ý) | agent (Claude) | M |
| 3 | Edge: thao tác mới trong `liveClasses.ts`, `ownerControlPlane.ts`; test handler | agent | S |
| 4 | Client học viên: chuông, màn Thông báo, nhóm "Lớp học" trong Nhắc tập, dòng nhắc + "Thêm vào lịch" ở Lớp của tôi; test `.ics` | agent | M |
| 5 | Client staff: trung tâm thông báo giảng viên/Owner, cảnh báo thiếu link, công tắc Owner | agent | M |
| 6 | Kiểm R3: check:quick, test:unit, test:live-classes, check:ios15, Playwright dữ liệu giả; QC độc lập (người khác agent viết) | agent + QC | M |
| 7 | Merge `--no-ff` vào `main` cục bộ; áp migration, deploy Edge, bật cờ: **mỗi việc cần Owner yêu cầu riêng** (skill `mcy-supabase-rollout`) | agent + Owner | S |
| 8 | LC1b (chỉ khi Owner duyệt chữ thư và đường gửi): bảng deliveries, `class-notify`, bộ hẹn giờ, thư thử tới hộp thư thử của Owner với hạn mức nhỏ | agent + Owner | L |

## 9. Cách thử
1. Trên staging (dữ liệu giả), Owner ghi danh một tài khoản thử vào Đợt thử. Đăng nhập tài khoản đó: chuông ở Cá nhân có chấm, mở ra thấy "Bạn đã được ghi danh Đợt thử".
2. Ở Cá nhân › Nhắc tập, bật "Nhắc lịch lớp". Tạo một buổi bắt đầu sau 20 giờ: mở lại app thấy "Ngày mai … có Buổi …".
3. Dời buổi đó: mục nhắc cũ biến mất, mục "Buổi … đổi sang …" hiện. Hủy một buổi: mục "đã hủy" hiện.
4. Tắt "Nhắc lịch lớp": không có nhắc mới; mục đổi/hủy vẫn hiện.
5. Ở Lớp của tôi bấm "Thêm vào lịch": tệp mở được trong ứng dụng lịch, không có link phòng học.
6. Tài khoản giảng viên thử: buổi trong 24 giờ chưa có link thì thấy "Ngày mai có buổi · chưa có link"; đặt link thì mục đổi thành "đã có link".
7. LC1b: Owner bật thư, dời một buổi; thư tới hộp thư thử trong 10 phút, không có link phòng học.

## 10. Lệnh kiểm
- `npm run check:quick`
- `npm run test:unit` (kèm `tests/class-notify-migration.test.mjs`, `tests/class-notify-handler.test.mjs`, `tests/class-ics.test.mjs` đăng ký trong `scripts/run-suite.mjs`)
- `npm run test:live-classes` (LC0 không đổi hành vi)
- `npm run check:ios15`
- `npm run test:runtime` với spec mới (Windows: `MCY_PLAYWRIGHT_CHANNEL=msedge`, `--timeout=90000`), dữ liệu giả, cách ly khỏi staging
- Sau khi áp (khi Owner yêu cầu): đọc lại quyền hiệu lực, so md5 thân hàm, theo skill `mcy-supabase-rollout`
- CHƯA CHẠY tới khi làm thật: iPhone iOS 15 thật, TalkBack/VoiceOver, thư thật tới hộp thư, hành vi lọc thư rác, bộ hẹn giờ trên staging

## 11. Rủi ro còn lại
- Chưa biết mcy-staging có `pg_cron`/`pg_net` không (CHƯA KIỂM); LC1b phụ thuộc. LC1a không phụ thuộc.
- Thông báo trong app chỉ thấy khi mở app; không phải đẩy. Học viên có thể vẫn quên buổi nếu không bật thư; nói rõ điều này trong chữ cài đặt.
- Bản đồng ý mới làm người đã bật 0.1 mất nhắc tới khi bật lại (đúng về đồng ý, nhưng có thể gây thắc mắc).
- Chưa biết Resend có nhận khóa idempotency không; có thể trùng thư hiếm hoi.
- Resend lưu địa chỉ email và nội dung thư theo chính sách của họ; privacy.html cần thêm dòng (việc của Owner).
- Học viên ở ngoài Việt Nam thấy giờ Việt Nam; LC0 câu 8 về múi giờ vẫn mở.
- Suy ra thông báo từ trạng thái + nhật ký phụ thuộc hình dạng metadata LC0 (`by_role`, `teacher_id`); nếu LC0/LC2 đổi metadata thì test LC1 phải bắt được.
- LC2 (giảng viên tự tạo lớp, đang lập kế hoạch song song) có thể đổi cách đổi giảng viên của đợt; `class.cohort_changed` phải khớp khi LC2 xong.
- Bảng thông báo dùng chung với thông báo duyệt bài (R3) sau này: tên loại phải tách tiền tố; nếu hai việc làm cùng lúc dễ xung đột migration.
- Chữ trên bảng vẽ và trong kế hoạch là chữ nháp, chưa phải chữ đã chốt.

## 12. Cần duyệt
Mỗi câu có đề xuất mặc định.
1. Làm LC1a (trong app) trước, LC1b (thư) sau khi duyệt chữ thư? Đề xuất: **có**.
2. Đổi/hủy buổi, đợt thay đổi, ghi danh luôn hiện trong app, học viên không tắt được? Đề xuất: **có** (theo 25–26/11).
3. Khi Owner bật thư, thư đổi/hủy gửi không cần học viên bật riêng (thư giao dịch)? Đề xuất: **có**; nhắc qua thư thì học viên phải tự bật.
4. Mốc nhắc: 1 ngày trước (trong app, thư nếu chọn) và 1 giờ trước (chỉ thư, học viên chọn)? Đề xuất: **có**.
5. Sắp hết quyền học: 7 ngày; PT còn buổi thì thêm 1 ngày? Đề xuất: **có**.
6. Giờ yên lặng cho thư 21:30–07:00 giờ Việt Nam, học viên đổi được? Đề xuất: **có**.
7. Bản đồng ý `notifications` mới nói rõ nhắc lớp; người đã bật bản cũ bật lại? Đề xuất: **có**.
8. Hạn mức: trong app 10 mục mới/người/ngày; thư 3/người/ngày, 50/ngày toàn hệ thống? Đề xuất: **có**, Owner đổi được trong cài đặt.
9. Địa chỉ gửi thư lớp: địa chỉ riêng trên tên miền đã xác minh ở Resend, khác địa chỉ thư mời giảng viên? Đề xuất: **riêng** (Owner tạo).
10. Giữ thông báo 90 ngày, nhật ký gửi 30 ngày? Đề xuất: **có**.
11. Giảng viên thấy "học viên mới": số đếm, tên khi học viên bật chia sẻ? Đề xuất: **có**.
12. Owner thêm vào privacy.html dòng về Resend gửi thư lớp trước khi bật LC1b? Đề xuất: **có** (chữ pháp lý do Owner viết).
13. Bộ hẹn giờ cho LC1b: `pg_cron` + `pg_net` nếu staging có, dự phòng GitHub Actions; cho phép kiểm chỉ đọc extension? Đề xuất: **có**.
- Thao tác ra ngoài, mỗi việc cần Owner yêu cầu riêng: kiểm chỉ đọc extension staging, áp migration lên mcy-staging, deploy Edge (`owner-control-plane`, `teacher-collaboration`, `class-notify`), đặt env/bí mật, bật bộ hẹn giờ, gửi thư thử, push `main`.

### Owner trả lời mục 12 (5/12, chat)
"Tất cả theo phương án đề xuất": câu 1–13 lấy đúng đề xuất mặc định ghi ở trên. Hệ quả: LC1a (trong app) làm trước; LC1b (thư) chỉ sau khi Owner duyệt chữ thư. Việc Owner phải tự làm: tạo địa chỉ gửi thư lớp riêng trên tên miền đã xác minh ở Resend (câu 9), viết dòng Resend vào `privacy.html` trước khi bật LC1b (câu 12). Đồng ý lập kế hoạch kiểm chỉ đọc extension staging là việc ngoài, vẫn cần Owner yêu cầu riêng khi làm. Đây là lời Owner trong chat, chưa phải bản duyệt chữ pháp lý.

## Progress
- [x] Đọc LC0 (migration đã áp, Edge, bảng vẽ LC0), R2/R3 (thông báo đã duyệt), bảng có sẵn (`notification_preferences`, `job_runs`, `audit_events`), đường thư Resend hiện có; lập kế hoạch và ba bảng vẽ nháp LC1 (03/12/2026, chưa đưa lên bảng vẽ)
- [x] Owner xem bảng vẽ và trả lời mục 12 (5/12: theo đề xuất)
- [ ] LC1a: migration nháp + PGlite, Edge, client học viên và staff, kiểm R3, QC độc lập
- [ ] Áp staging / deploy / bật cờ (khi Owner yêu cầu)
- [ ] LC1b: thư, bộ hẹn giờ (khi Owner duyệt chữ thư và đường gửi)
