<!-- plan-template v1 -->
# Kế hoạch — Lộ trình tổng thể tới ra mắt 1.0 và các mốc sau (rà soát 17/12/2026)

Trạng thái: **Owner duyệt "Theo đề xuất" cho cả 6 câu mục 12 (17/12/2026)**; đang chạy giai đoạn 0. Lập **trước khi sửa code**; đây cũng là phiếu tiếp nhận (intake) theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md). Kiểm bằng `npm run check:plan plans/active/2026-12-17-master-roadmap-to-launch.md`. Khi được duyệt, tài liệu này **thay** [roadmap 14/11](../done/2026-11-14-roadmap-retention-loop.md) (A–E) làm kế hoạch chủ; Claude giữ vai điều phối dự án (PM) theo mục 8. Không sửa mã trong tài liệu này.

## 1. Mục tiêu
Owner 17/12: rà soát kế hoạch, sắp xếp lại thành **kế hoạch dài hơn tới mục tiêu cuối**, sau khi duyệt thì Claude điều phối, bảo đảm đúng hướng và đúng chuẩn chất lượng; việc chi tiết giao cho sub-agent chuyên trách hoặc mca, và nếu mca không giữ được tiến độ thì tự dựng sub-agent thay để sản phẩm không bị gián đoạn.

### 1.1 Mục tiêu cuối đề xuất (Owner xác nhận ở mục 12, câu 1)
Ba mốc nối nhau, mỗi mốc có "cổng" đo được:
- **M1 — Ra mắt 1.0 công khai:** Google Play Production + web Production, chỉ tiếng Việt; khách dùng được ≤ 3 chạm; tài khoản tuỳ chọn có đồng bộ; Chút theo luật; chương trình 7 ngày; đo ẩn danh có đồng ý; không AI, không thu phí. Đây là mốc duy nhất mà kế hoạch này cam kết chi tiết.
- **M2 — Người dùng quay lại (Q1–Q2/2027):** nhắc tập cục bộ trên Android, nhịp tuần, bài dài của giảng viên, quyết định tiếp theo dựa trên số đo thật chứ không dựa trên ý đoán.
- **M3 — Mô hình bền vững (từ Q2/2027, có điều kiện):** khóa trả phí, lớp trực tuyến có giảng viên, AI cho thành viên. Mọi thứ ở M3 đã có mã hoặc thiết kế nhưng **đang chờ cổng của Owner** (pháp nhân bán, ngân sách AI, đối chiếu pháp lý); kế hoạch này không làm thêm trước M1.

## 2. Tiêu chí xong
- **M1 đạt khi:** (a) Closed testing đủ ≥ 12 người đã tham gia liên tục 14 ngày (số đọc từ Play Console) và Play cấp quyền Production; (b) bản phát hành dựng từ một commit sạch, CI xanh trên đúng commit đó, `check:ios15` PASS, một dòng sổ phát hành (`RELEASE_LEDGER`) cho đợt này; (c) đo ẩn danh có đồng ý chạy thật, `privacy.html` và Data safety khớp với mã; (d) có quyết định và diễn tập khôi phục cho backend production (mục 4.4); (e) Owner thử tay trên máy thật bản dựng cuối theo danh sách ở mục 9 và ghi PASS/FAIL; (f) phát hành Production theo bậc (10% → 50% → 100%) **nếu Play Console cho phép cho lần phát hành đầu tiên** (mca nghi ngờ; chưa kiểm, xác minh ở P2-1), nếu không thì có phương án hạn chế ảnh hưởng (khởi động ở nhóm quốc gia nhỏ/chuẩn bị bản vá `versionCode` cao hơn), theo dõi 7 ngày không có lỗi chặn; (g) hồ sơ listing, khai báo sức khỏe/nội dung, tài khoản cho người duyệt của Play và bằng chứng phản hồi tester + sửa lỗi đã sẵn sàng.
- **Kế hoạch này chạy tốt khi:** CI `main` xanh liên tiếp 2 lần sau mỗi lần gộp; `PLAN.md` ≤ khoảng 15 KB và `plans/active/` chỉ còn việc đang làm thật; mỗi tuần Owner nhận một bảng điều hành 1 trang (mục 8.3) và Owner Day ≤ 30 phút/tuần cho việc "thử và trả lời" (việc tuyển tester và duyệt nội dung là khối lượng riêng, nêu rõ ở từng gói).

## 3. Phạm vi sửa
- Phiên bản này chỉ tạo tệp kế hoạch này. Khi được duyệt, bước P0-2 sửa `PLAN.md`, chuyển kế hoạch đã xong sang `plans/done/`, đặt bản gốc cũ ở `docs/status/` (vùng Docs/brand). Các gói việc sau đó sửa mã trong đúng vùng của [bản đồ vùng AGENTS.md](../../AGENTS.md), mỗi gói có kế hoạch con riêng.
- Mức rủi ro cao nhất: **R3** (đo ẩn danh, đồng ý, MFA nhân sự, backend production, phát hành Play), theo [review matrix](../../.claude/skills/mcy-change-review/references/review-matrix.md). Tài liệu này là R0.
- Thiết kế (cổng [mcy-design-gate](../../.claude/skills/mcy-design-gate/SKILL.md)): kế hoạch không đổi gì học viên thấy. Gói P1-1 (chữ đồng ý đo lường) **chưa có bản vẽ**, vẽ trước khi viết mã; các gói khác dùng bản vẽ đã duyệt.
- Hiện trạng (đã kiểm 17/12): `main` = `origin/main` = `9aaceb1`, chỉ có `tmp/` chưa theo dõi; 2 worktree agent còn lại giữ có chủ đích.

## 4. Đánh giá hiện trạng

### 4.1 Cái đang tốt
- Lõi học viên đã gần đủ: khách ≤ 3 chạm, Chút lớp 1 + "Vì sao gợi ý này", chương trình 7 ngày (đã ở `main`, 22 test Node), thẻ chia sẻ, link rủ bạn, đồng bộ bài đã lưu và nhật ký buổi theo tài khoản, thông báo trong app.
- Nền kỹ thuật chặt: cổng iOS 15, khóa runtime, rehearsal PGlite trước mọi migration, RLS/grant đọc lại sau khi áp, 629 test Playwright chia 4 phần, hồ sơ biên nhận cho từng lần áp staging.
- Quy trình trung thực: PASS / FAIL / CHƯA CHẠY, không ghi hộ bản duyệt của Owner.

### 4.2 Lệch hướng và nợ (bằng chứng)
| # | Phát hiện | Bằng chứng | Hệ quả |
|---|---|---|---|
| F1 | **Phạm vi trôi:** từ 26/11 phần lớn công sức dồn vào workspace giảng viên/Owner (đợt A–B5, chứng chỉ công khai, LC0–LC3 lớp trực tuyến, dùng thử sớm, cổng AI S0–S9), trong khi mục tiêu 1.0 ghi "không AI, không thanh toán" và chương trình 7 ngày mới có mã ngày 15/12 | `PLAN.md` mục 2–3; 76 tệp trong `plans/active/` | Mỗi bề mặt mới thêm gánh test và rủi ro mà 1.0 không cần |
| F2 | **Đo lường ẩn danh chưa tồn tại** dù Owner quyết 30/11 "vào 1.0, trước 1.0"; không có mã `measure`/analytics trong `src` hay Edge (chỉ có `invite-open` đếm lượt mở link) | tìm trong `src/`, `supabase/functions/`; `PRODUCT_DECISIONS.md` dòng 12 | Closed testing không cho số liệu giữ chân; M2 sẽ mù |
| F3 | **Android cũ một tháng:** bản Play/APK mới nhất là 1.0.7 (versionCode 9, commit `98e598a`, 15/11); `main` đã đi trước 854 commit, 336 tệp `src`, +30 nghìn dòng; sổ phát hành không có dòng sau số 9; plugin chia sẻ Android "chưa build" | `RELEASE_LEDGER.md`; `git log 98e598a..HEAD` | Người thử đóng Closed testing đang thử một app không còn là sản phẩm; mã native chia sẻ chưa từng chạy |
| F4 | **CI không đáng tin:** `main` đỏ từ ~7/12 (lỗi test `test:feedback` đã sửa; kế đến `test:runtime` quá 20 phút, giờ chia 4 phần). Lần chạy mới nhất (`49851324048`, commit `9aaceb1`): 3/4 phần + `verify` xanh; phần 1/4 đỏ ở `content-hub … status filter` (lỗi cả lần thử lại) và `content-bulk-visibility … rebuilds once`, 158 pass / 1 fail / 1 flaky | `gh run list`, log run trên | Quy tắc "CI đỏ thì không phát hành" đang chặn đúng; chưa thể dựng bản RC |
| F5 | **Chưa có backend production:** mọi thứ chạy trên `mcy-staging`; Edge gắn cứng staging; chưa diễn tập sao lưu/khôi phục (VH-08) | `product-ux-review-2026-11-29.md` dòng 171, 214; `SUPABASE_ALLOCATION_2026-10-05.md` ("không gọi staging là production") | Không thể mở cho người dùng thật khi chưa quyết định và diễn tập |
| F6 | **Closed testing là đường găng và nằm ở Owner:** Play cần ≥ 12 người liên tục 14 ngày; 10/12 chỉ có 2 người thử thường xuyên; đồng hồ 14 ngày chỉ bắt đầu khi đủ người | `PLAN.md` mục 3; `ANDROID_PLAY_RELEASE.md` dòng 48 | Mỗi ngày chưa đủ 12 người là một ngày lùi ngày ra mắt; mã không rút ngắn được |
| F7 | **Hàng đợi Owner quá dài:** hàng chục mục "⛔ chờ Owner thử trên Preview" nằm rải trong các ô của `PLAN.md`; Owner là một người, nút cổ chai | `PLAN.md` mục 2–3 | Việc xong mà không được xác nhận; agent làm tiếp trên nền chưa kiểm |
| F8 | **Tài liệu điều hành phình:** `PLAN.md` 70 KB (quy tắc ghi ≤ 200 dòng, chỉ đạt vì mỗi ô một dòng khổng lồ), `AGENTS.md` 20,7 KB sát trần 22 KB, 76 kế hoạch "đang làm" (phần lớn đã xong nhưng chưa chuyển `done/`) | `wc -c`, `ls plans/active` | Mỗi phiên tốn bối cảnh, dễ đọc sai trạng thái |
| F9 | **Bằng chứng thiết bị thật còn mỏng:** iOS 15.0 chưa có (chỉ Owner báo tay iOS 15.8), TalkBack, YouTube toàn màn hình, Safari; 38 clip chưa hồ sơ quyền và duyệt chuyên môn (ghi 14/11) | `PLAN.md`, roadmap mục 11 | Phải xếp một lượt thử thiết bị trước Production |
| F10 | **Điều phối mca chưa có bằng chứng ổn định:** 15/11 mca lỗi đăng nhập/mạng và xoá worktree chưa commit; từ đó Claude tự làm; hiện 0 việc đang chạy, worker "standby"; số liệu hạn mức đọc được đã cũ (Claude `five_hour` bị từ chối 30/11, Antigravity 13/12) | `PLAN.md` mục "Lỗi đã thấy"; `get_usage` | Không đặt việc trên đường găng vào mca nếu chưa có phép thử sống (mục 8.2) |

### 4.3 Đường găng tới M1 (không rút ngắn bằng mã)
```
Owner tuyển ≥ 15 người thử ─▶ đủ 12 người opt-in (ngày T) ─▶ T + 14 ngày ─▶ nộp xin Production ─▶ Play duyệt ─▶ phát hành bậc
         ▲ làm ngay, song song với mọi thứ khác
CI xanh ─▶ RC1 Android (HEAD hiện tại) ─▶ Owner thử máy thật ─▶ RC2 (thêm đo lường) ─▶ bản Production
Quyết định backend production ─▶ kế hoạch R3 + diễn tập khôi phục ─▶ chuyển giao (cutover)
```
Nếu 12 người đủ vào 24/12 thì sớm nhất 7/1 có thể nộp xin Production; kịch bản thuận lợi là **cuối 1/2027**; kịch bản thực tế (RC2 xong ~14/1, chuyển backend, thử cuối, Play duyệt, theo dõi 7 ngày) là **đầu–giữa 2/2027**; kế hoạch dùng kịch bản thực tế làm cam kết. Mốc phụ thuộc số người thử, không phụ thuộc số dòng mã. (Ý kiến thứ hai của Codex qua mca 17/12 chỉ ra mốc "giữa 1/2027" ban đầu là lạc quan; đã sửa.)

### 4.4 Quyết định backend production (VH-08)
| Phương án | Nội dung | Ưu | Nhược |
|---|---|---|---|
| **B1 (đề xuất)** | Giữ project hiện tại làm production sau khi dọn dữ liệu thử và diễn tập khôi phục; **tạo project mới làm staging** (Free) cho rehearsal | Nội dung Owner/GV1 đã duyệt (≈ 50 bài, khóa, hồ sơ, ảnh) nằm sẵn; không phải dựng lại 100+ migration, Edge, mẫu thư, danh sách redirect | Phải dọn tài khoản/dữ liệu tổng hợp; đổi tên vai trò trong tài liệu và mã; Owner trả phí project (đã có kế hoạch chuyển org Pro) |
| B2 | Project production hoàn toàn mới, chuyển nội dung qua snapshot | Sạch từ đầu | Dựng lại toàn bộ, chuyển kho lưu trữ, cấu hình Auth/SMTP/redirect, nhiều việc ghi live cần Owner duyệt từng bước |
| B3 | Ra mắt 1.0 ngay trên staging hiện tại | Nhanh nhất | Trái quyết định "không gọi staging là production"; không có khôi phục; **không khuyến nghị** |

## 5. Lộ trình theo giai đoạn
Mọi ngày là ước tính cho Owner + Claude + sub-agent/mca, đo từ 17/12/2026.

### Giai đoạn 0 — Ổn định nền (17–24/12)
Mục tiêu: có nền xanh, có điều hành, và **đồng hồ Closed testing bắt đầu chạy**.
| Gói | Việc | Rủi ro | Ai làm | Kết quả đo được |
|---|---|---|---|---|
| P0-1 | CI xanh tin cậy: tìm nguyên nhân hai test đỏ (`content-hub` bộ lọc trạng thái; `content-bulk-visibility` dựng lại một lần), sửa **nguyên nhân**, không nới khẳng định; 2 lần chạy liên tiếp xanh trên `main` | R1 | Sub-agent `ci-fixer` (nòng cốt); mca `second_opinion` đọc song song để đối chiếu | 2 run liên tiếp `success`, đủ 4 phần |
| P0-2 | Vệ sinh điều hành: `PLAN.md` còn khoảng 12–15 KB (nguyên văn cũ lưu `docs/status/`), chuyển kế hoạch đã xong sang `plans/done/`, một bảng việc chờ Owner duy nhất | R0 | Sub-agent `doc-hygiene`; Claude kiểm | `check:plan`, `check:quick`, `agents-size` PASS; `plans/active/` ≤ 12 tệp |
| P0-3 | **Bộ tuyển tester** cho Owner: lời mời, hướng dẫn tham gia từng bước, bài đăng Zalo/Facebook, bảng theo dõi người đã tham gia; mục tiêu 20 người, 12 người đủ điều kiện trước 24/12 | R0 | mca `write_content` (có dự phòng sub-agent); Owner đăng | Owner đọc số "đã tham gia" trong Play Console |
| P0-4 | Xác định phạm vi **RC1** Android (HEAD xanh, không đợi đo lường) và danh sách thử tay 45 phút cho Owner | R1 | Claude | Tài liệu một trang, Owner duyệt |

### Giai đoạn 1 — Đủ tính năng 1.0 (24/12–14/1)
Thứ tự làm và lý do: xem mục 13.3 (backend và đo lường bắt đầu sớm, song song với RC1; không đi theo số thứ tự gói).
| Gói | Việc | Rủi ro | Ai làm | Kết quả đo được |
|---|---|---|---|---|
| P1-0 | **RC1** → Closed testing: dựng AAB/APK từ bản xuất sạch của HEAD đã xanh, `versionCode` 10, dòng sổ phát hành; **tải lên cần yêu cầu của Owner** | R3 | Claude (kịch bản `play-release.ps1`, Owner nhập mật khẩu khóa) | Sổ phát hành có dòng 10; Owner cài và mở thử |
| P1-1 | **Đo ẩn danh có đồng ý (R3):** bản vẽ chữ đồng ý, bộ sự kiện tối thiểu (mở app, bắt đầu/xong bài, xong ngày chương trình, lưu check-in có/không, bấm chia sẻ; không dữ liệu sức khỏe, không định danh), Edge ghi-chỉ, bảng riêng tư, tắt được, `privacy.html` 0.8, cập nhật Data safety, màn đếm tổng hợp cho Owner | R3 | Claude điều phối + sub-agent `measure-backend` + sub-agent `measure-client`; **rà soát độc lập bằng engine khác** (mca/Codex) | Rehearsal PGlite, test handler, Playwright, đọc lại quyền thật sau khi áp staging |
| P1-2 | Quyết định backend production (mục 4.4) và kế hoạch R3 chuyển giao + diễn tập khôi phục | R3 | Claude lập; Owner chọn | Kế hoạch được duyệt; biên nhận diễn tập |
| P1-3 | MFA cho tài khoản nhân sự + Owner dự phòng đã chọn 30/11 | R3 | Sub-agent `staff-mfa`; QC độc lập | Đăng nhập staff đòi yếu tố 2; kiểm quyền theo vai |
| P1-4 | **Owner Day #1:** Owner thử RC1 trên máy thật theo danh sách (iPhone iOS 15.8, Android, TalkBack nếu có), duyệt hàng chờ nội dung (39 video + 2 khóa), duyệt chữ đồng ý đo lường | — | Owner | Bảng PASS/FAIL/CHƯA CHẠY |
| P1-5 | Hồ sơ quyền và duyệt chuyên môn của nội dung phát hành 1.0; nhãn Chút cho kho bài (Owner + giảng viên đang làm) | R2 | Owner + giảng viên | Danh mục "đủ điều kiện công khai" chốt |
| P1-6 | **RC2** (thêm đo lường) lên Closed testing, cập nhật dòng sổ | R3 | Claude | Dòng sổ 11 |
| P1-7 | Nháp hồ sơ Play sớm (mô tả, ảnh chụp, khai báo nội dung, Data safety, tài khoản người duyệt); thêm 17/12 theo mục 13 | R0 | mca/Codex + Claude; Owner duyệt | Tài liệu nháp trong `docs/release/` |
| P1-8 | Kiểm kê nội dung đủ điều kiện công khai (quyền, caption, duyệt chuyên môn) làm gốc cho P1-5; thêm 17/12 theo mục 13 | R0 | Sub-agent đọc cục bộ; Owner/GV xác nhận | Một bảng bài × điều kiện |

### Giai đoạn 2 — Đóng cổng Production (14/1–~15/2; sớm nhất khi 14 ngày xong)
| Gói | Việc | Ai |
|---|---|---|
| P2-1 | Closed testing đủ 12 người × 14 ngày (từ Console), nộp đơn Production | Owner |
| P2-2 | Reset khóa upload (mật khẩu từng xuất hiện trong chat), kiểm Data safety lần cuối (YouTube, ảnh GV công khai, đo lường, ảnh chia sẻ) | Owner + Claude |
| P2-3 | Chuyển giao backend production theo phương án đã chọn; Auth redirect, mẫu thư, `privacy/terms/delete-account` đúng miền | Claude (R3), Owner duyệt từng bước ghi live |
| P2-4 | Vercel Production: chuyển nhánh Production, **chuyển biến môi trường Supabase từ phạm vi Preview sang Production**, miền; kiểm đăng nhập, callback, xóa tài khoản, `/privacy` `/terms` `/delete-account` trên miền thật | Owner + Claude |
| P2-5 | **Owner Day #2:** thử tay bản cuối; chấp nhận rủi ro pháp lý (Owner đã quyết 3/12 chưa cần luật sư lúc này) | Owner |
| P2-5b | Hồ sơ Play: listing, khai báo sức khỏe/nội dung, tài khoản truy cập cho người duyệt Play, bằng chứng phản hồi tester và việc sửa lỗi | Owner + Claude |
| P2-6 | Phát hành Play theo bậc nếu Console cho phép (xác minh ở P2-1); theo dõi 7 ngày bằng vitals của Play và số đo mới; khôi phục = bản vá `versionCode` cao hơn với backend tương thích khách cũ (không phải "quay lại bản cũ") | Claude + Owner |

### Giai đoạn 3 — Quay lại và tăng trưởng (2–3/2027; M2)
Nhắc tập cục bộ Android (cần plugin, quyền thông báo, Data safety), nhịp tuần, link sâu từng bài, K3–K5 của Chút khi kho nhãn có số liệu, bài dài 5–15 phút của GV1 (quay dự kiến 1/2027), tăng trưởng hữu cơ (Owner chủ đạo; mca có thể viết nội dung/kịch bản/ảnh, **Owner tự đăng**). Quyết định có làm iOS native hay giữ web cho iPhone (iOS chưa build) dựa trên số đo.

### Giai đoạn 4 — Mô hình bền vững (từ Q2/2027; M3, có điều kiện)
F0–F4 trả phí, lớp trực tuyến có thu phí, AI cho thành viên (D0, ngân sách riêng của Owner), người duyệt chuyên môn có tên. **Chỉ mở khi** Owner chốt pháp nhân bán, ngân sách AI, đối chiếu pháp lý và Play Console VN. Mã đã có sẽ giữ nguyên ở trạng thái tắt.

## 6. Cố ý không đụng
- **Đóng băng tính năng mới (đề xuất) cho tới hết M1, trừ ngoại lệ bắt buộc:** lỗi chặn ra mắt được sửa theo phê duyệt riêng của Owner, kể cả tệp runtime bảo vệ (`styles.css` `100dvh`, `FlowStack.tsx` `inert`, liên quan INC-001) nếu thiết bị thật chứng minh cần. Công tắc "Chút dùng kho bài" cần **quyết định rõ** (bật khi vùng đủ 3 bài hay giữ danh sách cố định cho 1.0), không mặc nhiên để tắt. Phần còn lại của đóng băng: workspace giảng viên/Owner chỉ nhận việc **gỡ nút cổ chai hoặc sửa lỗi** (đã có nhiều đợt, chạy được); lớp trực tuyến, AI (S/U/E), thẻ chia sẻ mới (X4–X5), rủ bạn N4. Mã đã có giữ nguyên và các công tắc DB giữ **tắt** như hiện nay.
- Nhãn, lớp AI, `MCY_AI_*`, ngân sách: do Owner.
- Chữ "đã chốt", luật R1–R6 của Chút, tệp runtime bảo vệ, cổng iOS 15 (không nới).
- Không bật công tắc, không áp migration, không deploy, không push, không tải lên Play trong phạm vi tài liệu này; mỗi việc ngoài cần yêu cầu của Owner trong đúng gói.

## 7. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| `PLAN.md`, `plans/` | tóm tắt, chuyển tệp (P0-2) | mọi agent đầu phiên | `check:plan`, `check:quick`, `tests/agents-size.test.mjs`; nguyên văn cũ giữ ở `docs/status/` |
| CI `quality.yml` | không sửa cấu hình ở P0-1 (chỉ sửa test nếu nguyên nhân ở test) | mọi lần gộp | 2 run xanh liên tiếp; không giảm số test (629) |
| Đo lường (P1-1) | bảng riêng tư, Edge, chữ đồng ý, `privacy.html` | học viên, Owner, Play Data safety | R3: rehearsal, đọc lại quyền, rà soát độc lập |
| Phát hành (P1-0, P1-6, P2-6) | AAB/APK, sổ phát hành | người thử, Play | skill `mcy-release-sync`, `check:ios15` trước mỗi lần tải |
| Backend production (P1-2, P2-3) | project, secrets, Edge, Auth | toàn bộ người dùng | kế hoạch R3 riêng, diễn tập khôi phục |
| Học viên đang dùng web Preview | không đổi cho tới các gói nói trên | | đối chiếu bản vẽ đã duyệt |

Xét: giao diện (chỉ P1-1), dữ liệu/đồng ý (P1-1, P2-3), danh tính/vai trò (P1-3), native (P1-0), iOS 15 (mọi gói đụng client), quy trình (P0-2, mục 8).

## Bảo mật
- Tài liệu này không chứa bí mật, không đọc dữ liệu người dùng, không thao tác ra ngoài. Các gói sau tuân thủ AGENTS.md: không khóa service-role/upload key trong mã hay chat; mật khẩu khóa upload do Owner nhập, và được đặt lại trước Production (P2-2); đo lường chỉ ghi ẩn danh, bảng riêng tư RLS bật, quyền chỉ `service_role`, không dữ liệu sức khỏe; việc giao mca không kèm bí mật hoặc hành động ra ngoài (mca chỉ viết nội dung, Owner tự đăng).

## Hoàn tác
- Tài liệu: `git revert` commit kế hoạch; `PLAN.md` bản cũ còn trong git và ở `docs/status/`. Các gói sau mỗi gói có hoàn tác riêng: công tắc tắt (đo lường, kho bài), `git revert`, bản Play trước còn trên track cũ, backend production có diễn tập khôi phục trước khi chuyển giao.

## 8. Mô hình điều hành (Claude làm PM sau khi Owner duyệt)

### 8.1 Vai trò và quyền
- **Owner:** quyết định sản phẩm, duyệt bản vẽ/chữ, yêu cầu mọi thao tác ra ngoài (push, áp migration, deploy, Play, gửi thư, bật công tắc), tuyển tester, thử máy thật. Không ai ghi hộ bản duyệt của Owner.
- **Claude (PM + kỹ sư trưởng):** giữ bảng điều hành, chia gói, giao việc, kiểm diff và cổng chất lượng, ghi `PLAN.md`, báo cáo Owner bằng tiếng Việt theo 7 đề mục của AGENTS.md; **tự làm** việc R3, tệp điểm nóng `Prototype.tsx`, migration/Edge, xác minh cuối. Một gói không được coi là xong nếu chưa có xác minh của Claude trên sản phẩm thật (không suy từ báo cáo của người làm).
- **Sub-agent chuyên trách (Claude, chạy trong phiên):** `ci-fixer`, `doc-hygiene`, `measure-backend`, `measure-client`, `staff-mfa`, `release-builder`, `qc-independent` (ngữ cảnh mới, chỉ đọc diff). Dùng cho việc nằm trên đường găng vì có thể theo dõi trực tiếp và không phụ thuộc hạng mức/đăng nhập ngoài.
- **mca:** việc có tiêu chí đo được, tách biệt, có thể chạy song song hoặc cần **engine khác** (đặc biệt rà soát độc lập R3), không nằm trên đường găng.

### 8.2 Phân việc giữa sub-agent và mca
| Loại việc | Giao cho | Lý do |
|---|---|---|
| R3, migration, Edge, tệp điểm nóng, xác minh cuối | Claude (và sub-agent) | cần ngữ cảnh đầy đủ, một người ghi trên tệp nóng, lịch sử mca xoá worktree chưa commit |
| Sửa test/CI có nguyên nhân rõ | sub-agent | trên đường găng |
| Rà soát độc lập R3, ý kiến thứ hai | mca `second_opinion`/Codex | engine khác ⇒ độc lập thật, chỉ đọc repo, không có rủi ro mất việc |
| Quét rộng (iOS 15, RLS, chuỗi tiếng Việt) | mca `sweep` | chỉ đọc, rẻ, chia gói |
| Viết test hàng loạt, refactor cơ học | mca `write_tests`/`refactor_mechanical` | có `verify_cmd`, kết quả về nhánh `mca/ext/<id>` để Claude xem diff |
| Nội dung tuyển tester, kịch bản, ảnh, video quảng bá | mca `write_content`/`design_mockup`/`video` | không chạm mã; Owner tự đăng |
| Tài liệu, kế hoạch | sub-agent hoặc Claude | cần phán đoán trạng thái |

**Giao thức bảo đảm tiến độ với mca** (áp dụng cho mọi việc giao mca):
1. *Trước khi giao:* `get_usage` + `list_tasks`; nếu engine cần dùng đang bị từ chối hạn mức, hoặc worker không sẵn sàng, **không giao**, dùng sub-agent ngay.
2. *Khi giao:* brief có tiêu chí đo được, `verify_cmd`, danh sách tệp (chặn trùng với việc khác), hạn chót = `timeout_min` của năng lực; việc trên đường găng **không** giao mca làm bên chính.
3. *Mốc kiểm:* sau 10 phút phải thấy trạng thái đang chạy và có tiến triển; quá mốc, hoặc lỗi đăng nhập/mạng/hạn mức, hoặc quá `timeout_min` ⇒ `cancel`, lấy ngay diff (nếu có) rồi **dựng sub-agent cùng brief** làm tiếp; ghi lý do vào bảng điều hành.
4. *Khi nhận:* luôn xem diff/tệp kết quả, chạy cổng của đúng mức rủi ro trên máy; không gộp nhánh `mca/ext/*` khi chưa xem; coi worktree của job là tạm.
5. *Đo độ tin cậy:* ghi mỗi việc giao mca (đúng hạn / trễ / phải thay) ở bảng điều hành; sau 5 việc nếu tỉ lệ đúng hạn < 80% thì chỉ dùng mca cho rà soát độc lập và nội dung.

*Phép thử sống (17/12):* Claude giao mca (engine Codex) một việc `second_opinion` chỉ đọc để phản biện bản nháp này; việc vào hàng đợi, bắt đầu chạy sau ~8 giây, xong sau ~106 giây, trả kết quả dùng được và chỉ ra 4 chỗ sai/thiếu (đã sửa trong tài liệu này). Kết luận: mca **đang hoạt động** cho việc chỉ đọc ngắn; chưa có bằng chứng cho việc ghi mã dài, nên giữ giao thức mục này.

### 8.3 Nhịp làm việc và báo cáo
- **Đầu mỗi phiên:** đọc `PLAN.md`, `git status`, CI gần nhất, bảng việc chờ Owner.
- **Bảng điều hành 1 trang (cập nhật trong `PLAN.md`, thay tại chỗ):** mốc nào, gói đang chạy ai làm, % theo gói, việc chờ Owner (tối đa 10, mỗi việc một câu hỏi PASS/FAIL), rủi ro mở, việc giao mca và tình trạng.
- **Owner Day mỗi tuần (≤ 30 phút):** một danh sách duy nhất gồm các việc "thử và trả lời". Mọi việc ⛔ cũ gom về đây; không rải rác theo ô.
- **Cổng vào/ra mỗi gói:** (vào) kế hoạch con từ mẫu + cổng thiết kế nếu người dùng thấy; (ra) cổng của mức rủi ro, rà soát độc lập với R3, Claude xác minh, `PLAN.md` cập nhật cùng nhánh, gộp `main` bằng `--no-ff`, dọn nhánh/worktree cùng phiên.
- **Quy tắc dừng:** CI đỏ trên `main` ⇒ dừng phát hành; một gói trễ > 30% ước tính hoặc phát hiện rủi ro [CAO] ⇒ báo Owner trong phiên đó, không im lặng kéo dài.

### 8.4 Mức chất lượng "đúng chuẩn"
Giữ nguyên tiêu chuẩn hiện có (không nới): `check:quick` mỗi lần sửa; `test:unit` + `check:ios15` trước đẩy/phát hành; spec Playwright liên quan, và toàn bộ trên CI; rehearsal PGlite và đọc lại quyền thật cho backend; R3 có rà soát độc lập bằng engine khác; bằng chứng tách bạch fixture / trình duyệt / thiết bị thật / dữ liệu live; thiết bị thật nào chưa chạy thì ghi **CHƯA CHẠY**.

## 9. Cách thử (Owner)
1. Đọc mục 4 và 5; trả lời mục 12 (mặc định "Theo đề xuất" cho cả 6 câu cũng được).
2. Sau khi duyệt, từ tuần sau mở `PLAN.md`: thấy bảng điều hành 1 trang và danh sách ≤ 10 việc của Owner Day.
3. Sau P0-1: mở trang Actions của repo, hai run gần nhất xanh.
4. Sau P0-3: có bộ lời mời để gửi; ngày nào đủ 12 người "đã tham gia" thì đó là ngày bắt đầu đếm 14.

## 10. Lệnh kiểm
- Tài liệu này: `npm run check:plan plans/active/2026-12-17-master-roadmap-to-launch.md`.
- Khi thực thi: `npm run check:quick`; `npm run test:unit`; `npm run check:ios15` trước mỗi lần đẩy/dựng bản; `gh run list --branch main` (CI) sau mỗi lần đẩy; với R3 thêm rehearsal PGlite, đọc lại quyền thật trên staging, và rà soát độc lập.

## 11. Rủi ro còn lại
- Mốc ra mắt phụ thuộc số tester Owner tuyển được; nếu 12 người không đủ trong tháng 12, ngày ra mắt lùi tương ứng. Đây là rủi ro lớn nhất và mã không giảm được nó.
- Ước tính ngày là của agent cho một Owner + Claude, chưa đối chiếu giờ thực tế; đo ở tuần đầu rồi chỉnh.
- Bản Android RC1 dùng native chưa từng chạy cho phần chia sẻ và đồng bộ mới; có thể lộ lỗi native ở lượt thử đầu.
- Đóng băng workspace giảng viên có thể làm GV1 chậm phản hồi những góp ý còn lại; chỉ mở lại khi gỡ nút cổ chai.
- Hạn mức engine (Claude, Codex, Antigravity) có thể thay đổi giữa chừng; giao thức mục 8.2 chuyển việc sang sub-agent khi gặp.
- Bằng chứng thiết bị thật (iOS 15.0, TalkBack) có thể không có trước M1; khi đó ghi **CHƯA CHẠY** trong báo cáo ra mắt và Owner chấp nhận bằng văn bản.
- **Cách ly sau khi chuyển B1:** script, CI, tài khoản thử và rehearsal đang trỏ vào project hiện tại; phải trỏ sang project staging mới và chặn ghi nhầm vào production trước khi mở người dùng thật (đưa vào kế hoạch P1-2).
- **Đo lường:** sự kiện không định danh khó đo giữ chân theo người; phải chốt ở bản vẽ P1-1 đo tổng lượt hay đo nhóm (mã ngẫu nhiên theo máy, có đồng ý), thời hạn lưu và cách rút đồng ý.
- **Khôi phục sau phát hành:** Play không "quay lại" cho người đã cập nhật; cần bản vá `versionCode` cao hơn và backend tương thích khách cũ.
- Quyết định pháp lý của Owner (3/12: chưa cần luật sư lúc này) giữ nguyên; đây là rủi ro của Owner, không phải của kế hoạch.

## 12. Cần duyệt
Mỗi mục một quyết định; mặc định đề xuất ghi sau dấu →.
1. **Mục tiêu cuối và mốc** (mục 1.1): M1 đầu–giữa 2/2027 (thuận lợi: cuối 1/2027), M2 Q1–Q2/2027, M3 có điều kiện từ Q2/2027 → đồng ý.
2. **Đóng băng tính năng mới tới hết M1** (mục 6) → đồng ý; công tắc DB và mã đã có giữ nguyên.
3. **Backend production** (mục 4.4) → phương án B1; **Owner chọn B1 ngày 17/12** (kế hoạch R3 riêng sẽ lập, chưa làm gì live).
4. **RC1 Android ngay khi CI xanh** thay vì đợi đo lường → đồng ý; tải lên Play vẫn cần Owner nói "tải lên" trong gói P1-0.
5. **Mô hình điều hành** (mục 8): sub-agent là nòng cho việc trên đường găng, mca cho rà soát độc lập, quét, test/refactor cơ học và nội dung, với giao thức dự phòng → đồng ý.
6. **Việc của Owner trong 7 ngày tới:** (a) bắt đầu tuyển ≥ 15–20 tester (bộ lời mời sẽ có ở P0-3), (b) đọc con số "đã tham gia" hiện tại trong Play Console và gửi lại, (c) cho phép Claude thực hiện P0-1 và P0-2 ngay (chỉ commit cục bộ trên nhánh riêng, **chưa đẩy**; đẩy cần yêu cầu riêng).

## 13. Rà soát lần 1 sau giai đoạn 0 và thứ tự ưu tiên (17/12/2026)

### 13.1 Trạng thái thật của các giai đoạn
| Giai đoạn | Trạng thái | Còn thiếu |
|---|---|---|
| 0 | Mã và tài liệu **xong**: CI xanh 2 run liên tiếp (18b1c8a, 3dcc599), `PLAN.md` 15 KB, bộ tuyển tester và phạm vi RC1 ở dạng nháp, dựng thử APK debug PASS (không quyền mới, plugin chia sẻ dựng được). Đã đẩy `main` (abfe5d2) | **Việc của Owner:** gửi bộ tuyển tester, đọc số "đã tham gia", duyệt RC1_SCOPE, đóng/giữ nhóm kế hoạch (dòng 20 bảng chờ Owner). Đồng hồ 14 ngày **chưa chạy**; đây vẫn là đường găng |
| 1 | Chưa bắt đầu. P1-0 chặn ở một việc chỉ Owner làm được: nhập mật khẩu khóa upload để ký AAB | Xem 13.3 |
| 2–4 | Chưa bắt đầu; phụ thuộc giai đoạn 1 | Không đổi |

### 13.2 Điều mới phát hiện khi rà soát (đổi thứ tự hoặc thêm gói)
1. **B1 giữ nguyên địa chỉ máy chủ.** Nếu chọn B1 (giữ project hiện tại làm production), app Closed testing đang nói chuyện với đúng project sẽ thành production, nên **không phải dựng lại bản app vì đổi địa chỉ**; ngược lại, người thử RC1/RC2 đang tạo dữ liệu thật trên project đó. Hệ quả: (a) phải quyết B1/B2 **trước khi** tester đông (dọn dữ liệu tester ở lúc chuyển giao cần thông báo và đồng ý của họ); (b) B2 sẽ buộc bản app mới hoặc cấu hình theo môi trường. Đây là lý do đưa quyết định backend lên **đầu** giai đoạn 1.
2. **Hồ sơ quyền và duyệt chuyên môn của clip** (F9, ghi 14/11: 38 clip chưa có hồ sơ quyền/caption/duyệt, danh mục đã duyệt 0) là việc **dài hạn nhất ngoài Closed testing** vì nằm ở Owner và giảng viên. Cần một bản kiểm kê "bài nào đủ điều kiện công khai ở 1.0" làm gốc cho P1-5; nếu số bài đủ điều kiện ít, phải biết sớm để cắt phạm vi nội dung 1.0 thay vì phát hiện ở giờ chót.
3. **Hồ sơ Play có thời gian chờ riêng** (ảnh chụp màn hình, ảnh đồ họa, mô tả, khai báo nội dung, Data safety, tài khoản cho người duyệt). Dồn hết vào giai đoạn 2 là rủi ro; đưa bản nháp lên giai đoạn 1 (gói mới P1-7).
4. **Tết Nguyên đán 2027 rơi khoảng 6/2/2027** (cần kiểm lịch chính thức). Ra mắt giữa kỳ nghỉ vừa khó hỗ trợ (Owner, Play duyệt chậm, người dùng vắng) vừa khó đo. Đề xuất đổi mốc M1 từ "đầu–giữa 2/2027" thành **"nộp Production ngay khi đủ 14 ngày; phát hành trước 3/2/2027, nếu trượt thì sau 15/2/2027"**, và chọn mục tiêu nội bộ **sẵn sàng 15/1**.
5. **mca:** engine Claude của mca đang hết hạn đăng nhập (`claude auth login` do Owner chạy); engine Codex chạy tốt (bộ tuyển tester 5 phút, nội dung đạt). Việc nội dung và rà soát độc lập vẫn dùng mca bằng Codex; việc trên đường găng vẫn do sub-agent.
6. **Hai điểm cần thử tay thêm cho RC1:** "Lưu ảnh" của thẻ chia sẻ (Android 12 trở xuống có thể bị từ chối quyền, mã báo nhẹ) và máy Air1 Ultra chạy Android nào.
7. **Nợ nhỏ chuyển backlog, không làm trước M1:** spec `content-hub` đòi danh sách tab chính xác nên vỡ mỗi khi thêm tab (đề xuất hằng dùng chung); `content-catalog` đôi khi chập chờn ở máy cục bộ; chú thích trong mã còn trỏ đường dẫn kế hoạch cũ.

### 13.3 Thứ tự ưu tiên tiếp theo
Tiêu chí xếp: (1) nằm trên đường găng hoặc làm chậm đường găng; (2) thời gian chờ dài ngoài tầm Claude (Owner, Play, giảng viên); (3) rủi ro cao nếu làm muộn (R3, khó hoàn tác); (4) làm được ngay song song, không chờ nhau.

**Làm ngay (17–24/12), theo thứ tự:**
| # | Việc | Ai | Vì sao ở đây | Xong khi |
|---|---|---|---|---|
| 1 | **Tuyển tester** (gửi bộ lời mời; báo số "đã tham gia" mỗi tuần) | Owner | Đường găng; mỗi ngày chậm là lùi ngày ra mắt | Đủ 12 người đã opt-in; ghi ngày T |
| 2 | **RC1:** Owner chạy `play-release.ps1 -Build -VersionCode 10 -VersionName 1.0.8` (tự nhập mật khẩu), Claude kiểm AAB, ghi sổ; **tải lên khi Owner nói** | Owner + Claude | Người thử cần bản mới và là lần đầu thử native chia sẻ | Sổ phát hành dòng 10; AAB trên track Closed |
| 3 | **Gói quyết định backend (P1-2):** một trang so B1/B2, danh sách dọn dữ liệu, kế hoạch diễn tập khôi phục, chi phí, hệ quả với tester; Owner quyết **trước 31/12** | Claude soạn; Owner quyết | Chuỗi R3 dài nhất, mỗi bước ghi live cần Owner; quyết muộn là chuyển giao muộn | Owner chọn bằng một câu |
| 4 | **Bản vẽ đo lường trên canvas** (chữ đồng ý, danh sách sự kiện, màn đếm cho Owner) theo cổng thiết kế; song song sub-agent `measure-backend` soạn migration và rehearsal PGlite **cục bộ, chưa áp** | Claude + sub-agent; Owner duyệt bản vẽ | Cổng thiết kế cần Owner duyệt trước khi viết giao diện; phần máy chủ không chờ được duyệt | Bản vẽ được duyệt; rehearsal PASS cục bộ |
| 5 | **Kiểm kê nội dung đủ điều kiện công khai** (từ manifest và màn Owner) và danh sách việc còn lại cho giảng viên | Sub-agent (đọc cục bộ) + Owner/GV xác nhận | Việc dài ngoài tầm Claude | Một bảng: bài, quyền, caption, duyệt chuyên môn |
| 6 | **Bản nháp hồ sơ Play** (mô tả, ảnh chụp, khai báo, Data safety, tài khoản người duyệt) | mca/Codex + Claude; Owner duyệt | Có thời gian chờ; không chặn ai | Tài liệu nháp trong `docs/release/` |

**Kế tiếp (24/12–15/1):** P1-1 viết mã đo lường sau khi bản vẽ được duyệt (áp staging chỉ khi Owner yêu cầu trong gói đó) → P1-6 RC2; P1-3 MFA nhân sự (gói giao diện cần bản vẽ riêng); Owner Day #1 (một buổi, gom thử RC1, bản vẽ đo lường, hàng chờ nội dung); diễn tập khôi phục và chuyển giao theo phương án đã chọn.

**Sau đó:** giai đoạn 2 như mục 5; **P2-1 nộp Production ngay ngày thứ 14** của đồng hồ; chuyển giao backend và Vercel Production xong **trước** ngày đó để không đẩy ngày nộp.

**Hạ ưu tiên có chủ đích (không làm trước M1):** đóng thêm kế hoạch cũ ngoài danh sách chờ Owner; tối ưu spec; mọi thứ của giai đoạn 3–4.

### 13.4 Cần Owner xác nhận (từ rà soát này)
1. **Mốc ra mắt theo Tết** (13.2 mục 4): nộp ngay khi đủ 14 ngày, phát hành trước 3/2 hoặc sau 15/2, mục tiêu nội bộ sẵn sàng 15/1 → đồng ý.
2. **Thứ tự mục 13.3** (backend và đo lường bắt đầu song song, kiểm kê nội dung và nháp hồ sơ Play đưa lên sớm) → đồng ý.
3. **Việc của Owner trong tuần:** gửi bộ tuyển tester; tự chạy `play-release.ps1` cho RC1 khi tôi báo sẵn sàng; chọn B1 hay B2 trước 31/12; chạy `claude auth login` nếu muốn mca dùng Claude lại.

## Progress
- [x] 1 Rà soát `PLAN.md`, roadmap, kế hoạch Chút/7 ngày, sổ phát hành, CI, mca (17/12)
- [x] 2 Lập kế hoạch tổng thể (tài liệu này)
- [x] 3 Owner trả lời mục 12: "Theo đề xuất" (17/12) — M1 đầu–giữa 2/2027, đóng băng tính năng mới có ngoại lệ, backend B1 (Owner quyết trước 31/12), RC1 ngay khi CI xanh, mô hình điều hành mục 8, việc 7 ngày tới
- [x] 4 P0-1 CI xanh (2 run liên tiếp success: 18b1c8a, 3dcc599; 17/12); [x] P0-2 vệ sinh điều hành (gộp main cục bộ 17/12); [x] P0-3 bộ tuyển tester (nháp, Owner duyệt); [x] P0-4 phạm vi RC1 (nháp, Owner duyệt)
- [x] 4c Owner trả lời 17/12: chọn **B1** (backend production = project hiện tại; tạo staging mới), đồng ý mốc Tết (nộp ngay khi đủ 14 ngày; phát hành trước 3/2 hoặc sau 15/2; sẵn sàng nội bộ 15/1) và thứ tự 13.3
- [x] 4b Rà soát lần 1 sau giai đoạn 0 và xếp lại thứ tự ưu tiên (mục 13; 17/12)
- [ ] 5 Giai đoạn 1 → 4 theo mục 5, mỗi gói có kế hoạch con
