<!-- plan-template v1 -->
# Kế hoạch — tiêu đề tiếng Việt trên trang công khai

Trạng thái: đã duyệt (02/01/2027), code xong, đã mở PR, chưa gộp. Lập **trước khi sửa code**; đây cũng là phiếu tiếp nhận (intake) theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md). Kiểm bằng `npm run check:plan plans/active/2027-01-02-phong-tieu-de-trang-cong-khai.md`. Khi xong, cập nhật `PLAN.md`.

## 1. Mục tiêu
Tiêu đề các trang công khai hiện đủ dấu. Thấy 02/01/2027 trên web thật (Windows): "quyền", "cần" bị rời dấu huyền. Đã tái hiện 02/01 bằng Edge trên bản dựng: `privacy.html`, `terms.html`, `delete-account.html`, `404.html` khai `"Source Serif 4"` nhưng không nạp phông nào, nên rơi về Georgia (thiếu nhiều chữ có hai dấu) và một phần về Times New Roman. Bốn trang giới thiệu đã nạp phông từ `/fonts/` và hiện đúng.

## 2. Tiêu chí xong
- Bốn trang trên bản dựng kiểu Vercel vẽ tiêu đề bằng Source Serif 4 đóng sẵn trong repo, đủ dấu.
- Khi tệp phông không tải được, tiêu đề rơi về Times New Roman, vẫn đủ dấu (áp cả trang giới thiệu và trang bài đọc).
- Chữ pháp lý, phiên bản, ngày không đổi một ký tự.
- `npm run check:quick`, `npm run test:unit`, `npm run check:ios15` PASS.

## 3. Phạm vi sửa
- `public/privacy.html`, `public/terms.html`, `public/delete-account.html`, `public/404.html`: chỉ khối `<style>` (thêm `@font-face`, bỏ Georgia khỏi phông dự phòng).
- `api/_lib/readingWebPage.js`: chỉ bỏ Georgia khỏi phông dự phòng trong `STYLE`.
- Kiểm thử mới `tests/public-page-fonts.test.mjs`, thêm vào lệnh `test:public-pages` trong `package.json`; xoá ghi chú backlog `2027-01-02-chu-tieu-de-trang-phap-ly.md`; `PLAN.md`.
- Mức rủi ro cao nhất: R1 theo [review matrix](../../.claude/skills/mcy-change-review/references/review-matrix.md), vì chỉ đổi kiểu chữ trang tĩnh, không đụng dữ liệu, quyền hay luồng.
- Thiết kế (cổng [mcy-design-gate](../../.claude/skills/mcy-design-gate/SKILL.md)): miễn bản vẽ vì đưa về đúng phông thương hiệu trang đã khai, không đổi bố cục hay luồng. Phông nhìn thấy có đổi nên chờ Owner duyệt ảnh trước/sau (gửi 02/01/2027).
- Hiện trạng: commit 254cae66, không có tệp dở của người khác trong worktree; nhánh `claude/ios-privacy-copy` đang sửa chữ trong `privacy.html` và `delete-account.html` (dòng khác, ngoài khối `<style>`).

## 4. Cố ý không đụng
- Chữ trong trang, `content/public-pages/` và mã duyệt: `pageHash` bỏ khối `<style>` nên bản duyệt trang giới thiệu giữ nguyên.
- `scripts/copy-web-page-fonts.mjs`, `vercel.json`: đã chép đủ bốn tệp phông vào `/fonts/`.
- Dòng `.brand` trong trang pháp lý (`font:600 15px/1 inherit` không hợp lệ nên trình duyệt bỏ qua): không thuộc lỗi dấu, sửa sẽ đổi giao diện.
- Runtime được bảo vệ, ứng dụng, `player.html`, `tap/*.html` (không dùng phông này).

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| Web (Vercel) | Trang tải thêm tối đa 4 tệp phông, khoảng 54 KB, cùng tên miền | Người đọc chính sách, Google Play xem trang xóa tài khoản | `font-display:swap`; CSP `font-src 'self'` |
| Android/iOS | Trang tĩnh nằm trong gói nhưng không có `/fonts/` | Ứng dụng mở bản web, không mở bản trong gói | `LEGAL_WEB_ORIGIN` trong `src/screens/account/accountData.ts`; bản trong gói dùng Times New Roman |
| Đồng ý điều khoản | Không | Phiên bản/ngày trang phải khớp ứng dụng | Không đổi chữ; `tests/consent-policy.spec.ts` |
| iOS 15 | `@font-face`, `unicode-range` | Trang không trắng | Cú pháp cũ, đã dùng ở trang bài đọc; chạy `check:ios15` |

## 6. Bảo mật
- Không bí mật, không dữ liệu, không thư viện mới, không gọi máy chủ ngoài (phông tự phục vụ).

## 7. Hoàn tác
- Revert commit rồi gộp qua PR; không có dữ liệu hay migration.

## 8. Các bước
| Bước | Nội dung | Ai làm (agent/mca) | Cỡ |
|---|---|---|---|
| 1 | Tái hiện, ảnh trước/sau, kế hoạch | phiên này | S |
| 2 | Sửa năm tệp, thêm kiểm thử | phiên này | S |
| 3 | Dựng lại, chụp, chạy cổng, cập nhật PLAN.md, commit | phiên này | S |

## 9. Cách thử
1. Sau khi lên web: mở trang Quyền riêng tư trên máy Windows, đọc tiêu đề "Chính sách quyền riêng tư" và mục 1; dấu phải dính liền chữ.
2. Mở thêm trang Xóa tài khoản và một địa chỉ không tồn tại (trang 404).

## 10. Lệnh kiểm
- `npm run check:quick`
- `npm run test:unit`, `npm run check:ios15`
- Dựng như Vercel rồi đo phông Edge thực sự dùng cho tiêu đề.

## 11. Rủi ro còn lại
- Chưa thử trên iPhone, Android thật và Safari.
- Phông rộng hơn Georgia một chút nên vài tiêu đề xuống dòng khác trên điện thoại hẹp.

## 12. Cần duyệt
- Owner đã duyệt 02/01/2027 trong chat: "Duyệt, dùng Source Serif 4, lấy main mới rồi sửa đi."
- Đẩy nhánh và mở PR: Owner yêu cầu 02/01/2027. Gộp: chờ lệnh Owner.

## Progress
- [x] 1
- [x] 2
- [x] 3 — trên `main` mới (`8076e49c`, sau PR 61): `test:unit`, `check:ios15`, `test:sites` PASS; Playwright `web-not-found`, `account-deletion`, `consent-policy`, `consent-screen` 51/51 PASS (Edge); Edge đo tiêu đề bốn trang dùng Source Serif 4, bỏ `/fonts/` thì dùng Times New Roman; ngoài khối `<style>` không đổi.
