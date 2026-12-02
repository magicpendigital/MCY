import { REVIEW_DAILY_LIMIT } from "./bulkReview";
import { VIS_DAILY_LIMIT } from "./bulkVisibility";

// Owner 30/11 (decision 9): when the review limit is reached the notice must stand out, say it is a limit and not a fault,
// and say when work can continue. The server does not report when the oldest counted review expires, so the time is stated
// as a rule ("24 hours after it was written") and never as a clock time we could not know.
export function ReviewLimitNotice({ onClose }: { onClose?: () => void }) {
  return <div className="owner-limit-notice" role="alert" data-testid="review-limit-notice">
    <strong>Bạn đã dùng hết {REVIEW_DAILY_LIMIT} lượt duyệt trong 24 giờ qua.</strong>
    <p>Đây là giới hạn an toàn của hệ thống, <b>không phải lỗi</b>. Bài còn lại vẫn đang chờ bạn và chưa mất gì.</p>
    <p>Mỗi lượt đã ghi được tính lại sau đúng 24 giờ kể từ lúc ghi, nên lượt duyệt sớm nhất trong 24 giờ qua sẽ mở chỗ trước. Bạn có thể làm tiếp từ sáng mai, hoặc sau vài giờ nếu các lượt đầu đã ghi từ sớm. Việc rút kết quả duyệt và thu hồi quyền vẫn làm được ngay.</p>
    {onClose && <button type="button" onClick={onClose}>Đã hiểu</button>}
  </div>;
}

// Bulk visibility (Owner 2/12): the same idea for the 200 visibility changes per 24 hours. The count is shared with display-config saves.
// The server does not say how many are left, so this only states the rule and what stayed as it was.
export function VisibilityLimitNotice({ onClose }: { onClose?: () => void }) {
  return <div className="owner-limit-notice" role="alert" data-testid="visibility-limit-notice">
    <strong>Bạn đã dùng hết {VIS_DAILY_LIMIT} lượt đổi hiển thị trong 24 giờ qua.</strong>
    <p>Đây là giới hạn an toàn của hệ thống, <b>không phải lỗi</b>. Các mục đã ghi trước đó giữ nguyên; mục chưa ghi vẫn như cũ và chưa mất gì.</p>
    <p>Số lượt này dùng chung cho mọi lần bật/tắt hiển thị và lưu cấu hình hiển thị của tài khoản. Mỗi lượt được tính lại sau đúng 24 giờ kể từ lúc ghi; hãy làm tiếp sau, hoặc chia lô nhỏ hơn.</p>
    {onClose && <button type="button" onClick={onClose}>Đã hiểu</button>}
  </div>;
}
