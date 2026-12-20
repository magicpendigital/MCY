# NHÁP — Rà chữ đồng ý đo lường (`measurement-review-0.1` → `measurement-review-0.2`)

**Owner 20/12 (chat): chọn Phương án A** (mục 3, nguyên văn). Chữ này nay là `measurement-review-0.2` trong `src/i18n/measure.ts` (sheet có danh sách thật, nút "Để sau" bằng nút "Đồng ý", link chính sách). Đường dẫn "Cá nhân → Quyền riêng tư" khớp màn thật (tab "Cá nhân", tiêu đề màn "Quyền riêng tư"; hàng ở màn Cá nhân ghi "Quyền riêng tư và đồng ý"). Vẫn là chữ rà, **không** phải phê duyệt pháp lý; đo lường vẫn **ĐÓNG** (`MEASURE_OFFER_OPEN=false`). Máy chủ chỉ nhận bản chữ Owner liệt kê trong công tắc đo lường; khi mở, liệt kê `measurement-review-0.2`. Máy đã đồng ý bản 0.1 bị tạm dừng tới khi đồng ý lại, và vẫn tắt + xóa được (lệnh xóa không kèm mã bản).

**NHÁP cho Owner. Không phải bản duyệt, không phải ý kiến pháp lý, không thay chữ "đã chốt".** Soạn 19/12/2026. Chữ gốc: mục 6.1 của `plans/active/2026-12-18-anonymous-measurement-p1-1.md`. Tôi không ghi nhận chữ nào là đã duyệt; chữ bên dưới chỉ là gợi ý để Owner chọn, sửa hoặc bỏ.

## 1. Chữ gốc (để so)
> **Giúp chúng tôi biết app có ích không**
> Nếu bạn đồng ý, app gửi vài con số đếm ẩn danh: có mở app không, có bắt đầu hay xem xong một bài không, có hoàn thành một ngày của chương trình 7 ngày không, có mở và lưu check-in không, có bấm chia sẻ không.
> Chúng tôi **không** gửi tên, email, nội dung check-in, vùng cơ thể, cảm nhận hay bài cụ thể bạn xem. Các số này gắn với một mã ngẫu nhiên trên máy này, không gắn với tài khoản của bạn, và chỉ dùng để cải thiện app.
> Bạn tắt bất cứ lúc nào trong Cá nhân → Quyền riêng tư; khi tắt, mã trên máy được xóa và chúng tôi xóa các số đã gửi từ máy này. Không đồng ý thì app vẫn dùng bình thường.
> [Đồng ý] [Để sau]

## 2. Đánh giá độ dễ đọc (mức lớp 8)
Cách đo của tôi là **ước lượng bằng mắt**, không phải công thức đã hiệu chỉnh cho tiếng Việt: đếm độ dài câu, từ vay mượn, cụm trừu tượng. Chưa thử với người đọc thật (xem mục 5).

| Chỗ | Vấn đề | Mức |
|---|---|---|
| Tiêu đề "Giúp chúng tôi biết app có ích không" | Rõ. Nhưng "app" và "ứng dụng" lẫn lộn (trang chính sách dùng "ứng dụng") | Nhẹ |
| Câu 2 (liệt kê 5 việc đếm) | **Một câu dài 55 từ**, năm mệnh đề "có... không" liền nhau; người đọc trên điện thoại dễ bỏ qua. Nên tách thành gạch đầu dòng | **Cao** |
| "con số đếm ẩn danh" | "Ẩn danh" hứa hơn mức đúng: mã ngẫu nhiên theo máy là giả danh, không phải vô danh (kế hoạch mục 6.4, 12). Có thể làm người đọc tin là không thể nối các số của cùng một máy | **Cao (về trung thực)** |
| "một mã ngẫu nhiên trên máy này" | Người đọc lớp 8 có thể không hiểu "mã ngẫu nhiên" dùng để làm gì và vì sao cần. Thiếu một vế ngắn: "để đếm một máy chỉ một lần" | Vừa |
| "không gắn với tài khoản của bạn" | Rõ và quan trọng. Giữ | Tốt |
| "chỉ dùng để cải thiện app" | Mơ hồ: ai xem? Nên nói "chỉ chúng tôi xem số tổng hợp" | Vừa |
| "khi tắt, mã trên máy được xóa và chúng tôi xóa các số đã gửi từ máy này" | Đúng và rõ, nhưng **không nói trường hợp mất mạng** (xóa được thử lại khi mở app) và **không nói giữ tối đa 90 ngày** | Vừa |
| "Không đồng ý thì app vẫn dùng bình thường." | Tốt, đặt đúng chỗ. Có thể đưa lên sớm hơn | Tốt |
| Nút [Đồng ý] [Để sau] | Cân bằng. "Để sau" không nói rõ kết quả: có bị hỏi lại liên tục không? Nên có dòng nhỏ "Bạn có thể bật sau trong Cá nhân → Quyền riêng tư" | Vừa |
| Thiếu | (1) không nói thời gian giữ 90 ngày; (2) không nói đây là mã theo từng máy, đổi mỗi 90 ngày; (3) không nói địa chỉ mạng nhà cung cấp có thể ghi **[CHƯA KIỂM]**: viết "không có IP" là sai, nên không thêm câu đó; (4) không có đường dẫn tới chính sách | Vừa |

Ghi chú về trung thực (không phải về văn phong): chữ gốc **không** nói "ẩn danh tuyệt đối" và **không** hứa "không IP" — đúng. Hai điều nên giữ ngoài chữ: không thêm "an toàn tuyệt đối", không thêm "không thể truy ngược".

## 3. Hai cách viết lại (NHÁP)

### Phương án A — ngắn, theo gạch đầu dòng (hợp màn nhỏ, ít chữ)
> **Giúp chúng tôi biết ứng dụng có ích không**
> Nếu bạn đồng ý, ứng dụng gửi các con số đếm, không gửi gì khác:
> • có mở ứng dụng trong ngày không
> • có bắt đầu hoặc xem xong một bài không
> • đã xong ngày thứ mấy của chương trình 7 ngày
> • có mở và lưu check-in không (không gửi nội dung)
> • có bấm chia sẻ không
>
> **Không gửi:** tên, email, nội dung check-in, vùng cơ thể, cảm nhận, tên bài bạn xem.
> Các số đi kèm một mã ngẫu nhiên của máy này, không nối với tài khoản của bạn. Chỉ chúng tôi xem số tổng hợp để cải thiện ứng dụng. Số được giữ tối đa 90 ngày.
> Bạn tắt lúc nào cũng được trong **Cá nhân → Quyền riêng tư**: mã trên máy bị xóa và các số đã gửi từ máy này cũng bị xóa. Không đồng ý, ứng dụng vẫn dùng như bình thường.
> [Đồng ý] [Để sau]
> Xem thêm: Chính sách quyền riêng tư

Ưu: dễ quét, bỏ chữ "ẩn danh", thêm 90 ngày. Nhược: dài hơn gốc ~30%; cần sheet cuộn được, chạm ≥ 44 px; các gạch đầu dòng phải đọc được bằng trình đọc màn hình.

### Phương án B — nói như người, ba đoạn ngắn, không liệt kê
> **Cho chúng tôi biết ứng dụng có giúp ích không**
> Nếu bạn đồng ý, ứng dụng chỉ đếm vài việc: bạn có mở ứng dụng, xem bài, tập hết ngày của chương trình 7 ngày, lưu check-in hay chia sẻ hay không. Chúng tôi không thấy bạn viết gì, chọn vùng nào hay xem bài nào.
> Các số này đi kèm một mã ngẫu nhiên của máy bạn, không phải tên, email hay tài khoản. Chỉ chúng tôi xem số tổng hợp, và giữ tối đa 90 ngày.
> Bạn tắt lúc nào cũng được trong Cá nhân → Quyền riêng tư; khi tắt, các số đã gửi từ máy này sẽ bị xóa. Không bật thì ứng dụng vẫn dùng như cũ.
> [Đồng ý] [Để sau]

Ưu: ngắn nhất, giọng ấm, đúng giọng sản phẩm. Nhược: "chỉ đếm vài việc" ít cụ thể hơn; người đọc muốn biết chính xác có thể phải mở chính sách. Phù hợp nếu Owner ưu tiên giọng nhẹ và chấp nhận chi tiết nằm ở trang chính sách.

Điểm cần Owner chọn khi so A và B: cụ thể (A) hay nhẹ (B)? Cả hai đều bỏ chữ "ẩn danh" khỏi câu mở đầu; nếu Owner muốn giữ chữ này (ví dụ để khớp Data safety và chính sách), nên đi kèm vế "không có tên, email, tài khoản" ngay sau, như chữ gốc.

## 4. Chuyện kèm theo cần quyết (không phải chữ)
- **Hỏi lúc nào:** kế hoạch đề xuất không hỏi ở lần mở đầu, không chặn đường vào bài ≤ 3 chạm; hỏi một lần sau buổi tập đầu tiên hoặc chỉ ở Cá nhân. Chưa được duyệt; đây là việc của bản vẽ trên canvas (P1c), tôi không có bản vẽ.
- **Nếu Owner đổi bất kỳ chữ nào ở đây:** đổi mã bản (`measurement-review-0.2`) và cập nhật danh sách bản chữ được máy chủ chấp nhận; đoạn trong `privacy.html` 0.8 phải khớp (xem [privacy-0.8-draft.md](privacy-0.8-draft.md) mục 4).
- **Không** dùng chữ gây ép ("giúp chúng tôi cải thiện, hãy đồng ý"), nút "Từ chối" nhỏ hơn nút "Đồng ý", hay mặc định đã bật.
- Chữ trên nút theo giọng ứng dụng, không emoji.

## 5. Chưa làm
- **Chưa thử với người đọc thật** (khuyến nghị: 3–5 người, một phần không rành công nghệ, nhờ họ nói lại bằng lời của mình ứng dụng sẽ gửi gì và tắt thế nào).
- Chưa đo bằng thang độ khó nào cho tiếng Việt.
- Chưa kiểm hiển thị trên màn nhỏ, cỡ chữ lớn, trình đọc màn hình.
- Không có bản vẽ đồng ý trên canvas trong worktree này để đối chiếu bố cục.
- Chưa rà luật. Mã bản `measurement-review-*` là tên bản, không phải phê duyệt pháp lý.
