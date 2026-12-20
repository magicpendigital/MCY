# T1-perf-compat — Hiệu năng, tương thích, lỗi thời gian chạy (20/12/2026)

**Vai:** kỹ thuật hiệu năng/tương thích (Opus 5.5, effort high). **Giả định (có thể sai):** người dùng N1/N2 vào từ quảng cáo/mạng xã hội trên điện thoại Android tầm trung hoặc iPhone cũ, 4G không ổn định; người N3 quay lại nhiều lần.
**Phạm vi bằng chứng:** bản dựng production từ bản xuất sạch HEAD cục bộ `8bf17f9` (`git archive` vào scratchpad, không ghi `dist/` của repo), phục vụ bằng `vite preview` cổng 5188 (gzip, đã tắt khi xong); trang live `motchutyoga.magicpendigital.com` (chỉ đọc; theo `gh run list` live là `5540e9b`, mới hơn bản cục bộ, số đo hai bên khớp nhau). Máy đo: container Linux 4 CPU, Chromium headless của Playwright 1.63 và Lighthouse 12 cài vào scratchpad. **Mọi số đo là tương đối, không phải số trên điện thoại thật.** Giới hạn mạng giả lập bằng CDP (độ trễ cộng theo từng yêu cầu, nên lạc quan hơn mạng thật). Ngưỡng tham chiếu web.dev: LCP tốt ≤ 2,5 s, kém > 4,0 s; CLS tốt ≤ 0,1; INP tốt ≤ 200 ms (mức C, chuẩn ngành).
**Công cụ:** `npm run check:ios15`, `npm run check:quick`, Playwright (PerformanceObserver: FCP/LCP/CLS/long task), CDP `Network.emulateNetworkConditions` + `Emulation.setCPUThrottlingRate`, Lighthouse, acorn (phân tích cú pháp bundle), source map, `curl` header live, `gh run list` (chỉ đọc).
**CHƯA CHẠY:** iPhone thật iOS 15.0–15.3 (và mọi iOS thật); Android thật / bản APK-AAB trên Play (bản Closed testing là 1.0.7 cũ); phát video YouTube thật (host bị chặn trong môi trường); đăng nhập/đồng bộ/Supabase thật; WebKit/Safari; TalkBack; số liệu thực địa (CrUX/RUM).

Lưu ý môi trường: trong ngữ cảnh có màn cảm ứng, Playwright `click()` (sự kiện chuột) không kích hoạt nút “Trải nghiệm thử” nhưng `tap()` thì có; trên ngữ cảnh máy tính `click()` chạy bình thường. Đây là đặc điểm của giả lập, **không** ghi là lỗi.

---

## 1. Bảng số đo tải lần đầu (trung vị, bộ nhớ đệm tắt)

“CTA” = thời điểm nút **Trải nghiệm thử** hiện ra (người dùng bấm được). Trung vị 3 lần (cục bộ) hoặc 2 lần (live). Tệp: `assets/T1-perf-compat/perf-medians.json`.

| Hồ sơ đo | Nguồn | CTA | FCP | LCP (phần tử) | CLS | TBT | Dung lượng tải | Yêu cầu |
|---|---|---|---|---|---|---|---|---|
| Máy tính 1280, không giới hạn | local | 0,23 s | 0,11 s | 0,25 s (ảnh chào) | 0 | 0 ms | 458 KB | 20 |
| Máy tính 1280, không giới hạn | live | 0,59 s | 0,20 s | 0,58 s | 0 | 0 ms | 471 KB | 20 |
| Điện thoại 390, không giới hạn | local | 0,20 s | 0,08 s | 0,20 s (câu trích dẫn) | 0 | 0 ms | 611 KB | 20 |
| Điện thoại 390, **Slow 4G + CPU×4** (150 ms, 1,6 Mbps) | local | **3,28 s** | 1,14 s | **3,57 s** | 0 | 96 ms | 611 KB | 20 |
| Điện thoại 390, Slow 4G + CPU×4 | live | 3,40 s | 1,08 s | 3,77 s | 0 | 142 ms | 625 KB | 20 |
| Điện thoại 360, **3G yếu + CPU×4** (400 ms, 400 kbps) | local | **11,5 s** | 3,35 s | 12,9 s | 0 | 113 ms | 611 KB | 20 |
| Điện thoại 360, 3G yếu + CPU×4 | live | 11,9 s | 3,59 s | 13,2 s | 0 | 143 ms | 625 KB | 20 |
| Điện thoại 390, chỉ CPU×4 (xấp xỉ APK: tài nguyên nằm sẵn trong máy) | local | 0,60 s | 0,13 s | 0,66 s | 0 | 163 ms | — | 20 |
| Điện thoại 390, chỉ CPU×6 (máy yếu) | local | 0,74 s | 0,20 s | 0,81 s | 0 | 202 ms | — | 20 |
| **Thí nghiệm:** Slow 4G + CPU×4, thay ảnh chào 1024w bằng 512w | local | **2,52 s** | 0,93 s | **2,90 s** | 0 | 151 ms | 458 KB | 20 |

**Lighthouse** (mô phỏng Lantern, `assets/T1-perf-compat/lighthouse-summary.json`):

| Lần chạy | Hiệu năng | FCP | LCP | TBT | CLS | Ghi chú |
|---|---|---|---|---|---|---|
| Mobile, local | 79 | 2,6 s | 4,6 s | 70 ms | 0 | JS không dùng lúc tải ≈ 143 KiB; CSS chặn hiển thị 28 KB |
| Mobile, live | 84 | 2,4 s | 3,8 s | 140 ms | 0 | Best practices 100, SEO 100 |
| Desktop, local | 99 | 0,6 s | 0,8 s | 0 ms | 0 | |

**Thời gian phản hồi khi chạm** (Slow 4G + CPU×4, `assets/T1-perf-compat/flow-slow4g-cpu4.log`): Trải nghiệm thử → Hôm nay hiện thanh điều hướng **332 ms** (gồm tải 5 chunk nhỏ); Cổ và vai → màn chuỗi bài **245 ms**; Phát → khung video được chèn **129 ms**. Ở mạng thường: 85 / 85 / 67 ms (live).

**Đọc số:** CPU không phải nút cổ chai (CPU×6 vẫn hiện CTA dưới 0,8 s); **mạng mới là nút cổ chai** trên web. Trên Slow 4G, LCP 3,6–3,8 s nằm ở vùng “cần cải thiện” (2,5–4,0 s); trên 3G yếu thì người dùng đợi ~11–12 s (màn chờ thương hiệu hiện từ ~3,4 s).

## 2. Ngân sách gói (bản dựng `8bf17f9`, `assets/T1-perf-compat/build-chunks-8bf17f9.txt`)

| Tài nguyên tải lúc mở | Kích thước (gzip) | Ghi chú |
|---|---|---|
| `index-*.js` (chunk chính) | **788,9 KB / 242,6 KB gzip** | Vite cảnh báo chunk > 500 KB. Thành phần (source map, `index-chunk-composition.txt`): react-dom 171 KB, motion-dom + framer-motion 123 KB, `src/screens/chut` 42 KB, `src/screens/account` 31 KB, `@radix-ui/react-icons` 21 KB, `@use-gesture` 20 KB, chuỗi i18n của early-access/measure/live-classes… Lighthouse: **62 % (≈ 147 KB) chưa dùng ở màn chào** |
| 7 chunk modulepreload (runtime, compat, supabase stub…) | ≈ 26 KB gzip | `supabase-js` thật (214 KB min) **được tải lười**, không nằm ở màn chào |
| `index-*.css` | 158 KB / 28,2 KB gzip | chặn hiển thị; ~92 % chưa dùng ở màn chào (Lighthouse) |
| Phông chữ | 8 tệp woff2, 114 KB | Roboto + Source Serif 4, phần latin + vietnamese; `font-display` đạt |
| Ảnh chào | 52 KB (512w, máy tính) / **206 KB (1024w, mọi điện thoại DPR ≥ 2)** | preload `fetchpriority="high"` (`index.html:9`, `src/screens/welcome/WelcomeScreen.tsx:20`) |
| Bên thứ ba lúc mở | **0** | Không có analytics, CDN phông, YouTube ở màn chào |

Tổng `dist/client` 7,7 MB, trong đó 2,6 MB là 3 tệp WAV không nén (`public/assets/practice/preparation-draft/*.wav`, chỉ dùng cho bài nháp của workspace) và ảnh khung thiết bị cho chế độ review.

## 3. Lỗi thời gian chạy, console, yêu cầu thất bại

- **0 `pageerror`** trên mọi lần đo (4 hồ sơ × 2–3 lần, local và live) và trong kiểm thử khói hai cỡ màn hình (360 cảm ứng, 1280 máy tính) qua: chào → Hôm nay → check-in → Khám phá → “Bắt đầu ngày 1” (chương trình 7 ngày) → Hành trình → Cá nhân. Không có tràn ngang (`scrollWidth = innerWidth` ở mọi màn đã mở).
- Lỗi console duy nhất: `ERR_TUNNEL_CONNECTION_FAILED` cho `i.ytimg.com`, `youtube-nocookie.com`, `www.youtube.com/iframe_api` và (trên live) `…supabase.co/storage/v1/object/public/content-published/manifest.json`, `reading-published/manifest.json` — **do môi trường chặn host**, không phải lỗi app. Khi Supabase không với tới được, bản live **vẫn chạy bằng nội dung đóng gói sẵn** (chuỗi Cổ và vai, Khám phá hiển thị bình thường).
- Cảnh báo console: `Unrecognized feature: 'web-share'` và `Allow attribute will take precedence over 'allowfullscreen'` từ thuộc tính iframe YouTube — vô hại.

## 4. Cổng kiểm tra và CI

| Lệnh | Nơi chạy | Kết quả |
|---|---|---|
| `npm run check:ios15` (runtime 28 tệp + `tsc` + build + `browser-compat` 8/8 với `MCY_REQUIRE_DIST=1` + quét bí mật 136 tệp) | bản xuất sạch `8bf17f9` trong scratchpad | **PASS** (6,4 s) — `assets/T1-perf-compat/check-ios15-tail.txt` |
| `npm run check:quick` (7 bước) | repo đang làm việc + bản xuất sạch | **PASS** 7/7 cả hai — `check-quick-repo.txt` |
| Phân tích cú pháp 105 chunk JS bằng acorn ở mức ES2022 | bản dựng | **105/105 PASS** (không có cú pháp ES2023+ như cờ regex `v`) |
| CI `main` (đọc `gh run list`, không chạy lại) | GitHub Actions | `a12b929` **failure**, `8bf17f9` **failure** (20/12 12:31–12:53 UTC), sửa ở `5b52873` success, mới nhất `5540e9b` **success** (13:56 UTC). Trang live có `last-modified` 13:56:34 UTC. |

Ghi chú tài liệu: `PLAN.md` mục 4 ghi “`main` XANH trên CI” còn mục 5 ghi “`main` đỏ do mirror” — hai câu trái nhau, đều đã cũ so với `gh`.

## 5. Tương thích iOS 15 (đánh giá rủi ro trắng màn hình)

- **Cú pháp JS:** build target `safari15` (`vite.config.ts`); kiểm tra tĩnh chặn lookbehind, class static block; acorn ES2022 parse toàn bộ bundle; quét tay bundle: `structuredClone`, `.at(-`, `findLast`, `toSorted`, `Intl.Segmenter`, `requestIdleCallback`, `showModal`, `WeakRef`, `Promise.withResolvers`: **0**. Các API mới còn lại đều có kiểm tra trước khi dùng: `Object.hasOwnProperty.call` (motion), `typeof checkVisibility === "function"` (runtime), `globalThis.BroadcastChannel &&` (supabase), `crypto.randomUUID` / `AbortSignal.timeout` chỉ trong `src/compat`.
- **CSS (bị bỏ nguyên quy tắc trên Safari cũ, không gây trắng màn):** `:has(` 10, `@container` 3 (đều là truy vấn khoảng `width>=620px` nằm trong `@container`), `dvh` 10 / `svh` 6 (có khai báo dự phòng, trừ `src/styles.css:79,301,310` thuộc runtime bảo vệ, có `inset:0`), `:focus-visible` 75 quy tắc — **không quy tắc nào gộp `:focus-visible` với selector khác**, nên iOS < 15.4 chỉ mất viền tiêu điểm. `backdrop-filter` thiếu tiền tố ở 2 quy tắc (chỉ mất hiệu ứng mờ).
- **`inert`** ở `src/mobile/FlowStack.tsx:204` (iOS < 15.5 bỏ qua; vẫn có `aria-hidden`).
- **Kết luận rủi ro (C):** theo bằng chứng tĩnh, khả năng trắng màn hình trên iOS 15.0 **thấp**; phần mất là trang trí/bố cục phụ. Bằng chứng thiết bị duy nhất là lời Owner thử iPhone 7 Plus iOS 15.8 (không ảnh). iOS 15.0–15.3: **CHƯA CHẠY**.

## 6. Ngoại tuyến / mất mạng giữa chừng (`assets/T1-perf-compat/offline-midsession.txt`)

- Mất mạng **trước khi bấm “Cổ và vai”**: màn chuỗi bài hiện ngay “Chưa có mạng nên chưa phát được video. Bạn thử lại khi có mạng.” + nút **Thử lại** (`offline-chut-sequence-message.png`) — tốt.
- Mất mạng **sau khi đã vào Hôm nay**: tab **Khám phá** và **Hành trình** (chunk chưa tải) hiện “Chưa mở được phần này. Kết nối có thể chưa ổn định, hoặc trình duyệt / phiên bản iOS của bạn còn quá cũ…” + nút “Tải lại ứng dụng” (`offline-discover-route-error.png`). Tab Cá nhân và Hôm nay vẫn dùng được. Theo chú thích mã `src/compat/RouteBoundary.tsx:4-5`, `React.lazy` giữ lại lần nhập lỗi nên **có mạng lại cũng không tự hồi phục**, phải tải lại trang; tải lại khi còn mất mạng → trang lỗi của trình duyệt (không có service worker / manifest).
- Cùng cơ chế với **mỗi lần triển khai mới**: trên live, tên chunk không thuộc bản hiện tại trả **404** (đã thử `DiscoverScreen-DdFiwX5o.js`, `index-Cyj9NEkC.js`); `main` đẩy nhiều lần/ngày (5 run CI ngày 20/12).
- Ứng dụng Android (Capacitor) đóng gói tài nguyên trong APK (`capacitor.config.ts` `webDir: dist/client`), nên vấn đề chunk qua mạng **chỉ áp dụng cho web** (B).

## 7. Ảnh, video nhúng

- Không có ảnh YouTube ở danh sách Khám phá (0 yêu cầu `i.ytimg.com`); ảnh bìa bài học tải lười (`loading="lazy"`, `decoding="async"`), chỉ một ảnh ở màn chuỗi bài. Video dùng `youtube-nocookie.com` và **chỉ chèn sau khi bấm Phát** — không tốn dữ liệu trước. Ảnh bìa lỗi → nền tối, không vỡ bố cục.
- Khi khung video không tải được: 6–12 s đầu chỉ thấy **ô tối không chữ** (`video-blocked-after-6s-dark-box.png`), sau 12 s (`FRAME_TIMEOUT_MS`, `src/screens/chut/ChutSequenceScreen.tsx:23`) mới hiện thông báo “Chưa có mạng…”, kể cả khi mạng có nhưng YouTube bị chặn (mạng công ty/trường).
- `src/courses/youtubeProgress.ts:58` tải `https://www.youtube.com/iframe_api` (miền youtube.com, không phải nocookie) — chuyển T2 xem phần riêng tư.
- Ảnh đã là WebP có 2 cỡ; ảnh lớn nhất ở luồng chính là ảnh chào 206 KB (xem F-T1-05).

---

## 8. Điểm số (0–4, góc kỹ thuật hiệu năng/tương thích)

| Tiêu chí | Điểm | Căn cứ |
|---|---|---|
| Tải lần đầu, điện thoại 4G chậm (web) | 3 | CTA 3,3 s, LCP 3,6–3,8 s (cần cải thiện), CLS 0 — F-T1-03, F-T1-05, F-T1-06 |
| Tải trên mạng rất yếu (3G/2G) | 2 | 11–12 s; ở 250 kbps hiện thông báo “trình duyệt không hợp” sai — F-T1-07 |
| Phản hồi chạm / chuyển màn | 3.5 | 67–332 ms trong luồng 3 chạm — F-T1-02 |
| Ổn định thời gian chạy | 4 | 0 lỗi trang, 0 tràn ngang — F-T1-02 |
| Mất mạng giữa chừng / sau triển khai (web) | 2 | Tab chưa mở bị lỗi tới khi tải lại; copy đổ cho iOS — F-T1-08 |
| Video không tải được | 3 | Có thông báo + Thử lại nhưng muộn 12 s — F-T1-04, F-T1-13 |
| Tương thích iOS 15 (tĩnh) | 3 | Cổng PASS, ES2022, API có kiểm tra; thiết bị thật CHƯA CHẠY — F-T1-01, F-T1-11 |
| Cổng chất lượng và CI | 3 | `check:ios15`, `check:quick` PASS; CI đỏ vẫn lên domain công khai — F-T1-01, F-T1-10 |
| Ngân sách gói / tài nguyên | 2.5 | chunk chính 243 KB gzip, 62 % chưa dùng; ảnh 206 KB ưu tiên cao — F-T1-05, F-T1-06 |
| Bộ nhớ đệm và phân phối | 2.5 | brotli có; asset băm `max-age=0` — F-T1-09 |

## 9. Phát hiện

**Điểm mạnh đã xác nhận**
- **F-T1-01 (strength, A)** Cổng tương thích chạy được và xanh trên HEAD: `check:ios15` PASS (gồm build production), `check:quick` 7/7 PASS, 105/105 chunk parse ES2022, bundle không có API iOS 15.4+ dùng trần.
- **F-T1-02 (strength, A)** Ổn định: 0 `pageerror` qua mọi hồ sơ và luồng; CLS 0; TBT ≤ ~200 ms kể cả CPU×6; chạm → màn mới 67–332 ms.
- **F-T1-03 (strength, A)** Lần mở gọn: 20 yêu cầu, toàn bộ cùng nguồn, không bên thứ ba; `supabase-js` tải lười; màn chờ thương hiệu (K0) cho FCP ~1,1 s ở Slow 4G; Supabase không với tới → vẫn chạy bằng nội dung đóng gói.
- **F-T1-04 (strength, A)** Luồng chính 3 chạm: **Trải nghiệm thử → Cổ và vai → Phát** (khung video được chèn; phát thật CHƯA CHẠY do host bị chặn); mất mạng ở màn chuỗi bài có thông báo + Thử lại.

**Vấn đề và rủi ro**
- **F-T1-05 (S2, A)** Ảnh chào 1024w (206 KB) được preload ưu tiên cao cho mọi điện thoại DPR ≥ 2, giành băng thông với JS trong khi LCP trên điện thoại là chữ (phụ thuộc JS). Thí nghiệm thay 512w: CTA 3,28 → 2,52 s (−23 %), LCP 3,57 → 2,90 s.
- **F-T1-06 (S2, A)** Chunk chính 789 KB / 243 KB gzip, 62 % không dùng ở màn chào (react-dom, motion 123 KB, màn Chút, tài khoản, i18n của tính năng đang tắt).
- **F-T1-07 (S3, A)** Thông báo dự phòng 10 s trong `index.html:40-45` hiện sai trên mạng chậm nhưng vẫn chạy: ở 250 kbps/600 ms + CPU×4, “Ứng dụng chưa mở được trên trình duyệt này… cập nhật iOS” hiện từ ~15,3 s tới ~18 s rồi app mới vẽ (2/2 lần; ở 400 kbps không xuất hiện vì bộ hẹn giờ chỉ chạy sau khi CSS chặn hiển thị tải xong).
- **F-T1-08 (S2, A/B)** Mất mạng giữa chừng hoặc sau triển khai mới: tab chưa mở báo lỗi tới khi tải lại; copy nói “phiên bản iOS quá cũ” cả trên Android/Chrome.
- **F-T1-09 (S3, A)** Asset có mã băm trên live trả `cache-control: public, max-age=0, must-revalidate` → người quay lại (N3) phải xác thực lại ~20 tệp mỗi lần mở.
- **F-T1-10 (S2, A/B, decision-risk)** Mỗi lần đẩy `main` đều lên domain công khai bất kể CI: `a12b929`, `8bf17f9` CI đỏ ngày 20/12 nhưng đã được đẩy; không có branch protection (PLAN mục 4).
- **F-T1-11 (S2, gap, B/C)** iOS 15.0–15.3 thật chưa kiểm; còn mở `100dvh` runtime, 10 `:has()`, 3 `@container`, `inert`.
- **F-T1-12 (S3, gap, B)** Android: `minSdk 24` nhưng build target `chrome87`, `capacitor.config.ts` không đặt `minWebViewVersion`; chưa thấy cú pháp Chrome 85+ trong chunk khởi động, rủi ro thấp.
- **F-T1-13 (S3, A)** Video lỗi: 6–12 s ô tối không chữ; thông báo luôn nói “Chưa có mạng” kể cả khi chỉ YouTube bị chặn.
- **F-T1-14 (S3, A)** Trang gốc thiếu `og:image`/`og:title` (trang `/tap/*` có), không có web manifest, `robots.txt` 404 — chia sẻ link gốc lên Zalo/Facebook không có ảnh xem trước (hành vi nền tảng: C).
- **F-T1-15 (S3, A)** 2,6 MB WAV không nén trong `public/` (chỉ bài nháp workspace) làm nặng APK/AAB và bản host.
- **F-T1-16 (S2, gap, B)** Bản Android tester đang dùng là 1.0.7 (`98e598a`, 15/11, sau `main` 911 commit theo PLAN) — mọi số đo ở đây **không** mô tả bản Closed testing hiện hành.

## 10. Khuyến nghị theo công sức

**Nhỏ (S), làm được trước/trong đợt truyền thông có kiểm soát**
1. Ảnh chào: thêm bản 768w (hoặc AVIF), bỏ `fetchpriority="high"`/preload trên màn hẹp nếu Owner chấp nhận chất lượng — cần duyệt thiết kế (F-T1-05).
2. `vercel.json`: header `Cache-Control: public, max-age=31536000, immutable` cho `/assets/(.*)` (F-T1-09).
3. Lazy import có thử lại (1–2 lần, kèm tham số phá cache), tải trước chunk Khám phá/Hành trình khi rảnh sau màn Hôm nay; đổi copy lỗi trung tính (không nhắc iOS trừ khi đúng là iOS) (F-T1-08).
4. Thông báo 10 s: hiện “Đang tải, mạng hơi chậm…” trước, chỉ báo “không hợp trình duyệt” khi script lỗi cú pháp/không chạy được (F-T1-07).
5. Video: hiện chữ “Đang tải video…” sau ~3 s, phân biệt “mất mạng” với “không tải được YouTube” (F-T1-13).
6. Trong đợt truyền thông: chỉ cho domain công khai trỏ tới bản đã qua CI xanh (Ignored Build Step theo trạng thái CI, hoặc branch protection + required checks, hoặc promote bản đã kiểm) — Owner quyết (F-T1-10).
7. Thêm `og:*` cho trang gốc, `robots.txt`, cân nhắc manifest (F-T1-14). Đổi WAV sang AAC/Opus (F-T1-15).

**Vừa (M)**
8. Tách chunk chính: đưa màn tài khoản, Chút, đồng ý, chương trình, i18n của tính năng đang tắt ra route lười; xem lại mức dùng `motion` (F-T1-06). Cần kế hoạch vì chạm `src/Prototype.tsx` (một người viết) và không chạm runtime bảo vệ.
9. Một lần kiểm iPhone thật/đám mây iOS 15.0–15.3 theo checklist `mcy-ios-compat` trước khi chạy quảng cáo nhắm iPhone (F-T1-11); kiểm bản RC1 trên Android 13 tầm trung (F-T1-16).

**Lớn (L)**
10. Service worker / chế độ ngoại tuyến cho web, hoặc Skew Protection của Vercel (khả dụng theo gói chưa kiểm — C) (F-T1-08).

```json
{
  "agent": "T1-perf-compat",
  "model": "opus",
  "evidence_scope": "Bản dựng production từ bản xuất sạch HEAD 8bf17f9 (scratchpad) phục vụ bằng vite preview 5188 + trang live (5540e9b) chỉ đọc; Playwright/CDP giả lập Slow 4G, 3G, 2G, CPU x4/x6; Lighthouse 12; acorn ES2022; check:ios15 và check:quick; gh run list chỉ đọc. Container 4 CPU, số đo tương đối, không phải thiết bị thật.",
  "scores": {
    "Tải lần đầu điện thoại 4G chậm (web)": {"score": 3, "evidence": ["F-T1-03", "F-T1-05", "F-T1-06"]},
    "Tải trên mạng rất yếu (3G/2G)": {"score": 2, "evidence": ["F-T1-07"]},
    "Phản hồi chạm / chuyển màn": {"score": 3.5, "evidence": ["F-T1-02"]},
    "Ổn định thời gian chạy": {"score": 4, "evidence": ["F-T1-02"]},
    "Mất mạng giữa chừng / sau triển khai (web)": {"score": 2, "evidence": ["F-T1-08"]},
    "Video không tải được": {"score": 3, "evidence": ["F-T1-04", "F-T1-13"]},
    "Tương thích iOS 15 (tĩnh)": {"score": 3, "evidence": ["F-T1-01", "F-T1-11"]},
    "Cổng chất lượng và CI": {"score": 3, "evidence": ["F-T1-01", "F-T1-10"]},
    "Ngân sách gói / tài nguyên": {"score": 2.5, "evidence": ["F-T1-05", "F-T1-06"]},
    "Bộ nhớ đệm và phân phối": {"score": 2.5, "evidence": ["F-T1-09"]},
    "Luồng chính: vào app -> bài đầu tiên (kỹ thuật, Slow 4G)": {"score": 3, "evidence": ["F-T1-03", "F-T1-04", "F-T1-05"]}
  },
  "channel_view": {
    "K-web": "go",
    "K-and-closed": "conditional",
    "K-and-prod": "conditional"
  },
  "findings": [
    {"id": "F-T1-01", "title": "Cổng tương thích iOS 15 và kiểm tra nhanh đều xanh trên HEAD", "severity": "S3", "evidence_grade": "A", "affected": ["N1","N2","N3"], "type": "strength",
     "observation": "npm run check:ios15 PASS trên bản xuất sạch 8bf17f9 (runtime 28 tệp, tsc, build, browser-compat 8/8 với MCY_REQUIRE_DIST=1, quét bí mật 136 tệp); npm run check:quick PASS 7/7 trong repo và bản xuất; acorn parse 105/105 chunk ở ES2022; quét bundle không thấy API iOS 15.4+ dùng không kiểm tra.",
     "interpretation": "Nguyên nhân trắng màn hình kiểu INC-001 (cú pháp không parse được) đang được chặn tự động; giảm rủi ro cho người dùng iPhone cũ.",
     "recommendation": "Giữ check:ios15 bắt buộc trước mỗi lần đẩy/cài/tải lên; không nới.", "effort": "S", "needs_owner": false,
     "evidence": ["reports/assets/T1-perf-compat/check-ios15-tail.txt", "reports/assets/T1-perf-compat/check-quick-repo.txt", "vite.config.ts:9", "tests/browser-compat.test.mjs"]},
    {"id": "F-T1-02", "title": "Không lỗi thời gian chạy, không xê dịch bố cục, phản hồi chạm nhanh", "severity": "S3", "evidence_grade": "A", "affected": ["N1","N2","N3"], "type": "strength",
     "observation": "0 pageerror qua 4 hồ sơ mạng x 2-3 lần (local và live) và kiểm thử khói 360/1280 (chào, Hôm nay, check-in, Khám phá, ngày 1, Hành trình, Cá nhân); CLS 0; TBT 96-202 ms kể cả CPU x6; chạm -> màn mới 67-332 ms; không tràn ngang.",
     "interpretation": "Trải nghiệm tương tác ổn định trên máy yếu; điểm nghẽn nằm ở mạng chứ không ở CPU.",
     "recommendation": "Giữ nguyên; thêm đo RUM nhẹ (web-vitals) sau khi có đồng ý đo lường để có số thực địa.", "effort": "S", "needs_owner": false,
     "evidence": ["reports/assets/T1-perf-compat/perf-medians.json", "reports/assets/T1-perf-compat/flow-slow4g-cpu4.log"]},
    {"id": "F-T1-03", "title": "Lần mở gọn: 20 yêu cầu cùng nguồn, màn chờ thương hiệu sớm, chạy được khi backend không với tới", "severity": "S3", "evidence_grade": "A", "affected": ["N1","N2"], "type": "strength",
     "observation": "Màn chào tải 20 yêu cầu, 0 bên thứ ba; supabase-js (214 KB min) tải lười; màn chờ K0 cho FCP ~1,1 s ở Slow 4G; trên live, khi manifest nội dung ở Supabase Storage bị chặn, app vẫn hiển thị nội dung đóng gói.",
     "interpretation": "Người mới thấy thương hiệu sớm và không bị kẹt vì backend; ít rò rỉ dữ liệu cho bên thứ ba trước khi đồng ý.",
     "recommendation": "Giữ nguyên nguyên tắc không có script bên thứ ba ở màn chào.", "effort": "S", "needs_owner": false,
     "evidence": ["reports/assets/T1-perf-compat/perf-medians.json", "index.html:14-25"]},
    {"id": "F-T1-04", "title": "Luồng 3 chạm tới video hoạt động; mất mạng ở màn chuỗi bài có thông báo và Thử lại", "severity": "S3", "evidence_grade": "A", "affected": ["N1","N2"], "type": "strength",
     "observation": "Trải nghiệm thử -> Cổ và vai -> Phát: khung youtube-nocookie được chèn sau 129 ms (Slow 4G, CPU x4). Mất mạng trước khi vào chuỗi: hiện ngay 'Chưa có mạng nên chưa phát được video' + Thử lại. Phát video thật CHƯA CHẠY (host bị chặn).",
     "interpretation": "Đáp ứng mục tiêu ≤ 3 chạm của N1 ở mức kỹ thuật.",
     "recommendation": "Kiểm phát video thật trên điện thoại (Android 13, iPhone iOS 15) trước khi chạy quảng cáo.", "effort": "S", "needs_owner": false,
     "evidence": ["reports/assets/T1-perf-compat/flow-slow4g-cpu4.log", "reports/assets/T1-perf-compat/offline-chut-sequence-message.png"]},
    {"id": "F-T1-05", "title": "Ảnh chào 1024w (206 KB) ưu tiên cao giành băng thông với JS trên điện thoại", "severity": "S2", "evidence_grade": "A", "affected": ["N1","N2"], "type": "defect",
     "observation": "Mọi điện thoại DPR ≥ 2 tải welcome-portrait-1024.webp 206 KB với preload fetchpriority=high; LCP trên điện thoại là chữ (P.mcy-welcome-quote) phụ thuộc JS. Thí nghiệm thay bằng 512w ở Slow 4G + CPU x4: CTA 3,28 -> 2,52 s, LCP 3,57 -> 2,90 s (trung vị 3 lần).",
     "interpretation": "Người đến từ quảng cáo trên 4G yếu chờ lâu hơn ~0,75 s ở màn đầu, đúng lúc dễ bỏ đi nhất; LCP đang ở vùng 'cần cải thiện' theo ngưỡng web.dev (C).",
     "recommendation": "Tạo bản 768w hoặc AVIF nén mạnh hơn; bỏ preload/fetchpriority cao trên màn hẹp hoặc chỉ ưu tiên sau JS; Owner duyệt chất lượng ảnh theo design gate.", "effort": "S", "needs_owner": true,
     "evidence": ["index.html:9", "src/screens/welcome/WelcomeScreen.tsx:20", "reports/assets/T1-perf-compat/perf-medians.json"]},
    {"id": "F-T1-06", "title": "Chunk JS chính 243 KB gzip, 62% chưa dùng ở màn chào", "severity": "S2", "evidence_grade": "A", "affected": ["N1","N2","N3"], "type": "defect",
     "observation": "index-*.js 788,9 KB min / 242,6 KB gzip (Vite cảnh báo >500 KB). Thành phần: react-dom 171 KB, motion 123 KB, src/screens/chut 42 KB, src/screens/account 31 KB, radix icons 21 KB, use-gesture 20 KB, i18n early-access/measure/live-classes. Lighthouse mobile: ~147 KB JS không dùng, hiệu năng 79 (local) / 84 (live), LCP 4,6 s / 3,8 s.",
     "interpretation": "Trên mạng chậm, phần lớn thời gian chờ màn đầu là tải mã chưa cần; ảnh hưởng mọi lần mở lạnh trên web.",
     "recommendation": "Tách màn tài khoản, Chút, đồng ý, chương trình và i18n của tính năng đang tắt thành route lười; xem lại mức dùng motion; đặt ngân sách chunk trong CI. Lập kế hoạch vì chạm src/Prototype.tsx, không chạm runtime bảo vệ.", "effort": "M", "needs_owner": false,
     "evidence": ["reports/assets/T1-perf-compat/index-chunk-composition.txt", "reports/assets/T1-perf-compat/build-chunks-8bf17f9.txt", "reports/assets/T1-perf-compat/lighthouse-summary.json"]},
    {"id": "F-T1-07", "title": "Thông báo 'trình duyệt không mở được' hiện sai trên mạng rất chậm", "severity": "S3", "evidence_grade": "A", "affected": ["N1","N2"], "type": "defect",
     "observation": "Ở 250 kbps / 600 ms + CPU x4 (DPR 3), #root hiện 'Ứng dụng chưa mở được trên trình duyệt này... cập nhật iOS / trình duyệt' từ ~15,3 s tới ~18,0 s rồi app mới vẽ (2/2 lần). Ở 400 kbps không xuất hiện vì bộ hẹn giờ 10 s chỉ bắt đầu sau khi CSS chặn hiển thị tải xong.",
     "interpretation": "Người ở vùng sóng yếu được bảo máy họ không tương thích và được khuyên tải lại, dễ bỏ đi dù app sắp mở.",
     "recommendation": "Đổi thành thông báo 'đang tải, mạng hơi chậm' kèm tiến trình; chỉ báo không tương thích khi script không chạy được (ví dụ cờ đặt từ module hoặc window.onerror). index.html không thuộc runtime bảo vệ; copy cần Owner xem.", "effort": "S", "needs_owner": true,
     "evidence": ["index.html:36-47", "reports/assets/T1-perf-compat/fallback-timing.txt", "reports/assets/T1-perf-compat/slow-2g-false-incompatible-message.png"]},
    {"id": "F-T1-08", "title": "Mất mạng giữa chừng hoặc sau triển khai mới: tab chưa mở báo lỗi tới khi tải lại, copy đổ cho iOS", "severity": "S2", "evidence_grade": "A", "affected": ["N1","N2","N3"], "type": "defect",
     "observation": "Sau khi vào Hôm nay rồi mất mạng: Khám phá và Hành trình hiện 'Chưa mở được phần này... phiên bản iOS của bạn còn quá cũ' + 'Tải lại ứng dụng'; tải lại khi mất mạng ra trang lỗi trình duyệt (không có service worker). Mã ghi React.lazy giữ lần nhập lỗi nên có mạng lại vẫn phải tải lại. Trên live, chunk không thuộc bản hiện tại trả 404, nên phiên đang mở trước một lần đẩy main cũng rơi vào lỗi này. Chỉ web; APK đóng gói tài nguyên.",
     "interpretation": "Trong đợt truyền thông có nhiều lần đẩy main mỗi ngày, một phần người đang dùng sẽ gặp màn lỗi khi bấm tab; copy nhắc iOS gây hiểu lầm cho người dùng Android/Chrome.",
     "recommendation": "Bọc import lười bằng thử lại có giới hạn (kèm phá cache) và tải trước chunk các tab chính sau khi Hôm nay hiện; đổi copy trung tính; tránh đẩy main giờ cao điểm; cân nhắc giữ asset bản cũ hoặc Skew Protection (khả dụng theo gói chưa kiểm).", "effort": "M", "needs_owner": false,
     "evidence": ["src/compat/RouteBoundary.tsx:4-16", "reports/assets/T1-perf-compat/offline-midsession.txt", "reports/assets/T1-perf-compat/offline-discover-route-error.png", "curl https://motchutyoga.magicpendigital.com/assets/DiscoverScreen-DdFiwX5o.js -> 404"]},
    {"id": "F-T1-09", "title": "Asset có mã băm trên live không được lưu đệm dài hạn", "severity": "S3", "evidence_grade": "A", "affected": ["N3"], "type": "defect",
     "observation": "curl live: /assets/index-CHSXgwJb.js và ảnh trả 'cache-control: public, max-age=0, must-revalidate' (brotli có). vercel.json không khai báo headers.",
     "interpretation": "Người quay lại phải xác thực lại ~20 tệp mỗi lần mở, thêm vòng trễ trên 4G; tên tệp đã có mã băm nên lưu đệm vĩnh viễn là an toàn.",
     "recommendation": "Thêm header 'public, max-age=31536000, immutable' cho /assets/(.*) trong vercel.json; giữ index.html max-age=0.", "effort": "S", "needs_owner": false,
     "evidence": ["vercel.json", "curl -D - https://motchutyoga.magicpendigital.com/assets/index-CHSXgwJb.js (20/12/2026 14:03 UTC)"]},
    {"id": "F-T1-10", "title": "Commit có CI đỏ vẫn lên domain công khai", "severity": "S2", "evidence_grade": "A", "affected": ["N1","N2","N3","N4"], "type": "decision-risk",
     "observation": "gh run list: a12b929 và 8bf17f9 CI failure (20/12 12:31-12:53 UTC), sửa ở 5b52873, mới nhất 5540e9b success; live last-modified 13:56:34 UTC. PLAN mục 4: chưa có branch protection; KNOWN_INCIDENTS: Vercel dựng bất kể kết quả CI. PLAN mục 4 và 5 mâu thuẫn về trạng thái CI.",
     "interpretation": "Khi đã kéo người dùng tới domain, một commit hỏng sẽ đến thẳng người dùng mới; lần này lỗi chỉ ở test staff nhưng không có gì chặn trường hợp lỗi ở app người học.",
     "recommendation": "Trong đợt truyền thông: chỉ triển khai bản đã qua CI xanh (Ignored Build Step theo trạng thái CI, branch protection + required checks, hoặc promote bản đã kiểm); sửa câu mâu thuẫn trong PLAN.", "effort": "S", "needs_owner": true,
     "evidence": ["gh run list --branch main (đọc 20/12)", "PLAN.md:59", "PLAN.md:66", "docs/quality/KNOWN_INCIDENTS.md:59"]},
    {"id": "F-T1-11", "title": "iOS 15.0-15.3 thật chưa kiểm; còn mở dvh runtime, :has, @container, inert", "severity": "S2", "evidence_grade": "B", "affected": ["N1","N2","N3"], "type": "gap",
     "observation": "Bundle: :has 10, @container 3, dvh 10/svh 6 (có dự phòng trừ src/styles.css:79,301,310), :focus-visible 75 quy tắc đứng riêng, inert ở src/mobile/FlowStack.tsx:204. Bằng chứng thiết bị duy nhất: lời Owner iPhone 7 Plus iOS 15.8, không ảnh.",
     "interpretation": "Theo bằng chứng tĩnh rủi ro trắng màn thấp (C), nhưng lỗi này từng tái diễn nhiều lần và nhóm N2 hay dùng máy cũ; quảng cáo nhắm iPhone sẽ khuếch đại nếu có sai.",
     "recommendation": "Chạy checklist mcy-ios-compat trên một iPhone hoặc thiết bị đám mây iOS 15.0-15.3 (và 15.8 có ảnh ?debug=viewport) trước khi chạy quảng cáo nhắm iPhone.", "effort": "S", "needs_owner": true,
     "evidence": ["docs/quality/KNOWN_INCIDENTS.md:65", "src/styles.css:79", "src/mobile/FlowStack.tsx:204", "PLAN.md:58"]},
    {"id": "F-T1-12", "title": "Android: minSdk 24 nhưng build target chrome87, không đặt minWebViewVersion", "severity": "S3", "evidence_grade": "B", "affected": ["N1","N2","N3"], "type": "gap",
     "observation": "android/variables.gradle minSdkVersion 24; vite.config.ts target chrome87; capacitor.config.ts không có android.minWebViewVersion. Chunk khởi động không có ??=, ||=, &&= hay thành viên private.",
     "interpretation": "Máy Android 7-9 có WebView không cập nhật (< 87) có thể lỗi; khả năng thấp theo quét hiện tại.",
     "recommendation": "Đặt minWebViewVersion rõ ràng (để Capacitor báo cập nhật WebView) hoặc hạ target về chrome80 và thêm kiểm tra tĩnh tương ứng.", "effort": "S", "needs_owner": false,
     "evidence": ["android/variables.gradle:2", "vite.config.ts:9", "capacitor.config.ts", "docs/quality/KNOWN_INCIDENTS.md:12"]},
    {"id": "F-T1-13", "title": "Video không tải: 6-12 s ô tối không chữ, thông báo luôn nói mất mạng", "severity": "S3", "evidence_grade": "A", "affected": ["N1","N2"], "type": "defect",
     "observation": "Khi youtube-nocookie không tải được, màn chuỗi bài chỉ có ô tối cho tới FRAME_TIMEOUT_MS = 12000, sau đó 'Chưa có mạng nên chưa phát được video' kể cả khi mạng vẫn có. youtubeProgress.ts tải www.youtube.com/iframe_api.",
     "interpretation": "Người dùng ở mạng chặn YouTube (công ty, trường) không hiểu lý do và có thể nghĩ app hỏng.",
     "recommendation": "Hiện 'Đang tải video...' sau ~3 s; nếu navigator.onLine là true thì nói 'Không tải được video từ YouTube' và gợi ý mở trên YouTube; chuyển T2 xem việc tải iframe_api từ youtube.com.", "effort": "S", "needs_owner": false,
     "evidence": ["src/screens/chut/ChutSequenceScreen.tsx:22-23", "src/screens/chut/ChutSequenceScreen.tsx:250", "src/courses/youtubeProgress.ts:58", "reports/assets/T1-perf-compat/video-blocked-after-6s-dark-box.png"]},
    {"id": "F-T1-14", "title": "Trang gốc thiếu Open Graph, manifest và robots.txt", "severity": "S3", "evidence_grade": "A", "affected": ["N1"], "type": "gap",
     "observation": "index.html live không có og:title/og:image (các trang /tap/* có); không có web manifest; /robots.txt và /sitemap.xml trả 404.",
     "interpretation": "Link gốc chia sẻ qua Zalo/Facebook thiếu ảnh xem trước (hành vi nền tảng: C), giảm tỉ lệ bấm; không thêm được vào màn hình chính như ứng dụng.",
     "recommendation": "Thêm og:* cho trang gốc (dùng ảnh share có sẵn), robots.txt; cân nhắc manifest sau M1.", "effort": "S", "needs_owner": false,
     "evidence": ["index.html:1-12", "public/tap/co-vai.html", "curl https://motchutyoga.magicpendigital.com/robots.txt -> 404"]},
    {"id": "F-T1-15", "title": "2,6 MB WAV không nén trong public/", "severity": "S3", "evidence_grade": "A", "affected": ["N4"], "type": "defect",
     "observation": "public/assets/practice/preparation-draft/{welcome,space,choice}.wav = 0,8 + 0,8 + 1,1 MB, chỉ được tham chiếu bởi bài nháp workspace (supabase/functions/_shared/contentReviewCandidates.ts:11-13).",
     "interpretation": "Làm nặng APK/AAB và bản host mà người học không dùng.",
     "recommendation": "Chuyển sang AAC/Opus hoặc chuyển ra khỏi gói người học.", "effort": "S", "needs_owner": false,
     "evidence": ["public/assets/practice/preparation-draft/", "supabase/functions/_shared/contentReviewCandidates.ts:11"]},
    {"id": "F-T1-16", "title": "Bản Android tester đang dùng cũ hơn main 911 commit; số đo không áp dụng cho bản đó", "severity": "S2", "evidence_grade": "B", "affected": ["N1","N2","N3"], "type": "gap",
     "observation": "PLAN mục 4: Play Internal và máy thử là 1.0.7, versionCode 9, commit 98e598a (15/11); RC1 = versionCode 10 chưa phát hành.",
     "interpretation": "Đánh giá hiệu năng/tương thích ở đây chỉ đại diện cho web main; tester Closed testing đang trải nghiệm bản khác.",
     "recommendation": "Dựng RC1 từ commit CI xanh, chạy check:ios15 tại commit đó, đo trên Android 13 tầm trung trước khi mời thêm tester.", "effort": "M", "needs_owner": true,
     "evidence": ["PLAN.md:57"]}
  ],
  "not_run": [
    "iPhone thật iOS 15.0-15.3 và mọi iOS thật; Safari/WebKit",
    "Android thật, bản APK/AAB Play (1.0.7) và RC1",
    "Phát video YouTube thật (host bị chặn trong môi trường)",
    "Đăng nhập, đồng bộ, Supabase thật, dung lượng/giới hạn gói Free khi có lưu lượng",
    "TalkBack/VoiceOver",
    "Số liệu thực địa (CrUX/RUM) và đo từ mạng Việt Nam thật",
    "Hành vi phục hồi tab sau khi có mạng lại (chỉ dựa trên chú thích mã RouteBoundary, chưa chạy)",
    "Chạy lại CI ở xa (chỉ đọc gh run list)"
  ]
}
```
