<!-- plan-template v1 -->
# Kế hoạch — Góp ý từ người dùng, phần máy chủ (đợt 1b, bước E4)

Trạng thái: đã duyệt (Owner duyệt bảng E0c/E0d và quyết định 11–14 ngày 8/12, xem [kế hoạch gốc](2026-12-06-early-access-and-feedback.md)). Lập **trước khi sửa code**; phiếu tiếp nhận theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md). Chỉ backend: không giao diện, không chạm `src/Prototype.tsx`, `src/staff/`, runtime bảo vệ.

## 1. Mục tiêu
Cho học viên (khách hoặc đã đăng nhập) gửi góp ý / điều chưa hài lòng / lỗi, và cho Owner đọc, lọc, ghi chú, đổi trạng thái, xóa. Nguồn: kế hoạch `2026-12-06-early-access-and-feedback.md` (mục 5, 6, bảng quyết định 8/12 dòng 11–14) và giao việc của điều phối viên ngày 8/12 (đợt 1b). Giao diện làm ở đợt 2 từ hợp đồng ổn định của bước này.

## 2. Tiêu chí xong
- Một migration expand-only: `private.mcy_feedback`, `private.mcy_feedback_guest_buckets`, `private.mcy_feedback_daily_salt`; RLS bật, thu hồi mọi quyền (kể cả TRUNCATE, PUBLIC); RPC `security definer`, `search_path = ''`, chỉ `service_role` EXECUTE; kiểm người gọi bên trong; xung đột `PT409`.
- Giới hạn: tài khoản 5 lần / 24 giờ cuộn; khách 3 lần / ngày mỗi nhóm IP băm (muối đổi mỗi ngày) + trần chung 200 / ngày; thiếu IP → một nhóm "unknown" chung với trần 3. Nội dung 1–1.000 ký tự sau khi làm sạch, kiểm ở Edge **và** cơ sở dữ liệu. Gửi lại cùng mã yêu cầu không tạo dòng thứ hai.
- Email liên hệ chỉ lưu khi người đã đăng nhập bật "cho phép liên hệ", lấy từ tài khoản đã xác nhận ở máy chủ; phiên bản/tên màn/ngôn ngữ chỉ lưu khi công tắc ngữ cảnh bật.
- Hạn lưu 12 tháng (xóa lười khi Owner đọc danh sách); dòng muối/nhóm cũ xóa lười khi gửi; xóa tài khoản xóa góp ý (khóa ngoại ON DELETE CASCADE, chứng minh bằng rehearsal gọi `delete_my_account`).
- Edge mới `mcy-feedback` (verify_jwt false, tự kiểm JWT tùy chọn) + hành động Owner trong `owner-control-plane` (chỉ thêm import + một dòng điều phối). Hợp đồng `feedbackContract.ts`, client `src/backend/feedbackClient.ts`.
- PASS: `npm run check:quick`, `npm run test:unit`, `npm run check:ios15`, rehearsal `tests/feedback-rehearsal.cjs`.

## 3. Phạm vi sửa
- `supabase/migrations/20261208100000_user_feedback.sql` (tên tạm; điều phối viên đổi sang phiên bản remote khi áp).
- `supabase/functions/mcy-feedback/index.ts`, `supabase/functions/_shared/feedbackContract.ts`, `feedbackSubmit.ts`, `feedbackOwner.ts`; `supabase/functions/_shared/ownerControlPlane.ts` (chỉ import + đăng ký); `supabase/config.toml` (khối `[functions.mcy-feedback] verify_jwt = false`).
- `src/backend/feedbackClient.ts` (vùng Client ↔ backend).
- Kiểm thử: `tests/feedback-rehearsal.cjs`, `tests/feedback-handler.test.mjs`, `tests/invite-open.test.mjs` (danh sách hàm không JWT nay có hai tên, vẫn so khớp chính xác), `package.json`, `scripts/run-suite.mjs` (thêm vào danh sách `unit`).
- Mức rủi ro cao nhất: **R3** theo [review matrix](../../.claude/skills/mcy-change-review/references/review-matrix.md), vì có bảng dữ liệu cá nhân mới, RPC `security definer`, và hàm Edge công khai thứ hai không JWT ở cổng.
- Thiết kế (cổng [mcy-design-gate](../../.claude/skills/mcy-design-gate/SKILL.md)): miễn cho bước này (không có giao diện); hợp đồng theo bảng E0c (màn góp ý học viên) và E0d (hộp thư Owner) Owner duyệt 8/12.
- Hiện trạng: commit `e761a22`, cây sạch, không có tệp dở của người khác trong worktree; hành vi phải giữ: `invite-open` vẫn là hàm công khai duy nhất ngoài `mcy-feedback`, mọi hàm khác giữ `verify_jwt = true`; mọi hành động Owner hiện có không đổi.

## 4. Cố ý không đụng
- `delete_my_account` (đợt khác đang quyết việc vá hàm này; khóa ngoại cascade là đủ nên không cần vá).
- Giao diện học viên/Owner (đợt 2a/2b), chương trình dùng thử sớm (đợt 1a), AI và phân tích (góp ý không bao giờ đi tới AI hay số liệu ẩn danh).
- Staging: không áp migration, không deploy, không gọi thật.

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| Hàm Edge công khai | thêm `mcy-feedback` (verify_jwt false) | `invite-open` giữ nguyên; các hàm khác giữ JWT | `tests/invite-open.test.mjs`, `tests/teacher-control-plane.test.mjs` |
| `owner-control-plane` | thêm nhánh `owner_feedback_*` | mọi hành động cũ; đợt 1a sửa cùng tệp (điều phối viên gộp tay) | `npm run test:owner-control-plane`, test handler mới |
| Schema `private` | 3 bảng + 5 RPC public | xóa tài khoản phải xóa góp ý | rehearsal PGlite (gọi `delete_my_account`) |
| `supabase/config.toml` | một khối mới | băm cấu hình email Auth đổi (chỉ ảnh hưởng biên nhận preflight lần sau) | đọc `scripts/preflight-auth-email-config.mjs` |
| Gói web (iOS 15) | `src/backend/feedbackClient.ts` chưa được import ở màn nào | INC-001: không API mới thiếu trên iOS 15 | `npm run check:ios15`, `test:browser-compat` |

Xét: không đổi giao diện/điều hướng/ngôn ngữ; dữ liệu/API/schema có; danh tính/vai trò có (Owner-only, token tùy chọn); nội dung/AI không; runtime bảo vệ không; build/cấu hình: `config.toml`; iOS 15: client mới tuân thủ INC-001.

## 6. Bảo mật
- Không bí mật mới (muối IP sinh trong DB mỗi ngày, xóa khi sang ngày mới); IP thô không rời Edge: Edge băm SHA-256 rồi DB băm lần hai với muối ngày, chỉ lưu kết quả.
- Đầu vào không tin cậy: thân yêu cầu giới hạn byte, từ chối trường lạ, mã lỗi ổn định, không trả chi tiết DB; người gọi lấy từ token (token sai/hết hạn → 401, không lặng lẽ thành khách).
- RLS/grant: bảng thu hồi hết với `public, anon, authenticated, service_role`; RPC chỉ `service_role` EXECUTE; rehearsal kiểm quyền hiệu lực kể cả TRUNCATE và PUBLIC, `search_path`, chủ sở hữu, `security definer`.
- Văn bản lưu và hiển thị dạng chữ thuần (đợt 2 không được render HTML/link).

## 7. Hoàn tác
- Chưa áp/deploy nên hoàn tác = bỏ commit. Sau khi áp: gỡ hàm `mcy-feedback` (hoặc không deploy) tắt đường gửi; migration chỉ thêm, có thể để nguyên; bỏ nhánh `owner_feedback_*` là hết đường Owner.

## 8. Các bước
| Bước | Nội dung | Ai làm (agent/mca) | Cỡ |
|---|---|---|---|
| 1 | Migration + rehearsal PGlite | agent đợt 1b | M |
| 2 | Hợp đồng + Edge gửi + hành động Owner + test handler | agent đợt 1b | M |
| 3 | Client `feedbackClient.ts` + test | agent đợt 1b | S |
| 4 | Cổng kiểm, cập nhật kế hoạch, báo điều phối viên | agent đợt 1b | S |

## 9. Cách thử
1. Chưa có màn để Owner thử; sau đợt 2 và E5 (áp staging khi Owner yêu cầu): gửi góp ý khi chưa đăng nhập 4 lần trong ngày → lần thứ 4 thấy "Đã đạt giới hạn góp ý trong 24 giờ. Thử lại sau."; mở hộp thư Owner thấy 3 góp ý, đổi trạng thái, ghi chú, xóa.

## 10. Lệnh kiểm
- `npm run check:quick`
- `npm run test:unit` (gồm `test:feedback`)
- `npm run check:ios15`
- `MCY_PGLITE_MODULE_PATH=<thư mục pglite> npm run test:feedback-rehearsal`

## 11. Rủi ro còn lại
- Cách đọc IP sau cổng Supabase (`x-forwarded-for`, giá trị đầu) chưa kiểm trên staging; nếu khách tự đặt được header này thì nhóm IP bị né, trần chung 200/ngày vẫn chặn.
- Rehearsal PGlite và test handler là fixture, không phải bằng chứng staging; JWT thật theo vai CHƯA CHẠY.
- Chữ tiếng Việt mới là bản nháp trong mã, chờ Owner duyệt.

## 12. Cần duyệt
- Áp migration lên staging và deploy `mcy-feedback` + `owner-control-plane` (E5) cần Owner yêu cầu riêng.
- Muối IP giữ tới hết ngày (xóa khi có lượt gửi của ngày sau), đúng quyết định Owner "≤ 24 giờ", chặt hơn mức "2 ngày" trong giao việc.
- Giới hạn khách tính theo ngày lịch Việt Nam (giờ Hồ Chí Minh), tài khoản theo 24 giờ cuộn.

## Progress
- [x] 1 Migration + rehearsal (commit `433e680`, `396041c`: lần đọc hộp thư của Owner cũng xóa muối/bộ đếm cũ, để muối không nằm lại qua ngày không có lượt gửi)
- [x] 2 Edge + Owner + test handler (commit `6dab092`)
- [x] 3 Client + test (commit `6dab092`)
- [x] 4 Cổng kiểm ở máy 8/12: `check:quick`, `test:unit`, `check:ios15`, `test:feedback-rehearsal` (10/10) PASS; báo điều phối viên. Chưa áp staging, chưa deploy; `PLAN.md` để điều phối viên cập nhật khi gộp (tránh xung đột với đợt 1a).

Quyết định khi làm (kế hoạch chưa nói): IP khách đọc từ giá trị đầu của `X-Forwarded-For` (chỉ nhận IPv4/IPv6 hợp lệ, còn lại vào nhóm "unknown"); tài khoản không gửi băm IP. Lượt gửi lại cùng mã trả 200 + `duplicate: true` (lượt đầu 201) và không tốn hạn mức; cùng mã mà khác nội dung → 409. Trần chung 200 khách/ngày trả cùng mã `feedback_rate_limited` như giới hạn cá nhân (không lộ tải). Danh sách Owner trả `from_account` (đúng/sai), không trả id tài khoản. Nhân viên (Owner, giảng viên) cũng gửi được góp ý như học viên. Thân yêu cầu tối đa 8.192 byte.
