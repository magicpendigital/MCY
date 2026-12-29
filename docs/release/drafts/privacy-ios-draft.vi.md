# Đề xuất: thêm iOS vào chính sách quyền riêng tư (CHỜ OWNER DUYỆT)

Soạn 30/12/2026 từ mã ở `main` `f374cfb5`. **Chưa áp vào trang nào**: `public/privacy.html` và `public/delete-account.html` lên mạng ngay khi gộp `main`. Đây là chữ rà soát, không phải ý kiến pháp lý.

## `public/privacy.html`

| # | Chỗ | Đang là | Đề xuất |
|---|---|---|---|
| 1 | Dòng dưới tiêu đề | Phiên bản 0.8 · cập nhật 28/12/2026 · áp dụng cho ứng dụng web và Android “Một chút yoga”. | Phiên bản 0.8 · cập nhật **(ngày áp)** · áp dụng cho ứng dụng web, Android và iPhone (iOS) “Một chút yoga”. |
| 2 | Mục 2, hàng Nhật ký đồng ý | kênh (web/Android) | kênh (web/Android/iOS) |
| 3 | Mục 4, thêm vào cuối dòng YouTube | (chưa có) | Trong ứng dụng iPhone, khi bạn nhấn Phát, ứng dụng mở trước một trang phát video trên motchutyoga.magicpendigital.com (máy chủ Vercel), rồi trang đó mới tải trình phát YouTube. Máy chủ đó thấy địa chỉ IP và loại thiết bị của bạn như khi bạn mở một trang web; mã video nằm sau dấu # trong địa chỉ nên không được gửi tới máy chủ. |
| 4 | Mục 5, gạch đầu dòng cuối | Xóa dữ liệu trang web trong trình duyệt, hoặc xóa dữ liệu ứng dụng / gỡ ứng dụng Android, xóa toàn bộ dữ liệu trên máy. | Xóa dữ liệu trang web trong trình duyệt, xóa dữ liệu ứng dụng hoặc gỡ ứng dụng Android, hoặc gỡ ứng dụng trên iPhone, sẽ xóa dữ liệu lưu trên máy. Trên iPhone, bản sao lưu điện thoại (iCloud hoặc máy tính) có thể còn giữ một bản; bạn quản lý bản sao lưu đó trong cài đặt của Apple. |
| 5 | Mục 4, thêm một dòng (tùy chọn) | (chưa có) | **Apple** — phân phối ứng dụng iPhone qua App Store và TestFlight. Nếu bạn dùng TestFlight hoặc cho phép iPhone chia sẻ dữ liệu chẩn đoán với nhà phát triển, Apple gửi cho chúng tôi báo cáo sự cố và góp ý bạn gửi qua TestFlight. |

## `public/delete-account.html`
Dòng dưới tiêu đề: "Dành cho người dùng ứng dụng web và Android" → "Dành cho người dùng ứng dụng web, Android và iPhone". Các bước xóa giống nhau, không đổi.

## Điều cần biết trước khi duyệt
- **Sao lưu iPhone (dòng 4).** Android đã tắt sao lưu (`allowBackup=false`); dự án iOS không có thiết lập tương đương, nên dữ liệu trong app (gồm check-in của khách và phiên đăng nhập) **có thể** nằm trong bản sao lưu của máy. Suy ra từ cách iOS hoạt động, **chưa kiểm trên iPhone**. Muốn loại khỏi sao lưu phải viết thêm mã gốc và thử trên máy: đề xuất chỉ ghi rõ trong chính sách ở bản 1.0.
- **Có cần phiên bản 0.9 và hỏi đồng ý lại không?** Đề xuất: **giữ 0.8**, đổi ngày (như lần thêm câu ngày 28/12), vì người đang dùng web và Android không bị thu thêm gì. Nếu bạn muốn 0.9 thì cần kế hoạch riêng (migration, mã, hỏi lại mọi người).
- **Khi áp**, sửa cùng lúc ngày `updated` ở `src/screens/consent/publicPolicyPages.ts` (màn đồng ý hiện ngày này; `tests/consent-policy.spec.ts` so hai nơi), rồi chạy `test:legal-pages` và spec đó.
- `terms.html` không nhắc nền tảng nào: không cần sửa.

**Trả lời một trong ba:** "Duyệt cả" · "Duyệt 1–4" (bỏ dòng Apple) · hoặc câu bạn muốn sửa.
