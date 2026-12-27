# iOS: từ tài khoản Apple đến TestFlight, khi không có máy Mac

Soạn 25/12/2026. Kế hoạch: [UI/UX Android và iOS](../../plans/active/2026-12-25-ios-android-uiux.md). Quyết định của Owner 25/12: tài khoản **cá nhân**; không có Mac và không có iPhone iOS 16+; bản 1.0 **chỉ iPhone**.

**Chưa bước nào dưới đây đã chạy với tài khoản thật.** Quy trình `ios-testflight.yml` chưa chạy lần nào. Tên nút và trường trên trang Apple có thể khác: làm theo màn hình thật, gửi ảnh chụp nếu vướng.

## 0. Ba điều cần biết
- Tài khoản cá nhân: App Store hiện **tên pháp lý của bạn** làm người bán, không phải "Magicpen Digital". Muốn đổi sang tổ chức (cần D-U-N-S) thì hỏi Apple Developer Support **trước khi phát hành**.
- Không có iPhone iOS 16+: bản chạy trên giả lập (GitHub) chỉ cho thấy app mở được và giao diện. Trước khi nộp App Store cần **ít nhất một người thử có iPhone iOS 16+** (mời qua TestFlight). iPhone 7 Plus iOS 15.8 không cài được TestFlight.
- Không bao giờ gửi khóa, mật khẩu hay mã xác minh vào chat. Bạn tự dán vào ô bí mật của GitHub.

## 1. Sau khi Apple duyệt (Owner làm, khoảng 30 phút)
1. Đăng nhập App Store Connect, chấp nhận thỏa thuận nếu được hỏi.
2. Tạo app: nền tảng iOS, tên **Một chút yoga**, ngôn ngữ chính tiếng Việt, mã gói `com.magicpendigital.motchutyoga` (phải đăng ký mã này ở trang Identifiers trước), SKU tùy ý.
3. Users and Access → Integrations → App Store Connect API: xin quyền truy cập API nếu được hỏi, rồi tạo **khóa nhóm** (Team key). Vai trò: Admin (trang Apple đã đọc không nói vai trò tối thiểu để ký bằng đám mây). Tải tệp `.p8` **một lần duy nhất**, giữ trong thư mục riêng tư cùng khóa tải lên Android.
4. Ghi lại: Key ID, Issuer ID, Team ID (trang Membership).

## 2. Cài đặt trên GitHub (Owner làm)
Repository → Settings → Environments → New environment `ios-release` → bật **Required reviewers** (chính bạn) và chỉ cho nhánh `main`.

| Loại | Tên | Nội dung |
|---|---|---|
| Secret của environment | `ASC_KEY_ID` | Key ID |
| Secret | `ASC_ISSUER_ID` | Issuer ID |
| Secret | `ASC_KEY_P8` | toàn bộ chữ trong tệp `.p8` |
| Secret | `APPLE_TEAM_ID` | Team ID |
| Variable của environment | `VITE_SUPABASE_URL` | cùng giá trị với Vercel |
| Variable | `VITE_SUPABASE_PUBLISHABLE_KEY` | khóa **công khai** (publishable), không phải service role |

## 3. Đẩy bản lên TestFlight
Video trong app iOS phát qua `https://motchutyoga.magicpendigital.com/player.html`: trang này phải đã lên mạng (đã gộp `main` và Vercel dựng xong) trước khi người thử mở bản cài.
Actions → **MCY iOS TestFlight** → Run workflow (nhánh `main`), nhập phiên bản (ví dụ `1.0.0`) → duyệt environment. Số bản dựng tự tăng theo số lần chạy. Ghi một dòng vào [RELEASE_LEDGER](RELEASE_LEDGER.md).

Quy trình này **chưa chạy lần nào**. Bước đóng gói cố ý không ký (ký lúc đó đòi phải đăng ký một iPhone); việc ký cho App Store diễn ra ở bước đẩy, trên máy chủ chứng chỉ của Apple. Lần đầu có thể lỗi ở bước đẩy; gửi nhật ký của bước đó (không chứa khóa).

Sau khi bản xử lý xong: trả lời câu hỏi **mã hóa xuất khẩu** (app chỉ dùng HTTPS thông thường; bạn là người khai) → thêm người thử nội bộ (chính bạn, không cài được nếu chưa có iPhone) → nhóm người thử ngoài cần **Beta App Review** và ghi chú đăng nhập như [tài khoản người duyệt](REVIEWER_ACCOUNT.vi.md).

## 4. Người thử cần kiểm gì (ghi PASS/FAIL, bản iOS, kiểu máy)
1. Biểu tượng và màn khởi động đúng dấu Khoảng mở.
2. **Phát một video bài học** (mở "Cổ và vai" rồi bấm Phát); xoay ngang khi xem.
3. Đăng nhập bằng mã email hoặc liên kết, quay lại đúng app.
4. Vuốt từ mép trái để lùi; cuộn Khám phá có mượt như Safari không.
5. Bàn phím không che ô nhập; ở thẻ chia sẻ, thêm ảnh bằng "Chụp ảnh" rồi "Lưu ảnh" (app không được tắt).

## 5. Trang App Store (bản nháp, Owner duyệt trước khi dùng)
| Trường | Nháp |
|---|---|
| Tên | Một chút yoga |
| Phụ đề (≤ 30) | Vạn chút an yên |
| Mô tả | dùng bản 8.1 của [hồ sơ Play](PLAY_LISTING_PRODUCTION_1_0.vi.md), sửa "Google Play" nếu có |
| Từ khóa (≤ 100) | `yoga,giãn cơ,thư giãn,tập tại nhà,người mới,bài tập nhẹ` |
| Danh mục | Sức khỏe và thể dục |
| Độ tuổi | mục 7 bên dưới |
| Quyền riêng tư (URL) | `https://motchutyoga.magicpendigital.com/privacy.html` |
| Nhãn quyền riêng tư | mục 6 bên dưới |
| Ảnh chụp | iPhone màn lớn; kích thước đọc trên App Store Connect lúc tải |

Rủi ro bị từ chối đã nêu trong kế hoạch: quy định 4.2 (app phải hơn một trang web đóng gói) và 1.4.1 (tên bài mang lời y tế).

## 6. Nhãn quyền riêng tư của Apple (nháp, Owner tự khai)
Đối chiếu mã ngày 28/12 với [định nghĩa của Apple](https://developer.apple.com/app-store/app-privacy-details/). Câu đầu: **Có thu thập dữ liệu**. **Không theo dõi (Tracking)** ở mọi dòng.

| Loại dữ liệu trên biểu mẫu | Gắn với người dùng | Mục đích | Từ đâu |
|---|---|---|---|
| Contact Info → Name | Có | App Functionality | tên hiển thị, khi có tài khoản |
| Contact Info → Email Address | Có | App Functionality | tài khoản |
| Identifiers → User ID | Có | App Functionality | tài khoản |
| Health & Fitness → Health | Có | App Functionality | check-in, khi đăng nhập và đồng ý riêng |
| Health & Fitness → Fitness | Có | App Functionality | nhật ký buổi tập, khi đồng ý |
| User Content → Customer Support | Có | App Functionality | góp ý (khách góp ý thì không gắn người) |
| Usage Data → Product Interaction | Có | App Functionality, Analytics | bài đã lưu theo tài khoản; đo lường có đồng ý |
| Identifiers → Device ID | Không | Analytics | mã ngẫu nhiên của đo lường, đổi mỗi 90 ngày |

Đo lường đang **tắt ở máy chủ**; vẫn khai, vì bật máy chủ không cần phát hành lại app. Ảnh chọn cho thẻ chia sẻ không rời máy nên không khai. Không thu thập vị trí, danh bạ, quảng cáo.

Nhắc tập (giờ, ngày) và bản lưu 5 bài đọc (G2/G3, 28/12) chỉ nằm trên máy, không gửi đi: **không thêm nhãn**. Lời nhắc là thông báo cục bộ, không phải push; `Info.plist` không cần câu xin quyền mới (iOS hỏi quyền thông báo bằng hộp của hệ thống) và `PrivacyInfo.xcprivacy` không đổi (mã iOS của hai plugin mới không dùng API cần khai lý do).

**Bạn cần quyết trước khi bấm lưu** (đề xuất của tôi ở cuối mỗi dòng):
1. Hình minh họa cơ thể đã chọn, lưu trong hồ sơ: khai thêm "Other Data Types", gắn với người dùng? Đề xuất: khai.
2. Khóa màn hình, phiên bản, ngôn ngữ kèm góp ý: khai thêm "Diagnostics → Other Diagnostic Data"? Ma trận Play đã coi là chẩn đoán. Đề xuất: khai.
3. **Trình phát YouTube:** Apple yêu cầu khai cả dữ liệu đối tác bên thứ ba thu qua mã trong app; trang của Apple không nói riêng về video nhúng, và tôi không biết Google thu gì qua trình phát. Đây là phần chưa chắc nhất; nên đọc công bố của YouTube hoặc hỏi người tư vấn trước khi nộp.

Nếu chọn khai thêm mục 1 hoặc 2, sửa `ios/App/App/PrivacyInfo.xcprivacy` cho khớp.

## 7. Bảng hỏi độ tuổi (nháp, Owner tự khai)
Các mức hiện hành: 4+, 9+, 13+, 16+, 18+ ([định nghĩa](https://developer.apple.com/help/app-store-connect/reference/app-information/age-ratings-values-and-definitions/)). Phần này lấy từ bản tóm tắt trang Apple, nên đọc lại chữ trên biểu mẫu khi khai.

| Câu hỏi | Trả lời đề xuất |
|---|---|
| Parental Controls, Age Assurance | Không |
| Unrestricted Web Access, User-Generated Content, Social Media, Messaging and Chat, Shared Location, Advertising | Không |
| Mature Themes, Sexuality or Nudity, Violence, Chance-Based Activities | Không |
| Health or Wellness Topics | Có (app gợi ý bài tập) |
| Medical or Treatment Information | **Infrequent**: app không chẩn đoán hay điều trị, nhưng một số tên bài nhắc tới đau (ví dụ thần kinh tọa) |
| Age Categories and Override | **Override to Higher Age Rating → 16+**, vì điều khoản yêu cầu đủ 16 tuổi |
