# Biên nhận: B4 ảnh chân dung giảng viên lên `mcy-staging` (30/11/2026)

Owner yêu cầu 30/11: "Áp, deploy và push". Kế hoạch: [đợt B](../../../plans/active/2026-11-29-teacher-profile-wave-b.md). Skill `mcy-supabase-rollout`.

## Điều kiện trước (chỉ đọc)

- Project `mcy-staging` (`mhumbczqrzutdnraafhs`), `ACTIVE_HEALTHY`, Postgres 17.
- `list_migrations` khớp các tệp ở máy tới `20261130140259_teacher_public_pages`; không có migration chỉ có trên staging.
- Chưa có bảng `private.mcy_teacher_portraits`, chưa có hàm nào tên chứa `portrait`, chưa có kho `teacher-public`.
- Kho `teacher-private` riêng tư, nhận `image/jpeg`; `mcy_teacher_public_json` đúng bản B3 (chưa có `portrait`).
- Số đếm: hồ sơ GV 0, chứng chỉ 0, tệp trong `teacher-private` 0, `ai_configurations` 1.

## Áp và đọc lại

| Mục | Kết quả |
|---|---|
| `apply_migration teacher_portraits` | thành công, version `20261130161223` |
| Kho `teacher-public` | công khai, giới hạn 1 MB, chỉ `image/jpeg`; không có policy nào trên `storage.objects` nhắc tới kho giảng viên, nên chỉ service role ghi được |
| Kho `teacher-private` | không đổi (riêng tư) |
| Bảng `private.mcy_teacher_portraits` | chủ `postgres`, RLS bật, 0 dòng; `anon`, `authenticated`, `service_role` không có quyền nào (kể cả `TRUNCATE`), `PUBLIC` không có quyền |
| Trigger | `mcy_teacher_portraits_guard`, `mcy_teacher_portraits_queue_file` |
| 12 RPC `public.mcy_*portrait*` | `security definer`, `search_path=""`, chủ `postgres`; EXECUTE chỉ `service_role` (không `anon`, không `authenticated`) |
| Hàm `private` (6 hàm mới + `mcy_teacher_public_json`) | `search_path=""`; không vai nào có EXECUTE |
| `mcy_teacher_public_json` | có khóa `portrait` (thay đúng bản B3 nhờ chặn lệch) |
| Gọi `mcy_owner_teacher_portraits_pending` với tư cách Owner (chỉ đọc) | `{"items":[],"unpublished":[]}`, không ghi nhật ký |
| Số đếm sau | hồ sơ GV 0, chứng chỉ 0, tệp riêng 0, tệp công khai 0, `ai_configurations` 1, `checkins` 5 (lần đếm trước dùng số ước lượng nên không so được; migration không đụng bảng này) |

Tệp ở máy đổi tên thành `supabase/migrations/20261130161223_teacher_portraits.sql`; rehearsal PGlite chạy lại: ảnh 5/5, trang GV 5/5, chứng chỉ 4/4.

## Edge

- `npx supabase functions deploy owner-control-plane --project-ref mhumbczqrzutdnraafhs --use-api --yes` từ `main` cục bộ (sạch, cùng mã Edge với nhánh): thành công.
- `list_edge_functions`: `owner-control-plane` version 26, ACTIVE, `verify_jwt: true`. Không deploy hàm khác.
- Gọi không đăng nhập: 401.
- `supabase/.temp/cli-latest` bị CLI đổi, đã trả lại.

## Chưa chạy

- Chưa tải ảnh, duyệt hay chép ảnh thật nào (cần phiên GV1 và Owner thật trên Preview).
- Chưa kiểm CSP của trang staff với ảnh xem qua link 5 phút.
- iPhone iOS 15 thật: CHƯA CHẠY.
- Play Data safety chưa cập nhật cho ảnh giảng viên công khai.
