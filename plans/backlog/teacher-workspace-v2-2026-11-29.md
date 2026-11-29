# Workspace giảng viên v2: góp ý của Owner ngày 29/11, phân tích và đề xuất

Nguồn: Owner thử workspace sau W2 (29/11), góp ý 6 điểm. Tài liệu này là **phân tích, chưa phải lệnh làm mã**. Mỗi đợt dưới đây cần một kế hoạch riêng theo `plans/_TEMPLATE.md` và Owner duyệt. Không ghi email hay tên thật của giảng viên.

## 0. Nguyên nhân chung

- **Workspace lớn lên theo từng lát kỹ thuật** (S0, S1, W1, W2), dựa trên khung Content Hub của Owner:
  - mọi thứ nằm trên một trang dài;
  - form soạn mở ngay cạnh danh sách;
  - bài video, khóa học, theo dõi và góp ý dùng chung một bố cục.
  
  Cách này hợp với người quen phần mềm quản trị, không hợp với giảng viên yoga.
- **Người dùng thật khác người dùng đã giả định:**
  - giảng viên yoga, không làm máy tính hằng ngày;
  - hay dùng máy tính bảng hoặc điện thoại;
  - ít kiên nhẫn với từ kỹ thuật ("phiên bản", "mã YouTube", "m:ss").
- **Những gì máy biết được vẫn bắt người nhập tay:**
  - thời lượng video;
  - video dọc hay ngang (Shorts là dọc);
  - tên kênh.
- **Chưa có lớp hướng dẫn nào:** không có bước đầu tiên, không có giải thích tại ô nhập, không có trang hướng dẫn.

## 1. Nguyên tắc thiết kế v2 (áp cho mọi đợt)

1. **Một việc, một màn hình.**
   - Tạo bài và tạo khóa là trang riêng, chia bước. Mỗi bước vừa một màn máy tính bảng 768×1024, không phải cuộn dài.
   - Nút "Tiếp" và "Quay lại" luôn ở cùng một chỗ dưới màn hình.
2. **Trang đầu của giảng viên là "Việc của tôi"** với vài thẻ lớn:
   - Tạo bài video;
   - Tạo khóa học;
   - Đang chờ Owner;
   - Cần sửa;
   - Bài MCY được mời góp ý.
   
   Danh sách đầy đủ chỉ mở khi cần.
3. **Dễ chạm:**
   - vùng chạm tối thiểu 44 px, chữ tối thiểu 16 px;
   - không dùng ô chọn nhỏ;
   - dùng chip lớn cho vùng cơ thể và lựa chọn.
4. **Máy tự điền những gì máy biết**, người dùng chỉ xem lại và sửa nếu cần.
5. **Tự lưu nháp**: đóng trang không mất bài đang soạn.
6. **Lời đời thường:**
   - "Đang chờ Owner xem" thay cho "submitted / pending";
   - "Dán link YouTube" thay cho "Mã YouTube".
7. **Thử với người thật:**
   - trước và sau mỗi đợt, GV1 làm 5 việc mẫu trên máy tính bảng;
   - ghi lại thời gian và chỗ vấp.
   
   Playwright chỉ chứng minh nút bấm được, không chứng minh dễ dùng.

## 2. Từng góp ý

### Góp ý 1. Tạo bài giảng mới: tự lấy thời lượng, trang riêng, bớt rối

**Hiện trạng:**
- Form bài video nằm trong cùng trang với danh sách.
- Ô "Thời lượng (m:ss)" phải gõ tay.
- Khung dọc hay ngang phải tự chọn.
- Có khung xem thử video, nhưng không lấy dữ liệu từ video đó.

**Đề xuất:** trang "Tạo bài video" riêng, 4 bước.

| Bước | Màn hình | Máy tự làm |
|---|---|---|
| 1. Dán link | Một ô lớn "Dán link YouTube của bạn", bên dưới là video xem thử | Tách mã từ mọi dạng link. Lấy thời lượng. Link `/shorts/` thì đặt khung dọc. Hiện tên kênh, nếu dùng cách B bên dưới. |
| 2. Nội dung | Tiêu đề, tóm tắt (có câu mẫu gợi ý), vùng cơ thể bằng chip lớn | Gợi ý vùng cơ thể từ tiêu đề (đã có `lessonAreas`) |
| 3. Xem như học viên | Thẻ bài đúng như trong app học viên | — |
| 4. Gửi | "Gửi Owner xem" hoặc "Lưu nháp, làm tiếp sau" | Tự lưu nháp ở mọi bước |

**Cách lấy thời lượng:**
- **A. Trình phát YouTube nhúng (IFrame Player API).**
  - Không cần khóa API, làm được ngay.
  - Hạn chế: `getDuration()` trả 0 cho tới khi video tải xong thông tin, có khi phải tới lúc bắt đầu phát. Vì vậy phải chờ tới khi có số. Nếu vẫn chưa có thì hiện "Bấm phát video một lần để MCY lấy thời lượng", và ô thời lượng vẫn sửa tay được. [nguồn](https://gist.github.com/m-gagne/2007137)
- **B. YouTube Data API ở máy chủ** (Edge, `videos.list` với phần `contentDetails` và `snippet`).
  - Lấy chắc chắn: thời lượng, tiêu đề gốc, ảnh bìa, **kênh đăng video**.
  - Từ tên kênh, Owner kiểm được ngay quyết định 7 ngày 26/11 ("chỉ video trên kênh YouTube của chính GV").
  - Cần Owner tự tạo khóa API trong Google Cloud và nhập làm biến máy chủ. Agent không xem và không giữ khóa.
  - ⚑ Hạn mức và điều khoản API cần kiểm lại trước khi làm.
- **Khuyên:** làm A ngay ở đợt A; B ở đợt B khi Owner có khóa.

**Bớt rối:**
- Bài video, Khóa học, Theo dõi và Góp ý là các trang riêng (thanh bên đã có từ W1).
- Danh sách ngắn: có ô tìm và lọc, mỗi dòng là một thẻ lớn.
- Bấm vào một bài thì mở trang chi tiết của bài đó, không chèn form vào giữa danh sách.
- Trên màn rộng vẫn có thể đặt hai cột, nhưng trên máy tính bảng luôn là một cột.

**Rủi ro:** R1–R2, chỉ `src/staff/`, không migration. Cách B thì R2: Edge và một biến máy chủ.

### Góp ý 2. Tạo khóa học: chưa có lớp trực tuyến và PT

**Hiện trạng:**
- Chỉ có `course_group`, tức khóa quay sẵn, miễn phí, gồm các bài video.
- Lớp nhóm trực tuyến và PT 1-1 đã được thiết kế: [live-class](live-class-design-2026-11-24.md) §11–§12, lát LC0.
- Hai loại này chưa làm vì:
  - quyết định 8 của [pilot](../active/2026-11-26-teacher-pilot.md) (thứ tự P1/P2) còn chờ Owner;
  - cần bảng ghi danh và quyền (F0).

**Đề xuất:** bước 1 của "Tạo khóa" là chọn loại khóa, bằng 3 thẻ lớn.

| Loại | Giảng viên nhập | Đi tới học viên thế nào |
|---|---|---|
| **Khóa video** (quay sẵn) | Như S1: tên, mô tả, chọn bài, thứ tự | Owner duyệt và bật hiển thị (đã có) |
| **Lớp nhóm trực tuyến** | Tên, mô tả, cho ai, cần chuẩn bị gì; lịch (ngày bắt đầu, các buổi, giờ, độ dài); số buổi; sĩ số tối đa; Zoom hay Meet; có ghi hình không; bài tập sau buổi (có/không) | Owner duyệt trang lớp. Học viên xem trang lớp và lịch. Link phòng chỉ người đã ghi danh thấy. Ghi danh tay sau chuyển khoản (LC0). |
| **PT 1-1** | Tên, mô tả, cho ai; độ dài mỗi buổi; số buổi trong gói; khung giờ có thể dạy; Zoom hay Meet | Như lớp nhóm, sĩ số 1. Lịch từng buổi do giảng viên và học viên chốt rồi giảng viên nhập. |

**Giữ nguyên:**
- App không hiện giá, số tài khoản hay hướng dẫn chuyển khoản (chính sách Play, live-class §11).
- Ghi danh là thao tác có kiểm toán của Owner hoặc giảng viên.
- Học viên được từ chối ghi hình.

**Rủi ro:** R3 (migration và Edge, kế hoạch P1/LC0 riêng).

**Owner cần quyết:**
- làm LC0 khi nào (quyết định 8 của pilot);
- các con số của chính sách vắng/hủy (live-class §12).

### Góp ý 3. Dễ dùng hơn và có tài liệu hướng dẫn tự học

**Đề xuất 5 lớp, từ rẻ tới đắt:**

1. **Bắt đầu:** lần đầu vào, giảng viên thấy danh sách 3 việc, mỗi việc đánh dấu xong khi làm được:
   - hoàn thiện hồ sơ;
   - tạo bài video đầu tiên;
   - gửi Owner xem.
2. **Trợ giúp tại chỗ:** nút "?" cạnh mỗi ô, mở một câu giải thích kèm ví dụ (ví dụ: "Tóm tắt: 1–2 câu, nói bài này giúp gì, không hứa chữa bệnh").
3. **Trang "Hướng dẫn" trong workspace.** Mỗi bài viết là một việc, có ảnh chụp màn hình và tối đa 7 bước:
   - tạo bài video;
   - tạo khóa;
   - đọc trạng thái;
   - sửa khi Owner yêu cầu;
   - góp ý bài MCY;
   - cập nhật hồ sơ;
   - dùng trên máy tính bảng.
   
   Có bản in PDF.
4. **Video hướng dẫn 1–2 phút** cho mỗi việc. Owner quay màn hình, đăng YouTube không công khai, nhúng vào trang Hướng dẫn.
5. **Trạng thái nói bằng lời và luôn chỉ bước tiếp theo.** Ví dụ: "Owner đã xem và nhờ bạn sửa phần tóm tắt. Bấm 'Sửa bài' để làm tiếp."

**Đo:** GV1 thử 5 việc mẫu trên máy tính bảng, trước đợt A và sau đợt A. Mục tiêu: tạo xong một bài video trong 3 phút mà không cần hỏi.

**Rủi ro:** R1, chỉ giao diện và tài liệu. Nội dung hướng dẫn là văn bản để Owner duyệt.

### Góp ý 4. Bài MCY chia sẻ cho giảng viên: cho đề xuất sửa trực tiếp

**Hiện trạng:**
- Phương án A (Owner chọn 28/11): giảng viên chỉ xem và góp ý bằng chữ.
- [PRODUCT_DECISIONS](../../docs/product/PRODUCT_DECISIONS.md) ghi: "A teacher edits only own video lessons".

**Đề xuất: phương án B, "Đề xuất sửa".**
- Trong bài MCY được mời, giảng viên bấm "Đề xuất sửa" và sửa ngay trong form quen thuộc của bài video.
- Bấm "Gửi đề xuất" thì máy chủ lưu một **bản đề xuất** gắn với bài MCY:
  - tác giả của bài vẫn là MCY;
  - ghi rõ người đề xuất;
  - không thay bài đang hiện.
- Owner mở bản đề xuất và thấy **so sánh từng ô, cũ và mới**. Owner có thể:
  - nhận cả bản;
  - nhận từng ô;
  - trả lại kèm lời nhắn.
- Khi Owner nhận, máy tạo phiên bản mới của bài MCY. Owner vẫn gõ lời cam kết duyệt như mọi phiên bản. Bản cũ giữ nguyên.
- Học viên không thấy gì cho tới khi Owner duyệt và bật hiển thị.
- **Ghi công (Owner chọn):**
  - không hiện;
  - hiện "Góp ý chỉnh sửa: <tên giảng viên>" dưới byline MCY.

**Rủi ro:** R3 (bảng hoặc cột đề xuất ở `private`, RPC, Edge, giao diện so sánh).

**Cần Owner ký:** đổi câu quyết định trong PRODUCT_DECISIONS và bổ sung điều khoản đóng góp. Phần giảng viên sửa trong bài MCY thuộc về MCY; cần Owner hoặc pháp lý chốt câu chữ.

### Góp ý 5. Chọn nhiều bài: thêm "Chọn tất cả"

**Hiện trạng:** danh sách ô chọn nhỏ, phải bấm từng bài. Thứ tự đổi bằng nút "Lên/Xuống" nhỏ.

**Đề xuất:**
- Thêm ô tìm và lọc theo trạng thái hoặc vùng cơ thể.
- Thêm các nút:
  - "Chọn tất cả (n)", áp cho danh sách đang lọc;
  - "Bỏ chọn tất cả";
  - "Chỉ bài đã được duyệt".
- Mỗi dòng là một thẻ chạm lớn.
- Thứ tự đổi được bằng kéo thả, vẫn giữ nút Lên/Xuống lớn cho bàn phím và trình đọc màn hình.

**Rủi ro:** R1, không migration. Làm được ngay trong đợt A.

### Góp ý 6. Hồ sơ giảng viên: Owner quản lý, học viên tin được

**Hiện trạng:**
- Bảng `public.teachers` chỉ có `public_name`, `bio`, `active`.
- Học viên chỉ thấy một dòng byline, và chỉ khi chính sách hiển thị bật.
- Chưa có trang giảng viên.

**Học viên cần gì trước khi theo một khóa:**
1. Người này là ai: ảnh, tên, một câu giới thiệu.
2. Có đủ chuyên môn không: chứng chỉ, nơi đào tạo, số năm dạy.
3. Cách dạy có hợp với mình không: video giới thiệu, một bài miễn phí để thử, phong cách, cho ai.
4. Có an toàn không: cách giảng viên dặn dò khi đau hoặc mệt, đối tượng nên tránh.
5. Lịch và ngôn ngữ có hợp không.
6. Người khác thấy thế nào: đánh giá công khai C7 Owner đã chọn **chưa làm**, nên tạm dùng số gộp ẩn danh khi T2 được duyệt.

**Đề xuất, phần Owner quản lý (thẻ Giảng viên, mở từng người):**
- **Công khai (giảng viên soạn, Owner duyệt):**
  - tên hiển thị;
  - ảnh chân dung;
  - một câu giới thiệu;
  - câu chuyện ngắn;
  - phong cách dạy;
  - chuyên môn, chọn chip từ danh sách Owner duyệt (ví dụ Hatha, Yin, phục hồi, cho người ngồi văn phòng);
  - phù hợp với ai và nên thận trọng khi nào;
  - số năm dạy;
  - ngôn ngữ dạy;
  - video giới thiệu (YouTube của giảng viên);
  - liên kết mạng xã hội (tùy chọn).
- **Chứng chỉ:** tên, nơi cấp, năm, link kiểm tra.
  - Với Yoga Alliance, link tới hồ sơ trong danh bạ công khai. Yoga Alliance là danh bạ, không phải cơ quan cấp chứng nhận; hồ sơ bị gỡ nếu giảng viên không gia hạn. [nguồn](https://www.yogaalliance.org/Designations/RYT_Resource_Center/What_Does_It_Mean_To_Be_a_RYT)
  - Tệp scan chứng chỉ chỉ Owner xem.
  - Owner bấm "Đã xem chứng chỉ" thì học viên thấy nhãn **"MCY đã xem chứng chỉ"**. Không dùng chữ "chứng nhận" hay "bảo đảm".
- **Nội bộ (không công khai):**
  - liên hệ;
  - thỏa thuận cộng tác và quyền nội dung;
  - ngày mời, ngày kích hoạt;
  - số bài, số khóa;
  - ghi chú của Owner.
- **Quy tắc kiểm duyệt:** mỗi lần đổi hồ sơ công khai là một phiên bản, Owner duyệt như nội dung. Không có tuyên bố chữa bệnh.

**Đề xuất, phần học viên ("Trang giảng viên"):** bấm tên giảng viên ở bài, khóa hoặc lớp thì mở trang gồm:
- ảnh, tên, một câu giới thiệu, chuyên môn, số năm dạy;
- nhãn "MCY đã xem chứng chỉ" (nếu có);
- video giới thiệu, "Phù hợp với ai", "Lưu ý";
- khóa và bài miễn phí của giảng viên, lớp sắp mở;
- lời Owner "Vì sao MCY mời giảng viên này" (tùy chọn).

**Phụ thuộc:**
- Ảnh cần bucket riêng tư có duyệt (cùng nền với S3) và sự đồng ý của giảng viên.
- Trang học viên đọc từ snapshot công khai như các nội dung khác.

**Rủi ro:** R3 (migration, Storage, Edge, snapshot, app học viên). Cần kiểm iOS 15.

## 3. Lộ trình đề xuất

| Đợt | Gồm | Mức | Cần gì từ Owner |
|---|---|---|---|
| **A. Dễ dùng ngay** | Trang đầu "Việc của tôi"; trang "Tạo bài video" 4 bước, tự lấy thời lượng (cách A), Shorts tự thành khung dọc, tự lưu nháp; chọn tất cả, tìm, lọc, kéo thả trong form khóa; bố cục một cột trên máy tính bảng, vùng chạm 44 px; nút "?" tại ô; trang Hướng dẫn bản 1; thử với GV1 trước và sau | R1–R2, không migration | Duyệt bản vẽ trước khi làm mã |
| **B. Hồ sơ giảng viên** | Hồ sơ đầy đủ có phiên bản và Owner duyệt; chứng chỉ và nhãn "đã xem"; trang giảng viên cho học viên; cách B lấy dữ liệu YouTube từ máy chủ, hiện kênh để Owner kiểm | R3 | Duyệt danh sách ô và câu chữ nhãn; tạo khóa YouTube Data API (nếu chọn cách B); áp migration và Edge |
| **C. Đề xuất sửa bài MCY** | Phương án B của góp ý 4 | R3 | Ký đổi quyết định; chọn cách ghi công; điều khoản đóng góp |
| **D. Lớp nhóm và PT 1-1** (= P1/LC0) | Chọn loại khóa; trang lớp; lịch; ghi danh tay; link phòng chỉ người ghi danh thấy | R3 | Quyết định 8 của pilot; chính sách vắng/hủy |

- **Thứ tự khuyên:** A → B → C → D.
  - A gỡ đúng chỗ giảng viên vấp hôm nay, không đụng dữ liệu.
  - B cần có trước khi bán khóa hoặc mở lớp, vì học viên cần tin giảng viên.
  - D có thể đẩy lên trước C nếu Owner muốn mở lớp sớm.
- **S2 và S3** (gắn kịch bản, bài có hình) lùi sau B. Bucket ảnh của B và S3 nên làm chung một lần.

## 4. Không đổi

- Giảng viên không thấy tên hay hồ sơ học viên.
- Không hiện "cải thiện %".
- Không có tuyên bố chữa bệnh.
- AI chỉ gợi ý, không duyệt.
- Phiên bản không sửa được.
- Owner duyệt mọi thứ học viên thấy.
- Video vẫn là YouTube của chính giảng viên, MCY không tải xuống.
- App không hiện giá hay hướng dẫn chuyển khoản.

## 5. Owner cần quyết (đã trả lời 29/11, xem §6)

1. Thứ tự A → B → C → D có được không, hay đưa D (lớp nhóm, PT) lên trước?
2. Đợt A: làm bản vẽ để Owner duyệt trước, rồi mới làm mã (khuyên **có**)?
3. Thời lượng YouTube: cách A ngay, cách B khi Owner tạo được khóa API (khuyên **có**)?
4. Góp ý 4: đồng ý phương án B "Đề xuất sửa" thay phương án A? Ghi công người đề xuất hay không?
5. Hồ sơ giảng viên: danh sách ô ở §2 góp ý 6 đã đủ chưa? Có dùng nhãn "MCY đã xem chứng chỉ" không?
6. Hướng dẫn: Owner có quay được video hướng dẫn 1–2 phút không, hay chỉ cần bài viết có ảnh?

## 6. Quyết định của Owner (29/11)

1. **Thứ tự A → B → C → D.** D không đưa lên trước.
2. **Đợt A làm bản vẽ trước.** Owner duyệt bản vẽ rồi mới làm mã. Kế hoạch: [đợt A](../active/2026-11-29-teacher-workspace-wave-a.md).
3. **Thời lượng: cách A trước** (trình phát YouTube trong trình duyệt). Cách B (YouTube Data API ở máy chủ) để sau, khi Owner đã đăng ký xong với Google và các mạng xã hội khác.
4. **"Đề xuất sửa" thay cho chỉ góp ý, và mở rộng thành chế độ cộng tác:**
   - Người mời có thể là **Owner** (bài, khóa của MCY) hoặc **một giảng viên khác** chia sẻ bài, khóa của chính mình.
   - Giảng viên được mời có **quyền sửa nội dung** bài, khóa được chia sẻ.
   - Cách làm đề xuất (để giữ nguyên tắc phiên bản không sửa được và Owner duyệt mọi thứ học viên thấy):
     - chỗ sửa của người được mời lưu thành **bản đề xuất**, không thay bài đang hiện;
     - **người mời** (chủ bài) xem so sánh từng ô và nhận, nhận từng ô hoặc trả lại;
     - khi nhận, máy tạo phiên bản mới; **Owner vẫn duyệt** phiên bản đó như mọi phiên bản trước khi học viên thấy;
     - với bài MCY, người mời là Owner nên hai bước gộp làm một.
   - Câu trong PRODUCT_DECISIONS đã đổi theo quyết định này.
   - **Owner quyết thêm (29/11, khi duyệt bản vẽ):** **có ghi công** người cùng soạn; người được mời **không** được mời tiếp người thứ ba; **chỉ chủ bài, chủ khóa** mới mời thêm người cộng tác.
   - **Còn chờ Owner:** điều khoản quyền nội dung khi giảng viên sửa bài của người khác; câu chữ ghi công học viên thấy (đề xuất "Cùng soạn: <tên>").
5. **Nhãn xác minh thay chữ "MCY đã xem chứng chỉ":**
   - Học viên thấy **biểu tượng xác minh** cạnh tên giảng viên, nghĩa là "Hồ sơ đã được MCY kiểm tra". Bấm vào thì có một câu giải thích MCY đã kiểm tra gì (danh tính và chứng chỉ giảng viên nộp), không dùng chữ "bảo đảm" hay "chứng nhận chất lượng".
   - Thêm mục **"Chứng chỉ yoga"** trong hồ sơ: giảng viên tải ảnh hoặc PDF chứng chỉ, ghi tên chứng chỉ, nơi cấp, năm, link kiểm tra (nếu có).
   - Tệp chứng chỉ ở **bucket riêng tư**, chỉ Owner xem; không lên snapshot công khai.
   - Owner duyệt từng chứng chỉ. Nhãn xác minh chỉ bật khi có ít nhất một chứng chỉ Owner đã duyệt và hồ sơ công khai đã duyệt. Chứng chỉ hết hạn hoặc bị gỡ thì nhãn tắt.
   - **Về quy định (thông tin để Owner cân nhắc, không phải ý kiến pháp lý):**
     - Ở Việt Nam, [Thông tư 11/2016/TT-BVHTTDL](https://caselaw.vn/van-ban-phap-luat/262047-thong-tu-11-2016-tt-bvhttdl-quy-dinh-dieu-kien-chuyen-mon-to-chuc-tap-luyen-va-thi-dau-mon-yoga-do-bo-truong-bo-van-hoa-the-thao-va-du-lich-ban-hanh) xếp Yoga là môn bắt buộc có người hướng dẫn; người hướng dẫn được Tổng cục TDTT hoặc Liên đoàn Yoga Việt Nam tập huấn và cấp giấy chứng nhận "Tập huấn chuyên môn Yoga". Điều kiện kinh doanh nằm ở [Nghị định 36/2019/NĐ-CP](https://caselaw.vn/van-ban-phap-luat/336205-nghi-dinh-so-36-2019-nd-cp-ngay-29-04-2019-cua-chinh-phu-huong-dan-luat-the-duc-the-thao-sua-doi) (Điều 15).
     - Chưa kiểm: hai văn bản còn hiệu lực nguyên trạng hay đã sửa; và chúng áp thế nào cho việc dạy trực tuyến qua video (các văn bản nói về cơ sở kinh doanh hoạt động thể thao).
     - Ngoài Việt Nam không có một cơ quan cấp phép chung. Yoga Alliance là danh bạ đăng ký (RYT), không phải cơ quan cấp phép.
     - Vì vậy đề xuất: MCY **yêu cầu chứng chỉ để có nhãn xác minh**, chấp nhận cả giấy của Việt Nam và chứng chỉ quốc tế (ví dụ đăng ký Yoga Alliance), Owner tự xét từng giấy. Việc có bắt buộc chứng chỉ để được **mời** hay không là quyết định của Owner, nên hỏi luật sư trước khi bán khóa có phí.
6. **Hướng dẫn: bài viết có ảnh trước.** Video hướng dẫn chỉ thêm nếu phản hồi cho thấy bài viết chưa đủ.
7. **Duyệt bản vẽ đợt A (29/11):** "Duyệt, làm mã". Mục "Bắt đầu" hiện cho **mọi** giảng viên mới (tới khi xong 3 việc hoặc tự ẩn). Bước 1 của form khóa hiện 2 thẻ **"sắp có"** (Lớp nhóm trực tuyến, PT 1-1), chưa bấm được. **Chứng chỉ là điều kiện của nhãn xác minh** (như điểm 5). Owner yêu cầu commit, merge và push lên `origin/main` để bản chính luôn mới nhất.

## Chưa kiểm

- Chưa mở workspace bằng phiên GV1 hay trên máy tính bảng thật. Hiện trạng dựa trên đọc mã (commit `c3cc694`) và lời Owner.
- ⚑ Hạn mức và điều khoản YouTube Data API, cùng việc `getDuration()` có trả số khi video chỉ mới được chuẩn bị (cued, chưa phát), cần kiểm thử thật.
