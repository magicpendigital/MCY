# Xác minh 2 bước cho nhân sự — các bước của Owner

Tài liệu vận hành cho gói B10 ([kế hoạch](../../plans/active/2026-12-19-staff-mfa.md), [bản vẽ](../../plans/active/2026-12-19-staff-mfa-design.html), Owner duyệt 19/12/2026 cùng 6 mặc định). Agent **không** tự đổi cài đặt Supabase/Auth, không áp migration, không deploy: mọi bước dưới đây do Owner làm hoặc ra lệnh riêng cho từng bước. Không dán khóa máy chủ, mã 6 số, khóa thiết lập hay mã QR vào chat, tài liệu hay commit.

## 0. Trước khi bắt đầu
- Mã phải đã gộp vào `main` và được Owner cho áp lên **staging** theo skill `mcy-supabase-rollout`: migration `supabase/migrations/20261219100000_staff_mfa.sql`, rồi deploy lại ba hàm Edge `owner-control-plane`, `teacher-control-plane`, `teacher-collaboration` (chúng dùng chung `_shared/staffMfaGuard.ts`). Không `supabase db push`.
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
3. Diễn tập đặt lại: Owner dự phòng (đã nhập mã) mở **Xác minh 2 bước** → mục **Đặt lại cho Owner còn lại**, dán mã tài khoản Owner chính gửi (màn "Mất thiết bị" của Owner chính hiện mã này), chọn lý do, gõ `ĐẶT LẠI`. Owner chính bị đăng xuất khỏi phiên cũ, đăng nhập lại thì phải thiết lập thiết bị mới. Nhật ký hiện một dòng, không có mã hay email.
4. Diễn tập đường khẩn cấp (mất cả hai thiết bị, không liên hệ được Owner dự phòng): đặt cờ về `false` trong Secrets **hoặc** xoá yếu tố của người đó ở Authentication → Users → (người dùng) → MFA. Cả hai cần quyền chủ dự án Supabase, không cần mã.
5. Ghi kết quả PASS/FAIL vào `docs/status/receipts/` (không chụp mã QR, không ghi mã).

Nếu bất kỳ bước nào sai: đặt cờ về `false` (hoàn tác ngay, không mất dữ liệu).

## 6. Bật thật
- Cờ Owner: giữ `MCY_STAFF_MFA_OWNER_REQUIRED` = `true` sau khi bước 5 PASS cho cả Owner và Owner dự phòng.
- Cờ giáo viên: đặt `MCY_STAFF_MFA_TEACHER_REQUIRED` = `true` khi GV1 được kích hoạt (dự kiến tháng 1/2027); giáo viên thiết lập ngay lần đăng nhập đầu, không ân hạn. Owner đặt lại cho giáo viên ở tab **Giảng viên** → **Đặt lại xác minh**.
- Production: lặp lại các bước 0–6 riêng, chỉ khi Owner ra lệnh.

## Chưa kiểm (CHƯA CHẠY tới khi làm các bước trên)
Cấu hình Auth thật của staging; claim `aal` của token thật; thêm thiết bị thứ hai có cần phiên aal2 không; giới hạn tốc độ và móc `mfa_verification_attempt` (tạm dừng 15 phút) có dùng được ở gói hiện tại không; độ trễ thu hồi phiên sau khi đặt lại; iPhone iOS 15 và trình đọc màn hình thật.
