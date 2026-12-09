# Biên nhận: E5 chương trình dùng thử sớm + góp ý lên mcy-staging (9/12)

Owner yêu cầu 9/12 ("Đồng ý áp staging (E5) và push"). Kế hoạch: [plans/active/2026-12-06-early-access-and-feedback.md](../../../plans/active/2026-12-06-early-access-and-feedback.md), [E3](../../../plans/active/2026-12-08-early-access-ui-e3.md). Project `mcy-staging` (`mhumbczqrzutdnraafhs`). Áp bằng connector `apply_migration` (không `db push`). Nguồn: `main` `d9da308` (+ merge chẩn đoán Anthropic). Công tắc `MCY_AI_EARLY_ACCESS_SOURCE` vẫn TẮT; chưa gọi nhà cung cấp AI nào.

## Điều kiện trước (chỉ đọc)
- Sổ migration khớp tệp ở máy đến `20261205111626`, không bản chỉ có ở xa; đối tượng sắp tạo chưa tồn tại; PostgreSQL 17.6.
- md5 4 hàm `private.mcy_live_*` khớp mỏ neo trong migration (guard trong tệp cũng chạy lúc áp).

## Áp
| Tệp | Version từ xa |
|---|---|
| `20261208172747_early_access_programs.sql` (55.434 B) | **`20261208172747`** |
| `20261208172917_user_feedback.sql` (23.974 B) | **`20261208172917`** |

Nội dung áp nguyên văn tệp; tệp ở máy chỉ đổi tên (tiêu đề tệp vẫn ghi "LOCAL DRAFT, NOT APPLIED" vì giữ nguyên văn bản đã áp).

## Đọc lại
- 6 bảng `private` mới: chủ `postgres`, RLS bật, `anon`/`authenticated`/`service_role` và PUBLIC không có SELECT/INSERT/UPDATE/DELETE/TRUNCATE/REFERENCES/TRIGGER.
- Hàm: 15 `public.mcy_program_*` và 5 `public.mcy_feedback_submit` + `mcy_owner_feedback_*`: security definer, `search_path=""`, chủ `postgres`, EXECUTE chỉ `service_role`; hàm `private.*` không security definer (trừ trigger xóa thành viên), không role nào gọi được.
- Trigger 5 bật; 18 check của bảng chương trình; số đếm 0 (chương trình, thành viên, nhật ký, góp ý).
- Owner gọi chỉ-đọc: `mcy_program_owner_list` và `mcy_owner_feedback_list` trả danh sách rỗng; `mcy_program_feature_member` với người lạ trả false.

## Edge
- `mcy-early-access` v1 (verify_jwt true, chưa đăng nhập 401), `mcy-feedback` v1 (verify_jwt false; thiếu origin 403, body rỗng với origin hợp lệ 400), `owner-control-plane` v44, `mcy-ai-assistant` v14 (401 chưa đăng nhập).
- X-Forwarded-For giả (203.0.113.7): hàm vẫn ghi xô theo IPv4 thật của máy gọi (so khớp sha256 với muối trong DB), không theo giá trị giả → giữ nguyên `forwardedClientEntry`. Dùng 1 dòng góp ý khách (chữ thử), đã xóa qua `mcy_owner_feedback_delete` (nhật ký `feedback.deleted`, không có chữ góp ý); bộ đếm ngày của xô còn 1, tự hết hạn.

## CHƯA CHẠY
Thử song song nhiều kết nối thật (40P01 → 503); JWT thật theo vai; Deno type-check; cài đặt Auth staging (đăng nhập ẩn danh, xác nhận email) trên dashboard; iPhone iOS 15 thật; gọi nhà cung cấp AI.
