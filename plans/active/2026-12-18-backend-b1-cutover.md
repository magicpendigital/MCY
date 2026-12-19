<!-- plan-template v1 -->
# Kế hoạch — R3 chuyển giao backend production theo phương án B1 (giữ `mcy-staging` làm production, dựng staging mới)

Trạng thái: **chờ duyệt (18/12/2026)**. Chỉ là tài liệu: chưa đọc, chưa ghi bất kỳ dịch vụ thật nào (Supabase, Vercel, Play). Lập **trước khi sửa code**; đây cũng là phiếu tiếp nhận (intake) theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md). Kiểm bằng `npm run check:plan plans/active/2026-12-18-backend-b1-cutover.md`. Khi xong, cập nhật `PLAN.md`. Thuộc gói P1-2 / P2-3 của [kế hoạch chủ](2026-12-17-master-roadmap-to-launch.md) (mục 4.4, 5, 13).

## 1. Mục tiêu
Owner đã duyệt 17/12/2026: **B1** = giữ project Supabase hiện tại (`mcy-staging`, ref `mhumbczqrzutdnraafhs`) làm **production** sau khi dọn dữ liệu thử và diễn tập sao lưu/khôi phục; tạo **project mới** làm staging cho rehearsal. Ngày nộp Production của Play là T + 14 (T = ngày đủ 12 tester); **chuyển giao phải xong trước ngày nộp**. Tester Closed testing đang và sẽ dùng chính project này nên không được làm mất tài khoản/dữ liệu thật của họ.

> **Owner 19/12/2026 (chat): hoãn nâng Pro và sao lưu; chỉ làm khi app đạt ≥ 1000 người dùng/ngày.** Hệ quả cho kế hoạch này: các bước phụ thuộc sao lưu (L7, L10 và mọi bước XÓA dữ liệu ở project hiện tại) **không được chạy** cho tới khi Owner chọn phương án thay (ví dụ chỉ chuyển giao không xóa, hoặc xuất dữ liệu bằng công cụ khác) hoặc chấp nhận rủi ro mất dữ liệu bằng lời riêng. Mọi bước ghi live vẫn cần lệnh riêng của Owner.

Tóm tắt để Owner đọc nhanh:
- Vì B1 giữ nguyên địa chỉ máy chủ, **app Android của tester không phải cài lại và không bị đăng xuất** (chứng minh bằng mã ở mục 13 phần F). Phần việc thật là: dọn tài khoản thử, chứng minh khôi phục được, dựng staging mới, đổi cách web Production đọc cấu hình, và đổi mọi chỗ trong mã/tài liệu đang coi project này là "staging".
- Có **5 điều bất ngờ** trong mã (mục 5.2) cần xử lý, quan trọng nhất: các Edge function chỉ chạy khi địa chỉ máy chủ đúng bằng một chuỗi viết cứng của project hiện tại, nên **staging mới sẽ không mở được workspace Owner/giảng viên** nếu không sửa mã (sub-plan R3 riêng).
- Việc cần Owner làm ngay (trước 24/12): mở Dashboard xem 9 chỗ ở mục 17 và trả lời các câu ở mục 12.

## 2. Tiêu chí xong
- **Staging mới** chạy: chuỗi migration đã áp, 8 Edge đã triển khai, Auth/SMTP/redirect/mẫu thư/bucket/công tắc đúng theo bảng mục 14, bản "dấu vân tay" lược đồ (mục 15, truy vấn D1) **khớp** production; Owner/giảng viên đăng nhập thử được workspace trên staging mới.
- **Diễn tập khôi phục** PASS: số hàng từng bảng, RLS/grant, Bucket, Edge, đăng nhập thử đều khớp theo tiêu chí đo được ở mục 16 (diễn tập A bắt buộc; B nếu Owner đồng ý).
- **Production sạch**: mọi tài khoản/dữ liệu tổng hợp trong danh sách Owner duyệt đã xóa, đọc lại bằng đếm trước/sau khớp từng dòng; **không** xóa dữ liệu thật của tester; Owner, GV1, tài khoản người duyệt Play còn nguyên.
- **Web Production** đọc đúng project production; web Preview/CI/script/`.env.local` trỏ staging mới; không script ghi nào còn chạy được nhầm vào production.
- Mã và tài liệu không còn gọi project này là "staging" (danh sách mục 13 phần G), Edge chạy được ở cả hai project theo bảng cho phép rõ ràng, cổng AI vẫn **đóng** ở production.
- **Mốc:** xong và có biên nhận trước **S-3** (S = ngày nộp Production; mục 18); không có thay đổi backend từ S-1 tới hết đợt theo dõi sau phát hành.
- Lệnh kiểm chạy xanh: mục 10.

## 3. Phạm vi sửa
- **Tài liệu này (R0):** chỉ tạo `plans/active/2026-12-18-backend-b1-cutover.md`. Không sửa `PLAN.md`, không sửa mã.
- **Khi thực thi (mỗi gói có kế hoạch con và yêu cầu riêng của Owner):** vùng Backend (`supabase/functions/_shared/*`), Tooling (`scripts/*`, guard chống ghi nhầm production, bản kê chuỗi migration và rehearsal đầy đủ), Tests (33 tệp đang chứa ref), Docs (`docs/release/*`, `AGENTS.md`, skill `mcy-supabase-rollout`), cấu hình ngoài (Supabase Dashboard, Vercel) do Owner/Claude theo bảng mục 14.
- Mức rủi ro cao nhất: **R3** khi thực thi (backend production, dữ liệu người dùng thật, xóa dữ liệu, đổi cấu hình Auth), theo [review matrix](../../.claude/skills/mcy-change-review/references/review-matrix.md). Cần rehearsal PGlite, đọc lại quyền hiệu lực, rà soát độc lập bằng engine khác.
- Thiết kế (cổng [mcy-design-gate](../../.claude/skills/mcy-design-gate/SKILL.md)): **miễn** cho kế hoạch này (không đổi gì học viên thấy). Chữ trên màn staff có chữ "staging" (mục 13 phần G) là nhãn nội bộ; nếu Owner muốn đổi chữ, đi qua cổng thiết kế riêng.
- Hiện trạng: nhánh `worktree-agent-add9eb3ea4a1f9069` cắt từ `main` `9ffa0d4`; cây sạch; tệp dở của người khác: không. Hành vi phải giữ: web Preview và Closed testing hiện chạy bình thường trên `mcy-staging`; mọi công tắc DB đang **tắt** phải giữ tắt.

## 4. Cố ý không đụng
- **Không** `supabase db push`, không áp migration, không deploy Edge, không ghi dữ liệu live, không gọi Supabase/Vercel/Play (kể cả đọc) trong bước lập kế hoạch này.
- **Không** đọc hay ghi bí mật và `.env*`; không chép giá trị khóa/biến; chỉ liệt kê **tên**.
- Không sửa tệp runtime bảo vệ; không đổi chữ "đã chốt".
- Không đụng migration đã áp (tên tệp đã khớp phiên bản từ xa; thân tệp là bằng chứng nguồn gốc). Tệp `20261003031137_limit_my_consent_events.sql` **cố ý chưa áp** trên project hiện tại: giữ nguyên, **không** áp lên staging mới (mục 5.2 điểm 2).
- Không đụng bản `production` (nhánh Vercel đỗ) và `origin/codex-mcy-p1-preview`: không push (AGENTS.md).
- Không làm thêm tính năng mới trước M1 (đóng băng đã duyệt 17/12); mọi sửa mã ở đây chỉ phục vụ tách môi trường.
- Biên nhận cũ trong `docs/status/receipts/` và phần mở đầu migration ("APPLIED to mcy-staging…") là **lịch sử**: không sửa lại chữ "staging" ở đó.

## 5. Ảnh hưởng

### 5.1 Bảng ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| App Android Closed testing (RC1/RC2) | **Không đổi** địa chỉ, khóa công khai, khóa lưu phiên | Tester đã đăng nhập giữ phiên; không cần cập nhật app | Địa chỉ lấy lúc dựng từ `VITE_SUPABASE_URL` (`src/backend/supabase.ts:10`); khóa lưu phiên suy từ tên máy chủ (`supabase.ts:12-19`); không có địa chỉ cứng trong `android/app/src`, `ios`, `capacitor.config.ts` (đã tìm 18/12) |
| Dữ liệu tester (tài khoản, check-in, bài đã lưu, đồng ý, ý kiến) | Giữ nguyên (khuyến nghị) | Tester thật | Mục 6; chỉ xóa theo danh sách Owner duyệt từng dòng |
| Web `motchutyoga.magicpendigital.com` | Từ "Preview nhánh `main`" sang "Production" với biến riêng | Người dùng web, Auth callback, ba trang pháp lý | Biến `VITE_*` được **nhúng lúc dựng** nên không thể "promote" bản Preview sang Production (mục 13 phần B) |
| Edge function (8) | Sửa chuỗi cho phép địa chỉ máy chủ (R3), cổng AI đổi sang ref staging mới | Owner/GV workspace, lớp học, AI (đang tắt) | Mục 5.2 điểm 1; 6 tệp `_shared` chứa ref |
| Script/CI/máy Owner | Đổi đích sang staging mới; thêm chặn ghi nhầm production | Rehearsal, test sống, upload ảnh | 18 tệp `scripts/` (không tính `archive/`) và 33 tệp `tests/` chứa ref (mục 13 phần G) |
| Auth (Site URL, 19 redirect, SMTP Resend, 13 mẫu thư) | Giữ nguyên ở production; dựng bản tương đương ở staging mới | Đăng nhập email, mã một lần, mật khẩu người duyệt Play | `AGENTS.md` (không ghi đè bằng bản cũ); `supabase/config.toml` **không** khai báo danh sách redirect (không có `additional_redirect_urls`) nên không thể dựng lại từ repo |
| Tài khoản người duyệt Play (email + mật khẩu) | Phải **còn nguyên** sau khi dọn | Play Console "Quyền truy cập ứng dụng" | `docs/release/REVIEWER_ACCOUNT.vi.md` |
| Lệnh `supabase config push` từ `supabase/config.toml` | **Không dùng cho production** (chỉ khai báo mẫu thư/hàm, sẽ đụng thuộc tính khác) | Cấu hình Auth đang chạy | Biên nhận K1 (30/11) dùng thư mục tạm chỉ khai báo đúng một thuộc tính |
| Tài liệu điều hành, skill, `release-profile.json` | Đổi vai trò staging → production | Mọi agent | Mục 13 phần G; `check:plan`, `skills-integrity.test.mjs` |

Đã xét và loại trừ: giao diện học viên (không đổi), `src/styles.css`/`FlowStack.tsx`/runtime bảo vệ (không đụng), iOS 15 (không sửa mã client; chỉ **nếu** sau này đổi chuỗi trong `src/staff/` thì chạy `check:ios15`), nội dung đã duyệt (hash là phiên bản duyệt, không sửa), AI (giữ tắt).

### 5.2 Năm phát hiện từ mã (đã đọc, có tệp:dòng)
1. **Edge chỉ mở khi địa chỉ máy chủ = chuỗi viết cứng của project hiện tại.** `supabase/functions/_shared/ownerControlPlane.ts:65` (so sánh ở `:86` → trả 404 `workspace_not_available`; còn `:173` cho danh sách model); `teacherControlPlane.ts:53` (so ở `:247` → 404 `teacher_workspace_unavailable`); `teacherCollaboration.ts:41` và `liveClasses.ts:14,18` (→ 404 `collaboration_unavailable`); `aiGates.ts:14,18`; `practiceAssistant.ts:45` (so ở `:343`); `chutIntentAssistant.ts:8,60` (dùng lại hằng của `practiceAssistant.ts`). Hệ quả: với B1 production **vẫn chạy** (cùng địa chỉ), nhưng **staging mới không mở được workspace Owner/giảng viên/lớp học** cho tới khi sửa mã. Đề xuất sub-plan R3: một bảng cho phép chung có hai mục (production, staging mới) cho workspace/giảng viên/lớp học; **cổng AI trỏ riêng vào ref staging mới** để production luôn trả 404 cho AI (hiện sau B1 chính production lại thỏa điều kiện "đúng địa chỉ staging" của cổng AI; AI vẫn tắt nhờ cờ và cấu hình, nhưng bảo vệ theo địa chỉ sẽ bị đảo nghĩa nếu không sửa). **Cập nhật 19/12:** mã đã tham số hóa đúng theo đề xuất này (hai biến, không đặt = địa chỉ cũ), **chưa triển khai**; việc Owner đặt biến ở mục 14.1.
2. **Staging mới không dựng được bằng "áp theo thứ tự tên tệp".** Thư mục có **76** tệp `.sql` nhưng `20261003031137_limit_my_consent_events.sql` **cố ý chưa áp** trên project hiện tại; các migration chuỗi AI có guard md5 gắn vào thân hàm đồng ý **khi chưa có** tệp đó (`tests/support/pglite-chain.cjs:21-33`); thứ tự thật trên project hiện tại khác thứ tự tên (`pglite-chain.cjs:13-15`: nội dung duyệt `20261010113419` áp trước bản ghi check-in `20261002120000`). Ngoài ra tệp `supabase/rejected-migrations/20261005004000…` không bao giờ áp. Con số kỳ vọng trên project hiện tại: **75** bản trong sổ (76 trừ 1 tệp cố ý bỏ; cộng dồn từ biên nhận: 56 tại 5/12, +5 chuỗi AI, rồi các đợt đến `20261214074758`) — **CHƯA XÁC NHẬN**, cần `list_migrations` đọc-chỉ. Chưa có rehearsal nào chạy cả chuỗi từ đầu tới `20261214074758` trong một lần (bộ dùng chung dừng ở `20261030063252`; các rehearsal sau nối thêm từng tệp) — phải làm trước khi áp lên staging mới.
3. **Script và test sống sẽ trỏ vào production sau B1.** 18 tệp `scripts/` (ngoài `archive/`) gắn cứng ref, trong đó ít nhất `test-owner-live-save-roundtrip.mjs`, `upload-reading-preview-media.mjs` và các `test-*-actor-matrix.mjs` dùng token tài khoản thử và có thể ghi; `scripts/setup-staging-actor-tokens.ps1` tạo token cho 5 vai (learner A/B, teacher, reviewer, owner). Máy Owner: `.env.local` đang chứa địa chỉ project này (không đọc tệp; suy từ `.env.example` và `AGENTS.md`), nên `npm run dev` sau B1 sẽ ghi vào production nếu không đổi.
4. **Biến Vercel đang ở phạm vi Preview gắn nhánh `main`, tên miền gắn nhánh `main`, Production Branch là nhánh đỗ `production` (prototype tháng 9)** (bằng chứng: `docs/status/PLAN_ARCHIVE_2026-12-17.md` dòng 76, `plans/done/2026-11-13-repo-restructure.md` bước 4). Đổi phạm vi sai thứ tự sẽ làm **web đang phục vụ tester** đổi backend (mục 13 phần B).
5. **Dữ liệu tổng hợp có thật trên project này**, không chỉ bản ghi tay: hai tài khoản dùng một lần Learner A/B của thử nghiệm native 13–14/10 (nhận diện bằng băm SHA-256 của mã người dùng trong `scripts/sql/native-trial-progress-readback.sql`), các tài khoản/token thử cho 5 vai, tài khoản người duyệt Play, và nội dung/chương trình/lớp thử của Owner và GV1. Đồng thời **tài khoản người duyệt Play phải được giữ** (mục 6).

## 6. Hệ quả với tester đang dùng và đề xuất xử lý dữ liệu

### 6.1 Hiện trạng (suy từ repo)
Khách dùng app **không có tài khoản** (dữ liệu nằm trên máy). Chỉ ai tạo tài khoản mới có dòng trên máy chủ: hồ sơ, đồng ý (`private.consent_events`), nhật ký buổi (`private.practice_entries`), bài đã lưu (`private.saved_lessons`), lựa chọn đồng bộ, check-in và quan sát (nếu có đồng ý sức khỏe), ý kiến (`private.mcy_feedback`), thành viên chương trình dùng thử sớm. **Số tester có tài khoản và có bao nhiêu dòng: CHƯA XÁC NHẬN — cần chạy truy vấn D2/D5 ở mục 15 sau khi Owner cho phép đọc.** Mọi dòng của người dùng xóa theo `auth.users` bằng khóa ngoại `on delete cascade` (xem `delete_my_account`: `supabase/migrations/20261023171210_delete_my_account.sql:1-4`).

### 6.2 Ba lựa chọn
| Lựa chọn | Nội dung | Ưu | Nhược |
|---|---|---|---|
| **A (khuyến nghị)** | Giữ toàn bộ dữ liệu của tester thật; chỉ xóa tài khoản/dữ liệu tổng hợp **do Owner chỉ định từng dòng** | Không mất gì của người đang giúp Owner; không làm tester rời Closed testing; đúng nguyên tắc "không xóa dữ liệu thật" | Cần danh sách giữ/xóa chính xác; dữ liệu tester nhập dưới chữ đồng ý "review" (không phải pháp lý) vẫn ở lại — xử lý bằng việc **nâng phiên bản đồng ý** khi ra mắt (app hỏi lại khi phiên bản đổi: `AGENTS.md`, mục Consent) |
| B | Xóa sạch mọi tài khoản trước ngày mở công khai | Production trắng | Tester mất nhật ký, phải đăng nhập lại; có thể bỏ Closed testing đúng lúc đồng hồ 14 ngày cần giữ ≥ 12 người; không cần thiết vì dữ liệu tester vốn là dữ liệu người dùng thật |
| C | Giữ dữ liệu, nhưng **hỏi lại đồng ý** ở lần mở app đầu sau cập nhật | An toàn pháp lý hơn | Gần như đã xảy ra tự nhiên với A khi phiên bản chữ đồng ý đổi (bản `privacy.html` 0.8 cùng gói đo lường); không cần thao tác riêng |

**Đề xuất: A (kèm C tự nhiên).** Không xóa theo mẫu tên hay theo thời gian: **chỉ xóa tài khoản có trong danh sách Owner đã duyệt**; mặc định mọi tài khoản chưa xác nhận là **giữ**.

### 6.3 Việc Owner lưu ý cho tester
- Không cần cập nhật app; địa chỉ và khóa phiên không đổi.
- Không có thời gian ngừng dịch vụ dự kiến cho học viên. Chỉ có hai việc chạm vào production: xóa tài khoản thử (mục 15) và triển khai lại Edge (vài giây mỗi hàm). Cửa sổ chuyển giao ở mục 14. Nếu tester thấy đăng xuất bất ngờ thì đăng nhập lại bằng email như thường.

**Bản nháp thông báo (Zalo/nhóm tester; Owner sửa và tự gửi):**
> Gửi các bạn đang thử Một chút yoga: từ [ngày] đến [ngày], nhóm kỹ thuật dọn lại phần máy chủ để chuẩn bị mở cho mọi người. **Tài khoản và nhật ký của bạn được giữ nguyên, bạn không cần cài lại hay cập nhật gì.** Trong khoảng [giờ]–[giờ] ngày [ngày], app có thể báo lỗi kết nối vài phút; nếu bị hỏi đăng nhập lại, bạn nhập email như mọi lần. Nếu gặp lỗi lạ sau thời gian đó, bạn nhắn mình kèm ảnh chụp màn hình. Cảm ơn bạn đã thử cùng mình.

**Nếu Owner chọn B (không khuyến nghị)** cần thêm thông báo trước ít nhất 7 ngày, cho tester cơ hội xuất/ghi lại nhật ký, và không làm trong lúc đồng hồ 14 ngày đang chạy.

## 7. Bảo mật
- Không bí mật nào được ghi trong tài liệu này: chỉ **tên** biến/secret. Giá trị khóa dịch vụ, mật khẩu cơ sở dữ liệu, mật khẩu khóa upload, khóa Resend, khóa nhà cung cấp AI: Owner tự nhập ở Dashboard; Claude không đọc, không in, không lưu.
- Production là nơi có dữ liệu người dùng thật (có thể gồm dữ liệu sức khỏe tự báo cáo của tester). Mọi truy vấn trong mục 15 xuất **tối thiểu**: không email đầy đủ, không ghi chú, không nội dung check-in; chỉ đếm, mã rút gọn và tên miền email. Email đầy đủ chỉ Owner xem trong Dashboard để phân loại.
- Diễn tập khôi phục bản B (dữ liệu thật vào project tạm) **mâu thuẫn quy tắc "không chép dữ liệu thật sang staging"** (`docs/release/OWNER_PACKET.vi.md`); chỉ làm khi Owner cho **ngoại lệ ghi rõ**, project tạm coi như production (quyền truy cập như production, không triển khai Edge, không gửi thư, xóa trong ngày, ghi biên nhận).
- Staging mới **không** dùng khóa dịch vụ/khóa Resend/hash secret của production; Auth SMTP của staging mới chỉ gửi tới hộp thư Owner (dùng bộ gửi mặc định hoặc Resend khóa riêng giới hạn); mời giảng viên (`MCY_TEACHER_INVITES_ENABLED`) để **tắt** ở staging (mẫu mời có địa chỉ production viết cứng: `supabase/functions/_shared/teacherInviteEmail.ts:11-12`).
- Chặn ghi nhầm: script ghi phải từ chối khi ref là production; `.env.local` của Owner/agent đổi sang staging mới; Playwright giữ cô lập (`https://mcy-playwright.invalid`).
- Cổng AI: production phải trả 404 cho AI **theo địa chỉ**, ngoài cờ và cấu hình; `MCY_AI_ENABLE_STAGING`, `MCY_AI_SPEND_CONTROL_APPROVED`, khóa nhà cung cấp AI **không đặt** ở production (Owner kiểm tên secret ở mục 17).
- Danh sách redirect Auth (19 URL, gồm `.mcydebug`) **không được ghi đè** bằng cấu hình cũ. Việc thu hẹp (mục 12 câu 10) chỉ làm bằng thư mục tạm khai báo đúng một thuộc tính, như K1.
- Xóa tài khoản là không hoàn tác bằng cách thường: chỉ sau sao lưu ngay trước đó (mục 14, L10) và danh sách Owner duyệt.

## 8. Hoàn tác
**Tổng thể.** Trước cửa sổ chuyển giao ghi lại (biên nhận, không bí mật): sổ migration (số lượng + phiên bản cuối), số phiên bản từng Edge, vân tay lược đồ D1, đếm hàng D5, cấu hình Auth đọc lại (băm), mã triển khai Vercel đang phục vụ, commit `main`. Mỗi bước ở mục 14 có cách hoàn tác riêng; nguyên tắc: **hoàn tác theo thứ tự ngược**, dừng khi có số lạ.
- **Chưa chạm production** (bước L1–L8, dựng staging mới và diễn tập): hoàn tác = xóa project staging mới (Owner), không ảnh hưởng ai.
- **Xóa tài khoản thử:** hoàn tác bằng khôi phục từ bản sao lưu L10 vào project tạm rồi chép lại đúng các dòng (khó); vì vậy **dry-run + đếm + Owner duyệt** là cổng thật, và danh sách chỉ gồm tài khoản tổng hợp.
- **Triển khai lại Edge:** ghi phiên bản trước; hoàn tác = triển khai lại từ commit trước (`--use-api --yes`), kiểm 401 không token.
- **Vercel:** tên miền quay về bản triển khai trước; **giữ biến Preview cũ** cho tới khi bản Production đã chứng minh chạy.
- **Cấu hình Auth:** đọc lại băm trước/sau; hoàn tác bằng thư mục tạm khai báo giá trị cũ, `config diff` đạt 0.
- **Lên lịch sau phát hành:** Play không "quay lại bản cũ"; sửa bằng bản vá `versionCode` cao hơn với backend tương thích khách cũ (kế hoạch chủ mục 11). Backend không đổi lược đồ phá vỡ trong B1 (chỉ dọn dữ liệu + đổi cấu hình), nên không có migration phá vỡ cần hoàn tác.
- Điều kiện dừng toàn bộ: số hàng khác danh sách duyệt; đăng nhập thử lỗi; 5xx kéo dài sau triển khai; vân tay lược đồ khác; Owner không có mặt khi cần duyệt.

## 9. Các bước (tóm tắt; chi tiết ghi live ở mục 14)
| Bước | Nội dung | Ai làm | Cỡ |
|---|---|---|---|
| 0 | Owner mở Dashboard xem 9 chỗ (mục 17), trả lời mục 12 | Owner | S |
| 1 | Rehearsal PGlite **cả chuỗi** (75 tệp, bỏ `20261003031137`, theo thứ tự kê rõ), thêm kiểm vân tay lược đồ | Claude (sub-agent `backend-rehearsal`), rà soát độc lập mca/Codex | M |
| 2 | Sub-plan R3 mã: bảng cho phép địa chỉ + cổng AI + nhãn môi trường + guard script (chưa deploy) | Claude (tự làm, R3) | M |
| 3 | Dựng staging mới: project, migration, Edge, secrets, Auth, bucket, công tắc (mục 13 phần E, 14) | Owner (Dashboard, tiền, bí mật) + Claude (khi Owner yêu cầu) | L |
| 4 | Diễn tập khôi phục A (tổng hợp); kết quả đo | Claude + Owner | M |
| 5 | Dry-run dọn dữ liệu production (chỉ đọc), Owner duyệt danh sách | Claude chạy đọc khi được phép; Owner duyệt | M |
| 6 | Sao lưu ngay trước, xóa theo danh sách, đọc lại; (tùy chọn) diễn tập B | Owner/Claude theo yêu cầu | M |
| 7 | Triển khai Edge mới (staging trước, production sau); đổi cấu hình Vercel theo thứ tự an toàn; Auth/pháp lý đối chiếu | Owner + Claude | M |
| 8 | Đổi tên vai trò trong mã/tài liệu, đổi đích script, ghi biên nhận + `RELEASE_LEDGER`, cập nhật `PLAN.md` | Claude | M |
| 9 | Đóng băng backend từ S-1; theo dõi | Claude + Owner | S |

## 10. Lệnh kiểm
Cho tài liệu này:
- `npm run check:plan plans/active/2026-12-18-backend-b1-cutover.md` → phải đạt.
- `npm run check:quick` → phải đạt.

Khi thực thi (mỗi gói ghi lệnh, môi trường, commit, PASS/FAIL/CHƯA CHẠY):
- Rehearsal PGlite cả chuỗi (cài `@electric-sql/pglite` ở thư mục tạm, đặt `MCY_PGLITE_MODULE_PATH`): phải áp được 75 tệp, đọc lại ACL/RLS/search_path đúng như project hiện tại; chạy lại các `tests/*-rehearsal.cjs` hiện có.
- `npm run test:unit` (gồm test handler Edge sau khi đổi bảng cho phép), `npm run typecheck`, `npm run check:ios15` nếu đụng `src/`, `npm run test:runtime` chỉ nếu đổi chữ staff.
- `node --test scripts/release-evidence.test.mjs` nếu đổi `release-profile.json`.
- Đọc lại thật (khi Owner cho phép): vân tay D1 production = staging mới; D2–D8 trước/sau dọn; Edge `list_edge_functions` (ACTIVE, `verify_jwt` đúng bảng mục 13 phần A), gọi không token = 401; đăng nhập thử bằng tài khoản thử trên staging mới.
- Web: `/`, `/privacy.html`, `/terms.html`, `/delete-account.html`, `/auth/callback` trả 200 trên tên miền; bundle chứa tên máy chủ production, **không** chứa tên máy chủ staging mới (kiểm bằng so khớp chuỗi trên tệp tĩnh công khai).
- `gh run list --branch main`: CI xanh trên đúng commit trước khi triển khai Edge/Web.

## 11. Rủi ro còn lại
- Mức cao nhưng đã có cách xử lý trong kế hoạch: **xóa nhầm dữ liệu tester thật.** Giảm bằng danh sách cho phép (chỉ xóa dòng Owner duyệt), dry-run, sao lưu ngay trước, không xóa theo mẫu.
- Mức cao: **backup/PITR của Supabase chưa được chứng minh.** Repo không có bằng chứng về gói, bản sao lưu hay PITR; chỉ có câu "không giả định" (`SUPABASE_ALLOCATION_2026-10-05.md:54`). Nếu Dashboard không có bản sao lưu dùng được thì **không được xóa dữ liệu và không được mở công khai** cho tới khi có phương án (mục 16).
- Mức cao: **sao lưu cơ sở dữ liệu không gồm tệp Storage và không gồm bí mật/cấu hình**; cần phương án riêng cho tệp trong 6 bucket, cấu hình Auth, secrets (tên, do Owner giữ giá trị) — mục 16.
- Mức trung bình: cả chuỗi 75 migration **chưa từng được chạy một lần từ đầu** trong rehearsal; có thể lộ lỗi guard md5 hoặc thứ tự (mục 5.2 điểm 2). Chặn trước khi áp lên staging mới.
- Mức trung bình: sửa bảng cho phép địa chỉ Edge là thay đổi R3 trên đường tới production; một lỗi có thể làm workspace Owner/giảng viên trả 404 ở production. Giảm: deploy staging mới trước, test handler cả hai địa chỉ, giữ bản Edge trước để hoàn tác nhanh.
- Mức trung bình: ngày T chưa biết; nếu T sớm (24/12–31/12) thì **không kịp** hoàn tất trước ngày nộp (mục 18); đòn bẩy tách ngày nộp khỏi ngày phát hành cần Owner xác nhận trong Play Console.
- Mức trung bình: Tết 2027 (khoảng 6/2): Owner vắng, người dùng thưa; không làm việc cần Owner trong 1/2–16/2.
- Mức thấp: nhãn "staging" còn sót trong mã/tài liệu gây hiểu nhầm; guard script chưa phủ hết. Giảm bằng danh sách mục 13 phần G và test.
- Chưa chứng minh được bằng đọc repo: toàn bộ trạng thái thật của Supabase/Vercel/Play (mục 17 liệt kê từng chỗ). Fixture/PGlite **không** chứng minh Auth, Storage, PostgREST, Edge hay đồng thời nhiều phiên.

## 12. Cần duyệt
Mỗi mục một quyết định; mặc định đề xuất ghi sau dấu →.
1. **Dữ liệu tester** → lựa chọn A (giữ dữ liệu tester thật; chỉ xóa tài khoản/dữ liệu tổng hợp do Owner chỉ định từng dòng).
2. **Danh sách "giữ chắc chắn"** Owner cung cấp (hoặc xác nhận qua truy vấn D2): tài khoản Owner (và dự phòng), GV1, hộp thư người duyệt Play, mọi tester thật → mọi tài khoản chưa được Owner xác nhận từng dòng mặc định là **giữ**.
3. **Cho phép đọc-chỉ production** (truy vấn D1–D8, `list_migrations`, `list_edge_functions`, danh sách bucket; không ghi) để hoàn thiện kiểm kê → đồng ý, khi Owner nói rõ trong phiên.
4. **Gói Supabase, sao lưu, PITR và chi phí:** Owner xem Dashboard (mục 17) và cho biết có bản sao lưu hằng ngày không, có PITR không, giá bao nhiêu → khuyến nghị: **ít nhất có bản sao lưu dùng được và đã diễn tập khôi phục trước khi xóa dữ liệu hay mở công khai**; có trả thêm cho PITR hay không do Owner quyết sau khi thấy giá (tôi **không** đoán giá/gói).
5. **Staging mới đặt ở đâu** (tổ chức nào, Free hay Pro, số project Free còn chỗ) → khuyến nghị: Free nếu còn chỗ; nếu hết chỗ, Owner chấp nhận chi phí tính toán thêm (số thật xem ở Billing, không dùng ước tính 10/2026).
6. **Diễn tập khôi phục B (dữ liệu thật vào project tạm)** → khuyến nghị: **làm một lần**, sau khi dọn và trước ngày nộp, ngoại lệ ghi rõ, project tạm xóa trong ngày; nếu Owner không đồng ý, chỉ làm bản A và ghi "khôi phục thật chưa chứng minh" trong rủi ro.
7. **Cửa sổ chuyển giao và thông báo tester** → khuyến nghị: một tin báo trước 24–48 giờ (bản nháp mục 6.3), làm ban ngày ngày thường, tránh 1/2–16/2.
8. **Tách ngày nộp Production khỏi ngày phát hành:** nếu chuyển giao chưa xong lúc đủ 14 ngày, vẫn nộp, và chỉ không bấm phát hành Production tới khi xong → khuyến nghị: đồng ý nếu Play Console cho phép (**CHƯA XÁC NHẬN**, Owner xem ở Play Console → Kiểm thử → Closed testing → phần xin quyền truy cập Production, xem câu hỏi có yêu cầu backend hay không).
9. **Cách phát hành web Production** (Vercel) → khuyến nghị: đặt Production Branch về nhánh `production` hiện tại hoặc mới, phát hành bằng tiến nhanh (fast-forward) `production` tới đúng commit `main` đã kiểm **khi Owner yêu cầu** — cần Owner sửa quy tắc "never push `production`" trong `AGENTS.md`; **không** dùng "Promote" của bản Preview (biến nhúng lúc dựng).
10. **Thu hẹp danh sách redirect production sau chuyển giao** (bỏ `localhost`, `127.0.0.1` và bí danh Vercel Preview `mcy-git-main-magicpens-projects.vercel.app`, giữ domain thật và `.mcydebug`/scheme native) → khuyến nghị: đồng ý, làm sau cùng, một thuộc tính, có `config diff` trước/sau.
11. **Đổi tên project trên Supabase** (project hiện tại → `mcy-production`, project mới → `mcy-staging`; ref không đổi) và đổi nhãn trong mã/tài liệu → khuyến nghị: đồng ý sau khi mọi thứ xong.
12. **Cho phép Claude làm sub-plan R3 mã** (bảng cho phép địa chỉ Edge, cổng AI trỏ ref staging mới, `environment` theo địa chỉ, guard script, rehearsal cả chuỗi) và dựng staging mới khi Owner yêu cầu từng bước ghi live → khuyến nghị: đồng ý mã (chưa deploy); mỗi ghi live yêu cầu riêng theo bảng mục 14.
13. **Cách dựng lược đồ staging mới**: (S1) áp lại từ repo theo bản kê thứ tự rồi so vân tay với production, hoặc (S2) bản sao lược đồ chỉ cấu trúc từ production → khuyến nghị: **S1 + so vân tay**, vì vừa chứng minh repo là nguồn đúng vừa phát hiện lệch (drift); S2 chỉ dùng nếu S1 vỡ.

## 13. Phần chi tiết A–G (kiểm kê từ repo, đọc 18/12/2026)

### A. Kiểm kê backend (từ repo, không gọi dịch vụ)
| Hạng mục | Từ repo | Còn thiếu |
|---|---|---|
| Migration | **76** tệp `.sql` trong `supabase/migrations/` (đầu `20260925160352_initial_mcy_schema`, cuối `20261214074758_chut_lesson_pool`); 1 tệp bị loại `supabase/rejected-migrations/20261005004000_private_teacher_collaboration.sql`; 1 tệp trong thư mục nhưng **cố ý chưa áp** (`20261003031137_limit_my_consent_events.sql`) | Số thật trong sổ từ xa: kỳ vọng 75 — CHƯA XÁC NHẬN, cần `list_migrations` (đọc) hoặc Dashboard → Database → Migrations |
| Bảng | khoảng 122 bảng khác nhau theo `create table` có tiền tố lược đồ (46 trong `public`, 76 trong `private`; đếm bằng grep ngày 18/12, một số bảng có thể đã bị đổi tên/xóa sau đó nên số thật chỉ có ở D5); mọi bảng người dùng nối `auth.users` bằng `on delete cascade` trừ vài ràng buộc `restrict` (ví dụ `private.mcy_live_cohorts.teacher_id`) | Số hàng thật — D5 |
| Hàm RPC | Hàng chục hàm `security definer` với `search_path = ''`, EXECUTE chỉ `service_role` (skill `mcy-supabase-rollout` mục 1) | Vân tay thật — D1 |
| Edge function (8 thư mục) | `owner-control-plane`, `teacher-control-plane`, `teacher-collaboration`, `learner-practice`, `mcy-ai-assistant`, `mcy-early-access`, `mcy-feedback`, `invite-open`. `verify_jwt = true` cho 6; **`false`** cho `invite-open` và `mcy-feedback` (`supabase/config.toml:6-35`) | Danh sách đang chạy + phiên bản — CHƯA XÁC NHẬN; `PLAN.md` mục 4 chỉ ghi `owner-control-plane` v56, `teacher-collaboration` v17; chú thích trong `config.toml` nói `mcy-feedback`/`mcy-early-access` "chưa triển khai": có thể đã lỗi thời |
| Bucket Storage (6, tạo bằng migration) | `reading-preview` (**riêng tư**, 1 MB, webp), `reading-published` (công khai), `content-published` (công khai, 1 MB), `teacher-private` (riêng tư, 10 MB), `teacher-public` (công khai, 1 MB), `teacher-certificates-public` (công khai, 10 MB) | Số tệp/dung lượng — D8; **tệp không đi theo migration và không nằm trong bản sao lưu cơ sở dữ liệu** |
| Mẫu thư Auth | 13 mẫu quản lý (6 thư xác thực + 7 thông báo) ở `supabase/templates/*.html` (+ `manifest.json`, `README.md`); chỉ `password_changed` bật (`config.toml`, K1 30/11); tiêu đề chọn VI/EN theo địa chỉ chuyển hướng của domain thật và `localhost:5174` | Giá trị đang chạy trên project — đọc lại băm |
| Auth: Site URL, SMTP Resend, 19 redirect | Site URL = `https://motchutyoga.magicpendigital.com` (sửa 11/10, `PLAN_ARCHIVE` dòng ~62); 19 redirect gồm scheme native `motchutyoga-mcydebug://auth/callback` và bí danh Preview thêm 29/11 (`PLAN_ARCHIVE` dòng 68); SMTP Resend (`docs/release/MCY_AUTH_SMTP_RESEND_SETUP_2026-10-11.md`). **Danh sách 19 URL không có trong repo** (`config.toml` không khai báo) | Toàn bộ giá trị thật: CHƯA XÁC NHẬN — Owner mở Dashboard → Authentication → URL Configuration / Emails (SMTP) / Rate Limits / Sign In / Attack Protection |
| Công tắc DB đang tắt | `private.ai_configurations.enabled` (AI), `private.mcy_chut_pool_config.enabled` (kho bài Chút), `private.mcy_live_settings.enabled` (lớp trực tuyến), `private.mcy_notify_settings.in_app_enabled` (thông báo trong app), các dòng `private.feature_flags`; công tắc Edge: xem danh sách tên bên dưới | Giá trị thật — D6 |
| Tên biến/secret Edge (chỉ tên; từ mã) | `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_ANON_KEY` (mặc định của Supabase), `MCY_TEACHER_API_ENABLED`, `MCY_TEACHER_COLLABORATION_ENABLED`, `MCY_TEACHER_INVITES_ENABLED`, `MCY_TEACHER_INVITE_FROM`, `MCY_TEACHER_INVITE_HASH_SECRET`, `MCY_TEACHER_LABEL`, `RESEND_API_KEY`, `RESEND_TIMEOUT_MS`, `MCY_LIVE_CLASSES_ENABLED`, `MCY_LIVE_TEACHER_PROPOSALS_ENABLED`, `MCY_LIVE_TEACHER_DELETION_ENABLED`, `MCY_AI_ENABLE_STAGING`, `MCY_AI_SPEND_CONTROL_APPROVED`, `MCY_AI_PILOT_ACTORS`, `MCY_AI_EARLY_ACCESS_SOURCE`, `OPENROUTER_API_KEY`, `ANTHROPIC_API_KEY`, `ANTHROPIC_WORKSPACE_ID`, `GEMINI_API_KEY`, `AI_GATEWAY_API_KEY` | Tên nào đang đặt, giá trị đúng/sai: CHƯA XÁC NHẬN — Owner mở Dashboard → Edge Functions → Secrets (chỉ nhìn **tên**) |
| Pg_cron / webhook / tiện ích | Migration chỉ tạo `pgcrypto`; **không** có `pg_cron`, `pg_net`, webhook trong mã | Webhook/cron cấu hình tay: CHƯA XÁC NHẬN — Dashboard → Database → Extensions / Webhooks |

(Số bảng đếm bằng `grep` trên migration, không phải trên project thật; số thật chỉ có ở D5.)

### B. Cấu hình client và nơi đặt biến
| Biến (tên, không giá trị) | Dùng ở | Nơi đặt hiện tại (bằng chứng repo) | Sau B1 |
|---|---|---|---|
| `VITE_SUPABASE_URL` | `src/backend/supabase.ts:10`, `src/vite-env.d.ts:4`, `src/backend/supabase.ts` (địa chỉ Storage công khai, Edge công khai `invite-open`) | Vercel, **phạm vi Preview, nhánh `main`** (13/11, `PLAN_ARCHIVE` dòng 76); bản Android: biến của tiến trình dựng (`CROSS_PLATFORM_RELEASE.md` bước 4) | **Production**: giá trị hiện tại (ref `mhumbczq…`); **Preview**: staging mới; Android Play: giữ; Android `.mcydebug`/máy thử: dựng bằng staging mới nếu muốn thử trên staging |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | cùng tệp | như trên | như trên (khóa công khai của từng project, Owner dán) |
| `VITE_NATIVE_AUTH_SCHEME` | Auth native (`.mcydebug`) | môi trường dựng Android | giữ; thêm scheme vào danh sách redirect của staging mới nếu thử native |

Thứ tự **an toàn** cho Vercel (Owner làm ở Dashboard; đây là lý do web tester không đổi backend bất ngờ):
1. Thêm biến Production = giá trị **y hệt** biến Preview hiện tại (Owner sao chép trong Dashboard; Claude không đọc giá trị).
2. Dựng một bản **Production** từ commit đã kiểm (xem mục 12 câu 9), kiểm trên địa chỉ `*.vercel.app` của bản Production (trang chủ, `/auth/callback`, ba trang pháp lý, đăng nhập thử bằng tài khoản thử).
3. Chuyển tên miền `motchutyoga.magicpendigital.com` sang bản Production (đổi "Git Branch" của tên miền).
4. **Chỉ sau đó** đổi biến Preview sang staging mới. Làm ngược lại thì tên miền (còn gắn bản Preview) sẽ đổi backend ngay lần đẩy kế tiếp.
Kiểm: bundle công khai chứa đúng tên máy chủ production; không có tên máy chủ staging mới.
CHƯA XÁC NHẬN trạng thái hiện tại: Owner mở Vercel → project `mcy` → Settings → Environment Variables (cột Environment và Branch), Domains (Git Branch), Git (Production Branch).

### C. Auth, mẫu thư, trang pháp lý
- Không ghi đè danh sách 19 URL; mọi sửa chỉ qua thư mục tạm khai báo đúng thuộc tính (cách K1, `docs/status/receipts/2026-11-30-k1-password-changed-staging.md`), có `config diff` trước/sau.
- Mẫu thư và tiêu đề VI/EN: hiện chọn theo địa chỉ domain thật (`config.toml`); ở staging mới địa chỉ chuyển hướng khác nên tiêu đề chỉ theo ngôn ngữ đã lưu của tài khoản — chấp nhận được cho staging.
- `public/privacy.html`, `terms.html`, `delete-account.html` nằm trên cùng domain nên không đổi với B1; bản `privacy.html` 0.8 (gói đo lường) và Data safety đổi theo gói P1-1; `npm run check:legal` chạy trước khi dựng.

### D. Android và web, xác minh bằng mã
- Android dựng với `VITE_SUPABASE_URL` của môi trường dựng; **không có địa chỉ project trong mã native** (`android/app/src`, `ios`, `capacitor.config.ts`: không có `supabase.co`). B1 giữ nguyên địa chỉ ⇒ **không dựng lại** bản vì đổi địa chỉ và khóa lưu phiên (`sb-<đầu tên máy chủ>-auth-token`) không đổi ⇒ tester giữ phiên.
- Nếu về sau chọn B2 (project mới làm production) thì khóa phiên đổi ⇒ mọi tester bị đăng xuất. Đây là một lý do nữa chọn B1.

### E. Dựng staging mới (thứ tự việc, ai làm)
| # | Việc | Chỉ Owner | Claude làm được khi Owner yêu cầu |
|---|---|---|---|
| E1 | Tạo project (tên `mcy-staging-new` tạm, vùng **ap-southeast-1** như production, đặt mật khẩu DB, chọn tổ chức/gói) | Dashboard, thanh toán, mật khẩu | Không |
| E2 | Rehearsal PGlite cả chuỗi + bản kê thứ tự migration cho staging mới | — | Có (cục bộ) |
| E3 | Áp từng tệp theo bản kê bằng connector `apply_migration`, **không** `db push`, **không** gộp tệp khác, bỏ `20261003031137`; biên nhận từng tệp (md5, phiên bản từ xa) | Yêu cầu bằng lời | Có |
| E4 | Đọc lại: vân tay lược đồ D1, ACL/RLS/search_path, đếm bảng, bucket | — | Có |
| E5 | Đặt **secrets Edge** (chỉ tên ở mục A; giá trị khác production): khóa dịch vụ, `MCY_TEACHER_API_ENABLED=true` nếu cần thử workspace, **không** đặt khóa AI/Resend production, `MCY_TEACHER_INVITES_ENABLED` tắt | Nhập giá trị | Không đọc/không lưu |
| E6 | Triển khai 8 Edge: `npx supabase functions deploy <tên> --project-ref <ref staging mới> --use-api --yes` sau khi Owner đăng nhập CLI; kiểm `verify_jwt` (6 true, 2 false), 401 không token | Đăng nhập CLI | Có |
| E7 | Auth: Site URL (địa chỉ Preview/Vercel staging), danh sách redirect (Preview, `localhost:5174`, scheme `.mcydebug` nếu thử native), SMTP **không** gửi cho người thật, 13 mẫu thư từ repo (`config push` từ thư mục tạm là **được** ở project mới vì chưa có gì để mất), đăng nhập bằng mật khẩu bật cho tài khoản thử | Dashboard cho phần nhạy | Có (mẫu thư, `config diff`) |
| E8 | Công tắc DB: mọi công tắc để **tắt** như mặc định migration; ghi bảng trạng thái | — | Đọc lại |
| E9 | Tài khoản thử (Owner, GV1 giả, learner A/B, người duyệt) do Owner tạo ở Dashboard → Authentication → Users; **không** chép dữ liệu thật; nội dung thử tổng hợp | Tạo tài khoản | Giúp dựng nội dung giả |
| E10 | Chặn ghi nhầm: đổi `.env.local`, biến Vercel Preview (sau bước B.4), script trỏ staging mới; CI/Playwright giữ cô lập | `.env.local` của Owner; biến Vercel | Sửa script/tài liệu |
| E11 | Sổ biên nhận `docs/status/receipts/<ngày>-staging-moi.md` + cập nhật `PLAN.md` | — | Có |

Thời gian dự kiến (ước lượng của agent, chưa đo): E1 ≈ 30 phút Owner; E2 ≈ 1 ngày Claude (+ rà soát độc lập); E3–E4 ≈ 0,5 ngày; E5–E8 ≈ 0,5 ngày cộng chờ Owner nhập secret; E9–E11 ≈ 0,5 ngày. Tổng ≈ 3–4 ngày làm việc nếu Owner phản hồi trong ngày.

### F. Truy cập production của agent/script sau B1
Ngay sau chuyển giao, project này là production: mọi script `scripts/test-*.mjs`, `scripts/upload-reading-preview-media.mjs`, `scripts/setup-staging-actor-tokens.ps1` và `export-owner-rehearsal-schema.mjs` chỉ được chạy với `--target` rõ ràng, từ chối ref production nếu ghi; `AGENTS.md` đổi: "mcy-staging" thành project **staging mới**, thêm dòng "production: ref `mhumbczqrzutdnraafhs`, mọi thao tác ghi cần yêu cầu riêng của Owner".

### G. Danh sách đổi vai "staging" → "production" (liệt kê, chưa sửa)
- **Edge (6 tệp, R3):** `supabase/functions/_shared/aiGates.ts:14,18`; `liveClasses.ts:14,18`; `ownerControlPlane.ts:65,86,173,194` (`environment: "staging"` cũng ảnh hưởng `src/staff/AiOwnerPanel.tsx:250`); `practiceAssistant.ts:45,343` (+ `chutIntentAssistant.ts:8,60`); `teacherControlPlane.ts:53,247`; `teacherCollaboration.ts:41`. Đề xuất: một mô-đun hằng chung `projectEnvironment` có hai mục; AI gate chỉ ref staging mới; `environment` trả `production` hoặc `staging` theo địa chỉ.
- **Chữ trong app staff (nhãn nội bộ):** `src/staff/aiAckTexts.ts:54`, `src/staff/AiOwnerDialogs.tsx:117`, `src/staff/aiOwnerHelpers.ts:332-362,460` (nhắc "staging" cho cổng AI): đổi **sau** khi AI gate đã trỏ staging mới; có thể giữ nguyên chữ vì AI vẫn chỉ mở ở staging.
- **Script (18 tệp ngoài `archive/`):** `apply-auth-email-config.mjs`, `preflight-auth-email-config.mjs`, `export-owner-rehearsal-schema.mjs`, `setup-staging-actor-tokens.ps1`, `upload-reading-preview-media.mjs`, `test-asset-rights-acl-postgrest.mjs`, `test-checkin-rpc-anon.mjs`, `test-content-review-staging.mjs`, `test-owner-actor-matrix.mjs`, `test-owner-live-save-roundtrip.mjs`, `test-plan-items-acl-postgrest.mjs`, `test-public-acl-scope-postgrest.mjs`, `test-teacher-acl-postgrest.mjs`, `test-teacher-actor-matrix.mjs`, bốn tệp `scripts/sql/native-*.sql`. `scripts/archive/*` (14 tệp) giữ nguyên (đã xong, không chạy lại).
- **Test (33 tệp trong `tests/`)** dùng ref làm dữ liệu giả; cập nhật cùng hằng chung, **không nới khẳng định**.
- **Tài liệu:** `AGENTS.md` (mục Branches, Hard gates 4, Operations, Current state; **sửa trong cùng thay đổi, giữ ≤ 20 KB**), `.claude/skills/mcy-supabase-rollout/SKILL.md` (tên project và mục "never touch Production"), `docs/release/RELEASE_RUNBOOK.md`, `docs/release/SUPABASE_ALLOCATION_2026-10-05.md` (đánh dấu lịch sử, thêm văn bản thay thế), `docs/release/OWNER_PACKET.vi.md`, `docs/release/REVIEWER_ACCOUNT.vi.md`, `docs/release/release-profile.json` (`stagingOrganizationId`, `allocationStatus: transfer-planned-not-executed-staging-not-production`, `productionProvisioning`; sửa kèm `scripts/release-evidence.test.mjs`), `docs/release/PLAY_CONSOLE_DRAFTS.vi.md` (mục 1.4 "khi lên production cần lặp lại"), `PLAN.md` mục 4, `docs/quality/KNOWN_INCIDENTS.md` nếu có nhắc.
- **Không sửa:** `docs/status/receipts/*`, đầu tệp migration "APPLIED to mcy-staging", `analyse/`.

## 14. Từng bước ghi live (bảng điều khiển)
Mỗi dòng cần **yêu cầu riêng của Owner trong phiên** (AGENTS.md: đẩy, triển khai, áp migration, ghi dữ liệu live đều cần yêu cầu). "Bằng chứng" là bản đọc lại phải đạt trước khi sang bước sau. **Không dòng nào được chạy trong phiên lập kế hoạch này.**

| # | Bước | Ai làm | Owner cần yêu cầu | Bằng chứng đọc lại | Hoàn tác |
|---|---|---|---|---|---|
| L0 | Đọc nền production: `list_migrations`, `list_edge_functions`, danh sách bucket, D1–D8 (chỉ SELECT) | Claude | "Cho phép đọc-chỉ project `mhumbczq…`" | Biên nhận chỉ đọc trong `docs/status/receipts/` (số, không dữ liệu cá nhân) | Không cần |
| L1 | Tạo project staging mới | Owner | Quyết gói/tổ chức/chi phí | Ref, vùng, trạng thái hoạt động | Xóa project |
| L2 | Áp chuỗi migration lên staging mới theo bản kê | Claude | "Áp chuỗi lên project STAGING MỚI (ref …)" | Sổ migration = 75; D1 = production; ACL/RLS đúng | Xóa và dựng lại project (chưa có dữ liệu thật) |
| L3 | Đặt secrets Edge staging mới (tên theo mục A) | Owner | — (Owner tự làm) | Dashboard liệt kê đúng **tên** | Xóa secret |
| L4 | Triển khai 8 Edge lên staging mới | Claude | "Triển khai Edge lên STAGING MỚI" | `list_edge_functions`: ACTIVE, `verify_jwt` đúng; không token = 401 | Triển khai lại bản trước / xóa hàm |
| L5 | Auth/SMTP/redirect/mẫu thư/bucket/công tắc ở staging mới | Owner (nhạy) + Claude | "Cấu hình Auth staging mới" | `config diff` = 0 trên các thuộc tính khai báo; bucket đúng cờ công khai; mọi công tắc tắt | Cấu hình lại; xóa project |
| L6 | Diễn tập khôi phục A (tổng hợp) trên project tạm | Claude + Owner | "Diễn tập khôi phục A" | Tiêu chí mục 16 | Xóa project tạm |
| L7 | Sao lưu production ngay trước khi xóa (Dashboard) | Owner | — | Ghi giờ và loại bản sao lưu; xác nhận bản sao lưu liệt kê trong Dashboard | Không cần |
| L8 | Dry-run dọn (D2–D8) → danh sách giữ/xóa | Claude | "Cho phép đọc-chỉ" (như L0) | Bảng giữ/xóa Owner đã đánh dấu từng dòng | Không cần |
| L9 | **Xóa** tài khoản/dữ liệu tổng hợp theo danh sách duyệt | Owner (Dashboard) hoặc Claude theo yêu cầu | "Xóa đúng các dòng trong danh sách đã duyệt (kèm số lượng)" | D5 trước/sau: chênh lệch = đúng danh sách; D2 các dòng giữ còn nguyên; `mcy_storage_cleanup` xử lý; D8 | Khôi phục từ L7 vào project tạm rồi chép lại đúng dòng (khó) |
| L10 | Diễn tập khôi phục B (tùy chọn, ngoại lệ) | Owner + Claude | "Ngoại lệ: khôi phục dữ liệu thật vào project tạm, xóa trong ngày" | Tiêu chí mục 16; project tạm xóa | Xóa project tạm |
| L11 | Mã R3 đã merge `main`, CI xanh; triển khai Edge **staging mới** trước | Claude | "Triển khai Edge bản mới lên staging mới" | Test handler hai địa chỉ PASS; workspace Owner/GV trên staging mới đăng nhập được | Triển khai lại bản trước |
| L12 | Triển khai Edge bản mới lên **production** (từng hàm, ghi phiên bản trước) | Claude | "Triển khai Edge lên production" | `list_edge_functions` phiên bản mới, 401 không token, workspace Owner mở được | Triển khai lại bản trước |
| L13 | Vercel: biến Production → bản Production → chuyển tên miền → đổi biến Preview (mục 13 phần B) | Owner (+ Claude đọc kiểm) | "Chuyển web sang Production" | Bundle đúng tên máy chủ; 200 các trang; đăng nhập thử | Chuyển tên miền về bản trước; giữ biến Preview cũ tới lúc ổn |
| L14 | (Tùy chọn) thu hẹp redirect Auth production | Claude/Owner | "Thu hẹp redirect" | `config diff` trước/sau, chỉ một thuộc tính | Khai báo lại giá trị cũ |
| L15 | Đổi tên project trên Dashboard | Owner | "Đổi tên" | Tên mới, ref không đổi | Đổi lại |
| L16 | Biên nhận + `RELEASE_LEDGER` + `PLAN.md` | Claude | — | Commit | `git revert` |

**Cửa sổ chuyển giao.** Chỉ L9, L12, L13 chạm vào thứ tester đang dùng. Đề xuất một khối ≤ 2 giờ ngày thường ban ngày (giờ cụ thể Owner chọn; **CHƯA XÁC NHẬN** giờ dùng cao điểm vì chưa có số đo ẩn danh), thứ tự L9 → L12 → L13, dừng ngay khi có số lạ. L1–L8 và L11 làm bất cứ lúc nào, không ảnh hưởng tester. Báo tester theo mục 6.3 trước 24–48 giờ và một tin xác nhận sau khi xong.

### 14.1 Bổ sung 19/12: biến cho phép địa chỉ Edge (Owner đặt lúc chuyển giao)
- Mã (gói R3 bước B8, Owner duyệt tham số hóa 19/12; **chưa triển khai Edge**) thay mọi chuỗi viết cứng bằng `supabase/functions/_shared/projectGate.ts`. Hai Edge secret (chỉ tên): `MCY_ALLOWED_PROJECT_URLS` (workspace Owner/giảng viên, cộng tác giảng viên, lớp trực tuyến) và `MCY_AI_ALLOWED_PROJECT_URLS` (cổng chi tiêu AI, trợ lý AI, Owner đọc danh sách model). Giá trị: danh sách cách nhau bằng dấu phẩy, mỗi mục đúng dạng `https://<ref 20 ký tự thường>.supabase.co`; không khoảng trắng, không `/` cuối, không cổng, không chữ hoa, không `*`.
- **Không đặt = đúng địa chỉ cũ** `https://mhumbczqrzutdnraafhs.supabase.co`, nên triển khai mã khi chưa đặt biến không đổi hành vi. Đặt sai dạng hoặc rỗng = cổng **đóng** (404) ở mọi project, không quay về mặc định.
- Owner đặt (cùng giá trị ở cả hai project; `<ref mới>` = ref staging mới):
  - **Staging mới**, ở bước L3 (trước L4/L11): `MCY_ALLOWED_PROJECT_URLS=https://<ref mới>.supabase.co` và `MCY_AI_ALLOWED_PROJECT_URLS=https://<ref mới>.supabase.co`. Thiếu biến thứ nhất thì workspace staging mới trả 404 `workspace_not_available`.
  - **Production** (project hiện tại), **trước** L12 (mã cũ bỏ qua biến này nên đặt trước là an toàn): `MCY_AI_ALLOWED_PROJECT_URLS=https://<ref mới>.supabase.co` để cổng AI đóng theo địa chỉ ở production (mục 7). `MCY_ALLOWED_PROJECT_URLS` để không đặt (mặc định = địa chỉ production) hoặc đặt `https://mhumbczqrzutdnraafhs.supabase.co,https://<ref mới>.supabase.co`.
- Đọc lại sau L11/L12: production — workspace Owner mở được, `read_ai` trả `enableGateOpen:false` và `models:null`; staging mới — workspace Owner mở được. Hoàn tác: xóa biến (quay về mặc định; ở production việc này mở lại cổng AI theo địa chỉ, AI vẫn tắt nhờ cờ và cấu hình). Kiểm offline: `npm run test:project-gate`.

## 15. Nhận diện và dọn dữ liệu tổng hợp/thử (KHÔNG thực hiện trong tài liệu này)

### 15.1 Tiêu chí (cho phép, không phải chặn)
Một tài khoản chỉ vào danh sách **xóa** khi Owner đánh dấu từng dòng. Dấu hiệu gợi ý (không đủ để xóa):
1. Có trong danh sách băm Learner A/B của thử nghiệm native (xem `scripts/sql/native-trial-progress-readback.sql`; tên miền email dùng một lần).
2. Tài khoản tạo cho thử nghiệm 5 vai (`setup-staging-actor-tokens.ps1`: learner A/B, teacher, reviewer, owner) — Owner nhận diện.
3. Tài khoản Owner tạo để thử trước 10/12/2026 (ngày mở Closed testing, `PLAN.md` mục 4) và **không** đăng nhập từ đó.
4. Nội dung/chương trình/lớp thử: chương trình dùng thử sớm thử (E5), phiên lớp thử LC0/LC3, ý kiến thử.
**Luôn giữ:** Owner (và dự phòng), GV1, tài khoản người duyệt Play, mọi tester thật, nội dung đã duyệt/ngày công khai, dòng nhật ký kiểm toán (`private.audit_events`, `private.consent_events` của tài khoản còn lại), cấu hình công tắc.

### 15.2 Truy vấn ĐỌC-CHỈ dự kiến (chưa chạy; Claude/Owner chạy sau khi Owner cho phép)
Đã đối chiếu tên bảng/cột với `supabase/migrations/*`; chỉ `SELECT`. Không có truy vấn nào in email đầy đủ, ghi chú hay nội dung check-in.

```sql
-- D0. Nhận diện đúng project và sổ migration (kỳ vọng 75 bản; version cuối 20261214074758)
select current_database() as db, (select count(*) from supabase_migrations.schema_migrations) as migrations,
       (select max(version) from supabase_migrations.schema_migrations) as last_version;

-- D1. Vân tay lược đồ: so production với staging mới và bản khôi phục (các cột dưới phải GIỐNG HỆT)
select
 (select md5(string_agg(n.nspname||'.'||c.relname||':'||c.relrowsecurity::text||':'||c.relforcerowsecurity::text||':'||pg_get_userbyid(c.relowner)||':'||coalesce(c.relacl::text,''), '|' order by n.nspname, c.relname))
    from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname in ('public','private') and c.relkind='r') as tables_digest,
 (select md5(string_agg(p.oid::regprocedure::text||':'||p.prosecdef::text||':'||coalesce(p.proconfig::text,'')||':'||coalesce(p.proacl::text,'')||':'||md5(pg_get_functiondef(p.oid)), '|' order by p.oid::regprocedure::text))
    from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('public','private')) as functions_digest,
 (select count(*) from pg_trigger t join pg_class c on c.oid=t.tgrelid join pg_namespace n on n.oid=c.relnamespace
   where not t.tgisinternal and n.nspname in ('public','private')) as trigger_count;

-- D2. Tài khoản (không email đầy đủ): để Owner đánh dấu giữ/xóa trong bảng riêng
select left(u.id::text,8) as id8, split_part(u.email,'@',2) as email_domain,
       u.created_at::date as created, u.last_sign_in_at::date as last_sign_in, (u.email_confirmed_at is not null) as confirmed,
       exists(select 1 from private.role_assignments r where r.user_id=u.id and r.status='active') as has_active_role,
       exists(select 1 from public.teachers t where t.user_id=u.id) as is_teacher,
       (select count(*) from private.consent_events c where c.user_id=u.id) as consent_rows,
       (select count(*) from public.checkins c where c.user_id=u.id) as checkins,
       (select count(*) from private.practice_entries p where p.user_id=u.id) as practice_rows,
       (select count(*) from private.saved_lessons s where s.user_id=u.id) as saved_lessons
from auth.users u order by u.created_at;

-- D3. Hai tài khoản dùng một lần đã biết (băm mã người dùng lấy từ tệp scripts/sql/native-trial-progress-readback.sql, dán hai giá trị vào ĐÂY khi chạy)
with targets(label, identity_sha256) as (values ('LEARNER_A','<dán băm từ tệp>'),('LEARNER_B','<dán băm từ tệp>'))
select t.label, (u.id is not null) as found, left(u.id::text,8) as id8
from targets t left join auth.users u on encode(sha256(convert_to(u.id::text,'UTF8')),'hex')=t.identity_sha256;

-- D4. Vai nhân sự đang hiệu lực (không mã người dùng)
select role, scope_type, status, count(*) from private.role_assignments group by 1,2,3 order by 1,2,3;

-- D5. Đếm hàng chính xác cho MỌI bảng trong public và private (trước/sau dọn và sau khôi phục)
select table_schema, table_name,
 (xpath('/row/c/text()', query_to_xml(format('select count(*) as c from %I.%I', table_schema, table_name), false, true, '')))[1]::text::bigint as row_count
from information_schema.tables where table_schema in ('public','private') and table_type='BASE TABLE' order by 1,2;

-- D6. Công tắc DB (kỳ vọng mọi giá trị false)
select 'ai.enabled' as k, enabled::text as v from private.ai_configurations
union all select 'chut_pool.enabled', enabled::text from private.mcy_chut_pool_config
union all select 'live_classes.enabled', enabled::text from private.mcy_live_settings
union all select 'notify.in_app_enabled', in_app_enabled::text from private.mcy_notify_settings
union all select 'flag:'||flag_key, enabled::text from private.feature_flags order by 1;

-- D7. Nội dung/chương trình/ý kiến thử (chỉ đếm theo loại)
select 'content_items' as src, kind||'/'||author_kind as grp, count(*) from private.mcy_content_items group by 2
union all select 'programs', key||'/'||status, count(*) from private.mcy_programs group by 2
union all select 'feedback', status, count(*) from private.mcy_feedback group by 2
union all select 'live_cohorts', kind, count(*) from private.mcy_live_cohorts group by 2
union all select 'entitlements', source, count(*) from private.mcy_entitlements group by 2 order by 1,2;

-- D8. Tệp trong Storage theo bucket (số tệp và dung lượng)
select bucket_id, count(*) as objects, coalesce(sum((metadata->>'size')::bigint),0) as bytes from storage.objects group by 1 order by 1;

-- D9. Quyền hiệu lực: bảng trong private KHÔNG được mở cho anon/authenticated/service_role/PUBLIC (kỳ vọng 0 dòng)
select grantee, table_schema, table_name, privilege_type from information_schema.role_table_grants
where table_schema='private' and grantee in ('anon','authenticated','service_role','PUBLIC');
```

### 15.3 Danh sách bảng (từ migration) cần theo dõi khi dọn
- **Theo `auth.users` (xóa tài khoản kéo theo, cascade):** `public.profiles`, `public.checkins`, `public.checkin_observations`, `public.user_consents`, `private.consent_events`, `private.practice_entries`, `private.saved_lessons`, `private.account_sync_choice`, `private.mcy_entitlements`, `private.mcy_notifications`, `private.mcy_program_members`, `private.mcy_feedback`, `private.data_requests`, `private.share_grants` và các bảng người dùng khác. **Ghi chú bảo vệ:** `private.mcy_live_cohorts.teacher_id` là `restrict` (giảng viên có lớp không xóa được; cần Owner chuyển lớp), `delete_my_account` từ chối tài khoản có vai nhân sự (`20261023171210_delete_my_account.sql`), nên **bỏ vai trước** rồi mới xóa.
- **Không theo tài khoản:** `private.mcy_content_items` và phiên bản/duyệt/chia sẻ (tác giả bị đặt null khi xóa tài khoản giảng viên), `private.mcy_programs`, `private.mcy_live_cohorts`/`mcy_live_sessions`/`mcy_live_cohort_proposals`, `private.mcy_feedback_guest_buckets`, `private.invite_opens`, `private.audit_events`, `private.job_runs`.
- **Storage:** tệp của tài khoản/giảng viên bị xóa vào hàng đợi `private.mcy_storage_cleanup` và chỉ được dọn khi Owner mở danh sách chờ (`PLAN.md` mục 5) — **bước này phải làm và đọc lại bằng D8**.

### 15.4 Thứ tự an toàn (dry-run → đếm → Owner duyệt → xóa)
1. **Đóng băng**: không tạo thêm tài khoản thử, không chạy script ghi trong cửa sổ (S-10 → S-7).
2. **Dry-run** D0–D9 (chỉ đọc) → bảng tổng hợp: số tài khoản theo nhóm, tài khoản đề xuất xóa (mã rút gọn + lý do), tài khoản giữ.
3. **Owner duyệt** từng dòng trong chat (không dùng mẫu tên). Ghi số lượng dự kiến xóa mỗi bảng (từ D5 và quan hệ khóa ngoại).
4. **Sao lưu** (L7) ngay trước; ghi giờ.
5. **Xóa theo thứ tự:** (a) nội dung/chương trình/ý kiến thử do Owner chỉ định, bằng màn Owner nếu có; (b) bỏ vai nhân sự của tài khoản thử; (c) xóa tài khoản người dùng bằng Auth admin (Dashboard → Authentication → Users → Delete), **từng tài khoản**, đọc lại sau mỗi 5 tài khoản; (d) mở danh sách chờ để dọn tệp (`mcy_storage_cleanup`); (e) **không** xóa dòng kiểm toán bằng tay.
6. **Đọc lại:** D5 sau trừ D5 trước = đúng danh sách; D2 các dòng giữ không đổi; D6 mọi công tắc vẫn tắt; D8 khớp; D9 = 0 dòng.
7. Dừng và báo Owner nếu bất kỳ số nào lệch hoặc một lần xóa trả lỗi khóa ngoại (không "vá" bằng SQL).

## 16. Sao lưu và khôi phục

### 16.1 Điều kiện gói (chưa biết)
Repo **không có** bằng chứng về gói Supabase hiện tại của tổ chức `MagicpenDigital` cho dự án này, về bản sao lưu hằng ngày, PITR hay giá. Chỉ có: tổ chức được ghi là Pro (`SUPABASE_ALLOCATION_2026-10-05.md`, đọc 5/10), "không giả định quyền sao lưu/PITR tự động" (cùng tệp, dòng 54), và cảnh báo sao lưu cơ sở dữ liệu **không** gồm tệp Storage (`OWNER_PACKET.vi.md:21`). **CHƯA XÁC NHẬN — cần Owner mở Dashboard → project `mcy-staging` → Database → Backups** (các thẻ bản sao lưu theo lịch / PITR / khôi phục sang project mới) **và Organization → Billing** (gói, add-on, hóa đơn sắp tới) rồi chép lại: có hay không, giữ bao nhiêu ngày, giá. Không có bản sao lưu dùng được = **không xóa, không mở công khai**.

### 16.2 Phạm vi sao lưu cần phủ (vì không gom hết vào một bản)
| Thành phần | Cách giữ | Ai |
|---|---|---|
| Cơ sở dữ liệu (public, private, Auth) | Bản sao lưu của Supabase (nếu có) hoặc bản kết xuất logic có cả lược đồ `auth`; **CHƯA XÁC NHẬN** phương án kỹ thuật (diễn tập quyết định) | Owner + Claude |
| Tệp Storage (6 bucket) | Sao chép tệp ra nơi lưu ngoài (Drive riêng của Owner); danh mục D8 để đối chiếu | Owner (nơi lưu), Claude (danh mục) |
| Cấu hình Auth/SMTP/redirect/mẫu thư | Băm và bản đọc lại; mẫu thư đã có trong repo; danh sách 19 URL ghi vào biên nhận (không bí mật) | Claude đọc lại; Owner xem |
| Secrets Edge | Owner giữ giá trị ở nơi riêng; repo chỉ có **tên** (mục 13 A) | Owner |
| Edge/mã | Git (`main`) + biên nhận phiên bản | Claude |

### 16.3 Quy trình diễn tập
**A — tổng hợp (bắt buộc, không đụng dữ liệu thật):**
1. Trên staging mới, nạp dữ liệu **giả** có đủ loại bảng (tài khoản thử, check-in giả, nội dung giả, tệp giả ở mỗi bucket).
2. Tạo bản sao lưu bằng cùng phương pháp sẽ dùng cho production (bản của Supabase nếu có; nếu không, kết xuất logic).
3. Khôi phục vào **project tạm** (project mới, rỗng, cùng vùng, xóa sau).
4. Đo: D0, D1, D5, D6, D8, D9 trên cả hai phía; triển khai 8 Edge lên project tạm, gọi không token = 401; đăng nhập thử bằng tài khoản thử; một RPC đọc nhờ token tài khoản thử. Ghi đồng hồ: từ lúc bắt đầu khôi phục đến lúc D5 khớp (RTO đo thật).
**B — dữ liệu thật (tùy chọn, ngoại lệ):** như A nhưng nguồn là bản sao lưu production sau dọn; **không** triển khai Edge, **không** gửi thư, chỉ D0, D1, D5, D8, D9 và đăng nhập thử bằng tài khoản **do Owner tạo trực tiếp trong project tạm**; xóa project tạm trong ngày.

### 16.4 Tiêu chí thành công đo được
- D5: mọi bảng `public` và `private`: số hàng bản khôi phục **bằng** nguồn (sai khác 0), trừ bảng phiên/token của Auth (không thuộc D5).
- D1: `tables_digest`, `functions_digest`, `trigger_count` **giống hệt** nguồn.
- D9: 0 dòng; D6: mọi công tắc giống nguồn (đều tắt).
- D8: số tệp và tổng dung lượng mỗi bucket khớp bản sao lưu tệp; cờ công khai bucket đúng (5 mục theo mục 13 A, riêng `reading-preview` và `teacher-private` riêng tư).
- Edge: 6 hàm `verify_jwt=true` trả 401 không token; 2 hàm công khai (`invite-open`, `mcy-feedback`) trả đúng mã từ chối khi thiếu nguồn gốc hợp lệ.
- Đăng nhập thử thành công; một RPC đọc của tài khoản thử chạy.
- Thời gian khôi phục đo bằng đồng hồ; Owner chấp nhận mức mất dữ liệu/thời gian (RPO/RTO) — **chưa có số**, ghi sau diễn tập.

### 16.5 Thời gian và chi phí (cần Owner xác nhận)
Thời gian ước tính của agent (chưa đo): A ≈ 0,5–1 ngày làm việc (Claude) + 30–60 phút Owner; B ≈ 2–3 giờ cộng chờ khôi phục. Chi phí: project tạm tính theo gói tổ chức nó nằm trong; PITR/sao lưu bổ sung: **CHƯA XÁC NHẬN — Owner xem Billing**; ước tính 10/2026 (USD 10/tháng tính toán thêm một project) là số cũ trong `SUPABASE_ALLOCATION_2026-10-05.md`, không dùng làm hóa đơn.

## 17. Những điều CHƯA XÁC NHẬN và chỗ Owner cần mở Dashboard xem
| # | Điều chưa xác nhận | Cần Owner mở xem | Dùng vào |
|---|---|---|---|
| 1 | Gói Supabase, sao lưu hằng ngày, PITR, giá | Supabase → Organization MagicpenDigital → Billing; project `mcy-staging` → Database → Backups | Mục 16, câu 4 |
| 2 | Số project Free còn chỗ; staging mới đặt ở tổ chức nào | Supabase → danh sách tổ chức và project (Nilaza Free và MagicpenDigital) | Câu 5 |
| 3 | Số bản migration thật trong sổ, bản cuối | Project → Database → Migrations (hoặc cho phép `list_migrations`) | Mục 5.2 điểm 2 |
| 4 | Danh sách Edge đang chạy, phiên bản, `verify_jwt` | Project → Edge Functions | Mục 13 A, E6 |
| 5 | Tên secret Edge đang đặt (chỉ tên) và việc **không có** khóa/cờ AI ở production | Project → Edge Functions → Secrets | Mục 7, 13 A |
| 6 | Auth: Site URL, 19 redirect, SMTP Resend, giới hạn thư, chính sách mật khẩu, bảo vệ tấn công | Project → Authentication → URL Configuration / Emails / Rate Limits / Sign In / Attack Protection | Mục 13 C, E7 |
| 7 | Số tài khoản, ai là tester thật/ai là tài khoản thử | Project → Authentication → Users (Owner xem email đầy đủ) + truy vấn D2 | Mục 6, 15 |
| 8 | Bucket và số tệp/dung lượng | Project → Storage | Mục 15, 16 |
| 9 | Cron/webhook/tiện ích cấu hình tay | Project → Database → Extensions / Webhooks | Mục 13 A |
| 10 | Vercel: biến theo phạm vi, tên miền gắn nhánh, Production Branch | Vercel → project `mcy` → Settings → Environment Variables / Domains / Git | Mục 13 B |
| 11 | Play: nộp xin Production có phụ thuộc backend không | Play Console → Kiểm thử → Closed testing → xin quyền truy cập Production | Câu 8 |
| 12 | Lịch nghỉ Tết 2027 chính thức | Thông báo của Nhà nước (dự kiến Mùng 1 khoảng 6/2/2027) | Mục 18 |
| 13 | Tính năng "khôi phục sang project mới" có trong gói không, mất bao lâu | Database → Backups → thẻ khôi phục; đo ở diễn tập | Mục 16 |

## 18. Lịch ngược từ ngày nộp Production
Ký hiệu: **S** = ngày nộp Production = T + 14 (T = ngày đủ 12 tester đã tham gia, đọc từ Play Console). Ngày ước tính của agent cho một Owner + Claude; chưa đo giờ thực tế.

### 18.1 Mốc cuối cho từng bước (hạn muộn nhất)
| Mốc | Việc phải xong | Phụ thuộc ai |
|---|---|---|
| **24/12/2026** | Owner đọc kế hoạch, mở 13 chỗ ở mục 17 (ít nhất #1, #2, #3), trả lời mục 12 | Owner |
| S-21 | Staging mới dựng xong và vân tay D1 khớp production | Owner (tạo project, secrets), Claude |
| S-14 | Diễn tập khôi phục A PASS; sub-plan R3 mã đã merge `main` với CI xanh | Claude |
| S-10 | Báo cáo dry-run dọn gửi Owner | Claude |
| S-7 | Owner duyệt danh sách; sao lưu L7; xóa L9 (trong khối ≤ 2 giờ); đọc lại | Owner |
| S-5 | (Tùy chọn) diễn tập B xong và project tạm đã xóa; Edge bản mới đã lên staging mới rồi production | Owner + Claude |
| S-3 | Vercel Production + tên miền; kiểm web; đối chiếu Auth/pháp lý; biên nhận | Owner + Claude |
| S-2 | Owner Day #2 trên bản dựng cuối gắn backend production | Owner |
| S-1 | Go/no-go; **đóng băng backend** (chỉ sửa lỗi chặn) | Owner + Claude |
| **S** | Nộp Production | Owner |
| S → hết đợt theo dõi | Không đổi backend; sự cố: bản vá `versionCode` cao hơn | — |

### 18.2 Bốn kịch bản (S = T + 14)
| Kịch bản | T | S | Kết luận |
|---|---|---|---|
| A (rất sớm) | 24/12 | 7/1/2027 | **Không kịp** làm hết trước S theo hạn S-21…S-3 (đường tới hạn tối thiểu ≈ 8–10 ngày làm việc kể từ 25/12, tức ≈ 8–12/1). Dùng câu 8: vẫn nộp ngày S, hoàn tất chuyển giao **trước khi bấm phát hành Production** |
| B | 31/12 | 14/1 | Kịp nếu bắt đầu ngay 25/12 và Owner phản hồi trong ngày; dư khoảng 2–4 ngày |
| C | 14/1 | 28/1 | Dư thời gian; **không đủ thừa** để tuần 1–16/2 làm việc cần Owner; hoàn tất chuyển giao trước 24/1 |
| D (muộn) | 28/1 | 11/2 | Rơi vào Tết: hạn chuyển giao phải xong **trước 31/1**; phát hành theo mốc Owner chọn (sau 15/2) |

### 18.3 Rủi ro Tết 2027
- Mùng 1 Tết dự kiến khoảng **6/2/2027** (**CHƯA XÁC NHẬN** lịch nghỉ chính thức). Owner có thể vắng, người dùng thưa, khó hỗ trợ và khó đo.
- Mốc Owner đã duyệt 17/12: nộp ngay khi đủ 14 ngày; phát hành **trước 3/2** hoặc **sau 15/2/2027**; mục tiêu nội bộ sẵn sàng 15/1.
- Với kế hoạch này: **mọi bước cần Owner (L1, L3, L5, L7, L9, L13, Dashboard) phải xong trước 31/1** hoặc dời sang sau 16/2; **không đổi backend 1/2–16/2** trừ lỗi chặn; không làm L9/L12/L13 vào tuần ngay trước Tết.
- Nếu T muộn hơn 14/1: ưu tiên làm xong **mọi việc không cần Owner** (E2, mã R3, rehearsal) trước 24/12–15/1 để phần Owner khi tới chỉ còn các bước ngắn.

## Cách thử
1. Owner đọc mục 1 (tóm tắt), mục 5.2 (năm điều bất ngờ), mục 12 (13 câu, mỗi câu đã có khuyến nghị); trả lời "theo đề xuất" cho cả 13 nếu đồng ý.
2. Owner mở Dashboard xem 13 chỗ ở mục 17 và gửi lại các con số (không gửi khóa, mật khẩu hay email của tester).
3. Sau khi Owner cho phép đọc-chỉ (câu 3): Claude chạy L0 và gửi bảng D2/D5/D7 đã rút gọn để Owner đánh dấu giữ/xóa; **chưa xóa gì**.
4. Chỉ khi Owner nói rõ từng yêu cầu ở bảng mục 14 mới có thao tác ghi, từng dòng một.

## Progress
- [x] 1 Đọc `AGENTS.md`, `PLAN.md`, kế hoạch chủ, skill `mcy-supabase-rollout`, tài liệu cấp phát Supabase, mã Edge/script/test liên quan (18/12, chỉ đọc repo)
- [x] 2 Lập kế hoạch R3 chuyển giao B1 (tài liệu này)
- [ ] 3 Owner trả lời mục 12 và gửi số liệu từ Dashboard (mục 17)
- [ ] 4 Gói mã R3 (bảng cho phép địa chỉ Edge, cổng AI, guard script, rehearsal cả chuỗi) — kế hoạch con riêng
- [ ] 5 Dựng staging mới (L1–L5) và diễn tập khôi phục A (L6)
- [ ] 6 Dry-run, duyệt, sao lưu, xóa dữ liệu tổng hợp (L7–L9); diễn tập B nếu Owner đồng ý (L10)
- [ ] 7 Triển khai Edge, chuyển Vercel, đổi tên vai trò, biên nhận (L11–L16)
