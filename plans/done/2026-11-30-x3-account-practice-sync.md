<!-- plan-template v1 -->
# Kế hoạch — X3 lưu buổi tập và cảm nhận vào tài khoản

> **ĐÃ ĐÓNG (17/12/2026, gói P0-2):** Owner "thử ổn 10/12" X3 và xác nhận "chia sẻ hoạt động, hình hiển thị ổn (X0–X3)" (ghi ở PLAN.md cũ, bản lưu [PLAN_ARCHIVE_2026-12-17](../../docs/status/PLAN_ARCHIVE_2026-12-17.md), mục 3). Chuyển từ `plans/active/`; nội dung giữ nguyên.

Trạng thái: Owner duyệt 30/11 ("Duyệt theo đề xuất": Q1–Q6, chữ ★, mock); đang viết mã. Mock: [x3-mock.html](x3-mock.html) (bản xem: https://claude.ai/artifact/GLHBUDbB7kpKpfMCLS52yx). Lập **trước khi sửa code**; đây cũng là phiếu tiếp nhận (intake) theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md). Kiểm bằng `npm run check:plan plans/active/2026-11-30-x3-account-practice-sync.md`. Khi xong, cập nhật `PLAN.md`.

## 1. Mục tiêu
Owner 30/11: "Triển khai tiếp X3". X3 trong [chiến lược chia sẻ](../backlog/social-sharing-strategy-2026-11-29.md) sửa U7, U10, U16:
- **U7 (cao):** người đã đăng nhập trả lời "Sau buổi này…" thì thấy "Chỉ giữ tạm trong phiên"; câu trả lời mất khi đóng app. Khách lại được lưu trên máy, nên có tài khoản còn thiệt hơn.
- **U16:** lời mời tạo tài khoản ở màn kết thúc Chút đã hứa "lưu cảm nhận và Hành trình của bạn khi đổi điện thoại", nhưng hôm nay điều đó **chưa đúng**. X3 làm cho lời hứa đúng.
- **U10/QS7:** buổi tập là sự việc (đã xem x bài), cảm nhận là lời tự kể; giữ hai thứ tách nhau.

Sau X3, người có tài khoản và đã bật "Lưu phản hồi để dùng về sau" (đồng ý dữ liệu sức khỏe, `wellbeing_data`) có nhịp tuần, "Lần trước" và câu trả lời sau buổi đi theo tài khoản sang máy khác.

## 2. Tiêu chí xong
- Đăng nhập + đã đồng ý dữ liệu sức khỏe: tập một chuỗi Chút (xem ≥ 1 bài) → một dòng lên tài khoản (ngày, vùng, đã xem/tổng bài, số giây, câu trả lời nếu có). Đăng nhập máy khác (hoặc xoá dữ liệu trình duyệt) → "Tuần này", "Lần trước", nhịp 7 chấm ở Hôm nay/Hành trình/màn kết thúc hiện đúng buổi đó.
- Chưa đồng ý dữ liệu sức khỏe hoặc là khách: **không có gì** lên máy chủ; hành vi như hôm nay.
- Câu trả lời sau buổi ghi được: Dễ chịu hơn / Như cũ / Khó chịu hơn / Không chắc / Bỏ qua. Không gửi ghi chú tự do (Q1).
- Màn đồng bộ không còn nói "chỉ giữ tạm" khi đã lưu thật; nói đúng trạng thái: đã lưu, đang chờ mạng, hoặc không lưu vì chưa đồng ý (chữ ★).
- Mất mạng: dòng chờ trên máy, gửi lại khi có mạng; không ghi trùng (mã dòng do máy tạo, máy chủ bỏ qua mã đã có).
- Rút đồng ý dữ liệu sức khỏe → ngừng gửi; "Xóa nhịp tập trong tài khoản" (Q5) xoá hết; xoá tài khoản xoá hết (khoá ngoại `on delete cascade`).
- Bảng `private.practice_entries`: RLS bật, thu hồi mọi quyền của `anon`/`authenticated`/`PUBLIC` (kể cả `TRUNCATE`); RPC `security definer`, `search_path` rỗng, EXECUTE chỉ `service_role`, kiểm lại danh tính và đồng ý bên trong; xung đột nghiệp vụ dùng `PT409`.
- Cổng R3 xanh: `check:quick`, `npm test`, `check:ios15`, tập dượt PGlite, test handler Edge, Playwright liên quan.

## 3. Phạm vi sửa
- Backend (skill `mcy-supabase-rollout`):
  - `supabase/migrations/<version>_practice_entries.sql`: `private.practice_entries (id uuid do máy tạo, user_id → auth.users on delete cascade, day date, region_id text check 4 vùng hoặc null, kind 'chut'|'lesson', lesson_ref text null, watched, total, seconds, outcome text null check 5 giá trị, recorded_at, created_at)`; `unique (user_id, id)`; RPC `save_practice_entries(p_user_id, p_entries jsonb)` (tối đa 20 dòng/lần, bỏ qua mã đã có), `list_practice_entries(p_user_id, p_since date)`, `delete_practice_entries(p_user_id)`; trần 200 dòng/người/ngày.
  - `supabase/functions/learner-practice/index.ts` (JWT bắt buộc, `verify_jwt = true`): lấy user từ JWT, kiểm đồng ý `wellbeing_data` còn hiệu lực rồi gọi RPC bằng `service_role`. Hành động: `save`, `list` (8 tuần), `delete_all`.
- App: `src/chut/practiceLog.ts` (mã dòng, cờ "đã gửi"), `src/chut/practiceSync.ts` (mới: hàng chờ, gửi lại, gộp với dòng tài khoản), `src/backend/learnerData.ts` (gọi Edge), `src/chut/usePracticeLog.ts`, `src/screens/chut/ChutEndScreen.tsx`, `src/practice/PracticeFlowScreen.tsx` / `src/app/reflectionSave.ts` (bài khoá học "Sau tập", Q1), màn đồng bộ (`src/i18n/reflection.ts` khoá `sync.*`), `src/screens/account/AccountDetailScreen.tsx` (Q5), câu hỏi một lần sau đăng nhập (Q3).
- `public/privacy.html`: mục 1 và 2 nói buổi tập + câu trả lời đi theo tài khoản khi đã đồng ý; mục 5 cách xoá.
- Test: unit cho hàng chờ/gộp/dòng trùng, test handler Edge, tập dượt PGlite (quyền thực tế, đồng ý bị rút, trần), Playwright với backend giả (fixture, không chứng minh RLS).
- Mức rủi ro cao nhất: **R3** theo [review matrix](../../.claude/skills/mcy-change-review/references/review-matrix.md), vì migration, Edge mới, dữ liệu sức khỏe tự kể và đồng ý.
- Hiện trạng: `origin/main` `b7a2264`; không có tệp đang dở của người khác; giữ: khách và người chưa đồng ý không đổi gì; check-in trên tài khoản (`save_my_checkin_for_current_user_with_current_consent`) giữ nguyên.

## 4. Cố ý không đụng
- Không dùng `public.practice_runs`/`practice_reflections` (gắn với `session_versions` của buổi tập soạn sẵn, hiện 0 buổi được duyệt); Chút là chuỗi clip, không có phiên bản buổi.
- Không gửi ghi chú tự do, vùng khó chịu chi tiết theo vùng nhỏ, ảnh thẻ chia sẻ, câu thẻ.
- Không AI, không gợi ý dựa trên dữ liệu tài khoản (vẫn quy tắc trên máy).
- Không thay đổi Android/Play ở lát này (Owner 29/11: cập nhật khi xong mọi lát X).

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| Màn kết thúc Chút | Lưu buổi lên tài khoản khi đủ điều kiện | Khách giữ nguyên | spec khách + spec đăng nhập (fixture) |
| Màn đồng bộ sau tập | Chữ theo trạng thái thật | Người đăng nhập | spec |
| Hôm nay / Hành trình | Nhịp tuần gộp máy + tài khoản, không đếm trùng | Mọi người | unit gộp |
| Đăng nhập | Câu hỏi một lần đưa buổi trên máy lên (Q3) | Người vừa tạo/đăng nhập tài khoản | spec |
| Tài khoản | Nút xoá nhịp tập (Q5) | Người đăng nhập | spec |
| Xoá tài khoản | Cascade xoá dòng | Mọi tài khoản | PGlite |
| Supabase staging | Bảng, 3 RPC, Edge mới | Không ai khác | đọc lại quyền |
| iOS 15 | `src/compat` cho mã ngẫu nhiên | Safari 15 | `check:ios15` |

## 6. Bảo mật
- Bảng riêng tư theo AGENTS.md; client không chạm bảng/RPC, chỉ qua Edge có JWT. Edge lấy `user_id` từ JWT, không nhận từ thân.
- Đồng ý được kiểm ở ranh giới ghi (trong RPC), không chỉ trong app.
- Đầu vào: kiểm từng trường (ngày hợp lệ không ở tương lai quá 1 ngày, vùng trong 4 giá trị, số nguyên có trần, outcome trong 5 giá trị, `lesson_ref` theo mẫu); thân tối đa 16 KB.
- Không log thân yêu cầu; không lưu IP.

## 7. Hoàn tác
- Tắt nhanh: `PRACTICE_SYNC_ENABLED = false` trong `src/chut/practiceSync.ts` (app trở về chỉ lưu trên máy).
- Edge có thể gỡ; bảng giữ nguyên, xoá cần migration mới.

## 8. Các bước
| Bước | Nội dung | Ai làm (agent/mca) | Cỡ |
|---|---|---|---|
| 1 | Mock màn đồng bộ, câu hỏi sau đăng nhập, nút xoá; Owner duyệt Q1–Q6 và chữ ★ | agent, Owner | S |
| 2 | Migration + tập dượt PGlite | agent, skill `mcy-supabase-rollout` | M |
| 3 | Edge `learner-practice` + test handler | agent | M |
| 4 | Hàng chờ, gửi lại, gộp; nối màn kết thúc và "Sau tập" | agent | L |
| 5 | Màn đồng bộ, câu hỏi sau đăng nhập, nút xoá, privacy | agent | M |
| 6 | Cổng R3, QC độc lập, gộp `main` | agent | M |
| 7 | Áp migration, deploy Edge lên staging, đọc lại quyền, biên nhận | agent khi Owner cho phép | S |

## 9. Cách thử
1. Đăng nhập trên máy A, bật "Lưu phản hồi để dùng về sau", tập một chuỗi Chút, trả lời "Dễ chịu hơn".
2. Đăng nhập cùng tài khoản trên máy B (hoặc cửa sổ ẩn danh): "Tuần này" có buổi đó, "Lần trước" đúng vùng.
3. Tắt mạng, tập thêm một buổi, bật mạng: buổi lên tài khoản, không trùng.
4. Tài khoản → "Xóa nhịp tập trong tài khoản": máy B không còn buổi nào.

## 10. Lệnh kiểm
- `npm run check:quick`, `npm test`, `npm run check:ios15`, `npm run build`, `npm run test:sites`
- Tập dượt PGlite; test handler Edge; Playwright `chut-slice1`, `guest-journal`, `share-card`, `invite-link`, `consent-policy`, `account-deletion`, spec mới `practice-sync`
- Sau khi áp: đọc lại quyền thực tế; một lần ghi/đọc/xoá thật trên staging bằng tài khoản thử của Owner (cần Owner cho phép, có trần)

## 11. Rủi ro còn lại
- Playwright dùng backend giả: không chứng minh RLS, JWT hay đồng ý thật; phải đọc lại quyền và thử thật trên staging.
- Đồng hồ máy sai làm "ngày" lệch; máy chủ chỉ chặn ngày ở tương lai xa.
- iPhone iOS 15 thật và Android chưa kiểm ở lát này.

## 12. Cần duyệt
- **Q1. Gửi gì lên tài khoản?** Đề xuất: mỗi buổi Chút (ngày, vùng, đã xem/tổng bài, số giây, câu trả lời sau buổi) và mỗi bài khoá học "Tôi đã thực hành" (ngày, mã bài, câu trả lời). **Không** gửi ghi chú tự do.
- **Q2. Người đã đăng nhập nhưng chưa đồng ý dữ liệu sức khỏe?** Đề xuất: không gửi gì, kể cả số buổi (giữ trên máy như hôm nay; vùng không được ghi như hiện tại).
- **Q3. Buổi đã có trên máy trước khi đăng nhập?** Đề xuất: hỏi một lần sau khi đăng nhập (và đã đồng ý): "Đưa {n} buổi trên máy này vào tài khoản?" [Đưa vào] [Để trên máy]. Không tự đưa lên.
- **Q4. Giữ trên tài khoản bao lâu?** Đề xuất: 12 tháng gần nhất (xoá dòng cũ hơn khi ghi), app vẫn hiện 8 tuần.
- **Q5. Xoá:** Đề xuất nút "Xóa nhịp tập trong tài khoản" ở Tài khoản (có hỏi lại); "Xóa tất cả" ở Hành trình vẫn chỉ xoá trên máy và nói rõ điều đó khi đã đăng nhập.
- **Q6. Lời mời tạo tài khoản** (đã hứa "khi đổi điện thoại"): đề xuất giữ nguyên câu đã chốt, vì X3 làm nó đúng; chỉ bật lại lời mời sau khi X3 chạy trên staging.
- **Chữ ★ (cần Owner chốt):**
  - ★ Màn đồng bộ, đã lưu: "Đã lưu vào tài khoản. Bạn xem lại được trên máy khác."
  - ★ Đang chờ mạng: "Đã lưu trên máy này. Sẽ đưa vào tài khoản khi có mạng."
  - ★ Chưa đồng ý: "Chỉ lưu trên máy này. Bật “Lưu phản hồi để dùng về sau” ở Tài khoản để giữ khi đổi máy."
  - ★ Câu hỏi sau đăng nhập: "Đưa {n} buổi trên máy này vào tài khoản?" · nút "Đưa vào" / "Để trên máy".
  - ★ Nút xoá: "Xóa nhịp tập trong tài khoản" · hỏi lại "Xóa mọi buổi tập và câu trả lời đã lưu trong tài khoản? Không hoàn tác được." · "Xóa" / "Thôi".
  - ★ Hành trình khi đã đăng nhập: "Xóa tất cả" thêm dòng "Chỉ xoá trên máy này. Buổi trong tài khoản xoá ở Tài khoản."
- Thao tác ra ngoài, mỗi thứ cần Owner yêu cầu: áp migration lên `mcy-staging`, deploy Edge `learner-practice`, một lần thử ghi thật bằng tài khoản thử, push `main`.

## Ghi chú triển khai (30/11, khác kế hoạch)
- Bài khoá học chỉ gửi ngày và câu trả lời, **không** gửi mã bài (`lesson_ref` bỏ khỏi bảng): ít dữ liệu hơn Q1.
- Tên RPC thật: `public.mcy_practice_entries_save|list|delete` (Edge `learner-practice`, JWT bắt buộc).
- "Bỏ qua" ở màn kết thúc Chút giữ lời "Không ghi gì": buổi vẫn lên tài khoản nhưng không có câu trả lời. "Bỏ qua" ở bài khoá học vẫn lưu là `skipped` (5 trạng thái riêng).
- Không có đồng ý dữ liệu sức khỏe: câu trả lời không được giữ sau phiên, nên màn đồng bộ giữ chữ cũ "chỉ trong phiên" và không hiện "Chỉ trên máy này" (chữ ★ đó hiện chưa có chỗ dùng; cần Owner quyết).
- Máy dùng chung: buổi một tài khoản đã gửi từ máy này không được mời đưa vào tài khoản khác (danh sách mã trên máy `mcy.practice.sent.v1`).
- Giữ 12 tháng: xóa dòng cũ khi lưu và khi đọc; tài khoản không mở app nữa thì dòng cũ còn đến khi có lịch xóa định kỳ (backlog).
- Chữ mới (công tắc đồng ý, mô tả ở màn đồng ý, hai câu báo kết quả xóa, dòng "Ứng dụng chưa ghi nhớ…", câu giữ 12 tháng trong privacy, bản tiếng Anh): Owner duyệt trong chat 30/11 ("Duyệt chữ mới").
- Owner quyết 30/11: nâng đồng ý dữ liệu sức khỏe lên `wellbeing-data-review-0.2` (migration `20261130030610_wellbeing_consent_0_2.sql`, có drift guard): đồng bộ buổi tập đòi 0.2; lưu check-in nhận 0.1 hoặc 0.2 để bản Android cũ không mất đồng bộ check-in; app hiện tại hỏi lại và ghi 0.2. Diễn tập PGlite 6/6.
- Owner quyết 30/11: giữ cửa sổ chặn lặp 10 phút mỗi mã ở X2b.

## Progress
- [x] 1 Mock + Owner duyệt Q1–Q6, chữ ★ (30/11)
- [x] 2 Migration + PGlite (diễn tập 5/5)
- [x] 3 Edge + test (5/5)
- [x] 4 Hàng chờ, gộp, nối màn (unit 9/9)
- [x] 5 Màn đồng bộ, câu hỏi, nút xoá, privacy 0.4 (Playwright `practice-sync` 7/7)
- [x] 6 Cổng, QC độc lập (không chặn; 7 mục nên sửa: 6 đã sửa, 1 cần Owner), gộp vào `main` cục bộ 30/11
- [x] 7 Staging 30/11 (Owner cho phép): 3 migration `20261130030511|030555|030610`, Edge `learner-practice` v1, đọc lại quyền PASS ([biên nhận](../../docs/status/receipts/2026-11-30-x2b-x3-staging.md)); ghi thử có trần 30/11 PASS (RPC tự hủy; đường Edge có JWT thật CHƯA CHẠY)
