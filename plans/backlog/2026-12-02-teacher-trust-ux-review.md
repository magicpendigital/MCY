# Rà soát UI/UX: niềm tin vào giảng viên, nhìn từ học viên — 2026-12-02

Nguồn: lời Owner 2/12 ("trang hồ sơ giảng viên cần trau chuốt, nhiều nội dung tin cậy hơn, chứng chỉ yoga nên hiện trên MCY; phân tích luồng UI/UX từ góc học viên"). Dựa trên mã hiện tại của `main` (`07e4975`) và [rà soát toàn diện 29/11](product-ux-review-2026-11-29.md); **chưa chạy thử trên Preview hay máy thật** (CHƯA CHẠY), nên mục "thấy" chỉ là đọc mã. Kế hoạch đi kèm: [chứng chỉ công khai](../active/2026-12-02-teacher-certificates-public.md), [bật hiển thị hàng loạt](../active/2026-12-02-bulk-visibility.md). Bản vẽ: [mock](../active/2026-12-02-bulk-visibility-and-teacher-trust-mock.html).

## 1. Học viên cần quyết định gì ở trang giảng viên

Học viên (người mới, ngại tập sai, chưa trả tiền) hỏi ba câu theo thứ tự, và trang phải trả lời đúng thứ tự đó trong màn hình đầu:

1. **Người này có đủ chuyên môn để tôi tin không?** (nỗi sợ lớn nhất của người mới, mục 3.1 của rà soát 29/11: "tập sai gây hại")
2. **Có hợp với tôi không?** (cổ vai, văn phòng, người lớn tuổi, đang đau)
3. **Thử được ngay không, tốn gì?** (bài miễn phí, độ dài)

## 2. Hiện trạng (đọc mã)

| # | Điều có | Ở đâu |
|---|---|---|
| 1 | Trang giảng viên: ảnh 64 px (chữ cái đầu nếu chưa có), tên, nhãn ✓, "x năm dạy · ngôn ngữ", một câu giới thiệu, chip chuyên môn, video giới thiệu bấm mới tải, "Phù hợp với ai", "Lưu ý", "Khóa và bài miễn phí", "Câu chuyện", "Cách dạy" | `src/courses/TeacherScreen.tsx` |
| 2 | Nhãn ✓ "Hồ sơ đã được MCY kiểm tra" mở bảng giải thích (không phải bảo đảm kết quả) | cùng tệp |
| 3 | Thẻ giảng viên chỉ nằm trên trang bài học trong khóa | `CourseDetailScreen.tsx:171` |
| 4 | Chứng chỉ: GV tải tệp vào kho riêng; Owner xem bằng link 5 phút và nhận/không nhận; **học viên không thấy gì ngoài ✓** (quyết định B2: "học viên không thấy tệp, số, nơi cấp") | `TeacherCertificates.tsx`, `teacherCertificateContract.ts` |
| 5 | Phía giảng viên: bảng "Trang của bạn trên app học viên" (4 hàng), Lưu hồ sơ là gửi | `TeacherPageChecklist.tsx` |

## 3. Vấn đề, xếp theo tác động lên học viên

Mức: C cao, T trung bình, Th thấp. Mã TT để tham chiếu trong kế hoạch.

| Mã | Vấn đề | Vì sao học viên bị ảnh hưởng | Mức | Phương án |
|---|---|---|---|---|
| TT-01 | **Bằng chứng mạnh nhất bị giấu.** Học viên chỉ thấy dấu ✓ và chữ chung chung; không biết "kiểm" là kiểm chứng chỉ gì, của ai cấp, năm nào | Câu hỏi 1 chỉ được trả lời bằng một lời hứa, không phải bằng sự kiện. Người hay nghi ngờ coi ✓ là trang trí | C | Hiện danh sách "Chứng chỉ yoga" (tên, nơi cấp, năm, ngày MCY xem, link kiểm tra ở nơi cấp nếu có) và **ảnh/PDF chứng chỉ** khi GV tick "Hiện trên trang giảng viên" và Owner đã nhận (Owner quyết 2/12); GV bỏ tick thì ẩn ngay |
| TT-02 | **Chỉ có một lối vào trang giảng viên**: chạm thẻ trên trang bài học. Khám phá và Hôm nay không có lối nào | Người so sánh giảng viên (nhóm gần quyết định mua nhất) không tìm được; lối "theo giảng viên" nằm trong HV-15 nhưng chưa làm | C | Dải "Giảng viên" ở Khám phá, chỉ hiện khi có ít nhất một trang đã xuất bản; bắt đầu bằng 1 thẻ |
| TT-03 | Thẻ giảng viên trên trang bài học chỉ ghi chuyên môn đầu và số năm; không nhắc chứng chỉ | Học viên quyết định chạm hay không ngay tại thẻ | T | Dòng phụ có thể ghi "2 chứng chỉ yoga" (đếm từ dữ liệu công khai, không đếm cái chưa đồng ý hiện) |
| TT-04 | Ảnh 64 px trên trang giảng viên | Niềm tin với người dạy đến từ khuôn mặt; ảnh nhỏ như biểu tượng | T | Ảnh 96 px trên trang, giữ 40–48 px ở thẻ. **Đổi quyết định B3 (giữ 64 px): cần Owner** |
| TT-05 | Thứ tự trang: "Lưu ý" đứng trước khóa miễn phí, câu chuyện và cách dạy ở cuối | Cảnh báo trước lời mời thử làm người mới chùn; nhưng giấu lưu ý thì mất tin cậy | T | Thứ tự đề xuất: Ai dạy → Chứng chỉ → Phù hợp với ai → Thử miễn phí → Lưu ý an toàn → Câu chuyện/Cách dạy. Lưu ý giữ nguyên chữ, chỉ dời xuống dưới khóa; **không ẩn, không đưa vào chỗ phải bấm mở** |
| TT-06 | Dòng khóa chỉ ghi "n bài · YouTube" | Học viên cần biết dài bao lâu, hợp mức nào; chữ "YouTube" là chi tiết kỹ thuật | T | "n bài · khoảng x phút" (thời lượng đã có từ wizard bài video); bỏ chữ "YouTube" khỏi dòng chính |
| TT-07 | Bảng giải thích ✓ nói "đã xem chứng chỉ" mà không nói xem cái gì, khi nào | Nếu hiện chứng chỉ, bảng phải khớp: hai mức khác nhau (MCY đã xem; nơi cấp có tra cứu) | T | Viết lại chữ theo hai mức; không dùng chữ "xác thực" cho mức chỉ-MCY-xem |
| TT-08 | Không có chỗ nói "chưa có chứng chỉ" cho giảng viên chưa gửi | Nếu ẩn cả mục, học viên không thấy khác biệt; nếu ghi "chưa có" thì thành bêu | Th | Giữ: không có mục, không có ✓, không ghi "chưa". Quy tắc mời GV chưa đòi chứng chỉ (Owner 29/11) giữ nguyên |
| TT-09 | Phía giảng viên: không có "xem như học viên" trước khi gửi | GV viết trong form dài, không thấy trang kết quả nên khó trau chuốt; hồ sơ nghèo nội dung | T | Nút "Xem trang như học viên" ngay trong "Hồ sơ của tôi" dùng đúng `TeacherScreen` với dữ liệu nháp, ghi rõ "bản xem thử, chưa hiện cho học viên" |
| TT-10 | Phía giảng viên: chưa có gợi ý "hồ sơ mạnh" | Nhiều ô tùy chọn (video, câu chuyện, ảnh) bị bỏ trống | Th | Thước đo mềm "Trang đầy đủ 5/7" kèm lý do từng ô giúp học viên thế nào; không chặn gửi |

## 4. Phân tích theo nhóm người dùng

| Nhóm | Việc cần làm trên trang | Hiện nay | Sau đề xuất |
|---|---|---|---|
| **Khách mới, lo tập sai** (nhóm quyết định thành công) | Thấy ngay người dạy có đào tạo bài bản; biết bài nào tập thử được | Phải tin dấu ✓; không thấy chứng chỉ; lưu ý nằm trước lời mời thử | Chứng chỉ có tên cụ thể ở màn hình đầu; thử miễn phí trước lưu ý; lưu ý vẫn hiện trọn |
| **Người đang đau/thận trọng** | Biết giới hạn của người dạy, không bị hứa hẹn quá | "Lưu ý" có, chữ do GV viết và Owner đọc | Giữ; thêm dòng cố định dưới chứng chỉ "Không thay thế ý kiến bác sĩ"; **không** dùng chứng chỉ để ngụ ý chữa trị |
| **Học viên có tài khoản, quay lại** | Tìm lại giảng viên mình thích | Phải nhớ khóa nào để mở lại | Dải "Giảng viên" ở Khám phá; (sau) lưu giảng viên yêu thích — chưa làm, cần kế hoạch riêng |
| **Người so sánh/sắp trả tiền** | So hai ba giảng viên theo chứng chỉ, năm dạy, chuyên môn | Không có chỗ so sánh | Thẻ trong dải có cùng bốn dòng (ảnh, tên, chuyên môn, số chứng chỉ); mở trang để xem chi tiết. Không làm bảng so sánh bên cạnh nhau trong đợt này |
| **Giảng viên trên máy tính bảng** | Viết hồ sơ, thấy kết quả, gửi chứng chỉ, biết vì sao chưa hiện | Form dài, không xem thử; chỉ bảng 4 hàng sau khi lưu | Xem thử như học viên; công tắc "Hiện trên trang giảng viên" từng chứng chỉ có giải thích |
| **Owner (người duyệt)** | Duyệt nhanh, không lỡ chữ hứa hẹn, kiểm soát điều công khai | Duyệt hồ sơ có nhắc từ cấm; chứng chỉ chỉ nhận/không nhận | Khi nhận chứng chỉ, Owner thấy đúng dòng chữ sẽ hiện công khai và có thể sửa/ không cho hiện; thu hồi là tắt ngay |

## 5. Điều không nên làm

- **Cập nhật 2/12:** Owner quyết hiện cả ảnh/PDF, GV tự tick từng chứng chỉ. Vì vậy không còn là "không hiện tệp"; thay bằng ràng buộc: chỉ hiện bản công khai GV đã tick (tên tệp ngẫu nhiên, kho công khai riêng), cảnh báo che số chứng chỉ/ngày sinh/địa chỉ, cho tải bản đã che, ảnh bỏ EXIF, PDF chỉ mở bằng liên kết, bỏ tick là gỡ ngay. Không hiện tên tệp gốc, ghi chú Owner, email. Quyết định B2 ("học viên không thấy tệp") được thay bằng quyết định này; GV đã gửi trước đó **chưa** được coi là đồng ý: mặc định bỏ tick cho tới khi chính họ bật.
- Không viết "đã xác thực", "được công nhận", "đảm bảo": MCY chỉ nói điều đã làm ("đã xem chứng chỉ giảng viên gửi", "tháng 11/2026").
- Không dùng chứng chỉ làm lý do khóa hay mời mua; không đưa vào chỗ người báo đau (giữ quy tắc 3.3 của rà soát 29/11).
- Không bắt buộc chứng chỉ khi mời giảng viên, cho tới khi Owner hỏi luật sư (kế hoạch đợt B mục 4, Thông tư 11/2016 và NĐ 36/2019 chỉ được trích từ kế hoạch này, tôi chưa tự đọc lại luật).
- Không thêm xếp hạng sao hay đánh giá công khai (Owner 27/11: chưa làm).

## 6. Chưa kiểm

- Chạy thử trang giảng viên trên Preview 390 px và máy thật iOS 15 (CHƯA CHẠY).
- Chưa có số đo: chưa biết bao nhiêu học viên chạm vào thẻ giảng viên (chưa có đo ẩn danh, K2 của rà soát 29/11).
- Chưa kiểm xem người học thật hiểu "Hồ sơ đã được MCY kiểm tra" thế nào; đề xuất thử nghiệm 5 người trước khi bật rộng.
