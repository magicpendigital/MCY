import "./teacher-agreement.css";

// TM3 (Owner approved 21/12/2026): what a teacher sees while part A is not held. The banner is the interface only: nothing here is a
// server rule, and published lessons stay as they are (the plan builds the server refusal separately).

/** Shown above the workspace of an active teacher who has not agreed to part A (or must agree again). */
export function AgreementReadOnlyBanner({ onReview }: { onReview: () => void }) {
  return <section className="tma-banner" role="region" aria-label="Thông báo về thỏa thuận hình ảnh">
    <div className="tma-banner-text">
      <p className="tma-banner-title">Bạn đang xem ở chế độ chỉ đọc</p>
      <p>Việc viết bài và xuất bản sẽ mở lại khi bạn đồng ý phần A của thỏa thuận hình ảnh. Bài đã hiện cho học viên vẫn giữ nguyên.</p>
    </div>
    <button type="button" className="tma-btn is-sm" onClick={onReview}>Xem lại thỏa thuận</button>
  </section>;
}

/** The reason under a disabled create or edit control. */
export const READ_ONLY_REASON = "Mở lại khi bạn đồng ý phần A.";

/** Shown to an invitee who chose "Để sau": the invitation is not accepted, so nothing is activated. */
export function AgreementWaitingCard({ onReview, onSignOut }: { onReview: () => void; onSignOut: () => void }) {
  return <main className="tma-page"><section className="tma-wait" role="region" aria-label="Lời mời đang chờ">
    <h1 className="tma-h1">Lời mời của bạn đang chờ</h1>
    <p>Bạn chưa đồng ý phần A nên tài khoản giảng viên chưa được kích hoạt. Lời mời còn hiệu lực trong 72 giờ kể từ khi được gửi. Khi sẵn sàng, bạn xem lại thỏa thuận và chọn.</p>
    <div className="tma-actions">
      <button type="button" className="tma-btn is-pri" onClick={onReview}>Xem lại thỏa thuận</button>
      <button type="button" className="tma-btn" onClick={onSignOut}>Đăng xuất</button>
    </div>
  </section></main>;
}
