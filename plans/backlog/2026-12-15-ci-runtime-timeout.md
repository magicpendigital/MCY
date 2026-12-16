# Backlog: CI `test:runtime` chạy quá 20 phút (ghi 2026-12-15)

Phát hiện khi đọc CI sau khi sửa `test:feedback` (`a6e2809`): lần đầu từ đầu tháng 12 workflow `MCY quality baseline` đi qua `check:ios15`, `test:unit` và `test:sites`, rồi bước `test:runtime` bị hủy ở mốc `timeout-minutes: 20` của job (run `49464099982`, commit `e521cdf`, 20 phút 20 giây). Các lần trước đỏ sớm hơn (khoảng 1 phút 20 giây) nên chưa ai thấy bước này. Đây không phải lỗi một spec cụ thể: chưa có bằng chứng spec nào đỏ.

Việc: (1) đo thời gian thật của `test:runtime` trên runner (số spec ≈ 69 tệp, `retries: 1`, timeout 40 giây mỗi spec); (2) chọn một cách: tăng `timeout-minutes`, chia `test:runtime` thành nhiều job song song, hoặc cho runner nhiều worker; (3) không bỏ spec và không nới assertion để chạy nhanh. Cần Owner đồng ý nếu đổi workflow.

CHƯA CHẠY: chưa biết `test:runtime` có xanh nếu chạy đủ thời gian.

## Cập nhật 2026-12-16 (đã soạn, chưa push)
Owner chọn chia ba phần. `.github/workflows/quality.yml`: job `verify` giữ nguyên các bước còn lại (không còn `test:runtime`); thêm job `runtime` với ma trận `shard: 1/3, 2/3, 3/3` chạy `npm run test:runtime -- --shard=N/3`, `fail-fast: false`, mỗi phần giới hạn 20 phút, cùng timeout và `retries` của Playwright. `npx playwright test --list` cho 238 + 192 + 199 = 629 test, bằng tổng chưa chia (629, 70 tệp). Mỗi phần tự dựng máy chủ Vite trong `globalSetup`, không cần bản build. CHƯA CHẠY: chưa biết mỗi phần có xong trong 20 phút trên runner và có xanh không; xác nhận sau lần push đầu tiên. Nếu một phần vẫn hết giờ thì chia 4–5 phần, không bỏ spec.

## Kết quả lần chạy 3 phần và đổi sang 4 phần (2026-12-16)
Run `49598256675` (commit `46de307`): `verify` xanh; `runtime (2/3)` xanh (192 test, 9,7 phút) và `runtime (3/3)` xanh (199 test, 12,7 phút); `runtime (1/3)` (238 test) bị hủy ở 20 phút vì bước `playwright install --with-deps chromium` mất 12 phút trên runner đó (các phần kia 1 phút), chỉ còn khoảng 7,5 phút chạy test. Không spec nào đỏ. Đã soạn (chưa push): ma trận 4 phần (160 + 165 + 155 + 149 = 629 test, bằng tổng chưa chia) và `timeout-minutes: 6` riêng cho bước cài trình duyệt để cài chậm báo đỏ sớm. CHƯA CHẠY: chưa biết cả 4 phần xanh trên runner.

## Lần chạy 4 phần (2026-12-16, run `49851324048`, commit `9aaceb1`)
Lần đầu bước kiểm trình duyệt chạy đủ 629 test trên CI: mỗi phần 8–10 phút chạy test, cài trình duyệt 20–25 giây. Kết quả: 3 phần xanh; phần 1/4 có 1 spec đỏ thật (`tests/content-hub.spec.ts:209` mong 5 tab Owner, app có 9: thêm Dùng thử sớm, Góp ý, Nhật ký email, Lớp trực tuyến; đã sửa kỳ vọng theo `ownerTabs` trong `src/staff/owner.tsx`, spec file 9/9 PASS ở máy này, chưa push) và 2 spec flaky qua lần thử lại (`tests/content-bulk-visibility.spec.ts:186`, `tests/teacher-collaboration.spec.ts:11`, chưa tìm nguyên nhân). CHƯA CHẠY: CI xanh trọn vẹn sau bản sửa.

## Hai spec đỏ ở shard 1/4 và nguyên nhân gốc (2026-12-17, nhánh claude/master-roadmap-p0, chưa push)
Run `49851324048` (commit `9aaceb1`): chỉ shard 1/4 đỏ. (a) `tests/content-hub.spec.ts` "status filter narrows the list" đỏ cả lần thử lại: spec còn mong năm tab của 29/11 trong khi `src/staff/owner.tsx` có chín tab (`cc691c3` 8/12 thêm "Dùng thử sớm", "Góp ý"; `df1932e` thêm "Nhật ký email"; `5c8b20a` thêm "Lớp trực tuyến"); lỗi tất định, tái hiện cục bộ, đã sửa danh sách mong đợi (vẫn so khớp đúng cả chín tab). (b) `tests/content-bulk-visibility.spec.ts` "…rebuilds once" chỉ chập chờn (qua ở lần thử lại): dòng cuối `expect(...).toHaveCount(0)` thiếu `await` từ `af38e95` (2/12), nên đây là một lời hứa trôi nổi, kết quả phụ thuộc việc trang bị đóng trước hay sau; đã thêm `await`. Không phải lỗi sản phẩm. CHƯA CHẠY: một run CI thật trên main sau khi hợp nhất.

## Kết quả sau sửa (2026-12-17)
Run `49859923400` (commit `18b1c8a`, `main`, đã có sửa danh sách tab): toàn bộ `success` (lần xanh trọn đầu tiên của 4 phần). Còn thiếu để đóng P0-1: một lần xanh nữa liên tiếp sau khi thêm `await` ở `content-bulk-visibility` (đang ở nhánh `claude/master-roadmap-p0`, chưa lên `main`).
