<!-- plan-template v1 -->
# Kế hoạch — LC3: giảng viên đang có lớp muốn xóa tài khoản (ẩn, gửi yêu cầu, Owner duyệt)

Trạng thái: chờ duyệt (bản nháp 05/12, agent thiết kế lập; chưa sửa code, chưa có migration, chưa vẽ lên canvas chung). Lập **trước khi sửa code**; đây cũng là phiếu tiếp nhận (intake) theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md). Kiểm bằng `npm run check:plan plans/active/2026-12-05-lc3-teacher-deletion-request.md`. Khi xong, cập nhật `PLAN.md` (agent điều phối làm, không phải agent lập kế hoạch này).

## 1. Mục tiêu
Cho một giảng viên (kể cả người đang dạy lớp trực tuyến LC0) một lối rõ ràng để rời MCY mà không làm hỏng lớp của học viên: (a) tự **ẩn** khóa học, bài và đợt học của mình; (b) **gửi yêu cầu xóa tài khoản**; (c) Owner thấy yêu cầu trong Không gian làm việc với **danh sách việc còn vướng đếm trực tiếp**, xử lý từng việc (chuyển đợt, đóng đợt có báo học viên, chuyển hoặc ẩn nội dung), rồi **tự tay phê duyệt**; (d) khi Owner phê duyệt, hệ thống xóa tài khoản qua một đường máy chủ có nhật ký, làm lại được nếu đứt giữa chừng.

Quyết định mới nhất của Owner (3/12, mục 7, ghi ở [kế hoạch LC0 backend](2026-12-04-lc0-backend.md)): "Giảng viên đang có lớp muốn xóa tài khoản: học viên/tài khoản có thể chọn khóa và ẩn; muốn xóa thì gửi yêu cầu lên hệ thống, Owner duyệt yêu cầu xóa trong workspace; khi Owner phê duyệt thì hệ thống xóa." Quyết định này thay cho "chặn bằng khóa ngoại" ở QC G-5; trong lúc chờ làm, khóa ngoại vẫn chặn (đúng như đang chạy).

**Cách hiểu vế đầu (cần Owner xác nhận, câu Q1):** mặc định kế hoạch hiểu "chọn khóa và ẩn" là giảng viên **chọn khóa học / đợt học của mình và ẩn chúng** (không nhận học viên mới, không hiện ở Khám phá). Cách hiểu khác: "khóa" là **tạm khóa tài khoản giảng viên** (ngừng sửa, ẩn trang giảng viên, Owner mở lại được). Bảng mock vẽ cả hai, cách thứ hai đánh dấu "phương án B".

## 2. Tiêu chí xong
- Giảng viên vào "Tài khoản" trong Không gian làm việc, thấy: ẩn từng khóa/bài/đợt của mình; nút "Gửi yêu cầu xóa tài khoản"; sau khi gửi thấy trạng thái bằng lời thường, kể cả câu "đang chờ Owner xử lý 2 đợt học" để không tưởng là lỗi; rút yêu cầu được khi Owner chưa phê duyệt.
- Owner thấy hàng đợi "Yêu cầu xóa tài khoản" trong tab Giảng viên, mở một yêu cầu thấy danh sách vướng với số đếm lấy trực tiếp từ máy chủ (không lưu sẵn), mỗi dòng có hành động đi tới RPC đã có hoặc RPC mới trong kế hoạch này; nút "Phê duyệt và xóa" chỉ bật khi mọi mục chặn về 0 và Owner gõ đúng mã yêu cầu.
- Từ chối bắt buộc chọn mã lý do; giảng viên thấy mã lý do bằng lời thường và gửi lại được.
- Thực thi xóa chạy trong RPC `security definer` riêng, chỉ `service_role` gọi được, kiểm lại Owner và trạng thái yêu cầu bên trong; chạy lại sau khi đứt không làm hỏng dữ liệu và không xóa hai lần; nhật ký chỉ ghi mã (id), không email, không tên, không ghi chú tự do.
- Đợt học đã kết thúc/đã hủy không còn chặn việc xóa (khóa ngoại đổi sang `set null`, chỉ được phép khi có yêu cầu đang thực thi); đợt đang mở/đang học vẫn chặn (lưới an toàn giữ nguyên).
- Học viên đang học không mất quyền học, không mất lịch đã qua; đợt sau khi xóa giảng viên hiện "Giảng viên MCY" (chữ nháp) thay cho tên.
- `delete_my_account` của học viên giữ nguyên hành vi (diễn tập cũ `tests/account-deletion-rehearsal.cjs` vẫn PASS).
- Lệnh xanh: `npm run check:plan`, `npm run check:quick`, `npm run test:unit` (gồm diễn tập PGlite mới), Playwright cho hai màn nhân sự với dữ liệu giả; `npm run check:ios15` trước mọi push.

## 3. Phạm vi sửa
- Backend (bước 3–5): một migration mới `supabase/migrations/<ngày>_teacher_deletion_requests.sql` (nháp, **CHƯA áp**); handler Edge mới `supabase/functions/_shared/teacherDeletion.ts` nối vào `supabase/functions/_shared/ownerControlPlane.ts`.
- Nhân sự (bước 6–7): `src/staff/teacher.tsx` (mục "Tài khoản"), `src/staff/owner.tsx` (hàng đợi trong tab Giảng viên), tệp mới trong `src/staff/` cho hai màn; `src/backend/` thêm lời gọi Edge.
- Học viên (bước 8, cần Owner ký chữ): câu báo trong `src/screens/account/AccountDetailScreen.tsx` khi tài khoản nhân sự bấm xóa (hiện là "Tài khoản có vai trò quản trị hoặc giáo viên nên chỉ Owner xóa được. Hãy liên hệ Owner.") đổi sang chỉ lối gửi yêu cầu; `public/delete-account.html` thêm một đoạn cho giảng viên.
- Kiểm thử: `tests/teacher-deletion-rehearsal.cjs`, `tests/teacher-deletion-handler.test.mjs`, một spec Playwright nhân sự; thêm vào danh sách `unit` trong `scripts/run-suite.mjs`.
- Mức rủi ro cao nhất: R3 theo [review matrix](../../.claude/skills/mcy-change-review/references/review-matrix.md), vì đụng xóa tài khoản, vai trò, quyền học của học viên trả phí, khóa ngoại và trigger bảo vệ của bảng LC0 đã áp, nội dung đã duyệt và nhật ký.
- Thiết kế (cổng [mcy-design-gate](../../.claude/skills/mcy-design-gate/SKILL.md)): "chưa có, vẽ trước". Ba bảng nháp nằm ngoài canvas chung, chờ agent điều phối đưa lên trang "lop-truc-tuyen": `LC3-Giang-vien-yeu-cau-xoa`, `LC3-Owner-duyet-xoa`, `LC3-Danh-gia`. Chưa được Owner duyệt; không viết code giao diện trước khi duyệt.
- Hiện trạng: commit c1b04fb (main). Tệp đang dở của người khác: có (`plans/active/2026-12-04-chut-l1-upgrade.md` sửa dở, thư mục `tmp/` chưa theo dõi) — không đụng. Hành vi đang chạy phải giữ: học viên tự xóa qua `delete_my_account` (gõ chữ xác nhận, nhân sự bị từ chối 42501); khóa ngoại `mcy_live_cohorts.teacher_id ... on delete restrict` chặn xóa giảng viên có đợt; trigger `mcy_live_cohorts_guard`, `mcy_live_sessions_guard`, `mcy_entitlements_guard` (không xóa tay, đợt/buổi đã đóng không đổi); hàng dọn tệp `private.mcy_storage_cleanup`; ảnh chụp công khai chỉ ghi tên giảng viên khi `teachers.active`.

## 4. Cố ý không đụng
- `delete_my_account` (20261023171210): giữ nguyên chữ ký, quyền `authenticated` và kiểm vai trò; không mở cho nhân sự tự xóa. Đường mới là RPC riêng chỉ `service_role`.
- `private.data_requests` / `data_request_events` (20260925182506): không dùng lại, vì `user_id ... on delete cascade` làm mất chính hồ sơ yêu cầu khi xóa xong, từ vựng trạng thái khác, và có ghi chú tự do. Ghi rõ lý do để người sau không "gộp cho gọn".
- Chính dữ liệu và trigger LC0 đã áp (20261203141401) ngoài hai điểm nêu ở mục 8 bước 3 (khóa ngoại `teacher_id` và một nhánh của `mcy_live_cohorts_guard`); mọi RPC Owner LC0 giữ nguyên, kế hoạch gọi lại `mcy_owner_live_cohort_save` để chuyển giảng viên hoặc hủy đợt.
- Phiên bản nội dung bất biến và mã hash: không sửa phiên bản, không xóa phiên bản đã duyệt; chuyển chủ nội dung chỉ đổi `author_id` và ghi sự kiện (hash không gồm tác giả).
- Hàng cũ khóa cứng trong lược đồ đầu (`public.sessions.owner_teacher_id`, các cột người duyệt ở sự kiện duyệt cũ): chỉ đếm trong danh sách vướng; nếu khác 0 thì dừng và lập kế hoạch riêng.
- Bảng ghi danh của teacher-collaboration nằm ở `supabase/rejected-migrations/` (không áp): không đụng.
- Thanh toán, hoàn tiền: ngoài app như LC0; kế hoạch chỉ có ô "Owner đã báo học viên" do Owner tự đánh dấu, không có số tiền.
- Protected runtime (`src/App.tsx`, `src/styles.css`, `src/mobile/` …): không đụng.

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| Teacher sidebar `src/staff/teacher.tsx` | Mục mới "Tài khoản": ẩn nội dung/đợt, gửi/rút yêu cầu, trạng thái | Giảng viên; các mục cũ (Việc của tôi … Duyệt nội dung được giao) giữ nguyên | Đã đọc danh sách mục hiện có |
| Owner tab Giảng viên `src/staff/owner.tsx` | Hàng đợi yêu cầu + màn danh sách vướng + hộp thoại phê duyệt/từ chối | Owner; danh bạ giảng viên (`mcy_owner_teacher_roster`) giữ nguyên | Năm tab Owner giữ nguyên tên (quyết định 30/11) |
| `ownerControlPlane.ts` | Thêm handler `handleTeacherDeletion` trước `handleContentReview`, sau công tắc env | Mọi action cũ; ánh xạ lỗi 401/403/409/503 giữ | Đã đọc chuỗi handler |
| Bảng LC0 `mcy_live_cohorts` | `teacher_id` cho phép null, `on delete set null`; guard cho phép đúng một đổi: `teacher_id` → null khi có yêu cầu đang thực thi của chính người đó | Học viên (lịch, quyền học), giảng viên mới được chuyển, Owner | Đã đọc guard: `created_by` set null đã được phép; đợt mở/đang học vẫn bị chặn |
| RPC đọc LC0 (`mcy_live_staff_read`, `mcy_my_entitlements`, ảnh chụp công khai) | Phải chịu `teacher_id` null (hiện "Giảng viên MCY") | Học viên đã ghi danh | Cần đọc lại thân hàm ở bước 3; diễn tập có ca null |
| `delete_my_account` | Không đổi; nhưng người từng là giảng viên (vai đã hết) có đợt đã đóng vẫn bị guard chặn → thông báo "Owner cần xử lý" như hôm nay | Học viên | Ca kiểm trong diễn tập |
| Nội dung (`mcy_content_items.author_id set null`) | RPC mới chuyển giảng viên → MCY hoặc → giảng viên khác; ẩn bằng công tắc hiển thị | Học viên đang xem bài; ảnh chụp công khai | `mcy_content_transfer_to_teacher` chỉ chiều MCY → giảng viên |
| Tệp (chứng chỉ, chân dung, bản công khai) | Không đổi trigger; Edge dọn hàng `mcy_storage_cleanup` sau khi xóa | Owner | Trigger xếp hàng đã có từ 20261129161719, 20261130161223, 20261202163418 |
| Ảnh chụp công khai / trang giảng viên | Dựng lại sau khi xóa và sau khi ẩn | Học viên | `teachers.active` đã quyết định có tên hay không |
| Lời mời giảng viên (`private.workspace_invites`) | Lời mời còn hạn tới cùng email bị cho hết hạn khi thực thi | Owner | Bảng lưu `email_hash`, đối chiếu được không cần email thô |
| Màn học viên xóa tài khoản | Câu báo cho tài khoản nhân sự (chữ cần Owner ký) | Giảng viên dùng app học viên | `AccountDetailScreen.tsx:139` |
| iOS 15 (INC-001) | Màn nhân sự chạy trên web; câu báo học viên chỉ đổi chữ | Học viên iPhone cũ | Không thêm CSS/JS mới ở app học viên |

Xét: giao diện/điều hướng/ngôn ngữ/trợ năng (hai màn nhân sự mới, chữ tiếng Việt nháp, chạm ≥ 44 px), lưu trữ/dữ liệu/API/schema (bảng yêu cầu mới, đổi khóa ngoại LC0), danh tính/vai trò/đồng ý (kết thúc vai giảng viên, lịch sử đồng ý theo cascade), nội dung/media/AI (chuyển chủ, ẩn, dọn tệp; không có AI), web/native/runtime bảo vệ (không đụng), build/cấu hình (biến env mới mặc định tắt), iOS 15 (chỉ đổi chữ ở app học viên), quy trình (Owner tự phê duyệt trong phiên của mình; agent không ghi phê duyệt).

## 6. Bảo mật
- **Bảng mới** `private.mcy_teacher_deletion_requests` (nháp): `id uuid`, `request_code text` (mã ngắn để Owner gõ xác nhận, không chứa dữ liệu riêng), `teacher_id uuid` **không có khóa ngoại** (để hồ sơ sống qua lần xóa; đặt null ở bước cuối — xem Q6), `status` ∈ `submitted | executing | done | withdrawn | refused`, `refuse_reason_code` ∈ `identity_unclear | not_requested_by_teacher | open_dispute | duplicate | other`, `refuse_note` ≤ 300 ký tự chỉ trên hàng (không vào nhật ký, theo G-6), `submitted_at`, `decided_at`, `decided_by` (`set null`), `executed_step smallint`, `last_error_code text`, `revision int`, `counts_at_approval jsonb` (chỉ số đếm). Một yêu cầu `submitted|executing` mỗi giảng viên (unique index một phần). RLS bật, thu hồi mọi quyền client và `service_role` trên bảng, trigger chặn TRUNCATE/DELETE như LC0.
- **RPC (nháp, `security definer`, `search_path = ''`, EXECUTE chỉ `service_role`, gọi qua Edge, danh tính kiểm lại bên trong):** giảng viên — `mcy_teacher_deletion_request_submit(p_actor, p_confirmation)`, `mcy_teacher_deletion_request_withdraw(p_actor, p_request_id, p_expected_revision)`, `mcy_teacher_deletion_request_read(p_actor)`, `mcy_teacher_content_hide(p_actor, p_item_ids)` (chỉ tắt hiển thị nội dung của chính mình; bật lại đi qua Owner), `mcy_teacher_live_cohort_stop_intake(p_actor, p_cohort_id)` (ngừng nhận học viên mới; cần cột mới `intake_open boolean default true` — xem bước 3). Owner — `mcy_owner_teacher_deletion_queue_read`, `mcy_owner_teacher_deletion_checklist(p_actor, p_request_id)` (đếm trực tiếp), `mcy_owner_teacher_deletion_refuse(p_actor, p_request_id, p_reason_code, p_note, p_expected_revision)`, `mcy_owner_teacher_deletion_approve(p_actor, p_request_id, p_typed_code, p_learners_notified, p_expected_revision)`, `mcy_owner_teacher_deletion_execute(p_actor, p_request_id)` (chạy tiếp từ `executed_step`), `mcy_content_transfer_owner(p_actor, p_item_ids, p_to_teacher_id null = MCY)`.
- Người gọi: Owner được kiểm bằng `mcy_live_is_owner`; giảng viên bằng vai đang hiệu lực; tài khoản bị chặn/đã xóa bị từ chối như `mcy_live_actor`. Owner không thể là đối tượng của yêu cầu (từ chối 42501). Phê duyệt chỉ là hành động của Owner trong phiên đăng nhập của chính Owner; agent không bao giờ gọi phê duyệt thay.
- Xung đột nghiệp vụ dùng `PT409` (`revision_changed`, `blockers_remain`, `request_not_open`), không dùng 40001/40P01 (INC-002). Thứ tự khóa khớp LC0: khóa yêu cầu (`mcy.teacher-deletion:<teacher>`) → hàng đợt (`for update`) → `mcy.live-teacher:<teacher>` → `mcy.consent-events:<teacher>` như `delete_my_account`.
- Nhật ký `private.audit_events` chỉ ghi id và mã: `teacher_deletion.submit | withdraw | refuse | approve | execute_step | done | failed`, metadata `{request_id, step, counts}`; không email, không tên, không ghi chú.
- Thực thi (từng bước, idempotent, ghi `executed_step` sau mỗi bước trong cùng giao dịch): (1) kiểm lại danh sách chặn = 0; (2) tắt hiển thị nội dung còn của giảng viên mà Owner chưa quyết (mặc định an toàn); (3) cho hết hạn lời mời còn hạn tới cùng `email_hash`; (4) kết thúc `role_assignments` và `teachers.active = false`; (5) `delete from auth.users` (cascade như học viên; đợt đã đóng → `teacher_id` null nhờ nhánh guard mới); (6) đặt `status = done`, xóa `teacher_id` trên hàng yêu cầu. Sau RPC, Edge rút hàng dọn tệp và dựng lại ảnh chụp công khai; nếu Edge đứt, Owner bấm "Chạy tiếp" (RPC thấy auth user đã mất → chỉ hoàn tất bước 6).
- **Giữ sau khi xóa:** hồ sơ yêu cầu (id, mã, mốc thời gian, mã lý do, số đếm), nhật ký (actor đã `set null`), đợt/buổi/quyền học của học viên, phiên bản nội dung đã duyệt (hash không đổi; chủ là MCY/giảng viên khác hoặc không tác giả nếu Owner chọn), sự kiện duyệt cũ. **Xóa theo cascade:** hồ sơ giảng viên, bản nháp hồ sơ, chứng chỉ và chân dung (tệp vào hàng dọn), trang công khai, vai, lịch sử đồng ý (như học viên — Q7), quyền học của chính giảng viên nếu họ cũng là học viên, dữ liệu tập, thiết bị.
- Công tắc env `MCY_TEACHER_DELETION_ENABLED` mặc định tắt (Edge trả 404 `feature_not_available` cho mọi action mới); không có bí mật mới. Không gửi email ở v1 (Q8).
- **Nghĩa vụ pháp lý (không phải ý kiến pháp lý, cần người có chuyên môn kiểm ⚑):** Nghị định 13/2023 có quy định về xóa dữ liệu theo yêu cầu, có thể kèm mốc thời gian ngắn; Luật Bảo vệ dữ liệu cá nhân 2025 có hiệu lực 1/1/2026 và văn bản hướng dẫn có thể đổi mốc này; Google Play yêu cầu có lối yêu cầu xóa trong app và trên web cho tài khoản tạo trong app (tài khoản giảng viên tạo qua lời mời trên web — cần kiểm có thuộc phạm vi không). Vì vậy: hàng đợi Owner hiện số ngày chờ, giảng viên tự ẩn ngay được không cần chờ, và thời hạn xử lý là con số của Owner (Q5).

## 7. Hoàn tác
- Tắt: đặt `MCY_TEACHER_DELETION_ENABLED` khác `"true"` → mọi màn và action mới tắt, khóa ngoại/guard mới vẫn chỉ cho đổi `teacher_id` → null khi có yêu cầu `executing`, nên không có đường nào khác dùng được.
- Code: hoàn tác commit nhân sự/Edge; migration là thêm mới, không xóa cột cũ. Migration ngược (nháp kèm theo) đưa khóa ngoại về `restrict` chỉ được khi không còn đợt nào `teacher_id` null.
- **Giới hạn:** tài khoản đã xóa không khôi phục được (như học viên); tệp đã dọn không lấy lại; nội dung đã chuyển chủ chuyển lại được bằng RPC chuyển chủ. Vì vậy phê duyệt cần mã gõ tay và danh sách chặn bằng 0.

## 8. Các bước
| Bước | Nội dung | Ai làm (agent/mca) | Cỡ |
|---|---|---|---|
| 1 | Owner xem ba bảng nháp và trả lời Q1–Q10; Owner duyệt bảng (hành động của Owner) | Owner | S |
| 2 | Đọc lại thân các RPC đọc LC0, ảnh chụp công khai, luồng duyệt nội dung để chốt ca `teacher_id` null và bản chờ duyệt của tác giả đã xóa | agent | S |
| 3 | Migration nháp: bảng yêu cầu, đổi khóa ngoại `teacher_id` → nullable `set null`, nhánh guard (chỉ khi có yêu cầu `executing` của đúng `old.teacher_id`), cột `intake_open`, các RPC ở mục 6, RPC chuyển chủ nội dung; ghi "CHƯA áp" | agent | L |
| 4 | Diễn tập PGlite `tests/teacher-deletion-rehearsal.cjs`: quyền hiệu lực (kể cả TRUNCATE, PUBLIC); nộp/rút/từ chối/phê duyệt; **ca chặn đợt**: đợt mở → `blockers_remain`, đợt đã đóng → null sau khi xóa, `delete_my_account` của người từng là giảng viên vẫn bị chặn khi không có yêu cầu; chạy lại sau lỗi giữa bước 4 và 5; xóa hai lần; Owner không là đối tượng; học viên vẫn thấy lịch và quyền học | agent | L |
| 5 | Handler Edge `teacherDeletion.ts` + `tests/teacher-deletion-handler.test.mjs` (công tắc tắt → 404, ánh xạ PT409/42501, body sai, rút hàng dọn tệp và dựng lại ảnh chụp sau thực thi, chạy tiếp) | agent | M |
| 6 | QC độc lập R3 (người khác agent viết) cho migration + handler, hai vòng nếu cần | agent khác | M |
| 7 | Màn giảng viên "Tài khoản" và màn Owner theo bảng đã duyệt; Playwright dữ liệu giả | agent | M |
| 8 | Chữ học viên và `public/delete-account.html` — chỉ khi Owner ký chữ | agent | S |
| 9 | Áp migration và deploy Edge lên staging theo skill `mcy-supabase-rollout` — chỉ khi Owner yêu cầu trong task đó | agent + Owner | M |
| 10 | Owner tự thử trên staging với một tài khoản giảng viên thử (không phải GV1) | Owner | S |

## 9. Cách thử
1. Đăng nhập bằng tài khoản giảng viên thử, vào "Tài khoản": ẩn một bài và ngừng nhận học viên mới cho một đợt; kiểm Khám phá không còn bài đó.
2. Bấm "Gửi yêu cầu xóa tài khoản", gõ chữ xác nhận; thấy trạng thái "Đã gửi · Owner cần xử lý 1 đợt học đang chạy trước khi xóa".
3. Rút yêu cầu; thấy trạng thái về như cũ. Gửi lại.
4. Đăng nhập Owner, tab Giảng viên → "Yêu cầu xóa tài khoản": mở yêu cầu, thấy số đợt đang chạy, số học viên còn quyền học, số bài đang hiện.
5. Chuyển đợt cho giảng viên khác (hoặc hủy đợt và đánh dấu đã báo học viên), chuyển bài cho MCY; thấy các dòng về 0 và nút phê duyệt bật.
6. Gõ mã yêu cầu, bấm "Phê duyệt và xóa"; thấy "Đang xóa" rồi "Đã xóa"; tài khoản thử không đăng nhập được; học viên thử vẫn thấy lịch đợt cũ với "Giảng viên MCY".
7. Thử từ chối một yêu cầu khác với mã lý do; giảng viên thấy lý do bằng lời thường.

## 10. Lệnh kiểm
- `npm run check:quick`
- `npm run check:plan plans/active/2026-12-05-lc3-teacher-deletion-request.md`
- `npm run test:unit` (gồm `tests/teacher-deletion-rehearsal.cjs`, `tests/teacher-deletion-handler.test.mjs`, và các diễn tập cũ phải giữ PASS: `tests/account-deletion-rehearsal.cjs`, `tests/entitlements-cohorts-rehearsal.cjs`, `tests/live-classes-handler.test.mjs`, `tests/live-classes-migration-contract.test.mjs`, `tests/content-transfer-rehearsal.cjs`, `tests/teacher-certificates-rehearsal.cjs`, `tests/teacher-portraits-rehearsal.cjs`, `tests/teacher-public-pages-rehearsal.cjs`)
- `npm run test:runtime` cho spec nhân sự mới (`MCY_PLAYWRIGHT_CHANNEL=msedge`, `--timeout=90000` trên Windows)
- `npm run check:ios15` trước mọi push (bước 8 đổi chữ app học viên)
- Sau khi áp (bước 9): đọc lại quyền hiệu lực trên staging, so md5 thân hàm, theo skill `mcy-supabase-rollout`
- **CHƯA CHẠY** (tới khi làm): tất cả lệnh trên trừ `check:plan`; thử trên staging; iPhone iOS 15 thật; TalkBack; kiểm pháp lý.

## 11. Rủi ro còn lại
- Liên quan: [LC2](2026-12-05-lc2-teacher-created-classes.md) cho giảng viên tự tạo lớp, nên số đợt gắn với giảng viên có thể tăng; luồng xóa ở đây phải chuyển/đóng được cả đợt do LC2 tạo.
- Đổi khóa ngoại và guard của bảng LC0 đã áp là thay đổi kiểm soát R3: cần QC độc lập riêng cho chính nhánh guard; nếu nhánh viết sai, đợt đang mở có thể mất giảng viên. Diễn tập bắt buộc ca này.
- Nội dung giữ lại mà không ghi tác giả khi điều khoản quyền nội dung còn treo: có thể vướng quyền của giảng viên đã rời; mặc định an toàn là ẩn (Q3).
- Mốc thời gian pháp lý cho yêu cầu xóa chưa kiểm; Owner duyệt chậm có thể trễ hạn (Q5) ⚑.
- Học viên đợt bị hủy chỉ được báo qua kênh ngoài app (LC1 chưa có email tự động); ô "đã báo học viên" là lời Owner tự xác nhận, hệ thống không chứng minh được.
- Hàng cũ khóa cứng trong lược đồ đầu chưa đếm trên staging; nếu khác 0 thì bước 3 phình ra.
- Chữ trên bảng mock là chữ nháp, chưa chốt; mock chưa được mở trong canvas để xem hiển thị.

## 12. Cần duyệt
- Q1. "Chọn khóa và ẩn" nghĩa là gì? Mặc định: giảng viên chọn khóa/bài/đợt của mình để ẩn và ngừng nhận học viên mới. Phương án B: tạm khóa cả tài khoản giảng viên (Owner mở lại).
- Q2. Giảng viên tự ẩn thì có tự hiện lại được không? Mặc định: không; hiện lại đi qua công tắc của Owner như hôm nay.
- Q3. Bài/khóa đã duyệt của giảng viên khi xóa: mặc định từng mục Owner chọn chuyển cho MCY, chuyển cho giảng viên khác, hoặc ẩn; mục chưa chọn thì hệ thống ẩn. Có cho "giữ, không ghi tên" không?
- Q4. Đợt đang chạy: Owner chuyển giảng viên khác hoặc hủy; có bắt buộc đánh dấu "đã báo học viên" trước khi phê duyệt không (mặc định: có)?
- Q5. Thời hạn Owner xử lý một yêu cầu (con số của Owner); có cần thời gian chờ bắt buộc sau khi phê duyệt không (mặc định: không, phê duyệt là xóa ngay như quyết định 3/12)?
- Q6. Hồ sơ yêu cầu sau khi xóa: giữ mã giảng viên (uuid) hay xóa (mặc định: xóa, chỉ giữ mã yêu cầu, mốc thời gian, số đếm)?
- Q7. Lịch sử đồng ý của giảng viên (chứng chỉ, chân dung, điều khoản): xóa theo như học viên (mặc định) hay giữ một biên nhận ẩn danh khi nội dung còn hiện?
- Q8. Có gửi email cho giảng viên khi nhận yêu cầu / từ chối / đã xóa không (mặc định v1: không, Owner tự báo; email là thao tác ra ngoài cần quyết riêng)?
- Q9. Đợt sau khi giảng viên bị xóa hiện chữ gì cho học viên (nháp: "Giảng viên MCY")?
- Q10. Đổi câu báo ở app học viên và trang `delete-account.html` cho giảng viên (cần Owner ký chữ).
- Thao tác ra ngoài cần Owner yêu cầu riêng trong task đó: áp migration lên staging, deploy Edge `owner-control-plane`, đặt biến `MCY_TEACHER_DELETION_ENABLED`, push `main`, bản Android/Play.

### Owner trả lời mục 12 (5/12, chat)
"Tất cả theo phương án đề xuất": Q1–Q9 lấy đúng đề xuất mặc định (giảng viên chọn khóa/bài/đợt của mình để ẩn và ngừng nhận học viên mới; không tự hiện lại; từng mục đã duyệt do Owner chọn chuyển MCY, chuyển giảng viên khác hoặc ẩn, mục chưa chọn thì ẩn; đợt đang chạy do Owner chuyển hoặc hủy và bắt buộc đánh dấu "đã báo học viên" trước khi phê duyệt; phê duyệt là xóa ngay; sau xóa chỉ giữ mã yêu cầu, mốc thời gian, số đếm; lịch sử đồng ý xóa như học viên; v1 không gửi email; đợt hiện "Giảng viên MCY"). Q5: số ngày Owner xử lý một yêu cầu vẫn là con số của Owner, đề xuất chưa có số nên giữ không đặt hạn cứng cho tới khi Owner nêu. Q10: chữ báo ở app và `delete-account.html` vẫn cần Owner tự ký chữ pháp lý; chữ nháp trên bảng chỉ là nháp. **Đề xuất đổi `on delete set null` trên bảng LC0 (G-5) vẫn phải qua review độc lập R3 trước khi viết migration.**

## Progress
- [x] Bước 0: đọc quyết định 3/12, LC0 đã áp (20261203141401), `delete_my_account`, khóa ngoại tới `auth.users`, hàng dọn tệp, chuyển nội dung; lập kế hoạch này và ba bảng nháp (05/12)
- [x] Bước 1: Owner trả lời Q1–Q10 và duyệt bảng (5/12: theo đề xuất; chữ pháp lý Q10 và số ngày Q5 vẫn chờ Owner)
- [x] Bước 2–5 (backend, 10/12): đọc lại; migration nháp `20261211000300_teacher_deletion_requests.sql` (chưa áp); diễn tập PGlite `tests/teacher-deletion-rehearsal.cjs` (11/11 ban đầu, 16/16 sau vòng 1, 18/18 sau vòng 2) + các diễn tập cũ vẫn xanh; Edge `teacherDeletion.ts` + hợp đồng `teacherDeletionContract.ts` (công tắc `MCY_LIVE_TEACHER_DELETION_ENABLED`, tắt mặc định) + `tests/teacher-deletion-handler.test.mjs`; chưa triển khai
  - Khác dự thảo (cần R3 và Owner biết): tên công tắc Edge là `MCY_LIVE_TEACHER_DELETION_ENABLED`; thêm RPC Owner `mcy_owner_live_cohort_intake_set` (mở lại tiếp nhận, vì Q2 nói mở lại qua Owner); chặn ghi danh mới bằng trigger trên `private.mcy_entitlements` (không vá hàm cấp quyền LC0), gia hạn/sửa ghi danh cũ vẫn được; ẩn nội dung và dừng tiếp nhận chỉ khi đã có yêu cầu `submitted`; ghi chú từ chối chỉ Owner thấy; UUID giảng viên cũ còn trong metadata các dòng audit LC0 (`live.*`), không sửa audit.
- [~] Bước 6: QC độc lập R3, vòng 1 báo FIX FIRST (10/12), vòng 2 báo FIX FIRST (một mức trung bình, 10/12); đã sửa cả hai vòng trong cùng nhánh (chưa áp, chưa triển khai), cần R3 vòng 3:
  - H1 sửa: `private.mcy_content_versions.created_by` (`on delete set null`) bị guard "phiên bản bất biến" chặn (42501) nên execute hỏng với mọi giảng viên từng lưu phiên bản. Vá guard bằng đúng một ngoại lệ hẹp như guard lớp: `created_by` cũ sang NULL chỉ khi hàng `auth.users` đã mất VÀ có yêu cầu `executing` của người đó; ghim md5 `177ab7ef...` (tính trong PGlite, phải đọc lại trên staging khi áp). Rà mọi bảng có tham chiếu SET NULL/CASCADE tới tài khoản và trigger BEFORE UPDATE/DELETE: `ai_budget_ledger`, `live_sessions`, `owner_contact_copies`, `program_audit`, `entitlements`, `live_cohort_proposals` (đã cho NULL/cascade khi tài khoản mất), `live_cohorts` (đã vá ở lớp trước); chỉ `content_versions` chặn. Diễn tập: fixture `item()` nay có `created_by = T`, test kiểm 5 phiên bản mất người tạo, guard vẫn chặn khi tài khoản còn, và test "audit" liệt kê 14 cột có guard (thêm cột mới thì test đỏ); đã thử bỏ vá thì test execute đỏ.
  - M1 sửa: yêu cầu `executing` không còn là ngõ cụt: Owner có thể từ chối và giảng viên có thể rút khi tài khoản còn (guard cho `executing -> refused/withdrawn`; nếu tài khoản đã mất thì chỉ hoàn tất được).
  - M2 sửa: execute kiểm lại `owner_cannot_be_subject` (không phải Owner, không phải người gọi) sau khóa hàng `auth.users` (khóa hàng chặn gán vai mới nhờ khóa khóa ngoại).
  - M3 sửa: execute lấy khóa cấu hình hiển thị, khóa từng bài (xếp theo mã) và khóa theo `email_hash` lời mời (xếp) TRƯỚC khóa hàng `auth.users`; đọc lại tập bài và tập hash dưới khóa hàng, lệch thì PT409 `teacher_state_changed`. PGlite chỉ một kết nối: thứ tự khóa được suy luận và kiểm bằng vị trí trong văn bản hàm, không chứng minh được bằng chạy song song; cần thử hai phiên trên staging.
  - L1 chỉ ghi: nếu tài khoản bị xóa ngoài luồng này (bảng điều khiển), `author_id` đã NULL nên không còn cách tìm bài của người đó để ẩn và lời mời; Owner dùng RPC chuyển nội dung (nhận bài mồ côi) và ẩn từng bài. Luồng hỗ trợ duy nhất là yêu cầu xóa ở đây.
  - L2 sửa: ngoại lệ 42501 từ cascade (guard append-only) cũng được bắt trong subtransaction, ghi `last_error_code = guard_refused` + audit `teacher_deletion.failed`, trả `{ok:false,error:'guard_refused'}` (Edge chấp nhận). Test dùng bảng thăm dò có trigger 42501.
  - L3 sửa: bước 3 đặt hash ngẫu nhiên cho cả lời mời đang chờ lẫn đã nhận cùng email (không còn hàng giữ hash email), và khóa advisory theo hash (xếp) trước khóa hàng; đường nhận lời mời khóa hàng `auth.users` trước rồi mới tới lời mời, cùng thứ tự nên không đảo.
  - L5 chỉ ghi (không phải mã của nhánh này): các kiểm quyền sở hữu lớp của LC0 nên viết null-safe (`c.teacher_id is distinct from p_actor`) vì `teacher_id` nay có thể NULL ở lớp đã kết thúc.
  - L4 và L6 giữ là quyết định của Owner (xem báo cáo của lát này).
  - Vòng 2 N1 (trung bình) sửa: các đường ghi của chính giảng viên (lưu/nộp hồ sơ, tải/chốt chứng chỉ và ảnh chân dung, lưu đề xuất lớp) lấy khóa advisory của mình rồi chèn hàng trỏ tới tài khoản (khóa KEY SHARE); quyết định "mở lớp" của Owner khóa hàng đề xuất rồi chèn lớp cho giảng viên. Xóa tài khoản (bước 5) cascade vào các bảng đó nên có thể chờ người ghi trong khi người ghi chờ hàng tài khoản (40P01). Execute nay lấy ĐÚNG các khóa đó trước hàng `auth.users`, theo một thứ tự cố định: hàng lớp -> `mcy-teacher-profile:` -> `mcy-teacher-certificates:` -> `mcy-teacher-portraits:` -> `mcy.live-quota:` (của giảng viên) -> hàng đề xuất lớp (FOR UPDATE, theo id, qua SQL động chỉ khi bảng LC2 có, nên tệp vẫn độc lập với LC2) -> khóa giảng viên LC0 -> đồng ý -> cấu hình hiển thị -> bài -> hash lời mời -> hàng tài khoản. Đã đọc từng đường: không đường nào giữ hai khóa này theo thứ tự ngược. Chọn cho LC2: đề xuất đang chờ KHÔNG chặn (giảng viên xin rời; đề xuất bị xóa cùng tài khoản); execute chờ quyết định đang chạy, lớp vừa mở được bước 1 đếm lại vì bước 1 chạy sau các khóa. Chưa tìm thấy đường khác cần khóa (thông báo LC1a chèn dưới khóa hồ sơ/đề xuất của chính nó). PGlite chỉ một kết nối: thứ tự khóa chỉ được kiểm bằng vị trí trong văn bản hàm (test R3 N1), không chứng minh được bằng chạy song song; cần thử hai phiên trên staging.
  - Vòng 2 N2 (thấp) sửa theo hướng đề xuất: hai ngoại lệ guard (lớp `teacher_id`, phiên bản `created_by`) thêm điều kiện dấu hiệu cục bộ giao dịch `mcy.teacher_deletion` = id yêu cầu, chỉ execute đặt ngay trước `delete from auth.users` và xóa ngay sau. Xóa tài khoản bằng cách khác (vd `delete_my_account` sau khi vai bị thu hồi lúc yêu cầu còn `executing`) bị guard từ chối. Ghim md5 giữ nguyên (ghim bản đã áp, không phải bản vá). Test: không dấu, dấu của yêu cầu khác -> từ chối; đúng dấu -> cho.
  - Vòng 2 N3 (thấp) sửa: chỉ ghi lại `guard_refused` khi thông điệp 42501 là một tên guard đã biết (danh sách trong hàm execute; 14 tên); tên guard vào metadata audit khóa `guard`. 42501 khác được ném lại và giao dịch lùi hết. Test hai trường hợp.
  - Vòng 2 N4 (thấp) sửa: thêm cột `closed_by` (người đóng yêu cầu: rút, từ chối, thực hiện); `decided_by` giữ là người duyệt. Guard cấm đổi `closed_by` đã có sang người khác. Test: Owner từ chối yêu cầu đã duyệt, giảng viên rút yêu cầu đã duyệt.
  - Vòng 2 N5 (thấp) chỉ ghi: bước 3 đặt hash ngẫu nhiên cho MỌI lời mời có hash email của giảng viên, kể cả lời mời của tài khoản khác dùng cùng email (đã nhận hay đang chờ): tốt cho riêng tư, không hỏng chức năng (lời mời cũ không dùng lại được).
  - Vòng 2 phần chỉnh nhỏ: diễn tập áp LC2 trước LC1a (đúng thứ tự staging); chữ "nháp" của LC1a/LC2 sửa thành "đã áp trên staging"; ghi chú LC1a trong `teacherCollaboration.ts` sửa tương tự.
- [ ] Bước 7–8: màn nhân sự, chữ học viên
- [ ] Bước 9–10: áp staging (Owner yêu cầu), Owner thử
