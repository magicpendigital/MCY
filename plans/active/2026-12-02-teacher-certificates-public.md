<!-- plan-template v1 -->
# Kế hoạch — Chứng chỉ yoga hiện công khai và trang giảng viên đáng tin hơn

Trạng thái: **Owner duyệt hướng 2/12** ("Phần chứng chỉ tôi muốn hiện cả ảnh / tài liệu pdf … giảng viên tick hiện thì hiện, không tick thì ẩn. Tôi duyệt cả 2 hướng."); bản vẽ đã sửa theo quyết định đó (mock T1, T4, T5). Câu hỏi pháp lý Q2 Owner chưa trả lời: mã và staging được làm, **không bật trên bản học viên thật** cho tới khi Owner xác nhận (mục 11, 12). Lập trước khi sửa code; đây cũng là phiếu tiếp nhận theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md). Kiểm bằng `npm run check:plan plans/active/2026-12-02-teacher-certificates-public.md`.

## 1. Mục tiêu
Học viên thấy người dạy có đào tạo yoga cụ thể: tên chứng chỉ, nơi cấp, năm, ngày MCY đã xem, link kiểm tra ở nơi cấp nếu có, **và chính ảnh hoặc tệp PDF chứng chỉ**, thay vì chỉ một dấu ✓. Giảng viên tự quyết từng chứng chỉ trong workspace: tick "Hiện trên trang giảng viên" thì hiện, bỏ tick thì ẩn. Đồng thời trau chuốt trang giảng viên theo thứ tự câu hỏi của học viên. Nguồn: Owner 2/12 (hai tin nhắn). Phân tích đầy đủ ở [rà soát UX 2/12](../backlog/2026-12-02-teacher-trust-ux-review.md) (TT-01…TT-10).

**Đây là đổi một quyết định đã có.** Đợt B (29/11) quy định học viên không thấy tệp, số hay nơi cấp, chỉ thấy nhãn ✓. Owner 2/12 quyết định hiện cả ảnh/PDF (Q1 đã trả lời). Hệ quả thiết kế: tệp gốc vẫn nằm kho riêng cho Owner kiểm; khi giảng viên tick, một **bản công khai** được chép sang kho công khai với tên ngẫu nhiên (cùng cách ảnh chân dung B4). Bản công khai có thể là chính tệp đã gửi hoặc một tệp giảng viên tải riêng đã che thông tin cá nhân (số chứng chỉ, ngày sinh, địa chỉ).

## 2. Tiêu chí xong
- Mỗi chứng chỉ có công tắc riêng của giảng viên "Hiện trên trang giảng viên" (mặc định tắt), kèm đồng ý có phiên bản câu chữ riêng; giảng viên bật/tắt bất cứ lúc nào.
- Chỉ hiện cho học viên khi cùng lúc: Owner đã nhận chứng chỉ, giảng viên đã bật, chưa bị xóa hay thu hồi, hồ sơ công khai đã duyệt, công tắc "hiện tên giảng viên" đang bật. Một điều kiện mất thì chứng chỉ rời bản công khai ngay (cùng cơ chế làm mới như nhãn ✓).
- Bản công khai chứa: tên chứng chỉ, nơi cấp, năm cấp, tháng MCY nhận, link kiểm tra (https) nếu có, và **một tên tệp ngẫu nhiên** trong kho công khai mới `teacher-certificates-public` (JPG/PNG/PDF, ≤ 10 MB, không liệt kê được). **Không** có tên tệp gốc, đường dẫn kho riêng, ghi chú Owner, email. Test chặn từng thứ.
- Khi tick, giảng viên chọn bản công khai: "Dùng tệp đã gửi" (kèm cảnh báo che số chứng chỉ, ngày sinh, địa chỉ) hoặc "Tải bản đã che thông tin" (tệp riêng, cùng giới hạn). Owner xem được cả hai bằng link 5 phút trước khi nhận; bản công khai chỉ chép sang kho công khai sau khi Owner đã nhận và giảng viên đã tick.
- Ảnh được trình duyệt giảng viên thu nhỏ (cạnh dài ≤ 1600 px) và mã hóa lại JPEG để bỏ thông tin vị trí/máy; PDF giữ nguyên (không mã hóa lại được) nên ghi rõ cảnh báo siêu dữ liệu và kiểm chữ ký tệp `%PDF` ở Edge.
- Học viên xem ảnh ngay trong trang (mở rộng khi chạm, tải lười), PDF mở bằng liên kết "Xem chứng chỉ (PDF)" trong tab/trình duyệt hệ thống.
- Khi Owner nhận, Owner thấy đúng dòng chữ sẽ hiện, kèm nhắc từ dễ thành lời hứa (dùng bộ nhắc có sẵn của hồ sơ); Owner có thể nhận nhưng "không cho hiện công khai".
- Trang giảng viên theo bản vẽ: mục "Chứng chỉ yoga" ngay sau phần đầu; thứ tự Ai dạy → Chứng chỉ → Phù hợp với ai → Thử miễn phí → Lưu ý → Câu chuyện/Cách dạy; dòng khóa ghi thời lượng; bảng giải thích ✓ viết lại theo hai mức ("MCY đã xem" / "Nơi cấp có link tra cứu").
- Thẻ giảng viên trên trang bài học có thể ghi "n chứng chỉ yoga" (đếm bản công khai).
- Giảng viên có nút "Xem trang như học viên" ngay trong "Hồ sơ của tôi" (dữ liệu nháp, ghi rõ chưa hiện cho học viên).
- `npm run check:quick`, `npm run test:unit` (diễn tập PGlite, test publication, handler), `npm run check:ios15`, Playwright liên quan PASS.
- Dải "Giảng viên" ở Khám phá: **làm riêng sau** (Q4, theo đề xuất; Owner duyệt hướng 2/12); không nằm trong lát này.

## 3. Phạm vi sửa
- Backend: một migration (cột/bảng chứa lựa chọn hiện công khai và đồng ý, mở rộng `mcy_teacher_snapshot_refresh` và dựng `teachers[]`), `supabase/functions/_shared/` (`teacherCertificateContract.ts`, `teacherCertificates.ts`, `contentManifestTypes.ts`, `contentPublication`), Edge `teacher-control-plane` và `owner-control-plane`.
- Staff: `src/staff/TeacherCertificates.tsx`, `OwnerCertificatesReview.tsx`, `TeacherProfilePanel.tsx` (xem thử).
- Học viên: `src/courses/TeacherScreen.tsx`, `CourseDetailScreen.tsx`, `contentSnapshot.ts`, CSS trong `src/courses/styles/`. Không đụng runtime bảo vệ.
- Tests: `tests/*-rehearsal.cjs`, `tests/*-handler.test.mjs`, spec Playwright; thêm vào `scripts/run-suite.mjs`.
- Mức rủi ro cao nhất: **R3** — bảng/RPC riêng tư, quyền giảng viên/Owner, đổi bản công khai, dữ liệu cá nhân (bằng cấp), đồng ý có phiên bản.
- Thiết kế (cổng [mcy-design-gate](../../.claude/skills/mcy-design-gate/SKILL.md)): [mock T1–T5](2026-12-02-bulk-visibility-and-teacher-trust-mock.html) **chờ Owner duyệt**; sau khi duyệt chuyển lên canvas. Đợt B đã duyệt B1–B4 (29/11) và xác nhận 1/12; mock này **đổi** trang B3/B4 nên không dùng bản duyệt cũ làm cớ.
- Hiện trạng: nhánh `claude/bulk-visibility-teacher-trust` cắt từ `main` `07e4975`, không có tệp dở của người khác. Hành vi phải giữ: nhãn ✓ bật khi có ≥1 chứng chỉ được nhận và hồ sơ duyệt (không đổi điều kiện), kho riêng `teacher-private`, link xem 5 phút của Owner, "Lưu hồ sơ là gửi" (B5), ẩn hết khi tắt hiện tên giảng viên.

## 4. Cố ý không đụng
- Tệp gốc chứng chỉ và kho `teacher-private`: vẫn riêng tư, không đường công khai; chỉ **bản công khai** (do giảng viên tick) được chép sang kho riêng của nó.
- Quy tắc bắt buộc chứng chỉ **khi mời** giảng viên: không làm. (Owner 3/12 chốt quy tắc khác: giảng viên muốn **được hiển thị** phải có chứng chỉ, xem mục 12 và Progress 10.)
- Điều kiện nhãn ✓: giữ nguyên; chứng chỉ hiện công khai là lớp thêm, không thay nhãn.
- Đánh giá/xếp hạng công khai: chưa làm (Owner 27/11).
- Chứng chỉ có ô hết hạn: không thêm (Owner 29/11); thay vào đó hiện "MCY xem tháng mm/yyyy" để học viên biết độ mới của lần kiểm.
- Bảng cũ `private.mcy_collaboration_*`: không dùng, không sửa.

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| Bảng chứng chỉ riêng tư | Thêm lựa chọn "hiện công khai" + phiên bản đồng ý | Giảng viên (của mình), Owner | Đọc lại quyền thực tế (`anon`, `authenticated`, `service_role`, `PUBLIC`, `TRUNCATE`); RLS bật |
| Làm mới bản công khai (`mcy_teacher_snapshot_refresh`) | Dựng thêm `certificates[]` theo điều kiện mục 2 | Học viên; nhãn ✓ | Diễn tập PGlite: xóa/thu hồi/tắt bật → rời bản công khai ngay; nhãn không đổi |
| `content-published` manifest `teachers[]` | Thêm `certificates[]`: `{title, issuer, year, month_seen, verify_url?, file, kind}` (`file` = tên ngẫu nhiên trong kho công khai, `kind` = image/pdf) | App học viên (app cũ bỏ qua trường lạ) | Test publication: không lọt tên tệp gốc, đường dẫn kho riêng, email, ghi chú; trường lạ vẫn được phân tích an toàn |
| Kho Storage mới `teacher-certificates-public` | Bản công khai chứng chỉ (JPG/PNG/PDF ≤ 10 MB) | Học viên đọc công khai theo tên ngẫu nhiên | Guard từ chối kho sai; không policy liệt kê; hàng dọn khi bỏ tick/xóa/thu hồi; đọc lại quyền thực tế |
| `contentSnapshot.ts` (`parseTeachers`) | Phân tích trường mới, giới hạn độ dài/số lượng, chỉ `https` | Học viên | Test từ chối HTML, URL không https, quá 5 mục |
| `TeacherScreen` / `CourseDetailScreen` | Mục chứng chỉ, thứ tự mới, thẻ thêm dòng đếm | Mọi học viên | Playwright 390 px; `check:ios15` |
| Link kiểm tra ở nơi cấp | Liên kết ngoài mở từ app | Học viên | `rel="noopener noreferrer"`, `https` bắt buộc; trong app Android mở bằng trình duyệt hệ thống (cần kiểm trên máy thật, CHƯA CHẠY) |
| Owner nhận chứng chỉ | Thêm bước xem dòng chữ công khai | Owner | Playwright; nhật ký không chứa nội dung hồ sơ |
| Play Data safety | Chữ chứng chỉ công khai (đã có ảnh GV công khai ở B4) | Owner | Ghi vào danh sách rà Data safety và `privacy.html` trước bản phát hành rộng; **Owner duyệt chữ** |

## 6. Bảo mật
- Bằng cấp là thông tin cá nhân của giảng viên: chỉ hiện khi giảng viên chủ động tick **và** Owner đã nhận; mỗi chứng chỉ một đồng ý có phiên bản; bỏ tick/xóa/thu hồi là rời bản công khai ngay, rồi tệp công khai vào hàng dọn.
- Ảnh/PDF công khai có thể chứa họ tên, ngày sinh, số chứng chỉ: cảnh báo trước khi tick, cho tải bản đã che, giảng viên tự chịu trách nhiệm về điều mình chọn công khai; MCY không tự che hay đọc nội dung ảnh.
- Tệp công khai: tên ngẫu nhiên không đoán được, không có API liệt kê, MIME và kích thước đọc từ kho (không tin client), PDF kiểm chữ ký `%PDF`, ảnh mã hóa lại bỏ EXIF. PDF có thể mang siêu dữ liệu và script: học viên chỉ mở bằng liên kết (không nhúng iframe/PDF viewer trong app).
- Cache: bản công khai đã tải có thể còn trong CDN/bộ nhớ đệm một thời gian sau khi gỡ; ghi rõ cho giảng viên ở bảng đồng ý.
- Chữ công khai là đầu vào không tin cậy: tên và nơi cấp ≤ 120 ký tự, không `<` `>`, không ký tự điều khiển (đã có `validCertificate`); link chỉ `https`, ≤ 300 ký tự; hiển thị bằng văn bản thuần, không HTML.
- Chống giả mạo: MCY chỉ nói "đã xem" (kèm tháng); không dùng chữ "xác thực" trừ khi có link kiểm tra do nơi cấp; không tự kiểm link tra cứu (Owner kiểm khi nhận).
- Quyền: giảng viên chỉ đổi lựa chọn của chính mình; Owner thu hồi/không cho hiện được mọi chứng chỉ; RPC kiểm lại vai bên trong.
- Xung đột nghiệp vụ trả `PT409`; khóa lạc quan theo revision như B2.
- Không bí mật mới; không gửi dữ liệu ra dịch vụ ngoài.

## 7. Hoàn tác
- Tắt công tắc "hiện tên giảng viên" ẩn cả trang và chứng chỉ; Owner có thể thu hồi từng chứng chỉ; Owner có thể đặt "không cho hiện công khai".
- Migration chỉ thêm (expand-only); gỡ tính năng = ngừng dựng `certificates[]` và xuất bản lại bản công khai; cột thừa để nguyên.
- Mã: revert commit merge từng lát. Giới hạn: bản công khai đã tải còn trong bộ nhớ đệm máy học viên tới lần mở sau.

## 8. Các bước
| Bước | Nội dung | Ai làm (agent/mca) | Cỡ |
|---|---|---|---|
| 1 | Bản vẽ T1–T5 (mock) | agent | S |
| 2 | Owner duyệt bản vẽ, trả lời mục 12 | Owner | S |
| 3 | Lát C1: migration lựa chọn hiện công khai + đồng ý + dựng `certificates[]`; diễn tập PGlite | agent | L |
| 4 | Lát C2: Edge giảng viên/Owner (bật/tắt, nhận kèm dòng chữ), test handler | agent | M |
| 5 | Lát C3: app học viên (mục chứng chỉ, thứ tự trang, thẻ, ✓ viết lại), iOS 15 | agent | M |
| 6 | Lát C4: "Xem như học viên" cho giảng viên; thước đo "trang đầy đủ" | agent | M |
| 7 | Cổng R3, QC độc lập, rà `privacy.html`/Data safety | agent + người kiểm | M |
| 8 | Áp staging từng lát theo `mcy-supabase-rollout` (khi Owner yêu cầu) | agent khi Owner yêu cầu | M |
| 9 | Giảng viên bật thử một chứng chỉ thật, Owner nhận, xem trên Preview | Owner + GV | S |

## 9. Cách thử
1. Mở mock T1–T5 để xem trang giảng viên mới, phía giảng viên và phía Owner.
2. Sau khi có mã và áp staging: giảng viên bật "Hiện trên trang giảng viên" cho một chứng chỉ đã được nhận; Owner đọc dòng chữ và nhận; mở Preview, vào một khóa của giảng viên, thấy "n chứng chỉ yoga" ở thẻ và mục chứng chỉ ở trang.
3. Giảng viên tắt công tắc hoặc xóa chứng chỉ: mục biến mất ở lần mở app sau.

## 10. Lệnh kiểm
- `npm run check:quick`, `npm run test:unit`, `npm run check:ios15`
- Diễn tập PGlite mới, `node --test tests/content-publication.test.mjs` và test handler.
- `MCY_PLAYWRIGHT_CHANNEL=msedge npx playwright test tests/teacher-profile-wave-b.spec.ts <spec mới> --timeout=90000`
- Đọc lại quyền thực tế trên staging sau khi áp. iPhone iOS 15 thật, TalkBack, máy tính bảng: CHƯA CHẠY.

## 11. Rủi ro còn lại
- Pháp lý chưa rà (Q2, Owner chưa trả lời): công bố ảnh/PDF bằng cấp của giảng viên và nội dung quảng cáo dịch vụ dạy. Kế hoạch đợt B ghi "hỏi luật sư" trước khi bắt buộc chứng chỉ. Biện pháp chặn: mã và staging được làm, nhưng **không áp migration, không deploy, không bật trên bản học viên thật** cho tới khi Owner xác nhận Q2 trong task; mọi bước áp/deploy/push vốn đã cần Owner yêu cầu.
- Ảnh/PDF công khai có thể lộ họ tên, ngày sinh, số chứng chỉ nếu giảng viên không che; không có cách MCY tự kiểm. Giảm bằng cảnh báo, tùy chọn tải bản đã che, Owner xem bản công khai trước khi nhận, và gỡ tức thì.
- Nội dung chứng chỉ do giảng viên tự nhập; Owner chỉ xem ảnh chụp, không có cách kiểm tra độc lập với nơi cấp. Người học có thể hiểu "đã xem" thành "được bảo đảm". Chữ do Owner chốt (Q5).
- Chữ nơi cấp có thể bị gõ nhầm tên tổ chức uy tín: Owner phải đối chiếu khi nhận.
- Học viên hiểu nhãn thế nào: chưa thử với người thật.
- Link ngoài mở trong app Android: hành vi trên máy thật CHƯA CHẠY.

## 12. Cần duyệt
- Q1 **đã quyết 2/12**: hiện cả ảnh và PDF; giảng viên tick từng chứng chỉ (tôi từng khuyên chỉ chữ; Owner chọn khác, ghi nhận).
- Q2 **đã quyết 3/12**: không cần luật sư xem lúc này; Owner sẽ tìm hiểu và làm việc với người có chuyên môn sau khi ứng dụng chính thức chạy truyền thông. Rủi ro pháp lý (mục 11) do Owner chấp nhận; không còn chặn bật, nhưng chưa ai bật thử trên học viên thật.
- Q3, Q4: **Owner xác nhận 3/12** đúng như đã hiểu (ảnh 96 px; dải Giảng viên ở Khám phá làm sau).
- Q5 (chữ): **đã duyệt 3/12** theo [đề xuất](../backlog/2026-12-03-teacher-wording-vi-en.md); riêng nhãn trên chứng chỉ Owner chọn "Đã duyệt tháng …" (vì là Owner duyệt); A Little Yoga dùng được trong chữ đồng ý en và trang riêng tư; học viên en thấy khung tiếng Anh, nội dung giảng viên giữ tiếng Việt kèm một dòng báo. Mã: [2026-12-03-teacher-wording-vi-en](../done/2026-12-03-teacher-wording-vi-en.md).
- Q6 **đã quyết 3/12** theo đề xuất: cho chọn, mặc định dùng tệp đã gửi kèm cảnh báo.
- Mới 3/12 (Owner): **giảng viên được hiển thị trên MCY bắt buộc có chứng chỉ**. Tôi hiểu "có chứng chỉ" = ít nhất một chứng chỉ Owner đã nhận (không cần đang hiện công khai), và "được hiển thị" = tên trên bài và trang giảng viên. Bài của giảng viên chưa có chứng chỉ vẫn hiện, nhưng không kèm tên. Nếu Owner muốn ẩn cả bài, nói lại.
- Áp migration, deploy Edge và push `origin/main`: chỉ khi Owner yêu cầu trong task.

## Progress
- [x] 1 Bản vẽ: mock T1–T5 (2/12), chờ Owner
- [x] 2 Owner duyệt hướng 2/12 (ảnh/PDF, giảng viên tick); Q2 pháp lý còn mở nên không áp/deploy/bật thật
- [x] 3 C1 migration `20261202163418_teacher_certificates_public.sql` + diễn tập `tests/teacher-certificates-public-rehearsal.cjs` (7/7 PASS, PGlite 0.6.1, dữ liệu giả); ĐÃ áp lên staging 2/12 theo yêu cầu Owner (remote `20261202163418`, readback sạch). Còn mở cho C2: Edge Owner gọi `mcy_owner_teacher_certificate_public_decide` (chặn) quanh `decide`; sau khi GV xóa chứng chỉ đang hiện hoặc Owner thu hồi, Edge phải dựng lại snapshot (RPC xóa/thu hồi cũ chỉ báo ✓); Edge bỏ `certificates` cùng các trường GV khi ẩn tên; bộ gỡ tệp công khai dùng `mcy_certificate_public_cleanup_claim/done`.
- [x] 4 C2 Edge (2/12, nhánh `claude/cert-public-c2-2ead88`, chưa deploy): `teacherCertificatesPublic.ts` (11 hành động `certificate_public_*`, `certificate_redacted_*`, `owner_certificate_public_*`, `owner_certificate_redacted_open`) + móc trong `teacherCertificates.ts` (xóa chứng chỉ, Owner `decide` kèm `publicBlock`) + whitelist `certificates` trong `contentPublication.ts`; test `tests/teacher-certificates-public-handler.test.mjs` 23/23 (kiểm tên tham số 11 RPC theo migration, ca âm: sai quyền, sai phiên bản đồng ý, snapshot không lộ đường dẫn riêng/ghi chú Owner/email); sửa 2 kỳ vọng ở `teacher-certificates-handler.test.mjs` vì xóa chứng chỉ nay có thêm `public_read` và dọn tệp. Sửa tại chỗ migration C1 (Owner duyệt 2/12, chưa áp ở đâu): `mcy_teacher_certificate_redacted_begin` gỡ bản công khai làm từ file đã che bị thay (cùng giao dịch, vào hàng đợi dọn) và trả `snapshot_changed`; Edge `certificate_redacted_begin` dựng lại snapshot rồi dọn tệp trước khi ký upload; diễn tập PGlite 8/8 (thêm ca thay file đã che), handler 24/24. Còn lại: đọc `public_read` trước khi xóa có khe đua nhỏ (đề xuất migration sau: xóa/thu hồi trả `was_public`; `redacted_finish` nhận `p_path`).
- [x] 5 C3 app học viên (2/12, commit 0625c6f): `TeacherPageView` có mục Chứng chỉ yoga (ảnh tải khi chạm, PDF là link, link kiểm tra), thứ tự trang mới, dòng khóa học, ảnh 96 px, chữ nhãn hai cấp; parse snapshot tha thứ từng mục; Playwright 11/11
- [x] 6 C4 + giao diện staff (2/12): `TeacherCertificatePublic` (tick, đồng ý, bản đã che, thử lại), `certificateImage` (thu nhỏ ≤1600 px, JPEG, bỏ EXIF ảnh mới), Owner xem dòng chữ + chặn/mở chặn + nhận không hiện công khai, `TeacherPagePreview` + thước "Trang đầy đủ x/7"; Playwright staff 5/5 mới, 74/74 tổng teacher; chưa có: mock T1–T5 trên canvas
- [ ] 7 Cổng R3 và QC (còn: QC độc lập; `privacy.html` 0.7 mục 9 và nháp Data safety 2a đã viết 3/12; Owner đồng ý nháp Data safety 3/12 (lời trong chat), chữ `privacy.html` 0.7 chưa có xác nhận riêng; chưa nhập Console)
- [x] 8 Staging (2/12): migration áp + Edge `owner-control-plane` v28 deploy, readback catalog sạch, 401 khi không đăng nhập; chưa thử bằng phiên thật (bước 9). Tính năng TẮT mặc định: cần giảng viên tick + Owner nhận + trang hiện; Q2 pháp lý chưa trả lời
- [ ] 9 Thử thật
- [x] 10 Quy tắc "hiển thị phải có chứng chỉ" (3/12, đã lên `origin/main`, Edge `owner-control-plane` v29 deploy lên staging 3/12 theo yêu cầu Owner, ACTIVE, `verify_jwt` true, 401 khi không đăng nhập): `buildManifest` chỉ giữ trang giảng viên có `verified` (chứng chỉ được nhận + hồ sơ duyệt) và chỉ gắn tên (`byline`) cho bài có trang đó; bảng kiểm giảng viên/Owner thêm hàng "Bắt buộc để hiện"; `content-publication` 15/15, Playwright 10/10 (dữ liệu giả). Không đổi DB. `teacher-control-plane` không gói `contentPublication`, nên chỉ deploy `owner-control-plane`. CHƯA CHẠY: thử bằng phiên Owner/giảng viên thật trên staging.
