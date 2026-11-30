# Biên nhận: trang giảng viên cho học viên (đợt B, lát B3) lên mcy-staging (30/11)

Owner yêu cầu 30/11: "Đồng ý Áp migration, deploy Edge và push." Kế hoạch: [đợt B](../../../plans/active/2026-11-29-teacher-profile-wave-b.md). Skill `mcy-supabase-rollout`.

## Điều kiện trước khi áp (chỉ đọc)

- Dự án `mcy-staging` (`mhumbczqrzutdnraafhs`), `ACTIVE_HEALTHY`.
- Staging có 6 migration ngày 30/11 do việc khác áp (tới `20261130065700` course_expert_review). Đã gộp `main` vào nhánh; sau đó migration trên staging khớp tệp ở máy, không có migration chỉ có trên staging.
- Hàm `public.mcy_content_snapshot` trên staging đã có biểu thức "chuyên gia đã thẩm định" (`private.mcy_content_expert_review`). Migration B3 được sửa để giữ nguyên biểu thức này, và chốt chặn lệch (drift guard) đòi cả chuỗi `author_label` lẫn biểu thức đó xuất hiện đúng một lần.
- Chưa có bảng `private.mcy_teacher_public_refs`, chưa có hàm mới nào.
- Số đếm: 32 trạng thái duyệt, 59 phiên bản nội dung, 0 phiên bản hồ sơ GV, 0 chứng chỉ, 3 giảng viên.

## Áp

- `apply_migration` tên `teacher_public_pages`: thành công. Version từ xa **`20261130140259`** (tệp viết là `20261129190000`, rồi `20261130120000` khi xếp sau chuỗi 30/11; đã đổi tên ở máy).
- Nội dung đã áp trùng với tệp ở máy (MD5 `d77eb5d002a6593d281d513fc845b65c`).
- Rehearsal PGlite với chuỗi giống staging (thêm 6 migration 30/11): 5/5 đạt, có thêm test cờ "đã thẩm định" vẫn ra snapshot.

## Đọc lại sau khi áp

| Kiểm | Kết quả |
|---|---|
| Bản ghi migration mới nhất | `20261130140259 teacher_public_pages` |
| Bảng `private.mcy_teacher_public_refs` | chủ `postgres`, RLS bật, ACL chỉ `postgres`; anon, authenticated, service_role không có quyền nào (kể cả TRUNCATE); 0 dòng |
| `public.mcy_content_snapshot`, `public.mcy_teacher_snapshot_refresh` | `security definer`, `search_path=""`, chủ `postgres`; EXECUTE anon / authenticated / service_role = không / không / có |
| 4 hàm phụ trong `private` (`mcy_teacher_public_page`, `_ref`, `_json`, `mcy_content_snapshot_build`) | không phải definer, `search_path=""`, không vai nào được EXECUTE |
| Gọi `mcy_content_snapshot` với tư cách Owner | chạy được: 2 mục, 0 trang GV (chưa có hồ sơ được duyệt), cờ `guidance.reviewed` còn ở khóa có hướng dẫn, không ghi tham chiếu nào |
| Trạng thái duyệt / phiên bản / phiên bản hồ sơ / chứng chỉ / giảng viên | 32 / 59 / 0 / 0 / 3 (không đổi) |

## Edge

- `npx supabase functions deploy owner-control-plane --project-ref mhumbczqrzutdnraafhs --use-api --yes`: thành công.
- `list_edge_functions`: `owner-control-plane` version 25, ACTIVE, `verify_jwt: true`. Chỉ hàm này dùng mã đã đổi (`contentPublication`, `teacherProfile`, `teacherCertificates`); không deploy hàm khác.
- Gọi không có đăng nhập: 401.
- CLI sửa `supabase/.temp/cli-latest`, đã trả lại.

## Không chạy

- Tệp `manifest.json` công khai chưa được ghi lại: lần ghi tiếp theo xảy ra khi Owner duyệt hồ sơ, bật/tắt nội dung hoặc đổi chứng chỉ. Hiện chưa có hồ sơ GV nào được duyệt nên app chưa có trang giảng viên nào.
- Chưa thử với phiên GV1/Owner thật trên Preview; chưa thử iPhone iOS 15 thật.
