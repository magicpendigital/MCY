<!-- plan-template v1 -->
# Kế hoạch — Màn xem nhật ký "Chép email" cho Owner

Trạng thái: **xong 10/12** (đã áp staging + deploy 10/12; Owner mở tab "Nhật ký email" trên Preview và xác nhận ổn 10/12). Lịch sử: đã làm 3–5 (Owner duyệt bảng E0f và trả lời §12 ngày 10/12: tab riêng sau “Góp ý”, tên chỉ khi còn tham gia và bật “Cho phép liên hệ”, góp ý chỉ mã + loại, xem nhật ký không ghi, không CSV). Lập **trước khi sửa code**; đây cũng là phiếu tiếp nhận (intake) theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md). Kiểm bằng `npm run check:plan plans/done/2026-12-09-contact-copy-log-viewer.md`. Khi xong, cập nhật `PLAN.md`.

## 1. Mục tiêu
Owner xem lại được mọi lần bấm "Chép email" trong 12 tháng gần nhất: ai chép, chép từ đâu (thành viên Dùng thử sớm của chương trình nào, hoặc góp ý nào), của tài khoản học viên nào, lúc nào. Màn này chỉ đọc, chỉ Owner thấy, và **không bao giờ hiện email** (bảng nhật ký `private.mcy_owner_contact_copies` vốn không lưu email). Mục đích: Owner tự kiểm được việc dùng email học viên có đúng mức không, trả lời được khi học viên hỏi "ai đã lấy email của tôi". Nguồn: Owner trả lời 9/12 "cần màn xem nhật ký" ([kế hoạch Chép email](2026-12-09-owner-copy-contact.md) §12, [backlog](../backlog/2026-12-09-contact-copy-log-viewer.md)). Quyết định đã có (9/12): giữ nhật ký 12 tháng, 200 lần/24 giờ mỗi Owner, không chặn học viên bị cấm/chờ xóa, cần màn này.

## 2. Tiêu chí xong
- Owner mở màn Owner, thấy danh sách nhật ký mới nhất ở trên, mỗi dòng: thời gian, nguồn (Dùng thử sớm / Góp ý), chương trình hoặc mã góp ý, học viên (tên hiển thị khi học viên vẫn cho phép liên hệ, nếu không thì mã ngắn), người chép ("Bạn" hoặc Owner khác). Không có email ở bất kỳ đâu (màn, payload, log Edge).
- Lọc được theo nguồn, theo khoảng ngày (7 ngày / 30 ngày / 12 tháng) và theo người chép (khi có hơn một Owner); "Xem thêm" tải trang kế (keyset, 50 dòng/trang).
- Có đủ trạng thái: đang tải, trống, trống theo bộ lọc, lỗi + Thử lại, ngoại tuyến, không có quyền; dòng có tài khoản đã xóa hiện "Tài khoản đã xóa".
- Hiện số lần chép trong 24 giờ qua của Owner đang đăng nhập so với trần 200.
- Chỉ Owner gọi được RPC/Edge (giảng viên, người đăng nhập thường, anon, actor giả đều bị từ chối); RPC chỉ đọc, không đổi bảng nhật ký.
- PASS: `npm run check:quick`, `npm test`, `npm run check:runtime`, `npm run check:ios15`, rehearsal PGlite mới, test handler, Playwright Owner mới.

## 3. Phạm vi sửa
- Backend: một migration mới (tên nháp `supabase/migrations/<ts>_owner_contact_copy_log.sql`) thêm **một** RPC chỉ đọc `public.mcy_owner_contact_copy_log(p_actor uuid, p_limit integer, p_before_at timestamptz, p_before_id uuid, p_source text, p_since timestamptz, p_owner uuid)`; không đổi bảng, trigger hay hai RPC chép đã áp (`20261209015848`).
- Edge: `supabase/functions/_shared/` (hợp đồng + trình đọc chặt cho hành động mới `owner_contact_copy_log`), handler trong `owner-control-plane`.
- Owner UI: `src/staff/ContactCopyLogPanel.tsx` (mới, tải lười), `src/staff/contactCopyLogView.ts` (mới, hàm thuần + chữ), `src/staff/owner-contact-log.css` (mới), `src/staff/owner.tsx` (thêm một tab).
- Test: `tests/owner-contact-copy-log-rehearsal.cjs` (mới, PGlite), test handler, fake Playwright Owner, `tests/owner-contact-copy-log.spec.ts` (mới), `scripts/run-suite.mjs`, `package.json`.
- Mức rủi ro cao nhất: **R3** theo [review matrix](../../.claude/skills/mcy-change-review/references/review-matrix.md), vì đây là RPC quyền Owner đọc dữ liệu kiểm toán gắn với tài khoản học viên (id, tên hiển thị) và là một phần của đường xuất dữ liệu cá nhân đã xếp R3. Có thể hạ xuống R2 nếu Owner chọn không hiện tên hiển thị (chỉ mã ngắn) — đề xuất vẫn giữ R3 cho phần backend (rà soát độc lập, ma trận quyền), phần UI rà soát mức R2.
- Thiết kế (cổng [mcy-design-gate](../../.claude/skills/mcy-design-gate/SKILL.md)): chưa có, vẽ trước — bảng nháp [E0f · Owner nhật ký chép email](https://claude.ai/artifact/Uxw44YQsBvUdCFffPfPcHg#artboard-E0f-Owner-nhat-ky-chep-email) trên trang "Dùng thử sớm và góp ý" của canvas (bản `1796784710-0be6`, 9/12), **chờ Owner duyệt**; chưa viết mã. Bảng chỉ có dữ liệu giả, không có email.
- Hiện trạng: commit `49716c9`; tệp đang dở của người khác: không; hành vi đang chạy phải giữ: tab Dùng thử sớm và Góp ý của Owner, hai nút "Chép email", giới hạn 200/24 giờ, dọn nhật ký quá 12 tháng.

## 4. Cố ý không đụng
- Migration `20261209015848` (bảng nhật ký, trigger chỉ thêm, hai RPC chép) đã áp staging: không sửa, chỉ thêm một hàm đọc.
- Hai RPC chép và cách dọn nhật ký (lười, tối đa 100 dòng mỗi lần chép): giữ. Màn xem không tự xóa gì và không gọi dọn.
- Màn học viên, runtime bảo vệ, chữ "đã chốt", payload danh sách/chi tiết Owner hiện có.
- Xuất CSV nhật ký: không làm trong đợt này (chờ Owner, §12).

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| Owner › thanh tab | thêm tab "Nhật ký email" sau "Góp ý" (hoặc khối trong tab, §12) | chỉ Owner; các tab khác giữ nguyên | Playwright Owner |
| Owner › Nhật ký email | danh sách, bộ lọc, "Xem thêm", bấm dòng mở chương trình/góp ý gốc | chỉ đọc | Playwright + test hàm thuần |
| `owner-control-plane` | hành động mới `owner_contact_copy_log` | mọi hành động cũ giữ nguyên mã lỗi | test handler |
| Cơ sở dữ liệu | 1 RPC đọc mới | bảng/trigger/RPC chép không đổi; quyền riêng `service_role` | rehearsal PGlite (ACL, search_path, không ghi) |
| Xóa tài khoản / chương trình / góp ý | id về null hoặc đối tượng gốc đã mất → nhãn "Tài khoản đã xóa", "Chương trình đã xóa", "Góp ý đã xóa" | purge và đường xóa cũ giữ nguyên | rehearsal |
| iOS 15 | màn Owner dùng `Intl`/ngày như các tab Owner khác | không `.at()`, `structuredClone`… | `check:ios15` |
| Ngôn ngữ / trợ năng | chữ tiếng Việt mới (nháp); danh sách là `ul` có nhãn, bộ lọc là nhóm nút `aria-pressed` | như tab Góp ý | Playwright, xem tay |

## 6. Bảo mật
- RPC `security definer`, `search_path` rỗng, đối tượng ghi đủ schema, EXECUTE chỉ `service_role` (thu hồi khỏi `public`, `anon`, `authenticated`); kiểm Owner bên trong bằng `private.mcy_live_require_owner(p_actor)` (giữ chặn lệch md5 như migration anh em); `stable`, không ghi gì.
- Câu trả lời **không bao giờ có email** (không đọc `auth.users.email`, không đọc `mcy_feedback.contact_email`). Chỉ trả: id dòng, thời gian, nguồn, id chương trình + tên chương trình (`private.mcy_programs.title`), id thành viên, id góp ý + loại góp ý, mã ngắn học viên (8 ký tự đầu của id), tên hiển thị học viên **chỉ khi** thành viên đó hiện vẫn bật "cho phép liên hệ" (cùng luật `mcy_program_member_json`; nguồn góp ý: không tên, chỉ mã), người chép: `is_me` + mã ngắn + tên hiển thị của Owner đó, cờ `subject_deleted`/`owner_deleted` khi id đã về null.
- Không trích nội dung góp ý (chỉ mã `G-xxxxxxxx` + loại) để màn nhật ký không thành lối đọc thứ hai của văn bản học viên; muốn đọc thì bấm mở tab Góp ý (đã có kiểm quyền và dọn 12 tháng).
- Đầu vào: `p_limit` 1..100 (mặc định 50), `p_source` thuộc `program_member|feedback|null`, `p_since` không sớm hơn 12 tháng, con trỏ `(p_before_at, p_before_id)` đi cùng nhau; sai → 22023 `invalid_request`. Edge kiểm chặt (khóa thừa → 400), danh tính Owner lấy từ JWT, không từ nội dung.
- Không ghi nhật ký "đã xem nhật ký" (đề xuất; §12). Không đưa id học viên vào URL hay log Edge.

## 7. Hoàn tác
- Trước khi áp: bỏ tệp migration, gỡ tab và hành động Edge.
- Sau khi áp: gỡ tab (client), thu hồi EXECUTE của RPC đọc là tắt hẳn; RPC không ghi gì nên không có dữ liệu cần dọn. Không đụng bảng nhật ký nên hai nút "Chép email" chạy như cũ.

## 8. Các bước
| Bước | Nội dung | Ai làm (agent/mca) | Cỡ |
|---|---|---|---|
| 1 | Phiếu này + `check:plan`; bảng vẽ E0f nháp trên canvas | agent | S |
| 2 | Owner duyệt bảng E0f và trả lời §12 | Owner | S |
| 3 | Migration RPC đọc + rehearsal PGlite (ma trận vai, phân trang, id null, không email trong JSON) | agent | M |
| 4 | Hợp đồng + handler Edge + test | agent | S |
| 5 | Tab UI + hàm thuần + fake + spec Playwright | agent | M |
| 6 | Rà soát R3 độc lập phần backend, R2 phần UI; sửa | agent khác | M |
| 7 | Áp staging + deploy `owner-control-plane` (chỉ khi Owner yêu cầu trong task đó, skill `mcy-supabase-rollout`) | agent | S |

## 9. Cách thử
1. Mở màn Owner, bấm tab "Nhật ký email": thấy dòng chữ "Mỗi lần bạn bấm Chép email được ghi ở đây. Không có email trong nhật ký." và danh sách mới nhất ở trên.
2. Bấm "Dùng thử sớm" hoặc "Góp ý" ở bộ lọc Nguồn: danh sách chỉ còn nguồn đó; chọn "7 ngày": chỉ còn dòng trong 7 ngày.
3. Bấm một dòng nguồn Dùng thử sớm: mở chương trình đó ở tab Dùng thử sớm; dòng nguồn Góp ý: mở góp ý đó ở tab Góp ý.
4. Chép thử một email ở tab Góp ý rồi quay lại: dòng mới ở đầu, "Hôm nay bạn đã chép 1/200".

## 10. Lệnh kiểm
- `npm run check:quick`
- `npm test`, `npm run check:runtime`, `npm run check:ios15`
- `npm run test:owner-contact-copy-log-rehearsal` (PGlite mới): giảng viên/học viên/anon/actor giả/Owner bị cấm → 42501; Owner → dòng đúng thứ tự `created_at desc, id desc`; con trỏ không trùng không sót; lọc nguồn/ngày/người chép; id null sau xóa tài khoản; không có khóa `email` hay chuỗi chứa `@` trong JSON trả về; ACL EXECUTE chỉ `service_role`; hàm `stable`, `search_path` rỗng.
- Test handler `owner-control-plane` (khóa thừa → 400, không Owner → 403).
- `npx playwright test tests/owner-contact-copy-log.spec.ts tests/owner-feedback.spec.ts tests/owner-early-access.spec.ts` với `MCY_PLAYWRIGHT_CHANNEL=msedge --timeout=90000`.

## 11. Rủi ro còn lại
- Tên hiển thị học viên là dữ liệu cá nhân gián tiếp; chỉ hiện khi học viên vẫn cho phép liên hệ, nhưng tên có thể đổi sau lần chép (màn hiện tên hiện tại, không phải tên lúc chép).
- Một dòng nhật ký nghĩa là cơ sở dữ liệu đã trả email ra, không chứng minh email đã tới màn hình (như kế hoạch Chép email); màn phải nói rõ điều này.
- Chép tay email đang hiện dạng chữ (khi trình duyệt từ chối chép) không được ghi; màn không thấy được.
- Chưa có dữ liệu thật trên staging (chưa có chương trình hay lần chép nào): kiểm thật chỉ làm được sau khi có một lần chép thử (CHƯA CHẠY).
- iPhone iOS 15 thật, Safari, JWT thật theo vai: CHƯA CHẠY.

## 12. Cần duyệt
- **Duyệt bảng vẽ E0f** (danh sách, trống, đang tải, lỗi, bộ lọc mở) và chữ nháp trên bảng. Đề xuất: duyệt như vẽ.
- **Vị trí:** tab riêng "Nhật ký email" sau "Góp ý", hay một khối gập ở cuối tab Dùng thử sớm và tab Góp ý? Đề xuất: **tab riêng**, vì nhật ký gom cả hai nguồn và lọc chung; khối gập sẽ phải lặp ở hai nơi.
- **Hiện tên học viên:** hiện tên hiển thị khi học viên vẫn bật "cho phép liên hệ" (nguồn Dùng thử sớm), còn lại chỉ mã ngắn `HV-xxxxxxxx`? Đề xuất: **có**, cùng luật với danh sách thành viên hiện có; góp ý chỉ hiện mã góp ý, không trích nội dung.
- **Xem nhật ký có được ghi nhật ký không:** đề xuất **không** (màn không trả email; ghi thêm làm bảng nhật ký phình mà không thêm an toàn).
- **Xuất CSV nhật ký:** đề xuất **chưa làm** trong đợt này (thêm một đường dữ liệu ra ngoài cần rà soát riêng); khi cần sẽ lập kế hoạch riêng.
- **Thao tác ra ngoài:** áp migration RPC đọc lên `mcy-staging`, deploy `owner-control-plane`, gộp và push `main` — mỗi việc cần Owner yêu cầu trong task đó; chưa làm.

## Progress
- [x] 1 Phiếu + bảng vẽ nháp E0f (chờ Owner duyệt)
- [x] 2 Owner duyệt bảng và trả lời §12
- [x] 3 Migration + rehearsal
- [x] 4 Edge + test
- [x] 5 UI + Playwright
- [x] 6 Rà soát độc lập (10/12: lượt 1 có 1 chặn + 4 góp ý, đã sửa; lượt 2 MERGE-READY, quét 6,67 triệu tên không lệch; sửa thêm tiêu đề toàn khoảng trắng Unicode). Đã áp staging + deploy 10/12 (migration `20261210014845`, Edge v47; [biên nhận](../../docs/status/receipts/2026-12-10-leaver-contact-and-copy-log-staging.md)). Owner mở tab "Nhật ký email" trên Preview và xác nhận ổn 10/12; kế hoạch chuyển sang `plans/done/`
- [ ] 7 Áp staging (khi Owner yêu cầu)
