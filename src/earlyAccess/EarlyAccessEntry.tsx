// Early access attach points kept small and eager: the route wrapper (the screen itself is a lazy chunk), the Cá nhân row and the
// Hôm nay card. Both entries read the one cached status of the app session; nothing is shown on error, offline or for no programme,
// and nothing here ever blocks Hôm nay. Row and card copy is DRAFT (no board yet).
import { lazy, useEffect, useState } from "react";
import { MobileScroll, useFlow } from "../mobile";
import { useDemo } from "../app/state";
import { useRoutes } from "../app/navigation";
import { RouteSuspense } from "../app/RouteSuspense";
import { AccountRow } from "../app/ui/AccountRow";
import { backendConfigured } from "../backend/supabase";
import { msg, type MessageKey } from "../i18n";
import type { EarlyAccessProgramView } from "../backend/earlyAccessClient";
import { AI_CLIENT_ENABLED } from "../app/aiClientGate";
import { admissionNotices, fillText, homeCardProgram, offeredStatus, visiblePrograms } from "./programView";
import { markAdmissionsSeen, readSeenAdmissions, useEarlyAccessStatus } from "./earlyAccessApi";
import "./early-access.css";

const EarlyAccessScreen = lazy(() => import("./EarlyAccessScreen"));

export function EarlyAccessRoute() {
  const { state } = useDemo();
  const userId = state.signedIn ? state.userId : null;
  return <RouteSuspense fallback={<MobileScroll className="mcy-scroll"><main className="mcy-page"><div className="mcy-inline-note" role="status" aria-busy="true">{msg(state.locale, "ea.loading")}</div></main></MobileScroll>}>
    <EarlyAccessScreen key={userId ?? "guest"} userId={userId} />
  </RouteSuspense>;
}

function useText() {
  const { state } = useDemo();
  return (key: MessageKey, values?: Record<string, string | number>) => fillText(msg(state.locale, key), values);
}

/** Cá nhân row: for a guest while the AI assistant can be tried (every programme so far is about it), for an account only while a programme is visible. */
export function EarlyAccessProfileRow() {
  const flow = useFlow();
  const routes = useRoutes();
  const { state } = useDemo();
  const t = useText();
  const userId = state.signedIn && backendConfigured ? state.userId : null;
  const snapshot = useEarlyAccessStatus(userId, true);
  if (!backendConfigured) return null;
  const open = () => flow.push(routes.earlyAccess);
  if (!state.signedIn) return AI_CLIENT_ENABLED ? <AccountRow title={t("ea.row.title")} detail={t("ea.row.guest")} onClick={open} /> : null;
  // Hidden only while nothing is cached: a reload in progress or a failed re-read keeps the row of the last good status.
  const status = snapshot?.status && offeredStatus(snapshot.status, AI_CLIENT_ENABLED);
  if (!status) return null;
  const first = visiblePrograms(status)[0];
  if (!first) return null;
  const { program, phase } = first;
  const detail = phase === "active" ? t("ea.row.active", { title: program.title })
    : phase === "waitlist" ? t("ea.row.waitlist", { position: program.membership?.waitlistPosition ?? "" })
    : phase === "open_seats" ? t("ea.row.open", { left: program.seatsLeft })
    : phase === "open_full" ? t("ea.row.full")
    : phase === "closed" || phase === "closed_member" ? t("ea.row.closed", { title: program.title })
    : t("ea.row.other", { title: program.title });
  return <AccountRow title={t("ea.row.title")} detail={detail} onClick={open} />;
}

// Admission notices shown in this app session; marked seen on this device at once, so the next open no longer shows them.
const shownThisSession = new Map<string, EarlyAccessProgramView>();

/** Hôm nay card: an open programme the learner can join, or a one-time "đã nhận chỗ" notice after admission from the waitlist. */
export function EarlyAccessHomeCard() {
  const flow = useFlow();
  const routes = useRoutes();
  const { state } = useDemo();
  const t = useText();
  const userId = state.signedIn && backendConfigured ? state.userId : null;
  const snapshot = useEarlyAccessStatus(userId, true);
  const status = snapshot?.phase === "ready" ? snapshot.status : null;
  const [, setShown] = useState(0);
  useEffect(() => {
    if (!userId || !status) return;
    const notices = admissionNotices(status, readSeenAdmissions(userId));
    if (!notices.length) return;
    for (const notice of notices) shownThisSession.set(`${userId}:${notice.key}`, notice.program);
    markAdmissionsSeen(userId, notices.map(notice => notice.key));
    setShown(count => count + 1);
  }, [userId, status]);
  if (!userId || !status) return null;
  const admitted: EarlyAccessProgramView[] = [];
  shownThisSession.forEach((program, key) => { if (key.indexOf(`${userId}:`) === 0) admitted.push(program); });
  const invite = homeCardProgram(offeredStatus(status, AI_CLIENT_ENABLED));
  if (!admitted.length && !invite) return null;
  const open = () => flow.push(routes.earlyAccess);
  return <>
    {admitted.map(program => <section key={program.id} className="mcy-ea-home ok" data-testid="ea-admitted">
      <div role="status"><strong>{t("ea.admitted.title", { title: program.title })}</strong> {t("ea.admitted.body")}</div>
      <button type="button" className="mcy-quiet-link" onClick={open}>{t("ea.home.open")}</button>
    </section>)}
    {invite && <section className="mcy-ea-home" aria-labelledby="ea-home-title" data-testid="ea-home-card">
      <span className="mcy-tag">{t("ea.eyebrow")}</span>
      <strong id="ea-home-title">{t("ea.home.title", { title: invite.title })}</strong>
      <p>{t("ea.home.body")}</p>
      <button type="button" className="mcy-action secondary" onClick={open}>{t("ea.home.open")}</button>
    </section>}
  </>;
}
