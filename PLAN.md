# PLAN — bảng điều hành sống của MCY (Một chút yoga)

> **Cập nhật lần cuối: 2026-12-17** — Owner duyệt kế hoạch chủ 17/12; đang chạy giai đoạn 0. Đọc đầu tiên: *đang ở đâu, còn gì, chờ ai*. Kế hoạch chủ: [plans/active/2026-12-17-master-roadmap-to-launch.md](plans/active/2026-12-17-master-roadmap-to-launch.md). Chi tiết ở `plans/active/` (đang làm), `plans/done/`, `plans/backlog/`; quy tắc lâu dài ở `AGENTS.md`. **PLAN.md cũ (70 KB: commit, version migration, biên nhận, mọi quyết định Owner theo ngày) giữ nguyên văn ở [docs/status/PLAN_ARCHIVE_2026-12-17.md](docs/status/PLAN_ARCHIVE_2026-12-17.md)** (bằng chứng, không phải chỉ dẫn).

## Quy tắc cập nhật
1. Mỗi lần giao code: sửa tệp này trong **cùng nhánh** (trạng thái, commit, ngày); thay dòng cũ, không chép lịch sử (lịch sử ở git và `docs/status/`).
2. Chỉ ghi điều đã kiểm chứng; chưa thử thì "CHƯA CHẠY". Không ghi hộ bản duyệt của Owner.
3. Giữ ≤ 18 KB, ≤ 200 dòng; việc xong thì xoá. `npm run check:plan` báo khi quá 14 ngày hoặc quá dài.
4. Việc chờ Owner chỉ có **một** bảng (mục 3); kế hoạch con trỏ về dòng của mình, không tự ghi "chờ Owner thử" riêng.

Ký hiệu: ✅ xong · 🟡 đang làm · ⬜ chưa bắt đầu · ⛔ chờ Owner

## 1. Mục tiêu và mốc
- **M1 — Ra mắt 1.0 công khai** (Play Production + web Production, chỉ tiếng Việt; khách ≤ 3 chạm, tài khoản tuỳ chọn có đồng bộ, Chút theo luật, chương trình 7 ngày, đo ẩn danh có đồng ý, không AI, không thu phí): đầu–giữa 2/2027 (thuận lợi: cuối 1/2027). **Đường găng: Closed testing cần ≥ 12 người liên tục 14 ngày** (hiện ~2 người); mã không rút ngắn được.
- **M2 — Quay lại** (Q1–Q2/2027): nhắc tập Android, nhịp tuần, bài dài của giảng viên, quyết định theo số đo thật.
- **M3 — Bền vững** (từ Q2/2027, có điều kiện): trả phí, lớp online, AI cho thành viên; mã đã có, công tắc **tắt**, chờ cổng của Owner (mục 3D).
- **Đóng băng tính năng mới tới hết M1** (Owner 17/12; ngoại lệ: lỗi chặn ra mắt, cần phê duyệt riêng).

## 2. Bảng giai đoạn (gói theo mục 5 kế hoạch chủ)
| Giai đoạn / gói | Việc | Ai | Trạng thái |
|---|---|---|---|
| **0 · P0-1** | CI `main` xanh 2 run liên tiếp (sửa nguyên nhân, không nới khẳng định) | sub-agent `ci-fixer` | ✅ run 49859923400 (18b1c8a) và run 50066854770 (3dcc599) đều `success`, đủ 4 phần (17/12) |
| **0 · P0-2** | PLAN.md ngắn, đóng kế hoạch đã xong, một bảng chờ Owner | sub-agent `doc-hygiene` | ✅ xong, đã gộp `main` cục bộ (check:quick PASS); `main` đang trước `origin/main` 14 commit, chưa đẩy |
| **0 · P0-3** | Bộ tuyển tester; 12 người đủ điều kiện trước 24/12 | mca `write_content` (Codex; Claude auth của mca hết hạn) | ✅ bản nháp ở `docs/release/tester-kit/`; ⛔ Owner đọc, điền các chỗ trống trong bộ lời mời, gửi |
| **0 · P0-4** | Phạm vi RC1 Android + danh sách thử tay 45 phút | Claude | ✅ nháp `docs/release/RC1_SCOPE.vi.md`; ⛔ Owner duyệt |
| **1** 24/12–14/1 | **Owner duyệt thứ tự và mốc Tết 17/12.** **Thứ tự (rà soát 17/12, kế hoạch chủ mục 13):** ① tuyển tester (Owner) ② RC1 (Owner ký AAB, tải lên khi nói) ③ gói backend **B1 (Owner chọn 17/12)**: kế hoạch R3 chuyển giao + diễn tập khôi phục (✅ nháp 18/12 `plans/active/2026-12-18-backend-b1-cutover.md`; cần Owner trả lời mục 12) ④ bản vẽ + rehearsal đo lường (✅ máy chủ cục bộ 18/12: migration, Edge `mcy-measure`, 12 + 18 test PASS, chưa áp; ⬜ bản vẽ canvas) ⑤ kiểm kê nội dung đủ điều kiện ⑥ nháp hồ sơ Play (✅ nháp 18/12 `docs/release/PLAY_LISTING_PRODUCTION_1_0.vi.md`, ⛔ Owner duyệt, 12 câu hỏi ở mục 5.2); sau đó P1-1 mã đo lường · P1-6 RC2 · P1-3 MFA · P1-4 Owner Day #1 | Claude, sub-agent, mca/Codex, Owner | ⬜ |
| **2** 14/1–trước 3/2 (hoặc sau 15/2: Tết ~6/2) | P2-1 Closed testing 12×14 ngày, nộp Production · P2-2 reset khóa upload, Data safety · P2-3 chuyển backend · P2-4 Vercel Production · P2-5/5b Owner Day #2, hồ sơ Play · P2-6 phát hành theo bậc, theo dõi 7 ngày | Owner + Claude | ⬜ |
| **3** 2–3/2027 (M2) | Nhắc tập, nhịp tuần, link sâu, K3–K5 Chút, bài dài GV1, tăng trưởng hữu cơ | — | ⬜ |
| **4** từ Q2/2027 (M3) | F0–F4 trả phí, lớp online thu phí, AI cho thành viên, người duyệt có tên | — | ⬜ chờ cổng Owner |

## 3. Việc chờ Owner (một bảng duy nhất)
Thời lượng là ước tính; "Từ" = ngày bắt đầu chờ. **Nguồn**: `P:` `plans/active/*-<tên>.md` (đã đóng: `plans/done/`), `B:` `plans/backlog/`, `S:` `docs/status/`.

| # | Việc | Thời lượng | Từ | Nguồn |
|---|---|---|---|---|
| **A. Đường găng tới M1** | | | | |
| 1 | Tuyển 15–20 tester (bộ lời mời có ở P0-3); đọc số "đã tham gia" trong Play Console, gửi lại; ngày đủ 12 người là ngày đếm 14 | vài ngày | 17/12 | P:master-roadmap-to-launch §12 |
| 4 | Owner Day #1 (sau RC1): thử RC1 trên Android 13 (Air1 Ultra); TalkBack nếu có; nói "tải lên" cho RC1. (Đã xong 18/12: Owner báo thử iOS 15.8 không lỗi, bản đã duyệt theo đề xuất) | 30 p | khi có RC1 | P:master-roadmap-to-launch P1-0, P1-4 |
| 5 | Duyệt 4 bản vẽ mới (nháp, chưa render trên máy thật) trên canvas thiết kế: P1 đồng ý đo lường, P1b màn đếm cho Owner, P2 chữ cho 1.0 (màn chào + Hôm nay có Gợi ý), P1c đánh giá kèm 14 quyết định có khuyến nghị; chữ "Duyệt chữ mới trên Hôm nay" 18/12 chưa nêu nguyên văn nên cần đối chiếu P2 | 30–45 p | 18/12 | S:mcy-design-gate (canvas), P:anonymous-measurement-p1-1 §13 |
| 7 | Owner Day #2 (bản cuối) + chấp nhận rủi ro pháp lý bằng văn bản; hồ sơ Play (listing, khai báo, tài khoản cho người duyệt Play). Owner đã đồng ý đề xuất 18/12; thực hiện ở giai đoạn 2 | 60 p | sau P2 | P:master-roadmap-to-launch P2-5 |
| 8 | Reset khóa upload trước Production; cập nhật Data safety theo kiểm kê 18/12 (thiếu: góp ý trong app, nhật ký buổi tập, bài đã lưu, nhật ký đồng ý, đo lường; YouTube nhúng), cùng `privacy.html` 0.8. Owner báo "đã kiểm tra" 18/12 nhưng bản kiểm kê Console là của 27/10 | 30 p | 3/12 | S:docs/release/PLAY_LISTING_PRODUCTION_1_0.vi.md §0, §5.2 |
| 10a | RC1: chạy `scripts/play-release.ps1 -Build -VersionCode 10 -VersionName 1.0.8` (tự nhập mật khẩu khóa); duyệt `docs/release/RC1_SCOPE.vi.md` (Air1 Ultra = Android 13, đã báo 18/12); nói "tải lên" khi sẵn sàng | 15 p | 17/12 | P:master-roadmap-to-launch §13.3 mục 2, S:RC1_SCOPE |
| 10d | Nội dung 1.0 (kiểm kê 18/12): xác nhận ai quay và quyền 15 clip tối thiểu; duyệt chuyên môn và phụ đề cho 15 clip; quyết định đóng gói sẵn 15 hay 38 clip. (Owner báo 18/12: số video đã duyệt trên app nhiều hơn bảng cũ; nhãn Chút 51 bài đã khai) | 4–5 giờ | 18/12 | S:docs/status/CONTENT_ELIGIBILITY_2026-12-18.md |
| 10e | Backend B1: mở Dashboard xem các mục CHƯA XÁC NHẬN (gói Supabase và sao lưu/PITR, số project Free, Auth, tài khoản tester thật, Vercel) và cho biết Play Console có tách được ngày nộp khỏi ngày phát hành. 13 câu mục 12: Owner chọn theo đề xuất 18/12 | 30 p | 18/12 | P:backend-b1-cutover §17 |
| 10f | Duyệt bản vẽ đo lường khi `design-canvas` xong (cùng dòng 5); duyệt chữ đồng ý NHÁP `measurement-review-0.1` và đoạn `privacy.html` 0.8. (Đã quyết 18/12: giữ `checkin_open/save`; hàm công khai thứ 3 `mcy-measure`; Q1–Q5 theo mặc định đề xuất; trần mỗi máy/ngày hạ xuống 30–50) | 15 p | 18/12 | P:anonymous-measurement-p1-1 §13 |
| **B. Thử và duyệt trên Preview (workspace Owner/giảng viên): Owner báo đã thực hiện 18/12, xem mục 4** | | | | |
| **C. Chút, lớp online, người duyệt** | | | | |
| 21 | Phiếu từ dừng: đọc đề xuất rồi chọn 4 câu (mục 4 Khai báo người duyệt; chuyển phiếu cho A; 4 cụm "Sửa"; hàng nút "Bỏ"); thêm 2 cụm đau ngực/ngất trước khi bật ô nhập; hạn tài khoản A **27/12** | 30 p | 18/12 | S:CHUT_STOP_LIST_PROPOSAL_2026-12-18 |
| 24 | Lớp online: đọc kế hoạch và trả lời 14 câu ở mục "Cần duyệt" (khuyến nghị phương án C: chuẩn bị trong 14 ngày chờ, bật Mức 1 sau M1 ~22/2–8/3, cần ngoại lệ đóng băng riêng); công tắc DB vẫn **tắt**, giá trị hiện tại CHƯA XÁC NHẬN | 60 p | 18/12 | P:live-classes-to-end-users |
| **D. AI và trả phí (M3, đang khóa): Owner đã chốt 18/12, xem mục 4** | | | | |

## 4. Trạng thái hiện tại (sửa tại chỗ; AGENTS.md trỏ về mục này)
- **Quyết định và báo cáo của Owner 18/12/2026 (trong chat, không kèm ảnh/biên nhận):** (1) **Chút dùng kho bài: bật khi vùng đủ ≥ 3 bài** (dưới ngưỡng dùng danh sách cố định của vùng đó); công tắc `private.mcy_chut_pool_config.enabled` vẫn **tắt** cho tới khi Owner yêu cầu bật, và vì B1 giữ project này làm production nên bật ở đây là bật ở production. (2) Owner báo đã thử iOS 15.8 không lỗi (không phải 15.0), duyệt chữ mới trên Hôm nay (lát 0); Air1 Ultra chạy **Android 13**; đã chạy `claude auth login`; đã thử toàn bộ mục B cũ (duyệt video, mời GV, chọn nhiều bài, bài của tôi, hồ sơ GV, bài đọc, chứng chỉ, đồng bộ, link rủ bạn, chia sẻ Zalo/Messenger); nhãn Chút 51 bài đã khai; số video đã duyệt trên app nhiều hơn con số cũ. (3) Đồng ý: cho phép riêng sửa tệp runtime bảo vệ **chỉ khi thiết bị thật chứng minh cần** (mỗi lần vẫn ghi lý do và bằng chứng); mặc định QC của LC0; "MCY tuyển chọn" và dts-1 theo đề xuất; D0/AI và danh mục lớp 2 theo đề xuất (AI vẫn tắt; nhà cung cấp LLM đã nối ở backend, `TODO-Owner` trong `src/chut/chutTextAssist.ts` giữ tới M3); trả phí: người bán **Một chút yoga / A little yoga**, người duyệt = tài khoản Owner (chưa mở trả phí). (4) Backend B1: **13 câu mục 12 theo khuyến nghị** của `backend-b1-cutover` (dữ liệu tester giữ, đọc-chỉ production khi Owner nói rõ trong phiên, diễn tập B một lần, tách ngày nộp/ngày phát hành nếu Console cho phép, fast-forward `production` — cần sửa quy tắc AGENTS.md khi làm, S1 + so vân tay). (5) Đo lường: giữ `checkin_open/save`; đồng ý hàm công khai thứ 3 `mcy-measure` (sửa `tests/invite-open.test.mjs`); Q1–Q5 theo mặc định đề xuất; trần mỗi máy/ngày 30–50 (việc mã chưa làm). (6) Đóng các kế hoạch trong `PLANS_AWAITING_CLOSE_2026-12-17` (sub-agent `plans-close` đang chuyển). (7) Owner Day #2/chấp nhận rủi ro pháp lý: đã đồng ý đề xuất.
- **Phát hành:** Play Internal testing và APK máy thử là **1.0.7, `versionCode` 9, commit `98e598a` (15/11)**, sau `main` hơn 850 commit; [RELEASE_LEDGER](docs/release/RELEASE_LEDGER.md) chưa có dòng sau số 9; RC1 = `versionCode` 10. Web Vercel Preview theo `main` (`motchutyoga.magicpendigital.com`); Production theo nhánh đỗ `production`, chưa promote. Play **Closed testing mở 10/12**, ~2 tester thường xuyên.
- **iOS 15:** Owner báo 10/12 iPhone 7 Plus iOS 15.8 ổn (lời Owner, không ảnh; chưa chứng minh iOS 15.0). Mở: `100dvh` ở `src/styles.css`, mọi `:has()`/`@container`, `inert` ở `FlowStack.tsx` (INC-001). iOS native chưa build. TalkBack, YouTube toàn màn hình, Safari: CHƯA CHẠY.
- **CI** (`quality.yml`, mỗi push; đỏ thì **không phát hành**; chưa có branch protection, repo công khai nên đặt được): `test:runtime` chia 4 phần (629 test, không bỏ test nào), bước cài trình duyệt giới hạn 6 phút. Run `49851324048` (`9aaceb1`): `verify` và 3/4 phần xanh, phần 1/4 đỏ ở `content-hub … status filter` và `content-bulk-visibility … rebuilds once`. P0-1 xử lý; [backlog](plans/backlog/2026-12-15-ci-runtime-timeout.md).
- **Supabase staging (`mcy-staging`; chưa có production, xem mục 3 #2):** migration áp tới `20261214074758` (kho bài Chút, 14/12); Edge `owner-control-plane` v56, `teacher-collaboration` v17 (K1, 15/12), các Edge khác theo biên nhận trong `docs/status/receipts/`. Công tắc DB **tắt**: lớp trực tuyến, kho bài Chút (chung), dùng thử sớm (`MCY_AI_EARLY_ACCESS_SOURCE`); **AI tắt**, chưa gọi nhà cung cấp thật. Thư Auth qua Resend, 13 mẫu (chỉ `password_changed` bật); redirect Auth 19 URL (gồm `.mcydebug`) không được ghi đè. CHƯA CHẠY: Edge bằng JWT thật theo vai, hai phiên song song.
- **Nội dung:** chương trình 7 ngày (C2) ở `main` (`38d2f19`, chỉ lưu trên máy, chưa thử máy thật). 51 bài video chưa có nhãn Chút nên kho rỗng. GV1: hồ sơ, ảnh, chứng chỉ đã duyệt; 59 mục chuyển sang GV1. `privacy.html` 0.7.
- **Nhánh/worktree (17/12):** `main` = `origin/main` = `18b1c8a`. Worktree: checkout chính (`claude/master-roadmap-p0`), `agent-a2975cf…` (CI), `agent-ae76aa1…` (doc-hygiene), và hai worktree **giữ có chủ đích**, mỗi cái 1 commit chưa gộp: `agent-a49d0fb…` (spec account-sync), `agent-ac27504…` (test an toàn Chút lớp 3). Nhánh tạm `mca/ext/job-20261216-*` của mca: Claude xử lý khi nhận.
- **Bằng chứng:** fixture không chứng minh RLS, ghi có xác thực hay thiết bị; mca chỉ giao theo giao thức mục 8.2 kế hoạch chủ.

## 5. Lỗi và ý tưởng còn mở
- **CI:** hai test đỏ phần 1/4 (P0-1); `test:chut-intent` đôi khi đỏ khi máy tải; 3 rehearsal đỏ ([backlog](plans/backlog/2026-12-03-red-rehearsals.md)); `content-hub.spec.ts:209` đã lỗi sẵn.
- `tests/mobile-runtime.spec.ts` "Carousel preserves momentum…" chập chờn trên Windows/Edge khi tải: sửa cần Owner cho đụng runtime (không làm yếu test).
- mca: job lỗi từng xoá worktree chưa commit (15/11): lấy diff ngay.
- Chưa kiểm máy thật: thẻ "Tuần này", màn chào. `minutes: 10` viết cứng ở `PracticeRoute` tới khi bật lớp 2. Gỡ vai GV chưa tự ghi lại manifest; tệp tài khoản bị xóa chỉ dọn khi Owner mở danh sách chờ; webp kho ảnh GV để sau.
- Cần xác minh: nhánh `claude/bulk-visibility-teacher-trust` (hiển thị hàng loạt) đã gộp `main` chưa; chưa thử trên staging.
- **Hồ sơ Play (18/12):** tính năng Góp ý trong app (`src/feedback/`, khách cũng gửi, giữ 12 tháng) chưa có trong `privacy.html` 0.7, Data safety Console (27/10) và `RC1_SCOPE`; Data safety Console cũng thiếu nhật ký buổi tập, bài đã lưu. Sửa cùng `privacy.html` 0.8 (P1-1) trước khi nộp Production; xem `PLAY_LISTING_PRODUCTION_1_0.vi.md` mục 0.
- **Kho rà soát/ý tưởng:** [product-ux-review](plans/backlog/product-ux-review-2026-11-29.md), [ux-audit](plans/backlog/ux-audit-2026-11-18.md), [teacher-workspace-v2](plans/backlog/teacher-workspace-v2-2026-11-29.md), [live-class-design](plans/backlog/live-class-design-2026-11-24.md), [chut-layer3-safety-gaps](plans/backlog/2026-12-04-chut-layer3-safety-gaps.md).
