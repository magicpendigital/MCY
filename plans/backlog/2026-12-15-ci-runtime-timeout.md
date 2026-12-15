# Backlog: CI `test:runtime` chạy quá 20 phút (ghi 2026-12-15)

Phát hiện khi đọc CI sau khi sửa `test:feedback` (`a6e2809`): lần đầu từ đầu tháng 12 workflow `MCY quality baseline` đi qua `check:ios15`, `test:unit` và `test:sites`, rồi bước `test:runtime` bị hủy ở mốc `timeout-minutes: 20` của job (run `49464099982`, commit `e521cdf`, 20 phút 20 giây). Các lần trước đỏ sớm hơn (khoảng 1 phút 20 giây) nên chưa ai thấy bước này. Đây không phải lỗi một spec cụ thể: chưa có bằng chứng spec nào đỏ.

Việc: (1) đo thời gian thật của `test:runtime` trên runner (số spec ≈ 69 tệp, `retries: 1`, timeout 40 giây mỗi spec); (2) chọn một cách: tăng `timeout-minutes`, chia `test:runtime` thành nhiều job song song, hoặc cho runner nhiều worker; (3) không bỏ spec và không nới assertion để chạy nhanh. Cần Owner đồng ý nếu đổi workflow.

CHƯA CHẠY: chưa biết `test:runtime` có xanh nếu chạy đủ thời gian.
