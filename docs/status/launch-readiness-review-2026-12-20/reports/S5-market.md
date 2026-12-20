# S5-market — Thực tế thị trường và đối thủ (báo cáo, 20/12/2026)

**Phần mở**
- **Vai:** S5-market (Sonnet 5.5, effort high). Đặt MCY cạnh thị trường yoga tại nhà ở Việt Nam và khu vực, chỉ bằng nguồn trích được.
- **Giả định (có thể sai):** người dùng đích là N1 (25–38, điện thoại, 4G) và N2 (40–60, đau mỏi, nhạy tuyên bố y tế); đối thủ thật của MCY là *thói quen có sẵn* (YouTube miễn phí, app quốc tế miễn phí/trả phí), không chỉ các app cùng loại.
- **Bằng chứng:** (a) mã/tài liệu repo (mức B): `docs/product/PRODUCT_DECISIONS.md`, `brand/BRAND_GUIDELINES.md`, `plans/active/2026-12-06-ai-companion-direction.md` mục 13, `plans/backlog/social-sharing-strategy-2026-11-29.md`, `docs/release/RC1_SCOPE.vi.md`, `docs/release/PLAY_LISTING_PRODUCTION_1_0.vi.md`, `content/yoga-library/inventory.json` (tự đo độ dài clip); (b) tìm kiếm web ngày **20/12/2026**.
- **Giới hạn quan trọng:** công cụ tải trang (`WebFetch`) bị chặn mọi host (holayoga.vn, downdogapp.com, apps.apple.com, unstar.app, ...). Mọi nhận định ngoài **chỉ dựa trên kết quả công cụ tìm kiếm** (tiêu đề, URL, đoạn trích do công cụ tóm tắt), tôi **không mở được trang gốc**. Vì vậy mọi số liệu ngoài tôi xếp mức **C**, kể cả khi URL là trang chính thức của đối thủ (hiến chương cho phép B với trang chính thức, nhưng tôi chưa tự đọc nên hạ xuống C). Không dùng phần trăm/xếp hạng không nguồn.
- **Không chạy / không tìm thấy:** giá VND của Hola Yoga và Down Dog; lượt tải/đánh giá cửa hàng ứng dụng của app yoga tại Việt Nam; lượt đăng ký/lượt xem hiện tại của kênh YouTube yoga tiếng Việt; thị phần iOS/Android tại Việt Nam; bài Greg Isenberg (x.com bị chặn, không viện dẫn). Không chạy app, không đăng nhập, không gửi form.
- **Quyết định đã chốt (bối cảnh, không bác bỏ):** miễn phí ở 1.0, không AI, tiếng Việt, đóng băng tính năng. Rủi ro do chính các quyết định này được gắn `decision-risk`.

---

## 1. Sự thật về MCY dùng để so sánh (nguồn: repo, mức B)

| Thuộc tính | Giá trị | Nguồn |
|---|---|---|
| Kho nội dung | 38 clip (Shorts YouTube **không công khai**, kênh của Owner), 3 nhóm khóa; chưa có bài dài, bài dài 5–15 phút dự kiến quay 1/2027 | `PRODUCT_DECISIONS.md` dòng 6, 12 |
| Độ dài clip (tự đo) | **17–64 giây**, trung vị 35 giây, trung bình 36 giây, **tổng ≈ 22,8 phút cho cả 38 clip** | `content/yoga-library/inventory.json` (trường `duration`, 38/38 clip) |
| Chuỗi "Chút" | chuỗi ngắn 2 clip (≈ 1–2 phút); chương trình 7 ngày: mỗi ngày 2 bài | `RC1_SCOPE.vi.md` mục 2; `src/i18n/programme.ts:10` |
| Lưu ý lệch số | Bản giao việc nói video "2–2,5 phút"; số đo thực là 17–64 giây mỗi clip (cặp dài nhất ≈ 2,1 phút). Nếu truyền thông ghi "2–2,5 phút" phải định nghĩa là gì | tự tính từ `inventory.json` |
| Giá | Miễn phí, không quảng cáo, không bán dữ liệu; thu phí/AI ngoài 1.0 | `PRODUCT_DECISIONS.md` dòng 13; `PLAY_LISTING…` |
| Nhắc tập | **Không có** trong RC1 ("nhắc tập cục bộ" nằm ngoài RC1) | `RC1_SCOPE.vi.md` mục 2 |
| Thiết bị | Web + Android (Closed testing); iOS chưa build | `AGENTS.md` |
| Giọng/giảng viên | Một giảng viên (GV1), tên công khai lấy từ tài khoản đã kích hoạt; "Lựa chọn của biên tập · MCY biên soạn" | `PRODUCT_DECISIONS.md` dòng 8 |
| Độ tuổi | 16+ ; không hỏi tuổi; luật dừng khi gặp "mang thai", trẻ em | `ai-companion-direction.md` mục 13 |

## 2. Bảng đối thủ / giải pháp thay thế

**Tiêu chí so sánh (cố định cho mọi dòng):** (1) mô hình & giá công khai; (2) ngôn ngữ/độ phù hợp người Việt; (3) bề rộng nội dung; (4) điểm mạnh so MCY; (5) điểm MCY mạnh hơn. Ngày truy cập mọi URL: **20/12/2026** (qua kết quả tìm kiếm, chưa mở trang gốc, mức C). Cột "không tìm thấy nguồn" nghĩa là đã thử tìm và không có.

| # | Đối thủ / thay thế | Mô hình & giá công khai (nguồn) | Điểm họ mạnh hơn MCY | Điểm MCY mạnh hơn |
|---|---|---|---|---|
| 1 | **Kênh YouTube yoga miễn phí quốc tế: Yoga With Adriene** | Video miễn phí trên YouTube; thành viên "Find What Feels Good" 12,99 USD/tháng hoặc 129,99 USD/năm, dùng thử 7 ngày; hơn 700 video trong thành viên, App Store nêu hơn 900; ~13,7 triệu người đăng ký theo vidIQ (ngày dữ liệu 14/12/2026) ([fwfg.com/pages/fwfg-membership](https://fwfg.com/pages/fwfg-membership), [vidIQ](https://vidiq.com/youtube-stats/channel/@yogawithadriene/about/), [Find What Feels Good, App Store](https://apps.apple.com/us/app/find-what-feels-good-yoga/id1050813703)) | Quy mô nội dung hàng trăm giờ; giọng dạy nhất quán có tên; hành trình 30 ngày có lịch; cộng đồng lớn | Tiếng Việt (Adriene tiếng Anh, tôi chưa thấy nguồn nói có phụ đề tiếng Việt chính thức: không tìm thấy nguồn); bước vào bài ≤ 3 chạm không cần tìm kiếm; gợi ý theo vùng cơ thể; miễn phí toàn bộ |
| 2 | **Kênh YouTube yoga tiếng Việt** (ví dụ Nguyễn Hiếu Yoga, từ 2014; Luna Thái Yoga; kênh California Fitness & Yoga) | Miễn phí trên YouTube. Nguồn chỉ là bảng xếp hạng tổng hợp, không có số đăng ký/lượt xem hiện tại: "không tìm thấy nguồn" ([mytour.vn xếp hạng kênh](https://mytour.vn/en/blog/xep-hang/top-8-best-youtube-channels-for-learning-yoga-you-should-know-about-mytour.html), [toplist.vn](https://www.toplist.vn/top-list/kenh-youtube-hoc-yoga-chat-luong-nhat-hien-nay-ma-ban-nen-biet-47809.htm)) | Kho video dài, nhiều năm, người xem sẵn thói quen mở YouTube; **khả năng được tìm thấy** (SEO, gợi ý YouTube) | Không phải tìm và chọn giữa hàng trăm video; chuỗi ngắn sẵn; check-in/Hành trình; không quảng cáo YouTube xen giữa trên bản web của MCY (chưa kiểm: video MCY vẫn phát từ YouTube nhúng) |
| 3 | **Hola Yoga (nội địa, trả phí)** | Nền tảng yoga online cho phụ nữ Việt; khóa học có HLV dẫn dắt, cộng đồng và hỗ trợ định kỳ; app có gói đăng ký (giá cửa hàng Mỹ: Yêu Thương 6,49 USD, Đam Mê 8,49 USD, Đam Mê gói năm 46,99 USD, Yoga Bầu 79,99 USD, Hồi Phục Sau Sinh 69,99 USD); **giá VND: không tìm thấy nguồn** ([holayoga.vn](https://holayoga.vn/), [Hola Yoga, App Store](https://apps.apple.com/ph/app/hola-yoga/id1567759783)) | Lộ trình theo giai đoạn sống (bầu, sau sinh), HLV có tên, cộng đồng kín, lớp trực tiếp ở gói cao | Miễn phí; không ép đăng ký; nam/nữ đều dùng; không bán giai đoạn sống nên không đụng nội dung y tế phụ nữ mang thai |
| 4 | **YogaWay (app nội địa, miễn phí có quảng cáo nhỏ)** | Theo trang nhà phát hành: toàn bộ tính năng miễn phí, có quảng cáo nhỏ, chuỗi bài dựng sẵn có giọng hô tiếng Việt, 200 bài thiền có lời dẫn tiếng Việt, 600+ (web) / 800+ (App Store) tư thế; số liệu là quảng bá của chính họ ([yogaway.vn](https://yogaway.vn/), [YogaWay, App Store](https://apps.apple.com/us/app/yogaway/id6791661786)) | Kho tư thế và thiền lớn, giọng hô tiếng Việt, đã có trên cả hai cửa hàng | Không quảng cáo; video người thật (YogaWay mô tả "ảnh/tư thế"; không xác nhận video người thật); trung thực "không hứa chữa"; Hành trình tự ghi nhận (chưa so sánh kỹ, chưa dùng app) |
| 5 | **Down Dog (quốc tế, trả phí, tuỳ chỉnh buổi tập)** | Giá theo gian hàng cửa hàng ứng dụng không thống nhất giữa các kết quả (ví dụ gói 7,99/49,99 USD, hay 9,99/59,99 USD; không rõ kỳ hạn): **không tìm thấy nguồn đáng tin cho giá tháng/năm**; miễn phí cho học sinh, giáo viên, sinh viên ([downdogapp.com](https://www.downdogapp.com/), [Down Dog Mỹ](https://apps.apple.com/us/app/-/id983693694), [chương trình trường học](https://www.downdogapp.com/schools)) | Buổi tập tuỳ chỉnh (thời lượng, mức, giọng), kho nhạc, đã quen thương hiệu | Tiếng Việt; không cần tài khoản; không tính tiền |
| 6 | **Daily Yoga, Asana Rebel (app quốc tế phổ thông)** | Daily Yoga: nguồn giá mâu thuẫn (≈9,99 USD/tháng, 49,99–69,99 USD/năm theo hai trang tổng hợp khác nhau) ([Daily Yoga, App Store](https://apps.apple.com/us/app/id545849922?mt=8), [garagegymreviews](https://www.garagegymreviews.com/equipment/daily-yoga)). Phàn nàn nhiều ở đánh giá: tính tiền/hủy gói, bài từng miễn phí bị khóa, thông báo dày ([unstar.app xếp hạng đánh giá 1 sao](https://unstar.app/blog/down-dog-glo-alo-moves-asana-rebel-daily-yoga-apps-ranked-2026), [Trustpilot DailyYoga](https://au.trustpilot.com/review/dailyyoga.com)). Nguồn là blog thương mại và Trustpilot, không phải thống kê hệ thống | Kho bài lớn, chương trình giảm cân/dáng, thương hiệu quen | Không có tường phí; rõ ràng về tiền; không quảng cáo |
| 7 | **Alo Moves / Alo Wellness Club** | Từng 12 USD/tháng; cuối 12/2025 bỏ đăng ký, chuyển sang miễn phí cho hội viên chương trình thành viên ([athletechnews.com](https://athletechnews.com/alo-digital-fitness-platform-free-for-everyone-alo-wellness-club/)) | Nội dung quay chuyên nghiệp, thương hiệu thời trang | Không phải sản phẩm của hãng bán hàng; (dữ kiện cho thấy "miễn phí" đang thành mặc định trong phân khúc yoga video: MCY không bất lợi về giá) |
| 8 | **Lớp yoga trực tuyến/phòng tập** (California Fitness & Yoga, WeFit đã phá sản 2020) | Phòng tập thu phí; WeFit phá sản 2020 ([ghi nhận trong plans/backlog/product-ux-review-2026-11-29.md §5, nguồn VietNamNet](https://vietnamnet.vn/en/wefit-goes-bankrupt-640552.html) — tôi chưa tự mở trang) | Giảng viên thật sửa tư thế, cộng đồng tại chỗ | Không cần di chuyển, 1–2 phút thay vì 60 phút |

**Nhận xét công bằng:** MCY *không thể* so về bề rộng hay chiều sâu nội dung với bất kỳ dòng nào (kho 38 clip ≈ 23 phút). MCY *khác thật* ở cách vào bài, tiếng Việt, không tiền, không quảng cáo, trung thực không hứa. Chưa có bằng chứng nào cho thấy sự khác biệt này đủ để người dùng bỏ thói quen YouTube.

## 3. Kỳ vọng nền của người dùng app yoga so với MCY

Nguồn kỳ vọng: đánh giá công khai tổng hợp (Trustpilot, một blog phân tích đánh giá), bài khảo sát benchmark app; **không có nghiên cứu hệ thống** về lý do tải/bỏ app yoga riêng cho Việt Nam: "không tìm thấy nguồn". Tất cả mức C.

| Kỳ vọng nền (nguồn) | MCY hiện có | Đánh giá khách quan |
|---|---|---|
| Rõ ràng về tiền; hủy dễ; không khóa lại bài đã miễn phí (đây là nhóm phàn nàn phổ biến nhất: [Trustpilot DailyYoga](https://au.trustpilot.com/review/dailyyoga.com), [Trustpilot Yoga-Go](https://uk.trustpilot.com/review/yoga-go.io?page=8)) | Miễn phí, không thu phí ở 1.0, cam kết không đưa an toàn/3 chạm vào sau tường phí | **MCY mạnh hơn.** Rủi ro tương lai: quyết định thu phí 2027 phải vẽ vạch một lần (xem F-S5-09) |
| Không bị thông báo dày, bán thêm liên tục ([unstar.app](https://unstar.app/blog/down-dog-glo-alo-moves-asana-rebel-daily-yoga-apps-ranked-2026)) | Không thông báo đẩy ở 1.0 | **MCY mạnh hơn về "không phiền"**, nhưng đồng thời **thiếu nhắc tập** (xem F-S5-04) |
| Video tải được, không đứng hình, xem trên TV ([Trustpilot Yoga-Go](https://au.trustpilot.com/review/yoga-go.io?page=4)) | Video YouTube nhúng; ngoại tuyến không có | Lệ thuộc YouTube, mạng yếu là điểm yếu (đo ở agent T1, không lặp lại ở đây) |
| Nội dung đủ lâu để thấy "đáng cài app": thư viện lớn, chương trình nhiều tuần, giảng viên quen mặt ([Alo Moves bỏ tường phí](https://athletechnews.com/alo-digital-fitness-platform-free-for-everyone-alo-wellness-club/) cho thấy video đơn thuần khó bán; xem thêm kỳ vọng "lộ trình" ở nguồn nội bộ `product-ux-review-2026-11-29.md §5`) | 38 clip ≈ 23 phút; chương trình 7 ngày; bài dài 1/2027 | **MCY yếu hơn rõ rệt** (xem F-S5-01) |
| Giữ chân: ngành đo giữ chân thấp ([UXCam: health & fitness D1 ≈ 25%, D7 ≈ 10%, D30 ≈ 5% trung vị](https://uxcam.com/blog/mobile-app-retention-benchmarks/); Braze: D30 ≈ 3,4% Android — các nguồn khác nhau, đây chỉ là dải tham khảo) | Chưa có số liệu MCY (đo lường ẩn danh tắt bằng hằng số ở RC1) | Không thể biết MCY ở đâu trong dải; **không có số nào để đánh giá** (xem F-S5-07) |
| Tiếng Việt, người nội địa (thị trường Việt đã có app nội địa miễn phí như YogaWay và gói trả phí như Hola Yoga) | Tiếng Việt toàn bộ | Không còn là khoảng trống; là điều kiện tối thiểu |

## 4. MCY khác biệt thật ở đâu / thiếu gì

**Khác biệt xác nhận được (mức B từ repo, so với mức C của đối thủ):**
1. **Vào bài ≤ 3 chạm cho khách** (cam kết sản phẩm; kiểm đếm chạm là việc của P1, không lặp ở đây).
2. **Độ dài nhỏ thật:** 17–64 giây mỗi clip; chuỗi 2 clip trong khoảng 1–2 phút. So với video YouTube yoga phổ biến (bài 10–45 phút theo mô tả của Tom's Guide/Fit&Well: Adriene "từ 3 phút đến 45 phút") là một lựa chọn *khác hẳn*, nhưng không phải *độc quyền*.
3. **Trung thực không hứa chữa** và tự báo "không đổi/khó chịu hơn/chưa rõ/bỏ qua" là hợp lệ: khác với dòng đầu kỳ vọng "bớt đau" của app đại trà (quan sát từ quy tắc thương hiệu; ở thị trường tôi không tìm thấy nguồn so sánh trực tiếp về điểm này).
4. **Miễn phí, không quảng cáo, không bán dữ liệu**; Hành trình ghi theo ngày, không tính phần trăm tiến bộ.
5. **Chút theo luật** (gợi ý dựa trên quy tắc, không AI ở 1.0).

**Thiếu so với kỳ vọng nền / đối thủ:**
- Độ sâu và bề rộng nội dung (mục 3).
- Nhắc tập (không có ở RC1) trong khi giữ chân là vấn đề chính của cả ngành.
- Một giọng dạy có tên, nhất quán, được truyền thông (Adriene, Hola Yoga có). MCY có GV1 nhưng tên công khai chưa kích hoạt ("No teacher profile is activated", `PRODUCT_DECISIONS.md` dòng 8).
- Khả năng được tìm thấy: 38 clip là Shorts **không công khai** nên không có kênh phát hiện tự nhiên qua YouTube; mọi lượt vào phải đến từ truyền thông (xem F-S5-02).
- iOS (chưa có), tải xuống/ngoại tuyến, lớp trực tiếp (ngoài 1.0).

## 5. Rủi ro định vị: "một chút" có thu hút hay chỉ là nội dung ngắn miễn phí có sẵn?

**Quan sát:** tôi không tìm thấy nguồn nào chứng minh (hoặc bác bỏ) rằng người dùng Việt chọn app vì bài "rất ngắn". Số liệu duy nhất có được là gián tiếp: Adriene có cả bài 3 phút (Tom's Guide qua tìm kiếm), tức YouTube đã có bài ngắn miễn phí; nhu cầu "đau cổ vai gáy ở dân văn phòng" rộng nhưng không có khảo sát quốc gia: các con số 50–80% là từ báo chí, một khảo sát trên 1.000 nhân viên của một tập đoàn nói trên 50% có vấn đề đau lưng/cổ/tê cổ tay ([baovanhoa.vn](https://baovanhoa.vn/y-te/tren-50-nhan-vien-van-phong-mac-cac-hoi-chung-ve-suc-khoe-18309.html), [Vinmec](https://www.vinmec.com/vie/bai-viet/benh-ly-co-xuong-khop-benh-nghe-nghiep-pho-bien-nhat-the-gioi-vi)); mức C.

**Diễn giải (hai chiều, không chọn hộ):**
- *Thuận lợi:* nhu cầu "nghỉ giữa giờ làm" tồn tại và MCY thu hẹp ma sát chọn bài; nhóm "dân văn phòng" đã được Owner chọn ở phía truyền thông (`ai-companion-direction.md` §13, phương án A).
- *Bất lợi:* sự khác biệt của "một chút" nằm ở **cách đóng gói** (vào nhanh, theo vùng, chuỗi sẵn), không ở nội dung độc quyền; đối thủ thay thế rẻ nhất (YouTube miễn phí, tìm "yoga cổ vai gáy 5 phút") đã đủ cho phần lớn người chỉ cần "một bài ngay". Khi kho chỉ 23 phút, người dùng tập đều sẽ lặp lại bài trong vài ngày (suy luận, mức C).

**Cách kiểm chứng (đề xuất, không phải kết luận):** hỏi tester (Closed testing 12+ người) ba câu: "trước đây bạn làm gì khi mỏi cổ vai?", "bạn quay lại MCY lần 2 vì sao?", "bạn thấy MCY khác gì tìm một video YouTube?" và đếm bao nhiêu người quay lại ngày 2, 7 (chỉ làm được khi có đo lường hoặc phỏng vấn tay).

## 6. Quy định và chính sách liên quan quảng bá (tìm được từ nguồn; **không phải tư vấn pháp lý**)

| Chủ đề | Điều tìm được | Nguồn (ngày 20/12/2026, qua tìm kiếm) | Ý nghĩa cho MCY |
|---|---|---|---|
| Google Play: bắt buộc thử nghiệm kín | Tài khoản cá nhân tạo sau 13/11/2023 phải chạy kiểm thử kín với ít nhất 12 người, liên tục 14 ngày trước khi xin quyền Production; tài liệu nêu 12 người phải còn đăng ký khi nộp đơn | [Play Console Help 14151465](https://support.google.com/googleplay/android-developer/answer/14151465) | Khớp mục tiêu K-and-closed (≥ 12 tester × 14 ngày). Kế hoạch dự phòng người rút: các bài blog khuyên 20–25 tester (kinh nghiệm cộng đồng, không phải quy định) |
| Google Play: khai báo ứng dụng sức khỏe | Mọi ứng dụng đã đăng, kể cả Closed testing, phải điền "Health apps declaration"; ứng dụng sức khỏe cần chính sách quyền riêng tư và nên có tuyên bố không phải thiết bị y tế, không chẩn đoán/điều trị/chữa | [Health apps declaration, 14738291](https://support.google.com/googleplay/android-developer/answer/14738291), [Health Content and Services, 16679511](https://support.google.com/googleplay/android-developer/answer/16679511) | Repo đã soạn mô tả có lưu ý an toàn (`PLAY_LISTING…§2.2`); cần xác nhận khai báo đã điền thật (không có trong phạm vi tôi kiểm) |
| Google Play: tuyên bố sai lệch | Không cho tuyên bố sức khỏe mâu thuẫn đồng thuận y khoa; chính sách "Misleading claims" cho mô tả, tiêu đề, biểu tượng, ảnh | [Health Content and Services](https://support.google.com/googleplay/android-developer/answer/16679511), [Deceptive Behavior](https://support.google.com/googleplay/android-developer/answer/9888077) | Danh sách từ cấm đã có trong `PLAY_LISTING…§2.3` ("giảm đau", "bớt căng thẳng", ...). Áp tương tự cho quảng cáo ngoài Play |
| Meta (Facebook/Instagram) quảng cáo | Cấm quảng cáo khẳng định hoặc ngụ ý người xem có tình trạng sức khỏe ("thuộc tính cá nhân"); cấm ảnh trước/sau về giảm cân; cấm hứa kết quả phi thực tế | [Meta: Personal Attributes](https://transparency.meta.com/policies/ad-standards/objectionable-content/privacy-violations-personal-attributes/), [Health and Wellness](https://transparency.meta.com/policies/ad-standards/restricted-goods-services/health-wellness), [Unrealistic Outcomes](https://transparency.meta.com/policies/ad-standards/deceptive-content/unrealistic-outcomes) | Câu quảng cáo kiểu "Bạn đang đau cổ vai gáy?" có nguy cơ bị từ chối; cần viết theo tình huống, không theo tình trạng người xem (F-S5-06). Một nguồn tổng hợp mâu thuẫn về ảnh trước/sau mỹ phẩm; tôi không kết luận |
| Luật Quảng cáo Việt Nam | Luật Quảng cáo 2012 có điều cấm hành vi quảng cáo (Điều 8); Luật sửa đổi **75/2025/QH15** có hiệu lực 1/1/2026: thêm trách nhiệm người có ảnh hưởng (Điều 15a), yêu cầu quảng cáo trên mạng, trách nhiệm mạng xã hội. Thông tư 09/2015/TT-BYT quy định xác nhận nội dung quảng cáo với sản phẩm do Bộ Y tế quản lý. Tôi **không xác định được** yoga/ứng dụng yoga có thuộc nhóm phải xác nhận nội dung hay không | [thuvienphapluat.vn: Luật sửa đổi 2025](https://thuvienphapluat.vn/van-ban/Thuong-mai/Luat-Quang-cao-sua-doi-2025-so-75-2025-QH15-555035.aspx), [luatvietnam: 7 điểm mới](https://luatvietnam.vn/linh-vuc-khac/diem-moi-cua-luat-quang-cao-sua-doi-2025-883-102813-article.html), [Thông tư 09/2015/TT-BYT](https://thuvienphapluat.vn/van-ban/Thuong-mai/Thong-tu-09-2015-TT-BYT-xac-nhan-noi-dung-quang-cao-san-pham-hang-hoa-dich-vu-quan-ly-cua-Bo-Y-te-275518.aspx) | Nếu Owner hợp tác với người có ảnh hưởng (KOL) hoặc nhờ giảng viên quảng bá, trách nhiệm pháp lý của người truyền tải đã đổi từ 1/2026. Repo chưa tham chiếu luật này (tìm trong `*.md`: không thấy). Cần luật sư xác nhận |
| Bảo vệ dữ liệu cá nhân | Luật Bảo vệ dữ liệu cá nhân **91/2025/QH15** có hiệu lực 1/1/2026 (kèm Nghị định 356/2025/NĐ-CP); dữ liệu sức khỏe là dữ liệu nhạy cảm cần đồng ý rõ; nguồn không thống nhất về ngưỡng tuổi trẻ em (7 hay 16); kế hoạch nội bộ dùng "Nghị định 13/2023" | [English LuatVietnam: Law 91/2025](https://english.luatvietnam.vn/dan-su/law-on-personal-data-protection-law-no-91-2025-qh15-405135-d1.html), [EY](https://www.ey.com/en_vn/technical/tax/tax-and-law-updates/legal-alert-july-2025-personal-data-protection-law), [KPMG](https://assets.kpmg.com/content/dam/kpmg/vn/pdf/2025/07/exploring-vietnam-personal-data-protection-law.pdf) | Check-in ghi vùng đau là dữ liệu sức khỏe; repo có nhiều tài liệu nhắc Luật 91/2025 (kế hoạch LC3, gói rà soát pháp lý DTS1), nhưng `public/privacy.html` không nhắc số hiệu (chỉ kiểm bằng tìm kiếm văn bản, không đọc kỹ). Việc đối chiếu là của agent T2 |
| Quy mô app/thị trường | Các báo cáo thị trường (Blueweave 4,8 tỷ USD năm 2024; Mobility Foresights 3,8 tỷ USD năm 2025) mâu thuẫn quy mô và là dự báo của nhà cung cấp; AppsFlyer: lượt cài tại Việt Nam giảm 2% năm 2025; không có số liệu riêng cho yoga | [blueweaveconsulting](https://www.blueweaveconsulting.com/report/vietnam-fitness-app-market), [mobilityforesights](https://mobilityforesights.com/product/vietnam-fitness-and-health-apps-market), [AppsFlyer](https://www.appsflyer.com/?p=476648) | Không dùng làm cơ sở quy mô thị trường; ghi "không tìm thấy nguồn tin cậy" cho quy mô thị trường yoga Việt Nam |

## 7. Giả định định vị cần kiểm bằng tester (không phải kết luận)

| # | Giả định | Cách kiểm | Dấu hiệu bác bỏ |
|---|---|---|---|
| H1 | Người dùng thấy "vào bài trong vài chạm" đáng giá hơn tự tìm YouTube | Hỏi 12+ tester: lần cuối mỏi cổ vai họ làm gì; xem họ mở app hay YouTube | Đa số vẫn mở YouTube trước |
| H2 | Clip 17–64 giây "đủ" cho một lần nghỉ giữa giờ | Hỏi sau 7 ngày: có muốn bài dài hơn không | ≥ 1/2 tester nói "quá ngắn, không thấy tập" |
| H3 | "Chút theo luật + chương trình 7 ngày" tạo lý do quay lại ngày 2–7 | Đếm tay lượt mở ngày 2, 7 trong nhóm tester (đo lường tắt ở RC1) | Quay lại ngày 2 dưới mức ngành (≈ 25% D1: UXCam, mức C) mà không có lý do rõ |
| H4 | Nhóm "dân văn phòng 25–38" phản hồi tốt hơn nhóm 40–60 | So tester theo nhóm | Nhóm 40–60 bỏ vì chữ nhỏ/khó hiểu (cần P2/S2 đối chiếu) |
| H5 | Không có nhắc tập không làm giảm quay lại | Hỏi "bạn có muốn được nhắc không?" | Đa số xin nhắc |
| H6 | Người chia sẻ link (Zalo/Messenger) mang người mới vào bài được ngay trên web | Đo trong tester | Người nhận bỏ ở màn đăng nhập/giới thiệu (S4/P1 kiểm) |

## 8. Điểm mạnh đã xác nhận (cùng độ chặt với phần lỗi)

1. **Miễn phí và không tường phí:** đối chiếu nhóm phàn nàn chính ở app yoga phổ thông (tính tiền, khóa bài, thông báo dày; mức C, nguồn Trustpilot và blog thương mại) → MCY không thuộc nhóm này ở 1.0. Kiểm bằng: `PRODUCT_DECISIONS.md` dòng 13; mã/tài liệu, chưa chạy.
2. **Kỷ luật tuyên bố sức khỏe đã có sẵn trong tài liệu phát hành:** danh sách từ không dùng ("giảm đau", "tiến bộ", "chuyên gia"...) và lưu ý an toàn có trong `PLAY_LISTING_PRODUCTION_1_0.vi.md` §2.2–2.3 (mức B) — phù hợp với chính sách Google/Meta ở mục 6.
3. **Tiếng Việt-first, thương hiệu và giọng điệu nhất quán** (`BRAND_GUIDELINES.md`): điều kiện cần cho thị trường Việt; thị trường đã có app nội địa miễn phí (YogaWay) nên đây không là khác biệt riêng.
4. **Kế hoạch Closed testing khớp quy tắc Play** (12 × 14 ngày; mức C cho quy tắc, B cho kế hoạch: `PLAN`/RC1).
5. **Định vị truyền thông có cơ sở thị trường nội bộ:** chọn nhóm "dân văn phòng" ở phía truyền thông thay vì bộ lọc tuổi (`ai-companion-direction.md` §13) tránh lời hứa về nội dung chưa có (yoga bầu/trẻ em) — nhất quán với lưu ý pháp lý ở mục 6.

## 9. Findings (xếp theo mức nghiêm trọng)

(Chi tiết đầy đủ trong khối JSON cuối tệp; bảng này chỉ là mục lục.)

| ID | Mức | Loại | Tiêu đề |
|---|---|---|---|
| F-S5-01 | S1 | gap | Kho nội dung ≈ 23 phút (38 clip, trung vị 35 giây) thấp xa kỳ vọng nền "đủ bài để quay lại" |
| F-S5-02 | S1 | decision-risk | 38 clip nằm ở YouTube không công khai: không có kênh phát hiện tự nhiên; thay thế rẻ nhất là YouTube miễn phí |
| F-S5-03 | S1 | gap | Câu quảng cáo theo "nỗi đau" (đau cổ vai gáy) có nguy cơ vi phạm Meta/Google và lệch với quy tắc trung thực |
| F-S5-04 | S2 | decision-risk | Không có nhắc tập ở 1.0 trong khi giữ chân là điểm yếu cả ngành |
| F-S5-05 | S2 | gap | Chưa có giọng dạy có tên được công khai; thương hiệu đối thủ dựa vào giảng viên |
| F-S5-06 | S2 | gap | Luật Quảng cáo sửa đổi hiệu lực 1/1/2026 (trách nhiệm người có ảnh hưởng) chưa được tham chiếu trong repo |
| F-S5-07 | S2 | gap | Không có số liệu giữ chân/hành vi để chứng minh định vị "một chút" (đo lường tắt ở RC1) |
| F-S5-08 | S3 | gap | Con số "video 2–2,5 phút" không khớp số đo thực 17–64 giây; truyền thông phải dùng số đo được |
| F-S5-09 | S2 | decision-risk | Vạch miễn phí/trả phí 2027 là rủi ro uy tín nếu lùi; cần công bố trước |
| F-S5-10 | S2 | strength | Miễn phí, không quảng cáo, không bán dữ liệu khớp nhóm phàn nàn chính của app yoga đại trà |
| F-S5-11 | S3 | strength | Đã chuẩn bị sẵn danh sách từ cấm và tuyên bố an toàn khớp chính sách Play/Meta |

## 10. Kết luận về "độ phù hợp thị trường" ở mức sẵn sàng truyền thông

**Phạm vi bằng chứng:** chỉ tài liệu repo, tự đo độ dài clip, kết quả tìm kiếm (chưa mở trang gốc). Không chạy app (việc của P1–P3), không đo hành vi thật.

- **Khớp thị trường:** MCY có chỗ đứng *ở một ngách nhỏ nhưng thật*: người Việt cần "một bài rất ngắn, tiếng Việt, không tiền, không rườm rà" cho khoảnh khắc nghỉ giữa giờ. Điều này **không đủ để kết luận** có nhu cầu đủ lớn: không tìm thấy dữ liệu tải/đánh giá/lượt xem để lượng hóa.
- **Mạnh nhất cho truyền thông có kiểm soát (K-and-closed):** mục tiêu là học, không phải mở rộng; rủi ro thấp (chính sách Play yêu cầu 12 tester × 14 ngày, tài liệu repo đã phù hợp). Quan điểm S5: **go**, kèm câu hỏi kiểm định H1–H6.
- **K-web (kéo người dùng cuối bằng quảng cáo/chia sẻ):** **conditional**. Điều kiện từ góc nhìn thị trường: (1) kho nội dung/lộ trình đủ để người vào rồi có lý do ở lại (F-S5-01), (2) nội dung quảng cáo tránh tuyên bố tình trạng sức khỏe (F-S5-03), (3) đo được hành vi tối thiểu (F-S5-07) để biết có đáng tăng ngân sách không.
- **K-and-prod:** **conditional**, phụ thuộc kết quả Closed testing và Health apps declaration; không phải điều kiện thị trường riêng.
- **K-ios:** ghi nhận chưa có; không chấm.
- **Không thể kết luận:** MCY có "tốt hơn" đối thủ nào hay không; chỉ có thể nói MCY *khác* và *miễn phí*.

Đây là nhận định của một agent từ bằng chứng hạn chế, không phải cam kết thị trường và không phải tư vấn pháp lý.

```json
{
  "agent": "S5-market",
  "model": "sonnet",
  "evidence_scope": "Tài liệu repo (mức B) + tự đo duration 38 clip trong content/yoga-library/inventory.json + kết quả WebSearch ngày 20/12/2026 (WebFetch bị chặn nên không mở được trang gốc; mọi nguồn ngoài xếp mức C). Không chạy app, không đo hành vi, không có số liệu tải/đánh giá riêng cho yoga tại Việt Nam.",
  "scores": {
    "Khác biệt hoá so với giải pháp thay thế": {"score": 2.5, "evidence": ["F-S5-02", "F-S5-10"]},
    "Độ phủ nội dung so với kỳ vọng nền": {"score": 1.5, "evidence": ["F-S5-01", "F-S5-05"]},
    "Giữ chân và lý do quay lại (góc thị trường)": {"score": 2, "evidence": ["F-S5-04", "F-S5-07"]},
    "An toàn khi quảng bá (chính sách + pháp lý)": {"score": 2.5, "evidence": ["F-S5-03", "F-S5-06", "F-S5-11"]},
    "Sự rõ ràng và chắc chắn của định vị (bằng chứng thị trường)": {"score": 2, "evidence": ["F-S5-07", "F-S5-08", "F-S5-09"]}
  },
  "channel_view": {
    "K-web": "conditional",
    "K-and-closed": "go",
    "K-and-prod": "conditional"
  },
  "findings": [
    {
      "id": "F-S5-01", "title": "Kho nội dung chỉ khoảng 23 phút (38 clip) so với kỳ vọng nền", "severity": "S1", "evidence_grade": "B",
      "affected": ["N1", "N3"], "type": "gap",
      "observation": "Đo từ content/yoga-library/inventory.json: 38 clip, độ dài 17–64 giây, trung vị 35 giây, tổng ≈ 1369 giây (≈ 22,8 phút). Đối thủ nêu công khai hàng trăm video (Yoga With Adriene: hơn 700–900 video trong thành viên, qua kết quả tìm kiếm, mức C); Alo Moves từng bỏ tường phí vì video đơn thuần khó bán (C).",
      "interpretation": "Người dùng mới có thể thử được, nhưng người tập đều (N3) sẽ chạm lại cùng bài trong vài ngày; truyền thông kéo người vào sẽ gặp 'hết bài' sớm, tăng rủi ro đánh giá thấp và rời đi. Tác động lên mức giữ chân là suy luận (C).",
      "recommendation": "Trước khi mua truyền thông rộng: công bố rõ 'bộ làm quen 7 ngày / một chút mỗi ngày' thay vì hứa kho lớn; đẩy nhanh bài dài (dự kiến 1/2027) hoặc hiển thị rõ lộ trình; dùng Closed testing để hỏi H2.",
      "effort": "L", "needs_owner": true,
      "evidence": ["content/yoga-library/inventory.json", "docs/product/PRODUCT_DECISIONS.md:12", "https://fwfg.com/pages/fwfg-membership", "https://athletechnews.com/alo-digital-fitness-platform-free-for-everyone-alo-wellness-club/"]
    },
    {
      "id": "F-S5-02", "title": "Clip không công khai trên YouTube: không có phát hiện tự nhiên, thay thế rẻ nhất là YouTube miễn phí", "severity": "S1", "evidence_grade": "B",
      "affected": ["N1", "N2"], "type": "decision-risk",
      "observation": "PRODUCT_DECISIONS.md dòng 6: 38 Shorts không công khai từ kênh Owner. Kênh yoga tiếng Việt (Nguyễn Hiếu Yoga từ 2014, Luna Thái Yoga) và kênh quốc tế đều miễn phí trên YouTube (C). Không tìm thấy số đăng ký/lượt xem hiện tại của kênh Việt.",
      "interpretation": "Mọi lượt vào MCY phải do truyền thông tạo ra; sản phẩm cạnh tranh với thói quen mở YouTube tìm bài. Đây là hệ quả trực tiếp của quyết định không công khai clip, không phải lỗi triển khai.",
      "recommendation": "Owner cân nhắc phát hành một số Shorts công khai làm phễu dẫn vào app (quyết định của Owner, không đổi 'đã chốt' tự ý); hoặc xác nhận chủ ý chỉ dựa vào truyền thông trả phí/lan truyền.",
      "effort": "M", "needs_owner": true,
      "evidence": ["docs/product/PRODUCT_DECISIONS.md:6", "https://mytour.vn/en/blog/xep-hang/top-8-best-youtube-channels-for-learning-yoga-you-should-know-about-mytour.html"]
    },
    {
      "id": "F-S5-03", "title": "Quảng cáo theo nỗi đau cổ vai gáy có nguy cơ vi phạm chính sách Meta/Google và quy tắc trung thực", "severity": "S1", "evidence_grade": "C",
      "affected": ["N2", "N1"], "type": "gap",
      "observation": "Chiến lược 'dân văn phòng' (nhu cầu cổ vai gáy) nằm ở plan mục 13. Chính sách Meta cấm quảng cáo khẳng định/ngụ ý người xem có tình trạng sức khỏe và hứa kết quả phi thực tế; Google Play cấm tuyên bố sức khỏe sai lệch và yêu cầu tuyên bố không phải thiết bị y tế (qua kết quả tìm kiếm, chưa mở trang gốc).",
      "interpretation": "Nếu bản quảng cáo dùng câu hỏi như 'Bạn đau cổ vai gáy?' thì có nguy cơ bị từ chối quảng cáo hoặc bị phạt tài khoản, và mâu thuẫn với nguyên tắc không hứa chữa của chính MCY. Chưa có bản quảng cáo cụ thể để kiểm.",
      "recommendation": "Viết quảng cáo theo tình huống ('2 phút nghỉ giữa giờ'), không theo tình trạng người xem; dùng danh sách từ cấm trong PLAY_LISTING…§2.3 làm bộ lọc cho mọi bài đăng; S3-copy duyệt trước khi chạy.",
      "effort": "S", "needs_owner": false,
      "evidence": ["https://transparency.meta.com/policies/ad-standards/objectionable-content/privacy-violations-personal-attributes/", "https://support.google.com/googleplay/android-developer/answer/16679511", "docs/release/PLAY_LISTING_PRODUCTION_1_0.vi.md", "plans/active/2026-12-06-ai-companion-direction.md:113"]
    },
    {
      "id": "F-S5-04", "title": "Không có nhắc tập ở 1.0 trong khi giữ chân là điểm yếu cả ngành", "severity": "S2", "evidence_grade": "C",
      "affected": ["N3"], "type": "decision-risk",
      "observation": "RC1_SCOPE: nhắc tập cục bộ nằm ngoài RC1. Benchmark giữ chân ngành health & fitness: D1 ≈ 20–27%, D30 ≈ 2–5% tuỳ nguồn (UXCam, Braze, AppsFlyer qua tìm kiếm, các nguồn khác nhau). Nguồn đánh giá cho thấy app đại trà bị chê vì thông báo dày (blog thương mại).",
      "interpretation": "Không nhắc là lựa chọn có chủ ý phù hợp thương hiệu 'không ép', nhưng không có nguồn nào cho biết thiếu nhắc làm giảm quay lại ở MCY. Là rủi ro, không phải lỗi.",
      "recommendation": "Giữ nguyên ở 1.0; hỏi H5 ở Closed testing; nếu cần, một lời nhắc tùy chọn, mặc định tắt, sau 1.0.",
      "effort": "M", "needs_owner": true,
      "evidence": ["docs/release/RC1_SCOPE.vi.md:23", "https://uxcam.com/blog/mobile-app-retention-benchmarks/"]
    },
    {
      "id": "F-S5-05", "title": "Chưa có giọng dạy có tên được công khai", "severity": "S2", "evidence_grade": "B",
      "affected": ["N1", "N2"], "type": "gap",
      "observation": "PRODUCT_DECISIONS dòng 8: không có hồ sơ giảng viên được kích hoạt; nội dung hiển thị 'MCY biên soạn'. Đối thủ lớn xây thương hiệu quanh giảng viên có tên (Adriene; Hola Yoga có HLV, cộng đồng kín).",
      "interpretation": "Với người thận trọng (N2), tên và hồ sơ người dạy tăng độ tin cậy; không có là thiếu một tín hiệu tin cậy phổ biến trong thị trường. Mức ảnh hưởng chưa đo.",
      "recommendation": "Khi truyền thông, nêu rõ ai dạy (nếu Owner và giảng viên đồng ý); kiểm H4.",
      "effort": "S", "needs_owner": true,
      "evidence": ["docs/product/PRODUCT_DECISIONS.md:8", "https://holayoga.vn/"]
    },
    {
      "id": "F-S5-06", "title": "Luật Quảng cáo sửa đổi 2025 (hiệu lực 1/1/2026) chưa được tham chiếu trong repo", "severity": "S2", "evidence_grade": "C",
      "affected": ["N4", "N1"], "type": "gap",
      "observation": "Luật 75/2025/QH15 thêm trách nhiệm người có ảnh hưởng và quảng cáo trên mạng (qua nhiều bài phân tích, chưa đối chiếu văn bản gốc). Tìm 'Luật Quảng cáo' và '75/2025' trong các tệp *.md của repo: không thấy.",
      "interpretation": "Nếu truyền thông dùng KOL, giảng viên hoặc quảng cáo trả phí, trách nhiệm pháp lý của người truyền tải và của MCY là chủ đề cần luật sư xác nhận; tôi không xác định được yoga/app thuộc nhóm phải xác nhận nội dung hay không.",
      "recommendation": "Owner nhờ luật sư xác nhận ngắn: (a) quy tắc nhãn quảng cáo/KOL, (b) có cần xác nhận nội dung theo Thông tư 09/2015/TT-BYT không. Không phải tư vấn pháp lý.",
      "effort": "S", "needs_owner": true,
      "evidence": ["https://thuvienphapluat.vn/van-ban/Thuong-mai/Luat-Quang-cao-sua-doi-2025-so-75-2025-QH15-555035.aspx", "https://luatvietnam.vn/linh-vuc-khac/diem-moi-cua-luat-quang-cao-sua-doi-2025-883-102813-article.html"]
    },
    {
      "id": "F-S5-07", "title": "Không có số liệu hành vi/giữ chân để kiểm chứng định vị", "severity": "S2", "evidence_grade": "B",
      "affected": ["N1", "N3"], "type": "gap",
      "observation": "RC1: đo lường ẩn danh đóng bằng hằng số (MEASURE_OFFER_OPEN = false); đo lường vào RC2. Không tìm thấy dữ liệu tải/đánh giá yoga Việt Nam từ nguồn công khai.",
      "interpretation": "Truyền thông rộng khi chưa đo được sẽ không cho biết ngân sách có hiệu quả hay không; Closed testing vẫn cho phản hồi định tính.",
      "recommendation": "Giữ truyền thông nhỏ, có câu hỏi kiểm H1–H6 qua phỏng vấn/khảo sát tay; chỉ mở rộng sau khi có ít nhất đếm quay lại ngày 2 và 7 (đo lường ẩn danh đã được Owner chốt cho RC2).",
      "effort": "M", "needs_owner": false,
      "evidence": ["docs/release/RC1_SCOPE.vi.md:25", "docs/product/PRODUCT_DECISIONS.md:12"]
    },
    {
      "id": "F-S5-08", "title": "Số 'video 2–2,5 phút' không khớp số đo thực", "severity": "S3", "evidence_grade": "B",
      "affected": ["N1"], "type": "gap",
      "observation": "inventory.json: mỗi clip 17–64 giây; cặp clip dài nhất ≈ 2,1 phút; bản giao việc S5 nêu 2–2,5 phút. Chưa rõ '2–2,5 phút' là chuỗi hay bài.",
      "interpretation": "Nếu truyền thông dùng con số sai, người dùng thấy lệch ngay lần đầu mở bài (rủi ro uy tín nhỏ).",
      "recommendation": "Dùng số đo từ inventory ('mỗi bài dưới 1 phút', 'một chuỗi 1–2 phút'); thống nhất định nghĩa trước khi viết bài.",
      "effort": "S", "needs_owner": false,
      "evidence": ["content/yoga-library/inventory.json", "src/i18n/programme.ts:10"]
    },
    {
      "id": "F-S5-09", "title": "Vạch miễn phí/trả phí 2027 là rủi ro uy tín nếu lùi", "severity": "S2", "evidence_grade": "C",
      "affected": ["N3"], "type": "decision-risk",
      "observation": "Nhóm phàn nàn phổ biến nhất ở app yoga: khóa lại bài từng miễn phí và tính tiền không rõ (Trustpilot, unstar.app; mức C). Owner đã quyết 'free tier giữ 38 clip, không đặt an toàn/3 chạm sau tường phí' (PRODUCT_DECISIONS dòng 13) nhưng khóa trả phí là kế hoạch sau.",
      "interpretation": "Nếu người dùng đến vì 'miễn phí' rồi bị khóa nội dung hiện có, đây đúng là kịch bản bị chê trong phân khúc.",
      "recommendation": "Công bố cam kết 'bài đã miễn phí vẫn miễn phí' khi truyền thông (Owner quyết định có đưa không).",
      "effort": "S", "needs_owner": true,
      "evidence": ["docs/product/PRODUCT_DECISIONS.md:13", "https://au.trustpilot.com/review/dailyyoga.com"]
    },
    {
      "id": "F-S5-10", "title": "Miễn phí, không quảng cáo, không bán dữ liệu khớp nhóm phàn nàn chính của app yoga đại trà", "severity": "S2", "evidence_grade": "C",
      "affected": ["N1", "N2", "N3"], "type": "strength",
      "observation": "Nguồn đánh giá (Trustpilot, một blog phân tích đánh giá) nêu tính tiền/hủy gói, khóa bài, thông báo dày là lời chê chủ yếu; MCY không có các yếu tố đó ở 1.0 (B: tài liệu).",
      "interpretation": "Là lợi thế thật ở phần 'không phiền', không phải lợi thế về nội dung; mức C vì nguồn đánh giá không hệ thống.",
      "recommendation": "Nói điều này đúng chỗ trong truyền thông (không quảng cáo, không thu phí hiện tại) nhưng không hứa vĩnh viễn (xem F-S5-09).",
      "effort": "S", "needs_owner": false,
      "evidence": ["docs/product/PRODUCT_DECISIONS.md:13", "docs/release/PLAY_LISTING_PRODUCTION_1_0.vi.md", "https://au.trustpilot.com/review/dailyyoga.com", "https://unstar.app/blog/down-dog-glo-alo-moves-asana-rebel-daily-yoga-apps-ranked-2026"]
    },
    {
      "id": "F-S5-11", "title": "Đã có danh sách từ cấm và tuyên bố an toàn khớp chính sách Play/Meta", "severity": "S3", "evidence_grade": "B",
      "affected": ["N2"], "type": "strength",
      "observation": "PLAY_LISTING_PRODUCTION_1_0 §2.3 liệt kê từ không dùng ('giảm đau', 'bớt căng thẳng', 'tiến bộ', 'chuyên gia'...), §2.2 có lưu ý an toàn 'không chẩn đoán, không điều trị'.",
      "interpretation": "Khớp yêu cầu tuyên bố không phải thiết bị y tế của Google Play và tinh thần chính sách Meta (mức C cho chính sách).",
      "recommendation": "Áp cùng danh sách cho mọi bài đăng mạng xã hội, không riêng trang Play.",
      "effort": "S", "needs_owner": false,
      "evidence": ["docs/release/PLAY_LISTING_PRODUCTION_1_0.vi.md", "https://support.google.com/googleplay/android-developer/answer/14738291"]
    }
  ],
  "not_run": [
    "Mở trang gốc của đối thủ và chính sách (WebFetch bị chặn mọi host): mọi nguồn ngoài chỉ qua đoạn trích tìm kiếm, mức C",
    "Giá VND của Hola Yoga; giá tháng/năm chính thức của Down Dog; giá Daily Yoga chính thức",
    "Lượt tải, đánh giá, xếp hạng cửa hàng ứng dụng của app yoga tại Việt Nam",
    "Số đăng ký/lượt xem hiện tại của kênh YouTube yoga tiếng Việt",
    "Thị phần iOS/Android và nền tảng mạng xã hội (YouTube, TikTok, Zalo) tại Việt Nam từ DataReportal (chỉ lấy được tổng số người dùng mạng xã hội)",
    "Dùng thử các app đối thủ; đối chiếu chất lượng trải nghiệm trực tiếp",
    "Đọc văn bản gốc Luật Quảng cáo, Luật 91/2025/QH15, Nghị định 356/2025; kiểm tra ngưỡng tuổi trẻ em (các nguồn không thống nhất)",
    "Xác nhận Health apps declaration và Data safety đã điền trên Play Console (không có quyền truy cập)",
    "Bài Greg Isenberg trên x.com (host bị chặn, không viện dẫn)"
  ]
}
```
