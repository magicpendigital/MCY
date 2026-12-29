<!-- plan-template v1 -->
# Kế hoạch — Ẩn mã lỗi khi lưu hỏng và đặt giới hạn chờ cho lần lưu đồng ý

Trạng thái: xong (29/12; Owner: "Gộp PR 54"). Lập trước khi sửa code; đây cũng là phiếu tiếp nhận. Kiểm bằng `npm run check:plan plans/done/2026-12-29-loi-luu-va-cho-luu-dong-y.md`.

## 1. Mục tiêu
Owner 29/12: "Sửa hai lỗi đó" — (1) lưu hồ sơ hoặc đăng xuất hỏng thì màn hiện nguyên mã lỗi; (2) lưu đồng ý không có giới hạn chờ, mạng treo thì nút đứng mãi.

## 2. Tiêu chí xong
- Lưu hồ sơ hỏng chỉ hiện "Chưa lưu được hồ sơ."; đăng xuất hỏng chỉ hiện "Chưa đăng xuất được. Hãy thử lại."
- Lần lưu đồng ý không có trả lời thì sau 15 giây màn báo bằng câu sẵn có và bấm lại được (màn đồng ý, công tắc ở Quyền riêng tư, đồng ý dùng thử miễn phí, đồng ý gửi câu chữ cho AI).
- Hết giờ rồi thì không gửi thêm lần ghi nào của lượt cũ; bấm lại ở màn đồng ý gửi đúng khoá cũ, không ghi hai lần.
- Ở công tắc, lần ghi chưa có trả lời được gửi lại đúng khoá trước khi ghi lựa chọn khác, để lần đến muộn không đè lên lần rút đồng ý (rà độc lập 29/12).
- Spec liên quan, `check:quick`, `test:unit`, `check:ios15`, `test:sites` xanh.

## 3. Phạm vi sửa
- `src/backend/consentTimeLimit.ts` (mới), `src/app/persistence.ts`, `src/screens/account/AccountDetailScreen.tsx`, `ProfileScreen.tsx`, `useFreeTierConsent.ts`, `src/screens/chut/useChutTextConsent.ts`; test `tests/consent-screen.spec.ts`, `tests/consent-policy.spec.ts`.
- Mức rủi ro cao nhất: R3 theo [review matrix](../../.claude/skills/mcy-change-review/references/review-matrix.md), vì đụng đường ghi đồng ý (chỉ phía máy khách).
- Thiết kế (cổng mcy-design-gate): miễn: sửa lỗi, không đổi bố cục hay luồng, chỉ dùng câu đã có trong ứng dụng.
- Hiện trạng: commit f374cfb, không có tệp đang dở; phải giữ: phiên bản đồng ý, khoá chống ghi trùng, đối chiếu lại sau khi ghi.

## 4. Cố ý không đụng
- Máy chủ (RPC, migration, Edge) — lỗi nằm ở máy khách.
- Lần lưu hồ sơ và check-in đi kèm ở màn đồng ý/onboarding: không phải lần lưu đồng ý; ghi vào backlog.
- Mã lỗi ở Hành trình (xóa bản ghi) và màn nhập mã đăng nhập: ngoài hai lỗi Owner nêu, cần câu chữ riêng; ghi vào backlog.

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| Màn đồng ý | giới hạn chờ 15 giây | tài khoản mới, người phải đồng ý lại | spec consent-screen, learner-write-review, consent-policy |
| Công tắc đồng ý trong tài khoản | giới hạn chờ | người đã đăng nhập | spec consent-screen |
| Hồ sơ, đăng xuất | chữ báo lỗi | người đã đăng nhập | spec mới |

iOS 15: chỉ dùng `setTimeout` và `Promise.race`, không dùng API mới. Không đổi schema, vai trò, nội dung, runtime bảo vệ.

## 6. Bảo mật
- Không có bí mật hay đầu vào mới. Ghi đồng ý vẫn qua `record_my_consent`; máy chủ vẫn là nơi kiểm quyền. Hết giờ phía máy khách không có nghĩa máy chủ đã huỷ: câu báo nói "chưa lưu được/chưa xác định", bấm lại thì đối chiếu.

## 7. Hoàn tác
- Revert commit; không có dữ liệu hay cấu hình phải hoàn lại.

## 8. Các bước
| Bước | Nội dung | Ai làm | Cỡ |
|---|---|---|---|
| 1 | Giới hạn chờ và chữ báo lỗi | agent | S |
| 2 | Test, cổng kiểm, PLAN.md, PR | agent | S |

## 9. Cách thử
1. Đăng nhập, vào Cá nhân → Thông tin cá nhân, tắt mạng, bấm "Lưu thay đổi": chỉ thấy câu tiếng Việt, không có chữ mã.
2. Vào Quyền riêng tư, chặn mạng kiểu treo, bật một công tắc: sau 15 giây có câu báo và bấm lại được.

## 10. Lệnh kiểm
- `npm run check:quick`, `npm run test:unit`, spec consent-screen, learner-write-review, consent-policy, `npm run check:ios15`, `npm run test:sites`.

## 11. Rủi ro còn lại
- Khoá của lần ghi chưa trả lời chỉ nhớ trong phiên đang mở: tải lại app rồi đổi ý thì một lần ghi cũ đến muộn hơn nữa vẫn có thể đè (rất khó xảy ra).
- Mạng rất chậm (trên 15 giây) sẽ thấy báo lỗi dù lần ghi có thể vẫn đến; bấm lại thì đối chiếu với máy chủ.
- Chưa thử trên máy thật và iOS 15.

## 12. Cần duyệt
- Gộp PR vào `main` (Owner yêu cầu riêng).

## Progress
- [x] 1
- [x] 2
