<!-- plan-template v1 -->
# Kế hoạch — Hết câu lỗi thô và nút đứng ở chỗ còn lại

Trạng thái: xong (30/12). Gộp vào `main` qua PR 56 theo lệnh Owner “Gộp PR 56”. Lập **trước khi sửa code**; đây cũng là phiếu tiếp nhận (intake) theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md). Kiểm bằng `npm run check:plan plans/done/2026-12-30-loi-tho-va-cho-luu-con-lai.md`. Khi xong, cập nhật `PLAN.md`.

## 1. Mục tiêu
Owner (chat, 30/12): “Sửa nốt hai lỗi cùng kiểu đã ghi vào backlog.” Hai dòng ở [backlog](../backlog/2026-12-24-phat-hien-khi-ve-dot1.md): (a) xóa bản ghi ở Hành trình và màn nhập mã đăng nhập hiện nguyên câu lỗi từ máy chủ; (b) lưu check-in đi kèm ở màn đồng ý và onboarding, và lưu hồ sơ, không có giới hạn chờ nên mạng treo thì nút đứng.

## 2. Tiêu chí xong
- Máy chủ trả lỗi lạ: người học chỉ thấy câu tiếng Việt đã có trong app, không thấy chữ của máy chủ (xóa bản ghi, xác minh mã, gửi lại mã, gửi email đăng nhập).
- Mạng treo: sau giới hạn chờ (check-in 8 giây, hồ sơ 15 giây) nút bấm lại được và có câu báo chưa lưu được; không có lần ghi nào được bắt đầu sau khi đã báo quá giờ.
- Test mới xanh; `check:quick`, `test:unit`, `check:ios15`, `test:sites` xanh.

## 3. Phạm vi sửa
- `src/JourneyScreen.tsx`, `src/screens/account/AccountDetailScreen.tsx` (rà độc lập: một lần lưu hồ sơ mỗi lúc, nút hiện “Đang lưu…”), `src/backend/profileTimeLimit.ts`, `src/screens/auth/AuthCodeScreen.tsx`, `src/app/auth.ts`, `src/app/persistence.ts`, `src/screens/consent/ConsentFooter.tsx`, `src/screens/onboarding/OnboardingScreen.tsx`, `tests/*.spec.ts`.
- Mức rủi ro cao nhất: R3 theo [review matrix](../../.claude/skills/mcy-change-review/references/review-matrix.md), vì chạm đăng nhập, màn đồng ý và lần ghi dữ liệu người học.
- Thiết kế (cổng [mcy-design-gate](../../.claude/skills/mcy-design-gate/SKILL.md)): miễn: sửa lỗi, không đổi bố cục hay luồng, chỉ dùng câu đã có trong app.
- Hiện trạng: commit 2556e46, tệp đang dở của người khác: không; hành vi đang chạy phải giữ: check-in chưa lưu được vẫn giữ chờ gửi lại cùng khóa; hồ sơ lưu được thì câu báo như cũ; hai câu riêng của xóa bản ghi giữ nguyên.

## 4. Cố ý không đụng
- Câu chữ đã duyệt, backend, migration, Edge, runtime bảo vệ.
- Lần lưu đồng ý (đã có giới hạn 15 giây) và lần lưu check-in ở màn Check-in (đã có 8 giây).
- Luồng sau khi check-in đi kèm hỏng ở màn đồng ý (vẫn đứng lại để thử lại): đổi là đổi luồng, cần bản vẽ.

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| Nhập mã, gửi lại mã, gửi email (`authErrorMessage`) | Lỗi lạ hiện câu dự phòng; lỗi giới hạn tần suất vẫn có câu riêng | Người đăng nhập web và app | `tests/auth-email.spec.ts` |
| Hành trình → xóa bản ghi | Lỗi lạ hiện “Chưa xóa được bản ghi.” | Người có tài khoản; xóa trên máy không đổi | test mới, `keep-records`, `guest-journal` |
| `persistProfile` (onboarding, sửa hồ sơ) | Giới hạn chờ 15 giây | Hai nơi gọi; đổi ngôn ngữ email vẫn chạy sau khi ghi | test mới, `auth-email`, `learner-write-review` |
| Check-in đi kèm (màn đồng ý, onboarding) | Giới hạn chờ 8 giây như màn Check-in | Bản ghi chờ giữ nguyên khóa, gửi lại không nhân đôi | test mới, `consent-screen`, `keep-records` |

Xét: không đổi giao diện/điều hướng/ngôn ngữ, schema, vai trò, nội dung, native, runtime bảo vệ, cấu hình. iOS 15 (INC-001): chỉ dùng `AbortController`, `setTimeout`, `timeoutSignal`.

## 6. Bảo mật
- Bớt lộ chữ nội bộ của máy chủ ra màn hình. Không thêm bí mật, thư viện, quyền hay thao tác ra ngoài. Câu lỗi đăng nhập không cho biết email có tài khoản hay không.

## 7. Hoàn tác
- Hoàn tác bằng revert commit; không có dữ liệu hay schema đổi.

## 8. Các bước
| Bước | Nội dung | Ai làm (agent/mca) | Cỡ |
|---|---|---|---|
| 1 | Câu lỗi: xóa bản ghi, mã đăng nhập | agent | S |
| 2 | Giới hạn chờ: hồ sơ, check-in đi kèm | agent | S |
| 3 | Test, cổng kiểm, rà độc lập, PR nháp | agent + reviewer | M |

## 9. Cách thử
1. Đăng nhập, mở Hành trình, tắt mạng, xóa một bản ghi trong tài khoản: thấy “Chưa xóa được bản ghi.”.
2. Màn nhập mã, tắt mạng, bấm “Gửi lại email”: thấy câu tiếng Việt, không có chữ tiếng Anh.
3. Cá nhân → Sửa hồ sơ, mạng rất yếu, bấm “Lưu thay đổi”: tối đa 15 giây thì báo “Chưa lưu được hồ sơ.”.

## 10. Lệnh kiểm
- `npm run check:quick`
- `npm run test:unit`, `npm run check:ios15`, `npm run test:sites`
- Spec liên quan: `auth-email`, `consent-screen`, `keep-records`, `guest-journal`, `learner-write-review`, `account-sync`.

## 11. Rủi ro còn lại
- Lần ghi hồ sơ đã tới máy chủ trước khi quá giờ vẫn có thể được ghi dù app báo chưa lưu; bấm lưu lại thì ghi đè cùng một dòng.
- Xóa bản ghi, gửi mã và xác minh mã chưa có giới hạn chờ (ngoài hai dòng backlog; ghi thêm vào backlog).
- Check-in đã tới máy chủ nhưng trả lời chậm quá 8 giây: app báo chưa lưu; nếu người học bấm “Bỏ nháp” thì bản ghi vẫn nằm trong tài khoản. “Thử lại” an toàn (cùng khóa).
- Ở màn đồng ý, chỉ check-in quá giờ vẫn hiện câu “Chưa lưu được lựa chọn…” dù đồng ý đã lưu (câu có từ trước; đổi câu cần Owner duyệt).
- Đăng nhập bằng email chưa có tài khoản giờ thấy câu chung “Chưa gửi được email xác minh…”, trước đây là chữ tiếng Anh của máy chủ; câu gợi ý riêng cần Owner duyệt.
- Tài khoản thật, máy thật, iOS 15 thật: CHƯA CHẠY.

## 12. Cần duyệt
- Gộp PR vào `main` (web theo `main` đổi ngay): Owner yêu cầu ngày 30/12 (“Gộp PR 56”).

## Progress
- [x] 1
- [x] 2
- [x] 3 (test, cổng, rà độc lập xong; PR 56, Owner cho gộp 30/12)
