# Chia sẻ mạng xã hội và rà soát hành trình học viên (2026-11-29)

**Trạng thái:** Owner trả lời QS1–QS7 ngày 29/11 (mục 9); mục 9a bản 2 (kho câu, ảnh người tập chỉ trên máy, câu gõ tự do) Owner duyệt 29/11. Chưa có mã; mỗi lát X0–X5 cần kế hoạch riêng trước khi làm. Lát X0: [kế hoạch](../active/2026-11-29-x0-journey-cleanup.md) đã làm, lên `origin/main` 29/11 (`5b022ed`). Lát X1: [kế hoạch](../active/2026-11-29-x1-share-cards.md) Owner duyệt 29/11; mock duyệt 29/11, đang viết mã. Android/Play cập nhật một lần khi xong mọi lát (Owner 29/11).
**Owner hỏi (29/11):** người tập yoga hay chia sẻ kết quả lên mạng xã hội; biến nội dung MCY thành thứ người dùng muốn chia sẻ (marketing 0 đồng), học cách các app chạy bộ biến người dùng thành kênh lan truyền; đồng thời rà lại thiết kế và luồng dùng từng tính năng, lấy người dùng làm trung tâm, liệt kê vấn đề và phương án thiết kế lại.
**Cách làm:** đọc mã (`src/screens/*`, `src/JourneyScreen.tsx`, `src/courses/`), chạy app ở máy (chế độ khách, bề rộng 375–390 px, không có backend) và đi qua: màn chào → Hôm nay → chuỗi Chút "Cổ và vai" → kết thúc buổi → check-in → Hành trình → Khám phá → Cá nhân. Không chạy được luồng có tài khoản (không có backend ở máy); phần đó dựa vào mã.

---

## 1. Tóm tắt cho Owner

1. **Hướng này đáng làm.** Nhưng câu "khoe quả ngọt thay đổi sức khỏe" thì MCY không được nói thay người dùng: vi phạm quy tắc trung thực (không phần trăm cải thiện, không hứa kết quả) và dễ thành quảng cáo sức khỏe gây hiểu nhầm. Đề xuất đổi điều được khoe sang ba thứ MCY nói thật được: **sự đều đặn nhẹ nhàng** ("tuần này 4 lần một chút"), **nghi thức chăm sóc bản thân** ("2 phút cho cổ vai sau ngày dài"), và **lời của chính người tập** (họ tự viết, tự chọn đưa lên thẻ).
2. **App chạy bộ lan truyền không phải nhờ nút Chia sẻ** mà nhờ: một con số khách quan, một hình ký hiệu riêng (bản đồ đường chạy), khoảnh khắc thành tích, và người xem có thể làm theo ngay. Yoga không có bản đồ; MCY cần một hình riêng (hàng "chút" trong tuần) và một **đường link mở thẳng bài tập trên web, không cần cài app**. Hiện MCY chưa có link tới từng bài, nên dù người dùng có chia sẻ thì người xem cũng không có chỗ để bấm vào. Đây là chỗ hổng lớn nhất cho chiến lược 0 đồng.
3. **Phải vá chỗ rò trước khi mời thêm người.** Rà soát thấy 16 vấn đề; ba vấn đề nặng nhất chạm đúng khoảnh khắc chia sẻ: màn kết thúc buổi là ngõ cụt, Hành trình mở ra bằng một hàng "Chưa ghi", và người đã có tài khoản bị mất phản hồi sau tập (khách lại được lưu trên máy).
4. **Thứ tự đề xuất:** X0 dọn hành trình (không backend) → X1 thẻ chia sẻ sinh trên máy → X2 link mở thẳng chuỗi bài trên web → X3 lưu phản hồi lên tài khoản (R3) → X4 thử thách 7 ngày, rủ bạn → X5 chia sẻ gốc Android (R3).
5. **Owner đã quyết QS1–QS7 (29/11, mục 9).** Owner duyệt mục 9a bản 2 ngày 29/11; kế hoạch X0 đã lập (`plans/active/2026-11-29-x0-journey-cleanup.md`), chờ Owner duyệt chữ và mock.

---

## 2. Đánh giá insight

### 2.1 Đúng ở đâu
- Người tập thể thao và yoga có nhu cầu thật là kể về việc mình chăm sóc bản thân; câu chuyện "tôi đã kiên trì" là thứ người ta muốn người khác thấy.
- Người dùng thường không muốn tự khen thẳng ("tôi chăm chỉ lắm"). Một tấm thẻ đẹp do app tạo cho phép họ **nói gián tiếp**: app nói hộ, họ chỉ bấm chia sẻ. Đây là đúng cơ chế mà các app chạy bộ và các bản tổng kết năm của app nghe nhạc đã khai thác.
- Thương hiệu "Một chút" rất hợp: biến vài phút nhỏ thành một đức tính ("mỗi ngày một chút") thay vì một con số yếu ớt cần che giấu.

### 2.2 App chạy bộ làm điều đó thế nào (cơ chế, không sao chép giao diện)
| Cơ chế | Vì sao người ta bấm chia sẻ | Áp vào MCY được không |
|---|---|---|
| Con số khách quan (km, phút, tốc độ) | Ai cũng hiểu, so được với chính mình | Một phần: số buổi, số phút đã xem. Không có tốc độ, không có điểm |
| Hình ký hiệu riêng (bản đồ đường chạy) | Mỗi lần chạy là một hình khác nhau, nhìn là biết app nào | Yoga không có bản đồ. Cần một hình riêng: hàng 7 "chút" trong tuần, đếm lên |
| Dán số liệu lên ảnh của chính mình | Ảnh đẹp của mình + một dòng số liệu nhỏ | Có thể: nhãn trong suốt dán lên ảnh người dùng tự chọn (lát sau) |
| Mốc thành tích (lần đầu, 5 km, 100 km) | Có lý do để kể vào đúng ngày đó | Có: "Chút thứ 1/5/10/21/50", hết một khóa |
| Thả tim, theo dõi bạn trong app | Được người quen phản hồi ngay | Không làm bây giờ (cần mạng xã hội trong app, kiểm duyệt, quyền riêng tư) |
| Thử thách nhóm, rủ bạn | Có lý do kéo bạn bè vào | Có: thử thách 7 ngày qua link, không bảng xếp hạng |
| Tổng kết năm | Câu chuyện cả năm về chính mình | Có, nhưng để sau (cần đủ dữ liệu) |

### 2.3 Vì sao không làm được nguyên văn "quả ngọt sức khỏe"
- MCY không biết sức khỏe người dùng có tốt lên hay không; người dùng chỉ tự báo cảm nhận, và "Như cũ / Khó chịu hơn / Chưa rõ / Bỏ qua" đều là câu trả lời hợp lệ. Thẻ tự viết "cổ vai đã đỡ đau" là lời hứa kết quả, trái quy tắc trung thực và brand ("không hứa cải thiện").
- Nếu thẻ do MCY thiết kế mang câu về sức khỏe và lan ra công khai, nó hoạt động như quảng cáo của MCY. Quảng cáo ngụ ý tác dụng chữa bệnh là vùng pháp lý rủi ro; Owner là người chịu trách nhiệm pháp lý nên đề xuất tránh hẳn.
- Thay thế: **người dùng tự viết** cảm nhận của họ (ô ghi chú đã có), và tự chọn đưa câu đó lên thẻ. Câu thuộc về họ, có ghi rõ là lời của họ; MCY không tự sinh câu về kết quả.
- Không dùng ảnh trước/sau, không vẽ bản đồ cơ thể trước/sau lên thẻ.

### 2.4 Thực tế về con số
- Phần lớn người dùng sẽ không chia sẻ; chỉ một nhóm nhỏ chia sẻ đều. Vì vậy giá trị không nằm ở số tấm ảnh được đăng mà ở **chuyện gì xảy ra khi một người bạn nhìn thấy**: bấm được vào đâu, mất mấy bước để tập thử. Đó là lý do link mở thẳng chuỗi bài trên web (≤ 3 chạm, không cần tài khoản, không cần cài app) quan trọng hơn bản thân tấm ảnh.
- Facebook, Instagram, TikTok thường không cho bấm link trong ảnh story/bài; Zalo và Messenger thì có. Vì vậy cần cả hai: ảnh đẹp có tên + địa chỉ ngắn dễ nhớ (cho FB/IG/TikTok), và link có ảnh xem trước (cho Zalo/Messenger/nhóm).

---

## 3. Điều người dùng muốn nói mà không muốn nói thẳng

| Họ muốn bạn bè biết | Họ ngại nói thẳng vì | Thẻ MCY nói hộ (gợi ý chữ, chờ Owner duyệt) |
|---|---|---|
| Tôi đang chăm sóc bản thân | Nghe như khoe | "Một chút cho mình hôm nay." |
| Tôi kiên trì | Sợ bị coi là tự khen | "Tuần này: 4 lần một chút." (đếm lên, ngày không tập để trống, không màu đỏ) |
| Tôi đang mệt, đang tự cân bằng lại | Không muốn kể khổ | "Sau một ngày dài, mình chọn 2 phút cho cổ và vai." |
| Tôi sống chậm, có gu | Không thể tự nói | Không cần chữ: nền ngà, chữ serif, nhiều khoảng trống, logo nhỏ |
| Rủ bạn tập cùng mà không ép | Ngại làm phiền | "Tập cùng mình 2 phút không? Không cần cài app." + link |
| Cảm nhận thật của tôi | Riêng tư | Chỉ khi họ chọn: câu họ tự viết, kèm dòng nhỏ "lời của mình" |

**Câu chú thích soạn sẵn:** khi bấm chia sẻ, cho chọn 3–4 câu chú thích có sẵn để chép (ví dụ "Vạn chút an yên, bắt đầu từ một chút hôm nay."), hoặc tự viết. Mọi câu soạn sẵn qua Owner duyệt; không câu nào nói về kết quả sức khỏe.

---

## 4. Bộ thẻ và khoảnh khắc chia sẻ

| # | Thẻ | Khi nào hiện | Nội dung trên thẻ | Ưu tiên |
|---|---|---|---|---|
| S1 | **Một chút hôm nay** | Màn kết thúc buổi, khi đã xem ≥ 1 bài và người dùng không chọn "Khó chịu hơn" | Ngày, chủ đề buổi (Cổ và vai), số phút đã xem, số bài, logo + tên + địa chỉ | 1 |
| S2 | **Nhịp tuần** | Hành trình, mục "Tuần này"; cuối tuần trên Hôm nay | 7 ô của tuần, ô đã tập tô, đếm lên "4 lần một chút"; không chuỗi ngày liên tiếp, không mất chuỗi | 1 |
| S3 | **Mốc "Chút thứ N"** | Sau buổi thứ 1, 5, 10, 21, 50 | "Chút thứ 10" + câu nhẹ; không so sánh với ai | 2 |
| S4 | **Rủ bạn tập cùng** | Nút trên màn kết thúc buổi và trong chi tiết chuỗi/bài | Link mở thẳng chuỗi đó trên web; ảnh xem trước tĩnh theo chủ đề | 1 (cùng S1) |
| S5 | **Thử thách 7 ngày "Một chút mỗi ngày"** | Người dùng tự bật; rủ bạn qua link | Hàng 7 ô của riêng họ; không bảng xếp hạng, bỏ ngày không bị phạt | 3 |
| S6 | **Lời của mình** | Chỉ khi người dùng có ghi chú và tự chọn | Câu họ viết, ghi rõ là lời của họ; không thêm câu của MCY về kết quả | 3 |
| S7 | **Hết một khóa** | Xem hết các bài của một khóa | Tên khóa, tên giảng viên (chỉ từ hồ sơ giảng viên đã kích hoạt), số bài | 3 |
| S8 | **Tổng kết năm** | Cuối năm, khi có đủ dữ liệu | Số buổi, vùng hay tập, tháng đều nhất | sau 1.0 |

**Định dạng:** story 9:16 (1080×1920) là mặc định; bài đăng 4:5 (1080×1350); ảnh xem trước link 1200×630 (tĩnh, theo chủ đề, không chứa dữ liệu người dùng).
**Kênh ở Việt Nam:** Facebook (story + bài), Zalo (link + nhóm), TikTok, Instagram, Messenger.
**Hình ký hiệu riêng:** đề xuất hàng 7 chấm tròn đơn giản (ô đã tập là chấm đặc), logo Khoảng mở để nguyên ở góc. Không biến vòng cung của logo thành biểu đồ, vì brand cấm đổi mark và cấm vẽ motif cạnh tranh (Owner quyết, mục 9).

## 5. Vòng lan truyền

```
A tập xong một buổi ──► màn kết thúc buổi: thẻ S1 + "Rủ bạn tập cùng"
        │
        ▼
A đăng story / gửi Zalo ──► B thấy ảnh đẹp + tên "Một chút yoga" + địa chỉ, hoặc link có ảnh xem trước
        │
        ▼
B bấm link ──► web mở thẳng chuỗi "Cổ và vai" (≤ 3 chạm, không tài khoản, không cài app)
        │
        ▼
B tập xong ──► màn kết thúc của B: "Bạn tập cùng một người bạn" + thẻ của B + lời mời lưu (tài khoản hoặc app)
        │
        └──► B chia sẻ tiếp …
```

**Kênh giảng viên:** mỗi giảng viên có link khóa/bài của mình (tên lấy từ tài khoản đã kích hoạt); giảng viên tự đăng cho học viên của họ. Đây là kênh 0 đồng có sẵn người theo dõi; hợp với kế hoạch thử luồng giảng viên.

## 6. Chiến lược nội dung đi kèm (Owner/đội nội dung làm, không cần mã)
- **Bốn trụ nội dung:** (1) một chút cho từng vùng (cổ vai cho dân văn phòng, lưng cho người ngồi lâu); (2) nghi thức nhỏ trong ngày (sáng, nghỉ trưa, trước ngủ); (3) chuyện thật của người tập, chỉ khi họ đồng ý bằng văn bản và không hứa kết quả; (4) giảng viên giới thiệu bài của mình.
- **Định dạng:** clip 15–30 giây cắt từ thư viện MCY (không tải, không chép video YouTube của bên khác); thử thách 7 ngày trên TikTok/Reels; nhóm Zalo nhỏ "Một chút mỗi ngày"; hashtag gợi ý #motchutyoga #vanchutanyen.
- **Mời người dùng đăng:** mỗi tuần chọn vài thẻ nhịp tuần người dùng đã đăng công khai và gắn MCY (xin phép trước khi đăng lại), không thưởng tiền, không xếp hạng.
- Khớp với giai đoạn D của roadmap (thử thách 7 ngày TikTok, nhóm Zalo, trang đích, ASO).

## 7. Rào chắn (bắt buộc)
1. Thẻ được vẽ trên máy người dùng; không ảnh nào được tải lên máy chủ MCY.
2. Mặc định thẻ **không** chứa vùng khó chịu, mức cảm nhận, bản đồ cơ thể, ghi chú. Chủ đề buổi (ví dụ "Cổ và vai") là tên bài, được hiện; Owner xác nhận (mục 9).
3. Không hiện lời mời chia sẻ sau câu trả lời "Khó chịu hơn", và không hiện khi buổi chưa xem bài nào.
4. Không ảnh/bản đồ trước–sau, không phần trăm, không "khỏe hơn", không so sánh với người khác, không bảng xếp hạng, không chuỗi ngày bị mất.
5. Nút chia sẻ luôn là phụ; không popup ép chia sẻ, không khóa tính năng đổi lấy chia sẻ.
6. Link rủ bạn không mang tên, email hay dữ liệu của người gửi. Nếu cần đo, chỉ dùng mã ngẫu nhiên theo loại thẻ, và chỉ khi có quyết định đo lường (Q4).
7. Tên giảng viên trên thẻ chỉ lấy từ hồ sơ giảng viên đã kích hoạt.

## 8. Kỹ thuật và rủi ro (để lập kế hoạch sau)
- **Vẽ thẻ:** canvas trên trình duyệt → ảnh PNG; chờ font Source Serif 4 tải xong rồi mới vẽ (dấu tiếng Việt). Không dùng API mới thiếu trên iOS 15 (OffscreenCanvas, `.at()`…); chạy `check:ios15`.
- **Chia sẻ trên web:** `navigator.share` kèm tệp ảnh khi trình duyệt hỗ trợ; không hỗ trợ thì "Tải ảnh" + "Chép link". iPhone iOS 15 thật: CHƯA KIỂM.
- **Trong app Android (Capacitor):** WebView thường không có `navigator.share`; bản đầu dùng "Tải ảnh" + "Chép link". Chia sẻ gốc cần plugin native (`@capacitor/share` + lưu tệp tạm) → **R3**, kiểm lại Play Data safety.
- **Link mở thẳng chuỗi/bài:** hiện app không có tham số mở bài (các tuyến chỉ nằm trong `FlowStack`). Cần thêm cách đọc tham số khi mở trang (ví dụ `?chuoi=co-vai`, `?bai=<id>`) trong `Prototype.tsx`, không đụng runtime bảo vệ. Ảnh xem trước link: trang web tĩnh trên Vercel không tự đổi ảnh xem trước theo từng link; bản đầu dùng vài ảnh tĩnh theo chủ đề (cần trang đích nhỏ cho mỗi chủ đề hoặc một hàm máy chủ; quyết khi lập kế hoạch X2).
- **Đo lường:** đếm lượt mở link không cần dữ liệu cá nhân, nhưng vẫn phải theo quyết định đo lường Q4 và chính sách quyền riêng tư.
- **Chỉ số theo dõi:** tỉ lệ buổi xong có bấm chia sẻ; lượt mở link; tỉ lệ người mở link bắt đầu tập; tỉ lệ tập xong; tỉ lệ quay lại trong 7 ngày.

---

## 9. Quyết định của Owner (29/11)
- **QS1. Đồng ý:** trọng tâm là đều đặn, nghi thức, lời của chính người tập; MCY không viết câu về kết quả sức khỏe.
- **QS2. Có:** thẻ hiện chủ đề buổi (Cổ và vai, Lưng…); cảm nhận và vùng khó chịu không lên thẻ, trừ khi người dùng tự bật.
- **QS3. Theo đề xuất:** hàng 7 chấm đơn giản; logo Khoảng mở để nguyên ở góc, không biến thành biểu đồ.
- **QS4. Theo đề xuất:** X0 → X1 → X2 → X3 → X4 → X5.
- **QS5. Có:** đếm lượt mở link rủ bạn, ẩn danh (mã ngẫu nhiên theo loại thẻ, không gắn người gửi); cách làm cụ thể và chữ trong chính sách quyền riêng tư nằm trong kế hoạch X2.
- **QS6. Owner yêu cầu đề xuất chữ rồi gửi duyệt:** bản đề xuất ở mục 9a; Owner duyệt 29/11.
- **QS7. Có:** ghi "đã xem x bài" trên máy kể cả khi người dùng bỏ qua phản hồi, để Hành trình và nhịp tuần đếm được buổi đó (đây là sự việc đã xảy ra, không phải cảm nhận).
- Owner đồng ý làm mẫu thẻ S1, S2 trên Artifact để xem trước (link ở mục 9a).
- Góp ý sau bản mẫu 1 (29/11): thẻ có ảnh/tên người tập nếu có; câu và chữ đi kèm do máy tự chọn theo hoàn cảnh, người tập xem và sửa trước khi đăng. Đã đưa vào mục 9a (bản 2).
- Câu trên thẻ: người tập được gõ tự do (Owner 29/11), máy chỉ điền sẵn.
- Owner duyệt mục 9a bản 2 (29/11, "Duyệt, lập kế hoạch X0"): kho câu theo hoàn cảnh, ảnh người tập chỉ trên máy, câu gõ tự do.

## 9a. Đề xuất chữ thẻ, ảnh người tập và câu tự chọn (QS6, bản 2 theo góp ý Owner 29/11; Owner duyệt 29/11)
Owner góp ý (29/11): (1) thẻ có dấu ấn cá nhân, ví dụ ảnh đại diện của người tập; không có ảnh thì giữ bố cục cũ, không để khung trống; (2) thay vì người dùng tự chọn và chép câu, máy tự chọn câu hợp hoàn cảnh hôm đó (hoặc ngẫu nhiên), gắn sẵn cùng ảnh; người dùng xem và sửa trước khi đăng.

Quy tắc chung: câu ngắn, xưng "mình", không dấu chấm than, không emoji trên thẻ, không câu về kết quả sức khỏe, không so sánh, không nhắc cảm nhận sau buổi, không trách ngày nghỉ. Số phút là số phút video đã xem (làm tròn, có chữ "khoảng").

**Dấu ấn cá nhân**
- Hiện trạng: app chưa có ảnh đại diện; chỉ có tên hiển thị tùy chọn (`display_name`). "Hình minh họa" trong hồ sơ là hình cơ thể, không phải chân dung.
- Đề xuất X1: người tập chọn một ảnh từ máy cho thẻ; ảnh chỉ dùng để vẽ thẻ trên máy, không tải lên, không lưu lên tài khoản. App nhớ ảnh trên máy cho lần sau nếu người tập đồng ý.
- Tên trên thẻ: tên hiển thị người tập tự đặt, bật sẵn khi có tên, tắt được; không bao giờ dùng email.
- Không có ảnh: không có khung tròn trống; thẻ còn tên (nếu có) và dòng ngày. Không ảnh, không tên: đúng bố cục bản 1.
- Ảnh đại diện lưu theo tài khoản (đồng bộ nhiều máy) là việc sau, ngoài X1: cần chỗ lưu riêng tư, sự đồng ý riêng, quyền xóa, và cập nhật Play Data safety.

**Câu do máy chọn theo hoàn cảnh**
- Thứ tự ưu tiên: buổi đầu tiên → quay lại sau ≥ 3 ngày → lần thứ ≥ 3 trong tuần → theo giờ tập (trước 11 giờ: sáng; từ 17 giờ: tối; giữa ngày: câu chung).
- Mỗi nhóm có vài câu; máy lấy ngẫu nhiên, không lặp câu của lần chia sẻ trước. Tắt "Hiện chủ đề" thì câu có tên chủ đề đổi sang bản không có chủ đề.
- Câu trên thẻ (**Owner quyết 29/11: cho gõ tự do**): máy điền sẵn câu từ kho đã duyệt; người tập bấm "Đổi câu khác" hoặc gõ câu của mình, tối đa 60 ký tự cho vừa thẻ (đã thử khổ 4:5). Xóa trống thì thẻ dùng lại câu máy chọn. App không lọc hay lưu câu người tập gõ; câu do MCY viết vẫn theo quy tắc chung ở trên.
- Chữ đi kèm (caption): máy soạn sẵn cùng lúc; người tập sửa tự do hoặc xóa. Đã sửa thì máy không ghi đè, kể cả khi đổi câu trên thẻ; có nút "Dùng lại chữ máy soạn". Bật "Kèm link rủ bạn tập" thì thêm một dòng link (X2). App không lưu và không gửi chữ này đi đâu.
- Facebook và Instagram bỏ phần chữ app khác gửi kèm ảnh, nên khi bấm "Chia sẻ" app tự chép chữ vào bộ nhớ tạm và nhắc "dán khi đăng".

**Kho câu (bản nháp để duyệt; "/" = bản khi tắt chủ đề)**

| Hoàn cảnh | Câu trên thẻ | Chữ đi kèm |
|---|---|---|
| Tối, sau giờ làm | "Khép lại ngày bằng một chút." · "Một khoảng lặng nhỏ giữa ngày dài." · "2 phút cho cổ và vai, sau một ngày dài." / "2 phút cho mình, sau một ngày dài." | "Sau một ngày dài, mình chọn vài phút cho cổ và vai." / "…cho chính mình." · "Tối nay chậm lại một chút. #motchutyoga" |
| Buổi sáng | "Một chút cho mình, trước khi ngày bắt đầu." · "Sáng nay, chậm lại một chút." | "Bắt đầu ngày bằng vài phút cho cổ và vai." / "…cho chính mình." · "Sáng nay mình dành một chút cho mình trước đã. #motchutyoga" |
| Buổi đầu tiên | "Buổi đầu tiên. Một chút thôi." · "Bắt đầu từ một chút." | "Lần đầu thử tập 2 phút cùng Một chút yoga." · "Vạn chút an yên, bắt đầu từ một chút hôm nay." |
| Quay lại sau vài ngày | "Quay lại, một chút." · "Hôm nay, lại một chút." | "Mấy hôm bận, hôm nay quay lại với một chút. #motchutyoga" · "Không cần nhiều, một chút là đủ để bắt đầu lại." |
| Lần thứ n trong tuần | "Lần thứ 4 trong tuần." · "Tuần này, 4 lần một chút." | "Tuần này mình quay lại 4 lần. Nhẹ thôi, nhưng đều." · "Một chút mỗi ngày, tuần này được 4 lần. #motchutyoga" |
| Giữa ngày (chung) | "Một chút cho mình hôm nay." | "Một chút cho mình hôm nay. #motchutyoga" |

**S1 · Một chút hôm nay** (sau buổi, khi đã xem ≥ 1 bài và không chọn "Khó chịu hơn")
- Đầu thẻ: ảnh tròn (nếu có) + tên (nếu bật) + dòng nhỏ `MỘT CHÚT HÔM NAY · CN 29/11`.
- Câu chính: máy chọn theo bảng trên. Dòng phụ: "Cổ và vai · 4 bài ngắn · khoảng 2 phút".
- Chân thẻ: logo + "Một chút yoga" + "Vạn chút an yên" + địa chỉ trang.

**S2 · Nhịp tuần** (Hành trình, mục "Tuần này")
- Đầu thẻ như S1, dòng nhỏ `NHỊP TUẦN · 23–29/11`.
- Câu chính: "4 lần một chút." (1 lần: "1 lần một chút."; luôn đếm lên).
- 7 chấm T2…CN: ngày có tập là chấm đặc, ngày không tập là vòng rỗng màu nhạt (không màu đỏ, không chữ "bỏ lỡ").
- Dòng phụ: "Khoảng 11 phút · Cổ và vai, Lưng". Câu cuối: "Tập theo nhịp của mình."

**Nút trong app:** "Chia sẻ buổi này" (nút phụ) mở bảng "Xem lại trước khi đăng" (thẻ, "Đổi câu khác", ô chữ đi kèm, "Chia sẻ", "Tải ảnh"); "Rủ bạn tập cùng" (liên kết); ở Hành trình: "Chia sẻ nhịp tuần".

**Mẫu xem trước (bản 2):** [Thẻ chia sẻ MCY trên Artifact](https://claude.ai/artifact/DVfVqCzyjhgQcU9kA8CZjW) (riêng tư của Owner; ảnh, tên "Lan", ngày và số lần là ví dụ; chuỗi Cổ và vai 4 bài, khoảng 2 phút là số thật của thư viện hiện tại).

---

## 10. Rà soát hành trình học viên (lấy người dùng làm trung tâm)

Mức: **Cao** = làm hỏng khoảnh khắc chính hoặc mất dữ liệu; **Vừa** = gây rối hoặc giảm quay lại; **Thấp** = chữ, chi tiết. "Đã thấy" = thấy khi chạy app ở máy 29/11; "Theo mã" = đọc mã, chưa chạy được (cần backend).

| # | Màn | Người dùng gặp gì | Mức | Nguồn | Thiết kế lại |
|---|---|---|---|---|---|
| U1 | Màn chào | Tốt: "Trải nghiệm thử" → Hôm nay → chọn vùng → Phát = 3 chạm, đúng mục tiêu. Ở bề rộng 375 px ảnh chụp đầu tiên chỉ thấy dấu chấm của logo, chưa thấy tên; có thể do hiệu ứng vẽ logo | Thấp | Đã thấy, cần kiểm lại | Kiểm lại trên điện thoại thật; nếu thiếu tên thì sửa bố cục |
| U2 | Hôm nay | Sáu khối và ba lối vào tập trên một màn: thẻ Chút, "3 bài ngắn nhất", nút check-in, ảnh, "Bạn sẽ đi qua", ghi chú. Người mới không biết bấm gì trước | Vừa | Đã thấy | Màn đầu chỉ còn Chút (một lối chính). "Bạn sẽ đi qua" chỉ hiện ở lần đầu. Khi đã có buổi: thêm khối "Tuần này" (nhịp tuần, đếm lên) thay cho ảnh |
| U3 | Hôm nay · "3 bài ngắn nhất" | Ba clip 17–19 giây tên "Chuỗi tư thế cơ bản · bài 38/35": tên không có nghĩa với người mới, 17 giây chưa thành một buổi | Vừa | Đã thấy | Bỏ khỏi Hôm nay, hoặc đổi thành "Có 2 phút? / 5 phút?" dẫn tới chuỗi Chút tương ứng |
| U4 | Hôm nay sau buổi Chút | Đã tập và ghi "Dễ chịu hơn" nhưng Hôm nay vẫn chào như người mới ("Mỗi buổi bắt đầu từ hôm nay"), vì màn chỉ đọc lịch sử phản hồi dài, không đọc nhật ký buổi Chút | Vừa | Đã thấy + mã (`HomeScreen.tsx`) | Đọc cả nhật ký buổi; chào người quay lại và nhắc buổi gần nhất ("Lần trước: Cổ và vai") |
| U5 | Kết thúc buổi Chút | Sau khi trả lời chỉ còn "Cảm ơn bạn đã ghi lại" và "Xong, về Hôm nay". Không có số phút đã tập, không biết đây là lần thứ mấy trong tuần, không gợi ý lần sau, không lối sang Hành trình, không chia sẻ. Đây là khoảnh khắc người dùng đang thấy tốt nhất | **Cao** | Đã thấy | Màn kết thúc có: tóm tắt (đã xem x/y bài, ~n phút), "Tuần này: k lần một chút", gợi ý lần sau, nút phụ "Chia sẻ" (S1) và "Rủ bạn" (S4) theo rào chắn mục 7 |
| U6 | Hai cách ghi sau tập | Buổi Chút hỏi 1 câu; bài trong khóa ("Tôi đã thực hành · ghi cảm nhận") mở màn dài: hai bản đồ trước/sau, từng vùng, tổng thể, nhịp, ghi chú. Cùng việc mà hai trải nghiệm khác nhau; màn dài nặng với người mới | Vừa | Mã (`ReflectionScreen.tsx`, `CourseDetailScreen.tsx`) | Một mẫu chung: 1 câu trước, "Ghi thêm chi tiết" mở phần vùng/nhịp/ghi chú khi người dùng muốn |
| U7 | Đồng bộ sau tập (có tài khoản) | Người đã đăng nhập ghi phản hồi xong thấy "Chỉ giữ tạm trong phiên": phản hồi không lên tài khoản và mất khi đóng app. Khách lại được lưu trên máy, nên người có tài khoản bị thiệt hơn khách | **Cao** | Mã (`SyncScreen.tsx`, `reflectionSave.ts`; bảng `practice_reflections` có sẵn nhưng app chưa dùng) | Kế hoạch R3: lưu phản hồi vào tài khoản qua RPC đã duyệt, theo quyền "dữ liệu sức khỏe" (wellbeing); trước khi có thì ít nhất lưu trên máy như khách |
| U8 | Check-in | Chân màn có 3 nút ("Tìm bài học ngắn", "Lưu bằng tài khoản", "Bỏ qua…"); nút lưu trên máy ("Chỉ ghi lại cảm nhận hôm nay, không chọn bài") chỉ hiện trong thân màn sau khi chọn vùng. Khách thấy "Lưu bằng tài khoản" nổi hơn lưu trên máy | Vừa | Đã thấy | Một nút chính "Tìm bài phù hợp", một nút phụ "Chỉ ghi lại"; lời mời tài khoản chuyển sang sau khi lưu |
| U9 | Hành trình | Mở ra là một hàng ô "Chưa ghi" (ngày hôm nay nằm ngoài màn bên phải); chữ "Ghi riêng / Sau tập" khó hiểu; công cụ chuyên sâu (so với lần khác, theo từng vùng) đứng trước một bản tóm tắt dễ hiểu | **Cao** | Đã thấy | Đầu trang là "Tuần này" (số buổi, số phút, chủ đề hay tập; đếm lên, có nút chia sẻ S2); ô hôm nay ở trong khung nhìn; ngày trống giữ trung tính, không nhấn; phần so sánh, theo vùng gập lại |
| U10 | Hành trình chỉ đếm "lần ghi" | Ai tập mà bỏ qua phản hồi thì Hành trình không có gì, dù họ đã tập thật | Vừa | Mã + đã thấy | Ghi "đã xem x bài" (sự thật khách quan) tách khỏi cảm nhận; cần Owner quyết (QS7) |
| U11 | Cá nhân | Còn các mục chưa có thật: "Nhắc tập và thông báo", "Chia sẻ với giáo viên", "Nội dung và quyền đang có"; "Xuất hoặc xóa dữ liệu — Ứng dụng chưa tiếp nhận…" trong khi xóa tài khoản đã có ở Bảo mật (#4, #7 rà soát 18/11, bước 4 chưa làm) | Vừa | Đã thấy | Làm bước 4 kế hoạch 24/11: ẩn mục chưa có, trỏ "Xóa dữ liệu" tới chỗ xóa thật |
| U12 | Tạo tài khoản | "Email xác minh chỉ dùng qua Supabase Auth" là chữ kỹ thuật; "Một Chút Yoga" viết hoa khác tên thương hiệu "Một chút yoga" | Thấp | Đã thấy | Đổi chữ thường dùng; gộp vào bước 4 |
| U13 | Quay lại app | Không có nhắc tập, không có lý do ngoài app để quay lại; mục Nhắc tập trong Cá nhân chưa hoạt động | Vừa | Mã + đã thấy | Sau 1.0: nhắc tập tùy chọn (theo quyền thông báo riêng); trước đó thẻ nhịp tuần và thử thách 7 ngày đóng vai lời nhắc mềm |
| U14 | Không có link tới bài | Không gửi được một bài/chuỗi cho bạn; mở app luôn bắt đầu từ màn chào/Hôm nay | **Cao** (cho chiến lược này) | Mã (`Prototype.tsx`) | X2: link mở thẳng chuỗi/bài trên web |
| U15 | Khám phá | Chữ phòng thủ, kỹ thuật ("Bài được xếp theo tên bài, không dựa trên check-in"; "Cuộn xuống để xem ghi chú…") | Thấp | Đã thấy | Rút gọn chữ khi làm X0 (chờ Owner duyệt chữ) |
| U16 | Dữ liệu của khách | Mọi ghi nhận chỉ nằm trên máy; xóa dữ liệu trình duyệt là mất. Cộng với U7, tạo tài khoản chưa đem lại thêm gì cho phần tập luyện | Vừa | Đã thấy | Sau X3: lời mời tài khoản nói rõ lợi ích thật ("giữ nhịp tuần khi đổi máy") |

**Điều đang tốt, nên giữ:** 3 chạm từ màn chào tới bài tập; chuỗi Chút có đếm ngược 3 giây, nút Dừng, đếm trung thực "đã xem 0 trên 4 bài"; câu hỏi sau buổi có "Bỏ qua" và nói rõ "không bị tính là tốt hơn hay kém hơn"; Hành trình không tự gọi là tiến bộ; Khám phá nói rõ video chỉ kết nối YouTube khi bấm Phát.

## 11. Lộ trình thiết kế lại (mỗi lát cần kế hoạch riêng theo `plans/_TEMPLATE.md`)

| Lát | Nội dung | Vấn đề giải quyết | Mức rủi ro | Cần gì trước |
|---|---|---|---|---|
| **X0** Dọn hành trình | Hôm nay một lối chính + "Tuần này"; màn kết thúc buổi có tóm tắt và lối tiếp; Hành trình mở ở "Tuần này"; check-in hai nút; chữ Khám phá | U2, U3, U4, U5 (trừ chia sẻ), U8, U9, U15 | R1 (chỉ giao diện, dữ liệu trên máy có sẵn) | Owner duyệt chữ và mock |
| **X1** Thẻ chia sẻ | S1 + S2 vẽ trên máy; "Chia sẻ" (web) hoặc "Tải ảnh" + "Chép chữ" | Chiến lược, U5 | R1–R2 (dữ liệu tự báo, chỉ trên máy) | QS1, QS2, QS3, QS6 |
| **X2** Link mở thẳng | `?chuoi=` / `?bai=` mở chuỗi/bài trên web ≤ 3 chạm; ảnh xem trước tĩnh theo chủ đề; S4 "Rủ bạn" | U14, vòng lan truyền | R2 | QS5; quyết cách làm ảnh xem trước |
| **X3** Lưu phản hồi lên tài khoản | Lưu phản hồi sau tập và nhịp tuần qua RPC đã duyệt; quyền wellbeing | U7, U16, U10 | R3 (migration, RLS, quyền) | QS4, QS7; skill `mcy-supabase-rollout` |
| **X4** Thử thách và mốc | Thử thách 7 ngày, "Chút thứ N", lời của mình (S3, S5, S6) | U13 (một phần) | R2 | Đo được X1–X2 trước |
| **X5** Chia sẻ gốc Android | Plugin chia sẻ native | Chia sẻ trong app Android | R3 (native, Data safety) | Bản phát hành mới theo `mcy-release-sync` |
| Sau | Hết một khóa (S7, kênh giảng viên), tổng kết năm (S8), nhắc tập | U13 | — | Hồ sơ giảng viên đã kích hoạt; quyền thông báo |

**Vì sao thứ tự này:** mời thêm người vào một hành trình còn rò (màn kết thúc ngõ cụt, Hành trình mở bằng ô trống, người có tài khoản mất dữ liệu) là phí công lan truyền. X0 và X1 không cần backend nên làm nhanh và an toàn; X2 mới thật sự mở vòng lan truyền; X3 là việc lớn nhất (R3) nhưng Owner có thể đưa lên trước (QS4).
