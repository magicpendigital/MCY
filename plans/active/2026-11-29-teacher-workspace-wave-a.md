<!-- plan-template v1 -->
# Kế hoạch — Workspace giảng viên v2, đợt A "Dễ dùng ngay"

Trạng thái: Owner duyệt bản vẽ 29/11 ("Duyệt, làm mã"); mã bước 1–8 xong và đã lên `origin/main` (`6e62cc4`, 29/11); còn bước 9 (GV1 thử). Menu thu gọn dưới 1024 px làm 2 test hẹp đỏ trên CI; đã sửa phía test 30/11. Lập **trước khi sửa code**; đây cũng là phiếu tiếp nhận (intake) theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md). Kiểm bằng `npm run check:plan plans/active/2026-11-29-teacher-workspace-wave-a.md`. Khi xong, cập nhật `PLAN.md`.

## 1. Mục tiêu
Giảng viên yoga (không rành máy tính, hay dùng máy tính bảng) tự tạo được bài video và khóa video mà không cần hỏi. Nguồn: góp ý 1, 3, 5 của Owner ngày 29/11 và quyết định 29/11 ([đề xuất v2 §6](../backlog/teacher-workspace-v2-2026-11-29.md)): làm đợt A trước, **bản vẽ để Owner duyệt trước khi làm mã**, thời lượng lấy bằng cách A (trình phát YouTube), hướng dẫn là bài viết có ảnh.

## 2. Tiêu chí xong
- Owner duyệt bản vẽ (Artifact) trước khi có dòng mã nào của đợt A.
- Trang đầu "Việc của tôi" cho giảng viên: 3 việc bắt đầu, việc đang chờ mình, lối vào lớn tới Bài video, Khóa học, Hướng dẫn.
- "Tạo bài video" là trang riêng 4 bước (Dán link → Nội dung → Xem như học viên → Gửi), tự lưu nháp ở máy mỗi bước.
- Dán link YouTube (mọi dạng, kể cả `/shorts/`, `youtu.be`, `m.youtube.com`) thì tự tách mã; link Shorts tự đặt khung dọc; thời lượng tự điền khi trình phát trả số, nếu không thì hiện lời nhắc bấm phát và ô vẫn sửa tay được.
- Form khóa video: ô tìm, lọc theo trạng thái/vùng, "Chọn tất cả (n)" theo danh sách đang lọc, "Bỏ chọn tất cả", "Chỉ bài đã được duyệt", thẻ chạm lớn, kéo thả đổi thứ tự và vẫn có nút Lên/Xuống.
- Bố cục một cột ở bề ngang ≤ 1024 px; mọi vùng chạm ≥ 44 px; nút "?" cạnh ô khó mở một câu giải thích kèm ví dụ.
- Trang "Hướng dẫn" bản 1: bài viết có ảnh cho tạo bài video, tạo khóa, đọc trạng thái, sửa khi Owner yêu cầu.
- Không đổi dữ liệu máy chủ: không migration, không Edge, cùng hợp đồng `owner-control-plane` hiện có.
- `npm run check:quick`, `npm run test:unit`, `npm run check:ios15` xanh; spec Playwright mới cho wizard và form khóa xanh.

## 3. Phạm vi sửa
- `src/staff/` (TeacherContentPanel.tsx, teacher.tsx và tệp con mới cho wizard, home, hướng dẫn), `staff.html` nếu cần; CSS của staff; `tests/` (spec mới, unit cho bộ tách link YouTube); ảnh hướng dẫn trong `public/staff-guide/` (ảnh chụp từ fixture, không dữ liệu thật).
- Bản vẽ: Artifact (ngoài repo), không phải mã.
- Mức rủi ro cao nhất: R2 theo [review matrix](../../.claude/skills/mcy-change-review/references/review-matrix.md), vì đổi giao diện và luồng của vùng staff và nạp thêm script YouTube IFrame API; không đổi dữ liệu, quyền hay app học viên.
- Hiện trạng: commit `539a14f` trên main; tệp đang dở của người khác: không (worktree sạch); hành vi phải giữ: lưu bài/khóa qua cùng action Edge, trạng thái duyệt, chia sẻ góp ý (W1/W2), trang Owner.

## 4. Cố ý không đụng
- App học viên, runtime bảo vệ, `supabase/` (không migration, không Edge): đợt A chỉ là giao diện.
- Cách B lấy thời lượng (YouTube Data API): chờ Owner đăng ký với Google.
- Hồ sơ giảng viên, chứng chỉ, nhãn xác minh (đợt B); đề xuất sửa và cộng tác (đợt C); lớp nhóm và PT (đợt D). Bản vẽ chỉ có thể nhắc chỗ của chúng là "sắp có".
- Video hướng dẫn: chỉ làm nếu phản hồi cho thấy bài viết chưa đủ (quyết định 6).

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| `staff.html` → teacher workspace | Trang đầu mới, wizard bài video, form khóa mới, trang Hướng dẫn | Giảng viên; các action Edge hiện có | Spec Playwright với phiên giả, unit cho bộ tách link |
| YouTube IFrame API (`youtube.com/iframe_api`) | Script bên ngoài mới, chỉ trong staff | Giảng viên khi xem thử | Đã có iframe youtube-nocookie; kiểm CSP/Vercel headers; không nạp trong app học viên |
| Bản nháp tự lưu | `localStorage` theo tài khoản, gói qua `src/compat` nếu cần | Một máy, một người | Không gửi máy chủ cho tới khi bấm Lưu/Gửi; xóa khi đăng xuất |
| Trang Owner | Không đổi | Owner | Spec Owner hiện có vẫn chạy |
| iOS 15 (INC-001) | CSS/TS mới trong staff bundle | Giảng viên dùng iPad cũ | `npm run check:ios15`; không `:has()`, `dvh` thiếu dự phòng, `.at()` |
| Trợ năng | Kéo thả | Người dùng bàn phím/trình đọc màn hình | Giữ nút Lên/Xuống; nhãn `aria` |

## 6. Bảo mật
- Không bí mật mới, không khóa API. Link YouTube là đầu vào không tin cậy: chỉ nhận mã 11 ký tự `[A-Za-z0-9_-]`, dựng URL nhúng từ mã, không chèn HTML.
- Bản nháp ở máy không chứa email hay dữ liệu học viên.
- Không có thao tác ra ngoài trong đợt A ngoài việc trình duyệt tải trình phát YouTube.

## 7. Hoàn tác
- Mã đợt A nằm trong `src/staff/`; quay về bằng revert commit merge. Không có dữ liệu máy chủ phải dọn.

## 8. Các bước
| Bước | Nội dung | Ai làm (agent/mca) | Cỡ |
|---|---|---|---|
| 1 | Bản vẽ đợt A (Artifact): Việc của tôi, wizard 4 bước, form khóa, máy tính bảng, "?", Hướng dẫn | agent | M |
| 2 | Owner duyệt bản vẽ, ghi chỉnh sửa | Owner | S |
| 3 | Bộ tách link YouTube + unit test; hook lấy thời lượng (IFrame API, chờ có số, dự phòng nhập tay) | agent | S |
| 4 | Trang "Việc của tôi" và điều hướng trang riêng | agent | M |
| 5 | Wizard bài video 4 bước, tự lưu nháp | agent | M |
| 6 | Form khóa: tìm, lọc, chọn tất cả, kéo thả | agent | M |
| 7 | "?" tại ô và trang Hướng dẫn bản 1 (bài viết có ảnh, Owner duyệt chữ) | agent | M |
| 8 | Bố cục máy tính bảng, vùng chạm, kiểm iOS 15, spec Playwright | agent | M |
| 9 | GV1 thử 5 việc mẫu trên máy tính bảng (trước và sau) | Owner + GV1 | S |

## 9. Cách thử
1. Mở bản vẽ, bấm qua từng màn: Việc của tôi → Tạo bài video → Khóa học → Hướng dẫn; xem bản máy tính bảng.
2. Sau khi có mã: trên Preview, đăng nhập giảng viên, dán một link YouTube Shorts và một link thường, xem thời lượng và khung tự điền.
3. Tạo khóa, gõ tìm, bấm "Chọn tất cả", kéo một bài lên đầu, lưu.

## 10. Lệnh kiểm
- `npm run check:quick`
- `npm run test:unit` (bộ tách link YouTube)
- `npm run check:ios15`
- `MCY_PLAYWRIGHT_CHANNEL=msedge npx playwright test tests/teacher-workspace-wave-a.spec.ts --timeout=90000`
- Thử thật trên máy tính bảng và iPhone iOS 15: CHƯA CHẠY cho tới khi có người thử.

## 11. Rủi ro còn lại
- `getDuration()` có thể trả 0 khi video chỉ mới chuẩn bị (chưa phát); cần thử với video thật, có dự phòng nhập tay.
- Video đặt "không cho nhúng" thì xem thử không được; cần câu báo rõ.
- Kéo thả trên màn cảm ứng iPad iOS 15 chưa thử trên máy thật.

## 12. Cần duyệt
- Owner duyệt bản vẽ đợt A trước khi làm mã.
- Owner duyệt câu chữ các bài Hướng dẫn và câu giải thích "?".
- Push lên `origin/main` (Preview) chỉ khi Owner yêu cầu.

## Progress
- [x] 1 Bản vẽ: [canvas, trang "Workspace v2 · đợt A"](https://claude.ai/artifact/Uxw44YQsBvUdCFffPfPcHg#page-workspace-v2), bảng A1–A4 (29/11)
- [x] 2 Owner duyệt bản vẽ 29/11; thêm: "Bắt đầu" cho mọi GV mới, hiện 2 thẻ "sắp có" ở form khóa; commit, merge, push
- [x] 3 Bộ tách link và thời lượng (postMessage với trình phát youtube-nocookie, không nạp script IFrame API)
- [x] 4 Việc của tôi (29/11)
- [x] 5 Wizard bài video (29/11)
- [x] 6 Form khóa (29/11)
- [x] 7 "?" và Hướng dẫn (29/11)
- [x] 8 Máy tính bảng, iOS 15 (kiểm tĩnh), spec (29/11; trang GV nay nạp phông Source Serif có dấu tiếng Việt; khi wizard mở, danh sách ẩn để form rộng)
- [ ] 9 GV1 thử
