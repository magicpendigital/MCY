# Biên nhận: áp E2 (giảng viên sửa bài đọc của mình) lên staging — 2026-11-30

Dự án: `mcy-staging` (`mhumbczqrzutdnraafhs`). Owner yêu cầu áp staging cho từng lát (30/11). Kế hoạch: `plans/active/2026-11-29-teacher-editing-reading-units-guidance.md`.

| Việc | Kết quả |
|---|---|
| Điều kiện trước | `list_migrations` bản cuối `20261130015023` (E1); không có migration lạ |
| Migration | `teacher_reading_units` → phiên bản từ xa `20261130021317` (tệp cục bộ đã đổi tên theo phiên bản này): vá drift-guarded `public.mcy_content_save_version` (giảng viên lưu `reading_unit` chỉ khi có `p_item_id`, tức không tạo mới) và thêm `public.mcy_reading_unit_versions(p_actor_id)` |
| Đọc lại hàm | Cả hai `security definer` = true, `search_path=""`; ACL `postgres, service_role`; `anon`/`authenticated` không có EXECUTE, `service_role` có; bản vá kiểm kind có mặt, điều kiện cũ không còn |
| Số đếm nội dung | `mcy_content_items` 59, `mcy_content_versions` 59, trong đó 14 `reading_unit` (không đổi: migration không ghi dữ liệu) |
| Edge | Đã deploy `owner-control-plane` (v23), `teacher-control-plane` (v5) và `teacher-collaboration` (v1, deploy lại cho an toàn, mã không đổi) bằng `supabase functions deploy --use-api`; `list_edge_functions` cả ba ACTIVE |
| PGlite rehearsal | `tests/teacher-reading-units-rehearsal.cjs` 3/3 và `tests/teacher-course-guidance-rehearsal.cjs` 4/4 PASS |
| Kiểm Node/giao diện | `content-workspace-handler` 18, `reading-publication` 17, `content-review-handler` 11 PASS; Playwright teacher/publish 32 PASS (fixture) |
| CHƯA CHẠY | GV1 lưu thật một bản bài đọc qua Edge trên Preview và Owner duyệt/bật bản đó; ghi thật không tự chạy khi chưa có phép của Owner |
