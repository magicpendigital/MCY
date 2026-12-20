<!-- plan-template v1 -->
# Kế hoạch — Chương trình trải nghiệm sớm, backend đợt 1a (E1 + E2)

Trạng thái: **ĐÃ ĐÓNG 20/12/2026** (Owner xác nhận đóng 20/12/2026 (chat), "theo đề xuất"; mọi ô tiến độ đã xong). Lưu ý: công tắc dùng thử sớm vẫn tắt (đúng thiết kế). Ghi chú trạng thái cũ ngay dưới đây giữ làm lịch sử: đã duyệt (8/12/2026, quyết định Owner ghi trong [kế hoạch chính](../active/2026-12-06-early-access-and-feedback.md)). Lập **trước khi sửa code**; đây cũng là phiếu tiếp nhận (intake) theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md). Kiểm bằng `npm run check:plan plans/done/2026-12-08-early-access-backend-1a.md`. Khi xong, cập nhật `PLAN.md` (điều phối viên làm khi gộp).

## 1. Mục tiêu
Dựng phần máy chủ cho "chương trình trải nghiệm sớm" (đợt 1a = bước E1 + E2 của kế hoạch chính): Owner tạo đợt có số chỗ và ngày đóng bắt buộc (≤ 90 ngày); học viên đã xác nhận email tự đăng ký, được chỗ ngay hoặc vào hàng chờ, tự rút; Owner thêm chỗ, đóng, mở lại, gỡ người (có thể chặn đăng ký lại). Thành viên `active` của đợt đang mở có `feature_key = 'chut_assistant'` được tính là nguồn thứ hai của danh sách thí điểm AI (bên cạnh `MCY_AI_PILOT_ACTORS`), không bật AI và không thay cổng nào khác. Nguồn: quyết định Owner 8/12 trong kế hoạch chính; điều khoản nháp `dts-1`.

## 2. Tiêu chí xong
- Một migration chỉ-mở-rộng `supabase/migrations/20261208172747_early_access_programs.sql` (tên tệp do điều phối viên đổi khi áp): 3 bảng `private`, RLS bật, mọi quyền bảng thu hồi khỏi public/anon/authenticated/service_role; RPC `security definer`, `search_path = ''`, EXECUTE chỉ cho `service_role`; xung đột nghiệp vụ trả `PT409`.
- Diễn tập PGlite `tests/early-access-rehearsal.cjs` PASS: đường chính, mọi vai, chỗ cuối, thêm chỗ đưa người chờ lên đúng thứ tự, rút đưa người chờ lên, gỡ có/không chặn, email chưa xác nhận bị từ chối, sai phiên bản đồng ý bị từ chối, ngày đóng > 90 ngày bị từ chối, nhật ký không sửa/xoá được, kiểm quyền hiệu lực (gồm TRUNCATE và PUBLIC), xoá tài khoản xoá dòng thành viên.
- Edge `mcy-early-access` (verify_jwt) + đăng ký tối thiểu trong `owner-control-plane`; client `src/backend/earlyAccessClient.ts`; test handler, test cổng AI, test client trong danh sách `unit`.
- `npm run check:quick`, `npm run test:unit`, `npm run check:ios15` xanh.

## 3. Phạm vi sửa
- Backend: `supabase/migrations/20261208172747_early_access_programs.sql`, `supabase/functions/mcy-early-access/`, `supabase/functions/_shared/earlyAccess*.ts`, một đăng ký trong `supabase/functions/_shared/ownerControlPlane.ts`, nguồn thứ hai trong `practiceAssistant.ts` và `chutIntentAssistant.ts`, mục `[functions.mcy-early-access]` trong `supabase/config.toml`.
- Client ↔ backend: `src/backend/earlyAccessClient.ts` (chưa có giao diện nào gọi).
- Tests/Tooling: `tests/early-access-*.{cjs,mjs}`, `tests/account-deletion-rehearsal.cjs` (nếu cần), `scripts/run-suite.mjs`, `package.json` (script npm).
- Mức rủi ro cao nhất: R3 theo [review matrix](../../.claude/skills/mcy-change-review/references/review-matrix.md), vì có migration với bảng riêng tư, RPC security definer và một nguồn mới cho cổng AI.
- Thiết kế (cổng [mcy-design-gate](../../.claude/skills/mcy-design-gate/SKILL.md)): miễn: đợt này không có giao diện; chuỗi tiếng Việt mới (mã lỗi → câu) chỉ là nháp trong hằng số để tác tử giao diện duyệt.
- Hiện trạng: commit e761a22, tệp đang dở của người khác: không (worktree riêng); hành vi đang chạy phải giữ: `MCY_AI_PILOT_ACTORS` vẫn là đường khẩn cấp của Owner, mọi cổng AI khác giữ nguyên.

## 4. Cố ý không đụng
- `src/Prototype.tsx`, `src/staff/`, runtime bảo vệ — giao diện là đợt sau (E3/E4).
- `private.mcy_feedback` — tác tử khác tạo; chỉ chừa chỗ bằng `to_regclass` nếu phải vá `delete_my_account`.
- Không áp migration, không deploy, không push, không gọi dịch vụ thật.

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| Cổng AI (`mcy-ai-assistant`) | thêm nguồn thứ hai cho danh sách thí điểm | Owner (env), học viên thí điểm | test cổng: env khớp thì không gọi RPC; lỗi RPC → đóng |
| `owner-control-plane` | thêm một handler | Owner | test handler; các action cũ không đổi |
| Xoá tài khoản | dòng thành viên cascade | mọi tài khoản | diễn tập xoá tài khoản |
| Schema `private` | 3 bảng mới | không ai đọc trực tiếp | kiểm quyền hiệu lực trong diễn tập |
| iOS 15 (INC-001) | client mới trong `src/backend` | learner bundle (chưa import) | `check:ios15` |

## 6. Bảo mật
- Bảng riêng tư không cho client đọc; RPC kiểm lại danh tính bên trong (Owner qua `role_assignments`, học viên qua `auth.users` còn sống, email đã xác nhận do máy chủ đọc).
- Nhật ký chỉ ghi thêm; không lưu email; nhật ký không chứa id người dùng trong before/after.
- Đầu vào Edge kiểm chặt, giới hạn kích thước, không trả chi tiết lỗi DB. Không bí mật nào trong mã.

## 7. Hoàn tác
- Chưa áp lên đâu; hoàn tác = bỏ commit. Sau khi áp: Owner đóng đợt (thành viên mất quyền AI ngay); nguồn thứ hai lỗi thì đóng (fail closed). Migration chỉ thêm, gỡ bằng một migration xoá 3 bảng và các hàm.

## 8. Các bước
| Bước | Nội dung | Ai làm (agent/mca) | Cỡ |
|---|---|---|---|
| 1 | Kế hoạch này | agent 1a | S |
| 2 | Migration + diễn tập PGlite | agent 1a | L |
| 3 | Hợp đồng, Edge học viên, handler Owner | agent 1a | M |
| 4 | Nguồn thứ hai cho cổng AI + test | agent 1a | M |
| 5 | Client typed + test | agent 1a | S |
| 6 | Chạy cổng, báo điều phối viên | agent 1a | S |

## 9. Cách thử
1. Chưa có màn hình nên Owner chưa tự thử được; bằng chứng là diễn tập PGlite và test offline. Sau khi áp lên staging (cần Owner yêu cầu), thử qua giao diện đợt E3/E4.

## 10. Lệnh kiểm
- `npm run check:quick`
- `npm run test:unit`
- `npm run check:ios15`
- `MCY_PGLITE_MODULE_PATH=<pglite> npm run test:early-access-rehearsal`

## 11. Rủi ro còn lại
- PGlite là một kết nối nên không chứng minh được tranh chấp thật của hai lượt đăng ký cùng lúc; chỉ chứng minh khoá dòng và thứ tự tuần tự. Test tĩnh `tests/early-access-sql-static.test.mjs` giữ các khoá không bị gỡ.
- Chưa áp lên staging, chưa kiểm quyền hiệu lực trên máy chủ thật.
- Xoá tài khoản trả chỗ nhưng người chờ đầu chỉ lên chỗ ở lần "settle" kế tiếp (status, join, leave, add_capacity, danh sách/chi tiết của Owner); trong lúc đó cổng AI chưa thấy người ấy. Số chỗ vẫn đúng.
- Còn một thế đảo khoá khác chưa sửa: RPC khoá dòng thành viên rồi ghi nhật ký có `subject_user_id` (kiểm khoá ngoại lấy KEY SHARE trên `auth.users`), còn xoá tài khoản khoá dòng `auth.users` trước rồi mới tới dòng thành viên. Nếu đúng lúc người chờ đầu xoá tài khoản mà RPC đang đưa người ấy lên, Postgres phát hiện deadlock (40P01) và huỷ một bên: RPC trả 503 `unavailable`, không bao giờ thành 409; thử lại là xong. Cần thử trên staging.
- Bỏ qua theo điều phối viên (review 8/12): lên chỗ vẫn chạy ở đợt đã đóng/kết thúc (ồn trong nhật ký, không mở quyền vì cổng AI đòi đợt đang mở); dùng lại một request id cũ của chính mình sau khi đã rời rồi đăng ký lại chỉ trả trạng thái hiện tại.

## 12. Cần duyệt
- Áp migration và deploy Edge lên staging: cần Owner yêu cầu riêng (không làm trong đợt này).
- Chuỗi tiếng Việt nháp cho mã lỗi: tác tử giao diện và Owner duyệt.

## Quyết định khi làm (kế hoạch chưa nói; điều phối viên/Owner xem lại)
- RPC gọi được nằm ở `public.mcy_program_*` (PostgREST chỉ mở `public`); bảng và hàm phụ ở `private`.
- Mỗi (đợt, người) một dòng thành viên; đăng ký lại dùng lại dòng đó và xếp cuối hàng chờ; lịch sử nằm trong nhật ký.
- Thêm chỗ nhận số có dấu (±499, ≠ 0); sửa đợt không đổi số chỗ, khoá đợt, tính năng.
- Xoá tài khoản: cascade đủ, không vá `delete_my_account`. Sau review 8/12: trigger sau xoá (security definer, `search_path=''`) chỉ ghi nhật ký, không khoá đợt; bước `private.mcy_program_settle` đưa người chờ đầu lên ở lần gọi kế tiếp.
- Khoá dòng đợt dùng `FOR NO KEY UPDATE` (không phải `FOR UPDATE`): vẫn tuần tự hoá mọi RPC trên một đợt, nhưng không chặn KEY SHARE mà kiểm khoá ngoại của dòng nhật ký (trong cascade xoá tài khoản) lấy trên dòng đợt. Dùng `FOR UPDATE` thì trigger chỉ ghi nhật ký vẫn có thể deadlock với RPC.
- Sửa đợt (review 8/12): đợt đã kết thúc → PT409 `program_ended_create_new_wave`; đổi phiên bản điều khoản khi còn người đang dùng/chờ → PT409 `program_has_members`; đợt đã mở (trạng thái open và đã tới `opens_at`) không đổi `opens_at` và không về nháp được → PT409 `program_already_opened` (mã mới), nên `closes_at` luôn ≤ `opens_at` gốc + 90 ngày.
- Học viên đổi đồng ý liên hệ mà không rời chỗ: RPC `mcy_program_set_contact`, action Edge `set_contact`, `client.setContact`; cùng giá trị trả `unchanged`, không ghi nhật ký; nhật ký `member.contact`. Owner chỉ thấy tên hiển thị và email khi học viên cho phép liên hệ.
- Giáo viên và tài khoản có vai Owner đã hết hạn vẫn được đăng ký như học viên.
- Gỡ người dùng được cho cả người đang chờ; "bỏ khỏi hàng chờ" ghi lý do `waitlist_dropped` (chỉ hệ thống đặt).
- Rời đợt gửi kèm `p_from` (active/waitlist) để bấm "rời hàng chờ" ngay lúc vừa được lên chỗ không làm mất chỗ (PT409 `membership_changed`).
- Màn Owner thấy `member_id`, không thấy `user_id`; email chỉ hiện khi học viên cho phép liên hệ.
- Dọn sau 12 tháng xoá cả dòng nhật ký cấp thành viên.
- Chặn lệch hàm (md5 của `pg_get_functiondef`) cho 4 hàm `private.mcy_live_*`; giá trị md5 lấy từ PGlite, điều phối viên phải đọc lại trên staging (chỉ đọc) trước khi áp.
- Nguồn thứ hai của cổng AI có công tắc env riêng `MCY_AI_EARLY_ACCESS_SOURCE` (mặc định tắt): deploy Edge trước khi áp migration không đổi gì; chỉ hỏi DB khi danh sách env không khớp và cổng chi tiêu đang mở.
- Edge học viên không có công tắc env riêng: chưa có đợt nào thì không ai đăng ký được.

## Progress
- [x] 1 Kế hoạch (10448c7)
- [x] 2 Migration + diễn tập — diễn tập 12/12 PASS (d674dd2)
- [x] 3 Edge (b46f050)
- [x] 4 Cổng AI (b46f050)
- [x] 5 Client (b46f050)
- [x] 6 Cổng kiểm + báo cáo — test:early-access 21/21, test:unit PASS (lần 1 trượt 1 test đo thời gian chut-intent-parser khi máy bận, không do nhánh này; chạy lại PASS hết), check:quick, check:plan, check:ios15 PASS (tĩnh); iPhone iOS 15 thật CHƯA CHẠY
- [x] 7 Sửa theo review 8/12 (mục 1–5; mục 6 ghi ở rủi ro) — diễn tập 14/14 PASS, test:early-access 28/28 PASS (có test tĩnh khoá dòng `tests/early-access-sql-static.test.mjs`)
