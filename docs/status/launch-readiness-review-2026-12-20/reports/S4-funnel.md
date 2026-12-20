# S4-funnel — Phễu truy cập → bắt đầu → đăng ký → quay lại, và đo lường

**Vai:** chuyên gia phễu, đánh giá **bề mặt truyền thông** (không đánh giá chất lượng từng tính năng). Mô hình Sonnet 5.5, effort high. Ngày 20/12/2026, commit `8bf17f9` (HEAD của `main`).

**Giả định (có thể sai):** (1) truyền thông đầu tiên sẽ trỏ người dùng vào web `motchutyoga.magicpendigital.com` (quảng cáo, bài đăng, Zalo/Facebook) và mời Android Closed testing; (2) người nhận link phần lớn mở trên điện thoại, một phần trong trình duyệt nhúng của Zalo/Facebook; (3) "đã chốt" (chỉ tiếng Việt, không AI, không thu phí, đóng băng tính năng tới hết M1, ba dòng lợi ích màn chào) là bối cảnh, không bị bác bỏ.

**Phạm vi bằng chứng:** bản **live** (`https://motchutyoga.magicpendigital.com`, chỉ GET/HEAD và chạy trình duyệt; không tạo tài khoản, không gửi form, không bấm link có mã `k`/`m` để không làm tăng bộ đếm `invite-open`) và bản **local** (`http://127.0.0.1:5199`, chỉ dùng để đối chiếu, mọi số đo chính lấy từ live). Mã trong `src/`, `public/`, `index.html`, tài liệu `docs/release/`, `plans/`, `PLAN.md`. Nguồn từng quan sát ghi rõ "live" hay "local".

**Công cụ:** Playwright (Chromium, 390×844 và 1280×900, `vi-VN`), `curl`, đọc mã. Ảnh và đầu ra ở `reports/assets/S4/`.

**CHƯA CHẠY / ngoài tầm:** phát video YouTube (host `youtube.com`, `youtube-nocookie.com`, `i.ytimg.com` bị chặn ở môi trường này, nên "Phát → video chạy" không kiểm được); trình dựng xem trước thật của Zalo/Facebook/Messenger/X (không dùng, chỉ đọc thẻ HTML); trình duyệt nhúng của Zalo/Facebook; đăng ký tài khoản đầu-cuối và thư xác minh (cấm tạo tài khoản); Play Console, bản cài Android, Closed testing thật; iPhone/iOS 15 thật; bảng điều khiển Vercel/Supabase (không dùng khoá); Vercel Web Analytics (không thể biết đã bật hay chưa).

---

## 1. Sơ đồ phễu (các bước, số chạm, bằng chứng)

Quy ước đếm chạm: mỗi lần chạm vào một điều khiển, tính cả nút **Phát**. Đo trên **live**, 390×844.

### 1.1 Web, lối A: link gốc (quảng cáo, bài đăng trỏ vào trang chủ)
| # | Bước | Chạm | Quan sát | Bằng chứng |
|---|---|---|---|---|
| 0 | Mở `/` | 0 | Khung chờ tĩnh (logo + "Một chút yoga / Vạn chút an yên") hiện trước khi JS tải; màn chào hiện đầy đủ. Mạng giả lập 4G thấp (1,6 Mbps, RTT 150 ms, CPU chậm 4 lần): FCP ≈ 1,06 s, LCP ≈ 2,9 s, nút "Trải nghiệm thử" bấm được sau ≈ 2,7 s; không giả lập: FCP 150–220 ms | `assets/S4/live-perf.json` (A) |
| 1 | Màn chào, bấm "Trải nghiệm thử" | 1 | Vào thẳng Hôm nay, không đăng nhập, không hỏi đồng ý | `assets/S4/live-welcome-m390.png` (A) |
| 2 | Hôm nay, bấm một vùng ("Cổ và vai") | 2 | Mở chuỗi 4 bài, thẻ video có nút Phát | `assets/S4/live-03-after-region.png` (A) |
| 3 | Bấm **Phát** | 3 | Tải iframe YouTube (`autoplay=1`); video chạy hay không: **CHƯA CHẠY** | `src/screens/chut/ChutSequenceScreen.tsx:244` (B) |

Kết quả: **3 chạm** tới bài đầu (khớp mục tiêu Owner "≤ 3 chạm"). Lần mở sau, màn chào không hiện nữa, bắt đầu ở Hôm nay (`src/app/welcomeSeen.ts`, B) nên chỉ còn 2 chạm.
Đường khác tới bài đầu (đo thêm, live): Khám phá → "Bắt đầu ngày 1" của chương trình 7 ngày = **4 chạm** (Trải nghiệm thử, tab Khám phá, Bắt đầu ngày 1, Phát). Hôm nay **không** hiện thẻ "7 ngày làm quen" cho khách mới; thẻ chỉ hiện ở Khám phá, hoặc ở Hôm nay sau khi đã bắt đầu (`src/screens/programme/ProgrammeCards.tsx:21`, B; live: chữ "7 ngày" không có trên Hôm nay lần đầu, A).

### 1.2 Web, lối B: link chia sẻ chủ đề `/tap/<chủ đề>` (do app tạo ra khi "Rủ bạn tập cùng" hoặc thẻ chia sẻ)
| # | Bước | Chạm | Quan sát | Bằng chứng |
|---|---|---|---|---|
| 0 | Mở `/tap/co-vai` | 0 | Trang tĩnh có thẻ Open Graph đầy đủ, ảnh 1200×630; chuyển sang `/?chuoi=co-vai` sau ≈ 0,4 s (mobile) tới 1,1 s (máy tính) | `public/tap/co-vai.html`, `assets/S4/live-invite-m390.png` (A) |
| 1 | Chuỗi mở sẵn, dòng "Bạn được rủ tập một chút. Không cần tài khoản." | 0 | Bỏ qua màn chào | `live-invite-m390.png`, `live-invite-d1280.png` (A) |
| 2 | Bấm **Phát** | 1 | như trên (video: **CHƯA CHẠY**) | (A, phần UI) |

Kết quả: **1 chạm**, không đăng nhập. Phạm vi: chỉ 4 chủ đề (`co-vai`, `lung`, `hong-chan`, `toan-than`; `src/share/inviteLink.ts:19-24`, B); `/tap/xyz` trả 404 (A, `live-http-probe.txt`).

### 1.3 Điểm mời đăng ký (khách → tài khoản)
| Điểm | Khi nào | Lý do nêu cho người dùng | Ma sát | Bằng chứng |
|---|---|---|---|---|
| Sheet "Lưu cảm nhận và Hành trình của bạn" sau buổi Chút | Chỉ khách, từ **buổi thứ 2**, sau khi đã trả lời câu hỏi sau buổi; "Để sau" hoãn 3 buổi; tối đa 3 lần; tối đa 1 lần mỗi lần mở app | "Giữ khi đổi điện thoại. Bạn vẫn xem bài mà không cần tài khoản." | Đóng được không phạt | `src/chut/chutMemory.ts:9-11,46-51`, `src/screens/chut/ChutEndScreen.tsx:135-142,241-246` (B) |
| Sau khi khách lưu check-in | Lần lưu đầu | "Đã lưu trên máy này. Tạo tài khoản để giữ khi đổi điện thoại?" | như trên | `src/i18n/checkin.ts:23-24` (B) |
| Thẻ ở Cá nhân, ở "Bài đã lưu" (Khám phá) | Luôn thấy, không chặn | "Lưu hành trình trên tài khoản của bạn" | Không | live (Cá nhân), `assets/S4/live-profile-m390.png` (A) |
| Màn chào: "Tạo tài khoản", "Đăng nhập" | Lần mở đầu | nhỏ hơn nút "Trải nghiệm thử" | Không | `live-welcome-m390.png` (A) |

Quy trình tạo tài khoản: "Bước 1/3" email → mã 6 số gửi qua email (hoặc link một lần) → tùy chọn đặt mật khẩu (`src/screens/auth/AuthEmailScreen.tsx:84-97`, B). Kiểm tra đầu-cuối **CHƯA CHẠY** (cấm tạo tài khoản; thư đi qua Resend, 429 hiện chữ an toàn). Ghi chú: bản web công khai nói chuyện với project Supabase `mhumbczqrzutdnraafhs.supabase.co` (live, `assets/S4/live-requests.txt`, A), tức project `mcy-staging` (PLAN.md:60, B).

### 1.4 Android Closed testing (chỉ mời người thử, chưa phải phát hành công khai)
Gmail của người thử → Owner thêm tay vào danh sách → người thử mở link tham gia → bấm "Trở thành người thử nghiệm" → mở link cài → giữ 14 ngày liên tục (`docs/release/tester-kit/bo-tuyen-tester.md` mục 3, B). 5 bước, 2 link, 1 bước chờ Owner, bắt buộc đúng một tài khoản Google. Mục tiêu ≥ 12 người đủ 14 ngày; hiện ~2 người thường xuyên (PLAN.md:57, B).

### 1.5 Quay lại và vòng lan truyền
- Web: không có manifest PWA, không biểu tượng cho màn hình chính, không service worker, không link Play, không nhắc, không email gửi (`/manifest.webmanifest`, `/apple-touch-icon.png` 404, `live-http-probe.txt`, A; grep `src`/`public`/`index.html`, B). Người dùng quay lại chỉ khi tự nhớ địa chỉ hoặc dấu trang.
- Link chia sẻ trong app Android mở ra **trình duyệt**, không mở lại app đã cài (không có App Links: `/.well-known/assetlinks.json` 404; manifest Android chỉ có scheme tùy chỉnh `auth/callback`, `AndroidManifest.xml:20-30`, A/B).
- Người được rủ làm xong chuỗi thấy màn kết thúc **giống người dùng thường** (không có nhánh dành cho người được mời; grep `invited` trong `ChutEndScreen.tsx` không có kết quả, B). Nút "Rủ bạn tập cùng" và "Chia sẻ buổi này" vẫn có ở màn kết thúc (`ChutEndScreen.tsx:201-202`, B), nên vòng lan truyền chạy được nhưng không được dẫn dắt.

---

## 2. Bảng sẵn sàng bề mặt truyền thông theo kênh

Mức: **Sẵn sàng / Có điều kiện / Chưa sẵn sàng**. Đây là quan điểm của agent về bề mặt truyền thông; điều phối viên áp ngưỡng cơ học ở CHARTER mục 9.

| Hạng mục | K-web | K-and-closed | K-and-prod |
|---|---|---|---|
| Trang đích có nói rõ app là gì | Có điều kiện (màn chào là trang đích; 3 dòng lợi ích đã chốt không nêu "miễn phí / không cần tài khoản / vài phút"; F-S4-11) | Chưa có trang cửa hàng riêng cho người thử; dùng lời mời của Owner | Chưa có (hồ sơ nháp) |
| Xem trước link khi chia sẻ | **Link gốc: yếu** (không thẻ OG; F-S4-07). **Link chủ đề: tốt** (F-S4-01) | Không áp dụng | Trang cửa hàng Play, do Owner nhập |
| Tốc độ hiển thị đầu | Tốt | Không đo | Không đo |
| Đường vào bài đầu | Tốt (3 chạm; 1 chạm từ link chủ đề) | Không kiểm (chưa có bản cài mới) | Không kiểm |
| Điểm mời đăng ký | Đủ (đúng lúc, đúng lý do) | như web | như web |
| Hồ sơ cửa hàng khớp sản phẩm | — | Mô tả nháp khớp bản mới; **bản Play đã tải lên là 1.0.7** (15/11), RC1 chưa tải (F-S4-14) | Ảnh chụp chưa có, Data safety/chính sách chưa khớp (F-S4-12) |
| Bộ tuyển người thử dễ làm theo | — | Có điều kiện (ô `{{...}}` chưa điền, bước tay của Owner; F-S4-14, F-S4-15) | — |
| Đo lường hiệu quả truyền thông | **Không đo gì** (F-S4-09) | Không đo trong app; chỉ Play Console của Owner | Như closed |
| Đường quay lại | Rất yếu (F-S4-16) | Yếu | Yếu |
| Trang pháp lý công khai | Đọc được, tìm được; **nội dung chưa khớp app** (F-S4-12) | như web | Bắt buộc khớp Data safety (chưa) |
| Nơi lưu dữ liệu đăng ký | Project `staging`, gói Free, chưa sao lưu/khôi phục (F-S4-13) | như web | Chưa chuyển |

---

## 3. Điều KHÔNG thể biết nếu bắt đầu truyền thông hôm nay

Mỗi dòng gắn "vì sao" (bằng chứng) và "có cách thay thế nhẹ không".

1. **Bao nhiêu người vào web, từ kênh nào.** Không có SDK phân tích, không bắt UTM/`document.referrer`, không Vercel Web Analytics trong mã (grep `src`, `public`, `index.html`, `package.json`: không có; B). Cách thay thế: số "Edge Requests" thô trong bảng Vercel (C, **CHƯA KIỂM**), hoặc mỗi kênh một đường dẫn riêng (xem F-S4-10).
2. **Tỉ lệ người bấm "Trải nghiệm thử", bắt đầu bài, xem trọn bài.** `MEASURE_OFFER_OPEN = false` (`src/measure/measure.ts:16`): không hỏi, không ghi, không gửi (live: lúc tải và đi hết phễu chỉ có GET manifest nội dung và ảnh YouTube, không POST nào tới `mcy-measure`, `live-requests.txt`, A). Máy chủ đo (`mcy-measure`) chưa áp lên đâu (kế hoạch P1-1 mục "Trạng thái", B).
3. **Giữ chân D1/D7.** Cùng lý do; và kể cả khi mở (RC2), chỉ tính những người **đồng ý đo** (hỏi sau buổi đầu, `MeasureAskSheet.tsx:6-8`, B), nên người bỏ đi trước đó không nằm trong mẫu số.
4. **Bao nhiêu người đăng ký, từ kênh nào.** Đếm tài khoản mới có thể đọc từ cơ sở dữ liệu của Supabase (B), nhưng không nối được với nguồn truy cập, và lẫn tài khoản thử/Owner/giảng viên.
5. **Link nào được mở.** `invite-open` chỉ đếm link do app tạo (có `k` và `m`) ở bảng `private.invite_opens` trên staging; Owner đọc bằng truy vấn tay, không có màn (`plans/active/2026-11-30-x2-invite-open-count.md` mục 2, 4; B). Link gốc, link quảng cáo, link chủ đề không mã: không đếm.
6. **Số lượt cài, gỡ, lỗi/treo của Android.** Chỉ Play Console (Owner; C). App không có SDK báo lỗi (`PLAY_LISTING_PRODUCTION_1_0.vi.md:74`, B); màn lỗi duy nhất là thông báo sau 10 giây trống (`index.html:38-44`, A/B).
7. **Người dùng gặp lỗi trên máy/trình duyệt cũ.** Không có telemetry; lịch sử có INC-001 (trắng màn iOS 15). Chỉ biết qua "Cá nhân → Góp ý" (người dùng tự gửi).
8. **Hiệu quả theo thiết bị (iPhone cũ, Android tầm trung, trình duyệt nhúng Zalo/Facebook).** Không đo, và chưa kiểm trong trình duyệt nhúng (**CHƯA CHẠY**).

---

## 4. Điểm mạnh đã xác nhận

### F-S4-01 Link chia sẻ chủ đề có xem trước đẹp và vào bài ngay
- **Quan sát (A):** `/tap/co-vai|lung|hong-chan|toan-than` đều 200 trên live, trang giống hệt tệp trong repo (`diff` trống); có `og:title`, `og:description`, `og:url`, `og:image` (1200×630, 43 KB, kiểm bằng đọc tiêu đề PNG), `og:image:alt`, `twitter:card=summary_large_image`, `noindex`; ảnh có logo, tên chủ đề, "Không cần cài app"; mở từ link tới chuỗi ≈ 0,4 s trên mobile, **1 chạm** tới nút Phát, không đăng nhập. Link không mang tên/email người gửi (`inviteLink.ts:3-4`).
- **Diễn giải:** đây là bề mặt truyền thông tốt nhất hiện có cho N1 và cho Zalo/Messenger (nơi link có xem trước). Chưa kiểm trên trình dựng xem trước thật.
- **Khuyến nghị:** dùng làm link mặc định cho nội dung truyền thông ở giai đoạn đầu.

### F-S4-02 Phễu ngắn tới bài đầu, khớp mục tiêu "≤ 3 chạm"
- **Quan sát (A):** 3 chạm từ link gốc, 2 chạm từ lần mở thứ hai, 1 chạm từ link chủ đề (mục 1). Không hỏi đồng ý, không đăng nhập, không popup trước bài đầu.
- **Diễn giải:** N1 không bị chặn bởi tài khoản; phù hợp quyết định Owner 16/11 (khách bắt đầu bài ≤ 3 chạm).

### F-S4-03 Tải trang đầu nhẹ, có khung chờ cho mạng chậm
- **Quan sát (A):** JS chính 245,7 KB (brotli), CSS 32 KB, ảnh chào 53 KB; khung chờ tĩnh trong `index.html:17-21`; đo `live-perf.json`. Một lỗi ghi nhận: lần chạy đầu trên **local** (dev server) bấm quá sớm không vào được Hôm nay; **không tái hiện trên live** ở cả 4 tổ hợp (chuột/chạm × chờ 0 s/1,5 s, `early.js`), nên coi là đặc điểm máy chủ dev, không phải lỗi sản phẩm.

### F-S4-04 Lời mời tạo tài khoản đúng lúc, nêu lý do, không ép
- **Quan sát (B):** chỉ từ buổi thứ 2, sau câu trả lời, nút "Để sau", tối đa 3 lần, không chặn xem bài; chữ nêu lý do "khi đổi điện thoại" (mục 1.3).
- **Diễn giải:** phù hợp N1 (không bị ép) và N3 (có lý do cụ thể để đăng ký). Chưa có số liệu hiệu quả (xem mục 3).

### F-S4-05 Chữ Play và bộ tuyển người thử trung thực, bám sản phẩm
- **Quan sát (B):** mô tả nháp (`PLAY_LISTING_PRODUCTION_1_0.vi.md` mục 2.1–2.3) nêu đúng tính năng đang có (Hôm nay/Gợi ý, 7 ngày, Khám phá, Hành trình, chia sẻ), không hứa kết quả sức khỏe, không nhắc AI/thanh toán; xác nhận trên live: có "7 ngày làm quen" ở Khám phá, bốn lựa chọn sau buổi đúng như mô tả ("Dễ chịu hơn / Như cũ / Khó chịu hơn / Chưa rõ" + Bỏ qua; `ChutEndScreen.tsx:35-40`, A/B). Bộ tuyển người thử ghi rõ "bản thử, có thể còn lỗi", chỉ Android, Gmail nhắn riêng, không xin mật khẩu (`tester-kit/kenh-tuyen-va-theo-doi.md` đầu tệp).
- **Diễn giải:** rủi ro lệch lời hứa so với sản phẩm thấp.

### F-S4-06 Trang pháp lý công khai đọc được, URL ổn định
- **Quan sát (A):** `/privacy.html`, `/terms.html`, `/delete-account.html` 200, chữ 16 px, không tràn ngang ở 390 px, có chế độ tối, tiếng Việt có dấu; trang xóa tài khoản có hai cách (trong app hoặc email) và nêu dữ liệu còn lại; link trong app ở Cá nhân → Quyền riêng tư (`AccountDetailScreen.tsx:215`, B).

---

## 5. Phát hiện (lỗi, khoảng trống, rủi ro do quyết định)

### F-S4-07 Link gốc của trang web không có xem trước (thẻ OG/Twitter, canonical, biểu tượng PNG)
- **Quan sát (A):** HTML gốc live có 0 thẻ `og:`; `index.html:7-11` chỉ có `description` và `title`; `<title>` chỉ là "Một chút yoga"; favicon chỉ SVG; `/apple-touch-icon.png` và `/manifest.webmanifest` 404; không `canonical`; không `robots.txt`/`sitemap.xml` (404). Mô tả meta mở đầu bằng "Vạn chút an yên. Check-in, chọn một buổi tập…" (`index.html:7`), trong khi vòng lõi của sản phẩm là xem bài → tập → phản hồi, check-in là tùy chọn (AGENTS.md "Core loop").
- **Diễn giải (C cho cách nền tảng hiển thị):** link gốc dán vào Zalo/Facebook/Messenger/iMessage nhiều khả năng chỉ ra chữ thô, không ảnh, không câu giới thiệu; quảng cáo trỏ vào trang chủ có xem trước kém hơn link chủ đề trong khi cùng cần một cái nhìn đầu tiên. Không có trang giới thiệu để tìm kiếm tự nhiên. Ảnh hưởng N1 nặng nhất.
- **Khuyến nghị:** thêm thẻ OG/Twitter/`canonical`/mô tả theo vòng lõi vào `index.html`, thêm ảnh xem trước tĩnh (dùng khuôn `public/share/og-*.png`), `apple-touch-icon` PNG, `robots.txt`. Lưu ý đây là chữ hướng ra ngoài: Owner duyệt mô tả mới (không có chữ "đã chốt" ở `description`, nhưng nằm trong cổng thiết kế/copy). Tệp `index.html` không nằm trong danh sách runtime được bảo vệ (AGENTS.md "Editing Boundary") nhưng nằm trong phạm vi đóng băng: cần Owner cho phép như ngoại lệ bề mặt truyền thông. Kiểm lại bằng trình dựng xem trước thật sau khi sửa (**CHƯA CHẠY** ở đây).

### F-S4-08 Chỉ 4 link sâu; chương trình 7 ngày, bài lẻ, khóa học, giảng viên không có link riêng
- **Quan sát (B):** `readInviteParams` chỉ đọc `?chuoi=` với 4 chủ đề (`inviteLink.ts:19-24,69`); chiến lược chia sẻ ghi "thử thách 7 ngày" và kênh giảng viên (`plans/backlog/social-sharing-strategy-2026-11-29.md` mục 5–6) nhưng chưa có link.
- **Diễn giải:** nội dung truyền thông về "7 ngày làm quen" hay một bài cụ thể sẽ rơi về trang gốc, nơi thẻ 7 ngày nằm ở Khám phá và mất 4 chạm. Vòng lan truyền của N3→bạn bè giới hạn ở 4 chủ đề.
- **Khuyến nghị:** giai đoạn đầu viết nội dung truyền thông xoay quanh 4 chủ đề có link; link sâu cho chương trình 7 ngày để sau M1 (ngoài đóng băng). `decision-risk` nhẹ vì đóng băng tính năng. Ước lượng: M.

### F-S4-09 Hôm nay không đo được gì về hiệu quả truyền thông
- **Quan sát (A/B):** như mục 3 điểm 1–3. Đo lường ẩn danh đã được Owner quyết "trước 1.0" (PRODUCT_DECISIONS, theo `plans/active/2026-12-18-anonymous-measurement-p1-1.md` mục 1); trạng thái: máy chủ có mã và test, chưa áp; client có mã nhưng đóng bằng `MEASURE_OFFER_OPEN=false`; mở cần: duyệt chữ đồng ý (nháp `measurement-review-0.1`), `privacy.html` 0.8, khai Data safety, áp migration, deploy Edge, bật công tắc máy chủ, đổi hằng số rồi phát hành (`measure.ts:11-16`, kế hoạch mục 4.8, B).
- **Diễn giải:** bắt đầu truyền thông hôm nay sẽ không cho biết chiến dịch có hiệu quả hay không; mọi quyết định tiếp theo (M2) sẽ dựa vào cảm tính, đúng điều Owner muốn tránh. Không gây hại người dùng nên không chặn, nhưng hạn chế mạnh việc **mở rộng** (quảng cáo trả tiền).
- **Khuyến nghị:** (a) chấp nhận truyền thông giai đoạn đầu **nhỏ, theo kênh thủ công** (Owner ghi tay: kênh nào đăng lúc nào) và coi kết quả là định tính; (b) hoàn tất chuỗi mở đo lường trước khi tăng quy mô. Cần Owner. Ước lượng: L (nhiều việc Owner/R3).

### F-S4-10 Kể cả khi mở đo lường, vẫn thiếu nguồn truy cập và đầu phễu
- **Quan sát (B):** bảy sự kiện đóng, không có tên sự kiện hay thuộc tính cho nguồn/UTM/referrer, `app_open` đầu tiên chỉ sau khi người dùng đồng ý (hỏi sau buổi đầu; kế hoạch mục 4.2, `MeasureAskSheet.tsx:6-8`). Cầu dao toàn cục 500 máy mới/ngày và 10.000 sự kiện/ngày (`measureContract.ts:40-43`), số nhỏ hơn 10 máy bị ẩn (kế hoạch mục 4.7). Kế hoạch tự nói "ngoài phạm vi: phễu đăng ký" (mục 1.1).
- **Diễn giải:** số đo sẽ trả lời "người đã đồng ý có quay lại không" chứ không trả lời "kênh nào hiệu quả" hay "bao nhiêu % người vào web bắt đầu một bài". Thiết kế cố ý ưu tiên riêng tư; đây là **đánh đổi do quyết định**, không phải lỗi. Ở quy mô chiến dịch thành công vượt 500 máy mới/ngày, người dùng thật nhận 429 và số liệu ngày đó mất.
- **Khuyến nghị (cần Owner quyết, `decision-risk`):** nếu cần phân biệt kênh, dùng **đường dẫn riêng mỗi kênh** ở phía máy chủ tĩnh (ví dụ thêm vài trang `/tap/...` hoặc tham số đã được kiểm) và đọc số yêu cầu thô của Vercel, thay vì thêm UTM vào hợp đồng sự kiện; đặt lại cầu dao trước khi quảng cáo trả tiền. Ước lượng: M.

### F-S4-11 Lời hứa của màn chào chung chung với N1 đến từ quảng cáo
- **Quan sát (A):** ba dòng đã chốt: "Khám phá cơ thể qua từng chuyển động", "Lắng nghe cơ thể, thấu hiểu chính mình", "Chọn lộ trình riêng, tập theo nhịp của bạn" (`src/i18n/welcome.ts:3-5`); nút chính "Trải nghiệm thử"; không có chữ "miễn phí", "không cần tài khoản", "vài phút", "bằng tiếng Việt"; biểu tượng khóa bên dòng "lộ trình riêng". Màn chào chỉ hiện lần đầu và bị bỏ qua khi vào bằng link chủ đề.
- **Diễn giải:** N1 hiểu "ứng dụng sức khỏe/yoga" nhưng không biết "vào bài trong ≤ 3 chạm, miễn phí, không cần tài khoản", chính những điều kéo họ bấm. "Thử" có thể gợi ý bản dùng thử bị giới hạn (suy luận, chưa có dữ liệu người dùng). Chữ đã chốt: chỉ ghi nhận.
- **Khuyến nghị (cần Owner, `decision-risk`):** để lời hứa cụ thể nằm ở **nội dung truyền thông** (bài đăng, ảnh xem trước F-S4-01) thay vì sửa chữ đã chốt; nếu Owner muốn sửa, đề xuất một dòng phụ dưới ba dòng, không đổi ba dòng. Ước lượng: S.

### F-S4-12 Chính sách quyền riêng tư công khai chưa nêu mục "Góp ý" trong app (và Data safety chưa khớp)
- **Quan sát (A/B):** `privacy.html` bản 0.7 (cập nhật 3/12) không có chữ nào về Góp ý/phản hồi; app trên live có hàng "Góp ý: Báo lỗi, điều chưa hài lòng hoặc ý tưởng cho Owner" ngay cả khi là khách (`live-profile-m390.png`, A); mã cho khách gửi văn bản tự do tới 1.000 ký tự, giữ 12 tháng (`PLAY_LISTING_PRODUCTION_1_0.vi.md:13`, B). Bản 0.8 mới ở dạng nháp (`docs/release/drafts/privacy-0.8-draft.md`, chưa đăng). Hồ sơ Play ghi Console (27/10) thiếu nhiều dòng so với mã (`PLAY_LISTING_PRODUCTION_1_0.vi.md:14`; PLAN.md mục 3 #8, B). Owner đã theo dõi việc này (đã có trong bảng chờ), nên đây không phải việc bị bỏ sót, nhưng **chưa xong**.
- **Diễn giải:** truyền thông kéo người dùng thật vào một ứng dụng đang thu văn bản tự do mà chính sách công khai chưa nói tới. Ảnh hưởng uy tín và chính sách nền tảng; mức S1 vì có đường vòng (Owner đăng bản 0.8 đã soạn), không phải S0 vì nội dung tự gửi, tùy chọn, và kiểm toán T2 sẽ đánh giá mức pháp lý (cần đối chiếu).
- **Khuyến nghị:** đăng `privacy.html` 0.8 (Owner duyệt chữ) **trước** khi truyền thông công khai; khai Data safety trước Production. `needs_owner`. Ước lượng: S–M.

### F-S4-13 Đăng ký trên web công khai ghi vào project "staging" gói Free, chưa sao lưu hay khôi phục
- **Quan sát (A/B):** live gọi `mhumbczqrzutdnraafhs.supabase.co` (A). PLAN.md:60: "Supabase staging (`mcy-staging`; chưa có production)". Owner chọn B1 (giữ project hiện tại làm production sau khi dọn dữ liệu, diễn tập khôi phục), nhưng 19/12 **hoãn sao lưu Pro tới ≥ 1000 người dùng/ngày**, hệ quả ghi trong chính PLAN: "không có đường khôi phục thật" (PLAN.md:54, B). Web chạy Vercel **Preview** theo `main`, không phải Production (PLAN.md:57, B).
- **Diễn giải:** khách dùng không bị ảnh hưởng. Người **đăng ký** (check-in đồng bộ, bài đã lưu, nhật ký) sẽ lưu dữ liệu sức khỏe tự báo vào một project không có sao lưu có thể khôi phục. Là quyết định đã biết của Owner (`decision-risk`), nhưng quan trọng với N2/N3 nếu mất dữ liệu sau khi mời đăng ký.
- **Khuyến nghị:** hoặc giới hạn truyền thông ở "xem bài, khách" cho tới khi có sao lưu/khôi phục, hoặc nâng gói/diễn tập khôi phục trước chiến dịch có kêu gọi đăng ký. Cần Owner. Phối hợp T2/O1 để xếp mức.

### F-S4-14 Kênh Android Closed testing: người thử sẽ nhận bản cũ, bộ lời mời chưa điền
- **Quan sát (B):** bản đã tải lên Play mới nhất là 1.0.7 (`versionCode` 9, commit `98e598a`, 15/11), `main` đã đi trước hàng trăm commit; RC1 (`versionCode` 10) chưa dựng/tải lên (PLAN.md:57, `RELEASE_LEDGER.md` dòng 9). Bộ tuyển người thử còn 33 ô `{{...}}` chưa điền (`TEN_OWNER`, `EMAIL_HO_TRO`, `LINK_THAM_GIA`, `LINK_CAI_DAT`, `CÁCH_GỌI`; đếm bằng `grep`, A) và tệp ghi "chưa có bản tải lên tại thời điểm soạn" (`kenh-tuyen-va-theo-doi.md:107`). Ảnh chụp cửa hàng chưa có (`PLAY_LISTING_PRODUCTION_1_0.vi.md:356`).
- **Diễn giải:** nếu mời người thử trước khi RC1 lên Closed testing, đồng hồ 14 ngày chạy trên sản phẩm khác (không có 7 ngày làm quen, Gợi ý Chút, chia sẻ thẻ mà lời mời mô tả) và phản hồi nhận được lỗi thời. Đường vòng đơn giản: tải RC1 lên trước (Owner nói "tải lên"), rồi mới gửi lời mời.
- **Khuyến nghị:** thứ tự: RC1 → điền ô → mời. Không cần sửa mã. Ước lượng: S (Owner).

### F-S4-15 Bộ tuyển người thử: tốt về chữ, còn nặng việc tay và dễ lệch tài khoản
- **Quan sát (B):** mỗi người thử cần Owner thêm tay Gmail; bước 1–5 gồm hai link, đúng một tài khoản Google, "mở link thôi chưa là đã tham gia"; không có ảnh minh họa từng bước; hỗ trợ qua một địa chỉ Gmail cá nhân; app không nhắc quay lại (nhắc tập thuộc M2), trong khi lời mời nhờ "mở vài phút mỗi ngày".
- **Diễn giải:** người không rành kỹ thuật (N1/N2 lớn tuổi) dễ bỏ ở bước chọn đúng tài khoản; một phần đã có mục "Gặp khó khăn?". Kênh gặp trực tiếp (mục 1.6 của kit) đã đỡ rủi ro. Số 12 × 14 ngày phụ thuộc giữ người chứ không chỉ tuyển.
- **Khuyến nghị:** thêm ảnh chụp màn hình 3 bước nhạy nhất; nhắn nhắc ngày 1/4/8/12 đã có (giữ); cân nhắc nhóm Google (C, tên tính năng cần đối chiếu Console) thay danh sách tay. Ước lượng: S–M.

### F-S4-16 Đường quay lại và vòng lan truyền chưa được dẫn dắt
- **Quan sát (A/B):** mục 1.5. Web không PWA, không biểu tượng màn hình chính, không link Play; link trong app Android mở trình duyệt; người được rủ không có màn kết thúc riêng (lời mời đăng ký chỉ từ buổi 2, `chutMemory.ts:9`); bản web không có nhắc tập (M2), không có email (đồng ý marketing đang tắt, `plans/active/2026-12-05-lc1-reminders.md:61`).
- **Diễn giải:** người dùng web có thể thích bài rồi không bao giờ quay lại vì không có gì nhắc họ; người được rủ có trải nghiệm ngon nhưng không biết app tên gì sau khi đóng tab (trừ thẻ ảnh). Đối với N3 và vòng "dùng ngày 2, 7, 14", hiện chỉ dựa vào dấu trang.
- **Khuyến nghị:** (ngoài đóng băng, để sau M1: manifest PWA, nhánh màn kết thúc cho người được mời, App Links); trong giai đoạn đầu, thêm câu **trong nội dung truyền thông** "lưu địa chỉ vào màn hình chính". Cần Owner nếu đụng chữ đã chốt. Ước lượng: M.

### F-S4-17 Vài lỗi nhỏ ở trang pháp lý và bề mặt công khai
- **Quan sát (A):** `privacy.html` không có link tới `terms.html` (danh sách `a`: email + `/delete-account.html`); `terms.html` ghi "Phiên bản 0.2, cập nhật 23/10/2026" (cũ hơn các tính năng mới); không trang nào có link quay lại app; chủ đề thư trong link `mailto:` của trang xóa tài khoản không có dấu ("Yeu cau xoa tai khoan…") trong khi trang ghi tiêu đề có dấu "Yêu cầu xóa tài khoản"; liên hệ công khai là Gmail cá nhân `magicpendigital@gmail.com` (hồ sơ Play đã nêu cân nhắc ở Q9). Tệp tĩnh `/assets/*.js` có `Cache-Control: public, max-age=0, must-revalidate` (`curl -I`, A), nên mỗi lần quay lại trình duyệt phải hỏi lại cho khoảng 10 tệp (nhận 304 nếu không đổi).
- **Diễn giải:** nhỏ; ảnh hưởng uy tín nhẹ và hiệu năng lần thứ hai trên mạng chập chờn.
- **Khuyến nghị:** thêm vài link chéo, sửa chủ đề `mailto`, rà phiên bản `terms`; đặt `Cache-Control: immutable` cho `/assets/*` trong `vercel.json` (tệp không thuộc runtime được bảo vệ; phối hợp T1). Ước lượng: S.

---

## 6. Khuyến nghị theo thứ tự (cho điều phối viên tổng hợp)

| Thứ tự | Việc | Gắn với | Cần Owner | Ước lượng |
|---|---|---|---|---|
| 1 | Đăng `privacy.html` 0.8 (có Góp ý), khai Data safety | F-S4-12 | Có | S–M |
| 2 | Quyết cách xử lý nơi lưu dữ liệu đăng ký (giới hạn mời đăng ký, hoặc sao lưu/khôi phục trước chiến dịch) | F-S4-13 | Có | M |
| 3 | Dùng link `/tap/<chủ đề>` làm link truyền thông chính; ghi tay kênh/ngày đăng | F-S4-01, 08, 09 | Không | S |
| 4 | Thêm thẻ OG/mô tả/biểu tượng cho trang gốc | F-S4-07 | Có (ngoại lệ đóng băng + chữ) | S |
| 5 | RC1 lên Closed testing rồi mới điền `{{...}}` và mời | F-S4-14 | Có | S |
| 6 | Ảnh minh họa cho 3 bước nhạy nhất của kit | F-S4-15 | Không | S |
| 7 | Hoàn tất chuỗi mở đo lường; quyết cách phân biệt kênh; nâng cầu dao | F-S4-09, 10 | Có | L |
| 8 | Chuẩn bị (sau M1) PWA, nhánh người được mời, App Links, link sâu 7 ngày | F-S4-08, 16 | Có | M |

**Phân tách web và Android:** web đã có bề mặt tốt (link chủ đề, vào bài nhanh) nhưng không đo, không giữ chân, và gắn với backend staging; Android Closed testing thiếu chủ yếu việc của Owner (RC1, ô điền, tay thêm tester), không thiếu mã; Production chưa nên bàn tới cho tới khi Closed testing đủ 12 × 14 ngày.

---

## 7. Chưa chạy (tóm tắt)
Video YouTube phát được trên live; xem trước thật ở Zalo/Facebook/Messenger/X; trình duyệt nhúng; đăng ký tài khoản và thư xác minh; Play Console và bản cài; iPhone/iOS 15; Vercel/Supabase dashboard (số request, backup); Vercel Web Analytics đã bật hay chưa.

```json
{
  "agent": "S4-funnel",
  "model": "sonnet",
  "evidence_scope": "Live web (GET/HEAD + Playwright 390x844 và 1280x900, không tạo tài khoản, không bấm link có mã đếm), bản local chỉ để đối chiếu; đọc mã src/public/index.html, tài liệu release/tester-kit/plans/PLAN.md. Không kiểm video YouTube, trình dựng xem trước thật, Play Console, thiết bị thật.",
  "scores": {
    "web_first_paint_and_load": {"score": 3.5, "evidence": ["F-S4-03"]},
    "web_root_link_preview_and_landing_metadata": {"score": 1.5, "evidence": ["F-S4-07", "F-S4-11"]},
    "web_topic_link_preview": {"score": 3.5, "evidence": ["F-S4-01"]},
    "link_to_first_lesson_taps": {"score": 3.5, "evidence": ["F-S4-02", "F-S4-01"]},
    "signup_invitation_timing_reason_friction": {"score": 3, "evidence": ["F-S4-04"]},
    "play_listing_draft_vs_product": {"score": 3, "evidence": ["F-S4-05", "F-S4-14"]},
    "tester_kit_usability_non_technical": {"score": 2.5, "evidence": ["F-S4-14", "F-S4-15"]},
    "measurement_readiness_for_campaign": {"score": 1, "evidence": ["F-S4-09", "F-S4-10"]},
    "return_and_share_loop": {"score": 2, "evidence": ["F-S4-16", "F-S4-08"]},
    "public_legal_pages_findable_readable_consistent": {"score": 2.5, "evidence": ["F-S4-06", "F-S4-12", "F-S4-17"]}
  },
  "channel_view": {
    "K-web": "conditional",
    "K-and-closed": "conditional",
    "K-and-prod": "not_ready",
    "K-ios": "na"
  },
  "findings": [
    {"id": "F-S4-01", "title": "Link chia sẻ chủ đề /tap/* có xem trước đẹp và vào bài sau 1 chạm", "severity": "S3", "evidence_grade": "A", "affected": ["N1", "N3"], "type": "strength",
     "observation": "4 trang /tap/* trả 200 trên live, giống tệp repo; đủ thẻ og/twitter, ảnh 1200x630, noindex; mở tới chuỗi ~0,4 s (mobile), 1 chạm tới nút Phát, không đăng nhập, link không mang dữ liệu người gửi.",
     "interpretation": "Bề mặt truyền thông tốt nhất hiện có cho Zalo/Messenger và N1; chưa kiểm trên trình dựng xem trước thật.",
     "recommendation": "Dùng làm link truyền thông mặc định giai đoạn đầu.", "effort": "S", "needs_owner": false,
     "evidence": ["public/tap/co-vai.html", "reports/assets/S4/live-invite-m390.png", "reports/assets/S4/live-http-probe.txt", "src/share/inviteLink.ts:3-4"]},
    {"id": "F-S4-02", "title": "Phễu ngắn tới bài đầu: 3 chạm từ link gốc, 1 chạm từ link chủ đề", "severity": "S3", "evidence_grade": "A", "affected": ["N1", "N2"], "type": "strength",
     "observation": "Live: Trải nghiệm thử -> chọn vùng -> Phát = 3 chạm; link chủ đề = 1 chạm; lần mở sau bỏ màn chào; không hỏi đồng ý/đăng nhập trước bài đầu. Đường 7 ngày: 4 chạm (Khám phá -> Bắt đầu ngày 1).",
     "interpretation": "Khớp mục tiêu Owner khách bắt đầu bài <= 3 chạm; video chạy thật chưa kiểm do môi trường chặn YouTube.",
     "recommendation": "Giữ nguyên.", "effort": "S", "needs_owner": false,
     "evidence": ["reports/assets/S4/live-03-after-region.png", "reports/assets/S4/live-discover-m390.png", "src/app/welcomeSeen.ts"]},
    {"id": "F-S4-03", "title": "Tải trang đầu nhẹ, có khung chờ cho mạng chậm", "severity": "S3", "evidence_grade": "A", "affected": ["N1", "N2"], "type": "strength",
     "observation": "Live, giả lập 4G thấp + CPU x4: FCP ~1,06 s, LCP ~2,9 s, nút bấm được ~2,7 s; JS chính 245,7 KB brotli, CSS 32 KB; khung chờ tĩnh trong index.html. Bấm sớm không bị mất trên live ở 4 tổ hợp thử.",
     "interpretation": "Đủ tốt cho mạng 4G chập chờn; không có bằng chứng lỗi bấm sớm trên live (lỗi chỉ thấy ở dev server local).",
     "recommendation": "Giữ; xem F-S4-17 về cache.", "effort": "S", "needs_owner": false,
     "evidence": ["reports/assets/S4/live-perf.json", "reports/assets/S4/live-http-probe.txt", "index.html:17-21"]},
    {"id": "F-S4-04", "title": "Lời mời tạo tài khoản đúng lúc, nêu lý do, không ép", "severity": "S3", "evidence_grade": "B", "affected": ["N1", "N3"], "type": "strength",
     "observation": "Chỉ khách, từ buổi thứ 2, sau câu trả lời; Để sau hoãn 3 buổi, tối đa 3 lần, 1 lần mỗi lần mở app; lý do 'giữ khi đổi điện thoại'; đăng ký 3 bước bằng mã email.",
     "interpretation": "Không chặn bài đầu, phù hợp khách; hiệu quả chưa có số đo.",
     "recommendation": "Giữ; đo khi có đo lường.", "effort": "S", "needs_owner": false,
     "evidence": ["src/chut/chutMemory.ts:9-11", "src/screens/chut/ChutEndScreen.tsx:135-142", "src/screens/auth/AuthEmailScreen.tsx:84-97"]},
    {"id": "F-S4-05", "title": "Chữ Play nháp và bộ tuyển người thử trung thực, bám sản phẩm", "severity": "S3", "evidence_grade": "B", "affected": ["N1", "N2"], "type": "strength",
     "observation": "Mô tả nháp nêu đúng tính năng hiện có, không hứa kết quả sức khỏe, không AI/thanh toán; live xác nhận 7 ngày làm quen ở Khám phá và bốn lựa chọn sau buổi; kit nói rõ bản thử còn lỗi, chỉ Android.",
     "interpretation": "Rủi ro lệch lời hứa thấp.", "recommendation": "Giữ.", "effort": "S", "needs_owner": false,
     "evidence": ["docs/release/PLAY_LISTING_PRODUCTION_1_0.vi.md:114-170", "docs/release/tester-kit/kenh-tuyen-va-theo-doi.md", "src/screens/chut/ChutEndScreen.tsx:35-40"]},
    {"id": "F-S4-06", "title": "Trang pháp lý công khai đọc được, URL ổn định, có xóa tài khoản", "severity": "S3", "evidence_grade": "A", "affected": ["N1", "N2", "N3"], "type": "strength",
     "observation": "privacy/terms/delete-account 200; 16 px, không tràn ngang ở 390 px, chế độ tối; trang xóa nêu hai cách và dữ liệu còn lại; link trong app ở Cá nhân.",
     "interpretation": "Đáp ứng yêu cầu có URL công khai; nội dung chưa khớp xem F-S4-12.",
     "recommendation": "Giữ.", "effort": "S", "needs_owner": false,
     "evidence": ["reports/assets/S4/live-privacy-m390.png", "reports/assets/S4/live-http-probe.txt", "src/screens/account/AccountDetailScreen.tsx:215"]},
    {"id": "F-S4-07", "title": "Link gốc của trang web không có xem trước (OG/Twitter), canonical, biểu tượng PNG; mô tả meta mở bằng 'Check-in'", "severity": "S2", "evidence_grade": "A", "affected": ["N1"], "type": "defect",
     "observation": "HTML gốc live có 0 thẻ og:; title chỉ 'Một chút yoga'; description bắt đầu 'Vạn chút an yên. Check-in, chọn một buổi tập…'; favicon SVG duy nhất; apple-touch-icon, manifest, robots.txt, sitemap.xml đều 404; không canonical.",
     "interpretation": "Link gốc dán vào Zalo/Facebook/iMessage nhiều khả năng ra chữ thô không ảnh (C: hành vi nền tảng); quảng cáo trỏ trang chủ có xem trước kém hơn link chủ đề; mô tả đặt check-in trước vòng lõi video -> tập -> phản hồi.",
     "recommendation": "Thêm og:/twitter:/canonical/mô tả theo vòng lõi, ảnh xem trước tĩnh, apple-touch-icon PNG, robots.txt vào index.html/public; Owner duyệt chữ; kiểm lại bằng trình dựng xem trước thật.", "effort": "S", "needs_owner": true,
     "evidence": ["index.html:7-11", "reports/assets/S4/live-http-probe.txt", "reports/assets/S4/live-root-headers.txt"]},
    {"id": "F-S4-08", "title": "Chỉ 4 link sâu; 7 ngày làm quen, bài lẻ, khóa học, giảng viên không có link riêng", "severity": "S2", "evidence_grade": "B", "affected": ["N1", "N3"], "type": "decision-risk",
     "observation": "readInviteParams chỉ đọc ?chuoi= với 4 chủ đề; chiến lược chia sẻ nêu thử thách 7 ngày và kênh giảng viên chưa có link; thẻ 7 ngày ở Khám phá, 4 chạm từ màn chào.",
     "interpretation": "Nội dung truyền thông về 7 ngày hoặc bài cụ thể sẽ rơi về trang gốc; do đóng băng tính năng tới hết M1, không phải lỗi triển khai.",
     "recommendation": "Giai đoạn đầu xoay nội dung quanh 4 chủ đề có link; link sâu 7 ngày/khóa học để sau M1.", "effort": "M", "needs_owner": true,
     "evidence": ["src/share/inviteLink.ts:19-24", "plans/backlog/social-sharing-strategy-2026-11-29.md", "src/screens/programme/ProgrammeCards.tsx:21"]},
    {"id": "F-S4-09", "title": "Hôm nay không đo được gì về hiệu quả truyền thông", "severity": "S2", "evidence_grade": "A", "affected": ["N4"], "type": "gap",
     "observation": "MEASURE_OFFER_OPEN=false; live không gửi POST nào tới mcy-measure; không SDK phân tích, không UTM/referrer; máy chủ đo chưa áp; invite-open chỉ đếm link do app tạo, đọc bằng truy vấn tay trên staging.",
     "interpretation": "Truyền thông hôm nay mù về lượt vào, bắt đầu bài, xem trọn, D1/D7, nguồn; không gây hại người dùng nhưng chặn việc đánh giá và mở rộng (quảng cáo trả tiền).",
     "recommendation": "Giai đoạn đầu nhỏ, kênh thủ công, kết quả định tính, Owner ghi tay kênh/ngày; hoàn tất chuỗi mở đo lường (chữ đồng ý, privacy 0.8, Data safety, migration, Edge, công tắc, hằng số) trước khi tăng quy mô.", "effort": "L", "needs_owner": true,
     "evidence": ["src/measure/measure.ts:16", "plans/active/2026-12-18-anonymous-measurement-p1-1.md", "reports/assets/S4/live-requests.txt", "plans/active/2026-11-30-x2-invite-open-count.md"]},
    {"id": "F-S4-10", "title": "Kể cả khi mở đo lường vẫn thiếu nguồn truy cập, đầu phễu và có cầu dao nhỏ", "severity": "S3", "evidence_grade": "B", "affected": ["N4"], "type": "decision-risk",
     "observation": "Bảy sự kiện đóng, không thuộc tính nguồn; app_open đầu chỉ sau khi đồng ý (hỏi sau buổi đầu); cầu dao 500 máy mới/ngày, 10.000 sự kiện/ngày; ẩn số < 10; kế hoạch loại phễu đăng ký khỏi phạm vi.",
     "interpretation": "Trả lời 'người đã đồng ý có quay lại không', không trả lời 'kênh nào hiệu quả' hay 'bao nhiêu % người vào bắt đầu bài'; chiến dịch vượt 500 máy mới/ngày sẽ nhận 429 và mất số liệu ngày đó. Đánh đổi có chủ ý vì riêng tư.",
     "recommendation": "Phân biệt kênh bằng đường dẫn riêng mỗi kênh và số request thô của Vercel thay vì thêm UTM vào hợp đồng; nâng cầu dao trước quảng cáo trả tiền.", "effort": "M", "needs_owner": true,
     "evidence": ["supabase/functions/_shared/measureContract.ts:40-43", "src/measure/MeasureAskSheet.tsx:6-8", "plans/active/2026-12-18-anonymous-measurement-p1-1.md"]},
    {"id": "F-S4-11", "title": "Lời hứa màn chào chung chung với N1 đến từ quảng cáo", "severity": "S2", "evidence_grade": "A", "affected": ["N1"], "type": "decision-risk",
     "observation": "Ba dòng đã chốt không nêu miễn phí, không cần tài khoản, vài phút, tiếng Việt; nút 'Trải nghiệm thử'; màn chào chỉ hiện lần đầu và bị bỏ qua khi vào bằng link chủ đề.",
     "interpretation": "N1 chưa biết các điều kéo họ bấm; 'thử' có thể gợi bản giới hạn (suy luận, chưa có dữ liệu người dùng). Chữ đã chốt: chỉ ghi nhận.",
     "recommendation": "Để lời hứa cụ thể ở nội dung truyền thông và ảnh xem trước; nếu Owner muốn sửa, thêm một dòng phụ, không đổi ba dòng.", "effort": "S", "needs_owner": true,
     "evidence": ["src/i18n/welcome.ts:3-8", "reports/assets/S4/live-welcome-m390.png"]},
    {"id": "F-S4-12", "title": "Chính sách riêng tư công khai 0.7 chưa nêu Góp ý trong app; Data safety chưa khớp", "severity": "S1", "evidence_grade": "A", "affected": ["N1", "N2", "N3"], "type": "defect",
     "observation": "privacy.html 0.7 (3/12) không có chữ về Góp ý/phản hồi; live có hàng Góp ý ở Cá nhân cho cả khách; mã cho văn bản tự do tới 1.000 ký tự giữ 12 tháng; bản 0.8 mới là nháp; Console (27/10) thiếu dòng so với mã. Owner đã theo dõi (bảng chờ #8).",
     "interpretation": "Kéo người dùng thật vào ứng dụng thu văn bản tự do mà chính sách công khai chưa nêu: rủi ro uy tín và chính sách nền tảng; S1 vì có đường vòng (đăng 0.8 đã soạn); mức pháp lý để T2 đánh giá.",
     "recommendation": "Đăng privacy 0.8 sau khi Owner duyệt chữ trước truyền thông công khai; khai Data safety trước Production.", "effort": "S", "needs_owner": true,
     "evidence": ["public/privacy.html", "reports/assets/S4/live-profile-m390.png", "docs/release/PLAY_LISTING_PRODUCTION_1_0.vi.md:13-14", "docs/release/drafts/privacy-0.8-draft.md", "PLAN.md:57"]},
    {"id": "F-S4-13", "title": "Đăng ký trên web công khai ghi vào project staging gói Free, chưa có sao lưu/khôi phục", "severity": "S1", "evidence_grade": "A", "affected": ["N2", "N3"], "type": "decision-risk",
     "observation": "Live gọi mhumbczqrzutdnraafhs.supabase.co; PLAN: project mcy-staging, chưa có production, chưa diễn tập khôi phục; 19/12 hoãn sao lưu Pro tới >= 1000 người dùng/ngày, hệ quả ghi 'không có đường khôi phục thật'; web chạy Vercel Preview.",
     "interpretation": "Khách không bị ảnh hưởng; người đăng ký có thể lưu check-in/nhật ký vào nơi không khôi phục được. Là quyết định đã biết của Owner. Mức do T2/O1 xác nhận.",
     "recommendation": "Giới hạn lời mời đăng ký trong truyền thông giai đoạn đầu hoặc có sao lưu/khôi phục trước chiến dịch kêu gọi đăng ký.", "effort": "M", "needs_owner": true,
     "evidence": ["reports/assets/S4/live-requests.txt", "PLAN.md:54", "PLAN.md:57", "PLAN.md:60"]},
    {"id": "F-S4-14", "title": "Android Closed testing: người thử nhận bản cũ 1.0.7; bộ lời mời còn 33 ô chưa điền", "severity": "S1", "evidence_grade": "B", "affected": ["N1", "N4"], "type": "gap",
     "observation": "Bản Play mới nhất đã tải là 1.0.7 (versionCode 9, 15/11); RC1 (versionCode 10) chưa tải; kit có 33 ô {{...}} chưa điền và ghi chưa có bản tải lên; ảnh chụp cửa hàng chưa có.",
     "interpretation": "Mời trước RC1 khiến đồng hồ 14 ngày chạy trên bản không có 7 ngày/Gợi ý/chia sẻ như lời mời mô tả, phản hồi lỗi thời. Có đường vòng: tải RC1 trước.",
     "recommendation": "Thứ tự RC1 -> điền ô -> mời; không cần sửa mã.", "effort": "S", "needs_owner": true,
     "evidence": ["PLAN.md:57", "docs/release/RELEASE_LEDGER.md", "docs/release/tester-kit/kenh-tuyen-va-theo-doi.md:107", "docs/release/PLAY_LISTING_PRODUCTION_1_0.vi.md:356"]},
    {"id": "F-S4-15", "title": "Bộ tuyển người thử: nặng việc tay, dễ lệch tài khoản, thiếu ảnh minh họa", "severity": "S2", "evidence_grade": "B", "affected": ["N1", "N2"], "type": "gap",
     "observation": "Owner thêm tay từng Gmail; 5 bước, 2 link, đúng một tài khoản Google; không ảnh minh họa; hỗ trợ qua Gmail cá nhân; app không nhắc quay lại.",
     "interpretation": "Người không rành kỹ thuật dễ bỏ ở bước tài khoản; 12 x 14 ngày phụ thuộc giữ người.",
     "recommendation": "Ảnh cho 3 bước nhạy nhất; giữ lịch nhắc 1/4/8/12; cân nhắc nhóm Google (C, đối chiếu Console).", "effort": "S", "needs_owner": false,
     "evidence": ["docs/release/tester-kit/bo-tuyen-tester.md", "docs/release/tester-kit/kenh-tuyen-va-theo-doi.md"]},
    {"id": "F-S4-16", "title": "Đường quay lại và vòng lan truyền chưa được dẫn dắt", "severity": "S2", "evidence_grade": "A", "affected": ["N1", "N3"], "type": "gap",
     "observation": "Web không manifest PWA/apple-touch-icon/link Play; app Android không có App Links (assetlinks 404) nên link chia sẻ mở trình duyệt; không nhánh kết thúc dành cho người được mời; không nhắc tập, không email (đồng ý marketing tắt).",
     "interpretation": "Người dùng web quay lại chỉ khi tự nhớ địa chỉ; người được rủ tập xong không được dẫn tiếp; ảnh hưởng nhịp ngày 2/7/14 của N3.",
     "recommendation": "Sau M1: PWA, nhánh người được mời, App Links; giai đoạn đầu: nội dung truyền thông nhắc lưu địa chỉ vào màn hình chính.", "effort": "M", "needs_owner": true,
     "evidence": ["reports/assets/S4/live-http-probe.txt", "android/app/src/main/AndroidManifest.xml:20-30", "src/screens/chut/ChutEndScreen.tsx:201-202", "plans/active/2026-12-05-lc1-reminders.md:61"]},
    {"id": "F-S4-17", "title": "Lỗi nhỏ ở trang pháp lý và cache tệp tĩnh", "severity": "S3", "evidence_grade": "A", "affected": ["N1", "N2"], "type": "defect",
     "observation": "privacy.html không link tới terms.html; terms v0.2 ngày 23/10; mailto trang xóa tài khoản có chủ đề không dấu; liên hệ là Gmail cá nhân; /assets/*.js có max-age=0, must-revalidate.",
     "interpretation": "Nhỏ: uy tín và hiệu năng lần thứ hai trên mạng chập chờn.",
     "recommendation": "Thêm link chéo, sửa chủ đề mailto, rà phiên bản terms; đặt Cache-Control immutable cho /assets/* trong vercel.json (phối hợp T1).", "effort": "S", "needs_owner": false,
     "evidence": ["public/privacy.html", "public/terms.html", "public/delete-account.html", "reports/assets/S4/live-http-probe.txt"]}
  ],
  "not_run": [
    "Phát video YouTube trên live (host chặn)",
    "Xem trước link bằng trình dựng thật của Zalo/Facebook/Messenger/X",
    "Trình duyệt nhúng của Zalo/Facebook",
    "Đăng ký tài khoản đầu-cuối và thư xác minh (cấm tạo tài khoản)",
    "Play Console, bản cài Android, Closed testing thực tế",
    "iPhone/iOS 15 thật",
    "Bảng điều khiển Vercel/Supabase: số request, sao lưu, Web Analytics đã bật hay chưa",
    "Màn kết thúc chuỗi và lời mời đăng ký ở buổi thứ 2 trên live (cần phát video)"
  ]
}
```
