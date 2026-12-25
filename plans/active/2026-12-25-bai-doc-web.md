<!-- plan-template v1 -->
# Kế hoạch — Trang bài đọc trên web (`/bai-doc`)

Trạng thái: chờ duyệt. Mới có bản vẽ; chưa viết mã. Lập **trước khi sửa code**; đây cũng là phiếu tiếp nhận (intake) theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md).

## 1. Mục tiêu
Owner 24/12: đưa bài đọc lên web, giảng viên soạn đứng tên. Owner 25/12: "Vẽ trang bài đọc web". Người đọc đến từ tìm kiếm hoặc trợ lý AI đọc được bài ngay, biết ai soạn và khi nào dừng, rồi mở ứng dụng nếu muốn. Đây là phần bài đọc của S4, S5, S8 trong [kế hoạch SEO](../../docs/status/uiux-seo-review-2026-12-23/IMPLEMENTATION-PLAN.vi.md).

## 2. Tiêu chí xong
- Bài đã bật "Trên web công khai" có một trang `/bai-doc/<mã bài>` đọc được khi tắt JavaScript, có người soạn, hộp "Dừng khi cần", nhãn hình AI, một H1, một canonical, dữ liệu cấu trúc Article hợp lệ.
- Bài chưa bật, đã tắt, hoặc giảng viên đã rút đồng ý thì không có trang (404, không lập chỉ mục). Khi không có bài nào thì không có `/bai-doc` và sitemap không có địa chỉ bài.
- `npm run check:quick`, `npm run test:unit`, `npm run check:ios15` xanh.

## 3. Phạm vi sửa
- Dự kiến sau khi duyệt: công cụ dựng trang web (`scripts/` hoặc `api/`), `vercel.json`, `public/sitemap.xml`; `supabase/functions/_shared/readingPublication.ts`, `contentReview.ts`, thỏa thuận giảng viên; một migration cho công tắc "Trên web công khai"; `src/library/ReadingPublishScreen.tsx`; tests.
- Mức rủi ro cao nhất: R3 theo [review matrix](../../.claude/skills/mcy-change-review/references/review-matrix.md), vì có đồng ý của giảng viên, migration và xuất bản công khai.
- Thiết kế (cổng [mcy-design-gate](../../.claude/skills/mcy-design-gate/SKILL.md)): bảng BD-1 đến BD-4, [trang bài đọc trên web](https://claude.ai/artifact/Uxw44YQsBvUdCFffPfPcHg#page-bai-doc-web), vẽ 25/12, **chờ Owner duyệt**.
- Hiện trạng: commit `6a50390`, tệp đang dở của người khác: không; hành vi phải giữ: đọc bài trong ứng dụng, công tắc "Hiển thị cho học viên", ứng dụng bản cũ đọc được snapshot mới.

## 4. Cố ý không đụng
- Runtime được bảo vệ, `android/`, `ios/`: trang này chỉ có trên web.
- 14 bài đọc cũ đang tắt: không bật, không xóa.
- Chữ thỏa thuận giảng viên và `public/privacy.html`: chỉ đề xuất trên bản vẽ; sửa khi Owner duyệt chữ.

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| `/bai-doc`, `/bai-doc/<mã>` (mới) | trang chữ công khai | khách, máy tìm kiếm, trợ lý AI | bản vẽ BD-1, BD-2; test dựng trang |
| Bản công khai `reading-published` | thêm tên người soạn | ứng dụng đang đọc snapshot | `readingLibraryApi.ts` chỉ kiểm các trường nó dùng, trường thêm bị bỏ qua (đọc mã 25/12, chưa chạy thử) |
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
1. Mở [trang bản vẽ](https://claude.ai/artifact/Uxw44YQsBvUdCFffPfPcHg#page-bai-doc-web), xem BD-1 đến BD-3, trả lời 4 câu ở BD-4.

## 10. Lệnh kiểm
- `npm run check:quick`
- Sau khi viết mã: `npm run test:unit`, diễn tập PGlite, `npm run test:runtime` (spec liên quan), `npm run check:ios15`.

## 11. Rủi ro còn lại
- Chữ đồng ý chưa được tư vấn pháp lý.
- Tốc độ, trợ năng, iOS 15 của trang chưa đo vì chưa có trang.
- Đến khi có bài do giảng viên soạn, web chưa có bài nào.

## 12. Cần duyệt
- Câu 1: bố cục trang và công tắc "Trên web công khai" riêng, mặc định tắt (đề xuất: duyệt).
- Câu 2: tắt bài thì trang mất trong vài phút bằng một hàm máy chủ Vercel (đề xuất), thay cho dựng lúc xuất bản web như kế hoạch đã duyệt.
- Câu 3: thêm câu về bài đọc trên web vào phần B của thỏa thuận (đề xuất).
- Câu 4: thêm "Bài đọc mới" cho giảng viên (đề xuất) hay viết lại một bài cũ.
- Áp migration, triển khai Edge: mỗi việc cần Owner yêu cầu riêng.

## Progress
- [x] 1 (25/12)
- [ ] 2
- [ ] 3
- [ ] 4
- [ ] 5
