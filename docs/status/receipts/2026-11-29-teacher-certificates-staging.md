# Biên nhận: chứng chỉ yoga (đợt B, lát B2) lên mcy-staging (29/11)

Owner yêu cầu 29/11: "Áp, deploy, push B2". Kế hoạch: [đợt B](../../../plans/active/2026-11-29-teacher-profile-wave-b.md). Skill `mcy-supabase-rollout`.

## Điều kiện trước khi áp (chỉ đọc)

- Dự án `mcy-staging` (`mhumbczqrzutdnraafhs`), `ACTIVE_HEALTHY`.
- Migration trên staging khớp tệp ở máy tới `20261129153729` (chuyển bài đọc cho GV1); không có migration chỉ có trên staging.
- Chưa có kho `teacher-private`, chưa có bảng `private.mcy_teacher_certificates` / `private.mcy_storage_cleanup`, chưa có hàm chứng chỉ nào.
- Số đếm: 15 dòng nhật ký kiểm toán, 0 phiên bản hồ sơ GV, 5 check-in.

## Áp

- `apply_migration` tên `teacher_certificates`: thành công. Version từ xa **`20261129161719`** (tệp viết là `20261129170000`, đã đổi tên ở máy).
- Nội dung đã áp trùng từng byte với tệp ở máy (MD5 `0a66d70b77f9f495fb4a3e3a02657dad`, 23216 byte).
- Rehearsal PGlite với chuỗi giống staging (thêm `20261129153729`): 4/4 đạt.

## Đọc lại sau khi áp

| Kiểm | Kết quả |
|---|---|
| Bản ghi migration mới nhất | `20261129161719 teacher_certificates` |
| Kho `teacher-private` | riêng tư (`public = false`), 10 MB, chỉ `image/jpeg`, `image/png`, `application/pdf`; không có chính sách `storage.objects` nào nhắc tới kho này |
| 2 bảng `private.mcy_teacher_certificates`, `private.mcy_storage_cleanup` | chủ `postgres`, RLS bật; anon, authenticated, service_role không có quyền nào (kể cả TRUNCATE) |
| 10 RPC `public.mcy_teacher_certificate*`, `mcy_owner_teacher_certificate*`, `mcy_owner_storage_cleanup_claim`, `mcy_storage_cleanup_done` | `security definer`, `search_path=""`, chủ `postgres`; EXECUTE anon / authenticated / service_role = không / không / có |
| 6 hàm phụ trong `private` | `search_path=""`, không vai nào được EXECUTE; chỉ hàm trigger xếp hàng xóa tệp là `security definer` |
| Trigger `mcy_teacher_certificates_guard`, `mcy_teacher_certificates_queue_file` | có |
| Gọi chỉ đọc với tư cách Owner (`mcy_owner_teacher_certificates_pending`, `mcy_owner_storage_cleanup_claim`) | `{"items":[]}`, `{"paths":[]}` |
| Nhật ký / phiên bản hồ sơ / check-in / chứng chỉ / hàng đợi xóa | 15 / 0 / 5 / 0 / 0 (không đổi) |

## Edge

- `npx supabase functions deploy owner-control-plane --project-ref mhumbczqrzutdnraafhs --use-api --yes`: thành công.
- `list_edge_functions`: `owner-control-plane` version 22, ACTIVE, `verify_jwt: true`.
- Gọi `owner_certificates_pending` không có đăng nhập: 401.
- CLI không sửa tệp nào trong repo.

## Không chạy

- Chưa tải tệp thật vào kho; chưa mở "Chứng chỉ yoga" với phiên GV1 thật, chưa mở mục "Chứng chỉ" với phiên Owner thật trên Preview; chưa thử iPhone iOS 15 thật.
- Không ghi dữ liệu nào: không tạo chứng chỉ, không nhận hay từ chối thay Owner.
