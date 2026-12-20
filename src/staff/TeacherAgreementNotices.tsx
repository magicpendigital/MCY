import { agreementDate, type TeacherAgreementListRow } from "./teacherAgreementApi";
import "./teacher-agreement.css";

// TM5 (Owner approved 21/12/2026, question Q6: all five): the Owner's roster shows where each teacher stands. Words, not colour alone.
const BADGE: Record<TeacherAgreementListRow["status"], { label: string; tone: string }> = {
  agreed_a_b: { label: "Đã đồng ý A và B", tone: "ab" },
  agreed_a: { label: "Đã đồng ý A", tone: "a" },
  none: { label: "Chưa đồng ý", tone: "none" },
  withdrawn_a: { label: "Đã rút phần A", tone: "out" },
  needs_reagree: { label: "Cần đồng ý lại: văn bản đã đổi", tone: "old" },
};

/** One line for the roster row: the badge, the date the server wrote it (dd/mm/yyyy) and the version. Read only; no email, no hash. */
export function AgreementRosterLine({ row, currentVersion }: { row: TeacherAgreementListRow; currentVersion: string }) {
  const badge = BADGE[row.status];
  const date = agreementDate(row.last_event_at);
  const version = row.agreed_version === null ? "(chưa có)"
    : row.status === "needs_reagree" ? row.agreed_version + " (hiện hành: " + currentVersion.replace("teacher-media-", "") + ")" : row.agreed_version;
  return <span className="tma-roster">Thỏa thuận hình ảnh: <b className={"tma-badge is-" + badge.tone}>{badge.label}</b>{date ? " · " + date : ""} · {version}</span>;
}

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

/**
 * Props for a control that is switched off only because part A is not held. Not the native disabled attribute (a disabled button leaves the tab
 * order and a screen reader never reaches the reason): the button stays focusable, says it is unavailable and is described by the reason text with
 * id `reasonId`. The click handler must also refuse while read-only; the attribute alone does not stop a click.
 */
export const readOnlyProps = (readOnly: boolean, reasonId: string): { "aria-disabled"?: "true"; "aria-describedby"?: string } =>
  readOnly ? { "aria-disabled": "true", "aria-describedby": reasonId } : {};

/** The visible reason beside such a control. */
export function ReadOnlyReason({ id }: { id: string }) {
  return <small className="tma-why" id={id} role="note">{READ_ONLY_REASON}</small>;
}

/**
 * The agreement could not be read or reopened (no network, a timeout, the server unavailable). Said plainly with one way forward; it never
 * implies the choice was saved or refused, because nothing was sent.
 */
export function AgreementProblemNotice({ kind, busy, onRetry }: { kind: "read" | "review"; busy: boolean; onRetry: () => void }) {
  return <section className="tma-banner" role="alert" aria-label="Chưa đọc được thỏa thuận hình ảnh">
    <div className="tma-banner-text">
      <p className="tma-banner-title">{kind === "read" ? "Chưa kiểm tra được thỏa thuận hình ảnh" : "Chưa mở lại được thỏa thuận hình ảnh"}</p>
      <p>{kind === "read" ? "Mạng hoặc máy chủ đang gián đoạn nên chưa biết bạn đã đồng ý phần A hay chưa. Chưa có lựa chọn nào của bạn được ghi hay đổi." : "Mạng hoặc máy chủ đang gián đoạn. Chưa có lựa chọn nào của bạn được ghi hay đổi."}</p>
    </div>
    <button type="button" className="tma-btn is-sm" aria-busy={busy ? "true" : undefined} aria-disabled={busy ? "true" : undefined} onClick={() => { if (!busy) onRetry(); }}>{busy ? "Đang kiểm tra…" : "Thử lại"}</button>
  </section>;
}

/** Shown to an invitee who chose "Để sau": the invitation is not accepted, so nothing is activated. */
export function AgreementWaitingCard({ onReview, onSignOut, problem = false, busy = false }: { onReview: () => void; onSignOut: () => void; problem?: boolean; busy?: boolean }) {
  return <main className="tma-page"><section className="tma-wait" role="region" aria-label="Lời mời đang chờ">
    <h1 className="tma-h1">Lời mời của bạn đang chờ</h1>
    <p>Bạn chưa đồng ý phần A nên tài khoản giảng viên chưa được kích hoạt. Lời mời còn hiệu lực trong 72 giờ kể từ khi được gửi. Khi sẵn sàng, bạn xem lại thỏa thuận và chọn.</p>
    {problem && <p className="tma-alert" role="alert">Chưa đọc được thỏa thuận vì mạng hoặc máy chủ đang gián đoạn. Chưa có lựa chọn nào của bạn được ghi hay đổi. Bấm "Thử lại".</p>}
    <div className="tma-actions">
      <button type="button" className="tma-btn is-pri" aria-busy={busy ? "true" : undefined} aria-disabled={busy ? "true" : undefined} onClick={() => { if (!busy) onReview(); }}>{busy ? "Đang kiểm tra…" : problem ? "Thử lại" : "Xem lại thỏa thuận"}</button>
      <button type="button" className="tma-btn" onClick={onSignOut}>Đăng xuất</button>
    </div>
  </section></main>;
}
