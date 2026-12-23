<!-- plan-template v1 -->
# Kế hoạch — PL-05 gói dự phòng chỉ chứa 15 clip tối thiểu (phần mã) và bảng việc Owner

Trạng thái: Owner ra lệnh triển khai 21/12/2026 ("Triển khai PL-05 sau khi gộp xong"), căn cứ OD-08 đã ghi 20/12 ("15 clip tối thiểu cho 1.0 … Gói dự phòng chỉ chứa clip đã duyệt"). Phần **Owner xác nhận D1–D4 từng clip trong Content Hub là việc của Owner, tôi không làm thay**. Lập **trước khi sửa code**; đây cũng là phiếu tiếp nhận (intake) theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md). Kiểm bằng `npm run check:plan plans/done/2026-12-21-pl05-bundle-15-clips.md`. Khi xong, cập nhật `PLAN.md`.

**23/12/2026: Owner xác nhận chuyển kế hoạch này sang `plans/done/` (phần mã, đã gộp qua PR #12, `5df11c6`). Việc Owner xác nhận D1–D4 cho 15 clip VẪN MỞ; theo dõi ở `PLAN.md` và [PL05_OWNER_SHEET](../../docs/release/PL05_OWNER_SHEET.vi.md), không đóng cùng kế hoạch này.**

## 1. Mục tiêu
Khi app không tải được bản chụp nội dung công khai (mất mạng, lỗi, manifest rỗng), nó rơi về **gói đóng sẵn 38 clip**, trong đó 23 clip chưa nằm trong danh sách Chút/chương trình 7 ngày và chưa ai xác nhận quyền, phụ đề, duyệt chuyên môn (PLAN #10d). OD-08 quyết: 1.0 chỉ cần **15 clip tối thiểu**, gói dự phòng chỉ chứa clip đã duyệt. Việc này làm phần mã: gói dự phòng chỉ trả 15 clip đã khai cho Chút và chương trình 7 ngày; cộng một test khóa ba điều: (a) đúng 15 clip, (b) 15 clip phủ mọi clip của 4 chuỗi Chút, màn dừng/đau và cả 7 ngày chương trình, (c) không clip ngoài danh sách lọt vào gói dự phòng. Kèm bảng 15 dòng để Owner điền xác nhận.

## 2. Tiêu chí xong
- Khi không có bản chụp công khai, Khám phá và mọi nơi dùng danh mục chỉ thấy đúng 15 clip: `gentle` 01, 02, 04, 06, 07, 08, 09, 10, 11, 12, 13, 14, 15, 16 và `poses` 27; nhóm "Chuỗi tư thế cơ bản" và các clip khác không hiện; nhóm rỗng không hiện.
- Chút (4 vùng, bản ngắn), chương trình 7 ngày và màn đau vẫn phát đủ, không rơi về chuỗi dự phòng.
- Test mới trong `unit`; `free-courses-contract` (kiểm 38 bản ghi nguồn) vẫn xanh vì file nguồn không đổi.
- `check:quick`, `check:ios15`, `test:unit`, `check:video-catalog`, `check:practice-catalog` và các spec Khám phá/Chút xanh; CI xanh.
- Bảng việc Owner 15 dòng nằm ở `docs/release/PL05_OWNER_SHEET.vi.md`; **không ghi bản duyệt thay Owner**.
- **Owner ra lệnh gộp** (tôi không gộp khi chưa có lệnh).

## 3. Phạm vi sửa
- `src/courses/bundledApproved.ts` (mới: danh sách 15 khóa và hàm lọc), `src/courses/contentSnapshot.ts` (nhánh dự phòng gọi hàm lọc), `tests/bundled-approved.test.mjs` (mới) + `scripts/run-suite.mjs` (một dòng), các spec Playwright đang dựa vào gói 38 clip, `docs/release/PL05_OWNER_SHEET.vi.md`, `PLAN.md`.
- Vùng: Learner app + Tests + Docs. Không đụng vùng bảo vệ, `content/` (JSON bài đã duyệt), `freeCourses.ts` (nguồn 38 bản ghi giữ nguyên; script kiểm danh mục video còn dùng nó).
- Mức rủi ro cao nhất: R2 (danh mục nội dung/phát) theo [review matrix](../../.claude/skills/mcy-change-review/references/review-matrix.md); không đổi dữ liệu, quyền, backend.
- Thiết kế (cổng [mcy-design-gate](../../.claude/skills/mcy-design-gate/SKILL.md)): miễn bố cục (PL1 ghi "không đổi bố cục"); chỉ số clip hiện ra khi dự phòng thay đổi. Owner đã chốt số 15 ở OD-08.
- Hiện trạng: `main` sau `59b35d5`; không có tệp dở của người khác.

## 4. Cố ý không đụng
- Đường chính: khi có bản chụp công khai thì app dùng đúng bản đó (Owner duyệt và bật hiển thị trong Content Hub quyết định ai hiện); không đổi.
- Nội dung 23 clip còn lại và 14 bài đọc: ẩn/hoãn là việc Owner (tắt công tắc hiển thị), không cần cho 1.0.
- `content/yoga-library/inventory.json` (ảnh chụp 29/9): chưa rõ quy trình có cần đồng bộ ngược; không sửa khi chưa được yêu cầu.
- Chữ màn Khám phá, màn Chút, màn đau.

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| `loadCatalog` nhánh `bundled` | Trả 15 clip thay vì 38 | Khám phá, chi tiết khóa, Chút, chương trình 7 ngày, màn đau, bài đã lưu, InviteWeekCard, TeacherScreen | Test khóa phủ Chút/chương trình; chạy spec liên quan |
| Bài khách đã lưu ngoài 15 clip | Mất tên bài khi đang ở gói dự phòng | `SavedLessonsParts` | Dự phòng chỉ dùng khi không có bản chụp; kiểm màn xử lý bài thiếu |
| Spec dựa gói 38 clip | Đếm và tên nhóm | `learner-ux`, `discover-finder`, v.v. | Sửa theo quyết định OD-08, không nới lỏng |
| `freeCourses.ts` | Không đổi | `check:video-catalog`, unit test chọn chuỗi | Giữ nguồn 38 |

Xét: nội dung/media; giao diện (số clip); iOS 15 (không API mới).

## 6. Bảo mật
- Chỉ lọc danh sách có sẵn; không dữ liệu mới, không gọi mạng mới, không thư viện mới.

## 7. Hoàn tác
- `git revert` commit PR (qua PR mới); gói dự phòng trở lại 38 clip. Không có công tắc từ xa.

## 8. Các bước
| Bước | Nội dung | Ai làm (agent/mca) | Cỡ |
|---|---|---|---|
| 1 | Test đỏ `tests/bundled-approved.test.mjs` | Claude | S |
| 2 | `bundledApproved.ts` + nhánh dự phòng; test xanh | Claude | S |
| 3 | Sửa spec phụ thuộc gói 38; chạy spec liên quan | Claude | M |
| 4 | Bảng 15 dòng cho Owner (`PL05_OWNER_SHEET.vi.md`) | Claude | S |
| 5 | Cổng, PR nháp, CI xanh | Claude | S |
| 6 | Owner: xác nhận D1–D4 từng clip trong Content Hub, ghi `CONTENT_ELIGIBILITY` | Owner | L (4–6 giờ) |
| 7 | Owner đọc diff, ra lệnh gộp | Owner + Claude | S |

## 9. Cách thử
1. Ngắt mạng hoặc chặn `manifest.json`, mở Khám phá: chỉ thấy nhóm "Một chút chuyển động nhẹ" (14 bài) và "Bò mèo".
2. Hôm nay → mỗi vùng → chuỗi vẫn phát đủ; chương trình 7 ngày đủ 7 ngày.

## 10. Lệnh kiểm
- `npm run check:quick`, `npm run check:ios15`, `npm run test:unit`, `npm run check:video-catalog`, `npm run check:practice-catalog`.
- `npx playwright test` các spec Khám phá/Chút/chương trình/bài đã lưu (cấu hình cloud tạm, `--trace off`) và CI.
- CHƯA CHẠY: đọc manifest công khai thật (PL-35, cần host `*.supabase.co` hoặc ảnh Owner gửi), iPhone iOS 15 thật, phát tay 15 clip trên Preview.

## 11. Rủi ro còn lại
- 15 clip này **chưa được Owner xác nhận D1–D4**; gói dự phòng chỉ thu về tập tối đa có thể duyệt. Khi Owner duyệt xong, nếu thiếu clip nào thì danh sách này phải thu tiếp và Chút/chương trình sẽ rơi về chuỗi dự phòng (gentle 01, 10; cũng thuộc 15).
- Khám phá ở chế độ dự phòng sẽ rất mỏng (15 clip, 2 nhóm): rủi ro "kho mỏng" F-S5-01 đã ghi ở OD-08.
- Chưa đọc được manifest công khai thật nên chưa biết đường chính hiện clip nào (PL-35).

## 12. Cần duyệt
- Đã có: lệnh triển khai (21/12) và OD-08 (20/12). Cần: **lệnh gộp PR**. Việc Owner ở bước 6 chạy song song, không chặn PR này.

## Progress
- [x] Test đỏ (`tests/bundled-approved.test.mjs`, 4 test, đỏ trước khi có mã)
- [x] Mã + test xanh (`bundledApproved.ts`, `contentSnapshot.ts`)
- [x] Sửa 6 spec (learner-ux ×4, discover-finder ×2) theo gói 15 clip; chạy cổng (check:quick, check:ios15, test:unit, check:video-catalog, check:practice-catalog PASS) và spec Chút/chương trình/Khám phá (đã chạy 85 pass + 41 bỏ qua sẵn, và 42 pass)
- [x] Bảng việc Owner `docs/release/PL05_OWNER_SHEET.vi.md`
- [x] PR #12, CI xanh; Owner ra lệnh gộp (merge commit `5df11c6`, 22/12)
- [ ] Owner xác nhận D1–D4 (việc của Owner)
