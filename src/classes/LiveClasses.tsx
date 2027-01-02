// LC0 learner live classes inside "Lớp của tôi" (web only): class cards (board stop 6), the schedule of one class (stops 7 and 8),
// an expired right (stop 9, as far as the server sends data) and the join button. The button asks the server for the meeting link
// only on a tap, only inside the window (Owner decision (d) 3/12), and the link is handed to the browser through a plain link that
// opens a new tab; it is never shown as text or stored. No animation; every status is text.
import { useEffect, useState } from "react";
import { useDemo } from "../app/state";
import { msg, type MessageKey } from "../i18n";
import type { JoinResult, LiveEntitlement, LiveSession, LiveWindow } from "../backend/liveClassesClient";
import { clockVN, dayMonthVN, joinPhase, nextSession, opensAtIso, sessionCounts, sessionTimeInline, sessionTimeVN } from "./liveView";
import { readMeetingLink } from "./liveApi";
import { CLASS_TWO_STEP_TEXT } from "./ClassTwoStepNotice";

type Text = (key: MessageKey, values?: Record<string, string | number>) => string;
export function useLiveText(): Text {
  const { state } = useDemo();
  return (key, values = {}) => msg(state.locale, key).replace(/\{(\w+)\}/g, (whole, name: string) =>
    Object.prototype.hasOwnProperty.call(values, name) ? String(values[name]) : whole);
}

/** Current time, refreshed every 30 seconds while mounted, so the join button opens and closes on its own. */
export function useNow(intervalMs = 30_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(timer);
  }, [intervalMs]);
  return now;
}

function statusOf(entitlement: LiveEntitlement): { key: MessageKey; tone: "active" | "quiet" } {
  if (entitlement.state === "expired") return { key: "lc.status.expired", tone: "quiet" };
  if (entitlement.state === "scheduled") return { key: "lc.status.scheduled", tone: "quiet" };
  if (entitlement.cohort?.status === "finished") return { key: "lc.status.finished", tone: "quiet" };
  if (entitlement.cohort?.status === "cancelled") return { key: "lc.status.cancelled", tone: "quiet" };
  return { key: "lc.status.active", tone: "active" };
}

function progressLine(entitlement: LiveEntitlement, t: Text): string {
  const cohort = entitlement.cohort;
  if (!cohort) return "";
  const pt = cohort.kind === "pt_1_1";
  const parts: string[] = [];
  const counts = sessionCounts(cohort.sessions);
  if (counts.total > 0) parts.push(t(pt ? "lc.progress.pt" : "lc.progress.group", counts));
  if (entitlement.state === "scheduled") parts.push(t("lc.from", { date: dayMonthVN(entitlement.validFrom) }));
  else if (entitlement.validUntil) parts.push(t(pt ? "lc.until.pt" : "lc.until.group", { date: dayMonthVN(entitlement.validUntil) }));
  return parts.join(" · ");
}

export function LiveClassCard({ entitlement, window, now, onOpen }: { entitlement: LiveEntitlement; window: LiveWindow; now: number; onOpen: () => void }) {
  const t = useLiveText();
  const status = statusOf(entitlement);
  const cohort = entitlement.cohort;
  if (!cohort) {
    // Expired right: the server sends no cohort or schedule for it, so there is nothing to open.
    return <article className="mcy-lc-card" data-state="expired">
      <span className="mcy-lc-top"><span className="mcy-lc-kind" data-kind="off">{t("lc.section.live")}</span><span className="mcy-lc-status" data-tone="quiet">{t(status.key)}</span></span>
      <strong>{t("lc.expired.title")}</strong>
      {entitlement.validUntil && <small>{t("lc.expired.line", { date: dayMonthVN(entitlement.validUntil) })}</small>}
    </article>;
  }
  const next = entitlement.state === "active" ? nextSession(cohort.sessions, window, now) : null;
  const progress = progressLine(entitlement, t);
  return <button type="button" className="mcy-lc-card" data-state={entitlement.state} onClick={onOpen}>
    <span className="mcy-lc-top"><span className="mcy-lc-kind" data-kind={cohort.kind}>{t(cohort.kind === "pt_1_1" ? "lc.kind.pt" : "lc.kind.group")}</span><span className="mcy-lc-status" data-tone={status.tone}>{t(status.key)}</span></span>
    <strong>{cohort.title}</strong>
    {next && <span className="mcy-lc-next">{t("lc.next", { time: sessionTimeInline(next.startsAt) })}</span>}
    {progress && <small>{progress}</small>}
  </button>;
}

const sessionLabel = (session: LiveSession, pt: boolean): MessageKey =>
  session.status === "held" ? "lc.session.held"
    : session.status === "cancelled" ? "lc.session.cancelled"
      : session.status === "rescheduled" ? "lc.session.rescheduled"
        : pt ? "lc.session.booked" : "lc.session.scheduled";

function JoinBlock({ userId, session, window, now, version }: { userId: string; session: LiveSession; window: LiveWindow; now: number; version: number }) {
  const t = useLiveText();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<JoinResult | null>(null);
  // A fresh read of the schedule (`version`) drops a link asked for earlier: the teacher may have replaced it.
  useEffect(() => { setResult(null); setBusy(false); }, [session.id, version]);
  const phase = joinPhase(session, window, now);
  useEffect(() => { if (phase !== "open") setResult(null); }, [phase]);
  const noteId = `mcy-lc-join-note-${session.id}`;
  const windowNote = <p className="mcy-lc-note" id={noteId}>{t("lc.join.window", { before: window.openBeforeMinutes, after: window.closeAfterMinutes })}</p>;

  if (phase === "before") {
    return <div className="mcy-lc-join">
      <button type="button" className="mcy-action secondary" disabled aria-describedby={noteId}>{t("lc.join.opensAt", { time: clockVN(opensAtIso(session, window)) })}</button>
      {windowNote}
    </div>;
  }
  if (!session.hasLink) {
    return <div className="mcy-lc-join">
      <button type="button" className="mcy-action secondary" disabled aria-describedby={noteId}>{t("lc.join")}</button>
      <p className="mcy-lc-note" id={noteId} role="status">{t("lc.join.missing")}</p>
    </div>;
  }
  if (result?.kind === "open") {
    return <div className="mcy-lc-join">
      <a className="mcy-action" href={result.link.meetingUrl} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">{t("lc.join.open")}</a>
      <p className="mcy-lc-note" role="status">{t("lc.join.openNote")}</p>
    </div>;
  }
  const ask = () => {
    if (busy) return;
    setBusy(true);
    const sessionId = session.id;
    void readMeetingLink(userId, sessionId).then(answer => { setResult(answer); setBusy(false); });
  };
  const message: string | null = !result || result.kind === "two_step" ? null
    : result.kind === "not_open" ? t("lc.join.notOpen", { time: clockVN(result.opensAt ?? opensAtIso(session, window)) })
      : result.kind === "ended" ? t("lc.join.ended")
        : result.kind === "missing" ? t("lc.join.missing")
          : result.kind === "not_allowed" ? t("lc.denied")
            : result.kind === "off" ? t("lc.join.off")
              : result.kind === "rate_limited" ? t("lc.join.rateLimited")
                : result.kind === "signed_out" ? t("lc.join.signedOut")
                  : t("lc.join.network");
  return <div className="mcy-lc-join">
    <button type="button" className="mcy-action" disabled={busy} aria-busy={busy || undefined} onClick={ask}>{busy ? t("lc.join.loading") : t("lc.join")}</button>
    {result?.kind === "two_step" ? <div className="mcy-mc-mfa" role="alert" data-testid="lc-two-step"><p>{CLASS_TWO_STEP_TEXT}</p><a className="mcy-action" href="/?workspace=owner">Mở trang xác minh</a></div>
      : message ? <p className="mcy-lc-note" data-tone="alert" role="alert">{message}</p> : windowNote}
  </div>;
}

export function LiveClassDetail({ userId, entitlement, window, version = 0, onBack }: { userId: string; entitlement: LiveEntitlement; window: LiveWindow; version?: number; onBack: () => void }) {
  const t = useLiveText();
  const now = useNow();
  const cohort = entitlement.cohort;
  if (!cohort) return null;
  const pt = cohort.kind === "pt_1_1";
  const joinable = entitlement.state === "active" && (cohort.status === "open" || cohort.status === "active");
  const next = joinable ? nextSession(cohort.sessions, window, now) : null;
  // LC3 Q7 (Owner 11/12): a class whose teacher account was deleted keeps showing a neutral byline, never an empty slot.
  const meta = [cohort.teacherName ?? t("lc.teacher.mcy"),
    entitlement.state === "scheduled" ? t("lc.from", { date: dayMonthVN(entitlement.validFrom) })
      : entitlement.validUntil ? t(pt ? "lc.until.pt" : "lc.until.group", { date: dayMonthVN(entitlement.validUntil) }) : "",
    t("lc.vnTime")].filter(Boolean).join(" · ");
  const counts = sessionCounts(cohort.sessions);
  const status = statusOf(entitlement);
  return <>
    <button type="button" className="mcy-mc-back" onClick={onBack}>{t("lc.back")}</button>
    <div className="mcy-eyebrow">{t(pt ? "lc.kind.pt" : "lc.kind.group")}</div>
    <h1>{cohort.title}</h1>
    <p className="mcy-lc-meta">{meta}</p>
    {status.tone === "quiet" && <p className="mcy-lc-note" role="status">{t(status.key)}</p>}
    {pt && counts.total > 0 && <div className="mcy-lc-box">
      <span>{progressLine(entitlement, t)}</span>
      <span className="mcy-lc-meter" aria-hidden="true">{cohort.sessions.filter(session => session.status !== "cancelled").map(session => <i key={session.id} data-used={session.status === "held" ? "true" : "false"} />)}</span>
    </div>}
    {next && <JoinBlock userId={userId} session={next} window={window} now={now} version={version} />}
    {entitlement.state === "scheduled" && <p className="mcy-lc-note">{t("lc.join.notStarted")}</p>}
    {cohort.sessions.length === 0
      ? <p className="mcy-inline-note" role="status">{t("lc.schedule.empty")}</p>
      : <ol className="mcy-lc-sessions" aria-label={t("lc.sessions.aria")}>
        {cohort.sessions.map(session => <li key={session.id} data-status={session.status}>
          <em>{t("lc.session", { n: session.seq })}</em>
          <span><span className="mcy-lc-when">{sessionTimeVN(session.startsAt)}</span><span className="mcy-lc-status" data-session={session.status}>{t(sessionLabel(session, pt))}</span></span>
        </li>)}
      </ol>}
  </>;
}
