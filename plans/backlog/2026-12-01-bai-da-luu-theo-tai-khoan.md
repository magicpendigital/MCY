# Bài đã lưu: khách lưu trên máy, đăng nhập lưu theo tài khoản (phân tích 1/12)

Owner thử 1/12 trên Preview (`ed3152c`): bấm Bật ở trình duyệt thường, sang trình duyệt ẩn danh đăng nhập lại. Ở Hành trình và Khám phá không thấy bài đã lưu, Khám phá chỉ có bài lưu trên máy đó. Owner đề xuất: bài lưu trên máy chỉ dành cho người chưa đăng nhập; đã đăng nhập thì mặc định lưu theo tài khoản. **Owner 1/12 (trong chat): "Duyệt theo đề xuất" cho Q1–Q6 ở mục 4.** Owner 1/12 duyệt bảng R2c (bỏ nhãn nháp; đủ 60 bài thì báo và gợi ý bài có thể bỏ). Làm mã theo [kế hoạch](../active/2026-12-01-bai-da-luu-tai-khoan.md).

## 1. Chẩn đoán (chỉ đọc staging, chỉ số đếm và giờ UTC, không lấy danh tính)

| Giờ (UTC) | Việc | Tài khoản |
|---|---|---|
| 01:54:50 | Bật "Lưu vào tài khoản" | A (trình duyệt thường, phiên cũ được làm mới) |
| 01:55:30–36 | Lưu 3 bài, lên tài khoản ngay | A |
| 01:56:21 | Đăng nhập bằng mật khẩu | B (ẩn danh) |
| 01:56:34–01:57:02 | Lưu 4 bài trên máy (chưa bật) | B |
| 01:57:14–15 | Bật, 4 bài lên tài khoản | B |
| 02:02:36 | Đăng nhập trang nhân sự bằng liên kết email | B |

- A và B là **hai tài khoản khác email** (đã so sánh, không đọc địa chỉ). Mọi lần gọi `learner-practice` trả 200. Máy chủ hiện có 7 bài: 3 của A, 4 của B.
- Kết luận: phần đồng bộ chạy đúng thiết kế. Tài khoản B không thấy bài của tài khoản A. Đây không phải lỗi đồng bộ, nhưng giao diện không cho người dùng thấy mình đang ở tài khoản nào, nên trông như lỗi.

## 2. Các chỗ hổng thật của luồng hiện tại

- **G1 (cao):** Khám phá luôn ghi "Của bạn trên máy này" và "Chỉ lưu trên thiết bị này, không gửi đi", kể cả khi đã bật lưu vào tài khoản. Câu này sai khi đã bật, và làm người dùng tin rằng chỉ có bài trên máy.
- **G2 (cao):** Không chỗ nào nói đang lưu vào tài khoản nào. Nhầm tài khoản (như lần thử này) không thể tự phát hiện.
- **G3 (trung bình):** Hành trình không có danh sách bài đã lưu, chỉ có thẻ R2b. Owner kỳ vọng thấy bài ở đó, nhưng bảng R2/R2b chưa vẽ chỗ này.
- **G4 (trung bình):** Có hai kho và ba trạng thái (chưa chọn, bật, tắt). Bài lưu khi đã đăng nhập nhưng chưa bấm Bật chỉ nằm trên máy. Luật "danh sách trên máy thuộc tài khoản bật đầu tiên" khó giải thích. Trên máy dùng chung, bài của tài khoản vẫn còn sau khi đăng xuất.
- **G5 (thấp):** Bài chỉ được kéo về khi mở Hôm nay, Hành trình, màn kết thúc hoặc Cá nhân. Nếu mở thẳng Khám phá ngay sau đăng nhập, danh sách chưa cập nhật.
- **G6 (thấp):** Khám phá chỉ hiện 5 bài đã lưu và không có trang "xem tất cả".

## 3. Đánh giá đề xuất của Owner

**Nên làm.** Mô hình "khách: trên máy; đăng nhập: theo tài khoản" giống các app phổ biến (YouTube, Spotify), nên người dùng hiểu ngay.

- Bỏ được bước Bật/Tắt cho bài đã lưu, bỏ luật "chủ danh sách trên máy", bỏ trạng thái "chưa chọn". Khi đã đăng nhập, mọi máy luôn thấy cùng một danh sách.
- Bài đã lưu là tên bài video công khai, không phải dữ liệu sức khỏe, nên không cần đồng ý riêng. Vẫn cần ghi rõ trong `privacy.html`; bản 0.5 nói đây là lựa chọn, nên phải đổi sang bản 0.6.
- **Nhật ký buổi và cảm nhận vẫn giữ sau đồng ý sức khỏe 0.2 (X3),** không gộp vào mặc định. Đây là dữ liệu sức khỏe; Owner đã quyết điều này ở X3 và R3.

## 4. Câu Owner đã quyết (1/12: theo cột Đề xuất)

| # | Câu hỏi | Đề xuất |
|---|---|---|
| Q1 | Khách đã lưu bài trên máy rồi đăng nhập | **Tự gộp một lần** vào tài khoản, báo "Đã thêm n bài lưu trên máy này vào tài khoản". Lựa chọn khác: hỏi một lần, hoặc bỏ qua. |
| Q2 | Khi đăng xuất | Danh sách của tài khoản rời khỏi máy; máy trở về danh sách khách (trống, vì đã gộp ở Q1). Máy dùng chung không lộ bài của người khác. |
| Q3 | Thẻ R2b "Lưu vào tài khoản" và dòng ở Cá nhân | Bỏ phần bài đã lưu. Nhật ký buổi do lời mời X3 lo (theo đồng ý sức khỏe). Giữ "Xóa dữ liệu đã lưu" trong Cá nhân › Riêng tư. |
| Q4 | Chữ ở Khám phá | Đã đăng nhập: "Bài đã lưu · trong tài khoản {email che bớt}". Khách: "Bài đã lưu trên máy này · Tạo tài khoản để giữ khi đổi máy". |
| Q5 | Hành trình | Thêm một dòng "Bài đã lưu (n)" mở danh sách đầy đủ (sửa cả G3 và G6). |
| Q6 | Người đã bấm Tắt trong R3 (staging chỉ có 2 tài khoản thử) | Chuyển sang mặc định lưu theo tài khoản; không cần hỏi lại vì chưa phát hành. |

## 5. Ảnh hưởng kỹ thuật (ước lượng, R3)

- **Máy chủ:** dùng lại bảng `private.saved_lessons` và các RPC. Cần một migration mới để `mcy_saved_lessons_put` không còn đòi lựa chọn bật. Bảng lựa chọn chỉ còn dùng cho nhật ký, hoặc bỏ. Edge `learner-practice` có thể giữ nguyên.
- **App:** `savedUploadAllowed` đổi thành "đã đăng nhập". Bộ nhớ bài trên máy tách khóa khách và khóa theo tài khoản; đăng xuất không còn để lại danh sách tài khoản. Kéo bài về chạy ngay sau khi đăng nhập ở cấp app, không phụ thuộc màn đang mở (sửa G5). Bỏ `deviceListOwner` cho bài đã lưu.
- **Chữ và đồng ý:** sửa chữ Khám phá, dòng Hành trình, thẻ R2b; `privacy.html` 0.6; đổi `ACCOUNT_SYNC_COPY_VERSION`.
- **Kiểm:** viết lại `tests/account-sync.test.mjs` cho luồng gộp và đăng xuất; tập dượt PGlite; Playwright cho Khám phá và Hành trình; `check:ios15`. Thử thật hai trình duyệt cùng một tài khoản là CHƯA CHẠY cho tới khi Owner thử.

## 6. Cổng thiết kế

Bảng [R2c](https://claude.ai/artifact/Uxw44YQsBvUdCFffPfPcHg#artboard-R2c-Bai-da-luu-tai-khoan) (Khám phá khách và đã đăng nhập, Hành trình có dòng bài đã lưu, danh sách đầy đủ, thông báo gộp, sau đăng xuất, mất mạng, Cá nhân) và rà soát [R2c-Danh-gia](https://claude.ai/artifact/Uxw44YQsBvUdCFffPfPcHg#artboard-R2c-Danh-gia) nằm dưới R2b ở trang Tái cấu trúc 1.0. Owner duyệt bảng 1/12.
