import { useEffect, useState } from "react";
import { listWithdrawalCases, readTeacherNames, readWithdrawalSummary, type TeacherName } from "./ownerWithdrawalApi";
import { caseCounts, dayText, mergeCases, OWX, rosterCell, sortCases, type WithdrawalCase, type WithdrawalSummary } from "./ownerWithdrawalModel";
import "./teacher-agreement.css";
import "./owner-withdrawal.css";

// TM8 (Owner approved 21/12/2026): the small signs that a teacher withdrew part A and lessons wait for the Owner. Every read here is
// silent: an older server, a fake control plane or a network failure shows nothing (no alert, no code screen), so these never collide
// with the panels' own messages. The queue itself (OwnerWithdrawalQueue) loads only when the Owner opens it.

/** The two counts behind the tab count, the strip and the home line. null until read, and after any failure. */
export function useWithdrawalSummary(userId: string | null, enabled: boolean, refresh: number): WithdrawalSummary | null {
  const [summary, setSummary] = useState<WithdrawalSummary | null>(null);
  useEffect(() => {
    if (!userId || !enabled) { setSummary(null); return; }
    let active = true;
    void readWithdrawalSummary(userId).then(value => { if (active) setSummary(value); }, () => { if (active) setSummary(null); });
    return () => { active = false; };
  }, [userId, enabled, refresh]);
  return summary;
}

/** Both filters of the queue, joined, for the roster column. null after any failure (then the column shows nothing). */
export function useWithdrawalCases(userId: string, refresh: number): WithdrawalCase[] | null {
  const [cases, setCases] = useState<WithdrawalCase[] | null>(null);
  useEffect(() => {
    let active = true;
    void Promise.all([listWithdrawalCases(userId, "pending", false), listWithdrawalCases(userId, "handled", false)]).then(([pending, handled]) => {
      if (!active) return;
      setCases(pending.ok && handled.ok ? mergeCases(pending.value.cases, handled.value.cases) : null);
    }, () => { if (active) setCases(null); });
    return () => { active = false; };
  }, [userId, refresh]);
  return cases;
}

const hasWork = (summary: WithdrawalSummary | null): summary is WithdrawalSummary => !!summary && summary.pending_cases > 0;

/** Board TM8 frame 1 (8.1-8.3): the strip at the top of "Giảng viên". */
export function WithdrawalStrip({ summary, onOpen }: { summary: WithdrawalSummary | null; onOpen: () => void }) {
  if (!hasWork(summary)) return null;
  return <section className="owx-strip" aria-label={OWX.stripRegion}>
    <div><b>{OWX.strip(summary.pending_cases, summary.pending_items)}</b><span>{OWX.stillShown}</span></div>
    <button type="button" className="tma-btn is-pri owx-wide" onClick={onOpen}>{OWX.openQueue}</button>
  </section>;
}

/** Board TM8 frame 3: the Owner's to-do line (the workspace has no separate home page; it sits above the tabs). */
export function WithdrawalHomeLine({ summary, onOpen }: { summary: WithdrawalSummary | null; onOpen: () => void }) {
  if (!hasWork(summary)) return null;
  return <section className="owx-note owx-home" aria-label={OWX.homeRegion}>
    <div><b>{OWX.homeTitle}</b><span>{OWX.homeLine(summary.pending_cases, summary.pending_items)}</span></div>
    <button type="button" className="tma-btn is-sm owx-wide" onClick={onOpen}>{OWX.homeOpen}</button>
  </section>;
}

/** Board TM8 frame 3: the bell lines, one per waiting case (oldest first, at most three). Reads only when there is work. */
export function WithdrawalBell({ userId, summary, refresh, onOpen }: { userId: string; summary: WithdrawalSummary | null; refresh: number; onOpen: () => void }) {
  const [cases, setCases] = useState<WithdrawalCase[]>([]);
  const [names, setNames] = useState<Map<string, TeacherName>>(new Map());
  const work = hasWork(summary);
  useEffect(() => {
    if (!work) { setCases([]); return; }
    let active = true;
    void Promise.all([listWithdrawalCases(userId, "pending", false), readTeacherNames(userId)]).then(([pending, roster]) => {
      if (!active) return;
      setCases(pending.ok ? sortCases(pending.value.cases).slice(0, 3) : []);
      setNames(roster);
    }, () => { if (active) setCases([]); });
    return () => { active = false; };
  }, [userId, work, refresh]);
  if (!work || cases.length === 0) return null;
  return <section className="owx-note owx-bell" aria-label={OWX.bellRegion}>
    <b>{OWX.bellHeading}</b>
    <ul>{cases.map(c => <li key={c.case_id}>
      <strong>{OWX.bellTitle(names.get(c.teacher_user_id)?.label ?? OWX.unnamed)}</strong>
      <small>{OWX.bellLine(caseCounts(c).waiting, dayText(c.withdrawn_at))}</small>
    </li>)}</ul>
    <button type="button" className="tma-btn is-sm owx-wide" onClick={onOpen}>{OWX.openQueue}</button>
  </section>;
}

/** Board TM8 frame 1, column "Việc xem bài" as one line of a teacher's row (like "Thỏa thuận hình ảnh:" above it). */
export function WithdrawalRosterLine({ cases, teacherId, withdrewA, onOpen }: {
  cases: WithdrawalCase[] | null; teacherId: string; withdrewA: boolean; onOpen?: (caseId: string) => void;
}) {
  if (!cases) return null;
  const cell = rosterCell(cases, teacherId, withdrewA);
  return <span className="owx-roster">{OWX.column}: {cell.kind === "pending" ? <>
    <b className="owx-badge is-q">{OWX.cellPending(cell.waiting)}</b>
    {onOpen && <button type="button" className="tma-btn is-sm" onClick={() => onOpen(cell.caseId)}>{OWX.view}</button>}
  </> : cell.kind === "handled" ? <>
    <b className="owx-badge is-dn">{OWX.cellHandled(cell.removed, cell.kept)}</b>
    {onOpen && <button type="button" className="tma-btn is-sm" onClick={() => onOpen(cell.caseId)}>{OWX.viewAgain}</button>}
  </> : cell.kind === "nothing_shown" ? <span>{OWX.cellNothing}</span>
    : <span aria-label={OWX.cellNoneLabel} role="img">{OWX.cellNone}</span>}</span>;
}
