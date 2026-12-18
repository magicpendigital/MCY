<!-- plan-template v1 -->
# Kế hoạch — W2: trang Owner mở vào Nội dung, thẻ Giảng viên, lọc trạng thái và "Cần Owner xử lý"

> **ĐÃ ĐÓNG 18/12/2026** — Owner xác nhận "Đóng" trong chat ngày 18/12/2026 (dòng 20 PLAN.md). Chuyển từ `plans/active/`; nội dung giữ nguyên. Phần chưa chạy thật (nếu có) xem chính kế hoạch này và [Lộ trình tổng thể](../active/2026-12-17-master-roadmap-to-launch.md).

Trạng thái: đã duyệt hướng (Owner 28/11: Q5 "Có", rồi "Làm tiếp W2."). Áp migration và deploy Edge **chưa** được yêu cầu: chỉ làm và tập dượt ở máy, merge vào `main` ở máy, không push.

## 1. Mục tiêu
Theo [rà soát workspace](../backlog/workspace-review-2026-11-27.md) (bước W2, Q5):
- Trang Owner mở vào thẻ **Nội dung** thay vì Cấu hình AI.
- Thêm thẻ **Giảng viên** gồm danh sách giảng viên (tên hiển thị, email che bớt, trạng thái vai trò, số bài và khóa, số bài chờ duyệt) và lời mời đang chờ (không có email, vì máy chủ chỉ giữ mã băm). Ô mời giảng viên chuyển từ dưới AI sang thẻ này.
- Ở thẻ Nội dung: thêm bộ lọc **Trạng thái** và mục **"Cần Owner xử lý"**, gồm:
  - bài chờ duyệt;
  - bài đã duyệt nhưng chưa bật hiển thị;
  - bài đang bật nhưng chưa tới app (bài không nằm trong khóa đang hiện, hoặc khóa không có bài nào đang hiện).

## 2. Tiêu chí xong
- Mở trang Owner thì thẻ Nội dung đang chọn. Thứ tự thẻ: Nội dung · Giảng viên · Hiển thị · Duyệt nội dung · Cấu hình AI.
- Thẻ Giảng viên có ô mời (hành vi cũ giữ nguyên) và danh sách. Máy chủ chưa có action `teacher_roster` thì danh sách ghi "chưa có trên máy chủ này", không báo lỗi đỏ.
- Mục "Cần Owner xử lý" đếm đúng ba nhóm; bấm một dòng sẽ mở bài đó. Máy chủ không có `read_tracking` thì chỉ hiện nhóm "chờ duyệt".
- Lọc trạng thái: Tất cả, Cần Owner xử lý, Chờ duyệt, Cần tác giả sửa, Đã duyệt, Nháp chưa gửi.
- Có migration `private`-only, chỉ đọc: `public.mcy_owner_teacher_roster(uuid)`. Hàm chạy bằng quyền chủ (definer), `search_path=''`, chỉ `service_role` được gọi, và chỉ Owner nhận được dữ liệu.
- PGlite rehearsal đạt: Owner đọc được; giảng viên, học viên và người lạ bị từ chối; email được che; không trả email của lời mời; số đếm đúng.
- Các lệnh `check:quick`, `npm test`, `check:ios15`, các rehearsal và Playwright (teacher-workspace, teacher-content, content-hub, content-review, owner) đều xanh.

## 3. Phạm vi sửa
- Backend:
  - `supabase/migrations/20261128190142_owner_teacher_roster.sql` (áp lên mcy-staging 29/11, version remote 20261128190142);
  - `supabase/functions/_shared/contentWorkspace.ts` (action `teacher_roster`).
- Staff:
  - `src/staff/owner.tsx` (thẻ, mặc định Nội dung, ô mời chuyển sang thẻ Giảng viên);
  - `src/staff/TeacherRosterPanel.tsx` (mới);
  - `src/staff/ContentHubPanel.tsx` (lọc trạng thái, "Cần Owner xử lý");
  - `src/staff/owner.css`.
- Tests:
  - `tests/owner-roster-rehearsal.cjs` (mới);
  - chuỗi migration trong `tests/teacher-control-plane-rehearsal.cjs` và `tests/content-share-rehearsal.cjs` nếu cần;
  - `tests/content-workspace-handler.test.mjs`;
  - các spec Playwright của trang Owner;
  - `package.json`.
- Mức rủi ro: R3 (RPC mới đọc `auth.users`).
- Hiện trạng: `6636f8a` trên `origin/main`.

## 4. Cố ý không đụng
- Không thêm thao tác thu hồi hay kết thúc vai trò giảng viên. Đó là việc khác và cần Owner quyết.
- Không hiện email của lời mời đang chờ, vì máy chủ chỉ có mã băm.
- Không đổi app học viên, runtime bảo vệ, hay cấu hình AI (chỉ đổi vị trí thẻ).
- Không làm T2 (đếm lượt xem).

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| Trang Owner | Thẻ mặc định, thẻ Giảng viên | Lưu cấu hình AI, mời giảng viên | Playwright trang Owner |
| Owner › Nội dung | Lọc, mục "Cần Owner xử lý" | Duyệt, bật hiển thị, chia sẻ, chuẩn hoá | Playwright content-hub, teacher-content |
| Edge `owner-control-plane` | 1 action đọc mới | Action cũ giữ nguyên | test handler |
| DB | 1 RPC chỉ đọc | Không có bảng mới, không ghi | rehearsal |
| iOS 15 | Chỉ staff | Bundle học viên | `check:ios15` |

## 6. Bảo mật
- RPC kiểm Owner bên trong (`mcy_content_review_actor`). Giảng viên, học viên và người lạ nhận `owner_access_required`.
- Email được che ngay trong SQL (`a***@miền`), nên trình duyệt không bao giờ nhận email đầy đủ. Không trả mã băm lời mời, chỉ trả hạn và trạng thái gửi.
- Không có dữ liệu học viên.

## 7. Hoàn tác
- UI: revert commit. Thẻ Giảng viên tự hiện "chưa có trên máy chủ này" khi action không có.
- Migration: `drop function public.mcy_owner_teacher_roster(uuid)`.

## 8. Các bước
| Bước | Nội dung | Ai làm (agent/mca) | Cỡ |
|---|---|---|---|
| 1 | Migration, rehearsal | agent | S |
| 2 | Action Edge, test handler | agent | S |
| 3 | UI: thẻ, danh sách giảng viên, lọc, "Cần Owner xử lý" | agent | M |
| 4 | Playwright, cổng kiểm, merge vào `main` ở máy | agent | S |
| 5 | Áp migration, deploy Edge, push | agent, khi Owner yêu cầu | S |

## 9. Cách thử
1. Mở trang Owner: thẻ Nội dung đang chọn. Trên danh sách có mục "Cần Owner xử lý"; bấm một dòng để mở bài.
2. Chọn lọc Trạng thái "Đã duyệt" và xem danh sách thay đổi theo.
3. Mở thẻ Giảng viên: thấy GV1 với tên, email che bớt, số bài và khóa. Ô mời nằm ở đây.

## 10. Lệnh kiểm
- `npm run check:quick`
- `npm test`
- `npm run check:ios15`
- PGlite: `node --test tests/owner-roster-rehearsal.cjs tests/content-share-rehearsal.cjs tests/teacher-control-plane-rehearsal.cjs tests/teacher-tracking-rehearsal.cjs tests/teacher-course-group-rehearsal.cjs`
- `npx playwright test` cho các spec trang Owner và giảng viên (msedge)

## 11. Rủi ro còn lại
- Chưa áp lên staging, nên danh sách giảng viên chưa hiện trên Preview cho đến khi Owner cho áp.
- Chưa thử trên iPhone iOS 15 thật (trang staff).

## 12. Cần duyệt
- Áp migration `owner_teacher_roster` và deploy Edge `owner-control-plane` lên mcy-staging, rồi push.

## Progress
- [x] 1 Migration, rehearsal
- [x] 2 Edge, test handler
- [x] 3 UI
- [x] 4 Cổng kiểm, merge (29/11: check:quick, npm test, check:ios15 đạt; Playwright các spec bị chạm đạt, trừ các ca GV soạn kịch bản cũ và học viên không đổi mã, xem báo cáo)
- [x] 5 Áp staging (Owner 29/11 "Áp, deploy và push": version 20261128190142, Edge v20, biên nhận docs/status/receipts/2026-11-29-owner-teacher-roster-staging.md)
