<!-- plan-template v1 -->
# Kế hoạch — Đo lường ẩn danh có đồng ý (P1-1): đặc tả và phần máy chủ cục bộ

Trạng thái: **chờ Owner duyệt đặc tả và bản vẽ** (18/12/2026); phần máy chủ cục bộ đã viết và có test, **chưa áp lên đâu**. Lập **trước khi sửa code** (commit đầu của nhánh `claude/measure-backend-p1-1` chỉ có tệp này; các commit sau thêm mã, kết quả thật nằm ở Progress). Đây cũng là phiếu tiếp nhận theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md). Kiểm bằng `npm run check:plan plans/active/2026-12-18-anonymous-measurement-p1-1.md`. Gói con của P1-1 trong [kế hoạch chủ](2026-12-17-master-roadmap-to-launch.md) (mục 5, 13.3 việc 4). **Chữ đồng ý ở mục 4 là bản nháp, chưa duyệt.**

## 1. Mục tiêu
Owner quyết 30/11 ([PRODUCT_DECISIONS](../../docs/product/PRODUCT_DECISIONS.md)): đo lường ẩn danh vào 1.0, **trước 1.0**, kèm cập nhật chính sách riêng tư và chữ đồng ý riêng; kế hoạch chủ 17/12 xếp là R3. Hiện **không có** mã đo nào (chỉ `invite-open` đếm lượt mở link). Không có số đo thì Closed testing không cho biết ai quay lại, và M2 (nhắc tập, nhịp tuần, bài dài) sẽ quyết theo cảm tính.

Gói này làm hai việc, **không viết giao diện/mã client** (cổng thiết kế: Owner duyệt bản vẽ trước):
1. **Đặc tả** (tài liệu này): câu hỏi cần trả lời, bộ sự kiện tối thiểu, định danh ẩn danh, chống lạm dụng, hợp đồng Edge, thiết kế bảng/RPC, chữ đồng ý nháp, đoạn đề xuất cho `privacy.html` 0.8 và Play Data safety, mô tả màn Owner.
2. **Phần máy chủ cục bộ**: migration (tên tạm, chưa áp), Edge `mcy-measure`, hợp đồng dùng chung, test rehearsal PGlite và test handler.

### 1.1 Câu hỏi Owner cần trả lời (cho M2) và sự kiện trả lời chúng
| # | Câu hỏi | Cách đo | Sự kiện |
|---|---|---|---|
| Q1 | Người dùng có quay lại không (giữ chân D1, D7)? | Nhóm theo ngày thấy máy lần đầu; tỉ lệ máy có `app_open` đúng ngày +1 và +7 | `app_open` |
| Q2 | Bài học có được bắt đầu và xem xong không, từ lối vào nào? | Số lần bắt đầu → xong theo lối vào (Hôm nay, Khám phá, Chút gợi ý, khóa học, chương trình 7 ngày, link rủ bạn); tỉ lệ máy bắt đầu một bài ngay ngày đầu | `lesson_start`, `lesson_complete` |
| Q3 | Chương trình 7 ngày đi được tới ngày mấy? | Số máy hoàn thành từng ngày 1–7 | `programme_day_done` |
| Q4 | Check-in được mở bao nhiêu và được lưu bao nhiêu? | Số máy mở / số máy lưu (không nội dung) | `checkin_open`, `checkin_save` |
| Q5 | Chia sẻ có được dùng không? | Số lần bấm chia sẻ thẻ / rủ bạn | `share_tap` |

Ngoài phạm vi (cố ý): so sánh theo bài cụ thể, theo vùng cơ thể, theo người, phễu đăng ký, hiệu quả tập (không đo "khỏe hơn"; mọi cảm nhận là tự ghi của người dùng và không rời máy qua kênh này).

## 2. Tiêu chí xong
- Đặc tả này đủ để Owner duyệt (mục 13) và để sub-agent `measure-client` viết mã mà không phải đoán.
- Migration cục bộ + rehearsal PGlite PASS: quyền hiệu lực (kể cả `TRUNCATE` và `PUBLIC`), RLS, `search_path`, từ chối thuộc tính ngoài danh sách, giới hạn tần suất, idempotency, tổng hợp đúng, rút đồng ý xóa sạch, công tắc tắt, vai không phải Owner bị từ chối.
- Test handler `tests/measure-handler.test.mjs` PASS và nằm trong danh sách `unit` của `scripts/run-suite.mjs`; `npm run check:quick` và `npm run test:unit` PASS.
- **Chưa** áp migration, chưa deploy Edge, chưa bật công tắc, chưa có mã client: ghi rõ ở báo cáo.

## 3. Phạm vi sửa
- Vùng **Backend** (`supabase/migrations/`, `supabase/functions/`, `supabase/config.toml`), vùng **Tests** (`tests/`, `scripts/run-suite.mjs`, `package.json`), vùng **Docs** (`docs/quality/PGLITE_REHEARSALS.md`, kế hoạch này).
- Tệp mới: `supabase/migrations/20261223170546_anonymous_measurement.sql` (đã áp staging 23/12/2026, phiên bản remote), `supabase/functions/mcy-measure/index.ts`, `supabase/functions/_shared/measureContract.ts`, `supabase/functions/_shared/measureSubmit.ts`, `tests/measure-handler.test.mjs`, `tests/measure-rehearsal.cjs`.
- Sửa có chủ ý: `supabase/config.toml` (thêm `[functions.mcy-measure] verify_jwt = false`), `tests/invite-open.test.mjs` (danh sách đúng các hàm công khai thêm `mcy-measure`; **đây là việc nới danh sách kiểm soát có chủ đích, cần Owner đồng ý ở mục 13 câu 6**, test vẫn chặn hàm công khai thứ tư), `scripts/run-suite.mjs` và `package.json` (thêm `test:measure`), `docs/quality/PGLITE_REHEARSALS.md` (một dòng bảng, theo `rehearsal-doc.test.mjs`).
- **Không** sửa `src/` (hợp đồng dùng chung nằm trong `supabase/functions/_shared/`, như `feedbackContract.ts`, client import được), không sửa `public/privacy.html` (chỉ đề xuất ở mục 6), không sửa tệp runtime bảo vệ.
- Mức rủi ro cao nhất: **R3** theo [review matrix](../../.claude/skills/mcy-change-review/references/review-matrix.md) (đồng ý, dữ liệu người dùng, hàm công khai không JWT, nghĩa vụ Data safety). Cần: rehearsal, đọc lại quyền thật sau khi áp staging (chưa làm), rà soát độc lập bằng engine khác (mục 9), đường dừng và khôi phục (mục 7).
- Thiết kế (cổng [mcy-design-gate](../../.claude/skills/mcy-design-gate/SKILL.md)): **chưa có bản vẽ, vẽ trước khi viết mã client** (hai bản: sheet đồng ý + công tắc trong Cá nhân → Quyền riêng tư; màn đếm cho Owner). Mục 5 là yêu cầu cho bản vẽ. Phần máy chủ không thấy được bởi người dùng nên được phép làm trước.
- Hiện trạng: nhánh cắt từ `main` tại `9ffa0d4`, cây sạch; không có tệp dở của người khác. Hành vi phải giữ: `invite-open` (đếm lượt mở link) và `mcy-feedback` không đổi; danh sách hàm công khai được test chặn.

## Cố ý không đụng
- `src/` và mọi mã client (cổng thiết kế chưa qua), `public/privacy.html` (chữ của Owner), tệp runtime bảo vệ, `owner-control-plane` (tệp nóng; RPC Owner nối ở bước sau cùng bản vẽ màn Owner).
- `invite-open`, `mcy-feedback` và bảng của chúng: đếm link và phản hồi là việc khác; đo lường không dùng lại `mcy-feedback` vì kênh đó có IP băm và có thể gắn tài khoản.
- Bảng `consent_events` / `record_my_consent`: đồng ý đo lường là của **máy**, không của tài khoản, nên không đi qua sổ đồng ý theo tài khoản (nối vào đó sẽ gắn mã máy với người dùng).
- Không áp migration, không deploy, không bật công tắc, không đẩy, không gọi Supabase/Vercel.

## 4. Đặc tả

### 4.1 Nguyên tắc dữ liệu (không thương lượng)
- Ẩn danh thật: **không** user id, email, IP lưu, không nội dung check-in, vùng cơ thể, cảm nhận, đánh giá, không mã bài cụ thể, không thuộc tính tự do. Chỉ ghi khi người dùng đồng ý; tắt được; rút đồng ý thì **xóa** phần đã gửi từ máy đó.
- Kênh này không bao giờ mang mã đăng nhập: client gọi bằng `fetch` thường, không header `Authorization`, `credentials: 'omit'`; Edge không đọc header đó. Mã ẩn danh **không** nằm trong dữ liệu đồng bộ tài khoản và không được nối với tài khoản dù người dùng đăng nhập.
- Không thu thập riêng cho trẻ em; ứng dụng không dành cho dưới 16 tuổi (`privacy.html` §8); không có cơ chế đoán tuổi.
- Dữ liệu chỉ dùng cho Owner xem con số tổng hợp; không gửi cho AI, bên thứ ba hay công cụ phân tích bên ngoài.

### 4.2 Bộ sự kiện tối thiểu (danh sách ĐÓNG; ngoài danh sách bị từ chối cả yêu cầu)
| Tên | Khi nào phát (client) | Thuộc tính riêng (bắt buộc, giá trị đóng) |
|---|---|---|
| `app_open` | Lần đầu mở app mỗi ngày dương lịch của máy; máy chủ cũng chỉ giữ một dòng mỗi máy mỗi ngày | không |
| `lesson_start` | Video bài học bắt đầu phát | `source`: `today` · `explore` · `chut` · `course` · `programme` · `invite_link` |
| `lesson_complete` | Xem tới hết bài (định nghĩa "xong" do client chốt theo khái niệm đã có của nhật ký buổi tập; ghi ở bản vẽ) | `source` (như trên) |
| `programme_day_done` | Một ngày của chương trình 7 ngày được đánh dấu xong | `day`: số nguyên 1–7 |
| `checkin_open` | Màn check-in được mở | không |
| `checkin_save` | Check-in được lưu (trên máy hoặc tài khoản) | không |
| `share_tap` | Bấm chia sẻ | `kind`: `card` (thẻ chia sẻ) · `invite` ("Rủ bạn tập cùng") |

Thuộc tính chung (mọi yêu cầu, không theo từng sự kiện): `platform` (`web` · `android` · `ios`), `app_version` (dạng `1.0.8`, tối đa `999.999.9999`). Không có thuộc tính nào khác: khóa lạ → 400, không ghi gì. Mỗi sự kiện mang `id` (UUID ngẫu nhiên do client sinh) để gửi lại không tạo dòng thứ hai. Thời điểm do **máy chủ** gán (chỉ ngày theo giờ Việt Nam, không giờ phút), client không gửi giờ.

Cố ý không có mã bài: một chuỗi bài theo mã gắn với một mã ngẫu nhiên có thể suy ra mối quan tâm sức khỏe (tên bài mang vùng cơ thể). Nếu Owner muốn biết bài nào được xem nhiều, đó là câu hỏi 3 ở mục 13, mặc định **không**.

### 4.3 Định danh ẩn danh
- `install_id`: UUID v4 ngẫu nhiên sinh trên máy **sau khi đồng ý** (client dùng lớp `src/compat`, không `crypto.randomUUID` thô, INC-001), lưu ở bộ nhớ cục bộ riêng, không đồng bộ, không gắn tài khoản.
- Máy chủ lưu **băm**: `sha256('mcy-measure-install:' || id)` (64 hex), không lưu id gốc; chỉ người đang giữ id mới xóa được dữ liệu của máy đó. Băm không có bí mật máy chủ (không dùng khóa); mục đích là dữ liệu máy chủ không chứa giá trị đang nằm trên máy.
- **Vòng đời:** id xoay vòng mỗi 90 ngày (client sinh id mới; dữ liệu id cũ không còn nối được và máy chủ xóa sau 90 ngày không hoạt động). Giữ chân D1/D7 không bị ảnh hưởng. Gỡ app: id mất theo máy; máy chủ xóa dòng sau 90 ngày không hoạt động. Máy chủ cũng tự dừng một mã sau 97 ngày kể từ lần đầu thấy (90 + 7 ngày ân hạn) hoặc 90 ngày im lặng, và khi đó máy gọi lại được tính như máy mới.
- **Tắt/rút đồng ý:** client gọi `forget` với id (xóa mọi dòng của máy đó trên máy chủ), rồi xóa id cục bộ. Nếu mất mạng: giữ id trong một mục "chờ xóa" duy nhất, thử lại mỗi lần mở app, hết 90 ngày thì máy chủ tự xóa. Công tắc tắt trong lúc chờ không gửi thêm sự kiện nào.
- Giữ lại sau khi xóa: chỉ các bộ đếm toàn cục theo ngày (`events`, `new_installs`), không có id, tự xóa sau 48 giờ.

### 4.4 Lưu giữ
- Sự kiện thô: **90 ngày**. Dòng máy: xóa khi 90 ngày không hoạt động. Bộ đếm theo ngày: 48 giờ. **Không có bảng tổng hợp lâu dài** trong 1.0 (đơn giản hơn và ít dữ liệu hơn); nếu M2 cần xu hướng dài hơn 90 ngày, Owner quyết bảng tổng hợp không có id (kế hoạch riêng).
- Xóa **lười**, không có tác vụ nền (như `mcy_feedback`): mỗi lần nhận sự kiện (tối đa 200 dòng quá hạn mỗi lần; đây là số dòng xóa, khác với trần sự kiện mỗi máy) và mỗi lần Owner đọc số đo (tất cả). Nếu không có lưu lượng, dữ liệu quá hạn nằm tới lần gọi kế tiếp: "90 ngày" là **cận trên chỉ khi dịch vụ còn được dùng**; chữ chính sách phải nói đúng như vậy. Việc xóa cũng chạy khi công tắc đang TẮT (xóa trước khi kiểm công tắc), để tắt đo không làm dữ liệu cũ nằm lại; giữ tối đa 90 ngày lịch (hôm nay + 89 ngày trước); chỉ một lượt xóa chạy một lúc (khóa), lượt giới hạn bỏ qua nếu lượt khác đang chạy.

### 4.5 Chống lạm dụng (không dùng IP)
Mã của chúng ta (Edge và cơ sở dữ liệu) **không đọc, không băm, không lưu** địa chỉ IP và User-Agent (khác `mcy-feedback`). Đây **không** có nghĩa là không còn IP ở đâu trên đường đi: nhà cung cấp gateway/Edge (Supabase) có thể ghi IP và User-Agent trong nhật ký hạ tầng của họ (đã nêu ở `privacy.html` mục "Dữ liệu kỹ thuật"; mức ghi và thời hạn của riêng hàm này **CHƯA KIỂM**). Giới hạn (đã hạ 18/12 sau rà soát thứ hai):
| Giới hạn | Giá trị | Lỗi |
|---|---|---|
| Sự kiện mỗi yêu cầu | ≤ 20 | 400 |
| Kích thước yêu cầu | ≤ 4096 byte (hết 15 giây đọc thì 408) | 413 / 408 |
| Sự kiện mỗi máy mỗi ngày (giờ VN) | ≤ 40 (Owner đồng ý khoảng 30–50) | 429 `rate_limited` |
| Sự kiện toàn hệ thống mỗi ngày | ≤ 10.000 (cầu dao; cỡ Closed testing và Production sớm) | 429 |
| Máy mới mỗi ngày toàn hệ thống | ≤ 500 (cầu dao) | 429 |
| `app_open` mỗi máy mỗi ngày | 1 (lần lặp tính là trùng, không lỗi) | — |
Origin phải thuộc danh sách ứng dụng (như `invite-open`; **không phải** biện pháp bảo mật, chỉ giảm lạm dụng từ trình duyệt; giả được bằng `curl`).
**Nói thẳng về giới hạn:** các trần này chỉ làm tấn công **đắt hơn**, không chặn hẳn. Mỗi UUID giả là một máy mới nên kẻ xấu không bị trần mỗi máy chặn; chỉ hai cầu dao toàn cục (10.000 sự kiện, 500 máy mới mỗi ngày) giới hạn tổng thiệt hại, và chính chúng bị kẻ xấu làm cạn được trong vài trăm yêu cầu (khi đó học viên thật nhận 429 tới hết ngày, và số liệu ngày đó bẩn). **Giới hạn tốc độ ở lớp biên (theo IP/WAF của nhà cung cấp) là việc sau, CHƯA LÀM**; cần Owner quyết cùng lúc với câu hỏi mã IP ở nhật ký hạ tầng. Trần là hằng số trong migration (mỗi bảng đếm cũng CHECK cùng số), đổi bằng migration mới có duyệt; không làm cấu hình sửa được trong `private` vì thêm một bảng/RPC audit và ba CHECK phải gỡ, mà việc Owner chỉnh tay không ngăn được tấn công (công tắc tắt đã có). Số liệu chỉ để định hướng sản phẩm, không dùng để cấp quyền; Owner có công tắc tắt và nút xóa hết (mục 4.8).
**`forget` không có trần riêng, cố ý:** nó chỉ xóa đúng mã người gọi đưa vào (biết được mã 122 bit là chủ của dòng đó), không tạo dòng nào, nên không làm bẩn số liệu hay đầy bảng; đếm yêu cầu `forget` theo máy hoặc theo giờ buộc phải ghi một dòng đếm cho mỗi mã lạ (tấn công làm đầy bảng đếm) hoặc một bộ đếm toàn cục nóng (tấn công chặn người rút đồng ý thật), cả hai tệ hơn. Chi phí còn lại là tải (hai câu truy vấn và hai khóa), thuộc việc giới hạn ở lớp biên ở trên. Rút đồng ý của người thật không bao giờ được phép bị chặn bởi một cầu dao.
**Thứ tự khóa (không được deadlock `40P01`):** mọi giao dịch lấy khóa theo một thứ tự duy nhất: (1) khóa tư vấn của máy `mcy.measure:<key>`, (2) khóa tư vấn xóa `mcy.measure.purge`, (3) khóa dòng. `purge` lười, `forget`, xoay mã trong `ingest` và `purge_all` đều giữ khóa (2) trước khi xóa nên không hai bên xóa nào khóa cùng các dòng theo thứ tự ngược nhau (sự kiện trước/máy trước qua cascade). `ingest` lấy khóa (1) **trước** lượt xóa lười (trước đây là sau, nên một `forget` đang giữ (1) chờ (2) và một `ingest` đang giữ (2) chờ (1) sẽ vòng tròn). `purge_all` xóa dòng máy trước (sự kiện đi theo cascade) rồi mới tới bộ đếm, cùng thứ tự với `ingest`. Cách chọn: giữ một khóa dùng chung cho mọi nơi xóa thay vì ép mọi nơi xóa cùng một thứ tự dòng, vì thứ tự khóa dòng của `delete ... in (select ... limit)` không được đảm bảo và dễ vỡ khi sửa sau. **Giới hạn kiểm:** PGlite một kết nối không tạo được deadlock thật, nên test chỉ là kiểm tĩnh thứ tự khóa trong mã SQL (`tests/measure-handler.test.mjs`, test "lock order") và rehearsal chỉ chứng minh hành vi tuần tự; hai kết nối thật chạy đồng thời **CHƯA KIỂM** cho tới khi áp staging.

### 4.6 Hợp đồng Edge `mcy-measure` (`verify_jwt = false`)
Một hàm công khai thứ ba (cùng lý do ngoại lệ 30/11 của `invite-open`: khách chưa có tài khoản). `POST /functions/v1/mcy-measure`, `Content-Type: application/json`.

Gửi sự kiện:
```json
{ "v": 1, "action": "events", "install_id": "<uuid>", "consent_version": "measurement-review-0.1",
  "platform": "android", "app_version": "1.0.8",
  "events": [ { "id": "<uuid>", "name": "lesson_start", "source": "chut" }, { "id": "<uuid>", "name": "app_open" } ] }
```
Rút đồng ý: `{ "v": 1, "action": "forget", "install_id": "<uuid>" }` (luôn được phép, kể cả khi máy chủ đang tắt đo).

| Kết quả | Mã | Thân |
|---|---|---|
| Đã nhận | 200 | `{ "ok": true, "collecting": true, "accepted": n, "duplicates": m }` |
| Máy chủ đang tắt đo | 200 | `{ "ok": true, "collecting": false }` (client dừng gửi, giữ công tắc người dùng nguyên) |
| Đã rút/đã xóa | 200 | `{ "ok": true }` (không nói có dòng hay không) |
| Sai hình dạng, khóa lạ, giá trị ngoài danh sách | 400 | `{ "error": "invalid_request" }` |
| Origin lạ | 403 | `origin_not_allowed` |
| Phương thức / kiểu nội dung | 405 / 415 | `method_not_allowed` / `unsupported_media_type` |
| Quá lớn / quá chậm | 413 / 408 | `request_too_large` / `request_timeout` |
| Bản chữ đồng ý không còn được chấp nhận | 409 | `consent_version_not_accepted` (client hỏi lại đồng ý) |
| Quá giới hạn | 429 | `rate_limited` (client bỏ sự kiện, không thử lại dồn dập) |
| Lỗi máy chủ | 503 | `unavailable` |
Không ghi nhật ký yêu cầu; không lỗi nào lặp lại chi tiết; `Cache-Control: no-store`. Client: không thử lại ngay khi 429/503, gộp sự kiện trong hàng đợi cục bộ tối đa 100 mục (cũ nhất bị bỏ), gửi khi mở app và khi chuyển nền.

**Đồng ý ở biên máy chủ:** vì không có danh tính, máy chủ **không thể chứng minh** người gọi đã đồng ý. Biện pháp thay thế: (a) công tắc máy chủ `enabled` (mặc định **tắt**) và danh sách bản chữ đồng ý được chấp nhận (mặc định **rỗng**), chỉ Owner đặt được; (b) mọi yêu cầu `events` phải mang `consent_version` thuộc danh sách; (c) bản chữ cũ bị Owner gỡ khỏi danh sách thì máy chủ từ chối (409) và client phải hỏi lại. Đây là bằng chứng "Owner đã bật bản chữ này", không phải bằng chứng từng máy đã bấm đồng ý (client chỉ gửi khi đã bấm; giới hạn này ghi ở mục 12).

### 4.7 Thiết kế bảng và RPC (schema `private`, migration cục bộ)
- Bảng (RLS bật, thu hồi mọi quyền khỏi `public, anon, authenticated, service_role`): `private.mcy_measure_config` (một hàng: `enabled`, `accepted_consent_versions`, `revision`), `private.mcy_measure_installs` (băm máy, `first_on`, `last_on`, bản chữ), `private.mcy_measure_events` (băm máy, `event_id`, `occurred_on`, `name`, `platform`, `app_version`, `source`, `programme_day`, `share_kind`; CHECK theo từng tên sự kiện, nên cơ sở dữ liệu tự từ chối thuộc tính ngoài danh sách), `private.mcy_measure_daily_caps`.
- RPC `security definer`, `search_path = ''`, `EXECUTE` chỉ `service_role`: `mcy_measure_ingest` và `mcy_measure_forget` (Edge công khai); `mcy_owner_measure_config_get`, `mcy_owner_measure_config_set`, `mcy_owner_measure_summary`, `mcy_owner_measure_purge_all` (xác minh Owner bên trong bằng `private.mcy_live_require_owner`; đi qua `owner-control-plane` ở bước sau, **không** làm trong gói này vì đó là tệp nóng và cần bản vẽ màn Owner).
- Lỗi: `22023` không hợp lệ, `42501` không phải Owner, `PT409` xung đột phiên bản/bản chữ, `PT429` giới hạn (không dùng `40001`/`40P01`, INC-002).
- Tổng hợp cho Owner (`mcy_owner_measure_summary(p_actor, p_days 1–90)`): theo ngày (máy hoạt động và số từng sự kiện); bài theo lối vào (bắt đầu/xong); số máy hoàn thành từng ngày chương trình; check-in (mở/lưu theo máy và theo lượt); chia sẻ theo loại; giữ chân D1/D7 và "bắt đầu bài ngày đầu" theo nhóm (mẫu số luôn đi kèm); máy theo nền tảng. Luôn trả **mẫu số**. **Ẩn số nhỏ ngay trong RPC (Owner quyết 19/12/2026):** ô nào có 1–9 máy đứng sau trả `null` và ghi lý do `small` trong `suppressed` (màn hiện "ít hơn 10"); 0 vẫn là 0. **Ẩn bù:** trong mỗi nhóm cộng ra một tổng đang hiện (từng sự kiện theo ngày, máy hoạt động theo ngày, bài theo lối vào, ngày chương trình, loại chia sẻ, nền tảng, bảy tổng sự kiện, mỗi nhóm giữ chân tách thành "quay lại" và "không quay lại"), không bao giờ chỉ có đúng một ô bị ẩn: ẩn thêm ô nhỏ nhất khác 0 (`complement`, màn hiện "ẩn"), không còn ô nào thì ẩn tổng; lặp tới khi ổn định. Trả kèm `min_n: 10`. Chưa chặn: so hiệu giữa hai khoảng thời gian hoặc hai ngày đọc khác nhau.

### 4.8 Công tắc và hoàn tác
- Máy chủ: Owner đặt `enabled=false` thì mọi `events` trả `collecting:false`, **không ghi gì**; `forget` vẫn chạy. Xóa hết: `mcy_owner_measure_purge_all` với chuỗi xác nhận (ghi `private.audit_events` kèm tổng số sự kiện và mã máy đã xóa, không có dữ liệu cá nhân).
- Client (bước sau): hằng số tắt cứng + công tắc người dùng; dựng RC2 không gọi hàm khi công tắc tắt.
- Quyết định "chỉ Owner bật" nghĩa là sau khi áp migration, **không có gì được thu cho tới khi Owner bật và duyệt bản chữ**.

## 5. Yêu cầu cho cổng thiết kế (bản vẽ cần Owner duyệt trước mã client)
**Bản 1 — Đồng ý và công tắc (học viên):** (1) sheet đồng ý; (2) công tắc "Đo lường ẩn danh" trong Cá nhân → Quyền riêng tư (bật/tắt, giải thích, "xóa số đã gửi từ máy này"); (3) trạng thái: lần đầu, đã bật, đã tắt, đang chờ xóa vì mất mạng, bản chữ đổi cần hỏi lại, máy chủ đang tắt đo, giảm chuyển động. Câu hỏi cho cổng: **hỏi lúc nào** mà không vi phạm "khách bắt đầu bài ≤ 3 chạm" (đề xuất: không hỏi ở lần mở đầu và không chặn đường vào bài; hỏi một lần sau buổi tập đầu tiên hoặc chỉ ở Cá nhân); hai nút ngang trọng lượng ("Đồng ý" / "Để sau"), không dùng chữ ép; chữ bằng giọng của app, không emoji; mục tiêu chạm ≥ 44 px, nhãn trình đọc màn hình.
**Bản 2 — Màn đếm tổng hợp (Owner, `staff.html`):** vị trí (tab hay thẻ trong khu Owner), bộ chọn 7/14/30/90 ngày, thẻ: máy hoạt động mỗi ngày; D1/D7 kèm "n = …"; bài học bắt đầu → xong theo lối vào; thanh theo ngày chương trình 1–7; check-in mở → lưu; chia sẻ; công tắc "Đang thu số đo: Bật/Tắt" + danh sách bản chữ được chấp nhận; nút "Xóa mọi số đo" có hộp xác nhận. Trạng thái: chưa có dữ liệu, **dữ liệu ít** (n dưới ngưỡng, ví dụ 10: hiện số đếm, không hiện phần trăm, ghi "chưa đủ để kết luận"), đang tải, lỗi, chạm giới hạn/cầu dao, đang tắt. Câu hỏi cho cổng: ngưỡng "ít dữ liệu"; có cần xuất CSV không (mặc định không); ai được xem (chỉ Owner; giảng viên không thấy).
Đánh giá hiệu năng: hai gọi mạng nhỏ (gửi sự kiện gộp lúc mở app và chuyển nền), không chặn màn đầu; iOS 15: dùng `fetch` và `src/compat`, không API mới; hàng đợi cục bộ giới hạn 100 mục.

## 6. Chữ đồng ý và tài liệu công khai (bản nháp — Owner duyệt)
### 6.1 Chữ đồng ý (BẢN NHÁP — Owner duyệt; mã bản `measurement-review-0.1`, tên bản không phải phê duyệt pháp lý)
**Cập nhật 20/12:** Owner chọn Phương án A (chat) → chữ trong ứng dụng nay là `measurement-review-0.2`, nguyên văn ở `docs/release/drafts/measurement-consent-copy-review.md` mục 3; chữ 0.1 dưới đây chỉ để đối chiếu lịch sử. Đo lường vẫn đóng.
> **Giúp chúng tôi biết app có ích không**
> Nếu bạn đồng ý, app gửi vài con số đếm ẩn danh: có mở app không, có bắt đầu hay xem xong một bài không, có hoàn thành một ngày của chương trình 7 ngày không, có mở và lưu check-in không, có bấm chia sẻ không.
> Chúng tôi **không** gửi tên, email, nội dung check-in, vùng cơ thể, cảm nhận hay bài cụ thể bạn xem. Các số này gắn với một mã ngẫu nhiên trên máy này, không gắn với tài khoản của bạn, và chỉ dùng để cải thiện app.
> Bạn tắt bất cứ lúc nào trong Cá nhân → Quyền riêng tư; khi tắt, mã trên máy được xóa và chúng tôi xóa các số đã gửi từ máy này. Không đồng ý thì app vẫn dùng bình thường.
> [Đồng ý] [Để sau]

### 6.2 Đề xuất cho `public/privacy.html` bản 0.8 (BẢN NHÁP — Owner duyệt; chưa sửa tệp)
- Đầu trang: "Phiên bản 0.8 · cập nhật (ngày Owner chốt)".
- §1 danh sách "chỉ lưu trên máy": thêm "**Lựa chọn đo lường ẩn danh và một mã ngẫu nhiên** (chỉ khi bạn đồng ý): không gắn với tài khoản, không đồng bộ."
- Thêm mục mới "Đo lường ẩn danh (chỉ khi bạn đồng ý)": "Nếu bạn đồng ý, ứng dụng gửi tới máy chủ của chúng tôi các con số đếm: mở ứng dụng, bắt đầu hoặc xem xong một bài (kèm bạn vào từ đâu: Hôm nay, Khám phá, gợi ý của Chút, khóa học, chương trình 7 ngày hay link rủ bạn), hoàn thành ngày thứ mấy của chương trình 7 ngày, mở và lưu check-in, bấm chia sẻ, cùng nền tảng (web/Android/iOS) và số phiên bản ứng dụng. Chúng tôi không gửi tên, email, nội dung check-in, vùng cơ thể, cảm nhận hay tên bài cụ thể; chúng tôi không lưu địa chỉ IP trong dữ liệu này (nhà cung cấp hạ tầng có thể ghi IP trong nhật ký kỹ thuật như đã nêu ở mục 2). Các số gắn với một mã ngẫu nhiên sinh trên máy bạn, đổi mỗi 90 ngày, không gắn với tài khoản. Chỉ chúng tôi xem số tổng hợp để cải thiện ứng dụng; không bán, không chia sẻ, không dùng công cụ phân tích của bên thứ ba."
- §5: "Số đo lường được giữ tối đa 90 ngày rồi xóa (việc xóa chạy khi dịch vụ được dùng, nên có thể chậm hơn nếu không ai dùng). Khi bạn tắt đo lường trong Cá nhân → Quyền riêng tư, mã trên máy bị xóa và các số đã gửi từ máy này bị xóa trên máy chủ; nếu lúc đó không có mạng, việc xóa được thử lại khi bạn mở ứng dụng. Gỡ ứng dụng không xóa ngay số đã gửi; chúng tự xóa sau 90 ngày không hoạt động."
- §3 giữ câu "không dùng công cụ phân tích hành vi của bên thứ ba" (vẫn đúng: tự vận hành).
- §6: thêm "Rút đồng ý đo lường trong Cá nhân → Quyền riêng tư."
### 6.3 Đề xuất Data safety của Google Play (Owner nhập; xác minh với biểu mẫu Play hiện hành, tôi không thể tự nhập)
Thu thập: **Hoạt động trong ứng dụng → Tương tác với ứng dụng** (số bài, ngày chương trình, check-in mở/lưu, chia sẻ) và **Mã thiết bị hoặc mã khác** (mã ngẫu nhiên của bản cài đặt). Mục đích: **Phân tích**. Tùy chọn: **có** (người dùng chọn đồng ý/tắt). Chia sẻ với bên thứ ba: **không** (Supabase là bên xử lý của chúng tôi). Mã hóa khi truyền: có. Người dùng yêu cầu xóa: có (tắt trong ứng dụng). Không khai báo thông tin sức khỏe vì không gửi nội dung check-in; Owner xem lại điểm này (mục 12, rủi ro "đếm lượt check-in").

### 6.4 Câu chữ cho `privacy.html` và Data safety: những điều KHÔNG được viết
- **Không** viết "không có địa chỉ IP ở đâu cả" hay "chúng tôi không nhận IP". Đúng là: mã của chúng ta không đọc và không lưu IP trong dữ liệu đo lường; nhà cung cấp hạ tầng (Supabase) có thể ghi IP và User-Agent trong nhật ký kỹ thuật của họ (mức ghi và thời hạn **CHƯA KIỂM**; Owner xác minh trước khi chốt chữ). Đoạn 6.2 đã bỏ chữ "địa chỉ IP" khỏi danh sách "không gửi" vì IP đi theo mọi kết nối mạng.
- **Không** viết "ẩn danh tuyệt đối" hay "không thể truy ngược". Mã máy là **giả danh** (pseudonymous): `install_key` là sha256 **không muối** của một UUID ngẫu nhiên, không phải ẩn danh tuyệt đối. Ai giữ UUID gốc nối được các dòng và xóa được chúng; ai có quyền đọc cơ sở dữ liệu thấy chuỗi hành vi của một máy (không tên, không IP lưu). Chữ nên nói "ẩn danh, gắn với một mã ngẫu nhiên trên máy" và "không gắn với tài khoản" (đúng), không hơn.
- **Không** viết "xóa ngay đúng 90 ngày": việc xóa là lười (mục 4.4). **Không** viết "giữ 90 ngày" cho bản ghi đã rút đồng ý khi mất mạng (xóa khi gửi lại được).
- Data safety Play: khai là **Mã thiết bị hoặc mã khác** (không khai là "không thu thập mã"); Owner đối chiếu biểu mẫu hiện hành.

## 7. Hoàn tác và dừng
- Tắt ngay: Owner đặt `enabled=false` (một RPC); client RC2 có hằng số tắt cứng. Mất dữ liệu đã thu: `mcy_owner_measure_purge_all`.
- Gỡ hẳn: migration chỉ **thêm** (expand-only) bảng/hàm mới trong `private`/`public` tên `mcy_measure*`; hoàn tác = `drop` các đối tượng đó trong một migration bù được duyệt riêng (không làm tự động); Edge: gỡ hàm khỏi Supabase và dòng khỏi `config.toml` bằng `git revert`. Không đụng bảng hiện có nên không ảnh hưởng dữ liệu cũ.
- Dừng và hỏi Owner nếu: rehearsal đỏ, quyền hiệu lực lệch, hoặc rà soát độc lập thấy dữ liệu có thể nối với tài khoản.

## 8. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| `supabase/config.toml` | thêm hàm công khai `mcy-measure` | `invite-open`, `mcy-feedback`, các hàm yêu cầu JWT | `tests/invite-open.test.mjs` danh sách đúng; test sửa có chủ ý, vẫn chặn hàm thứ tư |
| Cơ sở dữ liệu `private`/`public` | bảng và RPC mới `mcy_measure*` (chưa áp) | không chạm bảng cũ; Owner dùng RPC qua `owner-control-plane` ở bước sau | rehearsal PGlite: chuỗi migration staging + bản nháp cuối cùng; quyền hiệu lực đọc lại |
| `owner-control-plane` | **không đổi** ở gói này | tệp nóng | để bước sau, khi bản vẽ màn Owner được duyệt |
| Học viên / client | **không đổi** | RC1 không có đo lường; RC2 thêm | cổng thiết kế chưa qua nên không viết client |
| `privacy.html`, Data safety | chỉ đề xuất chữ | Owner duyệt, sửa cùng đợt RC2 | mục 6 |
| `scripts/run-suite.mjs`, CI | thêm `test:measure` (offline) | CI `unit` | `npm run test:unit` |
| iOS 15 (INC-001) | hợp đồng dùng chung không dùng API mới | client sẽ import tệp này | không lookbehind, không `.at()`, không `structuredClone`; `check:ios15` khi có client |
Xét và loại trừ: giao diện/ngôn ngữ/trợ năng (chưa có UI), nội dung/media/AI (không đụng; không dữ liệu nào tới AI), native/runtime bảo vệ (không đụng), build (không đổi), quy trình (rehearsal không nằm trong CI, ghi ở `PGLITE_REHEARSALS.md`).

## 9. Bảo mật
- Bí mật: không đọc, không ghi `.env`; Edge dùng `SUPABASE_SERVICE_ROLE_KEY` như các hàm khác (biến do nền tảng đặt); không khóa nào trong mã.
- Đầu vào không tin cậy: mọi trường kiểm chặt ở Edge **và** ở RPC **và** bằng CHECK của bảng (ba lớp); thân ≤ 4096 byte; không phản hồi chi tiết lỗi.
- RLS/grant: bảng RLS bật, không quyền cho mọi vai API (kể cả `TRUNCATE`, `PUBLIC`); RPC `security definer`, `search_path` rỗng, `EXECUTE` chỉ `service_role`; Owner xác minh bên trong; test vai (học viên, giảng viên, người duyệt, Owner, chưa đăng nhập).
- Không thư viện mới. Không thao tác ra ngoài: không áp migration, không deploy, không đẩy.
- **Rà soát độc lập (R3, engine khác):** sau khi Claude xác minh cục bộ, giao mca `second_opinion` (Codex, chỉ đọc) với: tệp migration, `measureContract.ts`, `measureSubmit.ts`, hai tệp test, mục 4 của kế hoạch này; câu hỏi: (1) có đường nào nối dữ liệu với tài khoản hoặc IP; (2) thuộc tính nào lọt ngoài danh sách; (3) giới hạn có vòng tránh; (4) quyền hiệu lực; (5) chữ chính sách có khớp mã. Trước khi giao: `get_usage` + `list_tasks` theo giao thức mục 8.2 kế hoạch chủ; nếu mca không sẵn sàng, dùng sub-agent `qc-independent` ngữ cảnh mới và ghi rõ đó chưa phải engine khác. Phát hiện được ghi vào mục 12, không sửa im lặng.

## 10. Cách thử
1. Owner đọc mục 1.1, 4.2 và 6.1; trả lời mục 13.
2. Owner xem hai bản vẽ ở mục 5 khi có trên canvas.
3. (Kỹ thuật) `npm run test:measure`; rehearsal theo [PGLITE_REHEARSALS](../../docs/quality/PGLITE_REHEARSALS.md).
4. Sau khi Owner **yêu cầu** áp staging (gói sau): kế hoạch áp theo skill `mcy-supabase-rollout`, gồm bước **đổi tên migration sang phiên bản remote** và chạy lại rehearsal.

## 11. Lệnh kiểm
- `npm run check:quick`; `npm run check:plan plans/active/2026-12-18-anonymous-measurement-p1-1.md`.
- `npm run test:measure` (handler) và `npm run test:unit`.
- Rehearsal: `node --test tests/measure-rehearsal.cjs` với `MCY_PGLITE_MODULE_PATH` (không nằm trong CI).
- `npm run check:ios15`: CHƯA CHẠY, không áp dụng cho gói này (không có mã client/CSS); bắt buộc khi có client.
- Kết quả thật ghi ở Progress. **CHƯA CHẠY:** đọc lại quyền trên staging, JWT/gọi thật, Playwright, thiết bị, rà soát độc lập bằng engine khác (mca lỗi cấu hình, mới có rà soát sub-agent cùng engine).

## 12. Rủi ro còn lại
- Máy chủ không chứng minh được từng máy đã đồng ý (không có danh tính); chỉ có công tắc và bản chữ do Owner đặt. Client phải đúng; test client ở gói sau.
- Mã ngẫu nhiên là **giả danh** (pseudonymous) chứ không "vô danh tuyệt đối": ai có quyền đọc cơ sở dữ liệu thấy chuỗi hành vi của một máy (không tên, không IP). Giảm bằng băm, xoay vòng 90 ngày, không tài khoản, không mã bài; chữ chính sách dùng "ẩn danh... gắn với mã ngẫu nhiên" nói thẳng như vậy. Owner/luật sư (rủi ro Owner đã nhận 3/12) quyết cách gọi cuối.
- Đếm lượt mở và lưu check-in có thể bị coi là liên quan sức khỏe dù không có nội dung; phương án giảm: bỏ `checkin_open`/`checkin_save` (mất Q4). Mặc định giữ vì Owner nêu tỉ lệ lưu check-in.
- Số đo mỏng trong Closed testing (khoảng 12 người): chỉ định hướng, không thống kê; giao diện phải nói rõ.
- Kẻ xấu có thể làm bẩn hoặc chặn thu số tới cầu dao trong ngày (trần đã hạ còn 40/máy/ngày, 10.000 sự kiện và 500 máy mới mỗi ngày, nhưng chỉ làm đắt hơn, không chặn hẳn; xem mục 4.5); chấp nhận, có công tắc. Giới hạn tốc độ ở lớp biên: **CHƯA LÀM**, việc sau.
- `occurred_on` là **ngày máy chủ nhận**, không phải ngày xảy ra: hàng đợi offline (tối đa 100 mục) gửi muộn làm lệch D1/D7 và số theo ngày; đã chấp nhận cho 1.0 (Closed testing chỉ để định hướng). Đổi thành "ngày client gửi kèm, kẹp trong ±1 ngày" là phương án sau nếu số D1 lệch rõ.
- Gửi lại sau khi mất mạng có thể ghi ngày máy chủ khác ngày xảy ra (một ngày): chấp nhận cho D1/D7.
- `mcy_owner_measure_config_set` cho phép **bật với danh sách bản chữ rỗng**: khi đó mọi yêu cầu bị `PT409 consent_version_not_accepted` (học viên bị hỏi lại đồng ý vô ích). RPC trả thêm `"warning": "enabled_without_accepted_versions"` và rehearsal kiểm điều đó; màn Owner (bản vẽ 2) phải hiện cảnh báo này và nút Bật không nên làm được khi danh sách rỗng. Ghi vào danh sách vận hành: đặt bản chữ trước khi bật.
- `private.mcy_measure_daily_caps` là **dòng nóng**: mọi yêu cầu nhận sự kiện cập nhật cùng hai dòng của ngày (events, new_installs) nên các `ingest` xếp hàng chờ nhau ở đó; đủ cho cỡ Closed testing (vài chục yêu cầu/giây là mức cao nhất), cần đo và có thể chia mảnh (nhiều dòng đếm cộng lại) nếu lên Production lớn.
- Tên migration là tạm; phải đổi sang phiên bản remote khi áp (có thể đổi thứ tự so với migration khác).
- Chưa có bằng chứng staging thật (quyền hiệu lực, một lần gọi thật qua Edge); rehearsal PGlite không thay được.

## 13. Cần duyệt
1. **Bộ sự kiện** mục 4.2 (7 sự kiện, thuộc tính đóng) và Q1–Q5 mục 1.1 → đồng ý. Muốn bỏ `checkin_open`/`checkin_save` thì nói.
2. **Thời hạn lưu 90 ngày, xoay mã 90 ngày, không bảng tổng hợp dài hạn** (mục 4.3–4.4) → đồng ý.
3. **Mã bài cụ thể**: mặc định **không** thu (mục 4.2). Muốn biết bài nào được xem nhiều thì nêu; đó là thêm dữ liệu cần xem lại chữ đồng ý.
4. **Chữ đồng ý** mục 6.1 và đoạn `privacy.html` 0.8 mục 6.2: Owner đọc, sửa, duyệt (tôi không ghi hộ bản duyệt); ngày chốt bản 0.8.
5. **Thời điểm hỏi đồng ý** (mục 5): đề xuất không ở lần mở đầu, không chặn đường vào bài ≤ 3 chạm.
6. **Hàm công khai không JWT thứ ba** (`mcy-measure`, cùng ngoại lệ 30/11 như `invite-open`) và việc sửa danh sách kiểm soát trong `tests/invite-open.test.mjs` → đồng ý.
7. **Cổng thiết kế:** vẽ hai bản (mục 5) lên canvas; chờ Owner duyệt trước mã client.
8. **Thao tác ra ngoài** (mỗi việc cần yêu cầu riêng của Owner): áp migration lên `mcy-staging`, deploy `mcy-measure`, đặt `enabled=true` và bản chữ, đẩy nhánh.

## Progress
- [x] 1 Đọc AGENTS, PLAN, kế hoạch chủ, quyết định sản phẩm, skills, mẫu `invite-open`/`mcy-feedback`, `privacy.html` (18/12)
- [x] 2 Lập kế hoạch này trước khi sửa mã
- [x] 3 Hợp đồng dùng chung, handler, Edge, cấu hình, test handler: `npm run test:measure` PASS 12/12; `tests/invite-open.test.mjs` PASS 7/7 (danh sách hàm công khai cố ý mở rộng, cần Owner OK, mục 13 việc 6) — 18/12, nhánh `claude/measure-backend-p1-1`
- [x] 4 Migration cục bộ và rehearsal PGlite: `node --test tests/measure-rehearsal.cjs` PASS 18/18 (quyền hiệu lực gồm TRUNCATE và PUBLIC, RLS, cột đóng, hình dạng sự kiện, giới hạn, lặp, rút đồng ý, xóa lười, xoay mã, tổng hợp Owner) — chạy trong PGlite, KHÔNG phải bằng chứng staging
- [x] 5 `npm run check:quick` PASS; `npm run test:unit` PASS (all steps passed, gồm `test:measure` và `rehearsal-doc`), chạy lại sau lần sửa theo rà soát (18/12)
- [x] 6 Rà soát độc lập: mca không dùng được (`capabilities.yaml` của mca lỗi cấu trúc, lỗi `model_kind`), nên dùng phương án dự phòng: một sub-agent Claude chỉ đọc, được giao không kèm kết luận của tôi. Đây là **rà soát độc lập theo ngữ cảnh, KHÔNG phải engine khác**; vẫn cần Codex/engine khác trước khi áp lên staging. Đã sửa: (1) xóa lười chạy cả khi công tắc TẮT hoặc bản chữ bị từ chối; (2) `where true` ở xóa toàn bộ (pg_safeupdate, chưa kiểm trên staging); (3) khóa một-lượt-xóa, xóa sự kiện theo ngày trước rồi mới xóa máy không còn sự kiện; (4) D1/D7 chỉ tính nhóm đã qua ngày đích; (6) máy chủ tự dừng mã sau 97 ngày hoặc 90 ngày im lặng; (7) giữ đúng 90 ngày lịch; (8) gửi lại sự kiện đã lưu không bị 429. **Chưa sửa, ghi là rủi ro/Owner quyết:** trần 200 sự kiện/máy/ngày và 50.000/ngày dễ bị kẻ xấu làm cạn với chi phí thấp (rà soát đề xuất hạ trần mỗi máy xuống 30–50); thời gian của `forget` (không đáng kể).
- [x] 6b Rà soát thứ hai (18/12, độc lập, sửa tối thiểu): (A) đồng ý có deadlock `purge`↔`forget`/xoay mã (đã tự đọc xác minh) → thứ tự khóa duy nhất, `forget`, xoay mã và `purge_all` giữ khóa xóa, `ingest` lấy khóa máy trước lượt xóa lười, `purge_all` xóa máy trước (cascade) rồi bộ đếm; test tĩnh "lock order"; giới hạn kiểm ghi ở mục 4.5 và `PGLITE_REHEARSALS.md`. (B) hạ trần: 40 sự kiện/máy/ngày, 10.000 sự kiện/ngày, 500 máy mới/ngày (hằng số, đổi bằng migration mới); ghi trung thực "chỉ làm đắt hơn", giới hạn tốc độ ở lớp biên CHƯA LÀM; `forget` không có trần, có lý do (mục 4.5). (C) sửa chú thích `measureSubmit.ts`, thêm mục 6.4. (D) ghi mục 12; `config_set` trả `warning` khi bật với danh sách rỗng. Kết quả lệnh ghi ở báo cáo của lượt này.
- [ ] 7 Bản vẽ hai màn trên canvas và Owner duyệt (ngoài gói này)
- [x] 7 Bản vẽ P1, P1b, P2, P1c trên canvas: Owner duyệt bản vẽ và 14 quyết định ở P1c ngày 18/12/2026 (chat). Chữ đồng ý `measurement-review-0.1` vẫn là NHÁP; privacy 0.8 và chữ "đã chốt" của màn chào cần Owner ký riêng. Mã client chưa viết; còn đợi đóng băng RC1.
- [x] 8 B5 màn Owner "Đo lường" (bản vẽ P1b), nhánh `claude/measure-owner-b5` (19/12): bốn action Owner trong `owner-control-plane` (`owner_measure_config_get/_config_set/_summary/_purge_all`, chỉ gọi RPC, xóa cần chuỗi xác nhận) + tab lười tải trong `src/staff`; tỉ lệ chỉ lấy từ máy chủ và ẩn khi n < 10. `test:measure-owner` 8/8, `test:measure-owner-ui` 5/5, `owner-control-plane` 12/12, Playwright `owner-measure.spec.ts` 4/4 (msedge, fixture) PASS. Migration chưa áp; live, staging, iPhone iOS 15 CHƯA CHẠY.
