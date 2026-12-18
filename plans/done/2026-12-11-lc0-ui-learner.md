<!-- plan-template v1 -->
# Kế hoạch — LC0 giao diện học viên (web): lịch lớp trực tuyến, nút vào phòng học, lối vào từ Cá nhân

> **ĐÃ ĐÓNG 18/12/2026** — Owner xác nhận "Đóng" trong chat ngày 18/12/2026 (dòng 20 PLAN.md). Chuyển từ `plans/active/`; nội dung giữ nguyên. Công tắc lớp online vẫn **tắt**; phần chưa chạy thật xem [Lộ trình tổng thể](../active/2026-12-17-master-roadmap-to-launch.md).

Trạng thái: đang làm (lập 2026-12-10, trước khi sửa mã). Kế hoạch con của [Chút và khóa online/PT](../active/2026-12-03-chut-and-online-courses.md) (Đợt 2b "LC0 giao diện", phần học viên) và [F0 + LC0](../active/2026-12-04-f0-lc0-entitlements-cohorts.md) mục 8 bước 5. Backend đã có: [LC0 backend](2026-12-04-lc0-backend.md) (đã áp staging `20261203141401`, Edge `teacher-collaboration` đã deploy, công tắc DB `enabled` TẮT). Kiểm bằng `npm run check:plan plans/done/2026-12-11-lc0-ui-learner.md`. Coordinator cập nhật `PLAN.md` khi gộp.

## 1. Mục tiêu
Học viên có tài khoản, trên web, thấy lớp trực tuyến mình được ghi danh trong "Lớp của tôi": thẻ lớp, buổi tới, số buổi đã học, hạn quyền học, lịch từng buổi và trạng thái; bấm "Vào phòng học" để lấy link phòng học **chỉ trong cửa sổ 15 phút trước giờ tới 30 phút sau buổi** (Owner quyết định (d) 3/12), với trạng thái rõ: chưa tới giờ, đang mở, đã kết thúc, chưa có link, không còn quyền, đang tắt, quá lượt, lỗi mạng. Lối vào từ Cá nhân hiện khi máy chủ xác nhận có lớp. Mọi thứ ẩn khi công tắc tắt, với khách và trong ứng dụng Android/iOS. Nguồn: yêu cầu coordinator 10/12 theo kế hoạch chương trình (Owner 3/12: "Owner duyệt mock Chút + LC0").

## 2. Tiêu chí xong
- Khi Edge trả `enabled:false`, 404 hoặc lỗi: Cá nhân không có dòng mới, "Lớp của tôi" giữ nguyên như hôm nay. Khách và ứng dụng native không gọi `live_my_entitlements`.
- Khi có quyền học lớp: thẻ lớp theo bảng "Lớp của tôi" điểm dừng 6; mở thẻ ra lịch theo điểm dừng 7 (lớp nhóm) / 8 (PT); quyền đã hết theo điểm dừng 9 (phần dữ liệu máy chủ trả); trạng thái tải/lỗi/chưa có lịch theo điểm dừng 10.
- Nút "Vào phòng học" chỉ gọi `live_meeting_link` khi người học bấm, chỉ khi buổi đang trong cửa sổ và `has_link` đúng; link mở bằng thẻ `<a target="_blank" rel="noopener noreferrer">`, không hiện chuỗi link, không lưu xuống máy.
- Mọi câu trả lời máy chủ được kiểm chặt (kiểu, UUID, thời gian, https); sai dạng thì coi như "chưa tải được", không đoán.
- `npm run check:quick` PASS sau mỗi lần sửa; trước bàn giao `npm test`, `npm run check:runtime`, `npm run check:ios15` (tĩnh), Playwright spec mới + `my-classes` + các spec học viên bị ảnh hưởng (msedge, `--timeout=90000`) PASS.

## 3. Phạm vi sửa
- Mới: `src/backend/liveClassesClient.ts` (client nhỏ có kiểu: phân tích câu trả lời, ánh xạ lỗi, bộ gọi qua phiên hiện có), `src/classes/liveView.ts` (giờ Việt Nam, cửa sổ vào phòng, tóm tắt thẻ — hàm thuần), `src/classes/liveApi.ts` (bộ nhớ đệm một lần/tài khoản/phiên app), `src/classes/LiveClasses.tsx` (thẻ lớp, màn lịch, nút vào phòng), `src/i18n/liveClasses.ts`; test `tests/live-classes-client.test.mjs`, `tests/live-classes-learner.spec.ts`.
- Sửa nhỏ: `src/classes/MyClassesScreen.tsx` + `my-classes.css` (thêm khối "LỚP TRỰC TUYẾN" phía trên nhận xét), `src/screens/account/ProfileScreen.tsx` (dòng "Lớp của tôi" cũng hiện khi có lớp trực tuyến), `src/i18n.ts` (gộp module chữ), `package.json` (script test), `scripts/run-suite.mjs` (thêm vào `unit`). `src/Prototype.tsx`/`src/prototype.css`: không cần sửa (route `myClasses` đã có).
- Mức rủi ro cao nhất: **R2** theo review matrix: luồng học viên mới gọi API đã có (đọc quyền học, lấy link có hạn mức) — không đổi schema/RPC/Edge, không ghi dữ liệu; link phòng học là dữ liệu nhạy cảm (chỉ người có quyền) nên kiểm chặt câu trả lời và không lưu.
- Thiết kế (cổng mcy-design-gate): bảng "LC0 · Học viên: Lớp của tôi" và "LC0 · Học viên: trang lớp trực tuyến", trang `lop-truc-tuyen` trên canvas https://claude.ai/artifact/Uxw44YQsBvUdCFffPfPcHg, Owner duyệt mock LC0 ngày 3/12 (ghi ở kế hoạch chương trình và PLAN.md). **Lệch đã biết:** bảng đã duyệt vẽ nút "Vào phòng học · sắp có" (tắt, link gửi qua email); nút bật trong cửa sổ giờ là quyết định (d) Owner 3/12 ở kế hoạch backend và chỉ có trên bảng LC1a nháp ("Vào phòng học · mở lúc 19:15", chưa duyệt). Lát này làm nút bật theo yêu cầu coordinator, mọi chữ trạng thái của nút là **chữ nháp, chờ Owner** (mục 12).
- Hiện trạng: commit `7fdd0b3` (`main`), worktree riêng, không có tệp dở của người khác. Hành vi phải giữ: "Lớp của tôi" chỉ đọc nhận xét (spec `my-classes`), khách không gọi hàm lớp, Android chỉ có nhận xét.

## 4. Cố ý không đụng
- Trang lớp công khai trong Khám phá (điểm dừng 1), trang lớp trước ghi danh, "Đăng ký quan tâm" và rút đăng ký (điểm dừng 2–4, mini A–E, G): **không có backend** (không có danh sách lớp công khai, không có bảng đăng ký quan tâm). Không vẽ, không giả.
- Màn ghi danh điểm dừng 5 ("Bạn đã được ghi danh", thẻ giảng viên, "Vắng hoặc dời buổi", "Lưu ý khi tập"): không có dữ liệu thẻ giảng viên/chính sách trong RPC; phần lịch của nó gộp vào màn lịch điểm dừng 7.
- Nút tắt "Yêu cầu dời buổi · sắp có" và tóm tắt chính sách PT (điểm dừng 8): tính năng chưa có, theo K0 HV-09 không hiện dòng chưa chạy; chữ chính sách còn nháp.
- Giờ cũ gạch ngang của buổi "Đã dời": RPC học viên không trả giờ cũ.
- Quyền học khóa quay sẵn (`subject_kind = course`): không có bảng cho học viên; bỏ qua.
- `src/classes/classApi.ts` (giữ nguyên như kế hoạch backend yêu cầu), `src/staff/`, `supabase/`, runtime bảo vệ, `content/`, `src/Prototype.tsx`, `src/prototype.css`.

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| Cá nhân → "Lớp của tôi" | Dòng hiện thêm khi có lớp trực tuyến (web, đã đăng nhập) | Học viên có lớp nhận xét: dòng như cũ | Spec mới + `my-classes.spec.ts` |
| Màn "Lớp của tôi" | Khối "LỚP TRỰC TUYẾN" + màn lịch | Danh sách/nhận xét cũ, nút Thử lại | `my-classes.spec.ts`: mọi khẳng định cũ giữ nguyên; fixture trả thêm `live_my_entitlements` = tắt (404) và khẳng định rõ lời gọi đó (đếm `calls.length` = 1 đổi thành đúng hai hành động `workspace` + `live_my_entitlements`), spec mới |
| Edge `teacher-collaboration` | Gọi thêm `live_my_entitlements` (1 lần/tài khoản/phiên) và `live_meeting_link` (chỉ khi bấm) | Hạn mức 60 lần lấy link/24 giờ | Test client: không gọi link khi chưa tới giờ/chưa có link |
| Native Android/iOS | Không gọi, không hiện | Bản Android chỉ có nhận xét | Kiểm `Capacitor.isNativePlatform()` trước mọi lời gọi |
| iOS 15 (INC-001) | TS/CSS mới | Không `.at()`, lookbehind, `structuredClone`; giờ VN tính bằng UTC+7, không phụ thuộc Intl | `check:quick`, `check:ios15` |
| i18n | Module `liveClasses` | Bản tiếng Anh là nháp nội bộ | typecheck khóa đủ khóa |

## 6. Bảo mật
- Không bí mật mới; JWT lấy từ phiên Supabase hiện có (`getAccountBoundSupabaseClient`). Thân yêu cầu chỉ `{action, payload}`; payload chỉ `{}` hoặc `{session_id}` (UUID đã kiểm).
- Câu trả lời không tin cậy: kiểm từng trường; link phải là `https:` hợp lệ, không có user/password trong URL; không render chuỗi link, không lưu localStorage, không ghi log.
- Lấy link chỉ khi người học bấm (mỗi lần đọc kể cả bị từ chối đều tính hạn mức); 429 hiện chữ an toàn, không tự thử lại.
- Không thay đổi RLS/grant/Edge. Fixture Playwright là bằng chứng giao diện, không phải bằng chứng quyền.

## 7. Hoàn tác
- Công tắc máy chủ: DB `enabled` (đang TẮT) hoặc secret `MCY_LIVE_CLASSES_ENABLED` → giao diện tự ẩn hết.
- Mã: revert các commit của nhánh này; không có migration, không dữ liệu.

## 8. Các bước
| Bước | Nội dung | Ai làm (agent/mca) | Cỡ |
|---|---|---|---|
| 1 | Kế hoạch này + `check:plan` | agent | S |
| 2 | Client `liveClassesClient.ts` + `liveView.ts` + test node | agent | M |
| 3 | i18n + `LiveClasses.tsx` + nối vào MyClassesScreen, ProfileScreen | agent | M |
| 4 | Spec Playwright mới, chạy cổng | agent | M |

## 9. Cách thử
1. (Sau khi Owner bật công tắc DB trên staging và cấp quyền học cho một tài khoản thử.) Đăng nhập trên web Preview bằng tài khoản thử, vào Cá nhân: thấy dòng "Lớp của tôi".
2. Mở: thấy "LỚP TRỰC TUYẾN" với thẻ lớp, buổi tới, số buổi đã học và hạn quyền học.
3. Bấm thẻ: thấy lịch từng buổi; nút "Vào phòng học" tắt và ghi giờ mở khi chưa tới 15 phút trước giờ học.
4. Trong cửa sổ giờ: bấm "Vào phòng học", rồi "Mở phòng học" mở Google Meet ở thẻ mới.
5. Trên điện thoại Android (app): không có mục lớp trực tuyến.

## 10. Lệnh kiểm
- `npm run check:quick`
- `npm test` (gồm `test:live-classes-client` mới trong `unit`)
- `npm run check:runtime`, `npm run check:ios15` (tĩnh + build)
- `MCY_PLAYWRIGHT_CHANNEL=msedge npx playwright test tests/live-classes-learner.spec.ts tests/my-classes.spec.ts --timeout=90000` và các spec học viên bị ảnh hưởng (`learner-ux`, `account-sync`, `practice-sync` phần Cá nhân)

## 11. Rủi ro còn lại
- Chưa chạy với Edge thật/staging (công tắc DB tắt, lát này không được ghi dữ liệu thật): đọc quyền học, lấy link, 429 thật CHƯA CHẠY.
- iPhone iOS 15 thật CHƯA CHẠY (chỉ kiểm tĩnh). Mở link trong thẻ mới trên Safari iOS 15 chưa thử thật.
- Đồng hồ máy học viên sai giờ: nút có thể hiện "mở" sớm/muộn; máy chủ vẫn là bên quyết định (trả `meeting_link_not_open`/`closed`), giao diện hiện đúng giờ mở máy chủ trả.

## 12. Cần duyệt
- Owner xem lệch thiết kế: bảng LC0 đã duyệt vẽ "Vào phòng học · sắp có" + "link gửi qua email"; mã làm nút bật trong cửa sổ 15/30 theo quyết định (d) 3/12. Owner duyệt (hoặc cho vẽ lại bảng) trước khi bật công tắc DB.
- Chữ nháp, chờ Owner (liệt kê trong `src/i18n/liveClasses.ts`, dòng có `DRAFT`): trạng thái nút vào phòng, chú thích cửa sổ giờ, "Chưa bắt đầu", "Đợt đã kết thúc", quá lượt, phiên hết hạn, chi tiết dòng Cá nhân.
- Không push, không bật công tắc, không ghi dữ liệu thật trong lát này.

## Progress
- [x] 1 Kế hoạch này
- [x] 2 Client + test node (`0c9a6cf`)
- [x] 3 Giao diện + nối (`d1a3224`)
- [x] 4 Spec Playwright + cổng (10/12, worktree, msedge): `npm test` PASS; `check:ios15` PASS (tĩnh); spec mới 5/5 + `my-classes` 4/4 PASS; `learner-ux`, `account-sync`, `practice-sync`, `early-access-learner`, `feedback-learner`, `account-deletion` 71/72 PASS, 1 FAIL lần đầu (`learner-ux` "short portrait and landscape…", luồng check-in của khách, không đụng lớp) rồi PASS khi chạy riêng 1 + 3 lần → coi là chập chờn khi 2 worker, ghi lại.
- [ ] 5 Owner duyệt lệch nút vào phòng + chữ nháp (mục 12) trước khi bật công tắc DB
