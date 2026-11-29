# Biên nhận: hồ sơ giảng viên (đợt B, lát B1) lên mcy-staging (29/11)

Owner yêu cầu 29/11: "Đồng ý áp migration B1, deploy Edge và push lên main". Kế hoạch: [đợt B](../../../plans/active/2026-11-29-teacher-profile-wave-b.md). Skill `mcy-supabase-rollout`.

## Điều kiện trước khi áp (chỉ đọc)

- Dự án `mcy-staging` (`mhumbczqrzutdnraafhs`), `ACTIVE_HEALTHY`.
- Migration trên staging khớp tệp ở máy tới `20261129152639` (chuyển bài cho GV1, đã có ở `main`); không có migration chỉ có trên staging.
- Chưa có bảng `private.mcy_teacher_profile_*` và chưa có hàm hồ sơ nào.
- Số đếm: 3 hồ sơ giảng viên (`public.teachers`), 15 dòng nhật ký kiểm toán, 56 phiên bản nội dung.
- Rehearsal PGlite với chuỗi gồm cả `20261129152639`: 6/6 đạt.

## Áp

- `apply_migration` tên `teacher_profiles`: thành công. Version từ xa **`20261129153526`** (tệp viết là `20261129120000`, đã đổi tên ở máy; rehearsal chạy lại 6/6 đạt).

## Đọc lại sau khi áp

| Kiểm | Kết quả |
|---|---|
| Bản ghi migration mới nhất | `20261129153526 teacher_profiles` |
| 3 bảng `private.mcy_teacher_profile_drafts/_versions/_internal` | chủ `postgres`, RLS bật; anon, authenticated, service_role không có quyền nào (kể cả TRUNCATE) |
| 7 RPC `public.mcy_teacher_profile_*`, `mcy_owner_teacher_profile_*`, `mcy_owner_teacher_internal_save` | `security definer`, `search_path=""`, chủ `postgres`; EXECUTE anon / authenticated / service_role = không / không / có; không có PUBLIC |
| 6 hàm phụ trong `private` | không `security definer`, `search_path=""`, không vai nào được EXECUTE |
| Trigger `mcy_teacher_profile_versions_guard` | có, bật |
| Gọi chỉ đọc với tư cách Owner (`mcy_owner_teacher_profiles_pending`) | `{"items":[]}` |
| Hồ sơ GV / nhật ký / phiên bản nội dung | 3 / 15 / 56 (không đổi) |

## Edge

- `npx supabase functions deploy owner-control-plane --project-ref mhumbczqrzutdnraafhs --use-api --yes`: thành công.
- `list_edge_functions`: `owner-control-plane` version 21, ACTIVE, `verify_jwt: true`.
- Gọi `profile_read` không có đăng nhập: 401.
- `supabase/.temp/cli-latest` do CLI sửa đã được hoàn lại.

## Không chạy

- Chưa mở "Hồ sơ của tôi" với phiên GV1 thật, chưa mở hồ sơ ở thẻ Giảng viên với phiên Owner thật trên Preview; chưa thử iPhone iOS 15 thật.
- Không ghi dữ liệu nào: không lưu hồ sơ, không gửi, không duyệt thay Owner hay GV1.
