# LC3d R3 — kết quả rà soát độc lập (12/12/2026): OK TO APPLY

Hai migration `20261212090000_lc3d_owner_teacher_content_list.sql` và `20261212090100_lc3d_transfer_reading_units_and_byline_flag.sql` chưa áp staging. Không có lỗi High. Việc phải làm khi áp / khi code giao diện:

## Medium
- **M1 (khi áp):** sau khi áp A, B và deploy Edge `owner-control-plane`, manifest học viên vẫn giữ nhãn cũ tới lần republish kế tiếp (`byline()` chỉ chạy lúc `syncContentSnapshot`). Cần Owner yêu cầu thêm: chạy `sync_content_snapshot`, rồi đọc lại manifest. Báo Owner trước: các mục đã chuyển giảng viên → MCY trên staging sẽ đổi từ "Lựa chọn của biên tập · MCY biên soạn" sang "Giảng viên MCY". Đọc lại md5 thân hàm trên staging trước khi áp (guard dừng an toàn nếu lệch). Vai giảng viên hết hạn theo `ends_at` không tự kích hoạt republish (có từ trước).
- **M2 (khi code giao diện L4):** (a) bộ lọc "Đang hiện / Đã ẩn" không được chạy theo từng trang 20 dòng: lọc trên toàn bộ trang đã tải hoặc thêm lọc phía server; (b) một bài nằm trong hai khóa của cùng giảng viên hiện hai lần, nên phải khử trùng id trước khi gửi chuyển (nếu không `mcy_content_transfer_owner` từ chối cả lô `invalid_transfer`).

## Low
- L1 con trỏ trang đọc lại tiêu đề hiện tại: nếu giảng viên đổi tên giữa hai lần lật, có thể bỏ sót/lặp dòng. Sửa: sắp theo `(rank, item_id)` hoặc đưa tiêu đề vào con trỏ.
- L2 định nghĩa "ngừng" (`mcy_content_teacher_ended`) không xét ban/`deleted_at`/email chưa xác nhận; Owner kiêm giảng viên có cờ false.
- L3 `occurred_at = now()` + tie-break uuid ngẫu nhiên: hai lần chuyển đua nhau cùng mục có thể chọn sai "mới nhất" (chỉ Owner thao tác).
- L4 `create index if not exists` im lặng chấp nhận chỉ mục cùng tên khác định nghĩa; nên thêm `to_regclass` vào guard.
- L5 giao diện staff vẫn ghi "MCY biên soạn" cho mục chuyển giảng viên → MCY (ContentHubPanel:400, BulkReviewPanel:70, BulkVisibilityPanel:119).
- L6 bài đọc chuyển về MCY nhập lại (import) được.
- L7 md5 phụ thuộc phiên bản Postgres của staging.

## Owner đã/cần chốt
- MCY → giảng viên → MCY nhận cờ "Giảng viên MCY" (đúng chữ Q3a). Ví dụ các bài MCY giao cho giảng viên đầu tiên 29/11 rồi chuyển về sẽ đổi nhãn. Cần Owner xác nhận.
- Khi tắt hiện tên giảng viên, mục có cờ không có byline (học viên vốn đã ẩn mọi byline khi tắt).
