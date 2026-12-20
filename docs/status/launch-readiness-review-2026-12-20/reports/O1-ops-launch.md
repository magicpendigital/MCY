# O1-ops-launch — Báo cáo vận hành, phát hành, hỗ trợ, nguồn nội dung (20/12/2026)

- **Vai:** O1-ops-launch (Sonnet 5.5, effort high). Đánh giá khả năng vận hành khi có người dùng thật, đứng trên góc nhìn N1–N4 và 3 kênh K-web, K-and-closed, K-and-prod (K-ios chỉ ghi nhận, không chấm).
- **Giả định:** Owner là một người; quyết định 17/12 (đóng băng tính năng đến hết M1) và 19/12 (hoãn Pro/sao lưu đến khi ≥ 1000 người/ngày) là cố định, báo cáo không phê phán chúng, chỉ nêu hệ quả có bằng chứng.
- **Phạm vi bằng chứng:** chỉ đọc repo (`PLAN.md`, `plans/active/` 3 kế hoạch, `docs/release/`, `docs/status/CONTENT_ELIGIBILITY_2026-12-18.md`, `src/feedback/`, `public/*.html`, `scripts/play-release.ps1`, `scripts/check-plan.mjs`); đọc trang công khai (HTTP header); tài liệu chính thức Supabase qua công cụ `search_docs` (truy cập 20/12/2026). Không đọc `reports/` của agent khác.
- **Công cụ:** Read, Grep, Bash (chỉ `curl -I`, `node scripts/check-plan.mjs`, `git log`), Supabase docs MCP, WebFetch.
- **CHƯA CHẠY:** build RC1, `play-release.ps1 -DryRun`, `npm run check:ios15`, CI, mọi thao tác ghi lên Supabase/Vercel/Play, đọc Dashboard Supabase/Vercel/Resend/Play (không có quyền và không được phép), kiểm trạng thái thật của nội dung trên staging, thiết bị thật.
- **Không tìm thấy nguồn (host bị chặn trong phiên: supabase.com/pricing, resend.com, vercel.com, support.google.com):** giới hạn gói Resend, giới hạn/điều khoản thương mại gói Vercel, quy tắc 12 tester × 14 ngày từ phía Google. Quy tắc 12×14 chỉ có nguồn nội bộ `docs/release/ANDROID_PLAY_RELEASE.md:50`. Muốn xác minh cần cho phép 4 host này trong cấu hình mạng của phiên.

---

## 1. Bảng sẵn sàng vận hành theo kênh

Thang 0–4 theo CHARTER. "Điều kiện" = việc phải xong để kênh chạy được. Đây là đánh giá vận hành, không phải đánh giá giao diện.

| Hạng mục | K-web | K-and-closed | K-and-prod |
|---|---|---|---|
| Có thể dùng ngay không | Có: trang trả HTTP 200, 3 trang pháp lý trả 200 (A) | Chưa: RC1 (versionCode 10 / 1.0.8) chưa dựng, chưa tải lên; liên kết tham gia "chưa có bản tải lên" (B) | Chưa: đồng hồ 14 ngày chưa bắt đầu (B) |
| Điều kiện then chốt | Xác nhận gói Vercel/điều khoản thương mại (CHƯA XÁC NHẬN); quyết định mô hình triển khai (F-O1-11) | Owner chạy script RC1 (mật khẩu khóa tải lên), tuyển đủ ≥ 12 tester (hiện ~2) (F-O1-07) | Đủ 14 ngày × 12 tester; B1 xong; reset khóa tải lên; cập nhật Data safety; nội dung 1.0 (F-O1-07, 08, 14) |
| Sao lưu/khôi phục | Dữ liệu ở staging Free: không có bản sao tải về được (F-O1-08) | Như K-web | Như K-web; kế hoạch B1 tự nói "không có bản sao dùng được = không xóa, không mở công khai" |
| Hỗ trợ | 1 Gmail + góp ý trong app, không hứa trả lời (F-O1-13) | Như K-web, thêm danh sách tester do Owner thêm tay | Như K-web, cộng hỏi đáp trên Play |
| Giám sát sự cố | Không có (F-O1-12) | Play vitals (C, chưa xác nhận) | Play vitals (C) |
| Tải | Manifest nội dung tĩnh ~8 KB, nhẹ (F-O1-05); email xác thực là cổ chai (F-O1-10) | Nhỏ (≤ vài chục người) | Chưa đo |
| **channel_view** | **conditional** | **conditional** | **not_ready** |

Ghi chú về K-and-prod: `not_ready` ở đây là hệ quả sự kiện (kênh chưa thể tồn tại trước khi đủ 14 ngày), không phải kết quả áp quy tắc S0 máy móc của CHARTER mục 9. Điều phối viên có thể xếp lại theo ngưỡng của mình. Với K-and-closed, `conditional` nghĩa là phần phát hành đã có công cụ sẵn sàng; điều kiện là hai việc của Owner (chạy RC1, tuyển tester).

---

## 2. Bản đồ phụ thuộc Owner (đếm từ `PLAN.md` mục 3)

Quan sát (B): bảng chờ Owner có **9 dòng**: #1 tuyển 15–20 tester (từ 17/12); #4 Owner Day #1 (30 phút, khi có RC1); #7 Owner Day #2 (60 phút, sau P2); #8 reset khóa tải lên + cập nhật Data safety (30 phút, từ 3/12); #10a chạy script RC1 (15 phút, từ 18/12); #10d nội dung 1.0: quyền/phụ đề/chuyên gia cho 15 clip + quyết định 15 hay 38 (4–5 giờ, từ 18/12); #10e xem Dashboard B1 (30 phút, từ 18/12); #21 phiếu danh sách dừng cho reviewer trước 27/12 (30 phút, từ 18/12); #24 lớp trực tuyến (60 phút, từ 18/12).

| Chỉ số | Giá trị | Cách tính |
|---|---|---|
| Số dòng chờ Owner | 9 | đếm bảng mục 3 |
| Tổng thời gian Owner đã khai | khoảng 8,25–9,25 giờ, chưa tính #1 | cộng các số trong bảng (30+60+30+15+4–5 giờ+30+30+60 phút) |
| Mục chờ lâu nhất | #8: 17 ngày (từ 3/12 đến 20/12) | ngày ghi trong PLAN |
| Mục chờ ≥ 2 ngày | 8/9 | các mục từ 17–18/12 |
| Việc của Owner ngoài bảng | ít nhất 6 nhóm: văn bản đồng ý A/B, Q1–Q12 của Play, đóng 12 kế hoạch, ký quyền riêng tư 0.8, bước MFA cho Owner (`STAFF_MFA_OWNER_STEPS.vi.md`), danh sách thiết bị 15 dòng (~53 phút) | đọc PLAN, `PLAY_LISTING_PRODUCTION_1_0.vi.md:306-317`, `RC1_DEVICE_TEST_LIST.vi.md` |
| Trần do kế hoạch đặt | Owner Day ≤ 30 phút/tuần, ≤ 10 mục chờ (`2026-12-17-master-roadmap-to-launch.md` 8.3) | tài liệu kế hoạch |

Phân tích (diễn giải): 9 dòng nằm dưới trần 10 mục, nhưng riêng #10d (4–5 giờ) lớn hơn nhiều lần trần "30 phút/tuần" của Owner Day; ước lượng của #4 (30 phút) khác với danh sách thiết bị (~53 phút) và `RC1_SCOPE.vi.md` (45 phút). Nghẽn có bằng chứng nằm ở ba chỗ: (1) #10a và #1 chặn đường găng; (2) #10d dài nhất; (3) #8 chờ lâu nhất nhưng chỉ chặn Production, không chặn Closed testing.

Ghi nhận: việc chờ Owner được liệt kê minh bạch, có thời lượng và ngày bắt đầu; đây là điểm mạnh của quy trình (F-O1-02, F-O1-03).

Điểm đơn lẻ gây thất bại (single point of failure), ghi nhận từ tài liệu, các mục có mô tả "CHƯA XÁC NHẬN" chưa kiểm được trên Dashboard:
- Mật khẩu khóa tải lên: chỉ Owner gõ; mật khẩu từng xuất hiện trong chat, cần reset trước Production.
- Tài khoản nhà phát triển Play là cá nhân (Tuyên Trịnh); chủ sở hữu thứ hai trên Play, Supabase, Vercel: CHƯA XÁC NHẬN.
- Owner dự phòng chỉ tồn tại cho workspace nhân viên (MFA hai thiết bị), chưa phải cho hạ tầng.
- Hai clip `gentle 01` và `10` là điểm đơn lẻ nội dung (clip dự phòng).

---

## 3. Rủi ro lịch

Dữ kiện (B): Closed testing cần ≥ 12 tester ở lại liên tục 14 ngày (`ANDROID_PLAY_RELEASE.md:50`, nguồn Google chưa xác minh được). Hiện ~2 tester; RC1 chưa tải lên nên chưa có liên kết cho tester. Tết 2027 khoảng 6/2/2027; Owner đã duyệt: nộp ngay khi đủ 14 ngày, phát hành trước 3/2 hoặc sau 15/2; kế hoạch B1 quy định không đổi backend 1–16/2 và các bước Owner phải xong trước 31/1.

Tính ngược/xuôi (số học thuần, T = ngày đồng hồ 14 ngày bắt đầu, tức khi đủ 12 tester đã vào):

| T (đủ 12 tester) | Đủ 14 ngày | Hệ quả với Tết (6/2) |
|---|---|---|
| 24/12 (mục tiêu kế hoạch) | 7/1 | Dư thời gian |
| 31/12 | 14/1 | Kịp, nằm trước 3/2 |
| 14/1 | 28/1 | Sát; nộp rồi chờ duyệt Play (thời gian duyệt: không tìm thấy nguồn) |
| 28/1 | 11/2 | Rơi vào Tết; theo quyết định Owner thì phát hành sau 15/2 |

Quan sát: tính đến 20/12 chưa có RC1 và mới ~2 tester, nên mục tiêu "12 tester trước 24/12" khó đạt được dựa trên bằng chứng hiện có (còn 4 ngày, RC1 chưa lên). Thực tế khả thi nằm ở hai dòng giữa. Quyết định "đạt 12 người" phụ thuộc chủ yếu vào việc tuyển (không phải vào code). Bộ công cụ tuyển đã có (`docs/release/tester-kit/`), nhưng mỗi tester phải được Owner thêm Gmail thủ công vào danh sách Play (B).

Khuyến nghị tóm tắt: xem F-O1-07.

---

## 4. Rủi ro hỗ trợ và sự cố

### 4.1 Hỗ trợ (người dùng hỏi/báo lỗi/xin xóa tài khoản thì đi đâu)
- Kênh duy nhất công khai: Gmail `magicpendigital@gmail.com` trong `privacy.html`, `terms.html`, `delete-account.html` (B). Xóa tài khoản: trong app hoặc qua email, xử lý trong 30 ngày.
- Góp ý trong app (`src/feedback/FeedbackScreen.tsx`, `src/i18n/feedback.ts`): khách cũng gửi được, giữ bản nháp khi offline, tối đa 1000 ký tự. Văn bản của app nói rõ "Owner đọc mọi góp ý nhưng không trả lời từng góp ý" và "Không dùng góp ý cho việc khẩn cấp hay sức khỏe". Lưu 12 tháng. Trong hàm feedback không có thông báo/email gửi cho Owner (grep không thấy); Owner phải mở `FeedbackOwnerPanel` trong workspace để đọc (B).
- Diễn giải: với N1/N3 mức này đủ trung thực và khớp lời hứa (không hứa quá). Với N2 (người đau mỏi), không có đường phản hồi cho báo cáo liên quan an toàn ngoài dòng "hỏi chuyên gia y tế"; không có cảnh báo cho Owner khi có góp ý mới (F-O1-13).

### 4.2 Giám sát và sự cố
- Không có báo lỗi sự cố tự động (grep sentry, crashlytics, uptime, statuspage, datadog, posthog không thấy gì; chỉ trùng chuỗi giả "sEntry" ở 3 tệp), không có theo dõi thời gian hoạt động, không có cảnh báo. `MEASURE_OFFER_OPEN=false` nên đo lường ẩn danh đang đóng. `docs/quality/KNOWN_INCIDENTS.md` là sổ tương thích (INC-001...), không phải quy trình xử lý sự cố (F-O1-12).
- Khôi phục: gói Free không có bản sao tải về được; Owner hoãn Pro/sao lưu (19/12). Tài liệu Supabase khuyến nghị dự án Free tự chạy `supabase db dump` định kỳ và giữ bản sao ngoài (F-O1-08).
- Dự án Free bị tạm dừng sau thời gian ít hoạt động (F-O1-09).

---

## 5. Tải và giới hạn gói (chỉ nêu có nguồn; truy cập 20/12/2026)

| Mục | Giá trị | Nguồn |
|---|---|---|
| Supabase Free: egress | 5 GB | https://supabase.com/docs/guides/platform/billing-on-supabase |
| Supabase Free: DB | 500 MB/dự án; MAU 50.000; storage 1 GB; Edge 500.000 lần gọi | cùng trang |
| Supabase Pro | 100k MAU, egress 250 GB, 2M lần gọi Edge, 8 GB đĩa | cùng trang |
| Tạm dừng dự án Free | sau khoảng 7 ngày ít hoạt động; email cảnh báo ~1 tuần trước; khôi phục trong 90 ngày; gói trả phí không bị tạm dừng | https://supabase.com/docs/guides/platform/free-project-pausing |
| Sao lưu | Free: không có bản sao tải về được; Pro giữ 7 ngày; PITR là tiện ích trả thêm (khoảng 100 USD/tháng cho 7 ngày); bản sao DB không gồm đối tượng Storage | https://supabase.com/docs/guides/platform/backups ; https://supabase.com/docs/guides/platform/manage-your-usage/point-in-time-recovery |
| Auth: SMTP riêng | mặc định 30 thư/giờ (chỉnh được); SMTP có sẵn không dùng cho Production; khuyên dùng hàng chờ/danh sách chờ trước đợt tăng | https://supabase.com/docs/guides/auth/auth-smtp ; https://supabase.com/docs/guides/deployment/going-into-prod |
| Resend: giới hạn gói | không tìm thấy nguồn | resend.com bị chặn trong phiên |
| Vercel: giới hạn/điều khoản gói | không tìm thấy nguồn | vercel.com bị chặn; công cụ docs trả kết quả không liên quan |
| Google Play 12×14 | chỉ có nguồn nội bộ | `docs/release/ANDROID_PLAY_RELEASE.md:50` |

Phép tính (số học thuần từ dữ liệu repo, có giả định): manifest nội dung công khai là tệp tĩnh `tests/fixtures/published-catalog-2026-12-12.json` ~8.031 byte (`src/courses/contentSnapshot.ts:24,168`); 5 GB ÷ 8 KB ≈ 600.000 lượt tải manifest, chưa tính ảnh và video (video nằm trên YouTube nên không tính vào egress Supabase). Con số này chỉ là cận trên thô, không phải dự báo.

Diễn giải: với vài trăm người, tải dữ liệu không phải điểm nghẽn có bằng chứng; điểm nghẽn có khả năng là **email xác thực** (30 thư/giờ nếu đúng cấu hình mặc định; cấu hình thực tế CHƯA XÁC NHẬN, B1 mục 17 #6) khi nhiều người cùng đăng ký sau một đợt truyền thông. Luồng khách không cần email nên N1 vẫn dùng được.

---

## 6. Nguồn nội dung

Quan sát (B): thư viện có 38 clip (22 phút 49 giây). Bộ tối thiểu cho 1.0: 15 clip (9 phút 4 giây); chương trình 7 ngày khoảng 8 phút. Theo `CONTENT_ELIGIBILITY_2026-12-18.md`, **0/38 clip đạt "ĐỦ"** (D1 quyền, D2 phụ đề, D3 chuyên gia duyệt, D4 Owner đã xem và duyệt) trong bằng chứng của repo. Owner có thể đã duyệt thêm trên staging mà repo không thấy được (CHƯA XÁC NHẬN). Giảng viên GV1 đã tạo thêm 11–13 video, chưa rõ tình trạng. Nếu bản chụp nội dung lỗi, app rơi về danh mục đóng gói sẵn gồm cả 38 clip chưa duyệt. Tài liệu tự mâu thuẫn: "49 video trong snapshot" so với "39 video + 2 khóa".

Diễn giải: người tập đều (N3) sẽ hết nội dung mới trong vòng khoảng một tuần với 9–23 phút video; bài dài hơn dự kiến quay 1/2027 (M2). Với N2, tình trạng "chuyên gia duyệt" của từng clip là điều kiện niềm tin; chưa có bằng chứng đã duyệt (F-O1-14).

---

## 7. Chất lượng tài liệu vận hành và nguy cơ bus factor

Quan sát (B), mâu thuẫn và quá hạn:
- `PLAN.md` dòng 54 nói `main` đã đẩy (a12b929, 20/12) nhưng dòng 62 nói `origin/main` = 6d28fd7, chưa đẩy; dòng 59 nói CI của `main` XANH nhưng dòng 66 (mục 5) nói "main đỏ do mirror"; tiêu đề ghi cập nhật 19/12 trong khi nội dung đi đến 20/12; kích thước 19.537 byte vượt quy tắc "≤ 18 KB" mà `check:plan` không kiểm (chỉ kiểm ≤ 200 dòng và ≤ 14 ngày).
- `RELEASE_RUNBOOK.md` đề ngày 2026-10-05, còn nói chuyển sang Pro (đã bị thay thế); `OWNER_PACKET.vi.md` có tiêu đề tiếng Anh và mẫu "BLOCKED".
- `2026-12-18-backend-b1-cutover.md` đầu tài liệu ghi "chờ duyệt" trong khi PLAN nói Owner đã trả lời 13 câu (18/12); mục Tiến độ 3 chưa tích.
- `RC1_SCOPE.vi.md` ghi "856 commit" so với 911 trong N7 của kế hoạch hoàn thành; `release-profile.json` có `targets` rỗng và 5 blocker; `RELEASE_LEDGER.md` dòng cuối #9 (1.0.7, 15/11).
- Có 44 kế hoạch trong `plans/active/`, 35 trong `backlog/`, 48 trong `done/`. `AGENTS.md` 20.699 byte: vượt mục tiêu ≤ 20 KB nhưng dưới giới hạn cứng 22 KB (kiểm thử đạt).
- Tương đương `npm run check:plan`: `node scripts/check-plan.mjs`: "Kiểm kế hoạch: đạt" (PASS, chạy 20/12).

Diễn giải: các mâu thuẫn trong `PLAN.md` có thể làm Owner/agent kế nhiệm đọc nhầm trạng thái thật (đẩy hay chưa, CI xanh hay đỏ). Không tìm thấy bằng chứng đã có hậu quả; rủi ro là nhầm lẫn trong lúc chuyển giao.

---

## 8. Điểm mạnh của quy trình (ghi nhận)

Quy trình nghiêm đã bảo vệ dự án ở những chỗ có bằng chứng: cổng phát hành đóng khi lỗi (script `play-release.ps1` kiểm 8 điều kiện trước khi chạm khóa: cây sạch, HEAD khớp commit và có trong `main`, CI xanh, versionCode tăng dần, `check:ios15`; có `-DryRun`; cấm `-SkipCiCheck` để đẩy bản đỏ), sổ phát hành, bản dựng từ bản xuất sạch; trạng thái báo cáo trung thực, `check:plan` đạt; bộ công cụ cho Owner cụ thể (tuyển tester theo từng kênh, bảng theo dõi P01–P20, 1 trang các bước RC1, danh sách thiết bị, bảng nhiệm vụ 15 clip, lịch lùi B1 có cảnh báo Tết); trang pháp lý công khai trả 200 và đường xóa tài khoản trong app; manifest nội dung tĩnh nhẹ; góp ý trong app tôn trọng khách và thận trọng về sức khỏe. Chi tiết ở F-O1-01 đến F-O1-06.

---

## 9. Đề xuất tối ưu vận hành

Mọi đề xuất giữ nguyên quy tắc an toàn trong AGENTS.md (không sửa bản "đã chốt", không đẩy/triển khai/ghi dữ liệu thật nếu chưa có yêu cầu của Owner). Việc nào chạm thao tác live ghi rõ "cần Owner cho phép".

**A. Làm ngay, không đổi code**
1. Đặt lịch `supabase db dump` định kỳ + sao chép ngoài các đối tượng Storage (cần Owner cho phép đọc live; tài liệu Supabase khuyến nghị cho dự án Free). Có thể giảm F-O1-08 (xem đánh giá lại ở mục severity).
2. Thẻ sự cố một trang: ai làm gì khi trang/ứng dụng sập, email không đến, dự án bị tạm dừng; gồm các liên kết Dashboard và cách khôi phục từ tạm dừng (F-O1-09, F-O1-12).
3. Quy trình đọc góp ý: một giờ cố định mỗi ngày trong giai đoạn Closed testing; quy ước phân loại (lỗi, xin xóa, an toàn); ghi vào `PLAN.md` hoặc sổ tay (F-O1-13).
4. Gộp một bảng việc Owner duy nhất (hiện rải trong PLAN mục 3, Q1–Q12, danh sách thiết bị, MFA) và thống nhất ước lượng thời gian (F-O1-15).
5. Lịch Tết: đánh dấu 3/2 (hạn phát hành trước Tết), 15/2, 31/1 (hạn bước Owner), 1–16/2 (không đổi backend).
6. Xác nhận trong Dashboard giới hạn Auth và gói Resend/Vercel (B1 mục 17 #6) và ghi kết quả vào kế hoạch (F-O1-10, F-O1-19).
7. Theo dõi email cảnh báo tạm dừng dự án Free; đặt người nhận phụ (F-O1-09).
8. Nhóm Google Group cho tester (mức C: cần xác nhận với Play) để Owner không phải thêm Gmail từng người (F-O1-07).
9. Sửa các mâu thuẫn tài liệu trong `PLAN.md` và các tệp cũ (F-O1-16); đây là sửa tài liệu, cần kế hoạch một dòng theo AGENTS.md.

**B. Cần kế hoạch**
1. Nhánh phát hành cho web (B1 mục 12.9: chuyển nhanh `production`) để quảng cáo không trỏ vào bản Preview thay đổi theo mỗi lần đẩy (F-O1-11); chạm quy trình triển khai nên cần Owner duyệt.
2. Thông báo cho Owner khi có góp ý mới (email hoặc bảng điều khiển), cần thiết kế đã được duyệt theo cổng thiết kế (F-O1-13).
3. Công cụ báo lỗi/giám sát thời gian hoạt động (F-O1-12); chạm quyền riêng tư và Data safety nên cần xem xét riêng.
4. Danh mục đóng gói sẵn chỉ chứa 15 clip đã duyệt để lối rơi dự phòng không hiện 38 clip chưa duyệt (F-O1-14).

**C. Sau M1**
1. Pro và sao lưu theo ngưỡng Owner đã đặt (≥ 1000 người/ngày), cùng thử khôi phục thật (F-O1-08).
2. Phân tích sử dụng, mở đo lường ẩn danh có đồng ý.
3. Bài dài hơn (M2, quay 1/2027) và lộ trình giữ chân sau tuần đầu (F-O1-14).
4. Chủ sở hữu thứ hai cho hạ tầng (Supabase/Vercel/Play) (F-O1-15).

---

## 10. Phát hiện chi tiết

**Điểm mạnh**

- **F-O1-01 (strength, B)** Cổng phát hành đóng khi lỗi. Quan sát: `scripts/play-release.ps1:12-17,95-96,151-163` kiểm cây sạch, HEAD thuộc `main`, CI xanh, versionCode, `check:ios15`, cây vẫn sạch; `-SkipCiCheck` bị ghi lại cảnh báo; có bài kiểm `tests/play-release-preconditions.test.mjs`. Diễn giải: giảm hẳn nguy cơ đẩy bản hỏng lên Play. Khuyến nghị: giữ nguyên.
- **F-O1-02 (strength, A)** Kỷ luật trạng thái trung thực: `node scripts/check-plan.mjs` đạt (20/12); bảng chờ Owner có ngày và thời lượng. Giữ nguyên.
- **F-O1-03 (strength, B)** Bộ công cụ cụ thể cho Owner: `tester-kit/`, `OWNER_PACKET.vi.md`, `RC1_DEVICE_TEST_LIST.vi.md`, `MIN_15_CLIPS_OWNER_TASKS.vi.md`, lịch lùi B1 mục 18 có kịch bản A–D và quy tắc Tết.
- **F-O1-04 (strength, A)** Trang `privacy.html`, `terms.html`, `delete-account.html` trả HTTP 200 trên tên miền thật (đo 20/12/2026 13:57–13:59 UTC; xem `reports/assets/O1-ops-launch/live-headers.txt`); đường xóa tài khoản có trong app. Đáp ứng điều kiện kênh công khai.
- **F-O1-05 (strength, B)** Manifest nội dung tĩnh ~8 KB trong Storage, không gọi Edge cho mỗi lần mở app (`src/courses/contentSnapshot.ts:24,168`); tải mỗi lượt thăm thấp.
- **F-O1-06 (strength, B)** Góp ý trong app: khách gửi được, giữ bản nháp offline, lời hứa không vượt khả năng ("không trả lời từng góp ý"), nhắc không dùng cho việc khẩn cấp/sức khỏe.

**Khoảng trống, lỗi, rủi ro quyết định**

- **F-O1-07 (gap, S1, B, cần Owner)** Đường găng Closed testing. Quan sát: ~2 tester, RC1 chưa dựng/tải lên, đồng hồ 14 ngày chưa chạy (`PLAN.md` mục 3 #1, #10a). Diễn giải: mục tiêu "12 tester trước 24/12" chưa khả thi dựa trên bằng chứng; kịch bản T=31/12 → 14/1; T=14/1 → 28/1; T=28/1 → 11/2 (rơi vào Tết). Khuyến nghị: Owner chạy script RC1 sớm nhất có thể (15 phút), đo số tester mỗi vài ngày, cân nhắc nhóm Google Group; chốt trước 31/12 quyết định "lỡ nhịp Tết" theo kịch bản đã duyệt. Effort: S (công của Owner) / M (tuyển).
- **F-O1-08 (decision-risk, S1, B, cần Owner)** Sao lưu/khôi phục. Quan sát: gói Free không có bản sao tải về được, chỉ khuyên tự `db dump` (tài liệu Supabase, truy cập 20/12/2026); Owner hoãn Pro/sao lưu (19/12); B1 mục 11 tự nêu "không có bản sao dùng được = không xóa, không mở công khai"; RTO/RPO chưa có số (B1 mục 16). Diễn giải: đây là quyết định có chủ đích; hệ quả có bằng chứng là không có đường khôi phục thật và các bước B1 phụ thuộc sao lưu/xóa không thể thực hiện. Với K-and-closed (người dùng ít, dữ liệu tự khai) rủi ro thấp; với K-and-prod là S1. Điều phối viên có thể xếp lại S0 cho K-and-prod nếu coi "không bản sao" là điều kiện chặn theo kế hoạch B1. Khuyến nghị: lịch `db dump` tự động + bản sao Storage ngoài hệ thống (không tốn gói Pro), diễn tập một lần khôi phục; đánh dấu `decision-risk`, không đề xuất đổi quyết định hoãn Pro.
- **F-O1-09 (gap, S2, B)** Dự án Free có thể bị tạm dừng sau ~7 ngày ít hoạt động (docs, truy cập 20/12). Tết, Owner vắng, nguy cơ rơi vào. Khuyến nghị: thẻ sự cố (cách khôi phục, trong 90 ngày), người nhận email cảnh báo phụ. Effort S.
- **F-O1-10 (gap, S2; S1 nếu truyền thông kêu gọi đăng ký hàng loạt, B/C)** Thông lượng email xác thực. Quan sát: SMTP riêng mặc định 30 thư/giờ (docs); cấu hình thực tế CHƯA XÁC NHẬN (B1 mục 17 #6); sự cố thật ghi 11/10 với SMTP có sẵn (`over_email_send_rate_limit`); giới hạn Resend không tìm thấy nguồn. Diễn giải: đăng ký chỉ bằng mã email, nên một đợt truyền thông có thể chặn N3 đăng ký; N1 dùng khách không bị ảnh hưởng. Khuyến nghị: xác nhận trong Dashboard; nếu cần, nâng giới hạn Auth hoặc điều tiết nhịp truyền thông. Effort S.
- **F-O1-11 (decision-risk, S1, B, cần Owner)** Mô hình triển khai web. Quan sát: mỗi lần đẩy lên `main` cập nhật `motchutyoga.magicpendigital.com` (AGENTS.md; header `last-modified` 20/12 13:56 UTC cho thấy vừa triển khai, grade A); Vercel Production chưa được nâng; B1 mục 12.9 đề xuất chuyển nhanh nhánh `production`; gói Vercel và điều khoản thương mại CHƯA XÁC NHẬN. Diễn giải: nếu quảng cáo trỏ vào tên miền này thì mọi lần đẩy sẽ đổi trải nghiệm người đang xem và có thể làm hỏng liên kết đã chia sẻ; không có điểm dừng hay đường lùi nhanh được ghi trong tài liệu đã đọc. Khuyến nghị: trước truyền thông, chốt nhánh phát hành hoặc quy tắc "không đẩy trong cửa sổ chiến dịch". Đây là thay đổi quy trình đã chốt, chỉ đề xuất Owner cân nhắc. Effort M.
- **F-O1-12 (gap, S2, B)** Không giám sát, không cảnh báo, không quy trình sự cố. Khuyến nghị: thẻ sự cố một trang (làm ngay) và đánh giá công cụ báo lỗi theo kế hoạch riêng. Effort S/M.
- **F-O1-13 (gap, S2, B, cần Owner)** Kênh hỗ trợ. Quan sát: một Gmail; góp ý trong app không thông báo cho Owner, không hứa trả lời; N2 báo vấn đề an toàn không có đường phản hồi riêng. Khuyến nghị: thói quen đọc góp ý hằng ngày trong Closed testing, ghi thời gian xử lý mục tiêu trong tài liệu hỗ trợ (đề xuất con số do Owner quyết, không do báo cáo này bịa), cân nhắc thông báo email cho Owner. Không đổi nội dung "đã chốt". Effort S/M.
- **F-O1-14 (gap, S1, B, cần Owner)** Nội dung cho 1.0. Quan sát: 0/38 "ĐỦ" theo repo (staging có thể khác), Owner mất 4–5 giờ cho #10d; lối rơi hiện cả 38 clip chưa duyệt; chỉ ~9 phút bộ tối thiểu, ~23 phút toàn thư viện; hai clip là điểm đơn lẻ. Diễn giải: rủi ro uy tín với N2 (nội dung chưa chuyên gia duyệt) và giữ chân N3 sau tuần đầu. Khuyến nghị: Owner chốt 15 hay 38 sớm; danh mục đóng gói chỉ gồm clip đã duyệt; ghi rõ cho N3 rằng bài mới đến vào M2. Effort L (công Owner).
- **F-O1-15 (gap, S2, B, cần Owner)** Nghẽn Owner và bus factor: 9 dòng chờ, ~8,25–9,25 giờ, chờ lâu nhất 17 ngày; hạ tầng chỉ một người; ước lượng thời gian không thống nhất giữa các tài liệu. Khuyến nghị: gộp một bảng, chủ sở hữu thứ hai cho hạ tầng (sau M1). Effort S/M.
- **F-O1-16 (defect, S2, B)** Mâu thuẫn tài liệu vận hành (mục 7). Khuyến nghị: sửa `PLAN.md` dòng 54/62 và 59/66, quy tắc kích thước; cập nhật tiêu đề B1, `RELEASE_RUNBOOK.md`, `OWNER_PACKET.vi.md`, `RC1_SCOPE.vi.md`. Effort S.
- **F-O1-17 (defect, S3, B)** `public/delete-account.html` nhắc "bản sao lưu của nhà cung cấp hạ tầng" trong khi gói Free không có bản sao tải về được. Khuyến nghị: Owner rà soát lời văn pháp lý (đây là nội dung pháp lý do Owner chịu trách nhiệm, không sửa thay). Effort S.
- **F-O1-18 (gap, S3, A)** `/robots.txt` và đường dẫn bất kỳ trả 404 (đo 20/12). Với app SPA có thể chấp nhận được; chỉ ghi nhận cho việc truyền thông có tìm kiếm. Effort S.
- **F-O1-19 (gap, S2, C)** Giới hạn Resend, Vercel và quy tắc Google 12×14 chưa xác minh được nguồn chính thức. Khuyến nghị: cho phép 4 host trong phiên hoặc Owner đọc Dashboard và ghi vào kế hoạch. Effort S.

---

## 11. Điểm theo tiêu chí (thang 0–4)

| Tiêu chí | Điểm | Lý do ngắn | Finding |
|---|---|---|---|
| Đường găng và rủi ro lịch | 1,5 | RC1 chưa lên, ~2/12 tester, Tết | F-O1-07 |
| Năng lực phát hành (công cụ, cổng) | 3,5 | Cổng đóng khi lỗi, bộ công cụ Owner cụ thể; phụ thuộc người gõ mật khẩu | F-O1-01, 03 |
| Phụ thuộc Owner / bus factor | 2 | 9 dòng, 8,25–9,25 giờ, hạ tầng một người | F-O1-15 |
| Hỗ trợ | 2 | Một Gmail, góp ý có nhưng không cảnh báo | F-O1-06, 13 |
| Giám sát và ứng phó sự cố | 1,5 | Không có cảnh báo, không sao lưu tải về, không quy trình | F-O1-08, 09, 12 |
| Nguồn nội dung | 1,5 | 0/38 ĐỦ theo repo; ~9–23 phút | F-O1-14 |
| Tải và giới hạn | 2,5 | Manifest nhẹ; email là cổ chai; nguồn Resend/Vercel thiếu (mức C) | F-O1-05, 10, 19 |
| Chất lượng tài liệu vận hành | 2,5 | Kỷ luật tốt, nhưng có mâu thuẫn | F-O1-02, 16 |

---

```json
{
  "agent": "O1-ops-launch",
  "model": "sonnet",
  "evidence_scope": "Đọc repo (PLAN.md, 3 kế hoạch active, docs/release, CONTENT_ELIGIBILITY, src/feedback, public/*.html, scripts/play-release.ps1, check-plan.mjs), curl -I trang công khai 20/12/2026, tài liệu Supabase qua search_docs. Không đọc Dashboard hay ghi dữ liệu thật. Resend, Vercel, Google Play 12x14: không tìm thấy nguồn do host bị chặn.",
  "scores": {
    "duong_gang_va_lich": {"score": 1.5, "evidence": ["F-O1-07"]},
    "nang_luc_phat_hanh": {"score": 3.5, "evidence": ["F-O1-01", "F-O1-03"]},
    "phu_thuoc_owner_bus_factor": {"score": 2, "evidence": ["F-O1-15"]},
    "ho_tro": {"score": 2, "evidence": ["F-O1-06", "F-O1-13"]},
    "giam_sat_va_su_co": {"score": 1.5, "evidence": ["F-O1-08", "F-O1-09", "F-O1-12"]},
    "nguon_noi_dung": {"score": 1.5, "evidence": ["F-O1-14"]},
    "tai_va_gioi_han": {"score": 2.5, "evidence": ["F-O1-05", "F-O1-10", "F-O1-19"]},
    "chat_luong_tai_lieu_van_hanh": {"score": 2.5, "evidence": ["F-O1-02", "F-O1-16"]}
  },
  "channel_view": {
    "K-web": "conditional",
    "K-and-closed": "conditional",
    "K-and-prod": "not_ready"
  },
  "findings": [
    {"id": "F-O1-01", "title": "Cổng phát hành đóng khi lỗi", "severity": "S3", "evidence_grade": "B", "affected": ["N4"], "type": "strength",
     "observation": "play-release.ps1 kiểm cây sạch, HEAD thuộc main, CI xanh, versionCode tăng, check:ios15 và cây sạch sau đó trước khi chạm khóa; có -DryRun và bài kiểm tĩnh.",
     "interpretation": "Giảm nguy cơ đẩy bản hỏng lên Play; quy trình nghiêm bảo vệ tốt dự án.",
     "recommendation": "Giữ nguyên.", "effort": "S", "needs_owner": false,
     "evidence": ["scripts/play-release.ps1:12-17", "scripts/play-release.ps1:95-96", "scripts/play-release.ps1:151-163", "tests/play-release-preconditions.test.mjs"]},
    {"id": "F-O1-02", "title": "Kỷ luật trạng thái trung thực, check:plan đạt", "severity": "S3", "evidence_grade": "A", "affected": ["N4"], "type": "strength",
     "observation": "node scripts/check-plan.mjs in 'Kiểm kế hoạch: đạt' ngày 20/12; bảng chờ Owner có ngày bắt đầu và thời lượng.",
     "interpretation": "Trạng thái và việc chờ Owner minh bạch, dễ đếm.",
     "recommendation": "Giữ nguyên.", "effort": "S", "needs_owner": false,
     "evidence": ["PLAN.md mục 3", "scripts/check-plan.mjs"]},
    {"id": "F-O1-03", "title": "Bộ công cụ cụ thể cho Owner", "severity": "S3", "evidence_grade": "B", "affected": ["N4"], "type": "strength",
     "observation": "Có tester-kit theo kênh, bảng theo dõi P01-P20, một trang bước RC1, danh sách thiết bị 15 dòng, bảng nhiệm vụ 15 clip, lịch lùi B1 có kịch bản Tết.",
     "interpretation": "Giảm công suy nghĩ cho Owner khi chạy các bước phát hành.",
     "recommendation": "Giữ; thống nhất ước lượng thời gian giữa các tài liệu.", "effort": "S", "needs_owner": false,
     "evidence": ["docs/release/tester-kit/kenh-tuyen-va-theo-doi.md", "docs/release/OWNER_PACKET.vi.md", "docs/release/RC1_DEVICE_TEST_LIST.vi.md", "docs/release/MIN_15_CLIPS_OWNER_TASKS.vi.md", "plans/active/2026-12-18-backend-b1-cutover.md mục 18"]},
    {"id": "F-O1-04", "title": "Trang pháp lý công khai hoạt động, có đường xóa tài khoản", "severity": "S3", "evidence_grade": "A", "affected": ["N1", "N2", "N3"], "type": "strength",
     "observation": "privacy.html, terms.html, delete-account.html trả HTTP 200 trên tên miền thật; xóa tài khoản trong app hoặc qua email trong 30 ngày.",
     "interpretation": "Đáp ứng điều kiện cơ bản để chạy kênh công khai.",
     "recommendation": "Giữ nguyên.", "effort": "S", "needs_owner": false,
     "evidence": ["reports/assets/O1-ops-launch/live-headers.txt", "public/privacy.html", "public/terms.html", "public/delete-account.html"]},
    {"id": "F-O1-05", "title": "Manifest nội dung tĩnh nhẹ, tải mỗi lượt thăm thấp", "severity": "S3", "evidence_grade": "B", "affected": ["N1", "N3"], "type": "strength",
     "observation": "Manifest công khai là tệp tĩnh khoảng 8 KB trong Storage, không gọi Edge cho mỗi lần mở app.",
     "interpretation": "Phép chia thô 5 GB / 8 KB cho cận trên khoảng 600.000 lượt tải manifest (chưa tính ảnh); không phải dự báo.",
     "recommendation": "Giữ; đo egress thật trong Closed testing.", "effort": "S", "needs_owner": false,
     "evidence": ["src/courses/contentSnapshot.ts:24", "src/courses/contentSnapshot.ts:168", "tests/fixtures/published-catalog-2026-12-12.json"]},
    {"id": "F-O1-06", "title": "Góp ý trong app thân thiện khách, trung thực về phản hồi", "severity": "S3", "evidence_grade": "B", "affected": ["N1", "N2", "N3"], "type": "strength",
     "observation": "Khách gửi được, giữ bản nháp offline, 1000 ký tự; văn bản nêu rõ không trả lời từng góp ý và không dùng cho việc khẩn cấp/sức khỏe.",
     "interpretation": "Không hứa quá khả năng; phù hợp với một Owner.",
     "recommendation": "Giữ nội dung đã chốt; bổ sung thói quen đọc (xem F-O1-13).", "effort": "S", "needs_owner": false,
     "evidence": ["src/feedback/FeedbackScreen.tsx", "src/i18n/feedback.ts"]},
    {"id": "F-O1-07", "title": "Đường găng Closed testing: RC1 chưa lên, ~2/12 tester, Tết", "severity": "S1", "evidence_grade": "B", "affected": ["N3", "N4"], "type": "gap",
     "observation": "Cần ≥ 12 tester x 14 ngày (nguồn nội bộ). Hiện ~2 tester; RC1 (versionCode 10 / 1.0.8) chưa dựng/tải lên; liên kết tham gia 'chưa có bản tải lên'. Owner đã duyệt nộp ngay khi đủ 14 ngày, phát hành trước 3/2 hoặc sau 15/2.",
     "interpretation": "Mục tiêu '12 tester trước 24/12' chưa khả thi trên bằng chứng. Kịch bản: T=31/12 -> 14/1; T=14/1 -> 28/1; T=28/1 -> 11/2 (Tết ~6/2).",
     "recommendation": "Owner chạy script RC1 sớm (15 phút), đo số tester vài ngày một lần, cân nhắc Google Group (mức C), chốt trước 31/12 phương án lỡ nhịp Tết theo kịch bản đã duyệt.", "effort": "M", "needs_owner": true,
     "evidence": ["PLAN.md mục 3 #1 #10a", "docs/release/ANDROID_PLAY_RELEASE.md:50", "docs/release/tester-kit/kenh-tuyen-va-theo-doi.md", "plans/active/2026-12-18-backend-b1-cutover.md mục 18"]},
    {"id": "F-O1-08", "title": "Không có đường sao lưu/khôi phục thật trên gói Free (đã hoãn Pro theo quyết định Owner)", "severity": "S1", "evidence_grade": "B", "affected": ["N1", "N2", "N3", "N4"], "type": "decision-risk",
     "observation": "Tài liệu Supabase: Free không có bản sao tải về được, khuyên tự db dump; Owner hoãn Pro/sao lưu đến >= 1000 người/ngày (19/12); B1 mục 11 nói không có bản sao dùng được thì không xóa, không mở công khai; RTO/RPO chưa có số.",
     "interpretation": "Quyết định có chủ đích; hệ quả có bằng chứng là không có khôi phục thật và các bước B1 phụ thuộc sao lưu/xóa không làm được. Thấp với Closed testing, S1 với K-and-prod; điều phối viên có thể xếp S0 cho K-and-prod nếu coi đó là điều kiện chặn của B1.",
     "recommendation": "Không đề xuất đổi quyết định hoãn Pro. Có thể làm ngay: lịch db dump tự động + bản sao Storage ngoài hệ thống (cần Owner cho phép đọc live), diễn tập khôi phục một lần.", "effort": "M", "needs_owner": true,
     "evidence": ["PLAN.md:54", "plans/active/2026-12-18-backend-b1-cutover.md mục 11 và 16", "https://supabase.com/docs/guides/platform/backups (truy cập 20/12/2026)"]},
    {"id": "F-O1-09", "title": "Dự án Free có thể bị tạm dừng khi ít hoạt động", "severity": "S2", "evidence_grade": "B", "affected": ["N1", "N2", "N3", "N4"], "type": "gap",
     "observation": "Tài liệu Supabase: Free bị tạm dừng sau khoảng 7 ngày ít hoạt động, email cảnh báo ~1 tuần trước, khôi phục trong 90 ngày; gói trả phí không bị tạm dừng.",
     "interpretation": "Tết và Owner vắng có thể làm trùng thời điểm; chưa có quy trình trong tài liệu đã đọc.",
     "recommendation": "Thẻ sự cố nêu cách khôi phục; người nhận email cảnh báo phụ.", "effort": "S", "needs_owner": true,
     "evidence": ["https://supabase.com/docs/guides/platform/free-project-pausing (truy cập 20/12/2026)"]},
    {"id": "F-O1-10", "title": "Thông lượng email xác thực khi truyền thông kéo nhiều người đăng ký", "severity": "S2", "evidence_grade": "B", "affected": ["N3", "N1"], "type": "gap",
     "observation": "Đăng ký chỉ bằng mã email; SMTP riêng mặc định 30 thư/giờ (docs); cấu hình thật CHƯA XÁC NHẬN (B1 mục 17 #6); giới hạn Resend không tìm thấy nguồn; sự cố thật 11/10 với SMTP có sẵn.",
     "interpretation": "Một đợt đăng ký tập trung có thể bị nghẽn; N1 dùng khách không phụ thuộc email. Thành S1 nếu chiến dịch kêu gọi đăng ký hàng loạt.",
     "recommendation": "Xác nhận giới hạn trong Dashboard; điều tiết nhịp truyền thông hoặc nâng giới hạn khi cần.", "effort": "S", "needs_owner": true,
     "evidence": ["https://supabase.com/docs/guides/auth/auth-smtp (truy cập 20/12/2026)", "docs/release/REVIEWER_ACCOUNT.vi.md:9", "plans/active/2026-12-18-backend-b1-cutover.md mục 17"]},
    {"id": "F-O1-11", "title": "Mỗi lần đẩy lên main thay đổi tên miền công khai, chưa có nhánh phát hành", "severity": "S1", "evidence_grade": "B", "affected": ["N1", "N2", "N3"], "type": "decision-risk",
     "observation": "Mỗi lần đẩy lên main cập nhật motchutyoga.magicpendigital.com (Vercel Preview); header last-modified 20/12/2026 13:56 UTC (A) cho thấy vừa triển khai; Production chưa nâng; B1 mục 12.9 đề xuất chuyển nhanh nhánh production; gói Vercel và điều khoản thương mại CHƯA XÁC NHẬN.",
     "interpretation": "Nếu quảng cáo trỏ vào tên miền này, mọi lần đẩy có thể đổi trải nghiệm của người đang xem; tài liệu đã đọc không nêu điểm dừng hoặc đường lùi nhanh cho web.",
     "recommendation": "Owner cân nhắc nhánh phát hành hoặc cửa sổ không đẩy trong chiến dịch (đây là quy trình đã chốt, chỉ đề xuất cân nhắc); xác nhận gói Vercel.", "effort": "M", "needs_owner": true,
     "evidence": ["AGENTS.md mục Branches", "reports/assets/O1-ops-launch/live-headers.txt", "plans/active/2026-12-18-backend-b1-cutover.md mục 12.9"]},
    {"id": "F-O1-12", "title": "Không có giám sát, cảnh báo hay quy trình xử lý sự cố", "severity": "S2", "evidence_grade": "B", "affected": ["N1", "N2", "N3", "N4"], "type": "gap",
     "observation": "Không có báo lỗi sự cố, theo dõi thời gian hoạt động hay cảnh báo trong mã và tài liệu; đo lường ẩn danh đóng (MEASURE_OFFER_OPEN=false); KNOWN_INCIDENTS.md là sổ tương thích, không phải quy trình ứng phó.",
     "interpretation": "Sự cố chỉ lộ ra khi người dùng báo hoặc khi Owner mở Dashboard; thời gian phát hiện không có số đo.",
     "recommendation": "Làm ngay: thẻ sự cố một trang. Cần kế hoạch: đánh giá công cụ báo lỗi/uptime (chạm quyền riêng tư và Data safety).", "effort": "M", "needs_owner": true,
     "evidence": ["docs/quality/KNOWN_INCIDENTS.md", "grep monitoring: không có công cụ trong src/, supabase/functions/, package.json"]},
    {"id": "F-O1-13", "title": "Kênh hỗ trợ: một Gmail, góp ý không có cảnh báo, báo cáo an toàn không có đường riêng", "severity": "S2", "evidence_grade": "B", "affected": ["N2", "N3", "N1"], "type": "gap",
     "observation": "Chỉ có Gmail công khai và góp ý trong app (Owner đọc trong workspace, không có thông báo, không hứa trả lời); thời gian phản hồi mục tiêu không được nêu.",
     "interpretation": "Với một Owner, mức hứa hiện nay trung thực; N2 báo vấn đề liên quan an toàn chỉ có lời nhắc hỏi chuyên gia y tế.",
     "recommendation": "Thói quen đọc góp ý hằng ngày trong Closed testing; Owner tự quyết thời gian phản hồi mục tiêu; cân nhắc thông báo cho Owner khi có góp ý mới qua cổng thiết kế. Không đổi văn bản đã chốt.", "effort": "M", "needs_owner": true,
     "evidence": ["src/feedback/FeedbackScreen.tsx", "src/i18n/feedback.ts", "public/privacy.html"]},
    {"id": "F-O1-14", "title": "Nội dung cho 1.0: 0/38 ĐỦ theo repo, chỉ ~9-23 phút, lối rơi hiện clip chưa duyệt", "severity": "S1", "evidence_grade": "B", "affected": ["N2", "N3", "N1", "N4"], "type": "gap",
     "observation": "0/38 clip đạt D1-D4 trong bằng chứng repo (staging có thể khác, CHƯA XÁC NHẬN); tối thiểu 15 clip = 9:04; toàn thư viện 22:49; 11-13 video GV1 chưa rõ tình trạng; lối rơi danh mục đóng gói hiện cả 38 clip chưa duyệt; hai clip dự phòng là điểm đơn lẻ; việc Owner #10d 4-5 giờ.",
     "interpretation": "Rủi ro niềm tin với N2 và giữ chân N3 sau tuần đầu.",
     "recommendation": "Owner chốt 15 hay 38 sớm; danh mục đóng gói chỉ gồm clip đã duyệt (cần kế hoạch); không thay đổi nội dung đã chốt.", "effort": "L", "needs_owner": true,
     "evidence": ["docs/status/CONTENT_ELIGIBILITY_2026-12-18.md", "docs/release/MIN_15_CLIPS_OWNER_TASKS.vi.md", "PLAN.md mục 3 #10d"]},
    {"id": "F-O1-15", "title": "Nghẽn Owner và bus factor", "severity": "S2", "evidence_grade": "B", "affected": ["N4"], "type": "gap",
     "observation": "9 dòng chờ Owner, ~8,25-9,25 giờ đã khai (chưa tính #1), chờ lâu nhất 17 ngày (#8), >= 6 nhóm việc ngoài bảng; ước lượng #4 là 30 phút so với 45 phút (RC1_SCOPE) và ~53 phút (danh sách thiết bị); Play cá nhân, khóa tải lên và hạ tầng chỉ một người (chủ thứ hai CHƯA XÁC NHẬN).",
     "interpretation": "Bảng nằm dưới trần 10 mục nhưng #10d vượt xa trần 30 phút/tuần; nghẽn nằm ở #10a, #1, #10d, #8.",
     "recommendation": "Gộp một bảng việc Owner, thống nhất ước lượng; chủ sở hữu thứ hai cho hạ tầng sau M1.", "effort": "M", "needs_owner": true,
     "evidence": ["PLAN.md mục 3", "plans/active/2026-12-17-master-roadmap-to-launch.md 8.3", "docs/release/RC1_SCOPE.vi.md", "docs/release/RC1_DEVICE_TEST_LIST.vi.md"]},
    {"id": "F-O1-16", "title": "Mâu thuẫn và quá hạn trong tài liệu vận hành", "severity": "S2", "evidence_grade": "B", "affected": ["N4"], "type": "defect",
     "observation": "PLAN.md:54 (đã đẩy a12b929) so với :62 (origin/main = 6d28fd7, chưa đẩy); :59 (CI xanh) so với :66 (main đỏ do mirror); tiêu đề 19/12 mà nội dung đến 20/12; 19.537 byte vượt '<= 18 KB' không được check:plan kiểm; RUNBOOK (5/10) còn nói chuyển Pro; OWNER_PACKET tiêu đề tiếng Anh; B1 đầu tài liệu 'chờ duyệt' so với PLAN 'đã trả lời'; RC1_SCOPE '856 commits' so với 911.",
     "interpretation": "Có thể làm người nhận bàn giao đọc nhầm trạng thái thật; chưa có bằng chứng đã gây hậu quả.",
     "recommendation": "Sửa các dòng mâu thuẫn và đồng bộ ngày/số; cân nhắc cho check:plan kiểm kích thước.", "effort": "S", "needs_owner": false,
     "evidence": ["PLAN.md:54", "PLAN.md:59", "PLAN.md:62", "PLAN.md:66", "scripts/check-plan.mjs", "docs/release/RELEASE_RUNBOOK.md", "docs/release/OWNER_PACKET.vi.md", "docs/release/RC1_SCOPE.vi.md"]},
    {"id": "F-O1-17", "title": "delete-account.html nhắc bản sao lưu của nhà cung cấp trong khi gói Free không có bản sao tải về được", "severity": "S3", "evidence_grade": "B", "affected": ["N2", "N3"], "type": "defect",
     "observation": "Trang xóa tài khoản nhắc bản sao lưu của nhà cung cấp hạ tầng; tài liệu Supabase nêu Free không có bản sao tải về được.",
     "interpretation": "Có thể lệch với thực tế; nội dung pháp lý do Owner chịu trách nhiệm.",
     "recommendation": "Owner rà soát lời văn (không sửa thay).", "effort": "S", "needs_owner": true,
     "evidence": ["public/delete-account.html", "https://supabase.com/docs/guides/platform/backups (truy cập 20/12/2026)"]},
    {"id": "F-O1-18", "title": "robots.txt và đường dẫn bất kỳ trả 404", "severity": "S3", "evidence_grade": "A", "affected": ["N1"], "type": "gap",
     "observation": "curl 20/12/2026: /robots.txt và một đường dẫn ngẫu nhiên trả 404; trang chủ 200.",
     "interpretation": "Có thể chấp nhận với app SPA; chỉ đáng lưu ý nếu truyền thông dựa vào tìm kiếm.",
     "recommendation": "Quyết định có cần robots.txt khi bắt đầu truyền thông.", "effort": "S", "needs_owner": false,
     "evidence": ["reports/assets/O1-ops-launch/live-headers.txt"]},
    {"id": "F-O1-19", "title": "Giới hạn Resend, Vercel và quy tắc Google 12x14 chưa xác minh được nguồn chính thức", "severity": "S2", "evidence_grade": "C", "affected": ["N4"], "type": "gap",
     "observation": "resend.com, vercel.com, support.google.com, supabase.com/pricing bị chặn trong phiên (DNS); công cụ docs Vercel không trả kết quả liên quan; quy tắc 12x14 chỉ có nguồn nội bộ.",
     "interpretation": "Các con số này không được dùng trong báo cáo; mức tải/giới hạn của hai gói còn thiếu.",
     "recommendation": "Cho phép 4 host trong phiên để agent xác minh, hoặc Owner đọc Dashboard và ghi vào kế hoạch.", "effort": "S", "needs_owner": true,
     "evidence": ["docs/release/ANDROID_PLAY_RELEASE.md:50"]}
  ],
  "not_run": [
    "Dựng RC1 / play-release.ps1 -DryRun / -Build",
    "npm run check:ios15, CI, bộ kiểm trình duyệt",
    "Đọc Dashboard Supabase, Vercel, Resend, Play Console (không có quyền, không được phép)",
    "Kiểm trạng thái nội dung thật trên staging (chỉ thấy bằng chứng repo)",
    "Thử tải/đăng ký hàng loạt hoặc thử khôi phục sao lưu",
    "Xác minh giới hạn Resend, Vercel và quy tắc Google 12x14 từ nguồn chính thức",
    "Thiết bị thật, TalkBack, iOS"
  ]
}
```
