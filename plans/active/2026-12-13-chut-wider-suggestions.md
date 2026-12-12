<!-- plan-template v1 -->
# Kế hoạch — Gợi ý Chút rộng hơn (CL2)

Trạng thái: chờ Owner duyệt hướng đi và danh sách chuỗi (lập 2026-12-13, chưa sửa mã). Lập **trước khi sửa code**; đây cũng là phiếu tiếp nhận (intake) theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md). Kiểm bằng `npm run check:plan plans/active/2026-12-13-chut-wider-suggestions.md`. Khi xong, cập nhật `PLAN.md`. Kế hoạch gốc của Chút: [CL1](2026-12-04-chut-l1-upgrade.md), hướng nhãn hoàn cảnh: [companion direction](2026-12-06-ai-companion-direction.md).

## 1. Mục tiêu
Owner 13/12 thấy 70 bài trong app nhưng "Gợi ý" của trợ lý Chút ở Hôm nay chỉ xoay quanh vài bài, và chọn "Gợi ý Chút rộng hơn". Mục tiêu: học viên mở lại app nhiều ngày liên tiếp thấy **nhiều bài khác nhau hơn** trong gợi ý, mà vẫn chỉ gợi ý những chuỗi **Owner đã chốt từng bài**, không có AI, không có điểm số, không có tuyên bố điều trị.

**Đo thật ngày 13/12** (bản công khai `manifest.json` trên staging, tạo 12/12 08:35 UTC; Preview đọc bản này):
- Bản công khai có **49 video** trong 6 nhóm (không phải 70; con số 70 của Owner chưa khớp: có thể gồm bài đọc hoặc bài chưa công khai, **CHƯA XÁC MINH**). Tổng khoảng 31 phút, bài ngắn 17–67 giây (trung vị 38 giây).
- Chút dùng 4 vùng × 3–4 bài chốt tay (26/11) trong `src/chut/sequences.ts`: **15 bài trong mã, chỉ 14 bài thực sự phát được trên Preview**, tất cả thuộc nhóm "Một chút chuyển động nhẹ". **35 trong 49 bài chưa bao giờ được gợi ý.** Nhóm của giảng viên (18 tư thế "Hướng dẫn chi tiết", cơ lõi, phục hồi, 3 lưu ý) không bao giờ vào Chút.
- **Lỗi thật:** vùng Lưng tham chiếu bài `poses/27` (Bò mèo). Sau khi bản công khai chuyển bài này sang nhóm `a6e1a1872f1b4ae4` với mã `video-poses-27`, tham chiếu không còn khớp, bài bị bỏ qua; Lưng chỉ còn 3 bài trên Preview. Không có test nào bắt được vì test chỉ chạy trên danh mục đi kèm app.
- Mỗi vùng chỉ có **một chuỗi duy nhất**; phiên nào chọn vùng đó cũng ra đúng chuỗi ấy. Luật R1–R6 chỉ chọn **vùng**, không chọn bài.

## 2. Tiêu chí xong
- Mỗi vùng có từ 2 đến 3 chuỗi (mỗi chuỗi 3–4 bài, mỗi bài đã nằm trong bản công khai) do Owner duyệt; sau khi xong, số bài khác nhau mà Chút có thể gợi ý tăng từ 14 lên khoảng 30 (số chính xác theo danh sách Owner chốt).
- Cùng một vùng, các lần tập liên tiếp ra chuỗi khác nhau theo vòng xoay; buổi dừng sớm (R2) quay lại **đúng chuỗi đã dừng** ở bản ngắn 2 bài. Không lưu thêm dữ liệu nào để làm việc này (chuỗi suy ra từ số buổi đã tập ở vùng đó).
- Luật R1–R6, câu lý do, "Vì sao gợi ý này", màn đau, 3 chạm tới Phát và mọi chữ đã chốt: **không đổi**.
- Một test khóa: mọi tham chiếu bài của mọi chuỗi phải phát được trên **cả hai** nguồn (danh mục đi kèm app và bản công khai hiện tại, lưu thành fixture mã bài). Tham chiếu hỏng như `poses/27` làm test đỏ.
- Chuỗi đầu tiên của mỗi vùng giữ vai trò "chuỗi chuẩn" cho thẻ mời bạn, lớp gợi ý AI và độ dài đã khai ở máy chủ: không đổi.
- `npm run check:quick`, `npm run test:unit`, `npm run check:ios15`, `npm run check:runtime` xanh; Playwright `chut-slice1`, spec Chút liên quan và `discover-finder` xanh.

## 3. Phạm vi sửa
- `src/chut/sequences.ts` (mỗi vùng có danh sách chuỗi; thêm hàm chọn chuỗi theo vòng xoay; sửa tham chiếu hỏng), `src/chut/chutRules.ts` (chỉ trả thêm chỉ số chuỗi, luật không đổi), `src/screens/chut/ChutCard.tsx`, `ChutSequenceScreen.tsx`, `src/chut/chutRun.ts` (mang chỉ số chuỗi từ thẻ sang màn phát), `src/screens/chut/useChutSuggestion.ts`.
- Test: `tests/chut-rules.test.mjs` (mở rộng), test mới `tests/chut-sequences-resolve.test.mjs` + fixture mã bài (thêm vào danh sách `unit` của `scripts/run-suite.mjs`), `tests/chut-slice1.spec.ts`.
- Mức rủi ro cao nhất: **R2** theo [review matrix](../../.claude/skills/mcy-change-review/references/review-matrix.md): đổi bài mà học viên được gợi ý ở màn chính; chỉ client, không đổi schema, RPC, Edge hay dữ liệu lưu.
- Thiết kế (cổng [mcy-design-gate](../../.claude/skills/mcy-design-gate/SKILL.md)): **bố cục không đổi**, mock CL1 đã duyệt 3/12 vẫn là nguồn. Phần mới là **danh sách chuỗi**, một quyết định nội dung của Owner (mục 12, bảng ứng viên bên dưới). Nếu Owner muốn thấy chip hoặc câu lý do khác đi thì vẽ lại trên canvas trước, ngoài kế hoạch này.
- Hiện trạng: `main` = `f735bd5` (sau `af7ccdd`), tệp dở của người khác: không (chỉ `tmp/` chưa theo dõi). Hành vi phải giữ: CL1 R1–R6, vùng gợi ý một viền nhấn, bản ngắn 2 bài, thẻ mời bạn (X1/X2), đồng bộ X3 chỉ 9 khóa.

### Bảng ứng viên chuỗi (đề xuất để Owner và giảng viên sửa; **chưa phải bản duyệt**)
Nhãn vùng chỉ là cách lướt danh sách theo tên bài, không phải lời nói bài nào tốt cho việc gì. Chọn theo mô tả "nhẹ", ít chuyển tư thế; bỏ hết những bài chỉ tên "bài 17/18/32…" vì tên không cho biết nội dung. Mã bài theo bản công khai (`nhóm / mã`).

| Vùng | Chuỗi A (đang dùng, giữ nguyên; sửa mã Bò mèo) | Chuỗi B (mới, đề xuất) | Chuỗi C (tùy chọn) |
|---|---|---|---|
| Cổ và vai | gentle 06 · 07 · 11 · 14 | tư thế con thỏ · Bò mèo (bài hướng dẫn) · lưu ý "ngồi ngả sau mở vai" · gentle 14 | để trống nếu Owner không thêm |
| Lưng | gentle 04 · 16 · **Bò mèo (`video-poses-27`)** · 15 | tư thế em bé (3 lưu ý) · Rắn hổ mang bản nhẹ · V ngược (P2) · gentle 15 | "Quỳ gối ngả sau" · Bò mèo · gentle 04 |
| Hông và chân | gentle 12 · 08 · 02 | gentle 12 · Quạ thấp · "cơ lõi và cơ đùi" · gentle 08 | Trường tấn cao · Đầu bò · gentle 02 |
| Toàn thân | gentle 10 · 13 · 09 · 01 | gentle 03 · tư thế cái bàn · tư thế em bé (3 lưu ý) · massage thư giãn (1:07) | gentle 10 · 18… (chỉ khi Owner đặt lại tên) |

Cách đọc: Owner xóa, thêm hoặc đổi tên bài trong bảng; chỉ những dòng Owner nhắn "chốt" mới vào mã. Một bài có thể xuất hiện ở hai vùng nếu Owner muốn.

## 4. Cố ý không đụng
- **Máy chủ và lớp gợi ý AI** (`supabase/functions/_shared/layer2Catalog.ts`): mỗi vùng có đúng một phiên bản chuỗi kèm số giây đã khai (`chut-back` 149 giây…). Lớp AI (chỉ thành viên trả phí, đang tắt) và thẻ mời bạn vẫn dùng chuỗi A; vì vậy không đổi chuỗi A trừ việc sửa mã Bò mèo, và sửa mã đó cần kiểm lại `seconds` 149 giây của Lưng trước khi đụng máy chủ. Đồng bộ danh mục máy chủ với chuỗi mới là một lát riêng, sau.
- Luật R1–R6 (chọn vùng) và mọi chữ đã chốt của Chút; màn đau; câu hỏi "Sau tập".
- Chỗ Owner tự sửa chuỗi trong workspace (đưa danh sách chuỗi vào cấu hình Hiển thị, kèm lưu phiên bản bất biến và nhật ký): cần backend, thuộc phương án 2 bên dưới.
- `content/` đã duyệt, runtime bảo vệ, `src/Prototype.tsx`.

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| Hôm nay → thẻ Chút, chip vùng | Chip "n bài · ~m phút" của vùng đang gợi ý theo chuỗi sẽ phát | Khách và tài khoản; 3 chạm tới Phát | `chut-slice1.spec.ts`, kiểm tay |
| Màn phát chuỗi | Dùng đúng chuỗi mà thẻ đã hứa | Đếm ngược 3 giây, "Còn lại" | Spec |
| Dừng sớm → lần sau bản ngắn | Cùng vùng **và cùng chuỗi** đã dừng | R2 trong `chutRules` | Test đơn vị mới: chuỗi suy ra từ lịch sử, không lưu thêm |
| Nhật ký tập trên máy, đồng bộ X3 | Không đổi cấu trúc, 9 khóa | Học viên có tài khoản | Không thêm trường; test đồng bộ giữ nguyên |
| Thẻ mời bạn, lớp 2/3b AI | Vẫn chuỗi A | Máy chủ giữ `version` và `seconds` | Mục 4 |
| Bản công khai (staging) | Chỉ đọc mã bài | Nội dung giảng viên: bài bị rút hoặc ẩn sẽ bị bỏ qua | Test khóa tham chiếu; chuỗi thiếu bài quay về chuỗi A rồi bản dự phòng hiện có |
| iOS 15 (INC-001) | Chỉ TypeScript thuần, không API mới | — | `check:ios15` |
| i18n | Không thêm chữ | — | — |

## 6. Bảo mật
- Không bí mật, không bảng, không RPC, không Edge mới; không dữ liệu mới rời máy (chuỗi suy ra từ lịch sử đã có).
- Mã bài lấy từ bản công khai là đầu vào không tin cậy: tham chiếu chỉ so khớp với danh mục đã kiểm chặt (`parseManifest`), không thực thi.
- Không đưa bài ở trạng thái riêng tư hay chưa duyệt vào chuỗi (`resolve` đã chỉ nhận `public`/`unlisted`).

## 7. Hoàn tác
- Một lần hoàn tác commit đưa Chút về một chuỗi mỗi vùng. Không có dữ liệu lưu nên không cần dọn.

## 8. Các bước
| Bước | Nội dung | Ai làm (agent/mca) | Cỡ |
|---|---|---|---|
| 1 | Owner (và giảng viên) sửa bảng ứng viên, chốt danh sách chuỗi bằng lời | Owner | S |
| 2 | Sửa tham chiếu Bò mèo + test khóa tham chiếu (fixture mã bài từ bản công khai), chạy trước để thấy đỏ rồi xanh | agent | S |
| 3 | Cấu trúc nhiều chuỗi mỗi vùng + chọn theo vòng xoay + chỉ số chuỗi qua thẻ → màn phát; test đơn vị | agent | M |
| 4 | Spec Playwright (nhiều lần tập cùng vùng ra chuỗi khác nhau; dừng sớm quay lại đúng chuỗi) + cổng | agent | M |
| 5 | Rà soát độc lập R2, gộp `main` cục bộ, cập nhật `PLAN.md` | điều phối | S |

## 9. Cách thử
1. Trên Preview (hoặc bản local): mở Hôm nay, chọn "Lưng", xem hết chuỗi, đánh giá. Lần sau chọn lại "Lưng": thấy chuỗi khác (bài khác nhau), tên bài ở màn phát khác lần trước.
2. Dừng giữa chừng một chuỗi: lần sau Gợi ý cùng vùng, bản ngắn 2 bài đầu của **chuỗi đã dừng**.
3. Bấm "Vì sao gợi ý này": chữ không đổi so với hôm nay.
4. Đếm bài: Owner đối chiếu danh sách bài xuất hiện qua nhiều lần tập với bảng đã chốt.

## 10. Lệnh kiểm
- `npm run check:quick` sau mỗi lần sửa; `npm run check:plan`.
- `npm run test:unit` (gồm `chut-rules` và test khóa tham chiếu mới), `npm run check:runtime`, `npm run check:ios15` (tĩnh) trước bàn giao.
- Playwright (Windows: `MCY_PLAYWRIGHT_CHANNEL=msedge`, `--timeout=90000`): `chut-slice1`, các spec Chút/Hôm nay liên quan, `discover-finder`.
- Kiểm thật trên iPhone iOS 15 và Android: **CHƯA CHẠY** nếu chưa làm.

## 11. Rủi ro còn lại
- Bài giảng viên có thể bị rút hoặc đổi nhóm sau này (như ca `poses/27`): chuỗi mất bài sẽ ngắn đi hoặc quay về bản dự phòng; test khóa chỉ bắt được lỗi ở bản công khai tại thời điểm chạy. Phương án 2 (Owner tự sửa chuỗi trong workspace) giải bài toán này lâu dài.
- Số 70 so với 49 bài công khai chưa khớp (mục 1); có thể Owner đang đếm cả bài chưa công khai. Nếu còn bài đã duyệt nhưng chưa bật "Hiển thị cho học viên", chúng không vào Chút cho tới khi bật.
- Mọi bài rất ngắn (17–67 giây): chuỗi 3–4 bài vẫn chỉ khoảng 2–3 phút; "rộng hơn" ở đây là đa dạng bài, không phải buổi dài hơn. Buổi dài hơn cần quyết định riêng của Owner.
- Chuỗi mới chưa có người ngoài Owner xem; nhãn vùng suy ra từ tên bài nên một chuỗi có thể không hợp mọi người. Mọi chữ vẫn là "gợi ý", Chút không khẳng định điều gì về hiệu quả.
- Máy chủ lớp AI vẫn chỉ biết chuỗi A (mục 4); lệch này vô hại khi lớp AI tắt.

## 12. Cần duyệt
1. **Hướng đi.** Đề xuất: phương án 1 trước (nhiều chuỗi mỗi vùng trong mã, Owner chốt bài), phương án 2 (Owner tự sửa chuỗi trong tab Hiển thị, có phiên bản và nhật ký, cần backend và rà soát R3) làm sau khi thấy phương án 1 chạy. Không làm "tự ghép chuỗi từ nhãn tên bài" vì nhãn chỉ để lướt, không phải lời khẳng định về bài.
2. **Danh sách chuỗi.** Owner (và giảng viên của bài) sửa bảng ứng viên ở mục 3 rồi nhắn "chốt"; agent không tự ghi bản duyệt nội dung thay Owner.
3. **Vùng thứ năm?** Có thêm một vùng riêng (ví dụ "Thư giãn trước ngủ" hay "Tư thế cơ bản") hay giữ bốn vùng? Đề xuất: giữ bốn vùng (thêm vùng đổi màn chọn vùng, luật xoay và đồng bộ X3, cần vẽ lại trước).
4. **Số 70 bài.** Owner cho biết cách đếm (hoặc danh sách bài đã duyệt nhưng chưa bật hiển thị) để đối chiếu với 49 bài công khai.
5. Không có thao tác ra ngoài: không push, deploy, migration hay ghi dữ liệu thật trong kế hoạch này.

## Progress
- [x] 1 Đọc mã, đo bản công khai, viết kế hoạch (13/12; chưa sửa mã)
- [ ] 2 Owner chốt hướng đi và danh sách chuỗi
- [ ] 3 Sửa mã Bò mèo + test khóa tham chiếu
- [ ] 4 Nhiều chuỗi mỗi vùng + test
- [ ] 5 Spec, cổng, rà soát, gộp `main`
