# Trang giới thiệu trên web — chữ và phiếu duyệt

Bốn trang: `gioi-thieu`, `7-ngay-lam-quen`, `an-toan-khi-tap`, `tro-giup`. Mỗi trang một tệp chữ `.json` trong thư mục này. Bản vẽ Owner duyệt 29/12/2026: TB-1…TB-3 trên bảng thiết kế.

## Owner duyệt đăng một trang

1. Mở bản xem thử của một PR, thêm địa chỉ trang vào cuối (ví dụ `/tro-giup`) và đọc hết.
2. Chép “Mã duyệt” ở dải “BẢN NHÁP” đầu trang.
3. Trên GitHub, mở `approvals.json` và thêm dòng cho đúng trang đó, với ngày duyệt:

```json
{
  "tro-giup": { "sha256": "dán mã vào đây", "date": "2027-01-02" }
}
```

4. Gộp vào `main`. Trang lên web ở lần dựng sau và có trong `sitemap.xml`.

**Chỉ Owner ghi `approvals.json`.** Agent và người khác không thêm, sửa mã thay Owner. Máy không biết ai sửa tệp này; hãy xem nó trong PR trước khi gộp.

## Khi nào phải duyệt lại

Mã tính trên trang đã dựng: chữ, liên kết, đầu trang, chân trang, email hỗ trợ và dữ liệu cho máy tìm kiếm. Đổi một trong số đó (kể cả do sửa mã dựng trang) thì kiểm tự động báo đỏ cho tới khi Owner duyệt mã mới hoặc bỏ dòng cũ. Chỉ đổi kiểu (màu, cỡ chữ, khoảng cách) thì không.

Nếu `approvals.json` gõ sai, ứng dụng vẫn được đăng nhưng không trang giới thiệu nào được dựng; kiểm tự động báo đỏ.

## Gỡ một trang

Xóa dòng của trang trong `approvals.json` rồi gộp.

## Trang 7 ngày

Số phút trong tệp được đối chiếu với danh mục đang công khai lúc dựng web. Ngày nào khác thì ngày đó chỉ ghi “2 bài”; xem dòng `public pages:` trong nhật ký dựng.
