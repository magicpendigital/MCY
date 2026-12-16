<!-- plan-template v1 -->
# Kế hoạch — X1 Thẻ chia sẻ S1 "Một chút hôm nay" và S2 "Nhịp tuần" (vẽ trên máy)

> **ĐÃ ĐÓNG (17/12/2026, gói P0-2):** Owner xác nhận 10/12 "chia sẻ hoạt động, hình hiển thị ổn (X0–X3)" (ghi ở PLAN.md cũ, bản lưu [PLAN_ARCHIVE_2026-12-17](../../docs/status/PLAN_ARCHIVE_2026-12-17.md), mục 3). Chuyển từ `plans/active/`; nội dung giữ nguyên. Plugin Android của kế hoạch này vẫn chưa build (việc nằm ở RC1, xem PLAN.md).

Trạng thái: đã duyệt 29/11 (Owner: "Duyệt theo đề xuất" cho Q1–Q4: phạm vi và chữ ★, Q2a plugin Android, Q3 nhớ ảnh mặc định tắt, Q4 mặc định Ngà/Story/hiện chủ đề). Mock bước 1 Owner duyệt 29/11 ("Duyệt mock, viết mã"); bước 2–7 đã viết mã, chờ Owner thử. Lập **trước khi sửa code**; đây cũng là phiếu tiếp nhận (intake) theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md). Kiểm bằng `npm run check:plan plans/active/2026-11-29-x1-share-cards.md`. Khi xong, cập nhật `PLAN.md`.

## 1. Mục tiêu
Owner 29/11 ("Duyệt 3 câu mới… Tiếp tục triển khai bước tiếp theo, bản trên Android sẽ cập nhật sau khi kế hoạch hoàn thành tất cả các bước") yêu cầu làm lát tiếp theo của [lộ trình chia sẻ](../backlog/social-sharing-strategy-2026-11-29.md) (mục 11, QS4: X0 → X1 → …). X1 cho người tập một lối **tự nguyện** để khoe sự đều đặn của mình: sau buổi Chút (S1) và ở "Tuần này" của Hành trình (S2), app vẽ một tấm thẻ ngay trên máy, điền sẵn câu và chữ đi kèm từ kho câu đã duyệt, người tập sửa tùy ý rồi "Chia sẻ" hoặc "Tải ảnh". Theo đúng QS1, QS2, QS3, QS6 và mục 9a bản 2 Owner đã duyệt 29/11, cùng [mẫu S1, S2 bản 2](https://claude.ai/artifact/DVfVqCzyjhgQcU9kA8CZjW) (nguồn chuẩn cho bố cục, màu, chữ thẻ). Không có link rủ bạn (X2), không đo lượt mở (QS5, X2), không thử thách hay mốc (X4).

## 2. Tiêu chí xong
- Màn kết thúc buổi Chút có nút phụ "Chia sẻ buổi này" **chỉ khi** đã xem ≥ 1 bài và câu trả lời không phải "Khó chịu hơn" (rào chắn 3); nút này không bao giờ là nút chính, không popup tự bật (rào chắn 5).
- Hành trình, khối "Tuần này", có liên kết "Chia sẻ nhịp tuần" khi tuần có ≥ 1 buổi.
- Bảng "Xem lại trước khi đăng" (BottomSheet) cho: xem thẻ; "Đổi câu khác"; ô "Câu trên thẻ" gõ tự do ≤ 60 ký tự (xóa trống thì dùng lại câu máy chọn); ô "Chữ đi kèm" máy soạn sẵn, đã sửa thì không bị ghi đè, có "Dùng lại chữ máy soạn"; bật/tắt "Hiện tên", "Hiện chủ đề"; chọn nền Ngà/Xanh rừng và khổ Story 9:16 / Bài đăng 4:5; "Chọn ảnh" / "Bỏ ảnh"; "Chia sẻ" và "Tải ảnh".
- Câu do máy chọn lấy đúng kho câu mục 9a theo thứ tự ưu tiên (buổi đầu tiên → quay lại sau ≥ 3 ngày → lần thứ ≥ 3 trong tuần → sáng/tối/giữa ngày), không lặp câu của lần chia sẻ trước; tắt chủ đề thì dùng bản không chủ đề. S2 dùng "k lần một chút." và "Tập theo nhịp của mình.".
- Thẻ được vẽ bằng canvas trên máy, ảnh PNG 1080×1920 hoặc 1080×1350, dùng Source Serif 4 có dấu tiếng Việt (chờ font tải xong mới vẽ); không ảnh, tên, câu hay chữ đi kèm nào rời khỏi máy ngoài hành động chia sẻ do người tập bấm (rào chắn 1). Không có vùng khó chịu, cảm nhận, ghi chú, phần trăm, chuỗi ngày (rào chắn 2, 4).
- "Chia sẻ": chép chữ đi kèm vào bộ nhớ tạm rồi mở bảng chia sẻ của máy kèm ảnh (web: `navigator.share` có tệp khi `canShare` cho phép; app Android: theo quyết định Q2). Không chia sẻ được thì báo nhẹ và để "Tải ảnh". "Tải ảnh" lưu PNG và chép chữ.
- Ảnh người tập: chọn từ máy, chỉ dùng để vẽ; mặc định **không** nhớ; nhớ trên máy chỉ khi người tập bật "Nhớ ảnh này trên máy này" (Q3). Không có ảnh thì không có khung tròn trống. Tên lấy từ tên hiển thị người tập tự đặt, không bao giờ email.
- Mọi chữ mới trong bảng ở mục 12 được Owner duyệt trước khi viết mã; privacy.html thêm câu về ảnh và lựa chọn lưu trên máy.
- `npm run check:quick`, `npm run test:unit`, `npm run check:ios15`, spec Playwright mới và các spec kề (chut-slice1, guest-journal, learner-ux) xanh.

## 3. Phạm vi sửa
- Mới `src/share/` (vùng Learner app): `shareLines.ts` (kho câu + chọn câu, thuần, có test Node), `shareCard.ts` (vẽ canvas), `sharePhoto.ts` (đọc, thu nhỏ, nhớ/xóa ảnh trên máy), `shareActions.ts` (chia sẻ, tải, chép chữ; phát hiện khả năng), `ShareSheet.tsx`, `styles/share.css`. Thêm `src/share/` vào bảng vùng AGENTS.md và `.github/CODEOWNERS` cùng vùng Learner app.
- `src/screens/chut/ChutEndScreen.tsx` (nút "Chia sẻ buổi này"), `src/JourneyScreen.tsx` (liên kết "Chia sẻ nhịp tuần"), `src/screens/chut/PracticeWeek.tsx` nếu cần lấy dữ liệu tuần cho S2; `src/JourneyScreen.tsx` và `AccountDetailScreen.tsx` xóa ảnh nhớ khi "Xóa tất cả" / xóa tài khoản.
- `public/privacy.html` (mục 1 và 5: ảnh thẻ chỉ trên máy, nhớ khi bật).
- Tests: `tests/share-lines.test.mjs` (thêm vào danh sách `unit` trong `scripts/run-suite.mjs`), `tests/share-card.spec.ts`.
- Theo Q2 (đề xuất a): `package.json` thêm `@capacitor/share` và `@capacitor/filesystem` (bản cùng dòng 8.x với Capacitor hiện có), `npx cap sync android` (vùng Native). Không build, không cài lên máy, không lên Play trong X1 (Owner 29/11: Android cập nhật khi xong mọi lát).
- Mức rủi ro cao nhất: **R2** theo [review matrix](../../.claude/skills/mcy-change-review/references/review-matrix.md), vì có trạng thái lưu bền trên máy (ảnh nhớ, câu lần trước) và thêm thư viện native; không backend, không đồng ý mới, không runtime bảo vệ.
- Hiện trạng: commit `52e91c0` (+ commit ghi duyệt và privacy 29/11 của phiên này); không có tệp dở của người khác; hành vi phải giữ: màn kết thúc X0 (tóm tắt, tuần này, câu hỏi, lời mời tài khoản), Hành trình X0, nhật ký buổi.

## 4. Cố ý không đụng
- Link rủ bạn, `?chuoi=`, ảnh xem trước link, đếm lượt mở (X2, QS5). Công tắc "Kèm link rủ bạn tập" trong mẫu **ẩn** ở X1.
- Thẻ S3–S8, thẻ S2 trên Hôm nay cuối tuần (để sau khi đo X1).
- Ảnh đại diện theo tài khoản (mục 9a: việc sau, cần đồng ý riêng và Play Data safety).
- Chia sẻ từ màn bài trong khóa (S7) và cảm nhận lên thẻ (QS2: chỉ khi người dùng tự bật, chưa làm ở X1).
- Runtime bảo vệ (`src/mobile/*`, `src/styles.css`, `App.tsx`, `main.tsx`), backend, đồng ý.

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| Màn kết thúc Chút | thêm nút phụ + BottomSheet | lời mời tài khoản sau khi lưu (X0) không chồng lên bảng chia sẻ; "Xong, về Hôm nay" vẫn là nút chính | spec chut-slice1, guest-journal |
| Hành trình "Tuần này" | thêm liên kết | khối tuần, nút xóa trên máy | spec learner-ux / guest-journal |
| Bàn phím | 2 ô chữ trong BottomSheet | Keyboard Rule: đóng bảng thì ẩn bàn phím; dùng `KeyboardInput`/`KeyboardTextarea` | spec mới |
| Lưu trên máy | khóa mới `mcy.share.v1` (câu lần trước, nền/khổ chọn gần nhất), `mcy.share.photo.v1` (ảnh thu nhỏ ≤ 320 px JPEG, chỉ khi bật nhớ) | xóa bằng "Bỏ ảnh", "Xóa tất cả" ở Hành trình, xóa tài khoản | test Node + spec |
| Font | dùng Source Serif 4 đã bundle | dấu tiếng Việt trên thẻ | ảnh chụp spec |
| iOS 15 | canvas `toBlob`, `navigator.share`/`canShare`, `clipboard.writeText`, `<a download>`, `document.fonts.load` | không dùng OffscreenCanvas, `createImageBitmap`, `.at()`; mọi API mới đều dò trước, thiếu thì lối dự phòng | `check:ios15`; iPhone thật CHƯA CHẠY |
| Android WebView | theo Q2 | bản Play 1.0.7 giữ nguyên tới khi xong mọi lát | — |
| Quyền riêng tư | privacy.html thêm ảnh thẻ | Play Data safety: không thu thập (ảnh không rời máy) — ghi lại để rà khi phát hành | — |

## 6. Bảo mật
- Không bí mật, không gọi mạng mới. Ảnh người tập đọc bằng `<input type="file" accept="image/*">`, vẽ vào canvas, không tải lên; giới hạn kích thước đọc (≤ 15 MB) và thu nhỏ trước khi vẽ/lưu; lỗi giải mã thì báo nhẹ.
- Câu và chữ người tập gõ chỉ vẽ lên canvas và đưa vào bảng chia sẻ; không lưu, không gửi, không chèn vào HTML (React tự thoát ký tự).
- Thư viện native mới (Q2a): `@capacitor/share`, `@capacitor/filesystem` của đội Capacitor (Ionic), cùng phiên bản dòng 8; khóa trong `package-lock.json`; tệp tạm ghi vào thư mục cache của app và xóa sau khi chia sẻ.

## 7. Hoàn tác
- Một hằng số `SHARE_CARDS_ENABLED` trong `src/share/` ẩn cả hai lối vào; hoặc `git revert` các commit X1 (không đổi dữ liệu backend). Khóa trên máy cũ vô hại nếu tắt tính năng.

## 8. Các bước
| Bước | Nội dung | Ai làm (agent/mca) | Cỡ |
|---|---|---|---|
| 1 | Mock trong app của bảng "Xem lại trước khi đăng" (có Chọn ảnh, Nhớ ảnh, các công tắc) và chỗ đặt nút ở Hành trình, trên Artifact; Owner duyệt cùng bảng chữ mục 12 | agent | S |
| 2 | `shareLines.ts` + test Node (ưu tiên hoàn cảnh, không lặp, bản không chủ đề, ≤ 60 ký tự) | agent | S |
| 3 | `shareCard.ts` vẽ S1/S2 hai nền, hai khổ, có/không ảnh, có/không tên | agent | M |
| 4 | `sharePhoto.ts` + `shareActions.ts` (web share có tệp, tải, chép chữ, dự phòng) | agent | M |
| 5 | `ShareSheet.tsx` + nối vào màn kết thúc Chút và Hành trình; xóa ảnh nhớ khi xóa tất cả / xóa tài khoản | agent | M |
| 6 | Theo Q2: plugin Share/Filesystem cho app Android (chưa build, chưa cài) | agent | S |
| 7 | privacy.html, spec Playwright, QC độc lập, cập nhật PLAN.md; gộp vào `main` ở máy | agent | M |

## 9. Cách thử
1. Mở Preview trên điện thoại, chọn "Tập một chút" → Cổ và vai, xem ít nhất 1 bài, trả lời "Dễ chịu hơn" (hoặc bỏ qua). Thấy nút "Chia sẻ buổi này" dưới phần tóm tắt.
2. Bấm vào: thấy thẻ có câu điền sẵn. Bấm "Đổi câu khác" vài lần, gõ câu của mình, sửa chữ đi kèm, đổi nền và khổ, chọn một ảnh của mình.
3. Bấm "Chia sẻ": bảng chia sẻ của điện thoại hiện ảnh thẻ; dán chữ khi đăng. Hoặc "Tải ảnh" rồi mở ảnh trong thư viện.
4. Làm lại nhưng trả lời "Khó chịu hơn": không có nút chia sẻ.
5. Vào Hành trình → "Tuần này" → "Chia sẻ nhịp tuần": thẻ 7 chấm, đúng số buổi tuần này.

## 10. Lệnh kiểm
- `npm run check:quick`
- `npm run test:unit` (có `tests/share-lines.test.mjs`)
- `MCY_PLAYWRIGHT_CHANNEL=msedge npx playwright test tests/share-card.spec.ts tests/chut-slice1.spec.ts tests/guest-journal.spec.ts tests/learner-ux.spec.ts --timeout=90000`, rồi cả bộ trước khi gộp
- `npm run check:runtime`, `npm run build`, `npm run test:sites`, `npm run check:ios15` (không chạy cùng lúc với Playwright)
- iPhone iOS 15 thật và Android thật: CHƯA CHẠY trong X1 (ghi rõ trong báo cáo)

## 11. Rủi ro còn lại
- `navigator.share` kèm tệp khác nhau theo trình duyệt (Safari iOS 15 có; Chrome Android có; Firefox, nhiều trình duyệt trong app Zalo/Facebook không có): khi không có, người tập dùng "Tải ảnh". Chỉ kiểm bằng trình duyệt giả lập; máy thật CHƯA CHẠY.
- Trình duyệt nhúng trong Zalo/Facebook có thể chặn tải ảnh; khi đó chỉ còn chụp màn hình. Ghi nhận, không xử lý ở X1.
- "Buổi đầu tiên" dựa vào nhật ký trên máy (giữ 8 tuần): người quay lại sau hơn 8 tuần trên máy đã xóa dữ liệu có thể nhận câu "buổi đầu tiên". Chấp nhận được vì câu vẫn trung thực về máy này; người tập đổi câu được.
- Ảnh hướng xoay (EXIF) trên ảnh chụp điện thoại: trình duyệt hiện đại tự xoay khi vẽ; iOS 15 thật CHƯA CHẠY.

## 12. Cần duyệt
- **Q1. Phạm vi và chữ mới.** Duyệt phạm vi trên và các chữ mới chưa có trong mục 9a (★), cùng mock bước 1 trước khi viết mã:

| Chỗ | Chữ |
|---|---|
| Nút ở màn kết thúc (đã duyệt 9a) | "Chia sẻ buổi này" |
| Liên kết ở Hành trình (đã duyệt 9a) | "Chia sẻ nhịp tuần" |
| Tiêu đề bảng (đã duyệt 9a) | "Xem lại trước khi đăng" |
| ★ Nút chọn ảnh / bỏ ảnh | "Thêm ảnh của bạn" / "Bỏ ảnh" |
| ★ Công tắc nhớ ảnh | "Nhớ ảnh này trên máy này" |
| ★ Ghi chú dưới ảnh | "Ảnh chỉ dùng để vẽ thẻ trên máy, không được tải lên." |
| ★ Công tắc | "Hiện tên" · "Hiện chủ đề" |
| ★ Chọn nền / khổ | "Nền: Ngà · Xanh rừng" · "Khổ: Story · Bài đăng" |
| Nhãn ô (đã có trong mẫu) | "Câu trên thẻ" · "Chữ đi kèm" · "Đổi câu khác" · "Dùng lại chữ máy soạn" |
| Nút (đã duyệt 9a) | "Chia sẻ" · "Tải ảnh" |
| ★ Sau khi chia sẻ / tải | "Đã chép chữ đi kèm. Dán khi đăng nhé." · "Đã lưu ảnh thẻ." |
| ★ Khi máy không chia sẻ ảnh được | "Máy này chưa chia sẻ ảnh trực tiếp được. Bạn tải ảnh rồi đăng nhé." |
| ★ Khi ảnh không đọc được | "Không mở được ảnh này. Bạn thử ảnh khác nhé." |
| ★ privacy.html mục 1 (thêm một ý) | "Ảnh bạn chọn cho thẻ chia sẻ: chỉ dùng để vẽ thẻ trên máy, không gửi đi; chỉ được nhớ trên máy khi bạn bật “Nhớ ảnh này trên máy này”." |

- **Q2. App Android chia sẻ thế nào.** WebView của app Android không có chia sẻ ảnh và thường không tải được tệp. (a) **Đề xuất:** thêm plugin chính thức `@capacitor/share` + `@capacitor/filesystem` ngay trong X1 (chưa build, chưa cài; lên máy khi Owner cho cập nhật Android sau khi xong mọi lát); (b) trên app Android chỉ hiện "Chép chữ đi kèm", ẩn chia sẻ ảnh tới lát sau.
- **Q3. Nhớ ảnh.** Đề xuất mặc định **tắt** "Nhớ ảnh này trên máy này"; bật thì lưu một bản thu nhỏ trên máy, xóa bằng "Bỏ ảnh", "Xóa tất cả" ở Hành trình hoặc xóa tài khoản. Đồng ý?
- **Q4. Mặc định thẻ.** Đề xuất mặc định nền Ngà, khổ Story 9:16, "Hiện chủ đề" bật (QS2), "Hiện tên" bật khi có tên; app nhớ nền và khổ chọn gần nhất trên máy. Đồng ý?
- **Owner 29/11: "Duyệt theo đề xuất"** — Q1 (phạm vi, chữ ★), Q2 phương án a, Q3, Q4 đều theo đề xuất. Owner 29/11: "Duyệt mock, viết mã" — mock bước 1 duyệt.
- **Owner xác nhận lại 1/12: "Duyệt mock X1"** — mock và bảng chữ giữ nguyên như đã duyệt 29/11; không có thay đổi mới. Việc còn mở: Owner thử thẻ chia sẻ trên Preview; Android chỉ cập nhật khi xong mọi lát.
- Thao tác ra ngoài: không push, không build/cài Android, không Play trong X1 cho tới khi Owner yêu cầu.

## Progress
- [x] 1 Mock bảng chia sẻ trong app và bảng chữ, Owner duyệt (chữ duyệt 29/11; [mock X1](https://claude.ai/artifact/9X9A2rQe9ozsRptYXXSbPx) Owner duyệt 29/11: "Duyệt mock, viết mã")
- [x] 2 Kho câu và chọn câu + test (5e271fb)
- [x] 3 Vẽ thẻ S1/S2 (e924a73)
- [x] 4 Ảnh người tập, chia sẻ, tải, chép chữ (e924a73)
- [x] 5 Bảng chia sẻ và lối vào (e924a73)
- [x] 6 Plugin Android (theo Q2): `@capacitor/share` 8.0.3, `@capacitor/filesystem` 8.1.6, `npx cap sync android`; chưa build APK (Android cập nhật sau khi xong mọi lát X)
- [ ] 7 privacy.html, spec, QC, PLAN.md, gộp
