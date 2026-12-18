<!-- plan-template v1 -->
# Kế hoạch — Giao diện AI theo bảng AI7–AI14 đã duyệt (6/12): dừng + "Bài nhẹ", kết quả lớp 2, trang bài học gọn, ô nhập 3b + đồng ý, màn Owner "Cho AI chọn" và 3 tầng dự phòng

> **ĐÃ ĐÓNG 18/12/2026** — Owner xác nhận "Đóng" trong chat ngày 18/12/2026 (dòng 20 PLAN.md). Chuyển từ `plans/active/`; nội dung giữ nguyên. AI vẫn **tắt**; các cổng M3 và việc còn lại xem [Lộ trình tổng thể](../active/2026-12-17-master-roadmap-to-launch.md) và [ai-provider-gateway](../active/2026-12-05-ai-provider-gateway.md).

Trạng thái: bắt đầu làm (2026-12-06). Lập **trước khi sửa mã**. Gốc: `main` `8ab59c9`. Phiếu tiếp nhận của phần giao diện sau khi Owner chốt 7 đề xuất ("Đồng ý 7 đề xuất", 6/12, ghi trong [kế hoạch hướng bạn đồng hành](../active/2026-12-06-ai-companion-direction.md) mục 12) và chọn phương án A cho bộ lọc nhóm tuổi (mục 13). Cổng thiết kế: bảng AI7, AI8, AI9, AI10, AI10b, AI11, AI12, AI13 trên canvas [Uxw44YQsBvUdCFffPfPcHg](https://claude.ai/artifact/Uxw44YQsBvUdCFffPfPcHg) bản `1796494759-d0cb` được Owner duyệt bằng lời trong chat 6/12 (AI14 chỉ là ý tưởng giai đoạn 2, **không** làm).

## 1. Mục tiêu
Nối giao diện học viên và Owner cho các lớp AI đã có phần máy chủ (lớp 2 chọn bài, lớp 3a/3b hiểu câu), theo bảng đã duyệt: gọn, chữ giải thích và chính sách nằm trong biểu tượng "i"; ô nhập nhiều dòng 1.000 ký tự; màn dừng chỉ có câu dừng đã chốt, dòng cơ sở y tế gần nhất và một nút "Bài nhẹ" gập; không có trường tuổi; AI vẫn TẮT mặc định.

## 2. Tiêu chí xong (chia lát, mỗi lát một nhánh)
- **U1 Owner (vùng Staff, song song):** màn "Cho AI chọn" (bảng AI10) và hiển thị chuỗi Chính → Dự phòng 1 → Dự phòng 2 (AI10b) trong `src/staff/`, dùng hành động `read_ai_catalog`/`set_ai_catalog` đã có ở Edge; chữ giải thích trong "i".
- **U2 Học viên A (vùng Learner, một người viết):** màn dừng (AI9: câu dừng đã chốt + "Hãy đến cơ sở y tế gần nhất…" + nút "Tìm cơ sở y tế gần nhất" mở bản đồ bằng truy vấn tìm kiếm, không đọc vị trí + nút "Bài nhẹ" gập chứa mọi bài), màn kết quả lớp 2 (AI11), trang bài học gọn (AI13), thẻ "i". Không trường tuổi.
- **U3 Học viên B (sau U2, cùng vùng):** đồng ý 3b (AI7, gồm dòng tự xác nhận "từ 16 tuổi trở lên", không lưu tuổi), ô nhập (AI8: nhiều dòng, 1.000 ký tự, bộ đếm ở 100 ký tự cuối, chip chỉ sau khi máy hiểu), từ chối/lỗi (AI9), nối 3a + gọi `chut-intent-1`; đổi `CHUT_INTENT_MAX_CHARS` 120 → 1.000 ở cả `src/chut/chutIntentText.ts` và bản sao Edge (byte giống nhau) kèm test.
- Mỗi lát: `npm run check:quick`, `npm test`, `npm run check:ios15` PASS; kiểm hiển thị bằng Playwright (Edge) trên khung điện thoại; báo CHƯA CHẠY cho iPhone iOS 15 thật, Air1 Ultra, TalkBack.

## 3. Phạm vi sửa
- U1: `src/staff/AiOwnerPanel.tsx`, `AiProvidersSection.tsx`, `AiOwnerDialogs.tsx`, `aiOwnerTypes.ts`, `aiOwnerHelpers.ts`, `owner-ai.css`, `useControlPlane.ts` (nếu cần), test `tests/*owner*`.
- U2/U3: `src/screens/chut/*`, `src/practice/*`, `src/screens/account/*` (đồng ý), `src/i18n/chut.ts`, `src/chut/*`, trang bài học (`src/courses/`, `src/library/` theo chỗ thật), `src/Prototype.tsx`/`prototype.css` chỉ khi buộc; `supabase/functions/_shared/chutIntentText.ts` (bản sao); test tương ứng.
- Mức rủi ro cao nhất: R3 (đồng ý, chữ gửi nhà cung cấp AI, màn học viên cũ trên iOS 15).

## 4. Cố ý không đụng
Runtime bảo vệ (`src/App.tsx`, `src/main.tsx`, `src/styles.css`, `src/mobile/`, `vite.config.ts`, `worker/`, `scripts/prepare-sites-build.mjs`); chữ đồng ý `ai-processing-review-1.0`; danh sách 46 từ dừng và `CHUT_STOP_LIST_STATUS`; migration; secret; không bật AI; không deploy Edge; không push; không gọi nhà cung cấp thật; không sửa chữ "đã chốt" ngoài câu dừng Owner đã đổi; AI14 (bạn đồng hành) không làm.

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thay đổi | Hành vi cần giữ | Bằng chứng |
|---|---|---|---|
| Màn dừng (`ChutPainScreen`), hiện câu dừng | thêm dòng cơ sở y tế + nút gập | câu dừng chốt nguyên văn, không gọi AI | test + Playwright |
| Lớp 2 (`PracticeFlowScreen`) | bố cục gọn, "i" | hợp đồng `reviewed-practice-2`, đồng ý hiện có | `test:practice-assistant`, spec |
| Trang bài học | bỏ nhãn chính sách khỏi nội dung chính, chuyển vào "i" | lời đã chốt không đổi nghĩa; Owner duyệt chỗ chuyển (AI13) | ảnh chụp |
| Ô nhập + 1.000 ký tự | bản sao Edge byte giống | từ dừng, định danh, tuổi dưới 16 trong câu vẫn từ chối | `test:chut-layer3`, `chut-intent-*` |
| Màn Owner | màn mới + 3 tầng | Owner-only, giảng viên bị từ chối | test handler |
| iOS 15 (INC-001) | mọi CSS/TSX mới | không tính năng cấm | `check:ios15` |

## Bảo mật
Đầu vào ô nhập là không tin cậy: quét từ dừng/định danh/tuổi trên máy rồi máy chủ quét lại; không ghi câu vào log hay lưu trữ; không khóa/secret trong client; đồng ý ghi qua RPC có sẵn (`ai_free_text`), không tự đặt trạng thái; màn Owner chỉ gọi hành động Owner của Edge.

## Cần duyệt
Không có quyết định mới: bảng đã được Owner duyệt. Owner xem chữ cuối của đồng ý 3b, nơi hỗ trợ và tên nhà cung cấp khi bản chạy sẵn sàng; deploy Edge, push, bật AI chỉ khi Owner yêu cầu.

## Hoàn tác
Mỗi lát một nhánh và commit nhỏ; revert commit là đủ. Mọi giao diện AI nằm sau cổng AI tắt mặc định, nên không lộ ra người dùng khi chưa bật.

## Cách thử
Owner mở `npm run dev` hoặc bản Preview sau khi gộp: màn dừng (gõ "chóng mặt"), "Bài nhẹ" bấm mở/đóng, thẻ "i", màn Owner "Cho AI chọn". Khi AI tắt: học viên không thấy ô nhập 3b.

## Lệnh kiểm
`npm run check:quick`, `npm test`, `npm run check:ios15`, spec Playwright của màn đổi (`MCY_PLAYWRIGHT_CHANNEL=msedge`).

## 6. Rủi ro còn lại
Hot files `Prototype.tsx`/`prototype.css`: một người viết; chữ nháp trong bảng (nơi hỗ trợ, dòng 115, tên nhà cung cấp trong chữ đồng ý) vẫn là bản nháp, Owner phải duyệt chữ cuối; AI chưa bật, nên màn kết quả/ô nhập chỉ kiểm bằng fixture.

## Progress
- [x] 1 Kế hoạch này
- [x] 2 U1 màn Owner (nhánh riêng `worktree-agent-ae86e2ce0b03817c9`, commit 083ebc3, 96003d3, 37694ec, sửa sau rà soát 750bef1, 6ad49c3; 06/12/2026, Windows, msedge): "Cho AI chọn" trong Duyệt nội dung (bảng AI10) và chuỗi Chính → Dự phòng 1 → Dự phòng 2 → quy tắc với 3 / 40 s / 120 s đọc từ `aiFailover.ts` (bảng AI10b). PASS `npm run check:quick`, PASS `npm test` (gồm `test:ai-catalog-screen` 15 test), PASS `npm run check:ios15` (chỉ kiểm tĩnh), PASS `tests/owner-ai-catalog.spec.ts` 11/11, PASS hồi quy `owner-ai-budget`, `content-review*`, `content-hub`, `auth-callback`, `teacher-content` 90/90; ảnh 390 px và 1280 px trong `test-results/` (không tràn ngang). CHƯA CHẠY: iPhone iOS 15 thật, TalkBack, Edge thật. Chữ nháp chờ Owner chốt; độ dài bài video chưa có trong `read_ai_catalog`/`list_content` (màn đọc qua `read_content`).
- [x] 3 U2 học viên A (2026-12-06, nhánh `worktree-agent-a8657bd932cf3c950`, commit `329effa` màn dừng + "i", `54dccb6` trang bài học, `6f6f51e` màn kết quả, commit sửa test kế tiếp). Bằng chứng: `check:quick` PASS, `npm test` PASS, `check:ios15` PASS (tĩnh); Playwright Edge 8 spec (chut-slice1, learner-ux, video-progress, lesson-thumbnails, content-catalog, discover-finder, practice-flow, ai-free-tier-consent) 103/105 PASS, 2 lỗi do test (khẳng định sai mô tả, cỡ eyebrow) đã sửa và chạy lại PASS. Ảnh 390 và 1280 px trong `test-results/`. Khoảng cách với bảng: client vẫn hợp đồng v1 (AI bắt đầu bằng nút, lỗi có mã vẫn hiện, hai bước `start_plan`); hỏi nhịp/hướng dẫn chỉ khi máy chủ hỏi lại; thẻ quy tắc không có chip sàn, không ảnh. Chữ nháp mới cần Owner duyệt. CHƯA CHẠY: iPhone iOS 15 thật, Air1 Ultra, TalkBack, AI thật, liên kết bản đồ trong Capacitor.
- [x] 4 U3 học viên B (2026-12-06, nhánh `worktree-agent-a4f3f10166c1540f9`, commit `2d9d1e2` giới hạn 120 → 1.000 ở cả hai bản `chutIntentText.ts`, `91a15b6` ô viết + đồng ý `ai_free_text` + nối `chut-intent-1`, `db46697` spec Playwright). Bằng chứng (Windows, msedge): `check:quick` PASS, `npm test` PASS (gồm `test:chut-text` 13 test mới, `test:chut-intent`/`test:chut-layer3` có test biên 1.000 và đầu vào xấu), `check:ios15` PASS (tĩnh); Playwright `chut-text-box.spec.ts` 13/13 PASS (vắng khi khách/AI tắt/chưa đồng ý AI, có khi bật, bộ đếm 1.000, đồng ý và từ chối ghi `ai_free_text` bản `ai-free-text-review-1.0`, rút trong Quyền riêng tư, dừng y tế và tự hại từ máy và từ máy chủ, lỗi định danh, 10 s, Dừng, 125 s); hồi quy chut-slice1, ai-free-tier-consent, practice-flow, learner-ux 82/82 PASS. Ảnh 390 và 1280 px trong `test-results/screenshots/chut-text/` (không tràn ngang). Khoảng cách với bảng: phút và cảm giác chưa đổi chuỗi bài (chỉ vùng), máy chủ hỏi lại phút hiện như hỏi vùng, tiêu đề thẻ giữ "Chút trợ lý", bản "Điều mới" khi đổi chữ chưa có. Đổi nhỏ ở Edge (`chutIntentAssistant.ts` nhập hằng số) cần deploy sau khi Owner yêu cầu. TODO-Owner: tên nhà cung cấp AI và link chính sách. Toàn bộ chữ U3 là nháp chờ Owner chốt. CHƯA CHẠY: iPhone iOS 15 thật, Air1 Ultra, TalkBack, Edge/nhà cung cấp thật.
- [ ] 5 Rà soát độc lập, gộp `--no-ff` vào main cục bộ, PLAN.md
