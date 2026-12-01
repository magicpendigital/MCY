import { REVIEW_DAILY_LIMIT } from "./bulkReview";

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
