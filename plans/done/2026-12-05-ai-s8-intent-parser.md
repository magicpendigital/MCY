<!-- plan-template v1 -->
# Kế hoạch — S8: Chút lớp 3a, bộ hiểu câu ngắn trên máy (không mạng) + GAP 5

> **ĐÃ ĐÓNG 18/12/2026** — Owner xác nhận "Đóng" trong chat ngày 18/12/2026 (dòng 20 PLAN.md). Chuyển từ `plans/active/`; nội dung giữ nguyên. AI vẫn **tắt**; các cổng M3 và việc còn lại xem [Lộ trình tổng thể](../active/2026-12-17-master-roadmap-to-launch.md) và [ai-provider-gateway](../active/2026-12-05-ai-provider-gateway.md).

Trạng thái: đang làm (2026-12-05), nhánh `claude/ai-s8-intent-parser`, gốc `9b3823d` (main). Lập **trước khi sửa code**; đây cũng là phiếu tiếp nhận (intake) theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md). Kiểm bằng `npm run check:plan plans/done/2026-12-05-ai-s8-intent-parser.md`. Kế hoạch mẹ: [2026-12-05-ai-provider-gateway.md](../active/2026-12-05-ai-provider-gateway.md) dòng S8.

> Ghi chú 6/12: giới hạn câu nay là **1.000 ký tự** (`CHUT_INTENT_MAX_CHARS = 1000`, lát U3 của [2026-12-06-ai-ui-build.md](2026-12-06-ai-ui-build.md)); các chỗ "120" dưới đây là lịch sử. Migration đã áp không sửa.

## 1. Mục tiêu
Làm bước 3a của thiết kế trợ lý ([ai-assistant-central-design.md](../backlog/ai-assistant-central-design.md) mục 8): một hàm thuần chạy trên máy, đọc một câu ngắn (≤ 120 ký tự) tiếng Việt/Anh và trả về **chỉ giá trị enum đóng**: vùng Chút, số phút, ý định tập; không hiểu thì "hỏi lại bằng chip" (`clarify`), gặp từ dừng thì dừng cứng (`stop`, tự hại ưu tiên hơn y tế), không bao giờ lặp lại chữ người dùng. Không gọi mạng, không lưu, không có giao diện ở bước này (ô nhập chữ đi cùng S9, sau cổng thiết kế và đồng ý mới). Đồng thời đóng GAP 5: nhật ký tập trên máy chỉ giữ 4 mã vùng Chút. Nguồn: kế hoạch mẹ, dòng S8 (Owner duyệt thứ tự bước 5/12); bộ kiểm [2026-12-04-chut-layer3-safety-gaps.md](../backlog/2026-12-04-chut-layer3-safety-gaps.md).

## 2. Tiêu chí xong
- `src/chut/intentParser.ts` xuất `parseChutIntent`, `CHUT_INTENT_MAX_CHARS = 120`; mọi test 3a đang BLOCKED trong `tests/chut-layer3-safety.test.mjs` chạy thật và PASS, không nới hay bỏ ca firm nào; ca OPEN vẫn mở.
- Chuẩn hóa chữ và bảng từ dừng nằm trong một tệp không phụ thuộc gì (`src/chut/chutIntentText.ts`) để S9 sao y sang Edge; danh sách 46 cụm ghi `proposed_pending_named_reviewer`, không có bản ghi duyệt.
- GAP 5: `parsePracticeLog` chỉ giữ `regionId` thuộc 4 vùng (hoặc null); mục hợp lệ cũ giữ nguyên; test GAP 5 PASS ở `MCY_L3_STRICT=1`.
- Test mới cho chuẩn hóa và các mặc định của bộ hiểu câu, có trong danh sách `unit`.
- `npm run check:quick`, `npm test`, `npm run test:chut-layer3`, `MCY_L3_STRICT=1 npm run test:chut-layer3` (chỉ còn GAP 1/2/3/6/7 của handler cũ, thuộc S9), `npm run check:ios15`, `npm run check:runtime`, `npm run check:plan` chạy xanh.

## 3. Phạm vi sửa
- Mới: `src/chut/chutIntentText.ts`, `src/chut/intentParser.ts`, `tests/chut-intent-parser.test.mjs`. Sửa: `src/chut/practiceLog.ts` (GAP 5), `tests/practice-log.test.mjs`, `tests/chut-layer3-safety.test.mjs` (chỉ đổi nhãn GAP 5 thành test bắt buộc vì đã đóng, như GAP 4), `package.json` + `scripts/run-suite.mjs` (một lệnh test mới), `tsconfig.json` (`allowImportingTsExtensions`, xem mục 5), `plans/backlog/2026-12-04-chut-layer3-safety-gaps.md`, kế hoạch mẹ (dòng S8), `PLAN.md`. Vùng: Learner app (`src/chut/`), Tests, Tooling.
- Mức rủi ro cao nhất: R2 theo [review matrix](../../.claude/skills/mcy-change-review/references/review-matrix.md), vì đổi cách đọc trạng thái lưu trên máy (nhật ký tập) và thêm mã an toàn sức khỏe chưa nối vào màn nào (khi nối ở S9 thì thành R3).
- Thiết kế (cổng [mcy-design-gate](../../.claude/skills/mcy-design-gate/SKILL.md)): miễn ở S8, vì không có gì người dùng thấy: không màn, không chữ, không ô nhập; ô nhập chữ phải qua bảng vẽ Owner duyệt ở S9.
- Hiện trạng: commit `9b3823d`, tệp đang dở của người khác: không (worktree riêng). Hành vi phải giữ: nhật ký tập, tuần này, gợi ý Chút R1–R6, đồng bộ tài khoản X3, lớp 2 (`practiceAssistant.ts`).

## 4. Cố ý không đụng
- `supabase/` toàn bộ (S7 đang làm `practiceContract.ts`, `practiceAssistant.ts`, `reviewedPracticeCatalog.ts`; bản sao Edge của chuẩn hóa là việc S9).
- `src/Prototype.tsx`, `src/prototype.css`, mọi màn Chút: `parseChutIntent` chưa được gọi từ màn nào.
- Runtime bảo vệ (`src/App.tsx`, `src/main.tsx`, `src/styles.css`, `src/mobile/`, `vite.config.ts`, `worker/`, `scripts/prepare-sites-build.mjs`).
- Danh sách từ dừng: dùng đúng 46 cụm đề xuất, không thêm bớt; các câu `openForReviewer` không được quyết ở đây.

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| `parsePracticeLog` (Hôm nay, Hành trình, thẻ Chút, đồng bộ X3) | Mục có `regionId` ngoài 4 vùng bị bỏ khi đọc | Mục hợp lệ giữ nguyên; vùng do app ghi luôn là 1 trong 4 mã của `CHUT_REGIONS` | `startChutRun` nhận `ChutRegionId`; `practiceSync.ts` cũng chỉ gửi 4 mã; test practice-log, chut-rules, learner-practice |
| `intentParser.ts`, `chutIntentText.ts` | Mã mới, chưa ai gọi | Không có | grep: không màn nào import; test tĩnh của bộ L3 cấm `console`, ghi bảng |
| `tsconfig.json` | Cho phép `import ... from "./x.ts"` (chỉ typecheck, `noEmit`) | Node test nạp trực tiếp tệp `.ts`; Vite xử lý đuôi `.ts` | `npm run typecheck`, `check:ios15` (build thật) |
| iOS 15 (INC-001) | Mã chỉ dùng `normalize`, regex không lookbehind, không `\p{}`, không API mới | Màn học viên | `npm run check:ios15`; iPhone thật CHƯA CHẠY |
| Giao diện/ngôn ngữ/trợ năng, dữ liệu server, đồng ý, AI thật | Không đổi | — | Không có tệp nào thuộc các vùng đó trong diff |

## 6. Bảo mật
- Đầu vào không tin cậy: từ dừng được quét trên **toàn bộ** câu (thời gian tuyến tính, khoảng 0,3 giây cho ba đầu vào khổng lồ trong test), sau đó câu dài hơn 120 ký tự (đếm sau NFC) bị từ chối; chỉ câu trong giới hạn mới được đọc vùng (ca 100 000 ký tự và 5 000 ký tự vô hình < 2 giây).
- Kết quả không bao giờ chứa chữ người dùng; không mạng, không lưu, không log, không hẹn giờ (test bắt).
- Không bí mật, không thư viện mới, không thao tác ra ngoài.

## 7. Hoàn tác
- Mã 3a chưa được gọi ở đâu: revert commit là đủ. GAP 5: revert `practiceLog.ts` trả lại mẫu cũ; không có dữ liệu nào bị sửa trên máy (mục lạ chỉ bị bỏ qua khi đọc, lần ghi sau mới mất).

## 8. Các bước
| Bước | Nội dung | Ai làm (agent/mca) | Cỡ |
|---|---|---|---|
| 1 | Kế hoạch này | Claude Opus 5.5 | S |
| 2 | `chutIntentText.ts` (chuẩn hóa, 46 cụm đề xuất) + `intentParser.ts` | Claude Opus 5.5 | M |
| 3 | GAP 5 trong `practiceLog.ts` + test | Claude Opus 5.5 | S |
| 4 | Test mới, chạy cổng, cập nhật tài liệu, PLAN | Claude Opus 5.5 | S |
| 5 | Rà soát độc lập và gộp vào main | điều phối viên | S |

## 9. Cách thử
1. Ở S8 không có gì để bấm trong app. Owner xem báo cáo test: `npm run test:chut-layer3` cho thấy các ca 3a chạy thật (không còn "BLOCKED: 3a").
2. Từ S9 (khi có ô nhập): gõ "mỏi vai 5 phút" → gợi ý Cổ và vai 5 phút; gõ "chóng mặt" → câu dừng cố định, không gợi ý tập.

## 10. Lệnh kiểm
- `npm run check:quick`
- `npm test`, `npm run test:chut-layer3`, `MCY_L3_STRICT=1 npm run test:chut-layer3`, `npm run check:ios15`, `npm run check:runtime`, `npm run check:plan`.
- Không cần `test:runtime`: không có màn nào đổi. iPhone iOS 15 thật: CHƯA CHẠY.

## 11. Rủi ro còn lại
- Danh sách 46 từ dừng chưa có người duyệt chuyên môn có tên: lớp 3 không được bật cho tới khi có. Ca chưa bắt được (đau ngực, ngất, bệnh nền, thuốc) nằm trong câu hỏi mở cho người duyệt.
- Mặc định tạm do agent chọn, chờ Owner quyết: dưới 16 tuổi (theo `public/terms.html`) hoặc nói "lớp 1–12" thì từ chối; chữ Cyrillic/Hy Lạp lẫn vào thì hỏi lại; "đau" mức thường không dừng (theo mục 9 kế hoạch mẹ "đau lưng nhẹ, 10 phút → gợi ý"); tiếng Anh không nhận vùng (chỉ nhận từ dừng).
- So khớp bỏ dấu vẫn có va chạm (lung tung/lưng, hong/hông khi gõ không dấu).
- Giới hạn đã biết của quét từ dừng: cụm ngắn hơn 6 chữ cái (tự tử, tự hại, dizzy, cure, treat, tê tay, dữ dội) không được dò khi các chữ dính liền ("tựtử" → hỏi lại vùng, không dừng); "ԛure" (ԛ giống q, không giống c) → hỏi lại vùng. Câu có chữ ngoài bảng chữ Việt/Anh luôn hỏi lại, không gợi ý.

## 12. Cần duyệt
- Owner: chỉ định người duyệt chuyên môn có tên cho 46 cụm và các câu mở; ngưỡng tuổi; có nhận vùng bằng tiếng Anh không. ****Owner trả lời 6/12 (chat):** Owner là người duyệt có tên và đồng ý phương án đề xuất** (46 cụm + 3 gốc tiếng Anh, ngưỡng tuổi dưới 16, các câu mở theo hướng thận trọng đã ghi). Nhãn trong mã `CHUT_STOP_LIST_STATUS` vẫn là `proposed_pending_named_reviewer` cho tới khi Owner tự ghi bản duyệt hoặc bảo đổi nhãn.
- Gộp vào `main` (điều phối viên), push (Owner yêu cầu riêng).

## Progress
- [x] 1 Kế hoạch
- [x] 2 Bộ hiểu câu 3a (`07fba61`, `1b0f9ae`): 15 test 3a chạy thật, PASS; ca OPEN lệch gợi ý ghi ở mục 6 của kế hoạch bộ kiểm
- [x] 3 GAP 5 (`1aff96b`): test GAP 5 thành test bắt buộc, PASS
- [x] 4 Test mới `test:chut-intent` (8/8), tài liệu, PLAN; cổng chạy trước khi bàn giao (kết quả trong báo cáo)
- [x] 5a Rà soát độc lập (FIX FIRST) đã sửa ở `bff46ec`: (1) ký tự vô hình giữa hai từ: quét cả bản xóa và bản thay bằng dấu cách; (2) ð/Ð thành đ; ı, ɑ, ɡ và chữ Cyrillic bổ sung được quy về Latin khi quét từ dừng; chữ ngoài bảng chữ Việt/Anh thì hỏi lại; (3) quét "chữ dính liền" cho cụm từ 6 chữ cái trở lên, chỉ trên trọn các từ liền nhau; (4) thêm danh sách RIÊNG 3 gốc tiếng Anh `suicid`, `pregnan`, `injur` ghi `proposed_extra_pending_named_reviewer`, KHÔNG sửa 46 cụm; "tự sát", "có bầu", "mang bầu", "chết" để làm câu hỏi mở cho người duyệt; (a) quét từ dừng toàn bộ câu; (b) tuổi viết với số 0 đứng đầu, chữ số Ả Rập-Ấn và chữ số khác, số bằng chữ tiếng Anh (đến fifteen) và tiếng Việt ("mười lăm tuổi"); (c) "em bé", "child pose", "lớp 5" vẫn bị từ chối (thận trọng), là câu hỏi mở cho Owner; (d) giới hạn 120 đếm sau NFC. Test mới trong `tests/chut-intent-parser.test.mjs` (13/13).
- [ ] 5b Rà soát lại và gộp vào main (điều phối viên)
