# Rehearsal PGlite: đường cơ sở 19/12/2026

## Việc
Chạy toàn bộ `tests/*-rehearsal.cjs` (50 tệp) để có kết quả thật, vì bản nháp migration đo lường ẩn danh tuyên bố 18/18 PASS mà một lần rà soát khác không tái hiện được (`@electric-sql/pglite` MODULE_NOT_FOUND).

## Nguyên nhân MODULE_NOT_FOUND
`@electric-sql/pglite` **không** nằm trong `package.json`/`package-lock.json`; theo [PGLITE_REHEARSALS](../../quality/PGLITE_REHEARSALS.md) phải cài vào thư mục tạm ngoài repo rồi đặt `MCY_PGLITE_MODULE_PATH`. `npm ci` không sửa được. Không thêm phụ thuộc vào repo. Lệnh này không có trong script nào của `scripts/`.

## Môi trường
- Lệnh: `node --test tests/<tệp>-rehearsal.cjs` (từng tệp), `MCY_PGLITE_MODULE_PATH=<tạm>/node_modules/@electric-sql/pglite` (PGlite 0.6.3 cài vào thư mục tạm).
- Node v26.13.0, Windows 11, commit `6d28fd7` (worktree sạch, không đổi src/supabase/tests).
- Vòng 1: 4 tệp song song, hết giờ 300 s; vòng 2: tám tệp hết giờ chạy lại tuần tự, hết giờ 590 s. Thời gian ở vòng 1 bị kéo dài do chạy song song.
- Không gọi mạng, không chạm staging.

## Kết quả: 45 PASS, 4 FAIL, 1 TIMEOUT (tổng 50)

| Tệp | Kết quả | Giây | Ghi chú |
|---|---|---|---|
| `account-deletion-rehearsal.cjs` | PASS | 38 |  |
| `account-sync-rehearsal.cjs` | PASS | 217 |  |
| `ai-budget-rehearsal.cjs` | PASS | 387 | Chạy lại riêng sau khi hết giờ khi chạy song song. |
| `ai-free-text-consent-rehearsal.cjs` | TIMEOUT | 595 | TIMEOUT 590 s: 5/5 ca con PASS, rồi tiến trình không thoát (treo sau ca cuối); hết giờ cả lần song song lẫn lần chạy riêng. Chưa kết luận PASS. |
| `ai-free-tier-consent-rehearsal.cjs` | PASS | 172 | Chạy lại riêng sau khi hết giờ khi chạy song song. |
| `ai-layer2-catalog-rehearsal.cjs` | PASS | 223 |  |
| `body-status-migration-rehearsal.cjs` | PASS | 17 |  |
| `chut-lesson-pool-rehearsal.cjs` | PASS | 180 | Chạy lại riêng sau khi hết giờ khi chạy song song. |
| `content-display-rehearsal.cjs` | PASS | 146 |  |
| `content-foundation-rehearsal.cjs` | PASS | 170 |  |
| `content-list-labels-rehearsal.cjs` | PASS | 76 |  |
| `content-publication-rehearsal.cjs` | PASS | 80 |  |
| `content-review-rehearsal.cjs` | PASS | 36 |  |
| `content-review-limit-rehearsal.cjs` | PASS | 116 |  |
| `content-review-reading-scope-rehearsal.cjs` | PASS | 56 |  |
| `content-share-rehearsal.cjs` | PASS | 103 |  |
| `content-transfer-rehearsal.cjs` | PASS | 170 |  |
| `course-expert-review-rehearsal.cjs` | PASS | 100 |  |
| `early-access-rehearsal.cjs` | PASS | 136 | Chạy lại riêng sau khi hết giờ khi chạy song song. |
| `entitlements-cohorts-rehearsal.cjs` | PASS | 100 | Chạy lại riêng sau khi hết giờ khi chạy song song. |
| `feedback-rehearsal.cjs` | PASS | 27 |  |
| `glute-region-rehearsal.cjs` | PASS | 47 |  |
| `lc1a-notifications-rehearsal.cjs` | PASS | 37 |  |
| `lc2-teacher-proposals-rehearsal.cjs` | PASS | 70 |  |
| `lc3d-content-rehearsal.cjs` | PASS | 134 |  |
| `learner-sync-rehearsal.cjs` | PASS | 145 |  |
| `learner-write-clean-rehearsal.cjs` | PASS | 37 |  |
| `measure-rehearsal.cjs` | PASS | 34 | PASS 18/18 (chạy riêng 31 s, ghi lại đúng với claim). |
| `owner-conflict-full-schema-rehearsal.cjs` | PASS | 34 |  |
| `owner-conflict-migration-rehearsal.cjs` | PASS | 24 |  |
| `owner-contact-copy-rehearsal.cjs` | PASS | 116 |  |
| `owner-contact-copy-log-rehearsal.cjs` | PASS | 103 |  |
| `owner-roster-rehearsal.cjs` | PASS | 150 |  |
| `practice-admission-rehearsal.cjs` | PASS | 63 |  |
| `reading-publication-rehearsal.cjs` | PASS | 139 |  |
| `saved-by-account-rehearsal.cjs` | PASS | 150 |  |
| `teacher-certificates-rehearsal.cjs` | PASS | 154 |  |
| `teacher-certificates-public-rehearsal.cjs` | PASS | 36 | Chạy lại riêng sau khi hết giờ khi chạy song song. |
| `teacher-collaboration-rehearsal.cjs` | FAIL | 48 | FAIL: "ai free-tier consent: drift in public.record_my_consent (it has the 20261003031137 grant-cap body; this chain is not supported)", mã 55000; chuỗi giả lập lệch với migration hiện hành. Đã ghi 15/12, chưa sửa. |
| `teacher-consent-versions-rehearsal.cjs` | PASS | 245 |  |
| `teacher-control-plane-rehearsal.cjs` | FAIL | 44 | FAIL ca 1: "a new migration file appeared: decide whether staging has it and update this chain" (danh sách chuỗi lệch thư mục). Backlog 3/12. |
| `teacher-course-group-rehearsal.cjs` | FAIL | 161 | FAIL: "lesson B is not approved, so the course shows lesson A only" (khẳng định về bài chưa duyệt). Backlog 3/12. |
| `teacher-course-guidance-rehearsal.cjs` | FAIL | 201 | FAIL: tên giảng viên trên bìa khoá học là null, mong đợi "Fictional teacher T" (dòng 141). Backlog 3/12. |
| `teacher-deletion-rehearsal.cjs` | PASS | 268 |  |
| `teacher-portraits-rehearsal.cjs` | PASS | 208 |  |
| `teacher-profile-rehearsal.cjs` | PASS | 230 |  |
| `teacher-profile-save-send-rehearsal.cjs` | PASS | 179 |  |
| `teacher-public-pages-rehearsal.cjs` | PASS | 150 |  |
| `teacher-reading-units-rehearsal.cjs` | PASS | 98 |  |
| `teacher-tracking-rehearsal.cjs` | PASS | 43 |  |

Bốn FAIL trùng đúng với lần chạy 15/12 (`0eec6e7`) và [backlog rehearsal đỏ](../../../plans/backlog/2026-12-03-red-rehearsals.md); không có FAIL mới. Không sửa migration, không nới test.

## Đo lường ẩn danh (P1-1)
`tests/measure-rehearsal.cjs`: 18/18 PASS. Giới hạn đã ghi: PGlite chỉ một kết nối nên **không bắt được deadlock thật**; hai kết nối đồng thời vẫn CHƯA CHẠY tới khi áp staging.

## CHƯA CHẠY
- Hai kết nối đồng thời, RLS thật, phiên đăng nhập thật, thiết bị.
- Tìm nguyên nhân 4 FAIL và vì sao `ai-free-text-consent` treo sau ca cuối (có thể chỉ do máy chậm; chưa thử `--test-timeout` hay chạy lại trên máy rảnh).
- Chạy tuần tự đầy đủ không song song.

## Đề xuất: rehearsal phải PASS trước mọi lần áp migration
(Chưa đổi CI hay `scripts/run-suite.mjs`.)
1. Luôn: `measure`, `account-deletion`, `account-sync`, `learner-sync`, `learner-write-clean` (dữ liệu học viên, xoá tài khoản, đo lường).
2. Theo vùng chạm: nhóm `owner-*`, `content-*`, `ai-*`, `entitlements-cohorts`, `teacher-*` tương ứng bảng/RPC đang đổi.
3. Sửa trước hoặc loại có ghi lý do 4 rehearsal đỏ (`teacher-collaboration`, `teacher-control-plane`, `teacher-course-group`, `teacher-course-guidance`), để mọi chạm vào vùng giảng viên không bị che bởi đỏ cũ; xem xét `ai-free-text-consent` treo.
4. Thêm một lệnh chạy định kỳ có `MCY_PGLITE_MODULE_PATH` và hết giờ rõ ràng để đỏ không còn âm thầm.
