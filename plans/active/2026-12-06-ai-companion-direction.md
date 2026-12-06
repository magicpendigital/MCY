<!-- plan-template v1 -->
# Kế hoạch — Hướng "bạn đồng hành AI", chỉnh thiết kế AI7–AI12, thời gian chờ, mức và dữ liệu chốt

Trạng thái: phân tích + đề xuất (2026-12-06), chưa sửa mã. Lập **trước khi sửa** theo trả lời của Owner ngày 6/12 sau khi xem bảng AI7–AI12. Gốc: `main` `c006dd4`.

## 1. Mục tiêu
Chốt hướng sản phẩm "bạn đồng hành" (vừa chọn bài, vừa tư vấn và đánh giá bài tập, đôi khi là nơi tâm sự) mà vẫn giữ an toàn và đúng ràng buộc kỹ thuật; sửa bảng thiết kế cho gọn (chú thích vào biểu tượng thông tin); chốt thời gian chờ, tầng dự phòng, mức/nhịp, dữ liệu danh mục, câu dừng.

## 2. Tiêu chí xong
- Bảng AI7–AI12 sửa theo mục 5; thêm bảng trang bài học gọn (AI13) và khung ý tưởng bạn đồng hành giai đoạn 2 (AI14); Owner duyệt từng bảng bằng lời trong chat, ghi ngày.
- Owner trả lời các câu ở mục 12; sau đó mới viết mã (cổng thiết kế).
- Thời gian chờ, tầng dự phòng và nội dung dừng đổi trong mã có test; `npm test`, `check:ios15`, rehearsal liên quan PASS.

## 3. Phạm vi sửa
- Canvas: sửa AI7–AI12, thêm AI13, AI14 (chỉ thiết kế).
- Sau khi Owner chốt: `supabase/functions/_shared/aiFailover.ts` (giới hạn lượt), nội dung dừng `src/chut/*`/Edge, giao diện theo bảng đã duyệt (cổng thiết kế, `src/Prototype.tsx`/`prototype.css` một người viết).

## 4. Cố ý không đụng
Chữ "đã chốt" khác ngoài câu dừng mà Owner vừa đổi; chữ đồng ý AI hiện có `ai-processing-review-1.0`; runtime bảo vệ; khóa và secret; không bật AI.

## 5. Ảnh hưởng
**Trả lời Owner 6/12 và cách xử lý:**
1. *Gọn, chú thích vào biểu tượng thông tin (cả màn trợ lý lẫn trang bài học):* một dòng chính + một biểu tượng "i" mở thẻ giải thích (chính sách nền tảng, AI làm gì/không làm gì). Chữ chính sách không đứng cạnh nội dung chính. Trang bài học cần bảng riêng (AI13) vì đổi bố cục màn đã duyệt.
2. *Ô nhập không giới hạn quá ngắn, trợ lý như bạn đồng hành:* mục 6 (hai lớp: chọn bài có cấu trúc + bạn đồng hành hội thoại, tách riêng).
3. *Mức cho ô viết:* mục 7.
4. *Đường dây hỗ trợ → cơ sở y tế gần nhất:* mục 8.
5. *Dữ liệu chốt:* mục 9.
6. *Dự phòng nhiều tầng rồi mới về luật:* hiện đã có (xem mục 10); chỉ cần màn Owner trình bày "Chính → Dự phòng 1 → Dự phòng 2" và đặt tối đa 3 lượt.
7. *Câu dừng + một nút "Bài nhẹ" bấm để mở danh sách:* đồng ý; danh sách gập sẵn dưới câu dừng, mọi bài nằm trong nút đó.
8. *Thời gian chờ 3 phút:* mục 10 (3 phút không thực hiện được trong một yêu cầu Edge).
9. *Không cần biết tuổi:* đồng ý, không thêm trường tuổi. Giữ quy tắc trên máy từ chối khi chính câu viết nêu tuổi dưới 16 (không lưu tuổi); đề xuất thêm một dòng khai "từ 16 tuổi trở lên" trong chữ đồng ý, không thu dữ liệu tuổi. Máy chủ không chặn theo tuổi.

## 6. Bảo mật — hướng bạn đồng hành (phân tích và đề xuất)
**Đề xuất: tách hai lớp, không kéo giãn lớp 3b.** Lớp 3b (đã dựng) = ô nhập để chọn bài: đầu ra chỉ enum, an toàn và rẻ. "Bạn đồng hành" = lớp 4 mới, hợp đồng riêng `chut-companion-1`, vì nó đổi bản chất: đầu ra là chữ tự do, nội dung riêng tư hơn, rủi ro cao hơn.
- **Giai đoạn 1 (đang làm):** lớp 2 + lớp 3b, ô nhập dài hơn (mục 7 giới hạn ký tự), một ô duy nhất: máy hiểu → chip xác nhận → chọn bài.
- **Giai đoạn 2 (bạn đồng hành có nền tảng):** trò chuyện tư vấn bài tập và đánh giá buổi tập dựa trên nhật ký tập của chính học viên và danh mục bài đã duyệt; không chẩn đoán, không nói chữa/trị; giọng ấm, không máy móc.
- **Giai đoạn 3 (tâm sự mở):** chỉ làm sau bộ thử an toàn (red-team tiếng Việt: khủng hoảng, tự hại, y tế, thao túng), quy trình khủng hoảng, chính sách lưu trữ và rà soát pháp lý.
**Điều kiện kỹ thuật phải có trước giai đoạn 2/3:**
1. *Bộ lọc tên/định danh hiện từ chối câu có tên, số điện thoại, email.* Bạn đồng hành cần **che** (thay bằng mã) thay vì từ chối; đổi bộ lọc có test.
2. *Câu dừng/khủng hoảng giữ nguyên là lớp đầu* (quét trên máy, rồi máy chủ quét lại): gặp tín hiệu y tế/tự hại thì dừng, hiện câu chốt + cơ sở y tế gần nhất, không gọi AI.
3. *Kiểm đầu ra chữ tự do:* lọc cụm chẩn đoán/chữa trị/hứa kết quả; lỗi thì thay bằng câu an toàn cố định.
4. *Lưu hội thoại là dữ liệu sức khỏe/tinh thần nhạy cảm:* mặc định **không lưu trên máy chủ**; nếu muốn bộ nhớ thì đồng ý riêng, xóa theo từng tin và theo xóa tài khoản (`delete_my_account`), không dùng để huấn luyện. Chữ đồng ý AI hiện tại chưa nêu "tình trạng cơ thể" (đã ghi); phải viết lại và Owner duyệt.
5. *Chế độ thử Gemini miễn phí không được dùng cho bạn đồng hành:* gói miễn phí của nhà cung cấp có thể dùng dữ liệu để cải thiện sản phẩm; tâm sự chỉ đi qua gói trả phí/điều khoản không huấn luyện (cần đọc lại điều khoản từng nhà cung cấp tại thời điểm bật).
6. *Chi phí:* mỗi lượt dài và có lịch sử; trần ngân sách và cơ chế giữ chỗ hiện có vẫn áp dụng; cần ước lượng token/lượt và giới hạn số tin mỗi ngày.
7. *Báo cáo nội dung AI trong app:* chính sách cửa hàng ứng dụng thường yêu cầu nút báo cáo/ phản hồi cho nội dung do AI sinh; cần kiểm lại chính sách Google Play hiện hành trước khi lên Play (Owner chịu trách nhiệm pháp lý/chính sách); Nghị định 13/2023/NĐ-CP về dữ liệu cá nhân nhạy cảm cũng phải được Owner rà soát.
8. *Không tuổi:* vì không thu tuổi, rủi ro người dưới 16 dùng được; giảm bằng điều khoản/khai "từ 16 tuổi" trong chữ đồng ý và không quảng bá cho trẻ em. Quyết định cuối thuộc Owner.
**Định vị (marketing + pháp lý):** "bạn đồng hành thực hành yoga" chứ không phải trị liệu/tư vấn tâm lý; không hứa chữa, không thay bác sĩ (thông tin này vào biểu tượng "i").

## 7. Ô nhập và "mức"
- **Giới hạn ký tự:** đề xuất 1.000 ký tự/tin (bộ đếm chỉ hiện khi còn 100). Với giai đoạn 1 chỉ câu ngắn được hiểu thành chip; câu dài hơn mà máy chưa hiểu thì (a) nếu đã đồng ý 3b: gửi nguyên câu (đã quét dừng/định danh) cho lớp 3b để lấy vùng/cảm giác/phút, (b) nếu không: hỏi lại bằng 4 chip vùng. Mã hiện giới hạn 120 ký tự và đổi sang 1.000 là việc có test (cần sửa `CHUT_INTENT_MAX_CHARS`, bản sao Edge và chi phí).
- **"Mức" — phân tích:** trong mã có 3 "cảm giác" (*Thả lỏng, Bắt nhịp, Tập trung*, đã dùng trong app, tên theo lợi ích) và 2 "nhịp" nội bộ (*chậm/vừa*), 2 "lời dẫn" (nhiều/ít). Từ "nhẹ/vừa/mạnh" gợi cường độ kiểu phòng tập và nguy cơ đau/chấn thương, đi ngược định vị "một chút – an yên".
- **Đề xuất tối ưu cho trải nghiệm + marketing:** học viên chỉ thấy **một** lựa chọn có tên theo cảm giác (3 nhịp *Thả lỏng – Bắt nhịp – Tập trung*, dùng chung mọi nơi, là "ba nhịp của MCY" dễ nhớ và đưa vào truyền thông); *nhịp chậm/vừa* ẩn, suy ra từ cảm giác và từ năng lượng đã báo (Thả lỏng → chậm); *lời dẫn nhiều/ít* chỉ ở phần cài đặt/Owner gắn nhãn bài, không hỏi học viên. Kết quả: chip hiện ra sau khi AI hiểu, tối đa 3 chip (vùng, phút, cảm giác), sửa được một chạm; không bao giờ là biểu mẫu nhiều trường. Mặc định giữ `Bắt nhịp` như app hiện tại.

## 8. Câu dừng và nơi hỗ trợ
Chữ nháp (chờ Owner duyệt): câu dừng đã chốt giữ nguyên (ChutPainScreen); dòng dưới "Hãy đến cơ sở y tế gần nhất để được kiểm tra." thay số đường dây cố định; một nút "Tìm cơ sở y tế gần nhất" mở bản đồ bằng truy vấn tìm kiếm (app không đọc vị trí, không gửi vị trí); một nút gập "Bài nhẹ" chứa mọi bài gợi ý. Với tín hiệu tự hại, thêm một dòng "Nếu bạn đang gặp nguy hiểm ngay, hãy gọi 115 hoặc nhờ người thân bên cạnh" (115 là số cấp cứu y tế toàn quốc, không phải một đường dây riêng; Owner quyết có giữ dòng này không). Không có số điện thoại nào được điền hộ Owner.

## 9. Dữ liệu chốt v1 (đề xuất duy nhất)
| Mục | Học viên thấy | Nội bộ |
|---|---|---|
| Vùng | 4: Cổ–vai, Lưng, Hông–chân, Toàn thân | mã chi tiết (`neck`, `upper_back`, `lower_back`, `shoulder_*`, `knee_*`…) chỉ để Owner gắn nhãn bài; học viên chọn 1 trong 4, ánh xạ cố định |
| Cảm giác | Thả lỏng / Bắt nhịp / Tập trung | `intents` (giữ nguyên) |
| Thời lượng | 5/10/15/20 phút | `durationSeconds ≤ phút × 60` |
| Nhịp, lời dẫn | không hiện | `pace` slow/steady, `guidance` more/less (gắn nhãn bài) |
| Nằm sàn | "Không nằm sàn" bật/tắt | `floorContact` |
| Năng lượng | từ check-in đã có | 5 mức chỉ để xếp hạng, không lọc |
Giới hạn bảo vệ (giữ theo mã; "25" là con số sai trong bản nháp, bỏ): 12 lựa chọn/lượt gửi AI; tối đa 50 mục trong danh mục; 100 lượt đổi/24 giờ; nhật ký 50 dòng gần nhất. Owner chỉ cần biết con số tối đa 50 mục; các giới hạn còn lại là chặn lạm dụng, nằm trong biểu tượng "i".

## 10. Thời gian chờ và dự phòng
- **3 phút không khả thi trong một yêu cầu:** tài liệu Supabase (đọc 6/12): *request idle timeout 150 giây* (quá thì 504) và *wall clock 150 giây gói Free / 400 giây gói trả phí*. Một lượt chờ 180 giây vượt 150 giây.
- **Đề xuất:** tổng 120 giây cho cả lượt (dưới 150 giây), mỗi lượt gọi tối đa 40 giây, tối đa **3 lượt** (Chính → Dự phòng 1 → Dự phòng 2) rồi mới về luật lớp 1. Hiện mã: 45 giây tổng, 25 giây/lượt, tối đa 4 lượt. Đổi là sửa hằng số `AI_TURN_LIMITS` + test, không đổi hợp đồng. Giữ `maxAttempts` ở 3 để khớp ba tầng bạn nêu (mỗi lượt giữ chỗ tiền riêng).
- **Trải nghiệm:** gợi ý theo luật hiện **ngay lập tức**, AI chạy nền và thay thế khi có kết quả (nút "Dừng" để học viên tự bỏ); không khóa màn trong lúc chờ. Chờ lâu hơn 120 giây cho bạn đồng hành thì dùng phản hồi dạng dòng (streaming) ở giai đoạn 2.
- **Dự phòng 2 tầng:** đã có — đi qua danh sách nhà cung cấp/mô hình do Owner đặt, tự chuyển khi lỗi tạm thời/quá tải/hết hạn mức/mô hình không còn; chỉ khi hết mới về luật. Việc cần làm: màn Owner (S6) hiển thị "Chính, Dự phòng 1, Dự phòng 2"; lớp 2 và 3b dùng chung vòng này.

## Hoàn tác
Giai đoạn này chỉ là thiết kế và kế hoạch: hoàn tác = bỏ các bảng AI7–AI14 mới trên canvas và tệp kế hoạch này. Khi vào mã: mỗi thay đổi là một commit riêng, hằng số trả về `45_000/25_000/4`.

## Cách thử
Owner mở các bảng trên canvas (trang "Trợ lý AI · Chút ô viết câu (3b) và lớp 2") và trả lời mục 12. Sau khi có mã: thử trên website Preview và trên máy Android thử.

## Lệnh kiểm
Hiện chỉ `npm run check:plan`. Khi vào mã: `npm test`, `npm run check:ios15`, rehearsal PGlite liên quan, spec Playwright của màn đổi.

## 11. Rủi ro còn lại
Bạn đồng hành là thay đổi sản phẩm lớn (pháp lý, an toàn, chi phí, chính sách cửa hàng); cần Owner chọn giai đoạn. Không thu tuổi nên không chặn được trẻ nhỏ ở máy chủ. Ô nhập 1.000 ký tự tăng lượng dữ liệu riêng tư gửi nhà cung cấp và tăng chi phí. Chữ đồng ý 3b/bạn đồng hành vẫn là bản nháp.

## 12. Cần duyệt
1. Hướng: Giai đoạn 1 (đang làm) → 2 → 3 như mục 6, bạn đồng hành là lớp 4 riêng, không kéo giãn 3b.
2. Giới hạn ô nhập 1.000 ký tự/tin cho giai đoạn 1.
3. "Ba nhịp" là lựa chọn duy nhất học viên thấy (mục 7); ẩn nhịp/lời dẫn.
4. Dòng "gọi 115 khi nguy hiểm ngay" có giữ hay chỉ nêu "cơ sở y tế gần nhất".
5. Thời gian: tổng 120 giây, 40 giây/lượt, tối đa 3 lượt.
6. Khai "từ 16 tuổi trở lên" trong chữ đồng ý, không thu tuổi.
7. Duyệt từng bảng sau khi sửa: AI7–AI12, AI13 (trang bài học), AI14 (ý tưởng giai đoạn 2).

**Owner trả lời mục 12 (6/12, trong chat): "Đồng ý 7 đề xuất"** — cả 7 điểm được chốt như đề xuất, gồm việc duyệt các bảng AI7–AI12, AI10b, AI13, AI14 (AI14 chỉ là ý tưởng giai đoạn 2, không phải lệnh triển khai). Ghi lại từ lời Owner, không do agent tự duyệt.

## 13. Bộ lọc theo nhóm tuổi / đối tượng (Owner hỏi 6/12; phân tích và đề xuất, chờ Owner chọn)
Câu hỏi: có nên thêm bộ lọc để MCY gợi ý bài theo độ tuổi/đối tượng (yoga trẻ em, dân văn phòng, trung niên, yoga bầu)?

**Kết luận đề xuất: KHÔNG thêm bộ lọc theo tuổi hay nhóm người. THÊM nhãn "hoàn cảnh/nhu cầu" gắn vào bài (do Owner gắn), và dùng nhóm đối tượng ở phía truyền thông.** Lý do:
1. **Hiện không có nội dung.** Bản 1.0 chỉ dùng clip có sẵn, không thêm bài mới. Không có bài yoga trẻ em, yoga bầu hay bài riêng cho trung niên; bộ lọc sẽ ra rỗng hoặc phải gán nhãn lên bài không được làm cho nhóm đó, tức là hứa điều app chưa có.
2. **Trái quyết định đã chốt.** Owner vừa chốt app không hỏi tuổi; 1.0 giới hạn từ 16 tuổi trở lên. Bộ lọc theo tuổi buộc phải hỏi tuổi hoặc nhóm tuổi.
3. **An toàn và pháp lý khác nhau theo nhóm:**
   - *Trẻ em:* dữ liệu trẻ dưới 16 cần cha mẹ đồng ý theo Nghị định 13/2023; cần nội dung do giáo viên có chuyên môn, quy tắc quảng cáo và chính sách Google Play cho ứng dụng trẻ em. Đây là sản phẩm khác, không phải một bộ lọc. Mã hiện từ chối khi câu nêu trẻ em (`CHILD_PHRASES`).
   - *Yoga bầu:* mã hiện xếp "mang thai/có thai" vào danh sách dừng loại y tế (màn dừng). Thêm bộ lọc "yoga bầu" mâu thuẫn trực tiếp với quy tắc đó và với nguyên tắc "không thay lời khuyên y tế". Chỉ nên làm khi có bài do giáo viên yoga bầu thực hiện, có xác nhận của bác sĩ ở bước đầu, và có quy trình rà soát riêng; để sau, ngoài 1.0.
   - *Trung niên / người lớn tuổi:* gán nhãn theo tuổi dễ gây khó chịu và không chính xác (thể trạng khác nhau rất nhiều). Nhu cầu thật là "nhẹ nhàng, ít áp lực khớp, tập trên ghế", nên gắn theo đặc điểm bài, không theo tuổi người.
   - *Dân văn phòng:* không phải nhóm tuổi, là hoàn cảnh (ngồi nhiều, cổ-vai-lưng mỏi); an toàn, đã có nội dung gần nhất (vùng Cổ–vai, Lưng).
4. **Mô hình hiện tại đã làm đúng việc.** Học viên chọn vùng cơ thể, thời lượng, cảm giác (ba nhịp); thêm một trục nữa làm ô nhập và màn chọn nặng hơn, trái yêu cầu của Owner là UI gọn.

**Đề xuất cụ thể (đi vào dữ liệu chốt, không vào UI học viên 1.0):**
- Thêm **nhãn hoàn cảnh** ẩn trên mỗi mục danh mục lớp 2, Owner gắn: `ngoi_nhieu` (dân văn phòng), `nguoi_moi`, `tap_tren_ghe`, `nhe_khop`, `truoc_ngu`, `khong_nam_san` (đã có công tắc "không nằm sàn"). Nhãn là gợi ý cho lớp 2 chọn và để học viên nói bằng chữ ("tôi ngồi máy tính cả ngày") qua lớp 3b, không phải ô chọn. Tối đa 3 nhãn/bài, không có nhãn tuổi hay y tế.
- Lớp 3b/3a bổ sung nhận từ khóa hoàn cảnh ("văn phòng", "ngồi cả ngày", "người mới", "ghế") và chuyển thành nhãn trên; vẫn từ chối/dừng như hiện nay với trẻ em, mang thai, chấn thương.
- Truyền thông: dùng nhóm đối tượng ở **trang giới thiệu, quảng cáo, bộ sưu tập** ("Yoga cho dân văn phòng 10 phút") dẫn vào cùng bài có sẵn; học viên chọn kênh vào, không cần khai tuổi. Hiệu quả cao nhất cho "dân văn phòng" (nhu cầu tìm kiếm lớn, nội dung sẵn có).
- Lộ trình mở rộng, mỗi bước là một quyết định riêng của Owner: (a) bộ sưu tập "Dân văn phòng" (làm được ngay từ clip có sẵn); (b) "Nhẹ nhàng/tập trên ghế" khi có bài phù hợp; (c) yoga bầu, yoga trẻ em chỉ khi có giáo viên, nội dung và rà soát pháp lý riêng, là khóa/sản phẩm riêng, ngoài bộ lọc.
- Nếu Owner vẫn muốn hỏi nhóm người: chỉ hỏi tùy chọn, lưu trên máy, dạng "hoàn cảnh của bạn" (văn phòng / người mới / nhẹ nhàng), không có "tuổi".

**Owner chọn (6/12): phương án A** — nhãn hoàn cảnh ẩn, không lọc tuổi, nhóm đối tượng ở phía truyền thông. Owner cho biết đã có giảng viên dạy **yoga trẻ em** và **yoga bầu / sau sinh** sẵn sàng hợp tác. Điều này làm lộ trình (c) khả thi về nội dung, nhưng vẫn là sản phẩm/khóa riêng, ngoài 1.0 và ngoài bộ lọc: cần kế hoạch riêng ở `plans/backlog/` (xem dưới), không đổi gì ở phạm vi 1.0 và không đổi quy tắc dừng "mang thai" của lớp 3 cho đến khi có kế hoạch đó được Owner duyệt.

**Việc phải làm trước khi nội dung yoga trẻ em / bầu / sau sinh vào app (chưa làm, chờ Owner):**
- *Chung:* hợp đồng và hồ sơ giảng viên (chứng chỉ, bảo hiểm trách nhiệm), quy trình duyệt từng bài do Owner (phiên bản bất biến, Owner khai báo), nhãn "không thay lời khuyên y tế", đường vào rõ ràng không qua AI.
- *Trẻ em:* người dùng là cha mẹ/người giám hộ (không để trẻ tự có tài khoản); cha mẹ đồng ý theo Nghị định 13/2023; không quảng cáo, không đo lường theo trẻ; kiểm lại chính sách Google Play cho nhóm trẻ em và "Data safety"; mã hiện từ chối câu nêu trẻ em ở lớp 3 vẫn đúng cho đến khi đổi có chủ đích.
- *Bầu / sau sinh:* màn xác nhận đã hỏi bác sĩ/nữ hộ sinh, danh sách dấu hiệu dừng riêng cho nhóm này (khác lớp 3 hiện tại), giảng viên đánh dấu từng bài theo giai đoạn; lớp 3 vẫn dừng khi người dùng viết "mang thai" cho đến khi có luồng riêng được duyệt (không tự gợi ý bài thường cho họ).
- Cả hai: chọn đường vào là **bộ sưu tập riêng** ("Yoga cho bé", "Yoga bầu & sau sinh") do Owner mở, không phải bộ lọc tuổi; AI chỉ nối sau cùng.

(Phương án đã đề xuất trước đó, giữ để đối chiếu: (A) như đề xuất — nhãn hoàn cảnh ẩn, không lọc tuổi, nhóm đối tượng chỉ ở truyền thông; (B) thêm ô chọn "hoàn cảnh" tùy chọn trên máy (cần vẽ lại AI8 và qua cổng thiết kế); (C) khác. Trong lúc chờ không đổi mã hay bảng nào.

## Progress
- [x] 1 Đọc phản hồi Owner, kiểm giới hạn Edge (tài liệu Supabase 6/12), kiểm mã dự phòng và hằng số
- [x] 2 Viết phân tích và đề xuất (kế hoạch này)
- [ ] 3 Sửa AI7–AI12, thêm AI10b, AI13, AI14 trên canvas bản `1796494759-d0cb` (bản nháp, chờ Owner duyệt): [AI13 trang bài học gọn](https://claude.ai/artifact/Uxw44YQsBvUdCFffPfPcHg#artboard-AI13-Trang-bai-hoc-gon), [AI14 bạn đồng hành — ý tưởng](https://claude.ai/artifact/Uxw44YQsBvUdCFffPfPcHg#artboard-AI14-Ban-dong-hanh-y-tuong), [AI10b dự phòng](https://claude.ai/artifact/Uxw44YQsBvUdCFffPfPcHg#artboard-AI10b-Owner-du-phong), [AI12 đánh giá](https://claude.ai/artifact/Uxw44YQsBvUdCFffPfPcHg#artboard-AI12-Danh-gia)
- [x] 4 Owner trả lời mục 12: "Đồng ý 7 đề xuất" (6/12); câu hỏi bộ lọc nhóm tuổi (mục 13) đang chờ Owner chọn A/B/C
- [x] 5a Hằng số `AI_TURN_LIMITS` 3 lượt / 120 giây / 40 giây mỗi lượt (6/12, commit riêng; test gateway 29/29 PASS; chưa deploy Edge, cần Owner yêu cầu)
- [ ] 5 Mã còn lại: dừng + nút "Bài nhẹ", ô nhập, màn Owner, màn học viên, dừng + nút "Bài nhẹ", ô nhập, màn Owner, màn học viên (R3, theo bảng đã duyệt)
