# Kiểm kê nội dung đủ điều kiện công khai cho bản 1.0 (P1-8)

Ngày lập: 18/12/2026. Gói P1-8 của [lộ trình tổng](../../plans/active/2026-12-17-master-roadmap-to-launch.md) (mục 13.3, việc 5). Chỉ đọc tệp trong kho; **không gọi Supabase, YouTube hay Vercel**, không sửa `content/`, không sửa mã, không ghi bản duyệt thay Owner hay giảng viên.

Quy ước đọc: **ĐỦ** = kho có bằng chứng cho mọi điều kiện ở mục 1. **THIẾU** = kho cho biết rõ điều kiện chưa có. **CHƯA RÕ — ai xác nhận** = kho không có bằng chứng, chỉ dữ liệu đang chạy (staging) hoặc Owner biết. Giảng viên đầu tiên gọi là GV1 (không ghi tên thật, theo quy ước riêng tư của kho).

## Kết luận một đoạn

Theo bằng chứng trong kho, **không bài nào trong 38 clip video và 14 bài đọc đạt ĐỦ**: chưa có hồ sơ quyền, chưa ghi quyết định phụ đề, chưa có bản duyệt chuyên môn nào được ghi trong kho. Phần có thể đã làm nằm trên staging (Owner duyệt trong Content Hub, công tắc hiển thị) và kho không thấy được; Owner cần mở đúng màn ở mục 6 để đối chiếu. Bản 1.0 thật sự chỉ cần **15 clip** (14 clip của chương trình 7 ngày, thêm 1 clip cho vùng Hông và chân của Chút); 23 clip còn lại và 14 bài đọc không cần cho 1.0 và nên ẩn hoặc hoãn nếu hồ sơ không kịp.

## 1. Định nghĩa "đủ điều kiện công khai 1.0" dùng trong tài liệu này

Mỗi điều kiện neo vào quyết định đã chốt; tôi không thêm điều kiện mới.

| # | Điều kiện | Nguồn quyết định |
|---|---|---|
| D1 | **Quyền sử dụng có hồ sơ:** Owner khai cơ sở quyền (rights basis) cho đúng phiên bản bài; với clip trên kênh của Owner thì ghi rõ là nội dung của Owner/GV1 quay. | `docs/release/RELEASE_RUNBOOK.md` dòng 18 ("reviewed rights"); `docs/product/PRODUCT_DECISIONS.md` (quyền, an toàn, hướng dẫn "vẫn là cổng phát hành"); `docs/content-review/README.md` (bản ghi duyệt phải có người duyệt đủ năng lực, cơ sở, quyền, theo hash) |
| D2 | **Phụ đề:** có quyết định ghi lại cho từng clip (đã kiểm có phụ đề, hoặc quyết định phát hành không phụ đề). Mặc định kho ghi "chưa kiểm" cho tới khi xác minh. | RELEASE_RUNBOOK dòng 18 ("captions"); PRODUCT_DECISIONS (captions "not recorded" until verified) |
| D3 | **Duyệt chuyên môn:** người duyệt đủ năng lực đã khai và xác nhận cho đúng phiên bản. Owner chốt ngày 30/11: **người duyệt chuyên môn là Owner**, được tự duyệt, mỗi phiên bản có lời khai riêng, nhật ký ghi lại. Nhãn "Chuyên gia đã thẩm định" chỉ hiện khi Owner bật công tắc kèm tên (tên không công khai). | PRODUCT_DECISIONS (trả lời duyệt sản phẩm 30/11); `docs/content-review/README.md` |
| D4 | **Owner đã duyệt và bật hiển thị** trong luồng kho nội dung (phiên bản bất biến, hash = phiên bản duyệt). Snapshot công khai chỉ chứa bài đã duyệt, đang bật hiển thị, nằm trong nhóm khóa còn hiện. | `supabase/functions/_shared/contentPublication.ts`; `plans/active/2026-11-27-teacher-course-groups-s1.md` |
| D5 | **Nhãn Chút** (nhịp, tiếp xúc sàn, hướng dẫn, ý định, năng lượng, bối cảnh): chỉ **bắt buộc khi** công tắc "Chút dùng kho bài" bật. Với danh sách cố định 15 clip của 1.0 thì không bắt buộc. | `plans/active/2026-12-14-chut-lesson-pool.md`; PLAN.md hàng 3 |
| D6 | **Không dùng ngoài phạm vi y tế:** không nói chữa/trị, không chẩn đoán; bài đọc phải qua bộ chặn câu chữ; hình AI luôn có nhãn "HÌNH AI". | AGENTS.md "Honesty"; PRODUCT_DECISIONS (reading units) |

Hệ quả: một bài là **ĐỦ** khi D1, D2, D3, D4 có bằng chứng; D5 chỉ tính nếu bài nằm trong kho Chút; D6 luôn kèm theo. Bản ghi duyệt do Owner tự khai trong Content Hub là nguồn bằng chứng duy nhất cho D1 và D3; tôi không tạo và không giả định bản ghi nào.

## 2. Bảng từng clip video (38 clip trong `content/yoga-library/inventory.json`)

Nguồn chung của cả 38 clip: **kênh YouTube "Một chút yoga" của Owner**, mã lấy từ YouTube Studio ngày 29/09/2026, đã chuyển về chế độ unlisted cùng ngày; nguồn mã là `src/courses/freeCourses.ts`. Người xuất hiện trong clip và người sở hữu bản quay: **kho không ghi** (có thể là GV1 hoặc Owner) -> mọi dòng "CHƯA RÕ — Owner/GV1 xác nhận".

Chú giải cột (giống nhau cho cả 38 clip nên viết tắt):
- **Quyền** = `Q-`: `rightsStatus: pending`, không có tệp hồ sơ quyền trong kho. Phiên bản chuyển cho GV1 làm tác giả ngày 29/11 ([biên nhận](receipts/2026-11-29-transfer-lectures-to-teacher-staging.md)): khai quyền nếu có nằm trên staging -> CHƯA RÕ.
- **Phụ đề** = `P-`: `channelCaptionsVerified: false`, danh sách ngôn ngữ rỗng.
- **Chuyên môn** = `C-`: `expertStatus: pending`, `contentReviewStatus: not_reviewed`.
- **Nhãn Chút** = `N-`: chưa có (51 bài video trên staging chưa có nhãn, đo ngày 14/12).
- **CT7** = trong chương trình 7 ngày (số ngày); **Chút** = trong danh sách cố định 15 clip; **Thoát hiểm** = clip dự phòng của màn đau/dừng (gentle 01 + gentle 10).
- **Khách thấy?**: "Có (snapshot 12/12)" = clip có trong danh mục snapshot công khai tạo 12/12/2026 08:35 (bản lưu `tests/fixtures/published-catalog-2026-12-12.json`); snapshot chỉ chứa bài Owner đã duyệt và bật hiển thị, nên đây là bằng chứng gián tiếp. Hiện nay có thể khác -> mục 6.

### 2.1 Nhóm "Một chút chuyển động nhẹ" (gentle, 18 clip)

| ID | Tên | YouTube | Dài | Q | P | C | N | CT7 / Chút | Khách thấy? | Kết luận |
|---|---|---|---|---|---|---|---|---|---|---|
| gentle/01 | Thư giãn nhẹ | yKm7aOAWn-k | 0:43 | - | - | - | - | CT7 ngày 7; Chút Toàn thân; **Thoát hiểm** | Có (snapshot 12/12) | THIẾU Q, P, C. **Ưu tiên cao nhất** (nằm ở màn đau/dừng) |
| gentle/02 | Kéo giãn gân kheo nhẹ | mjxV5BTR5jA | 1:04 | - | - | - | - | Chút Hông và chân (clip thứ 3); ngoài CT7 | Có | THIẾU Q, P, C |
| gentle/03 | Chuyển động toàn thân | 8KKUtPicnX0 | 0:53 | - | - | - | - | không | Có | THIẾU; không cần cho 1.0 |
| gentle/04 | Chuyển động lưng dưới | lJkD5OsUs4E | 0:36 | - | - | - | - | CT7 ngày 2; Chút Lưng | Có | THIẾU Q, P, C |
| gentle/05 | Chuyển động lưng dưới, bài ngắn | XPk59lYaNzU | 1:00 | - | - | - | - | không | Có | THIẾU; không cần cho 1.0 |
| gentle/06 | Chuyển động cổ và lưng trên | BSiC_g5FmRI | 0:17 | - | - | - | - | CT7 ngày 1; Chút Cổ vai | Có | THIẾU Q, P, C |
| gentle/07 | Chuyển động cổ và lưng trên, bài ngắn | I5pwMv2jYT4 | 0:20 | - | - | - | - | CT7 ngày 1; Chút Cổ vai | Có | THIẾU Q, P, C |
| gentle/08 | Nhón gót đứng, thực hành chân | OJEzzRobrWQ | 0:37 | - | - | - | - | CT7 ngày 3; Chút Hông và chân | Có | THIẾU Q, P, C |
| gentle/09 | Giãn cơ nhẹ | Ie55V8b4sD4 | 0:45 | - | - | - | - | CT7 ngày 7; Chút Toàn thân | Có | THIẾU Q, P, C |
| gentle/10 | Chuyển động nhẹ toàn thân | GQrO8VFJhss | 0:34 | - | - | - | - | CT7 ngày 4; Chút Toàn thân; **Thoát hiểm** | Có | THIẾU Q, P, C. **Ưu tiên cao nhất** |
| gentle/11 | Chuyển động vùng cổ | uLVYaURNcsM | 0:22 | - | - | - | - | CT7 ngày 5; Chút Cổ vai | Có | THIẾU Q, P, C |
| gentle/12 | Chuyển động hông và chân | Gc8zn8NcCVk | 0:25 | - | - | - | - | CT7 ngày 3; Chút Hông và chân | Có | THIẾU Q, P, C |
| gentle/13 | Chuyển động nhẹ toàn thân | CVjhYYhpn3o | 0:30 | - | - | - | - | CT7 ngày 4; Chút Toàn thân | Có | THIẾU Q, P, C |
| gentle/14 | Mở vai khi nằm nghiêng | _DttB5pLYjk | 0:58 | - | - | - | - | CT7 ngày 5; Chút Cổ vai | Có | THIẾU Q, P, C |
| gentle/15 | Chuyển động cột sống | -o-0h5H0_2I | 0:50 | - | - | - | - | CT7 ngày 6; Chút Lưng | Có | THIẾU Q, P, C |
| gentle/16 | Lăn lưng với vòng | NxSbVNT_D-Y | 0:28 | - | - | - | - | CT7 ngày 2; Chút Lưng | Có | THIẾU Q, P, C. Dùng "vòng" (đạo cụ): kiểm người học có sẵn không (D6, an toàn) |
| gentle/17 | Chuyển động nhẹ, bài 17 | 67PlLgpEpnU | 0:23 | - | - | - | - | không | Có | THIẾU; không cần cho 1.0 |
| gentle/18 | Chuyển động nhẹ, bài 18 | DLnOXS8BgJw | 0:27 | - | - | - | - | không | Có | THIẾU; không cần cho 1.0 |

### 2.2 Nhóm "Làm quen với các tư thế yoga" (poses, 13 clip, mã 19 đến 31)

Trong snapshot 12/12 nhóm này đã được xếp vào một nhóm khóa mới (mã nhóm `a6e1a1872f1b4ae4`), nên mã bài đổi thành `video-poses-NN`. Chút và chương trình 7 ngày tìm bài theo cách này (`src/chut/sequences.ts`, sửa lỗi Bò mèo ngày 13/12).

| ID | Tên | YouTube | Dài | Q | P | C | N | CT7 / Chút | Khách thấy? | Kết luận |
|---|---|---|---|---|---|---|---|---|---|---|
| poses/19 | Quỳ gối ngả sau | McOZ1FW5jBM | 0:24 | - | - | - | - | không | Có | THIẾU; không cần cho 1.0 (tư thế ngả sau, nên xem lại an toàn trước khi mở rộng) |
| poses/20 | Rắn hổ mang, bản nhẹ | 54IPJkU7f_o | 0:35 | - | - | - | - | không | Có | THIẾU; không cần cho 1.0 |
| poses/21 | Rắn hổ mang | KtMlgK2cjsU | 0:49 | - | - | - | - | không | Có | THIẾU; không cần cho 1.0 |
| poses/22 | Quạ thấp | 0fs1LCnK3-U | 0:39 | - | - | - | - | không | Có | THIẾU; không cần cho 1.0 |
| poses/23 | Hoang dã cao | p3sKiK8szF8 | 0:53 | - | - | - | - | không | Có | THIẾU; không cần cho 1.0 |
| poses/24 | Đứng lên, giữ lưng thẳng | DOmYgUoQyZI | 0:38 | - | - | - | - | không | Có | THIẾU; không cần cho 1.0 |
| poses/25 | Chó úp mặt, biến thể V ngược | CwhLdstN0dc | 0:53 | - | - | - | - | không | Có | THIẾU; không cần cho 1.0 |
| poses/26 | Trường tấn cao | oFWjSKxXvKY | 0:46 | - | - | - | - | không | Có | THIẾU; không cần cho 1.0 |
| poses/27 | Bò mèo | rWl5ySBsrG0 | 0:35 | - | - | - | - | CT7 ngày 6; Chút Lưng | Có (là `video-poses-27`) | THIẾU Q, P, C |
| poses/28 | Bánh xe thấp | 6Y-eWBnD8r8 | 0:54 | - | - | - | - | không | Có | THIẾU; không cần cho 1.0 |
| poses/29 | Đầu bò | wnenFwBE5oY | 0:48 | - | - | - | - | không | Có | THIẾU; không cần cho 1.0 |
| poses/30 | Chó ba chân | wYiSFpP7vjs | 0:33 | - | - | - | - | không | Có | THIẾU; không cần cho 1.0 |
| poses/31 | Chiến binh II | gkiWrw9hREU | 0:47 | - | - | - | - | không | Có | THIẾU; không cần cho 1.0 |

### 2.3 Nhóm "Chuỗi tư thế cơ bản" (sequences, 7 clip, mã 32 đến 38)

| ID | Tên | YouTube | Dài | Q / P / C / N | CT7 / Chút | Khách thấy? | Kết luận |
|---|---|---|---|---|---|---|---|
| sequences/32 | Chuỗi tư thế cơ bản, bài 32 | 6DwXHdN_ccg | 0:22 | - / - / - / - | không | Có | THIẾU; không cần cho 1.0 |
| sequences/33 | bài 33 | f7UfRc4TKdM | 0:21 | - / - / - / - | không | Có | THIẾU; không cần cho 1.0 |
| sequences/34 | bài 34 | ZV-eHhsNlgo | 0:21 | - / - / - / - | không | Có | THIẾU; không cần cho 1.0 |
| sequences/35 | bài 35 | npBdMvsuIto | 0:19 | - / - / - / - | không | Có | THIẾU; không cần cho 1.0 |
| sequences/36 | bài 36 | jgQLZsoIDKc | 0:21 | - / - / - / - | không | Có | THIẾU; không cần cho 1.0 |
| sequences/37 | bài 37 | rSOEcU1xGYA | 0:21 | - / - / - / - | không | Có | THIẾU; không cần cho 1.0 |
| sequences/38 | bài 38 | AfMciZa5npw | 0:18 | - / - / - / - | không | Có | THIẾU; không cần cho 1.0 |

Tên "bài 32 ... 38" chỉ là số thứ tự, chưa có tên mô tả: nếu giữ lại, cần đặt tên rõ trước khi hiển thị lâu dài.

### 2.4 Video chưa có trong kho (CHƯA RÕ)

Snapshot 12/12 có **49 video**, tức **11 video ngoài 38 clip trên**, do GV1 tạo trên staging. Tên theo bản lưu: tư thế cái bàn, bò mèo cho người mới, ngồi gập người, V ngược (P2), con thỏ, chuỗi động tác cơ bản, ba lưu ý (em bé, bồ câu ngồi xoay vai, ngồi ngả sau mở vai), massage thư giãn sau tập, bài khoẻ cơ lõi và cơ đùi. Đo ngày 13/12 trên staging còn nói **51** phiên bản video mới nhất (2 cái chưa vào snapshot). Quyền, phụ đề, duyệt chuyên môn của các video này **kho không có** -> CHƯA RÕ — GV1 và Owner xác nhận. Không bài nào trong số này nằm trong chương trình 7 ngày hay danh sách Chút cố định, nên không chặn 1.0 nếu ẩn.

## 3. Bảng khóa, chương trình và bài đọc

### 3.1 Nhóm khóa và chương trình

| Mục | Loại | Nguồn | Hiện trạng trong kho | Khách thấy? | Kết luận |
|---|---|---|---|---|---|
| "Một chút chuyển động nhẹ" (gentle) | vỏ khóa, 18 clip | Owner | `guidance.reviewed: false`, lợi ích/lưu ý là bản nháp | Có | THIẾU: lời lợi ích/lưu ý chưa duyệt (D3, D6); cần Owner đọc lại, bỏ câu mang nghĩa y tế |
| "Làm quen với các tư thế yoga" (poses) | vỏ khóa, 13 clip (ở snapshot nằm trong nhóm khác cùng 5 video GV1) | Owner | như trên | Có | THIẾU như trên; không cần cho 1.0 |
| "Chuỗi tư thế cơ bản" (sequences) | vỏ khóa, 7 clip | Owner | như trên | Có | THIẾU; không cần cho 1.0 |
| Chương trình 7 ngày | chương trình (14 clip, 8 phút tổng) | Owner duyệt hướng 15/12 | Mã xong trên `main`, 22 test Node PASS, **chưa thử trên máy thật**; câu chữ ngày 7 còn NHÁP; chỉ trên máy, không đo, không đồng bộ | Có (nếu 14 clip hiện) | CHƯA RÕ: phụ thuộc 14 clip ở 2.1/2.2 được duyệt; xem mục 4 |
| Danh sách Chút cố định (4 vùng) | 15 clip | Owner | Danh sách trong mã; công tắc kho bài TẮT, kho rỗng (không bài nào có nhãn Chút) | Có | CHƯA RÕ: như chương trình 7 ngày; danh sách cố định không cần nhãn |
| Màn đau/dừng của Chút | dự phòng 2 clip | Owner chọn | Bảng rà soát từ cấm: 46 cụm, 42 Đạt, 4 Sửa; **mục 4 (lời khai người duyệt) trống**, nhãn `proposed_pending_named_reviewer` | Có | THIẾU: lời khai người duyệt; 4 cụm (tê tay, tê chân, đau thần kinh tọa, vẹo cột sống) cần luồng hỏi lại |

### 3.2 Bài đọc (14 đơn vị trong `content/yoga-library/units/`)

Cả 14 đơn vị: `learnerVisible:false`, `recommendationEligible:false`, `publishStatus:unpublished`, bốn mục duyệt (chuyên môn, quyền, biên tập, tiếp cận) đều `pending`, có 3 đến 5 điểm chặn, soạn dạng `ai_assisted_original` (hai đơn vị nền móng là `imported_ai_assisted_draft`), ảnh đều là ảnh/hình AI (có nhãn "HÌNH AI"), nguồn tham khảo chỉ là `topic_reference/unverified` (không phải bản chép lời). Theo PRODUCT_DECISIONS, bài đọc chỉ lên học viên khi Owner bật công tắc từng đơn vị; "sáu bài đang hiện" ở lần kiểm gần nhất, kho không nói là sáu bài nào -> CHƯA RÕ. Ngày 29/11: staging có 11 đơn vị đã duyệt + 3 chờ.

| Đơn vị | Trạng thái trong kho | Gắn clip | Quyền / Chuyên môn / Phụ đề | Kết luận |
|---|---|---|---|---|
| cobra-gentle | media_draft | poses/20 | Q- C- (đọc: không áp dụng phụ đề) | THIẾU; không cần cho 1.0 |
| cobra | media_draft | poses/21 | Q- C- | THIẾU |
| cow-face | media_draft | poses/29 | Q- C- | THIẾU |
| downward-dog | media_draft | poses/25 | Q- C- | THIẾU |
| foundation-cat-cow (r3, 10 media) | media_draft | poses/27 (nằm trong CT7 ngày 6) | Q- C- | THIẾU; bài đọc duy nhất gắn với clip thuộc bộ tối thiểu, vẫn không bắt buộc |
| foundation-standing (r3, 10 media) | media_draft | không | Q- C- | THIẾU |
| high-lunge | media_draft | poses/26 | Q- C- | THIẾU |
| three-legged-dog | media_draft | poses/30 | Q- C- | THIẾU |
| warrior-ii | media_draft | poses/31 | Q- C- | THIẾU |
| kneeling-backbend | editorial_draft, ảnh `identity_blocked` | poses/19 | Q- C- | THIẾU; ẩn tới khi viết lại |
| low-crow | editorial_draft, `identity_blocked` | poses/22 | Q- C- | THIẾU; ẩn |
| low-wheel | editorial_draft, `identity_blocked` | poses/28 | Q- C- | THIẾU; ẩn |
| stand-up | editorial_draft, `identity_blocked` | poses/24 | Q- C- | THIẾU; ẩn |
| wild-thing-high | editorial_draft, `identity_blocked` | poses/23 | Q- C- | THIẾU; ẩn |

Danh mục mở rộng `content/yoga-library/expansion/catalog.json` (114 mục, 0 bản ghi duyệt) là metadata lập kế hoạch, **không phải bài học**: không tính vào số liệu nào.

## 4. Số liệu tổng hợp và bộ tối thiểu cho 1.0

### 4.1 Số liệu (theo bằng chứng trong kho)

| Loại | Tổng | ĐỦ | THIẾU | Ghi chú |
|---|---|---|---|---|
| Clip video do Owner nhập (38) | 38 | **0** | 38 | Q, P, C đều chưa có bằng chứng trong kho |
| - thuộc bộ tối thiểu 1.0 | 15 | 0 | 15 | 14 clip chương trình 7 ngày + gentle/02 |
| - không cần cho 1.0 | 23 | 0 | 23 | có thể ẩn hoặc hoãn |
| Video GV1 tạo (ngoài 38) | 11 đến 13 | CHƯA RÕ | CHƯA RÕ | 49 trong snapshot, 51 trên staging; kho không có hồ sơ |
| Vỏ khóa (3) | 3 | 0 | 3 | lời lợi ích/lưu ý chưa duyệt |
| Bài đọc | 14 | 0 | 14 | 9 bản `media_draft`, 5 bản `editorial_draft` bị chặn; không cần cho 1.0 |
| Chương trình 7 ngày | 1 | 0 | 1 | chờ 14 clip, thử máy thật, chữ ngày 7 |

Tổng thời lượng: 38 clip = 22 phút 49 giây; **bộ tối thiểu 15 clip = 9 phút 4 giây** (chương trình 7 ngày = 8 phút, mỗi ngày từ 37 giây đến 1 phút 28 giây). Chút có 4 vùng: Cổ vai (06, 07, 11, 14), Lưng (04, 16, poses/27, 15), Hông và chân (12, 08, 02), Toàn thân (10, 13, 09, 01).

### 4.2 Bộ tối thiểu 1.0 (đường ≤3 chạm của khách + chương trình 7 ngày)

Đường khách: Chào, "Trải nghiệm thử", Hôm nay (thẻ Chút, 4 vùng, bản ngắn = 2 clip đầu), phát. Chương trình 7 ngày chạy trên cùng các clip.

15 clip cần Owner duyệt đầy đủ (D1 đến D4) và đang hiện cho khách: gentle 01, 02, 04, 06, 07, 08, 09, 10, 11, 12, 13, 14, 15, 16 và poses/27. Trong đó **gentle 01 và 10 có yêu cầu cao nhất** vì còn là clip dự phòng của màn đau/dừng.

### 4.3 Rủi ro nếu bộ tối thiểu thiếu

1. **Clip không có trong snapshot công khai (chưa duyệt, tắt hiển thị, hoặc bị chuyển nhóm).** Snapshot thay hẳn danh mục đóng gói sẵn. Một ngày chương trình thiếu clip thì rơi về 2 clip nhẹ gentle 01 + 10 (ngày đó vẫn chạy nhưng lặp); nếu cả hai clip dự phòng cũng thiếu thì ngày đó **không có clip** và màn chỉ hiện ghi chú. Chút thiếu clip cũng rơi về hai clip dự phòng. Tức là hai clip này là điểm chết duy nhất của 1.0.
2. **Không có snapshot hợp lệ (lỗi mạng lần đầu, snapshot rỗng):** app dùng danh mục đóng gói sẵn, hiện **cả 38 clip chưa qua bất kỳ duyệt nào** (`src/courses/contentSnapshot.ts`). Không phải lỗi chức năng nhưng mâu thuẫn với cổng "quyền, an toàn, hướng dẫn vẫn là cổng phát hành" nếu Owner coi danh mục đóng gói sẵn là công khai. Cần Owner quyết: (a) chấp nhận vì clip của chính Owner, ghi lời khai quyền một lần; hoặc (b) đóng gói sẵn chỉ 15 clip của bộ tối thiểu (việc code riêng, ngoài gói này).
3. **Hồ sơ chưa có nhưng bản 1.0 đã công khai:** cổng RELEASE_RUNBOOK dòng 18 ("duyệt chuyên gia, quyền, phụ đề") sẽ không thể ghi PASS; vi phạm cổng thay vì lỗi kỹ thuật.
4. **Clip bị gỡ khỏi YouTube hoặc đổi riêng tư:** không thể kiểm bằng kho (không gọi YouTube); chương trình 7 ngày và Chút phát trống. Nên có một lượt xem tay 15 clip ngay trước khi nộp (nằm trong bài kiểm tay RC1).

## 5. Việc còn lại cho Owner và giảng viên, xếp theo ảnh hưởng tới ngày phát hành

Ước lượng là thô, tính cho **bộ tối thiểu 15 clip**; làm cho cả 38 clip thì tăng khoảng 2,5 lần phần việc xem và khai.

| # | Việc | Ai làm | Công sức ước | Ảnh hưởng |
|---|---|---|---|---|
| 1 | **Đối chiếu trạng thái thật** của 15 clip: đã duyệt chưa, công tắc hiển thị, đang ở nhóm khóa nào (mục 6). Giải quyết mâu thuẫn "snapshot 12/12 đã có 49 video" với "PLAN: 39 video + 2 khóa còn chờ duyệt" | Owner | 30 phút | Mở khóa mọi việc sau; quyết định việc 2 và 3 cần làm bao nhiêu |
| 2 | **Xác nhận ai quay và ai sở hữu bản quay 15 clip** (Owner hay GV1); khai cơ sở quyền cho từng phiên bản trong lời khai duyệt; nếu GV1 quay, lấy xác nhận bằng chữ của GV1 (không ghi tên vào kho) | Owner, GV1 | 1 đến 2 giờ (GV1 trả lời 10 phút) | Chặn D1; nếu thiếu thì cổng phát hành không PASS |
| 3 | **Duyệt chuyên môn 15 clip** (xem 9 phút phim, rà động tác, lời dặn, an toàn), ghi lời khai theo phiên bản; hạn mức 50 lượt/24 giờ đủ cho 15 | Owner (người duyệt là Owner) | 2 đến 3 giờ | Chặn D3; gentle 01 và 10 xem kỹ nhất |
| 4 | **Quyết định phụ đề:** kiểm từng clip trên YouTube Studio (có phụ đề tiếng Việt chưa), hoặc ghi quyết định "phát hành không phụ đề" kèm lý do và hạn bổ sung. Đây là quyết định của Owner, kho không có quy tắc | Owner (mở Studio) | 1 giờ kiểm; 15 phút ghi quyết định | Chặn D2; ảnh hưởng tiếp cận (TalkBack không cứu được người khiếm thính) |
| 5 | **Duyệt lại lời lợi ích/lưu ý 3 vỏ khóa** hoặc ẩn các câu mang nghĩa y tế | Owner | 45 phút | D6; học viên thấy vỏ khóa ngay Khám phá |
| 6 | **Điền lời khai người duyệt (mục 4 của bảng từ cấm)** và quyết 4 cụm "Sửa" (luồng hỏi lại) | Owner | 20 phút | Mở khóa nhãn `proposed_pending_named_reviewer`; vẫn khóa tầng AI 2 và 3 nếu để trống (không chặn 1.0 vì 1.0 không AI) |
| 7 | **Thử tay chương trình 7 ngày và đường 3 chạm trên máy thật** (Android, iPhone cũ nếu có); chốt chữ ngày 7 đang NHÁP | Owner | 45 phút (nằm trong bài RC1) | Mở khóa "chương trình 7 ngày xong" và nộp phát hành |
| 8 | **Ẩn hoặc hoãn** 23 clip và 14 bài đọc nếu chưa kịp duyệt: tắt công tắc hiển thị, hoặc để vỏ khóa chỉ chứa clip đã duyệt | Owner | 30 phút trong Content Hub | Giảm phạm vi kiểm duyệt bắt buộc; giữ cổng sạch |
| 9 | Nhãn Chút cho các clip (nhịp, tiếp xúc sàn, hướng dẫn, ý định, năng lượng, bối cảnh) | Owner + GV1 | 1 đến 2 giờ cho 15 clip; 51 clip nửa ngày | **Không bắt buộc cho 1.0** (công tắc TẮT, danh sách cố định). Làm sau 1.0 |
| 10 | Quyết định 11 đến 13 video GV1 tạo ngoài 38 clip: duyệt hoặc ẩn; hồ sơ quyền do GV1 khai | GV1 + Owner | 1 đến 2 giờ | Không chặn 1.0 nếu ẩn |
| 11 | Quyết định danh mục đóng gói sẵn (rủi ro 2 ở 4.3): chấp nhận hay thu về 15 clip | Owner quyết; code do agent | quyết 15 phút; code nếu chọn (b): ước nửa ngày | Chỉ khi ghi PASS cổng nội dung nghiêm ngặt |
| 12 | Bài đọc: viết lại 5 đơn vị `editorial_draft`, duyệt 9 đơn vị `media_draft`, bật từng công tắc | Owner + GV1 | vài ngày | **Không bắt buộc cho 1.0** ("video là trọng tâm, bài đọc là phụ") |

Thứ tự gợi ý: 1, 2, 3, 4 làm liền trong một buổi (khoảng 5 đến 6 giờ của Owner), sau đó 5, 6, 7, 8. Việc 9, 10, 12 sau 1.0. Việc 1 phải làm trước vì mọi ước lượng khác có thể giảm nếu Owner thấy đã duyệt trên staging.

Liên hệ lộ trình: Closed testing cần 12 người thử trong 14 ngày (đường găng); bộ tối thiểu phải hoàn tất trước khi mở vòng thử để người thử thấy đúng nội dung sẽ phát hành. Nếu việc 2 đến 4 trễ, phương án cắt ở mục 13.2 của lộ trình (chỉ giữ chương trình 7 ngày) vẫn cần đúng 15 clip này, không bớt được nữa.

## 6. Chưa kiểm (CHƯA CHẠY)

Tài liệu này chỉ đọc kho. Những điều sau **chưa kiểm** và Owner cần đối chiếu trên dữ liệu thật:

| Chưa kiểm | Owner mở màn nào |
|---|---|
| Trạng thái duyệt hiện tại của 15 clip (đã duyệt/đang chờ) và lời khai quyền, chuyên môn đã ghi chưa | Workspace Owner > **Nội dung** (Content Hub): lọc theo **Trạng thái**, xem mục **"Cần Owner xử lý"**; mở từng phiên bản để xem lời khai |
| Công tắc hiển thị từng clip và nhóm khóa chứa clip | Content Hub > chi tiết bài > công tắc hiển thị; Content Hub > **Nhóm khóa** |
| Snapshot công khai hiện chứa clip nào (bản lưu trong kho là của 12/12 08:35, có thể cũ) | Trình duyệt khách mở Khám phá, đếm bài; hoặc Owner mở `content-published/manifest.json` trên Preview |
| Công tắc "Chuyên gia đã thẩm định" của từng khóa và tên chuyên gia | Content Hub > chi tiết khóa |
| Mâu thuẫn 49 video trong snapshot (12/12) với "39 video + 2 khóa chờ duyệt" (PLAN hàng 11, 17/12) | Content Hub > hàng đợi duyệt, đếm số thực |
| Sáu bài đọc đang hiện ở "lần kiểm gần nhất" là bài nào | Content Hub > Bài đọc; hoặc Khám phá phía học viên |
| Phụ đề thực tế trên từng clip YouTube | YouTube Studio của kênh Owner (kho ghi `false`, chưa xác minh) |
| Clip còn phát được (không bị gỡ, không bị đổi riêng tư) | Phát tay 15 clip trên Preview |
| Tính đúng của chương trình 7 ngày và đường 3 chạm trên máy thật (iOS 15.0 và TalkBack: CHƯA CHẠY) | Bài kiểm tay RC1 (`docs/release/RC1_SCOPE.vi.md`) |
| Ai xuất hiện trong từng clip, ai giữ quyền bản quay | Owner và GV1 trả lời trực tiếp |
| Bản lưu snapshot dùng trong test là ảnh chụp 12/12; sau đó nhóm khóa có thể đã đổi | Owner đối chiếu theo hàng trên |

Giới hạn khác: số liệu về 51 phiên bản video staging, 49 video trong snapshot, 12/51 bài có vùng cơ thể là số **đo ngày 13 và 14/12** trong kế hoạch Chút, không phải số hôm nay. Các nhãn Q-, P-, C- ở mục 2 đọc từ `inventory.json` (lập ngày nhập 29/09 và không cập nhật theo trạng thái staging).

## 7. Nguồn đã đọc

AGENTS.md, PLAN.md (§3, §4), `plans/active/2026-12-17-master-roadmap-to-launch.md` (P1-5, P1-8, F9, §13), `content/yoga-library/` (`inventory.json`, `units/*`, README, `expansion/`), `src/courses/contentSnapshot.ts`, `src/courses/freeCourses.ts`, `src/chut/sequences.ts`, `src/chut/programme.ts`, `tests/fixtures/published-catalog-2026-12-12.json`, `tests/programme.test.mjs`, `tests/chut-sequences-resolve.test.mjs`, `supabase/functions/_shared/contentPublication.ts`, `docs/product/PRODUCT_DECISIONS.md`, `docs/release/RELEASE_RUNBOOK.md`, `docs/release/PLAY_CONSOLE_DRAFTS.vi.md`, `docs/content-review/README.md`, `docs/status/OWNER_QUESTIONS_2026-12-10.md`, `docs/status/receipts/2026-11-29-transfer-lectures-to-teacher-staging.md`, `plans/active/2026-12-13-chut-wider-suggestions.md`, `plans/active/2026-12-14-chut-lesson-pool.md`, `plans/active/2026-12-15-seven-day-programme.md`, `plans/done/2026-11-14-roadmap-retention-loop.md`.
