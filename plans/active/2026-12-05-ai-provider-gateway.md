<!-- plan-template v1 -->
# Kế hoạch — Cổng nhà cung cấp AI (OpenRouter + Anthropic + Gemini), ngân sách US$1/ngày, lớp 2 và lớp 3 của Chút

Trạng thái: chờ duyệt. Lập **trước khi sửa code**; đây cũng là phiếu tiếp nhận (intake) theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md). Kiểm bằng `npm run check:plan plans/active/2026-12-05-ai-provider-gateway.md`. Khi xong, cập nhật `PLAN.md`.

## 1. Mục tiêu
Owner (chat 5/12): (1) "Tôi duyệt lớp 2 và lớp 3" — lớp 2 (model chỉ xếp hạng id bài đã duyệt) và lớp 3 (câu tự do, từ vựng đóng) như bảng vẽ 3.1–3.4, [thiết kế trung tâm](../backlog/ai-assistant-central-design.md), [CL1](2026-12-04-chut-l1-upgrade.md); Owner tự duyệt nội dung. (2) Ngân sách AI **US$1 mỗi ngày, cộng mọi nhà cung cấp**. (3) Nghiên cứu và **cài** cổng Anthropic (Claude API) và Google Gemini (AI Studio) bên cạnh OpenRouter. Ghi trong [PRODUCT_DECISIONS](../../docs/product/PRODUCT_DECISIONS.md) (mục AI, chỗ Trợ lý chỉ cho thành viên trả phí).

Nguồn sự kiện: [nghiên cứu nhà cung cấp](../backlog/2026-12-05-ai-providers-research.md) (tra cứu 3/12/2026; thẻ `[A..]` Anthropic, `[G..]` Gemini, `[O..]` OpenRouter trỏ về bảng nguồn mục 0 của tệp đó). **Giá, hạn mức, tên model là quan sát có ngày, không phải quy tắc**; kiểm lại ở trang gốc trước khi nhập vào bảng giá.

Kế hoạch chốt: lớp trừu tượng nhà cung cấp trong Edge; nhà cung cấp/model do Owner đặt; **chặn ngân sách bằng tiền trong DB của mình** (không nhà cung cấp nào có trần theo ngày Việt Nam, nghiên cứu §5); không tự chuyển nhà cung cấp; thứ tự cổng: **giữ OpenRouter, làm Anthropic trực tiếp trước, Gemini chỉ khi Owner gỡ được câu hỏi pháp lý/dữ liệu** (nghiên cứu §6); các lát lớp 2/3; thứ tự đưa lên. Người dùng: nhóm thử staging (≤ 20 tài khoản) và Owner. **AI thật vẫn TẮT, chỉ staging, sau mọi cổng, cho tới khi Owner yêu cầu bật.** Agent không đổi số tiền ngân sách.

## 2. Tiêu chí xong
- A. `supabase/functions/_shared/aiProviders/` có giao diện chung `listModels()` và `complete({system, user, schema, maxOutputTokens, timeoutMs})` → `{text, usage | null, stopReason}`; adapter `openrouter`, `anthropic` (và `gemini` nếu Owner cho, câu 2). Đổi OpenRouter sang adapter **không đổi hành vi**: test AI hiện có xanh, không sửa kỳ vọng.
- A. Mỗi adapter có test fetch giả dựng từ ví dụ trong tài liệu chính thức: thành công, sai schema, thừa khóa, quá cỡ, quá giờ, 4xx/5xx, 429 tốc độ, 429/400/402 trần chi tiêu, 529 (Anthropic), `refusal`, chặn an toàn/không ứng viên (Gemini), cắt vì `max_tokens` (kể cả chỉ có khối thinking), thiếu `usage`, chuyển hướng bị từ chối, khóa không bao giờ lọt vào log/phản hồi.
- B. Migration mới (nháp, **CHƯA áp**) chỉ mở rộng; diễn tập PGlite xanh; RPC cũ vẫn chạy.
- C. PGlite chứng minh: đúng bằng trần thì cho, vượt 1 micro-USD thì `PT429`; đặt chỗ cộng dồn bị chặn đúng; sang ngày mới theo giờ Việt Nam thì hạn mức mới; thiếu `usage` tính xấu nhất; chỗ treo không tự trả lại; chỉ Owner đổi trần, có nhật ký.
- D. Không đường code nào tự chuyển nhà cung cấp; thiếu xác nhận riêng tư của Owner (hoặc khóa đổi sau khi xác nhận) thì cổng đóng.
- E. Lớp 2 chạy với danh mục Owner duyệt; `practice-safety-suite` xanh. Lớp 3: `MCY_L3_STRICT=1 npm run test:chut-layer3` không còn BLOCKED/GAP; bài "honest reporting" thay bằng 11 đặc tả thật.
- F. Màn Owner chỉ làm sau khi bảng vẽ được duyệt; khóa API không nhập qua giao diện.
- Lệnh kiểm xanh theo lát (mục 10); thao tác ra ngoài chỉ khi Owner yêu cầu trong task đó.

## 3. Phạm vi sửa
- Edge: `supabase/functions/_shared/aiProviders/` (mới: `types.ts`, `boundedJson.ts`, `errors.ts`, `openrouter.ts`, `anthropic.ts`, `gemini.ts`, `registry.ts`, `fingerprint.ts`), `_shared/openRouter.ts` (chỉ tái xuất), `aiGates.ts`, `practiceAssistant.ts`, `ownerControlPlane.ts`, `aiSafety.ts`, `aiPrivacy.ts`, `reviewedPracticeCatalog.ts`, mới `aiBudget.ts`, `chutIntentOutput.ts`, `chutIntentAssistant.ts`; `functions/mcy-ai-assistant/index.ts`. `aiAssistant.ts` (cũ, không nối) bị xóa ở S9.
- DB: **một migration mới** `supabase/migrations/<ngày>_ai_providers_and_budget.sql` (nháp, CHƯA áp; đổi tên theo số phiên bản máy chủ khi Owner cho áp).
- Client: `src/chut/intentParser.ts` (mới), `src/chut/practiceLog.ts` (GAP 5); `src/staff/owner.tsx` (sau bảng vẽ); `src/backend/` nếu cần.
- Hợp đồng: `_shared/practiceContract.ts` (v2 cho id bài video/chuỗi Chút).
- Tests: `tests/ai-provider-*.test.mjs`, `tests/ai-budget-rehearsal.cjs` (PGlite), `chut-layer3-safety.test.mjs`, `practice-assistant.test.mjs`, `owner-control-plane.test.mjs`, `ai-safety-boundaries.test.mjs`; đăng ký trong `scripts/run-suite.mjs`.
- Mức rủi ro cao nhất: **R3** theo [review matrix](../../.claude/skills/mcy-change-review/references/review-matrix.md), vì AI thật, bí mật, tiền, bảng `private` và RPC `security definer` mới, đồng ý mới (3b), bên xử lý dữ liệu mới (Anthropic, có thể Google).
- Thiết kế (cổng [mcy-design-gate](../../.claude/skills/mcy-design-gate/SKILL.md)): phía học viên có bảng 3.1–3.4 (Owner duyệt lớp 2/3 ngày 5/12). **Màn Owner AI nhiều nhà cung cấp + ngân sách, chữ báo hết ngân sách, chữ đồng ý 3b: chưa có, vẽ trước.**
- Hiện trạng: commit `c07709e` (`main`); tệp dở của người khác: có (`docs/product/PRODUCT_DECISIONS.md`, `plans/active/2026-12-03-chut-and-online-courses.md`, `tmp/` — không đụng). Phải giữ: OpenRouter `require_parameters`, `data_collection:"deny"`, `zdr:true`, `allow_fallbacks:false`; cổng staging đúng URL; `MCY_AI_ENABLE_STAGING`, `MCY_AI_SPEND_CONTROL_APPROVED`; `MCY_AI_PILOT_ACTORS`; `ai_configurations.enabled` (mặc định tắt); đồng ý `ai-processing-review-1.0`; hạn mức lượt/người và toàn hệ thống; ánh xạ `PT409`/`40001`.

## 4. Cố ý không đụng
- Runtime bảo vệ (`src/App.tsx`, `src/main.tsx`, `src/styles.css`, `src/mobile/`, `vite.config.ts`, `worker/`).
- Lớp 1 (CL1): không đổi; là đường lùi cho mọi lỗi lớp 2/3.
- `aiAssistant.ts`: không nối, không vá; GAP 1/2/3/6 giải bằng `chutIntentAssistant.ts` (chỉ trả enum). Test tĩnh "không nối" giữ tới khi xóa.
- Email Auth, Resend, thanh toán, `mcy_entitlements` (không thêm loại "AI" ở đây).
- Không gửi lịch sử, tên, email, id người dùng cho nhà cung cấp; không trường "lập luận" trong schema (Haiku 5.5 có thể từ chối loại `reasoning_extraction` [A13, A18]).
- Không SDK nhà cung cấp trong Edge: `fetch` như OpenRouter hiện nay để giữ giới hạn byte, `redirect:"error"`, hết giờ cứng, không thêm thư viện ngoài (đã cân nhắc SDK, loại vì các lý do này).
- Gemini Interactions API: không dùng (mặc định `store=true`, lưu 55 ngày ở gói trả phí [G20, G13]); nếu có Gemini thì dùng `generateContent` (vẫn hỗ trợ đầy đủ, không ngày ngừng [G13]).

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| Edge `mcy-ai-assistant` | gọi qua registry; đặt chỗ + quyết toán ngân sách | nhóm thử; thứ tự kiểm URL → nhóm → cổng → trạng thái → `begin_request` → model → kiểm lại | test cũ giữ kỳ vọng; test ngân sách mới |
| Edge `owner-control-plane` | `read_ai`/`save_ai` thêm `provider`, khóa có/không, xác nhận, ngân sách | Owner; client cũ đọc `provider`, `gatewayKeyConfigured:false` | giữ khóa cũ trong phản hồi; test |
| `aiGates.ts` | khóa theo nhà cung cấp đang chọn + xác nhận + dấu vân tay khóa | mọi lời gọi AI | test cổng đóng khi thiếu điều kiện |
| DB `ai_configurations`, `ai_usage_events` | cột `provider` (mặc định `openrouter`), bảng giá, sổ chi tiêu, trần, xác nhận | RPC cũ 9 tham số phải còn chạy | PGlite gọi cả RPC cũ lẫn mới |
| `src/staff/owner.tsx` | thẻ "Kết nối OpenRouter", chữ "ngân sách quản lý trên OpenRouter" lỗi thời | Owner | sửa sau bảng vẽ (S6) |
| Học viên | hết ngân sách/lỗi → lớp 1 | khách, ngoài nhóm thử: không đổi | Playwright dữ liệu giả, AI tắt |
| `src/chut/` | bộ phân tích 3a trên máy | iOS 15 (INC-001) | `check:ios15` |
| Đồng ý, chính sách | 3b cần đồng ý mới; Anthropic/Google là bên xử lý mới → chính sách riêng tư, đồng ý AI, Play Data safety có thể phải sửa (nghiên cứu §6) | Owner duyệt chữ | câu hỏi 3 |
| Tài liệu | `AGENTS.md` ("OpenRouter budget" → "AI budget, all providers", không tăng cỡ), skill `mcy-supabase-rollout` (secret mới) | mọi agent | cùng thay đổi với S4/S10 |

Xét: giao diện, schema, danh tính/đồng ý, AI, runtime bảo vệ (không đụng), iOS 15 (S6, S8), quy trình (mục 12).

## 6. Bảo mật
**Khóa:** secret Edge `ANTHROPIC_API_KEY`, `GEMINI_API_KEY` (giữ `OPENROUTER_API_KEY`); không trong code, tài liệu, chat, commit, client, log; Owner tự đặt, agent không thấy. Màn Owner chỉ hiện "có/không". Anthropic: header `x-api-key`, `anthropic-version: 2026-10-21` (bản mới nhất) ghim cứng, `content-type` [A16, A6]; không gọi từ trình duyệt [A12]. Gemini: header `x-goog-api-key` [G9, G12], không dùng `?key=` (không có trong tài liệu, tránh log URL); khóa đặt "Restrict to Gemini API only" [G9].

**Đầu vào/đầu ra không tin cậy:** `redirect:"error"`; hết giờ cứng (model 25 s, đọc thân 5 s, danh sách model 8 s; giới hạn thời gian của Edge Supabase CHƯA XÁC MINH); thân ≤ 65 536 byte; schema JSON ở phía nhà cung cấp **và** kiểm lại chặt trong code (đúng khóa, enum, độ dài). Cả Anthropic (không hỗ trợ `minLength`/`maxLength` [A2]) lẫn Gemini (bỏ qua `maxLength` [G7]) **không** ép độ dài → kiểm ≤ 360 ký tự (trả lời) / ≤ 2 000 (thân) ở máy chủ giữ nguyên. Không trả lỗi nhà cung cấp cho client, không log lời nhắc/câu người dùng; ghi `request_id` của Anthropic [A8]. Mã lỗi ổn định: `provider_unavailable`, `provider_timeout`, `provider_response_too_large`, `provider_refused`, `provider_blocked`, `provider_truncated`, `provider_spend_limit`, `invalid_model_output`, `usage_unavailable`, `ai_budget_exhausted`, `ai_price_stale`. Mọi lỗi → lớp 1. **Không thử lại trong cùng yêu cầu** (kể cả 429 có `retry-after`: thời gian của Edge có hạn; khác gợi ý "thử lại một lần" ở nghiên cứu §4).
- Anthropic [A1–A20]: `POST https://api.anthropic.com/v1/messages`; JSON qua `output_config.format = {type:"json_schema", schema}`, `additionalProperties:false` [A2]. **Không gửi `temperature`/`top_p`/`top_k`** (400 trên mọi model ở `2026-10-21` [A6, A4]); không prefill, tin nhắn cuối là `user` [A7]. Haiku 5.5 mặc định có thinking, token thinking **tính vào `max_tokens`** và tính tiền như output; `max_tokens` 64–512 có thể cạn trước khi có chữ [A7] → adapter gửi `thinking:{type:"disabled"}` + `output_config.effort:"low"` (cho phép ở low/medium/high [A13]); chọn khối theo `type:"text"`, không lấy khối đầu [A7]. Chỉ cho chọn model có `capabilities.structured_outputs` và cho phép tắt thinking (Sonnet 5.5 không tắt được [A3]). `stop_reason`: `refusal` (HTTP 200, `content` rỗng, một số loại **vẫn bị tính tiền**, không fallback, gửi lại vô ích [A18]) → `provider_refused`; `max_tokens` → `provider_truncated`; `pause_turn`, `model_context_window_exceeded`, giá trị lạ → `invalid_model_output`. 529/5xx/504 → `provider_unavailable`. 429 tốc độ → `provider_unavailable`; **429 `enforced_spend_limit_reached` (không có `retry-after`, vô ích tới 00:00 UTC ngày 1 tháng sau) và 400 "You have reached your specified API usage limits" → `provider_spend_limit`**, báo Owner, không thử lại [A8, A9]. Token vào tính tiền = `input_tokens + cache_creation_input_tokens + cache_read_input_tokens`; `output_tokens` đã gồm thinking [A19].
- Gemini (chỉ nếu câu 2 cho phép) [G1–G20]: `POST /v1beta/models/{model}:generateContent`; `generationConfig.responseMimeType:"application/json"` + `responseJsonSchema` [G6]. **Không gửi `temperature`/`topP`/`topK`** (Gemini 3.6+ bỏ qua và sẽ trả 400 [G14]). Thinking tính vào output và vẫn tính tiền khi bị cắt [G8]; `gemini-3.8-flash` không tắt được thinking [G8] → ưu tiên model có thinking mặc định thấp (`gemini-3.5-flash-lite`: minimal). Chặn: không `candidates`, không chữ, `promptFeedback.blockReason`, hoặc `finishReason` khác `STOP` (`SAFETY`, `RECITATION`, `BLOCKLIST`, `PROHIBITED_CONTENT`, `SPII`, …) → `provider_blocked`; `MAX_TOKENS` → `provider_truncated` [G6]. 402 (hết trả trước) → `provider_spend_limit`; 429 `RESOURCE_EXHAUSTED`, 503, 504 → `provider_unavailable` [G14, G17]. Token ra = `max(candidatesTokenCount + thoughtsTokenCount, totalTokenCount − promptTokenCount)` (bảo thủ, nghiên cứu §2.3). **CHƯA XÁC MINH** cho `generateContent`: dạng lỗi, dạng phản hồi bị chặn, mặc định an toàn ("Off" từ 2.5 chỉ ghi cho Interactions [G10]), cách đếm thinking, mức hỗ trợ schema → lát Gemini bắt đầu bằng test fixture dựng từ tài liệu và ghi gọi thật là **CHƯA CHẠY**.
- OpenRouter: giữ tham số hiện có; hết hạn mức khóa trả 402 hoặc 403 với `error.metadata.limit_source = openrouter_key_limit` (trang không nhất quán [O1]) → cả hai → `provider_spend_limit`; xác nhận mã thật trên staging.

**Cấu hình:** nhà cung cấp/model là cấu hình Owner trong DB, không bao giờ từ client. Mẫu id kiểm ở Edge và ràng buộc DB: OpenRouter như hiện nay; Anthropic `^claude-[a-z0-9-]{1,100}$`; Gemini `^gemini-[a-z0-9.-]{1,100}$` (danh sách model Gemini trả `name` dạng `models/…` [G11]: bỏ tiền tố trước khi so). Model phải có trong danh sách của nhà cung cấp lúc lưu.

**DB:** bảng mới trong `private`, RLS bật, thu hồi mọi quyền (kể cả `TRUNCATE`, `PUBLIC`); chỉ RPC `security definer`, `search_path = ''`, EXECUTE chỉ `service_role`, kiểm lại người gọi (Owner qua `private.role_assignments`). Xung đột `PT409`; hết ngân sách `PT429` (INC-002).

**Dữ liệu ra ngoài:** lớp 2 chỉ gửi tuỳ chọn đã chuẩn hoá + danh sách ứng viên đã duyệt; 3b chỉ một câu ≤ 120 ký tự đã qua lọc định danh, từ dừng y tế và 3a.

**Xác nhận riêng tư theo nhà cung cấp (mục D):** bảng `private.ai_provider_acknowledgements` (nhà cung cấp, phiên bản văn bản, dấu vân tay khóa, Owner, thời điểm). Cổng mở khi: có xác nhận đúng phiên bản **và** dấu vân tay khớp khóa hiện tại. Dấu vân tay = 12 ký tự hex đầu của SHA-256 khóa, Edge tính lúc chạy (không đảo ngược được với khóa entropy cao); Owner đổi khóa → xác nhận cũ hết hiệu lực. Văn bản xác nhận theo nhà cung cấp:
- Anthropic: không huấn luyện nếu không cho phép; xóa trong 30 ngày; nội dung bị gắn cờ giữ tới 2 năm; ZDR chỉ qua đội bán hàng, theo tổ chức, tài khoản nhỏ có được hay không CHƯA XÁC MINH [A14, A17]; Việt Nam được hỗ trợ [A15].
- Gemini: gói miễn phí **dùng dữ liệu để cải thiện sản phẩm và có người đọc**, Google tự dặn không gửi dữ liệu cá nhân [G2] → **cấm**. Gói trả phí (dự án gắn Cloud Billing đang hoạt động [G2, G3]) không dùng để huấn luyện, nhưng nhật ký giám sát lạm dụng **55 ngày** có người được ủy quyền đọc, không thấy cách tắt [G15]; nhật ký dự án mặc định bật ở dự án tạo từ 26/10/2026, giữ tới 55 ngày, tắt được ở trang Logs [G16]; không thấy ZDR. **Code không phân biệt được gói miễn phí hay trả phí từ khóa** (Gemini không có trường như `is_free_tier` của OpenRouter [O1]) — chỉ có thể dựa vào xác nhận của Owner. Vì vậy Gemini cần **hai** xác nhận riêng: (a) tư thế riêng tư, (b) "khóa này thuộc dự án đã gắn Cloud Billing, trả trước, nhật ký dự án đã tắt", kèm dấu vân tay khóa; thiếu một → cổng đóng. Rủi ro còn lại ghi ở mục 11.
- OpenRouter: `data_collection:"deny"` + `zdr:true` (endpoint Safety Retention vẫn có thể được dùng trừ khi tài khoản bật "chỉ ZDR" [O2, O3]).

## 7. Hoàn tác
- Tắt nhanh (theo tác dụng): `ai_configurations.enabled=false` → trần = 0 → bỏ `MCY_AI_ENABLE_STAGING` hoặc `MCY_AI_SPEND_CONTROL_APPROVED` → xóa secret khóa → thu hồi khóa ở bảng điều khiển. Học viên luôn còn lớp 1.
- Code: mỗi lát một commit, `git revert` được; S1 không đổi hành vi.
- Migration chỉ mở rộng (cột có mặc định, bảng/hàm mới, RPC cũ giữ chữ ký). Lùi: tắt công tắc + deploy Edge cũ; không xóa sổ chi tiêu. Gỡ cần migration mới có rà soát.
- Tiền đã trả không lấy lại được → hai lớp chặn (DB + bảng điều khiển).

### Thiết kế ngân sách (mục C, cho S3/S4)
- Micro-USD `bigint`; trần mặc định 1 000 000 (US$1,00), một dòng cấu hình; chỉ Owner đổi (RPC với `p_expected_revision`, nhật ký `ai_budget.cap_updated`).
- Ngày = `(now() at time zone 'Asia/Ho_Chi_Minh')::date` (UTC+7, không giờ mùa hè). Mốc nhà cung cấp lệch: OpenRouter đặt lại 00:00 UTC = 07:00 Việt Nam [O4]; Gemini RPD theo nửa đêm Thái Bình Dương [G4]; Anthropic và Gemini chỉ có trần **tháng** [A9, A20, G3]. Sổ trong DB là **lớp chặn theo ngày duy nhất** cho Anthropic/Gemini.
- Bảng giá `private.ai_model_prices` (nhà cung cấp, model, giá vào/ra micro-USD mỗi 1 triệu token, URL nguồn, ngày quan sát, người ghi): Owner nhập, hoặc gieo sẵn từ nghiên cứu **kèm nguồn + ngày** chờ Owner xác nhận. Anthropic/Gemini không trả giá qua API [A11, G11]; OpenRouter `/models/user` có `pricing` [O5] nhưng phải cộng phí nạp 5,5% [O6] (hệ số 1,055). Thiếu giá hoặc giá cũ hơn 30 ngày → **chặn** (`ai_price_stale`). Lý do: giá đổi theo lịch — `gemini-3.8-flash` gấp đôi từ 1/1/2027 [G1]; Haiku 5.5 đắt gấp 5 khi lời nhắc > 100 000 token [A5].
- Đặt chỗ trước khi gọi (trong khóa `mcy-ai-global` mà `begin_request` đã dùng): xấu nhất = [(byte UTF-8 của system + user) + 2 000 token phụ] × giá vào + `max_output_tokens` × giá ra, nhân đệm 1,2 (nghiên cứu §5.4). Token ≤ byte nên là cận trên (tiếng Việt có dấu tốn nhiều token; tokenizer Anthropic mới +30% [A4, A5] — vẫn dưới cận byte). Trần output đúng vì cả Anthropic và Gemini tính thinking trong tham số trần [A7, G8]. Đã chi + đang giữ + mới > trần → `PT429 ai_budget_exhausted`, không gọi.
- Quyết toán: token thật × giá đã khóa lúc đặt chỗ. Thiếu `usage` → giữ số xấu nhất. Lỗi chắc chắn **trước** khi gửi → trả chỗ; mọi yêu cầu **đã rời máy chủ** (hết giờ, 5xx, `refusal`) → cần một dòng chi phí, thiếu `usage` thì xấu nhất (Anthropic tính tiền một số `refusal` [A18]; Gemini tính thinking khi bị cắt [G8]). Chỗ không quyết toán sau 5 phút → tính là đã chi.
- Owner xem: đã chi, đang giữ, còn lại, số lượt bị chặn; cảnh báo 80%. Hạn mức lượt/người và toàn hệ thống vẫn kiểm trước; nhóm thử bắt buộc; lượt của Owner tính vào US$1 (câu 6).
- Lớp thứ hai trong bảng điều khiển (Owner tự đặt, nghiên cứu §5.5): OpenRouter `limit` + `limit_reset: daily` (dừng cứng, nhưng theo ngày UTC); Anthropic workspace riêng, trần **tháng** (chạm → HTTP 400) + tín dụng trả trước nhỏ (tối thiểu $5; hành vi hết số dư CHƯA XÁC MINH) + giới hạn RPM/OTPM thấp; Gemini (nếu có) trả trước số dư nhỏ (về $0 → 402 cho mọi khóa, trễ ~10 phút), trần dự án tháng (thử nghiệm, hành vi CHƯA XÁC MINH), cảnh báo billing [G3].

Ước tính (giá quan sát 3/12/2026, nghiên cứu §4; S1 = 600 token vào/150 ra, xấu = 600/512): Haiku 5.5 ($0,10/$0,50 [A5]) ≈ $0,000135/lượt (~7 400 lượt/$1), xấu $0,000316; `gemini-3.5-flash-lite` ($0,30/$2,50 [G1]) ≈ $0,000555 (~1 800 lượt); `gemini-3.8-flash` $1,01/1 000 lượt tới 31/12/2026, $2,03 từ 1/1/2027. OpenRouter = giá model đang chọn × 1,055 (model đang chọn: CHƯA XÁC MINH, câu 5). Đặt chỗ Haiku với lời nhắc 3 000 byte: (5 000 × 0,10 + 512 × 0,50)/1e6 × 1,2 ≈ $0,0009.

## 8. Các bước
Mỗi lát một nhánh/commit nhỏ, gộp vào `main` khi cổng của lát xanh; không lát nào bật AI thật. Model: **Opus 5.5** code/thiết kế, **Sonnet 5.5** test/sửa lỗi.

| Bước | Nội dung | Ai làm (agent/mca) | Cỡ |
|---|---|---|---|
| S0 | Chuẩn hoá chữ trước lọc an toàn (GAP 4): NFC, so khớp không dấu, NBSP/zero-width; `aiSafety.ts` + test. `check:quick`, `test:unit`. R2 | Opus 5.5, Sonnet 5.5 test | S |
| S1 | Giao diện nhà cung cấp + adapter OpenRouter (dời bộ đọc có giới hạn và danh mục model vào `aiProviders/`; `openRouter.ts` tái xuất); `practiceAssistant.ts` qua adapter; **không đổi hành vi**. Test AI cũ xanh không sửa kỳ vọng, `npm test`. R3 | Opus 5.5 | M |
| S2 | Adapter Anthropic theo mục 6 (`GET /v1/models` lọc `structured_outputs`, `lifecycle=active` [A11]; không `temperature`; thinking tắt + effort low; `refusal`, 529, hai loại 429, 400 trần tháng) + test fixture dựng từ ví dụ trong [A1, A8, A10, A19]. Gọi thật: CHƯA CHẠY. R3 | Opus 5.5, Sonnet 5.5 test | M |
| S3 | Migration nháp (CHƯA áp): cột `provider` + ràng buộc id; nới `max_output_tokens` lên 64–2048 (giữ mặc định 320) để Owner có chỗ nếu model cần thinking; bảng xác nhận (có dấu vân tay), bảng giá, trần, sổ chi tiêu, **thứ tự ưu tiên cổng và model do Owner cấu hình (Owner 5/12 câu 1; RPC đổi thứ tự có `p_expected_revision` + nhật ký)**; RPC `mcy_ai_save_owner_config_v2` (thêm `p_provider`; bản cũ giữ), `mcy_ai_reserve_budget`, `mcy_ai_settle_budget`, `mcy_ai_get_budget_status`, `mcy_ai_set_budget_cap`, `mcy_ai_set_provider_ack`, `mcy_ai_set_model_price` (Owner, nhật ký). Kiểm trôi vì trạng thái áp của `20261007174155` chưa đọc lại. PGlite `tests/ai-budget-rehearsal.cjs`. R3 | Opus 5.5 SQL, Sonnet 5.5 test | L |
| S4 | Nối Edge: registry theo cấu hình **và thứ tự ưu tiên của Owner (chọn cổng đầu tiên đủ điều kiện; không tự chuyển khi lỗi, câu 8)**; cổng theo khóa + xác nhận + dấu vân tay; đặt chỗ/quyết toán; `owner-control-plane` thêm `read_ai_budget`, `set_ai_budget_cap`, `set_ai_provider_ack`, `set_ai_model_price`, `save_ai` có `provider`. Sửa dòng ngân sách `AGENTS.md`. `test:practice-assistant`, `test:ai-openrouter`, `npm test`. R3 | Opus 5.5, Sonnet 5.5 test | L |
| S5 | **Owner cho phép Gemini (5/12, câu 2); giữ chặn gói miễn phí.** Adapter Gemini `generateContent` theo mục 6; bắt đầu bằng test fixture dựng từ [G6, G7, G8, G10, G14, G17]; hai xác nhận riêng. Gọi thật: CHƯA CHẠY. R3 | Opus 5.5, Sonnet 5.5 test | M |
| S6 | Màn Owner AI: vẽ trên bảng vẽ trước (nhà cung cấp, **sắp xếp thứ tự cổng và model**, model, giá + ngày nguồn, xác nhận, khóa có/không, ngân sách hôm nay, cảnh báo 80%, tắt); Owner duyệt; rồi `src/staff/owner.tsx`. `check:ios15`, Playwright staff dữ liệu giả. R2 | Opus 5.5 | M |
| S7 | Lớp 2 thật: hợp đồng v2 (id bài video/chuỗi Chút, `aiEligible`); Owner duyệt danh mục trong "Duyệt nội dung"; danh mục rỗng → lớp 2 không chạy. `practice-safety-suite`, `test:unit`. R3 | Opus 5.5, Sonnet 5.5 test | L |
| S8 | Lớp 3a trên máy: `src/chut/intentParser.ts` (`parseChutIntent`, `CHUT_INTENT_MAX_CHARS` = 120), từ dừng (46 cụm đề xuất, chờ Owner duyệt), GAP 5. Không gọi mạng. `test:chut-layer3`, `check:ios15`. R2 | Opus 5.5, Sonnet 5.5 test | M |
| S9 | Lớp 3b: `chutIntentOutput.ts` (chỉ enum), `chutIntentAssistant.ts` (GAP 3 không chuyển câu y tế; GAP 2 giới hạn 120; GAP 1 quét từ dừng; GAP 6 vùng `glute_*`), `aiPrivacy.ts` (GAP 7), đồng ý mới cho 3b, xóa `aiAssistant.ts`; thay bài "honest reporting". `MCY_L3_STRICT=1 npm run test:chut-layer3`, `npm test`. R3 | Opus 5.5, Sonnet 5.5 test | L |
| S10 | Đưa lên, mỗi bước cần Owner yêu cầu riêng (skill `mcy-supabase-rollout`): đọc trạng thái migration → áp S3 + đọc lại quyền → deploy Edge → Owner đặt secret → Owner đặt lớp chặn thứ hai trong bảng điều khiển → Owner nhập/xác nhận giá + xác nhận riêng tư → thử mã hết hạn mức OpenRouter (402/403) → Owner bật nhóm thử → thử thật có trần. Biên nhận vào `docs/status/receipts/`. R3 | Opus 5.5 (theo lệnh Owner) | M |

Vật phẩm Owner phải tạo (agent không viết thay): (1) danh mục id bài/chuỗi cho AI — workspace "Duyệt nội dung" (S7); (2) duyệt từ vựng đóng và từ dừng — Owner trả lời trong chat, điều phối viên trích nguyên văn có ngày (S8); (3) chữ hết ngân sách, đồng ý 3b, văn bản xác nhận theo nhà cung cấp — bảng vẽ (S6, S9); (4) giá và trần — màn Owner (S6/S10); (5) chính sách riêng tư / Data safety nếu thêm bên xử lý (câu 3). **3b không bật khi (1)–(3) chưa có.**

## 9. Cách thử
1. Sau S1–S4 (chưa áp gì): báo cáo test — test AI cũ PASS; đúng trần thì cho, vượt thì chặn.
2. Sau S6: workspace staff (dữ liệu giả) → tab AI: chọn nhà cung cấp, "Khóa: chưa có", "Xác nhận: chưa", "Hôm nay US$0,00 / US$1,00"; nút Bật khóa khi thiếu điều kiện.
3. Sau S8: gõ "đau lưng nhẹ, 10 phút" ở Chút → gợi ý ngay, không cần mạng; câu có từ dừng y tế → lời khuyên đi khám, không gợi ý tập.
4. Sau S10 (chỉ khi Owner yêu cầu): tài khoản nhóm thử xin gợi ý vài lần; số tiền hôm nay tăng ít; trần = 0 → lần sau dùng gợi ý cơ bản.

## 10. Lệnh kiểm
- `npm run check:quick` sau mỗi lần sửa; `npm test` trước mỗi lần gộp (test mới trong `scripts/run-suite.mjs`).
- `npm run test:practice-assistant`, `npm run test:ai-openrouter`, `npm run test:chut-layer3` (S9: `MCY_L3_STRICT=1`), PGlite `tests/ai-budget-rehearsal.cjs`.
- `npm run check:ios15` cho S6, S8 và trước mọi push; `npm run test:runtime` (spec liên quan, dữ liệu giả) cho S6, S8.
- Gọi thật nhà cung cấp: **CHƯA CHẠY**; cần khóa Owner đặt, lệnh cho phép và trần chi.

## 11. Rủi ro còn lại
- **CHƯA XÁC MINH (nghiên cứu §7):** Anthropic — hành vi hết tín dụng trả trước, giới hạn bậc Evaluation, ZDR cho tài khoản nhỏ, `refusal` cùng structured outputs, điều kiện tuổi trong điều khoản, hai trang lưu 30 ngày mô tả hơi khác [A14/A17]. Gemini (`generateContent`) — dạng lỗi, dạng phản hồi bị chặn, mặc định an toàn, mức hỗ trợ schema, cách đếm thinking, hành vi trần dự án, cảnh báo ngân sách có dừng cứng không, thẻ Việt Nam, văn bản yoga có bị lọc không, ZDR. OpenRouter — 402 hay 403, model đang cấu hình và giá. Chung — chất lượng tiếng Việt, giới hạn thời gian Edge Supabase.
- Gemini: code không phát hiện được gói miễn phí; nếu Owner xác nhận nhầm, dữ liệu học viên có thể bị dùng/đọc. Giảm bằng hai xác nhận + dấu vân tay khóa + trả trước số dư nhỏ; không loại bỏ hết.
- Lệch ngày: hạn mức ngày OpenRouter đặt lại 07:00 Việt Nam; nếu đặt đúng $1 nó có thể chặn sớm vào sáng sớm. Sổ DB là chặn chính.
- PGlite một kết nối không chứng minh tranh chấp đồng thời; cần thử trên staging với hai yêu cầu song song (Owner cho phép).
- Token phụ (schema) vượt 2 000 → chi thật có thể vượt chỗ đã giữ; trần ngày có thể vượt tối đa một lượt. Giá nhập sai thì chặn sai theo.
- Chưa có quyền lợi "thành viên trả phí" cho AI; tới khi có thanh toán chỉ nhóm thử ≤ 20 tài khoản; mở rộng cần kế hoạch riêng.
- Trạng thái áp của `20261007174155_fix_owner_config_conflict_sqlstate.sql` chưa đọc lại; migration mới có kiểm trôi.
- iPhone/iOS 15, TalkBack, thiết bị thật: CHƯA CHẠY.

## 12. Cần duyệt
Câu hỏi cho Owner (trả lời "theo đề xuất" là nhận mặc định):
1. Thứ tự cổng? Đề xuất: **giữ OpenRouter là cổng đang cấu hình; làm Anthropic trực tiếp (Claude Haiku 5.5) trước; Gemini chỉ sau câu 2**. Chuyển nhóm thử sang Anthropic khi S2–S4 xong và Owner xác nhận mức lưu ở câu 4.
2. **Pháp lý Gemini:** điều khoản yêu cầu 18+, dịch vụ "không phải tiêu dùng", và cấm dùng trong ứng dụng nhắm tới hoặc **có khả năng được người dưới 18 tuổi truy cập** [G2]; MCY là app yoga đại chúng, câu hỏi tuổi 13–17 còn mở. Đề xuất: **không dùng Gemini cho app học viên** cho tới khi Owner (hoặc tư vấn pháp lý) xác nhận bằng văn bản; S5 hoãn.
3. Thêm Anthropic (và có thể Google) làm bên xử lý dữ liệu → sửa chính sách riêng tư, đồng ý AI, Play Data safety **trước khi bật thật**? Đề xuất: **có**.
4. Mức lưu chấp nhận? Đề xuất: Anthropic 30 ngày mặc định (gắn cờ tới 2 năm) **chấp nhận cho nhóm thử staging**, đồng thời Owner hỏi ZDR với Anthropic; Gemini 55 ngày chỉ xét nếu câu 2 qua.
5. Model OpenRouter đang cấu hình trên staging là gì (không đọc được từ repo)? Đề xuất: Owner xem tab AI và báo, hoặc cho phép agent một lần đọc chỉ-đọc cấu hình staging.
6. Quy tắc tính tiền: ngày theo **0 giờ Việt Nam**; lượt của Owner **có tính**; thiếu số token → **xấu nhất**; giá Owner nhập (agent gieo kèm nguồn + ngày), **cũ hơn 30 ngày thì chặn**, đệm 1,2 khi giữ chỗ. Đề xuất: như trên.
7. Hết ngân sách, app hiện gì? Đề xuất: **lặng lẽ dùng lớp 1**, một dòng nhỏ "Hôm nay Chút dùng gợi ý cơ bản" (chữ trên bảng vẽ); không nhắc tiền.
8. Tự chuyển nhà cung cấp khi lỗi? Đề xuất: **không**; lỗi → lớp 1.
9. Lớp chặn thứ hai: Owner tự đặt trong bảng điều khiển từng nhà cung cấp; **kế hoạch không đề xuất số tiền** (số tiền là của Owner). Việc nên làm, không kèm số: OpenRouter dùng khóa riêng có `limit` với `limit_reset: daily` và bật "chỉ ZDR" (lưu ý ngày của họ đổi lúc 07:00 giờ Việt Nam); Anthropic dùng workspace riêng có trần tháng và nạp trước, RPM thấp; Gemini (nếu câu 2 qua) dùng dự án trả trước. Đề xuất: **Owner đặt các giới hạn này trước khi bật AI thật**; mã không kiểm được và chỉ nhắc trong danh sách việc của Owner.
10. Ai được dùng AI trước khi có thanh toán? Đề xuất: **chỉ nhóm thử ≤ 20 tài khoản trên staging**.

### Owner trả lời mục 12 (5/12, chat)
1. **Thứ tự cổng:** mặc định là OpenRouter. **Owner tự cấu hình trong workspace** thứ tự ưu tiên của danh sách cổng và danh sách model. → S3 thêm bảng/cột thứ tự (cổng và model, có `revision`, chỉ Owner đổi, có nhật ký); S4 registry đọc thứ tự này; S6 có màn sắp xếp (vẽ trên bảng vẽ trước, Owner duyệt). Thứ tự chỉ quyết **cổng nào được chọn để gọi**; việc tự chuyển sang cổng kế tiếp khi lỗi là câu 8 (xem dưới).
2. **Gemini:** vẫn tích hợp và dùng bình thường; Owner nói nhóm học viên hướng tới đã trên 18 tuổi. → S5 không còn điều kiện chờ. Lưu ý giữ nguyên: Owner trả lời câu hỏi tuổi cho nhóm mục tiêu; điều khoản Gemini cấm app có khả năng người dưới 18 truy cập vẫn là rủi ro pháp lý của Owner (ghi ở mục 11); chặn gói miễn phí (hai xác nhận gắn dấu vân tay khóa) không đổi, vì gói miễn phí dùng dữ liệu để huấn luyện.
3. Đồng ý: sửa chính sách riêng tư, đồng ý AI, Play Data safety trước khi bật thật.
4. Đồng ý: chấp nhận lưu 30 ngày của Anthropic cho nhóm thử staging; Owner hỏi ZDR.
5. **Model đang cấu hình trên staging** (đọc chỉ-đọc `private.ai_configurations` 5/12): `deepseek/deepseek-v4.1-flash-1017`, `enabled=false`, `max_output_tokens` 320, mỗi người 10 lượt/ngày, toàn hệ thống 100 lượt/ngày, phiên bản 2, cập nhật 27/11. Đây là model Owner chọn (DeepSeek v4.1 flash); giá vẫn lấy từ OpenRouter `/models/user` khi chạy, không hardcode.
6. Đồng ý: ngày theo 0 giờ Việt Nam, lượt Owner có tính, thiếu token → xấu nhất, giá cũ hơn 30 ngày thì chặn, đệm 1,2.
7. Đồng ý: hết ngân sách thì lặng lẽ dùng lớp 1.
8. **Chưa trả lời.** Giữ mặc định đề xuất (không tự chuyển nhà cung cấp; lỗi → lớp 1) trong lúc code; hỏi lại Owner khi xong S4, vì Owner đã chọn "danh sách ưu tiên" và có thể muốn thử cổng kế tiếp khi lỗi.
9. Đồng ý: Owner tự đặt giới hạn trong bảng điều khiển từng nhà cung cấp trước khi bật AI thật; kế hoạch không đề xuất số tiền.
10. Đồng ý: chỉ nhóm thử ≤ 20 tài khoản trên staging.

Trạng thái migration staging đọc lại 5/12: chuỗi từ `20260925160352` đến `20261203141401` (có `20261007174155`), không có phiên bản chỉ-có-trên-remote; kiểm trôi của S3 vẫn bắt buộc khi áp.

Thao tác ra ngoài, mỗi cái cần Owner yêu cầu trong task đó: đọc trạng thái migration/cấu hình staging; áp migration S3 lên `mcy-staging`; deploy Edge `mcy-ai-assistant` và `owner-control-plane`; Owner tự đặt secret; bật `ai_configurations.enabled`; thử thật có trần; push `origin/main`. Owner duyệt bảng vẽ màn AI (S6), chữ đồng ý 3b và từ dừng (S8/S9), danh mục bài cho AI (S7).

## Progress
- [x] Điều tra chỉ đọc mã hiện có (OpenRouter, cổng, RPC, test, 7 GAP) — 03/12
- [x] Đối chiếu nghiên cứu `plans/backlog/2026-12-05-ai-providers-research.md` — 03/12
- [x] Owner trả lời mục 12 (9/10 câu; câu 8 chưa trả lời, giữ mặc định) — 05/12
- [x] Đọc chỉ-đọc cấu hình AI + trạng thái migration staging — 05/12
- [x] S0 chuẩn hoá chữ an toàn — 04/12, nhánh `claude/ai-gateway-adapters`: `aiSafety.ts` đọc chữ đã chuẩn hoá (NFKC/NFC, bỏ ký tự vô hình, gộp mọi khoảng trắng) và bản bỏ dấu; GAP 4 thành test bắt buộc; test biến thể trong `ai-safety-boundaries.test.mjs`
- [x] S1 giao diện nhà cung cấp + OpenRouter không đổi hành vi — 04/12, nhánh `claude/ai-gateway-adapters`: `_shared/aiProviders/` (`types.ts`, `errors.ts` mã lỗi ổn định, `boundedJson.ts` bộ đọc có giới hạn dời từ `openRouter.ts`, `openrouter.ts` adapter + danh mục model, `registry.ts` chọn theo id); `openRouter.ts` chỉ tái xuất; `practiceAssistant.ts` gọi qua adapter, cùng thân yêu cầu, cùng mã phản hồi; test cũ xanh không sửa kỳ vọng; test adapter `tests/ai-provider-openrouter.test.mjs` (`npm run test:ai-providers`, trong suite `unit`). Mới: 402 và 403 `openrouter_key_limit` → `provider_spend_limit` (học viên vẫn thấy 503). `finish_reason` chưa kiểm (giữ như cũ, câu hỏi mở)
- [x] S2 adapter Anthropic — 04/12, nhánh `claude/ai-gateway-adapters`: `_shared/aiProviders/anthropic.ts` (fetch thô, ghim `anthropic-version: 2026-10-21`, khóa ở `x-api-key`; thân chỉ `model`, `max_tokens`, `system`, `messages` (tin cuối là `user`), `output_config.format` json_schema + `effort:"low"`, `thinking:{type:"disabled"}`; không bao giờ `temperature`/`top_p`/`top_k`; chọn khối `type:"text"`; `refusal` → `provider_refused` giữ `usage`; `max_tokens` → `provider_truncated`; `pause_turn`, `model_context_window_exceeded`, lạ → `invalid_model_output`; 529/5xx/429 tốc độ → `provider_unavailable`; 429 `enforced_spend_limit_reached`, 400 "…API usage limits", 402 → `provider_spend_limit`; token vào = input + cache tạo + cache đọc; giữ `request_id` đã kiểm mẫu; `GET /v1/models?lifecycle=active` có phân trang ≤10 trang, chỉ giữ model có `structured_outputs`, `thinking.types.disabled`, `effort.low`); thêm vào `registry.ts`; test `tests/ai-provider-anthropic.test.mjs` (16, trong `npm run test:ai-providers`). Chuỗi dài vẫn do máy chủ kiểm (360/2 000 ký tự). Gọi thật: CHƯA CHẠY; 402 → trần chi tiêu là suy đoán (CHƯA XÁC MINH)
- [x] S3 migration nháp + PGlite — 04/12 (giờ máy), nhánh `claude/ai-gateway-budget-migration`: `supabase/migrations/20261203183103_ai_providers_and_budget.sql` (CHƯA áp; đổi tên theo phiên bản remote khi áp ở S10) + `tests/ai-budget-rehearsal.cjs` 14/14 PASS sau khi sửa theo rà soát R3 (giữ lại lần gọi lặp chỉ khi khoản giữ còn mở; giá đổi quá 5 lần hoặc giữ nguyên giá với ngày mới phải có xác nhận của Owner, không cài trần tiền; đọc giờ thật sau khi giữ khoá; trigger sổ chỉ cho đóng khoản giữ qua RPC settle; kiểm trôi thêm cột và vị trí khoá) (`MCY_PGLITE_MODULE_PATH=<thư mục pglite> npm run test:ai-budget-rehearsal`; không nằm trong run-suite vì cần PGlite). Trần tiền tối đa: chờ Owner. Một kết nối PGlite không chứng minh được chạy song song: hai yêu cầu cùng lúc trên staging là CHƯA CHẠY. Áp S3 cùng lúc với S4 (Edge hiện tại từ chối khi max tokens > 512 và chưa đọc `provider`).
- [ ] S4 nối Edge + ngân sách
- [x] S5 adapter Gemini (Owner cho phép 5/12) — 04/12, nhánh `claude/ai-gateway-adapters`: `_shared/aiProviders/gemini.ts` (chỉ `generateContent` v1beta, fetch thô; khóa chỉ ở header `x-goog-api-key`, không bao giờ trong URL; thân `systemInstruction`, `contents` (user), `generationConfig` = `responseMimeType` JSON + `responseJsonSchema` + `maxOutputTokens` + `candidateCount:1`; không `temperature`/`topP`/`topK`/`thinkingConfig`; `promptFeedback.blockReason`, không ứng viên, không chữ, `finishReason` khác `STOP` → `provider_blocked`; `MAX_TOKENS` → `provider_truncated`; 402 → `provider_spend_limit`; 429/403/5xx → `provider_unavailable`; 400 mã `safety`/`prohibited_content`/`blocklist` hoặc "Input blocked" → `provider_blocked`; token ra = max(candidates + thoughts, total − prompt), thiếu → null; danh sách `GET /v1beta/models` phân trang ≤10 trang, bỏ tiền tố `models/`, chỉ model có `generateContent`, loại biến thể tts/image/live/audio/embedding/native); `fingerprint.ts` (12 hex đầu SHA-256 của khóa); bộ mô tả Gemini đòi hai xác nhận `privacy` + `paid_tier_no_logs` (chặn gói miễn phí, S4 thực thi); thêm vào `registry.ts`; test `tests/ai-provider-gemini.test.mjs` (14, trong `npm run test:ai-providers`). Gọi thật: CHƯA CHẠY; dạng phản hồi bị chặn/dạng lỗi/cách đếm thinking của `generateContent` vẫn CHƯA XÁC MINH (mã đóng an toàn khi gặp dạng lạ)
- [ ] S6 bảng vẽ → màn Owner
- [ ] S7 lớp 2 với danh mục Owner duyệt
- [ ] S8 lớp 3a trên máy
- [ ] S9 lớp 3b + đồng ý mới
- [ ] S10 đưa lên theo lệnh Owner
