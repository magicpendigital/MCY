<!-- plan-template v1 -->
# Kế hoạch — Giới hạn duyệt 50 lượt/24 giờ và danh sách riêng của giảng viên không lẫn bài của người khác

> **ĐÃ ĐÓNG 18/12/2026** — Owner xác nhận "Đóng" trong chat ngày 18/12/2026 (dòng 20 PLAN.md). Chuyển từ `plans/active/`; nội dung giữ nguyên. Phần chưa chạy thật (nếu có) xem chính kế hoạch này và [Lộ trình tổng thể](../active/2026-12-17-master-roadmap-to-launch.md).

Trạng thái: mã xong ở máy và đã áp lên `mcy-staging` 1/12 theo yêu cầu Owner (version `20261201025248`, đọc lại đạt, [biên nhận](../../docs/status/receipts/2026-12-01-review-limit-50-staging.md)); chờ Owner duyệt thử quá 20 bài trên Preview. Lập **trước khi sửa code**; đây cũng là phiếu tiếp nhận (intake) theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md). Kiểm bằng `npm run check:plan plans/done/2026-12-01-review-limit-50-owner-list.md`. Khi xong, cập nhật `PLAN.md`.

## 1. Mục tiêu
Owner 1/12 báo hai điều: (a) mình chỉ duyệt được 20 bài/ngày dù đã quyết 50; (b) vào workspace giảng viên bằng tài khoản Owner vẫn thấy cả danh sách bài và khóa trong "Bài video của tôi" và "Khóa học của tôi". Đối chiếu 1/12:
- **Chuyển bài sang giảng viên vẫn nguyên:** staging có 42 bài video + 3 khóa + 14 bài đọc, tất cả do tài khoản giảng viên lehuyenmy121 biên soạn; tài khoản Owner biên soạn 0 mục (đọc `private.mcy_content_items`, 1/12). Không có gì bị xóa.
- **50 lượt chưa từng được làm:** quyết định 9 của Owner ngày 30/11 ([mục 9a](../backlog/product-ux-review-2026-11-29.md)) chỉ được ghi vào tài liệu; kế hoạch duyệt hàng loạt (29/11) có trước và giữ 20, lát B (vá hằng số) "không làm". Hàm `private.mcy_content_review_lock` trên staging vẫn đếm `>=20`. Không có bản nào bị xóa.
- **Owner thấy cả danh sách:** `public.mcy_content_list` trả mọi mục cho vai Owner (`where r = 'owner' or tác giả là chính người gọi`), và trang "Bài video của tôi" dùng đúng hàm đó cho mọi vai. Đó là thiết kế của Content Hub (Owner thấy hết), nhưng trong workspace giảng viên nó lẫn bài của người khác vào "của tôi".

## 2. Tiêu chí xong
- Hàm đếm lượt duyệt trên máy chủ cho tối đa **50** lượt/24 giờ cho mỗi tài khoản; lượt thứ 51 bị từ chối `PT429`; rút kết quả duyệt và thu hồi quyền vẫn làm được khi đã chạm giới hạn (như cũ).
- Khi chạm giới hạn, Content Hub hiện khối cảnh báo nổi bật, nói rõ đây là giới hạn chứ không phải lỗi, các bài còn lại vẫn đang chờ, và khi nào làm tiếp được; cùng ý ở màn duyệt bài đọc; mọi chữ "20" về giới hạn duyệt đổi thành 50.
- Trong workspace giảng viên, "Bài video của tôi", "Khóa học của tôi", "Bài đọc của tôi", "Việc của tôi" và "Theo dõi" chỉ liệt kê mục của chính người đăng nhập; Owner thấy mục do MCY biên soạn (chưa có) và không thấy bài của giảng viên. Content Hub của Owner giữ nguyên, thấy tất cả.
- `npm run check:quick`, `npm test`, `npm run check:ios15` xanh; rehearsal PGlite của migration xanh; spec Playwright liên quan xanh.

## 3. Phạm vi sửa
- **Backend (mới đụng):** một migration vá hằng số `20` → `50` trong `private.mcy_content_review_lock` (drift-guarded, đúng một chỗ khớp), `tests/content-review-limit-rehearsal.cjs`, mục `package.json`. Vùng Backend, Tests.
- **Staff:** `src/staff/ReviewLimitNotice.tsx` (mới), `src/staff/ContentHubPanel.tsx`, `src/staff/BulkReviewPanel.tsx`, `src/staff/bulkReview.ts`, `src/staff/ContentReviewPanel.tsx`, `src/staff/TeacherContentPanel.tsx`, `src/staff/owner.css`; `tests/content-bulk-review.spec.ts`, `tests/bulk-review.test.mjs`, spec mới cho danh sách của Owner trong workspace giảng viên.
- Mức rủi ro cao nhất: **R3** cho migration (đổi giới hạn an toàn của hàm trên staging); R2 cho giao diện Owner.
- Thiết kế (cổng [mcy-design-gate](../../.claude/skills/mcy-design-gate/SKILL.md)): quyết định 9 và bảng "Tái cấu trúc 1.0" Owner duyệt 30/11; khối cảnh báo dùng lại kiểu `owner-error` có sẵn, không thêm bố cục mới. Nếu Owner muốn bản vẽ riêng cho khối này, nói và tôi vẽ trước khi chỉnh tiếp. Bộ lọc danh sách là sửa lỗi theo lời đã ghi ở `TeacherContentPanel` ("giảng viên chỉ thấy bài của mình").
- Hiện trạng: nhánh cắt từ `main` `7c666f7`; không có tệp dở của người khác; hành vi giữ nguyên: Owner duyệt từng bài và hàng loạt, Content Hub thấy tất cả.

## 4. Cố ý không đụng
- `owner-control-plane` và `mcy_content_list`: Content Hub cần Owner thấy tất cả, nên bộ lọc đặt ở trang giảng viên; không đổi hợp đồng API.
- Không tự áp migration lên staging và không deploy: chờ Owner yêu cầu rõ trong task này.
- Giới hạn khác (mời 100/24 giờ, góp ý 50/24 giờ, lưu nháp 20 lần): không phải quyết định 9.
- Không đụng bản duyệt đã ghi, công tắc hiển thị, hay `content/`.

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| `private.mcy_content_review_lock` | Hằng số 20 → 50 | Mọi duyệt có kiểm toán (bài video, khóa, bài đọc); rút/thu hồi (`p_limited=false`) không tính | rehearsal: 49 lượt cũ + 1 mới qua, lượt kế bị `PT429`; rút kết quả vẫn qua |
| Lượt đã ghi 24 giờ qua | Cửa sổ trượt như cũ; Owner đã dùng bao nhiêu thì còn lại 50 trừ số đó | Owner | đọc `mcy_content_review_events` |
| Content Hub, duyệt hàng loạt | Chữ giới hạn và khối cảnh báo | Owner | spec fixture |
| Trang giảng viên | Bộ lọc theo `role` và `author_kind` | Giảng viên thật vẫn thấy mục của mình (máy chủ đã lọc); Owner xem bài người khác ở Content Hub | spec: vai Owner, vai giảng viên |
| iOS 15, ngôn ngữ, trợ năng | Màn Owner desktop; cảnh báo có chữ, `role="alert"`, không chỉ màu | | `check:ios15`, spec |

## 6. Bảo mật
- Không bí mật; không đổi quyền, RLS hay grant (`create or replace` giữ nguyên ACL; rehearsal đọc lại hàm và quyền trước/sau).
- Nâng trần làm cầu chì chống duyệt vội lỏng hơn (20 → 50): Owner đã chọn rõ ngày 30/11; trần vẫn có và vẫn kiểm toán từng lượt.
- Bộ lọc giao diện không phải hàng rào bảo mật: quyền thật vẫn ở máy chủ.

## 7. Hoàn tác
- Migration vá ngược 50 → 20 với drift guard tương tự; giao diện quay lại bằng revert commit. Lượt duyệt đã ghi không bị đổi.

## 8. Các bước
| Bước | Nội dung | Ai làm (agent/mca) | Cỡ |
|---|---|---|---|
| 1 | Migration + rehearsal PGlite + mục `package.json` | Claude | S |
| 2 | Chữ giới hạn 50, khối `ReviewLimitNotice`, cập nhật spec và test thuần | Claude | S |
| 3 | Bộ lọc danh sách riêng của giảng viên + spec | Claude | S |
| 4 | Cổng kiểm, `PLAN.md`, gộp `main` (không push) | Claude | S |
| 5 | Áp migration lên `mcy-staging` + đọc lại hàm | Claude, **chỉ khi Owner yêu cầu** | S |

## 9. Cách thử
1. Sau khi áp migration: đăng nhập Owner, duyệt hàng loạt tới khi chạm 50: thấy khối cảnh báo nổi bật, rõ là giới hạn, nói khi nào làm tiếp được.
2. Vào workspace giảng viên bằng tài khoản Owner: "Bài video của tôi" và "Khóa học của tôi" không còn liệt kê bài của giảng viên; Content Hub vẫn thấy đủ.
3. Đăng nhập giảng viên: vẫn thấy bài của mình.

## 10. Lệnh kiểm
- `npm run check:quick`, `npm run check:plan`, `npm test`, `npm run check:ios15`
- `node --test tests/content-review-limit-rehearsal.cjs` (cần `MCY_PGLITE_MODULE_PATH`)
- Playwright: `content-bulk-review`, `content-hub`, `teacher-content` và spec mới (Windows: `MCY_PLAYWRIGHT_CHANNEL=msedge`, `--timeout=90000`)

## 11. Rủi ro còn lại
- Chưa áp staging: giới hạn thật vẫn là 20 cho tới khi Owner yêu cầu áp. Duyệt thật bằng tài khoản Owner: CHƯA CHẠY.
- Máy chủ không trả thời điểm lượt cũ nhất hết hạn, nên khối cảnh báo nói "sau 24 giờ kể từ lượt đã ghi" chứ không đưa giờ chính xác; muốn giờ chính xác cần thêm trường vào API (kế hoạch riêng).
- Trần 50 làm tăng số bản duyệt có thể ký trong một ngày; không chặn được duyệt vội nếu Owner không xem từng bài.

## 12. Cần duyệt
- Cho áp migration lên `mcy-staging` (R3, quy trình `mcy-supabase-rollout`).
- Có cần bản vẽ riêng cho khối cảnh báo giới hạn, hay dùng kiểu cảnh báo có sẵn như đã làm.

## Progress
- [x] 1 Migration + rehearsal (4/4 PASS, 1/12)
- [x] 2 Chữ 50 + khối cảnh báo (`ReviewLimitNotice`, spec bulk-review cập nhật)
- [x] 3 Bộ lọc danh sách giảng viên (test mới trong `teacher-content.spec.ts`)
- [ ] 4 Cổng kiểm, PLAN.md, gộp main (check:quick và Playwright liên quan 45/45 PASS; còn `npm test`, `check:ios15`, gộp)
- [x] 5 Áp staging (Owner yêu cầu 1/12; version `20261201025248`, đọc lại quyền và số đếm đạt)
