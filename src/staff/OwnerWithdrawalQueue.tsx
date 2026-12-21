import { useCallback, useEffect, useRef, useState } from "react";
import { listWithdrawalCases, readTeacherNames, type TeacherName } from "./ownerWithdrawalApi";
import {
  caseCounts, dayText, daysWaiting, mergeCases, OWX, QUEUE_PAGE_SIZE, queueCardLine, sortCases, type WithdrawalCase,
} from "./ownerWithdrawalModel";
import OwnerWithdrawalReview from "./OwnerWithdrawalReview";
import "./teacher-agreement.css";
import "./owner-withdrawal.css";

// TM8 frame 2 (Owner approved 21/12/2026): "Xem bài sau khi giảng viên rút phần A", the queue of teachers whose lessons wait for the
// Owner, and (TM9) the per-lesson review of one teacher. Loaded only when opened. "Tất cả" is both reads joined. Nothing here acts by
// itself (Q3): a lesson not decided stays shown to learners, and the page only says how many days it has waited.

type Filter = "pending" | "handled" | "all";
type Data = { kind: "loading" } | { kind: "error" } | { kind: "ready"; cases: WithdrawalCase[]; names: Map<string, TeacherName> };

export default function OwnerWithdrawalPage({ userId, initialCaseId, onExit, onChanged }: {
  userId: string; initialCaseId: string | null; onExit: () => void; onChanged: () => void;
}) {
  const [data, setData] = useState<Data>({ kind: "loading" });
  const [load, setLoad] = useState(0);
  const [filter, setFilter] = useState<Filter>("pending");
  const [shown, setShown] = useState(QUEUE_PAGE_SIZE);
  const [open, setOpen] = useState<string | null>(initialCaseId);
  const lastOpened = useRef<string | null>(null);
  const title = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    let active = true;
    setData(d => (d.kind === "ready" ? d : { kind: "loading" }));
    void Promise.all([listWithdrawalCases(userId, "pending"), listWithdrawalCases(userId, "handled"), readTeacherNames(userId)]).then(([pending, handled, names]) => {
      if (!active) return;
      setData(pending.ok && handled.ok ? { kind: "ready", cases: mergeCases(pending.value.cases, handled.value.cases), names } : { kind: "error" });
    }, () => { if (active) setData({ kind: "error" }); });
    return () => { active = false; };
  }, [userId, load]);

  // Coming back from one teacher puts focus on that teacher's "Xem" button; opening the page puts it on the title.
  useEffect(() => {
    if (open !== null) return;
    const id = lastOpened.current;
    const buttons = id ? Array.prototype.slice.call(document.querySelectorAll<HTMLElement>("[data-owx-open]")) as HTMLElement[] : [];
    const back = buttons.filter(b => (b.getAttribute("data-owx-open") === id || b.getAttribute("data-owx-open") === "m-" + id) && b.offsetParent !== null)[0];
    (back ?? title.current)?.focus();
  }, [open, data.kind]);

  const reload = useCallback(() => setLoad(v => v + 1), []);
  const replaceCase = useCallback((next: WithdrawalCase) => {
    setData(d => (d.kind === "ready" ? { ...d, cases: sortCases(d.cases.map(c => (c.case_id === next.case_id ? next : c))) } : d));
    onChanged();
  }, [onChanged]);

  if (open !== null) {
    const found = data.kind === "ready" ? data.cases.filter(c => c.case_id === open)[0] ?? null : null;
    const name = found && data.kind === "ready" ? data.names.get(found.teacher_user_id) : undefined;
    return <OwnerWithdrawalReview userId={userId} loading={data.kind === "loading"} failed={data.kind === "error"} item={found}
      teacherName={name?.label ?? OWX.unnamed} onBack={() => { lastOpened.current = open; setOpen(null); }}
      onReload={reload} onDecided={replaceCase} />;
  }

  const cases = data.kind === "ready" ? data.cases : [];
  const pendingCount = cases.filter(c => c.status === "pending").length;
  const handledCount = cases.length - pendingCount;
  const rows = filter === "all" ? cases : cases.filter(c => c.status === filter);
  const now = Date.now();
  const nameOf = (c: WithdrawalCase) => (data.kind === "ready" ? data.names.get(c.teacher_user_id) : undefined);
  const openCase = (id: string) => { lastOpened.current = id; setOpen(id); };
  const choose = (next: Filter) => { setFilter(next); setShown(QUEUE_PAGE_SIZE); };

  return <section className="owner-panel owx-queue" aria-labelledby="owx-queue-title">
    <div className="owx-head">
      <button type="button" className="tma-btn is-sm" onClick={onExit}>← {OWX.queueKicker}</button>
    </div>
    <h2 id="owx-queue-title" ref={title} tabIndex={-1}>{OWX.queueTitle}</h2>
    <p className="owx-lead">{OWX.queueLead}</p>
    <div className="owx-seg" role="group" aria-label={OWX.filterGroup}>
      <button type="button" aria-pressed={filter === "pending"} onClick={() => choose("pending")}>{OWX.filterPending(pendingCount)}</button>
      <button type="button" aria-pressed={filter === "handled"} onClick={() => choose("handled")}>{OWX.filterHandled(handledCount)}</button>
      <button type="button" aria-pressed={filter === "all"} onClick={() => choose("all")}>{OWX.filterAll(cases.length)}</button>
    </div>
    {data.kind === "loading" && <p role="status" aria-busy="true">{OWX.queueLoading}</p>}
    {data.kind === "error" && <div className="owner-error owx-retry" role="alert"><span>{OWX.queueFailed}</span><button type="button" className="tma-btn is-sm" onClick={reload}>{OWX.retry}</button></div>}
    {data.kind === "ready" && <>
      <table className="owx-table" aria-label={OWX.table}>
        <thead><tr><th scope="col">{OWX.colTeacher}</th><th scope="col">{OWX.colDate}</th><th scope="col">{OWX.colItems}</th><th scope="col">{OWX.colDecided}</th><th scope="col">{OWX.colStatus}</th><th scope="col">{OWX.colOpen}</th></tr></thead>
        <tbody>{rows.slice(0, shown).map(c => {
          const n = caseCounts(c); const who = nameOf(c); const waited = daysWaiting(c.withdrawn_at, now);
          return <tr key={c.case_id}>
            <td><b>{who?.label ?? OWX.unnamed}</b><small>{who && !who.active ? OWX.accountStopped : OWX.accountActive}</small></td>
            <td>{dayText(c.withdrawn_at)}{c.status === "pending" && waited >= 1 && <small>{OWX.waitingDays(waited)}</small>}</td>
            <td>{n.total}</td>
            <td>{OWX.decidedOf(n.decided, n.total)}</td>
            <td><b className={c.status === "pending" ? "owx-badge is-q" : "owx-badge is-dn"}>{c.status === "pending" ? OWX.statusPending : OWX.statusHandled}</b></td>
            <td><button type="button" className="tma-btn is-sm" data-owx-open={c.case_id} aria-label={`${c.status === "pending" ? OWX.view : OWX.viewAgain} ${who?.label ?? OWX.unnamed}`}
              onClick={() => openCase(c.case_id)}>{c.status === "pending" ? OWX.view : OWX.viewAgain}</button></td>
          </tr>;
        })}</tbody>
      </table>
      <ul className="owx-cards" aria-label={OWX.table}>{rows.slice(0, shown).map(c => {
        const who = nameOf(c); const waited = daysWaiting(c.withdrawn_at, now);
        return <li key={c.case_id}>
          <div className="owx-card-head"><b>{who?.label ?? OWX.unnamed}</b>
            <b className={c.status === "pending" ? "owx-badge is-q" : "owx-badge is-dn"}>{c.status === "pending" ? OWX.statusPending : OWX.statusHandled}</b></div>
          <span>{queueCardLine(c, who ? who.active : null)}</span>
          {c.status === "pending" && waited >= 1 && <small>{OWX.waitingDays(waited)}</small>}
          <button type="button" className="tma-btn owx-wide" data-owx-open={`m-${c.case_id}`} aria-label={`${c.status === "pending" ? OWX.view : OWX.viewAgain} ${who?.label ?? OWX.unnamed}`}
            onClick={() => openCase(c.case_id)}>{c.status === "pending" ? OWX.view : OWX.viewAgain}</button>
        </li>;
      })}</ul>
      {rows.length > shown && <button type="button" className="tma-btn is-sm" onClick={() => setShown(v => v + QUEUE_PAGE_SIZE)}>{OWX.more(Math.min(QUEUE_PAGE_SIZE, rows.length - shown))}</button>}
    </>}
    <p className="owx-foot">{OWX.queueFooter}</p>
  </section>;
}
