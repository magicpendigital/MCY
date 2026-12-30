<!-- plan-template v1 -->
# Kế hoạch — UI/UX đúng nền tảng cho Android và iOS, đưa iOS lên TestFlight và App Store

Trạng thái: đang làm — Owner duyệt 25/12/2026 (chat: tài khoản cá nhân; không có máy Mac và iPhone iOS 16+; đồng ý bản 1.0 chỉ iPhone; "duyệt kế hoạch, triển khai full phase G"). Lập **trước khi sửa code**; đây cũng là phiếu tiếp nhận (intake) theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md). Kiểm bằng `npm run check:plan plans/active/2026-12-25-ios-android-uiux.md`.

## 1. Mục tiêu
Owner 25/12: "Tôi mới đăng ký tài khoản Apple Developer, sẽ được duyệt trong 2 ngày làm việc. Rà soát PLAN.md và việc đang làm, rồi lên phương án tối ưu UI/UX cho Android và iOS: ngôn ngữ thiết kế phù hợp và cập nhật công nghệ mới."

Tài liệu này **bổ sung** đợt rà soát [UI/UX 23/12](../../docs/status/uiux-seo-review-2026-12-23/UIUX-REPORT.vi.md) (lỗi theo màn, luồng, nội dung: không lặp lại ở đây). Phần mới là lớp nền tảng: iOS native, cảm giác khi chạy trên máy thật, và yêu cầu của hai cửa hàng.

**Nguyên tắc đề xuất: một thương hiệu, hai phép lịch sự nền tảng.** Nhận diện giống hệt nhau (Khoảng mở, ngà ấm, xanh rừng, đất nung, serif biên tập, ảnh dịu, thẻ). Hành vi theo máy người dùng.

| Thành phần | Giống nhau | Android | iOS |
|---|---|---|---|
| Màu, bo góc, khoảng cách, ảnh, tiêu đề serif | ✔ | | |
| Chữ thân và nút | cỡ, thứ bậc | Roboto | **chữ hệ thống (SF)** thay Roboto, đúng ý "platform sans" của hệ thiết kế |
| Điều hướng | 4 tab dưới có nhãn | Back hệ thống (đã làm ở đợt 1) | vuốt mép trái để lùi (đã có trong `FlowStack`, cần thử máy) |
| Cuộn | | cuộn gốc của máy | cuộn gốc, chạm thanh giờ về đầu (cần thử) |
| Thanh hệ thống | nền ngà, chữ tối | tràn viền (SystemBars) | vùng an toàn, khóa giao diện Sáng |
| Cỡ chữ người dùng đặt | bố cục chịu được 130% | kiểm font scale | đọc Dynamic Type (có trần) |
| Rung phản hồi | chỉ lúc chọn vùng và xong chuỗi | haptics | haptics |
| Bàn phím, hộp chia sẻ, hộp xin quyền, thông báo | **dùng của hệ thống** | Material tự áp | Liquid Glass tự áp |
| Biểu tượng | dấu Khoảng mở | adaptive + **đơn sắc (themed icon)** | 1024 px; bản nhiều lớp cho iOS 26+ (cần Mac) |

**Không làm:** vẽ giả Liquid Glass hay Material 3 Expressive trong giao diện web (nặng cho máy yếu, lệch nhau giữa hai nền, mất bản sắc); streak, huy hiệu ép buộc; chế độ tối trước M1.

## 2. Tiêu chí xong
- iPhone thật (iOS 16+): cài qua TestFlight; biểu tượng và màn khởi động đúng thương hiệu; video bài học phát được; đăng nhập bằng liên kết trở lại app; vuốt mép lùi được.
- Trên Android và iPhone, vuốt danh sách dài mượt như trình duyệt của máy (Owner so tay, ghi PASS/FAIL).
- Cỡ chữ hệ thống 130%: không chữ bị cắt hay đè ở Hôm nay, check-in, chi tiết bài, Cá nhân.
- Có ít nhất một giá trị chỉ app cài mới có (đề xuất: nhắc tập do người dùng tự đặt), trước khi nộp App Store.
- `npm run check:ios15` PASS; CI xanh.

## 3. Phạm vi sửa
- Vùng Native (`ios/`, `android/`, `capacitor.config.ts`), Learner app (`src/`), Tooling (`scripts/`), `.github/workflows/`; runtime bảo vệ (`src/mobile/`, `src/styles.css`) **chỉ ở G2 và chỉ khi Owner cho phép riêng**.
- Mức rủi ro cao nhất: **R3** (phát hành cửa hàng, khóa ký, trang trung gian video nếu cần) theo [review matrix](../../.claude/skills/mcy-change-review/references/review-matrix.md). Tài liệu này R0.
- Thiết kế (cổng [mcy-design-gate](../../.claude/skills/mcy-design-gate/SKILL.md)): chưa có, vẽ trước cho G2 (chữ iOS, cỡ chữ lớn) và G3 (nhắc tập). G0 dùng dấu thương hiệu đã duyệt (`brand/assets/`, D1-9).
- Hiện trạng: `origin/main` = `a1587d8` (bản `main` trên máy Owner chậm 68 commit); thư mục chính chỉ có `tmp/` chưa theo dõi. Hành vi phải giữ: khách ≤ 3 chạm, Back Android, cổng iOS 15.

### 3.1 Điều đã kiểm thấy (25/12)
| # | Phát hiện | Bằng chứng | Mức |
|---|---|---|---|
| I1 | iOS đang dùng **biểu tượng và màn khởi động mặc định của Capacitor** (Android đã đúng) | mở ảnh trong `ios/App/App/Assets.xcassets` | Chặn nộp App Store |
| I2 | **Video có thể không phát trên iOS** (lỗi YouTube 153): app iOS chạy ở `capacitor://localhost`, không có Referer http. Video là lõi sản phẩm | mã iframe `ChutSequenceScreen.tsx`, `CourseDetailScreen.tsx`; [báo cáo cộng đồng](https://medium.com/@davidvesely.cz/fixing-youtube-error-153-in-ios-capacitor-apps-a-simple-proxy-solution-5807d3df83d5). **Chưa thử trên máy** | Mức cao, là cổng dừng G1 |
| I3 | Cuộn trên máy thật do **JavaScript mô phỏng** (`touch-action: none`), vốn viết cho khung giả lập | `MobileScroll.tsx`, `styles.css:420`; đo trên web thật ở 375 px | Cao (mượt, pin, trợ năng): **cần đo trên máy** |
| I4 | `Info.plist`: ngôn ngữ phát triển `en`, không khai `vi`; thiếu `NSPhotoLibraryAddUsageDescription` (chọn "Lưu ảnh" trong hộp chia sẻ có thể làm app tắt); còn `armv7`; nhận cả iPad | `Info.plist`, `project.pbxproj` | Cao trước TestFlight |
| I5 | Không có `PrivacyInfo.xcprivacy`; `Package.swift` thiếu plugin Share và Filesystem (chưa `cap sync ios`) | `ios/App/` | Cao |
| I6 | Ngoài khu nhân sự và runtime: 458/484 khai báo `font-size` viết bằng `px`; khoảng 100 khai báo dưới 12 px; iOS không theo Dynamic Type | tìm trong CSS; đổi cỡ gốc không đổi tiêu đề Hôm nay | Trung bình |
| I7 | Web mở trên điện thoại Android vẫn nhận `data-platform="ios"` | `Device.tsx` (mặc định `iphone`); đo với UA Android | Nhỏ |
| I8 | Android thiếu biểu tượng đơn sắc; `StatusBar.overlaysWebView/backgroundColor` không còn tác dụng với targetSdk 36 trên Android 15+ ([README plugin](https://unpkg.com/@capacitor/status-bar@8.0.2/README.md), [SystemBars](https://capacitorjs.com/docs/apis/system-bars)); máy thử Android 13 **không lộ được lỗi này** | `ic_launcher.xml`, `capacitor.config.ts` | Trung bình |

### 3.2 Yêu cầu cửa hàng (đọc 25/12)
- Apple: từ 28/4/2026 mọi bản nộp phải dựng bằng Xcode 26 / SDK iOS 26 ([Upcoming requirements](https://developer.apple.com/news/upcoming-requirements/)). Mốc "SDK iOS 27 từ 4/2027" **chưa thấy trên trang Apple** đó, mới có ở nguồn phụ ([ví dụ](https://www.otakit.app/blog/ios-27-sdk-requirement-april-2027)): đọc lại trước khi lên lịch.
- Guideline [4.2](https://developer.apple.com/app-store/review/guidelines/): app phải hơn một trang web đóng gói. MCY là web + video YouTube nên **rủi ro bị từ chối là thật**; G3 để giảm.
- Guideline 5.1.1(v) xóa tài khoản trong app: đã có. 4.8: chỉ đăng nhập email nên chưa cần Sign in with Apple; thêm Google thì phải thêm.
- Guideline 1.4.1: tên bài đang mang lời y tế ("giảm đau thần kinh tọa"…) người duyệt Apple sẽ đọc thấy. Owner đã quyết 24/12; nêu một lần vì là cửa hàng mới.
- [TestFlight](https://testflight.apple.com/) cần iOS 16+: **iPhone 7 Plus (15.8) không cài được**. Người thử ngoài cần Beta App Review, tối đa 10.000.
- [Tài khoản cá nhân](https://developer.apple.com/programs/enroll/) hiện **tên pháp lý của cá nhân** làm người bán; tổ chức hiện tên công ty và cần D-U-N-S.
- [Xcode Cloud](https://developer.apple.com/xcode-cloud/): 25 giờ/tháng kèm tài khoản, cấu hình trong Xcode (tức cần Mac).
- Google Play: chuẩn thích ứng màn gập từ 4/2027 và targetSdk 37 từ 8/2027 ([Android Developers](https://developer.android.com/blog/posts/google-play-adaptive-quality-standards)).

## 4. Cố ý không đụng
- Luồng, chữ và lỗi theo màn: đã có đợt 1, đợt 2 và kế hoạch 23/12. Chữ "đã chốt", luật Chút, `content/`.
- Mốc M1 Android và RC2: iOS **không được chặn** đường găng tester.
- Lớp online, AI, trả phí: giữ tắt. Apple Health, widget, Live Activities: để sau M1.

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| `ios/` | biểu tượng, Info.plist, privacy manifest | chưa ai dùng iOS native | dựng trên macOS |
| Cuộn (`src/mobile`) | cuộn gốc trên máy thật, giữ kéo chuột ở khung giả lập | mọi màn, Carousel, bàn phím, sheet | toàn bộ spec runtime + máy thật |
| Phát video | có thể thêm trang trung gian trên tên miền MCY | tiến độ xem, toàn màn hình, header `X-Frame-Options` | thử iPhone trước, rồi mới thiết kế |
| Thông báo nhắc tập | plugin mới, quyền thông báo | Data safety, nhãn riêng tư, `privacy.html` | bản vẽ và chữ Owner duyệt |
| CI | thêm job macOS | phút CI khi repo chuyển private | đo sau lần chạy đầu |

Đã xét: CORS Edge đã cho `capacitor://localhost` ở góp ý, mở link mời và đo lường; đường về đăng nhập `motchutyoga://` đã khai (chưa thử trên iPhone).

## 6. Bảo mật
- Chứng chỉ ký, khóa App Store Connect API: Owner tự tạo và tự nhập vào kho bí mật CI; không vào chat, mã hay tệp. Repo đang công khai: job ký không chạy cho PR từ fork.
- Trang trung gian video (Owner đồng ý làm 26/12: "Làm trang trung gian"), `public/player.html` + `player.js`: chỉ nhận mã video đúng định dạng, chỉ nhúng `youtube-nocookie`, chỉ app iOS được đóng khung (CSP `frame-ancestors capacitor://localhost`), mở thẳng thì trang trống, chỉ chuyển tin giữa app và khung YouTube. Mã video nằm sau dấu `#` nên không vào nhật ký máy chủ; máy chủ web chỉ thấy có một iPhone tải trang khi người dùng bấm Phát. Chỉ app iOS đi đường này; web và Android nhúng thẳng như cũ. Không đổi gì người dùng thấy, nên không cần bản vẽ. Trang lên mạng khi nhánh gộp vào `main`.
- Plugin mới chỉ lấy từ `@capacitor/*` chính thức; chạy `npm audit`.

## 7. Hoàn tác
- Mỗi giai đoạn một PR, gỡ bằng revert. TestFlight: đẩy bản build cao hơn. Cuộn gốc bật theo cờ nền tảng, tắt là về như cũ.

## 8. Các bước
| Bước | Nội dung | Ai làm (agent/mca) | Cỡ |
|---|---|---|---|
| G0 (ngay, không cần Mac) | I1, I4, I5: biểu tượng và màn khởi động iOS, Info.plist (`vi`, `arm64`, quyền lưu ảnh, chỉ iPhone, giao diện Sáng), privacy manifest, `cap sync`; biểu tượng đơn sắc Android | agent mã + rà độc lập | M |
| G1 (cổng dừng, tuần đầu 1/2027) | Dựng trên macOS, cài lên iPhone thật: **video (I2)**, đăng nhập, vuốt lùi, cuộn (I3), bàn phím, xoay ngang khi xem video. Hỏng video thì thiết kế trang trung gian trước khi làm tiếp | agent + Owner | M |
| G2 (giữa 1/2027) | Cuộn gốc (cần Owner cho đụng runtime), chữ hệ thống iOS, sửa I7, SystemBars và thử giả lập Android 15/16, cỡ chữ 130%, rung nhẹ | agent mã, agent kiểm thử | L |
| G3 (cuối 1 – 2/2027) | Nhắc tập do người dùng đặt (kéo từ M2 lên), mở được nhật ký và bài đọc khi mất mạng; vẽ và duyệt trước | agent thiết kế → mã | M |
| G4 (2 – 3/2027) | TestFlight nội bộ (sau G1) → ngoài; ảnh chụp, mô tả, nhãn riêng tư, phân loại tuổi, tài khoản người duyệt; nộp App Store | agent nội dung + Owner | M |
| Sau M1 | Màn gập và máy tính bảng (hạn 4/2027), chế độ tối, targetSdk 37 (hạn 8/2027), widget | | L |

**Dựng iOS khi chỉ có Windows:** khuyến nghị có **một máy Mac** (Mac mini hoặc Mac thuê): gỡ lỗi giao diện trên iPhone bằng Safari Web Inspector và máy giả lập cần macOS. Không có Mac thì dựng và đẩy TestFlight bằng job macOS trên GitHub Actions, gỡ lỗi chậm hơn nhiều; phiên bản Xcode có trên máy chạy của GitHub **chưa kiểm**.

## 9. Cách thử
1. Khi Apple duyệt xong: vào App Store Connect, tạo app với mã `com.magicpendigital.motchutyoga`.
2. Sau G1: cài TestFlight trên iPhone iOS 16+, phát chuỗi "Cổ và vai", đăng nhập, vuốt lùi.
3. Sau G2: vuốt Khám phá trên Air1 Ultra và iPhone; đặt cỡ chữ lớn rồi mở bốn màn chính.

## 10. Lệnh kiểm
- `npm run check:quick`
- `npm run check:ios15`, `npm run test:unit`, `npm run test:runtime`; dựng iOS trên macOS; thử máy thật ghi PASS/FAIL/CHƯA CHẠY.

## 11. Rủi ro còn lại
- Mức cao: video iOS (I2) **đã xác nhận hỏng** khi nhúng thẳng (giả lập, 26/12); trang trung gian mới qua được bước kiểm địa chỉ, chưa thấy video chạy. Nếu trên máy thật vẫn hỏng phải đổi cách phát video.
- Mức cao: Apple có thể từ chối theo 4.2 dù đã thêm G3.
- Không có bằng chứng iOS 15.0; iPhone 15.8 chỉ thử được bản web hoặc bản cài trực tiếp từ Mac.
- Làm song song có thể kéo sức khỏi RC2 và Closed testing; khi đụng nhau, Android đi trước.
- Ước lượng S/M/L và mốc tuần là của agent, chưa đối chiếu giờ thực tế.

## 12. Cần duyệt
1. iOS vào lộ trình **song song, không chặn M1 Android** (đề xuất: có; là ngoại lệ đóng băng cho G3).
2. Tài khoản Apple đăng ký **cá nhân hay tổ chức**? (đề xuất: tổ chức nếu muốn hiện "Magicpen Digital"; nếu đã đăng ký cá nhân, hỏi Apple Developer Support cách chuyển trước khi tạo app).
3. Mac: mua/thuê hay dựng bằng CI? Có iPhone iOS 16+ để thử không?
4. Cho phép sửa runtime bảo vệ để cuộn gốc **sau khi** máy thật cho thấy cần (đề xuất: có).
5. Bản 1.0 iOS chỉ cho iPhone (đề xuất: có).
6. Đẩy nhánh, gộp `main`, TestFlight, nộp App Store: mỗi việc cần lệnh riêng.

## Progress
- [x] G0 sửa dự án iOS và biểu tượng (chỉ kiểm tệp; **chưa dựng trên macOS**)
- [ ] G1 cổng dừng, **còn chặn một phần**. Không có iPhone iOS 16+ nên dùng giả lập trên CI (`ios-simulator.yml`). 26/12: app dựng, mở, biểu tượng đúng; **I2 xác nhận** (nhúng thẳng: lỗi 153). Đã làm `player.html` và cho app iOS phát qua đó; trên giả lập (`56aad73`): CSP `frame-ancestors capacitor://localhost` được WebKit chấp nhận, trang trả lời, `YT.Player` nhận sự kiện và đổi bài, hết lỗi 153. **Chưa thấy video chạy** (màn chống bot của YouTube trên máy CI): cần iPhone thật. Đăng nhập bằng liên kết, vuốt lùi, cuộn: CHƯA CHẠY. 30/12: đã có người iPhone iOS 16+ nhận thử, chưa thử; [phiếu G1/G4](2026-12-30-ios-g1-g4.md)
- [ ] G2 thích ứng nền tảng. Xong: hết lòi nội dung dưới thanh tab, nền màn khởi động Android 12+, rung nhẹ, thanh giờ không đè trên giả lập Android 17, cỡ chữ 130% ổn ở sáu màn. **Đã code 28/12, gộp qua PR #43 ([phiếu](../done/2026-12-28-g2-g3-code.md)):** iOS dùng chữ hệ thống (tiêu đề serif giữ nguyên); iOS theo cỡ chữ máy, trần 130% trên cả iOS và Android (`@capacitor/text-zoom`). Còn lại: cuộn gốc (chỉ làm khi máy thật cho thấy cần, mục 12.4); I7 nằm trong runtime bảo vệ (cần Owner cho phép riêng); giả lập Android 15/16 CHƯA CHẠY (máy này chỉ có ảnh Android 17)
- [x] G3 giá trị app cài (phần mã; iPhone và Android thật CHƯA CHẠY): **[bản vẽ](../../docs/design/2026-12-25-g2-g3-de-xuat.html) Owner duyệt 28/12/2026, đã code 28/12, gộp qua PR #43** ([phiếu](../done/2026-12-28-g2-g3-code.md)): nhắc tập do người dùng đặt (mặc định tắt, xin quyền chỉ sau khi bấm Bật, `@capacitor/local-notifications`), đọc khi mất mạng (5 bài mở gần nhất, chỉ chữ, bài bị tắt thì xóa khi có mạng). Data safety, nhãn riêng tư đã đối chiếu, `check:ios15` PASS. Owner duyệt hai dòng ở hàng "Nhắc tập" 29/12. Nhật ký khi mất mạng (kiểm 29/12): ghi nhận của khách và nhật ký trên máy mở được, có kiểm thử; ghi nhận đã đồng bộ của người đăng nhập **không** được giữ trên máy (dữ liệu sức khỏe, ngoài bản vẽ đã duyệt: cần Owner quyết nếu muốn)
- [ ] G4 TestFlight và App Store: có [quy trình](../../.github/workflows/ios-testflight.yml), [hướng dẫn và nháp mô tả](../../docs/release/IOS_TESTFLIGHT.vi.md); chờ Apple duyệt (30/12: chưa), bí mật do Owner nhập, người thử; chưa chạy. 30/12: diễn tập đóng gói trên CI và nháp chữ ở [phiếu G1/G4](2026-12-30-ios-g1-g4.md)
