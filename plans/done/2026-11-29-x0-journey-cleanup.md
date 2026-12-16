<!-- plan-template v1 -->
# Kế hoạch — X0 Dọn hành trình học viên (Hôm nay, màn kết thúc buổi, Hành trình, check-in, Khám phá)

> **ĐÃ ĐÓNG (17/12/2026, gói P0-2):** Owner xác nhận 10/12 "chia sẻ hoạt động, hình hiển thị ổn (X0–X3)" (ghi ở PLAN.md cũ, bản lưu [PLAN_ARCHIVE_2026-12-17](../../docs/status/PLAN_ARCHIVE_2026-12-17.md), mục 3). Chuyển từ `plans/active/`; nội dung giữ nguyên.

Trạng thái: đã duyệt (29/11: Owner trả lời Q1 "Duyệt mock và chữ của X0", Q2–Q5 "Đồng ý"). Bảng chữ mục 12 là chữ đã duyệt; mock bước 1 và 6 câu ★ Owner duyệt 29/11 ("Duyệt, viết mã"), mã bước 2–8 xong 29/11 trên nhánh `claude/magical-grothendieck-a5a4de`, gộp vào `main` và Owner cho push, đã lên `origin/main` 29/11 (`5b022ed`); Owner duyệt 3 câu mới 29/11; chờ Owner thử trên Preview. Lập **trước khi sửa code**; đây cũng là phiếu tiếp nhận (intake) theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md). Kiểm bằng `npm run check:plan plans/active/2026-11-29-x0-journey-cleanup.md`. Khi xong, cập nhật `PLAN.md`.

## 1. Mục tiêu
Owner 29/11 ("Duyệt, lập kế hoạch X0") duyệt [phân tích chia sẻ và rà soát hành trình](../backlog/social-sharing-strategy-2026-11-29.md) (mục 9a bản 2) và yêu cầu lập kế hoạch lát X0. X0 bịt các chỗ rò của hành trình trước khi mời thêm người vào (X1 thẻ chia sẻ, X2 link mở thẳng). Người tập cần: (a) mở Hôm nay biết ngay bấm gì; (b) tập xong thấy mình vừa làm được gì và đi đâu tiếp; (c) mở Hành trình thấy tuần của mình chứ không phải hàng ô "Chưa ghi". Giải quyết U2, U3, U4, U5 (trừ chia sẻ), U8, U9, U15 của mục 10 và quyết định QS7 (ghi "đã xem x bài" trên máy kể cả khi bỏ qua phản hồi). Chỉ dùng dữ liệu đã có hoặc ghi mới **trên máy**; không backend, không tài khoản, không chia sẻ.

## 2. Tiêu chí xong
- **Hôm nay (U2, U3, U4):** màn đầu chỉ có một lối chính là thẻ Chút. Khối "3 bài ngắn nhất" bỏ khỏi Hôm nay (Khám phá vẫn còn). Ảnh và "Bạn sẽ đi qua" chỉ hiện khi chưa có buổi nào. Khi đã có ít nhất một buổi trên máy: lời chào người quay lại, dòng "Lần trước: {vùng} · {ngày}" và khối "Tuần này". Check-in là một lối phụ (link). Đường 3 chạm (Chào → chip vùng → Phát) giữ nguyên.
- **Màn kết thúc buổi Chút (U5, QS7):** trước và sau khi trả lời đều thấy tóm tắt trung thực: "Đã xem x/y bài · khoảng n phút" và "Tuần này: k buổi". Sau khi trả lời (kể cả Bỏ qua) có gợi ý lần sau (một chip vùng, không hứa hiệu quả), nút chính "Xong, về Hôm nay" và link "Xem Hành trình". Chọn "Khó chịu hơn" thì gợi ý đổi thành câu nghỉ ngơi trung tính, không gợi ý tập thêm. Buổi được ghi vào nhật ký trên máy dù người tập bỏ qua câu hỏi.
- **Hành trình (U9, U10 một phần):** đầu trang là thẻ "Tuần này": số buổi, tổng phút khoảng, vùng hay tập, 7 chấm thứ Hai → Chủ nhật (ngày có buổi tô đầy, ngày trống viền nhạt, không đỏ, không chuỗi ngày). Băng ngày cuộn sẵn tới hôm nay. Mục "So sánh" và "Theo từng vùng" gập lại mặc định. Không đổi cách xóa/sửa bản ghi.
- **Check-in (U8):** chân màn một nút chính "Tìm bài phù hợp" và một nút phụ "Chỉ ghi lại" (lưu như "Chỉ ghi lại cảm nhận hôm nay" hiện có). "Lưu bằng tài khoản" rời chân màn; lời mời tài khoản chỉ hiện sau khi đã lưu. "Bỏ qua ghi nhận cơ thể" giữ lại dạng link.
- **Khám phá (U15):** hai câu phòng thủ, kỹ thuật được rút gọn theo chữ Owner duyệt.
- Mọi chữ mới đúng nguyên văn bảng chữ Owner đã duyệt (mục 12); không phần trăm, không "tiến bộ", không chuỗi ngày, không lời trị liệu.
- `npm run check:quick`, `npm test`, `npm run check:ios15` và các spec Playwright liên quan PASS.

## 3. Phạm vi sửa
- **Mới:** `src/chut/practiceLog.ts` (nhật ký buổi trên máy) và `tests/practice-log.test.mjs` (thêm vào danh sách `unit` của `scripts/run-suite.mjs`).
- **Learner app:** `src/screens/chut/ChutEndScreen.tsx`, `src/screens/chut/styles/chut.css`, `src/screens/chut/ChutCard.tsx` (chỉ nếu cần đọc vùng gợi ý), `src/screens/home/HomeScreen.tsx`, `src/screens/home/styles/*`, `src/JourneyScreen.tsx`, `src/screens/journey/styles/*`, `src/i18n/journey.ts`, `src/screens/checkin/CheckinFooter.tsx`, `src/screens/checkin/CheckinScreen.tsx`, `src/i18n/checkin.ts`, `src/courses/DiscoverScreen.tsx`.
- **Tests:** `tests/chut-slice1.spec.ts`, `tests/discover-finder.spec.ts`, `tests/guest-fast-path.spec.ts`, `tests/learner-ux.spec.ts`, các spec Hành trình và check-in đang bấm theo nhãn cũ; cập nhật theo ý định mới, không bỏ assert.
- Mức rủi ro cao nhất: **R1→R2** theo [review matrix](../../.claude/skills/mcy-change-review/references/review-matrix.md). Phần giao diện là R1. Nhật ký buổi là một khóa lưu mới trên máy (`localStorage`), có vùng tập (gần dữ liệu cơ thể) nên tính R2 cho phần đó: phải theo cùng quy tắc của nhật ký khách (D0/D1, bước 2 kế hoạch 24/11).
- Hiện trạng: commit `5fa85ac` (main), không có tệp đang dở của người khác trong vùng Learner app. Hành vi phải giữ: đường 3 chạm; câu hỏi sau buổi 5 lựa chọn và "Bỏ qua không bị tính là tốt hơn hay kém hơn"; tấm mời tài khoản sau buổi 2 / chờ 3 buổi / tối đa 3 lần; khóa `mcy.chut.v1` và nhật ký khách `mcy.guest.journal.v1` đọc ghi như cũ; người đăng nhập vẫn đi màn đồng bộ sau khi trả lời.

## 4. Cố ý không đụng
- Chia sẻ (S1, S2, "Rủ bạn"): lát X1, kế hoạch riêng. X0 chừa chỗ nút nhưng không vẽ nút.
- U6 (một mẫu phản hồi chung), U7/U16 (lưu phản hồi lên tài khoản, R3 = X3), U11/U12 (Cá nhân, bước 4 kế hoạch 24/11), U13 (nhắc tập), U14 (link, X2).
- Runtime bảo vệ (`src/mobile/`, `src/styles.css`, `src/App.tsx`, …): không cần đụng; `Carousel` dùng như hiện có.
- Nội dung đã duyệt (`content/`), chữ đã chốt ngoài các câu liệt kê ở mục 12.
- Backend, migration, Edge, Play, phát hành: không có trong lát này.

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| Hôm nay (`HomeScreen`) | Bỏ `HomeQuickPicks`; ảnh, "Bạn sẽ đi qua" chỉ cho người mới; thêm "Lần trước" và "Tuần này" đọc nhật ký buổi | Khách và người đăng nhập; spec bấm "Bắt đầu check-in"/"Ghi nhận hôm nay" và tiêu đề "Một chút thời gian cho chính mình." | Kế hoạch 15/11 mục 5 liệt kê nhãn spec dùng; giữ nhãn hoặc sửa spec theo ý định |
| Đường 3 chạm | Không còn lối qua 3 bài ngắn; lối Chút giữ | `guest-fast-path.spec.ts`, `discover-finder.spec.ts` (đọc `home-quick-picks`) | Sửa spec đi qua chip vùng Chút; `shortestLessons` vẫn dùng ở Khám phá nếu có, nếu không thì giữ hàm và test đơn vị |
| Màn kết thúc Chút | Tóm tắt, tuần, gợi ý, link Hành trình; ghi nhật ký một lần mỗi buổi | `chut-slice1.spec.ts`; `claimChutSessionCount` đếm một lần | Ghi nhật ký trong cùng nhánh `claimChutSessionCount` để không ghi đôi khi quay lại màn |
| Hành trình (`JourneyScreen`) | Thẻ "Tuần này" đầu trang; cuộn băng ngày tới hôm nay; gập so sánh và theo vùng | Xóa/sửa bản ghi, chọn ngày, so sánh (`learner-ux`, spec journey) | Giữ mọi điều khiển, chỉ đổi thứ tự và trạng thái gập mặc định |
| Check-in chân màn | 2 nút; mời tài khoản sau khi lưu | Khách lưu trên máy (bước 2, 25/11); người đăng nhập với AI tắt | Nhãn `checkin.guest.find` đổi chữ: cập nhật spec bấm theo tên |
| Khám phá | Hai câu chữ | `discover-finder.spec.ts` nếu kiểm chữ | grep tests trước khi đổi |
| Lưu trữ trên máy | Khóa mới `mcy.practice.log.v1`, tối đa 60 buổi hoặc 8 tuần | Xóa dữ liệu trên máy, xóa tài khoản, đăng xuất | Bước 2 xác định nơi xóa nhật ký khách và làm cùng cách cho khóa mới |
| Ngôn ngữ | Chữ mới tiếng Việt; bản tiếng Anh nội bộ dịch theo | Production chỉ tiếng Việt | `i18n` có khóa en cho mọi khóa mới |
| Trợ năng | Chấm tuần có nhãn đọc ("Thứ Hai: có buổi"); gập/mở dùng `button` + `aria-expanded` | TalkBack | Kiểm bằng spec trợ năng hiện có; TalkBack thật CHƯA CHẠY |
| iOS 15 (INC-001) | CSS mới không dùng `:has()`, `@container`, `color-mix`, nesting; JS không `.at()`, `findLast`, `structuredClone` | iPhone iOS 15 | `npm run check:ios15` |

## 6. Bảo mật
- Không bí mật, không thư viện mới, không gọi mạng mới.
- Nhật ký buổi chỉ ở `localStorage` của máy: ngày (theo giờ máy), mã vùng Chút, số bài đã xem / tổng, số giây. Không định danh, không câu trả lời cảm nhận (câu trả lời vẫn đi đường cũ: nhật ký khách hoặc lịch sử có đồng ý).
- Người đã đăng nhập mà chưa đồng ý lưu phản hồi: nhật ký không ghi mã vùng, chỉ ngày và số phút (chờ Owner xác nhận, mục 12 Q2).
- Đọc khóa lưu hỏng hoặc phiên bản khác thì bỏ qua, không lỗi; bộ nhớ bị chặn thì chỉ giữ trong lần mở app.

## 7. Hoàn tác
- Mỗi phần một commit (nhật ký, màn kết thúc, Hôm nay, Hành trình, check-in, Khám phá) để `git revert` từng phần.
- Khóa `mcy.practice.log.v1` là khóa riêng: bỏ tính năng thì app cũ chỉ phớt lờ khóa này, không hỏng dữ liệu cũ.
- Chưa có công tắc bật/tắt từ xa; quay lại bằng revert và phát hành lại.

## 8. Các bước
| Bước | Nội dung | Ai làm (agent/mca) | Cỡ |
|---|---|---|---|
| 1 | Mock X0 trên Artifact (Hôm nay người mới/người quay lại, màn kết thúc trước/sau trả lời và nhánh "Khó chịu hơn", Hành trình "Tuần này", check-in 2 nút) kèm bảng chữ; Owner duyệt | agent (Claude) | M |
| 2 | `practiceLog.ts` + test đơn vị (đọc/ghi, giới hạn, tuần thứ Hai → Chủ nhật theo giờ máy, khóa hỏng, bộ nhớ chặn); tìm và nối chỗ xóa dữ liệu trên máy | agent | M |
| 3 | Màn kết thúc Chút: ghi nhật ký, tóm tắt, tuần, gợi ý, link Hành trình | agent | M |
| 4 | Hôm nay: bỏ 3 bài ngắn, người mới / người quay lại, "Lần trước", "Tuần này" | agent | M |
| 5 | Hành trình: thẻ "Tuần này", cuộn tới hôm nay, gập so sánh và theo vùng | agent | L |
| 6 | Check-in 2 nút, mời tài khoản sau khi lưu; chữ Khám phá | agent | S |
| 7 | Sửa spec theo ý định, chạy cổng, chụp ảnh 375 px gửi Owner so với mock | agent | M |
| 8 | QC độc lập trên diff đã đóng băng (agent con không sửa mã), cập nhật `PLAN.md`, commit, gộp `--no-ff` vào `main` ở máy | agent | S |

## 9. Cách thử
1. Mở app ở chế độ khách lần đầu: Hôm nay chỉ có thẻ Chút, ảnh và "Bạn sẽ đi qua"; không còn "3 bài ngắn nhất".
2. Chọn một vùng, xem hết chuỗi (hoặc bấm Dừng giữa chừng). Màn kết thúc ghi "Đã xem x/y bài · khoảng n phút" và "Tuần này: 1 buổi".
3. Bấm "Bỏ qua": vẫn thấy gợi ý lần sau, "Xong, về Hôm nay" và "Xem Hành trình". Làm lại một buổi và chọn "Khó chịu hơn": gợi ý đổi thành câu nghỉ ngơi.
4. Về Hôm nay: thấy lời chào người quay lại, "Lần trước: {vùng}" và "Tuần này: 2 buổi"; ảnh và "Bạn sẽ đi qua" không còn.
5. Mở Hành trình: đầu trang là "Tuần này" với chấm của hôm nay; ô hôm nay nằm trong khung nhìn; "So sánh" và "Theo từng vùng" đang gập.
6. Mở check-in: chân màn chỉ còn "Tìm bài phù hợp" và "Chỉ ghi lại"; bấm "Chỉ ghi lại" thì lưu rồi mới thấy lời mời tạo tài khoản.
7. Mở Khám phá: hai câu mới, ngắn.

## 10. Lệnh kiểm
- `npm run check:quick` sau mỗi lần sửa.
- `npm test` (gồm `tests/practice-log.test.mjs` mới).
- `npm run check:ios15`.
- `npx playwright test tests/chut-slice1.spec.ts tests/guest-fast-path.spec.ts tests/discover-finder.spec.ts tests/learner-ux.spec.ts tests/checkin-overall-status.spec.ts` và spec Hành trình liên quan (`MCY_PLAYWRIGHT_CHANNEL=msedge`, `--timeout=90000`), rồi `npm run test:runtime` toàn bộ trước khi gộp.
- iPhone iOS 15 thật và TalkBack: CHƯA CHẠY trừ khi Owner thử.

## 11. Rủi ro còn lại
- Tuần tính theo giờ máy: người đổi múi giờ hoặc chỉnh đồng hồ có thể thấy số buổi lệch một ngày. Chấp nhận cho bản trên máy; X3 sẽ tính lại khi có dữ liệu tài khoản.
- Nhật ký chỉ ở trên máy: xóa dữ liệu trình duyệt hoặc đổi máy là mất "Tuần này" (U16; X3 xử lý).
- Bài trong khóa học (ngoài Chút) chỉ được đếm khi người tập bấm "Tôi đã thực hành"; xem mà không bấm thì không đếm (app không biết chắc họ đã tập).
- `privacy.html` chưa nói về lưu trên máy (⛔ từ bước 2 kế hoạch 24/11); khóa mới làm việc này rõ hơn, cần Owner sửa trang trước khi phát hành rộng.
- Đổi nhãn nút làm vỡ spec bấm theo tên; sửa theo ý định, có thể lộ thêm spec chập chờn khi máy tải nặng (chạy lại riêng như các lát trước).

## 12. Cần duyệt
- **Q1. Mock và bảng chữ X0 (bước 1):** Owner duyệt trên Artifact trước khi viết mã. Chữ dự kiến (sửa trên mock):

  | Chỗ | Chữ đề xuất |
  |---|---|
  | Hôm nay, người quay lại (eyebrow / tiêu đề) | "MỘT LẦN QUAY LẠI, KHÔNG CẦN VỘI" (giữ) / "Hôm nay bạn muốn bắt đầu thế nào?" (giữ) |
  | Hôm nay, lần trước | "Lần trước: {vùng} · {thứ, ngày}" |
  | Khối tuần (Hôm nay, kết thúc, Hành trình) | "Tuần này: {k} buổi · khoảng {n} phút" ; khi 0 buổi: "Tuần này chưa có buổi nào. Một chút là đủ." |
  | Màn kết thúc, tóm tắt | "Đã xem {x}/{y} bài · khoảng {n} phút" |
  | Màn kết thúc, gợi ý lần sau | "Lần sau, thử {vùng khác}?" (chip mở chuỗi đó) |
  | Màn kết thúc, sau "Khó chịu hơn" | "Nghỉ ngơi cũng là một lựa chọn tốt. Nếu khó chịu kéo dài, hãy hỏi ý kiến người có chuyên môn." |
  | Màn kết thúc, link | "Xem Hành trình" |
  | Check-in, nút chính / phụ | "Tìm bài phù hợp" / "Chỉ ghi lại" |
  | Check-in, mời sau khi lưu | "Đã lưu trên máy này. Tạo tài khoản để giữ khi đổi điện thoại?" |
  | Khám phá, câu dẫn | "Chọn vùng và độ dài bạn muốn." |
  | Khám phá, gợi ý cuộn | "Cuộn xuống để xem thêm" |
- **Owner 29/11: Q1 duyệt chữ; Q2, Q3, Q4, Q5 đồng ý theo đề xuất.**
- **Q2. Nhật ký buổi trên máy (QS7):** ghi mỗi buổi Chút có ít nhất 1 bài đã xem (ngày, vùng, x/y bài, số giây), giữ tối đa 60 buổi trong 8 tuần, cho cả khách và người đăng nhập; người đăng nhập chưa đồng ý lưu phản hồi thì không ghi vùng. Đề xuất: đồng ý.
- **Q3. Tuần bắt đầu thứ Hai** và 7 chấm không đánh dấu ngày trống. Đề xuất: đồng ý.
- **Q4. Bỏ hẳn "3 bài ngắn nhất" khỏi Hôm nay** (không đổi thành "Có 2 phút? / 5 phút?" vì chip vùng Chút đã làm việc đó). Đề xuất: bỏ hẳn.
- **Q5. Bài trong khóa học** có "Tôi đã thực hành" thì cũng đếm vào "Tuần này" (dùng bản ghi "Sau tập" sẵn có). Đề xuất: đồng ý.
- Không có thao tác ra ngoài trong lát này. Push lên `origin/main`, cài máy thử, Play: mỗi việc cần Owner yêu cầu riêng sau khi xong.

## Quyết định sau khi viết mã
- Owner 29/11: nhật ký buổi trên máy (`mcy.practice.log.v1`) giữ lại khi đăng xuất; xoá khi xoá tài khoản hoặc bấm "Xóa tất cả" ở Hành trình. Người khác đăng nhập trên cùng máy vẫn thấy "Tuần này" và "Lần trước" của máy; privacy.html cần nói điều này (đã thêm ở privacy.html bản 0.3, 29/11).
- Owner 29/11 ("Duyệt 3 câu mới") duyệt 3 câu thêm khi viết mã: ghi chú ở Hành trình "Số buổi trong “Tuần này” chỉ lưu trên máy này.", dòng trạng thái "Đang lưu check-in…", và bản tiếng Anh của các câu X0.

## Progress
- [x] 1 Mock và bảng chữ, Owner duyệt (chữ duyệt 29/11; [mock X0](https://claude.ai/artifact/4XUWPedSthQiCziJBtfNGq) và 6 câu ★ Owner duyệt 29/11: "Duyệt, viết mã")
- [x] 2 Nhật ký buổi trên máy + test (`cd60a46`)
- [x] 3 Màn kết thúc Chút (`a42364f`)
- [x] 4 Hôm nay (`5f7ebe3`)
- [x] 5 Hành trình (`0309e9b`)
- [x] 6 Check-in, Khám phá (`6597d80`, `ba889e2`)
- [x] 7 Spec, cổng: check:quick, npm test, check:ios15 PASS; Playwright toàn bộ 271/271 PASS; chạy lại các spec bị ảnh hưởng sau sửa QC
- [x] 8 QC độc lập (2 lỗi quan trọng đã sửa: lưu check-in 2 lần khi có 2 màn check-in chồng nhau; nhật ký buổi không xoá khi xoá tài khoản), PLAN.md, gộp vào `main` ở máy
