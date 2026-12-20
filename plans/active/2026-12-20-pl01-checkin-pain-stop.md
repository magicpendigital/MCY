<!-- plan-template v1 -->
# Kế hoạch — PL-01: lời dừng khi check-in báo đau hoặc khó chịu

Trạng thái: **đã duyệt kế hoạch (Owner, chat 20/12/2026: "Duyệt kế hoạch")**; các mặc định ở mục 12 #2–#6 chưa được trả lời riêng nên bản vẽ dùng đúng các đề xuất đó và Owner xem lại khi duyệt bản vẽ. Chưa viết mã. Lập **trước khi sửa code**; đây cũng là phiếu tiếp nhận (intake) theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md). Kiểm bằng `npm run check:plan plans/active/2026-12-20-pl01-checkin-pain-stop.md`. Khi xong, cập nhật `PLAN.md`.

## 1. Mục tiêu
Khi người học ghi một vùng cơ thể ở mức "Đau nhức" (mã lưu `Nhiều`) hoặc chọn trạng thái chung "Khó chịu" ở check-in, app hiện một thẻ dừng **chữ cố định đã duyệt** và một nút tới màn "Tôi đang đau hoặc khó chịu", **trước** nút đi tới danh sách bài. Hiện nút chân trang chỉ `flow.push(routes.discover)` (`src/screens/checkin/CheckinFooter.tsx`), nên người báo đau đi thẳng tới "Xem bài: Cổ và vai" mà không có lời dừng.

Nguồn: F-P2-01 (S1, bằng chứng A+B, P2 tái hiện trên live và local; F1 xác nhận), PL1 mục PL-01. **Quyết định Owner 20/12 (chat):** giữ F-P2-01 ở S1 (OD-01); coi PL-01 là "sửa lỗi", không phải ngoại lệ đóng băng (OD-11); PL-01 làm cho web trước và vào RC2, không làm chậm RC1 (OD-09). Ghi ở [OWNER-DECISIONS.md](../../docs/status/launch-readiness-review-2026-12-20/OWNER-DECISIONS.md). Đây là điều kiện Bậc 1 của truyền thông.

## 2. Tiêu chí xong
- Chọn Cổ = "Đau nhức" (hoặc bất kỳ vùng nào ở mức "Đau nhức"), hoặc chọn "Khó chịu": thấy thẻ có câu dừng cố định và nút "Tôi đang đau hoặc khó chịu" **phía trên** nút đi Khám phá; bấm nút mở đúng màn dừng hiện có (`data-testid="chut-pain"`), quay lại giữ nguyên lựa chọn check-in.
- Chọn "Bình thường", "Mệt", "Hơi mỏi", "Mỏi khá nhiều", "Chưa rõ", "Bỏ qua": **không** hiện thẻ. Đổi từ đau sang mức khác thì thẻ biến mất.
- Không thêm chữ mới ngoài chữ Owner đã duyệt (xem mục 3 và 12); không thêm số điện thoại nào (chỉ màn tự làm hại có 115, không đổi).
- Đường khách ≤ 3 chạm tới bài đang chạy và check-in tùy chọn **không đổi** (`tests/guest-fast-path.spec.ts` PASS).
- `npm run check:quick`, `npm run check:ios15`, `npm test`, spec mới và các spec kề PASS; người duyệt chuyên môn và Owner xác nhận chữ (R3).

## 3. Phạm vi sửa
- Vùng **Learner app** (`src/screens/checkin/`, `src/i18n/`); không chạm runtime bảo vệ (`src/App.tsx`, `src/main.tsx`, `src/styles.css`, `src/mobile/`…).
- Dự kiến (sau khi bản vẽ được duyệt): thành phần mới `src/screens/checkin/CheckinPainNotice.tsx` (thẻ) và hàm điều kiện hiện thẻ (đọc `state.preObservations[].level === "Nhiều"` hoặc `state.bodyStatus === "uncomfortable"`) đặt cạnh các predicate sẵn có; gắn vào `CheckinScreen.tsx`; kiểu dáng trong `src/screens/checkin/styles/` theo kiểu `mcy-stop-card` sẵn có, không dùng tính năng CSS ngoài danh sách iOS 15. **Dùng lại** khóa chữ `chut.stop.sentence` ("Nếu bạn đang đau hoặc khó chịu, hãy dừng lại và nghỉ. Mình không thay được người hướng dẫn.") và nhãn "Tôi đang đau hoặc khó chịu" (đã duyệt, bảng AI9/AI11, Owner 6/12 "Đồng ý 7 đề xuất"); dùng cùng đích `routes.chutPain` như thẻ Chút và Chương trình.
- Spec mới `tests/checkin-pain-stop.spec.ts` (Playwright).
- Mức rủi ro cao nhất: **R3** theo [review matrix](../../.claude/skills/mcy-change-review/references/review-matrix.md), vì là hướng dẫn sức khỏe (cần người duyệt có chuyên môn, test phủ định, đường dừng/hoàn tác).
- Thiết kế (cổng [mcy-design-gate](../../.claude/skills/mcy-design-gate/SKILL.md)): **chưa có, vẽ trước.** Chưa có bảng nào trên canvas cho thẻ này (X0, 29/11, chỉ duyệt chân trang một nút chính + một nút phụ). Bước 1 dưới đây vẽ bảng 3 trạng thái (không đau / có đau chọn vùng / có đau chọn "Khó chịu") và bản rà soát theo người dùng mục tiêu, hiệu năng, bảo mật; **chờ Owner duyệt trước khi viết mã.**
- Hiện trạng: nhánh `claude/focused-brown-g5n4bx` (đã gộp `main` 20/12), tệp dở của người khác: không; hành vi phải giữ: khách ≤ 3 chạm, check-in sau khi xem, lưu "Chỉ ghi lại" và lời mời tài khoản sau lần lưu đầu, "Bỏ qua ghi nhận cơ thể".

## 4. Cố ý không đụng
- Nội dung `ChutPainScreen` và danh sách bài nhẹ: chữ đã duyệt, màn đã có; chỉ thêm một lối vào.
- Logic lưu check-in (`checkinSave`), bảng đồng bộ, RPC, consent, đo lường: thẻ không lưu và không gửi gì.
- `ChutCard`, `ProgrammeScreen`, `ChutEndScreen` (đã có liên kết đau).
- Nhãn "Tìm bài phù hợp" (PL-18): chỉ đổi nếu Owner chọn chữ (mục 12 #4); chạm cùng `CheckinFooter.tsx` nên làm cùng nếu được duyệt.
- Mức "Mỏi khá nhiều" (`Vừa`): mặc định **không** kích hoạt thẻ (PL1 chỉ nêu "Đau nhức"); Owner có thể đổi (mục 12 #2).
- Phản hồi sau buổi tập ("tệ hơn") và Hành trình: ngoài phạm vi PL-01; ghi ở mục 11.

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| Màn check-in (`CheckinScreen`) | Thêm thẻ có điều kiện dưới vùng chọn trạng thái | Khách, người có tài khoản; chọn vùng, lưu, thử lại bản ghi trước, thẻ khôi phục phiên | Spec mới + `tests/checkin-overall-status.spec.ts`, `guest-fast-path`, `guest-journal` PASS |
| Chân trang (`CheckinFooter`) | Không đổi mặc định; có thể đổi nhãn nút (PL-18) nếu Owner chọn | Nút chính, "Chỉ ghi lại", lời mời AI khi `AI_CLIENT_ENABLED` | Giữ cấu trúc X0; chiều cao chân trang không đổi nếu thẻ nằm trong thân màn |
| Điều hướng | `flow.push(routes.chutPain)` từ check-in | Bấm "quay lại" về check-in giữ lựa chọn (state ở `useDemo`) | Test quay lại giữ lựa chọn |
| Trợ năng | Thẻ có nhãn rõ, thông báo cho đọc màn hình, không cướp tiêu điểm; nút ≥ 44 px; không chỉ dựa vào màu | N2 dùng đọc màn hình, cỡ chữ lớn | `tests/flow-accessibility.spec.ts` mở rộng hoặc quét axe thẻ; TalkBack: CHƯA CHẠY |
| iOS 15 (INC-001) | Thẻ chỉ dùng CSS/JS đã có trong màn dừng; không thêm `:has()`, `@container`, `dvh` | iPhone iOS 15.x | `npm run check:ios15` |
| Dữ liệu, consent, đo lường, AI | Không thay đổi: không lưu, không gửi, không sự kiện đo lường | — | Xem xét: thẻ chỉ là giao diện từ state sẵn có |
| Ngôn ngữ | Dùng khóa chữ sẵn có; sản phẩm 1.0 chỉ tiếng Việt, bản en-US là bản xem trước nội bộ | — | Kiểm cả hai khóa tồn tại hoặc ghi rõ |
| Web / native | Cùng mã web và Android (Capacitor); iOS chưa build | RC2 mang theo; RC1 tự mang nếu mã vào `main` trước ngày dựng | Ghi sổ phát hành khi dựng |

## 6. Bảo mật
- Không bí mật, không đầu vào không tin cậy, không bảng/RPC/RLS mới, không thư viện mới.
- Màn dừng chỉ tìm bản đồ bằng chữ tìm kiếm, không dùng vị trí (đã có); không thêm số điện thoại. "Chữ không thay người hướng dẫn": giữ nguyên câu đã duyệt, không diễn giải thêm, không chẩn đoán, không hứa điều trị.

## 7. Hoàn tác
- Revert commit duy nhất của thẻ (một thành phần + một dòng gắn vào `CheckinScreen`), không có migration. Nếu cần tắt nhanh mà không dựng lại: chưa có công tắc; Owner quyết có thêm hằng tắt hay không (mục 12 #6).

## 8. Các bước
| Bước | Nội dung | Ai làm (agent/mca) | Cỡ |
|---|---|---|---|
| 1 | Vẽ bảng canvas (3 trạng thái, trạng thái đọc màn hình, cỡ chữ lớn) + rà soát người dùng mục tiêu (khách mới, N2 người đau/thận trọng, người có tài khoản), hiệu năng, bảo mật; **dừng, gửi Owner duyệt** | Sonnet 5.5 (effort medium) | S |
| 2 | Owner xác nhận chữ và vị trí; chuyển chữ cho người duyệt chuyên môn (cùng phiếu #21, hạn 27/12) | Owner | S |
| 3 | Viết spec Playwright trước (đỏ trước khi sửa) gồm các ca phủ định | Sonnet 5.5 (medium) | S |
| 4 | Cài hàm điều kiện, thẻ, CSS; gắn vào `CheckinScreen`; `npm run check:quick` sau mỗi lần sửa | Opus 5.5 (medium; R3 hướng dẫn sức khỏe) | S |
| 5 | (Nếu Owner chọn) đổi nhãn nút PL-18 cùng chân trang | cùng bước 4 | S |
| 6 | Rà soát độc lập bởi agent khác (không phải người viết): bản vẽ ↔ mã ↔ chữ, thử các ca ranh giới (nhiều vùng, đổi lại, khôi phục phiên) | Opus 5.5 (high) | S |
| 7 | Chạy cổng, cập nhật `PLAN.md`, commit trên nhánh; gộp vào `main` khi Owner yêu cầu | Claude | S |

## 9. Cách thử
1. Mở app (Trải nghiệm thử) → Bắt đầu check-in → chọn vùng Cổ → "Đau nhức" → Lưu vùng: thấy thẻ dừng và nút "Tôi đang đau hoặc khó chịu" phía trên nút đi xem bài.
2. Bấm nút: ra màn dừng; bấm quay lại: vùng Cổ vẫn đang chọn.
3. Bỏ vùng đó (hoặc chọn "Bình thường"): thẻ biến mất. Chọn "Khó chịu": thẻ hiện lại. Chọn "Mệt" hoặc "Hơi mỏi": không có thẻ.
4. Đường khách vào bài bằng ≤ 3 chạm vẫn như cũ.

## 10. Lệnh kiểm
- `npm run check:quick` sau mỗi lần sửa; `npm run check:plan plans/active/2026-12-20-pl01-checkin-pain-stop.md`.
- `npx playwright test tests/checkin-pain-stop.spec.ts tests/checkin-overall-status.spec.ts tests/guest-fast-path.spec.ts tests/guest-journal.spec.ts tests/flow-accessibility.spec.ts` (Windows: `MCY_PLAYWRIGHT_CHANNEL=msedge`, `--timeout=90000`).
- `npm test`, `npm run check:runtime`, `npm run build`, `npm run check:bundle-secrets`, `npm run test:sites`, `npm run check:ios15`.
- Sau khi Owner cho đẩy: `gh run list --branch main` tới 2 run xanh liên tiếp; Playwright chỉ đọc trên live lặp lại kịch bản F1 (Cổ → "Đau nhức" → Lưu → có thẻ). iPhone iOS 15 thật, TalkBack: **CHƯA CHẠY**.

## 11. Rủi ro còn lại
- **Bản Android 1.0.7 của tester không có đường này và cũng không có màn dừng.** Đọc mã tại commit `98e598a` (1.0.7, 15/11): `ChutPainScreen` và khóa `chut.stop.*` chưa tồn tại (thêm 26/11), chân trang check-in chỉ đi Khám phá. Đây là đọc tĩnh, chưa chạy bản dựng. Tester chỉ nhận lối dừng khi lên RC1 (đã có màn dừng và liên kết ở Hôm nay) và thẻ này khi lên RC2 (hoặc RC1 nếu mã vào `main` trước ngày dựng). Khi mời tester ngay (OD-09), lời mời nên có một dòng "dừng khi đau hoặc khó chịu" (chữ Owner duyệt).
- Phản hồi sau buổi tập "tệ hơn" và màn Hành trình có thể cũng thiếu lối dừng; chưa kiểm, ngoài phạm vi PL-01, ghi vào `PLAN.md` mục 5 khi xong.
- Thẻ hiện theo lời tự báo cáo của người học; không có nghĩa chẩn đoán. Không đo hiệu quả (đo lường đóng).
- Người duyệt chuyên môn chưa có tên (phiếu #21); không có chữ ký thì chữ vẫn là bản rà, không phải duyệt chuyên môn.

## 12. Cần duyệt
1. Duyệt kế hoạch này; sau đó duyệt **bản vẽ** (bước 1) trước khi viết mã.
2. Vị trí thẻ (đề xuất: thân màn hình, ngay dưới trạng thái đã chọn, trên nút chân trang); có kích hoạt cả "Mỏi khá nhiều" không (đề xuất: không); nút chính khi có thẻ giữ nguyên hay hạ nhấn (đề xuất: giữ nguyên, không chặn người dùng).
3. Chữ: dùng lại đúng câu `chut.stop.sentence` và nhãn nút đã duyệt 6/12 trong ngữ cảnh mới này (check-in), qua người duyệt chuyên môn nếu có.
4. PL-18: giữ "Tìm bài phù hợp" hay đổi ("Xem bài học" theo S3; "Xem các bài" / "Chọn bài tự do" theo P2).
5. Liên kết nhỏ tới màn đau dưới "Dừng chuỗi" (F-P2-09, S3, tùy chọn): có làm cùng không.
6. Có thêm hằng công tắc tắt nhanh thẻ hay chỉ revert.
7. Thao tác ra ngoài: gộp vào `main`, đẩy, dựng RC, chạy kịch bản live: mỗi việc cần lệnh riêng của Owner.

## Progress
- [x] Kế hoạch viết (20/12/2026)
- [x] Owner duyệt kế hoạch (20/12/2026, chat)
- [x] Bản vẽ canvas + rà soát đã đăng (20/12/2026): trang "Check-in · nhắc dừng khi đau (PL-01)", bảng `PL1-Check-in-nhac-dung` và `PL1-Danh-gia` ở https://claude.ai/artifact/Uxw44YQsBvUdCFffPfPcHg
- [x] Owner duyệt bản vẽ và 7 câu mặc định (20/12/2026, chat: "Duyệt bản vẽ PL-01 và 7 câu mặc định"). Lưu ý: bản vẽ ghi nút chính là "Tìm bài học ngắn", mã đang chạy ghi "Tìm bài phù hợp"; không đổi nhãn (việc PL-18 riêng).
- [ ] Người duyệt chuyên môn (PLAN #21, hạn 27/12) đọc câu: CHƯA CHẠY; câu là chữ đã chốt, không đổi
- [x] Spec Playwright `tests/checkin-pain-stop.spec.ts` viết trước, đỏ đúng lý do (5/6 không thấy thẻ), 20/12/2026
- [x] Mã thẻ + CSS: `checkinPainNotice` (predicates.ts), `CheckinPainNotice.tsx`, nối ở `CheckinScreen.tsx`, 4 dòng CSS; `check:quick` PASS, spec mới 6/6 và 4 spec liên quan 11/11 PASS (Chromium cloud)
- [x] Rà soát độc lập (agent Opus, chỉ đọc mã): không lỗi; 3 nit về spec và `role=status`, đã sửa 2 spec. `check:ios15` PASS (chỉ kiểm tĩnh). CHƯA CHẠY: iPhone iOS 15 thật, TalkBack/VoiceOver, người đọc thử
- [ ] Cập nhật `PLAN.md`; Owner yêu cầu gộp `main`
