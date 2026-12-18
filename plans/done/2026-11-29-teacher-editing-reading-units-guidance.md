<!-- plan-template v1 -->
# Kế hoạch — Bổ sung tính năng chỉnh sửa cho workspace giảng viên (bài đọc, hướng dẫn của khóa)

> **ĐÃ ĐÓNG 18/12/2026** — Owner xác nhận "Đóng" trong chat ngày 18/12/2026 (dòng 20 PLAN.md). Chuyển từ `plans/active/`; nội dung giữ nguyên. Phần chưa chạy thật (nếu có) xem chính kế hoạch này và [Lộ trình tổng thể](../active/2026-12-17-master-roadmap-to-launch.md).

Trạng thái: **Owner đã quyết 30/11 (mục 0), đang làm theo từng lát E1 → E2 → E3**, mỗi lát áp staging riêng. Lập trước khi sửa code; đây cũng là phiếu tiếp nhận theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md). Liên quan: [teacher-workspace-v2](../backlog/teacher-workspace-v2-2026-11-29.md) (giao diện v2) và [chuyển bài giảng sang GV1](2026-11-29-transfer-lectures-to-teacher.md).

## 0. Quyết định của Owner (30/11, thay mục 12 và các tiêu chí E1/E2 bên dưới nếu khác)
1. Bài chuyển sang giảng viên: giảng viên có **toàn quyền như thể chính họ tạo** (sửa, gửi duyệt, xem theo dõi); Owner chỉ duyệt, bật hiển thị và tạo bài mới.
2. **Cơ sở dữ liệu là nguồn** của mọi bài do giảng viên và Owner tạo; `content/` là bản gốc đóng băng, không nạp lại.
3. **Cho GV1 sửa bài đọc (E2).**
4. **E1:** giảng viên tự viết "lợi ích / lưu ý" (`guidance`) của khóa. Máy chủ **luôn lưu `reviewed:false`** (giảng viên không tự đặt "đã duyệt"); phần này chỉ tới học viên khi Owner đã duyệt và bật phiên bản khóa đó (mã băm gồm cả `guidance`). Ghi chú "đang chờ chuyên gia duyệt" ở màn học viên **giữ nguyên** (câu hỏi còn mở: Owner duyệt có đủ để bỏ ghi chú đó không; chưa đổi, hỏi Owner sau).
5. Trình sửa bài đọc cho sửa **cả chữ lẫn thứ tự / khối** của các bước.
6. Áp migration/Edge lên staging **cho từng lát** theo `mcy-supabase-rollout` (không `db push`, không push `main`).

**Phát hiện E2.1 (đọc mã 30/11):** đường công bố bài đọc hiện đọc từ **danh sách tĩnh `readingUnitCandidates`** (`contentReview.ts`, `readingPublication.ts`: `evaluateUnit`, `projectUnit`, `syncPublication`), không đọc phiên bản trong cơ sở dữ liệu. Vì vậy một bản bài đọc do giảng viên lưu trong DB sẽ **không** tới học viên nếu chỉ nới quyền lưu. E2 phải thêm: (a) validator bài đọc, (b) cho giảng viên lưu `reading_unit` của chính mình (không tạo mới), (c) nối đường đánh giá/công bố bài đọc sang phiên bản DB đã duyệt và đang bật (bản cũ đã duyệt vẫn hiện tới khi bản mới được duyệt và bật), (d) trình sửa. Đây là phần R3 lớn hơn dự kiến; thiết kế chi tiết ghi tại đầu lát E2 trước khi viết mã.

## 1. Mục tiêu
Sau khi chuyển 38 bài video, 3 khóa và 14 bài đọc sang giảng viên GV1 (29/11), GV1 là tác giả trong dữ liệu nhưng **chưa sửa được hết những gì mình phụ trách**. Ba khoảng trống đã đo:
1. **Bài đọc (14):** giao diện giảng viên chỉ liệt kê bài video và khóa (`src/staff/TeacherContentPanel.tsx` dòng 126), và máy chủ từ chối giảng viên lưu bài đọc (`content_kind_not_allowed`); Owner cũng không nạp lại được (`teacher_content_is_reviewed_not_edited`). Bài đọc dài nhất 15 439 byte, dưới trần 24 000 byte của giảng viên, nên vừa trần lưu hiện có.
2. **Phần "hướng dẫn" (lợi ích và lưu ý) của 3 khóa:** cả 3 khóa đều có `guidance` (chưa đánh dấu đã duyệt). Quy tắc S1 cấm giảng viên lưu khóa có `guidance`, nên GV1 **không lưu được bản mới của khóa** trừ khi bỏ phần này đi.
3. **Chỉnh sửa bài đã duyệt:** chưa có hướng dẫn rõ trên giao diện giảng viên rằng sửa bài đã duyệt tạo bản mới phải duyệt lại, và bản đang hiện cho học viên vẫn là bản đã duyệt cho tới khi Owner bật bản mới (cần xác minh, xem mục 5).

Kết quả muốn có: GV1 sửa được mọi bài video, khóa và bài đọc mình sở hữu; Owner vẫn là người duyệt và bật hiển thị; không đổi nội dung đã chốt.

## 2. Tiêu chí xong
- **Lát E1 (khóa):** GV1 lưu được bản mới của khóa, giữ hoặc **tự viết/sửa** `guidance` (tối đa 8 ý × 300 ký tự mỗi mục lợi ích và lưu ý); máy chủ từ chối `reviewed` khác `false` và hình dạng sai; quy tắc bài video của chính mình giữ nguyên.
- **Lát E2 (bài đọc):** GV1 mở danh sách thấy 14 bài đọc của mình, mở bản xem thử đúng như học viên, sửa phần chữ cho phép, lưu thành bản mới (nháp), gửi duyệt; Owner thấy bản mới chờ duyệt. Giảng viên **không tạo được bài đọc mới** (chỉ sửa bài mình đã sở hữu) và không đổi cấu trúc đã chốt.
- **Lát E3 (trải nghiệm sửa):** thông báo rõ khi sửa bài đã duyệt; hiện ghi chú "cần sửa" của Owner ngay trong màn sửa; so sánh được với bản trước.
- Rehearsal PGlite cho mọi lát có migration; test hợp đồng Edge; spec fixture cho giao diện; `check:quick`, `npm test`, `check:ios15` xanh; đọc lại quyền hàm trên staging sau khi áp.

## 3. Phạm vi sửa
- **E1:** migration vá drift-guarded `mcy_content_save_version` (nới quy tắc S1: `guidance` chỉ được giữ nguyên, bằng đúng `guidance` của bản trước), `supabase/functions/_shared/contentWorkspaceContract.ts` (hợp đồng đã cho phép `guidance` với khóa), `src/staff/CourseWizard.tsx` + `TeacherContentPanel.tsx` (giữ `guidance` khi nạp/lưu, hiện chỉ đọc cho giảng viên), `tests/`. Vùng Backend + Staff + Tests.
- **E2:** migration vá `mcy_content_save_version` (cho giảng viên lưu `reading_unit` **chỉ khi mục đã tồn tại và thuộc chính họ**; không cho tạo mới), validator bài đọc phía Edge cho đường giảng viên (tái dùng kiểu `ReadingUnitContent` và kiểm tra đã có trong nguồn; nếu chưa có thì viết kèm test), `teacher-control-plane` (cho loại `reading_unit`), `TeacherContentPanel.tsx` (bỏ bộ lọc, thêm tab "Bài đọc"), một trình sửa bài đọc mới dùng `ReadingUnitPreview.tsx` có sẵn, mục "đặt lại" `docs/product/PRODUCT_DECISIONS.md` (bài đọc). Vùng Backend + Staff + Content + Tests.
- **E3:** chỉ `src/staff/` (chữ hướng dẫn, ghi chú Owner trong màn sửa, so sánh bản), không đổi máy chủ.
- Mức rủi ro cao nhất: **R3** (E1, E2: vá RPC `security definer` trên dữ liệu thật của staging; E2 đổi ai được sửa nội dung học viên đọc) theo [review matrix](../../.claude/skills/mcy-change-review/references/review-matrix.md). E3: R1.
- Hiện trạng: nhánh cắt từ `main` `3dbc614`; không có tệp dở của người khác; hành vi giữ nguyên: giảng viên sửa bài video và khóa của mình; Owner duyệt mọi thứ; bài đọc đã duyệt vẫn hiển thị theo công tắc từng bài của Owner.

## 4. Cố ý không đụng
- Giảng viên **không** tạo bài đọc mới, không sửa `screen_text` (chữ giao diện đã chốt vẫn là của MCY), không đổi cấu trúc/vùng cơ thể mã đã chốt, không tự đánh dấu `guidance.reviewed`.
- Không tự duyệt, không bật hiển thị, không công bố; không viết bản duyệt thay Owner. Nội dung đã chốt ("đã chốt") không đổi nếu thiếu chữ ký Owner và ghi chú bàn giao.
- Không đổi hash (loại + tên + nội dung), mô hình duyệt/hiển thị theo mã băm, giới hạn 40 lượt lưu/200 sự kiện/24 giờ, trần 24 000 byte.
- Không gỡ `owner_self_review`, không nới quyền cho vai khác. `content/` (thư viện đã duyệt, mã băm là phiên bản duyệt) **không bị sửa**: xem quyết định nguồn dữ liệu ở mục 12.
- Không đụng app học viên, runtime bảo vệ, Edge học viên.

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| `mcy_content_save_version` (S1: `guidance`) | `guidance` được giữ nếu bằng bản trước, bị từ chối nếu khác | GV1 lưu khóa; khóa mới của giảng viên vẫn không có `guidance` | rehearsal: giữ nguyên qua nhiều bản; thêm/đổi bị từ chối `course_lessons_not_own`; khóa mới không `guidance` |
| Mã băm của khóa | Đổi nếu chữ khác; **không đổi** nếu chỉ lưu lại y nguyên (RPC trả `unchanged`) | Bản duyệt/hiển thị của khóa `group-sequences` đang bật | rehearsal: lưu y nguyên không tạo bản mới |
| `mcy_content_save_version` (loại `reading_unit`) | Giảng viên lưu được bài đọc **đã tồn tại và của mình** | Bài đọc đã duyệt và đang hiện cho học viên | rehearsal: tạo mới bị từ chối, bài của người khác bị từ chối, bài đã duyệt: bản mới chờ duyệt, bản đã duyệt vẫn là bản đang hiện |
| Bài đọc đã duyệt/đang hiện khi sửa | Bản mới có mã băm mới, chưa duyệt | Học viên **không** thấy bản mới cho tới khi Owner duyệt và bật; cần xác nhận rằng bản cũ vẫn hiện, không rơi về "không có" | bước 1 của E2 là xác minh bằng đọc mã `contentPublication.ts`, `reading_publication` và rehearsal; **CHƯA XÁC MINH** tới lúc đó |
| Đường bài đọc cũ (Owner nạp từ `content/`) | Owner không nạp lại được bài đã thuộc giảng viên (đã vậy từ 29/11) | Quy trình tạo bài đọc từ kho `content/` | quyết định mục 12 câu 1 |
| `teacher-control-plane` / hợp đồng Edge | Cho phép `reading_unit` trong đường giảng viên; thêm validator bài đọc | Hợp đồng bài video/khóa | test hợp đồng: sai khóa, thừa khóa, quá cỡ bị từ chối |
| `TeacherContentPanel.tsx` | Tab "Bài đọc"; bỏ bộ lọc dòng 126 | Danh sách bài video/khóa, Việc của tôi, theo dõi | spec fixture |
| Giới hạn lưu | Bài đọc dùng chung 40 lượt lưu/24 giờ của giảng viên | GV1 | không đổi hằng số |
| iOS 15, ngôn ngữ, trợ năng | Trình sửa chạy trên trang giảng viên (máy tính bảng/điện thoại); không dùng tính năng cấm; chữ Việt có dấu; vùng chạm ≥ 44 px | | `check:ios15`, spec |

## 6. Bảo mật
- Mọi RPC mới/vá giữ nguyên: `security definer`, `search_path` rỗng, EXECUTE chỉ `service_role`, vai và quyền sở hữu kiểm lại bên trong sau khóa tư vấn; lỗi nghiệp vụ là `PT409`, giới hạn là `PT429`. Đọc lại quyền hiệu lực sau khi áp.
- Bài đọc là nội dung học viên đọc: validator Edge **chặn HTML/đường dẫn/URL ngoài** ngoài danh sách cho phép (như hợp đồng bài đọc hiện có), giới hạn độ dài từng trường; không cho giảng viên chèn media hay liên kết ngoài mới.
- Nội dung sức khỏe: không chữ chữa/điều trị/chẩn đoán; `guidance` của khóa vẫn qua Owner duyệt trước khi hiện (hash gồm cả `guidance`). Không cho giảng viên tự đặt `reviewed: true`.
- Không bí mật, không dữ liệu học viên; email giảng viên không vào repo công khai. Áp migration/Edge lên staging chỉ khi Owner yêu cầu trong tác vụ đó (`mcy-supabase-rollout`).

## 7. Hoàn tác
- Mỗi lát một migration vá drift-guarded: quay lại bằng migration vá ngược (E1: khôi phục điều kiện cấm `guidance`; E2: khôi phục `content_kind_not_allowed` cho bài đọc). Bản nội dung đã lưu là bất biến, bản cũ vẫn còn trong lịch sử; không xóa dữ liệu.
- Giao diện: gỡ tab/trình sửa; dữ liệu không đổi.
- Giới hạn: nếu đã có bản bài đọc do giảng viên lưu rồi hoàn tác máy chủ, bản đó vẫn tồn tại ở trạng thái chưa duyệt; Owner chỉ cần không duyệt.

## 8. Các bước
| Bước | Nội dung | Ai làm (agent/mca) | Cỡ |
|---|---|---|---|
| E1.1 | Rehearsal PGlite trước (viết test đỏ cho `guidance` giữ nguyên/thêm/đổi/khóa mới) rồi migration vá S1, hợp đồng Edge, `CourseWizard` giữ `guidance` (chỉ đọc) | Claude | M |
| E1.2 | Áp staging (khi Owner yêu cầu), đọc lại quyền, biên nhận; GV1 lưu thử bản mới của một khóa (Owner làm) | Claude + Owner | S |
| E2.1 | Xác minh đường hiển thị bài đọc: bản mới chờ duyệt không làm mất bản đã duyệt đang hiện (đọc mã + rehearsal) | Claude | S |
| E2.2 | Migration vá cho giảng viên lưu `reading_unit` đã tồn tại và của mình; validator Edge; hợp đồng `teacher-control-plane`; rehearsal PGlite | Claude | M |
| E2.3 | Trình sửa bài đọc trên trang giảng viên (cấu trúc cho phép, xem thử đúng như học viên, tự lưu nháp, gửi duyệt); spec fixture | Claude | L |
| E2.4 | Áp staging + Edge (khi Owner yêu cầu), biên nhận; Owner thử với một bài đọc | Claude + Owner | S |
| E3 | Chữ cảnh báo khi sửa bài đã duyệt, ghi chú "cần sửa" của Owner trong màn sửa, so sánh với bản trước | Claude | S–M |
| Cuối | `PLAN.md`, `docs/product/PRODUCT_DECISIONS.md`, gộp `main` (không push) | Claude | S |

## 9. Cách thử
1. Đăng nhập giảng viên GV1: mở một khóa có sẵn, sửa tên hoặc thứ tự bài, lưu: không báo lỗi `guidance`; phần lợi ích/lưu ý hiện chỉ đọc, không sửa được.
2. Mục "Bài đọc": thấy 14 bài; mở một bài, sửa một câu, xem thử, lưu, gửi duyệt; trạng thái "chờ duyệt" xuất hiện.
3. Đăng nhập Owner: thấy bản bài đọc mới chờ duyệt; bản cũ đã duyệt vẫn hiện cho tới khi Owner duyệt và bật bản mới.
4. Thử thêm bài đọc mới bằng tài khoản giảng viên: không có nút; máy chủ từ chối nếu thử gọi trực tiếp.

## 10. Lệnh kiểm
- `npm run check:quick`, `npm run check:plan`
- Rehearsal PGlite từng lát (`MCY_PGLITE_MODULE_PATH`), thêm vào danh sách `unit` trong `scripts/run-suite.mjs`
- `npm test`, `npm run check:ios15`
- Spec Playwright liên quan (Windows: `MCY_PLAYWRIGHT_CHANNEL=msedge`, `--timeout=90000`); fixture chỉ là bằng chứng giao diện
- Sau khi áp staging: đọc lại ACL/`search_path`/owner của hàm; số đếm bảng nội dung không đổi.

## 11. Rủi ro còn lại
- Đăng nhập thật GV1/Owner trên Preview và ghi thật qua Edge: CHƯA CHẠY tới khi Owner thử; fixture không chứng minh RLS, vai hay thiết bị.
- Giả định "bản đã duyệt vẫn hiện khi bản mới chờ duyệt" chưa chứng minh cho bài đọc (E2.1 phải chứng minh trước khi làm E2.2).
- Bài đọc do giảng viên sửa là chữ học viên đọc: rủi ro chất lượng và tuyên bố sức khỏe; chỉ Owner duyệt mới giảm được, không thay bằng kiểm tự động.
- Kho `content/` và dữ liệu trong cơ sở dữ liệu sẽ lệch nhau sau khi giảng viên sửa (xem mục 12 câu 1).
- Trình sửa bài đọc là phần lớn nhất (L); cần thử với GV1 trên máy tính bảng, chưa có bằng chứng dùng thật.

## 12. Cần duyệt
1. **Nguồn dữ liệu của bài đọc:** từ nay cơ sở dữ liệu là nguồn của 14 bài đọc đã chuyển (khuyến nghị; `content/` giữ như bản gốc đã đóng băng, không nạp lại) hay giữ `content/` là nguồn và giảng viên chỉ đề xuất sửa.
2. **Có cho GV1 sửa bài đọc không** (E2) hay chỉ làm E1 và E3 (nhanh, ít rủi ro); khuyến nghị làm E1 trước, E2 sau khi Owner trả lời câu 1.
3. **`guidance` của khóa:** E1 giữ nguyên chỉ đọc (khuyến nghị) hay cho giảng viên tự viết lợi ích/lưu ý (luôn `reviewed:false`, Owner duyệt trước khi hiện), hoặc bỏ phần này khỏi 3 khóa.
4. **Trình sửa bài đọc cho phép sửa gì:** chỉ chữ trong cấu trúc cho phép (khuyến nghị) hay cả thứ tự/khối.
5. Áp migration/Edge lên staging cho từng lát: cần yêu cầu của Owner trong tác vụ đó; không `supabase db push`; không push `main`.

## Progress
- [x] 30/11 Quyết định Owner ghi ở mục 0
- [x] E1.1 Rehearsal + migration `guidance` + trường lợi ích/lưu ý trong CourseWizard
- [x] E1.2 Áp staging + biên nhận
- [x] E2.1 Xác minh bản đã duyệt vẫn hiện
- [x] E2.2 Máy chủ cho giảng viên sửa bài đọc của mình
- [x] E2.3 Trình sửa bài đọc
- [x] E2.4 Áp staging + Edge + Owner thử
- [x] E3 Trải nghiệm sửa bài đã duyệt
- [x] Cuối: PLAN.md, gộp main (30/11, chưa push)

**Làm xong 30/11:** E1 áp staging `20261130015023` ([biên nhận](../../docs/status/receipts/2026-11-30-teacher-course-guidance-staging.md)); E2 áp staging `20261130021317` + Edge `owner-control-plane` v23, `teacher-control-plane` v5 ([biên nhận](../../docs/status/receipts/2026-11-30-teacher-reading-units-staging.md)). E2 thiết kế: bản đã duyệt trong DB (`mcy_reading_unit_versions`) hợp với danh sách tĩnh chưa có bản DB; mỗi bài chỉ hiện bản mới nhất đã duyệt và đang bật, bản cũ giữ tới khi bản mới bật rồi mới `superseded`. Trình sửa cho sửa chữ, thêm/xóa/sắp lại bước; **không** đổi mã bài, ngôn ngữ, ghi chú thời gian, trạng thái sản xuất, ảnh hay mục vào/ra của bước cũ; bước thêm mới chỉ có chữ (ảnh thành "một phần", công tắc chỉ-chữ của Owner quyết). E3: banner cảnh báo khi sửa bài đã duyệt và ghi chú của Owner trong màn sửa; "so sánh" chỉ là tóm tắt thay đổi cho bài đọc (video/khóa chỉ có banner). ⛔ chờ Owner/GV1 thử trên Preview.
