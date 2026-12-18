<!-- plan-template v1 -->
# Kế hoạch — Chữ trang giảng viên vi/en (từ điển, bỏ "MCY")

> **ĐÃ ĐÓNG 18/12/2026** — Owner xác nhận "Đóng" trong chat ngày 18/12/2026 (dòng 20 PLAN.md). Chuyển từ `plans/active/`; nội dung giữ nguyên. Phần chưa chạy thật (nếu có) xem chính kế hoạch này và [Lộ trình tổng thể](../active/2026-12-17-master-roadmap-to-launch.md).

Trạng thái: đã duyệt (Owner 3/12, theo đề xuất [plans/backlog/2026-12-03-teacher-wording-vi-en.md](../backlog/2026-12-03-teacher-wording-vi-en.md)). Lập **trước khi sửa code**; đây cũng là phiếu tiếp nhận (intake) theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md).

## 1. Mục tiêu
Chuyển chữ trang giảng viên (học viên) từ viết cứng tiếng Việt sang từ điển `src/i18n/teacher.ts` (vi-VN + en-US), bỏ tên viết tắt "MCY" trong câu nhìn thấy, đổi chữ đồng ý của giảng viên sang tên đầy đủ. Quyết định Owner 3/12: (1) nhãn trên chứng chỉ là "Đã duyệt tháng 11/2026" (vì là Owner duyệt), các mục còn lại theo đề xuất; (2) tên **A Little Yoga** dùng được trong chữ đồng ý en và trang riêng tư; (3) học viên en vẫn thấy nội dung giảng viên bằng tiếng Việt, kèm dòng "This page was written by the teacher in Vietnamese."; (4) đồng ý bản nháp Data safety mục 2a.

## 2. Tiêu chí xong
- Trang giảng viên, thẻ giảng viên ở bài học, bảng dấu ✓ đọc đúng ở vi-VN (chữ vi không đổi trừ các dòng đã duyệt) và en-US (bản nháp tiếng Anh).
- Không còn "MCY" trong chữ học viên thấy trên trang giảng viên; chữ đồng ý của giảng viên ghi "Một chút yoga".
- `npm run check:quick`, `npm run test:unit`, Playwright các spec giảng viên liên quan xanh.

## 3. Phạm vi sửa
- Vùng Learner app (`src/courses/TeacherScreen.tsx`, `src/courses/CourseDetailScreen.tsx`, `src/screens/discover/TeacherRoute.tsx`, `src/i18n.ts`, `src/i18n/teacher.ts` mới) và Staff (3 chữ đồng ý, 2 dòng xem trước).
- Mức rủi ro cao nhất: R1 (chữ giao diện, không đụng dữ liệu, RLS, backend).
- Thiết kế: miễn thiết kế mới, bố cục không đổi; chữ do Owner duyệt 3/12 ở bản đề xuất, nhãn "Đã duyệt" theo chỉ định của Owner.
- Hiện trạng: commit 868abdc (= origin/main), cây sạch.

## 4. Cố ý không đụng
- **Phiên bản chữ đồng ý** `teacher-certificate-public-2026-12-02` giữ nguyên: hàm cơ sở dữ liệu kiểm đúng chuỗi này và Edge v29 đang chạy; đã tăng lên `2026-12-03` ở [kế hoạch riêng](2026-12-03-teacher-consent-versions.md) (Owner 3/12 "làm luôn").
- Hơn 20 chỗ "MCY" phía học viên ngoài trang giảng viên: đợt riêng.
- Nội dung giảng viên viết (tên, giới thiệu, tên chứng chỉ) không dịch. Nhãn chuyên môn/ngôn ngữ dạy lấy từ hợp đồng chung chỉ có tiếng Việt: giữ.
- Chưa có trang riêng tư tiếng Anh; chưa nhập Data safety vào Play Console.

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| `TeacherPageView` (học viên + xem trước giảng viên) | chữ qua từ điển, thêm tham số `locale` mặc định vi-VN | xem trước giảng viên không có ngữ cảnh app: dùng mặc định vi | spec teacher-public-page, teacher-certificates-public |
| `CourseDetailScreen` thẻ giảng viên | nhãn, đếm chứng chỉ, năm dạy theo locale | học viên vi giữ nguyên chữ | spec teacher-public-page |
| Chữ đồng ý (3 màn staff) | "MCY" → "Một chút yoga" | chỉ chữ; version giữ nguyên | spec teacher-certificates, -public, teacher-portrait |

## 6. Bảo mật
- Không đổi dữ liệu, quyền, API. Chuỗi mới là chữ tĩnh; nội dung giảng viên vẫn hiện dạng văn bản thuần.

## 7. Hoàn tác
- Revert commit; không có migration hay deploy đi kèm.

## 8. Các bước
| Bước | Nội dung | Ai làm | Cỡ |
|---|---|---|---|
| 1 | Từ điển `teacher.ts` vi + en, nối vào `i18n.ts` | Claude | S |
| 2 | Nối `TeacherPageView`, thẻ giảng viên, route theo locale; dòng báo "viết bằng tiếng Việt" cho en | Claude | M |
| 3 | Đổi 3 chữ đồng ý + 2 dòng xem trước; cập nhật spec | Claude | S |
| 4 | Ghi quyết định vào PLAN, brand note, Data safety | Claude | S |

## 9. Cách thử
1. Mở một trang giảng viên đang hiện (staging Preview) ở ngôn ngữ Tiếng Việt: chữ giống trước, nhãn chứng chỉ là "Đã duyệt tháng …".
2. Đổi ngôn ngữ sang Tiếng Anh: khung chữ tiếng Anh, có dòng "This page was written by the teacher in Vietnamese."

## 10. Lệnh kiểm
- `npm run check:quick`, `npm run test:unit`, `npm run check:ios15`
- Playwright: `MCY_PLAYWRIGHT_CHANNEL=msedge npx playwright test tests/teacher-public-page.spec.ts tests/teacher-certificates-public.spec.ts tests/teacher-certificates.spec.ts tests/teacher-portrait.spec.ts --timeout=90000`

## 11. Rủi ro còn lại
- Tiếng Anh là bản nháp chưa có người biên tập; "Reviewed" dịch "Đã duyệt" (không dùng "Approved" để khỏi hứa quá).
- Chữ đồng ý đổi mà phiên bản giữ nguyên (xem mục 4).

## 12. Cần duyệt
- Không cần thêm: đã duyệt 3/12. Không push, deploy hay migration trong phiếu này trừ khi Owner yêu cầu.

## Progress
- [x] 1. Từ điển + nối i18n
- [x] 2. Nối màn học viên
- [x] 3. Chữ đồng ý + spec (Playwright teacher-public-page 12/12 gồm test tiếng Anh; 4 spec còn lại PASS cùng đợt, dữ liệu giả)
- [x] 4. Ghi PLAN/Data safety (không cần sửa brand guide: tên vi/en đã chốt từ trước)
