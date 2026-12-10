# Backlog: chỗ điều khoản dts-1 nói khác với mã (từ gói pháp lý 9/12)

Nguồn: [gói duyệt pháp lý](../../docs/product/EARLY_ACCESS_TERMS_DTS1_LEGAL_REVIEW_PACKET.vi.md) mục E (agent đối chiếu với mã và migration). Chưa phải kết luận pháp lý. Chưa làm gì trong mã.

1. **[ĐÃ SỬA bản nháp 10/12: migration `20261210014754` đã gộp `main` cục bộ, chưa áp staging; rà soát R3 độc lập MERGE-READY]** **Email và tên của người đã rời vẫn nằm trong dữ liệu Owner nhận (nên sửa trước, mã)**: `private.mcy_program_member_json` trả tên và email khi `allow_contact` bật, không xét trạng thái. Danh sách "đã rời" (withdrawn/removed) của `mcy_program_owner_list` vì vậy vẫn mang tên và email trong gói trả về (màn hình không hiện, nhưng có trong mạng; `src/staff/earlyAccessOwner.ts:79` giữ cả hai trường). Người rời không tắt lại được "cho phép liên hệ" (`mcy_program_set_contact` trả `member_not_live`). Sửa đề xuất: chỉ trả tên/email cho thành viên `active` hoặc `waitlist` (migration mới có drift guard, R3, cần Owner yêu cầu mới được áp) hoặc tắt liên hệ khi rời. Nút "Chép email" đã tự chặn người không còn trong chương trình.
2. **§8 "giữ tối đa 12 tháng rồi xóa" không được đảm bảo theo lịch**: dọn dẹp chạy lười, chỉ khi Owner mở danh sách chương trình (`mcy_program_purge`), tính từ `closes_at` đã hẹn chứ không phải lúc đóng thật; góp ý, nhật ký chép email và muối IP cũng xóa lười. Cần đổi chữ hoặc thêm việc chạy định kỳ.
3. **§8 "xóa ngay khi bạn xóa tài khoản" chỉ đúng cho dòng thành viên**: nhật ký chương trình và nhật ký chép email còn lại (id học viên đặt về null) đến khi dọn.
4. **§3 liệt kê dữ liệu chưa đủ**: thiếu `removed_reason`, `blocked_reenroll`, `admit_source`, giờ đồng ý, nhật ký chương trình, nhật ký chép email; "chỉ hiện email" chưa nói Owner còn thấy tên hiển thị.
5. **Chưa nói với học viên**: thời hạn giữ góp ý, mã băm địa chỉ IP của khách, nhật ký chép email, tên nhà cung cấp AI (`public/privacy.html` v0.7 còn ghi "không AI"), giới hạn tuổi 16+ tự khai (Gemini cần 18+).
6. **Hai điểm kỹ thuật để xác minh**: mã băm IP ở Edge không có muối bí mật riêng (muối theo ngày nằm ở cơ sở dữ liệu); lấy mục đầu của `X-Forwarded-For` (đã thử giả mạo trên staging 9/12: nền tảng ghi đè).

Đổi chữ dts-1 thì phải đổi mã phiên bản (xem mục D của gói pháp lý). Owner quyết trước khi sửa chữ đã duyệt.
