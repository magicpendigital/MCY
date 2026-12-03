# Chữ nháp cho LC0 (lớp trực tuyến) — NHÁP, chưa duyệt

Ngày soạn: 2026-12-04. Trạng thái: **đề xuất, chưa duyệt**. Mọi đoạn dưới đây là bản nháp của người soạn; chưa có ai (Owner, người duyệt chuyên môn, người phụ trách pháp lý) đã đọc hay chấp nhận. Tài liệu này không phải hồ sơ duyệt và không phải văn bản pháp lý.

Nguồn: [live-class §11–§12](live-class-design-2026-11-24.md) (luồng, thanh toán ngoài app, chính sách vắng/hủy đề xuất, đồng ý ghi hình), [teacher-pilot](../active/2026-11-26-teacher-pilot.md) (quyết định 8 đến 12, `teacher_sharing`), [giọng Chút](ai-assistant-central-design.md) mục 7 (giọng điệu), `src/classes/` (màn Lớp của tôi hiện có: chỉ đọc, hiện số buổi và nhận xét đã gửi).

## Quy tắc giọng đã dùng

- Xưng "mình", gọi "bạn". Câu ngắn. Không dấu chấm than, không biểu tượng cảm xúc.
- Không hứa kết quả cơ thể, không từ ngữ điều trị, không số phần trăm. Mời, không ra lệnh. Không nhắc nợ hay gây cảm giác có lỗi khi vắng.
- Trong chữ gửi học viên dùng "người phụ trách" (người xác nhận ghi danh) và "giảng viên" (người dạy). Không dùng chữ "Owner" trước mặt học viên.
- Chỗ trong `{ngoặc nhọn}` là dữ liệu thật điền lúc chạy. Chỗ trong `[ngoặc vuông]` là **con số hoặc quyết định chờ Owner chốt**, không phải chữ cuối.
- Không có giá, không có số tài khoản, không có hướng dẫn chuyển khoản trong bất kỳ màn nào của ứng dụng dưới đây.

---

## (a) Trang "Lớp trực tuyến" cho học viên

**NHÁP — cần Owner đọc nguyên văn**

Tiêu đề trang: **Lớp trực tuyến**

Đoạn mở:
> Ngoài video tự tập, bạn có thể học cùng một giảng viên qua buổi trực tuyến. Có hai cách: học 1-1 hoặc học theo nhóm.

Thẻ 1:
> **Học 1-1**
> Buổi riêng giữa bạn và giảng viên, theo lịch hai bên hẹn với nhau.

Thẻ 2:
> **Lớp nhóm trực tuyến**
> Học cùng một nhóm theo lịch của từng đợt. Số người mỗi đợt có thể khác nhau, tùy số bạn đăng ký.

Khối "Cách ghi danh" (nói thật về việc ghi danh do người phụ trách xác nhận):
> **Cách ghi danh**
> Bạn gửi đăng ký quan tâm. Người phụ trách xem và liên hệ lại với bạn qua email của tài khoản hoặc kênh bạn chọn.
> Ghi danh chỉ có hiệu lực khi người phụ trách xác nhận. Khi đó lớp mới hiện trong mục "Lớp của tôi".
> Gửi đăng ký quan tâm chưa phải là ghi danh, và bạn chưa phải quyết định gì.

Nút chính: **Đăng ký quan tâm**
Nút phụ: **Liên hệ người phụ trách**

Biểu mẫu sau khi chạm nút chính (nháp, chỉ ba mục):
> Bạn quan tâm hình thức nào? ( ) Học 1-1  ( ) Lớp nhóm  ( ) Cả hai
> Bạn muốn được liên hệ qua đâu? [chỉ điền nếu khác email của tài khoản]
> Mình chỉ gửi những thông tin này cho người phụ trách để họ liên hệ với bạn. Bạn có thể rút đăng ký bất cứ lúc nào.

Thông báo sau khi gửi:
> Mình đã ghi nhận đăng ký quan tâm của bạn. Người phụ trách sẽ liên hệ với bạn. Bạn chưa được ghi danh cho tới khi nhận được xác nhận.

Dòng chân trang:
> Buổi học nhóm có thể được ghi hình. Bạn có quyền từ chối; xem mục "Ghi hình buổi học".
> Lớp trực tuyến không thay thế tư vấn y tế. Nếu bạn đang đau, có bệnh nền hoặc đang mang thai, hãy hỏi người có chuyên môn trước khi tham gia.

Hai phương án cho khối chi phí (Owner chọn một; mặc định đề xuất là A cho tới khi Owner nói đợt thử có thu phí):
> **A (đợt thử miễn phí):** Không có dòng nào về tiền.
> **B (có chi phí, trao đổi ngoài ứng dụng):** "Nếu có chi phí, người phụ trách sẽ trao đổi riêng với bạn ngoài ứng dụng trước khi ghi danh. Ứng dụng không thu tiền và không hiện giá."

Ghi chú vận hành (không hiện cho học viên): theo live-class §12(c), LC0 chỉ chạy trên web cho tới khi kiểm xong chính sách Google Play; bản Android không hiện trang này.

---

## (b) Trạng thái trong "Lớp của tôi"

**NHÁP — cần Owner đọc nguyên văn** (mỗi trạng thái một khối)

**1. Chưa ghi danh** (không có lớp nào)
> **Bạn chưa có lớp nào.**
> Khi người phụ trách xác nhận ghi danh, lớp của bạn sẽ hiện ở đây.
> Nút: **Xem lớp trực tuyến**

**2. Đã ghi danh**
> Nhãn: **Đã ghi danh**
> **{tên lớp}** · {Học 1-1 hoặc Lớp nhóm} · {tên giảng viên}
> Người phụ trách xác nhận ghi danh ngày {ngày}.
> Đã học {n} trên {tổng} buổi. (chỉ hiện khi có số buổi)
> Nhận xét của giảng viên: nếu chưa có, "Giảng viên chưa gửi nhận xét nào." Nếu có, danh sách như màn hiện tại.

**3. Buổi sắp tới**
> **Buổi sắp tới**
> {thứ}, {ngày} lúc {giờ} · {tên lớp}
> Link vào lớp chỉ hiện ở đây, cho người đã ghi danh.
> Nút: **Vào lớp** (hiện khi link đã có)
> Dòng phụ: "Nếu bạn không dự được, bạn có thể báo trước [2 giờ] để giảng viên biết. Việc báo không bắt buộc và bạn không mất quyền gì. Bạn xem lại bản ghi (nếu buổi có ghi) và nộp bài tập trong [7 ngày] sau buổi."

**4. Hết hạn**
> **Quyền tham gia lớp này đã hết hạn** ngày {ngày}.
> Nếu bạn muốn học tiếp, hãy liên hệ người phụ trách.
> Nút: **Liên hệ người phụ trách**

**5. Không có quyền** (mở trang khi tài khoản không có ghi danh, hoặc đang dùng tài khoản khác)
> **Bạn chưa có quyền xem mục này.**
> Có thể tài khoản này chưa được ghi danh, hoặc bạn đang đăng nhập bằng tài khoản khác. Bạn có thể đăng nhập lại hoặc liên hệ người phụ trách.

**6. Không tải được** (thêm, vì màn hiện tại phân biệt "không có quyền" với "không tải được")
> **Mình chưa tải được lớp của bạn.**
> Bạn thử lại sau ít phút. Nếu vẫn không được, hãy liên hệ người phụ trách.
> Nút: **Thử lại**

---

## (c) Chính sách vắng và hủy cho học viên đọc trước khi chuyển khoản

**NHÁP — cần Owner đọc nguyên văn. ĐỀ XUẤT, chờ Owner chốt các con số.**

Mọi số trong `[ngoặc vuông]` dưới đây là **đúng các số đã đề xuất ở live-class §12**, giữ nguyên, không thêm số mới. Chúng chưa được Owner chốt. Người soạn không tự đặt giá, mức hoàn tiền hay thời hạn nào.

Vị trí hiển thị (trong ứng dụng, trang web hay email) và việc chữ này đi kèm hướng dẫn thanh toán ngoài ứng dụng là quyết định của Owner. Theo live-class §11, ứng dụng không hiện hướng dẫn chuyển khoản; đoạn chính sách dưới đây không chứa hướng dẫn đó.

> **Chính sách vắng và hủy (bản đề xuất)**
>
> Hãy đọc trước khi bạn ghi danh. Các điều dưới đây là đề xuất, có thể thay đổi trước khi chốt. Đây là thông tin để bạn nắm cách lớp vận hành, không phải tư vấn pháp lý.
>
> **Lớp nhóm trực tuyến**
> 1. Nếu bạn vắng, bạn không được hoàn tiền và không có buổi bù. Bạn xem lại bản ghi trong thời hạn của khóa và nộp bài tập trong [7 ngày] sau buổi để được giảng viên nhận xét như người có mặt.
> 2. Nếu buổi không có bản ghi (lỗi ghi, hoặc cả lớp từ chối ghi hình), giảng viên gửi tóm tắt buổi và bài tập. Nếu có đợt khác cùng nội dung, bạn có thể vào học buổi đó.
> 3. Bạn có thể báo vắng trước [2 giờ] để giảng viên biết. Việc báo không bắt buộc và bạn không mất quyền gì.
> 4. Nếu giảng viên hủy hoặc dời buổi, bạn được báo trước [24 giờ] qua email và hộp thư trong ứng dụng, và buổi được dời sang ngày khác. Nếu hủy sát giờ hoặc giảng viên không tới, cả lớp được một buổi bù. Từ lần thứ hai trong cùng một khóa, bạn được hoàn tiền phần buổi đó theo chính sách hoàn tiền. [Chữ chính sách hoàn tiền áp dụng cho lớp trực tuyến: chờ Owner]
> 5. Nếu đợt mở có quá ít người đăng ký, giảng viên có thể gộp sang đợt sau. Khi đó bạn chọn chuyển sang đợt sau hoặc được hoàn tiền đầy đủ.
>
> **Học 1-1**
> 1. Bạn dời lịch miễn phí nếu báo trước [24 giờ].
> 2. Nếu bạn báo muộn hơn [24 giờ] hoặc không tới, buổi được tính là đã dùng. Mỗi gói có [1 lần] ngoại lệ khi bạn ốm hoặc có việc gấp.
> 3. Nếu bạn tới muộn, buổi vẫn kết thúc đúng giờ đã hẹn.
> 4. Nếu giảng viên dời hoặc hủy, bạn dời miễn phí. Nếu giảng viên không tới, bạn được thêm một buổi.
> 5. Gói buổi có hạn dùng: số buổi nhân với [1 tuần], ví dụ 8 buổi dùng trong 8 tuần. Hết hạn thì các buổi còn lại hết hiệu lực, trừ khi người phụ trách gia hạn cho bạn.
> 6. Buổi 1-1 mặc định không ghi hình. Chỉ ghi khi bạn yêu cầu và đồng ý, và bản ghi chỉ mình bạn xem.
>
> **Chung**
> Mọi lần dời, hủy hay ghi danh đều được ghi lại: ai làm và lúc nào. Nếu bạn thấy ghi chép chưa đúng, hãy liên hệ người phụ trách.

Chỗ người soạn cố ý để trống: **chữ về hoàn tiền**. Live-class §12 viết "hoàn tiền theo quy định 21/11 (7 ngày, 30%, 48 giờ, phản hồi trong 2 ngày làm việc)". Khi đối chiếu `paid-tier-ux-2026-11-18.md` mục 8, các số đó là chính sách cho **khóa quay sẵn và thuê bao** (7 ngày, đã xem chưa quá 30 phần trăm số bài, 48 giờ sau tự gia hạn), không rõ có áp cho lớp trực tuyến hay không. Người soạn không ghép các số đó vào chữ gửi học viên.

---

## (d) Hai chữ đồng ý

### (d1) Chia sẻ với giảng viên (`teacher_sharing`)

**NHÁP — cần Owner đọc nguyên văn.** Đây là chữ để xem xét, không phải điều khoản pháp lý đã duyệt. Khóa đồng ý trong mã vẫn là `teacher_sharing`; chữ hiện tại ở màn Cá nhân là "Đồng ý chia sẻ với giáo viên" (xem câu hỏi 7).

> **Chia sẻ với giảng viên của lớp này**
>
> Nếu bạn đồng ý, giảng viên của lớp này xem được:
> - tên hiển thị của bạn;
> - bài tập bạn nộp cho đúng lớp này.
>
> Giảng viên không xem được check-in, nhật ký hay Hành trình của bạn.
>
> Bạn rút đồng ý lúc nào cũng được. Khi bạn rút, giảng viên không còn xem được ngay.
> Bạn không đồng ý vẫn dùng ứng dụng bình thường. Riêng bài tập sau buổi cần đồng ý này thì giảng viên mới xem và nhận xét được.
>
> Thời hạn chia sẻ: [Owner quyết].
>
> Nút: **Đồng ý chia sẻ** · **Để sau**

### (d2) Đồng ý ghi hình, riêng từng học viên

**NHÁP — cần Owner đọc nguyên văn.** Cần người phụ trách pháp lý xem trước khi dùng (hình ảnh và giọng nói là dữ liệu cá nhân; live-class §8). Chữ này không phải tư vấn pháp lý.

> **Ghi hình buổi học**
>
> Buổi học nhóm có thể được ghi hình để người vắng xem lại. Khung hình ưu tiên chỉ có giảng viên.
>
> Nếu bạn đồng ý, hình ảnh và giọng nói của bạn có thể xuất hiện trong bản ghi.
> Bản ghi chỉ mở cho tài khoản đã ghi danh lớp này và được giữ [số ngày: Owner quyết]. Bạn có thể xin xóa.
> Bản ghi được lưu ở dịch vụ video ở chế độ không công khai. Ứng dụng không hiện link, nhưng không thể ngăn người có link chia sẻ nó.
>
> **Bạn có quyền từ chối.** Nếu bạn từ chối, bạn vẫn học bình thường: bạn tắt camera và ẩn tên trong buổi, hoặc buổi đó chỉ ghi phần giảng viên. Bạn không mất quyền gì.
>
> Bạn đổi ý lúc nào cũng được, kể cả sau khi đã đồng ý. Từ buổi sau, bạn không còn xuất hiện trong bản ghi.
>
> Buổi 1-1 mặc định không ghi hình. Chỉ ghi khi bạn yêu cầu và đồng ý.
>
> Nút: **Đồng ý ghi hình** · **Không đồng ý**

---

## (e) Mẫu thông báo trong ứng dụng

**NHÁP — cần Owner đọc nguyên văn.** Nhắc theo đồng ý "thông báo" của học viên, không gửi khi học viên chưa bật. Mỗi mẫu có tiêu đề và nội dung hai câu trở xuống.

**1. Đã ghi danh**
> Tiêu đề: **Bạn đã được ghi danh**
> Nội dung: Người phụ trách đã xác nhận ghi danh lớp {tên lớp}. Lịch và nhận xét của giảng viên hiện trong "Lớp của tôi".

**2. Buổi sắp tới**
> Tiêu đề: **Buổi học sắp bắt đầu**
> Nội dung: {tên lớp} bắt đầu lúc {giờ}, {ngày}. Link vào lớp có trong "Lớp của tôi".

**3. Đổi lịch**
> Tiêu đề: **Lịch buổi học đã đổi**
> Nội dung: Buổi {tên lớp} chuyển sang {giờ mới}, {ngày mới}. Nếu lịch mới chưa hợp với bạn, bạn có thể báo vắng, không bắt buộc.

**4. Hủy buổi** (thêm vì chính sách có buổi bù)
> Tiêu đề: **Buổi học đã hủy**
> Nội dung: Buổi {tên lớp} ngày {ngày} đã hủy. Người phụ trách sẽ báo lịch bù cho bạn.

---

## Câu hỏi cho Owner

1. **Đợt thử có thu phí không?** Teacher-pilot ghi pilot miễn phí, live-class §11 ghi chuyển khoản ngoài app. Cả hai chưa khớp; khối chi phí ở (a) phải chọn phương án A hoặc B.
2. **Chữ hoàn tiền cho lớp trực tuyến** là gì? Số "7 ngày, 30%, 48 giờ, 2 ngày làm việc" của chính sách 21/11 vốn dành cho khóa quay sẵn và thuê bao. Có áp cho lớp không, hay Owner đặt chữ riêng?
3. Chốt (hoặc sửa) từng con số đề xuất: [7 ngày] nộp bài, [2 giờ] báo vắng, [24 giờ] báo dời, [1 lần] ngoại lệ, [1 tuần] mỗi buổi của gói 1-1.
4. Chữ chính sách vắng/hủy hiện ở đâu: trong ứng dụng (màn nào), trang web riêng, hay chỉ trong email/Zalo gửi trước khi ghi danh?
5. Bản ghi giữ bao nhiêu ngày? Sau khi học viên rút đồng ý ghi hình, bản ghi cũ có xóa phần có hình họ không?
6. Thời hạn chia sẻ `teacher_sharing`: theo từng lớp, theo đợt hay đến khi rút?
7. Gọi người dạy là "giảng viên" hay "giáo viên"? Màn Cá nhân hiện dùng "giáo viên"; tài liệu kế hoạch dùng "giảng viên". Nháp này dùng "giảng viên".
8. "Người phụ trách" có phải cách gọi đúng cho người xác nhận ghi danh (Owner hay giảng viên)? Học viên có thấy tên và kênh liên hệ của người đó không?
9. Biểu mẫu "Đăng ký quan tâm" lưu ở đâu và ai xem được? Việc này cần thiết kế dữ liệu và đồng ý riêng; nháp chỉ viết chữ.
10. Sau khi hết hạn, học viên còn xem được gì (nhận xét đã gửi, bản ghi)? Khối "Hết hạn" ở (b) chưa nói, để chờ quyết định.
11. Thời điểm nhắc "buổi sắp tới" (trước bao lâu) và có gửi email kèm `.ics` hay chỉ thông báo trong ứng dụng?

## Điểm người soạn không chắc

- Toàn bộ chữ chưa qua người đọc tiếng Việt bản ngữ; cần Owner kiểm dấu và giọng. Người soạn đã cố giữ câu ngắn, nhưng một số câu trong (c) và (d2) dài vì phải nói đủ điều kiện.
- (c) và (d2) liên quan tới người tiêu dùng và dữ liệu cá nhân (Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15, theo live-class §8, đã đánh dấu cần kiểm). Người soạn không biết chữ nào đủ hay đúng luật; chỉ người phụ trách pháp lý của Owner mới xác nhận.
- Câu "không thể ngăn người có link chia sẻ nó" trong (d2) là cách nói trung thực về rủi ro Owner đã chấp nhận (live-class §12, quyết định Y-a); Owner có thể muốn nói nhẹ hơn, nhưng người soạn khuyên không bỏ ý này.
- Câu "Đã học {n} trên {tổng} buổi" dựa vào dữ liệu `sessions` và `completed` hiện có; người soạn chưa kiểm xem "tổng" có sẵn trong dữ liệu hay không.
- Phương án B (chi phí trao đổi ngoài ứng dụng) vẫn có thể bị coi là hướng dẫn thanh toán theo chính sách Play; live-class §11 đánh dấu cần kiểm lại. Đó là lý do đề xuất mặc định A và chỉ web.
- Chưa có thiết kế (design canvas) cho các màn này; theo cổng thiết kế, không viết mã cho tới khi Owner duyệt nguyên mẫu. Chữ ở đây chỉ là đầu vào cho nguyên mẫu.
