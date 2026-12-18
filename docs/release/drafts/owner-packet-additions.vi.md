# NHÁP — phần bổ sung cho OWNER_PACKET (RC1 và hồ sơ Play)

**Agent soạn 19/12/2026 (gói B15). Không sửa [OWNER_PACKET.vi.md](../OWNER_PACKET.vi.md) và `release-profile.json` (agent khác đang sửa cho B1).** Tệp này chỉ để gộp sau. Mẫu phiếu gốc vẫn **BLOCKED**; tệp này **không cấp phê duyệt**, không ghi quyết định thay Owner.

## 1. Danh sách việc cần Owner đọc, quyết hoặc ký (RC1 và tuyển người thử)

| # | Việc | Tệp để đọc | Cần Owner làm | Trạng thái (Owner tự đánh) |
|---|---|---|---|---|
| 1 | Duyệt phạm vi RC1 (versionName 1.0.8, versionCode 10; không chờ đo lường) | [RC1_SCOPE](../RC1_SCOPE.vi.md) mục 1–2, 7 | Xác nhận hoặc đổi 3 mặc định ở mục 7 | ☐ |
| 2 | Chạy build RC1 và (khi nói "tải lên") tải Closed testing | [RELEASE_RUNBOOK](../RELEASE_RUNBOOK.md), `scripts/play-release.ps1` | Tự nhập mật khẩu khóa upload; chỉ Owner nói "tải lên" | ☐ |
| 3 | Thử máy 45 phút trên Air1 Ultra | [RC1_DEVICE_TEST_LIST](../RC1_DEVICE_TEST_LIST.vi.md) | Tự ghi PASS/FAIL/CHƯA CHẠY từng dòng | ☐ |
| 4 | Duyệt chữ tuyển người thử và gửi theo kênh | [tester-kit](../tester-kit/kenh-tuyen-va-theo-doi.md), [bộ chính](../tester-kit/bo-tuyen-tester.md) | Điền `{{...}}`, chọn kênh, giữ bảng theo dõi riêng | ☐ |
| 5 | Xem 15 clip tối thiểu | [MIN_15_CLIPS_OWNER_TASKS](../MIN_15_CLIPS_OWNER_TASKS.vi.md) | Duyệt quyền, phụ đề, chuyên môn trong Content Hub | ☐ |
| 6 | Hồ sơ cửa hàng Play (nháp) và 12 câu hỏi | [PLAY_LISTING_PRODUCTION_1_0](../PLAY_LISTING_PRODUCTION_1_0.vi.md) mục 5.2, 7 | Trả lời Q1–Q12; chỉ Owner nhập Console | ☐ |
| 7 | Data safety (nháp đối chiếu mã) | [data-safety-matrix](data-safety-matrix.md) | Đối chiếu định nghĩa trên Console, quyết quy ước "chia sẻ" | ☐ |
| 8 | Chữ chính sách 0.8 (nháp) và chữ đồng ý đo lường (nháp) | [privacy-0.8-draft](privacy-0.8-draft.md), [measurement-consent-copy-review](measurement-consent-copy-review.md) | Đọc, sửa, ký riêng; **không phải ý kiến luật sư** | ☐ |

## 2. Điều đã đúng trong RC1 theo mã (để điền ô "Ai bị ảnh hưởng" và "Cách thử" của phiếu)

- **Ai bị ảnh hưởng:** người thử Closed testing trên Android; khách dùng không cần tài khoản; tài khoản có đồng bộ **chỉ khi** người dùng đồng ý.
- **Dữ liệu thay đổi:** không có migration hay Edge mới do RC1 (RC1 chỉ là bản Android; backend giữ tương thích ngược theo RC1_SCOPE mục 6). Agent **chưa xác minh trên remote** (CHƯA CHẠY).
- **Đo lường / AI:** đóng bằng hằng số `MEASURE_OFFER_OPEN = false` và `AI_CLIENT_ENABLED = false`; không gửi sự kiện đo lường, không gọi `mcy-ai-assistant` từ client.
- **Cách tắt/hoàn tác:** bản Play không gỡ được; sửa bằng bản vá có versionCode cao hơn (RC1_SCOPE mục 6).
- **Cách Owner thử:** theo [RC1_DEVICE_TEST_LIST](../RC1_DEVICE_TEST_LIST.vi.md).

## 3. Còn trống (agent không điền được)

- Commit và checksum AAB, mã manifest: chưa có bản dựng RC1.
- Chi phí, trần sử dụng, thời gian theo dõi: không áp dụng cho RC1 theo phạm vi hiện tại; Owner xác nhận.
- Thời điểm duyệt, hạn hiệu lực, quyết định của Owner: **chưa có**; agent không ghi.
