# Hồ sơ Google Play cho bản Production 1.0 — bản nháp (P1-7)

Lập 18/12/2026 theo gói P1-7 của [kế hoạch tổng thể](../../plans/active/2026-12-17-master-roadmap-to-launch.md) (mục 13.3 việc 6). **Bản nháp chờ Owner duyệt.** Mở rộng, không thay thế [PLAY_CONSOLE_DRAFTS.vi.md](PLAY_CONSOLE_DRAFTS.vi.md) (nhật ký Console tới 27/10 và bản nháp Data safety đầu tiên); hai tệp trỏ về nhau.

**Giới hạn của tài liệu này.** Người soạn **không truy cập Play Console**; trạng thái Console lấy từ nhật ký 25–27/10 (đã cũ ~7 tuần) và phải đọc lại. Mọi quy định, giới hạn, tên mục của Play mà repo không có nguồn đều ghi **[đối chiếu Console/Trợ giúp Play]**: đó là hiểu biết chung, không phải số liệu đã kiểm. Không có tuyên bố "đã duyệt" nào ở đây là của Owner. Không đụng `privacy.html`, `terms.html`, `delete-account.html` (chỉ đọc, và ghi chỗ cần sửa ở mục 1.5).

**Cập nhật 19/12/2026 (NHÁP, gói B15).** Chỉ **thêm** mục 7 ở cuối và dòng này; không sửa chữ "đã chốt" nào, không sửa văn bản nháp cũ ở mục 2. Mục 7 điền các chỗ trống có thể điền từ mã trong `main` (be91d34): trạng thái RC1 sau khi đo lường và AI bị đóng bằng hằng số, ghi chú phát hành RC1 đúng nhãn nút "Tải ảnh", bảng khai AI/đo lường/quyền cho RC1, và đường dẫn tới bản nháp Data safety và danh sách thử máy. **Không có nội dung nào là bản duyệt của Owner.** Việc chỉ Owner làm (Console, chữ pháp lý) vẫn ở mục 1.

**Cập nhật 20/12/2026 (NHÁP):** thêm mục 8 (quyết định của Owner "theo đề xuất" cho Q1–Q12; Q3 và Q10 còn MỞ vì cần dữ kiện của Owner) và trạng thái ở 5.2 và bảng Console; chưa nhập gì vào Console.

**Phạm vi 1.0 (AGENTS.md):** khách dùng ngay, tài khoản email tùy chọn có đồng bộ khi đồng ý, chương trình "7 ngày làm quen", Chút gợi ý theo luật, đo lường ẩn danh có đồng ý (P1-1, vào RC2), chỉ tiếng Việt, **không AI, không thanh toán, không quảng cáo**.

## 0. Phát hiện quan trọng khi soạn (cần Owner biết trước)

1. **Phản hồi trong ứng dụng chưa được khai ở đâu cả.** Mã đã có (Cá nhân → Góp ý, `src/feedback/`, Edge `mcy-feedback`): người dùng, **kể cả khách không đăng nhập**, gửi văn bản tự do tối đa 1.000 ký tự, tùy chọn kèm phiên bản app, tên màn, ngôn ngữ; giữ 12 tháng (`feedbackContract.ts`). Nó nằm trong `main` nên theo mã sẽ có trong RC1 (hiện trên bản Android vì chỉ cần cấu hình backend; chưa kiểm trên APK dựng). **`privacy.html` 0.7 (3/12) không nhắc**, Data safety trên Console (27/10) không có, [RC1_SCOPE](RC1_SCOPE.vi.md) cũng không liệt kê. Cần: thêm vào `privacy.html` 0.8 (cùng đợt đo lường) và khai Data safety trước khi nộp Production; nên xử lý trước khi mời đông tester.
2. **Data safety trên Console thiếu so với mã.** Console (27/10) chỉ có: tên, email, ID người dùng, thông tin sức khỏe tự báo. Mã nay thêm: nhật ký buổi tập và câu trả lời sau buổi (đồng bộ khi đồng ý), bài đã lưu (đồng bộ theo tài khoản), nhật ký đồng ý, góp ý, và đo lường ẩn danh sắp có. Xem bảng 1.3.
3. **Ảnh chụp màn hình đã tạo ở `.vercel/play-assets/` (25/10) đã cũ.** Có cả "shot-3-energy" (bước năng lượng đã bỏ 24/11), màn chào đã đổi, và chưa có Hôm nay có Gợi ý, chương trình 7 ngày, chia sẻ. Phải chụp lại toàn bộ (mục 3). Biểu tượng 512 và ảnh đồ họa 1024×500 còn dùng được, nhưng ảnh đồ họa dùng ảnh người do AI tạo (xem câu hỏi Owner Q4).
4. **Tài khoản cho người duyệt trỏ vào `mcy-staging`.** Nếu chọn B1 (giữ project hiện tại làm production) thì tài khoản thử còn nguyên; nếu B2 thì phải tạo lại ở project mới và sửa lại Console. Hạn quyết B1/B2: 31/12.
5. **Hạng mục "Sức khỏe" đã khai gồm "giảm căng thẳng"** (nhật ký 25/10). Đây là phân loại của biểu mẫu, không phải lời hứa, nhưng trái giọng "không hứa kết quả" của sản phẩm nếu hiển thị như lời quảng cáo. Xem Q5.
6. **Nút "Gửi ứng dụng đi xem xét" bị khóa tới 27/10**, nhiều khả năng do chưa có bản phát hành Closed/Production. Closed testing đã mở 10/12 nên cần đọc lại: có thể nay đã gửi duyệt được các mục Nội dung ứng dụng. **[đối chiếu Console]**

## 1. Bản kiểm "đã có / còn thiếu"

Ký hiệu trạng thái: ✅ có và còn đúng theo mã · 🟡 có nhưng phải sửa/đọc lại · ⬜ chưa có · ❓ không xác minh được từ repo. "Ai": **O** = Owner (chỉ Owner thao tác Console), **C** = Claude soạn chữ/ảnh, **O+C** = Claude soạn, Owner nhập.

### 1.1 Trang cửa hàng (Store listing)

| Mục | Yêu cầu (đối chiếu Console) | Hiện có | TT | Ai | Việc còn lại |
|---|---|---|---|---|---|
| Tên ứng dụng | ≤ 30 ký tự | "Một chút yoga" (13 ký tự), cũng là `appName` trong `capacitor.config.ts` | ✅ | O | Không thêm khẩu hiệu vào tên (quy tắc thương hiệu) |
| Mô tả ngắn | ≤ 80 ký tự | Bản 25/10 (65 ký tự) | 🟡 | C → O | Dán bản D ở mục 2.1 (76 ký tự) |
| Mô tả đầy đủ | ≤ 4.000 ký tự | Bản 25/10, thiếu chương trình 7 ngày, Gợi ý, chia sẻ | 🟡 | C → O | Dùng bản mục 2.2 |
| Biểu tượng | PNG 512×512 | `.vercel/play-assets/icon-512.png` (không commit); nguồn `brand/assets/app-icon-*.svg` | 🟡 | O | Xác nhận còn là Khoảng mở; không chữ, không khẩu hiệu |
| Ảnh đồ họa (feature graphic) | 1024×500, JPG hoặc PNG 24-bit không alpha | `feature-graphic-1024x500.png` (nền xanh rừng, mark, tên, khẩu hiệu, ảnh người do AI tạo) | 🟡 | O | Quyết Q4; không thêm giá, "mới", xếp hạng |
| Ảnh chụp điện thoại | 2–8 ảnh, JPG/PNG 24-bit; mỗi cạnh 320–3.840 px, cạnh dài không quá 2× cạnh ngắn; nên 1080×1920 | 6 ảnh 1080×1920 cũ | ⬜ (cũ) | O+C | Chụp lại 8 cảnh, mục 3 |
| Ảnh máy tính bảng 7"/10" | Tùy chọn, nên có nếu app hiện trên máy tính bảng | Chưa có | ⬜ | O | Quyết Q8; không chặn nộp (Q8 đã quyết 20/12: không làm cho 1.0) |
| Video quảng bá | Tùy chọn, liên kết YouTube | Không | — | — | Bỏ qua ở 1.0 (tránh quảng cáo tuyên bố) |
| Danh mục / thẻ | Sức khỏe và thể dục (đã chọn 25/10) | ✅ theo nhật ký | ❓ | O | Đọc lại; thẻ (tags) chọn từ danh sách của Console |
| Liên hệ công khai | Email bắt buộc; website, điện thoại tùy chọn | magicpendigital@gmail.com + website (25/10) | ❓ | O | Đọc lại; địa chỉ nhà phát triển cá nhân có thể hiển thị công khai **[đối chiếu Console]** (Q9) (Q9 đã quyết 20/12: giữ email công khai sẵn có, chỉ Việt Nam) |
| Ngôn ngữ | vi-VN mặc định; chỉ tiếng Việt ở 1.0 | vi | ✅ | O | Không thêm bản tiếng Anh (bản xem trước nội bộ chưa đủ) |
| Quốc gia/khu vực | Chọn nước phát hành | Chưa ghi | ⬜ | O | Q9: chỉ Việt Nam hay rộng hơn (ảnh hưởng khai báo trader EU, **[đối chiếu Console]**) (Q9 đã quyết 20/12: chỉ Việt Nam) |

### 1.2 Nội dung ứng dụng (App content)

| Mục | Trả lời đề xuất (bám mã và quyết định đã chốt) | Trạng thái Console | TT | Ai | Việc còn lại |
|---|---|---|---|---|---|
| Chính sách quyền riêng tư (URL) | `https://motchutyoga.magicpendigital.com/privacy.html` | Đã nhập 25/10 | 🟡 | O | Cập nhật `privacy.html` 0.8 trước (mục 1.5); URL phải mở được không đăng nhập, miền Production đúng |
| Quyền truy cập ứng dụng | "Có, một số chức năng bị hạn chế"; cung cấp tài khoản mật khẩu + hướng dẫn tiếng Anh (mục 2.5, [REVIEWER_ACCOUNT](REVIEWER_ACCOUNT.vi.md)); nêu rõ chế độ khách dùng được toàn bộ vòng học | Đã nhập 27/10 | 🟡 | O | Kiểm tài khoản còn đăng nhập được trên backend Production; đổi mật khẩu sau mỗi đợt xét |
| Quảng cáo | Không có quảng cáo | Đã khai 25/10 | ✅ | O | Không đổi |
| Phân loại nội dung (IARC) | Mọi loại ứng dụng khác; có video YouTube nhúng; không bạo lực/tình dục/ngôn ngữ/chất kích thích/mua hàng/chia sẻ vị trí/tương tác giữa người dùng | Đã khai 25/10 → "Mọi độ tuổi" | 🟡 | O | Làm lại hoặc rà từng câu theo bản mới: có **chia sẻ thẻ/link ra ngoài app** và **gửi góp ý cho nhà phát triển** (không phải tương tác giữa người dùng; xác nhận khi điền) |
| Đối tượng mục tiêu | 16–17 và 18+; không dành cho trẻ em; không Play Families | Đã khai 25/10 | ✅ | O | Khớp `privacy.html` mục 8 (dưới 16 không dùng) |
| Khai báo ứng dụng sức khỏe | Hoạt động/thể dục (và giảm căng thẳng theo 25/10); **không** chẩn đoán/điều trị, không thiết bị y tế, không Health Connect, không nghiên cứu trên người | Đã khai 25/10 | 🟡 | O | Q5; đọc lại biểu mẫu hiện hành **[đối chiếu Console]** (Q5 đã quyết 20/12: chỉ "hoạt động/thể dục", bỏ "giảm căng thẳng") |
| Tính năng tài chính | Không có | Đã khai | ✅ | O | Giữ: thanh toán ngoài phạm vi 1.0 |
| Ứng dụng của chính phủ | Không | Đã khai | ✅ | O | — |
| Thành phần do AI tạo | Nhãn "do AI tạo" đã gắn cho một số ảnh (ảnh đầu trang, chào, sơ đồ cơ thể); app **không có chức năng AI** | Đã gắn nhãn sau xác nhận Owner | 🟡 | O | Khai đúng: ảnh minh họa do AI tạo có nhãn "HÌNH AI" trong bài đọc; không có tính năng AI cho người dùng ở 1.0. Biểu mẫu AI của Play hỏi về tính năng tạo nội dung; cách trả lời **[đối chiếu Console]** |
| Khai báo ID quảng cáo | Không dùng (manifest chỉ `INTERNET`, không SDK quảng cáo) | ❓ | ❓ | O | Đọc lại; nếu app đã khai thì giữ "Không" |
| Quyền nhạy cảm (ảnh/video, vị trí, danh bạ, SMS, nền tảng) | Không áp dụng: quyền Android duy nhất là `INTERNET` | — | ✅ theo mã | — | Kiểm lại manifest gộp của AAB Production (RC1_SCOPE 5b chỉ kiểm bản debug) |
| Xóa tài khoản | URL `https://motchutyoga.magicpendigital.com/delete-account.html`; trong app: Cá nhân → Bảo mật tài khoản → Xóa tài khoản | Đã khai trong Data safety | ✅ | O | Thử thật trên miền Production (P2-4) |
| Tin tức, COVID, ứng dụng xã hội… | Không áp dụng | — | ✅ | O | Chỉ trả "không" nếu biểu mẫu hỏi |

### 1.3 Data safety — từng dòng (bám mã thực tế)

Cột "Console 27/10" là những gì nhật ký ghi. Danh mục kiểu dữ liệu và định nghĩa "thu thập", "chia sẻ", "tùy chọn/bắt buộc" của Play phải **đối chiếu lại trên Console**. Quy ước của nhật ký: bên xử lý thay mặt (Supabase, Resend, Vercel) không tính là "chia sẻ".

| Kiểu dữ liệu (nhóm Play) | Có trong mã? | Thu thập? | Chia sẻ? | Bắt buộc / tùy chọn | Mục đích | Console 27/10 | Việc còn lại |
|---|---|---|---|---|---|---|---|
| Thông tin cá nhân → Tên | Tên hiển thị không bắt buộc (hồ sơ) | Có (khi có tài khoản) | Không | Tùy chọn | Chức năng ứng dụng, quản lý tài khoản | Đã khai | Giữ |
| → Địa chỉ email | Đăng ký/đăng nhập bằng mã email | Có | Không | Tùy chọn vì tài khoản không bắt buộc; **bắt buộc nếu muốn có tài khoản** (đối chiếu định nghĩa) | Chức năng ứng dụng, quản lý tài khoản | Đã khai | Giữ; nhất quán lựa chọn "bắt buộc/tùy chọn" với dòng Console |
| → Mã định danh người dùng | `auth.users.id` | Có | Không | Như trên | Quản lý tài khoản | Đã khai | Giữ |
| → Giới tính / khác | Chỉ **lựa chọn hình minh họa cơ thể** (nữ/nam/trung tính), là lựa chọn hiển thị, không suy đoán giới tính | Có trong hồ sơ | Không | Tùy chọn | Chức năng ứng dụng | Chưa khai | Q7: không khai là "giới tính" nhưng giữ dòng mô tả trong chính sách (đã có mục 2) (Q7 đã quyết 20/12: không khai giới tính) |
| Sức khỏe và thể dục → Thông tin sức khỏe | Check-in cơ thể: vùng, trạng thái, ghi chú; chỉ đồng bộ khi **đăng nhập và đồng ý riêng** | Có | Không | Tùy chọn | Chức năng ứng dụng | Đã khai | Giữ |
| → Thông tin thể dục | Nhật ký buổi tập: ngày, loại buổi, số bài, số giây, câu trả lời sau buổi (đồng bộ khi đồng ý dữ liệu sức khỏe; giữ 12 tháng) | Có | Không | Tùy chọn | Chức năng ứng dụng | **Chưa khai** | Thêm |
| Tin nhắn → Tin nhắn khác trong ứng dụng | **Góp ý** văn bản tự do ≤ 1.000 ký tự, khách cũng gửi được; giữ 12 tháng; không gửi sang AI hay phân tích | Có | Không | Tùy chọn (người dùng chủ động gửi) | Chức năng ứng dụng (sửa lỗi, hỗ trợ) | **Chưa khai** | Thêm + cập nhật chính sách |
| Hoạt động trong ứng dụng → Tương tác với ứng dụng | (a) bài đã lưu theo tài khoản (mã khóa học, mã bài, lưu/bỏ lưu); (b) lượt mở link rủ bạn (chỉ chủ đề, loại, mã; không biết ai); (c) **sự kiện đo ẩn danh** của P1-1 (mở app, bắt đầu/xong bài, xong ngày chương trình, lưu check-in có/không, bấm chia sẻ) | (a) có; (b),(c) đếm không định danh, cách khai phụ thuộc thiết kế | Không | (a) tùy chọn; (c) tùy chọn theo đồng ý | (a) Chức năng; (b),(c) Phân tích | Chưa khai | Khai (a) ngay; (b) và (c) sau khi bản vẽ P1-1 chốt (xem 1.4) |
| → Hành động khác | Nhật ký đồng ý (mục đích, đồng ý/rút, phiên bản, kênh, thời điểm) | Có | Không | Bắt buộc với tài khoản | Quản lý tài khoản, tuân thủ | Chưa khai | Q7: cân nhắc khai hoặc coi là một phần quản lý tài khoản **[đối chiếu Console]** (Q7 đã quyết 20/12: khai "hành động khác") |
| Thông tin và hiệu suất ứng dụng → Chẩn đoán | Chỉ trong góp ý, khi người dùng bật công tắc "kèm thông tin màn hình": phiên bản app, tên màn, ngôn ngữ. App **không** có SDK báo lỗi/crash | Có, tùy chọn | Không | Tùy chọn | Chức năng ứng dụng | Chưa khai | Khai kèm dòng Góp ý hoặc ghi chú |
| Mã định danh thiết bị hoặc mã khác | Hiện **không** có. Nếu P1-1 dùng mã ngẫu nhiên theo cài đặt để đếm người dùng riêng lẻ thì phải khai | Không (hiện tại) | — | — | — | Không khai | **Quyết định ở bản vẽ P1-1** (đo tổng lượt hay mã ngẫu nhiên theo máy) |
| Vị trí, danh bạ, lịch, âm thanh, tệp, SMS, lịch sử duyệt, tài chính | Không | Không | — | — | — | Không | Giữ |
| Ảnh và video | Khách có thể chọn ảnh để vẽ **thẻ chia sẻ**: chỉ vẽ trên máy, **không tải lên**; chỉ lưu lại trên máy khi bật "Nhớ ảnh này" | Không (không rời máy) | — | — | — | Không | Giữ "không" nhưng xác nhận định nghĩa dữ liệu chỉ xử lý trên máy **[đối chiếu Console]** |
| Ảnh/chứng chỉ giảng viên | Học viên chỉ **xem** (Supabase Storage công khai, tên ngẫu nhiên); giảng viên tải ở workspace web, không ở app Android | Không thêm | — | — | — | Mục 2a của PLAY_CONSOLE_DRAFTS | Giữ; đổi nếu giảng viên tải từ app Android |
| **Chia sẻ với bên thứ ba** | Video YouTube nhúng: ảnh xem trước tải từ `i.ytimg.com` khi danh sách hiện; trình phát `youtube-nocookie.com` chỉ tải khi nhấn Phát. Google có thể thấy IP/thiết bị ở lúc đó | Do Google xử lý | **Xem Q6** | — | — | Khai "không chia sẻ" | **Rủi ro cao nhất của Data safety:** Play có thể coi nội dung bên thứ ba nhúng là thu thập/chia sẻ. Đối chiếu định nghĩa hiện hành; nếu nghi ngờ, khai thận trọng và giải thích trong chính sách (đã có mục 4) (Q6 đã quyết 20/12: khai thận trọng; Owner đọc lại định nghĩa Console trước khi lưu) |
| Bảo mật: mã hóa khi truyền | HTTPS | Có | — | — | — | Đã khai | Giữ |
| Bảo mật: yêu cầu xóa | Trong app (Cá nhân → Bảo mật tài khoản; Cá nhân → Quyền riêng tư và đồng ý → Xóa dữ liệu đã lưu cho **một phần dữ liệu không xóa tài khoản**) + URL web | Có | — | — | — | Đã khai URL | Khai cả hai: xóa tài khoản và xóa một phần dữ liệu |
| Cách tạo tài khoản | Mã/liên kết email một lần + mật khẩu tùy chọn | — | — | — | — | Đã thêm "Tên người dùng và mật khẩu" 27/10 | Giữ; thêm "xác thực khác" nếu chưa có |
| "Đã đánh giá bảo mật độc lập"; "Tuân thủ Families" | Chưa làm / không áp dụng | — | — | — | — | — | Trả "không", không tự nhận |

### 1.4 Phần phụ thuộc vào RC2 (đo lường ẩn danh)

RC1 không có đo lường nên Data safety của RC1 không cần dòng đo lường; **Production 1.0 gồm đo lường** (P1-1) nên khai trước khi nộp Production. Việc: (a) chốt ở bản vẽ P1-1 xem có mã ngẫu nhiên theo máy không (quyết định dòng "Mã định danh thiết bị"); (b) cập nhật `privacy.html` 0.8 và `terms.html` nếu cần; (c) cập nhật Data safety cùng ngày tải RC2 lên (Play so khai báo với hành vi của app). Chỉ Owner nhập Console.

### 1.5 Chữ pháp lý public cần sửa (không sửa ở gói này)

| Tệp | Hiện tại | Cần để khớp hồ sơ Play | Ai |
|---|---|---|---|
| `public/privacy.html` 0.7 | Chưa nhắc Góp ý; chưa nhắc đo lường | Thêm mục Góp ý (nội dung, 12 tháng, khách gửi được, ngữ cảnh tùy chọn) và mục đo lường ẩn danh có đồng ý → 0.8 | Gói P1-1; Owner duyệt chữ |
| `public/terms.html` 0.2 | Không đề cập đo lường/góp ý | Xem lại khi 0.8; chữ y tế (mục 2–3) đã khớp "không chẩn đoán, không điều trị" | Owner |
| `public/delete-account.html` | Đúng với app | Kiểm khớp khi đổi miền Production (P2-4) | Claude kiểm |
| Mọi trang | `Magicpen Digital`, `magicpendigital@gmail.com` | Khớp liên hệ công khai trên Console | Owner |

### 1.6 Phát hành, tài khoản và việc khác

| Mục | Trạng thái | Ai | Ghi chú |
|---|---|---|---|
| Bản Closed testing ≥ 12 người × 14 ngày liên tục | ~2 người (17/12); Closed mở 10/12 | O | Đường găng, xem PLAN mục 3 #1 |
| Xin quyền truy cập Production (biểu mẫu của Console cho tài khoản cá nhân) | ⬜ | O+C | Khung trả lời ở mục 2.6; các câu hỏi thật **[đối chiếu Console]** |
| Ghi chú phát hành | ⬜ | C → O | Mục 2.4 |
| Khóa upload | Mật khẩu từng xuất hiện trong chat → reset trước Production (P2-2) | O | Chỉ Owner nhập mật khẩu |
| AAB Production | ⬜; versionCode phải > bản trước (RC1 = 10; RC2 = 11) | O+C | `scripts/play-release.ps1`, sổ phát hành |
| Mục tiêu API / kích thước | `targetSdk` 36 (ghi 23/10) | C | Đọc lại trước khi tải; yêu cầu API của Play đổi hàng năm **[đối chiếu Console]** |
| Phát hành theo bậc | Xác minh ở P2-1 | O | Tùy Console |
| Hồ sơ quyền nội dung (clip, ảnh) | 38 clip chưa có hồ sơ quyền/caption (F9) | O + GV | Ảnh chụp màn hình chỉ dùng cảnh có clip đã đủ điều kiện (mục 3) |
| Tài khoản truy cập cho người duyệt | Có từ 27/10; kiểm lại theo B1/B2 | O | [REVIEWER_ACCOUNT](REVIEWER_ACCOUNT.vi.md) |

Bản nháp — Owner duyệt trước khi dùng

## 2. Văn bản nháp (tiếng Việt, thận trọng)

Quy tắc chữ cho mọi mục dưới đây: không nói chữa/điều trị/cải thiện bệnh hay tình trạng sức khỏe, không hứa kết quả (mềm dẻo, giảm đau, bớt căng thẳng, ngủ ngon), không "đã được chuyên gia chứng nhận/xác minh", không nhắc AI, thanh toán, thành viên, không nêu số bài học cụ thể (kho còn thay đổi), không "số 1/tốt nhất/miễn phí hoàn toàn". Dùng "bạn" và giọng ấm, ngắn. Tên **Một chút yoga**, khẩu hiệu **Vạn chút an yên** (không gắn khẩu hiệu vào tên).

### 2.1 Mô tả ngắn (≤ 80 ký tự; đã đếm ký tự)

**Đang dùng: D (Owner duyệt 24/12/2026, mục 6 của [báo cáo UI/UX](../status/uiux-seo-review-2026-12-23/UIUX-REPORT.vi.md)), thay bản A đã chọn ngày 20/12:**

- D (76): `Yoga nhẹ vài phút một lần. Miễn phí, không cần tài khoản, theo nhịp của bạn.`

Các bản cũ, giữ để đối chiếu:

- A (65): `Chọn một bài yoga nhẹ nhàng cho hôm nay, theo nhịp của riêng bạn.`
- B (67): `Dừng một nhịp, nghe cơ thể và tập yoga nhẹ nhàng theo nhịp của bạn.`
- C (68): `Mỗi ngày một chút: nghe cơ thể, chọn bài yoga nhẹ nhàng hợp với bạn.`

Bản nháp — Owner duyệt trước khi dùng

### 2.2 Mô tả đầy đủ (≤ 4.000 ký tự)

```
Một chút yoga giúp bạn dừng lại một nhịp, lắng nghe cơ thể và chọn một bài yoga nhẹ nhàng cho hôm nay. Vạn chút an yên.

Bạn có thể bắt đầu ngay, không cần tài khoản. Chỉ vài chạm là đến bài học đầu tiên.

Trong ứng dụng

• Hôm nay: chọn vùng cơ thể bạn muốn chú ý, ứng dụng gợi ý một chuỗi bài ngắn kèm lý do vì sao gợi ý này. Gợi ý dựa trên luật đơn giản và danh sách bài đã chọn sẵn, bạn luôn đổi được.
• 7 ngày làm quen: mỗi ngày hai bài ngắn, tập ngày nào cũng được, theo thứ tự nào cũng được. Nghỉ vài ngày cũng không sao.
• Khám phá: các bài học yoga dạng video từ kênh Một chút yoga, cùng một số bài đọc ngắn. Bạn tự chọn bài và nhịp tập.
• Check-in cơ thể: chạm vào hình hoặc chọn vùng trong danh sách, ghi lại cảm nhận của bạn. Check-in là tùy chọn, sau khi xem và tập.
• Hành trình: xem lại những gì chính bạn đã ghi, theo từng ngày. Ứng dụng không chấm điểm và không tính phần trăm tiến bộ. Bạn có thể ghi "dễ chịu hơn", "như cũ", "khó chịu hơn", "chưa rõ" hoặc bỏ qua.
• Chia sẻ: tạo một tấm thẻ nhỏ hoặc gửi đường dẫn để rủ bạn bè cùng tập. Đường dẫn không chứa tên hay email của bạn.

Quyền riêng tư của bạn

• Dùng ở chế độ khách: lựa chọn check-in được giữ trên máy của bạn, không gửi lên máy chủ.
• Tài khoản email là tùy chọn, để lưu và đồng bộ khi bạn đồng ý. Bạn có thể rút đồng ý hoặc xóa tài khoản và dữ liệu ngay trong ứng dụng.
• Không quảng cáo, không bán dữ liệu.
• [Chỉ giữ dòng này nếu bản phát hành có đo lường] Bạn tự quyết định có chia sẻ số liệu sử dụng ẩn danh hay không.

Lưu ý an toàn

Một chút yoga là ứng dụng thể dục và chăm sóc thường ngày, không chẩn đoán, không điều trị và không thay thế tư vấn của bác sĩ hay chuyên gia y tế. Nội dung chỉ để tham khảo. Nếu bạn đang đau, có chấn thương, mang thai hoặc có bệnh lý, hãy hỏi chuyên gia y tế trước khi tập. Hãy dừng lại nếu thấy đau tăng, chóng mặt, tê hoặc khó thở.

Dành cho người từ 16 tuổi trở lên. Video được phát từ YouTube theo điều khoản của YouTube.

Liên hệ: magicpendigital@gmail.com
```

(Độ dài gần 2.000 ký tự, dư chỗ; kiểm lại bằng bộ đếm của Console. Dòng "Chút", "Gợi ý" giữ chữ trơn, không có "AI". Không có câu "giảng viên đã xác minh".)

Ghi chú soạn: các tên chức năng đúng nhãn trong app (Hôm nay, Khám phá, Hành trình, "7 ngày làm quen", Check-in). Chữ của chương trình 7 ngày và Chút vẫn là **bản nháp chờ Owner chốt từng dòng** (`src/i18n/programme.ts`); nếu Owner đổi chữ trong app thì sửa mô tả theo.

Bản nháp — Owner duyệt trước khi dùng

### 2.3 Chữ ngắn cho ảnh đồ họa và chú thích ảnh chụp (tùy chọn)

Ưu tiên ảnh chụp không chữ chèn; nếu muốn chú thích, chỉ dùng câu mô tả việc (không kết quả): "Bắt đầu chỉ với vài chạm", "Gợi ý bài cho hôm nay", "Bảy ngày làm quen", "Nghe cơ thể bằng hình hoặc danh sách", "Xem lại những gì bạn đã ghi", "Rủ bạn cùng tập". Không dùng: "giảm đau", "linh hoạt hơn", "bớt căng thẳng", "ngủ ngon", "tiến bộ", "chuyên gia".

Bản nháp — Owner duyệt trước khi dùng

### 2.4 Ghi chú phát hành (≤ 500 ký tự mỗi ngôn ngữ)

Bản đầu Production 1.0 (đối chiếu với nội dung bản thật khi dựng):

```
Phiên bản đầu tiên của Một chút yoga trên Google Play.
• Bắt đầu ngay với vài chạm, không cần tài khoản.
• Hôm nay: gợi ý chuỗi bài ngắn theo vùng bạn chọn.
• 7 ngày làm quen: mỗi ngày hai bài ngắn.
• Check-in cơ thể và Hành trình do chính bạn ghi lại.
• Chia sẻ thẻ và đường dẫn rủ bạn cùng tập.
Cảm ơn bạn đã thử và góp ý.
```

Ghi chú cho Closed testing RC1 (người thử, không đăng công khai):

```
Bản thử RC1. Mới: Hôm nay có gợi ý và lý do, chương trình 7 ngày, chia sẻ thẻ (thử cả nút Lưu ảnh), đăng nhập bằng mã email hoặc mật khẩu. Bản thử có thể còn lỗi; bạn gửi góp ý trong Cá nhân → Góp ý hoặc nhắn người phụ trách.
```

Chỉ viết đúng những gì bản dựng có (RC2 thêm đo lường: ghi chú RC2 nói "bạn có thể bật hoặc tắt chia sẻ số liệu ẩn danh").

Bản nháp — Owner duyệt trước khi dùng

### 2.5 Trả lời khai báo (khung để Owner đối chiếu, không phải bản gửi)

| Mục | Trả lời nháp | Căn cứ |
|---|---|---|
| Ứng dụng có chẩn đoán/điều trị/thiết bị y tế không? | Không. Ứng dụng thể dục và chăm sóc thường ngày; dữ liệu sức khỏe do người dùng tự ghi, không đánh giá y tế | `terms.html` mục 2; PRODUCT_DECISIONS (Honesty) |
| Có quảng cáo / mua trong ứng dụng / thanh toán? | Không | Phạm vi 1.0 |
| Có tính năng AI hướng người dùng? | Không | Phạm vi 1.0; mã AI tắt ở máy chủ |
| Ứng dụng thu thập dữ liệu gì? | Theo bảng 1.3; chỉ khi có tài khoản hoặc khi người dùng chủ động gửi góp ý | Mã và `privacy.html` |
| Dữ liệu có chia sẻ với bên thứ ba? | Không bán, không chia sẻ cho quảng cáo; nhà cung cấp hạ tầng xử lý thay mặt (Supabase Singapore, Resend, Vercel); YouTube xử lý video nhúng theo chính sách Google (xem Q6) | `privacy.html` mục 3–4 |
| Người dùng xóa dữ liệu thế nào? | Trong ứng dụng (xóa tài khoản; xóa dữ liệu đã lưu) và trang web `delete-account.html`; qua email với tài khoản không đăng nhập được | `delete-account.html` |
| Quyền Android | Chỉ `INTERNET` | `AndroidManifest.xml`; RC1_SCOPE 5b |
| Đối tượng | 16–17 và 18+; dưới 16 không dùng | `privacy.html` mục 8 |

Hướng dẫn cho người duyệt (tiếng Anh, ≤ 500 ký tự, nhập vào "Quyền truy cập ứng dụng"):

```
Guest mode works without an account: tap "Trải nghiệm thử" on the first screen to use every learning feature. To see account features (saved Journey, sync), tap "Đăng nhập", choose "Mật khẩu" (Password), enter the test email and password above, then tap "Đăng nhập". No SMS or email code is needed. The app does not use payments, ads or location.
```

(Kiểm lại nhãn nút trên bản build thật trước khi nhập; mật khẩu chỉ nhập trực tiếp vào Console, không qua chat hay tệp.)

Bản nháp — Owner duyệt trước khi dùng

### 2.6 Khung đơn xin quyền truy cập Production (tài khoản cá nhân)

Câu hỏi thật của Console **[đối chiếu Console]**; dưới đây là ý trả lời có bằng chứng, chỗ trống do Owner điền số thật từ Console, không bịa.

- **Người thử là ai, tuyển thế nào:** bạn bè, người thân, học viên yoga quen (bộ tuyển [tester-kit](tester-kit/bo-tuyen-tester.md)); {{SO_NGUOI_DA_THAM_GIA}} người, {{NGAY_DU_12_NGUOI}}.
- **Họ dùng thử ra sao:** mở ứng dụng mỗi vài ngày, thử luồng khách, chương trình 7 ngày, chia sẻ, đăng nhập; {{SO_PHAN_HOI}} góp ý.
- **Phản hồi chính và đã sửa gì:** {{TOM_TAT_PHAN_HOI}}, {{CAC_SUA_LOI_THEO_BAN}} (lấy từ sổ phát hành và Góp ý trong app, kèm commit).
- **Vì sao sẵn sàng Production:** vòng học khách ≤ 3 chạm đã chạy trên máy thật theo danh sách RC1_SCOPE mục 5; CI xanh; `check:ios15` PASS; khai báo Data safety và chính sách khớp mã; có đường xóa tài khoản. (Chỉ ghi những mục Owner đã thử: mục chưa thử ghi CHƯA CHẠY.)

Bản nháp — Owner duyệt trước khi dùng

## 3. Kế hoạch chụp ảnh màn hình

**Mục tiêu:** 8 ảnh điện thoại 1080×1920 (tỉ lệ 9:16, không viền máy, không khung giả lập). Ba ảnh đầu quyết định lượt nhấn nên chọn cảnh mạnh nhất. Chụp từ **bản dựng thật** (ưu tiên bản cài từ Play, hoặc bản phát hành ký bởi khóa upload), không phải từ `?mode=review` có khung điện thoại mô phỏng.

### 3.1 Danh sách cảnh (theo thứ tự hiển thị đề xuất)

| # | Cảnh | Trạng thái cần hiện | Cần che/tránh | Điều kiện nội dung |
|---|---|---|---|---|
| 1 | Màn chào | "Trải nghiệm thử", ba dòng lợi ích đã chốt, ảnh nền | Không sửa chữ "đã chốt"; ảnh người do AI tạo: có nhãn theo Console | Ảnh AI: Q4 |
| 2 | Hôm nay có Gợi ý Chút | Thẻ gợi ý với lý do (chữ không có "AI"); khách | Không số liệu giả, không "chưa dùng AI" nếu gây hiểu nhầm; kiểm chữ lúc chụp | Kho bài của Chút phụ thuộc công tắc "dùng kho bài" (PLAN #3) |
| 3 | "7 ngày làm quen" | Thẻ chương trình hoặc trang chương trình: danh sách ngày, "2 bài · khoảng N phút" | Không để "Đã tập 7/7" (không phô tiến bộ); chụp ở ngày 1–2 | Chữ chương trình còn là bản nháp chờ Owner chốt |
| 4 | Khám phá | Danh sách bài học video với ảnh xem trước (`i.ytimg.com`), nhãn "ĐỌC THÊM" phía dưới | Chỉ clip đã đủ điều kiện công khai (hồ sơ quyền F9); không tên giảng viên trừ hồ sơ đã kích hoạt | Phụ thuộc P1-8 |
| 5 | Bài học đang phát | Trình phát YouTube nhúng + tiêu đề + nút bài trước/sau | Không để thanh YouTube lộ lời đề xuất lạ; chụp ở khung hình đầu clip | Quyền hình ảnh người trong clip: Q3 |
| 6 | Check-in cơ thể | Bản đồ cơ thể (vùng chọn), danh sách vùng thay thế | Không dùng dữ liệu "mẫu" như thể kết quả; không ghi chú tự do | Sơ đồ do AI tạo cũng có nhãn |
| 7 | Hành trình | 2–4 ghi nhận thật do Owner nhập hôm chụp, gồm cả "như cũ" hoặc "chưa rõ" | **Không** phần trăm, **không** chuỗi toàn "dễ chịu hơn", không "tiến bộ" (quy tắc trung thực) | Dữ liệu của chính Owner, không ai khác |
| 8 | Chia sẻ thẻ | Xem thẻ chia sẻ: nền, câu, khổ thẻ | Không ảnh người thật trừ ảnh Owner/GV có đồng ý; không tên/email | Chức năng native lần đầu (RC1) |

Cảnh thay thế nếu thiếu chỗ: Cá nhân → Quyền riêng tư (cho thấy công tắc đồng ý tách biệt) hoặc trang giảng viên (chỉ khi hồ sơ GV1 đã duyệt và có **đồng ý bằng văn bản cho ảnh trên Play**; không viết "đã xác minh").

### 3.2 Thiết bị và cách chụp (không lộ dữ liệu thật)

1. **Nguồn ưu tiên:** máy Air1 Ultra với bản cài từ Play Closed testing (đúng bản thật), hồ sơ khách mới hoặc tài khoản `store-shots` do Owner tạo riêng (email của Magicpen, không phải email cá nhân). Không dùng tài khoản Owner/GV thật. Hôm chụp mới nhập vài check-in thật của Owner, không "backfill" ngày cũ.
2. **Nếu máy không hợp:** trình giả lập Android sạch (Pixel, không đăng nhập Google cá nhân). Không dùng `?mode=review` có khung máy.
3. **Chụp:** nút chụp của máy rồi chép tệp qua USB hoặc thư mục riêng; hoặc `adb exec-out screencap` khi `adb devices` thấy máy. **Không** dùng force-stop, xóa dữ liệu, gỡ cài đặt trên máy Owner (INC-003).
4. **Thanh trạng thái:** bật chế độ Không làm phiền, tắt thông báo, pin đủ, không biểu tượng lạ; Owner tự quyết có dùng chế độ demo của Android (cài đặt hệ thống) hay không.
5. **Kiểm từng ảnh trước khi lưu:** không có email, tên thật, số điện thoại, tên người trong clip nếu chưa được đồng ý, thông báo, tên mạng, khóa API, bản đồ hay vị trí; ảnh JPEG đã bỏ thông tin vị trí (ảnh chụp màn hình thường không có). Đọc lại chữ tiếng Việt có dấu.
6. **Lưu ở đâu:** thư mục riêng ngoài Git (`.vercel/play-assets/` đã bị Git bỏ qua) hoặc Drive riêng; **không commit** ảnh. Tên tệp `01-chao.png` … `08-chia-se.png`.
7. **Chụp lại khi nào:** mỗi lần Owner đổi chữ "đã chốt" hoặc bố cục (cổng thiết kế), và sau RC2 nếu màn Hôm nay đổi.

### 3.3 Ảnh đồ họa và biểu tượng

- Biểu tượng 512×512: lấy từ `brand/assets/app-icon-master.svg` (chỉ biểu tượng, không chữ, trong vùng an toàn trung tâm 66%). Mẫu cũ còn ở `.vercel/play-assets/icon-512.png`: xác nhận khớp bản Khoảng mở hiện tại.
- Ảnh đồ họa 1024×500: bản 25/10 gồm mark, tên, khẩu hiệu, ảnh người. Nếu giữ: nhãn AI theo Console; nếu thay: ảnh thật có đồng ý hoặc nền xanh rừng chỉ có mark và tên. Không thêm giá, "mới", xếp hạng hay lời hứa kết quả; mark đặt trên nền đặc theo quy tắc thương hiệu (không đặt mark thẳng lên ảnh nhiều chi tiết).

Bản nháp — Owner duyệt trước khi dùng

## 4. Rủi ro từ chối thường gặp áp vào app này

Các nhóm lý do dưới đây là hiểu biết chung về cách Play xét; **đối chiếu lại chính sách hiện hành**.

| # | Rủi ro | Vì sao có ở app này | Cách tránh |
|---|---|---|---|
| 1 | **Data safety không khớp hành vi** | Góp ý, nhật ký buổi tập, bài đã lưu, đo lường chưa khai; YouTube nhúng | Làm bảng 1.3 xong trước khi nộp; khai thận trọng; cập nhật cùng ngày tải RC2 |
| 2 | **Chính sách quyền riêng tư thiếu mục** | `privacy.html` 0.7 chưa có Góp ý và đo lường | Ra 0.8 cùng P1-1; URL không đăng nhập, không PDF, khớp miền Production |
| 3 | **Người duyệt không vào được tính năng cần tài khoản** | Đăng nhập thường qua mã email | Tài khoản mật khẩu; kiểm trên đúng backend Production; hướng dẫn tiếng Anh rõ; mật khẩu không hết hạn trong lúc xét |
| 4 | **Tuyên bố y tế/sức khỏe** | Ứng dụng nói về vùng đau/khó chịu | Không chữa/điều trị/cải thiện/giảm đau; bảo lưu "không thay bác sĩ"; Hành trình không tính phần trăm; không "chuyên gia xác nhận" (chỉ khi Owner bật nhãn cho khóa) |
| 5 | **Khai báo sức khỏe không khớp** | Console có "giảm căng thẳng" | Q5; chọn nhóm sát nhất, không hiển thị như lời hứa |
| 6 | **Metadata gây hiểu nhầm / spam** | Mô tả, ảnh đồ họa, ảnh chụp có thể chèn chữ | Không "số 1/tốt nhất", giá, khuyến mãi, ảnh trước-sau, lời chứng thực; không lặp từ khóa; không biểu tượng cảm xúc trong tên |
| 7 | **Ảnh chụp không phải của app, dữ liệu giả** | Ảnh cũ 25/10 từ trình duyệt, có cảnh đã bỏ | Chụp lại từ bản thật (mục 3); Hành trình dùng dữ liệu thật |
| 8 | **Nội dung YouTube** | Video nhúng của kênh Owner | Kênh phải là của Owner (quyền hình ảnh người trong clip, nhạc nền); không tải/lưu lại video; mô tả ghi video phát từ YouTube |
| 9 | **Đối tượng mục tiêu và thu hút trẻ em** | 16+, nhưng có hình người, cảnh nhẹ nhàng | Không dùng hình hoạt hình/nhân vật thu hút trẻ; khai đúng 16–17 và 18+ |
| 10 | **Thành phần do AI tạo / tuyên bố AI** | Ảnh AI trong ứng dụng và ảnh đồ họa; mã AI có nhưng tắt | Khai đúng: ảnh có nhãn; app không có tính năng AI ở 1.0; mô tả không nhắc AI. Gỡ mọi dòng/mã còn hiện AI cho học viên nếu có (kiểm RC) |
| 11 | **Xóa tài khoản không dùng được** | Đã có trong app và trang web | Thử thật bằng tài khoản thử; trang `delete-account.html` đúng miền; ghi rõ dữ liệu còn lại (bản đếm ẩn danh, sao lưu nhà cung cấp) |
| 12 | **Quyền hoặc API mới bất ngờ** | `share`, `filesystem` mới trong RC1 | Giữ `INTERNET` duy nhất; đọc lại manifest gộp của AAB cuối; "Lưu ảnh" trên Android 12 trở xuống báo nhẹ, không crash |
| 13 | **Sập hoặc trắng màn trên thiết bị Play dùng để thử** | Thiết bị cũ, WebView cũ | RC1 thử tay (RC1_SCOPE mục 5); xem vitals Play ở Closed testing; CI + `check:ios15` |
| 14 | **Tài khoản nhà phát triển cá nhân: thiếu bước điều kiện** | 12 người × 14 ngày, biểu mẫu xin Production | Đường găng PLAN; giữ bằng chứng phản hồi và sửa lỗi (mục 2.6) |
| 15 | **Thông tin nhà phát triển, liên hệ** | Email Gmail công khai; địa chỉ cá nhân có thể hiện | Q9 |
| 16 | **Tín hiệu chia sẻ/link ngoài** | Link rủ bạn `/tap/*`, thẻ chia sẻ | Link chỉ chứa chủ đề; không thu danh bạ; không tự gửi tin nhắn |

Bản nháp — Owner duyệt trước khi dùng

## 5. Chưa kiểm và câu hỏi cho Owner

### 5.1 Chưa kiểm (CHƯA CHẠY)

- **Console:** chưa mở Play Console; không biết trạng thái hiện tại của mọi mục (đã nhập 25–27/10), có nút gửi duyệt được hay chưa, biểu mẫu nào đã đổi.
- **Quy định Play:** giới hạn ký tự, kích thước ảnh, danh mục dữ liệu, định nghĩa "chia sẻ", biểu mẫu AI/sức khỏe/Production đều chưa đối chiếu với nguồn hiện hành.
- **Bản dựng thật:** chưa xem manifest gộp của AAB cuối; chưa xác nhận Góp ý hiện trên APK; chưa chụp ảnh nào; chưa đếm ký tự bằng bộ đếm Console (đã đếm bằng Node: mô tả ngắn 65/67/68).
- **Tài khoản người duyệt:** chưa đăng nhập thử trên backend Production (chưa có).
- **Hồ sơ quyền nội dung:** chưa biết clip/ảnh nào đủ điều kiện xuất hiện trong ảnh chụp (P1-8).
- **Pháp lý:** chữ chính sách và điều khoản chưa rà luật (Owner 3/12: chưa cần luật sư); Data safety chưa ai rà độc lập.

### 5.2 Câu hỏi cho Owner

1. **Q1 — Duyệt mô tả:** chọn mô tả ngắn A, B hoặc C và đọc mô tả đầy đủ (mục 2.2); đồng ý bỏ chữ "AI", số bài, "giảng viên xác minh"? **[Owner 20/12/2026 (chat): Đã quyết 20/12: mô tả ngắn A; chữ nháp mới ở 8.1.]**
2. **Q2 — Góp ý trong app:** đồng ý khai nó trong Data safety và thêm vào `privacy.html` 0.8? Giữ giới hạn 1.000 ký tự, 12 tháng, khách gửi được? **[Owner 20/12/2026 (chat): Đã quyết 20/12: có (mục 8).]**
3. **Q3 — Quyền hình ảnh trong clip và ảnh chụp:** ai xuất hiện trong video/ảnh ứng dụng (Owner, GV1, người mẫu)? Có đồng ý bằng văn bản cho dùng làm ảnh cửa hàng? Ảnh chụp màn hình có cảnh Khám phá/Bài học chỉ dùng clip nào? **[Owner 20/12/2026 (chat): **MỞ (dữ kiện Owner)**, xem 8.2.]**
4. **Q4 — Ảnh người do AI tạo:** giữ ảnh đồ họa và ảnh chào hiện tại (đã gắn nhãn "do AI tạo") hay thay bằng ảnh thật/nền chữ cho Production? Brand guidelines nói ưu tiên ảnh thật, đa dạng thân hình. **[Owner 20/12/2026 (chat): Đã quyết 20/12: ảnh cửa hàng không có người do AI tạo.]**
5. **Q5 — Hạng mục sức khỏe:** giữ "hoạt động/thể dục" + "giảm căng thẳng" hay chỉ "hoạt động/thể dục" để khớp giọng không hứa kết quả? **[Owner 20/12/2026 (chat): Đã quyết 20/12: chỉ "hoạt động/thể dục".]**
6. **Q6 — YouTube nhúng:** khai "không chia sẻ" như 25/10 hay khai thận trọng (Google xử lý IP/thiết bị khi tải ảnh xem trước và khi nhấn Phát)? Gợi ý: đọc lại định nghĩa trên Console rồi chọn bản thận trọng nếu còn nghi ngờ. **[Owner 20/12/2026 (chat): Đã quyết 20/12: khai thận trọng; Owner đọc lại định nghĩa Console.]**
7. **Q7 — Mã người dùng và nhật ký đồng ý:** khai thêm "hành động khác" cho nhật ký đồng ý? Không khai hình minh họa cơ thể là "giới tính" (là lựa chọn hiển thị)? **[Owner 20/12/2026 (chat): Đã quyết 20/12: khai "hành động khác"; không khai giới tính.]**
8. **Q8 — Ảnh máy tính bảng:** có làm ảnh 7"/10" cho 1.0 không (không bắt buộc)? **[Owner 20/12/2026 (chat): Đã quyết 20/12: không làm ảnh máy tính bảng.]**
9. **Q9 — Quốc gia và liên hệ công khai:** chỉ Việt Nam hay thêm nước; chấp nhận địa chỉ nhà phát triển cá nhân có thể hiển thị; giữ Gmail làm liên hệ công khai? **[Owner 20/12/2026 (chat): Đã quyết 20/12: chỉ Việt Nam; giữ email công khai sẵn có.]**
10. **Q10 — Tài khoản thử và backend:** khi quyết B1/B2 (trước 31/12), ai tạo lại tài khoản thử và đổi mật khẩu sau khi xét; dùng email nào của Magicpen? **[Owner 20/12/2026 (chat): **MỞ (dữ kiện Owner)**, quyết trước 31/12, xem 8.3.]**
11. **Q11 — Đo lường:** quyết ở bản vẽ P1-1 có mã ngẫu nhiên theo máy hay chỉ đếm tổng lượt (ảnh hưởng dòng "Mã định danh thiết bị" trong Data safety). **[Owner 20/12/2026 (chat): Đã quyết 20/12: khai "Mã định danh thiết bị", xem 8.4.]**
12. **Q12 — Lịch:** muốn tôi (Claude) rà Console cùng Owner trong một buổi, hay Owner đọc rồi báo lại các mục đã đổi? **[Owner 20/12/2026 (chat): Đã quyết 20/12: Owner đọc rồi báo; danh sách bước ở `drafts/console-checklist.vi.md`.]**

Bản nháp — Owner duyệt trước khi dùng

## 6. Nguồn trong repo (căn cứ)

`AGENTS.md`; `PLAN.md` mục 3–4; kế hoạch chủ mục 5 (P1-7, P2-2, P2-5b) và mục 13; [PLAY_CONSOLE_DRAFTS](PLAY_CONSOLE_DRAFTS.vi.md); [ANDROID_PLAY_RELEASE](ANDROID_PLAY_RELEASE.md); [REVIEWER_ACCOUNT](REVIEWER_ACCOUNT.vi.md); [RC1_SCOPE](RC1_SCOPE.vi.md); `docs/product/PRODUCT_DECISIONS.md`; `brand/BRAND_GUIDELINES.md`; skill `mcy-brand-ux`; `public/privacy.html` 0.7, `terms.html` 0.2, `delete-account.html`; `android/app/src/main/AndroidManifest.xml` (chỉ `INTERNET`, FileProvider cho chia sẻ); `capacitor.config.ts`; `src/feedback/`, `supabase/functions/_shared/feedbackContract.ts`; `src/share/inviteOpen.ts`; `src/i18n/programme.ts`, `welcome.ts`, `journey.ts`.

## 7. Bổ sung 19/12/2026 — NHÁP (từ mã trong `main`, chưa kiểm trên Console hay APK)

### 7.1 Điều đã đúng theo mã và đổi cách điền hồ sơ cho RC1

| Điều | Căn cứ trong mã | Tác động lên hồ sơ |
|---|---|---|
| Đo lường **đóng** trong bản dựng: `MEASURE_OFFER_OPEN = false`; chỉ bật được ở bản dev | `src/measure/measure.ts` | RC1 không gửi sự kiện đo lường, không hiện bảng đồng ý đo lường. **Data safety cho RC1 không cần dòng đo lường**; khai trước khi nộp **Production** nếu bản Production mở đo lường (xem 1.4). Mục 1.4 cũ nói "đo lường vào RC2": giờ chỉ đúng khi RC2 đổi hằng số này |
| Client **không có AI**: `AI_CLIENT_ENABLED = false` | `src/app/aiClientGate.ts` | Khai "Thành phần do AI tạo" (1.2): vẫn là ảnh minh họa có nhãn; **không có tính năng AI cho người dùng** ở RC1. Server và mã AI còn trong repo cho giai đoạn sau: ghi rõ nếu biểu mẫu hỏi |
| Xác thực nhân sự MFA **không** thuộc RC1 | `RC1_SCOPE.vi.md` mục 2 | Không ảnh hưởng hồ sơ Play (không phải tính năng người học) |
| Quyền Android trong manifest nguồn chỉ có `INTERNET`; có `FileProvider` | `android/app/src/main/AndroidManifest.xml` | Giữ dòng "quyền nhạy cảm: không áp dụng"; manifest **gộp** của AAB thật vẫn **CHƯA KIỂM** |
| `targetSdk` 36, `minSdk` 24 | `android/variables.gradle` | Cập nhật dòng "Mục tiêu API" ở 1.6 từ ghi chú 23/10; yêu cầu hiện hành của Play **[đối chiếu Console]** |

### 7.2 Ghi chú phát hành RC1 — bản NHÁP thay thế cho khối "Closed testing RC1" ở 2.4

Lý do thay: khối cũ ghi "thử cả nút Lưu ảnh"; nút trong app tên là **"Tải ảnh"** (`src/share/ShareSheet.tsx`). Đếm ký tự bằng bộ đếm Console **CHƯA CHẠY**.

```
Bản thử RC1. Mới: Hôm nay có gợi ý kèm lý do, chương trình 7 ngày làm quen, chia sẻ thẻ (thử cả nút Tải ảnh), đăng nhập bằng mã email hoặc mật khẩu tùy chọn. Đây là bản thử, có thể còn lỗi; bạn gửi góp ý trong Cá nhân → Góp ý hoặc nhắn người phụ trách.
```

### 7.3 Dùng thử máy và hồ sơ liên quan

- Danh sách Owner thử trên Air1 Ultra: [RC1_DEVICE_TEST_LIST.vi.md](RC1_DEVICE_TEST_LIST.vi.md). Lưu ý: ảnh chụp cho cửa hàng (mục 3) nên chụp **sau** lượt thử này.
- Bản nháp Data safety đối chiếu mã: [drafts/data-safety-matrix.md](drafts/data-safety-matrix.md); chữ chính sách 0.8: [drafts/privacy-0.8-draft.md](drafts/privacy-0.8-draft.md). Cả hai chờ Owner duyệt; chữ pháp lý không phải ý kiến luật sư.
- Bộ tuyển người thử mở rộng (bài theo kênh, bảng theo dõi): [tester-kit/kenh-tuyen-va-theo-doi.md](tester-kit/kenh-tuyen-va-theo-doi.md).
- Việc Owner cho 15 clip tối thiểu (liên quan mục 1.6 "Hồ sơ quyền nội dung" và cảnh chụp 4–5): [MIN_15_CLIPS_OWNER_TASKS.vi.md](MIN_15_CLIPS_OWNER_TASKS.vi.md).

### 7.4 Chưa điền được (cần Owner hoặc Console)

- Mọi ô `{{...}}` ở 2.6 (số người, ngày đủ 12 người, tóm tắt phản hồi): chỉ có sau Closed testing.
- Trạng thái Console, nhật ký sau 27/10, và 12 câu hỏi ở 5.2: chưa có trả lời của Owner trong repo.
- Ảnh chụp 8 cảnh: chưa chụp (cần bản cài thật và clip đủ điều kiện).

## 8. Quyết định của Owner 20/12/2026 (chat: theo đề xuất)

**Trạng thái: vẫn là NHÁP.** Chưa nhập gì vào Play Console (người soạn không mở Console; Owner tự làm các bước Console). Ghi theo lời Owner trong chat: "Owner 20/12/2026 (chat)", chọn **"theo đề xuất"** cho Q1–Q12, và nhận đề xuất "Owner đọc rồi báo lại, Claude chuẩn bị danh sách bước" cho Q12. Đây không phải bản duyệt chữ pháp lý và không thay việc Owner đối chiếu định nghĩa hiện hành trên Console **[đối chiếu Console]**. Hai câu cần thêm sự thật chỉ Owner có (Q3, Q10) vẫn **MỞ**.

| Câu | Quyết định (theo đề xuất) | Trạng thái |
|---|---|---|
| Q1 | Mô tả ngắn **A** (65 ký tự). Mô tả đầy đủ bỏ chữ "AI", số bài cụ thể và "giảng viên xác minh": xem bản NHÁP thay thế ở 8.1 | Đã quyết (NHÁP chữ) |
| Q2 | **Có**: khai Góp ý trong Data safety (dòng 9–12 của [ma trận](drafts/data-safety-matrix.md)) và thêm vào `privacy.html` 0.8 (chỉ bản nháp [privacy-0.8-draft](drafts/privacy-0.8-draft.md), đã có mục Góp ý; **không sửa `public/*.html`**). Giữ 1.000 ký tự, 12 tháng, khách được gửi | Đã quyết |
| Q3 | Cần dữ kiện của Owner, xem 8.2 | **MỞ (dữ kiện)** |
| Q4 | Ảnh cửa hàng và ảnh chụp màn hình **không có người do AI tạo** (dùng màn không có ảnh người, hoặc ảnh thật có đồng ý theo Q3). Ảnh minh họa gắn nhãn "do AI tạo" **bên trong app** giữ nguyên | Đã quyết |
| Q5 | Hạng mục sức khỏe chỉ **"hoạt động/thể dục"** (bỏ "giảm căng thẳng"), khớp quy tắc không hứa kết quả | Đã quyết |
| Q6 | Khai **thận trọng** cho YouTube: Google xử lý địa chỉ mạng/thiết bị khi ảnh xem trước tải và khi nhấn Phát. Owner **đọc lại định nghĩa trên Console trước khi lưu** | Đã quyết (Owner đối chiếu Console) |
| Q7 | **Có** khai "Hành động khác" cho nhật ký đồng ý. **Không** khai hình minh họa cơ thể là "giới tính" | Đã quyết |
| Q8 | **Không** làm ảnh máy tính bảng cho 1.0 | Đã quyết |
| Q9 | **Chỉ Việt Nam**; chấp nhận địa chỉ nhà phát triển có thể hiển thị; giữ email liên hệ công khai **đã có sẵn trên các trang công khai** (không ghi thêm email cá nhân nào khác ở đâu cả) | Đã quyết |
| Q10 | Cần dữ kiện của Owner, quyết **trước 31/12**, xem 8.3 | **MỞ (dữ kiện)** |
| Q11 | **Có** khai "Mã định danh thiết bị" (đúng thiết kế P1-1: mã ngẫu nhiên theo máy), xem 8.4 | Đã quyết |
| Q12 | Owner **tự đọc Console và báo lại**; Claude chuẩn bị danh sách bước: [drafts/console-checklist.vi.md](drafts/console-checklist.vi.md) | Đã quyết (danh sách đã soạn) |

### 8.1 Mô tả đầy đủ — bản NHÁP thay thế cho khối ở 2.2 (Q1)

Thay đổi so với 2.2: thêm đúng một gạch đầu dòng "Góp ý" (khớp Q2); phần còn lại giữ nguyên; không có chữ "AI", không có số bài, không có "giảng viên xác minh". Đã đếm bằng Node: **2.086 ký tự** (≤ 4.000); đếm bằng bộ đếm Console vẫn **CHƯA CHẠY**. Mô tả ngắn dùng bản D ở mục 2.1 (Owner 24/12, thay bản A). Bản nháp — Owner duyệt trước khi dùng.

```
Một chút yoga giúp bạn dừng lại một nhịp, lắng nghe cơ thể và chọn một bài yoga nhẹ nhàng cho hôm nay. Vạn chút an yên.

Bạn có thể bắt đầu ngay, không cần tài khoản. Chỉ vài chạm là đến bài học đầu tiên.

Trong ứng dụng

• Hôm nay: chọn vùng cơ thể bạn muốn chú ý, ứng dụng gợi ý một chuỗi bài ngắn kèm lý do vì sao gợi ý này. Gợi ý dựa trên luật đơn giản và danh sách bài đã chọn sẵn, bạn luôn đổi được.
• 7 ngày làm quen: mỗi ngày hai bài ngắn, tập ngày nào cũng được, theo thứ tự nào cũng được. Nghỉ vài ngày cũng không sao.
• Khám phá: các bài học yoga dạng video từ kênh Một chút yoga, cùng một số bài đọc ngắn. Bạn tự chọn bài và nhịp tập.
• Check-in cơ thể: chạm vào hình hoặc chọn vùng trong danh sách, ghi lại cảm nhận của bạn. Check-in là tùy chọn, sau khi xem và tập.
• Hành trình: xem lại những gì chính bạn đã ghi, theo từng ngày. Ứng dụng không chấm điểm và không tính phần trăm tiến bộ. Bạn có thể ghi "dễ chịu hơn", "như cũ", "khó chịu hơn", "chưa rõ" hoặc bỏ qua.
• Góp ý: gửi ý tưởng hoặc báo lỗi ngay trong ứng dụng (Cá nhân → Góp ý), kể cả khi chưa có tài khoản.
• Chia sẻ: tạo một tấm thẻ nhỏ hoặc gửi đường dẫn để rủ bạn bè cùng tập. Đường dẫn không chứa tên hay email của bạn.

Quyền riêng tư của bạn

• Dùng ở chế độ khách: lựa chọn check-in được giữ trên máy của bạn, không gửi lên máy chủ.
• Tài khoản email là tùy chọn, để lưu và đồng bộ khi bạn đồng ý. Bạn có thể rút đồng ý hoặc xóa tài khoản và dữ liệu ngay trong ứng dụng.
• Không quảng cáo, không bán dữ liệu.
• [Chỉ giữ dòng này nếu bản phát hành có đo lường] Bạn tự quyết định có chia sẻ số liệu sử dụng ẩn danh hay không.

Lưu ý an toàn

Một chút yoga là ứng dụng thể dục và chăm sóc thường ngày, không chẩn đoán, không điều trị và không thay thế tư vấn của bác sĩ hay chuyên gia y tế. Nội dung chỉ để tham khảo. Nếu bạn đang đau, có chấn thương, mang thai hoặc có bệnh lý, hãy hỏi chuyên gia y tế trước khi tập. Hãy dừng lại nếu thấy đau tăng, chóng mặt, tê hoặc khó thở.

Dành cho người từ 16 tuổi trở lên. Video được phát từ YouTube theo điều khoản của YouTube.

Liên hệ: magicpendigital@gmail.com
```

(Email liên hệ là địa chỉ công khai đã có trên các trang public; không thêm địa chỉ nào khác.)

### 8.2 Q3 — Owner trả lời 20/12/2026 (chat); kiểm mã nguồn: chưa có bằng chứng đồng ý

**Owner 20/12/2026 (chat):** trong video và ảnh chỉ có giảng viên xuất hiện; giảng viên đã đồng ý khi đăng ký tài khoản giảng viên trên MCA. **Kiểm mã nguồn 20/12/2026: KHÔNG có bản ghi đồng ý nào của giảng viên cho việc dùng hình ảnh/giọng/tên, kể cả làm ảnh cửa hàng.** Lời mời chỉ kích hoạt im lặng sau khi đăng nhập; chỉ có đồng ý riêng cho ảnh chân dung (trang giảng viên) và chứng chỉ. Vì vậy **chưa dùng hình người làm ảnh cửa hàng Play** cho đến khi có thỏa thuận mới ([bản nháp](drafts/teacher-media-agreement-0.1-draft.vi.md), [kế hoạch](../../plans/active/2026-12-20-teacher-media-agreement.md)) hoặc văn bản đồng ý riêng của giảng viên. Ảnh cửa hàng: chỉ cảnh không có người. Danh sách bên dưới giữ lại để đối chiếu:

1. **Ai xuất hiện** trong từng clip/ảnh định dùng cho ảnh chụp màn hình: Owner, GV1, người mẫu khác, hay người do AI tạo (loại theo Q4). Liệt kê theo từng clip (tên clip/mã trong app, tên người).
2. **Có đồng ý bằng văn bản** của từng người đó cho phép dùng hình ảnh/giọng làm **ảnh cửa hàng công khai** hay không: ngày, phạm vi, nơi lưu bản đồng ý (đường dẫn hoặc "giữ ở Owner"). Đồng ý cho đăng trên kênh YouTube không tự động là đồng ý dùng làm ảnh cửa hàng Play.
3. Nếu Owner giữ bản quyền video: xác nhận kênh YouTube và quyền dùng lại.

**Quy tắc ghi nhận (theo đề xuất): ảnh chụp màn hình cho cửa hàng chỉ dùng những clip có văn bản cho phép.** Clip nào chưa có thì chụp cảnh không có người (màn Hôm nay, 7 ngày làm quen, Check-in, Hành trình, Chia sẻ). Liên quan: [MIN_15_CLIPS_OWNER_TASKS.vi.md](MIN_15_CLIPS_OWNER_TASKS.vi.md).

### 8.3 Q10 — Owner trả lời 20/12/2026 (chat): đã quyết đủ

**Owner 20/12/2026 (chat):** Owner tự tạo lại tài khoản thử cho người duyệt; Owner hỏi nên dùng hộp thư của email thử hay email liên hệ. **Đề xuất: dùng hộp thư email thử riêng (Owner đã có một địa chỉ riêng cho việc này, địa chỉ KHÔNG ghi vào repo công khai), không dùng email liên hệ công khai `magicpendigital@gmail.com`**, vì email liên hệ nhận thư người dùng thật và đang hiện công khai (trang chính sách, Play); lẫn mã đăng nhập của người duyệt vào đó làm rối và tăng rủi ro lộ. **Owner 20/12/2026 (chat): đồng ý dùng email thử riêng; Owner sẽ xóa mật khẩu tài khoản thử sau khi Play xét xong.** Q10 đã trả lời đủ; còn việc thao tác: Owner tạo lại tài khoản thử trên backend Production sau khi quyết B1/B2 (trước 31/12), nhập mật khẩu thẳng vào Console, và xóa mật khẩu sau khi Play xét xong. Claude sẽ ghi vào [REVIEWER_ACCOUNT.vi.md](REVIEWER_ACCOUNT.vi.md) và gói nộp:

1. **Ai tạo lại** tài khoản thử cho người xét duyệt Play trên backend Production sau khi quyết B1/B2 (Owner tự làm trong Supabase Dashboard, hay giao người khác; Claude không tạo tài khoản và không giữ mật khẩu).
2. **Hộp thư Magicpen nào** dùng cho tài khoản đó (một hộp riêng cho người xét duyệt; không dùng email người dùng thật, không ghi địa chỉ vào chat hay repo nếu là email cá nhân).
3. **Ai đổi/xóa mật khẩu** sau khi Play xét xong, và khi nào. Mật khẩu nhập thẳng vào Console, không gửi qua chat.

Hạn: trước 31/12/2026 (cùng quyết định backend).

### 8.4 Q11 — Mã định danh thiết bị (đã quyết: khai)

Thiết kế P1-1 dùng **mã ngẫu nhiên theo từng bản cài** (UUID, đổi mỗi 90 ngày, máy chủ giữ băm). Vì vậy trong Data safety khai nhóm **Mã thiết bị hoặc mã khác** (dòng 15 của ma trận). Hệ quả cần nhớ:

- Khai này **chỉ đúng khi đo lường được bật** trong bản phát hành đang chạy; hiện RC1 đóng đo lường (`MEASURE_OFFER_OPEN = false`, mục 7.1). Play so khai báo với hành vi bản đang chạy: khai thừa cũng là khai sai, khai thiếu cũng vậy. Cập nhật Data safety **cùng ngày** tải bản có đo lường.
- Không được khai là "không thu thập mã", và không bán/chia sẻ mã này cho bên thứ ba.
- Người dùng đồng ý/rút đồng ý trong app; tắt thì gửi lệnh quên; dữ liệu tự xóa sau 90 ngày không hoạt động (đặc tả P1-1).

### 8.5 Việc Console còn lại cho Owner

Xem [drafts/console-checklist.vi.md](drafts/console-checklist.vi.md) (1 trang, 11 mục). Claude không gọi và không mở Play Console.
