# Backlog: ba rehearsal PGlite đỏ sẵn có (ghi 2026-12-03)

Không nằm trong `npm run test:unit`, nên CI không thấy. Cả ba FAIL ở `b93b31c` (bản xuất, chạy riêng từng tệp), ở `main` 73d46af và ở `claude/lc0-backend` b326909.

- `tests/teacher-control-plane-rehearsal.cjs` ca 1 "the chain under test is exactly what staging has…": danh sách migration không khớp thư mục. Gợi ý của QC: thêm `20261204000000_entitlements_and_cohorts.sql` vào `notOnStaging` (vì nó chưa áp staging), rồi đối chiếu lại toàn bộ danh sách với staging (đọc-chỉ).
- `tests/teacher-course-group-rehearsal.cjs` ca "an approved and switched-on teacher course reaches the public snapshot…".
- `tests/teacher-course-guidance-rehearsal.cjs` ca "an approved and switched-on teacher course reaches learners with its guidance still marked unreviewed…".

Việc: tìm nguyên nhân từng ca (không nới assertion), sửa, rồi cân nhắc đưa các rehearsal này vào một bước chạy định kỳ để chúng không đỏ âm thầm nữa.
