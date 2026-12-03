<!-- plan-template v1 -->
# Kế hoạch — F0 + LC0: bảng quyền dùng (entitlements) + lớp PT 1-1 / nhóm, buổi học, ghi danh có kiểm toán

Trạng thái: chờ duyệt (lập 2026-12-03, Đợt 1 = backend nháp + diễn tập PGlite; chưa áp staging). Lập **trước khi sửa code**; đây cũng là phiếu tiếp nhận (intake) theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md). Kiểm bằng `npm run check:plan plans/active/2026-12-04-f0-lc0-entitlements-cohorts.md`. Khi xong, coordinator cập nhật `PLAN.md`.

## 1. Mục tiêu
Dựng nền dữ liệu cho P1 = F0 + LC0 theo thứ tự Owner chốt 29/11 (3 → 4 → 5 → F0+LC0 → P2 → 6 → F1–F4):
- **F0 (Owner 21/11):** một bảng quyền dùng duy nhất là nguồn sự thật cho "ai được dùng gì, từ bao giờ đến bao giờ, do đâu". Đợt này nguồn chỉ là ghi danh tay của Owner (chuyển khoản ngoài app, pilot miễn phí, không giá trong app); Play/web/khuyến mãi để sẵn giá trị, chưa mở.
- **LC0 (Owner 24–29/11, [thiết kế lớp trực tiếp](../backlog/live-class-design-2026-11-24.md) §4, §11, §12):** lớp `pt_1_1` hoặc `group`, một giảng viên, sĩ số tối đa tùy chọn (trống = không giới hạn, PT 1-1 luôn 1), buổi học có giờ, link họp chỉ người đang được ghi danh đọc được, nhật ký kiểm toán cho thêm/sửa/thu hồi/đổi lịch/hủy.
- Người dùng: Owner (ghi danh, xếp lớp), giảng viên (xem lớp của mình, đổi lịch), học viên (xem quyền và lịch của mình, lấy link họp). Chỉ web (Owner 29/11: LC0 chỉ web cho tới khi kiểm chính sách Play).
- Đợt 1 (việc này) chỉ là migration nháp `supabase/migrations/20261204000000_entitlements_and_cohorts.sql` + diễn tập PGlite `tests/entitlements-cohorts-rehearsal.cjs` + kế hoạch này. Đợt 2 (Edge + giao diện) tách riêng, xem mục 8.

## 2. Tiêu chí xong
- Kế hoạch qua `npm run check:plan` (tệp này).
- Migration nháp có ghi chú đầu tệp "LOCAL, chưa áp, đổi tên theo phiên bản remote sau khi áp"; mọi bảng ở `private`, RLS bật, không quyền bảng cho `anon`/`authenticated`/`service_role`/PUBLIC; mọi RPC `security definer`, `search_path` rỗng, EXECUTE chỉ `service_role`, danh tính kiểm lại bên trong; xung đột nghiệp vụ là `PT409`, hạn mức `PT429`, không dùng `40001`/`40P01`.
- Diễn tập PGlite chạy xanh trên chuỗi migration staging + `20261202163418` + bản nháp, có kiểm: ma trận vai trò (kể cả thao tác bị từ chối), quyền bảng thực tế (cả TRUNCATE và PUBLIC), EXECUTE bị từ chối cho anon/authenticated, `search_path`, lặp lại an toàn (idempotency), thu hồi và hết hạn, đổi lịch, giảng viên chỉ thấy lớp mình, học viên chỉ thấy quyền mình, không ai ngoài người được ghi danh lấy được link họp, nhật ký ghi đủ.
- `npm run check:quick` PASS trước commit cuối.
- Không có gì lên staging, không Edge, không giao diện trong Đợt 1.

## 3. Phạm vi sửa
- Tạo mới: `supabase/migrations/20261204000000_entitlements_and_cohorts.sql` (vùng Backend), `tests/entitlements-cohorts-rehearsal.cjs` (vùng Tests), tệp kế hoạch này, một dòng script `test:entitlements-cohorts-rehearsal` trong `package.json` (chạy tay như các rehearsal khác, không vào danh sách `unit` vì cần PGlite).
- Mức rủi ro cao nhất: R3 theo [review matrix](../../.claude/skills/mcy-change-review/references/review-matrix.md), vì thêm quyền truy cập theo vai trò, dữ liệu học viên nhìn thấy được bởi giảng viên, đồng ý `teacher_sharing` và link họp riêng tư.
- Thiết kế (cổng [mcy-design-gate](../../.claude/skills/mcy-design-gate/SKILL.md)): bảng LC0 trên canvas đang được thiết kế song song, chưa duyệt; không viết mã giao diện trước khi Owner duyệt.
- Hiện trạng: commit 66d7b0a trên nhánh `worktree-agent-a89cae35292f80e77`, tệp đang dở của người khác: không (cây sạch lúc bắt đầu); worktree `claude/cert-public-c5` của phiên khác không đụng. Hành vi đang chạy phải giữ: toàn bộ chuỗi migration staging (đến `20261202163418`), xóa tài khoản học viên (`delete_my_account`), đồng ý có phiên bản, quyền giảng viên/Owner hiện có.

## 4. Cố ý không đụng
- `src/`, `content/`, runtime bảo vệ, `supabase/functions/`: Đợt 1 chỉ là backend nháp; Edge và client thuộc Đợt 2 sau khi Owner duyệt bảng canvas.
- `supabase/rejected-migrations/20261005004000_private_teacher_collaboration.sql` (ứng viên cục bộ, **chưa áp staging**, có bảng ghi danh riêng trái quyết định F0 và handler không kiểm `teacher_sharing`; 3/12 đã chuyển khỏi `supabase/migrations/` bằng `git mv`, lý do trong `supabase/rejected-migrations/README.md`): không áp. Cách hợp nhất ở mục 5 (bảng "Tương thích `admin_enrollment`").
- Bảng `public.sessions`, `private.teacher_assignments`, `private.share_grants` (khung cũ): không dùng cho LC0, không đổi quyền.
- Giá, gói, pháp nhân bán hàng, Play Billing: ngoài phạm vi (Owner quyết sau; pilot miễn phí).
- Điểm danh, bài tập, phản hồi, ghi hình (LC1–LC2), thông báo: để P2 và sau.
- `PLAN.md`: coordinator cập nhật.

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| Schema `private` | 5 bảng mới: `mcy_entitlements`, `mcy_live_cohorts`, `mcy_live_sessions`, `mcy_live_meeting_links`, `mcy_live_settings` (bảng cài đặt chỉ một dòng) | Không ai đọc trực tiếp; chỉ qua RPC | Rehearsal: so ACL trước/sau, bảng cũ không đổi |
| RPC `public.mcy_*` mới (12 hàm) | Thêm, EXECUTE chỉ `service_role` | Edge Đợt 2 gọi bằng service key, actor lấy từ JWT | Rehearsal kiểm `prosecdef`, `proconfig`, EXECUTE theo vai trò |
| `private.audit_events` | Thêm hàng hành động `entitlement.*`, `live.*` | Nhật ký chung; hạn mức đếm từ đây | Rehearsal đếm hàng theo từng thao tác |
| `private.consent_events` (`teacher_sharing`) | Chỉ đọc; phiên bản bắt buộc lưu ở `mcy_live_settings.teacher_sharing_version` (mặc định `teacher-sharing-review-0.1`, khớp `src/backend/learnerData.ts`) | Học viên đồng ý/rút trong Cài đặt như hiện nay | Rehearsal: rút đồng ý → biến khỏi danh sách giảng viên ngay |
| `private.role_assignments`, `public.teachers` | Chỉ đọc để xác định Owner/giảng viên | Giữ nguyên cách `mcy_content_review_actor` xác định vai trò | Rehearsal: vai trò hết hạn bị coi là học viên |
| `private.mcy_content_items` (khóa học `course_group`) | Khóa ngoại cho quyền theo khóa học và lớp gắn khóa học | Dữ liệu nội dung không đổi | Rehearsal: item không phải `course_group` bị từ chối |
| `auth.users` / `delete_my_account` | Quyền dùng của học viên xóa theo (cascade); lớp giữ giảng viên bằng `on delete restrict` | Học viên tự xóa được; tài khoản staff vẫn do Owner xử lý | Rehearsal: xóa học viên → quyền biến mất, nhật ký còn (không còn id học viên trong metadata) |
| Ứng viên `20261005004000` (`admin_enrollment`) | Không áp; Đợt 2 thay bằng RPC grant/revoke mới | Chưa có dữ liệu thật | Grep: chỉ có trong migration ứng viên và `supabase/functions/_shared/teacherCollaboration.ts`; ledger staging không có |
| Giao diện, ngôn ngữ, trợ năng, iOS 15, web/native, build | Không đổi trong Đợt 1 | — | Không sửa `src/`; `check:quick` vẫn chạy |

Xét: giao diện/điều hướng/ngôn ngữ/trợ năng, lưu trữ/dữ liệu/API/schema, danh tính/vai trò/đồng ý, nội dung/media/AI, web/native/runtime bảo vệ, build/cấu hình, iOS 15 (INC-001), quy trình.

### Mô hình dữ liệu
- `private.mcy_entitlements` — **bảng quyền dùng chung (F0)**: `id`, `user_id` (học viên, xóa theo tài khoản), `subject_kind` `course|cohort`, `course_item_id` (khi `course`, phải là `course_group`) hoặc `cohort_id` (khi `cohort`), `source` `owner_grant|manual_transfer|play|web|promo` (Đợt 1 RPC chỉ nhận `owner_grant`, `manual_transfer`), `valid_from`, `valid_until` (trống = không hết hạn), `status` `active|revoked` (hết hạn tính từ `valid_until`, không cần job), `granted_by`, `granted_at`, `reason`, `revoked_by`, `revoked_at`, `revoke_reason`, `revision`, `idempotency_key` (duy nhất). Mỗi học viên chỉ một quyền `active` cho cùng một lớp/khóa (chỉ mục duy nhất từng phần). Gia hạn = sửa `valid_until` trên cùng hàng; thu hồi là cuối (ghi danh lại = hàng mới). Trigger chặn đổi người, đối tượng, nguồn, người cấp, khóa lặp; chặn mở lại hàng đã thu hồi.
- `private.mcy_live_cohorts`: `id`, `kind` `pt_1_1|group` (không đổi sau khi tạo), `title`, `teacher_id` (giảng viên đang hoạt động), `max_learners` (trống = không giới hạn; PT 1-1 bắt buộc 1), `course_item_id` (tùy chọn), `timezone`, `status` `open|active|finished|cancelled`, `revision`.
- `private.mcy_live_sessions`: `id`, `cohort_id`, `seq`, `starts_at`, `duration_minutes` (15–240), `status` `scheduled|rescheduled|held|cancelled`, `status_reason`, `revision`. `held`/`cancelled` là cuối.
- `private.mcy_live_meeting_links`: `session_id` → `meeting_url` (kiểm bằng `private.mcy_live_meeting_url_ok`, cả ở ràng buộc bảng lẫn RPC: chỉ `https://`, 11–500 ký tự, chỉ ASCII in được 0x21–0x7E (chặn NBSP, ký tự đảo chiều như U+202E, chữ giống Latin), không `@`/userinfo trong authority, cổng 1–65535, host là tên miền có nhãn cuối bắt đầu bằng chữ cái nên mọi IP literal (127.*, 10.*, 192.168.*, 172.16–31.*, 169.254.*, dạng rút gọn/hex, `[::1]`, mọi IPv6) và `localhost`/`*.localhost` bị chặn; chưa có danh sách tên miền cho phép, xem mục 12). Bảng riêng để không lọt vào bất kỳ đọc lịch hay snapshot công khai nào; chỉ RPC `mcy_live_meeting_link` trả ra.
- `private.mcy_live_settings` (một dòng): `enabled` (mặc định **tắt**), `teacher_sharing_version`, `owner_grant_daily_limit` (mặc định 100), `link_read_daily_limit` (mặc định 60), `revision`.
- Nhật ký: `private.audit_events` sẵn có, hành động `entitlement.grant|update|revoke`, `live.cohort_create|cohort_update|session_create|session_reschedule|session_link_set|session_held|session_cancel|settings_update|meeting_link_read`, `outcome` `success`, `metadata` không chứa email, link họp hay id học viên.

### Tương thích `admin_enrollment` (không có bảng ghi danh thứ hai)
- Ghi danh vào lớp **chính là** một hàng `mcy_entitlements` với `subject_kind='cohort'`. Không tạo `mcy_collaboration_enrollments`.
- **Điều kiện trước khi áp F0+LC0 (guard ngược, QC R3 B6):** migration này chỉ tự từ chối khi bảng `mcy_collaboration_enrollments` của ứng viên **đã có**; nó không ngăn ai áp ứng viên **sau** F0+LC0, khi đó sẽ có hai bảng ghi danh. Vì vậy trước bước 6 phải đưa `20261005004000_private_teacher_collaboration.sql` ra khỏi luồng áp (đổi tên thành bản bị loại, ví dụ đuôi `.rejected` hoặc thư mục loại trừ, kèm ghi chú lý do), trong một lát riêng có duyệt. Lát này **không** sửa tệp ứng viên; chỉ ghi điều kiện. **Đã làm 3/12 (QC B-1, nhánh `claude/lc0-backend`):** tệp chuyển nguyên vẹn sang `supabase/rejected-migrations/` (CLI chỉ đọc `supabase/migrations/`).
- Ứng viên `20261005004000` chưa từng áp lên staging nên **không có dữ liệu cần chuyển**. Đợt 2: hành động `admin_enrollment` của Edge đổi sang gọi `mcy_owner_entitlement_grant` / `_update` / `_revoke` (`teacher_id` lấy từ lớp, `learner_label` thay bằng tên hiển thị hồ sơ, `expected_generation` thay bằng `expected_revision`, cùng nghĩa PT409). Phần còn lại của ứng viên (điểm danh, phản hồi) sẽ viết lại ở P2, tham chiếu `mcy_entitlements.id`/`mcy_live_sessions.id`, và phải bỏ đoạn `revoke select on public.teachers` của nó trước khi áp.

### Ma trận thao tác × vai trò
| Thao tác (RPC) | anon | authenticated (gọi thẳng) | Học viên A (được ghi danh) | Học viên B (không ghi danh) | GV của lớp | GV khác | Owner | service_role (Edge) |
|---|---|---|---|---|---|---|---|---|
| Bật/tắt, đổi cài đặt (`mcy_owner_live_settings_set`) | ✗ EXECUTE | ✗ EXECUTE | ✗ 42501 | ✗ 42501 | ✗ 42501 | ✗ 42501 | ✓ | chỉ chuyển tiếp actor |
| Tạo/sửa lớp (`mcy_owner_live_cohort_save`) | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✓ | như trên |
| Cấp/gia hạn/thu hồi quyền (`mcy_owner_entitlement_*`) | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✓ | như trên |
| Xem toàn bộ quyền, nhật ký (`mcy_owner_entitlements_read`, `mcy_owner_live_audit_read`) | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✓ | như trên |
| Thêm buổi, đổi lịch, đặt link (`mcy_live_session_save`) | ✗ | ✗ | ✗ | ✗ | ✓ (đổi lịch ≥24 giờ trước giờ cũ) | ✗ | ✓ | như trên |
| Đánh dấu đã dạy / hủy buổi (`mcy_live_session_set_status`) | ✗ | ✗ | ✗ | ✗ | ✓ | ✗ | ✓ | như trên |
| Xem lớp + danh sách học viên (`mcy_live_staff_read`) | ✗ | ✗ | ✗ | ✗ | ✓ lớp mình; chỉ học viên có `teacher_sharing` hiện hành | ✗ (không thấy lớp người khác) | ✓ mọi lớp, đủ danh sách | như trên |
| Xem quyền và lịch của mình (`mcy_my_entitlements`) | ✗ | ✗ | ✓ chỉ của A | ✓ rỗng | ✓ của chính mình | ✓ | ✓ | như trên |
| Lấy link họp (`mcy_live_meeting_link`) | ✗ | ✗ | ✓ nếu quyền còn hiệu lực, buổi chưa hủy | ✗ 42501 | ✓ | ✗ 42501 | ✓ | như trên |

✗ EXECUTE = Postgres từ chối gọi hàm (42501) trước khi chạy. Khi công tắc tắt: học viên/giảng viên đọc nhận `{"enabled":false}`, ghi và lấy link bị 42501 `feature_disabled`; Owner vẫn chuẩn bị lớp được.

### `teacher_sharing` ở máy chủ
- Giảng viên chỉ thấy học viên (tên hiển thị hồ sơ, hạn quyền) khi sự kiện `teacher_sharing` **mới nhất** của học viên là `granted` với đúng `teacher_sharing_version` hiện hành (cùng cách so `(occurred_at, created_at, id)` như các hàm đồng ý hiện có). Rút đồng ý hoặc đổi phiên bản → học viên biến khỏi danh sách ngay ở lần đọc sau; giảng viên chỉ thấy con số `hidden_count`.
- Học viên đọc dữ liệu của mình và lấy link họp **không** cần `teacher_sharing` (đó là quyền đã mua/được cấp; Owner quyết khác thì sửa trước Đợt 2).
- Owner thấy đủ danh sách vì Owner là bên ghi danh và nhận chuyển khoản.

### Hạn mức và chống lạm dụng
- Owner cấp ≤ `owner_grant_daily_limit`/24 giờ (PT429 `entitlement_limit_reached`); học viên lấy link ≤ `link_read_daily_limit`/24 giờ (trả lời `link_limit_reached`, Edge 429; sau QC G-2 là câu trả lời chứ không ném lỗi, để giữ một dòng vết/ngày), mỗi lần lấy link ghi nhật ký; hai lần đếm hạn mức chạy dưới khóa advisory theo người gọi; tối đa 200 buổi/lớp (PT409 `too_many_sessions`).
- Lớp đầy (PT409 `cohort_full`, khóa hàng lớp `for update` khi cấp), lớp đã đóng (`cohort_closed`), giảm sĩ số dưới số đang học (`cohort_over_capacity`), quyền đã có (`entitlement_exists`), khóa lặp dùng lại với nội dung khác (`idempotency_key_reused`), sai `revision` (`stale_revision`), buổi đã đóng (`session_closed`), giảng viên đổi lịch sát giờ (`reschedule_notice_too_short`) — tất cả `PT409`.
- Giảng viên không tự ghi danh vào lớp mình dạy; quyền cho lớp chỉ cấp cho tài khoản đã xác thực email.

## 6. Bảo mật
- Không bí mật, không email thật trong mã/test (dữ liệu giả `example.test`); không khóa service-role trong mã.
- Bảng `private`, RLS bật, `revoke all` khỏi `public, anon, authenticated, service_role`; hàm trợ giúp `private` thu hồi EXECUTE cả bốn; RPC `public` chỉ `service_role`. Rehearsal đọc quyền thực tế (`has_table_privilege`, `aclexplode` cho PUBLIC, `has_function_privilege`).
- Bất biến phủ cả TRUNCATE: trigger dòng không chạy khi TRUNCATE, nên 5 bảng có thêm trigger `BEFORE TRUNCATE` mức câu lệnh (42501 `truncate_not_allowed`), chặn cả vai trò chủ bảng; rehearsal thử bằng vai trò chủ bảng.
- Đầu vào không tin cậy: mọi tham số được kiểm kiểu/độ dài/biểu thức (link theo quy tắc ở mục 5 `mcy_live_meeting_links`; lý do 1–500 ký tự; `idempotency_key` `^[A-Za-z0-9_-]{8,100}$`).
- Link họp không bao giờ nằm trong snapshot công khai, lịch, nhật ký hay thông báo lỗi; lỗi "không được xem link" giống nhau cho buổi không tồn tại và buổi không thuộc quyền (không dò được id).
- Không thư viện mới trong repo; PGlite cài ở thư mục tạm (scratchpad) như các rehearsal trước.
- Đây là R3: cần người duyệt độc lập (không phải tác giả) trước khi áp staging.

## 7. Hoàn tác
- Công tắc: `mcy_live_settings.enabled` mặc định tắt; tắt lại bằng `mcy_owner_live_settings_set` (học viên/giảng viên không đọc/ghi/lấy link được nữa, dữ liệu giữ nguyên).
- Trước khi áp: xóa tệp migration nháp là xong (chưa có gì ngoài repo).
- Sau khi áp staging (cần Owner yêu cầu): chỉ mở rộng (expand-only), không đụng bảng/hàm cũ, nên quay về = migration tiến (forward-recovery) `revoke execute` các RPC mới + `enabled=false`; không `drop` bảng có dữ liệu thật khi chưa có bản sao. Không bao giờ `supabase db push`.
- Giới hạn: hàng `audit_events` đã ghi không xóa (nhật ký).

## 8. Các bước
| Bước | Nội dung | Ai làm (agent/mca) | Cỡ |
|---|---|---|---|
| 1 | Đợt 1: kế hoạch này + migration nháp + rehearsal PGlite, commit trên nhánh worktree | agent (backend) | M |
| 2 | Duyệt độc lập R3 bản đông cứng (migration + rehearsal), sửa phát hiện | agent khác / mca | M |
| 3 | Owner trả lời mục 12; Owner duyệt bảng LC0 trên canvas | Owner | S |
| 4 | Đợt 2a: hành động Edge (`owner-control-plane`/`teacher-control-plane`, learner Edge) gọi RPC mới; bỏ `admin_enrollment` cũ; test Edge | agent | M |
| 5 | Đợt 2b: giao diện web Owner/giảng viên/học viên theo bảng canvas đã duyệt (web-only), iOS 15, Playwright | agent | L |
| 6 | Áp staging + deploy Edge khi Owner yêu cầu (skill `mcy-supabase-rollout`, đổi tên tệp theo phiên bản remote, đọc lại quyền). **Điều kiện trước:** ứng viên `20261005004000` đã được đưa ra khỏi luồng áp (đã làm 3/12: `supabase/rejected-migrations/`, xem mục 5 "Tương thích `admin_enrollment`") | agent + Owner | S |

## 9. Cách thử
1. Đợt 1 chưa có gì để Owner bấm thử; Owner đọc ma trận ở mục 5 và trả lời mục 12.
2. Sau Đợt 2 (trên staging, khi Owner yêu cầu): Owner tạo một lớp nhóm giả, ghi danh tài khoản thử A, để B không ghi danh; A thấy lớp và lấy được link, B không thấy; giảng viên thử chỉ thấy A sau khi A bật "chia sẻ với giảng viên"; Owner thu hồi A → A mất link ngay.

## 10. Lệnh kiểm
- `npm run check:quick`
- `npm run check:plan plans/active/2026-12-04-f0-lc0-entitlements-cohorts.md`
- `MCY_PGLITE_MODULE_PATH=<thư mục pglite> npm run test:entitlements-cohorts-rehearsal` (PGlite ≥0.6, cài ở thư mục tạm; dữ liệu giả, không phải bằng chứng Supabase thật)
- Đợt 2 thêm: `npm run test:unit`, `npm run check:ios15`, Playwright cho màn mới; staging: đọc lại catalog quyền sau khi áp.

## 11. Rủi ro còn lại
- Rehearsal PGlite không chứng minh RLS/quyền trên Supabase thật, đồng thời nhiều phiên, hay hành vi Edge; cần đọc lại catalog sau khi áp staging.
- Chưa có người duyệt độc lập R3 (tự duyệt không tính).
- Giờ buổi học lưu `timestamptz`; hiển thị theo `timezone` của lớp là việc của client Đợt 2.
- Hết hạn tính theo đồng hồ máy chủ; không có job đổi `status` sang `expired` (cố ý), báo cáo phải dùng trạng thái hiệu lực.
- Link họp (Google Meet/Zoom) ai có link vẫn vào được; máy chủ chỉ giới hạn ai lấy được link từ MCY, không kiểm soát việc học viên chuyển tiếp link.
- Giảng viên bị xóa tài khoản sẽ vướng khóa ngoại lớp (cố ý): Owner phải chuyển lớp trước.
- B1 (QC R3): link họp chưa có cửa sổ thời gian; học viên có quyền lấy được link bất cứ lúc nào trước buổi (thiết kế gốc: mở 15 phút trước giờ). Chờ Owner quyết ở mục 12.
- B3 (QC R3): lý do tự do Owner gõ khi cấp/thu hồi nằm lại trong `audit_events` sau khi học viên xóa tài khoản (id học viên đã biến khỏi metadata, nhưng chữ Owner gõ có thể chứa tên). Giao diện Đợt 2 phải dùng mã lý do cố định hoặc cảnh báo "không ghi tên/thông tin cá nhân".
- Lần lấy link bị từ chối (42501) không được ghi nhật ký và không tính vào hạn mức, vì lỗi làm hoàn tác cả giao dịch; dò id buổi bị từ chối không để lại dấu vết trong DB. Nếu cần, Đợt 2 ghi ở tầng Edge.
- B5 (QC R3): đua điều kiện thật (hai phiên cùng cấp chỗ cuối, cùng đổi lịch) chưa kiểm bằng hai phiên song song; PGlite chỉ một kết nối. Thiết kế dựa vào `for update` trên hàng lớp/buổi, chỉ mục duy nhất từng phần và khóa advisory theo `idempotency_key`; cần thử hai phiên trên staging.

## 12. Cần duyệt
Owner đã duyệt bảng mock LC0 và trả lời các câu hỏi (3/12). Quyết định, thay cho câu hỏi cũ:
- **Mô hình F0 + LC0 (mục 5) được duyệt**: một bảng quyền dùng, ghi danh = quyền `cohort`, không bảng ghi danh riêng.
- **Link họp**: học viên **không** cần `teacher_sharing` để lấy link (theo đề xuất).
- **Giảng viên được thêm buổi và đổi lịch**, với điều kiện còn ≥24 giờ. Dưới 24 giờ thì **chặn** và hiện chú thích rõ rằng đây là quy tắc, nêu lý do và bảo liên hệ quản trị viên (Owner vẫn thao tác được). Áp cho cả buổi mới thêm lẫn giờ cũ của buổi bị dời. Giờ mới chỉ cần ở tương lai. **Kiểm trùng giờ** giữa các buổi của cùng giảng viên/lớp. Mọi lần chặn phải trả mã lỗi có tên để giao diện giải thích, không để giảng viên tưởng hệ thống lỗi.
- **Hạn quyền gói PT 1-1**: máy tự tính (số buổi × 1 tuần), Owner chỉnh tay được; lớp nhóm: cuối đợt + 3 tuần (đề xuất của bảng mock).
- **Giảng viên thấy học viên chưa chia sẻ**: chỉ con số `hidden_count` (theo đề xuất).
- **Hạn mức** giữ mặc định (100 lần cấp/24 giờ cho Owner, 60 lần lấy link/24 giờ mỗi người); Owner sẽ yêu cầu chỉnh khi vận hành.
- **Cửa sổ vào lớp (B1)**: Owner giao tôi phân tích và đề xuất. Đề xuất áp dụng trong bản làm mã: học viên chỉ lấy được link từ **15 phút trước giờ** đến **hết giờ buổi + 30 phút** (trạng thái buổi chưa `held`/`cancelled`); giảng viên của lớp và Owner lấy được bất cứ lúc nào để chuẩn bị. Lý do: bớt rò link ra ngoài buổi, khớp thiết kế gốc; rủi ro là học viên vào sớm/muộn bị từ chối nên giao diện phải hiện giờ mở và mã lỗi riêng. Giá trị phút nằm trong `mcy_live_settings` để Owner đổi mà không cần migration.
- **Danh sách tên miền cho link họp**: không cần; chặn dạng nguy hiểm và danh sách đen nếu có (đã làm: IP, localhost, userinfo, ký tự lạ).
- **Nhắc lịch và mốc quan trọng cho giảng viên và học viên**: Owner muốn có. Đây là phạm vi **mới** (thuộc LC1: thư/thông báo trong app, `.ics`): lập kế hoạch và mock riêng, không làm trong lát này.
- Thao tác ra ngoài cần Owner yêu cầu riêng: áp migration lên `mcy-staging`, deploy Edge, push `origin/main`. Chưa có yêu cầu nào.
- Không định giá, không chọn pháp nhân bán hàng trong việc này.

## Progress
- [x] 1. Kế hoạch (2026-12-03)
- [x] 1. Migration nháp `20261204000000_entitlements_and_cohorts.sql` (CHƯA áp ở đâu cả)
- [x] 1. Rehearsal PGlite `tests/entitlements-cohorts-rehearsal.cjs` chạy xanh: 9/9 PASS, exit 0 (2026-12-03, PGlite 0.6.1 tạm ngoài repo, dữ liệu giả; không phải bằng chứng Supabase)
- [ ] 2. Duyệt độc lập R3
- [ ] 3. Owner trả lời mục 12 + duyệt canvas LC0
- [ ] 4–6. Đợt 2 và staging (khi Owner yêu cầu)
