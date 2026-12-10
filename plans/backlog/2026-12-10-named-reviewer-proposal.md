# Đề xuất: người duyệt chuyên môn có tên (Owner hỏi 10/12/2026)

Câu hỏi của Owner: "Hãy phân tích và đề xuất phương án tối ưu nhất. Hiện tôi đã có người duyệt chuyên môn là 1 trong các tài khoản teacher đã được verify và có chứng chỉ được verify."
Đây là **đề xuất của agent, chờ Owner quyết**. Không phải bản duyệt và không ghi tên ai. Agent không viết bản ghi duyệt thay Owner hay người duyệt (AGENTS.md cổng 3).

## 0. Quyết định của Owner (10/12/2026)

- **Chọn phương án B.** Bổ sung của Owner: nếu không tìm được giảng viên phù hợp thì **Owner vẫn là người quyết định duyệt cuối cùng** (quay về phương án A, ghi rõ "Owner tự duyệt, không độc lập").
- Owner nêu **hai tài khoản giảng viên** làm người duyệt (email ghi trong chat 10/12, không chép vào repo; gọi là tài khoản A và B). Đọc chỉ-đọc trên staging 10/12: cả hai có email đã xác nhận, vai `teacher` toàn cục đang hoạt động, ít nhất một chứng chỉ đã được Owner nhận (A: 1 nhận, 1 thu hồi; B: 1 nhận, 1 đã xóa). **A đã được Owner giao 4 mục nội dung duyệt (hạn 27/12/2026, đã có trên staging)**, nên đường giao duyệt đã chạy được; B chưa có giao việc.
- **Độc lập (Owner xác nhận 10/12): B là nội bộ.** B chỉ tính là duyệt nội bộ, không độc lập: A là người duyệt độc lập duy nhất, B là người duyệt thứ hai nội bộ. Bản duyệt của B ghi "duyệt nội bộ", không dùng để nói "đã có người duyệt độc lập"; nếu cần độc lập thì chỉ A (hoặc người thứ ba) đủ điều kiện.
- **Tên người duyệt không hiện công khai (Owner 10/12):** học viên chỉ thấy "Duyệt nội bộ bởi Magicpen Digital". Bản duyệt có tên vẫn do người duyệt tự viết và Owner lưu.
- Phiếu duyệt trắng cho người duyệt tự điền: [CHUT_STOP_LIST_REVIEW_SHEET.vi.md](../../docs/product/CHUT_STOP_LIST_REVIEW_SHEET.vi.md). Nhãn `proposed_pending_named_reviewer` chưa đổi.

## 1. Người duyệt phải duyệt gì

| Việc | Ở đâu trong mã | Rủi ro nếu sai |
|---|---|---|
| 46 cụm từ dừng của lớp 3 (đau, chấn thương, thai kỳ, bệnh nền, tự hại) | `src/chut/chutIntentText.ts`, `supabase/functions/_shared/chutIntentText.ts`, trạng thái `proposed_pending_named_reviewer`; ca thử `tests/fixtures/chut-layer3-cases.json` | bỏ sót cách nói thật của người học, app tiếp tục gợi ý khi lẽ ra phải dừng |
| Danh mục lớp 2 (bài hợp với hoàn cảnh) | màn Owner "Cho AI chọn", danh mục đang trống | gợi ý bài không hợp tình trạng |
| Chữ do AI sinh ở lớp 2/3 | cổng AI, tắt | lời khuyên vượt phạm vi yoga |
| Khóa trả phí / PT về sau | luồng duyệt bản đã có, [thiết kế](reviewer-role-design.md) | nội dung về đau, thai kỳ bán thu phí |

Ba việc đầu đang chờ một người có tên; việc thứ tư chưa đến lúc.

## 2. Giảng viên đã xác minh có hợp không

- **Hợp** với việc phán đoán an toàn trong tập yoga: tư thế nào nên tránh khi đau lưng, thai kỳ, huyết áp, cách người học thật sự nói ("đau lưng quá", "mới mổ", "bầu 5 tháng"). Hành động của app ở các chỗ này chỉ là **dừng và gợi ý cơ sở y tế gần nhất** (Owner chốt 6/12), không chẩn đoán, nên không cần bác sĩ để duyệt danh sách dừng.
- **Giới hạn**: chứng chỉ yoga đã xác minh chứng minh đào tạo giảng dạy, không chứng minh chuyên môn y khoa hay sức khỏe tâm thần. Với cụm từ tự hại, người duyệt chỉ kiểm bắt đủ cách nói tiếng Việt; chữ trả lời vẫn là câu dừng cố định kèm cơ sở y tế, không do giảng viên "điều trị".
- **Độc lập**: người duyệt không duyệt bài, khóa hay danh mục do chính mình viết (quy tắc đã có trong [thiết kế vai duyệt](reviewer-role-design.md)). Nếu người này cũng là tác giả khóa trên MCY thì phần của họ do Owner hoặc người khác duyệt.
- **Trách nhiệm**: Owner vẫn là người chịu trách nhiệm cuối (khai báo từng phiên bản). Giảng viên là người duyệt chuyên môn, không phải "chứng nhận" của hệ thống.

## 3. Các phương án

| | Phương án | Ưu | Nhược |
|---|---|---|---|
| A | Chỉ Owner duyệt (hiện tại, Owner quyết 5/12) | nhanh, không phụ thuộc ai | không độc lập, yếu nhất cho nội dung về đau và thai kỳ |
| **B** | **Giảng viên đã xác minh duyệt phạm vi hẹp, Owner vẫn khai báo (đề xuất)** | độc lập một phần, đúng chuyên môn yoga, dùng được ngay, không cần mã mới cho khóa | một người là điểm yếu duy nhất; không thay được người có chuyên môn y |
| C | Chuyên gia y tế bên ngoài (bác sĩ, vật lý trị liệu) | mạnh nhất cho đau, thai kỳ, bệnh nền | chi phí, chậm, chưa cần cho bản 1.0 không thu phí |
| D | B nay, thêm C cho khóa trả phí về đau/thai kỳ | cân bằng chi phí và rủi ro | cần Owner quyết khi có khóa trả phí |

## 4. Đề xuất: phương án B, nâng lên D khi có khóa trả phí

1. **Phạm vi lượt này**: 46 cụm từ dừng, danh mục lớp 2 và chữ AI lớp 2/3. Không gồm nội dung của chính người đó.
2. **Khai báo lợi ích một đoạn**, người duyệt tự viết: không nhận tiền từ khóa họ duyệt, có hay không có bài trên MCY, được rút bất cứ lúc nào.
3. **Hạn 30 ngày, gia hạn được, thu hồi một chạm**: dùng đường giao duyệt sẵn có (1–30 ngày theo đúng phiên bản). Nội dung khóa duyệt qua hệ thống; danh sách từ dừng là hằng số trong mã nên người duyệt ghi bản duyệt ra tệp riêng (Owner lưu bản gốc).
4. **Cách làm cho người duyệt đỡ mệt**: agent soạn một phiếu duyệt tiếng Việt (46 cụm + 115 ca thử đang có), người duyệt đánh Đạt / Sửa / Bỏ cạnh từng dòng và thêm cách nói còn thiếu. Agent không điền thay.
5. **Cổng giữ nguyên**: lớp 3b vẫn chỉ bật được khi có bản duyệt; nhãn `proposed_pending_named_reviewer` chỉ đổi sau khi Owner đưa bản duyệt và tên được đồng ý công khai (hoặc ghi "Duyệt nội bộ bởi Magicpen Digital").
6. **Hiển thị cho người học**: mặc định "Duyệt nội bộ bởi Magicpen Digital". Chỉ hiện tên khi người duyệt đồng ý và Owner xác nhận trình độ đúng (thiết kế vai duyệt); không dùng chữ "chứng nhận", "chữa", "điều trị".
7. **Trước khi thu phí khóa về đau/thai kỳ**: thêm người duyệt độc lập thứ hai có chuyên môn y (phương án D). Chưa cần ngay.

## 5. Cần Owner quyết / cung cấp

- Tài khoản giảng viên nào (agent không tra hay ghi danh tính); người đó đã đồng ý làm việc này chưa.
- Có đồng ý hiện tên công khai không (mặc định: không).
- Người đó có là tác giả nội dung nào sẽ thuộc phạm vi duyệt không.
- Có muốn agent soạn phiếu duyệt (mục 4.4) ngay không.

## Chưa kiểm (CHƯA CHẠY)

Chưa ai được giao, chưa có phiếu duyệt, chưa có bản duyệt. Chưa thử đường giao duyệt trực tiếp trên dữ liệu thật: [README duyệt nội dung](../../docs/content-review/README.md) ghi hệ thống chưa có hồ sơ giảng viên đang hoạt động khi viết, nên giao duyệt thật chưa từng được thử.
