<!-- plan-template v1 -->
# Kế hoạch — Owner duyệt hàng loạt bài video và khóa (tự khai báo một lần)

> **ĐÃ ĐÓNG 18/12/2026** — Owner xác nhận "Đóng" trong chat ngày 18/12/2026 (dòng 20 PLAN.md). Chuyển từ `plans/active/`; nội dung giữ nguyên. Phần chưa chạy thật (nếu có) xem chính kế hoạch này và [Lộ trình tổng thể](../active/2026-12-17-master-roadmap-to-launch.md).

Trạng thái: lát A đã làm xong, chờ Owner thử (Owner 29/11: "Có lập kế hoạch duyệt hàng loạt", rồi "Làm duyệt hàng loạt"; áp các mặc định khuyến nghị ở mục 12: giữ giới hạn 20 lượt/24 giờ, chỉ cho phép mở xem thử, chỉ bài video + khóa). Lập **trước khi sửa code**; đây cũng là phiếu tiếp nhận (intake) theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md). Chưa ghi bản duyệt nào: chỉ Owner tự duyệt. Lát B (đổi giới hạn) không làm.

## 1. Mục tiêu
- Sau khi chuyển 38 bài video + 3 khóa sang giảng viên GV1 (29/11), 39 bài video (38 + 1 nháp cũ chưa gửi) và 2 khóa đang CHỜ DUYỆT. Duyệt từng bài trong Content Hub mất nhiều thao tác lặp lại (mỗi bài một phiếu: trình độ, cơ sở duyệt, cơ sở quyền, 8 ô tiêu chí).
- Cho **Owner** một màn "Duyệt hàng loạt" trong Content Hub: Owner chọn các bài/khóa đã gửi và đang chờ, tự gõ **một phiếu khai báo** (cùng nội dung ghi cho từng bài), xác nhận số lượng, rồi hệ thống ghi **từng bản duyệt riêng, có nhật ký, bằng tài khoản Owner**. Mẫu có sẵn: "Duyệt hàng loạt bài đọc Preview" trong `src/staff/ContentReviewPanel.tsx` (một phiếu, một lần ghi cho mỗi bài, dừng ở lần chưa xác nhận đầu tiên, không tự thử lại).
- **Không phải duyệt thay Owner.** Phiếu khai báo (trình độ, cơ sở duyệt, quyền sử dụng, tiêu chí) là lời Owner tự chịu trách nhiệm (AGENTS.md cổng 3). Agent không gõ phiếu, không bấm duyệt, không ghi bản duyệt nào; chỉ làm công cụ.

## 2. Tiêu chí xong
- Màn "Duyệt hàng loạt" chỉ hiện cho Owner; liệt kê đúng các mục loại bài video/khóa, **phiên bản mới nhất đã gửi, đang chờ duyệt**; bài nháp chưa gửi, bài đã duyệt, bài "cần sửa" không nằm trong danh sách.
- Không gọi máy chủ khi phiếu thiếu (đủ 10 ký tự cho 3 ô văn bản, đủ ô tiêu chí trừ hai ô được miễn như luồng duyệt hiện có) hoặc khi Owner chưa tick mục nào hoặc chưa gõ lại đúng số lượng ở bước xác nhận.
- Mỗi mục là một lệnh `review_content` riêng (cùng RPC, cùng kiểm tra, cùng giới hạn); dừng ở lần đầu không xác nhận được hoặc bị từ chối; không tự thử lại; báo "đã ghi N/M, dừng ở bài …".
- Chạm giới hạn 20 lượt duyệt mỗi 24 giờ (`content_review_limit_reached`, PT429) thì dừng, báo rõ đã ghi bao nhiêu và còn bao nhiêu để làm tiếp lần sau; không có đường vòng.
- Thứ tự ghi: bài video trước, khóa sau; cảnh báo (không chặn) nếu một khóa chứa bài chưa được duyệt.
- Test đơn vị cho hàm chọn/sắp xếp, spec Playwright dùng fixture (UI, không chứng minh phân quyền hay ghi thật), `npm run check:quick`, `npm test`, `npm run check:ios15` xanh.

## 3. Phạm vi sửa
- **Lát A (không đổi máy chủ):** `src/staff/BulkReviewPanel.tsx` (mới), nối vào `src/staff/ContentHubPanel.tsx` (một tab/nút), dùng lại `reviewChecks` và nhãn tiêu chí đã có; `tests/` (test hàm thuần + spec fixture); `PLAN.md`. Vùng Staff + Tests.
- **Lát B (tùy chọn, chỉ khi Owner quyết ở mục 12, câu 2):** migration vá hằng số giới hạn trong `private.mcy_content_review_lock` (drift-guarded, `mcy-supabase-rollout`, rehearsal PGlite, đọc lại quyền) — mới đụng backend.
- Mức rủi ro cao nhất: **R2** cho lát A (giao diện Owner gọi RPC duyệt có kiểm toán sẵn, không đổi quyền/dữ liệu cấu trúc); **R3** nếu làm lát B (đổi giới hạn an toàn của RPC definer trên staging) theo [review matrix](../../.claude/skills/mcy-change-review/references/review-matrix.md).
- Hiện trạng: nhánh cắt từ `main` `3dbc614`; không có tệp dở của người khác; hành vi giữ nguyên: duyệt từng bài trong Content Hub và "Duyệt hàng loạt bài đọc" giữ như cũ.

## 4. Cố ý không đụng
- Không sửa `owner-control-plane`, RPC `mcy_content_review_item`/`mcy_content_review_save`, quy tắc tự duyệt, danh sách 8 tiêu chí, độ dài phiếu: lát A chỉ gọi cái có sẵn.
- Không bật hiển thị, không công bố, không mở cho AI: duyệt chỉ ghi kết quả duyệt (như luồng hiện có). Công tắc hiển thị vẫn do Owner bật riêng.
- Không duyệt bài đọc ở đây (đã có màn riêng, khóa theo mã băm đề cử khác).
- Không đụng app học viên, runtime bảo vệ, `content/` đã duyệt.
- Không tự điền phiếu từ mẫu của agent: ô văn bản bắt đầu trống.

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| Content Hub (`ContentHubPanel.tsx`) | Thêm một lối vào "Duyệt hàng loạt" | Owner; duyệt từng bài, chế độ chọn nhiều để mời góp ý (`BulkShareSection`) giữ nguyên | spec fixture mở màn từng bài sau khi thêm |
| `review_content` (Edge) → `mcy_content_review_item` | Gọi lặp tuần tự, mỗi bài một lần | Giới hạn 20 lượt/24 giờ/người dùng chung với duyệt từng bài; hiện đã dùng 4 lượt trong 24 giờ (đọc staging 29/11), nên hôm nay còn 16 | đọc `mcy_content_review_lock`: giới hạn đếm trên `mcy_content_review_events` |
| Số lượng cần duyệt | 41 mục (39 video + 2 khóa) cần ít nhất 3 ngày với giới hạn 20/ngày (16 + 20 + 5) nếu không đổi giới hạn | Owner | số đếm trên staging; quyết định ở mục 12 |
| Phiên bản mới nhất | Danh sách chỉ lấy bản mới nhất đã gửi; RPC cũng từ chối bản không phải mới nhất (`PT409 content_conflict`) | GV1 sửa/gửi lại trong lúc Owner đang duyệt | RPC `mcy_content_review_item` tự kiểm; spec mô phỏng PT409 |
| Quy tắc tự duyệt (`owner_self_review`) | Không áp cho bài của giảng viên; Owner duyệt bình thường | | `content_display` §5 |
| Nhật ký / hiển thị | Mỗi bài có một dòng sự kiện duyệt như trước; không ghi dấu "hàng loạt" riêng (tránh đổi schema) | Owner tra cứu lịch sử | đọc `mcy_content_review_events` |
| iOS 15, ngôn ngữ, trợ năng | Màn Owner trên desktop; vẫn không dùng tính năng CSS/JS bị cấm; lỗi và tiến độ có chữ, không chỉ màu; vùng chạm đủ lớn | | `npm run check:ios15`, spec |

## 6. Bảo mật
- Không bí mật, không dữ liệu học viên. Nút chỉ hiện khi vai Owner; kiểm quyền vẫn ở máy chủ (`owner_access_required`), giao diện không phải là hàng rào.
- Phiếu khai báo chỉ ở bộ nhớ trình duyệt đến khi gửi; không ghi `localStorage`; không ghi nhật ký console.
- Chống bấm đúp/chạy song song: một cờ đang chạy và số thế hệ như `ContentReviewPanel`; đổi tài khoản giữa chừng thì dừng.
- Bước xác nhận bắt Owner gõ lại đúng số lượng, để một lần chạm nhầm "Chọn tất cả" không thành 41 lời khai.
- Agent không có và không dùng phiên đăng nhập Owner để duyệt.

## 7. Hoàn tác
- Lát A: gỡ lối vào là xong (không đổi dữ liệu cấu trúc). Bản duyệt đã ghi hoàn tác bằng cách Owner **rút lại** (`withdrawn`) từng bài trong Content Hub; việc rút không tính vào giới hạn.
- Lát B (nếu có): migration vá hằng số, quay về bằng migration vá ngược có drift guard.

## 8. Các bước
| Bước | Nội dung | Ai làm (agent/mca) | Cỡ |
|---|---|---|---|
| 1 | Hàm thuần chọn/sắp xếp mục đủ điều kiện + test đơn vị (đăng ký trong `scripts/run-suite.mjs`) | Claude | S |
| 2 | `BulkReviewPanel.tsx`: danh sách tick từng mục (có mở xem thử), phiếu một lần, bước xác nhận gõ số lượng, tiến độ, dừng ở lần đầu lỗi, thông báo PT429/PT409 | Claude | M |
| 3 | Nối vào Content Hub; spec Playwright fixture (không gọi staging) | Claude | S |
| 4 | Cổng: `check:quick`, `npm test`, `check:ios15`, spec liên quan; cập nhật `PLAN.md`; gộp `main` (không push) | Claude | S |
| 5 | (Tùy chọn, mục 12 câu 2) Lát B: migration vá giới hạn + rehearsal + áp staging | Claude, sau khi Owner yêu cầu rõ | M |
| 6 | Owner thử trên Preview và tự duyệt bằng tài khoản của mình | Owner | — |

## 9. Cách thử
1. Đăng nhập Owner → Nội dung → "Duyệt hàng loạt": thấy 39 bài video và 2 khóa đang chờ (bài nháp cũ chưa gửi không có trong danh sách).
2. Bấm "Duyệt" khi chưa gõ phiếu: nút bị khóa; gõ phiếu, tick vài bài, gõ lại số lượng, bấm xác nhận: thấy tiến độ từng bài, rồi "đã ghi N/N bằng tài khoản của bạn".
3. Mở một bài vừa duyệt trong Content Hub: trạng thái "Đã duyệt" kèm phiếu của bạn.
4. Thử chọn hơn số lượt còn lại trong 24 giờ: dừng đúng chỗ, báo còn bao nhiêu bài chưa duyệt.

## 10. Lệnh kiểm
- `npm run check:quick`, `npm run check:plan`
- `npm test` (gồm test hàm thuần), `npm run check:ios15`
- `npm run test:runtime` chỉ spec liên quan (Windows: `MCY_PLAYWRIGHT_CHANNEL=msedge`, `--timeout=90000`)
- Lát B: `node --test` rehearsal PGlite mới + đọc lại quyền hàm trên staging.

## 11. Rủi ro còn lại
- Duyệt thật trên staging và đăng nhập Owner thật: CHƯA CHẠY, chỉ Owner làm được; fixture không chứng minh RLS, vai hay ghi thật.
- Nguy cơ duyệt vội: một phiếu chung cho nhiều bài dễ thành thủ tục. Giảm bằng tick từng mục, mở xem thử trong danh sách, gõ lại số lượng; không chặn được nếu Owner không xem.
- Phiên bản có thể đổi giữa lúc Owner chọn và lúc ghi (GV1 gửi bản mới): bài đó bị từ chối `PT409`, dừng lô; Owner tải lại. Không có tự thử lại.
- Giới hạn 20 lượt/24 giờ kéo dài việc duyệt 41 mục thành 3 ngày nếu không chọn lát B.

## 12. Cần duyệt
1. Đồng ý hướng "một phiếu khai báo do chính Owner gõ, một bản duyệt riêng cho mỗi bài, dừng ở lần đầu lỗi" (khuyến nghị) thay vì RPC hàng loạt mới.
2. Giới hạn 20 lượt/24 giờ: **giữ** (khuyến nghị; duyệt 3 ngày, cầu chì chống duyệt vội) hay **nâng** có trần Owner đồng ý bằng con số (lát B, R3, cần yêu cầu riêng để áp staging).
3. Có cần bắt Owner mở xem thử từng bài trước khi tick được không (chặt hơn, chậm hơn), hay chỉ cho phép mở khi muốn (khuyến nghị: chỉ cho phép).
4. Phạm vi: chỉ bài video + khóa (khuyến nghị) hay thêm bài đọc vào cùng màn.
5. Không push: gộp vào `main` cục bộ; push khi Owner yêu cầu.

## Progress
- [x] 1 Hàm thuần + test (`src/staff/bulkReview.ts`, `tests/bulk-review.test.mjs`, 5/5 đạt, đã vào danh sách `unit`)
- [x] 2 `src/staff/BulkReviewPanel.tsx`
- [x] 3 Nối Content Hub (nút "Duyệt hàng loạt", loại trừ với "Chọn nhiều bài") + `tests/content-bulk-review.spec.ts` (5 spec fixture đạt; `content-hub` 8/8 và `content-bulk-share` 4/4 không đổi)
- [x] 4 Cổng: `check:quick`, `npm test`, `check:ios15` đạt; PLAN.md; gộp main (không push)
- [ ] 5 (tùy chọn) Lát B giới hạn: không làm (Owner giữ 20 lượt/24 giờ)
- [ ] 6 Owner thử trên Preview và tự duyệt bằng tài khoản của mình (CHƯA CHẠY)

Ghi chú khi làm: (a) cảnh báo "khóa chứa bài chưa duyệt" chỉ là nhắc chung vì danh sách không có nội dung khóa; (b) bước xác nhận bắt gõ lại số lượng; (c) lỗi từ máy chủ (kể cả giới hạn 24 giờ) giữ trên màn hình sau khi tải lại danh sách; (d) biên nhận phải khớp mã bài (và mã phiên bản nếu có) mới tính là đã ghi.
