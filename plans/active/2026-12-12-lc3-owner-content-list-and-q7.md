<!-- plan-template v1 -->
# Kế hoạch — LC3d: Owner xem nội dung của giảng viên trước khi chuyển, và tên "Giảng viên MCY" (Q7)

Trạng thái: chờ duyệt (bản vẽ đã lên canvas 12/12, chờ Owner duyệt; phần backend cần kế hoạch R3 riêng). Lập **trước khi sửa code**; đây cũng là phiếu tiếp nhận (intake) theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md). Kiểm bằng `npm run check:plan plans/active/2026-12-12-lc3-owner-content-list-and-q7.md`. Khi xong, cập nhật `PLAN.md`.

## 1. Mục tiêu
Owner trả lời ngày 12/12: (A) "Owner cần xem nội dung danh sách khóa học và nội dung từng bài (của giảng viên) trước khi quyết định chuyển giao"; (B) Q7 "Có": bài video/khóa chuyển sang MCY và bài của giảng viên đã xóa hiện dòng tên "Giảng viên MCY" cho học viên. Hôm nay bước 2 của màn một yêu cầu xóa (LC3c, `src/staff/TeacherDeletionQueuePanel.tsx`) chỉ có số đếm và câu `contentNoList`; không có danh sách, không có nút chuyển. Việc này: điều tra backend (xong), vẽ bước 2 mới và màn học viên (xong, chờ duyệt), rồi chia việc mã thành các lát có mức rủi ro riêng.

## 2. Tiêu chí xong
- Owner duyệt (hoặc yêu cầu sửa) ba bảng LC3d và trả lời các câu ở mục 12.
- Có kế hoạch R3 riêng cho phần backend (hàm đọc danh sách, cờ tên trong danh mục, có thể cả bài đọc), qua rà soát độc lập, trước khi viết migration.
- Sau khi duyệt và áp: Owner mở một yêu cầu xóa, thấy từng khóa/bài, bấm xem trước, chuyển sang MCY hoặc giảng viên khác, ẩn; học viên thấy "Giảng viên MCY" trên bài đã chuyển.
- `npm run check:plan` và `npm run check:quick` xanh cho thay đổi tài liệu này.

## 3. Phạm vi sửa
- Đợt này (R0): canvas MCY (thêm `project/LC3d-Owner-noi-dung-giang-vien.dc.html`, `project/LC3d-Hoc-vien-ten-giang-vien-MCY.dc.html`, `project/LC3d-Danh-gia.dc.html`, một ghi chú tiêu đề `lc3d-title` trong `project/canvas.json`, trang "Khóa trực tuyến"); tệp kế hoạch này; một cụm chữ trong `PLAN.md`.
- Đợt mã sau duyệt, chia lát:
  - **L1 SQL (R3, vùng Backend):** migration mới `supabase/migrations/<ts>_lc3_owner_teacher_content_list.sql`: hàm `public.mcy_owner_teacher_deletion_content(p_actor, p_request_id, p_cursor, p_limit)` security definer, `search_path` rỗng, EXECUTE chỉ `service_role`, Owner kiểm lại bên trong, đọc theo mã yêu cầu (không nhận mã giảng viên tùy ý), trả item_id, kind, tiêu đề/phiên bản mới nhất, trạng thái duyệt, approved_seq, đang hiện/hiệu lực, khóa → lessonIds, mục đã chuyển đi kể từ lúc gửi yêu cầu (từ sự kiện `transfer`), phân trang 20. Tùy câu Q5: mở rộng `mcy_content_transfer_owner` nhận `reading_unit` (vá tại chỗ có drift guard md5).
  - **L2 SQL (R3):** migration thứ hai vá `private.mcy_content_snapshot_build()` (drift guard): thêm cờ cho mục `author_kind='mcy'` có sự kiện chuyển từ giảng viên (hoặc cột cờ trên `mcy_content_items` ghi lúc chuyển). Không đổi khóa băm nội dung.
  - **L3 Edge (R3 vì là hành động Owner):** `supabase/functions/_shared/teacherDeletion.ts` + `teacherDeletionContract.ts` (hành động đọc mới, kiểm hợp đồng, lỗi), `supabase/functions/_shared/contentPublication.ts` (`byline()`/`buildManifest`: "Giảng viên MCY" cho mục có cờ và cho mục giảng viên không còn tên công khai). Test handler trong `npm test`.
  - **L4 UI (R1, vùng Staff):** `src/staff/TeacherDeletionQueuePanel.tsx`, `src/staff/teacherDeletionStaff.ts` (chữ nháp), `src/backend/teacherDeletionClient.ts` (đọc danh sách, chuyển theo lô 100, ẩn qua `set_visibility`), tách khối "Xem như học viên thấy" khỏi `src/staff/ContentHubPanel.tsx` thành thành phần dùng chung; spec Playwright fixture.
- Mức rủi ro cao nhất: R3 theo [review matrix](../../.claude/skills/mcy-change-review/references/review-matrix.md), vì có RPC mới trong `private`/quyền Owner và sửa hàm dựng danh mục học viên (dữ liệu công khai). Đợt vẽ này là R0.
- Thiết kế (cổng [mcy-design-gate](../../.claude/skills/mcy-design-gate/SKILL.md)): đã vẽ, chờ Owner duyệt: [Owner bước 2](https://claude.ai/artifact/Uxw44YQsBvUdCFffPfPcHg#artboard-LC3d-Owner-noi-dung-giang-vien), [học viên](https://claude.ai/artifact/Uxw44YQsBvUdCFffPfPcHg#artboard-LC3d-Hoc-vien-ten-giang-vien-MCY), [đánh giá](https://claude.ai/artifact/Uxw44YQsBvUdCFffPfPcHg#artboard-LC3d-Danh-gia) (canvas phiên bản 1797011785-5d9b).
- Hiện trạng: commit a878f89 (merge LC3c), tệp đang dở của người khác: không; hành vi đang chạy phải giữ: hàng đợi và 4 bước LC3c, execute tự ẩn mọi bài còn lại, nhãn "Lựa chọn của biên tập · MCY biên soạn" cho bài MCY tự soạn.

## 4. Cố ý không đụng
- `src/`, `supabase/`: chưa viết mã khi Owner chưa duyệt bản vẽ và chưa có kế hoạch R3 backend.
- Bảng LC3/LC3b cũ trên canvas: giữ nguyên.
- Chữ đã chốt (`TEACHER_COPY.keptContent`, nhãn "Lựa chọn của biên tập · MCY biên soạn"): không đổi; Q3 hỏi Owner trước.
- `mcy_content_list` / `mcy_content_tracking`: không mở rộng cho việc này (dùng chung nhiều màn, giới hạn 300; hàm mới riêng an toàn hơn).

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| Canvas MCY (công khai) | +3 bảng, +1 ghi chú | Owner, agent; mọi bảng cũ | Đăng patch chỉ 4 tệp trên phiên bản 1797009195-2c17 → 1797011785-5d9b; index 105 bảng |
| Bước 2 màn yêu cầu xóa (sau duyệt) | Danh sách, xem trước, chuyển, ẩn | Owner; bước 1/3/4 giữ nguyên | Spec fixture LC3c hiện có phải còn xanh |
| `mcy_content_transfer_owner` | Không đổi (trừ Q5) | Đã áp staging 10/12 | Dùng như đang có |
| Danh mục học viên (`mcy_content_snapshot_build`, `contentPublication.ts`) | Cờ + dòng tên mới | Mọi học viên; trang giảng viên công khai | Rehearsal PGlite + test buildManifest; dòng tên chỉ hiện khi bật hiện tên |
| App học viên | Không đổi mã | Hiện chuỗi tên máy chủ gửi (`src/courses/contentSnapshot.ts`) | Đã đọc mã: byline là chuỗi ≤120 ký tự |

Xét: giao diện/điều hướng/ngôn ngữ/trợ năng (màn Owner, chữ nháp), lưu trữ/dữ liệu/API/schema (2 migration, 1 hành động Edge), danh tính/vai trò/đồng ý (chỉ Owner), nội dung/media/AI (đổi dòng tên học viên thấy), web/native/runtime bảo vệ (không), build/cấu hình (không), iOS 15 (màn staff theo cổng; app học viên không đổi), quy trình (không).

## 6. Bảo mật
- Hàm mới: Owner kiểm lại trong hàm, đọc theo mã yêu cầu, chỉ siêu dữ liệu do giảng viên soạn; không email, không mã tài khoản ra client, không dữ liệu học viên; ma trận âm: anon, học viên, giảng viên (kể cả chính giảng viên bị xóa), Owner; quyền thật (kể cả `TRUNCATE`, `PUBLIC`).
- Chuyển vẫn qua hàm đã rà soát R3, giới hạn 100/24 giờ, tất cả hoặc không.
- Canvas công khai: tên, bài, mã đều giả.

## 7. Hoàn tác
- Canvas: đăng lại từ phiên bản 1797009195-2c17 hoặc xóa ba tệp LC3d và ghi chú `lc3d-title`; repo: revert commit.
- Mã sau này: công tắc `MCY_LIVE_TEACHER_DELETION_ENABLED` tắt cả danh sách; bỏ cờ tên trong Edge đưa dòng tên về như cũ mà không cần gỡ migration.

## 8. Các bước
| Bước | Nội dung | Ai làm (agent/mca) | Cỡ |
|---|---|---|---|
| 1 | Điều tra backend: đã có / còn thiếu | agent | S |
| 2 | Vẽ ba bảng LC3d, đăng canvas | agent | M |
| 3 | Owner duyệt bảng, trả lời mục 12 | Owner | S |
| 4 | Kế hoạch R3 backend (L1+L2+L3), rehearsal PGlite, rà soát độc lập | agent | L |
| 5 | Owner yêu cầu áp migration + deploy Edge lên staging | Owner | S |
| 6 | L4 giao diện Owner theo bảng đã duyệt, spec fixture | agent | M |
| 7 | Owner thử trên staging | Owner | S |

## 9. Cách thử
1. Mở canvas, trang "Khóa trực tuyến", kéo xuống dưới cùng, dải "LC3d · Owner xem nội dung của giảng viên…" (hoặc mở thẳng ba liên kết ở mục 3).
2. Viền nâu nét đứt = phần cần backend R3 chưa có.
3. Trả lời các câu ở mục 12.

## 10. Lệnh kiểm
- `npm run check:quick`
- `npm run check:plan plans/active/2026-12-12-lc3-owner-content-list-and-q7.md`
- Đợt này R0: không cần test:unit, check:ios15, test:runtime vì không đổi mã. Đợt mã: rehearsal PGlite, `npm test`, `npm run check:ios15`, spec Playwright LC3 + content-display.

## 11. Rủi ro còn lại
- Phải chuyển trước khi duyệt xóa: sau execute `author_id` là NULL, không còn tìm được bài theo giảng viên.
- 14 bài đọc đã chuyển cho giảng viên đầu tiên (29/11) không chuyển về MCY được bằng hàm hiện tại (chỉ ẩn) nếu giảng viên đó xin xóa.
- Điểm pháp lý ⚑ (chuyển nội dung đã duyệt sang tên khác) vẫn mở; bản vẽ không phải ý kiến pháp lý.
- Chưa xem bảng trong trình duyệt đã đăng nhập; chỉ kiểm bằng đọc mã nguồn.

## 12. Cần duyệt
- Duyệt ba bảng LC3d (hoặc yêu cầu sửa) và chữ nháp.
- Q1. Còn bài đang hiện chưa quyết có chặn "Duyệt và xóa"? Khuyên: không chặn, chỉ nhắc số bài sẽ bị ẩn.
- Q2. Chọn khóa thì tự chọn các bài trong khóa? Khuyên: có, bỏ chọn từng bài được.
- Q3. "Giảng viên MCY" áp cho (a) chỉ bài chuyển từ giảng viên + bài của giảng viên đã xóa/ngừng (cần R3) hay (b) mọi bài MCY (chỉ Edge, nhưng thay nhãn đã chốt)? Khuyên: (a).
- Q4. Bài của giảng viên đã ngừng (chưa xóa) cũng hiện "Giảng viên MCY"? Khuyên: có.
- Q5. Mở rộng hàm chuyển về MCY cho bài đọc (R3, cùng đợt)? Khuyên: có.
- Q6. Hiện mục "Đã chuyển đi" kể từ lúc gửi yêu cầu? Khuyên: có.
- Q7. Hai migration riêng, một kế hoạch R3, một lượt rà soát độc lập? Khuyên: có.
- Thao tác ra ngoài cần Owner yêu cầu riêng: áp migration lên staging, deploy Edge `owner-control-plane`, push `main`. Không có thao tác ra ngoài trong đợt vẽ này.

## Progress
- [x] 1 Điều tra backend (12/12)
- [x] 2 Vẽ và đăng ba bảng LC3d (canvas 1797011785-5d9b)
- [x] 3 Owner duyệt bảng LC3d và trả lời mục 12 (12/12/2026, trong chat: "Theo khuyến nghị" cho Q1–Q7): Q1 không chặn nút duyệt, chỉ nhắc "còn N bài sẽ bị ẩn"; Q2 chọn khóa tự chọn bài, bỏ chọn từng bài được; Q3 (a) chỉ bài chuyển từ giảng viên và bài của giảng viên đã xóa/ngừng; Q4 giảng viên ngừng hoạt động cũng hiện "Giảng viên MCY"; Q5 mở rộng hàm chuyển về MCY cho bài đọc cùng đợt R3; Q6 hiện mục "Đã chuyển đi"; Q7 hai migration riêng, chung một kế hoạch R3 và một lượt rà soát độc lập
- [x] 4 Kế hoạch R3 backend ([2026-12-12-lc3d-backend-r3](../done/2026-12-12-lc3d-backend-r3.md)); mã backend + rehearsal xong trên nhánh 12/12, chờ rà soát R3 độc lập
- [x] 5 Áp staging + deploy Edge 12/12 (Owner yêu cầu; xem kế hoạch R3 bước 7); sync_content_snapshot chưa chạy
- [ ] 6 Mã giao diện Owner
- [ ] 7 Owner thử trên staging
