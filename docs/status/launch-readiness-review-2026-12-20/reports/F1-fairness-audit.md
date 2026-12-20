# F1-fairness-audit — Kiểm toán công bằng và phương pháp (vòng 2), 20/12/2026

**Vai:** người kiểm chứng *quá trình* đánh giá của 12 báo cáo vòng 1, không chấm sản phẩm lại. Opus 5.5, effort high. **Giả định (có thể sai):** điều phối viên sẽ áp ngưỡng CHARTER mục 9 một cách cơ học lên danh sách finding sau kiểm toán; vì vậy việc quan trọng nhất là (1) loại finding không đứng vững, (2) gộp trùng để không đếm S1 nhiều lần, (3) chỉ ra chỗ mức nghiêm trọng lệch định nghĩa.
**Phạm vi bằng chứng:** đọc CHARTER, runbook, giao việc F1 và cả 12 báo cáo (phần mở + toàn bộ khối JSON, 209 finding, phần thân ở các đoạn cần kiểm). Tái hiện trên **local** (`127.0.0.1:5199`, Vite dev, commit `8bf17f9`) và **live** (`motchutyoga.magicpendigital.com`, header `last-modified 13:56:34 UTC` khớp lần triển khai `5540e9b`), chỉ GET, không đăng nhập, không gửi form. `gh run list` / `gh api` chỉ đọc. Tìm kiếm web cho 3 văn bản luật.
**Công cụ:** Playwright Chromium 390×844 `vi-VN` (cảm ứng, dùng `tap()`), `curl`, `gh`, Python đọc JSON/inventory, `grep` mã. Tệp: `reports/assets/F1-fairness-audit/` (`receipts.txt`, `flow-dumps-live-local.txt`, 5 ảnh PNG, 2 script).
**CHƯA CHẠY:** phát video YouTube (host bị chặn); danh mục nội dung thật từ máy chủ (manifest ở `*.supabase.co` bị proxy chặn, xem mục 2.6); đăng nhập/đồng ý thật; Android 1.0.7 và mọi thiết bị thật; WebKit; đọc bảng điều khiển Vercel/Supabase/Play; văn bản gốc của luật (trang luật bị chặn, chỉ có trích tìm kiếm).
**Độc lập:** tôi không sửa tệp nào ngoài báo cáo này và thư mục tài sản của mình.

---

## 0. Sửa dữ kiện của điều phối viên (chỉ ghi nhận, không đánh giá)

| # | Dữ kiện trong giao việc | Kiểm được | Nguồn |
|---|---|---|---|
| 0.1 | "tổng 199 finding" | **209 finding** (O1 19, P1 9, P2 16, P3 13, P4 12, S1 29, S2 20, S3 27, S4 17, S5 11, T1 16, T2 20). Cả 12 khối JSON parse được, đủ trường bắt buộc, giá trị `severity/evidence_grade/effort/needs_owner` hợp lệ. | script parse, `assets/F1-fairness-audit/receipts.txt` |
| 0.2 | "S5 cho K-and-closed 'go', các agent khác conditional hoặc na" | **P2, S1 và S5** đều ghi `K-and-closed: go`. P1 ghi `na`. | JSON của P2, S1, S5 |
| 0.3 | Bản giao việc nói video "2–2,5 phút" | Sai khi hiểu là độ dài một clip. `inventory.json`: 38 clip, **17–64 s, trung vị 35 s, tổng 22,8 phút**, `channelCaptionsVerified=true` ở 0/38. Nhãn "~2 phút / ~2,5 phút" ở Hôm nay là **tổng nhóm 4 bài** (live và local đều hiện "4 bài · ~2 phút"). S5 đo đúng (F-S5-08). | `content/yoga-library/inventory.json`; flow dump live |
| 0.4 | Runbook gọi tab thứ 4 là "Hồ sơ" | App (live, local) ghi **"Cá nhân"**. Lưu ý: `design-system/DESIGN_SYSTEM.md:42` cũng ghi "Hồ sơ", nên F-S1-09 có căn cứ riêng, không chỉ do runbook. | flow dump; `DESIGN_SYSTEM.md:42` |
| 0.5 | Mã cục bộ `8bf17f9`, live `5540e9b` | Đúng. Khác biệt trong `src/` chủ yếu là chữ/khung đồng ý đo lường (đang tắt), chú thích, staff MFA; các màn tôi tái hiện cho cùng chữ ở hai bên, trừ những gì chỉ có ở bản DEV (mục 2.1). | `git diff --stat 8bf17f9 origin/main` |

---

## 1. Bảng phán quyết các finding đã tái kiểm (26 finding, gồm mọi S1)

Ký hiệu nguồn: **live** / **local** / **repo**. "Mức sau KT" = mức F1 đề xuất cho cổng; "=" là giữ nguyên.

| Finding | Mức gốc | Phán quyết | Mức sau KT | Bằng chứng của F1 và lý do |
|---|---|---|---|---|
| **F-P2-01** check-in đau không có lời dừng | S1 | **xác nhận** | = S1 (biên S0) | live + local: chọn "Khó chịu" → "Tìm bài phù hợp" vào Khám phá, không có chữ "dừng/đau/y tế/chỉ định" (`flow-dumps`); live: vùng Cổ = "Đau nhức" → Lưu → "Tìm bài phù hợp" → khối "Bạn vừa ghi nhận vùng liên quan… **Xem bài: Cổ và vai**" (`live-pain-neck-to-finder.png`). Mã: `CheckinFooter.tsx:19-28` đẩy thẳng `routes.discover`, `RegionEditor` không có nhánh cho mức "Nhiều". Áp CHARTER mục 6: có yếu tố "rủi ro an toàn sức khỏe" (bằng chứng A), nhưng có **đường vòng** đang hoạt động (nút "Tôi đang đau hoặc khó chịu" một chạm ở Hôm nay; câu "chưa phải chỉ định. Bạn dừng bất cứ lúc nào" ở Hôm nay; mục lưu ý trong trang bài) và chưa có bằng chứng bài nào gây hại → khớp S1 hơn S0. Ghi nguyên văn ý P2 "Owner có thể nâng lên S0"; F1 không nâng, để Owner quyết. |
| **F-S1-24** chip "VI / EN*" lộ ra công khai | S3 decision-risk | **không tái hiện được** (live) | loại | live: không có chip (`live-welcome-390-no-chip.png`, `langtoggle count 0`); local DEV: có (`local-welcome-390-dev-chip.png`). Mã: `WelcomeScreen.tsx:21` `import.meta.env.DEV && <LocaleToggle />`; ô ngôn ngữ ở Cá nhân cũng chỉ hiện khi DEV (`AccountDetailScreen.tsx:189`). Chính ảnh `assets/S1-ui-brand/live390-welcome.png` mà S1 trích làm bằng chứng **không có chip**. F-S2-13 và F-S3-24 đúng. |
| F-S1-10 lối phụ màn chào quá nhỏ | S2 | xác nhận một phần | = S2 | Phần "Tạo tài khoản 88×32, Đăng nhập 74×32, chữ 11 px" thấy trên ảnh live của S1; phần "VI / EN* 60×32" chỉ có ở DEV. |
| **F-S3-03 / F-T2-07** màn đồng ý không có liên kết văn bản, ghi "phiên bản 0.1" | S1 / S1 | **xác nhận** (repo, B) | = S1 (một nhóm) | `ConsentScreen.tsx:18` nút "Tôi đồng ý điều khoản và thông báo · phiên bản 0.1", không có `href` tới `privacy.html`/`terms.html` (grep: liên kết chỉ có ở `accountData.ts:4-5` dùng trong màn Tài khoản); `learnerData.ts:25-28` id `terms-review-0.1`/`privacy-review-0.1` trong khi trang live ghi "Phiên bản 0.7". Màn này chỉ xem được qua cổng DEV `?review-screen=consent` (`Prototype.tsx:200`), nên mức A của các agent là "ảnh bản DEV", còn luồng thật là B. Kết luận "vi phạm" là đánh giá pháp lý (C) → giữ S1, không nâng S0. |
| F-T2-08 màn đồng ý hiện công tắc AI, marketing | S2 | xác nhận | = S2 (thuộc nhóm đồng ý) | `ConsentScreen.tsx:19-23` lặp 4 thẻ vô điều kiện, có "Cho phép AI hỗ trợ…" dù `AI_CLIENT_ENABLED=false` (`src/app/aiClientGate.ts:7`). |
| **F-S3-04 / F-S4-12 / F-T2-05** privacy 0.7 thiếu Góp ý | S1 ×3 | **xác nhận** | = S1 (đếm một lần) | live `privacy.html`: "Phiên bản 0.7 · cập nhật 3/12/2026", 0 lần "Góp ý" (`receipts.txt`); live Cá nhân (khách) có hàng "**Góp ý** — Báo lỗi, điều chưa hài lòng hoặc ý tưởng cho Owner" (`flow-dumps`); local không có hàng này (không backend). Việc gửi góp ý thật: CHƯA CHẠY (không được gửi form). Còn "mức năng lượng" trong privacy: xác nhận. |
| F-T2-06 Data safety lệch mã | S1 | xác nhận (B, đội tự nêu) | = S1 (K-and-closed/K-and-prod; không ảnh hưởng K-web) | Dẫn chứng của T2 trỏ `PLAY_LISTING_PRODUCTION_1_0.vi.md:13-14`; F1 không đọc được Console. |
| F-S3-05 không có kênh liên hệ trong app | S1 | xác nhận một phần | **S2** | Đúng: màn Hỗ trợ ghi "Hiện chưa thể gửi yêu cầu…" và không có email (`AccountDetailScreen.tsx:223`). Nhưng trên live khách có hàng **Góp ý** gửi tới Owner, và 3 trang pháp lý công khai có email liên hệ. Có đường vòng, không có dấu hiệu bỏ đi hàng loạt → S2. Gộp với F-O1-13. |
| F-S3-01 chữ AI còn hiện | S1 | xác nhận một phần | **S2** | Đúng: còn ở màn đồng ý (đã tính ở nhóm đồng ý), "Điều được nhớ"/Quyền riêng tư (`accountData.ts:6`), bài hướng dẫn, "Dùng thử sớm" (`earlyAccess.ts:22`, live có hàng này). Nhưng nhãn "Gợi ý theo quy tắc · chưa dùng AI" ở Hôm nay là **quyết định Owner** (`PRODUCT_DECISIONS.md:10`: nhãn ghi "chưa dùng AI" tới khi có mô hình thật), và không dữ liệu nào ra AI (T2-01, cổng `AI_CLIENT_ENABLED=false`). Rủi ro uy tín có thật nhưng ở màn phụ → S2; T2 (F-T2-08) và P3 (F-P3-11) cùng chấm S2. |
| F-S3-02 "Dùng thử sớm" mời thử Trợ lý Chút | S2 | xác nhận (live) | = S2 (nhóm AI) | live Cá nhân: "Dùng thử sớm — Đăng nhập để xem chương trình đang mở". |
| F-S3-11 chữ "Owner" hiện cho người học | S2 | xác nhận (live) | = S2 | live: "…ý tưởng cho Owner". |
| **F-T1-10 / F-T2-10 / F-O1-11** miền công khai không có cổng CI | S2 / S1 / S1 | **xác nhận** (A) | S1 (một nhóm; tranh cãi mức) | `gh run list`: 8 lần gần nhất trên `main` có **4 failure** (`8bf17f9`, `a12b929`, `6d28fd7`, `08aa8fa`), 3 success, 1 cancelled; `gh api …/deployments`: mọi commit, kể cả 4 commit đỏ, có bản triển khai Preview ~15 s sau push, tức trước khi CI xong; `branches/main`: `protected:false`. Bối cảnh cân bằng: commit sửa `5b52873` cho thấy 2 lần đỏ gần nhất do mock test, không có bằng chứng bản hỏng tới người dùng. Ghi nguyên văn: T1 xếp S2, T2/O1 xếp S1. F1 giữ S1 cho nhóm vì lịch sử trắng màn iOS 15 (INC-001) mà cổng `check:ios15` trong CI không chặn được triển khai. |
| F-S1-26 / F-S3-18 / F-S4-07 / F-T1-14 trang gốc thiếu OG | S2/S2/S2/S3 | xác nhận (live) | S2 (một nhóm) | live `/`: 0 thẻ `og:`; `/tap/co-vai` 200; `/robots.txt` 404 (F-O1-18 cũng xác nhận). |
| F-P4-staff-01 `/staff.html` 404 trên live | S2 | xác nhận (live) | = S2 | `curl` live: 404. |
| F-T1-05 ảnh chào 1024w 206 KB | S2 | xác nhận (số đo) | = S2 | live `welcome-portrait-1024.webp` = 210.456 B (≈ 206 KiB); preload `fetchpriority="high"` có `imagesrcset` 512w/1024w trong `index.html` live. Chưa tái đo LCP. |
| F-T1-06 chunk chính 243 KB nén | S2 | xác nhận (số đo) | = S2 | live `index-CHSXgwJb.js`: 790.943 B thô, 243.061 B khi truyền nén (Vercel trả `br`). Tỷ lệ "62 % chưa dùng" không tái đo. |
| F-T1-09 asset có băm không lưu đệm dài | S3 | xác nhận (live) | = S3 | `cache-control: public, max-age=0, must-revalidate` trên chunk có băm. |
| F-T2-12 thiếu header bảo mật | S2 | xác nhận (live) | = S2 | Có HSTS; không có CSP, X-Frame-Options/`frame-ancestors`. |
| F-T2-16 iframe_api từ youtube.com | S3 | xác nhận (repo) | = S3 | `src/courses/youtubeProgress.ts:58`. |
| F-S5-08 / số đo clip | S3 | xác nhận | = S3 | xem 0.3. |
| **F-P4-staff-10 / F-O1-14** 0/38 clip "ĐỦ" | S1 / S1 | **xác nhận một phần** | S1 (một nhóm, cần Owner xác nhận) | Đúng theo repo: `CONTENT_ELIGIBILITY_2026-12-18.md:9` "không bài nào trong 38 clip… đạt ĐỦ"; inventory 0/38 phụ đề đã xác minh. Nhưng chính tài liệu đó ghi phần đã làm có thể nằm trên staging, và PLAN.md:56 ghi Owner báo "số video đã duyệt trên app nhiều hơn". Đây là **thiếu hồ sơ trong repo**, chưa chứng minh nội dung chưa duyệt. Giữ S1 vì cổng `RELEASE_RUNBOOK` không thể ghi PASS, nhưng có thể đóng nhanh bằng xác nhận của Owner. |
| F-S5-01 kho chỉ ~23 phút | S1 | xác nhận một phần | **S2**, loại `decision-risk` | Con số 22,8 phút xác nhận. Phần "so với kỳ vọng nền → người dùng bỏ đi" dựa trên nguồn C; phạm vi nội dung 1.0 là quyết định Owner (AGENTS.md: "7-day programme from existing clips, no other new practice sessions"). |
| F-S5-02 clip không công khai trên YouTube | S1 | xác nhận một phần | **S2** | Sự thật repo đúng (`PRODUCT_DECISIONS.md:6`); hệ quả "thay thế rẻ nhất là YouTube" là suy luận C, không có dữ liệu hành vi. Đúng nhãn `decision-risk`. |
| **F-S5-03** quảng cáo theo nỗi đau có nguy cơ vi phạm chính sách | S1 | **không đủ bằng chứng** (C) | loại khỏi cổng, giữ làm khuyến cáo | Chỉ có trích tìm kiếm (S5 tự ghi WebFetch bị chặn); nói về cách *viết quảng cáo sau này*, không về sản phẩm hiện có. Là S1 duy nhất chỉ dựa trên C. |
| F-P1-01 màn chào không nói miễn phí/video/không cần tài khoản | S1 | xác nhận (quan sát, live) | **S2**, loại `decision-risk` | live: ba dòng lợi ích đúng như P1 mô tả. Ba dòng này là chữ "đã chốt" (PLAN.md:55; `src/i18n/welcome.ts:3-5`). Cùng vấn đề, S3 (F-S3-07) và S4 (F-S4-11) chấm **S2**; "bỏ đi hàng loạt" chưa có dữ liệu. |
| F-P2-02 chữ 9–12 px, không chỉnh cỡ chữ | S1 | xác nhận (số đo) | tranh cãi S1/S2 (để nguyên S1) | 780 khai báo `font-size` bằng px trong CSS `src/` (P2 ghi 764; cùng bậc). Cùng vấn đề: S2-a11y chấm S2 (F-S2-07, F-S2-09), S1 chấm S2 (F-S1-22). P2 có A cho nhóm N2 và chính P2 thấy phóng to 150 % vẫn đọc được (đường vòng). F1 không phân xử được "bỏ đi hàng loạt" → ghi "tranh cãi". |
| F-S3-09 mô tả Play hứa "bài đọc ngắn" mà live không hiện | S2 | **không đủ bằng chứng** | loại | Bài đọc đến từ `reading-published/manifest.json` ở Supabase Storage, host này bị proxy chặn (T1 ghi nhận lỗi tải trên live). Việc "live không hiện" là hệ quả môi trường. |
| F-S1-15 / F-S3-13 / F-P1-05 số thứ tự trong tên bài | S3/S2/S2 | xác nhận một phần | S3–S2 (một nhóm) | Quan sát trên gói đóng sẵn (manifest thật bị chặn). Bản chụp danh mục 12/12 trong repo (`tests/fixtures/published-catalog-2026-12-12.json`) cũng có "01 · Thư giãn nhẹ"… nên nhiều khả năng live thật cũng vậy (B). |
| F-S4-14 / F-O1-07 / F-T1-16 tester nhận bản 1.0.7 cũ | S1/S1/S2 | xác nhận (repo B) | S1 (một nhóm, chỉ K-and-closed) | PLAN.md:57: Play 1.0.7 `versionCode` 9 (15/11), sau `main` 911 commit, RC1 chưa có, Closed testing ~2 tester. |

Tổng phán quyết: 18 xác nhận, 8 xác nhận một phần, 1 không tái hiện được, 2 không đủ bằng chứng (có finding được phán theo nhóm).

---

## 2. Kiểm thiên lệch

### 2.1 Lệch nhóm (persona)
- Trung vị điểm nhiệm vụ theo persona: P1 = 3.0; **P2 = 2.5**; P3 = 3.0; P4 = 3.0. P2 thấp hơn nhưng có bằng chứng khác biệt thật (số đo cỡ chữ, vùng chạm, luồng đau tái hiện được ở mục 1). **Không thấy chấm khắt khe vô cớ.**
- Hai điểm cần lưu ý khi tính trung vị: (a) P2-T6 "Video phụ đề" = 2.0 và S2 "Video và phương tiện" = 2.0 được chấm khi việc xem phụ đề thật là CHƯA CHẠY (chỉ dựa trên cờ dữ liệu và việc app không hiện thông tin); (b) P3-T5 "Nhắc tập" = 1.5 chấm một tính năng **Owner đã loại khỏi 1.0**; P4 T2–T5 chấm 3.0–3.5 chỉ bằng đọc mã (B), không chạy luồng có đăng nhập (lạc quan nhẹ). Không cái nào thuộc "luồng chính", nên không đổi kết quả cổng.
- **Luồng chính:** các điểm liên quan (P1 T1 2.5, T2 3.5, T3 3; S2 ba nhiệm vụ 3/3/2.5; S4 3.5; T1 3; S3 3) có trung vị **3.0**. Nhưng bước "xem trọn bài" **không agent nào chạy được** (YouTube bị chặn); điểm bước này là suy luận từ mã. Điều phối viên nên ghi giới hạn này cạnh trung vị.

### 2.2 Lệch tiêu cực / tích cực
- 58/209 finding (28 %) là `strength`; từng agent 18–35 % (thấp nhất S5 2/11, cao nhất S4 6/17).
- Mức bằng chứng: strength 41 A / 16 B / 1 C (71 % A); defect 57 A / 12 B (83 % A). Điểm mạnh được chứng minh gần ngang điểm yếu. **Không thấy lệch tiêu cực hệ thống.**
- Lưu ý kỹ thuật: mọi `strength` mang `severity: "S3"` do sơ đồ bắt buộc (S1 tự ghi chú). Khi đếm cơ học phải lọc `type == "strength"`.

### 2.3 Lệch quyết định Owner
- **Coi quyết định đã chốt là lỗi:** F-P1-01 (ba dòng màn chào "đã chốt") ghi `gap` S1; F-P1-02 (nhãn "Chút trợ lý · chưa dùng AI", quyết định ở `PRODUCT_DECISIONS.md:10`) ghi `defect`; F-S5-01 (phạm vi nội dung 1.0) ghi `gap` S1. Nên là `decision-risk`.
- **Làm đúng:** O1-08, S4-13, T2-11 (sao lưu hoãn theo quyết định 19/12) đều gắn `decision-risk`; S3, S4, S5 tách rõ chữ đã chốt.
- **Im lặng về rủi ro có thật:** không thấy. Ngược lại có một chỗ **thiếu cân bằng**: T2-09 (nghĩa vụ Luật BVDLCN) không nhắc rằng Nghị định 356/2025 có điều khoản chuẩn bị 5 năm cho doanh nghiệp nhỏ/khởi nghiệp (mức C, trích tìm kiếm VCCI; chưa biết Magicpen Digital có thuộc diện này không). Chi tiết này có thể giảm độ gấp, nên được nêu như một câu hỏi cho luật sư.

### 2.4 Đếm trùng
209 finding gồm nhiều vấn đề lặp. Riêng S1: **24 finding S1 thô** quy về khoảng **10 vấn đề S1 riêng biệt** sau khi gộp và điều chỉnh (mục 4). Danh sách nhóm ở mục 4.

### 2.5 Mức nghiêm trọng lệch định nghĩa CHARTER mục 6
- **Thổi phồng:** F-P1-01, F-S3-01, F-S3-05, F-S5-01, F-S5-02 (S1 → S2, lý do ở mục 1); F-S5-03 (S1 chỉ dựa trên C).
- **Không nhất quán giữa agent cho cùng một vấn đề:** cổng CI (T1 S2 / T2 S1 / O1 S1); chữ AI (S3 S1 / T2, P3, P1 S2); chữ nhỏ (P2 S1 / S1, S2 S2); màn chào (P1 S1 / S3, S4 S2).
- **Giảm nhẹ:** không thấy S0 nào bị hạ thấp rõ. F-P2-01 là điểm biên S0/S1 (mục 1).
- **Không có S0 nào** trong 209 finding; F1 cũng không đề xuất S0 mới.

### 2.6 Bằng chứng C dùng đỡ mức cao; kết luận vượt phạm vi
- **C cho S1:** chỉ F-S5-03. Không có S0 nào dựa trên C.
- **Phân loại bằng chứng hơi lỏng:** O1 xếp B cho các tuyên bố chỉ dựa trên tài liệu Supabase bên ngoài (F-O1-09). CHARTER mục 3 xếp nguồn ngoài vào C. Mức S2 nên không đổi cổng.
- **Vượt phạm vi, mang tính hệ thống:** manifest nội dung (`content-published`, `reading-published`) tải từ `*.supabase.co` (`src/courses/contentSnapshot.ts:164-173`) và bị proxy chặn. Nên **mọi quan sát "live" về danh mục** (danh sách bài, tên bài, bài đọc, nhãn "Chuyên gia đã thẩm định", tên giảng viên, chữ màn hình bị ghi đè) thực chất là **gói đóng sẵn**, không phải điều người dùng thật thấy. P2 và T1 có ghi rõ điều này. Câu của S3 "so bản live với local thì… khớp nhau chữ-theo-chữ" vượt bằng chứng; F-S3-09 là hệ quả của giới hạn này. Bản chụp 12/12 trong repo có 49 video (gói đóng sẵn có 38), nên Khám phá trên live thật có thể khác.
- **`K-and-closed: go` của P2 và S1** không có phần thân nào giải thích và cả hai không kiểm bản Android (bản tester đang dùng là 1.0.7, PLAN.md:57). S5 có giải thích, nhưng từ góc thị trường (quy tắc 12×14), không từ bản dựng.
- **Màn đồng ý** chỉ xem được qua cổng DEV `?review-screen=consent`; các ảnh A về màn này là ảnh bản DEV (không sai, nhưng cần ghi rõ).

### 2.7 Độc lập vòng 1
- **S3** (tự ghi ở dòng 8 báo cáo): grep in ra 2 dòng từ `reports/P1-newcomer.md`. Các finding của S3 trùng chủ đề với P1 gồm màn chào (F-S3-07 ~ F-P1-01), tên bài có số (F-S3-13 ~ F-P1-05) và "một chạm" (F-S3-20 ~ F-P1-08). Mỗi chủ đề này đều được thêm ít nhất một agent khác nêu (S4-11, S1-15, S4-02) và S3 có bằng chứng riêng (`assets/S3/*`, trích mã), nên **sự đồng thuận không phụ thuộc vào cặp P1–S3**. Để thận trọng: khi đếm đồng thuận, không tính P1 và S3 là hai nguồn độc lập cho riêng chủ đề màn chào.
- **S1:** thấy một dòng tên tệp trong `reports/assets/S4` (theo điều phối viên). Tên tệp ở S4 chỉ là tên ảnh/số đo (ví dụ `live-http-probe.txt`). Finding duy nhất có thể liên quan là F-S1-26 (OG), nhưng S1 lấy từ `index.html` (B), F1 đã tái hiện (A) và T1, S3 cũng nêu độc lập. **Ảnh hưởng: không đáng kể.** Báo cáo S1 **không tự ghi** sự việc này (S3 thì có): đây là thiếu sót nhỏ về minh bạch.

---

## 3. Mâu thuẫn

| # | Cặp | Quan điểm A (nguyên văn) | Quan điểm B (nguyên văn) | Phân xử của F1 |
|---|---|---|---|---|
| C1 | F-S1-24 ↔ F-S2-13, F-S3-24 | S1: "Công tắc ngôn ngữ 'VI / EN*' và nhãn song ngữ lộ bản xem trước chưa hoàn chỉnh ra công khai" | S2: "nút chỉ có khi DEV, bản live không có"; S3: "Bản EN* (xem trước nội bộ) không lọt ra người dùng production" | **Đã phân xử: S2/S3 đúng** (live không có chip; ảnh live của chính S1 cũng không có). |
| C2 | F-P2-04, F-S1-10 ↔ F-S2-04 | P2: "Mục tiêu chạm dưới 44 px ở màn chào" | S2: "Vùng chạm lớn… Đạt 2.5.8" (điểm 3.5) | **Đã phân xử: cả hai đúng**, khác ngưỡng. Số đo trùng nhau (88×32, 74×32). S2 dùng WCAG 2.5.8 (24 px); P2/S1 dùng mục tiêu của chính dự án 44 pt/48 dp (`DESIGN_SYSTEM.md:64`). Theo chuẩn của dự án thì đây là lỗi S2. |
| C3 | F-P2-02 (S1) ↔ F-S2-07/09, F-S1-22 (S2) | P2: "Chữ quan trọng 9-12 px, không có đường chỉnh cỡ chữ trong app" (S1) | S2/S1: cùng quan sát, xếp S2 | **Chưa phân xử được** mức S1 hay S2 (cần thử với người dùng N2 hoặc cỡ chữ hệ điều hành thật). Số đo không mâu thuẫn. |
| C4 | Cổng CI: F-T1-10 (S2) ↔ F-T2-10, F-O1-11 (S1); T1 `K-web: go` | T1: "Commit có CI đỏ vẫn lên domain công khai" (S2) | T2: "Miền truyền thông theo main không có cổng CI" (S1) | **Đã phân xử sự thật** (A, `gh`): 4/8 đỏ, không bảo vệ nhánh, mọi commit đều triển khai. Về mức: chưa phân xử tuyệt đối, F1 đề xuất S1 (mục 1). `K-web: go` của T1 là kết luận trong phạm vi hiệu năng/tương thích, không phải tổng thể. |
| C5 | PLAN.md:59 ↔ PLAN.md:66 (cả `8bf17f9` và `origin/main`) | ":`main` XANH trên CI (run … trên `9a31199`…)" | "`main` đỏ do mirror" | **Đã phân xử:** hiện tại `5540e9b` xanh; `8bf17f9` (bản chạy ở cổng 5199) và `a12b929` đỏ. Cả hai dòng đều đã cũ. Tài liệu tự mâu thuẫn, đúng như F-O1-16. |
| C6 | K-and-closed: P2, S1, S5 `go` ↔ O1, S4, T1, T2, S2, S3, P3, P4 `conditional` | S5: "Mạnh nhất cho truyền thông có kiểm soát (K-and-closed)… go" | O1: "Chưa: RC1… chưa dựng, chưa tải lên" | **Đã phân xử sự thật:** tester đang nhận 1.0.7 (B). Phán `go` của P2/S1 không dựa trên bằng chứng Android. Phán của S5 là góc thị trường. Ngưỡng cơ học dựa trên finding, không dựa trên phiếu kênh. |
| C7 | F-S5-08 ↔ bản giao việc | S5: "17–64 giây, trung vị 35 giây" | giao việc: "2–2,5 phút" | **Đã phân xử: S5 đúng** (0.3). |
| C8 | F-S3-10, F-P2-12 ↔ màn Khám phá | S3: "Nút 'Tìm bài phù hợp'… hứa khớp bài, nhưng danh sách không dựa trên check-in" | App (live) tự ghi: "Bài được xếp theo tên bài, không dựa trên check-in" và gợi "Xem bài: <vùng>" | **Xác nhận một phần:** nhãn nút hứa nhiều hơn; màn đích thì nói thật. Mức S2/S3 hợp lý. |
| C9 | F-S4-03, F-T1-03 (strength: tải nhẹ) ↔ F-T1-05/06 (defect) | "Tải trang đầu nhẹ" | "Chunk chính 243 KB gzip, 62 % chưa dùng" | **Không mâu thuẫn:** tốt so với ngưỡng (CTA ≈ 3,3 s ở Slow 4G) nhưng vẫn còn chỗ tối ưu. |
| C10 | F-P2-01 (S1) ↔ ý kiến trong chính P2 | "S1" | "Owner có thể nâng lên S0" | **Chưa phân xử tuyệt đối:** F1 áp định nghĩa và giữ S1 (có đường vòng). Owner quyết. |

---

## 4. Nhóm trùng (đếm một lần) và mức đề xuất cho cổng

| Nhóm | Finding | Mức cho cổng | Kênh |
|---|---|---|---|
| G1 Màn đồng ý bắt buộc (không liên kết văn bản, "0.1", AI/marketing) | F-S3-03, F-T2-07, F-T2-08 | **S1** | K-web, K-and-* (sau khi đăng ký) |
| G2 privacy 0.7 thiếu Góp ý / năng lượng | F-S3-04, F-S4-12, F-T2-05 | **S1** | tất cả |
| G3 Data safety lệch mã | F-T2-06 (+ phần Data safety của F-S4-12) | **S1** | K-and-closed, K-and-prod |
| G4 Không sao lưu; project staging làm production | F-O1-08, F-S4-13, F-T2-11 (+ F-O1-09, F-O1-17 là hệ quả) | **S1** (decision-risk) | tất cả |
| G5 Miền công khai không có cổng CI / không bảo vệ nhánh | F-T1-10, F-T2-10, F-O1-11 | **S1** (tranh cãi mức) | K-web |
| G6 Hồ sơ nội dung 0/38 "ĐỦ", phụ đề chưa xác nhận | F-P4-staff-10, F-O1-14, F-S2-14, F-P2-08, F-P4-staff-11 | **S1** (một phần) | tất cả |
| G7 Closed testing chạy 1.0.7; RC1 chưa lên; ~2/12 tester | F-O1-07, F-S4-14, F-T1-16 (+ F-S4-15) | **S1** | K-and-closed |
| G8 Check-in đau không có lời dừng | F-P2-01 (+ F-P2-09 liên quan) | **S1** (biên S0) | K-web, K-and-* |
| G9 Chữ nhỏ cho N2 | F-P2-02, F-S1-22, F-S2-07, F-S2-09 | S1 (tranh cãi S1/S2) | tất cả |
| G10 Luật BVDLCN chưa xác nhận | F-T2-09 | S1 (decision-risk, một phần) | tất cả |
| G11 Chữ AI ngoài màn đồng ý | F-S3-01, F-S3-02, F-P1-02, F-P3-11, F-P2-07, F-S3-19, F-P4-staff-03 | S2 | tất cả |
| G12 Chữ "bản rà soát / chưa phải pháp lý cuối cùng" | F-S3-06 (+ phần tương ứng trong F-P3-11, F-P2-07) | S2 | tất cả |
| G13 Trang gốc thiếu OG / robots / manifest | F-S1-26, F-S3-18, F-S4-07, F-T1-14, F-O1-18 | S2 | K-web |
| G14 Lời hứa màn chào (chữ đã chốt) | F-P1-01, F-S3-07, F-S4-11, F-S3-20 | S2 (decision-risk) | K-web |
| G15 Vùng chạm nhỏ ở màn chào / lối tài khoản | F-P2-04, F-S1-10, F-S2-18, F-S1-13 | S2 | tất cả |
| G16 Khung video tối, không trạng thái khi tải hỏng | F-S1-16, F-T1-13, F-T1-07, F-P1-05 (phần video) | S2 | tất cả |
| G17 Tên bài mang số kho | F-S1-15, F-S3-13, F-P1-05 (phần tên) | S2–S3 | tất cả |
| G18 Kênh liên hệ / hỗ trợ | F-S3-05, F-O1-13 | S2 | tất cả |
| G19 "Tìm bài phù hợp" hứa quá | F-P2-12, F-S3-10 | S2–S3 | tất cả |
| G20 Không nhắc tập / giữ chân | F-P3-06, F-S5-04, F-S4-16 | S2 (decision-risk) | tất cả |
| G21 Đo lường truyền thông | F-S4-09, F-S4-10, F-S5-07 | S2 | K-web |
| G22 Khối lượng/độ dài nội dung | F-S5-01, F-S3-08, F-S5-08 | S2 | tất cả |
| G23 Chữ đè ảnh màn chào ở màn hẹp | F-P1-03, F-S1-11 | S2 | K-web |
| G24 Khung máy tính | F-P1-06, F-S1-17 | S2–S3 | K-web |
| G25 Lọc Khám phá: độ khó, nhóm chip | F-P1-04, F-P2-06, F-S1-27 | S2–S3 | tất cả |
| G26 Cổng staff: 404, nhãn STAGING | F-P4-staff-01, F-P4-staff-04 | S2 | N4 |
| G27 Nhật ký khách không chuyển / không xuất | F-P3-05, F-P3-08 | S2 | N3 |

**Số S1 cho cổng sau kiểm toán:** 24 finding S1 thô → **10 nhóm S1** (G1–G10). Trong đó G3 và G7 chỉ thuộc kênh Android; G9 và G5 là mức đang tranh cãi.

## 5. Finding bị loại khỏi tính (theo CHARTER mục 9)
| Finding | Lý do |
|---|---|
| F-S1-24 | Không tái hiện được trên live; chip chỉ có ở bản DEV; ảnh bằng chứng của chính S1 không có chip. |
| F-S5-03 | S1 chỉ dựa trên C; nói về quảng cáo tương lai, không về sản phẩm. Giữ làm khuyến cáo cho kế hoạch truyền thông (PL1). |
| F-S3-09 | Không đủ bằng chứng: manifest bài đọc bị proxy chặn; "live không hiện" có thể chỉ do môi trường. |
| F-S1-14 | Không đủ bằng chứng (S2): ảnh thu nhỏ `i.ytimg.com` bị chặn; chính S1 ghi "KHÔNG xác minh được". Giữ như việc cần kiểm trên máy thật. |
| Bản sao trong nhóm G1–G27 | Không loại về nội dung, nhưng **chỉ đếm một lần mỗi nhóm**. |

## 6. Khoảng trống phạm vi (không agent nào phủ, hoặc phủ không đủ)
1. **Danh mục nội dung thật trên live** (manifest Supabase bị chặn): không ai thấy được điều người dùng thật thấy ở Khám phá, nhãn thẩm định, tên giảng viên, bài đọc.
2. **Xem trọn một bài** (YouTube bị chặn): bước thứ ba của luồng chính chưa ai chạy.
3. **Trình duyệt nhúng Zalo/Facebook/Messenger** (nơi link truyền thông được mở nhiều): chỉ nêu, chưa ai chạy.
4. **WebKit/Safari** (kể cả iOS 15 giả lập): Playwright có `webkit` nhưng không ai chạy; chỉ có kiểm tra tĩnh (T1).
5. **Đăng ký, đồng ý, đồng bộ, xóa tài khoản đầu cuối**, thư Resend thật, giới hạn 429: chưa ai chạy (bị cấm đúng quy định; cần một phép thử được Owner cho phép).
6. **Bản Android tester đang dùng (1.0.7)**: không ai mở; mọi nhận định UI chỉ đúng cho web `main`.
7. **Chia sẻ qua share sheet thật và xem trước thật trên Zalo/Facebook** (chỉ đọc thẻ HTML).
8. **Cài như ứng dụng web (PWA) / thêm vào màn hình chính**: chỉ S4/T1 ghi "không có manifest", không ai đánh giá trải nghiệm quay lại từ màn hình chính.
9. **Chế độ tối của hệ điều hành trong app** và độ sáng ngoài trời: chỉ S4 kiểm trang pháp lý.
10. **Người dùng thật** (không có phỏng vấn hay thử nghiệm với N1/N2): mọi "bỏ đi hàng loạt" đều là suy luận; persona là giả định.
11. **Văn bản gốc của luật** (75/2025/QH15, 91/2025/QH15, NĐ 356/2025): xem mục 8.

## 7. Độ tin cậy từng báo cáo vòng 1
| Báo cáo | Mức | Lý do (một câu) |
|---|---|---|
| P1-newcomer | B | Đo chạm và chụp ảnh tốt (A), nhưng không xem live và chấm S1 cho chữ đã chốt mà không có dữ liệu người dùng. |
| P2-cautious | A | Tái hiện được (F1 xác nhận F-P2-01 trên live), tự nêu giới hạn danh mục; chỉ có phán `K-and-closed: go` không có căn cứ. |
| P3-regular | B | Ghi CHƯA CHẠY cẩn thận, dữ liệu ngày 2 là gieo tay; điểm "nhắc tập" phạt một tính năng Owner đã loại. |
| P4-staff | B | Chủ yếu đọc mã; 404 và nhãn staging tái hiện được; điểm luồng sau đăng nhập dựa trên B. |
| S1-ui-brand | B | Nhiều ảnh A, nhưng F-S1-24 trái với ảnh live của chính S1, không tự ghi sự cố grep, `K-and-closed: go` không có căn cứ. |
| S2-a11y | A | Phương pháp chặt, tự loại dương tính giả (DEV, giả lập cảm ứng), các kết luận EN* và vùng chạm đúng. |
| S3-copy | B | Kiểm kê chữ rất kỹ và trung thực về độc lập; vượt bằng chứng ở câu "live khớp local" và F-S3-09; chấm F-S3-01, F-S3-05 cao hơn định nghĩa. |
| S4-funnel | A | Đo trên live, ghi nguồn từng bước; OG, 3 chạm, privacy tái hiện khớp. |
| S5-market | B | Số liệu repo đúng (F1 tái đo khớp), trung thực về giới hạn WebFetch; thị trường chỉ ở mức C, có một S1 chỉ dựa trên C. |
| T1-perf-compat | A | Điều kiện đo nêu rõ; F1 tái đo khớp (206 KB, 243 KB nén, cache), tách đúng lỗi môi trường. |
| T2-security-privacy | A | Xác minh bằng `gh`/mạng (F1 khớp: 4/8 đỏ, không bảo vệ nhánh); pháp lý neo vào tài liệu repo; thiếu chi tiết cân bằng về ân hạn NĐ 356. |
| O1-ops-launch | B | Dựa trên tài liệu, ghi giới hạn tốt; có xếp B cho nguồn ngoài (nên là C). |

## 8. Nguồn ngoài (S5, O1, T2)
- **S5:** có URL cho từng tuyên bố thị trường; ngày truy cập ghi một lần (20/12/2026) ở phần mở; tự hạ mọi nguồn ngoài xuống **C** vì chỉ có trích tìm kiếm. Đúng quy tắc. Không thấy số phần trăm/xếp hạng không nguồn.
- **O1:** 6 URL tài liệu chính thức Supabase, có ghi "truy cập 20/12/2026"; theo CHARTER mục 3 nên là C khi đứng một mình (F-O1-09).
- **T2:** không dùng URL ngoài; các tuyên bố pháp lý trích tài liệu repo (`EARLY_ACCESS_TERMS_DTS1_LEGAL_REVIEW_PACKET.vi.md`). Đúng mức B cho câu "repo ghi rằng…", còn kết luận vi phạm là C.
- **F1 tìm kiếm (20/12/2026, chỉ trích tìm kiếm; trang luật `thuvienphapluat.vn` bị chặn, không đọc được văn bản gốc):**
  - Luật 91/2025/QH15 (Bảo vệ dữ liệu cá nhân) có hiệu lực 1/1/2026; NĐ 356/2025/NĐ-CP ban hành 31/12/2025, hiệu lực cùng ngày với luật, thay NĐ 13/2023; Điều 41 NĐ 356 cho doanh nghiệp nhỏ/khởi nghiệp 5 năm chuẩn bị. Nguồn: [hatinh.gov.vn](https://hatinh.gov.vn/vi/bai-viet/luat-bao-ve-du-lieu-ca-nhan-chinh-thuc-co-hieu-luc-thi-hanh-tu-ngay-112026), [PwC Việt Nam](https://www.pwc.com/vn/vn/publications/legal-news-brief/20260128-new-rules-personal-data-protection.html), [EY](https://www.ey.com/vi_vn/technical/tax/tax-and-law-updates/nghi-dinh-so-356-2025-nd-cp-quy-dinh-chi-tiet-mot-so-dieu-va-bien-phap-thi-hanh-luat-bao-ve-du-lieu-ca-nhan), [VCCI](https://vcci.com.vn/tin-tuc/luat-bao-ve-du-lieu-ca-nhan-luu-y-ve-hanh-lang-phap-ly-moi-cho-doanh-nghiep), [DLA Piper](https://www.dlapiperdataprotection.com/?c=VN&t=law).
  - Luật 75/2025/QH15 (sửa đổi Luật Quảng cáo) thông qua 16/6/2025, hiệu lực 1/1/2026, thêm Điều 15a về người chuyển tải quảng cáo (người có ảnh hưởng). Nguồn: [luatvietnam.vn](https://luatvietnam.vn/tin-van-ban-moi/da-co-luat-quang-cao-sua-doi-2025-so-75-2025-qh15-186-102769-article.html), [lsvn.vn](https://lsvn.vn/tu-2026-nguoi-co-anh-huong-khong-duoc-quang-cao-khi-chua-hieu-ro-san-pham-a159875.html).
  - **Kết luận về mức:** việc các văn bản **tồn tại và có hiệu lực 1/1/2026** được nhiều nguồn độc lập xác nhận (vẫn là C, nhưng là C có xác nhận chéo). **Nội dung từng điều khoản** và việc MCY có vi phạm hay không vẫn là C cho tới khi luật sư đọc văn bản gốc.

## 9. Việc tiếp theo / cần Owner quyết (gửi PL1 và điều phối viên)
1. Áp cổng với 10 nhóm S1 (mục 4), không phải 24 finding S1 thô; ghi G5 và G9 là "tranh cãi mức".
2. Owner quyết: F-P2-01 giữ S1 hay nâng S0; mức của G5 (CI) và G9 (chữ nhỏ).
3. Owner xác nhận nhanh trạng thái duyệt/quyền/phụ đề trên staging để đóng hoặc giữ G6.
4. Trước khi kết luận về Khám phá trên live, cần một lần kiểm có mạng tới `*.supabase.co` (chỉ đọc manifest công khai) hoặc một ảnh chụp do Owner gửi.

```json
{
  "agent": "F1-fairness-audit",
  "model": "opus",
  "evidence_scope": "Đọc 12 báo cáo vòng 1 (209 finding); tái hiện local 8bf17f9 và live 5540e9b bằng Playwright/curl (chỉ GET), gh run list/gh api (chỉ đọc), đọc mã và inventory; tìm kiếm web cho 3 văn bản luật (chỉ trích). Không đăng nhập, không phát video, manifest Supabase bị chặn.",
  "verdicts": [
    {"finding": "F-P2-01", "verdict": "confirmed", "severity_adjusted": null, "exclude_from_gate": false, "reason": "Tái hiện live+local: check-in Khó chịu/Đau nhức → Tìm bài phù hợp → Khám phá không lời dừng, còn gợi 'Xem bài: Cổ và vai'. Giữ S1 (có đường vòng 'Tôi đang đau'); biên S0, Owner quyết."},
    {"finding": "F-S1-24", "verdict": "not_reproduced", "severity_adjusted": null, "exclude_from_gate": true, "reason": "Chip VI / EN* chỉ có khi import.meta.env.DEV; live không có; ảnh live390-welcome.png của S1 cũng không có chip."},
    {"finding": "F-S1-10", "verdict": "partial", "severity_adjusted": null, "exclude_from_gate": false, "reason": "Kích thước Tạo tài khoản/Đăng nhập đúng trên live; phần VI / EN* chỉ có ở DEV."},
    {"finding": "F-S2-13", "verdict": "confirmed", "severity_adjusted": null, "exclude_from_gate": false, "reason": "Live không có nút ngôn ngữ."},
    {"finding": "F-S3-24", "verdict": "confirmed", "severity_adjusted": null, "exclude_from_gate": false, "reason": "Live không có chip; ô ngôn ngữ ở Cá nhân chỉ hiện khi DEV."},
    {"finding": "F-S3-03", "verdict": "confirmed", "severity_adjusted": null, "exclude_from_gate": false, "reason": "ConsentScreen.tsx:18 không có liên kết, ghi 'phiên bản 0.1' (id terms/privacy-review-0.1) trong khi trang live 0.7. Nhóm G1, đếm một lần."},
    {"finding": "F-T2-07", "verdict": "confirmed", "severity_adjusted": null, "exclude_from_gate": false, "reason": "Như F-S3-03; trùng nhóm G1."},
    {"finding": "F-T2-08", "verdict": "confirmed", "severity_adjusted": null, "exclude_from_gate": false, "reason": "Thẻ AI/marketing hiện vô điều kiện dù AI_CLIENT_ENABLED=false; nhóm G1."},
    {"finding": "F-S3-04", "verdict": "confirmed", "severity_adjusted": null, "exclude_from_gate": false, "reason": "privacy.html live 0.7, 0 lần 'Góp ý'; live Cá nhân có hàng Góp ý. Nhóm G2."},
    {"finding": "F-S4-12", "verdict": "confirmed", "severity_adjusted": null, "exclude_from_gate": false, "reason": "Trùng nhóm G2 (đếm một lần)."},
    {"finding": "F-T2-05", "verdict": "confirmed", "severity_adjusted": null, "exclude_from_gate": false, "reason": "Trùng nhóm G2; việc gửi góp ý thật CHƯA CHẠY."},
    {"finding": "F-T2-06", "verdict": "confirmed", "severity_adjusted": null, "exclude_from_gate": false, "reason": "B, đội tự nêu trong PLAY_LISTING_PRODUCTION_1_0.vi.md; chỉ ảnh hưởng kênh Android."},
    {"finding": "F-S3-05", "verdict": "partial", "severity_adjusted": "S2", "exclude_from_gate": false, "reason": "Màn Hỗ trợ không có kênh, nhưng live có hàng Góp ý tới Owner và 3 trang pháp lý có email; có đường vòng."},
    {"finding": "F-S3-01", "verdict": "partial", "severity_adjusted": "S2", "exclude_from_gate": false, "reason": "Chữ AI còn ở màn phụ; nhãn 'chưa dùng AI' ở Hôm nay là quyết định Owner (PRODUCT_DECISIONS.md:10); không dữ liệu nào gửi AI. Phần màn đồng ý đã tính ở G1."},
    {"finding": "F-S3-02", "verdict": "confirmed", "severity_adjusted": null, "exclude_from_gate": false, "reason": "Live Cá nhân có hàng Dùng thử sớm; nhóm G11."},
    {"finding": "F-S3-11", "verdict": "confirmed", "severity_adjusted": null, "exclude_from_gate": false, "reason": "Live: 'ý tưởng cho Owner'."},
    {"finding": "F-T2-10", "verdict": "confirmed", "severity_adjusted": null, "exclude_from_gate": false, "reason": "gh: 4/8 run đỏ trên main, protected=false, mọi commit đều có triển khai Preview ~15 s sau push. Nhóm G5 S1, đếm một lần."},
    {"finding": "F-T1-10", "verdict": "confirmed", "severity_adjusted": "S1", "exclude_from_gate": false, "reason": "Cùng vấn đề G5; thống nhất mức với T2/O1 (tranh cãi, xem C4)."},
    {"finding": "F-O1-11", "verdict": "confirmed", "severity_adjusted": null, "exclude_from_gate": false, "reason": "Trùng nhóm G5."},
    {"finding": "F-S4-07", "verdict": "confirmed", "severity_adjusted": null, "exclude_from_gate": false, "reason": "Live / có 0 thẻ og:; nhóm G13 với F-S1-26, F-S3-18, F-T1-14, F-O1-18."},
    {"finding": "F-P4-staff-01", "verdict": "confirmed", "severity_adjusted": null, "exclude_from_gate": false, "reason": "curl live /staff.html 404."},
    {"finding": "F-T1-05", "verdict": "confirmed", "severity_adjusted": null, "exclude_from_gate": false, "reason": "Live welcome-portrait-1024.webp = 210456 B, preload fetchpriority=high."},
    {"finding": "F-T1-06", "verdict": "confirmed", "severity_adjusted": null, "exclude_from_gate": false, "reason": "Live index chunk 790943 B thô / 243061 B nén."},
    {"finding": "F-T1-09", "verdict": "confirmed", "severity_adjusted": null, "exclude_from_gate": false, "reason": "cache-control max-age=0 trên asset có băm."},
    {"finding": "F-T2-12", "verdict": "confirmed", "severity_adjusted": null, "exclude_from_gate": false, "reason": "Live chỉ có HSTS, không CSP/X-Frame-Options."},
    {"finding": "F-S5-08", "verdict": "confirmed", "severity_adjusted": null, "exclude_from_gate": false, "reason": "inventory.json: 17–64 s, trung vị 35 s, tổng 22,8 phút; bản giao việc sai."},
    {"finding": "F-P4-staff-10", "verdict": "partial", "severity_adjusted": null, "exclude_from_gate": false, "reason": "Đúng theo repo (0/38 ĐỦ, 0/38 phụ đề xác minh) nhưng là thiếu hồ sơ, có thể đã duyệt trên staging; nhóm G6, Owner xác nhận."},
    {"finding": "F-O1-14", "verdict": "partial", "severity_adjusted": null, "exclude_from_gate": false, "reason": "Trùng nhóm G6."},
    {"finding": "F-S5-01", "verdict": "partial", "severity_adjusted": "S2", "exclude_from_gate": false, "reason": "22,8 phút đúng; hệ quả thị trường là C; phạm vi nội dung 1.0 là quyết định Owner (nên là decision-risk)."},
    {"finding": "F-S5-02", "verdict": "partial", "severity_adjusted": "S2", "exclude_from_gate": false, "reason": "Sự thật repo đúng; hệ quả 'thay thế bằng YouTube' là suy luận C."},
    {"finding": "F-S5-03", "verdict": "insufficient", "severity_adjusted": null, "exclude_from_gate": true, "reason": "S1 chỉ dựa trên C (trích tìm kiếm), nói về quảng cáo tương lai chứ không về sản phẩm; giữ làm khuyến cáo."},
    {"finding": "F-P1-01", "verdict": "confirmed", "severity_adjusted": "S2", "exclude_from_gate": false, "reason": "Quan sát đúng trên live; ba dòng là chữ đã chốt (decision-risk); S3/S4 chấm cùng vấn đề S2; chưa có dữ liệu bỏ đi hàng loạt."},
    {"finding": "F-P2-02", "verdict": "confirmed", "severity_adjusted": null, "exclude_from_gate": false, "reason": "780 khai báo font-size px; mức S1 tranh cãi với S2-a11y/S1-ui (S2); để nguyên, nhóm G9."},
    {"finding": "F-S3-09", "verdict": "insufficient", "severity_adjusted": null, "exclude_from_gate": true, "reason": "Manifest bài đọc ở Supabase Storage bị proxy chặn; 'live không hiện' có thể do môi trường."},
    {"finding": "F-S1-14", "verdict": "insufficient", "severity_adjusted": null, "exclude_from_gate": true, "reason": "Ảnh thu nhỏ i.ytimg.com bị chặn; chính S1 ghi không xác minh được."},
    {"finding": "F-S1-15", "verdict": "partial", "severity_adjusted": null, "exclude_from_gate": false, "reason": "Thấy ở gói đóng sẵn; bản chụp 12/12 trong repo cũng có tiền tố số nên nhiều khả năng live thật giống (B). Nhóm G17."},
    {"finding": "F-S4-14", "verdict": "confirmed", "severity_adjusted": null, "exclude_from_gate": false, "reason": "PLAN.md:57: tester dùng 1.0.7 versionCode 9, ~2 tester; nhóm G7 (chỉ K-and-closed)."},
    {"finding": "F-O1-07", "verdict": "confirmed", "severity_adjusted": null, "exclude_from_gate": false, "reason": "Trùng nhóm G7."},
    {"finding": "F-T2-09", "verdict": "partial", "severity_adjusted": null, "exclude_from_gate": false, "reason": "Việc luật 91/2025 và NĐ 356/2025 có hiệu lực 1/1/2026 được xác nhận chéo (C); thiếu cân nhắc ân hạn 5 năm cho doanh nghiệp nhỏ (Điều 41 NĐ 356, C). Mức vi phạm vẫn C."},
    {"finding": "F-S3-10", "verdict": "partial", "severity_adjusted": null, "exclude_from_gate": false, "reason": "Nhãn nút hứa nhiều hơn, nhưng màn đích tự ghi 'không dựa trên check-in'; nhóm G19."}
  ],
  "duplicate_groups": [
    ["F-S3-03", "F-T2-07", "F-T2-08"],
    ["F-S3-04", "F-S4-12", "F-T2-05"],
    ["F-O1-08", "F-S4-13", "F-T2-11", "F-O1-09", "F-O1-17"],
    ["F-T1-10", "F-T2-10", "F-O1-11"],
    ["F-P4-staff-10", "F-O1-14", "F-S2-14", "F-P2-08", "F-P4-staff-11"],
    ["F-O1-07", "F-S4-14", "F-T1-16", "F-S4-15"],
    ["F-P2-02", "F-S1-22", "F-S2-07", "F-S2-09"],
    ["F-S3-01", "F-S3-02", "F-P1-02", "F-P3-11", "F-P2-07", "F-S3-19", "F-P4-staff-03"],
    ["F-S3-06", "F-P3-11", "F-P2-07"],
    ["F-S1-26", "F-S3-18", "F-S4-07", "F-T1-14", "F-O1-18"],
    ["F-P1-01", "F-S3-07", "F-S4-11", "F-S3-20"],
    ["F-P2-04", "F-S1-10", "F-S2-18", "F-S1-13"],
    ["F-S1-16", "F-T1-13", "F-T1-07", "F-P1-05"],
    ["F-S1-15", "F-S3-13", "F-P1-05"],
    ["F-S3-05", "F-O1-13"],
    ["F-P2-12", "F-S3-10"],
    ["F-P3-06", "F-S5-04", "F-S4-16"],
    ["F-S4-09", "F-S4-10", "F-S5-07"],
    ["F-S5-01", "F-S3-08", "F-S5-08"],
    ["F-P1-03", "F-S1-11"],
    ["F-P1-06", "F-S1-17"],
    ["F-P1-04", "F-P2-06", "F-S1-27"],
    ["F-P4-staff-01", "F-P4-staff-04"],
    ["F-P3-05", "F-P3-08"],
    ["F-T2-16", "F-T2-17"]
  ],
  "bias_flags": [
    {"type": "decision_as_defect", "agents": ["P1-newcomer", "S5-market"], "evidence": "F-P1-01 (chữ màn chào đã chốt, PLAN.md:55) ghi gap S1; F-P1-02 (nhãn 'chưa dùng AI' theo PRODUCT_DECISIONS.md:10) ghi defect; F-S5-01 (phạm vi nội dung 1.0 do Owner chốt) ghi gap S1."},
    {"type": "severity_inflated", "agents": ["P1-newcomer", "S3-copy", "S5-market"], "evidence": "F-P1-01, F-S3-01, F-S3-05, F-S5-01, F-S5-02 xếp S1 khi có đường vòng hoặc hệ quả chỉ là suy luận C; agent khác xếp cùng vấn đề S2."},
    {"type": "severity_inconsistent_same_issue", "agents": ["T1-perf-compat", "T2-security-privacy", "O1-ops-launch", "P2-cautious", "S2-a11y", "S1-ui-brand"], "evidence": "Cổng CI: T1 S2 / T2, O1 S1. Chữ nhỏ: P2 S1 / S1, S2 S2."},
    {"type": "c_evidence_for_s1", "agents": ["S5-market"], "evidence": "F-S5-03 là S1 chỉ dựa trên trích tìm kiếm (C)."},
    {"type": "beyond_evidence_scope", "agents": ["S3-copy", "S1-ui-brand", "P2-cautious"], "evidence": "Manifest nội dung/bài đọc ở *.supabase.co bị chặn, nên 'live' về danh mục là gói đóng sẵn; S3 ghi live khớp local chữ-theo-chữ và F-S3-09. P2 và S1 ghi K-and-closed go mà không kiểm bản Android 1.0.7."},
    {"type": "own_evidence_contradicts_claim", "agents": ["S1-ui-brand"], "evidence": "F-S1-24 trích assets/S1-ui-brand/live390-welcome.png làm bằng chứng chip VI / EN*, nhưng ảnh đó không có chip."},
    {"type": "independence_disclosure", "agents": ["S1-ui-brand", "S3-copy"], "evidence": "S3 tự ghi việc grep in 2 dòng từ P1 (đồng thuận vẫn đứng nhờ S4/S1). S1 không ghi trong báo cáo việc thấy tên tệp ở assets/S4 (ảnh hưởng không đáng kể)."},
    {"type": "scored_while_not_run", "agents": ["P2-cautious", "S2-a11y", "P4-staff"], "evidence": "P2 T6 và S2 'Video và phương tiện' = 2.0 khi phụ đề thật CHƯA CHẠY; P4 T2–T5 = 3.0–3.5 chỉ bằng đọc mã."},
    {"type": "grade_external_as_B", "agents": ["O1-ops-launch"], "evidence": "F-O1-09 chỉ dựa trên tài liệu Supabase bên ngoài, xếp B; CHARTER mục 3 coi nguồn ngoài là C."},
    {"type": "missing_balancing_fact", "agents": ["T2-security-privacy"], "evidence": "F-T2-09 không nêu ân hạn 5 năm cho doanh nghiệp nhỏ/khởi nghiệp ở Điều 41 NĐ 356/2025 (C, trích tìm kiếm)."}
  ],
  "conflicts": [
    {"findings": ["F-S1-24", "F-S2-13", "F-S3-24"], "resolved": true},
    {"findings": ["F-P2-04", "F-S1-10", "F-S2-04"], "resolved": true},
    {"findings": ["F-P2-02", "F-S2-07", "F-S2-09", "F-S1-22"], "resolved": false},
    {"findings": ["F-T1-10", "F-T2-10", "F-O1-11"], "resolved": false},
    {"findings": ["PLAN.md:59", "PLAN.md:66"], "resolved": true},
    {"findings": ["channel_view K-and-closed P2/S1/S5 go", "F-O1-07", "F-S4-14", "F-T1-16"], "resolved": true},
    {"findings": ["F-S5-08", "bản giao việc 2–2,5 phút"], "resolved": true},
    {"findings": ["F-S3-10", "F-P2-12"], "resolved": true},
    {"findings": ["F-S4-03", "F-T1-03", "F-T1-05", "F-T1-06"], "resolved": true},
    {"findings": ["F-P2-01 S1", "ý kiến P2: Owner có thể nâng S0"], "resolved": false}
  ],
  "coverage_gaps": [
    "Danh mục nội dung thật trên live (manifest Supabase bị chặn): Khám phá, nhãn thẩm định, tên giảng viên, bài đọc",
    "Xem trọn một bài video (YouTube bị chặn): bước 3 của luồng chính chưa ai chạy",
    "Trình duyệt nhúng Zalo/Facebook/Messenger",
    "WebKit/Safari, kể cả giả lập; iOS 15 thật",
    "Đăng ký, đồng ý, đồng bộ, xóa tài khoản đầu cuối; thư Resend; giới hạn 429",
    "Bản Android 1.0.7 mà tester đang dùng",
    "Chia sẻ qua share sheet và xem trước thật trên Zalo/Facebook",
    "Thêm vào màn hình chính / PWA và đường quay lại",
    "Chế độ tối hệ điều hành trong app; độ sáng ngoài trời",
    "Thử với người dùng thật N1/N2 (mọi 'bỏ đi hàng loạt' là suy luận)",
    "Văn bản gốc Luật 75/2025/QH15, 91/2025/QH15, NĐ 356/2025"
  ],
  "report_reliability": {"P1-newcomer": "B", "P2-cautious": "A", "P3-regular": "B", "P4-staff": "B", "S1-ui-brand": "B", "S2-a11y": "A", "S3-copy": "B", "S4-funnel": "A", "S5-market": "B", "T1-perf-compat": "A", "T2-security-privacy": "A", "O1-ops-launch": "B"},
  "gate_notes": {"raw_findings": 209, "raw_S1": 24, "distinct_S1_groups_after_audit": 10, "S1_groups_android_only": ["G3 Data safety", "G7 Closed testing 1.0.7"], "S0": 0, "main_flow_median": 3.0, "main_flow_caveat": "bước xem trọn bài chưa ai chạy được"},
  "not_run": ["Phát video YouTube", "Manifest danh mục từ Supabase", "Đăng nhập/đồng ý thật", "Gửi Góp ý", "Android/iOS thật", "WebKit", "Tái đo LCP", "Bảng điều khiển Vercel/Supabase/Play", "Văn bản gốc của luật"]
}
```
