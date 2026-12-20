# P3-regular — Người tập đều có tài khoản (N3)

**Phần mở**
- **Vai:** N3, người đã dùng vài ngày, muốn có thói quen, xem tiến triển trung thực, lưu bài, giữ dữ liệu khi đổi máy. Mô hình Sonnet 5.5, effort medium.
- **Giả định (có thể sai):** N3 dùng điện thoại 390×844, quay lại gần như mỗi hai ba ngày, không đọc tài liệu chính sách, tin vào lời hứa trên nút bấm hơn là chữ nhỏ cuối trang.
- **Bằng chứng:** (1) Local = Vite dev `127.0.0.1:5199`, chế độ khách, không backend. (2) Live = `motchutyoga.magicpendigital.com`, chỉ đọc, chế độ khách (welcome → thử → Hôm nay → Hành trình → Cá nhân → mở form tạo tài khoản, không gửi). (3) Mã `src/` và tài liệu (hạng B). Dữ liệu "ngày 2" do tôi gieo vào `localStorage` (`mcy.guest.journal.v1`, `mcy.practice.log.v1`) rồi tải lại trang; điều này mô phỏng đóng/mở trình duyệt, không phải dùng thật nhiều ngày.
- **Công cụ:** Playwright Chromium (một trình duyệt mỗi lần), đọc mã. Ảnh ở `reports/assets/P3-regular/` (12 tệp).
- **CHƯA CHẠY:** đăng nhập thật, đồng bộ, đồng ý (consent) có ghi sổ, xoá tài khoản, merge bài đã lưu lúc đăng nhập, phát video (YouTube bị chặn trong môi trường này nên chưa xem được một buổi tập trọn vẹn đến màn "Buổi vừa rồi"; màn đó được đánh giá bằng mã), Android, iOS, TalkBack, nhiều ngày thật, đổi múi giờ.

## Bảng T1–T7

| Nhiệm vụ | Điểm | Quan sát (nguồn) | Diễn giải |
|---|---|---|---|
| **T1** Sau bài đầu, đi đâu tiếp | 3 | Sau một buổi Chút, màn "Buổi vừa rồi" có tóm tắt "Đã xem x/y bài", "Tuần này: n buổi", câu hỏi cảm nhận, rồi mục "Lần sau, thử <vùng>?" kèm lý do, và nút "Xem Hành trình" (`src/screens/chut/ChutEndScreen.tsx:197-230`, B). Ngày 2: Hôm nay đổi tiêu đề thành "Hôm nay bạn muốn bắt đầu thế nào?", có dòng "Lần trước bạn xem 2 trên 4 bài rồi dừng… bản ngắn 2 bài, nếu bạn muốn", tuần có chấm theo ngày (`assets/P3-regular/home-day2.png`, local, A). Chương trình 7 ngày nằm ở Khám phá, mỗi ngày hai bài ngắn, "Nghỉ vài ngày không mất gì, không có chuỗi để giữ" (local, A). Hết ngày, nút "Bắt đầu ngày n+1" (`ProgrammeParts.tsx:60-96`, B). | Có đường đi tự nhiên cho ngày mai. Thẻ chương trình 7 ngày chỉ hiện ở Hôm nay sau khi đã bắt đầu (`ProgrammeCards.tsx:21-23`); người chưa vào Khám phá không thấy lời mời ở Hôm nay. Chưa xem được màn cuối bằng video thật. |
| **T2** Check-in / phản hồi | 3.5 | Bốn lựa chọn sau buổi: Dễ chịu hơn, Như cũ, Khó chịu hơn, Chưa rõ, cộng "Bỏ qua: Không ghi gì. Bỏ qua không bị tính là tốt hơn hay kém hơn." Ghi chú: "Chút không tính phần trăm và không so sánh bạn với ai" (`ChutEndScreen.tsx:222-228`, B). "Khó chịu hơn" → "Nghỉ ngơi cũng là một lựa chọn tốt…", không gợi bài tiếp (dòng 200, 203). Check-in có "không khó chịu / chưa rõ / bỏ qua" là trạng thái riêng (`CheckinScreen.tsx`, `PRODUCT_DECISIONS.md:5`). Không có `%` nào trong `screens/journey`, `screens/checkin`, `JourneyScreen.tsx` (grep, B). Đã thấy trên Hành trình: "Cảm nhận chung sau buổi: Khó chịu hơn" (local, A). | Trung thực, không phạt khi bỏ qua, không tạo cảm giác tội lỗi. Điểm nhỏ: chọn "Khó chịu hơn" xong màn vẫn hiển thị khối "Tuần này" nhẹ, không phải lỗi. |
| **T3** Hành trình | 3 | Rỗng (live): "Chưa có bản ghi nào… Ghi nhận cơ thể hôm nay… bạn không cần ghi mỗi ngày", "Ngày chưa ghi vẫn giữ nguyên khoảng trống. MCY không tự ước tính hoặc gọi đó là tiến bộ" (`live-journey-empty.png`, A). Có dữ liệu (local): lịch 7 ngày với "Chưa ghi" / "n lần ghi cảm nhận"; nhiều bản ghi một ngày hiện thành các nhãn chọn được theo giờ; "Theo từng vùng" nói "Chưa đủ lần ghi để nói về xu hướng" khi chỉ có 1 điểm (A). Tuần: "Tuần này: 3 buổi tập · khoảng 6 phút · Hay tập: Toàn thân" và chấm ngày (`journey-seeded.png`, A). | Tôn trọng khoảng trống, không ép thói quen. Ma sát nhỏ: xem F-P3-09, F-P3-10. |
| **T4** Quay lại hôm sau | 3 | Đóng/mở lại (context mới mang theo `localStorage`): nhật ký và nhật ký tập còn nguyên, màn chào không hiện lại, Hôm nay chuyển sang trạng thái "quay lại" (local, A). Spec `tests/guest-journal.spec.ts:54-93` kiểm tải lại giữ bản ghi (B). `useLearnerContinuation` **không phải** tính năng "tiếp tục bài đang xem": nó là bộ bảo vệ dữ liệu cũ khi lưu bất đồng bộ (`src/app/useLearnerContinuation.ts`, B). Tôi không tìm thấy nút "tiếp tục video đang dở" ở Hôm nay; "tiếp tục" duy nhất là "Bắt đầu ngày n" của chương trình 7 ngày và gợi ý Chút theo luật. Có tiến độ phát cục bộ nhưng tôi không kiểm được (CHƯA CHẠY). | Quay lại không mất gì trong cùng trình duyệt. Người tập đều không có điểm "nối tiếp đúng chỗ đã dừng" trong video (không ghi nhận là lỗi; chỉ là khoảng trống tính năng). |
| **T5** Nhắc tập / thông báo | 1.5 | Không có nhắc tập cho 1.0: `PLAN.md:15` (M2: "nhắc tập Android"), `docs/release/RC1_SCOPE.vi.md:23` ("Không thuộc RC1: … nhắc tập cục bộ"), kế hoạch hoàn thành M1: "nhắc tập Android (không có plugin thông báo)". Chuông thông báo hiện chỉ phục vụ lớp học trực tiếp, chỉ trên web có backend (`src/notifications/notifyDevice.ts:1-3`). | Đúng phạm vi đã chốt, nhưng với N3 đây là cơ chế giữ thói quen chính còn thiếu. Gắn `decision-risk`. Đã ghi nhận có chủ đích nên không tính là lỗi triển khai. |
| **T6** Tài khoản, đồng bộ | 2.5 | Form tạo tài khoản bằng email + mã xác minh, có chọn ngôn ngữ email, và nói rõ "Email chỉ dùng để đăng nhập" (live & local, A, **không gửi**). Bài đã lưu của khách được gộp vào tài khoản một lần lúc đăng nhập (`src/sync/accountSync.ts:3-7`, B). Phiên tập đồng bộ chỉ khi có đồng ý dữ liệu sức khoẻ (X3, `ChutEndScreen.tsx` B). **Nhật ký check-in của khách không được đưa lên và không hiển thị khi đã đăng nhập** (`app/predicates.ts:32-35`, `app/state.tsx:36`, `app/guestJournal.ts:3-6`, B). Màn Quyền riêng tư của khách liệt kê từng mục đồng ý riêng (local, A). Xoá tài khoản có màn trong app (`AGENTS.md`), CHƯA CHẠY. | Thiết kế đồng ý tách mục đích tốt. Nhưng xem F-P3-05 (lời mời "giữ khi đổi điện thoại" so với việc nhật ký khách bị ẩn). |
| **T7** Ngôn ngữ, thiết bị khác | 3 | Báo trước ở nhiều chỗ: check-in "Chỉ lưu trên máy này, không gửi đi đâu. Bạn có thể xóa trong Hành trình." (`i18n/checkin.ts:44`); Hành trình "Ghi nhận khi chưa đăng nhập chỉ nằm trên máy này. Xóa dữ liệu trình duyệt hoặc gỡ app cũng xóa chúng." (A); câu hỏi sau buổi "Nếu bạn chưa có tài khoản, câu trả lời chỉ ở trên máy này"; chương trình 7 ngày "Đổi máy hoặc xóa dữ liệu trình duyệt thì tiến độ này mất." (A); màn chào "Đăng nhập để lưu check-in và xem lại trong Hành trình" (live, A). Sản xuất chỉ tiếng Việt (quyết định Owner); bản local còn hiện "VI / EN*" ở màn chào (local, A; bản live không hiện). | Được báo trước rõ, đúng quyết định Owner. Thiếu: không có cách xuất/sao lưu cho khách (F-P3-08). |

## Vòng lặp quay lại (chỉ nêu bằng chứng)
**Điều kéo người ta quay lại hiện có:** (1) Hôm nay đổi sang trạng thái "quay lại" với gợi ý theo luật có lý do và bản ngắn sau khi dừng sớm (A). (2) Chương trình 7 ngày, mỗi ngày hai bài ngắn, "Tiếp theo" (A). (3) Mục "Lần sau, thử <vùng>?" sau buổi (B). (4) Tuần có chấm theo ngày, "Chia sẻ nhịp tuần", "Rủ bạn" (A/B). **Điều thiếu:** không có nhắc (M2); không có tải lại/đưa dữ liệu cũ khi sang tài khoản; không có "tiếp tục đúng chỗ video"; không có đường lấy lại dữ liệu khi đổi máy với khách. Thiết kế cố ý tránh chuỗi ngày (streak), nên "kéo" chủ yếu dựa vào động lực nội tại của người dùng.

## Điểm có nguy cơ mất dữ liệu cảm nhận được
1. Tạo tài khoản xong, lịch sử check-in đã ghi lúc khách biến mất khỏi Hành trình (F-P3-05).
2. Nhật ký khách tự cắt còn 60 bản, nhật ký tập 60 buổi/8 tuần, không báo (F-P3-07).
3. Xoá dữ liệu trình duyệt/gỡ app xoá hết (đã báo trước, F-P3-08).

## Điểm mạnh đã xác nhận
Xem các finding `strength`: F-P3-01 đến F-P3-04, kèm cách kiểm.

## Khuyến nghị phân loại
**Sửa trước truyền thông (nhẹ, không cần tính năng mới):** F-P3-05 (đổi câu chữ lời mời hoặc báo "bản ghi trên máy này sẽ không chuyển sang tài khoản"), F-P3-11 (rà màn Quyền riêng tư cho khách). **Có thể sau (theo PLAN.md):** nhắc tập (M2), F-P3-07, F-P3-08, F-P3-09, F-P3-10. Mọi thay đổi chữ "đã chốt" cần Owner duyệt.

```json
{
  "agent": "P3-regular", "model": "sonnet",
  "evidence_scope": "Local guest build (Playwright 390x844, seeded localStorage to simulate day 2), live site read-only guest pass, source code and PLAN/RC1 docs. No real sign-in, sync, video playback, device or multi-day test.",
  "scores": {
    "T1 sau bai dau tiep di dau": {"score": 3, "evidence": ["F-P3-02"]},
    "T2 check-in va phan hoi trung thuc": {"score": 3.5, "evidence": ["F-P3-01"]},
    "T3 man Hanh trinh": {"score": 3, "evidence": ["F-P3-04", "F-P3-09", "F-P3-10"]},
    "T4 quay lai hom sau": {"score": 3, "evidence": ["F-P3-03", "F-P3-12"]},
    "T5 nhac tap va thong bao": {"score": 1.5, "evidence": ["F-P3-06"]},
    "T6 tai khoan va dong bo": {"score": 2.5, "evidence": ["F-P3-05", "F-P3-11", "F-P3-13"]},
    "T7 doi ngon ngu va thiet bi": {"score": 3, "evidence": ["F-P3-07", "F-P3-08"]}
  },
  "channel_view": { "K-web": "conditional", "K-and-closed": "conditional", "K-and-prod": "conditional" },
  "findings": [
    {"id": "F-P3-01", "title": "Phan hoi sau buoi trung thuc, bo qua khong bi tinh, khong phan tram", "severity": "S3", "evidence_grade": "B", "affected": ["N2", "N3"], "type": "strength",
     "observation": "Man 'Buoi vua roi' co 4 lua chon + Bo qua ('khong bi tinh la tot hon hay kem hon'), ghi chu 'khong tinh phan tram', sau 'Kho chiu hon' goi nghi ngoi va khong goi bai tiep; grep khong thay ky hieu % trong man Hanh trinh va check-in; Hanh trinh hien 'Cam nhan chung sau buoi: Kho chiu hon' (local, A).",
     "interpretation": "Dung nguyen tac trung thuc cua Owner; khong tao cam giac toi loi.", "recommendation": "Giu nguyen; khong them diem so hay phan tram khi M2 them nhip tuan.", "effort": "S", "needs_owner": false,
     "evidence": ["src/screens/chut/ChutEndScreen.tsx:197-230", "src/i18n/reflection.ts:16", "reports/assets/P3-regular/journey-sau-tap.png"]},
    {"id": "F-P3-02", "title": "Co duong di tiep tu nhien sau buoi tap va ngay 2", "severity": "S3", "evidence_grade": "A", "affected": ["N1", "N3"], "type": "strength",
     "observation": "Sau buoi: goi y vung ke tiep co ly do, nut Xem Hanh trinh; ngay 2 Hom nay doi tieu de, co dong 'Lan truoc ...', ban ngan sau khi dung som, tuan co cham ngay; chuong trinh 7 ngay co 'Nghi vai ngay khong mat gi, khong co chuoi de giu'.",
     "interpretation": "Tao thoi quen nhe, khong ep.", "recommendation": "Can nhac cho the chuong trinh 7 ngay hien o Hom nay ngay tu ngay 1 (xem F-P3-12); khong bat buoc.", "effort": "S", "needs_owner": true,
     "evidence": ["reports/assets/P3-regular/home-day2.png", "src/screens/programme/ProgrammeCards.tsx:21-23", "src/screens/chut/ChutEndScreen.tsx:203-210"]},
    {"id": "F-P3-03", "title": "Du lieu khach con nguyen sau khi mo lai trinh duyet", "severity": "S3", "evidence_grade": "A", "affected": ["N3"], "type": "strength",
     "observation": "Tao context moi voi localStorage da gieo: nhat ky va nhat ky tap con, man chao khong hien lai, Hom nay chuyen sang trang thai quay lai. Spec guest-journal.spec.ts kiem tai lai (B).",
     "interpretation": "Quay lai trong cung trinh duyet khong mat gi.", "recommendation": "Khong can.", "effort": "S", "needs_owner": false,
     "evidence": ["reports/assets/P3-regular/home-day2.png", "tests/guest-journal.spec.ts:54-93", "src/app/guestJournal.ts"]},
    {"id": "F-P3-04", "title": "Hanh trinh ton trong khoang trong va trang thai rong", "severity": "S3", "evidence_grade": "A", "affected": ["N2", "N3"], "type": "strength",
     "observation": "Live: trang thai rong 'Chua co ban ghi nao... ban khong can ghi moi ngay', 'MCY khong tu uoc tinh hoac goi do la tien bo'; 'Tuan nay chua co buoi tap nao. Mot chut la du.'; nhieu ban ghi mot ngay hien thanh nhan chon duoc; xu huong noi 'Chua du lan ghi'.",
     "interpretation": "Khong tao ap luc, khong thoi phong tien trien.", "recommendation": "Giu.", "effort": "S", "needs_owner": false,
     "evidence": ["reports/assets/P3-regular/live-journey-empty.png", "reports/assets/P3-regular/journey-day-minus1.png"]},
    {"id": "F-P3-05", "title": "Loi moi 'giu khi doi dien thoai' nhung nhat ky check-in cua khach khong chuyen sang tai khoan va bi an", "severity": "S2", "evidence_grade": "B", "affected": ["N3"], "type": "defect",
     "observation": "Sau khi luu check-in, sheet noi 'Da luu tren may nay. Tao tai khoan de giu khi doi dien thoai?'. Trong ma, nhat ky khach chi hien khi khong dang nhap, 'khong duoc tai len' va 'xuat hien lai khi may tro ve che do khach'; chi bai da luu duoc gop luc dang nhap; phien tap theo dong y X3. Chua chay thuc te (CHUA CHAY dang nhap).",
     "interpretation": "Nguoi tap deu doi sang tai khoan dung luc muon giu lich su co the thay lich su bien mat ngay sau khi dang ky, mat niem tin dung khoanh khac chuyen doi. Co the nang len S1 neu chay thuc te xac nhan.", "recommendation": "Truoc truyen thong: sua cau chu loi moi va man dang ky noi ro 'cac ban ghi check-in da tao khi chua co tai khoan se o lai tren may nay'; hoac sau M1 cho phep gop co dong y. Chu da chot can Owner duyet.", "effort": "M", "needs_owner": true,
     "evidence": ["src/app/predicates.ts:32-35", "src/app/guestJournal.ts:3-6", "src/app/state.tsx:36", "src/i18n/checkin.ts:23", "src/sync/accountSync.ts:3-7"]},
    {"id": "F-P3-06", "title": "Chua co nhac tap cho nguoi tap deu trong 1.0", "severity": "S2", "evidence_grade": "B", "affected": ["N3"], "type": "decision-risk",
     "observation": "PLAN.md:15 xep nhac tap Android vao M2; RC1_SCOPE.vi.md:23 liet vao 'Khong thuoc RC1'. Chuong thong bao hien chi phuc vu lop hoc truc tiep tren web co backend.",
     "interpretation": "Trong dot Closed testing 14 ngay, tester khong co co che keo quay lai ngoai tu nho; do giu chan co the thap. Day la he qua cua quyet dinh pham vi, khong phai loi trien khai.", "recommendation": "Giu quyet dinh; khi truyen thong, dat ky vong (khong hua nhac); dat so do quay lai ngay 2 va 7 de quyet dinh M2.", "effort": "L", "needs_owner": true,
     "evidence": ["PLAN.md:15", "docs/release/RC1_SCOPE.vi.md:23", "src/notifications/notifyDevice.ts:1-3"]},
    {"id": "F-P3-07", "title": "Nhat ky bi cat im lang o 60 ban / 56 ngay", "severity": "S3", "evidence_grade": "B", "affected": ["N3"], "type": "defect",
     "observation": "GUEST_JOURNAL_LIMIT = 60 giu 60 ban moi nhat; PRACTICE_LOG_MAX = 60 va 56 ngay; khong co thong bao tren man hinh khi ban cu bi bo.",
     "interpretation": "Nguoi dung deu dan sau khoang 2 thang se thay lich su co khong bao truoc; hiem trong 1.0 vi moi ra mat.", "recommendation": "Them mot dong noi 'chi giu 60 ban gan nhat tren may' o Hanh trinh sau M1.", "effort": "S", "needs_owner": false,
     "evidence": ["src/app/guestJournal.ts:8-9", "src/chut/practiceLog.ts:12-15"]},
    {"id": "F-P3-08", "title": "Khach khong co cach xuat hoac sao luu du lieu khi doi may", "severity": "S2", "evidence_grade": "B", "affected": ["N3"], "type": "decision-risk",
     "observation": "Du lieu khach chi o localStorage, duoc bao truoc o nhieu cho (A) nhung khong co nut xuat/chia se lich su; chi co dang ky tai khoan (xem F-P3-05).",
     "interpretation": "Quyet dinh rieng tu 'khong gui di dau' cong voi viec khong gop khien nguoi doi may mat het; ro rang nhung khong co duong vong ngoai tai khoan.", "recommendation": "Ghi vao backlog sau M1: xuat tep don gian hoac gop co dong y khi dang ky.", "effort": "M", "needs_owner": true,
     "evidence": ["reports/assets/P3-regular/journey-seeded.png", "src/i18n/checkin.ts:44"]},
    {"id": "F-P3-09", "title": "Nhan ngay tren dai ngay bi cat chu o 390px", "severity": "S3", "evidence_grade": "A", "affected": ["N3"], "type": "defect",
     "observation": "Chip ngay chon (nen xanh dam) hien '2 lan ghi cam nhan' bi cat hai dau; chip ngay truoc cat '1 lan ghi cam nhan' o mep trai.",
     "interpretation": "Chu nho va bi cat gay kho doc voi nguoi lon tuoi.", "recommendation": "Rut gon nhan ('2 ban ghi') hoac cho xuong dong.", "effort": "S", "needs_owner": false,
     "evidence": ["reports/assets/P3-regular/journey-sau-tap.png", "reports/assets/P3-regular/journey-seeded.png"]},
    {"id": "F-P3-10", "title": "Chu nut 'Thu lan quay lai tiep theo' kho hieu va hinh nguoi trong khi ban ghi khong co vung", "severity": "S3", "evidence_grade": "A", "affected": ["N3"], "type": "defect",
     "observation": "Nut chinh o duoi Hanh trinh co ten 'Thu lan quay lai tiep theo' nhung dan den check-in; ban ghi 'Sau tap' khong co vung van hien hinh co the lon, trong, chi co chu 'Cam nhan chung sau buoi'.",
     "interpretation": "Nhan khong noi ro hanh dong (ghi nhan); hinh trong gay cam giac thieu du lieu.", "recommendation": "Doi nhan thanh 'Ghi nhan co the' hoac tuong tu va thu gon hinh khi khong co vung (can Owner neu la chu da chot).", "effort": "S", "needs_owner": true,
     "evidence": ["reports/assets/P3-regular/journey-sau-tap.png", "src/screens/journey/JourneyRoute.tsx:26-31"]},
    {"id": "F-P3-11", "title": "Man Quyen rieng tu cho khach hien muc AI, 'chua phai van ban phap ly cuoi cung' va quyen giao vien", "severity": "S2", "evidence_grade": "A", "affected": ["N2", "N3"], "type": "defect",
     "observation": "Ban local, man Quyen rieng tu o che do khach co muc 'Dung check-in voi tro ly AI' kem nut Dong y, dong 'Dieu khoan, quyen rieng tu va AI: ban ra soat, chua phai van ban phap ly cuoi cung', 'Chua co quyen giao vien duoc cap'. Ban live chua mo man nay (CHUA CHAY). Ngoai ra man Ca nhan live co 'Gop y: ... cho Owner' va 'Dung thu som'.",
     "interpretation": "Nguoi dung dau cuoi thay chu noi bo/chua hoan tat, trai voi quyet dinh 'khong AI' va gay hoai nghi ve do tin cay; khong chac ban live giong ban local.", "recommendation": "Kiem tra ban live; an muc AI/giao vien khi khong ap dung; doi 'cho Owner' thanh 'cho doi ngu MCY'.", "effort": "S", "needs_owner": true,
     "evidence": ["reports/assets/P3-regular/profile.png", "reports/assets/P3-regular/live-home.png"]},
    {"id": "F-P3-12", "title": "Khong co 'tiep tuc dung cho' va the chuong trinh 7 ngay chi hien sau khi da bat dau", "severity": "S3", "evidence_grade": "B", "affected": ["N1", "N3"], "type": "gap",
     "observation": "useLearnerContinuation chi la bo bao ve du lieu cu khi luu; khong thay nut tiep tuc video; ProgrammeHomeCard tra null khi chua bat dau.",
     "interpretation": "Nguoi quay lai phai tu tim buoi dang do; loi moi chuong trinh nam o Kham pha. Khong phai loi, la khoang trong tinh nang.", "recommendation": "Sau M1: danh gia them 'tiep tuc' va loi moi chuong trinh o Hom nay cho nguoi moi.", "effort": "M", "needs_owner": true,
     "evidence": ["src/app/useLearnerContinuation.ts", "src/screens/programme/ProgrammeCards.tsx:21-23"]},
    {"id": "F-P3-13", "title": "Luong tai khoan, dong bo, dong y va xoa tai khoan chua duoc chay thuc te", "severity": "S2", "evidence_grade": "C", "affected": ["N3"], "type": "gap",
     "observation": "Khong co backend o ban local; tren live chi mo form tao tai khoan, khong gui. Spec account-sync.spec.ts va account-deletion.spec.ts ton tai nhung khong chay o day.",
     "interpretation": "Khong the xac nhan viec dang nhap, merge bai da luu, dong y, xoa du lieu hoat dong voi nguoi that.", "recommendation": "Dieu phoi vien can dua vao danh gia cua T2-security-privacy va O1; chay thu bang tai khoan thu nghiem rieng truoc khi truyen thong.", "effort": "M", "needs_owner": false,
     "evidence": ["reports/assets/P3-regular/create-account.png", "tests/account-sync.spec.ts", "tests/account-deletion.spec.ts"]}
  ],
  "not_run": [
    "Dang nhap that, dong bo bai da luu va nhat ky tap, merge luc dang nhap",
    "Ghi so dong y (consent), xoa tai khoan, doi mat khau",
    "Phat video YouTube den man 'Buoi vua roi' (host bi chan); danh gia man cuoi bang ma",
    "Tien do phat cuc bo va tiep tuc video",
    "Nhieu ngay that, doi mui gio, doi may",
    "Android, iOS 15, TalkBack",
    "Man Quyen rieng tu tren ban live",
    "Nhac tap (khong ton tai trong 1.0)"
  ]
}
```
