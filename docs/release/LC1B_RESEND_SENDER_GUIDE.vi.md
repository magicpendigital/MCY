# Hướng dẫn cho Owner: tạo địa chỉ gửi thư lớp riêng ở Resend (LC1b)

Ngày soạn 10/12/2026. Đây là hướng dẫn việc **Owner tự làm** trên Resend và Supabase; agent không làm thay, không cần gửi cho agent khóa hay mật khẩu. LC1b (thư nhắc lịch lớp) vẫn **chưa có mã**: chỉ làm các bước này khi sẵn sàng, và việc bật thư vẫn cần Owner yêu cầu riêng.

## Vì sao cần địa chỉ riêng
Thư mời giảng viên đang gửi từ địa chỉ trong biến `MCY_TEACHER_INVITE_FROM`. Thư lớp (đổi giờ, hủy buổi, nhắc lịch) là loại thư khác, đến học viên, nên dùng **một địa chỉ khác** để học viên và hộp thư phân biệt được, và để lỗi một loại không kéo theo loại kia (Owner chọn "riêng", 5/12).

## Bước 1. Không cần tạo hộp thư
Gửi qua Resend API **không cần** hộp thư thật. Địa chỉ chỉ cần thuộc một **domain đã Verified** ở Resend, ví dụ `lop@<domain-của-bạn>`. Chỉ khi muốn nhận thư học viên trả lời thì mới cần một hộp thư thật (hoặc chuyển tiếp) cho địa chỉ trả lời.

## Bước 2. Kiểm domain ở Resend
1. Vào [Resend → Domains](https://resend.com/domains).
2. Dòng domain đang dùng gửi thư Auth/mời giảng viên phải có trạng thái **Verified**. Domain này dùng lại được; **không** cần domain mới.
3. Nếu chưa có, bấm **Add Domain**, làm theo bảng DNS (SPF, DKIM, có thể thêm DMARC) trên nhà cung cấp DNS của bạn (Cloudflare), chờ Verified.

## Bước 3. Chọn địa chỉ gửi
Đề xuất (chữ gợi ý, bạn tự quyết):
- Gửi từ: `Một chút yoga <lop@<domain-đã-verify>>`
- Trả lời về (Reply-To), nếu muốn nhận phản hồi: một hộp thư thật của bạn. Nếu không muốn nhận thư trả lời, ghi rõ trong thư "thư tự động, vui lòng không trả lời".
- Địa chỉ phải khác địa chỉ thư mời giảng viên (`MCY_TEACHER_INVITE_FROM`).

## Bước 4. Khóa API
Dự án đang có `RESEND_API_KEY` dùng cho thư mời giảng viên. Kế hoạch LC1b dùng lại khóa đó nếu nó có quyền gửi trên domain; nếu bạn muốn tách quyền, tạo khóa **Sending access** riêng giới hạn đúng domain và tự đặt vào Supabase (Edge → Secrets). **Không dán khóa vào chat, tài liệu hay mã.**

## Bước 5. Biến môi trường (chỉ lưu tên, không ghi giá trị ở đâu cả)
Sau khi LC1b có mã và được rà soát, Owner đặt trong Supabase (Project `mcy-staging` → Edge Functions → Secrets):
- `MCY_CLASS_EMAIL_FROM` = địa chỉ gửi ở bước 3 (tên biến là nháp, sẽ chốt khi có mã)
- `MCY_CLASS_EMAIL_ENABLED` = để **trống/false** cho tới khi Owner quyết bật

## Bước 6. Dòng pháp lý
Trước khi bật LC1b, Owner tự viết vào `public/privacy.html` một dòng nói rằng Resend xử lý địa chỉ email để gửi thư lớp. Chữ pháp lý do Owner viết; agent không viết thay.

## Bước 7. Thử không rủi ro (sau khi có mã)
Gửi một thư thử tới chính hộp thư của bạn, xem nó rơi vào Hộp thư đến hay Spam, mở "Show original" kiểm SPF/DKIM = PASS.

## Việc còn chờ phía agent
Mã LC1b (hàng đợi thư, hàm Edge `class-notify`, hẹn giờ) chưa viết. Cần: chữ thư do Owner duyệt (thiết kế trước), R3 độc lập, và bộ hẹn giờ cho `mcy_notify_purge_expired` / gửi thư.
