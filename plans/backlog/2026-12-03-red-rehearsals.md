# Backlog: ba rehearsal PGlite đỏ sẵn có (ghi 2026-12-03)

Không nằm trong `npm run test:unit`, nên CI không thấy. Cả ba FAIL ở `b93b31c` (bản xuất, chạy riêng từng tệp), ở `main` 73d46af và ở `claude/lc0-backend` b326909.

- `tests/teacher-control-plane-rehearsal.cjs` ca 1 "the chain under test is exactly what staging has…": danh sách migration không khớp thư mục. Gợi ý của QC: migration `20261203141401_entitlements_and_cohorts.sql` nay ĐÃ áp staging (3/12): thêm nó (và `20261203062431_teacher_consent_versions_1203.sql`) vào chuỗi đã áp, rồi đối chiếu lại toàn bộ danh sách với staging (đọc-chỉ).
- `tests/teacher-course-group-rehearsal.cjs` ca "an approved and switched-on teacher course reaches the public snapshot…".
- `tests/teacher-course-guidance-rehearsal.cjs` ca "an approved and switched-on teacher course reaches learners with its guidance still marked unreviewed…".

Việc: tìm nguyên nhân từng ca (không nới assertion), sửa, rồi cân nhắc đưa các rehearsal này vào một bước chạy định kỳ để chúng không đỏ âm thầm nữa.

## Cập nhật 2026-12-15
- Chạy đủ 49 rehearsal ở `0eec6e7` (xem [PGLITE_REHEARSALS](../../docs/quality/PGLITE_REHEARSALS.md)): 45 PASS, 4 FAIL: ba tệp trên cộng `tests/teacher-collaboration-rehearsal.cjs` (mới ghi; lỗi: "ai free-tier consent: drift in public.record_my_consent (it has the 20261003031137 grant-cap body; this chain is not supported)", tái hiện khi chạy riêng, mã 55000). Chưa tìm nguyên nhân.


## Cập nhật 2026-12-19
Cả bốn rehearsal đỏ (`teacher-collaboration`, `teacher-control-plane`, `teacher-course-group`, `teacher-course-guidance`) là lệch test, không phải lỗi migration hay sản phẩm; đã sửa trong test và PASS (nguyên nhân từng tệp: [regression notes](../../docs/status/receipts/2026-12-19-regression-notes.md)). `ai-free-text-consent` treo sau ca cuối vẫn chưa tìm nguyên nhân.
