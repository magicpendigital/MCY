import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import {
  approveDeletion, executeDeletion, LEGACY_KINDS, ownerNoteValid, readDeletionChecklist, readDeletionQueue, refuseDeletion, typedCodeMatches,
  type DeletionChecklist, type DeletionContentSummary, type DeletionFailure, type OwnerDeletionRequest, type TeacherDeletionRefuseCode,
} from "../backend/teacherDeletionClient";
import { AiDialog } from "./AiDialog";
import { useControlPlane } from "./useControlPlane";
import { vnDay } from "./earlyAccessOwner";
import { CONTENT_COPY, OWNER_COPY as O, REFUSE_REASONS, TEACHER_COPY, ownerFailureText, ownerStatusLabel, overTarget, spellCode, vnDaysBetween } from "./teacherDeletionStaff";
import "./owner-ai.css";
import "./owner-early-access.css";
import "./owner-deletion.css";

// LC3 Owner queue inside "Giảng viên" (board LC3b-Owner-hang-doi-xoa, approved 11/12/2026). One read when the tab opens, one per
// button; every Owner action is a click plus a confirm dialog. Shown: request code, teacher display name, status, dates, counts.
// Never shown: an account id, an email, a learner's name, or a raw server error code (last_error stays server-side).

type Filter = "open" | "closed";
type Queue = { kind: "loading" } | { kind: "error" } | { kind: "off" } | { kind: "missing" } | { kind: "ready"; rows: OwnerDeletionRequest[] };
type Detail = { kind: "loading" } | { kind: "error"; reason: DeletionFailure } | { kind: "ready"; check: DeletionChecklist };
type Notice = { tone: "ok" | "conflict" | "error"; text: string } | null;
type Confirm = null | "approve" | "execute" | "refuse";

// LC3d step 2 list: its own chunk, fetched only when a request is opened (never when the queue opens).
const TeacherDeletionContent = lazy(() => import("./TeacherDeletionContent"));

const isOpen = (r: OwnerDeletionRequest) => r.status === "submitted" || r.status === "executing";
const nameOf = (r: OwnerDeletionRequest) => r.teacherName || O.noName;

function Code({ code }: { code: string }) {
  return <strong className="tdl-code" aria-label={spellCode(code)}>{code}</strong>;
}
function Waited({ iso, now }: { iso: string; now: number }) {
  const days = vnDaysBetween(iso, now);
  if (days === null) return <>—</>;
  return <>{O.days(days)}{overTarget(days) && <span className="tdl-over"><span aria-hidden="true">⏱ </span>{O.overdue}</span>}</>;
}

export default function TeacherDeletionQueuePanel({ userId, onOpenLive, onOpenCount }: {
  userId: string;
  onOpenLive: () => void;
  /** Number of open requests after each queue read, for the "Giảng viên" tab badge (0 hides it). */
  onOpenCount: (n: number) => void;
}) {
  const { invoke } = useControlPlane(userId);
  const [queue, setQueue] = useState<Queue>({ kind: "loading" });
  const [reload, setReload] = useState(0);
  const [filter, setFilter] = useState<Filter>("open");
  const [selected, setSelected] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const count = useRef(onOpenCount); count.current = onOpenCount;

  useEffect(() => {
    let active = true;
    setQueue(q => (q.kind === "ready" ? q : { kind: "loading" }));
    void (async () => {
      const res = await readDeletionQueue(invoke);
      if (!active) return;
      if (!res.ok) { setQueue(res.reason === "off" ? { kind: "off" } : res.reason === "invalid" ? { kind: "missing" } : { kind: "error" }); return; }
      count.current(res.value.filter(isOpen).length);
      setQueue({ kind: "ready", rows: res.value });
    })();
    return () => { active = false; };
  }, [invoke, reload]);

  const again = () => setReload(v => v + 1);
  const now = Date.now();
  const rows = queue.kind === "ready" ? queue.rows : [];
  const openRows = rows.filter(isOpen).sort((a, b) => Date.parse(a.submittedAt) - Date.parse(b.submittedAt));
  const closedRows = rows.filter(r => !isOpen(r)).sort((a, b) => Date.parse(b.decidedAt || b.submittedAt) - Date.parse(a.decidedAt || a.submittedAt));
  const shown = filter === "open" ? openRows : closedRows;
  // A request that closed meanwhile (done, refused, withdrawn) drops back to the queue.
  const current = selected ? rows.find(r => r.id === selected && isOpen(r)) || null : null;

  return <section className="owner-panel eao tdl" aria-labelledby="tdl-queue-title">
    <div className="owner-panel-heading"><div><span className="owner-kicker">{O.kicker}</span><h2 id="tdl-queue-title">{O.title}</h2></div>
      <button type="button" onClick={() => { setNotice(null); again(); }}>{O.reload}</button></div>
    <div role="status" aria-live="polite">
      {notice && notice.tone !== "error" && <p className={notice.tone === "ok" ? "eao-note is-ok" : "eao-note is-conflict"}>{notice.text}</p>}
    </div>
    {notice && notice.tone === "error" && <p className="owner-error" role="alert">{notice.text}</p>}

    {queue.kind === "loading" && <p className="tdl-skeleton" role="status">{O.loading}</p>}
    {queue.kind === "error" && <div className="owner-error eao-retry" role="alert"><span>{O.loadFailed}</span><button type="button" onClick={again}>{O.retry}</button></div>}
    {queue.kind === "off" && <p className="eao-note is-off" role="status">{O.off}</p>}
    {queue.kind === "missing" && <p className="owner-attention-note">{O.missing}</p>}

    {queue.kind === "ready" && current && <RequestDetail key={`${current.id}:${reload}`} invoke={invoke} row={current} now={now}
      onBack={() => setSelected(null)} onOpenLive={onOpenLive}
      onChanged={(text, tone) => { setNotice(text ? { text, tone: tone || "ok" } : null); again(); }} />}

    {queue.kind === "ready" && !current && <>
      <div className="tdl-filters" role="group" aria-label="Lọc yêu cầu">
        <button type="button" aria-pressed={filter === "open"} onClick={() => setFilter("open")}>{O.open(openRows.length)}</button>
        <button type="button" aria-pressed={filter === "closed"} onClick={() => setFilter("closed")}>{O.closed}</button>
      </div>
      {filter === "open" && <p className="eao-muted">{O.waitedNote}</p>}
      {filter === "closed" && <p className="eao-muted">{O.closedNote}</p>}
      {shown.length === 0
        ? <div className="eao-empty" role="status"><p>{filter === "open" ? O.empty : O.emptyClosed}</p>
          {filter === "open" && <button type="button" onClick={() => setFilter("closed")}>{O.seeClosed}</button>}</div>
        : <table className="eao-table">
          <thead><tr><th scope="col">{O.colCode}</th><th scope="col">{O.colTeacher}</th><th scope="col">{O.colStatus}</th><th scope="col">{O.colSent}</th>
            <th scope="col">{filter === "open" ? O.colWaited : O.colDecided}</th><th scope="col" aria-label={O.openRow} /></tr></thead>
          <tbody>{shown.map(r => <tr key={r.id}>
            <td data-label={O.colCode}><Code code={r.code} /></td>
            <td data-label={O.colTeacher}>{r.status === "done" ? "—" : nameOf(r)}</td>
            <td data-label={O.colStatus}>{ownerStatusLabel(r.status)}</td>
            <td data-label={O.colSent}>{vnDay(r.submittedAt)}</td>
            <td data-label={filter === "open" ? O.colWaited : O.colDecided}>{filter === "open" ? <Waited iso={r.submittedAt} now={now} /> : (r.decidedAt ? vnDay(r.decidedAt) : "—")}</td>
            <td data-label="">{isOpen(r) && <button type="button" aria-label={`${O.openRow} ${spellCode(r.code)}`} onClick={() => { setNotice(null); setSelected(r.id); }}>{O.openRow}</button>}</td>
          </tr>)}</tbody>
        </table>}
    </>}
  </section>;
}

function RequestDetail({ invoke, row, now, onBack, onOpenLive, onChanged }: {
  invoke: ReturnType<typeof useControlPlane>["invoke"];
  row: OwnerDeletionRequest;
  now: number;
  onBack: () => void;
  onOpenLive: () => void;
  onChanged: (text: string, tone?: "ok" | "conflict" | "error") => void;
}) {
  const [detail, setDetail] = useState<Detail>({ kind: "loading" });
  const [reload, setReload] = useState(0);
  const [busy, setBusy] = useState(false);
  const [typed, setTyped] = useState("");
  const [notified, setNotified] = useState(false);
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [reason, setReason] = useState<TeacherDeletionRefuseCode>(REFUSE_REASONS[0].code);
  const [note, setNote] = useState("");
  const [result, setResult] = useState<Notice>(null);
  const [content, setContent] = useState<DeletionContentSummary | null>(null);

  useEffect(() => {
    let active = true;
    setDetail(d => (d.kind === "ready" ? d : { kind: "loading" }));
    void (async () => {
      const res = await readDeletionChecklist(invoke, row.id);
      if (!active) return;
      setDetail(res.ok ? { kind: "ready", check: res.value } : { kind: "error", reason: res.reason });
    })();
    return () => { active = false; };
  }, [invoke, row.id, reload]);

  const close = useCallback(() => { if (!busy) setConfirm(null); }, [busy]);
  const failed = (reason: DeletionFailure) => {
    setConfirm(null);
    if (reason === "stale" || reason === "not_found" || reason === "busy") { onChanged(ownerFailureText(reason), "conflict"); return; }
    if (reason === "blocked") setReload(v => v + 1);
    setResult({ tone: "error", text: ownerFailureText(reason) });
  };
  const run = async (work: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setResult(null);
    try { await work(); } finally { setBusy(false); }
  };
  const execute = async (id: string) => {
    const res = await executeDeletion(invoke, id);
    setConfirm(null);
    if (!res.ok) { failed(res.reason); return; }
    if (res.value.kind === "done") { onChanged(res.value.replayed ? O.replayed : `${O.doneNow}`, "ok"); return; }
    const text = res.value.reason === "teacher_busy" ? O.busy : res.value.reason === "blockers_remain" ? O.heldBlockers : O.heldGuard;
    setResult({ tone: "conflict", text });
    setReload(v => v + 1);
  };
  const approve = (check: DeletionChecklist) => run(async () => {
    const res = await approveDeletion(invoke, check.request, typed, notified);
    if (!res.ok) { failed(res.reason); return; }
    if (res.value.status === "done") { setConfirm(null); onChanged(O.doneNow, "ok"); return; }
    await execute(res.value.id);
  });
  const retryExecute = (check: DeletionChecklist) => run(() => execute(check.request.id));
  const refuse = (check: DeletionChecklist) => run(async () => {
    const res = await refuseDeletion(invoke, check.request, reason, note.trim());
    if (!res.ok) { failed(res.reason); return; }
    setConfirm(null);
    onChanged(O.refusedNow, "ok");
  });

  const check = detail.kind === "ready" ? detail.check : null;
  const req = check ? check.request : row;
  const counts = check ? check.counts : null;
  const executing = req.status === "executing";
  const codeOk = typedCodeMatches(typed, req.code);
  const needsNotified = check ? check.needsLearnersNotified : false;
  const why = !check || !counts ? O.whyOffCounts
    : check.blocked ? O.whyOffBlocked(counts.blockers)
    : !codeOk ? O.whyOffCode
    : needsNotified && !notified ? O.whyOffNotified : "";
  const noteOk = note.trim() === "" || ownerNoteValid(note.trim());
  // Q1: never blocks "Duyệt và xóa"; only says how many teacher items still show and will be hidden on delete.
  const remaining = content ? content.visible : counts ? counts.visibleItems : 0;
  const reasonLabel = (REFUSE_REASONS.find(r => r.code === reason) || REFUSE_REASONS[0]).label;

  return <div className="tdl-detail">
    <div className="eao-actions"><button type="button" onClick={onBack}>← {O.back}</button></div>
    <h3><Code code={req.code} /> · {nameOf(req)}</h3>
    <p className="eao-muted">{O.sentLine(vnDay(req.submittedAt), "")}<Waited iso={req.submittedAt} now={now} /> · {ownerStatusLabel(req.status)}</p>

    <div role="status" aria-live="polite">{result && result.tone !== "error" && <p className="eao-note is-conflict">{result.text}</p>}</div>
    {result && result.tone === "error" && <p className="owner-error" role="alert">{result.text}</p>}

    {detail.kind === "loading" && <p className="tdl-skeleton" role="status">{O.loading}</p>}
    {detail.kind === "error" && <div className="owner-error eao-retry" role="alert"><span>{ownerFailureText(detail.reason)}</span><button type="button" onClick={() => setReload(v => v + 1)}>{O.retry}</button></div>}

    {check && <ol className="tdl-steps">
      <li className="tdl-step">
        <h4><span className="tdl-step-n" aria-hidden="true">1</span>{O.step1(counts ? counts.blockers : 0)}</h4>
        {!counts && <p className="eao-muted">{O.whyOffCounts}</p>}
        {counts && counts.blockers === 0 && <p>{O.noBlockers(counts.finishedCohorts)}</p>}
        {counts && counts.blockers > 0 && <ul className="tdl-counts">
          {counts.openCohorts > 0 && <li><strong>{counts.openCohorts}</strong> {O.openCohorts(counts.openCohorts, counts.openCohortLearners)}</li>}
          {counts.pendingProposals > 0 && <li><strong>{counts.pendingProposals}</strong> {O.proposals}</li>}
          {counts.legacyTotal > 0 && <li><strong>{counts.legacyTotal}</strong> {O.legacy(LEGACY_KINDS)}</li>}
        </ul>}
        {counts && counts.cancelledLearners > 0 && <p className="lco-warn">{O.cancelled(counts.cancelledLearners)}</p>}
        {counts && counts.blockers > 0 && <p className="eao-muted">{O.blockersNote}</p>}
        <div className="eao-actions">
          {counts && (counts.openCohorts > 0 || counts.pendingProposals > 0) && <button type="button" onClick={onOpenLive}>{O.openLive}</button>}
          <button type="button" disabled={busy} onClick={() => setReload(v => v + 1)}>{O.reloadCounts}</button>
        </div>
      </li>

      <li className="tdl-step">
        <h4><span className="tdl-step-n" aria-hidden="true">2</span>{content ? CONTENT_COPY.header(content.courses, content.lessons + content.readingUnits, content.visible)
          : !counts ? O.step2None
          : counts.items === 0 ? O.step2None
          : counts.visibleItems === 0 ? O.step2AllHidden(counts.items) : O.step2(counts.items, counts.visibleItems)}</h4>
        <Suspense fallback={<p className="tdl-skeleton" role="status">{CONTENT_COPY.loading}</p>}>
          <TeacherDeletionContent invoke={invoke} requestId={req.id} teacherName={nameOf(req)} leavingName={req.teacherName} readOnly={executing} onSummary={setContent} />
        </Suspense>
      </li>

      <li className="tdl-step">
        <h4><span className="tdl-step-n" aria-hidden="true">3</span>{O.step3}</h4>
        {executing ? <p className="eao-muted">{O.statusExecuting}</p> : <>
          <label className="eao-field" htmlFor="tdl-typed">{O.typeCode}
            <input id="tdl-typed" type="text" autoComplete="off" autoCapitalize="characters" spellCheck={false} value={typed} onChange={e => setTyped(e.target.value)} />
          </label>
          {needsNotified && counts && <label className="tdl-check"><input type="checkbox" checked={notified} onChange={e => setNotified(e.target.checked)} />
            <span>{O.notified(counts.cancelledLearners)}</span></label>}
          <div className="eao-actions">
            <button type="button" className="ai-danger" aria-disabled={why !== "" || busy} aria-describedby={why ? "tdl-why" : undefined}
              onClick={() => { if (!why && !busy) setConfirm("approve"); }}>{O.approve}</button>
            <button type="button" className="ai-btn-danger" disabled={busy} onClick={() => setConfirm("refuse")}>{O.refuseOpen}</button>
          </div>
          {why && <p id="tdl-why" className="tdl-why">{why}</p>}
          {remaining > 0 && <p className="eao-muted tdc-remaining">{CONTENT_COPY.remaining(remaining)}</p>}
        </>}
      </li>

      <li className="tdl-step">
        <h4><span className="tdl-step-n" aria-hidden="true">4</span>{O.step4}</h4>
        <p className="eao-muted">{O.step4Note}</p>
        {executing && <div className="eao-actions">
          <button type="button" className="ai-danger" disabled={busy} onClick={() => setConfirm("execute")}>{O.retryDelete}</button>
          <button type="button" className="ai-btn-danger" disabled={busy} onClick={() => setConfirm("refuse")}>{O.refuseOpen}</button>
        </div>}
      </li>
    </ol>}

    {check && confirm === "approve" && <AiDialog titleId="tdl-approve-title" title={O.approveConfirmTitle} onCancel={close} lock={busy}>
      <div className="eao-dlg tdl-dlg"><p>{O.approveConfirm(nameOf(req))}</p>
        <div className="ai-dialog-actions"><button type="button" data-safe disabled={busy} onClick={close}>{O.cancel}</button>
          <button type="button" className="ai-danger" disabled={busy} onClick={() => { void approve(check); }}>{O.approve}</button></div></div>
    </AiDialog>}
    {check && confirm === "execute" && <AiDialog titleId="tdl-execute-title" title={O.executeConfirmTitle} onCancel={close} lock={busy}>
      <div className="eao-dlg tdl-dlg"><p>{O.executeConfirm(nameOf(req))}</p>
        <div className="ai-dialog-actions"><button type="button" data-safe disabled={busy} onClick={close}>{O.cancel}</button>
          <button type="button" className="ai-danger" disabled={busy} onClick={() => { void retryExecute(check); }}>{O.retryDelete}</button></div></div>
    </AiDialog>}
    {check && confirm === "refuse" && <AiDialog titleId="tdl-refuse-title" title={O.refuseTitle(req.code)} onCancel={close} lock={busy} wide>
      <div className="eao-dlg tdl-dlg">
        <fieldset className="lco-radios"><legend>{O.refuseReason}</legend>
          {REFUSE_REASONS.map(r => <label key={r.code} className="tdl-radio"><input type="radio" name="tdl-reason" value={r.code} checked={reason === r.code} onChange={() => setReason(r.code)} />{r.label}</label>)}
        </fieldset>
        <label className="eao-field" htmlFor="tdl-note">{O.refuseNote}
          <textarea id="tdl-note" maxLength={300} placeholder={O.refuseNoteHint} value={note} aria-invalid={!noteOk} aria-describedby="tdl-note-count" onChange={e => setNote(e.target.value)} />
        </label>
        <p id="tdl-note-count" className="eao-muted">{note.length}/300</p>
        {!noteOk && <p className="eao-field-error" role="alert">{O.refuseNoteBad}</p>}
        <p className="eao-note is-info">{O.refusePreview(TEACHER_COPY.refused(reasonLabel))}</p>
        <div className="ai-dialog-actions"><button type="button" data-safe disabled={busy} onClick={close}>{O.cancel}</button>
          <button type="button" className="ai-danger" aria-disabled={!noteOk || busy} onClick={() => { if (noteOk && !busy) void refuse(check); }}>{O.refuse}</button></div>
      </div>
    </AiDialog>}
  </div>;
}
