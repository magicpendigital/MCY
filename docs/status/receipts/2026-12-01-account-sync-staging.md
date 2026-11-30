# Biên nhận: R3 "Lưu vào tài khoản" lên mcy-staging (1/12)

Owner yêu cầu 1/12 ("Áp lên staging"). Kế hoạch: [plans/active/2026-11-30-dong-bo-du-lieu.md](../../../plans/active/2026-11-30-dong-bo-du-lieu.md). Project `mcy-staging` (`mhumbczqrzutdnraafhs`), ACTIVE_HEALTHY, Postgres 17.6.

## Điều kiện trước (chỉ đọc)
- `list_migrations`: chuỗi từ xa khớp các tệp ở máy tới `20261130161223_teacher_portraits`; không có bản nào chỉ có ở xa.
- Chưa có `private.account_sync_choice`, `private.saved_lessons` hay 7 hàm mới.
- Neo của drift guard trong `public.mcy_practice_entries_save` xuất hiện đúng 1 lần; chưa có chữ `account_sync_off`.
- Số đếm trước: `public.checkins` 5, `private.consent_events` 31, `private.practice_entries` 0, `auth.users` 8.

## Áp
- `apply_migration` tên `account_sync`: thành công. Version từ xa **`20261130173337`** (tệp viết là `20261130120000`; đã đổi tên ở máy, `tests/account-sync-rehearsal.cjs` cập nhật theo).

## Đọc lại (catalog)
- Hai bảng: chủ `postgres`, RLS bật, ACL chỉ `postgres`. `anon`, `authenticated`, `service_role`: không quyền nào (kể cả TRUNCATE, REFERENCES, TRIGGER).
- Hàm `public.mcy_account_sync_get/_set`, `mcy_saved_lessons_put/_list`, `mcy_account_data_delete`: `security definer`, `search_path=""`, chủ `postgres`, EXECUTE chỉ `service_role` (anon, authenticated: không).
- Hàm `private.mcy_account_sync_on/_state`: definer, `search_path=""`, không vai nào trong ba vai được EXECUTE.
- `mcy_practice_entries_save`: đã vá (chữ `account_sync_off` 1 lần), neo kiểm đồng ý sức khỏe vẫn 1 lần, quyền giữ nguyên (chỉ `service_role`).
- Thử quyền trong một khối bị hoàn tác (không ghi gì): `anon` gọi `mcy_account_sync_get` → 42501; `authenticated` gọi `mcy_saved_lessons_list` → 42501; `service_role` gọi `mcy_account_sync_get` với id không tồn tại → chạy tới kiểm tài khoản, 42501 `account_required`; `service_role` đọc thẳng `private.saved_lessons` → 42501.
- Số đếm sau: `checkins` 5, `consent_events` 31, `practice_entries` 0, `users` 8, lựa chọn 0, bài đã lưu 0 (không đổi).

## Edge
- `npx supabase functions deploy learner-practice --project-ref mhumbczqrzutdnraafhs --use-api --yes`: thành công.
- `list_edge_functions`: `learner-practice` **v2**, ACTIVE, `verify_jwt: true` (trước là v1). Các function khác không đổi.
- Gọi không kèm token (POST `sync_get`): **401**.

## Tập dượt lại ở máy sau khi đổi tên
- `tests/account-sync-rehearsal.cjs` 6/6 PASS; `tests/learner-practice-handler.test.mjs` 8/8 PASS.
- Lưu ý: chuỗi PGlite không chạy hai migration giáo viên `20261130140259`, `20261130161223` (đã có trên staging trước bản này); chúng không đụng tới bảng hay hàm luyện tập.

## CHƯA CHẠY
- Gọi thật có đăng nhập (một người học bật, lưu bài, đọc ở máy thứ hai, tắt, xóa): cần tài khoản thử và lần ghi dữ liệu thật, chờ Owner.
- Push `origin/main` (Preview chưa có app R3), iPhone iOS 15 thật, Air1 Ultra.
