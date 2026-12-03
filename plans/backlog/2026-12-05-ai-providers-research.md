# Nghiên cứu nhà cung cấp AI: Anthropic trực tiếp, Gemini trực tiếp, OpenRouter (tra cứu 3/12/2026)

Trạng thái: **tài liệu nghiên cứu, không phải quyết định**. Không có mã nào được sửa, không gọi API nào, không dùng khóa nào.
Mọi thông tin dưới đây lấy từ trang tài liệu chính thức của nhà cung cấp, **tra cứu 3/12/2026**. Chỗ không xác minh được ghi **CHƯA XÁC MINH**.

Quy ước:
- Mỗi sự kiện kèm thẻ nguồn như `[A5]`; bảng nguồn ở mục 0 (mọi nguồn đều tra cứu 3/12/2026).
- **Giá, hạn mức, tên model là quan sát có ngày, không phải quy tắc.** Chúng đổi theo tháng. Kiểm lại ở đúng trang ghi trong mục 0 trước khi nhập vào bảng giá của hệ thống.
- Cách tra cứu: công cụ web-fetch đọc trang rồi tóm lược; trang rất dài (ví dụ tham chiếu Messages API của Anthropic hơn 1,3 triệu ký tự) chỉ đọc được phần đầu và các đoạn cần. Các số liệu quyết định (giá, mốc lưu trữ dữ liệu, mã lỗi) nên được người triển khai mở lại trang gốc đối chiếu một lần nữa.
- Mã hiện tại của MCY (đọc, không sửa): `supabase/functions/_shared/aiAssistant.ts` và `practiceAssistant.ts` gọi OpenRouter với `response_format: json_schema` (strict), `temperature`, `max_tokens` 64 đến 512, `provider: { require_parameters: true, data_collection: "deny", zdr: true, allow_fallbacks: false }`, đọc `usage.prompt_tokens` / `completion_tokens`; thiếu usage thì coi là lỗi (`usage_unavailable`). `openRouter.ts` lấy danh sách model từ `GET /api/v1/models/user`.

## 0. Bảng nguồn (tất cả tra cứu 3/12/2026)

| Thẻ | URL |
|---|---|
| A1 | https://platform.claude.com/docs/en/api/messages |
| A2 | https://platform.claude.com/docs/en/build-with-claude/structured-outputs |
| A3 | https://platform.claude.com/docs/en/about-claude/models/overview |
| A4 | https://platform.claude.com/docs/en/models/haiku-5-5/overview |
| A5 | https://platform.claude.com/docs/en/about-claude/pricing |
| A6 | https://platform.claude.com/docs/en/api/versioning |
| A7 | https://platform.claude.com/docs/en/models/haiku-5-5/migration-guide |
| A8 | https://platform.claude.com/docs/en/api/errors |
| A9 | https://platform.claude.com/docs/en/api/rate-limits |
| A10 | https://platform.claude.com/docs/en/build-with-claude/handling-stop-reasons |
| A11 | https://platform.claude.com/docs/en/api/models/list |
| A12 | https://platform.claude.com/docs/en/manage-claude/authentication |
| A13 | https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-haiku-5-5 |
| A14 | https://platform.claude.com/docs/en/manage-claude/api-and-data-retention |
| A15 | https://www.anthropic.com/supported-countries |
| A16 | https://platform.claude.com/docs/en/build-with-claude/token-counting |
| A17 | https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data |
| A18 | https://platform.claude.com/docs/en/build-with-claude/refusals-and-fallback |
| A19 | https://platform.claude.com/docs/en/api/messages/create (đoạn Response/usage) |
| A20 | https://platform.claude.com/docs/en/manage-claude/workspaces |
| G1 | https://aistudio.google.com/docs/pricing (trước đó `ai.google.dev/gemini-api/docs/pricing` chuyển hướng 301 về đây) |
| G2 | https://aistudio.google.com/docs/terms |
| G3 | https://aistudio.google.com/docs/billing |
| G4 | https://aistudio.google.com/docs/rate-limits |
| G5 | https://aistudio.google.com/docs/available-regions |
| G6 | https://aistudio.google.com/api-reference/generate-content |
| G7 | https://aistudio.google.com/docs/structured-output |
| G8 | https://aistudio.google.com/docs/thinking |
| G9 | https://aistudio.google.com/docs/api-key |
| G10 | https://aistudio.google.com/docs/safety-settings |
| G11 | https://aistudio.google.com/api-reference/models |
| G12 | https://aistudio.google.com/docs/quickstart |
| G13 | https://aistudio.google.com/docs/migrate-to-interactions |
| G14 | https://aistudio.google.com/docs/troubleshooting |
| G15 | https://aistudio.google.com/docs/usage-policies (giám sát lạm dụng) |
| G16 | https://aistudio.google.com/docs/logs-policy |
| G17 | https://aistudio.google.com/docs/api-errors |
| G18 | https://aistudio.google.com/docs/models |
| G19 | https://aistudio.google.com/api-reference/interactions-api |
| G20 | https://aistudio.google.com/docs/interactions |
| O1 | https://openrouter.ai/docs/api-reference/limits |
| O2 | https://openrouter.ai/docs/guides/routing/provider-selection |
| O3 | https://openrouter.ai/docs/guides/features/zdr |
| O4 | https://openrouter.ai/docs/guides/overview/auth/management-api-keys |
| O5 | https://openrouter.ai/docs/api/api-reference/models/list-models-filtered-by-user-provider-preferences-privacy-settings-and-guardrails |
| O6 | https://openrouter.ai/pricing |

Lưu ý: tài liệu Gemini đã chuyển sang "Interactions API" làm API khuyến nghị; `generateContent` vẫn được hỗ trợ đầy đủ, không có ngày ngừng [G13]. Nhiều trang Gemini (structured output, thinking, safety, lỗi) hiện mô tả Interactions API, **không phải** `generateContent`; chỗ nào chỉ có tài liệu Interactions thì ghi rõ.

---

## 1. Anthropic Claude API (Messages API)

### 1.1 Kết nối, xác thực, phiên bản
| Mục | Quan sát | Nguồn |
|---|---|---|
| Endpoint | `POST https://api.anthropic.com/v1/messages` | A1, A16 (ví dụ cURL dùng `api.anthropic.com`) |
| Header bắt buộc | `x-api-key: <khóa>`, `content-type: application/json`, `anthropic-version: <phiên bản>` | A16 (ví dụ cURL), A6 ("you must send an `anthropic-version` request header") |
| Phiên bản mới nhất | `2026-10-21`; phiên bản cũ `2023-06-01` vẫn nằm trong lịch sử | A6 |
| Header tùy chọn | `anthropic-workspace-id` (chỉ cần khi khóa thuộc nhiều workspace) | A1, A11 |
| Biến thể auth | Ví dụ `GET /v1/models` dùng `Authorization: Bearer`, ví dụ count_tokens dùng `x-api-key`; trang xác thực nói có token ngắn hạn (CLI, WIF, App Attest) và khóa Developer API | A11, A16, A12 |
| Không gọi từ trình duyệt | Khóa chỉ nên ở backend; yêu cầu có header `Origin` bị coi là từ trình duyệt; tổ chức có ZDR thì CORS bị chặn (401) | A12 |

### 1.2 Ép đầu ra JSON nghiêm ngặt
- Cách hiện hành: **structured outputs** qua `output_config.format = { "type": "json_schema", "schema": {...} }`. `output_format` chỉ là tên tham số của SDK, không phải trường trên dây. Ví dụ API không dùng header beta. Haiku 5.5 (`claude-haiku-5-5`) nằm trong danh sách model hỗ trợ [A2].
- Giới hạn JSON schema: `additionalProperties` phải là `false`; hỗ trợ `enum`, `const`, `required`, `$ref`; **không hỗ trợ** `minLength`/`maxLength`, `minimum`/`maximum`, `oneOf`, đệ quy; `minItems` chỉ 0 hoặc 1. Schema không hỗ trợ trả 400 [A2]. Hệ quả cho MCY: giới hạn "≤360 ký tự" **không thể** đặt trong schema; phải nêu trong prompt và kiểm lại ở máy chủ (như đang làm). Chọn id bài (lớp 2) bằng `enum` thì được hỗ trợ.
- Cũng có `strict: true` trên tool (cùng cơ chế ngữ pháp) [A2]. Tài liệu không nói rõ cái nào "tốt nhất"; với một câu trả lời cuối là JSON, `output_config.format` là cách trực tiếp. (Nhận định này là suy luận từ mô tả hai tính năng, không phải khuyến nghị nguyên văn của tài liệu.)
- Khi `stop_reason` là `max_tokens` hoặc `refusal`, đầu ra có thể không khớp schema; tài liệu cũ yêu cầu kiểm `stop_reason` trước khi parse [A10 (suy luận của công cụ tóm lược; trang structured-outputs không đọc được phần refusal)]. Mục "refusal với structured outputs" trong A2: **CHƯA XÁC MINH**.
- Lưu ý prompt: Haiku 5.5 có thể từ chối với loại `reasoning_extraction` nếu prompt hoặc schema yêu cầu model viết lại suy luận (ví dụ trường `reasoning` trong JSON). Schema của MCY chỉ nên có `reply` / `status` / `sessionId`, **không** có trường lập luận [A13, A18].

### 1.3 Tham số bị bỏ hoặc hạn chế (quan trọng, mã hiện tại sẽ vỡ nếu không chỉnh)
- Với `anthropic-version: 2026-10-21`, **`temperature`, `top_p`, `top_k` bị xóa; gửi bất kỳ tham số nào trong ba tham số này trả 400 trên mọi model** [A6]. Trang Haiku 5.5 cũng ghi "omit `temperature`, `top_p`, and `top_k`" [A4, A7]. MCY đang gửi `temperature` (≤0.7) cho OpenRouter: bộ chuyển đổi Anthropic phải **không** gửi tham số này.
- Prefill (lượt `assistant` cuối) bị 400 trên Haiku 5.5; `messages` phải kết thúc bằng lượt `user` [A7].
- **Thinking**: mặc định là adaptive (bật). Token suy nghĩ **tính vào `max_tokens`** và được tính tiền như output; `max_tokens` nhỏ có thể dừng ở `stop_reason: "max_tokens"` sau khối `thinking` mà chưa có text [A7]. Điều khiển bằng `output_config.effort` (`low` rẻ và nhanh nhất, mặc định `medium`) [A13]. Có thể tắt bằng `thinking: {"type":"disabled"}` ở mức `low`, `medium`, `high` (400 ở `xhigh`/`max`) [A13]; với `thinking` tắt hoặc effort thấp, tài liệu cảnh báo văn bản "giống suy luận" có thể lọt vào câu trả lời [A13] (liên quan chất lượng trả lời; nên kiểm bằng đánh giá riêng).
- Mặc định `thinking` trả khối `thinking` rỗng (chỉ có chữ ký); phải chọn khối theo `type`, không lấy khối đầu tiên [A7].
- Tokenizer mới (từ Claude 4.7 trở đi, gồm Haiku 5.5): cùng văn bản ra nhiều hơn khoảng 30% token so với Haiku 4.5 [A4, A5]. Đếm lại bằng đúng model.
- `max_tokens` tối đa 128K ở Haiku 5.5 [A4]; MCY dùng 64 đến 512 nên không vướng.

### 1.4 Hình dạng phản hồi và `usage`
- Trường chính: `id`, `type`, `role`, `content[]` (khối theo `type`), `model`, `stop_reason`, `stop_sequence`, `stop_details`, `usage` [A19].
- `usage`: `input_tokens`, `output_tokens`, `cache_creation_input_tokens`, `cache_read_input_tokens`, `cache_creation`, `output_tokens_details.thinking_tokens`, `service_tier`, `inference_geo`, `speed`, `server_tool_use`. **Tổng input = `input_tokens` + `cache_creation_input_tokens` + `cache_read_input_tokens`**; `output_tokens` là tổng bao gồm token suy nghĩ và là số dùng để tính tiền [A19].
- `stop_reason`: `end_turn`, `max_tokens`, `stop_sequence`, `tool_use`, `pause_turn`, `refusal`, `model_context_window_exceeded` [A10, A19].
- **`refusal`**: HTTP 200, không phải lỗi; `content` rỗng; `stop_details.category` là một trong `cyber`, `bio`, `frontier_llm`, `reasoning_extraction`, `general_harms` hoặc `null`. Một lần từ chối trước khi có đầu ra **bị tính tiền** với `bio`, `frontier_llm`, `reasoning_extraction` (không tính với `cyber`, `general_harms`, `null`); từ chối giữa dòng tính input và output đã phát. Haiku 5.5 **không có fallback phía máy chủ**; gửi lại cùng yêu cầu thường lại bị từ chối [A18, A13]. Việc phải làm: kiểm `stop_reason === "refusal"` riêng; giám sát vì lỗi 5xx không bắt được nó.
- `max_tokens`: coi là bị cắt; đừng ghi nhận như câu trả lời hợp lệ.

### 1.5 Danh sách model và đếm token
- `GET /v1/models` (header `anthropic-version`, xác thực): tham số `limit` (1 đến 1000, mặc định 20), `after_id`, `before_id`, `lifecycle` (`active`/`deprecated`/`retired`). Mỗi model: `id`, `display_name`, `created_at`, `type`, `lifecycle`, `deprecated_at`, `retires_at`, `line` (`haiku`/`sonnet`/`opus`/`fable`/`mythos`), `max_input_tokens`, `max_tokens`, `capabilities` (có `structured_outputs`, `effort`, `thinking.types.*`); phân trang bằng `first_id`, `last_id`, `has_more` [A11]. **Không có trường giá** trong phản hồi: bảng giá phải tự giữ.
- `POST /v1/messages/count_tokens`: nhận cùng cấu trúc như tạo message, trả `{ "input_tokens": n }`, **miễn phí**, giới hạn riêng (Start 5.000 RPM; Build 10.000; Scale 20.000), là **ước lượng**, không dùng cache; đủ điều kiện ZDR (loại trừ Covered Models) [A16].
- Prompt caching: với Haiku 5.5, độ dài tối thiểu để cache là 512 token [A4]; yêu cầu MCY 300 đến 600 token nên lợi ích không đáng kể (giá đọc cache $0,01/MTok so với $0,10 [A5]).

### 1.6 Lỗi, giới hạn tốc độ, kích thước
- Mã HTTP: 400 `invalid_request_error`, 401 `authentication_error`, 402 `billing_error`, 403, 404, 409, 413 `request_too_large`, 429 `rate_limit_error`, 500 `api_error`, 504 `timeout_error`, **529 `overloaded_error`** ("API tạm thời quá tải", xảy ra khi lưu lượng cao toàn hệ thống) [A8].
- Dạng lỗi: `{"type":"error","error":{"type","message","details?":{"error_code"}},"request_id":"req_..."}` [A8]. Ghi `request_id` để truy vết.
- Header `x-should-retry` (true/false) và `retry-after`; SDK thử lại 408, 409, 429 và 5xx; không dùng SDK thì tự theo hai header này kèm backoff và giới hạn lần thử [A8].
- Giới hạn kích thước: Messages API 128 MB (413 do Cloudflare trả trước khi tới máy chủ API) [A8]; không phải ràng buộc với MCY.
- Giới hạn tốc độ: RPM, ITPM (chỉ tính token không cache), OTPM; thuật toán token bucket. Bậc **Start**, Haiku 5.5: 4.000 RPM, 2.000.000 ITPM, 400.000 OTPM; Build 10.000/5.000.000/1.000.000; Scale 13.000/10.000.000/2.000.000. Tổ chức mới có thể bắt đầu ở bậc **Evaluation** với giới hạn thấp hơn (số cụ thể: **CHƯA XÁC MINH**) [A9].
- **429 có hai nghĩa khác nhau**: (a) vượt giới hạn tốc độ (có `retry-after`, thử lại được); (b) chạm trần chi tiêu tháng của bậc (`error.details.error_code = "enforced_spend_limit_reached"`, **không có `retry-after`, thử lại vô ích đến 00:00 UTC ngày 1 tháng sau**); còn `ramp_limit_exceeded` khi tăng lưu lượng đột ngột [A9, A8].
- Header giới hạn: `anthropic-ratelimit-{requests|tokens|input-tokens|output-tokens}-{limit|remaining|reset}`, `retry-after` [A9]. Phản hồi có header `anthropic-workspace-id` [A9].
- Gọi từ Supabase Edge (Deno `fetch`) hoặc người dùng ở Việt Nam: tài liệu không nêu yêu cầu đặc biệt nào ngoài header ở 1.1. API là HTTPS thường; giới hạn thời gian thực thi của Edge Function thuộc Supabase, **chưa tra cứu: CHƯA XÁC MINH**. Yêu cầu của MCY không streaming, ≤512 token nên không vướng khuyến nghị "dùng streaming cho yêu cầu dài" [A8].

### 1.7 Model và giá (quan sát có ngày 3/12/2026, **không phải quy tắc**; kiểm lại ở A3, A4, A5)
| Model (`id`) | Input $/triệu token | Output $/triệu token | Ghi chú | Nguồn |
|---|---|---|---|---|
| `claude-haiku-5-5` | **0,10** (prompt ≤100.000 token); 0,50 (>100.000) | **0,50** (≤100.000); 2,50 (>100.000) | Nhỏ nhất, "nhanh nhất"; phát hành 7/10/2026; cửa sổ 1M, output tối đa 128K; thinking adaptive; ngừng không sớm hơn 7/10/2027 | A4, A5 |
| `claude-haiku-4-5` (`claude-haiku-4-5-20251001`) | 1 | 5 | Còn dùng được; tokenizer cũ; cửa sổ 200K | A3, A5 |
| `claude-sonnet-5-5` | 2 | 10 | Nhanh; thinking adaptive; không tắt được thinking (Models API báo `disabled.supported=false`) | A3, A5 |
Thêm: Batch API giảm 50% (không phù hợp trả lời tương tác); US-only `inference_geo` nhân 1,1 (mặc định toàn cầu); không có gói miễn phí hay thử nghiệm tự phục vụ, tối thiểu nạp $5 [A5]. Tham số `effort` mặc định `medium` ở Haiku 5.5; Priority Tier không hỗ trợ Haiku 5.5 [A4, A7].

### 1.8 Chính sách dữ liệu
| Câu hỏi | Quan sát | Nguồn |
|---|---|---|
| Thời gian lưu mặc định (API thương mại) | Đầu vào và đầu ra bị xóa khỏi hệ thống trong vòng **30 ngày** kể từ khi nhận hoặc tạo (bản trang ghi ngày 1/7/2026) | A17; A14 ("Conversation content ... is not retained by default" chỉ áp dụng cho nội dung hội thoại theo cam kết ZDR, ngoại trừ Covered Models cần lưu 30 ngày; **hai trang mô tả hơi khác nhau, cần Owner hoặc dev đối chiếu**) |
| Huấn luyện bằng dữ liệu API | "Dữ liệu được giữ lại không bao giờ được dùng để huấn luyện mô hình nếu không có sự cho phép rõ ràng của bạn" | A14 |
| Nội dung bị gắn cờ an toàn | Có thể giữ đến **2 năm** (đầu vào/đầu ra) và điểm phân loại đến 7 năm, kể cả khi có ZDR | A14, A17 |
| Zero data retention (ZDR) | Không lưu prompt/response sau khi trả phản hồi; **yêu cầu qua đội bán hàng của Anthropic** (`claude.com/contact-sales`), bật **theo từng tổ chức**, mỗi tổ chức mới phải bật riêng. Tài khoản nhỏ có được cấp hay không: **CHƯA XÁC MINH** | A14 |
| ZDR với tính năng ta dùng | Messages API: đủ điều kiện; structured outputs: "Yes (qualified)": prompt/output không lưu, chỉ **schema JSON được cache tối đa 24 giờ** kể từ lần dùng cuối; count_tokens đủ điều kiện; Haiku 5.5 không thuộc nhóm "Covered Models" (Fable/Mythos cần lưu 30 ngày) | A14, A2 |
| Vùng khả dụng cho Việt Nam | Trang quốc gia được hỗ trợ **liệt kê Việt Nam** cho "API và nền tảng nhà phát triển"; trang không xác nhận riêng Console | A15 |
| Xử lý dữ liệu cá nhân | Thông tin trong dữ liệu thương mại: Anthropic là bên xử lý (DPA); huấn luyện chỉ khi khách chủ động bật hoặc gửi phản hồi (kết quả tìm kiếm, bản đọc không đầy đủ: **cần đối chiếu Commercial Terms và DPA**) | kết quả tìm kiếm từ privacy.claude.com (A17 và trang liên quan) |

### 1.9 Kiểm soát chi tiêu
- **Không có trần theo ngày.** Hiện có: trần chi tiêu **hàng tháng** theo tổ chức và theo workspace (đặt ở Console, không vượt trần bậc; Start $500, Build $1.000, Scale $200.000 mỗi tháng) [A9, A20]. Gặp trần do mình đặt: **HTTP 400** `invalid_request_error`, thông điệp bắt đầu bằng "You have reached your specified API usage limits" (hoặc "workspace API usage limits") [A9]. Gặp trần bậc: 429 như ở 1.6.
- Giới hạn tốc độ theo workspace (RPM/ITPM/OTPM) cũng đặt được, kể cả bằng Rate Limits API [A9, A20]. Thông báo email khi chi tiêu đạt mức chọn (nếu Anthropic thu tiền trực tiếp) [A20].
- Mua tín dụng trả trước tối thiểu $5; hành vi khi hết số dư (mã lỗi, có tự nạp lại): **CHƯA XÁC MINH** (mã 402 `billing_error` có trong danh sách lỗi nhưng điều kiện cụ thể không đọc được) [A5, A8].
- Theo dõi chi tiêu: có Usage and Cost Analytics API và báo cáo theo workspace (đã thấy tên trang; **chưa đọc chi tiết, CHƯA XÁC MINH** về độ trễ số liệu) [A20].

---

## 2. Google Gemini API (Google AI Studio)

### 2.1 Endpoint, khóa, API nào
- `generateContent`: `POST /v1beta/models/{model}:generateContent`; trang tham chiếu chỉ hiển thị **v1beta**, không thấy `v1` [G6]. Tài liệu hiện khuyến nghị **Interactions API** (`POST https://generativelanguage.googleapis.com/v1beta/interactions`, header `Api-Revision: 2026-05-20`) cho dự án mới; `generateContent` "vẫn được hỗ trợ đầy đủ", không có ngày ngừng [G12, G13].
- Khóa: header `x-goog-api-key: <khóa>` (ví dụ chính thức); tham số `?key=` **không được tài liệu nhắc, CHƯA XÁC MINH**; nên dùng header để khóa không rơi vào nhật ký URL [G9, G12]. Khuyến nghị bảo mật của Google: coi khóa như mật khẩu, không đưa vào mã nguồn/client, lưu ở kho bí mật, đặt "Restrict to Gemini API only", đặt cảnh báo billing; "run a backend proxy server" [G9]. Hạn chế theo IP/ứng dụng cho khóa gọi từ Supabase Edge (IP ra không cố định): **CHƯA XÁC MINH**.
- Gọi bằng `fetch` thường từ Deno: tài liệu không nêu yêu cầu đặc biệt (là REST HTTPS); không thử thực tế: **CHƯA XÁC MINH bằng thử nghiệm**.

### 2.2 Đầu ra JSON có cấu trúc
- Với `generateContent`: `generationConfig.responseMimeType = "application/json"` và `generationConfig.responseJsonSchema` (trang tham chiếu nêu `responseJsonSchema`, không liệt kê `responseSchema` trong các trường cấu hình) [G6].
- Từ khóa schema hỗ trợ (theo tài liệu Interactions, trường `response_format`): `type`, `title`, `description`, `properties`, `required`, `additionalProperties`, `enum`, `format`, `minimum`, `maximum`, `items`, `prefixItems`, `minItems`, `maxItems`. **`minLength`, `maxLength`, `uniqueItems`... bị bỏ qua (không enforce)**; chỉ `minItems`/`maxItems` được enforce. Schema quá phức tạp trả `400 INVALID_ARGUMENT`. Đầu ra đúng cú pháp JSON nhưng "không nhất thiết đúng ngữ nghĩa", luôn kiểm giá trị ở ứng dụng [G7]. Tức là giới hạn 360 ký tự cũng phải kiểm ở máy chủ. Mức hỗ trợ tương ứng cho `generateContent`: **CHƯA XÁC MINH** (tài liệu hiện chỉ mô tả bản Interactions).

### 2.3 `generationConfig`, thinking, `usageMetadata`
- Trường: `temperature`, `maxOutputTokens`, `responseMimeType`, `responseJsonSchema`, `topP`, `topK`, `seed`, `stopSequences`, `candidateCount`, `thinkingConfig.{thinkingBudget, thinkingLevel}` ("thinkingLevel được khuyến nghị cho Gemini 3 trở lên") [G6].
- **Gemini 3.6 trở lên và Gemini 4 bỏ qua `temperature`, `top_p`, `top_k`, và "sẽ trả 400 trong một bản phát hành tương lai"; hãy bỏ các tham số này** [G14]. (Giống Anthropic: bộ chuyển đổi phải theo từng nhà cung cấp, không gửi tham số nhiệt độ.)
- Thinking (theo tài liệu Interactions, `thinking_level`): bật theo mặc định ở hầu hết model; mặc định `gemini-3.8-flash` và `gemini-3.6-flash` là **medium**, `gemini-3.5-flash-lite` và `gemini-3.1-flash-lite` là **minimal**, `gemini-2.5-flash-lite` là **tắt**. `minimal` ("gần như tắt") không hỗ trợ ở `gemini-3.8-flash` và Gemini 4, nên các model đó không thể tắt hẳn thinking. **Token suy nghĩ tính vào `max_output_tokens` và tính tiền theo giá output**; nếu hết hạn mức trong lúc suy nghĩ, phản hồi bị cắt mà vẫn tính tiền; tài liệu khuyên hạ mức thinking thay vì đặt max thấp [G8, G1]. Áp dụng tương ứng cho `thinkingBudget`/`generateContent`: **CHƯA XÁC MINH**.
- `usageMetadata` (generateContent): `promptTokenCount`, `candidatesTokenCount`, `thoughtsTokenCount`, `totalTokenCount`, `cachedContentTokenCount` [G6]. **CHƯA XÁC MINH** `candidatesTokenCount` đã gồm token suy nghĩ hay không; khi tính tiền nên lấy `max(candidates + thoughts, total - prompt)` rồi kiểm lại bằng thử nghiệm. (Interactions: `usage.total_input_tokens`, `total_output_tokens`, `total_thought_tokens`, `total_tokens`, `total_cached_tokens` [G19].)

### 2.4 `finishReason`, lọc an toàn, phản hồi rỗng
- `candidates[].finishReason`: `STOP`, `MAX_TOKENS`, `SAFETY`, `RECITATION`, `LANGUAGE`, `OTHER`, `BLOCKLIST`, `PROHIBITED_CONTENT`, `SPII`, `MALFORMED_RESPONSE`, ... (danh sách dài, có cả giá trị cho hình ảnh và công cụ). `promptFeedback.blockReason`: `SAFETY`, `OTHER`, `BLOCKLIST`, `PROHIBITED_CONTENT`, `IMAGE_SAFETY` [G6].
- Mặc định ngưỡng: **"Off" cho Gemini 2.5 trở lên** (theo trang safety, mô tả Interactions API); các bảo vệ cốt lõi (ví dụ an toàn trẻ em) luôn bật, không chỉnh được. Danh mục: `harassment`, `hate_speech`, `sexually_explicit`, `dangerous_content`, `jailbreak` [G10]. Mặc định riêng của `generateContent`: **CHƯA XÁC MINH**.
- Với Interactions API, nội dung bị chặn trả **HTTP 400** (mã `safety`, `prohibited_content`, `blocklist`, "Input blocked: ...") và "nội dung bị chặn không được trả về" [G10]. Với `generateContent`, hình dạng chính xác của phản hồi bị chặn (200 kèm `promptFeedback`, hoặc `candidates` rỗng): **CHƯA XÁC MINH**; mã phải xử lý cả hai: không có `candidates`, không có text, `finishReason != STOP`, `blockReason` có mặt.
- Văn bản yoga/vùng cơ thể có thể kích hoạt bộ lọc hay không: **CHƯA XÁC MINH** (không tài liệu nào nói). Đầu vào của MCY là mã vùng và id đóng, rủi ro thấp nhưng phải có đường lui (câu trả lời theo luật "Gợi ý").

### 2.5 Danh sách model, lỗi, giới hạn
- `GET /v1beta/models` (và `models.get`): trường `name`, `baseModelId`, `version`, `displayName`, `description`, `inputTokenLimit`, `outputTokenLimit`, `supportedGenerationMethods`, `temperature`, `maxTemperature`, `topP`, `topK`, `thinking` (boolean); trang không ghi tham số phân trang; **không có giá** [G11].
- Mã lỗi chung (theo trang Troubleshooting): 400 không thử lại; 403 `PERMISSION_DENIED` (dự án bị hạn chế, thiếu thanh toán, khóa bị lộ/chặn); 429 `RESOURCE_EXHAUSTED` (thử lại backoff + jitter); 503 `UNAVAILABLE`; 408 và 5xx tạm thời [G14]. Trang lỗi (mô tả Interactions API): `{"error":{"code":"<snake_case>","message":"..."}}`; có `payment_required` 402 (số dư trả trước hết), `quota_exceeded` 429 (hết hạn mức ngày), `rate_limit_exceeded` 429, `service_unavailable` 503, `deadline_exceeded` 504, `failed_precondition` 400 [G17]. Dạng lỗi của `generateContent` (cấu trúc google.rpc hay không): **CHƯA XÁC MINH**.
- Giới hạn: đo bằng RPM, TPM (input), RPD; **theo dự án, không theo khóa**; RPD đặt lại lúc **nửa đêm giờ Thái Bình Dương**; bảng RPM/TPM/RPD cho Flash và Flash-Lite **không có trên trang tài liệu** (xem trang giới hạn trong AI Studio) [G4]. Có thêm **giới hạn chi tiêu trên cửa sổ trượt 10 phút**: Free không áp dụng, Tier 1 $10, Tier 2 $200, Tier 3 $200 (tùy lịch sử thanh toán); đạt thì trả `429 RESOURCE_EXHAUSTED` [G4].
- Khu vực: **Việt Nam có trong danh sách** quốc gia/vùng khả dụng; trang không phân biệt bậc miễn phí và trả phí theo nước [G5]. Điều khoản yêu cầu từ 18 tuổi, và không dùng Dịch vụ trong "API Client" nhắm tới hoặc có khả năng được người dưới 18 tuổi truy cập; dịch vụ dành cho "mục đích chuyên nghiệp hoặc kinh doanh, không phải tiêu dùng" [G2]. **Câu hỏi cho Owner** (xem mục 7).

### 2.6 Model và giá nhóm Flash/Flash-Lite (quan sát có ngày 3/12/2026, **không phải quy tắc**; kiểm lại ở G1, G18)
Giá theo triệu token, bậc trả phí, mức chuẩn, văn bản; "giá output đã gồm token suy nghĩ" [G1].
| Model | Input | Output | Trạng thái theo trang | Dùng dữ liệu cải thiện sản phẩm (Free / Paid) |
|---|---|---|---|---|
| `gemini-3.8-flash` | $0,75 đến hết 31/12/2026; $1,50 từ 1/1/2027 | $3,75 đến hết 31/12/2026; $7,50 từ 1/1/2027 | Hiện hành, ổn định | Có / Không |
| `gemini-3.6-flash` | như trên | như trên | "thế hệ trước", ổn định | Có / Không |
| `gemini-3.5-flash-lite` | $0,30 | $2,50 | Hiện hành, ổn định | Có / Không |
| `gemini-3.1-flash-lite` | $0,25 (văn bản) | $1,50 | Hiện hành, ổn định | Có / Không |
| `gemini-2.5-flash-lite` | $0,10 (văn bản) | $0,40 | Chưa ngừng, "phục vụ đến khi có thông báo"; trang models nói chỉ cho người đã từng dùng 2.5 | Có / Không |
| `gemini-2.5-flash` | n/a | n/a | **Đã ngừng**, yêu cầu được chuyển sang `gemini-3.5-flash-lite` | n/a |
Nguồn: G1, G18. Trang giá bị cắt, có thể còn model khác chưa đọc.

### 2.7 Chính sách dữ liệu (quan trọng)
| Mục | Free (Unpaid Services) | Paid (có Cloud Billing đang hoạt động) | Nguồn |
|---|---|---|---|
| Dùng prompt/đầu ra để cải thiện sản phẩm Google | **Có** ("provide, improve, and develop Google products and services and machine learning technologies") | **Không** | G2, G1 |
| Người đọc/ghi chú | **Có thể**: người duyệt có thể đọc và chú thích đầu vào/đầu ra (đã tách khỏi tài khoản/khóa/dự án) | Không nhắc trong điều khoản | G2 |
| Cảnh báo của Google | "Do not submit sensitive, confidential, or personal information to the Unpaid Services" | n/a | G2 |
| Ghi nhật ký giám sát lạm dụng | Prompt, ngữ cảnh và đầu ra được giữ **55 ngày** để phát hiện vi phạm chính sách; không dùng huấn luyện (trừ mô hình thực thi chính sách); **người của Google được ủy quyền có thể truy cập để duyệt**; trang **không phân biệt free/paid và không nhắc ZDR hay cách từ chối** | giống cột trái | G15 |
| Điều khoản Paid ghi | n/a | Prompt/response được ghi "trong thời gian giới hạn" chỉ để phát hiện lạm dụng và nghĩa vụ pháp lý (không nêu số ngày ở trang điều khoản) | G2 |
| Nhật ký dự án (logs) | n/a | Mặc định bật cho **mọi lệnh Interactions API** và cho **`generateContent` trong dự án tạo từ 26/10/2026**; giữ tối đa **55 ngày** (chỉnh 7/14/28/55 ngày); riêng tư trong dự án; chỉ dùng cải thiện sản phẩm nếu bạn chia sẻ dataset hoặc vào Contributor Tier; chủ dự án tắt/bật được ở trang Logs trong AI Studio | G16 |
| Interactions API `store` | Mặc định `store=true`; lưu 1 ngày (Free) | Lưu **55 ngày** (Paid); chỉnh 7/14/28/55; `store=false` để tắt | G20, G13 |
| Cloud Billing liên kết có đổi điều khoản không | | **Có**: Gemini API là Paid Service "chỉ khi truy cập qua Cloud Project gắn với tài khoản billing đang hoạt động"; AI Studio cũng thành Paid nếu có ít nhất một dự án API đã bật billing | G2, G3 |
| EEA/Anh/Thụy Sĩ | Chỉ được cung cấp API Client tới người dùng ở đó khi dùng Paid | | G2 |
- ZDR chính thức cho Gemini API (AI Studio) **không thấy trong các trang đã đọc: CHƯA XÁC MINH**.
- Grounding with Google Search lưu 30 ngày (không dùng ở MCY) [G2].

### 2.8 Kiểm soát chi tiêu
- Mặc định tài khoản mới ở Free; lên Paid bằng cách liên kết Cloud Billing; **mặc định mới là trả trước (Prepay)**: mua tín dụng tối thiểu **$5**, số dư tối đa $5.000, hết hạn sau 12 tháng, thường không hoàn tiền, trừ tiền "gần thời gian thực" [G3].
- **Số dư trả trước về $0 là điểm dừng cứng thực tế**: "all API keys in all projects linked to that billing account will stop working simultaneously", lỗi **HTTP 402**; có độ trễ xử lý khoảng 10 phút nên có thể vượt; batch/agent có thể vượt số dư [G3]. Không theo ngày.
- Trần tháng theo bậc (Tier 1 $250/tháng, Tier 2 $2.000, Tier 3 $20.000 đến 100.000+): chạm thì dịch vụ **tạm dừng cho mọi dự án** của tài khoản billing đến ngày 1 tháng sau [G3].
- **Trần chi tiêu theo dự án: hàng tháng, "Experimental", phạm vi hạn chế**; khi chạm thì làm gì (từ chối yêu cầu? mã lỗi?) **tài liệu không nói: CHƯA XÁC MINH**; không phủ tài khoản hóa đơn (Invoiced); có thể vượt do độ trễ ~10 phút [G3].
- Ngân sách/cảnh báo: trang api-key khuyên "đặt cảnh báo billing trong Google Cloud console" [G9]; trang billing không nêu ngân sách hay cảnh báo cụ thể [G3]. Cảnh báo ngân sách Google Cloud là **chỉ cảnh báo, không dừng cứng** là hiểu biết chung chưa tra cứu: **CHƯA XÁC MINH** từ tài liệu Google.
- **Không có trần theo ngày.**

---

## 3. OpenRouter (cổng hiện tại)

| Câu hỏi | Quan sát | Nguồn |
|---|---|---|
| Hạn mức tín dụng cấp khóa có chu kỳ đặt lại | Khóa có `limit` (tín dụng); đặt lại định kỳ qua `limit_reset` với giá trị `daily` / `weekly` / `monthly` (ví dụ `limit_reset: 'daily'` ghi "reset limit every day at midnight UTC"); cửa sổ tuần bắt đầu thứ Hai; **chu kỳ ngày theo 00:00 UTC**, tức 07:00 giờ Việt Nam, **không** trùng ngày của Owner | O4, O1 |
| `GET /api/v1/key` | `https://openrouter.ai/api/v1/key`: `label`, `limit` (null nếu không giới hạn), `limit_remaining`, `limit_reset`, `usage`, `usage_daily`, `usage_weekly`, `usage_monthly` (ngày/tuần/tháng UTC hiện tại), `byok_usage*`, `include_byok_in_limit`, `is_free_tier`, `free_model_daily_requests`, `budgets`, `effective_budget` | O1 |
| Có phải dừng cứng | Có: khi `limit_remaining` cạn, yêu cầu bị từ chối với **402** và `error.metadata.limit_source = openrouter_key_limit`; cùng trang cũng nhắc 403 cho cùng nguồn: **trang không nhất quán, cần thử thực tế trên staging** | O1 |
| `/models/user` trả giá không | **Có**: mỗi model có `pricing.prompt` và `pricing.completion` (chuỗi), cùng `request`, `image`, `audio`, `web_search`..., `id`, `name`, `context_length`, `supported_parameters`, `top_provider.max_completion_tokens`; danh mục đã lọc theo tùy chọn nhà cung cấp, quyền riêng tư và guardrail của khóa | O5 |
| `provider.data_collection` | Mặc định `"allow"` (cho phép nhà cung cấp "lưu dữ liệu không tạm thời và có thể huấn luyện"); `"deny"` chỉ dùng nhà cung cấp "không thu thập dữ liệu". Nhãn chính sách dữ liệu là "hiểu biết tốt nhất" của OpenRouter, không phải nguồn chắc chắn | O2 |
| `provider.zdr` | `true` giới hạn định tuyến vào endpoint ZDR ("no routine storage of prompts or responses after processing", ngoại lệ CSAM); endpoint **Safety Retention** (có thể giữ prompt/response để chống lạm dụng, không huấn luyện) cũng đủ điều kiện **trừ khi** cài đặt riêng tư/guardrail ở chế độ "chỉ ZDR"; hoạt động như phép **OR** với cài đặt toàn tài khoản (có thể siết chặt, không nới lỏng) | O2, O3 |
| `require_parameters`, `allow_fallbacks` | `require_parameters:true`: không định tuyến tới nhà cung cấp thiếu tham số (ví dụ schema); `allow_fallbacks:false` không có `order`: chỉ nhà cung cấp xếp đầu phục vụ | O2 |
| Giá | Suy luận ở giá niêm yết của nhà cung cấp, **không** cộng thêm trên từng yêu cầu; phí **5,5%** (Standard) khi nạp tín dụng; yêu cầu lỗi không tính token model | O6 |
Lưu ý với MCY: ngày giới hạn của khóa OpenRouter đặt lại 07:00 giờ Việt Nam; hạn mức ngày của OpenRouter là một lớp phòng thủ phụ cho riêng OpenRouter, không thay được ngân sách "1 USD/ngày tổng" theo ngày Việt Nam.

---

## 4. Bảng so sánh cạnh nhau cho nhu cầu MCY

Giả định: trả lời JSON ngắn ≤360 ký tự; chọn id đã duyệt; **S1 = 600 token input, 150 token output**; **S2 = 300 input, 150 output**; **trường hợp xấu = 600 input, 512 output** (`max_tokens` trần, thinking dùng hết). Số token là số **sau khi** tokenizer của model đếm (tiếng Việt có dấu thường tốn nhiều token hơn tiếng Anh; phải đo bằng `usage` thực, không lấy từ ước tính này). Giá $/triệu token là quan sát 3/12/2026 ở mục 1.7 và 2.6.

Cách tính: chi phí 1 yêu cầu = (input / 1.000.000) × giá input + (output / 1.000.000) × giá output; giá cho 1000 yêu cầu = ×1000.

| Cấu hình (giá in/out) | S1 (600/150) | S2 (300/150) | Xấu (600/512) | Số yêu cầu S1 trong $1 |
|---|---|---|---|---|
| Anthropic `claude-haiku-5-5` (0,10/0,50) | 0,00006 + 0,000075 = 0,000135 → **$0,135/1000** | 0,00003 + 0,000075 → $0,105 | 0,00006 + 0,000256 → $0,316 | ~7.400 |
| Anthropic `claude-haiku-4-5` (1/5) | 0,0006 + 0,00075 → $1,35 | $1,05 | 0,0006 + 0,00256 → $3,16 | ~740 |
| Anthropic `claude-sonnet-5-5` (2/10) | 0,0012 + 0,0015 → $2,70 | $2,10 | $6,32 | ~370 |
| Gemini `gemini-2.5-flash-lite` (0,10/0,40) | 0,00006 + 0,00006 → $0,12 | $0,09 | 0,00006 + 0,000205 → $0,265 | ~8.300 |
| Gemini `gemini-3.1-flash-lite` (0,25/1,50) | 0,00015 + 0,000225 → $0,375 | $0,30 | 0,00015 + 0,000768 → $0,918 | ~2.700 |
| Gemini `gemini-3.5-flash-lite` (0,30/2,50) | 0,00018 + 0,000375 → $0,555 | $0,45 | 0,00018 + 0,00128 → $1,46 | ~1.800 |
| Gemini `gemini-3.8-flash` (0,75/3,75 đến 31/12/2026) | 0,00045 + 0,0005625 → $1,01 | $0,79 | $2,37 | ~990 |
| Gemini `gemini-3.8-flash` (1,50/7,50 từ 1/1/2027) | 0,0009 + 0,001125 → $2,03 | $1,58 | $4,74 | ~490 |
| OpenRouter | = giá niêm yết của model được chọn trong cấu hình (không đọc được model đang dùng: **CHƯA XÁC MINH**) + 5,5% phí nạp tín dụng; ví dụ nếu cùng giá với Haiku 5.5 thì 0,135 × 1,055 ≈ $0,142/1000 | | | |
Ngân sách tối đa trong S1: 1 USD/ngày chia cho 0,000135 USD/yêu cầu ≈ 7.400 yêu cầu/ngày (Haiku 5.5); chia cho 0,000555 ≈ 1.800 (gemini-3.5-flash-lite). Yêu cầu có thinking có thể gấp 2 đến 3 lần chi phí S1 (cột "Xấu").

| Tiêu chí | OpenRouter (hiện tại) | Anthropic trực tiếp | Gemini trực tiếp |
|---|---|---|---|
| Cơ chế JSON nghiêm ngặt | `response_format: json_schema` strict + `require_parameters` (đã chạy) | `output_config.format = {type:"json_schema", schema}`; `additionalProperties:false` bắt buộc; không `maxLength` [A2] | `responseMimeType` + `responseJsonSchema`; `maxLength` bị bỏ qua; đúng cú pháp, không chắc đúng ngữ nghĩa [G6, G7] |
| Dữ liệu / huấn luyện / lưu trữ | Phụ thuộc endpoint; `data_collection:deny` + `zdr:true` (đã dùng); nhãn chính sách là "hiểu biết tốt nhất" [O2, O3] | Không huấn luyện nếu không có phép; lưu 30 ngày mặc định; gắn cờ đến 2 năm [A14, A17] | **Free: có dùng để cải thiện sản phẩm + người đọc**. Paid: không dùng; nhật ký lạm dụng 55 ngày; log dự án 55 ngày mặc định ở dự án mới [G2, G15, G16] |
| ZDR có thể không | Có (`zdr:true` hoặc cài đặt tài khoản); Safety Retention có thể vẫn lưu nếu cho phép [O3] | Có, nhưng phải liên hệ bán hàng, bật theo tổ chức; khả năng với tài khoản nhỏ **CHƯA XÁC MINH** [A14] | Không thấy trong tài liệu đã đọc: **CHƯA XÁC MINH**; có thể tắt log dự án nhưng nhật ký giám sát lạm dụng 55 ngày không có tùy chọn tắt trong tài liệu [G15, G16] |
| Trần theo **ngày** phía nhà cung cấp | **Có**: `limit` + `limit_reset: daily`, nhưng theo **00:00 UTC**, dừng cứng bằng 402 [O1, O4] | **Không**: chỉ trần **tháng** (tổ chức/workspace) + tín dụng trả trước [A9, A20] | **Không**: trần **tháng** (bậc, dự án "Experimental") + số dư trả trước dừng cứng; cửa sổ trượt 10 phút ($10 ở Tier 1) [G3, G4] |
| Chế độ lỗi cần ánh xạ sang mã lỗi ổn định | 402/403 hết hạn mức khóa; 429 từ nhà cung cấp phía sau; 404 khi không còn nhà cung cấp thỏa ràng buộc ZDR [O1, O2] | 429 tốc độ (có `retry-after`) vs 429 trần chi tiêu (không thử lại); 400 khi chạm trần tự đặt; 402; 529; 504; `refusal` (200); `max_tokens` sau thinking; 413 [A8, A9, A18] | 429 `RESOURCE_EXHAUSTED` (tốc độ hoặc cửa sổ chi tiêu 10 phút); 402 hết số dư; 403; 503; `finishReason` khác `STOP`; `blockReason`; phản hồi rỗng; 400 schema phức tạp [G4, G14, G17, G6] |
| Chất lượng tiếng Việt | **CHƯA XÁC MINH** (phụ thuộc model) | Tài liệu chỉ nói chung "multilingual capabilities" cho mọi model hiện hành [A3]; không có đánh giá riêng tiếng Việt: **CHƯA XÁC MINH** | **CHƯA XÁC MINH** (không tìm thấy nguồn chính thức riêng cho tiếng Việt) |
| Rủi ro chính | Thêm một bên trung gian xử lý; định tuyến đổi nhà cung cấp; ngày UTC lệch ngày Việt Nam | Chuyển phiên bản API (bỏ `temperature`); thinking ăn `max_tokens`; trần chỉ theo tháng; ZDR cần thương lượng; thêm bên xử lý dữ liệu mới (đồng ý, chính sách) | Dễ vô tình dùng bậc Free (dữ liệu bị dùng và có người đọc); thinking mặc định bật ở nhiều model; tài liệu chuyển sang Interactions API (lưu mặc định); 55 ngày nhật ký; điều khoản 18+ và "không phải tiêu dùng" |

Gợi ý ánh xạ sang mã lỗi ổn định (**đề xuất, mã chính thức do dev quyết**): 429/529/503/5xx/timeouts/408 và `max_tokens` cụt → `ai_temporarily_unavailable` (có thể thử lại một lần theo `retry-after`); chạm trần chi tiêu nhà cung cấp (Anthropic 400/429 `enforced_spend_limit_reached`, OpenRouter 402/403, Gemini 402) → coi như hết ngân sách (không thử lại, báo Owner) và vẫn trả `ai_usage_limit_reached` hoặc `ai_temporarily_unavailable` cho người học; `refusal`/`blockReason`/phản hồi rỗng/không khớp schema/vượt 360 ký tự → câu trả lời theo luật "Gợi ý", không hiển thị đầu ra mô hình.

---

## 5. Hàm ý thiết kế ngân sách (phân tích, **không phải quyết định**)

Vì không nhà cung cấp nào có trần **theo ngày Việt Nam**, ngân sách "1 USD/ngày tổng" phải do **chính cơ sở dữ liệu của MCY** thực thi, còn nhà cung cấp chỉ là lớp phòng thủ thứ hai.

**5.1 Bộ ghi sổ chi tiêu trong DB (ý tưởng)**
- Bảng giá riêng (nhà cung cấp, model, giá input và output theo triệu token ở dạng số nguyên "micro-USD", hiệu lực từ, URL nguồn, ngày quan sát) do Owner/dev cập nhật có kiểm soát. **Không thể lấy giá từ API Anthropic hay Gemini** (danh sách model không có trường giá [A11, G11]); chỉ OpenRouter `/models/user` có giá [O5].
- Sổ chi tiêu theo ngày: khóa là `ngày = (now() at time zone 'Asia/Ho_Chi_Minh')::date` (UTC+7, không có giờ mùa hè), tổng đã dùng + tổng đã giữ chỗ, theo nhà cung cấp và tổng. Đây là ngày của Owner. Các mốc của nhà cung cấp lệch: OpenRouter ngày đặt lại 00:00 UTC (07:00 Việt Nam) [O4], Gemini RPD đặt lại nửa đêm Thái Bình Dương [G4], Anthropic và Gemini chỉ theo tháng. Hệ quả: trần phía nhà cung cấp **không thể** dùng làm trần ngày chính.

**5.2 Giữ chỗ trước hay hạch toán sau**
- **Giữ chỗ trường hợp xấu trước khi gọi (khuyến nghị cân nhắc)**: ước tính trên = (số token input ước lượng bảo thủ) × giá input + `max_tokens` × giá output. Có thể tính trần output vì cả Anthropic (thinking tính vào `max_tokens`) [A7] lẫn Gemini (thinking tính vào `max output tokens`, theo tài liệu Interactions) [G8] đều chặn tổng output bằng tham số đó. Thực hiện nguyên tử trong một hàm SQL (khóa dòng của ngày; từ chối nếu `đã dùng + đã giữ + yêu cầu > trần`), trả mã nghiệp vụ `PT409` (quy ước của MCY, không dùng `40001`/`40P01`). Hoàn tất sau yêu cầu: thay phần giữ chỗ bằng chi phí thực từ `usage`.
- **Chỉ hạch toán sau**: đơn giản hơn nhưng nhiều yêu cầu song song có thể vượt trần; chỉ chấp nhận được nếu trần có đệm lớn.
- Độ dốc: với S1 chi phí giữ chỗ xấu ~$0,0003 đến $0,0015 mỗi yêu cầu (bảng mục 4), nên trần $1 cho phép hàng trăm đến nghìn yêu cầu đồng thời bị giữ chỗ; giữ chỗ không làm nghẽn thực tế nếu `max_tokens` được giữ nhỏ.

**5.3 Khi nhà cung cấp không trả usage / kết quả bất định**
- Hiện mã coi thiếu usage là lỗi và không thử lại việc kết thúc bản ghi bất định (`usage_unavailable`, "Never retry an uncertain usage finalization") trong `practiceAssistant.ts`. Cách nhất quán: **giữ nguyên toàn bộ phần giữ chỗ làm chi phí đã tiêu** (bảo thủ) và gắn cờ; tương tự khi hết thời gian chờ sau khi đã gửi yêu cầu (nhà cung cấp vẫn có thể đã tính tiền). Anthropic tính tiền cả khi `refusal` thuộc nhóm `bio`/`frontier_llm`/`reasoning_extraction`, và tính input + output đã phát khi từ chối giữa dòng [A18]; Gemini vẫn tính token suy nghĩ khi bị cắt [G8]; OpenRouter không tính token model với lần thử thất bại [O6]. Vì vậy mọi yêu cầu đã rời máy chủ MCY đều cần một dòng chi phí.
- Gemini: cách cộng `candidatesTokenCount` + `thoughtsTokenCount` chưa xác minh (mục 2.3); dùng `max(...)` bảo thủ đến khi thử nghiệm xác nhận.

**5.4 Giá lỗi thời**
- Lưu ngày quan sát và nguồn cho từng dòng giá; từ chối gọi model nếu không có dòng giá hiệu lực hoặc dòng giá quá cũ (ví dụ vượt N ngày, N do Owner quyết); nhân hệ số đệm (ví dụ 1,2) khi giữ chỗ để hấp thụ thay đổi giá nhỏ. Các thay đổi đã biết: `gemini-3.8-flash` đổi giá ngày 1/1/2027 [G1]; Haiku 5.5 có bậc giá theo độ dài prompt (>100.000 token giá gấp 5) [A5]; tokenizer Anthropic đã thay (+30% token) khi đổi thế hệ [A5]. Đếm token thực từ `usage`, không từ ước tính.
- Chuyển đổi tiền: giữ USD; nếu hiển thị VND thì chỉ để báo cáo.

**5.5 Lớp phòng thủ thứ hai ở mỗi bảng điều khiển (không bí mật, chỉ là cài đặt)**
| Nhà cung cấp | Cài đặt nên có | Hiệu lực |
|---|---|---|
| OpenRouter | Khóa riêng cho MCY, `limit` = số USD tối đa/ngày, `limit_reset: daily`; bật ZDR toàn tài khoản; giữ `data_collection: deny` | Dừng cứng theo ngày UTC [O1, O4] |
| Anthropic | Workspace riêng cho MCY; trần chi tiêu **tháng** (ví dụ khoảng 30 lần ngân sách ngày); giới hạn RPM/OTPM của workspace thấp; mua tín dụng nhỏ (tối thiểu $5); email cảnh báo nếu Anthropic thu tiền trực tiếp | Trần tháng dừng bằng HTTP 400; số dư trả trước là trần tổng [A9, A20, A5] (hành vi hết số dư **CHƯA XÁC MINH**) |
| Gemini | Dự án có Cloud Billing + **trả trước** (số dư nhỏ là điểm dừng cứng thực tế); trần dự án hàng tháng (thử nghiệm); cảnh báo billing ở Cloud console; "Restrict to Gemini API only" cho khóa | Trả trước hết → 402 mọi khóa; trần dự án chưa rõ hành vi [G3, G9] |
Quan sát chung: tổng rủi ro tối đa theo thời gian là tổng của các trần phía nhà cung cấp trong khoảng chưa chạm trần, và độ trễ ghi nhận billing (Gemini ~10 phút) cho phép vượt nhẹ [G3].

---

## 6. Khuyến nghị cho Owner (**đây là khuyến nghị, không phải quyết định**)

Thứ tự ưu tiên theo quy tắc của MCY: riêng tư trước (không huấn luyện bằng dữ liệu người học, dữ liệu tối thiểu), rồi chi phí, rồi độ tin cậy.

1. **Giữ OpenRouter như hiện tại** (đã có cổng, `zdr:true`, `data_collection:deny`); thêm cài đặt toàn tài khoản "chỉ ZDR" nếu muốn loại cả Safety Retention [O3].
2. **Thực hiện Anthropic trực tiếp trước** như cổng thứ hai: schema nghiêm ngặt rõ ràng, tài liệu dữ liệu rõ (30 ngày mặc định, không huấn luyện nếu không có phép, ZDR có đường yêu cầu), giá Haiku 5.5 rất thấp ($0,135 mỗi 1000 yêu cầu S1), trần tháng theo workspace và tín dụng trả trước cho lớp phòng thủ phụ. Việc bắt buộc khi viết bộ chuyển đổi: không gửi `temperature`; đặt `max_tokens` đủ chỗ cho thinking hoặc `effort: low`/tắt thinking; xử lý `refusal`; không có trường lập luận trong schema.
3. **Gemini trực tiếp làm lựa chọn thứ ba, chỉ ở bậc trả phí**, và chỉ sau khi Owner xác nhận mục dưới. Nếu muốn dùng làm phương án dự phòng, dự phòng giữa các nhà cung cấp chỉ nên chuyển sang nhà cung cấp có chính sách dữ liệu **tương đương hoặc tốt hơn** và đã được Owner đồng ý cho dữ liệu đó.

**Nói thẳng: không được dùng bậc miễn phí (Free) của Gemini cho dữ liệu người học.** Ở bậc này Google dùng nội dung gửi lên để cải thiện sản phẩm và người duyệt có thể đọc [G2, G1], và Google tự cảnh báo "Do not submit sensitive, confidential, or personal information to the Unpaid Services" [G2]. Ngay cả nội dung "tối thiểu và không định danh" của MCY cũng nên coi là dữ liệu người học vì nó gắn với một câu hỏi thực hành. Điều kiện để thành Paid: dự án Cloud phải **liên kết tài khoản Cloud Billing đang hoạt động** [G2, G3]; với tài khoản mới, bước thực tế là thêm phương thức thanh toán, nạp trước tối thiểu **$5** (tối đa $5.000, hết hạn 12 tháng, thường không hoàn tiền) [G3]. Hệ quả cho Owner: phải có thẻ/tài khoản thanh toán đứng tên pháp nhân (Magicpen Digital?) và chấp nhận điều khoản (18+, "không phải tiêu dùng") [G2]. Việc thẻ của Việt Nam có được chấp nhận: **CHƯA XÁC MINH**. Ngay cả ở bậc trả phí vẫn có nhật ký lạm dụng 55 ngày với khả năng duyệt bởi nhân viên được ủy quyền [G15] và (ở dự án tạo từ 26/10/2026) nhật ký dự án 55 ngày mặc định [G16].

**Việc Owner phải xác nhận trong từng bảng điều khiển (chỉ là cài đặt, không phải bí mật)**
| Nhà cung cấp | Cần xác nhận |
|---|---|
| Anthropic Console | Tổ chức dưới tên Magicpen; **bật thanh toán / nạp tín dụng** (tối thiểu $5); tạo workspace riêng cho MCY (staging), đặt **trần chi tiêu tháng** và giới hạn tốc độ cho workspace; xem trang **Data retention** của workspace (platform.claude.com/data-controls/retention) báo chế độ gì; **yêu cầu ZDR** với đội bán hàng nếu Owner muốn (kết quả **CHƯA XÁC MINH**); xác nhận bậc/giới hạn hiện tại (có thể là Evaluation); khóa chỉ lưu ở bí mật của Supabase Edge |
| Google AI Studio / Cloud | Dự án dùng cho MCY ở trạng thái **Paid/Tier 1** (có tài khoản Cloud Billing đang hoạt động); chọn **trả trước** với số dư nhỏ; đặt **trần chi tiêu dự án hàng tháng** (thử nghiệm) và cảnh báo billing; trang **Logs**: quyết định tắt hay giữ nhật ký (mặc định bật ở dự án tạo từ 26/10/2026, giữ tối đa 55 ngày, chỉnh 7/14/28/55); khóa "Restrict to Gemini API only"; xác nhận không có dự án nào của MCY còn ở Free |
| OpenRouter | Khóa MCY có **`limit` và `limit_reset: daily`** (nhớ ngày UTC); cài đặt riêng tư: ZDR; `data_collection: deny`; xác nhận model đang dùng trong cấu hình và giá `pricing` của nó từ `/models/user` |

Việc không thuộc phạm vi tài liệu này nhưng cần Owner biết: thêm **Anthropic và Google làm bên xử lý mới** thì chính sách quyền riêng tư, nội dung đồng ý AI và biểu mẫu Data safety của Play có thể phải cập nhật (xem AGENTS.md mục bảo mật); đồng ý AI là mục riêng cần chỉnh theo nhà cung cấp.

---

## 7. Câu hỏi mở và các mục CHƯA XÁC MINH

**Câu hỏi cho Owner**
1. Chấp nhận nhà cung cấp nào là bên xử lý dữ liệu (Anthropic, Google), và cập nhật chính sách/consent/Data safety trước khi bật?
2. Người học của MCY có thể dưới 18 tuổi không? Điều khoản Gemini (API Client "likely to be accessed by" người dưới 18 bị cấm; "không phải tiêu dùng" [G2]) có phù hợp với một ứng dụng yoga cho người dùng đại chúng không? Cần xem xét pháp lý/Owner.
3. Mức trần ngân sách theo ngày Việt Nam: 1 USD tổng; có chia theo nhà cung cấp không (ví dụ 100% cho nhà cung cấp chính, phần còn lại dự phòng)? Giữ chỗ trường hợp xấu có chấp nhận được (chặn sớm hơn mức dùng thật)?
4. Chấp nhận mức lưu trữ nào: Anthropic 30 ngày mặc định có chấp nhận không, hay chỉ ZDR; Gemini 55 ngày nhật ký lạm dụng (không có tùy chọn tắt trong tài liệu) có chấp nhận không?
5. Dự phòng giữa các nhà cung cấp: cho phép tự chuyển khi một bên lỗi, hay chỉ báo "tạm thời không khả dụng" và dùng "Gợi ý" theo luật?

**CHƯA XÁC MINH (tổng hợp)**
- Anthropic: hành vi khi hết tín dụng trả trước (mã lỗi, tự nạp lại); bậc Evaluation cụ thể; ZDR cho tài khoản nhỏ; hành vi `refusal` với structured outputs; số liệu giới hạn thời gian thực thi của Edge Function (Supabase, chưa tra); điều kiện tuổi theo điều khoản Anthropic (chưa đọc); đối chiếu trang A14 và A17 về thời gian lưu 30 ngày.
- Gemini: `?key=` có hỗ trợ không; ZDR cho Gemini API; mặc định an toàn và dạng phản hồi bị chặn của `generateContent`; hỗ trợ `responseJsonSchema` chi tiết cho `generateContent`; `candidatesTokenCount` đã gồm token suy nghĩ chưa; cách `thinkingBudget`/`maxOutputTokens` tương tác ở `generateContent`; dạng lỗi của `generateContent`; hành vi khi chạm trần chi tiêu dự án (thử nghiệm); cảnh báo ngân sách Google Cloud có dừng cứng không; bảng RPM/TPM/RPD của Flash/Flash-Lite; chất lượng tiếng Việt; thẻ Việt Nam; hạn chế khóa theo IP với Supabase Edge; văn bản yoga có kích hoạt lọc an toàn không.
- OpenRouter: mã 402 hay 403 khi hết hạn mức khóa; model đang cấu hình và giá hiện tại; định tuyến ZDR có đủ endpoint cho Haiku/Gemini không; chất lượng tiếng Việt theo model; có trường `usage.cost` trong phản hồi hay không (chưa tra).
- Chung: chất lượng tiếng Việt của cả ba (chưa có nguồn chính thức riêng); mọi giá và tên model trong tài liệu này là quan sát ngày 3/12/2026 và phải kiểm lại ở G1, G18, A3, A4, A5, O5 trước khi dùng.
