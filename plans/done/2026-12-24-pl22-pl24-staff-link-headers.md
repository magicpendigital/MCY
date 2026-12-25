<!-- plan-template v1 -->
# Kế hoạch — PL-22 liên kết cổng staff + PL-24 header bảo mật web

Trạng thái: đã duyệt (24/12, Owner: "Duyệt làm tiếp PL-22 và PL-24, rồi PL-17 và PL-23, PL-14 và PL-31"). Lập **trước khi sửa code**; đây cũng là phiếu tiếp nhận (intake) theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md). Khi xong, cập nhật `PLAN.md`.

## 1. Mục tiêu
PL-22: nút "Mở trang xác minh" ở thông báo xác minh hai bước đang trỏ `/staff.html`, địa chỉ này trả 404 trên web thật (`staff.html` không có trong bản build). Đổi sang địa chỉ chuẩn `/?workspace=owner`.
PL-24: web chỉ có `X-Content-Type-Options` và `noindex`. Thêm `Referrer-Policy`, chống nhúng khung cho khu staff và trang đăng nhập, CSP **chỉ báo cáo** (không chặn), và sửa chủ đề `mailto` của trang xóa tài khoản (đang không dấu). Nguồn: PL1 mục PL-22, PL-24; Owner duyệt 24/12.

## 2. Tiêu chí xong
- Không còn `href="/staff.html"` trong `src/`; có kiểm tự động chặn quay lại.
- `vercel.json` có: `Referrer-Policy: strict-origin-when-cross-origin` cho mọi trang; `X-Frame-Options: DENY` cho `/?workspace=…`, `/staff.html`, `/auth/callback`; `Content-Security-Policy-Report-Only` cho mọi trang (cho phép YouTube, `i.ytimg.com`, Supabase); `noindex` và `Cache-Control` immutable giữ nguyên.
- Test `web-share-seo` kiểm đúng giá trị từng header (chặt hơn trước, không nới).
- `mailto` của `delete-account.html` có chủ đề tiếng Việt có dấu, mã hóa UTF-8.
- `check:quick`, `test:unit`, `check:ios15`, các spec liên quan PASS; CI của PR xanh.

## 3. Phạm vi sửa
- `src/classes/ClassTwoStepNotice.tsx`, `tests/my-classes.spec.ts`, `vercel.json`, `tests/web-share-seo.test.mjs`, `public/delete-account.html`.
- Mức rủi ro cao nhất: R2 theo [review matrix](../../.claude/skills/mcy-change-review/references/review-matrix.md), vì header web ảnh hưởng YouTube và đăng nhập (chỉ ở chế độ báo cáo nên không chặn gì).
- Thiết kế (cổng [mcy-design-gate](../../.claude/skills/mcy-design-gate/SKILL.md)): miễn cho PL-24 (không đổi màn); PL-22 chỉ đổi địa chỉ nút, chữ nút và chữ thông báo giữ nguyên (chữ đã chốt 20/12).
- Hiện trạng: commit `bcc081a` + PR #23 (tài liệu); tệp đang dở của người khác: không; phải giữ: noindex cho staff và `/auth/callback`, hai rewrite, `Cache-Control` immutable cho `/assets`.

## 4. Cố ý không đụng
- Chữ huy hiệu staff ("Chưa có upload media hoặc publish" ở `teacher.tsx`, "STAGING"): chữ của Owner, cần Owner chốt; ghi ở mục 12.
- `vite.config.ts`, `scripts/prepare-sites-build.mjs` (runtime bảo vệ): không thêm `staff.html` vào bản build; sửa phía liên kết thay vì phía build.
- CSP chặn thật (enforce): chỉ sau khi xem báo cáo trên Preview và máy thật.

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| Nút "Mở trang xác minh" (Cá nhân → Lớp và nhận xét) | `href` | tài khoản staff chưa qua bước hai | spec `my-classes` đổi kỳ vọng; vẫn một liên kết, nút "Để sau" giữ |
| Mọi trang web | `Referrer-Policy` | YouTube nhúng cần Referer (có origin) | `strict-origin-when-cross-origin` là mặc định trình duyệt, không đổi hành vi |
| Khu staff, `/auth/callback` | `X-Frame-Options: DENY` | không ai nhúng khung các trang này; simulator `?mode=review` là cùng trang, không phải khung | tìm trong `src/` và `tests/`: không có iframe tới các địa chỉ này |
| Mọi trang | CSP chỉ báo cáo | không chặn gì; chỉ báo vào console | header là `Content-Security-Policy-Report-Only`, test kiểm tên header |
| Trang xóa tài khoản | chủ đề `mailto` | người học mở thư | chỉ đổi chủ đề thư soạn sẵn |

Xét: iOS 15 (header không đụng mã client), Android (Capacitor tải tệp cục bộ, không qua Vercel).

## 6. Bảo mật
- Không bí mật mới. CSP báo cáo không có `report-uri` nên không gửi dữ liệu ra ngoài.
- `X-Frame-Options: DENY` chống clickjacking trang đăng nhập staff.

## 7. Hoàn tác
- Xóa các mục header khỏi `vercel.json` rồi đẩy lại; không có dữ liệu hay migration.

## 8. Các bước
| Bước | Nội dung | Ai làm | Cỡ |
|---|---|---|---|
| 1 | Test fail trước: không còn `/staff.html` trong `src/`; header đúng giá trị | agent | S |
| 2 | Sửa `ClassTwoStepNotice.tsx` và spec | agent | S |
| 3 | Sửa `vercel.json`, test header | agent | M |
| 4 | Sửa chủ đề `mailto` | agent | S |
| 5 | Chạy cổng, PR nháp | agent | S |

## 9. Cách thử
1. Sau khi gộp và Vercel dựng xong: mở `https://motchutyoga.magicpendigital.com/` và chạy `curl -sI` xem header; mở thử video để chắc YouTube vẫn chạy và không có lỗi CSP (chỉ cảnh báo báo cáo).

## 10. Lệnh kiểm
- `npm run check:quick`, `node --test tests/web-share-seo.test.mjs`, `npm run test:unit`, `npm run check:ios15`.
- Playwright: `my-classes.spec.ts`.

## 11. Rủi ro còn lại
- Nút xác minh luôn trỏ khu Owner. Hiện chưa có giảng viên (Owner 24/12) nên đúng; khi có giảng viên, cần máy chủ trả vai trò trong lỗi 403 để chọn `teacher`/`owner` (ghi vào `plans/backlog`).
- CSP báo cáo có thể thiếu một nguồn thật (ví dụ ảnh đại diện giảng viên); chỉ thấy trên console Preview, chưa kiểm trên máy thật.
- Header chỉ có hiệu lực sau khi gộp và Vercel Preview dựng xong; chưa kiểm trên web thật.

## 12. Cần duyệt
- Đã có: làm PL-22 và PL-24 (Owner 24/12).
- Chờ Owner: chữ huy hiệu staff khớp hiện trạng (mục 4); gộp PR khi CI xanh.

## Progress
- [x] 1. Test fail trước
- [x] 2. PL-22
- [x] 3. PL-24 header
- [x] 4. mailto
- [x] 5. Cổng và PR (cổng cục bộ PASS; CI xanh, gộp PR 25 `d0da342` 24/12). Kiểm header trên Vercel Preview: CHƯA CHẠY (ghi ở `PLAN.md`)
