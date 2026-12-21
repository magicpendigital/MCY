import { useEffect, useRef, useState, type FormEvent } from "react";
import { AiDialog } from "./AiDialog";
import { useControlPlane } from "./useControlPlane";
import { COPY as LIVE_COPY } from "./liveClassesStaff";
import {
  canCreate, canEdit, COPY, declineLine, LIVE_PROPOSAL_LIMITS, PROPOSAL_KIND_LABEL, PROPOSAL_STATUS_LABEL, PROPOSAL_STATUS_TONE, proposalErrorView, writeAnswerCode,
  proposalFormFrom, proposalKey, proposalOkText, proposalSaveBody, quotaState, readProposalAnswer, readTeacherProposals, teacherRowLine, validateProposalForm, vnDayTime,
  withdrawBody, type LiveProposal, type LiveProposalKind, type ProposalCourse, type ProposalFormErrors, type ProposalFormInput, type TeacherProposalsRead,
} from "./liveProposalsStaff";
import { ReadOnlyNote, ReadOnlyReason, readOnlyProps } from "./TeacherAgreementNotices";
import "./owner.css";
import "./owner-ai.css";
import "./owner-early-access.css";
import "./owner-live.css";
import "./owner-live-proposals.css";

// LC2 part 2 teacher section "Đề xuất lớp" (board LC2-Tao-lop 1 and 2). The teacher's own proposals only (live_proposals_read answers
// only those, without the note text); no learner data anywhere. Every write is one explicit click; the server re-checks the teacher,
// the course, the switches, the limits and the revision.

type Ready = Extract<TeacherProposalsRead, { enabled: true }>;
type ReadState = { kind: "loading" } | { kind: "forbidden"; text: string } | { kind: "off"; text: string } | { kind: "error"; text: string }
  | { kind: "ready"; read: Ready };
type Dialog = { kind: "new"; from: LiveProposal | null } | { kind: "edit"; proposal: LiveProposal } | { kind: "withdraw"; proposal: LiveProposal };
const online = () => typeof navigator === "undefined" || navigator.onLine !== false;

// `readOnly` (TM10 N15, Owner 21/12): part A is not held, so new proposals, edits and re-proposals are off with the reason (the server
// guard refuses live_proposal_save too); withdrawing a waiting proposal and viewing stay open.
const WHY = "tma-why-proposals";
export default function LiveProposalsTeacherPanel({ userId, onOpenCohorts, readOnly = false }: { userId: string; onOpenCohorts?: () => void; readOnly?: boolean }) {
  const { invoke } = useControlPlane(userId);
  const [state, setState] = useState<ReadState>({ kind: "loading" });
  const [reload, setReload] = useState(0);
  const [notice, setNotice] = useState<{ tone: "ok" | "conflict"; text: string } | null>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [dialogError, setDialogError] = useState("");
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const key = useRef(proposalKey());

  useEffect(() => {
    let active = true;
    setState(s => (s.kind === "ready" ? s : { kind: "loading" }));
    void (async () => {
      const res = await invoke({ action: "live_proposals_read" });
      if (!active || res.code === "stale") return;
      if (res.code) {
        const view = proposalErrorView(res.code, { online: online(), role: "teacher", read: true });
        setState(view.forbidden ? { kind: "forbidden", text: view.message } : view.off ? { kind: "off", text: view.message }
          : { kind: "error", text: res.code === "network" && !online() ? LIVE_COPY.offline : LIVE_COPY.loadFailed });
        return;
      }
      const read = readTeacherProposals(res.data);
      if (!read) { setState({ kind: "error", text: LIVE_COPY.loadFailed }); return; }
      if (!read.enabled) { setState({ kind: "off", text: COPY.teacherOff }); return; }
      setState({ kind: "ready", read });
    })();
    return () => { active = false; };
  }, [invoke, reload]);

  const read = state.kind === "ready" ? state.read : null;
  const quota = read ? quotaState(read.limits) : null;

  const openDialog = (d: Dialog) => {
    if (readOnly && d.kind !== "withdraw") return;
    setDialogError("");
    if (d.kind === "new") key.current = proposalKey();
    setDialog(d);
  };
  const closeDialog = () => { if (!busyRef.current) { setDialog(null); setDialogError(""); } };

  async function act(body: Record<string, unknown>, action: "create" | "edit" | "withdraw") {
    if (busyRef.current) return;
    busyRef.current = true; setBusy(true); setDialogError("");
    const answer = await invoke(body);
    const res = { ...answer, code: writeAnswerCode(answer) };
    busyRef.current = false; setBusy(false);
    if (res.code === "stale") return;
    if (res.code) {
      // A 429 on an edit is only the 24-hour limit; on a new proposal it may also be the 10 pending (R2 L6).
      const view = proposalErrorView(res.code, { online: online(), role: "teacher", edit: action === "edit",
        pendingFull: action === "create" && read ? read.limits.pending >= read.limits.pending_max : false });
      if (view.forbidden) { setDialog(null); setState({ kind: "forbidden", text: view.message }); return; }
      if (view.off) { setDialog(null); setState({ kind: "off", text: view.message }); return; }
      if (view.reload || res.code === "proposal_limit_reached") {
        if (view.regenerateKey) key.current = proposalKey();
        setDialog(null); setNotice({ tone: "conflict", text: view.message }); setReload(v => v + 1); return;
      }
      setDialogError(view.message);
      return;
    }
    const saved = readProposalAnswer(res.data, "teacher");
    setDialog(null);
    setNotice(saved ? { tone: "ok", text: proposalOkText(action, saved.replayed) } : { tone: "conflict", text: LIVE_COPY.saveFailed });
    setReload(v => v + 1);
  }

  return <section className="owner-panel eao lco lcp-page" aria-label="Đề xuất của tôi">
    <div className="owner-panel-heading"><div><span className="owner-kicker">LỚP TRỰC TUYẾN</span><h2>Đề xuất của tôi</h2>
      <p>{COPY.formFoot}</p></div>
      <div className="eao-actions">
        <button type="button" disabled={state.kind === "loading" || busy} onClick={() => { setNotice(null); setReload(v => v + 1); }}>Tải lại</button>
        {read && <button type="button" className="owner-primary" disabled={busy || !canCreate(quota) || read.courses.length === 0}
          {...readOnlyProps(readOnly, WHY)} onClick={() => openDialog({ kind: "new", from: null })}>Đề xuất lớp mới</button>}
      </div></div>
    {readOnly && <ReadOnlyNote page="proposals" />}
    {readOnly && read && <ReadOnlyReason id={WHY} />}

    {notice && <p className={notice.tone === "ok" ? "eao-note is-ok" : "eao-note is-conflict"} role="status">{notice.text}</p>}
    {state.kind === "loading" && <p role="status" className="eao-muted">{LIVE_COPY.loading}</p>}
    {state.kind === "forbidden" && <p className="owner-error" role="alert">{state.text}</p>}
    {state.kind === "off" && <p className="eao-note is-off" role="status">{state.text}</p>}
    {state.kind === "error" && <div className="owner-error eao-retry" role="alert"><span>{state.text}</span><button type="button" onClick={() => setReload(v => v + 1)}>Thử lại</button></div>}

    {read && <>
      {quota === "pending_full" && <p className="lco-warn" role="status">{COPY.pendingFullWarn}</p>}
      {quota === "daily_full" && <p className="lco-warn" role="status">{COPY.dailyFull}</p>}
      {read.courses.length === 0 && <p className="eao-note is-off" role="status">{COPY.noCourses}</p>}
      {read.proposals.length === 0 ? <p className="eao-empty">{COPY.emptyTeacher}</p>
        : <table className="eao-table lcp-table" aria-label="Đề xuất của tôi">
          <thead><tr><th scope="col">Lớp đề xuất</th><th scope="col">Gửi lúc</th><th scope="col">Trạng thái</th><th scope="col">Việc</th></tr></thead>
          <tbody>{read.proposals.map(p => <tr key={p.id}>
            <td><strong>{p.title}</strong><span className="lco-small">{teacherRowLine(p)}</span></td>
            <td>{vnDayTime(p.created_at)}</td>
            <td><span className={`eao-pill is-${PROPOSAL_STATUS_TONE[p.status]}`}>{PROPOSAL_STATUS_LABEL[p.status]}</span>
              {p.status === "opened" && <span className="lco-small">thành “{p.title}”{/* NHÁP */}</span>}
              {p.status === "declined" && <span className="lco-small">{declineLine(p.decline_reason_code)}</span>}</td>
            <td><div className="eao-actions">
              {p.status === "pending" && <>
                <button type="button" disabled={busy || !canEdit(quota)} {...readOnlyProps(readOnly, WHY)} aria-label={`Sửa đề xuất ${p.title}` /* NHÁP */} onClick={() => openDialog({ kind: "edit", proposal: p })}>Sửa</button>
                <button type="button" className="ai-btn-danger" disabled={busy} aria-label={`Rút đề xuất ${p.title}` /* NHÁP */} onClick={() => openDialog({ kind: "withdraw", proposal: p })}>Rút đề xuất</button></>}
              {p.status === "opened" && onOpenCohorts && <button type="button" disabled={busy} onClick={onOpenCohorts}>Xem đợt học</button>}
              {(p.status === "declined" || p.status === "withdrawn") && <button type="button" disabled={busy || !canCreate(quota) || read.courses.length === 0}
                {...readOnlyProps(readOnly, WHY)} aria-label={`Đề xuất lại ${p.title}` /* NHÁP */} onClick={() => openDialog({ kind: "new", from: p })}>Đề xuất lại</button>}
            </div></td>
          </tr>)}</tbody>
        </table>}
      <p className="eao-note">{COPY.afterOpen}</p>
      <p className="eao-muted">{COPY.editRule}</p>
    </>}

    {dialog && dialog.kind !== "withdraw" && read && <ProposalDialog key={dialog.kind === "edit" ? dialog.proposal.id : `new-${dialog.from ? dialog.from.id : ""}`}
      proposal={dialog.kind === "edit" ? dialog.proposal : null} from={dialog.kind === "new" ? dialog.from : null} courses={read.courses}
      busy={busy} error={dialogError} onCancel={closeDialog}
      onSubmit={(body) => void act(body, dialog.kind === "edit" ? "edit" : "create")}
      submitKey={key.current} />}

    {dialog?.kind === "withdraw" && <AiDialog titleId="lcp-withdraw-title" title={`Rút đề xuất “${dialog.proposal.title}”?` /* NHÁP */} onCancel={closeDialog} lock={busy}>
      <div className="eao-dlg">
        <p>{COPY.withdrawBody}</p>
        {dialogError && <p className="owner-error" role="alert">{dialogError}</p>}
        <div className="ai-dialog-actions"><button type="button" data-safe disabled={busy} onClick={closeDialog}>Thôi{/* NHÁP */}</button>
          <button type="button" className="ai-danger" disabled={busy}
            onClick={() => void act(withdrawBody(dialog.proposal), "withdraw")}>{busy ? "Đang lưu…" : "Rút đề xuất"}</button></div>
      </div></AiDialog>}
  </section>;
}

// ---- "Đề xuất lớp mới" / "Sửa đề xuất" (board 1) ---------------------------------------------------------------------------------
function ProposalDialog({ proposal, from, courses, busy, error, onCancel, onSubmit, submitKey }: {
  proposal: LiveProposal | null; from: LiveProposal | null; courses: ProposalCourse[]; busy: boolean; error: string; onCancel: () => void;
  onSubmit: (body: Record<string, unknown>) => void; submitKey: string;
}) {
  const editing = proposal !== null;
  const [form, setForm] = useState<ProposalFormInput>(() => proposalFormFrom(proposal ?? from, courses));
  const [errors, setErrors] = useState<ProposalFormErrors>({});
  const set = <K extends keyof ProposalFormInput>(k: K, v: ProposalFormInput[K]) => setForm(f => ({ ...f, [k]: v }));
  const courseMissing = form.courseItemId !== "" && !courses.some(c => c.item_id === form.courseItemId);
  const err = (k: keyof ProposalFormErrors) => errors[k] ? <span id={`lcp-err-${k}`} className="eao-field-error">{errors[k]}</span> : null;
  const described = (k: keyof ProposalFormErrors, hint?: string) => [hint, errors[k] ? `lcp-err-${k}` : ""].filter(Boolean).join(" ") || undefined;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const checked = validateProposalForm(form, { now: Date.now(), keepPlanned: proposal ? proposal.planned_first_session_at : null });
    setErrors(checked.errors);
    if (!checked.value) return;
    onSubmit(proposalSaveBody(checked.value, proposal, submitKey));
  };

  return <AiDialog titleId="lcp-form-title" title={editing ? "Sửa đề xuất" /* NHÁP */ : "Đề xuất lớp mới"} onCancel={onCancel} lock={busy} wide>
    <form className="eao-dlg lco-dlg lcp-dlg" noValidate onSubmit={submit}>
      <div className="lcp-grid">
        <label className="eao-field">Khóa trực tuyến
          <select value={form.courseItemId} disabled={busy} aria-invalid={!!errors.courseItemId} aria-describedby={described("courseItemId", "lcp-course-hint")}
            onChange={e => set("courseItemId", e.target.value)}>
            <option value="">Chọn khóa</option>{/* NHÁP */}
            {courseMissing && <option value={form.courseItemId}>{(proposal ?? from)?.course_title ?? "Khóa đang chọn" /* NHÁP */}</option>}
            {courses.map(c => <option key={c.item_id} value={c.item_id}>{c.title || COPY.courseUntitled}</option>)}
          </select><small id="lcp-course-hint">{COPY.courseHint}</small>{err("courseItemId")}</label>
        <div className="eao-field">Giảng viên giảng dạy
          <span className="lcp-locked" aria-describedby="lcp-teacher-hint">Bạn{/* NHÁP */} <span className="eao-pill is-off">cố định{/* NHÁP */}</span></span>
          <small id="lcp-teacher-hint">{COPY.teacherLockedHint}</small></div>
        {editing ? <p className="eao-field">Hình thức<span className="eao-muted">{PROPOSAL_KIND_LABEL[form.kind]}</span></p>
          : <fieldset className="eao-field eao-fieldset"><legend>Hình thức</legend>
            {(["group", "pt_1_1"] as LiveProposalKind[]).map(k => <label key={k} className="eao-check"><input type="radio" name="lcp-kind" checked={form.kind === k}
              disabled={busy} onChange={() => set("kind", k)} /> {PROPOSAL_KIND_LABEL[k]}</label>)}</fieldset>}
        <label className="eao-field">Tên lớp
          <input type="text" value={form.title} maxLength={LIVE_PROPOSAL_LIMITS.titleMax} disabled={busy} aria-invalid={!!errors.title}
            aria-describedby={described("title")} onChange={e => set("title", e.target.value)} />{err("title")}</label>
        {form.kind === "group" ? <label className="eao-field">Sĩ số mong muốn (tùy chọn)
          <input type="number" inputMode="numeric" min={1} max={500} step={1} value={form.desiredCapacity} disabled={busy} aria-invalid={!!errors.desiredCapacity}
            aria-describedby={described("desiredCapacity", "lcp-cap-hint")} onChange={e => set("desiredCapacity", e.target.value)} />
          <small id="lcp-cap-hint">{COPY.capacityHint}</small>{err("desiredCapacity")}</label>
          : <p className="eao-field">Sĩ số<span className="eao-muted">{LIVE_COPY.ptMaxOne}</span></p>}
        <label className="eao-field">Buổi đầu dự kiến (giờ Việt Nam)
          <input type="datetime-local" value={form.firstSessionAt} disabled={busy} aria-invalid={!!errors.firstSessionAt}
            aria-describedby={described("firstSessionAt")} onChange={e => set("firstSessionAt", e.target.value)} />{err("firstSessionAt")}</label>
        <label className="eao-field">Thời lượng (phút)
          <input type="number" inputMode="numeric" min={15} max={240} step={5} value={form.durationMinutes} disabled={busy} aria-invalid={!!errors.durationMinutes}
            aria-describedby={described("durationMinutes")} onChange={e => set("durationMinutes", e.target.value)} />{err("durationMinutes")}</label>
        <label className="eao-field">Số buổi dự kiến
          <input type="number" inputMode="numeric" min={1} max={200} step={1} value={form.desiredSessions} disabled={busy} aria-invalid={!!errors.desiredSessions}
            aria-describedby={described("desiredSessions")} onChange={e => set("desiredSessions", e.target.value)} />{err("desiredSessions")}</label>
        <label className="eao-field lcp-wide">Ghi chú cho Owner (tùy chọn, tối đa 300 ký tự)
          <textarea value={form.note} maxLength={LIVE_PROPOSAL_LIMITS.rawTextMax} placeholder={COPY.notePlaceholder} disabled={busy || form.removeNote}
            aria-invalid={!!errors.note} aria-describedby={described("note", editing && proposal?.has_note ? "lcp-note-kept" : undefined)}
            onChange={e => set("note", e.target.value)} />
          {editing && proposal?.has_note && <small id="lcp-note-kept">{COPY.noteKept}</small>}{err("note")}</label>
        {editing && proposal?.has_note && <label className="eao-check lcp-wide"><input type="checkbox" checked={form.removeNote} disabled={busy}
          onChange={e => { set("removeNote", e.target.checked); if (e.target.checked) set("note", ""); }} /> {COPY.noteRemove}</label>}
      </div>
      <p className="lcp-own"><b>Owner đặt khi mở lớp:{/* NHÁP */}</b> {COPY.ownerSets}</p>
      {error && <p className="owner-error" role="alert">{error}</p>}
      <div className="lcp-foot"><p className="eao-muted">{COPY.formFoot}</p>
        <div className="ai-dialog-actions"><button type="button" data-safe disabled={busy} onClick={onCancel}>Hủy{/* NHÁP */}</button>
          <button type="submit" className="owner-primary" disabled={busy}>{busy ? "Đang gửi…" /* NHÁP */ : editing ? "Lưu đề xuất" /* NHÁP */ : "Gửi đề xuất cho Owner"}</button></div></div>
    </form>
  </AiDialog>;
}
