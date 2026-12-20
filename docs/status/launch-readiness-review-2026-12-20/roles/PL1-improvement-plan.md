# PL1-improvement-plan — Kế hoạch cải tiến có thứ tự (vòng 3)
**Mô hình:** Opus 5.5 · **Effort:** high. Đọc CHARTER.md, `reports/*.md` vòng 1, `reports/F1-fairness-audit.md` (vòng 2), `AGENTS.md`, `PLAN.md`, `plans/active/2026-12-17-master-roadmap-to-launch.md`, `plans/active/2026-12-19-completion-plan-m1.md`.

**Nhiệm vụ:** chuyển các finding **đã qua kiểm toán** (bỏ những cái F1 loại) thành kế hoạch cải tiến **tuân thủ ràng buộc của dự án**: đóng băng tính năng mới tới hết M1 (ngoại lệ: lỗi chặn ra mắt), cổng thiết kế (mọi thứ người dùng thấy cần bản vẽ Owner duyệt), chữ "đã chốt" cần Owner ký, iOS 15, không `--force`, các hành động ngoài cần lệnh Owner, runtime bảo vệ chỉ đụng khi Owner yêu cầu.

**Cấu trúc đầu ra (`reports/PL1-improvement-plan.md`):**
1. **Làm trước khi truyền thông** (xử lý mọi S0 đã xác nhận và các S1 có điều kiện): mỗi việc ghi finding gốc, kết quả mong muốn đo được, công sức S/M/L, rủi ro (R0–R3 theo review matrix), có cần Owner/bản vẽ/cổng riêng không, phụ thuộc.
2. **Làm song song với truyền thông có kiểm soát** (S2 và việc đo lường/hỗ trợ).
3. **Sau M1** (không vi phạm đóng băng).
4. **Không khuyến nghị** (ý tưởng bị loại vì mâu thuẫn quyết định Owner hoặc rủi ro cao hơn lợi ích) kèm lý do.
5. **Kịch bản truyền thông theo bậc** dựa trên ngưỡng CHARTER mục 9: những gì có thể làm ngay (ví dụ gửi bộ lời mời cho tester), điều kiện mở bậc kế tiếp, chỉ số cần theo dõi (chỉ chỉ số đo được thật hiện nay).
6. **Cách kiểm chứng sau sửa:** lệnh/bước kiểm cho mỗi nhóm việc (PASS/FAIL/CHƯA CHẠY).
7. Khai báo tất cả chỗ bạn **suy luận vượt bằng chứng**.

**Công bằng:** mỗi đề xuất truy được về finding; không đề xuất việc không có finding gốc; không dùng sở thích riêng; nếu hai agent khuyến nghị trái chiều, trình bày cả hai phương án với đánh đổi và để Owner chọn. Khối JSON cuối: danh sách `{"id","from_findings","phase":"before|parallel|after|rejected","effort","risk_tier","needs_owner","needs_design_gate","depends_on"}`.
