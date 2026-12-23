<!-- plan-template v1 -->
# Kế hoạch — PL-18 nhãn nút check-in "Xem bài học" + F-P2-09 lối "đau" lúc tập chuỗi

Trạng thái: đã duyệt (Owner 21/12/2026, "Duyệt mặc định" cho bản vẽ và 7 câu mặc định); đã gộp qua PR #11 (`59b35d5`, 21/12); Owner xác nhận chuyển sang `plans/done/` ngày 23/12/2026. Lập **trước khi sửa code**; đây cũng là phiếu tiếp nhận (intake) theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md). Kiểm bằng `npm run check:plan plans/done/2026-12-21-pl18-checkin-label-pain-link.md`. Khi xong, cập nhật `PLAN.md`.

## 1. Mục tiêu
Hai việc nhỏ, cùng một vùng (check-in và màn chuỗi Chút):
1. **PL-18 (F-S3-10, F-P2-12, RJ-05):** nút "Tìm bài phù hợp" ở cuối check-in hứa bài khớp với cảm nhận vừa ghi, trong khi danh sách Khám phá xếp theo tên bài, không dựa trên check-in (màn Khám phá đã nói thật điều này). Đổi nhãn thành **"Xem bài học"** (tiếng Anh "Browse lessons"). Không đổi hành vi nút.
2. **F-P2-09:** khi đang tập một chuỗi, chỉ có "Dừng chuỗi", không có lối tới màn "đau" đã duyệt. Thêm dòng **"Tôi đang đau hoặc khó chịu →"** dưới hàng nút điều khiển (chữ và kiểu đã có sẵn ở Hôm nay, cuối chuỗi, chương trình 7 ngày). Bấm: gỡ màn chuỗi (video dừng, đồng hồ 3 giây hủy), không ghi buổi tập, không hỏi cảm nhận, mở màn "đau" đã có.

Nguồn quyết định: Owner 21/12/2026 "Duyệt mặc định" cho bản vẽ [Nhãn nút check-in và lối "đau" lúc tập](https://claude.ai/artifact/Uxw44YQsBvUdCFffPfPcHg) (trang `pl18-nhan-nut`, hai bảng "PL18-Nhan-nut-va-loi-dau" và "PL18-Danh-gia") và 7 câu của bảng đánh giá, mặc định: (1) nhãn "Xem bài học"; (2) bấm link "đau" không ghi buổi; (3) link nằm dưới "Dừng chuỗi"; (4) hiện ở mọi chuỗi; (5) giữ dòng "không dựa trên check-in" ở Khám phá; (6) không thêm công tắc tắt (hoàn tác bằng revert); (7) không xếp bài theo check-in trước khi phát hành (RJ-05).

## 2. Tiêu chí xong
- Nút cuối check-in (khách, và liên kết nhỏ của tài khoản có AI) đọc "Xem bài học" / "Browse lessons"; bấm vẫn mở Khám phá như cũ.
- Màn chuỗi có nút "Tôi đang đau hoặc khó chịu" (cả chuỗi vùng lẫn chuỗi ngày của chương trình 7 ngày): bấm khi video đang phát thì màn "đau" hiện, iframe biến mất, không có `mcy.practice.log.v1`, Back không quay về video; bấm lúc đang đếm ngược thì không sang bài tiếp.
- Mọi spec cũ dùng nhãn cũ được đổi sang nhãn mới (không nới lỏng bài kiểm); test mới đỏ trước, xanh sau; `check:quick`, `check:ios15`, `test:unit` và các spec liên quan PASS.
- **Owner đọc diff và ra lệnh gộp** (tôi không gộp khi chưa có lệnh).

## 3. Phạm vi sửa
- `src/i18n/checkin.ts` (hai chuỗi), `src/screens/chut/ChutSequenceScreen.tsx` (một nút + một hàm), spec: đổi nhãn ở các tệp trong `tests/` đang dùng nhãn cũ, thêm `tests/chut-sequence-pain.spec.ts`, một dòng kiểm ở `tests/programme.spec.ts`, `PLAN.md`.
- Vùng: Learner app (`src/screens/`, `src/i18n/`). Không đụng vùng bảo vệ (`FlowStack`, `src/mobile/`, `styles.css`).
- Mức rủi ro cao nhất: R1 (đổi chữ hiển thị và một lối điều hướng an toàn; không đổi dữ liệu, quyền, backend) theo [review matrix](../../.claude/skills/mcy-change-review/references/review-matrix.md).
- Thiết kế (cổng [mcy-design-gate](../../.claude/skills/mcy-design-gate/SKILL.md)): bản vẽ ở trên, Owner duyệt 21/12/2026. Chữ mới duy nhất là nhãn; chữ link "đau" là chữ đã duyệt có sẵn.
- Hiện trạng: nhánh `claude/focused-brown-g5n4bx` sau `f112e11` (PR #11 mở); không có tệp dở của người khác.

## 4. Cố ý không đụng
- Chữ trên màn "đau" (`chut.stop.*`, chờ duyệt y khoa PLAN #21), logic dừng chuỗi `finish()` và luật "dừng khi 0 bài thì không ghi" (Owner 30/11).
- Dòng "Bài được xếp theo tên bài, không dựa trên check-in" ở Khám phá (đúng, giữ).
- Thứ tự bài ở Khám phá (không xếp theo check-in: RJ-05). `SequencePlayer` (không thêm API tạm dừng).
- Nhãn "Tìm bài học ngắn" trên bản vẽ PL-01 cũ: chỉ là bản vẽ lệch, app chưa từng dùng nhãn đó.

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| `CheckinFooter` (khách; tài khoản có AI thấy link nhỏ) | Chuỗi `checkin.guest.find` vi/en | Mọi luồng check-in; spec cũ tìm nút theo tên | Đổi mọi spec dùng nhãn cũ; nút gọi `browseFreeLessons` không đổi |
| `ChutSequenceScreen` | Thêm một nút sau hàng điều khiển | Chuỗi vùng và chuỗi ngày chương trình; `finish()` | Nút chỉ `finished.current = true` rồi `flow.replace(routes.chutPain)`; dọn dẹp lúc gỡ màn đã dừng bộ theo dõi và hủy đồng hồ |
| Màn "đau" | Không đổi | Nút "Về Hôm nay" đưa về Hôm nay | Giữ nguyên |
| Dữ liệu | Không ghi gì | `mcy.practice.log.v1`, hành trình | Test kiểm khóa lưu trống |
| iOS 15 | Không dùng API mới, CSS dùng lớp có sẵn | INC-001 | `check:ios15` |

Xét: giao diện/điều hướng/ngôn ngữ/trợ năng (chính); không đổi lưu trữ, API, danh tính, nội dung, native, build.

## 6. Bảo mật
- Chỉ chữ và điều hướng nội bộ. Không dữ liệu mới, không yêu cầu mạng mới, không thư viện mới.

## 7. Hoàn tác
- `git revert` commit PR (qua PR mới). Không có công tắc từ xa (Owner chọn mặc định 6).

## 8. Các bước
| Bước | Nội dung | Ai làm (agent/mca) | Cỡ |
|---|---|---|---|
| 1 | Owner duyệt bản vẽ và 7 câu (xong, 21/12) | Owner | S |
| 2 | Test đỏ: spec mới cho link "đau" và đổi nhãn trong các spec cũ | Claude | M |
| 3 | Sửa `checkin.ts` và `ChutSequenceScreen.tsx` | Claude | S |
| 4 | `check:quick`, `check:ios15`, `test:unit`, các spec liên quan; PR nháp, CI xanh | Claude | M |
| 5 | Owner đọc diff, ra lệnh gộp | Owner + Claude | S |

## 9. Cách thử
1. Hôm nay → Bắt đầu check-in → ghi vùng → cuối check-in đọc nút "Xem bài học", bấm thì sang Khám phá.
2. Hôm nay → chọn một vùng → Phát → dòng "Tôi đang đau hoặc khó chịu" dưới "Dừng chuỗi"; bấm thì sang màn "đau", video không còn, Hành trình không có buổi mới.

## 10. Lệnh kiểm
- `npm run check:quick`, `npm run check:ios15`, `npm run test:unit`.
- `npx playwright test tests/chut-sequence-pain.spec.ts tests/chut-slice1.spec.ts tests/programme.spec.ts tests/checkin-pain-stop.spec.ts tests/discover-finder.spec.ts` và các spec có nhãn (cấu hình cloud tạm của phiên, `--trace off`).
- CHƯA CHẠY: iPhone iOS 15 thật, TalkBack, âm thanh video tắt thật trên máy thật.

## 11. Rủi ro còn lại
- Video tắt nhờ gỡ màn khỏi ngăn xếp (`FlowStack`); chứng minh được bằng test trình duyệt (iframe biến mất), chưa chứng minh trên thiết bị thật.
- Nhãn "Tìm bài phù hợp" có thể từng được Owner "đã chốt"; lần này Owner đã chọn nhãn mới nên coi là đã được ký.
- Hàng nút thêm một dòng ở màn chuỗi, chữ phóng 150% và 360 px chưa đo trên máy thật.

## 12. Cần duyệt
- Đã duyệt: bản vẽ + 7 câu (21/12). Còn lại: **lệnh gộp PR** (thao tác ra ngoài, đưa chữ lên miền công khai); không push production, deploy Play, migration.

## Progress
- [x] Owner duyệt bản vẽ và 7 câu (21/12)
- [x] Test đỏ (5 spec mới + 2 spec nhãn đỏ trước khi sửa; nhãn đổi ở 12 tệp spec cũ)
- [x] Sửa code; test xanh (`chut-sequence-pain` 5/5, chut-slice1, programme, checkin-pain-stop, discover-finder 48/48)
- [x] check:quick, check:ios15 (tĩnh), test:unit PASS; spec nhãn: batch 1 70 pass + 41 skipped (bỏ qua sẵn theo cấu hình), learner-ux 39 pass
- [x] PR #11, CI xanh (`verify`, `runtime 1–4/4`); Owner ra lệnh gộp (21/12); gộp `59b35d5`
- [x] Cập nhật `PLAN.md`
- [x] Owner xác nhận để chuyển kế hoạch sang `plans/done/` (23/12/2026)
