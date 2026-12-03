<!-- plan-template v1 -->
# Kế hoạch — Danh mục đề xuất do Owner chọn ("editor's choice")

Trạng thái: chờ duyệt (lập 03/12/2026, chưa sửa code). Lập **trước khi sửa code**; đây cũng là phiếu tiếp nhận (intake) theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md). Kiểm bằng `npm run check:plan plans/active/2026-12-05-editors-choice.md`. Khi xong, cập nhật `PLAN.md`.

## 1. Mục tiêu
Owner yêu cầu ngày 03/12/2026: *"Owner có thể chọn khóa học, bài giảng vào danh mục đề xuất cho người dùng, tương tự 'editor's choice' của CH Play/App Store."*

**Hiện trạng (đã có một phần, giai đoạn 2b):** tab "HIỂN THỊ" của Owner (`src/staff/DisplayConfigPanel.tsx`) đã có mục "Lựa chọn của biên tập" với **3 ô chọn**, chỉ liệt kê nội dung đang hiện; lưu qua `save_display`; SQL (`20261108162119_content_display.sql`) kiểm `editors_choice` ≤ 3 id, mỗi id phải đang hiện, và tự bỏ id khỏi danh sách khi nội dung bị ẩn; ảnh chụp công khai `content-published/manifest.json` mang `display.editors_choice`; Khám phá (`src/courses/DiscoverScreen.tsx`) vẽ một khối "LỰA CHỌN CỦA BIÊN TẬP · Gợi ý từ biên tập" khi danh sách có phần tử.

**Kế hoạch này nâng cấp phần đã có thay vì dựng hệ thống song song:** đặt tên trung thực không trùng nhãn khác, thêm lịch bắt đầu/kết thúc, thứ tự, vị trí (Khám phá, có thể thêm một dòng ở Hôm nay), số lượng tối đa, cảnh báo khi nội dung bị gỡ hoặc giảng viên ngừng hoạt động, và giữ tương thích với bản app cũ trên Play. Người dùng: Owner (chọn), học viên (thấy một kệ nội dung tuyển chọn, giống nhau cho mọi người, không cá nhân hóa).

## 2. Tiêu chí xong
- Owner chọn được khóa học hoặc bài video (đã duyệt, đang hiện, phiên bản hiện hành) vào danh mục, đặt thứ tự, ngày bắt đầu và (tùy chọn) ngày kết thúc, vị trí Khám phá hoặc Hôm nay; lưu xong thấy bản xem trước như học viên sẽ thấy.
- Khám phá hiện kệ tối đa 6 mục (đề xuất), đúng thứ tự, chỉ mục đang trong lịch; Hôm nay hiện tối đa 1 dòng, nằm **dưới** thẻ Chút, không bao giờ nằm trong thẻ Chút và không dùng chữ "Gợi ý".
- Nội dung bị ẩn hoặc gỡ: biến khỏi kệ ở lần dựng ảnh chụp kế tiếp, Owner thấy cảnh báo "Đã gỡ khỏi danh mục vì nội dung không còn hiện". Giảng viên ngừng hoạt động: mục của họ bị bỏ qua, Owner thấy cảnh báo.
- Danh mục trống hoặc ảnh chụp lỗi: Khám phá không có khoảng trống hay khung rỗng; app quay về danh mục đóng gói sẵn như hiện nay.
- Bản app cũ (đang trên Play Internal) vẫn đọc được ảnh chụp mới (khóa `display.editors_choice` giữ đúng hình dạng ≤ 3 id).
- Diễn tập PGlite, test hợp đồng ảnh chụp, test handler, Playwright (dữ liệu giả), `npm run test:unit`, `npm run check:ios15` xanh. Owner duyệt bảng vẽ `LC2-Danh-muc-de-xuat` trước khi viết giao diện.

## 3. Phạm vi sửa
- Backend: **một migration mới** `supabase/migrations/<ngày>_featured_entries.sql` (bản nháp, **CHƯA áp**): bảng `private.mcy_featured_entries`, RPC `mcy_owner_featured_save`, `mcy_owner_featured_read`, sửa hàm dựng ảnh chụp để thêm khóa `display.featured`. Edge: `supabase/functions/_shared/contentWorkspaceContract.ts`, `contentPublication.ts`, `contentManifestTypes.ts` (khóa mới, bộ kiểm khóa chính xác), handler Owner trong `ownerControlPlane.ts` / `contentWorkspace.ts`.
- Staff: `src/staff/DisplayConfigPanel.tsx` (khối "Danh mục tuyển chọn" thay 3 ô chọn), có thể tách thành `src/staff/FeaturedPanel.tsx`.
- Learner (vùng Learner app, tệp nóng, một người viết một lúc): `src/courses/contentSnapshot.ts` (đọc `display.featured`, lọc theo thời gian trên máy), `src/courses/DiscoverScreen.tsx` (kệ mới, đổi nhãn), và nếu Owner chọn vị trí Hôm nay: một dòng ngữ cảnh trong màn Hôm nay (`src/Prototype.tsx` hoặc tệp đã tách theo `PLAN.md`).
- Tests: test PGlite cho bảng và RPC, `tests/content-snapshot*.test.mjs` (bổ sung), test handler Edge, spec Playwright cho Khám phá và tab Hiển thị; đăng ký trong `scripts/run-suite.mjs`.
- Mức rủi ro cao nhất: **R3** theo [review matrix](../../.claude/skills/mcy-change-review/references/review-matrix.md), vì sửa hàm dựng ảnh chụp công khai mà mọi học viên đọc (lỗi = cả danh mục quay về bản đóng gói), thêm bảng `private` và RPC Owner, và đổi chữ trên màn học viên.
- Thiết kế (cổng [mcy-design-gate](../../.claude/skills/mcy-design-gate/SKILL.md)): chưa có bản được duyệt. Đã vẽ nháp `LC2-Danh-muc-de-xuat` và `LC2-Danh-gia` (trang "lop-truc-tuyen", hàng y = 7000), **chờ Owner duyệt**. Bố cục Hôm nay/Khám phá phải giữ bảng vẽ `R1-Hom-nay-Kham-pha` đã duyệt ngày 30/11 (Hôm nay: một hành động chính là thẻ Chút, tối đa hai dòng ngữ cảnh).
- Hiện trạng: commit `c1b04fb` trên `main`; tệp đang dở của người khác: có (`plans/active/2026-12-04-chut-l1-upgrade.md`, `tmp/`), không đụng. Hành vi đang chạy phải giữ: tab Hiển thị (thứ tự Khám phá, chính sách hiện tên giảng viên, nhãn ảnh AI, luật duyệt), dựng lại ảnh chụp khi đổi hiển thị/duyệt, dòng chữ ký "Lựa chọn của biên tập · MCY biên soạn" (`EDITORS_CHOICE_LABEL`) cho nội dung MCY tự soạn, quay về danh mục đóng gói khi ảnh chụp lỗi.

## 4. Cố ý không đụng
- **Gợi ý theo quy tắc của Chút** (thẻ "Gợi ý theo quy tắc · chưa dùng AI" ở Hôm nay, kế hoạch `2026-12-04-chut-l1-upgrade.md` đang dở): không đổi logic, không trộn mục tuyển chọn vào kết quả của Chút. Hai thứ có nhãn khác nhau và chỗ khác nhau.
- **Chữ ký `EDITORS_CHOICE_LABEL`** ("Lựa chọn của biên tập · MCY biên soạn") dùng để ghi tác giả MCY: giữ nguyên nghĩa; kệ mới **không** dùng cụm "Lựa chọn của biên tập" để khỏi lẫn với chữ ký này.
- **Duyệt nội dung, phiên bản bất biến, tuyên bố của Owner:** không đổi. Danh mục chỉ trỏ tới item; học viên luôn thấy phiên bản đang hiện hành.
- **AI:** không dùng AI để chọn hay xếp hạng. Không cá nhân hóa.
- **Thanh toán, vị trí trả phí:** không có. Không có chữ "quảng cáo", "tài trợ" vì không có.
- **Runtime bảo vệ** (`src/App.tsx`, `src/styles.css`, `src/mobile/`…): không đụng; kệ dùng `Carousel` có sẵn nếu cuộn ngang, hoặc danh sách dọc như `mcy-rl-row` hiện có.

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| `display.editors_choice` trong ảnh chụp | Vẫn xuất bản, tính lúc dựng = 3 mục đầu đang trong lịch ở Khám phá | Bản app cũ: `parseManifest` đòi `textList(editors_choice, 3, 80)`; sai hình dạng là bỏ cả ảnh chụp | `src/courses/contentSnapshot.ts` |
| Khóa mới `display.featured` | Thêm (mảng `{item_id, placement, position, starts_at, ends_at}`) | Bản app cũ bỏ qua khóa lạ trong `display` | `parseManifest` không đòi khóa chính xác ở `display` (đã đọc) |
| `DisplayConfig` trong Edge | Kiểm khóa chính xác: thêm khóa hoặc tách thao tác riêng `save_featured` | Owner lưu tab Hiển thị | Đề xuất tách thao tác riêng để không đổi hợp đồng `save_display` |
| SQL ẩn nội dung (dòng 168 của `content_display.sql`) | Thêm: đánh dấu mục tuyển chọn của item đó là `dropped_hidden` | Owner ẩn nội dung | Hiện đã bỏ id khỏi `editors_choice` |
| Hàm dựng ảnh chụp | Thêm `display.featured`; lọc mục có tác giả giảng viên ngừng hoạt động | Mọi học viên; dựng lại khi đổi hiển thị/duyệt/tuyển chọn | Ảnh chụp lỗi → app dùng bản đóng gói (hành vi hiện có) |
| Khám phá | Kệ mới thay khối "Gợi ý từ biên tập"; đổi nhãn | Học viên; ô tìm kiếm, ba lối vào, "BÀI NGẮN NHẤT", "ĐỌC THÊM" cuối giữ nguyên thứ tự đã duyệt | Bảng vẽ R1 đã duyệt 30/11 |
| Hôm nay (nếu Owner chọn) | Tối đa 1 dòng ngữ cảnh dưới thẻ Chút | Thẻ Chút là hành động chính duy nhất; tổng dòng ngữ cảnh ≤ 2 | Bảng vẽ R1 đã duyệt 30/11 |
| iOS 15 (INC-001) | Mã client mới (lọc ngày, kệ) | iPhone cũ | Không dùng `.at()`, `toSorted`, `findLast`, `structuredClone`; so ngày bằng `Date.parse` |
| Đo lường | Sự kiện xem/nhấn kệ | Chỉ khi đo lường ẩn danh có đồng ý đã tồn tại (giai đoạn B của roadmap, chưa làm) | `PLAN.md` dòng roadmap: chữ đồng ý đo lường còn chờ |

Xét: giao diện/điều hướng/ngôn ngữ/trợ năng (nhãn mới tiếng Việt, kệ có tên vùng cho trình đọc màn hình, chạm ≥ 44 px), lưu trữ/dữ liệu/API/schema (bảng, RPC, khóa ảnh chụp mới), danh tính/vai trò/đồng ý (chỉ Owner chọn; đo lường theo đồng ý), nội dung/media/AI (chỉ nội dung đã duyệt; không AI), web/native/runtime bảo vệ (không đụng runtime; app native đọc cùng ảnh chụp), build/cấu hình (không biến môi trường mới bắt buộc; có cờ hiển thị), iOS 15 (cổng trước push), quy trình (áp migration, deploy cần Owner yêu cầu).

## 6. Bảo mật
- **Bảng `private.mcy_featured_entries`:** RLS bật, thu hồi mọi quyền client và service trên bảng (kể cả `TRUNCATE`, `PUBLIC`); chỉ qua RPC `security definer`, `search_path = ''`, EXECUTE chỉ `service_role`; RPC kiểm lại Owner bên trong (`owner_required`).
- **Chỉ nội dung hợp lệ:** `item_id` phải là `course_group` hoặc `video_lesson` đang hiện, có phiên bản được duyệt hiện hành (cùng điều kiện "effective shown" của tab Hiển thị). Lỗi `22023 featured_not_shown`. Không cho bài đọc hay chữ màn hình vào kệ ở bước đầu (câu hỏi Q4).
- **Giới hạn:** tối đa 6 mục đang hoạt động ở Khám phá, 1 ở Hôm nay (`22023 featured_limit`); lịch tối đa 400 ngày; `ends_at > starts_at`. Ghi trùng → `PT409 stale_revision` (không dùng `40001`).
- **Ảnh chụp công khai chỉ mang id, vị trí, thứ tự, thời gian:** không mang tên người chọn, email, ghi chú nội bộ hay số đo.
- **Nhật ký:** `content.featured_save`, `content.featured_drop` với metadata mã (vị trí, số mục, lý do `hidden`/`teacher_inactive`/`expired`).
- **Đo lường:** chỉ qua đo lường ẩn danh có đồng ý (chưa có); không gắn id người dùng; trước khi có thì không ghi gì.
- Không bí mật trong mã/tài liệu/bảng vẽ; không `supabase db push`.

## 7. Hoàn tác
- **Tắt trên học viên:** Owner xóa hết mục (danh mục trống → không hiện kệ). Thêm cờ hiển thị `policies.featured_enabled` (mặc định false cho tới khi Owner bật) nếu Owner muốn tắt mà không xóa lịch.
- **Ảnh chụp lỗi:** app tự quay về danh mục đóng gói (hành vi có sẵn); dựng lại ảnh chụp từ bảng trước đó.
- **Quay về bản trước:** bản app cũ chỉ đọc `display.editors_choice` nên luôn có đường lùi. Gỡ schema chỉ bằng migration tiến khi Owner yêu cầu.

## 8. Các bước
| Bước | Nội dung | Ai làm (agent/mca) | Cỡ |
|---|---|---|---|
| 1 | Owner duyệt bảng vẽ `LC2-Danh-muc-de-xuat` + `LC2-Danh-gia`, chọn nhãn và trả lời mục 12 | Owner | S |
| 2 | Migration nháp: bảng, 2 RPC, thêm `display.featured` vào hàm dựng ảnh chụp, đánh dấu khi ẩn nội dung, chép 3 mục đầu sang `editors_choice` | agent | M |
| 3 | Diễn tập PGlite: chọn, xếp, lịch, giới hạn, ẩn nội dung, giảng viên ngừng hoạt động, xung đột revision, quyền hiệu lực | agent | M |
| 4 | Edge: thao tác `save_featured` / `read_featured`, hợp đồng ảnh chụp, test handler và test hợp đồng | agent | S |
| 5 | Staff UI theo bảng vẽ: danh sách tuyển chọn, thêm/xếp/lịch, cảnh báo, xem trước | agent | M |
| 6 | Learner: đọc `featured`, lọc ngày, kệ Khám phá (và dòng Hôm nay nếu duyệt); trạng thái trống/lỗi; đổi nhãn | agent (một người viết tệp nóng) | M |
| 7 | Playwright (dữ liệu giả), `npm run test:unit`, `npm run check:ios15`; QC độc lập R3 | agent + agent khác | M |
| 8 | Merge `--no-ff` vào `main` cục bộ; áp migration, deploy Edge, push, phát hành app: **mỗi việc cần Owner yêu cầu riêng** | agent + Owner | S |

## 9. Cách thử
1. Trên staging, Owner mở tab Hiển thị → "Danh mục tuyển chọn" → "Thêm vào danh mục", chọn một khóa học đang hiện, vị trí Khám phá, bắt đầu hôm nay, không ngày kết thúc; lưu.
2. Mở app (web hoặc điện thoại thử) → Khám phá: thấy kệ với nhãn đã chọn và đúng thứ tự. Mở Hôm nay: thẻ Chút vẫn ở trên cùng, không đổi.
3. Đặt một mục bắt đầu ngày mai: hôm nay chưa thấy; Owner thấy trạng thái "Đã hẹn".
4. Ẩn nội dung đó trong tab Hiển thị: mục biến khỏi kệ; Owner thấy cảnh báo "Đã gỡ khỏi danh mục".
5. Xóa hết mục: Khám phá không còn kệ, không có khung trống.

## 10. Lệnh kiểm
- `npm run check:quick`
- `npm run check:plan plans/active/2026-12-05-editors-choice.md`
- `node --test tests/featured-entries-migration.test.mjs` (PGlite, sau khi viết) và `npm run test:unit` (gồm test `contentSnapshot` và hợp đồng ảnh chụp)
- `npm run test:runtime -- tests/discover-featured.spec.ts tests/staff-display-featured.spec.ts` (Windows: `MCY_PLAYWRIGHT_CHANNEL=msedge`, `--timeout=90000`)
- `npm run check:ios15` trước push, cài APK hay tải AAB
- Kiểm thật iPhone/iOS 15: CHƯA CHẠY cho tới khi có thiết bị

## 11. Rủi ro còn lại
- Thực hiện chưa bắt đầu; mọi điều ở đây là thiết kế, CHƯA CHẠY.
- Ảnh chụp công khai là điểm lỗi chung: một lỗi hình dạng làm mọi học viên quay về danh mục đóng gói. Giảm bằng test hợp đồng hai chiều (bản app mới và bản cũ) trước khi áp.
- Lọc lịch theo giờ máy học viên: máy sai giờ có thể hiện sớm/muộn một chút; chấp nhận vì không có dữ liệu riêng tư liên quan. Ảnh chụp tải với `cache: "no-cache"` và chưa có hạn chờ (việc tồn `plans/backlog/2026-12-04-catalog-manifest-timeout.md`).
- Công bằng giữa giảng viên: chỉ là quy tắc biên tập (mục 12, Q6), máy không ép.
- Đo lường hiệu quả kệ phụ thuộc giai đoạn B (đồng ý đo lường) chưa làm; trước đó Owner không có số liệu nhấn kệ.

## 12. Cần duyệt
- **Q1 — Nhãn cho học viên (chữ nháp, chưa duyệt).** Đề xuất mặc định: **"MCY tuyển chọn"**, dòng phụ "Owner chọn, giống nhau cho mọi người". Phương án khác: "Nổi bật tuần này" (hợp khi có lịch theo tuần), "Bài nên thử". Không dùng "Gợi ý" (trùng thẻ Chút), không dùng "Lựa chọn của biên tập" (trùng chữ ký MCY biên soạn), không "quảng cáo", không lời hứa sức khỏe ("chữa", "giảm đau"...).
- **Q2 — Vị trí.** Đề xuất: **chỉ Khám phá ở bước đầu**; Hôm nay để sau khi đo được. Nếu Owner muốn có ở Hôm nay: một dòng ngữ cảnh dưới thẻ Chút, tối đa 1 mục, tính vào giới hạn hai dòng ngữ cảnh của R1.
- **Q3 — Số mục tối đa.** Đề xuất: 6 ở Khám phá, 1 ở Hôm nay.
- **Q4 — Loại nội dung.** Đề xuất: khóa học và bài video; chưa cho bài đọc (video là trọng tâm Khám phá theo AGENTS.md).
- **Q5 — Giảng viên ngừng hoạt động.** Đề xuất: bỏ mục khỏi kệ ở lần dựng kế tiếp và báo Owner; không tự thay bằng mục khác.
- **Q6 — Công bằng.** Đề xuất quy tắc biên tập ghi trên màn Owner: không vị trí trả phí; mỗi giảng viên tối đa 2 mục cùng lúc; xoay vòng theo lịch; nội dung MCY tự soạn cũng tính như một "giảng viên".
- **Q7 — Phạm vi phát hành.** Đề xuất: **sau 1.0** (phạm vi 1.0 đã chốt 23/10 và 30/11 không có tính năng nội dung mới). Phương án nhỏ trong 1.0: chỉ đổi nhãn khối hiện có ở Khám phá (sửa nhãn trùng "Gợi ý"), không thêm lịch hay bảng mới. Đây là quyết định của Owner.
- **Thao tác ra ngoài (mỗi việc cần Owner yêu cầu riêng):** áp migration lên mcy-staging, deploy Edge, push `main`, cài APK thử, tải AAB lên Play.

### Owner trả lời mục 12 (5/12, chat)
"Tất cả theo phương án đề xuất": Q1 nhãn nháp **"MCY tuyển chọn"** (dòng phụ "Owner chọn, giống nhau cho mọi người"); Q2 chỉ Khám phá; Q3 tối đa 6 ở Khám phá; Q4 khóa học và bài video; Q5 giảng viên ngừng hoạt động thì bỏ mục ở lần dựng kế tiếp và báo Owner; Q6 quy tắc biên tập ghi trên màn Owner (mỗi giảng viên tối đa 2 mục, xoay vòng, không vị trí trả phí); **Q7 phát hành sau 1.0**: chưa viết mã trong 1.0; phương án nhỏ (chỉ đổi nhãn trùng "Gợi ý") không được chọn. Nhãn "MCY tuyển chọn" vẫn là chữ nháp cho tới khi Owner ký chữ.

## Progress
- [x] Đọc phần "Lựa chọn của biên tập" đã có (staff, SQL, Edge, ảnh chụp, Khám phá), lập kế hoạch và bảng vẽ nháp (03/12/2026)
- [x] Owner duyệt bảng vẽ `LC2-Danh-muc-de-xuat`, chọn nhãn, trả lời Q1–Q7 (5/12: theo đề xuất; làm sau 1.0)
- [ ] Migration nháp + diễn tập PGlite
- [ ] Edge + hợp đồng ảnh chụp
- [ ] Staff UI
- [ ] Learner UI + Playwright + iOS 15 gate
- [ ] QC độc lập R3
- [ ] Áp staging / deploy / phát hành (khi Owner yêu cầu)
