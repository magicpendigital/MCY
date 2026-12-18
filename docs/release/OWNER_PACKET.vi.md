# Phiếu duyệt bản MCY

Allocation decision 2026-10-05: transfer existing mcy-staging mhumbczqrzutdnraafhs from observed Nilaza Free drxbmvimiekeoeesgssp to MagicpenDigital Pro rzbpjfrndhrtxagpgdre; remain staging until separately approved promotion. No second paid QA project. See [allocation plan](SUPABASE_ALLOCATION_2026-10-05.md). The packet must record actual transfer quote, exact org/ref/environment, fixture-cleanup and restore evidence, security/actor gates, local QA isolation and rollout/stop conditions. This template grants no approval.

Trạng thái: BLOCKED — đây là mẫu chưa điền, chưa phải phê duyệt.

- Ý tưởng và thay đổi người dùng nhìn thấy:
- Mã bản, đường dẫn nguồn/repository, commit hoặc snapshot, checksum các tệp bàn giao:
- Môi trường/đích chính xác và mã kiểm tra manifest:
- Ai bị ảnh hưởng; dữ liệu/nội dung nào thay đổi:
- Đã kiểm tra (PASS, lệnh, nguồn/bản, kết quả và bằng chứng):
- Thất bại (FAIL) và chưa kiểm tra/còn bị chặn (BLOCKED):
- Không áp dụng (NOT_APPLICABLE), lý do và bằng chứng phạm vi:
- Chi phí dự kiến, trần sử dụng, thời gian theo dõi và điều kiện dừng:
- Sao lưu gồm gì/thiếu gì; đã thử khôi phục ở đâu, mất dữ liệu và thời gian thực đo:
- Cách tắt tính năng, quay lại mã cũ hoặc sửa tiến; giới hạn tương thích:
- Cách chủ dự án thử bản này bằng thao tác thông thường:
- Thời điểm duyệt, hạn hết hiệu lực và trạng thái thu hồi; thay đổi bản làm mất hiệu lực:
- Quyết định của chủ dự án: chưa có; cần ghi rõ bản + đích + hash + phạm vi + chi phí.

Không sao chép dữ liệu người dùng thật sang staging. Backup database không gồm nội dung tệp Storage; phải nêu kế hoạch riêng cho tệp, tài khoản/Auth, cấu hình và tác vụ nền.

Sau khi nguồn, migration, tệp build, cấu hình, bằng chứng hoặc phiếu thay đổi, lần duyệt cũ hết hiệu lực. PASS của công cụ chỉ kiểm tra hồ sơ cục bộ, không tự cấp quyền phát hành.

---

## RC1 Android (versionCode 10, versionName 1.0.8) — các bước Owner tự làm, một trang

Trạng thái BLOCKED ở trên là của phiếu duyệt **backend/cloud** (chuyển giao, production). RC1 chỉ là bản Android cho Play, không đổi backend, nên đi theo các bước dưới đây. Số hiệu 10 / 1.0.8 lấy từ đề xuất ở [RC1_SCOPE](RC1_SCOPE.vi.md) mục 1 và [PLAN.md](../../PLAN.md) mục 3 dòng 10a (Owner duyệt chạy `-Build` cho RC1 ngày 18/12); muốn số khác thì báo agent sửa `docs/release/release-profile.json` (`androidNextRelease`) trước, script sẽ từ chối nếu hai nơi không khớp.

**Khi nào bắt đầu:** khi agent báo "RC1 sẵn sàng dựng" kèm **một mã commit** (gọi là `<SHA>`). Mã đó phải đã được đẩy lên GitHub và CI xanh; agent đã kiểm trước, script kiểm lại.

1. Mở **PowerShell**, gõ `cd D:\Projects\MCY`.
2. Lấy đúng bản: `git switch main` rồi `git pull`. Gõ `git status`: phải thấy *nothing to commit, working tree clean*. Nếu không sạch, dừng và báo agent (đừng tự xoá gì).
3. **Chạy thử (không cần mật khẩu, không dựng gì):**
   `powershell -File scripts/play-release.ps1 -DryRun -Commit <SHA> -VersionCode 10 -VersionName 1.0.8`
   Mất khoảng 1–2 phút. Dòng cuối phải là **KẾT QUẢ: ĐẠT**. Nếu là *CHƯA ĐẠT*, dừng và chép danh sách PASS/FAIL gửi agent.
   (Nếu Windows báo không cho chạy script, dùng `powershell -ExecutionPolicy Bypass -File ...` cho riêng lần chạy này.)
4. **Dựng thật:** cùng lệnh, đổi `-DryRun` thành `-Build`:
   `powershell -File scripts/play-release.ps1 -Build -Commit <SHA> -VersionCode 10 -VersionName 1.0.8`
   Script kiểm lại toàn bộ điều kiện; có một điều kiện FAIL là dừng ngay, chưa đụng tới khóa.
5. **Mật khẩu:** khi màn hình hiện `Upload key password`, Owner **tự gõ** mật khẩu khóa upload (chữ không hiện ra) rồi Enter. Không dán mật khẩu vào chat, không gửi cho agent. Dựng mất khoảng 7–10 phút.
6. **Tệp kết quả** nằm ở thư mục `D:\Projects\MCY\`:
   - `mcy-<7 ký tự đầu của SHA>-v10.aab` — tệp để tải lên Play;
   - `mcy-<7 ký tự đầu của SHA>-v10-preconditions.txt` — bằng chứng điều kiện (không có mật khẩu).
   Cả hai không vào git.
7. **Gửi lại cho agent** (chép chữ từ cửa sổ PowerShell):
   - khối "Điều kiện trước khi dựng" đến dòng KẾT QUẢ;
   - ba dòng `AAB:`, `Size:`, `SHA-256:`;
   - dòng `jar verified` và các dòng `SHA1`/`SHA256` của vân tay khóa upload (agent so với vân tay trong [sổ phát hành](RELEASE_LEDGER.md), bắt đầu `5B:4B:1D:C4`).
   **Không gửi** mật khẩu, tệp `.p12` hay ảnh màn hình có mật khẩu.
8. Agent kiểm AAB (gói, versionCode 10, targetSdk 36, allowBackup=false) và ghi dòng số 10 vào sổ. **Chưa tải lên Play** cho tới khi Owner nói "tải lên" (theo [RC1_SCOPE](RC1_SCOPE.vi.md) mục 4).

**Không bao giờ** thêm `-SkipCiCheck` khi tự chạy. Nếu thấy khung cảnh báo đỏ "CI CHƯA ĐƯỢC KIỂM", dừng và hỏi agent.
