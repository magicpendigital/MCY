<!-- plan-template v1 -->
# Kế hoạch — Thỏa thuận hình ảnh giảng viên khi kích hoạt lời mời

Trạng thái: chữ 0.1 và phần B không bắt buộc đã được Owner duyệt (chat 21/12/2026); chờ vẽ và duyệt màn hình trên bảng thiết kế, và quyết định về giảng viên đang hoạt động; chưa sửa code. Lập **trước khi sửa code**; đây cũng là phiếu tiếp nhận (intake) theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md). Kiểm bằng `npm run check:plan plans/active/2026-12-20-teacher-media-agreement.md`. Khi xong, cập nhật `PLAN.md`.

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
- Duyệt thiết kế màn hình trên bảng thiết kế (cổng thiết kế).
- Sửa `privacy.html` mục 9 và `terms.html` mục 4: cần lệnh riêng của Owner.
- Áp migration, triển khai Edge, bật cờ: mỗi việc cần lệnh riêng của Owner.

## Progress
- [ ] 1 Owner duyệt chữ (xong 21/12) và màn hình (chưa)
- [ ] 2 Migration và diễn tập
- [ ] 3 Edge và hằng số
- [ ] 4 Màn đồng ý
- [ ] 5 Email và panel
- [ ] 6 Kiểm và đánh giá
