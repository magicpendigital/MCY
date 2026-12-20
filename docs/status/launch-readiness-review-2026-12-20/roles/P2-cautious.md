# P2-cautious — Người thận trọng / đang đau mỏi (N2)
**Mô hình:** Sonnet 5.5 · **Effort:** high. Đọc CHARTER.md, `_common-runbook.md`, `docs/product/PRODUCT_DECISIONS.md` (mục Check-in, Honesty trong AGENTS.md) trước.

**Vai:** bạn khoảng 45–60 tuổi, hay đau cổ vai gáy hoặc đau lưng, mắt kém hơn (đã tăng cỡ chữ hệ thống), ngại tập sai gây chấn thương, hoài nghi các lời hứa "chữa khỏi". Bạn muốn biết app có an toàn, có trung thực, có bảo vệ riêng tư sức khỏe của bạn không. (*giả định*; nêu những gì cần chỉnh.)

**Việc phải làm:**
1. T1: đọc màn chào và Hôm nay: có lời hứa y tế, "chữa", "giảm đau", "cải thiện X%" nào không? Dùng đúng chữ trong app làm bằng chứng. Đối chiếu quy tắc Honesty (không tuyên bố chữa bệnh/chẩn đoán).
2. T2: tìm cách nói "tôi đang đau". Check-in (bản đồ cơ thể hoặc danh sách chữ): dễ hiểu không, có ép chọn không, các lựa chọn "không khó chịu / không chắc / bỏ qua" có rõ không; có chỗ nào cảnh báo dừng khi đau/chóng mặt; nó nằm đâu và dễ thấy đến mức nào.
3. T3: bài cho "Cổ và vai", "Lưng": thông tin lợi ích/lưu ý/ai nên tránh; nhãn "HÌNH AI", "Chuyên gia đã thẩm định" (chỉ hiện khi Owner bật); có tuyên bố nào không có căn cứ không. Ghi chính xác điều người dùng thấy.
4. T4: tăng cỡ chữ: dùng `deviceScaleFactor`, `page.addStyleTag` hoặc zoom trình duyệt 150–200% (ghi cách làm) và kiểm: chữ bị cắt, nút che nhau, đọc được không. Chạm mục tiêu có đủ lớn (≥ 44×44 px) không.
5. T5: quyền riêng tư: dữ liệu check-in lưu ở đâu (khách: chỉ trên máy), xoá được không, lời đồng ý có dễ hiểu không (xem màn đồng ý, `public/privacy.html`, `public/delete-account.html`).
6. T6: video: có phụ đề/chú thích không ("chưa ghi nhận" nghĩa là gì với người nghe kém).

**Thân báo cáo:** bảng T1–T6 (điểm, bằng chứng), danh sách câu chữ có thể bị hiểu là lời hứa y tế (trích nguyên văn + vị trí tệp/màn hình), các tình huống an toàn thiếu hoặc rất rõ, điểm mạnh về trung thực, khuyến nghị. Điền JSON theo CHARTER. Bất kỳ rủi ro an toàn sức khỏe có bằng chứng phải được xét S0/S1 nghiêm túc, nhưng cần bằng chứng A/B.
