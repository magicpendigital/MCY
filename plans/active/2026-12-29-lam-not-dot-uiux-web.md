<!-- plan-template v1 -->
# Kế hoạch — Làm nốt việc còn lại của đợt UI/UX và web

Trạng thái: đã duyệt (29/12). Lập **trước khi sửa code**; đây cũng là phiếu tiếp nhận (intake) theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md). Kiểm bằng `npm run check:plan plans/active/<tệp>.md`. Khi xong, cập nhật `PLAN.md`.

## 1. Mục tiêu
Owner (chat, 29/12): "Rà soát các task trong phase đã triển khai hết chưa? Nếu chưa, hoàn thành các task còn lại. Nếu đã hoàn thành hết, chuyển archived." Rà [kế hoạch triển khai U/S/T](../../docs/status/uiux-seo-review-2026-12-23/IMPLEMENTATION-PLAN.vi.md) và [việc phát hiện khi làm đợt 1](../backlog/2026-12-24-phat-hien-khi-ve-dot1.md), làm phần agent làm được mà không cần quyết định mới.

## 2. Tiêu chí xong
- Bốn ảnh xem trước link mời dùng đúng dấu "Khoảng mở" của `brand/assets/`; chữ trên ảnh giữ nguyên.
- "Đổi vùng" sau khi đã xong ít nhất một bài: buổi vẫn được ghi (như mũi tên ← và Back), màn đi tới không đổi.
- Màn đồng ý và onboarding không còn hiện mã lỗi kiểu `account_changed`; dùng câu đã có sẵn trong app.
- Mô tả ngắn Play đã duyệt nằm trong bản nháp trang cửa hàng; có phiếu đo trợ lý AI (S3); có số LCP giả lập của bốn trang (S6).
- `npm run check:quick`, `test:unit`, `check:ios15` và các spec liên quan xanh.

## 3. Phạm vi sửa
- `scripts/make-invite-previews.mjs`, `public/share/og-*.png` (bốn ảnh link mời).
- `src/screens/chut/` (màn chuỗi, màn kết thúc, một tệp ghi buổi dùng chung).
- `src/screens/consent/ConsentFooter.tsx`, `src/screens/onboarding/OnboardingScreen.tsx`, `src/backend/consentPersistence.ts` (chỉ tách hằng câu chữ).
- `tests/`, `docs/release/PLAY_LISTING_PRODUCTION_1_0.vi.md`, `docs/status/`, `plans/`, `PLAN.md`.
- Mức rủi ro cao nhất: R1 theo [review matrix](../../.claude/skills/mcy-change-review/references/review-matrix.md), vì đổi hành vi ghi buổi trên máy người học, qua đường ghi và cổng đồng ý sẵn có; không đổi backend.
- Thiết kế (cổng [mcy-design-gate](../../.claude/skills/mcy-design-gate/SKILL.md)): ảnh link mời theo bảng D1-0 câu H4 (Owner "Duyệt đợt 1 theo đề xuất", 24/12); "Đổi vùng" miễn: sửa lỗi mất dữ liệu, không đổi bố cục, luồng hay chữ; lỗi đồng ý/onboarding miễn: sửa lỗi hiện mã lỗi, dùng câu đã có trong app, không đổi bố cục.
- Hiện trạng: commit 4b352be, không có tệp dở của người khác; giữ nguyên: "Dừng chuỗi", ←, Back, màn đau, ngày của chương trình 7 ngày, mọi câu đã chốt.

## 4. Cố ý không đụng
- `src/mobile/FlowStack.tsx` (lỗi vuốt cạnh): tệp runtime bảo vệ, cần Owner cho phép.
- Chữ trên bốn ảnh link mời: đề xuất đổi "Vài phút" sang số phút từng vùng trái với bản chốt 29/11, hỏi Owner trước.
- Câu báo "điều khoản đã cập nhật" (D1-0 E4): chưa có chữ được duyệt.
- Giới hạn chờ khi lưu đồng ý: ghi đồng ý có thể vẫn tới máy chủ sau khi hết giờ, cần phiếu riêng.
- U10, đăng ký Search Console/Bing/Cốc Cốc, duyệt bốn trang giới thiệu: chỉ Owner làm được.
- S7, S9, D1–D5: kế hoạch đặt sau M1.

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| Nút "Đổi vùng" trên màn chuỗi | Ghi buổi khi đã xong ≥ 1 bài | Khách và người đăng nhập; chưa xong bài nào thì không ghi | Spec mới trong `tests/android-back.spec.ts` |
| Màn kết thúc chuỗi | Phần đếm buổi chuyển sang tệp dùng chung | Đếm đúng một lần mỗi lượt; câu trả lời sau buổi giữ nguyên | `tests/chut-slice1.spec.ts`, `practice-sync.spec.ts` |
| Chân màn đồng ý, onboarding | Câu lỗi khi lưu hỏng | Câu lỗi người học đọc được giữ nguyên | `tests/consent-screen.spec.ts` |
| `/share/og-*.png` | Dấu thương hiệu | Link mời `/tap/*` | `tests/invite-link.test.mjs`, xem ảnh |

Không đổi schema, API, vai trò, đồng ý, runtime bảo vệ, cấu hình build. iOS 15: không thêm CSS hay API mới; chạy `check:ios15`.

## 6. Bảo mật
- Không bí mật, không thư viện mới, không thao tác ghi lên staging. Việc gửi buổi lên tài khoản dùng đúng hàm và điều kiện đồng ý hiện có.

## 7. Hoàn tác
- Revert PR. Ảnh link mời cũ quay lại theo revert; các app chat có thể giữ ảnh cũ trong bộ nhớ đệm một thời gian.

## 8. Các bước
| Bước | Nội dung | Ai làm (agent/mca) | Cỡ |
|---|---|---|---|
| 1 | Dấu trên bốn ảnh link mời | agent | S |
| 2 | "Đổi vùng" không mất buổi, kèm spec | agent | S |
| 3 | Câu lỗi đồng ý/onboarding | agent | S |
| 4 | Mô tả ngắn Play, phiếu đo S3, số LCP S6, kiểm web thật | agent | S |
| 5 | Chuyển phiếu đợt 2 UI/UX đã xong, cập nhật PLAN và backlog, cổng kiểm, PR nháp | agent | S |

## 9. Cách thử
1. Trên bản Preview sau khi gộp: chọn một vùng, xem hết bài 1, bấm "Đổi vùng", mở Hành trình: buổi có trong tuần này.
2. Mở `/share/og-co-vai.png`: dấu giống biểu tượng app.

## 10. Lệnh kiểm
- `npm run check:quick`
- `npm run test:unit`, `npm run check:ios15`
- Playwright: `android-back`, `chut-slice1`, `practice-sync`, `chut-sequence-pain`, `consent-screen`, `programme`, `invite-link`

## 11. Rủi ro còn lại
- Chưa thử trên máy thật, iOS 15, TalkBack.
- Cử chỉ vuốt cạnh vẫn chưa ghi buổi (tệp runtime bảo vệ).

## 12. Cần duyệt
- Gộp PR vào `main` (đổi web đang chạy): chờ Owner.

## Progress
- [x] 1
- [x] 2
- [x] 3
- [x] 4
- [x] 5
