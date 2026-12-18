<!-- plan-template v1 -->
# Kế hoạch — Rà soát PLAN ↔ source và kế hoạch hoàn thiện ứng dụng tới M1 (19/12/2026)

Trạng thái: **Owner duyệt (19/12/2026, chat): (1) duyệt kế hoạch, triển khai đầy đủ; (2) miễn đóng băng cho B12 gỡ AI khỏi client; (3) đồng ý B8 tham số hoá URL. Chưa có lệnh đẩy origin, áp migration, deploy, tải Play, bật công tắc, nâng gói Supabase: các việc đó vẫn cần yêu cầu riêng.** Mục 13 mục 5–6 (đóng 12 kế hoạch, bản vẽ MFA) chưa được Owner trả lời riêng: A5 chỉ liệt kê, A6 chỉ vẽ nháp. Lập **trước khi sửa code**; đây cũng là phiếu tiếp nhận (intake) theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md). Kiểm bằng `npm run check:plan plans/active/2026-12-19-completion-plan-m1.md`. Tài liệu này **bổ sung, không thay** [kế hoạch chủ 17/12](2026-12-17-master-roadmap-to-launch.md) (mốc M1–M3, đóng băng tính năng, B1, thứ tự 13.3 vẫn giữ nguyên): nó (a) sửa lại bức tranh hiện trạng theo source thật, (b) tách công việc còn lại thành các gói có người làm, mô hình và cổng chất lượng, (c) cho Claude điều phối sau khi Owner duyệt. Không sửa mã trong tài liệu này.

## 1. Mục tiêu
Owner 19/12: rà soát PLAN.md đối chiếu source, đánh giá hiện trạng (đã chạy / đang làm / chưa làm / lỗi tồn đọng), lập kế hoạch hoàn thiện chi tiết để duyệt; sau duyệt Claude làm PM, giao sub-agent chuyên trách: **code và bảo mật phức tạp → Opus 5.5; kiểm thử, sửa lỗi, viết nội dung → Sonnet 5.5**; mức effort theo độ khó từng việc (mục 8).

Mục tiêu sản phẩm không đổi: **M1 = ra mắt 1.0 công khai** (chỉ tiếng Việt, khách ≤ 3 chạm, tài khoản tuỳ chọn có đồng bộ, Chút theo luật, chương trình 7 ngày, đo ẩn danh có đồng ý, không AI, không thu phí). Đường găng vẫn là Closed testing ≥ 12 người × 14 ngày (ở Owner); phần việc của agent là **không để mã, backend, hồ sơ Play và bằng chứng chặn ngày nộp**.

## 2. Tiêu chí xong
- **Giai đoạn A (19–23/12) xong khi:** CI `main` xanh 2 run liên tiếp trên commit có sửa lỗi mirror (mục 3.1); `PLAN.md` khớp source (không còn các dòng lệch ở mục 3.2); `npm run check:quick` PASS.
- **Giai đoạn B (24/12–12/1) xong khi:** RC1 đã có AAB ký (Owner chạy script), dòng sổ #10; mã đo lường client + chữ đồng ý + `privacy.html` 0.8 qua rà soát độc lập và test; kế hoạch chuyển B1 có diễn tập khôi phục (phần ghi live chỉ khi Owner yêu cầu); MFA nhân sự có mã + test; RC2 dựng được từ một commit sạch, `check:ios15` PASS, CI xanh trên đúng commit đó.
- **Giai đoạn C (13–15/1) xong khi:** bảng thử máy thật của Owner Day #1 có PASS/FAIL/CHƯA CHẠY cho từng dòng; hồ sơ Play (listing, Data safety, tài khoản người duyệt) khớp mã; bản "sẵn sàng nội bộ 15/1" đóng băng (freeze) kèm băm SHA-256.
- Mỗi gói: lệnh kiểm của mức rủi ro (mục 10) PASS; R3 có rà soát độc lập bằng engine/ngữ cảnh khác; Claude xác minh trên sản phẩm thật, không suy từ báo cáo sub-agent.

## 3. Hiện trạng (đối chiếu PLAN.md với source, 19/12, HEAD `6d28fd7` = `origin/main`)

### 3.1 Phát hiện mới, PLAN chưa ghi hoặc ghi sai
| # | Phát hiện | Bằng chứng | Mức |
|---|---|---|---|
| N1 | **CI `main` đang ĐỎ** (2 run liên tiếp 18/12: `50282103396`, `50283889313`; run xanh gần nhất là `50276235327`). PLAN §2 P0-1 ghi "xanh" và §4 còn nói phần 1/4 đỏ: cả hai đều lỗi thời. Nguyên nhân: khi đóng 33 kế hoạch (aef0741), chú thích dòng 1 của `src/chut/chutIntentText.ts` đổi sang `plans/done/…` nhưng bản sao Edge `supabase/functions/_shared/chutIntentText.ts` vẫn `plans/active/…` → test mirror `tests/chut-intent-assistant.test.mjs:26` FAIL ở bước `test:unit`; 4 phần runtime đều xanh | `gh run view … --log-failed`; `grep` hai tệp | **Chặn phát hành** (quy tắc: CI đỏ thì không phát hành); sửa 1 dòng |
| N2 | **PLAN.md lệch source**: tiêu đề "cập nhật 17/12" trong khi nội dung đã tới 18/12 (cổng `check:plan` đọc ngày này); "main = origin/main = 18b1c8a" (thực: `6d28fd7`); P0-2 "main trước origin 14 commit, chưa đẩy" (đã đẩy); "plans-close đang chuyển" (đã xong 33 kế hoạch, `plans/active` còn 40 tệp); "66 migration" (local có 76 tệp tới `20261214074758` + 1 bản đo lường chưa áp, chưa đối chiếu với remote); dòng P1 ghi "⬜ bản vẽ canvas" trong khi §4 ghi Owner đã duyệt 4 board; "sau main hơn 850 commit" (nay 911); test đo lường "12" (thực 13) | `PLAN.md`; `git log`; `ls supabase/migrations` | Thấp, nhưng làm agent đọc sai trạng thái |
| N3 | **Edge gắn cứng project staging**: hằng `https://mhumbczqrzutdnraafhs.supabase.co` ở 6 tệp `_shared` (`aiGates`, `liveClasses`, `ownerControlPlane`, `practiceAssistant`, `teacherCollaboration`, `teacherControlPlane`). B1 giữ project này làm production nên chạy được; nhưng **project staging mới của B1 sẽ không bao giờ qua các cổng này**, nên rehearsal ở staging mới không kiểm được các mặt phẳng Owner/giảng viên/lớp/AI | `grep` các tệp trên; `supabase/README.md:48,175` | Cao với gói B1 (R3) |
| N4 | **Mã AI vẫn chạy ở client dù 1.0 "không AI"**: `PracticeCapabilityObserver` và `ChutTextCapabilityObserver` gọi Edge `mcy-ai-assistant` cho mọi người đã đăng nhập, `PracticeRoute` đẩy `aiFreeTierInvite`. Hiện **đóng-an-toàn** vì công tắc máy chủ tắt; nhưng chuỗi `[TODO-Owner: tên nhà cung cấp AI]` sẽ hiện ra người dùng nếu máy chủ trả `available:true` | `src/screens/practice/…`, `src/chut/chutTextAssist.ts:21–29`, `ChutTextBox.tsx:42` | Trung bình (bề mặt rủi ro không cần cho 1.0) |
| N5 | **Kiểm kê nội dung: 0 bài đạt "ĐỦ"** (38 clip, 14 bài đọc; thiếu hồ sơ quyền, phụ đề, duyệt chuyên môn trong kho; duyệt thật nằm ở staging). Manifest băm `content/yoga-library/manifest.json` (26/10) **lệch 10 tệp** so với hiện tại (không phải do CRLF) và không nằm trong CI | `docs/status/CONTENT_ELIGIBILITY_2026-12-18.md`; băm lại 169 mục | Cao với nội dung 1.0 (phụ thuộc Owner); thấp với manifest |
| N6 | **Rehearsal PGlite không chạy được ở checkout này** (`@electric-sql/pglite` thiếu trong `node_modules`; 50 tệp `*-rehearsal.cjs`, 53 tệp `.cjs` ngoài CI) → "18/18 PASS" của đo lường chưa tái lập được; cần dựng môi trường trước khi áp bất cứ migration nào | báo cáo sub-agent backend | Trung bình (R3 cần rehearsal) |
| N7 | **Script phát hành thiếu kiểm tiền điều kiện**: `play-release.ps1 -Build` không kiểm cây sạch, không kiểm CI xanh, không chạy `check:ios15`; `release-profile.json` còn 3 blocker cũ (Nilaza Free vs MagicpenDigital Pro); `RC1_SCOPE` ghi "856 commit" (nay 911); `OWNER_PACKET` còn trạng thái BLOCKED | `scripts/play-release.ps1`, `docs/release/*` | Trung bình (R3: chặn nhầm bản đỏ lên Play) |
| N8 | **Nợ nhỏ**: `AGENTS.md:34` liệt kê `src/journey/` (thư mục rỗng) và gọi `Prototype.tsx` (461 dòng), `JourneyScreen.tsx` (249) là "tệp nóng" (thực tế đã tách `screens/*`, `app/*`); `minutes: 10` là mặc định chết ở `app/state.tsx:8,44` và `JourneyRoute.tsx:29` (không phải ở `PracticeRoute`); chú thích sai "No UI uses it yet" ở `backend/feedbackClient.ts:1`; `index.previous.ts` (244 dòng) còn trong `mcy-ai-assistant`; 11 AAB + 3 APK thừa ở gốc repo (đã git-ignore) | các tệp trên | Thấp |

### 3.2 Bảng tính năng
| Nhóm | Đã chạy (có mã + test, theo source) | Đang làm / có mã nhưng tắt | Chưa phát triển |
|---|---|---|---|
| **Học viên lõi** | Hôm nay + Chút R1–R6 (`chut/chutRules.ts`), "Vì sao gợi ý này", chương trình 7 ngày (`PROGRAMME_ENABLED`, lưu máy), check-in + Journey + nhật ký khách, đồng bộ bài đã lưu & nhật ký buổi (`ACCOUNT_SYNC`, `PRACTICE_SYNC`), thẻ chia sẻ, link rủ bạn + đếm mở, góp ý trong app, thư viện/khóa/bài đọc, hồ sơ & xoá tài khoản | Chút dùng **kho bài** (công tắc máy chủ tắt; khi bật cần ≥3 bài có nhãn mỗi vùng, hiện 0/51 bài có nhãn); khung màn dừng/đau (danh sách 46 cụm "đề xuất, chờ người duyệt có tên": `CHUT_STOP_LIST_STATUS`) | **Đo lường phía client** (không có dòng mã nào gửi sự kiện); nhắc tập Android (không có plugin thông báo); nhịp tuần, link sâu từng bài; tiếng Anh sản xuất (chỉ DEV) |
| **Staff (Owner/GV)** | Kho nội dung bất biến + Owner khai, mời & vai GV, hồ sơ/ảnh/chứng chỉ GV công khai, chuyển bài, chia lô hiển thị, hàng chờ xoá, log chữ liên hệ, nhật ký thông báo (~70 tệp, 10,7k dòng) | Lớp trực tuyến (DB tắt, web-only, `liveApi.ts:8`), dùng thử sớm (tắt), cổng AI S0–S9 + 3 nhà cung cấp (tắt, ngân sách của Owner) | **MFA nhân sự** (P1-3: không có mã); màn đếm đo lường cho Owner |
| **Backend** | 76 migration tới `20261214074758`, 8 Edge đã triển khai, mẫu thư Resend (13), RLS/grant theo quy tắc, rehearsal PGlite | `mcy-measure` + migration đo lường **chỉ ở máy** (13 test handler PASS; chưa áp, chưa triển khai) | Production riêng + sao lưu/khôi phục (B1; Free chưa có PITR); tham số hoá URL project (N3) |
| **Phát hành** | Android 1.0.7 / versionCode 9 trên Internal (15/11), CI 4 phần × 629 test runtime, `check:ios15`, debug APK `1.0.8-mcydebug` dựng PASS | RC1 (versionCode 10) chờ Owner chạy script; hồ sơ Play, tester kit, RC1_SCOPE ở dạng nháp | Production Play, Vercel Production, iOS native (chưa build), bằng chứng iOS 15.0 / TalkBack / YouTube toàn màn hình |

### 3.3 Lỗi và nợ tồn đọng (hợp nhất PLAN §5 + phát hiện mới)
- **Chặn phát hành:** N1 (CI đỏ).
- **INC-001** mở: `100dvh` ở `src/styles.css`, 10 quy tắc `:has()`, 3 `@container`, `inert` ở `FlowStack.tsx`; chưa có bằng chứng iOS 15.0 (chỉ lời Owner iOS 15.8). **INC-003** (khôi phục phiên Android) chưa rõ gốc; **INC-005** (zoom khi focus ô nhập) sửa ở 1.0.7, chưa kiểm thiết bị.
- Test chập chờn: Carousel momentum (Windows/Edge; sửa cần Owner cho đụng runtime), `test:chut-intent` khi máy tải, 3 rehearsal đỏ (backlog 03/12), `content-hub.spec.ts:209`.
- Native chia sẻ/lưu ảnh **chưa từng chạy trên máy thật** (Android ≤12 có thể từ chối quyền "Lưu ảnh").
- Hồ sơ Play lệch mã: góp ý trong app, nhật ký buổi tập, bài đã lưu, nhật ký đồng ý, đo lường chưa có trong Data safety/`privacy.html` 0.7; `terms` 0.2.
- Việc chờ Owner (chuyển từ PLAN §3): tuyển tester, chạy RC1, duyệt RC1_SCOPE/tester kit/hồ sơ Play, trả lời mục 12 của `backend-b1-cutover`, đọc Dashboard (Billing/Auth/Vercel/Play), kiểm kê nội dung (ai quay, quyền, phụ đề, duyệt chuyên môn 15 clip tối thiểu), phiếu từ dừng + người duyệt A trước 27/12, ký chữ đồng ý đo lường (đang NHÁP) và privacy 0.8, Owner Day #1/#2, reset khóa upload.

## 4. Phạm vi sửa
- Tài liệu này: chỉ tệp kế hoạch (vùng Docs, **R0**). Khi thực thi, mỗi gói có kế hoạch con từ `plans/_TEMPLATE.md`; vùng chạm: Learner app (`src/screens`, `src/chut`, `src/backend`), Backend (`supabase/functions`, `supabase/migrations`), Staff (`src/staff`), Tooling (`scripts/`), Docs/brand, Tests.
- Mức rủi ro cao nhất khi thực thi: **R3** (đo lường/đồng ý, MFA nhân sự, chuyển backend production, phát hành Play), theo [review matrix](../../.claude/skills/mcy-change-review/references/review-matrix.md).
- Thiết kế (cổng [mcy-design-gate](../../.claude/skills/mcy-design-gate/SKILL.md)): đo lường dùng 4 board P1, P1b, P2, P1c đã được Owner duyệt 18/12 (chữ đồng ý vẫn NHÁP, cần Owner ký); **MFA nhân sự chưa có bản vẽ → vẽ trước, chờ duyệt**; gói gỡ AI ở client (WS-E) không đổi giao diện hiện thấy được (chỉ bỏ nhánh chỉ hiện khi máy chủ bật AI) nên xin miễn có điều kiện, Owner xác nhận.
- Hiện trạng: nhánh `claude/completion-plan-19-12` cắt từ `main` `6d28fd7`; chỉ `tmp/` chưa theo dõi; 2 worktree agent giữ có chủ đích (`agent-a49d0fb…` account-sync spec, `agent-ac27504…` test an toàn Chút lớp 3). Hành vi phải giữ: khách ≤ 3 chạm, đồng bộ bài đã lưu/nhật ký, link rủ bạn + `invite-open`, góp ý, mọi công tắc DB đang **tắt**.

## 5. Cố ý không đụng
- Đóng băng tính năng mới tới hết M1 (Owner 17/12). Lớp trực tuyến, AI, trả phí, X4–X5, N4, early access: giữ nguyên và **tắt**.
- Tệp runtime bảo vệ (`src/App.tsx`, `main.tsx`, `styles.css`, `src/mobile/`, `vite.config.ts`, `worker/index.js`, …): chỉ sửa khi **thiết bị thật chứng minh cần** và Owner đã cho phép riêng (18/12), mỗi lần ghi lý do + bằng chứng.
- Chữ "đã chốt", luật R1–R6 của Chút, nhãn Chút, danh sách từ dừng (do Owner/người duyệt), `content/` đã duyệt (băm = phiên bản duyệt), cổng iOS 15 (không nới), `analyse/` (bằng chứng đóng băng; lệch manifest chỉ ghi backlog).
- Không áp migration, không deploy Edge, không bật công tắc, không đẩy `origin`, không tải lên Play, không ghi dữ liệu live nếu Owner chưa yêu cầu **trong đúng gói đó**.

## 6. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| `supabase/functions/_shared/chutIntentText.ts` | 1 dòng chú thích (WS-A1) | Edge `mcy-ai-assistant` (chưa đổi hành vi); test mirror | `tests/chut-intent-assistant.test.mjs`; so sánh byte với `src/chut/chutIntentText.ts` |
| Client đo lường (`src/…` mới) | hàng đợi sự kiện, mã máy ẩn danh, sheet đồng ý, công tắc Hồ sơ | mọi màn gọi sự kiện; kho cục bộ; iOS 15 | `check:ios15`, test đơn vị + Playwright; mặc định **không gửi gì** tới khi đồng ý |
| `owner-control-plane` (tệp nóng) | nối 4 RPC đo lường (cấu hình, tổng hợp, xoá hết) | Owner workspace | 1 người ghi; Opus tự làm, không song song |
| Hằng URL project ở 6 tệp `_shared` | đọc từ biến môi trường/cấu hình cùng tên, **mặc định = giá trị hiện tại** | AI/lớp/Owner/GV (đang tắt hoặc chỉ Owner) | test giữ nguyên mặc định; thêm test "đúng project thì mở, sai project thì đóng" |
| Màn đăng nhập nhân sự (MFA) | thêm bước yếu tố 2 | Owner, GV1 | R3; có đường khôi phục Owner dự phòng; chưa bật tới khi Owner nói |
| `public/privacy.html` 0.8, `terms`, Data safety | chữ pháp lý | Play, người dùng | Owner ký chữ; `check:legal` |
| `scripts/play-release.ps1` | thêm kiểm tiền điều kiện | Owner khi dựng AAB | chỉ chặn thêm, không đổi khóa/ký; test khô |

Xét: giao diện/trợ năng (đo lường, MFA), dữ liệu/đồng ý (đo lường, privacy 0.8), vai trò (MFA), nội dung (kiểm kê), native (RC1/RC2), iOS 15 (mọi gói đụng client), quy trình (PLAN, plans).

## 7. Bảo mật
- Không bí mật trong tài liệu/chat/commit; mật khẩu khóa upload do Owner tự nhập; sau Production phải reset khóa (P2-2).
- Đo lường: bảng `private`, RLS bật, mọi quyền thu hồi, chỉ `service_role` EXECUTE, `security definer` + `search_path` rỗng, chặn thuộc tính ngoài danh sách, trần 40/10.000/500, không dữ liệu sức khỏe, không định danh; máy chủ **không chứng minh được đồng ý theo máy** (đã nêu trong đặc tả) → ghi trong chữ đồng ý và Data safety. Việc "IP trong log gateway: CHƯA KIỂM" phải kiểm trước khi nộp Data safety.
- MFA: yếu tố 2 bắt buộc cho vai nhân sự, kiểm `aal2` ở máy chủ (không chỉ UI), khôi phục có kiểm toán; kiểm quyền theo vai bằng test phủ định.
- Chuyển B1: không `supabase db push`; mỗi bước ghi live cần Owner duyệt riêng; dữ liệu tester giữ theo quyết định 18/12; kiểm quyền hiệu lực sau mỗi lần áp (kể cả `TRUNCATE`, `PUBLIC`).
- Bất kỳ thư viện mới (TOTP/MFA là của Supabase Auth; không thêm gói bên thứ ba nếu tránh được) phải nêu nguồn và chạy `npm audit`.

## 8. Các bước
Mô hình theo yêu cầu: **Opus 5.5** = code/bảo mật phức tạp; **Sonnet 5.5** = kiểm thử, sửa lỗi, nội dung. Effort: `low` việc cơ học rõ nguyên nhân, `medium` việc có phán đoán vừa, `high` thiết kế/R3, `xhigh` chỉ rà soát bảo mật R3 cuối. Mỗi dòng ghi rõ **Ai** = vai sub-agent; Claude (PM) xác minh cuối và tự giữ tệp nóng chung (`owner-control-plane`, `Prototype.tsx`).

### Giai đoạn A — Ổn định nền (19–23/12)
| Bước | Nội dung | Ai làm (model · effort) | Cỡ |
|---|---|---|---|
| A1 | Sửa mirror: đồng bộ chú thích `chutIntentText.ts` bản Edge; chạy `test:unit`; đẩy chỉ khi Owner yêu cầu; theo dõi 2 run xanh | `ci-fixer` (Sonnet 5.5 · low) | S |
| A2 | Làm mới `PLAN.md` theo N2 (tiêu đề ngày, HEAD, hàng P0-2/P1, xoá dòng CI cũ, số migration "76 tệp, chưa đối chiếu remote"); thêm N1, N3–N7 vào mục 5; cập nhật `AGENTS.md:34` (bỏ `src/journey/` rỗng, sửa mô tả tệp nóng) | `doc-hygiene` (Sonnet 5.5 · medium) | S |
| A3 | Dựng môi trường rehearsal (`npm ci` đủ PGlite), chạy lại `measure-rehearsal.cjs` và 3 rehearsal đỏ, ghi kết quả thật; tách "ngoài CI" thành danh sách có chủ | `qa-rehearsal` (Sonnet 5.5 · medium) | M |
| A4 | Dọn nhỏ: chú thích `feedbackClient.ts`, `index.previous.ts`, mặc định `minutes` chết; backlog cho lệch manifest `content/` (10 tệp) và 11 AAB thừa | `fixer` (Sonnet 5.5 · low) | S |
| A5 | Đóng/giữ kế hoạch: liệt kê 12 kế hoạch đã tick hết hộp; **chỉ chuyển sang `plans/done/` những cái Owner xác nhận** | `doc-hygiene` (Sonnet 5.5 · low) + Owner | S |
| A6 | Kế hoạch con + bản vẽ MFA nhân sự trên canvas (đợi Owner duyệt) | `design-mfa` (Sonnet 5.5 · high; bản vẽ) — Claude kiểm theo `mcy-design-gate` | M |

### Giai đoạn B — Đủ tính năng 1.0 (24/12–12/1)
| Bước | Nội dung | Ai làm (model · effort) | Cỡ |
|---|---|---|---|
| B1 | **RC1**: thêm kiểm tiền điều kiện vào `play-release.ps1` (cây sạch, `git archive HEAD` khớp commit đã CI xanh, `check:ios15` PASS) → Owner chạy `-Build` (tự nhập mật khẩu) → Claude kiểm AAB, ghi sổ dòng #10; **tải lên Play chỉ khi Owner nói** | `release-builder` (Opus 5.5 · medium) + Owner | M |
| B2 | Danh sách thử máy 45 phút cho RC1 gồm native chia sẻ/lưu ảnh (Android 13 trên Air1 Ultra; ≤12 cho "Lưu ảnh"), TalkBack nếu có | `qa-device` (Sonnet 5.5 · medium) | S |
| B3 | **Đo lường — client** (hàng đợi sự kiện bộ 7 tên, mã máy ngẫu nhiên, trần 40/ngày phía client, tắt/rút đồng ý + `forget`, không gửi khi chưa đồng ý, đường iOS 15) | `measure-client` (Opus 5.5 · high) | L |
| B4 | **Đo lường — sheet đồng ý + công tắc Hồ sơ** theo 4 board đã duyệt (sửa theo nguyên văn board), chuỗi vi mới ở `src/i18n/` | `measure-client` (Opus 5.5 · medium) | M |
| B5 | **Đo lường — màn đếm cho Owner**: nối 4 RPC vào `owner-control-plane` (tệp nóng, một người ghi) + panel `src/staff` | Claude/Opus 5.5 · high (tự làm) | M |
| B6 | Soạn nháp `privacy.html` 0.8, bảng Data safety cập nhật (nhật ký buổi, bài đã lưu, góp ý, đồng ý, đo lường, YouTube, ảnh GV), chữ đồng ý đo lường ("NHÁP", Owner ký) | `legal-copy` (Sonnet 5.5 · medium) | M |
| B7 | **Rà soát độc lập R3 đo lường** (ngữ cảnh mới, chỉ đọc diff + migration + Edge + client; kiểm quyền hiệu lực, đường từ chối, trần, quay vòng khóa) | `qc-independent` (Opus 5.5 · xhigh), thêm mca/Codex `second_opinion` | M |
| B8 | **Tham số hoá URL project** (N3) thành cấu hình có mặc định hiện tại + test hai chiều; điều kiện cho staging mới của B1 | `backend-param` (Opus 5.5 · high) | M |
| B9 | **B1 chuyển giao — chuẩn bị**: cập nhật kế hoạch theo 13 câu đã duyệt; script kiểm kê/dọn dữ liệu thử (chỉ đọc), kịch bản diễn tập khôi phục B; chờ Owner nâng Pro (Billing) để có sao lưu; **mọi bước ghi live chỉ khi Owner yêu cầu** | `backend-cutover` (Opus 5.5 · high) + Owner | L |
| B10 | **MFA nhân sự** sau khi bản vẽ được duyệt: đăng ký/đòi yếu tố 2 (Supabase Auth MFA), kiểm `aal2` ở các Edge nhân sự, khôi phục Owner dự phòng, test phủ định theo vai | `staff-mfa` (Opus 5.5 · high) | L |
| B11 | **Rà soát độc lập MFA** | `qc-independent` (Opus 5.5 · xhigh) | M |
| B12 | **Gỡ AI khỏi client 1.0** (N4): dừng các bộ quan sát năng lực và lời mời free-tier AI bằng hằng `AI_CLIENT_ENABLED=false`, xoá chuỗi `TODO-Owner` khỏi đường hiển thị; mã giữ nguyên cho M3; test "không gọi `mcy-ai-assistant` khi tắt". **Cần Owner xác nhận miễn đóng băng** | `ai-gate-client` (Opus 5.5 · medium) | S–M |
| B13 | Kiểm thử hồi quy: mở rộng/ổn định test (Carousel momentum chỉ báo, không làm yếu; `chut-intent` khi tải; 3 rehearsal đỏ), thêm spec cho luồng đo lường client và đồng ý | `qa-regression` (Sonnet 5.5 · medium) | M |
| B14 | **RC2** (đo lường + MFA + gỡ AI): dựng từ checkout sạch, `check:ios15`, CI xanh trên đúng commit, dòng sổ #11, freeze + SHA-256 | `release-builder` (Opus 5.5 · medium) + Owner chạy script | M |
| B15 | Nội dung và hồ sơ: hoàn thiện `PLAY_LISTING_PRODUCTION_1_0`, `OWNER_PACKET`, tester kit (thêm bài đăng theo kênh, bảng theo dõi), bản "việc Owner phải làm cho 15 clip tối thiểu" gói gọn 1 trang; cập nhật `release-profile.json` và `RC1_SCOPE` | `content-writer` (Sonnet 5.5 · medium) | M |

### Giai đoạn C — Cổng sẵn sàng nội bộ (13–15/1)
| Bước | Nội dung | Ai làm | Cỡ |
|---|---|---|---|
| C1 | Owner Day #1 (≤ 60 phút): thử RC1/RC2 theo B2, duyệt chữ đồng ý, ký privacy 0.8, trả lời câu B1 còn lại | Owner | — |
| C2 | Sửa lỗi từ Owner Day #1; freeze lần cuối | `fixer` (Sonnet 5.5 · medium) + QC | M |
| C3 | Bản báo cáo sẵn sàng (7 đề mục AGENTS) kèm bảng PASS/FAIL/CHƯA CHẠY | Claude | S |

### Giai đoạn 2–4 (giữ theo kế hoạch chủ 17/12, mở khi Owner đủ 12 tester)
P2-1 → P2-6 (Closed testing, reset khóa, chuyển backend, Vercel Production, Owner Day #2, phát hành bậc). M2 (nhắc tập Android, nhịp tuần, link sâu, bài dài GV1) và M3 (trả phí, lớp online, AI thành viên) **không bắt đầu trước M1**; sẽ lập kế hoạch con riêng khi mở.

### Điều phối (Claude làm PM)
- **Bảng điều hành** sống trong `PLAN.md`, thay tại chỗ; mỗi tuần 1 trang: gói, người làm, %, việc chờ Owner (≤ 10), rủi ro, việc giao mca.
- **Cổng vào gói:** kế hoạch con từ mẫu + cổng thiết kế nếu người dùng thấy. **Cổng ra:** cổng của mức rủi ro (mục 10), rà soát độc lập với R3, Claude tự xác minh, `PLAN.md` cập nhật cùng nhánh, gộp `main` bằng `--no-ff`, dọn nhánh/worktree cùng phiên. Không gộp nhánh sub-agent khi chưa xem diff.
- **Song song an toàn:** một người ghi trên tệp nóng; B3/B4 (client) và B8/B9 (backend) chạy song song vì khác vùng; B5 chờ B3. Sub-agent ghi trong worktree riêng, không chạm file ngoài danh sách.
- **mca/Codex** chỉ cho rà soát độc lập, quét, nội dung, không nằm trên đường găng (giao thức mục 8.2 kế hoạch chủ); kiểm `get_usage` trước khi giao; sau 10 phút không tiến triển thì dựng sub-agent thay.
- **Quy tắc dừng:** CI `main` đỏ → dừng phát hành; một gói trễ > 30% hoặc gặp rủi ro cao → báo Owner trong phiên đó.

## 9. Cách thử
1. Đọc mục 3 (hiện trạng) và mục 8 (các bước); trả lời mục 12.
2. Sau A1–A2: mở trang Actions của repo, thấy run `main` xanh; mở `PLAN.md` thấy ngày và commit đúng.
3. Sau B1: Owner chạy script RC1 trong PowerShell, báo lại để Claude kiểm AAB.
4. Sau B3–B5: trên bản Preview, bật/tắt đo lường trong Hồ sơ; Owner xem màn đếm (số tổng hợp, dưới 10 mẫu chỉ hiện số đếm) — chỉ sau khi Owner yêu cầu áp lên staging.
5. Owner Day #1: thử theo danh sách B2, ghi PASS/FAIL cho từng dòng.

## 10. Lệnh kiểm
- Mỗi lần sửa: `npm run check:quick`.
- Trước nhận gói: `npm run test:unit`; có động đến client: `npm run check:ios15` (bản dựng + quét) và spec Playwright liên quan (`MCY_PLAYWRIGHT_CHANNEL=msedge`, `--timeout=90000`); toàn bộ `test:runtime` trên CI.
- R3 đo lường/MFA/B1: rehearsal PGlite (sau A3), đọc lại quyền hiệu lực trên staging **chỉ khi Owner yêu cầu**, test phủ định theo vai/anon, rà soát độc lập.
- Sau mỗi lần đẩy: `gh run list --branch main` đến khi 2 run liên tiếp `success`.
- Tài liệu này: `npm run check:plan plans/active/2026-12-19-completion-plan-m1.md`.
- Thiết bị thật (iOS 15.0, TalkBack, YouTube toàn màn hình, Safari, native chia sẻ): ghi **CHƯA CHẠY** cho tới khi Owner thử.

## 11. Hoàn tác
- Tài liệu: `git revert` commit kế hoạch.
- Đo lường: công tắc `private.mcy_measure_config.enabled` = tắt, `owner_purge_all`; client không gửi khi chưa đồng ý; `git revert` migration chưa áp = chưa có gì để hoàn.
- MFA: bật theo vai bằng cờ cấu hình; đường khôi phục Owner dự phòng; không buộc cho tới khi Owner nói.
- Gỡ AI client: hằng `AI_CLIENT_ENABLED` quay về `true` ở M3.
- Bản Play: sửa bằng bản `versionCode` cao hơn (Play không quay lại bản cũ); backend giữ tương thích khách cũ.
- B1: diễn tập khôi phục trước khi chuyển; công tắc tắt.

## 12. Rủi ro còn lại
- Ngày ra mắt phụ thuộc **số tester Owner tuyển được** (đường găng); mã không rút ngắn được. Ước tính ngày là của agent, chưa đối chiếu giờ thực tế.
- Phụ thuộc Owner dày ở tuần Tết: tuyển tester, chạy RC1, ký chữ đồng ý, Owner Day #1, nâng gói Supabase Pro, khai báo/quyền 15 clip tối thiểu, người duyệt từ dừng. Trễ một mục trong số này làm trễ cả chuỗi.
- Nội dung 1.0 có thể không đủ điều kiện công khai (0/38 clip "ĐỦ" theo kho) → có thể phải cắt phạm vi xuống 15 clip tối thiểu.
- Số migration remote chưa đối chiếu (66 theo PLAN vs 76 tệp local); phải đối chiếu **chỉ đọc** trước khi áp bất cứ gì.
- Native chia sẻ/lưu ảnh chưa từng chạy trên máy thật; iOS 15.0, TalkBack, Safari, YouTube toàn màn hình chưa có bằng chứng; INC-001 còn 4 mục mở.
- Đo lường không chứng minh đồng ý theo từng máy ở máy chủ; "IP trong log gateway" chưa kiểm.
- Hạn mức engine/mca có thể đổi giữa chừng; có dự phòng bằng sub-agent.
- B12 (gỡ AI client) cần Owner miễn đóng băng; nếu không miễn thì bề mặt rủi ro N4 vẫn còn, ở trạng thái đóng-an-toàn.

## 13. Cần duyệt
1. **Duyệt kế hoạch** mục 8 (A → B → C) và mô hình/effort theo từng bước; PM = Claude.
2. **Cho phép bắt đầu ngay Giai đoạn A** (A1–A5: sửa 1 dòng, làm mới tài liệu, dựng rehearsal, dọn nhỏ), commit cục bộ trên nhánh riêng; **đẩy `origin/main` cần Owner yêu cầu riêng** (cần để CI xanh có hiệu lực).
3. **B12 gỡ AI khỏi client 1.0**: miễn đóng băng có điều kiện? (đề xuất: có).
4. **B8 tham số hoá URL project**: đồng ý làm trước khi có staging mới của B1? (đề xuất: có).
5. **A5**: Owner xác nhận từng kế hoạch trong danh sách 12 cái đã tick hết hộp được đóng.
6. **A6/B10 MFA**: cho vẽ bản vẽ trên canvas trước; bản vẽ đợi Owner duyệt.
7. Thao tác ra ngoài **chưa được phép** bởi tài liệu này: đẩy `main`, áp migration/deploy Edge, bật công tắc, tải lên Play, ghi dữ liệu live, nâng gói Supabase.

## Progress
- [x] 1 Đọc PLAN.md, kế hoạch chủ, TASK_LIFECYCLE, skill `mcy-change-review` (19/12)
- [x] 2 Đối chiếu source bằng 3 sub-agent chỉ-đọc (học viên, backend/staff, phát hành/CI/nội dung) + kiểm CI thật (19/12)
- [x] 3 Lập kế hoạch (tài liệu này)
- [x] 4 Owner duyệt mục 13 (19/12: mục 1–4; mục 5 và 6 còn mở)
- [ ] 5 Giai đoạn A → B → C theo mục 8
