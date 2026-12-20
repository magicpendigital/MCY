<!-- plan-template v1 -->
# Kế hoạch — Việc Chút còn tồn đọng sau CL4 (phân tích, xếp thứ tự, chưa sửa mã)

Trạng thái: **chờ Owner duyệt thứ tự và 6 quyết định ở mục 12 (lập 15/12)**. Lập **trước khi sửa code**; đây cũng là phiếu tiếp nhận (intake) theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md). Kiểm bằng `npm run check:plan plans/active/2026-12-15-chut-remaining-tasks.md`. Khi xong từng việc, cập nhật `PLAN.md`. Liên quan: [CL4](../done/2026-12-14-chut-lesson-pool.md), [CL2](2026-12-13-chut-wider-suggestions.md), [CL3](../done/2026-12-13-lesson-labels-for-chut.md), [CL1](../done/2026-12-04-chut-l1-upgrade.md), [rủ bạn](2026-12-05-chut-invite-friends.md), [chương trình](2026-12-03-chut-and-online-courses.md).

## 1. Mục tiêu
Owner 15/12: lập kế hoạch triển khai tiếp các việc Chút còn tồn đọng; **việc làm dữ liệu nhãn và bật "Chút dùng kho bài" (Owner + giảng viên đang làm) tạm bỏ qua**, tập trung phân tích và đánh giá các việc còn lại. Tài liệu này không sửa mã sản phẩm: nó liệt kê từng việc, đo giá trị và rủi ro, nói việc nào bị chặn bởi gì, và đề xuất thứ tự.

Hiện trạng đã kiểm 15/12 (không đoán):
- Chút lớp 1 (luật R1–R6, "Vì sao gợi ý này", dừng sớm), CL2 giai đoạn A, nhãn giảng viên (CL3), kho bài (CL4: backend đã áp staging và Edge v55, màn Owner "Kho bài cho Chút" đọc được bằng phiên Owner thật, màn Chút nối bộ chọn) đều đã ở `main`. Kho đang rỗng nên học viên chưa thấy gì khác.
- Chưa có: màn chương trình 7 ngày trong `src` (chỉ có nút lọc "7 ngày" ở Hành trình; mục bản 1.0 vẫn ghi "chương trình 7 ngày"), N3/N4 của lời rủ bạn, lớp AI cho Chút ở học viên (đã có mã nhưng bị chặn bởi nhiều chốt của Owner), giai đoạn C.
- CI `main` đỏ do `test:feedback` đã sửa phía test (commit `a6e2809`, chưa push nên CI chưa xác nhận).
- Nợ tài liệu: tiến độ kế hoạch chương trình dừng ở 5/12; dòng "Chút và khóa online/PT" trong `PLAN.md` dài ~35 KB (PLAN.md 100 KB được nạp mỗi phiên).

## 2. Tiêu chí xong
- Mỗi việc ở mục 3 có: giá trị cho học viên, chặn bởi gì, mức rủi ro, cổng thiết kế còn thiếu, và đề xuất làm/hoãn/bỏ có lý do.
- Owner trả lời mục 12; sau đó mỗi việc được chọn có kế hoạch riêng (hoặc bước nhỏ trong kế hoạch này) trước khi sửa code.
- Không thao tác ra ngoài (push, áp, deploy, bật công tắc) trong kế hoạch này.

## 3. Phạm vi sửa
- Kế hoạch này chỉ sửa tài liệu (`plans/`, `PLAN.md`). Mã được sửa ở các việc con, mỗi việc có phạm vi riêng bên dưới; việc sửa mã chỉ bắt đầu sau khi Owner duyệt thứ tự (mục 12).
- Mức rủi ro cao nhất: **R3** (K1 đổi đường xuất bản bản công khai dùng chung; K5 và nhóm 3 chạm an toàn), theo [review matrix](../../.claude/skills/mcy-change-review/references/review-matrix.md); phần còn lại R0–R2.
- Thiết kế (cổng [mcy-design-gate](../../.claude/skills/mcy-design-gate/SKILL.md)): K1, H1–H5 miễn (không đổi gì học viên thấy); C2, K2, K3, K5: **chưa có, vẽ trước**; nhóm 3: bản nháp trên canvas, chờ Owner duyệt.
- Hiện trạng: commit `a6e2809` trên `main` cục bộ, tệp đang dở của người khác: không (chỉ `tmp/` chưa theo dõi); hành vi phải giữ: 15 bài cố định làm dự phòng, luật R1–R6, mọi test `chut-*`.

### Phân tích từng việc

Mức: giá trị H/M/L cho học viên; rủi ro R0–R3 theo review matrix; "Owner" = cần quyết định hoặc đầu vào của Owner.

### Nhóm 0 · Vệ sinh (không đổi gì học viên thấy)
| Mã | Việc | Giá trị | Rủi ro | Chặn bởi | Đề xuất |
|---|---|---|---|---|---|
| H1 | Push hai commit đang chờ (`bd615c6` ghi nhận, `a6e2809` sửa `test:feedback`) để CI `main` xanh lại; chạy `check:ios15` trước push | M (CI đỏ ≥ 7/12 che lỗi thật) | R0 | Owner yêu cầu push | **Làm trước nhất.** Sau push đọc kết quả CI; nếu còn đỏ thì xử lý tiếp |
| H2 | Cập nhật tiến độ kế hoạch lạc hậu (chương trình 3/12, rủ bạn bước 6/N1–N2, CL2 bước 5) và **cắt dòng "Chút và khóa online/PT" trong `PLAN.md` còn khoảng 3 KB**, chuyển nguyên văn chi tiết sang `docs/status/` (không mất bằng chứng) | M (tiết kiệm bối cảnh mọi phiên, giảm sai lệch) | R0 | không | Làm ngay sau H1; sửa tại chỗ, không append |
| H3 | Đưa diễn tập PGlite (`tests/chut-lesson-pool-rehearsal.cjs` 14 ca và các rehearsal khác) vào CI hoặc ghi rõ "chạy tay trước khi áp" ở một chỗ duy nhất; liên quan [3 rehearsal đỏ](../backlog/2026-12-03-red-rehearsals.md) | M | R1 | cần thêm phụ thuộc phát triển (`@electric-sql/pglite`), tăng thời gian CI ~30 s | Đề xuất: **ghi quy trình chạy tay + một test canh tệp migration có hàng md5 khớp**; đưa vào CI sau khi sửa 3 rehearsal đỏ |
| H4 | Ổn định `test:chut-intent` (ngưỡng thời gian 2 s/3 s đỏ ngẫu nhiên khi máy tải) | L | R1 | "không làm yếu test" | Đề xuất: giữ khẳng định "công việc bị chặn", đo bằng **số bước/độ dài đầu vào** thay vì giờ đồng hồ; cần Owner đồng ý vì đụng khẳng định |
| H5 | Dọn nhánh/worktree theo [BRANCH_HYGIENE](../../docs/quality/BRANCH_HYGIENE.md): 2 nhánh đã merge còn worktree (`worktree-agent-a960…`, `worktree-agent-ac2de…`), 4 worktree có thay đổi chưa commit (không động) | L | R0 | cần xem từng worktree | Làm khi H2 xong; chỉ nhánh đã merge, sạch |

### Nhóm 1 · Hoàn thiện kho bài (CL4) mà không phụ thuộc dữ liệu nhãn
| Mã | Việc | Giá trị | Rủi ro | Chặn bởi | Đề xuất |
|---|---|---|---|---|---|
| K1 | **Xuất bản công khai an toàn khi chạy song song:** `republishSnapshot` đọc snapshot rồi mới ghi; hai lần bật liên tiếp có thể ghi bản cũ đè bản mới (đã đọc mã `contentPublication.ts`: không có khóa, không có đọc lại). Sửa: **sau khi ghi, dựng lại snapshot và so băm; khác thì ghi lại tối đa 2 lần**, trả `snapshotSynced:false` nếu vẫn lệch | H khi Owner bật nhiều bài liên tiếp (đúng việc sắp xảy ra) | R3 nhẹ (đổi đường xuất bản dùng chung cả giảng viên) | không, làm được ngay | **Nên làm trước khi Owner bật hàng loạt.** Test: giả lập hai lần gọi chéo; rehearsal không cần migration mới |
| K2 | Màn Owner hiện **"bản công khai đang mang nhãn của bao nhiêu bài"** (đọc `manifest.json` công khai, chỉ đọc) cạnh số bài đang bật, để Owner thấy lệch ngay thay vì tin `snapshotSynced` | M | R1 (màn Owner, đọc công khai) | cần bản vẽ nhỏ (thêm một dòng) | Hoãn; làm nếu K1 chưa đủ trấn an. Cổng thiết kế: vẽ trên canvas trước |
| K3 | **Tránh gợi ý lại bài vừa tập:** nhật ký trên máy chỉ lưu vùng; cần lưu thêm mã bài **chỉ trên máy** (không đồng bộ X3 9 khóa, không đo lường) và bộ chọn bỏ bài đã tập trong N ngày | M (kho nhỏ ⇒ hay lặp; nhưng xoay theo ngày đã giảm) | R2 (đổi dữ liệu trên máy, hành vi gợi ý) | cần kích cỡ kho thật (≥ 8–10 bài/vùng mới đáng làm); bản vẽ + chữ | **Hoãn tới khi kho thật có số liệu**, rồi quyết |
| K4 | **Bài mở đầu cố định do Owner chọn cho mỗi vùng** (CL4 mục 12 câu 3, đã hoãn) | L–M | R2 (thêm cột/công tắc) | cần kho thật | Hoãn; Owner thấy kho thật rồi mới quyết |
| K5 | Dùng nhãn "nằm sàn" và "mức hướng dẫn" để **chọn** (hiện chỉ lưu): cần tín hiệu từ người tập (ví dụ chọn "ít nằm sàn"), không suy đoán hoàn cảnh | M | R3 (an toàn, nhãn là lời khai) | đầu vào mới ở màn Chút (bản vẽ + chữ + Owner duyệt) và kho thật | Hoãn; gộp vào giai đoạn C nếu Owner muốn |
| K6 | Hạn 200 lần đổi công tắc/24 giờ có thể bị vượt nhẹ khi chạy song song; vài chỗ rà soát ghi "Low" | L | R2 | không | Ghi nhận, không làm riêng |

### Nhóm 2 · Chút mở rộng cho mọi học viên (luật, không AI)
| Mã | Việc | Giá trị | Rủi ro | Chặn bởi | Đề xuất |
|---|---|---|---|---|---|
| C1 | **Owner xác nhận lựa chọn của coordinator ở mục 14 CL1** (R5 trước R2; chia sẻ/rủ bạn sau buổi dừng sớm trả lời tốt; ba chỗ lệch mock; chữ độ dài). Mã đã làm 5/12 nhưng ghi "chưa phải bản duyệt Owner cho tới khi nhìn mock cập nhật" | M (đóng nợ duyệt) | R0 | Owner xem trang `chut` trên canvas | **Hỏi Owner một lần** (câu 3 mục 12) |
| C2 | **Chương trình 7 ngày từ clip sẵn có** (mục tiêu bản 1.0 trong `PLAN.md` mục 1): **chưa có màn**. Chọn bài mỗi ngày từ kho bài CL4 (dự phòng danh sách cố định). Là điều kiện của N3 | **H** (món hàng thật cho người mới; Owner đã nói "chưa có chương trình") | R2 (màn mới, lưu tiến độ trên máy) | bản vẽ mới + Owner duyệt chữ; kho bài đủ để 7 ngày khác nhau | **Việc lớn tiếp theo hợp lý nhất** sau K1: lập kế hoạch + bản vẽ riêng; bắt đầu bằng luật 7 ngày từ 15 bài hiện có nếu kho chưa đủ |
| C3 | **N3 "Rủ bạn cùng bắt đầu"** đầu chương trình 7 ngày (đặc tả đã có ở kế hoạch rủ bạn) | M | R1 | C2 | Làm cùng C2, không riêng |
| C4 | **N4 "Rủ bạn xem lớp này"** ở trang lớp nhóm | L–M | R2 | trang lớp công khai chưa có; ghi danh do Owner cấp | Hoãn theo lớp trực tuyến (ngoài phase này) |
| C5 | iPhone iOS 15 thật cho Chút + chuỗi từ kho; TalkBack; kiểm ảnh màn "Vì sao gợi ý này" | M | — | **Owner cầm máy** (CHƯA CHẠY) | Cấp danh sách thử 10 phút khi kho có ≥ 3 bài trong một vùng |

### Nhóm 3 · Chút có AI (giai đoạn C, chỉ trả phí) — **chặn bởi đầu vào của Owner, không phải mã**
| Mã | Việc | Chặn bởi | Đề xuất |
|---|---|---|---|
| A1 | Thay hai chỗ `[TODO-Owner: tên nhà cung cấp AI]` và `[TODO-Owner: link chính sách]` trong `src/chut/chutTextAssist.ts` (hiện sẽ hiện nguyên chữ nếu bật 3b) | Owner cung cấp tên và link | Chặn bật 3b; làm ngay khi Owner có |
| A2 | Danh sách 46 từ dừng của lớp 3: nhãn `proposed_pending_named_reviewer` | Owner (người duyệt đã chọn là chính Owner 6/12) **tự ghi** bản duyệt; tôi không ghi hộ | Owner đọc [danh sách](../backlog/2026-12-04-chut-layer3-safety-gaps.md) mục 5 rồi tự ghi |
| A3 | Danh mục lớp 2 do Owner duyệt (đang trống nên lớp 2 chưa chạy) | Owner duyệt trong màn "Cho AI chọn"; có thể dùng nhãn CL3 làm gợi ý, **không gộp công tắc** `ai_eligible` với "cho Chút dùng" | Sau khi kho bài CL4 có bài thật |
| A4 | D0: rà nhãn 419 ca + chạy thật (~0,16 USD, khóa trả phí riêng của Owner) → báo cáo → quyết D1 | Owner | Không tự chạy; Owner chạy theo [runbook](../../docs/status/AI_DECISION_D0_RUNBOOK.vi.md) |
| A5 | Chữ đồng ý 3b + bản vẽ ô nhập 3b đã duyệt | Owner duyệt | Đã có bản nháp trên canvas |
| A6 | **Giai đoạn C (CL5)**: Chút cho thành viên trả phí tìm bài theo nhãn sâu | A1–A5, mô hình trả phí (ngoài phạm vi 1.0), kho nhãn thật | **Chưa lập kế hoạch**; lập sau khi có báo cáo D0 và kho thật |

### Nhóm 4 · Bằng chứng còn thiếu (CHƯA CHẠY, không phải việc mã)
- Gọi Edge bằng JWT thật theo từng vai (đã làm một lần chỉ-đọc cho `read_chut_pool`; lệnh ghi chưa).
- Thử hai phiên song song thật trên staging cho công tắc kho (chỉ có PGlite).
- iPhone iOS 15.0 thật (mới có báo cáo tay iOS 15.8), TalkBack, Safari.
- Kết quả build Vercel Preview của `main` mới.

## 4. Cố ý không đụng
- Nhãn và công tắc kho bài (Owner và giảng viên đang làm); không bật công tắc nào, không chạy `sync_content_snapshot`.
- Lớp AI (2/3a/3b), ngân sách, `MCY_AI_*`: do Owner.
- Luật R1–R6, 15 bài cố định (dự phòng), chữ "đã chốt".
- Tệp runtime bảo vệ.

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| `contentPublication.ts` (K1) | ghi lại khi lệch băm | Owner, giảng viên (cùng đường xuất bản), học viên đọc manifest | test giả lập chéo; rehearsal; không đổi hợp đồng manifest |
| `PLAN.md`, kế hoạch (H2) | tóm tắt | mọi agent | `check:plan`, `check:quick`, `agents-size` |
| Màn chương trình 7 ngày (C2) | màn mới | học viên khách và có tài khoản | cổng thiết kế, Playwright, iOS 15 |
| Nhật ký trên máy (K3) | thêm mã bài | đồng bộ X3 phải giữ 9 khóa | test hợp đồng đồng bộ |

Xét: giao diện (C2, K2, K3), lưu trữ/API (K1), vai trò (không đổi), nội dung/AI (nhóm 3, do Owner), iOS 15 (C2, K3), quy trình (H1–H5).

## 6. Bảo mật
- K1 không đổi quyền: chỉ thêm đọc lại bằng cùng RPC `service_role`; không có bí mật mới.
- Nhóm 3: không đọc, không in, không lưu khóa nhà cung cấp; không bật `ai_configurations.enabled` hộ Owner; không ghi bản duyệt hộ Owner.
- K3: mã bài chỉ trên máy, không vào link chia sẻ, không đo lường.

## 7. Hoàn tác
- K1: hoàn tác bằng revert commit; hành vi cũ (một lần ghi) vẫn hợp lệ.
- Mọi việc giao diện: giữ công tắc "Chút dùng kho bài" (tắt = hành vi cũ) và danh sách 15 bài làm dự phòng.

## 8. Các bước
| Bước | Nội dung | Ai làm (agent/mca) | Cỡ |
|---|---|---|---|
| 1 | H1 push, đọc CI; H2 cắt PLAN.md và cập nhật tiến độ | agent; Owner yêu cầu push | S–M |
| 2 | K1 xuất bản an toàn song song (test + rà soát R3 độc lập) | agent | M |
| 3 | C1 Owner xác nhận mục 14 CL1 (một câu hỏi) | Owner | S |
| 4 | Lập kế hoạch + bản vẽ C2 (chương trình 7 ngày, kèm N3) trên canvas | agent; Owner duyệt | M |
| 5 | H3, H4, H5 (vệ sinh, theo quyết định) | agent | S–M |
| 6 | Khi kho có số liệu: quyết K3/K4/K5, lập kế hoạch riêng | agent + Owner | — |
| 7 | Nhóm 3: chỉ khi Owner cung cấp A1–A5; A6 lập sau D0 | Owner trước | — |

## 9. Cách thử
1. Sau bước 1: CI `main` xanh (Owner mở trang Actions hoặc tôi đọc bằng `gh`).
2. Sau bước 2 (K1): Owner bật hai bài liên tiếp trong màn "Kho bài cho Chút", đợi vài giây, "Cập nhật bản công khai" không còn cần bấm (hoặc báo đã cập nhật).
3. Bước 4: Owner xem bản vẽ chương trình 7 ngày trên canvas và duyệt chữ NHÁP.

## 10. Lệnh kiểm
- `npm run check:quick`, `npm run check:plan`
- K1: `npm run test:unit` (thêm test vào `scripts/run-suite.mjs`), `npm run check:runtime`, `npm run check:ios15` (không đổi client nhưng chạy trước push), Node 22 và Node 26 (CI dùng 22)
- C2 về sau: Playwright màn mới (`MCY_PLAYWRIGHT_CHANNEL=msedge`, `--timeout=90000`), thiết bị iOS 15 thật CHƯA CHẠY.

## 11. Rủi ro còn lại
- Kho nhãn quyết định việc nào đáng làm (K3–K5); đánh giá lại khi có số liệu thật.
- K1 giảm nhưng không loại bỏ đua ghi (hai lần ghi vẫn có thể chéo nhau giữa đọc lại và ghi lại); màn Owner vẫn báo khi không đồng bộ.
- Chương trình 7 ngày là một mục bản 1.0 chưa có; nếu Owner coi nó bắt buộc cho Closed testing thì nên đẩy C2 lên trước K1.
- Nhóm 3 phụ thuộc Owner: chậm không do mã.

## 12. Cần duyệt
1. **Thứ tự đề xuất:** H1 → H2 → K1 → (C1 + C2 lập kế hoạch/bản vẽ) → H3–H5 → K3–K5 khi có số liệu kho → nhóm 3 khi Owner có đầu vào. Có đúng ý không?
2. **Push hai commit** (`bd615c6`, `a6e2809`) lên `origin/main` (`check:ios15` chạy trước): đồng ý không?
3. **C1:** Owner xem trang `chut` trên canvas và xác nhận (hoặc sửa) bốn lựa chọn mục 14 CL1 (a)–(d) mà coordinator đã chọn thay mặt.
4. **K1:** làm ngay (R3 nhẹ, đổi đường xuất bản dùng chung) hay đợi khi Owner bắt đầu bật bài? Đề xuất: làm ngay.
5. **C2 chương trình 7 ngày:** Owner muốn lập kế hoạch + bản vẽ ngay (đề xuất), hay để sau Closed testing?
6. **H4:** cho phép đổi cách đo của `test:chut-intent` từ giờ đồng hồ sang số bước (giữ nguyên ý nghĩa khẳng định) không?

## Progress
- [x] 1 Rà soát hiện trạng (15/12): CI `main`, kế hoạch, mã (`contentPublication.ts`, 7 ngày, `TODO-Owner`), trạng thái staging chỉ-đọc
- [x] 2 Sửa `test:feedback` phía test (Node 22 tái hiện và hết lỗi; commit `a6e2809`, chưa push)
- [x] 3 Kế hoạch phân tích này (15/12)
- [x] 4 Owner trả lời mục 12 (15/12): đồng ý thứ tự H1 → H2 → K1 → C1 + C2 → H3–H5 → K3–K5 → nhóm AI; push 2 commit cũ + kế hoạch; mục 14 CL1 theo đề xuất; làm K1 ngay; lập kế hoạch + bản vẽ 7 ngày; câu 6 theo đề xuất
- [x] 5 H1 push (`e521cdf`), H2 cắt dòng PLAN.md (lưu bản gốc ở `docs/status/PLAN_CHUT_ROW_ARCHIVE_2026-12-15.md`)
- [x] 6 K1 mã + test (`b1ad042`, cục bộ; chưa push, chưa deploy Edge, Deno type-check CHƯA CHẠY); H4 chốt thời gian 10 giây (`b51824a`); C1 ghi duyệt mục 14 trong kế hoạch CL1
- [x] 7 C2 kế hoạch [chương trình 7 ngày](../done/2026-12-15-seven-day-programme.md) + bản vẽ CP1 trên canvas (chờ Owner duyệt)
- [x] 8 Owner cho push + deploy K1 + làm H3, H5 (15/12): đã push `0eec6e7`; deploy `owner-control-plane` v56 và `teacher-collaboration` v17 (staging, 401 khi không đăng nhập); H5 gỡ 5 worktree + 6 nhánh đã gộp và sạch (giữ 2 nhánh agent còn 1 commit chưa gộp); H3 trang [PGLITE_REHEARSALS](../../docs/quality/PGLITE_REHEARSALS.md) + `tests/rehearsal-doc.test.mjs`
- [ ] 9 Mới phát hiện: CI `test:runtime` > 20 phút ([backlog](../backlog/2026-12-15-ci-runtime-timeout.md)); `teacher-collaboration` rehearsal đỏ; C2 chờ trả lời mục 12 câu 2–5; K3–K5 khi kho có số liệu; nhóm AI khi Owner cấp đầu vào
