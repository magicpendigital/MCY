# RC1 Android — phạm vi và danh sách thử tay của Owner (P0-4)

Lập 17/12/2026 theo [kế hoạch tổng thể](../../plans/active/2026-12-17-master-roadmap-to-launch.md), gói P0-4. **Bản nháp chờ Owner duyệt.** Chưa dựng, chưa tải lên, chưa cài gì.

**Cập nhật 19/12/2026 (NHÁP, gói B15):** các dòng có nhãn **[19/12]** là sự thật mới theo mã trong `main` (be91d34), không phải quyết định mới của Owner; mọi chữ khác giữ nguyên. Danh sách thử máy chi tiết hơn: [RC1_DEVICE_TEST_LIST.vi.md](RC1_DEVICE_TEST_LIST.vi.md).

## 1. RC1 là gì

- Bản Android đầu tiên sau 1.0.7 (versionCode 9, commit 98e598a, 15/11), đưa lên **Closed testing** để người thử có bản đủ mới và để kiểm lần đầu các thành phần native mới.
- Dựng từ **bản xuất sạch của đúng một commit HEAD đã xanh** (CI hai lần liên tục, `npm run check:ios15` PASS). Không dựng khi CI còn đỏ.
- Số hiệu đề xuất: `versionCode` **10**, `versionName` **1.0.8** (cao hơn 9; **Owner xác nhận 1.0.8 trong chat 19/12/2026**). Một dòng sổ phát hành mới trong [RELEASE_LEDGER](RELEASE_LEDGER.md) cho cùng commit đó.
- **Không chờ đo lường ẩn danh** (P1-1). Đo lường vào RC2 (versionCode 11). Lý do: đồng hồ 14 ngày của Closed testing là đường găng; mỗi ngày trễ là ngày ra mắt trễ.

## 2. Có gì trong RC1 (từ 856 commit sau 1.0.7, người dùng thấy được)

| Nhóm | Nội dung | Ghi chú |
|---|---|---|
| Lõi học viên | Vào bằng khách ≤ 3 chạm; Hôm nay có gợi ý Chút theo luật (lớp 1: lý do, "Vì sao gợi ý này", chuỗi ngắn 2 clip); chương trình 7 ngày (thẻ ở Hôm nay và Khám phá, trang chương trình, trình phát ngày, lời mời sau ngày 1; tiến độ chỉ lưu trên máy) | Chút lớp 3 (bộ phân tích ý định trên máy) có mã nhưng **không phải điểm bán**; xem mục 5 |
| Tài khoản | Đăng nhập mã email + mật khẩu tùy chọn, đồng bộ theo tài khoản khi người dùng đồng ý | K1 đã Owner xác nhận trên Preview 30/11 |
| Chia sẻ | Thẻ chia sẻ và link rủ bạn | **Lần đầu dùng `@capacitor/share` và `@capacitor/filesystem` trong bản native** (chưa từng dựng) |
| Giảng viên | Trang giảng viên công khai có chứng chỉ (C1–C4) | Chỉ hiện khi dữ liệu staging có |

Không thuộc RC1: đo ẩn danh, nhắc tập cục bộ, MFA, AI, thu phí, lớp có giảng viên.

**[19/12]** Đo lường **đóng bằng hằng số** `MEASURE_OFFER_OPEN = false` (`src/measure/measure.ts`): bản dựng RC1 không hiện bảng đồng ý đo lường và không gửi sự kiện. AI **gỡ khỏi client** bằng `AI_CLIENT_ENABLED = false` (`src/app/aiClientGate.ts`): không gọi `mcy-ai-assistant`, không ô "Viết cho Chút", không lời mời AI. MFA nhân sự **không** có trong RC1 (chưa làm). Cả ba mới đọc ở mã nguồn; **chưa kiểm trên APK dựng**.

## 3. Điều kiện trước khi dựng (Claude làm, Owner không cần động tay)

1. P0-1 xong: hai lần chạy liên tiếp của "MCY quality baseline" trên `main` đều `success`, đủ 4 phần.
2. `npm run check:ios15` PASS; `npm run test:sites` sau build PASS.
3. Quét `android/` và `capacitor.config.ts`: hai plugin mới (`share`, `filesystem`) đã nằm trong `capacitor.build.gradle` và `capacitor.settings.gradle`; kiểm quyền Android được thêm (không thêm quyền ngoài ý muốn) và khai báo Play **Data safety** không đổi nghĩa.
4. Gộp nhánh vào `main` cục bộ; đẩy `main` cần yêu cầu riêng của Owner.

## 4. Việc cần Owner (đúng lúc, từng bước)

| Khi nào | Việc | Thời gian |
|---|---|---|
| Khi tôi báo "RC1 đã dựng xong" | Nói "tải lên Closed testing"; tự nhập mật khẩu khóa upload khi `play-release.ps1` hỏi; đăng nhập đúng hồ sơ Chrome có tài khoản Tuyên Trịnh | ~10 phút |
| Sau khi Play duyệt bản | Cài từ Play trên Air1 Ultra rồi thử tay theo danh sách mục dưới | ~45 phút |
| Cùng ngày | Gửi tôi con số "đã tham gia" hiện tại trong Play Console | 1 phút |

## 5. Danh sách thử tay 45 phút (Owner Day đầu tiên)

Ghi mỗi dòng **Đạt / Lỗi (mô tả) / Không thử**. Mọi thứ chưa thử ghi **CHƯA CHẠY** trong báo cáo.

1. **Cài và mở lần đầu (3 phút):** cài từ Play (không `adb`), mở, không trắng màn, thanh trạng thái đúng.
2. **Khách ≤ 3 chạm (5 phút):** từ màn đầu tới khi video bài đầu phát. Đếm số chạm.
3. **Hôm nay và Chút (5 phút):** thẻ gợi ý có lý do; mở "Vì sao gợi ý này"; chọn một vùng; làm bài ngắn; màn kết có câu phản hồi trung thực (tốt hơn / như cũ / tệ hơn / chưa rõ / bỏ qua).
4. **Chương trình 7 ngày (8 phút):** bắt đầu ngày 1, xem hết một clip, đóng app, mở lại: tiến độ còn; lời mời sau ngày 1 hiện đúng một lần.
5. **Chia sẻ và Lưu ảnh (8 phút, lần đầu native):** bấm chia sẻ thẻ và link rủ bạn; thử cả nút ghi ảnh (**[19/12]** tên trong app là **"Tải ảnh"**; trên Android 12 trở xuống việc ghi vào Documents có thể bị từ chối; app phải báo "chưa hỗ trợ" nhẹ nhàng, không lỗi); bảng chia sẻ của Android mở; gửi thử cho chính bạn; ảnh/thẻ không méo; hủy bảng chia sẻ không làm app lỗi.
6. **Tài khoản (8 phút):** đăng ký bằng mã email; đặt mật khẩu tùy chọn; đăng xuất; đăng nhập lại bằng mật khẩu; bật đồng bộ và thấy dữ liệu sau khi đăng nhập trên thiết bị thứ hai (nếu có).
7. **Mạng yếu (3 phút):** bật chế độ máy bay, mở app, vào Hôm nay: không treo, thông báo lỗi tiếng Việt dễ hiểu.
8. **Nút Back và xoay (2 phút):** Back từ màn sâu về đúng chỗ, Back ở màn gốc thoát app; xoay ngang không vỡ bố cục.

## 5b. Bằng chứng chạy thử (17/12/2026, commit 3dcc599, sub-agent `release-builder`)

- `npm run check:ios15` **PASS**; `npm run test:sites` **PASS** 4/4; dựng APK debug `versionCode 10 / 1.0.8-mcydebug` bằng `android:parallel:build` **PASS** (Gradle 6 phút 51 giây); hai plugin `share` 8.0.3 và `filesystem` 8.1.6 có trong APK. Tệp thử này gắn khóa debug, **không dùng cho Play**, chưa cài lên máy nào.
- Quyền Android: manifest nguồn **không đổi** từ 98e598a; hai plugin mới không khai báo quyền hay thành phần. Bản dựng chỉ có `INTERNET`. Chưa dựng 98e598a để so manifest gộp đầy đủ. Khai báo Data safety không cần đổi vì hai plugin này.
- **[19/12]** Mục dưới đã cũ về nguyên nhân: từ B12 ô Chút lớp 3 bị tắt cứng bằng `AI_CLIENT_ENABLED = false`, nên **không bao giờ hiện** trong RC1, kể cả khi đã đăng nhập và đồng ý AI.
- Chút lớp 3 theo mã (bản 17/12): chỉ hiện ô nhập khi đã đăng nhập **và** đã đồng ý AI **và** máy chủ trả `available`; máy chủ trả 404/`disabled` khi công tắc AI tắt. Mặc định (khách, hoặc chưa đồng ý AI) không bao giờ thấy ô. Trạng thái công tắc AI trên staging lúc này: **CHƯA CHẠY** (không gọi live).
- Điểm cần thử tay: `saveImage` ghi vào `Documents`; trên Android 12 trở xuống cần quyền ghi bộ nhớ không khai báo nên sẽ bị từ chối rồi báo "chưa hỗ trợ" (mã bắt lỗi). Chưa biết phiên bản Android của Air1 Ultra.
- Không commit tệp `android/capacitor.settings.gradle` nếu dựng native từ worktree có junction `node_modules` (`cap sync` ghi lại đường dẫn).

## 6. Cổng và rủi ro

- Ghi PASS/FAIL cho: CI, `check:ios15`, `test:sites`, dựng AAB/APK, **cài từ Play** (Owner), thử tay mục 5. Máy iPhone iOS 15 thật vẫn **CHƯA CHẠY** (chỉ có báo cáo tay của Owner trên iPhone 7 Plus iOS 15.8).
- Rủi ro chính: (a) chia sẻ native lỗi trên máy thật → sửa nhanh thành RC1b (versionCode 11, đo lường dời sang 12); (b) Play từ chối hoặc chậm duyệt bản → không ảnh hưởng người đã cài bản cũ; (c) Closed testing chưa đủ 12 người nên bản RC1 chỉ có ích khi tuyển người đi cùng (P0-3).
- Hoàn tác: bản Play không gỡ được; sửa bằng bản vá có `versionCode` cao hơn, backend giữ tương thích ngược.

## 7. Cần Owner quyết

Mặc định theo đề xuất; chỉ cần trả lời nếu muốn khác: (1) `versionName` 1.0.8; (2) RC1 không chờ đo lường; (3) Chút lớp 3 giữ **tắt** trong RC1 (tôi sẽ xác nhận bằng mã và test trước khi dựng, và báo lại nếu thấy nó đang bật).
