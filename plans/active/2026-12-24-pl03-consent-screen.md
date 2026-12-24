<!-- plan-template v1 -->
# Kế hoạch — PL-03 màn đồng ý: liên kết văn bản, đúng phiên bản, bỏ thẻ AI

Trạng thái: Phần 1 đã làm trên nhánh, chờ Owner thử và ra lệnh gộp; Phần 2 (đổi mã phiên bản, migration) chưa làm, chờ Owner xác nhận bản 0.8 và 0.2 (cập nhật 24/12/2026). Lập **trước khi sửa code**; đây cũng là phiếu tiếp nhận (intake) theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md).

## 1. Mục tiêu
Sau khi tạo tài khoản, người học phải đọc được điều khoản và chính sách ngay tại màn đồng ý, và bản đồng ý được ghi đúng phiên bản họ đã đọc. Nguồn: Owner 24/12/2026 ("Làm PL-03"); đợt đánh giá 20/12 (PL-03 = F-S3-03, F-T2-07, F-T2-08, F-S1-20; điều kiện của Bậc 2 "kêu gọi đăng ký"). Hiện trạng đọc từ mã (commit `b203357`): `src/screens/consent/ConsentScreen.tsx` không có liên kết tới `terms.html`/`privacy.html`; nút ghi "phiên bản 0.1" (`terms-review-0.1`/`privacy-review-0.1`, `src/backend/learnerData.ts:25-28`) trong khi trang công khai là điều khoản 0.2 và chính sách 0.8; còn thẻ AI ("năng lượng", "dịch vụ AI bên ngoài") dù `AI_CLIENT_ENABLED=false`; thẻ "Lưu check-in cơ thể và năng lượng" nhắc bước đã bỏ; "Nhận tin về nội dung mới" không được `privacy.html` mô tả (tìm "marketing", "tin về nội dung": 0 kết quả); công tắc 56×30 px, chữ 9 px, nhãn "Đồng ý"/"Tắt" lẫn lộn.

## 2. Tiêu chí xong
- Ngay trên nút đồng ý bắt buộc có hai liên kết "Điều khoản sử dụng" và "Chính sách quyền riêng tư", mở đúng trang công khai trong tab mới; chữ trên nút không còn "phiên bản 0.1".
- Số phiên bản người dùng thấy bằng số phiên bản của trang công khai (điều khoản 0.2, chính sách 0.8) và bằng mã được ghi ở máy chủ.
- Không còn thẻ AI trên màn đồng ý khi `AI_CLIENT_ENABLED=false`; không còn chữ "năng lượng".
- Mục marketing: theo quyết định của Owner (câu 2 ở mục 12).
- Công tắc có nhãn trạng thái thống nhất ("Bật"/"Tắt"), vùng chạm ≥ 44 px, chữ ≥ 12 px.
- Đồng ý cũ (mã 0.1) hoặc đã thu hồi thì bị hỏi lại; đồng ý đúng mã hiện hành thì không bị hỏi lại; máy chủ từ chối ghi khi thiếu hoặc lệch mã (kiểm bằng test phủ định).
- `tests/consent-policy.spec.ts` mở rộng PASS; `npm run check:quick`, `check:ios15` xanh.

## 3. Phạm vi sửa
Tách hai phần để phần thấy được không phải chờ phần cơ sở dữ liệu:
- **Phần 1 (chỉ client, không migration):** `src/screens/consent/ConsentScreen.tsx` (liên kết, bỏ thẻ AI, bỏ chữ "năng lượng", công tắc), CSS tương ứng trong `src/prototype.css`, `tests/consent-policy.spec.ts`. Vùng "Learner app". Không đụng `src/App.tsx`, `src/styles.css`, `src/mobile/`.
- **Phần 2 (đổi mã phiên bản bắt buộc, có migration):** `src/backend/learnerData.ts` (`REQUIRED_CONSENT_POLICY_VERSIONS`) và các hàm máy chủ còn ghi cứng `terms-review-0.1`/`privacy-review-0.1`: `private.mcy_practice_consent_ok` (`20261130030555_practice_entries.sql:36`), `public.mcy_ai_read_admission_state` (`20261205110955_ai_read_admission_state.sql:31`), `public.record_my_consent` và hàm lưu check-in (`20261002120000_bind_checkin_writes_to_current_actor_and_consent.sql`), `20260929173001_ai_owner_controls.sql:196`. Cần một migration mới thay đủ các hàm này (đọc lại định nghĩa còn hiệu lực trên staging trước), chạy thử PGlite, skill `mcy-supabase-rollout`; **áp lên staging chỉ khi Owner yêu cầu trong chính việc đó.**
- Mức rủi ro cao nhất: R3 theo [review matrix](../../.claude/skills/mcy-change-review/references/review-matrix.md), vì đổi đồng ý và, ở Phần 2, quyền ghi dữ liệu ở máy chủ.
- Thiết kế (cổng [mcy-design-gate](../../.claude/skills/mcy-design-gate/SKILL.md)): bản vẽ đã có trên canvas thiết kế: **D1-6 "Màn đồng ý (U4)"**, trang "Đợt 1 · sửa lỗi và chữ trước khi mở rộng (24/12)". Tên bảng trên canvas ghi "Owner duyệt 24/12 (chưa đổi mã phiên bản)" và ghi chú trang ghi lời Owner "Duyệt đợt 1 theo đề xuất"; agent đọc lại ghi chú đó, không thấy biên nhận gốc, và không ghi bản duyệt thay Owner. Phần 1 làm theo D1-6 mục 1 và 2 (liên kết hai trang kèm số phiên bản, ẩn thẻ AI, ẩn tin nội dung trừ người đã bật, bỏ "và năng lượng", hàng chọn ≥ 48 px, chữ ≥ 12 px, câu mở đầu và câu "Từ chối" rút gọn). Một chỗ lệch: D1-6 vẽ ô đồng ý là "Tôi đồng ý điều khoản và thông báo", còn Owner chọn trong chat (câu 1 mục 12, "Duyệt mặc định") chữ "Tôi đã đọc và đồng ý …"; mã dùng chữ của chat, đặt trên đúng khung của D1-6; đổi lại là một chuỗi.
- Hiện trạng: commit `b203357`; không có tệp dở của người khác; hành vi phải giữ: đồng ý bắt buộc dùng lại được giữa các lần đăng nhập, chỉ hỏi lại khi mã vắng, bị thu hồi hoặc đổi; các mục đích tùy chọn độc lập và sửa được; khách không bị hỏi.

## 4. Cố ý không đụng
- Chữ đồng ý đo lường (phương án A `measurement-review-0.2`, Owner chọn 20/12): thuộc việc đo lường, không đổi ở đây.
- Chữ pháp lý của `terms.html`/`privacy.html`: đã duyệt, chỉ liên kết tới.
- Màn "Quyền riêng tư" trong Cá nhân (D1-6 mục 3) và hàng "Dùng thử sớm" (PL-11, OD-15): chưa làm ở đây; D1-6 mục 3 còn câu mở "người đã bật trước đó" cần Owner xác nhận, làm thành việc riêng.
- Bản APK RC1 (`versionCode 10`) đã dựng; PL-03 chỉ đi vào RC2.

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| Màn đồng ý sau đăng ký (`?review-screen=consent`) | Liên kết, bỏ thẻ AI, nhãn công tắc | Mọi người tạo tài khoản; luồng check-in quay lại sau đăng nhập (`isCheckinAuthReturn`) | `tests/consent-policy.spec.ts`, ảnh màn trước/sau |
| Phần 2: hàm máy chủ ghi cứng mã 0.1 | Mã bắt buộc mới | **Ứng dụng cũ (RC1, 1.0.7) vẫn gửi mã 0.1**: sau khi áp, ứng dụng cũ bị coi là đồng ý lệch và không ghi được cho tới khi cập nhật | Cần quyết định ở mục 12 câu 3; kiểm bằng test phủ định hai chiều |
| Cổng AI (`AI_CLIENT_ENABLED`) | Thẻ AI ẩn khi cờ tắt | Khi bật lại AI, thẻ phải hiện lại: ẩn bằng điều kiện, không xóa mã | Test hai trạng thái cờ |
| Nhật ký đồng ý hiện có | Mã cũ 0.1 vẫn nằm trong nhật ký | Không sửa lịch sử; bản mới là sự kiện mới | Không có migration xóa/sửa dòng cũ |

Xét thêm: trợ năng (vùng chạm, `role="switch"`, nhãn đọc được), iOS 15 (`check:ios15`; không dùng `:has()`, `dvh` mới), tiếng Anh (màn này vẫn tiếng Việt, giữ ghi chú hiện có), Preview (`main` cập nhật miền khi gộp).

## 6. Bảo mật
- Không bí mật mới. Liên kết là đường dẫn nội bộ cố định, `rel="noopener"`, không nhận đầu vào từ người dùng.
- Phần 2: hàm `security definer` giữ `search_path` rỗng, EXECUTE chỉ như hiện tại; đọc lại quyền hiệu lực (kể cả `TRUNCATE` và `PUBLIC`) sau khi áp; test phủ định theo actor: chưa đăng nhập, mã cũ, đã thu hồi đều không ghi được. Mã phiên bản là tên của văn bản đã xem xét, **không phải xác nhận pháp lý**.

## 7. Hoàn tác
- Phần 1: gỡ bằng revert; không đổi dữ liệu.
- Phần 2: migration mới đảo lại mã (migration không sửa tay); người đã đồng ý lại bằng mã mới sẽ bị hỏi lại một lần nếu quay về mã cũ. Tắt tạm bằng cách chưa áp migration (Phần 1 độc lập).

## 8. Các bước
| Bước | Nội dung | Ai làm (agent/mca) | Cỡ |
|---|---|---|---|
| 1 | Vẽ màn đồng ý sau sửa trên canvas thiết kế; Owner duyệt | agent + Owner | S |
| 2 | Phần 1: sửa `ConsentScreen.tsx` + CSS + test; chạy cổng | agent | M |
| 3 | PR Phần 1, CI xanh, Owner ra lệnh gộp | agent + Owner | S |
| 4 | Phần 2: đọc định nghĩa hàm còn hiệu lực trên staging (chỉ đọc), viết migration, thử PGlite | agent | M |
| 5 | Owner ra lệnh áp staging; đọc lại quyền; kiểm bằng tài khoản thử | agent + Owner | M |
| 6 | Cập nhật `PLAN.md`, chuyển kế hoạch sang `plans/done/` khi Owner xác nhận | agent | S |

## 9. Cách thử
1. Mở màn đồng ý (đường dẫn xem trước hoặc đăng ký tài khoản thử trên staging khi Owner cho phép): thấy hai liên kết, bấm mở đúng trang; không thấy thẻ AI; công tắc có nhãn Bật/Tắt.
2. Số phiên bản trên màn khớp trang công khai.
3. Tài khoản đã đồng ý bản cũ: thấy màn đồng ý lại một lần; tài khoản đã đồng ý bản mới: không bị hỏi lại.

## 10. Lệnh kiểm
- `npm run check:quick`
- `npm run check:ios15` (trước khi đẩy)
- `npx playwright test tests/consent-policy.spec.ts` và các spec dùng màn đồng ý (`ai-free-tier-consent`, `account-sync`, `practice-flow`)
- Phần 2: `node --test tests/checkin-consent-migration.test.mjs`, rehearsal PGlite ([PGLITE_REHEARSALS](../../docs/quality/PGLITE_REHEARSALS.md)), đọc lại quyền hiệu lực trên staging.
- CHƯA CHẠY cho tới khi làm: iPhone iOS 15 thật, TalkBack, luồng đăng ký thật trên staging.

## 11. Rủi ro còn lại
- Ứng dụng đã phát hành (RC1/1.0.7) gửi mã 0.1: sau Phần 2 chúng không ghi được cho tới khi cập nhật. Cách giảm: câu 3 mục 12.
- Chữ liên kết và nhãn là chữ cho người dùng thấy; chưa có người có chuyên môn pháp lý đọc (Owner 3/12 "chưa cần luật sư").
- Test chạy trên dữ liệu giả; không chứng minh RLS hay đăng ký thật.

## 12. Cần duyệt
Owner 24/12 (chat): "Duyệt mặc định" cho câu 1 đến câu 4 theo đề xuất ghi dưới đây (không kèm biên nhận). Câu 5 vẫn là lệnh riêng cho từng việc.

1. **Bản vẽ** màn đồng ý (bước 1) và câu chữ nút "Tôi đã đọc và đồng ý [Điều khoản sử dụng] và [Chính sách quyền riêng tư]." — Owner duyệt trước khi viết mã.
2. **Mục "Nhận tin về nội dung mới" (marketing):** (a) ẩn cho tới khi `privacy.html` có đoạn mô tả (đề xuất, theo PL-03); (b) giữ và Owner thêm đoạn mô tả vào chính sách ở bản 0.9. Agent không tự viết chữ pháp lý.
3. **Ứng dụng cũ sau khi đổi mã (Phần 2):** (a) chấp nhận ứng dụng cũ bị hỏi lại/không ghi được tới khi cập nhật (đề xuất: còn ít người dùng, chưa kêu gọi rộng); (b) cho máy chủ nhận cả mã cũ và mới trong một thời gian chuyển tiếp (phức tạp hơn, làm yếu việc "đồng ý lại một lần").
4. **Phạm vi miễn đóng băng B12 (OD-15):** ẩn thẻ AI ở màn đồng ý có nằm trong phạm vi Owner 19/12 không (đề xuất: có, vì AI client đang tắt).
5. **Thao tác ra ngoài:** đẩy nhánh, PR, gộp, và áp migration lên staging đều cần lệnh riêng của Owner trong từng việc.

## Progress
- [x] 1 Bản vẽ: D1-6 trên canvas (tên bảng ghi Owner duyệt 24/12); câu 1 đến 4 "Duyệt mặc định" (chat 24/12)
- [x] 2 Phần 1 mã + test (nhánh `claude/focused-brown-g5n4bx`; `src/screens/consent/`, hai tệp CSS, `tests/consent-policy.spec.ts`)
- [x] 3 PR Phần 1 gộp (merge commit `7f58e7a`, Owner 24/12 "Đồng ý Gộp PR #19 vào main")
- [x] 4 Phần 2 migration + PGlite (`20261224081450_consent_terms_0_2_privacy_0_8.sql`, `tests/consent-version-0-2-rehearsal.cjs` PASS 4/4)
- [x] 5 Áp staging (Owner 24/12 "Đồng ý privacy.html, terms.html và áp staging"; version từ xa `20261224081450`, đọc lại danh mục: 5 hàm đổi đúng, không còn mã 0.1, ACL/definer/search_path giữ nguyên, md5 của mọi hàm khác không đổi, số dòng sổ đồng ý không đổi). Chưa chạy: ghi thử của người học thật trên staging
- [x] 6a Màn Cá nhân → Quyền riêng tư theo D1-6 mục 3 (Owner 24/12 "Màn cá nhân theo phương án đề xuất"): ẩn hàng AI và tin nội dung khi chưa bật (ai đã bật vẫn thấy để rút, giữ trong lượt xem), nhãn "Cho phép / Không cho phép" nút 44 px, hai liên kết 44 px có dòng phiên bản, bỏ hai câu "bản rà soát" chỉ ở màn này (xem ghi chú dưới)
- [x] 6 Gộp PR #20 (merge commit `618f974`, Owner 24/12 "Gộp khi CI xanh")
- [ ] 7 Owner xác nhận xong thì chuyển `plans/done/` (chưa chuyển: còn ghi thử người học thật trên staging và bản RC mới CHƯA CHẠY)

## Ghi chú Phần 2 và màn Cá nhân (24/12)
- **Cửa sổ lỗi:** từ lúc áp migration, staging đòi `terms-review-0.2` và `privacy-review-0.8`. Bản Preview của `main` (client còn gửi 0.1) và bản RC1/1.0.7 không lưu được check-in, buổi tập hay yêu cầu AI cho tới khi PR này gộp (client gửi 0.2/0.8) hoặc bản cũ được cập nhật. Owner đã chấp nhận ở câu 3.
- **Hai câu "bản rà soát":** bản vẽ D1-6 ghi chỉ bỏ "Nội dung sẽ được cập nhật khi chính sách chính thức được phê duyệt" và "Điều khoản, quyền riêng tư và AI: bản rà soát, chưa phải văn bản pháp lý cuối cùng" khi Owner đã duyệt bản 0.8 và 0.2. Owner đã nói "Đồng ý privacy.html, terms.html" nên đã bỏ cả hai ở màn Cá nhân. Câu "Chưa có quyền giáo viên được cấp" giữ nguyên. Nếu Owner chưa muốn bỏ, đảo lại là sửa hai dòng.
- **Người đã bật AI/tin nội dung:** giữ hàng với nút "Rút đồng ý" (đề xuất của bản vẽ); người chưa bật không thấy. Không tắt hộ phía máy chủ.
- **Chưa thêm** câu báo "điều khoản đã cập nhật" cho người cũ (bản vẽ cũng chưa thêm).
