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
| 3 | Công tắc "Chút dùng kho bài": bật khi vùng đủ 3 bài hay giữ danh sách cố định cho 1.0 | 5 p | 17/12 | P:master-roadmap-to-launch §6, P:chut-lesson-pool |
| 4 | Owner Day #1 (sau RC1): thử máy thật (iPhone iOS 15.8, Android, TalkBack nếu có); duyệt chữ đồng ý đo lường; nói "tải lên" cho RC1 | 45 p | khi có RC1 | P:master-roadmap-to-launch P1-0, P1-4 |
| 5 | Chữ cho 1.0: màn chào mới, chữ và nhóm clip cho gợi ý, chữ đồng ý đo lường (cần bản vẽ trước) | 30 p | 10/12 | P:master-roadmap-to-launch P1-1 |
| 6 | Đọc nguyên văn chữ mới trên Hôm nay (lát 0, ≤ 3 chạm) | 5 p | 16/11 | P:three-tap-guest-path |
| 7 | Owner Day #2 (bản cuối) + chấp nhận rủi ro pháp lý bằng văn bản; hồ sơ Play (listing, khai báo, tài khoản cho người duyệt Play) | 60 p | sau P2 | P:master-roadmap-to-launch P2-5 |
| 8 | Reset khóa upload; nhập và kiểm Data safety (YouTube, ảnh GV công khai, chứng chỉ, ảnh chia sẻ, đo lường) | 30 p | 3/12 | P:master-roadmap-to-launch P2-2, P:teacher-certificates-public |
| 9 | Thiếu bằng chứng iOS 15.0 hoặc TalkBack lúc ra mắt: chấp nhận bằng văn bản (ghi CHƯA CHẠY) | 5 p | 17/12 | P:master-roadmap-to-launch §11 |
| 10 | Cho phép riêng sửa tệp runtime bảo vệ (`styles.css` `100dvh`, `FlowStack.tsx` `inert`), chỉ khi thiết bị thật chứng minh cần | khi cần | 14/11 | B:ux-audit-2026-11-18 |
| 10a | RC1: chạy `scripts/play-release.ps1 -Build -VersionCode 10 -VersionName 1.0.8` (tự nhập mật khẩu khóa); duyệt `docs/release/RC1_SCOPE.vi.md`; nói "tải lên" khi sẵn sàng; cho biết Air1 Ultra chạy Android nào | 15 p | 17/12 | P:master-roadmap-to-launch §13.3 mục 2, S:RC1_SCOPE |
| 10c | (Tuỳ chọn) chạy `claude auth login` để mca dùng lại engine Claude; xoá tệp rác `D:\tmp_unit.log` | 2 p | 17/12 | P:master-roadmap-to-launch §13.2 mục 5 |
| 10d | Nội dung 1.0 (kiểm kê 18/12): đối chiếu trạng thái thật trong Content Hub (snapshot nói 49 video, bảng 11 nói 39 chờ); xác nhận ai quay và quyền 15 clip tối thiểu; duyệt chuyên môn và phụ đề cho 15 clip; quyết định đóng gói sẵn 15 hay 38 clip | 5–6 giờ | 18/12 | P:docs/status/CONTENT_ELIGIBILITY_2026-12-18.md |
| 10e | Backend B1 (kế hoạch 18/12): mở Dashboard xem 13 mục CHƯA XÁC NHẬN (gói Supabase và sao lưu/PITR, số project Free, Auth, tài khoản tester thật, Vercel); trả lời 13 câu mục 12 của kế hoạch; cho biết có tách được ngày nộp khỏi ngày phát hành trên Play Console | 45 p | 18/12 | P:backend-b1-cutover §12, §17 |
| 10f | Đo lường ẩn danh (P1-1, máy chủ cục bộ xong 18/12, chưa áp): trả lời Q1–Q5 và 7 sự kiện (có giữ `checkin_open/save` không); trần mỗi máy/ngày 200 hay 30–50; đồng ý hàm công khai thứ 3 `mcy-measure` (sửa `tests/invite-open.test.mjs`); sau đó duyệt bản vẽ đồng ý + màn đếm khi tôi vẽ xong trên canvas | 20 p | 18/12 | P:anonymous-measurement-p1-1 §13 |
| **B. Thử và duyệt trên Preview (workspace Owner/giảng viên)** | | | | |
| 11 | Tự duyệt 39 video + 2 khóa chờ (giới hạn 50 lượt/24 giờ; thử quá 20 bài); "Chuẩn hoá bài cũ" (38 bài) rồi duyệt từng bài; thử mời GV1 góp ý một bài | 30–60 p | 28/11 | P:owner-bulk-review-lessons-courses, P:review-limit-50-owner-list, P:mcy-content-share-and-standardise, P:transfer-lectures-to-teacher |
| 12 | Thử "Chọn nhiều bài" mời một GV và thu hồi; thẻ Giảng viên, mục "Cần Owner xử lý" | 15 p | 29/11 | P:bulk-share-for-comment, P:owner-workspace-w2 |
| 13 | Owner/GV1 thử "Bài video của tôi" (dán link YouTube), tạo khóa, "Việc của tôi", wizard 4 bước; GV1 thử trên máy tính bảng và iPhone iOS 15 thật | 30 p | 27/11 | P:teacher-authoring-s0, P:teacher-course-groups-s1, P:teacher-workspace-wave-a |
| 14 | GV1 gửi hồ sơ bằng "Lưu hồ sơ"; Owner duyệt hồ sơ GV còn lại (chờ từ 1/12), duyệt và bật một khóa của GV | 20 p | 1/12 | P:teacher-profile-wave-b |
| 15 | GV1 sửa và lưu một bài đọc rồi Owner duyệt; thử công tắc "chuyên gia đã thẩm định" bật/tắt | 15 p | 30/11 | P:teacher-editing-reading-units-guidance, P:course-expert-reviewed-switch |
| 16 | Chứng chỉ công khai: thử thật bằng phiên Owner/GV (tick, bản che, chép tệp, ảnh từ máy thật); hiển thị hàng loạt thử lô nhỏ (khi Owner yêu cầu) | 30 p | 2/12 | P:teacher-certificates-public, P:bulk-visibility |
| 17 | Mời GV1 và thử luồng giảng viên P0 bước 6–8 (nhánh tài khoản mới hoàn toàn chưa thử); đổi tên thật thành "GV1" ở 2 tài liệu cũ | 20 p | 26/11 | P:teacher-pilot |
| 18 | Xác nhận đồng bộ dữ liệu và đếm lượt mở link rủ bạn (X2b, Edge không JWT) | 15 p | 30/11 | P:dong-bo-du-lieu, P:x2-invite-open-count |
| 19 | Thử thẻ chia sẻ và link `/tap/*` qua Zalo, Messenger thật | 15 p | 29/11 | B:social-sharing-strategy-2026-11-29 |
| 20 | Đóng kế hoạch: trả lời "đóng" hoặc "giữ" từng nhóm trong danh sách riêng (mỗi dòng một bằng chứng) | 20 p | 17/12 | S:PLANS_AWAITING_CLOSE_2026-12-17 |
| **C. Chút, lớp online, người duyệt** | | | | |
| 21 | Phiếu từ dừng: điền mục 4 "Khai báo người duyệt"; chuyển phiếu trắng cho người duyệt (tài khoản A có 4 mục tới **27/12**); giữ 4 cụm "Sửa" là dừng tới khi có luồng hỏi lại?; hàng nút "Bỏ": bỏ cả ba hay một | 30 p | 10/12 | S:OWNER_QUESTIONS_2026-12-10 §A, B:named-reviewer-proposal |
| 22 | Trang `chut` trên canvas: "duyệt" hay sửa (R5 trước R2, chia sẻ/rủ bạn sau dừng sớm, "khoảng N phút"); AI11 bước 1 (AI chạy nền khi mở màn); bỏ nút "Chọn buổi từ danh mục đã duyệt"? | 20 p | 10/12 | S:OWNER_QUESTIONS_2026-12-10 §B, P:chut-l1-upgrade |
| 23 | Khai nhãn Chút cho 51 bài video (Owner + GV); K3–K5 khi kho có số liệu | nhiều giờ | 14/12 | P:chut-lesson-pool, P:chut-remaining-tasks |
| 24 | Lớp online (công tắc DB đang **tắt**): tự bật khi sẵn sàng; LC1b: địa chỉ gửi riêng Resend + dòng trong `privacy.html`; ký chữ pháp lý xóa tài khoản GV (LC3 Q10; Q5 = 7 ngày); thử LC0/LC3 trên staging | 60 p | 10/12 | S:OWNER_QUESTIONS_2026-12-10 §C–D, S:LC3_Q10_TEACHER_DELETION_COPY_DRAFT.vi, P:lc3-owner-content-list-and-q7 |
| 25 | Xác nhận mặc định QC của LC0 (hạn PT = buổi đầu + số buổi × 7 ngày, trần 120 ngày, GV hủy < 24 giờ bị chặn, Owner miễn hạn mức, xê dịch trong trần, GV có lớp xin xóa tài khoản) | 15 p | 3/12 | P:lc0-backend §12 |
| 26 | Nhãn "MCY tuyển chọn"; luật sư duyệt chữ dts-1 (Owner 3/12: chưa cần, rủi ro của Owner) | khi cần | 3/12 | P:editors-choice, B:dts1-text-vs-code-mismatches |
| **D. AI và trả phí (M3, đang khóa)** | | | | |
| 27 | AI: tên nhà cung cấp và link chính sách (2 `TODO-Owner` ở `src/chut/chutTextAssist.ts`); tự ghi bản duyệt 46 từ dừng; danh mục lớp 2; chữ đồng ý 3b + bản vẽ ô nhập; trả lời mục 16 tầng quyết định | 60 p | 6/12 | P:ai-decision-layer, P:ai-provider-gateway §12 |
| 28 | D0: rà nhãn 419 ca, chạy thật bằng khóa riêng, ngân sách AI (chỉ Owner); feed dọc (phương án C) cần kế hoạch riêng; duyệt ảnh AI; ≥ 5 bài AI đã duyệt; bật "ba chân chó" | nhiều giờ | 6/12 | S:AI_DECISION_D0_RUNBOOK.vi, P:ai-companion-direction |
| 29 | Trả phí F0–F4: pháp nhân bán, đối chiếu pháp lý, kiểm Play Console VN; người duyệt có tên (phương án B nội bộ chọn 10/12); mời người duyệt cần kế hoạch R3 | quyết định | 21/11 | B:paid-tier-ux-2026-11-18, B:reviewer-role-design |

## 4. Trạng thái hiện tại (sửa tại chỗ; AGENTS.md trỏ về mục này)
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
