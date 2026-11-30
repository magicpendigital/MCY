# Rà soát toàn diện sản phẩm và kế hoạch tối ưu UI/UX — 2026-11-29

Owner hỏi 29/11: thiết kế ban đầu có còn đủ cho số tính năng đang thêm không; đánh giá từ góc học viên (nhu cầu, điểm mua hàng) và góc vận hành (mượt, bảo mật, dễ dùng, phối hợp với giảng viên); tham khảo case study trong ngành; đưa nhận định, hướng phát triển và kế hoạch tối ưu UI/UX.

Đây là **phân tích và đề xuất**, chưa phải quyết định hay lệnh làm. Không có dòng mã, chữ "đã chốt", dữ liệu hay cấu hình nào thay đổi. Mỗi đợt ở mục 8 cần kế hoạch riêng theo `plans/_TEMPLATE.md` và Owner duyệt trước khi sửa mã.

**Ghi nhận việc (R0, chỉ tài liệu):** kết quả mong muốn = một báo cáo trong repo + một dòng ở `PLAN.md`; ngoài phạm vi = mọi thay đổi mã, backend, phát hành; mốc đọc mã = commit `398ff46`; người kiểm cuối = Owner.

**Cách đọc độ tin cậy:** (mã) = đọc trong mã nguồn tại `398ff46`; (thấy) = tôi tự bấm trên bản Preview ngày 29/11, màn hẹp 390 px, vai khách; (tài liệu) = đã có trong kế hoạch hoặc quyết định trước; (nguồn ngoài) = tài liệu công khai, có đường dẫn ở mục 5; (nhận định) = suy luận của tôi, chưa có số liệu chứng minh.

---

## 0. Tóm tắt cho Owner

**Nhận định một câu:** thiết kế ban đầu không sai vì đơn giản; nó đang lệch vì được dựng cho một vòng "check-in → tập → nhìn lại", trong khi sản phẩm đang lớn thành "nơi học yoga với giảng viên, có khóa, có lớp, có trả phí", và những phần mới chưa có chỗ đứng trong app học viên.

Năm kết luận chính:

1. **Lối vào ≤3 chạm, sự trung thực và nền bảo mật là tài sản, nên giữ nguyên.** Đây cũng là điều các app thành công làm (Down Dog bỏ hẳn bước chọn lớp).
2. **Thứ để mua chưa tồn tại.** Cả kho hiện có 38 clip dài 17–64 giây, tổng khoảng 23 phút; một "buổi" Chút dài khoảng 2 phút; chưa có chương trình nhiều ngày, chưa thấy giảng viên, chưa có lớp, chưa có cách trả tiền. Người học chưa thể "chạm điểm mua hàng" vì chưa có món hàng, chưa có lúc mời và chưa có quầy.
3. **Tài khoản gần như chưa cho người học thêm gì.** Người đã đăng nhập còn bị mất cảm nhận sau tập (chỉ giữ tạm trong phiên) và bị đưa tới một màn kết thúc kém hơn khách.
4. **Bốn tab vẫn dùng được, nhưng tab Cá nhân đang thành chỗ chứa mọi thứ chưa có nhà:** 9 hàng, khoảng một nửa là hàng "chưa có" (nhắc tập, chia sẻ với giáo viên, quyền trả phí, xuất dữ liệu, liên hệ).
5. **Phía vận hành: kiến trúc bảo mật tốt, vận hành hằng ngày còn yếu.** Owner là nút cổ chai duyệt bài (41 mục, khoảng 11 lần bấm và 3 ô gõ mỗi mục, tối đa 20 mục/24 giờ); không có thông báo khi bài đổi trạng thái; một tài khoản Owner duy nhất đăng nhập bằng thư; không có theo dõi lỗi, không có số liệu người học; staging là môi trường duy nhất.

Ba việc tôi khuyên làm trước (chi tiết ở mục 8):

- **K0 — sửa những chỗ đang lệch nhìn thấy được** (nhỏ, ít rủi ro): 4 lỗi hiển thị tôi gặp khi chạy thử, chữ kỹ thuật lộ ra, hàng "chưa có" ở Cá nhân, màn chào hiện lại mỗi lần mở.
- **K1 — làm cho tài khoản đáng tạo, và bắt đầu đo:** lưu cảm nhận sau tập vào tài khoản, màn kết thúc như nhau cho khách và người đăng nhập, Cá nhân gọn lại, số đếm ẩn danh tối thiểu.
- **K2 — cho bài học có tên, có người dạy, có lộ trình:** tên và mô tả riêng từng bài, tên và trang giảng viên, một chương trình 7 ngày miễn phí ghép từ clip sẵn có, và quyết định quay bài dài 5–15 phút. Đây là điều kiện để có thứ bán được ở K4–K5.

Song song là nhánh vận hành VH-A (duyệt hàng loạt, bắt buộc CI xanh trước khi gộp) vì nó đang chặn chính nội dung của K2.

---

## 1. Phạm vi và cách làm

- Đọc `PLAN.md`, `PRODUCT_DECISIONS.md`, brand, design system và 10 tài liệu phân tích trước đó (danh sách ở phụ lục B). Báo cáo này **không lặp lại** chúng mà nối chúng thành một bức tranh và chỉ ra phần còn thiếu.
- Ba lượt đọc mã chỉ-đọc: app học viên (màn, luồng, trạng thái từng tính năng), workspace và backend (vai trò, vòng đời nội dung, bảo mật, vận hành), và nghiên cứu ngành trên web.
- Tôi tự đi một vòng trên bản Preview với vai khách: Chào → Hôm nay → chuỗi Chút → cảm nhận → kết thúc → Hành trình → Khám phá → một khóa → Cá nhân.
- Không đăng nhập, không ghi dữ liệu, không gọi backend; không thử trang giảng viên hay Owner bằng tài khoản thật.

---

## 2. Hiện trạng

### 2.1 Bản đồ tính năng

| Nhóm | Đang chạy thật | Có màn hoặc chữ nhưng chưa có thật | Chưa có |
|---|---|---|---|
| Vào app | Khách dùng ngay; tài khoản tùy chọn (email, mã, mật khẩu); xóa tài khoản | Onboarding hỏi tên và kiểu hình, không đổi gì trong app | Vào thẳng Hôm nay cho người quay lại (luôn hiện màn chào) |
| Tập | Chút lớp 1: 4 chuỗi theo vùng, 3–4 clip, tự chuyển bài; 3 nhóm khóa miễn phí (18/13/7 clip) | AI gợi ý (đã viết, đang tắt) | Buổi 5–15 phút; chương trình nhiều ngày; ghi danh; tiếp tục bài đang xem; tìm kiếm |
| Nhìn lại | Check-in một màn; cảm nhận sau tập (5 lựa chọn trung thực); Hành trình, "Tuần này" | Cảm nhận của người đăng nhập chỉ giữ trong phiên | Đồng bộ nhật ký buổi (Owner quyết 29/11: nhật ký là của máy) |
| Quay lại | Thẻ chia sẻ buổi và nhịp tuần (vẽ trên máy) | Hàng "Nhắc tập và thông báo" | Nhắc tập; link rủ bạn (X2 chờ duyệt) |
| Giảng viên, lớp | — | Hàng "Chia sẻ với giáo viên"; "Lớp của tôi" (chỉ hiện khi có ghi danh) | Tên và trang giảng viên; lịch lớp; ghi danh; bài tập và nhận xét |
| Trả phí | — | Hàng "Nội dung và quyền đang có" | Trang giá, thanh toán, quyền truy cập |
| Hỗ trợ | Trang chính sách, điều khoản, xóa tài khoản | "Hướng dẫn và liên hệ" (chưa gửi được yêu cầu); "Xuất hoặc xóa dữ liệu" | Kênh liên hệ trong app; xuất dữ liệu |
| Workspace | Mời giảng viên; wizard bài video và khóa; phiên bản bất biến; Owner duyệt, bật hiển thị; ghi chú; mời góp ý; hồ sơ và chứng chỉ giảng viên (staging) | Hàm cộng tác giảng viên (chưa triển khai) | Thông báo; duyệt hàng loạt cho bài video và khóa; khóa/thu hồi giảng viên; số liệu người học |

### 2.2 Luồng học viên như đang chạy (thấy)

1. **Chào:** mỗi lần mở đều hiện, kể cả người đã dùng (mã). Khoảng 3 giây đầu trên mạng chậm thấy khung trống và dấu tiếng Việt rời chữ ở câu in nghiêng, sau đó đúng.
2. **Hôm nay:** một thẻ Chút với 4 lựa chọn vùng cơ thể ("4 bài · ~2 phút"), lối "Tôi đang đau hoặc khó chịu", rồi "Bắt đầu check-in". Không có gì khác: không khóa, không bài đang xem dở, không bài đã lưu.
3. **Chuỗi Chút:** 4 clip 17–58 giây, có "Dừng chuỗi" và công tắc tự chuyển. Dừng khi mới "Đã xem 0/4 bài" vẫn bị hỏi "Thấy thế nào sau buổi này?".
4. **Kết thúc:** tóm tắt, thẻ "Tuần này", gợi ý "Lần sau, thử Lưng?", chia sẻ. Thẻ tuần có chữ tối trên nền xanh đậm, khó đọc (cần kiểm lại trên máy thật).
5. **Hành trình:** "Tuần này chưa có buổi nào" trong khi ngày 29 ghi "1 lần ghi"; thẻ bản ghi viết "Chưa có mức cảm nhận cho bản ghi này." ngay cạnh "Dễ chịu hơn". Hai dòng này đúng theo cách tính bên trong (buổi tập khác bản ghi), nhưng người học đọc sẽ thấy mâu thuẫn.
6. **Khám phá:** bộ lọc theo vùng và theo độ dài ("Dưới 30 giây", "30 giây – 1 phút"), 3 nhóm khóa, 6 bài đọc có hình. Trong một khóa: 18 dòng tiêu đề đánh số, cùng một mô tả, không tên người dạy, ghi chú "Nội dung đang chờ chuyên gia yoga hoặc y tế duyệt".
7. **Cá nhân (khách):** 9 hàng; trong đó nhắc tập, quyền trả phí, chia sẻ với giáo viên, liên hệ, xuất dữ liệu đều chưa hoạt động.

### 2.3 Luồng giảng viên và Owner (mã, tài liệu)

Giảng viên được mời bằng thư → "Việc của tôi" → wizard 4 bước dán link YouTube → gửi. Mỗi lần lưu là một phiên bản bất biến có mã băm. Owner mở từng mục, gõ 3 khai báo, đánh 8 ô, chọn kết quả, rồi bật hiển thị và xác nhận; bản công khai tự dựng lại sau đó. Giảng viên thấy kết quả ở "Đang chờ bạn" và "Theo dõi" khi tự mở trang.

### 2.4 Vì sao cảm giác "thiết kế ban đầu quá đơn giản" là đúng

Khung ban đầu có bốn tab cho một vòng: Hôm nay (chọn) → tập → Hành trình (nhìn lại), Khám phá (kho), Cá nhân (tài khoản). Từ giữa tháng 11 sản phẩm thêm sáu thứ. Bảng dưới cho thấy chúng "đậu" vào đâu:

| Thứ mới | Đậu ở đâu trong app học viên | Vừa chỗ chưa |
|---|---|---|
| Trợ lý Chút | Giữa Hôm nay | Vừa |
| Thẻ chia sẻ | Màn kết thúc, Hành trình | Vừa |
| Khóa học miễn phí | Khám phá, dạng danh sách clip | Một phần: không có tiến độ, không ghi danh |
| Giảng viên (hồ sơ, chứng chỉ, nhãn ✓) | Không ở đâu cả | Chưa |
| Lớp nhóm, PT 1-1 | Một hàng ẩn "Lớp của tôi" và một hàng chờ "Chia sẻ với giáo viên" ở Cá nhân | Chưa |
| Trả phí, AI cho thành viên | Một hàng chờ ở Cá nhân; chữ đồng ý AI dài trong khi AI tắt | Chưa |

Vậy vấn đề không nằm ở số màn mà ở **kiến trúc thông tin**: app chưa có khái niệm "chương trình", "giảng viên", "lớp", "thứ tôi đã mua", nên mỗi thứ mới hoặc thành một hàng chờ ở Cá nhân, hoặc chỉ sống trong workspace. Phần workspace thì ngược lại, đã lớn nhanh: từ 27/11 đến 29/11 có 10 migration và 8 lần triển khai Edge cho trang giảng viên và Owner (tài liệu), trong khi người học chưa nhìn thấy kết quả nào của những phần đó.

---

## 3. Góc nhìn học viên

### 3.1 Người học cần gì

Các khảo sát công khai cho cùng một bức tranh (nguồn ngoài, mục 5): người chưa tập yoga nêu rào cản là thiếu động lực (59%), thiếu thời gian (39%), nghĩ mình không đủ dẻo (31%), không tìm được giảng viên hợp (23%); người mới sợ nhất là tập sai gây hại. Đánh giá thấp của các app yoga xoay quanh: tính tiền bất ngờ, phần miễn phí bị thu hẹp, nội dung lặp, thông báo quá nhiều. Lời khen xoay quanh: tùy chỉnh được, chương trình cho người mới có cấu trúc, giảng viên tốt.

Từ đó, chín "việc" người học thuê một app yoga làm, và MCY hôm nay:

| # | Điều người học muốn | MCY hôm nay | Mức |
|---|---|---|---|
| 1 | Mỏi cổ vai, có 5–10 phút, muốn tập ngay, không phải chọn | 3 chạm là có bài; nhưng buổi chỉ khoảng 2 phút và chỉ có 4 chuỗi cố định | Một phần |
| 2 | Không sợ tập sai hay đau thêm | Lưu ý ghi "đang chờ chuyên gia duyệt"; không có ai để hỏi; chọn "Khó chịu hơn" không dẫn tới người thật | Chưa |
| 3 | Có lộ trình, biết mình đang ở đâu | Khóa là danh sách clip đánh số; không có ngày 1, ngày 2, không có tiến độ | Chưa |
| 4 | Giữ được thói quen | Không nhắc tập; mỗi lần mở lại gặp màn chào | Chưa |
| 5 | Thấy mình đã làm được gì | "Tuần này", Hành trình, thẻ chia sẻ; người đăng nhập lại mất cảm nhận sau tập | Một phần |
| 6 | Học với người thật, được sửa | Chỉ có trong thiết kế (lớp nhóm, PT, nhận xét bài tập) | Chưa |
| 7 | Rủ bạn, khoe nhẹ | Thẻ chia sẻ có; link mở thẳng bài chưa có | Một phần |
| 8 | Tin nơi này | Riêng tư và trung thực rất tốt; nhưng chữ kỹ thuật ("A04", "Supabase", "phiên bản 0.1"), hàng chờ, không mặt người dạy, không kênh liên hệ làm giảm tin cậy | Một phần |
| 9 | Nếu trả tiền: rõ mua gì, hủy thế nào | Chưa có gì | Chưa |

### 3.2 Hành trình sáu chặng

| Chặng | Điều tốt | Điều vướng |
|---|---|---|
| Biết tới | Thẻ chia sẻ đẹp, làm trên máy | Người nhận thẻ không có link để vào đúng bài (X2) |
| Lần đầu | ≤3 chạm; không bắt tạo tài khoản | Buổi đầu quá ngắn để cảm thấy "đã tập"; màn chào chậm hiện chữ |
| Buổi tập | Tự chuyển bài; dừng được | Clip 20 giây nối nhau, chưa thành một bài tập liền mạch; hướng dẫn trong Khám phá còn viết rằng MCY không ghép video thành buổi |
| Sau buổi | Cảm nhận trung thực; gợi ý vùng tiếp theo | Hỏi cảm nhận cả khi chưa xem bài nào; người đăng nhập bị đưa sang màn "đồng bộ", mất thẻ tuần và chia sẻ |
| Quay lại | "Tuần này" thay cho chuỗi ngày, đúng tinh thần thương hiệu | Không có gì kéo về: không nhắc, không chương trình dở, Hôm nay không đổi theo lịch sử |
| Gắn bó, trả tiền | — | Không có bước tiếp theo để đi |

### 3.3 "Điểm mua hàng" đã chạm chưa

Chưa, và hiện không thể chạm. Một lần mua cần đủ bốn thứ; MCY đang thiếu cả bốn:

1. **Món hàng có kết quả rõ.** Ngành cho thấy kho video đơn thuần rất khó bán: Alo Moves bỏ tường phí cuối 2025; Yoga with Adriene phát miễn phí trên YouTube và bán chiều sâu. Ở Việt Nam, Hola Yoga bán theo giai đoạn sống (người mới, sau sinh…) và gói cao hơn có lớp trực tiếp hằng tháng cùng việc giảng viên xem video tư thế của học viên. Thứ người Việt trả tiền là **lộ trình + người thật + cộng đồng nhỏ**. Quyết định 18–26/11 của Owner (khóa do Owner quay, lớp nhóm, PT 1-1, thử LC0 bằng chuyển khoản) đi đúng hướng này; nhưng app học viên chưa có màn nào cho nó.
2. **Niềm tin trước khi mua.** Cần mặt người dạy, bằng cấp đã kiểm, vài buổi miễn phí đủ dài để thử giọng dạy, và một kênh hỏi đáp thật. Nhãn ✓ và hồ sơ giảng viên đã làm ở workspace (đợt B) nhưng người học chưa thấy (B4).
3. **Một khoảnh khắc có ý định cao.** Số liệu ngành: hơn 80% lượt dùng thử bắt đầu ngay trong phiên đầu, nên các app thu phí đặt lời mời rất sớm. MCY chọn khách vào tự do, nên khoảnh khắc mời phải đến **sau khi đã có giá trị**: xong một chương trình miễn phí, ở trang giảng viên, ở trang khóa. Hiện không có khoảnh khắc nào như vậy.
4. **Cách trả tiền rõ ràng.** Chưa có (F0–F4). Lưu ý cho kỳ vọng: tỷ lệ tải → trả phí của nhóm sức khỏe khoảng 2,9%; Đông Nam Á chuyển từ dùng thử sang trả phí khoảng 15% so với 34% ở Bắc Mỹ; Việt Nam đứng thứ 11 về lượt tải nhưng thứ 34 về chi tiêu số. Nghĩa là doanh thu thực tế sẽ đến từ **dịch vụ có người** nhiều hơn từ tường phí video (nhận định).

Điều cần giữ: không bao giờ mời mua ở màn người học báo đau hoặc "Khó chịu hơn", không khóa nội dung an toàn, không khóa lại thứ đã miễn phí (bài học từ Daily Yoga).

### 3.4 Danh sách thiếu, chưa phù hợp và phương án

Mức: C = cao, T = trung bình, Th = thấp. Cột "Đợt" trỏ tới mục 8.

| Mã | Vấn đề | Bằng chứng | Mức | Phương án | Đợt |
|---|---|---|---|---|---|
| HV-01 | Kho quá mỏng: 23 phút, clip 17–64 giây, buổi khoảng 2 phút | mã, thấy | C | Quay bài liền mạch 5, 10, 15 phút; trước mắt ghép clip thành chương trình 7 ngày | K2 |
| HV-02 | Người đăng nhập mất cảm nhận sau tập ("chỉ giữ tạm trong phiên") | mã | C | Lưu vào tài khoản qua RPC có đồng ý (đã là X3) | K1 |
| HV-03 | Người đăng nhập xong chuỗi bị đưa tới màn đồng bộ, mất thẻ tuần, chia sẻ, gợi ý | mã | C | Một màn kết thúc cho mọi người; trạng thái lưu là một dòng nhỏ | K1 |
| HV-04 | Không có chương trình nhiều ngày, không tiến độ, không ghi danh | mã | C | "7 ngày làm quen": mỗi ngày một chuỗi, Hôm nay hiện "Ngày 3/7" | K2 |
| HV-05 | Bài học không phân biệt được: tiêu đề đánh số, một mô tả chung, không tên người dạy | thấy | C | Giảng viên đặt tên và mô tả từng bài trong workspace; hiện tên giảng viên và nhãn ✓ | K2 |
| HV-06 | Không có gì kéo người học quay lại | mã | C | Nhắc tập trên máy (Android trước), giờ do người học chọn, tối đa 1 lần/ngày | K3 |
| HV-07 | Màn chào hiện mỗi lần mở | mã, thấy | T | Người đã vào Hôm nay một lần thì mở thẳng Hôm nay | K0 |
| HV-08 | Hôm nay chỉ có một lối; không dùng lịch sử, không có "tiếp tục" | thấy | T | Thêm một dòng "Tiếp tục" (chương trình, bài đang xem) dưới thẻ Chút; vẫn một nút chính | K2 |
| HV-09 | Cá nhân có khoảng 5 hàng chưa hoạt động; hàng xóa dữ liệu nói "chưa tiếp nhận" dù xóa tài khoản đã có | thấy | T | Ẩn hàng chưa có thật; gộp còn 5 nhóm (mục 7.4) | K0–K1 |
| HV-10 | Chữ nội bộ lộ ra: "A04 · THIẾT LẬP TỐI THIỂU", "A05", "Supabase", "Backend chưa gửi push", "phiên bản 0.1" | mã | T | Viết lại bằng lời người học; cần Owner duyệt chữ | K0 |
| HV-11 | Hỏi cảm nhận khi "Đã xem 0/4 bài" | thấy | T | Dừng trước khi xem xong bài đầu thì về Hôm nay, không hỏi | K0 |
| HV-12 | Hành trình: hai dòng đọc như mâu thuẫn (mục 2.2 bước 5) | thấy | T | Gọi tên rõ "buổi tập" và "lần ghi cảm nhận"; thẻ bản ghi chỉ hiện một câu | K0 |
| HV-13 | Thẻ "Tuần này" ở màn kết thúc khó đọc | thấy, cần kiểm lại | T | Dùng bản đảo màu (chữ ngà trên xanh đậm) | K0 |
| HV-14 | Sợ tập sai: không lưu ý an toàn đã duyệt, không ai để hỏi | thấy | C | Lưu ý ngắn do người có chuyên môn duyệt cho từng bài; khi chọn "Khó chịu hơn" hiện câu cố định về việc dừng và hỏi người có chuyên môn; về sau là nhận xét của giảng viên | K2, K4 |
| HV-15 | Không tìm kiếm; lọc theo độ dài "dưới 30 giây" không phải cách người học nghĩ | thấy | T | Ô tìm; ba lối vào: theo vùng cơ thể, chương trình, giảng viên | K2 |
| HV-16 | Trong khóa: không tự sang bài sau, không nhớ bài đang xem; nút cảm nhận chỉ hiện khi đang mở trình phát | mã | T | Dùng cùng trình phát chuỗi của Chút cho khóa | K2 |
| HV-17 | Onboarding hỏi nhưng không dùng câu trả lời; có thẻ "chuyển nháp" khó hiểu | mã | Th | Bỏ khỏi luồng vào (đã nêu ở rà soát 18/11); tên và hình chuyển vào Cá nhân | K1 |
| HV-18 | Chữ đồng ý AI dài trong khi AI tắt | mã | Th | Ẩn tới khi AI chạy thật | K1 |
| HV-19 | Không có kênh liên hệ thật | thấy | T | Một địa chỉ thư hỗ trợ hiện ngay ở Cá nhân (kênh do Owner quyết) | K1 |
| HV-20 | Không có giảng viên, lớp, bài tập, nhận xét phía người học | mã | C | Trang giảng viên, trang khóa có lịch, "Lớp của tôi", nhận xét trong Hành trình | K4 |
| HV-21 | Không có trang giá, thanh toán, quyền truy cập | mã | C | F0–F4 theo phân tích 18/11 | K5 |
| HV-22 | Người nhận thẻ chia sẻ không vào được đúng bài | tài liệu | T | Link rủ bạn (X2, đang chờ duyệt) | K3 |

---

## 4. Góc nhìn vận hành

### 4.1 Mượt mà

- **Phát hành:** web cập nhật theo từng lần đẩy lên `main`; Android làm tay và đang chậm hơn web từ 15/11; iOS chưa dựng; kiểm trên iPhone iOS 15 thật chưa từng chạy (tài liệu).
- **CI chỉ để tham khảo:** đỏ ba ngày 27–29/11 qua năm lần đẩy mà vẫn gộp được. Kho đang **công khai** (đã kiểm bằng `gh repo view` hôm nay), nên có thể bật bảo vệ nhánh miễn phí; dòng "the private repo" ở `PLAN.md` mục 4 đã lỗi thời.
- **Sự cố lặp lại theo một kiểu** (INC-001, INC-005): lỗi quay lại vì cổng kiểm không nằm trên đường phát hành và không có máy thật.
- **Không có mắt nhìn hệ thống:** không theo dõi lỗi, không kiểm tra hệ thống còn sống, không cảnh báo; hàm Edge nuốt lỗi và trả 503 (mã).
- **Một môi trường:** hàm Edge gắn cứng với địa chỉ staging; người thử đang dùng staging; chưa diễn tập sao lưu và khôi phục; không rõ dự án có bật sao lưu theo thời điểm hay không (chưa kiểm được).
- **Sổ sách trượt:** `plans/active/` có 20 tệp; mục 4 của `PLAN.md` còn ghi "chưa có giảng viên", "chưa chạy import" trong khi hàng 34 ghi đã chuyển 41 mục cho GV1.

### 4.2 Bảo mật

Điểm mạnh (mã): dữ liệu riêng ở schema `private`, bật RLS, thu hồi quyền bảng của mọi vai kể cả `service_role`, chỉ đi qua RPC `security definer` có `search_path` rỗng và kiểm lại danh tính bên trong; bốn hàm Edge đều bắt JWT và email đã xác minh; phiên bản bất biến, duyệt gắn với mã băm; kho riêng không có chính sách công khai; chứng chỉ xem bằng link ký 5 phút và có ghi vết; đồng ý được kiểm ở phía máy chủ; có công tắc tắt cho phần giảng viên và AI; khóa bí mật chỉ nằm ở môi trường Edge.

Điểm hở, xếp theo mức đáng lo:

1. **Một tài khoản Owner, đăng nhập chỉ bằng thư** (link hoặc mã); không thấy xác thực hai lớp. Hộp thư của Owner là toàn bộ hàng rào. Mất hộp thư là mất quyền duyệt, bật hiển thị, mời giảng viên, xem chứng chỉ.
2. **Không có cách khóa hay thu hồi giảng viên trong sản phẩm**, không gửi lại lời mời, không chuyển quyền Owner; hiện phải sửa bằng SQL.
3. **Có ghi vết nhưng không có chỗ xem:** 8 migration ghi `private.audit_events`, không màn hay RPC nào đọc.
4. Hàm `owner-control-plane` không có công tắc tắt riêng; bảng `private.feature_flags` tồn tại nhưng không ai đọc.
5. CORS mở cho mọi nguồn ở hàm nhân sự (rủi ro thấp vì chỉ nhận bearer, nhưng nên thu hẹp); còn nhánh dự phòng khóa anon cũ; giới hạn tần suất tính theo tài khoản, chưa theo địa chỉ mạng.
6. Mật khẩu khóa tải lên từng xuất hiện trong chat; việc đặt lại vẫn đang chờ (tài liệu).

Kết luận phần này: **thiết kế bảo mật tốt hơn mức thường thấy ở sản phẩm cùng giai đoạn; rủi ro còn lại nằm ở con người và quy trình** (một người, một hộp thư, không cảnh báo), không nằm ở cấu trúc dữ liệu.

### 4.3 Dễ dùng cho Owner và giảng viên

- **Owner:** mỗi mục khoảng 11 lần bấm và 3 ô gõ; form trắng lại cho từng mục; mặc định là "cần sửa"; khóa học còn cần duyệt và bật từng bài bên trong. 41 mục đang chờ, giới hạn 20/24 giờ, tức ít nhất 3 ngày. Duyệt hàng loạt mới có cho bài đọc; cho bài video và khóa đang là kế hoạch chờ duyệt.
- **Giảng viên:** wizard 4 bước dễ hiểu; bài làm dở chỉ lưu trên trình duyệt; chưa sửa được 14 bài đọc và phần `guidance` của khóa vừa được chuyển cho mình; không được giải thích rằng sửa bài đã duyệt sẽ tạo bản mới chờ duyệt còn bản cũ vẫn hiện; không thấy số lượt xem.
- **Cả hai:** không có thông báo nào. Giảng viên gửi bài thì Owner không biết; Owner trả bài thì giảng viên không biết, trừ khi tự mở trang.

### 4.4 Phối hợp hệ thống – giảng viên – người làm nội dung

Đã có: ghi chú của Owner trên từng mục, mời góp ý có hạn và thu hồi được, "Việc của tôi", "Theo dõi", danh sách giảng viên với số chờ, bảng so sánh hồ sơ, trang hướng dẫn.

Còn thiếu để 2–5 giảng viên làm việc trơn: giao việc và hạn, bảng trạng thái chung, thông báo, so sánh hai phiên bản bài video hoặc khóa, Owner sửa nhanh lỗi chính tả của giảng viên, tải ảnh hoặc tệp (hiện chỉ link YouTube), người duyệt thứ hai. Một lỗ mới sinh hôm nay: mời góp ý chỉ áp dụng cho bài của MCY, mà 38 bài, 3 khóa, 14 bài đọc vừa chuyển sang GV1, nên tính năng gần như không còn đối tượng (mã).

Và một lỗ lớn hơn cả: **Owner và giảng viên không có số liệu nào về người học** (không lượt mở, không lượt xem hết, không tỷ lệ quay lại). Không ai biết bài nào đang có ích.

### 4.5 Danh sách vấn đề vận hành và phương án

| Mã | Vấn đề | Mức | Phương án | Nhánh |
|---|---|---|---|---|
| VH-01 | Owner là nút cổ chai duyệt (41 mục, 20/24 giờ) | C | Duyệt hàng loạt với một phiếu khai báo dùng lại (kế hoạch đã có); Owner quyết giới hạn mới | VH-A |
| VH-02 | CI không chặn được gộp | C | Bật bảo vệ nhánh `main`, bắt buộc kiểm `verify` xanh | VH-A |
| VH-03 | Không có thông báo đổi trạng thái | C | Một thư cho mỗi lần gửi, trả, duyệt, lên app; có lựa chọn gộp theo ngày (gửi thư cần Owner cho phép) | VH-B |
| VH-04 | Một Owner, đăng nhập bằng thư | C | Xác thực hai lớp cho tài khoản nhân sự; một Owner dự phòng có ghi chép | VH-B |
| VH-05 | Không khóa/thu hồi giảng viên, không gửi lại lời mời | C | Một RPC chỉ Owner, có ghi vết, và nút ở thẻ Giảng viên | VH-B |
| VH-06 | Giảng viên chưa sửa được thứ mình vừa nhận | T | Duyệt lát E1, E2 của kế hoạch chỉnh sửa; thêm lối Owner "đề xuất sửa" | VH-B |
| VH-07 | Không theo dõi lỗi, không cảnh báo | C | Ghi loại lỗi theo hành động; công cụ theo dõi lỗi và kiểm tra còn sống trước khi mở rộng người thử | VH-C |
| VH-08 | Một môi trường, gắn cứng staging; chưa diễn tập khôi phục | C | Quyết định dự án production; đổi cổng địa chỉ thành danh sách cho phép; diễn tập khôi phục một lần | VH-C |
| VH-09 | Không có số liệu người học | C | Số đếm ẩn danh theo ngày (mở app, phát bài, xem gần hết), ngưỡng 5, kèm cập nhật chính sách riêng tư (T2, đang hoãn sau 1.0) | VH-C / K1 |
| VH-10 | Phối hợp dừng ở ghi chú | T | Cho giảng viên mời nhau góp ý; bảng việc đơn giản (ai, trạng thái, hạn); so sánh phiên bản | VH-D |
| VH-11 | Ghi vết không có chỗ xem | T | Màn "Nhật ký" chỉ đọc cho Owner | VH-D |
| VH-12 | Sổ sách trượt (`PLAN.md` mục 4, 20 kế hoạch đang mở) | Th | Dọn một lần; chuyển kế hoạch đã xong sang `plans/done/` | VH-A |

---

## 5. Case study trong ngành

Số liệu doanh thu và người dùng của công ty tư nhân phần lớn là ước tính của bên thứ ba; tôi chỉ dùng chúng để thấy hướng, không dùng làm mục tiêu. Giá nêu dưới đây là giá của họ, **không phải đề xuất giá cho MCY**.

| Sản phẩm | Điều họ làm | Bài học cho MCY |
|---|---|---|
| **Down Dog** | Không có danh sách lớp: người học chọn thời lượng, mức, vùng tập trung, giọng, rồi buổi được ghép ngay. Tặng miễn phí cho học sinh, giáo viên, nhân viên y tế ([downdogapp.com](https://www.downdogapp.com/)) | Chút đang đi đúng hướng "không phải chọn". Thiếu hai nút quan trọng nhất của họ: **thời lượng** và **đủ bài để ghép** |
| **Yoga with Adriene / FWFG** | Kênh YouTube miễn phí là phễu; mỗi tháng 1 có hành trình 30 ngày miễn phí kèm lịch và thư mỗi ngày; bán thư viện chiều sâu; tăng giá nhưng giữ giá cũ cho người cũ ([trang hành trình](https://do.yogawithadriene.com/breath-30-day-yoga-journey), [Uscreen](https://www.uscreen.tv/blog/increase-membership-prices)) | MCY đã có kênh YouTube của Owner. Thiếu **một giọng dạy nhất quán có tên**, **một chương trình có ngày tháng**, **một lời nhắc mỗi ngày** |
| **Glo** | Hơn 12.000 lớp, hơn 60 giảng viên; được khen "gần phòng tập nhất"; bị chê khi gỡ lớp hoặc giảng viên quen ([glo.com](https://www.glo.com)) | Giảng viên là lý do ở lại. Không lặng lẽ gỡ bài đã phát hành |
| **Alo Moves** | Cuối 2025 bỏ tường phí, biến nội dung thành quà cho khách của hãng thời trang ([Athletech News](https://athletechnews.com/alo-digital-fitness-platform-free-for-everyone-alo-wellness-club/)) | Chỉ bán video là mô hình khó sống. Bán lộ trình và người thật |
| **Daily Yoga, Asana Rebel** | Hỏi mục tiêu rồi mời trả phí ngay; đánh giá xấu chủ yếu về tính tiền nhanh, mặc định gói năm, khóa lại bài từng miễn phí, thông báo dày ([phân tích đánh giá](https://unstar.app/blog/down-dog-glo-alo-moves-asana-rebel-daily-yoga-apps-ranked-2026)) | Rõ ràng về tiền là một phần chất lượng sản phẩm. Vạch miễn phí/trả phí vẽ một lần, không lùi |
| **Calm, Headspace** | Một câu hỏi mục tiêu, một nghi thức mỗi ngày; Headspace khóa toàn bộ nội dung thì chuyển đổi tăng mà mức dùng không giảm ([RevenueCat](https://www.revenuecat.com/blog/growth/podcast-shreya-oswal-keya-patel-headspace)) | "Một việc cho hôm nay" là mẫu đã được kiểm chứng. MCY không cần khóa cứng, nhưng cần nghi thức hằng ngày đủ rõ |
| **Peloton** | Đếm **tuần liên tiếp**, không đếm ngày ([Peloton](https://www.onepeloton.com/blog/secret-to-workout-streaks)) | Khớp quyết định "nhịp tuần, không chuỗi ngày" của Owner |
| **Duolingo** | Hơn 600 thử nghiệm về chuỗi ngày; cho "đóng băng" ngày nghỉ làm tăng người dùng hằng ngày ([blog](https://blog.duolingo.com/how-duolingo-streak-builds-habit)). Nghiên cứu độc lập: chuỗi bị đứt hiện ra làm người ta bỏ, nhẹ hơn khi sửa được ([J. Consumer Research 2023](https://www.colorado.edu/business/faculty-research/2023/04/19/or-track-how-broken-streaks-affect-consumer-decisions)) | Nếu hiện nhịp tuần thì phải có **ngày nghỉ được tính là bình thường** và **lối quay lại không trách** |
| **Strava** | Thẻ số liệu dán vào Stories; lời khen một chạm ([BikeRadar](https://www.bikeradar.com/news/strava-sticker-stats-spring-2025-updates)) | X1 đúng hướng; cần thêm link (X2) để thẻ kéo được người mới |
| **Insight Timer** | Chợ giảng viên: phải có hồ sơ đầy đủ; bài được duyệt tay trong 4–5 ngày làm việc; giảng viên thấy lượt nghe, người theo dõi, điểm, và trả lời được nhận xét ([trang trợ giúp](https://insight-timer.freshdesk.com/support/solutions/articles/67000664988-how-long-is-the-approval-process-)) | Workspace cần **cam kết thời gian duyệt**, **số liệu từng bài cho giảng viên**, và đường cho giảng viên trả lời người học |
| **Hola Yoga (Việt Nam)** | Hai gói; gói cao có lớp trực tiếp hằng tháng và giảng viên xem video tư thế của học viên; nhóm kín; khóa theo giai đoạn sống ([holayoga.vn](https://holayoga.vn)) | Xác nhận hướng "khóa + lớp nhóm + nhận xét" cho thị trường Việt Nam |
| **WeFit (Việt Nam, phá sản 2020)** | Trả trước cố định cho phòng tập trong khi bán vé linh hoạt; chia sẻ tài khoản; trả chậm đối tác ([VietNamNet](https://vietnamnet.vn/en/wefit-goes-bankrupt-640552.html)) | Giữ chi phí cố định thấp; trả giảng viên đơn giản và đúng hạn |

Số tham chiếu (nguồn ngoài, các nguồn lệch nhau): giữ chân ngày 1 / 7 / 30 của nhóm sức khỏe khoảng 25% / 10% / 5% ([UXCam](https://uxcam.com/blog/mobile-app-retention-benchmarks/)); tải → dùng thử 6,9%, dùng thử → trả phí 37,7%, tải → trả phí sau 35 ngày 2,9%, Đông Nam Á dùng thử → trả phí 15,2% ([RevenueCat 2026](https://www.revenuecat.com/state-of-subscription-apps)). Việt Nam: ví điện tử và chuyển khoản là hai cách trả phổ biến nhất; Zalo có nhiều người dùng hằng tháng hơn Facebook ([VOV](https://english.vov.vn/en/society/zalo-is-most-popular-social-media-platform-in-vietnam-post1138589.vov)).

Không tìm được nguồn tin cậy cho: giá khóa yoga trực tuyến, lớp nhóm Zoom và PT 1-1 bằng đồng ở Việt Nam; quy mô các kênh yoga Việt. Phần này cần Owner hoặc một lượt khảo sát tay.

---

## 6. Nhận định tổng thể

1. **MCY đang là một bản dùng thử tốt của một ý tưởng tốt, chưa phải một sản phẩm học yoga.** Phần lõi (vào nhanh, trung thực, riêng tư, giọng điệu dịu) đã có bản sắc và nên là thứ cuối cùng bị đụng tới.
2. **Khoảng trống lớn nhất là nội dung, không phải giao diện.** Không màn hình nào bù được cho việc cả kho chỉ có 23 phút. Mọi tối ưu UI ở K0–K1 làm trải nghiệm sạch hơn, nhưng lý do để quay lại và lý do để trả tiền đến từ bài dài hơn, chương trình có ngày, và giảng viên có mặt.
3. **Công sức đang lệch về phía sau quầy.** Workspace giảng viên và Owner đã đi tới hồ sơ, chứng chỉ, mời góp ý, cộng tác; phía người học chưa thấy tên giảng viên. Tôi đề nghị dừng mở rộng workspace ở những gì đang chặn nội dung (duyệt hàng loạt, sửa bài, thông báo) và chuyển trọng tâm sang phía người học cho tới khi K2 xong.
4. **Đang lái không có đồng hồ.** Không có số đo nào, kể cả số người thử. Mọi nhận định về "giữ chân" trong báo cáo này vì thế là suy luận. Số đếm ẩn danh tối thiểu nên đi trước các tính năng giữ chân, không đi sau.
5. **Vận hành đủ cho một người thử nghiệm, chưa đủ cho người trả tiền.** Trước khi nhận đồng đầu tiên cần: Owner dự phòng và xác thực hai lớp, theo dõi lỗi, môi trường production, diễn tập khôi phục, kênh hỗ trợ.

---

## 7. Đề xuất và hướng phát triển

### 7.1 Định vị (đề xuất để Owner cân nhắc)

"Một chút mỗi ngày, có người dẫn." Miễn phí: tập ngay vài phút, không cần tài khoản. Có tài khoản: giữ được hành trình và đi theo chương trình. Trả phí: học theo khóa với giảng viên thật, có lớp và có người xem bài tập. Ba bậc này trùng với các quyết định Owner đã có (18–26/11); đề xuất ở đây chỉ là **làm cho mỗi bậc nhìn thấy được trong app**.

### 7.2 Thang giá trị

| Bậc | Người học nhận được | Hôm nay | Cần thêm |
|---|---|---|---|
| Khách | Tập ngay ≤3 chạm; nhật ký trên máy; thẻ chia sẻ | Có | Bài dài hơn; chọn thời lượng |
| Tài khoản miễn phí | Cảm nhận được giữ qua các máy; chương trình 7 ngày; nhắc tập | Gần như chưa | K1, K2, K3 |
| Học viên trả phí | Khóa nhiều tuần với một giảng viên; lớp nhóm trực tiếp; bản ghi; bài tập có nhận xét; về sau là Chút có AI | Chưa | K4, K5 |

Mỗi bậc phải có **một lý do nói được trong một câu**. Lý do tạo tài khoản hiện nay ("giữ khi đổi điện thoại") chưa đúng với thực tế vì cảm nhận sau tập chưa được lưu; đây là việc cần sửa sớm nhất về mặt trung thực.

### 7.3 Nội dung (việc của Owner và GV1, không phải mã)

- **Ngay, không cần quay mới:** GV1 đặt tên và viết mô tả riêng cho 38 clip; soạn một chương trình "7 ngày làm quen" bằng cách xếp clip sẵn có thành 7 chuỗi theo ngày. Lưu ý phạm vi 1.0 ghi "không thêm buổi tập mới", nên việc này đứng sau 1.0 trừ khi Owner quyết khác.
- **Kế tiếp, cần quay:** bài liền mạch 5, 10, 15 phút theo bốn vùng cơ thể đang có. Brand viết "Bạn có khoảng 8 phút"; kho hiện chưa có bài nào 8 phút.
- **Để bán:** một khóa có kết quả nói được bằng lời thường (ví dụ theo giai đoạn hoặc nhu cầu, do Owner chọn), kèm lịch lớp nhóm. Video khóa trả phí không đặt trên YouTube không công khai (quyết định 18/11).
- **An toàn:** mỗi bài có một dòng lưu ý do người có chuyên môn duyệt. Không thêm "cấp độ" vì chưa có thang được chuyên gia duyệt (quyết định trước); thay bằng mô tả cụ thể bài này làm gì và cần gì.
- **Nhịp ra bài:** một nhịp cố định mà giảng viên giữ được (ví dụ mỗi tuần một bài) có giá trị hơn một đợt ra nhiều bài.

### 7.4 Kiến trúc thông tin: giữ bốn tab, đổi việc của từng tab

Tôi khuyên **không thêm tab thứ năm**. Bốn tab đủ nếu mỗi tab có một việc rõ:

| Tab | Việc | Có gì |
|---|---|---|
| **Hôm nay** | Một việc cho hôm nay | Thẻ Chút (giữ nguyên, là nút chính). Dưới đó tối đa hai dòng theo ngữ cảnh: "Tiếp tục: Ngày 3/7" và, khi có ghi danh, "Buổi lớp kế tiếp: thứ Năm 19:30". Không thêm gì khác |
| **Hành trình** | Tôi đã làm gì | "Tuần này", nhật ký, cảm nhận. Về sau: bài tập đã nộp và nhận xét của giảng viên |
| **Khám phá** | Tìm thứ để học | Ô tìm. Ba lối vào: **Theo vùng cơ thể** (như nay), **Chương trình và khóa** (có tiến độ, có ghi danh), **Giảng viên** (trang hồ sơ, nhãn ✓, bài và lớp của họ). Bài đọc là phần phụ ở cuối |
| **Cá nhân** | Tài khoản của tôi | Năm nhóm có thật: Hồ sơ · Nhắc tập · Riêng tư và dữ liệu (gồm xóa tài khoản) · Khóa và thanh toán của tôi (chỉ hiện khi có) · Hỗ trợ. Mọi hàng chưa có thật thì ẩn |

Ba nguyên tắc đi kèm: (1) mỗi màn vẫn chỉ một nút chính (design system); (2) thứ chưa chạy thật thì không hiện; (3) màn nhân sự rời hẳn app học viên (bước 5 của hàng 7 bước đã duyệt). Tên tab là chữ đã chốt, đổi hay giữ do Owner quyết.

### 7.5 Giảng viên hiện diện

Tên giảng viên dưới mỗi bài (lấy từ hồ sơ đã kích hoạt, không viết cứng); trang giảng viên có ảnh, lời giới thiệu, nhãn "Hồ sơ đã được MCY kiểm tra", danh sách bài, khóa và lớp. Đây là lát B4 đã có trong kế hoạch đợt B; tôi đề nghị đưa nó lên trước các đợt C, D của workspace vì nó là phần duy nhất của đợt B mà người học nhìn thấy.

### 7.6 Đo lường tối thiểu

Chỉ đếm ẩn danh, theo ngày, có ngưỡng: số máy mở app; số lượt phát bài đầu trong phiên đầu; số buổi xem gần hết; số máy quay lại sau 7 ngày; số tài khoản tạo; số người đi hết chương trình 7 ngày. Phía vận hành: số mục chờ duyệt và số giờ từ lúc gửi tới lúc có kết quả. Cần cập nhật chính sách riêng tư và chữ đồng ý trước (roadmap B đã ghi).

### 7.7 Điều không nên làm

- Không đếm chuỗi ngày, không huy hiệu, không bảng xếp hạng; không thông báo gây áy náy.
- Không mời mua trước khi người học nhận được giá trị; không mời ở màn báo đau.
- Không quảng cáo AI trước khi AI chạy thật; không khóa lại thứ đã miễn phí.
- Không thêm tab hay màn cho thứ chưa có nội dung thật.
- Không mở rộng workspace cho 5 giảng viên khi mới có 1.

---

## 8. Kế hoạch tối ưu UI/UX theo đợt

Thứ tự là đề xuất; cỡ là ước lượng thô (nhỏ = vài ngày, vừa = 1–2 tuần, lớn = nhiều tuần và phụ thuộc nội dung). Không ghi ngày cụ thể vì phụ thuộc quyết định và nội dung của Owner. Mỗi đợt nối vào kế hoạch đã có để không sinh hàng việc thứ hai.

| Đợt | Mục tiêu | Nối vào | Rủi ro | Cỡ |
|---|---|---|---|---|
| **K0** | Hết những chỗ lệch nhìn thấy được | Hàng 7 bước (bước 4 phần chữ), X0 | R0–R1 | Nhỏ |
| **K1** | Tài khoản đáng tạo; bắt đầu đo | X3, bước 4, roadmap B, T2 | R2–R3 | Vừa |
| **K2** | Bài có tên, có người, có lộ trình | Đợt B lát B4, kế hoạch nội dung giảng viên | R1–R2 + nội dung | Lớn |
| **K3** | Có lý do quay lại | Roadmap C, X2 | R2 | Vừa |
| **K4** | Người thật trong app; điểm mời mua | LC0, P1, P2, bước 5–6 | R3 | Lớn |
| **K5** | Trả tiền trong app | F0–F4 | R3 | Lớn |

### K0 — Sửa chỗ đang lệch

- Phạm vi: HV-07, 09 (phần ẩn hàng), 10, 11, 12, 13; câu hướng dẫn nói MCY không ghép video thành buổi; khung trống lúc mới mở màn chào.
- Phụ thuộc: Owner duyệt chữ thay cho chữ nội bộ; không đụng runtime bảo vệ.
- Thước đo xong: một người mới đi hết vòng khách mà không gặp chữ kỹ thuật, hàng chờ hay câu mâu thuẫn; Playwright vòng học viên xanh; `check:ios15` xanh.

### K1 — Tài khoản đáng tạo, và bắt đầu đo

- Phạm vi: HV-02, 03, 09, 17, 18, 19; số đếm ẩn danh (mục 7.6).
- Màn thay đổi: một màn kết thúc chung; tấm đồng ý gộp sau xác minh (bước 4 đã duyệt hướng); Cá nhân còn năm nhóm; dòng lưu trạng thái "Đã lưu vào tài khoản" / "Chỉ lưu trên máy này" nói thật.
- Phụ thuộc: kế hoạch R3 cho việc ghi cảm nhận (RPC, đồng ý, kiểm quyền thực tế); cập nhật `privacy.html`; Owner quyết kênh hỗ trợ và có cho đo ẩn danh trước 1.0 không.
- Thước đo: người đăng nhập mở máy khác vẫn thấy cảm nhận cũ; có bảng số đếm theo ngày cho Owner.

### K2 — Bài có tên, có người, có lộ trình

- Phạm vi: HV-01, 04, 05, 08, 14 (phần lưu ý), 15, 16; lát B4.
- Màn thay đổi: Khám phá ba lối vào và ô tìm; trang chương trình (7 ngày, mỗi ngày một dòng, đánh dấu ngày đã tập, bỏ ngày không bị trách); trang giảng viên; trình phát chuỗi dùng chung cho Chút, khóa và chương trình; dòng "Tiếp tục" ở Hôm nay; Chút thêm lựa chọn thời lượng khi đã có bài dài.
- Phụ thuộc: VH-01 (không duyệt được 41 mục thì không có gì để hiện); GV1 viết tên, mô tả, hồ sơ; quyết định quay bài dài; người duyệt chuyên môn cho dòng lưu ý.
- Thước đo: mỗi bài có tên riêng và tên người dạy; một người mới biết ngày mai làm gì; tỷ lệ đi hết 7 ngày đo được.

### K3 — Có lý do quay lại

- Phạm vi: HV-06, 22; lời chào khi quay lại sau khoảng nghỉ; ngày nghỉ hiện là bình thường trong "Tuần này".
- Màn thay đổi: Nhắc tập (chọn giờ, chọn ngày, tắt bằng một chạm, tối đa 1 lần/ngày, câu chữ là lời mời); trang đích của link rủ bạn mở thẳng bài trên web.
- Phụ thuộc: quyền thông báo Android và Play Data safety; kiểm trên máy thật; đợt Closed testing 12 người/14 ngày đã duyệt ở roadmap C.
- Thước đo: tỷ lệ quay lại sau 7 ngày của nhóm thử, so với số tham chiếu ở mục 5 chỉ để định hướng.

### K4 — Người thật trong app và điểm mời mua

- Trước khi viết mã: chạy đợt thử LC0 ngoài app (một lớp nhóm, chuyển khoản, ghi danh tay) để biết người học có đến và có trả không.
- Phạm vi trong app: HV-20, 14 (phần người thật). Trang khóa có giảng viên (học gì, cho ai, không cho ai, lịch, ai dạy, chính sách vắng và hủy); ghi danh; "Lớp của tôi" (buổi kế tiếp, nút vào lớp, bản ghi cho người đã ghi danh); nộp bài tập và nhận xét của giảng viên trong Hành trình.
- Ba điểm mời, không hơn: cuối chương trình 7 ngày ("Đi tiếp với cô …"), trang giảng viên, trang khóa.
- Phụ thuộc: chính sách vắng/hủy và thứ tự LC0 đang chờ Owner; tách màn nhân sự (bước 5); vai người duyệt (bước 6); quyền riêng tư cho video bài tập.
- Thước đo: số người ghi danh, tỷ lệ dự buổi, tỷ lệ nộp bài, thời gian giảng viên trả nhận xét.

### K5 — Trả tiền trong app

- Phạm vi: HV-21 theo F0–F4. Trang giá nói rõ mua gì, khi nào gia hạn, hủy ở đâu, hoàn tiền theo các con số Owner đã quyết; nhắc trước khi gia hạn; bảng quyền truy cập là nguồn duy nhất.
- Phụ thuộc: pháp nhân bán (Owner cung cấp), kiểm Play Console cho Việt Nam, nơi đặt video trả phí, các hạng mục vận hành VH-B và VH-C xong.
- Chút có AI cho học viên trả phí đứng cuối, sau khi đủ mọi cổng AI.

### Nhánh vận hành chạy song song

| Nhánh | Việc | Khi nào |
|---|---|---|
| **VH-A** | VH-01 duyệt hàng loạt; VH-02 bắt buộc CI xanh; VH-12 dọn sổ | Ngay, trước K2 |
| **VH-B** | VH-03 thông báo; VH-04 hai lớp và Owner dự phòng; VH-05 khóa/thu hồi; VH-06 sửa bài | Trước khi mời giảng viên thứ hai |
| **VH-C** | VH-07 theo dõi lỗi; VH-08 production và khôi phục; VH-09 số liệu | Trước Closed testing rộng, bắt buộc trước K5 |
| **VH-D** | VH-10 bảng việc, so sánh phiên bản; VH-11 nhật ký | Khi có từ 3 giảng viên |

---

## 9. Quyết định cần Owner

1. **Trọng tâm:** đồng ý dồn sức cho phía người học (K0–K2) và giữ workspace ở mức gỡ nút cổ chai (VH-A, VH-B), hoãn đợt C, D của workspace?
2. **Bốn tab:** giữ bốn tab và đổi việc của từng tab như mục 7.4? Có đổi tên tab nào không?
3. **Chương trình 7 ngày miễn phí** ghép từ clip sẵn có: làm sau 1.0, hay đưa vào 1.0 (phạm vi 1.0 đang ghi không thêm buổi tập mới)?
4. **Bài dài 5–15 phút:** ai quay, bắt đầu khi nào? Đây là điều kiện của K2 và K4.
5. **Đo ẩn danh:** kéo số đếm T2 lên trước 1.0 (kèm cập nhật chính sách riêng tư), hay giữ sau 1.0?
6. **Dữ liệu tài khoản:** ngoài cảm nhận sau tập (X3), có muốn về sau cho người học **tự chọn** đưa bài đã lưu và nhật ký buổi vào tài khoản không? Quyết định 29/11 hiện là "nhật ký buổi là của máy"; tôi giữ nguyên trừ khi Owner đổi.
7. **Thông báo cho giảng viên và Owner** bằng thư khi bài đổi trạng thái: có cho gửi không, từng lần hay gộp theo ngày?
8. **An toàn tài khoản Owner:** bật xác thực hai lớp cho tài khoản nhân sự và lập một Owner dự phòng?
9. **Giới hạn duyệt 20 lượt/24 giờ:** giữ hay đổi khi có duyệt hàng loạt?
10. **Kênh hỗ trợ** hiện trong app: dùng địa chỉ thư nào?
11. **Người duyệt chuyên môn** cho dòng lưu ý an toàn của từng bài: vẫn là tài khoản Owner?
12. Hai mục đang chờ từ trước mà K4 phụ thuộc: chính sách vắng/hủy và thứ tự LC0 (thiết kế lớp trực tiếp §11–§12).

### 9a. Owner trả lời ngày 30/11

| # | Quyết định |
|---|---|
| 1 | Đồng ý: dồn sức cho phía người học (K0–K2); workspace chỉ làm VH-A, VH-B; hoãn đợt C, D của workspace. |
| 2 | Đồng ý giữ 4 tab và đổi việc từng tab như mục 7.4; không đổi tên tab. |
| 3 | Chương trình 7 ngày (ghép từ clip sẵn có) **đưa vào 1.0**. Dòng phạm vi 1.0 "không thêm buổi tập mới" đổi tương ứng. |
| 4 | Bài dài 5–15 phút: GV1 đang quay, dự kiến xong trong tháng 1/2027 (email GV1 không ghi vào repo). |
| 5 | Đo ẩn danh (T2) **lên trước 1.0**, kèm cập nhật chính sách riêng tư và chữ đồng ý. |
| 6 | Cho người học **tự chọn** đưa bài đã lưu và nhật ký buổi vào tài khoản (thay quyết định 29/11 "nhật ký buổi là của máy": mặc định vẫn ở máy, bật đồng bộ là lựa chọn riêng). |
| 7 | Gửi thư cho giảng viên và Owner **từng lần** khi bài đổi trạng thái; thêm **trung tâm thông báo trong app** (workspace và app người học). |
| 8 | Đồng ý: xác thực hai lớp cho tài khoản nhân sự và một Owner dự phòng. |
| 9 | Giới hạn duyệt tăng lên **50 lượt / 24 giờ**; khi chạm giới hạn, thông báo phải nổi bật, nói rõ đây là giới hạn chứ không phải lỗi, và khi nào làm tiếp được. |
| 10 | Kênh hỗ trợ: email Owner đã công bố ở `public/privacy.html`. |
| 11 | Người duyệt chuyên môn là Owner. |
| 12 | Chính sách vắng/hủy và thứ tự LC0 triển khai theo phương án đề xuất. |

Bản vẽ cho các quyết định này: trang "Tái cấu trúc 1.0" trên [canvas thiết kế](https://claude.ai/artifact/Uxw44YQsBvUdCFffPfPcHg#page-tai-cau-truc-1-0) (Owner duyệt 4 bảng R0–R3 ngày 30/11; Owner dự phòng đã được chỉ định, email không ghi vào repo, theo cổng thiết kế mới `mcy-design-gate`).

---

## 10. Chưa kiểm và giới hạn

- Không đăng nhập: mọi điều về người đã có tài khoản lấy từ đọc mã, chưa thấy bằng mắt.
- Không thử trang giảng viên và Owner bằng tài khoản thật; số lần bấm khi duyệt lấy từ mã.
- Điểm bảo mật lấy từ mã và migration trong repo, **chưa đối chiếu với cấu hình thật** của dự án Supabase (xác thực hai lớp, sao lưu, biến môi trường).
- Chỉ xem trên trình duyệt máy tính giả màn hẹp; Android thật, iPhone iOS 15 thật, TalkBack: CHƯA CHẠY.
- Lỗi độ tương phản thẻ "Tuần này" (HV-13) thấy trên ảnh chụp, cần kiểm lại trên máy thật.
- Không có số liệu người dùng nào của MCY; mọi nhận định về giữ chân và mua hàng là suy luận từ sản phẩm và từ ngành.
- Số liệu ngành: phần lớn doanh thu và người dùng là ước tính bên thứ ba; công cụ tìm kiếm thiên về nguồn tiếng Anh nên phần Việt Nam mỏng; không có giá tham chiếu bằng đồng.
- Chưa có bản vẽ màn hình cho mục 7.4 và mục 8; nếu Owner đồng ý hướng, bước tiếp là vẽ lên canvas thiết kế trước khi lập kế hoạch từng đợt.

---

## Phụ lục A — Điều thấy khi chạy thử Preview (29/11, khách, 390 px)

| # | Màn | Điều thấy | Mã vấn đề |
|---|---|---|---|
| 1 | Chào | Khoảng 3 giây đầu: khung ảnh và logo trống, dấu tiếng Việt rời chữ ở câu in nghiêng, sau đó đúng | K0 |
| 2 | Chuỗi Chút | Dừng ở "Đã xem 0/4 bài" vẫn hỏi cảm nhận | HV-11 |
| 3 | Kết thúc | Thẻ "Tuần này": chữ tối trên nền xanh đậm | HV-13 |
| 4 | Hành trình | "Tuần này chưa có buổi nào" cùng lúc "1 lần ghi"; "Chưa có mức cảm nhận cho bản ghi này." cạnh "Dễ chịu hơn" | HV-12 |
| 5 | Khóa | 18 tiêu đề đánh số, một mô tả chung, ghi chú "đang chờ chuyên gia duyệt" | HV-05, HV-14 |
| 6 | Cá nhân | Năm hàng chưa hoạt động; "Ứng dụng chưa tiếp nhận yêu cầu xuất hoặc xóa" | HV-09 |

## Phụ lục B — Tài liệu trong repo đã dùng

`PLAN.md`; `docs/product/PRODUCT_DECISIONS.md`; `brand/BRAND_GUIDELINES.md`; `design-system/DESIGN_SYSTEM.md`; `docs/quality/KNOWN_INCIDENTS.md`; `docs/release/RELEASE_LEDGER.md`; [rà soát 18/11](ux-audit-2026-11-18.md); [hàng 7 bước](../active/2026-11-24-ux-sequence.md); [roadmap A–E](../active/2026-11-14-roadmap-retention-loop.md); [chia sẻ và hành trình học viên](social-sharing-strategy-2026-11-29.md); [mô hình trả phí](paid-tier-ux-2026-11-18.md); [trợ lý Chút](ai-assistant-central-design.md); [lớp trực tiếp](live-class-design-2026-11-24.md); [workspace v2](teacher-workspace-v2-2026-11-29.md); [rà soát workspace](workspace-review-2026-11-27.md); [vai người duyệt](reviewer-role-design.md); [duyệt hàng loạt](../active/2026-11-29-owner-bulk-review-lessons-courses.md); [chỉnh sửa cho giảng viên](../active/2026-11-29-teacher-editing-reading-units-guidance.md).

## Phụ lục C — Nguồn ngoài khác

- Rào cản của người chưa tập yoga: [BMC Complementary Medicine and Therapies 2023, bảng 5](https://bmccomplementmedtherapies.biomedcentral.com/articles/10.1186/s12906-023-04229-9/tables/5) (chưa đọc được toàn văn, quốc gia và cách lấy mẫu chưa xác minh).
- Nỗi sợ tập sai của người mới: [Int. J. Yoga 2022](https://doaj.org/article/31088fe1b85249e98ff44a92a7748c2d).
- Ngày nghỉ dự phòng giúp giữ mục tiêu: [Sharif & Shu, UCLA Anderson Review](https://anderson-review.ucla.edu/emergency-reserves/).
- Thử nghiệm chuỗi ngày của Duolingo: [blog 2020](https://blog.duolingo.com/improving-the-streak), [Lenny's Newsletter 2024](https://www.lennysnewsletter.com/p/duolingo-streaks).
- Thanh toán ở Việt Nam: [Antom 2025](https://knowledge.antom.com/most-popular-payment-methods-in-vietnam), [2C2P](https://2c2p.com/blog/vietnam-payment-methods); chi tiêu số: [VnEconomy](https://en.vneconomy.vn/next-challenge-for-vietnams-mobile-app-market.htm).
- Tỷ trọng gói năm và ngày bắt đầu dùng thử: [Adapty](https://adapty.io/blog/health-fitness-app-subscription-benchmarks/); 35% lượt hủy gói năm rơi vào tháng đầu: [RevenueCat](https://www.revenuecat.com/blog/growth/subscription-app-trends-benchmarks-2026).
- Peloton: [kết quả quý 2 năm tài chính 2026](https://investor.onepeloton.com/news-releases/news-release-details/peloton-announces-q2-fy2026-financial-results). Strava: [báo cáo Year in Sport 2025](https://www.endurancesportswire.com/strava-releases-12th-annual-year-in-sport-trend-report-revealing-that-doomscrolling-is-out-movement-is-in/).
- Insight Timer trả giảng viên: [trang trợ giúp](https://insight-timer.freshdesk.com/support/solutions/articles/67000664874-how-can-teachers-earn-revenue-from-their-work-).
