<!-- plan-template v1 -->
# Kế hoạch — LC3b: vẽ màn giảng viên, Owner, học viên khi giảng viên xóa tài khoản

Trạng thái: chờ duyệt (bản vẽ đã lên canvas 11/12, chờ Owner duyệt). Lập **trước khi sửa code**; đây cũng là phiếu tiếp nhận (intake) theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md). Kiểm bằng `npm run check:plan plans/active/2026-12-11-lc3-teacher-screens-design.md`. Khi xong, cập nhật `PLAN.md`.

## 1. Mục tiêu
Chỉ qua cổng thiết kế cho LC3 (giảng viên yêu cầu xóa tài khoản): vẽ trên canvas MCY mọi màn giảng viên (máy tính bảng/máy tính), hàng đợi và danh sách việc của Owner, màn học viên (điện thoại 390×844) khi lớp chuyển sang "Giảng viên MCY", cùng một bảng đánh giá theo mẫu R0. Owner đồng ý cho vẽ ngày 11/12 ("Đồng ý vẽ màn giảng viên LC3"). Chữ đã chốt 10/12 lấy nguyên văn từ [LC3_Q10_TEACHER_DELETION_COPY_DRAFT.vi.md](../../docs/status/LC3_Q10_TEACHER_DELETION_COPY_DRAFT.vi.md); chữ thêm đánh dấu "chữ nháp"; các điểm pháp lý ⚑ giữ cờ. Backend đã có trên staging (kế hoạch [LC3](2026-12-05-lc3-teacher-deletion-request.md), [C1](../done/2026-12-11-lc3-c1-deadlock-fix.md)).

## 2. Tiêu chí xong
- Bốn bảng mới trên trang "Lớp trực tuyến" của canvas, mỗi bảng ghi "chờ Owner duyệt", bảng LC3 cũ (5/12) còn nguyên.
- Mọi trạng thái backend có màn: gửi, còn việc chặn, đã duyệt/đang xóa, từ chối, đã rút, đã xóa, đang tải, lỗi, quá giới hạn, bận/trang cũ, công tắc tắt.
- Owner trả lời các câu hỏi ở mục 12 và duyệt (hoặc yêu cầu sửa) bản vẽ.
- `npm run check:plan` và `npm run check:quick` xanh.

## 3. Phạm vi sửa
- Canvas MCY (Artifact công khai): thêm `project/LC3b-Giang-vien-xoa-tai-khoan.dc.html`, `project/LC3b-Owner-hang-doi-xoa.dc.html`, `project/LC3b-Hoc-vien-lop.dc.html`, `project/LC3b-Danh-gia.dc.html` và cập nhật `project/canvas.json` (một ghi chú tiêu đề, bốn bảng). Trong repo: tệp kế hoạch này và một dòng trong `PLAN.md`.
- Mức rủi ro cao nhất: R0 theo [review matrix](../../.claude/skills/mcy-change-review/references/review-matrix.md), vì không đổi mã, dữ liệu hay backend; chỉ bản vẽ và tài liệu.
- Thiết kế (cổng [mcy-design-gate](../../.claude/skills/mcy-design-gate/SKILL.md)): chưa có, vẽ trước. Bảng: [giảng viên](https://claude.ai/artifact/Uxw44YQsBvUdCFffPfPcHg#artboard-LC3b-Giang-vien-xoa-tai-khoan), [Owner](https://claude.ai/artifact/Uxw44YQsBvUdCFffPfPcHg#artboard-LC3b-Owner-hang-doi-xoa), [học viên](https://claude.ai/artifact/Uxw44YQsBvUdCFffPfPcHg#artboard-LC3b-Hoc-vien-lop), [đánh giá](https://claude.ai/artifact/Uxw44YQsBvUdCFffPfPcHg#artboard-LC3b-Danh-gia). Canvas phiên bản 1796962674-72bb.
- Hiện trạng: commit 9b49e13, tệp đang dở của người khác: không; hành vi đang chạy phải giữ: mọi bảng khác trên canvas.

## 4. Cố ý không đụng
- `src/`, `supabase/`: chưa viết mã khi Owner chưa duyệt bản vẽ.
- Bảng LC3 nháp 5/12: giữ để đối chiếu; Owner quyết xóa hay giữ.
- Chữ đã chốt 10/12: không đổi nghĩa, không sửa tệp chữ.

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| Canvas MCY (công khai) | Thêm 4 bảng, 1 ghi chú | Owner, agent; mọi bảng cũ | Đọc lại canvas.json sau khi đăng: 102 bảng, bảng LC3 cũ còn, tệp khớp sha256 bản cục bộ |
| `PLAN.md` | Thay một cụm chữ trong dòng LC3 | Mọi agent đọc lúc bắt đầu | Thay tại chỗ, không thêm dòng |

Xét: giao diện/điều hướng/ngôn ngữ/trợ năng (chỉ trên bản vẽ), lưu trữ/dữ liệu/API/schema (không), danh tính/vai trò/đồng ý (không), nội dung/media/AI (không), web/native/runtime bảo vệ (không), build/cấu hình (không), iOS 15 (bản vẽ có ghi chú, chưa có mã), quy trình (không).

## 6. Bảo mật
- Canvas công khai: không có email, tên thật hay bí mật; người và mã yêu cầu đều giả (Giảng viên A, XOA-3F9A2C). Bản vẽ ghi rõ giảng viên không thấy lý do lỗi nội bộ, ghi chú từ chối hay dữ liệu học viên.

## 7. Hoàn tác
- Đăng lại canvas từ phiên bản 1796899212-0f3f hoặc xóa bốn tệp LC3b và ghi chú `lc3b-title`; revert commit trong repo.

## 8. Các bước
| Bước | Nội dung | Ai làm (agent/mca) | Cỡ |
|---|---|---|---|
| 1 | Đọc chữ đã chốt, backend LC3 (RPC, giới hạn, lỗi), điều hướng giảng viên/Owner | agent | S |
| 2 | Vẽ bốn bảng, đăng lên canvas (patch) | agent | M |
| 3 | Tự đánh giá: người dùng, tốc độ, bảo mật, trợ năng, iOS 15 | agent | S |
| 4 | Owner xem, trả lời câu hỏi mục 12, duyệt hoặc yêu cầu sửa | Owner | S |
| 5 | Sau khi duyệt: kế hoạch mã riêng cho màn giảng viên/Owner/học viên | agent | L |

## 9. Cách thử
1. Mở canvas, trang "Lớp trực tuyến", kéo xuống dưới cùng, xem dải "LC3 · Màn giảng viên, Owner và học viên…" (hoặc mở thẳng các liên kết ở mục 3).
2. Đọc chú thích màu: viền nét đứt = chữ nháp, ⚑ = cần người hiểu luật xem.
3. Trả lời các câu hỏi ở mục 12.

## 10. Lệnh kiểm
- `npm run check:quick`
- `npm run check:plan plans/active/2026-12-11-lc3-teacher-screens-design.md`
- R0: không cần test:unit, check:ios15 hay test:runtime vì không đổi mã.

## 11. Rủi ro còn lại
- Bản vẽ chưa được Owner duyệt; chữ nháp có thể đổi.
- Hồ sơ biên tập cũ (9 loại) chặn xóa mà chưa có nút gỡ; cần việc kỹ thuật riêng nếu đếm > 0.
- Các điểm pháp lý ⚑ (a)–(d) vẫn mở; bản vẽ không phải ý kiến pháp lý.
- Chưa kiểm hiển thị bảng trong trình duyệt đã đăng nhập (khung trình duyệt của agent chưa đăng nhập claude.ai).

## 12. Cần duyệt
- Duyệt bốn bảng LC3b (hoặc yêu cầu sửa) và các chữ nháp.
- Q1. Lối vào: mục "Tài khoản" riêng cuối thanh bên giảng viên (khuyên) hay nằm trong "Hồ sơ của tôi"?
- Q2. Ô xác nhận nhận "XÓA", "xóa", "XOA" không phân biệt hoa thường (khuyên: có).
- Q3. Cho giảng viên rút yêu cầu cả sau khi Owner duyệt, tới khi xóa xong, như backend đang cho (khuyên: giữ).
- Q4. Cho gửi yêu cầu khi còn việc chặn, để giảng viên ẩn bài và ngừng nhận học viên ngay (khuyên: có).
- Q5. Hàng đợi Owner nằm trong tab "Giảng viên" có số đếm (khuyên: có).
- Q6. Hồ sơ biên tập cũ: chỉ hiện số đếm, nếu > 0 thì mở việc kỹ thuật riêng (khuyên: có).
- Q7. Bài video chuyển sang MCY cũng hiện "Giảng viên MCY" (khuyên: có).
- Q8. Khi công tắc tắt, hiện ghi chú dẫn tới trang công khai delete-account.html (khuyên: có).
- Q9. Giữ hay xóa ba bảng LC3 nháp 5/12 sau khi duyệt LC3b (khuyên: giữ tới khi mã xong, rồi xóa).
- Không có thao tác ra ngoài trong việc này (không push, deploy, migration, gửi mail).

## Progress
- [x] 1 Đọc chữ đã chốt và backend
- [x] 2 Vẽ và đăng bốn bảng (canvas 1796962674-72bb)
- [x] 3 Tự đánh giá (bảng LC3b-Danh-gia)
- [x] 4 Owner duyệt (11/12/2026, trong chat: "Theo khuyến nghị" cho Q1–Q9, tức mọi câu theo phương án đứng đầu; chữ nháp được duyệt cùng, chữ ⚑ pháp lý vẫn chờ người có chuyên môn). Q1 mục "Tài khoản" riêng; Q2 nhận XÓA/xóa/XOA; Q3 cho rút sau khi duyệt; Q4 cho gửi khi còn việc chặn; Q5 hàng đợi trong tab Giảng viên; Q6 hồ sơ cũ chỉ hiện số đếm; Q7 hiện "Giảng viên MCY" cho bài đã chuyển; Q8 ghi chú dẫn tới delete-account.html khi tắt; Q9 giữ ba bảng nháp 5/12 tới khi mã xong
- [ ] 5 Kế hoạch mã (chưa làm, chưa có mã)
