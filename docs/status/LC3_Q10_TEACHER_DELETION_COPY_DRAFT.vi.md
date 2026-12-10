# LC3 Q10: chữ nháp cho việc giảng viên xóa tài khoản (để Owner và người có chuyên môn pháp lý xem)

Ngày soạn 10/12/2026.

**Trạng thái: Owner đã chốt nội dung ngày 10/12/2026** (lời Owner: "Tôi thấy nội dung ok, hãy chốt nội dung này"). Đây là phê duyệt chữ của Owner, không phải ý kiến pháp lý: các điểm đánh dấu ⚑ (mốc 7 ngày so với Nghị định 13/2023 và Luật 2025, việc giữ mã yêu cầu và số đếm, việc giữ nội dung đã duyệt, lối xóa trên web cho Google Play) vẫn nên có người có chuyên môn xem trước khi dùng thật. **Chưa vào mã và chưa lên trang công khai**: các câu ở mục 1–2 nói "gửi yêu cầu trong trang giảng viên", nên chỉ sửa `AccountDetailScreen.tsx` và `public/delete-account.html` cùng lúc với lúc màn giảng viên (mục 3, cần vẽ và duyệt trên canvas theo cổng thiết kế) có thật, để không hứa một lối chưa tồn tại.

Quyết định đã có (Owner): giảng viên tự gửi yêu cầu xóa; Owner xử lý trong **7 ngày** (Q5, 10/12); còn lớp đang chờ hoặc đang diễn ra, hoặc còn đề xuất lớp chờ duyệt, thì **chưa xóa được** (phải hoàn thành lớp trước); phê duyệt là xóa ngay; lớp cũ hiện "Giảng viên MCY" cho học viên; hệ thống tự gửi email cho học viên khi một lớp bị hủy (tính năng LC1b, làm riêng).

## 1. Câu báo ở app học viên (`src/screens/account/AccountDetailScreen.tsx`)

Hiện tại, tài khoản có vai trò quản trị hoặc giáo viên bấm xóa sẽ thấy: "Tài khoản có vai trò quản trị hoặc giáo viên nên chỉ Owner xóa được. Hãy liên hệ Owner."

Đề xuất tách làm hai (cần mã phân biệt hai loại, hiện chỉ có một kết quả `staff_account`):

- Giảng viên (nháp): "Tài khoản này đang có vai trò giảng viên nên chưa xóa trực tiếp ở đây được. Hãy gửi yêu cầu xóa tài khoản trong trang giảng viên. Owner sẽ xử lý trong vòng 7 ngày."
- Quản trị (giữ gần chữ cũ, nháp): "Tài khoản có vai trò quản trị nên chỉ Owner xóa được. Hãy liên hệ Owner."

## 2. Trang công khai `public/delete-account.html`: thêm một đoạn cho giảng viên

Nháp:

> **Dành cho giảng viên.** Nếu bạn là giảng viên của Một chút yoga, hãy đăng nhập trang giảng viên và gửi yêu cầu xóa tài khoản ở mục tài khoản. Bạn có thể ẩn bài giảng và ngừng nhận học viên mới ngay khi gửi yêu cầu. Chúng tôi xử lý yêu cầu trong vòng 7 ngày. Nếu bạn còn lớp đang chờ hoặc đang diễn ra, hoặc còn đề xuất lớp chờ duyệt, bạn cần hoàn thành hoặc rút chúng trước khi tài khoản được xóa. Khi xóa xong, hồ sơ giảng viên, chứng chỉ, ảnh chân dung, bản nháp và lịch sử đồng ý của bạn bị xóa. Chúng tôi chỉ giữ mã yêu cầu, mốc thời gian và số đếm để chứng minh yêu cầu đã được xử lý. Nội dung bài giảng đã được duyệt và đang dùng cho học viên có thể được giữ lại dưới tên Magicpen Digital hoặc giảng viên khác theo thỏa thuận với bạn; nếu không có thỏa thuận, nội dung được ẩn. ⚑

⚑ Cần người có chuyên môn xem: (a) "trong vòng 7 ngày" có phù hợp mốc của Nghị định 13/2023 và Luật Bảo vệ dữ liệu cá nhân 2025 (có hiệu lực 1/1/2026) không; (b) việc giữ mã yêu cầu, mốc thời gian, số đếm; (c) việc giữ nội dung đã duyệt dưới tên khác: cần giảng viên đồng ý từ trước (điều khoản giảng viên) hay không; (d) trang này có đáp ứng yêu cầu của Google Play về lối xóa tài khoản trên web cho tài khoản giảng viên tạo qua lời mời không.

## 3. Màn giảng viên (chưa vẽ trên canvas; chữ nháp, phải qua cổng thiết kế trước khi làm)

| Chỗ | Chữ nháp |
|---|---|
| Tên mục | "Xóa tài khoản giảng viên" |
| Mô tả | "Gửi yêu cầu xóa tài khoản. Owner sẽ xử lý trong vòng 7 ngày. Trong lúc chờ bạn vẫn đăng nhập được." |
| Ẩn bài và ngừng nhận học viên mới | "Ẩn bài giảng của tôi ngay" / "Ngừng nhận học viên mới cho lớp này" (một lần bấm, không tự hiện lại; muốn hiện lại phải nhờ Owner) |
| Còn lớp đang chờ/diễn ra | "Bạn còn lớp đang chờ hoặc đang diễn ra. Hãy hoàn thành lớp trước, sau đó tài khoản mới xóa được." |
| Còn đề xuất lớp chờ duyệt | "Bạn còn đề xuất lớp đang chờ Owner xem. Hãy rút đề xuất hoặc chờ Owner quyết định." |
| Xác nhận | "Bạn sắp gửi yêu cầu xóa tài khoản. Hồ sơ, chứng chỉ, ảnh chân dung và lịch sử đồng ý của bạn sẽ bị xóa khi Owner duyệt và không khôi phục được. Gõ XÓA để xác nhận." |
| Đã gửi | "Đã gửi yêu cầu. Mã yêu cầu của bạn là XOA-xxxxxx. Bạn có thể rút yêu cầu trước khi Owner duyệt." |
| Rút yêu cầu | "Rút yêu cầu xóa" / "Đã rút yêu cầu. Tài khoản của bạn giữ nguyên." |
| Bị từ chối | "Yêu cầu chưa được duyệt. Lý do: <lý do Owner chọn>. Bạn có thể gửi lại." |
| Đã xóa xong | Màn đăng xuất: "Tài khoản của bạn đã được xóa." |

Lý do từ chối mà Owner chọn (mã trong hệ thống, nháp): chưa xác định được danh tính; yêu cầu không phải do giảng viên gửi; đang có tranh chấp; trùng yêu cầu; lý do khác.

## 4. Chữ cho học viên

- Lớp có giảng viên đã xóa tài khoản hiện: "Giảng viên MCY".
- Email tự động khi lớp bị hủy là LC1b: chữ thư sẽ soạn riêng khi làm LC1b (phải qua thiết kế và Owner duyệt trước), không nằm trong trang này.

## 5. Việc của Owner

1. Đọc mục 1–3, sửa chữ cho đúng giọng của bạn (đánh dấu chỗ muốn đổi).
2. Đưa mục 2 và các câu hỏi ⚑ cho người có chuyên môn pháp lý xem.
3. Nói "đã chốt" cho từng mục; sau đó agent mới làm mã (mục 1, 2) và vẽ màn giảng viên (mục 3) trên canvas để bạn duyệt.
