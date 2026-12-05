# Biên nhận: chuỗi AI 5 migration + Edge `mcy-ai-assistant` lên mcy-staging (5/12)

Owner yêu cầu 5/12 ("Triển khai tiếp S7 - S9. Sau khi hoàn tất các bước rồi áp staging để tôi triển khai chạy thử"). Kế hoạch: [plans/active/2026-12-05-ai-provider-gateway.md](../../../plans/active/2026-12-05-ai-provider-gateway.md). Project `mcy-staging` (`mhumbczqrzutdnraafhs`). Commit nguồn: `main` `ea92509`. Lệnh áp: connector `apply_migration` (không `db push`). AI vẫn **TẮT**; chưa gọi nhà cung cấp nào; chưa đặt secret nào.

## Điều kiện trước (chỉ đọc)
- `list_migrations`: 56 bản, bản cuối `20261203141401`; không bản nào của chuỗi AI.
- md5 thân hàm tầng đồng ý trên staging khớp mỏ neo của migration 3: `record_my_consent` 96218c2e…, `get_my_consent_state` 76d6feeb…, `get_my_consent_policy_versions` c2388938…; thân `record_my_consent` không có trần 20 lần cấp; check mục đích có đúng 7 mục đích gốc.
- Số đếm: `consent_events` 33, `practice_entries` 3, `audit_events` 44, `ai_configurations` 1 dòng `enabled=false`, `ai_usage_events` 0, vai Owner 3.
- `20261003031137` và `20261005004000` cố ý KHÔNG áp.

## Áp (từng tệp nguyên văn, md5 và độ dài câu lệnh lưu trên staging bằng tệp ở máy)
| Tệp (viết là) | Tên | Version từ xa |
|---|---|---|
| `20261009181735_ai_read_admission_state` | `ai_read_admission_state` | **`20261205110955`** |
| `20261203183103_ai_providers_and_budget` | `ai_providers_and_budget` | **`20261205111355`** |
| `20261205090000_ai_free_tier_test_consent` | `ai_free_tier_test_consent` | **`20261205111434`** |
| `20261205120000_ai_layer2_catalog` | `ai_layer2_catalog` | **`20261205111538`** |
| `20261205150000_ai_free_text_consent` | `ai_free_text_consent` | **`20261205111626`** |

Đã đổi tên 5 tệp ở máy sang version từ xa và sửa mọi tham chiếu (tests, kế hoạch, README, chú thích Edge); nội dung tệp migration không đổi (md5 máy = md5 câu lệnh đã lưu).

## Đọc lại (catalog; agent áp + tôi kiểm lại độc lập phần sổ/quyền)
- Sổ: 61 bản, 5 bản mới đúng tên và version trên.
- 7 bảng `private` mới (`ai_provider_acknowledgements`, `ai_model_prices`, `ai_budget_settings`, `ai_priority_order`, `ai_budget_ledger`, `mcy_ai_layer2_catalog`, `mcy_ai_layer2_events`): RLS bật, chủ `postgres`, ACL chỉ `postgres`; `anon`/`authenticated`/`service_role`/`PUBLIC` không có SELECT/INSERT/UPDATE/DELETE/TRUNCATE/REFERENCES/TRIGGER; dãy `mcy_ai_layer2_events_id_seq` cũng không cấp quyền. Trigger sổ ngân sách (`guard`, `no_truncate`) bật.
- 15 hàm riêng tư: không `security definer`, ACL chỉ `postgres`. 15 hàm `public.mcy_ai_*` mới: `security definer`, `search_path=""`, EXECUTE chỉ `service_role` (anon/authenticated/PUBLIC không). Truy vấn riêng của tôi: 0 hàm `public.mcy_ai_*` mà `anon` hoặc `authenticated` gọi được; 0 bảng `private.ai_*` thiếu RLS.
- 3 hàm đồng ý đã vá (`record_my_consent`, `get_my_consent_state`, `get_my_consent_policy_versions`): quyền không đổi (`authenticated` + `service_role`, không `anon`/`PUBLIC`); thân chứa `ai_free_tier_test` và `ai_free_text`; check mục đích nay 9 mục đích. md5 mới: `record_my_consent` 501f3c35…, `get_my_consent_state` 45376802…, `get_my_consent_policy_versions` 159d9e6e… (mỏ neo mới cho lần vá sau).
- Dòng hạt giống theo đúng migration: `ai_budget_settings` 1 dòng (trần 1.000.000 đơn vị lưu, bật, bản 1 — Owner đổi trong workspace), `ai_priority_order` 1 dòng (`openrouter`, model rỗng, bản 1). `ai_configurations` vẫn 1 dòng `enabled=false`, model `deepseek/deepseek-v4.1-flash-1017`, cột `provider` lấp mặc định `openrouter`.
- Số đếm sau: `consent_events` 33, `practice_entries` 3, `audit_events` 44, `ai_usage_events` 0, vai Owner 3 — không đổi.
- Ghi chú không thuộc chuỗi này: bản đã lưu của `20261203141401_entitlements_and_cohorts` có md5 khác tệp ở máy (3d750b38… so với 5c221cd3…), nhiều khả năng tệp bị sửa sau khi áp (xem commit 3825d2b). Cần một lượt đối chiếu riêng, chưa làm.

## Edge
- `npx supabase functions deploy mcy-ai-assistant …` (mới) và `owner-control-plane` (cập nhật): thành công, `--use-api`.
- `list_edge_functions`: `mcy-ai-assistant` **v1** ACTIVE `verify_jwt: true`; `owner-control-plane` **v33** (trước v32) ACTIVE `verify_jwt: true`.
- Gọi không đăng nhập `POST /functions/v1/mcy-ai-assistant` và `/owner-control-plane`: **401** cả hai.
- `supabase/.temp` không bị đổi (đã kiểm `git status`).

## CHƯA CHẠY
- Mọi cuộc gọi nhà cung cấp thật (Anthropic, Gemini, OpenRouter) và hình dạng phản hồi/lỗi thật, gồm việc nhà cung cấp có nhận schema enum-nullable của 3b không.
- Secret `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, khóa OpenRouter, các biến `MCY_AI_*`: Owner tự đặt.
- Gọi RPC với tư cách Owner/học viên thật; đồng thời (concurrency) trên Postgres thật; đồng hồ tường của Edge so với hạn 45 giây; iPhone iOS 15 thật; TalkBack.
