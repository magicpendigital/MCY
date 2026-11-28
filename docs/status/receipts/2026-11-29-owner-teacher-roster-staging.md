# Biên nhận: danh sách giảng viên cho trang Owner (W2) lên mcy-staging (29/11)

Owner yêu cầu 29/11: "Áp, deploy và push". Kế hoạch: [W2 trang Owner](../../../plans/active/2026-11-28-owner-workspace-w2.md). Skill `mcy-supabase-rollout`.

## Điều kiện trước khi áp (chỉ đọc)

- Dự án `mcy-staging` (`mhumbczqrzutdnraafhs`), `ACTIVE_HEALTHY`.
- Migration trên staging khớp tệp ở máy tới `20261128053426`; không có migration chỉ có trên staging.
- Hàm `public.mcy_owner_teacher_roster` chưa tồn tại; các cột hàm dùng (`workspace_invites`, `role_assignments`, `mcy_content_items`, `teachers`) có đủ.
- Số đếm: 15 trạng thái duyệt, 56 phiên bản, 3 lời mời, 15 phân quyền, 3 hồ sơ giảng viên.

## Áp

- `apply_migration` tên `owner_teacher_roster`: thành công. Version từ xa **`20261128190142`** (tệp viết là `20261128160000`, đã đổi tên ở máy; rehearsal PGlite chạy lại đạt 23/23).

## Đọc lại sau khi áp

| Kiểm | Kết quả |
|---|---|
| Bản ghi migration mới nhất | `20261128190142` |
| `security definer`, `search_path`, chủ | có, `""`, `postgres` |
| EXECUTE anon / authenticated / service_role | không / không / có (ACL `{postgres=X/postgres,service_role=X/postgres}`, không có PUBLIC) |
| Gọi chỉ đọc với tư cách Owner | 4 giảng viên, 0 lời mời trong 30 ngày còn chờ; không có email đầy đủ trong kết quả |
| Trạng thái duyệt / phiên bản / lời mời / phân quyền / hồ sơ GV | 15 / 56 / 3 / 15 / 3 (không đổi) |

## Edge

- `npx supabase functions deploy owner-control-plane --project-ref mhumbczqrzutdnraafhs --use-api --yes`: thành công.
- `list_edge_functions`: `owner-control-plane` version 20, ACTIVE, `verify_jwt: true`.
- Gọi `teacher_roster` không có đăng nhập: 401.
- `supabase/.temp/cli-latest` do CLI sửa đã được hoàn lại.

## Không chạy

- Chưa mở thẻ Giảng viên và mục "Cần Owner xử lý" trên Preview với phiên Owner thật; chưa thử iPhone iOS 15 thật.
- Không ghi dữ liệu nào: không mời, không duyệt, không bật hiển thị thay Owner.
