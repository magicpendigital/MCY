<!-- plan-template v1 -->
# Kế hoạch — Đưa Chút và lớp trực tuyến vào vận hành (rà soát 2/1/2027)

Trạng thái: **đã duyệt 2/1/2027** (Owner: "Duyệt theo đề xuất"; mục 12 theo đề xuất, riêng câu 7 đồng ý lại vẫn là quyết định pháp lý của Owner). Lập **trước khi sửa code**; đây cũng là phiếu tiếp nhận (intake) theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md). Kiểm bằng `npm run check:plan plans/active/2027-01-02-chut-va-lop-truc-tuyen-van-hanh.md`. Khi xong, cập nhật `PLAN.md`.

Tài liệu này cập nhật [kế hoạch lớp 18/12](2026-12-18-live-classes-to-end-users.md) (kiểm kê đầy đủ G1–G21 vẫn ở đó) và [việc Chút tồn đọng 15/12](2026-12-15-chut-remaining-tasks.md). Chỗ nào khác nhau thì theo tài liệu này sau khi Owner duyệt.

## 1. Mục tiêu
Owner 2/1/2027: rà soát phase Chút và lớp online, đánh giá mức sẵn sàng, lập kế hoạch đưa hai tính năng vào vận hành trên app.

### 1.1 Mức sẵn sàng (commit `254cae66`, staging đọc chỉ-đọc 2/1/2027)

| Phần | Mức | Người học thấy gì hôm nay | Còn thiếu |
|---|---|---|---|
| Chút theo luật (lớp 1) | **Sẵn sàng có điều kiện** | Đang chạy trên web và bản Play nội bộ | Hai lỗi nhỏ (P2); thử iPhone iOS 15 thật |
| Chút lấy bài từ kho | **Sẵn sàng bật**, chờ Owner | Chưa (0 bài bật, công tắc chung tắt) | Owner bật từng bài và công tắc chung |
| Chút có AI (lớp 2, 3) | **Chưa sẵn sàng** | Không (app tắt cứng) | Mục P7 |
| Lớp trực tuyến Mức 1 (thử, ≤ 8 người) | **Chưa sẵn sàng** | Không ai có ghi danh | 3 lỗi chặn trong mã, chữ pháp lý, vận hành |
| Lớp trực tuyến Mức 2 (thư, tệp lịch) | Chưa có mã | Không | LC1b, `.ics`, bộ hẹn giờ |

### 1.2 Trạng thái thật trên `mcy-staging` (khác với tài liệu cũ)
| Mục | Tài liệu ghi | Đọc được 2/1 |
|---|---|---|
| Công tắc lớp trực tuyến | tắt | **bật** (từ 12/12); đề xuất lớp của giảng viên cũng **bật** |
| Thông báo trong app | tắt | **bật** (từ 12/12) |
| Công tắc AI trong DB | tắt | **bật** (từ 6/12, trần 1 USD/ngày); sổ ngân sách 0 dòng, 0 lượt gọi; app vẫn tắt AI |
| Kho bài Chút | 51 bài chưa có nhãn | **64/66 bài video đủ nhãn**; 0 bài bật; công tắc chung tắt |
| Lớp | 3 lớp mẫu + 1 | 4 đợt mở, 12 buổi (9 buổi đã qua vẫn "đã lên lịch", buổi cuối 8/1), **0 link họp**, 0 ghi danh |
| Giảng viên của lớp | — | đã đồng ý thỏa thuận hình ảnh bản 0.2 (không bị chặn) |

Chưa đọc được: biến môi trường Edge (`MCY_LIVE_*`, `MCY_AI_*`).

### 1.3 Phát hiện về Chút
- Bản khai công khai có 63 bài, 7 nhóm, không bài nào nằm ở hai nhóm; mỗi vùng ≥ 18 bài, vượt xa ngưỡng 3 bài Owner chọn 18/12. Ngưỡng đã có trong mã (`src/chut/lessonPool.ts:10`).
- Màn "Kho bài cho Chút" chưa có bật hàng loạt: Owner bấm từng bài (~64 lần).
- Xóa tài khoản không xóa tiến độ 7 ngày (`mcy.program7.v1`) và trí nhớ Chút (`mcy.chut.v1`) trên máy (`AccountDetailScreen.tsx`, đoạn dọn sau khi xóa).
- Nếu một vùng không còn bài nào hiện được, màn chuỗi vẫn nói "Đây là vài bài nhẹ nhàng chung" nhưng không có bài (`ChutSequenceScreen.tsx:291`). Hiếm.
- Đăng xuất giữ nguyên nhật ký trên máy (đúng quyết định "nhật ký thuộc máy", nhưng máy dùng chung sẽ thấy của người trước).
- Ô gõ chữ (lớp 3, đang tắt): "đau ngực khi hít sâu", "mình vừa ngất xỉu", "mình muốn tự sát" **không dừng lại**, chỉ hỏi vùng cơ thể (đã chạy `parseChutIntent` để xác nhận). **Không được bật lớp 3 khi chưa sửa.**

### 1.4 Phát hiện về lớp trực tuyến (mới so với 18/12)
Chặn Mức 1:
1. **Owner không ghi danh được học viên thật.** Form đòi dán "mã tài khoản" (UUID, `LiveClassesOwnerPanel.tsx:419`) mà màn học viên không hiện mã này.
2. **Lịch bị cũ.** Danh sách lớp đọc một lần cho cả phiên app (`src/classes/liveApi.ts:24`): đổi giờ, hủy buổi, dán link mới không hiện cho tới khi tải lại app, kể cả sau khi bấm thông báo.
3. **Chữ công khai chưa có lớp học.** `privacy.html` 0.8 đã đăng không có đoạn lớp; `terms.html` 0.2 không có quy tắc lớp; màn học viên và `delete-account.html` chưa có chữ cho giảng viên xin xóa tài khoản (Q10).

Cần biết khi vận hành:
- Học viên **không thể** bật "chia sẻ với giáo viên" (`AccountDetailScreen.tsx:228` chỉ cho rút). Giảng viên chỉ thấy số người, không thấy tên.
- Người có vai Owner/giảng viên tự thử vai học viên sẽ bị từ chối link vì xác thực hai bước, với câu báo sai. Thử bằng tài khoản học viên riêng.
- Thêm/dời buổi và đề xuất lớp của giảng viên đòi đã đồng ý thỏa thuận hình ảnh; màn nhân sự đã xử lý.
- Nhắc "ngày mai có buổi" chỉ sinh khi học viên mở web. Android/iOS native không hiện lớp.
- Ba lỗi thấp của thông báo (LC1a) chưa vá. Chưa từng thử bằng phiên thật theo vai hay hai phiên song song. Chưa có quy trình vận hành.

## 2. Tiêu chí xong
- **Chút kho bài:** Owner bật; bản khai công khai mang nhãn đúng số bài đã bật; cả 5 vùng lấy bài từ kho trên web Preview; tắt công tắc chung thì trở lại 15 bài cố định.
- **Lớp Mức 1:** 4/4 buổi của một đợt diễn ra; mỗi học viên lấy được link trong cửa sổ cho phép; người ngoài danh sách không lấy được; 0 lỗi thô; 0 sự cố riêng tư; Owner nói "đạt".
- Mỗi gói mã: `npm run check:quick`, `npm run test:unit`, `npm run check:ios15` xanh, CI `main` xanh.

## 3. Phạm vi sửa
- Bản này chỉ sửa tài liệu (`plans/`, `PLAN.md`).
- Khi thực hiện: `src/classes/`, `src/screens/classes/`, `src/screens/account/`, `src/screens/chut/`, `src/chut/`, `src/staff/`, `supabase/migrations/` (một tệp vá LC1a), `public/privacy.html`, `terms.html`, `delete-account.html`, `tests/`. Không đụng `content/`, runtime bảo vệ.
- Mức rủi ro cao nhất: **R3** theo [review matrix](../../.claude/skills/mcy-change-review/references/review-matrix.md), vì đồng ý, quyền vai, link họp và chữ pháp lý.
- Thiết kế (cổng [mcy-design-gate](../../.claude/skills/mcy-design-gate/SKILL.md)): "mã tài khoản" ở màn học viên và quy trình thư lớp **chưa có, vẽ trước**; làm mới lịch và sửa câu báo dùng bản LC0 đã duyệt.
- Hiện trạng: commit `254cae66`, cây sạch; hành vi phải giữ: khách ≤ 3 chạm, luật R1–R6, 15 bài dự phòng, mọi quy tắc LC0 (24 giờ, cửa sổ link).

## 4. Cố ý không đụng
- Công tắc, dữ liệu live, Edge: phiên này chỉ đọc. Mọi thay đổi do Owner bấm hoặc yêu cầu riêng.
- Thanh toán và lớp thu phí (ngoài 1.0); ghi hình, bài tập, nhận xét sau buổi (để sau).
- Tên bài của giảng viên (Owner đã quyết 31/12 để nguyên).
- Phương án lịch C Owner chọn 18/12 (bật lớp sau M1) vẫn là mặc định.

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| Bật kho bài | Chuỗi Chút đổi bài theo ngày | Web và bản Android 1.0.8; 1.0.7 không đổi | Đọc bản khai; `tests/chut-pool-learner.spec.ts` |
| Project `mcy-staging` sẽ thành production (B1) | Công tắc và dữ liệu mẫu đi theo | Toàn bộ người dùng | Dọn lớp mẫu trước khi chuyển |
| Màn tài khoản học viên | Thêm "mã tài khoản" (chỉ khi lớp bật) | Khách không thấy | Cổng thiết kế |
| RC2 và M1 | Mã lớp không gộp trong 5 ngày trước khi dựng RC | Đường găng tuyển tester | Điều kiện 18/12 |

Xét: giao diện, dữ liệu, vai/đồng ý, web/native, iOS 15, quy trình. Không đổi nội dung đã duyệt, không AI.

## 6. Bảo mật
- Không có bí mật trong tài liệu; không đọc tên, email người dùng khi rà soát.
- Link họp chỉ đi qua máy chủ kiểm quyền. Mã tài khoản không phải bí mật đăng nhập, chỉ hiện cho chính chủ.
- Migration vá theo `mcy-supabase-rollout`: diễn tập PGlite, rà soát độc lập, áp khi Owner yêu cầu, đọc lại quyền.

## 7. Hoàn tác
- Kho bài: tắt công tắc "Chút dùng kho bài" (về ngay 15 bài cố định).
- Lớp: tắt công tắc "Lớp trực tuyến" (dữ liệu giữ nguyên). Migration chỉ mở rộng, quay lại bằng migration tiến.
- Giới hạn: thư đã gửi và đồng ý đã ghi không thu hồi được.

## 8. Các bước
Ngày là dự kiến. M1 phụ thuộc số tester (hiện ~2/12), nên nhiều khả năng sau Tết.

| Bước | Khi nào | Nội dung | Ai làm | Cỡ |
|---|---|---|---|---|
| P0 | Tuần 4–8/1 | Owner đặt công tắc đúng ý: AI **tắt**; đề xuất lớp **tắt**; lớp trực tuyến **tắt** tới P5; tôi đọc lại và sửa `PLAN.md` | Owner + Claude | S |
| P1 | Tuần 4–8/1 | Owner bật bài (bắt đầu 5–8 bài mỗi vùng, thêm dần) rồi công tắc chung; tôi đọc bản khai, chạy spec Chút; Owner thử điện thoại 10 phút | Owner + Claude | S |
| P2 | 4–12/1, trước RC2 | Sửa Chút: xóa tài khoản dọn cả 7 ngày và trí nhớ Chút; câu đúng khi chuỗi trống | Claude | S |
| P3 | 11–22/1 | Sửa chặn lớp: (a) "mã tài khoản" ở màn học viên (vẽ, Owner duyệt); (b) đọc lại lịch khi mở "Lớp của tôi", bấm thông báo, quay lại app; (c) câu báo đúng khi vướng xác thực hai bước; (d) vá 3 lỗi LC1a; (e) chữ Q10 | Claude; rà soát R3 độc lập | M |
| P4 | 11–29/1, song song | Tôi nháp đoạn lớp cho `privacy.html`, `terms.html` và quy trình vận hành một trang; Owner sửa, ký; chọn giảng viên, giờ, một nền tảng họp; duyệt danh sách dọn lớp mẫu | Claude + Owner + giảng viên | M |
| P5 | Cuối 1/2027, trước Tết | Diễn tập nội bộ một buổi: Owner, giảng viên, 1 người thân bằng tài khoản học viên riêng; ma trận vai (ghi danh, link đúng/ngoài giờ, thu hồi, hủy buổi); iPhone 15.8 và Android Chrome; tắt rồi bật lại một lần; ghi biên nhận | Owner + GV + Claude | M |
| P6 | M1 + 7 ngày ổn định | **Bật Mức 1:** miễn phí, 1 giảng viên, 1 đợt 4 buổi, ≤ 8 người; Owner/giảng viên nhắn tay trước mỗi buổi | Owner bấm công tắc | M |
| P7 | 3–4 tuần sau P6 | Mức 2: thư đổi/hủy buổi (LC1b), tệp lịch, dòng nhắc; kế hoạch và bản vẽ riêng | Claude + Owner | L |
| P8 | Từ Q2/2027 (M3) | Chút AI, chỉ khi có đủ: sửa từ dừng (đau ngực, ngất, tự hại), Owner tự ghi duyệt danh sách dừng, tên và liên kết nhà cung cấp, chặn trẻ vị thành niên ở máy chủ, báo cáo D0, mô hình trả phí | Owner trước | L |

Cổng bật Mức 1: P3–P5 xong có bằng chứng; chữ đã ký và lên web; đợt ở trạng thái mở, link đã dán; quy trình đã đọc.

## 9. Cách thử
1. P1: mở `motchutyoga.magicpendigital.com`, Hôm nay → Chút → chọn một vùng; tên bài đổi so với trước và đổi theo ngày. Tắt công tắc chung, tải lại: trở về bài cũ.
2. P5: học viên thử đăng nhập, Cá nhân → "Lớp của tôi"; bấm "Vào phòng học" sớm (bị từ chối kèm giờ mở) và đúng giờ (vào được).
3. P5: giảng viên dời một buổi; học viên mở lại "Lớp của tôi" thấy giờ mới mà không phải đóng app.

## 10. Lệnh kiểm
- `npm run check:plan plans/active/2027-01-02-chut-va-lop-truc-tuyen-van-hanh.md`, `npm run check:quick`
- Gói mã: `npm run test:unit`, `npm run check:ios15`, spec Playwright `chut-*`, `live-classes-learner`, `my-classes`, `notifications-ui`, `owner-live-classes`, `teacher-live-classes`
- Vá LC1a: `tests/lc1a-notifications-rehearsal.cjs` (chạy tay, [hướng dẫn](../../docs/quality/PGLITE_REHEARSALS.md))
- Kết quả trên `254cae66`, Windows: `check:quick`, `test:unit`, `check:ios15` PASS. Playwright, rehearsal, thiết bị thật: CHƯA CHẠY.

## 11. Rủi ro còn lại
- P5 chạy trên project sẽ thành production vì chưa có staging mới và chưa có sao lưu (gói Free); giữ số dòng nhỏ và dọn ngay.
- Rủi ro thể chất của lớp trực tiếp lớn hơn bài video; chữ chưa có người chuyên môn pháp lý xem.
- Đổi phiên bản chính sách để xin đồng ý lại cần thêm mã và migration (`privacy-review-0.8` đang gắn cứng).
- iOS 15.0, TalkBack, hai phiên song song: chưa chứng minh.
- Nhắc thủ công: quên nhắn thì học viên có thể vắng.

## 12. Cần duyệt
1. Bật kho bài Chút ngay tuần này? → Có.
2. Tắt công tắc AI trong DB? → Có (app đã tắt; đây là khóa thứ hai).
3. Tắt lớp trực tuyến và đề xuất lớp cho tới P5? → Có.
4. Lịch lớp: giữ phương án C (bật sau M1) cộng diễn tập nội bộ cuối 1/2027, hay mở đợt thử nhỏ trên web trước M1? → Giữ C.
5. Mức 1 không chia sẻ tên học viên cho giảng viên qua app (giữ nguyên như hiện nay; học viên tự đặt tên khi vào họp)? → Có.
6. Ghi danh: học viên gửi "mã tài khoản" cho Owner (rẻ, ít rủi ro) hay Owner tìm theo email (thêm hàm máy chủ R3)? → Mã tài khoản.
7. Xin đồng ý lại khi thêm đoạn lớp vào chính sách, hay chỉ đăng bản cập nhật? → Owner quyết (pháp lý).

Thao tác ra ngoài (bật/tắt công tắc, áp migration, deploy, đăng trang, ghi danh, đẩy mã) mỗi việc cần Owner yêu cầu riêng.

## Progress
- [x] 1 Rà soát mã, kế hoạch, staging chỉ-đọc (2/1/2027)
- [x] 2 Lập kế hoạch này
- [x] 3 Owner trả lời mục 12 (2/1: theo đề xuất)
- [ ] 4 P0–P2: P2 xong trong mã (`e1e97565`, chưa triển khai); P0, P1 chờ Owner bấm công tắc
- [ ] 5 P3–P5: đọc lại lịch lớp và câu hai bước xong (`e1e97565`); bản vá LC1a (`ab3f9e76`, **chưa áp**, diễn tập 27/27); màn "mã tài khoản": Owner chọn **Phương án B** (2/1, bản vẽ trong chat: thẻ ở Cá nhân, nhóm "Lớp và nhận xét"), đã code, chưa triển khai; rà: chỉ người đăng nhập trên web khi lớp đang bật, không thêm lượt gọi máy chủ, mã không phải mật khẩu; [chữ lớp nháp](../../docs/release/LIVE_CLASS_COPY_DRAFT.vi.md) và [quy trình](../../docs/release/LIVE_CLASS_RUNBOOK.vi.md) chờ Owner; chữ Q10 chưa vào mã; P5 chưa làm
- [ ] 6 P6–P7
