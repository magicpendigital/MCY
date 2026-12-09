# Backlog: màn xem nhật ký "Chép email" cho Owner

Owner trả lời 9/12: có cần màn xem nhật ký chép email. Chưa làm.

- Dữ liệu đã có: `private.mcy_owner_contact_copies` (ai chép, của tài khoản nào, chương trình/thành viên hoặc góp ý, lúc nào; không có email), giữ 12 tháng. Kế hoạch gốc: [2026-12-09-owner-copy-contact.md](../active/2026-12-09-owner-copy-contact.md).
- Cần: RPC Owner chỉ-đọc có phân trang (service_role), hành động Edge trong `owner-control-plane`, tab hoặc khối "Nhật ký chép email" ở màn Owner, bảng vẽ trên canvas Dùng thử sớm được Owner duyệt trước khi viết mã (cổng thiết kế). Không hiển thị email.
- Phân loại rủi ro dự kiến R2 (đọc dữ liệu cá nhân gián tiếp: id tài khoản).
