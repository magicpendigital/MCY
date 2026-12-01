# Biên nhận: hồ sơ giảng viên "lưu là gửi" (B5) lên mcy-staging (1/12)

Owner yêu cầu 1/12 ("Áp, deploy và push"). Kế hoạch: [plans/active/2026-12-01-teacher-profile-save-is-send.md](../../../plans/active/2026-12-01-teacher-profile-save-is-send.md). Project `mcy-staging` (`mhumbczqrzutdnraafhs`). Chỉ đọc số đếm, cờ và catalog; không đọc nội dung hồ sơ, không ghi email hay tên thật.

## Điều kiện trước (chỉ đọc)
- `list_migrations`: 52 bản, bản cuối `20261201044104`; không có bản nào chỉ có ở xa. Ba tệp cũ chỉ có ở máy (`20261003031137`, `20261005004000`, `20261009181735`) vẫn không áp, như các biên nhận trước; không gộp.
- `public.mcy_teacher_profile_save_send` và `public.mcy_teacher_profile_status` chưa có.
- Kiểm trôi `public.mcy_teacher_profile_submit`: đoạn giới hạn 10 bản/24 giờ xuất hiện đúng 1 lần; có `profile_limit_reached`, `profile_unchanged`; `private.mcy_teacher_profile_valid` có.
- Số đếm: nháp 2, bản hồ sơ 2, sự kiện `teacher.profile.submitted` 2, ảnh chân dung 2, chứng chỉ 2, giảng viên 3. Nháp đủ điều kiện chuyển thành bản chờ duyệt: **0** (hai nháp đủ ô đều đã có bản gửi trước đó).

## Áp
- `apply_migration` tên `teacher_profile_save_send`: thành công. Version từ xa **`20261201095044`** (tệp viết là `20261201090000`; đã đổi tên ở máy, `tests/teacher-profile-save-send-rehearsal.cjs` và kế hoạch cập nhật theo).

## Đọc lại (catalog)
- Hai hàm mới: `security definer`, `search_path=""`, chủ `postgres`; EXECUTE: `anon` không, `authenticated` không, `service_role` có; ACL `{postgres=X, service_role=X}` (không có `PUBLIC`).
- Ledger: bản cuối `20261201095044` = `teacher_profile_save_send`.
- Số đếm sau: nháp 2, bản hồ sơ 2, sự kiện nộp 2, ảnh 2, chứng chỉ 2 (không đổi; bước chuyển nháp cũ không tạo bản nào).
- Gọi chỉ đọc `mcy_teacher_profile_status` với tư cách Owner cho 3 giảng viên đang hoạt động: chạy được. Một GV hồ sơ **chờ duyệt** (bản 1, ảnh đã duyệt, 1 chứng chỉ đã nhận); một GV hồ sơ **đã duyệt**, nhãn ✓ bật; một GV chưa có hồ sơ. Cả ba: tên GV đang bật, **0 khóa đang hiện**, nên trang GV chưa hiện cho học viên.

## Edge
- `npx supabase functions deploy owner-control-plane --project-ref mhumbczqrzutdnraafhs --use-api --yes`: thành công.
- `list_edge_functions`: `owner-control-plane` **v27** (trước là v26), ACTIVE, `verify_jwt: true`.
- Gọi không đăng nhập `POST /functions/v1/owner-control-plane` (`profile_status`): **401**.
- CLI sửa `supabase/.temp/cli-latest`: đã khôi phục.

## Tập dượt lại ở máy sau khi đổi tên
- `tests/teacher-profile-save-send-rehearsal.cjs` 5/5 PASS.

## CHƯA CHẠY
- Lưu thật bằng tài khoản giảng viên (lưu đủ ô → đến Owner; quá 10 bản/ngày; sửa lại sau khi Owner yêu cầu sửa): chờ GV1 hoặc Owner thử trên Preview.
- Owner duyệt hồ sơ đang chờ và bật một khóa của GV: việc của Owner.
- iPhone iOS 15 thật, máy tính bảng của GV1, Air1 Ultra.
