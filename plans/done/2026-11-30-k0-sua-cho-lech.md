<!-- plan-template v1 -->
# Kế hoạch — K0: sửa chỗ đang lệch trong vòng học viên

Trạng thái: xong. Owner thử trên Preview và xác nhận 30/11 ("Tôi đã thử K0 và xác nhận hoạt động"); chuyển sang plans/done. (Duyệt làm: Owner 30/11 "Duyệt, làm K0"; duyệt cả bản chữ ở §12.) Lập **trước khi sửa code**; đây cũng là phiếu tiếp nhận (intake) theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md). Kiểm bằng `npm run check:plan plans/done/2026-11-30-k0-sua-cho-lech.md`. Khi xong, cập nhật `PLAN.md`.

## 1. Mục tiêu
Owner yêu cầu "Lập kế hoạch K0" (chat 30/11), sau khi duyệt bốn bảng R0–R3 cùng ngày. K0 là đợt đầu của Tái cấu trúc 1.0 ([báo cáo rà soát §8](../backlog/product-ux-review-2026-11-29.md)). Đợt này sửa những chỗ người mới đang gặp: chữ nội bộ, hàng chưa chạy, câu mâu thuẫn, màn chào hiện lại mỗi lần mở, khung trống lúc mở màn chào. K0 không làm lại Hôm nay/Khám phá và chương trình 7 ngày; phần đó là K2 theo bảng R1. Người hưởng lợi là khách lần đầu và học viên quay lại, trên web, Android và iOS 15.

## 2. Tiêu chí xong
- Khách mới đi hết vòng (mở app → bắt đầu bài → dừng hoặc xem hết → Hôm nay → Hành trình → Cá nhân) mà không gặp:
  - mã nội bộ: "A04", "A05", "Backend", "Supabase", "phiên bản 0.1";
  - hàng ghi "chưa tiếp nhận" hoặc chức năng chưa chạy;
  - câu tự mâu thuẫn.
- Lần mở thứ hai trở đi vào thẳng Hôm nay. Màn chào chỉ hiện ở lần mở đầu tiên, hoặc khi người dùng tự mở lại từ Cá nhân.
- Dừng trước khi xem xong bài đầu tiên ("Đã xem 0/…") thì về Hôm nay, không hỏi cảm nhận và không ghi buổi tập.
- Hành trình gọi rõ hai thứ khác nhau: "buổi tập" và "lần ghi cảm nhận". Thẻ bản ghi chỉ còn một câu.
- Thẻ "Tuần này" ở màn kết thúc dùng bản đảo màu (chữ ngà trên nền xanh rừng), đạt tương phản WCAG AA.
- Màn chào không còn khung trống khoảng 3 giây. Dấu tiếng Việt ở dòng chữ nghiêng không bị tách.
- `npm run check:quick`, `npm run test:unit`, các spec Playwright liên quan và `npm run check:ios15` đều xanh.

## 3. Phạm vi sửa
- Vùng học viên:
  - `src/Prototype.tsx` (lối vào đầu tiên của FlowStack);
  - `src/prototype.css`;
  - `src/JourneyScreen.tsx`, `src/i18n/journey.ts`;
  - `src/screens/welcome/`, `src/screens/onboarding/OnboardingScreen.tsx`, `src/screens/consent/ConsentScreen.tsx`;
  - `src/screens/account/ProfileScreen.tsx`, `src/screens/account/AccountDetailScreen.tsx`;
  - `src/screens/chut/ChutSequenceScreen.tsx`, `src/screens/chut/ChutEndScreen.tsx`, `src/screens/chut/PracticeWeek.tsx`;
  - `src/screens/discover/DiscoverDetailScreen.tsx`.
- Kiểm thử: các spec trong `tests/` có chữ hoặc luồng bị đổi, cùng một spec mới cho việc vào thẳng Hôm nay và việc dừng ở 0 bài.
- Mức rủi ro cao nhất: **R1** theo [review matrix](../../.claude/skills/mcy-change-review/references/review-matrix.md). Lý do: đổi chữ và luồng học viên, thêm một cờ cục bộ trên thiết bị ("đã qua màn chào"). Không đổi dữ liệu máy chủ, quyền, đồng ý hay runtime bảo vệ.
- Thiết kế (cổng [mcy-design-gate](../../.claude/skills/mcy-design-gate/SKILL.md)):
  - HV-09 (ẩn hàng chưa chạy ở Cá nhân) theo bảng **R2-4**.
  - HV-11 (sau buổi) và HV-13 (thẻ Tuần này đảo màu) theo bảng **R2-1**.
  - HV-12 (Hành trình gọi tên buổi tập và lần ghi) theo bảng **R2-2**.
  - Các bảng trên thuộc trang [Tái cấu trúc 1.0](https://claude.ai/artifact/Uxw44YQsBvUdCFffPfPcHg#page-tai-cau-truc-1-0) và được Owner duyệt 30/11.
  - HV-07 và HV-10 không đổi bố cục, chỉ đổi luồng mở app và chữ. Đây là chữ nên **cần Owner duyệt bản chữ ở §12**.
  - Khung trống màn chào và dấu tách: **miễn**, vì là sửa lỗi hiển thị, không đổi bố cục.
- Hiện trạng: nhánh `claude/yoga-app-design-review-b483cb` ở `c166a5d` (bằng `main`); không có tệp đang dở của người khác trong worktree này. Hành vi phải giữ nguyên:
  - đường khách ≤3 chạm;
  - lời mời (`?invite`) vẫn vào thẳng Hôm nay;
  - màn xem lại đồng ý (`reviewConsentScreen`);
  - đăng nhập bằng email/mã;
  - ba dòng lợi ích "đã chốt" trên màn chào (Owner 23/10).

## 4. Cố ý không đụng
- Runtime bảo vệ: `src/App.tsx`, `src/main.tsx`, `src/styles.css`, `src/mobile/`, `FlowStack`. Nếu khung trống màn chào do runtime gây ra thì dừng lại và báo Owner, không tự sửa.
- Chữ "đã chốt" của màn chào: không đổi một chữ nào.
- Hôm nay, Khám phá, chương trình 7 ngày, ô trợ lý: thuộc K2 theo R1.
- Đồng bộ tài khoản, đo ẩn danh, MFA: mỗi việc có kế hoạch R3 riêng.
- Nội dung duyệt trong `content/`: không sửa.
- Bản tiếng Anh: chỉ cập nhật khóa i18n tương ứng khi chữ tiếng Việt đổi, không viết lại.

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| Mở app (FlowStack `initial`) | Từ lần mở thứ hai, vào Hôm nay thay vì màn chào | Khách, học viên đã đăng nhập; lời mời và màn đồng ý giữ nguyên ưu tiên | `Prototype.tsx:395` hiện luôn chọn `ROUTES.welcome`; thêm spec "mở lần 2" |
| `AuthSessionRouter` | Phải chạy đúng khi màn đầu là Hôm nay | Đăng nhập qua liên kết email về đúng chỗ | `Prototype.tsx:429` chỉ chuyển hướng từ welcome/auth; spec auth-callback chạy lại |
| Cờ cục bộ "đã qua màn chào" | Khóa mới trong localStorage; Preferences trên native nếu đã có lớp bọc | Không chứa dữ liệu cá nhân; xóa dữ liệu app thì màn chào hiện lại | Đọc/ghi trong try/catch, lỗi thì coi như lần đầu |
| Màn kết thúc buổi (`ChutEndScreen`) | Xem 0 bài: về Hôm nay, không hỏi | Không ghi buổi rỗng (đã có điều kiện `watched >= 1`); X1 chia sẻ, X2 mời không đổi | spec chut-slice1 và chut end |
| Thẻ Tuần này (`WeekBlock`) | Bản đảo màu ở màn kết thúc | Hôm nay và Hành trình giữ kiểu hiện tại | Kiểm tương phản; ảnh chụp hai thiết bị mô phỏng |
| Hành trình (`journey.ts`, `JourneyScreen`) | Gọi tên hai số đếm, thẻ bản ghi còn một câu | Khóa tiếng Anh song song; không có phần trăm tiến bộ | spec guest-journal / journey |
| Cá nhân, Chi tiết tài khoản | Ẩn hàng chưa chạy; "Xuất hoặc xóa dữ liệu" trỏ tới chức năng xóa tài khoản đã có | Xóa tài khoản vẫn tới được | spec account-deletion |
| Thiết lập (A04), Đồng ý (A05) | Bỏ mã nội bộ khỏi dòng nhãn | Nội dung đồng ý, mã phiên bản lưu trên máy chủ không đổi | spec consent-policy |
| Hướng dẫn Khám phá | Sửa câu "chưa tự ghép video thành buổi" cho khớp với Chút | Không hứa AI, không nói chọn bài theo check-in | Đọc lại chữ |
| iOS 15 (INC-001) | CSS mới cho thẻ đảo màu, sửa font | Không `:has()`, `color-mix`, `dvh` thiếu fallback | `check:ios15` |

## 6. Bảo mật
- Không có bí mật, API, RLS hay migration mới.
- Cờ cục bộ chỉ là true/false, không chứa danh tính.
- Không đọc dữ liệu học viên mới.
- Không gửi gì ra ngoài.

## 7. Hoàn tác
- Mỗi mục (HV-07, 09, 10, 11, 12, 13, màn chào) là một commit riêng, nên revert được từng mục.
- Cờ màn chào: revert commit thì app lại mở màn chào mỗi lần. Cờ cũ còn trong máy không gây hại.
- Chưa push nên chưa có gì trên web hay điện thoại cần hoàn tác.

## 8. Các bước
| Bước | Nội dung | Ai làm (agent/mca) | Cỡ |
|---|---|---|---|
| 1 | Owner duyệt kế hoạch và bản chữ ở §12 | Owner | S |
| 2 | Tìm nguyên nhân khung trống và dấu tách ở màn chào (ảnh, font, thứ tự tải). Nếu nằm trong runtime bảo vệ thì dừng lại và báo | agent | S |
| 3 | HV-10 + câu hướng dẫn Khám phá: thay chữ nội bộ bằng bản chữ đã duyệt | agent | S |
| 4 | HV-09: ẩn hàng chưa chạy ở Cá nhân/Chi tiết tài khoản theo R2-4; nối "Xóa dữ liệu" với chức năng xóa tài khoản | agent | S |
| 5 | HV-07: cờ "đã qua màn chào", chọn màn đầu; thêm lối "Xem lại màn chào" trong Cá nhân | agent | S |
| 6 | HV-11: dừng ở 0 bài thì về Hôm nay | agent | S |
| 7 | HV-12 + HV-13: chữ Hành trình theo R2-2, thẻ Tuần này đảo màu theo R2-1 | agent | M |
| 8 | Cập nhật và thêm spec; chạy các cổng; xem trên iPhone và Pixel 10 mô phỏng | agent | M |
| 9 | Cập nhật PLAN.md, merge `--no-ff` vào `main` local, báo Owner | agent | S |

## 9. Cách thử
1. Mở app lần đầu (cửa sổ ẩn danh): thấy màn chào hiện ngay, không có khung trống, dấu ở dòng chữ nghiêng nằm đúng chỗ.
2. Bấm "Dùng thử", bắt đầu một Chút, bấm dừng ngay trước khi bài đầu chạy xong: app về Hôm nay, không hỏi cảm nhận.
3. Bắt đầu lại, xem hết ít nhất một bài: màn kết thúc có thẻ "Tuần này" chữ sáng trên nền xanh, đọc dễ.
4. Mở Hành trình: thấy "buổi tập" và "lần ghi cảm nhận" tách riêng, không có câu nào tự mâu thuẫn.
5. Mở Cá nhân và Chi tiết tài khoản: không thấy chữ kỹ thuật, không thấy hàng "chưa tiếp nhận"; "Xóa dữ liệu" mở được chức năng xóa tài khoản.
6. Đóng tab, mở lại cùng địa chỉ: vào thẳng Hôm nay.

## 10. Lệnh kiểm
- `npm run check:quick` (sau mỗi lần sửa)
- `npm run test:unit`
- `npm run test:runtime` cho các spec liên quan (Windows: `MCY_PLAYWRIGHT_CHANNEL=msedge`, `--timeout=90000`): chut-slice1, guest-fast-path, guest-journal, account-deletion, consent-policy, auth-callback, invite-link, flow-accessibility, cùng spec mới cho mở lần 2 và dừng ở 0 bài
- `npm run check:ios15`
- `npm run check:runtime`
- iPhone thật iOS 15 và Android thật: **CHƯA CHẠY** trong K0, trừ khi Owner yêu cầu cài lên máy

## 11. Rủi ro còn lại
- Vào thẳng Hôm nay có thể làm trượt lối đăng nhập qua liên kết email nếu `AuthSessionRouter` giả định màn đầu là màn chào. Đã đưa auth-callback vào lệnh kiểm.
- Nguyên nhân khung trống màn chào chưa rõ. Nếu nằm trong runtime bảo vệ, mục này phải chờ Owner cho phép sửa runtime.
- Native (Capacitor) có thể xóa localStorage khi hệ điều hành dọn bộ nhớ, làm màn chào hiện lại. Hậu quả nhẹ, chấp nhận.

## 12. Cần duyệt
- Duyệt kế hoạch này.
- Bản chữ đề xuất (HV-10, HV-12, câu Khám phá). Owner sửa trực tiếp nếu muốn:
  - "A04 · THIẾT LẬP TỐI THIỂU" → "BẮT ĐẦU"
  - "A05 · QUYỀN VÀ ĐIỀU KHOẢN" → "QUYỀN VÀ ĐIỀU KHOẢN"
  - "phiên bản 0.1" ở các dòng đồng ý → bỏ khỏi chữ hiển thị (mã phiên bản vẫn lưu trên máy chủ)
  - "Backend chưa gửi push hoặc email nhắc…" → ẩn cả hàng nhắc tập cho tới khi có thông báo thật (theo R2-4)
  - "Xuất hoặc xóa dữ liệu · Ứng dụng chưa tiếp nhận…" → "Xóa tài khoản và dữ liệu", mở chức năng xóa đã có; phần "xuất" ẩn cho tới khi làm
  - Hành trình: "{count} lần ghi" → "{count} buổi tập" và "{count} lần ghi cảm nhận" (hai dòng riêng)
  - Khám phá, hướng dẫn: "MCY chưa tự ghép video thành buổi tập…" → "Bạn có thể tập theo một chuỗi Chút hoặc chọn từng bài trong Khám phá. MCY chưa chọn bài dựa trên check-in."
- HV-07: đồng ý cho màn chào chỉ hiện lần đầu, kèm lối "Xem lại màn chào" trong Cá nhân.
- Không có thao tác ra ngoài: không push, deploy, cài máy hay Play. Mỗi việc đó cần Owner yêu cầu riêng.

## Progress
- [x] 1. Owner duyệt kế hoạch và bản chữ (30/11)
- [x] 2. Màn chào: khung trống, dấu tách (khung chờ tĩnh trong index.html; câu nghiêng chờ font)
- [x] 3. HV-10 + câu Khám phá (thêm: bỏ chữ "Supabase" ở Cá nhân, Đồng ý, Đăng nhập)
- [x] 4. HV-09 (dòng xóa ghi "Xóa vĩnh viễn, không hoàn tác được")
- [x] 5. HV-07 (khách quay lại vào thẳng Hôm nay; còn phiên đăng nhập thì vẫn qua màn chào để khôi phục)
- [x] 6. HV-11
- [x] 7. HV-12 + HV-13 (HV-13: mã hiện tại đã là chữ ngà trên xanh đậm, đo ~12:1; thêm kiểm hồi quy, không đổi CSS)
- [x] 8. Spec và cổng kiểm (test:unit, check:ios15, check:runtime PASS; spec trình duyệt liên quan PASS)
- [x] 9. PLAN.md, merge (bd233b6), push `origin/main` 30/11, báo Owner
- [x] Owner thử trên Preview và xác nhận (30/11)
