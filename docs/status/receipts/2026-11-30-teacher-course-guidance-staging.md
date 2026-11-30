# Biên nhận: áp E1 (giảng viên tự viết lợi ích / lưu ý của khóa) lên staging — 2026-11-30

Dự án: `mcy-staging` (`mhumbczqrzutdnraafhs`). Owner yêu cầu áp staging cho từng lát (30/11). Kế hoạch: `plans/active/2026-11-29-teacher-editing-reading-units-guidance.md`.

| Việc | Kết quả |
|---|---|
| Điều kiện trước | `list_migrations` khớp chuỗi cục bộ, bản cuối `20261129161719`; không có migration lạ |
| Migration | `teacher_course_guidance` → phiên bản từ xa `20261130015023` (tệp cục bộ đã đổi tên theo phiên bản này); một bản vá drift-guarded của `public.mcy_content_save_version`, không đổi quyền |
| Đọc lại hàm | `security definer` = true; `search_path=""`; ACL `postgres, service_role`; `anon`/`authenticated` không có EXECUTE; `service_role` có; đoạn "S1/E1" có mặt, điều kiện cấm `guidance` cũ không còn |
| Số đếm nội dung | `mcy_content_items` 59, `mcy_content_versions` 59 (không đổi vì chỉ vá hàm) |
| Edge | Không đổi mã Edge ở lát này (hợp đồng đã cho phép `guidance`); không cần deploy |
| PGlite rehearsal | `tests/teacher-course-guidance-rehearsal.cjs` 4/4 PASS trước khi áp |
| Giao diện | `tests/teacher-content.spec.ts` + `teacher-workspace-wave-a.spec.ts` 27/27 PASS (fixture) |
| CHƯA CHẠY | GV1 lưu thật một khóa có lợi ích/lưu ý qua Edge trên Preview (cần Owner/GV1 thử; thăm dò ghi thật không tự chạy) |
