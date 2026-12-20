# T2-security-privacy — Riêng tư, bảo mật, tuân thủ nền tảng (20/12/2026)

**Vai:** rà soát riêng tư, bảo mật và tuân thủ nền tảng trước khi truyền thông. **Mô hình:** Opus 5.5, effort high. **Không phải thẩm định pháp lý.**
**Giả định (có thể sai):** web `motchutyoga.magicpendigital.com` đang theo `main` và dùng project Supabase `mhumbczqrzutdnraafhs` (staging, B1 giữ làm production); Play Closed testing đang chạy bản 1.0.7 (`versionCode` 9, 15/11), RC1 chưa tải lên.
**Phạm vi bằng chứng:** đọc mã ở `main` cục bộ (`8bf17f9`), 78 migration, Edge `_shared`, `public/*.html`, tài liệu phát hành; quan sát mạng bằng Playwright ở bản cục bộ (`127.0.0.1:5199`) và bản live (chỉ đọc, chế độ khách, không gửi form, không đăng nhập); tải bundle JS live và chạy `scripts/check-client-bundle-secrets.mjs` lên đó; đọc header HTTP live; `gh run list` và `gh api` (chỉ đọc) cho CI và bảo vệ nhánh.
**Công cụ:** Playwright Chromium (390×844, `vi-VN`), curl, gh, grep/python trên repo. Tệp bằng chứng: `reports/assets/T2-security-privacy/`.
**Giới hạn môi trường:** proxy chặn `*.supabase.co`, YouTube, `supabase.com`, `resend.com`, nên yêu cầu tới Supabase/YouTube chỉ được *ghi nhận là đã phát ra*, không có phản hồi. Không tra được giới hạn gói công khai của Supabase/Resend.
**CHƯA CHẠY:** mọi luồng có tài khoản (đăng ký, đồng bộ, xóa tài khoản, rút đồng ý), RLS/grant thực tế trên DB, Edge bằng JWT thật, APK/AAB, TalkBack, iPhone, lưu lượng bên trong trình phát YouTube, giới hạn thật của Supabase Auth/Resend (chi tiết ở cuối).

---

## 1. Bảng lệch giữa chính sách/khai báo và hành vi thật

| # | Chính sách hoặc khai báo nói | Hành vi thật (nguồn) | Lệch? | Finding |
|---|---|---|---|---|
| 1 | `privacy.html` 0.7 không có mục Góp ý | Trên live, khách thấy **Cá nhân → Góp ý** (quan sát A, `live-profile` + danh sách nút); Edge `mcy-feedback` v1 đã deploy (`docs/status/receipts/2026-12-09-early-access-feedback-staging.md:24`); lưu văn bản tự do ≤ 1.000 ký tự, tuỳ chọn phiên bản/màn/ngôn ngữ, email liên hệ khi bật, băm IP có muối theo ngày để giới hạn khách, giữ 12 tháng (`supabase/migrations/20261208172917_user_feedback.sql:5-25`) | **Có** | F-T2-05 |
| 2 | Data safety Console (27/10): tên, email, ID, sức khỏe tự báo | Mã ở `main` còn có: nhật ký buổi tập đồng bộ, bài đã lưu, nhật ký đồng ý, góp ý; đo lường (đóng) sẽ dùng `install_id` (`src/measure/measureClient.ts:314`) | **Có** (đội đã tự nêu ở `docs/release/PLAY_LISTING_PRODUCTION_1_0.vi.md:13-14`, bảng 1.3) | F-T2-06 |
| 3 | `privacy.html:69`: "Trình phát và **mã điều khiển phát** của YouTube chỉ được tải khi bạn nhấn Phát, qua miền youtube-nocookie.com" | Khi phát, app tải thêm `https://www.youtube.com/iframe_api` (miền youtube.com, không phải nocookie) (`src/courses/youtubeProgress.ts:58`; quan sát A ở cả local và live) | Nhỏ | F-T2-16 |
| 4 | Ghi chú Khám phá: "Video chỉ kết nối với YouTube khi bạn nhấn Phát" (`src/i18n/discover.ts:8`) | Ảnh xem trước tải từ `i.ytimg.com` ngay khi bắt đầu chuỗi Chút hoặc mở danh sách bài (quan sát A, bước `chut`); `privacy.html` và ghi chú trong trang khóa học (`discover.ts:23`) nói đúng | Nhỏ | F-T2-17 |
| 5 | Màn đồng ý: "Phiên bản hiện hành được hiển thị trước khi bạn đồng ý" và nút "Đã đồng ý **phiên bản 0.1**" | Không có liên kết tới điều khoản/chính sách trên màn đồng ý hay màn đăng ký (`src/screens/consent/*.tsx`, `src/screens/auth/*.tsx`: 0 `href`); văn bản công khai là privacy **0.7**, terms **0.2**; mã phiên bản bắt buộc vẫn `privacy-review-0.1`/`terms-review-0.1` (`src/backend/learnerData.ts:25-28`) | **Có** | F-T2-07 |
| 6 | `privacy.html` mục 3: "Phiên bản này không dùng AI" | Màn đồng ý vẫn hiện công tắc "Cho phép AI hỗ trợ trao đổi ngắn… gửi tới dịch vụ AI bên ngoài" (`src/screens/consent/ConsentScreen.tsx:20`; ảnh `local-consent.png`) dù `AI_CLIENT_ENABLED = false` | **Có** (gây hiểu nhầm) | F-T2-08 |
| 7 | `delete-account.html:38-44` liệt kê dữ liệu bị xóa: tài khoản, hồ sơ, check-in, nhật ký đồng ý | Thực tế còn xóa theo cascade: nhật ký buổi tập, bài đã lưu, góp ý gắn tài khoản (`20261130030555_practice_entries.sql:11`, `20261130173337_account_sync.sql:13,23`, `20261208172917_user_feedback.sql:34`) | Nhỏ (nói thiếu, không nói sai chiều có hại) | F-T2-18 |
| 8 | `privacy.html` mục 1: khách không gửi check-in lên máy chủ | Đúng: `persistCurrentCheckin` dừng khi chưa đăng nhập hoặc chưa đồng ý (`src/app/persistence.ts:97`); máy chủ cũng đòi đồng ý hiện hành (`20260927200654_consent_policy_versions.sql:40-75`). Duyệt khách trên live: **0 yêu cầu ghi** | Khớp | F-T2-01, F-T2-04 |
| 9 | `privacy.html` mục 3: không quảng cáo, không công cụ phân tích bên thứ ba | Đúng: live chỉ gọi tên miền app, Supabase Storage công khai (2 manifest), `i.ytimg.com`, YouTube; không cookie, không SDK phân tích | Khớp | F-T2-01 |
| 10 | Bảng đồng ý có "Nhận tin về nội dung mới" (marketing) | `privacy.html` không nói dữ liệu nào dùng cho tin marketing, gửi qua đâu | Nhỏ | gộp vào F-T2-08 |

## 2. Danh mục lưu lượng mạng quan sát (chế độ khách)

Tệp: `assets/T2-security-privacy/local-guest-network.json`, `live-guest-network.json`. Luồng: mở trang → "Trải nghiệm thử" → chạm "Cổ và vai" (bắt đầu chuỗi Chút) → chạm phát → Khám phá → Cá nhân.

| Bước | Host | Yêu cầu | Dữ liệu người dùng gửi đi | Nguồn |
|---|---|---|---|---|
| Tải trang | `motchutyoga.magicpendigital.com` | 20 GET tài nguyên tĩnh | Không | live |
| "Trải nghiệm thử" | `mhumbczqrzutdnraafhs.supabase.co` | `GET /storage/v1/object/public/content-published/manifest.json` | Không (IP, UA như mọi yêu cầu web) | live |
| Bắt đầu chuỗi Chút | `i.ytimg.com` | `GET /vi/<id>/hqdefault.jpg`, `referrerPolicy=no-referrer` (Referer rỗng) | IP/UA tới Google | local + live |
| Phát | `www.youtube-nocookie.com` | iframe `/embed/<id>?autoplay=1…&origin=<miền app>`, `referrerpolicy=strict-origin-when-cross-origin`, không `sandbox` | IP/UA, miền app | local + live |
| Phát | `www.youtube.com` | `GET /iframe_api` (script) | IP/UA, có thể kèm cookie youtube.com sẵn có của trình duyệt | local + live |
| Khám phá | `mhumbczqrzutdnraafhs.supabase.co` | `GET …/reading-published/manifest.json` | Không | live |
| Toàn luồng | — | **0 yêu cầu POST/PUT/DELETE**; 0 cookie; `sessionStorage` rỗng | — | local + live |

`localStorage` sau luồng: `mcy.welcomeSeen.v1`, `mcy.lessonMemory.v1` (bài đã mở và thời điểm). Khớp mục 1 của `privacy.html`. Lưu lượng bên trong iframe YouTube không quan sát được (host bị chặn): **CHƯA CHẠY**.

## 3. Rủi ro theo mức S0–S3

Không tìm thấy S0 có bằng chứng A/B trong phạm vi T2. Các mục S1 đều có đường vòng hoặc là điều kiện trước một kênh.

### S1
- **F-T2-05 Góp ý đang thu trên live nhưng chưa có trong chính sách 0.7 và Data safety.** Kích hoạt: bất kỳ khách nào gửi góp ý (đang mở cho mọi khách). Xác suất người dùng/nhà chức trách nhận ra: thấp–vừa; tác động uy tín/pháp lý cao hơn khi lưu lượng tăng. Có giảm nhẹ: màn góp ý tự nêu sẽ gửi gì (`src/i18n/feedback.ts:16-25`), nhưng không nói giữ 12 tháng, băm IP, cũng không nhắc đừng viết thông tin sức khỏe.
- **F-T2-06 Data safety Console lệch mã của RC1/Production.** Kích hoạt: tải RC1 (`versionCode` 10) mà không cập nhật Data safety; Play so khai báo với hành vi app. Xác suất bị Play nhắc/từ chối: vừa (C, không đọc được chính sách Play hiện hành).
- **F-T2-07 Đồng ý bắt buộc không cho đọc văn bản và ghi sai phiên bản.** Kích hoạt: mọi lần tạo tài khoản. Luật 91/2025 Điều 9 (theo gói câu hỏi luật sư trong repo) đòi người dùng biết rõ nội dung khi đồng ý; Nghị định 356 Điều 6 đòi kiểm chứng "với nội dung gì". Mã `privacy-review-0.1` không cho biết người dùng đã đồng ý bản 0.1 hay 0.7.
- **F-T2-09 (decision-risk) Nghĩa vụ pháp lý dữ liệu cá nhân chưa được xác nhận.** Repo tự ghi nhận Luật 91/2025/QH15 và Nghị định 356/2025 có hiệu lực 01/01/2026, thay Nghị định 13/2023 (`docs/product/EARLY_ACCESS_TERMS_DTS1_LEGAL_REVIEW_PACKET.vi.md:125-131`); app xử lý dữ liệu sức khỏe tự báo (nhóm nhạy cảm theo đọc hiểu ở dòng 215-226) và chuyển ra nước ngoài (Supabase Singapore, Vercel, Resend). Hồ sơ đánh giá tác động và hồ sơ chuyển xuyên biên giới (60 ngày) chưa có bằng chứng; 14 câu hỏi luật sư chưa có trả lời; Owner 3/12 "chưa cần luật sư". Truyền thông rộng làm rủi ro dễ bị chú ý hơn. *Đây là nhận diện rủi ro, không phải kết luận pháp lý.*
- **F-T2-10 (decision-risk) Miền dùng để truyền thông đi theo `main` mà không có cổng CI.** `main` không được bảo vệ (`gh api …/branches/main` → `protected:false`); 5/8 lần chạy gần nhất trên `main` không thành công (4 failure, 1 cancelled; 2 failure ngày 20/12); theo AGENTS.md mỗi lần đẩy `main` cập nhật `motchutyoga.magicpendigital.com`. Kích hoạt: một commit lỗi được đẩy trong lúc chạy quảng cáo. Xác suất: vừa–cao (nhiều agent đẩy `main` trong ngày).
- **F-T2-11 (decision-risk) Không có sao lưu/khôi phục, production = staging.** Gói Free, Owner 19/12 hoãn sao lưu Pro tới ≥ 1.000 người dùng/ngày (`PLAN.md` mục 4; `plans/active/2026-12-18-backend-b1-cutover.md:9,137`). Kích hoạt: migration lỗi, xóa nhầm, sự cố nhà cung cấp. Xác suất thấp, tác động cao (mất tài khoản, check-in, nhật ký, nội dung giảng viên; không khôi phục được).

### S2
- **F-T2-08** Màn đồng ý hiện công tắc AI (gửi dữ liệu tới AI bên ngoài) trong khi chính sách nói không có AI; công tắc marketing không có mô tả xử lý trong chính sách.
- **F-T2-12** Live không có header bảo mật: không CSP, không `frame-ancestors`/`X-Frame-Options`, không `Referrer-Policy`, `X-Content-Type-Options`, `Permissions-Policy` (`assets/…/live-response-headers.txt`; `vercel.json` không có `headers`). `staff.html` (workspace Owner) cùng miền nên có thể bị nhúng khung (clickjacking). Phiên Supabase nằm trong `localStorage`, nên một lỗi XSS sẽ lộ phiên. Giảm nhẹ hiện có: React 19, không `dangerouslySetInnerHTML`/`innerHTML` trong `src`, URL do giảng viên nhập bị máy chủ ép `https://`.
- **F-T2-13** Đăng ký bằng mã email không có CAPTCHA/chống bot (không thấy `captcha|turnstile|hcaptcha` trong `src` hay `supabase/config.toml`). Kích hoạt: bot hoặc đợt tăng đột biến gửi OTP tới địa chỉ bất kỳ → hết hạn mức gửi thư → người thật nhận 429 (app có câu báo an toàn, `src/backend/authRouting.ts:14-15`). Hạn mức thật của Resend/Supabase Auth: CHƯA KIỂM.
- **F-T2-14** Edge đọc khóa cũ `SUPABASE_SERVICE_ROLE_KEY` (8 chỗ) và `SUPABASE_ANON_KEY` (5 chỗ); AGENTS.md nói khóa cũ bị bỏ cuối 2026 và cần kế hoạch chuyển trước production; `plans/active/2026-12-05-lc1-reminders.md:122` nhắc "kế hoạch chuyển khóa chung" nhưng không tìm thấy kế hoạch đó. Ngày gỡ thật không kiểm được (supabase.com bị chặn, mức C). Nếu ngày gỡ rơi vào trước M1 thì nâng lên S1: góp ý, đồng bộ, workspace Owner sẽ hỏng; luồng khách xem video không phụ thuộc Edge.
- **F-T2-15** MFA cho Owner/giảng viên đã làm xong nhưng cờ đang tắt và chưa deploy (`PLAN.md` mục 2, B10/B11). Kích hoạt: lừa đảo email nhắm vào Owner khi app được chú ý. Tác động: xuất bản nội dung tới mọi học viên, đọc góp ý và email liên hệ.

### S3
- **F-T2-16** `iframe_api` tải từ `www.youtube.com`, chính sách nói nocookie.
- **F-T2-17** Ghi chú Khám phá nói chỉ kết nối YouTube khi nhấn Phát.
- **F-T2-18** `delete-account.html` liệt kê thiếu loại dữ liệu bị xóa.
- **F-T2-19** Sức chịu tải khi truyền thông: các trần do app tự đặt (góp ý khách 200/ngày toàn hệ thống, mỗi IP 3/ngày; link rủ bạn 2.000 dòng/ngày; tài khoản 1.000 góp ý/ngày) đóng có kiểm soát, không mất dữ liệu; giới hạn gói Free (cơ sở dữ liệu, egress, lượt gọi Edge, tạm dừng project) **không tìm thấy nguồn** trong môi trường này. Nội dung khách đọc từ Storage công khai qua CDN nên ít phụ thuộc Edge.

## 4. Điểm mạnh về riêng tư và bảo mật đã xác nhận

- **F-T2-01 (A)** Luồng khách gần như không để lại dấu: 0 yêu cầu ghi, 0 cookie, không SDK phân tích hay quảng cáo; chỉ 2 manifest công khai, ảnh xem trước (Referer rỗng) và trình phát nocookie khi nhấn phát.
- **F-T2-02 (B)** Kỷ luật backend: 219 định nghĩa `security definer`, **100% có `search_path` rỗng** (quét toàn bộ 78 migration); quyền EXECUTE cho `authenticated` chỉ ở 7 RPC "của tôi" (đồng ý, check-in, xóa tài khoản); bảng `private.*` thu hồi mọi quyền kể cả `service_role`; 6 bucket Storage không có policy `storage.objects` nên không ai liệt kê được tệp; góp ý khách chỉ lưu băm IP có muối đổi hằng ngày; `delete_my_account` khóa tuần tự, chặn tài khoản có vai trò staff, chỉ để lại một bản đếm không định danh.
- **F-T2-03 (A/B)** Bảo mật client: bundle live chỉ chứa khóa publishable `sb_publishable_…`, trình quét bí mật PASS trên 101 tệp live; React 19.2.7 (chặn URL `javascript:`), mọi liên kết ngoài có `rel="noopener noreferrer"`, ảnh YouTube `no-referrer`; Android `allowBackup="false"`, chỉ quyền `INTERNET`.
- **F-T2-04 (B)** Kiến trúc đồng ý: dữ liệu sức khỏe có đồng ý riêng, mặc định tắt, kiểm ở ranh giới ghi của máy chủ; đồng ý theo phiên bản cho `wellbeing_data` (0.2) và `notifications` (0.2); đo lường và AI bị đóng bằng hằng số trong bản dựng (`MEASURE_OFFER_OPEN=false`, `AI_CLIENT_ENABLED=false`); xóa tài khoản trong app có cascade; chính sách 0.7 mô tả rất cụ thể dữ liệu chỉ lưu trên máy, kể cả rủi ro máy dùng chung.
- **F-T2-20 (A/B)** CI được làm chặt: action ghim theo SHA, `permissions: contents: read`, `persist-credentials: false`, `npm audit --audit-level=high`, `check:ios15` gồm quét bí mật bundle; Edge công khai (`invite-open`, `mcy-feedback`, `mcy-measure`) kiểm origin, kích thước và có giới hạn riêng ở DB.

## 5. Khuyến nghị theo công sức (chỉ đề xuất; chữ "đã chốt" và chữ pháp lý do Owner quyết)

**S (≤ nửa ngày)**
1. Hoàn tất `privacy.html` 0.8 (bản nháp đã có ở `docs/release/drafts/privacy-0.8-draft.md`): thêm Góp ý (giữ 12 tháng, băm IP, email khi bật, khuyên không ghi thông tin sức khỏe), `iframe_api` từ youtube.com, mục marketing; sửa `delete-account.html` cho đủ loại dữ liệu. Owner duyệt chữ. (F-T2-05, 16, 18)
2. Sửa ghi chú Khám phá cho khớp `course.sourceNote`. (F-T2-17)
3. Thêm liên kết "Đọc điều khoản" và "Đọc chính sách" ngay trên thẻ bắt buộc của màn đồng ý; hiển thị đúng phiên bản công khai. Cần cổng thiết kế vì là màn người dùng thấy. (F-T2-07)
4. Ẩn công tắc AI ở màn đồng ý khi `AI_CLIENT_ENABLED=false` (Owner đã miễn đóng băng cho B12 gỡ AI khỏi client; xác nhận phạm vi). (F-T2-08)
5. Bật branch protection cho `main` với check bắt buộc "MCY quality baseline" (repo công khai nên bật được, `PLAN.md` mục 4 đã nêu), hoặc trỏ miền truyền thông sang nhánh chỉ cập nhật khi CI xanh. Owner quyết. (F-T2-10)

**M (1–3 ngày)**
6. Đổi mã phiên bản đồng ý bắt buộc khi văn bản 0.8 được duyệt (đồng ý lại một lần, theo đúng cơ chế version-aware sẵn có); cần migration và quy trình `mcy-supabase-rollout`. (F-T2-07)
7. Cập nhật Data safety cùng ngày tải RC1/RC2 theo bảng 1.3 (Owner nhập Console); chọn khai thận trọng cho YouTube (Q6). (F-T2-06)
8. Thêm header bảo mật ở `vercel.json`: bắt đầu bằng `frame-ancestors 'none'`/`X-Frame-Options: DENY` cho `staff.html`, `Referrer-Policy`, `X-Content-Type-Options`, rồi CSP ở chế độ report-only trước khi bắt buộc (phải cho phép YouTube, `i.ytimg.com`, Supabase); chạy `check:ios15` và bộ runtime. (F-T2-12)
9. Bật MFA staff theo `docs/release/STAFF_MFA_OWNER_STEPS.vi.md` trước đợt truyền thông. (F-T2-15)

**L (cần Owner/nhà cung cấp)**
10. Ít nhất một bản sao lưu logic (lược đồ + `auth` + tệp Storage) và một lần diễn tập khôi phục trước khi kéo người dùng có tài khoản; hoặc ghi rõ Owner chấp nhận rủi ro bằng văn bản. (F-T2-11)
11. Kế hoạch chuyển Edge sang khóa mới (`sb_secret_…`) có ngày, kiểm ngày Supabase gỡ khóa cũ. (F-T2-14)
12. Xác nhận với người có chuyên môn: loại chủ thể của Magicpen Digital, dữ liệu nhạy cảm, hồ sơ đánh giá tác động, hồ sơ chuyển xuyên biên giới (các câu C1–C9 có sẵn). (F-T2-09)
13. Bật CAPTCHA của Supabase Auth (cần thêm mã client, phải giữ iOS 15) hoặc ít nhất xác nhận hạn mức Resend/Auth và giới hạn theo IP trước khi chạy quảng cáo có kêu gọi đăng ký. (F-T2-13)

## 6. CHƯA CHẠY (cần backend, khóa hoặc thiết bị)
- Đăng ký, đăng nhập, đồng bộ, rút đồng ý, xóa tài khoản và xóa dữ liệu đã lưu trên live (cấm tạo tài khoản thật).
- Gửi góp ý thật (cấm gửi form); việc Edge `mcy-feedback` từ chối/nhận trên live.
- Kiểm quyền hiệu lực (`has_function_privilege`, `TRUNCATE`, `PUBLIC`) trên DB thật; RLS thật; Edge bằng JWT theo vai.
- Lưu lượng bên trong iframe YouTube; cookie bên thứ ba khi người dùng đã đăng nhập Google.
- Hạn mức thật của Supabase Free (DB, egress, Edge, tạm dừng) và Resend/Supabase Auth; ngày gỡ khóa legacy (supabase.com, resend.com bị chặn).
- APK/AAB RC1: Data safety so với bản dựng thật; Android WebView; iOS.
- Header/CSP của `staff.html` khi đăng nhập; phiên song song.
- Check-in khách đầy đủ trên live: script tự động không đi hết được luồng check-in; kết luận "khách không gửi check-in" dựa trên mã (B) và việc không thấy yêu cầu ghi khi duyệt khách (A một phần).

```json
{
  "agent": "T2-security-privacy",
  "model": "opus",
  "evidence_scope": "Đọc mã main 8bf17f9 (78 migration, Edge _shared, public/*.html, src/backend, src/measure, consent); Playwright chế độ khách trên local 127.0.0.1:5199 và live (chỉ đọc); quét bí mật bundle JS live; header HTTP live; gh run list/branch protection chỉ đọc. Không có backend, tài khoản, thiết bị; Supabase/YouTube/supabase.com/resend.com bị proxy chặn.",
  "scores": {
    "Khớp chính sách với hành vi thật (luồng khách, web)": {"score": 2.5, "evidence": ["F-T2-01", "F-T2-05", "F-T2-16", "F-T2-17"]},
    "Khớp Data safety với mã (Android)": {"score": 1.5, "evidence": ["F-T2-06", "F-T2-05"]},
    "Đồng ý và dữ liệu sức khỏe": {"score": 2.5, "evidence": ["F-T2-04", "F-T2-07", "F-T2-08"]},
    "Xóa tài khoản và quyền người dùng": {"score": 3, "evidence": ["F-T2-02", "F-T2-18"]},
    "Bảo mật client (khóa, XSS, header, liên kết ngoài)": {"score": 3, "evidence": ["F-T2-03", "F-T2-12"]},
    "Bảo mật backend (đọc mã)": {"score": 3.5, "evidence": ["F-T2-02", "F-T2-14", "F-T2-15"]},
    "CI, nhánh và cổng phát hành": {"score": 2, "evidence": ["F-T2-10", "F-T2-20"]},
    "Chịu tải và khôi phục khi truyền thông": {"score": 1.5, "evidence": ["F-T2-11", "F-T2-13", "F-T2-19"]},
    "Tuân thủ pháp lý dữ liệu cá nhân VN (nhận diện)": {"score": 1.5, "evidence": ["F-T2-09", "F-T2-07"]}
  },
  "channel_view": { "K-web": "conditional", "K-and-closed": "conditional", "K-and-prod": "not_ready" },
  "findings": [
    {"id": "F-T2-01", "title": "Luồng khách không gửi dữ liệu cá nhân, không cookie, không bên phân tích", "severity": "S3", "evidence_grade": "A", "affected": ["N1","N2"], "type": "strength",
     "observation": "Playwright local và live, luồng khách (chào → Trải nghiệm thử → Chút → phát → Khám phá → Cá nhân): 0 yêu cầu POST/PUT/DELETE, 0 cookie, sessionStorage rỗng; bên ngoài chỉ có 2 manifest Storage công khai, i.ytimg.com (Referer rỗng), youtube-nocookie.com và www.youtube.com/iframe_api khi phát. localStorage chỉ có welcomeSeen và lessonMemory.",
     "interpretation": "Người mới và người thận trọng có thể thử app mà gần như không để lại dữ liệu; khớp cam kết 'không quảng cáo, không phân tích bên thứ ba'. Là điểm mạnh dùng được trong thông điệp truyền thông.",
     "recommendation": "Giữ nguyên; kiểm lại mỗi khi bật đo lường (P1-1).", "effort": "S", "needs_owner": false,
     "evidence": ["reports/assets/T2-security-privacy/live-guest-network.json", "reports/assets/T2-security-privacy/local-guest-network.json", "public/privacy.html:56"]},
    {"id": "F-T2-02", "title": "Kỷ luật quyền ở backend chặt chẽ", "severity": "S3", "evidence_grade": "B", "affected": ["N3","N4"], "type": "strength",
     "observation": "219 hàm security definer đều có search_path rỗng; EXECUTE cho authenticated chỉ ở 7 RPC của chính người dùng; bảng private thu hồi mọi quyền; 6 bucket không có policy storage.objects; góp ý khách lưu băm IP có muối theo ngày; delete_my_account khóa tuần tự, chặn tài khoản staff, chỉ để bản đếm ẩn danh.",
     "interpretation": "Giảm mạnh khả năng lộ dữ liệu giữa người dùng khi số tài khoản tăng; đúng quy tắc của AGENTS.md. Chưa chứng minh trên DB thật.",
     "recommendation": "Khi có lệnh Owner, đọc lại quyền hiệu lực trên DB thật (has_function_privilege, TRUNCATE, PUBLIC) trước khi truyền thông rộng.", "effort": "S", "needs_owner": false,
     "evidence": ["supabase/migrations/20261023171210_delete_my_account.sql", "supabase/migrations/20261208172917_user_feedback.sql:1-80", "supabase/migrations/20261109022545_content_publication.sql:9"]},
    {"id": "F-T2-03", "title": "Bundle client sạch bí mật, liên kết ngoài an toàn, Android không sao lưu dữ liệu", "severity": "S3", "evidence_grade": "A", "affected": ["N1","N2","N3"], "type": "strength",
     "observation": "Quét bí mật bundle JS live: PASS (101 tệp), chỉ có khóa sb_publishable; React 19.2.7; không dangerouslySetInnerHTML/innerHTML trong src; mọi target=_blank có noopener; verify_url và meeting_url bị máy chủ ép https; AndroidManifest allowBackup=false, chỉ quyền INTERNET.",
     "interpretation": "Rủi ro lộ khóa và XSS qua nội dung nhúng thấp.",
     "recommendation": "Giữ check:bundle-secrets trong CI.", "effort": "S", "needs_owner": false,
     "evidence": ["reports/assets/T2-security-privacy/live-bundle-secret-scan.txt", "android/app/src/main/AndroidManifest.xml:5", "supabase/migrations/20261129161719_teacher_certificates.sql:148"]},
    {"id": "F-T2-04", "title": "Đồng ý dữ liệu sức khỏe tách riêng, mặc định tắt, kiểm ở máy chủ", "severity": "S3", "evidence_grade": "B", "affected": ["N2","N3"], "type": "strength",
     "observation": "Check-in chỉ gửi khi đăng nhập và có đồng ý wellbeing_data; RPC lưu check-in đòi đồng ý hiện hành; wellbeing 0.2 và notifications 0.2 theo phiên bản; đo lường và AI đóng bằng hằng số; chính sách nêu rõ dữ liệu chỉ trên máy và rủi ro máy dùng chung.",
     "interpretation": "Phù hợp người thận trọng; nền tảng tốt cho nghĩa vụ đồng ý riêng với dữ liệu nhạy cảm.",
     "recommendation": "Giữ; áp cùng cơ chế phiên bản cho terms/privacy (xem F-T2-07).", "effort": "S", "needs_owner": false,
     "evidence": ["src/app/persistence.ts:97", "supabase/migrations/20260927200654_consent_policy_versions.sql:40-75", "src/measure/measure.ts:17", "src/app/aiClientGate.ts:7"]},
    {"id": "F-T2-05", "title": "Góp ý đang thu trên live nhưng chưa có trong privacy 0.7 và Data safety", "severity": "S1", "evidence_grade": "A", "affected": ["N1","N2","N3"], "type": "defect",
     "observation": "Live, chế độ khách: Cá nhân có mục 'Góp ý'. Edge mcy-feedback v1 đã deploy trên project đang phục vụ web. Lưu văn bản tự do ≤1.000 ký tự, tuỳ chọn phiên bản/màn/ngôn ngữ, email khi bật, băm IP có muối, giữ 12 tháng. privacy.html 0.7 không nhắc; Data safety 27/10 không có.",
     "interpretation": "Thu dữ liệu chưa được công bố trong chính sách; văn bản tự do có thể chứa thông tin sức khỏe. Rủi ro uy tín/pháp lý tăng theo lưu lượng truyền thông. Màn góp ý có nêu một phần dữ liệu gửi đi nên mức độ giảm nhẹ.",
     "recommendation": "Phát hành privacy 0.8 có mục Góp ý (thời hạn, băm IP, email, lời nhắc không ghi thông tin sức khỏe) trước khi truyền thông; khai trong Data safety trước khi tải RC1.", "effort": "S", "needs_owner": true,
     "evidence": ["reports/assets/T2-security-privacy/live-profile.png", "docs/status/receipts/2026-12-09-early-access-feedback-staging.md:24", "supabase/migrations/20261208172917_user_feedback.sql:5-25", "docs/release/PLAY_LISTING_PRODUCTION_1_0.vi.md:13"]},
    {"id": "F-T2-06", "title": "Data safety trên Console lệch mã của RC1/Production", "severity": "S1", "evidence_grade": "B", "affected": ["N3"], "type": "gap",
     "observation": "Console 27/10 chỉ khai tên, email, ID, sức khỏe tự báo. Mã có thêm nhật ký buổi tập, bài đã lưu, nhật ký đồng ý, góp ý; đo lường (sẽ mở) dùng install_id; YouTube nhúng khai 'không chia sẻ'.",
     "interpretation": "Tải RC1 hoặc nộp Production với khai báo cũ có thể vi phạm chính sách dữ liệu người dùng của Play; bản 1.0.7 hiện tại có thể chưa chứa các tính năng này nên lệch chủ yếu phát sinh từ RC1.",
     "recommendation": "Cập nhật Data safety theo bảng 1.3 cùng ngày tải RC1; khai 'Mã định danh thiết bị' khi mở đo lường; chọn khai thận trọng cho YouTube.", "effort": "M", "needs_owner": true,
     "evidence": ["docs/release/PLAY_LISTING_PRODUCTION_1_0.vi.md:59-87", "src/measure/measureClient.ts:314"]},
    {"id": "F-T2-07", "title": "Đồng ý bắt buộc không cho đọc văn bản và ghi sai phiên bản", "severity": "S1", "evidence_grade": "A", "affected": ["N3"], "type": "defect",
     "observation": "Màn đồng ý và màn đăng ký không có liên kết tới điều khoản/chính sách; thẻ bắt buộc hiện 'Đã đồng ý phiên bản 0.1' và câu 'Phiên bản hiện hành được hiển thị trước khi bạn đồng ý'; văn bản công khai là privacy 0.7 và terms 0.2; mã phiên bản bắt buộc vẫn privacy-review-0.1/terms-review-0.1.",
     "interpretation": "Bằng chứng đồng ý không chứng minh được người dùng đã đồng ý văn bản nào; câu trên màn hình không đúng; điều 10 của chính sách hứa hỏi lại khi đổi nhưng cơ chế chưa được dùng cho privacy/terms. Rủi ro theo Luật 91/2025 Điều 9 và Nghị định 356 Điều 6 (theo gói câu hỏi luật sư trong repo).",
     "recommendation": "Thêm liên kết đọc văn bản trên thẻ bắt buộc (qua cổng thiết kế), hiển thị đúng số phiên bản, đổi mã phiên bản khi privacy 0.8 được duyệt để người dùng đồng ý lại một lần.", "effort": "M", "needs_owner": true,
     "evidence": ["reports/assets/T2-security-privacy/local-consent.png", "src/backend/learnerData.ts:25-28", "src/screens/consent/ConsentScreen.tsx:18", "public/privacy.html:25", "public/privacy.html:112-113"]},
    {"id": "F-T2-08", "title": "Màn đồng ý hiện công tắc AI và marketing không khớp chính sách", "severity": "S2", "evidence_grade": "A", "affected": ["N2","N3"], "type": "defect",
     "observation": "Màn đồng ý hiện 'Cho phép AI hỗ trợ trao đổi ngắn… gửi tới dịch vụ AI bên ngoài' dù AI_CLIENT_ENABLED=false và privacy.html nói phiên bản này không dùng AI; có công tắc 'Nhận tin về nội dung mới' nhưng chính sách không mô tả xử lý cho mục đích này.",
     "interpretation": "Người thận trọng có thể mất tin cậy ('app nói không AI nhưng xin đồng ý AI'); người duyệt Play có thể hỏi; ghi sự kiện đồng ý cho xử lý không tồn tại.",
     "recommendation": "Ẩn công tắc AI khi cổng AI tắt (trong phạm vi B12 đã miễn đóng băng); thêm mục marketing vào privacy 0.8 hoặc ẩn công tắc tới khi có kênh gửi tin.", "effort": "S", "needs_owner": true,
     "evidence": ["src/screens/consent/ConsentScreen.tsx:20-23", "src/app/aiClientGate.ts:7", "public/privacy.html:56", "reports/assets/T2-security-privacy/local-consent.png"]},
    {"id": "F-T2-09", "title": "Nghĩa vụ theo Luật Bảo vệ dữ liệu cá nhân 2025 chưa được xác nhận", "severity": "S1", "evidence_grade": "B", "affected": ["N2","N3","N4"], "type": "decision-risk",
     "observation": "Tài liệu repo ghi Luật 91/2025/QH15 và Nghị định 356/2025 hiệu lực 01/01/2026, thay Nghị định 13/2023; app xử lý dữ liệu sức khỏe tự báo, chuyển ra nước ngoài (Supabase Singapore, Vercel, Resend). Không có bằng chứng hồ sơ đánh giá tác động hay hồ sơ chuyển xuyên biên giới; 14 câu hỏi luật sư chưa trả lời; chính sách không gọi tên dữ liệu nhạy cảm hay căn cứ pháp lý.",
     "interpretation": "Truyền thông rộng làm tăng mức hiển thị và khả năng bị khiếu nại hoặc kiểm tra. Đây là nhận diện rủi ro, không phải kết luận pháp lý; người soạn trong repo cũng tự ghi là cách đọc của người không chuyên.",
     "recommendation": "Owner xác nhận loại chủ thể, nhu cầu lập hồ sơ (C6, C8, C9) với người có chuyên môn trước truyền thông có trả phí; hoặc ghi văn bản chấp nhận rủi ro (đã có ở Owner Day #2).", "effort": "L", "needs_owner": true,
     "evidence": ["docs/product/EARLY_ACCESS_TERMS_DTS1_LEGAL_REVIEW_PACKET.vi.md:125-131", "docs/product/EARLY_ACCESS_TERMS_DTS1_LEGAL_REVIEW_PACKET.vi.md:195-240", "public/privacy.html:69", "docs/release/PLAY_LISTING_PRODUCTION_1_0.vi.md:302"]},
    {"id": "F-T2-10", "title": "Miền truyền thông theo main không có cổng CI", "severity": "S1", "evidence_grade": "A", "affected": ["N1","N2","N3","N4"], "type": "decision-risk",
     "observation": "Nhánh main không được bảo vệ; trong 8 lần chạy CI gần nhất trên main có 4 failure (2 ngày 20/12, 2 ngày 18/12) và 1 cancelled; theo AGENTS.md mỗi lần đẩy main cập nhật motchutyoga.magicpendigital.com; nhiều agent đẩy main trong ngày.",
     "interpretation": "Một commit lỗi có thể lên ngay miền đang chạy quảng cáo, làm hỏng ấn tượng đầu tiên; quy tắc 'CI đỏ thì không phát hành' hiện chỉ là quy ước, không bị máy cưỡng chế cho web.",
     "recommendation": "Bật branch protection với check bắt buộc, hoặc trỏ miền truyền thông sang nhánh/Production chỉ cập nhật sau CI xanh; nắm cách rollback Vercel.", "effort": "S", "needs_owner": true,
     "evidence": ["reports/assets/T2-security-privacy/ci-and-branch-protection.txt", "AGENTS.md (Branches and outside actions)", "PLAN.md mục 4 CI"]},
    {"id": "F-T2-11", "title": "Không có sao lưu/khôi phục, production là project staging", "severity": "S1", "evidence_grade": "B", "affected": ["N3","N4"], "type": "decision-risk",
     "observation": "Gói Supabase Free, chưa có bản sao lưu hay PITR; Owner 19/12 hoãn sao lưu tới khi có ≥1.000 người dùng/ngày; B1 giữ project hiện tại làm production; sao lưu DB không gồm tệp Storage và cấu hình.",
     "interpretation": "Khi kéo người dùng đăng ký, một sự cố migration hay xóa nhầm có thể làm mất vĩnh viễn tài khoản, check-in, nhật ký buổi tập và nội dung giảng viên. Luồng khách xem video ít bị ảnh hưởng.",
     "recommendation": "Ít nhất một bản kết xuất logic (gồm auth và Storage) và một lần diễn tập khôi phục trước khi truyền thông kêu gọi đăng ký; hoặc Owner ghi văn bản chấp nhận rủi ro.", "effort": "L", "needs_owner": true,
     "evidence": ["PLAN.md mục 4 (Quyết định 19/12, 18/12)", "plans/active/2026-12-18-backend-b1-cutover.md:9", "plans/active/2026-12-18-backend-b1-cutover.md:137-138"]},
    {"id": "F-T2-12", "title": "Live thiếu header bảo mật (CSP, chống nhúng khung)", "severity": "S2", "evidence_grade": "A", "affected": ["N3","N4"], "type": "gap",
     "observation": "Header live chỉ có HSTS; không CSP, không X-Frame-Options/frame-ancestors, Referrer-Policy, X-Content-Type-Options, Permissions-Policy; vercel.json không khai headers; staff.html cùng miền; phiên Supabase lưu trong localStorage.",
     "interpretation": "Hiện chưa thấy lỗi XSS, nhưng không có lớp phòng thủ thứ hai; workspace Owner có thể bị nhúng khung.",
     "recommendation": "Thêm header qua vercel.json, bắt đầu bằng chống nhúng khung cho staff.html và CSP report-only; chạy check:ios15 và bộ runtime trước khi bắt buộc.", "effort": "M", "needs_owner": false,
     "evidence": ["reports/assets/T2-security-privacy/live-response-headers.txt", "vercel.json"]},
    {"id": "F-T2-13", "title": "Đăng ký bằng mã email không có chống bot", "severity": "S2", "evidence_grade": "B", "affected": ["N1","N3"], "type": "gap",
     "observation": "Không có captcha/turnstile/hcaptcha trong src hay supabase/config.toml; đăng nhập/đăng ký gửi mã qua Resend SMTP; app đã có câu báo an toàn cho 429.",
     "interpretation": "Khi truyền thông, bot hoặc đợt tăng đột biến có thể làm hết hạn mức gửi thư, người thật không đăng ký được (bị chặn nhưng không mất dữ liệu). Hạn mức thật chưa kiểm được.",
     "recommendation": "Owner xem Auth Rate Limits và gói Resend trên Dashboard; cân nhắc CAPTCHA Supabase (cần mã client, giữ iOS 15) trước chiến dịch kêu gọi đăng ký.", "effort": "M", "needs_owner": true,
     "evidence": ["src/backend/authRouting.ts:14-15", "supabase/config.toml", "docs/release/MCY_AUTH_SMTP_RESEND_SETUP_2026-10-11.md:7"]},
    {"id": "F-T2-14", "title": "Edge dùng khóa Supabase cũ, chưa có kế hoạch chuyển", "severity": "S2", "evidence_grade": "B", "affected": ["N3","N4"], "type": "gap",
     "observation": "Edge đọc SUPABASE_SERVICE_ROLE_KEY (8 chỗ) và SUPABASE_ANON_KEY (5 chỗ); AGENTS.md nói khóa cũ bị bỏ cuối 2026 và cần kế hoạch chuyển trước production; không tìm thấy 'kế hoạch chuyển khóa chung' được nhắc ở lc1-reminders.",
     "interpretation": "Nếu ngày gỡ thật rơi gần M1 (chưa kiểm được, mức C), góp ý, đồng bộ và workspace Owner sẽ hỏng; luồng khách xem video không phụ thuộc Edge.",
     "recommendation": "Kiểm ngày gỡ trên Dashboard/tài liệu Supabase và lập kế hoạch chuyển sang khóa mới; nâng lên S1 nếu ngày gỡ trước M1.", "effort": "M", "needs_owner": true,
     "evidence": ["supabase/functions/_shared (Deno.env.get SUPABASE_SERVICE_ROLE_KEY)", "AGENTS.md (Security and data boundaries)", "plans/active/2026-12-05-lc1-reminders.md:122"]},
    {"id": "F-T2-15", "title": "MFA cho Owner/giảng viên chưa bật", "severity": "S2", "evidence_grade": "B", "affected": ["N4"], "type": "gap",
     "observation": "B10/B11 MFA đã làm và đẩy main, cờ tắt mặc định, chưa áp migration/deploy; staff.html công khai trên cùng miền.",
     "interpretation": "Khi app được chú ý, lừa đảo nhắm vào email Owner có tác động lớn: xuất bản nội dung tới mọi học viên, đọc góp ý và email liên hệ.",
     "recommendation": "Bật MFA staff theo hướng dẫn Owner trước đợt truyền thông.", "effort": "M", "needs_owner": true,
     "evidence": ["PLAN.md mục 2 (Kế hoạch 19/12 · B)", "docs/release/STAFF_MFA_OWNER_STEPS.vi.md"]},
    {"id": "F-T2-16", "title": "Mã điều khiển YouTube tải từ youtube.com, chính sách nói nocookie", "severity": "S3", "evidence_grade": "A", "affected": ["N1","N2"], "type": "defect",
     "observation": "Khi phát, app chèn script https://www.youtube.com/iframe_api; privacy.html:69 nói trình phát và mã điều khiển tải qua youtube-nocookie.com.",
     "interpretation": "Lệch nhỏ về chữ; youtube.com có thể nhận cookie sẵn có của người dùng.",
     "recommendation": "Sửa câu chữ trong privacy 0.8, hoặc chuyển sang giao tiếp postMessage như src/staff/YoutubePreview.tsx.", "effort": "S", "needs_owner": true,
     "evidence": ["src/courses/youtubeProgress.ts:58", "public/privacy.html:69", "reports/assets/T2-security-privacy/live-guest-network.json"]},
    {"id": "F-T2-17", "title": "Ghi chú Khám phá nói chỉ kết nối YouTube khi nhấn Phát", "severity": "S3", "evidence_grade": "A", "affected": ["N2"], "type": "defect",
     "observation": "discover.courseNote: 'Video chỉ kết nối với YouTube khi bạn nhấn Phát'; ảnh xem trước tải từ i.ytimg.com khi bắt đầu chuỗi Chút hoặc mở danh sách.",
     "interpretation": "Câu trong app nói chặt hơn hành vi thật, trong khi course.sourceNote và privacy.html đã nói đúng.",
     "recommendation": "Dùng cùng ý với course.sourceNote.", "effort": "S", "needs_owner": true,
     "evidence": ["src/i18n/discover.ts:8", "src/i18n/discover.ts:23", "reports/assets/T2-security-privacy/live-guest-network.json"]},
    {"id": "F-T2-18", "title": "Trang xóa tài khoản liệt kê thiếu dữ liệu bị xóa", "severity": "S3", "evidence_grade": "B", "affected": ["N3"], "type": "defect",
     "observation": "delete-account.html chỉ liệt kê tài khoản, hồ sơ, check-in, nhật ký đồng ý; migration cho thấy nhật ký buổi tập, bài đã lưu, góp ý gắn tài khoản cũng bị xóa theo cascade.",
     "interpretation": "Nói thiếu, không gây hại, nhưng người duyệt Play và người dùng không thấy đủ.",
     "recommendation": "Bổ sung danh sách trong bản cập nhật cùng privacy 0.8.", "effort": "S", "needs_owner": true,
     "evidence": ["public/delete-account.html:38-44", "supabase/migrations/20261130030555_practice_entries.sql:11", "supabase/migrations/20261130173337_account_sync.sql:13"]},
    {"id": "F-T2-19", "title": "Sức chịu tải khi truyền thông chưa định lượng", "severity": "S3", "evidence_grade": "C", "affected": ["N1","N3"], "type": "gap",
     "observation": "App tự đặt trần có kiểm soát: góp ý khách 200/ngày toàn hệ thống, mỗi IP 3/ngày; link rủ bạn 2.000/ngày; nội dung khách đọc từ Storage công khai. Giới hạn gói Free (DB, egress, Edge, tạm dừng project) không tìm thấy nguồn trong môi trường này.",
     "interpretation": "Các trần đóng an toàn (không mất dữ liệu) nhưng có thể âm thầm chặn góp ý hay đếm link trong ngày cao điểm.",
     "recommendation": "Owner đọc trang Usage của Supabase/Vercel trước và trong chiến dịch; đặt cảnh báo mức dùng nếu gói hỗ trợ.", "effort": "S", "needs_owner": true,
     "evidence": ["supabase/migrations/20261208172917_user_feedback.sql:12-14", "supabase/functions/_shared/inviteOpen.ts:4"]},
    {"id": "F-T2-20", "title": "Quy trình CI được làm chặt", "severity": "S3", "evidence_grade": "B", "affected": ["N4"], "type": "strength",
     "observation": "Action ghim SHA, permissions contents: read, persist-credentials false, npm audit high, check:ios15 kèm quét bí mật bundle; Edge công khai kiểm origin/kích thước và có giới hạn ở DB.",
     "interpretation": "Giảm rủi ro chuỗi cung ứng và lộ bí mật; điểm yếu nằm ở việc CI chưa là cổng bắt buộc (F-T2-10).",
     "recommendation": "Giữ; biến thành check bắt buộc.", "effort": "S", "needs_owner": false,
     "evidence": [".github/workflows/quality.yml:1-40", "supabase/config.toml"]}
  ],
  "not_run": [
    "Đăng ký, đăng nhập, đồng bộ, rút đồng ý, xóa tài khoản, xóa dữ liệu đã lưu trên live (cấm tạo tài khoản thật)",
    "Gửi góp ý thật lên live (cấm gửi form)",
    "Quyền hiệu lực và RLS trên DB thật; Edge bằng JWT theo vai",
    "Lưu lượng bên trong iframe YouTube; cookie bên thứ ba khi đã đăng nhập Google",
    "Hạn mức thật Supabase Free, Supabase Auth email, Resend; ngày gỡ khóa legacy (supabase.com, resend.com bị chặn)",
    "APK/AAB RC1 so với Data safety; Android WebView; iOS",
    "Check-in khách đầy đủ trên live (script không đi hết luồng; kết luận dựa trên mã)",
    "Header/CSP của staff.html khi đã đăng nhập; phiên song song"
  ]
}
```
