# Báo cáo P4-staff — Giảng viên và Owner (N4)

**Vai:** giảng viên được mời (laptop/máy tính bảng) và Owner (duyệt, bật hiển thị). Sonnet 5.5, effort medium.
**Giả định (có thể sai):** giảng viên không rành kỹ thuật, ngại sai, cần biết "việc tiếp theo là gì" và "đang chờ ai"; Owner duyệt một mình và là người duy nhất khai quyền, chuyên môn, phụ đề.
**Phạm vi bằng chứng:** chỉ đọc. Đã tải và chụp màn đăng nhập staff ở bản cục bộ (`127.0.0.1:5199`, local) và bản live (`motchutyoga.magicpendigital.com/?workspace=owner|teacher`, live, chỉ đọc, không gửi form). Phần sau đăng nhập đánh giá bằng mã `src/staff/*` (B), tài liệu kế hoạch (B) và `docs/status/CONTENT_ELIGIBILITY_2026-12-18.md` (B). Ảnh: `reports/assets/P4-staff/` (`live-owner.png`, `live-teacher.png`, `live-teacherph.png`, `staff-lap.png`, `staff-tab.png`, `live-staff-*.png`).
**CHƯA CHẠY:** mọi thứ cần đăng nhập thật (T2, T3, T4, T5 ở mức giao diện thật); thử MFA thật; thử Content Hub; gửi bài thật; trạng thái duyệt hiện tại trên staging.
**Công cụ:** Playwright (Chromium), đọc mã.

## Quan sát nền (ngoài bảng nhiệm vụ)
- `staff.html` chỉ là trang chuyển hướng `meta refresh` tới `/?workspace=owner`; ở bản live `/staff.html` trả **404 NOT_FOUND** (đã kiểm `curl`, 3 biến thể). Cổng thật là `/?workspace=owner` hoặc `/?workspace=teacher`. Tài liệu cũ và chính `ClassTwoStepNotice.tsx:13` vẫn trỏ `/staff.html` (xem F-P4-staff-01).
- Bản cục bộ không có Supabase nên chỉ hiện "Workspace Owner chưa kết nối" (đúng giới hạn môi trường, không phải lỗi).

## Bảng nhiệm vụ T1–T6

| # | Nhiệm vụ | Điểm | Mức bằng chứng | Tóm tắt (Quan sát → Diễn giải) |
|---|---|---|---|---|
| T1 | Vào cổng staff, hiểu vai trò | 2.5 | A (màn đăng nhập), B | Cổng giảng viên rõ: "chỉ dành cho giáo viên được mời", không có đăng ký mở, giải thích vì sao bị từ chối. Trừ điểm: `/staff.html` live 404; cổng Owner còn tiêu đề "Tùy chỉnh trợ lý AI cho MCY" trong khi AI tắt; cổng giảng viên ghi "MÔI TRƯỜNG STAGING · KHÔNG PHẢI PRODUCTION" và chân trang "Chưa có upload media hoặc publish" trên tên miền đang được dùng để truyền thông (F-02, F-03, F-04). |
| T2 | Giảng viên đưa 1 bài video từ ý tưởng đến hiển thị | 3.0 (chỉ B, chưa chạy thật) | B | Trang đầu trả lời "hôm nay làm gì": 3 ô lớn, mục "Bắt đầu 3 việc", "Đang chờ bạn", "Đang chờ Owner"; wizard dán link YouTube, tự điền thời lượng, xem thẻ như học viên, "Gửi Owner xem"; hướng dẫn có ảnh, nút "?" từng ô, tự lưu nháp trên máy. Số bước giảng viên: ~6 (hướng dẫn "6 bước · 3 phút"). Điểm kẹt: bài duyệt xong vẫn chưa hiện cho học viên cho tới khi Owner bật hiển thị **và** nằm trong khóa đang hiện (`TeacherGuide.tsx`, trạng thái "Đã duyệt"); tên chỉ hiện khi có ≥ 1 chứng chỉ được Owner nhận (`TeacherHome.tsx`); nháp dở chỉ trên máy hiện tại (không đồng bộ giữa máy) (F-05, F-06). |
| T3 | Hồ sơ, chứng chỉ, huy hiệu "Hồ sơ đã được MCY kiểm tra" | 3.0 (B) | B | Danh sách kiểm "Trang của bạn trên app học viên" nói rõ cái gì thiếu; ghi "Bạn không phải bấm gì thêm" khi chờ duyệt; không hứa chữa bệnh trong gợi ý ô "Lưu ý an toàn". Phía học viên: rà soát 2/12 (TT-01..TT-10) tự nhận huy hiệu ✓ chưa cho biết "kiểm cái gì" và chỉ có một lối vào trang giảng viên; một phần đã có kế hoạch/mã (chứng chỉ công khai), chưa kiểm trên máy thật (F-07). |
| T4 | Owner duyệt: khai cho mỗi phiên bản, giới hạn 50/24 giờ, thông báo chạm hạn | 3.0 (B) | B | `ReviewLimitNotice.tsx`: thông báo nổi bật, "giới hạn an toàn, không phải lỗi", nói quy tắc tính lại 24 giờ, không bịa giờ; trần duyệt 50 và đổi hiển thị 200 mỗi 24 giờ. Thiết kế duyệt mỗi phiên cần lời khai riêng (quyết định Owner 30/11) đúng với bản chất "chỉ Owner duyệt" nhưng là điểm nghẽn một người (F-08). |
| T5 | MFA và an toàn tài khoản staff (trải nghiệm) | 3.5 (B) | B | Có đủ trạng thái: cài đặt A1–A4, mã đăng nhập B1–B6, mất thiết bị C1–C2, đặt lại, thiết bị C6; chữ do Owner duyệt bản vẽ 19/12; hai cờ vai mặc định tắt (server quyết định). Chưa chạy thật, đang ở nhánh/staging, chưa chứng minh với người thật (F-09). |
| T6 | Năng lực cung cấp nội dung | 1.5 | B | Kiểm kê 18/12: 0/38 clip và 0/14 bài đọc đạt "ĐỦ" theo bằng chứng trong kho; bộ tối thiểu 1.0 là 15 clip (9 phút 4 giây); quyền (D1), phụ đề (D2), duyệt chuyên môn (D3) đều "THIẾU" trong kho. **Giới hạn công bằng:** PLAN.md ghi Owner báo 18/12 số video đã duyệt trên app nhiều hơn bảng cũ và nhãn Chút 51 bài đã khai; kiểm kê cũng nói phần đã làm có thể nằm trên staging mà kho không thấy. Vì vậy điểm 1.5 phản ánh "chưa có bằng chứng", không phải "chắc chắn chưa làm" (F-01 trong nhóm nội dung, ký hiệu F-P4-staff-10, F-11). |

## Điểm mạnh đã xác nhận
1. **Ngôn ngữ trung thực với giảng viên:** cổng nói thẳng "không có đăng ký giáo viên mở", "đăng nhập không tự cấp quyền" (`teacher.tsx:135, 553`, ảnh `live-teacher.png`, A). Giảng viên bị từ chối biết lý do.
2. **Việc tiếp theo luôn rõ:** `TeacherHome.tsx` gom "Đang chờ bạn" và "Đang chờ Owner", có ghi chú Owner kèm nút "Sửa bài"; bản nháp dở được lưu và nhắc (B).
3. **Hướng dẫn có ảnh và "?" tại từng ô**, nêu ví dụ tốt và điều cần tránh (ví dụ cấm hứa "chữa đau vai gáy") (`TeacherGuide.tsx`, B). Đây là cách chặn tuyên bố y tế ngay từ nguồn.
4. **Giới hạn duyệt được giải thích đúng:** nói là giới hạn, bài chưa mất gì, không bịa giờ mở lại (`ReviewLimitNotice.tsx`, B).
5. **Quyền và riêng tư theo thiết kế:** giảng viên không đọc hồ sơ học viên; MFA do máy chủ quyết định (`plans/active/2026-12-19-staff-mfa.md`, B). Nhiều spec Playwright cho staff tồn tại (`tests/teacher-workspace*.spec.ts`, `staff-mfa.spec.ts`; chưa chạy lại, B).
6. **Hồ sơ và chứng chỉ cân bằng niềm tin và an toàn:** nhãn ✓ có bảng giải thích "không phải bảo đảm kết quả"; không dùng chữ "đã xác thực" (rà soát 2/12, B).

## Điểm kẹt chính (tóm lược)
- Chuỗi giá trị nội dung phụ thuộc **một người duyệt (Owner)**, mỗi phiên bản một lời khai, trần 50/24 giờ: đủ cho 15 clip, nhưng nếu giảng viên nạp nhiều thì thành hàng đợi.
- Học viên chưa thấy bài đã duyệt nếu quên bật hiển thị hoặc bài không nằm trong khóa hiện (hai công tắc, dễ hiểu nhầm là "đã duyệt là lên app").
- Giảng viên không thấy "tại sao bài của tôi chưa lên app" ngoài mục "Theo dõi" (đọc từ hướng dẫn); chưa thử người thật.

## Khuyến nghị
**Chặn truyền thông (nhẹ về công sức, ảnh hưởng uy tín):**
1. Gỡ/sửa chữ cổng Owner "Tùy chỉnh trợ lý AI cho MCY" và "AI và trải nghiệm học tập" cho khớp thực tế (không AI) (F-03). Chữ "đã chốt" không dính; cần Owner xem.
2. Đồng bộ liên kết `/staff.html` (live 404) với cổng thật `/?workspace=...` hoặc thêm tệp chuyển hướng vào bản build (F-01); nếu có giảng viên/Owner nhận liên kết cũ thì kẹt ngay cổng.
3. Hoàn tất bộ tối thiểu 15 clip: quyền, chuyên môn, phụ đề (mục 5 của kiểm kê 18/12) trước khi kéo người dùng đến (F-10).
**Sau M1:** dải "Giảng viên" ở Khám phá, hiện chứng chỉ công khai (TT-01/02); nháp đồng bộ giữa máy; đồng hồ SLA duyệt; thông báo Owner khi có bài chờ (chưa thấy bằng chứng trong mã đã đọc, ghi gap); thử 5 giảng viên thật.

```json
{
  "agent": "P4-staff", "model": "sonnet",
  "evidence_scope": "Màn đăng nhập staff live và local (A, chỉ đọc); phần sau đăng nhập chỉ bằng mã src/staff, plans, docs/status/CONTENT_ELIGIBILITY_2026-12-18.md (B); không đăng nhập thật.",
  "scores": {
    "T1 cổng staff": {"score": 2.5, "evidence": ["F-P4-staff-01", "F-P4-staff-02", "F-P4-staff-03", "F-P4-staff-04"]},
    "T2 giảng viên đưa bài video lên": {"score": 3.0, "evidence": ["F-P4-staff-05", "F-P4-staff-06"]},
    "T3 hồ sơ, chứng chỉ, huy hiệu": {"score": 3.0, "evidence": ["F-P4-staff-07"]},
    "T4 Owner duyệt và giới hạn": {"score": 3.0, "evidence": ["F-P4-staff-08"]},
    "T5 MFA staff": {"score": 3.5, "evidence": ["F-P4-staff-09"]},
    "T6 năng lực cung cấp nội dung": {"score": 1.5, "evidence": ["F-P4-staff-10", "F-P4-staff-11"]}
  },
  "channel_view": { "K-web": "conditional", "K-and-closed": "conditional", "K-and-prod": "not_ready" },
  "findings": [
    {"id": "F-P4-staff-01", "title": "staff.html trả 404 ở bản live; liên kết cũ trỏ vào đó", "severity": "S2", "evidence_grade": "A",
     "affected": ["N4"], "type": "defect",
     "observation": "curl tới /staff, /staff.html, /staff/ trên domain live đều 404 (20/12). Ở dev, staff.html chỉ là meta refresh tới /?workspace=owner. src/classes/ClassTwoStepNotice.tsx:13 vẫn trỏ href=\"/staff.html\".",
     "interpretation": "Giảng viên hoặc Owner dùng liên kết/bookmark cũ sẽ gặp 404 và nghĩ hệ thống hỏng. Không ảnh hưởng học viên khách.",
     "recommendation": "Dùng một địa chỉ chuẩn /?workspace=teacher|owner trong mọi lời mời, tài liệu và ClassTwoStepNotice; hoặc đưa staff.html vào bản build.",
     "effort": "S", "needs_owner": false,
     "evidence": ["staff.html", "src/classes/ClassTwoStepNotice.tsx:13", "reports/assets/P4-staff/live-staff-tab.png"]},
    {"id": "F-P4-staff-02", "title": "Cổng giảng viên nói rõ mục đích và lý do từ chối", "severity": "S3", "evidence_grade": "A",
     "affected": ["N4"], "type": "strength",
     "observation": "Màn /?workspace=teacher: 'chỉ dành cho giáo viên được mời', 'không có đăng ký giáo viên mở', câu giải thích khi chưa có lời mời; bố cục dùng được ở 390 và 820 px.",
     "interpretation": "Giảng viên biết ngay cổng dành cho ai và vì sao có thể bị từ chối; giảm cảm giác bị bỏ rơi.",
     "recommendation": "Giữ nguyên; thêm một cách liên hệ Owner ngay ở thông báo từ chối.",
     "effort": "S", "needs_owner": false,
     "evidence": ["reports/assets/P4-staff/live-teacher.png", "reports/assets/P4-staff/live-teacherph.png", "src/staff/teacher.tsx:135"]},
    {"id": "F-P4-staff-03", "title": "Cổng Owner còn nói về 'trợ lý AI' trong khi AI đã tắt/gỡ khỏi client", "severity": "S3", "evidence_grade": "A",
     "affected": ["N4"], "type": "defect",
     "observation": "Live /?workspace=owner: tiêu đề 'Tùy chỉnh trợ lý AI cho MCY.'; sau đăng nhập mã hiển thị 'AI và trải nghiệm học tập' và 'QUẢN TRỊ · STAGING' (owner.tsx:245-249). Quyết định đã chốt: bản 1.0 không AI.",
     "interpretation": "Owner (hoặc người được mời duyệt) thấy cổng nói điều không còn là việc chính (duyệt nội dung); gây nhầm và mâu thuẫn thông điệp 'không AI' nếu có ai nhìn màn này.",
     "recommendation": "Đổi tiêu đề sang việc đang dùng (duyệt nội dung, hiển thị, đo lường). Cần Owner xem chữ vì là màn staff.",
     "effort": "S", "needs_owner": true,
     "evidence": ["reports/assets/P4-staff/live-owner.png", "src/staff/owner.tsx:245", "src/staff/owner.tsx:249"]},
    {"id": "F-P4-staff-04", "title": "Cổng giảng viên ghi 'STAGING · không phải production' và 'Chưa có upload media hoặc publish' trên tên miền đang dùng truyền thông", "severity": "S2", "evidence_grade": "A",
     "affected": ["N4", "N1"], "type": "decision-risk",
     "observation": "Live /?workspace=teacher có huy hiệu 'MÔI TRƯỜNG STAGING · KHÔNG PHẢI PRODUCTION' và chân trang 'Chưa có upload media hoặc publish'. Backend hiện là staging, chưa có production (PLAN mục 4).",
     "interpretation": "Trung thực về hiện trạng, nhưng giảng viên mới mời sẽ hỏi 'bài của tôi có thật sự lên cho học viên không' và chân trang có thể đã lỗi thời (video đã hiển thị cho khách). Rủi ro do quyết định chưa chuyển backend (B1) chứ không phải lỗi giao diện.",
     "recommendation": "Rà lại hai dòng chữ cho khớp hiện trạng sau khi Owner quyết lịch chuyển backend; không mời đại trà giảng viên trước khi chuyển backend hoặc ghi rõ dữ liệu nháp có được giữ không.",
     "effort": "S", "needs_owner": true,
     "evidence": ["reports/assets/P4-staff/live-teacher.png", "src/staff/teacher.tsx:552", "src/staff/teacher.tsx:623", "PLAN.md"]},
    {"id": "F-P4-staff-05", "title": "Trang đầu giảng viên trả lời 'việc tiếp theo' và 'đang chờ ai'", "severity": "S3", "evidence_grade": "B",
     "affected": ["N4"], "type": "strength",
     "observation": "TeacherHome: 3 ô lớn (Tạo bài video, Tạo khóa, Đọc hướng dẫn); 'Bắt đầu x/3'; 'Đang chờ bạn' (kể cả bản nháp dở, kèm ghi chú Owner); 'Đang chờ Owner'. Hướng dẫn có ảnh, '?' từng ô, ví dụ tốt/tránh.",
     "interpretation": "Giảm nguy cơ giảng viên bỏ dở vì không biết bước kế tiếp; chặn tuyên bố 'chữa bệnh' từ nguồn nội dung.",
     "recommendation": "Giữ; thử thật với ≥ 5 giảng viên trước khi mời rộng (CHƯA CHẠY).",
     "effort": "S", "needs_owner": false,
     "evidence": ["src/staff/TeacherHome.tsx", "src/staff/TeacherGuide.tsx", "tests/teacher-workspace-wave-a.spec.ts"]},
    {"id": "F-P4-staff-06", "title": "Từ 'Đã duyệt' đến 'học viên thấy' còn hai công tắc ẩn: Owner bật hiển thị và bài phải nằm trong khóa đang hiện; tên chỉ hiện khi có ≥ 1 chứng chỉ được nhận", "severity": "S2", "evidence_grade": "B",
     "affected": ["N4", "N1"], "type": "gap",
     "observation": "Hướng dẫn trạng thái: 'Học viên thấy bài khi Owner bật hiển thị, qua một khóa đang hiện'. TeacherHome: 'Học viên chỉ thấy tên khi bạn có ít nhất một chứng chỉ được Owner nhận'. Nháp dở chỉ lưu trên máy này.",
     "interpretation": "Giảng viên dễ hiểu 'đã duyệt = đã lên app'. Bài lên app nhưng thiếu tên người dạy làm yếu niềm tin với N2 (người thận trọng). Chưa có bằng chứng người thật hiểu.",
     "recommendation": "Một dòng trạng thái thống nhất 'Học viên đã thấy / chưa thấy vì ...' ở mỗi bài (có thể đã có ở mục Theo dõi; kiểm bằng thử thật). Sau M1.",
     "effort": "M", "needs_owner": false,
     "evidence": ["src/staff/TeacherGuide.tsx", "src/staff/TeacherHome.tsx"]},
    {"id": "F-P4-staff-07", "title": "Huy hiệu '✓ Hồ sơ đã được MCY kiểm tra' chưa cho học viên biết kiểm cái gì; chỉ một lối vào trang giảng viên", "severity": "S2", "evidence_grade": "B",
     "affected": ["N1", "N2", "N4"], "type": "gap",
     "observation": "Rà soát 2/12 (TT-01, TT-02, TT-07): học viên chỉ thấy ✓ và chữ chung chung; trang giảng viên chỉ mở từ thẻ trên trang bài học. Đã có kế hoạch hiện chứng chỉ công khai; trạng thái trên Preview không kiểm được ở đây (CHƯA CHẠY).",
     "interpretation": "Với N2, niềm tin vào người dạy là điều kiện bắt đầu; huy hiệu không giải thích dễ bị coi là trang trí. Đây là điểm cần đối chiếu với P2-cautious.",
     "recommendation": "Hoàn tất hiện chứng chỉ có tên, dòng 'không thay thế ý kiến bác sĩ'; thử với 5 người trước khi bật rộng. Không dùng chữ 'đã xác thực'.",
     "effort": "M", "needs_owner": true,
     "evidence": ["plans/backlog/2026-12-02-teacher-trust-ux-review.md", "plans/active/2026-12-02-teacher-certificates-public.md"]},
    {"id": "F-P4-staff-08", "title": "Duyệt là điểm nghẽn một người; thông báo chạm hạn 50/24 giờ được viết tốt", "severity": "S3", "evidence_grade": "B",
     "affected": ["N4"], "type": "decision-risk",
     "observation": "ReviewLimitNotice: nổi bật, 'giới hạn an toàn, không phải lỗi', không bịa giờ mở lại. REVIEW_DAILY_LIMIT=50, VIS_DAILY_LIMIT=200. Người duyệt chuyên môn là Owner (quyết định 30/11), mỗi phiên bản một lời khai.",
     "interpretation": "Đủ cho bộ 15 clip (50 lượt/24 giờ). Rủi ro chỉ xuất hiện khi nhiều giảng viên nạp bài cùng lúc: hàng đợi và giảng viên không biết sẽ chờ bao lâu. Là hệ quả quyết định, không phải lỗi.",
     "recommendation": "Sau M1: cho giảng viên biết 'thường được xem trong N ngày' sau khi Owner chọn N; cân nhắc người duyệt thứ hai (đã có thiết kế reviewer-role, Owner chưa chốt).",
     "effort": "M", "needs_owner": true,
     "evidence": ["src/staff/ReviewLimitNotice.tsx", "src/staff/bulkReview.ts:13", "plans/backlog/reviewer-role-design.md"]},
    {"id": "F-P4-staff-09", "title": "MFA staff có đủ trạng thái và chữ do Owner duyệt; chưa chạy với người thật", "severity": "S3", "evidence_grade": "B",
     "affected": ["N4"], "type": "strength",
     "observation": "StaffMfaGate.tsx: cài đặt, nhập mã, mất thiết bị, đặt lại, danh sách thiết bị; server quyết định (hai cờ theo vai, mặc định tắt); Owner duyệt bản vẽ 19/12 và trả lời các câu mở 20/12. Test: tests/staff-mfa-*.test.mjs, staff-mfa.spec.ts (chưa chạy lại).",
     "interpretation": "Giảm rủi ro hộp thư bị lộ dẫn tới duyệt/xóa nội dung. Cần thử thật vì lỗi cổng đăng nhập khóa cả giảng viên.",
     "recommendation": "Thử MFA với một giảng viên thật và một lần mất thiết bị trước khi bật cờ vai cho giảng viên.",
     "effort": "S", "needs_owner": false,
     "evidence": ["src/staff/StaffMfaGate.tsx", "plans/active/2026-12-19-staff-mfa.md", "PLAN.md"]},
    {"id": "F-P4-staff-10", "title": "0/38 clip và 0/14 bài đọc có bằng chứng 'ĐỦ' (quyền, phụ đề, chuyên môn) trong kho; bộ tối thiểu 15 clip", "severity": "S1", "evidence_grade": "B",
     "affected": ["N1", "N2", "N3", "N4"], "type": "gap",
     "observation": "CONTENT_ELIGIBILITY_2026-12-18.md: không clip nào đạt D1+D2+D3+D4 trong kho; rightsStatus pending, channelCaptionsVerified false, expertStatus pending; bộ tối thiểu = 15 clip (9 phút 4 giây); gentle 01 và 10 còn là clip dự phòng của màn đau/dừng. Báo cáo tự nêu giới hạn: hồ sơ duyệt thật nằm trên staging và Owner đã báo (18/12, lời Owner) số video đã duyệt nhiều hơn bảng.",
     "interpretation": "Nội dung đang hiển thị cho khách chưa có bằng chứng quyền/chuyên môn/phụ đề trong kho; truyền thông dẫn người dùng vào đúng những clip này. Đã xếp S1 (không S0) vì bằng chứng là 'thiếu trong kho', không phải 'xác nhận chưa làm', và Owner báo phần duyệt có thể đã ghi ở staging. Cần Owner đối chiếu trên Content Hub để chốt.",
     "recommendation": "Làm việc 1–4 của mục 5 kiểm kê (đối chiếu trạng thái, xác nhận ai quay, duyệt chuyên môn 15 clip, quyết định phụ đề) TRƯỚC khi truyền thông; ẩn 23 clip và 14 bài đọc chưa duyệt.",
     "effort": "M", "needs_owner": true,
     "evidence": ["docs/status/CONTENT_ELIGIBILITY_2026-12-18.md", "PLAN.md mục 3 dòng 10d"]},
    {"id": "F-P4-staff-11", "title": "Nếu không có bản chụp danh mục từ máy chủ, app dùng gói đóng sẵn: 38 clip chưa duyệt đều hiện", "severity": "S2", "evidence_grade": "B",
     "affected": ["N1", "N2", "N3"], "type": "decision-risk",
     "observation": "CONTENT_ELIGIBILITY mục 4.3 rủi ro 2: khi không có snapshot hợp lệ, danh mục đóng gói sẵn hiện cả 38 clip chưa qua duyệt nào (src/courses/contentSnapshot.ts).",
     "interpretation": "Khách lần đầu mở app khi mạng kém có thể thấy nội dung chưa duyệt; trái với tinh thần cổng nội dung nhưng không phải lỗi chức năng. Cần Owner quyết đóng gói 15 hay 38.",
     "recommendation": "Owner quyết đóng gói sẵn 15 clip (việc 11 trong kiểm kê); thử thấy gì khi lần đầu offline (đối chiếu P1/T1).",
     "effort": "M", "needs_owner": true,
     "evidence": ["docs/status/CONTENT_ELIGIBILITY_2026-12-18.md", "src/courses/contentSnapshot.ts"]},
    {"id": "F-P4-staff-12", "title": "Không đủ bằng chứng về giảng viên thật dùng luồng soạn bài", "severity": "S2", "evidence_grade": "C",
     "affected": ["N4"], "type": "gap",
     "observation": "Chưa chạy đăng nhập thật, wizard, MFA thật, Content Hub. Chưa có số liệu giảng viên thật (đang một giảng viên đầu tiên GV1 theo kiểm kê). Chỉ có spec Playwright và mã.",
     "interpretation": "Điểm T2–T5 là ước lượng từ mã, nên không dùng một mình để quyết định; thiếu lượt thử người thật.",
     "recommendation": "Một buổi thử có người quan sát với 3–5 giảng viên (hoặc GV1 và 2 người mới) trước khi mời thêm.",
     "effort": "M", "needs_owner": true,
     "evidence": ["tests/teacher-workspace.spec.ts", "tests/teacher-workspace-wave-a.spec.ts"]}
  ],
  "not_run": [
    "Đăng nhập vai giảng viên/Owner thật (T2, T3, T4)",
    "Wizard tạo bài, gửi duyệt, Content Hub, khai lời duyệt thật",
    "MFA thật (cài, mã, mất thiết bị, đặt lại)",
    "Đối chiếu trạng thái duyệt hiện tại 15 clip trên staging",
    "Giảng viên thật trên máy tính bảng thật; TalkBack/iOS cho staff",
    "Chạy lại Playwright staff (chỉ đọc spec)"
  ]
}
```
