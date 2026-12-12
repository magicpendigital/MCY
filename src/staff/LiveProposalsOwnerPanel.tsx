import { useEffect, useRef, useState, type FormEvent } from "react";
import { AiDialog } from "./AiDialog";
import LiveProposalsSwitch from "./LiveProposalsSwitch";
import { useControlPlane } from "./useControlPlane";
import { COPY as LIVE_COPY } from "./liveClassesStaff";
import {
  COPY, DECLINE_LABEL, declineBody, declineLine, LIVE_PROPOSAL_DECLINE_CODES, openBody, openFormFrom, ownerCardDetail, ownerCardLine, PROPOSAL_KIND_LABEL,
  PROPOSAL_STATUS_LABEL, PROPOSAL_STATUS_TONE, proposalErrorView, writeAnswerCode, proposalIn, readOwnerProposals, readProposalAnswer, scheduleLine, validateOpenForm,
  vnDayTime, type LiveProposal, type LiveProposalDeclineCode, type OpenFormErrors, type OpenFormInput, type OwnerProposalsRead,
} from "./liveProposalsStaff";
import "./owner.css";
import "./owner-ai.css";
import "./owner-early-access.css";
import "./owner-live.css";
import "./owner-live-proposals.css";

// LC2 part 2 Owner section (board LC2-Tao-lop 3 and 5), shown under the LC0 "Lớp trực tuyến" tab: proposals waiting to open and those
// already handled, the detail table, "Mở lớp…" and "Chưa mở…" (fixed reason codes, no free text, Q6) and the proposal switch
// (LiveProposalsSwitch, NHÁP). One read (live_proposals_read) per load; the server re-checks everything on each click.
// The proposal switch and the LC0 switch share one settings revision (R2 M1): `onLiveChanged` tells the LC0 panel to read again after
// this panel changed something it shows (a new cohort, the revision); `refresh` (bumped by the LC0 panel's switch) reads this one again.

type ReadState = { kind: "loading" } | { kind: "forbidden"; text: string } | { kind: "off"; text: string } | { kind: "error"; text: string }
  | { kind: "ready"; read: OwnerProposalsRead };
type Dialog = { kind: "open" | "decline"; proposal: LiveProposal };
type Filter = "pending" | "done";
const online = () => typeof navigator === "undefined" || navigator.onLine !== false;

export default function LiveProposalsOwnerPanel({ userId, refresh = 0, onLiveChanged }: { userId: string; refresh?: number; onLiveChanged?: () => void }) {
  const { invoke } = useControlPlane(userId);
  const [state, setState] = useState<ReadState>({ kind: "loading" });
  const [reload, setReload] = useState(0);
  const [filter, setFilter] = useState<Filter>("pending");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: "ok" | "conflict"; text: string } | null>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [dialogError, setDialogError] = useState("");
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);

  useEffect(() => {
    let active = true;
    setState(s => (s.kind === "ready" ? s : { kind: "loading" }));
    void (async () => {
      const res = await invoke({ action: "live_proposals_read" });
      if (!active || res.code === "stale") return;
      if (res.code) {
        const view = proposalErrorView(res.code, { online: online(), role: "owner", read: true });
        setState(view.forbidden ? { kind: "forbidden", text: view.message } : view.off ? { kind: "off", text: view.message }
          : { kind: "error", text: res.code === "network" && !online() ? LIVE_COPY.offline : LIVE_COPY.loadFailed });
        return;
      }
      const read = readOwnerProposals(res.data);
      if (!read) { setState({ kind: "error", text: LIVE_COPY.loadFailed }); return; }
      setState({ kind: "ready", read });
    })();
    return () => { active = false; };
  }, [invoke, reload, refresh]);

  const read = state.kind === "ready" ? state.read : null;
  const proposals = read ? read.proposals : [];
  const shown = proposals.filter(p => proposalIn(p, filter));
  const selected = shown.find(p => p.id === selectedId) ?? (shown.length ? shown[0] : null);

  const closeDialog = () => { if (!busyRef.current) { setDialog(null); setDialogError(""); } };
  async function decide(body: Record<string, unknown>, okText: (p: LiveProposal & { replayed: boolean }) => string, opened: boolean) {
    if (busyRef.current) return;
    busyRef.current = true; setBusy(true); setDialogError("");
    const answer = await invoke(body);
    const res = { ...answer, code: writeAnswerCode(answer) };
    busyRef.current = false; setBusy(false);
    if (res.code === "stale") return;
    if (res.code) {
      const view = proposalErrorView(res.code, { online: online(), role: "owner" });
      if (view.forbidden) { setDialog(null); setState({ kind: "forbidden", text: view.message }); return; }
      if (view.reload) { setDialog(null); setNotice({ tone: "conflict", text: view.message }); setReload(v => v + 1); return; }
      setDialogError(view.message);
      return;
    }
    const saved = readProposalAnswer(res.data, "owner");
    setDialog(null);
    setNotice(saved ? { tone: "ok", text: okText(saved) } : { tone: "conflict", text: LIVE_COPY.saveFailed });
    if (saved) { setFilter("done"); setSelectedId(saved.id); }
    setReload(v => v + 1);
    if (opened && saved && onLiveChanged) onLiveChanged();
  }

  return <section className="owner-panel eao lco lcp" aria-label="Đề xuất lớp của giảng viên">
    <div className="owner-panel-heading"><div><span className="owner-kicker">LỚP TRỰC TUYẾN</span><h2>Đề xuất lớp của giảng viên</h2>{/* NHÁP */}
      <p>{COPY.ownerListNote}</p></div>
      <div className="eao-actions"><button type="button" disabled={state.kind === "loading" || busy}
        onClick={() => { setNotice(null); setReload(v => v + 1); }}>Tải lại</button></div></div>

    {notice && <p className={notice.tone === "ok" ? "eao-note is-ok" : "eao-note is-conflict"} role="status">{notice.text}</p>}
    {state.kind === "loading" && <p role="status" className="eao-muted">{LIVE_COPY.loading}</p>}
    {state.kind === "forbidden" && <p className="owner-error" role="alert">{state.text}</p>}
    {state.kind === "off" && <p className="eao-note is-off" role="status">{state.text}</p>}
    {state.kind === "error" && <div className="owner-error eao-retry" role="alert"><span>{state.text}</span><button type="button" onClick={() => setReload(v => v + 1)}>Thử lại</button></div>}

    {read && <LiveProposalsSwitch settings={read.settings} invoke={invoke} disabled={busy}
      onDone={(tone, text) => { setNotice({ tone, text }); setReload(v => v + 1); if (onLiveChanged) onLiveChanged(); }} />}

    {read && <div className="eao-layout">
      <div className="eao-list">
        <div className="eao-chips" role="group" aria-label="Lọc đề xuất">{/* NHÁP label */}
          <button type="button" aria-pressed={filter === "pending"} onClick={() => setFilter("pending")}>Đề xuất chờ mở ({proposals.filter(p => proposalIn(p, "pending")).length})</button>
          <button type="button" aria-pressed={filter === "done"} onClick={() => setFilter("done")}>Đã xử lý ({proposals.filter(p => proposalIn(p, "done")).length})</button>
        </div>
        {shown.length === 0 ? <p className="eao-empty">{filter === "pending" ? COPY.emptyOwnerPending : COPY.emptyOwnerDone}</p>
          : <ul className="eao-cards" aria-label="Đề xuất">{shown.map(p => <li key={p.id}>
            <button type="button" className="eao-card" aria-pressed={selected?.id === p.id} onClick={() => { setSelectedId(p.id); setNotice(null); }}>
              <strong>{p.title}</strong>
              <span>{ownerCardLine(p)}</span>
              {ownerCardDetail(p) && <span>{ownerCardDetail(p)}</span>}
              {p.status !== "pending" && <span>{PROPOSAL_STATUS_LABEL[p.status]}</span>}
            </button></li>)}</ul>}
      </div>

      <div className="eao-detail">
        {selected && <article className="eao-program" aria-labelledby="lcp-detail-title">
          <header className="eao-program-head"><div>
            <span className={`eao-pill is-${PROPOSAL_STATUS_TONE[selected.status]}`}>{PROPOSAL_STATUS_LABEL[selected.status]}</span>
            <h3 id="lcp-detail-title">{selected.title}</h3>
            <p className="eao-muted">Đề xuất của{/* NHÁP */} {selected.teacher_name || COPY.teacherFallback} · {PROPOSAL_KIND_LABEL[selected.kind].toLowerCase()}
              {selected.course_title ? ` · khóa “${selected.course_title}” bản đã duyệt` : ""} · gửi {vnDayTime(selected.created_at)}</p>
            {selected.status === "declined" && <p className="eao-muted">{declineLine(selected.decline_reason_code)}</p>}
          </div></header>
          <table className="eao-table lcp-detail" aria-label="Đề xuất và phần Owner đặt khi mở">{/* NHÁP label */}
            {/* NHÁP: every line of this table (headings, rows, small notes) awaits the Owner. */}
            <thead><tr><th scope="col">Mục</th><th scope="col">Giảng viên đề xuất</th><th scope="col">Owner đặt khi mở</th></tr></thead>
            <tbody>
              <tr><th scope="row">Giảng viên giảng dạy</th><td>{selected.teacher_name || COPY.teacherFallback} (người đề xuất)</td>
                <td>Giữ nguyên khi mở<span className="lco-small">Muốn đổi người dạy: sửa đợt sau khi mở</span></td></tr>
              <tr><th scope="row">Hình thức · tên lớp</th><td>{PROPOSAL_KIND_LABEL[selected.kind]} · {selected.title}</td>
                <td>Giữ hình thức (không đổi được sau khi mở)<span className="lco-small">Tên Owner sửa được</span></td></tr>
              <tr><th scope="row">Sĩ số</th><td>{selected.kind === "pt_1_1" ? "1" : selected.desired_capacity !== null ? `Mong muốn ${selected.desired_capacity}` : "—"}</td>
                <td>{selected.kind === "pt_1_1" ? LIVE_COPY.ptMaxOne : "Sĩ số tối đa (1–500, để trống = không giới hạn)"}</td></tr>
              <tr><th scope="row">Lịch</th><td>{scheduleLine(selected)}</td>
                <td>Mở lớp không tự tạo buổi; giảng viên thêm buổi theo lịch này ở “Đợt học của tôi”<span className="lco-small">Máy chủ kiểm trùng giờ và luật 24 giờ khi thêm từng buổi</span></td></tr>
              <tr><th scope="row">Số buổi trả phí · hạn dùng</th><td>—</td>
                <td>Chỉ Owner · hạn tự động tối đa 120 ngày (mặc định)<span className="lco-small">PT: bắt buộc số buổi trả phí, số buổi × 7 ≤ hạn</span></td></tr>
              <tr><th scope="row">Ghi danh học viên</th><td>—</td><td>Chỉ Owner, sau khi mở, ở phần ghi danh của đợt học</td></tr>
              <tr><th scope="row">Ghi chú cho Owner</th><td className="lcp-quote">{selected.note ? `“${selected.note}”` : "—"}</td>
                <td><span className="lco-small">Chỉ Owner thấy · không ghi vào nhật ký</span></td></tr>
            </tbody>
          </table>
          {selected.status === "pending" && <div className="lcp-foot">
            <div className="eao-actions">
              <button type="button" className="owner-primary" disabled={busy} onClick={() => { setDialogError(""); setDialog({ kind: "open", proposal: selected }); }}>Mở lớp…</button>
              <button type="button" className="ai-btn-danger" disabled={busy} onClick={() => { setDialogError(""); setDialog({ kind: "decline", proposal: selected }); }}>Chưa mở…</button>
            </div>
            <p className="eao-muted">{COPY.serverRechecks}</p>
          </div>}
        </article>}
      </div>
    </div>}

    {dialog?.kind === "open" && <OpenDialog proposal={dialog.proposal} busy={busy} error={dialogError} onCancel={closeDialog}
      onSubmit={fields => void decide(openBody(dialog.proposal, fields), p => p.replayed ? "Đề xuất này đã được mở trước đó; không tạo đợt thứ hai." /* NHÁP */
        : "Đã mở lớp. Đợt học mới có trong danh sách đợt học; ghi danh học viên ở đó." /* NHÁP */, true)} />}
    {dialog?.kind === "decline" && <DeclineDialog busy={busy} error={dialogError} onCancel={closeDialog}
      onSubmit={code => void decide(declineBody(dialog.proposal, code), () => "Đã ghi “chưa mở”. Giảng viên thấy lý do đã chọn." /* NHÁP */, false)} />}
  </section>;
}

// ---- "Mở lớp “{tên}”" (board 5) -------------------------------------------------------------------------------------------------
function OpenDialog({ proposal, busy, error, onCancel, onSubmit }: {
  proposal: LiveProposal; busy: boolean; error: string; onCancel: () => void; onSubmit: (fields: Record<string, unknown>) => void;
}) {
  const [form, setForm] = useState<OpenFormInput>(() => openFormFrom(proposal));
  const [errors, setErrors] = useState<OpenFormErrors>({});
  const set = (k: keyof OpenFormInput, v: string) => setForm(f => ({ ...f, [k]: v }));
  const err = (k: keyof OpenFormErrors) => errors[k] ? <span id={`lcp-o-err-${k}`} className="eao-field-error">{errors[k]}</span> : null;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const checked = validateOpenForm(proposal.kind, form);
    setErrors(checked.errors);
    if (checked.body) onSubmit(checked.body);
  };
  return <AiDialog titleId="lcp-open-title" title={`Mở lớp “${proposal.title}”`} onCancel={onCancel} lock={busy} wide>
    <form className="eao-dlg lco-dlg lcp-dlg" noValidate onSubmit={submit}>
      <div className="eao-field">Giảng viên giảng dạy
        <span className="lcp-locked">{proposal.teacher_name || COPY.teacherFallback} (người đề xuất){/* NHÁP */} <span className="eao-pill is-off">cố định{/* NHÁP */}</span></span></div>
      <div className="lcp-grid">
        {proposal.kind === "group" ? <label className="eao-field">Sĩ số tối đa
          <input type="number" inputMode="numeric" min={1} max={500} step={1} value={form.maxLearners} placeholder={"Để trống = không giới hạn" /* NHÁP */} disabled={busy}
            aria-invalid={!!errors.maxLearners} aria-describedby={errors.maxLearners ? "lcp-o-err-maxLearners" : undefined}
            onChange={e => set("maxLearners", e.target.value)} />{err("maxLearners")}</label>
          : <label className="eao-field">Số buổi trả phí
            <input type="number" inputMode="numeric" min={1} max={200} step={1} value={form.paidSessions} required disabled={busy}
              aria-invalid={!!errors.paidSessions} aria-describedby={errors.paidSessions ? "lcp-o-err-paidSessions" : undefined}
              onChange={e => set("paidSessions", e.target.value)} />{err("paidSessions")}</label>}
        <label className="eao-field">Hạn dùng tối đa (ngày)
          <input type="number" inputMode="numeric" min={7} max={400} step={1} value={form.autoMaxDays} disabled={busy} aria-invalid={!!errors.autoMaxDays}
            aria-describedby={errors.autoMaxDays ? "lcp-o-err-autoMaxDays" : undefined} onChange={e => set("autoMaxDays", e.target.value)} />{err("autoMaxDays")}</label>
      </div>
      {proposal.kind === "pt_1_1" && <p className="eao-muted">{LIVE_COPY.ptMaxOne}</p>}
      <p className="eao-field">Sau khi mở{/* NHÁP */}<span className="eao-muted">Mở, chưa bắt đầu · Owner ghi danh trước buổi đầu{/* NHÁP */}</span></p>
      {error && <p className="owner-error" role="alert">{error}</p>}
      <div className="ai-dialog-actions"><button type="button" data-safe disabled={busy} onClick={onCancel}>Thôi{/* NHÁP */}</button>
        <button type="submit" className="owner-primary" disabled={busy}>{busy ? "Đang lưu…" : "Mở lớp"}</button></div>
      <p className="eao-muted">{COPY.openAudit}</p>
    </form>
  </AiDialog>;
}

// ---- "Chưa mở đề xuất này" (board 5; fixed reason codes, no free text, Q6) ---------------------------------------------------------
function DeclineDialog({ busy, error, onCancel, onSubmit }: {
  busy: boolean; error: string; onCancel: () => void; onSubmit: (code: LiveProposalDeclineCode) => void;
}) {
  const [code, setCode] = useState<LiveProposalDeclineCode | "">("");
  const [missing, setMissing] = useState(false);
  return <AiDialog titleId="lcp-decline-title" title="Chưa mở đề xuất này" onCancel={onCancel} lock={busy}>
    <div className="eao-dlg">
      <fieldset className="eao-field eao-fieldset lco-radios" aria-describedby={missing ? "lcp-d-err" : undefined}><legend>Lý do (giảng viên thấy lý do này){/* NHÁP */}</legend>
        {LIVE_PROPOSAL_DECLINE_CODES.map(c => <label key={c} className="eao-check"><input type="radio" name="lcp-decline" checked={code === c} disabled={busy}
          onChange={() => { setCode(c); setMissing(false); }} /> {DECLINE_LABEL[c]}</label>)}</fieldset>
      {missing && <span id="lcp-d-err" className="eao-field-error">{COPY.errReason}</span>}
      {error && <p className="owner-error" role="alert">{error}</p>}
      <div className="ai-dialog-actions"><button type="button" data-safe disabled={busy} onClick={onCancel}>Thôi{/* NHÁP */}</button>
        <button type="button" className="ai-danger" disabled={busy} onClick={() => { if (code) onSubmit(code); else setMissing(true); }}>{busy ? "Đang lưu…" : "Chưa mở"}</button></div>
      <p className="eao-muted">{COPY.declineAudit}</p>
    </div>
  </AiDialog>;
}
