<!-- plan-template v1 -->
# Kế hoạch — LC3d: loại đúng giảng viên đang rời (theo id) và dựng lại bản công khai sau khi chuyển

Trạng thái: **ĐÃ ĐÓNG 20/12/2026** (Owner xác nhận đóng 20/12/2026 (chat), "theo đề xuất"; mọi ô tiến độ đã xong). Lưu ý: CHƯA gọi thật bằng JWT (không phải hộp mở). Ghi chú trạng thái cũ ngay dưới đây giữ làm lịch sử: ĐÃ ÁP staging 12/12/2026 (phiên bản remote `20261212122817`) sau rà soát R3 độc lập; Edge `owner-control-plane` v53 đã deploy sau khi `main` được push; CHƯA gọi thật bằng JWT Owner. (Ban đầu: chờ duyệt độc lập R3, Owner yêu cầu 12/12/2026; lập trước khi sửa code.) Lập **trước khi sửa code**; đây cũng là phiếu tiếp nhận theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md). Kiểm bằng `npm run check:plan plans/done/2026-12-12-lc3d-leaver-id-and-republish.md`.

## 1. Mục tiêu
Hai sửa nhỏ cho bước 2 "Nội dung của giảng viên" (LC3d, Owner yêu cầu 12/12/2026):
- (A) Hộp "Chuyển cho giảng viên khác" phải bỏ **đúng** giảng viên đang xin xóa khỏi danh sách người nhận. Hiện màn hình chỉ biết tên công khai (`leavingName`), nên khi hai giảng viên trùng tên thì không bỏ ai. Sửa bằng thay đổi hợp đồng nhỏ nhất: hàm chỉ đọc `public.mcy_owner_teacher_deletion_content` trả thêm khóa `teacher_id` (id của giảng viên trong yêu cầu khi yêu cầu còn mở; `null` khi đã xong/rút/từ chối). Id này cùng loại id với `teacher_roster.user_id` (cả hai là `auth.users.id`: `mcy_teacher_deletion_requests.teacher_id` là người nộp, roster lấy `role_assignments.user_id`/`teachers.user_id`). Màn hình chỉ dùng id để lọc, không hiện, không đưa vào DOM; khi id vắng (máy chủ cũ) hoặc `null` thì giữ cách lọc theo tên như hiện nay.
- (B) Sau khi chuyển mục, bản công khai cho học viên phải được dựng lại. Kiểm mã cho thấy Edge **đã** làm việc này (`teacherDeletion.ts run()`: `transfer` có `moved > 0` gọi `afterExecute`, trong đó `republishSnapshot(..., "mcy_content_snapshot", actor)` đúng một lần, best effort, `snapshotSynced` chỉ có khi kết quả xác định; có test handler). Phần còn thiếu ở client và màn hình: `transferDeletionContent` bỏ qua `snapshotSynced`, nên Owner không được báo khi dựng lại thất bại. Sửa: client trả `snapshotSynced`, màn hình hiện câu đã duyệt sẵn `C.snapshotLate` khi giá trị là `false` (không thêm câu mới).

## 2. Tiêu chí xong
- Migration C `supabase/migrations/20261212122817_lc3d_content_list_leaver_id.sql` (đã áp staging 12/12/2026, tệp đã đổi tên theo phiên bản remote): chỉ `create or replace` đúng hàm đó, cùng chữ ký, STABLE, security definer, `search_path=''`, kiểm Owner như cũ, không ghi gì; chốt trôi md5 (55000) từ chối nếu thân hàm khác bản đã áp; chạy lần hai báo "already applied" (55000).
- Chốt md5: md5 của `pg_get_functiondef` bản đã áp trên staging **không đọc được ở đây** (không gọi connector). Lấy bằng cách cài chuỗi đã áp (…→`20261211040058`→`20261211190055`→`20261211190157`) trong PGlite 0.5.17 (Postgres 18.7 wasm) và ghim giá trị đó: `d73b9117e70cb138d023fdc05a946deb`. Trước khi áp phải đọc lại md5 trên staging; nếu khác thì migration tự dừng (55000), không sửa tay.
- Diễn tập `npm run test:lc3d-rehearsal` xanh với các bài mới: id trả về khi `submitted` và `executing`, `null` sau execute/từ chối/rút; anon/authenticated/giảng viên/giảng viên khác/học viên bị từ chối; ACL/definer/search_path/volatility giữ nguyên; chốt trôi từ chối hàm đã đổi; chữ ký cũ vẫn là chữ ký duy nhất; không ghi gì (STABLE, đếm dòng không đổi).
- Edge `isDeletionContentList` nhận khóa `teacher_id` tuỳ chọn, kiểm chặt (uuid khi mở, `null` khi đóng); khóa vắng vẫn hợp lệ (RPC cũ). Client có `teacherId: string | null` và `TransferOutcome.snapshotSynced`.
- Playwright `tests/owner-teacher-deletion.spec.ts`: hai giảng viên trùng tên, người rời bị loại theo id; chuyển trả `snapshotSynced:false` thì hiện câu `C.snapshotLate`.
- Các lệnh ở mục 10 xanh.

## 3. Phạm vi sửa
- Backend: `supabase/migrations/20261212122817_lc3d_content_list_leaver_id.sql` (mới), `supabase/functions/_shared/teacherDeletionContract.ts`.
- Client ↔ backend: `src/backend/teacherDeletionClient.ts`.
- Staff: `src/staff/teacherDeletionContentModel.ts`, `src/staff/TeacherDeletionContent.tsx` (`TeacherDeletionQueuePanel.tsx` chỉ sửa nếu cần; id đến từ danh sách nội dung nên dự kiến không cần).
- Tests: `tests/lc3d-content-rehearsal.cjs`, `tests/teacher-deletion-handler.test.mjs`, `tests/teacher-deletion-client.test.mjs`, `tests/teacher-deletion-content-model.test.mjs`, `tests/owner-teacher-deletion.spec.ts`, `tests/support/teacherDeletionFake.ts`.
- Docs: `PLAN.md` (một dòng, thay tại chỗ), kế hoạch này, `plans/backlog/2026-12-12-lc3d-leaver-id-rollback.sql`.
- Mức rủi ro cao nhất: **R3** theo [review matrix](../../.claude/skills/mcy-change-review/references/review-matrix.md), vì đổi thân một RPC security definer chỉ Owner gọi và hợp đồng Edge; cần duyệt độc lập.
- Thiết kế: bảng vẽ LC3d-Owner-noi-dung-giang-vien Owner duyệt 12/12/2026. Không đổi bố cục, không thêm câu chữ: (A) chỉ đổi ai có trong danh sách chọn; (B) dùng lại câu đã duyệt `C.snapshotLate`.
- Hiện trạng: commit `8686d3a`, worktree sạch; hành vi phải giữ: mọi bài diễn tập LC3/LC3d cũ, khóa/lô chuyển 100 mục, lọc theo tên khi không có id, không id nào trong DOM.

## 4. Cố ý không đụng
- `20261211190055` (đã áp, không sửa tệp), `mcy_content_transfer_owner`, `mcy_content_snapshot_build`, hai hàm phụ `mcy_lc3d_top/row`, mọi hàm khác.
- Edge phần (B): đã đúng yêu cầu; không đổi luồng `afterExecute` (đã được duyệt R3 ở LC3/LC3d; quét tệp trong đó là best effort và vô hại khi hàng đợi rỗng).
- Hàng đợi/checklist của yêu cầu xóa: vẫn không mang id tài khoản (hợp đồng phía giảng viên và Owner giữ nguyên).
- Không áp staging, không deploy Edge, không gọi connector, không push, không merge.

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| RPC `mcy_owner_teacher_deletion_content` | thêm khóa `teacher_id` | chỉ Owner qua Edge `owner-control-plane` | diễn tập C: vai, ACL, md5 |
| `isDeletionContentList` (dùng chung Edge **và client web**, `teacherDeletionClient.ts`) | nhận khóa tuỳ chọn | bản cũ (Edge cũ hoặc client cũ trên `main`) + RPC mới: từ chối khóa lạ → bước 2 báo lỗi tải; bản mới + RPC cũ: chạy bình thường | test handler và client cả hai chiều |
| client `readDeletionContent` | thêm `teacherId` | màn hình bước 2 | test client |
| client `transferDeletionContent` | thêm `snapshotSynced` | màn hình bước 2 | test client |
| màn hình bước 2 | lọc theo id; câu `snapshotLate` | Owner | Playwright fixture |

Xét: giao diện (không đổi bố cục/câu chữ), dữ liệu/API (một khóa mới chỉ Owner thấy), danh tính/vai trò (Owner-only, kiểm lại trong SQL), iOS 15 (client TS: không API mới; `check:ios15`), quy trình (thứ tự áp/deploy do Owner quyết).

**Thứ tự áp/deploy (sửa theo rà soát R3 M-1):** hợp đồng `isDeletionContentList` dùng chung cho Edge và client web; bản cũ của cả hai từ chối khóa lạ `teacher_id`. Thứ tự đúng: (1) gộp + push `main` để client mới lên Preview **và** deploy Edge `owner-control-plane` (hai việc này trước, thứ tự nào cũng được vì cả hai đều nhận có/không có khóa); (2) sau đó mới áp migration C; (3) Owner tải lại trang nhân sự. Tab nào còn mở bản cũ sẽ báo lỗi tải ở bước 2 cho tới khi tải lại. Trước khi áp: đọc md5 thân hàm trên staging, phải là `d73b9117e70cb138d023fdc05a946deb`; lệch thì chốt chặn trả 55000.

## 6. Bảo mật
- Id giảng viên chỉ trả cho Owner (hàm vẫn kiểm `mcy_live_require_owner`, EXECUTE chỉ `service_role`); Owner vốn đã thấy id này qua `teacher_roster`. Không email, không tên, không dữ liệu học viên mới.
- Khi yêu cầu đã đóng (`done/withdrawn/refused`) trả `null` dù hàng còn giữ `teacher_id` (rút/từ chối).
- Màn hình: id chỉ ở bộ nhớ để lọc; không render, không thuộc tính DOM (Playwright kiểm DOM không chứa uuid).
- Edge kiểm chặt: khóa lạ vẫn bị từ chối; `teacher_id` phải là uuid khi mở, `null` khi đóng.

## 7. Hoàn tác
- Migration C: chạy lại thân cũ (`plans/backlog/2026-12-12-lc3d-leaver-id-rollback.sql`, một lệnh `create or replace` của bản `20261211190055`), giữ ACL vì `create or replace`.
- Edge/client/màn hình: revert commit; Edge mới vẫn chạy với RPC cũ nên có thể hoàn tác migration mà không cần đổi Edge.
- Áp/deploy chỉ khi Owner yêu cầu.

## 8. Các bước
| Bước | Nội dung | Ai làm (agent/mca) | Cỡ |
|---|---|---|---|
| 1 | Kế hoạch + check:plan; tính md5 bằng PGlite | agent | S |
| 2 | Migration C + tệp hoàn tác + diễn tập | agent | M |
| 3 | Hợp đồng Edge + client + test | agent | S |
| 4 | Màn hình + Playwright fixture | agent | S |
| 5 | Cổng R3, PLAN.md, báo cáo; duyệt độc lập R3 | agent / người duyệt | S |

## 9. Cách thử
1. Sau khi Owner yêu cầu deploy Edge và áp C: mở một yêu cầu xóa đang chờ, bước 2, chọn bài, bấm "Chuyển cho giảng viên khác": giảng viên đang rời không có trong danh sách, kể cả khi có người khác trùng tên.
2. Chuyển một bài sang MCY: thông báo xong; nếu dựng lại bản công khai thất bại thì có thêm câu "Chưa dựng được bản công khai…".

## 10. Lệnh kiểm
- `npm run check:quick`, `npm run typecheck`
- `npm run test:lc3d-rehearsal`, `npm run test:teacher-deletion-rehearsal` (PGlite qua `MCY_PGLITE_MODULE_PATH`)
- `npm run test:teacher-deletion`, `npm run test:teacher-deletion-client`, `npm run test:unit`, `npm run check:ios15`
- Playwright (msedge, `--timeout=90000`): `tests/owner-teacher-deletion.spec.ts`, `tests/teacher-account-deletion.spec.ts`

## 11. Rủi ro còn lại
- md5 chốt lấy từ PGlite, chưa đọc trên staging (CHƯA CHẠY); nếu khác, migration dừng an toàn.
- Không chứng minh: staging, JWT thật, đồng thời (một kết nối PGlite), iPhone iOS 15 thật.
- Thứ tự deploy (mục 5): client hoặc Edge cũ + RPC mới làm bước 2 lỗi tải; tab còn mở bản cũ lỗi cho tới khi tải lại.
- Câu chữ (rà soát R3 L-3): dùng lại `C.snapshotLate` (vốn duyệt cho bước ẩn) sau khi **chuyển** chờ Owner xác nhận, hoặc duyệt một biến thể riêng; mã chưa đổi chữ.

## 12. Cần duyệt
- Duyệt độc lập R3 trước khi áp.
- Owner yêu cầu, theo thứ tự: (1) gộp + push `main` (client mới lên Preview) và deploy Edge `owner-control-plane`, thứ tự nào cũng được; (2) đọc md5 staging rồi áp migration C; (3) Owner tải lại trang nhân sự.
- ~~Owner xác nhận dùng lại câu `C.snapshotLate` sau khi chuyển, hoặc duyệt biến thể (L-3).~~ **Owner đã xác nhận giữ nguyên câu (12/12/2026: "Giữ câu học viên có thể còn thấy bài"); không đổi chữ.** Owner cũng yêu cầu push `main`, deploy Edge `owner-control-plane` và áp migration C (12/12/2026).

## Progress
- [x] 1 Kế hoạch; md5 PGlite `d73b9117e70cb138d023fdc05a946deb`
- [x] 2 Migration C + diễn tập (`021862a`; PGlite 14/14; md5 sau C `a5188a1689c52e8fc22fabf9d6c94d3a`; rollback trả về md5 cũ)
- [x] 3 Edge + client + test (`d4acd26`, `605f584`; handler 10/10, client 18/18; phần B ở Edge đã có sẵn, chỉ thêm test)
- [x] 4 Màn hình + Playwright (`605f584`, `c3c7dd4`; Playwright owner + teacher deletion 27/27, msedge)
- [x] 5 Cổng R3: các cổng máy PASS 12/12 (`test:unit`, `check:quick`, `typecheck`, `check:ios15` tĩnh, rehearsal LC3 26/26); PLAN.md đã cập nhật; rà soát R3 độc lập: FIX FIRST (không High), đã sửa M-1/L-1/L-2/L-3; XONG 12/12: gộp `main`, push (`91b3459`), deploy Edge v53, đọc md5 staging `d73b9117…` khớp, áp C `20261212122817`, đọc lại danh mục (md5 hàm `a5188a16…`, STABLE, secdef, ACL service_role, đếm 71/153/0, câu lệnh lưu = tệp `3691cf11…`); CÒN: JWT thật, tab cũ phải tải lại
