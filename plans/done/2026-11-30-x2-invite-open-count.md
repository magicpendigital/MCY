<!-- plan-template v1 -->
# Kế hoạch — X2b đếm lượt mở link rủ bạn tập

Trạng thái: **ĐÃ ĐÓNG 20/12/2026** (Owner xác nhận đóng 20/12/2026 (chat), "theo đề xuất"; mọi ô tiến độ đã xong). Lưu ý: dòng trạng thái cũ ghi "đang viết mã"; `invite-open` đã chạy. Ghi chú trạng thái cũ ngay dưới đây giữ làm lịch sử: Owner duyệt 30/11 ("Duyệt theo đề xuất"); đang viết mã. Owner 30/11 "Đồng ý phương án đề xuất": cho ngoại lệ một hàm máy chủ `invite-open` không cần đăng nhập, chỉ ghi. Lập **trước khi sửa code**; đây cũng là phiếu tiếp nhận (intake) theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md). Kiểm bằng `npm run check:plan plans/done/2026-11-30-x2-invite-open-count.md`. Khi xong, cập nhật `PLAN.md`.

## 1. Mục tiêu
QS5 (Owner 29/11) và Q3 = a của [kế hoạch X2](../done/2026-11-29-x2-invite-links.md): đếm số lần link rủ bạn tập được mở, ẩn danh, để biết thẻ chia sẻ (S1) hay nút "Rủ bạn tập cùng" (S4) đem người mới tới. Link X2 đã mang `k` (s1/s4) và `m` (mã ngẫu nhiên 8 ký tự); X2 chưa ghi gì. Ngoại lệ Owner cho ngày 30/11: một Edge Function công khai (không JWT), chỉ ghi, vì quy tắc chung bắt mọi Edge phải có JWT và RPC riêng tư chỉ cho `service_role`.

## 2. Tiêu chí xong
- Mở `/tap/co-vai?k=s4&m=ab12cd34` lần đầu trên một máy ghi đúng một dòng (ngày, chủ đề, loại, mã); mở lại cùng link trên cùng máy không ghi thêm (cờ trên máy); cùng mã từ máy khác ghi thêm một dòng.
- Link không có `k`/`m` hợp lệ không gọi máy chủ.
- Bảng nằm trong `private`, RLS bật, mọi quyền của `anon`/`authenticated`/`PUBLIC` bị thu hồi (kể cả `TRUNCATE`); RPC ghi chỉ cho `service_role`; không lưu IP, user agent, mã người dùng.
- Owner xem số bằng một truy vấn có sẵn trong biên nhận (theo ngày, chủ đề, loại; số mã khác nhau).
- `npm run check:quick`, `npm test`, `check:ios15`, `tests/invite-link.spec.ts` xanh; tập dượt PGlite đạt.

## 3. Phạm vi sửa
- `supabase/migrations/<version>_invite_open_count.sql` (mới): `private.invite_opens`, `public.mcy_record_invite_open(p_topic, p_kind, p_code)` `security definer`, `search_path` rỗng, EXECUTE chỉ `service_role`.
- `supabase/functions/invite-open/index.ts` (mới) và `[functions.invite-open] verify_jwt = false` trong `supabase/config.toml`.
- `src/share/inviteOpen.ts` (mới) gọi hàm khi app mở từ link; `src/Prototype.tsx` (`InviteLinkRouter`, một dòng gọi).
- `public/privacy.html`: câu đã duyệt "Chúng tôi đếm số lần link được mở, không biết ai mở và ai gửi." (bản X2 Q3).
- Test: `tests/invite-open.test.mjs` (handler, kiểm đầu vào), tập dượt PGlite, `tests/invite-link.spec.ts` (chặn mạng, kiểm lời gọi).
- Mức rủi ro cao nhất: **R3** theo [review matrix](../../.claude/skills/mcy-change-review/references/review-matrix.md), vì migration, hàm máy chủ công khai không đăng nhập và đổi chính sách quyền riêng tư.
- Hiện trạng: `origin/main` `b7a2264`; không có tệp đang dở của người khác; giữ nguyên mọi hành vi X2 (mở chuỗi không chờ máy chủ).

## 4. Cố ý không đụng
- Không đếm người gửi, không nối mã với tài khoản, không đếm số buổi tập sau khi mở (để sau, cần quyết riêng).
- Không bảng số cho Owner trong app (truy vấn trên staging là đủ cho giai đoạn này).
- Production chưa có; chỉ `mcy-staging`.

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| Mở app từ link | Gọi `invite-open` một lần, không chờ kết quả | Người được rủ; chuỗi mở ngay dù mạng lỗi | spec chặn mạng và trả lỗi |
| Supabase staging | Bảng mới, RPC mới, Edge mới | Không ai đọc từ app | đọc lại quyền thực tế sau khi áp |
| Quyền riêng tư | Một câu mới | Mọi người | privacy.html |
| iOS 15 | `fetch` + `keepalive` có kiểm tra | Safari 15 | `check:ios15` |

## 6. Bảo mật
- Đường công khai: chỉ nhận `POST` JSON đúng ba trường; chủ đề trong 4 giá trị, loại trong `s1`/`s4`, mã `^[a-z0-9]{8}$`; thân tối đa 200 byte; mọi thứ khác trả 400 không ghi.
- Chống đếm khống ở mức nhẹ: tối đa 1 dòng cho mỗi (mã, ngày) mỗi 10 phút và trần 2.000 dòng mỗi ngày trên toàn hệ thống (kiểm trong RPC); số liệu vẫn có thể bị đếm khống, chỉ dùng làm tín hiệu thô.
- Không lưu IP, user agent, header; Edge không log thân yêu cầu. Khoá `service_role` chỉ nằm trong biến của Edge.
- CORS chỉ cho origin của app (Preview và tên miền công khai).

## 7. Hoàn tác
- Tắt nhanh: `INVITE_OPEN_COUNT_ENABLED = false` trong `src/share/inviteOpen.ts` (app ngừng gọi), hoặc xoá Edge `invite-open`.
- Bảng và hàm giữ nguyên; xoá cần migration mới.

## 8. Các bước
| Bước | Nội dung | Ai làm (agent/mca) | Cỡ |
|---|---|---|---|
| 1 | Owner duyệt kế hoạch này | Owner | S |
| 2 | Migration + tập dượt PGlite (quyền thực tế, trần đếm) | agent, skill `mcy-supabase-rollout` | M |
| 3 | Edge `invite-open` + test handler | agent | M |
| 4 | Gọi từ app, cờ trên máy, privacy, spec | agent | S |
| 5 | Cổng kiểm, gộp `main` | agent | S |
| 6 | Áp migration, deploy Edge lên staging, đọc lại quyền, biên nhận | agent khi Owner cho phép | S |

## 9. Cách thử
1. Sau khi áp lên staging và push: mở link rủ bạn từ điện thoại; chuỗi mở như cũ.
2. Gửi link cho một người khác mở; hôm sau xem số trong biên nhận (truy vấn có sẵn).

## 10. Lệnh kiểm
- `npm run check:quick`, `npm test`, `npm run check:ios15`
- Tập dượt PGlite của migration; `tests/invite-open.test.mjs`; Playwright `tests/invite-link.spec.ts`
- Sau khi áp: đọc lại quyền thực tế (`has_table_privilege`, `has_function_privilege` cho `anon`, `authenticated`, `PUBLIC`)

## 11. Rủi ro còn lại
- Máy tạo ảnh xem trước của Zalo/Messenger không chạy JavaScript nên không bị đếm; trình duyệt trong app Zalo có thể bị đếm hai lần nếu xoá dữ liệu.
- Đường công khai có thể bị gọi khống tới trần mỗi ngày; không gây lộ dữ liệu.

## 12. Cần duyệt
- Owner duyệt kế hoạch này (ngoại lệ đã đồng ý 30/11).
- Câu privacy "Chúng tôi đếm số lần link được mở, không biết ai mở và ai gửi." (đã ở kế hoạch X2 Q3).
- Thao tác ra ngoài, mỗi thứ cần Owner yêu cầu: áp migration lên `mcy-staging`, deploy Edge `invite-open`, push `main`.

## Ghi chú triển khai (30/11)
- Cửa sổ chống lặp theo **mã** trong 10 phút (mục 6) nên nhiều người mở cùng một link trong 10 phút chỉ tính 1 dòng, khác câu "cùng mã từ máy khác ghi thêm một dòng" ở mục 2. Máy đã tự nhớ mã nên có thể rút cửa sổ ngắn lại; cần Owner chọn.
- Origin Preview chỉ nhận `mcy-…-magicpens-projects.vercel.app`; bỏ `keepalive` (yêu cầu cần preflight).

## Progress
- [x] 1 Owner duyệt (30/11)
- [x] 2 Migration + PGlite
- [x] 3 Edge + test (unit 7/7)
- [x] 4 App, privacy, spec (`invite-link` 7/7)
- [x] 5 Cổng, gộp vào `main` cục bộ 30/11
- [x] 6 Staging 30/11 (Owner cho phép): migration `20261130030511`, Edge `invite-open` v1 không JWT, đọc lại PASS ([biên nhận](../../docs/status/receipts/2026-11-30-x2b-x3-staging.md)); đếm thử 1 lượt qua Edge thật 30/11 PASS (chặn lặp đúng, đã xóa dòng thử); mở từ Zalo/Messenger CHƯA CHẠY
