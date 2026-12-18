# RC1 — danh sách thử máy 45 phút cho Owner (Air1 Ultra, Android 13)

**NHÁP do agent soạn 19/12/2026 (gói B2).** Mở rộng mục 5 của [RC1_SCOPE](RC1_SCOPE.vi.md), không thay thế. Chỉ Owner ghi kết quả. Agent không điền, không đoán, không ghi thay. Dòng chưa thử để **CHƯA CHẠY**.

## Cách dùng

- Cài **từ Google Play** (Closed testing), không dùng `adb`. Không gỡ app, không xóa dữ liệu, không buộc dừng trên máy (INC-003).
- Mỗi dòng: làm việc ở cột "Làm gì", so với cột "Kỳ vọng", rồi đánh một ô: ☐ PASS ☐ FAIL ☐ CHƯA CHẠY.
- Cột "Bằng chứng": ghi tên tệp ảnh chụp màn hình/quay màn hình (để trong thư mục bạn chọn, **không có tên, email, ảnh người thật**), hoặc một dòng mô tả lỗi. FAIL phải có mô tả: màn nào, bấm gì, thấy gì.
- Số liệu ngắn cuối bảng (phiên bản, giờ bắt đầu) điền ở mục 12.
- Làm đủ 15 dòng khoảng 53 phút; đường ưu tiên 45 phút ở dưới bảng.

## Sự thật từ mã (agent đã đọc, dùng để biết kỳ vọng)

| Điều | Căn cứ | Mức chắc chắn |
|---|---|---|
| RC1 **không** có đo lường: `MEASURE_OFFER_OPEN = false` nên không hiện bảng đồng ý đo lường, không công tắc đo lường ở Hồ sơ, không gửi gì. Chỉ bật được trong bản dev (`import.meta.env.DEV`), bản Play thì không | `src/measure/measure.ts` dòng 16 và 28–33 | Đã đọc mã (chắc cho mã nguồn; **chưa kiểm trên APK dựng**) |
| RC1 **không** có AI trên client: `AI_CLIENT_ENABLED = false`; không gọi Edge `mcy-ai-assistant`, không có ô "Viết cho Chút", không thẻ/lời mời AI, không "Chọn buổi hôm nay cùng AI" | `src/app/aiClientGate.ts` | Đã đọc mã (chưa kiểm trên APK) |
| **Chia sẻ** (thẻ) trên app Android: ghi PNG vào bộ nhớ đệm của app (`Directory.Cache`, `Filesystem.writeFile`), rồi `Share.share({ files: [uri] })`; xóa tệp sau 60 giây. Huỷ bảng chia sẻ trả "cancelled" (không báo lỗi); lỗi khác trả "unsupported" | `src/share/shareActions.ts` `shareImage` | Đã đọc mã |
| **Rủ bạn tập cùng**: `Share.share({ text, url })`; huỷ thì im lặng; lỗi khác thì **sao chép** nội dung vào bộ nhớ tạm | `shareInviteLink` | Đã đọc mã |
| **Nút trong app là "Tải ảnh"** (không phải "Lưu ảnh"); ghi PNG vào `Directory.Documents/MotChutYoga/` bằng `Filesystem.writeFile`; mọi lỗi trả "unsupported" | `src/share/ShareSheet.tsx:384`, `saveImage` | Đã đọc mã. Tài liệu cũ dùng chữ "Lưu ảnh"; cùng một nút |
| Quyền Android trong manifest chỉ có `INTERNET`; có `FileProvider` (`file_paths.xml`: external-path và cache-path) | `android/app/src/main/AndroidManifest.xml` | Đã đọc mã nguồn; **manifest gộp của APK/AAB chưa kiểm** |
| `Documents` trên **Android 13**: ứng dụng ghi vào `Documents` qua đường Filesystem của Capacitor; việc có thành công không cần quyền bộ nhớ ngoài ở API 30+ nhưng phụ thuộc cách plugin `@capacitor/filesystem` 8.1.6 ghi (thư mục công khai) | Không đọc được mã nguồn plugin trong phiên này | **CHƯA XÁC MINH.** Phải thử thật (dòng 8) |
| Android **≤ 12**: ghi vào `Documents` thường cần quyền ghi bộ nhớ không có trong manifest; mã sẽ bắt lỗi và hiện thông báo "chưa hỗ trợ" nhẹ nhàng (`saveImage` trả "unsupported") | `saveImage`; ghi chú RC1_SCOPE mục 5b | Suy ra từ mã + hiểu biết chung về Android; **chưa thử trên máy ≤ 12** |

## Danh sách thử

Ghi chú: tên màn và nhãn lấy từ mã (`src/i18n/*`, `src/screens/*`). Nếu thấy chữ khác, ghi lại ở cột bằng chứng; đừng coi là lỗi chỉ vì khác tài liệu.

| # | Phút | Làm gì | Kỳ vọng | PASS / FAIL / CHƯA CHẠY | Bằng chứng (ghi tại đây) |
|---|---:|---|---|---|---|
| 1 | 3 | Cài từ Play, mở lần đầu (mở khi **đã có mạng**) | Không trắng màn; thanh trạng thái đúng; màn chào có nút "Trải nghiệm thử" | ☐ ☐ ☐ | |
| 2 | 4 | **Khách ≤ 3 chạm tới một bài học:** đếm số chạm từ màn chào tới lúc thấy khung video bài đầu (chạm nút phát trong khung YouTube không tính vào 3 nếu là chạm cuối; ghi rõ cách bạn đếm) | Tới được màn bài học trong ≤ 3 chạm, không bị buộc tạo tài khoản | ☐ ☐ ☐ | Số chạm: ___ |
| 3 | 4 | **Bài học video:** nhấn Phát một clip; xoay dọc/ngang một lần; tạm dừng; chuyển bài trước/sau nếu có | Ảnh xem trước hiện; video phát (tiếng, hình); thanh YouTube không lộ gợi ý lạ ở khung đầu; không vỡ bố cục | ☐ ☐ ☐ | |
| 4 | 6 | **Hôm nay và Chút:** mở Hôm nay; thấy thẻ gợi ý có **lý do**; mở "Vì sao gợi ý này"; chọn một vùng cơ thể; làm chuỗi ngắn (2 clip) | Có lý do bằng chữ thường; không số liệu giả; không có chữ "AI" nào trong luồng | ☐ ☐ ☐ | |
| 5 | 4 | **Check-in và phản hồi trung thực:** làm một check-in cơ thể; sau chuỗi Chút xem câu hỏi cảm giác sau buổi | Có đủ bốn lựa chọn **Dễ chịu hơn · Như cũ · Khó chịu hơn · Chưa rõ**, và cho bỏ qua; không chọn sẵn "dễ chịu hơn"; không hiện phần trăm "tiến bộ"; Hành trình hiện đúng điều bạn vừa chọn | ☐ ☐ ☐ | |
| 6 | 5 | **Chương trình 7 ngày:** mở "7 ngày làm quen" (thẻ ở Hôm nay hoặc Khám phá); bắt đầu ngày 1; xem hết một clip; **đóng app rồi mở lại** | Tiến độ còn sau khi mở lại (lưu trên máy); lời mời sau ngày 1 hiện **đúng một lần**; không chữ "Đã tập 7/7" trước khi thật sự xong | ☐ ☐ ☐ | |
| 7 | 3 | **Chia sẻ thẻ (native):** vào thẻ chia sẻ; bấm **Chia sẻ**; trong bảng chia sẻ của Android chọn gửi cho chính bạn (ví dụ Zalo "Cloud của tôi" hoặc Gmail); rồi lần nữa bấm Chia sẻ và **huỷ** bảng | Bảng chia sẻ Android mở; tệp ảnh nhận được **không méo**, đúng thẻ; huỷ thì app không báo lỗi, không đứng | ☐ ☐ ☐ | |
| 8 | 3 | **Tải ảnh (nút ghi tệp):** bấm **Tải ảnh**; mở ứng dụng Tệp (Files) → Documents → thư mục `MotChutYoga` | **Android 13 (máy bạn):** app báo đã lưu **và** thấy tệp PNG trong `Documents/MotChutYoga`; hoặc app báo "chưa hỗ trợ" nhẹ nhàng (không văng app). Cả hai kết quả đều ghi lại nguyên văn: đây là điểm **CHƯA XÁC MINH** nên kết quả thật quan trọng hơn là PASS. Nếu app báo đã lưu nhưng không thấy tệp, ghi FAIL | ☐ ☐ ☐ | Thông báo hiện: ___ |
| 9 | 2 | **Rủ bạn tập cùng:** bấm nút rủ bạn; bảng chia sẻ Android hiện; gửi cho chính bạn; mở link nhận được trên máy | Có chữ mời + link; link mở được trang/ứng dụng (ghi lại nó mở trình duyệt hay app) | ☐ ☐ ☐ | |
| 10 | 5 | **Tài khoản tùy chọn + đồng bộ:** Cá nhân → "Tạo tài khoản hoặc đăng nhập"; đăng ký bằng mã email (dùng email thử của bạn); đặt mật khẩu tùy chọn; đăng xuất; đăng nhập lại bằng mật khẩu; bật đồng bộ khi được hỏi và thấy dữ liệu còn sau đăng nhập lại | Mã email đến; ứng dụng vẫn dùng được **không** cần tài khoản trước đó; nội dung đồng bộ chỉ sau khi bạn đồng ý; có chữ lỗi tiếng Việt dễ hiểu nếu sai mã. Đừng gõ mật khẩu thật của dịch vụ khác | ☐ ☐ ☐ | |
| 11 | 3 | **Mạng yếu:** bật chế độ máy bay → mở app **từ đầu** (đóng hẳn rồi mở) → vào Hôm nay, rồi một bài học | Không treo, không trắng; có thông báo tiếng Việt dễ hiểu khi cần mạng; phần đã lưu trên máy vẫn xem được. Tắt máy bay xong thử lại, app tự phục hồi | ☐ ☐ ☐ | |
| 12 | 2 | **Nút Back và xoay:** Back từ màn sâu → về đúng màn trước; Back ở màn gốc → thoát app (không kẹt vòng). Xoay ngang rồi dọc ở màn Hôm nay và một bài học | Back đúng chỗ; xoay không vỡ bố cục, không mất vị trí | ☐ ☐ ☐ | |
| 13 | 2 | **Không có bảng đo lường:** dùng app suốt các dòng trên và xem Cá nhân → Quyền riêng tư và đồng ý | **Không** có bảng/ô xin chia sẻ số liệu ẩn danh, không công tắc đo lường (đo lường đóng trong RC1). Nếu thấy: FAIL, chụp màn hình | ☐ ☐ ☐ | |
| 14 | 2 | **Không có AI:** nhìn qua Hôm nay, Chút, bài học, Cá nhân | **Không** có ô "Viết cho Chút", không lời mời free-tier AI, không "Chọn buổi hôm nay cùng AI", không chữ `TODO` hiện ra. Nếu thấy: FAIL, chụp màn hình | ☐ ☐ ☐ | |
| 15 | 5 | **TalkBack (5 phút):** Cài đặt → Hỗ trợ tiếp cận → bật TalkBack (nếu chưa dùng, học cử chỉ cơ bản: vuốt phải = mục kế, chạm đôi = chọn). Mở app → vuốt qua màn chào → vào Hôm nay → mở một bài → bấm Chia sẻ. Tắt TalkBack khi xong | Mỗi nút/thẻ được đọc bằng tiếng Việt có nghĩa (không đọc "button" trơn hay mã); thứ tự đọc hợp lý; không có điểm kẹt; nút Chia sẻ và Tải ảnh có tên. Ghi **từng** nút không đọc được | ☐ ☐ ☐ | |

Cộng phút 15 dòng: **53**. **Đường 45 phút:** làm dòng 1, 2, 4, 5, 6, 7, 8, 10, 11, 12 (38 phút) cộng 13, 14 (4 phút) = 42 phút, thêm 3 phút đầu của dòng 15 nếu còn; các dòng bỏ qua ghi **CHƯA CHẠY**, không ghi PASS.

## Điều agent không biết và cần Owner ghi

- Android thật của Air1 Ultra là 13 (theo kế hoạch). Ghi lại phiên bản thật ở mục 12; nếu không phải 13 thì dòng 8 đổi ý nghĩa.
- Dòng 8 trên **Android ≤ 12** chưa có máy để thử: ghi **CHƯA CHẠY** trong báo cáo, đừng suy từ Android 13.
- Máy iPhone iOS 15 thật cho RC1 này: **CHƯA CHẠY** (RC1 là Android).

## 12. Thông tin lượt thử (Owner điền)

- Ngày giờ thử: ____ · Phiên bản trong Play (versionName/versionCode): ____ / ____ · Android thật: ____
- Cài từ: ☐ Play Closed testing ☐ khác (ghi rõ): ____
- Có bật chế độ tiết kiệm pin, ngôn ngữ khác tiếng Việt, hay cỡ chữ lớn không: ____
- Lỗi nặng nhất gặp phải (một dòng): ____
- Lưu ý: tệp ảnh/quay màn hình trước khi gửi cho agent phải **che email, tên, nội dung riêng**.

*Bản nháp — Owner xem trước khi dùng. Không phải bản duyệt của Owner; không phải bằng chứng cho đến khi Owner điền.*
