# Biên nhận: nút "Chép email" (E5b) lên mcy-staging (9/12)

Owner yêu cầu 9/12: "Đồng ý áp migration 20261209090000, deploy owner-control-plane, ghi biên nhận, merge và push" (tên cũ của tệp; version từ xa là `20261209015848`). Kế hoạch: [plans/active/2026-12-09-owner-copy-contact.md](../../../plans/active/2026-12-09-owner-copy-contact.md). Project `mcy-staging` (`mhumbczqrzutdnraafhs`). Áp bằng connector `apply_migration` (không `db push`). Nguồn: `main` sau merge `41e9277`.

## Điều kiện trước (chỉ đọc)
- Sổ migration khớp tệp ở máy đến `20261208172917`, không bản chỉ có ở xa.
- md5 `private.mcy_live_require_owner(uuid)` = `2de48e46f493117e0ff075c9e2d82852` (khớp mỏ neo); bảng `private.mcy_owner_contact_copies` và 2 RPC chưa tồn tại.
- Số đếm trước: chương trình 0, thành viên 0, góp ý 0, nhật ký chương trình 0.

## Áp
| Tệp | Version từ xa |
|---|---|
| `20261209090000_owner_contact_copy_audit.sql` → đổi tên `20261209015848_owner_contact_copy_audit.sql` | **`20261209015848`** |

Nội dung áp nguyên văn tệp (tiêu đề tệp vẫn ghi "LOCAL DRAFT, NOT APPLIED" vì giữ nguyên văn bản đã áp). Tệp ở máy và mọi tham chiếu đã đổi sang version từ xa.

## Đọc lại
- Bảng `private.mcy_owner_contact_copies`: chủ `postgres`, RLS bật, 0 policy, `anon`/`authenticated`/`service_role` không có SELECT/INSERT/UPDATE/DELETE/TRUNCATE; 0 dòng.
- Trigger: `mcy_owner_contact_copies_guard` (chỉ-thêm) và `mcy_owner_contact_copies_no_truncate`, đều bật.
- `public.mcy_owner_copy_member_contact`, `public.mcy_owner_copy_feedback_contact`: security definer, `search_path=""`, chủ `postgres`, EXECUTE chỉ `service_role` (anon, authenticated, PUBLIC: không).
- 4 hàm `private.mcy_contact_copy_*`: không security definer, `search_path=""`, không role nào gọi được.
- Số đếm sau: chương trình 0, thành viên 0, góp ý 0, nhật ký chương trình 0 (không đổi).

## Edge
- `owner-control-plane` v45 (trước v44): ACTIVE, `verify_jwt` true; gọi không đăng nhập `POST` hành động `early_access_copy_contact` trả 401. Đã khôi phục `supabase/.temp`.

## CHƯA CHẠY
- Một lần chép thật trên staging: chưa có chương trình hay thành viên nào, nên chưa gọi RPC bằng Owner (một lần gọi thành công sẽ ghi dòng nhật ký thật).
- JWT thật theo vai; thử song song nhiều kết nối; Deno type-check.
- Safari / iPhone iOS 15 thật (đường `ClipboardItem` mới chỉ có stub trên Edge), Air1 Ultra, TalkBack.
