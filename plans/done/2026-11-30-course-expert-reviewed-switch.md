<!-- plan-template v1 -->
# Kế hoạch — Công tắc "chuyên gia đã thẩm định" cho từng khóa

> **ĐÃ ĐÓNG 18/12/2026** — Owner xác nhận "Đóng" trong chat ngày 18/12/2026 (dòng 20 PLAN.md). Chuyển từ `plans/active/`; nội dung giữ nguyên. Phần chưa chạy thật (nếu có) xem chính kế hoạch này và [Lộ trình tổng thể](../active/2026-12-17-master-roadmap-to-launch.md).

Trạng thái: **Owner đã duyệt 30/11 (6 câu trả lời ở mục 12); đã code, đã áp staging (migration `20261130065700`, Edge `owner-control-plane` v24); chờ Owner thử trên Preview.** Lập **trước khi sửa code**; đây cũng là phiếu tiếp nhận (intake) theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md). Kiểm bằng `npm run check:plan plans/done/2026-11-30-course-expert-reviewed-switch.md`. Khi xong, cập nhật `PLAN.md`. Bản vẽ: [expert-switch-mock.html](../active/expert-switch-mock.html) (bản xem: https://claude.ai/artifact/JKYZa5DWkJZN3Ec3MgRUHQ).

## 1. Mục tiêu
Owner 30/11: thêm công tắc "chuyên gia đã thẩm định" riêng cho từng khóa, mặc định **tắt**; khi **bật**, màn khóa trong app học viên có thêm nhãn "chuyên gia đã thẩm định"; khóa có công tắc tắt **vẫn hiện** cho học viên khi Owner đã duyệt và bật hiển thị. Công tắc không phải điều kiện để hiện; nó chỉ nói phần "Lợi ích và lưu ý" đã có chuyên gia xem. Chỉ Owner bật được. (Chữ "Nilaza" trong yêu cầu được hiểu là app MCY: Nilaza là sản phẩm khác; xin Owner xác nhận ở mục 12.)

## 2. Tiêu chí xong
- Công tắc mặc định tắt cho mọi khóa, kể cả 3 khóa hiện có; giảng viên không tự bật được (máy chủ từ chối `reviewed` khác `false` trong bản của giảng viên, đã có từ E1).
- Bật cho một bản khóa: ảnh chụp công khai có `guidance.reviewed:true` cho đúng bản đó; app hiện nhãn "Chuyên gia đã thẩm định" kèm một câu ghi chú; **tắt: app không hiện nhãn và không hiện ghi chú "đang chờ chuyên gia duyệt" (Owner 30/11, câu 2: ẩn)**.
- Bản mới của khóa (giảng viên sửa chữ) bắt đầu ở trạng thái tắt; bản cũ giữ trạng thái của nó tới khi bản mới được bật hiển thị.
- Khóa đã duyệt và bật hiển thị vẫn hiện khi công tắc tắt (kiểm bằng test).
- Tên chuyên gia chỉ Owner đọc được; không có trong ảnh chụp công khai, không lộ cho giảng viên hay học viên.
- `check:quick`, `npm test`, rehearsal PGlite, spec Playwright liên quan, `check:ios15` xanh.

## 3. Phạm vi sửa
- Backend: migration mới (bảng riêng `private.mcy_content_expert_review`, RPC đặt/đọc cho Owner, vá `mcy_content_snapshot` để gộp cờ vào `guidance.reviewed`), `supabase/functions/_shared/ownerControlPlane.ts` + `contentReview`/`contentWorkspace` (hành động Owner mới), không đổi `contentPublication.ts` nếu RPC gộp cờ.
- Staff: `src/staff/ContentHubPanel.tsx` (công tắc + ô tên chuyên gia ở phần thông tin phiên bản khóa), `src/staff/TeacherContentPanel.tsx`/`CourseWizard.tsx` (dòng chỉ đọc).
- Học viên: `src/courses/CourseDetailScreen.tsx` (nhãn), `src/i18n.ts` nếu cần chữ; `src/prototype.css` hoặc `src/courses` CSS cho nhãn (không dùng CSS mới theo INC-001).
- Tests: rehearsal PGlite mới, test handler, test snapshot/`contentSnapshot`, spec Playwright (Owner bật, học viên thấy nhãn).
- Mức rủi ro cao nhất: **R3** theo [review matrix](../../.claude/skills/mcy-change-review/references/review-matrix.md), vì RPC `security definer` mới trên dữ liệu thật và một lời khẳng định học viên đọc ("chuyên gia đã thẩm định") do Owner chịu trách nhiệm.
- Thiết kế (cổng [mcy-design-gate](../../.claude/skills/mcy-design-gate/SKILL.md)): bản vẽ mới [expert-switch-mock.html](../active/expert-switch-mock.html) kèm rà soát; **chờ Owner duyệt**.
- Hiện trạng: commit `e0de20b` trên nhánh `claude/course-expert-reviewed-switch`, tệp dở của người khác: không; hành vi đang chạy: ghi chú "đang chờ chuyên gia duyệt" khi `reviewed:false`, **thay theo quyết định câu 2: ẩn khi tắt**; 3 khóa trong ứng dụng đóng gói giữ `reviewed:false` (không nhãn, không ghi chú).

## 4. Cố ý không đụng
- Chữ của ghi chú chờ duyệt cũ (từng "đã chốt"): **Owner 30/11 bỏ hiển thị khi công tắc tắt**; mã chữ không còn dùng trong màn học viên.
- Bài video, bài đọc: công tắc chỉ cho khóa.
- Quy trình duyệt và công tắc hiển thị của Owner: không đổi.
- Giới hạn 20 lượt duyệt/24 giờ: công tắc không phải một lượt duyệt, không tính vào đó.

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| `mcy_content_snapshot` | gộp cờ vào `guidance.reviewed` | `contentPublication.ts`, ảnh chụp `manifest.json`, app đọc `contentSnapshot.ts` | test snapshot; mã băm bản không đổi vì cờ nằm ngoài payload |
| Màn khóa học viên | thêm nhãn khi `reviewed:true` | khóa đóng gói luôn `false`; khóa chưa có guidance không có mục | spec Playwright; iOS 15 không có CSS mới |
| ContentHub (Owner) | công tắc + tên chuyên gia | duyệt, hiển thị, ghi chú Owner | spec Owner |
| Giảng viên | dòng chỉ đọc | E1: giảng viên luôn lưu `reviewed:false` | test guard đã có |

## 6. Bảo mật
- Kho riêng `private`, RLS bật, thu hồi mọi quyền client, truy cập qua RPC `security definer` có `search_path` rỗng, EXECUTE chỉ cho `service_role`, kiểm lại danh tính Owner trong hàm; kiểm quyền hiệu lực gồm `TRUNCATE` và `PUBLIC`.
- Tên chuyên gia: dữ liệu của Owner, không đưa vào ảnh chụp công khai, không trả cho giảng viên; ghi nhật ký ai bật, lúc nào (cùng kho sự kiện hiển thị hiện có nếu phù hợp).
- Giảng viên không tự đặt được: guard E1 giữ; test phủ định.
- Trợ lý không bật công tắc thay Owner và không nhập tên chuyên gia.

## 7. Hoàn tác
- Tắt công tắc cho bản đó (một lần bấm) bỏ nhãn; để hiện lại ghi chú cũ cần sửa mã (một dòng ở `CourseDetailScreen.tsx`); migration chỉ thêm, không đổi dữ liệu cũ; vá ngược `mcy_content_snapshot` về bản trước nếu cần. Không xóa dữ liệu.

## 8. Các bước
| Bước | Nội dung | Ai làm (agent/mca) | Cỡ |
|---|---|---|---|
| 1 | Owner duyệt bản vẽ + 5 quyết định | Owner | S |
| 2 | Rehearsal PGlite (đỏ trước) rồi migration, RPC, vá snapshot | Claude | M |
| 3 | Hành động Owner trong Edge + test handler | Claude | M |
| 4 | ContentHub công tắc, nhãn học viên, dòng chỉ đọc cho giảng viên, spec | Claude | M |
| 5 | Cổng, áp staging + deploy Edge (khi Owner yêu cầu), biên nhận, merge | Claude + Owner | M |

## 9. Cách thử
1. Owner mở trang Nội dung, chọn một khóa đã duyệt, bật công tắc, nhập tên chuyên gia, lưu.
2. Mở app học viên (Preview) ở khóa đó: thấy nhãn "Chuyên gia đã thẩm định"; khóa khác để tắt vẫn hiện, kèm ghi chú cũ.
3. Đăng nhập GV1, sửa lợi ích của khóa, gửi duyệt: bản mới công tắc tắt; học viên vẫn thấy bản cũ cho tới khi Owner bật bản mới.

## 10. Lệnh kiểm
- `npm run check:quick`
- `npm test`, rehearsal PGlite mới, `npm run check:ios15`
- Playwright: spec Owner/ContentHub, `teacher-content`, spec khóa học viên liên quan
- iPhone iOS 15 thật: CHƯA CHẠY

## 11. Rủi ro còn lại
- Nhãn là lời khẳng định với học viên: Owner chịu trách nhiệm về việc có chuyên gia thật; hệ thống chỉ lưu tên và thời điểm, không kiểm bằng cấp.
- Chưa kiểm trên iPhone iOS 15 thật.
- Khóa đóng gói sẵn trong app (3 khóa `freeCourses.ts`) luôn `false`; chỉ khóa từ cơ sở dữ liệu mới có nhãn.
- **Mất lời nhắc an toàn khi tắt (hệ quả của câu 2):** khi công tắc tắt, màn học viên không còn câu "gợi ý chung, không phải lời khuyên y tế" ở mục lợi ích và lưu ý (câu đó chỉ còn khi bật). Phần "Chống chỉ định và lưu ý an toàn" và các lời nhắc dừng khi đau trong chính nội dung vẫn hiện. Owner chịu trách nhiệm quyết định này; đổi lại chỉ cần một dòng mã.

## 12. Cần duyệt
**Owner đã trả lời 30/11 (bản ghi lời Owner):** 1. Đồng ý. 2. Khi công tắc tắt, **ẩn** nhãn ghi chú (khác khuyến nghị giữ; làm theo Owner, rủi ro ghi ở mục 11). 3. Theo phương án đề xuất (gắn với bản). 4. Theo khuyến nghị (bắt buộc tên, chỉ Owner thấy). 5. Đúng, là app MCY. 6. Đồng ý áp migration và Edge lên staging cho lát này. Các mục dưới đây là câu hỏi gốc.

1. **Bản vẽ A–G** (nhãn, công tắc Owner, dòng chỉ đọc cho giảng viên) và chữ ★ nháp: "Chuyên gia đã thẩm định" và câu "Phần này đã được chuyên gia xem lại. Vẫn là gợi ý chung, không phải lời khuyên y tế."
2. **Khi công tắc tắt:** giữ ghi chú "đang chờ chuyên gia duyệt" (đã chốt, khuyến nghị) hay bỏ?
3. **Gắn công tắc với từng bản** (bản mới của khóa mặc định tắt, khuyến nghị) hay gắn với khóa (giữ cả khi giảng viên sửa chữ)?
4. **Bắt buộc ghi tên chuyên gia** khi bật (chỉ Owner thấy, khuyến nghị) hay không cần?
5. **"Nilaza"** trong yêu cầu có nghĩa là app MCY, đúng không?
6. Áp migration và Edge lên staging cho lát này: cần Owner yêu cầu trong tác vụ này; không `supabase db push`; không push `main`.

## Progress
- [x] Lập kế hoạch và bản vẽ (30/11)
- [x] Owner duyệt bản vẽ và mục 12 (30/11)
- [x] Rehearsal + migration (PGlite 5/5; staging `20261130065700`)
- [x] Edge + ContentHub + nhãn học viên (Edge `owner-control-plane` v24)
- [ ] Cổng (`npm test`, `check:ios15`), merge, PLAN.md; Owner thử bật/tắt trên Preview (CHƯA CHẠY)
