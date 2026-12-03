# Chữ trên trang giảng viên và chứng chỉ: tên thương hiệu, vi/en — đề xuất 2026-12-03

Nguồn: Owner 3/12 trả lời Q5 ("MCY chỉ là tên quy ước nội bộ, với khách hàng có thể phải dùng tên thương hiệu; hãy phân tích và đề xuất nội dung phù hợp; sẽ có Tiếng Việt và Tiếng Anh"). **Owner duyệt 3/12** (một chỗ sửa: nhãn trên chứng chỉ "Đã duyệt tháng …" / "Reviewed …", dòng cuối bảng ✓ theo đó là "Duyệt lần gần nhất"; A Little Yoga dùng được trong chữ đồng ý en và trang riêng tư; giữ nội dung giảng viên tiếng Việt kèm dòng báo). Đã làm ở [kế hoạch](../active/2026-12-03-teacher-wording-vi-en.md); bản dưới là đề xuất gốc. Không phải tư vấn pháp lý (Owner 3/12: chưa cần luật sư lúc này); chữ dưới đây chỉ chọn cách nói **ít hứa hẹn nhất**, việc đó giảm rủi ro nhưng không thay rà pháp lý sau này.

## 1. Hiện trạng
- Tên công khai đã chốt: vi **Một chút yoga** (`brand.name`), en **A Little Yoga** (Owner chọn 27/9; hướng dẫn thương hiệu ghi "chưa kiểm với người dùng nói tiếng Anh trước khi ra quốc tế").
- Phía học viên đang lẫn: khoảng 20 chỗ ở `src/courses`, `src/i18n`, `src/screens/account`, `src/screens/help` còn viết "MCY" (ví dụ "MCY ghi nhớ tiến độ phát…", "Liên hệ MCY"), trong khi trang riêng tư, tiêu đề tab và thẻ chia sẻ dùng "Một chút yoga". Mục chứng chỉ thêm 5 chỗ "MCY" ở `TeacherScreen.tsx`, và vài chỗ trong chữ đồng ý của giảng viên.
- Trang giảng viên **chỉ có tiếng Việt, viết cứng trong TSX**. Các màn khác đã có từ điển `vi-VN` / `en-US` (`src/i18n/*.ts`, `formatMessage`). Hướng dẫn thương hiệu ghi giao diện tiếng Anh vẫn là "bản xem trước nội bộ chưa biên tập". Nhãn chuyên môn (`expertiseLabel`) và ngôn ngữ dạy cũng chỉ có tiếng Việt.
- Nội dung do giảng viên viết (tên, giới thiệu, tên chứng chỉ, nơi cấp) là một ngôn ngữ, **không dịch**; chỉ phần khung giao diện dịch được.

## 2. Nguyên tắc đề xuất
1. **Trong câu dùng "chúng tôi" / "we", không lặp tên thương hiệu.** Trang riêng tư đã nói "chúng tôi"; tên dài ("Một chút yoga" 14 ký tự, "A Little Yoga" 13) lặp ba lần trong một màn 390 px làm trang nặng và nghe như quảng cáo. Tên đầy đủ chỉ ở nơi cần chỉ rõ chủ thể: chữ đồng ý của giảng viên, chính sách riêng tư, trang cửa hàng.
2. **Nhãn ngắn bỏ chủ ngữ** ("Đã xem tháng 11/2026"); câu giải thích bên dưới mới nói "chúng tôi". Trong ứng dụng, chủ thể là hiển nhiên.
3. **Động từ yếu, không lời hứa.** vi: "xem", "đối chiếu"; tránh "xác minh", "xác thực", "chứng nhận", "kiểm định", "bảo đảm", "kiểm tra" (đang dùng, nghe gần "verified"). en: "reviewed", "looked at"; tránh "verified", "certified", "accredited", "approved", "guaranteed". Mọi chỗ có dấu ✓ đều kèm câu "không phải lời bảo đảm".
4. **Khóa từ điển, không viết cứng**: chuyển chữ trang giảng viên sang `src/i18n/teacher.ts` (hai bản), dùng `formatMessage`. Chỗ tiếng Việt không đổi giữ nguyên từng chữ để test cũ còn đúng.
5. **Số nhiều tiếng Anh**: dùng `Intl.PluralRules` (Safari 13+, iOS 15 có) hoặc đặt câu không cần số nhiều ("Yoga certificates: 3").
6. **Ngày theo ngôn ngữ**: `11/2026` (vi) và `Nov 2026` (en), tránh `11/2026` trong tiếng Anh vì dễ đọc nhầm ngày/tháng.

## 3. Bảng chữ (vi hiện tại → vi đề xuất → en đề xuất)
| Chỗ | vi hiện tại | vi đề xuất | en đề xuất |
|---|---|---|---|
| Mục chứng chỉ | Chứng chỉ yoga | (giữ) | Yoga certificates |
| Dòng cấp | Cấp bởi {nơi cấp} · {năm} | (giữ) | Issued by {issuer} · {year} |
| Nhãn đã xem | MCY đã xem tháng 11/2026 | Đã xem tháng 11/2026 | Reviewed Nov 2026 |
| Mở/ẩn ảnh | Xem ảnh chứng chỉ / Ẩn ảnh chứng chỉ | (giữ) | View certificate image / Hide image |
| PDF | Xem chứng chỉ (PDF) · mở ở trình duyệt | (giữ) | View certificate (PDF) · opens in your browser |
| Link nơi cấp | Kiểm tra tại nơi cấp | (giữ) | Check with the issuer |
| Ghi chú cuối mục | MCY xem chứng chỉ giảng viên gửi; đây không phải lời bảo đảm về kết quả tập và không thay thế ý kiến bác sĩ. | Chúng tôi đã xem các chứng chỉ giảng viên gửi. Đây không phải lời bảo đảm về kết quả tập và không thay thế ý kiến bác sĩ. | We looked at the certificates this teacher sent us. This is not a promise of results and does not replace a doctor's advice. |
| Tên dấu ✓ (trình đọc màn hình, tiêu đề bảng) | Hồ sơ đã được MCY kiểm tra | Đã xem chứng chỉ | Certificates reviewed |
| Bảng ✓, đoạn 1 | MCY đã xem chứng chỉ yoga giảng viên gửi và đối chiếu thông tin trên hồ sơ này. | Chúng tôi đã xem chứng chỉ yoga giảng viên gửi và đối chiếu với thông tin trên trang này. | We looked at the yoga certificates this teacher sent us and compared them with the details on this page. |
| Bảng ✓, đoạn có link | Có chứng chỉ kèm link tra cứu do nơi cấp quản lý. MCY không đứng ra bảo đảm nơi cấp; bạn có thể tự kiểm tra ở link. | Có chứng chỉ kèm liên kết tra cứu do nơi cấp quản lý. Chúng tôi không bảo đảm cho nơi cấp; bạn có thể tự kiểm tra ở liên kết đó. | Some certificates link to a lookup page run by the issuer. We do not vouch for issuers; you can check there yourself. |
| Bảng ✓, đoạn cuối | Nhãn này **không** phải lời bảo đảm về kết quả tập, và không phải chứng nhận chất lượng. Hãy nghe cơ thể bạn và dừng khi thấy đau. | Dấu này **không** phải lời bảo đảm về kết quả tập, cũng không phải chứng nhận chất lượng. Hãy nghe cơ thể bạn và dừng khi thấy đau. | This mark is **not** a promise of results or a quality award. Listen to your body and stop if something hurts. |
| Bảng ✓, dòng cuối | Kiểm lần gần nhất: 11/2026 | Xem lần gần nhất: 11/2026 | Last reviewed: Nov 2026 |
| Thẻ giảng viên ở bài học | 3 chứng chỉ yoga | (giữ) | Yoga certificates: 3 |
| Các mục khác | Phù hợp với ai · Thử miễn phí ★ · Lưu ý · Câu chuyện · Cách dạy · Video giới thiệu | (giữ) | Who it suits · Try it free · Good to know · Story · Teaching style · Intro video |
| Dòng khóa | 5 bài · khoảng 22 phút | (giữ) | 5 lessons · about 22 min (số nhiều qua `Intl.PluralRules`) |
| Số năm | 6 năm dạy | (giữ) | 6 years teaching |
| Trạng thái | Đang mở trang giảng viên… / Trang giảng viên này hiện không hiển thị. | (giữ) | Opening teacher page… / This teacher page isn't available right now. |

Tiếng Anh chỉ là bản nháp để Owner đọc; cần người biên tập tiếng Anh trước khi ra ngoài, như hướng dẫn thương hiệu đã ghi cho cả giao diện en.

## 4. Chỗ giữ tên thương hiệu đầy đủ (cố ý)
- **Chữ đồng ý của giảng viên** (`TeacherCertificatePublic`, `TeacherCertificates`, `TeacherPortrait`): "Tôi đồng ý cho **Một chút yoga** công khai tệp này…" thay "MCY". Chữ đồng ý có phiên bản (`teacher-certificate-public-2026-12-02`): đổi chữ thì tăng phiên bản. Hiện chưa có đồng ý thật nào trên staging (0 hàng), nên đổi lúc này không làm mất đồng ý của ai.
- **Chính sách riêng tư** đã dùng "chúng tôi" và "Một chút yoga"; mục 9 mới (v0.7) theo đúng lệ đó. Chưa có bản tiếng Anh của chính sách; khi bật giao diện en cho người dùng ngoài, cần bản en cùng lúc.
- **Trang cửa hàng Play**: dùng tên đầy đủ, không dùng "đã xác minh/chứng nhận" cho giảng viên (đã ghi ở `PLAY_CONSOLE_DRAFTS.vi.md` mục 2a).

## 5. Việc Owner cần quyết
1. Đồng ý **nguyên tắc 1–3** (dùng "chúng tôi", nhãn bỏ chủ ngữ, động từ yếu)? Nếu muốn tên thương hiệu hiện trên nhãn, chữ thành "Một chút yoga đã xem tháng 11/2026" (dài hơn khoảng 16 ký tự trên màn hẹp).
2. Tên **A Little Yoga** chưa kiểm với người dùng nói tiếng Anh: dùng trong chữ đồng ý en và trang riêng tư en được không, hay giữ giao diện en ở dạng thử cho tới khi kiểm?
3. Học viên en sẽ thấy khung tiếng Anh nhưng nội dung giảng viên (giới thiệu, tên chứng chỉ) bằng tiếng Việt. Đề xuất: giữ, hiện thêm dòng "Trang này do giảng viên viết bằng tiếng Việt." (en). Hay ẩn trang giảng viên với học viên en cho tới khi có giảng viên viết tiếng Anh?
4. Khi Owner duyệt: một lát nhỏ chuyển chữ sang `src/i18n/teacher.ts` (vi + en), đổi các chỗ có "MCY", tăng phiên bản chữ đồng ý, cập nhật Playwright. Việc đổi hơn 20 chỗ "MCY" còn lại ở phía học viên nên là đợt riêng, không nằm trong lát này.
