<!-- plan-template v1 -->
# Kế hoạch — LC2 · Giảng viên tạo lớp trực tuyến / lớp PT, Owner gắn giảng viên

Trạng thái: chờ duyệt (lập 03/12/2026, chưa sửa code). Lập **trước khi sửa code**; đây cũng là phiếu tiếp nhận (intake) theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md). Kiểm bằng `npm run check:plan plans/active/2026-12-05-lc2-teacher-created-classes.md`. Khi xong, cập nhật `PLAN.md`.

## 1. Mục tiêu
Owner yêu cầu ngày 03/12/2026 (trả lời câu 1 của [kế hoạch LC0](../done/2026-12-04-lc0-backend.md)): *"Phần tạo lớp online và lớp PT có thể cho phép giảng viên tạo; nếu Owner tạo thì trong thông tin cũng gắn thêm mục gắn giảng viên sẽ giảng dạy trong khóa đó; nếu giảng viên tạo khóa thì mặc định thông tin giảng viên của khóa là giảng viên."*

Hiện nay (LC0, migration `20261203141401_entitlements_and_cohorts.sql` đã áp lên mcy-staging ngày 03/12, công tắc DB đang tắt) chỉ Owner tạo được đợt học (`public.mcy_owner_live_cohort_save`, có tham số `p_teacher_id` nhưng màn Owner chưa có ô chọn giảng viên). Kế hoạch này thêm hai việc:

1. **Owner tạo lớp:** biểu mẫu có ô bắt buộc "Giảng viên giảng dạy", chỉ liệt kê giảng viên đang hoạt động (đúng điều kiện `private.mcy_live_is_teacher`: email đã xác nhận, vai trò `teacher` toàn cục còn hiệu lực, `public.teachers.active`).
2. **Giảng viên tạo lớp:** giảng viên lập một **đề xuất lớp** (lớp nhóm hoặc PT 1 kèm 1) cho khóa trực tuyến **của chính mình đã được duyệt**. Giảng viên của lớp mặc định là chính người tạo và không đổi được sang người khác. Đề xuất chưa hiện với học viên; Owner xem, đặt các điều khoản chỉ Owner được đặt (số buổi trả phí, hạn tự động, cấp quyền học) rồi **mở lớp**, hoặc từ chối bằng mã lý do.

Người dùng: Owner (duyệt, cấp quyền, nhận báo cáo), giảng viên (đề xuất và vận hành buổi học của mình). Học viên chỉ thấy lớp sau khi Owner mở và cấp quyền, như LC0.

## 2. Tiêu chí xong
- Biểu mẫu Owner tạo đợt học có ô "Giảng viên giảng dạy" (bắt buộc), danh sách chỉ gồm giảng viên đang hoạt động; chọn một người đã ngừng hoạt động (dữ liệu cũ trên màn) thì máy chủ trả `teacher_not_active` và màn hiện lời nhắc dễ hiểu.
- Giảng viên đang hoạt động, khi cả hai công tắc LC0 và công tắc đề xuất đều bật, tạo được đề xuất lớp nhóm hoặc PT cho khóa trực tuyến của mình (khóa có bản đã duyệt và đang hiện); không chọn được khóa của giảng viên khác, không có ô chọn giảng viên, không có ô số buổi trả phí, hạn tự động hay cấp quyền học.
- Owner thấy danh sách đề xuất "Chờ Owner mở", mở được (nhập số buổi trả phí cho PT, hạn tự động, sĩ số) → một đợt học mới với `teacher_id` = người đề xuất; hoặc từ chối bằng mã lý do cố định. Giảng viên thấy trạng thái đề xuất của mình (chờ, đã mở, bị từ chối kèm mã lý do, đã rút).
- Mọi thao tác ghi nhật ký `private.audit_events` chỉ bằng mã và cờ (không chép tiêu đề, ghi chú hay tên học viên).
- Giới hạn: tối đa 10 đề xuất đang chờ mỗi giảng viên và 20 lần ghi đề xuất mỗi 24 giờ (đề xuất, chờ Owner chốt số); vượt thì trả `PT429 proposal_limit_reached`.
- Diễn tập PGlite của migration nháp, test handler Edge, test Playwright (dữ liệu giả) và `npm run test:unit`, `npm run check:ios15` chạy xanh. Owner xác nhận bảng vẽ `LC2-Tao-lop` trước khi viết giao diện.

## 3. Phạm vi sửa
- Backend (vùng Backend của AGENTS.md): **một migration mới** `supabase/migrations/<ngày>_live_cohort_proposals.sql` (bản nháp, **CHƯA áp**, sẽ đổi tên theo số phiên bản trên máy chủ khi Owner cho áp). Edge: `supabase/functions/_shared/liveClasses.ts` (thao tác mới, ánh xạ mã lỗi mới), `supabase/functions/_shared/ownerControlPlane.ts` chỉ nếu cần nối thêm công tắc.
- Staff (vùng Staff): màn "Lớp trực tuyến" của Owner trong `src/staff/` (ô chọn giảng viên, tab "Đề xuất từ giảng viên", hộp mở/từ chối) và màn "Đợt học của tôi" của giảng viên (nút "Đề xuất lớp", danh sách đề xuất). Không đụng ứng dụng học viên.
- Client ↔ backend: `src/backend/` (hàm gọi thao tác mới), có thể `src/compat` nếu cần bao lệnh cũ cho iOS 15.
- Tests: `tests/live-cohort-proposals-migration.test.mjs` (PGlite), `tests/live-classes-edge.test.mjs` (bổ sung), một spec Playwright staff với dữ liệu giả; đăng ký test mới trong `scripts/run-suite.mjs`.
- Mức rủi ro cao nhất: **R3** theo [review matrix](../../.claude/skills/mcy-change-review/references/review-matrix.md), vì thêm bảng `private`, RPC `security definer`, quyền theo vai trò (giảng viên tự ghi dữ liệu vận hành) và đường cấp quyền học trả phí nằm ngay cạnh.
- Thiết kế (cổng [mcy-design-gate](../../.claude/skills/mcy-design-gate/SKILL.md)): chưa có bản được duyệt. Đã vẽ nháp `LC2-Tao-lop` và `LC2-Danh-gia` (trang "lop-truc-tuyen" của bảng vẽ MCY, hàng y = 7000), **chờ Owner duyệt**; chữ trên bảng vẽ đều là chữ nháp.
- Hiện trạng: commit `c1b04fb` trên `main`; tệp đang dở của người khác: có (`plans/active/2026-12-04-chut-l1-upgrade.md` sửa dở, `tmp/`), kế hoạch này không đụng. Hành vi đang chạy phải giữ: toàn bộ đường LC0 đã áp (tạo/sửa đợt của Owner, buổi học, cấp quyền học, link phòng học, `mcy_my_entitlements`), cả hai công tắc LC0 đang tắt.

## 4. Cố ý không đụng
- **Bảng `private.mcy_live_cohorts` và các hàm đã áp** (`mcy_owner_live_cohort_save`, `mcy_owner_entitlement_grant`, `mcy_live_overlap`, `mcy_live_meeting_link`, `mcy_my_entitlements`, trigger `mcy_live_cohorts_guard`): giữ nguyên. Đề xuất nằm ở bảng riêng nên không cần thêm trạng thái "proposed" vào ràng buộc `status in ('open','active','finished','cancelled')`, không phải thay hàm cấp quyền (hàm này chỉ chặn `finished`/`cancelled`, nên một trạng thái nháp trong bảng đợt học sẽ lọt qua; xem phương án B ở mục 12).
- **Ràng buộc PT:** `kind = 'pt_1_1'` bắt buộc có `paid_sessions` và `paid_sessions * 7 <= auto_max_days`. Hai số này do Owner đặt khi mở, giảng viên không nhập.
- **Cấp quyền học, thu tiền, hoàn tiền:** vẫn chỉ Owner, theo LC0 (`mcy_owner_entitlement_grant`). Không có thanh toán trong app (ngoài phạm vi 1.0).
- **Luồng xóa tài khoản giảng viên còn đợt học** (câu trả lời số 7 của Owner ngày 03/12: yêu cầu xóa được Owner duyệt thay cho khóa FK): việc riêng, chưa làm; ở đây chỉ ghi ảnh hưởng.
- **Giới thiệu khóa trực tuyến:** vẫn qua luồng duyệt nội dung hiện có (phiên bản bất biến, Owner tuyên bố từng phiên bản). Đề xuất lớp không sửa nội dung khóa.
- **Ứng dụng học viên, `src/Prototype.tsx`, runtime bảo vệ:** không đụng.
- **Email, link phòng học tự động, tệp .ics:** LC1, không thuộc kế hoạch này.

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| `public.mcy_owner_live_cohort_save` (đã áp) | Không đổi; màn Owner gửi `teacherId` từ ô chọn mới | Owner tạo/sửa đợt; `teacher_not_active`, `teacher_enrolled_in_cohort`, `session_overlap` (đổi giảng viên trùng giờ) giữ nguyên | Hàm đã kiểm `mcy_live_is_teacher(p_teacher_id)` khi tạo và khi đổi giảng viên |
| Bảng mới `private.mcy_live_cohort_proposals` | Thêm | Giảng viên (ghi của mình), Owner (đọc, mở, từ chối) | Bảng riêng, không thay cột hay ràng buộc của bảng đợt học |
| RPC mới `mcy_teacher_live_proposal_save`, `mcy_teacher_live_proposal_withdraw`, `mcy_owner_live_proposal_decide`, `mcy_live_proposals_read`, `mcy_owner_live_teacher_options` | Thêm | Chỉ `service_role` gọi qua Edge; danh tính kiểm lại bên trong | Theo mẫu `security definer`, `search_path = ''` của LC0 |
| `mcy_owner_live_proposal_decide` → chèn vào `mcy_live_cohorts` | Ghi đợt học mới | Đợt mới đi qua trigger guard và ràng buộc PT y như khi Owner tạo | Mở = Owner tạo đợt với `teacher_id` = người đề xuất; `created_by` = Owner. Mở **không** tự tạo buổi: giảng viên thêm buổi bằng `mcy_live_session_save` (kiểm `session_overlap`, luật 24 giờ); màn Owner chỉ nhắc nếu lịch dự kiến trùng |
| `mcy_live_staff_read` (đã áp) | Không đổi; đọc đề xuất dùng RPC riêng | Giảng viên chỉ thấy đợt có `teacher_id = actor` | Giữ giới hạn 200 dòng và trả `{enabled:false}` khi công tắc tắt |
| Edge `liveClasses.ts` | Thêm 5 thao tác, thêm mã lỗi `proposal_not_found`, `proposal_closed`, `proposal_limit_reached`, `course_not_owned`, `course_not_reviewed`, `teacher_proposals_disabled` | Owner và giảng viên trên workspace | Khóa ngoài lạ bị từ chối; mã SQL không lộ ra ngoài |
| `public.teachers.active`, vai trò `teacher` | Đọc | Giảng viên bị ngừng hoạt động thành "learner" trong `mcy_live_actor` → mất quyền đề xuất và quản lý buổi | Hàm `mcy_live_is_teacher` đã áp |
| `auth.users` xóa | FK `teacher_id` của đề xuất `on delete cascade`; của đợt học vẫn `on delete restrict` | Đề xuất của người bị xóa tự mất; đợt đã mở vẫn chặn xóa (QC G-5) | Câu trả lời 7 của Owner: luồng yêu cầu xóa sẽ thay khóa FK, chưa làm |
| Màn staff `src/staff/` | Ô chọn giảng viên, tab đề xuất, hộp mở/từ chối, màn đề xuất của giảng viên | Owner, giảng viên (máy tính, máy tính bảng) | Bảng vẽ `LC2-Tao-lop` chờ duyệt |
| iOS 15 (INC-001) | Mã staff mới | Staff chạy trên trình duyệt máy tính; vẫn chạy cổng `check:ios15` vì chung bundle | Không dùng `.at()`, `structuredClone`, `AbortSignal.timeout`… (dùng `src/compat`) |

Xét: giao diện/điều hướng/ngôn ngữ/trợ năng (màn staff mới, chữ nháp tiếng Việt, chạm ≥ 44 px), lưu trữ/dữ liệu/API/schema (bảng và RPC mới), danh tính/vai trò/đồng ý (giảng viên tự ghi; tên học viên vẫn theo `teacher_sharing`), nội dung/media/AI (không có AI; nội dung khóa không đổi), web/native/runtime bảo vệ (không đụng), build/cấu hình (biến môi trường Edge mới `MCY_LIVE_TEACHER_PROPOSALS_ENABLED`), iOS 15 (cổng chạy trước push), quy trình (áp migration và deploy cần Owner yêu cầu riêng).

## 6. Bảo mật
- **Bảng mới trong `private`:** bật RLS, thu hồi mọi quyền của `anon`, `authenticated`, `PUBLIC` và cả `service_role` trên bảng; chỉ đọc/ghi qua RPC `security definer` với `search_path = ''`, EXECUTE chỉ cho `service_role`. Kiểm quyền hiệu lực sau khi áp (kể cả `TRUNCATE`, `PUBLIC`), không chỉ chính sách.
- **Danh tính kiểm lại bên trong:** Edge chỉ chuyển `p_actor` lấy từ JWT đã xác minh. `mcy_teacher_live_proposal_save` không có tham số giảng viên: `teacher_id := p_actor`; yêu cầu `private.mcy_live_actor(p_actor) = 'teacher'` (tài khoản bị cấm hoặc xóa mềm → `account_blocked`), công tắc DB `private.mcy_live_settings.enabled` và cờ mới `teacher_proposals_enabled` cùng bật.
- **Khóa của chính mình, đã duyệt:** `course_item_id` phải là `course_group` có `author_kind = 'teacher'` và `author_id = p_actor`, có phiên bản được Owner duyệt và đang hiện trong ảnh chụp công khai (`course_not_owned` / `course_not_reviewed`). Owner khi mở đề xuất được kiểm lại cùng điều kiện (khóa có thể đã bị ẩn trong lúc chờ).
- **Điều khoản chỉ Owner:** `paid_sessions`, `auto_max_days`, trạng thái đợt học, cấp/thu hồi quyền học, đổi giảng viên của đợt đã mở. Giảng viên chỉ gửi mong muốn (số buổi dự kiến, sĩ số mong muốn, buổi đầu dự kiến, thời lượng).
- **Thứ tự khóa (giống LC0):** khóa idempotency (nếu có) → `mcy.live-quota:<actor>` → dòng đề xuất (`for update`) → `mcy.live-teacher:<teacher>` khi mở → dòng đợt học. Xung đột nghiệp vụ dùng `PT409` (`stale_revision`, `proposal_closed`), không bao giờ `40001`/`40P01` (INC-002). Hạn mức dùng `PT429 proposal_limit_reached`.
- **Đầu vào không tin cậy:** tiêu đề 1–120 ký tự, ghi chú cho Owner ≤ 300 ký tự, không ký tự NUL; ghi chú chỉ nằm trên dòng đề xuất, **không** chép vào nhật ký; màn có gợi ý "Không ghi tên hay thông tin của học viên" (cùng lý do QC G-6 với `status_reason`). Edge từ chối khóa lạ trước khi gọi RPC.
- **Nhật ký chỉ mã:** `live.cohort_propose`, `live.cohort_proposal_update`, `live.cohort_proposal_withdraw`, `live.cohort_proposal_open`, `live.cohort_proposal_decline`; metadata chỉ gồm `kind`, mã lý do, cờ `has_note`, id đợt học đã tạo.
- **Danh sách giảng viên cho ô chọn:** RPC `mcy_owner_live_teacher_options` chỉ Owner gọi được, trả `teacher_id` và tên công khai (`public.teachers.public_name`), không email. Có thể dùng lại `teacher_roster` hiện có (email đã che) nếu Owner muốn thấy thêm số lớp đang dạy.
- Không có bí mật, khóa dịch vụ hay token trong mã, tài liệu, bảng vẽ. Không `supabase db push`; áp theo skill `mcy-supabase-rollout` khi Owner yêu cầu.

## 7. Hoàn tác
- **Tắt nhanh:** biến môi trường Edge `MCY_LIVE_TEACHER_PROPOSALS_ENABLED` (mặc định tắt) chặn mọi thao tác đề xuất; cờ DB `teacher_proposals_enabled` trong `private.mcy_live_settings` (mặc định false, Owner bật bằng `live_settings_set`) chặn lần nữa bên trong SQL. Tắt công tắc LC0 hiện có (`enabled`) thì chặn cả lớp trực tuyến.
- **Quay về:** đề xuất đang chờ không ảnh hưởng học viên; tắt công tắc là đủ. Đợt đã mở từ đề xuất là đợt bình thường, Owner hủy bằng `mcy_owner_live_cohort_save` (`cancelled`) như LC0.
- **Gỡ schema:** chỉ khi Owner yêu cầu, bằng một migration tiến (drop RPC rồi drop bảng), không sửa migration đã áp. Giới hạn: cột `proposal_id` không được thêm vào bảng đợt học (liên kết nằm một chiều ở bảng đề xuất), nên gỡ bảng đề xuất không đụng đợt đã mở.

## 8. Các bước
| Bước | Nội dung | Ai làm (agent/mca) | Cỡ |
|---|---|---|---|
| 1 | Owner duyệt bảng vẽ `LC2-Tao-lop` + `LC2-Danh-gia` và trả lời mục 12 | Owner | S |
| 2 | Viết migration nháp: bảng `private.mcy_live_cohort_proposals`, cờ `teacher_proposals_enabled` thêm vào `private.mcy_live_settings` (cột mới có mặc định false), 5 RPC, thu hồi quyền; **không** đổi đối tượng đã áp | agent (Claude) | M |
| 3 | Diễn tập PGlite: tạo, sửa, rút, mở, từ chối; khóa người khác; khóa chưa duyệt; hạn mức; xung đột revision; giảng viên bị ngừng hoạt động giữa chừng; quyền hiệu lực | agent | M |
| 4 | Edge: 5 thao tác trong `liveClasses.ts`, công tắc env mới, ánh xạ mã lỗi; test handler | agent | S |
| 5 | Staff UI theo bảng vẽ đã duyệt: ô chọn giảng viên trên biểu mẫu Owner, tab đề xuất, hộp mở/từ chối; màn đề xuất của giảng viên; trạng thái lỗi và giới hạn | agent | M |
| 6 | Playwright staff với dữ liệu giả (`https://mcy-playwright.invalid`), `npm run test:unit`, `npm run check:ios15` | agent | S |
| 7 | QC độc lập R3 (hai vòng như LC0) | agent khác / mca | M |
| 8 | Merge `--no-ff` vào `main` cục bộ; áp migration lên mcy-staging, deploy Edge, đặt env: **mỗi việc cần Owner yêu cầu riêng** (skill `mcy-supabase-rollout`) | agent + Owner | S |

## 9. Cách thử
1. Trên staging, Owner bật lớp trực tuyến và bật "Cho giảng viên đề xuất lớp" trong cài đặt Lớp trực tuyến.
2. Owner mở "Tạo đợt học": ô "Giảng viên giảng dạy" chỉ có các giảng viên đang hoạt động; chọn một người, lưu; đợt mới hiện tên giảng viên đó.
3. Đăng nhập tài khoản giảng viên thử: vào "Đợt học của tôi" → "Đề xuất lớp"; chỉ thấy khóa trực tuyến của mình đã duyệt; không thấy ô giảng viên, ô số buổi trả phí hay hạn dùng; gửi đề xuất; trạng thái "Chờ Owner mở".
4. Owner vào tab "Đề xuất từ giảng viên", mở đề xuất (nhập số buổi trả phí nếu là PT); giảng viên thấy đợt mới trong danh sách của mình và thêm được buổi học (luật báo trước 24 giờ vẫn áp dụng).
5. Thử từ chối một đề xuất khác bằng lý do "Trùng lịch": giảng viên thấy "Owner chưa mở · Trùng lịch".
6. Owner ngừng hoạt động giảng viên thử: giảng viên mất quyền vào màn; trên màn Owner, đợt của người đó có cảnh báo "Giảng viên đã ngừng hoạt động, cần đổi người dạy".

## 10. Lệnh kiểm
- `npm run check:quick`
- `npm run check:plan plans/active/2026-12-05-lc2-teacher-created-classes.md`
- `node --test tests/live-cohort-proposals-migration.test.mjs` (PGlite, sau khi viết) và `npm run test:unit`
- `node --test tests/live-classes-edge.test.mjs` (handler Edge)
- `npm run test:runtime -- tests/staff-live-proposals.spec.ts` (Windows: `MCY_PLAYWRIGHT_CHANNEL=msedge`, `--timeout=90000`)
- `npm run check:ios15` trước bất kỳ push nào
- Sau khi áp (khi Owner yêu cầu): đọc lại quyền hiệu lực trên staging và so md5 thân hàm, ghi biên nhận vào `docs/status/receipts/`

## 11. Rủi ro còn lại
- Thực hiện chưa bắt đầu; mọi điều ở đây là thiết kế, chưa có bằng chứng chạy (CHƯA CHẠY).
- Đợt học vẫn khóa xóa tài khoản giảng viên (`on delete restrict`, QC G-5) cho tới khi có luồng yêu cầu xóa do Owner duyệt (câu trả lời 7 ngày 03/12; kế hoạch riêng: [LC3](2026-12-05-lc3-teacher-deletion-request.md), chưa làm).
- Giảng viên bị ngừng hoạt động: đợt của họ vẫn tồn tại và học viên vẫn thấy lịch; Owner phải tự đổi người dạy. Kế hoạch chỉ thêm cảnh báo, không tự chuyển.
- Đổi giảng viên khi đợt đã có học viên đã ghi danh với giảng viên cũ: giữ quy tắc LC0 (`teacher_enrolled_in_cohort` chặn người mới nếu họ đang là học viên của đợt; `session_overlap` chặn trùng giờ). Học viên chưa được báo tự động việc đổi người dạy (email là LC1).
- Ghi chú tự do cho Owner có thể chứa thông tin học viên dù đã nhắc; giảm bằng gợi ý trên màn và không chép vào nhật ký.
- Thật trên iPhone/iOS 15: CHƯA CHẠY (màn staff dùng trên máy tính, nhưng chung bundle).

## 12. Cần duyệt
- **Q1 — Lớp nhóm do giảng viên tạo có cần Owner mở không?** Đề xuất mặc định: **có, mọi lớp (nhóm và PT) đều chờ Owner mở** (vì học viên trả tiền qua Owner và Owner cấp quyền học). Phương án khác: lớp nhóm miễn phí do giảng viên mở thẳng; khi đó cần thêm trạng thái nháp ngay trong bảng đợt học (phương án B: đổi ràng buộc `status`, thay `mcy_owner_entitlement_grant` và `mcy_live_overlap`), rủi ro R3 lớn hơn.
- **Q2 — Owner có tự đứng lớp không?** Đề xuất: Owner chỉ xuất hiện trong ô chọn nếu có hồ sơ giảng viên đang hoạt động (đúng luật `mcy_live_is_teacher`); không làm ngoại lệ.
- **Q3 — Khi mở đề xuất, Owner có được đổi người dạy không?** Đề xuất: **không ở bước mở** (mở luôn gán người đề xuất, đúng ý "mặc định là giảng viên"); muốn đổi thì sửa đợt sau khi mở bằng màn Owner hiện có.
- **Q4 — Giảng viên được sửa gì sau khi đợt đã mở?** Đề xuất: chỉ buổi học (thêm, dời, hủy theo luật 24 giờ) như LC0; tiêu đề, hình thức, sĩ số, số buổi trả phí, hạn dùng là của Owner.
- **Q5 — Hạn mức đề xuất.** Đề xuất: tối đa 10 đề xuất đang chờ mỗi giảng viên, 20 lần ghi mỗi 24 giờ.
- **Q6 — Mã lý do từ chối.** Đề xuất danh sách cố định: `schedule_conflict` (trùng lịch), `course_not_ready` (khóa chưa sẵn sàng), `capacity` (chưa đủ chỗ hoặc học viên), `pricing_pending` (chưa chốt giá/gói), `other` (khác). Không có ô chữ tự do.
- **Q7 — Ai thấy ghi chú của giảng viên?** Đề xuất: chỉ Owner; có thể bỏ hẳn ô ghi chú nếu Owner muốn giảm rủi ro dữ liệu.
- **Thao tác ra ngoài (mỗi việc cần Owner yêu cầu riêng):** áp migration lên mcy-staging, deploy Edge `owner-control-plane`, đặt env `MCY_LIVE_TEACHER_PROPOSALS_ENABLED`, bật cờ DB, push `main`.

### Owner trả lời mục 12 (5/12, chat)
"Tất cả theo phương án đề xuất": Q1–Q7 lấy đúng đề xuất mặc định (mọi lớp, nhóm và PT, đều chờ Owner mở; Owner chỉ đứng lớp khi có hồ sơ giảng viên hoạt động; mở luôn gán người đề xuất; sau khi mở giảng viên chỉ sửa buổi học theo luật 24 giờ; tối đa 10 đề xuất chờ và 20 lần ghi mỗi 24 giờ mỗi giảng viên; mã lý do từ chối cố định; ghi chú giảng viên chỉ Owner thấy). Vẫn chờ: thao tác ra ngoài (áp migration, deploy Edge, đặt env, bật cờ, push) cần Owner yêu cầu riêng.

## Progress
- [x] Đọc LC0 (migration đã áp, Edge, bảng vẽ LC0), lập kế hoạch và bảng vẽ nháp (03/12/2026)
- [x] Owner duyệt bảng vẽ `LC2-Tao-lop` và trả lời Q1–Q7 (5/12: theo đề xuất)
- [x] Migration nháp + diễn tập PGlite (phần 2, kế hoạch con `2026-12-11-lc2-proposals-backend.md`; nhánh `worktree-agent-af92331c45a83ab5b`, chưa merge, chưa áp)
- [x] Edge + test handler (phần 2, cùng nhánh; chưa deploy, env tắt)
- [x] Staff UI + Playwright (12/12, kế hoạch con `2026-12-12-lc2-ui.md`, nhánh `worktree-agent-aa907767b12c993f8`, chưa gộp; chữ NHÁP chờ Owner)
- [ ] QC độc lập R3
- [ ] Áp staging / deploy (khi Owner yêu cầu)
