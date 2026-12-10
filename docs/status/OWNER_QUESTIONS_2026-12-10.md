# Việc cần Owner — 10/12/2026 (Chút, lớp online, phiếu duyệt)

Soạn theo yêu cầu của Owner 10/12. Đây là danh sách việc chờ, không phải bản duyệt thay ai.

## A. Phiếu duyệt danh sách từ dừng (tệp Owner gửi 10/12)
Bản gốc lưu nguyên văn ở `docs/status/receipts/CHUT_STOP_LIST_REVIEW_SHEET_filled_2026-12-10.docx` (sha256 `331ce26d3ddc03f5f87e0be73cf10456e5e40dc42159e2b434390c23df0d1522`).

Đã nhận: 46 cụm — 42 "Đạt", 4 "Sửa" (cụm 4 "tê tay" và 5 "tê chân": hỏi mức độ tê, chỉ dừng nếu không cử động được; cụm 36 "đau thần kinh tọa": hỏi mức đau, đau dồn dập thì dừng, nhẹ thì gửi lưu ý tập; cụm 37 "vẹo cột sống": hỏi đã chụp X-quang chưa, cong vẹo ở đâu, rồi gửi lưu ý). Ba gốc từ tiếng Anh: Đạt. Chữ màn dừng: hai câu "Đạt", câu đầu để trống, hàng nút ghi "Bỏ". Câu mẫu: nhóm A–C và E "Đạt", stp-15 và stp-16 ghi "hỏi lại"; nhóm D (câu chưa rõ) và mục 2 (cách nói còn thiếu) để trống.

**Chưa đủ để làm hai việc phiếu nêu:**
1. **Mục 4 "Khai báo của người duyệt" còn trống** (họ tên hoặc "ẩn danh", quan hệ lợi ích, phạm vi xác nhận, giới hạn, ngày, chữ ký). Không có mục này thì nhãn `proposed_pending_named_reviewer` **giữ nguyên** và lớp 2/3 AI vẫn khóa. Xin điền mục 4 (có thể ẩn danh, Magicpen Digital ghi nội bộ, đúng quyết định "không hiện tên công khai").
2. **Danh sách chưa sửa trong mã.** Bốn cụm "Sửa" cần luồng **hỏi lại** (hỏi mức độ rồi mới quyết dừng hay gợi ý); luồng đó chưa có thiết kế. Bỏ các cụm này khỏi danh sách dừng trước khi có luồng hỏi lại sẽ làm app **bớt an toàn**, nên chưa sửa. Cần Owner trả lời: (a) có đồng ý tạm **giữ nguyên bốn cụm là dừng** cho tới khi luồng hỏi lại được thiết kế và duyệt không? (b) hàng nút ghi "Bỏ": bỏ cả ba nút (Tìm cơ sở y tế, Bài nhẹ, Về Hôm nay) hay chỉ một nút? (c) nhóm D và mục 2 để trống nghĩa là "không có góp ý" hay "chưa xem"?

## B. Giao diện Chút (mục 14) — còn chờ Owner
Mục 14 (a)–(d) Owner đã trả lời 3/12 và 5/12; mã đã vào `main`. Còn chờ:
1. Mock trang `chut` trên canvas đã cập nhật theo lựa chọn của coordinator (R5 trước R2; giữ chia sẻ/rủ bạn sau buổi dừng sớm trả lời tốt; giữ câu "Một chạm là bắt đầu…" ở mọi trạng thái; dòng "khoảng N phút"): **Owner nói "duyệt" hay yêu cầu sửa?** Đến khi đó các lựa chọn này chưa phải bản duyệt.
2. AI11 bước 1: "AI chạy nền khi mở màn" và bỏ hỏi lại nhịp ở bản v2 — đổi thời điểm gửi dữ liệu cho AI, cần Owner quyết riêng.
3. Có bỏ nút "Chọn buổi từ danh mục đã duyệt" ở lớp 2 cho đúng AI11 không?
4. Chữ rủ bạn (N1/N2) và chữ tiếng Việt nháp mới: Owner đã nói "duyệt chữ nháp" 10/12 cho phần lớp online; chữ Chút ở mục này cần Owner xác nhận riêng nếu muốn coi là chốt.

## C. LC1b (thư lớp)
Hướng dẫn tạo địa chỉ gửi riêng ở Resend: [LC1B_RESEND_SENDER_GUIDE.vi.md](../release/LC1B_RESEND_SENDER_GUIDE.vi.md). Owner tự làm; agent chưa viết mã LC1b.

## D. LC3 và "Chọn lọc"
Owner đồng ý phương án đề xuất của LC3 (10/12). Việc kế: R3 độc lập cho đổi khóa ngoại `teacher_id` sang `on delete set null`, rồi viết backend (nháp, chưa áp). "Chọn lọc": đồng ý, làm sau 1.0.
