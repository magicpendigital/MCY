<!-- plan-template v1 -->
# Kế hoạch — Workspace giảng viên v2, đợt B "Hồ sơ giảng viên"

Trạng thái: **Owner duyệt B1–B4 ngày 29/11 và cho làm lát B1** (xem mục 12). B1 xong 29/11 và Owner cho áp, deploy, push: migration `20261129153526` trên `mcy-staging`, Edge `owner-control-plane` v21 ([biên nhận](../../docs/status/receipts/2026-11-29-teacher-profiles-staging.md)). B2 xong 29/11 và Owner cho áp, deploy, push: migration `20261129161719`, Edge v22 ([biên nhận](../../docs/status/receipts/2026-11-29-teacher-certificates-staging.md)). Lập trước khi sửa code; đây cũng là phiếu tiếp nhận theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md). Kiểm bằng `npm run check:plan plans/active/2026-11-29-teacher-profile-wave-b.md`.

## 1. Mục tiêu
Học viên biết ai dạy mình và MCY đã kiểm gì về người đó. Giảng viên tự viết hồ sơ và tải chứng chỉ; Owner duyệt từng bản. Nguồn: góp ý 6 và quyết định 5 của Owner ngày 29/11 ([đề xuất v2 §3 và §6](../backlog/teacher-workspace-v2-2026-11-29.md)), lời Owner 29/11 "Tiếp tục triển khai bước tiếp theo" sau khi thử đợt A trên Preview.

## 2. Tiêu chí xong
- Owner duyệt bản vẽ ([canvas, trang "Workspace v2 · đợt B"](https://claude.ai/artifact/Uxw44YQsBvUdCFffPfPcHg#page-workspace-v2b), bảng B1–B4) và câu chữ nhãn trước khi có dòng mã.
- Giảng viên có trang "Hồ sơ của tôi": sửa các ô công khai, lưu nháp, gửi Owner duyệt; mỗi lần gửi là một phiên bản không sửa được; bản đang hiện giữ nguyên tới khi Owner duyệt bản mới.
- Giảng viên tải chứng chỉ (ảnh/PDF) vào kho riêng tư, với đồng ý riêng có phiên bản; có thể xóa.
- Owner có trang chi tiết giảng viên: thấy phần đổi so với bản đang hiện, nhắc từ cấm, duyệt/yêu cầu sửa; xem tệp chứng chỉ bằng link tạm; nhận/không nhận chứng chỉ; thu hồi nhãn; ghi chú nội bộ.
- Nhãn "Hồ sơ đã được MCY kiểm tra" bật khi và chỉ khi có ≥ 1 chứng chỉ Owner đã nhận, chưa bị xóa hay thu hồi, **và** một bản hồ sơ công khai đã duyệt; tự tắt khi chứng chỉ bị xóa hoặc thu hồi. Chứng chỉ không có ô hết hạn (Owner 29/11).
- App học viên: tên giảng viên trên trang khóa thành thẻ chạm được, mở trang giảng viên lấy từ ảnh chụp công khai; chạm nhãn mở `BottomSheet` giải thích. Công tắc `show_teacher_names` tắt thì ẩn cả hai.
- Không tệp chứng chỉ, email, liên hệ hay ghi chú nội bộ nào trong ảnh chụp công khai (có test).
- `npm run check:quick`, `npm run test:unit` (gồm diễn tập PGlite mới và test handler), `npm run check:ios15` xanh; spec Playwright mới cho 3 vùng xanh.

## 3. Phạm vi sửa
- Backend: một migration mỗi lát (B1, B2, B3) trong `supabase/migrations/`; `supabase/functions/_shared/` (teacherControlPlane, ownerControlPlane/contentWorkspace, contentPublication) và hai Edge `teacher-control-plane`, `owner-control-plane`.
- Staff: `src/staff/` (trang Hồ sơ của tôi, phần Chứng chỉ, trang chi tiết trong `TeacherRosterPanel`).
- Học viên: `src/courses/contentSnapshot.ts`, `CourseDetailScreen.tsx`, màn mới `src/courses/TeacherScreen.tsx` và CSS trong `src/courses/styles/`; không đụng runtime bảo vệ.
- Tests: `tests/*-rehearsal.cjs`, `tests/*-handler.test.mjs`, spec Playwright; thêm vào `scripts/run-suite.mjs`.
- Mức rủi ro: **R3** (bảng và RPC riêng tư mới, kho Storage mới chứa tệp cá nhân, đổi ảnh chụp công khai và app học viên).
- Hiện trạng: main `52e91c0` (đợt A đã push `6e62cc4`); worktree sạch; hành vi phải giữ: byline hiện có, công tắc hiện tên, nhận lời mời giảng viên, danh sách giảng viên của Owner.

## 4. Cố ý không đụng
- Cách B lấy thời lượng (YouTube Data API): chờ Owner đăng ký Google.
- Đợt C (đề xuất sửa, cộng tác), đợt D (lớp nhóm, PT), P1/P2 (Owner 29/11 đồng ý quyết định 8–12 theo đề xuất của [kế hoạch pilot](2026-11-26-teacher-pilot.md); P1/P2 có kế hoạch riêng sau).
- Bảng cũ `private.mcy_collaboration_*` (thiết kế cũ, không dùng): không sửa, không xóa.
- Quy tắc "phải có chứng chỉ mới được mời": không làm cho tới khi Owner hỏi luật sư (Thông tư 11/2016, NĐ 36/2019).
- Không ghi bản duyệt nào thay Owner; không gọi `invite_teacher`.

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| `public.teachers` (`public_name`, `bio`) | Không đổi cột; hồ sơ mới nằm ở `private` | Byline hiện tại đọc `public_name` | Diễn tập PGlite: byline cũ giữ nguyên |
| `private` bảng mới: phiên bản hồ sơ, chứng chỉ, đồng ý | RLS bật, thu hết quyền, chỉ RPC `security definer` cho `service_role` | Giảng viên (của mình), Owner | Đọc lại quyền thực tế (`anon`, `authenticated`, `service_role`, `PUBLIC`, `TRUNCATE`) |
| Kho Storage mới `teacher-private` (riêng tư) | Ảnh chân dung nháp và tệp chứng chỉ | Chỉ Edge (service_role); Owner xem bằng signed URL ngắn | Guard từ chối kho công khai như `reading-preview`; test không có đường dẫn công khai |
| `content-published` manifest | Thêm `teachers[]` (id công khai ngẫu nhiên, chữ đã duyệt, ảnh đã duyệt, cờ nhãn) | App học viên | Test: manifest không chứa email/tệp/ghi chú; app cũ bỏ qua trường lạ |
| `byline()` lúc xuất bản | Kèm `teacher_ref` để mở trang giảng viên | Trang khóa, Khám phá | Công tắc tắt thì không có `teacher_ref` |
| `teacher-control-plane` | Action mới: đọc/lưu/gửi hồ sơ, tải/xóa chứng chỉ | Giảng viên | Test handler với `rpc` giả; JWT bắt buộc |
| `owner-control-plane` | Action mới: đọc chi tiết, duyệt hồ sơ, nhận chứng chỉ, thu hồi nhãn, ghi chú | Owner | Test handler; Owner kiểm trong RPC |
| App học viên iOS 15 | Màn mới + `BottomSheet` | Mọi học viên | `npm run check:ios15`; không `:has()`, `dvh` thiếu dự phòng |
| Play Data safety | Ảnh giảng viên công khai (đã duyệt) | Owner | Ghi vào danh sách rà Data safety trước bản rộng hơn |

## 6. Bảo mật
- Tệp chứng chỉ và ảnh nháp: kho riêng tư, không policy `storage.objects` cho client, chỉ Edge đọc/ghi; signed URL ≤ 5 phút cho Owner; kiểm loại MIME và cỡ (ảnh 5 MB, chứng chỉ 10 MB) ở Edge và ở cấu hình kho.
- Đồng ý lưu chứng chỉ có phiên bản câu chữ; xóa tệp thì xóa khỏi kho và tắt nhãn ngay.
- Chữ công khai là đầu vào không tin cậy: giới hạn độ dài, không HTML, URL YouTube chỉ nhận mã 11 ký tự, link mạng xã hội chỉ `https`.
- Không email, liên hệ, ghi chú nội bộ, tên tệp chứng chỉ trong ảnh chụp công khai. Không ghi email GV1 vào repo.
- Xung đột nghiệp vụ trả `PT409`; khóa lạc quan theo revision như duyệt nội dung.

## 7. Hoàn tác
- Mã: revert commit merge của từng lát. Migration chỉ thêm (expand-only); hoàn tác dữ liệu bằng tắt hiển thị (cờ nhãn và trang giảng viên đi theo công tắc `show_teacher_names`) và xuất bản lại ảnh chụp; tệp trong kho riêng tư xóa bằng action của Owner.

## 8. Các bước
| Bước | Nội dung | Ai làm (agent/mca) | Cỡ |
|---|---|---|---|
| 1 | Bản vẽ đợt B (B1–B4) | agent | M |
| 2 | Owner duyệt bản vẽ, trả lời mục 12 | Owner | S |
| 3 | Lát B1: migration hồ sơ phiên bản + RPC + Edge + trang "Hồ sơ của tôi" + Owner duyệt hồ sơ; diễn tập PGlite | agent | L |
| 4 | Lát B2: kho riêng tư, chứng chỉ, đồng ý, Owner xem/nhận, luật bật/tắt nhãn | agent | L |
| 5 | Lát B3: manifest `teachers[]`, trang giảng viên và nhãn trong app học viên, iOS 15 | agent | M |
| 6 | Lát B4 (Owner 29/11: làm trong đợt B): ảnh chân dung qua kho riêng tư, chép bản đã duyệt ra kho công khai | agent | M |
| 7 | Áp migration và deploy Edge lên staging theo `mcy-supabase-rollout` (từng lát) | agent khi Owner yêu cầu | M |
| 8 | GV1 viết hồ sơ và tải chứng chỉ thật trên Preview; Owner duyệt trong phiên của mình | Owner + GV1 | S |

## 9. Cách thử
1. Mở canvas, trang "Workspace v2 · đợt B", xem B1–B4.
2. Sau khi có mã và đã áp staging: GV1 mở "Hồ sơ của tôi", viết, gửi; Owner mở Giảng viên → GV1, xem phần đổi, duyệt.
3. GV1 tải một chứng chỉ; Owner xem tệp, nhận; trên app học viên mở một khóa của GV1, thấy thẻ tên có ✓, chạm để xem trang và bảng giải thích.

## 10. Lệnh kiểm
- `npm run check:quick`, `npm run test:unit` (diễn tập PGlite và test handler mới), `npm run check:ios15`.
- `MCY_PLAYWRIGHT_CHANNEL=msedge npx playwright test tests/teacher-profile-wave-b.spec.ts --timeout=90000`.
- Đọc lại quyền thực tế trên staging sau khi áp (skill `mcy-supabase-rollout`).
- iPhone iOS 15 thật, máy tính bảng, TalkBack: CHƯA CHẠY cho tới khi có người thử.

## 11. Rủi ro còn lại
- Tệp chứng chỉ là dữ liệu cá nhân nhạy cảm: rủi ro lộ nếu cấu hình kho sai; giảm bằng guard, test và đọc lại quyền.
- Câu chữ nhãn có thể bị hiểu là bảo đảm chất lượng; cần Owner chốt và, nếu được, luật sư xem.
- Kiểm từ cấm chỉ là nhắc; Owner vẫn phải đọc.
- Ảnh chân dung công khai cần cập nhật Play Data safety.

## 12. Cần duyệt
**Owner trả lời 29/11:** (1) duyệt B1–B4; (2) chip chuyên môn ban đầu: Hatha, Yoga nhẹ, Yin, Cho người ngồi văn phòng, Thở, Thiền ngắn; (3) ảnh chân dung làm luôn trong đợt B (lát B4); (4) chứng chỉ không có ô hết hạn; (5) chưa bắt buộc chứng chỉ khi mời, hỏi luật sư trước; (6) áp migration, deploy Edge và push đều cần Owner yêu cầu trong task; (7) duyệt làm B1. Câu chữ nhãn và bảng giải thích theo bản vẽ B4.

**Owner xác nhận lại 1/12: "Duyệt wave B"** — bản vẽ B1–B4 và câu chữ nhãn giữ nguyên như đã duyệt 29/11; không có thay đổi mới. Việc còn mở là bước 8 (Owner + GV1 thử trên Preview) và các việc áp lên staging cần Owner yêu cầu trong task.

Câu hỏi gốc:
- Owner duyệt bản vẽ B1–B4 và câu chữ nhãn "Hồ sơ đã được MCY kiểm tra" cùng bảng giải thích.
- Owner chốt danh sách chip chuyên môn ban đầu.
- Ảnh chân dung: làm trong đợt B (lát B4) hay để sau cùng ảnh bài học (S3).
- Có ô "hết hạn" cho chứng chỉ không.
- Áp migration và deploy Edge lên staging từng lát: cần Owner yêu cầu trong task.
- Push lên `origin/main` chỉ khi Owner yêu cầu.

## Progress
- [x] 1 Bản vẽ: canvas trang "Workspace v2 · đợt B", bảng B1–B4 (29/11)
- [x] 2 Owner duyệt (29/11)
- [x] 3 Lát B1 ở máy (29/11): migration `20261129153526_teacher_profiles.sql` (bản nháp, phiên bản bất biến, quyết định Owner, ghi chú nội bộ, nhật ký không chứa nội dung hồ sơ), 7 action trong `owner-control-plane`, trang "Hồ sơ của tôi", Owner xem hồ sơ từ thẻ Giảng viên (so với bản đang dùng, nhắc từ dễ thành lời hứa, Yêu cầu sửa / Duyệt bản N, ghi chú nội bộ). Duyệt chỉ đổi tên GV trên bài; trang GV cho học viên ở B3. Kiểm: rehearsal PGlite 6/6, handler 5/5, Playwright 3/3, `test:unit`, `check:ios15` PASS.
- [x] 4 Lát B2 (29/11): migration `20261129161719_teacher_certificates.sql` (kho riêng `teacher-private` 10 MB, JPG/PNG/PDF; bảng chứng chỉ có trạng thái và luật chuyển; đồng ý `teacher-certificate-2026-11-29`; tối đa 5 chứng chỉ, 10 lần tải/24 giờ; Owner xem tệp bằng link 5 phút, mỗi lượt ghi nhật ký; nhận cần một câu ghi điều đã kiểm, không nhận cần lời nhắn cho GV, thu hồi; hàng đợi xóa tệp), 8 action trong `owner-control-plane` (kích thước và loại tệp đọc từ kho, không tin client), mục "Chứng chỉ yoga" trên trang Hồ sơ của GV, mục "Chứng chỉ" trong hồ sơ ở thẻ Giảng viên, nhãn "n chứng chỉ chờ xem". Nhãn xác minh bật khi có ≥1 chứng chỉ được nhận và hồ sơ đã duyệt; học viên chỉ thấy từ B3. Kiểm: rehearsal PGlite 4/4 (B1 6/6 vẫn đạt), handler 6/6, Playwright 15/15 (chứng chỉ 3, hồ sơ, mời GV), `test:unit`, `check:ios15` PASS. Còn để sau: tệp của tài khoản bị xóa chỉ dọn khỏi kho khi Owner mở danh sách chờ lần sau; thêm webp cho kho khi làm ảnh chân dung (B4).
- [x] 5 Lát B3 (29–30/11): migration `20261130140259_teacher_public_pages.sql` (bảng mã công khai `t-xxxxxxxxxxxx` khóa kín; snapshot thêm `author_ref` và `teachers[]` chỉ gồm chữ hồ sơ đã duyệt, nhãn và tháng kiểm gần nhất; `mcy_teacher_snapshot_refresh` để GV xóa chứng chỉ thì nhãn rời file công khai ngay; giữ cờ "chuyên gia đã thẩm định"), Edge ghi lại manifest khi Owner duyệt hồ sơ hoặc chứng chỉ và khi GV xóa chứng chỉ làm tắt nhãn; app học viên: thẻ GV trên trang khóa, trang Giảng viên (giới thiệu, video giới thiệu bấm mới tải, Phù hợp với ai, Lưu ý, khóa miễn phí, Câu chuyện, Cách dạy), nhãn ✓ mở BottomSheet giải thích; ẩn hết khi tắt hiện tên GV. Kiểm: rehearsal 5/5, test publication (không lọt email, liên hệ, chứng chỉ), Playwright 4/4, `test:unit`, `check:ios15` PASS.
- [x] 6 Lát B4 (30/11): migration `20261130161223_teacher_portraits.sql`. Kho công khai `teacher-public` 1 MB chỉ JPEG; bảng ảnh có luật chuyển trạng thái; đồng ý `teacher-portrait-2026-11-30`; tối đa 3 ảnh đang chờ/ngày, 10 lần tải/24 giờ; trang giảng viên cắt vuông 512 px và mã hóa lại JPEG trong trình duyệt (bỏ siêu dữ liệu ảnh); Owner xem bằng link 5 phút (ghi nhật ký), duyệt / không duyệt (cần lời nhắn) / gỡ; khi duyệt, Edge chép ảnh sang tên ngẫu nhiên trong kho công khai, cơ sở dữ liệu xác nhận bản chép rồi mới dựng lại snapshot; ảnh cũ và ảnh bị xóa vào hàng dọn. Kiểm: diễn tập PGlite 5/5, Edge handler 8/8, `content-publication` 14/14, Playwright trang giảng viên + ảnh. Lệch bản vẽ: thêm ô đồng ý hiển thị ảnh (giống chứng chỉ); ảnh trên trang học viên giữ 64 px như B3 đã duyệt.
- [x] 7 Áp staging — B1 xong 29/11 (`20261129153526`, Edge v21, [biên nhận](../../docs/status/receipts/2026-11-29-teacher-profiles-staging.md)); B2 xong 29/11 (`20261129161719`, Edge v22, [biên nhận](../../docs/status/receipts/2026-11-29-teacher-certificates-staging.md)); B3 xong 30/11 (`20261130140259`, Edge v25, [biên nhận](../../docs/status/receipts/2026-11-30-teacher-public-pages-staging.md)); B4 xong 30/11 (`20261130161223`, Edge v26, [biên nhận](../../docs/status/receipts/2026-11-30-teacher-portraits-staging.md))
- [ ] 8 GV1 thử — 1/12: ảnh và chứng chỉ đã gửi, Owner đã nhận cả hai (ảnh công khai mở được). Còn: GV1 gửi hồ sơ (đang là nháp, chưa có bản gửi), Owner duyệt hồ sơ, Owner duyệt và bật một khóa của GV1 (3 khóa đều chưa hiện); khi đó manifest có `teachers[]` và học viên thấy thẻ tên, ảnh và nhãn ✓.
