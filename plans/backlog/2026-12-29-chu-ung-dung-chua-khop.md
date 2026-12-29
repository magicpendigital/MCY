# Hai câu trong ứng dụng chưa khớp cách ứng dụng chạy

Phát hiện 29/12 khi rà độc lập 4 trang giới thiệu web. Chữ Owner đã duyệt thì không tự sửa; cần Owner quyết.

1. `discover.courseNote` (`src/i18n/discover.ts`, hiện ở Khám phá): “Video chỉ kết nối với YouTube khi bạn nhấn Phát.” Ảnh xem trước được tải từ `i.ytimg.com` khi danh sách bài hiện ra, trước khi nhấn Phát (`src/courses/lessonThumbnail.ts`; `public/privacy.html` đã nói đúng).
2. `programme.end.honest` (`src/i18n/programme.ts`): “Đã tập” nghĩa là “bạn đã xem hết cả hai bài”. Khi trình phát YouTube không báo được, nút “Bài tiếp” / “Xong chuỗi” cũng được tính (`src/screens/chut/ChutSequenceScreen.tsx`).

Đề xuất chữ: lấy đúng hai câu đã sửa trên trang web (`content/public-pages/tro-giup.json`, `7-ngay-lam-quen.json`) sau khi Owner xác nhận.
