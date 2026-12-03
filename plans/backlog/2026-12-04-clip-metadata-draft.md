# Siêu dữ liệu đề xuất cho 38 clip (NHÁP, chưa duyệt)

Ngày soạn: 2026-12-04. Trạng thái: **đề xuất, chưa duyệt**. Tài liệu này không phải hồ sơ duyệt của Owner hay của người duyệt chuyên môn, và không ghi nhận ai đã duyệt điều gì. Bản máy đọc cùng nội dung: [2026-12-04-clip-metadata-draft.json](2026-12-04-clip-metadata-draft.json).

## 1. Đọc điều này trước

- **Người soạn không xem được video và không nghe được lời hướng dẫn.** Chỉ có: id khóa và id bài, tiêu đề, thời lượng (từ `src/courses/freeCourses.ts`), tên và lưu ý của khóa, và hiểu biết chung về tên tư thế yoga. Mô tả của mọi clip trong mã là cùng một câu chung, nên không cho thêm thông tin riêng.
- Vì vậy mọi nhãn là **suy ra từ chữ**, không phải quan sát. Mỗi nhãn ghi nguồn ở bảng "Nguồn của từng nhãn". Có bốn nguồn: (1) tiêu đề nêu thẳng vùng hoặc tư thế; (2) tiêu đề cộng với tên tư thế yoga phổ biến, người soạn suy ra; (3) tên khóa và lưu ý của khóa (cho chuỗi tư thế); (4) tiêu đề chung, không nêu gì.
- **`aiEligible` = false cho cả 38 clip.** Chỉ người duyệt chuyên môn được bật, sau khi xem video. Trường này là đề xuất mới, hiện chưa có trong hợp đồng `practiceContract.ts`.
- **Cả 38 clip đều cần người xem video để xác nhận.** Clip độ chắc thấp (24 clip) xếp ưu tiên trước. Độ chắc "cao" chỉ có nghĩa tiêu đề rõ ràng, không có nghĩa đã được kiểm.
- Không có câu nào trong tài liệu khẳng định bài tập điều trị, chữa hay giảm đau. Cột "Thận trọng" chỉ là câu trung lập về ai nên cân nhắc hoặc hỏi người có chuyên môn; người duyệt chuyên môn viết lại hoặc bỏ nếu cần.
- Lưu ý chung cho mọi clip (không lặp lại ở từng dòng): dừng nếu đau tăng, tê, choáng hoặc khó thở; video không thay thế người hướng dẫn trực tiếp.

## 2. Khớp với hợp đồng hiện có

| Trường đề xuất | Lấy từ | Ghi chú |
|---|---|---|
| Vùng cơ thể | `BodyRegionCode` trong `src/bodyRegions.ts` (cũng là regex `REGION` trong `practiceContract.ts`) | Dùng `_unspecified` vì chưa biết trái hay phải. Bộ mã **không có mã cho hông, đùi, bắp chân, toàn thân**; xem mục 5. |
| Mức (nhẹ / vừa) | Chưa có trong hợp đồng | Là nhãn nội bộ mới. Hợp đồng chỉ có `pace` (slow, steady) và `suitableEnergy`. |
| Nhịp | `pace`: slow hoặc steady | Đoán từ tên bài; độ chắc thấp. |
| Nằm sàn | `floorContact` (true, false) | `?` nghĩa là không đoán được; hợp đồng cần true hoặc false, người duyệt phải điền. |
| Năng lượng phù hợp | `suitableEnergy` (5 giá trị `PracticeContext.energy`) | Quy ước đề xuất: mức nhẹ đi với Rất thấp, Thấp, Bình thường; mức vừa đi với Bình thường, Khá ổn, Tràn đầy. Hợp đồng ghi đây là dữ liệu xếp hạng, không phải bộ lọc cứng, không phải khẳng định sức khỏe. |
| Ý định | `intents` (Thả lỏng, Bắt nhịp, Tập trung) | Đoán theo tên bài. |
| Thời lượng | `durationSeconds` | Đổi từ chuỗi "m:ss" của mã, số thật. |
| `guidance` (more / less) | `guidance` | Phụ thuộc lời hướng dẫn trong video, người soạn không nghe được: **null cho cả 38**. |
| `aiEligible` | Mới | false cho cả 38. |
| `eligibility.bodyStatuses` | `eligibility` | Không điền theo từng clip. Hàm `eligibleSessions` đã loại trạng thái reported, uncertain, tired, uncomfortable; người duyệt quyết các trạng thái còn lại. |

Hai khác biệt với hợp đồng cần Owner biết: (a) `PracticeSession` là một **buổi tập có các phần (hình, chữ, âm thanh), bằng chứng duyệt và mã băm phiên bản**, còn 38 clip là video YouTube riêng lẻ; siêu dữ liệu ở đây chỉ là đầu vào cho việc ghép thành buổi, chưa phải buổi. (b) `reviewedPracticeCatalog` hiện rỗng có chủ đích; tài liệu này không điền gì vào đó.

## 3. Bảng 38 clip

Cột: mã clip = `khóa/bài`; vùng = `BodyRegionCode` đề xuất (`_u` = `_unspecified`, chưa rõ trái/phải); Chút = vùng của 4 chip hiện có; nằm sàn `?` = không đoán được từ tiêu đề. `aiEligible` = **false cho cả 38** (cột không in lại, xem JSON). Độ chắc: cao = tiêu đề nêu thẳng vùng hoặc tư thế; thấp = suy đoán hoặc tiêu đề quá chung.

| Mã | Tiêu đề (thật) | Giây | Vùng đề xuất | Chút | Mức | Nhịp | Sàn | Năng lượng phù hợp | Ý định | Tư thế / chủ đề | Thận trọng | Độ chắc | Xem video |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| gentle/01 | 01 · Thư giãn nhẹ | 43 (0:43) | (không có mã: toàn thân) | Toàn thân | nhẹ | chậm | ? | Rất thấp, Thấp, Bình thường | Thả lỏng | Thư giãn nhẹ, toàn thân | Chưa xác định được điểm cần thận trọng riêng của bài này; áp dụng lưu ý chung của khóa. | thấp | có, ưu tiên |
| gentle/02 | 02 · Kéo giãn gân kheo nhẹ | 64 (1:04) | (không có mã: mặt sau đùi (gân kheo); bộ mã vùng không có đùi) | Hông và chân | nhẹ | chậm | ? | Rất thấp, Thấp, Bình thường | Thả lỏng | Kéo giãn mặt sau đùi nhẹ | Mặt sau đùi: người đang đau hoặc mới chấn thương vùng này nên giữ biên độ nhỏ. Lưng: người đang đau lưng, có bệnh cột sống hoặc loãng xương nên hỏi người có chuyên môn trước khi tập. | cao | có |
| gentle/03 | 03 · Chuyển động toàn thân | 53 (0:53) | (không có mã: toàn thân) | Toàn thân | nhẹ | chậm | ? | Rất thấp, Thấp, Bình thường | Bắt nhịp | Chuyển động toàn thân | Chưa xác định được điểm cần thận trọng riêng của bài này; áp dụng lưu ý chung của khóa. | thấp | có, ưu tiên |
| gentle/04 | 04 · Chuyển động lưng dưới | 36 (0:36) | lower_back | Lưng | nhẹ | chậm | ? | Rất thấp, Thấp, Bình thường | Thả lỏng | Chuyển động vùng lưng dưới | Lưng: người đang đau lưng, có bệnh cột sống hoặc loãng xương nên hỏi người có chuyên môn trước khi tập. | cao | có |
| gentle/05 | 05 · Chuyển động lưng dưới · bài ngắn | 60 (1:00) | lower_back | Lưng | nhẹ | chậm | ? | Rất thấp, Thấp, Bình thường | Thả lỏng | Chuyển động vùng lưng dưới (bài dài hơn bài 04) | Lưng: người đang đau lưng, có bệnh cột sống hoặc loãng xương nên hỏi người có chuyên môn trước khi tập. | cao | có |
| gentle/06 | 06 · Chuyển động cổ và lưng trên | 17 (0:17) | neck, upper_back | Cổ và vai, Lưng | nhẹ | chậm | ? | Rất thấp, Thấp, Bình thường | Thả lỏng | Chuyển động cổ và lưng trên | Cổ: người đang đau hoặc có vấn đề ở cổ nên giữ biên độ nhỏ và hỏi người có chuyên môn trước khi tập. | cao | có |
| gentle/07 | 07 · Chuyển động cổ và lưng trên · bài ngắn | 20 (0:20) | neck, upper_back | Cổ và vai, Lưng | nhẹ | chậm | ? | Rất thấp, Thấp, Bình thường | Thả lỏng | Chuyển động cổ và lưng trên (bài ngắn) | Cổ: người đang đau hoặc có vấn đề ở cổ nên giữ biên độ nhỏ và hỏi người có chuyên môn trước khi tập. | cao | có |
| gentle/08 | 08 · Nhón gót đứng · bài thực hành chân | 37 (0:37) | foot_u | Hông và chân | nhẹ | vừa | không | Rất thấp, Thấp, Bình thường | Tập trung | Nhón gót khi đứng, thực hành chân | Cần giữ thăng bằng: người hay choáng hoặc đang mệt nên tập gần tường hoặc ghế, hoặc chọn bài khác. | thấp | có, ưu tiên |
| gentle/09 | 09 · Giãn cơ nhẹ | 45 (0:45) | (không có mã: không rõ vùng) | Toàn thân | nhẹ | chậm | ? | Rất thấp, Thấp, Bình thường | Thả lỏng | Giãn cơ nhẹ (không nêu vùng) | Chưa xác định được điểm cần thận trọng riêng của bài này; áp dụng lưu ý chung của khóa. | thấp | có, ưu tiên |
| gentle/10 | 10 · Chuyển động nhẹ toàn thân | 34 (0:34) | (không có mã: toàn thân) | Toàn thân | nhẹ | chậm | ? | Rất thấp, Thấp, Bình thường | Thả lỏng, Bắt nhịp | Chuyển động nhẹ toàn thân | Chưa xác định được điểm cần thận trọng riêng của bài này; áp dụng lưu ý chung của khóa. | thấp | có, ưu tiên |
| gentle/11 | 11 · Chuyển động vùng cổ | 22 (0:22) | neck | Cổ và vai | nhẹ | chậm | ? | Rất thấp, Thấp, Bình thường | Thả lỏng | Chuyển động vùng cổ | Cổ: người đang đau hoặc có vấn đề ở cổ nên giữ biên độ nhỏ và hỏi người có chuyên môn trước khi tập. | cao | có |
| gentle/12 | 12 · Chuyển động hông và chân | 25 (0:25) | glute_u | Hông và chân | nhẹ | chậm | ? | Rất thấp, Thấp, Bình thường | Thả lỏng | Chuyển động hông và chân | Gối: người đang đau gối hoặc mới chấn thương gối nên cân nhắc, vì bài có thể quỳ hoặc gập gối. | thấp | có, ưu tiên |
| gentle/13 | 13 · Chuyển động nhẹ toàn thân | 30 (0:30) | (không có mã: toàn thân) | Toàn thân | nhẹ | chậm | ? | Rất thấp, Thấp, Bình thường | Thả lỏng, Bắt nhịp | Chuyển động nhẹ toàn thân | Chưa xác định được điểm cần thận trọng riêng của bài này; áp dụng lưu ý chung của khóa. | thấp | có, ưu tiên |
| gentle/14 | 14 · Mở vai khi nằm nghiêng | 58 (0:58) | shoulder_u | Cổ và vai | nhẹ | chậm | có | Rất thấp, Thấp, Bình thường | Thả lỏng | Mở vai khi nằm nghiêng | Vai: người đang đau hoặc từng chấn thương vai nên chọn biên độ thấp hơn video hoặc hỏi người có chuyên môn. Có nằm hoặc ngồi sàn: người khó xuống hoặc đứng lên từ sàn nên cân nhắc. | cao | có |
| gentle/15 | 15 · Chuyển động cột sống | 50 (0:50) | upper_back, lower_back | Lưng | nhẹ | chậm | ? | Rất thấp, Thấp, Bình thường | Thả lỏng | Chuyển động cột sống | Lưng: người đang đau lưng, có bệnh cột sống hoặc loãng xương nên hỏi người có chuyên môn trước khi tập. | thấp | có, ưu tiên |
| gentle/16 | 16 · Lăn lưng với vòng | 28 (0:28) | upper_back, lower_back | Lưng | nhẹ | chậm | có | Rất thấp, Thấp, Bình thường | Thả lỏng | Lăn lưng với vòng | Lưng: người đang đau lưng, có bệnh cột sống hoặc loãng xương nên hỏi người có chuyên môn trước khi tập. Có dụng cụ (vòng): người chưa có dụng cụ cần xem video để biết cách thay thế, nếu có. Có nằm hoặc ngồi sàn: người khó xuống hoặc đứng lên từ sàn nên cân nhắc. | thấp | có, ưu tiên |
| gentle/17 | 17 · Chuyển động nhẹ · bài 17 | 23 (0:23) | (không có mã: không rõ vùng) | — | nhẹ | chậm | ? | Rất thấp, Thấp, Bình thường | Thả lỏng | Không rõ (tiêu đề chỉ có số bài) | Chưa xác định được điểm cần thận trọng riêng của bài này; áp dụng lưu ý chung của khóa. | thấp | có, ưu tiên |
| gentle/18 | 18 · Chuyển động nhẹ · bài 18 | 27 (0:27) | (không có mã: không rõ vùng) | — | nhẹ | chậm | ? | Rất thấp, Thấp, Bình thường | Thả lỏng | Không rõ (tiêu đề chỉ có số bài) | Chưa xác định được điểm cần thận trọng riêng của bài này; áp dụng lưu ý chung của khóa. | thấp | có, ưu tiên |
| poses/19 | Quỳ gối ngả sau | 24 (0:24) | knee_u, lower_back | Lưng, Hông và chân | vừa | vừa | có | Bình thường, Khá ổn, Tràn đầy | Tập trung | Quỳ gối, ngả người ra sau | Tư thế ngả sau: người có vấn đề ở cổ, lưng, huyết áp hoặc đang mang thai nên hỏi người có chuyên môn. Gối: người đang đau gối hoặc mới chấn thương gối nên cân nhắc, vì bài có thể quỳ hoặc gập gối. Cổ: người đang đau hoặc có vấn đề ở cổ nên giữ biên độ nhỏ và hỏi người có chuyên môn trước khi tập. | cao | có |
| poses/20 | Rắn hổ mang · phiên bản nhẹ | 35 (0:35) | lower_back, upper_back | Lưng | nhẹ | chậm | có | Rất thấp, Thấp, Bình thường | Thả lỏng | Rắn hổ mang, phiên bản nhẹ (nằm sấp, nâng thân trên) | Tư thế ngả sau: người có vấn đề ở cổ, lưng, huyết áp hoặc đang mang thai nên hỏi người có chuyên môn. Lưng: người đang đau lưng, có bệnh cột sống hoặc loãng xương nên hỏi người có chuyên môn trước khi tập. Cổ tay: người đang đau cổ tay nên cân nhắc, vì bài có thể đặt trọng lượng lên tay. Có nằm hoặc ngồi sàn: người khó xuống hoặc đứng lên từ sàn nên cân nhắc. | cao | có |
| poses/21 | Rắn hổ mang | 49 (0:49) | lower_back, upper_back | Lưng | vừa | vừa | có | Bình thường, Khá ổn, Tràn đầy | Tập trung | Rắn hổ mang (nằm sấp, nâng thân trên) | Tư thế ngả sau: người có vấn đề ở cổ, lưng, huyết áp hoặc đang mang thai nên hỏi người có chuyên môn. Lưng: người đang đau lưng, có bệnh cột sống hoặc loãng xương nên hỏi người có chuyên môn trước khi tập. Cổ tay: người đang đau cổ tay nên cân nhắc, vì bài có thể đặt trọng lượng lên tay. Có nằm hoặc ngồi sàn: người khó xuống hoặc đứng lên từ sàn nên cân nhắc. | cao | có |
| poses/22 | Quạ thấp | 39 (0:39) | forearm_wrist_u, hand_u | — | vừa | vừa | ? | Bình thường, Khá ổn, Tràn đầy | Tập trung | Quạ thấp (có thể là tư thế chống tay giữ thăng bằng; tên gọi chưa chắc) | Cổ tay: người đang đau cổ tay nên cân nhắc, vì bài có thể đặt trọng lượng lên tay. Cần giữ thăng bằng: người hay choáng hoặc đang mệt nên tập gần tường hoặc ghế, hoặc chọn bài khác. | thấp | có, ưu tiên |
| poses/23 | Hoang dã cao | 53 (0:53) | shoulder_u, upper_back | Cổ và vai, Lưng | vừa | vừa | ? | Bình thường, Khá ổn, Tràn đầy | Tập trung | Hoang dã cao (có thể là 'wild thing': mở vai và ngực; tên gọi chưa chắc) | Vai: người đang đau hoặc từng chấn thương vai nên chọn biên độ thấp hơn video hoặc hỏi người có chuyên môn. Tư thế ngả sau: người có vấn đề ở cổ, lưng, huyết áp hoặc đang mang thai nên hỏi người có chuyên môn. Cổ tay: người đang đau cổ tay nên cân nhắc, vì bài có thể đặt trọng lượng lên tay. | thấp | có, ưu tiên |
| poses/24 | Đứng lên, giữ lưng thẳng | 38 (0:38) | (không có mã: không rõ vùng) | Toàn thân | nhẹ | vừa | không | Rất thấp, Thấp, Bình thường | Bắt nhịp | Đứng lên, giữ lưng thẳng | Cần giữ thăng bằng: người hay choáng hoặc đang mệt nên tập gần tường hoặc ghế, hoặc chọn bài khác. | thấp | có, ưu tiên |
| poses/25 | Chó úp mặt · biến thể V ngược | 53 (0:53) | shoulder_u, forearm_wrist_u | Cổ và vai, Hông và chân | vừa | vừa | có | Bình thường, Khá ổn, Tràn đầy | Tập trung | Chó úp mặt, biến thể chữ V ngược | Đầu thấp hơn tim: người có huyết áp bất thường, vấn đề về mắt hoặc tai trong nên hỏi người có chuyên môn. Cổ tay: người đang đau cổ tay nên cân nhắc, vì bài có thể đặt trọng lượng lên tay. Vai: người đang đau hoặc từng chấn thương vai nên chọn biên độ thấp hơn video hoặc hỏi người có chuyên môn. Mặt sau đùi: người đang đau hoặc mới chấn thương vùng này nên giữ biên độ nhỏ. | cao | có |
| poses/26 | Trường tấn cao | 46 (0:46) | knee_u, glute_u | Hông và chân | vừa | vừa | không | Bình thường, Khá ổn, Tràn đầy | Tập trung | Trường tấn cao (tư thế đứng chân rộng hoặc chân trước chân sau) | Gối: người đang đau gối hoặc mới chấn thương gối nên cân nhắc, vì bài có thể quỳ hoặc gập gối. Cần giữ thăng bằng: người hay choáng hoặc đang mệt nên tập gần tường hoặc ghế, hoặc chọn bài khác. | thấp | có, ưu tiên |
| poses/27 | Bò mèo | 35 (0:35) | upper_back, lower_back, neck | Lưng, Cổ và vai | nhẹ | chậm | có | Rất thấp, Thấp, Bình thường | Thả lỏng | Bò mèo (chống bốn điểm, gập và duỗi cột sống) | Cổ tay: người đang đau cổ tay nên cân nhắc, vì bài có thể đặt trọng lượng lên tay. Gối: người đang đau gối hoặc mới chấn thương gối nên cân nhắc, vì bài có thể quỳ hoặc gập gối. Lưng: người đang đau lưng, có bệnh cột sống hoặc loãng xương nên hỏi người có chuyên môn trước khi tập. | cao | có |
| poses/28 | Bánh xe thấp | 54 (0:54) | lower_back, shoulder_u, forearm_wrist_u | Lưng, Cổ và vai | vừa | vừa | có | Bình thường, Khá ổn, Tràn đầy | Tập trung | Bánh xe thấp (ngả sau, chống tay; mức 'thấp' chưa rõ) | Tư thế ngả sau: người có vấn đề ở cổ, lưng, huyết áp hoặc đang mang thai nên hỏi người có chuyên môn. Cổ tay: người đang đau cổ tay nên cân nhắc, vì bài có thể đặt trọng lượng lên tay. Vai: người đang đau hoặc từng chấn thương vai nên chọn biên độ thấp hơn video hoặc hỏi người có chuyên môn. Cổ: người đang đau hoặc có vấn đề ở cổ nên giữ biên độ nhỏ và hỏi người có chuyên môn trước khi tập. Đầu thấp hơn tim: người có huyết áp bất thường, vấn đề về mắt hoặc tai trong nên hỏi người có chuyên môn. | thấp | có, ưu tiên |
| poses/29 | Đầu bò | 48 (0:48) | shoulder_u, glute_u, knee_u | Cổ và vai, Hông và chân | vừa | vừa | có | Bình thường, Khá ổn, Tràn đầy | Tập trung | Đầu bò (ngồi, chéo chân, tay sau lưng; tên gọi chưa chắc) | Vai: người đang đau hoặc từng chấn thương vai nên chọn biên độ thấp hơn video hoặc hỏi người có chuyên môn. Gối: người đang đau gối hoặc mới chấn thương gối nên cân nhắc, vì bài có thể quỳ hoặc gập gối. Có nằm hoặc ngồi sàn: người khó xuống hoặc đứng lên từ sàn nên cân nhắc. | thấp | có, ưu tiên |
| poses/30 | Chó ba chân | 33 (0:33) | shoulder_u, forearm_wrist_u | Cổ và vai, Hông và chân | vừa | vừa | có | Bình thường, Khá ổn, Tràn đầy | Tập trung | Chó ba chân (chó úp mặt, nhấc một chân) | Đầu thấp hơn tim: người có huyết áp bất thường, vấn đề về mắt hoặc tai trong nên hỏi người có chuyên môn. Cổ tay: người đang đau cổ tay nên cân nhắc, vì bài có thể đặt trọng lượng lên tay. Vai: người đang đau hoặc từng chấn thương vai nên chọn biên độ thấp hơn video hoặc hỏi người có chuyên môn. Cần giữ thăng bằng: người hay choáng hoặc đang mệt nên tập gần tường hoặc ghế, hoặc chọn bài khác. | cao | có |
| poses/31 | Chiến binh II | 47 (0:47) | knee_u, glute_u, shoulder_u | Hông và chân | vừa | vừa | không | Bình thường, Khá ổn, Tràn đầy | Tập trung | Chiến binh II (đứng, chân rộng, tay dang ngang) | Gối: người đang đau gối hoặc mới chấn thương gối nên cân nhắc, vì bài có thể quỳ hoặc gập gối. Cần giữ thăng bằng: người hay choáng hoặc đang mệt nên tập gần tường hoặc ghế, hoặc chọn bài khác. | cao | có |
| sequences/32 | Chuỗi tư thế cơ bản · bài 32 | 22 (0:22) | (không có mã: toàn thân hoặc nhiều tư thế nối nhau; chưa rõ) | — | vừa | vừa | ? | Bình thường, Khá ổn, Tràn đầy | Bắt nhịp | Một đoạn của chuỗi tư thế cơ bản (thứ tự và nội dung đoạn chưa biết) | Cần giữ thăng bằng: người hay choáng hoặc đang mệt nên tập gần tường hoặc ghế, hoặc chọn bài khác. | thấp | có, ưu tiên |
| sequences/33 | Chuỗi tư thế cơ bản · bài 33 | 21 (0:21) | (không có mã: toàn thân hoặc nhiều tư thế nối nhau; chưa rõ) | — | vừa | vừa | ? | Bình thường, Khá ổn, Tràn đầy | Bắt nhịp | Một đoạn của chuỗi tư thế cơ bản (thứ tự và nội dung đoạn chưa biết) | Cần giữ thăng bằng: người hay choáng hoặc đang mệt nên tập gần tường hoặc ghế, hoặc chọn bài khác. | thấp | có, ưu tiên |
| sequences/34 | Chuỗi tư thế cơ bản · bài 34 | 21 (0:21) | (không có mã: toàn thân hoặc nhiều tư thế nối nhau; chưa rõ) | — | vừa | vừa | ? | Bình thường, Khá ổn, Tràn đầy | Bắt nhịp | Một đoạn của chuỗi tư thế cơ bản (thứ tự và nội dung đoạn chưa biết) | Cần giữ thăng bằng: người hay choáng hoặc đang mệt nên tập gần tường hoặc ghế, hoặc chọn bài khác. | thấp | có, ưu tiên |
| sequences/35 | Chuỗi tư thế cơ bản · bài 35 | 19 (0:19) | (không có mã: toàn thân hoặc nhiều tư thế nối nhau; chưa rõ) | — | vừa | vừa | ? | Bình thường, Khá ổn, Tràn đầy | Bắt nhịp | Một đoạn của chuỗi tư thế cơ bản (thứ tự và nội dung đoạn chưa biết) | Cần giữ thăng bằng: người hay choáng hoặc đang mệt nên tập gần tường hoặc ghế, hoặc chọn bài khác. | thấp | có, ưu tiên |
| sequences/36 | Chuỗi tư thế cơ bản · bài 36 | 21 (0:21) | (không có mã: toàn thân hoặc nhiều tư thế nối nhau; chưa rõ) | — | vừa | vừa | ? | Bình thường, Khá ổn, Tràn đầy | Bắt nhịp | Một đoạn của chuỗi tư thế cơ bản (thứ tự và nội dung đoạn chưa biết) | Cần giữ thăng bằng: người hay choáng hoặc đang mệt nên tập gần tường hoặc ghế, hoặc chọn bài khác. | thấp | có, ưu tiên |
| sequences/37 | Chuỗi tư thế cơ bản · bài 37 | 21 (0:21) | (không có mã: toàn thân hoặc nhiều tư thế nối nhau; chưa rõ) | — | vừa | vừa | ? | Bình thường, Khá ổn, Tràn đầy | Bắt nhịp | Một đoạn của chuỗi tư thế cơ bản (thứ tự và nội dung đoạn chưa biết) | Cần giữ thăng bằng: người hay choáng hoặc đang mệt nên tập gần tường hoặc ghế, hoặc chọn bài khác. | thấp | có, ưu tiên |
| sequences/38 | Chuỗi tư thế cơ bản · bài 38 | 18 (0:18) | (không có mã: toàn thân hoặc nhiều tư thế nối nhau; chưa rõ) | — | vừa | vừa | ? | Bình thường, Khá ổn, Tràn đầy | Bắt nhịp | Một đoạn của chuỗi tư thế cơ bản (thứ tự và nội dung đoạn chưa biết) | Cần giữ thăng bằng: người hay choáng hoặc đang mệt nên tập gần tường hoặc ghế, hoặc chọn bài khác. | thấp | có, ưu tiên |

### Nguồn của từng nhãn

Mỗi nhãn được gán theo một trong bốn nguồn. Cột nguồn theo clip:

| Mã | Nguồn |
|---|---|
| gentle/01 | tiêu đề chung, không nêu vùng hay tư thế |
| gentle/02 | tiêu đề |
| gentle/03 | tiêu đề chung, không nêu vùng hay tư thế |
| gentle/04 | tiêu đề |
| gentle/05 | tiêu đề |
| gentle/06 | tiêu đề |
| gentle/07 | tiêu đề |
| gentle/08 | tiêu đề + tên tư thế yoga phổ biến (người soạn suy ra, chưa xem video) |
| gentle/09 | tiêu đề chung, không nêu vùng hay tư thế |
| gentle/10 | tiêu đề chung, không nêu vùng hay tư thế |
| gentle/11 | tiêu đề |
| gentle/12 | tiêu đề |
| gentle/13 | tiêu đề chung, không nêu vùng hay tư thế |
| gentle/14 | tiêu đề |
| gentle/15 | tiêu đề (cột sống gồm cả lưng trên và dưới, người soạn chưa biết bài tập vào đoạn nào) |
| gentle/16 | tiêu đề + tên tư thế yoga phổ biến (người soạn suy ra, chưa xem video) |
| gentle/17 | tiêu đề chung, không nêu vùng hay tư thế |
| gentle/18 | tiêu đề chung, không nêu vùng hay tư thế |
| poses/19 | tiêu đề |
| poses/20 | tiêu đề + tên tư thế yoga phổ biến (người soạn suy ra, chưa xem video) |
| poses/21 | tiêu đề + tên tư thế yoga phổ biến (người soạn suy ra, chưa xem video) |
| poses/22 | tiêu đề + tên tư thế yoga phổ biến (người soạn suy ra, chưa xem video) |
| poses/23 | tiêu đề + tên tư thế yoga phổ biến (người soạn suy ra, chưa xem video) |
| poses/24 | tiêu đề |
| poses/25 | tiêu đề + tên tư thế yoga phổ biến (người soạn suy ra, chưa xem video) |
| poses/26 | tiêu đề + tên tư thế yoga phổ biến (người soạn suy ra, chưa xem video) |
| poses/27 | tiêu đề + tên tư thế yoga phổ biến (người soạn suy ra, chưa xem video) |
| poses/28 | tiêu đề + tên tư thế yoga phổ biến (người soạn suy ra, chưa xem video) |
| poses/29 | tiêu đề + tên tư thế yoga phổ biến (người soạn suy ra, chưa xem video) |
| poses/30 | tiêu đề + tên tư thế yoga phổ biến (người soạn suy ra, chưa xem video) |
| poses/31 | tiêu đề + tên tư thế yoga phổ biến (người soạn suy ra, chưa xem video) |
| sequences/32 | tên khóa và lưu ý của khóa 'Chuỗi tư thế cơ bản'; tiêu đề chỉ có số bài |
| sequences/33 | tên khóa và lưu ý của khóa 'Chuỗi tư thế cơ bản'; tiêu đề chỉ có số bài |
| sequences/34 | tên khóa và lưu ý của khóa 'Chuỗi tư thế cơ bản'; tiêu đề chỉ có số bài |
| sequences/35 | tên khóa và lưu ý của khóa 'Chuỗi tư thế cơ bản'; tiêu đề chỉ có số bài |
| sequences/36 | tên khóa và lưu ý của khóa 'Chuỗi tư thế cơ bản'; tiêu đề chỉ có số bài |
| sequences/37 | tên khóa và lưu ý của khóa 'Chuỗi tư thế cơ bản'; tiêu đề chỉ có số bài |
| sequences/38 | tên khóa và lưu ý của khóa 'Chuỗi tư thế cơ bản'; tiêu đề chỉ có số bài |

## 4. Tóm tắt (số tính từ dữ liệu thật bằng script, không ước chừng)

- Tổng: **38 clip, 1369 giây (22:49)**. Khóa `gentle`: 18 clip, 672 giây; `poses`: 13 clip, 554 giây; `sequences`: 7 clip, 143 giây.
- Clip ngắn nhất 17 giây, dài nhất 64 giây (1:04). Không clip nào quá 1 phút 4 giây.
- Mức đề xuất: nhẹ 21, vừa 17. Độ chắc: cao 14, thấp 24. Nằm sàn: có 10, không 4, chưa đoán được 24.

### Theo vùng cơ thể (mã locale-neutral, gộp trái/phải; một clip có thể thuộc nhiều vùng)

| Vùng | Số clip | Tổng giây | Trong đó độ chắc cao |
|---|---|---|---|
| neck | 4 | 94 | 4 |
| shoulder | 7 | 346 | 4 |
| upper_back | 8 | 287 | 5 |
| lower_back | 9 | 371 | 6 |
| glute | 4 | 166 | 1 |
| upper_arm | 0 | 0 | 0 |
| elbow | 0 | 0 | 0 |
| forearm_wrist | 4 | 179 | 2 |
| hand | 1 | 39 | 0 |
| knee | 4 | 165 | 2 |
| foot | 1 | 37 | 0 |

Clip chưa gán được mã vùng nào: **16** (gentle/01, gentle/02, gentle/03, gentle/09, gentle/10, gentle/13, gentle/17, gentle/18, poses/24, sequences/32, sequences/33, sequences/34, sequences/35, sequences/36, sequences/37, sequences/38).

### Chip thời lượng 3 / 5 / 10 phút (180 / 300 / 600 giây) theo 4 vùng Chút

Cách tính: tổng giây của các clip thuộc vùng, mỗi clip dùng một lần. 'Hiện tại' là chuỗi cố định trong `src/chut/sequences.ts`. Các cột còn lại theo nhãn đề xuất ở bảng trên.

| Vùng | Hiện tại (clip / giây) | Đề xuất: tất cả | Chỉ độ chắc cao | Chỉ mức nhẹ | Không nằm sàn (`floorContact` khác true) |
|---|---|---|---|---|---|
| Cổ và vai | 4 / 117 | 10 / 393 | 7 / 238 | 5 / 152 | 4 / 112 |
| Lưng | 4 / 149 | 12 / 461 | 8 / 276 | 8 / 281 | 6 / 236 |
| Hông và chân | 3 / 126 | 9 / 377 | 5 / 221 | 3 / 126 | 5 / 219 |
| Toàn thân | 4 / 152 | 6 / 243 | 0 / 0 | 6 / 243 | 6 / 243 |

Đạt chip (cần giây tối thiểu) theo cột 'tất cả':

| Vùng | 3 phút (180 s) | 5 phút (300 s) | 10 phút (600 s) |
|---|---|---|---|
| Cổ và vai | đủ | đủ | THIẾU 207 s |
| Lưng | đủ | đủ | THIẾU 139 s |
| Hông và chân | đủ | đủ | THIẾU 223 s |
| Toàn thân | đủ | THIẾU 57 s | THIẾU 357 s |

Toàn kho (cả 38 clip, không lọc vùng): 1369 giây, đủ cho 3 phút có, 5 phút có, 10 phút có.

## 5. Phát hiện quan trọng

1. **Cả kho chỉ 1369 giây (22 phút 49 giây), clip dài nhất 64 giây.** Chip 3, 5, 10 phút phải nối nhiều clip (clip trung bình khoảng 36 giây, nên 3 phút cần khoảng 5 clip).
2. **Chuỗi cố định hiện tại của Chút chưa tới 3 phút ở cả bốn vùng** (117, 149, 126, 152 giây). Chip hiện hiển thị "~2 phút" hoặc "~2,5 phút", không phải 3.
3. **Không vùng nào đủ 10 phút**, kể cả khi gom mọi clip có nhãn vùng đó (cao nhất: Lưng 461 giây). 10 phút chỉ làm được bằng cách trộn nhiều vùng hoặc lặp clip.
4. **5 phút (300 giây) chỉ đạt ở ba vùng với nhãn "tất cả": Cổ và vai (393), Lưng (461), Hông và chân (377)**, và chỉ khi chấp nhận clip độ chắc thấp. Nếu chỉ dùng clip độ chắc cao thì không vùng nào đạt 5 phút (cao nhất Lưng 276). Toàn thân có 243 giây, không đạt 5 phút.
5. **Vùng thiếu**: bộ mã vùng không có mã cho hông, đùi, bắp chân, toàn thân; 16 clip không gán được mã vùng nào. Vùng "Hông và chân" của Chút phải dùng `glute`, `knee`, `foot` làm đại diện, không chính xác. `upper_arm` và `elbow` không có clip nào; `hand` và `foot` mỗi vùng chỉ 1 clip (độ chắc thấp); `neck` chỉ 4 clip (đều độ chắc cao, tổng 94 giây).
6. **Mức nhẹ cho từng vùng rất mỏng**: Hông và chân chỉ 126 giây ở mức nhẹ (đúng bằng chuỗi hiện tại), Cổ và vai 152 giây. Muốn chip 3 phút ở mức nhẹ cho các vùng này cần thêm clip mới hoặc nối cả clip mức vừa.
7. **Nằm sàn**: 24 clip chưa đoán được; chỉ 10 có và 4 không. Nếu ngữ cảnh chọn `floor = avoid` thì hợp đồng sẽ loại clip nằm sàn, nên việc điền `floorContact` quyết định thực sự chip nào làm được.
8. **Toàn thân không có clip độ chắc cao** (6 clip, 0 độ chắc cao): nhóm này gần như hoàn toàn dựa vào tiêu đề chung. 7 clip chuỗi tư thế (32 đến 38) chỉ dài 18 đến 22 giây, có vẻ là các đoạn của một chuỗi; người xem cần xác định thứ tự trước khi dùng. Chúng chưa được gán vùng Chút nào.
9. **Tên một số tư thế chưa chắc** ("Quạ thấp", "Hoang dã cao", "Bánh xe thấp", "Đầu bò", "Trường tấn cao"): đã đánh độ chắc thấp.

## 6. Câu hỏi cho Owner và điểm người soạn chưa chắc

Câu hỏi cho Owner:
1. Ai là người duyệt chuyên môn xem 38 video và điền lại bảng này? Chỉ sau bước đó mới nên có bất kỳ clip `aiEligible = true`. Có muốn xem trước 24 clip độ chắc thấp không?
2. Chip thời lượng: giữ "~2 phút" thật thà theo chuỗi hiện có, hay đổi sang 3, 5, 10 phút (cần nối nhiều vùng hoặc quay thêm clip)? Nếu 5 và 10 phút là mục tiêu, Owner có muốn quay thêm clip, và ở vùng nào trước (theo bảng mục 4, Toàn thân và Hông-chân mức nhẹ thiếu nhất)?
3. Có thêm mã vùng cho hông, đùi, bắp chân, toàn thân vào `BodyRegionCode` không? Việc này chạm vào hợp đồng và check-in nên cần quyết định riêng; tài liệu này không đề xuất thực hiện.
4. Nhãn "mức" (nhẹ, vừa) có cần thành trường chính thức, hay chỉ dùng `pace` và `suitableEnergy` như hợp đồng hiện có?
5. Cột "Thận trọng": người duyệt chuyên môn viết lại bằng chữ riêng, hay dùng câu chung của khóa?

Điểm người soạn không chắc:
- Mọi nhãn vùng, mức, nhịp, nằm sàn, ý định, năng lượng: suy ra từ chữ, chưa xem video.
- Việc gán `foot_unspecified` cho "Nhón gót" và `glute_unspecified` cho "hông" là gần đúng, không đúng hẳn; ghi rõ trong cột vùng.
- Mức "vừa" cho 7 clip chuỗi tư thế dựa vào lưu ý của khóa (đổi tư thế liên tục), không dựa vào quan sát.
- Quy ước năng lượng (nhẹ đi với ba mức thấp, vừa đi với ba mức cao) là đề xuất của người soạn, chưa có căn cứ chuyên môn.
- Các số ở mục 4 tính theo nhãn đề xuất; đổi nhãn thì số đổi.
