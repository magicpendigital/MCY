<!-- plan-template v1 -->
# Kế hoạch — Đăng ký trải nghiệm sớm (thay `MCY_AI_PILOT_ACTORS`) và góp ý từ người dùng

Trạng thái: phân tích + đề xuất (2026-12-06), chưa sửa mã. Lập **trước khi sửa** theo yêu cầu của Owner ngày 6/12: danh sách người thử AI nên cấu hình trong workspace, như một chiến dịch trải nghiệm sớm (người dùng đăng ký, hệ thống tự nhận cho tới khi hết chỗ), không bắt Owner nhập tay vào Supabase; thêm tính năng góp ý/báo lỗi. Gốc: `main` `b2a68af`.

## 1. Mục tiêu
1. **Chương trình trải nghiệm sớm:** Owner tạo một chương trình (ví dụ "Trợ lý Chút"), đặt số chỗ, ngày mở/đóng; học viên đăng ký trong app; hệ thống tự nhận người đăng ký theo thứ tự cho tới khi hết chỗ, phần còn lại vào hàng chờ; Owner mở thêm chỗ, kết thúc hoặc rút từng người từ màn Owner. Cổng AI đọc danh sách này thay vì biến môi trường.
2. **Góp ý trong app:** học viên gửi góp ý, điểm chưa hài lòng hoặc lỗi; Owner xem, phân loại, ghi trạng thái xử lý.

## 2. Tiêu chí xong
- Owner tạo/đóng chương trình và xem số chỗ, hàng chờ, danh sách tham gia trong màn Owner; không cần chạm Supabase Secrets.
- Học viên chỉ đăng ký khi đã đăng nhập và đồng ý riêng; rút được bất cứ lúc nào; hết chỗ thì vào hàng chờ, không có chuyện hai người cùng nhận chỗ cuối (kiểm bằng test đồng thời).
- Cổng AI: biến `MCY_AI_PILOT_ACTORS` vẫn hợp lệ làm "đường dự phòng của Owner"; thêm đường chương trình; người không thuộc đường nào không thấy AI.
- Góp ý: gửi được khi không có AI, không bắt buộc đăng nhập (đề xuất), giới hạn độ dài/tần suất, Owner xem được và xóa theo tài khoản khi người dùng xóa tài khoản.
- Rehearsal PGlite, test Edge/handler, test UI, `npm test`, `check:ios15` PASS; thiết bị thật CHƯA CHẠY.

## 3. Phạm vi sửa (sau khi Owner duyệt)
- `supabase/migrations/` (một migration cho chương trình + đăng ký, một cho góp ý), `supabase/functions/_shared/` (cổng AI đọc chương trình; hàm Owner; hàm học viên), `src/staff/` (màn Owner), học viên: màn đăng ký trải nghiệm và màn góp ý (`src/Prototype.tsx` một người viết).
- Mức rủi ro cao nhất: **R3** (dữ liệu cá nhân mới, quyền truy cập tính năng AI, RPC private).
- Thiết kế (cổng [mcy-design-gate](../../.claude/skills/mcy-design-gate/SKILL.md)): **chưa có, vẽ trước** trên canvas: (a) màn Owner "Chương trình trải nghiệm", (b) thẻ mời/đăng ký và trạng thái (đã nhận chỗ / đang chờ / đã rút) cho học viên, (c) màn góp ý. Chờ Owner duyệt từng bảng.
- Hiện trạng: AI tắt; `entitlements` hiện chỉ cho khóa học/lớp (`subject_kind` ∈ course, cohort), **không dùng được cho tính năng**, nên cần bảng riêng; cổng AI hiện đọc `MCY_AI_PILOT_ACTORS` (tối đa 20 UUID, nhập tay).

## 4. Cố ý không đụng
Bảng `mcy_entitlements` và lớp học trực tiếp (khác mục đích); chữ đồng ý AI hiện có; chữ "đã chốt"; thanh toán (ngoài 1.0).

## 5. Thiết kế đề xuất
**Dữ liệu (schema `private`, RLS bật, thu hồi mọi quyền client, RPC `security definer`, `search_path` rỗng, chỉ `service_role` EXECUTE, PT409 cho xung đột):**
- `mcy_programs(id, key, title, feature_key, capacity, opens_at, closes_at, status[draft|open|closed], consent_text_version, created_by, revision)`.
- `mcy_program_members(program_id, user_id, status[active|waitlist|withdrawn|ended], joined_at, admitted_at, source)`: một dòng đang hiệu lực mỗi (người, chương trình); xóa theo xóa tài khoản.
- RPC đăng ký nhận chỗ **nguyên tử** (khóa theo chương trình, đếm `active` < `capacity` mới nhận, ngược lại `waitlist`); khi có chỗ trống (Owner nâng sức chứa, người rút) tự đưa hàng chờ lên theo thứ tự, không cần tác vụ nền.
- `mcy_feedback(id, user_id nullable, kind[idea|dislike|bug], text ≤ 1.000 ký tự, screen_hint, app_version, locale, created_at, status[new|triaged|done], owner_note)`; không thu nội dung nhạy cảm tự động, không gửi cho AI, giới hạn tần suất.

**Cổng AI:** `aiGate`/`cohortContains` thêm nguồn thứ hai: người dùng là thành viên `active` của chương trình có `feature_key = 'chut_assistant'` và chương trình đang mở. Biến môi trường giữ nguyên làm lối dự phòng/khẩn cấp của Owner (không gỡ).

**Quyền riêng tư và đồng ý:** đăng ký trải nghiệm là một mục đồng ý riêng (sửa/rút được), tách khỏi chữ đồng ý AI; Owner chỉ thấy mã người dùng và email đã xác nhận của người đã đăng ký (cần chốt có cần email để liên hệ không; đề xuất: chỉ nếu người dùng tự bật "cho phép liên hệ"). Góp ý là dữ liệu cá nhân: nêu rõ trong chính sách, xóa theo tài khoản.

**Lưu ý đã nêu khi duyệt:** chương trình này **không** thay các cổng khác của AI (Owner xác nhận quyền riêng tư theo khóa, mô hình, giá, ngân sách, công tắc bật); nó chỉ quyết **ai** thấy tính năng khi AI đã bật.

## Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| Cổng AI (`cohortContains`, `aiGate`) | thêm nguồn "thành viên chương trình" | biến `MCY_AI_PILOT_ACTORS` vẫn chạy như cũ | test cổng, giữ test hiện có |
| Schema `private` | bảng chương trình, thành viên, góp ý | xóa tài khoản phải xóa dòng của người đó | rehearsal PGlite (`delete_my_account`) |
| Màn Owner / học viên | màn mới | cổng thiết kế; tệp nóng một người viết | E0 |
| Chính sách/đồng ý | mục đồng ý đăng ký trải nghiệm, nội dung góp ý | Owner duyệt chữ, không viết thay | chờ duyệt |

## 6. Bảo mật
- Đăng ký chỉ qua RPC; danh tính lấy từ token, không từ nội dung gửi; học viên không tự nâng sức chứa hay xem người khác; Owner-only cho quản lý; kiểm ACL hiệu lực (kể cả TRUNCATE/PUBLIC) và test âm theo vai.
- Chống đăng ký ồ ạt: cần tài khoản đã xác nhận email; giới hạn tần suất; không tính chỗ cho tài khoản đã xóa.
- Góp ý: làm sạch ký tự điều khiển, không hiển thị HTML, giới hạn số lượng mỗi ngày/người.

## 7. Hoàn tác
Đóng chương trình (status `closed`) hoặc xóa đường chương trình khỏi cổng thì AI quay lại chỉ theo biến môi trường; migration chỉ thêm (expand-only).

## 8. Các bước
| Bước | Nội dung | Cỡ |
|---|---|---|
| E0 | Vẽ bảng (a)(b)(c) trên canvas, Owner duyệt | S |
| E1 | Migration chương trình + thành viên, rehearsal PGlite (đồng thời, ACL, xóa tài khoản) | M |
| E2 | Edge/handler: Owner quản lý, học viên đăng ký/rút, cổng AI đọc chương trình; test | M |
| E3 | Màn Owner + màn học viên theo bảng đã duyệt; Playwright | M |
| E4 | Góp ý: migration + handler + màn học viên + màn Owner (có thể làm song song E1–E3, khác tệp) | M |
| E5 | Áp staging + deploy Edge theo `mcy-supabase-rollout` (khi Owner yêu cầu) | S |

## 9. Cách thử (Owner)
Tạo chương trình 2 chỗ → đăng ký bằng 3 tài khoản thử → hai người nhận chỗ, một người chờ → nâng lên 3 chỗ → người chờ tự được nhận → rút một người → kiểm AI chỉ hiện cho người đang `active` (sau khi Owner đã bật AI).

## 10. Lệnh kiểm
`npm run check:quick`, `npm test`, `npm run check:ios15` (trước push), rehearsal PGlite của hai migration, test Playwright liên quan.

## 11. Rủi ro còn lại
- Cần ý kiến pháp lý về thu thập đăng ký (dữ liệu cá nhân) và góp ý; Owner chịu trách nhiệm chính sách.
- Chưa thử trên thiết bị thật; chưa thử tải đồng thời thật trên staging.
- Người dùng chưa đăng nhập: chương trình đề xuất chỉ cho người đã có tài khoản (phù hợp với "chỉ thành viên trả phí dùng AI thật").

## 12. Cần duyệt
1. Đồng ý thiết kế chương trình thay cho danh sách nhập tay (giữ biến môi trường làm đường dự phòng)?
2. Đồng ý chỉ người có tài khoản đã xác nhận email mới đăng ký?
3. Đồng ý làm góp ý chung kế hoạch này (E4) hay tách riêng?
4. Chốt trước khi vẽ: học viên có cần để lại email liên hệ không (đề xuất: không, trừ khi tự bật).

## Quyết định của Owner 6/12 cho mục 12
Câu 1–4: **Đồng ý** (chương trình thay danh sách nhập tay, giữ biến môi trường làm đường dự phòng; chỉ tài khoản đã xác nhận email; góp ý làm chung kế hoạch này; không thu email liên hệ trừ khi học viên tự bật). Đúng cổng thiết kế: chưa viết mã giao diện trước khi Owner duyệt bảng vẽ E0.

## Quyền dùng AI: chỉ người trả phí (Owner 7/12, nhắc lại quyết định 18/11)
- Tính năng AI chỉ dành cho **người dùng trả phí**; người dùng miễn phí và khách chỉ có Gợi ý theo luật (lớp 1). Nội dung an toàn không bao giờ bị khóa sau trả phí.
- Hiện chưa có thanh toán (ngoài phạm vi 1.0) nên **chưa có ai trả phí**: máy chủ chỉ mở AI cho danh sách thử nghiệm (`MCY_AI_PILOT_ACTORS`, sau này là thành viên chương trình dùng thử sớm). Người dùng miễn phí ngoài danh sách đó đã không dùng được AI.
- Nguồn quyền dùng AI sau này (tách bạch, kiểm ở máy chủ): (1) quyền trả phí "có AI" trong bảng quyền (giai đoạn F); (2) thành viên chương trình dùng thử sớm do Owner mở, có hạn và giới hạn chỗ, là **ngoại lệ thử nghiệm trước khi bán**. Chương trình không được trở thành cửa miễn phí lâu dài: mỗi chương trình có ngày đóng và sức chứa.
- Cần Owner xác nhận: thành viên chương trình dùng thử sớm có được dùng AI như ngoại lệ thử nghiệm không (mặc định kế hoạch này: có, vì đó là mục đích của chương trình).
- Câu đồng ý AI ở màn Tài khoản đã được sửa theo lời Owner 7/12 cho đúng với AI tự chạy khi mở màn Gợi ý (nội dung nháp, Owner đọc lại).

## Quyết định của Owner 8/12 cho bảng E0 (từ chat; "Duyệt bảng E0")
Owner duyệt bảng E0a–E0e và trả 8 mục cho 14 câu hỏi. Cách ghép mục với câu hỏi dưới đây là suy ra từ thứ tự trả lời; Owner sửa nếu sai.

| # | Câu hỏi | Quyết định | Nguồn |
|---|---|---|---|
| 1 | Lối vào | Cá nhân › "Dùng thử sớm" và "Góp ý", **thêm một thẻ ở Hôm nay** khi có chương trình mở | Owner |
| 2 | Bấm là đồng ý | **Bấm "Tham gia" / "Vào hàng chờ" là đồng ý** dts-1. Điều kiện giữ: chữ và liên kết điều khoản hiện trước nút; máy chủ nhận mã phiên bản và từ chối nếu khác phiên bản hiện hành; ghi thời điểm | Owner + điều kiện của Claude |
| 3 | Văn bản dts-1 | **Owner duyệt nội dung 8/12** ([EARLY_ACCESS_TERMS_DTS1_DRAFT.vi.md](../../docs/product/EARLY_ACCESS_TERMS_DTS1_DRAFT.vi.md)): mục 2 (có thể thành tính năng trả phí), mục 8 (giữ 12 tháng), mục 3 và 9 (đơn vị, kênh hỗ trợ) đồng ý. Owner báo 10/12: gói pháp lý đã được duyệt, chữ giữ nguyên (chưa có bản duyệt trong repo; Owner tự lưu) | Owner |
| 4 | Số chỗ | Trần **500** là hợp lý (kiểm tra 1–500). Số chỗ thật của từng đợt do Owner đặt; ngân sách AI vẫn là cổng riêng | Owner |
| 5 | Thêm chỗ có tự nhận hàng chờ | Tự nhận theo thứ tự đăng ký, cùng giao dịch | Theo đề xuất |
| 6 | Mở lại chương trình đã đóng | Owner đóng tay thì mở lại được (có nhật ký); đã quá ngày đóng thì tạo đợt mới ("Tạo đợt mới từ chương trình này") | Theo đề xuất |
| 7 | Hiện vị trí hàng chờ | Có | Theo đề xuất |
| 8 | Báo được nhận | Chỉ trong app ở lần mở sau; không đẩy, không email | Theo đề xuất |
| 9 | Rút lui có tắt đồng ý AI | Không tự tắt; đồng ý AI là mục riêng ở Tài khoản (không có chỗ thì AI cũng không chạy) | Owner xác nhận cách hiểu 8/12 |
| 10 | Người bị Owner rút ra đăng ký lại | **Được**, trừ khi Owner tick "Không cho đăng ký lại" lúc rút: khi đó bị chặn đăng ký lại **trong chương trình đó**. Học viên thấy câu trung tính, không thấy lý do | Owner (xác nhận cách hiểu 8/12) |
| 11 | Công tắc "gửi kèm phiên bản và tên màn" | Bật sẵn, có xem trước giá trị thật | Theo đề xuất |
| 12 | Khách gửi góp ý | Được; 3 lần/24 giờ mỗi nhóm IP băm (muối đổi mỗi ngày, giữ ≤ 24 giờ) và trần chung 200 góp ý khách/ngày; tài khoản 5 lần/24 giờ | Theo đề xuất (con số do Claude chọn) |
| 13 | Hạn lưu góp ý | 12 tháng, rồi xóa; xóa ngay khi xóa tài khoản | Theo đề xuất |
| 14 | Ngoại tuyến | Giữ bản nháp trên máy, không tự gửi khi có mạng lại | Theo đề xuất |

**Đề xuất bổ sung của Claude (Owner đồng ý ngày đóng bắt buộc ≤ 90 ngày 8/12; các ý còn lại chưa phản đối), để chương trình không thành cửa miễn phí lâu dài (quy tắc trả phí 7/12):** (a) **ngày đóng bắt buộc** và không quá 90 ngày sau ngày mở (bảng E0a đang cho để trống); (b) ngày đóng là ngày hết đăng ký **và** hết quyền dùng tính năng của thành viên; (c) cổng AI kiểm thành viên bằng một truy vấn có chỉ mục, **lỗi thì đóng** (không có quyền); (d) giữ dòng thành viên 12 tháng sau khi chương trình kết thúc rồi xóa (xóa lười theo lần Owner mở danh sách, không cần tác vụ nền), xóa ngay theo tài khoản; (e) chặn đăng ký lại gắn mã tài khoản, nên tài khoản mới vẫn vào được: nói thẳng với Owner, không hứa chặn tuyệt đối.

**Bảng cần vẽ bổ sung trước E3 (giao diện):** E0a, hộp rút người thêm ô tick "Không cho đăng ký lại", nhãn "Đã bị chặn đăng ký lại", ngày đóng bắt buộc; E0b màn 9, biến thể bị chặn. Phần backend (E1, E2, E4 không có giao diện) không phụ thuộc các bảng này.

## Phương án triển khai tối ưu (đề xuất 8/12)
Chia theo vùng tệp để chạy song song, mỗi việc một nhánh riêng, Opus 5.5 (effort high):
| Đợt | Việc | Vùng tệp | Phụ thuộc |
|---|---|---|---|
| 1a | E1+E2: migration chương trình/thành viên (kèm rehearsal PGlite, đồng thời, ACL, xóa tài khoản), Edge học viên (trạng thái, tham gia, rút lui), hành động Owner, cổng AI đọc chương trình | `supabase/migrations/` (một tệp), `supabase/functions/_shared/earlyAccess*.ts`, `mcy-ai-assistant` (cổng), hợp đồng ở `supabase/functions/_shared/earlyAccessContract.ts` | Không |
| 1b | E4 backend: migration góp ý, hàm gửi góp ý (khách và tài khoản, giới hạn, trùng), hành động Owner đọc/lọc/ghi chú, rehearsal | `supabase/migrations/` (tệp thứ hai), `supabase/functions/_shared/feedback*.ts`, hàm mới `mcy-feedback` | Không (chung `owner-control-plane` với 1a: Claude gộp tay) |
| 2a | E3 màn học viên: Cá nhân + thẻ Hôm nay + màn đăng ký + màn góp ý | `src/earlyAccess/`, `src/feedback/`, điểm gắn tối thiểu ở `Prototype.tsx`/Cá nhân (một người viết) | 1a, 1b (hợp đồng); bảng bổ sung; Owner duyệt chữ dts-1 |
| 2b | E3 màn Owner: tab "Dùng thử sớm", "Góp ý" | `src/staff/` | 1a, 1b |
| 3 | Rà soát độc lập, cổng đầy đủ (`npm test`, `check:ios15`, Playwright), gộp vào `main` | | 2a, 2b |
| 4 | E5 áp staging + deploy Edge | | Owner yêu cầu riêng |
Lý do: tách 1a/1b vì khác bảng, khác hàm, khác kiểm thử; UI chờ hợp đồng máy chủ để không viết hai lần; `Prototype.tsx` là tệp nóng nên chỉ một người sửa; áp staging và đẩy lên chỉ khi Owner yêu cầu.

## Progress
- [x] E0 bảng thiết kế: Owner duyệt 8/12 (cần vẽ bổ sung E0a/E0b cho ô chặn đăng ký lại và ngày đóng bắt buộc)
- [ ] E1 migration chương trình (đợt 1a)
- [ ] E2 Edge và cổng AI (đợt 1a)
- [ ] E3 giao diện (đợt 2; chữ dts-1 đã duyệt 8/12, chờ hợp đồng backend đợt 1)
- [ ] E4 góp ý (backend đợt 1b, giao diện đợt 2): backend xong và đã gộp vào `main` ở máy 8/12, chưa áp/deploy ([kế hoạch 1b](../done/2026-12-08-feedback-backend-1b.md)); giao diện chưa làm
- [ ] E5 áp staging
