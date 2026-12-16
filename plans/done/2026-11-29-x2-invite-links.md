<!-- plan-template v1 -->
# Kế hoạch — X2 link rủ bạn tập (mở thẳng chuỗi trên web)

> **ĐÃ ĐÓNG (17/12/2026, gói P0-2):** Owner xác nhận 10/12 "chia sẻ hoạt động, hình hiển thị ổn (X0–X3)" (ghi ở PLAN.md cũ, bản lưu [PLAN_ARCHIVE_2026-12-17](../../docs/status/PLAN_ARCHIVE_2026-12-17.md), mục 3). Chuyển từ `plans/active/`; nội dung giữ nguyên. Bước 6 (đếm lượt mở) do [X2b](../active/2026-11-30-x2-invite-open-count.md) làm và vẫn đang chờ Owner xác nhận riêng.

Trạng thái: Owner duyệt 29/11 ("Duyệt theo đề xuất": mock, chữ ★, Q1 link `/tap/<chủ đề>`, Q3 = a, Q4 bật); mã xong 29/11 trừ phần ghi đếm (bước 6, chờ Owner quyết ngoại lệ). Lập **trước khi sửa code**; đây cũng là phiếu tiếp nhận (intake) theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md). Kiểm bằng `npm run check:plan plans/active/2026-11-29-x2-invite-links.md`. Khi xong, cập nhật `PLAN.md`.

## 1. Mục tiêu
Owner 29/11: "Merge, push. Triển khai X2." X2 trong [chiến lược chia sẻ](../backlog/social-sharing-strategy-2026-11-29.md) (U14, vòng lan truyền mục 4): người tập gửi cho bạn một **link mở thẳng chuỗi Chút** (Cổ và vai, Lưng, Hông và chân, Toàn thân) trên web. Người bạn bấm link → thấy đúng chuỗi đó, bấm "Phát bài học" là tập, **không cần tài khoản, không cài app, ≤ 3 chạm**. Link gửi qua Zalo/Messenger hiện **ảnh xem trước tĩnh theo chủ đề** (không chứa dữ liệu người dùng). Thêm S4 "Rủ bạn tập cùng" ở màn kết thúc buổi và màn chuỗi, và công tắc "Kèm link rủ bạn tập" trong bảng chia sẻ X1 (chữ đã duyệt ở mục 9a bản 2). QS5: đếm lượt mở link ẩn danh (mã ngẫu nhiên theo loại thẻ, không gắn người gửi) — cách làm ở Q3.

## 2. Tiêu chí xong
- Mở `https://motchutyoga.magicpendigital.com/tap/co-vai` (và `lung`, `hong-chan`, `toan-than`) trên điện thoại hoặc máy tính: vào thẳng màn chuỗi Chút của chủ đề đó ở chế độ khách, có dòng chào người được rủ; "Phát bài học" chạy bài 1. Đếm: link → màn chuỗi (0 chạm) → Phát (1 chạm).
- Dán link vào Zalo/Messenger (công cụ xem trước của Facebook): hiện tên "Một chút yoga", câu mô tả và ảnh 1200×630 của chủ đề.
- Link không mang tên, email, mã người dùng hay dữ liệu của người gửi; chỉ có chủ đề và (nếu Q3 = a) một mã ngẫu nhiên kèm loại lối vào.
- Màn kết thúc buổi (sau khi trả lời, trừ "Khó chịu hơn", có ≥ 1 bài đã xem) có "Rủ bạn tập cùng"; màn chuỗi có lối nhỏ "Rủ bạn tập cùng". Bấm → bảng chia sẻ hệ thống (web) hoặc chép link + câu mời, có thông báo.
- Bảng "Xem lại trước khi đăng": công tắc "Kèm link rủ bạn tập" (mặc định bật) thêm một dòng link vào chữ đi kèm; tắt thì bỏ; chữ người tập đã sửa không bị ghi đè.
- Chủ đề lạ (`/tap/abc`, `?chuoi=abc`) mở Hôm nay như bình thường, không lỗi. Người đã đăng nhập mở link: vẫn vào thẳng màn chuỗi, giữ tài khoản.
- `npm run check:quick`, `npm test`, `npm run build`, `npm run test:sites`, `npm run check:ios15` PASS; spec Playwright mới `tests/invite-link.spec.ts` + spec kề (chut-slice1, share-card, guest-journal) PASS.

## 3. Phạm vi sửa
- Learner app: `src/Prototype.tsx` (đọc tham số `chuoi` lúc mở trang, đi thẳng vào màn chuỗi như khách), `src/screens/chut/ChutEndScreen.tsx`, `src/screens/chut/ChutSequenceScreen.tsx`, mới `src/share/inviteLink.ts` (tạo link, đọc tham số; chỉ import type để test Node chạy), `src/share/ShareSheet.tsx` (công tắc link), `src/share/styles/share.css`.
- Trang đích tĩnh: mới `public/tap/co-vai.html`, `lung.html`, `hong-chan.html`, `toan-than.html` (thẻ Open Graph + chuyển ngay sang `/?chuoi=…`), ảnh `public/share/og-<chủ đề>.png` 1200×630 (vẽ một lần bằng cùng bộ vẽ thẻ X1 qua script `scripts/make-invite-previews.mjs`, Owner duyệt ảnh), `vercel.json` (rewrite `/tap/:topic` → `/tap/:topic.html`).
- `public/privacy.html`: một dòng về link rủ bạn (và về đếm lượt mở nếu Q3 = a).
- Tests: `tests/invite-link.test.mjs` (unit), `tests/invite-link.spec.ts` (Playwright).
- Chỉ khi Q3 = a — Backend: một migration `private.invite_opens` + RPC `public.record_invite_open(kind, code, topic)` cho `anon`/`authenticated`, theo skill `mcy-supabase-rollout`; áp lên staging chỉ khi Owner cho phép trong việc đó.
- Mức rủi ro cao nhất: **R2** (Q3 = b) hoặc **R3** (Q3 = a, migration + RPC công khai), theo [review matrix](../../.claude/skills/mcy-change-review/references/review-matrix.md).
- Hiện trạng: commit `3dbc614` (`origin/main`, đã có X1); không có tệp dở của người khác trong worktree này; giữ nguyên: mở `/` như cũ, `?mode=`, `?workspace=`, `/auth/callback`, luồng Chút/chia sẻ X1.

## 4. Cố ý không đụng
- Runtime bảo vệ (`src/App.tsx`, `src/main.tsx`, `src/mobile/`, `vite.config.ts`, `worker/index.js`, `src/styles.css`): tham số được đọc trong `Prototype.tsx`.
- App Android mở link (App Links / intent filter): để X5; X2 chỉ web. Link mở trên điện thoại có app vẫn mở trình duyệt.
- Link tới từng bài trong khóa (`?bai=`): chiến lược có nêu, nhưng bản đầu chỉ 4 chuỗi Chút (đủ cho S1/S4, ít chữ và ít ảnh phải duyệt). Ghi vào backlog.
- Ảnh xem trước theo từng người hoặc từng buổi: không làm (sẽ lộ dữ liệu, cần hàm máy chủ).
- Thử thách 7 ngày (S5): X4.

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| Mở trang `/` không tham số | Không đổi | Mọi học viên; màn chào, Hôm nay | spec guest-journal, chut-slice1 chạy lại |
| `/?chuoi=<chủ đề>` và `/tap/<chủ đề>` | Mới: vào thẳng màn chuỗi như khách | Người được rủ | spec mới; chủ đề lạ → Hôm nay |
| Người đã đăng nhập mở link | Vào màn chuỗi, tài khoản giữ nguyên | Học viên có tài khoản | spec với fixture đăng nhập |
| `/auth/callback`, `?workspace=` | Không đổi; rewrite mới chỉ khớp `/tap/*` | Đăng nhập, Owner/giáo viên | vercel.json chỉ thêm một dòng; spec account |
| Màn kết thúc buổi, màn chuỗi | Thêm nút/lối "Rủ bạn tập cùng" | Học viên | spec; rào chắn như S1 |
| Bảng chia sẻ X1 | Thêm công tắc link | Học viên | share-card spec mở rộng |
| Xem trước link (Zalo, Messenger, Facebook) | Trang tĩnh có thẻ OG | Người nhận link | Kiểm bằng Facebook Sharing Debugger sau khi push (Owner/agent, chỉ đọc) |
| Android app | Không đổi (link mở trình duyệt) | — | Ngoài phạm vi |
| iOS 15 | Đọc `URLSearchParams`, `navigator.share` có kiểm tính năng | iPhone cũ | check:ios15; thiết bị thật CHƯA CHẠY |
| Quyền riêng tư | Dòng mới về link; (Q3 = a) đếm lượt mở ẩn danh | Mọi người | privacy.html |

## 6. Bảo mật
- Tham số `chuoi` chỉ nhận đúng 4 giá trị trong danh sách; giá trị khác bị bỏ qua. Mã đo (nếu có) chỉ nhận `[a-z0-9]{8}`, không bao giờ hiện ra màn hình hay ghi vào HTML.
- Link không chứa dữ liệu người gửi; mã ngẫu nhiên tạo bằng `src/compat` (không dùng `crypto.randomUUID` thô), không lưu trên máy người gửi.
- Trang đích tĩnh không có script ngoài; chuyển trang bằng `<meta http-equiv="refresh">` + `location.replace` tới đường dẫn tương đối cố định.
- Q3 = a: RPC công khai chỉ ghi (không đọc), `security definer`, `search_path` rỗng, kiểm định dạng, giới hạn độ dài; bảng trong `private`, RLS bật, thu hồi mọi quyền; không lưu IP, user agent hay mã người dùng; số liệu có thể bị đếm khống (không dùng cho quyết định quan trọng). Owner xem số qua truy vấn trên staging.
- Không thêm thư viện mới.

## 7. Hoàn tác
- Một hằng `INVITE_LINKS_ENABLED` tắt nút "Rủ bạn tập cùng" và công tắc link; trang `/tap/*` vẫn mở chuỗi vô hại.
- Quay về: revert các commit X2 (web). Q3 = a: hàm và bảng giữ nguyên, app ngừng gọi; xóa cần migration mới.

## 8. Các bước
| Bước | Nội dung | Ai làm (agent/mca) | Cỡ |
|---|---|---|---|
| 1 | Mock: 4 ảnh xem trước 1200×630, dòng chào người được rủ, nút "Rủ bạn tập cùng", công tắc link; Owner duyệt mock và chữ ★ | agent (Artifact) | S |
| 2 | `inviteLink.ts` (tạo/đọc link, kiểm chủ đề, mã) + unit test | agent | S |
| 3 | `Prototype.tsx` đọc `chuoi` → khách vào thẳng màn chuỗi; dòng chào; người đã đăng nhập giữ tài khoản | agent | M |
| 4 | "Rủ bạn tập cùng" ở màn kết thúc và màn chuỗi; công tắc "Kèm link rủ bạn tập" trong bảng chia sẻ | agent | M |
| 5 | Trang đích `/tap/*` + ảnh OG + rewrite Vercel | agent | S |
| 6 | (Q3 = a) migration + RPC đếm lượt mở; diễn tập PGlite; áp staging khi Owner cho phép | agent, skill `mcy-supabase-rollout` | M |
| 7 | privacy.html, spec, QC độc lập, PLAN.md, gộp `main` | agent | S |

## 9. Cách thử
1. Trên điện thoại, mở `motchutyoga.magicpendigital.com/tap/co-vai`: thấy màn "Cổ và vai" với dòng chào; bấm "Phát bài học" là tập.
2. Gửi link đó cho chính mình trên Zalo: thấy ảnh xem trước Cổ và vai.
3. Tập xong một buổi, chọn "Dễ chịu hơn", bấm "Rủ bạn tập cùng": gửi được link + câu mời.
4. Mở "Chia sẻ buổi này": chữ đi kèm có dòng link; tắt "Kèm link rủ bạn tập" thì dòng đó mất.

## 10. Lệnh kiểm
- `npm run check:quick`
- `npm test`, `npm run build`, `npm run test:sites`, `npm run check:ios15`
- `MCY_PLAYWRIGHT_CHANNEL=msedge npx playwright test tests/invite-link.spec.ts tests/share-card.spec.ts tests/chut-slice1.spec.ts tests/guest-journal.spec.ts --timeout=90000`, rồi toàn bộ
- Q3 = a: diễn tập migration PGlite, đọc lại quyền thực tế sau khi áp (skill `mcy-supabase-rollout`)
- Sau push (Owner cho): xem trước link trên Zalo/Messenger thật; iPhone iOS 15 thật CHƯA CHẠY nếu chưa làm

## 11. Rủi ro còn lại
- Zalo/Facebook lưu ảnh xem trước cũ một thời gian; đổi ảnh sau khi đã gửi có thể không hiện ngay.
- Trên Vercel Preview có bảo vệ truy cập thì công cụ xem trước có thể không đọc được thẻ OG; cần kiểm trên tên miền `motchutyoga.magicpendigital.com` sau push.
- Q3 = a: số lượt mở có thể bị đếm khống hoặc tính cả lượt máy xem trước; chỉ dùng làm tín hiệu thô.
- Người được rủ vào thẳng chuỗi nên không qua màn chào. Đã xem mã: "Trải nghiệm thử" hiện nay chỉ `flow.replace(routes.home)`, khách không phải đồng ý điều khoản trước khi xem bài; link làm y như vậy. "Quay lại" từ màn chuỗi về Hôm nay (không về màn chào).

## 12. Cần duyệt
- **Q1. Dạng link.** Đề xuất: link ngắn `motchutyoga.magicpendigital.com/tap/co-vai` (dễ đọc trên ảnh, có ảnh xem trước riêng từng chủ đề); bên trong chuyển sang `/?chuoi=co-vai`. Mã chủ đề: `co-vai`, `lung`, `hong-chan`, `toan-than`.
- **Q2. Chữ mới ★** (xem trên mock bước 1):
  - Nút: "Rủ bạn tập cùng".
  - Câu mời kèm link: "Tập cùng mình {n} phút {chủ đề} không? Không cần cài app." (ví dụ "Tập cùng mình 2 phút cổ và vai không? Không cần cài app.").
  - Dòng chào người được rủ trên màn chuỗi: "Bạn được rủ tập một chút. Không cần tài khoản."
  - Thông báo khi chép: "Đã chép link rủ bạn."
  - Ảnh/tiêu đề xem trước: "Một chút yoga · {Chủ đề}", mô tả "Vài phút tập nhẹ, mở là tập. Không cần cài app."
  - privacy.html: "Link rủ bạn tập chỉ chứa chủ đề của chuỗi, không chứa tên, email hay dữ liệu của người gửi."
- **Q3. Đếm lượt mở link (QS5).** a) Đếm ẩn danh trên Supabase staging: mỗi link có mã ngẫu nhiên 8 ký tự và loại lối vào (S1, S4); lần mở đầu tiên ghi một dòng (ngày, chủ đề, loại, mã), không IP, không người dùng. Cần migration + RPC công khai (R3), áp staging khi Owner cho phép; privacy thêm câu "Chúng tôi đếm số lần link được mở, không biết ai mở và ai gửi." b) Chưa đếm ở X2, làm cùng X3. **Đề xuất a**, vì QS5 đã chọn có đo và X2 là lúc link bắt đầu đi ra ngoài.
- **Q4. Mặc định công tắc "Kèm link rủ bạn tập"** trong bảng chia sẻ: đề xuất **bật** (người xem có chỗ bấm; người tập tắt được).
- Thao tác ra ngoài: push `main` (sau khi Owner thử), áp migration lên staging (chỉ Q3 = a, Owner cho phép riêng). Android cập nhật khi xong mọi lát X (Owner 29/11).

## Progress
- [x] 1 Mock ảnh xem trước, dòng chào, nút; Owner duyệt chữ ★ và Q1–Q4 ([mock X2](https://claude.ai/artifact/A73bfFYgtbBEVq6aQzVmmw), Owner duyệt 29/11)
- [x] 2 inviteLink.ts + unit test (`tests/invite-link.test.mjs` 8/8)
- [x] 3 Mở thẳng chuỗi từ link (khách vào Hôm nay rồi chuỗi; tham số bị xoá khỏi thanh địa chỉ)
- [x] 4 Rủ bạn tập cùng + công tắc link (công tắc ẩn khi tắt "Hiện chủ đề", vì link nói ra chủ đề)
- [x] 5 Trang đích /tap/* + ảnh OG + rewrite (`scripts/make-invite-pages.mjs`, `scripts/make-invite-previews.mjs`; ảnh ghi "Vài phút" thay số phút để không lỗi thời khi danh mục đổi)
- [ ] 6 Đếm lượt mở (Q3 = a): link đã mang `k`/`m`; **hoãn** phần ghi. Đường ghi công khai không đăng nhập trái quy tắc AGENTS.md (RPC private chỉ `service_role`; Edge bắt JWT). ⛔ Owner quyết ngoại lệ: đề xuất Edge `invite-open` `verify_jwt = false`, chỉ ghi (ngày, chủ đề, loại, mã), không IP/user agent, giới hạn tần suất, gọi RPC bằng `service_role`. Câu privacy về đếm chỉ thêm khi đếm chạy.
- [x] 7 privacy, spec, QC, PLAN.md, gộp (`tests/invite-link.spec.ts` 6/6; gộp `main` 29/11; Owner cho push, lên `origin/main` 30/11 `8d43e7d`)
