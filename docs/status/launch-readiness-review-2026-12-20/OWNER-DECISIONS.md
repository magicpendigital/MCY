# Ghi nhận trả lời Owner cho OD-01…OD-15 (20/12/2026)

**Lời Owner (chat, 20/12/2026):**
1. "Theo phương án đề xuất của cả 15 câu từ OD-01 đến OD-15." → áp cho câu có phương án được PL1/F1 nêu rõ (OD-01, OD-02 mức, OD-11); OD-05 đã được Owner chọn từ trước.
2. Điều phối viên nêu đề xuất cho 11 câu còn lại (OD-02 cơ chế, 03, 04, 06, 07, 08, 09, 10, 12, 13, 14, 15), kèm lý do và giới hạn. Owner trả lời: **"Ghi tất cả"**. Các dòng "ĐÃ GHI (Owner: Ghi tất cả)" dưới đây là bộ đề xuất đó, nguyên văn ý, không thêm điều kiện mới.

Ghi nhận này không phải hồ sơ duyệt chữ hay duyệt pháp lý. Chữ "đã chốt" (màn chào, nhãn Hôm nay, privacy) chỉ đổi khi Owner ký từng chữ; mọi lần đẩy lên live, bật cài đặt GitHub/Vercel/Supabase, nộp Play cần lệnh riêng của Owner trong từng việc.

| OD | Trạng thái | Quyết định ghi nhận |
|---|---|---|
| OD-01 | ĐÃ GHI (theo đề xuất F1) | **Giữ F-P2-01 ở S1.** PL-01 là điều kiện Bậc 1; K-web và K-and-closed vẫn "sẵn sàng có điều kiện". |
| OD-02 | ĐÃ GHI | **Mức G5 = S1** (F1). **Cơ chế A:** branch protection cho `main`, check bắt buộc `verify` và `runtime`; C (miền theo nhánh `production`) làm ở giai đoạn Vercel Production (P2-4). Hệ quả cần làm khi bật: sửa dòng quy trình trong AGENTS.md (không đẩy thẳng vào `main` nữa, đi qua PR). Chưa bật. |
| OD-03 | ĐÃ GHI (Ghi tất cả) | **G9 = S2.** Vẫn làm PL-06 bản giới hạn (chữ an toàn/pháp lý và nhãn điều hướng ≥ 12 px, vùng chạm lối tài khoản ≥ 44 px) **trước Bậc 2**. Cần bản vẽ đã duyệt trước khi sửa. |
| OD-04 | ĐÃ GHI (Ghi tất cả) | **Đăng `privacy.html` 0.8 ngay** (có Góp ý, chưa có đo lường); khi đo lường mở thì ra 0.9. Owner ký chữ; đẩy lên live cần lệnh riêng. |
| OD-05 | ĐÃ CÓ TRƯỚC | Chữ đồng ý đo lường **phương án A** (`measurement-review-0.2`), Owner chọn 20/12 (`docs/release/drafts/measurement-consent-copy-review.md` dòng 3; commit `f335b95`). |
| OD-06 | ĐÃ GHI (Ghi tất cả) | **B cho Bậc 1** (văn bản chấp nhận rủi ro: ghi lại quyết định 19/12 hoãn Pro tới ≥ 1000 người dùng/ngày) và **A trước Bậc 2** (bản kết xuất logic + diễn tập khôi phục trước khi kêu gọi đăng ký). Không chọn C. Còn cần Owner xác nhận quy tắc B1 "không có bản sao dùng được thì không mở công khai" không chặn Bậc 1 (khách, dữ liệu cục bộ). |
| OD-07 | ĐÃ GHI (Ghi tất cả) | **B cho Bậc 1–2** (văn bản chấp nhận rủi ro, đã đồng ý ở Owner Day #2). **Trước Bậc 3 (quảng cáo trả tiền): hỏi người có chuyên môn 3 câu**: Điều 41 NĐ 356/2025 có áp cho Magicpen Digital không; Luật Quảng cáo 75/2025 với người có ảnh hưởng; dữ liệu check-in có là dữ liệu nhạy cảm không. Đây không phải ý kiến pháp lý (mức C). |
| OD-08 | ĐÃ GHI (Ghi tất cả) | **15 clip tối thiểu cho 1.0**, gồm mọi clip chương trình 7 ngày và Chút đang dùng; mở rộng lên 38 theo đợt duyệt sau. Gói dự phòng chỉ chứa clip đã duyệt. Việc xác nhận ai quay/quyền/phụ đề từng clip vẫn do Owner làm (PLAN #10d). Chưa kiểm 15 clip có phủ chương trình 7 ngày. |
| OD-09 | ĐÃ GHI (Ghi tất cả) | **Mời tester ngay** (dặn đây là bản thử đầu). **PL-01 vào RC2, không làm chậm RC1**; PL-01 làm cho web trước. Chưa kiểm: đồng hồ 14 ngày Play tính theo bản nào; bản 1.0.7 có đường check-in đau không. |
| OD-10 | ĐÃ GHI (Ghi tất cả) | **Lời hứa cụ thể đặt ở nội dung truyền thông và ảnh xem trước; chưa đổi màn chào "đã chốt".** Cân nhắc thêm một dòng phụ sau M1 khi có số đo. |
| OD-11 | ĐÃ GHI (theo đề xuất PL1) | **PL-01, PL-06, PL-14, PL-15, PL-20, PL-21 coi là "sửa lỗi"** (sửa màn có sẵn, không thêm màn), không phải ngoại lệ đóng băng. Từng việc vẫn qua cổng thiết kế và Owner duyệt chữ. |
| OD-12 | ĐÃ GHI (Ghi tất cả) | **Có** cam kết "bài đã miễn phí lúc ra mắt vẫn miễn phí" (viết rõ phạm vi) và **có** nêu tên người dạy khi họ đã đồng ý. **Chưa** công khai Shorts (giữ `PRODUCT_DECISIONS.md:6`), xem lại sau M1 với số đo. Cam kết ràng buộc M3 (trả phí): Owner cân nhắc khi viết chữ. |
| OD-13 | ĐÃ GHI (Ghi tất cả) | **Bỏ "· chưa dùng AI", giữ "Gợi ý theo quy tắc"** ở Hôm nay. Thay quyết định `PRODUCT_DECISIONS.md:10`; chữ "đã chốt" nên chỉ đổi sau khi Owner ký chữ cụ thể. |
| OD-14 | ĐÃ GHI (Ghi tất cả) | **Đổi tên mục thành "Lưu ý an toàn và lợi ích" ngay**; chưa mở sẵn. Chờ người duyệt chuyên môn (phiếu #21, hạn 27/12) quyết có mở sẵn ở khóa tư thế ngả sau không. |
| OD-15 | ĐÃ GHI (Ghi tất cả) | **B12 phủ mọi bề mặt client mời dùng AI khi `AI_CLIENT_ENABLED=false`** (ẩn, cùng công tắc, không thêm màn), kể cả công tắc "Dùng check-in với trợ lý AI" ở `AccountDetailScreen.tsx:201` và bề mặt AI ở màn đồng ý/Quyền riêng tư. Chưa sửa mã. |

**Tóm tắt:** 15/15 câu có quyết định ghi nhận. Chưa thực hiện việc nào dưới đây; mỗi việc cần kế hoạch riêng, bản vẽ (nếu đổi màn) và lệnh của Owner:
- Trước Bậc 1: PL-01 (web), PL-02 (privacy 0.8), PL-04 (branch protection + sửa AGENTS.md), PL-05 (15 clip), PL-11/PL-34 (chữ, nội dung truyền thông), OD-06 B (văn bản chấp nhận rủi ro).
- Trước Bậc 2: PL-06 bản giới hạn, PL-07 A (kết xuất + diễn tập khôi phục), PL-03.
- Trước Bậc 3: hỏi chuyên môn 3 câu (OD-07), PL-08.

## Hệ quả
- OD-01 = S1: K-web và K-and-closed giữ "SẴN SÀNG CÓ ĐIỀU KIỆN". Đã đọc mã commit `98e598a` (1.0.7): không có màn dừng và không có khóa `chut.stop.*` (thêm 26/11), chân trang check-in chỉ đi Khám phá. Đọc tĩnh, chưa chạy bản dựng (PL1 mục 7 #1).
- PL-01 chưa làm: kế hoạch [plans/active/2026-12-20-pl01-checkin-pain-stop.md](../../../plans/active/2026-12-20-pl01-checkin-pain-stop.md) chờ Owner duyệt; cần bản vẽ đã duyệt trên canvas thiết kế và Owner duyệt chữ (AGENTS.md: cổng thiết kế).
