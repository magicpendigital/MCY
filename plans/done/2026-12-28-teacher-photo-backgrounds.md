<!-- plan-template v1 -->
# Kế hoạch — Ảnh giáo viên thật ở màn chào và thẻ Hôm nay

Trạng thái: xong. Gộp vào `main` ở `ea3d0d05` (PR 46); Owner xác nhận ổn 28/12. Lập trước khi sửa code; đây cũng là phiếu tiếp nhận (intake) theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md).

## 1. Mục tiêu
Thay hai ảnh AI bằng ảnh ghép: người thật (giáo viên) tách khỏi phòng tập, đặt lên nền mới. Owner chat ngày 28/12: "Màn chào chọn B, Thẻ ở Hôm nay chọn A. Giảng viên đã đồng ý." (lời Owner, repo không giữ văn bản đồng ý).

## 2. Tiêu chí xong
- Màn chào hiện ảnh B (quỳ, ngả sau, tay vươn); thẻ Hôm nay hiện ảnh A (ngồi uốn lưng).
- Người không bị lớp phủ làm bạc màu; chữ trên màn chào vẫn đọc được; không tràn ngang ở 360, 390, 430 và 1440 px.
- `npm run check:quick`, `npm run check:ios15` và các test ảnh trong `tests/learner-ux.spec.ts` xanh.

## 3. Phạm vi sửa
- `public/assets/` (4 ảnh mới, bỏ 4 ảnh cũ), `index.html` (preload), `src/screens/welcome/`, `src/screens/home/HomeScreen.tsx` (chỉ ảnh và alt), `src/app/styles/p60-L0873.css` (lớp phủ màn rộng), `tests/learner-ux.spec.ts`, `PLAN.md`.
- Mức rủi ro cao nhất: R1, vì chỉ đổi ảnh, mô tả ảnh và lớp phủ màu.
- Thiết kế (cổng [mcy-design-gate](../../.claude/skills/mcy-design-gate/SKILL.md)): Owner chọn B và A trên ảnh chụp trong app, trong chat ngày 28/12. **Chưa đưa lên bảng vẽ canvas** (lệch quy trình, ghi để Owner biết).
  - Người dùng: ≤ 3 chạm không đổi, không thêm bước, không đổi chữ đã chốt. Tư thế khó được Owner chấp nhận vì thông điệp trong app đã nói rõ.
  - Hiệu năng: không thêm lệnh mạng; ảnh mới không nặng hơn ảnh cũ.
  - Riêng tư: ảnh người thật vào repo công khai khi đẩy, và nằm lại trong lịch sử git.
- Hiện trạng: commit `86597060`; nhánh `claude/teacher-photo-backgrounds`; checkout chính chỉ có `media_source/`, `tmp/` chưa theo dõi (giữ nguyên). PR 43 của phiên khác không đụng các tệp ảnh này.

## 4. Cố ý không đụng
- Chữ màn chào, chữ trên thẻ Hôm nay, ảnh bản đồ cơ thể, ảnh bài đọc, ảnh og/Play: ngoài yêu cầu.
- Tệp runtime được bảo vệ.

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| Màn chào (web, Android, iOS) | ảnh, alt, lớp phủ | khách mới; chữ và nút giữ nguyên | chụp 360, 390, 430, ngang, 1440 |
| Thẻ Hôm nay | ảnh, alt | người dùng mới; chú thích giữ nguyên | chụp 390 |
| Preload trong `index.html` | đường dẫn ảnh | tải ảnh đầu tiên | test preload và currentSrc |

Không đụng dữ liệu, API, đồng ý, vai trò, AI. CSS dùng mã màu 8 chữ số, chạy được trên iOS 15.

## 6. Bảo mật
- Ảnh gốc ở `media_source/` không commit. Nền do AI vẽ từ mô tả phòng trống; không gửi ảnh người đi đâu. Không thêm thư viện.

## 7. Hoàn tác
- `git revert` commit thay ảnh: bốn ảnh cũ và đường dẫn cũ quay lại. Nếu đã đẩy, ảnh giáo viên vẫn còn trong lịch sử repo công khai.

## 8. Các bước
| Bước | Nội dung | Ai làm (agent/mca) | Cỡ |
|---|---|---|---|
| 1 | Đưa 4 ảnh vào, đổi đường dẫn và alt | Claude | S |
| 2 | Chỉnh lớp phủ màn chào (điện thoại và màn rộng) | Claude | S |
| 3 | Chạy cổng kiểm, chụp lại trong app | Claude | S |

## 9. Cách thử
1. Mở app chưa đăng nhập: màn chào có giáo viên quỳ, vươn tay.
2. Bấm "Trải nghiệm thử", vào Hôm nay: thẻ ảnh có giáo viên ngồi uốn lưng.

## 10. Lệnh kiểm
- `npm run check:quick`
- `npm run check:ios15`
- `npx playwright test tests/learner-ux.spec.ts`

## 10b. Sửa thêm khi thử
- App Android/iOS: khung màn chào thấp hơn màn hình (có từ trước), ảnh mới làm lộ ra: câu trích đè lên người. Đã cho riêng màn chào cao đủ màn hình (`p57`).
- Điện thoại nằm ngang: ảnh chuyển sang nửa phải để thấy người (`p59`).

## 11. Rủi ro còn lại
- Chưa thử trên điện thoại thật và iOS 15.
- Mép cắt hơi thô khi phóng to vì ảnh nguồn đã nén.

## 12. Cần duyệt
- Đẩy nhánh, mở PR và gộp vào `main` (gộp là lên web Preview): Owner yêu cầu trong chat ngày 28/12 ("Đẩy và gộp").

## Progress
- [x] Ảnh, đường dẫn, alt
- [x] Lớp phủ
- [x] Cổng kiểm và ảnh chụp: check:quick, check:ios15, test:unit đạt; test:runtime 778 đạt, 56 bỏ qua, 4 lỗi ở spec khác, chạy lại riêng 4 bài đều đạt (28/12, cổng 4199)
