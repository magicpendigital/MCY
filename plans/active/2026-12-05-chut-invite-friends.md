<!-- plan-template v1 -->
# Kế hoạch — CL2: thêm lời rủ bạn tập cùng (không ép, không thưởng)

Trạng thái: chờ duyệt (lập 3/12, mock CL2 trên canvas chờ Owner nhìn). Lập **trước khi sửa code**; đây cũng là phiếu tiếp nhận (intake) theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md). Kiểm bằng `npm run check:plan plans/active/2026-12-05-chut-invite-friends.md`. Khi xong, cập nhật `PLAN.md`.

## 1. Mục tiêu
Owner 3/12: "tôi thấy nếu có bạn đi tập cùng thì tỷ lệ người học sẽ theo lâu dài hơn nên nếu có thể thì nên tạo thêm 1 số CTA kêu gọi người học rủ bạn bè học cùng." Kế hoạch này thêm **một số ít** chỗ rủ bạn tập cùng, dùng lại đúng link X2 (`/tap/<chủ đề>?k=…&m=…`, mở thẳng một chuỗi Chút trên web, không cần tài khoản, không cài app). Người học tự bấm mới chia sẻ; app không đọc danh bạ, không gửi thay, không đưa dữ liệu cá nhân hay sức khoẻ vào link hay thẻ; không thưởng, không chuỗi ngày, không trách. Người được rủ mở link là thấy lời chào đã duyệt và chuỗi bài, bấm "Phát bài học" là tập (1 chạm sau khi mở link).

**Chỗ rủ bạn đang có (giữ nguyên):** (a) màn kết thúc buổi Chút, nút "Rủ bạn tập cùng" sau câu trả lời tốt (CL1 mở rộng cho buổi dừng sớm khi trả lời "Dễ chịu hơn" hoặc "Như cũ"); (b) liên kết nhỏ "Rủ bạn tập cùng" trên màn chuỗi Chút; (c) công tắc "Kèm link rủ bạn tập" trong bảng chia sẻ buổi (thẻ S1); (d) "Chia sẻ nhịp tuần" ở Hành trình (thẻ S2, hiện **chưa** có link).

**Đề xuất thêm (4 chỗ, xếp theo thứ tự làm):**

| Mã | Chỗ | Vì sao giữ |
|---|---|---|
| N1 | **Thẻ nhẹ trên Hôm nay**, tối đa 1 lần mỗi tuần, ẩn được, nằm **dưới** thẻ Chút và khối nhịp tuần | Hôm nay là nơi người học quay lại nhiều nhất; lời rủ đến lúc họ không vội (không chen vào giữa buổi tập). Chỉ hiện khi tuần này đã có ít nhất 1 buổi và câu trả lời gần nhất không phải "Khó chịu hơn", nên không rủ người đang khó chịu và không rủ người chưa từng tập. |
| N2 | **"Chia sẻ nhịp tuần" kèm link** (gộp ý "khoảnh khắc tập cùng bạn" ở Hành trình) | Thẻ nhịp tuần đã là chỗ người học tự hào chia sẻ; thêm công tắc "Kèm link rủ bạn tập" (chữ đã duyệt ở X2) biến một lần khoe thành một lời mời, không thêm nút mới, không cần biết bạn là ai. |
| N3 | **Đầu chương trình 7 ngày**: "Rủ bạn cùng bắt đầu" | Lúc cam kết bắt đầu là lúc có bạn đồng hành giúp nhiều nhất (đúng ý Owner). Chương trình 7 ngày thuộc bản 1.0 nhưng **chưa có màn hình trong `src`** (chỉ có chữ `journey.days7`), nên N3 được vẽ và đặc tả ở đây, làm **cùng thay đổi** dựng màn chương trình. |
| N4 | **Trang lớp nhóm trực tuyến**: "Rủ bạn xem lớp này" | Lớp có giảng viên là nơi "tập cùng" tự nhiên nhất. Chỉ chia sẻ thông tin lớp; ghi danh vẫn do Owner cấp, link không cho vào lớp. **Để sau**: trang lớp nhóm mới có bản vẽ (bảng "LC0 · Học viên: trang lớp trực tuyến", chỉ web) và backend LC0, chưa có code; màn "Lớp của tôi" chỉ hiện nhận xét. Người bạn mở link thấy trang lớp và tự bấm "Đăng ký quan tâm" nếu muốn. |

**Bỏ, kèm lý do:**
- *Ngày 3 của chương trình xong*: màn kết thúc buổi ngày 3 đã có nút "Rủ bạn tập cùng" (chỗ a); thêm lời nhắc riêng cho "mốc ngày 3" là cảm giác chuỗi ngày và thành tích, trái quy tắc không gây áp lực.
- *Khoảnh khắc "tập cùng bạn" riêng ở Hành trình*: muốn đúng nghĩa thì phải biết bạn là ai hoặc so số buổi giữa hai người (dữ liệu người khác, chuỗi ngày). Đã gộp vào N2.
- *Luồng mời tạo tài khoản*: đó là lúc người học đọc đồng ý và quyết đồng bộ; chen lời rủ bạn vào lúc ấy là áp lực xã hội ngay khoảnh khắc đồng ý, và trộn hai việc khác nhau.
- *"Sau mọi câu trả lời tốt" ở bài video Khám phá*: link X2 chỉ mở chuỗi Chút; chưa có đích link cho bài video, làm thêm là việc khác (X5 hoặc sau). Câu trả lời tốt ở buổi Chút đã có nút (chỗ a).

## 2. Tiêu chí xong
- N1: Hôm nay hiện thẻ "Rủ một người bạn tập một chút?" tối đa 1 lần mỗi tuần (thứ Hai đến Chủ nhật theo giờ máy), chỉ khi tuần này có ≥ 1 buổi và câu trả lời gần nhất không phải "Khó chịu hơn"; "Để tuần sau" ẩn tới tuần sau; nút đóng "Không hiện thẻ này nữa" ẩn hẳn trên máy này; không hiện khi đang có thông báo dừng ở 0 bài hoặc bảng đề nghị đồng bộ; không bao giờ đẩy thẻ Chút xuống khỏi màn đầu.
- N1: bấm "Rủ bạn tập cùng" mở bảng chia sẻ của máy với lời mời đã duyệt và link chủ đề buổi gần nhất (không có thì Toàn thân); không có bảng chia sẻ thì chép và báo "Đã chép link rủ bạn."; chép cũng không được thì hiện link để chọn tay (như X2).
- N2: bảng "Chia sẻ nhịp tuần" có công tắc "Kèm link rủ bạn tập" (mặc định bật như S1) khi người học cho phép hiện vùng tập; link dẫn tới chủ đề tập nhiều nhất trong tuần, hoà thì Toàn thân; tắt công tắc thì thẻ và chữ không có link.
- N3, N4: có đặc tả và mock; **không** làm code trong đợt này (N3 đi cùng màn chương trình, N4 chờ trang lớp công khai và Owner quyết).
- Link, thẻ và lời mời không có tên, email, câu trả lời, vùng đau hay số buổi của người gửi; người bạn mở link thấy đúng màn X2 hiện nay.
- Nhớ tần suất và lựa chọn ẩn chỉ nằm trên máy (`localStorage` khoá `mcy.invite.prompt.v1`); không gửi lên đâu.
- Công tắc `INVITE_MORE_ENABLED = false` làm N1 và N2 biến mất, chỗ (a)–(d) chạy như cũ; `INVITE_LINKS_ENABLED = false` vẫn tắt mọi link như hôm nay.
- `npm run check:quick`, `npm run test:unit`, `npm run check:ios15` và spec Playwright mới chạy xanh.

## 3. Phạm vi sửa
- Vùng **Learner app** (`src/share/`, Hôm nay, Hành trình) theo bản đồ vùng của AGENTS.md:
  - mới `src/share/invitePrompt.ts` (luật hiện thẻ, đọc/ghi `mcy.invite.prompt.v1`, công tắc `INVITE_MORE_ENABLED`);
  - mới `src/share/InviteWeekCard.tsx` + CSS trong `src/share/styles/` (dùng lại lớp nút có sẵn, không màu mới);
  - `src/screens/home/HomeScreen.tsx`: gắn thẻ N1 dưới `ChutCard` và `WeekBlock`;
  - `src/share/ShareSheet.tsx` và `src/JourneyScreen.tsx` (tệp nóng: một người viết một lúc, xem `PLAN.md`): cho S2 nhận `inviteUrl` và hiện công tắc đã có;
  - `src/share/InviteButton.tsx`: tách phần chia sẻ để thẻ N1 dùng lại, không đổi hành vi nút đang chạy;
  - test: `tests/invite-prompt.test.mjs` (thêm vào danh sách `unit` trong `scripts/run-suite.mjs`), `tests/invite-more.spec.ts`.
- Mức rủi ro cao nhất: R2 theo [review matrix](../../.claude/skills/mcy-change-review/references/review-matrix.md), vì đổi giao diện người học và thêm lưu trên máy, không đổi backend, không đổi đồng ý, không dữ liệu mới rời máy. Nếu Owner chọn loại link mới để đếm riêng từng chỗ (Q3 phương án b) thì bước đó là R3 (migration + Edge, skill `mcy-supabase-rollout`) và tách thành kế hoạch con.
- Thiết kế (cổng [mcy-design-gate](../../.claude/skills/mcy-design-gate/SKILL.md)): chưa có, vẽ trước: bảng `CL2-Ru-ban-tap-cung` và `CL2-Danh-gia` trên trang "chut" của canvas (vẽ 3/12, chờ Owner nhìn; chưa duyệt). Không code trước khi Owner duyệt.
- Hiện trạng: commit `c1b04fb`, tệp đang dở của người khác: có (`plans/done/2026-12-04-chut-l1-upgrade.md` đang sửa; `plans/active/2026-12-05-editors-choice.md`, `-lc1-reminders.md`, `-lc2-teacher-created-classes.md`, `-lc3-teacher-deletion-request.md`, `tmp/` chưa commit; không đụng); hành vi đang chạy phải giữ: nút X2 ở màn kết thúc buổi và màn chuỗi, công tắc link ở thẻ S1, lời chào người được rủ, đếm lượt mở X2b (`invite-open`, cờ `mcy.invite.opened.v1`), luật CL1 về chia sẻ khi dừng sớm.

## 4. Cố ý không đụng
- `src/screens/chut/ChutEndScreen.tsx` và `ChutSequenceScreen.tsx`: chỗ (a), (b) giữ nguyên; luật dừng sớm thuộc kế hoạch CL1 (`plans/done/2026-12-04-chut-l1-upgrade.md`), CL2 chờ CL1 gộp xong nếu phải chạm cùng tệp.
- `src/share/inviteLink.ts` dạng link và `InviteKind` (`"s1" | "s4"`), Edge `invite-open`, bảng `private.invite_opens`, migration `20261130030511`: không đổi (Q3 mặc định dùng lại loại có sẵn).
- Màn chương trình 7 ngày (chưa có) và trang lớp công khai (chưa có): N3, N4 chỉ đặc tả.
- App Android mở link (App Links): vẫn để X5; link mở trình duyệt.
- Đo lường có đồng ý (giai đoạn B, chưa có trong `src`): không dựng ở đây.
- Runtime bảo vệ (`src/App.tsx`, `src/main.tsx`, `src/styles.css`, `src/mobile/`, …): không đụng.
- Chữ đã chốt ("Rủ bạn tập cùng", lời mời, lời chào, "Đã chép link rủ bạn.", "Kèm link rủ bạn tập", "Chia sẻ nhịp tuần"): dùng nguyên văn, không sửa.

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| Hôm nay (`HomeScreen.tsx`) | thêm thẻ N1 ở cuối, có điều kiện | mọi người học; thẻ Chút và đường ≤ 3 chạm của khách phải giữ nguyên vị trí | spec mới đo vị trí thẻ Chút không đổi; khách lần đầu chưa có buổi nên không thấy N1 |
| Hành trình → "Chia sẻ nhịp tuần" (`JourneyScreen.tsx`, `ShareSheet.tsx`) | S2 nhận link; hiện công tắc đã có | người chia sẻ nhịp tuần; khi tắt vùng tập (`areasAllowed` sai) không link, như S1 | `tests/share-card.spec.ts` chạy lại; thêm ca S2 có/không link |
| `InviteButton.tsx` / `shareActions.ts` | tách hàm chia sẻ dùng chung | nút X2 đang chạy | `tests/invite-link.spec.ts`, `tests/invite-link.test.mjs` chạy lại không sửa |
| Link X2 + Edge `invite-open` | không đổi; N1 dùng loại `s4`, N2 dùng `s1` | người được rủ; đếm lượt mở | không đổi code backend; Q3 nếu Owner muốn tách loại |
| Lưu trên máy `mcy.invite.prompt.v1` | khoá mới: tuần đã hiện, ẩn tới tuần, ẩn hẳn | chỉ máy này | không đồng bộ, không gửi; xoá khoá = như mới cài |
| Trợ năng | thẻ là `section` có tiêu đề; nút thật ≥ 44 px; nút đóng có nhãn; thông báo `role="status"`; sau khi ẩn, tiêu điểm về khối kế tiếp | người dùng TalkBack/VoiceOver | spec kiểm nhãn; TalkBack thật CHƯA CHẠY |
| iOS 15 (INC-001) | không API mới; `navigator.share`/chép dùng `shareActions` có sẵn | iPhone cũ | `npm run check:ios15`; iPhone thật CHƯA CHẠY |
| Đồng ý / quyền riêng tư | không dữ liệu mới rời máy; câu đếm lượt mở đã có trong privacy | mọi người | không cần đổi `public/privacy.html` nếu Q3 = a và Q4 = chờ |

Xét: giao diện/điều hướng/ngôn ngữ/trợ năng, lưu trữ/dữ liệu/API/schema, danh tính/vai trò/đồng ý, nội dung/media/AI, web/native/runtime bảo vệ, build/cấu hình, iOS 15 (INC-001), quy trình.

## 6. Bảo mật
- Không bí mật mới; không thư viện mới.
- Link chỉ có chủ đề, loại (`s1`/`s4`) và mã ngẫu nhiên 8 ký tự sinh mỗi lần bấm (không lưu); không tên, email, id người dùng, câu trả lời, vùng đau, số buổi.
- Không đọc danh bạ, không xin quyền mới, không gửi thay người học; chỉ mở bảng chia sẻ của hệ điều hành hoặc chép.
- Khoá `mcy.invite.prompt.v1` chỉ chứa ngày tuần (thứ Hai) và cờ ẩn; đọc hỏng thì coi như trống (không ném lỗi, không hiện thẻ lặp).
- Đo lường: lượt mở link vẫn qua X2b như hôm nay. Đếm lượt bấm chia sẻ và "buổi đầu của người bạn" **chỉ** qua đo ẩn danh có đồng ý của giai đoạn B, chưa có, nên đợt này **không đếm thêm gì** (Q4). Không bao giờ ghi ai rủ ai.
- Không thưởng giới thiệu (Q1 mặc định không).

## 7. Hoàn tác
- `INVITE_MORE_ENABLED = false` trong `src/share/invitePrompt.ts`: tắt N1 và N2, chỗ (a)–(d) như cũ. Cần build và đẩy lại web/app (không có công tắc từ xa).
- `INVITE_LINKS_ENABLED = false` (có sẵn): tắt mọi link rủ bạn.
- Quay về bản trước: `git revert` commit gộp CL2; khoá máy `mcy.invite.prompt.v1` để lại không hại gì (không ai đọc).
- Giới hạn: lời mời đã gửi đi vẫn mở được chuỗi bài (link X2 vẫn sống) — đúng ý, vì link chỉ mở bài công khai.

## 8. Các bước
| Bước | Nội dung | Ai làm (agent/mca) | Cỡ |
|---|---|---|---|
| 0 | Owner nhìn mock CL2 trên canvas, trả lời Q1–Q7 | Owner | S |
| 1 | `invitePrompt.ts`: luật hiện N1 (tuần, ≥ 1 buổi, câu gần nhất không xấu, không hiện cùng thông báo khác), đọc/ghi khoá máy, công tắc; `tests/invite-prompt.test.mjs` + thêm vào `unit` | agent | S |
| 2 | Tách hàm chia sẻ khỏi `InviteButton.tsx` (hành vi giữ nguyên); chạy lại test X2 | agent | S |
| 3 | `InviteWeekCard.tsx` + CSS; gắn vào `HomeScreen.tsx` | agent | M |
| 4 | S2 nhận `inviteUrl` (chủ đề nhiều nhất tuần, hoà = Toàn thân) trong `JourneyScreen.tsx` + `ShareSheet.tsx` (tệp nóng: hỏi `PLAN.md` ai đang viết) | agent | S |
| 5 | `tests/invite-more.spec.ts`: hiện/ẩn/giới hạn tuần/sau "Khó chịu hơn"/khách lần đầu/không chia sẻ được/S2 có-không link; chạy `share-card`, `invite-link` | agent | M |
| 6 | Cổng R2: `check:quick`, `test:unit`, `check:ios15`, `test:runtime` (các spec liên quan); gộp `--no-ff` vào `main` local; push chỉ khi Owner bảo | agent | S |
| 7 | (đi cùng màn chương trình 7 ngày) N3 "Rủ bạn cùng bắt đầu" theo đặc tả + spec | agent của kế hoạch chương trình | S |
| 8 | (để sau) N4 trên trang lớp công khai, khi có trang và Owner duyệt | agent | M |
| 9 | (chỉ khi Q3 = b) migration thêm loại `h1`/`p1`/`c1` + Edge, kế hoạch R3 riêng, áp staging khi Owner bảo | agent + Owner | M |

## 9. Cách thử
1. Mở web Preview, tập một buổi Chút đến hết, trả lời "Dễ chịu hơn", về Hôm nay: dưới thẻ Chút có thẻ "Rủ một người bạn tập một chút?".
2. Bấm "Rủ bạn tập cùng": điện thoại mở bảng chia sẻ với lời mời và link; máy tính thì báo "Đã chép link rủ bạn.". Dán link vào trình duyệt khác: thấy lời chào và chuỗi, bấm "Phát bài học" là tập.
3. Bấm "Để tuần sau": thẻ biến mất, tải lại trang không thấy nữa trong tuần này.
4. Trên máy khác (hoặc xoá dữ liệu trang), tập rồi trả lời "Khó chịu hơn": Hôm nay không có thẻ rủ bạn.
5. Hành trình → "Chia sẻ nhịp tuần": có công tắc "Kèm link rủ bạn tập"; bật thì chữ kèm link, tắt thì không.
6. Mở web lần đầu như khách: Hôm nay không có thẻ rủ bạn; thẻ Chút vẫn ở chỗ cũ.

## 10. Lệnh kiểm
- `npm run check:quick`
- `npm run test:unit` (có `tests/invite-prompt.test.mjs`, `tests/invite-link.test.mjs`, `tests/invite-open.test.mjs`)
- `npm run check:ios15`
- `npm run test:runtime -- tests/invite-more.spec.ts tests/invite-link.spec.ts tests/share-card.spec.ts` (Windows: `MCY_PLAYWRIGHT_CHANNEL=msedge`, `--timeout=90000`)
- Thiết bị thật: Android Air1 Ultra (bảng chia sẻ gốc) và iPhone iOS 15 khi có; nếu không làm thì ghi CHƯA CHẠY.

## 11. Rủi ro còn lại
- Chưa đo được CL2 có giúp người học ở lại lâu hơn không: lượt bấm chia sẻ và buổi đầu của người bạn chỉ đếm được khi có đo ẩn danh có đồng ý (giai đoạn B, chưa có). Hiện chỉ có lượt mở link (X2b), không tách theo chỗ nếu Q3 = a.
- Mock CL2 chưa được dựng hình kiểm (chưa mở trên canvas); kích thước bảng có thể lệch.
- Thẻ N1 có thể bị cảm là quảng cáo nếu xuất hiện lúc không hợp; giảm bằng điều kiện và giới hạn tuần, nhưng chưa thử với người thật.
- iPhone iOS 15 thật, TalkBack thật, bảng chia sẻ Zalo/Messenger thật: CHƯA CHẠY.
- App Android chưa mở link (X5): người bạn có app vẫn vào trình duyệt.
- N3 phụ thuộc màn chương trình 7 ngày chưa có; N4 phụ thuộc trang lớp công khai chưa có.

## 12. Cần duyệt
- Q1. Thưởng giới thiệu (ví dụ thêm ngày dùng thử khi bạn tham gia)? **Mặc định: không** — thưởng biến lời rủ thành mua bán và cần theo dõi ai rủ ai.
- Q2. Thẻ Hôm nay (N1): tối đa 1 lần mỗi tuần; chỉ khi tuần này có ≥ 1 buổi và câu trả lời gần nhất không phải "Khó chịu hơn"; "Để tuần sau" ẩn 1 tuần; nút đóng ẩn hẳn trên máy. **Mặc định: như vậy.**
- Q3. Đếm lượt mở theo từng chỗ: a) dùng lại loại `s4` (N1, N3) và `s1` (N2), không đổi backend; b) thêm loại mới (migration + Edge, R3, áp staging khi Owner bảo). **Mặc định: a.**
- Q4. Đếm lượt bấm chia sẻ và buổi đầu của người bạn: chờ đo ẩn danh có đồng ý (giai đoạn B), đợt này không đếm. **Mặc định: chờ.**
- Q5. N3 đầu chương trình 7 ngày: làm cùng màn chương trình; link mở chuỗi của ngày 1 với lời chào X2, không kéo người bạn vào chương trình. **Mặc định: như vậy.**
- Q6. N4 lớp nhóm: để sau, khi có trang giới thiệu lớp công khai; chỉ chia sẻ thông tin lớp, ghi danh vẫn do Owner cấp. **Mặc định: để sau.**
- Q7. Duyệt các chữ nháp (mới 3/12, chưa duyệt) trên bảng CL2: "Rủ một người bạn tập một chút?", "Gửi link chuỗi {Chủ đề} khoảng {n} phút. Bạn ấy mở là tập, không cần cài app.", "Để tuần sau", "Không hiện thẻ này nữa", "Đã ẩn. Nút “Rủ bạn tập cùng” vẫn có ở cuối mỗi buổi.", "Rủ bạn cùng bắt đầu", "Bạn ấy nhận link buổi ngày 1 và tập theo giờ của mình.", "Rủ bạn xem lớp này", "Bạn ấy xem giới thiệu lớp. Tham gia lớp do MCY xếp chỗ, không qua link." **Mặc định: chờ Owner sửa hoặc duyệt; chưa dùng trong code.**
- Thao tác ra ngoài: push `origin/main`, cài lên điện thoại, đưa lên Play, và (nếu Q3 = b) áp migration/Edge lên staging — mỗi việc cần Owner bảo trong việc đó.

### Owner trả lời mục 12 (5/12, chat)
"Tất cả theo phương án đề xuất": Q1 không thưởng giới thiệu; Q2 thẻ Hôm nay tối đa 1 lần/tuần như mô tả; Q3 phương án a (dùng lại loại `s4` và `s1`, không đổi backend); Q4 chờ đo ẩn danh, chưa đếm; Q5 N3 cùng màn chương trình 7 ngày; Q6 N4 lớp nhóm để sau; Q7 các chữ nháp trên bảng CL2 được Owner đồng ý như đề xuất (ghi nhận lời Owner trong chat; vẫn cần ghi chú bàn giao theo quy tắc "đã chốt" khi mã đưa chữ vào app). Đợt này làm N1, N2 (và N3 khi màn chương trình có sẵn); không làm N4.

## Progress
- [x] Kế hoạch lập 3/12 (trước khi sửa code)
- [x] Mock CL2 vẽ 3/12 (chưa dựng hình kiểm, chưa đăng lên canvas, chờ Owner nhìn)
- [x] Owner trả lời Q1–Q7 và duyệt mock (5/12: theo đề xuất)
- [x] Bước 1–5 (N1, N2) trên nhánh `claude/chut-wave-a` (83adc22 mã, spec `tests/invite-more.spec.ts`)
- [x] Bước 6: cổng R2 PASS trên nhánh; đã gộp `--no-ff` vào `main` (`720f3a7`) và đã lên `origin/main` (kiểm 15/12)
- [ ] Bước 7 (N3, cùng màn chương trình 7 ngày; màn đó chưa có mã, kế hoạch + bản vẽ: [2026-12-15-seven-day-programme.md](../done/2026-12-15-seven-day-programme.md))
- [ ] Bước 8 (N4, để sau)

Tiến độ (5/12): N1 (thẻ "Rủ một người bạn tập một chút?" dưới "Tuần này" trên Hôm nay, khoá máy `mcy.invite.prompt.v1` chỉ giữ ngày thứ Hai và cờ ẩn) và N2 (công tắc "Kèm link rủ bạn tập" ở "Chia sẻ nhịp tuần", link `s1` tới vùng tập nhiều nhất, hoà thì Toàn thân) đã có mã và test. Cách hiểu cần Owner xem: thẻ chỉ hiện khi biết số phút của chuỗi; đã hiện thì không quay lại trong tuần sau khi rời Hôm nay; dòng "Link mở chuỗi …" chỉ hiện khi một vùng thật sự dẫn đầu; chữ kèm của S2 chỉ thêm link (như S1), chưa thêm câu mời như mẫu trên bảng. Không đổi backend, không đếm. iPhone iOS 15 thật, TalkBack, bảng chia sẻ Zalo/Messenger thật: CHƯA CHẠY.
