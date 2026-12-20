<!-- plan-template v1 -->
# Kế hoạch — LC3d backend R3 (danh sách nội dung của giảng viên cho Owner + chuyển bài đọc + cờ "Giảng viên MCY")

Trạng thái: **ĐÃ ĐÓNG 20/12/2026** (Owner xác nhận đóng 20/12/2026 (chat), "theo đề xuất"; mọi ô tiến độ đã xong). Ghi chú trạng thái cũ ngay dưới đây giữ làm lịch sử: đã duyệt thiết kế (Owner 12/12, Q1–Q7 theo khuyến nghị, ghi ở [kế hoạch LC3d](../active/2026-12-12-lc3-owner-content-list-and-q7.md)). Lập **trước khi sửa code**; đây cũng là phiếu tiếp nhận theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md). Kiểm bằng `npm run check:plan plans/done/2026-12-12-lc3d-backend-r3.md`.

## 1. Mục tiêu
Phần backend (không có giao diện) cho bảng vẽ LC3d đã duyệt 12/12: (L1) một hàm chỉ Owner gọi được, đọc danh sách khóa/bài/bài đọc của **một** giảng viên theo mã yêu cầu xóa, chia trang 20 dòng, kèm những mục đã chuyển đi từ khi nộp yêu cầu (Q4, Q6); (L2) cho phép chuyển bài đọc sang MCY trong cùng lô (Q5) và thêm cờ trong danh mục để dòng tác giả hiện "Giảng viên MCY" **chỉ** cho mục chuyển từ giảng viên sang MCY và mục của giảng viên đã xóa/đã dừng (Q3 phương án a); (L3) Edge + client có kiểu. Q7: hai migration riêng, một kế hoạch R3, một vòng duyệt độc lập.

## 2. Tiêu chí xong
- Migration A (L1) và B (L2) là tệp cục bộ, **CHƯA ÁP**, tên giữ chỗ sau `20261211040058`, đầu tệp ghi rõ.
- Diễn tập PGlite mới xanh: đường thuận, mọi vai (Owner, giảng viên, giảng viên khác, học viên, ẩn danh, vai hết hạn), giới hạn trang, gọi lặp, ACL/search_path, chốt trôi (drift) từ chối hàm đã đổi, chuyển bài đọc, cờ cho mục chuyển/xóa/dừng so với mục MCY tự soạn, L1 không lộ gì về giảng viên khác.
- `npm run test:teacher-deletion-rehearsal` (26 bài cũ) vẫn xanh; `test:teacher-deletion`, `test:teacher-deletion-client`, `check:quick`, `test:unit`, `check:ios15` xanh.

## 3. Phạm vi sửa
- `supabase/migrations/` (2 tệp mới), `supabase/functions/_shared/teacherDeletionContract.ts`, `teacherDeletion.ts`, `contentPublication.ts`, `src/backend/teacherDeletionClient.ts`, `tests/` (diễn tập mới + `tests/support/lc3d-chain.cjs`, bài kiểm handler/client/manifest), `package.json` (một script), `scripts/run-suite.mjs` (nếu thêm bài offline), `PLAN.md`, hai kế hoạch LC3d.
- Mức rủi ro cao nhất: R3 theo [review matrix](../../.claude/skills/mcy-change-review/references/review-matrix.md), vì đổi RPC định nghĩa bảo mật, hàm chuyển quyền sở hữu nội dung và danh mục học viên thấy.
- Thiết kế: bảng vẽ LC3d trên canvas MCY, Owner duyệt 12/12 (Q1–Q7). Phần này không có giao diện.
- Hiện trạng: commit `1c0faa5`, không có tệp dở của người khác; hành vi phải giữ: 26 bài diễn tập LC3, khóa (lock) của `mcy_content_transfer_owner`, dòng tác giả của mọi mục khác.

## 4. Cố ý không đụng
- Giao diện Owner (L4) — lát sau, theo bảng vẽ đã duyệt.
- JSON bài đã duyệt và hash của nó; bảng phiên bản bất biến; tuyên bố của Owner cho mỗi phiên bản.
- Chuyển bài đọc từ giảng viên sang **giảng viên khác** vẫn bị từ chối (Q5 chỉ nói sang MCY).
- Không áp staging, không deploy Edge, không gọi connector.

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| RPC mới `mcy_owner_teacher_deletion_content` | chỉ đọc, chỉ service_role | Owner qua Edge `owner-control-plane` | diễn tập ACL + vai |
| `mcy_content_transfer_owner` | thêm `reading_unit` khi sang MCY | lô chuyển 100 mục, khóa giữ nguyên | chốt md5 + diễn tập |
| `mcy_content_snapshot_build` | thêm khóa `byline_mcy_teacher` | danh mục học viên, trang giảng viên | diễn tập + test manifest |
| `contentPublication.ts byline()` | nhãn "Giảng viên MCY" cho mục có cờ | mục MCY tự soạn giữ nhãn biên tập | test manifest |
| client `teacherDeletionClient.ts` | thêm hàm có kiểu | chưa có màn hình gọi | test client; iOS 15 |

Xét: dữ liệu/API/schema (có), danh tính/vai trò (Owner-only), nội dung (dòng tác giả), iOS 15 (client ts chỉ thêm hàm, check:ios15).

## 6. Bảo mật
- `security definer`, `search_path = ''`, Owner kiểm lại bên trong, revoke public/anon/authenticated rồi chỉ grant service_role; không email, không id tài khoản, không dữ liệu học viên; con trỏ trang chỉ nhận item_id của chính giảng viên đó (id lạ và id của người khác trả cùng một lỗi).
- Edge: khóa thừa bị từ chối, mã lỗi ổn định, không lặp lại chi tiết DB.

## 7. Hoàn tác
- Migration A: `drop function` (chỉ đọc, không dữ liệu mới). Migration B: tạo lại thân cũ (đã giữ trong tệp B dưới dạng md5 chốt; thân cũ ở `20261210163215`, `20261130140259`). Edge: khóa mới vắng thì manifest như cũ.

## 8. Các bước
| Bước | Nội dung | Ai làm (agent/mca) | Cỡ |
|---|---|---|---|
| 1 | Kế hoạch này + check:plan | agent | S |
| 2 | Migration A (L1) + diễn tập | agent | M |
| 3 | Migration B (L2) + diễn tập | agent | M |
| 4 | Edge + client + test | agent | M |
| 5 | Chạy cổng R3, cập nhật PLAN.md, báo cáo; duyệt độc lập R3 | agent / người duyệt | S |

## 9. Cách thử
1. Chưa có màn hình: Owner chỉ thử được sau khi áp staging + deploy Edge (cần Owner yêu cầu) và lát giao diện L4.
2. Bây giờ: chạy `npm run test:lc3d-rehearsal` với đường dẫn PGlite.

## 10. Lệnh kiểm
- `npm run check:quick`
- `npm run test:lc3d-rehearsal`, `npm run test:teacher-deletion-rehearsal`, `npm run test:teacher-deletion`, `npm run test:teacher-deletion-client`, `npm run test:unit`, `npm run check:ios15`

## 11. Rủi ro còn lại
- Diễn tập PGlite một kết nối: không chứng minh tranh chấp khóa thật, JWT thật, staging.
- Mục MCY từng chuyển cho giảng viên rồi chuyển về MCY sẽ mang cờ (theo sự kiện chuyển gần nhất) — người duyệt cần xét.

## 12. Cần duyệt
- Áp hai migration lên staging và deploy Edge `owner-control-plane`: cần Owner yêu cầu riêng.
- Duyệt độc lập R3 trước khi gộp.

## Progress
- [x] 1 Kế hoạch (12/12, `check:plan` PASS)
- [x] 2 Migration A `20261211190055` (md5 tệp `08278a775f641db19b3983a7a3f7b8b0`), NOT APPLIED
- [x] 3 Migration B `20261211190157` (md5 tệp `850a0493ea15a0f67c45195b3fc67ffb`), NOT APPLIED; rehearsal `npm run test:lc3d-rehearsal` 9/9
- [x] 4 Edge `teacher_deletion_content_list` + byline "Giảng viên MCY" + client `readDeletionContent` (không giao diện)
- [x] 5 Cổng (12/12): rehearsal LC3d 9/9, LC3 26/26, `test:teacher-deletion` 10/10, `test:teacher-deletion-client` 15/15, `test:content-publication` 16/16, `check:quick`, `test:unit` (58 bước), `check:ios15` tĩnh PASS
- [x] 6 Rà soát R3 độc lập (12/12: OK TO APPLY)
- [x] 7 Áp staging + deploy Edge (12/12, Owner: "Có, áp và deploy"): A remote 20261211190055 (md5 tệp 08278a77… = stored statements), B remote 20261211190157 (md5 850a0493… = stored); thân hàm sau áp transfer 35b50b36…, snapshot 61d8a0f6… (= hằng "already applied"); ACL RPC A {postgres, service_role}, helper không vai nào; số đếm items/events/requests 71/153/0 không đổi; snapshot_build dựng thử 56 mục, 0 mục có cờ true; Edge owner-control-plane v52, teacher-collaboration v16, verify_jwt true, chưa đăng nhập 401. CHƯA: sync_content_snapshot (cần Owner yêu cầu), JWT thật, UI
- [x] 8 Giao diện Owner bước 2 (12/12, nhánh `worktree-agent-ac573264bb4124b8c`, chưa gộp `main`): xem [kế hoạch UI](2026-12-12-lc3d-owner-content-ui.md)
- Rà soát R3 độc lập 12/12: OK TO APPLY, không High; Medium/Low xem plans/backlog/2026-12-12-lc3d-r3-review-findings.md. Đã áp staging 12/12 (xem bước 7).
