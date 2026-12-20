<!-- plan-template v1 -->
# Kế hoạch — Nút "Chép email" có ghi nhật ký (Dùng thử sớm và Góp ý, màn Owner)

Trạng thái: **ĐÃ ĐÓNG 20/12/2026** (Owner xác nhận đóng 20/12/2026 (chat), "theo đề xuất"; mọi ô tiến độ đã xong). Ghi chú trạng thái cũ ngay dưới đây giữ làm lịch sử: đã duyệt (2026-12-09, Owner trả lời "Có" cho mục hoãn ở §12 kế hoạch E3). Lập **trước khi sửa code**; đây cũng là phiếu tiếp nhận (intake) theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md). Kiểm bằng `npm run check:plan plans/done/2026-12-09-owner-copy-contact.md`. Khi xong, cập nhật `PLAN.md`.

## 1. Mục tiêu
Owner chép được email của một thành viên Dùng thử sớm (bảng E0a, chi tiết chương trình) hoặc của người gửi Góp ý (bảng E0d, chi tiết góp ý) bằng một nút "Chép email", và mỗi lần cơ sở dữ liệu trả email ra (không phải "đã tới màn hình") được ghi một dòng nhật ký không sửa được (ai chép, chép của ai, từ chương trình/góp ý nào, lúc nào). Email chỉ được trả khi học viên đã bật "cho phép liên hệ" (thành viên) hoặc đã để lại email liên hệ (góp ý); khi không có đồng ý thì nút tắt kèm lời giải thích và máy chủ từ chối. Nguồn: kế hoạch [E3](../active/2026-12-08-early-access-ui-e3.md) §12 hoãn nút này; Owner đồng ý làm ngày 9/12.

## 2. Tiêu chí xong
- Bấm "Chép email" khi có đồng ý: email vào bộ nhớ tạm (hoặc hiện ô chữ chọn được nếu trình duyệt không cho chép), thông báo "Đã chép email (đã ghi nhật ký)."; máy chủ ghi đúng một dòng nhật ký cho mỗi lần cơ sở dữ liệu trả email ra (dòng nhật ký nghĩa là email đã rời cơ sở dữ liệu, không chứng minh đã tới màn hình).
- Khi không có đồng ý: nút tắt, có câu giải thích; nếu bị gọi thẳng, máy chủ trả `contact_not_allowed` và không ghi nhật ký, không trả email.
- Chỉ Owner gọi được (giảng viên, người đăng nhập thường, anon đều bị từ chối); bảng nhật ký chỉ thêm được, không sửa/xóa/truncate.
- Giới hạn 200 lần chép mỗi Owner trong 24 giờ (`contact_copy_rate_limited`).
- Danh sách/chi tiết hiện có trả đúng như cũ (không đổi payload).
- PASS: `npm run check:quick`, `npm test`, `npm run check:runtime`, `npm run check:ios15`, rehearsal PGlite mới, test handler, Playwright Owner (Dùng thử sớm, Góp ý).

## 3. Phạm vi sửa
- Backend: migration mới `supabase/migrations/20261209015848_owner_contact_copy_audit.sql` (bảng `private.mcy_owner_contact_copies`, hai RPC `public.mcy_owner_copy_member_contact`, `public.mcy_owner_copy_feedback_contact`). Phụ thuộc hai migration `20261208172747_early_access_programs.sql`, `20261208172917_user_feedback.sql` (đã áp `mcy-staging` 9/12, bước E5; trước đó tên nháp là `20261208090000`/`20261208100000`); **không sửa** hai tệp đó. Có chặn lệch md5 cho `private.mcy_live_require_owner` như migration anh em `20261208172747`.
- Edge: `supabase/functions/_shared/earlyAccessContract.ts`, `earlyAccessOwner.ts`, `feedbackContract.ts`, `feedbackOwner.ts` (hành động mới `early_access_copy_contact`, `owner_feedback_copy_contact`).
- Owner UI: `src/staff/EarlyAccessOwnerPanel.tsx`, `src/staff/FeedbackOwnerPanel.tsx`, `src/staff/ownerContactCopy.ts` (mới, hàm thuần), CSS Owner hiện có.
- Test: `tests/owner-contact-copy-rehearsal.cjs` (mới), test handler, `tests/support/earlyAccessOwnerFake.ts`, spec Playwright Owner, `scripts/run-suite.mjs`, `package.json` (script mới).
- Mức rủi ro cao nhất: **R3** theo [review matrix](../../.claude/skills/mcy-change-review/references/review-matrix.md), vì đây là đường xuất dữ liệu cá nhân (email) ra khỏi máy chủ, có quyền Owner và nhật ký.
- Thiết kế (cổng [mcy-design-gate](../../.claude/skills/mcy-design-gate/SKILL.md)): nút "Chép email" đã có trên bảng E0a và E0d (Owner duyệt 8/12); câu thông báo và câu giải thích khi tắt là chữ nháp, ghi rõ trong báo cáo.
- Hiện trạng: commit `9f6c4f7`; tệp đang dở của người khác: không; hành vi đang chạy phải giữ: tab Dùng thử sớm và Góp ý của Owner như E3, email vẫn hiện là chữ chọn được khi có đồng ý.

## 4. Cố ý không đụng
- Hai migration `20261208172747` và `20261208172917` đã áp staging (không sửa; migration mới chỉ thêm, không vá hàm cũ; chỉ khóa md5 hàm kiểm Owner mà hai RPC mới dựa vào).
- Payload danh sách/chi tiết Owner, màn học viên, runtime được bảo vệ, chữ "đã chốt".
- Màn xem nhật ký chép email: chưa làm (chờ Owner quyết, §12).

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| Owner › Dùng thử sớm › chi tiết | nút "Chép email" mỗi dòng thành viên | chỉ Owner; danh sách, rút người giữ nguyên | Playwright + test hàm thuần |
| Owner › Góp ý › chi tiết | nút "Chép email" ở khối người gửi | chỉ Owner; trạng thái, ghi chú, xóa giữ nguyên | Playwright |
| `owner-control-plane` | hai hành động mới | mọi hành động cũ giữ nguyên mã lỗi | test handler |
| Cơ sở dữ liệu | bảng nhật ký mới + 2 RPC | không đổi bảng/hàm cũ, quyền riêng `service_role` | rehearsal PGlite (ACL, search_path, chỉ thêm) |
| Xóa chương trình/tài khoản | nhật ký không khóa ngoại tới thành viên/chương trình; người dùng bị xóa → id về null | purge cũ vẫn chạy | rehearsal |
| iOS 15 | client Owner dùng `navigator.clipboard` có dự phòng | không `.at()`, `structuredClone`… | `check:ios15` |

## 6. Bảo mật
- Email chỉ ra khỏi máy chủ khi có đồng ý và luôn đi kèm một dòng nhật ký trong cùng giao dịch; không đồng ý → từ chối, không nhật ký.
- RPC `security definer`, `search_path` rỗng, EXECUTE chỉ `service_role`, kiểm Owner bên trong; bảng `private` bật RLS, thu hồi mọi quyền (kể cả TRUNCATE, PUBLIC); chỉ thêm, có trigger chặn sửa/xóa/truncate.
- Danh tính Owner lấy từ JWT ở Edge, không từ nội dung; đầu vào kiểm chặt (khóa thừa → 400).
- Email không vào URL, không vào log; client chỉ giữ trong bộ nhớ đủ để chép.

## 7. Hoàn tác
- Gỡ nút ở hai panel và hai hành động Edge; migration `20261209015848` chưa áp ở đâu nên chỉ cần bỏ tệp (hai migration nền `20261208172747`/`20261208172917` đã áp staging, không bị ảnh hưởng). Sau khi áp: thu hồi EXECUTE hai RPC là tắt hẳn.
- Nhật ký tự dọn dòng cũ hơn 12 tháng (mỗi lần chép xóa tối đa 100 dòng quá hạn, chỉ qua cờ xóa có kiểm soát trong cùng giao dịch); mọi kiểu xóa/sửa/truncate khác bị chặn.

## 8. Các bước
| Bước | Nội dung | Ai làm (agent/mca) | Cỡ |
|---|---|---|---|
| 1 | Phiếu này + `check:plan` | agent | S |
| 2 | Migration + rehearsal PGlite | agent | M |
| 3 | Hợp đồng + handler Edge + test | agent | M |
| 4 | Nút UI + hàm thuần + fake Playwright + spec | agent | M |
| 5 | Cập nhật E3 §12, `PLAN.md`; chạy cổng; commit | agent | S |

## 9. Cách thử
1. Mở màn Owner (fixture), tab Dùng thử sớm, mở một chương trình: thành viên có "Cho phép liên hệ" có nút "Chép email" bấm được; bấm thấy "Đã chép email (đã ghi nhật ký)."; thành viên không cho liên hệ có nút mờ kèm câu giải thích.
2. Tab Góp ý, mở góp ý có email liên hệ: bấm "Chép email" như trên; góp ý của khách hoặc không để lại liên hệ thì không chép được.

## 10. Lệnh kiểm
- `npm run check:quick`
- `npm test`, `npm run check:runtime`, `npm run check:ios15`
- `npm run test:owner-contact-copy-rehearsal` (PGlite), `npm run test:early-access`, `npm run test:feedback`
- `npx playwright test tests/owner-early-access.spec.ts tests/owner-feedback.spec.ts` với `MCY_PLAYWRIGHT_CHANNEL=msedge --timeout=90000`

## 11. Rủi ro còn lại
- Migration `20261209015848` chưa áp staging (hai migration nền `20261208172747`/`20261208172917` đã áp 9/12); rehearsal PGlite không thay được kiểm quyền thật trên Supabase (CHƯA CHẠY).
- Chạy song song (hai lần bấm cùng lúc, học viên tắt đồng ý đúng lúc Owner chép, xóa tài khoản cùng lúc): CHƯA CHẠY; rehearsal PGlite chỉ có một kết nối, thứ tự khóa chỉ được lập luận ở đầu migration.
- Bộ nhớ tạm: khi trình duyệt có `ClipboardItem` (Safari kể cả iOS 15, Chromium), lệnh ghi bắt đầu ngay trong cú bấm và nhận email sau khi máy chủ trả lời; không có thì `writeText` sau khi trả lời; bị từ chối thì hiện ô chữ chọn được. Chưa thử trên Safari/iPhone iOS 15 thật (CHƯA CHẠY).
- Một dòng nhật ký nghĩa là **cơ sở dữ liệu đã trả email ra**, không chứng minh email đã tới màn hình hay bộ nhớ tạm (mạng đứt sau khi trả lời vẫn có dòng).
- Nhật ký chỉ ghi lần chép qua nút; email vẫn hiện là chữ chọn được (như E3) nên chép tay không được ghi.

## 12. Cần duyệt (Owner đã quyết 9/12)
- Giữ nhật ký chép email 12 tháng, giới hạn 200 lần/24 giờ cho mỗi Owner: **đồng ý** (đúng như đã cài).
- Màn xem nhật ký chép email: **cần**; chưa làm, kế hoạch riêng: [contact-copy-log-viewer](2026-12-09-contact-copy-log-viewer.md). Ẩn email dạng chữ: Owner không nêu, giữ như hiện tại (chỉ hiện chữ khi trình duyệt từ chối chép).
- Học viên bị cấm hoặc đang chờ xóa còn trong chương trình và bật "cho phép liên hệ": **không chặn** (giữ như hiện tại).
- Chữ nháp trên giao diện: **đồng ý**.
- Áp migration `20261209015848`, deploy `owner-control-plane`, biên nhận, gộp và push: **Owner yêu cầu 9/12**; đã làm, xem [biên nhận](../../docs/status/receipts/2026-12-09-owner-contact-copy-staging.md).

## Progress
- [x] 1 Phiếu
- [x] 2 Migration + rehearsal (`dfab84c`)
- [x] 3 Edge + test (`dfab84c`, `6de40b2`)
- [x] 4 UI + Playwright (`6de40b2`, `e7dd720`)
- [x] 5 Cập nhật kế hoạch, cổng, commit (chưa áp staging, chưa deploy, chưa merge)
- [x] 6 Sửa theo rà soát độc lập 9/12: gộp `main` (tên migration nền mới, đã áp staging), chép bằng `ClipboardItem` ngay trong cú bấm cho Safari, xóa ô email dự phòng khi đổi chương trình/tài khoản, chặn lệch md5 hàm kiểm Owner, rehearsal thêm ca thành viên bị gỡ và tài khoản không có email hợp lệ
- [x] 7 Áp staging 9/12 (migration `20261209015848`, Edge `owner-control-plane` v45), biên nhận, gộp `main`
