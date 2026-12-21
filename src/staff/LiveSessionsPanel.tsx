import { useRef, useState, type FormEvent } from "react";
import { AiDialog } from "./AiDialog";
import type { ControlPlaneResult } from "./useControlPlane";
import {
  canMarkHeld, cohortClosed, COPY, liveErrorView, readSession, SESSION_REASONS, SESSION_STATUS_LABEL, sessionOpen, sessionReasonText,
  sessionTime, teacherCanChange, toVnInput, validateSessionForm, within24h,
  type LiveCohort, type LiveSession, type SessionFormErrors, type SessionMode, type SessionReasonId, type StaffRole,
} from "./liveClassesStaff";
import { ReadOnlyReason, readOnlyProps } from "./TeacherAgreementNotices";

// LC0 sessions of one cohort, shared by the Owner tab and the teacher section (boards LC0 teacher 12, LC0 Owner). The server
// re-checks the role, the cohort, the revision and the 24-hour rule; hiding a button here is only the second layer.

export type Invoke = (body: Record<string, unknown>) => Promise<ControlPlaneResult>;
export type RunScope = "session" | "cohort" | "entitlement" | "settings";
/** done: the dialog closes (saved, or the panel took over: reload, no access, stale account). error: stays in the dialog. */
export type RunOutcome = { done: true; ok: boolean; data: Record<string, unknown> | null } | { done: false; error: string };
export type PanelSignal = { kind: "ok" | "conflict"; text: string } | { kind: "forbidden" | "unavailable"; text: string };

const online = () => typeof navigator === "undefined" || navigator.onLine !== false;

/**
 * One staff action at a time. A conflict or a vanished row closes the dialog, shows the calm line and reloads; no access or a
 * closed feature hands the whole panel over; any other refusal stays in the dialog with the entered data kept.
 */
export function useLiveRunner(invoke: Invoke, role: StaffRole, signal: (s: PanelSignal) => void) {
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  async function run(body: Record<string, unknown>, scope: RunScope, okText: (data: Record<string, unknown>) => string | null, enrolled = 0): Promise<RunOutcome> {
    if (busyRef.current) return { done: false, error: "" };
    busyRef.current = true; setBusy(true);
    const res = await invoke(body);
    busyRef.current = false; setBusy(false);
    if (res.code === "stale") return { done: true, ok: false, data: null };
    if (res.code) {
      const view = liveErrorView(res.code, { online: online(), role, scope, enrolled });
      if (view.forbidden) { signal({ kind: "forbidden", text: view.message }); return { done: true, ok: false, data: null }; }
      if (view.unavailable) { signal({ kind: "unavailable", text: view.message }); return { done: true, ok: false, data: null }; }
      if (view.reload) { signal({ kind: "conflict", text: view.message }); return { done: true, ok: false, data: null }; }
      return { done: false, error: view.message };
    }
    const text = res.data ? okText(res.data) : null;
    if (text === null) { signal({ kind: "conflict", text: COPY.saveFailed }); return { done: true, ok: false, data: null }; }
    signal({ kind: "ok", text });
    return { done: true, ok: true, data: res.data };
  }
  return { busy, run };
}

type SessionDialog = { kind: "add" } | { kind: "move" | "link" | "cancel" | "held"; session: LiveSession };

// `readOnly` (TM10 N14, Owner 21/12): the teacher has not agreed to part A, so adding, moving and linking (live_session_save, refused by
// the server guard too) are off with the reason; cancelling and marking held stay open so learners are never left without notice.
const WHY = "tma-why-live";
export default function LiveSessions({ cohort, role, busy, run, now, readOnly = false }: {
  cohort: LiveCohort; role: StaffRole; busy: boolean; now: number; readOnly?: boolean;
  run: (body: Record<string, unknown>, scope: RunScope, okText: (data: Record<string, unknown>) => string | null) => Promise<RunOutcome>;
}) {
  const [dialog, setDialog] = useState<SessionDialog | null>(null);
  const [error, setError] = useState("");
  const closed = cohortClosed(cohort);
  const open = (d: SessionDialog) => { if (readOnly && (d.kind === "add" || d.kind === "move" || d.kind === "link")) return; setError(""); setDialog(d); };
  const close = () => { if (!busy) { setDialog(null); setError(""); } };
  const submit = async (body: Record<string, unknown>, okText: (data: Record<string, unknown>) => string | null) => {
    setError("");
    const out = await run(body, "session", okText);
    if (out.done) { setDialog(null); setError(""); } else setError(out.error);
  };
  const savedSession = (text: string) => (data: Record<string, unknown>) => (readSession(data) ? text : null);

  return <div className="lco-sessions">
    {role === "teacher" && <p className="eao-muted">Thêm, dời hoặc hủy buổi cần báo trước ít nhất 24 giờ. Buổi bắt đầu trong vòng 24 giờ tới: liên hệ quản trị viên.</p>}
    {role === "owner" && <p className="eao-muted">Owner đổi được cả buổi sát giờ; nhật ký ghi là báo muộn khi còn dưới 24 giờ.</p>}
    {!closed && <div className="eao-actions"><button type="button" disabled={busy} {...readOnlyProps(readOnly, WHY)} onClick={() => open({ kind: "add" })}>Thêm buổi</button></div>}
    {readOnly && <ReadOnlyReason id={WHY} />}
    {cohort.sessions.length === 0 ? <p className="eao-muted">Đợt này chưa có buổi nào.</p>
      : <table className="eao-table"><caption className="eao-sr">Buổi học của đợt</caption>
        <thead><tr><th scope="col">Buổi</th><th scope="col">Thời gian</th><th scope="col">Trạng thái</th><th scope="col">Việc</th></tr></thead>
        <tbody>{cohort.sessions.map(s => {
          const live = sessionOpen(s) && !closed;
          const late = within24h(s.starts_at, now);
          const change = live && (role === "owner" || teacherCanChange(s, now));
          return <tr key={s.id}>
            <th scope="row" data-label="Buổi">{s.seq}</th>
            <td data-label="Thời gian"><span className={s.status === "cancelled" ? "lco-time-off" : undefined}>{sessionTime(s.starts_at)}</span>
              <span className="lco-small">{s.duration_minutes} phút · giờ Việt Nam</span></td>
            <td data-label="Trạng thái"><span className={`eao-pill is-${s.status === "held" ? "ok" : s.status === "cancelled" ? "off" : s.status === "rescheduled" ? "soon" : "info"}`}>{SESSION_STATUS_LABEL[s.status]}</span>
              {s.status_reason && <span className="lco-small">Lý do: {s.status_reason}</span>}
              <span className="lco-small">{s.has_link ? "Có link phòng học" : "Chưa có link phòng học"}</span></td>
            <td data-label="Việc">{live ? <span className="eao-row-actions">
              {change && <button type="button" disabled={busy} {...readOnlyProps(readOnly, WHY)} onClick={() => open({ kind: "move", session: s })}>Dời giờ</button>}
              {change && <button type="button" className="ai-btn-danger" disabled={busy} onClick={() => open({ kind: "cancel", session: s })}>Hủy buổi</button>}
              {canMarkHeld(s, now) && <button type="button" disabled={busy} onClick={() => open({ kind: "held", session: s })}>Đánh dấu đã học</button>}
              <button type="button" disabled={busy} {...readOnlyProps(readOnly, WHY)} onClick={() => open({ kind: "link", session: s })}>{s.has_link ? "Sửa link" : "Thêm link"}</button>
              {role === "teacher" && late && <span className="lco-row-note">{COPY.notice24Row}</span>}
            </span> : null}</td>
          </tr>;
        })}</tbody></table>}

    {dialog && (dialog.kind === "add" || dialog.kind === "move" || dialog.kind === "link") && <SessionFormDialog
      key={dialog.kind === "add" ? "add" : `${dialog.kind}-${dialog.session.id}`} mode={dialog.kind} session={dialog.kind === "add" ? null : dialog.session}
      cohort={cohort} role={role} busy={busy} error={error} onCancel={close}
      onSubmit={payload => void submit(dialog.kind === "add" ? { ...payload, cohortId: cohort.id } : payload,
        savedSession(dialog.kind === "add" ? "Đã thêm buổi." : dialog.kind === "move" ? "Đã dời buổi." : "Đã lưu link phòng học."))} />}
    {dialog?.kind === "cancel" && <CancelDialog session={dialog.session} role={role} busy={busy} error={error} onCancel={close}
      onSubmit={reason => void submit({ action: "live_session_set_status", sessionId: dialog.session.id, status: "cancelled", reason, expectedRevision: dialog.session.revision },
        savedSession(`Đã hủy buổi ${dialog.session.seq}.`))} />}
    {dialog?.kind === "held" && <AiDialog titleId="lco-held-title" title={`Đánh dấu buổi ${dialog.session.seq} đã học?`} onCancel={close} lock={busy}>
      <div className="eao-dlg lco-dlg">
        <p>{sessionTime(dialog.session.starts_at)} · giờ Việt Nam. Buổi đã học thì không dời hay hủy được nữa.</p>
        {error && <p className="owner-error" role="alert">{error}</p>}
        <div className="ai-dialog-actions"><button type="button" data-safe disabled={busy} onClick={close}>Thôi</button>
          <button type="button" className="owner-primary" disabled={busy} onClick={() => void submit({ action: "live_session_set_status", sessionId: dialog.session.id, status: "held",
            expectedRevision: dialog.session.revision }, savedSession(`Đã đánh dấu buổi ${dialog.session.seq} đã học.`))}>{busy ? "Đang lưu…" : "Đánh dấu đã học"}</button></div>
      </div></AiDialog>}
  </div>;
}

function ReasonPicker({ id, value, other, onValue, onOther, disabled, error, label }: {
  id: string; value: SessionReasonId | ""; other: string; onValue: (v: SessionReasonId | "") => void; onOther: (v: string) => void;
  disabled: boolean; error?: string; label: string;
}) {
  return <>
    <label className="eao-field">{label}
      <select value={value} disabled={disabled} aria-invalid={!!error} aria-describedby={`${id}-hint${error ? ` ${id}-err` : ""}`}
        onChange={e => onValue(e.target.value as SessionReasonId | "")}>
        <option value="">Chọn lý do</option>
        {SESSION_REASONS.map(r => <option key={r.id} value={r.id}>{r.label}</option>)}
      </select></label>
    {value === "other" && <label className="eao-field">Lý do khác
      <input type="text" value={other} maxLength={500} disabled={disabled} aria-invalid={!!error} aria-describedby={`${id}-hint`} onChange={e => onOther(e.target.value)} /></label>}
    <small className="eao-muted" id={`${id}-hint`}>{COPY.noNames} Học viên thấy lý do này.</small>
    {error && <span className="eao-field-error" id={`${id}-err`}>{error}</span>}
  </>;
}

function SessionFormDialog({ mode, session, cohort, role, busy, error, onCancel, onSubmit }: {
  mode: SessionMode; session: LiveSession | null; cohort: LiveCohort; role: StaffRole; busy: boolean; error: string;
  onCancel: () => void; onSubmit: (payload: Record<string, unknown>) => void;
}) {
  const last = cohort.sessions.length ? cohort.sessions[cohort.sessions.length - 1] : null;
  const [startsAt, setStartsAt] = useState(session ? toVnInput(session.starts_at) : "");
  const [duration, setDuration] = useState(String(session ? session.duration_minutes : last ? last.duration_minutes : 60));
  const [meetingUrl, setMeetingUrl] = useState("");
  const [removeLink, setRemoveLink] = useState(false);
  const [reasonId, setReasonId] = useState<SessionReasonId | "">("");
  const [other, setOther] = useState("");
  const [errors, setErrors] = useState<SessionFormErrors>({});
  const now = Date.now();
  const late = session !== null && mode === "move" && within24h(session.starts_at, now);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const checked = validateSessionForm({ startsAt, duration, meetingUrl, removeLink, reason: sessionReasonText(reasonId, other) },
      { mode, role, now: Date.now(), session });
    setErrors(checked.errors);
    if (checked.payload) onSubmit(checked.payload);
  };
  const title = mode === "add" ? `Thêm buổi cho ${cohort.title}` : mode === "move" ? `Dời buổi ${session?.seq ?? ""}` : `Link phòng học buổi ${session?.seq ?? ""}`;
  const err = (key: keyof SessionFormErrors) => (errors[key] ? <span className="eao-field-error" id={`lco-s-err-${key}`}>{errors[key]}</span> : null);

  return <AiDialog titleId="lco-session-title" title={title} onCancel={onCancel} lock={busy}>
    <form className="eao-dlg lco-dlg" noValidate onSubmit={submit}>
      {mode !== "link" && <div className="eao-dates">
        <label className="eao-field">{mode === "move" ? "Giờ mới" : "Bắt đầu"}
          <input type="datetime-local" value={startsAt} disabled={busy} aria-invalid={!!errors.startsAt} aria-describedby={errors.startsAt ? "lco-s-err-startsAt" : undefined}
            onChange={e => setStartsAt(e.target.value)} />{err("startsAt")}</label>
        <label className="eao-field">Thời lượng (phút)
          <input type="number" inputMode="numeric" min={15} max={240} step={5} value={duration} disabled={busy} aria-invalid={!!errors.duration}
            aria-describedby={errors.duration ? "lco-s-err-duration" : undefined} onChange={e => setDuration(e.target.value)} />{err("duration")}</label>
      </div>}
      {mode !== "link" && <small className="eao-muted">Giờ Việt Nam.{role === "teacher" ? " Giờ bắt đầu cần cách bây giờ ít nhất 24 giờ." : ""}</small>}
      {mode === "link" && session && <p className="eao-muted">{sessionTime(session.starts_at)} · {session.has_link ? "đã có link (không hiện lại ở đây)" : "chưa có link"}</p>}
      {mode !== "move" && <label className="eao-field">Link phòng học{mode === "link" ? "" : " (không bắt buộc)"}
        <input type="url" inputMode="url" autoComplete="off" spellCheck={false} value={meetingUrl} maxLength={500} disabled={busy || removeLink}
          placeholder="https://meet.google.com/…" aria-invalid={!!errors.meetingUrl} aria-describedby={`lco-s-url-hint${errors.meetingUrl ? " lco-s-err-meetingUrl" : ""}`}
          onChange={e => setMeetingUrl(e.target.value)} />
        <small id="lco-s-url-hint">Chỉ học viên đã ghi danh mở được link, gần giờ học.</small>{err("meetingUrl")}</label>}
      {session?.has_link && mode === "link" && <label className="eao-check"><input type="checkbox" checked={removeLink} disabled={busy} onChange={e => setRemoveLink(e.target.checked)} /> Xóa link phòng học của buổi này</label>}
      {mode === "move" && <ReasonPicker id="lco-move-reason" label="Lý do cho học viên" value={reasonId} other={other} onValue={setReasonId} onOther={setOther} disabled={busy} error={errors.reason} />}
      {late && role === "owner" && <p className="lco-warn">{COPY.ownerLate}</p>}
      {error && <p className="owner-error" role="alert">{error}</p>}
      <div className="ai-dialog-actions"><button type="button" data-safe disabled={busy} onClick={onCancel}>Thôi</button>
        <button type="submit" className="owner-primary" disabled={busy}>{busy ? "Đang lưu…" : mode === "add" ? "Thêm buổi" : mode === "move" ? "Dời buổi" : "Lưu link"}</button></div>
    </form>
  </AiDialog>;
}

function CancelDialog({ session, role, busy, error, onCancel, onSubmit }: {
  session: LiveSession; role: StaffRole; busy: boolean; error: string; onCancel: () => void; onSubmit: (reason: string) => void;
}) {
  const [reasonId, setReasonId] = useState<SessionReasonId | "">("");
  const [other, setOther] = useState("");
  const [reasonError, setReasonError] = useState("");
  const late = within24h(session.starts_at, Date.now());
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const reason = sessionReasonText(reasonId, other);
    if (!reason) { setReasonError(COPY.reasonRequired); return; }
    if (reason.length > 500) { setReasonError("Lý do tối đa 500 ký tự."); return; }
    setReasonError("");
    onSubmit(reason);
  };
  return <AiDialog titleId="lco-cancel-title" title={`Hủy buổi ${session.seq}?`} onCancel={onCancel} lock={busy}>
    <form className="eao-dlg lco-dlg" noValidate onSubmit={submit}>
      <p>{sessionTime(session.starts_at)} · giờ Việt Nam. Buổi đã hủy không mở lại được; học viên thấy buổi này là “Đã hủy” cùng lý do.</p>
      <ReasonPicker id="lco-cancel-reason" label="Lý do cho học viên" value={reasonId} other={other} onValue={setReasonId} onOther={setOther} disabled={busy} error={reasonError} />
      {late && role === "owner" && <p className="lco-warn">{COPY.ownerLate}</p>}
      {error && <p className="owner-error" role="alert">{error}</p>}
      <div className="ai-dialog-actions"><button type="button" data-safe disabled={busy} onClick={onCancel}>Thôi</button>
        <button type="submit" className="ai-danger" disabled={busy}>{busy ? "Đang lưu…" : "Hủy buổi"}</button></div>
    </form>
  </AiDialog>;
}
