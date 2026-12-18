# Kế hoạch trong `plans/active/` cần Owner xác nhận để đóng (17/12/2026)

> Bằng chứng và danh sách hỏi, **không phải chỉ dẫn**. Gói P0-2 chỉ chuyển sang `plans/done/` các kế hoạch mà PLAN.md hoặc chính kế hoạch ghi rõ "Owner xác nhận" hoặc "bị thay thế": 14/11 roadmap (thay thế), X0–X3, teacher-invite-existing-account. Các kế hoạch dưới đây **trông đã xong nhưng chưa có câu xác nhận của Owner**, nên không bị chuyển. Owner trả lời "đóng" hoặc "giữ" cho từng nhóm; agent chỉ chuyển sau khi có câu đó (và ghi vào PLAN.md mục 3, dòng 20). Tên tệp bỏ tiền tố ngày; đường dẫn đầy đủ là `plans/active/<ngày>-<tên>.md`.

## Kết quả (18/12/2026): Owner trả lời "Đóng"

Owner trả lời "Đóng" cho dòng 20 của bảng việc chờ Owner (trong chat, 18/12/2026). Agent chỉ chuyển các kế hoạch mà câu hỏi trong bảng dưới đây là "Đóng?" hoặc có "Đóng" là lựa chọn đầu tiên; các dòng ghi "Giữ", hỏi có điều kiện về sau hoặc tách "đóng phần này, giữ phần kia" **không** bị chuyển (câu "Đóng" không đủ rõ cho chúng). Mỗi kế hoạch đã chuyển có banner "ĐÃ ĐÓNG 18/12/2026" ở đầu; không ghi thêm bản duyệt nào của Owner.

**Đã chuyển sang `plans/done/` (33):**
- Nhóm 1 (15): three-tap-guest-path, teacher-authoring-s0, teacher-course-groups-s1, mcy-content-share-and-standardise, owner-workspace-w2, teacher-workspace-w1, bulk-share-for-comment, owner-bulk-review-lessons-courses, review-limit-50-owner-list, transfer-lectures-to-teacher, teacher-editing-reading-units-guidance, course-expert-reviewed-switch, dong-bo-du-lieu (hai rủi ro QC mở ở §11 vẫn còn), teacher-consent-versions, teacher-wording-vi-en.
- Nhóm 2 (17): ai-s6-owner-screen, ai-free-tier-consent, ai-s7-layer2, ai-s8-intent-parser, ai-s9-layer3b, ai-u4-client-layer2, ai-ui-build, ai-anthropic-workspace, ai-u5-three-parts (AI vẫn tắt, cổng M3 giữ nguyên); lc0-backend (§12 vẫn mở), lc0-ui-learner, lc0-ui-staff, lc1a-notifications-backend, lc1a-ui, lc2-proposals-backend, lc2-ui, lc3-c1-deadlock-fix (công tắc lớp online vẫn tắt).
- Nhóm 3 (1): repo-restructure.

**Còn ở `plans/active/` vì câu hỏi là "Giữ", có điều kiện hoặc tách phần (không chuyển):** teacher-profile-wave-b và teacher-workspace-wave-a (hỏi "đóng phần đã thử, giữ phần GV1"), x2-invite-open-count (giữ tới RC1), teacher-certificates-public và bulk-visibility (giữ tới Owner Day #1), ai-provider-gateway, ai-decision-layer, ai-companion-direction (giữ tới M3), nhóm Chút (7 kế hoạch, không hỏi), lc3d-* và lc3-teacher-* còn lại và lc3-owner-content-list-and-q7 và lc3-teacher-deletion-request (giữ tới ký Q10), f0-lc0-entitlements-cohorts, editors-choice, lc1-reminders, lc2-teacher-created-classes (giữ), early-access-and-feedback, early-access-backend-1a, early-access-ui-e3, feedback-backend-1b, owner-copy-contact ("đóng sau khi bật dùng thử sớm"), ux-sequence, teacher-pilot, cùng kế hoạch chủ, B1 cutover, đo lường ẩn danh P1-1, seven-day-programme và hai mock HTML. Cần Owner trả lời lại riêng nếu muốn đóng thêm.

## Nhóm 1 — đã ở `main`/staging, chờ Owner hoặc GV1 thử (cũng là mục 3 PLAN.md)
| Kế hoạch | Bằng chứng một dòng | Câu hỏi cho Owner |
|---|---|---|
| three-tap-guest-path | Đã gộp (`a89ed98`); còn chờ Owner đọc nguyên văn chữ Hôm nay | Đã đọc và duyệt chữ? Đóng? |
| teacher-authoring-s0, teacher-course-groups-s1 | Có trên staging/`main`; ghi "chờ Owner/GV1 thử" | Đã thử "Bài video của tôi" và tạo khóa? Đóng? |
| mcy-content-share-and-standardise, owner-workspace-w2, teacher-workspace-w1 | Đã gộp; W2 còn mục thử thẻ Giảng viên/"Cần Owner xử lý" | Đã thử? Đóng? |
| bulk-share-for-comment | Owner thử 29/11 và cho 6 góp ý (đã dẫn tới workspace v2) | Đóng vì đã thay bằng v2? |
| owner-bulk-review-lessons-courses, review-limit-50-owner-list, transfer-lectures-to-teacher | Đã làm; chuyển 41/41; còn chờ Owner duyệt nội dung (39 video + 2 khóa) | Đã duyệt hàng chờ? Đóng? |
| teacher-editing-reading-units-guidance, course-expert-reviewed-switch | E2 và công tắc có trên Preview; chưa có lần thử Owner | Đã thử? Đóng? |
| teacher-profile-wave-b, teacher-workspace-wave-a | B5 chạy tốt; Wave A Owner thử 29/11; còn "Lưu hồ sơ" thật bằng GV1 và máy tính bảng/iPhone | Đóng phần đã thử, giữ phần GV1? |
| dong-bo-du-lieu | Owner thử 1/12 đồng bộ đúng; còn 2 rủi ro QC mở ở §11 | Chấp nhận rủi ro để đóng? |
| x2-invite-open-count (X2b) | Áp staging 30/11; Edge JWT thật, Zalo/Messenger, iPhone thật: CHƯA CHẠY | Giữ tới RC1? |
| teacher-certificates-public, bulk-visibility | Đã có; còn thử phiên thật, chữ `privacy.html` 0.7 mục 9, mock T1–T5 | Giữ tới Owner Day #1? |
| teacher-consent-versions, teacher-wording-vi-en | Đã ở `main`; chữ là bản duyệt, chưa có biên bản đóng | Đóng? |

## Nhóm 2 — Chút, lớp online, dùng thử sớm, AI (mã ở `main`, công tắc tắt)
| Kế hoạch | Bằng chứng một dòng | Câu hỏi cho Owner |
|---|---|---|
| ai-s6-owner-screen, ai-free-tier-consent, ai-s7-layer2, ai-s8-intent-parser, ai-s9-layer3b, ai-u4-client-layer2, ai-ui-build, ai-anthropic-workspace, ai-u5-three-parts | PLAN cũ: S0–S9 và U1–U5 ở `main`, AI **tắt**; s6 ghi "chờ duyệt" | Đóng từng lát (mã xong) và giữ nguyên các cổng M3, hay giữ cả nhóm tới M3? |
| ai-provider-gateway, ai-decision-layer, ai-companion-direction | Hướng và cổng AI còn chờ quyết định Owner (mục 3 #27–28) | Giữ tới M3 |
| chut-and-online-courses, chut-l1-upgrade, chut-invite-friends, chut-wider-suggestions, lesson-labels-for-chut, chut-lesson-pool, chut-remaining-tasks | Phase 0–2: **giữ ở active** theo chỉ dẫn P0-2 | Không hỏi |
| lc0-backend, lc0-ui-learner, lc0-ui-staff, lc1a-notifications-backend, lc1a-ui, lc2-proposals-backend, lc2-ui, lc3-c1-deadlock-fix | Đã ở `main`/staging, công tắc tắt; lc1a-ui: Owner duyệt chữ và bật `in_app_enabled` 13/12 nhưng chưa có câu chấp nhận; lc0-backend §12 chờ mặc định QC | Đóng từng lát hay giữ tới khi bật lớp online? |
| lc3d-backend-r3, lc3d-leaver-id-and-republish, lc3d-owner-content-ui, lc3-teacher-screens-design, lc3-teacher-screens-code, lc3-owner-content-list-and-q7, lc3-teacher-deletion-request | Đã làm; chờ chữ pháp lý xóa tài khoản GV (Q10) và mục thử Owner | Giữ tới khi ký Q10? |
| f0-lc0-entitlements-cohorts, editors-choice, lc1-reminders, lc2-teacher-created-classes | Kế hoạch mẹ/chưa có mã hoặc chờ duyệt; mục M3 | Giữ |
| early-access-and-feedback, early-access-backend-1a, early-access-ui-e3, feedback-backend-1b, owner-copy-contact | Đã ở `main`/staging; công tắc nguồn dùng thử sớm tắt; chữ liên hệ Owner đã cấp | Đóng sau khi bật dùng thử sớm? |

## Nhóm 3 — lộ trình/hạ tầng cũ
| Kế hoạch | Bằng chứng một dòng | Câu hỏi cho Owner |
|---|---|---|
| repo-restructure | Bước 1–6 xong, "bước 7 là kế hoạch riêng"; PLAN cũ ghi tách tệp điểm nóng xong | Đóng? |
| ux-sequence | Bước 4–7 chưa làm | Giữ hay đưa vào backlog sau M1? |
| teacher-pilot | P0 bước 6–8, P1, P2 chưa xong | Giữ tới khi mời GV1 theo mục 3 #17 |

Tài sản đi kèm (giữ cùng kế hoạch của chúng): `expert-switch-mock.html`, `2026-12-02-bulk-visibility-and-teacher-trust-mock.html`.

Con số (17/12, trước khi đóng): `plans/active/` còn 70 tệp. Sau khi đóng 33 kế hoạch ngày 18/12/2026 và thêm kế hoạch B1 cutover và đo lường P1-1, còn 39 tệp ở `plans/active/`; mục tiêu "≤ 12" của kế hoạch chủ cần thêm các câu trả lời riêng ở trên.
