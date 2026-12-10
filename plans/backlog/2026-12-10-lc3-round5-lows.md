# LC3 vòng 5: hai mục thấp (R3 độc lập, 10/12/2026)

Trạng thái: backlog, không chặn việc áp staging. Bối cảnh: [kế hoạch LC3](../active/2026-12-05-lc3-teacher-deletion-request.md).

1. **Quét toàn bảng nhật ký khi dọn L4.** Lệnh dọn `metadata ->> 'teacher_id'` không có chỉ mục, nên quét cả `private.audit_events` trong lúc execute đang giữ khóa tài khoản và các khóa giảng viên. Ổn ở quy mô staging; khi nhật ký lớn, cân nhắc chỉ mục biểu thức hoặc lọc theo `object_table` trước. Đo thời gian thật sau khi áp.
2. **Giảng viên tự giữ mình bị chặn.** Giữa lúc duyệt và thực thi, giảng viên vẫn còn vai hoạt động và gửi thêm đề xuất lớp (tối đa 10 đang chờ); mỗi đề xuất làm execute trả `blockers_remain`. Owner luôn kết thúc được bằng cách từ chối đề xuất hoặc từ chối yêu cầu xóa. Chỉ ghi nhận; có thể cân nhắc chặn đề xuất mới khi có yêu cầu xóa đã duyệt.
