<!-- plan-template v1 -->
# Kế hoạch — Kho bài cho Chút theo nhãn giảng viên (CL4, giai đoạn B của CL2)

Trạng thái: **ĐÃ ĐÓNG 20/12/2026** (Owner xác nhận đóng 20/12/2026 (chat), "theo đề xuất"; mọi ô tiến độ đã xong). Lưu ý: kho bài ở staging, công tắc tắt; chỉ bật khi Owner yêu cầu (PLAN §4). Ghi chú trạng thái cũ ngay dưới đây giữ làm lịch sử: **Owner duyệt hướng theo đề xuất mục 12 (14/12, "Duyệt, push"), gồm làm bước 1–3 ngay; bước 2–3 đã có mã (không đổi giao diện, không nối vào màn Chút); bước 1 (bản vẽ) đã vẽ xong trên canvas 14/12, chờ Owner duyệt chữ NHÁP; 4–6 chưa làm**. Lập **trước khi sửa code**; đây cũng là phiếu tiếp nhận (intake) theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md). Kiểm bằng `npm run check:plan plans/done/2026-12-14-chut-lesson-pool.md`. Khi xong, cập nhật `PLAN.md`. Là giai đoạn B của [CL2](../active/2026-12-13-chut-wider-suggestions.md); dùng nhãn đã có từ [CL3](2026-12-13-lesson-labels-for-chut.md).

## 1. Mục tiêu
Owner 13/12 và 14/12: "Triển khai giai đoạn tiếp theo" sau CL3. Hôm nay Chút chỉ dùng **15 bài cố định** trong `src/chut/sequences.ts` (4 vùng, mỗi vùng 3–4 bài), dù app có 70 bài. Mục tiêu: Chút (luật, mọi học viên, không AI) chọn bài từ **kho bài đủ điều kiện** theo vùng, độ dài và nhãn giảng viên khai (nhịp, nằm sàn, mức hướng dẫn), nhiều chuỗi hơn, và **chỉ dùng bài Owner đã bật "cho Chút dùng"**. Nhãn là lời giảng viên khai; Owner xác nhận bằng công tắc từng bài trước khi Chút dùng.

Sự thật hiện tại (đã đọc 14/12): (a) trên staging 51 bài video, **chưa bài nào khai nhãn**, nên kho nhãn đang rỗng; (b) bản công khai cho học viên (`contentPublication.ts` → `contentSnapshot.ts`) chỉ mang `areas`, **không mang `labels`** (đã kiểm 14/12: client chỉ kiểm các khóa nó biết và giữ khóa lạ, nên client cũ không loại bài vì `labels`); (c) chưa có công tắc "cho Chút dùng" theo bài (chỉ có `ai_eligible` cho lớp AI trả phí, do Owner gắn tay, tối đa 50 mục).

Vì kho đang rỗng, thiết kế phải **không đổi gì học viên thấy cho tới khi Owner bật bài đầu tiên**: kho rỗng hoặc quá nhỏ thì Chút dùng đúng danh sách cố định cũ.

## 2. Tiêu chí xong
- Owner bật/tắt "cho Chút dùng" cho từng bài video trong workspace; chỉ bài **đủ nhãn** (4 nhãn bắt buộc của CL3) mới bật được; công tắc ghi vết (ai, khi nào), không ghi hộ phiếu duyệt.
- Bản công khai mang `labels` **chỉ** của bài đã bật; client chấp nhận khóa mới, bản client cũ vẫn chạy (bỏ qua khóa lạ, không loại bài).
- Chút chọn chuỗi 3–4 bài cho vùng từ kho bật: lọc theo vùng, bỏ bài không còn công khai, luật nằm sàn/nhịp/mức hướng dẫn rõ ràng (mục 4b), vòng xoay theo nhật ký trên máy; kho dưới ngưỡng thì dùng danh sách cố định cũ.
- Màn Chút nói đúng lý do ("chọn theo vùng bạn chọn và nhịp bài"), không hứa về cơ thể, không chẩn đoán; chữ NHÁP chờ Owner duyệt.
- Kiểm: test đơn vị cho bộ chọn (kho rỗng/nhỏ/đủ, bài rơi khỏi kho, vòng xoay, tất định theo ngày), test hợp đồng bản công khai cũ/mới, diễn tập PGlite cho công tắc, Playwright màn Owner và màn Chút; `check:quick`, `test:unit`, `check:runtime`, `check:ios15`.

## 3. Phạm vi sửa
- Backend (cần migration, **chưa viết**): bảng/hàm công tắc "cho Chút dùng" theo bài + phiên bản (mẫu: `ai_eligible` ở `20261205111538`), RPC Owner `security definer`, `search_path` rỗng, chỉ `service_role`; `private.mcy_content_snapshot_build()` thêm `labels` cho bài đã bật; Edge `owner-control-plane` thêm hành động bật/tắt (hợp đồng chặt).
- Client học viên: `src/courses/contentSnapshot.ts` + `lessonLabelsParse.ts` (nhận `labels` tùy chọn, nhãn sai bị bỏ riêng, bài vẫn giữ), `src/courses/freeCourses.ts` (kiểu), `src/chut/lessonPool.ts` (bộ chọn mới, hàm thuần; **giữ** `sequences.ts` làm dự phòng), màn Chút trong `Prototype.tsx`/`prototype.css` (vùng điểm nóng, một người ghi tại một thời điểm).
- Client Owner: `src/staff/` (công tắc trong màn duyệt bài / danh sách; số bài đang bật theo vùng để Owner thấy kho còn mỏng).
- Mức rủi ro cao nhất: **R3**, vì migration trên dữ liệu thật, đổi bản công khai học viên, đổi gợi ý học viên thấy, và an toàn (nằm sàn, nhẹ khớp) là lời khai.
- Thiết kế (cổng [mcy-design-gate](../../.claude/skills/mcy-design-gate/SKILL.md)): **chưa có, vẽ trước.** Cần bảng vẽ: (1) công tắc "cho Chút dùng" + bộ đếm kho theo vùng ở màn Owner; (2) màn Chút khi chuỗi lấy từ kho (câu lý do, chip số bài/thời lượng); (3) trạng thái kho mỏng/rỗng. Không viết mã giao diện trước khi Owner duyệt.
- Hiện trạng: commit `5875078`, tệp đang dở của người khác: không (chỉ `tmp/` chưa theo dõi); hành vi phải giữ: 15 bài cố định, luật R1–R6 chọn vùng, chip "4 bài", mọi test `chut-*`.

## 4. Cố ý không đụng
- Luật R1–R6 chọn vùng và lớp AI (`mcy-ai-assistant`, ngân sách, công tắc): tắt, do Owner quyết; giai đoạn C làm sau.
- Danh mục lớp 2 (`ai_eligible`): giữ riêng; không gộp hai công tắc ở CL4 (xem mục 12, câu 2).
- Bài cũ chưa chuẩn: Owner tự xóa khỏi storage khi sẵn sàng; tôi không xóa. Không xóa 15 bài Chút đang dùng trước khi Chút chuyển sang bài mới.
- Nhãn không hiện cho học viên như một lời hứa; không nhãn tuổi/y tế.

### 4b. Thiết kế đề xuất (chờ duyệt)
- **Kho đủ điều kiện** = bài video (1) đã công khai trong bản đang chạy, (2) đủ 4 nhãn bắt buộc ở phiên bản đã duyệt, (3) **Owner bật "cho Chút dùng"** cho đúng phiên bản đó (sửa bài tạo phiên bản mới thì công tắc tắt lại, như hiển thị).
- **Chọn bài cho một vùng:** lọc theo `areas`; lấy 4 bài (bản ngắn 2 bài), bài chậm đứng trước (khởi đầu nhẹ); **xoay theo ngày** nên mỗi ngày một chuỗi khác và cùng ngày thì giống nhau (tất định, không giật). Nhãn "nằm sàn" và "mức hướng dẫn" **chưa dùng để chọn** (chưa có tín hiệu từ người tập, và không suy đoán hoàn cảnh); nhật ký trên máy chỉ lưu vùng, không lưu bài, nên chưa tránh được bài vừa tập — thêm sau nếu Owner muốn (cần lưu mã bài trên máy).
- **Ngưỡng:** vùng có dưới 3 bài trong kho thì dùng danh sách cố định cũ của vùng đó (từng vùng, không toàn cục). Câu hỏi mở: có cần bài mở đầu cố định do Owner chọn mỗi vùng (mục 12, câu 3).
- **Lời khai an toàn:** "không nằm sàn", "nhẹ khớp" là lời giảng viên; Owner xem video đối chiếu rồi mới bật. Màn Owner nhắc lại điều này cạnh công tắc.

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| Bản công khai (`contentPublication.ts`, `mcy_content_snapshot_build`) | thêm `labels` cho bài đã bật | mọi học viên; bản client cũ phải bỏ qua khóa lạ | client hiện giữ khóa lạ (đọc `parseLesson`); test hợp đồng cũ/mới; vẫn nên cho client mới lên trước để Chút dùng được ngay khi máy chủ phát khóa |
| Chút (`src/chut/*`, Hôm nay) | bộ chọn từ kho, dự phòng bằng danh sách cố định | học viên khách và có tài khoản; bài đã tập, nhật ký trên máy | test đơn vị; kho rỗng = hành vi cũ từng chữ |
| Màn Owner (`src/staff/`) | công tắc + đếm kho | Owner; giảng viên không thấy công tắc | Playwright vai Owner/giảng viên |
| Dữ liệu staging | bảng/hàm công tắc mới | Owner ghi, `service_role` đọc; không đụng bảng duyệt | diễn tập PGlite; đọc lại quyền; số liệu không đổi |
| iOS 15 (INC-001) | mã client mới | học viên iPhone cũ | `check:ios15` + thiết bị thật CHƯA CHẠY |

Xét: giao diện (Owner + học viên), lưu trữ/schema/API (có), vai trò (Owner-only ghi), nội dung (gợi ý theo lời khai), AI (không), web/native/runtime bảo vệ (không đụng tệp bảo vệ), iOS 15 (có), quy trình (thứ tự triển khai bên dưới).

## 6. Bảo mật
- Không bí mật mới. Công tắc do Owner ghi qua Edge có JWT, vai Owner kiểm trong RPC; giảng viên và học viên không ghi được; không ghi bản ghi duyệt hộ Owner.
- `labels` chỉ lọt vào bản công khai khi Owner đã bật; không có email, tên người học hay dữ liệu cá nhân trong bản công khai.
- Không nhật ký tập luyện rời máy vì kho; không đo lường mới.
- Thứ tự bắt buộc: (1) client học viên nhận khóa `labels` (bước 2, đã có mã, chưa push) → push; (2) migration + Edge; (3) Owner bật bài; lùi ngược thứ tự làm bài rơi khỏi snapshot (bài học CL3).

## 7. Hoàn tác
- Owner tắt công tắc từng bài, hoặc một công tắc toàn cục "Chút dùng kho" (đề xuất, mục 12 câu 4): kho rỗng thì Chút quay về 15 bài cố định ngay, không cần deploy.
- Migration expand-only; không xóa cột. Lùi Edge sau khi có bài bật: xem mục 6.

## 8. Các bước
| Bước | Nội dung | Ai làm (agent/mca) | Cỡ |
|---|---|---|---|
| 1 | Vẽ 3 bản trên canvas (công tắc + đếm kho, màn Chút từ kho, kho mỏng); Owner duyệt chữ NHÁP và mục 12 | agent + Owner | M |
| 2 | Client học viên nhận `labels` tùy chọn + test hợp đồng; giữ nguyên hành vi | agent | S |
| 3 | Bộ chọn từ kho (hàm thuần, chưa nối UI) + test đơn vị cho kho rỗng/nhỏ/đủ/tất định/vòng xoay | agent | M |
| 4 | Migration công tắc + snapshot mang `labels` + Edge + diễn tập PGlite; rà soát độc lập | agent; áp theo yêu cầu Owner | L |
| 5 | Màn Owner (công tắc, đếm kho) + màn Chút nối bộ chọn + Playwright | agent | M |
| 6 | Cổng R3, `PLAN.md`; push/deploy/áp theo từng yêu cầu của Owner | agent + Owner | M |

## 9. Cách thử
1. Sau bước 5 trên Preview: Owner mở một bài đã đủ nhãn, bật "cho Chút dùng"; số bài vùng đó tăng 1.
2. Học viên chọn vùng đó ở Hôm nay: chuỗi chỉ đổi khi vùng đủ ngưỡng; các vùng khác y như cũ.
3. Tắt công tắc: chuỗi về như cũ.

## 10. Lệnh kiểm
- `npm run check:quick`
- `npm run test:unit` (thêm bộ test mới vào `scripts/run-suite.mjs`), `npm run check:runtime`, `npm run check:ios15`
- Diễn tập PGlite của migration (`MCY_PGLITE_MODULE_PATH`), Playwright màn Owner và màn Chút (`MCY_PLAYWRIGHT_CHANNEL=msedge`, `--timeout=90000`)
- Thiết bị iPhone iOS 15 thật: CHƯA CHẠY cho tới khi Owner làm.

## 11. Rủi ro còn lại
- Kho rỗng cho tới khi giảng viên khai nhãn và Owner bật bài: CL4 xong cũng chưa đổi gì học viên thấy (đúng thiết kế, nhưng Owner cần biết).
- Nhãn an toàn là lời khai; sai nhãn "không nằm sàn" làm gợi ý nhầm. Giảm bằng công tắc Owner sau khi xem video; không xóa được rủi ro.
- Mọi bài rất ngắn (17–67 giây): chuỗi 3–4 bài chỉ 2–3 phút; "rộng hơn" là đa dạng bài, không phải buổi dài hơn.
- Client cũ chỉ bỏ qua `labels` (không loại bài) nên không lỗi, nhưng chưa dùng kho cho tới khi cập nhật; bước 2 vẫn nên lên trước bước 4.

## 12. Cần duyệt
1. **Hướng thiết kế mục 4b** (kho đủ điều kiện = công khai + đủ nhãn + Owner bật theo phiên bản; dự phòng từng vùng dưới 3 bài; tất định theo ngày) có đúng ý Owner không?
2. **Công tắc mới "cho Chút dùng" riêng** hay dùng chung `ai_eligible` của lớp AI? Đề xuất: **riêng** (hai mục đích khác nhau: gợi ý luật cho mọi học viên và lớp AI trả phí; gộp sẽ kéo AI vào kho miễn phí).
3. **Bài mở đầu cố định do Owner chọn mỗi vùng** làm điểm tựa của chuỗi: có/không? Đề xuất: không ở CL4; thêm sau khi thấy kho thật.
4. **Một công tắc toàn cục "Chút dùng kho"** (mặc định tắt) cho phép tắt nhanh mọi thứ: có/không? Đề xuất: có.
5. **Thời điểm bắt đầu:** mã bước 2–3 (không đổi giao diện) làm được ngay khi Owner nhắn; bước 1 (vẽ) cần Owner duyệt trước bước 4–5. Owner cho phép làm bước 1–3 ngay chứ?
6. Thao tác ra ngoài (push, deploy Edge, áp migration) sẽ xin riêng ở từng bước; kế hoạch này không tự làm.

## Progress
- [x] 1 Vẽ bản CL4 trên canvas (14/12, trang "Chút" mục 7, bảng `CL4-Kho-bai-cho-Chut`: công tắc từng bài, kho theo vùng + công tắc toàn cục, việc của Owner, 3 màn học viên, chữ NHÁP, đánh giá); Owner duyệt bản vẽ và chữ NHÁP 14/12 ("Duyệt, làm tiếp").
- [x] 2 Client học viên nhận `labels` tùy chọn + test (14/12, chưa push; `contentSnapshot.ts`, `lessonLabelsParse.ts`, kiểu `PublishedLabels`/`CourseLesson.labels`)
- [x] 3 Bộ chọn từ kho (hàm thuần `src/chut/lessonPool.ts`) + `tests/chut-lesson-pool.test.mjs` 6/6 (14/12; chưa nối vào màn Chút, công tắc `usePool` mặc định tắt)
- [x] 4 Migration `20261214074758_chut_lesson_pool.sql` + `chut_pool` trong snapshot + 3 action Edge + diễn tập PGlite 14/14 + handler 6/6 + rà soát độc lập (không có lỗi Critical/High) — 14/12, commit `7e83667`; ĐÃ ÁP staging 14/12 (version 20261214074758, đọc lại quyền và số liệu PASS) và Edge `owner-control-plane` v55 đã deploy (401 khi không đăng nhập). Ghi nhận chưa sửa: gỡ bài có thể bị một lần xuất snapshot cũ chạy song song ghi đè (màn Owner nói rõ khi `snapshotSynced` không phải true); vượt hạn 200 lần/24 giờ nhẹ khi chạy song song; rehearsal chưa nằm trong bộ CI (chạy tay trước khi áp).
- [x] 5 Màn Owner `ChutPoolPanel.tsx` (+ `chutPool.ts`, test `chut-pool-owner.test.mjs` 9/9, `owner-chut-pool.spec.ts` 4/4) và màn Chút (`ChutSequenceScreen`, `ChutCard`, `InviteWeekCard` dùng `chutSequenceFor`, mục "Vì sao gợi ý này?", chữ i18n `chut.pool.*`; `chut-pool-learner.spec.ts` 3/3) — 14/12, chưa commit khi ghi dòng này
- [~] 6 (15/12: màn "Kho bài cho Chút" tải được bằng phiên Owner thật, chỉ đọc; lệnh ghi CHƯA CHẠY thật; CI `main` đỏ do `test:feedback`, không do CL4) Cổng R3 (check:quick, check:runtime, test:unit, check:ios15 tĩnh, Playwright chut/catalog/owner/invite 74/74 PASS 14/12; iPhone iOS 15 thật CHƯA CHẠY), `PLAN.md`, push/deploy/áp theo yêu cầu
