<!-- plan-template v1 -->
# Kế hoạch — E3 giao diện: Dùng thử sớm và Góp ý (màn học viên + màn Owner)

Trạng thái: đã duyệt (2026-12-08, Owner: "Bắt đầu E3"). Lập **trước khi sửa code**; đây cũng là phiếu tiếp nhận (intake) theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md). Kiểm bằng `npm run check:plan plans/active/2026-12-08-early-access-ui-e3.md`. Khi xong, cập nhật `PLAN.md`.

## 1. Mục tiêu
Làm giao diện cho hai backend đã gộp `main` cục bộ 8/12 (`mcy-early-access`, `mcy-feedback`, chưa áp staging): (a) học viên: lối vào Cá nhân › "Dùng thử sớm" và "Góp ý", thẻ trên Hôm nay khi có chương trình mở, màn đăng ký (bấm "Tham gia"/"Vào hàng chờ" là đồng ý dts-1), màn trạng thái/rút lui, màn góp ý (khách và tài khoản, bản nháp trên máy); (b) Owner: tab "Dùng thử sớm" (tạo/sửa/đóng/mở lại chương trình, thêm chỗ, danh sách thành viên và hàng chờ, rút người kèm ô "Không cho đăng ký lại") và tab "Góp ý" (hộp thư, lọc, trạng thái, ghi chú, xóa). Theo đúng bảng đã duyệt E0a–E0e trên canvas và bảng quyết định 14 mục trong [kế hoạch gốc](2026-12-06-early-access-and-feedback.md) (Owner 8/12).

## 2. Tiêu chí xong
- Mọi màn khớp bảng đã duyệt (bố cục, chữ trong bảng; chữ dts-1 đúng bản [nháp đã duyệt nội dung](../../docs/product/EARLY_ACCESS_TERMS_DTS1_DRAFT.vi.md)); chữ chưa có trong bảng ghi rõ "nháp" trong báo cáo, không tự coi là đã chốt.
- Học viên: tham gia, vào hàng chờ (có vị trí), rút lui, trạng thái bị chặn (câu trung tính, không lý do), gửi góp ý khi khách và khi có tài khoản, ngoại tuyến giữ nháp không tự gửi lại; không có AI hay thẻ nào hiện cho khách ở màn đăng ký (cần tài khoản đã xác nhận email).
- Owner: các thao tác trên gọi đúng hành động Owner của backend; không hiện email/dữ liệu ngoài những gì hợp đồng trả.
- Playwright (fixture, không chạm staging) cho từng luồng chính; `npm run check:quick`, `npm test`, `npm run check:ios15`, `npm run check:runtime` PASS.

## 3. Phạm vi sửa
- Học viên (một người viết): `src/earlyAccess/`, `src/feedback/` (mới), điểm gắn tối thiểu vào Cá nhân và Hôm nay (`src/Prototype.tsx`, `src/prototype.css`, `src/screens/`), `src/i18n/` (khóa chữ). Dùng `src/backend/earlyAccessClient.ts` và `src/backend/feedbackClient.ts` đã có.
- Owner (một người viết): `src/staff/` (tệp mới + điểm gắn tối thiểu ở `owner.tsx`, CSS riêng), dùng hành động Owner của `owner-control-plane`.
- Hai việc khác tệp; điểm gắn chung tối thiểu, Claude gộp tay.
- Mức rủi ro cao nhất: **R2** (giao diện trên hợp đồng R3 đã rà soát; có đồng ý dts-1 và dữ liệu cá nhân).
- Thiết kế (cổng [mcy-design-gate](../../.claude/skills/mcy-design-gate/SKILL.md)): bảng E0a–E0e trên canvas (`project/E0*.dc.html`), Owner duyệt 8/12; bổ sung E0a (ô chặn, ngày đóng bắt buộc) và E0b màn 9 (bị chặn) đã vẽ 8/12.
- Hiện trạng: commit `28a919d`; tệp đang dở của người khác: không (chỉ `tmp/` chưa theo dõi); hành vi đang chạy phải giữ: mọi màn Cá nhân/Hôm nay hiện có, iOS 15.

## 4. Cố ý không đụng
Tệp runtime được bảo vệ (`src/App.tsx`, `src/main.tsx`, `src/styles.css`, `src/mobile/`, `vite.config.ts`, `worker/index.js`); backend (migration, Edge) đã gộp và rà soát; chữ "đã chốt"; chữ đồng ý AI; thanh toán.

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| Cá nhân, Hôm nay | thêm hàng "Dùng thử sớm", "Góp ý" và thẻ có điều kiện | mọi học viên; khách thấy Góp ý, không thấy đăng ký | Playwright, ảnh chụp |
| Màn Owner | hai tab mới | chỉ Owner; giảng viên không thấy | test vai bằng fixture + backend đã kiểm vai |
| Mạng | gọi Edge mới; khách gọi `mcy-feedback` bằng `fetch` riêng (không dùng `supabase.functions.invoke` vì gửi khóa anon làm Bearer sẽ bị 401) | iOS 15: không `.at()`, `structuredClone`, v.v. | `check:ios15` |
| Dữ liệu cục bộ | bản nháp góp ý trên máy | xóa khi gửi thành công / khi xóa tài khoản | test |

## 6. Bảo mật
- Không bí mật phía client; danh tính lấy từ token, không từ nội dung; hiển thị văn bản người dùng nhập bằng text (không HTML); không gửi dữ liệu cá nhân vào URL; công tắc "gửi kèm phiên bản và tên màn" bật sẵn và có xem trước giá trị thật (Owner 8/12 câu 11).

## 7. Hoàn tác
Gỡ điểm gắn ở Cá nhân/Hôm nay/`owner.tsx`; backend chưa áp staging nên không ảnh hưởng người dùng thật.

## 8. Các bước
| Bước | Nội dung | Ai làm (agent/mca) | Cỡ |
|---|---|---|---|
| 1 | Màn học viên (2a) | agent Opus 5.5 high, worktree | L |
| 2 | Màn Owner (2b) | agent Opus 5.5 high, worktree | M |
| 3 | Rà soát độc lập từng nhánh | agent Opus 5.5 high | M |
| 4 | Gộp, cổng đầy đủ, PLAN.md | Claude | S |

## 9. Cách thử
1. Owner mở web bản xem trước, vào Cá nhân › Dùng thử sớm (cần chương trình mở; khi chưa áp staging chỉ xem được bằng bản fixture của test).
2. Gửi một góp ý khi chưa đăng nhập; thử ngoại tuyến: nháp còn nguyên.

## 10. Lệnh kiểm
- `npm run check:quick`, `npm test`, `npm run check:runtime`, `npm run check:ios15`, Playwright các spec mới (`MCY_PLAYWRIGHT_CHANNEL=msedge`, `--timeout=90000`).

## 11. Rủi ro còn lại
- Chưa thử iPhone iOS 15, Safari, Air1 Ultra, TalkBack; chưa thử với backend thật (chưa áp staging).
- Chữ ngoài bảng và bản dts-1 chưa qua pháp lý.

## 12. Cần duyệt
- Không có quyết định mới; push, áp staging và deploy cần yêu cầu riêng của Owner.
- Nút "Chép email" (bảng E0a, E0d): Owner đồng ý 9/12; chuyển sang kế hoạch [2026-12-09-owner-copy-contact](../done/2026-12-09-owner-copy-contact.md) (RPC có nhật ký, Edge, nút UI), đã xong trên nhánh, chưa áp staging.

## Progress
- [x] 2a màn học viên (08/12, nhánh worktree-agent-a684ba288cf0f1580: màn Dùng thử sớm + Góp ý, test đơn vị + Playwright giả lập; đã rà soát độc lập và sửa)
- [x] 2b màn Owner (08/12, nhánh worktree-agent-a000eeb4694d8113b: tab "Dùng thử sớm" + "Góp ý"; đã rà soát độc lập và sửa)
- [x] rà soát độc lập (hai nhánh, mỗi nhánh một người rà riêng, lỗi đã sửa)
- [ ] gộp và cổng đầy đủ
