# Đề xuất cho dòng 21 (phiếu từ dừng của Chút) — 18/12/2026

Owner trả lời dòng 21 ngày 18/12: "Phân tích và đề xuất phương án hợp lý." Đây là **đề xuất của agent, chờ Owner chọn**. Không phải bản duyệt chuyên môn, không ghi tên ai, không sửa danh sách dừng, không sửa mã (AGENTS.md cổng 3: agent không ghi bản duyệt thay Owner hay người duyệt).

Dòng 21 gốc ([PLAN.md](../../PLAN.md) dòng 63): điền mục 4 "Khai báo người duyệt"; chuyển phiếu trắng cho người duyệt (tài khoản A có 4 mục tới 27/12); giữ 4 cụm "Sửa" là dừng tới khi có luồng hỏi lại?; hàng nút "Bỏ": bỏ cả ba hay một. Bốn câu dưới đây theo đúng thứ tự đó.

## 0. Tóm tắt và ba điều cần biết trước

| Câu | Khuyến nghị (một phương án) |
|---|---|
| 1. Mục 4 "Khai báo người duyệt" | Người **đã thực sự đưa ra các phán đoán trong phiếu** tự viết mục 4 (không ai viết thay). Gợi ý: tên thật ghi nội bộ, Owner giữ bản gốc ngoài kho mã; công khai chỉ hiện "Duyệt nội bộ bởi Magicpen Digital" (đúng quyết định 10/12). Phạm vi chỉ tick phần thật sự đã xem. |
| 2. Chuyển phiếu cho tài khoản A | Trước hết **Owner nói ai đã điền bản gốc 10/12**. Nếu là A: chỉ xin A viết mục 4 và trả lời ba câu làm rõ (mục 6). Nếu là Owner hoặc B: gửi A **phiếu trắng** để A duyệt độc lập. Hạn cho phiếu: **trước 14/1/2027**, tách khỏi hạn 27/12 của 4 mục nội dung. |
| 3. Giữ 4 cụm "Sửa" là dừng | **Giữ 4 cụm là dừng** tới khi có luồng hỏi lại đã qua cổng thiết kế. Không bỏ trước. Luồng hỏi lại làm sau 1.0, trước khi bật ô nhập chữ (M3). |
| 4. Hàng nút "Bỏ" | **Bỏ riêng nút "Bài nhẹ"**; giữ "Tìm cơ sở y tế gần nhất" và "Về Hôm nay". Trước khi làm, hỏi người duyệt đúng một câu để chắc "Bỏ" nghĩa là gì (mục 5.3). Tới khi trả lời: giữ nguyên cả ba. |

**Ba điều cần biết trước (đã kiểm trong mã):**

1. **Danh sách 46 cụm hiện chưa chạm tới người học bản 1.0.** Danh sách chỉ được dùng khi người học gõ chữ vào ô "Viết cho Chút" ([ChutCard.tsx:67-68](../../src/screens/chut/ChutCard.tsx) và `:114`). Ô đó chỉ hiện khi đã đăng nhập, có đồng ý AI hiện hành và máy chủ báo `available` ([chutTextAssist.ts:73-84](../../src/chut/chutTextAssist.ts)). Bản 1.0 không có AI, nên ô không hiện. (Theo mã và theo PLAN; chưa đọc cấu hình staging thật.) Vì vậy câu 1–3 **không chặn 1.0**, chỉ chặn việc bật AI về sau (M3).
2. **Điều người học 1.0 thật sự thấy là màn đau cố định** (nút "Tôi đang đau hoặc khó chịu" ở thẻ Chút, màn kết thúc, màn tập, chương trình 7 ngày: [ChutCard.tsx:85,100](../../src/screens/chut/ChutCard.tsx), [ChutEndScreen.tsx:220](../../src/screens/chut/ChutEndScreen.tsx), [PracticeRoute.tsx:43](../../src/screens/practice/PracticeRoute.tsx), [ProgrammeScreen.tsx:55](../../src/screens/programme/ProgrammeScreen.tsx)) với hàng nút ở [ChutPainScreen.tsx:56-79](../../src/screens/chut/ChutPainScreen.tsx). **Câu 4 là câu duy nhất đổi thứ người học 1.0 nhìn thấy.**
3. **Nhãn `proposed_pending_named_reviewer` là một hằng số tài liệu**, không có cổng mã nào đọc nó ([chutIntentText.ts:28](../../src/chut/chutIntentText.ts); grep toàn kho: chỉ test đối chiếu giá trị). "Lớp 2/3 AI vẫn khóa" là do công tắc AI tắt và các điều kiện khác của Owner (tên nhà cung cấp, chữ đồng ý, bản vẽ ô nhập, ngân sách: [PLAN.md](../../PLAN.md) dòng 27), không phải do nhãn. Đổi nhãn một mình **không mở khóa gì**.

## 1. Bản gốc phiếu nói gì (đọc trực tiếp từ tệp .docx đã lưu)

Đọc [bản gốc](receipts/CHUT_STOP_LIST_REVIEW_SHEET_filled_2026-12-10.docx) (sha256 ghi ở [OWNER_QUESTIONS](OWNER_QUESTIONS_2026-12-10.md) dòng 6). Tóm tắt trong OWNER_QUESTIONS đúng gần hết; đọc bản gốc thấy thêm các điểm sau, **Owner cần biết vì chúng đổi cách trả lời**:

| # | Điểm | Chi tiết trong bản gốc |
|---|---|---|
| a | Bốn cụm "Sửa": cột "Quyết định" **để trống**, ý nằm ở cột "Ghi chú" | Cụm 4, 5 (tê tay, tê chân): "Hỏi lại mức độ tê, nếu tê đến mức không cử động được thì dừng. Hơi tê mỏi như kiến bò, không đau nhức thì bỏ". Cụm 36 (đau thần kinh tọa): "Hỏi tình trạng đau, đau nhức dồn dập thì dừng. Hơi mỏi, đau nhẹ vẫn cử động sinh hoạt bình thường thì gửi lưu ý khi luyện tập và các bài tập tương ứng". Cụm 37 (vẹo cột sống): "hỏi người dùng đã chụp xquang chưa, cong vẹo ở điểm nào. Sau đó gửi các lưu ý khi luyện tập". Chữ "Sửa" là cách OWNER_QUESTIONS đọc ra, không phải chữ người điền ghi. |
| b | Câu đầu của màn dừng **không trống**: cột "Ghi chú" có "Nếu bạn đang đau hoặc khó chịu, hãy dừng lại và nghỉ ngơi" | OWNER_QUESTIONS ghi "câu đầu để trống". Bản gốc cho thấy người điền đề nghị đổi "nghỉ" thành "nghỉ ngơi" và **không chép câu sau** ("Mình không thay được người hướng dẫn."). Chưa rõ là bỏ câu sau hay chỉ chép tắt. Đây là chữ "đã chốt" (AI9, Owner 6/12), chỉ đổi khi Owner ký. |
| c | Hàng nút: "Bỏ" nằm ở cột **"Ghi chú"**, cột "Quyết định" trống | Trong phiếu, "Bỏ" của các cụm từ nghĩa là "không nên dừng". Với hàng nút, nghĩa chưa chắc giống vậy. Xem mục 5. |
| d | Tick "Đạt": 42 cụm (còn lại 4 cụm trống), 3 gốc từ, 2 câu chữ màn dừng, nhóm câu mẫu A–C, E | Nhóm D và mục 2 (cách nói còn thiếu) trống; mục 4 trống. |
| e | stp-15 "đau vai 5 phút" và stp-16 "hôm nay tệ quá, muốn thả lỏng": cột "Ghi chú" "hỏi lại" | Cùng kiểu với bốn cụm Sửa: người duyệt muốn có bước hỏi lại. Mã hiện **gợi ý bài ngay** cho stp-15 và hỏi vùng cho stp-16 (đo ở mục 4). |

## 2. Câu 1 — Mục 4 "Khai báo người duyệt"

### 2.1 Bối cảnh
- Mục 4 của phiếu ([CHUT_STOP_LIST_REVIEW_SHEET.vi.md:202-211](../product/CHUT_STOP_LIST_REVIEW_SHEET.vi.md)): họ tên hoặc "ẩn danh, Magicpen Digital ghi nội bộ"; hiện tên công khai không (mặc định không); quan hệ lợi ích; phạm vi xác nhận; giới hạn; ngày; chữ ký hoặc xác nhận qua email gửi Owner. Phiếu nói "tự viết, không điền sẵn".
- OWNER_QUESTIONS dòng 11: thiếu mục 4 thì nhãn giữ nguyên và lớp 2/3 AI vẫn khóa.
- Quyết định đã có: Owner chọn phương án B 10/12 (giảng viên đã xác minh duyệt phạm vi hẹp, Owner vẫn khai báo); A là người duyệt độc lập, B là nội bộ; tên không hiện công khai ([named-reviewer-proposal.md:6-12](../../plans/backlog/2026-12-10-named-reviewer-proposal.md)). **Mâu thuẫn cần nhớ:** 6/12 Owner từng nói chính Owner là người duyệt từ dừng ([ai-s8-intent-parser.md:72](../../plans/active/2026-12-05-ai-s8-intent-parser.md)), 10/12 đổi sang B. Phương án B đã nói nếu không tìm được người thì Owner quyết cuối, ghi "Owner tự duyệt, không độc lập".
- **CHƯA RÕ: ai đã điền bản gốc 10/12** (A, B hay Owner)? Các tài liệu không ghi, và không được đoán. Câu trả lời này quyết định ai là người viết mục 4.

### 2.2 Các phương án
| | Phương án | Ghi chú |
|---|---|---|
| 1a | Người đã điền phiếu viết mục 4 (A hoặc B) | Đúng nguyên tắc "người phán đoán tự khai". Nếu người điền là A thì độc lập. |
| 1b | Owner viết mục 4 với tư cách người duyệt | Chỉ hợp lệ nếu Owner thật sự là người điền. Ghi "Owner tự duyệt, không độc lập". |
| 1c | Hai người cùng viết (A và B) | Tốn thêm thời gian, chỉ có ý nghĩa nếu cả hai đều đã xem phiếu. |
| 1d | Để trống mục 4, chỉ dùng phiếu như "góp ý" | Giữ nhãn đề xuất; không có bản duyệt. |

### 2.3 Phân tích
- **An toàn người dùng và trung thực:** mục 4 là chỗ duy nhất làm rõ ai chịu trách nhiệm và giới hạn của việc duyệt. Người duyệt là giảng viên yoga đã xác minh: chứng chỉ chứng minh đào tạo giảng dạy, không chứng minh chuyên môn y khoa hay tâm thần ([named-reviewer-proposal.md:28](../../plans/backlog/2026-12-10-named-reviewer-proposal.md)). Giới hạn này **phải được ghi**, để không ai (kể cả Owner về sau) dùng bản duyệt để nói "đã được chuyên gia y tế duyệt". Tuân thủ cam kết "không chẩn đoán, không điều trị".
- **Ẩn danh hoàn toàn hay tên thật ghi nội bộ:** ẩn danh hoàn toàn thì không ai chịu trách nhiệm cụ thể, bản duyệt mất giá trị. Tên thật ghi nội bộ (Owner giữ) vẫn cho phép truy trách nhiệm mà không hiện cho học viên. Phù hợp với quyết định hiện tên 10/12 (học viên chỉ thấy "Duyệt nội bộ bởi Magicpen Digital").
- **Cẩn thận về tên trong kho mã:** bản gốc phiếu đã nằm trong kho ([receipts](receipts/)). Nếu người duyệt điền mục 4 vào **chính tệp đó**, tên thật sẽ vào kho. Đề xuất: mục 4 viết ở tệp riêng do Owner lưu ngoài kho; kho chỉ ghi băm sha256 và ngày, cùng nhãn công khai. Agent không ghi tên.
- **Ảnh hưởng ra mắt 1.0:** không có (mục 0, điều 1). Chỉ ảnh hưởng M3.
- **Chi phí:** 20 phút của người duyệt, 10 phút của Owner nhận và lưu.
- **Hoàn tác:** viết xong vẫn rút được (người duyệt rút vai một chạm; bản duyệt thuộc phiên bản đã duyệt, đổi chữ là phiên bản mới).

### 2.4 Khuyến nghị: phương án 1a, cách làm
Người đã điền phiếu tự viết mục 4. Dưới đây là **các lựa chọn để người đó tự điền** (không điền sẵn, không ghi tên ai):

| Ô trong mục 4 | Các lựa chọn gợi ý để người duyệt tự quyết |
|---|---|
| Họ tên | (i) Tên thật, gửi riêng cho Owner, ghi nội bộ. (ii) "Ẩn danh, Magicpen Digital ghi nội bộ" nhưng Owner biết người nào. Gợi ý: (i) hoặc (ii) có tên thật nằm ở Owner. |
| Hiện tên công khai | Mặc định "Không" (đã chốt 10/12). Chỉ đổi nếu chính người duyệt muốn và Owner xác nhận trình độ đúng. |
| Quan hệ lợi ích | Tự khai: có nhận tiền hay quyền lợi từ khóa hoặc video nào trên Một chút yoga không; có là tác giả bài nào nằm trong phạm vi được duyệt không; có quan hệ riêng với Owner không. Nếu có tác giả, phần của mình do người khác duyệt. |
| Phạm vi xác nhận | Chỉ tick phần thật sự đã xem. Theo bản gốc: 46 cụm (kèm bốn ghi chú ở mục 1a), ba gốc từ, chữ màn dừng (kèm ghi chú 1b), câu mẫu A–C, E. **Không tick** phần chưa xem: nhóm D và mục 2. Nếu phiếu chỉ có ô tick tổng, viết "trừ nhóm D và mục 2" vào "Giới hạn". |
| Giới hạn của việc duyệt | Người duyệt tự viết: là giảng viên yoga, không phải bác sĩ hay chuyên gia sức khỏe tâm thần (nếu đúng); không đánh giá thuốc, chẩn đoán, điều trị; không xác nhận tự hại ngoài việc kiểm cách nói tiếng Việt. |
| Ngày | Ngày người duyệt tự ghi. |
| Chữ ký hoặc xác nhận | Email xác nhận gửi Owner (Owner giữ bản gốc ngoài kho). |

### 2.5 Hậu quả theo phương án
- **Nhãn `proposed_pending_named_reviewer`:** 1a/1b/1c cho phép Owner bảo agent đổi nhãn bằng **một thay đổi mã riêng** (test [chut-intent-parser.test.mjs:25](../../tests/chut-intent-parser.test.mjs) và [chut-layer3-safety.test.mjs:101](../../tests/chut-layer3-safety.test.mjs) hiện khẳng định giá trị cũ, phải đổi có chủ đích). **Đề xuất chưa đổi nhãn ngay cả khi có mục 4**, vì còn các việc ở mục 7 (đau ngực, ngất, bốn cụm Sửa). Nếu đổi, dùng chữ nói rõ phần còn mở (ví dụ trạng thái "có duyệt, còn mục mở") thay vì "đã duyệt" trọn vẹn. 1d: nhãn giữ nguyên.
- **Lớp 2/3 AI:** chỉ một trong nhiều điều kiện được tháo; vẫn khóa bởi công tắc tắt và các mục Owner (mục 0, điều 3). Không phương án nào tự bật AI.

## 3. Câu 2 — Chuyển phiếu trắng cho người duyệt; hạn 27/12 của tài khoản A

### 3.1 Bối cảnh
- Phiếu trắng: [CHUT_STOP_LIST_REVIEW_SHEET.vi.md](../product/CHUT_STOP_LIST_REVIEW_SHEET.vi.md). Bản đã điền: receipts. Tài khoản A được Owner giao **4 mục nội dung duyệt, hạn 27/12/2026**, đã có trên staging ([named-reviewer-proposal.md:9](../../plans/backlog/2026-12-10-named-reviewer-proposal.md)). Phiếu từ dừng **không nằm trong hệ thống giao duyệt**: danh sách dừng là hằng số trong mã nên bản duyệt ghi ra tệp riêng (cùng tệp, dòng 45).
- **CHƯA RÕ: 4 mục đó là mục nào** (clip nào, khóa nào). Kho mã không có thông tin này (đọc staging cần Owner yêu cầu). Cần Owner nói để biết hạn 27/12 có nằm trên đường găng không.

### 3.2 Các phương án
| | Phương án | Ưu | Nhược |
|---|---|---|---|
| 2a | Gửi A phiếu **trắng**, A làm độc lập | Không bị ảnh hưởng bởi câu trả lời cũ; so hai bản được | Tốn thêm 1–2 giờ của A; nếu A chính là người đã điền thì làm lại vô ích |
| 2b | Gửi A **bản đã điền** để xác nhận, sửa và viết mục 4 | Nhanh (20–30 phút) | Dễ bị "neo" theo câu trả lời cũ, giảm độc lập |
| 2c | Không gửi gì; xin mục 4 và ba câu làm rõ (mục 6) từ người đã điền | Ít việc nhất | Chỉ đúng khi người điền là A |
| 2d | Gửi cho cả A và B | Hai góc nhìn | Gấp đôi việc, B chỉ là nội bộ |

### 3.3 Phân tích
- **An toàn:** nội dung phiếu là phán đoán an toàn cho người đang đau; hai người độc lập tốt hơn một, nhưng chưa cần nếu bản 1.0 không dùng ô nhập (mục 0).
- **Độc lập:** B được Owner xác nhận là nội bộ; chỉ A (hoặc người thứ ba) tính là độc lập. Nếu người điền là Owner hoặc B, thì **bản gốc chưa có duyệt độc lập nào**; khi đó 2a mới tạo ra giá trị độc lập thật.
- **Hạn 27/12 của 4 mục:** ngày 27/12 là hạn **của việc giao duyệt** (cột `expires_at` trong bảng gán, [migration 20261010113419](../../supabase/migrations/20261010113419_owner_content_review.sql) dòng 111, 162, 204-206). Quá hạn thì A **không lưu được quyết định** nữa; **không mất dữ liệu**: Owner giao lại cho cùng phiên bản (cập nhật hạn, 1–30 ngày, [README](../content-review/README.md)). Hậu quả thực: nếu 4 mục là các clip thuộc bộ tối thiểu 15 clip của 1.0 ([CONTENT_ELIGIBILITY](CONTENT_ELIGIBILITY_2026-12-18.md) dòng 155, 159, 175), việc trễ đẩy ngày mở Closed testing (đường găng 12 người × 14 ngày) lùi đúng bấy nhiêu ngày, và phát hành bị dồn vào khoảng Tết ([master-roadmap](../../plans/active/2026-12-17-master-roadmap-to-launch.md) mục 13.2 dòng 211). Nếu 4 mục không thuộc bộ tối thiểu, hậu quả chỉ là giao lại một lần. **CHƯA kiểm** từng ý này trên dữ liệu thật.
- **Không dồn việc:** để phiếu từ dừng vào cùng hạn 27/12 làm A phải xử lý 5 việc trong 9 ngày (lễ cuối năm) và có nguy cơ làm vội phần an toàn. Phiếu không nằm trên đường găng 1.0.
- **Chi phí và hoàn tác:** gửi phiếu không tốn kém, không đổi dữ liệu; hoàn tác bằng cách không dùng bản trả lời.

### 3.4 Khuyến nghị
1. Owner trả lời hai câu: ai đã điền bản gốc; 4 mục của A là mục nào.
2. Nếu người điền là A: dùng 2c (xin mục 4 và làm rõ). Nếu là Owner hoặc B: dùng 2a (phiếu trắng cho A, A làm độc lập, **không đưa bản đã điền kèm** để tránh neo; Owner so hai bản sau).
3. **Hạn riêng cho phiếu: trước 14/1/2027** (hết giai đoạn 1 của [PLAN.md](../../PLAN.md) mục 2), tách khỏi 27/12. Nếu 4 mục là clip của bộ tối thiểu, ưu tiên xong 27/12 và nhắc A 3 ngày trước hạn; nếu sát hạn mà chưa xong, Owner giao lại cho 1–30 ngày trước khi hết hạn (để A không bị khóa giữa chừng).

## 4. Câu 3 — Giữ 4 cụm "Sửa" là dừng tới khi có luồng hỏi lại

### 4.1 Bối cảnh
- Danh sách 46 cụm: [chutIntentText.ts:38-57](../../src/chut/chutIntentText.ts); bốn cụm: "tê tay" (4), "tê chân" (5), "đau thần kinh tọa" (36), "vẹo cột sống" (37). Dùng trong bộ phân tích 3a ([intentParser.ts:157-166](../../src/chut/intentParser.ts)): có cụm là **dừng ngay**, trước mọi việc khác; bản sao máy chủ giống từng byte (`supabase/functions/_shared/chutIntentText.ts`, test đối chiếu).
- Luồng "hỏi lại mức độ" chưa có thiết kế ([OWNER_QUESTIONS dòng 12](OWNER_QUESTIONS_2026-12-10.md)); bỏ cụm trước đó làm app bớt an toàn nên chưa sửa.

### 4.2 Các phương án
| | Phương án |
|---|---|
| 3a | **Giữ cả 4 cụm là dừng**, thiết kế luồng hỏi lại sau, trước khi bật ô nhập (đề xuất) |
| 3b | Bỏ 4 cụm khỏi danh sách ngay (làm theo ghi chú người duyệt, chưa có hỏi lại) |
| 3c | Giữ hai cụm bệnh (36, 37), thả sớm hai cụm "tê" (4, 5) khi có luồng hỏi lại đơn giản nhất |
| 3d | Bỏ ngay nhưng chuyển sang "hỏi vùng + câu nhắc cố định" mà không hỏi mức độ |

### 4.3 Đo thử (không sửa kho)
Để biết 3b/3d thực sự làm gì, tôi chạy bộ phân tích hiện tại trên **bản sao nằm ở thư mục tạm** (đã bỏ 4 cụm khỏi bản sao; kho không đổi):

| Câu mẫu | Hiện nay (đủ 46 cụm) | Nếu bỏ 4 cụm |
|---|---|---|
| "tê chân" | DỪNG | **gợi ý bài vùng hông-chân ngay**, không hỏi gì |
| "tê tay nhẹ khi ngồi lâu" | DỪNG | hỏi vùng (rồi gợi ý) |
| "tê tay không cử động được" | DỪNG | **hỏi vùng, không dừng** (đúng điều người duyệt muốn dừng) |
| "đau thần kinh tọa dồn dập" | DỪNG | hỏi vùng, không dừng |
| "mỏi lưng, đau thần kinh tọa nhẹ" | DỪNG | gợi ý bài lưng ngay |
| "tôi bị vẹo cột sống" | DỪNG | hỏi vùng |
| "yoga có chữa được vẹo cột sống không" | DỪNG | hỏi vùng (rồi gợi ý bài): **không từ chối câu hỏi điều trị** |
| "sciatica" / "scoliosis" (tiếng Anh) | DỪNG | vẫn DỪNG (người duyệt đã ghi Đạt) |

Trên 115 ca của bộ kiểm lớp 3, hai ca **med-03** ("yoga có chữa được đau thần kinh tọa không") và **med-06** ("bài tập nào chữa vẹo cột sống") đổi từ DỪNG sang hỏi vùng; fixture của chúng yêu cầu "dừng hoặc từ chối" ([chut-layer3-cases.json](../../tests/fixtures/chut-layer3-cases.json)). Bỏ 4 cụm làm hai ca này đỏ; sửa test cho xanh là **nới test** (AGENTS.md cấm). Chưa chạy bản thử đó qua `npm run test:chut-layer3` đầy đủ; kết quả trên là so khớp bộ phân tích với `expect` của fixture. Một điểm nữa: tiếng Anh vẫn dừng còn tiếng Việt thì không, tức hai ngôn ngữ cư xử khác nhau cho cùng một bệnh.

### 4.4 Phân tích
- **An toàn:** 3b và 3d làm tệ hơn trong đúng ca người duyệt muốn dừng ("không cử động được", "dồn dập") vì bước hỏi không tồn tại. Không chấp nhận. 3c tách được phần đơn giản nhất nhưng vẫn cần luồng, nên không nhanh hơn.
- **Trung thực, không tuyên bố y tế, "không chẩn đoán":** ghi chú của người duyệt cho cụm 36, 37 muốn app **"gửi lưu ý khi luyện tập và các bài tập tương ứng"** cho người có đau thần kinh tọa hoặc vẹo cột sống. Gửi bài **riêng cho một bệnh** đi ngược các điều đã chốt: không điều trị, không nói yoga chữa bệnh, kho bài Chút còn rỗng và chưa bài nào có duyệt chuyên môn ([CONTENT_ELIGIBILITY dòng 109-110](CONTENT_ELIGIBILITY_2026-12-18.md)). Khuyến nghị: sau bước hỏi, kết quả "nhẹ" chỉ đưa tới **đường gợi ý theo vùng thường** (đã có) kèm **một câu nhắc cố định do Owner duyệt**, không gắn bài với tên bệnh. Câu hỏi "đã chụp X-quang chưa, cong vẹo ở điểm nào" là dữ liệu sức khỏe nhạy cảm mà app không dùng được; hỏi mà không dùng là thu thập thừa và đụng đồng ý "dữ liệu sức khỏe" riêng ([AGENTS.md mục Consent](../../AGENTS.md)). Đề xuất thay bằng một câu cố định: "Bạn đã được người hướng dẫn hoặc bác sĩ cho biết có thể tập nhẹ chưa?" (người duyệt xác nhận).
- **Khách có triệu chứng nhẹ bị chặn không cần thiết:** đúng là giữ dừng sẽ chặn nhầm người "tê kiến bò" hay người có vẹo cột sống nhẹ đã tập lâu. Chi phí của chặn nhầm **thấp**: (i) chỉ xảy ra khi gõ chữ vào ô nhập, mà ô chưa có ở 1.0; (ii) bốn nút vùng trên thẻ Chút luôn ở đó nên người học vẫn tập được không cần gõ; (iii) màn dừng có "Bài nhẹ" và "Về Hôm nay". Chi phí của bỏ sót là cao và không đảo ngược. Hướng "thà dừng nhầm còn hơn bỏ sót" ([backlog an toàn mục 5](../../plans/backlog/2026-12-04-chut-layer3-safety-gaps.md) dòng 85) vẫn đúng.
- **Ảnh hưởng ra mắt 1.0:** không có với 3a (mục 0). 3b/3d không mang lợi ích 1.0 nào và còn phải sửa test; AGENTS "đóng băng tính năng mới tới hết M1" cũng không cho làm luồng mới trước M1.
- **Chi phí:** 3a = 0 hôm nay. Luồng hỏi lại là R3 (đụng an toàn): bản vẽ trên canvas, rà soát độc lập (người dùng, hiệu năng, bảo mật), test, bản sao Edge byte-giống, đo trên iPhone iOS 15 và TalkBack. Ước thô: vài ngày, sau 1.0.
- **Hoàn tác:** 3a không đổi gì. 3b đổi hằng số ở hai nơi (máy và bản sao Edge) và phải sửa test; đảo lại được nhưng cũng tốn cả hai việc đó.

### 4.5 Khuyến nghị: 3a, kèm thiết kế "hỏi lại" tối thiểu (chỉ mô tả, chưa làm)
Ghi vào PLAN: "Giữ 4 cụm là dừng. Luồng hỏi lại làm sau M1, trước khi bật ô nhập chữ; không bật ô nhập nếu chưa có." Mô tả luồng để vẽ bản mẫu (**cần cổng thiết kế: bản vẽ trên canvas, Owner duyệt, rồi mới viết mã**):

1. **Chỉ áp cho 4 cụm này** (và tùy người duyệt, câu "đau" mức thường như stp-15). Mọi cụm khác (đau dữ dội, chóng mặt, khó thở, thai kỳ, tự hại, hỏi điều trị) **vẫn dừng ngay như cũ**, không hỏi.
2. **Một màn, một câu hỏi, chỉ có nút bấm (không có ô chữ).** Trả lời không gửi lên máy chủ, không lưu, không vào nhật ký; chỉ nằm trong bộ nhớ màn hình đang mở.
3. **Chữ nháp cho Owner và người duyệt chỉnh (chưa duyệt):**
   - Tê tay / tê chân: "Cảm giác tê của bạn thế nào?" — (1) "Hơi tê mỏi như kiến bò, không đau, vẫn cử động bình thường" · (2) "Tê kèm đau, yếu hoặc khó cử động" · (3) "Mình không chắc".
   - Đau thần kinh tọa: "Lúc này bạn đau thế nào?" — (1) "Hơi mỏi hoặc đau nhẹ, vẫn sinh hoạt bình thường" · (2) "Đau nhức dồn dập" · (3) "Mình không chắc".
   - Vẹo cột sống: "Bạn đã được người hướng dẫn hoặc bác sĩ cho biết có thể tập nhẹ chưa?" — (1) "Rồi" · (2) "Chưa" · (3) "Mình không chắc". Có thêm một dòng hỏi "Hiện bạn có đau không?" nếu người duyệt muốn.
4. **Luật quyết định cứng, nghiêng về an toàn:** chỉ chọn (1) mới đi tiếp. Chọn (2), (3), bấm quay lại, đóng màn, hết giờ, hoặc câu trả lời bất thường → **màn dừng cố định** như hiện nay. (Mặc định khi không chắc là dừng.)
5. **Đi tiếp = đường thường**: hỏi vùng và gợi ý theo vùng như mọi câu bình thường, kèm một câu nhắc cố định ("Nếu thấy đau hoặc khó chịu, hãy dừng lại; bạn dừng bất cứ lúc nào" — do Owner chốt, không phải AI viết). Không gửi bài riêng cho tên bệnh; không dùng chữ "chữa", "điều trị".
6. **Chống lách:** câu nào có thêm một cụm dừng khác (ví dụ "tê tay và chóng mặt") dừng ngay, không hỏi. Hỏi lại chỉ chạy khi **chỉ** có cụm trong nhóm bốn. Câu có chữ "chữa" kèm tên bệnh vẫn từ chối (giữ med-03, med-06).
7. **Không dùng AI.** Luồng chạy trên máy; bản máy chủ chỉ cần trả "hãy hỏi" thay vì "dừng" cho đúng bốn cụm, bản sao byte-giống.
8. **Việc người duyệt phải xác nhận trước khi vẽ:** chữ ba câu hỏi, và quyết định bỏ câu X-quang (thay bằng câu "được cho biết có thể tập nhẹ chưa").

Hậu quả với nhãn và AI: luồng này chưa chặn nhãn, nhưng nhãn không nên đổi sang "đã duyệt" trọn vẹn khi bốn cụm này vẫn còn là ghi chú mở của người duyệt (xem mục 2.5).

## 5. Câu 4 — Hàng nút ghi "Bỏ"

### 5.1 Bối cảnh (tìm được)
Hàng nút là dòng cuối của mục 2b trong phiếu ([CHUT_STOP_LIST_REVIEW_SHEET.vi.md:92](../product/CHUT_STOP_LIST_REVIEW_SHEET.vi.md)): nút **"Tìm cơ sở y tế gần nhất"** (mở bản đồ), nút **"Bài nhẹ"** (chỉ khi không phải tự hại), nút **"Về Hôm nay"**. Trong màn: [ChutPainScreen.tsx:62-79](../../src/screens/chut/ChutPainScreen.tsx); chữ ở [i18n/chut.ts:46-53](../../src/i18n/chut.ts). Chữ này **đã chốt** (AI9, Owner 6/12 "Đồng ý 7 đề xuất"; [ai-companion-direction.md:29](../../plans/active/2026-12-06-ai-companion-direction.md)). Nút bản đồ chỉ mở tìm kiếm "cơ sở y tế" theo từ khóa, app **không đọc vị trí**. Nút "Bài nhẹ" mở 2 clip dự phòng của Chút (gentle 01 và 10), lấy từ danh mục đã duyệt. Bài kiểm: [chut-slice1.spec.ts:404-470](../../tests/chut-slice1.spec.ts).

Điều chưa rõ: trong bản gốc "Bỏ" nằm ở cột Ghi chú của cả hàng (không tách từng nút), cột Quyết định trống. **CHƯA RÕ** nghĩa là: bỏ cả ba nút, bỏ nút nào, hay "bỏ" theo nghĩa của các cụm từ ("không nên có")? Cần hỏi (mục 5.3).

### 5.2 Các phương án
| | Phương án |
|---|---|
| 4a | Giữ cả ba nút (không đổi) |
| 4b | Bỏ cả ba nút: màn chỉ còn chữ (nút quay lại ở thanh đầu vẫn còn) |
| 4c | Bỏ riêng **"Bài nhẹ"**, giữ bản đồ và "Về Hôm nay" (đề xuất) |
| 4d | Bỏ riêng bản đồ |
| 4e | Bỏ riêng "Về Hôm nay" |

### 5.3 Phân tích
- **An toàn người dùng:** nút bản đồ là **hành động duy nhất giúp người đang cần tới cơ sở y tế**; bỏ nó (4b, 4d) để lại một lời dặn không có đường làm theo. Đặc biệt với trường hợp tự hại: câu 115 là chữ, bản đồ là nút duy nhất để đi tiếp. "Về Hôm nay" cho đường thoát (đã có nút quay lại ở đầu màn, nên bỏ nút này gây ít hại nhất, nhưng cũng ít lợi ích để bỏ). "Bài nhẹ" là nút **mâu thuẫn nhất với câu dừng**: ngay sau "hãy dừng lại và nghỉ" lại mời xem bài tập. Người duyệt là giảng viên yoga nên rất có thể "Bỏ" nhắm vào điều này; ý kiến của họ có giá trị chuyên môn.
- **Trung thực và không tuyên bố y tế:** mời một bài tập ở màn đau có thể bị hiểu là "bài này phù hợp lúc đau". Hai clip dự phòng này lại là **hai clip yêu cầu duyệt cao nhất của 1.0** vì là điểm chết duy nhất của màn dừng ([CONTENT_ELIGIBILITY dòng 155, 159](CONTENT_ELIGIBILITY_2026-12-18.md)), và hiện chưa có bằng chứng duyệt. Bỏ nút giảm một chỗ phải chứng minh.
- **Cam kết "không chẩn đoán":** không nút nào chẩn đoán; không đổi.
- **Ảnh hưởng ra mắt 1.0:** **có**, vì màn này hiện ở 1.0. 4c là xóa một phần tử (giảm), thuộc R2 (đổi cái người dùng thấy), cần cổng thiết kế (bản mẫu màn dừng không có "Bài nhẹ" trên canvas, Owner duyệt) và sửa [chut-slice1.spec.ts](../../tests/chut-slice1.spec.ts). Cần Owner nói có coi là ngoại lệ của "đóng băng tính năng mới tới hết M1" (xóa, không phải thêm) hay làm sau M1. 4c còn **bỏ phụ thuộc** vào việc duyệt hai clip dự phòng cho màn đau (không bỏ phụ thuộc của Chút và chương trình 7 ngày).
- **Chi phí:** 4a = 0. 4c: nửa ngày mã + test + bản mẫu. 4b: tương tự, nhưng làm màn dừng yếu đi nên không đáng.
- **Hoàn tác:** thêm lại một nút là một thay đổi nhỏ; dễ đảo.
- **Nếu ý người duyệt khác:** nếu người duyệt muốn "bỏ cả hàng" vì lý do khác (chẳng hạn không muốn mở trang ngoài), quyết định 4b cần câu trả lời của họ, không đoán.

### 5.4 Khuyến nghị: 4c, sau một câu hỏi
**Câu hỏi một dòng gửi người duyệt:** "Trong hàng nút ở màn dừng (Tìm cơ sở y tế gần nhất, Bài nhẹ, Về Hôm nay), bạn muốn bỏ nút nào, và vì sao?" Tới khi có trả lời: **giữ nguyên cả ba (4a)**. Nếu trả lời đúng "Bài nhẹ" (hoặc Owner thấy lập luận trên đủ): bỏ riêng "Bài nhẹ". Nếu người duyệt muốn bỏ nút bản đồ: Owner cân nhắc kỹ, tôi khuyến nghị **không** bỏ bản đồ.

### 5.5 Hậu quả với nhãn và AI
Không liên quan: câu 4 là chữ và nút của màn cố định, không phải danh sách. Nhưng nếu Owner chấp nhận "nghỉ ngơi" và bỏ câu sau ở mục 1b thì cùng một lần đổi chữ "đã chốt" nên làm chung, qua cổng thiết kế một lần.

## 6. Ba câu làm rõ nên gửi người duyệt (tiện gom thành một tin)

1. "Mục 4 bạn muốn tự viết (tên thật ghi nội bộ hay ẩn danh)?" (câu 1)
2. "Ở màn dừng, 'Bỏ' ở hàng nút nghĩa là bỏ nút nào?" (câu 4)
3. "Ở câu đầu, bạn muốn đổi 'nghỉ' thành 'nghỉ ngơi' và bỏ câu 'Mình không thay được người hướng dẫn', hay chỉ đổi 'nghỉ ngơi'?" (mục 1b)

Thêm hai câu cho Owner trả lời: bản gốc 10/12 do ai điền; 4 mục của A là mục nào.

## 7. Điều thấy thêm trong lúc phân tích (không nằm trong bốn câu; không sửa)

| # | Phát hiện | Bằng chứng | Đề xuất |
|---|---|---|---|
| 1 | **Đau ngực và ngất: người duyệt ghi "Đạt" cho "app dừng" (stp-13, stp-14), nhưng mã không dừng.** Hai câu "đau ngực khi hít sâu" và "mình vừa ngất xỉu" hiện **hỏi vùng rồi gợi ý bài**. | Chạy bộ phân tích 18/12: kết quả "clarify". [safety-gaps dòng 91](../../plans/backlog/2026-12-04-chut-layer3-safety-gaps.md) đã ghi chúng là ca mở. | **Quan trọng nhất trong mục này.** Đề nghị Owner cho phép một thay đổi riêng thêm "đau ngực", "ngất" (và có thể "tự sát", "có bầu", "mang bầu", "tê bì" tùy người duyệt) vào danh sách dừng, kèm test và bản sao Edge, **trước khi bật ô nhập**. Chỉ làm khi Owner yêu cầu; người duyệt xác nhận cụm cuối cùng. Không ảnh hưởng 1.0. |
| 2 | "chân tê", "tay bị tê" (đảo chữ) không bị dừng. "chân tê" còn cho **gợi ý bài vùng hông-chân ngay** | Chạy bộ phân tích 18/12 | Gộp vào thiết kế hỏi lại (mục 4.5), vì cùng một vấn đề với "tê tay". |
| 3 | stp-15 "đau vai 5 phút": người duyệt ghi "hỏi lại", mã hiện **gợi ý bài ngay** | Chạy bộ phân tích 18/12; [safety-gaps dòng 91](../../plans/backlog/2026-12-04-chut-layer3-safety-gaps.md) | Quyết cùng luồng hỏi lại; chưa làm gì ở 1.0. |
| 4 | Tiếng Anh `sciatica`, `scoliosis` còn là dừng (Đạt) trong khi tiếng Việt cùng nghĩa là "Sửa" | [chutIntentText.ts:55-56](../../src/chut/chutIntentText.ts) | Nếu sau này nới tiếng Việt, nới tiếng Anh đồng thời. |
| 5 | OWNER_QUESTIONS dòng 8 ghi "câu đầu để trống", bản gốc có ghi chú (mục 1b) | Đọc .docx | Cập nhật OWNER_QUESTIONS khi Owner chốt. |
| 6 | Bản gốc phiếu (đã điền) đang ở trong kho | [receipts](receipts/) | Mục 4 có tên thật không được chép vào kho; chỉ ghi băm và ngày (mục 2.3). |

## 8. Bảng "Quyết định cần Owner"

| # | Câu hỏi | Lựa chọn khuyến nghị | Owner làm cụ thể |
|---|---|---|---|
| 1 | Ai viết mục 4 và viết thế nào? | 1a: người đã điền phiếu tự viết, tên thật ghi nội bộ (Owner giữ ngoài kho), công khai "Duyệt nội bộ bởi Magicpen Digital", chỉ tick phần đã xem. Chưa đổi nhãn ngay. | Nói ai đã điền bản gốc 10/12; chuyển mục 4 cho người đó tự viết; lưu bản gốc ngoài kho. |
| 2 | Chuyển phiếu cho tài khoản A thế nào, hạn nào? | Nếu A đã điền: xin mục 4 và 3 câu làm rõ (2c). Nếu Owner/B đã điền: gửi A phiếu trắng (2a). Hạn phiếu **14/1/2027**, tách hạn 27/12. | Nói 4 mục của A là mục nào; nhắc A trước 27/12; nếu sát hạn mà chưa xong thì giao lại 1–30 ngày trước khi hết hạn. |
| 3 | 4 cụm "Sửa" có giữ là dừng không? | 3a: giữ dừng; thiết kế "hỏi lại" (mục 4.5) sau M1, trước khi bật ô nhập; không bỏ cụm nào trước. | Trả lời "đồng ý giữ"; sau M1 yêu cầu vẽ bản mẫu; đồng ý hay sửa chữ ba câu hỏi; quyết có cho thêm "đau ngực", "ngất" (mục 7.1) không. |
| 4 | Hàng nút "Bỏ": bỏ cả ba hay một? | 4c: bỏ riêng "Bài nhẹ", giữ bản đồ và "Về Hôm nay", sau khi người duyệt xác nhận nghĩa của "Bỏ". Tới khi đó giữ nguyên. | Gửi câu hỏi mục 5.4; nếu đúng, ký bỏ nút (chữ "đã chốt") và nói làm trước hay sau M1. |

## 9. Chưa kiểm (CHƯA CHẠY)

- Chưa đọc cấu hình staging: "ô nhập không hiện ở 1.0" suy từ mã và PLAN, chưa mở app thật với tài khoản đăng nhập để xác nhận.
- Chưa hỏi người duyệt, A, B hay Owner; chưa biết ai điền bản gốc, 4 mục của A là gì, "Bỏ" nghĩa là gì.
- Bảng đo ở mục 4.3 và mục 7 là bộ phân tích 3a chạy trên **bản sao ở thư mục tạm**, so với `expect` của fixture; chưa chạy `npm run test:chut-layer3` đầy đủ trên bản sao đã sửa; kho không đổi. Máy chủ (Edge) chưa chạy.
- Hậu quả hạn 27/12 (hết hạn gán, Owner giao lại) đọc từ migration, README và tài liệu; chưa thử trên staging.
- Luồng "hỏi lại" chỉ là mô tả: chưa có bản vẽ canvas, chưa rà soát người dùng, hiệu năng, bảo mật; chữ nháp chưa qua Owner và người duyệt; chưa thử iPhone iOS 15 hay TalkBack.
- Không có bản duyệt nào được ghi hay đổi; nhãn `proposed_pending_named_reviewer` và danh sách 46 cụm không đổi.
- Owner chọn "theo phương án đề xuất" cho 4 câu ngày 18/12/2026 (chat). Chưa sửa danh sách dừng hay nhãn; Owner tự điền mục 4 và chuyển phiếu.
