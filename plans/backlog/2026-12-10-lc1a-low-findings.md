# LC1a: phát hiện mức thấp từ rà soát R3 (10/12), để vá bằng migration sau

Nguồn: rà soát R3 độc lập của `20261210105531_lc1a_notifications.sql` (đã áp staging 10/12, công tắc TẮT, 0 dòng dữ liệu). Không chặn việc bật; xử lý trước khi bật `in_app_enabled` cho người thật.

1. **`teach.changed_by_owner` cần một dòng audit trước đó.** Lớp được tạo thẳng cho giảng viên (đúng điều LC2 "mở đề xuất" làm) thì giảng viên đó không nhận mục "được giao lớp". Cách vá: coi dòng audit đầu tiên (`create`) có `teacher_id` = tôi là "assigned".
2. **`class.pt_left` không bị hủy khi Owner tăng `paid_sessions`.** Mục cũ còn "chưa đọc" dù không còn đúng. Cách vá: thêm điều kiện hủy khi số buổi còn lại lệch với `payload.remaining`.
3. **`mcy_notify_purge_expired` thiếu `for update skip locked`.** Có thể gặp 40P01 → 503 khi chạy cùng lúc người đọc. Chưa có gì gọi nó; sửa khi LC1b chọn bộ hẹn giờ.
**2/1/2027:** mục 1–3 đã vá trong `supabase/migrations/20270102090000_lc1a_low_findings.sql` (diễn tập 27/27, **chưa áp staging**). Mục 4–5 giữ nguyên.

4. Ghi chú thiết kế: các mục trong một lần đọc lưu theo thứ tự ưu tiên nên nhắc lịch có thể nằm trên thay đổi giao dịch (test ghi nhận là chủ ý).
5. `mcy_live_audit` và các RPC cấp/sửa/thu hồi quyền chưa có drift guard md5 (không nằm trong phần mà LC1a đọc).
