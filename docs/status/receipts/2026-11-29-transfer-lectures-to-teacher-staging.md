# Biên nhận: chuyển bài giảng MCY sang giảng viên GV1 trên mcy-staging (29/11)

Owner yêu cầu 29/11: chuyển tất cả bài giảng hệ thống đã tạo ở giai đoạn trước sang tài khoản giảng viên GV1 (email không ghi vào repo công khai); từ nay GV1 phụ trách và biên soạn, Owner duyệt và tạo bài mới. Owner chọn: chuyển trước, Owner tự duyệt sau; phạm vi 38 bài video + 3 khóa (14 bài đọc ở lại MCY). Kế hoạch: [plans/active/2026-11-29-transfer-lectures-to-teacher.md](../../../plans/active/2026-11-29-transfer-lectures-to-teacher.md). Skill `mcy-supabase-rollout`.

## Điều kiện trước khi áp (chỉ đọc)

- Dự án `mcy-staging` (`mhumbczqrzutdnraafhs`), `ACTIVE_HEALTHY`; migration trên staging khớp tệp ở máy tới `20261128190142`, không có migration chỉ có trên staging.
- Hàm `public.mcy_content_transfer_to_teacher` chưa tồn tại.
- GV1: email đã xác minh, hồ sơ hoạt động có tên hiển thị, vai `teacher` còn hiệu lực, không phải Owner.
- Số đếm: 56 mục, 56 phiên bản, 16 trạng thái duyệt (12 đã duyệt), 2 công tắc hiển thị, 56 sự kiện nội dung, 41 lời mời góp ý đang mở (đều cho GV1), 41 mục MCY là video/khóa.
- Trước khi chuyển: 38 bài video MCY đều CHỜ DUYỆT; khóa 1 đã duyệt, 2 chờ; bài đọc 11 đã duyệt, 3 chờ.

## Áp

- Rehearsal PGlite `tests/content-transfer-rehearsal.cjs`: 6/6 đạt (giữ phiên bản, quyết định duyệt và hiển thị; đóng lời mời; nhật ký; chỉ Owner; từ chối bài đọc, tác giả khác, giảng viên không hoạt động; lặp lại không trùng; drift guard).
- `apply_migration` tên `transfer_content_to_teacher`: thành công. Version từ xa **`20261129152639`** (tệp ở máy đã đổi tên).

## Đọc lại sau khi áp

| Kiểm | Kết quả |
|---|---|
| `security definer`, `search_path`, chủ | có, `""`, `postgres` |
| EXECUTE anon / authenticated / service_role | không / không / có (ACL `{postgres=X/postgres,service_role=X/postgres}`, không PUBLIC) |
| CHECK `mcy_content_events_kind_check` | thêm `transfer` |
| Số đếm ngay sau áp | 56 / 56 / 16 / 2 / 56 (không đổi) |

## Chuyển

- Gọi một lần `mcy_content_transfer_to_teacher` bằng connector SQL của staging, thay mặt tài khoản Owner đang hoạt động (người đã mời góp ý hôm 28–29/11), theo yêu cầu bằng lời của Owner. Danh sách = mọi mục MCY loại video/khóa. Kết quả: `moved 41`, `already_theirs 0`, `shares_closed 41`.

| Kiểm sau chuyển | Kết quả |
|---|---|
| Mục của GV1 | 39 video (38 + 1 nháp cũ của GV1) và 3 khóa; 14 bài đọc vẫn MCY |
| Mục / phiên bản / trạng thái duyệt / đã duyệt / công tắc hiển thị | 56 / 56 / 16 / 12 / 2 (không đổi) |
| Quyết định duyệt theo mục | Khóa 1 đã duyệt + 2 chờ; 39 video chờ duyệt (như trước); không ghi bản duyệt nào |
| Sự kiện `transfer` | 41 (mỗi mục một dòng, có tác giả cũ và mã băm) |
| Lời mời góp ý đang mở | 0 (đóng 41, có 41 dòng nhật ký) |
| `mcy_content_list` với tư cách GV1 | 42 mục (39 video + 3 khóa) |

## Hoàn tác

Mỗi dòng `transfer` ghi `from` (tác giả cũ: `mcy`, không `author_id`). Quay lại bằng SQL của Owner/quản trị: `update private.mcy_content_items set author_kind = 'mcy', author_id = null where item_id in (select item_id from private.mcy_content_events where kind = 'transfer')`. Lời mời góp ý đã đóng không tự mở lại.

## Không chạy

- Chưa đăng nhập thật GV1 và Owner trên Preview để xem sau khi chuyển; chưa chụp lại ảnh công khai (nhãn tác giả trên app chỉ đổi khi Owner chụp lại ảnh); không duyệt, không bật hiển thị thay Owner.
- GV1 lưu bản mới của khóa nạp từ MCY phải bỏ mục `guidance` (quy tắc S1) nếu không máy chủ từ chối `course_lessons_not_own`.

## Bổ sung: 14 bài đọc (Owner 29/11, "Chuyển tiếp 14 bài học")

- Migration vá `20261129153729_transfer_reading_units.sql` (drift guard, `CREATE OR REPLACE` giữ ACL): bài đọc được phép chuyển. Rehearsal PGlite 8/8 đạt. Áp lên staging bằng `apply_migration`, version từ xa `20261129153729`; đọc lại: `security definer`, `search_path` rỗng, EXECUTE chỉ `service_role`, hàm có `reading_unit`. (Trước đó một phiên khác đã áp `20261129153526 teacher_profiles`; không đụng.)
- Gọi một lần cùng cách như trên: `moved 14`, `shares_closed 0`. Kết quả: 56 mục, 56 phiên bản, 16 trạng thái duyệt (12 đã duyệt), 2 công tắc hiển thị, 21 sự kiện duyệt (không đổi); sự kiện `transfer` tổng 55; bài đọc 11 đã duyệt + 3 chờ giữ nguyên.
- Hệ quả: giao diện giảng viên chỉ liệt kê bài video và khóa, và máy chủ từ chối giảng viên lưu bài đọc (`content_kind_not_allowed`), nên GV1 là tác giả trong dữ liệu nhưng chưa sửa được bài đọc; Owner cũng không còn nạp lại bài đọc đó (`teacher_content_is_reviewed_not_edited`). Cho GV1 soạn bài đọc cần một quyết định và một lát riêng.
- Duyệt: Owner yêu cầu duyệt tất cả bài học và khóa; không thực hiện (xem báo cáo): chưa có bản duyệt nào được ghi.
