<!-- plan-template v1 -->
# Kế hoạch — Thỏa thuận hình ảnh giảng viên khi kích hoạt lời mời

Trạng thái: chữ 0.1, phần B không bắt buộc và thiết kế màn hình (bảng TM1–TM7 trên bảng thiết kế) đã được Owner duyệt trong chat 21/12/2026, cùng trả lời 9 câu của TM7 (mục 13); cổng thiết kế đã qua, được bắt đầu viết mã cục bộ (không áp migration, không triển khai Edge, cờ tắt); chưa sửa code. Lập **trước khi sửa code**; đây cũng là phiếu tiếp nhận (intake) theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md). Kiểm bằng `npm run check:plan plans/active/2026-12-20-teacher-media-agreement.md`. Khi xong, cập nhật `PLAN.md`.

## 1. Mục tiêu
Khi giảng viên bấm lời mời qua email, đăng nhập và qua hai bước, hiện nay tài khoản được kích hoạt im lặng và không có bản ghi đồng ý cho Một chút yoga dùng hình ảnh (kiểm ngày 20/12/2026, từ mã nguồn). Thêm một màn đồng ý có phiên bản, ghi lại phía máy chủ, gồm phần A (hiện bài học và tên/ảnh/hình/giọng trong app cho học viên, bắt buộc để kích hoạt) và phần B (giới thiệu, truyền thông; không bắt buộc, rút riêng được). Nguồn: yêu cầu của Owner trong chat 20/12/2026 ("Cần có nội dung giảng viên đồng ý cho phép Một chút yoga sử dụng hình ảnh cho mục đích truyền thông và hiển thị khóa học tới học viên trên MCY"). Chữ đề xuất: [bản nháp](../../docs/release/drafts/teacher-media-agreement-0.1-draft.vi.md).

## 2. Tiêu chí xong
- Giảng viên mới không kích hoạt được nếu chưa đồng ý phần A của phiên bản hiện hành; máy chủ chặn, không chỉ giao diện.
- Mỗi lần đồng ý/rút ghi một dòng chỉ-thêm với phiên bản, mã băm văn bản, thời điểm, từng phần, nguồn; kiểm toán có sự kiện tương ứng.
- Giảng viên đang hoạt động được hỏi một lần; chưa đồng ý thì không soạn/xuất bản mới, nội dung đã hiện giữ nguyên.
- Giảng viên rút phần B (hoặc A) được; có chữ trung thực về giới hạn của việc gỡ.
- `check:quick`, `test:unit`, bản diễn tập PGlite, spec Playwright mới, `check:ios15` xanh.

## 3. Phạm vi sửa
- Vùng Staff (`src/staff/`), Backend (`supabase/migrations/` một migration mới, `supabase/functions/_shared/`), Tests, Docs. Không đụng vùng Learner app, không đụng tệp runtime được bảo vệ.
- Mức rủi ro cao nhất: R3 theo [review matrix](../../.claude/skills/mcy-change-review/references/review-matrix.md), vì có migration, đồng ý, danh tính/vai trò.
- Thiết kế (cổng [mcy-design-gate](../../.claude/skills/mcy-design-gate/SKILL.md)): **chưa có, vẽ trước** trên bảng thiết kế; chờ Owner duyệt chữ và màn hình.
- Hiện trạng: commit `5540e9b`; tệp đang dở của người khác: không; hành vi cần giữ: kích hoạt lời mời hiện tại, cổng hai bước (B10), đồng ý ảnh chân dung và chứng chỉ theo từng tính năng.

## 4. Cố ý không đụng
- Đồng ý ảnh chân dung (`teacher-portrait-2026-12-03`) và chứng chỉ: giữ nguyên, vẫn là đồng ý riêng theo tính năng.
- `public/privacy.html`, `terms.html`: chỉ soạn chữ đề xuất; sửa bản công khai cần Owner ra lệnh riêng.
- Nội dung đã xuất bản cho học viên: giữ nguyên khi giảng viên cũ chưa đồng ý.

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| `teacher.tsx` (sau đăng nhập, hai bước) | màn đồng ý trước `accept_invite` | giảng viên mới và cũ; cổng hai bước | spec Playwright mới, spec teacher hiện có |
| `mcy_teacher_accept_own_invite` | yêu cầu phiên bản hiện hành (vá tại chỗ có chống trôi) | kích hoạt lời mời | diễn tập PGlite |
| bảng ghi đồng ý mới (`private`) | chỉ thêm, RLS bật, không quyền client | Owner xem tình trạng, không sửa | kiểm quyền hiệu lực |
| email mời (`invite.html`, `teacherInviteEmail.ts`) | thêm một dòng báo trước | nhận mail | chạy mẫu |
| Owner `TeacherInvitePanel` | chữ báo trước | Owner | spec Owner |

Xét: giao diện/trợ năng (màn đọc được, nút ≥44px, iOS 15), dữ liệu/schema, danh tính/đồng ý, nội dung công khai.

## 6. Bảo mật
- Ghi đồng ý chỉ qua RPC `service_role`, kiểm danh tính bên trong, `search_path` rỗng, PT409 khi phiên bản cũ (không dùng 40001).
- Không đưa email/tên thật của giảng viên hay Owner vào repo công khai; ví dụ trong test dùng dữ liệu giả.
- Bản ghi đồng ý không xoá được từ client; rút lại là dòng mới.

## 7. Hoàn tác
- Cờ máy chủ (mặc định tắt) quyết định có bắt buộc màn đồng ý hay không; tắt cờ trở về kích hoạt cũ. Dữ liệu đã ghi giữ nguyên. Migration chưa áp lên đâu cho tới khi Owner ra lệnh.

## 8. Các bước
| Bước | Nội dung | Ai làm (agent/mca) | Cỡ |
|---|---|---|---|
| 1 | Owner duyệt chữ và màn hình trên bảng thiết kế (cổng thiết kế) | Owner + Sonnet (mockup) | S |
| 2 | Migration + RPC + chặn kích hoạt, diễn tập PGlite | Opus 5.5 | L |
| 3 | Edge action ghi/đọc/rút, hằng số phiên bản dùng chung | Opus 5.5 | M |
| 4 | Màn đồng ý + trạng thái trong "Cá nhân" + khoá soạn/xuất bản khi chưa đồng ý | Sonnet 5.5 | M |
| 5 | Chữ trong email mời, panel Owner; soạn sẵn chữ cho privacy mục 9 và terms mục 4 (không sửa bản công khai) | Sonnet 5.5 | S |
| 6 | Kiểm, đánh giá an ninh (một vòng độc lập) | Sonnet 5.5 / Opus | M |

## 9. Cách thử
1. Owner mời một địa chỉ thử; mở link; đăng nhập và qua hai bước; thấy màn đồng ý; chưa chọn A thì nút "Đồng ý" tắt.
2. Chọn A (bỏ B): vào được không gian; "Cá nhân" hiện đã đồng ý A, chưa đồng ý B.
3. Rút B: có dòng mới ghi rút; chữ giải thích giới hạn hiện ra.
4. Đăng nhập giảng viên cũ: được hỏi một lần; chưa đồng ý thì không xuất bản mới.

## 10. Lệnh kiểm
- `npm run check:quick`, `npm run test:unit`, `npm run check:ios15`
- Diễn tập PGlite của migration mới; spec Playwright mới, chạy từng tệp (msedge, `--timeout=90000 --workers=1`).
- CHƯA CHẠY: kiểm trên Supabase thật và trên thiết bị thật.

## 11. Rủi ro còn lại
- Chữ đồng ý chưa được người có chuyên môn pháp lý đọc; không phải tư vấn pháp lý. Cần Owner quyết có thuê đọc không (bước 1).
- Bằng chứng giảng viên đã đồng ý trước đây (tài khoản đã kích hoạt) không tồn tại; giảng viên cũ phải đồng ý lại.
- Việc gỡ hình đã đăng trên mạng xã hội/cửa hàng không bảo đảm được hoàn toàn.

## 12. Cần duyệt
- Chữ của bản nháp 0.1 và việc phần B không bắt buộc.
- Giảng viên đang hoạt động đồng ý một lần; có tạm dừng xuất bản mới trước khi đồng ý hay không.
- Duyệt thiết kế màn hình trên bảng thiết kế (cổng thiết kế): đã duyệt 21/12 (mục 13).
- Sửa `privacy.html` mục 9 và `terms.html` mục 4: cần lệnh riêng của Owner.
- Áp migration, triển khai Edge, bật cờ: mỗi việc cần lệnh riêng của Owner.

## Progress
- [x] 1 Owner duyệt chữ (xong 21/12) và màn hình (xong 21/12, mục 13)
- [x] 2 Migration và diễn tập (21/12, bản nháp cục bộ `20261221100000_teacher_media_agreement.sql`, CHƯA áp; sửa theo đánh giá bảo mật 21/12: một khoá theo người, mã băm chữ, dòng rút trung thực, dòng thư theo công tắc; PGlite PASS 11/11)
- [x] 3 Edge và hằng số (21/12, `_shared/teacherMediaAgreement.ts` + `teacherMediaAgreementContract.ts`, CHƯA triển khai; API ở mục 14)
- [x] 4 Màn đồng ý (21/12, cục bộ, sau cờ máy chủ: màn đầy đủ, thẻ "Cá nhân", banner chỉ đọc, thẻ chờ, huy hiệu Owner; Playwright 14/14; 21/12 sau đánh giá độc lập: thẻ needs_reagree hiện đúng A/B máy chủ giữ, lỗi đọc trạng thái có "Thử lại" và giới hạn thời gian, aria-disabled thay disabled, chữ rút phần A trung thực, 409 agreement_text_changed xử lý như stale, rút A luôn nhận 200, Playwright 24/24; CHƯA thử TalkBack/VoiceOver/iOS 15 thật)
- [x] 5 Email và panel (21/12, cục bộ: dòng đã duyệt trong thư Edge `teacherInviteEmail.ts`, CHƯA triển khai; `TeacherInvitePanel` không đổi vì TM5/TM6 không chỉ định chữ; `supabase/templates/invite.html` không đổi, vì là mẫu Auth chung không có 3 bước)
- [x] 2b Chặn ghi phía máy chủ, người đã thôi dạy, hợp đồng hook (21/12, cục bộ, nhánh `claude/tma-server-guard`, CHƯA áp/triển khai; PGlite PASS 15/15; test Edge `tests/teacher-media-agreement-guard.test.mjs` 10/10; mục 14-15)
- [ ] 6 Kiểm và đánh giá

## 13. Quyết định của Owner về thiết kế (chat 21/12/2026)
Owner viết: "Duyệt thiết kế", rồi trả lời 9 câu cuối bảng TM7. Dưới đây ghi lại đúng lời Owner và điều đề xuất của TM7 mà Owner chấp nhận; không thêm điều Owner chưa nói.
| Câu | Chủ đề | Owner trả lời | Đề xuất của TM7 được áp dụng |
|---|---|---|---|
| 1 | Tên mục "Cá nhân" | Theo đề xuất | Thêm mục "Cá nhân" vào thanh bên giảng viên như TM4; giữ nguyên chữ đã duyệt |
| 2 | Lời mời mới bấm "Để sau" | Theo đề xuất | Không kích hoạt thiếu phần A, lời mời hết hạn sau 72 giờ; Owner mời lại khi cần, chưa làm gia hạn tự động |
| 3 | Giảng viên đang hoạt động bấm "Để sau" | Theo đề xuất | Hiện lại màn đầy đủ ở mỗi lần đăng nhập (sau hai bước) cho tới khi họ chọn |
| 4 | Rút phần A có rút luôn B, bài đã xuất bản tự gỡ | Theo đề xuất | Rút A là rút cả B, bài ẩn khỏi học viên; Owner quyết gỡ tự động hay Owner duyệt từng việc gỡ: **Owner chốt 21/12 (chat): "Owner duyệt từng việc"** — bài đã xuất bản không tự gỡ; Owner xem từng trường hợp rút phần A rồi quyết gỡ. Chưa viết mã: cần thiết kế cách Owner thấy và xử lý từng việc (cổng thiết kế), chữ hộp rút A và banner chỉ đọc cần khớp (xem mục 15) |
| 5 | Đồng ý phần B sau | Theo đề xuất | Có nút "Đồng ý phần B" |
| 6 | Huy hiệu của Owner | Theo đề xuất | Giữ cả năm huy hiệu |
| 7 | Email hỗ trợ | Theo đề xuất | Một địa chỉ chung của vận hành, Owner đặt khi làm mã; trong repo công khai chỉ để chỗ trống "[email hỗ trợ]" |
| 8 | Người đọc pháp lý | "Tôi đã duyệt nội dung phần rút lại và quyền tác giả" | Owner tự duyệt chữ phần rút lại và quyền tác giả; đây không phải ý kiến pháp lý của người có chuyên môn |
| 9 | Dòng thêm trong email mời | "Được" | Dòng "Trước bước 3, trang giảng viên sẽ hỏi bạn có đồng ý cho Một chút yoga dùng hình ảnh của bạn hay không. Bạn đọc và chọn trên trang đó; thư này không hỏi và không cần bạn trả lời." |
Chưa được phép (mỗi việc cần lệnh riêng của Owner): áp migration, triển khai Edge, bật cờ, sửa `privacy.html`/`terms.html`/`delete-account.html`, đẩy lên `origin/main`.

## 14. API (cho người làm màn hình, bước 4-5)
Tất cả đi qua Edge `teacher-control-plane` (POST, `Authorization: Bearer <token người dùng>`, thân JSON có `action`). Thứ tự kiểm giữ như cũ: token, cổng dự án + `MCY_TEACHER_API_ENABLED`, rồi cổng MFA B10 (`aal2` cho Owner/giảng viên khi cờ MFA bật; người được mời chưa có vai nên đi qua, như `accept_invite`). Mã email do Edge tính từ token đã xác minh, không bao giờ lấy từ thân yêu cầu. Hằng số dùng chung: `supabase/functions/_shared/teacherMediaAgreementContract.ts` (client nhập thẳng file này, như `teacherPortraitContract`): `TEACHER_MEDIA_AGREEMENT_VERSION` = `teacher-media-0.1`, `TEACHER_MEDIA_AGREEMENT_TEXT` (chữ đã duyệt, đúng từng chữ mục 2 bản nháp), `TEACHER_MEDIA_AGREEMENT_TEXT_HASH`, `isTeacherAgreementState`, `isTeacherAgreementList`.

**Trạng thái** (`agreement`): `{ status, part_a, part_b, agreed_version, current_version, current_text_hash, required, last_event_at }`. `status` là một trong: `agreed_a_b` (đồng ý A+B), `agreed_a` (chỉ A), `none` (chưa chọn lần nào), `withdrawn_a` (đã rút A, nên cũng không còn B), `needs_reagree` (đã đồng ý một bản chữ cũ; phải đồng ý lại bản hiện tại). `required` = công tắc `teacher_media_agreement_required` đang bật.

| action | Thân yêu cầu | Trả về 200 | Ai dùng |
|---|---|---|---|
| `get_agreement_status` | `{}` | `{ agreement }` | giảng viên đang hoạt động, người được mời (lời mời đã gửi, chưa hết hạn, đúng email) |
| `record_agreement` | `{ version_id, part_a: true, part_b: boolean, source: "first_screen" \| "personal", request_id: uuid }` | `{ changed, agreement }` | như trên; người được mời chỉ dùng `source: "first_screen"`. Nút "Đồng ý phần B" = gửi lại với `part_b: true` |
| `withdraw_agreement` | `{ version_id, part: "a" \| "b", source, request_id }` | `{ changed, agreement }` | như trên; `part: "a"` rút cả A và B (Owner câu 4). Rút không bao giờ bị chặn vì bản chữ: `version_id` khác bản hiện tại vẫn được ghi, và vẫn trả 200 khi chữ trong cơ sở dữ liệu khác chữ của bản build |
| `list_agreement_status` | `{}` | `{ agreements: { current_version, current_text_hash, required, teachers: [{ user_id, active, status, part_a, part_b, agreed_version, last_event_at }] } }` | chỉ Owner; không có tên/email, màn hình ghép `user_id` với danh sách giảng viên sẵn có |
| `accept_invite` (cũ) | như cũ | như cũ | thêm lỗi `409 media_agreement_required` khi công tắc bật mà chưa đồng ý phần A bản hiện tại |

- `request_id`: tạo một uuid cho mỗi lần bấm, gửi lại đúng uuid đó khi thử lại; trùng thì không ghi thêm dòng (`changed: false`). Chọn lại đúng điều đang có cũng trả `changed: false`.
- Edge gửi kèm mã băm chữ của bản build (`TEACHER_MEDIA_AGREEMENT_TEXT_HASH`, tham số RPC `p_text_hash`); cơ sở dữ liệu từ chối đồng ý khi mã băm khác chữ hiện tại (`409 agreement_text_changed`), trước khi ghi. Khi rút, mã băm không được kiểm.
- Dòng ghi khi rút mang phiên bản và mã băm của lần đồng ý gần nhất (điều người đó đã đồng ý); phiên bản đang hiện lúc rút nằm ở cột riêng `current_version_id` và trong nhật ký (`current_version`).
- RPC `mcy_teacher_agreement_record(p_actor_id, p_email_hash, p_event, p_version_id, p_text_hash, p_part_a, p_part_b, p_source, p_request_id)` (thêm `p_text_hash`). RPC mới `mcy_teacher_agreement_invite_notice(p_actor_id)` (chỉ Owner) trả công tắc cho thư mời: dòng thêm trong thư (câu 9) chỉ có khi công tắc bật; đọc lỗi thì bỏ dòng.
- Khoá: mỗi lần ghi của một người khoá đúng một dòng `auth.users` của người đó, trước mọi thứ khác (`accept_invite` khoá dòng đó rồi mới khoá lời mời; ghi đồng ý chỉ khoá dòng đó); không dùng khoá advisory. Khi công tắc tắt, bước kiểm lúc kích hoạt chỉ đọc công tắc. Chạy đồng thời thật hai kết nối: CHƯA CHẠY (PGlite chỉ có một kết nối; diễn tập kiểm thứ tự khoá bằng mã nguồn hàm, `pg_locks` và hai thứ tự tuần tự).
- Bỏ B khi đang có B phải đi qua `withdraw_agreement` `part: "b"`; gửi `record_agreement` với `part_b: false` lúc đang có B bị từ chối `409 agreement_withdraw_required`.
- Mã lỗi: `400 invalid_agreement` (thân sai); `403 workspace_access_required` (không phải giảng viên/người được mời hợp lệ) hoặc `403 owner_access_required` (danh sách, không phải Owner); `403 mfa_required` / `mfa_enrollment_required` (cổng B10); `409 agreement_version_stale` (màn hình hiện bản chữ khác bản hiện tại: tải lại chữ rồi hỏi lại; chỉ khi đồng ý); `409 agreement_text_changed` (cùng tên phiên bản nhưng chữ đã đổi: xử lý như `agreement_version_stale`; màn hình hiện chưa xử lý mã này, việc của người làm giao diện); `409 agreement_withdraw_required`; `409 media_agreement_required` (`accept_invite` và mọi thao tác ghi ở mục chặn ghi bên dưới); `503 agreement_text_unavailable` (chữ trong cơ sở dữ liệu khác chữ của bản build này: không hiện nút đồng ý); `503 teacher_service_unavailable`.
- **Chặn ghi khi thiếu phần A (Owner 21/12, cục bộ, CHƯA áp/triển khai):** một hàm kiểm chung `public.mcy_teacher_agreement_require(p_actor_id, p_subject_id, p_item_id)` (security definer, `search_path` rỗng, EXECUTE chỉ `service_role`). Công tắc tắt: câu đầu tiên trả `'off'`, không đọc gì khác, không khoá dòng nào. Công tắc bật: trả `'agreed'` khi giảng viên liên quan có phần A bản hiện tại, `'not_applicable'` khi không có giảng viên liên quan (bài MCY, Owner không kèm ai, học viên), còn lại lỗi `PT409 media_agreement_required`. Giảng viên liên quan: người gọi khi họ là giảng viên đang hoạt động (bỏ qua mọi id trong thân yêu cầu); khi Owner gọi: tác giả giảng viên của bài (`p_item_id`) hoặc `p_subject_id`. Edge gọi hàm này qua một chỗ chung (`_shared/teacherMediaAgreement.ts`: `mediaAgreementTarget`, `requireMediaAgreement`, `guardMediaAgreement`), ngay trước lần gọi cơ sở dữ liệu đầu tiên của thao tác, sau cổng MFA, ở cả ba Edge: `teacher-control-plane` (`save_draft`), `owner-control-plane` (`save_content`, `submit_content`, `review_content` khi `approved`, `set_visibility` khi `visible: true`, `profile_save`, `profile_submit`, `profile_save_send`, `owner_profile_decide`/`owner_portrait_decide` khi `approved`, `owner_portrait_publish`, `portrait_begin`/`_finish`, `certificate_begin`/`_finish`, `certificate_redacted_begin`/`_finish`, `certificate_public_set` khi `show: true`, `owner_certificate_public_decide` khi `allow: true`, `live_session_save`, `live_proposal_save`), `teacher-collaboration` (`live_proposal_save`). Không chặn: đọc, xoá, ẩn bài, gỡ chứng chỉ, từ chối, rút đề xuất, `get_agreement_status`, `withdraw_agreement`. Lỗi mới: **`409 media_agreement_required`** cho mọi thao tác trên khi thiếu phần A (không ghi gì); câu trả lời lạ của hàm kiểm = `503` của Edge đó (đóng an toàn). Lý do đặt ở Edge: các RPC ghi nằm rải ở khoảng chín migration đã áp và chỉ `service_role` gọi được, nên Edge là nơi gọi duy nhất; một chỗ kiểm phủ hết mà không phải chép lại từng hàm. Biến Edge `MCY_TEACHER_MEDIA_AGREEMENT_GUARD_ENABLED`: chưa đặt `"true"` thì Edge không hỏi gì (như trước). Thứ tự triển khai: áp migration → triển khai Edge → đặt biến `"true"` (công tắc còn tắt: thêm một lần đọc, câu trả lời không đổi) → kiểm → mới bật công tắc. Còn hở (ghi rõ): rút A có thể chen giữa lúc kiểm và lúc ghi (hai giao dịch); các bước `*_finish` đọc/xoá tệp tải lên của chính giảng viên trong Storage trước khi kiểm (tệp chưa thành nội dung; `*_begin` đã bị chặn); Owner lưu buổi lớp cho nhóm của giảng viên không được gán cho giảng viên đó; `sync_content_snapshot` và `save_profile` trong `mcy_collaboration_dispatch` (chưa áp) không qua hàm kiểm.
- **Người đã thôi dạy (Owner 21/12):** người đã xác nhận email và có ít nhất một dòng đồng ý được `get_agreement_status` và `withdraw_agreement` (chỉ `source: "personal"`) dù đã hết vai hay công tắc tắt; nhật ký ghi vai `holder`. Không được đồng ý (`403 workspace_access_required`), không thêm quyền nào khác; người chưa từng có dòng nào vẫn bị từ chối.
- **Hook rút phần A (hợp đồng cho migration hàng đợi Owner sau này):** `private.mcy_teacher_agreement_after_withdraw_a(p_user uuid, p_agreement_id uuid)`: `p_user` = giảng viên rút, `p_agreement_id` = id dòng rút vừa ghi. Được gọi trong cùng giao dịch, sau khi đã ghi dòng rút và nhật ký, khi vẫn giữ dòng `auth.users` của người đó (`FOR NO KEY UPDATE`); gọi cho mọi lần rút A có thay đổi (mọi vai, công tắc bật hay tắt); không gọi khi chỉ rút B hoặc rút lặp. Không được raise vì lý do nghiệp vụ (raise sẽ huỷ cả lần rút) và không khoá dòng của người khác. Thân hàm đã được điền (mục 17): mở một việc trong hàng đợi Owner, không ẩn gì; bài đã xuất bản vẫn hiện tới khi Owner gỡ (Q4: Owner duyệt từng việc).
- Bật công tắc: một lệnh `update private.feature_flags set enabled = true where flag_key = 'teacher_media_agreement_required'` do Owner ra lệnh riêng, sau khi migration đã áp và màn đồng ý đã có.

## 15. Việc còn mở sau Q4 (21/12/2026)
Quyết định của Owner (chat, 21/12/2026):
- Q4: Owner duyệt từng việc gỡ bài khi giảng viên rút phần A (không tự gỡ).
- Người đã thôi dạy (hoặc công tắc đã tắt) mà có bản ghi đồng ý thì vẫn tự rút đồng ý được trong app.
- "Hồ sơ của tôi", lớp trực tiếp và đề xuất lớp cũng chỉ đọc khi thiếu phần A.
- Bản kế tiếp là RC2 = 1.0.9 / versionCode 11.
- Owner cho phép push, áp migration, triển khai Edge, bật công tắc và sửa trang công khai. Điều kiện của tôi: chỉ bật công tắc khi các việc dưới đây xong và đã kiểm; không bật khi giao diện còn hứa điều máy chủ chưa làm.

Việc cần làm (mỗi việc có mã + test; phần Owner thấy được cần bản thiết kế được duyệt trên canvas, bảng TM8):
1. Thiết kế (canvas TM8): thông báo cho Owner khi có người rút A; chỗ Owner xem bài đã xuất bản của người đó và chọn gỡ/giữ từng bài; đường rút đồng ý cho người đã thôi dạy; chữ hộp rút A và banner chỉ đọc nói đúng "Owner sẽ xem và quyết việc gỡ bài".
2. Máy chủ từ chối soạn, gửi duyệt và xuất bản khi thiếu phần A (công tắc bật), cho cả "Hồ sơ của tôi", lớp trực tiếp, đề xuất lớp. **Xong cục bộ 21/12** (nhánh `claude/tma-server-guard`, CHƯA áp/triển khai; mục 14).
3. Hook rút phần A: ghi việc chờ Owner (không tự gỡ). Hợp đồng hook đã ghi ở mục 14; hàng đợi chưa làm (chờ thiết kế TM8).
4. Người có bản ghi đồng ý được đọc và rút đồng ý dù đã thôi dạy hoặc công tắc tắt. **Xong cục bộ 21/12** (vai `holder`, mục 14).
5. Giao diện theo bản thiết kế TM8; sửa chữ hộp rút A và banner khớp Q4 (chữ đã duyệt chỉ đổi khi Owner đồng ý bản mới).
6. Áp migration lên staging và triển khai Edge theo skill mcy-supabase-rollout, kiểm quyền hiệu lực, thử hai kết nối đồng thời; rồi mới bật công tắc ở staging.

## 16. Owner duyệt TM8–TM11 (chat 21/12/2026)
Owner viết: "Duyệt theo đề xuất" cho câu hỏi: "Bạn duyệt thiết kế TM8–TM11 và công tắc Edge thứ hai theo các đáp án khuyên chứ?". Nghĩa là: (a) duyệt bốn bảng TM8, TM9, TM10, TM11 trên canvas như đã vẽ; (b) duyệt cả 13 đáp án khuyên của TM11; (c) duyệt biến Edge thứ hai `MCY_TEACHER_MEDIA_AGREEMENT_GUARD_ENABLED`. Câu mới của bảng (N1–N16, nhãn trạng thái, "Thỏa thuận hình ảnh của bạn") được duyệt đúng chữ trên canvas.
| Câu TM11 | Điều được duyệt |
|---|---|
| 1 | Không sửa chữ đã duyệt của bản 0.1 (câu hộp nâu "gỡ khỏi trang web…"); nhờ người có chuyên môn đọc cùng N1 và hộp 9.11 trước khi triển khai thật (Owner đã tự duyệt chữ rút lại và quyền tác giả ở mục 13) |
| 2 | Giảng viên thấy kết quả từng bài (chờ / đã gỡ / vẫn hiện), không thấy lý do của Owner |
| 3 | Bài chưa quyết vẫn hiện; Owner tự đặt hạn; app chỉ hiện "chờ N ngày" và nhắc ở chuông; không tự gỡ, không tự giữ |
| 4 | Cho "Đổi quyết định", ghi thành dòng mới có lý do; từ đã gỡ sang giữ dùng lại hộp ⚑ |
| 5 | Báo cho Owner chỉ trong app ở bản đầu, chưa gửi email |
| 6 | Lớp trực tiếp đã có học viên ghi danh và đề xuất lớp đang chờ giữ nguyên, Owner quyết từng cái; không tự đóng, không mở lớp mới |
| 7 | Email "ngừng hoạt động" thêm dòng N16 chỉ về trang đăng nhập; không có nút rút trong email |
| 8 | Chỉ rút B: ghi lại và hiện huy hiệu có ngày; Owner tự dò ảnh quảng bá bằng tay ở bản đầu |
| 9 | Chưa có quyết định hàng loạt ở bản đầu |
| 10 | Giảng viên đồng ý lại phần A khi còn bài chờ: việc chuyển sang "Đã xử lý"; bài đã gỡ vẫn gỡ tới khi Owner đổi |
| 11 | Giảng viên xóa tài khoản sau khi rút A: theo hàng đợi xóa LC3b, không gộp |
| 12 | Email hỗ trợ: một địa chỉ chung Owner đặt khi làm mã; repo giữ "[email hỗ trợ]" |
| 13 | Người có chuyên môn đọc dòng "Rút lại", dòng bản quyền và hộp 9.11 trước khi triển khai thật |
Công tắc Edge thứ hai được duyệt; thứ tự triển khai giữ như mục 14.
Việc còn lại (mục 15 mục 3, 5, 6) giao: (A) backend: hook rút A ghi hàng đợi, quyết định từng bài, đọc cho Owner và giảng viên, email N16, migration sửa tại chỗ (chưa áp); (B) giao diện giảng viên theo TM10 + xử lý `409 media_agreement_required`; (C) giao diện Owner theo TM8–TM9. Hợp đồng API dưới đây ràng buộc cả ba; người làm A ghi lại điều chỉnh (nếu có) ở mục 17 và báo.
**Hợp đồng API hàng đợi (A viết, B/C dùng):**
- Edge `owner-control-plane` (chỉ Owner, qua cổng MFA như cũ): `list_withdrawal_cases` `{ filter: "pending"|"handled" }` → `{ cases: [{ case_id, teacher_user_id, withdrawn_at, status: "pending"|"handled", reagreed_at|null, items: [{ item_id, kind: "lesson"|"live_class"|"proposal", title, state: "waiting"|"removed"|"kept", decided_at|null, reason|null }] }], pending_cases, pending_items }`; `withdrawal_summary` `{}` → `{ pending_cases, pending_items }` (cho số trên menu, dải việc, chuông); `decide_withdrawal_item` `{ case_id, item_id, decision: "remove"|"keep", reason (1–500 ký tự, bắt buộc), expected_state: "waiting"|"removed"|"kept", request_id }` → `{ item }`. `remove` ẩn bài khỏi học viên bằng cùng đường ẩn LC3d trong cùng giao dịch; `keep` chỉ ghi. `expected_state` khác trạng thái thật: `409 withdrawal_item_changed` (PT409). Lớp trực tiếp và đề xuất chỉ được ghi `keep`/ghi nhận; việc đóng hay duyệt vẫn dùng nút cũ.
- Edge `teacher-control-plane` (giảng viên đang hoạt động và người đã thôi dạy `holder`): `list_my_withdrawal_items` `{}` → `{ items: [{ item_id, kind, title, state }] }` (không có lý do).
- Mọi bảng mới nằm ở schema `private`, RLS bật, chỉ `service_role`, hàm security definer `search_path` rỗng, PT409 cho xung đột nghiệp vụ.

## 17. Hàng đợi Owner sau khi rút A: bản làm xong của A (21/12/2026, bản nháp cục bộ, chưa áp)
Mã: migration nháp `20261221100000_teacher_media_agreement.sql` (sửa tại chỗ), `supabase/functions/_shared/teacherWithdrawalQueue.ts` + `teacherWithdrawalQueueContract.ts`, nối vào `ownerControlPlane.ts` (sau xóa giảng viên) và `teacherControlPlane.ts` (sau hành động thỏa thuận); test `tests/teacher-withdrawal-queue.test.mjs` (Node, trong `unit`) và diễn tập PGlite 19/19.
- **Tên cuối:** bảng `private.mcy_teacher_agreement_withdrawal_cases`, `_items`, `_decisions` (chỉ thêm dòng; RLS bật, mọi quyền client/service thu hồi, kể cả sequence); RPC `public.mcy_teacher_agreement_withdrawal_summary(uuid)`, `_list(uuid, text)`, `_decide(uuid, uuid, text, text, text, text, uuid)`, `_mine(uuid, text)`, chỉ `service_role`, security definer, `search_path` rỗng; nhật ký `teacher.media_agreement.withdrawal_case`, `…withdrawal_case_reagreed`, `…withdrawal_decision` (không ghi lý do vào nhật ký).
- **Hook:** mỗi lần rút A mở một việc nếu giảng viên chưa có việc đang mở (một việc mở mỗi người; rút lại khi còn việc mở thì không mở thêm). Gồm: bài của giảng viên đang hiện với học viên (`video_lesson`, `course_group`, `reading_unit`; không gồm `screen_text`; tên = bản đang hiện mới nhất), lớp trực tiếp đang mở/chạy còn học viên ghi danh hiệu lực, đề xuất lớp đang chờ. Không ẩn gì. Lỗi bên trong hook bị nuốt và ghi nhật ký lỗi `{sqlstate}` để lần rút vẫn thành công.
- **Đồng ý lại:** bất kỳ lần đồng ý nào (`agree`) đóng việc đang mở (`reagreed_at`, trạng thái "Đã xử lý", Q10); bài đã gỡ vẫn gỡ. Việc cũng "Đã xử lý" khi không còn mục nào "chờ".
- **Quyết định:** `remove` chỉ cho bài (lớp và đề xuất chỉ `keep`, nếu không `400 withdrawal_decision_not_allowed`); `remove` ẩn bằng đường LC3d `private.mcy_td_hide_items` trong cùng giao dịch (khóa `mcy-display-config` rồi `mcy-content-item:<id>`), `keep` chỉ ghi. Đổi quyết định là một dòng mới có lý do (Q4); `keep` sau `remove` **không** tự hiện lại bài (Owner bật lại bằng nút hiện cũ, nút này vẫn qua cổng thỏa thuận). Quyết định trên việc đã xử lý vẫn được, không mở lại việc. `request_id` trùng = trả lại kết quả cũ (`replayed`), không ghi lần hai.
- **Điều chỉnh so với hợp đồng mục 16 (B/C cần biết):**
  1. `decide_withdrawal_item` trả `{ item, changed }` và thêm `snapshotSynced` (true/false) khi lần gỡ đã ẩn bài và Edge dựng lại ảnh chụp nội dung cho học viên; `item` đúng như mục 16.
  2. Mục không có trong việc: `404 withdrawal_item_not_found` (PT404). Thân yêu cầu sai: `400 invalid_withdrawal_request`; không phải Owner: `403 owner_access_required`; giảng viên không có quyền đọc: `403 workspace_access_required`; lỗi khác: 503 như các hành động cũ.
  3. `item_id` của lớp và đề xuất là uuid dạng chữ; của bài là id nội dung (`^[a-z0-9_-]{1,80}$`).
  4. `list_my_withdrawal_items` gộp mọi việc của giảng viên, mỗi mục lấy trạng thái của việc mới nhất; người được mời chưa có thỏa thuận nhận danh sách rỗng.
  5. Lý do: Edge từ chối lý do chỉ có khoảng trắng (mọi loại), cơ sở dữ liệu chỉ cắt dấu cách; độ dài tính theo JavaScript (chặt hơn một chút với emoji).
  6. Hàng đợi không có công tắc Edge riêng và không bị cổng thỏa thuận chặn (`mediaAgreementTarget` trả null cho cả bốn hành động).
  7. Diễn tập PGlite chuyển sang chuỗi LC3 (cần bảng lớp, ghi danh, đề xuất); vì bảng mới tham chiếu bảng thỏa thuận, `truncate` thường bảng thỏa thuận giờ báo `0A000`, `truncate … cascade` vẫn `42501`.
- **Email N16 (Q7):** hằng `TEACHER_DEACTIVATED_AGREEMENT_LINE` trong `teacherInviteEmail.ts`, đúng chữ đã duyệt với địa chỉ trang giảng viên, chỉ là chữ, không có nút. **Hôm nay MCY chưa có email "ngừng hoạt động" nào**, nên dòng này chưa được gửi; khi làm email đó thì dùng hằng này (cần Owner duyệt email mới theo cổng thiết kế).
- **Chưa chạy:** hai kết nối thật đồng thời (Postgres thật), áp lên staging, `deno check`, triển khai Edge. Thứ tự triển khai giữ như mục 14; migration vẫn là một tệp, đổi tên theo phiên bản remote khi áp.

## 18. Ghi chú thực hiện TM10–TM11 (21/12/2026)

### B (giao diện giảng viên)
- Trạng thái: đã làm trên nhánh `worktree-agent-ad14e8b0fda99eec5` (chỉ local, chưa gộp `main`, chưa đẩy). Chữ chép từ bảng TM10/TM11 trên canvas.
- Hộp "Rút phần A?": N1 thay câu đầu; câu đã duyệt "Bạn chưa soạn hoặc xuất bản được cho đến khi đồng ý lại. Rút phần A cũng là rút phần B." quay lại (máy chủ đã chặn thật); khung nâu đã duyệt giữ nguyên chữ (TM11 câu 1: người rà pháp lý đọc lại cùng N1). Nút xác nhận đổi sang kiểu nguy hiểm như bảng.
- Sau khi rút: dòng N11 trong thẻ, dải N2 (không còn "vẫn giữ nguyên"), danh sách từng mục ở "Việc của tôi" qua `list_my_withdrawal_items` (N3/N3b, chip "Chờ Owner xem"/"Đã gỡ khỏi học viên"/"Vẫn hiện cho học viên", "Xem" mở trang, "Sửa" tắt kèm lý do; không hiện lý do của Owner; đọc lỗi thì chỉ hiện N11).
- Trang "Thỏa thuận hình ảnh của bạn" cho người đã thôi dạy (holder): N8, N9, chip N12 kèm ngày, rút A/B, toàn văn, "[email hỗ trợ]", "Đăng xuất"; không menu dạy, không nút "Đồng ý". Nhận biết holder: có bản ghi thỏa thuận và cả `list_drafts` lẫn `accept_invite` trả `403 workspace_access_required` (người được mời vẫn được hỏi đồng ý như cũ; tài khoản không có bản ghi vẫn thấy thẻ "Chưa có lời mời").
- Chỉ đọc khi thiếu phần A: Hồ sơ (N13, ô chỉ đọc, "Lưu hồ sơ" tắt; ảnh chân dung và "Thêm chứng chỉ" tắt, xóa vẫn được), Đợt học (N14; tắt Thêm buổi, Dời giờ, Thêm/Sửa link; Hủy buổi và Đánh dấu đã học vẫn mở), Đề xuất lớp (N15; tắt Đề xuất mới, Sửa, Đề xuất lại; Rút đề xuất vẫn mở).
- `409 media_agreement_required` trên mọi lệnh ghi của giảng viên hiện đúng lý do đã duyệt "Mở lại khi bạn đồng ý phần A.", giữ chữ đã gõ, rồi đọc lại trạng thái để trang chuyển sang chỉ đọc.
- Điểm bảng chưa nói, đã chọn: nhãn loại "Lớp trực tuyến"/"Đề xuất lớp" lấy theo tên menu; N3 đếm mọi mục là "bài"; luôn dùng N8 (trạng thái không có vai trò nên chưa phân biệt N10); chip N12 dùng `last_event_at` (một ngày cho cả hai phần). Cần Owner xác nhận.
- Kiểm: xem báo cáo bàn giao của B (Playwright fixture, `npm run test:unit`, `check:quick`, `check:ios15` tĩnh). CHƯA CHẠY: iPhone iOS 15 thật, TalkBack, Supabase thật.
## 19. Ghi chú thực hiện TM8–TM9 (21/12/2026)
### C (giao diện Owner)
Nhánh `worktree-agent-ad5e0f2696ccff313` (bản nháp cục bộ, chưa đẩy, chưa nối máy chủ thật). Làm theo bảng TM8, TM9 trên canvas (bản 1797846135-28b0), chữ chép đúng từng ký tự; gọi đúng hợp đồng mục 16.
- Tệp mới: `src/staff/ownerWithdrawalApi.ts` (gọi `owner-control-plane`; không thêm vào `teacherAgreementApi.ts`), `ownerWithdrawalModel.ts` (thứ tự, đếm, lý do 1–500 ký tự, Q4, chữ), `OwnerWithdrawalNotices.tsx` (dải việc, dòng trang đầu, chuông, cột "Việc xem bài"), `OwnerWithdrawalQueue.tsx` (hàng đợi, ba bộ lọc), `OwnerWithdrawalReview.tsx` (xem từng bài, trạng thái A–G, hai hộp xác nhận, hộp giữ có "⚑ pháp lý"), `owner-withdrawal.css`. Sửa ít: `owner.tsx` (số trên thẻ "Giảng viên", mở hàng đợi), `TeacherRosterPanel.tsx` (một dòng mỗi giảng viên).
- Q3: chỉ hiện "chờ N ngày", không tự gỡ, không tự giữ. Q9: không có chọn nhiều, không có nút hàng loạt. Lớp trực tiếp và đề xuất chỉ có "Giữ lại".
- Đọc số việc (`withdrawal_summary`) và danh sách cho cột giảng viên im lặng khi lỗi: không báo, không mở màn hình mã. `tests/support/staffMfaOff.ts` trả lời rỗng cho hai lệnh đọc mới.
- Lệch so với canvas (chờ Owner xem): chuông đặt trong thẻ "Lớp trực tuyến" và dòng trang đầu đặt trên các thẻ (chưa có chuông chung và trang đầu riêng); danh sách giảng viên vẫn là danh sách, cột "Việc xem bài" thành một dòng; "Hiện ở" chỉ hiện ở bài đã gỡ; không hiện phiên bản và thời lượng; mục dùng hình chỉ hiện chip "Chưa rõ, bấm Xem trước để kiểm"; trạng thái H chưa làm (hợp đồng chưa có trường); chưa có nhắc "chờ N ngày" trong chuông; nút về hàng đợi dùng chữ "← Giảng viên".
- Chữ NHÁP (không có trên canvas, cần Owner duyệt): "Đang tải…", "Chưa tải được hàng đợi. Hãy kiểm tra kết nối.", "Xem thêm n", "Chưa đặt tên hiển thị", "Lớp trực tiếp", "Đề xuất lớp".
- Kiểm: `tests/owner-withdrawal-model.test.mjs` (trong danh sách `unit`), `tests/owner-withdrawal-queue.spec.ts` (đường giả). CHƯA CHẠY: iPhone iOS 15 thật, TalkBack, Supabase thật.

## 20. Áp staging 22/12/2026 (Owner chat 22/12: "Duyệt 5 điểm và các chữ nháp. Duyệt cho áp migration lên staging và triển khai Edge. Không cần sửa privacy.html và delete-account.html nữa. Đồng ý merge, push PR#9 khi kiểm tra đạt xanh.")

- Owner duyệt 5 lựa chọn của giao diện giảng viên (mục 18) và chữ NHÁP của giao diện Owner (mục 19) như đã viết. Trang công khai: không sửa (phiên khác đã sửa `privacy.html` và `delete-account.html` qua PR #10).
- **Migration:** `apply_migration` lên `mcy-staging` (`mhumbczqrzutdnraafhs`), tên `teacher_media_agreement`, phiên bản remote **`20261222024433`** (tệp cục bộ đã đổi tên và các tham chiếu trong mã/test đã sửa theo). Điều kiện trước (chỉ đọc): sổ cái dừng ở `20261214074758`, đối tượng chưa tồn tại, hàm `mcy_teacher_accept_own_invite` còn đúng một mốc vá; số mục nội dung 77, cờ 0 dòng. Hai tệp cục bộ `20261218090000_anonymous_measurement` và `20261219100000_staff_mfa` CHƯA áp (việc riêng, không gộp); mã Edge mới chạy được khi chưa có chúng (công tắc MFA tắt thì không gọi RPC của MFA; `staff_mfa_status` trả lời không cần RPC).
- **Đọc ngược:** 6 bảng `private.mcy_teacher_agreement*` RLS bật, chủ `postgres`, `anon`/`authenticated`/`service_role`/`PUBLIC` không có quyền nào (kể cả TRUNCATE, TRIGGER, REFERENCES) trên bảng và dãy số; 9 hàm `public.*` security definer, `search_path=""`, EXECUTE chỉ `service_role`; 15 hàm `private.*` không ai gọi trực tiếp; mã băm bản 0.1 `b6b1331f…02d7` khớp; công tắc `teacher_media_agreement_required` bật=false; `mcy_teacher_accept_own_invite` đã có điểm chặn; gọi thật bằng mã Owner (chỉ đọc): `require` = `off`, `withdrawal_summary` = 0 việc, `list` đúng phiên bản, `invite_notice` = false. Số mục nội dung vẫn 77, 0 thỏa thuận, 0 ca.
- **Edge:** `npx supabase functions deploy … --use-api --yes` cho `owner-control-plane` (v57), `teacher-control-plane` (v17), `teacher-collaboration` (v18): ACTIVE, `verify_jwt: true`, gọi không token trả 401 cả ba. Biến Edge `MCY_TEACHER_MEDIA_AGREEMENT_GUARD_ENABLED="true"` đã đặt (công tắc DB còn tắt nên mỗi lần ghi chỉ thêm một lần đọc, trả lời như cũ). Đã khôi phục `supabase/.temp`.
- **CHƯA làm:** thử đồng thời hai kết nối thật (Owner 23/12 bỏ qua; CHƯA CHẠY, nguy cơ còn lại là tranh chấp ghi giữa kiểm và ghi vì hai giao dịch riêng), `deno check` mã Edge, aal2 thật, một thư mời thật.

## 21. 23/12/2026: bật công tắc trên staging và áp hai migration còn treo

- Owner chat 23/12: "Email hỗ trợ dùng chung: (email liên hệ công khai đã có trên các trang công khai). Cho phép bật thỏa thuận trên staging. Bỏ qua bước thao tác thử đồng thời có giới hạn trên staging. Áp 2 migration MFA và đo lường luôn."
- Mã: `SUPPORT` trong `src/staff/TeacherAgreementCard.tsx` nay là email liên hệ công khai (cùng địa chỉ ở `privacy.html`); ba test cập nhật theo.
- **Đo lường** (`20261223170546_anonymous_measurement`) và **MFA nhân sự** (`20261223171903_staff_mfa`): áp bằng `apply_migration` từng cái, nguyên văn tệp cục bộ (bỏ dòng chú thích đầu). Điều kiện trước (chỉ đọc) đạt: đối tượng chưa có, hàm trợ giúp Owner có sẵn; PGlite 21/21 và 10/10 trước khi áp. Đọc ngược: mã băm md5 thân của cả 12 hàm đo lường và 4 hàm MFA khớp từng hàm với tệp cục bộ; bảng RLS bật, chủ `postgres`, `anon`/`authenticated`/`service_role` không có quyền bảng hay dãy số nào; hàm `public` security definer, `search_path` rỗng, chỉ `service_role` được EXECUTE; hàm `private` không ai gọi. Gọi thật bằng mã Owner (chỉ đọc): policy = owner, cấu hình đo lường tắt, tổng kết 0 mục, nhật ký reset rỗng. Số mục nội dung 81 (không đổi do việc này), 0 install, 0 event. Công tắc đo lường (`enabled=false`, chưa có phiên bản chữ nào) và các biến Edge của MFA (`MCY_STAFF_MFA_*`) vẫn tắt: không có gì thu thập, không có cổng aal2.
- Chưa triển khai Edge `mcy-measure` (chưa có trên staging; việc riêng, cần lệnh Owner). Hàm Edge đã triển khai 22/12 dùng được RPC mới ngay.
- **Công tắc `teacher_media_agreement_required` trên staging: BẬT** (`enabled=true`, `version_no` 2). Biến Edge `MCY_TEACHER_MEDIA_AGREEMENT_GUARD_ENABLED="true"` đã đặt từ 22/12. Thử chỉ đọc bằng RPC kiểm: giảng viên chưa đồng ý (staging có 4 giảng viên hoạt động, 0 thỏa thuận) nhận PT409 `media_agreement_required`. Muốn tắt lại: đặt `enabled=false` cho cờ này (không cần migration).
