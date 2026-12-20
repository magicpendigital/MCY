<!-- plan-template v1 -->
# Kế hoạch — Hoàn thiện Trợ lý Chút và khóa học online / PT (kế hoạch hướng đi, Đợt 0–3)

Trạng thái: đã duyệt Đợt 0–1 và hai bảng mock Chút + LC0 (Owner, 2026-12-03); Đợt 2 đang làm theo từng lát có kế hoạch riêng; Đợt 3 chưa cam kết. Lập **trước khi sửa code**; đây cũng là phiếu tiếp nhận (intake) theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md). Khi xong, cập nhật `PLAN.md`.

## 1. Mục tiêu
Owner (3/12): rà soát hiện trạng và tiếp tục hoàn thiện Trợ lý Chút và các tính năng khóa học online, khóa PT; chia việc cho agent chuyên trách, coordinator kiểm soát chất lượng. Owner duyệt Đợt 0–1 và chọn effort **high** (không xhigh) cho kế hoạch R3/migration/diễn tập F0 + LC0 và cho Đợt 2 (Chút lớp 1, LC0 backend, LC0 giao diện, hợp đồng AI v2). Model: Opus 5.5 cho mã và thiết kế, Sonnet 5.5 cho kiểm thử, sửa lỗi, nội dung.

Nền đã quyết trước đó: Chút lớp 1 xong ([plans/done/2026-11-25-chut-slice1.md](../done/2026-11-25-chut-slice1.md)); AI thật chỉ sau các cổng ([thiết kế](../backlog/ai-assistant-central-design.md) mục 4, 6); Owner 29/11: P1 = F0 + LC0 rồi P2, thử miễn phí, chính sách vắng/hủy theo đề xuất ([live-class §12](../backlog/live-class-design-2026-11-24.md), [teacher-pilot](2026-11-26-teacher-pilot.md)).

## 2. Tiêu chí xong
- Đợt 0: báo cáo nền có lệnh, kết quả PASS/FAIL/BLOCKED, đối chiếu staging chỉ đọc, danh sách nhánh/worktree còn lại.
- Đợt 1: (a) hai bảng mock trên canvas (Chút nâng cấp, LC0) chờ Owner duyệt; (b) kế hoạch R3 F0 + LC0 với migration và diễn tập PGlite, **chưa áp staging**; (c) các lỗi lớp 1 đã biết sửa xong, có test; (d) nội dung nháp (siêu dữ liệu 38 clip, chữ trang khóa, chữ chính sách vắng/hủy) ở dạng "đề xuất, chưa duyệt"; (e) bộ kiểm an toàn lớp 3 mở rộng (chỉ test, không bật AI). Mỗi lát qua QC độc lập và coordinator tự kiểm diff.
- `npm run check:quick`, `npm run test:unit`, `npm run check:ios15` xanh trên mọi thứ gộp vào `main`.

## 3. Phạm vi sửa
- Đợt 0: không sửa nguồn (chỉ đọc, chạy kiểm).
- Đợt 1: `plans/` (kế hoạch con), canvas thiết kế (Artifact), `src/screens/journey/`, `src/chut/`, `src/screens/home/` cho lỗi lớp 1; `supabase/migrations/` (chỉ tệp nháp + `tests/*rehearsal*`, không áp); `tests/` (bộ kiểm an toàn); `docs/product/` hoặc `plans/backlog/` cho nội dung nháp. Không đụng `content/` (mã băm duyệt), không đụng runtime bảo vệ.
- Mức rủi ro cao nhất của **Đợt 0–1**: R3 (migration quyền dùng / ghi danh, sức khỏe, vai giảng viên) ở dạng chưa áp; lỗi lớp 1 là R1; kế hoạch này R0.
- Thiết kế (cổng [mcy-design-gate](../../.claude/skills/mcy-design-gate/SKILL.md)): Chút nâng cấp và LC0 **chưa có, vẽ trước** trên canvas; sửa lỗi lớp 1 không đổi bố cục (không đổi chữ đã chốt) nên miễn nếu agent giữ đúng chữ hiện có.
- Hiện trạng: `main` ở f9f48e2, sạch; 3 worktree `claude/*` còn lại (Đợt 0 báo trạng thái); hành vi phải giữ: lớp 1 (3 chạm, đếm ngược 3 giây, phản hồi một chạm), X0–X3, đồng bộ dữ liệu, trang giảng viên và chứng chỉ công khai.

## 4. Cố ý không đụng
- Chút lớp 2/3 (AI thật), Edge `mcy-ai-assistant`, ngân sách OpenRouter: chặn cho tới khi có người duyệt chuyên môn có tên và Owner quyết ngân sách.
- Chuỗi nhẹ cho người đau: chặn tới khi có người duyệt chuyên môn.
- Thanh toán, giá, Play Billing (F2+), trang khóa trực tuyến trên Android.
- Chữ "đã chốt" của Owner; `content/` đã duyệt.

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| Màn kết thúc chuỗi Chút, Hành trình (`src/screens/journey/`, `src/chut/`) | Sửa lỗi hiển thị/logic (dừng sớm, mâu thuẫn, tương phản) | Học viên khách và có tài khoản; chia sẻ thẻ X1, đồng bộ X3/R3 | Spec `chut-slice1`, `practice-sync`, `share-card`, `learner-ux` chạy lại |
| Schema `private` (F0, đợt học, ghi danh) | Migration nháp + diễn tập, chưa áp | Quyền dùng là nguồn sự thật duy nhất; không bảng học viên hiện có đổi | PGlite; đọc lại quyền khi áp (việc Owner yêu cầu riêng) |
| `teacher-collaboration` Edge | Chỉ đọc để lập kế hoạch | GV chỉ thấy lớp mình | Đợt 2 mới sửa |
| Bộ kiểm an toàn (`tests/practice-safety-suite.test.mjs` và test mới) | Mở rộng ca | Chặn AI sai | Chạy trong `test:unit` |

Xét: iOS 15 (INC-001, INC-005) áp cho mọi thay đổi client; không đổi runtime bảo vệ; không đổi nội dung đã duyệt.

## 6. Bảo mật
- Agent không có và không ghi bí mật, không push, không áp migration, không deploy, không ghi dữ liệu live.
- Migration nháp theo `mcy-supabase-rollout`: private schema, RLS bật, mọi quyền client/service thu hồi, RPC `security definer` với `search_path` rỗng, EXECUTE chỉ `service_role`, kiểm danh tính trong hàm, `PT409` cho xung đột.
- Nội dung nháp có khẳng định sức khỏe phải trung thực: không chữa/trị, không phần trăm cải thiện; hồ sơ duyệt do Owner viết, agent không viết thay.

## 7. Hoàn tác
- Đợt 0: không có thay đổi. Đợt 1: nhánh/worktree riêng, chỉ vào `main` khi qua cổng; hoàn tác bằng revert merge. Migration chưa áp nên không có hoàn tác dữ liệu. Không công tắc nào đổi hành vi người dùng khi chưa bật.

## 8. Các bước
| Bước | Nội dung | Ai làm | Cỡ |
|---|---|---|---|
| 0 | Kiểm nền, đối chiếu staging chỉ đọc, kiểm nhánh | Sonnet 5.5, medium | S |
| 1a | Mock Chút nâng cấp trên canvas ("Vì sao gợi ý này", phản hồi chọn chuỗi kế, chip thời lượng, dừng sớm) | Opus 5.5, high | M |
| 1b | Mock LC0 trên canvas (trang khóa trực tuyến, Lớp của tôi, màn Owner ghi danh; PT 1-1 và nhóm) | Opus 5.5, high | M |
| 1c | Kế hoạch R3 F0 + LC0, migration nháp, diễn tập PGlite (chưa áp) | Opus 5.5, high | L |
| 1d | Sửa lỗi lớp 1 đã biết | Sonnet 5.5, medium | M |
| 1e | Nội dung nháp: siêu dữ liệu 38 clip, chữ trang khóa, chữ chính sách vắng/hủy | Sonnet 5.5, medium | M |
| 1f | Bộ kiểm an toàn lớp 3 (chỉ test) | Sonnet 5.5, high | M |
| 1g | QC độc lập từng lát + coordinator tự kiểm diff, merge `--no-ff` vào `main` cục bộ | Sonnet 5.5, high + coordinator | M |
| 2 (chờ duyệt) | Chút lớp 1 nâng cấp; LC0 backend; LC0 giao diện; hợp đồng AI v2 (tắt) — Opus 5.5, high; QC Sonnet 5.5, high | | L |
| 3 (chưa cam kết) | P2 (bài tập, nhận xét, bản ghi), LC1 (email, `.ics`), Chút lớp 2/3, đo lường | kế hoạch riêng | — |

## 9. Cách thử
1. Đợt 0–1 chưa có thay đổi người dùng thấy ngoài sửa lỗi lớp 1: mở Preview, bắt đầu một chuỗi Chút, dừng sớm và xem màn cuối; mở Hành trình và kiểm không còn câu mâu thuẫn.
2. Owner xem hai bảng mock trên canvas và duyệt hoặc ghi chỉnh.

## 10. Lệnh kiểm
- `npm run check:quick`, `npm run test:unit`, `npm run check:ios15` (trước mọi push).
- Playwright theo spec liên quan: `chut-slice1`, `practice-flow`, `practice-sync`, `learner-ux`, `share-card`.
- Diễn tập PGlite cho migration nháp (dữ liệu giả, không phải bằng chứng Supabase thật).

## 11. Rủi ro còn lại
- iPhone iOS 15 thật, TalkBack: CHƯA CHẠY.
- Chưa có người duyệt chuyên môn có tên: metadata clip chỉ là đề xuất; lớp 2/3 và chuỗi nhẹ vẫn chặn.
- Chính sách Play cho dịch vụ 1-1 và bán trong app chưa kiểm: LC0 chỉ web.
- Cần cập nhật Play Data safety trước bản phát hành rộng.

## 12. Cần duyệt
- Đã duyệt: Đợt 0–1 và effort high (3/12).
- Chờ Owner: mock Chút nâng cấp và mock LC0; nội dung nháp (chữ do Owner đọc, không phải phê duyệt pháp lý); người duyệt chuyên môn có tên.
- Chờ Owner yêu cầu riêng: áp migration staging, deploy Edge, push `main`.

## Progress
- [x] Owner duyệt Đợt 0–1 (3/12)
- [x] Đợt 0 báo cáo nền (Sonnet, 3/12; CI main đỏ ở `account-sync.spec.ts:178`, đang sửa phía test)
- [x] 1a mock Chút nâng cấp và 1b mock LC0 đã đăng lên canvas (trang `chut` hàng 5, trang `lop-truc-tuyen`), nháp 3/12 — **chờ Owner xem và duyệt**
- [x] 1d lỗi lớp 1: 4 lỗi đã được sửa từ trước; thêm test tương phản thẻ "Tuần này" (nhánh `worktree-agent-a411c6fbf5e718018`, chưa gộp)
- [x] 1e nội dung nháp (nhánh `worktree-agent-a7a8b3229d22655b6`, chưa gộp)
- [x] 1c kế hoạch R3 F0+LC0 + migration nháp (chưa áp) + diễn tập PGlite 9/9; QC độc lập PASS có điều kiện, 6 phát hiện đã xử lý hoặc ghi vào kế hoạch con §11–12; gộp `main` cục bộ 3/12
- [x] 1f bộ kiểm an toàn lớp 3: 17 pass, 28 chờ mã (BLOCKED), 7 GAP thật ghi ở [plans/backlog/2026-12-04-chut-layer3-safety-gaps.md](../backlog/2026-12-04-chut-layer3-safety-gaps.md); danh sách từ dừng chờ người duyệt chuyên môn; gộp `main` cục bộ 3/12
- [x] sửa test CI `account-sync.spec.ts` (lỗi fixture, không phải lỗi sản phẩm); gộp `main` cục bộ 3/12
- [x] 1g coordinator: `check:quick`, `test:unit`, `check:ios15` PASS trên `main` cục bộ 3/12; chưa push
- [x] Owner duyệt mock Chút + LC0 và trả lời mục 12 kế hoạch F0+LC0 (3/12; quyết định ghi ở mục 12 của kế hoạch đó). Chút: "Duyệt mock" = làm theo các đề xuất đang vẽ trên mock; câu hỏi 1–9 của NOTES.md không trả lời riêng
- [x] Đợt 2a (Opus 5.5, high, local, không push/áp/deploy), 3/12, đã gộp vào `main` sau QC độc lập: Chút lớp 1 nâng cấp ([kế hoạch](../done/2026-12-04-chut-l1-upgrade.md)); LC0 backend ([kế hoạch](../done/2026-12-04-lc0-backend.md))
- [x] Owner trả lời mục 12 LC0 (3/12, ghi trong [kế hoạch LC0 backend](../done/2026-12-04-lc0-backend.md)); LC0 backend đã áp staging (`20261203141401`), Edge đã deploy, env đã đặt (3/12)
- [ ] Đợt 2b: LC0 giao diện (vẫn cần Owner trả lời mục 14 Chút); hợp đồng AI v2 (tắt)
- [ ] Owner đồng ý lập kế hoạch + mock LC1 (nhắc lịch và mốc cho giảng viên và học viên: thư/thông báo trong app, `.ics`): chưa làm
- [ ] Phạm vi mới Owner nêu 3/12, mỗi việc cần kế hoạch + mock (cổng thiết kế): (a) giảng viên/Owner tạo lớp online và PT, Owner gắn giảng viên, giảng viên tạo thì mặc định là chính họ; (b) Owner chọn khóa/bài vào danh mục đề xuất ("editor's choice"); (c) giảng viên xóa tài khoản: gửi yêu cầu, Owner duyệt trong workspace, duyệt rồi hệ thống xóa
- [x] Người duyệt nội dung cho Chút lớp 2/3: **chính Owner** (Owner quyết 5/12: "không cần giảng viên Lê Huyền My phê duyệt nữa, tôi trực tiếp phê duyệt"; thay cho chỉ định ngày 3/12). Chưa có bản duyệt nào được ghi: Owner tự ghi khi duyệt danh mục. Lớp 2/3 vẫn khóa tới khi có danh mục do Owner duyệt và ngân sách OpenRouter của Owner. Owner cũng nhận xét mock ổn (5/12, chat); chưa ghi bản duyệt cổng thiết kế theo từng bảng
- [x] Owner 5/12 (chat): "Tôi duyệt lớp 2 và lớp 3"; ngân sách AI **1 USD mỗi ngày** (tổng mọi nhà cung cấp); thêm cổng Anthropic và Google Gemini (AI Studio). Đây là lời Owner trong chat; bản duyệt chính thức từng danh mục/bảng vẫn do Owner tự ghi. Kế hoạch: [AI provider gateway](2026-12-05-ai-provider-gateway.md) (đang lập); nghiên cứu: [plans/backlog/2026-12-05-ai-providers-research.md](../backlog/2026-12-05-ai-providers-research.md).
- [x] Cập nhật 15/12: các dòng "chưa làm" ở trên đã lỗi thời. Đã làm sau 5/12: LC0 giao diện (học viên + nhân sự), LC1a thông báo, LC2 phần 1–2, LC3 backend + giao diện, dùng thử sớm + góp ý, cổng AI S0–S9 và giao diện U1–U5, CL1–CL4 (nhãn, kho bài). Còn mở và việc Chút kế tiếp: [2026-12-15-chut-remaining-tasks.md](2026-12-15-chut-remaining-tasks.md); LC1b (email), "Chọn lọc" (sau 1.0) và hợp đồng AI v2 vẫn chưa có mã. Nguyên văn trạng thái cũ của dòng PLAN.md: [bản lưu](../../docs/status/PLAN_CHUT_ROW_ARCHIVE_2026-12-15.md).
