# Phát hiện thêm khi vẽ đợt 1 (24/12/2026)

Thấy khi đọc mã để vẽ; **chưa sửa, chưa thử trên máy**. Bản vẽ: https://claude.ai/artifact/Uxw44YQsBvUdCFffPfPcHg#page-dot1-sua-loi . Câu cần Owner quyết nằm trên bảng D1-0.

| Phát hiện | Đã kiểm lại với mã? | Đi đâu |
|---|---|---|
| Đang tập chuỗi, đã xong ít nhất 1 bài mà bấm mũi tên ← (và Back khi có U5) thì buổi không được ghi | có (`ChutSequenceScreen.tsx`: chỉ "Dừng chuỗi" gọi `finishChutRun`) | **đã sửa trong PR 16** (nút ← và Back; "Đổi vùng" và vuốt cạnh thì chưa, xem dưới) |
| Lời mời tạo tài khoản vẫn mở sau "Khó chịu hơn" và che màn | có (`ChutEndScreen.tsx`: `choose` gọi `maybeInvite` cho mọi câu trả lời) | **đã sửa trong PR 16** |
| Trang quyền riêng tư không mô tả "nhận tin nội dung mới" | có (`public/privacy.html`) | D1-0 câu E3 |
| Người đã đăng nhập: bản "Sau tập" từ video khóa học mất khỏi Hành trình khi đóng app | chưa | phiếu riêng |
| Người đăng nhập chưa cho phép lưu: "Chỉ ghi lại" không lưu gì rồi mở Hành trình trống | chưa | phiếu riêng |
| Dòng ghi chú ở màn phản hồi nói "chưa đồng bộ vào tài khoản", có thể sai với người đã cho phép | chưa | cùng U1 |
| Khi bật kho bài cho Chút, danh sách Lưng cố định bị thay; nhãn bài chưa có ô dụng cụ | chưa | trước khi bật kho |
| `PLAN.md` có hai dòng trái nhau về số bài đã gắn nhãn Chút | chưa | rà khi cập nhật PLAN |
| Ảnh xem trước link mời `/tap/*` dùng dấu khác "Khoảng mở" | có | **đã sửa 29/12** (D1-0 H4) |

## Thấy khi rà mã đợt 1 (24/12), chưa sửa

| Phát hiện | Cách thấy | Đi đâu |
|---|---|---|
| "Đổi vùng" giữa chuỗi vẫn bỏ buổi đã xong ít nhất một bài (`ChutSequenceScreen.tsx`) | đọc mã | **đã sửa 29/12** (ghi buổi, không hỏi thêm) |
| Vuốt cạnh trái để quay lại báo lỗi `getBoundingClientRect is not a function` và không chạy (`src/mobile/FlowStack.tsx`, tệp runtime bảo vệ) | giả lập cảm ứng trên Chromium, chưa thử máy thật | cần Owner cho sửa runtime; khi sửa phải bỏ qua chạm bị huỷ để Back không chạy hai lần |
| Màn đồng bộ và màn kết thúc chuỗi có thể báo "đã lưu trên máy" khi chưa có gì được xếp hàng | đọc mã | phiếu riêng |
| Màn đồng ý và onboarding hiện nguyên mã lỗi (ví dụ `account_changed`) | đọc mã khi sửa | **đã sửa 29/12** |
| Lần lưu đồng ý không có giới hạn chờ | đọc mã khi sửa | **đã sửa 29/12** (15 giây) |
| Chi tiết tài khoản và Hồ sơ vẫn hiện nguyên mã lỗi khi lưu hỏng | đọc mã 29/12 | **đã sửa 29/12** |
| Xóa bản ghi ở Hành trình và màn nhập mã đăng nhập vẫn hiện nguyên câu lỗi từ máy chủ (`JourneyScreen.tsx`, `AuthCodeScreen.tsx`) | đọc mã 29/12 | **đã sửa 30/12** (dùng câu đã có) |
| Lưu check-in đi kèm ở màn đồng ý và onboarding, và lưu hồ sơ, chưa có giới hạn chờ: mạng treo thì nút đứng | đọc mã 29/12 | **đã sửa 30/12** (check-in 8 giây, hồ sơ 15 giây) |
| Email có thể vẫn đi bằng tiếng Anh với tài khoản đã lưu en-US (app Android/iOS; thư bảo mật); lời mời giảng viên có thể ghi đè vi-VN | đọc mã, chưa thử | rà cùng phần email |
| Chân màn đồng ý phủ lên nội dung khi thông báo lỗi rất dài | kiểm trình duyệt | theo dõi |
| Xóa bản ghi, gửi mã và xác minh mã đăng nhập chưa có giới hạn chờ | rà khi sửa 30/12 | phiếu riêng |
| Màn đồng ý: chỉ check-in đi kèm hỏng mà câu báo là “Chưa lưu được lựa chọn…” dù đồng ý đã lưu | rà độc lập 30/12 | **đã sửa 30/12** (câu Owner duyệt; chưa gộp `main`) |
| Đăng nhập bằng email chưa có tài khoản chỉ thấy câu chung “Chưa gửi được email xác minh…”, bấm lại không giúp được | rà độc lập 30/12 | **đã sửa 30/12** (câu Owner duyệt; chưa gộp `main`) |
| Câu báo giới hạn gửi email nói “cấu hình SMTP riêng để tiếp tục kiểm thử” với người học (`src/app/auth.ts`) | rà 30/12 | **đã sửa 30/12** (câu Owner duyệt; chưa gộp `main`) |
| Sau buổi tập, lỗi bắt đầu lưu có thể hiện mã `account_changed` / `backend_unavailable` (`src/practice/PracticeFlowScreen.tsx`) | rà độc lập 30/12 | phiếu riêng |
| Nút “Đổi email có xác minh” (Cá nhân → Bảo mật) bật ngược về Bảo mật ngay, vì `AuthSessionRouter` coi màn nhập email là màn đăng nhập (`src/Prototype.tsx`); màn đó cũng chỉ gửi mã đăng nhập, không đổi email | chạy thử trên trình duyệt 30/12 | phiếu riêng, cần Owner quyết: làm đổi email thật hay bỏ nút |

## Thấy khi kiểm web thật sau khi gộp PR 16 (24/12, chưa sửa)

- `staff.html` không nằm trong bản build web, nên `https://motchutyoga.magicpendigital.com/staff.html` trả 404. Nút "Mở trang xác minh" của thông báo xác minh hai bước (`src/classes/ClassTwoStepNotice.tsx`) trỏ vào đó; khu Owner mở bằng `/?workspace=owner`. PR 16 không đổi việc định tuyến này (chỉ thêm header).
- Gọi liên tiếp nhiều trang từ máy chủ đám mây, Vercel trả 403 kiểm tra chống bot (`x-vercel-mitigated: challenge`) cho `terms.html` và `privacy.html`; gọi lại sau đó được 200. Nên xem cấu hình Firewall của Vercel để trợ lý AI và công cụ tìm kiếm không bị chặn (chưa kiểm với bot thật).
