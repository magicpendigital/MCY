# Báo cáo tổng hợp: UI/UX, vận hành và mức sẵn sàng truyền thông của MCY — 20/12/2026

**Cách đọc.** Điều phối viên (Claude) chỉ giao việc, thu báo cáo và ghép bằng quy tắc đã khai báo trước trong [CHARTER.md](CHARTER.md). Mọi nhận định dưới đây thuộc về agent được nêu tên; con số tính bằng script từ khối JSON của các báo cáo gốc. Tệp gốc: [reports/](reports/). Chỗ nào điều phối viên tự sửa sai của mình được ghi ở mục "Đã kiểm".

## Kết luận theo ngưỡng đã khai báo (CHARTER mục 9)

| Dữ kiện đầu vào | Giá trị | Nguồn |
|---|---|---|
| S0 mở sau kiểm toán | **0** (thô cũng 0) | 12 báo cáo vòng 1; F1 `gate_notes` |
| S1 mở sau kiểm toán | **10 nhóm** (từ 24 S1 thô; 2 nhóm chỉ ảnh hưởng Android) | F1 |
| Trung vị luồng chính (P1: hiểu app 2,5 · bắt đầu bài 3,5 · xem bài 3,0) | **3,0** (bước "xem trọn bài" chưa agent nào chạy được) | P1, F1 |
| Trung vị theo nhóm người dùng | N1 3,0 · **N2 2,5** · N3 3,0 · N4 3,0 | P1, P2, P3, P4 |

| Kênh | Kết quả áp cơ học | Số nhóm S1 mở ảnh hưởng kênh (theo PL1, lấy từ bảng nhóm F1) | Ghi chú nguyên văn của các agent |
|---|---|---|---|
| **K-web** | **SẴN SÀNG CÓ ĐIỀU KIỆN** | 8 | 11 agent ghi `conditional`, 1 agent (T1) ghi `go` |
| **K-and-closed** | **SẴN SÀNG CÓ ĐIỀU KIỆN** | 9 | 8 `conditional`, 3 `go` (P2, S1, S5; P2 và S1 không kiểm bản Android), 1 `na` |
| **K-and-prod** | công thức ra **CÓ ĐIỀU KIỆN** | 8 | 5 agent (O1, P4, S3, S4, T2) ghi `not_ready` vì kênh chưa thể mở trước M1 (đủ 12 tester × 14 ngày, backend B1, Production); 6 ghi `conditional` |
| K-ios | không chấm (chưa build) | — | — |

**Điểm rẽ nhánh do Owner quyết:** nếu Owner nâng F-P2-01 (check-in báo đau, không có lời dừng) từ S1 lên S0, theo đúng công thức mọi kênh thành **CHƯA SẴN SÀNG** cho tới khi sửa xong (PL1 mục 0, OD-01). Điều phối viên không chọn hộ.

"Điều kiện" của kết quả có điều kiện chính là 10 nhóm S1 trong bảng ở mục "Đã kiểm" bên dưới.

---

## Việc
Đánh giá UI/UX và vận hành của MCY trước khi bắt đầu truyền thông kéo người dùng cuối truy cập, đăng ký, sử dụng; đứng trên góc nhìn từng nhóm người dùng; có kiểm toán công bằng độc lập và kế hoạch cải tiến. Nhóm làm việc: 14 agent (Opus 5.5: T1, T2, F1, PL1; Sonnet 5.5: P1–P4, S1–S5, O1), bản giao việc ở [roles/](roles/).

## Đã thay đổi
- Chỉ thêm tài liệu: `docs/status/launch-readiness-review-2026-12-20/` (hiến chương, 15 bản giao việc, 14 báo cáo, ảnh và số đo ở `reports/assets/`, báo cáo này) và `plans/active/2026-12-20-ux-launch-readiness-review.md`. Không sửa mã ứng dụng, migration, nội dung, runtime bảo vệ.
- **Cài đặt mạng của môi trường:** theo yêu cầu duyệt của Owner, thêm host `motchutyoga.magicpendigital.com` vào danh sách cho phép của môi trường "Default" (môi trường cá nhân, áp dụng cho các phiên sau). Muốn gỡ thì xoá host này trong cài đặt môi trường.

## Cách Owner thử
1. Mở báo cáo này rồi chọn vài finding bất kỳ để đối chiếu với báo cáo gốc cùng tên trong `reports/`.
2. Tự thử điểm quan trọng nhất (F-P2-01) trên trang thật: Check-in → chọn vùng Cổ = "Đau nhức" → Lưu → "Tìm bài phù hợp". F1 thấy app đi thẳng tới "Xem bài: Cổ và vai" mà không có lời dừng; đường "Tôi đang đau…" ở Hôm nay thì có.
3. Thử đường 3 chạm: màn chào → "Trải nghiệm thử" → chọn vùng → Phát. P1, S1, S4 đếm đều thấy 3 chạm (video YouTube chưa phát được trong môi trường kiểm).
4. Mở `https://motchutyoga.magicpendigital.com/` rồi chia sẻ thử link `/tap/co-vai` sang Zalo thật để xem thẻ xem trước (chưa agent nào thử trên Zalo/Facebook thật).

## Đã kiểm
**Lệnh chạy bởi điều phối viên, ở commit nhánh `8bf17f9` (cây làm việc chỉ thêm tài liệu), môi trường container Linux 4 CPU:**

| Lệnh | Kết quả |
|---|---|
| `npm run check:quick` | PASS 7/7 |
| `node scripts/check-plan.mjs` | PASS |
| `npm run check:ios15` | PASS (chỉ phần tĩnh; iPhone iOS 15 thật vẫn CHƯA CHẠY) |
| Kiểm cơ học 12 khối JSON vòng 1 | PASS: parse được, đủ trường bắt buộc |
| Quét mẫu khoá bí mật trong thư mục báo cáo | 1 khớp mẫu, là tên tiền tố `sb_secret_…` trong câu chữ, không có giá trị khoá |

**Số liệu tổng (tính bằng script từ JSON gốc):** 209 finding vòng 1 = 58 điểm mạnh + 151 lỗi/khoảng trống/rủi ro (24 S1, 80 S2, 47 S3). Mức bằng chứng: 127 loại A, 73 loại B, 9 loại C. **Điều phối viên đã nêu sai tổng là 199 trong một tin trước; con số đúng là 209 (F1 phát hiện, tôi cộng lại từng báo cáo: 19+9+16+13+12+29+20+27+17+11+16+20).**

**Điểm theo agent (trung vị các điểm 0–4 do chính agent chấm):**

| Agent | Trung vị | Agent | Trung vị |
|---|---|---|---|
| P1 người mới | 3,0 | S3 nội dung | 3,0 |
| P2 người thận trọng | 2,5 | S4 phễu | 2,75 |
| P3 người tập đều | 3,0 | S5 thị trường | 2,0 |
| P4 giảng viên/Owner | 3,0 | T1 hiệu năng | 3,0 |
| S1 UI/thương hiệu | 3,0 | T2 bảo mật/riêng tư | 2,5 |
| S2 trợ năng | 3,0 | O1 vận hành | 2,0 |

Điểm thấp nhất theo từng nhiệm vụ (nguyên văn điểm agent chấm): nội dung giảng viên đủ cho 1.0 (P4-T6) 1,5 · nhắc tập (P3-T5) 1,5 · đo lường truyền thông (S4) 1 · link gốc có thẻ xem trước (S4) 1,5 · chữ cỡ lớn và phụ đề cho N2 (P2-T4, T6) 2,0.

**Kiểm toán công bằng (F1, Opus 5.5):** 40 phán quyết: 26 xác nhận, 10 xác nhận một phần, 1 không tái hiện được, 3 không đủ bằng chứng. 4 finding bị loại khỏi cổng (F-S1-24, F-S5-03, F-S3-09, F-S1-14); 5 hạ S1→S2 (F-P1-01, F-S3-01, F-S3-05, F-S5-01, F-S5-02); 1 nâng S2→S1 (F-T1-10). 25 nhóm trùng, 10 cờ thiên lệch, 10 mâu thuẫn (3 chưa phân xử: mức chữ nhỏ G9, mức cổng CI G5, mức F-P2-01). Độ tin cậy báo cáo vòng 1 theo F1: **A** = P2, S2, S4, T1, T2; **B** = P1, P3, P4, S1, S3, S5, O1. F1 ghi độc lập vòng 1 bị ảnh hưởng không đáng kể (S1 và S3 mỗi agent vô tình thấy một dòng từ nơi khác nhưng không dùng).

**10 nhóm S1 còn mở sau kiểm toán (nguồn: F1; chi tiết việc sửa: PL1 mục 1):**

| Nhóm | Nội dung | Kênh bị ảnh hưởng |
|---|---|---|
| G1 | Màn đồng ý bắt buộc không có liên kết điều khoản/chính sách; ghi "phiên bản 0.1" trong khi web là terms 0.2 / privacy 0.7; còn công tắc AI | web, Android (khi đăng ký) |
| G2 | `privacy.html` 0.7 không nêu mục Góp ý (đang thu thật, cả từ khách) | tất cả |
| G3 | Data safety trên Play Console (27/10) lệch mã RC1 | chỉ Android |
| G4 | Không sao lưu/khôi phục; project staging đang làm production (quyết định hoãn Pro 19/12) | tất cả |
| G5 | Không có cổng CI trước khi lên miền công khai: 4/8 lần CI gần nhất trên `main` đỏ, không branch protection | web (tranh cãi mức: T1 S2; T2, O1 S1) |
| G6 | Hồ sơ nội dung 0/38 clip đạt "ĐỦ" (quyền, phụ đề, duyệt chuyên môn) trong kho; Owner báo có thể đã ghi trên staging | tất cả |
| G7 | Tester Closed testing đang dùng bản 1.0.7, RC1 chưa dựng/tải | chỉ Android |
| G8 | Check-in báo đau (F-P2-01) đi thẳng tới danh sách bài, không có lời dừng | tất cả (S1, biên S0, Owner quyết) |
| G9 | Chữ an toàn/pháp lý/điều hướng nhỏ 9–12 px cho N2 | tất cả (tranh cãi mức: P2 S1; S1-ui, S2 S2) |
| G10 | Nghĩa vụ theo Luật BVDLCN 91/2025 và NĐ 356/2025 chưa ai xác nhận (mức C, không phải ý kiến pháp lý) | tất cả |

**Điểm mạnh đã xác nhận (nêu theo báo cáo gốc, bằng chứng A/B):**
- Vào bài đúng 3 chạm (1 chạm từ link `/tap/*`); không ép đăng ký hay check-in (P1, S1, S4).
- Không có lời hứa chữa bệnh hay "% cải thiện"; phản hồi sau buổi trung thực; "Tôi đang đau" dẫn tới thông điệp an toàn rõ (P2, P3, S1).
- Khách không gửi yêu cầu ghi, không cookie, không phân tích bên thứ ba; bundle live chỉ có khoá publishable; 219 hàm `security definer` đều có `search_path` rỗng (T2).
- Focus nhìn rõ, ngữ nghĩa và landmark tốt, ba trang pháp lý axe sạch (S2); dấu tiếng Việt không bị cắt, giọng điệu dịu (S1, S3).
- Không lỗi trang, CLS 0, luồng 3 chạm chạy được; `check:ios15` PASS khi dựng từ bản xuất sạch (T1).
- Staff: thông báo chạm giới hạn 50/24 giờ rõ ràng, MFA đủ trạng thái, hướng dẫn có ảnh (P4).

**Giới hạn của chính phép đo (F1, điều phối viên không thêm bớt):** manifest danh mục ở `*.supabase.co` bị proxy chặn, nên mọi quan sát "live" về Khám phá, bài đọc, nhãn thẩm định là gói nội dung đóng sẵn, không phải thứ người dùng thật thấy; mã cục bộ ở `8bf17f9` còn live ở `5540e9b`; hiệu năng đo trên container 4 CPU, số tương đối. Điều phối viên ghi nhận thêm ba lỗi của chính mình: tổng finding sai (199 thay vì 209), bản giao việc S5 ghi "video 2–2,5 phút" (S5 đo thực là 17–64 giây, trung vị 35 giây; con số cũ là tổng của nhóm 4 bài), và sổ tay chung ghi tab thứ 4 là "Hồ sơ" trong khi app dùng "Cá nhân" (DESIGN_SYSTEM.md cũng ghi "Hồ sơ").

## Chưa kiểm (CHƯA CHẠY)
- Phát video YouTube thật và bước "xem trọn bài" (host bị chặn): bước 3 của luồng chính chưa ai chạy.
- Danh mục nội dung thật từ Supabase, nhãn "Chuyên gia đã thẩm định", "HÌNH AI", bài đọc trên live.
- Đăng ký, đồng ý, đồng bộ, xoá tài khoản đầu cuối; thư Resend, giới hạn 429; RLS trên cơ sở dữ liệu thật.
- iPhone/iOS 15 thật, Android thật và bản 1.0.7 tester đang dùng, TalkBack/VoiceOver/Voice Access, cỡ chữ hệ điều hành thật, WebKit.
- Xem trước link trên Zalo/Facebook thật, chia sẻ qua share sheet, PWA/quay lại.
- Giới hạn gói Supabase/Vercel/Resend (trang nhà cung cấp bị chặn); văn bản gốc Luật 75/2025/QH15, 91/2025/QH15 và NĐ 356/2025 (chỉ có đoạn trích tìm kiếm, mức C).
- Thử với người dùng thật N1/N2: mọi nhận định "người dùng sẽ bỏ đi" là suy luận.
- Bài viết tham khảo của Greg Isenberg: không tải được (x.com bị chặn); phương pháp dựng theo mô hình nhiều agent chuyên trách và kiểm toán độc lập, chưa đối chiếu với bài.

## Rủi ro còn lại
- **Quyết định mức F-P2-01** thay đổi trạng thái cả ba kênh (S1 hay S0).
- Kết quả thị trường toàn bằng nguồn mức C (S5: không mở được trang gốc; không tìm thấy nguồn cho giá VND, lượt tải, đánh giá ở Việt Nam). S5 kết luận: 38 clip dài 17–64 giây là Shorts không công khai, nên không có đường được tìm thấy tự nhiên (F-S5-02, hạ S2 sau kiểm toán).
- Hiện không đo được hiệu quả truyền thông: đo lường đóng (`MEASURE_OFFER_OPEN=false`), không UTM; quay lại ngày 2 và 7 không đo được (S4, PL1).
- Đường găng: đồng hồ 14 ngày Closed testing chưa bắt đầu; nếu bắt đầu 31/12 đủ vào 14/1, nếu 28/1 thì rơi vào Tết (~6/2) (O1).
- Chuyên gia là mô hình ngôn ngữ: kết luận là giả thuyết có bằng chứng, cần kiểm lại bằng tester thật.
- PLAN.md tự mâu thuẫn ở dòng 54/62 và 59/66 (đã đẩy hay chưa, CI xanh hay đỏ) theo O1, T1, F1.

## Việc tiếp theo / cần Owner quyết
Kế hoạch cải tiến đầy đủ: [reports/PL1-improvement-plan.md](reports/PL1-improvement-plan.md) (58 mục: 10 làm trước truyền thông, 27 làm song song, 11 sau M1, 10 không khuyến nghị; mọi finding không phải điểm mạnh đều truy được tới một mục). Truyền thông chia 4 bậc (PL1 mục 5): **Bậc 0** (tuyển tester, soạn nội dung, ghi sổ tay kênh/ngày) làm được ngay không cần sửa mã; **Bậc 1** chia sẻ web có kiểm soát cho khách; **Bậc 2** kêu gọi đăng ký; **Bậc 3** quảng cáo trả tiền và Play Production. Điều kiện mở từng bậc ghi ở PL1 mục 5.

**15 câu cần Owner quyết** (PL1 mục 4b, phương án và đánh đổi ở đó; điều phối viên không chọn hộ), tóm tắt:
1. F-P2-01: giữ S1 hay nâng S0.
2. Cổng CI cho miền công khai: mức S1/S2 và cơ chế (branch protection, Ignored Build Step, miền theo nhánh `production`, hay chỉ quy ước).
3. Chữ nhỏ cho người thận trọng: S1 hay S2.
4. `privacy.html` 0.8: đăng ngay hay gộp với RC2.
5. Chữ đồng ý phương án A hay B (PLAN.md đang ghi chưa trả lời).
6. Sao lưu trước khi kêu gọi đăng ký: kết xuất và diễn tập / văn bản chấp nhận rủi ro / không kêu gọi đăng ký.
7. Pháp lý dữ liệu cá nhân và quảng cáo: hỏi người có chuyên môn hay văn bản chấp nhận rủi ro.
8. Nội dung 1.0: 15 hay 38 clip, phụ đề từng clip.
9. Thứ tự mời tester: mời ngay hay chờ RC1; có đưa sửa F-P2-01 vào RC1 không.
10. Lời hứa ở màn chào ("đã chốt").
11. Xếp loại "sửa lỗi" trong khoảng đóng băng cho các sửa màn có sẵn.
12. Định vị thị trường (công khai một số Shorts làm phễu, cam kết miễn phí, nêu tên người dạy).
13. Nhãn "chưa dùng AI" ở Hôm nay.
14. Mục "Lợi ích và lưu ý" gập sẵn.
15. Phạm vi miễn đóng băng B12 có phủ việc ẩn chữ AI ở màn đồng ý và Quyền riêng tư không.

Nếu Owner muốn lấp khoảng trống bằng chứng quan trọng nhất (danh mục thật và video), cần cho phép đọc host Supabase của dự án (chỉ đọc) và xem video bằng thiết bị thật; sau đó chạy lại các agent liên quan.

---
*Báo cáo gốc từng agent và khối JSON: [reports/](reports/). Phiếu kế hoạch: [plans/active/2026-12-20-ux-launch-readiness-review.md](../../../plans/active/2026-12-20-ux-launch-readiness-review.md).*
