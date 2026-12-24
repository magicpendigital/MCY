<!-- plan-template v1 -->
# Kế hoạch — Đợt 1: viết mã theo bản vẽ đã duyệt

Trạng thái: đã duyệt (24/12/2026). Owner trả lời trong chat: "Duyệt đợt 1 theo đề xuất" (các câu A1–H4 trên bảng D1-0). Lập trước khi sửa mã theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md).

## 1. Mục tiêu
Sửa lỗi và chữ của đợt 1 cho người học và khách: không mất ghi chép (U1, U2), Back Android đúng (U5), lối đi sau "Khó chịu hơn" và Hành trình (U6), chữ không bị cắt (U3), màn đồng ý mở đọc được (U4), bớt chữ thừa (U7), chữ và nút đủ lớn (U8), link web có ảnh và 404 (S1), trang nhân sự không bị tìm thấy (S2).

## 2. Tiêu chí xong
- Mỗi màn khớp bảng vẽ D1-1 đến D1-9; chỗ buộc phải khác được ghi ở mục 11.
- Mỗi lỗi có kiểm tự động fail trước, pass sau.
- `npm run check:quick`, `npm run test:unit`, `npm run check:ios15`, `npm run test:runtime` PASS trên cùng commit; CI của PR xanh.
- Một agent không viết mã rà diff; không còn phát hiện nghiêm trọng.

## 3. Phạm vi sửa
- `src/` (màn người học), `tests/`, `public/` (ảnh, biểu tượng, 404, robots, sitemap), `index.html`, `vercel.json`, `scripts/` khi cần.
- Mức rủi ro cao nhất: R3 theo [review matrix](../../.claude/skills/mcy-change-review/references/review-matrix.md), vì U4 đụng màn đồng ý.
- Thiết kế (cổng [mcy-design-gate](../../.claude/skills/mcy-design-gate/SKILL.md)): [trang "Đợt 1"](https://claude.ai/artifact/Uxw44YQsBvUdCFffPfPcHg#page-dot1-sua-loi), D1-1 đến D1-9, Owner duyệt 24/12. Bảng bổ sung D1-3b (câu C3, liên kết đau sau video khóa học): Owner duyệt 24/12, "Duyệt D1-3b theo đề xuất". S2 không có gì để nhìn (cấu hình máy chủ web).
- Hiện trạng: commit cf05ea4, không có tệp dở của người khác; phải giữ: luồng khách 3 chạm, đồng ý ép ở máy chủ, iOS 15.

## 4. Cố ý không đụng
- U9 (thay bài cần vòng): chờ Owner hoặc giảng viên xem 4 video (câu D1).
- Mã phiên bản điều khoản, migration, dòng "điều khoản đã cập nhật" (E1, E4): Owner chưa xác nhận bản 0.8 và 0.2.
- `privacy.html`, `terms.html`: chữ chờ Owner ký riêng. Câu cho U1 chỉ soạn nháp ở mục 12.
- Vẽ lại dấu trên ảnh link mời (H4), đổi thứ tự mục an toàn (F5).
- Tệp runtime bảo vệ, Supabase, Android, iOS, giảng viên và Owner workspace.

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| Check-in, phản hồi sau video | Lưu trên máy cho khách; "Xem bài học" lưu trước | Khách, người đăng nhập; không lưu hai lần, không ghi khi chưa đồng ý | Kiểm Playwright theo luồng |
| Điều hướng | Back Android, mũi tên ← giữa chuỗi | Mọi người dùng Android; web không đổi | Kiểm đơn vị và Playwright; máy thật CHƯA CHẠY |
| Màn đồng ý | Liên kết, bớt câu, ẩn thẻ AI và tin nội dung | Người mới và người đã bật (vẫn rút được) | Kiểm Playwright |
| Chữ, CSS | Cỡ chữ, chữ bị cắt, chữ thừa | iOS 15, màn 320 px | Đo tự động, check:ios15 |
| Web | robots, sitemap, 404, thẻ link, noindex | Đăng nhập và link `/tap` phải vẫn chạy | Kiểm trên bản dựng; thử Preview |

## 6. Bảo mật
- Không thêm thư viện, không thêm lời gọi mạng, không đổi quyền hay schema.
- Ghi chép của khách ở lại trên máy. Trang 404 và thẻ link không chứa dữ liệu người dùng.
- Không đẩy `main`, không deploy Production, không tải Play.

## 7. Hoàn tác
- Revert commit hoặc PR. Ghi chép đã lưu trên máy vẫn đọc được bằng bản cũ (cần kiểm khi viết U1).

## 8. Các bước
| Bước | Nội dung | Ai làm (agent/mca) | Cỡ |
|---|---|---|---|
| 1 | U1, U2, U5, U6, C3 | Opus, effort cao, worktree riêng | L |
| 2 | U3, U4, U7, U8 | Opus, effort cao, worktree riêng | L |
| 3 | S1, S2 | Opus, effort cao, worktree riêng | M |
| 4 | Gộp, chạy đủ cổng | điều phối | M |
| 5 | Rà độc lập và kiểm thử, sửa lỗi | Opus rà, Sonnet kiểm | M |
| 6 | Đẩy, cập nhật PR và PLAN, báo cáo | điều phối | S |

## 9. Cách thử
1. Mở bản Preview của PR trên điện thoại.
2. Khách: check-in, chọn "Xem bài học", mở Hành trình thấy bản ghi.
3. Xem một bài, ghi cảm nhận, tải lại app, bản ghi còn.
4. Mở `/khong-co-trang-nay` thấy trang 404 có nút về trang chủ.

## 10. Lệnh kiểm
- `npm run check:quick`
- `npm run test:unit`
- `npm run check:ios15`
- `npm run test:runtime`

## 11. Rủi ro còn lại
- Back Android, iOS 15.0 thật và xem trước link trên Zalo, Facebook chỉ chứng minh được trên thiết bị và dịch vụ thật.
- Header của `vercel.json` (noindex, cache), trang 404 và rewrite chưa kiểm trên Preview. Cần xem riêng: cache `immutable` có áp cả cho 404 của tệp đã băm bị thiếu không.
- Nút trên màn đồng ý còn ghi "phiên bản 0.1", trong khi liên kết mở điều khoản 0.2 và quyền riêng tư 0.8 (chờ E1).
- "Đổi vùng" và cử chỉ vuốt cạnh trong app vẫn bỏ buổi đã xong một bài (vuốt nằm trong tệp runtime bảo vệ).
- Màn đồng bộ có thể báo "đã lưu trên máy" khi bộ nhớ bị chặn (có từ trước).
- Ở 320 × 568, liên kết đau sau video có thể nằm một phần sau chân màn cho tới khi cuộn.

Lựa chọn khi viết mã, Owner có thể đổi:
- Câu trả lời sau video của khách được đếm vào "Tuần này".
- Đăng nhập xong thì bỏ check-in nháp mà khách đã lưu trên máy, để không ghi nhầm vào tài khoản.
- Lưu vào tài khoản quá 8 giây thì coi là chưa lưu và cho đi tiếp; lỗi nào cũng báo "Kiểm tra mạng rồi thử lại", không hiện mã lỗi.

## 12. Cần duyệt
- Câu thêm vào trang quyền riêng tư cho U1 (**Owner duyệt 24/12, đã đưa vào `public/privacy.html`**), mục 1, sau "Check-in khi chưa đăng nhập": "**Phản hồi sau bài video khi chưa đăng nhập**: tên bài, mức cảm nhận chung, và vùng cơ thể kèm ghi chú của vùng nếu bạn chọn. Phần “Muốn nói thêm?” và nhịp buổi không được lưu lại sau khi đóng ứng dụng." Dòng nói về xoá ở mục 5 cũng nêu thêm "phản hồi sau bài video".
- Gộp PR vào `main`: Owner yêu cầu 24/12 ("Gộp PR 16 vào main luôn").

### Owner trả lời sau báo cáo đợt 1 (chat, 24/12/2026)

| Việc | Trả lời | Làm ở đâu |
|---|---|---|
| Gộp PR 16 | "Gộp PR 16 vào main luôn" | PR này |
| Câu thêm vào trang quyền riêng tư | Đồng ý | PR này |
| Điều khoản 0.2, quyền riêng tư 0.8 (E1) | Đồng ý | PR sau: đổi mã phiên bản, cần migration; áp lên staging cần Owner yêu cầu riêng |
| Thay bài cần vòng (D1) | "Theo phương án đề xuất" (phương án A). Chưa ai xác nhận đã xem video | PR sau |
| Thêm vào màn hình chính cho bản web | Có làm | PR sau |
| Câu 4–8 mục 6 kế hoạch triển khai | Theo phương án đề xuất | PR sau; câu 7 bảng không có đề xuất, cần hỏi lại |

## Progress
- [x] 1 U1, U2, U5, U6
- [x] 2 U3, U4, U7, U8
- [x] 3 S1, S2
- [x] 4 Gộp và chạy đủ cổng
- [x] 5 Rà độc lập, kiểm thử
- [x] 6 Đẩy và báo cáo

**Gộp với PR 19 (24/12).** `main` đã có phần 1 của PL-03 (cùng bản vẽ D1-6) nên màn đồng ý theo PR 19: hai liên kết kèm số phiên bản, chữ nút "Tôi đã đọc và đồng ý…" / "Đã đồng ý" (khác chữ "phiên bản 0.1" trên bản vẽ; Owner chọn trong phiên PL-03). Giữ của đợt 1: chân màn đồng ý không tràn, ẩn khung nháp khi nháp không có gì để lưu, nút "Rút đồng ý" cho thẻ đang bật, thẻ AI và tin vẫn hiện khi máy chủ ghi là đang bật. Ngày trang quyền riêng tư trong `publicPolicyPages.ts` đổi thành 24/12/2026.

**Gộp với PR 20 (24/12).** PR 20 (PL-03 phần 2) đã đổi mã đồng ý sang 0.2/0.8, áp staging và sửa màn Cá nhân → Quyền riêng tư (D1-6 mục 3); màn đó theo PR 20. Giữ thêm của đợt 1: hàng "Email cập nhật nội dung" ở Nhắc tập chỉ hiện khi đang bật (cùng cách với màn Quyền riêng tư), đổi lựa chọn tin cũng đổi `emailUpdates`. Bỏ `PublicTextLinks` (không còn nơi dùng).
