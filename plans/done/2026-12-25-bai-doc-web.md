<!-- plan-template v1 -->
# Kế hoạch — Trang bài đọc trên web (`/bai-doc`)

Trạng thái: Owner duyệt 25/12 (“Duyệt theo đề xuất”), **xong 26/12**: migration đã áp, Edge đã triển khai, PR 32 đã gộp (`d9231bb`); bước 5 làm theo phiếu riêng. Chuyển `plans/done/` ngày 29/12 theo yêu cầu Owner; việc còn lại (rà mục giảng viên trong `public/privacy.html` trước bài đầu tiên lên web) ghi ở PLAN.md mục 3. Lập **trước khi sửa code**; đây cũng là phiếu tiếp nhận (intake) theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md).

## 1. Mục tiêu
Owner 24/12: đưa bài đọc lên web, giảng viên soạn đứng tên. Owner 25/12: "Vẽ trang bài đọc web". Người đọc đến từ tìm kiếm hoặc trợ lý AI đọc được bài ngay, biết ai soạn và khi nào dừng, rồi mở ứng dụng nếu muốn. Đây là phần bài đọc của S4, S5, S8 trong [kế hoạch SEO](../../docs/status/uiux-seo-review-2026-12-23/IMPLEMENTATION-PLAN.vi.md).

## 2. Tiêu chí xong
- Bài đã bật "Trên web công khai" có một trang `/bai-doc/<mã bài>` đọc được khi tắt JavaScript, có người soạn, hộp "Dừng khi cần", nhãn hình AI, một H1, một canonical, dữ liệu cấu trúc Article hợp lệ.
- Bài chưa bật, đã tắt, hoặc giảng viên đã rút đồng ý thì không có trang (404, không lập chỉ mục). Khi không có bài nào thì không có `/bai-doc` và sitemap không có địa chỉ bài.
- `npm run check:quick`, `npm run test:unit`, `npm run check:ios15` xanh.

## 3. Phạm vi sửa
- Đã sửa: hàm Vercel `api/bai-doc.js` + `api/_lib/`, `vercel.json` (ba địa chỉ, chép phông khi dựng web), `public/robots.txt` (sitemap thứ hai, do hàm dựng; `public/sitemap.xml` giữ nguyên), hàm Edge công khai mới `reading-web`, `contentReview.ts`, thỏa thuận giảng viên 0.2, migration `20261225180000_reading_web_publication.sql`, `src/library/ReadingPublishScreen.tsx`, tests. `readingPublication.ts` không đổi: danh sách web tính trực tiếp mỗi lần đọc.
- Mức rủi ro cao nhất: R3 theo [review matrix](../../.claude/skills/mcy-change-review/references/review-matrix.md), vì có đồng ý của giảng viên, migration và xuất bản công khai.
- Thiết kế (cổng [mcy-design-gate](../../.claude/skills/mcy-design-gate/SKILL.md)): bảng BD-1 đến BD-4, [trang bài đọc trên web](https://claude.ai/artifact/Uxw44YQsBvUdCFffPfPcHg#page-bai-doc-web), vẽ 25/12, **Owner duyệt 25/12**.
- Hiện trạng: commit `6a50390`, tệp đang dở của người khác: không; hành vi phải giữ: đọc bài trong ứng dụng, công tắc "Hiển thị cho học viên", ứng dụng bản cũ đọc được snapshot mới.

## 4. Cố ý không đụng
- Runtime được bảo vệ, `android/`, `ios/`: trang này chỉ có trên web.
- 14 bài đọc cũ đang tắt: không bật, không xóa.
- Chữ thỏa thuận giảng viên và `public/privacy.html`: chỉ đề xuất trên bản vẽ; sửa khi Owner duyệt chữ.

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| `/bai-doc`, `/bai-doc/<mã>` (mới) | trang chữ công khai | khách, máy tìm kiếm, trợ lý AI | bản vẽ BD-1, BD-2; test dựng trang |
| Bản công khai `reading-published` | không đổi; tên người soạn chỉ nằm trong `reading-web` | ứng dụng đang đọc snapshot | không sửa `readingPublication.ts` |
| `reading-web` (mới, công khai, chỉ GET) | hàm không đòi đăng nhập thứ tư | ai cũng gọi được | chỉ trả điều trang đã hiện; nhớ tạm 30 giây; `tests/invite-open.test.mjs` cập nhật danh sách |
| "Hiển thị cho học viên" | công tắc thứ hai, mặc định tắt | Owner | BD-3 |
| Thỏa thuận giảng viên | câu mới ở phần B, phiên bản mới | giảng viên được hỏi đồng ý lại | phần A ghi "chỉ trong ứng dụng và trang giảng viên" (`teacherMediaAgreementContract.ts`) |
| Soạn bài đọc | hôm nay giảng viên chỉ sửa bài có sẵn | giảng viên | migration `20261130021317` từ chối tạo mới; "Bài đọc mới" cần bản vẽ riêng (câu 4) |

## 6. Bảo mật
- Chỉ dùng dữ liệu đã công khai cộng tên người soạn; không khóa bí mật, không dữ liệu học viên.
- Chữ bài là đầu vào không tin cậy khi ghép HTML: phải mã hóa; giữ chặn câu nội bộ.
- Công tắc web kiểm ở máy chủ (vai Owner, đồng ý phần B còn hiệu lực), không chỉ ở giao diện.
- Không thư viện mới.

## 7. Hoàn tác
- Tắt công tắc "Trên web công khai" của bài. Gỡ cả tính năng: bỏ công cụ dựng trang và luật địa chỉ rồi triển khai lại. Bản đã bị máy tìm kiếm hay người khác sao chép có thể còn.

## 8. Các bước
| Bước | Nội dung | Ai làm (agent/mca) | Cỡ |
|---|---|---|---|
| 1 | Bản vẽ BD-1 đến BD-4 | agent | S |
| 2 | Owner duyệt và trả lời 4 câu | Owner | — |
| 3 | Đồng ý và công tắc web (migration, Edge, màn Owner) | agent | M |
| 4 | Dựng trang, sitemap, test | agent | M |
| 5 | "Bài đọc mới" cho giảng viên, nếu chọn (vẽ và phiếu riêng) | agent | L |

## 9. Cách thử
1. Sau khi bật theo mục 13 và có bài do giảng viên soạn: vào Cá nhân → Hiển thị cho học viên, bật “Trong ứng dụng”, rồi “Trên web công khai”, bấm “Xem trang”.
2. Tắt công tắc web; khoảng 5 phút sau địa chỉ đó báo “không còn hiển thị”.

## 10. Lệnh kiểm
- `npm run check:quick`
- Sau khi viết mã: `npm run test:unit`, diễn tập PGlite, `npm run test:runtime` (spec liên quan), `npm run check:ios15`.

## 11. Rủi ro còn lại
- Chữ đồng ý chưa được tư vấn pháp lý.
- Tốc độ, trợ năng, iOS 15 của trang chưa đo vì chưa có trang.
- Đến khi có bài do giảng viên soạn, web chưa có bài nào.
- Công tắc web theo bài, không theo bản: bật/tắt một bản mới trong ứng dụng thì bản cũ rời web. Giảng viên rút đồng ý thì trang tắt hẳn, Owner phải bật lại (cùng quy tắc với nội dung đã gỡ khỏi ứng dụng). Giảng viên bị ngưng hoạt động rồi mở lại thì trang hiện lại.
- Trang đã bật bị gỡ sau tối đa khoảng 5 phút (bộ nhớ CDN 270 giây + 30 giây).
- `reading-web` không có giới hạn tần suất riêng ngoài bộ nhớ 30 giây.

## 12. Cần duyệt
**Owner duyệt cả bốn câu theo đề xuất, 25/12 (“Duyệt theo đề xuất”).**

- Câu 1: bố cục trang và công tắc "Trên web công khai" riêng, mặc định tắt (đề xuất: duyệt).
- Câu 2: tắt bài thì trang mất trong vài phút bằng một hàm máy chủ Vercel (đề xuất), thay cho dựng lúc xuất bản web như kế hoạch đã duyệt.
- Câu 3: thêm câu về bài đọc trên web vào phần B của thỏa thuận (đề xuất).
- Câu 4: thêm "Bài đọc mới" cho giảng viên (đề xuất) hay viết lại một bài cũ.
- 4 chỉnh sửa bổ sung trên bản vẽ, Owner duyệt 25/12 (“Duyệt chỉnh sửa”); mã đối chiếu và sửa 26/12: lối “Mở ứng dụng” ở đầu trang bài trên điện thoại (từ 360 px), nhãn hình như trong ứng dụng, thứ tự lý do khi công tắc mờ (ứng dụng → đồng ý → tên), chữ khi giảng viên rút đồng ý.
- Áp migration, triển khai Edge, gộp: **Owner yêu cầu cả ba ngày 26/12** (gộp khi CI xanh). **Đã làm đủ ngày 26/12** (mục Progress).

## 13. Thứ tự bật (làm liền một lượt)
1. Áp migration (nay là `20261226083959`) lên staging (đọc lại quyền, đổi tên tệp theo phiên bản remote).
2. Triển khai Edge `teacher-control-plane`, `owner-control-plane`, `teacher-collaboration`, `reading-web`.
3. Gộp PR 32 (web cập nhật). Giữa bước 1 và 3 màn thỏa thuận giảng viên báo chưa tải được; học viên không bị ảnh hưởng.

Không làm riêng bước nào: Edge mới trên CSDL cũ cũng so sai bản thỏa thuận (503 `agreement_text_unavailable`), nên chỉ bắt đầu bước 1 khi bước 2 chạy được ngay.

Ngay trước bước 1: đếm lại bản ghi đồng ý (25/12 là 0). Nếu đã có, giảng viên đó phải đồng ý lại sau bước 3.

Trước bài đầu tiên lên web: rà mục giảng viên trong `public/privacy.html` (Owner ra lệnh riêng).

## Progress
- 26/12: áp migration (remote `20261226083959`, nội dung khớp md5; bản thỏa thuận hiện hành 0.2; 0 bản ghi đồng ý), Owner triển khai `owner-control-plane` v60, `teacher-control-plane` v20, `teacher-collaboration` v21, `reading-web` v1, gộp PR 32 (`d9231bb`). Gọi không đăng nhập: ba hàm 401, `reading-web` 200 danh sách rỗng.
- [x] 1 (25/12)
- [x] 2 (25/12)
- [x] 3 (25/12, chưa áp)
- [x] 4 (25/12)
- [x] 5 (làm theo phiếu [Bài đọc mới](../active/2026-12-26-bai-doc-moi-giang-vien.md), đã đưa vào dùng 27–28/12)
