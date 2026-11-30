# Biên nhận: công tắc "chuyên gia đã thẩm định" trên staging (30/11/2026)

Bằng chứng, không phải chỉ dẫn. Kế hoạch: [plans/active/2026-11-30-course-expert-reviewed-switch.md](../../../plans/active/2026-11-30-course-expert-reviewed-switch.md). Owner đồng ý áp migration và Edge lên staging cho lát này trong tác vụ này (30/11).

## Đã áp

| Việc | Kết quả |
|---|---|
| Migration `20261130065700_course_expert_review` lên `mcy-staging` (`mhumbczqrzutdnraafhs`), qua MCP `apply_migration`; trước đó `list_migrations` cho thấy bản cuối là `20261130030610` | thành công; tệp cục bộ đổi tên theo phiên bản từ xa |
| Edge `owner-control-plane` | v23 → **v24** (`npx supabase functions deploy … --use-api`); `teacher-control-plane` không import mã đổi nên giữ v5 |
| Không `supabase db push`, không push `main`, không ghi dữ liệu thật | đúng |

## Đọc lại quyền hiệu lực (execute_sql, chỉ đọc)

| Đối tượng | Kết quả |
|---|---|
| `public.mcy_content_expert_set`, `public.mcy_content_expert_read` | `SECURITY DEFINER`, `search_path=""`, chủ `postgres`; EXECUTE: `service_role` có; `anon`, `authenticated`, `PUBLIC` không |
| `private.mcy_content_expert_review` | RLS bật; ACL `{postgres=arwdDxtm/postgres}`; `anon`, `authenticated`, `service_role` không có quyền nào (kể cả TRUNCATE); 0 dòng, tức mọi khóa đang **tắt** |
| `public.mcy_content_snapshot(p_actor_id uuid)` | đã vá (có tham chiếu bảng mới); vẫn `SECURITY DEFINER`, `search_path=""`; EXECUTE chỉ `service_role` |

## Chưa kiểm (CHƯA CHẠY)

- Gọi thật `mcy_content_snapshot` và đọc ảnh chụp công khai trên staging (cần mã Owner thật; không tự dùng).
- Owner bật công tắc thật trên Preview và học viên thấy nhãn: Owner tự thử; trợ lý không bật công tắc thay Owner và không nhập tên chuyên gia.
- Thử âm tính thật bằng token giảng viên/học viên qua Edge (chỉ có thử PGlite và test handler).
- iPhone iOS 15 thật.

Bằng chứng ngoài staging: rehearsal PGlite `npm run test:course-expert-review-rehearsal` (5/5 PASS), `node --test tests/content-workspace-handler.test.mjs` (21/21 PASS), Playwright `content-hub`, `content-catalog`, `lesson-thumbnails`, `teacher-content`, `learner-ux` (PASS; hai spec cuối chỉ chạy các test lọc theo "guidance|course"; cổng riêng 4391 vì cổng 4177 đang bị tiến trình khác giữ).
