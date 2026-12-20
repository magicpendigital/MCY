<!-- plan-template v1 -->
# Kế hoạch — Gợi ý Chút rộng hơn (CL2)

Trạng thái: **đã duyệt hướng đi (Owner 13/12), chưa sửa mã**. Giai đoạn A (sửa lỗi tham chiếu, test khóa) làm được ngay khi Owner nhắn; giai đoạn B và C chờ bộ bài chuẩn mới của Owner và giảng viên, mỗi giai đoạn có kế hoạch và bảng thiết kế riêng. Lập **trước khi sửa code**; đây cũng là phiếu tiếp nhận (intake) theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md). Kiểm bằng `npm run check:plan plans/active/2026-12-13-chut-wider-suggestions.md`. Khi xong, cập nhật `PLAN.md`. Liên quan: [CL1](../done/2026-12-04-chut-l1-upgrade.md), [hướng nhãn hoàn cảnh](2026-12-06-ai-companion-direction.md).

## 1. Mục tiêu
Owner 13/12 thấy 70 bài trong app nhưng "Gợi ý" của Chút chỉ xoay quanh vài bài. Mục tiêu: học viên thấy **nhiều bài khác nhau hơn** trong gợi ý, theo cách trung thực (gợi ý theo quy tắc, không AI, không điểm số, không tuyên bố điều trị), và về lâu dài để Chút (cho thành viên trả phí) tìm đúng bài dựa trên **thông tin giảng viên đã khai cho từng bài**.

**Quyết định của Owner 13/12:**
1. Muốn lọc và gợi ý theo thông tin giảng viên khai cho mỗi bài; giai đoạn sau thiết kế cơ chế để Chút tìm và gợi ý chính xác cho người dùng trả phí.
2. Giữ bốn vùng của Chút (không thêm vùng thứ năm); đồng ý các phương án đề xuất khác.
3. Con số 70 là số mục trong báo cáo workspace Owner. Bài cũ không theo form mới có thể xóa khỏi kho; Owner sẽ cùng giảng viên **dựng lại bộ bài giảng đúng chuẩn**, bỏ cả bài hình nếu không còn phù hợp. Việc xóa là việc của Owner, kế hoạch này không xóa gì.
4. Không có thao tác ra ngoài (push, deploy, migration, ghi dữ liệu thật) trong kế hoạch này.

**Đo thật ngày 13/12** (bản công khai `manifest.json` và đọc chỉ-đọc bảng nội dung staging):
- **Số lượng:** 51 phiên bản mới nhất của bài video (50 của giảng viên, 1 của MCY) + 14 bài đọc + 6 nhóm bài = 71 mục, khớp "70" của Owner. Bản công khai chỉ có **49 video** trong 6 nhóm (vài bài chưa công khai).
- **Chút đang dùng 15 bài ghi cứng, 14 bài phát được trên Preview**, tất cả thuộc nhóm "Một chút chuyển động nhẹ"; **35 trong 49 video công khai chưa từng được gợi ý**. Lỗi thật: vùng Lưng tham chiếu `poses/27` (Bò mèo) nhưng bản công khai đã đổi mã bài này, nên bị bỏ qua và Lưng chỉ còn 3 bài. Không test nào bắt được.
- Luật R1–R6 chỉ chọn **vùng**; mỗi vùng chỉ có một chuỗi cố định.
- **Giảng viên hiện khai gì cho một bài video** (form "Tạo bài video", 4 bước): link YouTube, tên, tóm tắt, thời lượng, khung hình, **vùng** (5 lựa chọn: cổ và vai, lưng, hông và chân, toàn thân, tư thế) và **thẻ** tự do (không bắt buộc). Chỉ **12/51 bài có vùng, 11/51 có thẻ**; 38 bài nhập từ bộ cũ không có vùng, ứng dụng đoán vùng từ **tên bài** (đoán, không phải khai báo).
- **Nhãn sâu hơn đã có nhưng do Owner gắn, không phải giảng viên:** bảng "danh mục lớp 2" (nhịp, mức hướng dẫn, có nằm sàn không, năng lượng, ý định, vùng chi tiết) mới có **2 bài video và 4 chuỗi Chút**; tối đa 50 mục. Bài đọc có thêm đối tượng, điều kiện trước, dấu hiệu dừng, nhưng đó là bài đọc, không vào Chút. Nhóm bài có phần "guidance" (lợi ích…).
- Kết luận cho câu hỏi của Owner: **lọc được ngay theo vùng và độ dài** (độ dài do hệ thống tính từ thời lượng), nhưng dữ liệu vùng hiện thưa và một phần là đoán; **nhãn sâu để gợi ý chính xác chưa có ở giảng viên**, phải thêm vào form bài chuẩn mới.

## 2. Tiêu chí xong
**Giai đoạn A (làm ngay khi Owner nhắn, không đổi gì học viên thấy ngoài việc sửa lỗi):**
- Tham chiếu Bò mèo trong vùng Lưng phát được trên bản công khai và trên danh mục đi kèm app; Lưng đủ 4 bài trên Preview.
- Một test khóa: mọi tham chiếu bài của mọi chuỗi Chút phải phát được trên **cả hai** nguồn (danh mục đi kèm và fixture mã bài lấy từ bản công khai). Tham chiếu hỏng làm test đỏ.
- Luật R1–R6, chữ đã chốt, màn đau, 3 chạm tới Phát, đồng bộ X3 (9 khóa): không đổi. `npm run check:quick`, `test:unit`, `check:runtime`, `check:ios15`, spec Chút xanh.

**Giai đoạn B (sau khi có bộ bài chuẩn mới; kế hoạch riêng, qua cổng thiết kế):** Chút (quy tắc, mọi học viên) chọn bài từ **kho bài đủ điều kiện** theo vùng, độ dài và nhãn giảng viên khai, nhiều chuỗi hơn, vẫn do Owner bật từng bài.
**Giai đoạn C (sau; kế hoạch riêng):** Chút cho thành viên trả phí tìm bài theo nhãn sâu (lớp 2/3b), cùng bộ nhãn với giai đoạn B.

## 3. Phạm vi sửa
- **Giai đoạn A:** `src/chut/sequences.ts` (sửa tham chiếu Bò mèo), test mới `tests/chut-sequences-resolve.test.mjs` + fixture mã bài (thêm vào `unit` trong `scripts/run-suite.mjs`). Không đổi giao diện.
- **Giai đoạn B và C:** chỉ phác hướng ở mục 4b; chưa sửa gì.
- Mức rủi ro cao nhất: **A = R1** (một tham chiếu dữ liệu và test, không đổi màn hình); **B = R2–R3**, **C = R3** (có AI, nhãn an toàn, ngân sách), đánh giá lại khi lập kế hoạch riêng.
- Thiết kế (cổng [mcy-design-gate](../../.claude/skills/mcy-design-gate/SKILL.md)): A **miễn** (không đổi gì người dùng thấy). B và C **chưa có, vẽ trước**: gồm form bài chuẩn mới của giảng viên, màn Owner bật "cho Chút dùng", và nếu cần phần giải thích gợi ý.
- Hiện trạng: `main` = `8934ee8`, tệp dở của người khác: không (chỉ `tmp/` chưa theo dõi). Hành vi phải giữ: CL1 R1–R6, bản ngắn 2 bài, thẻ mời bạn (X1/X2), đồng bộ X3.

## 4. Cố ý không đụng
- **Không xóa bài, không đụng kho lưu trữ, không đổi trạng thái hiển thị của bài nào**: việc dọn bài cũ và dựng lại bộ bài là của Owner và giảng viên.
- Máy chủ lớp AI (`layer2Catalog.ts`): mỗi vùng một phiên bản chuỗi kèm số giây đã khai; không đổi ở giai đoạn A.
- Luật R1–R6, mọi chữ đã chốt của Chút, màn đau, câu hỏi "Sau tập"; runtime bảo vệ; `content/` đã duyệt.
- Bảng ứng viên chuỗi ở bản kế hoạch trước **bỏ**: Owner sẽ dựng lại bộ bài nên chọn chuỗi bây giờ là chọn trên nội dung sắp thay.

### 4b. Hướng cho giai đoạn B và C (phác, chưa duyệt chi tiết)
- **Khai một lần, dùng hai nơi:** thêm vào form bài chuẩn của giảng viên bộ nhãn cùng từ vựng với danh mục lớp 2 (nhịp, mức hướng dẫn, có nằm sàn không, tư thế gốc ngồi/đứng/nằm, vùng, nhãn hoàn cảnh tối đa 3: ngồi nhiều, người mới, tập trên ghế, nhẹ khớp, trước ngủ, không nằm sàn). Giảng viên khai, Owner rà khi duyệt (phiên bản bất biến, Owner khai báo như hiện nay), nên Owner không phải gắn tay từng bài (hiện là nút thắt: mới 6 mục có nhãn). Giai đoạn B dùng nhãn cho quy tắc; giai đoạn C dùng cho AI trả phí.
- **Giới hạn đã chốt giữ nguyên:** không nhãn tuổi hay y tế; không chẩn đoán; nhãn là "đặc điểm của bài", không phải lời hứa về cơ thể người tập. Nhãn liên quan an toàn (nằm sàn, nhẹ khớp) là **lời giảng viên khai**, Owner phải xác nhận trước khi Chút dùng.
- **Công tắc "cho Chút dùng" theo từng bài** (mặc định tắt), tương tự `ai_eligible` của lớp 2: Chút chỉ chọn từ bài Owner đã bật; bài không còn công khai thì tự rơi khỏi kho.
- **Cách chọn (giai đoạn B, quy tắc):** lọc kho theo vùng và độ dài, rồi chọn 3–4 bài theo vòng xoay có tính tới việc học viên đã tập gì (suy ra từ nhật ký trên máy, không lưu thêm); luật R1–R6 vẫn quyết định vùng. Câu hỏi thiết kế mở: có cần **một bài mở đầu cố định do Owner chọn** cho mỗi vùng để chuỗi luôn có điểm tựa?
- **Giai đoạn C (thành viên trả phí):** danh mục lớp 2 hiện tối đa 50 mục; với bộ bài mới cần quyết định nâng trần hay chọn mục nào vào danh mục; máy chủ lọc theo nhãn trước, AI chỉ chọn trong danh sách đã lọc (đúng nguyên tắc "AI gợi ý, không duyệt"). Cần kế hoạch riêng; ngân sách AI vẫn do Owner quyết, công tắc vẫn tắt.

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| Hôm nay → thẻ Chút → màn phát (vùng Lưng) | Bài thứ 3 của Lưng phát được lại | Khách và tài khoản; 3 chạm tới Phát | test khóa mới + spec `chut-slice1` |
| Bản công khai (staging), tham chiếu bài | Chỉ đọc mã bài | Bài bị rút/ẩn sẽ bị bỏ qua; dưới 2 bài thì chuỗi quay về bản dự phòng `gentle 01 · 10` | `src/chut/sequences.ts` dòng 60 |
| **Việc dọn bài cũ của Owner** | Không do kế hoạch này làm | 15 bài Chút đang dùng nằm trong bộ cũ: `gentle 01, 02, 04, 06, 07, 08, 09, 10, 11, 12, 13, 14, 15, 16` và Bò mèo (`poses 27`). Xóa/ẩn hết thì Chút không còn bài để phát | Mục 11 và 12: danh sách này gửi Owner để **không xóa trước khi có bài thay** |
| Thẻ mời bạn, lớp AI | Không đổi | Vẫn dùng chuỗi hiện có | Mục 4 |
| iOS 15 (INC-001) | Chỉ TypeScript thuần, không API mới | — | `check:ios15` |
| i18n, lưu trữ, schema, Edge | Không đổi ở A | — | — |

## 6. Bảo mật
- Giai đoạn A: không bí mật, bảng, RPC, Edge mới; không dữ liệu mới rời máy. Mã bài lấy từ bản công khai chỉ để so khớp, không thực thi.
- B và C (khi lập kế hoạch): nhãn giảng viên khai là đầu vào không tin cậy, phải qua duyệt Owner trước khi ảnh hưởng gợi ý; không nhãn tuổi/y tế; AI chỉ cho thành viên trả phí, sau các cổng đã có; không gửi dữ liệu tập luyện nhạy cảm ra ngoài hơn mức đã duyệt.

## 7. Hoàn tác
- A: hoàn tác commit đưa Chút về trạng thái hiện tại; không có dữ liệu lưu.

## 8. Các bước
| Bước | Nội dung | Ai làm (agent/mca) | Cỡ |
|---|---|---|---|
| 1 | Sửa tham chiếu Bò mèo + test khóa tham chiếu (viết test trước, thấy đỏ, rồi xanh); `check:quick`, `test:unit`, spec Chút, `check:ios15` | agent | S |
| 2 | Rà soát độc lập, gộp `main` cục bộ, cập nhật `PLAN.md` | điều phối | S |
| 3 | Owner và giảng viên chốt **mẫu bài chuẩn mới** (trường nào bắt buộc); tôi đề xuất danh sách nhãn ở mục 4b làm điểm xuất phát | Owner + agent | M |
| 4 | Kế hoạch giai đoạn B (bảng thiết kế form bài chuẩn, màn Owner bật "cho Chút dùng", quy tắc chọn bài), duyệt rồi mới code | agent + Owner | M |
| 5 | Kế hoạch giai đoạn C (tìm kiếm theo nhãn cho thành viên trả phí) sau khi B chạy | agent + Owner | L |

## 9. Cách thử
1. Sau giai đoạn A, trên Preview hoặc bản local: Hôm nay, chọn "Lưng", xem chuỗi: có Bò mèo ở bài thứ 3, chip ghi 4 bài.
2. Các vùng khác, "Vì sao gợi ý này", màn đau: giống trước.

## 10. Lệnh kiểm
- `npm run check:quick` sau mỗi lần sửa; `npm run check:plan`.
- `npm run test:unit` (gồm test khóa tham chiếu), `npm run check:runtime`, `npm run check:ios15` (tĩnh) trước bàn giao; Playwright (Windows: `MCY_PLAYWRIGHT_CHANNEL=msedge`, `--timeout=90000`): `chut-slice1` và spec Chút liên quan.
- Kiểm thật trên iPhone iOS 15 và Android: **CHƯA CHẠY** nếu chưa làm.

## 11. Rủi ro còn lại
- **Dọn bài cũ trước khi có bài thay làm Chút trống.** Bộ cũ chứa toàn bộ 15 bài Chút đang dùng. Test khóa chỉ báo khi chạy test, không báo cho Owner lúc xóa. Đề xuất: Owner xóa/ẩn bài cũ **sau** khi bài chuẩn mới đã vào bản công khai và Chút đã chuyển sang chúng (giai đoạn B), hoặc giữ lại 15 bài ở mục 5 tới lúc đó.
- Nhãn giảng viên khai có thể sai hoặc thiếu; giai đoạn B phải coi nhãn là đề xuất cần Owner xác nhận, và Chút chỉ dùng bài đã bật.
- Dữ liệu vùng hiện chỉ có ở 12/51 bài; trước khi có bài chuẩn mới, lọc theo vùng sẽ thưa và một phần là đoán theo tên bài.
- Mọi bài rất ngắn (17–67 giây): chuỗi 3–4 bài chỉ 2–3 phút. "Rộng hơn" là đa dạng bài, không phải buổi dài hơn; buổi dài hơn cần quyết định riêng.
- Máy chủ lớp AI vẫn chỉ biết chuỗi cũ; lệch này vô hại khi lớp AI tắt.

## 12. Cần duyệt
1. **Làm giai đoạn A ngay** (sửa Bò mèo + test khóa)? Nhỏ, không đổi giao diện, có ích dù bộ bài được dựng lại.
2. **Thứ tự dọn bài:** Owner giữ nguyên (chưa xóa/ẩn) 15 bài Chút đang dùng ở mục 5 cho tới khi giai đoạn B chuyển Chút sang bài mới. Nếu muốn xóa sớm, báo để đưa Chút sang bài thay thế trước.
3. **Mẫu bài chuẩn mới:** khi Owner làm việc với giảng viên, tôi đưa bản đề xuất danh sách nhãn (mục 4b) để chọn trường bắt buộc. Cần Owner nhắn khi nào bắt đầu.
4. Không có thao tác ra ngoài: không push, deploy, migration hay ghi dữ liệu thật.

## Progress
- [x] 1 Đọc mã, đo bản công khai và bảng nội dung staging, viết kế hoạch (13/12; chưa sửa mã)
- [x] 2 Owner duyệt hướng đi, giữ bốn vùng (13/12)
- [x] 3 Giai đoạn A: sửa Bò mèo + test khóa tham chiếu (Owner đồng ý 13/12; `sequences.ts` tìm bài đã chuyển nhóm; `tests/chut-sequences-resolve.test.mjs` 7 ca; không đổi giao diện)
- [x] 4 Nhãn giảng viên khai: CL3 xong (13/12, đã push, Edge và migration thẻ danh sách đã áp staging). Giai đoạn B: kế hoạch [CL4](../done/2026-12-14-chut-lesson-pool.md) lập 14/12, chờ Owner duyệt hướng và bản vẽ
- [ ] 5 Kế hoạch giai đoạn C (Chút cho thành viên trả phí)
