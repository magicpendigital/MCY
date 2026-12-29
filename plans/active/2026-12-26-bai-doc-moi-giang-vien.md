<!-- plan-template v1 -->
# Kế hoạch — Giảng viên tạo bài đọc mới, thêm hình, bỏ nháp

Trạng thái: Owner duyệt phiếu 26/12 (“Duyệt và đẩy”) và 4 sửa đổi cùng ngày (“Đúng, làm theo đề xuất”, mục 1a); PR A đã gộp (PR #37), migration và Edge đã lên staging 27/12, công tắc `teacher_reading_create` đã bật 27/12. Owner duyệt BD-7 ngày 27/12; màn “Xóa hẳn” đã gộp 27/12 (PR #41, `8659706`). Việc đẩy nhánh đã được Owner yêu cầu; áp migration, triển khai Edge, đổi bucket và gộp vẫn cần lệnh riêng. Lập **trước khi sửa code**; đây cũng là phiếu tiếp nhận (intake) theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md). Kiểm bằng `npm run check:plan plans/active/2026-12-26-bai-doc-moi-giang-vien.md`. Khi xong, cập nhật `PLAN.md`.

## 1. Mục tiêu
Trang bài đọc trên web đã có mã (PR 32 đã gộp `main` `d9231bb4`) nhưng web vẫn trống: giảng viên chỉ sửa được bài đọc có sẵn, chưa tạo được bài mới, và 14 bài cũ không có người soạn nên đang tắt. Phiếu này cho giảng viên **tạo bài đọc mới đứng tên mình**, **thêm hình vào bài**, và **bỏ nháp** (xóa thật khỏi hệ thống, kể cả tệp hình, để giải phóng kho). Bài vẫn đi đường cũ: giảng viên gửi, Owner duyệt, Owner bật trong ứng dụng, rồi bật lên web theo BD-3.

Nguồn quyết định của Owner: 25/12 "Duyệt theo đề xuất" (bốn câu của trang bài đọc web); 26/12 câu 1 "Theo đề xuất" (màn soạn một trang), câu 2 "Làm cả hình.", câu 3 "Thêm nút bỏ nháp, và có thể xóa luôn khỏi hệ thống để giải phóng không gian lưu trữ trên server."; 26/12 "Duyệt theo đề xuất" cho BD-5, BD-6 và câu 4 đến 7 (xóa chỉ bản chưa từng gửi, Owner "Xóa hẳn" chỉ bài chưa từng hiện cho học viên, dọn tệp mồ côi sau 24 giờ, Owner duyệt từng hình cùng bản chữ, tối đa 4 hình mỗi bước, 12 hình mỗi bài, cạnh dài 1600 px, dưới 400 KB).

### 1a. Sửa đổi Owner duyệt 26/12 (“Đúng, làm theo đề xuất”), thay chỗ nào khác phiếu gốc
1. Đăng được cả ba loại hình (ảnh chụp, tranh vẽ, AI), Owner duyệt từng hình. Hàm đăng hiện chỉ nhận hình AI (`readingPublication.ts`), PR B phải sửa.
2. Kho công khai `reading-published` nhận thêm JPEG: Safari iOS không mã hóa được WebP từ `canvas`. PR B tải JPEG, không phải WebP.
3. "Lưu nháp" cũng cần tên bài, dấu hiệu dừng và ít nhất một bước có tên và nội dung (luật máy chủ đang dùng); BD-5 đã sửa chữ.
4. Làm phần chữ (PR A) trước; đưa bài đầu tiên lên web dạng "chỉ chữ" không chờ hình.

## 2. Tiêu chí xong
- Giảng viên đã kích hoạt thấy nút "Bài đọc mới", soạn trên một trang (tên bài, mở đầu, dành cho ai, chuẩn bị, dấu hiệu dừng bắt buộc, ít nhất một bước), "Lưu nháp" và "Lưu và gửi Owner duyệt" chạy; người soạn lấy từ hồ sơ đã kích hoạt, không gõ tay; mã bài do máy chủ cấp.
- Giảng viên thêm tối đa 4 hình mỗi bước, 12 hình mỗi bài; mô tả hình bắt buộc, chọn loại (ảnh chụp, tranh vẽ, tạo bằng AI), xác nhận quyền dùng; hình tạo bằng AI luôn hiện nhãn "AI".
- Owner xem hình qua đường 5 phút, duyệt cùng bản chữ; chỉ sau khi duyệt hình mới sao sang kho công khai; hình nháp chưa duyệt không truy cập được từ ngoài.
- "Bỏ nháp" xóa thật bản chưa từng gửi và tệp hình của nó; bản đã gửi không xóa được (máy chủ từ chối, không chỉ ẩn nút); bài không còn bản nào thì xóa luôn bài; một dòng nhật ký không giữ nội dung. Lượt dọn tự động xóa tệp không còn bản nào trỏ tới sau 24 giờ.
- Owner có nút "Xóa hẳn" chỉ cho bài chưa từng hiện cho học viên (có hộp xác nhận); bài đã từng hiện chỉ tắt.
- Rehearsal PGlite phủ: giảng viên đúng, giảng viên khác, Owner, học viên, vai trò hết hạn, hạn mức, lặp lại an toàn, bản đã gửi không xóa được, kiểm ACL/RLS/`search_path`, drift guard từ chối khi hàm đã đổi.
- `npm run check:quick`, `npm run test:unit`, `npm run check:ios15`, spec Playwright liên quan xanh.

## 3. Phạm vi sửa
- Staff (giảng viên và Owner): `src/staff/ReadingEditor.tsx` (dùng lại cho "bài mới"), `src/staff/TeacherContentPanel.tsx`, màn Owner duyệt bài (`src/staff/ContentReviewPanel.tsx`, `ContentHubPanel.tsx`), thêm màn tải và xem hình trong bài; `src/library/readingPublicationApi.ts` nếu manifest cần tên hình.
- Backend: một migration mới sau `20261226083959` (mở tạo bài đọc cho giảng viên, hàm bỏ nháp, hàm "xóa hẳn" cho Owner, bảng hình trong bài, hàm dọn mồ côi); `supabase/functions/_shared/contentWorkspace.ts`, `contentWorkspaceContract.ts` (cho phép sửa danh sách hình trong bài mới, hiện đang khóa); Edge `teacher-control-plane`, `owner-control-plane`, có thể một hàm dọn định kỳ; bucket `teacher-private` (đã nhận JPEG; hạ giới hạn cỡ cho hình bài) và `reading-published` (thêm JPEG) theo mẫu ảnh chân dung (`teacherPortraits.ts`).
- Tests: `tests/*.test.mjs`, `tests/*-rehearsal.cjs`, một spec Playwright; thêm vào danh sách `unit` trong `scripts/run-suite.mjs`.
- Mức rủi ro cao nhất: **R3** theo [review matrix](../../.claude/skills/mcy-change-review/references/review-matrix.md), vì migration, quyền tạo nội dung, lối xóa hẹp qua khóa bảo vệ lịch sử và kho tệp mới.
- Thiết kế (cổng [mcy-design-gate](../../.claude/skills/mcy-design-gate/SKILL.md)): canvas "Một chút yoga — hiện trạng, phân tích và đề xuất", trang "Trang bài đọc trên web", BD-5 và BD-6, Owner duyệt 26/12 ("Duyệt theo đề xuất").
- Hiện trạng: `main` `d9231bb4`; tệp đang dở của người khác: không; hành vi đang chạy phải giữ: bài đọc cũ, đường duyệt, trang `/bai-doc` và công tắc web, giảng viên sửa bài đọc đã có.

## 4. Cố ý không đụng
- `content/` (bài đã duyệt và hash của nó): bản đã duyệt không đổi; sửa là bản mới.
- Trang đọc cho người học trên ứng dụng và `/bai-doc` ngoài việc hiện hình của giảng viên: cùng khuôn như BD-1 và BD-2, không bố cục mới.
- Runtime được bảo vệ (`src/App.tsx`, `src/main.tsx`, `src/styles.css`, `src/mobile/`, `FlowStack.tsx`, `vite.config.ts`, `worker/index.js`): không đụng.
- Chữ "đã chốt" và chữ thỏa thuận: không đổi; chữ mới trong bản vẽ đánh dấu "chữ nháp" chờ Owner duyệt chữ.
- Việc xóa bài video, khóa học, hồ sơ giảng viên: ngoài phạm vi (chỉ bài đọc).

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| `mcy_content_save_version` (tạo bài đọc) | Cho giảng viên tạo bài đọc khi `p_item_id` rỗng, mã do máy chủ cấp | Bài video và khóa giữ nguyên; bài đọc cũ vẫn chỉ sửa | Rehearsal: giảng viên khác không sửa được bài người khác |
| Khóa `mcy_content_versions_guard` (cấm xóa) | Lối hẹp chỉ cho bản `draft` chưa từng gửi, qua hàm `security definer` | Lịch sử duyệt, bản đã gửi và đã duyệt | Rehearsal phải chứng minh bản đã gửi vẫn từ chối xóa |
| Kho `teacher-private` và bucket công khai | Thêm hình bài đọc; sao sang kho công khai sau khi Owner duyệt | Ảnh chân dung và chứng chỉ dùng cùng kho | Giữ đường riêng theo thư mục; kiểm đọc lại loại và cỡ ở máy chủ |
| Hợp đồng nội dung bài đọc | Cho phép danh sách hình trong bài mới (hiện khóa "hình không sửa được") | Bài cũ có hình từ thư viện giữ nguyên | `readingEditProblem` tách bài cũ và bài mới |
| Trang `/bai-doc` và ứng dụng | Hiện hình của giảng viên có nhãn AI | Bố cục BD-1, BD-2 | Kiểm thị giác sau khi có mã |
| Thỏa thuận hình ảnh (0.2) | Hình có mặt giảng viên cần phần A đã đồng ý | Công tắc bảo vệ thỏa thuận, đã có | Chỉ đọc trạng thái, không đổi chữ thỏa thuận |

Xét: giao diện (một trang, nút 44 px, hộp xác nhận), dữ liệu (xóa thật, nhật ký), vai trò (Owner, giảng viên), media (hình, nhãn AI), web (hình ở trang công khai), iOS 15 (xử lý hình trên trình duyệt phải qua `src/compat`, không dùng API mới), quy trình (hai PR).

## 6. Bảo mật
- Giảng viên chỉ tạo, sửa, bỏ nháp bài của chính mình; danh tính lấy từ token, không từ nội dung gửi; mọi hàm mới `security definer`, `set search_path = ''`, `revoke` khỏi `public, anon, authenticated`, `grant execute` cho `service_role` (theo `mcy-supabase-rollout`).
- Tải hình: đường tải một lần do máy chủ cấp, tên tệp do máy chủ đặt; máy chủ đọc lại loại, cỡ và kích thước pixel, không tin trình duyệt; trình duyệt thu nhỏ và bỏ thông tin chụp (vị trí, giờ) trước khi tải.
- Hình nháp ở kho riêng, chưa duyệt thì không có đường công khai; hình đã duyệt sao sang kho công khai dưới tên ngẫu nhiên, chỉ được nêu sau khi cơ sở dữ liệu ghi đã sao xong.
- Chữ mô tả và chú thích qua cùng bộ kiểm chữ (không liên kết, không `<` `>`).
- "Xóa hẳn" của Owner phải kiểm phía máy chủ rằng bài chưa từng hiện cho học viên (không có bản đã duyệt đang bật, không có học viên đã lưu); bài đã từng hiện thì từ chối.
- Nhật ký xóa chỉ giữ ai, lúc nào, mã bài, số bản, số hình; không giữ chữ hay hình.
- Không thư viện mới. Nếu cần thu nhỏ hình trên trình duyệt thì dùng `canvas` có sẵn; không thêm gói.
- Áp migration, triển khai Edge, đổi cấu hình bucket: chỉ khi Owner yêu cầu trong tác vụ đó; không `supabase db push`.

## 7. Hoàn tác
- Nút "Bài đọc mới" và nút thêm hình ẩn sau một công tắc cấu hình để tắt nhanh không cần đổi mã; tắt thì giảng viên chỉ sửa bài có sẵn như hôm nay.
- Migration chỉ mở rộng (expand-only); không xóa cột hay hàm cũ. Bài và hình đã tạo vẫn nằm đó khi tắt công tắc.
- Giới hạn: việc xóa thật không hoàn tác được; hộp xác nhận ghi rõ "Không khôi phục được". Bản đã bật lên web gỡ trong khoảng 5 phút (bộ nhớ đệm), như phiếu trang web.

## 8. Các bước
| Bước | Nội dung | Ai làm (agent/mca) | Cỡ |
|---|---|---|---|
| 1 | Thử màn thỏa thuận thật (CHƯA CHẠY). Quyền hiệu lực đã đọc lại ngay sau khi áp và tệp migration đã đổi tên `20261226083959` (PR 35) | agent | S |
| 2 | PR A: migration + hàm máy chủ cho **tạo bài** và **bỏ nháp** (+ "Xóa hẳn" của Owner, nhật ký), rehearsal PGlite | agent | L |
| 3 | PR A: màn "Bài đọc mới", nút "Bỏ nháp", hộp xác nhận, trạng thái, test | agent | M |
| 4 | PR B: bảng hình trong bài, đường tải lên kho riêng, bucket công khai nhận JPEG, cỡ, rehearsal | agent | L |
| 5 | PR B: màn thêm hình, màn Owner xem và duyệt hình, sao sang kho công khai, nhãn AI trên ứng dụng và web, lượt dọn mồ côi | agent | L |
| 6 | Đo thật: tốc độ trang có hình, dung lượng kho trước và sau, hình trên điện thoại Android và iPhone cũ, TalkBack (CHƯA CHẠY cho tới khi làm) | Owner + agent | M |
| 7 | Áp migration, triển khai Edge, gộp từng PR: mỗi việc cần lệnh riêng của Owner | Owner ra lệnh, agent làm | S |

### Rà độc lập PR A (26/12)
Đã sửa: chữ bài mới bị mất khi chuyển trang hoặc bấm “Đóng”; giới hạn độ dài theo byte; hộp “Bỏ nháp” nêu đúng bản đã gửi; không gọi bài đã gửi là nháp; bỏ nháp được bài Owner đã ẩn; tên bài chứa đường link bị từ chối; bản sửa bị trả về chữ cũ khi gửi lỗi (tìm thêm khi sửa).
Chưa sửa (nhỏ): sau khi bỏ nháp, số bản được dùng lại, nên một thẻ cũ mở sẵn của chính giảng viên đó có thể gửi chữ mới hơn chữ đang hiện trên thẻ. Owner vẫn duyệt đúng chữ đã gửi.

### Thiết kế kỹ thuật PR B (28/12, theo lệnh Owner "Làm PR B theo BD-6")
- Bảng `private.mcy_reading_images`; tệp ở `teacher-private/reading/<giảng viên>/<mã>`. Máy chủ tải tệp về đọc lại cỡ và điểm ảnh, **bỏ thông tin chụp (EXIF) thêm một lần**, tự tính mã băm.
- Hình nằm trong `media` của bản bài đọc (`source: "upload"`) nên đổi hình là bản mới, phải duyệt lại. Khóa ở cơ sở dữ liệu: hình phải đúng tệp đã tải và đúng người tải; gửi duyệt phải đủ mô tả (ít nhất 10 ký tự), loại và xác nhận quyền.
- Bỏ nháp, "Xóa hẳn" và lượt dọn 24 giờ xóa hàng hình không bản nào còn trỏ tới, rồi Edge xóa tệp.
- Công tắc `teacher_reading_images` (mặc định tắt). Chỉ bài giảng viên tạo mới; bài nhập từ thư viện giữ nguyên hình.
- Bản công khai để hình giảng viên ở trường riêng `uploads` (tệp `.jpg`): app bản cũ bỏ qua trường này, hiện bài chỉ chữ, không gắn sai nhãn AI.

### Khác với BD-6 (Owner duyệt 28/12: “Duyệt chỗ khác BD-6”)
- Tên tệp công khai là mã băm nội dung hình (không đoán được), không phải tên ngẫu nhiên.
- Không hiện phần trăm khi tải (tệp dưới 400 KB, thư viện không báo tiến độ); hiện "Đang tải lên…" và "Hủy tải".
- Giới hạn 400 KB do máy chủ kiểm; giới hạn chung của kho riêng giữ 10 MB (dùng chung với chứng chỉ).
- Màn Owner giữ biểu mẫu duyệt hiện có (gõ lời khai), chưa có nút “Duyệt chữ và hình” / “Trả lại kèm ghi chú” và dòng tổng “CẦN XEM” theo bước; Owner thấy từng hình kèm mô tả, loại, xác nhận quyền và nhãn AI.
- Thẻ tải lỗi có thêm “Bỏ qua”. Đủ 4 hình một bước hoặc 12 hình một bài thì hiện dòng “Đã có … hình”.
- Màn xóa và thu hồi bài chỉ hiện mô tả hình, không hiện ảnh.
- App học viên giữ đúng tỷ lệ hình tải lên, không cắt.
- Câu báo lỗi ngoài những câu có trên BD-6 vẫn là chữ nháp (Owner chưa xem từng câu).
- App Android bản đã cài chỉ hiện chữ (nhãn “CHỈ CHỮ”) với bài dùng hình giảng viên, cho tới khi có bản app mới.
- Owner chỉ chọn được “Duyệt” khi mọi hình đã tải lên màn xem trước; “Duyệt hàng loạt bài đọc Preview” bỏ qua bài có hình giảng viên.
- Hình tải lên mà chưa lưu vào bản nào bị dọn sau 24 giờ (đúng quyết định 26/12); người soạn để quá lâu mới lưu sẽ được báo bỏ hình và thêm lại.

### Khác với BD-5 (Owner cần xem, 26/12)
- Ứng dụng có hai trang "Bài video của tôi" và "Bài đọc của tôi", không phải một danh sách chung; nút video giữ tên "Soạn bài mới", dòng bài không đổi thành "Bài đọc · bản N".
- Màn "Bài đọc mới" có đủ các ô của màn "Sửa bài đọc" (hình vẽ lược Mục tiêu, Điều kiện, Chi tiết thêm).
- Chữ chưa có trên bản vẽ: bước thiếu tên hoặc nội dung, mục dài quá giới hạn, công tắc đang tắt, hộp xác nhận khi chưa biết bản đã gửi, danh sách trống.

## 9. Cách thử
1. Đăng nhập không gian giảng viên (giảng viên thử), vào "Bài của tôi", bấm "Bài đọc mới", điền tên và dấu hiệu dừng, thêm một bước, lưu nháp.
2. Thêm một hình có mô tả; thử chọn file PDF để thấy báo lỗi.
3. Bấm "Bỏ nháp", xác nhận; bài và hình biến mất, thông báo đếm đúng.
4. Tạo bài khác, gửi Owner; xác nhận không có nút "Bỏ nháp" cho bản đã gửi.
5. Đăng nhập Owner, mở bài vừa gửi, xem hình, duyệt; bật trong ứng dụng; bật "Trên web công khai" (BD-3) và mở `/bai-doc/<mã bài>`.

## 10. Lệnh kiểm
- `npm run check:quick`
- `npm run test:unit` (handler Edge với `rpc` giả)
- `node --test tests/teacher-reading-new-rehearsal.cjs` (PGlite, chạy tay: [PGLITE_REHEARSALS](../../docs/quality/PGLITE_REHEARSALS.md))
- `npm run check:ios15` trước khi đẩy
- Spec Playwright cho màn soạn, hình và hộp "Bỏ nháp" (`npm run test:runtime`, hoặc chạy riêng spec)
- Đo thật trên staging: CHƯA CHẠY cho tới bước 6; điện thoại iOS 15 và TalkBack chỉ ghi PASS khi Owner thử.

## 11. Rủi ro còn lại
- Lối xóa hẹp qua khóa bảo vệ lịch sử là điểm nguy hiểm nhất; nếu rehearsal để lọt bản đã gửi bị xóa thì dừng, không đẩy.
- Các số về hình (1600 px, dưới 400 KB, 12 hình mỗi bài) là đề xuất, chưa đo trên điện thoại thật; kho và gói lưu trữ hiện có chưa kiểm.
- Hình có người khác nhận ra được: giảng viên tự xác nhận, Owner nhìn lại; đây không phải tư vấn pháp lý.
- Thỏa thuận hình ảnh 0.2 chưa được rà pháp lý (đã ghi ở PLAN).
- Trang web vẫn trống cho tới khi có bài của giảng viên được duyệt, bật và có người đồng ý phần B.
- Migration trang web (`20261226083959`) và 4 hàm Edge đã có trên staging, quyền hiệu lực đã đọc lại 26/12. Chưa thử màn thỏa thuận thật; migration của phiếu này nối tiếp sau nó.

## 12. Cần duyệt
- Duyệt phiếu này (một phiếu, hai PR: A tạo bài và bỏ nháp, B hình).
- Chữ mới trong bản vẽ đánh dấu "chữ nháp" (ví dụ "Bỏ bản nháp… Không khôi phục được", các lỗi hình, ô xác nhận quyền dùng hình): Owner duyệt chữ trước khi bật cho giảng viên.
- Công tắc cấu hình tắt nút "Bài đọc mới": mặc định bật hay tắt khi mới triển khai? Đề xuất: tắt, Owner bật sau khi tự thử.
- Thao tác ra ngoài, **mỗi việc cần lệnh riêng**: đẩy nhánh và mở PR, áp migration lên staging, triển khai Edge, đổi cấu hình bucket, gộp PR.

## Progress
- [x] 1a Đọc staging 26/12 (chỉ đọc): migration trang web đã áp (`20261226083959`), 4 hàm Edge đã triển khai
- [x] 1b Đọc lại quyền hiệu lực, đổi tên tệp migration (PR 35)
- [ ] 1c Thử màn thỏa thuận thật
- [x] 2 PR A: migration và hàm máy chủ (tạo bài, bỏ nháp, xóa hẳn); diễn tập 13/13; gộp qua PR #37 (27/12)
- [x] 2b Migration `20261227171802_teacher_reading_new` đã áp staging 27/12 theo lệnh Owner; đọc lại: nội dung khớp tệp, 4 RPC chỉ `service_role` chạy được, công tắc tắt, số bài và bản không đổi
- [x] 2c Edge đã triển khai 27/12 (Owner chạy lệnh): `owner-control-plane` v61, `teacher-control-plane` v21, `teacher-collaboration` v22; mã đang chạy khớp từng byte với `a7ae7da`, gọi không đăng nhập trả 401. Chưa gọi bằng tài khoản thật
- [x] 2d Bật `teacher_reading_create` trên staging 27/12 theo lệnh Owner (version_no 2); đọc lại: 2 giảng viên được tạo bài, Owner thì không, số bài và bản không đổi
- [ ] 2e Owner thử "Bài đọc mới" và "Bỏ nháp" trên web
- [x] 3 PR A: màn "Bài đọc mới" và "Bỏ nháp" của giảng viên
- [x] 3b Nút "Xóa hẳn" ở màn Owner theo BD-7 (Owner duyệt 27/12: “Duyệt bản vẽ BD-7”); test với máy chủ giả, chưa thử bằng tài khoản thật
- [x] 4 PR B: bảng hình và đường tải lên (mã viết 28/12, diễn tập 11/11; migration `20261228100409` đã áp lên staging 28/12 theo lệnh Owner, đọc lại: 18 hàm khớp mã trong máy, RLS bật, không vai nào đọc được bảng, số bài không đổi (87 bài, 154 bản); 28/12 Owner triển khai 4 hàm Edge, PR 45 gộp `cbe552c`, công tắc đã bật 10:46 UTC; CHƯA CHẠY: tải hình thật bằng tài khoản giảng viên)
- [x] 5 PR B: màn thêm hình, Owner duyệt hình, nhãn AI, dọn mồ côi (rà độc lập 28/12, đã sửa 7 lỗi; kiểm với máy chủ giả)
- [ ] 6 Đo thật
- [x] 7 Áp, triển khai, gộp theo lệnh Owner (PR A 27/12, PR B 28/12)
