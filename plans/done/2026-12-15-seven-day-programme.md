<!-- plan-template v1 -->
# Kế hoạch — Chương trình "7 ngày làm quen" (C2)

Trạng thái: **ĐÃ ĐÓNG 20/12/2026** (Owner xác nhận đóng 20/12/2026 (chat), "theo đề xuất"; mọi ô tiến độ đã xong). Lưu ý: chưa thử máy thật (PLAN §5), không phải ô mở. Ghi chú trạng thái cũ ngay dưới đây giữ làm lịch sử: **mã đã làm và kiểm ở máy (15/12/2026), chưa push, chưa thử trên máy thật**; Owner duyệt CP1 và trả lời "Theo đề xuất" mục 12 (15/12). Lập **trước khi sửa code**; đây cũng là phiếu tiếp nhận (intake) theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md). Kiểm bằng `npm run check:plan plans/done/2026-12-15-seven-day-programme.md`.

## 1. Mục tiêu
Cho người học (kể cả khách) một chương trình miễn phí "7 ngày làm quen": mỗi ngày hai bài ngắn lấy từ các bài đã nằm trong danh sách Chút, một trang chương trình bảy dòng, thẻ "Ngày 3 trong 7" ở Hôm nay khi đã bắt đầu, và điểm rủ bạn cùng bắt đầu (N3 của [kế hoạch rủ bạn](../active/2026-12-05-chut-invite-friends.md)). Không thêm buổi tập mới.

Nguồn quyết định: Owner 30/11 (chương trình 7 ngày ghép từ clip sẵn có nằm trong bản 1.0, [PRODUCT_DECISIONS](../../docs/product/PRODUCT_DECISIONS.md)); Owner 15/12 ("Lập kế hoạch và bản vẽ chương trình 7 ngày ngay"). Đặc tả gốc: K2/HV-04 trong [product-ux-review-2026-11-29](../backlog/product-ux-review-2026-11-29.md). **Kế hoạch này chỉ lập kế hoạch và bản vẽ; chưa viết mã giao diện.**

## 2. Tiêu chí xong
- Bản vẽ CP1 trên canvas thiết kế được Owner duyệt (chữ NHÁP thay bằng chữ chốt).
- Một người khách bắt đầu ngày 1 trong tối đa 3 chạm từ Hôm nay hoặc Khám phá; tập hết hai bài thì ngày đó ghi "Đã tập" trên máy; thẻ Hôm nay hiện "Ngày N trong 7".
- Bỏ ngày, tập sai thứ tự, tắt app giữa chừng: không lỗi, không bị nhắc, không có "chuỗi ngày".
- Xong ngày 7: thẻ biến mất, màn cuối có ba lối đi, không đẩy lại.
- Tiến độ chỉ ở `localStorage` trên máy; không đồng bộ, không vào đường dẫn chia sẻ.
- `npm run check:quick`, `npm run test:unit`, `npm run check:ios15`, spec Playwright mới xanh (sau khi có mã; hiện CHƯA CHẠY).

## 3. Phạm vi sửa
- Vùng "Learner app" (một người ghi tại một thời điểm với `src/Prototype.tsx`, `src/prototype.css`) và `src/chut/` (module mới `src/chut/programme.ts` thuần, không import React để chạy được trong test Node; màn mới `src/chut/ProgrammeScreen.tsx`), `src/i18n/` (chuỗi tiếng Việt), `tests/` (test Node cho `programme.ts`, một spec Playwright). Không sửa tệp runtime bảo vệ, không sửa `supabase/`.
- Mức rủi ro cao nhất: R2 theo [review matrix](../../.claude/skills/mcy-change-review/references/review-matrix.md), vì đổi cái người học thấy ở Hôm nay và lưu trạng thái trên máy; không chạm máy chủ, dữ liệu người dùng, đồng ý hay AI.
- Thiết kế (cổng [mcy-design-gate](../../.claude/skills/mcy-design-gate/SKILL.md)): bản vẽ CP1 trên canvas thiết kế, trang "Đề xuất · Trợ lý Chút", **Owner duyệt 15/12/2026** ("Duyệt bản vẽ CP1"); chữ vẫn là NHÁP cho tới khi Owner chốt từng câu.
- Hiện trạng: `main` tại `b51824a` cộng sửa tài liệu chưa commit; không có màn chương trình trong `src` (chỉ nhãn lọc `journey.days7` ở Hành trình, khác nghĩa); tệp đang dở của người khác: không.

### Cách dựng bảy ngày (đề xuất, chờ Owner)
- Mỗi ngày = một vùng của Chút + **hai bài đầu** theo thứ tự danh sách Chút (đúng "bản ngắn" CL1 R2): ngày 1 Cổ và vai, 2 Lưng, 3 Hông và chân, 4 Toàn thân, 5 Cổ và vai (hai bài kế tiếp trong danh sách), 6 Lưng (hai bài kế), 7 Toàn thân (hai bài kế, bài khép lại). Vùng Hông và chân chỉ có ba bài nên chỉ dùng một lần; ngày 5–7 lấy bài thứ 3–4 của vùng đó, vùng thiếu thì lặp bài đầu và ghi rõ.
- Nguồn bài là **danh sách cố định hiện nay** của Chút (`src/chut/sequences.ts`) vì kho CL4 còn rỗng; khi Owner bật "Chút dùng kho bài" và vùng đủ 3 bài thì chương trình đọc từ kho cùng cách Chút đọc, ngày đã tập vẫn giữ (khóa theo số ngày, không theo mã bài). Bài thiếu trong danh mục: dùng bài nhẹ dự phòng của Chút và nói rõ.
- Tổng thời lượng mỗi ngày tính từ danh mục (mục tiêu khoảng 2 phút, hiển thị số thật, không hứa).

## 4. Cố ý không đụng
- Luật gợi ý của Chút, câu hỏi cảm nhận và chữ đã chốt: dùng lại nguyên, không sửa.
- Đồng bộ tiến độ cho tài khoản (cần RPC, migration và đồng ý riêng): để Owner quyết sau, không làm trong kế hoạch này.
- Đo "đi hết 7 ngày" bằng sự kiện ẩn danh: chưa làm, chỉ hỏi Owner ở mục 12.
- Thông báo nhắc, chuỗi ngày liên tiếp, huy hiệu, so sánh người khác: không làm (trái cam kết trung thực và không trách).
- AI, thanh toán, tệp runtime bảo vệ, `src/styles.css`, Supabase.

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| Hôm nay (`Prototype.tsx`) | Thẻ "Ngày N trong 7" nằm dưới gợi ý của Chút, chỉ hiện khi đã bắt đầu và chưa xong | Chút vẫn ở giữa; lối vào "đang đau" vẫn hiện; khách ≤ 3 chạm | Playwright: thẻ không hiện khi chưa bắt đầu và sau ngày 7; ảnh chụp Hôm nay không đổi khi chưa bắt đầu |
| Khám phá | Một thẻ giới thiệu "7 ngày làm quen" | Khám phá lấy video làm trọng tâm: thẻ một dòng, không chiếm chỗ bài | Đối chiếu bản vẽ CP1 |
| Trình phát chuỗi (`src/chut/`) | Dùng lại để chạy hai bài của một ngày | Chuỗi Chút, khóa học: không đổi hành vi | Test hiện có của chuỗi Chút vẫn xanh |
| Lưu trữ cục bộ | Một khóa `mcy.program7.v1`: ngày bắt đầu và ngày xem hết của từng ngày | `practiceLog`, tiến độ phát: khóa riêng, không đụng | Test Node: hỏng/sai định dạng → coi như chưa bắt đầu; xóa dữ liệu trình duyệt → mất, trang nói rõ |
| Rủ bạn (N3) | Một điểm mời sau ngày 1 và một lối ở cuối | Đường dẫn chia sẻ không mang tiến độ | Kế hoạch rủ bạn: chỉ đường dẫn công khai, không dữ liệu cá nhân |
| iOS 15 (INC-001) | Chỉ kỹ thuật đã qua cổng; không `:has()`, `@container`, `.at()`, `structuredClone` | Học viên iPhone cũ | `npm run check:ios15`; iPhone thật CHƯA CHẠY |
| i18n | Chuỗi tiếng Việt mới; tiếng Anh chỉ nháp nội bộ | Bản phát hành chỉ tiếng Việt | Kiểm dấu tiếng Việt trên ảnh chụp |

Xét thêm: trợ năng (nút ≥ 44 px, thứ tự đọc TalkBack: tên ngày, trạng thái, nút; thử TalkBack thật CHƯA CHẠY), điều hướng (dùng `FlowStack`, không router khác), bàn phím (không có ô nhập), web/native (không đổi native).

## 6. Bảo mật
- Không gọi máy chủ, không bí mật, không thư viện mới. Đầu vào duy nhất là `localStorage` của chính máy: phân tích chặt, giá trị lạ → bỏ, không ném lỗi, không đưa vào HTML thô.
- Đường dẫn rủ bạn chỉ chứa địa chỉ công khai của trang chương trình, không chứa tiến độ hay danh tính.
- Trung thực: "Đã tập" = đã xem hết cả hai bài trên máy này, không phải khá hơn; không lời hứa kết quả hay chữ điều trị.

## 7. Hoàn tác
- Một hằng số tắt tính năng (thẻ Hôm nay, thẻ Khám phá và trang đều ẩn); dữ liệu cục bộ vô hại để lại. Gỡ commit là quay về bản trước.

## 8. Các bước
| Bước | Nội dung | Ai làm (agent/mca) | Cỡ |
|---|---|---|---|
| 1 | Vẽ CP1 và gửi Owner duyệt (đã vẽ 15/12) | Claude | S |
| 2 | Owner duyệt hoặc sửa bản vẽ và trả lời mục 12 | Owner | S |
| 3 | `programme.ts` thuần + test Node (ghép ngày, trạng thái, phân tích lưu trữ, hỏng dữ liệu) | agent | S |
| 4 | Trang chương trình + thẻ Hôm nay/Khám phá + chạy một ngày bằng trình phát chuỗi | agent (một người ghi trên `Prototype.tsx`) | M |
| 5 | Điểm rủ bạn N3 sau khi N1/N2 của kế hoạch rủ bạn đã có | agent | S |
| 6 | Spec Playwright, `check:ios15`, rà soát độc lập, báo cáo | agent + người rà | M |

## 9. Cách thử
1. (Sau khi có mã) Mở web ở chế độ khách, mở Khám phá, chạm "Bắt đầu ngày 1", xem hết hai bài; thấy "Đã ghi ngày 1".
2. Về Hôm nay: thẻ "Ngày 2 trong 7" nằm dưới gợi ý của Chút.
3. Mở trang chương trình, tập ngày 4 trước ngày 3: được phép; "Tiếp theo" vẫn là ngày chưa tập đầu danh sách.
4. Xóa dữ liệu trình duyệt: chương trình về trạng thái chưa bắt đầu, không lỗi.

## 10. Lệnh kiểm
- `npm run check:quick`
- `npm run test:unit` (thêm `tests/programme.test.mjs` vào danh sách `unit` trong `scripts/run-suite.mjs`)
- `npm run check:ios15`; `npm run test:runtime` cho spec mới (Windows: `MCY_PLAYWRIGHT_CHANNEL=msedge`, `--timeout=90000`).
- iPhone iOS 15 thật, TalkBack thật: CHƯA CHẠY cho tới khi có người thử.

## 11. Rủi ro còn lại
- Tiến độ chỉ trên máy: đổi máy hoặc xóa dữ liệu là mất; chấp nhận cho 1.0, nói thẳng trên trang.
- Ghép ngày từ danh sách cố định có thể lặp bài ở ngày 5–7 vì vùng Hông và chân chỉ có ba bài; Owner có thể đổi bằng danh sách riêng cho chương trình (cần duyệt).
- `Prototype.tsx` là tệp nóng: chỉ một người ghi tại một thời điểm; cần phối hợp với việc rủ bạn.
- Chưa có đo lường "đi hết 7 ngày": nếu Owner muốn số liệu thì cần quyết định riêng về sự kiện ẩn danh có đồng ý.

## 12. Cần duyệt
1. Duyệt bản vẽ CP1 (lối vào, trang chương trình, tập một ngày, rủ bạn, cuối chương trình, trạng thái) và chữ NHÁP.
2. Cách ghép bảy ngày từ danh sách Chút (mục 3) có đúng ý không, hay Owner muốn tự chọn bài từng ngày?
3. Có đo tỷ lệ đi hết 7 ngày bằng sự kiện ẩn danh có đồng ý không (mặc định: không đo trong lần này)?
4. Có đồng bộ tiến độ cho tài khoản không (mặc định: không, chỉ trên máy; cần migration và RPC riêng nếu có)?
5. Thứ tự với việc rủ bạn: làm N3 cùng đợt chương trình hay sau N1/N2 (đề xuất: sau).

### Ghi chú trả lời 15/12
Owner trả lời "1. Duyệt bản vẽ CP1" rõ ràng. Phần "trả lời 5 mục" nhắc bản vẽ CL3, danh sách nhãn, cảnh báo không chặn và deploy Edge: đó là các mục của kế hoạch CL3 (nhãn cho Chút), không phải 5 câu trên, nên **câu 2–5 ở đây chưa có trả lời**. **Cập nhật: Owner trả lời lại "Theo đề xuất" cho đúng 4 câu này (15/12): ghép ngày như mục 3, không đo, không đồng bộ tài khoản, rủ bạn sau N1/N2 (N1/N2 đã có trên `main`).** Dòng sau là ghi chú cũ: chưa viết mã cho tới khi Owner trả lời lại (hoặc nói "theo đề xuất" cho đúng 4 câu này: ghép ngày như mục 3; không đo; không đồng bộ tài khoản; rủ bạn làm sau N1/N2).

## Progress
- [x] 1 Vẽ CP1 trên canvas thiết kế (15/12)
- [x] 2a Owner duyệt bản vẽ CP1 (15/12)
- [x] 2b Owner trả lời mục 12 câu 2–5: theo đề xuất (15/12)
- [x] 3 `programme.ts` và test Node (22 test, 15/12)
- [x] 4 Trang, thẻ và chạy một ngày (Hôm nay, Khám phá, trình phát chuỗi, màn cuối)
- [x] 5 Điểm rủ bạn N3 (dùng liên kết Chút có sẵn; liên kết riêng "vào 7 ngày" cần việc máy chủ, để sau — xem mục Lệch so với CP1)
- [x] 6 Kiểm, rà soát độc lập, báo cáo (rà soát chỉ ra 3 lỗi mức vừa, đã sửa: sau "Khó chịu hơn" không còn nút ngày tiếp/rủ bạn; không chồng lời mời; một ngày chỉ tính khi đủ 2 bài). Chờ Owner: ngày 7 chữ NHÁP, thử trên máy thật

## Lệch so với CP1 (ghi để Owner biết)
- Lời mời sau ngày 1: bản vẽ CP1 nói bạn mở ra trang chương trình. Làm đúng như vậy cần đường `/tap/` mới, trang tĩnh, ảnh xem trước và chủ đề mới trong Edge `invite-open` (việc máy chủ + trang tĩnh). Bản này dùng liên kết Chút sẵn có (`/tap/co-vai?k=s4&m=…`, không mang tiến độ hay danh tính) và câu mô tả được sửa cho đúng: "Gửi một đường dẫn. Bạn của bạn mở là tập được một bài ngắn, không cần tài khoản." Liên kết riêng "vào 7 ngày" là việc sau, cần Owner quyết.
- Nút "Tập ngày kế" và lời mời chỉ hiện sau khi người học đã trả lời hoặc bỏ qua câu cảm nhận, và không hiện sau "Khó chịu hơn" (cùng quy tắc với chia sẻ/rủ bạn của Chút).
- Bài thay thế (khi thiếu bài trong danh mục): ngày vẫn được tính nếu xem hết đủ hai bài thay thế, có ghi chú rõ cho người học.
