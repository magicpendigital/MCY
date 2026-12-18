<!-- plan-template v1 -->
# Kế hoạch — U5: ba phần AI11 mà U4 để lại (AI chạy tự động khi mở màn, bỏ hỏi lại nhịp ở lớp 2, hai câu nháp)

> **ĐÃ ĐÓNG 18/12/2026** — Owner xác nhận "Đóng" trong chat ngày 18/12/2026 (dòng 20 PLAN.md). Chuyển từ `plans/active/`; nội dung giữ nguyên. AI vẫn **tắt**; các cổng M3 và việc còn lại xem [Lộ trình tổng thể](../active/2026-12-17-master-roadmap-to-launch.md) và [ai-provider-gateway](../active/2026-12-05-ai-provider-gateway.md).

Trạng thái: đã duyệt (Owner 7/12 trong chat, qua điều phối viên: "Triển khai 3 phần chưa làm"). Lập **trước khi sửa code**; đây cũng là phiếu tiếp nhận (intake) theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md). Kiểm bằng `npm run check:plan plans/done/2026-12-07-ai-u5-three-parts.md`. Khi xong, điều phối viên cập nhật `PLAN.md` (agent này không sửa `PLAN.md`).

## 1. Mục tiêu
U4 ([kế hoạch](2026-12-06-ai-u4-client-layer2.md), đã gộp `main` cục bộ `9de178b`) cho app hỏi lớp 2 (`reviewed-practice-2`) nhưng để lại ba phần của bảng AI11 (mục 4 và 12 của kế hoạch U4). Owner 7/12: "Triển khai 3 phần chưa làm". U5 làm đúng ba phần đó: (1) khi màn "Gợi ý cho bạn" mở và lớp 2 sẵn sàng, app tự hỏi AI chọn một lần (AI11 bước 1: quy tắc hiện ngay, AI chạy nền, "Dừng" để bỏ chờ); (2) bỏ màn hỏi lại nhịp/hướng dẫn khi dùng lớp 2 (AI11 bước 6: "nhịp là nhãn ẩn"); (3) thêm hai câu nháp của AI11 vào i18n: "Bài duy nhất hợp lựa chọn của bạn." (bước 5) và "4 động tác" (bước 4). Lời Owner cho triển khai là chấp thuận đúng hai câu này, không đổi chữ, không thêm chữ khác.

## 2. Tiêu chí xong
- Lớp 2 (khả năng "sẵn sàng" + máy chủ xác nhận v2): mở màn kết quả → thẻ quy tắc hiện ngay, sau một nhịp ngắn app tự gửi **một** `select_plan` v2; dòng chờ "Chút đang tìm bài hợp hơn…" + "Dừng" không che thẻ quy tắc. Chỉ gửi khi: tài khoản đăng nhập, đồng ý AI hiện hành, khả năng "ready" với hợp đồng v2, màn đang hiện, không mất mạng, học viên chưa bấm "Dừng tại đây". Dữ liệu gửi y như U4 (ngữ cảnh enum + `requestId` + `contract`).
- Một lần tự động cho mỗi lần mở màn và mỗi phiên bản ngữ cảnh; vẽ lại màn không gửi thêm; tối đa 3 lần tự động mỗi lần mở màn (đổi "Không nằm sàn" liên tục không đốt ngân sách); có khóa đang-gửi; rời màn hoặc đổi ngữ cảnh thì hủy/bỏ qua; không tự gửi lại khi lỗi.
- Mọi lỗi của lần tự động (kể cả hết lượt, đồng ý cũ, đổi cấu hình, quá giờ) ⇒ im lặng, giữ gợi ý quy tắc. Nút bấm tay giữ cách báo lỗi như U4.
- Lớp 2: máy chủ không còn trả `clarification` khi nhịp/hướng dẫn trống (trống = không lọc theo nhãn đó, `layer2Fits` vốn đã làm vậy); app cũng coi `clarification` của v2 là im lặng (máy chủ cũ chưa deploy). v1 giữ nguyên hỏi lại.
- Thẻ AI11: chọn theo quy tắc của lớp 2 (`ranker: "rule"`, máy chủ chỉ trả khi đúng một bài hợp) có lý do "Bài duy nhất hợp lựa chọn của bạn."; thẻ chuỗi Chút có chip "{count} động tác" (đếm đúng số bài của chuỗi; 3 vùng có 4 bài, "Hông và chân" có 3).
- Test thuần chứng minh không gửi trùng khi vẽ lại / StrictMode / đổi ngữ cảnh nhanh; spec Playwright đếm số lần gọi.
- `npm run check:quick`, `npm run test:unit`, `npm run check:ios15`, Playwright `practice-flow` + `ai-free-tier-consent` + `chut-text-box` xanh.

## 3. Phạm vi sửa
- Learner: `src/practice/layer2Client.ts` (bộ điều khiển tự chạy thuần, đọc v2 bỏ `clarification`, đếm số bài chuỗi Chút), `src/practice/PracticeFlowScreen.tsx`, `src/screens/practice/PracticeRoute.tsx` (truyền `capabilityReady`), `src/i18n/chut.ts` (2 khóa vi + bản en nội bộ vì kiểu `Record<keyof typeof viChut, string>` bắt buộc).
- Backend (không deploy): `supabase/functions/_shared/practiceAssistant.ts` một dòng: câu hỏi lại nhịp/hướng dẫn chỉ cho v1.
- Tests: `tests/practice-layer2-client.test.mjs`, `tests/ai-layer2.test.mjs`, `tests/practice-flow.spec.ts`.
- Mức rủi ro cao nhất: R3 theo [review matrix](../../.claude/skills/mcy-change-review/references/review-matrix.md), vì đổi thời điểm gửi dữ liệu cho AI thật (tự động thay vì bấm) và mỗi lần gọi có thể tốn ngân sách của Owner; cộng R2 (hợp đồng Edge).
- Thiết kế (cổng [mcy-design-gate](../../.claude/skills/mcy-design-gate/SKILL.md)): bảng [AI11 · Lớp 2 · học viên · màn kết quả](https://claude.ai/artifact/Uxw44YQsBvUdCFffPfPcHg#artboard-AI11-Lop2-hoc-vien-ket-qua), canvas bản `1796494759-d0cb`, Owner duyệt bằng lời 6/12 ("Đồng ý 7 đề xuất") và 7/12 ("Triển khai 3 phần chưa làm").
- Hiện trạng: commit `0f1b4a1`, cây sạch; hành vi phải giữ: lớp 1 hiện ngay, v1 hai bước và hỏi lại nhịp, "Dừng" im lặng, màn dừng, đồng ý thử miễn phí, ô viết Chút, AI tắt ⇒ y như hôm nay.

## 4. Cố ý không đụng
- Deploy Edge, migration, Supabase, bí mật, nhà cung cấp thật: không.
- Nút bấm tay "Chọn buổi từ danh mục đã duyệt": giữ (học viên tự bấm sau khi đã dừng hoặc lỗi); AI11 không vẽ nút này nhưng bỏ nó là đổi bố cục ngoài ba phần được giao — ghi ở mục 12.
- v1 (`reviewed-practice-1`): không tự chạy (hai bước `start_plan`, chưa có bảng vẽ cho tự chạy).
- Lý do riêng của thẻ AI (bước 2 "Hợp 10 phút, cảm giác…", bước 4 "Ngắn, cho vùng…"), câu "Hợp vùng…" của bước 1: chữ nháp khác, Owner chưa giao ⇒ không thêm.
- `src/Prototype.tsx`, `src/prototype.css`, runtime bảo vệ: không sửa.

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| `PracticeRoute` → `PracticeFlowScreen` | prop `capabilityReady` | màn kết quả, thử miễn phí | spec `practice-flow`, `ai-free-tier-consent` |
| `PracticeFlowScreen` tự gửi `select_plan` v2 | thời điểm gửi (mở màn) | lớp 1, Dừng, lỗi bấm tay, màn dừng | test thuần + spec đếm lần gọi |
| Edge `mcy-ai-assistant` v2 | không hỏi lại nhịp/hướng dẫn | v1 vẫn hỏi; ngân sách: nhánh `clarification` chưa từng giữ chỗ ngân sách | `tests/ai-layer2.test.mjs`, `tests/practice-assistant.test.mjs` |
| i18n `chut.ts` | 2 khóa | en chỉ là bản nội bộ | typecheck |
| iOS 15 (INC-001) | mã client mới | không `.at()`, `structuredClone`, lookbehind | `check:ios15` |

## 6. Bảo mật
- Không bí mật. Dữ liệu gửi đi không đổi so với U4; chỉ thời điểm gửi đổi (khi mở màn, đúng các cổng ở mục 2). Hạn mức ngày vẫn do máy chủ giữ; client thêm khóa đang-gửi, một lần mỗi phiên bản ngữ cảnh, trần 3 lần mỗi lần mở màn, không gửi khi mất mạng, không tự gửi lại.
- Máy chủ: nhịp/hướng dẫn trống ở v2 chỉ làm bộ lọc rộng hơn (vẫn chỉ trong danh mục Owner bật); model nhận `null` thay vì nhãn — ít dữ liệu hơn.

## 7. Hoàn tác
- Công tắc chính AI tắt (mặc định) ⇒ khả năng "disabled" ⇒ không tự chạy. Mã: revert các commit của nhánh. Máy chủ chưa deploy thì app vẫn an toàn (v2 `clarification` bị bỏ qua im lặng, không tốn ngân sách).

## 8. Các bước
| Bước | Nội dung | Ai làm (agent/mca) | Cỡ |
|---|---|---|---|
| 1 | Kế hoạch này + `check:plan` | agent U5 | S |
| 2 | Hàm thuần + bộ điều khiển tự chạy + test | agent U5 | M |
| 3 | Màn + route + i18n + một dòng máy chủ | agent U5 | M |
| 4 | Spec Playwright + cổng | agent U5 | M |

## 9. Cách thử
1. Hôm nay (AI tắt): check-in, mở "Gợi ý cho bạn": y như trước, không có gì tự gửi.
2. Khi Owner bật AI cho nhóm thử, deploy Edge mới và bật vài mục "cho AI chọn": mở "Gợi ý cho bạn" → thẻ quy tắc hiện ngay, dòng "Chút đang tìm bài hợp hơn…", rồi thẻ "Gợi ý bởi AI" thay lên đầu; không có câu hỏi nhịp.

## 10. Lệnh kiểm
- `npm run check:quick`
- `npm run test:unit`, `npm run check:ios15`
- `npx playwright test tests/practice-flow.spec.ts tests/ai-free-tier-consent.spec.ts tests/chut-text-box.spec.ts --workers=1 --timeout=90000` (Windows, `MCY_PLAYWRIGHT_CHANNEL=msedge`)

## 11. Rủi ro còn lại
- Edge chưa deploy: cho tới khi deploy, lần tự động trên staging nhận `clarification` và im lặng (không có thẻ AI).
- Chưa gọi Edge thật / nhà cung cấp thật; chỉ fixture. iPhone iOS 15 thật, TalkBack: CHƯA CHẠY.
- Rà soát độc lập (R3): đã có một lượt rà (điều phối viên, 7/12) "đạt, kèm sửa"; các sửa ở dưới.
- Hành vi cố ý (rà soát U5): học viên mở một bài hoặc thư viện rồi quay lại (`active` false rồi true) ⇒ thẻ AI bị xoá (chữ ký màn đổi), chỉ còn thẻ quy tắc và nút bấm tay; **không** tự hỏi lại, vì phiên bản ngữ cảnh đó đã được hỏi trong lần mở này (giữ an toàn ngân sách).
- Đổi tài khoản (A sang B) trong 600 ms chờ: khóa tự chạy gồm cả tài khoản (`autoSelectKey(userId, revision)`) và effect phụ thuộc `p.userId`, nên hẹn giờ của A bị huỷ, không có yêu cầu nào rời đi bằng closure của A; B được xét theo cổng của B (test thuần "U5 review: an account switch…").

## 12. Cần duyệt
- Deploy `mcy-ai-assistant` (dòng bỏ hỏi lại nhịp ở v2): chờ Owner yêu cầu, theo `mcy-supabase-rollout`.
- Có bỏ nút "Chọn buổi từ danh mục đã duyệt" ở lớp 2 cho đúng AI11 không: Owner quyết.
- Gộp `main`, push: chờ Owner yêu cầu.
- Bàn giao: câu chi tiết đồng ý AI ở `AccountDetailScreen.tsx:179` đã được sửa theo lời Owner 7/12 ("Đồng ý sửa lại câu đồng ý AI") cho đúng với yêu cầu tự động; bản nháp, Owner đọc lại.

## Progress
- [x] 1 kế hoạch
- [x] 2 hàm thuần + test (458ca9d)
- [x] 3 màn + route + i18n + máy chủ (458ca9d; Edge chưa deploy)
- [x] 4 spec + cổng (check:quick, test:unit, check:ios15 PASS; Playwright practice-flow + ai-free-tier-consent + chut-text-box 59/59 PASS, msedge, workers=1). Edge deploy, thiết bị iOS 15, TalkBack, QC độc lập: CHƯA CHẠY.
