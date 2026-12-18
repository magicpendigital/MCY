<!-- plan-template v1 -->
# Kế hoạch — LC1a backend: thông báo trong app cho lớp trực tuyến (bản nháp, chưa áp)

> **ĐÃ ĐÓNG 18/12/2026** — Owner xác nhận "Đóng" trong chat ngày 18/12/2026 (dòng 20 PLAN.md). Chuyển từ `plans/active/`; nội dung giữ nguyên. Công tắc lớp online vẫn **tắt**; phần chưa chạy thật xem [Lộ trình tổng thể](../active/2026-12-17-master-roadmap-to-launch.md).

Trạng thái: đang làm (10/12/2026). Kế hoạch con của [LC1](../active/2026-12-05-lc1-reminders.md) (bước 2 và 3 của mục 8). Lập **trước khi sửa code**; đây cũng là phiếu tiếp nhận. Kiểm bằng `npm run check:plan plans/done/2026-12-11-lc1a-notifications-backend.md`.

## 1. Mục tiêu
Làm phần máy chủ của LC1a: thông báo **trong app** cho học viên, giảng viên và Owner của lớp trực tuyến LC0, theo danh mục ở LC1 mục 5. Owner trả lời mục 12 của LC1 ngày 5/12: "Tất cả theo phương án đề xuất" (LC1a trước, thư sau; hạn mức 10 mục/người/ngày, Owner đổi được; giữ 90 ngày; bản đồng ý `notifications` mới, người đã bật bản cũ phải bật lại; giảng viên thấy số đếm học viên mới, tên chỉ khi học viên bật chia sẻ). Lát này chỉ có migration nháp, diễn tập PGlite, mã Edge và test; không giao diện, không thư, không bộ hẹn giờ.

## 2. Tiêu chí xong
- Một migration nháp `supabase/migrations/20261210105531_lc1a_notifications.sql` có đầu tệp ghi LOCAL DRAFT, chưa áp: 3 bảng `private` (cài đặt, thông báo, tùy chọn), RLS bật, thu hồi mọi quyền; RPC `security definer`, `search_path = ''`, EXECUTE chỉ `service_role`, kiểm lại người gọi bên trong; xung đột nghiệp vụ `PT409`.
- Thông báo tạo **lúc người dùng đọc** (không cần hẹn giờ) từ trạng thái LC0 và `private.audit_events`; không sửa đối tượng LC0, không trigger trên bảng LC0. Payload chỉ chứa mã, mã đối tượng, số buổi và mốc giờ; không tên, email, chữ tự do, link phòng học.
- Diễn tập PGlite `tests/lc1a-notifications-rehearsal.cjs` xanh: đường chính, mọi vai (Owner, giảng viên, giảng viên khác, học viên, anon, vai đã hết hạn), hạn mức, gọi lặp không trùng, quyền/RLS/`search_path` kể cả `TRUNCATE` và `PUBLIC`, xóa tài khoản xóa dây chuyền, khóa trôi (md5 hàm LC0 dùng tới).
- Edge: `supabase/functions/_shared/notifications.ts` + `notificationsContract.ts`, kiểm đầu vào chặt, mã lỗi ổn định; đăng ký bằng vài dòng trong `teacherCollaboration.ts` (học viên, giảng viên) và `ownerControlPlane.ts` (Owner), sau cùng công tắc `MCY_LIVE_CLASSES_ENABLED` của LC0. Test handler với rpc giả `tests/notifications-handler.test.mjs`, đăng ký trong `scripts/run-suite.mjs`.
- Lệnh kiểm xanh: `npm run check:quick`, `npm test`, `npm run test:live-classes`, diễn tập mới, `npm run check:ios15`.

## 3. Phạm vi sửa
- Backend: `supabase/migrations/20261210105531_lc1a_notifications.sql` (mới), `supabase/functions/_shared/notifications.ts`, `supabase/functions/_shared/notificationsContract.ts` (mới); vài dòng đăng ký trong `supabase/functions/_shared/teacherCollaboration.ts` và `supabase/functions/_shared/ownerControlPlane.ts`.
- Tests: `tests/lc1a-notifications-rehearsal.cjs`, `tests/notifications-handler.test.mjs` (mới); `package.json` (hai dòng script), `scripts/run-suite.mjs` (một tên trong danh sách `unit`).
- `PLAN.md` (thay dòng trạng thái LC1), kế hoạch này.
- Mức rủi ro cao nhất: **R3** theo [review matrix](../../.claude/skills/mcy-change-review/references/review-matrix.md), vì bảng `private` mới, RPC `security definer`, đồng ý (bản mới của mục đích `notifications`), dữ liệu theo người nhận.
- Thiết kế (cổng [mcy-design-gate](../../.claude/skills/mcy-design-gate/SKILL.md)): miễn: lát này chỉ có backend, không có gì người dùng thấy; khuôn chuông/danh sách đã duyệt 30/11 (R2/R3), bảng vẽ riêng LC1 vẫn chờ Owner và thuộc lát giao diện.
- Hiện trạng: worktree `worktree-agent-a9da72d95d6d763d2`, commit `5def4e3`; không có tệp dở của người khác trong worktree. Hành vi phải giữ: mọi RPC, trigger và quy tắc LC0; hợp đồng Edge cũ của `teacher-collaboration` và `owner-control-plane`; khung "Nhắc tập" hiện có (đồng ý `notifications-review-0.1`).

## 4. Cố ý không đụng
- Đối tượng LC0 (`mcy_live_*`, `mcy_entitlements`, RPC, trigger): chỉ đọc; không khóa ngoại tới bảng LC0 (khóa ngoại thêm trigger RI lên bảng LC0).
- `src/backend/learnerData.ts` (vẫn ghi `notifications-review-0.1`), `src/Prototype.tsx`, `src/staff/`, `src/classes/`, runtime bảo vệ, `content/`: thuộc lát giao diện và chữ đã chốt.
- RPC đồng ý (`record_my_consent`): đã nhận mọi chuỗi phiên bản; không cần sửa. Phiên bản bắt buộc nằm trong dòng cài đặt LC1.
- LC1b: bảng hàng gửi thư, cột/tùy chọn thư, giờ yên lặng, hàm Edge `class-notify`, Resend, bộ hẹn giờ: không làm.
- `private.notification_preferences`, `private.job_runs`, `private.push_endpoints`: không dùng (lý do ở LC1 mục 4).
- `liveClasses.ts`: không thêm thao tác vào đó (LC2 đang sửa song song); mã mới nằm ở tệp riêng.

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| Bảng/RPC LC0 | Chỉ đọc | Mọi quy tắc LC0 | Khóa trôi md5 trong migration; `npm run test:live-classes` |
| `private.audit_events` | Đọc `live.session_reschedule`, `live.session_cancel`, `live.cohort_create/update`; ghi `notify.settings_update` | Nhật ký Owner LC0 lọc `live.%`/`entitlement.%` nên `notify.*` không lẫn vào | Đọc `mcy_owner_live_audit_read` |
| Đồng ý `notifications` | Máy chủ kiểm bản ghi mới nhất = granted ở bản trong cài đặt (mặc định `notifications-review-0.2`) | Khung "Nhắc tập" vẫn ghi 0.1 tới khi lát giao diện đổi | Diễn tập PGlite |
| Edge `teacher-collaboration` | Thêm thao tác `notify_*` | Thao tác cũ, khóa payload cấm, 404 khi tắt | test handler cũ + mới |
| Edge `owner-control-plane` | Thêm thao tác `notify_*` | Chuỗi handler cũ | test handler cũ + mới |
| Xóa tài khoản | Ba bảng mới `on delete cascade` | `20261023171210_delete_my_account.sql` | Diễn tập PGlite |
| iOS 15 | Không mã client | — | `npm run check:ios15` (tĩnh) |

Xét: giao diện (không), dữ liệu/API/schema (3 bảng, RPC mới), danh tính/vai trò/đồng ý (có), nội dung/AI (không), runtime bảo vệ (không), build/cấu hình (không env mới), quy trình (áp/deploy cần Owner).

## 6. Bảo mật
- Bảng mới trong `private`: RLS bật, không policy, thu hồi mọi quyền của `public`, `anon`, `authenticated`, `service_role`; chặn `TRUNCATE` bằng trigger câu lệnh. Hàm private thu hồi EXECUTE với mọi vai; hàm public chỉ `service_role`.
- Mỗi người chỉ đọc/đánh dấu thông báo của mình; người gọi kiểm lại bằng `private.mcy_live_actor`; phạm vi nhân sự cần vai giảng viên/Owner đang hiệu lực; vai hết hạn quay về học viên và mục `teach.*` cũ bị hủy.
- Payload: chỉ mã và mốc giờ. Tên học viên chỉ hiện lúc đọc cho giảng viên khi `teacher_sharing` của học viên còn hiệu lực (cùng quy tắc `mcy_live_staff_read`); không email, không link, không `status_reason`, không ghi chú Owner.
- Không thư viện mới, không bí mật, không env mới.

## 7. Hoàn tác
- Cờ DB `in_app_enabled` (mặc định **tắt**): tắt thì đọc trả `{"enabled": false}`, ghi trả `feature_disabled`, không tạo mục nào; bật lại đặt mốc `enabled_at` mới nên không dồn việc cũ. Edge đóng khi tắt `MCY_LIVE_CLASSES_ENABLED`.
- Chưa áp nên hoàn tác hiện tại = revert commit. Sau khi áp: chỉ gỡ bằng migration tiến khi Owner yêu cầu.

## 8. Các bước
| Bước | Nội dung | Ai làm (agent/mca) | Cỡ |
|---|---|---|---|
| 1 | Kế hoạch này, `check:plan` | agent (Claude) | S |
| 2 | Migration nháp + diễn tập PGlite | agent (Claude) | M |
| 3 | Edge + hợp đồng + đăng ký + test handler | agent (Claude) | S |
| 4 | Kiểm R3, cập nhật `PLAN.md`, báo cáo | agent (Claude) | S |
| 5 | QC độc lập, áp staging, deploy Edge, bật cờ: mỗi việc cần Owner yêu cầu riêng | Owner + agent khác | S |

## 9. Cách thử
1. Chưa có giao diện nên Owner chưa thử bằng tay được. Owner đọc báo cáo: diễn tập PGlite chạy các tình huống "dời buổi → học viên thấy mục đổi giờ, nhắc cũ biến mất", "tắt đồng ý → không có nhắc, đổi/hủy vẫn có".
2. Khi lát giao diện xong và Owner cho áp staging: làm theo mục 9 của LC1.

## 10. Lệnh kiểm
- `npm run check:quick` sau mỗi lần sửa
- `MCY_PGLITE_MODULE_PATH=… npm run test:lc1a-notifications-rehearsal`
- `npm run test:notifications`, `npm run test:live-classes`
- `npm test`, `npm run check:ios15`

## 11. Rủi ro còn lại
- PGlite một kết nối: không chứng minh hành vi đồng thời; không phải bằng chứng Supabase.
- Tạo lúc đọc: người không mở app không có mục (đúng thiết kế LC1a); xóa mục quá 90 ngày của người không mở app cần lời gọi dọn (RPC có sẵn, chưa ai gọi).
- Hình dạng metadata nhật ký LC0 là hợp đồng ngầm; khóa trôi md5 chặn áp nếu LC2 thay các hàm đó, khi ấy phải xem lại.
- Chuỗi đồng ý `notifications-review-0.2` là chữ nháp, chờ Owner duyệt chữ.
- **Trước khi bật cờ `in_app_enabled`, lát giao diện phải xử lý 0.1/0.2:** client vẫn ghi đồng ý `notifications-review-0.1` (`src/backend/learnerData.ts:38`) và dùng chung mục đích `notifications` với khung "Nhắc tập". Máy chủ chỉ nhận 0.2 cho nhắc lớp, nên người đã đồng ý 0.1 sẽ không nhận nhắc lớp; ghi 0.2 lại dùng chung mục đích với "Nhắc tập". Lát giao diện phải quyết cách hỏi lại và cách hai khung cùng dùng một mục đích.
- PT 1-1: mốc của mục là lần đánh dấu "đã học" làm số buổi còn lại chạm ngưỡng (lần thứ `đã trả − còn lại`, xếp theo thời gian), không có thì lúc cấp quyền. Buổi thêm ngoài số đã trả không dời mốc, nên "đã hết" chỉ báo một lần. Nếu Owner chỉ đổi số buổi đã trả, mốc có thể chuyển sang một lần "đã học" khác; mục chỉ hiện khi mốc đó nằm trong cửa sổ.
- Bật lại LC0 (bảo thủ, chấp nhận): việc xảy ra lúc cả hai công tắc đang bật nhưng chưa ai đọc trước khi Owner tắt rồi bật lại LC0 sẽ không bao giờ được báo. Lưu cài đặt LC0 mà vẫn bật thì không dời mốc.
- Mốc bật LC0 lấy từ nhật ký `live.settings_update`. Nếu ai đó bật LC0 bằng SQL tay (không có dòng nhật ký), mốc rơi về `mcy_live_settings.updated_at`; khi đó một lần lưu cài đặt sau đó sẽ dời mốc và ẩn việc chưa đọc.

## 12. Cần duyệt
- Áp migration lên mcy-staging, deploy Edge `teacher-collaboration`/`owner-control-plane`, bật cờ `in_app_enabled`, push `main`: mỗi việc cần Owner yêu cầu riêng.
- Chữ bản đồng ý `notifications-review-0.2` (lát giao diện).

## Progress
- [x] Kế hoạch (10/12)
- [x] Migration nháp + diễn tập PGlite 21/21 (`123ea7d`, 10/12)
- [x] Edge + test handler 6/6 (`7b227cf`, 10/12)
- [x] Kiểm của tác giả, PLAN.md, báo cáo (10/12): `check:quick`, `npm test`, `test:live-classes` 25/25, `check:ios15` (tĩnh) PASS
- [x] Rà soát R3 độc lập lần 1 (10/12): CẦN SỬA TRƯỚC KHI GỘP, 1 TRUNG + 2 THẤP + 2 góp ý
- [x] Sửa theo rà soát (`05b518d`, 10/12): bật lại LC0 không phát lại việc lúc tắt; `class.pt_left` gắn mốc sự kiện; `teach.learner_joined` không lộ id quyền khi chưa chia sẻ; `created_at` = `clock_timestamp()`; diễn tập 22/22
- [x] Rà soát lại lần 2 (10/12): 1 TRUNG (buổi thêm làm "đã hết" báo lại) + 3 THẤP + 1 ghi chú
- [x] Sửa lần 2 (10/12): mốc `pt_left` = lần "đã học" thứ k; `created_at` tăng chặt trong một lần đọc; test khóa `clock_timestamp`, `mcy_notify_live_since`, trôi `mcy_live_settings_json`; mỗi sửa có thử đột biến ra đỏ; diễn tập 24/24
- [ ] Rà soát lại phần sửa lần 2 (người khác), rồi gộp `main`; áp staging/deploy chỉ khi Owner yêu cầu
