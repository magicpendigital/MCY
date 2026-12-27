<!-- plan-template v1 -->
# Kế hoạch — hệ thống nội dung truyền thông cảm xúc

Trạng thái: đang làm; Owner duyệt chiến lược và lô thử 27/12. Phiếu tiếp nhận theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md). Owner chấm lô 28/12: giữ 7/8, bỏ bài "đổi đời sau một đêm". Owner cho đẩy nhánh và mở PR 28/12; còn chờ Owner cho gộp.

## 1. Mục tiêu
Owner yêu cầu 26/12: học dự án nội dung đi trước, đối chiếu với chiến lược và người dùng MCY, rồi lập chiến lược marketing và chiến lược sản xuất nội dung tự động, đạt mục tiêu cảm xúc chứ không chỉ số lượng.

## 2. Tiêu chí xong
- Có [chiến lược](../../docs/marketing/MARKETING_STRATEGY.vi.md) và [thiết kế hệ thống](../../docs/marketing/CONTENT_SYSTEM.vi.md), Owner duyệt.
- Lô thử 8 bài: Owner thấy ≥6 bài "đúng là MCY".
- Script kiểm bắt hết lỗi cố ý cài vào.

## 3. Phạm vi sửa
- `docs/marketing/`, phiếu này, một dòng `PLAN.md`. Bài, ảnh, máy kiểm nằm ở kho git riêng trên máy Owner, ngoài repo này.
- Mức rủi ro cao nhất: R0 theo [review matrix](../../.claude/skills/mcy-change-review/references/review-matrix.md), vì chỉ là tài liệu, không đổi app.
- Thiết kế (cổng [mcy-design-gate](../../.claude/skills/mcy-design-gate/SKILL.md)): miễn: không đổi màn hình nào của app.
- Hiện trạng: commit `92169f3`, tệp đang dở của người khác: không.

## 4. Cố ý không đụng
- App, link `/tap/*`, đo lường: đang đóng băng tính năng.
- Bộ lời mời tester có sẵn: dùng lại, không viết bản thứ hai.
- Dự án đi trước: chỉ đọc.

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| Tài liệu truyền thông | Thêm mới | Owner, agent nội dung | Không có mã nào đọc `docs/marketing/` |
| App web/native, dữ liệu, iOS 15 | Không đổi | Người học | Không sửa `src/`, `public/`, `supabase/` |

## 6. Bảo mật
- Repo công khai: không ghi tên thật giảng viên, email, số liệu riêng hay chi tiết mật của dự án đi trước.
- Agent không giữ mật khẩu kênh, không đăng, không chi tiền, không nhắn khách.

## 7. Hoàn tác
- Hoàn lại commit tài liệu; không có gì chạy thật.

## 8. Các bước
| Bước | Nội dung | Ai làm | Cỡ |
|---|---|---|---|
| 1 | Nghiên cứu, viết hai tài liệu, vòng thử chữ | Claude | M |
| 2 | Owner duyệt và trả lời mục 12 | Owner | S |
| 3 | Repo riêng, sổ, script kiểm + bộ lỗi cố ý | Claude | M |
| 4 | Lô thử 8 bài | Claude + mca chấm | M |
| 5 | Owner chấm lô; sửa luật | Owner | S |

## 9. Cách thử
1. Đọc mục 1–4 của chiến lược, rồi bảng câu mẫu ở mục 6 của tài liệu hệ thống.
2. Đọc to từng câu; đánh dấu câu nào muốn gửi cho một người mình biết.

## 10. Lệnh kiểm
- `npm run check:plan`
- `npm run check:quick`

## 11. Rủi ro còn lại
- Người chấm mù là AI; chưa có phản ứng của người đọc thật.
- Link chưa thử trong trình duyệt của Zalo/Facebook.
- Link cổ-vai và toàn thân mở ra clip có tên mang nghĩa chữa bệnh ("cải thiện tình trạng cổ rùa", "cải thiện nội tiết tố", "trẻ hóa, đẹp da"; [phiếu PL-05](../../docs/release/PL05_OWNER_SHEET.vi.md) mục D6). Nên đổi tên trước khi đăng.
- Chưa có luật sư xem quy định quảng cáo và nhãn AI.

## 12. Cần duyệt
- Cảm xúc chủ đạo: "được phép dừng lại một chút, không thấy có lỗi".
- Nơi để bài nháp và số liệu: kho git riêng trên máy Owner, chưa đưa lên GitHub.
- Nhịp 2 bài/tuần, kênh đầu là Facebook và Zalo.
- Đẩy nhánh và mở PR: hai tài liệu sẽ thành công khai.

## Progress
- [x] 1
- [x] 2 (Owner, 27/12: "Duyệt, làm lô thử")
- [x] 3
- [x] 4
- [x] 5 (Owner, 28/12: "Giữ 7, bỏ bài 4"; đạt tiêu chí ≥6/8)
