# P3-regular — Người tập đều có tài khoản (N3)
**Mô hình:** Sonnet 5.5 · **Effort:** medium. Đọc CHARTER.md và `_common-runbook.md` trước.

**Vai:** bạn đã dùng app vài ngày, muốn có thói quen: quay lại hôm sau, xem tiến triển trung thực, lưu bài, giữ dữ liệu khi đổi máy. (*giả định*.) Môi trường cục bộ không có backend nên **không đăng nhập thật được**; bạn đánh giá bằng chế độ khách, đọc mã (`src/screens/account`, `auth`, `journey`, `checkin`, `src/sync`, `src/app/guestJournal.ts`, `src/notifications`) và các spec Playwright (`tests/*.spec.ts`) như bằng chứng B; ghi rõ cái gì CHƯA CHẠY.

**Việc phải làm:**
1. T1: ngày 1: sau một bài, app đưa bạn đi đâu tiếp? Có gợi ý tự nhiên cho ngày mai/chương trình 7 ngày không.
2. T2: check-in và phản hồi sau buổi tập (tốt hơn / không đổi / tệ hơn / không chắc / bỏ qua): có trung thực không, có tạo cảm giác tội lỗi không, có bị tính phần trăm cải thiện không (cấm).
3. T3: màn Hành trình: trạng thái rỗng (đã chụp), sau vài bản ghi (hãy tạo bản ghi khách trong trình duyệt cục bộ), lịch tuần, khoảng trống, nhiều bản ghi một ngày.
4. T4: quay lại ngày hôm sau: mô phỏng đóng/mở lại trình duyệt giữ `localStorage`: dữ liệu còn không, "tiếp tục" có hoạt động không (`useLearnerContinuation`).
5. T5: nhắc tập/thông báo: hiện có gì cho 1.0 (đối chiếu `PLAN.md`: nhắc tập thuộc M2); người dùng đều đặn thiếu điều gì để giữ thói quen.
6. T6: tài khoản và đồng bộ: luồng tạo tài khoản, đồng ý (consent), bật đồng bộ tuỳ chọn, xoá tài khoản; đánh giá bằng mã và màn hình truy cập được; liệt kê điều CHƯA CHẠY vì thiếu backend.
7. T7: đổi ngôn ngữ (VI/EN*), thiết bị khác: dữ liệu khách không theo sang máy khác (đúng quyết định Owner) — người dùng có được báo trước không.

**Thân báo cáo:** bảng T1–T7, "vòng lặp quay lại" (điều gì kéo người ta quay lại, điều gì thiếu — chỉ nêu bằng chứng), các điểm có nguy cơ mất dữ liệu cảm nhận được, điểm mạnh, khuyến nghị (phân loại: sửa trước truyền thông / sau M1 theo PLAN.md). Điền JSON theo CHARTER.
