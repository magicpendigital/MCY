<!-- plan-template v1 -->
# Kế hoạch — Ba câu báo lỗi ở đăng nhập và màn đồng ý

Trạng thái: xong (30/12; Owner: “Gộp PR 57 khi CI xanh”). Lập **trước khi sửa code**; đây cũng là phiếu tiếp nhận (intake) theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md). Kiểm bằng `npm run check:plan plans/done/2026-12-30-ba-cau-bao-loi.md`. Khi xong, cập nhật `PLAN.md`.

## 1. Mục tiêu
Ba dòng “cần Owner duyệt câu” ở [backlog](../backlog/2026-12-24-phat-hien-khi-ve-dot1.md). Agent soạn câu trong chat, Owner trả lời “Duyệt 3 câu chữ.” (chat, 30/12). Câu đã duyệt:
1. Màn đồng ý, lựa chọn đã lưu nhưng check-in đi kèm hỏng: “Lựa chọn của bạn đã lưu, nhưng check-in thì chưa. Bạn bấm “Xác nhận chuyển nháp” để thử lại nhé.”
2. Đăng nhập bằng mã mà gửi không được (chỉ màn đăng nhập, khi chưa đăng nhập; “Đổi email” của người đã đăng nhập giữ câu cũ vì ở đó không có nút “Tạo tài khoản”): “Chưa gửi được mã. Nếu bạn chưa có tài khoản, hãy quay lại và chọn “Tạo tài khoản”. Nếu đã có, thử lại sau nhé.”
3. Dịch vụ email bị giới hạn: “Hệ thống đang tạm giới hạn gửi email. Bạn dùng email mới nhất đã nhận, hoặc chờ một lúc rồi thử lại nhé.”

## 2. Tiêu chí xong
- Mỗi câu hiện đúng chỗ, đúng từng chữ; màn tạo tài khoản và lỗi lưu lựa chọn thật vẫn hiện câu cũ.
- Test mới đỏ trên mã cũ, xanh trên mã mới; `check:quick`, `test:unit`, `check:ios15`, `test:sites` xanh.

## 3. Phạm vi sửa
- `src/app/auth.ts`, `src/screens/auth/AuthEmailScreen.tsx`, `src/screens/consent/ConsentFooter.tsx`, `tests/auth-email.spec.ts`, `tests/save-time-limit.spec.ts`, `PLAN.md`, backlog.
- Mức rủi ro cao nhất: R3 theo [review matrix](../../.claude/skills/mcy-change-review/references/review-matrix.md), vì chạm chữ ở đăng nhập và màn đồng ý (không đổi lần ghi, quyền hay luồng).
- Thiết kế (cổng [mcy-design-gate](../../.claude/skills/mcy-design-gate/SKILL.md)): Owner duyệt nguyên văn ba câu trong chat 30/12; không đổi bố cục hay nút nên không vẽ bảng mới.
- Hiện trạng: `main` d2cd9ee, tệp đang dở của người khác: không; phải giữ: check-in chưa lưu vẫn giữ chờ gửi lại cùng khóa, nút “Xác nhận chuyển nháp” và “Bỏ nháp” như cũ.

## 4. Cố ý không đụng
- Câu 429 “Có quá nhiều yêu cầu đăng nhập…”, câu ở màn nhập mã, câu của onboarding (“Chưa hoàn tất được thiết lập tài khoản.” đúng sự thật).
- Không thêm nút “Tạo tài khoản” vào màn đăng nhập (đổi bố cục, cần bản vẽ).
- Khu Owner/giảng viên và tệp runtime được bảo vệ.

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| Đăng nhập bằng mã (Chào mừng, Cá nhân, Bảo mật) | câu báo khi gửi hỏng, chỉ khi chưa đăng nhập | người có và chưa có tài khoản; đổi email khi đã đăng nhập giữ câu cũ | test khách; người đã đăng nhập hiện bị đẩy ngược khỏi màn này (lỗi có sẵn, ghi backlog) nên không có test |
| Gửi lại email, tạo tài khoản | câu giới hạn gửi | mọi người dùng mã email | test giới hạn gửi |
| Màn đồng ý có nháp check-in | câu báo khi chỉ check-in hỏng, ẩn khi tắt công tắc lưu check-in | người vừa đăng nhập; gửi lại cùng khóa | test giới hạn chờ |

Không đụng dữ liệu, API, vai trò, AI, CSS. Không dùng API mới nên iOS 15 không đổi.

## 6. Bảo mật
- Câu 2 nói “nếu”, không xác nhận email nào đã hay chưa có tài khoản. Chữ của máy chủ vẫn không hiện ra. Không thư viện mới.

## 7. Hoàn tác
- `git revert` commit; không có dữ liệu cần dọn.

## 8. Các bước
| Bước | Nội dung | Ai làm (agent/mca) | Cỡ |
|---|---|---|---|
| 1 | Sửa ba câu và test | agent | S |
| 2 | Cổng kiểm, rà độc lập, PR nháp | agent + reviewer | S |

## 9. Cách thử
1. Chào mừng → Đăng nhập → nhập email chưa có tài khoản → “Gửi mã”: thấy câu 2.
2. Bấm gửi mã liên tục tới khi bị giới hạn: thấy câu 3 hoặc câu “Có quá nhiều yêu cầu đăng nhập…”.
3. Câu 1 khó tạo bằng tay (chỉ check-in hỏng sau khi lựa chọn đã lưu); có test tự động.

## 10. Lệnh kiểm
- `npm run check:quick`
- `npm run test:unit`, `npm run check:ios15`, `npm run test:sites`
- Spec liên quan: `auth-email`, `save-time-limit`, `consent-screen`, `password-auth`, `learner-write-review`.

## 11. Rủi ro còn lại
- Câu 2 hiện cho mọi lỗi gửi mã ở màn đăng nhập (kể cả mất mạng), vì app không dựa vào mã lỗi của nhà cung cấp.
- Check-in đã tới máy chủ nhưng trả lời quá chậm: câu 1 nói chưa lưu; bấm lại an toàn (cùng khóa).
- Tài khoản thật, máy thật, iOS 15 thật: CHƯA CHẠY.

## 12. Cần duyệt
- Gộp PR vào `main` (web theo `main` đổi ngay): cần Owner yêu cầu.

## Progress
- [x] 1
- [x] 2 (PR 57)
