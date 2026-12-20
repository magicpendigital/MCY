# PL1-improvement-plan — Kế hoạch cải tiến có thứ tự (vòng 3), 20/12/2026

**Vai:** biến các finding đã qua kiểm toán thành kế hoạch làm việc theo đúng ràng buộc của dự án. Opus 5.5, effort high. Không chấm lại sản phẩm, không thêm finding mới.
**Giả định (có thể sai):** điều phối viên áp CHARTER mục 9 trên danh sách sau kiểm toán của F1 (10 nhóm S1, 0 S0, trung vị luồng chính 3.0); "truyền thông" được hiểu là nhiều bậc chứ không phải một công tắc bật/tắt.
**Phạm vi bằng chứng:** chỉ đọc CHARTER, sổ tay chung, bản giao việc PL1, phần mở + toàn bộ khối JSON + các mục khuyến nghị trong 12 báo cáo vòng 1 (209 finding: 58 điểm mạnh, 151 lỗi/khoảng trống/rủi ro), toàn bộ báo cáo F1, `AGENTS.md`, `PLAN.md`, `plans/active/2026-12-17-master-roadmap-to-launch.md`, `plans/active/2026-12-19-completion-plan-m1.md`, `review-matrix.md`, skill `mcy-design-gate`; kiểm tên lệnh trong `package.json`, tên tệp trong `tests/` và `docs/release/drafts/`.
**Công cụ:** Python đọc JSON (kiểm 151/151 finding không phải điểm mạnh đều truy được tới ít nhất một mục kế hoạch), `grep`, `sed`. Không chạy trình duyệt, không gọi mạng.
**CHƯA CHẠY:** mọi lệnh kiểm ở mục 6 (đây là kế hoạch, chưa có thay đổi nào để kiểm); không tái hiện finding nào; không đọc Play Console, Supabase, Vercel.
**Độc lập:** chỉ ghi tệp này. Không sửa mã, không commit, không đẩy.

---

## 0. Đầu vào sau kiểm toán và quy tắc lập kế hoạch

**Đầu vào cho cổng (lấy nguyên từ F1, mục 4–5):** 0 S0; 24 finding S1 thô quy về **10 nhóm S1** (G1–G10); G5 (cổng CI) và G9 (chữ nhỏ) là "tranh cãi mức"; G3, G7 chỉ thuộc kênh Android. Bốn finding bị loại khỏi cổng: F-S1-24, F-S5-03, F-S3-09, F-S1-14. Năm finding hạ từ S1 xuống S2: F-P1-01, F-S3-01, F-S3-05, F-S5-01, F-S5-02. F-T1-10 nâng S2 lên S1 (theo nhóm G5).

**Áp thử CHARTER mục 9 (chỉ để xếp bậc truyền thông; kết luận chính thức là của điều phối viên):**

| Kênh | S0 mở | Nhóm S1 mở ảnh hưởng kênh (theo bảng nhóm của F1) | Trung vị luồng chính | Kết quả cơ học |
|---|---|---|---|---|
| K-web | 0 | 8: G1, G2, G4, G5, G6, G8, G9, G10 | 3.0 (bước "xem trọn bài" chưa ai chạy) | SẴN SÀNG CÓ ĐIỀU KIỆN |
| K-and-closed | 0 | 9: G1, G2, G3, G4, G6, G7, G8, G9, G10 | 3.0, nhưng đo trên web `main`, **không** trên bản Android 1.0.7 tester đang dùng | SẴN SÀNG CÓ ĐIỀU KIỆN |
| K-and-prod | 0 | 8: G1, G2, G3, G4, G6, G8, G9, G10 | như trên | công thức cho CÓ ĐIỀU KIỆN; trên thực tế kênh chưa thể mở trước M1 (đủ 12 tester × 14 ngày, B1, Production), như O1, S3, S4, T2 đã ghi |
| K-ios | — | — | — | không chấm (CHARTER mục 7) |

Nếu Owner nâng F-P2-01 lên S0 (OD-01), K-web, K-and-closed và K-and-prod chuyển thành CHƯA SẴN SÀNG cho tới khi PL-01 có mặt trên kênh đó.

**Quy tắc áp cho mọi mục trong kế hoạch (từ AGENTS.md, PLAN.md mục 1 và 4, kế hoạch hoàn thiện mục 5):**
- Đóng băng tính năng mới tới hết M1; ngoại lệ chỉ cho lỗi chặn ra mắt, **mỗi ngoại lệ cần Owner phê duyệt riêng**. Mục nào cần ngoại lệ ghi rõ "OD-11".
- Mọi thứ người dùng thấy (học viên, staff, email, trang công khai) qua cổng thiết kế: bản vẽ trên canvas, rà soát theo nhóm người dùng/hiệu năng/bảo mật, Owner duyệt rồi mới viết mã.
- Chữ "đã chốt" chỉ đổi khi Owner ký. Chữ pháp lý và chữ đồng ý là chữ rà soát, Owner ký.
- Không đẩy `main`, không áp migration, không deploy Edge, không bật công tắc, không tải lên Play, không ghi dữ liệu live, không đọc live bằng khóa nếu Owner chưa yêu cầu **trong đúng việc đó**. Không `--force`.
- Runtime bảo vệ (`src/mobile/`, `src/styles.css`, `vite.config.ts`, …) chỉ đụng khi thiết bị thật chứng minh cần và Owner cho phép (PLAN.md:56 mục 3).
- Mọi thay đổi client: cổng iOS 15 (`npm run check:ios15`) trước khi đẩy; iPhone/iOS 15 thật ghi CHƯA CHẠY nếu chưa thử.
- Mức rủi ro R0–R3 theo `review-matrix.md`: R0 tài liệu/chữ không đổi hành vi; R1 giao diện trong hợp đồng sẵn có; R2 trạng thái lưu, nội dung/phát video, API; R3 đồng ý/xác thực, hướng dẫn sức khỏe, quyền nhân sự, cổng CI, phát hành, xử lý bí mật.

**Ký hiệu:** `PL-xx` = việc kế hoạch, `RJ-xx` = không khuyến nghị, `OD-xx` = câu Owner quyết (mục 4b). Mức trong ngoặc là mức sau kiểm toán; dấu `*` = F1 đã đổi mức.

---

## 1. Làm trước khi truyền thông (xử lý 10 nhóm S1)

Không có S0 để xử lý. Mười nhóm S1 được chia theo **bậc truyền thông mà chúng chặn** (mục 5), để Owner thấy việc nào chặn việc nào. Thứ tự trong mỗi bảng là thứ tự đề xuất làm.

### 1A. Trước Bậc 1 (chia sẻ web có kiểm soát, người dùng là khách)

| ID | Việc | Finding gốc | Kết quả mong muốn đo được | Công sức | Rủi ro | Owner / bản vẽ / cổng riêng | Phụ thuộc |
|---|---|---|---|---|---|---|---|
| **PL-01** (G8) | Khi check-in có vùng "Đau nhức" hoặc trạng thái chung "Khó chịu": hiện một câu dừng cố định (dùng lại chữ màn dừng đã duyệt) và nút tới màn "Tôi đang đau hoặc khó chịu", trước khi đi Khám phá. Tùy chọn: thêm liên kết nhỏ tới màn đó dưới "Dừng chuỗi" (F-P2-09). | F-P2-01 (S1, A, tái hiện live + local), F-P2-09 (S3) | Trên bản dựng và trên live sau khi đẩy: chọn Cổ = "Đau nhức" → Lưu, và chọn "Khó chịu" → đều thấy câu dừng + nút tới màn đau trước nút đi Khám phá; đường khách 3 chạm tới bài không đổi. | S (mã) | R3 (hướng dẫn sức khỏe) | Owner: duyệt chữ, quyết S0/S1 (OD-01), xếp loại sửa lỗi trong đóng băng (OD-11). Bản vẽ: có. Người duyệt có chuyên môn theo R3. | OD-01, OD-11; làm cùng PL-18 vì chung `CheckinFooter.tsx` |
| **PL-02** (G2) | Phát hành `privacy.html` 0.8 từ bản nháp sẵn có `docs/release/drafts/privacy-0.8-draft.md`: thêm mục Góp ý (văn bản tự do ≤ 1.000 ký tự, 12 tháng, băm IP, email khi bật, nhắc không ghi thông tin sức khỏe), bỏ "mức năng lượng", sửa câu `iframe_api` tải từ youtube.com; ghi chú Khám phá khớp hành vi (F-T2-17); `delete-account.html` liệt kê đủ dữ liệu bị xóa và rà câu "bản sao lưu của nhà cung cấp"; liên kết chéo tới `terms.html`; font tiêu đề trang tĩnh. | F-S3-04, F-S4-12, F-T2-05 (S1 ×3, một nhóm), F-T2-16, F-T2-17, F-T2-18, F-O1-17, F-S1-19 (S3) | Live `privacy.html` ghi "Phiên bản 0.8", có chữ "Góp ý", không còn "mức năng lượng", có link tới `terms.html`; `npm run check:legal` PASS. | S (soạn) + thời gian Owner ký | R0 (chữ, không đổi hành vi) | Owner ký chữ (chữ pháp lý). Bản vẽ: không đổi bố cục (xem mục 7 suy luận #3). Đẩy lên live cần lệnh Owner. | OD-04 |
| **PL-04** (G5) | Miền `motchutyoga.magicpendigital.com` chỉ nhận bản đã qua CI xanh. Owner chọn một cơ chế (OD-02): (A) bật branch protection cho `main` với check bắt buộc; (B) Vercel Ignored Build Step theo trạng thái CI; (C) trỏ miền truyền thông sang nhánh `production`, chỉ tua nhanh sau CI xanh (B1 mục 12.9; phải sửa quy tắc trong AGENTS.md); (D) chỉ quy ước "không đẩy trong chiến dịch" (yếu nhất). Kèm sửa dòng CI mâu thuẫn trong PLAN.md (PLAN.md:59 ↔ :66). | F-T1-10 (S2→S1\*), F-T2-10 (S1), F-O1-11 (S1) | Ba lần đẩy liền sau khi bật: `gh api …/deployments` không có bản triển khai lên miền công khai cho commit có CI đỏ (hoặc, với A, `gh api …/branches/main/protection` trả về check bắt buộc). | S (A, D) đến M (B, C) | R3 (cổng CI/phát hành) | Owner: chọn cơ chế và mức S1/S2 (OD-02); với C phải sửa AGENTS.md trong cùng thay đổi. Bản vẽ: không. | OD-02 |
| **PL-05** (G6) | (1) Owner xác nhận trên staging trạng thái duyệt, quyền, người quay, phụ đề của ít nhất 15 clip tối thiểu (PLAN #10d) và ghi vào `CONTENT_ELIGIBILITY`; (2) quyết 15 hay 38 clip cho 1.0; (3) gói dự phòng đóng sẵn trong mã chỉ chứa clip đã duyệt (không sửa JSON bài đã duyệt; sửa danh sách đóng gói); (4) quyết định phụ đề D2 từng clip. Trước khi kết luận về Khám phá live, đọc một lần manifest công khai thật (PL-35). | F-P4-staff-10, F-O1-14 (S1, một nhóm, "xác nhận một phần"), F-S2-14, F-P2-08, F-P4-staff-11 (S2) | `CONTENT_ELIGIBILITY` có ≥ 15 dòng đủ D1–D4 do Owner xác nhận; số clip trong gói dự phòng = số clip đã duyệt; Khám phá live (manifest thật) không hiện clip chưa duyệt. | L (Owner 4–5 giờ theo PLAN #10d + mã M) | R2 (danh mục nội dung/phát) | Owner: toàn bộ phần xác nhận và quyết định (OD-08). Bản vẽ: không (không đổi bố cục). | OD-08; PL-35 (đọc manifest thật) |
| **PL-06** (G9 + G15) | **Chỉ khi Owner giữ G9 ở S1 (OD-03).** Sửa có giới hạn, không đổi toàn bộ CSS: nâng các chữ an toàn/pháp lý/điều hướng P2 đo được (câu "Đây không phải đánh giá sức khỏe" 11 px, nhãn thanh dưới 11 px, ba trạng thái chung check-in 10 px, "Tạo tài khoản/Đăng nhập" 11 px, nhãn in hoa 10 px) lên sàn 12 px chữ phụ / 14 px nội dung; chữ phụ đạt ≥ 4,5:1; vùng chạm lối tài khoản ≥ 44 px (chuẩn dự án `DESIGN_SYSTEM.md:64`). | F-P2-02 (S1, tranh cãi), F-S1-22, F-S2-07, F-S2-09, F-P2-04, F-S1-10 (S2), F-S2-18, F-S1-13 (S3) | Đo lại bằng cách của P2/S2-a11y: các chữ trong danh sách ≥ 12 px; quét tương phản không còn cặp < 4,5:1 trong danh sách; các lối tài khoản ≥ 44 px cao; màn chào và Hôm nay không vỡ ở 320/360/390 px. | M | R1 | Owner: OD-03, OD-11. Bản vẽ: có (đổi thang chữ/màu chữ phụ). | OD-03 |

### 1B. Trước Bậc 2 (kêu gọi đăng ký tài khoản)

Màn đồng ý chỉ xuất hiện khi tạo tài khoản (F1 mục 1: chỉ xem được qua cổng DEV; T2-07 gắn với đăng ký), và rủi ro sao lưu chỉ chạm dữ liệu tài khoản. Vì vậy hai nhóm này được xếp trước Bậc 2. **Đây là suy luận về thứ tự (mục 7 #5); với cổng cơ học, G1 và G4 vẫn là điều kiện mở của K-web cho tới khi đóng hoặc Owner ghi chấp nhận rủi ro.**

| ID | Việc | Finding gốc | Kết quả mong muốn đo được | Công sức | Rủi ro | Owner / bản vẽ / cổng riêng | Phụ thuộc |
|---|---|---|---|---|---|---|---|
| **PL-03** (G1) | Màn đồng ý bắt buộc: hai liên kết "Điều khoản sử dụng" và "Chính sách quyền riêng tư" ngay trên nút đồng ý; hiển thị đúng số phiên bản công khai; đổi mã phiên bản bắt buộc (`terms/privacy-review-0.1`) khi 0.8 được duyệt để người dùng đồng ý lại một lần theo cơ chế sẵn có; ẩn thẻ AI khi `AI_CLIENT_ENABLED=false`; mục "Nhận tin về nội dung mới" chỉ hiện khi chính sách mô tả nó; bỏ chữ "năng lượng"; công tắc có nhãn trạng thái thống nhất, ≥ 44 px. | F-S3-03 (S1, B), F-T2-07 (S1), F-T2-08 (S2), F-S1-20 (S2) | Đăng ký bằng tài khoản thử trên staging (khi Owner cho phép): thấy hai liên kết mở đúng trang 0.8, số phiên bản khớp trang; không có thẻ AI; `tests/consent-policy.spec.ts` mở rộng PASS; test phủ định "đồng ý cũ/thu hồi bị hỏi lại". | M | R3 (đồng ý) | Owner: chọn chữ đồng ý A/B (còn mở theo PLAN.md:54, OD-05), phạm vi B12 (OD-15). Bản vẽ: có. Đổi mã phiên bản có thể cần migration theo T2 → skill `mcy-supabase-rollout`, áp chỉ khi Owner yêu cầu. | PL-02, OD-05, OD-15 |
| **PL-07** (G4) | Owner chọn (OD-06): (A) một bản kết xuất logic (lược đồ + `auth` + tệp Storage) và một lần diễn tập khôi phục sang project riêng, theo cách Free cho phép (O1, T2); (B) văn bản chấp nhận rủi ro của Owner; (C) không kêu gọi đăng ký cho tới khi có A hoặc B (S4). Kèm cách khôi phục khi project Free bị tạm dừng (F-O1-09). Không đổi quyết định hoãn Pro 19/12 (O1, T2 đều đề xuất trong khuôn quyết định này). | F-O1-08 (S1, decision-risk), F-S4-13 (S1), F-T2-11 (S1), F-O1-09 (S2; F1: nên là C) | A: biên nhận trong `docs/status/receipts/` (băm tệp kết xuất, số dòng mỗi bảng trước/sau khôi phục khớp). B: dòng quyết định có ngày trong PLAN.md mục 4. | L | R3 (bí mật, dữ liệu thật) | Owner: OD-06; mọi lần đọc live bằng khóa cần lệnh riêng; Owner tự nhập thông tin đăng nhập. Bản vẽ: không. | OD-06 |

### 1C. Trước khi mời tester mới vào bản Android mới (K-and-closed)

| ID | Việc | Finding gốc | Kết quả mong muốn đo được | Công sức | Rủi ro | Owner / bản vẽ / cổng riêng | Phụ thuộc |
|---|---|---|---|---|---|---|---|
| **PL-09** (G3) | Owner cập nhật Data safety trên Play Console theo bảng sẵn có (`docs/release/drafts/data-safety-matrix.md`, `PLAY_LISTING_PRODUCTION_1_0.vi.md` mục 1.3): góp ý trong app, nhật ký buổi tập, bài đã lưu, nhật ký đồng ý, YouTube nhúng; thêm "mã định danh thiết bị" khi mở đo lường (RC2). | F-T2-06 (S1, B), phần Data safety của F-S4-12 | Ảnh/biên bản Console do Owner gửi, đối chiếu từng dòng với bảng; T2 hoặc agent khác đối chiếu lại. | S (Owner 30 phút theo PLAN #8) | R3 (khai báo phát hành) | Owner (chỉ Owner vào được Console). Bản vẽ: không. | PL-02 (cùng kiểm kê); làm cùng ngày tải RC1 |
| **PL-10** (G7) | RC1 (`versionCode` 10 / 1.0.8) dựng từ commit đã CI xanh, `check:ios15` PASS tại commit đó (kế hoạch hoàn thiện B1 thêm kiểm tiền điều kiện vào `play-release.ps1`); Owner chạy script, nói "tải lên"; điền 33 ô `{{…}}` trong bộ lời mời; thêm ảnh cho 3 bước khó (F-S4-15); tuyển đủ ≥ 12 tester. | F-O1-07, F-S4-14 (S1), F-T1-16, F-S4-15 (S2) | Sổ phát hành có dòng 10; `node scripts/release-sync-status.mjs` khớp; Play Console: bản 1.0.8 trên Closed testing, số "đã tham gia" ≥ 12 (Owner đọc). | M (Owner 15 phút chạy script + tuyển) | R3 (phát hành) | Owner: chạy script, tải lên, tuyển (PLAN #1, #10a); thứ tự mời (OD-09). Bản vẽ: không. | PL-09, PL-04 (commit xanh), OD-09 |

### 1D. Trước Bậc 3 (quảng cáo trả tiền, Play Production)

| ID | Việc | Finding gốc | Kết quả mong muốn đo được | Công sức | Rủi ro | Owner / bản vẽ / cổng riêng | Phụ thuộc |
|---|---|---|---|---|---|---|---|
| **PL-08** (G10) | Owner chọn (OD-07): (A) hỏi người có chuyên môn các câu C1–C9 sẵn có (loại chủ thể, dữ liệu nhạy cảm, hồ sơ đánh giá tác động, chuyển xuyên biên giới), cộng câu F1 nêu: Điều 41 NĐ 356/2025 có áp cho Magicpen Digital không (mức C); cộng câu S5 về Luật Quảng cáo 75/2025 (người có ảnh hưởng, có cần xác nhận nội dung không); (B) văn bản chấp nhận rủi ro của Owner (đã đồng ý đề xuất ở Owner Day #2, PLAN #7). T2 đặt mốc "trước truyền thông có trả phí". | F-T2-09 (S1, decision-risk, "xác nhận một phần"), F-S5-06 (S2, C) | Một dòng có ngày trong PLAN.md: câu trả lời của người có chuyên môn hoặc văn bản chấp nhận rủi ro, và danh sách việc phát sinh (nếu có). | L | R0 (tài liệu) | Owner. Bản vẽ: không. | OD-07 |

**Điều kiện Bậc 3 khác (không phải S1, nhưng các agent gắn mốc):** PL-12 nếu quảng cáo trỏ vào link gốc (S4, S3); PL-29 trước quảng cáo nhắm iPhone (T1); PL-19 nâng cầu dao đo lường trước quảng cáo trả tiền (S4-10); quy tắc viết quảng cáo PL-34 (F-S5-03, chỉ là khuyến cáo); cùng toàn bộ tiêu chí M1 của kế hoạch chủ mục 2.

---

## 2. Làm song song với truyền thông có kiểm soát (S2 và việc đo lường/hỗ trợ)

Thứ tự đề xuất: (a) việc chạm an toàn/niềm tin của N2 hoặc chặn một bậc truyền thông; (b) việc rẻ, rủi ro thấp; (c) phần còn lại. "Bậc" = bậc truyền thông mà agent gốc khuyên nên xong trước (nếu có).

| ID | Việc | Finding gốc (mức) | Kết quả đo được | Công sức | Rủi ro | Owner / bản vẽ | Phụ thuộc / bậc |
|---|---|---|---|---|---|---|---|
| **PL-18** (G19) | Đổi nhãn "Tìm bài phù hợp" cho khớp điều app làm. Hai đề xuất: S3 "Xem bài học"; P2 "Xem các bài" / "Chọn bài tự do". | F-S3-10 (S2), F-P2-12 (S3) | Nhãn mới trên check-in; không còn lời hứa cá nhân hóa trái với dòng "không dựa trên check-in" ở Khám phá. | S | R1 | Owner chọn chữ; bản vẽ cùng PL-01 | làm cùng PL-01 |
| **PL-30** | Chữ an toàn cần người duyệt chuyên môn: dòng 115 luôn hiện ở màn dừng (hiện chỉ hiện ở nhánh tự làm hại đang đóng); câu "Lợi ích có thể có" chưa duyệt; nhãn "Chuyên gia đã thẩm định" nêu vai trò người duyệt; mục "Lợi ích và lưu ý" gập sẵn (quyết định AI13). | F-S3-15, F-S3-16, F-P2-05 (S2) | Chữ có chữ ký người duyệt chuyên môn và Owner; ảnh màn dừng mới. | M | R3 (sức khỏe) | Owner + người duyệt; bản vẽ: có; OD-14 | PLAN #21 (người duyệt A trước 27/12) |
| **PL-21** (G25) | Khám phá an toàn hơn cho N2: xếp bài nhẹ lên đầu ở "Lưng"/"Cổ và vai" hoặc nhãn biên tập "nhẹ / cần chú ý"; chia nhóm chip có nhãn (Vùng · Độ dài · Loại); kiểu nút vô hiệu nhạt hơn. | F-P2-06 (S2), F-S1-27 (S3) | Lọc "Lưng" không đặt "Bánh xe thấp", "Rắn hổ mang" ở đầu; chip có nhãn nhóm. | M | R1 | Owner (nhãn biên tập là chữ nội dung; có thể cần ngoại lệ OD-11); bản vẽ: có | OD-11 |
| **PL-11** (G11 + G12) | Chữ AI ngoài màn đồng ý: ẩn thẻ "Dùng check-in với trợ lý AI" ở Quyền riêng tư, hàng "Dùng thử sớm" mời thử "Trợ lý Chút", bài hướng dẫn về AI khi AI tắt (hoặc thay bằng một dòng chỉ đọc do Owner duyệt); chữ "bản rà soát, chưa phải văn bản pháp lý cuối cùng" viết mềm hoặc gỡ khi 0.8 được duyệt; tiêu đề "Tùy chỉnh trợ lý AI" ở cổng Owner. Nhãn "Gợi ý theo quy tắc · chưa dùng AI" ở Hôm nay là quyết định Owner (`PRODUCT_DECISIONS.md:10`): chỉ đưa ra OD-13, không tự sửa. | F-S3-01 (S1→S2\*), F-S3-02, F-P2-07, F-P3-11, F-S3-06, F-P1-02 (S2), F-P4-staff-03, F-S3-19 (S3) | Ở chế độ khách và đã đăng nhập, khi `AI_CLIENT_ENABLED=false`: không còn công tắc/hàng mời dùng AI; chữ pháp lý trong app khớp trang công khai. | S | R3 (bảng đồng ý) | Owner: chữ, OD-13, OD-15 (B12 có phủ phần này không); bản vẽ: có | PL-02 |
| **PL-17** (G18) | Hỗ trợ: hiện địa chỉ liên hệ công khai (đã có trên 3 trang pháp lý) ở màn Hỗ trợ và Bảo mật, hoặc đổi tên hàng thành "Hướng dẫn"; thay chữ "Owner" bằng "đội Một chút yoga" ở Góp ý; Owner đặt nhịp đọc góp ý hằng ngày và cách phân loại (lỗi, xin xóa, an toàn). | F-S3-05 (S1→S2\*), F-O1-13, F-S3-11 (S2) | Màn Hỗ trợ có kênh liên hệ; live không còn "cho Owner" ở màn người học; một dòng quy trình đọc góp ý trong PLAN. | S | R1 | Owner: xác nhận địa chỉ, chữ; bản vẽ: có (chữ đổi điều hướng) | nên xong trước Bậc 2 |
| **PL-23** (G27, phần chữ) | Sửa lời mời "Tạo tài khoản để giữ khi đổi điện thoại?" cho đúng: nhật ký check-in tạo khi chưa có tài khoản ở lại máy này. Phần gộp có đồng ý để sau M1 (PL-42). | F-P3-05 (S2) | Chữ lời mời và màn đăng ký không còn hứa điều app không làm. | S | R1 | Owner (có thể là chữ đã chốt); bản vẽ: có | trước Bậc 2 |
| **PL-26** | Owner đọc trong Dashboard giới hạn Auth/SMTP (mặc định tài liệu 30 thư/giờ, chưa xác nhận cấu hình thật) và gói Resend/Vercel; ghi vào kế hoạch; cân nhắc CAPTCHA của Supabase Auth (cần mã client, giữ iOS 15). | F-T2-13, F-O1-10, F-O1-19 (S2) | Con số giới hạn có ngày trong kế hoạch B1; nếu làm CAPTCHA: test đăng ký, `check:ios15` PASS. | M | R3 (xác thực) | Owner đọc Dashboard; CAPTCHA cần bản vẽ | trước Bậc 2 |
| **PL-25** | Bật MFA nhân sự theo `docs/release/STAFF_MFA_OWNER_STEPS.vi.md` (mã đã có, cờ tắt; bản vẽ đã được Owner duyệt 19/12 theo PLAN.md:54). | F-T2-15 (S2) | Đăng nhập staff đòi yếu tố 2; test phủ định theo vai PASS trên staging. | M | R3 | Owner yêu cầu áp migration/deploy | trước Bậc 2 (T2: "trước đợt truyền thông") |
| **PL-19** (G21) | Đo lường cho truyền thông: hoàn tất chuỗi đo ẩn danh đã có kế hoạch (B3–B7, RC2 B14; 4 board duyệt 18/12, chữ đồng ý còn NHÁP); dùng đường dẫn `/tap/<chủ đề>` riêng cho từng kênh và sổ ghi tay kênh/ngày thay vì UTM; nâng cầu dao (500 máy mới/ngày, 10.000 sự kiện/ngày) trước quảng cáo trả tiền. | F-S4-09, F-S5-07 (S2), F-S4-10 (S3) | Owner thấy số đếm tổng hợp (quay lại ngày 2 và 7, bắt đầu/xong bài) trên màn Đo lường sau khi áp; sổ ghi tay có từ bài đăng đầu tiên. | L | R3 | Owner: ký chữ đồng ý đo lường, yêu cầu áp/deploy; bản vẽ đã duyệt | Bậc 2 (S5-07: chỉ mở rộng khi đếm được ngày 2 và 7) |
| **PL-27** | Thẻ sự cố một trang (trang sập, email không đến, project Free bị tạm dừng, cách khôi phục); người nhận phụ cho email cảnh báo tạm dừng; đọc trang Usage của Supabase/Vercel trước và trong chiến dịch. | F-O1-12, F-O1-09 (S2), F-T2-19 (S3, C) | Tệp thẻ sự cố trong `docs/`; một dòng "đã đọc Usage ngày …" mỗi tuần chiến dịch. | S | R0 | Owner | trước Bậc 1 (rẻ) |
| **PL-28** | Một bảng việc Owner với ước lượng thống nhất (#4: 30 so với 45 so với ~53 phút); sửa các dòng mâu thuẫn trong PLAN.md và tài liệu phát hành (ngày, commit, 856 so với 911, RUNBOOK nói chuyển Pro). Chủ sở hữu hạ tầng thứ hai: sau M1. | F-O1-15, F-O1-16 (S2) | `npm run check:plan` PASS; không còn cặp dòng mâu thuẫn O1 liệt kê. | S | R0 | Owner xác nhận ước lượng | — |
| **PL-12** (G13) | Link gốc: thêm `og:`/`twitter:`/canonical, mô tả theo vòng lõi (Owner duyệt chữ), apple-touch-icon PNG, `robots.txt`; xuất lại 4 ảnh OG từ SVG dấu gốc. | F-S1-26, F-S3-18, F-S4-07, F-S1-25 (S2), F-T1-14, F-O1-18 (S3) | `curl` trang gốc live có ≥ 4 thẻ `og:`; `/robots.txt` 200; ảnh OG khớp dấu Khoảng mở. | S | R1 (`index.html` không thuộc runtime bảo vệ nhưng chứa đoạn khởi động: `check:ios15` bắt buộc) | Owner: chữ; bản vẽ: có (ảnh xem trước) | chỉ cần trước bậc nào dùng link gốc; Bậc 1 dùng `/tap/*` (đã có OG) |
| **PL-13** (G14) | Lời hứa màn chào (chữ đã chốt): Owner chọn giữa hai phương án (OD-10, mục 4c). Kèm: nói độ dài thật ("mỗi bài khoảng một phút") ở mô tả Play và, nếu Owner muốn, ở màn chào; tin mời bạn có "miễn phí" (Owner xem). | F-P1-01 (S1→S2\*), F-S3-07, F-S4-11, F-S3-08 (S2), F-S3-20, F-P1-07 (S3) | Theo phương án Owner chọn: hoặc nội dung truyền thông/ảnh xem trước nêu "video ngắn, miễn phí, không cần tài khoản", hoặc màn chào có thêm một dòng phụ đã ký. | S | R1 (chữ trên màn) / R0 (chỉ nội dung truyền thông) | Owner ký; bản vẽ nếu đổi màn | OD-10 |
| **PL-14** (G16) | Màn phát chuỗi: "Đang mở video…" sau ~3 s; khi hết giờ, phân biệt "mất mạng" với "không tải được video từ YouTube" theo tín hiệu trình phát, không chỉ `navigator.onLine`; nút "Thử lại" / "Mở trên YouTube". | F-S1-16 (S2), F-P1-05 (phần video, S2), F-T1-13 (S3) | Playwright chặn host YouTube: sau ≤ 3 s có chữ trạng thái; sau hết giờ có chữ đúng nguyên nhân và nút; khi ngoại tuyến vẫn báo mất mạng. | M | R2 (phát video) | Owner: chữ trạng thái lỗi; bản vẽ: có | — |
| **PL-15** | Thông báo lỗi không đổ cho iOS: bộ hẹn giờ 10 s ở `index.html` chỉ báo "không tương thích" khi script thật sự không chạy, còn mạng chậm thì báo "đang tải"; `RouteBoundary` thử lại import lười 1–2 lần (phá cache), tải trước chunk Khám phá/Hành trình sau khi Hôm nay hiện; chữ lỗi trung tính. | F-T1-08 (S2), F-T1-07 (S3) | Đo lại kịch bản T1: 250 kbps không còn hiện chữ "cập nhật iOS"; mất mạng giữa phiên rồi có mạng lại thì tab mở được không cần tải lại. | M | R2 (khởi động, iOS 15) | Owner: chữ; bản vẽ: có (trạng thái lỗi) | — |
| **PL-20** (G23) | Màn chào: chữ lợi ích không đè mặt/vai người mẫu ở ≤ 375 px (lớp mờ hoặc dời tâm ảnh); màn chào cuộn được khi chữ lớn; ảnh 768w/AVIF và bỏ ưu tiên cao trên màn hẹp (T1 đo CTA 3,28 → 2,52 s với 512w); căn dấu Khoảng mở hoặc dùng lock-up có sẵn. | F-P1-03, F-S1-11, F-P2-03, F-T1-05 (S2), F-S1-18 (S3) | Ảnh 320/360/375/390/412 px không có chữ đè mặt; cỡ chữ ×1,3 không mất dòng; đo lại thời điểm CTA hiện theo cách T1. | M | R1 | Owner: duyệt chất lượng ảnh, bản vẽ | — |
| **PL-16** (G17) | Ẩn số thứ tự kho khỏi tên bài hiển thị (giữ trong dữ liệu); tên mô tả khác nhau và "Cần: vòng" do Owner đặt ở nội dung kênh; không sửa JSON bài đã duyệt. | F-S3-13 (S2), F-P1-05 (phần tên), F-S1-15 (S3) | Màn chuỗi "Bài 1 trên 4" không đi kèm "06 · …"; không còn cặp tên gần trùng. | S | R1 | Owner: tên bài; bản vẽ: nhẹ | OD-08 |
| **PL-22** (G26) | Cổng staff: thay mọi `href="/staff.html"` (404 trên live) bằng địa chỉ chuẩn `/?workspace=teacher|owner`; chữ "MÔI TRƯỜNG STAGING · KHÔNG PHẢI PRODUCTION" và "Chưa có upload media hoặc publish" khớp hiện trạng sau quyết định B1; không mời đại trà giảng viên trước khi chuyển backend. | F-P4-staff-01, F-P4-staff-04 (S2) | Không còn liên kết 404; chữ huy hiệu khớp PLAN mục 4. | S | R1 | Owner: chữ staff; bản vẽ: nhẹ | B1 |
| **PL-24** | `vercel.json`: chống nhúng khung cho trang staff, `Referrer-Policy`, `X-Content-Type-Options`, CSP report-only trước (cho phép YouTube, `i.ytimg.com`, Supabase); `Cache-Control: public, max-age=31536000, immutable` cho `/assets/*`, giữ `index.html` max-age=0; sửa chủ đề `mailto`. | F-T2-12 (S2), F-T1-09, F-S4-17 (S3) | `curl -sI` live có các header; YouTube và đăng nhập vẫn chạy; không có lỗi CSP chặn (report-only). | M | R2 | Không cần Owner quyết; đẩy cần lệnh Owner | — |
| **PL-29** | Kiểm thiết bị: checklist `mcy-ios-compat` trên iPhone iOS 15.0–15.3 thật hoặc thiết bị đám mây (và 15.8 có ảnh `?debug=viewport`); Owner thử phóng to trên iPhone (`maximum-scale=1`, liên quan INC-005); đặt `android.minWebViewVersion` trong `capacitor.config.ts` cho RC. | F-T1-11 (S2), F-T1-12, F-S2-19 (S3) | Bảng PASS/FAIL/CHƯA CHẠY có ảnh; RC có WebView tối thiểu khai báo. | M | R3 (cổng iOS 15, phát hành) | Owner (thiết bị) | Bậc 3 (trước quảng cáo nhắm iPhone) |
| **PL-31** | Nhãn nhỏ "Hình minh họa do AI tạo" ở màn chào, Hôm nay, hình cơ thể (hồ sơ Play đã khai ảnh AI); ghi nguồn gốc/giấy phép ảnh vào `brand/`. | F-S3-17 (S2), F-S1-23 (S3, phần ghi nguồn) | Nhãn hiện ở 3 màn; tệp nguồn gốc ảnh trong `brand/`. | S | R1 | Owner; bản vẽ: có | — |
| **PL-32** | Tinh chỉnh: tên tab "Cá nhân" hay "Hồ sơ" dùng một tên; điểm chạm bản đồ cơ thể chồng nhau và nút "Chỉ ghi lại" trông như bị tắt; gộp hai nút "Bỏ qua"; chữ hành chính ở Cá nhân; chính tả "xóa/họa", "ở Cá nhân", "Như cũ"; nhãn ngày bị cắt và nút "Thử lần quay lại tiếp theo"; thứ bậc nút ở Hôm nay (màn Owner duyệt 18/12, cần mở lại bản vẽ). | F-S1-21, F-S3-12, F-S1-12 (S2), F-S1-09, F-S1-28, F-S3-14, F-P2-10, F-P3-09, F-P3-10 (S3) | Danh sách từng điểm có ảnh trước/sau. | M | R1 | Owner (một số chữ đã chốt); bản vẽ: có | ưu tiên thấp |
| **PL-33** | Trợ năng ngoài runtime bảo vệ: chữ trắng trên ảnh sáng ở thẻ Hôm nay (~3:1); viền ô nhập ≥ 3:1; tên truy cập nút "Học ngay trong ứng dụng" chứa chữ nhìn thấy; tablist đăng nhập theo mẫu APG hoặc nhóm nút; bỏ `aria-label` trên span. | F-S2-08, F-S2-11, F-S2-12 (S2), F-S2-16, F-S2-17 (S3) | axe không còn `label-content-name-mismatch`, `aria-prohibited-attr`; đo tương phản đạt. | S | R1 | Bản vẽ cho phần màu (S2-08, S2-11) | — |
| **PL-34** | Nội dung truyền thông trung thực (không đổi app): dùng số đo thật ("mỗi bài 17–64 giây, trung vị 35 giây; một chuỗi vài phút"); định vị "bộ làm quen 7 ngày / một chút mỗi ngày", không hứa kho lớn; viết quảng cáo theo tình huống ("2 phút nghỉ giữa giờ"), không theo tình trạng sức khỏe của người xem, lọc bằng danh sách từ cấm sẵn có; nói ai dạy khi có đồng ý; Owner quyết có công khai Shorts, có cam kết "bài đã miễn phí vẫn miễn phí". | F-S5-01\*, F-S5-02\*, F-S5-05, F-S5-09, F-S4-08 (S2), F-S5-08 (S3), F-S5-03 (bị loại khỏi cổng, giữ làm khuyến cáo theo F1) | Mỗi bài đăng qua danh sách từ cấm; số liệu trong bài khớp `inventory.json`. | S | R0 | Owner (OD-12) | từ Bậc 0 |
| **PL-35** | Lấp khoảng trống bằng chứng (F1 mục 6): đọc manifest nội dung công khai thật (cần mở host `*.supabase.co` chỉ đọc hoặc ảnh Owner gửi); xem trọn một bài trên điện thoại thật 4G; mở link trong trình duyệt nhúng Zalo/Facebook/Messenger; chạy Playwright `webkit`; ảnh thu nhỏ `i.ytimg.com`; quay 10 s chuyển cảnh; đăng ký/đồng ý/đồng bộ/xóa tài khoản đầu cuối bằng tài khoản thử (thao tác ghi live mới cần một thao tác được rà soát và Owner duyệt trần); một buổi quan sát GV1 + 2 giảng viên dùng luồng soạn bài; kiểm "bài đọc ngắn" trong mô tả Play bằng manifest thật. | F-P3-13, F-S3-09 (bị loại), F-S1-14 (bị loại), F-P4-staff-12 (S2), F-S1-29 (S3) | Mỗi phép thử có dòng PASS/FAIL/CHƯA CHẠY và biên nhận trong `docs/status/receipts/`. | M | R0 (đọc) / ghi live: R3 | Owner cho phép từng phép thử live | phần danh mục thật trước Bậc 1 (phụ thuộc của PL-05) |
| **PL-36** | Kế hoạch chuyển Edge sang khóa Supabase mới; kiểm ngày gỡ khóa cũ (AGENTS.md: cuối 2026). T2: nâng S1 nếu ngày gỡ rơi trước M1. | F-T2-14 (S2) | Kế hoạch có ngày; nếu ngày gỡ trước M1 thì báo Owner ngay. | M | R3 (bí mật) | Owner đọc Dashboard | — |
| **PL-37** | Hiệu năng: tách màn tài khoản, Chút, đồng ý, chương trình và chuỗi i18n của tính năng đang tắt thành route lười (chạm `src/Prototype.tsx`, một người viết); bỏ 2,6 MB WAV nháp khỏi gói người học. | F-T1-06 (S2), F-T1-15 (S3) | Chunk chính nhỏ hơn số đo T1 (242,6 KB gzip) và không có màn hỏng; Lighthouse đo lại theo cách T1. | M | R1 | Không | ưu tiên thấp (T1, S4 cùng ghi tải lần đầu là điểm mạnh) |

---

## 3. Sau M1 (không vi phạm đóng băng)

| ID | Việc | Finding gốc | Vì sao để sau | Rủi ro | Bản vẽ |
|---|---|---|---|---|---|
| PL-38 (G20) | Nhắc tập Android, nhịp tuần (M2); trong lúc chờ, truyền thông không hứa nhắc; hỏi H5 ở Closed testing. | F-P3-06, F-S5-04, F-S4-16 (phần nhắc) | Owner đã xếp vào M2 (PLAN.md:15), `RC1_SCOPE` ghi ngoài RC1; P3, S5 cùng khuyên giữ quyết định. | R3 (thông báo, Data safety) | có |
| PL-39 | Link sâu 7 ngày/khóa/giảng viên, PWA + thêm vào màn hình chính, App Links (`assetlinks` 404), nhánh màn kết thúc cho người được mời. Giai đoạn đầu: nội dung truyền thông nhắc lưu địa chỉ vào màn hình chính. | F-S4-08, F-S4-16 | Tính năng mới; S4 tự đặt sau M1. | R2 | có |
| PL-40 (G24) | Khung web trên máy tính (độ rộng cột thống nhất, thanh tab theo cột) và chế độ ngang. | F-P1-06, F-S1-17, F-S2-21 | P1 khuyên sau M1; S1 không nêu thời điểm (xem mục 4c, C5). | R1 | có |
| PL-41 | Workspace giảng viên: dòng "học viên đã thấy / chưa thấy vì…", huy hiệu "✓ Hồ sơ đã được MCY kiểm tra" nói rõ kiểm gì, "thường được xem trong N ngày", người duyệt thứ hai. | F-P4-staff-06, F-P4-staff-07, F-P4-staff-08 | Đóng băng cho workspace chỉ nhận gỡ nghẽn/sửa lỗi; P4 tự xếp sau M1. | R2 | có |
| PL-42 (G27) | Gộp nhật ký khách vào tài khoản có đồng ý; xuất tệp; dòng "chỉ giữ 60 bản gần nhất"; nút tiếp tục; lời mời chương trình 7 ngày cho người mới. | F-P3-05 (phần gộp), F-P3-07, F-P3-08, F-P3-12 | Tính năng mới, chạm đồng ý (R3). | R3 | có |
| PL-43 | Lọc thời lượng dài hơn. | F-P1-04 | Chỉ có nghĩa khi có bài dài (GV1, M2). | R1 | có |
| PL-44 | Trả focus về nút mở sau khi đóng BottomSheet; tôn trọng giảm chuyển động trong FlowStack. | F-S2-10, F-S2-15 | Runtime bảo vệ; chỉ sớm hơn nếu thiết bị thật chứng minh và Owner yêu cầu. | R3 (runtime) | không |
| PL-45 | Chuyển cỡ chữ sang đơn vị tương đối, theo cỡ chữ hệ thống. | F-P2-02, F-S2-09 | ~780 khai báo px; PL-06 xử lý phần cấp thiết trước. | R1 | có |
| PL-46 | Chế độ ngoại tuyến (service worker) hoặc Skew Protection của Vercel. | F-T1-08 (phần L) | Tính năng mới; gói Vercel chưa xác nhận. | R2 | không |
| PL-47 | Ảnh mẫu đa dạng độ tuổi/dáng người. | F-S1-23 | Cần chụp/cấp phép ảnh mới. | R1 | có |
| PL-48 | Tên truy cập và `lang` đúng cho đoạn tiếng Anh. | F-S2-13 | Production chỉ tiếng Việt; chỉ cần khi Owner mở tiếng Anh. | R1 | không |

---

## 4. Không khuyến nghị, câu Owner quyết, và ý kiến trái chiều

### 4a. Không khuyến nghị

| ID | Ý tưởng | Finding gốc | Lý do loại | Thay bằng |
|---|---|---|---|---|
| RJ-01 | Sửa thẳng ba dòng màn chào "đã chốt" | F-P1-01, F-S3-07 | Chữ đã chốt chỉ đổi khi Owner ký (AGENTS.md hard gate 3). | PL-13 / OD-10 |
| RJ-02 | Ẩn chip "VI / EN*" ở production | F-S1-24 | F1 không tái hiện trên live; chip chỉ có khi `import.meta.env.DEV`; không có việc để làm. | — |
| RJ-03 | Bỏ "bài đọc ngắn" khỏi mô tả Play dựa trên quan sát live | F-S3-09 | F1: không đủ bằng chứng (manifest bài đọc bị proxy chặn). | Kiểm bằng manifest thật trong PL-35 rồi mới quyết |
| RJ-04 | Làm nhắc tập trước M1 | F-P3-06, F-S5-04, F-S4-16 | Trái đóng băng và quyết định M2 của Owner; chính ba agent khuyên giữ. | PL-38 |
| RJ-05 | Xếp bài theo check-in trước M1 để giữ nhãn "Tìm bài phù hợp" | F-P2-12, F-S3-10 | Hành vi mới trong đóng băng; màn đích đã tự ghi "không dựa trên check-in". | PL-18 (đổi nhãn) |
| RJ-06 | Thêm UTM/thuộc tính nguồn vào hợp đồng đo lường | F-S4-10 | S4 tự khuyên không làm; hợp đồng 7 sự kiện Owner đã duyệt 18/12; thêm thuộc tính là mở rộng dữ liệu thu. | Đường dẫn riêng theo kênh + sổ ghi tay (PL-19) |
| RJ-07 | Hạ target build về `chrome80` | F-T1-12 (phương án 2) | `vite.config.ts` là runtime bảo vệ. | `minWebViewVersion` trong `capacitor.config.ts` (PL-29) |
| RJ-08 | Sửa BottomSheet/FlowStack trước M1 khi chưa có bằng chứng thiết bị | F-S2-10, F-S2-15 | Quy tắc runtime bảo vệ (Owner 18/12: chỉ khi thiết bị thật chứng minh cần). | PL-44 |
| RJ-09 | Chuyển toàn bộ ~780 khai báo px sang rem trước M1 | F-P2-02, F-S2-09 | Rủi ro hồi quy bố cục trên mọi màn và iOS 15 cao hơn lợi ích trong khoảng đóng băng; P2 tự thấy phóng to trình duyệt 150 % vẫn đọc được. | PL-06 (sửa có giới hạn), PL-45 |
| RJ-10 | Gộp nhật ký khách vào tài khoản hoặc nút xuất dữ liệu trước M1 | F-P3-05, F-P3-08 | Tính năng mới, chạm đồng ý (R3); P3 tự xếp sau M1. | PL-23 (sửa chữ), PL-42 |

### 4b. Câu Owner quyết (PL1 không phân xử; trình bày phương án và đánh đổi)

| # | Câu hỏi | Phương án và đánh đổi | Ảnh hưởng tới kế hoạch |
|---|---|---|---|
| OD-01 | F-P2-01 (check-in đau không có lời dừng): giữ S1 hay nâng S0? (F1 C10 để Owner) | **Giữ S1** (F1 áp định nghĩa: có đường vòng "Tôi đang đau" ở Hôm nay, câu "dừng bất cứ lúc nào"; chưa bằng chứng hại): truyền thông có điều kiện, PL-01 là điều kiện Bậc 1. **Nâng S0** (P2: "Owner có thể nâng lên S0"; có yếu tố "rủi ro an toàn sức khỏe", bằng chứng A): mọi kênh CHƯA SẴN SÀNG tới khi PL-01 có mặt; với Android cần bản dựng có sửa, nên có thể kéo theo việc tạm dừng tuyển tester nếu bản 1.0.7 cũng có đường này (chưa kiểm, mục 7 #1). | Đổi trạng thái kênh; đổi thứ tự PL-01 ↔ PL-10 |
| OD-02 | G5 (cổng CI): S1 hay S2; dùng cơ chế nào? | Mức: T1 "S2", T2/O1 "S1"; F1 đề xuất S1 vì lịch sử trắng màn iOS 15 (INC-001), nhưng cũng ghi chưa có bằng chứng bản hỏng tới người dùng. Cơ chế: **A** branch protection (nhanh, cài trong GitHub; chặn gộp chứ không chặn Vercel dựng bản Preview từ nhánh khác); **B** Ignored Build Step (chặn đúng chỗ triển khai; thêm mã vào đường phát hành, R3); **C** miền theo nhánh `production` (tách hẳn bản thử với bản người dùng; phải đổi quy tắc AGENTS.md, thêm một bước tua nhánh mỗi lần phát hành); **D** chỉ quy ước không đẩy (không tốn công, không có cơ chế chặn). | PL-04 |
| OD-03 | G9 (chữ nhỏ cho N2): S1 hay S2? | **S1** (P2, bằng chứng A cho N2): PL-06 thành điều kiện Bậc 1, tốn M và một bản vẽ. **S2** (S1-ui, S2-a11y): PL-06 chạy song song. F1: chưa phân xử được, cần thử với người dùng N2 hoặc cỡ chữ hệ điều hành thật. | PL-06 |
| OD-04 | `privacy.html` 0.8: đăng ngay (có Góp ý, chưa có đo lường) hay gộp một lần với RC2 (có đo lường)? | **Đăng ngay:** đóng G2 sớm, Bậc 1 mở sớm hơn; khi đo lường mở cần bản 0.9 và người có tài khoản đồng ý lại thêm một lần (đồng ý theo phiên bản, AGENTS.md). **Gộp với RC2:** một lần đồng ý lại; G2 mở lâu hơn, Góp ý đang thu dữ liệu chưa được khai trong lúc chờ. | PL-02, PL-03 |
| OD-05 | Chữ đồng ý: phương án A hay B (PLAN.md:54 ghi chưa trả lời) | Theo tài liệu sẵn có của Owner; PL1 không có dữ liệu để so. | PL-03 |
| OD-06 | Sao lưu trước kêu gọi đăng ký | **A** kết xuất + diễn tập (đóng G4 thật; cần Owner cho đọc live và nhập thông tin đăng nhập; công sức L). **B** văn bản chấp nhận rủi ro (nhanh; mất dữ liệu tài khoản vẫn có thể xảy ra, không có đường khôi phục). **C** không kêu gọi đăng ký (không tốn công; giới hạn Bậc 2). Lưu ý: kế hoạch B1 mục 11 tự ghi "không có bản sao dùng được thì không xóa, không mở công khai" (theo O1); chọn B hoặc C cần Owner xác nhận cách đọc quy tắc này. | PL-07 |
| OD-07 | Pháp lý dữ liệu cá nhân và quảng cáo | **A** hỏi người có chuyên môn (tốn thời gian/chi phí; trả lời được câu ân hạn Điều 41 NĐ 356 mà F1 nêu). **B** văn bản chấp nhận rủi ro (Owner đã đồng ý ở Owner Day #2; kế hoạch chủ P2-5 ghi Owner quyết 3/12 chưa cần luật sư). | PL-08 |
| OD-08 | Nội dung 1.0 | 15 clip tối thiểu (9 phút 4 giây theo O1; nhanh duyệt hơn, kho mỏng hơn, rủi ro F-S5-01) hay 38 clip (22,8 phút; nhiều việc duyệt hơn); gói dự phòng đóng sẵn; quyết định phụ đề từng clip; tên bài. | PL-05, PL-16 |
| OD-09 | Thứ tự mời tester | **Mời ngay** (PLAN #1, kế hoạch chủ 13.3: đường găng 14 ngày, mỗi ngày chậm là lùi ra mắt): tester dùng 1.0.7 cũ hơn `main` 911 commit, phản hồi về bản cũ. **RC1 trước rồi mời** (S4: "Thứ tự RC1 → điền ô → mời"): phản hồi đúng bản, đồng hồ có thể chạy muộn hơn. Việc đồng hồ 14 ngày có tính theo bản nào hay không: chưa kiểm (mục 7 #6). Phụ: đưa PL-01 vào RC1 (chậm RC1) hay RC2. | PL-10, PL-01 |
| OD-10 | Lời hứa màn chào | Xem 4c, C3. | PL-13 |
| OD-11 | Xếp loại trong đóng băng | PL-01, PL-06, PL-14, PL-15, PL-20, PL-21 sửa màn có sẵn, không thêm màn mới; PL1 đề xuất coi là "sửa lỗi", nhưng định nghĩa ngoại lệ là của Owner. | nhiều mục |
| OD-12 | Định vị thị trường | Công khai một số Shorts làm phễu (F-S5-02; trái hiện trạng "không công khai", `PRODUCT_DECISIONS.md:6`); cam kết "bài đã miễn phí vẫn miễn phí" (F-S5-09); nêu tên người dạy khi có đồng ý (F-S5-05). | PL-34 |
| OD-13 | Nhãn "Gợi ý theo quy tắc · chưa dùng AI" ở Hôm nay | Giữ (quyết định `PRODUCT_DECISIONS.md:10`) hay bỏ "· chưa dùng AI" (P1: khó hiểu với người mới; S3: hàm ý AI sắp tới). | PL-11 |
| OD-14 | Mục "Lợi ích và lưu ý" gập sẵn (quyết định AI13) | Đổi tên "Lưu ý an toàn và lợi ích" hoặc mở sẵn lần đầu ở khóa có tư thế ngả sau (P2), hay giữ. | PL-30 |
| OD-15 | Phạm vi miễn đóng băng B12 | B12 (Owner 19/12) có phủ việc ẩn thẻ AI ở màn đồng ý, Quyền riêng tư và hàng "Dùng thử sớm" không (T2 cho rằng có; cần Owner xác nhận). | PL-03, PL-11 |

### 4c. Ý kiến trái chiều giữa các agent (ghi cả hai, không chọn hộ)

| # | Chủ đề | Quan điểm A | Quan điểm B | Cách kế hoạch xử lý |
|---|---|---|---|---|
| C1 | Mức cổng CI (G5) | T1: "Commit có CI đỏ vẫn lên domain công khai" — S2; T1 `K-web: go` | T2: "Miền truyền thông theo main không có cổng CI" — S1; O1 cùng S1 | OD-02; PL-04 ở 1A, chuyển sang song song nếu Owner chọn S2 |
| C2 | Mức chữ nhỏ (G9) | P2: "Chữ quan trọng 9-12 px, không có đường chỉnh cỡ chữ trong app" — S1 | S2-a11y (F-S2-07/09), S1-ui (F-S1-22): cùng quan sát — S2 | OD-03; PL-06 có điều kiện |
| C3 | Lời hứa màn chào (G14) | P1: "Thêm một dòng giá trị cụ thể (video ngắn, miễn phí, không cần tài khoản)"; S3 đề xuất ba dòng mới (Owner ký) | S4: "Để lời hứa cụ thể ở nội dung truyền thông và ảnh xem trước; nếu Owner muốn sửa, thêm một dòng phụ, không đổi ba dòng" (màn chào bị bỏ qua khi vào bằng link chủ đề) | OD-10; PL-13 làm theo phương án Owner chọn |
| C4 | Thứ tự mời tester | PLAN #1 / kế hoạch chủ 13.3: tuyển ngay vì đường găng | S4-14: "Thứ tự RC1 -> điền ô -> mời" | OD-09 |
| C5 | Khung web máy tính | P1-06: "Xem lại bố cục desktop sau M1" | S1-17: sửa độ rộng cột, thanh tab (không nêu thời điểm, S2) | PL-40 để sau M1 theo P1 vì đóng băng và S1 không đặt mốc; Owner có thể kéo lên |
| C6 | Vùng chạm màn chào | P2/S1-ui: dưới 44 px (chuẩn dự án) | S2-a11y: đạt WCAG 2.5.8 (24 px) | F1 đã phân xử: cả hai đúng, khác ngưỡng; kế hoạch dùng chuẩn dự án 44 px (PL-06) |

---

## 5. Kịch bản truyền thông theo bậc

Bậc được dựng từ khuyến nghị của S4 (giai đoạn đầu nhỏ, kênh thủ công, link `/tap/*`), S5 (giữ nhỏ tới khi đếm được ngày 2 và 7), T2/S4 (sao lưu và giới hạn trước kêu gọi đăng ký), O1 (đường găng Closed testing). Đây là cấu trúc PL1 dựng, không có trong CHARTER (mục 7 #9). Mỗi bậc chỉ mở khi mọi điều kiện bậc đó PASS hoặc Owner ghi văn bản chấp nhận rủi ro cho đúng điều kiện đó.

| Bậc | Làm gì | Điều kiện mở (mục kế hoạch) | Dừng lại khi |
|---|---|---|---|
| **0 — Ngay bây giờ, không cần sửa mã** | Tuyển tester Closed testing (theo OD-09); soạn sẵn nội dung truyền thông theo PL-34; lập sổ ghi tay kênh/ngày; Owner đọc Dashboard (PL-26 phần đọc), lập thẻ sự cố (PL-27), gộp bảng việc Owner (PL-28). Người tham gia biết đây là bản thử. | Không có điều kiện mã. Owner quyết OD-09. | — |
| **1 — Chia sẻ web có kiểm soát, khách trước** | Owner chia sẻ link `/tap/<chủ đề>` (có xem trước, vào bài 1 chạm: F-S4-01) trên kênh của mình; không kêu gọi tạo tài khoản; không quảng cáo trả tiền. | PL-01 (G8), PL-02 (G2), PL-04 (G5, hoặc Owner xếp S2), PL-05 (G6: Owner xác nhận + danh mục thật qua PL-35), PL-06 (G9, nếu Owner giữ S1), PL-27. Với G1, G4, G10 (vẫn mở): Owner ghi rằng chấp nhận ở dạng giảm rủi ro (không kêu gọi đăng ký, không quảng cáo); nếu không chấp nhận, PL-03/PL-07/PL-08 chuyển lên điều kiện bậc này. | Có góp ý báo đau/chấn thương, báo lộ dữ liệu, hoặc báo trắng màn; một commit CI đỏ lên miền công khai; project bị tạm dừng. |
| **K-and-closed (song song với Bậc 1)** | Mời tester vào bản RC1. | PL-09 (G3), PL-10 (G7); PL-01 nếu Owner chọn đưa vào RC1 (OD-09). | Như Bậc 1; thêm: bản RC lỗi chặn trên máy thật của Owner Day #1. |
| **2 — Kêu gọi đăng ký, mời rộng hữu cơ** | Nội dung có lời mời tạo tài khoản; mời qua nhóm/cộng đồng; vẫn chưa trả tiền quảng cáo. | Bậc 1 + PL-03 (G1), PL-07 (G4), PL-26 (giới hạn Auth/SMTP; T2 và O1 khuyên trước kêu gọi đăng ký), PL-25 (MFA staff), PL-19 (đo lường chạy để đếm quay lại ngày 2 và 7, S5-07), PL-17 và PL-23 (hỗ trợ, lời mời đúng). Nhịp mời theo giới hạn thư đọc được ở PL-26. | Thêm: lỗi 429 gửi thư; số thư/giờ chạm giới hạn; góp ý chạm trần 200/ngày. |
| **3 — Quảng cáo trả tiền, Play Production (M1)** | Quảng cáo theo tình huống; phát hành Play theo bậc nếu Console cho phép. | Bậc 2 + PL-08 (G10), toàn bộ tiêu chí M1 (kế hoạch chủ mục 2: 12 tester × 14 ngày, B1, Vercel Production, Data safety, đo lường thật), PL-29 (trước quảng cáo nhắm iPhone), PL-12 (nếu quảng cáo trỏ link gốc), nâng cầu dao đo lường (PL-19), quy tắc viết quảng cáo (PL-34). | Theo dõi 7 ngày của kế hoạch chủ P2-6. |

**Chỉ số theo dõi — chỉ những gì đo được thật hôm nay:**

| Chỉ số | Nguồn | Đo được hôm nay? |
|---|---|---|
| Số tester "đã tham gia" | Play Console (Owner đọc) | Có (PLAN #1) |
| Số góp ý và nội dung | Workspace Owner (Edge `mcy-feedback` v1 đang chạy, T2-05) | Có, Owner đọc tay |
| Số lượt mở link rủ bạn do app tạo | Truy vấn tay trên project (F-S4-09) | Có, nhưng cần Owner cho phép đọc live mỗi lần |
| Số tài khoản mới | Supabase Dashboard (Owner) | Có thể (PL1 chưa kiểm màn này) |
| Trạng thái CI của từng lần đẩy | `gh run list --branch main` | Có |
| Mức dùng Supabase/Vercel | Trang Usage (Owner, T2-19) | Có thể; giới hạn gói chưa tìm thấy nguồn (T2-19, O1-19) |
| Sổ ghi tay kênh/ngày đăng | Owner | Có (cách làm, bắt đầu từ Bậc 0) |
| Phản hồi định tính H1–H6 | Phỏng vấn/khảo sát tester (S5) | Có |
| Số request theo đường dẫn `/tap/*` | Vercel | CHƯA XÁC NHẬN (gói và Web Analytics chưa kiểm, S4) |
| Lỗi gửi thư, 429 | Supabase/Resend | CHƯA XÁC NHẬN (O1-10, O1-19) |
| Play vitals cho Closed testing | Play Console | CHƯA XÁC NHẬN (O1, mức C) |
| Quay lại ngày 2/7, bắt đầu/xong bài, xong ngày chương trình | Đo lường ẩn danh | **Không** — đóng bằng `MEASURE_OFFER_OPEN=false`; chỉ có sau RC2 và khi Owner yêu cầu áp |

Không đặt ngưỡng phần trăm nào vì không có số nền đo được của chính MCY (CHARTER mục 2.4); số ngành S5 nêu (D1 ≈ 20–27 %) chỉ là mức C.

---

## 6. Cách kiểm chứng sau sửa

Trạng thái hiện tại của **mọi** dòng dưới đây: **CHƯA CHẠY** (chưa có thay đổi nào). Kết quả ghi PASS/FAIL/CHƯA CHẠY kèm lệnh, môi trường, commit.

**Chung cho mọi thay đổi client (R1 trở lên):** `npm run check:quick` sau mỗi lần sửa; trước giao: `npm test`, `npm run check:runtime`, `npm run build`, `npm run check:bundle-secrets`, `npm run test:sites`, `npm run check:ios15`, Playwright chọn theo vùng chạm (`MCY_PLAYWRIGHT_CHANNEL=msedge`, `--timeout=90000` trên Windows); sau khi Owner cho đẩy: `gh run list --branch main` tới 2 run xanh liên tiếp. iPhone/iOS 15 thật, TalkBack: CHƯA CHẠY cho tới khi Owner thử.

**Hành vi phải giữ (kiểm hồi quy, từ các điểm mạnh đã xác nhận):** khách tới bài trong 3 chạm và link chủ đề 1 chạm (F-P1-08, F-S1-02, F-S4-01, F-S4-02, F-T1-04); đường "Tôi đang đau hoặc khó chịu" và `role=alert` (F-P1-09, F-P2-13, F-S1-03, F-S2-06, F-S3-23); luồng khách không gửi dữ liệu cá nhân, không cookie (F-T2-01); Hành trình trung thực, không phần trăm (F-S3-22, F-P3-01, F-P3-04); focus và ngữ nghĩa (F-S2-01–03); cổng iOS 15 xanh (F-T1-01); cổng phát hành đóng khi lỗi (F-O1-01); trang pháp lý sạch axe (F-S2-05).

| Nhóm | Bước kiểm riêng |
|---|---|
| PL-01, PL-18 | Mở rộng `tests/checkin-overall-status.spec.ts` (hoặc spec mới): "Khó chịu" và vùng "Đau nhức" → thấy câu dừng + liên kết tới màn đau; nhãn nút mới. Người duyệt chuyên môn và Owner xác nhận chữ (R3). Sau khi đẩy: Playwright chỉ đọc trên live lặp lại kịch bản F1 (`live-pain-neck-to-finder`). |
| PL-02 | `npm run check:legal`; trên live: `privacy.html` có "Phiên bản 0.8", ≥ 1 lần "Góp ý", 0 lần "mức năng lượng", có link `terms.html`; `delete-account.html` có đủ loại dữ liệu theo T2-18. |
| PL-03 | Mở rộng `tests/consent-policy.spec.ts`: liên kết, số phiên bản, không thẻ AI khi `AI_CLIENT_ENABLED=false`; test phủ định đồng ý cũ/thu hồi. Nếu có migration: rehearsal PGlite (sau khi A3 dựng lại môi trường), skill `mcy-supabase-rollout`, đọc lại quyền hiệu lực; áp staging chỉ khi Owner yêu cầu. |
| PL-04 | A: `gh api repos/<owner>/<repo>/branches/main/protection` có check bắt buộc. B/C: ba lần đẩy liền, đối chiếu `gh api …/deployments` với `gh run list` (không có triển khai lên miền công khai cho commit đỏ). PLAN.md không còn dòng CI mâu thuẫn (`npm run check:plan`). |
| PL-05, PL-16 | `CONTENT_ELIGIBILITY` cập nhật có ngày và nguồn Owner; `npm run check:practice-catalog`, `npm run check:video-catalog`; đếm clip trong gói dự phòng = số clip đã duyệt; đọc manifest công khai thật (PL-35). |
| PL-06, PL-20, PL-33 | `npm run test:input-font-size`; chạy lại cách đo của P2 (`measure-font-sizes`) và S2-a11y (quét tương phản, axe) trên các màn trong danh sách; ảnh 320/360/375/390/412 px và cỡ chữ ×1,3/×1,5; đo lại thời điểm CTA theo cách T1 (Slow 4G, CPU ×4). Android cỡ chữ lớn nhất trên máy thật: CHƯA CHẠY tới Owner Day. |
| PL-07 | Biên nhận khôi phục (băm tệp, số dòng trước/sau) hoặc dòng chấp nhận rủi ro có ngày trong PLAN.md mục 4. |
| PL-08 | Dòng trả lời/chấp nhận có ngày trong PLAN.md; bảng câu C1–C9 có cột trả lời. |
| PL-09 | Owner gửi ảnh Console; một agent đối chiếu từng dòng với `data-safety-matrix.md`. |
| PL-10 | Sổ phát hành dòng 10; `node scripts/release-sync-status.mjs`; `check:ios15` và CI xanh trên đúng SHA; Owner đọc số tester. |
| PL-11, PL-17, PL-23 | Playwright chế độ khách và tài khoản giả lập: không còn công tắc/hàng AI, không còn "cho Owner", màn Hỗ trợ có kênh liên hệ; đối chiếu chữ với `privacy.html` 0.8. |
| PL-12 | `curl -s <miền>/` đếm thẻ `og:` ≥ 4; `curl -sI <miền>/robots.txt` 200; xem trước thật trên Zalo/Facebook: CHƯA CHẠY tới khi Owner thử. |
| PL-14, PL-15 | Playwright chặn host YouTube và giả lập ngoại tuyến/mạng 250 kbps: chữ trạng thái đúng, không nhắc iOS khi không phải iOS; `check:ios15` (đoạn khởi động trong `index.html`). |
| PL-19, PL-25, PL-26, PL-36 | Theo kế hoạch hoàn thiện B3–B7, B10–B11: test handler, rehearsal, rà soát độc lập R3, test phủ định theo vai (`npm run test:owner-actors` và các bộ ACL liên quan) trên staging khi Owner yêu cầu. |
| PL-24 | `curl -sI` các header; Playwright runtime; YouTube vẫn phát trên máy thật (CHƯA CHẠY). |
| PL-29 | Checklist `mcy-ios-compat` có ảnh trên thiết bị; RC có `minWebViewVersion`. |
| PL-34 | Mỗi bài đăng qua danh sách từ cấm (`PLAY_LISTING_PRODUCTION_1_0.vi.md` §2.3); số liệu khớp `inventory.json`. |
| PL-35 | Mỗi phép thử một dòng PASS/FAIL/CHƯA CHẠY + biên nhận trong `docs/status/receipts/`. |
| Mục R0 khác (PL-27, PL-28) | `npm run check:plan`, `npm run check:quick`, đọc lại liên kết. |

---

## 7. Chỗ PL1 suy luận vượt bằng chứng hoặc chọn khác F1

**Chọn khác F1 (mức nghiêm trọng giữ nguyên trong mọi trường hợp):**
1. **Tách F-T1-07 khỏi G16.** F1 xếp F-T1-07 (chữ "không mở được trên trình duyệt này… cập nhật iOS" khi mạng rất chậm) vào nhóm khung video G16. PL1 ghép nó với F-T1-08 thành PL-15 vì cả hai là chữ lỗi khởi động/tải route đổ cho iOS, nằm ở `index.html` và `src/compat/RouteBoundary.tsx`, khác hẳn mã màn phát (`ChutSequenceScreen.tsx`). Việc đếm cổng không đổi (G16 là S2, F-T1-07 là S3).
2. **Gộp G9 và G15 vào một việc (PL-06).** F1 tách hai nhóm; PL1 gộp vì cùng chạm thang chữ/vùng chạm trên cùng các màn (màn chào, lối tài khoản). Mức cho cổng vẫn tách: G9 là S1 tranh cãi, G15 là S2.
3. **Xếp thời điểm cho G1, G4, G10.** F1 tính ba nhóm này cho mọi kênh. PL1 đặt việc xử lý trước Bậc 2 (G1, G4) và trước Bậc 3 (G10) theo khuyến nghị thời điểm của chính agent gốc (S4-13, T2-11: "trước khi kêu gọi đăng ký"; T2-09: "trước truyền thông có trả phí"). Đây là thứ tự làm, không phải hạ mức: theo cổng cơ học, kênh vẫn là "có điều kiện" khi các nhóm này còn mở, và Bậc 1 chỉ mở với G1/G4/G10 nếu Owner ghi chấp nhận ở dạng giảm rủi ro.

**Suy luận vượt bằng chứng:**
1. Bản Android 1.0.7 có cùng đường check-in đau như web `main` hay không: **chưa kiểm** (không agent nào mở bản 1.0.7). Ảnh hưởng tới OD-01 (nếu nâng S0).
2. Công sức S/M/L lấy từ agent gốc; khi gộp nhiều finding, PL1 lấy mức lớn nhất hoặc tự ước (PL-05 "L" gộp 4–5 giờ của Owner với phần mã; PL-06 "M"). Không có số giờ nào ngoài các số PLAN.md đã ghi.
3. PL-02 xếp **R0, không cần bản vẽ** vì không đổi bố cục; skill `mcy-design-gate` có nhắc "public pages" và "copy that changes meaning", nên Owner có thể đòi bản vẽ. Mức R3 cho PL-09 (khai báo Play) và PL-04 (cổng CI) là PL1 đọc review matrix ("CI gate", "release").
4. Các mức R0–R3 khác do PL1 gán theo review matrix; agent vòng 1 không chấm mức này.
5. "Màn đồng ý chỉ xuất hiện sau khi tạo tài khoản" dựa trên F1 (màn chỉ xem được qua cổng DEV) và T2-07; luồng đăng ký thật CHƯA CHẠY (F-P3-13). Bậc 1 "khách trước" dựa vào điều này.
6. Việc đồng hồ 14 ngày của Play tính theo người đã tham gia bất kể phiên bản bản dựng: **chưa kiểm** (mức C); ảnh hưởng OD-09.
7. "Số tài khoản mới đọc được trong Dashboard" và "trang Usage có số liệu" là hiểu biết chung về Supabase/Vercel (C), PL1 không mở các màn này.
8. Hệ quả "người có tài khoản phải đồng ý lại hai lần" ở OD-04 suy từ quy tắc đồng ý theo phiên bản trong AGENTS.md; chưa đọc mã để xác nhận đổi phiên bản privacy nào kích hoạt hỏi lại.
9. Cấu trúc Bậc 0–3 là PL1 dựng từ khuyến nghị của S4, S5, T2, O1; CHARTER không định nghĩa bậc.
10. Việc coi PL-01, PL-06, PL-14, PL-15, PL-20, PL-21 là "sửa lỗi" trong đóng băng là đề xuất; định nghĩa thuộc Owner (OD-11).
11. PL-01 "dùng lại chữ màn dừng đã duyệt" dựa trên P2 và S3-15 (chữ màn dừng Owner duyệt 6/12, mức B); chưa đối chiếu chữ cụ thể.
12. Cơ chế B (Ignored Build Step) và Skew Protection phụ thuộc gói Vercel chưa xác nhận (T1, O1).

```json
{
  "agent": "PL1-improvement-plan",
  "model": "opus",
  "evidence_scope": "Chỉ đọc: CHARTER, sổ tay chung, giao việc PL1, 12 báo cáo vòng 1 (209 finding: 58 strength, 151 không phải strength; khối JSON và mục khuyến nghị), F1 (vòng 2), AGENTS.md, PLAN.md, kế hoạch chủ 17/12, kế hoạch hoàn thiện M1 19/12, review-matrix, mcy-design-gate; kiểm tên lệnh trong package.json và tệp trong tests/, docs/release/drafts/. Kiểm bằng script: 151/151 finding không phải strength truy được tới ít nhất một mục. Không chạy trình duyệt, không gọi mạng, không tái hiện finding.",
  "gate_input": {"source": "F1-fairness-audit mục 4-5", "S0_open": 0, "S1_groups": ["G1","G2","G3","G4","G5","G6","G7","G8","G9","G10"], "contested_level": ["G5","G9"], "android_only": ["G3","G7"], "excluded_from_gate": ["F-S1-24","F-S5-03","F-S3-09","F-S1-14"], "main_flow_median": 3.0, "main_flow_caveat": "bước xem trọn bài chưa ai chạy; điểm đo trên web main, không trên Android 1.0.7"},
  "mechanical_channel_check": {"K-web": {"S1_groups": ["G1","G2","G4","G5","G6","G8","G9","G10"], "result": "conditional"}, "K-and-closed": {"S1_groups": ["G1","G2","G3","G4","G6","G7","G8","G9","G10"], "result": "conditional"}, "K-and-prod": {"S1_groups": ["G1","G2","G3","G4","G6","G8","G9","G10"], "result": "conditional theo công thức; chưa thể mở trước M1 về thực tế"}, "note": "Nếu Owner nâng F-P2-01 lên S0 (OD-01) thì K-web, K-and-closed, K-and-prod thành not_ready tới khi PL-01 có mặt"},
  "items": [
    {"id": "PL-01", "title": "Câu dừng cố định + lối tới màn đau khi check-in ghi Đau nhức/Khó chịu", "from_findings": ["F-P2-01", "F-P2-09"], "phase": "before", "effort": "S", "risk_tier": "R3", "needs_owner": true, "needs_design_gate": true, "depends_on": ["OD-01", "OD-11"], "audit_group": "G8", "comms_tier_condition": "Bậc 1"},
    {"id": "PL-02", "title": "privacy.html 0.8 và trang công khai khớp hành vi thật", "from_findings": ["F-S3-04", "F-S4-12", "F-T2-05", "F-T2-16", "F-T2-17", "F-T2-18", "F-O1-17", "F-S1-19"], "phase": "before", "effort": "S", "risk_tier": "R0", "needs_owner": true, "needs_design_gate": false, "depends_on": ["OD-04"], "audit_group": "G2", "comms_tier_condition": "Bậc 1"},
    {"id": "PL-03", "title": "Màn đồng ý: liên kết văn bản, đúng phiên bản, ẩn thẻ AI, marketing khớp chính sách", "from_findings": ["F-S3-03", "F-T2-07", "F-T2-08", "F-S1-20"], "phase": "before", "effort": "M", "risk_tier": "R3", "needs_owner": true, "needs_design_gate": true, "depends_on": ["PL-02", "OD-05", "OD-15"], "audit_group": "G1", "comms_tier_condition": "Bậc 2"},
    {"id": "PL-04", "title": "Miền công khai chỉ nhận bản CI xanh; sửa dòng CI mâu thuẫn", "from_findings": ["F-T1-10", "F-T2-10", "F-O1-11"], "phase": "before", "effort": "S", "risk_tier": "R3", "needs_owner": true, "needs_design_gate": false, "depends_on": ["OD-02"], "audit_group": "G5", "comms_tier_condition": "Bậc 1"},
    {"id": "PL-05", "title": "Nội dung 1.0 đủ điều kiện; gói dự phòng chỉ chứa clip đã duyệt", "from_findings": ["F-P4-staff-10", "F-O1-14", "F-S2-14", "F-P2-08", "F-P4-staff-11"], "phase": "before", "effort": "L", "risk_tier": "R2", "needs_owner": true, "needs_design_gate": false, "depends_on": ["OD-08", "PL-35"], "audit_group": "G6", "comms_tier_condition": "Bậc 1"},
    {"id": "PL-06", "title": "Sàn cỡ chữ, tương phản, vùng chạm cho chữ an toàn/pháp lý/điều hướng", "from_findings": ["F-P2-02", "F-S1-22", "F-S2-07", "F-S2-09", "F-P2-04", "F-S1-10", "F-S2-18", "F-S1-13"], "phase": "before", "effort": "M", "risk_tier": "R1", "needs_owner": true, "needs_design_gate": true, "depends_on": ["OD-03", "OD-11"], "audit_group": "G9+G15", "comms_tier_condition": "Bậc 1 nếu Owner giữ G9 ở S1; nếu S2 thì song song"},
    {"id": "PL-07", "title": "Sao lưu + diễn tập khôi phục, hoặc văn bản chấp nhận rủi ro, trước kêu gọi đăng ký", "from_findings": ["F-O1-08", "F-S4-13", "F-T2-11", "F-O1-09"], "phase": "before", "effort": "L", "risk_tier": "R3", "needs_owner": true, "needs_design_gate": false, "depends_on": ["OD-06"], "audit_group": "G4", "comms_tier_condition": "Bậc 2"},
    {"id": "PL-08", "title": "Xác nhận pháp lý dữ liệu cá nhân và Luật Quảng cáo, hoặc chấp nhận rủi ro", "from_findings": ["F-T2-09", "F-S5-06"], "phase": "before", "effort": "L", "risk_tier": "R0", "needs_owner": true, "needs_design_gate": false, "depends_on": ["OD-07"], "audit_group": "G10", "comms_tier_condition": "Bậc 3"},
    {"id": "PL-09", "title": "Cập nhật Data safety trên Play Console", "from_findings": ["F-T2-06", "F-S4-12"], "phase": "before", "effort": "S", "risk_tier": "R3", "needs_owner": true, "needs_design_gate": false, "depends_on": ["PL-02"], "audit_group": "G3", "comms_tier_condition": "K-and-closed (trước khi tải RC1)"},
    {"id": "PL-10", "title": "RC1 lên Closed testing từ commit CI xanh; bộ lời mời; đủ 12 tester", "from_findings": ["F-O1-07", "F-S4-14", "F-T1-16", "F-S4-15"], "phase": "before", "effort": "M", "risk_tier": "R3", "needs_owner": true, "needs_design_gate": false, "depends_on": ["PL-09", "PL-04", "OD-09"], "audit_group": "G7", "comms_tier_condition": "K-and-closed"},
    {"id": "PL-11", "title": "Chữ AI và 'bản rà soát' ngoài màn đồng ý; Dùng thử sớm; tiêu đề AI cổng Owner", "from_findings": ["F-S3-01", "F-S3-02", "F-P2-07", "F-P3-11", "F-S3-06", "F-P4-staff-03", "F-P1-02", "F-S3-19"], "phase": "parallel", "effort": "S", "risk_tier": "R3", "needs_owner": true, "needs_design_gate": true, "depends_on": ["PL-02", "OD-13", "OD-15"], "audit_group": "G11+G12"},
    {"id": "PL-12", "title": "Xem trước link gốc: og/twitter/canonical, robots, apple-touch-icon, ảnh OG từ dấu gốc", "from_findings": ["F-S1-26", "F-S3-18", "F-S4-07", "F-T1-14", "F-O1-18", "F-S1-25"], "phase": "parallel", "effort": "S", "risk_tier": "R1", "needs_owner": true, "needs_design_gate": true, "depends_on": [], "audit_group": "G13", "comms_tier_condition": "Bậc 3 nếu quảng cáo trỏ link gốc"},
    {"id": "PL-13", "title": "Lời hứa màn chào (chữ đã chốt), độ dài bài, 'miễn phí' trong tin mời", "from_findings": ["F-P1-01", "F-S3-07", "F-S4-11", "F-S3-20", "F-S3-08", "F-P1-07"], "phase": "parallel", "effort": "S", "risk_tier": "R1", "needs_owner": true, "needs_design_gate": true, "depends_on": ["OD-10"], "audit_group": "G14"},
    {"id": "PL-14", "title": "Trạng thái tải/hỏng video và nút Thử lại/Mở trên YouTube", "from_findings": ["F-S1-16", "F-T1-13", "F-P1-05"], "phase": "parallel", "effort": "M", "risk_tier": "R2", "needs_owner": true, "needs_design_gate": true, "depends_on": [], "audit_group": "G16"},
    {"id": "PL-15", "title": "Chữ lỗi khởi động/mất mạng không đổ cho iOS; import lười có thử lại", "from_findings": ["F-T1-07", "F-T1-08"], "phase": "parallel", "effort": "M", "risk_tier": "R2", "needs_owner": true, "needs_design_gate": true, "depends_on": [], "audit_group": "tách khỏi G16 (PL1 chọn khác F1)"},
    {"id": "PL-16", "title": "Ẩn số thứ tự kho khỏi tên bài; tên mô tả do Owner đặt", "from_findings": ["F-S1-15", "F-S3-13", "F-P1-05"], "phase": "parallel", "effort": "S", "risk_tier": "R1", "needs_owner": true, "needs_design_gate": true, "depends_on": ["OD-08"], "audit_group": "G17"},
    {"id": "PL-17", "title": "Kênh liên hệ/hỗ trợ; bỏ chữ 'Owner' với người học; nhịp đọc góp ý", "from_findings": ["F-S3-05", "F-O1-13", "F-S3-11"], "phase": "parallel", "effort": "S", "risk_tier": "R1", "needs_owner": true, "needs_design_gate": true, "depends_on": [], "audit_group": "G18", "comms_tier_condition": "Bậc 2"},
    {"id": "PL-18", "title": "Đổi nhãn 'Tìm bài phù hợp'", "from_findings": ["F-P2-12", "F-S3-10"], "phase": "parallel", "effort": "S", "risk_tier": "R1", "needs_owner": true, "needs_design_gate": true, "depends_on": ["PL-01"], "audit_group": "G19"},
    {"id": "PL-19", "title": "Đo lường cho truyền thông: chuỗi đo ẩn danh RC2, đường dẫn theo kênh, sổ ghi tay, cầu dao", "from_findings": ["F-S4-09", "F-S4-10", "F-S5-07"], "phase": "parallel", "effort": "L", "risk_tier": "R3", "needs_owner": true, "needs_design_gate": false, "depends_on": ["completion-plan B3-B7, B14", "Owner yêu cầu áp migration/deploy"], "audit_group": "G21", "comms_tier_condition": "Bậc 2"},
    {"id": "PL-20", "title": "Màn chào ở màn hẹp, chữ lớn, mạng chậm; lock-up dấu", "from_findings": ["F-P1-03", "F-S1-11", "F-P2-03", "F-T1-05", "F-S1-18"], "phase": "parallel", "effort": "M", "risk_tier": "R1", "needs_owner": true, "needs_design_gate": true, "depends_on": [], "audit_group": "G23"},
    {"id": "PL-21", "title": "Khám phá an toàn hơn cho N2: bài nhẹ lên đầu hoặc nhãn biên tập; nhóm chip có nhãn", "from_findings": ["F-P2-06", "F-S1-27"], "phase": "parallel", "effort": "M", "risk_tier": "R1", "needs_owner": true, "needs_design_gate": true, "depends_on": ["OD-11"], "audit_group": "G25"},
    {"id": "PL-22", "title": "Cổng staff: địa chỉ chuẩn thay staff.html 404; chữ STAGING khớp hiện trạng", "from_findings": ["F-P4-staff-01", "F-P4-staff-04"], "phase": "parallel", "effort": "S", "risk_tier": "R1", "needs_owner": true, "needs_design_gate": true, "depends_on": ["B1 cutover"], "audit_group": "G26"},
    {"id": "PL-23", "title": "Sửa lời mời 'giữ khi đổi điện thoại' cho đúng", "from_findings": ["F-P3-05"], "phase": "parallel", "effort": "S", "risk_tier": "R1", "needs_owner": true, "needs_design_gate": true, "depends_on": [], "audit_group": "G27", "comms_tier_condition": "Bậc 2"},
    {"id": "PL-24", "title": "Header bảo mật và Cache-Control immutable cho /assets", "from_findings": ["F-T2-12", "F-T1-09", "F-S4-17"], "phase": "parallel", "effort": "M", "risk_tier": "R2", "needs_owner": false, "needs_design_gate": false, "depends_on": []},
    {"id": "PL-25", "title": "Bật MFA nhân sự", "from_findings": ["F-T2-15"], "phase": "parallel", "effort": "M", "risk_tier": "R3", "needs_owner": true, "needs_design_gate": false, "depends_on": ["Owner yêu cầu áp migration/deploy"], "comms_tier_condition": "Bậc 2"},
    {"id": "PL-26", "title": "Giới hạn Auth/SMTP/Resend; cân nhắc CAPTCHA", "from_findings": ["F-T2-13", "F-O1-10", "F-O1-19"], "phase": "parallel", "effort": "M", "risk_tier": "R3", "needs_owner": true, "needs_design_gate": true, "depends_on": [], "comms_tier_condition": "Bậc 2"},
    {"id": "PL-27", "title": "Thẻ sự cố, cảnh báo tạm dừng Free, đọc Usage", "from_findings": ["F-O1-12", "F-O1-09", "F-T2-19"], "phase": "parallel", "effort": "S", "risk_tier": "R0", "needs_owner": true, "needs_design_gate": false, "depends_on": [], "comms_tier_condition": "Bậc 1"},
    {"id": "PL-28", "title": "Một bảng việc Owner; sửa mâu thuẫn tài liệu vận hành", "from_findings": ["F-O1-15", "F-O1-16"], "phase": "parallel", "effort": "S", "risk_tier": "R0", "needs_owner": true, "needs_design_gate": false, "depends_on": []},
    {"id": "PL-29", "title": "Kiểm iPhone iOS 15.0-15.3, phóng to trên iPhone, minWebViewVersion Android", "from_findings": ["F-T1-11", "F-T1-12", "F-S2-19"], "phase": "parallel", "effort": "M", "risk_tier": "R3", "needs_owner": true, "needs_design_gate": false, "depends_on": ["PL-10"], "comms_tier_condition": "Bậc 3 (trước quảng cáo nhắm iPhone)"},
    {"id": "PL-30", "title": "Chữ an toàn cần người duyệt chuyên môn: 115, 'Lợi ích có thể có', nhãn thẩm định, mục gập", "from_findings": ["F-S3-15", "F-S3-16", "F-P2-05"], "phase": "parallel", "effort": "M", "risk_tier": "R3", "needs_owner": true, "needs_design_gate": true, "depends_on": ["PLAN #21 người duyệt A", "OD-14"]},
    {"id": "PL-31", "title": "Nhãn 'Hình minh họa do AI tạo'; ghi nguồn gốc ảnh", "from_findings": ["F-S3-17", "F-S1-23"], "phase": "parallel", "effort": "S", "risk_tier": "R1", "needs_owner": true, "needs_design_gate": true, "depends_on": []},
    {"id": "PL-32", "title": "Tinh chỉnh nhỏ: tên tab, điểm chạm bản đồ cơ thể, Bỏ qua, chữ hành chính, chính tả, thứ bậc Hôm nay", "from_findings": ["F-S1-09", "F-S1-21", "F-S1-28", "F-S3-12", "F-S3-14", "F-P2-10", "F-P3-09", "F-P3-10", "F-S1-12"], "phase": "parallel", "effort": "M", "risk_tier": "R1", "needs_owner": true, "needs_design_gate": true, "depends_on": []},
    {"id": "PL-33", "title": "Trợ năng ngoài runtime bảo vệ", "from_findings": ["F-S2-08", "F-S2-11", "F-S2-12", "F-S2-16", "F-S2-17"], "phase": "parallel", "effort": "S", "risk_tier": "R1", "needs_owner": false, "needs_design_gate": true, "depends_on": []},
    {"id": "PL-34", "title": "Nội dung truyền thông trung thực và quy tắc viết quảng cáo (không đổi app)", "from_findings": ["F-S5-01", "F-S5-02", "F-S5-05", "F-S5-08", "F-S5-09", "F-S5-03", "F-S4-08"], "phase": "parallel", "effort": "S", "risk_tier": "R0", "needs_owner": true, "needs_design_gate": false, "depends_on": ["OD-12"], "comms_tier_condition": "Bậc 0 trở đi"},
    {"id": "PL-35", "title": "Lấp khoảng trống bằng chứng (danh mục thật, xem trọn bài, trình duyệt nhúng, WebKit, đăng ký đầu cuối, buổi quan sát giảng viên)", "from_findings": ["F-P3-13", "F-S1-14", "F-S1-29", "F-S3-09", "F-P4-staff-12"], "phase": "parallel", "effort": "M", "risk_tier": "R0", "needs_owner": true, "needs_design_gate": false, "depends_on": ["Owner cho phép từng phép thử live"], "comms_tier_condition": "Bậc 1 (phần danh mục thật)"},
    {"id": "PL-36", "title": "Kế hoạch chuyển Edge sang khóa Supabase mới", "from_findings": ["F-T2-14"], "phase": "parallel", "effort": "M", "risk_tier": "R3", "needs_owner": true, "needs_design_gate": false, "depends_on": []},
    {"id": "PL-37", "title": "Tách chunk chính; bỏ WAV nháp khỏi gói người học", "from_findings": ["F-T1-06", "F-T1-15"], "phase": "parallel", "effort": "M", "risk_tier": "R1", "needs_owner": false, "needs_design_gate": false, "depends_on": []},
    {"id": "PL-38", "title": "Nhắc tập và giữ chân (M2)", "from_findings": ["F-P3-06", "F-S5-04", "F-S4-16"], "phase": "after", "effort": "L", "risk_tier": "R3", "needs_owner": true, "needs_design_gate": true, "depends_on": ["M1"], "audit_group": "G20"},
    {"id": "PL-39", "title": "Link sâu, PWA, App Links, nhánh người được mời", "from_findings": ["F-S4-08", "F-S4-16"], "phase": "after", "effort": "M", "risk_tier": "R2", "needs_owner": true, "needs_design_gate": true, "depends_on": ["M1"]},
    {"id": "PL-40", "title": "Khung web máy tính và chế độ ngang", "from_findings": ["F-P1-06", "F-S1-17", "F-S2-21"], "phase": "after", "effort": "M", "risk_tier": "R1", "needs_owner": true, "needs_design_gate": true, "depends_on": ["M1"], "audit_group": "G24"},
    {"id": "PL-41", "title": "Workspace giảng viên: trạng thái hiển thị, huy hiệu kiểm tra, người duyệt thứ hai", "from_findings": ["F-P4-staff-06", "F-P4-staff-07", "F-P4-staff-08"], "phase": "after", "effort": "M", "risk_tier": "R2", "needs_owner": true, "needs_design_gate": true, "depends_on": ["M1"]},
    {"id": "PL-42", "title": "Dữ liệu khách: gộp có đồng ý, xuất tệp, giới hạn 60 bản, tiếp tục bài", "from_findings": ["F-P3-05", "F-P3-07", "F-P3-08", "F-P3-12"], "phase": "after", "effort": "M", "risk_tier": "R3", "needs_owner": true, "needs_design_gate": true, "depends_on": ["M1"], "audit_group": "G27"},
    {"id": "PL-43", "title": "Lọc thời lượng dài hơn", "from_findings": ["F-P1-04"], "phase": "after", "effort": "S", "risk_tier": "R1", "needs_owner": true, "needs_design_gate": true, "depends_on": ["bài dài GV1 (M2)"], "audit_group": "G25"},
    {"id": "PL-44", "title": "Trợ năng trong runtime bảo vệ (focus sau BottomSheet, giảm chuyển động)", "from_findings": ["F-S2-10", "F-S2-15"], "phase": "after", "effort": "S", "risk_tier": "R3", "needs_owner": true, "needs_design_gate": false, "depends_on": ["Owner yêu cầu đổi runtime + bằng chứng thiết bị"]},
    {"id": "PL-45", "title": "Cỡ chữ theo đơn vị tương đối", "from_findings": ["F-P2-02", "F-S2-09"], "phase": "after", "effort": "L", "risk_tier": "R1", "needs_owner": true, "needs_design_gate": true, "depends_on": ["PL-06"], "audit_group": "G9"},
    {"id": "PL-46", "title": "Ngoại tuyến (service worker) hoặc Skew Protection", "from_findings": ["F-T1-08"], "phase": "after", "effort": "L", "risk_tier": "R2", "needs_owner": true, "needs_design_gate": false, "depends_on": ["xác nhận gói Vercel"]},
    {"id": "PL-47", "title": "Ảnh mẫu đa dạng", "from_findings": ["F-S1-23"], "phase": "after", "effort": "M", "risk_tier": "R1", "needs_owner": true, "needs_design_gate": true, "depends_on": ["M1"]},
    {"id": "PL-48", "title": "Tên truy cập và lang cho bản tiếng Anh", "from_findings": ["F-S2-13"], "phase": "after", "effort": "S", "risk_tier": "R1", "needs_owner": false, "needs_design_gate": false, "depends_on": ["Owner mở tiếng Anh"]},
    {"id": "RJ-01", "title": "Sửa thẳng ba dòng màn chào đã chốt không có chữ ký Owner", "from_findings": ["F-P1-01", "F-S3-07"], "phase": "rejected", "effort": "S", "risk_tier": "R1", "needs_owner": true, "needs_design_gate": true, "depends_on": []},
    {"id": "RJ-02", "title": "Ẩn chip VI / EN* ở production", "from_findings": ["F-S1-24"], "phase": "rejected", "effort": "S", "risk_tier": "R1", "needs_owner": false, "needs_design_gate": false, "depends_on": []},
    {"id": "RJ-03", "title": "Bỏ 'bài đọc ngắn' khỏi mô tả Play dựa trên quan sát live", "from_findings": ["F-S3-09"], "phase": "rejected", "effort": "S", "risk_tier": "R0", "needs_owner": true, "needs_design_gate": false, "depends_on": []},
    {"id": "RJ-04", "title": "Nhắc tập trước M1", "from_findings": ["F-P3-06", "F-S5-04", "F-S4-16"], "phase": "rejected", "effort": "L", "risk_tier": "R3", "needs_owner": true, "needs_design_gate": true, "depends_on": []},
    {"id": "RJ-05", "title": "Xếp bài theo check-in trước M1", "from_findings": ["F-P2-12", "F-S3-10"], "phase": "rejected", "effort": "M", "risk_tier": "R2", "needs_owner": true, "needs_design_gate": true, "depends_on": []},
    {"id": "RJ-06", "title": "Thêm UTM/thuộc tính nguồn vào hợp đồng đo lường", "from_findings": ["F-S4-10"], "phase": "rejected", "effort": "M", "risk_tier": "R3", "needs_owner": true, "needs_design_gate": false, "depends_on": []},
    {"id": "RJ-07", "title": "Hạ target build về chrome80 trong vite.config.ts", "from_findings": ["F-T1-12"], "phase": "rejected", "effort": "S", "risk_tier": "R3", "needs_owner": true, "needs_design_gate": false, "depends_on": []},
    {"id": "RJ-08", "title": "Sửa BottomSheet/FlowStack trước M1 khi chưa có bằng chứng thiết bị", "from_findings": ["F-S2-10", "F-S2-15"], "phase": "rejected", "effort": "S", "risk_tier": "R3", "needs_owner": true, "needs_design_gate": false, "depends_on": []},
    {"id": "RJ-09", "title": "Chuyển toàn bộ px sang rem trước M1", "from_findings": ["F-P2-02", "F-S2-09"], "phase": "rejected", "effort": "L", "risk_tier": "R1", "needs_owner": true, "needs_design_gate": true, "depends_on": []},
    {"id": "RJ-10", "title": "Gộp nhật ký khách vào tài khoản hoặc xuất dữ liệu trước M1", "from_findings": ["F-P3-05", "F-P3-08"], "phase": "rejected", "effort": "M", "risk_tier": "R3", "needs_owner": true, "needs_design_gate": true, "depends_on": []}
  ],
  "owner_decisions": [
    {"id": "OD-01", "question": "F-P2-01 giữ S1 hay nâng S0", "items": ["PL-01", "PL-10"]},
    {"id": "OD-02", "question": "G5 S1 hay S2; cơ chế A/B/C/D", "items": ["PL-04"]},
    {"id": "OD-03", "question": "G9 S1 hay S2", "items": ["PL-06"]},
    {"id": "OD-04", "question": "privacy 0.8 đăng ngay hay gộp với RC2", "items": ["PL-02", "PL-03"]},
    {"id": "OD-05", "question": "chữ đồng ý A/B", "items": ["PL-03"]},
    {"id": "OD-06", "question": "sao lưu: kết xuất+diễn tập / chấp nhận rủi ro / không kêu gọi đăng ký", "items": ["PL-07"]},
    {"id": "OD-07", "question": "pháp lý: người có chuyên môn hay chấp nhận rủi ro", "items": ["PL-08"]},
    {"id": "OD-08", "question": "15 hay 38 clip, gói dự phòng, phụ đề, tên bài", "items": ["PL-05", "PL-16"]},
    {"id": "OD-09", "question": "mời tester ngay hay sau RC1; PL-01 vào RC1 hay RC2", "items": ["PL-10", "PL-01"]},
    {"id": "OD-10", "question": "lời hứa màn chào: sửa màn hay đưa vào nội dung truyền thông", "items": ["PL-13"]},
    {"id": "OD-11", "question": "xếp loại sửa lỗi trong đóng băng", "items": ["PL-01", "PL-06", "PL-14", "PL-15", "PL-20", "PL-21"]},
    {"id": "OD-12", "question": "Shorts công khai, cam kết miễn phí, tên người dạy", "items": ["PL-34"]},
    {"id": "OD-13", "question": "nhãn 'chưa dùng AI' ở Hôm nay", "items": ["PL-11"]},
    {"id": "OD-14", "question": "mục 'Lợi ích và lưu ý' gập sẵn", "items": ["PL-30"]},
    {"id": "OD-15", "question": "phạm vi miễn đóng băng B12 cho thẻ AI", "items": ["PL-03", "PL-11"]}
  ],
  "comms_tiers": [
    {"tier": 0, "scope": "tuyển tester, soạn nội dung, sổ ghi tay, đọc Dashboard", "requires": ["OD-09"]},
    {"tier": 1, "scope": "chia sẻ link /tap/* trên kênh của Owner, khách trước, không kêu gọi đăng ký", "requires": ["PL-01", "PL-02", "PL-04", "PL-05", "PL-06 (nếu G9 là S1)", "PL-27", "PL-35 (danh mục thật)", "Owner chấp nhận G1/G4/G10 ở dạng giảm rủi ro, hoặc PL-03/PL-07/PL-08"]},
    {"tier": "K-and-closed", "scope": "mời tester vào RC1", "requires": ["PL-09", "PL-10"]},
    {"tier": 2, "scope": "kêu gọi đăng ký, mời rộng hữu cơ", "requires": ["tier 1", "PL-03", "PL-07", "PL-26", "PL-25", "PL-19", "PL-17", "PL-23"]},
    {"tier": 3, "scope": "quảng cáo trả tiền, Play Production", "requires": ["tier 2", "PL-08", "tiêu chí M1", "PL-29", "PL-12 (nếu link gốc)", "PL-34"]}
  ],
  "differs_from_F1": [
    {"what": "F-T1-07 tách khỏi G16, ghép với F-T1-08 (PL-15)", "reason": "khác đường mã (index.html, RouteBoundary) so với màn phát; mức không đổi"},
    {"what": "G9 và G15 gộp một việc (PL-06)", "reason": "cùng thang chữ/vùng chạm trên cùng màn; mức cổng giữ tách"},
    {"what": "thời điểm xử lý G1, G4 (trước Bậc 2) và G10 (trước Bậc 3)", "reason": "theo khuyến nghị thời điểm của S4-13, T2-11, T2-09; không hạ mức, kênh vẫn có điều kiện khi còn mở"}
  ],
  "coverage_check": {"non_strength_findings": 151, "traced": 151, "untraced": []},
  "not_run": ["Mọi lệnh kiểm ở mục 6", "Tái hiện bất kỳ finding nào", "Play Console, Supabase, Vercel dashboard", "Bản Android 1.0.7", "Quy tắc đếm 14 ngày theo phiên bản", "Đổi phiên bản privacy kích hoạt hỏi lại đồng ý"]
}
```
