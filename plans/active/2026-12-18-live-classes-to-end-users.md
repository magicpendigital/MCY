<!-- plan-template v1 -->
# Kế hoạch — Lớp trực tuyến chạy thật tới người dùng cuối (kiểm kê và lộ trình, 18/12/2026)

Trạng thái: **chờ Owner duyệt** (lập 18/12/2026, trên `816cc9a`). Đáp lại dòng 24 bảng chờ Owner trong `PLAN.md`: "Hãy kiểm tra các phần chưa hoàn thiện và lên kế hoạch hoàn thiện để chạy thật tới người dùng cuối tính năng này". Lập **trước khi sửa code**; đây cũng là phiếu tiếp nhận (intake) theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md). Kiểm bằng `npm run check:plan plans/active/2026-12-18-live-classes-to-end-users.md`. Tài liệu này **chỉ là kế hoạch và kiểm kê (R0)**: không sửa mã, không gọi dịch vụ live (kể cả đọc), không áp migration, không bật công tắc. Mọi bằng chứng "đã áp staging" dưới đây được **đọc từ tài liệu và mã trong repo**, chưa đối chiếu với Supabase thật.

Chú thích nguồn bằng chứng trong bảng kiểm kê: **[KH]** = ghi trong kế hoạch của tác giả (tự khai, có số phiên bản/md5 nhưng chưa có biên nhận độc lập); **[BN]** = biên nhận trong `docs/status/receipts/`; **[Mã]** = tôi thấy tệp trong repo; **CHƯA XÁC NHẬN** = không có bằng chứng đọc được. Thư mục `docs/status/receipts/` hiện có 24 biên nhận, tất cả từ 27/11 đến 10/12 và **không có biên nhận nào cho F0, LC0, LC1a, LC2 hay LC3**.

## 1. Mục tiêu
Owner muốn lớp trực tuyến (lớp do giảng viên dẫn, PT 1-1 và nhóm) **chạy thật** tới người dùng cuối, không dừng ở "mã đã có, công tắc tắt". Kế hoạch này (a) định nghĩa thế nào là "chạy thật", (b) kiểm kê từng lát LC0, LC1a/LC1b, LC2, LC3(a–d), F0 để thấy chính xác còn thiếu gì, (c) xếp khoảng trống theo mức chặn, (d) nêu điều kiện vận hành, (e) đề ra các giai đoạn có tiêu chí đo được và cách bật công tắc an toàn, và (f) giải quyết **xung đột lịch** với [kế hoạch chủ 17/12](2026-12-17-master-roadmap-to-launch.md), vốn đóng băng tính năng mới tới hết M1.

### 1.1 "Chạy thật tới người dùng cuối" nghĩa là gì
Chia hai mức để Owner có mốc đo được và không phải chờ mọi thứ mới mở được một lớp.

| | **Mức 1 — Lớp thử có hướng dẫn** | **Mức 2 — Chạy thật tự vận hành** |
|---|---|---|
| Học viên | Người có tài khoản (đã xác minh email) do **Owner mời và ghi danh tay**; tối đa **8 người** cho một đợt | Mọi học viên Owner ghi danh; không giới hạn cứng ngoài `max_learners` của từng đợt |
| Giảng viên | **Một** giảng viên đã được Owner duyệt hồ sơ (đã có trong hệ thống, đã đồng ý điều khoản giảng viên) dạy **một** đợt nhóm 4 buổi | Nhiều giảng viên; giảng viên có thể gửi đề xuất lớp (LC2) |
| Điều kiện | **Miễn phí.** Thanh toán nằm **ngoài phạm vi 1.0** (AGENTS.md, Release 1.0 scope): app không hiện giá, số tài khoản hay hướng dẫn chuyển khoản; không Play Billing | Vẫn miễn phí trong app. Lớp thu phí (PT 1-1 trả phí) thuộc giai đoạn 4 của kế hoạch chủ, chờ pháp nhân bán, Play Billing/ngoại lệ chính sách (xem mục 7.C) |
| Kênh | **Web** (`motchutyoga.magicpendigital.com`; trình duyệt iPhone iOS 15+ và Android). **Android native và iOS native không hiện lớp** (mã kiểm `!Capacitor.isNativePlatform()` ở `src/classes/liveApi.ts` và `src/notifications/notifyDevice.ts`); học viên Android mở web | Như Mức 1; hiện lớp trong app Android chỉ làm sau khi kiểm chính sách Play (Owner 29/11) |
| Học viên thấy gì | Cá nhân → "Lớp của tôi" (chỉ hiện khi máy chủ xác nhận có ghi danh): thẻ lớp, lịch buổi theo giờ Việt Nam, nút "Vào phòng học" (mở từ 15 phút trước tới 30 phút sau buổi); chuông thông báo (đổi giờ, hủy buổi, nhắc 1 ngày trước nếu đã bật "Nhắc lịch lớp") | Thêm: thư (đổi/hủy buổi, xác nhận ghi danh) và tệp lịch `.ics`; nhắc không phụ thuộc việc mở app |
| Vận hành | Owner tạo đợt và ghi danh; giảng viên dán link họp; **Owner/giảng viên nhắn tay** (Zalo hoặc email) khi đổi/hủy buổi và nhắc trước 24 giờ | Hệ thống tự gửi thư đổi/hủy (Owner đã quyết); Owner chỉ xử lý ngoại lệ |
| Không có | Ghi hình, bản xem lại, bài tập, nhận xét sau buổi, trang giới thiệu/đăng ký lớp, thu phí | Như Mức 1 (các thứ này thuộc giai đoạn sau) |

Khách (chưa đăng nhập) **không bao giờ** thấy lớp. Đường 3 chạm và Chút không đổi.

## 2. Tiêu chí xong
- **Mức 1 xong** khi cả bảy điều đo được sau đây đúng, mỗi điều có bằng chứng ghi trong mục Progress: (1) mọi khoảng trống nhóm A (mục 7.A) đóng; (2) biên nhận trong `docs/status/receipts/` cho từng lần ghi live (áp migration, deploy Edge, tạo đợt, ghi danh) kèm bản đọc lại quyền hiệu lực; (3) bốn buổi của đợt thử đều diễn ra, mỗi học viên lấy được link trong cửa sổ cho phép (đối chiếu nhật ký `live.meeting_link_read`), không ai ngoài danh sách lấy được; (4) 0 lỗi thô (40P01/40001/55P03/500) tới người dùng; (5) 0 sự cố riêng tư (không giảng viên nào thấy tên học viên chưa đồng ý; không link họp trong thông báo, tệp lịch hay nhật ký); (6) mỗi yêu cầu hỗ trợ được trả lời ≤ 2 ngày làm việc; (7) Owner nói "đạt" bằng lời trong chat.
- **Mức 2 xong** khi: thư đổi/hủy buổi tới hộp thư thử ≤ 10 phút, SPF/DKIM = PASS, không link họp và không lý do tự do trong thư; tệp `.ics` mở được trên iPhone iOS 15 và Android; một lần hủy buổi thật không cần Owner nhắn tay; quá hạn mức thì dừng và Owner thấy cảnh báo.
- Lệnh kiểm xanh ở mỗi gói: `npm run check:quick`, `npm run test:unit`, `npm run check:ios15` (trước push), rehearsal PGlite liên quan, Playwright liên quan (mục 10).
- Tài liệu này qua `npm run check:plan`.

## 3. Phạm vi sửa
- **Việc làm ngay (bản này):** chỉ tạo tệp kế hoạch này (vùng Docs/brand). Không sửa `PLAN.md` (người điều phối cập nhật dòng 24 và mục 1–2 theo quyết định của Owner), không sửa mã, `content/`, runtime bảo vệ, `public/*.html`.
- **Việc về sau (theo giai đoạn, mỗi gói có kế hoạch con):** Backend `supabase/migrations/` và `supabase/functions/` (vá LC1a, LC1b); Learner `src/classes/`, `src/notifications/`, `src/screens/classes/`, `src/screens/account/AccountDetailScreen.tsx`; Staff `src/staff/`; `public/privacy.html`, `terms.html`, `delete-account.html` (chữ của Owner); `docs/release/` (quy trình vận hành); `tests/`. `src/Prototype.tsx` là tệp nóng: một người viết một lúc.
- **Mức rủi ro cao nhất: R3** theo [review matrix](../../.claude/skills/mcy-change-review/references/review-matrix.md): đồng ý (`teacher_sharing`, `notifications`), quyền giảng viên/Owner, dữ liệu học viên hiển thị cho giảng viên, link họp riêng tư, gửi thư ra ngoài (Resend), hẹn giờ trên máy chủ, xóa tài khoản giảng viên (hủy không hoàn tác), chữ pháp lý. Tài liệu này là R0.
- **Thiết kế (cổng [mcy-design-gate](../../.claude/skills/mcy-design-gate/SKILL.md)):** không đổi gì người dùng thấy trong bản này. Trạng thái bản vẽ từng lát ở mục 6; **chưa có bản vẽ** cho: thư lớp LC1b (chữ và mẫu), nút "Thêm vào lịch" và dòng nhắc trong "Lớp của tôi" (kế hoạch LC1a-UI ghi rõ "để lát sau"), quy trình hỗ trợ/lỗi cho học viên khi vào phòng bị từ chối. Các bản vẽ này phải vẽ và được Owner duyệt trên canvas trước khi viết giao diện.
- **Hiện trạng:** `main` tại `816cc9a`; toàn bộ mã LC0–LC3d đã ở `origin/main` (đã kiểm `git branch -r --contains 7013183`). Cây làm việc sạch. Hành vi phải giữ: khách ≤ 3 chạm, đồng bộ bài đã lưu, mọi quy tắc LC0 (24 giờ, cửa sổ link, hạn mức), 13 mẫu thư Auth, thư mời giảng viên.

## 4. Cố ý không đụng
- **Công tắc DB và Edge:** không bật, không tắt, không đọc trong phạm vi này. Chỉ Owner bấm công tắc trong phiên của Owner (AGENTS.md: ghi live cần yêu cầu riêng; `mcy-supabase-rollout`).
- **Đóng băng tính năng mới của kế hoạch chủ (mục 6):** bản này không làm trái; phần "xung đột lịch" (mục 8) đề nghị Owner cho **ngoại lệ có điều kiện**, chưa mặc nhiên áp dụng.
- **Chữ pháp lý và chữ "đã chốt":** không viết thay Owner (hướng dẫn LC1b và LC3 Q10 nói rõ). Tôi chỉ đề xuất cấu trúc/nháp để Owner sửa và ký.
- **Thanh toán, giá, pháp nhân bán, Play Billing:** ngoài phạm vi 1.0 (AGENTS.md); không đề xuất giá hay pháp nhân.
- **Ghi hình, bản xem lại YouTube unlisted, bài tập sau buổi, nhận xét có mốc thời gian (LC4–LC6 của thiết kế 25–26/11):** hoãn; Owner đã chấp nhận rủi ro link unlisted nhưng chưa có mã, chưa có chữ đồng ý ghi hình.
- **`supabase db push`, tệp runtime bảo vệ, cổng iOS 15, nhãn/AI/ngân sách:** giữ nguyên.

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi (khi thực hiện kế hoạch) | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| Kế hoạch chủ 17/12 | Thêm một nhánh việc "lớp trực tuyến" trong cửa sổ chờ Closed testing; ngoại lệ đóng băng có điều kiện (mục 8.4) | Đường găng: tuyển tester, RC1/RC2, B1, đo lường | Mục 8 phân tích 3 phương án |
| Backend B1 (`2026-12-18-backend-b1-cutover.md`) | Project hiện tại thành production: **đang chứa dữ liệu lớp mẫu** (3 đợt "Lớp mẫu" + "Lớp online 1" [KH]); 4 tệp Edge có địa chỉ máy chủ viết cứng (`liveClasses.ts`, `teacherCollaboration.ts`, `ownerControlPlane.ts`, và các cổng liên quan; mã đã tham số hóa 19/12, chưa triển khai: B1 mục 14.1) | Owner/GV workspace, lớp học | B1 mục 4.4, 5.2, 13; hai kế hoạch cùng sửa Edge nóng: một người viết một lúc |
| Đo lường P1-1 và `privacy.html` 0.8 | Cùng một lần nâng phiên bản chính sách nếu Owner ký đoạn lớp kịp (mục 7, G1) | Bản Play Production | `public/privacy.html` 0.7 hiện không nhắc lớp |
| Play Data safety / hồ sơ Play | Tính năng web-only, tắt ở native: nhiều khả năng **không đổi** khai báo Android; cần Owner xác nhận khi nhập Data safety (P2-2) | Hồ sơ Play | `liveClassesOnThisDevice()`; **CHƯA XÁC NHẬN** với Console |
| Bundle web dùng chung với RC | Mã giao diện mới (nếu có) đi vào bản RC2 dưới dạng mã ngủ trên native | Android RC1/RC2 | Quy tắc gộp ở mục 8.4 |
| Resend, thư Auth | LC1b dùng khóa Resend sẵn có, địa chỉ gửi riêng, **không** đụng 13 mẫu thư Auth và SMTP | Đăng nhập email, thư mời giảng viên | `LC1B_RESEND_SENDER_GUIDE.vi.md` |
| Đồng ý | `teacher_sharing-review-0.1`, `notifications-review-0.2` đã trong mã; có thể cần bản mới nếu chữ đổi | Cá nhân → Quyền riêng tư | `src/backend/learnerData.ts` dòng 37, 40 |

Xét: giao diện/điều hướng/ngôn ngữ/trợ năng (chữ thư, nút lịch, thông báo lỗi vào phòng), lưu trữ/dữ liệu/API/schema (bản vá LC1a, LC1b), danh tính/vai trò/đồng ý (giảng viên chỉ thấy tên học viên đã đồng ý, quyền xóa tài khoản), nội dung/media/AI (không AI, không media), web/native/runtime bảo vệ (web-only, không đụng runtime), build/cấu hình (biến Edge, bí mật hẹn giờ), iOS 15 (INC-001; thiết bị thật CHƯA CHẠY), quy trình (mọi ghi live).

## 6. Kiểm kê hiện trạng theo từng lát
Mốc ngày là ngày ghi trong kế hoạch; "áp staging" nghĩa là project `mcy-staging` hiện tại (theo B1 sẽ thành production).

| Lát | Mã đã có [Mã] | Backend đã áp staging? | UI | Test | Bản vẽ / chữ đã duyệt | Công tắc | **CHƯA CÓ** |
|---|---|---|---|---|---|---|---|
| **F0** (bảng quyền dùng, `mcy_entitlements`) | `supabase/migrations/20261203141401_entitlements_and_cohorts.sql` (chung với LC0); Edge `supabase/functions/_shared/liveClasses.ts`, `ownerControlPlane.ts` | **Có, 3/12 [KH]**: `apply_migration` → `20261203141401`; đọc lại: 5 bảng RLS bật, 12 RPC `security definer` chỉ `service_role`, 35/35 thân hàm md5 khớp; Edge `owner-control-plane` v31. **Không có [BN]**; phiên bản Edge mới nhất `owner-control-plane` v56 (PLAN §4) | Cấp/gia hạn/thu hồi quyền trong tab Owner "Lớp trực tuyến" | `tests/entitlements-cohorts-rehearsal.cjs` (15/15 theo kế hoạch), `live-classes-migration-contract.test.mjs`, `live-classes-handler.test.mjs` | Mock LC0 duyệt 3/12; Q&A mục 12 của F0+LC0 duyệt 3/12 | Dùng chung công tắc LC0 | Nguồn quyền `play/web/promo` chỉ là giá trị giữ chỗ; **không giá, không pháp nhân, không thanh toán**; không hạn quyền tự động do thanh toán |
| **LC0** (đợt, buổi, link họp, ghi danh có kiểm toán) | Học viên: `src/classes/{LiveClasses.tsx,MyClassesScreen.tsx,liveApi.ts,liveView.ts}`, `src/screens/classes/MyClassesRoute.tsx`, lối vào ở `ProfileScreen.tsx`. Staff: `src/staff/{LiveClassesOwnerPanel,LiveClassesTeacherPanel,LiveSessionsPanel}.tsx`, `liveClassesStaff.ts` | **Có, 3/12 [KH]** (cùng F0) | Có: Owner, giảng viên, học viên (web) | `tests/live-classes-learner.spec.ts` (5), `my-classes.spec.ts` (4), `owner-live-classes.spec.ts`, `teacher-live-classes.spec.ts`, `owner-live-classes-ui.test.mjs` (11), `live-classes-client.test.mjs`; rehearsal PGlite | Mock duyệt 3/12; nút "Vào phòng học" bật theo khung giờ và chữ NHÁP duyệt 10/12 | **DB `private.mcy_live_settings.enabled` = TẮT** (PLAN §4, chưa đọc lại); Edge env `MCY_LIVE_CLASSES_ENABLED=true` đặt 3/12 [KH] | Trang giới thiệu/đăng ký lớp (không có; chỉ Owner ghi danh tay, học viên không tự tìm thấy lớp); thử JWT thật theo vai và hai phiên song song: **CHƯA CHẠY**; kiểm iOS 15 thật, Safari, Chrome Android: **CHƯA CHẠY** |
| **LC1a** (thông báo trong app) | Migration `20261210105531_lc1a_notifications.sql`; Edge `notifications.ts`, `notificationsContract.ts`; UI `src/notifications/*`, `NotificationCenterRoute.tsx`, `StaffNotificationsPanel.tsx`, `NotifySettingsPanel.tsx` | **Có, 10/12 [KH]** (kế hoạch LC1a-UI dòng 125; Edge `teacher-collaboration` v16/v17, `owner-control-plane` v53→v56). Không có [BN] | Chuông + màn Thông báo học viên; nhắc lịch trong "Nhắc tập"; trung tâm thông báo giảng viên/Owner; công tắc Owner | `notifications-client.test.mjs`, `notifications-handler.test.mjs`, `notifications-ui.spec.ts` (9), `lc1a-notifications-rehearsal.cjs` (24/24) | Bảng LC1 duyệt 5/12; chữ NHÁP duyệt 13/12 | `in_app_enabled`: Owner **tự bật 13/12** [KH]; nhưng migration cần cả `mcy_live_settings.enabled` bật thì mới tạo thông báo → hiện không có gì được tạo (`mcy_notifications` 0 dòng 13/12). **Mâu thuẫn tài liệu:** PLAN §4 ghi "tắt" | 3 điểm thấp trong `plans/backlog/2026-12-10-lc1a-low-findings.md` ("xử lý trước khi bật cho người thật"); tệp `.ics` và nút "Thêm vào lịch"; dòng nhắc trong "Lớp của tôi" (kế hoạch LC1a-UI: "để lát sau"); **không có bộ hẹn giờ**: nhắc chỉ sinh ra lúc người dùng đọc (không đẩy) |
| **LC1b** (thư lớp) | **Không có mã.** Chỉ có `docs/release/LC1B_RESEND_SENDER_GUIDE.vi.md` | Không | Không | Không | **Chưa có bản vẽ/chữ thư**; Owner chưa xác nhận đã tạo địa chỉ Resend (**CHƯA XÁC NHẬN**) | `email_enabled` (cột đã định nghĩa trong thiết kế) | Edge `class-notify`, bảng hàng gửi, RPC claim/mark, thư (mẫu, chữ), bộ hẹn giờ (repo không có `pg_cron`/lịch; chỉ có `quality.yml` trong `.github/workflows`), dòng Resend trong `privacy.html`, R3 độc lập |
| **LC2** (giảng viên đề xuất lớp, Owner mở) | Migration `20261210105118_lc2_teacher_proposals.sql`; Edge `liveProposals.ts`, `liveProposalsContract.ts`; UI `LiveProposals{Owner,Teacher}Panel.tsx`, `LiveProposalsSwitch.tsx`, `liveProposalsStaff.ts` | **Có theo kế hoạch LC2-UI/LC3 [KH]**; không có bằng chứng đọc lại riêng; env `MCY_LIVE_TEACHER_PROPOSALS_ENABLED`: **CHƯA XÁC NHẬN** | Có | `live-proposals-handler.test.mjs` (9), `live-proposals-ui.test.mjs`, `owner-live-proposals.spec.ts`, `teacher-live-proposals.spec.ts`; `lc2-teacher-proposals-rehearsal.cjs` (15/15) | Bảng duyệt 5/12; nhóm chữ NHÁP duyệt 12/12, **7 điểm khác chưa có quyết định riêng**; kế hoạch cha ghi "QC độc lập R3" và "Áp staging" chưa đánh dấu | DB `teacher_proposals_enabled` mặc định `false` | Không cần cho Mức 1 (Owner tạo đợt). Còn: R2 lại sau các vá 12/12; quyết định 7 điểm; thử 2 phiên |
| **LC3a** (backend giảng viên xin xóa tài khoản) | `20261210163215_teacher_deletion_requests.sql`, `20261211040058_lc3_execute_lock_timeout.sql`; Edge `teacherDeletion.ts`, `teacherDeletionContract.ts` | **Có [KH]**: 10/12 (md5 `4dfddcea…`, bảng và 12 RPC đúng quyền, 22 hàm md5 khớp) và sửa C1 11/12 (`20261211040058`); Edge v51→v56; env `MCY_LIVE_TEACHER_DELETION_ENABLED=true` đặt 10/12 theo Owner | — | `teacher-deletion-rehearsal.cjs` (26/26), `teacher-deletion-handler.test.mjs`, `teacher-deletion-concurrency.cjs` (Docker cục bộ 513 lần đua, **không phải staging**) | Bảng duyệt 5/12 và 11/12 | Env bật; luồng chỉ chạy khi giảng viên gửi yêu cầu | **Thử 2 phiên thật trên staging: CHƯA CHẠY** (rủi ro 40P01 còn lại); chữ Q10 chưa vào mã |
| **LC3b/c** (màn giảng viên "Tài khoản", hàng đợi Owner, "Giảng viên MCY") | `src/staff/TeacherAccountPanel.tsx`, `TeacherDeletionQueuePanel.tsx`, `teacherDeletionStaff` (client) | — | Có | `teacher-deletion-client.test.mjs` (15), `owner-teacher-deletion.spec.ts`, spec giảng viên | Bốn bảng LC3b duyệt 11/12 (Q1–Q9 theo khuyến nghị); 2 câu chữ mới duyệt 12/12 | — | **Q10 chưa vào mã:** `AccountDetailScreen.tsx` dòng 149 vẫn nói "chỉ Owner xóa được, hãy liên hệ Owner"; `public/delete-account.html` chưa có đoạn dành cho giảng viên (kiểm bằng grep); Owner thử trên staging: chưa |
| **LC3d** (Owner xem và chuyển nội dung giảng viên trước khi xóa) | Migration `20261211190055`, `20261211190157`, `20261212122817`; UI `TeacherDeletionContent.tsx`; Edge v52–v53 | **Có, 12/12 [KH]** (md5 tệp, ACL, số đếm 71/153/0 không đổi) | Có, đã gộp `main` (`7013183`) | `lc3d-content-rehearsal.cjs` (9/9, 14/14 với bản C), `teacher-deletion-content-model.test.mjs`, spec Playwright (26/26) | Bảng LC3d duyệt 12/12; 4 chữ NHÁP duyệt 12/12 | — | `sync_content_snapshot` **chưa chạy** (nhãn "Giảng viên MCY" của bài đã chuyển chưa lên manifest học viên); 3 mục thấp trong `2026-12-12-lc3d-r3-review-findings.md`; JWT thật CHƯA CHẠY |

### 6.1 Điểm chung phát hiện khi kiểm kê
1. **Chưa có biên nhận chuẩn** cho bất kỳ lần áp LC nào. Bằng chứng duy nhất là các dòng Progress trong kế hoạch (số phiên bản, md5, kết quả đọc lại) và việc tệp migration đã đổi tên sang phiên bản remote. Đủ để tin là đã áp nhưng chưa phải bằng chứng độc lập; cần một bản đọc lại **chỉ-đọc** do Owner cho phép (mục 9, bước L2-1) trước khi dựa vào.
2. **Chưa lần nào chạy bằng JWT thật theo vai** và **chưa lần nào có hai phiên song song thật trên staging** cho lớp (chỉ PGlite, Postgres Docker cục bộ, fixture Playwright). AGENTS.md: fixture không chứng minh RLS, ghi có xác thực hay thiết bị.
3. **Rehearsal đỏ:** `tests/teacher-collaboration-rehearsal.cjs` FAIL (lỗi `55000`, "drift in public.record_my_consent", ghi 15/12 trong `plans/backlog/2026-12-03-red-rehearsals.md`). Rehearsal PGlite **không nằm trong CI** (chạy tay, 49 tệp: 45 PASS, 4 FAIL ngày 15/12), nên lỗi đỏ không bị CI thấy.
4. **Nhắc không có người đẩy:** bộ hẹn giờ chưa chọn; nhắc 1 ngày trước chỉ sinh ra khi học viên mở app. Học viên không mở app sẽ không được nhắc. Android native không có UI lớp.
5. **Dữ liệu mẫu nằm trên project sẽ thành production (B1):** ba đợt "Lớp mẫu" (nhóm sáng, nhóm tối, PT 1 kèm 1) và đợt cũ "Lớp online 1", gán cho một giảng viên có thật (13/12), 0 ghi danh. Cần quyết định xóa/giữ trước cutover.
6. **Cấu hình công khai chưa theo kịp mã:** `privacy.html` 0.7 (3/12) không có chữ nào về lớp học, và dòng 60 ghi "Không chia sẻ dữ liệu của bạn với giáo viên hay bên thứ ba khác trong phiên bản này" trong khi Cá nhân → Quyền riêng tư đã có công tắc "Đồng ý chia sẻ với giáo viên" (`AccountDetailScreen.tsx` dòng 206); `terms.html` 0.2 (23/10) không có quy tắc lớp.

## 7. Khoảng trống xếp theo mức chặn
Ước công sức là **thô (±50%)**, tính bằng "ngày-agent" (một lượt sub-agent tập trung kèm rà soát) và giờ của Owner/giảng viên. Ai làm: **C** = Claude (điều phối, soạn, kiểm), **SA** = sub-agent chuyên trách, **mca** = Codex qua mca (rà soát độc lập, nội dung), **O** = Owner, **GV** = giảng viên.

### 7.A Chặn "chạy thật" Mức 1 (phải đóng trước khi mời người thật)
| # | Khoảng trống | Rủi ro nếu bỏ qua | Tầng | Công sức | Ai |
|---|---|---|---|---|---|
| G1 | **Chữ riêng tư và điều khoản cho lớp:** đoạn trong `privacy.html` (ghi danh, link họp, giảng viên thấy tên khi học viên đồng ý, thông báo lớp, nhật ký kiểm toán, thời hạn giữ thông báo 90 ngày, Zoom/Meet là bên thứ ba học viên tự mở); sửa dòng 60; quy tắc lớp trong `terms.html` (miễn phí, hủy/dời, vắng, ứng xử, **không phải tư vấn y tế và tự chịu trách nhiệm khi tập** ⚑); **chữ pháp lý do Owner viết** | Công bố sai (chính sách nói "không chia sẻ với giáo viên" trong khi có); vi phạm Luật Bảo vệ dữ liệu cá nhân 91/2025 ⚑; Play xem xét chính sách | R3 (đồng ý/pháp lý) | C nháp 0,5 ngày; O 1–1,5 giờ; (tuỳ chọn) người có chuyên môn pháp lý xem riêng phần lớp | C + O |
| G2 | **B1 và dữ liệu mẫu:** cutover B1 đưa chuỗi migration LC vào production; sửa địa chỉ máy chủ viết cứng ở các tệp Edge lớp (mã đã tham số hóa 19/12; Owner đặt biến theo B1 mục 14.1); đọc lại trạng thái từng công tắc (D6); danh sách duyệt xóa/giữ 4 đợt mẫu | Công tắc không như tưởng; Edge trả 404 sau cutover; lớp mẫu lộ với người thật | R3 | Thuộc kế hoạch B1 (không cộng thêm); phần LC: 0,5 ngày + O 15 phút | C + SA + O |
| G3 | **Thử thật theo vai và hai phiên song song** cho LC0, LC1a, LC3 (và LC2 nếu dùng): học viên A/B, giảng viên thử, Owner; thử ghi danh → thấy lớp → lấy link trong/ngoài cửa sổ → thu hồi; giảng viên chỉ thấy lớp mình và `hidden_count`; học viên B không thấy gì; hai phiên cấp chỗ cuối, đổi lịch đồng thời; xóa tài khoản học viên xóa thông báo và quyền. **Cần một thao tác ghi live có trần được Owner duyệt** (AGENTS.md: không tái dùng đợt thử native cũ). Làm ở **staging mới của B1** để khỏi trộn dữ liệu thật | RLS/ACL sai ở môi trường thật mà PGlite không thấy; deadlock thật (LC3 đã từng có C1) | R3 | 1,5–2 ngày SA + C đọc lại; O 1 giờ (cung cấp 2 tài khoản học viên thử + 1 tài khoản giảng viên thử) | SA + C + O |
| G4 | **Vá LC1a mức thấp trước khi có người thật:** (1) lớp tạo thẳng cho giảng viên (đúng cách LC2 "mở đề xuất") làm giảng viên không nhận "được giao lớp"; (2) `class.pt_left` không tự hủy khi Owner tăng số buổi; (3) `mcy_notify_purge_expired` thiếu `for update skip locked` (chỉ cần khi có hẹn giờ). Một migration vá + rehearsal + rà soát độc lập | Thông báo sai hoặc thiếu cho người thật; 40P01 khi có hẹn giờ | R3 | 1,5 ngày SA + 0,5 ngày rà soát độc lập (mca/Codex) + áp theo yêu cầu Owner | SA + mca |
| G5 | **Sửa rehearsal đỏ và chạy lại toàn bộ rehearsal LC** (49 tệp) trước mọi lần áp mới; cân nhắc đưa vào một bước chạy định kỳ; **không nới khẳng định** | Áp một vá khi bằng chứng chính (PGlite) đang đỏ ở đúng phần cộng tác giảng viên | R1–R2 | 1–2 ngày SA | SA |
| G6 | **Quy trình vận hành và hỗ trợ** (mục 8.3): ai mở lớp, lịch, nền tảng họp, nhắc thủ công, hủy/đổi, sự cố, hỗ trợ học viên, tắt khẩn cấp, đóng lớp; chọn **giảng viên và đợt thử** | Buổi thật hỏng vì không ai biết việc của mình; không tắt được nhanh khi có sự cố | R0 | C 1 ngày; O 1 giờ chốt; GV 30 phút | C + O + GV |
| G7 | **Chữ xóa tài khoản giảng viên (Q10) vào mã và trang công khai:** `AccountDetailScreen.tsx` tách "giảng viên" và "quản trị"; đoạn dành cho giảng viên ở `delete-account.html`; chữ ⚑ cần người có chuyên môn (mốc 7 ngày so Nghị định 13/2023 và Luật 2025; giữ mã yêu cầu và số đếm; giữ nội dung đã duyệt dưới tên khác; lối xóa web cho Play) | Giảng viên thật bấm xóa mà màn học viên chỉ bảo "liên hệ Owner"; trang công khai hứa sai | R3 (xóa dữ liệu, pháp lý) | 0,5 ngày C; O ký "đã chốt" từng mục | C + O |
| G8 | **Kiểm máy thật phía web:** Lớp của tôi, Thông báo, "Vào phòng học" (mở link ngoài) trên iPhone iOS 15.8 (Safari), Android Chrome; trợ năng cơ bản | Trắng màn hoặc mất nút trên iOS 15 (INC-001) mà cổng tĩnh không thấy | R1 | C lập danh sách 0,5 ngày; O 20–30 phút | C + O |
| G9 | **Owner Day riêng cho lớp:** Owner tạo đợt thật, GV dán link, ghi danh 1–2 tài khoản thân tín, chạy một buổi thử; duyệt chữ NHÁP còn lại (LC2 7 điểm khác, dấu "NHÁP" trong mã) | Phát hiện lỗi vận hành ngay lúc có học viên thật | R2 | O 1,5–2 giờ; C 0,5 ngày trước và sau | O + GV + C |

### 7.B Nên có (cho Mức 2, hoặc làm Mức 1 an toàn hơn)
| # | Khoảng trống | Rủi ro nếu bỏ qua | Tầng | Công sức | Ai |
|---|---|---|---|---|---|
| G10 | **LC1b thư lớp:** bản vẽ và chữ thư (cổng thiết kế, Owner duyệt) → migration (hàng gửi, claim/mark, hạn mức) → Edge `class-notify` + Resend → **chọn bộ hẹn giờ** (đề xuất `pg_cron` + `pg_net` nếu có sẵn trên project; dự phòng lịch GitHub Actions; cần Owner cho phép **đọc** danh sách extension) → rehearsal → rà soát R3 độc lập → áp → thử thư tới hộp thư Owner; Owner tạo địa chỉ gửi riêng ở Resend và viết dòng vào `privacy.html` (hướng dẫn có sẵn) | Hủy/đổi buổi chỉ báo trong app; học viên không mở app không biết (Owner đã quyết "hệ thống tự gửi"); `needs_learners_notified` phải xác nhận tay | R3 | ~8 ngày SA/C + 1 ngày rà soát; O 45 phút | C + SA + mca + O |
| G11 | **Tệp `.ics` và dòng nhắc trong "Lớp của tôi"** (Blob, không link phòng họp trong tệp; `SEQUENCE` theo revision) | Học viên phải tự ghi lịch; trên iOS 15 hành vi tải tệp CHƯA CHẠY | R1 | 1,5–2 ngày SA; bản vẽ nhỏ | SA + O duyệt vẽ |
| G12 | **Đo hiệu quả vận hành pilot:** dùng "Góp ý" trong app (`src/feedback/`) và nhật ký Owner; không thêm sự kiện đo mới (đo lường ẩn danh là P1-1 riêng) | Không biết pilot có tốt không | R0 | 0,5 ngày C | C |
| G13 | **Khóa chỉ hiện đúng chỗ:** kiểm tra rằng người chưa được ghi danh không thấy mục lớp nào, thông báo lỗi vào phòng nêu giờ mở (đã có mã lỗi riêng ở thiết kế); bổ sung trợ năng (`role="status"`) nếu thiếu | Học viên bối rối khi bấm sớm | R1 | gộp G3, G8 | SA |
| G14 | **Giảng viên thấy sĩ số mà không thấy tên** (`hidden_count`): nói rõ quy trình giảng viên điểm danh miệng; Owner có danh sách đủ | Giảng viên không biết dạy ai | R0 | gộp G6 | C |
| G15 | **Xác nhận Data safety:** ghi rõ tính năng web-only nên khai báo Android không đổi; nếu muốn hiện lớp trên Android thì phải khai lại | Khai sai Data safety | R3 (hồ sơ Play) | 0,2 ngày | C + O |

### 7.C Có thể sau
| # | Khoảng trống | Ghi chú |
|---|---|---|
| G16 | Nhận xét sau buổi, bài tập, đồng ý ghi hình từng học viên, bản xem lại (YouTube unlisted), mốc thời gian và ảnh cắt, extension ghi hình (thiết kế 25–26/11, LC4–LC6) | Cần mã mới, bản vẽ, chữ đồng ý, kế hoạch R3; làm khi có đợt thật và nhu cầu thật |
| G17 | Thu phí: PT 1-1 trả phí, Play Billing hoặc ngoại lệ chính sách ⚑, pháp nhân bán, hoàn tiền, hóa đơn/thuế | Giai đoạn 4 của kế hoạch chủ; không có trong 1.0 |
| G18 | Hiện lớp trong app Android (native) | Cần kiểm chính sách Play về dịch vụ trực tiếp ⚑, cập nhật Data safety, bản RC mới |
| G19 | Trang giới thiệu/đăng ký lớp, danh mục lớp, "Chọn lọc" | Owner: "Chọn lọc" làm sau 1.0; trang đăng ký chỉ có ý nghĩa khi có thanh toán hoặc nhiều lớp |
| G20 | Đẩy web, thông báo cục bộ Android, Zalo/SMS | Đã hoãn ở thiết kế LC1; Zalo/SMS tốn phí và thêm bên xử lý dữ liệu |
| G21 | Các điểm thấp còn lại của LC3 (chỉ mục khi quét audit lớn; chặn đề xuất mới khi đã duyệt xóa; L8 trợ năng) | Ghi ở `plans/backlog/` |

## 8. Điều kiện vận hành, xung đột lịch và khuyến nghị

### 8.1 Điều kiện vận hành (ai làm gì, trong điều kiện nào)
| Chủ đề | Quy định đề xuất cho Mức 1 | Còn thiếu / ghi chú |
|---|---|---|
| **Ai mở lớp** | **Owner** tạo đợt trong tab "Lớp trực tuyến" (loại nhóm, `max_learners` ≤ 8, 4 buổi, múi giờ `Asia/Ho_Chi_Minh`) và gán giảng viên; đề xuất lớp của giảng viên (LC2) **giữ tắt** ở Mức 1 | Chọn giảng viên và đợt: câu hỏi Q4 |
| **Lịch** | Giờ cố định theo đợt; giảng viên thêm/dời buổi **≥ 24 giờ** trước giờ cũ, dưới mức đó bị chặn có mã lỗi giải thích; Owner làm được mọi lúc (hủy sát giờ ghi `late_notice`); trùng giờ của cùng giảng viên bị chặn | Ai cập nhật lịch khi giảng viên bận: Owner (quy trình G6) |
| **Link họp (nền tảng nào)** | **Repo không quy định một nền tảng.** Quyết định Owner 25/11: dùng cả Zoom và Meet tùy buổi; chưa có gói ghi hình. MCY **không tạo phòng họp**: giảng viên dán link `https://` hợp lệ (kiểm bằng `mcy_live_meeting_url_ok`: chặn IP, `localhost`, userinfo, ký tự lạ) vào từng buổi; học viên chỉ lấy link qua máy chủ trong cửa sổ 15 phút trước đến 30 phút sau buổi (giảng viên/Owner lấy bất cứ lúc nào). Đề xuất Mức 1: **một nền tảng và một link cố định cho cả đợt** (giảng viên chọn nền tảng đã quen) để giảm nhầm; **không ghi hình** (chưa có đồng ý ghi hình) | Gói miễn phí của Zoom/Meet có giới hạn thời lượng họp nhóm ⚑ **cần Owner/giảng viên kiểm đúng gói đang dùng**; ai có link vẫn vào được và có thể chuyển tiếp (Owner đã chấp nhận rủi ro tương tự cho link unlisted) |
| **Nhắc** | Trong app: "Ngày mai có buổi" chỉ sinh ra khi học viên mở web và đã bật "Nhắc lịch lớp". **Mức 1: giảng viên hoặc Owner nhắn tay trước buổi 24 giờ** (Zalo/email). Mức 2: thư tự động (G10) | Đây là khoảng trống G10/G11 |
| **Hủy / đổi** | Đổi/hủy buổi hiện trong app cho học viên còn quyền (luôn, không cần đồng ý). **Mức 1: Owner nhắn tay thêm.** Đợt bị hủy qua LC3: Owner phải tick "đã báo học viên" (`needs_learners_notified`) cho tới khi LC1b chạy | Không hoàn tiền vì miễn phí; chính sách vắng/hủy thu phí (24/2 giờ) **chưa chốt**, để giai đoạn 4 |
| **Xử lý sự cố** | Link sai/hỏng: giảng viên sửa link trong workspace (không cần học viên làm gì); giảng viên vắng: Owner hủy buổi (ghi lý do mã); học viên bị từ chối vào phòng (ngoài cửa sổ/hết quyền): thông báo nêu giờ mở, liên hệ Owner; **tắt khẩn cấp**: Owner bấm công tắc "Lớp trực tuyến" trong tab Owner (học viên và giảng viên nhận `{enabled:false}`, dữ liệu giữ nguyên); sự cố dữ liệu: dừng, ghi nhật ký, báo theo `privacy.html` mục bảo mật | Cần runbook một trang (G6) và **diễn tập tắt/bật** trên staging mới |
| **Hỗ trợ học viên** | Kênh hỗ trợ là email của Owner (PRODUCT_DECISIONS); trả lời ≤ 2 ngày làm việc; hướng dẫn "Lớp của tôi" nằm ở đâu, vì sao chưa thấy nút "Vào phòng học" | Cần trang/nội dung hướng dẫn ngắn Owner gửi kèm lời mời |
| **Quyền riêng tư (danh sách người tham gia)** | Học viên khác không thấy nhau; giảng viên chỉ thấy **tên hiển thị** của học viên có `teacher_sharing` hiện hành (còn lại chỉ thấy số `hidden_count`); Owner thấy đủ; link họp không có trong thông báo, thư, `.ics`, nhật ký; thông báo chỉ chứa mã và mốc giờ (chữ dựng lúc đọc); thông báo giữ 90 ngày; xóa tài khoản học viên xóa thông báo, hàng gửi, tùy chọn, quyền | Chữ phải có trong `privacy.html` (G1); số "90 ngày" và "30 ngày" lấy từ thiết kế LC1, kiểm lại bằng đọc migration trước khi ghi vào chính sách |
| **Xóa tài khoản giảng viên (LC3)** | Giảng viên tự gửi yêu cầu; Owner xử lý **mục tiêu 7 ngày** (không phải hạn cứng trong mã); còn đợt chờ/đang diễn ra hoặc đề xuất lớp chờ duyệt thì **chưa xóa được**; đợt cũ hiện "Giảng viên MCY"; Owner xem và chuyển nội dung trước khi duyệt (LC3d) | Chữ Q10 vào mã (G7); thử 2 phiên thật (G3); `sync_content_snapshot` khi cần (Owner yêu cầu) |
| **Thư Resend (LC1b)** | Địa chỉ gửi riêng thuộc domain đã Verified, khác `MCY_TEACHER_INVITE_FROM`; không dán khóa vào chat/tài liệu/mã; công tắc 3 lớp (env, cờ DB, từng loại) mặc định tắt; giờ yên lặng 21:30–07:00 cho thư (đổi/hủy sát giờ gửi ngay); 3 thư/người/ngày, 50/ngày toàn hệ thống | Owner tự làm theo hướng dẫn; dòng `privacy.html` do Owner viết |
| **Data safety / Play** | Tính năng web-only ⇒ không đổi khai báo Android (G15, CHƯA XÁC NHẬN với Console); recheck YouTube, ảnh GV, chứng chỉ, đo lường như đã có trong P2-2 | Nếu sau này hiện lớp trên Android: khai lại |
| **Chữ pháp lý ký** | Owner ký: đoạn lớp trong `privacy.html`/`terms.html`, Q10 xóa tài khoản giảng viên, dòng Resend; Owner đã quyết (3/12) chưa cần luật sư cho 1.0 và tự chịu rủi ro | Lớp trực tiếp tạo rủi ro thương tích thể chất và tư vấn sức khỏe **lớn hơn** bài video: nên nhắc Owner xác nhận lại rủi ro riêng cho phần lớp (Q6) |

### 8.2 Xung đột lịch với kế hoạch chủ
Kế hoạch chủ (đã duyệt 17/12, mục 6) đóng băng tính năng mới tới hết M1; M1 = nộp Production ngay khi đủ 14 ngày Closed testing (sớm nhất ~7/1 nếu đủ 12 người trước 24/12; thực tế đầu–giữa 2/2027), phát hành **trước 3/2 hoặc sau 15/2** (Tết ~6/2/2027), sẵn sàng nội bộ 15/1. Đường găng: tuyển tester (Owner) → đồng hồ 14 ngày; B1 (Owner đã chọn 17/12) và đo lường P1-1 chạy song song. Lớp trực tuyến hiện ở diện "giữ nguyên, công tắc tắt".

Các sự kiện làm lịch lớp phức tạp: (a) công tắc bật/tắt ở DB, **không phải bản phát hành**, nên tách được khỏi `versionCode`; (b) mã lớp là mã web chung bundle với RC (tắt ở native); (c) Edge lớp dùng chung tệp với B1 (hằng số địa chỉ) và `owner-control-plane` (tệp nóng); (d) `privacy.html` 0.8 đã cần cho đo lường và hồ sơ Play; (e) **Owner là nút cổ chai**: trong 24/12–14/1 Owner đã có tuyển tester, RC1, 13 câu B1 + 13 mục Dashboard, 12 câu hồ sơ Play, kiểm kê nội dung 5–6 giờ, Owner Day #1; (f) Tết làm buổi học trực tiếp khó xếp từ ~5/2 đến ~14/2.

### 8.3 Ba phương án xếp lịch
| | **A — Ra cùng 1.0, hạn chế** | **B — Phát hành ngay sau M1 (trong M2)** | **C — Làm trước, bật sau** |
|---|---|---|---|
| Ý | Hoàn thiện Mức 1 ngay trong giai đoạn 1–2 và **bật cùng tuần ra mắt 1.0** | Dừng mọi việc lớp tới hết M1; sau đó mới lên kế hoạch con, làm và bật | **Dùng thời gian chờ 14 ngày** để làm nốt phần chuẩn bị (tắt), đưa vào production ở dạng **công tắc tắt** trong B1, **bật Mức 1 sau khi M1 ổn định 7 ngày**; Mức 2 tiếp theo |
| Ngày bật Mức 1 | ~ tuần ra mắt: ~28/1–3/2 nếu ra mắt trước Tết, kẹt Tết; hoặc ~22/2 nếu ra mắt sau Tết | Sau 15/2: thực tế ~**cuối 3 đến 4/2027** (cần 8–10 tuần từ lúc bắt đầu) | **~22/2–8/3/2027** (7 ngày sau M1; tránh tuần Tết) |
| Ngày bật Mức 2 (thư, `.ics`) | Sau Mức 1 2–4 tuần: ~đầu–giữa 3/2027, nhưng LC1b ~8 ngày làm trong lúc Claude còn lo RC2/đo lường/B1 | ~5–6/2027 | ~3–4 tuần sau Mức 1: ~cuối 3–giữa 4/2027 (LC1b làm sẵn ở dạng tắt trong cửa sổ chờ) |
| Tác động lên **ngày ra mắt M1** | Không trực tiếp (công tắc DB), nhưng **có thể lùi 3–7 ngày**: (i) chữ lớp trong `privacy.html` 0.8 chờ Owner ký có thể giữ cả 0.8 và Play; (ii) cùng sửa Edge nóng với B1; (iii) lỗi lớp xuất hiện đúng lúc Play xem xét/phát hành theo bậc làm mất tập trung | Không (0) | **~0**, miễn tuân thủ điều kiện 8.4 (không gộp mã giao diện vào cửa sổ RC1/RC2; tách đoạn chữ lớp khỏi `privacy.html` 0.8) |
| Rủi ro | Cao nhất: người thật + bản ra mắt + Tết cùng lúc; vận hành thủ công dồn vào Owner; B1 và lớp cùng đổi Edge; kiểm máy thật gấp | Thấp cho M1; nhưng Owner chờ lâu (trên 3 tháng từ nay), tính năng nằm im, mã cũ lệch dần; Owner chú ý chuyển sang M2 (nhắc tập, tăng trưởng) nên lớp dễ bị đẩy tiếp | Trung bình-thấp: rủi ro chính là "làm dở dang" nếu Owner không duyệt kịp bản vẽ LC1b; bù bằng quy tắc gộp và quyền tắt |
| Công sức Owner | ~8–10 giờ dồn vào 24/12–5/2 (cạnh khoảng 15–20 giờ việc đường găng) | ~8–10 giờ rải trong 3–4/2027 (cạnh việc M2) | ~2–3 giờ trong 12–1 (quyết định, ký chữ, tài khoản thử) + ~5–6 giờ trong 2–3/2027 (Owner Day lớp, mời, chăm pilot) |
| Công sức agent | ~10 ngày dồn vào cửa sổ đang bận B1/đo lường/RC2 | ~10 ngày sau M1 (không tranh chấp) | ~10 ngày rải: phần không đụng RC làm sớm (vá, rehearsal, quy trình, LC1b dạng tắt) |
| Hợp với lịch Tết/Owner | Kém | Tốt cho M1, kém cho Owner | Tốt |

### 8.4 Khuyến nghị: **Phương án C**, có điều kiện
**Làm phần chuẩn bị ngay trong cửa sổ chờ 14 ngày, đưa vào production ở dạng tắt qua B1, bật Mức 1 sau khi M1 ổn định 7 ngày.**

Lý do: (1) đường găng của M1 là tuyển tester và đồng hồ 14 ngày; trong lúc chờ, Claude và sub-agent có công suất rảnh, còn Owner thì không, nên C dùng đúng công suất rảnh và **xin ít giờ Owner nhất trong giai đoạn bận nhất**; (2) công tắc DB tách việc "mã đã có và đã áp" khỏi "người dùng thấy", nên không buộc việc phát hành Play; (3) đưa chuỗi migration LC vào production **qua B1, không thêm một lượt cutover**; (4) vá G4/G5 và thử thật G3 làm trước khi có người thật giảm rủi ro R3 mà không phụ thuộc ngày ra mắt; (5) tránh Tết cho buổi học đầu tiên; (6) A dồn cùng lúc mọi thứ vào đúng khoảng Owner và đường găng căng nhất và có nguy cơ làm lùi ngày ra mắt, còn B làm Owner chờ thêm ~2 tháng mà không tiết kiệm được gì cho M1.

**Điều kiện đi kèm (ngoại lệ đóng băng có điều kiện, cần Owner duyệt riêng):**
1. Chỉ **vá lỗi, kiểm thử, tài liệu, quy trình và LC1b dạng tắt**; không thêm bề mặt mới cho học viên thấy khi công tắc tắt.
2. **Quy tắc gộp mã:** mã giao diện/Edge/migration lớp **không gộp vào `main` trong 5 ngày trước mỗi lần dựng RC** (RC1 đã gần; RC2 ~14/1); migration và Edge đi theo B1, một người viết tệp Edge nóng một lúc; mọi gộp phải qua `check:quick`, `test:unit`, `check:ios15`.
3. **Đoạn chữ lớp trong `privacy.html` tách khỏi 0.8:** nếu Owner ký xong trước ~10/1 thì gộp vào 0.8; nếu không thì để cho bản 0.9 vào đúng ngày bật, **không để chữ lớp giữ privacy 0.8 hoặc hồ sơ Play**.
4. Mọi thao tác ghi live (áp migration, deploy Edge, đặt biến Edge, tạo đợt, ghi danh, thư thử, xóa dữ liệu mẫu) có **yêu cầu riêng của Owner và biên nhận**; việc thử thật làm ở staging mới của B1.
5. **Ngày bật không tự động:** Owner tự bấm công tắc sau khi bảy tiêu chí "sẵn sàng bật" ở mục 9 (giai đoạn L3) đều đạt; nếu M1 lùi, ngày bật lùi theo.

Kịch bản thay thế: nếu Owner **không** cho ngoại lệ đóng băng, chuyển sang B và bắt đầu giai đoạn L1 ngay sau khi phát hành M1.

## 9. Kế hoạch theo giai đoạn (theo phương án C)
Ngày là ước tính, đo từ 18/12/2026; phụ thuộc ngày ra mắt M1 và Tết ~6/2/2027. Mỗi gói có kế hoạch con riêng khi bắt đầu.

| Giai đoạn | Việc | Xong khi (đo được) | Cổng | Ghi live? (cần Owner yêu cầu) |
|---|---|---|---|---|
| **L0** 18–31/12 | Owner trả lời mục 12 (14 câu); Owner đọc, duyệt kế hoạch này; Claude cập nhật `PLAN.md` dòng 24 | Mỗi câu có đáp án ghi vào mục Progress | Duyệt của Owner | Không |
| **L1** 24/12–14/1 (không đụng RC) | G5 sửa rehearsal đỏ và chạy lại toàn bộ; G4 viết migration vá (cục bộ); G6 quy trình vận hành (bản nháp); G1 nháp chữ lớp; G7 chữ Q10 (nháp mã, **chưa gộp**); bản vẽ LC1b và nút lịch lên canvas (cổng thiết kế); G12; G15 | 49 rehearsal PASS (trừ các đỏ có lý do ghi); rehearsal vá PASS; rà soát độc lập (mca/Codex) "OK TO APPLY"; bản vẽ đã gửi Owner; `check:quick` PASS | PGlite rehearsal; rà soát R3 độc lập | Không |
| **L2** 14/1–ngày ra mắt M1 | **Đưa vào môi trường thật ở dạng tắt:** (a) cutover B1 mang chuỗi LC + vá G4 vào production; (b) LC1b: migration và Edge `class-notify` dạng tắt, áp trước ở **staging mới** rồi production; (c) thử thật theo vai và hai phiên (G3) với trần Owner duyệt; (d) đọc lại quyền hiệu lực (kể cả `TRUNCATE`, `PUBLIC`) và **trạng thái công tắc: tất cả TẮT**; (e) gộp mã vá và chữ Q10 sau khi RC2 đã dựng; (f) Owner ký G1, G7; (g) G8 kiểm máy thật; (h) dọn dữ liệu mẫu; (i) Owner Day lớp (G9) | Biên nhận cho từng lần ghi live; bản đọc lại: ACL/RLS đúng, 0 đợt mẫu, `enabled`, `in_app_enabled`, `email_enabled`, `teacher_proposals_enabled`, biến Edge đều TẮT (hoặc đúng giá trị ghi trong biên nhận); ma trận vai PASS với JWT thật; hai phiên: 0 lỗi thô | Rehearsal PGlite → Playwright (`live-classes-learner`, `my-classes`, `notifications-ui`, `owner-live-classes`, `teacher-live-classes`, `owner-teacher-deletion`) → **đọc lại quyền thật** → **thử staging thật** → **Owner Day** | **Có**, từng bước: áp migration, deploy Edge, đặt biến Edge (Owner tự đặt), tạo đợt thử, ghi danh tài khoản thử, xóa mẫu, gửi thư thử |
| **L3** M1 + 7 ngày ổn định (~22/2–8/3/2027) | **Bật Mức 1** theo cách bật an toàn (dưới); mời ≤ 8 học viên; chạy 4 buổi | Tiêu chí Mức 1 (mục 2) đạt: 4/4 buổi diễn ra; mỗi người lấy link đúng cửa sổ; 0 lỗi thô; 0 sự cố riêng tư; hỗ trợ ≤ 2 ngày; Owner nói "đạt" | Cổng "sẵn sàng bật" (xem dưới) | **Có**: Owner tự bấm công tắc; ghi danh |
| **L4** ~3–4 tuần sau L3 | **Bật Mức 2:** LC1b thư (Owner đặt địa chỉ gửi và biến; thử thư tới hộp thư Owner; SPF/DKIM PASS; hạn mức), `.ics`, dòng nhắc (G11); mở thêm đợt/học viên | Tiêu chí Mức 2 (mục 2) | R3 độc lập cho LC1b; thử iOS 15 + Android với `.ics` | **Có**: bật `email_enabled`, secrets, hẹn giờ |
| **L5** sau M2 | G16–G21 theo nhu cầu và quyết định Owner (thu phí là giai đoạn 4 của kế hoạch chủ) | — | Mỗi gói có kế hoạch riêng | — |

### 9.1 Cổng "sẵn sàng bật" (ngay trước L3)
1. M1 đã phát hành và 7 ngày theo dõi không có sự cố nghiêm trọng (vitals Play, lỗi đăng nhập).
2. Mọi khoảng trống nhóm A đóng (G1–G9), mỗi mục có bằng chứng.
3. Biên nhận đọc lại gần nhất (≤ 7 ngày) cho quyền hiệu lực và trạng thái công tắc.
4. Quy trình vận hành đã được Owner và giảng viên đọc; đã diễn tập **tắt rồi bật lại** một lần.
5. Danh sách học viên pilot (≤ 8) và đợt đã tạo ở trạng thái Mở; link họp đã dán và kiểm.
6. Owner đã ký chữ lớp (G1) và Q10 (G7) và chữ đã **lên web** (privacy 0.8 hoặc 0.9).
7. Owner sẵn sàng nhắn tay trước mỗi buổi (Mức 1).

### 9.2 Cách bật công tắc an toàn từng bước (mỗi bước ghi live cần Owner yêu cầu và đọc lại)
Công tắc hiện có (tên theo mã): DB `private.mcy_live_settings.enabled` (lớp trực tuyến, tab Owner có nút bật/tắt `live_settings_set`), DB `teacher_proposals_enabled` (LC2), DB `private.mcy_notify_settings.in_app_enabled` và `email_enabled`; biến Edge `MCY_LIVE_CLASSES_ENABLED`, `MCY_LIVE_TEACHER_PROPOSALS_ENABLED`, `MCY_LIVE_TEACHER_DELETION_ENABLED`, `MCY_CLASS_EMAIL_ENABLED` (tên nháp). Agent **không** tự bật; Owner bấm trong phiên của Owner.
1. **Trước:** đọc lại (chỉ-đọc) trạng thái từng công tắc và ACL; ghi vào biên nhận. Đợt thử ở trạng thái Mở, 0 ghi danh.
2. **Bật `enabled` (DB)** bằng nút trong tab Owner. Đọc lại bằng ba vai: học viên chưa ghi danh thấy rỗng; giảng viên chỉ thấy đợt của mình; Owner thấy tất cả.
3. **Ghi danh một tài khoản thử nội bộ** → "Lớp của tôi" hiện; nút "Vào phòng học" bị từ chối ngoài cửa sổ và mở được trong cửa sổ; **thu hồi** quyền → mất ngay.
4. **Buổi thử nội bộ** (Owner, giảng viên, một người thân tín): dời một buổi → thông báo "đổi giờ" hiện; hủy một buổi thử → thông báo "hủy" hiện; kiểm nhật ký không có link họp.
5. **Mời nhóm pilot** (≤ 8, có `max_learners` làm trần cứng); `in_app_enabled` giữ bật. `teacher_proposals_enabled` và `email_enabled` **giữ tắt**.
6. **Theo dõi** mỗi buổi 5 phút sau giờ bắt đầu (Owner đọc nhật ký lấy link và nhắn học viên nếu ai chưa vào). Tuần đầu đọc nhật ký mỗi ngày.
7. **Dừng ngay nếu** có lỗi thô tới người dùng, giảng viên thấy tên học viên chưa đồng ý, link họp lộ ngoài danh sách: Owner tắt `enabled`; dữ liệu giữ nguyên; sửa bằng migration tiến, **không `supabase db push`, không `drop`** bảng có dữ liệu.
8. **Mức 2:** đặt địa chỉ gửi và biến thư (Owner), thử một thư tới hộp thư Owner, kiểm SPF/DKIM = PASS, rồi mới bật `email_enabled`; luôn bật theo từng loại.

## Bảo mật
- Không có bí mật trong tài liệu này. Khóa Resend, bí mật hẹn giờ, khóa service-role: chỉ Owner đặt trong Supabase; không vào chat, mã, tài liệu, nhật ký.
- Mọi bảng mới ở `private` với RLS bật, không quyền bảng cho `anon`/`authenticated`/`service_role`/`PUBLIC` (kể cả `TRUNCATE`); RPC `security definer`, `search_path` rỗng, EXECUTE chỉ `service_role`, danh tính kiểm lại bên trong; xung đột nghiệp vụ `PT409`, không dùng `40001`/`40P01` (INC-002). Quyền hiệu lực phải **đọc lại sau khi áp**, không chỉ tin chính sách.
- Link họp là dữ liệu nhạy cảm vừa phải: chỉ qua RPC kiểm quyền, không vào snapshot công khai, thông báo, thư, `.ics`, nhật ký hay thông báo lỗi; lỗi "không được xem" giống nhau cho buổi không tồn tại và buổi không thuộc quyền.
- Thử thật ghi dữ liệu: dùng tài khoản hư cấu, trần số dòng do Owner duyệt, có kế hoạch dọn; không tái dùng thử nghiệm native 13–14/10; không trộn với dữ liệu production (làm ở staging mới của B1).
- Thư: không token đăng nhập trong đường dẫn, không tên người nhận ở tiêu đề, không chữ tự do của giảng viên; Resend 429 thì dừng cả lượt, không gửi dồn.
- Không thư viện mới (tạo `.ics` bằng mã nội bộ có test).

## Hoàn tác
- **Bản này (R0):** xóa tệp kế hoạch là xong.
- **Khi thực hiện:** tắt nhanh bằng `mcy_live_settings.enabled` (và `in_app_enabled`, `email_enabled`); gỡ biến Edge tương ứng; migration chỉ mở rộng (expand-only), quay lại bằng migration tiến (guard md5 hai đầu, như `2026-12-11-lc3-c1-rollback.sql`); không `drop` bảng có dữ liệu khi chưa có bản sao; nhật ký `audit_events` đã ghi không xóa.
- **Giới hạn:** thư đã gửi không thu hồi được; bản đồng ý đã ghi vẫn nằm trong `consent_events`; xóa tài khoản giảng viên đã thực thi không hoàn tác.

## Cách thử
Dành cho Owner, bằng lời thường, sau khi giai đoạn tương ứng xong (hiện chưa có gì để bấm):
1. **Bây giờ:** đọc mục 1.1 (Mức 1/Mức 2), mục 8.3–8.4 (ba phương án và khuyến nghị) và trả lời mục 12.
2. **L2:** tạo một tài khoản học viên thử và một tài khoản giảng viên thử; trên Preview, đăng nhập học viên thử, mở Cá nhân → "Lớp của tôi" khi chưa được ghi danh (phải không thấy), rồi nhờ tôi hoặc tự ghi danh trong tab "Lớp trực tuyến"; thử nút "Vào phòng học" sớm hơn 15 phút (phải bị từ chối kèm giờ mở) và đúng giờ; thu hồi quyền và tải lại (phải mất).
3. **L2:** đổi giờ một buổi trong workspace giảng viên và xem chuông thông báo của học viên; thử hủy buổi sát giờ (giảng viên bị chặn, Owner hủy được).
4. **L2:** thử trên iPhone iOS 15.8 và Android Chrome: mở web, đăng nhập, "Lớp của tôi", "Thông báo", mở link họp.
5. **L3:** chạy buổi thử và buổi thật theo mục 9.2.

## Lệnh kiểm
- Bản này: `npm run check:plan plans/active/2026-12-18-live-classes-to-end-users.md`.
- Mỗi gói về sau: `npm run check:quick`; `npm run test:unit` (đã gồm `test:live-classes`, `test:live-proposals`, `test:teacher-deletion`, `test:notifications`, `test:owner-live-classes-ui`, `test:live-proposals-ui` và các bộ client); `npm run check:ios15` trước mọi push; rehearsal PGlite liên quan (`MCY_PGLITE_MODULE_PATH=<thư mục tạm> npm run test:entitlements-cohorts-rehearsal` và các tệp `tests/lc1a-notifications-rehearsal.cjs`, `lc2-teacher-proposals-rehearsal.cjs`, `teacher-deletion-rehearsal.cjs`, `lc3d-content-rehearsal.cjs`, `teacher-collaboration-rehearsal.cjs`); Playwright (Windows: `MCY_PLAYWRIGHT_CHANNEL=msedge`, `--timeout=90000`) cho `live-classes-learner`, `my-classes`, `notifications-ui`, `owner-live-classes`, `teacher-live-classes`, `owner-live-proposals`, `teacher-live-proposals`, `owner-teacher-deletion`, `learner-ux`, `consent-policy`; sau khi áp staging: đọc lại catalog quyền (skill `mcy-supabase-rollout`) và thử bằng JWT thật theo vai.
- Quy tắc: báo PASS / FAIL / CHƯA CHẠY với lệnh, môi trường và commit; fixture, PGlite và Docker cục bộ **không** chứng minh RLS, ghi có xác thực, thiết bị, TalkBack hay iOS.

## Rủi ro còn lại
- Trạng thái "đã áp staging" của F0/LC0/LC1a/LC2/LC3 chỉ dựa vào ghi chú trong kế hoạch; **CHƯA XÁC NHẬN** bằng bản đọc lại độc lập hoặc biên nhận. **CHƯA XÁC NHẬN** thêm: (a) giá trị hiện tại của từng công tắc DB và biến Edge (đặc biệt `MCY_LIVE_TEACHER_PROPOSALS_ENABLED`, và mâu thuẫn "`in_app_enabled` bật 13/12" so với PLAN §4 "tắt"); (b) LC2 đã áp và giá trị của nó; (c) `sync_content_snapshot` đã chạy chưa; (d) Owner đã tạo địa chỉ gửi riêng ở Resend chưa; (e) bản vẽ LC1b/`.ics` đã ở canvas chưa (không đọc canvas); (f) gói Zoom/Meet và giới hạn thời lượng của Owner/giảng viên; (g) chính sách Google Play cho lớp trực tiếp và dịch vụ 1-1 ⚑; (h) khai báo Data safety Android có đổi không.
- **CHƯA CHẠY:** JWT thật theo từng vai; hai phiên song song thật trên staging cho LC0/LC1a/LC3 (LC3 chỉ có Docker cục bộ); iPhone iOS 15.0 và 15.8 cho màn lớp/thông báo; Safari, Android Chrome; TalkBack; tệp `.ics` trên iOS 15; Edge deploy kiểm 401/JWT sau B1; `sync_content_snapshot`; thư thật.
- Rehearsal PGlite không nằm trong CI và có một tệp đỏ (`teacher-collaboration-rehearsal.cjs`); đến khi sửa, bằng chứng chính của phần cộng tác giảng viên bị thiếu.
- Nhắc trong app chỉ sinh khi mở app; bản Mức 1 phụ thuộc Owner/giảng viên nhắn tay; nếu quên, học viên có thể vắng buổi.
- Rủi ro vật lý và sức khỏe của lớp trực tiếp (yoga có người hướng dẫn qua video) lớn hơn bài video có sẵn; chữ ⚑ chưa có người có chuyên môn pháp lý xem; Owner đã chấp nhận rủi ro pháp lý chung cho 1.0 (3/12) nhưng chưa nói riêng cho lớp.
- Thu phí ngoài app (chuyển khoản) có thể vướng chính sách Play và nghĩa vụ thuế/hóa đơn ⚑: kế hoạch này giữ **miễn phí** ở Mức 1 để tránh.
- Gộp mã trong cửa sổ RC làm tăng phạm vi thử của RC2; giảm bằng quy tắc gộp ở 8.4.
- Phương án C phụ thuộc Owner duyệt bản vẽ LC1b và chữ pháp lý đúng hạn; nếu chậm, ngày bật Mức 2 lùi theo, Mức 1 vẫn bật được.
- Ước công sức thô ±50%; ngày M1 còn phụ thuộc số tester Owner tuyển được.

## Cần duyệt
Mỗi câu kèm khuyến nghị (đồng ý mặc định nếu Owner nói "theo đề xuất"). Chỉ trả lời, không cần làm gì trước khi nói.
1. **Phương án lịch A / B / C?** → **C** (mục 8.4).
2. **Cho ngoại lệ đóng băng có điều kiện** (5 điều kiện mục 8.4: chỉ vá/thử/tài liệu/LC1b tắt; quy tắc gộp mã; tách đoạn chữ lớp khỏi privacy 0.8; mọi ghi live cần yêu cầu riêng; ngày bật do Owner)? → **Có**.
3. **Mức 1 miễn phí, ≤ 8 học viên, 1 giảng viên, 1 đợt nhóm 4 buổi, chỉ web, Owner ghi danh tay, không thu phí trong app** (nếu Owner nhận chuyển khoản ngoài app là việc và rủi ro của Owner ⚑)? → **Đồng ý**, giữ miễn phí cho tới khi chốt pháp nhân bán.
4. **Giảng viên nào và đợt nào chạy thử?** → một giảng viên đã có hồ sơ duyệt và đã đồng ý điều khoản; **một đợt nhóm, 4 buổi, 45 phút**, giờ ngoài tuần Tết. Owner nói tên giảng viên và khung giờ.
5. **Nền tảng họp và ghi hình:** một nền tảng cho cả đợt, một link cố định; **không ghi hình** ở Mức 1. Owner/giảng viên cho biết gói Zoom/Meet đang dùng (giới hạn thời lượng ⚑). → **Đồng ý**.
6. **Chữ pháp lý của lớp** (đoạn `privacy.html`, `terms.html`, Q10 `delete-account.html` và màn học viên): tôi nháp, Owner sửa và ký "đã chốt" từng mục; Owner xác nhận lại việc tự chịu rủi ro pháp lý riêng cho phần lớp trực tiếp, hoặc nhờ người có chuyên môn xem 4 điểm ⚑ của Q10 và phần lớp? → **Tôi nháp; Owner ký; nên nhờ một người có chuyên môn xem nhanh riêng phần lớp nếu có**.
7. **Gộp đoạn chữ lớp vào `privacy.html` 0.8** nếu Owner ký trước ~10/1, nếu không để bản 0.9 vào đúng ngày bật? → **Đồng ý**, không để chữ lớp giữ 0.8 hay Play.
8. **Làm LC1b (thư lớp) trong cửa sổ chờ ở dạng tắt, bật Mức 2 sau Mức 1 3–4 tuần**; Owner tự tạo địa chỉ gửi riêng ở Resend theo hướng dẫn và viết dòng vào `privacy.html`? → **Có**.
9. **Bản Android native tiếp tục ẩn lớp trực tuyến** ở 1.0 và M2 (học viên Android dùng web), xem lại sau khi kiểm chính sách Play? → **Đồng ý**.
10. **Dọn dữ liệu mẫu** (ba "Lớp mẫu" và "Lớp online 1") trước cutover B1 bằng danh sách Owner duyệt từng dòng? → **Đồng ý**; giữ lại nếu Owner muốn dùng làm mẫu cho đợt thật.
11. **Công tắc do Owner tự bấm** (agent không bật), `teacher_proposals_enabled` và `email_enabled` giữ tắt ở Mức 1? → **Đồng ý**.
12. **Cho phép đọc-chỉ danh sách extension của Supabase** (`pg_cron`, `pg_net`) để chọn bộ hẹn giờ LC1b; nếu không có thì dùng lịch GitHub Actions? → **Có**, ưu tiên không thêm hạ tầng.
13. **Thử thật ghi dữ liệu ở G3 với trần** (đề xuất ≤ 30 dòng, 2 học viên giả, 1 giảng viên thử, dọn ngay) trên **staging mới của B1**, không trên production? → **Đồng ý** (cần yêu cầu riêng cho từng lần ghi).
14. **Owner Day riêng cho lớp (~2 giờ)** đặt sau Owner Day #2 và trước ngày bật (khoảng 8–20/2 hoặc đầu 3/2027)? → **Đồng ý**.

## Progress
- [x] 1 Đọc AGENTS.md, PLAN.md (mục 3 dòng 24–25, mục 4), kế hoạch chủ 17/12 (mục 6, 13, giai đoạn 3–4), `OWNER_QUESTIONS_2026-12-10.md` mục C–D, hướng dẫn LC1b, chữ LC3 Q10, các kế hoạch F0/LC0/LC1/LC2/LC3 và kế hoạch con, B1 và đo lường 18/12, migration và Edge và test lớp, `privacy.html`/`terms.html`/`delete-account.html`, PRODUCT_DECISIONS, thiết kế lớp 24/11 (18/12)
- [x] 2 Kiểm kê từng lát và danh sách khoảng trống (mục 6–7), điều kiện vận hành, ba phương án lịch và khuyến nghị (mục 8), kế hoạch giai đoạn và cách bật công tắc (mục 9)
- [ ] 3 Owner trả lời mục 12 (14 câu); người điều phối cập nhật `PLAN.md` dòng 24 theo câu trả lời
- [ ] 4 L0–L1: sửa rehearsal đỏ, vá LC1a, quy trình, nháp chữ, bản vẽ LC1b và nút lịch
- [ ] 5 L2: đưa vào môi trường thật ở dạng tắt (cùng B1), thử thật theo vai, Owner ký chữ, Owner Day lớp
- [ ] 6 L3: bật Mức 1 (Owner tự bấm) và chạy 4 buổi
- [ ] 7 L4: bật Mức 2 (thư, `.ics`)
- Owner chọn "theo đề xuất" cho 14 câu mục "Cần duyệt" ngày 18/12/2026 (chat): phương án C, ngoại lệ đóng băng có điều kiện, Mức 1 theo mục 8.4. Chưa làm bước nào; công tắc vẫn tắt.
