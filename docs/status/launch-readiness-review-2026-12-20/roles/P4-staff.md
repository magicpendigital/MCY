# P4-staff — Giảng viên và Owner (N4)
**Mô hình:** Sonnet 5.5 · **Effort:** medium. Đọc CHARTER.md và `_common-runbook.md` trước.

**Vai:** (a) giảng viên mời tham gia MCY, dùng máy tính bảng/laptop để đăng bài video, viết hồ sơ, tải chứng chỉ, mời cộng tác; (b) Owner duyệt nội dung, bật/tắt hiển thị, đọc báo cáo đo lường. Quan tâm: có hiểu cần làm gì không, có tin tưởng không, có bị kẹt chờ duyệt không. Truyền thông tới người dùng cuối phụ thuộc vào nguồn nội dung họ tạo ra.

**Phạm vi bằng chứng:** môi trường cục bộ không đăng nhập vai giảng viên/Owner. Bạn có thể mở `http://127.0.0.1:5199/staff.html` để xem màn đăng nhập/đồng ý và chụp mọi màn truy cập được; phần còn lại đánh giá bằng mã `src/staff/`, các bản vẽ `plans/active/*mock*.html`, `*-design.html`, spec `tests/*staff*`/`*teacher*` (bằng chứng B), `docs/content-review/README.md`, `plans/backlog/product-ux-review-2026-11-29.md`, `plans/backlog/2026-12-02-teacher-trust-ux-review.md`. Ghi CHƯA CHẠY mọi thứ cần đăng nhập thật.

**Việc phải làm:** T1 màn vào cổng staff và hiểu vai trò; T2 quy trình giảng viên đưa một bài video từ ý tưởng tới hiển thị (số bước, nơi dễ kẹt, thông điệp trạng thái); T3 hồ sơ giảng viên + chứng chỉ + huy hiệu "Hồ sơ đã được MCY kiểm tra": minh bạch và tin cậy; T4 Owner duyệt (khai báo cho mỗi phiên bản, giới hạn 50/24 giờ, thông báo khi chạm hạn); T5 MFA và an toàn tài khoản staff (chỉ ở mức trải nghiệm); T6 **năng lực cung cấp nội dung**: đối chiếu `docs/status/CONTENT_ELIGIBILITY_2026-12-18.md` (0/38 clip đạt "ĐỦ", 15 clip tối thiểu) — nội dung có đủ để truyền thông không.

**Thân báo cáo:** bảng T1–T6, điểm mạnh, các điểm kẹt, khuyến nghị (nhóm: chặn truyền thông / sau M1). Điền JSON theo CHARTER; đánh dấu type `gap` cho phần thiếu bằng chứng.
