# Backlog — `fetchManifest` / `loadCatalog` không có giới hạn thời gian

Nguồn: QC Chút lớp 1 (3/12). Lỗi có từ trước, ngoài phạm vi CL1, chưa sửa.

- Hiện tượng: khi mạng chậm hoặc treo, chip Chút, màn chuỗi và Khám phá đứng ở "Đang mở bài học…" / "Đang mở thư viện bài học…" cho tới khi yêu cầu tự hỏng, dù bản danh mục đóng gói sẵn vẫn dùng được. Trong Playwright trên Windows, DNS của `mcy-playwright.invalid` có lúc mất khoảng 21 giây (đo ở cả b93b31c lẫn nhánh CL1).
- Hướng sửa đề xuất: giới hạn thời gian qua wrapper trong `src/compat` (không dùng `AbortSignal.timeout`: iOS 15, INC-001), rồi rơi về danh mục đóng gói sẵn.
- Test: các spec learner-ux còn lại nên dùng chung bước trả 404 cho `**/content-published/manifest.json` như `chut-slice1`, `share-card`, `invite-link`; hiện `learner-ux.spec.ts` dòng 674 còn đỏ theo tải máy.
- Cần: kế hoạch riêng (chạm vùng Learner app, R2) trước khi sửa mã.
