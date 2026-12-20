# Kế hoạch trong `plans/active/` có thể đóng (rà soát 19/12/2026)

Nguồn: bước A5 của [kế hoạch hoàn thiện tới M1](../active/2026-12-19-completion-plan-m1.md). **ĐÃ XONG 20/12/2026:** Owner xác nhận "theo đề xuất" (chat) và 12 tệp ở bảng 1 đã chuyển sang `plans/done/` (liên kết đã sửa); bảng 2 (giữ) và bảng 3 (đỗ M3) không đổi, `early-access-ui-e3` vẫn mở. Phần dưới giữ làm lịch sử rà soát. Đây từng là **danh sách đề xuất**: chưa chuyển tệp nào sang `plans/done/`. Owner trả lời từng dòng ở bảng 1 (đóng hay giữ); Claude chỉ chuyển những tệp Owner xác nhận. Không tính 5 kế hoạch đang sống (master-roadmap, backend-b1-cutover, anonymous-measurement-p1-1, live-classes-to-end-users, completion-plan-m1). Cách phân loại dựa vào các ô `- [ ]` / `- [x]` trong mục Progress của từng tệp và dòng "Trạng thái" ở đầu tệp; số liệu đếm bằng script, bằng chứng một dòng ở cột cuối.

## 1. ĐÓNG ĐƯỢC (không còn ô chưa tick)
Lưu ý: có 12 tệp, khớp ước tính của kế hoạch 19/12. Cột "Cần lưu ý" nêu điều Owner nên biết trước khi gật.

| Kế hoạch | Bằng chứng | Cần lưu ý |
|---|---|---|
| `2026-11-24-ux-sequence.md` | 3/3 ô xong; bước 1–3 đã gộp `main` | Trạng thái nói bước 4–7 "chưa làm theo kế hoạch này": các bước đó đã sang kế hoạch khác |
| `2026-11-30-x2-invite-open-count.md` | 6/6 ô xong | Dòng trạng thái còn ghi "đang viết mã" (cũ); `invite-open` đã chạy |
| `2026-12-04-chut-l1-upgrade.md` | 6/6 ô xong | Trạng thái ghi "chờ Owner nhận" |
| `2026-12-08-early-access-backend-1a.md` | 7/7 ô xong, đã duyệt 8/12 | Công tắc dùng thử sớm vẫn tắt (đúng thiết kế) |
| `2026-12-08-feedback-backend-1b.md` | 5/5 ô xong, đã duyệt 8/12 | — |
| `2026-12-09-owner-copy-contact.md` | 7/7 ô xong, đã duyệt 9/12 | — |
| `2026-12-12-lc3d-backend-r3.md` | 8/8 ô xong, đã duyệt 12/12 | — |
| `2026-12-12-lc3d-leaver-id-and-republish.md` | 5/5 ô xong; đã áp staging 12/12 (`20261212122817`) sau rà soát R3 | Ghi "CHƯA gọi thật bằng JWT" (không phải hộp mở) |
| `2026-12-12-lc3d-owner-content-ui.md` | 7/7 ô xong, đã duyệt 12/12 | — |
| `2026-12-13-lesson-labels-for-chut.md` | 5/5 ô xong; CL3 đã đẩy `main`, Edge v54 đã deploy | — |
| `2026-12-14-chut-lesson-pool.md` | 5/5 ô xong; kho bài ở staging, công tắc tắt | Công tắc bật chỉ khi Owner yêu cầu (đã ghi ở PLAN §4) |
| `2026-12-15-seven-day-programme.md` | 7/7 ô xong, mã ở `main` | Chưa thử máy thật (đã ở PLAN §5), không phải ô mở |

## 2. GIỮ (còn ô mở)
| Kế hoạch | Ô mở | Bằng chứng |
|---|---|---|
| `2026-11-26-teacher-pilot.md` | P0 bước 6–8 (mời GV1, GV1 soạn bài, Owner duyệt), 9 (biên nhận); kế hoạch P1, P2 riêng | 4 xong / 4 mở |
| `2026-11-29-teacher-profile-wave-b.md` | 8 (GV1 thử/gửi hồ sơ) | 7 / 1 |
| `2026-11-29-teacher-workspace-wave-a.md` | 9 (GV1 thử) | 8 / 1 |
| `2026-12-02-bulk-visibility.md` | 7 (deploy Edge và bật thử lô nhỏ; PLAN §5 còn câu hỏi đã gộp `main` chưa) | 6 / 1 |
| `2026-12-02-teacher-certificates-public.md` | 7 (QC độc lập), 9 (thử thật) | 8 / 2 |
| `2026-12-03-chut-and-online-courses.md` | Đợt 2b (LC0 giao diện, hợp đồng AI v2), LC1, phạm vi mới Owner nêu 3/12 | 15 / 3; kế hoạch bao trùm |
| `2026-12-05-chut-invite-friends.md` | Bước 7 (N3 màn chương trình 7 ngày), bước 8 (N4 để sau) | 5 / 2 |
| `2026-12-05-editors-choice.md` | migration, Edge, staff UI, learner UI, QC R3 (chưa bắt đầu) | 2 / 6; đang đóng băng tính năng mới |
| `2026-12-08-early-access-ui-e3.md` | Ô cuối "gộp và cổng đầy đủ" (chỉ thiếu một ô thủ tục; đóng được nếu Owner xác nhận đã làm) | 3 / 1 |
| `2026-12-11-lc3-teacher-screens-code.md` | 5c (Owner xem danh sách khóa học/nội dung), 6 (Owner thử staging) | 6 / 2 |
| `2026-12-11-lc3-teacher-screens-design.md` | 5 (kế hoạch mã); có vẻ đã thay bằng `-code`, cần Owner xác nhận để đóng | 4 / 1 |
| `2026-12-12-lc3-owner-content-list-and-q7.md` | 6 (mã giao diện Owner), 7 (Owner thử staging) | 5 / 2 |
| `2026-12-13-chut-wider-suggestions.md` | 5 (giai đoạn C: Chút cho thành viên trả phí) | 4 / 1; giai đoạn B, C chờ bộ bài mới |
| `2026-12-15-chut-remaining-tasks.md` | 9 (CI `test:runtime` > 20 phút, mục mới phát hiện, đã có backlog) | 8 / 1 |

## 3. ĐỖ M3 (đỗ tới sau M1; AI, trả phí, lớp trực tuyến)
Giữ nguyên tệp trong `plans/active/` hoặc chuyển `plans/backlog/` tuỳ Owner; công tắc luôn **tắt** tới M3.

| Kế hoạch | Lý do đỗ | Bằng chứng |
|---|---|---|
| `2026-12-05-ai-provider-gateway.md` | Cổng AI S0–S10, mọi công tắc tắt, ngân sách do Owner | 18 / 5; S6 màn Owner và S7–S10 theo lệnh Owner |
| `2026-12-06-ai-companion-direction.md` | Hướng AI đồng hành, bản vẽ AI7–AI14 chờ duyệt | 4 / 2 |
| `2026-12-06-ai-decision-layer.md` | D0 chưa chạy lượt thật (chờ người rà nhãn và khoá trả phí của Owner) | 4 / 8 |
| `2026-12-06-early-access-and-feedback.md` | Dùng thử sớm AI cho người được mời (E1–E5 chưa áp staging) | 1 / 5 |
| `2026-12-04-f0-lc0-entitlements-cohorts.md` | Quyền lợi trả phí và nhóm lớp, chưa duyệt R3 | 3 / 3 |
| `2026-12-05-lc1-reminders.md` | Nhắc lịch lớp trực tuyến | 2 / 3 |
| `2026-12-05-lc2-teacher-created-classes.md` | Giảng viên tạo lớp trực tuyến | 5 / 2 |
| `2026-12-05-lc3-teacher-deletion-request.md` | Yêu cầu xoá lớp của giảng viên; chưa có canvas | 5 / 2 |

## 4. Việc cần Owner
1. Với mỗi dòng bảng 1: "đóng" hay "giữ" (đề xuất: đóng cả 12 dòng; `early-access-ui-e3` ở bảng 2 chỉ đóng khi Owner xác nhận).
2. Với bảng 3: giữ ở `active` hay chuyển `backlog`.
3. Đóng nghĩa là chuyển tệp sang `plans/done/` và sửa các liên kết trỏ tới nó; việc đó làm bằng một lệnh riêng sau khi Owner trả lời. (20/12: đã làm cho 12 tệp bảng 1.)
