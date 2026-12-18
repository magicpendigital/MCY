<!-- plan-template v1 -->
# Kế hoạch — Đồng bộ dữ liệu: "Lưu vào tài khoản" (bài đã lưu + nhật ký buổi)

> **ĐÃ ĐÓNG 18/12/2026** — Owner xác nhận "Đóng" trong chat ngày 18/12/2026 (dòng 20 PLAN.md). Chuyển từ `plans/active/`; nội dung giữ nguyên. Hai rủi ro QC mở ở §11 của kế hoạch này vẫn còn nguyên, chưa xử lý (Owner trả lời "Đóng" cho câu hỏi "Chấp nhận rủi ro để đóng?"). Phần chưa chạy thật xem [Lộ trình tổng thể](../active/2026-12-17-master-roadmap-to-launch.md).

Trạng thái: Owner duyệt Q1–Q6 ngày 30/11 ("Duyệt theo đề xuất") và bảng R2b ngày 30/11 ("Duyệt R2b"); bước 1–6 xong cục bộ 30/11 (backend + app, cổng R3 PASS, gộp `main` cục bộ); bước 7 áp staging 1/12 (migration `20261130173337`, Edge v2); đã push `origin/main` 1/12 (`ed3152c`), chờ Owner thử trên Preview. Lập **trước khi sửa code**; đây cũng là phiếu tiếp nhận (intake) theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md). Kiểm bằng `npm run check:plan plans/done/2026-11-30-dong-bo-du-lieu.md`. Khi xong, cập nhật `PLAN.md`.

## 1. Mục tiêu
Owner 30/11: "Đồng bộ dữ liệu." Đây là việc tiếp theo của trang [Tái cấu trúc 1.0](https://claude.ai/artifact/Uxw44YQsBvUdCFffPfPcHg#page-tai-cau-truc-1-0), theo bảng R2 "Hành trình · Cá nhân" (Owner duyệt 30/11). Owner quyết trong §9a của [báo cáo rà soát](../backlog/product-ux-review-2026-11-29.md): người học **tự chọn** đưa **bài đã lưu** và **nhật ký buổi** lên tài khoản. Bảng R0 xếp việc này vào R3.

Người cần nhất là chị Hạnh: học viên thường xuyên, có tài khoản, không muốn mất nhật ký khi đổi điện thoại.

Hiện trạng trên `main` (`8bf2fb8`):
- **Nhật ký buổi đã đồng bộ một phần nhờ X3** ([kế hoạch X3](../done/2026-11-30-x3-account-practice-sync.md), đã lên staging và `origin/main` ngày 30/11):
  - bảng `private.practice_entries`, Edge `learner-practice`, RPC `public.mcy_practice_entries_save|list|delete`;
  - lưu ngày, vùng, số bài đã xem trên tổng, số giây, câu trả lời sau buổi;
  - có hàng chờ khi mất mạng, câu hỏi một lần "Đưa {n} buổi…" và nút "Xóa nhịp tập trong tài khoản".
  - Điều kiện bật là đồng ý **dữ liệu sức khỏe** `wellbeing_data` 0.2, không phải một lựa chọn "Lưu vào tài khoản" riêng.
  - Không gửi mã bài, không gửi ghi chú tự do.
- **Bài đã lưu chưa đồng bộ.** `src/courses/lessonMemory.ts` (`mcy.lessonMemory.v1`) chỉ ở máy, tối đa 60 bài, và chưa ghi thời điểm lưu.

Kế hoạch này làm đúng bảng R2 bằng cách dùng lại X3, không xây song song:
1. một lựa chọn rõ "Lưu vào tài khoản", kèm bảng nói cái gì được lưu và cái gì không;
2. thêm đồng bộ bài đã lưu;
3. thẻ ở Hành trình › Tuần này, dòng ở Cá nhân › Riêng tư và dữ liệu, nút "Xóa dữ liệu đã lưu".

## 2. Tiêu chí xong
- Khách: Hành trình › Tuần này có chữ phụ "Tạo tài khoản để lưu". Không có gì lên máy chủ.
- Đã đăng nhập, chưa bật: Tuần này có thẻ "Bài đã lưu và nhật ký buổi đang chỉ ở máy này. Bật để không mất khi đổi máy." với nút "Xem cái gì được lưu".
  - Nút mở bảng (BottomSheet) "Lưu vào tài khoản", đúng chữ trên bảng R2.
  - Thẻ ẩn khi đã bật. Thẻ không hỏi lại mỗi lần mở: "Để sau" giấu thẻ 30 ngày (Q4).
- Bấm "Bật lưu vào tài khoản":
  - ghi lựa chọn lên máy chủ;
  - đưa lên theo lô, có dòng trạng thái "Đang lưu x/y";
  - lỗi mạng: giữ bản trên máy, có nút "Thử lại", màn kết thúc buổi không bị chặn.
- Máy B, cùng tài khoản, đã bật: bài đã lưu hiện đúng (tên bài, thời điểm lưu). Nhật ký buổi vẫn hiện như X3.
- Bỏ lưu một bài khi đang bật: bài cũng bỏ trên tài khoản; máy khác thấy sau lần mở tiếp.
- Cá nhân › Riêng tư và dữ liệu có dòng "Lưu vào tài khoản · Đang bật / Đang tắt".
  - Tắt: ngừng tải lên, bản trên máy còn nguyên.
  - "Xóa dữ liệu đã lưu" (hỏi lại) xóa bài đã lưu **và** nhật ký buổi trên máy chủ, không xóa trên máy.
- Máy chủ từ chối ghi khi lựa chọn đang tắt (kiểm trong RPC, mã `PT409`). Người khác không đọc, ghi hay xóa được dòng của mình (test tác nhân âm).
- Bảng mới `private.saved_lessons` và `private.account_sync_choice`:
  - RLS bật;
  - thu hồi mọi quyền của `PUBLIC`, `anon`, `authenticated`, `service_role` trên bảng, kể cả `TRUNCATE`;
  - RPC `security definer` với `search_path` rỗng, EXECUTE chỉ cho `service_role`, kiểm lại danh tính bên trong;
  - xóa tài khoản thì xóa dây chuyền.
- Cổng R3 xanh: `check:quick`, `npm test`, `check:ios15`, `build` + `test:sites`, tập dượt PGlite, test handler Edge, Playwright liên quan và spec mới.

## 3. Phạm vi sửa
- **Backend** (skill `mcy-supabase-rollout`; một migration cho mỗi thay đổi, chỉ mở rộng):
  - Một migration `supabase/migrations/20261130173337_account_sync.sql` (viết là `20261130120000`, đổi theo phiên bản từ xa 1/12), đã viết và tập dượt:
    - `private.account_sync_choice (user_id pk → auth.users on delete cascade, enabled, copy_version, changed_at)`;
    - `private.saved_lessons (user_id → auth.users on delete cascade, course_id, lesson_id, saved, changed_at, updated_at; khóa (user_id, course_id, lesson_id))`; mã theo mẫu `^[A-Za-z0-9_-]{1,40}$` (mã bài có dạng `04`, khóa học dạng `gentle`); `saved=false` là dấu bỏ lưu, giữ 90 ngày; ai ghi sau (theo giờ máy, giờ quá xa ở tương lai bị kẹp về now + 1 ngày) thì thắng; tối đa 200 bài đã lưu (`PT429`), 20 thay đổi mỗi lần gọi;
    - RPC chỉ `service_role`: `mcy_account_sync_get`, `mcy_account_sync_set`, `mcy_saved_lessons_put`, `mcy_saved_lessons_list`, `mcy_account_data_delete` (xóa bài đã lưu và nhật ký buổi; chạy được cả khi tắt hay không có đồng ý);
    - "Đang bật" = lựa chọn đã chọn; nếu chưa chọn thì bằng trạng thái đồng ý dữ liệu sức khỏe 0.2 (Q2). Tắt thì `saved_put` và ghi nhật ký trả `PT409 account_sync_off`; đọc và xóa vẫn được.
    - Drift guard cho `mcy_practice_entries_save`: chèn kiểm "lựa chọn bị tắt" ngay trước dòng kiểm đồng ý; điều kiện đồng ý `wellbeing_data` 0.2 giữ nguyên. Ai bật "Lưu vào tài khoản" mà từ chối dữ liệu sức khỏe thì chỉ bài đã lưu đi lên, nhật ký buổi ở lại máy.
  - Edge: thêm hành động `sync_get`, `sync_set`, `saved_put`, `saved_list`, `data_delete` vào `learner-practice` (đã viết, test handler). Tên hàm Edge giữ nguyên để tránh thêm một Edge và một biến JWT nữa. `delete_all` cũ của X3 giữ lại cho bản app cũ.
    - JWT bắt buộc; `user_id` lấy từ JWT; kiểm chặt đầu vào; thân yêu cầu tối đa 16 KB; mỗi lô tối đa 20 dòng.
- **App:**
  - `src/courses/lessonMemory.ts`: thêm `savedAt` cho mỗi bài lưu, đọc được dữ liệu cũ chưa có trường này.
  - `src/sync/accountSync.ts` (mới): lựa chọn, đưa lên theo lô, hàng chờ, gộp máy với tài khoản theo hợp tập hợp, bỏ lưu bằng dấu xóa có thời điểm, công tắc tắt nhanh.
  - `src/backend/learnerData.ts`: gọi Edge.
  - `src/screens/journey/`: thẻ Tuần này.
  - `src/screens/account/`: dòng ở Riêng tư và dữ liệu, bảng "Lưu vào tài khoản", nút "Xóa dữ liệu đã lưu".
  - `src/i18n/` (vi; en chỉ bản xem trước).
  - CSS trong `src/screens/*/styles/`.
- `public/privacy.html` 0.5: thêm bài đã lưu, lựa chọn "Lưu vào tài khoản", cách tắt và xóa.
- **Test:**
  - unit: gộp, dấu xóa, lô, dữ liệu cũ;
  - `tests/*-handler.test.mjs`;
  - `tests/account-sync-rehearsal.cjs` (PGlite): mọi tác nhân, lựa chọn tắt, trần, idempotent, quyền thực tế, drift guard;
  - Playwright `account-sync.spec.ts` với backend giả.
- Mức rủi ro cao nhất: **R3** theo [review matrix](../../.claude/skills/mcy-change-review/references/review-matrix.md), vì đây là lựa chọn dữ liệu (đồng ý), migration và RPC mới, sửa RPC đang chạy và dữ liệu cá nhân của người học.
- Thiết kế (cổng [mcy-design-gate](../../.claude/skills/mcy-design-gate/SKILL.md)): bảng [R2 Hành trình · Cá nhân](https://claude.ai/artifact/Uxw44YQsBvUdCFffPfPcHg#page-tai-cau-truc-1-0), điểm 2–4, Owner duyệt 30/11.
  - Rà soát R0 (UX, hiệu năng, bảo mật) cũng duyệt 30/11.
  - Bảng R2 **chưa vẽ** các trạng thái "Đang lưu x/y", lỗi mạng, lựa chọn đã tắt có dữ liệu trên máy chủ, và hỏi lại khi xóa. Bước 1 vẽ bổ sung các trạng thái này trên canvas để Owner duyệt trước khi viết mã: bảng [R2b · Lưu vào tài khoản: trạng thái bổ sung](https://claude.ai/artifact/Uxw44YQsBvUdCFffPfPcHg#artboard-R2b-Dong-bo-trang-thai) (Owner duyệt 30/11, "Duyệt R2b", gồm 3 chữ ở điểm 3: hỏi đồng ý dữ liệu sức khỏe khi thiếu).
- Hiện trạng: commit `8bf2fb8`, nhánh `claude/sync-plan`; không có tệp dở của người khác.
  - Phải giữ: khách không đổi gì; X3 vẫn chạy với người đã bật dữ liệu sức khỏe; check-in tài khoản (`save_my_checkin_for_current_user_with_current_consent`) giữ nguyên; nhật ký là của máy, đăng xuất vẫn giữ (Owner 29/11).

## 4. Cố ý không đụng
- Check-in khi còn là khách: vẫn chỉ ở máy này, đúng bảng R2.
- Tiến độ xem video (`progress`), "đã mở" và "lần trước" của bài: không đồng bộ ở lát này, vì không nằm trong danh sách bảng R2.
- AI và giảng viên: dữ liệu này không dùng cho AI và không chia sẻ với giảng viên. Không có RPC nào cho vai GV đọc.
- Thông báo "Đã lưu nhật ký vào tài khoản · 12 buổi đã lưu" (điểm 5 của R2) thuộc việc trung tâm thông báo riêng.
- Android/Play: không phát hành ở lát này.
- Không dùng `public.practice_runs`/`practice_reflections` (lý do như X3).

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| Hành trình › Tuần này | Thẻ đồng bộ / chữ phụ cho khách | Khách, người có tài khoản; nhịp tuần, chia sẻ nhịp tuần | spec mới + `discover-finder`, `share-card` |
| Nút lưu bài (Khám phá, khóa học) | Ghi `savedAt`; khi bật thì xếp hàng gửi lên | Mọi người; "Xóa" trên máy vẫn chạy | `discover-finder:167`, unit |
| Cá nhân › Riêng tư và dữ liệu | Dòng mới, bảng, nút xóa | Người đăng nhập; các công tắc đồng ý cũ | spec + `consent-policy`, `learner-ux:576` |
| X3 (`learner-practice`, `practice_entries`) | Thêm điều kiện ghi; thêm hành động Edge | Người đã bật dữ liệu sức khỏe | `practice-sync` 7/7, rehearsal X3 |
| Xóa tài khoản | Xóa dây chuyền 2 bảng mới | Mọi tài khoản | PGlite, `account-deletion` |
| Supabase staging | 1 migration, Edge cập nhật | Không ai khác | đọc lại quyền sau khi áp |
| privacy.html | 0.5 | Công khai | xem tay |
| iOS 15 (INC-001) | Mã mới phía app | Safari 15 | `check:ios15`; máy thật CHƯA CHẠY |

Xét: giao diện và trợ năng (bảng có nhãn, nút ≥ 44 px, giảm chuyển động), dữ liệu và schema, đồng ý, runtime bảo vệ (không đụng), build.

## 6. Bảo mật
- Bảng mới nằm trong schema `private` theo AGENTS.md. Client không chạm bảng hay RPC, chỉ đi qua Edge có JWT. Edge lấy `user_id` từ JWT, không lấy từ thân yêu cầu.
- Lựa chọn "Lưu vào tài khoản" được kiểm ở ranh giới ghi trong RPC, không chỉ trong app. Tắt thì mọi lệnh ghi trả `PT409`; đọc và xóa vẫn được, để người dùng luôn xóa được dữ liệu của mình.
- Đầu vào: mã bài và mã khóa theo mẫu; `saved_at` không vượt quá hiện tại cộng 1 ngày; tối đa 20 dòng mỗi lô và 200 bài mỗi người.
- Không ghi log thân yêu cầu, không lưu IP. Không có thư viện mới.
- Test tác nhân âm: không JWT → 401; JWT người A đọc, ghi hay xóa dữ liệu B → không thấy hoặc bị từ chối; gọi thẳng bảng hay RPC bằng `anon`/`authenticated` → bị từ chối.

## 7. Hoàn tác
- Tắt nhanh trong app: `ACCOUNT_SYNC_ENABLED = false` trong `src/sync/accountSync.ts`. Thẻ, bảng và dòng ẩn; app trở về chỉ lưu trên máy; X3 chạy như hôm nay.
- Máy chủ: bỏ hành động mới khỏi Edge (deploy bản trước). Bảng giữ nguyên; xóa bảng cần migration mới có Owner duyệt.
- Sửa RPC X3 có drift guard và có migration ngược trả lại điều kiện cũ, chuẩn bị sẵn và tập dượt trong PGlite.

## 8. Các bước
| Bước | Nội dung | Ai làm (agent/mca) | Cỡ |
|---|---|---|---|
| 1 | Vẽ bổ sung trạng thái còn thiếu trên canvas (đang lưu x/y, lỗi mạng, đã tắt, hỏi lại khi xóa); Owner duyệt Q1–Q6 | agent, Owner | S |
| 2 | Migration + tập dượt PGlite | agent, skill `mcy-supabase-rollout` | M |
| 3 | Edge (hành động mới) + test handler | agent | M |
| 4 | `lessonMemory` thêm `savedAt`; `accountSync` (lô, hàng chờ, gộp, dấu xóa) + unit | agent | L |
| 5 | Thẻ Tuần này, bảng, dòng Cá nhân, nút xóa, privacy 0.5, Playwright | agent | M |
| 6 | Cổng R3, QC độc lập, gộp `main` cục bộ | agent | M |
| 7 | Áp migration, deploy Edge lên staging, đọc lại quyền, biên nhận | agent khi Owner cho phép | S |

## 9. Cách thử
1. Mở app khi chưa đăng nhập → Hành trình: có chữ "Tạo tài khoản để lưu".
2. Đăng nhập trên máy A, lưu 2 bài ở Khám phá → Hành trình: có thẻ "đang chỉ ở máy này" → "Xem cái gì được lưu" → đọc bảng → "Bật lưu vào tài khoản": thấy "Đang lưu…" rồi xong; thẻ biến mất.
3. Đăng nhập cùng tài khoản ở máy B (hoặc cửa sổ ẩn danh): Khám phá có 2 bài đã lưu.
4. Máy A: Cá nhân › Riêng tư và dữ liệu → tắt "Lưu vào tài khoản" → lưu thêm 1 bài → máy B không có bài đó; máy A vẫn còn đủ.
5. Bật lại → "Xóa dữ liệu đã lưu" → máy B không còn bài nào, không còn buổi nào; máy A vẫn còn.

## 10. Lệnh kiểm
- `npm run check:quick`, `npm test`, `npm run check:ios15`, `npm run build`, `npm run test:sites`
- Tập dượt PGlite `account-sync-rehearsal` và rehearsal X3; test handler Edge
- Playwright (`MCY_PLAYWRIGHT_CHANNEL=msedge`, `--timeout=90000`): `account-sync` (mới), `practice-sync`, `discover-finder`, `guest-journal`, `share-card`, `consent-policy`, `account-deletion`, `learner-ux`
- Sau khi áp lên staging: đọc lại quyền thực tế của `anon`/`authenticated`/`service_role` (gồm `TRUNCATE`, `PUBLIC`), `security definer`, `search_path`, EXECUTE; một lần ghi/đọc/xóa thật có trần bằng tài khoản thử (cần Owner cho phép)

## 11. Rủi ro còn lại
- Đã hỏng sẵn trước lát này ([backlog K0](../backlog/2026-11-30-k0-phat-sinh.md)): 8 test `learner-write-review` vấp vào yêu cầu `/functions/v1/learner-practice` mà X3 thêm vào. Bước 6 sửa phía test (mock thêm Edge này), không làm yếu điều kiện kiểm. Test sẵn có của X3 là `learner-sync-rehearsal.cjs`; rehearsal mới sẽ chạy cùng nó.
- HV-03 (người đăng nhập xong chuỗi Chút bị đưa sang màn đồng bộ, mất thẻ tuần và nút chia sẻ) nằm ngay cạnh lát này. Đề xuất sửa luôn ở bước 5: chữ của màn đồng bộ đi vào màn kết thúc. Nếu Owner muốn tách thành việc riêng thì nói ở Q6.
- Playwright dùng backend giả nên không chứng minh RLS, JWT hay lựa chọn thật. Phải đọc lại quyền và thử thật trên staging.
- Gộp bài đã lưu giữa hai máy dùng thời điểm của máy. Đồng hồ máy sai có thể làm một lần bỏ lưu bị "sống lại"; máy chủ chỉ chặn thời điểm ở tương lai xa.
- Theo Q2, người đã bật đồng ý dữ liệu sức khỏe qua X3 mà chưa chọn gì được coi là đang bật, nên khi bản app mới chạy, bài đã lưu của họ sẽ đi lên tài khoản mà họ chưa thấy bảng "cái gì được lưu". Cách xử lý (không đổi máy chủ): app chỉ gửi bài đã lưu sau khi người học tự bấm bật (lựa chọn đã chọn rõ); nhật ký buổi của họ vẫn đồng bộ như X3 cho tới khi họ tắt. **Owner quyết 1/12 ("Giữ như R2b"):** nhóm X3 không thấy thẻ (thay câu cũ "nhóm X3 vẫn thấy thẻ R2 như mọi người"); bài đã lưu của họ chỉ lên tài khoản khi họ bật ở Cá nhân › Quyền riêng tư và đồng ý. Mã đã làm đúng như vậy, không cần sửa.
- QC độc lập (1/12) tìm 9 điểm; đã sửa 8 (có test unit cho từng điểm). Còn lại:
  - Bỏ lưu một bài trong lúc đang tắt (thay đổi chỉ ở máy) rồi bật lại: bài đó có thể "quay lại" từ tài khoản khi gộp. Theo Q5 không gửi gì khi tắt, nên chấp nhận và báo Owner.
  - Máy dùng chung: danh sách bài đã lưu và nhật ký trên máy thuộc tài khoản đầu tiên bật đồng bộ ở máy đó. Tài khoản thứ hai bật được, nhưng app không gửi danh sách của máy lên tài khoản thứ hai và không gộp bài của tài khoản thứ hai vào máy (tránh trộn dữ liệu hai người).
  - Lô bị máy chủ từ chối (400 sai dạng, 429 quá 200 bài) hiện chữ lỗi chung của R2b ("…vì mất mạng"), không đúng hẳn trường hợp này. Cần Owner duyệt chữ riêng nếu muốn.
- Air1 Ultra (máy yếu): lô 20 dòng chưa đo trên máy thật (R0 ghi "cần đo").
- iPhone iOS 15 thật chưa kiểm.

## 12. Cần duyệt
**Owner duyệt 30/11 ("Duyệt theo đề xuất"): Q1–Q6 theo đề xuất, gồm cả chữ nháp ở Q6.** HV-03 sửa luôn ở bước 5 (Owner không tách). **Owner duyệt bảng R2b 30/11 ("Duyệt R2b").** Còn chờ: các thao tác ra ngoài ở dòng cuối.

- **Q1. Ghi chú tự do trong nhật ký.** Bảng R2 ghi "Nhật ký buổi: bài, thời lượng, cảm nhận, ghi chú của bạn", nhưng X3 (Owner duyệt Q1 cùng ngày) **không** gửi ghi chú tự do và không gửi mã bài.
  - Đề xuất: giữ như X3 (không ghi chú, không mã bài) và sửa chữ bảng thành "Nhật ký buổi: ngày, vùng, thời lượng, cảm nhận của bạn". Ít dữ liệu nhạy cảm hơn.
  - Nếu Owner muốn gửi ghi chú: cần thêm cột, giới hạn độ dài và một lần rà soát dữ liệu sức khỏe nữa.
- **Q2. Một lựa chọn hay hai?** Hiện nhật ký buổi đi lên khi bật **đồng ý dữ liệu sức khỏe**; bảng R2 nói về một lựa chọn "Lưu vào tài khoản".
  - Đề xuất: "Lưu vào tài khoản" là một lựa chọn riêng, bao cả bài đã lưu và nhật ký buổi.
    - Bật nó thì vẫn hỏi đồng ý dữ liệu sức khỏe nếu chưa có, vì cảm nhận là dữ liệu sức khỏe tự kể.
    - Người đã bật dữ liệu sức khỏe qua X3 được coi là đã bật, nên không mất đồng bộ.
    - Tắt "Lưu vào tài khoản" thì ngừng gửi cả hai loại.
- **Q3. "Xóa dữ liệu đã lưu"** xóa cả bài đã lưu lẫn nhật ký buổi trên máy chủ, không xóa trên máy.
  - Đề xuất: đặt ở Cá nhân › Riêng tư và dữ liệu, có hỏi lại.
  - Nút "Xóa nhịp tập trong tài khoản" của X3 gộp vào nút này để chỉ còn một chỗ xóa.
- **Q4. "Để sau".** Đề xuất: giấu thẻ 30 ngày trên máy này, rồi hiện lại một lần; bảng R2 nói "không hỏi lại mỗi lần mở".
- **Q5. Bỏ lưu bài.** Đề xuất: khi đang bật, bỏ lưu ở máy nào thì bỏ trên tài khoản và mọi máy. Khi đã tắt, chỉ bỏ trên máy.
- **Q6. Chữ mới chưa có trên bảng (nháp, cần Owner chốt):**
  - Đang lưu: "Đang lưu {x}/{y}…"
  - Lỗi mạng: "Chưa lưu được vì mất mạng. Bản trên máy vẫn còn." · nút "Thử lại"
  - Xong: "Đã lưu vào tài khoản."
  - Hỏi lại khi xóa: "Xóa bài đã lưu và nhật ký buổi trong tài khoản? Bản trên máy này vẫn còn. Không hoàn tác được." · "Xóa" / "Thôi"
  - Dòng Cá nhân khi tắt: "Lưu vào tài khoản · Đang tắt"
- Thao tác ra ngoài, mỗi thứ cần Owner yêu cầu riêng: áp migration lên `mcy-staging`, deploy Edge `learner-practice`, một lần thử ghi thật có trần, push `main`.

## Progress
- [x] 1 Vẽ bổ sung trạng thái (bảng R2b, Owner duyệt 30/11) + Owner duyệt Q1–Q6 (30/11)
- [x] 2 Migration + PGlite (30/11: `tests/account-sync-rehearsal.cjs` 6/6 PASS; X3 `learner-sync-rehearsal` 6/6 PASS; chưa áp staging)
- [x] 3 Edge + test (30/11: `tests/learner-practice-handler.test.mjs` 8/8 PASS; chưa deploy)
- [x] 4 lessonMemory + accountSync + unit (30/11: `tests/account-sync.test.mjs` PASS)
- [x] 5 Màn, privacy 0.5, Playwright (30/11: thẻ Hành trình, bảng, dòng Cá nhân, nút xóa, HV-03 ở màn kết thúc; `account-sync.spec.ts` 7/7)
- [x] 6 Cổng (30/11: `npm test`, `check:ios15`, `build`, `test:sites`, rehearsal 6/6, Playwright 8 spec 79/79 + `learner-write-review` 15/15); QC độc lập 1/12: 9 điểm, sửa 8, chạy lại unit 16/16, `npm test`, `check:ios15`, `test:sites`, Playwright 29/29 PASS; gộp `main` cục bộ
- [x] 7 Staging (Owner 1/12 "Áp lên staging"): migration `20261130173337`, Edge `learner-practice` v2, đọc lại quyền PASS, 401 không token; [biên nhận](../../docs/status/receipts/2026-12-01-account-sync-staging.md). Gọi thật có đăng nhập CHƯA CHẠY.
