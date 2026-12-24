# Phát hiện thêm khi vẽ đợt 1 (24/12/2026)

Thấy khi đọc mã để vẽ; **chưa sửa, chưa thử trên máy**. Bản vẽ: https://claude.ai/artifact/Uxw44YQsBvUdCFffPfPcHg#page-dot1-sua-loi . Câu cần Owner quyết nằm trên bảng D1-0.

| Phát hiện | Đã kiểm lại với mã? | Đi đâu |
|---|---|---|
| Đang tập chuỗi, đã xong ít nhất 1 bài mà bấm mũi tên ← (và Back khi có U5) thì buổi không được ghi | có (`ChutSequenceScreen.tsx`: chỉ "Dừng chuỗi" gọi `finishChutRun`) | D1-0 câu B3 |
| Lời mời tạo tài khoản vẫn mở sau "Khó chịu hơn" và che màn | có (`ChutEndScreen.tsx`: `choose` gọi `maybeInvite` cho mọi câu trả lời) | D1-0 câu C2 |
| Trang quyền riêng tư không mô tả "nhận tin nội dung mới" | có (`public/privacy.html`) | D1-0 câu E3 |
| Người đã đăng nhập: bản "Sau tập" từ video khóa học mất khỏi Hành trình khi đóng app | chưa | phiếu riêng |
| Người đăng nhập chưa cho phép lưu: "Chỉ ghi lại" không lưu gì rồi mở Hành trình trống | chưa | phiếu riêng |
| Dòng ghi chú ở màn phản hồi nói "chưa đồng bộ vào tài khoản", có thể sai với người đã cho phép | chưa | cùng U1 |
| Khi bật kho bài cho Chút, danh sách Lưng cố định bị thay; nhãn bài chưa có ô dụng cụ | chưa | trước khi bật kho |
| `PLAN.md` có hai dòng trái nhau về số bài đã gắn nhãn Chút | chưa | rà khi cập nhật PLAN |
| Ảnh xem trước link mời `/tap/*` dùng dấu khác "Khoảng mở" | chưa | D1-0 câu H4 |
