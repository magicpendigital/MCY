# Diễn tập PGlite (rehearsal): chạy tay trước khi áp migration

Các tệp `tests/*-rehearsal.cjs` dựng chuỗi migration của staging trong PGlite (Postgres chạy trong tiến trình Node) rồi thử từng vai: Owner, giảng viên, giảng viên khác, học viên, vai hết hạn, hạn mức, chạy lặp, trigger bất biến, quyền hiệu lực, RLS và `search_path`. Chúng **không nằm trong CI** (`npm run test:unit` không gọi chúng) nên một rehearsal đỏ không ai thấy. Quy tắc áp dụng nằm ở skill [mcy-supabase-rollout](../../.claude/skills/mcy-supabase-rollout/SKILL.md), mục 2; trang này là chỗ duy nhất ghi cách chạy và lần chạy gần nhất.

## Khi nào bắt buộc
- Trước **mọi** migration hoặc thay đổi hàm Edge chạm bảng/RPC mà một rehearsal bên dưới kiểm: chạy tệp liên quan, sửa điều nó tìm ra rồi mới đụng staging.
- Một rehearsal PASS chứng minh logic SQL trong chuỗi giả lập, **không** chứng minh RLS thật, phiên đăng nhập thật, đồng thời thật hay thiết bị.

## Cách chạy (Windows)
1. Cài `@electric-sql/pglite` vào một thư mục tạm ngoài repo (không thêm vào `package.json`): `npm install @electric-sql/pglite` trong thư mục đó.
2. Đặt biến môi trường trỏ tới gói đã cài, ví dụ trong PowerShell: `$env:MCY_PGLITE_MODULE_PATH = "<thư mục tạm>/node_modules/@electric-sql/pglite"`.
3. Chạy một tệp: `node --test tests/chut-lesson-pool-rehearsal.cjs`. Mỗi tệp từ vài giây tới vài phút (ví dụ `ai-budget`). Chạy cả bộ tuần tự mất khoảng 40 phút; chạy 5 tệp song song mất khoảng 12 phút và dùng nhiều bộ nhớ.
4. Ghi PASS / FAIL / CHƯA CHẠY, lệnh và commit vào báo cáo. Không nới assertion để xanh.

## Lần chạy gần nhất
15/12/2026 trên `main` tại `0eec6e7` (Node 26, Windows, PGlite cài trong thư mục tạm): 49 tệp, 45 PASS, 4 FAIL. Bốn FAIL **không do thay đổi nào của ngày hôm nay** (không đổi migration). Ba tệp đầu đã nằm trong [backlog rehearsal đỏ](../../plans/backlog/2026-12-03-red-rehearsals.md); `teacher-collaboration` là mới ghi, chưa tìm nguyên nhân.

| Tệp | Kết quả | Ghi chú |
|---|---|---|
| `account-deletion-rehearsal.cjs` | PASS |  |
| `account-sync-rehearsal.cjs` | PASS |  |
| `ai-budget-rehearsal.cjs` | PASS |  |
| `ai-free-text-consent-rehearsal.cjs` | PASS |  |
| `ai-free-tier-consent-rehearsal.cjs` | PASS |  |
| `ai-layer2-catalog-rehearsal.cjs` | PASS |  |
| `body-status-migration-rehearsal.cjs` | PASS |  |
| `chut-lesson-pool-rehearsal.cjs` | PASS |  |
| `consent-version-0-2-rehearsal.cjs` | PASS 4/4 (24/12/2026, PGlite 0.6.4, Linux) | PL-03 phần 2: migration `20261224081450_consent_terms_0_2_privacy_0_8.sql` (đổi mã đồng ý bắt buộc sang `terms-review-0.2` và `privacy-review-0.8` ở năm hàm máy chủ). Chứng minh: chỉ năm hàm đổi; người còn ở mã 0.1 bị từ chối ở hai hàm lưu check-in, cổng buổi tập và cổng AI; cần cả hai mã mới; drift guard từ chối hàm đã đổi, mã xuất hiện hai lần, hàm thứ sáu và lần chạy thứ hai. Không phải bằng chứng staging thật. |
| `content-display-rehearsal.cjs` | PASS |  |
| `content-foundation-rehearsal.cjs` | PASS |  |
| `content-list-labels-rehearsal.cjs` | PASS |  |
| `content-publication-rehearsal.cjs` | PASS |  |
| `content-review-limit-rehearsal.cjs` | PASS |  |
| `content-review-reading-scope-rehearsal.cjs` | PASS |  |
| `content-review-rehearsal.cjs` | PASS |  |
| `content-share-rehearsal.cjs` | PASS |  |
| `content-transfer-rehearsal.cjs` | PASS |  |
| `course-expert-review-rehearsal.cjs` | PASS |  |
| `early-access-rehearsal.cjs` | PASS |  |
| `entitlements-cohorts-rehearsal.cjs` | PASS |  |
| `feedback-rehearsal.cjs` | PASS |  |
| `glute-region-rehearsal.cjs` | PASS |  |
| `lc1a-notifications-rehearsal.cjs` | PASS 27/27 (2/1/2027, Windows, PGlite 0.6.3) | Thêm migration vá `20270102090000_lc1a_low_findings.sql` (**chưa áp staging**): giảng viên được báo khi lớp tạo cho mình, "còn 1 buổi" tự hủy khi tăng số buổi, lượt dọn bỏ qua dòng đang khóa. Bỏ migration vá thì 6 test đỏ. Không chứng minh được đồng thời. |
| `lc2-teacher-proposals-rehearsal.cjs` | PASS |  |
| `lc3d-content-rehearsal.cjs` | PASS |  |
| `learner-sync-rehearsal.cjs` | PASS |  |
| `learner-write-clean-rehearsal.cjs` | PASS |  |
| `measure-rehearsal.cjs` | PASS 21/21 (19/12/2026, thêm ẩn số nhỏ trong RPC tổng hợp: ô dưới 10 máy và ẩn bù; trước đó 18/18 ngày 18/12) | Bản nháp migration cục bộ P1-1, chưa áp lên staging; chạy lại sau khi đổi tên về phiên bản remote. **Không bắt được deadlock thật**: PGlite chỉ có một kết nối nên mọi giao dịch chạy tuần tự; thứ tự khóa được kiểm tĩnh bằng test "lock order" trong `tests/measure-handler.test.mjs`, còn hai kết nối đồng thời là CHƯA KIỂM tới khi áp staging. |
| `owner-conflict-full-schema-rehearsal.cjs` | PASS |  |
| `owner-conflict-migration-rehearsal.cjs` | PASS |  |
| `owner-contact-copy-log-rehearsal.cjs` | PASS |  |
| `owner-contact-copy-rehearsal.cjs` | PASS |  |
| `owner-roster-rehearsal.cjs` | PASS |  |
| `practice-admission-rehearsal.cjs` | PASS |  |
| `reading-publication-rehearsal.cjs` | PASS |  |
| `reading-web-rehearsal.cjs` | PASS 5/5 (26/12/2026, Linux, Node 22, PGlite 0.6.4) | Migration `20261226083959_reading_web_publication.sql`, **đã áp staging 26/12**: công tắc web, đồng ý phần B 0.2, rút lại có hiệu lực ngay và không tự hiện lại, bản cũ không sống lại, giới hạn ngày không chặn việc tắt, quyền hàm. Chuỗi: LC3 tới `20261222024433`. Người dùng giả. |
| `saved-by-account-rehearsal.cjs` | PASS |  |
| `staff-mfa-rehearsal.cjs` | PASS 7/7 (19/12/2026, sửa B11) | Migration B10 `20261223171903_staff_mfa.sql` (đã áp staging 23/12/2026, phiên bản remote; cùng nội dung đã diễn tập). Bảng `auth.sessions`/`refresh_tokens`/`mfa_amr_claims` là bản mô phỏng theo GoTrue (`authSessionsStub` trong `tests/support/pglite-chain.cjs`, chỉ nạp ở rehearsal này), không chứng minh hành vi GoTrue thật. Không có yếu tố Auth hay token thật: cổng `aal2` được kiểm ở `tests/staff-mfa-guard.test.mjs`. |
| `teacher-certificates-public-rehearsal.cjs` | PASS |  |
| `teacher-certificates-rehearsal.cjs` | PASS |  |
| `teacher-collaboration-rehearsal.cjs` | FAIL | đỏ, **mới ghi 15/12**: "ai free-tier consent: drift in public.record_my_consent (… chain is not supported)" |
| `teacher-consent-versions-rehearsal.cjs` | PASS |  |
| `teacher-control-plane-rehearsal.cjs` | FAIL | đỏ sẵn có (backlog 3/12) |
| `teacher-course-group-rehearsal.cjs` | FAIL | đỏ sẵn có (backlog 3/12) |
| `teacher-course-guidance-rehearsal.cjs` | FAIL | đỏ sẵn có (backlog 3/12) |
| `teacher-deletion-rehearsal.cjs` | PASS |  |
| `teacher-media-agreement-rehearsal.cjs` | PASS 19/19 (25/12/2026: bản 0.1 ghim bằng mã băm vì hợp đồng chung đã sang 0.2; lần trước 21/12/2026, bản đã áp staging 22/12 là `20261222024433`: thêm hàng đợi Owner sau khi rút A — mở việc, quyết định gỡ/giữ, đồng ý lại, hook lỗi được nuốt; chuỗi chuyển sang nền LC3; trước đó 15/15 trên nhánh `claude/tma-server-guard`, 11/11 sau sửa đánh giá bảo mật) | Bản nháp migration cục bộ `20261221100000_teacher_media_agreement.sql` (thỏa thuận tư liệu giáo viên `teacher-media-0.1`), chưa áp lên staging; chạy lại sau khi đổi tên về phiên bản remote. Chuỗi: chuỗi LC3 (nền chung, nội dung, lớp trực tiếp, ghi danh, đề xuất, đường ẩn LC3d) + `20261127031613_teacher_control_plane_rpcs.sql` (tạo hàm kích hoạt được vá) rồi bản nháp. Người dùng và mã băm đều giả. |
| `teacher-portraits-rehearsal.cjs` | PASS |  |
| `teacher-profile-rehearsal.cjs` | PASS |  |
| `teacher-profile-save-send-rehearsal.cjs` | PASS |  |
| `teacher-public-pages-rehearsal.cjs` | PASS |  |
| `teacher-reading-units-rehearsal.cjs` | PASS |  |
| `teacher-reading-new-rehearsal.cjs` | PASS 13/13 (27/12/2026, Linux, PGlite) | Migration `20261227171802_teacher_reading_new.sql` (đã áp staging 27/12): giảng viên tạo bài đọc mới, bỏ nháp chưa gửi, Owner xóa hẳn bài chưa từng hiện |
| `teacher-reading-images-rehearsal.cjs` | PASS 11/11 (28/12/2026, Linux, PGlite; không có Storage thật) | Migration `20261228100409_reading_images.sql` (chưa áp): hình trong bài đọc giảng viên viết, ai được tải, bản bài được nêu hình nào, gửi duyệt cần gì, xóa bài thì xóa hình, lượt dọn |
| `teacher-tracking-rehearsal.cjs` | PASS |  |

## Giữ trang này đúng
`tests/rehearsal-doc.test.mjs` (trong `npm run test:unit`) báo đỏ nếu thêm hoặc xóa một tệp `*-rehearsal.cjs` mà không sửa bảng trên. Kết quả từng dòng là bằng chứng của lần chạy ghi ở trên, không tự cập nhật.

## Chưa làm
- Đưa rehearsal vào CI (cần phụ thuộc phát triển `@electric-sql/pglite`, tăng thời gian CI, và trước hết sửa 4 tệp đỏ). Cần Owner đồng ý nếu đổi workflow.
