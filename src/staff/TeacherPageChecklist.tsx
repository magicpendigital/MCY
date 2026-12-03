import type { ReactNode } from "react";
import "./teacher-wave-a.css";

// Wave B, fix B5 (Owner 1/12, canvas B5 approved 1/12): "Trang của bạn trên app học viên". Four rows answer whether the teacher
// page is shown to learners and what is still missing. Every row carries a sign and words, never colour alone. The data is the
// server's answer to profile_status / owner_profile_status: flags and counts only.
// Owner rule 3/12: a teacher shown on MCY needs at least one certificate the Owner accepted. The publisher enforces it (no name, no page
// without one), so the page counts as live only when the server says so AND a certificate is accepted.
export type TeacherPageStatus = {
  public_name: string | null;
  profile: { state: "none" | "draft" | "pending" | "changes_requested" | "approved"; seq: number | null; submitted_at: string | null;
    owner_note: string | null; has_shown: boolean; draft_complete: boolean; draft_unsent: boolean };
  portrait: "approved" | "pending" | "none";
  certificates: { accepted: number; pending: number };
  verified: boolean;
  names_shown: boolean;
  live_courses: number;
  page_live: boolean;
};
type Mark = "ok" | "wait" | "no" | "ask";
const sign: Record<Mark, string> = { ok: "✓", wait: "…", no: "–", ask: "!" };
const markLabel: Record<Mark, string> = { ok: "Xong", wait: "Đang chờ", no: "Chưa có", ask: "Cần sửa" };
const when = (iso: string | null) => { if (!iso) return ""; const d = new Date(iso); return Number.isNaN(d.getTime()) ? "" : new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium", timeStyle: "short" }).format(d); };

export const validPageStatus = (x: unknown): x is TeacherPageStatus => {
  const s = x as TeacherPageStatus;
  return !!s && typeof s === "object" && !!s.profile && typeof s.profile.state === "string" && !!s.certificates
    && typeof s.page_live === "boolean" && Number.isInteger(s.live_courses) && typeof s.portrait === "string";
};

export default function TeacherPageChecklist({ status, failed, onRetry, onOpenCourses, audience }: {
  status: TeacherPageStatus | null; failed: boolean; onRetry: () => void; onOpenCourses?: () => void; audience: "teacher" | "owner";
}) {
  const own = audience === "teacher";
  const title = own ? "Trang của bạn trên app học viên" : "Trang giảng viên trên app học viên";
  if (failed) return <section className="tw-check" aria-label={title} data-testid="page-checklist">
    <p className="owner-kicker">{title}</p>
    <p className="owner-error" role="alert">Chưa xem được trạng thái.{own ? " Hồ sơ của bạn vẫn an toàn." : ""}</p>
    <button type="button" className="tw-button" onClick={onRetry}>Thử lại</button>
  </section>;
  if (!status) return <section className="tw-check" aria-label={title} data-testid="page-checklist" aria-busy="true">
    <p className="owner-kicker">{title}</p>
    <p className="tw-check-head-line" role="status">Đang kiểm…</p>
    {["Hồ sơ", "Ảnh chân dung", "Chứng chỉ yoga", "Khóa đang hiện"].map(r =>
      <div className="tw-check-row" key={r}><span className="tw-check-ic is-no" aria-hidden="true">…</span><b>{r}</b><span>Đang kiểm…</span><span /></div>)}
  </section>;

  const p = status.profile;
  const profileRow: { mark: Mark; text: string } =
    p.state === "pending" ? { mark: "wait", text: `Đã đến Owner lúc ${when(p.submitted_at)}, đang chờ duyệt.${own ? " Bạn không phải bấm gì thêm." : ""}` }
    : p.state === "changes_requested" ? { mark: "ask", text: own ? `Owner yêu cầu sửa: “${p.owner_note ?? ""}”. Sửa rồi bấm Lưu hồ sơ là gửi lại.` : `Đã yêu cầu sửa: “${p.owner_note ?? ""}”. Chờ giảng viên lưu lại.` }
    : p.state === "approved" ? { mark: "ok", text: "Owner đã duyệt." + (p.draft_unsent ? (own ? " Bản sửa mới chưa đến Owner: bấm Lưu hồ sơ để gửi." : " Giảng viên có bản sửa chưa gửi.") : "") }
    : p.draft_complete && p.draft_unsent ? { mark: "no", text: own ? "Đã lưu đủ ô nhưng chưa đến Owner. Bấm Lưu hồ sơ để gửi." : "Có bản nháp đủ ô, chưa đến Owner." }
    : { mark: "no", text: own ? "Cần tên hiển thị và một câu giới thiệu. Lưu lúc này chỉ giữ nháp, chưa đến Owner." : "Chưa có bản gửi Owner." };
  const portraitRow: { mark: Mark; text: string } = status.portrait === "approved" ? { mark: "ok", text: "Owner đã duyệt." }
    : status.portrait === "pending" ? { mark: "wait", text: "Đang chờ Owner duyệt." } : { mark: "no", text: "Chưa có ảnh." };
  const c = status.certificates;
  const certRow: { mark: Mark; text: string } = c.accepted > 0
    ? { mark: "ok", text: `Owner đã nhận ${c.accepted} chứng chỉ.` + (status.verified ? " Nhãn ✓ đang bật." : " Nhãn ✓ sẽ bật khi hồ sơ được duyệt.") + (c.pending > 0 ? ` ${c.pending} chứng chỉ khác đang chờ Owner xem.` : "") }
    : c.pending > 0 ? { mark: "wait", text: `${c.pending} chứng chỉ đang chờ Owner xem. Cần ít nhất một chứng chỉ được nhận thì ${own ? "tên và trang của bạn" : "tên và trang giảng viên"} mới hiện cho học viên.` }
    : { mark: "no", text: own ? "Chưa có chứng chỉ. Cần ít nhất một chứng chỉ được Owner nhận thì tên và trang của bạn mới hiện cho học viên." : "Chưa có chứng chỉ. Cần ít nhất một chứng chỉ được nhận thì tên và trang giảng viên mới hiện cho học viên." };
  const courseRow: { mark: Mark; text: string } = status.live_courses > 0
    ? { mark: "ok", text: `${status.live_courses} khóa có tên ${own ? "bạn" : "giảng viên"} đang hiện.` }
    : p.state === "approved" ? { mark: "no", text: own ? (c.accepted > 0 ? "Chưa có. Tên của bạn đã hiện trên bài, trang giảng viên mở khi có khóa đang hiện." : "Chưa có. Trang giảng viên mở khi có khóa đang hiện và có chứng chỉ được Owner nhận.") : "Chưa có. Trang giảng viên mở khi có khóa đang hiện." }
    : { mark: "no", text: own ? "Chưa có khóa nào của bạn đang hiện. Trang giảng viên mở từ tên bạn trên một khóa, nên cần ít nhất một khóa Owner đã duyệt và bật." : "Chưa có khóa nào của giảng viên này đang hiện." };

  const missing = (p.state === "approved" ? 0 : 1) + (status.live_courses > 0 ? 0 : 1) + (status.names_shown ? 0 : 1) + (c.accepted > 0 ? 0 : 1);
  const live = status.page_live && c.accepted > 0;
  const headline = live ? "Đang hiện cho học viên" : missing > 0 ? `Chưa hiện · còn ${missing} việc` : "Chưa hiện";
  const row = (label: string, r: { mark: Mark; text: string }, side: ReactNode) =>
    <div className="tw-check-row" data-testid={`check-${label}`}><span className={`tw-check-ic is-${r.mark}`} aria-hidden="true">{sign[r.mark]}</span>
      <b>{label}<span className="tw-sr"> · {markLabel[r.mark]}</span></b><span>{r.text}</span><span className="tw-check-side">{side}</span></div>;

  return <section className="tw-check" aria-label={title} data-testid="page-checklist">
    <div className="tw-check-head"><div><p className="owner-kicker">{title}</p><p className="tw-check-head-line" data-testid="page-headline">{headline}</p></div>
      <span className={live ? "tw-auto" : "tw-auto is-waiting"}>{live ? "Đang hiện" : "Chưa hiện"}</span></div>
    {row("Hồ sơ", profileRow, null)}
    {row("Ảnh chân dung", portraitRow, <span className="tw-hint">Không bắt buộc</span>)}
    {row("Chứng chỉ yoga", certRow, <span className="tw-hint">Bắt buộc để hiện</span>)}
    {row("Khóa đang hiện", courseRow, status.live_courses === 0 && onOpenCourses ? <button type="button" className="tw-button" onClick={onOpenCourses}>Mở Khóa học của tôi</button> : null)}
    {!status.names_shown && <p className="tw-note">Owner đang tắt tên giảng viên trên app học viên; trang giảng viên chỉ hiện khi Owner bật lại.</p>}
    <p className="tw-hint">Khi hồ sơ đã duyệt, có một khóa đang hiện và có ít nhất một chứng chỉ được Owner nhận, trang tự hiện cho học viên.{live && own ? " Sửa hồ sơ thì bản cũ vẫn hiện tới khi Owner duyệt bản mới." : ""}</p>
  </section>;
}
