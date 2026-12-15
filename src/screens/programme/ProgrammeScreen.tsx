import { useState } from "react";
import { ArrowRightIcon } from "@radix-ui/react-icons";
import { MobileScroll, useFlow } from "../../mobile";
import { useRoutes } from "../../app/navigation";
import { useDemo } from "../../app/state";
import { PROGRAMME_DAY_DEFS, dayStatus, isFinished, isStarted, nextDay } from "../../chut/programme";
import { restartProgramme, useProgramme } from "../../chut/useProgramme";
import { formatMessage, msg, type MessageKey } from "../../i18n";
import { dayMinutes, ProgrammeFinishedCard, startProgrammeDay } from "./ProgrammeParts";
import { useProgrammeDays } from "./useProgrammeDays";

// "7 ngày làm quen" (plan 2026-12-15-seven-day-programme, drawing CP1): seven rows, any order, progress on this device only.
// Reading order of a row: the name of the day, how long it is, its status; then the button role. No streak, no reminder, no
// calendar: "Tiếp theo" is only the first day not done yet.
const STATUS_KEY: Record<"done" | "next" | "todo", MessageKey> = { done: "programme.status.done", next: "programme.status.next", todo: "programme.status.todo" };

export function ProgrammeScreen() {
  const flow = useFlow();
  const routes = useRoutes();
  const { state } = useDemo();
  const locale = state.locale;
  const progress = useProgramme();
  const days = useProgrammeDays();
  const [confirming, setConfirming] = useState(false);
  const started = isStarted(progress);
  const finished = isFinished(progress);
  const next = nextDay(progress);
  const open = (day: number) => {
    if (!startProgrammeDay(day)) return;
    flow.push(routes.chutSequence);
  };
  return <MobileScroll className="mcy-scroll"><main className="mcy-page mcy-prog-page" data-testid="programme">
    <h1>{msg(locale, "programme.title")}</h1>
    <p className="mcy-lead">{msg(locale, "programme.lead")}</p>
    {finished && <ProgrammeFinishedCard />}
    {!finished && next !== null && <button type="button" className="mcy-chut-primary" data-testid="programme-primary" onClick={() => open(next)}>{started ? formatMessage(locale, "programme.startDay", { day: next }) : msg(locale, "programme.start")}</button>}
    <ol className="mcy-prog-list" data-testid="programme-list">
      {PROGRAMME_DAY_DEFS.map(def => {
        const status = dayStatus(progress, def.day);
        const minutes = dayMinutes(days?.[def.day - 1]?.totalSeconds);
        return <li key={def.day}>
          <button type="button" className="mcy-prog-row" data-day={def.day} data-status={status} onClick={() => open(def.day)}>
            <span className="mcy-prog-row-text">
              <strong>{`Ngày ${def.day} · ${def.title}`}</strong>
              <small>{minutes ? formatMessage(locale, "programme.rowMeta", { minutes }) : msg(locale, "programme.rowMetaNoTime")}</small>
            </span>
            <span className="mcy-prog-status">{msg(locale, STATUS_KEY[status])}</span>
            <ArrowRightIcon aria-hidden="true" />
          </button>
        </li>;
      })}
    </ol>
    <p className="mcy-prog-note">{msg(locale, "programme.anyOrder")}</p>
    <p className="mcy-chut-note" data-testid="programme-health">{msg(locale, "programme.health")}</p>
    <button type="button" className="mcy-chut-pain-link" onClick={() => flow.push(routes.chutPain)}>Tôi đang đau hoặc khó chịu<ArrowRightIcon aria-hidden="true" /></button>
    <p className="mcy-chut-note" data-testid="programme-local-note">{msg(locale, state.signedIn ? "programme.localAccount" : "programme.localGuest")}</p>
    {started && !confirming && <button type="button" className="mcy-quiet-link" data-testid="programme-restart" onClick={() => setConfirming(true)}>{msg(locale, "programme.restart")}</button>}
    {started && confirming && <div className="mcy-prog-confirm" role="group" aria-labelledby="programme-restart-ask" data-testid="programme-restart-confirm">
      <p id="programme-restart-ask">{msg(locale, "programme.restartAsk")}</p>
      <div className="mcy-prog-actions">
        <button type="button" className="mcy-chut-secondary" onClick={() => { restartProgramme(); setConfirming(false); }}>{msg(locale, "programme.restartYes")}</button>
        <button type="button" className="mcy-chut-primary" onClick={() => setConfirming(false)}>{msg(locale, "programme.restartNo")}</button>
      </div>
    </div>}
  </main></MobileScroll>;
}
