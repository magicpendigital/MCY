<!-- plan-template v1 -->
# Kế hoạch — Ẩn tên và email của người đã rời chương trình thử nghiệm

Trạng thái: **xong 10/12** (đã áp staging 10/12; Owner xác nhận cùng lượt với màn nhật ký). Lịch sử: đã duyệt (Owner 10/12/2026 đồng ý sửa). Lập **trước khi sửa code**; đây cũng là phiếu tiếp nhận (intake) theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md). Kiểm bằng `npm run check:plan plans/done/2026-12-10-early-access-leaver-contact.md`. Khi xong, cập nhật `PLAN.md` (việc của người điều phối).

## 1. Mục tiêu
`private.mcy_program_member_json` trả tên hiển thị và email của học viên mỗi khi `allow_contact` bật, không xét trạng thái. Danh sách "đã rời" (withdrawn/removed) trong `mcy_program_owner_get` vì vậy vẫn mang tên và email trong gói Owner nhận qua mạng, trong khi người đã rời không còn tắt được "cho phép liên hệ" (`mcy_program_set_contact` trả `member_not_live`). Sửa: chỉ trả tên và email khi `allow_contact` bật **và** trạng thái là `active` hoặc `waitlist`. Nguồn: [gói pháp lý dts-1](../../docs/product/EARLY_ACCESS_TERMS_DTS1_LEGAL_REVIEW_PACKET.vi.md) mục E3 và [backlog](../backlog/2026-12-09-dts1-text-vs-code-mismatches.md) mục 1; Owner đồng ý sửa 10/12/2026.

## 2. Tiêu chí xong
- Migration mới, chỉ mở rộng, có drift guard: `supabase/migrations/20261210014754_early_access_leaver_contact_hidden.sql` (đã áp staging 10/12, [biên nhận](../../docs/status/receipts/2026-12-10-leaver-contact-and-copy-log-staging.md); Owner xác nhận 10/12, chuyển sang `plans/done/`).
- Tập dượt PGlite: thành viên withdrawn và removed có `allow_contact` = true trả `display_name`/`email` = null trong danh sách "left"; active/waitlist vẫn trả; drift guard từ chối hàm đã đổi; chạy lần hai bị từ chối; quyền (ACL) của hàm không đổi.
- `npm run check:quick`, `npm run test:unit`, hai tập dượt early-access và owner-contact-copy chạy xanh.

## 3. Phạm vi sửa
- Backend: `supabase/migrations/20261210014754_early_access_leaver_contact_hidden.sql` (mới).
- Tests: `tests/early-access-rehearsal.cjs`, `tests/owner-contact-copy-rehearsal.cjs`, `tests/early-access-sql-static.test.mjs`, `tests/support/earlyAccessOwnerFake.ts` (giả lập giống SQL mới).
- Staff client: `src/staff/earlyAccessOwner.ts` (lớp phòng thủ thứ hai: chỉ giữ tên/email của thành viên active/waitlist).
- Mức rủi ro cao nhất: R3 theo [review matrix](../../.claude/skills/mcy-change-review/references/review-matrix.md), vì dữ liệu cá nhân (email, tên) trong RPC đặc quyền Owner.
- Thiết kế (cổng [mcy-design-gate](../../.claude/skills/mcy-design-gate/SKILL.md)): miễn: không đổi giao diện; màn hình vốn không hiện tên/email người đã rời.
- Hiện trạng: commit 1f41204, tệp đang dở của người khác: không; hành vi đang chạy phải giữ: mọi khóa khác của JSON thành viên, nút "Chép email", quyền của mọi hàm.

## 4. Cố ý không đụng
- Chữ điều khoản dts-1 (đã chốt; không sửa).
- `public.mcy_owner_copy_member_contact`: đã từ chối thành viên không còn active/waitlist (`PT409 member_not_live`) trước khi xét đồng ý.
- Email liên hệ trong góp ý (`private.mcy_feedback.contact_email`): đồng ý riêng của góp ý, không gắn với tư cách thành viên.
- Nhật ký chương trình (`private.mcy_program_audit`): không chứa tên hoặc email.

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| `mcy_program_owner_get` (active/waitlist/left) | left: tên/email null | Owner; active/waitlist giữ nguyên | tập dượt PGlite |
| `mcy_program_remove_member`, `mcy_program_drop_from_waitlist` (JSON thành viên trả về sau khi gỡ) | tên/email null vì trạng thái đã là removed | Owner | tập dượt PGlite |
| `mcy_program_admit_from_waitlist` | không đổi (trạng thái active) | Owner | tập dượt PGlite |
| Edge `mcy-early-access` / `owner-control-plane` | không đổi; chuyển nguyên JSON | Owner | hợp đồng vốn cho phép null |
| Client `src/staff/earlyAccessOwner.ts` | bỏ tên/email nếu trạng thái không phải active/waitlist | Owner UI | test:unit |

## 6. Bảo mật
- Hàm vẫn ở `private`, không security definer, `search_path` rỗng, không cấp EXECUTE cho public/anon/authenticated/service_role (`create or replace` giữ ACL; migration tự kiểm lại sau khi thay).
- Không bí mật, không thư viện mới, không thao tác ra ngoài.

## 7. Hoàn tác
- Một migration mới khác đặt lại thân hàm cũ (cũng có drift guard). Chưa áp nên chưa cần hoàn tác trên staging.

## 8. Các bước
| Bước | Nội dung | Ai làm (agent/mca) | Cỡ |
|---|---|---|---|
| 1 | Phiếu kế hoạch này | agent | S |
| 2 | Migration + test tĩnh | agent | S |
| 3 | Tập dượt PGlite (early-access, owner-contact-copy) | agent | M |
| 4 | Lớp phòng thủ client + giả lập | agent | S |

## 9. Cách thử
1. Sau khi áp lên staging (cần Owner yêu cầu): mở chương trình có người đã rời và từng bật "cho phép liên hệ"; trong tab Network, gói trả về của chương trình không còn tên/email ở mục "left".

## 10. Lệnh kiểm
- `npm run check:quick`
- `npm run test:unit`
- `npm run test:early-access-rehearsal`, `npm run test:owner-contact-copy-rehearsal` (đặt `MCY_PGLITE_MODULE_PATH`)

## 11. Rủi ro còn lại
- PGlite là một kết nối, không phải bằng chứng staging; chưa áp lên staging, chưa đọc lại catalog thật.
- Drift guard so khớp thân hàm như trong tệp migration đã áp; nếu staging có thân khác (khoảng trắng/xuống dòng) thì migration sẽ dừng (an toàn, cần xem lại).

## 12. Cần duyệt
- Áp migration lên `mcy-staging` (skill mcy-supabase-rollout) và đổi tên tệp theo version remote: cần Owner yêu cầu trong việc đó.
- Push lên `origin/main`: cần Owner yêu cầu.

## Progress
- [x] 1 Phiếu kế hoạch (71f3b41).
- [x] 2 Migration LOCAL DRAFT + test tĩnh (d8a6c46).
- [x] 3 Tập dượt PGlite: early-access 16/16, owner-contact-copy 9/9 đạt (07cf416).
- [x] 4 Lớp phòng thủ client + giả lập; `owner-early-access.spec.ts` 17/17 đạt.
- [ ] 5 Áp lên `mcy-staging`, đọc lại catalog, đổi tên tệp theo version remote (chờ Owner yêu cầu).
