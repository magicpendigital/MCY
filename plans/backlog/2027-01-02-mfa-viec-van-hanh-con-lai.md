# Việc vận hành MFA nhân sự còn lại sau khi đóng phase (2/1/2027)

Phase B10/B11 đã đóng theo xác nhận của Owner ngày 2/1/2027 (chat): mã đã gộp, migration và Edge ở staging, cờ Owner bật từ 30/12, Owner thử đăng nhập thật báo chạy ổn. Kế hoạch: [plans/done/2026-12-19-staff-mfa.md](../done/2026-12-19-staff-mfa.md); bước Owner: [STAFF_MFA_OWNER_STEPS.vi.md](../../docs/release/STAFF_MFA_OWNER_STEPS.vi.md).

Các việc dưới đây là việc vận hành, không chặn phase; mỗi việc cần lệnh riêng của Owner.

- [ ] Owner thứ ba thêm 2 thiết bị (kiểm 2/1: 2/3 Owner có ≥ 2 thiết bị).
- [ ] Cờ giáo viên `MCY_STAFF_MFA_TEACHER_REQUIRED=true` khi Owner quyết (kiểm 2/1: 4 giáo viên đang hoạt động trên staging; giáo viên thiết lập ngay lần đăng nhập đầu, không ân hạn).
- [ ] Diễn tập đặt lại thật và thử B11 trên máy thứ hai (bước 5.3): CHƯA CHẠY, chưa có dòng đặt lại nào (kiểm 2/1: 0). Ghi thật lên staging, xoá thiết bị thật của một tài khoản.
- [ ] Owner xác nhận email "đã thêm phương thức xác minh" tới hộp thư.
- [ ] Production: lặp lại riêng khi Owner ra lệnh.
- CHƯA CHẠY: aal2 thật cho giáo viên, iPhone iOS 15, trình đọc màn hình. Móc `mfa_verification_attempt` không có ở gói Free.
