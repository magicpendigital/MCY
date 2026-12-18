<!-- plan-template v1 -->
# Kế hoạch — Anthropic: khóa cấp tổ chức cần header workspace

> **ĐÃ ĐÓNG 18/12/2026** — Owner xác nhận "Đóng" trong chat ngày 18/12/2026 (dòng 20 PLAN.md). Chuyển từ `plans/active/`; nội dung giữ nguyên. AI vẫn **tắt**; các cổng M3 và việc còn lại xem [Lộ trình tổng thể](../active/2026-12-17-master-roadmap-to-launch.md) và [ai-provider-gateway](../active/2026-12-05-ai-provider-gateway.md).

Trạng thái: đã duyệt (7/12, việc W do agent điều phối giao theo yêu cầu Owner). Lập **trước khi sửa code**; đây cũng là phiếu tiếp nhận (intake) theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md). Khi xong, agent điều phối cập nhật `PLAN.md` (việc này không sửa `PLAN.md`).

## 1. Mục tiêu
Trên màn "Cấu hình AI" của Owner, dòng Anthropic báo lý do đóng `request_rejected` (HTTP 400/404) khi đọc danh sách model. Tài liệu chính thức của Anthropic (platform.claude.com, trang API keys, mục "Select a workspace") nói: khóa Developer API **thuộc cả tổ chức** phải gửi header `anthropic-workspace-id: wrkspc_...` ở mọi yêu cầu, nếu không API trả 400 `invalid_request_error`. Khóa thuộc một workspace thì không cần (nếu gửi phải đúng workspace của khóa). Adapter `supabase/functions/_shared/aiProviders/anthropic.ts` chỉ gửi `x-api-key`, `anthropic-version`, `content-type`. Việc này thêm secret Edge **tùy chọn** `ANTHROPIC_WORKSPACE_ID` (không phải khóa, nhưng chỉ ở máy chủ), gửi nó làm header ở cả lời gọi danh sách model lẫn lời gọi tin nhắn, cho màn Owner biết (chỉ boolean) đã đặt hay chưa, và sửa lời giải thích tiếng Việt cho `request_rejected` của Anthropic.

## 2. Tiêu chí xong
- Có `ANTHROPIC_WORKSPACE_ID` hợp lệ (`/^wrkspc_[A-Za-z0-9]{10,64}$/` sau khi cắt khoảng trắng): header `anthropic-workspace-id` có ở cả GET `/v1/models` và POST `/v1/messages`. Không đặt hoặc sai dạng: không gửi header.
- Giá trị workspace không bao giờ xuất hiện trong lỗi, phản hồi, log; màn Owner chỉ thấy `workspaceConfigured: boolean` (chỉ ở mục anthropic của `read_ai` và `read_ai_budget`).
- Dấu khóa (fingerprint) và xác nhận không đổi vì workspace id.
- Lời nhắn `request_rejected` của Anthropic nêu: khóa có thể thuộc cả tổ chức; sửa bằng khóa thuộc một workspace hoặc đặt secret `ANTHROPIC_WORKSPACE_ID` (cột ID ở Settings > Workspaces, bắt đầu bằng `wrkspc_`).
- `npm run check:quick`, `npm run test:unit`, `npm run check:ios15` xanh.

## 3. Phạm vi sửa
- Backend (Edge, chưa deploy): `supabase/functions/_shared/aiProviders/{anthropic,types,registry}.ts`, `_shared/aiProviderSelection.ts`, `_shared/aiBudgetOwner.ts`, `_shared/practiceAssistant.ts`, `_shared/ownerControlPlane.ts`.
- Staff: `src/staff/aiOwnerHelpers.ts`, `src/staff/aiOwnerTypes.ts` (thêm trường tùy chọn).
- Công cụ/kiểm: `scripts/test-owner-actor-matrix.mjs` (chấp nhận trường mới), `tests/ai-provider-anthropic.test.mjs`, `tests/owner-ai-budget.test.mjs`, `tests/owner-control-plane.test.mjs`, `tests/ai-owner-screen.test.mjs`.
- Tài liệu: `supabase/README.md`, mục 9 của `plans/active/2026-12-06-ai-decision-layer.md`, công thức chẩn đoán trong `docs/status/`.
- Mức rủi ro cao nhất: R2 theo [review matrix](../../.claude/skills/mcy-change-review/references/review-matrix.md), vì đổi header gửi tới nhà cung cấp AI và hình dạng phản hồi Owner (không đổi schema/RPC/RLS).
- Thiết kế (cổng [mcy-design-gate](../../.claude/skills/mcy-design-gate/SKILL.md)): miễn: chỉ đổi chữ của một lời báo lỗi đã có trên màn Owner đã duyệt (S6), không đổi bố cục hay luồng.
- Hiện trạng: commit `0f1b4a1`, tệp đang dở của người khác: không; hành vi đang chạy phải giữ: khóa không đổi dấu, không header nào khác thay đổi, các lý do đóng khác giữ nguyên.

## 4. Cố ý không đụng
- `PLAN.md` (agent điều phối cập nhật), migration, secret thật, deploy Edge, gọi nhà cung cấp thật.
- Gemini và OpenRouter: không có khái niệm workspace tương ứng.
- Danh sách lý do đóng (`errors.ts`): không thêm lý do mới; `request_rejected` vẫn là 400/404.

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| Adapter Anthropic | thêm header tùy chọn | lượt AI của học viên, danh sách model Owner | `tests/ai-provider-anthropic.test.mjs` |
| `read_ai`, `read_ai_budget` | thêm `workspaceConfigured` cho anthropic | màn Owner, actor matrix | `owner-control-plane`, `owner-ai-budget`, matrix chấp nhận trường mới |
| Lời nhắn màn Owner | chữ `request_rejected` của Anthropic | Owner | `tests/ai-owner-screen.test.mjs` |
| Bundle client staff | thêm tên secret trong chữ | quét bí mật bundle | `npm run check:ios15` |

Xét: giao diện (chỉ chữ một lời báo), dữ liệu/API (trường boolean cộng thêm), danh tính (Owner-only, đã kiểm trước), AI (header), iOS 15 (không đổi cú pháp client mới).

## 6. Bảo mật
- Workspace id không phải bí mật nhưng coi như cấu hình chỉ ở máy chủ: không trả về, không log, không đưa vào lỗi; chỉ trả boolean. Giá trị sai dạng bị bỏ qua (không gửi), tránh chèn header.
- Không đọc, đặt hay in secret thật; công thức chẩn đoán dùng `$env:ANTHROPIC_API_KEY` trong terminal của chính Owner và chỉ in mã HTTP và loại/nội dung lỗi.

## 7. Hoàn tác
- Xóa secret `ANTHROPIC_WORKSPACE_ID` ở Supabase: adapter trở lại đúng hành vi cũ. Mã: revert các commit của nhánh.

## 8. Các bước
| Bước | Nội dung | Ai làm (agent/mca) | Cỡ |
|---|---|---|---|
| 1 | Kế hoạch này | agent | S |
| 2 | Adapter + đọc secret + truyền vào adapter, test adapter | agent | M |
| 3 | `workspaceConfigured` ở `read_ai`/`read_ai_budget`, matrix, test | agent | S |
| 4 | Lời nhắn Owner + test | agent | S |
| 5 | Tài liệu: README, mục 9, công thức chẩn đoán | agent | S |
| 6 | Cổng kiểm | agent | S |

## 9. Cách thử
1. Sau khi deploy (việc riêng, Owner yêu cầu): ở Supabase → Edge Functions → Secrets thêm `ANTHROPIC_WORKSPACE_ID` = ID workspace (bắt đầu `wrkspc_`), rồi bấm Tải lại ở màn Cấu hình AI: danh sách model Anthropic tải được.
2. Hoặc tạo khóa Anthropic thuộc một workspace và thay `ANTHROPIC_API_KEY` (dấu khóa đổi, phải xác nhận lại).
3. Chẩn đoán trước khi đổi gì: chạy công thức PowerShell trong `docs/status/2026-12-07-anthropic-workspace-diagnostic.md`.

## 10. Lệnh kiểm
- `npm run check:quick`
- `npm run test:unit`
- `npm run check:ios15`

## 11. Rủi ro còn lại
- Gọi thật tới Anthropic bằng khóa tổ chức + header: CHƯA CHẠY (không gọi nhà cung cấp thật trong việc này).
- Dạng ID workspace (`wrkspc_` + 10–64 ký tự chữ/số) dựa trên tài liệu và ví dụ; nếu Anthropic đổi dạng, giá trị bị bỏ qua và màn báo "chưa đặt" (đóng an toàn).
- Bản Edge trên staging chưa deploy bản này; tới khi deploy, màn Owner vẫn báo như cũ.

## 12. Cần duyệt
- Deploy Edge `owner-control-plane` và `mcy-ai-assistant` với bản này: việc riêng, cần Owner yêu cầu.
- Owner tự đặt secret `ANTHROPIC_WORKSPACE_ID` (hoặc đổi sang khóa thuộc một workspace).

## 13. Bổ sung 9/12: màn Owner nêu đúng nguyên nhân (R2)
Owner đã tạo khóa thuộc workspace, thử có và không có `ANTHROPIC_WORKSPACE_ID`, vẫn luôn thấy `request_rejected` chung chung. Bổ sung này thay điều "không thêm lý do mới" ở mục 4, chỉ cho Anthropic:
- Khi GET `/v1/models` trả 4xx khác 401/429, adapter đọc thân lỗi bằng `readProviderErrorBody` (giới hạn 16 KB, 2 giây, không bao giờ ném lỗi) và phân loại vào tập đóng: `workspace_required` (400, câu "This API key is not scoped to a workspace"), `workspace_header_invalid` (400, câu "anthropic-workspace-id header must be a valid workspace ID"), `workspace_not_found` (404 `not_found_error`, câu "Workspace … not found"), `permission_denied` (403 `permission_error`). So khớp phân biệt hoa thường, chỉ trên 200 ký tự đầu, bằng tiền tố/regex cố định.
- Còn lại: `request_rejected` kèm `httpStatus` (số 400–499) và `providerErrorType` (chỉ một trong danh sách loại lỗi đã biết của Anthropic, khác thì `other`). Không có chữ nào của nhà cung cấp được trả về, ghi log hay lưu.
- 401 giữ `key_rejected`; 403 không phải `permission_error` giữ `key_rejected`; 429 và 5xx giữ nguyên. Gemini và OpenRouter không đổi.
- Màn Owner (`src/staff/aiOwnerHelpers.ts`, `AiOwnerPanel.tsx`): lời tiếng Việt cho từng lý do mới; `request_rejected` có mã thì hiện "Anthropic trả HTTP {mã} ({loại}). Ghi lại mã này và báo kỹ thuật."; máy chủ cũ (không có mã) vẫn hiện lời cũ; lý do lạ vẫn ra lời chung.
- Thiết kế: miễn cổng (chỉ thêm chữ của lời báo lỗi trên màn S6 đã duyệt, không đổi bố cục/luồng).
- Kiểm: `tests/ai-provider-anthropic.test.mjs`, `tests/owner-ai-budget.test.mjs`, `tests/ai-owner-screen.test.mjs`, `tests/owner-ai-budget.spec.ts`; cổng `check:quick`, `npm test`, `check:runtime`, `check:ios15`. Gọi thật Anthropic, deploy Edge: CHƯA CHẠY (cần Owner yêu cầu riêng).

## Progress
- [x] 1 Kế hoạch (`d0a52bf`)
- [x] 2 Adapter + 3 Owner diagnostics (`9645300`): header ở danh sách model (mọi trang) và tin nhắn; `workspaceConfigured` chỉ ở anthropic trong `read_ai`/`read_ai_budget`; matrix chấp nhận trường mới; lượt học viên cũng gửi header.
- [x] 4 Lời nhắn (`0287ad0`)
- [x] 5 Tài liệu (`c3ee571`)
- [x] 6 Cổng kiểm 7/12 trên worktree: `check:quick` PASS, `test:unit` PASS (exit 0), `check:ios15` PASS (quét bundle 85 tệp), `test:owner-actor-matrix-offline` 20/20 PASS. Gọi thật Anthropic, deploy Edge, iPhone iOS 15 thật: CHƯA CHẠY.
- [x] 7 Bổ sung 9/12 (mục 13, `f6bef95` trên nhánh `worktree-agent-ac2de0caf7c9bb0d2`): danh sách model Anthropic 400/403/404 → lý do đóng `workspace_required` / `workspace_header_invalid` / `workspace_not_found` / `permission_denied`, còn lại `request_rejected` kèm chỉ HTTP 4xx + loại lỗi trong danh sách đóng; không lặp lại gì từ thân lỗi; lời nhắn Owner tiếng Việt từng lý do. Cổng kiểm: `check:quick` PASS, `npm test` PASS (exit 0), `check:runtime` PASS, `check:ios15` PASS (quét bundle 85 tệp), Playwright `owner-ai-budget.spec.ts` (msedge) 35/35 PASS. Gọi thật Anthropic, deploy Edge, iPhone iOS 15 thật: CHƯA CHẠY.
