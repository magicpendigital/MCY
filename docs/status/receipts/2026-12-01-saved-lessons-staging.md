# Biên nhận: bài đã lưu theo tài khoản lên mcy-staging (1/12)

Owner yêu cầu 1/12 ("Áp staging rồi push"). Kế hoạch: [plans/active/2026-12-01-bai-da-luu-tai-khoan.md](../../../plans/active/2026-12-01-bai-da-luu-tai-khoan.md). Project `mcy-staging` (`mhumbczqrzutdnraafhs`). Chỉ đọc số đếm và catalog, không đọc nội dung dòng.

## Điều kiện trước (chỉ đọc)
- `list_migrations`: chuỗi từ xa khớp các tệp ở máy tới `20261201025248_content_review_limit_50`; không có bản nào chỉ có ở xa.
- Lựa chọn "Lưu vào tài khoản" 2 (0 tắt), bài đã lưu 7, nhật ký buổi 0, check-in 5.
- Đoạn kiểm `account_sync_off` trong `public.mcy_practice_entries_save` xuất hiện đúng 1 lần; kiểm đồng ý sức khỏe có mặt.
- Tập dượt PGlite trên `main` đã gộp: 4/4 PASS.

## Áp
- `apply_migration` tên `saved_lessons_by_account`: thành công. Version từ xa **`20261201044104`** (tệp viết là `20261201090000`; đã đổi tên ở máy, `tests/saved-by-account-rehearsal.cjs` cập nhật theo).

## Đọc lại (catalog)
- `private.mcy_account_sync_on(uuid)`: definer, `search_path=""`, chủ `postgres`; `anon`, `authenticated`, `service_role` không được EXECUTE.
- `public.mcy_account_sync_set`, `mcy_practice_entries_save`, `mcy_saved_lessons_put`, `mcy_saved_lessons_list`: definer, `search_path=""`, chủ `postgres`; EXECUTE chỉ `service_role`.
- `mcy_practice_entries_save`: không còn chữ `account_sync_off`, kiểm đồng ý sức khỏe vẫn còn.
- Bảng `private.account_sync_choice`, `saved_lessons`, `practice_entries`: RLS bật; `anon`, `authenticated`, `service_role` không có quyền nào (SELECT, INSERT, UPDATE, DELETE, TRUNCATE); `PUBLIC` không SELECT.
- Số đếm sau: lựa chọn **0** (Q6, đã xóa 2 lựa chọn thử), bài đã lưu 7, nhật ký buổi 0, check-in 5 (không đổi).

## Edge
- Không deploy lại: `supabase/functions` không đổi. `learner-practice` v2 giữ nguyên; `sync_set` giờ nhận lỗi 22023 `account_sync_retired` (400), app mới không gọi nữa.

## Tập dượt lại ở máy sau khi đổi tên
- `tests/saved-by-account-rehearsal.cjs` 4/4 PASS.

## CHƯA CHẠY
- Gọi thật có đăng nhập ở hai trình duyệt (khách lưu → đăng nhập gộp, lưu ở máy A thấy ở máy B, đủ 60 bài): chờ Owner thử trên Preview.
- iPhone iOS 15 thật, Air1 Ultra.
