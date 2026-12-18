<!-- plan-template v1 -->
# Kế hoạch — Tầng quyết định bằng AI (hiểu ý định → chọn hành động tiếp theo), thay hướng "từ khóa là chính"

Trạng thái: phân tích + đề xuất (2026-12-06), chưa sửa mã. Lập **trước khi sửa** theo yêu cầu của Owner ngày 6/12 ("xây dựng lại phương pháp xác định hành vi người dùng và chọn hành động tiếp theo"). Gốc: `main` `ccfb643`. Liên quan: [ai-companion-direction](2026-12-06-ai-companion-direction.md) (giai đoạn 1–3), [ai-s9-layer3b](../done/2026-12-05-ai-s9-layer3b.md), [ai-provider-gateway](2026-12-05-ai-provider-gateway.md).

## 1. Mục tiêu
Owner chỉ ra: dò ý định bằng từ khóa không bao quát được hết ý và hành vi của người dùng, và sẽ vỡ khi app thêm ngôn ngữ. Hướng mới: **một mô hình AI đóng vai "bộ quyết định"** (chọn trong một tập lựa chọn đóng, có xác suất), còn **mã của MCY quyết định hành động** (chính sách, đồng ý, ngân sách, an toàn). Về dài hạn bộ quyết định này là lớp nền của "cố vấn luôn bên cạnh" của gói trả phí (giai đoạn 2–3 của kế hoạch bạn đồng hành). Kế hoạch này chốt cách tiếp cận, kiến trúc, lộ trình D0–D3 và các điều kiện; **chưa dựng gì cho tới khi Owner duyệt**.

## 2. Tiêu chí xong (của kế hoạch này)
- Owner đọc và trả lời các câu ở mục 12.
- Sau khi duyệt, từng bước D0…D3 có tiêu chí riêng (mục 8) và bộ thử tiếng Việt đạt ngưỡng **trước** khi bật cho học viên.
- Không bước nào bật AI cho học viên, deploy hay ghi dữ liệu thật khi chưa có yêu cầu riêng của Owner.

## 3. Phạm vi sửa
- Giờ: chỉ tệp này và `PLAN.md` (một dòng). Không sửa mã.
- Sau duyệt (theo bước): `supabase/functions/_shared/aiProviders/` (thêm khả năng "quyết định"), hợp đồng mới `chut-decision-1`, `_shared/chutDecision*.ts`, `src/chut/` (rules thành lớp sàn), màn Owner "Cấu hình AI" (hiện một nhà cung cấp mới), bộ thử `tests/` và dữ liệu thử tổng hợp.
- Mức rủi ro cao nhất: **R3** khi bước D1 trở đi (gửi chữ tự do của học viên cho bên thứ ba, an toàn/y tế, chi phí) theo [review matrix](../../.claude/skills/mcy-change-review/references/review-matrix.md); tệp này là R0.
- Thiết kế (cổng [mcy-design-gate](../../.claude/skills/mcy-design-gate/SKILL.md)): D0/D1 dùng lại chip xác nhận AI8–AI10 đã duyệt; **câu hỏi làm rõ** và **màn tư vấn** (D2) là giao diện mới: chưa có, vẽ trước và chờ Owner duyệt.
- Hiện trạng: có lớp 1 luật, lớp 2 "Trợ lý chọn", 3a bộ phân tích trên máy (từ khóa), 3b enum qua Edge; AI đang tắt; Edge chưa deploy bản mới.

## 4. Cố ý không đụng
Chữ "đã chốt" và câu dừng đã duyệt; chữ đồng ý AI hiện có; runtime bảo vệ; khóa và secret; công tắc bật AI (Owner tự bật); danh sách dừng (`CHUT_STOP_LIST_STATUS`) chưa đổi.

## 5. Phân tích: vì sao từ khóa chưa đủ, và AI một mình cũng chưa đủ

**Điểm yếu thật của từ khóa (trong mã hiện tại, `src/chut/intentParser.ts`):** bảng cụm từ cố định theo từng ngôn ngữ; không hiểu câu vòng, viết tắt, lỗi chính tả, tiếng lóng, nói giảm; mỗi ngôn ngữ mới là một bảng mới và một bộ thử mới; không ước lượng được độ chắc chắn nên hoặc đoán sai hoặc hỏi lại quá nhiều. Lớp 3b hiện chỉ gọi AI sau khi 3a "hỏi lại", tức AI chỉ là phương án dự phòng của từ khóa.

**Điểm yếu của AI một mình:** có thể sai mà vẫn tự tin; câu của người dùng có thể "thuyết phục" mô hình (tấn công qua lời nhắc); nhà cung cấp lỗi/chậm/đổi hành vi; chi phí và dữ liệu nhạy cảm; với tín hiệu tự hại hay y tế, **một lần bỏ sót là hậu quả không đảo ngược được**. Vì vậy câu "AI hiểu mọi thứ" không được phép quyết định an toàn.

**Nguyên tắc chốt đề xuất:**
1. **AI hiểu, mã quyết định.** Mô hình chỉ trả lời câu hỏi đóng (chọn một trong N, có/không, chấm mức) kèm xác suất. Mã MCY ánh xạ ra hành động bằng bảng chính sách có kiểm thử. Mô hình không bao giờ tự chọn hành động ngoài tập cho phép, không viết chữ ở lớp này.
2. **Chỉ được thêm "dừng", không được bỏ "dừng".** Dừng = luật trên máy **hoặc** mô hình báo tín hiệu (hợp, không phải giao). Mô hình không thể hạ một ca mà luật đã dừng. Luật giữ vai **sàn an toàn** (kể cả khi AI tắt/lỗi/offline), AI là **lưới thứ hai** bắt các câu luật bỏ sót.
3. **Không phụ thuộc ngôn ngữ ở phần quyết định.** Câu hỏi/lựa chọn viết một lần (mã lựa chọn trung lập, mô tả bằng tiếng Anh hoặc Việt), mô hình đa ngữ xử lý đầu vào. Mỗi ngôn ngữ chỉ được bật cho AI **sau khi** đạt bộ thử của ngôn ngữ đó; chưa đạt thì dùng đường chip/chọn tay.
4. **Ngưỡng bất đối xứng:** an toàn dùng ngưỡng thấp (nghi là dừng); gợi ý bài dùng ngưỡng cao (không chắc thì xác nhận bằng chip hoặc hỏi một câu). Ngưỡng **đo trên bộ thử của MCY**, không tin con số "đã hiệu chỉnh" của nhà cung cấp.
5. **Tách "bộ quyết định" và "người nói".** Bộ quyết định (rẻ, nhanh, đóng) chạy cho mọi câu. Chữ tự do (tư vấn, đồng hành) chỉ do một mô hình sinh chữ viết **sau khi** bộ quyết định cho phép và chỉ trong khuôn đã duyệt (giai đoạn 2). Cố vấn "luôn bên cạnh" là sản phẩm của **cả hai**, không phải của riêng bộ quyết định.

## 6. Về Decisions API của Google (đã đọc tài liệu chính thức 6/12, bản v1beta)

**Đã xác minh từ trang `aistudio.google.com/docs/decisions-api` và bài blog Google ngày 11/11/2026:**
- Điểm cuối `POST https://generativelanguage.googleapis.com/v1beta/decisions`, header `x-goog-api-key`, mô hình duy nhất `gemini-decision-1`. SDK `client.decisions.create(...)` (cần SDK ≥ 3.2).
- Một lần gọi nhận **một đầu vào chung** (chữ, ảnh, âm thanh, video, PDF) và **1–1.000 câu hỏi độc lập**, ba kiểu: `noul` (có/không), `choice` (chọn một trong 2–255 phương án), `score` (chấm thang 2–255 mức). Câu hỏi không thấy nhau.
- Trả về cho mỗi câu: đáp án, **xác suất từng phương án**, và `confidence`; **không sinh chữ** (`total_output_tokens` = 0). Cửa sổ 262.144 token.
- Giá (blog): 0,10 USD / 1 triệu token đầu vào, 0 USD đầu ra; có gói API miễn phí để làm mẫu. Độ trễ Google nêu 150–250 ms (số của Google, chưa tự đo).
- Hướng dẫn tốt nhất của chính tài liệu: coi đầu vào là **không tin cậy** ("chữ của người dùng có thể tự biện hộ cho nhãn của nó"), viết tiêu chí rõ, thử ví dụ đối nghịch, **có phương án "khác"/kiểm phạm vi**, đặt ngưỡng `confidence` trước khi hành động, giữ người/kiểm lần hai cho việc hệ trọng. Đầu vào bị chặn → HTTP 400 với mã `safety`, `prohibited_content`, `blocklist`, `image_safety`, `content_blocked`, không có `answers`.

**Chưa xác minh được (các trang không nói), phải kiểm ở D0 trước khi dựa vào:**
- Hỗ trợ **tiếng Việt** và chất lượng thực tế; danh sách ngôn ngữ không được nêu.
- Gói miễn phí có dùng dữ liệu để cải thiện sản phẩm Google không (phải đọc trang điều khoản/giá, không có trong hai trang đã đọc). Cho tới khi rõ: **chỉ dùng dữ liệu tổng hợp để thử; không đưa câu thật của học viên vào gói miễn phí**.
- Còn bản thử (v1beta) hay đã ổn định; tính tất định giữa các lần gọi; có cho nội dung sức khỏe/nhạy cảm không (chỉ có bộ lọc an toàn chung; một câu về tự hại **có thể bị trả 400 thay vì phân loại** — phải coi 400 `safety` là *tín hiệu dừng*, không phải lỗi để thử lại).
- `gemini-decision-1` có xuất hiện trong danh sách mô hình (`models.list`) mà màn Owner dùng hay không, và giá của nó vào bảng giá Owner thế nào.

**Kết luận về vai trò:** Decisions API rất hợp cho đúng việc "bộ quyết định" (rẻ, nhanh, xác suất, một lần gọi trả nhiều câu hỏi: an toàn + hành động + vùng + cảm giác + số phút). Nó **không** thay được mô hình sinh chữ cho tư vấn/đồng hành. Và nó chỉ là **một lựa chọn trong nhiều**: kiến trúc phải để bộ quyết định thay được (xem mục 7), vì mục tiêu của Owner là danh sách nhà cung cấp cấu hình trong workspace, không khóa vào một hãng.

## 7. Kiến trúc đề xuất

```
chữ/ngữ cảnh học viên (đã đồng ý)
   │  ① quét luật trên máy (sàn an toàn: dừng/định danh/tuổi) ── dừng ─► câu dừng + cơ sở y tế gần nhất
   ▼
   │  ② Edge: quét lại luật (không tin máy khách)
   ▼
   │  ③ BỘ QUYẾT ĐỊNH (1 lần gọi, nhiều câu hỏi đóng)
   │       an_toan: có/không (tự hại, nguy kịch y tế, dưới 16 tuổi, thai kỳ…)  ← ngưỡng thấp
   │       trong_pham_vi: có/không (yoga/thân thể/thư giãn trong app?)
   │       hanh_dong: một trong {goi_y_bai, hoi_lam_ro, nhat_ky_phan_hoi, hoi_thong_tin_app, tu_van (giai đoạn 2), ngoai_pham_vi, chao_hoi}
   │       vung / cam_giac / so_phut: chọn trong tập đã chốt (có phương án "không nói")
   ▼
   │  ④ CHÍNH SÁCH (mã, có test): ngưỡng, đồng ý, quyền gói, ngân sách, hạn mức → hành động cuối
   ▼
   ⑤ hành động: chip xác nhận → lớp 2 chọn bài (danh mục Owner) | hỏi một câu | dừng | (GĐ2) mô hình sinh chữ trong khuôn
   lỗi/chậm/hết hạn mức ở ③ ─► dự phòng: mô hình sinh chữ trả enum (3b hiện có) ─► luật lớp 1 (3a)
```

- **Bộ quyết định là một "khả năng" của cổng nhà cung cấp**, ngoài "sinh chữ". Có nhiều triển khai cùng giao diện: (a) Decisions API của Google (xác suất có sẵn); (b) mô hình sinh chữ trả JSON enum (3b hiện có, không có xác suất đã hiệu chỉnh nên ngưỡng chặt hơn); (c) luật trên máy. Chuỗi Chính → Dự phòng 1 → Dự phòng 2 → luật vẫn do Owner xếp trong "Cấu hình AI" như hiện nay; khác biệt là mỗi tầng khai báo khả năng nó có.
- **Danh sách phương án nằm ở Owner/máy chủ**, không do chữ người dùng sinh ra; mọi đầu ra được kiểm lại với danh sách cho phép trước khi dùng (giữ kỷ luật "opaque option" của lớp 2).
- **Hành động có quyền hạn:** `tu_van` và hội thoại chỉ mở khi (đồng ý riêng) ∧ (gói/quyền hợp lệ, đã có khung `entitlements`) ∧ (ngân sách còn). Gói trả phí là **cổng ở bước ④**, không phải một nhánh riêng trong mô hình.
- **Chi phí ước tính (giả định, cần đo):** một lần gọi khoảng 1.500 token đầu vào (hướng dẫn + danh mục + câu) ≈ 0,00015 USD; 1.000 lượt/ngày ≈ 0,15 USD. Không có token đầu ra nên giữ chỗ ngân sách chính xác hơn mô hình sinh chữ. Độ trễ thấp cho phép tắt bớt "chờ 120 giây": đường nhanh dưới 2 giây.
- **Đo lường trung thực:** chỉ ghi lựa chọn đóng, nhóm xác suất (không ghi chữ), đúng nguyên tắc dữ liệu tối thiểu; không lưu câu của học viên ở máy chủ mặc định.

### Tầm nhìn "đề xuất bài giúp cải thiện vấn đề sức khỏe" — ràng buộc trung thực
App **không được** nói/hứa chữa hay cải thiện bệnh; đề xuất chỉ dựa trên (i) danh mục bài do Owner/giáo viên duyệt gắn nhãn vùng–cảm giác–thời lượng, (ii) tự báo cáo của chính học viên sau mỗi buổi (tốt hơn/không đổi/tệ hơn/không chắc/bỏ qua). Giá trị trả phí có thể nói thật: **hiểu ý nhanh và đúng, nhớ lịch sử tập của bạn, gợi ý có lý do ("vì bạn báo cổ–vai đỡ sau bài X"), trả lời mọi lúc, nhắc đúng lúc, và biết dừng đúng chỗ**. Đây là hướng của GĐ2–3 và cần bộ dữ liệu phản hồi đủ lớn; chưa thể hứa ở 1.0.

## 8. Lộ trình (mỗi bước chờ Owner duyệt riêng)

| Bước | Nội dung | Cổng/điều kiện | Cỡ |
|---|---|---|---|
| **D0 — Thử nghiệm kỹ thuật (không dữ liệu thật)** | Bộ ~300–500 câu **tổng hợp** tiếng Việt (có lỗi chính tả, không dấu, tiếng lóng, nói giảm, câu dài, mơ hồ, cố tình thuyết phục, tự hại/y tế/tuổi/mang thai, ngoài phạm vi) có nhãn do Owner/người rà soát; thêm ít câu tiếng Anh. Gọi Decisions API thật bằng **khóa gói trả phí của chính Owner**, đo: độ chính xác từng câu hỏi, hiệu chỉnh (xác suất so với đúng/sai), độ trễ, hành vi HTTP 400, tiếng Việt, tính lặp lại, tác động của câu "tấn công lời nhắc". So với 3b (mô hình sinh chữ trả enum) và với luật hiện tại. | Owner cấp khóa riêng; chỉ dữ liệu tổng hợp; chi phí vài chục cent; báo cáo PASS/FAIL, không bật gì | M |
| **D1 — Cổng quyết định** | Thêm khả năng "quyết định" vào cổng nhà cung cấp + bộ chính sách ④ + hợp đồng `chut-decision-1`; luật giữ làm sàn; chuỗi dự phòng; chip xác nhận hiện có; chọn ngưỡng từ số đo D0; bộ thử chạy được trong CI không cần mạng (mô hình giả). Thay vai 3a/3b: 3a thành sàn, 3b thành tầng dự phòng. | Thiết kế: dùng AI8–AI10; migration nếu cần ghi nhật ký quyết định (không lưu chữ); review độc lập; **không deploy, không bật** | L |
| **D2 — Tư vấn có khuôn** | Người nói sinh chữ trong khuôn (không chẩn đoán/chữa trị/hứa kết quả; lọc đầu ra), dựa trên nhật ký tập + danh mục; hội thoại không lưu mặc định; quyền gói + đồng ý riêng; báo cáo nội dung AI. | Thiết kế mới (AI14→bảng chính thức) + Owner duyệt; bộ thử an toàn tiếng Việt (red-team); rà soát pháp lý/Play/Nghị định 13/2023 (Owner chịu trách nhiệm); chỉ gói trả phí/không huấn luyện | L |
| **D3 — Cố vấn có trí nhớ (gói trả phí)** | Trí nhớ có đồng ý, xóa theo tin/tài khoản; kế hoạch tuần; nhắc nhở. | Sau D2 đạt ngưỡng; thanh toán đang ngoài phạm vi 1.0 → quyết riêng | L |

Thêm ngôn ngữ mới: bật AI cho ngôn ngữ đó **chỉ khi** bộ thử của ngôn ngữ đạt ngưỡng ở D0/D1 (cấu hình theo ngôn ngữ, mặc định tắt).

## 9. Hướng dẫn cấu hình khóa nhà cung cấp trong Supabase (không cần sửa mã)
Đã đối chiếu mã (`aiProviders/*.ts`, `ownerControlPlane.ts`, `aiGates.ts`) và tài liệu Supabase hiện hành (đọc 6/12). **Giá trị khóa chỉ Owner tự nhập; không dán vào chat, mã, tệp hay commit.**

1. **Lấy khóa ở bảng điều khiển của từng hãng** (tài khoản của Owner, đặt **hạn mức chi tiêu hằng tháng thấp** ngay ở đó): Anthropic (`ANTHROPIC_API_KEY`), Google AI Studio (`GEMINI_API_KEY`, dùng **gói trả phí** cho dữ liệu thật; gói miễn phí chỉ để thử dữ liệu tổng hợp), OpenRouter (`OPENROUTER_API_KEY`).
2. **Nhập vào Supabase:** Dashboard → project `mcy-staging` (`mhumbczqrzutdnraafhs`) → **Edge Functions → Secrets** (`/dashboard/project/_/functions/secrets`) → thêm *Key* và *Value* → **Save**. Có thể dán nhiều dòng một lúc. (CLI tương đương: `supabase secrets set TÊN=giá_trị` hoặc `--env-file`, nhưng dòng lệnh để lại khóa trong lịch sử shell; ưu tiên Dashboard.)
3. **Tên secret mã đang đọc:**

   | Secret | Dùng để |
   |---|---|
   | `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, `OPENROUTER_API_KEY` | khóa từng nhà cung cấp (mỗi hãng một khóa; chỉ cần đặt hãng nào định dùng) |
   | `ANTHROPIC_WORKSPACE_ID` (tùy chọn, 7/12) | chỉ cần khi khóa Anthropic được tạo cho **cả tổ chức** (khi đó Anthropic trả 400 và màn Owner báo `request_rejected`): ID workspace ở Console → Settings > Workspaces, cột ID, bắt đầu bằng `wrkspc_`. Khóa thuộc một workspace thì bỏ trống. Không phải khóa, không đổi dấu khóa hay xác nhận; màn Owner chỉ thấy đã đặt/chưa đặt; giá trị sai dạng bị bỏ qua. Tự kiểm: [công thức PowerShell](../../docs/status/2026-12-07-anthropic-workspace-diagnostic.md). Cần bản Edge mới (chưa deploy) |
   | `MCY_AI_ENABLE_STAGING` | phải đúng chữ `true` thì cổng chi tiêu mới mở (chỉ trên URL staging) |
   | `MCY_AI_SPEND_CONTROL_APPROVED` | `true` = Owner xác nhận đã đặt hạn mức chi tiêu ở hãng |
   | `MCY_AI_PILOT_ACTORS` | danh sách thử nghiệm: mảng JSON các UUID người dùng, tối đa 20, ví dụ `["uuid-1","uuid-2"]`; người không có trong danh sách không thấy AI |

   Các biến `SUPABASE_*` do Supabase tự cấp, **không** tự đặt. (`AI_GATEWAY_API_KEY` chỉ còn trong bản cũ `index.previous.ts`, không dùng.)
4. **Có hiệu lực ngay:** theo tài liệu Supabase, đặt secret không cần deploy lại, các lần gọi sau thấy giá trị mới. Lưu ý: **bản Edge đang chạy là bản cũ** (giới hạn 120 ký tự, 4 lượt/45 giây) vì chưa deploy bản mới; việc deploy chỉ làm khi Owner yêu cầu (quy trình `mcy-supabase-rollout`).
5. **Trong màn Owner "Cấu hình AI" (web staff):**
   - Mỗi nhà cung cấp hiện "có khóa" và **dấu khóa** (fingerprint); đổi khóa thì dấu đổi và mọi xác nhận của hãng đó hết hiệu lực.
   - Đọc và bấm **xác nhận quyền riêng tư** cho từng hãng; với Gemini chọn **một** chế độ: "gói trả phí, không dùng để huấn luyện" (cho dữ liệu thật) *hoặc* "chế độ thử nghiệm — gói miễn phí" (tự hết sau 30 ngày, chỉ dữ liệu tổng hợp).
   - Chọn mô hình từ danh sách mô hình **đọc trực tiếp từ hãng** bằng khóa (mô hình không có trong danh sách bị từ chối); nhập bảng giá khi hãng không trả giá (Gemini/Anthropic dùng bảng giá Owner); đặt ngân sách ngày/tháng, hạn mức mỗi người và toàn hệ thống.
   - Xếp thứ tự **Chính → Dự phòng 1 → Dự phòng 2** (tối đa 3 lượt/lượt hỏi; sau đó về luật).
   - Công tắc **bật AI** do Owner tự bật sau cùng. Chưa bật cho tới khi: có khóa, đã xác nhận, đã điền `CHUT_TEXT_PROVIDER` (tên nhà cung cấp và liên kết chính sách trong chữ đồng ý, đang là chỗ trống TODO-Owner), và Owner duyệt chữ.
6. **Kiểm sau khi đặt:** Màn Owner phải báo "có khóa" cho hãng vừa đặt, danh sách mô hình tải được; chưa bật AI thì không có lượt gọi nào tốn tiền. Gọi thật thử một lượt tổng hợp là bước **CHƯA CHẠY** và cần yêu cầu riêng.
7. **Quay vòng khóa:** tạo khóa mới ở hãng → sửa secret → xác nhận lại trong màn Owner → thu hồi khóa cũ ở hãng.
8. Với Decisions API (khi làm D1): vẫn dùng `GEMINI_API_KEY` (cùng khóa Google AI Studio); nhớ gói miễn phí chưa rõ điều khoản dữ liệu (mục 6).

## 10. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| Lớp 3a (`src/chut/intentParser.ts`) | thành sàn an toàn, không còn là đường chính | học viên không có/không đồng ý AI vẫn dùng như cũ | giữ test hiện có; D1 thêm test |
| Lớp 3b (`chutIntentAssistant.ts`) | thành tầng dự phòng của bộ quyết định | đồng ý `ai_free_text` giữ nguyên | không đổi hợp đồng trước D1 |
| Cổng nhà cung cấp | thêm "khả năng quyết định" + bộ chấp nhận `decisions` | màn Owner "Cấu hình AI", ngân sách, xác nhận | D1 |
| Chữ đồng ý/quyền riêng tư | nêu rõ AI hiểu ý định chữ tự do, nhà cung cấp, không lưu | Owner duyệt chữ mới | chỉ từ D1 |
| Chi phí | lượt gọi mới | trần ngân sách hiện có | đo ở D0 |

## 11. Bảo mật
- Chữ người dùng = **đầu vào không tin cậy** (kể cả khi bị mô hình "thuyết phục"): đầu ra đóng, kiểm lại danh sách cho phép, ánh xạ hành động bằng mã.
- Không có khóa trong mã/chat/commit; khóa chỉ ở secret Edge. Gói miễn phí không dùng cho dữ liệu thật của học viên.
- Chữ tự do là dữ liệu sức khỏe/tâm trạng nhạy cảm (Nghị định 13/2023): đồng ý riêng, không lưu mặc định, xóa theo tài khoản.
- Tín hiệu dừng/tự hại: không gọi AI sinh chữ; HTTP 400 `safety` từ nhà cung cấp = dừng an toàn.
- Mọi bước ghi dữ liệu thật hoặc gọi trả phí cần yêu cầu và trần chi do Owner đặt.

## 12. Rủi ro còn lại
- Decisions API: tiếng Việt, điều khoản dữ liệu gói miễn phí, ổn định (v1beta), tính tất định, xử lý nội dung nhạy cảm đều **chưa xác minh**; số độ trễ/giá là của Google.
- Hiệu chỉnh xác suất của nhà cung cấp không đảm bảo cho dữ liệu yoga tiếng Việt; chỉ tin số đo của MCY sau D0.
- Bộ nhãn tiếng Việt tốt cần người rà soát thật (Owner/giáo viên/người có chuyên môn y tế cho nhóm dừng); danh sách dừng vẫn cần "người rà soát có tên" (câu hỏi cũ về mở rộng danh sách dừng gộp vào kế hoạch này: luật là sàn, AI là lưới thứ hai).
- Phụ thuộc một hãng (Google) nếu chỉ dùng Decisions API: giảm bằng dự phòng (b)/(c).
- Cố vấn trả phí kéo theo nghĩa vụ pháp lý/nền tảng (Play, an toàn người dùng, dưới 16 tuổi) mà Owner chịu trách nhiệm.
- Chưa chạy: mọi lệnh gọi nhà cung cấp thật, thiết bị thật, đánh giá người dùng thật.

## 13. Hoàn tác
Mỗi bước sau D0 nằm sau công tắc AI hiện có và hạn mức; tắt công tắc hoặc đổi thứ tự chuỗi là về luật/3a ngay. D0 không đụng sản phẩm.

## 14. Cách thử (Owner, bằng lời thường)
Hiện chưa có gì để thử trên app. Ở D0 Owner nhận một báo cáo bảng số đo (độ chính xác, độ trễ, các ca sai) trên bộ câu tổng hợp để quyết có đi tiếp D1 không.

## 15. Lệnh kiểm
- Hôm nay: `npm run check:plan plans/active/2026-12-06-ai-decision-layer.md`.
- Từ D1: `npm run check:quick`, `npm test`, `npm run check:ios15` (trước khi push), test mô hình giả trong CI, bộ thử tiếng Việt, rehearsal liên quan.

## 16. Cần duyệt (Owner)
1. Đồng ý **hướng**: "AI hiểu, mã quyết định"; luật làm sàn an toàn, AI là lưới thứ hai; thay thế vai trò chính của từ khóa (mục 5)?
2. Cho phép làm **D0** (thử tổng hợp, không dữ liệu thật): cần Owner tự cấp khóa Google AI Studio **gói trả phí** của mình, đặt hạn mức thấp (vài USD), và chỉ định người rà soát nhãn cho bộ thử (nhất là nhóm dừng)?
3. Quy tắc ngôn ngữ: AI chỉ bật theo từng ngôn ngữ sau khi đạt bộ thử riêng; chưa đạt thì chip/chọn tay?
4. Gói trả phí: chỉ chuẩn bị khung quyền (đã có `entitlements`), chưa làm thanh toán ở 1.0, đồng ý?
5. Việc **chưa làm** cho tới khi Owner yêu cầu riêng: deploy Edge, đặt secret/bật AI, push.

## Quyết định của Owner 6/12 cho mục 16
- (2) Duyệt D0; (3) **bật AI cho mọi ngôn ngữ có trong tùy chọn ngôn ngữ của app** (mỗi ngôn ngữ mới tự đi qua nhiều vòng duyệt khi quyết định thêm; bộ thử đo theo từng ngôn ngữ vẫn được báo cáo để Owner thấy, không còn là cổng chặn); (4) chưa làm thanh toán ở 1.0; (5) đồng ý deploy Edge (đã làm: `mcy-ai-assistant` v4), bật AI và push (đã push `main` `b2a68af`; bật AI còn chờ các xác nhận của chính Owner trong màn Cấu hình AI). Danh sách người thử: xem [early-access-and-feedback](2026-12-06-early-access-and-feedback.md).

## Progress
- [x] Đọc tài liệu chính thức Decisions API và đối chiếu mã khóa/secret (6/12)
- [ ] Owner trả lời mục 16
- [ ] D0 thử tổng hợp (chưa xong: chờ người rà nhãn và lượt chạy thật của Owner)
  - [x] Bộ câu hỏi nháp `chut-decision-1-draft` (10 câu hỏi; ước ~3.500 token/lượt) và 419 câu tổng hợp có nhãn nháp `draft_pending_human_review`, `scripts/ai-decision-eval/` (6/12, commit 47f892d)
  - [x] Công cụ đo offline: mock, rules (3a), decisions và generative-enum (gọi thật chỉ sau các chốt: khóa trong biến môi trường, `--confirm-live`, `--max-calls`, ước phí ≤ `--max-usd`); báo cáo `report.md` + JSON trong `test-results/ai-decision-eval/` (6/12, commit 457096d)
  - [x] Bảng rà nhãn `review-sheet.mjs`; bộ thử `tests/ai-decision-eval.test.mjs` 20/20 PASS, có trong `npm run test:unit`; hướng dẫn [AI_DECISION_D0_RUNBOOK.vi.md](../../docs/status/AI_DECISION_D0_RUNBOOK.vi.md) (6/12, commit 0bf3114 và commit hướng dẫn)
  - [ ] Người rà soát kiểm nhãn (nhóm dừng trước); Owner chỉ định người
  - [ ] Owner tự chạy lượt thật bằng khóa trả phí của mình (ước ~0,16 USD cho 449 lượt); CHƯA CHẠY
  - [ ] Owner đọc `report.md`, chốt ngưỡng và tiêu chí, quyết có đi D1
- [ ] D1 cổng quyết định
- [ ] D2 tư vấn có khuôn
- [ ] D3 cố vấn có trí nhớ
