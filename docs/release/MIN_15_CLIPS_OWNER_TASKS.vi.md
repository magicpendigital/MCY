# Việc Owner phải làm để 15 clip tối thiểu thành "ĐỦ" (1 trang)

**NHÁP do agent soạn 19/12/2026 (gói B15). Chỉ đọc kho; không gọi Supabase, YouTube, Vercel. Không ghi bản duyệt thay Owner.** Căn cứ đầy đủ: [CONTENT_ELIGIBILITY_2026-12-18](../status/CONTENT_ELIGIBILITY_2026-12-18.md) (mục 1, 4.2, 5, 6).

## "ĐỦ" nghĩa là gì (từ tài liệu trên; agent không thêm điều kiện)

Một clip là **ĐỦ** khi có bằng chứng cho cả bốn: **D1** quyền sử dụng có hồ sơ · **D2** quyết định phụ đề · **D3** Owner duyệt chuyên môn có lời khai riêng cho đúng phiên bản · **D4** Owner đã duyệt **và bật hiển thị** trong Content Hub. D6 (không nói chữa/trị) luôn kèm. D5 (nhãn Chút) **không bắt buộc** cho 15 clip này vì danh sách Chút là cố định.

## 15 clip (mã trong `content/yoga-library/inventory.json`)

`gentle` 01, 02, 04, 06, 07, 08, 09, 10, 11, 12, 13, 14, 15, 16 và `poses` 27 (Bò mèo). Tổng 9 phút 4 giây. **gentle 01 và 10 xem kỹ nhất** (còn là clip dự phòng của màn đau/dừng; thiếu cả hai thì có ngày chương trình không có clip).

## Hôm nay còn thiếu gì (đọc từ tệp)

Trong `content/yoga-library/inventory.json`, **cả 15 clip** (và 23 clip khác) đang là: `rightsStatus: "pending"`, `expertStatus: "pending"`, `contentReviewStatus: "not_reviewed"`, `channelCaptionsVerified: false`, `channelCaptionLanguages: []`. Tức kho **không có bằng chứng** cho D1, D2, D3.

| Điều kiện | Còn thiếu | Việc | Ai | Ước |
|---|---|---|---|---|
| Đối chiếu | Kho không thấy staging, nên chưa biết Owner đã duyệt gì trong Content Hub. Số liệu mâu thuẫn: snapshot 12/12 có 49 video, PLAN ghi "39 video + 2 khóa chờ duyệt" | Mở Content Hub (Owner workspace → **Nội dung**), lọc **Trạng thái**, xem mục **"Cần Owner xử lý"**; ghi 15 clip nào đã duyệt, đã bật hiển thị, ở nhóm khóa nào | Owner | 30 phút |
| D1 quyền | `rightsStatus: pending`; kho không ghi ai quay, ai sở hữu bản quay | Trả lời: ai xuất hiện, ai giữ quyền bản quay (Owner hay GV1); khai cơ sở quyền trong lời khai duyệt từng phiên bản; nếu GV1 quay, xin GV1 xác nhận bằng chữ (không ghi tên vào kho) | Owner, GV1 | 1–2 giờ |
| D2 phụ đề | `channelCaptionsVerified: false` | Xem từng clip trong YouTube Studio có phụ đề tiếng Việt chưa; hoặc ghi **quyết định phát hành không phụ đề** kèm lý do và hạn bổ sung | Owner | 1 giờ + 15 phút |
| D3 chuyên môn | `expertStatus: pending`, `contentReviewStatus: not_reviewed` | Xem 9 phút phim; ghi lời khai người duyệt (Owner tự duyệt, theo quyết định 30/11) cho **từng phiên bản**; hạn mức 50 lượt/24 giờ đủ cho 15 | Owner | 2–3 giờ |
| D4 hiển thị | Chưa rõ | Bật công tắc hiển thị từng clip; clip nằm trong nhóm khóa còn hiện | Owner | trong buổi duyệt |
| D6 vỏ khóa | Lời lợi ích/lưu ý 3 vỏ khóa còn bản nháp, `guidance.reviewed: false` | Đọc lại, bỏ câu mang nghĩa y tế hoặc ẩn | Owner | 45 phút |
| Kiểm tay | Clip có thể bị gỡ/đổi riêng tư | Phát tay 15 clip trên Preview (nằm trong [danh sách thử RC1](RC1_DEVICE_TEST_LIST.vi.md)) | Owner | 15 phút |

Làm liền trong một buổi: dòng 1 → D1 → D2 → D3 → D4, khoảng **5–6 giờ** của Owner (ước thô của bản kiểm kê, không phải số đã đo). Phần còn lại (D6 vỏ khóa, kiểm tay) sau đó.

## Việc Owner phải quyết

1. **Danh mục đóng gói sẵn:** nếu không tải được snapshot, app hiện cả 38 clip chưa duyệt. Chấp nhận (clip của chính Owner, khai quyền một lần) hay thu về 15 clip (việc code, ước nửa ngày)? Chưa có quyết định.
2. **23 clip và 14 bài đọc còn lại:** ẩn hoặc hoãn nếu chưa kịp (tắt công tắc hiển thị). Không cần cho 1.0.

## Điều agent chưa chắc

- **Có phải cập nhật `inventory.json` sau khi duyệt không?** Tài liệu kiểm kê nói bằng chứng nằm trong lời khai ở Content Hub, còn `inventory.json` là ảnh chụp nhập ngày 29/09. Agent **không** biết quy trình có yêu cầu đồng bộ ngược vào kho không; **không sửa** `content/` khi chưa được yêu cầu. Cần Owner hoặc người giữ quy trình xác nhận.
- Cách hồ sơ này khớp với cổng "RELEASE_RUNBOOK dòng 18" ở lần nộp Play: chỉ ghi PASS khi bằng chứng ở Content Hub được đối chiếu; agent chưa đối chiếu (CHƯA CHẠY).
- Bảng này đúng theo kho ngày 18/12; nếu Owner đã duyệt ở staging thì số giờ giảm.

*Bản nháp — Owner duyệt trước khi dùng.*
