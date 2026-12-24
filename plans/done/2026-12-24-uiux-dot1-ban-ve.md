<!-- plan-template v1 -->
# Kế hoạch — Bản vẽ đợt 1 (U1–U9, S1) trên canvas thiết kế

Trạng thái: đã duyệt (24/12/2026, Owner trong chat: "Đồng ý triển khai bản vẽ cho các việc đợt 1"). Chỉ vẽ; **chưa được viết mã**. Phiếu tiếp nhận theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md). Kiểm bằng `npm run check:plan plans/active/2026-12-24-uiux-dot1-ban-ve.md`.

## 1. Mục tiêu
Có bản vẽ để Owner duyệt trước khi sửa mã cho đợt 1 của [kế hoạch triển khai](../../docs/status/uiux-seo-review-2026-12-23/IMPLEMENTATION-PLAN.vi.md) (U1–U9, S1; S2 không có giao diện).

Quyết định của Owner (chat, 24/12/2026):
1. "Xem bài học" lưu check-in trước khi đi tiếp.
2. Lưu cảm nhận của khách (U1) và nút Back Android (U5) là sửa lỗi, vào RC2.
3. Bài cần vòng ở ngày 2: thay bài.
4. Thẻ "7 ngày" ở Hôm nay: sau M1.
5. Đồng ý các đề xuất ở mục 6 của UIUX-REPORT (nội dung, câu chữ) và OD-13.
6. Giảng viên đồng ý nêu tên, dùng hình trong quảng cáo.

## 2. Tiêu chí xong
- Trang "Đợt 1" trên canvas có bảng vẽ cho U1–U9 và S1 (trước và sau) cùng một bảng đánh giá người dùng, hiệu năng, bảo mật.
- Không sửa mã ứng dụng; `npm run check:plan` và `npm run check:quick` xanh.

## 3. Phạm vi sửa
- Canvas thiết kế MCY: thêm một trang và các bảng vẽ mới; không đổi bảng cũ.
- Repo: tệp kế hoạch này, mục 6 của IMPLEMENTATION-PLAN (ghi câu trả lời), một dòng `PLAN.md`.
- Mức rủi ro cao nhất: R0 theo [review matrix](../../.claude/skills/mcy-change-review/references/review-matrix.md): tài liệu và bản vẽ.
- Thiết kế (cổng [mcy-design-gate](../../.claude/skills/mcy-design-gate/SKILL.md)): [trang "Đợt 1" trên canvas](https://claude.ai/artifact/Uxw44YQsBvUdCFffPfPcHg#page-dot1-sua-loi), bảng D1-0 đến D1-9, đưa lên 24/12, Owner duyệt 24/12.
- Hiện trạng: nhánh `claude/youthful-noether-95cpco` tại `7e27da2` (PR #16 mở); hành vi app không đổi.

## 4. Cố ý không đụng
- Mã, nội dung đã duyệt, chữ "đã chốt", runtime bảo vệ, bảng vẽ đã duyệt trước.
- Thẻ "7 ngày" (sau M1).

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| Canvas thiết kế (công khai) | thêm trang | Owner duyệt; ai có link cũng xem được | không ghi tên người, email, khóa |
| `docs/`, `PLAN.md` | ghi quyết định | Owner, agent sau | `check:plan` |

## 6. Bảo mật
- Canvas công khai: chỉ dữ liệu mẫu; không tên, email, khóa, tên máy chủ nội bộ.
- Đồng ý của giảng viên ở mục 1.6 là lời Owner cho biết; bản ghi chính thức vẫn đi qua màn thỏa thuận, agent không ghi thay.

## 7. Hoàn tác
- Gỡ trang "Đợt 1" khỏi canvas; revert commit tài liệu.

## 8. Các bước
| Bước | Nội dung | Ai làm (agent/mca) | Cỡ |
|---|---|---|---|
| 1 | Vẽ U1, U2, U5, U6, U9 | agent thiết kế (Sonnet 5.6, high) | M |
| 2 | Vẽ U3, U4, U7, U8, S1 | agent thiết kế (Sonnet 5.6, high) | M |
| 3 | Rà bản vẽ với mã, ảnh thật; viết bảng đánh giá | điều phối viên + agent rà | M |
| 4 | Đưa lên canvas, gửi link cho Owner duyệt | điều phối viên | S |

## 9. Cách thử
1. Mở link trang "Đợt 1" trên canvas, xem từng bảng: trái là hiện tại, phải là đề xuất.

## 10. Lệnh kiểm
- `npm run check:quick`
- `npm run check:plan`

## 11. Rủi ro còn lại
- Bản vẽ không chứng minh được hành vi thật; bài thay thế chưa được ai xem.

## 12. Cần duyệt
- Owner duyệt từng bảng trước khi viết mã.

## Progress
- [x] 1 Vẽ luồng (D1-1 đến D1-4)
- [x] 2 Vẽ hiển thị, đồng ý, chữ, web (D1-5 đến D1-9)
- [x] 3 Rà và đánh giá (D1-0); lỗi thấy thêm ở [backlog](../backlog/2026-12-24-phat-hien-khi-ve-dot1.md)
- [x] 4 Đưa lên canvas
- [x] 5 Owner duyệt 24/12: "Duyệt đợt 1 theo đề xuất"
