# Báo cáo SEO và khả năng trợ lý AI đọc được bản web Một chút yoga

Ngày 23/12/2026 · mã `45ed068` · trang đo: `https://motchutyoga.magicpendigital.com` · chỉ đọc, chưa sửa mã, chưa deploy.
Kế hoạch làm: [IMPLEMENTATION-PLAN.vi.md](IMPLEMENTATION-PLAN.vi.md) · Báo cáo giao diện: [UIUX-REPORT.vi.md](UIUX-REPORT.vi.md)

## 1. Kết luận

| Câu hỏi | Trả lời |
|---|---|
| Đã tối ưu cho máy tìm kiếm chưa? | **Chưa.** Toàn bộ app học viên chỉ có một URL (`/`), không chạy JavaScript thì trang chủ có đúng 7 từ, không có canonical, sitemap, dữ liệu có cấu trúc. |
| Trợ lý AI (ChatGPT, Claude, Meta AI/Muse, Gemini) đã lấy được thông tin để tư vấn chưa? | **Chưa** (suy luận, chưa hỏi thử trợ lý nào). Theo đo của bên thứ ba (12/2024), phần lớn bot AI không chạy JavaScript, nên trang chủ chỉ cho chúng tiêu đề, khẩu hiệu và thẻ mô tả. Trang đọc được rõ nhất hiện là chính sách quyền riêng tư (2.620 từ). |
| Trở ngại lớn nhất? | **Quyền và duyệt nội dung**, không phải mã: kho ghi 0/38 clip và 0/14 bài đọc có đủ bằng chứng (`docs/status/CONTENT_ELIGIBILITY_2026-12-18.md`; phần Owner đã duyệt trên staging thì kho không thấy được). |
| Nên làm gì? | Giữ nguyên `/` là ứng dụng; sinh thêm **trang HTML tĩnh** (giới thiệu, chương trình 7 ngày, an toàn, trợ giúp, rồi bài tập theo vùng và bài đọc) từ chính dữ liệu trong kho, chỉ xuất trang Owner đã duyệt. |

**Không hứa:** không có cơ sở hứa thứ hạng hay được trợ lý AI nhắc tên. Lợi ích chắc nhất là: tìm đúng tên thương hiệu thì ra trang đúng, và trợ lý đọc trang thì mô tả đúng.

## 2. Hiện trạng đo được

### 2.1 Bộ đọc không chạy JavaScript nhận gì

| Địa chỉ | Mã | Số từ | H1 | Link | canonical | Thẻ chia sẻ (og) | Dữ liệu cấu trúc |
|---|---|---:|---:|---:|---|---:|---:|
| `/` | 200 | **7** | 0 | 0 | không | 0 | 0 |
| `/tap/co-vai` | 200 (`noindex`) | 8 | 0 | 1 | không | 10 | 0 |
| `/privacy.html` | 200 | 2.620 | 1 | 3 | không | 0 | 0 |
| `/terms.html` | 200 | 448 | 1 | 3 | không | 0 | 0 |
| `/delete-account.html` | 200 | 324 | 1 | 2 | không | 0 | 0 |

### 2.2 Khi có JavaScript

Màn chào, Hôm nay, Khám phá, Hành trình, Cá nhân đều ở `/`, cùng tiêu đề "Một chút yoga", **0 thẻ `<a href>`**. Máy tìm kiếm có chạy JavaScript nhiều khả năng cũng dừng ở màn chào (284 ký tự) vì muốn đi tiếp phải bấm nút.

### 2.3 Hạ tầng

| Kiểm | Kết quả |
|---|---|
| `robots.txt`, `sitemap.xml`, `llms.txt`, `favicon.ico`, `apple-touch-icon.png` | 404 |
| `http://` sang `https://` | 308, đúng |
| Header `noindex` | Không có ở đâu. `/?workspace=owner`, `/?workspace=teacher`, `/auth/callback` đều được phép lập chỉ mục |
| Header bảo mật | Chỉ có HSTS; chưa có CSP, `X-Content-Type-Options`, `Referrer-Policy` |
| Cache | Tệp có mã băm trong `/assets/` vẫn `max-age=0` |
| 404 | Đúng mã nhưng là chữ trơn, không có đường về |
| Trùng địa chỉ | `/index.html`, `/?utm…`, `/?chuoi=…` cùng nội dung với `/`; không có canonical để gom |

### 2.4 Tốc độ (mô phỏng 4G chậm, CPU chậm 4 lần; không phải số người dùng thật)

| Chỉ số | `/` | `/privacy.html` (tĩnh) |
|---|---|---|
| FCP | 0,96–1,04 giây | 0,56 giây |
| **LCP** | **3,56–3,67 giây** (ngưỡng tốt là 2,5) | 0,56 giây |
| CLS | 0 | 0 |
| Tải | JS 274 KB, CSS 33 KB, font 118 KB, ảnh 212 KB | 7 KB |

Màn hình mật độ 1,75 chọn ảnh chào 1024 px (211 KB) thay vì 512 px (53 KB).

### 2.5 Điểm đang tốt, giữ nguyên

HTTPS đúng; `lang="vi"`; 404 trả đúng mã; font tự lưu trữ; CLS bằng 0; trang pháp lý tĩnh đọc được; link mời `/tap/*` có đủ thẻ xem trước và `noindex` hợp lý.

## 3. Chấm theo tiêu chí

| Tiêu chí | Đánh giá | Ghi chú |
|---|---|---|
| Lập chỉ mục được | Kém | App chỉ có một URL; nội dung sau JavaScript và sau nút bấm |
| Cấu trúc URL | Không có | Không trang đích cho từng nhu cầu |
| Thẻ trang (title, mô tả, canonical, og) | Yếu | Trang gốc thiếu canonical và og; mô tả mở bằng khẩu hiệu |
| Dữ liệu có cấu trúc | Không có | |
| Liên kết nội bộ | Không có | 0 link trong app |
| Uy tín nội dung sức khỏe (ai viết, ai duyệt, an toàn) | Yếu trên web | Chỉ có trang pháp lý |
| Tốc độ | Trung bình | LCP mô phỏng 3,6 giây |
| An toàn thu thập | Trung bình | Trang nhân sự không chặn lập chỉ mục |
| Đo lường tìm kiếm | Không có | Chưa thấy Search Console, Bing, Cốc Cốc |

### 3.1 Theo từng trợ lý

| Trợ lý | Bot tìm và trích dẫn | Bot huấn luyện | Chạy JS? | Hiện nhận được |
|---|---|---|---|---|
| ChatGPT | `OAI-SearchBot`, `ChatGPT-User` | `GPTBot` | Không (đo của bên thứ ba, 12/2024) | Tên và khẩu hiệu |
| Claude | `Claude-SearchBot`, `Claude-User` | `ClaudeBot` | Không (như trên) | Như trên |
| Gemini / Google AI | `Googlebot` | `Google-Extended` (điều khiển huấn luyện và grounding) | Có, có thể chậm | Màn chào |
| Meta AI (chạy Muse Spark) | `meta-webindexer` (chỉ có nguồn thứ cấp), `meta-externalfetcher` | `meta-externalagent` | Không rõ | Tên và khẩu hiệu |
| App agent "Muse" | **Chưa biết bot nào** | | | |
| Perplexity / Copilot | `PerplexityBot` / `Bingbot` | | Không / chưa kiểm | Tên và khẩu hiệu |

Robots.txt không chặn ai (vì không có). Năm user agent giả lập bot AI đều nhận 200; điều đó **không chứng minh** IP thật của bot không bị tường lửa Vercel chặn. Một trình duyệt giả Googlebot từng nhận trang "Vercel Security Checkpoint" ở `/`; cần kiểm bằng Search Console.

Phần lớn tài liệu chính thức của OpenAI, Google, Meta chỉ đọc được qua đoạn trích của công cụ tìm kiếm trong phiên này (trang Anthropic mở trực tiếp). Cần đối chiếu lại khi triển khai.

## 4. Đề xuất: cấu trúc website

### 4.1 Chọn phương án

| Phương án | Nội dung | Đánh giá |
|---|---|---|
| **A. Script sinh trang tĩnh trong kho (chọn)** | Node đọc `sequences.ts`, `programme.ts`, nội dung đã duyệt; chỉ chạy ở bản build Vercel | Không đụng runtime bảo vệ, không vào APK, không thêm thư viện, iOS 15 an toàn |
| B. Website riêng (Astro, Next) | Dự án thứ hai | Thừa ở quy mô vài chục trang; xem lại khi hơn khoảng 100 trang hoặc cần biên tập không dùng Git |
| C. Render sẵn chính ứng dụng | Sửa `main.tsx`, `vite.config.ts` | Đụng tệp được bảo vệ, rủi ro INC-001, vẫn không tạo ra nội dung mới |

### 4.2 Sơ đồ trang

```
/                         Ứng dụng (giữ nguyên, thêm đủ thẻ <head>)
├─ /gioi-thieu            App là gì, cho ai, giá, cách bắt đầu          bậc B
├─ /7-ngay-lam-quen       7 ngày, thời lượng thật                        bậc B
├─ /an-toan-khi-tap       Khi nào không tập, khi nào dừng                bậc B
├─ /tro-giup              Câu hỏi thường gặp                             bậc B
├─ /bai-tap               Danh mục 4 vùng                                bậc C
│  ├─ /bai-tap/co-vai  ├─ /bai-tap/lung
│  └─ /bai-tap/hong-chan  └─ /bai-tap/toan-than
├─ /bai-doc/<slug>        Bài đọc Owner đã bật và cho đưa lên web        bậc C
├─ /giang-vien/<slug>     Chỉ khi giảng viên đồng ý phần B               bậc D
├─ /privacy.html /terms.html /delete-account.html   (giữ địa chỉ cũ)
└─ /tap/*                 Link rủ bạn (giữ noindex)
Không lập chỉ mục: /?workspace=*  /auth/callback   ·  /?chuoi=* canonical về /
```

### 4.3 Khuôn một trang bài tập (để người và máy đều trích được)

1. H1: "Cổ và vai: 4 bài yoga ngắn tại nhà".
2. Câu trả lời ngay đầu trang: đây là gì, bao lâu, cho ai, có mất phí không.
3. Hộp số liệu: số bài, tổng thời lượng, không cần tài khoản, ngày cập nhật, đơn vị chịu trách nhiệm.
4. Danh sách bài (tên, số giây) lấy từ mã nguồn, không chép tay.
5. Hộp an toàn: khi nào không tập, khi nào dừng, khi nào hỏi bác sĩ.
6. Nút thật (thẻ `<a>`): "Bắt đầu chuỗi" sang `/?chuoi=co-vai`.
7. Link sang vùng khác, chương trình 7 ngày, trang an toàn.

Mỗi vùng cần ít nhất khoảng 400 từ viết riêng (đề xuất của tôi để tránh trang mỏng, không phải quy định Google). Chuỗi chỉ khoảng 2 phút video, không viết được nội dung thật thì không mở trang.

### 4.4 Thẻ và dữ liệu có cấu trúc

| Trang | Tiêu đề (nháp, Owner duyệt) | Dữ liệu cấu trúc |
|---|---|---|
| `/` | Một chút yoga: bài yoga ngắn, miễn phí, tập tại nhà | `Organization`, `WebSite`, `WebApplication` |
| `/gioi-thieu` | Một chút yoga là gì? Dành cho ai | như trên + `BreadcrumbList` |
| `/bai-tap/*` | {Vùng}: chuỗi {n} bài yoga ngắn · Một chút yoga | `CollectionPage`, `ItemList`, `BreadcrumbList` |
| `/bai-doc/*` | {Tên bài} · Một chút yoga | `Article` (ghi rõ ảnh AI) |

**Không dùng:** loại y tế (`MedicalWebPage`, `ExercisePlan`), sao đánh giá khi chưa có đánh giá thật, `VideoObject` khi Shorts chưa công khai. Kết quả nổi bật FAQ và HowTo của Google đã ngừng, nên không làm vì mục đích đó.

### 4.5 robots.txt, sitemap, llms.txt

```text
User-agent: *
Allow: /

Sitemap: https://motchutyoga.magicpendigital.com/sitemap.xml
```

- Trang cần ẩn dùng header `X-Robots-Tag: noindex`, **không** `Disallow` (bot phải đọc được mới thấy `noindex`).
- Đề xuất cho phép cả bot huấn luyện: mục tiêu của MCY là được biết đến. Nếu Owner không muốn, thêm khối chặn `GPTBot` và `ClaudeBot`; việc đó không ảnh hưởng tìm kiếm.
- `sitemap.xml` do script sinh, chỉ gồm trang đã duyệt.
- `llms.txt`: làm được thì làm, **không tính là đòn bẩy** (Google nói không cần; một khảo sát của bên thứ ba thấy 97% tệp không được tải).
- Chưa nên làm MCP server hay app trong ChatGPT: người dùng phải tự bật, gần như không tạo khám phá mới. Xem lại khi đã có trang tĩnh và đo được lượt vào từ trợ lý.

### 4.6 Nội dung nào được công khai

| Nguồn | Kết luận |
|---|---|
| Mô tả app (nháp hồ sơ Play), trang pháp lý | Làm được trước, cần Owner duyệt chữ |
| 3 bài trợ giúp trong app | Được, bỏ bài nói về AI đang tắt |
| 7 ngày làm quen, 4 chuỗi vùng | Sau khi Owner xác nhận quyền, phụ đề, duyệt chuyên môn cho 15 clip (phần mã PL-05 đã gộp, phần Owner xác nhận còn mở) |
| 38 clip YouTube | **Chưa công khai Shorts** (OD-12). Không đưa mã YouTube hay ảnh thumbnail vào trang tĩnh |
| `content/yoga-library` | Không xuất từ thư mục này (chưa duyệt) |
| Bài đọc đã bật trong app | Cần Owner đồng ý riêng cho việc đưa lên web |
| Hồ sơ giảng viên | Cần đồng ý phần B (dùng ngoài ứng dụng) và cập nhật chính sách |
| Check-in, Hành trình, tài khoản | **Không bao giờ** |

Quy tắc chữ: không "giảm đau", "chữa", "trị liệu", "chuyên gia". Viết theo tình huống ("vài phút nghỉ giữa giờ làm"), không theo bệnh.

### 4.7 Chủ đề tìm kiếm nên nhắm (giả thuyết, **chưa đo lượng tìm**)

| Người hỏi | Câu hỏi mẫu | Trang trả lời |
|---|---|---|
| Ngồi nhiều, mỏi cổ vai | "bài yoga ngắn cho cổ vai gáy khi ngồi làm việc" | `/bai-tap/co-vai` |
| Mỏi lưng | "yoga nhẹ cho lưng dưới, cần lưu ý gì" | `/bai-tap/lung`, `/an-toan-khi-tap` |
| Người mới | "tự tập yoga tại nhà 7 ngày cho người mới" | `/7-ngay-lam-quen` |
| So sánh app | "app yoga tiếng Việt miễn phí không cần đăng ký" | `/gioi-thieu` |

Cần dùng Google Trends và Search Console để thay giả thuyết bằng số thật. Không tìm thấy khảo sát tin cậy về cách người Việt tìm bài yoga.

## 5. Đo kết quả

1. Google Search Console, Bing Webmaster (bật IndexNow), Cốc Cốc Search Console. Không cần gắn script nên không trái chính sách quyền riêng tư hiện hành (chính sách nói không dùng công cụ phân tích của bên thứ ba).
2. Hỏi thử 8 câu trên ChatGPT, Claude, Gemini, Meta AI, mỗi câu 3 lần, ở mốc trước khi sửa và sau 2, 4, 8 tuần; ghi: có nhắc tên, có link, đúng hay sai.
   - "Một chút yoga là gì? Có miễn phí không?"
   - "Đọc trang motchutyoga.magicpendigital.com và tóm tắt."
   - "Ngồi văn phòng mỏi cổ vai, có bài yoga 5 phút cho người mới không?"
   - "Trang tập yoga tiếng Việt mở trên trình duyệt là tập được?"
   - "Người mới nên tập yoga tại nhà thế nào trong 7 ngày?"
   - "Bài yoga nhẹ cho lưng dưới, lưu ý an toàn gì?"
   - "Yoga giãn hông chân sau khi ngồi lâu, khoảng 10 phút."
   - "App yoga nào của Việt Nam hợp người bận?"
3. Chỉ số: số trang đã lập chỉ mục, lượt hiển thị không chứa tên thương hiệu, lượt bấm, lỗi thu thập, LCP trang tĩnh dưới 2,5 giây.
4. Đạt tối thiểu: hai câu đầu trả lời đúng và có link. Sáu câu sau là mục tiêu dài hạn.

Việt Nam: Google khoảng 95%, Cốc Cốc khoảng 3–4,5% (StatCounter 2026), nên Google trước, Cốc Cốc và Bing làm kèm vì rẻ.

## 6. Kế hoạch (tóm tắt)

| Bậc SEO | Khi nào | Việc | Điều kiện |
|---|---|---|---|
| A | Trước M1 | Thẻ trang gốc, robots, sitemap, 404, biểu tượng, web manifest, `noindex` trang nhân sự, cache; đăng ký Search Console/Bing/Cốc Cốc | Owner duyệt chữ và ảnh xem trước |
| B | Trước M1 nếu Owner cho ngoại lệ đóng băng, nếu không thì ngay sau | Cổng duyệt nội dung, script sinh trang, 4 trang đầu | Bản vẽ và chữ được duyệt; trang 7 ngày chờ PL-05 |
| C | Sau M1 | Trang bài tập, bài đọc, link từ app ra web | Đủ quyền và duyệt clip |
| D | Khi có đồng ý | Trang giảng viên; xem lại việc công khai video | Số đo Search Console |

Chi tiết việc, người làm, tiêu chí nghiệm thu: [IMPLEMENTATION-PLAN.vi.md](IMPLEMENTATION-PLAN.vi.md), luồng S.

## 7. Rủi ro

- Chủ đề sức khỏe cạnh tranh cao và bị xét kỹ hơn; thiếu người duyệt có tên thì khó được tin.
- Tên miền chính đang chạy bản Vercel Preview và dữ liệu `mcy-staging`; lập chỉ mục sớm sẽ kéo người thật tới trước khi chuyển backend. Giữ nguyên URL khi chuyển.
- Kho GitHub đang **công khai**, ô trang chủ của kho trỏ `mcy-six.vercel.app`. Tài liệu nội bộ (kể cả báo cáo này) đọc được trên mạng, trợ lý AI có thể trích chúng khi trang chính thức còn trống.
- Nội dung web lệch app: giảm bằng cách sinh số liệu từ cùng tệp nguồn và có test khớp.

## 8. Chưa kiểm

Bot thật (Google, Bing, AI); trạng thái lập chỉ mục; cấu hình dự án Vercel; `www.` và `*.vercel.app`; Lighthouse; Core Web Vitals người dùng thật; iPhone thật; app agent Muse dùng bot nào; mẫu cấu hình Vercel ở luồng S chưa thử trên Preview.

## 9. Nguồn ngoài (tra ngày 23/12/2026)

[Anthropic: bot và robots.txt](https://support.claude.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-the-crawler) · [OpenAI: crawlers](https://developers.openai.com/api/docs/bots) · [Meta: web crawlers](https://developers.facebook.com/documentation/sharing/webmasters/web-crawlers) · [Google: tối ưu cho tính năng AI](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide) · [Vercel: bot AI và JavaScript](https://vercel.com/blog/the-rise-of-the-ai-crawler) · [Perplexity crawlers](https://docs.perplexity.ai/docs/resources/perplexity-crawlers) · [Cốc Cốc Search Console](https://coccoc.com/search/console/submit-sitemap-to-coc-coc-search) · [IndexNow](https://www.indexnow.org/faq) · [Ahrefs: llms.txt](https://ahrefs.com/blog/llmstxt-study/) · [StatCounter Việt Nam](https://gs.statcounter.com/search-engine-market-share/all/viet-nam)
