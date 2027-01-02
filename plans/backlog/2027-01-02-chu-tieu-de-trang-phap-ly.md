# Tiêu đề trang pháp lý tách dấu tiếng Việt

Thấy ngày 02/01/2027 trên web thật `motchutyoga.magicpendigital.com/privacy.html` (trình duyệt trong app, Windows): "quyền", "cần" ở tiêu đề hiện dấu huyền rời khỏi chữ. Lỗi có sẵn, không do việc thêm chữ iOS.

- Nguyên nhân thấy được: CSS trong trang khai `"Source Serif 4", Georgia, …` nhưng trang không nạp phông nào (`document.fonts` rỗng), nên rơi về Georgia.
- Cần xem cả `terms.html`, `delete-account.html` và các trang do `scripts/build-public-pages.mjs` dựng.
- Hướng sửa: nạp phông Source Serif 4 đã đóng sẵn trong app (có subset tiếng Việt), hoặc đổi sang phông hệ thống đủ dấu. Đổi cái người dùng thấy: qua cổng thiết kế.
- CHƯA KIỂM: iPhone, Android.
