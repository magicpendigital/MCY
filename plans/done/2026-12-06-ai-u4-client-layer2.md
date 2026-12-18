<!-- plan-template v1 -->
# Kế hoạch — U4: app học viên dùng lớp 2 "Trợ lý chọn" (hợp đồng `reviewed-practice-2`)

> **ĐÃ ĐÓNG 18/12/2026** — Owner xác nhận "Đóng" trong chat ngày 18/12/2026 (dòng 20 PLAN.md). Chuyển từ `plans/active/`; nội dung giữ nguyên. AI vẫn **tắt**; các cổng M3 và việc còn lại xem [Lộ trình tổng thể](../active/2026-12-17-master-roadmap-to-launch.md) và [ai-provider-gateway](../active/2026-12-05-ai-provider-gateway.md).

Trạng thái: đã duyệt (Owner trả lời "Có" cho U4, 6/12). Lập **trước khi sửa code**; đây cũng là phiếu tiếp nhận (intake) theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md). Kiểm bằng `npm run check:plan plans/done/2026-12-06-ai-u4-client-layer2.md`. Khi xong, điều phối viên cập nhật `PLAN.md` (agent này không sửa `PLAN.md`).

## 1. Mục tiêu
App học viên hiện chỉ hỏi máy chủ hợp đồng `reviewed-practice-1`, nên danh mục "cho AI chọn" của Owner (S7, [kế hoạch](2026-12-05-ai-s7-layer2.md)) chưa bao giờ tới học viên. U4 cho app hỏi bằng `contract: "reviewed-practice-2"`, đọc đúng hình dạng trả lời v2 (một bài video hoặc một chuỗi Chút, mã + phiên bản nội dung, `ranker` "ai"/"rule"), mở đúng bài/chuỗi khi học viên bấm "Bắt đầu", và lặng lẽ giữ gợi ý theo quy tắc khi máy chủ không có gì. Nguồn: Owner "Có" cho U4 (6/12, qua điều phối viên); PLAN.md dòng 38 ("Còn lại: client lớp 2 sang hợp đồng v2 (U4)").

## 2. Tiêu chí xong
- Kiểm khả năng gửi `{ action: "capability", contract: "reviewed-practice-2" }`; chỉ "sẵn sàng" khi máy chủ trả `available: true` và `contractVersion` là v2 (hoặc v1 như trước: client nhớ hợp đồng máy chủ xác nhận).
- Khi máy chủ xác nhận v2: "Chọn buổi từ danh mục đã duyệt" gửi `{ action: "select_plan", contract: "reviewed-practice-2", requestId, context }`, không bao giờ gửi `start_plan`, `sessionId`, `contentVersion`.
- Trả lời v2 `selected` chỉ được nhận khi đúng khóa, đúng `contextRevision` và `requestId`, `kind` hợp lệ, id/phiên bản đúng mẫu; chuỗi Chút chỉ nhận khi phiên bản trùng phiên bản chuỗi app đang phát và chuỗi dựng được đủ (không dự phòng, đúng độ dài); bài video chỉ nhận khi bài có trong danh mục học viên và đang hiện. Không khớp ⇒ im lặng, giữ quy tắc.
- Thẻ kết quả theo bảng AI11 đã duyệt: nhãn "Gợi ý bởi AI · trong bài đã duyệt" chỉ khi `ranker: "ai"`, nhãn "Gợi ý theo quy tắc" khi `ranker: "rule"`; tên bài, số phút, "Không nằm sàn" chỉ khi học viên đã chọn tránh sàn; lý do dùng câu đã có; "Bắt đầu" mở trang bài học hoặc luồng Chút có sẵn. Danh sách quy tắc vẫn ở dưới (bỏ bài trùng).
- v2 `ai_layer2_unavailable` / `ai_temporarily_unavailable` ⇒ không hiện câu lỗi (AI11 bước 3). v1 giữ nguyên mọi hành vi cũ.
- Mặc định không đổi: AI tắt ⇒ khả năng "disabled" ⇒ app y như hôm nay (lớp 1).
- `npm run check:quick`, `npm run test:unit` (gồm test mới `test:practice-layer2-client`), `npm run check:ios15`, Playwright `practice-flow` (+ hồi quy `ai-free-tier-consent`, `chut-text-box`) xanh.

## 3. Phạm vi sửa
- Vùng Learner: `src/practice/layer2Client.ts` (mới, hàm thuần), `src/practice/PracticeFlowScreen.tsx`, `src/screens/practice/PracticeRoute.tsx`, `src/app/PracticeCapabilityObserver.tsx`, `src/app/model.ts`, `src/app/state.tsx` (thêm `aiPracticeContract`).
- Tests: `tests/practice-layer2-client.test.mjs` (mới), `package.json` (script), `scripts/run-suite.mjs` (thêm vào `unit`), `tests/practice-flow.spec.ts` (ca v2 mới).
- Mức rủi ro cao nhất: R2 theo [review matrix](../../.claude/skills/mcy-change-review/references/review-matrix.md), vì đổi hợp đồng client ↔ Edge AI và màn học viên; không đổi máy chủ, quyền, đồng ý hay dữ liệu gửi đi (vẫn chỉ ngữ cảnh enum như v1).
- Thiết kế (cổng [mcy-design-gate](../../.claude/skills/mcy-design-gate/SKILL.md)): bảng [AI11 · Lớp 2 · học viên · màn kết quả](https://claude.ai/artifact/Uxw44YQsBvUdCFffPfPcHg#artboard-AI11-Lop2-hoc-vien-ket-qua), canvas bản `1796494759-d0cb`, Owner duyệt bằng lời 6/12 ("Đồng ý 7 đề xuất", ghi trong [kế hoạch giao diện AI](2026-12-06-ai-ui-build.md)). U4 chỉ dùng chữ đã có trong `src/i18n/chut.ts` (U2), không thêm chữ mới.
- Hiện trạng: commit `b30100f`, cây sạch, không có tệp đang dở của người khác; hành vi phải giữ: lớp 1 hiện ngay, "Dừng" im lặng, v1 hai bước `start_plan`, màn dừng, hỏi lại nhịp/hướng dẫn, đồng ý thử miễn phí, ô viết Chút (`chut-intent-1`).

## 4. Cố ý không đụng
- Máy chủ (`supabase/functions/**`, migration): đã có v2, không sửa, không deploy.
- AI chạy nền tự động khi mở màn (AI11 bước 1): thay đổi lúc gửi dữ liệu cho AI (hôm nay học viên phải bấm), ngoài phạm vi U4; ghi ở mục 12.
- Bỏ màn hỏi lại nhịp (AI11): máy chủ v2 vẫn hỏi lại khi nhịp/hướng dẫn trống; app giữ cách hỏi hiện có. Ghi ở mục 12.
- Câu lý do riêng cho một bài ("Bài duy nhất hợp…") và "4 động tác": chữ nháp chưa có trong app, không thêm.
- `src/Prototype.tsx`, `src/prototype.css`, runtime bảo vệ: không sửa.

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| `PracticeCapabilityObserver` → Edge `mcy-ai-assistant` | thân capability thêm `contract` v2; nhận v1 hoặc v2 | nút "Chọn buổi hôm nay cùng AI" (CheckinFooter), tiêu đề "AI và điều được nhớ", thẻ thử miễn phí | test thuần + spec `practice-flow`, `ai-free-tier-consent` |
| `PracticeFlowScreen` select | thân v2, đọc `choice` | lớp 1, Dừng, lỗi đồng ý/hạn mức | test thuần + spec |
| Mở bài | `onOpenLesson` (có sẵn), `onOpenChut` (mới, `startChutRun` + `chutSequence`) | luồng Chút, trang bài học | spec v2 |
| Ô viết Chút `chut-intent-1` | không đổi | `chut-text-box` | hồi quy spec |
| iOS 15 (INC-001) | mã client mới | không dùng `.at()`, `structuredClone`, lookbehind | `check:ios15` |
| Ngôn ngữ | dùng khóa có sẵn vi/en | — | không thêm khóa |

## 6. Bảo mật
- Không bí mật. Dữ liệu gửi đi không đổi so với v1 (ngữ cảnh enum + `requestId`), thêm đúng một trường `contract`.
- Trả lời máy chủ là đầu vào không tin cậy: kiểm khóa chặt; id chỉ dùng để tra trong danh mục học viên đã tải, không bao giờ dựng URL hay hiện id thô.
- Chuỗi Chút: phiên bản phải trùng hằng số `CHUT_SEQUENCES` mà `tests/ai-layer2.test.mjs` giữ khớp mã chuỗi.

## 7. Hoàn tác
- Công tắc chính AI tắt (mặc định) hoặc Owner không bật mục nào ⇒ lớp 2 không chạy. Mã: revert các commit của nhánh.

## 8. Các bước
| Bước | Nội dung | Ai làm (agent/mca) | Cỡ |
|---|---|---|---|
| 1 | Kế hoạch này + `check:plan` | agent U4 | S |
| 2 | `layer2Client.ts` + test thuần | agent U4 | M |
| 3 | Observer, màn kết quả, route | agent U4 | M |
| 4 | Spec Playwright v2 + cổng | agent U4 | M |

## 9. Cách thử
1. Hôm nay (AI tắt): đăng nhập, làm check-in, mở "Gợi ý cho bạn": thấy y như trước (gợi ý theo quy tắc).
2. Khi Owner bật AI cho nhóm thử và đánh dấu vài bài/chuỗi Chút "cho AI chọn": bấm "Chọn buổi từ danh mục đã duyệt" → thẻ "Gợi ý bởi AI · trong bài đã duyệt" lên đầu, bấm "Bắt đầu" mở bài hoặc chuỗi Chút.

## 10. Lệnh kiểm
- `npm run check:quick`
- `npm run test:unit`, `npm run check:ios15`
- `npx playwright test tests/practice-flow.spec.ts tests/ai-free-tier-consent.spec.ts tests/chut-text-box.spec.ts --workers=1 --timeout=90000` (Windows, `MCY_PLAYWRIGHT_CHANNEL=msedge`)

## 11. Rủi ro còn lại
- Chưa gọi Edge thật với v2 (AI tắt, không gọi nhà cung cấp); chỉ fixture.
- Chuỗi Chút được nhận theo phiên bản + độ dài + không dự phòng, chưa so từng mã YouTube trên máy (danh mục snapshot đổi mã mà giữ độ dài thì app phát khác bản Owner bật).
- iPhone iOS 15 thật, TalkBack: CHƯA CHẠY.

## 12. Cần duyệt
- AI11 bước 1 "AI chạy nền khi mở màn" và bỏ hỏi lại nhịp: cần Owner quyết riêng (đổi thời điểm gửi dữ liệu cho AI; máy chủ v2 vẫn hỏi nhịp).
- Gộp `main`, push, deploy: chờ Owner yêu cầu.

## Progress
- [x] 1 kế hoạch
- [x] 2 hàm thuần + test (ea88e00; `test:practice-layer2-client` 7/7 PASS)
- [x] 3 màn + route + observer (eaa3e87)
- [x] 4 spec + cổng (a11f970): check:quick, test:unit, check:ios15 PASS; Playwright msedge `practice-flow` 25/25, `ai-free-tier-consent` + `chut-text-box` 26/26 PASS. Chờ Owner duyệt gộp `main`.
