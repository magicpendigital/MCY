<!-- plan-template v1 -->

> **Cập nhật 5/12:** migration của kế hoạch này **đã áp staging** và Edge `mcy-ai-assistant` v1 đã deploy (biên nhận [2026-12-05-ai-chain-staging](../../docs/status/receipts/2026-12-05-ai-chain-staging.md)); các chỗ ghi "chưa áp" bên dưới là trạng thái trước lúc áp. AI vẫn TẮT.
# Kế hoạch — Đồng ý riêng cho chế độ thử miễn phí Gemini (AI6 Bản A)

> **ĐÃ ĐÓNG 18/12/2026** — Owner xác nhận "Đóng" trong chat ngày 18/12/2026 (dòng 20 PLAN.md). Chuyển từ `plans/active/`; nội dung giữ nguyên. AI vẫn **tắt**; các cổng M3 và việc còn lại xem [Lộ trình tổng thể](../active/2026-12-17-master-roadmap-to-launch.md) và [ai-provider-gateway](../active/2026-12-05-ai-provider-gateway.md).

Trạng thái: đang làm theo quyết định Owner ghi trong [kế hoạch cổng AI](../active/2026-12-05-ai-provider-gateway.md) (trả lời 1–7 ngày 5/12, chữ AI6 Bản A); áp/deploy vẫn chờ Owner. Lập **trước khi sửa code**; đây cũng là phiếu tiếp nhận (intake) theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md). Kiểm bằng `npm run check:plan plans/done/2026-12-05-ai-free-tier-consent.md`. Khi xong, agent chính cập nhật `PLAN.md`.

## 1. Mục tiêu
Khi Owner bật chế độ thử miễn phí của Gemini (Google có thể dùng và người của Google có thể đọc nội dung gửi đi), học viên trong nhóm thử phải đồng ý riêng trước khi lượt gợi ý của họ đi qua Gemini. Quyết định của Owner (5/12): mục đích mới `ai_free_tier_test`, tách khỏi `ai-processing-review-1.0` (chữ đồng ý cũ giữ nguyên); phiên bản chữ `ai-free-tier-test-review-1.0`; không hỏi lại mỗi đợt 30 ngày, đồng ý còn hiệu lực khi phiên bản còn hiện hành và chỉ được dùng khi Gemini đang ở chế độ thử; từ chối hoặc chưa đồng ý chỉ bỏ qua cổng Gemini thử, nhà cung cấp khác và lớp 1 vẫn chạy; rút lại ở Cá nhân › Quyền riêng tư; lớp 3 (chữ tự do) không bao giờ dùng chế độ này; chỉ hỏi nhóm thử (≤20 tài khoản, `MCY_AI_PILOT_ACTORS`).

## 2. Tiêu chí xong
- Máy chủ: ghi/rút/đọc đồng ý `ai_free_tier_test` theo phiên bản; gọi không đăng nhập, phiên bản cũ, đã rút đều không ghi được và không mở được cổng Gemini thử.
- Edge: khi Gemini ở chế độ thử mà học viên chưa có đồng ý hiện hành thì bỏ qua Gemini (không gọi, không giữ tiền) và chuyển sang nhà cung cấp kế tiếp hoặc lớp 1; chế độ trả phí không cần đồng ý này.
- Màn hình học viên đúng bảng AI6 Bản A (lời mời, dòng kết quả, thẻ trong Quyền riêng tư, rút đồng ý, ghi chú hết giai đoạn thử), chỉ hiện cho nhóm thử khi máy chủ báo đang thử.
- `npm test`, `npm run check:ios15`, `npm run check:runtime`, `npm run check:plan`, diễn tập PGlite, spec Playwright mới, `npm run build` xanh.

## 3. Phạm vi sửa
- Backend: migration MỚI `supabase/migrations/20261205111434_ai_free_tier_test_consent.sql` (vùng đã áp: ràng buộc mục đích, `record_my_consent`, hai hàm đọc; KHÔNG áp); sửa tại chỗ bản nháp chưa áp `20261205111355_ai_providers_and_budget.sql` (kiểm đồng ý trong reserve, RPC đọc trạng thái thử).
- Edge: `supabase/functions/_shared/aiFailover.ts`, `practiceAssistant.ts` (không deploy).
- Client: `src/backend/learnerData.ts`, `src/app/model.ts`, `src/app/state.tsx`, `src/app/PracticeCapabilityObserver.tsx`, `src/screens/account/` (thẻ mới + helper), `src/screens/practice/` (lời mời), `src/practice/PracticeFlowScreen.tsx` nếu cần dòng kết quả; `src/Prototype.tsx` chỉ thêm một dòng route nếu bắt buộc.
- Tests: rehearsal PGlite mới, sửa `tests/ai-budget-rehearsal.cjs`, test Node Edge, unit client, spec Playwright mới; `scripts/run-suite.mjs`, `package.json` scripts.
- Mức rủi ro cao nhất: R3 theo [review matrix](../../.claude/skills/mcy-change-review/references/review-matrix.md), vì đổi ranh giới ghi đồng ý trên máy chủ và luồng dữ liệu tới bên thứ ba.
- Thiết kế (cổng [mcy-design-gate](../../.claude/skills/mcy-design-gate/SKILL.md)): bảng AI6 trên canvas https://claude.ai/artifact/Uxw44YQsBvUdCFffPfPcHg, tệp `project/AI6-Dong-y-hoc-vien-thu-nghiem.dc.html`, bản `1796379102-295f`, Owner duyệt chữ Bản A ngày 5/12 (commit a1fa26d).
- Hiện trạng: commit a1fa26d, tệp đang dở của người khác: không; hành vi đang chạy phải giữ: đồng ý AI cũ, onboarding đồng ý, lớp 1, mọi mục đích đồng ý khác.

## 4. Cố ý không đụng
- Chữ đồng ý AI hiện có và `ai-processing-review-1.0` (Owner: không đổi).
- `ConsentPurpose` / `emptyConsentState` phía client: không thêm mục đích mới vào đây, vì luồng lưu đồng ý onboarding duyệt mọi khóa và sẽ ghi đè/thu hồi đồng ý mới; staging chưa áp cũng sẽ làm `read()` báo lỗi.
- Runtime bảo vệ (`src/App.tsx`, `src/styles.css`, `src/mobile/` …), `PLAN.md` (agent chính giữ).
- Migration đã áp không sửa; tệp `20261003031137_limit_my_consent_events.sql` giữ nguyên (có test tĩnh). 20261003031137 consent-limit and 20261005004000 remain deliberately unapplied on staging; the AI chain does not depend on them. Migration `20261205111434` bám đúng thân `record_my_consent` trên staging (không có trần 20 lượt; md5 `96218c2e6d993843f4609c9b723b3b68`, đọc chỉ-SELECT 5/12) và từ chối chạy nếu thấy thân có trần của `20261003031137`.
- Chuỗi AI gồm 5 tệp, áp theo thứ tự: `20261205110955_ai_read_admission_state` → `20261205111355_ai_providers_and_budget` → `20261205111434_ai_free_tier_test_consent` → `20261205111538_ai_layer2_catalog` → `20261205111626_ai_free_text_consent`.

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| `record_my_consent` | thêm mục đích, chặn phiên bản cũ (PT409), cho ghi "không đồng ý" lần đầu với mục đích mới | mọi màn đồng ý | rehearsal: mục đích khác giữ nguyên hành vi |
| `get_my_consent_state`, `get_my_consent_policy_versions` | thêm khóa `ai_free_tier_test` | `consentPersistence.read()` chỉ đọc khóa đã biết | rehearsal + unit hiện có |
| reserve trong bản nháp | Gemini thử cần đồng ý hiện hành, nếu không PT412 `ai_free_tier_consent_required` | cổng AI (chưa áp) | `ai-budget-rehearsal` |
| Edge capability / tryModel | thêm trường `freeTierTest`, bỏ qua Gemini khi thiếu đồng ý | observer phía client | test Node |
| Quyền riêng tư, buổi học hôm nay | thẻ mới, lời mời | chỉ nhóm thử | Playwright |
| iOS 15 | CSS/TSX mới | INC-001 | `check:ios15` |

Xét: giao diện/điều hướng/ngôn ngữ/trợ năng, lưu trữ/dữ liệu/API/schema, danh tính/vai trò/đồng ý, nội dung/media/AI, web/native/runtime bảo vệ, build/cấu hình, iOS 15 (INC-001), quy trình.

## 6. Bảo mật
- Hàm private mới: security definer, `search_path` rỗng, EXECUTE chỉ `service_role`; kiểm quyền hiệu lực (gồm PUBLIC) trong rehearsal.
- Ghi đồng ý chỉ qua `record_my_consent` (đăng nhập; danh tính lấy từ `auth.uid()`), xung đột nghiệp vụ dùng PT409 (INC-002).
- Không gửi tên/email; không bí mật trong mã; không gọi nhà cung cấp thật; Playwright cô lập staging.

## 7. Hoàn tác
- Chưa áp gì lên staging. Khi đã áp: chế độ thử tự hết sau 30 ngày hoặc Owner thu hồi xác nhận; Edge bỏ qua Gemini thử khi không có đồng ý (đóng an toàn). Quay về bằng migration đảo (bỏ khóa khỏi danh sách) do agent viết khi Owner yêu cầu.

## 8. Các bước
| Bước | Nội dung | Ai làm (agent/mca) | Cỡ |
|---|---|---|---|
| 1 | Phiếu này + `check:plan` | agent | S |
| 2 | Migration mới + sửa bản nháp + rehearsal PGlite | agent | M |
| 3 | Edge: bỏ qua Gemini thử, capability, test Node | agent | M |
| 4 | Client: lời mời, thẻ Quyền riêng tư, unit + Playwright | agent | L |
| 5 | Cổng kiểm R3, cập nhật Progress | agent | S |

## 9. Cách thử
1. Chạy app ở máy (dev) với dữ liệu giả của spec Playwright: tài khoản nhóm thử, đã đồng ý AI, máy chủ báo Gemini đang thử → mở Buổi học hôm nay thấy lời mời "Để Chút gợi ý riêng cho bạn".
2. Bấm "Để sau" → dòng "Không sao…"; vào Cá nhân › Quyền riêng tư thấy thẻ "Gợi ý riêng trong giai đoạn thử", bấm "Xem lời mời và đồng ý" để đồng ý, rồi "Rút đồng ý".
3. Tài khoản ngoài nhóm thử hoặc khách: không thấy lời mời và thẻ.

## 10. Lệnh kiểm
- `npm run check:quick`
- `npm test`, `npm run check:ios15`, `npm run check:runtime`, `npm run check:plan`, `npm run build`
- `npm run test:ai-free-tier-consent-rehearsal`, `npm run test:ai-budget-rehearsal` (PGlite, `MCY_PGLITE_MODULE_PATH`)
- `npx playwright test tests/ai-free-tier-consent.spec.ts` (Windows: `MCY_PLAYWRIGHT_CHANNEL=msedge`, `--timeout=90000`)

## 11. Rủi ro còn lại
- Chưa áp staging, chưa deploy Edge, chưa gọi Gemini thật: hành vi thật CHƯA CHẠY.
- iPhone iOS 15 thật và TalkBack CHƯA CHẠY.
- Chữ đồng ý là chữ để duyệt, không phải ý kiến pháp lý.
- Hoãn sau rà soát độc lập (chưa sửa code, ghi để làm sau):
  - #5 Lời mời vẫn có thể hiện khi Gemini không có trong thứ tự nhà cung cấp của Owner hoặc chưa chọn model (học viên đồng ý nhưng lượt AI không dùng Gemini).
  - #8 Nút quay lại trên lời mời không ghi gì (không tính là "Để sau"); trong phiên đó không hỏi lại, phiên sau hỏi lại.
  - #9 Nhãn "đã từ chối" và "đã rút" có thể lệch nếu trạng thái cục bộ cũ (trước lần đọc capability kế tiếp).
  - #10 Bản tiếng Anh của lời mời/thẻ còn thiếu (production chỉ tiếng Việt).
- Câu hỏi chữ cho Owner: khi học viên đã đồng ý mà giai đoạn thử đã hết (hoặc không còn), thẻ chỉ hiện dòng "Đã đồng ý ngày …" và nút "Rút đồng ý", không có câu giải thích. Owner có muốn một câu riêng cho trạng thái này không?

## 12. Cần duyệt
- Áp migration mới (và bản nháp cổng AI) lên staging: cần Owner yêu cầu riêng.
- Deploy Edge `mcy-ai-assistant`: cần Owner yêu cầu riêng.
- Merge vào `main` / push: agent chính quyết theo cổng R3 và yêu cầu Owner.

## Progress
- [x] 1 Phiếu tiếp nhận (2026-12-05)
- [x] 2 Máy chủ (2026-12-05, commit 13f825c): migration mới `20261205111434` (CHƯA áp), bản nháp `20261205111355` thêm kiểm đồng ý trong reserve (PT412) và RPC đọc chỉ `service_role`; rehearsal PGlite 6/6 + `ai-budget-rehearsal` 22/22 PASS.
- [x] 3 Edge (2026-12-05, commit db961cd): bỏ qua Gemini thử khi thiếu đồng ý (bảng chuyển tiếp có `ai_free_tier_consent_required`), kiểm lại khi giữ lượt miễn phí, capability trả `freeTierTest`; `test:practice-assistant` PASS. KHÔNG deploy.
- [x] 4 Client (2026-12-05, commit 864ecf1, a8291fb): lời mời (route `ai-free-tier-invite`, chỉ nhóm thử, một lần mỗi phiên), dòng kết quả, thẻ trong Quyền riêng tư, rút không hộp xác nhận, ghi chú hết giai đoạn thử; unit `tests/ai-free-tier-client.test.mjs` 7/7, spec `tests/ai-free-tier-consent.spec.ts` 7/7 PASS (fixture, msedge).
- [x] 5 Cổng kiểm (2026-12-05, trên a8291fb): `npm test`, `check:ios15` (tĩnh), `check:runtime`, `check:plan`, `npm run build` + `test:sites`, spec cũ `practice-flow` + `account-sync` 19/19 PASS. CHƯA CHẠY: iPhone iOS 15 thật, TalkBack, áp staging, Gemini thật. Chờ agent chính merge và Owner quyết áp/deploy.
- [x] 6 Sửa theo rà soát độc lập (2026-12-05, commit cc6701d, 32a9bbc, 1c9fcb9, 1004aaa): Edge kiểm lại cả khi lượt giữ Gemini thiếu cờ `free_tier` (chỉ `false` mới bỏ qua) + test; test phiên bản chữ đồng ý khớp giữa 2 migration và hằng số TS; nút trong thẻ và ghi chú hết thử cao 44px; dòng kết quả chỉ hiện một lần (màn trên cùng nhận rồi xoá, xoá cả khi đọc lại capability; lỗi cũ không theo sang màn khác); vùng đọc tự động (`aria-live="polite"`, không gắn `role=status` để màn tập giữ một `status` riêng) luôn có sẵn, rỗng tới khi có nội dung; thẻ khi đã đồng ý mà hết thử chỉ hiện dòng trạng thái và "Rút đồng ý". Unit client 8/8, Edge consent 9/9, spec 8/8 PASS. Cổng trên 1004aaa: `check:quick`, `npm test`, `check:ios15` (tĩnh), `check:runtime`, `check:plan`, build + `test:sites` 4/4, PGlite đồng ý 6/6 + ngân sách 22/22, spec `ai-free-tier-consent` + `practice-flow` + `account-sync` 27/27 PASS. #5 #8 #9 #10 hoãn (mục 11).
- [x] 7 Khớp chuỗi staging thật (2026-12-05, nhánh `claude/ai-staging-chain-fix`): rehearsal trước đây giả định staging có `20261003031137` (trần 20 lượt) — sai. Chuỗi rehearsal nay chỉ thêm `20261205110955`; 3 hàm đồng ý trong PGlite trùng md5 với staging; migration `20261205111434` và `20261205111626` kiểm md5 thân hàm, từ chối thân có trần; chú thích hàm không còn nhắc trần. PGlite đồng ý 7/7 (thêm test tái hiện staging), chữ tự do 7/7.
