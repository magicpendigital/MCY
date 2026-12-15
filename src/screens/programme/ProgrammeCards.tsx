import { useFlow } from "../../mobile";
import { useRoutes } from "../../app/navigation";
import { useDemo } from "../../app/state";
import { PROGRAMME_ENABLED, doneDays, isFinished, isStarted, nextDay, programmeDayDef } from "../../chut/programme";
import { useProgramme } from "../../chut/useProgramme";
import { formatMessage, msg } from "../../i18n";
import { dayMinutes, startProgrammeDay } from "./ProgrammeParts";
import { useProgrammeDays } from "./useProgrammeDays";

// The two entry cards of the 7-day programme. Both vanish with PROGRAMME_ENABLED = false.

/** Hôm nay, under the Chút card: only once the programme was started and until all seven days are done. One tap starts the day. */
export function ProgrammeHomeCard() {
  return PROGRAMME_ENABLED ? <HomeCard /> : null;
}

function HomeCard() {
  const flow = useFlow();
  const routes = useRoutes();
  const { state } = useDemo();
  const locale = state.locale;
  const progress = useProgramme();
  const days = useProgrammeDays();
  const next = nextDay(progress);
  const def = next === null ? null : programmeDayDef(next);
  if (!def || next === null || !isStarted(progress) || isFinished(progress)) return null;
  const minutes = dayMinutes(days?.[next - 1]?.totalSeconds);
  const count = doneDays(progress).length;
  return <section className="mcy-prog-card mcy-prog-home" aria-labelledby="programme-home-heading" data-testid="programme-home-card">
    <h2 id="programme-home-heading">{formatMessage(locale, "programme.home.title", { day: next, area: def.title })}</h2>
    <p>{minutes ? formatMessage(locale, "programme.home.body", { minutes, count }) : formatMessage(locale, "programme.home.bodyNoTime", { count })}</p>
    <div className="mcy-prog-actions">
      <button type="button" className="mcy-chut-primary" data-testid="programme-home-start" onClick={() => { if (startProgrammeDay(next)) flow.push(routes.chutSequence); }}>{formatMessage(locale, "programme.startDay", { day: next })}</button>
      <button type="button" className="mcy-chut-secondary" onClick={() => flow.push(routes.programme)}>{msg(locale, "programme.viewAll")}</button>
    </div>
  </section>;
}

/** Khám phá: a one-line intro under the page lead; the lessons stay the focus of the page. */
export function ProgrammeDiscoverCard() {
  return PROGRAMME_ENABLED ? <DiscoverCard /> : null;
}

function DiscoverCard() {
  const flow = useFlow();
  const routes = useRoutes();
  const { state } = useDemo();
  const locale = state.locale;
  const progress = useProgramme();
  const started = isStarted(progress);
  const finished = isFinished(progress);
  const next = nextDay(progress);
  return <section className="mcy-prog-card mcy-prog-discover" aria-labelledby="programme-discover-heading" data-testid="programme-discover-card">
    <h2 id="programme-discover-heading">{msg(locale, "programme.title")}</h2>
    <p>{started ? formatMessage(locale, "programme.discover.started", { count: doneDays(progress).length }) : msg(locale, "programme.lead")}</p>
    <div className="mcy-prog-actions">
      {!finished && next !== null && <button type="button" className="mcy-chut-primary" data-testid="programme-discover-start" onClick={() => { if (startProgrammeDay(next)) flow.push(routes.chutSequence); }}>{started ? formatMessage(locale, "programme.discover.continue", { day: next }) : msg(locale, "programme.start")}</button>}
      <button type="button" className="mcy-chut-secondary" data-testid="programme-discover-all" onClick={() => flow.push(routes.programme)}>{msg(locale, "programme.viewAll")}</button>
    </div>
  </section>;
}
