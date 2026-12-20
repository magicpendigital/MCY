# Thỏa thuận hình ảnh giảng viên — bản NHÁP 0.1 (chờ Owner duyệt chữ)

Trạng thái: **Owner duyệt chữ 0.1 trong chat 21/12/2026 ("Duyệt chữ nháp", trả lời câu hỏi duyệt chữ và việc phần B không bắt buộc); chưa vào code, chưa vào app.** Còn mở: màn hình chưa vẽ/duyệt trên bảng thiết kế; giảng viên đang hoạt động (mục 3.3); người đọc pháp lý (mục 3.4). Mã băm văn bản ghi khi đưa vào code. Soạn ngày 20/12/2026 theo yêu cầu của Owner (chat 20/12). Đây là chữ để duyệt, **không phải ý kiến pháp lý**: cần người có chuyên môn pháp lý đọc trước khi dùng thật. Mã phiên bản dự kiến: `teacher-media-0.1` (khi Owner duyệt chữ, ghi mã và mã băm văn bản vào đây; đổi chữ là đổi phiên bản).

## 1. Vì sao cần

Kiểm tra ngày 20/12/2026 (từ mã nguồn, không phải từ dữ liệu thật):

- Khi giảng viên bấm lời mời, đăng nhập bằng mã email rồi qua kiểm hai bước, tài khoản được kích hoạt **im lặng**: không có màn hình, không có ô đồng ý, không ghi phiên bản điều khoản hay thời điểm đồng ý (`teacher.tsx` gọi `accept_invite`, RPC `mcy_teacher_accept_own_invite`; kiểm toán chỉ ghi vai trò và phạm vi).
- Chỉ có hai đồng ý theo từng tính năng: ảnh chân dung hiện trên trang giảng viên (`teacher-portrait-2026-12-03`) và chứng chỉ (lưu trữ và hiện công khai). Không cái nào nói về dùng hình ảnh, giọng nói, tên cho truyền thông, hay về việc hiện khoá học cho học viên.
- `privacy.html` mục 9 mô tả dữ liệu giảng viên; `terms.html` mục 4 và 5 không nói về hình ảnh giảng viên.
- Một số tài liệu nội bộ ghi "giảng viên đã đồng ý điều khoản khi tạo tài khoản" (`plans/active/2026-11-26-teacher-pilot.md`, `plans/active/2026-12-18-live-classes-to-end-users.md`); **không có bản ghi nào chứng minh điều đó với giảng viên**.

Hệ quả: câu "giảng viên đã đồng ý khi đăng ký" (Owner, 20/12) hiện **chưa có bằng chứng ghi lại**. Chưa dùng hình ảnh giảng viên làm ảnh cửa hàng Play cho đến khi có thỏa thuận này, hoặc bản đồng ý riêng bằng văn bản từ giảng viên.

## 2. Chữ đề xuất (tiếng Việt, hiện sau khi đăng nhập và qua hai bước, trước khi dùng được không gian giảng viên)

**Tiêu đề:** Cho phép Một chút yoga dùng hình ảnh của bạn

**Mở đầu:** Trước khi bắt đầu, xin bạn đọc và chọn. Bạn có thể đổi ý bất cứ lúc nào trong phần "Cá nhân".

**Phần A. Cần để bài học của bạn hiện trong ứng dụng**

> Tôi đồng ý để Một chút yoga (do Magicpen Digital vận hành) hiển thị trong ứng dụng Một chút yoga, cho học viên (kể cả khách chưa đăng nhập), những nội dung tôi tạo ra và được Owner duyệt: tên hiển thị, lời giới thiệu, ảnh chân dung (nếu tôi đã tải lên và được duyệt), hình ảnh và giọng nói của tôi trong video và ảnh bài học, và tên tôi ghi là người dạy.
>
> Việc hiển thị này chỉ trong ứng dụng và trang giảng viên của Một chút yoga, và chỉ với nội dung đã được duyệt và xuất bản.

**Phần B. Không bắt buộc: giới thiệu và truyền thông**

> Tôi đồng ý để Một chút yoga dùng tên, ảnh chân dung và hình ảnh trích từ video bài học của tôi (không dùng giọng nói riêng ngoài video đã xuất bản) để giới thiệu ứng dụng và khoá học: trên trang cửa hàng ứng dụng (như Google Play), trang web và kênh mạng xã hội của Một chút yoga.
>
> Tôi hiểu: nếu không chọn mục này, bài học của tôi vẫn hiện trong ứng dụng như phần A.

**Phần chung (hiện dưới hai ô chọn):**

- Thời hạn: đến khi tôi rút lại.
- Rút lại: bạn rút phần B (hoặc cả A) trong "Cá nhân", hoặc gửi email cho đầu mối hỗ trợ. Sau khi rút: chúng tôi ngừng dùng cho nội dung **mới** và gỡ khỏi trang web, ứng dụng, cửa hàng trong thời gian hợp lý. Bản đã đăng/tải/chụp màn hình trước đó bởi người khác, hoặc đã nằm trong bài đăng cũ trên mạng xã hội, có thể không gỡ hết được. (Cần người có chuyên môn pháp lý duyệt câu này.)
- Không trả phí cho việc dùng này, trừ khi hai bên có thỏa thuận riêng bằng văn bản. (Owner xác nhận điều này đúng.)
- Quyền tác giả nội dung bài học: theo quy định về quyền nội dung hiện có khi Owner duyệt phiên bản; thỏa thuận này **không** chuyển quyền tác giả.
- Không dùng hình ảnh, giọng nói của bạn để huấn luyện hay tạo nội dung bằng AI, và không tạo hình giả giống bạn.
- Liên kết: Chính sách quyền riêng tư (mục giảng viên) và Điều khoản.

**Nút:** [Đồng ý và tiếp tục] (chỉ bật khi ô A được chọn) · [Để sau] (vào được trang đọc, **không** soạn/xuất bản được; hiện nhắc lại lần sau)

## 3. Quyết định cần Owner

1. Duyệt (hoặc sửa) chữ ở mục 2. Chữ "đã chốt" sau đó không đổi nếu không có chữ ký Owner và ghi chú bàn giao.
2. Phần B là **không bắt buộc** (đề xuất), hay bắt buộc cho giảng viên mới? Đề xuất: không bắt buộc, vì bắt buộc có thể bị coi là đồng ý không tự nguyện và làm khó việc rút riêng.
3. Giảng viên **đã hoạt động** (ví dụ GV1) phải đồng ý một lần khi mở không gian làm việc? Đề xuất: có; trong lúc chưa đồng ý, không soạn/xuất bản mới, nội dung đã hiện cho học viên **giữ nguyên** (Owner tự quyết có tạm dừng xuất bản mới hay không).
4. Có thuê người có chuyên môn pháp lý đọc chữ trước khi bật không (đề xuất: có, nhất là câu rút lại và ảnh đã đăng).
5. Có cần chữ Anh cho giảng viên không nói tiếng Việt? (Sản xuất chỉ tiếng Việt; chưa cần.)

## 4. Việc kỹ thuật (chỉ làm sau khi Owner duyệt thiết kế và chữ; xem [kế hoạch](../../../plans/active/2026-12-20-teacher-media-agreement.md))

Tóm tắt: màn hình sau đăng nhập + hai bước; bảng ghi **chỉ thêm** (tên điều khoản, phiên bản, mã băm văn bản, thời điểm, từng phần A/B, nguồn, rút lại); RPC chỉ `service_role`, hạn phiên bản (PT409), kiểm toán; kích hoạt lời mời yêu cầu phần A; giảng viên cũ đồng ý một lần; mỗi phần rút riêng được; cập nhật `privacy.html` mục 9 và `terms.html` mục 4 (cần Owner duyệt riêng, hiện chưa đụng); thêm một dòng vào email mời ("sau khi đăng nhập bạn sẽ được hỏi…"). Migration **không áp** nếu Owner chưa ra lệnh.

## 5. Dùng cho Play (Q3)

Cho đến khi giảng viên đồng ý phần B (hoặc có văn bản riêng): ảnh cửa hàng chỉ dùng cảnh không có người. Ghi nhận đồng ý bằng văn bản hiện ở nơi Owner giữ; không để tên hay email giảng viên trong repo công khai.
