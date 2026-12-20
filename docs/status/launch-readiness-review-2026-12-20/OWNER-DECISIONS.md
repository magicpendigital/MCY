# Ghi nhận trả lời Owner cho OD-01…OD-15 (20/12/2026)

**Lời Owner (chat, 20/12/2026), nguyên văn:** "Theo phương án đề xuất của cả 15 câu từ OD-01 đến OD-15."

**Cách đọc (điều phối viên, cơ học, không thêm ý kiến):** "Phương án đề xuất" chỉ được tính khi `reports/PL1-improvement-plan.md` mục 4b/4c hoặc F1 **nêu rõ** một phương án là đề xuất. PL1 ghi mục 4b là "không phân xử; trình bày phương án và đánh đổi", nên phần lớn câu **không có** phương án nào được gắn nhãn đề xuất. Với câu như vậy, không chọn thay Owner: ghi "CÒN MỞ".

Ghi nhận này chỉ phản ánh lời Owner ở trên; đây không phải hồ sơ duyệt chữ hay duyệt pháp lý.

| OD | Trạng thái | Phương án được ghi | Căn cứ |
|---|---|---|---|
| OD-01 | ĐÃ GHI | **Giữ F-P2-01 ở S1.** PL-01 là điều kiện Bậc 1; kênh vẫn "sẵn sàng có điều kiện". | PL1 4b: F1 áp định nghĩa S1 (có đường "Tôi đang đau" ở Hôm nay, chưa có bằng chứng hại) |
| OD-02 | MỘT PHẦN | **Mức G5 = S1** (F1 đề xuất). **Cơ chế A/B/C/D: CÒN MỞ** (PL1 không đề xuất cơ chế). | PL1 4b OD-02 |
| OD-03 | CÒN MỞ | — (F1: chưa phân xử được G9) | PL1 4b OD-03, 4c C2 |
| OD-04 | CÒN MỞ | — | PL1 4b OD-04 |
| OD-05 | ĐÃ CÓ TRƯỚC (đính chính 20/12) | **Phương án A** cho chữ đồng ý đo lường (`measurement-review-0.2`). Owner đã chọn trong chat 20/12, trước lời trả lời tổng; PL1 và PLAN.md:55 chưa cập nhật. Vẫn là chữ rà, không phải duyệt pháp lý. | `docs/release/drafts/measurement-consent-copy-review.md` dòng 3; commit `f335b95` |
| OD-06 | CÒN MỞ | — (O1/T2 nêu A, F1 nêu C cho một finding; không có đề xuất chung) | PL-07, 4b OD-06 |
| OD-07 | CÒN MỞ | — | PL-08, 4b OD-07 |
| OD-08 | CÒN MỞ | — | PL1 4b OD-08 |
| OD-09 | CÒN MỞ | — (4c C4: hai quan điểm trái chiều) | PL1 4b OD-09, 4c C4 |
| OD-10 | CÒN MỞ | — (4c C3: P1/S3 trái với S4) | PL1 4b OD-10, 4c C3 |
| OD-11 | ĐÃ GHI | **Coi PL-01, PL-06, PL-14, PL-15, PL-20, PL-21 là "sửa lỗi"** (sửa màn có sẵn, không thêm màn), không phải ngoại lệ đóng băng. Từng việc vẫn qua cổng thiết kế và Owner duyệt chữ. | PL1 4b OD-11 ("PL1 đề xuất coi là sửa lỗi") |
| OD-12 | CÒN MỞ | — | PL1 4b OD-12 |
| OD-13 | CÒN MỞ | — (hiện giữ theo `PRODUCT_DECISIONS.md:10`) | PL1 4b OD-13 |
| OD-14 | CÒN MỞ | — | PL1 4b OD-14 |
| OD-15 | CÒN MỞ | — (T2 cho rằng B12 có phủ; PL1 yêu cầu Owner xác nhận) | PL1 4b OD-15 |

**Tóm tắt:** 3 câu đã có (OD-01, OD-05, OD-11), 1 câu một phần (OD-02), 11 câu còn mở vì không có phương án đề xuất để áp. (Bản đầu ghi 12 câu mở; OD-05 được đính chính sau khi đối chiếu `main`.)

## Hệ quả của phần đã ghi
- OD-01 = S1: theo ngưỡng khai báo trước, K-web và K-and-closed giữ "SẴN SÀNG CÓ ĐIỀU KIỆN"; điều kiện Bậc 1 gồm PL-01. Việc chưa kiểm còn lại: bản 1.0.7 của tester có đường check-in này không (PL1 mục 7 #1).
- OD-11: PL-01 và các việc cùng loại không cần ngoại lệ đóng băng riêng. Chưa làm PL-01: cần bản vẽ đã duyệt trên canvas thiết kế và Owner duyệt chữ (AGENTS.md: cổng thiết kế, chữ "đã chốt").
- OD-02 = S1: PL-04 (cổng CI) ở nhóm 1A (trước Bậc 1); chờ chọn cơ chế.
