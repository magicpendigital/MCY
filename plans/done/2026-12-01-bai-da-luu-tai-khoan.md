<!-- plan-template v1 -->
# Kế hoạch — Bài đã lưu: khách lưu trên máy, đăng nhập lưu theo tài khoản (R2c)

Trạng thái: xong, Owner xác nhận ứng dụng chạy đúng mô tả 1/12 (Owner 1/12: Q1–Q6 "Duyệt theo đề xuất", bảng R2c "Ruyệt R2c" kèm hai yêu cầu). Phân tích và chẩn đoán: [plans/backlog/2026-12-01-bai-da-luu-theo-tai-khoan.md](../backlog/2026-12-01-bai-da-luu-theo-tai-khoan.md). Kiểm bằng `npm run check:plan plans/done/2026-12-01-bai-da-luu-tai-khoan.md`.

## 1. Mục tiêu
Owner thử 1/12 trên Preview: đăng nhập ở trình duyệt khác không thấy bài đã lưu, Khám phá chỉ nói "trên máy này". Owner quyết: khách lưu trên máy; đã đăng nhập thì bài đã lưu luôn theo tài khoản, không còn bước Bật/Tắt (Q1–Q6). Bảng R2c duyệt 1/12 với hai yêu cầu: (1) không có chữ hay mục nào làm app trông chưa hoàn thiện; (2) đủ 60 bài thì không lưu thêm, báo "Đã đủ 60 bài" và kèm gợi ý bài có thể bỏ (lâu chưa mở lại, lưu từ lâu).

## 2. Tiêu chí xong
- Đã đăng nhập: lưu/bỏ lưu ghi vào tài khoản ngay; trình duyệt khác cùng tài khoản thấy cùng danh sách sau khi mở app (không cần bấm Bật).
- Khách có bài rồi đăng nhập: bài khách tự gộp vào tài khoản một lần, báo "Đã thêm n bài lưu trên máy này vào tài khoản" (~4 giây, `role="status"`); không có bài khách thì không báo.
- Đăng xuất: hỏi "Đăng xuất?" như bảng màn 8; sau đăng xuất máy không còn hiện bài của tài khoản, chỉ danh sách khách.
- Khám phá: khách "Bài đã lưu trên máy này" + "Tạo tài khoản để giữ khi đổi máy"; đã đăng nhập "Bài đã lưu" + "trong tài khoản h***@…", 3 bài mới nhất, "Xem tất cả (n)". Không còn "Chỉ lưu trên thiết bị này, không gửi đi".
- Hành trình có dòng "Bài đã lưu (n)" (ẩn khi 0) mở màn danh sách đầy đủ; thẻ "Lưu vào tài khoản" và dòng ở Cá nhân không còn.
- Màn danh sách: bỏ lưu có "Hoàn tác"; mất mạng có câu báo và nhãn "chờ gửi"; trống có "Chưa có bài đã lưu" + "Xem bài ở Khám phá".
- Đủ 60 bài: sheet "Đã đủ 60 bài" với tối đa 3 gợi ý; bỏ một bài trong sheet thì bài vừa chọn được lưu ngay và sheet đóng; "Xem cả 60 bài" mở màn danh sách.
- Máy chủ: `mcy_saved_lessons_put` chỉ cần tài khoản đã xác thực; nhật ký buổi vẫn cần đồng ý sức khỏe 0.2; quyền hiệu lực không đổi (PGlite).
- `npm run check:quick`, `npm run test:unit`, `npm run check:ios15`, spec Playwright liên quan PASS.

## 3. Phạm vi sửa
- Learner app: `src/courses/lessonMemory.ts`, `src/courses/DiscoverScreen.tsx`, `src/courses/CourseDetailScreen.tsx`, `src/JourneyScreen.tsx`, `src/Prototype.tsx` (một route và một component gắn ở gốc), `src/screens/account/ProfileScreen.tsx`, `src/screens/account/AccountDetailScreen.tsx`, `src/screens/chut/PracticeWeek.tsx`, `src/chut/usePracticeSync.ts`, `src/sync/` (viết lại), CSS trong `src/sync/styles/`.
- Backend: một migration mới trong `supabase/migrations/` (chưa áp). Edge `learner-practice` giữ nguyên.
- Tests: `tests/account-sync.test.mjs`, `tests/account-sync.spec.ts`, rehearsal PGlite mới cho migration.
- Mức rủi ro cao nhất: R3 theo [review matrix](../.claude/skills/mcy-change-review/references/review-matrix.md), vì đổi ranh giới ghi dữ liệu người học trên máy chủ (bỏ điều kiện lựa chọn ở RPC) và cách lưu dữ liệu tài khoản trên máy.
- Thiết kế (cổng [mcy-design-gate](../.claude/skills/mcy-design-gate/SKILL.md)): bảng [R2c](https://claude.ai/artifact/Uxw44YQsBvUdCFffPfPcHg#artboard-R2c-Bai-da-luu-tai-khoan) và rà soát [R2c-Danh-gia](https://claude.ai/artifact/Uxw44YQsBvUdCFffPfPcHg#artboard-R2c-Danh-gia), Owner duyệt 1/12.
- Hiện trạng: commit `faaa739` trên `claude/sync-plan`, không có tệp đang dở của người khác; giữ: nhật ký buổi X3 (đồng ý sức khỏe 0.2, lời mời X3), "Xóa dữ liệu đã lưu", xóa tài khoản, lịch sử "đã mở" và tiến độ xem trên máy.

## 4. Cố ý không đụng
- Edge `learner-practice`: hành động `sync_get`/`sync_set` vẫn còn; app không gọi nữa; `sync_set` bị máy chủ từ chối sau migration. Không cần deploy Edge.
- Bảng `private.account_sync_choice`: giữ (trống) vì Edge `sync_get` còn đọc; bỏ hẳn ở đợt dọn sau.
- Nhật ký buổi X3, lời mời X3, đồng ý sức khỏe: không đổi.
- "Đã mở"/tiến độ xem (`opened`, `last`, `progress`) vẫn theo máy, không theo tài khoản.
- `privacy.html`: đổi sang 0.6 cần chữ Owner duyệt và kiểm xem có buộc mọi người đồng ý lại không; để thành việc riêng (mục 12).

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| Nút "Lưu bài này" ở bài khóa học | đủ 60 bài thì mở sheet thay vì lặng lẽ xóa bài cũ; chữ khi đã đăng nhập | khách và học viên | spec Playwright + unit |
| Khám phá › Bài đã lưu | chữ, 3 bài, "Xem tất cả" | mọi người | spec `discover-finder`, `account-sync` |
| Hành trình | bỏ thẻ R2b, thêm dòng | mọi người | spec `account-sync` |
| Cá nhân | bỏ dòng "Lưu vào tài khoản", thêm sheet "Đăng xuất?" | học viên đã đăng nhập | spec |
| Đăng nhập / đăng xuất | gộp bài khách, xóa bản đệm tài khoản | máy dùng chung | unit + spec |
| `private.mcy_saved_lessons_put`, `mcy_practice_entries_save` | bỏ điều kiện lựa chọn | Edge `learner-practice` | PGlite rehearsal |
| iOS 15 (INC-001) | CSS/JS mới | iPhone cũ | `check:ios15` |

## 6. Bảo mật
- Định danh vẫn lấy từ JWT trong Edge; RPC giữ `security definer`, `search_path` rỗng, EXECUTE chỉ `service_role`; thử âm anon/authenticated trong PGlite.
- Bản đệm tài khoản trên máy tách khóa theo tài khoản, xóa khi đăng xuất. Hàng chờ chưa gửi (chỉ mã bài) giữ lại để không mất thay đổi; không hiện cho người sau.
- Email che bớt lấy từ phiên hiện tại, không lưu thêm, không gửi đi.
- Gợi ý bỏ bài chỉ tính trên máy, không gửi đi.

## 7. Hoàn tác
- App: `ACCOUNT_SYNC_ENABLED = false` → bài đã lưu chỉ trên máy như trước R3 (khách và đã đăng nhập dùng chung danh sách khách).
- Máy chủ: migration có đoạn hoàn tác trong rehearsal (khôi phục hàm cũ và đoạn kiểm trong writer); bảng giữ nguyên nên không mất dữ liệu.

## 8. Các bước
| Bước | Nội dung | Ai làm (agent/mca) | Cỡ |
|---|---|---|---|
| 1 | Migration + rehearsal PGlite | agent | M |
| 2 | `lessonMemory` theo phạm vi khách/tài khoản, giới hạn 60, gợi ý bỏ | agent | M |
| 3 | `accountSync` gọn lại; hiệu ứng ở gốc app: kéo, gộp, đăng xuất | agent | M |
| 4 | Giao diện: Khám phá, danh sách, Hành trình, sheet 60 bài, báo gộp, Đăng xuất? | agent | L |
| 5 | Tests và cổng R3 | agent | M |

## 9. Cách thử
1. Chưa đăng nhập: lưu 2 bài → Khám phá hiện "Bài đã lưu trên máy này".
2. Đăng nhập → thấy báo "Đã thêm 2 bài lưu trên máy này vào tài khoản"; Khám phá hiện "trong tài khoản h***@…".
3. Mở trình duyệt ẩn danh, đăng nhập cùng tài khoản → thấy cùng các bài (Khám phá và Hành trình › Bài đã lưu).
4. Bỏ lưu một bài ở danh sách → có "Hoàn tác"; trình duyệt kia mở lại app thì bài đó cũng mất.
5. Cá nhân › Đăng xuất → hỏi "Đăng xuất?"; sau đó Khám phá không còn bài của tài khoản.

## 10. Lệnh kiểm
- `npm run check:quick`
- `npm run test:unit` (gồm rehearsal PGlite mới và `account-sync.test.mjs`)
- `npm run check:ios15`
- Playwright: `tests/account-sync.spec.ts`, `tests/discover-finder.spec.ts`, phần liên quan của `tests/learner-ux.spec.ts`
- Áp migration lên mcy-staging và thử thật hai trình duyệt: CHƯA CHẠY cho tới khi Owner yêu cầu.

## 11. Rủi ro còn lại
- Gộp khi tài khoản đã gần 60 bài: gộp tới 60, bài khách thừa ở lại máy (hiện lại khi đăng xuất), không báo riêng; Owner cần biết.
- Đăng nhập lúc mất mạng trên máy mới: chưa biết số bài trong tài khoản, nên giới hạn 60 tính theo bản đệm; máy chủ vẫn chặn ở 200.
- `privacy.html` vẫn ở 0.5 (nói lưu vào tài khoản là lựa chọn) cho tới khi Owner duyệt chữ 0.6.

## 12. Cần duyệt
- Áp migration lên mcy-staging (Owner yêu cầu trong lượt riêng).
- Push `origin/main` (Owner yêu cầu trong lượt riêng).
- Chữ `privacy.html` 0.6 và có buộc đồng ý lại hay không.

## Progress
- [x] 1 Migration + rehearsal (PGlite 4/4, R3 rehearsal 6/6, 1/12)
- [x] 2 lessonMemory (phạm vi khách/tài khoản, giới hạn 60, gợi ý bỏ lưu)
- [x] 3 accountSync + hiệu ứng gốc (`SavedLessonsSync`: gộp Q1 một lần, đăng xuất Q2)
- [x] 4 Giao diện theo R2c (Khám phá, màn "Bài đã lưu", Hành trình, tấm "Đã đủ 60 bài", hỏi trước khi đăng xuất; bỏ thẻ R2b và dòng Cá nhân)
- [x] 5 Tests và cổng (check:quick, test:unit, check:ios15, Playwright 8 tệp; 1/12)
- [x] 6 Áp migration mcy-staging (`20261201044104`, [biên nhận](../../docs/status/receipts/2026-12-01-saved-lessons-staging.md)) và push `origin/main` (Owner "Áp staging rồi push", 1/12)
- [x] 7 Owner thử trên Preview và xác nhận 1/12; kế hoạch chuyển sang plans/done
