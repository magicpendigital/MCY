# iOS: từ tài khoản Apple đến TestFlight và App Store, khi không có máy Mac

Soạn 25/12/2026, sửa 30/12/2026. Kế hoạch: [UI/UX Android và iOS](../../plans/active/2026-12-25-ios-android-uiux.md) và [phiếu G1/G4](../../plans/active/2026-12-30-ios-g1-g4.md). Quyết định của Owner 25/12: tài khoản **cá nhân**; không có Mac; bản 1.0 **chỉ iPhone**.

**Hiện ở đâu (30/12):** Apple **chưa duyệt** tài khoản; đã có người dùng iPhone iOS 16+ nhận thử nhưng **chưa thử**; quy trình `ios-testflight.yml` **chưa chạy lần nào**. Tên nút trên trang Apple và GitHub có thể khác: làm theo màn hình thật, gửi ảnh chụp nếu vướng.

## 0. Ba điều cần biết
- Tài khoản cá nhân: App Store hiện **tên pháp lý của bạn** làm người bán, không phải "Magicpen Digital". Muốn đổi sang tổ chức (cần D-U-N-S) thì hỏi Apple Developer Support **trước khi phát hành**.
- iPhone 7 Plus (iOS 15.8) không cài được TestFlight. Việc thử bản cài cần người có iPhone iOS 16 trở lên.
- **Không bao giờ gửi** khóa, mật khẩu, mã xác minh hay ảnh giấy tờ vào chat. Bạn tự dán vào ô bí mật của GitHub hoặc trang của Apple.

## 1. Làm ngay, không cần chờ Apple

| # | Việc | Thời lượng |
|---|---|---|
| 1 | Gửi người thử **phần A** của [danh sách kiểm](IOS_TESTER_CHECKLIST.vi.md) (thử bằng Safari, không cần cài gì) | 5 phút |
| 2 | [Chữ quyền riêng tư cho iOS](drafts/privacy-ios-draft.vi.md): **bạn đã duyệt ngày 02/01/2027**; lên web khi gộp `main` | không còn việc |
| 3 | Đọc và sửa [bộ chữ App Store](drafts/app-store-listing.vi.md), trả lời các câu hỏi ở cuối tệp đó | 20 phút |
| 4 | Tạo môi trường `ios-release` trên GitHub và hai biến công khai (mục 3, bước 1 và 3) | 10 phút |
| 5 | Xem trạng thái đăng ký Apple: đăng nhập [developer.apple.com/account](https://developer.apple.com/account) và đọc email từ Apple (cả thư rác). Nếu Apple hỏi giấy tờ, làm trực tiếp trên trang của Apple. Quá một tuần (khoảng 1/1/2027) vẫn chờ: liên hệ qua [developer.apple.com/contact](https://developer.apple.com/contact/), mục về đăng ký thành viên | 5 phút |

## 2. Khi Apple duyệt xong (khoảng 30 phút)
1. Đăng nhập [App Store Connect](https://appstoreconnect.apple.com), chấp nhận thỏa thuận nếu được hỏi.
2. Đăng ký mã gói: trang developer.apple.com → **Certificates, Identifiers & Profiles** → **Identifiers** → dấu **+** → **App IDs** → **App** → Description `Mot chut yoga`, Bundle ID kiểu **Explicit**: `com.magicpendigital.motchutyoga` → không bật thêm quyền nào → Register.
3. App Store Connect → **Apps** → dấu **+** → **New App**: Platform iOS; Name **Một chút yoga** (nếu tên đã có người dùng, báo lại); Primary Language tiếng Việt; chọn mã gói vừa đăng ký; SKU `mcy-ios`; User Access: Full Access.
4. **Users and Access → Integrations → App Store Connect API**: bấm xin quyền truy cập nếu được hỏi, rồi tạo **Team Key**, tên `github-testflight`, vai trò **Admin** (Apple không ghi rõ vai trò tối thiểu để ký bằng đám mây; dùng Admin để khỏi vướng). Bấm **Download** tải tệp `.p8`: **chỉ tải được một lần**. Cất cùng chỗ riêng tư với khóa tải lên Android, không để trong thư mục dự án.
5. Ghi lại ba mã: **Key ID**, **Issuer ID** (cùng trang), **Team ID** (developer.apple.com/account → Membership details).

## 3. Cài đặt trên GitHub (chỉ bạn làm)
1. Mở repository → **Settings** → **Environments** → **New environment**, tên đúng `ios-release`. Bật **Required reviewers** (chọn chính bạn). Ở **Deployment branches and tags** chọn "Selected branches and tags" và thêm `main`. Làm bước này **trước khi** nhập bí mật.
2. Trong môi trường đó, **Add environment secret** bốn lần (sau khi có ở mục 2):

| Tên | Dán gì |
|---|---|
| `ASC_KEY_ID` | Key ID |
| `ASC_ISSUER_ID` | Issuer ID |
| `ASC_KEY_P8` | mở tệp `.p8` bằng Notepad, chép **toàn bộ**, kể cả dòng BEGIN và END |
| `APPLE_TEAM_ID` | Team ID |

3. **Add environment variable** hai lần (làm được ngay):

| Tên | Giá trị |
|---|---|
| `VITE_SUPABASE_URL` | cùng giá trị với Vercel |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | khóa **công khai** (publishable), tuyệt đối không phải service role |

Khi chuyển repo sang riêng tư: kiểm lại môi trường còn Required reviewers không (tùy gói GitHub, chưa kiểm) và số phút máy macOS được dùng.

## 4. Đẩy bản lên TestFlight
Chỉ làm khi bạn đã nói "đẩy TestFlight" trong phiên làm việc, hoặc tự bấm.
1. Trang video `https://motchutyoga.magicpendigital.com/player.html` đã lên mạng (đã kiểm 28/12); mở thẳng thì trắng là đúng.
2. GitHub → **Actions** → **MCY iOS TestFlight** → **Run workflow**, nhánh `main`, phiên bản `1.0.0` → **Review deployments** → duyệt `ios-release`.
3. Chạy xong (dấu xanh): ghi một dòng vào [RELEASE_LEDGER](RELEASE_LEDGER.md). Số bản dựng là số lần chạy.
4. Đỏ: gửi **ảnh phần lỗi** của bước đỏ (không chứa khóa; GitHub tự che bí mật). Lần đầu có thể lỗi ở bước ký và tải lên, vì bước đó chỉ thử được bằng tài khoản thật. Các bước trước đó được diễn tập trong quy trình **MCY iOS simulator**.
5. App Store Connect → app → **TestFlight**: chờ bản xử lý xong (Apple gửi email). Nếu có dấu "Missing Compliance", trả lời câu **mã hóa xuất khẩu**: bạn là người khai. Theo mã, app chỉ dùng HTTPS và chức năng mã hóa có sẵn của iOS. Trả lời xong lần đầu, báo lại câu trả lời để agent ghi vào app, lần sau khỏi hỏi.

## 5. Mời người thử
Có hai cách:

| | Người thử **ngoài** (đề xuất) | Người thử **nội bộ** |
|---|---|---|
| Người đó nhận gì | thư mời TestFlight, không vào được tài khoản của bạn | được thêm làm người dùng App Store Connect (thấy một phần tài khoản) |
| Apple xét trước | có thể, nhất là bản đầu (Beta App Review) | trang Apple đã đọc không yêu cầu |
| Hợp khi | người quen bình thường | người rất tin và cần thử gấp |

Người thử ngoài: TestFlight → **External Testing** → dấu **+** tạo nhóm → thêm email người thử → thêm bản dựng → điền "Test Information" (chữ có ở mục 3 của [bộ chữ App Store](drafts/app-store-listing.vi.md)) → **Submit for Review**. Người thử cài app **TestFlight** từ App Store rồi bấm liên kết trong thư. Mỗi bản thử được 90 ngày.

Sau đó gửi họ **phần B** của [danh sách kiểm](IOS_TESTER_CHECKLIST.vi.md).

**Cổng dừng (G1):** video không phát trên iPhone thật thì **không nộp App Store**. Gửi lại mô tả và ảnh chụp; agent tìm cách phát khác rồi mới làm tiếp. Trong lúc đó app vẫn có lối "Mở trên YouTube".

## 6. Trang App Store và nộp duyệt
Chỉ nộp sau khi phần B đạt và bạn ra lệnh. Chữ, ảnh chụp, ghi chú cho người duyệt: [bộ chữ App Store](drafts/app-store-listing.vi.md). Trước khi nộp cần thêm:
- `privacy.html` có iOS đã lên mạng.
- Tài khoản thử cho người duyệt (email + mật khẩu), tạo như [hướng dẫn cho Play](REVIEWER_ACCOUNT.vi.md), bạn tự nhập mật khẩu vào App Store Connect.
- Nhãn quyền riêng tư (mục 7) và độ tuổi (mục 8).

Rủi ro bị từ chối: quy định 4.2 (app phải hơn một trang web đóng gói) và 1.4.1 (tên bài mang lời y tế).

## 7. Nhãn quyền riêng tư của Apple (nháp, Owner tự khai)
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

Nhắc tập (giờ, ngày) và bản lưu 5 bài đọc chỉ nằm trên máy, không gửi đi: **không thêm nhãn**. Lời nhắc là thông báo cục bộ, không phải push; `Info.plist` không cần câu xin quyền mới và `PrivacyInfo.xcprivacy` không đổi.

**Bạn cần quyết trước khi bấm lưu** (đề xuất của tôi ở cuối mỗi dòng):
1. Hình minh họa cơ thể đã chọn, lưu trong hồ sơ: khai thêm "Other Data Types", gắn với người dùng? Đề xuất: khai.
2. Khóa màn hình, phiên bản, ngôn ngữ kèm góp ý: khai thêm "Diagnostics → Other Diagnostic Data"? Ma trận Play đã coi là chẩn đoán. Đề xuất: khai.
3. **Trình phát YouTube:** Apple yêu cầu khai cả dữ liệu đối tác bên thứ ba thu qua mã trong app; trang của Apple không nói riêng về video nhúng, và tôi không biết Google thu gì qua trình phát. Đây là phần chưa chắc nhất; nên đọc công bố của YouTube hoặc hỏi người tư vấn trước khi nộp.

Nếu chọn khai thêm mục 1 hoặc 2, sửa `ios/App/App/PrivacyInfo.xcprivacy` cho khớp.

## 8. Bảng hỏi độ tuổi (nháp, Owner tự khai)
Các mức hiện hành: 4+, 9+, 13+, 16+, 18+ ([định nghĩa](https://developer.apple.com/help/app-store-connect/reference/app-information/age-ratings-values-and-definitions/)). Phần này lấy từ bản tóm tắt trang Apple, nên đọc lại chữ trên biểu mẫu khi khai.

| Câu hỏi | Trả lời đề xuất |
|---|---|
| Parental Controls, Age Assurance | Không |
| Unrestricted Web Access, User-Generated Content, Social Media, Messaging and Chat, Shared Location, Advertising | Không |
| Mature Themes, Sexuality or Nudity, Violence, Chance-Based Activities | Không |
| Health or Wellness Topics | Có (app gợi ý bài tập) |
| Medical or Treatment Information | **Infrequent**: app không chẩn đoán hay điều trị, nhưng một số tên bài nhắc tới đau (ví dụ thần kinh tọa) |
| Age Categories and Override | **Override to Higher Age Rating → 16+**, vì điều khoản yêu cầu đủ 16 tuổi |
