<!-- plan-template v1 -->
# Kế hoạch — Chút lớp 1 nâng cấp (CL1)

Trạng thái: **ĐÃ ĐÓNG 20/12/2026** (Owner xác nhận đóng 20/12/2026 (chat), "theo đề xuất"; mọi ô tiến độ đã xong). Lưu ý: trạng thái cũ ghi "chờ Owner nhận". Ghi chú trạng thái cũ ngay dưới đây giữ làm lịch sử: mock CL1 đã được Owner duyệt 3/12 ("Duyệt mock"); mã đang làm trên nhánh `claude/chut-l1-upgrade`, chờ Owner nhận. Lập **trước khi sửa code**; đây cũng là phiếu tiếp nhận (intake) theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md). Kiểm bằng `npm run check:plan plans/done/2026-12-04-chut-l1-upgrade.md`. Khi xong, cập nhật `PLAN.md` (việc của người điều phối, không phải nhánh này).

## 1. Mục tiêu
Chút (thẻ trợ lý ở Hôm nay) dùng câu trả lời "Sau tập" của chính người học để chọn chuỗi lần sau theo quy tắc, nói rõ vì sao ("Vì sao gợi ý này"), và xử lý buổi dừng sớm nhẹ nhàng hơn. Nguồn: bảng mock CL1 (canvas thiết kế MCY, hàng 5, https://claude.ai/artifact/Uxw44YQsBvUdCFffPfPcHg), Owner bấm "Duyệt mock" ngày 3/12; câu hỏi NOTES 1–9 theo đúng mock. Kế hoạch chương trình: [2026-12-03-chut-and-online-courses.md](../active/2026-12-03-chut-and-online-courses.md).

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

## 13. Kết quả đo (3/12, máy Windows của nhánh, Edge)
- **Gói JS bản production** (`vite build`, cùng môi trường không có biến Supabase, b93b31c so với nhánh 9768c34): tổng JS 1 453 386 → 1 466 430 byte (+13 044, gzip 451 685 → 455 493, +3 808); toàn bộ phần tăng nằm ở chunk vào `index` (449 159 → 462 203, gzip +3 787) vì thẻ Chút ở Hôm nay nằm trong chunk này; CSS +2 156 byte (gzip +309). Không thư viện mới, số chunk giữ 63.
- **Thời gian mở Hôm nay** (bản production phục vụ từ đĩa, khách đã vào, tải lại 8 lần mỗi lượt, CPU chậm 4 lần, 2 lượt xen kẽ; trung vị): thẻ Chút hiện 269 / 237 ms (b93b31c) và 276 / 206 ms (nhánh); dòng "N bài · ~M phút" trên chip hiện 316 / 291 ms và 361 / 312 ms. Chênh lệch nằm trong dao động giữa các lượt; chưa đo trên điện thoại thật.
- **Danh mục không tải hai lần:** mỗi lần mở chỉ một yêu cầu `manifest.json`; màn chuỗi dùng lại lời hứa đã lưu của `loadCatalog`.
- **Test chập chờn (QC 3/12):** nguyên nhân thật không nằm ở mã nhánh. `loadCatalog` chờ `manifest.json` ở máy chủ giả `https://mcy-playwright.invalid`; trên Windows lỗi DNS của tên này có lúc mất khoảng 21 giây (đo được ở cả b93b31c và nhánh), trong lúc đó chip trống và màn chuỗi đứng ở "Đang mở bài học…". Sửa trong test: `chut-slice1`, `share-card`, `invite-link` trả 404 ngay cho manifest (như các spec khác đã làm), không nới điều kiện nào. Sau sửa: `chut-slice1 --repeat-each=2` 32/32 và `chut-slice1 + share-card + invite-link --repeat-each=2` 56/56, 2 worker, không chạy lại. `learner-ux` chưa sửa (ngoài phạm vi): cả file 38/39, đỏ 1 bài (dòng 674) vì Khám phá đứng ở "Đang mở thư viện bài học…", cùng nguyên nhân; 3 bài QC nêu chạy riêng `--repeat-each=2` 6/6.
- **Lỗi thật cũ phát hiện thêm (không thuộc CL1, chưa sửa):** `fetchManifest` không có giới hạn thời gian, nên mạng chậm hoặc treo làm danh mục (Chút, Khám phá, màn chuỗi) chờ tới khi yêu cầu tự hỏng, dù bản đóng gói đã có sẵn. Đề xuất đưa vào backlog: giới hạn thời gian cho manifest (dùng wrapper trong `src/compat`, không dùng `AbortSignal.timeout`) và cho các spec còn lại trả 404 manifest dùng chung.

## 14. Chờ Owner quyết (nhánh không tự quyết)
- (a) **Thứ tự quy tắc:** mã xét R1 → R2 → R5 → R3/R4 (R5 sau R2, trước R3/R4), trong khi NOTES của mock ghi "kiểm từ trên xuống" theo thứ tự R1…R6. Đọc đúng từng chữ thì R5 không bao giờ tới được vì R4 khớp mọi trường hợp còn lại. Owner chọn: R2 trước R5 (như mã hiện nay: một buổi dừng sớm vẫn được gợi ý bản ngắn dù đã tập đủ 4 vùng hôm nay), hay R5 trước cả R2.
- (b) **Sau buổi dừng sớm (≥1 bài)** không còn nút chia sẻ (X1), "Rủ bạn tập cùng" (X2) và lời mời tạo tài khoản, kể cả sau khi người học bấm "Ghi cảm nhận về phần đã xem" và trả lời. Đây là thay đổi so với hành vi X1/X2 đã duyệt 29/11 (trước đây buổi dừng sớm trả lời tốt vẫn có chia sẻ/rủ bạn). Mã theo màn 7 của mock; cần Owner xác nhận hoặc yêu cầu trả lại sau khi trả lời.
- (c) **Ba chỗ lệch mock:** (1) Hôm nay vẫn giữ dòng "Lần trước: …" cũ, mock trạng thái D không có; (2) câu ghi chú đã duyệt "Một chạm là bắt đầu…" vẫn hiện ở R2, mock R2 không có; (3) câu quy tắc đã duyệt "Không gợi ý lại vùng vừa tập…" hiện cả ở R2, trong khi R2 gợi ý đúng vùng vừa tập (bản ngắn).
- (d) **Chuỗi chưa duyệt:** dòng độ dài ở trang "Vì sao" cho R2 ghép thành "Độ dài thật của chuỗi Cổ và vai · bản ngắn: 2 bài · ~1 phút" (mock chỉ có mẫu cho chuỗi đủ bài); toàn bộ bản tiếng Anh trong `src/i18n/chut.ts` là nháp nội bộ.

### Owner trả lời mục 14 (3/12) và lựa chọn của coordinator theo ủy quyền
Owner: (a), (c), (d) "phân tích và chọn giúp"; (b) giữ chia sẻ/rủ bạn sau buổi dừng sớm trả lời tốt, và thêm CTA rủ bạn tập cùng ở những chỗ hợp lý (người có bạn tập cùng theo lâu hơn). Các lựa chọn dưới đây là của coordinator theo ủy quyền; **chưa phải bản duyệt Owner** cho tới khi Owner nhìn thấy mock đã cập nhật (trang `chut` trên canvas) và nói duyệt. Chưa sửa mã.
- (a) **Chọn R1 → R5 → R2 → R3/R4 → R6 (R5 trước R2).** R5 chỉ xảy ra khi đã tập đủ 4 vùng trong ngày; lúc đó "nghỉ" quan trọng hơn "thử lại bản ngắn", nên R5 thắng R2. Trường hợp hiếm nên chi phí thấp. Mã chỉ đổi thứ tự hai nhánh (thêm test: đủ 4 vùng + buổi cuối dừng sớm → R5); NOTES của mock ghi đúng thứ tự thật. Mã quy tắc R1…R6 giữ nguyên để test không đổi tên.
- (b) **Khôi phục** nút chia sẻ (X1) và "Rủ bạn tập cùng" (X2) sau buổi dừng sớm khi người học trả lời "Dễ chịu hơn" hoặc "Như cũ"; **không** hiện khi "Khó chịu hơn" (R1), "Chưa rõ" hoặc bỏ qua. Lời mời tạo tài khoản sau lần lưu đầu: giữ như X0. Thêm CTA rủ bạn ở các chỗ khác thuộc việc riêng CL2 (kế hoạch + mock mới, xem [CL2](../active/2026-12-05-chut-invite-friends.md)).
- (c) **Nguyên tắc: một thẻ không được tự mâu thuẫn, câu đã chốt không đổi nếu không cần.** (1) Dòng "Lần trước: …": ẩn khi một quy tắc R1–R5 đang hiện câu lý do (lý do đã nói điều đó), giữ nguyên khi R6 (như trước); khớp mock trạng thái D. (2) Ghi chú đã chốt "Một chạm là bắt đầu. Gợi ý theo vùng bạn chọn, chưa phải chỉ định. Bạn dừng bất cứ lúc nào." **vẫn hiện ở mọi trạng thái kể cả R2**: nó là câu trung thực (chưa phải chỉ định), mock bỏ sót chứ không phải quyết định bỏ; cập nhật mock thêm câu này. (3) Câu quy tắc ở trang "Vì sao" mâu thuẫn với R2 (gợi ý lại đúng vùng vừa tập): giữ nguyên câu đã chốt cho R3/R4; **thêm một biến thể cho R2, chữ mới cần Owner nhìn trên mock**: "Bạn dừng giữa chừng nên Chút gợi ý lại đúng vùng đó, bản ngắn 2 bài. Câu trả lời của bạn chỉ quyết định chuỗi đủ bài, bản ngắn, hay tạm không gợi ý."
- (d) **Độ dài tính từ độ dài thật của các clip, làm tròn phút, viết "khoảng N phút" (không dùng "~"), tối thiểu "khoảng 1 phút"; hiện cả hai bản cùng một dòng:** "Chuỗi đầy đủ: N bài · khoảng X phút. Bản ngắn: 2 bài · khoảng Y phút." Mock cập nhật cho cả R2. Bản tiếng Anh trong `src/i18n/chut.ts` giữ là nháp nội bộ, không phát hành (production chỉ tiếng Việt), không cần Owner duyệt.

### Owner duyệt mục 14 (15/12/2026)
Owner (chat 15/12, câu 3 trả lời kế hoạch [việc Chút còn lại](../active/2026-12-15-chut-remaining-tasks.md)): "Đồng ý theo phương án đề xuất 4 lựa chọn mục 14": (a) R5 trước R2, (b) khôi phục chia sẻ/rủ bạn sau buổi dừng sớm khi trả lời "Dễ chịu hơn" hoặc "Như cũ", (c) ba chỗ lệch mock theo nguyên tắc "một thẻ không tự mâu thuẫn", (d) độ dài từ clip thật "khoảng N phút". Các lựa chọn trên từ nay là **đã duyệt**; mã đã khớp từ 5/12 (`0a72b7b`), không đổi mã.

## Progress
- [x] 1 Kế hoạch
- [x] 2 Quy tắc + dữ liệu trên máy + test node (96dfb66)
- [x] 3 Thẻ Chút (6775e94)
- [x] 4 Màn chuỗi, dừng 0 bài, màn 7/10 (9021fa3)
- [x] 5 Playwright, kiểm tay 390px (ảnh `test-results/cl1-manual/`, không commit), báo cáo — chờ Owner nhận nhánh
- [x] 6 Áp dụng mục 14 (a)–(d) theo Owner 5/12 (0a72b7b, nhánh `claude/chut-wave-a`); gộp vào `main` do coordinator

Tiến độ (5/12): mục 14 (a) R5 trước R2, (b) chia sẻ/rủ bạn sau buổi dừng sớm trả lời tốt, (c) ba chỗ lệch mock, (d) dòng độ dài "khoảng N phút" đã vào mã trên `claude/chut-wave-a`, có test node và Playwright. iPhone iOS 15 thật, TalkBack: CHƯA CHẠY.
