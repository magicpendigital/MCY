<!-- plan-template v1 -->
# Kế hoạch — Chút lớp 1 nâng cấp (CL1)

Trạng thái: mock CL1 đã được Owner duyệt 3/12 ("Duyệt mock"); mã đang làm trên nhánh `claude/chut-l1-upgrade`, chờ Owner nhận. Lập **trước khi sửa code**; đây cũng là phiếu tiếp nhận (intake) theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md). Kiểm bằng `npm run check:plan plans/active/2026-12-04-chut-l1-upgrade.md`. Khi xong, cập nhật `PLAN.md` (việc của người điều phối, không phải nhánh này).

## 1. Mục tiêu
Chút (thẻ trợ lý ở Hôm nay) dùng câu trả lời "Sau tập" của chính người học để chọn chuỗi lần sau theo quy tắc, nói rõ vì sao ("Vì sao gợi ý này"), và xử lý buổi dừng sớm nhẹ nhàng hơn. Nguồn: bảng mock CL1 (canvas thiết kế MCY, hàng 5, https://claude.ai/artifact/Uxw44YQsBvUdCFffPfPcHg), Owner bấm "Duyệt mock" ngày 3/12; câu hỏi NOTES 1–9 theo đúng mock. Kế hoạch chương trình: [2026-12-03-chut-and-online-courses.md](2026-12-03-chut-and-online-courses.md).

## 2. Tiêu chí xong
- Hôm nay: một vùng được gợi ý (viền nhấn + "Gợi ý hôm nay") theo quy tắc R1–R6, kèm một câu lý do và liên kết "Vì sao gợi ý này" mở trang trượt đúng chữ mock; không có dữ liệu thì thẻ như hiện tại.
- Dừng sớm sau ≥1 bài: nút chính "Xong, về Hôm nay", câu hỏi cảm nhận thành liên kết phụ; lần sau gợi ý bản ngắn 2 bài cùng vùng.
- Dừng ở 0 bài: về Hôm nay, hiện một dòng trạng thái một lần.
- Sau "Khó chịu hơn" (≤7 ngày): không gợi ý vùng nào, lời chào thay bằng câu cố định đã chốt.
- Vẫn 3 chạm từ Hôm nay tới Phát (2 chạm với vùng gợi ý); không có chip 3/5/10 phút; không có AI.
- `npm run check:quick`, `npm run test:unit`, `npm run check:ios15`, `npm run check:runtime` xanh; Playwright chut-slice1 và các spec liên quan xanh.

## 3. Phạm vi sửa
- Vùng học viên: `src/chut/` (thêm `chutRules.ts`, bản ngắn trong `sequences.ts`, cờ `short` trong `practiceLog.ts`/`chutRun.ts`), `src/screens/chut/` (ChutCard, ChutSequenceScreen, ChutEndScreen, CSS chut), `src/screens/home/HomeScreen.tsx` (dòng trạng thái 0 bài), `src/app/guestJournal.ts` (giữ `practiceId` trên máy), `src/i18n/` (chuỗi mới vi + en nháp).
- Kiểm: `tests/chut-rules.test.mjs` (mới, thêm vào danh sách `unit` trong `scripts/run-suite.mjs`), `tests/chut-slice1.spec.ts` và spec liên quan.
- Mức rủi ro cao nhất: R2 theo [review matrix](../../.claude/skills/mcy-change-review/references/review-matrix.md), vì đổi màn chính của học viên và hai hành vi đã duyệt (R2-1 câu hỏi sau dừng sớm; HV-11 dừng ở 0 bài), dữ liệu mới chỉ trên máy.
- Thiết kế (cổng [mcy-design-gate](../../.claude/skills/mcy-design-gate/SKILL.md)): bảng mock CL1 trên canvas, Owner duyệt 3/12.
- Hiện trạng: commit b93b31c, tệp đang dở của người khác: không (worktree riêng); hành vi đang chạy phải giữ: 3 chạm tới Phát, đếm ngược 3 giây, câu hỏi một chạm, X0–X3 (tuần này, chia sẻ, lời mời, đồng bộ tài khoản), màn đau cố định.

## 4. Cố ý không đụng
- Runtime bảo vệ (`src/App.tsx`, `src/main.tsx`, `src/styles.css`, `src/mobile/`…): BottomSheet trượt vào cả khi giảm chuyển động; không sửa, ghi rủi ro.
- Schema Supabase / migration / Edge: không đổi; hàng đồng bộ X3 giữ đúng 9 khóa (trường mới không gửi đi).
- `content/` đã duyệt; chip thời lượng 3/5/10 phút (Owner không chọn); AI.
- Chữ đã chốt khác của Chút, màn đau, lời mời tài khoản: giữ nguyên.

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| Thẻ Chút ở Hôm nay | Vùng gợi ý, câu lý do, trang "Vì sao", biến thể R1/R5 | Khách và người đăng nhập; 4 chip 2x2, ≥48px | chut-slice1.spec.ts |
| Màn chuỗi | Bản ngắn 2 bài, dòng lý do bản ngắn | Đếm ngược, tự chuyển, mời bạn | chut-slice1.spec.ts |
| Màn kết thúc | Chế độ dừng sớm (màn 7), câu lý do màn 10 | Chia sẻ, lời mời N=2, tuần này | chut-slice1, share-card, practice-flow |
| Nhật ký khách `mcy.guest.journal.v1` | Thêm `practiceId` (chỉ trên máy) | Hành trình đọc nhật ký | guest journal parse/serialize; Hành trình |
| Nhật ký buổi `mcy.practice.log.v1` | Thêm `short` (chỉ trên máy) | Tuần này, đồng bộ X3 (hàng 9 khóa) | practice-sync.spec.ts, test:chut |
| i18n | Khóa mới vi + en nháp | en đủ khóa | typecheck |
| iOS 15 | CSS/TS mới | Không dùng API cấm | check:ios15 |

Xét: giao diện/điều hướng/ngôn ngữ/trợ năng (role=status, aria-label chip), lưu trữ trên máy (2 trường mới), đồng ý (người đăng nhập không có đồng ý lưu cảm nhận → R6), không có AI/nội dung/media mới, không đụng runtime bảo vệ, iOS 15.

## 6. Bảo mật
- Không bí mật, không gọi mạng mới. Câu trả lời chỉ đọc trên máy (khách) hoặc từ lịch sử/tài khoản đã có (người đăng nhập có đồng ý). Trường mới không vào hàng đồng bộ. Không thư viện mới.

## 7. Hoàn tác
- Revert các commit của nhánh; dữ liệu cũ vẫn đọc được (trường mới là tùy chọn, bản cũ bỏ qua chúng).

## 8. Các bước
| Bước | Nội dung | Ai làm (agent/mca) | Cỡ |
|---|---|---|---|
| 1 | Kế hoạch này + check:plan | agent | S |
| 2 | `chutRules.ts` thuần + bản ngắn + cờ `short` + `practiceId` khách + test node | agent | M |
| 3 | Thẻ Chút: gợi ý, lý do, trang "Vì sao", R1/R5 | agent | M |
| 4 | Màn chuỗi bản ngắn; dừng 0 bài; màn 7 và màn 10 | agent | M |
| 5 | Playwright cập nhật; kiểm 390px; báo cáo | agent | M |

## 9. Cách thử
1. Mở web, vào thử như khách, chọn Cổ và vai, xem hết bài 1 rồi "Dừng chuỗi": thấy "Xong, về Hôm nay" là nút chính.
2. Về Hôm nay: Cổ và vai có "Gợi ý hôm nay · bản ngắn", câu lý do, bấm "Vì sao gợi ý này" đọc trang giải thích.
3. Mở một chuỗi rồi "Dừng chuỗi" ngay: về Hôm nay có dòng "Chưa xong bài nào nên Chút không ghi buổi này."
4. Xem hết một chuỗi, chọn "Khó chịu hơn": về Hôm nay, không vùng nào được gợi ý, có câu nghỉ ngơi cố định.

## 10. Lệnh kiểm
- `npm run check:quick`
- `npm run test:unit`, `npm run check:ios15`, `npm run check:runtime`
- Playwright (Edge): `tests/chut-slice1.spec.ts tests/practice-flow.spec.ts tests/practice-sync.spec.ts tests/learner-ux.spec.ts tests/share-card.spec.ts`
- Kiểm tay 390px bằng `npm run dev`, ảnh vào `test-results/`.

## 11. Rủi ro còn lại
- iPhone iOS 15 thật, TalkBack/VoiceOver: chưa chạy.
- Chuỗi chữ cần thêm ngoài mock (nếu có) ghi "chưa duyệt" trong báo cáo, Owner cần đọc.
- Bản tiếng Anh của chữ mới là nháp nội bộ.
- Buổi từ máy khác (tài khoản) có thể không có câu trả lời gắn mã buổi → rơi về R4 (chỉ luân phiên).

## 12. Cần duyệt
- Owner nhận nhánh và cho gộp vào `main`; push cần yêu cầu riêng của Owner.
- Owner đọc các chuỗi "chưa duyệt" (nếu có) trong báo cáo.

## Progress
- [x] 1 Kế hoạch
- [x] 2 Quy tắc + dữ liệu trên máy + test node (96dfb66)
- [x] 3 Thẻ Chút (6775e94)
- [x] 4 Màn chuỗi, dừng 0 bài, màn 7/10 (9021fa3)
- [x] 5 Playwright, kiểm tay 390px (ảnh `test-results/cl1-manual/`, không commit), báo cáo — chờ Owner nhận nhánh
