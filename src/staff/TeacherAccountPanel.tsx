import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getAccountBoundSupabaseClient } from "../backend/supabase";
import { supabaseLiveInvoke } from "../backend/liveClassesClient";
import {
  confirmWordMatches, hideOwnContent, itemBatches, ownTeacherItemIds, readTeacherDeletion, stopCohortIntake, submitTeacherDeletion,
  withdrawTeacherDeletion, type DeletionFailure, type DeletionInvoke, type OwnCohort, type TeacherDeletionView,
} from "../backend/teacherDeletionClient";
import { AiDialog } from "./AiDialog";
import { useControlPlane } from "./useControlPlane";
import { vnDay } from "./earlyAccessOwner";
import { refuseLabel, spellCode, TEACHER_COPY as T } from "./teacherDeletionStaff";
import "./owner.css";
import "./owner-ai.css";
import "./owner-early-access.css";
import "./owner-deletion.css";

// LC3 teacher page "Tài khoản" (board LC3b-Giang-vien-xoa-tai-khoan, screens 1-5, approved 11/12/2026). Lazy: nothing is read until
// the teacher opens it; then one read (teacher_deletion_read on teacher-collaboration) and one call per button. The teacher sees the
// request code, status, dates, the refuse reason in plain words, blocker counts and their own classes; never an internal error code,
// the Owner's note, the running step, an account id, an email or a learner's name. No automatic retry, no countdown, no animation.

type View = { kind: "loading" } | { kind: "error" } | { kind: "off" } | { kind: "ready"; read: TeacherDeletionView };
type Notice = { tone: "ok" | "conflict" | "error"; text: string } | null;
const COHORT_STATUS: Record<OwnCohort["status"], string> = { open: "Đang chờ", active: "Đang diễn ra", finished: "Đã kết thúc", cancelled: "Đã hủy" };
const COHORT_KIND: Record<OwnCohort["kind"], string> = { group: "Lớp nhóm", pt_1_1: "PT 1 kèm 1" };

/** The teacher's calls go to teacher-collaboration with this account's own token; a session that no longer belongs to this account
 * (signed out, or the account was deleted) reads as 401. */
function useDeletionInvoke(userId: string): DeletionInvoke {
  return useMemo<DeletionInvoke>(() => async body => {
    let client;
    try { client = await getAccountBoundSupabaseClient(userId); } catch (error) {
      return { status: error instanceof Error && error.message === "account_changed" ? 401 : 0, body: null };
    }
    return supabaseLiveInvoke(client)(body);
  }, [userId]);
}

function Flag() {
  return <span className="tdl-flag" role="img" aria-label="điểm pháp lý chờ luật sư xem" title="Điểm pháp lý chờ luật sư xem">⚑</span>;
}
function Code({ code }: { code: string }) {
  return <strong className="tdl-code" aria-label={spellCode(code)}>{code}</strong>;
}

export default function TeacherAccountPanel({ userId, wasPending, onSignOut, onOpenLive, onDeleted, onPending }: {
  userId: string;
  /** The last read in this session (also before the page was reopened) said the account is being deleted. */
  wasPending: boolean;
  onSignOut: () => void;
  onOpenLive: () => void;
  /** The account is gone (a read failed with 401/403 after the last read said "being deleted"): the shell shows board state E. */
  onDeleted: () => void;
  /** Whether the last read said the request was approved and the account is being deleted. */
  onPending: (pending: boolean) => void;
}) {
  const invoke = useDeletionInvoke(userId);
  const { invoke: controlPlane } = useControlPlane(userId);
  const [view, setView] = useState<View>({ kind: "loading" });
  const [reload, setReload] = useState(0);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [word, setWord] = useState("");
  const executing = useRef(wasPending);
  const deleted = useRef(onDeleted); deleted.current = onDeleted;
  const pending = useRef(onPending); pending.current = onPending;

  useEffect(() => {
    let active = true;
    setView(v => (v.kind === "ready" ? v : { kind: "loading" }));
    void (async () => {
      const res = await readTeacherDeletion(invoke);
      if (!active) return;
      if (res.ok) {
        const req = res.value.request;
        executing.current = req !== null && req.status === "executing";
        pending.current(executing.current);
        if (req && req.status === "done") { deleted.current(); return; }
        setView({ kind: "ready", read: res.value });
        return;
      }
      if ((res.reason === "signed_out" || res.reason === "forbidden") && executing.current) { deleted.current(); return; }
      // Board J: switch off (404) and server unavailable (503) both point to the public deletion page.
      setView(res.reason === "off" || res.reason === "unavailable" ? { kind: "off" } : { kind: "error" });
    })();
    return () => { active = false; };
  }, [invoke, reload]);

  const again = () => setReload(v => v + 1);
  /** A failed action: quota (H) keeps the view; busy or stale (I) reloads once; an executing request that vanished means done (E). */
  const failed = (reason: DeletionFailure) => {
    if ((reason === "signed_out" || reason === "forbidden") && executing.current) { deleted.current(); return; }
    if (reason === "limit") { setNotice({ tone: "error", text: T.limit }); return; }
    if (reason === "off" || reason === "unavailable") { setView({ kind: "off" }); return; }
    if (reason === "busy" || reason === "stale" || reason === "no_open_request" || reason === "not_found") { setNotice({ tone: "conflict", text: T.busy }); again(); return; }
    setNotice({ tone: "error", text: T.actionFailed });
  };
  const act = async (work: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    try { await work(); } finally { setBusy(false); }
  };

  const submit = () => act(async () => {
    const res = await submitTeacherDeletion(invoke);
    setConfirmOpen(false);
    setWord("");
    if (!res.ok) { failed(res.reason); return; }
    again();
  });
  const withdraw = (id: string, revision: number) => act(async () => {
    const res = await withdrawTeacherDeletion(invoke, { id, revision });
    if (!res.ok) { failed(res.reason); return; }
    setNotice({ tone: "ok", text: T.withdrawn });
    again();
  });
  const stopIntake = (cohortId: string) => act(async () => {
    const res = await stopCohortIntake(invoke, cohortId);
    if (!res.ok) { failed(res.reason); return; }
    setNotice({ tone: "ok", text: T.stopped });
    again();
  });
  // The ids come from the teacher's own content list (owner-control-plane list_content, read at click time); the server only hides
  // the caller's own items and only while a request is open. Up to 100 ids per call.
  const hide = () => act(async () => {
    const list = await controlPlane({ action: "list_content" });
    if (list.code === "stale") return;
    const ids = list.code ? null : ownTeacherItemIds(list.data);
    if (!ids) { setNotice({ tone: "error", text: T.noItems }); return; }
    let hidden = 0;
    for (const batch of itemBatches(ids)) {
      const res = await hideOwnContent(invoke, batch);
      if (!res.ok) { failed(res.reason); return; }
      hidden += res.value.hidden;
    }
    setNotice({ tone: "ok", text: T.hidden(hidden) });
    again();
  });
  const closeConfirm = useCallback(() => { if (!busy) { setConfirmOpen(false); setWord(""); } }, [busy]);

  const ready = view.kind === "ready" ? view.read : null;
  const req = ready ? ready.request : null;
  const wordOk = confirmWordMatches(word);

  return <section className="owner-panel eao tdl" aria-label={T.sectionAccount}>
    <div className="owner-panel-heading"><div><span className="owner-kicker">TÀI KHOẢN</span><h2>{T.sectionAccount}</h2></div></div>

    <div className="tdl-rows">
      <div className="tdl-row"><span>{T.signInLine}</span></div>
      <div className="tdl-row"><span>{T.signOutLine}</span><button type="button" onClick={onSignOut}>{T.signOut}</button></div>
    </div>

    <section className="tdl-box" aria-labelledby="tdl-title">
      <h3 id="tdl-title">{T.title}</h3>
      <div role="status" aria-live="polite">
        {notice && notice.tone !== "error" && <p className={notice.tone === "ok" ? "eao-note is-ok" : "eao-note is-conflict"}>{notice.text}</p>}
      </div>
      {notice && notice.tone === "error" && <p className="owner-error" role="alert">{notice.text}</p>}

      {view.kind === "loading" && <p className="tdl-skeleton" role="status">{T.loading}</p>}
      {view.kind === "error" && <div className="owner-error eao-retry" role="alert"><span>{T.loadFailed}</span><button type="button" onClick={again}>{T.retry}</button></div>}
      {view.kind === "off" && <div className="eao-note is-off" role="status"><p>{T.off}</p><p><a className="tdl-link" href="/delete-account.html">{T.offLink}</a> <Flag /></p></div>}

      {ready && (req === null || req.status === "withdrawn" || req.status === "refused") && <>
        {req && req.status === "withdrawn" && <p className="eao-note is-off">{T.withdrawn}</p>}
        {req && req.status === "refused" && <p className="eao-note is-conflict">{T.refused(refuseLabel(req.refuseReason))}</p>}
        <p>{T.description} <Flag /></p>
        <div className="tdl-lists">
          <div><h4>{T.whenApproved} <Flag /></h4><ul>{T.deletedList.map(x => <li key={x}>{x}</li>)}</ul><p className="eao-muted">{T.noUndo}</p></div>
          <div><h4>{T.kept}</h4><ul><li>{T.keptCodes} <Flag /></li><li>{T.keptContent} <Flag /></li></ul></div>
          <div><h4>{T.mustFinish}</h4><ul><li>{T.mustFinishCohorts}</li><li>{T.mustFinishProposals}</li></ul><p className="eao-muted">{T.mustFinishNote}</p></div>
        </div>
        <div className="eao-actions"><button type="button" className="ai-btn-danger" disabled={busy} onClick={() => { setNotice(null); setConfirmOpen(true); }}>{req && req.status === "refused" ? T.resubmit : T.submit}</button></div>
        <p className="eao-muted">{T.submitNext}</p>
      </>}

      {ready && req && req.status === "submitted" && <>
        <p>{T.sentBefore}<Code code={req.code} />{T.sentAfter}</p>
        <div className="eao-actions"><span className="eao-pill is-soon">{T.waiting(vnDay(req.submittedAt))}</span>
          <button type="button" disabled={busy} onClick={() => { void withdraw(req.id, req.revision); }}>{T.withdraw}</button></div>
        {ready.blockers.total > 0 && <Blockers read={ready} busy={busy} onStop={id => { void stopIntake(id); }} onOpenLive={onOpenLive} />}
        <div className="tdl-content"><h4>{T.yourContent}</h4>
          <p>{ready.visibleItems > 0 ? T.visible(ready.visibleItems) : T.noneVisible}</p>
          {ready.visibleItems > 0 && <><p className="eao-muted">{T.oneWay}</p>
            <div className="eao-actions"><button type="button" disabled={busy} onClick={() => { void hide(); }}>{T.hide}</button></div></>}
        </div>
      </>}

      {ready && req && req.status === "executing" && <>
        <p>{T.approvedBefore}<Code code={req.code} />{T.approvedAfter}</p>
        <div className="eao-actions">{req.decidedAt && <span className="eao-pill is-info">{T.approvedChip(vnDay(req.decidedAt))}</span>}
          <button type="button" disabled={busy} onClick={() => { void withdraw(req.id, req.revision); }}>{T.withdraw}</button></div>
      </>}
    </section>

    {confirmOpen && <AiDialog titleId="tdl-confirm-title" title={T.title} onCancel={closeConfirm} lock={busy}>
      <div className="eao-dlg tdl">
        <p>{T.confirm}</p>
        <label className="eao-field" htmlFor="tdl-word">{T.field}
          <input id="tdl-word" type="text" autoComplete="off" autoCapitalize="characters" spellCheck={false} value={word} onChange={e => setWord(e.target.value)} />
        </label>
        <div className="ai-dialog-actions">
          <button type="button" data-safe disabled={busy} onClick={closeConfirm}>{T.cancel}</button>
          <button type="button" className="ai-danger" aria-disabled={!wordOk || busy} onClick={() => { if (wordOk && !busy) void submit(); }}>{T.send}</button>
        </div>
      </div>
    </AiDialog>}
  </section>;
}

function Blockers({ read, busy, onStop, onOpenLive }: { read: TeacherDeletionView; busy: boolean; onStop: (id: string) => void; onOpenLive: () => void }) {
  const live = read.cohorts.filter(c => c.status === "open" || c.status === "active");
  return <div className="tdl-blockers" role="group" aria-label={T.blockersLeft(read.blockers.total)}>
    <h4>{T.blockersLeft(read.blockers.total)}</h4>
    {read.blockers.openCohorts > 0 && <>
      <p><strong>{T.cohortsCount(read.blockers.openCohorts)}</strong> · {T.openCohorts}</p>
      {live.length > 0 && <table className="eao-table tdl-table">
        <thead><tr><th scope="col">{T.colClass}</th><th scope="col">{T.colStatus}</th><th scope="col">{T.colLearners}</th><th scope="col">{T.colIntake}</th></tr></thead>
        <tbody>{live.map(c => <tr key={c.id}>
          <th scope="row" data-label={T.colClass}>{c.title}<span className="tdl-small">{COHORT_KIND[c.kind]}</span></th>
          <td data-label={T.colStatus}>{COHORT_STATUS[c.status]}</td>
          <td data-label={T.colLearners}>{c.learners}</td>
          <td data-label={T.colIntake}>{c.intakeOpen
            ? <><button type="button" disabled={busy} onClick={() => onStop(c.id)}>{T.stopIntake}</button><span className="tdl-small">{T.oneWay}</span></>
            : <span>{T.intakeStopped}</span>}</td>
        </tr>)}</tbody>
      </table>}
    </>}
    {read.blockers.pendingProposals > 0 && <>
      <p><strong>{T.proposalsCount(read.blockers.pendingProposals)}</strong> · {T.pendingProposals}</p>
      <div className="eao-actions"><button type="button" onClick={onOpenLive}>{T.openProposals}</button></div>
    </>}
    {read.blockers.other > 0 && <p className="eao-muted">{T.otherBlockers}</p>}
  </div>;
}
