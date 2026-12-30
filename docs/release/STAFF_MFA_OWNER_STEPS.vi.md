# Xác minh 2 bước cho nhân sự — các bước của Owner

Tài liệu vận hành cho gói B10 ([kế hoạch](../../plans/active/2026-12-19-staff-mfa.md), [bản vẽ](../../plans/active/2026-12-19-staff-mfa-design.html), Owner duyệt 19/12/2026 cùng 6 mặc định). Agent **không** tự đổi cài đặt Supabase/Auth, không áp migration, không deploy: mọi bước dưới đây do Owner làm hoặc ra lệnh riêng cho từng bước. Không dán khóa máy chủ, mã 6 số, khóa thiết lập hay mã QR vào chat, tài liệu hay commit.

## 0. Trước khi bắt đầu
- Mã phải đã gộp vào `main` và được Owner cho áp lên **staging** theo skill `mcy-supabase-rollout`: migration `supabase/migrations/20261223171903_staff_mfa.sql`, rồi deploy lại ba hàm Edge `owner-control-plane`, `teacher-control-plane`, `teacher-collaboration` (chúng dùng chung `_shared/staffMfaGuard.ts`). Không `supabase db push`.
- Sau khi áp: đọc lại quyền hiệu lực (bảng `private.mcy_staff_mfa_state`, `private.mcy_staff_mfa_resets` không ai ngoài chủ sở hữu đọc được; bốn hàm `mcy_staff_mfa_*` chỉ `service_role` được gọi).
- Hai cờ Edge **chưa đặt** (tức là tắt): workspace chạy y như hôm nay.

## 1. Bật TOTP trong Supabase Auth
Bảng điều khiển Supabase → dự án staging → **Authentication → Multi-Factor (MFA)** → **TOTP (App Authenticator)**: bật cả **Enroll** (cho thiết lập) và **Verify** (cho xác minh). Không bật SMS/điện thoại. Ghi lại: số yếu tố tối đa mỗi người (đề xuất 10), và nếu gói cho phép, giới hạn tốc độ xác minh.
- Chưa bật bước này thì màn "Thiết lập" báo "Chưa tạo được mã thiết lập" và không ai bị khóa (cờ vẫn tắt).
- `supabase/config.toml` của kho không có mục `[auth.mfa]`; không chép cấu hình cục bộ cũ đè lên dự án (danh sách chuyển hướng 18 URL phải giữ nguyên).

## 2. Bật hai email thông báo MFA (câu 4 Owner đã đồng ý)
Authentication → **Emails → Notifications**: bật đúng hai công tắc **MFA factor enrolled** ("đã thêm phương thức xác minh") và **MFA factor unenrolled** ("đã gỡ phương thức xác minh"). Mẫu có sẵn trong kho (`supabase/templates/mfa_factor_enrolled_notification.html`, `mfa_factor_unenrolled_notification.html`). Không đụng các công tắc khác (chỉ `password_changed` đang bật). Ghi việc này vào `docs/product/PRODUCT_DECISIONS.md` và bảng quy tắc email khi làm.

## 3. Đặt biến môi trường Edge (vẫn tắt)
Edge Functions → **Secrets**: thêm
- `MCY_STAFF_MFA_OWNER_REQUIRED` = `false`
- `MCY_STAFF_MFA_TEACHER_REQUIRED` = `false`

Ý nghĩa: chưa đặt hoặc `false` = tắt; `true` = bật; **giá trị khác (gõ sai, `True`, có khoảng trắng) = bật** để gõ nhầm không âm thầm mở cửa. Đổi giá trị có hiệu lực ngay ở lần gọi sau, không cần dựng lại web.

## 4. Owner và Owner dự phòng thiết lập trước (cờ còn tắt)
1. Mở workspace Owner, đăng nhập bằng liên kết email như thường lệ.
2. Bấm **Xác minh 2 bước** ở thanh trên → **Thêm thiết bị**. Quét mã QR bằng ứng dụng xác thực (ví dụ Google Authenticator, Microsoft Authenticator hoặc ứng dụng tương tự), nhập mã 6 số.
3. Nên thêm **thiết bị thứ hai** (máy tính bảng hoặc điện thoại cũ): không có mã dự phòng, thiết bị thứ hai là đường tự cứu duy nhất.
4. Owner dự phòng làm y như vậy trên tài khoản của mình.
5. Kiểm hộp thư: phải nhận email "đã thêm phương thức xác minh" (nếu bước 2 đã bật).

## 5. Thử trước khi bật
Vẫn với cờ tắt, trên staging:
1. Đăng xuất, đăng nhập lại: workspace mở bình thường (cờ tắt nên chưa hỏi mã).
2. Đặt `MCY_STAFF_MFA_OWNER_REQUIRED` = `true`. Đăng xuất, đăng nhập lại: phải gặp màn **Xác minh bước 2**; nhập sai một lần thấy "Mã chưa đúng"; nhập đúng thì vào workspace.
3. Diễn tập đặt lại: Owner dự phòng (đã nhập mã) mở **Xác minh 2 bước** → mục **Đặt lại cho Owner còn lại**, dán mã tài khoản Owner chính gửi (màn "Mất thiết bị" của Owner chính hiện mã này), chọn lý do, gõ `ĐẶT LẠI`. Phiên cũ của Owner chính bị chặn trong workspace ngay; quyền đọc khác của phiên đó hết hẳn khi token cũ hết hạn (khoảng 1 giờ). Đăng nhập lại thì phải thiết lập thiết bị mới. Nhật ký hiện một dòng, không có mã hay email.
   - **Kiểm thêm (B11, bắt buộc trước khi bật cờ):** trước khi đặt lại, mở workspace của Owner chính trên **một máy thứ hai** (phiên thứ hai). Sau khi đặt lại: máy thứ hai phải bị đăng xuất hoặc bị từ chối ở lần làm mới phiên kế tiếp, không xin được phiên mới. Ghi lại: phiên bản GoTrue (Authentication → Settings hoặc log), máy thứ hai bị từ chối sau bao lâu. Nếu máy thứ hai vẫn dùng được sau khi token cũ hết hạn (khoảng 1 giờ): **dừng, không bật cờ**, báo lại.
   - Hỏi kỹ thuật đọc lại (chỉ đọc) chủ migration có quyền xoá `auth.sessions` không (trên Supabase thật bảng này thuộc `supabase_auth_admin`), và có bảng nào trỏ tới `auth.sessions` mà không tự xoá theo không. Bản diễn tập PGlite **không** mô phỏng hai điều này. Nếu thiếu quyền, đặt lại báo lỗi ngay ở bước đầu và không gỡ thiết bị nào (an toàn, nhưng không dùng được): **không bật cờ** tới khi sửa xong.
   - Đặt lại thêm một lần nữa ngay sau lần đầu (khi người đó chưa đăng nhập lại): phải báo "Đã đặt lại", không báo lỗi. Nếu màn báo "chưa kiểm tra lại được lần cuối": đặt lại thêm một lần.
4. Diễn tập đường khẩn cấp (mất cả hai thiết bị, không liên hệ được Owner dự phòng): đặt cờ về `false` trong Secrets **hoặc** xoá yếu tố của người đó ở Authentication → Users → (người dùng) → MFA. Cả hai cần quyền chủ dự án Supabase, không cần mã.
5. Ghi kết quả PASS/FAIL vào `docs/status/receipts/` (không chụp mã QR, không ghi mã).

Nếu bất kỳ bước nào sai: đặt cờ về `false` (hoàn tác ngay, không mất dữ liệu).

## 6. Bật thật
- Cờ Owner: giữ `MCY_STAFF_MFA_OWNER_REQUIRED` = `true` sau khi bước 5 PASS cho cả Owner và Owner dự phòng.
- Cờ giáo viên: đặt `MCY_STAFF_MFA_TEACHER_REQUIRED` = `true` khi GV1 được kích hoạt (dự kiến tháng 1/2027); giáo viên thiết lập ngay lần đăng nhập đầu, không ân hạn. Owner đặt lại cho giáo viên ở tab **Giảng viên** → **Đặt lại xác minh**.
- Production: lặp lại các bước 0–6 riêng, chỉ khi Owner ra lệnh.

## Khi nghi ngờ tài khoản bị lộ
Đặt lại xác minh chỉ gỡ thiết bị xác thực. Người đã biết mật khẩu hoặc vào được hộp thư email của tài khoản đó **vẫn đăng nhập được**, rồi có thể tự thêm thiết bị của họ trước chủ tài khoản. Vì vậy, khi chọn lý do **Nghi ngờ bị lộ**, làm theo thứ tự:
1. Liên hệ người đó ngoài ứng dụng (gọi điện hoặc gặp), xác nhận đúng người.
2. Người đó đổi mật khẩu hộp thư email của mình và bật xác minh 2 bước cho hộp thư.
3. Nếu tài khoản Một chút yoga có mật khẩu: trên Supabase, **Authentication → Users → (người dùng) → Send password recovery**, để người đó đặt mật khẩu mới.
4. Rồi mới đặt lại xác minh trong workspace, và báo người đó đăng nhập, thiết lập thiết bị mới ngay.
5. Nếu màn báo "có thiết bị mới được thêm trong lúc đặt lại và đã được gỡ" mà người đó không tự thêm: coi như mật khẩu hoặc email vẫn đang bị lộ, quay lại bước 2.

Hệ thống tự gỡ thêm một lần sau khi đặt lại: thiết bị nào được thêm từ lúc bắt đầu đặt lại tới lúc ghi nhật ký đều bị gỡ, và mọi phiên của người đó bị kết thúc lại.

## Hiện trạng staging (31/12/2026)
Bước 0–3 xong (migration 23/12, Edge, TOTP "Enabled" 28/12, ba công tắc email bật). Bước 4: 2/3 Owner đã đủ 2 thiết bị. Bước 5.2: cờ Owner **bật 30/12**, Owner thử đăng nhập thật báo đúng mô tả. **Chưa làm:** bước 4 cho Owner thứ ba; bước 5.1 phần email "đã thêm phương thức" tới hộp thư; bước 5.3 (đặt lại + máy thứ hai) và 5.4; bước 6 cờ giáo viên. Điều kiện đọc trước của 5.3 đã đạt (chủ hàm `postgres` có quyền xoá `auth.sessions`; hai bảng phụ xoá theo `CASCADE`); còn lại duy nhất việc kiểm trên Auth thật có từ chối token cũ sau khi xoá phiên không.

## Chưa kiểm (CHƯA CHẠY tới khi làm các bước trên)
Cấu hình Auth thật của staging; claim `aal` của token thật; thêm thiết bị thứ hai có cần phiên aal2 không; độ trễ thu hồi phiên sau khi đặt lại; phiên bản GoTrue và việc `getUser` có từ chối access token còn hạn khi phiên của nó đã bị xoá không (đặt lại nay xoá mọi phiên của người bị đặt lại); quyền xoá `auth.sessions` của chủ migration và khoá ngoại trỏ tới `auth.sessions` (bản diễn tập PGlite không mô phỏng; nếu sai thì đặt lại không dùng được, không mất an toàn); lần gỡ thêm sau khi đặt lại chạy trên Auth thật (danh sách thiết bị có trường `created_at` như bản giả không); iPhone iOS 15 và trình đọc màn hình thật.

**Việc mở (cần Owner quyết): lần thiết lập thiết bị đầu tiên sau khi đặt lại chỉ được bảo vệ bằng việc đăng nhập của chính người đó** (mật khẩu hoặc liên kết email). Ai có mật khẩu hoặc hộp thư của họ có thể thiết lập trước. Có nên bắt Owner xác nhận lần thiết lập lại này (ví dụ Owner duyệt thiết bị mới trước khi dùng được) không? Chưa làm; hiện chỉ giảm bằng các bước ở mục "Khi nghi ngờ tài khoản bị lộ".

**Việc mở: tạm dừng 15 phút sau nhiều lần sai.** Owner đã duyệt mặc định "tạm dừng 15 phút sau 5 lần sai trong 10 phút" (mục 12 câu 5), nhưng MCY **chưa làm** phần này: thời gian chờ hiện chỉ là giới hạn có sẵn của Supabase Auth (giá trị chưa xác nhận trên dự án) cộng giãn cách vài giây ở giao diện. Vì vậy màn hình chỉ nói "thử lại sau ít phút", không hứa 15 phút. **Owner 20/12 (chat): theo đề xuất — dùng hook `mfa_verification_attempt` nếu gói Supabase hiện tại hỗ trợ.** **Đã kiểm 31/12: gói không hỗ trợ.** Tài liệu Supabase ghi móc này chỉ có ở gói Teams và Enterprise; tổ chức đang gói Free. Nên giữ giới hạn có sẵn của Supabase Auth cộng giãn cách ở giao diện, và màn hình tiếp tục không hứa 15 phút. Mở lại việc này nếu nâng gói.

**Owner 20/12 (chat): chấp nhận giảng viên chưa xác thực bị hỏi mã khi lấy link họp** (kể cả lớp mình học với tư cách học viên); app học viên hiện thông báo NHÁP kèm nút mở trang nhân sự.
