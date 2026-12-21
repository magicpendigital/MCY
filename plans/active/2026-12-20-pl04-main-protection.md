<!-- plan-template v1 -->
# Kế hoạch — PL-04 bảo vệ nhánh `main` (chỉ commit CI xanh mới tới miền công khai)

Trạng thái: đã duyệt (20/12/2026). Lập **trước khi sửa code**; đây cũng là phiếu tiếp nhận (intake) theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md). Kiểm bằng `npm run check:plan plans/active/2026-12-20-pl04-main-protection.md`. Khi xong, cập nhật `PLAN.md`.

## 1. Mục tiêu
Miền `motchutyoga.magicpendigital.com` chạy theo `main` (Vercel Preview). Hiện `main` **chưa được bảo vệ** (đọc ngày 20/12: `branches/main/protection` trả 404, chưa có ruleset), nên một commit CI đỏ vẫn lên miền công khai (đã xảy ra: `main` đỏ nhiều ngày do `release-profile.json`, F-T2-10, F-O1-11, F-T1-10). Owner chọn **cơ chế A của OD-02** ("Ghi tất cả", 20/12) và duyệt thứ tự "PL-04 → PL-02 → PL-18 + F-P2-09 → PL-05" (chat 20/12): bật branch protection cho `main` với check bắt buộc, đưa mọi thay đổi vào `main` qua pull request, và sửa quy trình trong AGENTS.md, BRANCH_HYGIENE và PLAN.md cho khớp.

## 2. Tiêu chí xong
- `gh api repos/magicpendigital/MCY/branches/main/protection` trả về các check bắt buộc `verify`, `runtime (1/4)`, `runtime (2/4)`, `runtime (3/4)`, `runtime (4/4)`.
- Một lần thử thật: PR có test đỏ **không** gộp được; PR xanh gộp được; `git push origin main` trực tiếp bị từ chối.
- Sau 3 lần gộp liền, `gh api repos/magicpendigital/MCY/deployments` không có bản triển khai lên miền công khai cho commit CI đỏ.
- AGENTS.md (mục Branches and outside actions), `docs/quality/BRANCH_HYGIENE.md` và hai dòng mâu thuẫn trong `PLAN.md` (dòng "CI" mục 4 ghi "chưa có branch protection"; dòng "CI" mục 5 ghi "`main` đỏ do mirror" đã cũ) khớp với thực tế. `npm run check:quick` xanh (gồm `tests/agents-size.test.mjs`).

## 3. Phạm vi sửa
- Cài đặt GitHub của repo (ngoài kho): một lệnh `gh api -X PUT repos/magicpendigital/MCY/branches/main/protection`, cần Owner ra lệnh trong việc này (mục 12).
- Tệp trong kho: `AGENTS.md`, `docs/quality/BRANCH_HYGIENE.md`, `PLAN.md`, kế hoạch này. Vùng "Docs / brand". Không đụng mã ứng dụng, workflow, runtime bảo vệ.
- Mức rủi ro cao nhất: R3 theo [review matrix](../../.claude/skills/mcy-change-review/references/review-matrix.md), vì đây là cổng CI/phát hành và đổi quy tắc làm việc của mọi agent.
- Thiết kế (cổng [mcy-design-gate](../../.claude/skills/mcy-design-gate/SKILL.md)): miễn, không có màn hình người dùng.
- Hiện trạng: `main` = `fce2be6`; `verify` xanh, 4 phần `runtime` đang chạy lúc lập kế hoạch; tên check đọc từ `commits/fce2be6/check-runs`. Không có tệp dở của người khác. Hành vi phải giữ: mỗi lần gộp vào `main` vẫn dựng Vercel Preview; workflow `quality.yml` chạy cho cả `push` và `pull_request`.

## 4. Cố ý không đụng
- `.github/workflows/quality.yml`: tên job `verify` và `runtime (n/4)` là tên check bắt buộc; đổi tên job sẽ làm PR kẹt vĩnh viễn, nên không đổi trong việc này.
- Nhánh `production` (cơ chế C của OD-02): làm ở giai đoạn Vercel Production (P2-4), không phải bây giờ.
- Cài đặt Vercel ("Ignored Build Step", cơ chế B): không dùng; A đã đủ cho mục tiêu.
- Gói GitHub: không cần nâng cấp, repo công khai nên branch protection dùng được.

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| Đẩy thẳng `main` | Bị từ chối từ khi bật (nếu chọn "áp cho cả admin", mục 12 câu 1) | Mọi agent và Owner; quy trình AGENTS.md cũ ("push `origin/main` khi Owner yêu cầu") | Sửa AGENTS.md cùng thay đổi: đi qua PR |
| Gộp vào `main` | Chỉ qua PR có đủ 5 check xanh | Vercel Preview vẫn dựng sau mỗi lần gộp | Thử 3 lần liền (mục 2) |
| Check bắt buộc | Tên khớp từng chữ với job; `runtime` chạy 4 phần | PR chưa đủ 4 phần `runtime` sẽ chờ | Tên đọc từ check-runs thật, không đoán |
| Khi CI đỏ không do mình | Không gộp được cho tới khi sửa | Đã gặp 20/12 (`release-profile.json`) | Sửa qua PR; lối thoát khẩn cấp ghi ở mục 7 |
| Lệnh nhánh `claude/*` | Vẫn đẩy tự do (chỉ `main` được bảo vệ) | Việc song song theo vùng | Không bật bảo vệ cho `claude/*` |

Xét: quy trình (chính), build/cấu hình. Không đổi giao diện, dữ liệu, danh tính, native hay iOS 15.

## 6. Bảo mật
- Không bí mật mới. Lệnh `gh api` dùng quyền sẵn có của phiên; không ghi khoá vào kho.
- Không cho phép force-push và xoá nhánh `main` (tăng an toàn).
- Không bật yêu cầu "người duyệt": chỉ có Owner, một yêu cầu duyệt sẽ tự khoá mọi PR do chính Owner mở. Rủi ro đã biết: Owner tự gộp được PR của mình mà không ai xem; chấp nhận vì dự án một người (ghi ở mục 11).

## 7. Hoàn tác
- Tắt: GitHub → Settings → Branches → xoá quy tắc `main`, hoặc `gh api -X DELETE repos/magicpendigital/MCY/branches/main/protection`. Có hiệu lực ngay.
- Lối thoát khẩn cấp khi CI hỏng vì lý do hạ tầng (ví dụ hết hạn mức Actions như trước 19/12): Owner tạm gỡ quy tắc, đẩy bản sửa, bật lại; ghi một dòng vào `PLAN.md`.
- Hoàn tác tệp trong kho: `git revert` commit PR tương ứng.

## 8. Các bước
| Bước | Nội dung | Ai làm (agent/mca) | Cỡ |
|---|---|---|---|
| 1 | Chờ CI xanh đủ 5 check trên `main` (đang `verify` xanh, `runtime` chạy) | Claude | S |
| 2 | Owner duyệt kế hoạch và trả lời 2 câu ở mục 12 | Owner | S |
| 3 | Sửa AGENTS.md, BRANCH_HYGIENE, PLAN.md trên nhánh, mở PR nháp; CI xanh | Claude | S |
| 4 | Bật branch protection bằng `gh api` (hoặc Owner bật trong Settings) | Claude hoặc Owner | S |
| 5 | Gộp PR ở bước 3 qua đường mới (PR đầu tiên đi qua cổng) | Owner bấm gộp hoặc ra lệnh cho Claude | S |
| 6 | Thử: PR cố tình đỏ không gộp được; `git push origin main` bị từ chối; 3 lần gộp liền, đối chiếu `deployments` | Claude | S |
| 7 | Cập nhật `PLAN.md`; chuyển kế hoạch sang `plans/done/` khi Owner xác nhận | Claude | S |

## 9. Cách thử
1. Trong GitHub → Settings → Branches, thấy quy tắc cho `main` với 5 check bắt buộc.
2. Mở một PR nhỏ bất kỳ: nút "Merge" bị khoá cho tới khi 5 check xanh.
3. Thử `git push origin main` từ máy: bị từ chối.

## 10. Lệnh kiểm
- `npm run check:quick` (gồm `check:plan` và kích thước AGENTS.md ≤ 22 KB).
- `gh api repos/magicpendigital/MCY/branches/main/protection` sau khi bật.
- Thử PR đỏ và `git push origin main` bị từ chối (bước 6); kết quả ghi vào `docs/status/receipts/` hoặc `PLAN.md`.
- Không cần `check:ios15` hay `test:runtime` cho riêng việc này (không đổi mã ứng dụng); mỗi PR vẫn chạy CI đầy đủ.

## 11. Rủi ro còn lại
- Khi bật mà CI đang đỏ thì mọi PR kẹt: bước 1 chặn việc này (chỉ bật khi `main` xanh đủ 5 check).
- Owner tự gộp PR của mình không ai duyệt; chấp nhận vì một người.
- `runtime` mất khoảng 10–20 phút mỗi PR, chậm hơn đẩy thẳng; chấp nhận để đổi lấy cổng CI.
- Nếu một ngày đổi tên job trong `quality.yml` mà quên đổi check bắt buộc, PR sẽ kẹt; ghi chú này vào BRANCH_HYGIENE.
- Chưa kiểm: hành vi thật của Vercel khi PR bị chặn (Vercel vẫn dựng bản xem trước của PR nhưng không lên miền chính); sẽ kiểm ở bước 6.

## 12. Cần duyệt
1. **Bật cho cả admin?** (đề xuất: **có**). Nếu không áp cho admin thì người có quyền admin (Owner và token của phiên này) vẫn đẩy thẳng được commit đỏ lên `main`, nghĩa là cổng không đạt mục tiêu. Lối thoát khẩn cấp ở mục 7 vẫn còn. Tôi từng nói "để admin bypass"; sau khi đọc lại mục tiêu thì tôi đề xuất bản "có".
2. **Ai bấm gộp PR?** (đề xuất: Owner ra lệnh "gộp PR N" trong từng việc, Claude gộp bằng API sau khi 5 check xanh).
3. Thao tác ra ngoài cần lệnh Owner trong việc này: bật branch protection (bước 4), gộp PR (bước 5). Không push, không deploy Play, không migration.

## Progress
- [x] Chờ CI xanh đủ 5 check trên `main` (xanh ở fce2be6, 20/12)
- [x] Owner duyệt kế hoạch và 2 câu mục 12 (chat 20/12: "Duyệt đề xuất": áp cho cả admin; Claude gộp PR khi 5 check xanh và Owner ra lệnh)
- [x] Sửa AGENTS.md, BRANCH_HYGIENE, PLAN.md; PR nháp xanh ([PR #8](https://github.com/magicpendigital/MCY/pull/8), 5 check xanh ở 413ee97)
- [x] Bật quy tắc: `gh api` ghi bị proxy chặn (403), nên Owner tạo ruleset `main-protect` (id 30089631) trong GitHub Settings 21/12; đọc lại bằng API: Active, bypass trống, chỉ merge commit, 0 người duyệt, 5 check bắt buộc, cấm xóa và force-push
- [x] Gộp PR đầu tiên qua cổng mới (PR #8 gộp bằng merge commit f22ada0, 21/12, Owner ra lệnh)
- [ ] Thử PR đỏ không gộp được: CHƯA CHẠY. Đã thử: `git push origin claude/focused-brown-g5n4bx:main` bị từ chối ("Changes must be made through a pull request"), 21/12. Chưa thử 3 lần gộp liền và đối chiếu `deployments` (sẽ ghi khi gộp PR PL-02 và các PR sau)
- [ ] Cập nhật `PLAN.md`; Owner xác nhận để chuyển `plans/done/`
