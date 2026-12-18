<!-- plan-template v1 -->
# Kế hoạch — Chuyển bài giảng hệ thống sang giảng viên GV1

> **ĐÃ ĐÓNG 18/12/2026** — Owner xác nhận "Đóng" trong chat ngày 18/12/2026 (dòng 20 PLAN.md). Chuyển từ `plans/active/`; nội dung giữ nguyên. Phần chưa chạy thật (nếu có) xem chính kế hoạch này và [Lộ trình tổng thể](../active/2026-12-17-master-roadmap-to-launch.md).

Trạng thái: đã duyệt (Owner 29/11: "Giúp tôi chuyển tất cả bài giảng hệ thống đã tạo giai đoạn trước sang tài khoản của giảng viên"; trả lời 2 câu hỏi: chuyển trước, Owner tự duyệt; phạm vi 38 bài video + 3 khóa). Lập trước khi sửa dữ liệu; đây cũng là phiếu tiếp nhận theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md). Email giảng viên không ghi vào repo công khai.

## 1. Mục tiêu
- 38 bài video và 3 nhóm khóa mà Owner đã nạp (nội dung MCY) để thử app khi chưa có tính năng giảng viên giờ thuộc tài khoản giảng viên GV1: GV1 là tác giả, soạn và bảo trì; Owner chỉ duyệt và tạo bài mới từ đầu.
- Trạng thái duyệt giữ nguyên: bản duyệt và công tắc hiển thị gắn với mã băm nội dung (loại + tên + nội dung, không gồm tác giả), nên không cần duyệt lại cái đã duyệt. Không ghi thêm bản duyệt nào thay Owner.
- Tên hiển thị tác giả trên app lấy từ hồ sơ GV1 (`public.teachers.public_name`, công tắc `show_teacher_names` đang bật), thay cho nhãn "MCY".

## 2. Tiêu chí xong
- 41 mục (38 bài video + 3 khóa) có `author_kind = 'teacher'`, `author_id` = GV1; 14 bài đọc vẫn của MCY.
- Số hàng `mcy_content_items`, `mcy_content_versions`, `mcy_content_review_states`, `mcy_content_visibility` không đổi; mã băm từng phiên bản không đổi.
- 41 lời mời góp ý đang mở (GV1 là người nhận) được đóng, có dòng nhật ký; mỗi mục chuyển có một dòng `transfer` ghi tác giả cũ.
- Rehearsal PGlite `tests/content-transfer-rehearsal.cjs` đạt; đọc lại quyền hàm trên staging đạt.

## 3. Phạm vi sửa
- `supabase/migrations/20261129152639_transfer_content_to_teacher.sql` (một RPC Owner-only, nới CHECK của `mcy_content_events.kind` thêm `transfer`), `tests/content-transfer-rehearsal.cjs`, `package.json` (script rehearsal), `docs/status/receipts/`, `PLAN.md`. Vùng Backend + Tests.
- Mức rủi ro cao nhất: R3 (đổi quyền sở hữu nội dung trên dữ liệu thật của staging; RPC definer).
- Hiện trạng: nhánh cắt từ `main` `3e30aab`; không có tệp dở của người khác.

## 4. Cố ý không đụng
- 14 bài đọc: ban đầu để lại MCY; Owner yêu cầu thêm cùng ngày nên đã chuyển bằng migration `20261129153729` (GV1 là tác giả trong dữ liệu nhưng máy chủ vẫn từ chối GV1 lưu bài đọc).
- Không duyệt, không bật/tắt hiển thị, không đổi cấu hình hiển thị, không tạo lời mời mới, không đổi Edge, không đụng app học viên hay runtime bảo vệ.
- Không đổi bản duyệt nào; 38 bài video đang CHỜ DUYỆT (chưa bài nào được duyệt trên staging) và 2/3 khóa chờ duyệt: Owner tự duyệt.

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| `mcy_content_items.author_kind/author_id` | 41 hàng đổi sang `teacher` + GV1 | Trang GV (`mcy_content_list`, tracking) thấy 41 mục; trang Owner vẫn thấy tất cả; danh sách Owner đếm "bài của GV" | rehearsal: danh sách, lưu bản mới của GV |
| Duyệt / hiển thị (khóa theo `item_id` + hash) | Không đổi | Khóa `group-sequences` đã duyệt và đang bật vẫn bật | rehearsal: số hàng, quyết định, `approved_seq`, hiển thị |
| Quy tắc tự duyệt (`owner_self_review`) | Chỉ áp cho bài MCY; bài của GV Owner duyệt như thường | Owner vẫn duyệt được | `content_display` §5, rehearsal |
| Lời mời góp ý (`mcy_content_shares`, 41 dòng) | Đóng, ghi `share_events` | GV1 không còn mục "được mời góp ý" cho các bài này (đã là tác giả) | rehearsal |
| Ảnh chụp công khai / học viên | Nhãn tác giả: tên hồ sơ GV1 thay cho nhãn MCY khi Owner chụp lại ảnh; ảnh hiện có không đổi tới lúc chụp lại | Mục Khám phá | `contentPublication.ts` `byline`; không chụp lại trong việc này |
| Sửa khóa của GV | Khóa nạp từ MCY có `guidance`; GV lưu bản mới của khóa phải bỏ `guidance` (quy tắc S1), nếu không bị từ chối `course_lessons_not_own` | GV1 | rehearsal ghi lại hành vi; báo Owner |
| iOS 15, UI, app học viên | Không đổi | | không sửa mã client |

## 6. Bảo mật
- RPC `security definer`, `search_path` rỗng, EXECUTE chỉ `service_role`, kiểm lại Owner và GV (đã xác minh email, hồ sơ hoạt động, vai giảng viên còn hạn, không là Owner) bên trong; khóa tư vấn theo người và theo mục; tối đa 100 mục mỗi lần; nguyên tử. Không bí mật, không dữ liệu học viên.
- Gọi một lần trên staging bằng connector, thay mặt tài khoản Owner đang hoạt động theo yêu cầu bằng lời của Owner trong tác vụ này; biên nhận ghi rõ.

## 7. Hoàn tác
- Mọi dòng `transfer` ghi tác giả trước (`from`). Quay lại: đặt `author_kind='mcy', author_id=null` cho các mục đó (câu SQL ghi trong biên nhận). Lời mời góp ý đã đóng không tự mở lại (Owner mời lại nếu cần).

## 8. Các bước
| Bước | Nội dung | Ai làm | Cỡ |
|---|---|---|---|
| 1 | Migration + rehearsal PGlite | Claude | M |
| 2 | Điều kiện trước (chỉ đọc), áp migration lên `mcy-staging`, đọc lại quyền | Claude | S |
| 3 | Gọi RPC chuyển 41 mục, đọc lại số đếm, biên nhận, đổi tên tệp migration theo version xa | Claude | S |
| 4 | `PLAN.md`, gộp vào `main` (không push) | Claude | S |

## 9. Cách thử
1. Đăng nhập GV1 ở trang giảng viên: thấy 38 bài video và 3 khóa trong "Bài video của tôi" và "Khóa học", có ghi trạng thái.
2. Đăng nhập Owner: Nội dung → Giảng viên: số bài của GV1 là 39 bài video (38 + 1 nháp cũ) và 3 khóa; bấm duyệt 38 bài video và 2 khóa còn chờ (Owner tự duyệt).

## 10. Lệnh kiểm
- `npm run check:quick`, `npm run check:plan`
- `node --test tests/content-transfer-rehearsal.cjs` (cần `MCY_PGLITE_MODULE_PATH`)
- Đọc lại staging: ACL/`search_path`/owner của hàm, số đếm các bảng nội dung, 41 mục đổi tác giả.

## 11. Rủi ro còn lại
- Chưa chạy đăng nhập thật GV1 và Owner trên Preview sau khi chuyển (CHƯA CHẠY).
- Ảnh chụp công khai (`manifest.json`) chưa được ghi lại: nhãn tác giả trên app chỉ đổi khi Owner chụp lại ảnh.

## 12. Cần duyệt
- Owner đã đồng ý chuyển; 38 bài video và 2 khóa chờ duyệt do Owner tự duyệt. Áp migration lên `mcy-staging` và gọi RPC: theo yêu cầu của Owner trong tác vụ này. Không push.

## Progress
- [x] 1 Migration + rehearsal PGlite (6/6 đạt)
- [x] 2 Áp migration lên staging (`20261129152639`)
- [x] 3 Chuyển 41 mục, rồi 14 bài đọc (`20261129153729`)
- [x] 4 PLAN.md và merge
