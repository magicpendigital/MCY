<!-- plan-template v1 -->
# Kế hoạch — LC3 sửa C1 (execute không bao giờ chờ trong pha lấy khóa)

> **ĐÃ ĐÓNG 18/12/2026** — Owner xác nhận "Đóng" trong chat ngày 18/12/2026 (dòng 20 PLAN.md). Chuyển từ `plans/active/`; nội dung giữ nguyên. Công tắc lớp online vẫn **tắt**; phần chưa chạy thật xem [Lộ trình tổng thể](../active/2026-12-17-master-roadmap-to-launch.md).

Trạng thái: đã duyệt (Owner 11/12: "Sửa C1"). Lập **trước khi sửa code**; đây cũng là phiếu tiếp nhận (intake) theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md). Kiểm bằng `npm run check:plan plans/done/2026-12-11-lc3-c1-deadlock-fix.md`. Khi xong, cập nhật `PLAN.md`.

## 1. Mục tiêu
Sửa lỗi C1 do bài thử hai phiên thật (Postgres 17 trong Docker, 11/12) tìm ra: các đường ghi của chính giảng viên (lưu/nộp hồ sơ, chứng chỉ begin/finish/delete, chân dung begin/finish, lưu nội dung) gọi `private.mcy_content_review_actor` TRƯỚC, lấy `auth.users ... FOR SHARE` trên hàng tài khoản, rồi mới lấy khóa advisory/khóa hàng của mình. `public.mcy_owner_teacher_deletion_execute` (migration đã áp `20261210163215`) lấy các khóa đó trước và `auth.users FOR UPDATE` sau cùng, nên hai bên tạo vòng chờ: deadlock thật, 40P01 thô tới người gọi (INC-002). Các đường khác (lưu nội dung: khóa mục rồi key share; nhận lời mời: hàng tài khoản trước; Owner mở lớp: hàng đề xuất trước) lấy hàng tài khoản SAU khóa của mình. Vì vậy không có một thứ tự tĩnh nào thỏa cả hai nhóm. Owner duyệt sửa ngày 11/12 ("Sửa C1").

## 2. Tiêu chí xong
- Migration nháp mới `supabase/migrations/20261211040058_lc3_execute_lock_timeout.sql` chỉ `create or replace` hàm execute, có khóa trôi md5 (từ chối nếu thân hàm trong CSDL khác bản đã áp `20261210163215`), giữ `security definer`, `search_path = ''`, quyền chỉ `service_role`; không đụng bảng; KHÔNG sửa migration đã áp.
- Diễn tập PGlite: 21 bài cũ vẫn PASS + bài mới: khóa trôi từ chối hàm bị đổi; chạy lại bị từ chối; quyền/definer/search_path giữ nguyên; 55P03 và 40001 ở bước 2-5 thành `teacher_busy`.
- Thử hai phiên thật (Postgres 17 Docker cục bộ, `deadlock_timeout` mặc định 1s, N=20 jitter): mọi kịch bản × hai chiều: **0** lỗi thô 40P01/40001/55P03 tới BẤT KỲ người gọi nào; mọi lần `teacher_busy` đều xong khi bấm lại; bất biến giữ (không xóa dở; một dòng `done`, bốn dòng `execute_step`; UUID giảng viên hết khỏi audit khi xong; dấu `mcy.teacher_deletion` rỗng). Bản tái hiện C1 tất định: bản cũ ra 40P01, bản sửa ra `teacher_busy` hoặc thành công. Lượt căng thẳng `deadlock_timeout=200ms` báo riêng.
- `npm run check:plan`, `npm run check:quick`, `npm run test:teacher-deletion`, `npm run test:teacher-deletion-rehearsal`, `npm test` PASS.

## 3. Phạm vi sửa
- `supabase/migrations/20261211040058_lc3_execute_lock_timeout.sql` (mới, vùng Backend), `tests/teacher-deletion-rehearsal.cjs`, `tests/teacher-deletion-concurrency.cjs` (vùng Tests), `PLAN.md`, `plans/active/2026-12-05-lc3-teacher-deletion-request.md`, kế hoạch này. `tests/support/pglite-chain.cjs` không cần đổi (chuỗi LC3 nằm trong bài diễn tập, không nằm trong helper).
- Mức rủi ro cao nhất: R3 theo [review matrix](../../.claude/skills/mcy-change-review/references/review-matrix.md), vì đổi RPC security definer xóa tài khoản và thứ tự khóa.
- Thiết kế (cổng [mcy-design-gate](../../.claude/skills/mcy-design-gate/SKILL.md)): miễn: không có gì người dùng thấy thay đổi; câu trả lời `teacher_busy` đã có trong hợp đồng Edge và chữ của Owner.
- Hiện trạng: commit `72262c5`, tệp đang dở của người khác: không; hành vi đang chạy phải giữ: mọi kết quả của execute (done, replayed, blockers_remain, guard_refused, teacher_busy, PT409, 42501) và thứ tự bước 1-6.

## 4. Cố ý không đụng
- Các đường ghi của giảng viên (hồ sơ, chứng chỉ, chân dung, nội dung, lời mời, đề xuất, thông báo): đã áp staging, đổi thứ tự khóa ở đó phải sửa rất nhiều hàm; sửa một phía (execute) là đủ để phá vòng.
- Migration đã áp `20261210163215` (bất biến). Edge `teacherDeletion.ts` / `teacherDeletionContract.ts`: đã nhận `{ok:false, error:'teacher_busy'}` (có bài trong `tests/teacher-deletion-handler.test.mjs`), không cần đổi.
- Vòng chờ KHÔNG chứa execute (giảng viên với giảng viên, Owner với giảng viên ở RPC khác): ngoài phạm vi, chỉ ghi lại nếu thấy.

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| `mcy_owner_teacher_deletion_execute` | Pha lấy khóa thành "thử lấy, không chờ" (pg_try_advisory_xact_lock, FOR UPDATE NOWAIT) trong khối con, tối đa 5 lần, nghỉ ngắn giữa các lần; hết lượt thì `teacher_busy`. Bước 2-5 chạy với `lock_timeout` 300ms; 55P03/40001 cũng thành `teacher_busy` | Owner (màn xóa giảng viên qua Edge) | Thử hai phiên Docker + diễn tập PGlite |
| Đường ghi giảng viên | Không đổi mã; chỉ còn có thể chờ execute, không bao giờ bị chọn làm nạn nhân vì execute không chờ trong pha khóa | Giảng viên | Thử hai phiên Docker (0 lỗi thô) |
| Edge execute | Không đổi; `teacher_busy` đã map | Owner | `npm run test:teacher-deletion` |
| Bảng, quyền, RLS | Không đổi | — | Bài catalog trong diễn tập |

Xét: giao diện (không đổi), dữ liệu/API (cùng hình dạng trả lời), danh tính/vai trò (giữ kiểm Owner), iOS 15 (không đụng client), quy trình (migration đã áp staging 11/12 sau R3).

## 6. Bảo mật
- Không bí mật, không truy cập staging, không MCP Supabase. Docker chỉ dùng mật khẩu dùng một lần, gắn 127.0.0.1, xóa container sau khi chạy.
- Hàm giữ `security definer`, `search_path = ''`, tên đủ schema, kiểm Owner trước và sau khóa; quyền: thu hồi khỏi `public, anon, authenticated, service_role`, chỉ cấp EXECUTE cho `service_role` (như bản gốc).

## 7. Hoàn tác
- Migration đã áp staging 11/12 (version `20261211040058`). Quay lại bằng `plans/backlog/2026-12-11-lc3-c1-rollback.sql` (guard md5 hai đầu; thử trong PGlite: 692b → 5975 → 692b, ACL không đổi, từ chối khi gọi lần hai). Công tắc Edge `MCY_LIVE_TEACHER_DELETION_ENABLED` vẫn tắt được toàn bộ luồng.

## 8. Các bước
| Bước | Nội dung | Ai làm (agent/mca) | Cỡ |
|---|---|---|---|
| 1 | Kế hoạch này (thiết kế, phương án bị loại, chứng minh gì/không) | agent | S |
| 2 | Migration nháp + khóa trôi md5 (md5 đo trong PGlite và trong Postgres 17 Docker, phải trùng) | agent | M |
| 3 | Diễn tập PGlite: áp migration mới sau chuỗi; bài khóa trôi, chạy lại, quyền, 55P03/40001 → teacher_busy; cập nhật bài đọc thứ tự khóa theo văn bản mới | agent | M |
| 4 | Thử hai phiên: phát lại migration mới; C1 `todo` thành bài thường; bài tái hiện C1 tất định trên bản cũ và bản sửa; chạy N=20 ở `deadlock_timeout` 1s và 200ms | agent | L |
| 5 | Cập nhật `PLAN.md`, kế hoạch LC3; chạy cổng; commit trên nhánh | agent | S |
| 6 | Rà soát R3 độc lập; áp staging khi Owner yêu cầu (đổi tên tệp theo phiên bản từ xa) | người khác / Owner | — |

### Thiết kế (vì sao chọn, vì sao bỏ các cách khác)
1. **Pha lấy khóa không bao giờ chờ.** Sau khóa yêu cầu (`mcy_td_lock`) và hàng yêu cầu (vẫn chờ bình thường: lúc đó execute chưa giữ khóa nào mà đường ghi của giảng viên cần), mọi khóa còn lại (hàng lớp, khóa hồ sơ/chứng chỉ/hàng chứng chỉ/chân dung/hạn mức/thông báo, hàng đề xuất, khóa giảng viên, khóa đồng ý, cấu hình hiển thị, khóa mục, khóa mã băm lời mời, hàng `auth.users`) lấy bằng `pg_try_advisory_xact_lock` hoặc `FOR UPDATE NOWAIT`, cùng thứ tự cũ, trong MỘT khối con `begin … exception when lock_not_available or deadlock_detected or serialization_failure`. Không lấy được một khóa nào → khối con hoàn tác, nhả MỌI khóa đã lấy trong lần đó, nghỉ 50·n ms, thử lại (tối đa 5 lần, tổng nghỉ ≤ 0,5 s). Hết lượt → ghi `last_error_code = 'teacher_busy'`, `executed_step = 1`, dòng audit `teacher_deletion.failed` (chỉ `request_id`, `step`), trả `{ok:false, error:'teacher_busy'}`; trạng thái yêu cầu vẫn `executing` để bấm lại.
   - Lý do: một tiến trình KHÔNG chờ trong bộ quản lý khóa thì không thể nằm trong vòng deadlock. Trong pha khóa execute chỉ "thử", nên vòng C1 (giảng viên giữ FOR SHARE, chờ khóa advisory execute giữ; execute chờ FOR UPDATE) không thể hình thành: execute nhận 55P03 ngay ở `auth.users NOWAIT`, nhả hết, giảng viên đi tiếp. Đường của giảng viên chỉ "chờ một chút", không bao giờ thấy 40P01 do vòng có execute.
2. **Bước 2-5 (sau khi đã giữ hết khóa):** `lock_timeout = 300ms` (cục bộ trong khối con, tự hoàn tác khi khối lỗi, đặt lại giá trị cũ khi khối xong), thấp hơn `deadlock_timeout` mặc định 1s của Postgres (staging dùng mặc định; GIẢ ĐỊNH này ghi rõ). Bắt thêm `lock_not_available` (55P03) và `serialization_failure` (40001) cùng `deadlock_detected` → `teacher_busy`. Ở đây execute đã giữ `auth.users FOR UPDATE`, nên không đường nào lấy share trên tài khoản đang chạy song song; chỉ còn các hàng cascade mà một phiên khác giữ mà không chạm tài khoản (hiếm, chưa lần ra đường nào).
3. Dấu `mcy.teacher_deletion` vẫn đặt ngay trước lệnh xóa và xóa ngay sau, trong khối con; khối lỗi thì hoàn tác cả dấu.

Các cách bị loại:
- Dời `auth.users FOR UPDATE` lên đầu execute: đảo với nhóm B (lưu nội dung giữ khóa mục rồi muốn key share; Owner mở lớp giữ hàng đề xuất rồi chèn lớp), lại thành vòng.
- Lấy `FOR SHARE`/`KEY SHARE` trước rồi nâng lên `FOR UPDATE` sau: đường giảng viên đã giữ share và chờ khóa advisory execute giữ; lệnh `FOR UPDATE` sau đó của execute chờ share đó: vẫn vòng.
- Chỉ `lock_timeout` (đề xuất ban đầu) trong pha khóa: execute vẫn nằm trong đồ thị chờ trong lúc chờ; nếu phía giảng viên bắt đầu chờ sớm hơn 600-1000 ms (thời điểm nó tự kiểm deadlock rơi đúng lúc execute đang chờ) thì bộ dò chạy ở phía giảng viên và chọn chính nó làm nạn nhân → 40P01 thô tới giảng viên. "Thử lấy, không chờ" loại hẳn trường hợp đó; `lock_timeout` chỉ giữ cho bước 2-5.
- Sửa các đường ghi của giảng viên cho lấy khóa advisory trước: phải vá nhiều hàm đã áp (hồ sơ, chứng chỉ, chân dung, nội dung) và vẫn còn nhóm B ngược chiều.

Chứng minh gì / không:
- Docker Postgres 17 cục bộ chứng minh các kịch bản đã liệt kê (21 kịch bản × chế độ × hai chiều + N=20 jitter) ở hai giá trị `deadlock_timeout`. KHÔNG chứng minh: staging/Supabase Auth thật, Edge thật, tải nhiều hơn hai phiên, các đường ghi chưa có trong bảng kịch bản, vòng ở bước 2-5 do một phiên không chạm tài khoản (lý thuyết; lúc đó `lock_timeout` 300ms của execute hết trước khi bộ dò 1s của phía kia chạy nếu execute là bên chờ trước; nếu execute là bên đóng vòng thì phía kia vẫn có thể bị chọn — rủi ro còn lại).

## 9. Cách thử
1. Không có gì để Owner bấm: thay đổi chỉ ở CSDL (đã áp staging 11/12). Thử trên staging khi có màn hoặc phiên Owner thật: giảng viên thử đang lưu hồ sơ trong lúc Owner bấm "Xóa tài khoản" — Owner thấy "Giảng viên đang thao tác, thử lại" (teacher_busy) hoặc xóa xong; giảng viên không bao giờ thấy lỗi lạ.

## 10. Lệnh kiểm
- `npm run check:quick`, `npm run check:plan`
- `npm run test:teacher-deletion`, `npm run test:teacher-deletion-rehearsal` (PGlite), `npm test`
- `npm run test:teacher-deletion-concurrency` trên Postgres 17 Docker cục bộ, `deadlock_timeout` 1s và 200ms, `MCY_CONC_RUNS=20`

## 11. Rủi ro còn lại
- Owner có thể gặp `teacher_busy` nhiều hơn khi giảng viên đang thao tác (đổi lấy việc không có lỗi thô); bấm lại là xong.
- Vòng chờ ở bước 2-5 với một phiên không chạm hàng tài khoản: chưa lần ra đường nào, chỉ lý thuyết; execute tự trả `teacher_busy`, phía kia có thể nhận 40P01 trong trường hợp hẹp đã nêu.
- Giả định `deadlock_timeout` của staging là mặc định 1s (chưa đọc lại trên staging; đọc khi áp).
- Migration đã áp staging 11/12 sau R3 độc lập (OK TO APPLY); CHƯA CHẠY: gọi RPC thật và hai phiên trên staging.

## 12. Cần duyệt
- Owner: yêu cầu áp migration lên staging (sau rà soát R3 độc lập). Push `main`: cần Owner yêu cầu.

## Progress
- [x] 1 Kế hoạch
- [x] 2 Migration nháp `20261211040058_lc3_execute_lock_timeout.sql` (CHƯA ÁP; chỉ thay thân execute; guard md5 thân cũ `692b74ab…` / thân mới `597587c5…`, PGlite 0.5.17 và Postgres 17.12 cho cùng giá trị)
- [x] 3 Diễn tập PGlite: 26/26 PASS (21 cũ + probe 55P03 và 40001 + catalog/guard/văn bản C1)
- [x] 4 Thử hai phiên Docker Postgres 17.12 cục bộ (11/12), mỗi giá trị 25/25 PASS, 513 lần đua (21 kịch bản × sleep/held hai chiều + 20 jitter):
  - `deadlock_timeout` 1s: 0 lỗi thô (40P01/40001/55P03) tới người gọi, 0 `teacher_busy` trong các lần đua, 0 lỗi bất biến; tái hiện C1 tất định trên thân ĐÃ ÁP: 9/9 deadlock thật (giảng viên nhận 40P01 thô); trên thân SỬA: 9/9 không lỗi, giảng viên xong ~0,6s, execute xong ~1,3s; khóa bận quá 5 lần thử: 3/3 `teacher_busy` trong ~0,52s, không chờ trong bộ quản lý khóa, ghi `executed_step 1` + một audit `failed`, bấm lại xong.
  - `deadlock_timeout` 200ms: như trên; thân ĐÃ ÁP 9/9 deadlock (lần này execute nhận 40P01 thô), thân SỬA 9/9 không lỗi. Nhật ký máy chủ: 9 deadlock mỗi lượt, tất cả từ phần tái hiện trên thân đã áp, 0 từ thân sửa.
- [x] 5 PLAN.md, cổng, commit
