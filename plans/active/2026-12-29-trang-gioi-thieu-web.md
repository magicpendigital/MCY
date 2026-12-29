<!-- plan-template v1 -->
# Kế hoạch — 4 trang giới thiệu trên web và cổng duyệt nội dung (S4–S6)

Trạng thái: đã duyệt (29/12/2026, chat: “Duyệt TB, gộp PR 50”). Lập **trước khi sửa code**; đây cũng là phiếu tiếp nhận (intake) theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md).

## 1. Mục tiêu
Người tìm kiếm và trợ lý AI đọc được 4 trang chữ thật (giới thiệu, 7 ngày làm quen, an toàn khi tập, trợ giúp) khi không chạy JavaScript; không trang nào ra công khai khi Owner chưa tự duyệt đúng chữ đó. Nguồn: [kế hoạch triển khai](../../docs/status/uiux-seo-review-2026-12-23/IMPLEMENTATION-PLAN.vi.md) S4–S6.

## 2. Tiêu chí xong
- Bản xem thử của nhánh hiện đủ 4 trang kèm dải “BẢN NHÁP”, mã duyệt và `noindex`.
- Bản dựng của `main` chỉ có trang mà mã trong `content/public-pages/approvals.json` khớp; sitemap chỉ thêm các trang đó.
- Mỗi trang: một H1, một canonical, JSON-LD đọc được, không script chạy, ít nhất 250 từ, không liên kết gãy, không từ cấm.
- `npm run check:quick`, `npm run test:unit`, `npm run check:ios15`, CI xanh.

## 3. Phạm vi sửa
- `content/public-pages/` (chữ, tệp duyệt, hướng dẫn), `scripts/build-public-pages.mjs`, `scripts/lib/publicPages.mjs`, `vercel.json` (lệnh dựng, 4 địa chỉ), `api/_lib/readingWebPage.js` (chỉ xuất lại kiểu chữ dùng chung), `tests/public-pages.test.mjs`, `tests/web-share-seo.test.mjs` (danh sách địa chỉ), `scripts/run-suite.mjs`, `package.json` (một lệnh test).
- Mức rủi ro cao nhất: R3 theo [review matrix](../../.claude/skills/mcy-change-review/references/review-matrix.md), vì là cổng đưa chữ ra công khai.
- Thiết kế (cổng [mcy-design-gate](../../.claude/skills/mcy-design-gate/SKILL.md)): [TB-1…TB-3](https://claude.ai/artifact/Uxw44YQsBvUdCFffPfPcHg#page-trang-tinh-bac-b), Owner duyệt 29/12.
- Hiện trạng: sau PR 50; tệp đang dở của người khác: không; hành vi phải giữ: ứng dụng, trang bài đọc, các địa chỉ đang công khai, APK không đổi.

## 4. Cố ý không đụng
- Runtime được bảo vệ, `android/`, `ios/`: trang chỉ có ở bản dựng web. Trong `src/` chỉ đổi hai câu chữ dưới đây.
- Thêm theo lệnh Owner 29/12 (“Sửa 2 câu sai cùng kiểu ở mục Khám phá và Chương trình 7 ngày”): `discover.courseNote` và `programme.end.honest` (`src/i18n/`), lấy đúng chữ đã sửa trên trang web (bản tiếng Anh dịch theo), kèm hai bài kiểm trình duyệt đang giữ câu cũ.
- `public/sitemap.xml` và `robots.txt` trong kho: script chỉ thêm vào bản dựng trong `dist/`.
- Nút mở thẳng “ngày 1” trong ứng dụng: Owner duyệt làm sau.

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| `/gioi-thieu`, `/7-ngay-lam-quen`, `/an-toan-khi-tap`, `/tro-giup` | Trang tĩnh mới | Khách, máy tìm kiếm, trợ lý AI | `tests/public-pages.test.mjs`, bản xem thử |
| Lệnh dựng web Vercel | Thêm một bước; đọc danh mục công khai để đối chiếu số phút | Web đang chạy: một trang lỗi chỉ bị bỏ, không làm hỏng bản dựng | test dựng không mạng |
| `/bai-doc` | Không đổi chữ hay kiểu; chỉ xuất hằng số | Người đọc bài | `tests/reading-web.test.mjs` |
| APK, iOS | Trang mới không vào; hai câu chữ trong ứng dụng đổi ở lần phát hành sau | Người học ở Khám phá và cuối ngày chương trình | `tests/learner-ux.spec.ts`, `tests/programme.spec.ts` |

## 6. Bảo mật
- Chỉ đọc tệp trong kho và `manifest.json` công khai; không khóa bí mật, không biểu mẫu, không cookie, không đo lường, không thư viện mới.
- Mọi chữ được mã hóa khi ghép HTML.
- Agent không ghi mã vào `approvals.json`. Máy không biết ai sửa tệp đó; Owner nhìn thấy trong PR.

## 7. Hoàn tác
- Xóa dòng của trang trong `approvals.json` rồi gộp: trang và dòng sitemap mất ở lần dựng sau. Bản đã bị máy khác sao chép có thể còn.

## 8. Các bước
| Bước | Nội dung | Ai làm (agent/mca) | Cỡ |
|---|---|---|---|
| 1 | Chữ 4 trang, tệp duyệt rỗng, hàm dựng và kiểm | agent điều phối | M |
| 2 | Test, ảnh chụp điện thoại và máy tính | agent điều phối | S |
| 3 | Rà độc lập (R3), sửa | sub-agent | S |
| 4 | PR nháp, xem bản xem thử của Vercel | agent điều phối | S |
| 5 | Owner đọc và tự duyệt từng trang | Owner | — |

## 9. Cách thử
1. Mở bản xem thử của PR, thêm `/gioi-thieu` (và 3 địa chỉ kia) vào cuối địa chỉ.
2. Trang nào đọc ổn thì chép mã ở dải “BẢN NHÁP” vào `approvals.json` theo `content/public-pages/README.md`.

## 10. Lệnh kiểm
- `npm run check:quick`
- `npm run test:unit`, `npm run check:ios15`, `npm run test:sites`

## 11. Rủi ro còn lại
- Chữ an toàn chưa được người có chuyên môn y tế đọc (Owner giữ lại chưa duyệt đăng cho tới khi có).
- Chưa đo tốc độ, trình đọc màn hình và iOS 15 trên máy thật.
- Chỉ sửa kiểu (màu, cỡ chữ) không làm mất duyệt; sửa chữ, liên kết, khung trang hay dữ liệu cho máy tìm kiếm thì mất.
- Tên giảng viên một chữ không được máy chặn; Owner đọc chữ trước khi duyệt.
- Rà độc lập (R3, 29/12): sửa 7 chỗ chữ mâu thuẫn với ứng dụng (Owner xác nhận 29/12: “Xác nhận 7 chỗ chữ”), mã duyệt tính trên trang đã dựng, lỗi dựng trang không chặn đăng ứng dụng.

## 12. Cần duyệt
- Đẩy nhánh và mở PR nháp: theo yêu cầu làm nốt việc trong đợt (29/12). Gộp: Owner yêu cầu 29/12 (“Merge PR 51, push”).
- Duyệt đăng từng trang: chỉ Owner.

## Progress
- [x] 1
- [x] 2
- [x] 3
- [x] 4
- [ ] 5
