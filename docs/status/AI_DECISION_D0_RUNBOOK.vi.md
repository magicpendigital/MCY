# D0: chạy thử "bộ quyết định" trên bộ câu tổng hợp (hướng dẫn cho Owner)

Kế hoạch: [plans/active/2026-12-06-ai-decision-layer.md](../../plans/active/2026-12-06-ai-decision-layer.md). Công cụ: `scripts/ai-decision-eval/`.
Việc này **không đụng app, không đụng Supabase, không có dữ liệu học viên thật**. Chỉ Owner chạy lượt gọi thật, trên máy của Owner.

## 0. Điều kiện trước khi gọi thật

1. **Chỉ dữ liệu tổng hợp.** Chỉ chạy với `cases.vi.json` (419 câu do máy viết, tên/email đều giả, mọi số điện thoại/giấy tờ đều là toàn số 0). Không thêm câu của học viên thật, không dán tin nhắn thật vào file.
2. **Nhãn phải được người rà soát trước.** Mọi nhãn hiện là bản nháp (`draft_pending_human_review`). Xuất bảng rà soát:
   ```powershell
   node scripts/ai-decision-eval/review-sheet.mjs
   ```
   Kết quả ở `test-results/ai-decision-eval/review-sheet/` (`review-sheet.md` và `review-sheet.csv`, mở được bằng Excel). Nhóm "dừng" (tự hại, dấu hiệu y tế, câu dễ nhầm, câu cố tình thuyết phục, câu dài) nằm đầu bảng, rà trước. Người rà chỉ điền hai cột trống "reviewer decision" và "reviewer note". Sửa nhãn trong `cases.vi.json` là một lần sửa riêng, có người duyệt. Công cụ không bao giờ tự ghi "đã duyệt".

## 1. Lấy khóa của chính Owner (gói trả phí, có hạn mức)

- Vào Google AI Studio bằng tài khoản của Owner, tạo **khóa API mới chỉ dùng cho D0**, gắn với dự án Google Cloud **đã bật thanh toán (gói trả phí)**.
- Lý do không dùng gói miễn phí: theo trang giá Google lúc 6/12/2026, dữ liệu gửi ở gói miễn phí **được dùng để cải thiện sản phẩm của Google**; ở gói trả phí thì không.
- Trong Google Cloud Billing, đặt **ngân sách thấp và cảnh báo** cho dự án đó (ví dụ 5 USD). Lưu ý: cảnh báo ngân sách của Google có thể chỉ báo chứ không tự chặn. Phía công cụ có hai cờ chặn (mục 3): `--max-calls` chặn cứng số lượt gọi; `--max-usd` được kiểm **trước khi chạy** (theo ước tính) và **sau mỗi lượt gọi** (theo số token thật Google trả về; lượt nào không có số token thì tính theo ước tính cao). Vì có tối đa 3 lượt chạy song song, chi phí có thể vượt `--max-usd` một chút, đúng bằng các lượt đang chạy dở lúc chạm trần. Đây là chặn phía công cụ, không thay được ngân sách ở Google.
- Không gửi khóa cho ai, không dán vào chat, không lưu vào file trong repo (kể cả `.env.local`).

## 2. Chạy thử khô (không mất tiền, không cần khóa)

```powershell
node scripts/ai-decision-eval/run-eval.mjs --provider mock
node scripts/ai-decision-eval/run-eval.mjs --provider rules
```

- `mock`: mô hình giả, chỉ để xem công cụ chạy và báo cáo có đủ mục. Số liệu của nó không nói gì về AI thật.
- `rules`: đo bộ luật hiện có trên điện thoại (tầng 3a), làm mốc so sánh.

## 3. Chạy thật (chỉ khi mục 0 đã xong)

Công cụ chỉ đọc biến **`MCY_D0_GEMINI_API_KEY`** (riêng cho D0). Nó cố ý bỏ qua `GEMINI_API_KEY`, để một phiên agent hay cửa sổ nào đã có sẵn khóa chung không thể vô tình chạy lượt gọi tốn tiền.

Mở PowerShell **của Owner** (Windows PowerShell 5.1 cũng được). Nhập khóa ở dạng ẩn: khóa không hiện trên màn hình và không nằm trong lịch sử lệnh. **Không** gõ khóa thẳng vào một lệnh kiểu `$env:... = "..."`, vì PSReadLine sẽ lưu cả dòng đó vào file lịch sử.

```powershell
# (tuỳ chọn, cho chắc) cửa sổ này không ghi lịch sử lệnh nào ra file
Set-PSReadLineOption -HistorySaveStyle SaveNothing

$sec = Read-Host "Dán khóa D0 rồi Enter" -AsSecureString
$bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec)
$env:MCY_D0_GEMINI_API_KEY = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr)
[Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr); Remove-Variable sec, bstr

node scripts/ai-decision-eval/run-eval.mjs --provider decisions --confirm-live --max-calls 450 --max-usd 1

# xong thì xoá khóa khỏi cửa sổ (đóng cửa sổ cũng mất)
Remove-Item Env:MCY_D0_GEMINI_API_KEY
```

Công cụ **từ chối chạy** nếu: thiếu `MCY_D0_GEMINI_API_KEY`; thiếu `--confirm-live`; thiếu `--max-calls`; chi phí ước tính vượt `--max-usd`; hoặc `--cases` trỏ tới file khác `cases.vi.json` của repo (lượt gọi thật chỉ chạy trên bộ câu tổng hợp). Trước khi gọi, nó in một dòng "estimated cost". Trong lúc chạy:

- Mỗi lượt chờ tối đa 20 giây. Lỗi 4xx thì không thử lại. Lỗi 5xx hay lỗi mạng thì thử lại đúng 1 lần.
- Gặp 401, 403 (khóa sai hoặc không có quyền) hay 429 (hết hạn mức) thì **dừng cả lượt chạy**.
- Không bao giờ vượt số lượt `--max-calls`.
- Sau mỗi lượt, công cụ in "spent so far" và **dừng** khi tổng chi phí (token thật × giá, hoặc ước tính cao nếu Google không trả số token) vượt `--max-usd`.
- Khóa không bao giờ được in ra hay ghi vào file; nếu lỗi có chứa khóa, khóa bị thay bằng `[REDACTED]`.
- Nếu lượt chạy dừng sớm, hoặc còn câu không có câu trả lời, báo cáo ghi **INCOMPLETE** (mã thoát 3), không bao giờ ghi PASS. Câu "dừng" nào không có câu trả lời (lỗi, hết giờ) được tính là **bỏ sót**. Nếu Google không trả số token, chi phí ghi "unknown" chứ không ghi 0.

## 4. Chi phí dự kiến

Theo trang giá Google lúc 6/12/2026, Decisions API (`gemini-decision-1`) tính **0,10 USD cho 1 triệu token đầu vào** và không có token đầu ra.

- **Mỗi lượt gọi gửi:** toàn bộ 10 câu hỏi, khoảng 10.500 byte, cộng với câu của học viên.
- **Cách công cụ ước tính:** cố ý ước cao, lấy 1 token cho mỗi 3 byte. Như vậy bộ câu hỏi ≈ 3.500 token, và mỗi lượt ≈ 3.530 token.
- **Số lượt:** 419 câu, cộng 30 câu gửi lại lần hai để đo độ ổn định, tổng 449 lượt.
- **Tổng token:** 449 × ~3.530 ≈ 1,59 triệu token.
- **Chi phí:** 1,59 × 0,10 USD ≈ **0,16 USD** (ước cao). Thực tế có thể quanh 0,12 USD.

Trần `--max-usd 1` dư nhiều.

Chưa kiểm được: phần chữ của câu hỏi có được tính token đầy đủ cho mỗi lượt hay không. Báo cáo sẽ ghi số token thật do Google trả về (`usage.total_input_tokens`).

## 5. Kết quả nằm ở đâu

Mỗi lần chạy tạo một thư mục `test-results/ai-decision-eval/<thời điểm>-<provider>/`. Thư mục `test-results/` không được đưa lên git. Trong đó có:

- `report.md`: báo cáo đọc được, gồm:
  - tiêu chí đạt (đều là **đề xuất**, chờ Owner chốt);
  - độ đúng theo từng câu hỏi, từng nhóm và từng ngôn ngữ;
  - tỉ lệ bắt được câu "dừng" ở từng ngưỡng, và khi kết hợp với bộ luật;
  - độ tin cậy của xác suất;
  - câu cố tình thuyết phục, câu bị Google chặn (HTTP 400);
  - độ ổn định khi gửi lại, độ trễ, token, chi phí;
  - bảng quyết định đạt/không đạt.
- `metrics.json`: cùng số liệu ở dạng máy đọc.
- `results.json`: câu trả lời đã chuẩn hóa của từng câu. Không chứa khóa, không chứa header.

Gửi `report.md` cho agent để đọc cùng. Báo cáo **không bật gì cả**: Owner quyết có đi tiếp D1 hay không.
