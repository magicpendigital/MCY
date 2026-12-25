<!-- plan-template v1 -->
# Kế hoạch — 7 ngày lấy bài của giảng viên, gỡ 14 bài đọc cũ

Trạng thái: đã duyệt (24/12) và xong (25/12). PR 24 gộp `9892a2c`; Owner 25/12 (chat): "Tôi thấy nội dung chương trình 7 ngày ok"; Owner đã tắt bài đọc ở "Hiển thị cho học viên", danh sách công khai `reading-published/manifest.json` rỗng (đọc máy chủ 25/12). Lập trước khi sửa code; đây cũng là phiếu tiếp nhận (intake) theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md).

## 1. Mục tiêu
Owner 24/12 (chat): "Bài đọc xóa, bài video chuyển sang tài khoản giảng viên" và "Có thể cập nhật lại danh sách chương trình 7 ngày từ các bài giảng của tài khoản Giảng viên". Đọc máy chủ staging ngày 24/12: 58/58 bài video đang hiện, 7 khóa và 14 bài đọc đã đứng tên giảng viên Huyền My; còn 1 bài đứng tên MCY tên "test", không hiện.

## 2. Tiêu chí xong
- Với catalogue đã xuất bản, bảy ngày có 14 bài khác nhau, không bài nào cần vòng, gạch hoặc tường, không bài nào mang tên hứa kết quả sức khỏe.
- Khi thiếu một bài của ngày (kể cả chỉ có 15 bài đi kèm app), ngày đó dùng đúng hai bài đang chạy trước thay đổi này.
- Học viên không còn thấy 14 bài đọc cũ.
- `npm run check:quick`, `npm run test:unit`, `npm run check:ios15`, `programme.spec.ts` xanh.

## 3. Phạm vi sửa
- `src/chut/programme.ts`, `src/chut/sequences.ts` (tra bài do giảng viên soạn theo đúng mã), `tests/programme.test.mjs`.
- Mức rủi ro cao nhất: R1 theo [review matrix](../../.claude/skills/mcy-change-review/references/review-matrix.md), vì đổi bài học viên thấy, không đụng dữ liệu, quyền hay runtime bảo vệ.
- Thiết kế: miễn: giữ nguyên màn và tên ngày của bản CP1 (Owner duyệt 15/12), chỉ đổi bài theo yêu cầu 24/12.
- Hiện trạng: commit bcc081a, không có tệp đang dở của người khác; giữ tiến độ đã lưu trên máy (khóa `mcy.program7.v1` ghi theo số ngày).

## 4. Cố ý không đụng
- Bốn chuỗi Chút và thẻ "Lưng", "Cổ và vai"… ở Hôm nay: Owner đã chọn riêng, yêu cầu này chỉ nói chương trình 7 ngày.
- 15 bài đi kèm app (PL-05).
- Bài đọc: không sửa mã. Máy chủ cấm xóa phiên bản nội dung ("Nothing is ever deleted"); tắt bằng màn "Hiển thị cho học viên" cần đăng nhập của Owner.

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| Hôm nay, Khám phá, trang 7 ngày | Hai bài của mỗi ngày | Khách và học viên; tiến độ cũ giữ nguyên | `tests/programme.test.mjs`, `tests/programme.spec.ts` |
| Tra bài của Chút | Bài mã `video-…` được tìm ở mọi khóa | Chuỗi Chút không đổi | `npm run test:unit` |
| Không có catalogue đã xuất bản | Dùng hai bài cũ của ngày | Giống hiện tại | kiểm thử "bundled" |

Xét: không đổi giao diện, lưu trữ, API, vai trò, đồng ý, runtime bảo vệ; iOS 15: không thêm API hay CSS mới.

## 6. Bảo mật
- Không bí mật, không thư viện mới, không ghi dữ liệu máy chủ. Email giảng viên không đưa vào kho công khai.

## 7. Hoàn tác
- Revert commit; tiến độ trên máy không bị ảnh hưởng.

## 8. Các bước
| Bước | Nội dung | Ai làm (agent/mca) | Cỡ |
|---|---|---|---|
| 1 | Đổi bài 7 ngày, kiểm thử | Claude | S |
| 2 | PR nháp kèm danh sách để Owner xem | Claude | S |
| 3 | Owner tắt 9 bài đọc đang hiện | Owner | S |

## 9. Cách thử
1. Mở bản xem trước của PR, vào Khám phá, mở "7 ngày làm quen", xem tên bài của từng ngày.

## 10. Lệnh kiểm
- `npm run check:quick`
- `npm run test:unit`, `npm run check:ios15`, `npx playwright test tests/programme.spec.ts`

## 11. Rủi ro còn lại
- Chưa ai xem 14 video để xác nhận dụng cụ và độ khó; chỉ đọc tên và mô tả. Giảng viên nên xem lại.
- Giảng viên ẩn hoặc chuyển một bài thì ngày đó quay về hai bài cũ.

## 12. Cần duyệt
- Đã duyệt 24/12: danh sách 14 bài và gộp PR 24 vào `main`.
- Không xóa gì: 14 bài đọc còn trong máy chủ và mã, không hiện cho học viên. Máy chủ còn ba dòng "bật" cũ (đặt trước lần duyệt lại) nên không tính.

## Progress
- [x] 1
- [x] 2
- [x] 3
