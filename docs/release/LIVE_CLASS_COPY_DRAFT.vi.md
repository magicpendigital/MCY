# Lớp trực tuyến: chữ nháp cho Owner (chưa chốt)

Soạn ngày 2/1/2027. **Đây là NHÁP.** Chưa vào mã, chưa lên trang công khai, chưa phải ý kiến pháp lý. Bạn sửa, nói "đã chốt" từng mục; sau đó mới đưa vào `public/privacy.html`, `public/terms.html`.

Phạm vi: Mức 1 (miễn phí, chỉ trên web, tối đa 8 học viên mỗi đợt, không ghi hình, giảng viên không thấy tên học viên qua ứng dụng).

## 1. Đoạn thêm vào chính sách quyền riêng tư

> **Lớp học trực tuyến.** Nếu bạn được ghi danh vào một lớp trực tuyến, chúng tôi lưu: đợt học bạn tham gia, thời hạn được vào lớp, thời điểm bạn mở link vào phòng, và các thông báo về lớp (đổi giờ, hủy buổi, nhắc lịch). Chúng tôi dùng các dữ liệu này để cho đúng người vào lớp, báo thay đổi lịch và chống lạm dụng.
>
> Học viên khác không thấy bạn qua ứng dụng. Giảng viên chỉ thấy số người tham gia, không thấy tên của bạn qua ứng dụng. Người vận hành thấy danh sách người được ghi danh.
>
> Buổi học diễn ra trên Zoom hoặc Google Meet, là dịch vụ bên thứ ba. Khi bạn vào phòng, giảng viên và người cùng lớp có thể thấy tên, hình ảnh và giọng nói bạn dùng trong phòng họp; dữ liệu đó do nhà cung cấp xử lý theo chính sách của họ. Bạn có thể tắt camera và đặt tên hiển thị khác. Chúng tôi không ghi hình buổi học.
>
> Thông báo trong ứng dụng được giữ 90 ngày. Khi bạn xóa tài khoản, quyền vào lớp và thông báo của bạn bị xóa; nhật ký hành động (không chứa email hay link phòng) có thể được giữ lại. ⚑

Câu đang có ở mục 3 của `privacy.html` cần sửa cho khớp:

> Hiện tại: "Không chia sẻ dữ liệu của bạn với giáo viên hay bên thứ ba khác trong phiên bản này."
> Nháp: "Không chia sẻ dữ liệu của bạn với giáo viên hay bên thứ ba khác, trừ những gì bạn tự hiển thị khi vào phòng học trực tuyến (xem mục Lớp học trực tuyến) và các bên xử lý ở mục 4."

Mục 4 (bên xử lý): phòng họp Zoom hoặc Google Meet do giảng viên mở bằng tài khoản của họ. ⚑ Cần người có chuyên môn xem: đây là bên xử lý thay mặt Một chút yoga, hay là dịch vụ bạn tự dùng.

## 2. Đoạn thêm vào điều khoản

> **Lớp học trực tuyến.** Lớp hiện được miễn phí và chỉ dành cho người được mời. Link vào phòng dành riêng cho bạn, xin đừng chuyển cho người khác. Lịch có thể đổi hoặc buổi có thể bị hủy; chúng tôi báo trong ứng dụng và nhắn riêng khi cần. Không ghi hình, chụp màn hình người khác khi chưa được họ đồng ý.
>
> Giảng viên qua màn hình không quan sát được đầy đủ cơ thể bạn. Lớp học không phải khám, chữa bệnh hay tư vấn y tế. Hãy tập trong khả năng, dừng lại khi đau, chóng mặt hoặc khó thở; nếu có bệnh lý, đang mang thai hoặc mới chấn thương, hãy hỏi người có chuyên môn trước khi tham gia.

## 3. Lời mời gửi học viên (Owner gửi tay)

> Mời bạn tham gia lớp trực tuyến miễn phí của Một chút yoga: {tên đợt}, {số buổi} buổi, {ngày giờ} (giờ Việt Nam).
> Cách tham gia: 1) tạo tài khoản tại {địa chỉ web}; 2) gửi cho mình mã tài khoản trong Cá nhân; 3) trước giờ học 15 phút, mở Cá nhân, chọn "Lớp của tôi", bấm "Vào phòng học".
> Quyền riêng tư và điều khoản: {hai link}. Cần giúp, trả lời thư này.

Câu 2 chỉ đúng khi bản web có thẻ "Mã tài khoản" đã được đưa lên và công tắc lớp trực tuyến đang bật (tắt thì thẻ không hiện).

## 4. Xóa tài khoản giảng viên (Q10)

Nội dung Bạn đã chốt ngày 10/12/2026, xem [bản nháp Q10](../status/LC3_Q10_TEACHER_DELETION_COPY_DRAFT.vi.md) mục 1–2. Chưa vào mã. Việc còn lại là làm mã (tách câu báo giảng viên và quản trị) và đưa đoạn vào `delete-account.html`, theo yêu cầu riêng.

## Câu hỏi cần Owner quyết

1. Thêm đoạn lớp có bắt học viên đồng ý lại không? (quyết định pháp lý của bạn; Mức 1 ít người, nhưng tôi không quyết thay).
2. Dấu ⚑ ở trên: đưa người có chuyên môn xem, hoặc bạn tự chịu rủi ro như đã quyết cho 1.0.
