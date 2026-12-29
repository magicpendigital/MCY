# Bộ chữ App Store và TestFlight (NHÁP, chờ Owner duyệt)

Soạn 30/12/2026, lấy từ [hồ sơ Play](../PLAY_LISTING_PRODUCTION_1_0.vi.md) mục 2. Chưa nhập vào App Store Connect. Giới hạn ký tự đọc từ trang trợ giúp của Apple ngày 30/12 (bản tóm tắt); ô nhập trên App Store Connect là số đúng. Không nhắc Android hay Google Play trong app và trang cửa hàng (quy định 2.3.10).

## 1. Trang cửa hàng (tiếng Việt)

| Ô | Giới hạn | Nháp |
|---|---|---|
| Name | 30 | Một chút yoga |
| Subtitle | 30 | Vạn chút an yên |
| Promotional Text | 170 | Bắt đầu chỉ với vài chạm, không cần tài khoản. Chọn vùng cơ thể bạn muốn chú ý và tập một chuỗi bài ngắn theo nhịp của bạn. |
| Keywords | 100 byte | `yoga,giãn cơ,thư giãn,tập tại nhà,người mới,bài ngắn` |
| Category | — | Health & Fitness |
| Support URL | bắt buộc, phải có cách liên hệ | `https://motchutyoga.magicpendigital.com/privacy.html` (đầu trang có email liên hệ) |
| Marketing URL | để trống được | `https://motchutyoga.magicpendigital.com` |
| Privacy Policy URL | bắt buộc | `https://motchutyoga.magicpendigital.com/privacy.html` |
| Copyright | bắt buộc | `2027 (tên pháp lý của bạn)` — tài khoản cá nhân, xem câu 2 ở mục 5 |
| What's New | không cần cho bản đầu | — |

**Description** (≤ 4.000):

```
Một chút yoga giúp bạn dành vài phút cho cơ thể mỗi ngày, theo nhịp của riêng bạn. Không cần tài khoản để bắt đầu.

TRONG ỨNG DỤNG
• Hôm nay: chọn vùng cơ thể bạn muốn chú ý, ứng dụng gợi ý một chuỗi bài ngắn kèm lý do. Gợi ý dựa trên luật đơn giản và danh sách bài đã chọn sẵn, bạn luôn đổi được.
• 7 ngày làm quen: mỗi ngày hai bài ngắn, tập ngày nào cũng được. Nghỉ vài ngày cũng không sao.
• Khám phá: các bài học yoga dạng video từ kênh Một chút yoga, cùng một số bài đọc ngắn.
• Check-in cơ thể: chạm vào hình hoặc chọn vùng trong danh sách để ghi lại cảm nhận. Check-in là tùy chọn.
• Hành trình: xem lại những gì chính bạn đã ghi. Không chấm điểm, không tính phần trăm tiến bộ.
• Nhắc tập: bạn tự đặt ngày và giờ, mặc định tắt.
• Đọc khi mất mạng: chữ của vài bài đọc mở gần nhất được giữ trên máy.
• Chia sẻ: tạo một tấm thẻ nhỏ hoặc gửi đường dẫn để rủ bạn cùng tập.

QUYỀN RIÊNG TƯ
• Ở chế độ khách, check-in được giữ trên máy của bạn, không gửi lên máy chủ.
• Tài khoản email là tùy chọn. Bạn có thể rút đồng ý hoặc xóa tài khoản và dữ liệu ngay trong ứng dụng.
• Không quảng cáo, không bán dữ liệu.

LƯU Ý AN TOÀN
Một chút yoga là ứng dụng thể dục và chăm sóc thường ngày, không chẩn đoán, không điều trị và không thay thế tư vấn của bác sĩ hay chuyên gia y tế. Nếu bạn đang đau, có chấn thương, mang thai hoặc có bệnh lý, hãy hỏi chuyên gia y tế trước khi tập. Hãy dừng lại nếu thấy đau tăng, chóng mặt, tê hoặc khó thở.

Dành cho người từ 16 tuổi trở lên. Video được phát từ YouTube; cần mạng để xem.

Liên hệ: magicpendigital@gmail.com
```

## 2. Ảnh chụp (chưa làm)
- Theo trang Apple đọc ngày 30/12: cần ít nhất 1, tối đa 10 ảnh iPhone màn có Dynamic Island cỡ **1206×2622** hoặc 1179×2556, JPG/PNG không trong suốt. Xem lại kích thước trên màn tải lên.
- Đề xuất 5 ảnh, chụp từ bản iOS thật (giả lập trên CI dùng iPhone 17, hoặc máy người thử cùng cỡ): Hôm nay có gợi ý · 7 ngày làm quen · Khám phá · Check-in cơ thể · Hành trình (ghi nhận thật, gồm cả "như cũ").
- Không chèn chữ quảng cáo, không dữ liệu giả, không email hay tên thật.
- **Vướng:** màn chào và thẻ Hôm nay có ảnh giảng viên thật; ảnh xem trước video ở Khám phá cũng có người. Xem câu 1 ở mục 5.

## 3. TestFlight "Test Information" (tiếng Anh, Apple đọc)
- **Beta App Description:** *Một chút yoga is a Vietnamese-language app for short, gentle home yoga. Guests can use the whole practice loop without an account. Lesson videos are the developer's own YouTube channel, played in an embedded player.*
- **What to Test:** *Please check that lesson videos play, sign-in by email works and returns to the app, swipe-back and scrolling feel natural, and nothing is hidden under the screen edges.*
- **Feedback email:** magicpendigital@gmail.com

## 4. Ghi chú cho người duyệt (App Review Information, tiếng Anh)
Bật **Sign-in required**, điền tài khoản thử (email + mật khẩu do bạn tạo, không hết hạn trong lúc xét; nhập thẳng vào App Store Connect).

```
The app is in Vietnamese. No account is needed for the main flow: on the first screen tap "Trải nghiệm thử" (try as guest).
To sign in with the demo account: tap "Đăng nhập", choose "Mật khẩu" (password), enter the credentials above.
Account deletion is inside the app: Cá nhân (Profile) > Xóa tài khoản và dữ liệu (Delete account and data), tap the button of the same name, type XOA to confirm, then tap "Xóa vĩnh viễn" (Delete permanently).
Lesson videos are our own YouTube channel, shown in an embedded player; they need a network connection.
Native features: practice reminders set by the user (local notifications), offline reading of recently opened articles, system text size, haptics, the iOS share sheet (which can save a share card to Photos) and downloading a share card to the Files app.
This is a general wellness app. It does not diagnose or treat any condition. No ads, no in-app purchases.
```

Người duyệt có thể xóa luôn tài khoản thử khi kiểm chức năng xóa: sau mỗi đợt xét, kiểm tài khoản còn không.

## 5. Câu cần bạn trả lời
1. **Ảnh cửa hàng có người không?** Thỏa thuận giảng viên 0.2 phần B cho dùng hình trên trang cửa hàng ứng dụng. Nếu giảng viên có hình **đã đồng ý phần B trong app** thì chụp như app đang hiện. Chưa thì chỉ chụp màn không có người (7 ngày làm quen, Check-in, Hành trình, Chia sẻ). Đề xuất: kiểm giảng viên đã đồng ý phần B chưa rồi chọn.
2. **Dòng Copyright** ghi tên pháp lý của bạn (gõ thẳng vào App Store Connect, không cần gửi vào chat). Đồng ý?
3. **Nước phát hành:** chỉ Việt Nam như Play? Đề xuất: chỉ Việt Nam.
4. Duyệt hoặc sửa chữ ở mục 1, 3, 4.
