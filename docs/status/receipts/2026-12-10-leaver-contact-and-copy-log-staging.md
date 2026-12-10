# Biên nhận: áp staging 10/12/2026 — email người đã rời + nhật ký "Chép email"

Môi trường: `mcy-staging` (`mhumbczqrzutdnraafhs`). Owner yêu cầu 10/12 ("Áp và deploy"). Commit gốc trước áp: `488b810` (nhánh `main` cục bộ). Không `db push`.

## Điều kiện trước (chỉ đọc)
- `list_migrations` khớp các tệp ở máy đến `20261209015848`, không có gì chỉ có ở xa.
- Hàm `public.mcy_owner_contact_copy_log` chưa tồn tại. Thân hàm `private.mcy_program_member_json`: md5 `475c4f5b…` (khớp bản đã áp), chủ `postgres`, không security definer, `search_path` rỗng. Hàm `private.mcy_live_require_owner`: md5 `2de48e46…` khớp chốt chặn.
- Số đếm trước: thành viên 1, chương trình 1, góp ý 0, dòng nhật ký chép 1 (Owner đã thử trên staging sau 9/12).

## Đã áp (apply_migration, nguyên văn, không đổi chữ)
| Version từ xa | Tên | Nội dung |
|---|---|---|
| `20261210014754` | `early_access_leaver_contact_hidden` | vá `private.mcy_program_member_json`: tên/email chỉ khi `allow_contact` và trạng thái `active`/`waitlist` (chốt chặn drift + đọc lại trong chính migration, qua) |
| `20261210014845` | `owner_contact_copy_log_viewer` | RPC chỉ đọc `public.mcy_owner_contact_copy_log` |

Tệp ở máy đã đổi tên sang version từ xa (`20261210014754_…`, `20261210014845_…`) và mọi tham chiếu đã cập nhật.

## Đọc lại sau áp
- Danh sách migration từ xa có cả hai version trên.
- `member_json`: chủ `postgres`, `secdef=false`, `stable`, `search_path=""`, đã vá; anon/authenticated/service_role/PUBLIC đều không có EXECUTE.
- `mcy_owner_contact_copy_log`: chủ `postgres`, security definer, stable, `search_path=""`; ACL `postgres=X, service_role=X`; anon/authenticated/PUBLIC không có EXECUTE.
- Số đếm sau: thành viên 1, chương trình 1, góp ý 0, dòng nhật ký 1 (không đổi).
- Gọi chỉ-đọc bằng tài khoản Owner (qua SQL, service role): 1 dòng (`program_member`, `by_me`), tổng chương trình 1/góp ý 0, `mine_24h` 1, `other_copiers` false, không có chuỗi giống email trong câu trả lời. Gọi bằng uuid không phải Owner: `42501 actor_required`.

## Edge
- `owner-control-plane` **v47** ACTIVE, `verify_jwt: true` (`npx supabase functions deploy owner-control-plane --project-ref … --use-api --yes`). Gọi không token: HTTP 401. `supabase/.temp/cli-latest` đã khôi phục.

## Kiểm ở máy sau đổi tên
Rehearsal PGlite: sửa email người đã rời 16/16, chép email 9/9, nhật ký 10/10; kiểm tĩnh + UI + Edge 28/28; `check:quick` PASS.

## CHƯA CHẠY
- Gọi `owner_contact_copy_log` qua Edge bằng JWT Owner thật trên Preview (màn "Nhật ký email" chưa mở bằng tay); iPhone iOS 15, Safari, Air1 Ultra, TalkBack.
- Thử người đã rời thật: staging chưa có người rời/bị loại, bản vá chỉ có bằng chứng PGlite và đọc lại catalog.
- Thử nhiều kết nối song song; Deno type-check.
