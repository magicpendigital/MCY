<!-- plan-template v1 -->
# Kế hoạch — Câu báo "đã có bản mới" trên màn đồng ý

Trạng thái: đã duyệt (29/12). Lập **trước khi sửa code**; đây cũng là phiếu tiếp nhận (intake) theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md). Kiểm bằng `npm run check:plan plans/active/<tệp>.md`. Khi xong, cập nhật `PLAN.md`.

## 1. Mục tiêu
Người đã đồng ý bản cũ bị hỏi lại mà không biết vì sao (D1-0 mục E4). Màn đồng ý nói rõ văn bản nào đã có bản mới. Owner (chat, 29/12): "soạn để tôi duyệt", rồi "Duyệt chữ bản A".

## 2. Tiêu chí xong
- Người đã đồng ý bản cũ thấy đúng một trong ba câu của bản A (cả hai, chỉ quyền riêng tư, chỉ điều khoản), thay đoạn "Email của bạn đã được xác minh…".
- Người mới, người đã rút đồng ý, người đang ở bản hiện hành: màn giữ như cũ.
- Lệnh ghi đồng ý không đổi (mục đích, mã phiên bản).
- `npm run check:quick`, `test:unit`, `check:ios15` và spec màn đồng ý xanh.

## 3. Phạm vi sửa
- `src/screens/consent/` (câu báo và chỗ hiện), `tests/consent-screen.spec.ts`, `plans/`, `PLAN.md`.
- Mức rủi ro cao nhất: R3 theo [review matrix](../../.claude/skills/mcy-change-review/references/review-matrix.md), vì là màn đồng ý; chỉ đổi chữ hiện theo điều kiện, không đổi đường ghi.
- Thiết kế (cổng [mcy-design-gate](../../.claude/skills/mcy-design-gate/SKILL.md)): [D1-10](https://claude.ai/artifact/Uxw44YQsBvUdCFffPfPcHg#artboard-D1-10-Cau-bao-dieu-khoan-moi), Owner duyệt chữ bản A ngày 29/12.
- Hiện trạng: sau PR 52 (head 856d986), không có tệp dở của người khác; giữ nguyên các lựa chọn, liên kết và nút đồng ý.

## 4. Cố ý không đụng
- Mã phiên bản, migration, `ConsentFooter` (đường ghi), Cá nhân → Quyền riêng tư, chữ các thẻ tùy chọn.

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| Màn đồng ý sau đăng nhập | Đoạn chữ trong thẻ bắt buộc | Người cũ; người mới giữ nguyên | `tests/consent-screen.spec.ts` |
| Trạng thái đồng ý đã tải (`consentBaseline`, `consentPolicyVersions`) | Chỉ đọc | Không thêm lần gọi mạng | Đọc mã |

Đã xét: chỉ tiếng Việt như cả màn; không CSS mới nên iOS 15 (INC-001) không đổi; không runtime bảo vệ, không dữ liệu mới.

## 6. Bảo mật
- Không bí mật, không đầu vào mới, không RLS/grant, không thư viện mới. Câu chữ là hằng trong mã.

## 7. Hoàn tác
- Hoàn tác commit; không có dữ liệu cần khôi phục.

## 8. Các bước
| Bước | Nội dung | Ai làm (agent/mca) | Cỡ |
|---|---|---|---|
| 1 | Hàm chọn câu và chỗ hiện trên màn | agent | S |
| 2 | Kiểm thử trên trình duyệt | agent | S |

## 9. Cách thử
1. Đăng nhập bằng một tài khoản đã đồng ý bản cũ: màn đồng ý hiện câu "… đã có bản mới".
2. Tích đồng ý, bấm Tiếp tục; mở lại app thì không bị hỏi nữa.

## 10. Lệnh kiểm
- `npm run check:quick`
- `npm run test:unit`, `npm run check:ios15`, Playwright `tests/consent-screen.spec.ts`

## 11. Rủi ro còn lại
- Bằng chứng là fixture trên trình duyệt; chưa thử với tài khoản thật, máy thật, TalkBack (CHƯA CHẠY).

## 12. Cần duyệt
- Gộp [PR 53](https://github.com/magicpendigital/MCY/pull/53) vào `main`: Owner yêu cầu 29/12 ("Gộp PR 53").

## Progress
- [x] 1
- [x] 2 — 29/12: spec màn đồng ý 20/20, `check:quick`, `test:unit`, `check:ios15`, `test:sites` PASS; chụp màn 390×844 đã xem.
