<!-- plan-template v1 -->
# Kế hoạch — Mời giảng viên góp ý nhiều bài cùng lúc

> **ĐÃ ĐÓNG 18/12/2026** — Owner xác nhận "Đóng" trong chat ngày 18/12/2026 (dòng 20 PLAN.md). Chuyển từ `plans/active/`; nội dung giữ nguyên. Phần chưa chạy thật (nếu có) xem chính kế hoạch này và [Lộ trình tổng thể](../active/2026-12-17-master-roadmap-to-launch.md).

Trạng thái: xong và đã ở `main` (`25bf328`, push 29/11, CI xanh); chờ Owner thử trên Preview. Đã duyệt hướng (Owner 29/11: cho phép chọn nhiều bài giảng cùng lúc và share cho giảng viên thay vì từng bài). Lập trước khi sửa code; đây cũng là phiếu tiếp nhận (intake) theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md). Phần cách làm và chữ trên màn hình do agent đề xuất, Owner xem trên Preview.

## 1. Mục tiêu
- Owner chọn nhiều bài video hoặc nhóm khóa MCY, chọn một giảng viên đang hoạt động và một thời hạn, rồi mời góp ý một lần cho tất cả bài đã chọn. Quy tắc từng bài giữ nguyên: giảng viên chỉ xem và góp ý, không sửa, không duyệt.
- Dùng được ở hai nơi: (1) danh sách Nội dung (chế độ "Chọn nhiều bài" + "Chọn tất cả đang lọc"), (2) màn "Chuẩn hoá bài cũ" (dùng đúng nhóm bài đang đánh dấu).

## 2. Tiêu chí xong
- Chế độ chọn nhiều chỉ cho chọn bài MCY loại video hoặc nhóm khóa; bài khác không có ô chọn.
- Chọn giảng viên và thời hạn (1, 7, 14, 30 ngày), có hộp xác nhận nêu rõ số bài, tên giảng viên, hạn, và câu "chỉ xem và góp ý".
- Gửi từng bài một bằng action `share_set` có sẵn, hiện tiến độ; gặp lần từ chối đầu tiên thì dừng, báo đã mời bao nhiêu/tổng và bài nào dừng, không tự thử lại.
- Báo trước khi gần giới hạn 100 lời mời mỗi 24 giờ (số bài chọn > 50 thì cảnh báo; máy chủ vẫn là chốt chặn).
- Mời lại cùng giảng viên cho bài đã được mời chỉ gia hạn (máy chủ đã làm vậy), không tạo bản trùng.
- Máy chủ cũ chưa có `share_read` hoặc chưa có giảng viên hoạt động: không hiện lỗi lạ, hiện "Chưa có giảng viên đang hoạt động để mời".
- Playwright mới cho cả hai lối vào, `check:quick`, `npm test`, `check:ios15` đạt, toàn bộ Playwright không đỏ.

## 3. Phạm vi sửa
- `src/staff/ContentSharing.tsx` (thêm `BulkShareSection`), `src/staff/ContentHubPanel.tsx` (chế độ chọn nhiều), `src/staff/owner.css` (kiểu cho ô chọn), `tests/content-hub.spec.ts` hoặc tệp mới `tests/content-bulk-share.spec.ts`.
- Mức rủi ro: R2 (giao diện staff, không đổi backend, không đổi dữ liệu học viên).
- Hiện trạng: cắt từ `origin/main` sau `6c64777`.

## 4. Cố ý không đụng
- Không migration, không đổi Edge, không thêm action mới. Mọi lần mời đi qua `share_set` hiện có, nên mọi kiểm tra quyền, nhật ký và giới hạn của máy chủ giữ nguyên.
- Không cấp quyền sửa hay duyệt cho giảng viên. Không đụng app học viên, runtime bảo vệ, trang giảng viên.
- Không tự chuẩn hoá hay tự duyệt thay Owner.

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| Owner › Nội dung, danh sách | Chế độ chọn nhiều (mặc định tắt) | Mở bài, lọc, duyệt, mời từng bài như cũ | Playwright content-hub, teacher-content |
| Owner › Chuẩn hoá bài cũ | Khối mời góp ý cho bài đang đánh dấu | Lưu và gửi duyệt như cũ | Playwright content-hub |
| Edge `owner-control-plane` | Không đổi | Giới hạn 100 lời mời / 24 giờ | test handler có sẵn |
| iOS 15 | Chỉ staff, không dùng `:has()`, `dvh` mới | Bundle học viên | `check:ios15` |

## 6. Bảo mật
- Không dữ liệu mới, không quyền mới. Lời mời vẫn do Owner tạo bằng phiên của chính Owner; máy chủ kiểm lại Owner, giảng viên hoạt động, loại bài và giới hạn.
- Giao diện không chọn thay Owner: hộp xác nhận bắt buộc, không có "mời tất cả" mặc định.

## 7. Hoàn tác
- Revert commit. Lời mời đã gửi thu hồi từng bài bằng nút "Thu hồi" có sẵn.

## 8. Các bước
| Bước | Nội dung | Ai làm (agent/mca) | Cỡ |
|---|---|---|---|
| 1 | `BulkShareSection` + lối vào ở màn chuẩn hoá | agent | S |
| 2 | Chế độ chọn nhiều ở danh sách Nội dung | agent | S |
| 3 | Playwright, cổng kiểm, commit | agent | S |
| 4 | Owner thử trên Preview (cần push) | Owner | S |

## 9. Cách thử
1. Trang Owner › Nội dung, bấm "Chọn nhiều bài", tick vài bài video MCY (hoặc "Chọn tất cả đang lọc").
2. Chọn giảng viên và thời hạn, bấm "Mời góp ý N bài", xác nhận.
3. Mở từng bài: giảng viên hiện trong "Đang được mời"; đăng nhập giảng viên, "Duyệt nội dung được giao" thấy các bài.
4. Ở "Chuẩn hoá bài cũ", đánh dấu nhóm bài rồi dùng khối "Mời giảng viên góp ý cho các bài đã chọn".

## 10. Lệnh kiểm
`npm run check:quick`, `npm test`, `npm run check:ios15`, Playwright các tệp content-hub, content-bulk-share, teacher-content, rồi toàn bộ trước khi báo xong.

## 11. Rủi ro còn lại
- Gửi tuần tự 38 bài mất vài chục giây; nếu đóng tab giữa chừng, một phần bài đã mời (an toàn, thu hồi được).
- Danh sách giảng viên lấy từ `share_read` của bài đầu tiên đã chọn; coi là cùng tập cho mọi bài MCY.
- iPhone iOS 15 thật, TalkBack: CHƯA CHẠY (trang staff dùng trên máy tính).

## 12. Cần duyệt
- Không có điểm chờ Owner trước khi viết code. Chữ trên nút và hộp xác nhận Owner xem trên Preview sau khi push.

## Progress
- 29/11 lập kế hoạch.
- 29/11 code xong: `BulkShareSection` (`src/staff/ContentSharing.tsx`), chế độ "Chọn nhiều bài" (`ContentHubPanel.tsx`), kiểu ở `owner.css`, 4 bài Playwright ở `tests/content-bulk-share.spec.ts` (đã bắt được một lỗi thật: kết quả biến mất khi xoá lựa chọn, đã sửa). Playwright 31/31 (4 mới + teacher-content + content-hub). - 29/11 cổng: check:quick, npm test, check:ios15 PASS; Playwright toàn bộ 267/270, 3 lỗi do tải chạy lại PASS. Merge `25bf328`, push, CI xanh (run 46233062163). Nhánh và worktree đã xoá.
- [ ] Owner thử trên Preview (chọn nhiều bài, mời một giảng viên, thu hồi từng bài).
