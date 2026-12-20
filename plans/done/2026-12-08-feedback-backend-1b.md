<!-- plan-template v1 -->
# Kế hoạch — Góp ý từ người dùng, phần máy chủ (đợt 1b, bước E4)

Trạng thái: **ĐÃ ĐÓNG 20/12/2026** (Owner xác nhận đóng 20/12/2026 (chat), "theo đề xuất"; mọi ô tiến độ đã xong). Ghi chú trạng thái cũ ngay dưới đây giữ làm lịch sử: đã duyệt (Owner duyệt bảng E0c/E0d và quyết định 11–14 ngày 8/12, xem [kế hoạch gốc](../active/2026-12-06-early-access-and-feedback.md)). Lập **trước khi sửa code**; phiếu tiếp nhận theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md). Chỉ backend: không giao diện, không chạm `src/Prototype.tsx`, `src/staff/`, runtime bảo vệ.

## 1. Mục tiêu
Cho học viên (khách hoặc đã đăng nhập) gửi góp ý / điều chưa hài lòng / lỗi, và cho Owner đọc, lọc, ghi chú, đổi trạng thái, xóa. Nguồn: kế hoạch `2026-12-06-early-access-and-feedback.md` (mục 5, 6, bảng quyết định 8/12 dòng 11–14) và giao việc của điều phối viên ngày 8/12 (đợt 1b). Giao diện làm ở đợt 2 từ hợp đồng ổn định của bước này.

## 2. Tiêu chí xong
- Một migration expand-only: `private.mcy_feedback`, `private.mcy_feedback_guest_buckets`, `private.mcy_feedback_daily_salt`; RLS bật, thu hồi mọi quyền (kể cả TRUNCATE, PUBLIC); RPC `security definer`, `search_path = ''`, chỉ `service_role` EXECUTE; kiểm người gọi bên trong; xung đột `PT409`.
- Giới hạn: tài khoản 5 lần / 24 giờ cuộn + trần chung mọi tài khoản 1.000 / ngày; khách (kể cả người dùng ẩn danh của Supabase, `is_anonymous`) 3 lần / ngày lịch mỗi nhóm IP băm (muối đổi mỗi ngày; IPv6 gộp theo tiền tố /64, IPv4 giữ nguyên) + trần chung 200 / ngày; thiếu IP hoặc IP không đọc được → một nhóm "unknown" chung với trần 3. Nội dung 1–1.000 ký tự sau khi làm sạch, kiểm ở Edge **và** cơ sở dữ liệu. Gửi lại cùng mã yêu cầu không tạo dòng thứ hai.
- Email liên hệ chỉ lưu khi người đã đăng nhập bật "cho phép liên hệ", lấy từ tài khoản đã xác nhận ở máy chủ; phiên bản/tên màn/ngôn ngữ chỉ lưu khi công tắc ngữ cảnh bật.
- Hạn lưu 12 tháng, xóa **lười** (không có bộ hẹn giờ): mỗi lượt gửi xóa tối đa 100 góp ý quá hạn cũ nhất, mỗi lần Owner đọc hộp thư xóa hết; dòng muối/bộ đếm cũ xóa cùng lúc. Không có lượt gửi hay lượt đọc nào thì dữ liệu quá hạn nằm lại tới lượt kế tiếp; xóa tài khoản xóa góp ý (khóa ngoại ON DELETE CASCADE, chứng minh bằng rehearsal gọi `delete_my_account`).
- Edge mới `mcy-feedback` (verify_jwt false, tự kiểm JWT tùy chọn) + hành động Owner trong `owner-control-plane` (chỉ thêm import + một dòng điều phối). Hợp đồng `feedbackContract.ts`, client `src/backend/feedbackClient.ts`.
- PASS: `npm run check:quick`, `npm run test:unit`, `npm run check:ios15`, rehearsal `tests/feedback-rehearsal.cjs`.

## 3. Phạm vi sửa
- `supabase/migrations/20261208172917_user_feedback.sql` (tên tạm; điều phối viên đổi sang phiên bản remote khi áp).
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
- Không bí mật mới (muối IP sinh trong DB mỗi ngày, xóa lười ở lượt gửi/lượt đọc Owner đầu tiên sau ngày đó); IP thô không rời Edge: Edge băm SHA-256 rồi DB băm lần hai với muối ngày, chỉ lưu kết quả.
- Đầu vào không tin cậy: thân yêu cầu giới hạn byte, từ chối trường lạ, mã lỗi ổn định, không trả chi tiết DB; người gọi lấy từ token (token sai/hết hạn → 401, không lặng lẽ thành khách; dịch vụ Auth lỗi mạng/5xx → 503 thử lại được). Làm sạch chữ giống hệt ở Edge và SQL (cùng danh sách ký tự điều khiển/ẩn, có test so hai danh sách); nửa cặp UTF-16 lẻ được thay bằng U+FFFD.
- Owner sửa/xóa góp ý ghi một dòng `private.audit_events` (chỉ id, loại, trạng thái trước/sau, có đổi ghi chú hay không; không chép nội dung hay ghi chú).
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
- **Điều kiện trước E5 (IP khách):** mã hiện lấy giá trị **đầu** của `X-Forwarded-For`, chưa biết nền tảng có thêm IP thật vào đâu. Trên staging phải gửi một header `X-Forwarded-For` giả và đọc Edge thực sự nhận gì; nếu nền tảng nối IP thật vào sau thì đổi sang giá trị nền tảng thêm vào. Việc chọn vị trí nằm ở đúng một hàm `forwardedClientEntry` trong `supabase/functions/_shared/feedbackSubmit.ts` (đổi một dòng). Trước khi kiểm, khách tự đặt header được thì né được nhóm IP; trần chung 200/ngày vẫn chặn.
- Xóa quá hạn là xóa lười, không đúng giờ: góp ý quá 12 tháng, muối IP và bộ đếm cũ chỉ bị xóa ở lượt gửi hoặc lượt Owner đọc kế tiếp (mỗi lượt gửi tối đa 100 góp ý). Không có lượt nào thì chúng nằm lại lâu hơn mức đã nói.
- L2 (bỏ qua theo điều phối viên): băm IP không có khóa bí mật máy chủ (HMAC cần một bí mật mới), nên người đọc được bảng nhóm trong ngày có thể thử lần lượt mọi IPv4 để đoán ra IP. Muối ngày chỉ giới hạn việc này trong một ngày.
- L7: bỏ qua theo điều phối viên, chưa xử lý.
- Trần chung (200 khách/ngày, 1.000 tài khoản/ngày) trả cùng mã và cùng câu với giới hạn cá nhân ("Đã đạt giới hạn góp ý trong 24 giờ. Thử lại sau.", E0c) để không lộ tải; người bị trần chung chặn sẽ đọc câu nói về giới hạn 24 giờ của riêng mình, không hoàn toàn đúng.
- Rehearsal PGlite và test handler là fixture, không phải bằng chứng staging; JWT thật theo vai, `is_anonymous` thật, dạng lỗi thật của `getUser` khi Auth sập: CHƯA CHẠY.
- Chữ tiếng Việt mới là bản nháp trong mã, chờ Owner duyệt.

## 12. Cần duyệt
- Áp migration lên staging và deploy `mcy-feedback` + `owner-control-plane` (E5) cần Owner yêu cầu riêng.
- Muối IP dùng cho một ngày và bị xóa ở lượt gửi hoặc lượt Owner đọc đầu tiên sau ngày đó. Nếu không có lượt nào, muối nằm lại quá 24 giờ, nên **chưa bảo đảm** quyết định Owner "≤ 24 giờ"; cần một lịch chạy định kỳ nếu Owner muốn bảo đảm.
- **Lệch so với "3 lần/24 giờ" đã duyệt:** giới hạn khách tính theo **ngày lịch** Việt Nam (giờ Hồ Chí Minh), không theo 24 giờ cuộn, vì muối IP đổi mỗi ngày. Hệ quả: một khách có thể gửi 3 lần lúc 23:59 và 3 lần nữa lúc 00:00. Tài khoản vẫn theo 24 giờ cuộn.
- Thêm trần chung 1.000 góp ý/ngày cho mọi tài khoản cộng lại (ngoài 5/24 giờ mỗi người); bị chặn thì thấy cùng câu E0c như giới hạn cá nhân.
- Người dùng ẩn danh của Supabase (`is_anonymous`) bị tính như khách: nhóm IP, không lưu email liên hệ, không bật được "cho phép liên hệ". Tài khoản chưa xác nhận email vẫn gửi như tài khoản nhưng không lưu email liên hệ.

## Progress
- [x] 1 Migration + rehearsal (commit `433e680`, `396041c`: lần đọc hộp thư của Owner cũng xóa muối/bộ đếm cũ, để muối không nằm lại qua ngày không có lượt gửi)
- [x] 2 Edge + Owner + test handler (commit `6dab092`)
- [x] 3 Client + test (commit `6dab092`)
- [x] 4 Cổng kiểm ở máy 8/12: `check:quick`, `test:unit`, `check:ios15`, `test:feedback-rehearsal` PASS; báo điều phối viên. Chưa áp staging, chưa deploy; `PLAN.md` để điều phối viên cập nhật khi gộp (tránh xung đột với đợt 1a).
- [x] 5 Sửa theo kết quả review (commit `481531f` cơ sở dữ liệu, `c2d1c0c` Edge): IPv6 theo /64; người dùng ẩn danh tính như khách; trần chung 1.000 tài khoản/ngày; xóa quá hạn tối đa 100 dòng mỗi lượt gửi; nửa cặp UTF-16 lẻ; thêm ký tự bị lọc (U+00AD, U+061C, U+2028/2029, U+2060–2064) ở cả Edge và SQL, có test so hai danh sách; Auth lỗi → 503; Owner sửa/xóa ghi audit; sửa chú thích `config.toml`. Rehearsal 14/14, test handler 20/20.

Quyết định khi làm (kế hoạch chưa nói): IP khách đọc từ giá trị đầu của `X-Forwarded-For` qua hàm `forwardedClientEntry` (chỉ nhận IPv4/IPv6 hợp lệ, IPv6 gộp theo /64, IPv4 nhúng trong IPv6 tính như IPv4, còn lại vào nhóm "unknown"; phải kiểm lại ở E5); tài khoản không gửi băm IP. Lượt gửi lại cùng mã trả 200 + `duplicate: true` (lượt đầu 201) và không tốn hạn mức; cùng mã mà khác nội dung → 409. Trần chung 200 khách/ngày trả cùng mã `feedback_rate_limited` như giới hạn cá nhân (không lộ tải). Danh sách Owner trả `from_account` (đúng/sai), không trả id tài khoản. Nhân viên (Owner, giảng viên) cũng gửi được góp ý như học viên. Thân yêu cầu tối đa 8.192 byte.
