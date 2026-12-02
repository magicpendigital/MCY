<!-- plan-template v1 -->
# Kế hoạch — Chứng chỉ yoga hiện công khai và trang giảng viên đáng tin hơn

Trạng thái: **chờ Owner duyệt bản vẽ và quyết định mục 12** (chưa có dòng mã). Lập trước khi sửa code; đây cũng là phiếu tiếp nhận theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md). Kiểm bằng `npm run check:plan plans/active/2026-12-02-teacher-certificates-public.md`.

## 1. Mục tiêu
Học viên thấy người dạy có đào tạo yoga cụ thể (tên chứng chỉ, nơi cấp, năm, ngày MCY đã xem, link kiểm tra ở nơi cấp nếu có), thay vì chỉ một dấu ✓. Đồng thời trau chuốt trang giảng viên theo thứ tự câu hỏi của học viên. Nguồn: Owner 2/12 ("chứng chỉ yoga nên được show trên MCY"). Phân tích đầy đủ ở [rà soát UX 2/12](../backlog/2026-12-02-teacher-trust-ux-review.md) (TT-01…TT-10).

**Đây là đổi một quyết định đã có.** Đợt B (29/11) quy định học viên không thấy tệp, số hay nơi cấp, chỉ thấy nhãn ✓. Owner nay muốn hiện chứng chỉ; tôi hiểu là hiện **chữ** (tên, nơi cấp, năm), không hiện tệp/ảnh/số chứng chỉ. Nếu Owner muốn hiện cả ảnh, cần quyết riêng (mục 12, Q1) vì rủi ro khác hẳn.

## 2. Tiêu chí xong
- Mỗi chứng chỉ có công tắc riêng của giảng viên "Hiện trên trang giảng viên" (mặc định tắt), kèm đồng ý có phiên bản câu chữ riêng; giảng viên bật/tắt bất cứ lúc nào.
- Chỉ hiện cho học viên khi cùng lúc: Owner đã nhận chứng chỉ, giảng viên đã bật, chưa bị xóa hay thu hồi, hồ sơ công khai đã duyệt, công tắc "hiện tên giảng viên" đang bật. Một điều kiện mất thì chứng chỉ rời bản công khai ngay (cùng cơ chế làm mới như nhãn ✓).
- Bản công khai chỉ chứa: tên chứng chỉ, nơi cấp, năm cấp, tháng MCY nhận, link kiểm tra (https) nếu có. **Không** tệp, ảnh, tên tệp, số/mã chứng chỉ, họ tên in trên chứng chỉ, ghi chú Owner. Test chặn từng thứ.
- Khi Owner nhận, Owner thấy đúng dòng chữ sẽ hiện, kèm nhắc từ dễ thành lời hứa (dùng bộ nhắc có sẵn của hồ sơ); Owner có thể nhận nhưng "không cho hiện công khai".
- Trang giảng viên theo bản vẽ: mục "Chứng chỉ yoga" ngay sau phần đầu; thứ tự Ai dạy → Chứng chỉ → Phù hợp với ai → Thử miễn phí → Lưu ý → Câu chuyện/Cách dạy; dòng khóa ghi thời lượng; bảng giải thích ✓ viết lại theo hai mức ("MCY đã xem" / "Nơi cấp có link tra cứu").
- Thẻ giảng viên trên trang bài học có thể ghi "n chứng chỉ yoga" (đếm bản công khai).
- Giảng viên có nút "Xem trang như học viên" ngay trong "Hồ sơ của tôi" (dữ liệu nháp, ghi rõ chưa hiện cho học viên).
- `npm run check:quick`, `npm run test:unit` (diễn tập PGlite, test publication, handler), `npm run check:ios15`, Playwright liên quan PASS.
- Dải "Giảng viên" ở Khám phá: **làm riêng sau** nếu Owner đồng ý (Q4); không nằm trong lát này.

## 3. Phạm vi sửa
- Backend: một migration (cột/bảng chứa lựa chọn hiện công khai và đồng ý, mở rộng `mcy_teacher_snapshot_refresh` và dựng `teachers[]`), `supabase/functions/_shared/` (`teacherCertificateContract.ts`, `teacherCertificates.ts`, `contentManifestTypes.ts`, `contentPublication`), Edge `teacher-control-plane` và `owner-control-plane`.
- Staff: `src/staff/TeacherCertificates.tsx`, `OwnerCertificatesReview.tsx`, `TeacherProfilePanel.tsx` (xem thử).
- Học viên: `src/courses/TeacherScreen.tsx`, `CourseDetailScreen.tsx`, `contentSnapshot.ts`, CSS trong `src/courses/styles/`. Không đụng runtime bảo vệ.
- Tests: `tests/*-rehearsal.cjs`, `tests/*-handler.test.mjs`, spec Playwright; thêm vào `scripts/run-suite.mjs`.
- Mức rủi ro cao nhất: **R3** — bảng/RPC riêng tư, quyền giảng viên/Owner, đổi bản công khai, dữ liệu cá nhân (bằng cấp), đồng ý có phiên bản.
- Thiết kế (cổng [mcy-design-gate](../../.claude/skills/mcy-design-gate/SKILL.md)): [mock T1–T5](2026-12-02-bulk-visibility-and-teacher-trust-mock.html) **chờ Owner duyệt**; sau khi duyệt chuyển lên canvas. Đợt B đã duyệt B1–B4 (29/11) và xác nhận 1/12; mock này **đổi** trang B3/B4 nên không dùng bản duyệt cũ làm cớ.
- Hiện trạng: nhánh `claude/bulk-visibility-teacher-trust` cắt từ `main` `07e4975`, không có tệp dở của người khác. Hành vi phải giữ: nhãn ✓ bật khi có ≥1 chứng chỉ được nhận và hồ sơ duyệt (không đổi điều kiện), kho riêng `teacher-private`, link xem 5 phút của Owner, "Lưu hồ sơ là gửi" (B5), ẩn hết khi tắt hiện tên giảng viên.

## 4. Cố ý không đụng
- Tệp chứng chỉ và kho `teacher-private`: vẫn riêng tư, không đường công khai.
- Quy tắc bắt buộc chứng chỉ khi mời giảng viên: không làm, chờ Owner hỏi luật sư.
- Điều kiện nhãn ✓: giữ nguyên; chứng chỉ hiện công khai là lớp thêm, không thay nhãn.
- Đánh giá/xếp hạng công khai: chưa làm (Owner 27/11).
- Chứng chỉ có ô hết hạn: không thêm (Owner 29/11); thay vào đó hiện "MCY xem tháng mm/yyyy" để học viên biết độ mới của lần kiểm.
- Bảng cũ `private.mcy_collaboration_*`: không dùng, không sửa.

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| Bảng chứng chỉ riêng tư | Thêm lựa chọn "hiện công khai" + phiên bản đồng ý | Giảng viên (của mình), Owner | Đọc lại quyền thực tế (`anon`, `authenticated`, `service_role`, `PUBLIC`, `TRUNCATE`); RLS bật |
| Làm mới bản công khai (`mcy_teacher_snapshot_refresh`) | Dựng thêm `certificates[]` theo điều kiện mục 2 | Học viên; nhãn ✓ | Diễn tập PGlite: xóa/thu hồi/tắt bật → rời bản công khai ngay; nhãn không đổi |
| `content-published` manifest `teachers[]` | Thêm `certificates[]`: `{title, issuer, year, month_seen, verify_url?}` | App học viên (app cũ bỏ qua trường lạ) | Test publication: không lọt tệp, tên tệp, số, email, ghi chú; trường lạ vẫn được phân tích an toàn |
| `contentSnapshot.ts` (`parseTeachers`) | Phân tích trường mới, giới hạn độ dài/số lượng, chỉ `https` | Học viên | Test từ chối HTML, URL không https, quá 5 mục |
| `TeacherScreen` / `CourseDetailScreen` | Mục chứng chỉ, thứ tự mới, thẻ thêm dòng đếm | Mọi học viên | Playwright 390 px; `check:ios15` |
| Link kiểm tra ở nơi cấp | Liên kết ngoài mở từ app | Học viên | `rel="noopener noreferrer"`, `https` bắt buộc; trong app Android mở bằng trình duyệt hệ thống (cần kiểm trên máy thật, CHƯA CHẠY) |
| Owner nhận chứng chỉ | Thêm bước xem dòng chữ công khai | Owner | Playwright; nhật ký không chứa nội dung hồ sơ |
| Play Data safety | Chữ chứng chỉ công khai (đã có ảnh GV công khai ở B4) | Owner | Ghi vào danh sách rà Data safety và `privacy.html` trước bản phát hành rộng; **Owner duyệt chữ** |

## 6. Bảo mật
- Bằng cấp là thông tin cá nhân của giảng viên: chỉ hiện khi giảng viên chủ động bật **và** Owner đã nhận; mỗi chứng chỉ một đồng ý có phiên bản; tắt là rời bản công khai ngay.
- Chữ công khai là đầu vào không tin cậy: tên và nơi cấp ≤ 120 ký tự, không `<` `>`, không ký tự điều khiển (đã có `validCertificate`); link chỉ `https`, ≤ 300 ký tự; hiển thị bằng văn bản thuần, không HTML.
- Chống giả mạo: MCY chỉ nói "đã xem" (kèm tháng); không dùng chữ "xác thực" trừ khi có link kiểm tra do nơi cấp; không tự kiểm link tra cứu (Owner kiểm khi nhận).
- Lộ thông tin: không số chứng chỉ, họ tên, tệp. Kho riêng không đổi.
- Quyền: giảng viên chỉ đổi lựa chọn của chính mình; Owner thu hồi/không cho hiện được mọi chứng chỉ; RPC kiểm lại vai bên trong.
- Xung đột nghiệp vụ trả `PT409`; khóa lạc quan theo revision như B2.
- Không bí mật mới; không gửi dữ liệu ra dịch vụ ngoài.

## 7. Hoàn tác
- Tắt công tắc "hiện tên giảng viên" ẩn cả trang và chứng chỉ; Owner có thể thu hồi từng chứng chỉ; Owner có thể đặt "không cho hiện công khai".
- Migration chỉ thêm (expand-only); gỡ tính năng = ngừng dựng `certificates[]` và xuất bản lại bản công khai; cột thừa để nguyên.
- Mã: revert commit merge từng lát. Giới hạn: bản công khai đã tải còn trong bộ nhớ đệm máy học viên tới lần mở sau.

## 8. Các bước
| Bước | Nội dung | Ai làm (agent/mca) | Cỡ |
|---|---|---|---|
| 1 | Bản vẽ T1–T5 (mock) | agent | S |
| 2 | Owner duyệt bản vẽ, trả lời mục 12 | Owner | S |
| 3 | Lát C1: migration lựa chọn hiện công khai + đồng ý + dựng `certificates[]`; diễn tập PGlite | agent | L |
| 4 | Lát C2: Edge giảng viên/Owner (bật/tắt, nhận kèm dòng chữ), test handler | agent | M |
| 5 | Lát C3: app học viên (mục chứng chỉ, thứ tự trang, thẻ, ✓ viết lại), iOS 15 | agent | M |
| 6 | Lát C4: "Xem như học viên" cho giảng viên; thước đo "trang đầy đủ" | agent | M |
| 7 | Cổng R3, QC độc lập, rà `privacy.html`/Data safety | agent + người kiểm | M |
| 8 | Áp staging từng lát theo `mcy-supabase-rollout` (khi Owner yêu cầu) | agent khi Owner yêu cầu | M |
| 9 | Giảng viên bật thử một chứng chỉ thật, Owner nhận, xem trên Preview | Owner + GV | S |

## 9. Cách thử
1. Mở mock T1–T5 để xem trang giảng viên mới, phía giảng viên và phía Owner.
2. Sau khi có mã và áp staging: giảng viên bật "Hiện trên trang giảng viên" cho một chứng chỉ đã được nhận; Owner đọc dòng chữ và nhận; mở Preview, vào một khóa của giảng viên, thấy "n chứng chỉ yoga" ở thẻ và mục chứng chỉ ở trang.
3. Giảng viên tắt công tắc hoặc xóa chứng chỉ: mục biến mất ở lần mở app sau.

## 10. Lệnh kiểm
- `npm run check:quick`, `npm run test:unit`, `npm run check:ios15`
- Diễn tập PGlite mới, `node --test tests/content-publication.test.mjs` và test handler.
- `MCY_PLAYWRIGHT_CHANNEL=msedge npx playwright test tests/teacher-profile-wave-b.spec.ts <spec mới> --timeout=90000`
- Đọc lại quyền thực tế trên staging sau khi áp. iPhone iOS 15 thật, TalkBack, máy tính bảng: CHƯA CHẠY.

## 11. Rủi ro còn lại
- [CAO] Nội dung chứng chỉ do giảng viên tự nhập; Owner chỉ xem ảnh chụp, không có cách kiểm tra độc lập với nơi cấp. Người học có thể hiểu "đã xem" thành "được bảo đảm". Chữ phải do Owner chốt, và tôi chưa rà pháp lý về việc công bố bằng cấp giảng viên hay quảng cáo dịch vụ dạy; kế hoạch đợt B ghi "hỏi luật sư" trước khi bắt buộc chứng chỉ, nên Owner cần quyết có cần hỏi trước khi hiện công khai không (Q2).
- Chữ nơi cấp có thể bị gõ nhầm tên tổ chức uy tín: Owner phải đối chiếu khi nhận.
- Học viên hiểu nhãn thế nào: chưa thử với người thật.
- Link ngoài mở trong app Android: hành vi trên máy thật CHƯA CHẠY.

## 12. Cần duyệt
- Q1: hiện **chữ** (đề xuất) hay cả ảnh chứng chỉ. Tôi khuyên chỉ chữ.
- Q2: có cần Owner hỏi luật sư/xem pháp lý trước khi hiện công khai không (quyết định của Owner; tôi không tư vấn pháp lý). Đề xuất: làm mã và staging, **chưa đưa lên bản học viên thật** tới khi Owner trả lời.
- Q3: đổi ảnh trang giảng viên từ 64 lên 96 px (đổi quyết định B3).
- Q4: dải "Giảng viên" ở Khám phá làm sau, kế hoạch riêng (TT-02).
- Q5: chữ ★ ở mock (tên mục, bảng giải thích, nhắc "không thay thế ý kiến bác sĩ").
- Áp migration, deploy Edge và push `origin/main`: chỉ khi Owner yêu cầu trong task.

## Progress
- [x] 1 Bản vẽ: mock T1–T5 (2/12), chờ Owner
- [ ] 2 Owner duyệt
- [ ] 3 C1 migration
- [ ] 4 C2 Edge
- [ ] 5 C3 app học viên
- [ ] 6 C4 xem như học viên
- [ ] 7 Cổng R3 và QC
- [ ] 8 Staging
- [ ] 9 Thử thật
