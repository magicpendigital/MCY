# Biên nhận: giới hạn duyệt 20 → 50 lượt/24 giờ lên mcy-staging (1/12)

Owner yêu cầu 1/12 ("Áp staging"). Kế hoạch: [plans/active/2026-12-01-review-limit-50-owner-list.md](../../../plans/active/2026-12-01-review-limit-50-owner-list.md). Project `mcy-staging` (`mhumbczqrzutdnraafhs`).

## Điều kiện trước (chỉ đọc)
- `list_migrations`: chuỗi từ xa khớp các tệp ở máy tới `20261130173337_account_sync`; không có bản nào chỉ có ở xa.
- `private.mcy_content_review_lock(uuid,jsonb,integer,boolean)`: không phải definer (gọi qua các RPC đã duyệt), `search_path=""`, chủ `postgres`, ACL `{postgres=X/postgres}`; chữ `interval '24 hours')>=20 then` xuất hiện đúng 1 lần, chưa có `>=50`.
- Số đếm trước: `private.mcy_content_review_events` 43, `private.mcy_content_items` 59.

## Áp
- `apply_migration` tên `content_review_limit_50`: thành công. Version từ xa **`20261201025248`** (tệp viết là `20261201090000`; đã đổi tên ở máy, rehearsal và PLAN.md cập nhật theo).
- Chỉ một lần vá tại chỗ hằng số 20 → 50 trong hàm; drift guard giữ (hàm đổi khác thì migration từ chối).

## Đọc lại (catalog)
- Hàm: `search_path=""`, chủ `postgres`, ACL không đổi `{postgres=X/postgres}`; `anon`, `authenticated`, `service_role`, `public` đều không có EXECUTE (như trước).
- Thân hàm có `>=50`, không còn `>=20`, vẫn có mã `content_review_limit_reached`.
- Số đếm sau: `mcy_content_review_events` 43, `mcy_content_items` 59 (không đổi).

## Chưa chạy
- Chưa gọi `review_content` thật từ phiên Owner để thấy lượt thứ 21 đi qua: việc đó ghi bản duyệt thật thay Owner nên để Owner tự duyệt trên Preview.
- Edge không đổi (không deploy); app trên Preview cần bản `main` có thông báo mới (chưa push).

## Tập dượt ở máy
- `tests/content-review-limit-rehearsal.cjs` 4/4 PASS sau khi đổi tên.
