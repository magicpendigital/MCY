<!-- plan-template v1 -->
# Kế hoạch — Nhãn bài của giảng viên cho Chút (CL3)

Trạng thái: **ĐÃ ĐÓNG 20/12/2026** (Owner xác nhận đóng 20/12/2026 (chat), "theo đề xuất"; mọi ô tiến độ đã xong). Ghi chú trạng thái cũ ngay dưới đây giữ làm lịch sử: **CL3 đã push `main` (13/12, đến `624917f`) và Edge `owner-control-plane` đã deploy lên staging (v54, 13/12). Migration nhỏ `20261213015031_content_list_labels_missing.sql` đã ÁP staging 13/12 (theo yêu cầu Owner) và mã thẻ danh sách đã push.** Lập **trước khi sửa code**; đây cũng là phiếu tiếp nhận (intake) theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md). Kiểm bằng `npm run check:plan plans/done/2026-12-13-lesson-labels-for-chut.md`. Khi xong, cập nhật `PLAN.md`. Là bước 3 của [CL2](../active/2026-12-13-chut-wider-suggestions.md): chuẩn bị dữ liệu để giai đoạn B (quy tắc) và C (AI trả phí) dùng.

## 1. Mục tiêu
Owner 13/12: "Bổ sung các nhãn đề xuất vào workspace của giảng viên. Khi giảng viên tạo nội dung thiếu, hiện cảnh báo và ghi chú để giảng viên hiểu vai trò và tầm quan trọng của những nội dung đó." Mục tiêu: form "Tạo bài video" của giảng viên có thêm một bước **"Nhãn cho Chút"** khai nhịp, nằm sàn, mức hướng dẫn (bắt buộc để Chút dùng bài) và ý định, năng lượng, hoàn cảnh (nên có); thiếu nhãn thì hiện cảnh báo nói rõ hậu quả và lý do. Nhãn lưu cùng phiên bản bài, Owner thấy khi duyệt. **Chưa** đưa nhãn tới học viên và chưa đổi cách Chút chọn bài (đó là giai đoạn B, kế hoạch riêng).

Hiện giảng viên chỉ khai: link, tên, tóm tắt, thời lượng, khung hình, vùng (5 lựa chọn), thẻ tự do. Chỉ 12/51 bài có vùng; nhãn sâu hơn chỉ nằm ở danh mục AI do Owner gắn tay (6 mục).

## 2. Tiêu chí xong
- Form bài có bước "Nhãn cho Chút" (bước 3; Xem và Gửi thành bước 4–5) với: **bắt buộc để Chút dùng:** vùng (≥1, lấy lại ô hiện có), nhịp (chậm / vừa), nằm sàn (có / không), mức hướng dẫn (nhiều / ít). **Nên có:** ý định (thả lỏng / bắt nhịp / tập trung), năng lượng người tập hợp với bài (5 mức), hoàn cảnh (tối đa 3 trong: ngồi nhiều, người mới, tập trên ghế, nhẹ khớp, trước khi ngủ).
- Mỗi nhãn có nút "?" giải thích **vì sao cần**; đầu bước có ghi chú vai trò chung (chữ NHÁP ở mục 4b).
- Thiếu nhãn bắt buộc: khung cảnh báo nêu **thiếu gì** và **hậu quả** ("Chút chưa dùng bài này"); vẫn lưu nháp và gửi duyệt được (không chặn), bài hiện nhãn "Chưa đủ nhãn" trong danh sách bài của giảng viên.
- Owner thấy nhãn và dấu "Chưa đủ nhãn" khi xem bài chờ duyệt; nhãn nằm trong phiên bản bất biến (đổi nhãn = phiên bản mới, như mọi thay đổi nội dung).
- Server chỉ nhận đúng các khóa và giá trị trên; từ chối khóa lạ, nhãn tuổi/y tế (không có trong danh sách), quá 3 hoàn cảnh.
- `npm run check:quick`, `test:unit` (test hợp đồng, test cảnh báo thiếu nhãn), `check:runtime`, `check:ios15`, spec form bài giảng viên xanh.

## 3. Phạm vi sửa
- Vùng nhân viên (không chạm học viên): `src/staff/LessonWizard.tsx` (bước mới, cảnh báo, "?"), `src/staff/lessonLabels.ts` (mới: từ vựng, kiểm đủ nhãn, câu cảnh báo; cùng từ vựng với `aiCatalog.ts`), danh sách bài của giảng viên (nhãn "Chưa đủ nhãn"), màn Owner xem bài chờ duyệt, `src/staff/` CSS liên quan, hướng dẫn trợ giúp (`HelpToggle` topics).
- Backend: `supabase/functions/_shared/contentWorkspaceContract.ts` (thêm khóa `labels` vào danh sách khóa cho phép của `video_lesson`, kiểm giá trị), có test hợp đồng; Edge hàm nội dung phải **deploy lại** để nhận khóa mới (chỉ khi Owner yêu cầu). Không migration: payload là `jsonb`, kiểm ở Edge.
- Mức rủi ro cao nhất: **R2** theo [review matrix](../../.claude/skills/mcy-change-review/references/review-matrix.md), vì đổi hợp đồng ghi nội dung và form giảng viên; không đổi RLS, bảng hay dữ liệu học viên.
- Thiết kế (cổng [mcy-design-gate](../../.claude/skills/mcy-design-gate/SKILL.md)): **chưa có Owner duyệt, bản vẽ CL3 đã đặt lên canvas ngày 13/12, chờ duyệt** trước khi viết mã.
- Hiện trạng: `main` sau `467d0ba` cộng giai đoạn A của CL2; tệp dở của người khác: không. Hành vi phải giữ: form 4 bước hiện có, tự lưu nháp trên máy, "Sửa bài tạo phiên bản mới", bài cũ không có nhãn vẫn mở và sửa được.

## 4. Cố ý không đụng
- Cách Chút chọn bài, bản công khai (`manifest.json`, `contentPublication.ts`), app học viên: nhãn chưa tới học viên (giai đoạn B).
- Danh mục AI lớp 2 do Owner gắn (`aiCatalog.ts`, `set_ai_catalog`): giữ nguyên; sau này có thể điền sẵn từ nhãn giảng viên, để kế hoạch B/C.
- Vùng chi tiết (cổ, lưng trên, khớp…): quá chi tiết cho giảng viên, vẫn do Owner gắn ở danh mục AI.
- Bài đọc, nhóm bài, lớp trực tuyến.
- Không điền hộ nhãn cho bài cũ: nhãn là lời giảng viên khai.

### 4b. Chữ NHÁP (chưa chốt, Owner duyệt cùng bản vẽ)
- Đầu bước: "Nhãn để Chút gợi ý đúng bài. Khi học viên chọn một vùng, Chút chọn bài dựa vào các nhãn bạn khai ở đây. Bài thiếu nhãn vẫn xem được trong Khám phá, nhưng Chút sẽ chưa gợi ý."
- Trung thực: "Khai đúng với bài, không khai theo mong muốn. Nhãn không phải lời hứa về cơ thể người tập và không dùng để chẩn đoán. Owner sẽ xem lại nhãn khi duyệt."
- Cảnh báo thiếu: "Bài này chưa đủ nhãn: còn thiếu {danh sách}. Bạn vẫn lưu và gửi được, nhưng Chút sẽ chưa dùng bài này cho tới khi đủ."
- "Vì sao cần" từng nhãn: Vùng: Chút chọn bài theo vùng học viên chọn. Nhịp: để xếp bài chậm trước cho người mới hoặc hôm mệt. Nằm sàn: người ở văn phòng hoặc không tiện nằm cần bài không nằm sàn; khai sai sẽ gợi ý nhầm. Mức hướng dẫn: nhiều hợp người mới, ít hợp người đã quen. Ý định, năng lượng, hoàn cảnh: giúp gợi ý chính xác hơn, không bắt buộc; hoàn cảnh chọn tối đa 3 và chỉ chọn khi bài thật sự hợp.

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| Form "Tạo bài video" | Thêm bước 3, stepper 5 bước | Giảng viên; tự lưu nháp trên máy (`LocalLesson` có bản cũ 4 bước: phải đọc được) | test form + test đọc nháp cũ |
| Hợp đồng ghi bài (`contentWorkspaceContract`) | Thêm khóa `labels` (tùy chọn) | Mọi nơi ghi/duyệt bài; bản cũ không có `labels` vẫn hợp lệ | test hợp đồng, test PGlite chuỗi nội dung nếu có |
| Phiên bản bất biến, hash nội dung | Payload có thêm `labels` thì hash đổi cho bài mới | Duyệt theo hash; bài cũ giữ hash cũ | không sửa phiên bản đã duyệt |
| Danh sách bài của giảng viên, màn Owner chờ duyệt | Nhãn "Chưa đủ nhãn", hiện nhãn | Owner duyệt hàng loạt, giới hạn 50 | spec Owner/teacher liên quan |
| Bản công khai, app học viên | **Không đổi** | Học viên | Mục 4 |
| Trợ năng, ngôn ngữ | Nút "?" bằng nút thật, chữ tiếng Việt; thêm vào trợ giúp | Giảng viên | mcy-brand-ux; chữ NHÁP |
| iOS 15 | Staff chạy trên web, vẫn không dùng API mới | — | `check:ios15` |

## 6. Bảo mật
- Server là chỗ kiểm duy nhất: danh sách khóa và giá trị cố định (enum), `contexts` tối đa 3, không chuỗi tự do (không chèn nội dung), không nhãn tuổi hay y tế.
- Nhãn là **lời giảng viên khai**; Owner rà khi duyệt; Chút (giai đoạn B) chỉ dùng bài Owner đã bật. Nhãn liên quan an toàn (nằm sàn, nhẹ khớp) phải có chữ nhắc Owner kiểm.
- Không dữ liệu học viên, không bí mật, không bảng/RPC mới. Deploy Edge chỉ khi Owner yêu cầu trong task này.

## 7. Hoàn tác
- Hoàn tác commit gỡ bước nhãn; khóa `labels` đã lưu trong phiên bản cũ vô hại (khóa tùy chọn; nếu gỡ khỏi hợp đồng, phải giữ cho phép đọc để bản đã lưu không bị từ chối).
- Không có công tắc dữ liệu; Edge cũ chỉ từ chối bài có `labels` nên giảng viên không lưu được nhãn cho tới khi deploy.

## 8. Các bước
| Bước | Nội dung | Ai làm (agent/mca) | Cỡ |
|---|---|---|---|
| 1 | Vẽ bản CL3 trên canvas (bước nhãn, cảnh báo, "?", danh sách, màn Owner); Owner duyệt chữ NHÁP và các nhãn | agent + Owner | M |
| 2 | Hợp đồng `labels` + test hợp đồng (viết test trước) | agent | S |
| 3 | `lessonLabels.ts` + bước form + cảnh báo + nhãn danh sách + hiển thị cho Owner; test; spec | agent | M |
| 4 | Rà soát độc lập, cổng R2, gộp `main` cục bộ, cập nhật `PLAN.md` | điều phối | S |
| 5 | (Khi Owner yêu cầu) deploy Edge nội dung lên staging theo skill rollout, đọc lại phiên bản và trạng thái | điều phối | S |

## 9. Cách thử
1. Đăng nhập tài khoản giảng viên thử, "Tạo bài video", dán một link, qua bước 2 tới bước 3 "Nhãn cho Chút".
2. Bỏ trống nhịp: thấy khung cảnh báo nêu thiếu gì và Chút chưa dùng bài; bấm "?" thấy vì sao cần.
3. Điền đủ: cảnh báo biến mất; lưu và gửi Owner; danh sách bài không còn "Chưa đủ nhãn".
4. Owner mở bài chờ duyệt: thấy nhãn.
5. Mở một bài cũ: có "Chưa đủ nhãn", vẫn sửa được.

## 10. Lệnh kiểm
- `npm run check:quick`; `npm run check:plan`.
- `npm run test:unit`, `npm run check:runtime`, `npm run check:ios15` (tĩnh); Playwright (Windows: `MCY_PLAYWRIGHT_CHANNEL=msedge`, `--timeout=90000`) spec form giảng viên và Owner.
- Staging thật (deploy Edge, giảng viên thật lưu nhãn, Owner đọc lại): **CHƯA CHẠY** cho tới khi Owner yêu cầu. Kiểm trên iPhone iOS 15 và Android: **CHƯA CHẠY**.

## 11. Rủi ro còn lại
- Giảng viên khai nhãn sai hoặc cho qua loa (nhất là nằm sàn, hoàn cảnh); Owner rà khi duyệt, nhưng đó là lời khai, không phải đo.
- Form dài thêm một bước: có thể khiến giảng viên bỏ dở; vì vậy chỉ 4 nhãn bắt buộc, còn lại không chặn.
- Nhãn mới chưa tới học viên và chưa làm Chút rộng hơn cho tới giai đoạn B; giữa chừng Owner thấy "Chưa đủ nhãn" trên toàn bộ bài cũ cho tới khi giảng viên sửa hoặc dựng lại bộ bài.
- Bản nháp 4 bước đang lưu trên máy giảng viên phải đọc được sau khi form thành 5 bước (có test).

## 12. Cần duyệt
1. **Bản vẽ CL3 trên canvas** (bước "Nhãn cho Chút", cảnh báo, "?", dấu "Chưa đủ nhãn", màn Owner) và chữ NHÁP ở mục 4b.
2. **Danh sách nhãn:** bắt buộc = vùng, nhịp, nằm sàn, mức hướng dẫn; nên có = ý định, năng lượng, hoàn cảnh (tối đa 3 trong 5). Muốn thêm hoặc bớt nhãn thì nói trước khi viết mã.
3. **Cảnh báo không chặn:** thiếu nhãn vẫn lưu và gửi được (đề xuất), hay chặn gửi khi thiếu nhãn bắt buộc?
4. **Deploy Edge lên staging** khi xong mã (cần Owner yêu cầu riêng).

## Progress
- [x] 1 Lập kế hoạch (13/12, chưa sửa mã)
- [x] 2 Bản vẽ CL3 trên canvas, Owner duyệt (13/12: duyệt bản vẽ và chữ NHÁP; 4 nhãn bắt buộc, 3 nhãn tùy chọn; cảnh báo không chặn lưu/gửi; Edge và push chờ yêu cầu riêng)
- [x] 3 Hợp đồng `labels` + test (`contentWorkspaceContract.ts`, `tests/lesson-labels.test.mjs`)
- [x] 4 Bước form, cảnh báo, hiển thị cho Owner + test (làm xong 13/12; rà soát độc lập không thấy lỗi dữ liệu; đã sửa 3 điểm nhỏ). **Lệch so với bản vẽ, đã xử lý 13/12 (Owner: "Có làm migration nhỏ"):** RPC `mcy_content_list` không trả nội dung bài nên thẻ ở danh sách cần migration nhỏ `20261213015031_content_list_labels_missing.sql` (thêm khóa dẫn xuất `labels_missing` cho bài video, không trả payload; drift guard md5 `23d9cd72…` đọc trên staging; diễn tập `tests/content-list-labels-rehearsal.cjs` 6/6 PASS). Client đã sẵn sàng và không hiện thẻ khi máy chủ chưa trả khóa. **Đã áp lên staging 13/12 (version `20261213015031`); đọc lại: security definer, search_path rỗng, EXECUTE chỉ service_role, số liệu không đổi (71/77/77/63), Owner gọi thấy 71 mục, 51 bài video đều "chưa đủ nhãn" (chưa bài nào khai), không lộ payload.**
- [x] 5 Rà soát, gộp `main`, `PLAN.md` (cổng R2 xong; commit trên `main` cục bộ). **Owner đã yêu cầu (13/12) và đã làm:** deploy Edge `owner-control-plane` (v53→v54, ACTIVE, `verify_jwt` true, gọi không đăng nhập trả 401), rồi push `main` (`af7ccdd..624917f`). Cũng 13/12: thêm nút "Bỏ chọn" cho 3 nhãn bắt buộc (`624917f`). Lùi Edge sau khi đã có bài gắn nhãn thì các bài đó rơi khỏi snapshot học viên.
