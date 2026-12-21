# PL-05: bảng 15 clip tối thiểu cho Owner xác nhận (1.0)

**Do agent soạn 21/12/2026 từ mã (`src/chut/sequences.ts`, `src/chut/programme.ts`, `src/courses/bundledApproved.ts`). Không gọi Supabase, YouTube hay Vercel. Mọi ô duyệt để trống: agent không ghi bản duyệt thay Owner.** Căn cứ: OD-08 (20/12), [MIN_15_CLIPS_OWNER_TASKS](MIN_15_CLIPS_OWNER_TASKS.vi.md), [CONTENT_ELIGIBILITY_2026-12-18](../status/CONTENT_ELIGIBILITY_2026-12-18.md).

15 clip, tổng 9 phút 4 giây. Đây là **đúng tập** mà bốn chuỗi Chút, màn đau/dừng và cả 7 ngày chương trình dùng (test `tests/bundled-approved.test.mjs` khóa điều này). Từ nay **gói dự phòng đóng sẵn trong app chỉ chứa 15 clip này**; 23 clip còn lại không còn hiện khi app không tải được bản chụp công khai.

"ĐỦ" khi có bằng chứng cả bốn điều kiện: **D1** quyền sử dụng có hồ sơ · **D2** quyết định phụ đề · **D3** Owner duyệt chuyên môn có lời khai riêng cho đúng phiên bản · **D4** đã duyệt **và bật hiển thị** trong Content Hub. D6 (không nói chữa/trị) luôn kèm.

| Khóa | Tên bài | Dài | Dùng ở | D1 quyền | D2 phụ đề | D3 chuyên môn | D4 hiển thị | Ghi chú Owner |
|---|---|---|---|---|---|---|---|---|
| gentle/01 | 01 · Thư giãn nhẹ | 0:43 | Toàn thân #4; màn đau/dừng + chuỗi dự phòng; ngày 7 | | | | | |
| gentle/02 | 02 · Kéo giãn gân kheo nhẹ | 1:04 | Hông và chân #3 | | | | | |
| gentle/04 | 04 · Chuyển động lưng dưới | 0:36 | Lưng #1; ngày 2 | | | | | |
| gentle/06 | 06 · Chuyển động cổ và lưng trên | 0:17 | Cổ và vai #1; ngày 1 | | | | | |
| gentle/07 | 07 · Chuyển động cổ và lưng trên · bài ngắn | 0:20 | Cổ và vai #2; ngày 1 | | | | | |
| gentle/08 | 08 · Nhón gót đứng · bài thực hành chân | 0:37 | Hông và chân #2; ngày 3 | | | | | |
| gentle/09 | 09 · Giãn cơ nhẹ | 0:45 | Toàn thân #3; ngày 7 | | | | | |
| gentle/10 | 10 · Chuyển động nhẹ toàn thân | 0:34 | Toàn thân #1; màn đau/dừng + chuỗi dự phòng; ngày 4 | | | | | |
| gentle/11 | 11 · Chuyển động vùng cổ | 0:22 | Cổ và vai #3; ngày 5 | | | | | |
| gentle/12 | 12 · Chuyển động hông và chân | 0:25 | Hông và chân #1; ngày 3 | | | | | |
| gentle/13 | 13 · Chuyển động nhẹ toàn thân | 0:30 | Toàn thân #2; ngày 4 | | | | | |
| gentle/14 | 14 · Mở vai khi nằm nghiêng | 0:58 | Cổ và vai #4; ngày 5 | | | | | |
| gentle/15 | 15 · Chuyển động cột sống | 0:50 | Lưng #4; ngày 6 | | | | | |
| gentle/16 | 16 · Lăn lưng với vòng | 0:28 | Lưng #2; ngày 2 | | | | | |
| poses/27 | Bò mèo | 0:35 | Lưng #3; ngày 6 | | | | | |

## Cách điền

Mở Content Hub (Owner workspace → **Nội dung**), lọc **Trạng thái**, xem mục "Cần Owner xử lý". Mỗi clip điền **có / không / chờ** vào bốn cột; ghi chú ai quay và ai giữ quyền ở cột cuối (không ghi tên người thứ ba vào kho).

## Nếu có clip không đủ

- Clip **không** được xác nhận: nói với tôi, tôi bỏ khỏi `BUNDLED_CLIP_KEYS` trong một thay đổi riêng. Hệ quả: chuỗi Chút/ngày chương trình chứa clip đó sẽ chạy ít bài hơn hoặc rơi về chuỗi dự phòng (gentle 01 và 10; hai clip này cũng phải đủ, **xem kỹ nhất**).
- Việc Owner xác nhận chạy **song song**, không chặn việc gộp phần mã.

## Chưa kiểm (CHƯA CHẠY)

- Đọc manifest công khai thật (PL-35): chưa biết đường chính hiện clip nào.
- Phát tay 15 clip trên bản Preview (nằm trong danh sách thử RC1).
- Có phải đồng bộ ngược `content/yoga-library/inventory.json` sau khi duyệt hay không: chưa rõ quy trình, không sửa.
