<!-- plan-template v1 -->
# Kế hoạch — LC3c: viết mã màn giảng viên, Owner, học viên khi giảng viên xóa tài khoản

Trạng thái: đã duyệt (Owner duyệt bản vẽ 11/12/2026, Q1–Q9 theo khuyến nghị; lệnh viết mã cùng ngày). Lập **trước khi sửa code**; đây cũng là phiếu tiếp nhận (intake) theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md). Kiểm bằng `npm run check:plan plans/active/2026-12-11-lc3-teacher-screens-code.md`. Khi xong, cập nhật `PLAN.md`.

## 1. Mục tiêu
Viết giao diện cho LC3 (giảng viên yêu cầu xóa tài khoản) đúng bốn bảng LC3b Owner đã duyệt 11/12/2026: mục "Tài khoản" của giảng viên (gửi, rút, việc chặn, ngừng nhận học viên, ẩn bài), hàng đợi và danh sách việc của Owner trong tab "Giảng viên" (duyệt, từ chối, xóa, thử lại), và "Giảng viên MCY" cho học viên khi lớp không còn tên giảng viên. Backend và Edge đã áp staging (migration `20261210163215`, sửa C1 `20261211040058`) và **không đổi** trong việc này. Chữ đã chốt 10/12 ([LC3_Q10](../../docs/status/LC3_Q10_TEACHER_DELETION_COPY_DRAFT.vi.md)) giữ nguyên nghĩa; chữ nháp trên bảng được Owner duyệt cùng bản vẽ, vẫn ghi là chữ nháp; điểm pháp lý ⚑ giữ cờ, không nói là đã được duyệt pháp lý.

## 2. Tiêu chí xong
- Giảng viên: mục "Tài khoản" cuối thanh bên, tải lười; đủ trạng thái A–J trên bảng; không bao giờ thấy mã lỗi nội bộ, ghi chú Owner, email hay UUID.
- Owner: hàng đợi có số đếm và dấu "Quá 7 ngày" (chỉ là mốc, không hạn trong mã), danh sách 4 bước, hộp từ chối 5 lý do cố định, trạng thái bận/thử lại, đã xóa trước đó, rỗng, lỗi, giới hạn 100/24 giờ, công tắc tắt; hồ sơ biên tập cũ chỉ hiện số đếm (Q6). Mọi thao tác Owner cần bấm rõ ràng và hộp xác nhận.
- Học viên: lớp không có tên giảng viên hiện "Giảng viên MCY".
- Client kiểu `liveClassesClient`: mọi câu trả lời kiểm theo hợp đồng, lạ thì "chưa dùng được", không đoán. Có test Node (gồm quét nguồn iOS 15) trong danh sách `unit`.
- `npm run check:quick`, test mới, `npm run test:unit`, `npm run check:ios15`, Playwright fixture giảng viên + Owner (ảnh mỗi trạng thái chính) xanh.

## 3. Phạm vi sửa
- Thêm: `src/backend/teacherDeletionClient.ts`, `src/staff/teacherDeletionStaff.ts` (chữ, nhãn, hàm thuần), `src/staff/TeacherAccountPanel.tsx`, `src/staff/TeacherDeletionQueuePanel.tsx`, `src/staff/owner-deletion.css`, `tests/teacher-deletion-client.test.mjs`, `tests/support/teacherDeletionFake.ts`, `tests/teacher-account-deletion.spec.ts`, `tests/owner-teacher-deletion.spec.ts`.
- Sửa: `src/staff/teacher.tsx` (mục "Tài khoản"), `src/staff/owner.tsx` (hàng đợi trong tab Giảng viên, số trên tab, mở tab Lớp trực tuyến), `src/classes/LiveClasses.tsx` + `src/i18n/liveClasses.ts` (chữ "Giảng viên MCY"), `scripts/run-suite.mjs`, `package.json` (một script test), `PLAN.md`.
- Mức rủi ro cao nhất: R2 theo [review matrix](../../.claude/skills/mcy-change-review/references/review-matrix.md), vì giao diện nhân sự cho một thao tác không hoàn tác được (xóa tài khoản), nhưng không đổi backend, dữ liệu hay quyền.
- Thiết kế (cổng [mcy-design-gate](../../.claude/skills/mcy-design-gate/SKILL.md)): Owner duyệt 11/12/2026 (Q1–Q9 theo khuyến nghị). Bảng: [giảng viên](https://claude.ai/artifact/Uxw44YQsBvUdCFffPfPcHg#artboard-LC3b-Giang-vien-xoa-tai-khoan), [Owner](https://claude.ai/artifact/Uxw44YQsBvUdCFffPfPcHg#artboard-LC3b-Owner-hang-doi-xoa), [học viên](https://claude.ai/artifact/Uxw44YQsBvUdCFffPfPcHg#artboard-LC3b-Hoc-vien-lop), [đánh giá](https://claude.ai/artifact/Uxw44YQsBvUdCFffPfPcHg#artboard-LC3b-Danh-gia); canvas phiên bản 1796998417-42a7; kế hoạch bản vẽ [LC3b](2026-12-11-lc3-teacher-screens-design.md).
- Hiện trạng: commit 481d161, tệp đang dở của người khác: không; hành vi đang chạy phải giữ: mọi mục thanh bên giảng viên, các tab Owner, danh sách giảng viên và ô mời, màn lớp học viên.

## 4. Cố ý không đụng
- `supabase/` (migration, Edge, hợp đồng): đã áp, chỉ đọc. Client nhập `teacherDeletionContract.ts` (không import, an toàn iOS 15) để kiểm câu trả lời.
- Thông báo trong `AccountDetailScreen` và đoạn trên `public/delete-account.html` (mục 1–2 của tệp chữ Q10): tệp chữ ghi "đổi cùng lúc", nhưng mục 1 cần mã lỗi backend phân biệt giảng viên với quản trị; ngoài phạm vi được giao, để Owner quyết.
- Bước 2 "Nội dung" của Owner (chọn bài để chuyển sang MCY/giảng viên khác): hợp đồng không trả danh sách bài của giảng viên theo yêu cầu (chỉ số đếm), danh sách nội dung của Owner không có mã tác giả. Không đoán theo tên; bước này chỉ hiện số đếm và ghi rõ còn thiếu, báo Owner.
- "Giảng viên MCY" cho video đã chuyển (Q7): nhãn tác giả do Edge dựng (`contentPublication.ts`), bài đã chuyển hiện nhãn biên tập MCY; đổi cần sửa Edge (ngoài phạm vi), báo Owner.

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| Thanh bên giảng viên | Thêm nhóm + mục "Tài khoản" cuối cùng | Giảng viên; mọi mục cũ | Playwright mở mục mới; spec giảng viên cũ vẫn chạy |
| Tab "Giảng viên" của Owner | Thêm hàng đợi trên danh sách giảng viên, số trên tab | Owner; ô mời, danh sách | Playwright Owner; spec Owner cũ |
| Màn lớp học viên | Chuỗi tên giảng viên khi null | Học viên web | Test client + một dòng mã |
| Edge `teacher-collaboration`, `owner-control-plane` | Không đổi; gọi thêm các action LC3 đã có | — | Công tắc Edge tắt → màn "tạm thời chưa…" |

Xét: giao diện/điều hướng/trợ năng (có, nhãn đọc màn hình, ≥44px, giảm chuyển động), lưu trữ/dữ liệu/API/schema (không), danh tính/vai trò/đồng ý (không; máy chủ kiểm lại), nội dung/media/AI (không), web/native/runtime bảo vệ (không đụng), build/cấu hình (một script test), iOS 15 (mã staff + một chuỗi học viên; quét nguồn), quy trình (không).

## 6. Bảo mật
- Client không tin chính mình: mọi câu trả lời qua bộ kiểm của hợp đồng; lạ là "chưa dùng được". Mã lỗi không bao giờ hiện thô; giảng viên không thấy `last_error_code`, ghi chú Owner, email hay UUID (chỉ mã yêu cầu XOA-…).
- Xác nhận của giảng viên gửi hằng số `REQUEST_ACCOUNT_DELETION`; Owner phải gõ đúng mã yêu cầu; mọi thao tác Owner qua hộp xác nhận. Không thư viện mới.

## 7. Hoàn tác
- Công tắc Edge `MCY_LIVE_TEACHER_DELETION_ENABLED` (mặc định tắt): tắt thì mọi màn hiện ghi chú "tạm thời chưa…" và dẫn tới trang công khai delete-account.html. Hoặc revert các commit của nhánh.

## 8. Các bước
| Bước | Nội dung | Ai làm (agent/mca) | Cỡ |
|---|---|---|---|
| 1 | Client có kiểu + test Node (quét iOS 15) | agent | M |
| 2 | Màn giảng viên "Tài khoản" | agent | M |
| 3 | Hàng đợi + danh sách việc Owner | agent | L |
| 4 | "Giảng viên MCY" cho học viên | agent | S |
| 5 | Playwright fixture + ảnh, các cổng, tự rà soát R2 | agent | M |
| 6 | Owner thử trên staging sau khi bật công tắc DB và env Edge | Owner | S |

## 9. Cách thử
1. (Sau khi Owner bật công tắc) Đăng nhập workspace giảng viên thử, mở "Tài khoản", gửi yêu cầu (gõ XÓA), xem mã XOA-…, thử ngừng nhận học viên và ẩn bài, rút yêu cầu.
2. Đăng nhập Owner, tab "Giảng viên": xem hàng đợi, mở yêu cầu, xem 4 bước, thử từ chối; với tài khoản thử, gõ mã để duyệt và xóa.
3. Trước khi bật: xem ảnh trong `test-results/` từ Playwright.

## 10. Lệnh kiểm
- `npm run check:quick`
- `npm run check:plan plans/active/2026-12-11-lc3-teacher-screens-code.md`
- `npm run test:teacher-deletion-client`, `npm run test:unit`, `npm run check:ios15`
- Playwright: `tests/teacher-account-deletion.spec.ts`, `tests/owner-teacher-deletion.spec.ts` (+ spec giảng viên/Owner lớp trực tuyến cũ)

## 11. Rủi ro còn lại
- Chưa chạy trên staging thật (cần công tắc DB + env Edge), chưa iPhone iOS 15 thật, chưa TalkBack/VoiceOver.
- Bước 2 Owner (chuyển nội dung) chưa có danh sách bài: chờ Owner quyết thêm trường ở backend hay để "ẩn khi xóa".
- Chữ ⚑ pháp lý chưa có người có chuyên môn xem.

## 12. Cần duyệt
- Bước 2 Owner: thêm danh sách bài theo yêu cầu ở backend (việc mới) hay giữ "chỉ số đếm, bài sẽ bị ẩn khi xóa".
- Q7 video: đổi nhãn bài đã chuyển ở Edge thành "Giảng viên MCY" (việc mới) hay giữ nhãn biên tập MCY.
- Thông báo AccountDetailScreen và delete-account.html (mục 1–2 tệp chữ Q10): làm trong việc riêng.
- Không có thao tác ra ngoài (không push, deploy, migration, gửi mail).

## Progress
- [x] 1 Client + test (`da27d45`, 14/14)
- [x] 2 Màn giảng viên (`c6366e4`)
- [x] 3 Màn Owner (`020b187`)
- [x] 4 Học viên: "Giảng viên MCY" cho lớp (`020b187`); video cần đổi Edge (Q7), chưa làm
- [x] 5 Kiểm + tự rà soát R2 (Playwright fixture, `check:quick`, `test:unit`, `check:ios15`; iPhone thật CHƯA CHẠY)
- [x] 5b Owner duyệt hai câu chữ mới 12/12/2026 ("Duyệt 2 câu chữ trên"): "Hàng đợi xóa tài khoản giảng viên chưa có trên máy chủ này. Ô mời và danh sách giảng viên vẫn dùng được." và "Chức năng xóa tài khoản giảng viên đang tắt." Vẫn là chữ nháp, chưa qua người hiểu luật
- [ ] 5c Owner yêu cầu 12/12: bước 2 Owner phải xem danh sách khóa học và nội dung từng bài trước khi quyết định chuyển giao (cần vẽ lại bảng, Owner duyệt, rồi mới code); Q7 video: Owner đồng ý đổi Edge (chưa deploy, cần yêu cầu riêng)
- [ ] 6 Owner thử trên staging
