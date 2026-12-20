<!-- plan-template v1 -->
# Kế hoạch — LC3d giao diện Owner "Nội dung của giảng viên" (bước 2 của yêu cầu xóa)

Trạng thái: **ĐÃ ĐÓNG 20/12/2026** (Owner xác nhận đóng 20/12/2026 (chat), "theo đề xuất"; mọi ô tiến độ đã xong). Ghi chú trạng thái cũ ngay dưới đây giữ làm lịch sử: đã duyệt (Owner 12/12/2026, Q1–Q7 theo khuyến nghị; chữ nháp duyệt như đang viết). Lập **trước khi sửa code**; đây cũng là phiếu tiếp nhận theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md). Kiểm bằng `npm run check:plan plans/done/2026-12-12-lc3d-owner-content-ui.md`.

## 1. Mục tiêu
Lát L4 của [kế hoạch LC3d](../active/2026-12-12-lc3-owner-content-list-and-q7.md): thay câu "chưa có danh sách" ở bước 2 của một yêu cầu xóa tài khoản giảng viên bằng danh sách thật (khóa, bài video, bài đọc của đúng giảng viên đó), cho Owner chọn rồi chuyển sang MCY, chuyển cho giảng viên khác, hoặc ẩn, mỗi việc qua một hộp xác nhận; thêm mục "Đã chuyển đi" và lời nhắc không chặn ở bước 3 (Q1). Backend đã áp staging 12/12 ([kế hoạch R3](2026-12-12-lc3d-backend-r3.md)); lát này không đổi backend.

## 2. Tiêu chí xong
- Bước 2 hiện danh sách dạng cây đúng bảng vẽ: bộ lọc Tất cả / Đang hiện / Đã ẩn / Đã chuyển đi, chọn khóa thì chọn bài trong khóa (bỏ từng bài được), thanh thao tác, hộp xác nhận MCY và giảng viên khác, xem trước như học viên thấy, các trạng thái A–H.
- Bộ lọc chạy trên mọi trang đã tải (tải hết có trần, nút "Xem thêm"), ghi rõ khi chưa tải hết; id chuyển được khử trùng, lô ≤ 100, nói rõ lô nào lỗi; con trỏ hết hạn thì tải lại từ đầu.
- Bài đọc chuyển được sang MCY, không chuyển được cho giảng viên khác (Q5).
- Test đơn vị helper mới trong `scripts/run-suite.mjs`; spec Playwright fixture cho mọi trạng thái, ảnh vào `test-results/`.
- `check:quick`, `typecheck`, `test:unit`, `check:ios15`, spec Owner liên quan xanh.

## 3. Phạm vi sửa
- `src/staff/TeacherDeletionQueuePanel.tsx`, `src/staff/TeacherDeletionContent.tsx` (mới, tải lười), `src/staff/teacherDeletionContentModel.ts` (mới, logic thuần), `src/staff/LearnerPreviewCard.tsx` (mới, tách từ `ContentHubPanel.tsx`), `src/staff/ContentHubPanel.tsx` (chỉ dùng thành phần tách), `src/staff/teacherDeletionStaff.ts` (chữ), `src/staff/owner-deletion.css`, `src/backend/teacherDeletionClient.ts` (hàm chuyển có kiểu, tải hết trang), `tests/` (fake, spec, unit), `scripts/run-suite.mjs`, `PLAN.md`, hai kế hoạch LC3d.
- Mức rủi ro cao nhất: R2 theo [review matrix](../../.claude/skills/mcy-change-review/references/review-matrix.md), vì là giao diện Owner gọi thao tác ghi đã có (chuyển chủ sở hữu, ẩn) qua Edge đã duyệt; không đổi backend, quyền hay dữ liệu.
- Thiết kế (cổng mcy-design-gate): canvas MCY https://claude.ai/artifact/Uxw44YQsBvUdCFffPfPcHg — #artboard-LC3d-Owner-noi-dung-giang-vien, #artboard-LC3d-Hoc-vien-ten-giang-vien-MCY, #artboard-LC3d-Danh-gia; Owner duyệt 12/12/2026.
- Hiện trạng: commit `79cd660`, không có tệp dở của người khác; hành vi phải giữ: bước 1/3/4 của yêu cầu xóa, xem trước trong thẻ Nội dung, mọi spec Owner hiện có.

## 4. Cố ý không đụng
- `supabase/` (chỉ đọc): không migration, không Edge, không áp staging, không `sync_content_snapshot`.
- Nhãn "MCY biên soạn" trong `ContentHubPanel.tsx`, `BulkReviewPanel.tsx`, `BulkVisibilityPanel.tsx` (phát hiện L5 của rà soát R3): giữ nguyên, ghi trong báo cáo.
- Runtime bảo vệ, app học viên.

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| Thẻ Giảng viên → yêu cầu xóa → bước 2 | danh sách thật thay câu chờ | Owner | spec `owner-teacher-deletion` |
| `teacher_deletion_content_transfer` | được gọi từ UI, lô ≤ 100 | Owner; quota chung 100 thao tác/24 giờ | unit + spec fixture |
| `set_visibility` (ẩn) | được gọi từ bước 2 | Owner; giới hạn 200/24 giờ | spec fixture |
| Xem trước trong thẻ Nội dung | tách thành phần dùng chung | Owner | spec Owner nội dung hiện có |

Xét: giao diện/trợ năng (cây, nhãn đọc màn hình, 44px, giảm chuyển động), dữ liệu (không đổi), nội dung (chỉ tiêu đề, số đếm; không email/UUID), iOS 15 (tải lười, không cú pháp mới; `check:ios15`).

## 6. Bảo mật
- Chỉ gửi id lấy từ danh sách của chính yêu cầu (RPC chuyển không kiểm id thuộc giảng viên nào); không hiển thị id, email, dữ liệu học viên; mọi thao tác ghi cần bấm và xác nhận; không tự thử lại khi bận/giới hạn.

## 7. Hoàn tác
- Revert commit của lát này; backend giữ nguyên (bước 2 quay về câu "chưa có danh sách").

## 8. Các bước
| Bước | Nội dung | Ai làm (agent/mca) | Cỡ |
|---|---|---|---|
| 1 | Kế hoạch này + check:plan | agent | S |
| 2 | Helper client/model + unit test | agent | M |
| 3 | Tách xem trước + màn bước 2 + chữ + CSS | agent | L |
| 4 | Fake + spec + ảnh | agent | M |
| 5 | Cổng R2, PLAN.md, báo cáo | agent | S |

## 9. Cách thử
1. Mở thẻ Giảng viên, mở một yêu cầu xóa đang chờ, xem bước 2: danh sách, bộ lọc, chọn khóa, xem trước.
2. Chọn vài mục, bấm "Chuyển sang MCY", đọc hộp xác nhận rồi bấm Hủy (chỉ chuyển thật khi muốn).
3. Trên staging thật cần đăng nhập Owner (chưa kiểm trong lát này).

## 10. Lệnh kiểm
- `npm run check:quick`, `npm run typecheck`, `npm run test:unit`, `npm run check:ios15`
- Playwright (msedge, `--timeout=90000`): `tests/owner-teacher-deletion.spec.ts` + spec Owner nội dung/giảng viên liên quan

## 11. Rủi ro còn lại
- Fixture chỉ là bằng chứng giao diện: chưa kiểm JWT thật, staging, iPhone iOS 15 thật.
- Chuyển nhiều lô không nguyên tử giữa các lô (mỗi lô thì nguyên tử); báo cáo nói rõ lô nào lỗi.

## 12. Cần duyệt
- Không có thao tác ra ngoài trong lát này. Gộp vào `main` và push cần Owner yêu cầu.

## Progress
- [x] 1 Kế hoạch (12/12)
- [x] 2 Helper + unit test (12/12, `0ff658d`): `readMoreDeletionContent`, `uniqueItemIds`, `transferDeletionContent` (lô ≤100, báo lô hỏng), mô hình bước 2, thẻ `LearnerPreviewCard` dùng chung; unit 25/25
- [x] 3 Màn bước 2 (12/12, `38d46b6`): `TeacherDeletionContent.tsx` tải lười trong yêu cầu xóa; bước 3 chỉ nhắc "Còn N bài đang hiện…", không chặn
- [x] 4 Fake + spec + ảnh (12/12, `f3dae79`): 10 spec LC3d + 6 spec LC3 cũ, ảnh `test-results/lc3d-owner-*.png`; sửa lỗi kết quả bị bỏ qua sau khi React StrictMode gắn lại màn
- [x] 5 Cổng (12/12): `check:quick`, `typecheck`, unit 25/25, `test:unit` (lần 2 PASS hết), `check:ios15` tĩnh PASS; Playwright `owner-teacher-deletion` + `teacher-account-deletion` 22/22; hồi quy staff Owner 144/145 (content-hub:209 trượt cả ở commit gốc `79cd660`, lỗi có sẵn: danh sách tab). CHƯA: JWT thật/staging, iPhone iOS 15, trình đọc màn hình
- [x] 6 Sửa điểm Low của reviewer độc lập (12/12, `06a8c7f`, `2f6fa03`, `6b1551b`): L1–L7, L9–L11 (L8 + phần backend của L6 ghi ở `plans/backlog/2026-12-12-lc3d-r3-review-findings.md`); 4 chữ NHÁP mới chờ Owner duyệt (`requestChanged`, `reloadFailed`, `reloading`, `hideTooMany`). Cổng: check:quick, typecheck, unit 25/25 + client, test:unit, check:ios15 tĩnh PASS; Playwright 26/26
- [x] 7 Owner duyệt 4 câu chữ NHÁP mới (12/12/2026, trong chat: "Duyệt 4 câu"): yêu cầu đổi trạng thái; chưa tải lại được danh sách; đang tải lại; ẩn tối đa 100. Gộp main cục bộ `7013183`; CHƯA push, CHƯA JWT thật, CHƯA iPhone
