<!-- plan-template v1 -->
# Kế hoạch — Hồ sơ giảng viên: lưu là gửi Owner (B5)

Trạng thái: **xong 1/12**. Owner duyệt 1/12 ("Duyệt, làm mã"); lên staging 1/12; Owner xác nhận 1/12 đã duyệt hồ sơ và thấy trang giảng viên hiện cho học viên. Lập **trước khi sửa code**; đây cũng là phiếu tiếp nhận (intake) theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md). Kiểm bằng `npm run check:plan plans/done/2026-12-01-teacher-profile-save-is-send.md`. Khi xong, cập nhật `PLAN.md`.

## 1. Mục tiêu
Owner 1/12: không thấy nút gửi trên "Hồ sơ của tôi"; giảng viên dễ nghĩ chứng chỉ được duyệt là đủ, nên khó dạy họ thêm thao tác "gửi". Bỏ bước gửi riêng: một nút "Lưu hồ sơ", đủ tên hiển thị và câu giới thiệu thì lưu tự gửi Owner. Thêm bảng 4 hàng "Trang của bạn trên app học viên" (hồ sơ, ảnh, chứng chỉ, khóa đang hiện) ở đầu trang Hồ sơ và ở trang chi tiết giảng viên của Owner. Cách học viên thấy trang không đổi: hồ sơ đã duyệt và ít nhất một khóa đang hiện. Owner 1/12 "Duyệt, vẽ canvas".

## 2. Tiêu chí xong
- Owner duyệt bảng B5 và B6 trên canvas trước khi có dòng mã.
- Trang Hồ sơ chỉ còn một nút chính; lưu đủ hai ô bắt buộc tạo bản chờ duyệt (thay bản đang chờ); thiếu ô thì chỉ lưu nháp và nói rõ.
- Bảng 4 hàng hiện đúng 5 trạng thái của B5, có chữ, không chỉ màu; có trạng thái đang tải và lỗi.
- Nháp cũ đủ hai ô bắt buộc mà chưa từng gửi thành bản chờ duyệt khi áp (chỉ khi Owner cho phép).
- `npm run check:quick`, `npm run test:unit`, `npm run check:ios15` xanh; Playwright cho 5 trạng thái xanh.

## 3. Phạm vi sửa
- `src/staff/TeacherProfilePanel.tsx`, `src/staff/TeacherProfileReview.tsx`, một action đọc trạng thái trong `supabase/functions/owner-control-plane`, một migration mới (RPC trạng thái, chuyển nháp cũ), test PGlite, handler và Playwright.
- Mức rủi ro cao nhất: R2 theo [review matrix](../../.claude/skills/mcy-change-review/references/review-matrix.md), vì có RPC mới và một lần ghi dữ liệu trong migration.
- Thiết kế (cổng [mcy-design-gate](../../.claude/skills/mcy-design-gate/SKILL.md)): [B5](https://claude.ai/artifact/Uxw44YQsBvUdCFffPfPcHg#artboard-B5-Luu-la-gui) và [B6 đánh giá](https://claude.ai/artifact/Uxw44YQsBvUdCFffPfPcHg#artboard-B6-Danh-gia-luu-la-gui), trang "Workspace v2 · đợt B", vẽ 1/12, Owner duyệt 1/12 ("Duyệt, làm mã": B5, câu chữ, chuyển nháp cũ, giới hạn 10 bản/ngày). Khác bản vẽ: chưa có nút "Xem như học viên" (app học viên chưa có đường dẫn thẳng tới trang giảng viên).
- Hiện trạng: commit `42fa363`, không có tệp đang dở của người khác trong worktree; giữ nguyên: phiên bản hồ sơ bất biến, bản đang hiện giữ tới khi Owner duyệt, Owner duyệt trong phiên của mình.

## 4. Cố ý không đụng
- App học viên và cách dựng manifest: không đổi.
- Không tự duyệt hồ sơ khi chứng chỉ được nhận: Owner vẫn đọc hồ sơ.

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| Trang Hồ sơ của tôi | Một nút, bảng 4 hàng | Giảng viên; ảnh và chứng chỉ giữ như B2/B4 | Playwright mới |
| Trang chi tiết giảng viên (Owner) | Thêm bảng 4 hàng | Owner; nút duyệt giữ như B3 | Playwright |
| `profile_submit`, `profile_save` | Gọi liền nhau khi lưu đủ ô | Bản chờ cũ bị thay (đã có) | Diễn tập PGlite |
| Dữ liệu staging | Nháp cũ thành bản chờ | 2 nháp hiện có | Đọc lại sau khi áp |

## 6. Bảo mật
- RPC trạng thái `security definer`, `search_path` rỗng, EXECUTE chỉ `service_role`; Edge lấy người gọi từ token; chỉ trả cờ của chính giảng viên (hoặc của giảng viên Owner đang xem), không dữ liệu học viên, email hay tệp.
- Migration ghi một lần có nhật ký kiểm toán; không tự duyệt.

## 7. Hoàn tác
- Trả giao diện về hai nút bằng revert commit; migration chỉ thêm hàm và bản chờ, bản chờ có thể bị Owner "Yêu cầu sửa" hoặc giảng viên rút.

## 8. Các bước
| Bước | Nội dung | Ai làm (agent/mca) | Cỡ |
|---|---|---|---|
| 1 | Bản vẽ B5, đánh giá B6 | agent | S |
| 2 | Owner duyệt B5/B6, trả lời mục 12 | Owner | S |
| 3 | Mã, migration, test | agent | M |
| 4 | Áp staging, deploy Edge, push | agent khi Owner yêu cầu | S |

## 9. Cách thử
1. GV1 mở Hồ sơ của tôi: thấy bảng 4 hàng, hàng Hồ sơ "đang chờ Owner".
2. Owner mở Giảng viên → GV1, duyệt hồ sơ; duyệt và bật một khóa của GV1.
3. Mở app học viên, vào khóa đó, chạm tên giảng viên.

## 10. Lệnh kiểm
- `npm run check:quick`
- `npm run test:unit`, `npm run check:ios15`, Playwright spec hồ sơ; đọc lại quyền trên staging sau khi áp.

## 11. Rủi ro còn lại
- Giảng viên lưu nhiều lần làm Owner nhận nhiều thông báo; giảm bằng giới hạn 10 bản/ngày (Owner chốt 1/12); quá giới hạn vẫn lưu nháp và báo mai gửi tiếp.
- iPhone iOS 15 thật và máy tính bảng: CHƯA CHẠY.

## 12. Cần duyệt
- Duyệt B5 và câu chữ.
- Cho chuyển nháp cũ thành bản chờ duyệt khi áp.
- Giới hạn gửi: đề xuất tối đa 10 bản/ngày.
- Áp migration, deploy Edge và push: cần Owner yêu cầu trong task.

## Progress
- [x] 1 Bản vẽ B5, B6 (1/12)
- [x] 2 Owner duyệt (1/12: B5/B6, chuyển nháp cũ, 10 bản/ngày)
- [x] 3 Mã: migration `20261201095044` (save_send, status, chuyển nháp cũ), Edge 3 action, bảng 4 hàng ở trang Hồ sơ và trang Owner, diễn tập PGlite 5/5, handler 2/2, Playwright
- [x] 4 Áp staging 1/12 (Owner "Áp, deploy và push"): migration `20261201095044`, Edge `owner-control-plane` v27, đọc lại PASS; [biên nhận](../../docs/status/receipts/2026-12-01-teacher-profile-save-send-staging.md)
- [x] 5 Owner xác nhận 1/12: đã duyệt hồ sơ, trang giảng viên hiện trên app học viên. Staging đọc lại: 1 GV hồ sơ đã duyệt, 1 khóa đang hiện, `page_live` đúng. Còn mở (chuyển sang PLAN.md): 1 hồ sơ GV khác chờ duyệt từ 1/12; chưa có lần bấm "Lưu hồ sơ" thật bằng tài khoản GV sau khi áp; iPhone iOS 15 và máy tính bảng CHƯA CHẠY.
