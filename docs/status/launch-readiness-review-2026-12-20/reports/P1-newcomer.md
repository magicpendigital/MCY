# P1-newcomer — Báo cáo người mới tò mò (N1)

**Vai/mô hình:** P1-newcomer, Sonnet 5.5, effort medium. **Bằng chứng:** bản dựng cục bộ `http://127.0.0.1:5199/` (chế độ khách, không backend), Playwright mô phỏng 390×844 và 360×740 (cảm ứng) cùng 1280×900; đọc mã `src/share/`, `src/screens/welcome/`, `src/screens/chut/ChutEndScreen.tsx`, `public/tap/*.html`. Ảnh ở `reports/assets/P1/` (s1…s12) và `test-results/uxaudit/`.
**CHƯA CHẠY:** trang live (không cần thiết để chấm luồng; không truy cập), video YouTube thực (host bị chặn trong môi trường, khung video đen và thumbnail trống là giới hạn môi trường, không phải lỗi app), đăng ký thật (backend không kết nối; chỉ xem màn hình, không gửi email), chia sẻ qua share sheet thật, iPhone/Android thật, tốc độ 4G thật, màn kết thúc bài (chưa xem video chạy hết nên chỉ đọc mã).

## (a) Giả định về tôi (có thể sai)
25–38 tuổi, dân văn phòng, mở link từ mạng xã hội bằng điện thoại, ít kiên nhẫn, chưa biết yoga. Tôi *giả định* rằng người này **không biết "Một chút yoga" là gì** và quyết định ở lại hay bỏ đi trong vài giây đầu. Giả định cần chỉnh: nếu link quảng cáo là link chia sẻ `/tap/<vùng>` (bạn bè gửi), người dùng vào thẳng bài mà không qua màn chào (đã xác nhận bên dưới), nên có hai kiểu "người mới": vào từ trang gốc và vào từ link bạn bè.

## (b) Bảng nhiệm vụ

| NV | Điểm | Số chạm | Bằng chứng | Ghi chú |
|---|---|---|---|---|
| T1 Hiểu app trong 10 giây | **2.5** | — | s7-welcome-360, `m390-00-first.png`, `d1280-00-first.png`; F-P1-01 | Thấy ngay thương hiệu, ảnh, nút lớn. Không thấy "miễn phí", "video", "vài phút", "không cần tài khoản". |
| T2 Bắt đầu bài, đường ngắn nhất | **3.5** | **3** (Trải nghiệm thử → chọn vùng "Cổ và vai" → Phát) | s1, s2, w3/w4 | Đạt mục tiêu ≤ 3. Người dùng phải tự bấm Phát ở bài đầu (chủ ý, ghi trong màn hình). Link bạn bè: **1 chạm** (chỉ Phát). |
| T3 Xem và điều khiển bài; sau bài | **3** (chưa xác minh đầy đủ) | — | s3-after-play; F-P1-05 | Có "Bài tiếp", "Dừng chuỗi", tự chuyển bài có 3 giây để dừng. Không bị ép check-in/đăng ký giữa chừng (B: `ChutEndScreen.tsx:241-245`, đăng ký chỉ là tờ gợi ý có "Để sau"). Video không phát được ở đây nên không đo được trải nghiệm thật. |
| T4 Tìm bài hợp thời lượng; 7 ngày | **3** | 2 chạm vào Khám phá | s4-kham-pha, s11-7day | Có chip vùng + chip thời lượng ("Dưới 30 giây", "30 giây – 1 phút") và chương trình 7 ngày rõ ("mỗi ngày hai bài ngắn", từng ngày ghi vùng và thời lượng). Thiếu mức độ khó/chip dài hơn (F-P1-04). |
| T5 Lời mời tạo tài khoản | **3** | Hồ sơ: 2 chạm; trang đăng ký 3 bước ("Bước 1/3") | s5, s8-signup-360, `ChutEndScreen.tsx` | Không chặn; lời mời xuất hiện sau buổi tập với lý do cụ thể ("lưu cảm nhận và Hành trình khi đổi điện thoại"). Ở bản khách có dòng "Backend chưa kết nối..." (đây là giới hạn môi trường, nhưng người dùng thật không thấy). Đăng ký bằng email + mã, không mật khẩu bắt buộc: ít ma sát. |
| T6 Chia sẻ bài cho bạn | **3.5** | 1 chạm "Rủ bạn tập cùng" (sau bài) | `shareActions.ts`, `inviteLink.ts:62-65`, `public/tap/co-vai.html` | Tin nhắn "Tập cùng mình 2 phút cổ và vai không? Không cần cài app." + link; không có tên người gửi trong link; bạn mở link vào thẳng chuỗi (đã thử `/?chuoi=co-vai`, s6). Có ảnh xem trước OG cho 4 vùng. Thiếu chữ "miễn phí" trong tin nhắn (F-P1-07). |
| Màn nhỏ 360 / máy tính | **3** | — | s7, s9-desktop-home, d1280 | 360: bố cục không vỡ; chữ phụ đè lên ảnh người (F-P1-03). Máy tính: không có "khung điện thoại", là một thẻ bo góc có cột giữa ~570px, đọc ổn nhưng ảnh bìa màn chào và tab dưới đáy chiếm rộng, nhiều khoảng trống hai bên (F-P1-06). |

**Trung vị luồng chính (T1, T2, T3): 3.0.**

## (c) Khoảnh khắc "muốn bỏ đi"
1. **Màn chào, giây 2–5:** ba dòng lợi ích mơ hồ ("Khám phá cơ thể qua từng chuyển động…", "Chọn lộ trình riêng…" kèm biểu tượng khoá) không nói được app cho xem video bài tập ngắn, miễn phí; khoá gợi ý "phải trả tiền/đăng ký" (F-P1-01).
2. **Hôm nay, thẻ "Chút trợ lý":** chữ "Chút", "trợ lý", "Gợi ý theo quy tắc · chưa dùng AI" là từ nội bộ, người mới sẽ không hiểu "chưa dùng AI" nghĩa gì và có thể nghĩ app thiếu gì đó (F-P1-02).
3. **Chọn vùng xong, thấy khung video tối và chỉ có nút Phát:** nếu mạng yếu hoặc video chậm, không có thông tin tiến trình; tiêu đề "06 · Chuyển động cổ và lưng trên" có số thứ tự nội bộ (F-P1-05).
4. **Độ dài bài ~17–60 giây:** bài rất ngắn ("còn khoảng 1 phút 57 giây" cho cả chuỗi 4 bài) hợp với "vài phút", nhưng có người dùng sẽ thấy quá ít để gọi là một buổi tập (diễn giải, không có dữ liệu hành vi).
5. Không có khoảnh khắc nào bị ép đăng ký hoặc check-in; xác nhận **không có** chặn đường kiểu đó.

## (d) Điểm mạnh đã xác nhận
- **S-1:** 3 chạm từ màn chào tới nút Phát; link bạn bè vào thẳng chuỗi 1 chạm (A: w3, w6, s2, s6).
- **S-2:** Dùng thử không cần tài khoản; đăng ký chỉ là lời mời nhẹ có "Để sau" (A/B: s1, s5, `ChutEndScreen.tsx:241-245`).
- **S-3:** Nút "Tôi đang đau hoặc khó chịu" dẫn tới thông điệp an toàn rõ, nút "Tìm cơ sở y tế gần nhất", không hứa chữa bệnh (A: s10-pain).
- **S-4:** Thị giác ấm, nhất quán, chữ lớn, nút CTA nổi bật, dấu tiếng Việt hiển thị đúng (A: s1, s4, s7).
- **S-5:** Khám phá nói thẳng "Bài học yoga miễn phí", chương trình 7 ngày có từng ngày và thời lượng (A: s4, s11).
- **S-6:** Tin nhắn chia sẻ ngắn, tự nhiên, "Không cần cài app", link không chứa thông tin người gửi (B: `inviteLink.ts:62-65`, `public/tap/co-vai.html`).

## (e) Khuyến nghị theo mức ảnh hưởng
1. (S1, đề xuất Owner xem) Màn chào nêu rõ "video yoga ngắn, miễn phí, không cần tài khoản" bằng một dòng; đổi biểu tượng khoá. Văn bản màn chào có thể thuộc chữ "đã chốt": cần Owner duyệt.
2. (S2) Giải thích hoặc đổi nhãn "Chút trợ lý · chưa dùng AI" bằng lời phổ thông; ẩn phần "chưa dùng AI" khỏi người mới.
3. (S2) Tên bài: bỏ số thứ tự nội bộ ("06 ·") ở màn người dùng.
4. (S2) Tăng độ tương phản chữ lợi ích trên ảnh ở màn 360 (thêm lớp mờ phía sau chữ).
5. (S3) Thêm "miễn phí" vào tin nhắn mời; thêm chip lọc "5 phút" hoặc mức độ ở Khám phá; trên máy tính cân nhắc bố cục thật sự dạng web (hoặc để cột giữa rộng hơn).

## (f) Tôi có bấm "chia sẻ" hoặc "đăng ký" không?
- **Đăng ký:** Không ngay. Tôi chưa có lý do cho tới khi xong một buổi và muốn giữ cảm nhận; lời mời sau buổi tập là đúng thời điểm. Với tôi, lý do "khi đổi điện thoại" yếu; "xem lại tiến bộ/ chuỗi ngày" sẽ thuyết phục hơn (diễn giải).
- **Chia sẻ:** Có thể, nếu bài dễ chịu: nút "Rủ bạn tập cùng" một chạm, tin nhắn tự nhiên, "không cần cài app" giảm ngại. Tôi sẽ không chia sẻ nếu bài không phát được.

## Findings (tóm tắt, chi tiết trong JSON)
F-P1-01 màn chào không nói rõ miễn phí/video; F-P1-02 thuật ngữ "Chút trợ lý/chưa dùng AI"; F-P1-03 tương phản ở 360; F-P1-04 thiếu chip độ dài/độ khó; F-P1-05 tên bài kèm số nội bộ và khung video tối khi chờ; F-P1-06 máy tính nhiều khoảng trống; F-P1-07 tin mời thiếu "miễn phí"; F-P1-08 điểm mạnh 3 chạm; F-P1-09 an toàn khi đau.

```json
{
  "agent": "P1-newcomer", "model": "sonnet",
  "evidence_scope": "Bản dựng cục bộ chế độ khách (Playwright 390x844, 360x740, 1280x900), đọc mã share/welcome/ChutEnd/public tap; không video thật, không backend, không thiết bị thật",
  "scores": {
    "T1": {"score": 2.5, "evidence": ["F-P1-01", "F-P1-02", "F-P1-03"]},
    "T2": {"score": 3.5, "evidence": ["F-P1-08"]},
    "T3": {"score": 3, "evidence": ["F-P1-05"]},
    "T4": {"score": 3, "evidence": ["F-P1-04"]},
    "T5": {"score": 3, "evidence": ["F-P1-08"]},
    "T6": {"score": 3.5, "evidence": ["F-P1-07", "F-P1-08"]}
  },
  "channel_view": { "K-web": "conditional", "K-and-closed": "na", "K-and-prod": "na" },
  "findings": [
    {"id": "F-P1-01", "title": "Màn chào không nói rõ app cho xem video yoga ngắn, miễn phí, không cần tài khoản", "severity": "S1", "evidence_grade": "A",
     "affected": ["N1"], "type": "gap",
     "observation": "Ba dòng lợi ích chung chung; không có chữ 'miễn phí', 'video', thời lượng; biểu tượng khoá đứng cạnh 'Chọn lộ trình riêng'. 'Miễn phí' chỉ xuất hiện sau khi vào Hôm nay/Khám phá.",
     "interpretation": "Người mới từ quảng cáo quyết định trong vài giây; thiếu thông tin cốt lõi (miễn phí, ngắn, không cần tài khoản) và khoá có thể gợi ý trả phí hoặc bắt đăng ký, dễ bỏ đi trước khi bấm Trải nghiệm thử.",
     "recommendation": "Thêm một dòng giá trị cụ thể (video ngắn, miễn phí, không cần tài khoản) và đổi biểu tượng khoá. Văn bản có thể là 'đã chốt': đề xuất để Owner duyệt.",
     "effort": "S", "needs_owner": true,
     "evidence": ["reports/assets/P1/s7-welcome-360.png", "test-results/uxaudit/m390-00-first.png", "src/screens/welcome/WelcomeScreen.tsx:22"]},
    {"id": "F-P1-02", "title": "Thuật ngữ 'Chút trợ lý' và 'Gợi ý theo quy tắc · chưa dùng AI' khó hiểu với người mới", "severity": "S2", "evidence_grade": "A",
     "affected": ["N1", "N2"], "type": "defect",
     "observation": "Thẻ đầu Hôm nay tự giới thiệu 'Chút', 'trợ lý', 'chưa dùng AI'.",
     "interpretation": "Từ nội bộ về cơ chế; người mới không biết 'chưa dùng AI' nghĩa gì và có thể thấy như thiếu tính năng hoặc bối rối.",
     "recommendation": "Dùng lời phổ thông (ví dụ chỉ 'Gợi ý theo vùng bạn chọn'); giữ thông tin AI ở nơi người quan tâm tìm được.",
     "effort": "S", "needs_owner": true,
     "evidence": ["reports/assets/P1/s1-after-trial.png"]},
    {"id": "F-P1-03", "title": "Chữ lợi ích đè lên ảnh người ở màn 360 (tương phản thấp)", "severity": "S2", "evidence_grade": "A",
     "affected": ["N1", "N2"], "type": "defect",
     "observation": "Ở 360x740, dòng 'Khám phá cơ thể qua từng chuyển động' và 'Chọn lộ trình...' chạy ngang vai/cánh tay trong ảnh.",
     "interpretation": "Chữ nhỏ trên nền ảnh sáng khó đọc hơn, nhất là người lớn tuổi hoặc ngoài nắng.",
     "recommendation": "Thêm lớp nền mờ/gradient sau khối chữ hoặc thu hẹp độ rộng khối chữ ở màn hẹp.",
     "effort": "S", "needs_owner": false,
     "evidence": ["reports/assets/P1/s7-welcome-360.png"]},
    {"id": "F-P1-04", "title": "Khám phá thiếu lọc theo độ dài dài hơn hoặc mức độ", "severity": "S3", "evidence_grade": "A",
     "affected": ["N1"], "type": "gap",
     "observation": "Chip thời lượng chỉ 'Dưới 30 giây' và '30 giây – 1 phút'; 38 bài, danh sách phải mở từng nhóm.",
     "interpretation": "Người có 5 phút không có chip phù hợp; phải mở từng nhóm để tìm.",
     "recommendation": "Bổ sung chip thời lượng dài hơn nếu nội dung có; đây là hệ quả đóng băng tính năng nên xét sau M1.",
     "effort": "M", "needs_owner": true,
     "evidence": ["reports/assets/P1/s4-kham-pha.png"]},
    {"id": "F-P1-05", "title": "Tiêu đề bài kèm số nội bộ và khung video tối khi chờ không có trạng thái", "severity": "S2", "evidence_grade": "B",
     "affected": ["N1", "N3"], "type": "defect",
     "observation": "Tên bài hiển thị '06 · Chuyển động cổ và lưng trên'; sau khi bấm Phát khung video đen, chưa quan sát được trạng thái tải (video bị chặn trong môi trường).",
     "interpretation": "Số thứ tự nội bộ làm người mới tưởng thiếu bài; trên 4G chậm khung đen không có thông báo sẽ giống như hỏng.",
     "recommendation": "Ẩn số nội bộ ở màn người dùng; thêm chữ 'Đang tải video…' và thông báo khi không tải được; cần kiểm trên 4G thật (CHƯA CHẠY).",
     "effort": "S", "needs_owner": false,
     "evidence": ["reports/assets/P1/s2-after-region.png", "reports/assets/P1/s3-after-play.png"]},
    {"id": "F-P1-06", "title": "Trên máy tính là thẻ bo góc với cột giữa hẹp, nhiều khoảng trống", "severity": "S3", "evidence_grade": "A",
     "affected": ["N1"], "type": "defect",
     "observation": "1280x900: không có khung điện thoại; nội dung giữ cột ~570px, tab dưới trải toàn chiều rộng.",
     "interpretation": "Dùng được, nhưng nhìn như app mobile phóng to; người mở link từ máy tính có thể thấy ít chuyên nghiệp.",
     "recommendation": "Xem lại bố cục desktop sau M1 hoặc thu tab dưới về cùng cột nội dung.",
     "effort": "M", "needs_owner": false,
     "evidence": ["reports/assets/P1/s9-desktop-home.png", "test-results/uxaudit/d1280-00-first.png"]},
    {"id": "F-P1-07", "title": "Tin nhắn mời bạn không nói 'miễn phí'", "severity": "S3", "evidence_grade": "B",
     "affected": ["N1"], "type": "gap",
     "observation": "Tin: 'Tập cùng mình 2 phút cổ và vai không? Không cần cài app.'",
     "interpretation": "Nói 'không cần cài app' tốt, nhưng thêm 'miễn phí' giảm do dự khi bấm link. Tin này do Owner chốt (29/11).",
     "recommendation": "Đề xuất để Owner xem xét thêm 'miễn phí'.",
     "effort": "S", "needs_owner": true,
     "evidence": ["src/share/inviteLink.ts:62-65"]},
    {"id": "F-P1-08", "title": "Đường vào bài ngắn: 3 chạm từ màn chào, 1 chạm từ link bạn bè", "severity": "S3", "evidence_grade": "A",
     "affected": ["N1", "N3"], "type": "strength",
     "observation": "Trải nghiệm thử → Cổ và vai → Phát; link /?chuoi=co-vai mở thẳng chuỗi; đăng ký là lời mời có 'Để sau', không chặn.",
     "interpretation": "Đáp ứng mục tiêu sản phẩm ≤ 3 chạm; giảm ma sát cho khách đến từ quảng cáo hoặc bạn bè.",
     "recommendation": "Giữ nguyên; bảo vệ bằng kiểm thử khi sửa màn chào.",
     "effort": "S", "needs_owner": false,
     "evidence": ["reports/assets/P1/s2-after-region.png", "reports/assets/P1/s6-invite-landing.png", "src/screens/chut/ChutEndScreen.tsx:241-245"]},
    {"id": "F-P1-09", "title": "Lối 'Tôi đang đau hoặc khó chịu' dẫn tới thông điệp an toàn rõ ràng", "severity": "S3", "evidence_grade": "A",
     "affected": ["N1", "N2"], "type": "strength",
     "observation": "Màn hiển thị lời dừng lại và nghỉ, nút 'Tìm cơ sở y tế gần nhất', nhãn câu cố định không do AI viết; không hứa chữa trị.",
     "interpretation": "Tạo tin cậy và giảm rủi ro uy tín với người mới nhạy cảm; nhãn 'Câu cố định · không do AI viết' hơi nội bộ.",
     "recommendation": "Giữ; có thể đơn giản nhãn nhỏ.",
     "effort": "S", "needs_owner": false,
     "evidence": ["reports/assets/P1/s10-pain.png"]}
  ],
  "not_run": [
    "Video YouTube thật và thumbnail (host bị chặn trong môi trường)",
    "Tạo tài khoản thật / nhận mã email",
    "Màn kết thúc bài (chỉ đọc mã, chưa chạy tới cuối video)",
    "Share sheet hệ điều hành thật; bản live; iPhone/Android thật; mạng 4G thật; TalkBack"
  ]
}
```
