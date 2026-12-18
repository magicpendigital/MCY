<!-- plan-template v1 -->
# Kế hoạch — S6 màn Owner AI (cổng và ngân sách)

> **ĐÃ ĐÓNG 18/12/2026** — Owner xác nhận "Đóng" trong chat ngày 18/12/2026 (dòng 20 PLAN.md). Chuyển từ `plans/active/`; nội dung giữ nguyên. AI vẫn **tắt**; các cổng M3 và việc còn lại xem [Lộ trình tổng thể](../active/2026-12-17-master-roadmap-to-launch.md) và [ai-provider-gateway](../active/2026-12-05-ai-provider-gateway.md). Trạng thái "chờ duyệt" trong thân kế hoạch là trạng thái lúc lập, không được hiểu là Owner đã duyệt màn S6 bằng câu "Đóng".

Trạng thái: chờ duyệt (lập 4/12/2026 trước khi sửa code; điều phối viên giao bước S6 của kế hoạch `plans/active/2026-12-05-ai-provider-gateway.md`). Đây cũng là phiếu tiếp nhận theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md). Kiểm bằng `npm run check:plan`.

## 1. Mục tiêu
Thay tab "Cấu hình AI" của workspace Owner bằng màn mới theo bảng AI1–AI5 (trang "Trợ lý AI · cổng và ngân sách", artifact e275f65e-579c-44e5-b71d-e937fcaa7bc3): tiền hôm nay, trần chi mỗi ngày (mặc định US$1, không trần có hộp xác nhận), ba cổng OpenRouter / Anthropic / Gemini (khóa có/không + dấu, không bao giờ hiện khóa), xác nhận từng loại, chế độ thử nghiệm Gemini (hộp 8, hộp 9 ghi lại, sắp hết hạn, hết hạn, dải vàng thường trực), bảng giá model có xác nhận, thứ tự cổng và model bằng nút lên/xuống, model chỉ chọn từ danh sách sống `read_ai_models`. Đường `save_ai` cũ (không `provider`) không còn gọi được từ giao diện. Owner duyệt AI1–AI5 ngày 5/12 (chat, ghi ở kế hoạch gateway mục "Owner duyệt bảng S6").

## 2. Tiêu chí xong
- Tab "Cấu hình AI" hiện bốn mục: Tổng quan và ngân sách, Thứ tự cổng và model, Khi lỗi thì sao?, Cấu hình cũ (chỉ đọc); chữ tiếng Việt đúng bảng.
- Mọi lần lưu gửi số bản đang xem; xung đột giữ giá trị đang nhập; 503 sau `set_ai_provider_ack` không tự gửi lại.
- Hạn thử nghiệm hiện theo giờ Việt Nam, lấy ngày sớm hơn; "còn N ngày" làm tròn xuống, dưới 1 ngày "còn dưới 1 ngày".
- Không có ô gõ mã model; mọi `save_ai` từ giao diện có `provider`.
- `npm run check:quick`, `npm test`, `npm run check:ios15`, `npm run check:runtime`, `npm run check:plan`, `npm run build`, spec Playwright staff mới (dữ liệu giả) PASS.

## 3. Phạm vi sửa
- `src/staff/` (màn mới, helper thuần, CSS riêng, `owner.tsx` tab AI), `src/staff/useControlPlane.ts` (trả thêm thân lỗi), `tests/` (test helper Node, spec Playwright staff mới, cập nhật spec cũ dùng form AI cũ), `scripts/run-suite.mjs` + `package.json` (đăng ký test Node), plan này.
- Mức rủi ro cao nhất: R2 theo review matrix, vì màn Owner điều khiển tiền và bên nhận lời nhắc học viên (máy chủ vẫn kiểm Owner và mọi điều kiện; client không mở thêm quyền).
- Thiết kế (cổng mcy-design-gate): AI1–AI5, Owner duyệt 5/12 (bản `1796349148-538a`); bản sống hiện `1796366333-6bfb` thêm trạng thái hạn 30 ngày và hộp 9 theo đề xuất Owner đã đồng ý — phần mới ghi trên AI5 là "chưa phải duyệt của Owner", báo lại trong phần cần duyệt.
- Hiện trạng: nhánh `claude/ai-s6-owner-screen` cắt từ `main` 898ed81, cây sạch; hành vi phải giữ: cổng Owner (`read_ai`) cho mọi tab, cách ly yêu cầu khi đổi tài khoản, không tự gửi lại khi không rõ kết quả.

## 4. Cố ý không đụng
- Backend (`supabase/functions`, migration): không gỡ đường `save_ai` cũ ở máy chủ (R3-#11 chỉ gỡ ở giao diện).
- Runtime bảo vệ, `src/Prototype.tsx`, `src/prototype.css`: không liên quan.
- AI6 (đồng ý học viên): ngoài phạm vi.

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| `?workspace=owner` tab Cấu hình AI | màn mới thay form cũ | Owner; các tab khác giữ nguyên | spec mới + spec cũ cập nhật |
| `owner-control-plane` | gọi các thao tác S4 đã có | chỉ Owner; máy chủ kiểm lại | `tests/owner-ai-budget.test.mjs` đã có |
| `useControlPlane` | trả thêm `body` lỗi | mọi panel staff | thêm trường, không đổi trường cũ |
| spec cũ dùng `.owner-ai-form` | cập nhật bộ chọn | cách ly tài khoản, không gửi lại | chạy lại spec |

Xét: giao diện/ngôn ngữ/trợ năng (nhãn, nút lên/xuống có aria-label), dữ liệu/API (chỉ thao tác có sẵn), danh tính (Owner kiểm ở máy chủ), AI (không gọi thật), runtime bảo vệ (không đụng), iOS 15 (staff vẫn qua `check:ios15`), quy trình.

## 6. Bảo mật
- Không có ô nhập hay hiện khóa; chỉ "có/chưa có" và dấu 12 ký tự do máy chủ trả.
- Test chỉ dùng `https://mcy-playwright.invalid` và dữ liệu giả; không gọi staging, không gọi nhà cung cấp.
- Không thư viện mới.

## 7. Hoàn tác
- Revert các commit của nhánh; máy chủ không đổi nên quay về màn cũ không cần migration.

## 8. Các bước
| Bước | Nội dung | Ai làm (agent/mca) | Cỡ |
|---|---|---|---|
| 1 | Helper thuần + test Node | agent | S |
| 2 | Màn mới + CSS + nối `owner.tsx` | agent | L |
| 3 | Spec Playwright staff + cập nhật spec cũ | agent | M |
| 4 | Cổng kiểm, báo cáo | agent | S |

## 9. Cách thử
1. Mở workspace Owner (bản xem trước, dữ liệu giả của test), bấm "Cấu hình AI".
2. Xem tiền hôm nay, đổi trần, thử "Không đặt trần" (phải đánh dấu ô "Tôi hiểu").
3. Mục "Thứ tự cổng và model": đưa cổng lên/xuống, thêm model từ danh sách, xem dải vàng Gemini.

## 10. Lệnh kiểm
- `npm run check:quick`
- `npm test`, `npm run check:ios15`, `npm run check:runtime`, `npm run build`
- `npx playwright test tests/owner-ai-budget.spec.ts` (+ spec cũ đã cập nhật), Windows `MCY_PLAYWRIGHT_CHANNEL=msedge`, `--timeout=90000`

## 11. Rủi ro còn lại
- Migration S3 và Edge S4 chưa áp: màn mới gọi thao tác mà staging chưa có; trước S10 màn sẽ báo lỗi đọc (không hiện số cũ).
- iPhone thật iOS 15, TalkBack, control plane thật: CHƯA CHẠY.

## 12. Cần duyệt
- Owner xem các chỗ bảng vẽ chưa rõ ghi trong báo cáo (phân loại lượt bị chặn, trạng thái "Google báo chờ", dòng nhật ký hộp 9, mã bản chữ gói miễn phí).
- Gộp vào `main` và push: chưa làm, cần Owner/điều phối viên yêu cầu.

## Progress
- [x] 1 Helper + test Node (60f58f1)
- [x] 2 Màn mới (5b644c8, 6d21df6)
- [x] 3 Spec Playwright (0795e61 spec mới 21 test; c549f7c chuyển spec cũ sang màn mới)
- [x] 4 Cổng kiểm (4/12 trên nhánh claude/ai-s6-owner-screen): npm test, check:ios15, check:runtime, check:plan, build, test:sites, Playwright staff — PASS. iPhone thật iOS 15, TalkBack, control plane thật: CHƯA CHẠY. Chưa gộp main, chưa push.
- [x] 5 Sửa theo review độc lập (5/12): công tắc AI giữ đúng sau khi đổi tab (f0a7206); ô tiền không nhóm hàng nghìn, từ chối "1.000" mơ hồ (b1cac0c); xác nhận gắn bản chữ đã hiện (d251db2); khoá xác nhận giữ tới khi tải lại thật xong (dc17ae6); focus/Escape/Tab theo từng bước hộp thoại, khoá khi đang gửi (d8d1787); bản nháp cũ không ghi đè bản mới hơn, có "Áp lại chỉnh sửa của tôi" (046ca95); các nit: miễn phí ↔ trả phí, ngày xem giá ≤ hôm nay, tối đa 30 model, phí theo fee_factor, báo khi thao tác bị bỏ qua vì đang bận, chip "môi trường" (112a7ef); test đổi tài khoản cho read_ai_budget / read_ai_models / set_ai_budget_cap (c132f0b). Cổng kiểm lại 5/12: check:quick, npm test, check:ios15, check:runtime, check:plan, build, test:sites — PASS; Playwright (msedge, --timeout=90000) owner-ai-budget + staff-request-isolation + learner-ux + practice-flow: 103/104 PASS; 1 lỗi ở learner-ux "free course detail…" (danh mục khóa học, nhánh này không đụng), chạy riêng lại PASS. Chưa gộp main, chưa push.
