import { useEffect, useState } from "react";
import { ArrowRightIcon } from "@radix-ui/react-icons";
import { BottomSheet, useFlow, useKeyboard } from "../../mobile";
import { useRoutes } from "../../app/navigation";
import { useDemo } from "../../app/state";
import { BrandMark } from "../../app/ui/Brand";
import { chutSequenceFor } from "../../chut/lessonPool";
import { approxMinutes, chipSummary, CHUT_REGIONS, chutRegion, type ChutRegion, type ChutRegionId } from "../../chut/sequences";
import { dayLabel, localDay } from "../../chut/practiceLog";
import { startChutRun } from "../../chut/chutRun";
import type { OutcomeCode } from "../../chut/practiceSync";
import { formatMessage, msg, type AppLocale } from "../../i18n";
import type { ChutSuggestionView } from "./useChutSuggestion";
import { ChutTextBox, useChutTextMode } from "./ChutTextBox";

type Summaries = Partial<Record<ChutRegionId, string>>;
/** CL1 (d): the real length of both versions of an area; missing when either one had to fall back. */
export type ChutLengths = Partial<Record<ChutRegionId, { fullClips: number; fullMinutes: string; shortClips: number; shortMinutes: string }>>;
type CatalogSummaries = { full: Summaries; short: Summaries; lengths: ChutLengths };

// Chút slice 1 (plan 2026-11-25, copy section 3b approved 26/11): the rule-based assistant slot on Hôm nay.
// One tap on an area opens a fixed sequence of short clips; nothing here uses AI or the learner's body data.
/** "{n} bài · ~{m} phút" for each area and (CL1) for its 2-clip short version, once the catalogue has loaded (empty until
 * then or on failure: the areas stay tappable, only these lines wait). */
export function useChutCatalogSummaries(): CatalogSummaries {
  const [summaries, setSummaries] = useState<CatalogSummaries>({ full: {}, short: {}, lengths: {} });
  useEffect(() => {
    let active = true;
    void import("../../courses/contentSnapshot").then(async snapshot => {
      const { courses } = await snapshot.loadCatalog();
      if (!active) return;
      const day = localDay();
      const full = CHUT_REGIONS.map(region => chutSequenceFor(courses, region, { day, usePool: true }));
      const short = CHUT_REGIONS.map(region => chutSequenceFor(courses, region, { short: true, day, usePool: true }));
      const lengths: ChutLengths = {};
      CHUT_REGIONS.forEach((region, index) => {
        if (full[index].fallback || !short[index].short) return;
        lengths[region.id] = { fullClips: full[index].clips.length, fullMinutes: approxMinutes(full[index].totalSeconds), shortClips: short[index].clips.length, shortMinutes: approxMinutes(short[index].totalSeconds) };
      });
      setSummaries({
        full: Object.fromEntries(CHUT_REGIONS.map((region, index) => [region.id, chipSummary(full[index])])),
        short: Object.fromEntries(CHUT_REGIONS.map((region, index) => [region.id, chipSummary(short[index])])),
        lengths,
      });
    }).catch(() => undefined);
    return () => { active = false; };
  }, []);
  return summaries;
}

/** The learner's own words for an answer; "Chưa rõ" only where a line repeats any answer (R2 "Vì sao"). */
export const answerText = (locale: AppLocale, answer: OutcomeCode | null) => answer === "better" ? msg(locale, "chut.answer.better") : answer === "unchanged" ? msg(locale, "chut.answer.unchanged") : answer === "uncertain" ? msg(locale, "chut.answer.uncertain") : "";

// CL1 (plan 2026-12-04-chut-l1-upgrade, mock approved by the Owner 3/12): Chút reads the learner's own last session and
// answer, highlights one area by fixed rules (border and words, never colour alone), says why in one line and explains
// itself in "Vì sao gợi ý này". R1 (last answer "Khó chịu hơn") moves the pain path up and highlights nothing; R5 (all four
// areas today) and R6 (no usable data) highlight nothing either. Every area stays one tap away in every state.
// The suggestion comes from Hôm nay, which also uses it to hide the "Lần trước" line while a rule gives a reason.
export function ChutCard({ suggestion }: { suggestion: ChutSuggestionView }) {
  const flow = useFlow();
  const routes = useRoutes();
  const keyboard = useKeyboard();
  const { state } = useDemo();
  const locale = state.locale;
  const summaries = useChutCatalogSummaries();
  // U3 (boards AI7/AI8/AI9): the "Viết cho Chút" box only when the server offers it; "absent" leaves this card unchanged.
  const textMode = useChutTextMode();
  const withBox = textMode === "ready" || textMode === "ask" || textMode === "stale";
  const [whyOpen, setWhyOpen] = useState(false);
  const { rule, last } = suggestion;
  const suggested = rule === "R2" || rule === "R3" || rule === "R4" ? chutRegion(suggestion.regionId) : null;
  const lastRegion = chutRegion(last?.regionId);
  const short = rule === "R2" && Boolean(suggested);
  const open = (regionId: ChutRegionId, options: { short?: boolean } = {}) => {
    startChutRun(regionId, options);
    flow.push(routes.chutSequence);
  };
  const openWhy = () => { keyboard.hide(); setWhyOpen(true); };
  const reason = !suggested || !last || !lastRegion ? null
    : rule === "R2" ? formatMessage(locale, "chut.reason.r2", { watched: last.watched, total: last.total })
    : rule === "R3" ? formatMessage(locale, "chut.reason.r3", { area: suggested.label, last: lastRegion.label, answer: answerText(locale, suggestion.answer) })
    : formatMessage(locale, "chut.reason.r4", { area: suggested.label, last: lastRegion.label });
  const shortLabel = suggested ? formatMessage(locale, "chut.shortChip", { area: suggested.label }) : "";
  const length = suggested ? summaries.lengths[suggested.id] : undefined;
  const painLink = <button type="button" className="mcy-chut-pain-link" onClick={() => flow.push(routes.chutPain)}>Tôi đang đau hoặc khó chịu<ArrowRightIcon aria-hidden="true" /></button>;
  const chip = (region: ChutRegion, highlighted: boolean) => <button key={region.id} type="button" className={`mcy-chut-chip${highlighted ? " mcy-chut-chip-suggested" : ""}`} data-region={region.id} data-suggested={highlighted ? "true" : undefined} onClick={() => open(region.id)}>
    <strong>{region.label}</strong>
    <small data-testid="chut-chip-summary">{summaries.full[region.id] ?? " "}</small>
    {highlighted && <em>{msg(locale, "chut.suggestedToday")}</em>}
  </button>;

  return <section className="mcy-chut-card" aria-labelledby="chut-card-heading" data-testid="chut-card" data-rule={rule}>
    <div className="mcy-chut-head">
      <span className="mcy-chut-avatar"><BrandMark /></span>
      <div><h2 id="chut-card-heading">Chút <span className="mcy-chut-role">trợ lý</span></h2><small>{rule === "R1" ? msg(locale, "chut.fixedTag") : "Gợi ý theo quy tắc · chưa dùng AI"}</small></div>
    </div>
    {rule === "R1"
      ? <>
        <p className="mcy-chut-greeting" data-testid="chut-rest-note">{msg(locale, "chut.rest")}</p>
        <button type="button" className="mcy-chut-secondary mcy-chut-pain-top" onClick={() => flow.push(routes.chutPain)}>Tôi đang đau hoặc khó chịu</button>
        <p className="mcy-chut-rest-pick">{msg(locale, "chut.restPick")}</p>
      </>
      : <p className="mcy-chut-greeting">{rule === "R5" ? msg(locale, "chut.allAreasToday") : withBox ? msg(locale, "chut.text.greeting") : "Chào bạn. Hôm nay bạn muốn tập gì?"}</p>}
    {reason && <p className="mcy-chut-why-line" data-testid="chut-reason">{reason}</p>}
    <div className="mcy-chut-chips">
      {short && suggested && <button type="button" className="mcy-chut-chip mcy-chut-chip-suggested mcy-chut-chip-short" data-region={suggested.id} data-short="true" data-suggested="true" onClick={() => open(suggested.id, { short: true })}>
        <strong>{shortLabel}</strong>
        <small data-testid="chut-short-summary">{summaries.short[suggested.id] ?? " "}</small>
        <em>{msg(locale, "chut.suggestedToday")}</em>
      </button>}
      {CHUT_REGIONS.map(region => chip(region, !short && region.id === suggested?.id))}
    </div>
    {reason && <button type="button" className="mcy-chut-why-link" data-testid="chut-why-link" onClick={openWhy}>{msg(locale, "chut.why.link")}</button>}
    {withBox && <ChutTextBox mode={textMode} />}
    {textMode === "declined" && <p className="mcy-chut-text-declined" data-testid="chut-text-declined">{msg(locale, "chut.text.declined")}</p>}
    <p className="mcy-chut-note">Một chạm là bắt đầu. Gợi ý theo vùng bạn chọn, chưa phải chỉ định. Bạn dừng bất cứ lúc nào.</p>
    {rule !== "R1" && painLink}
    <BottomSheet open={whyOpen} onOpenChange={setWhyOpen} title={msg(locale, "chut.why.title")} snap={0.72}>
      {suggested && last && lastRegion && <div className="mcy-chut-why" data-testid="chut-why">
        <small className="mcy-chut-why-tag">Gợi ý theo quy tắc · chưa dùng AI</small>
        <h3>{msg(locale, "chut.why.usedHeading")}</h3>
        <ul>
          <li>{formatMessage(locale, "chut.why.lastSession", { area: lastRegion.label, day: dayLabel(last.day) })}</li>
          {short && <li>{formatMessage(locale, "chut.why.stopped", { watched: last.watched, total: last.total })}</li>}
          {(rule === "R3" || short) && answerText(locale, suggestion.answer) && <li>{formatMessage(locale, "chut.why.answer", { answer: answerText(locale, suggestion.answer) })}</li>}
          {length && <li>{formatMessage(locale, "chut.why.length", { area: suggested.label, fullClips: length.fullClips, fullMinutes: length.fullMinutes, shortClips: length.shortClips, shortMinutes: length.shortMinutes })}</li>}
        </ul>
        <h3>{msg(locale, "chut.why.rulesHeading")}</h3>
        <p>{msg(locale, short ? "chut.why.rulesShort" : "chut.why.rules")}</p>
        <h3>{msg(locale, "chut.why.unusedHeading")}</h3>
        <p>{msg(locale, "chut.why.unused")}</p>
        <p className="mcy-chut-why-source">{msg(locale, suggestion.fromAccount ? "chut.why.sourceAccount" : "chut.why.sourceDevice")} {msg(locale, "chut.why.notPrescription")}</p>
        <button type="button" className="mcy-chut-primary" onClick={() => setWhyOpen(false)}>{msg(locale, "chut.why.close")}</button>
      </div>}
    </BottomSheet>
  </section>;
}
