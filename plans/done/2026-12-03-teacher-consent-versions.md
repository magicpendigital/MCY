<!-- plan-template v1 -->
# Kế hoạch — Tăng phiên bản 3 chữ đồng ý của giảng viên (12-03)

> **ĐÃ ĐÓNG 18/12/2026** — Owner xác nhận "Đóng" trong chat ngày 18/12/2026 (dòng 20 PLAN.md). Chuyển từ `plans/active/`; nội dung giữ nguyên. Phần chưa chạy thật (nếu có) xem chính kế hoạch này và [Lộ trình tổng thể](../active/2026-12-17-master-roadmap-to-launch.md).

Trạng thái: đã duyệt (Owner 3/12: "Có, làm luôn" cho migration + deploy tăng phiên bản chữ đồng ý). Lập **trước khi sửa code**; đây cũng là phiếu tiếp nhận (intake) theo [TASK_LIFECYCLE](../../docs/quality/TASK_LIFECYCLE.md).

## 1. Mục tiêu
Ba chữ đồng ý của giảng viên (lưu chứng chỉ, ảnh chân dung, công khai chứng chỉ) đã đổi "MCY" thành "Một chút yoga" ở commit 66d7b0a. Bản ghi đồng ý phải khớp chữ giảng viên đã thấy, nên phiên bản chuỗi đổi sang `2026-12-03` và máy chủ chỉ nhận chuỗi mới. Đây là phần việc Owner đồng ý làm ngay sau lần push chữ (3/12).

## 2. Tiêu chí xong
- Hàm cơ sở dữ liệu `mcy_teacher_certificate_begin`, `mcy_teacher_portrait_begin`, `mcy_teacher_certificate_public_set` chỉ nhận phiên bản mới; phiên bản cũ trả `consent_required`.
- Edge `owner-control-plane` và giao diện staff dùng cùng chuỗi mới; hàng đã lưu giữ phiên bản cũ nguyên vẹn.
- `check:quick`, `test:unit`, rehearsal PGlite (migration mới + 3 rehearsal cũ) xanh; sau khi áp: đọc lại catalog khớp, Edge có phiên bản mới ACTIVE, gọi không token trả 401.

## 3. Phạm vi sửa
- Backend: một migration mới `supabase/migrations/20261203062431_teacher_consent_versions_1203.sql` (tên đổi theo version remote sau khi áp); `supabase/functions/_shared/teacherCertificateContract.ts`, `teacherPortraitContract.ts` (hằng số); tests tương ứng; rehearsal mới.
- Mức rủi ro cao nhất: R2 (đổi thân hàm RPC trên staging, có drift guard, không đụng dữ liệu).
- Thiết kế: miễn (không đổi giao diện).
- Hiện trạng: `origin/main` = 66d7b0a, cây sạch. Staging: Edge `owner-control-plane` v29.

## 4. Cố ý không đụng
- Hàng đồng ý đã có (không sửa lịch sử); bảng, quyền, RLS; Production.
- Không đổi chữ đồng ý lần nữa.

## 5. Ảnh hưởng
| Lối vào / phụ thuộc | Thứ thay đổi | Ai dùng / hành vi kề cần giữ | Bằng chứng hoặc lý do loại trừ |
|---|---|---|---|
| 3 RPC trên | hằng phiên bản trong thân hàm | giảng viên lưu chứng chỉ / ảnh / bật công khai | rehearsal PGlite + readback catalog |
| Edge `owner-control-plane` | hằng số trong `_shared/*Contract.ts` | client staff gửi cùng hằng số (import chung) | handler test, spec Playwright |
| Client cũ còn mở | gửi phiên bản cũ sẽ bị từ chối `consent_required` | chỉ giảng viên đang mở trang lúc deploy; tải lại là xong | ghi trong rủi ro |

## 6. Bảo mật
- Không bí mật mới. Migration giữ owner, grant, security definer, `search_path` rỗng (sửa tại chỗ từ định nghĩa đang chạy). Drift guard từ chối nếu chuỗi cũ không xuất hiện đúng một lần.

## 7. Hoàn tác
- Một migration mới đảo chuỗi về bản cũ (cùng cơ chế) + deploy lại Edge bản cũ; hàng đã lưu không bị đụng nên không mất gì.

## 8. Các bước
| Bước | Nội dung | Ai làm | Cỡ |
|---|---|---|---|
| 1 | Migration + hằng số + test + rehearsal | Claude | S |
| 2 | Tiền điều kiện staging (chỉ đọc) | Claude | S |
| 3 | Áp migration, đọc lại catalog, đổi tên tệp theo version remote | Claude | S |
| 4 | Deploy Edge, kiểm, ghi PLAN | Claude | S |

## 9. Cách thử
1. Trên staging, giảng viên thử mở trang chứng chỉ sau khi deploy: ô đồng ý vẫn hiện "Một chút yoga" và lưu được (chỉ khi Owner có phiên giảng viên thật; tôi không chạy ghi thật).

## 10. Lệnh kiểm
- `npm run check:quick`, `npm run test:unit`, `npm run check:ios15`
- `node --test tests/teacher-consent-versions-rehearsal.cjs tests/teacher-certificates-rehearsal.cjs tests/teacher-portraits-rehearsal.cjs tests/teacher-certificates-public-rehearsal.cjs` (cần `MCY_PGLITE_MODULE_PATH`)

## 11. Rủi ro còn lại
- Giảng viên đang mở tab cũ lúc deploy gặp "cần đồng ý" một lần cho tới khi tải lại; staging chưa có đồng ý thật.
- Không chạy ghi thật trên staging (cần phiên giảng viên thật + Owner cho phép).

## 12. Cần duyệt
- Đã duyệt 3/12 (migration + deploy Edge trên staging `mcy-staging`). Không Production.

## Progress
- [x] 1. Migration + hằng số + test + rehearsal (PGlite 4/4 mới + 17 cũ, test:unit, Playwright 11/11)
- [x] 2. Tiền điều kiện staging (ledger khớp, mỗi chuỗi cũ 1 lần, 3/2/0 hàng)
- [x] 3. Áp + readback (remote 20261203062431)
- [x] 4. Deploy Edge v30 + ghi PLAN
