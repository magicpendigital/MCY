<!-- plan-template v1 -->
# Kế hoạch — LC2 phần 2: backend "giảng viên đề xuất lớp, Owner mở lớp" (bản nháp, chưa áp)

Trạng thái: đang làm (10/12/2026). Kế hoạch con của [LC2](2026-12-05-lc2-teacher-created-classes.md); Owner đã trả lời Q1–Q7 ngày 5/12 ("tất cả theo phương án đề xuất"). Lập **trước khi sửa code**. Kiểm bằng `npm run check:plan plans/active/2026-12-11-lc2-proposals-backend.md`.

## 1. Mục tiêu
Làm phần backend của LC2 phần 2: giảng viên lập **đề xuất lớp** (nhóm hoặc PT 1 kèm 1) cho khóa trực tuyến của chính mình đã được duyệt; Owner xem, **mở lớp** (tạo đợt học qua đúng hàm LC0 `mcy_owner_live_cohort_save`, giảng viên = người đề xuất) hoặc **từ chối bằng mã lý do cố định**. Chỉ backend và Edge, **không giao diện** (phần 1 — ô "Giảng viên giảng dạy" trên biểu mẫu Owner — là việc giao diện của agent khác). Quyết định Owner 5/12: mọi lớp chờ Owner mở; người đề xuất là giảng viên, không đổi lúc mở; sau khi mở giảng viên chỉ sửa buổi học theo luật 24 giờ (LC0, không đổi); tối đa 10 đề xuất đang chờ và 20 lần ghi mỗi 24 giờ mỗi giảng viên; mã từ chối `schedule_conflict`, `course_not_ready`, `capacity`, `pricing_pending`, `other`; ghi chú của giảng viên chỉ Owner thấy.

## 2. Tiêu chí xong
- Một migration **NHÁP CỤC BỘ** `supabase/migrations/20261211000200_lc2_teacher_proposals.sql` (đầu tệp ghi LOCAL DRAFT, chưa áp), chỉ thêm: bảng `private.mcy_live_cohort_proposals`, cột cờ `teacher_proposals_enabled` (mặc định `false`) trong `private.mcy_live_settings`, hàm phụ private, 5 RPC `public`. Không sửa đối tượng nào của LC0; có chặn lệch (md5 thân hàm LC0 mà migration dựa vào).
- Diễn tập PGlite `tests/lc2-teacher-proposals-rehearsal.cjs` xanh: luồng chính, mọi vai (Owner, giảng viên, giảng viên khác, học viên, người không có tài khoản), vai đã hết hạn, hạn mức 10/20, lặp lại cùng yêu cầu (idempotent), khóa của người khác bị từ chối, quyền/RLS/`search_path`, `TRUNCATE` và `PUBLIC`, chặn lệch.
- Edge: tệp mới `supabase/functions/_shared/liveProposals.ts` + `liveProposalsContract.ts` (kiểm đầu vào chặt, mã lỗi ổn định); đăng ký bằng ít dòng nhất trong `ownerControlPlane.ts` và `teacherCollaboration.ts`. Test handler với rpc giả `tests/live-proposals-handler.test.mjs` nằm trong danh sách `unit`.
- `npm run check:quick`, `npm test`, diễn tập, `npm run check:ios15` xanh.

## 3. Phạm vi sửa
- Backend: `supabase/migrations/20261211000200_lc2_teacher_proposals.sql` (mới), `supabase/functions/_shared/liveProposals.ts`, `supabase/functions/_shared/liveProposalsContract.ts` (mới); `supabase/functions/_shared/ownerControlPlane.ts`, `supabase/functions/_shared/teacherCollaboration.ts` (chỉ thêm dòng đăng ký, không tái cấu trúc: agent khác đang thêm thao tác LC1a vào cùng tệp).
- Tests: `tests/lc2-teacher-proposals-rehearsal.cjs`, `tests/live-proposals-handler.test.mjs` (mới); `scripts/run-suite.mjs` (thêm test handler vào `unit`); `package.json` (thêm 2 lệnh `test:live-proposals`, `test:lc2-teacher-proposals-rehearsal`; ngoài vùng được giao nhưng bắt buộc để đăng ký test — ghi trong báo cáo).
- Kế hoạch: tệp này; dòng Progress của kế hoạch LC2 cha.
- Mức rủi ro cao nhất: **R3** theo [review matrix](../../.claude/skills/mcy-change-review/references/review-matrix.md), vì thêm bảng `private`, RPC `security definer`, quyền theo vai trò và đường tạo đợt học (cạnh đường cấp quyền học trả phí).
- Thiết kế (cổng [mcy-design-gate](../../.claude/skills/mcy-design-gate/SKILL.md)): miễn — chỉ backend/Edge, không có màn hình; giao diện sau này theo bảng vẽ `LC2-Tao-lop` Owner đã duyệt 5/12.
- Hiện trạng: commit `7fdd0b3` trên `main`; tệp đang dở của người khác: không (worktree riêng). Hành vi đang chạy phải giữ: toàn bộ LC0 đã áp trên mcy-staging (công tắc DB tắt), đường `live_*` hiện có trong hai Edge.

## 4. Cố ý không đụng
- Migration LC0 `20261203141401_entitlements_and_cohorts.sql` và mọi hàm của nó (đã áp): chỉ **gọi** `mcy_owner_live_cohort_save` và các hàm phụ `mcy_live_*`; không thay thân hàm nào. `mcy_owner_live_settings_set` không có tham số cho cờ mới nên thêm RPC riêng `mcy_owner_live_proposals_settings_set` thay vì sửa hàm cũ.
- `mcy_live_staff_read`: không đổi; giảng viên vẫn chỉ thấy học viên theo đồng ý `teacher_sharing` (quy tắc đồng ý của LC0). Đề xuất không chứa dữ liệu học viên nào.
- `mcy_owner_live_teacher_options` (danh sách giảng viên cho ô chọn của phần 1): không làm ở đây vì phần 1 là việc giao diện của agent khác; hỏi Owner/agent kia nếu cần.
- `src/`, runtime bảo vệ, `content/`: không đụng. Không áp, không deploy, không đặt env.
- Mở lớp **không** tạo buổi học và không lấy khóa `mcy.live-teacher` (không có buổi nào được ghi); giảng viên thêm buổi bằng `mcy_live_session_save` như LC0.

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| `private.mcy_live_settings` | Thêm cột `teacher_proposals_enabled boolean not null default false` | Hàm LC0 đọc `select *` vẫn chạy; `revision` dùng chung | Diễn tập chạy lại `live_settings_set` và `live_staff_read` sau migration |
| `public.mcy_owner_live_cohort_save` (LC0) | Được gọi khi Owner mở đề xuất | Kiểm `teacher_not_active`, ràng buộc PT, nhật ký `live.cohort_create` giữ nguyên | md5 thân hàm bị chặn lệch; diễn tập mở lớp |
| Bảng mới `private.mcy_live_cohort_proposals` | Thêm | Giảng viên (của mình), Owner | RLS bật, thu hồi mọi quyền, trigger bảo vệ lịch sử, chặn TRUNCATE |
| `private.audit_events` | Thêm hành động `live.cohort_propose`, `live.cohort_proposal_update`, `live.cohort_proposal_withdraw`, `live.cohort_proposal_open`, `live.cohort_proposal_decline`, `live.proposals_settings_update` | `mcy_owner_live_audit_read` hiện các dòng `live.%` | Metadata chỉ mã và cờ |
| Edge `owner-control-plane`, `teacher-collaboration` | Thêm thao tác `live_proposal_*` sau thao tác `live_*` | Thao tác cũ không đổi | Test handler cũ và mới |
| `auth.users` xóa | Đề xuất `on delete cascade`; đợt đã mở vẫn `restrict` (LC0) | LC3 sẽ xử lý | Diễn tập xóa giảng viên chỉ có đề xuất |

Xét: giao diện (không có), dữ liệu/API/schema (bảng, cột, RPC mới), danh tính/vai trò/đồng ý (giảng viên tự ghi; học viên không lộ), nội dung (chỉ đọc trạng thái duyệt khóa), web/native/runtime bảo vệ (không đụng), cấu hình (env Edge mới `MCY_LIVE_TEACHER_PROPOSALS_ENABLED`, mặc định tắt), iOS 15 (không có mã client), quy trình (áp/deploy cần Owner yêu cầu riêng).

## 6. Bảo mật
- Bảng mới trong `private`: RLS bật, không chính sách, thu hồi mọi quyền của `public`, `anon`, `authenticated`, `service_role`; hàm phụ private thu hồi khỏi mọi vai; RPC `security definer`, `search_path = ''`, đối tượng ghi đủ schema, EXECUTE chỉ `service_role`. Kiểm quyền hiệu lực kể cả `TRUNCATE` và `PUBLIC`.
- Danh tính lấy từ JWT đã xác minh (Edge), kiểm lại trong SQL bằng `private.mcy_live_actor`: giảng viên = vai `teacher` còn hạn + hồ sơ đang hoạt động; Owner không đề xuất (`teacher_required`); tài khoản bị cấm/xóa mềm → `account_blocked`. Không có tham số giảng viên: `teacher_id := p_actor`.
- Khóa: `course_group` của chính giảng viên (`course_not_owned`, không lộ khóa của người khác có tồn tại hay không) và có bản Owner duyệt đang hiện (`course_not_reviewed`); kiểm lại khi mở.
- Đầu vào không tin cậy: tiêu đề 1–120 ký tự, ghi chú ≤ 300; bỏ ký tự điều khiển và ký tự vô hình (C0/C1, zero-width, bidi, BOM) ở cả Edge và SQL; ghi chú chỉ nằm trên dòng đề xuất, chỉ RPC đọc của Owner trả về, không vào nhật ký, giảng viên chỉ thấy cờ `has_note`.
- Khóa và mã lỗi: khóa idempotency → `mcy.live-quota:<actor>` → dòng đề xuất `for update` → (LC0 bên trong) dòng đợt học. Xung đột `PT409` (`stale_revision`, `proposal_closed`, `idempotency_key_reused`), hạn mức `PT429 proposal_limit_reached`, không bao giờ `40001`/`40P01`.
- Không bí mật, không khóa dịch vụ trong mã, tài liệu, commit.

## 7. Hoàn tác
- Tắt: env `MCY_LIVE_TEACHER_PROPOSALS_ENABLED` (mặc định tắt) chặn mọi thao tác đề xuất ở Edge; cờ DB `teacher_proposals_enabled` (mặc định false) và công tắc LC0 `enabled` chặn giảng viên trong SQL.
- Quay về: chưa áp nên chỉ cần bỏ tệp nháp; sau khi áp thì gỡ bằng một migration tiến (drop RPC, bảng, cột) do Owner yêu cầu. Đợt đã mở từ đề xuất là đợt LC0 bình thường.

## 8. Các bước
| Bước | Nội dung | Ai làm (agent/mca) | Cỡ |
|---|---|---|---|
| 1 | Kế hoạch này + `check:plan` | agent (Claude) | S |
| 2 | Migration nháp + diễn tập PGlite | agent | M |
| 3 | Edge `liveProposals.ts` + contract + đăng ký + test handler | agent | M |
| 4 | Cổng: `check:quick`, `npm test`, diễn tập, `check:ios15`; commit trên nhánh | agent | S |
| 5 | QC độc lập R3 | agent khác | M |
| 6 | Merge `main`, áp staging, deploy Edge, đặt env, bật cờ: **mỗi việc cần Owner yêu cầu riêng** | Owner + agent | S |

## 9. Cách thử
1. Chưa có màn hình nên Owner chưa tự bấm thử được; bằng chứng là diễn tập PGlite và test handler (chạy lệnh ở mục 10).
2. Sau khi Owner cho áp và có giao diện: giảng viên thử gửi đề xuất, Owner mở hoặc từ chối, giảng viên thấy trạng thái.

## 10. Lệnh kiểm
- `npm run check:quick`
- `npm run check:plan plans/active/2026-12-11-lc2-proposals-backend.md`
- `MCY_PGLITE_MODULE_PATH=<thư mục pglite> npm run test:lc2-teacher-proposals-rehearsal`
- `npm run test:live-proposals`, `npm test`
- `npm run check:ios15`

## 11. Rủi ro còn lại
- PGlite một kết nối: không chứng minh được hành vi đồng thời (hai giảng viên/hai lần gửi cùng lúc); thứ tự khóa theo LC0.
- md5 chặn lệch lấy từ chuỗi PGlite; trước khi áp phải đọc lại md5 trên staging (skill `mcy-supabase-rollout`).
- Ghi chú tự do có thể chứa thông tin học viên dù đã nhắc; giảm bằng giới hạn, lọc ký tự và chỉ Owner đọc.
- Giảng viên bị xóa tài khoản: đề xuất tự mất; đợt đã mở vẫn chặn xóa (LC3, chưa làm).
- Thật trên staging, quyền hiệu lực trên máy chủ, iPhone/iOS 15: CHƯA CHẠY.

## 12. Cần duyệt
- Áp migration lên mcy-staging, deploy Edge `owner-control-plane` và `teacher-collaboration`, đặt env `MCY_LIVE_TEACHER_PROPOSALS_ENABLED`, bật cờ DB, push `main`: mỗi việc cần Owner yêu cầu riêng.
- Hạn mức 10/20 đang là hằng số trong SQL (không chỉnh được trên màn); rút đề xuất không bị hạn mức chặn và không tính vào 20 lần ghi. Owner muốn khác thì báo.

## Progress
- [x] Đọc LC0, kế hoạch LC2, mẫu diễn tập; lập kế hoạch (10/12)
- [x] Migration nháp + diễn tập PGlite 15/15 PASS (commit `12970d4`, sửa quy tắc lọc chữ ở `89ad3cb`)
- [x] Edge + test handler 9/9 PASS + đăng ký (commit `89ad3cb`)
- [x] Cổng kiểm + commit (10/12; kết quả từng lệnh trong báo cáo bàn giao)
- [ ] QC độc lập R3
