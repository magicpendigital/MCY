<!-- plan-template v1 -->
# Kế hoạch — Bỏ nút “Đổi email có xác minh”

Trạng thái: xong (30/12; Owner: “Gộp PR 58 khi CI xanh”). Lập **trước khi sửa code**; đây cũng là phiếu tiếp nhận (intake) theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md). Kiểm bằng `npm run check:plan plans/done/2026-12-30-bo-nut-doi-email.md`. Khi xong, cập nhật `PLAN.md`.

## 1. Mục tiêu
Owner (chat, 30/12): “Bỏ nút đổi email”. Nút ở Cá nhân → Bảo mật tài khoản không dùng được: bấm vào bị đẩy ngược lại ngay, và màn nó mở chỉ gửi mã đăng nhập, không đổi email.

## 2. Tiêu chí xong
- Màn Bảo mật của người đã đăng nhập vẫn hiện email, không còn nút đổi email.
- Không còn chữ nào mời “xác minh lại” email.
- `check:quick`, `check:ios15`, `test:sites` và spec liên quan xanh.

## 3. Phạm vi sửa
- `src/screens/account/AccountDetailScreen.tsx`, `src/screens/account/ProfileScreen.tsx`, một dòng chú thích ở `src/screens/auth/AuthEmailScreen.tsx`, `tests/password-auth.spec.ts`, `tests/minimum-sizes.spec.ts` (bỏ nút đã gỡ khỏi danh sách đo), `PLAN.md`, backlog.
- Mức rủi ro cao nhất: R1 theo [review matrix](../../.claude/skills/mcy-change-review/references/review-matrix.md), vì bỏ một điều khiển hỏng và hai cụm chữ; không đổi đăng nhập, dữ liệu hay quyền.
- Thiết kế (cổng [mcy-design-gate](../../.claude/skills/mcy-design-gate/SKILL.md)): miễn vẽ bảng mới — Owner yêu cầu bỏ nút trong chat 30/12, không thêm gì.
- Hiện trạng: `main` d5e3389, tệp đang dở của người khác: không; phải giữ: email đang đăng nhập, mật khẩu, đăng xuất, xóa tài khoản, màn Bảo mật của khách.

## 4. Cố ý không đụng
- Tiêu đề “Kiểm soát email và phiên đang mở.”; nút “Tạo tài khoản”/“Đăng nhập” của khách; tệp runtime được bảo vệ.

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| Cá nhân → Bảo mật (đã đăng nhập) | bỏ nút và câu “Xác minh lại email khi cần.” | người đã đăng nhập; đặt mật khẩu, xóa tài khoản | spec password-auth, minimum-sizes, account-deletion |
| Cá nhân (hàng “Bảo mật tài khoản”) | mô tả “Email, phiên đăng nhập và xác minh lại” → “Email và phiên đăng nhập” | người đã đăng nhập | đọc mã; không spec nào so chữ này |

Không đụng dữ liệu, API, đồng ý, AI, CSS; iOS 15 không đổi.

## 6. Bảo mật
- Bớt một lối vào; không thêm đầu vào, quyền hay thư viện.

## 7. Hoàn tác
- `git revert` commit.

## 8. Các bước
| Bước | Nội dung | Ai làm (agent/mca) | Cỡ |
|---|---|---|---|
| 1 | Bỏ nút, sửa hai cụm chữ, thêm kiểm | agent | S |
| 2 | Cổng kiểm, PR nháp | agent | S |

## 9. Cách thử
1. Đăng nhập → Cá nhân → Bảo mật tài khoản: thấy email, không còn nút đổi email.

## 10. Lệnh kiểm
- `npm run check:quick`
- `npm run test:unit`, `npm run check:ios15`, `npm run test:sites`
- Spec: `password-auth`, `account-deletion`, `minimum-sizes`, `auth-email`.

## 11. Rủi ro còn lại
- Người học muốn đổi email không còn chỗ bấm; app chưa từng đổi được email.
- Tài khoản thật, máy thật, iOS 15 thật: CHƯA CHẠY.

## 12. Cần duyệt
- Gộp PR vào `main`: cần Owner yêu cầu.

## Progress
- [x] 1
- [x] 2 (PR 58)
