<!-- plan-template v1 -->
# Kế hoạch — Bật hiển thị hàng loạt (Owner)

Trạng thái: **Owner duyệt hướng 2/12** ("Tôi duyệt cả 2 hướng"); mã đã làm bước 3–6 trên nhánh `claude/bulk-visibility-teacher-trust` (chưa merge, chưa deploy Edge). Q1–Q4 theo đề xuất (ghi từng mục + dựng bản công khai một lần; chọn khóa kéo theo bài; có chế độ Tắt; không khai báo mới). Bản vẽ chưa chuyển lên canvas chính. Lập trước khi sửa code; đây cũng là phiếu tiếp nhận theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md). Kiểm bằng `npm run check:plan plans/active/2026-12-02-bulk-visibility.md`.

## 1. Mục tiêu
Sau "Duyệt hàng loạt", Owner phải mở từng bài để bật hiển thị cho học viên. Thêm một luồng "Bật hiển thị hàng loạt" trong Content Hub: chọn nhiều mục đã duyệt, bật một lần, biết chính xác mục nào đã lên app và mục nào chưa (kèm lý do). Nguồn: Owner 2/12 ("thiết kế và bổ sung thêm luồng bật hiển thị hàng loạt").

Điều đã đọc từ mã (không đoán):
- Bật hiển thị là RPC `mcy_content_set_visibility` cho từng phiên bản, chỉ Owner, chỉ khi phiên bản đã gửi và **đã duyệt**; bật một bản tắt các bản khác của cùng mục; ghi sự kiện, tối đa 200 sự kiện hiển thị mỗi 24 giờ cho cả tài khoản.
- Mỗi lần gọi Edge `set_visibility` dựng lại bản công khai (`publishSnapshot`). Bật 50 mục một cách ngây thơ = 50 lần dựng và 50 lần ghi bản công khai.
- "Lên app" (`on_app`) không chỉ là bật: **bài video chỉ tới app khi đang bật và nằm trong một khóa đang bật; khóa chỉ tới app khi có ít nhất một bài đang bật** (`20261128043923_teacher_content_tracking.sql`). Nên bật bài lẻ không kèm khóa là kiểu "bật rồi mà vẫn không thấy" mà Owner đang gặp.

## 2. Tiêu chí xong
- Nút "Bật hiển thị hàng loạt" cạnh "Duyệt hàng loạt" trong Content Hub; hai chế độ loại trừ nhau và với "Chọn nhiều bài".
- Danh sách chỉ gồm phiên bản mới nhất đã duyệt mà chưa có hiệu lực (kể cả "đã bật nhưng có lần duyệt mới hơn"); nhóm theo khóa; mỗi dòng ghi trước điều sẽ xảy ra: "Sẽ lên app" hoặc "Chưa lên app vì …".
- Chọn một khóa có thể kéo theo các bài đã duyệt của khóa đó (Owner thấy và bỏ được); chọn bài lẻ chưa thuộc khóa nào đang bật thì có cảnh báo.
- Xác nhận một lần bằng gõ lại số lượng (giống duyệt hàng loạt). Không cần khai báo mới: khai báo của Owner đã nằm ở từng bản duyệt.
- Ghi tuần tự từng mục (bài trước, khóa sau); dừng ở mục đầu tiên không được máy chủ xác nhận, không tự thử lại; bản công khai chỉ dựng **một lần** cuối lô (kể cả khi dừng giữa chừng, cho các mục đã ghi).
- Kết quả: "Đã bật x/y; lên app a; chưa lên app b (lý do)"; nếu dựng bản công khai lỗi thì nói thẳng và có nút thử lại bằng `sync_content_snapshot` sẵn có.
- Chế độ "Tắt" cùng khung để rút lại cả lô (tắt không đòi duyệt).
- Giới hạn 200/24 giờ báo trước và báo rõ "không phải lỗi, tính lại sau 24 giờ" (dùng lại mẫu `ReviewLimitNotice`).
- Test: logic thuần (chọn, nhóm, dự báo lên app, tóm tắt) bằng Node; handler Edge (`deferSnapshot`); Playwright (chọn, xác nhận, dừng giữa chừng, tắt cả lô, giới hạn).

## 3. Phạm vi sửa
- `src/staff/BulkVisibilityPanel.tsx` (mới) và `src/staff/bulkVisibility.ts` (logic thuần, không import); nối vào `ContentHubPanel.tsx` (nút chế độ); CSS trong `src/staff/owner.css`.
- `supabase/functions/_shared/contentWorkspace.ts`: cho `set_visibility` thêm khóa tùy chọn `deferSnapshot` (boolean). Khi `true`, không dựng bản công khai trong lệnh này; app gọi `sync_content_snapshot` một lần cuối. Không migration, không RPC mới.
- Tests: `tests/bulk-visibility.test.mjs` (thêm vào `scripts/run-suite.mjs`, danh sách `unit`), `tests/content-workspace-handler.test.mjs`, `tests/content-bulk-visibility.spec.ts`.
- Mức rủi ro cao nhất: **R2** theo [review matrix](../../.claude/skills/mcy-change-review/references/review-matrix.md): đổi cách ghi trạng thái hiển thị và hợp đồng Edge, nhưng dùng RPC đã có, không bảng/quyền mới, chỉ Owner. Nếu Owner chọn phương án B (RPC lô trong cơ sở dữ liệu, mục 12) thì nâng **R3**.
- Thiết kế (cổng [mcy-design-gate](../../.claude/skills/mcy-design-gate/SKILL.md)): [mock V1–V4](2026-12-02-bulk-visibility-and-teacher-trust-mock.html) **chờ Owner duyệt**. Canvas chính của MCY: sau khi Owner duyệt, tôi chuyển các bảng V1–V4 lên canvas theo đúng bố cục (tiền lệ: [expert-switch-mock](expert-switch-mock.html) duyệt 30/11).
- Hiện trạng: nhánh `claude/bulk-visibility-teacher-trust` cắt từ `main` `07e4975`, không có tệp dở của người khác. Hành vi phải giữ: bật/tắt từng bài ở chi tiết, lọc "Cần Owner xử lý", "Duyệt hàng loạt", "Chọn nhiều bài" (mời góp ý), giới hạn hiển thị 200/24 giờ, nhật ký từng mục.

## 4. Cố ý không đụng
- `mcy_content_set_visibility` và các điều kiện của nó (đã duyệt, mới nhất, một bản hiển thị mỗi mục): không nới.
- Quy tắc "duyệt không làm nội dung hiện lên": giữ; luồng mới là bước riêng, Owner tự bấm.
- Cấu hình hiển thị (`DisplayConfigPanel`, Editor's choice): bật hiển thị không tự đưa vào lựa chọn của biên tập.
- Công tắc "chuyên gia đã thẩm định" của khóa: không bật kèm.
- Duyệt hàng loạt: không đổi khai báo hay giới hạn 50/24 giờ.

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| Content Hub, thanh chế độ | Thêm nút chế độ thứ ba | Owner; các chế độ cũ phải loại trừ nhau đúng | Playwright: bật chế độ này tắt hai chế độ kia |
| Edge `owner-control-plane` `set_visibility` | Thêm khóa tùy chọn `deferSnapshot` | Màn chi tiết bật/tắt từng bài vẫn dựng bản công khai như cũ | Test handler: không có khóa mới thì hành vi cũ; khóa lạ khác vẫn bị từ chối |
| Bản công khai (`content-published`) | Dựng 1 lần cho cả lô thay vì n lần | Học viên đọc manifest | Test: sau lô, manifest khớp trạng thái cơ sở dữ liệu; lỗi dựng báo `snapshotSynced:false` |
| Giới hạn 200 sự kiện/24 giờ | Lô lớn dùng nhanh hạn mức | Cấu hình hiển thị và bật/tắt từng bài cùng chung hạn mức | Hiện số còn lại ước tính trước khi xác nhận; máy chủ vẫn là nơi quyết định |
| Theo dõi `read_tracking` | Đọc lại sau lô để biết "lên app" thật | Nhãn "Cần Owner xử lý" | Kết quả lấy từ máy chủ, không tự suy ra |
| App học viên | Nhiều bài/khóa hiện cùng lúc | Mọi học viên | Chỉ nội dung đã duyệt; không đổi mã app học viên |
| iOS 15 | Không đụng mã học viên | — | Màn Owner chỉ chạy trên máy tính; vẫn chạy `check:ios15` vì chung build |

## 6. Bảo mật
- Chỉ Owner: Edge và RPC đều kiểm lại vai (`owner_access_required`); giao diện chỉ là lớp trình bày.
- Đầu vào không tin cậy: `itemId` theo mẫu `^[a-z0-9_-]{1,80}$`, `seq` số nguyên dương, `visible` boolean, `deferSnapshot` boolean — Edge đã có kiểm; thêm `deferSnapshot` vào danh sách khóa cho phép, khóa lạ vẫn bị từ chối.
- Mỗi mục vẫn có một dòng nhật ký riêng mang tên Owner; không có đường "bật không nhật ký".
- Không thao tác ra ngoài, không thư viện mới, không dữ liệu cá nhân.
- Kết quả không chắc (`content_result_uncertain`, 503) dừng cả lô và yêu cầu tải lại để đối chiếu; không tự thử lại.

## 7. Hoàn tác
- Chế độ "Tắt" trong cùng khung rút lại từng mục hoặc cả lô; tắt một bài không xóa bản duyệt.
- Mã: revert commit merge; không migration nên không có gì phải lùi ở cơ sở dữ liệu. Nếu `deferSnapshot` gây lỗi: xóa khóa khỏi lời gọi và quay về gọi từng lần (chậm hơn, đúng hơn).
- Giới hạn: bản công khai đã dựng và học viên đã tải thì bản cũ còn trong bộ nhớ đệm của máy họ tới lần mở sau.

## 8. Các bước
| Bước | Nội dung | Ai làm (agent/mca) | Cỡ |
|---|---|---|---|
| 1 | Bản vẽ V1–V4 (mock) | agent | S |
| 2 | Owner duyệt bản vẽ và trả lời mục 12 | Owner | S |
| 3 | `bulkVisibility.ts` (logic thuần) + test Node | agent | S |
| 4 | Edge `deferSnapshot` + test handler | agent | S |
| 5 | `BulkVisibilityPanel.tsx`, nối Content Hub, CSS | agent | M |
| 6 | Playwright, cổng R2, QC độc lập | agent + người kiểm | M |
| 7 | Deploy Edge lên staging (chỉ khi Owner yêu cầu trong task) | agent khi Owner yêu cầu | S |

## 9. Cách thử
1. Mở Content Hub, bấm "Bật hiển thị hàng loạt".
2. Thấy danh sách nhóm theo khóa, mỗi dòng ghi "Sẽ lên app" hoặc lý do chưa.
3. Chọn một khóa (kéo theo bài đã duyệt), xác nhận bằng gõ số lượng; xem kết quả và mở app trên Preview ở lần mở sau.
4. Thử chế độ "Tắt" với một mục.

## 10. Lệnh kiểm
- `npm run check:quick`, `npm run test:unit`, `npm run check:ios15`
- `node --test tests/bulk-visibility.test.mjs tests/content-workspace-handler.test.mjs`
- `MCY_PLAYWRIGHT_CHANNEL=msedge npx playwright test tests/content-bulk-visibility.spec.ts tests/content-hub.spec.ts --timeout=90000`
- Trên staging (chỉ khi Owner yêu cầu): bật thử một lô nhỏ, đọc lại `read_tracking` và manifest. CHƯA CHẠY cho tới khi có yêu cầu.

## 11. Rủi ro còn lại
- Dự báo "Sẽ lên app" phụ thuộc danh sách bài của khóa; cần kiểm danh sách hiện trả đủ `lessonIds` hay phải đọc từng khóa (ảnh hưởng số lần gọi). Nếu không đủ, bước 3 sẽ đo trước khi chốt giao diện.
- Ghi tuần tự hàng trăm lần có thể lâu và dễ ngắt giữa chừng: thiết kế dừng sạch, nhưng chưa đo trên staging.
- Hạn mức 200 chung với cấu hình: lô lớn có thể chặn Owner đổi cấu hình trong ngày.

## 12. Cần duyệt
- Owner duyệt bản vẽ V1–V4 và chữ ★ (bản nháp).
- Q1: ghi từng mục từ giao diện + dựng bản công khai một lần (đề xuất, R2) hay RPC lô trong cơ sở dữ liệu (nguyên tử, R3, cần migration).
- Q2: chọn khóa thì tự thêm các bài đã duyệt của khóa (đề xuất: có, Owner bỏ được).
- Q3: gộp chế độ "Tắt hàng loạt" vào cùng khung (đề xuất: có).
- Q4: không đòi khai báo mới khi bật (đề xuất: không, vì mỗi bản duyệt đã có khai báo của Owner).
- Deploy Edge lên staging và push `origin/main`: chỉ khi Owner yêu cầu trong task.

## Progress
- [x] 1 Bản vẽ: mock V1–V4 (2/12)
- [x] 2 Owner duyệt hướng (2/12, chat; chưa duyệt riêng từng chữ ★)
- [x] 3 Logic thuần + test (`bulkVisibility.ts`, 10 test Node PASS)
- [x] 4 Edge `deferSnapshot` + test handler (22/22 PASS); chưa deploy
- [x] 5 Giao diện `BulkVisibilityPanel`, nối Content Hub, CSS, thông báo giới hạn riêng
- [x] 6 Playwright 8 ca PASS (+ bulk-review, content-hub không hỏng: tổng 22/22); check:quick, test:unit, check:ios15 PASS; chưa QC độc lập, chưa thử trên Preview thật
- [ ] 7 Staging: deploy Edge `owner-control-plane` và bật thử lô nhỏ — chỉ khi Owner yêu cầu trong task (CHƯA CHẠY)
