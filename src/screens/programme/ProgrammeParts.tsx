import { useState } from "react";
import { useFlow } from "../../mobile";
import { finishAtAuthDestination, useRoutes } from "../../app/navigation";
import { useDemo } from "../../app/state";
import { INVITE_LINKS_ENABLED } from "../../share/inviteLink";
import { InviteToast, useInviteShare } from "../../share/InviteButton";
import { startChutRun } from "../../chut/chutRun";
import { approxMinutes, type ChutRegionId } from "../../chut/sequences";
import { dayHeading, isFinished, nextDay, programmeDayDef } from "../../chut/programme";
import { useProgramme } from "../../chut/useProgramme";
import { formatMessage, msg } from "../../i18n";
import { useChutCatalogSummaries } from "../chut/ChutCard";

/** Starts the Chút run for one programme day; the caller then opens the sequence screen. False for a day outside 1–7. */
export function startProgrammeDay(day: number): boolean {
  const def = programmeDayDef(day);
  if (!def) return false;
  startChutRun(def.regionId, { programmeDay: day });
  return true;
}

/** "about N min" for a day from its real clip durations; empty until the catalogue has loaded. */
export function dayMinutes(totalSeconds: number | undefined): string {
  return totalSeconds && totalSeconds > 0 ? approxMinutes(totalSeconds) : "";
}

/** The invite share behind the programme's two invite points: the same link as every other invite (a public Chút topic link
 * with a random code); it carries no progress and no identity. Day 1 is neck-shoulders, the last day whole body. */
function InviteShareButton({ regionId, label, className }: { regionId: ChutRegionId; label: string; className: string }) {
  const { toast, busy, invite } = useInviteShare();
  const { lengths } = useChutCatalogSummaries();
  if (!INVITE_LINKS_ENABLED) return null;
  return <>
    <button type="button" className={className} disabled={busy} data-testid="programme-invite-send" onClick={() => { void invite(regionId, lengths[regionId]?.fullMinutes ?? ""); }}>{label}</button>
    <InviteToast toast={toast} />
  </>;
}

/** After day 7: three ways forward, never a price, a countdown or a reminder of what was not done. */
export function ProgrammeFinishedCard() {
  const flow = useFlow();
  const routes = useRoutes();
  const { state } = useDemo();
  const locale = state.locale;
  return <section className="mcy-prog-card mcy-prog-finished" aria-labelledby="programme-finished-heading" data-testid="programme-finished">
    <h2 id="programme-finished-heading">{msg(locale, "programme.finished.title")}</h2>
    <p>{msg(locale, "programme.finished.body")}</p>
    <div className="mcy-prog-actions mcy-prog-actions-column">
      <button type="button" className="mcy-chut-primary" onClick={() => finishAtAuthDestination(flow, routes, "home")}>{msg(locale, "programme.finished.chut")}</button>
      <button type="button" className="mcy-chut-secondary" onClick={() => finishAtAuthDestination(flow, routes, "discover")}>{msg(locale, "programme.finished.courses")}</button>
      <InviteShareButton regionId="whole-body" label={msg(locale, "programme.finished.invite")} className="mcy-chut-secondary" />
    </div>
  </section>;
}

export type ProgrammeOutcome = { day: number; first: boolean };

/** On the Chút end screen of a programme day that was watched to the end: "Đã ghi ngày N", the next day, and (once, after the
 * first time day 1 is done) the invite. A stopped day never gets here. `canContinue` is false until the learner has answered the
 * reflection and after "Khó chịu hơn": then only the record and the honesty note show, as Chút's own share and invite do. */
export function ProgrammeEndBlock({ outcome, onLater, canContinue, inviteOpen }: { outcome: ProgrammeOutcome; onLater: () => void; canContinue: boolean; inviteOpen: boolean }) {
  const flow = useFlow();
  const routes = useRoutes();
  const { state } = useDemo();
  const locale = state.locale;
  const progress = useProgramme();
  const [inviteHidden, setInviteHidden] = useState(false);
  const finished = isFinished(progress);
  const next = nextDay(progress);
  const goNext = () => {
    if (next === null || !startProgrammeDay(next)) return;
    flow.replace(routes.chutSequence);
  };
  const showInvite = canContinue && !inviteOpen && outcome.day === 1 && outcome.first && !finished && !inviteHidden && INVITE_LINKS_ENABLED;
  return <section className="mcy-prog-card mcy-prog-end" aria-labelledby="programme-end-heading" data-testid="programme-end">
    <div role="status"><h2 id="programme-end-heading">{formatMessage(locale, "programme.end.recorded", { day: outcome.day })}</h2></div>
    {!canContinue ? null : finished
      ? <ProgrammeFinishedCard />
      : next !== null && <>
        <p>{formatMessage(locale, "programme.end.next", { title: dayHeading(next) })}</p>
        <div className="mcy-prog-actions">
          <button type="button" className="mcy-chut-primary" data-testid="programme-next-day" onClick={goNext}>{formatMessage(locale, "programme.startDay", { day: next })}</button>
          <button type="button" className="mcy-chut-secondary" onClick={onLater}>{msg(locale, "programme.end.later")}</button>
        </div>
      </>}
    <p className="mcy-chut-note">{msg(locale, "programme.end.honest")}</p>
    {showInvite && <div className="mcy-prog-invite" role="group" aria-labelledby="programme-invite-heading" data-testid="programme-invite">
      <h3 id="programme-invite-heading">{msg(locale, "programme.invite.title")}</h3>
      <p>{msg(locale, "programme.invite.body")}</p>
      <div className="mcy-prog-actions">
        <InviteShareButton regionId="neck-shoulders" label={msg(locale, "programme.invite.send")} className="mcy-chut-primary" />
        <button type="button" className="mcy-chut-secondary" onClick={() => setInviteHidden(true)}>{msg(locale, "programme.end.later")}</button>
      </div>
    </div>}
  </section>;
}
