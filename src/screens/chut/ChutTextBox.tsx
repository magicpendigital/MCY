import { useEffect, useRef, useState } from "react";
import { ArrowUpIcon } from "@radix-ui/react-icons";
import { BottomSheet, KeyboardTextarea, useFlow, useKeyboard } from "../../mobile";
import { newId } from "../../compat";
import { getAccountBoundSupabaseClient } from "../../backend/supabase";
import { useRoutes } from "../../app/navigation";
import { useDemo } from "../../app/state";
import { hasCurrentAiConsent } from "../../app/predicates";
import { InfoButton } from "../../app/ui/InfoSheet";
import { CHUT_REGIONS, chutRegion, type ChutRegionId } from "../../chut/sequences";
import { startChutRun } from "../../chut/chutRun";
import { parseChutIntent } from "../../chut/intentParser";
import type { ChutStopKind } from "../../chut/chutIntentText";
import {
  CHUT_TEXT_FEELS, CHUT_TEXT_FUNCTION, CHUT_TEXT_MINUTE_CHOICES, CHUT_TEXT_PROVIDER, CHUT_TEXT_PROVIDER_POLICY_PLACEHOLDER,
  chutTextBoxMode, chutTextChoice, chutTextCounter, chutTextCounterAnnouncement, chutTextDeviceStep, chutTextInterpretBody, chutTextOverLimitStop,
  readChutTextAnswer, type ChutTextBoxMode, type ChutTextChoice,
} from "../../chut/chutTextAssist";
import { startTurnGuard } from "../../practice/turnGuard";
import { formatMessage, msg, type AppLocale } from "../../i18n";
import { useChutTextConsent } from "./useChutTextConsent";
import { AI_CLIENT_ENABLED } from "../../app/aiClientGate";

// Slice U3 (plans/done/2026-12-06-ai-ui-build.md; boards AI7, AI8, AI9). The "Viết cho Chút" box on the Hôm nay card.
// Order for one sentence (board AI8 "Thứ tự xử lý"): the device parser first (stop → stop screen; understood → chips,
// nothing sent); only a sentence the device cannot read is sent to chut-intent-1, and only with the box ready (AI on,
// ai_processing and ai_free_text consent current), online. Every failure, a timeout or a 429 falls back silently to the
// neutral "choose the area" state (never tagged as read on the device: the sentence may have left it), and a 409 is not
// resent automatically. Over the limit the stop scan still runs on every change. The model's words never reach the
// screen: only enum values become chips.

/** "Chút vẫn đang đọc…" replaces the first waiting line after this long (board AI9 screen 5). */
const SLOW_AFTER_MS = 10_000;
type Phase = "edit" | "reading" | "understood" | "ask_region";
/** device: read here, nothing sent. ai: the server answered. fallback: a send failed, timed out or was uncertain. */
type Source = "ai" | "device" | "fallback";
type Notice = "identifiers" | "minor" | "invalid" | "offline" | null;
type Picker = "region" | "minutes" | "feel" | null;
const EXAMPLES = ["chut.text.example1", "chut.text.example2", "chut.text.example3"] as const;

const regionLabel = (id: ChutRegionId | null) => chutRegion(id ?? undefined)?.label ?? "";

/** The consent explanation (the "i" card of board AI7 screen 3). Provider name and policy link are TODO-Owner placeholders. */
export function ChutTextInfoCard({ locale }: { locale: AppLocale }) {
  // B12 (Owner 19/12): the TODO-Owner provider placeholders never reach a learner while the AI client is off.
  if (!AI_CLIENT_ENABLED) return null;
  const rows = [["sentLabel", "sent"], ["notSentLabel", "notSent"], ["neverLabel", "never"], ["idsLabel", "ids"], ["doesLabel", "does"], ["doesNotLabel", "doesNot"]] as const;
  return <dl className="mcy-chut-text-info" data-testid="chut-text-info">
    {rows.map(([label, text]) => <div key={label}><dt>{msg(locale, `chut.consent.${label}`)}</dt><dd>{msg(locale, `chut.consent.${text}`)}</dd></div>)}
    <div>
      <dt>{msg(locale, "chut.consent.storeLabel")}</dt>
      <dd>
        {formatMessage(locale, "chut.consent.store", { provider: CHUT_TEXT_PROVIDER.name })}{" "}
        {CHUT_TEXT_PROVIDER.policyUrl
          ? <a href={CHUT_TEXT_PROVIDER.policyUrl} target="_blank" rel="noreferrer">{msg(locale, "chut.consent.policy")}</a>
          : <span data-testid="chut-text-policy-placeholder">{CHUT_TEXT_PROVIDER_POLICY_PLACEHOLDER}</span>}
      </dd>
    </div>
  </dl>;
}

/** Board AI7 screens 2, 3 and 7: three short lines, the 16+ self-declaration (never stored as an age), two buttons side by
 * side, and an "i" that opens the explanation inside the same sheet (no second sheet). */
export function ChutTextConsentSheet({ open, stale, onOpenChange, onAnswered }: { open: boolean; stale: boolean; onOpenChange: (open: boolean) => void; onAnswered: (granted: boolean) => void }) {
  const { state } = useDemo();
  const locale = state.locale;
  const { pending, save } = useChutTextConsent();
  const [infoOpen, setInfoOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => { if (!open) { setInfoOpen(false); setFailed(false); } }, [open]);
  const answer = async (granted: boolean) => {
    setFailed(false);
    const saved = await save(granted);
    if (!saved) { setFailed(true); return; }
    onOpenChange(false);
    onAnswered(granted);
  };
  const title = msg(locale, stale ? "chut.consent.titleStale" : "chut.consent.title");
  if (!AI_CLIENT_ENABLED) return null; // B12: no AI consent sheet while the AI client is off.
  return <BottomSheet open={open} onOpenChange={onOpenChange} title={title} snap={0.74}>
    <div className="mcy-chut-consent" data-testid="chut-text-consent">
      <div className="mcy-chut-consent-head">
        <p className="mcy-chut-consent-lead">{title}</p>
        <button type="button" className="mcy-info-button" aria-label={msg(locale, "chut.consent.info")} aria-expanded={infoOpen} aria-controls="chut-text-consent-info" onClick={() => setInfoOpen(value => !value)}><span aria-hidden="true">i</span></button>
      </div>
      {infoOpen && <div id="chut-text-consent-info" className="mcy-chut-consent-card">
        <strong>{msg(locale, "chut.consent.info")}</strong>
        <ChutTextInfoCard locale={locale} />
      </div>}
      <ul>
        <li>{msg(locale, "chut.consent.line1")}</li>
        <li>{msg(locale, "chut.consent.line2")}</li>
        <li>{msg(locale, "chut.consent.line3")}</li>
        <li>{msg(locale, "chut.consent.line4")}</li>
      </ul>
      <p className="mcy-chut-consent-age">{msg(locale, "chut.consent.age")}</p>
      {failed && <p className="mcy-form-error subtle" role="alert">{msg(locale, "chut.consent.error")}</p>}
      <div className="mcy-chut-consent-actions">
        <button type="button" className="mcy-chut-primary" disabled={pending} onClick={() => { void answer(true); }}>{msg(locale, "chut.consent.agree")}</button>
        <button type="button" className="mcy-chut-secondary" disabled={pending} onClick={() => { void answer(false); }}>{msg(locale, "chut.consent.decline")}</button>
      </div>
      <small className="mcy-chut-consent-version">{msg(locale, "chut.consent.version")}</small>
    </div>
  </BottomSheet>;
}

/** The mode of the box for this learner, from the capability the server reported. */
export function useChutTextMode(): ChutTextBoxMode {
  const { state } = useDemo();
  // B12 (Owner 19/12): no "Viết cho Chút" box (nor its declined line) while the AI client is off.
  if (!AI_CLIENT_ENABLED) return "absent";
  return chutTextBoxMode({ signedIn: state.signedIn, aiConsentCurrent: hasCurrentAiConsent(state), capability: state.chutText });
}

export function ChutTextBox({ mode }: { mode: ChutTextBoxMode }) {
  const flow = useFlow();
  const routes = useRoutes();
  const keyboard = useKeyboard();
  const { state, setState } = useDemo();
  const locale = state.locale;
  const [text, setText] = useState("");
  const textRef = useRef(""); textRef.current = text;
  const [phase, setPhase] = useState<Phase>("edit");
  const [source, setSource] = useState<Source>("device");
  const [choice, setChoice] = useState<ChutTextChoice>(() => chutTextChoice(null, null, null));
  const [notice, setNotice] = useState<Notice>(null);
  const [slow, setSlow] = useState(false);
  const [picker, setPicker] = useState<Picker>(null);
  const [consent, setConsent] = useState<{ open: boolean; stale: boolean }>({ open: false, stale: false });
  const generation = useRef(0);
  const abort = useRef<AbortController | null>(null);
  const slowTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancel = () => {
    generation.current += 1;
    abort.current?.abort();
    if (slowTimer.current) clearTimeout(slowTimer.current);
    slowTimer.current = null;
  };
  useEffect(() => () => cancel(), []); // eslint-disable-line react-hooks/exhaustive-deps

  const counter = chutTextCounter(text);
  const announcement = chutTextCounterAnnouncement(counter);
  const stop = (stopKind: ChutStopKind) => {
    cancel();
    setText(""); setPhase("edit"); setNotice(null); setPicker(null);
    keyboard.hide();
    flow.push(stopKind === "self_harm" ? routes.chutPainSelfHarm : routes.chutPain);
  };
  const show = (next: Phase, from: Source, value: ChutTextChoice) => { setSource(from); setChoice(value); setPicker(null); setPhase(next); };
  /** After a send that failed, timed out or is uncertain: choose the area, with a neutral tag. */
  const sentFallback = () => show("ask_region", "fallback", chutTextChoice(null, null, null));

  const send = async (sentence: string) => {
    const userId = state.userId;
    if (!AI_CLIENT_ENABLED || !userId) { sentFallback(); return; } // B12: nothing leaves the device while the AI client is off.
    cancel();
    const token = generation.current;
    const controller = new AbortController(); abort.current = controller;
    const valid = () => token === generation.current && !controller.signal.aborted;
    setPhase("reading"); setSlow(false); setNotice(null);
    slowTimer.current = setTimeout(() => { if (token === generation.current) setSlow(true); }, SLOW_AFTER_MS);
    // Past the Edge deadline: stop waiting and fall back silently to the device (board AI9 screen 5 and 7).
    const stopGuard = startTurnGuard(() => { if (token === generation.current) { cancel(); sentFallback(); } });
    const requestId = newId();
    try {
      const client = await getAccountBoundSupabaseClient(userId);
      if (!valid()) return;
      const { data, error } = await client.functions.invoke(CHUT_TEXT_FUNCTION, { signal: controller.signal, body: chutTextInterpretBody(requestId, sentence) });
      if (!valid()) return;
      let code: string | null = null;
      if (error) {
        code = "unknown";
        const response = (error as { context?: unknown }).context;
        if (response instanceof Response) { try { const body = await response.clone().json(); if (typeof body?.error === "string") code = body.error; } catch { /* sanitized */ } }
        if (!valid()) return;
      }
      const outcome = readChutTextAnswer({ requestId, data, errorCode: code });
      cancel();
      if (outcome.kind === "stop") stop(outcome.stopKind);
      else if (outcome.kind === "understood") show("understood", "ai", outcome.choice);
      else if (outcome.kind === "ask_region") show("ask_region", "ai", outcome.choice);
      else if (outcome.kind === "identifiers") { setPhase("edit"); setNotice("identifiers"); }
      else if (outcome.kind === "consent") {
        setPhase("edit");
        setState(p => p.chutText?.consent && p.chutText.consent.state === "granted" ? { ...p, chutText: { ...p.chutText, consent: { ...p.chutText.consent, state: "stale" } } } : p);
        setConsent({ open: true, stale: true });
      } else sentFallback();
    } catch {
      if (valid()) { cancel(); sentFallback(); }
    } finally {
      stopGuard();
    }
  };

  /** The device step for one sentence, run on send and again after a consent grant (with the text as it is then). */
  const run = (sentence: string, boxMode: ChutTextBoxMode) => {
    setNotice(null);
    const online = typeof navigator === "undefined" || navigator.onLine !== false;
    const step = chutTextDeviceStep(parseChutIntent(sentence), { mode: boxMode, online });
    if (step.kind === "stop") stop(step.stopKind);
    else if (step.kind === "understood") show("understood", "device", step.choice);
    else if (step.kind === "minor") setNotice("minor");
    else if (step.kind === "invalid") setNotice("invalid");
    else if (step.kind === "send") void send(sentence);
    else if (step.kind === "consent") setConsent({ open: true, stale: step.stale });
    else if (step.kind === "offline") { setNotice("offline"); show("ask_region", "device", step.choice); }
    else if (step.kind === "ask_region") show("ask_region", "device", step.choice);
  };
  const submit = () => {
    if (!chutTextCounter(textRef.current).canSend || phase === "reading") return;
    keyboard.hide();
    run(textRef.current, mode);
  };
  const stopReading = () => { cancel(); setPhase("edit"); setSlow(false); };
  const openLessons = () => {
    if (!choice.region) return;
    keyboard.hide();
    startChutRun(choice.region);
    flow.push(routes.chutSequence);
  };

  const tag = <small className="mcy-chut-text-tag" data-testid="chut-text-tag">{msg(locale, source === "ai" ? "chut.text.tagAi" : source === "fallback" ? "chut.text.tagFallback" : "chut.text.tagDevice")}</small>;
  const optionRow = (kind: Exclude<Picker, null>) => {
    const options: { value: string; label: string }[] = kind === "region" ? CHUT_REGIONS.map(r => ({ value: r.id, label: r.label }))
      : kind === "minutes" ? CHUT_TEXT_MINUTE_CHOICES.map(n => ({ value: String(n), label: formatMessage(locale, "chut.text.minutesValue", { n }) }))
      : CHUT_TEXT_FEELS.map(f => ({ value: f, label: f }));
    const selected = kind === "region" ? choice.region : kind === "minutes" ? String(choice.minutes) : choice.feel;
    return <div className="mcy-chut-text-options" role="group" aria-label={msg(locale, `chut.text.${kind === "region" ? "region" : kind === "minutes" ? "minutes" : "feel"}`)}>
      {options.map(o => <button key={o.value} type="button" className="mcy-chut-text-option" aria-pressed={selected === o.value} onClick={() => {
        setChoice(c => kind === "region" ? { ...c, region: o.value as ChutRegionId } : kind === "minutes" ? { ...c, minutes: Number(o.value) } : { ...c, feel: o.value as ChutTextChoice["feel"] });
        setPicker(null);
      }}>{o.label}</button>)}
    </div>;
  };
  const choiceChip = (kind: Exclude<Picker, null>, label: string, value: string, a11y: "chut.text.changeRegion" | "chut.text.changeMinutes" | "chut.text.changeFeel") => <div key={kind} className="mcy-chut-text-choice">
    <button type="button" className="mcy-chut-text-chip" aria-expanded={picker === kind} aria-label={formatMessage(locale, a11y, { value })} data-testid={`chut-text-chip-${kind}`} onClick={() => setPicker(p => p === kind ? null : kind)}>
      <small>{label}</small><strong>{value}</strong>
    </button>
    {picker === kind && optionRow(kind)}
  </div>;
  const minutesChip = choiceChip("minutes", msg(locale, "chut.text.minutes"), formatMessage(locale, "chut.text.minutesValue", { n: choice.minutes }), "chut.text.changeMinutes");
  const feelChip = choiceChip("feel", msg(locale, "chut.text.feel"), choice.feel, "chut.text.changeFeel");
  const sentence = <p className="mcy-chut-text-sentence" data-testid="chut-text-sentence">{text}</p>;

  const head = <div className="mcy-chut-text-head">
    <InfoButton label={msg(locale, "chut.text.info")} title={msg(locale, "chut.consent.info")} locale={locale} testId="chut-text-about"><ChutTextInfoCard locale={locale} /></InfoButton>
  </div>;

  return <div className="mcy-chut-text" data-testid="chut-text" data-mode={mode} data-phase={phase}>
    {phase === "edit" && <>
      <div className="mcy-chut-text-field" data-over={counter.over > 0 ? "true" : undefined}>
        <KeyboardTextarea
          className="mcy-chut-text-input"
          aria-label={msg(locale, "chut.text.label")}
          aria-describedby={counter.over > 0 ? "chut-text-too-long" : undefined}
          aria-invalid={counter.over > 0 ? true : undefined}
          placeholder={msg(locale, "chut.text.placeholder")}
          rows={2}
          value={text}
          data-testid="chut-text-input"
          onChange={event => {
            const el = event.currentTarget;
            setText(el.value); setNotice(null);
            const overLimitStop = chutTextOverLimitStop(el.value);
            if (overLimitStop) { el.style.height = ""; stop(overLimitStop); return; }
            el.style.height = "auto";
            el.style.height = `${el.scrollHeight}px`;
          }}
          onBlur={event => { const next = event.relatedTarget; if (!(next instanceof HTMLTextAreaElement || next instanceof HTMLInputElement)) keyboard.hide(); }}
        />
        <button type="button" className="mcy-chut-text-send" aria-label={msg(locale, "chut.text.send")} disabled={!counter.canSend} data-testid="chut-text-send" onClick={submit}><ArrowUpIcon aria-hidden="true" /></button>
      </div>
      {counter.showCounter && <p className="mcy-chut-text-counter" data-over={counter.over > 0 ? "true" : undefined} data-testid="chut-text-counter" aria-hidden="true">
        {counter.over > 0 ? formatMessage(locale, "chut.text.over", { n: counter.over }) : formatMessage(locale, "chut.text.remaining", { n: counter.remaining })}
      </p>}
      {counter.over > 0 && <p id="chut-text-too-long" className="mcy-chut-text-notice" data-testid="chut-text-too-long">{msg(locale, "chut.text.tooLong")}</p>}
      <span className="mcy-visually-hidden" aria-live="polite">{announcement === "over" ? formatMessage(locale, "chut.text.over", { n: counter.over }) : announcement === "remaining" ? formatMessage(locale, "chut.text.remaining", { n: counter.remaining }) : ""}</span>
      {text === "" && <div className="mcy-chut-text-examples" role="group" aria-label={msg(locale, "chut.text.examples")}>
        {EXAMPLES.map(key => <button key={key} type="button" className="mcy-chut-text-example" onClick={() => { setText(msg(locale, key)); setNotice(null); }}>{msg(locale, key)}</button>)}
      </div>}
      {notice && notice !== "offline" && <p className="mcy-chut-text-notice" role="status" data-testid="chut-text-notice">{msg(locale, notice === "identifiers" ? "chut.text.identifiers" : notice === "invalid" ? "chut.text.invalid" : "chut.text.minor")}</p>}
      {head}
    </>}
    {phase === "reading" && <div className="mcy-chut-text-reading" data-testid="chut-text-reading">
      {sentence}
      <p role="status" className="mcy-chut-text-wait"><span className="mcy-chut-text-dots" aria-hidden="true"><i /><i /><i /></span>{msg(locale, slow ? "chut.text.readingSlow" : "chut.text.reading")}</p>
      <button type="button" className="mcy-chut-secondary mcy-chut-text-stop" aria-label={msg(locale, "chut.text.stopLabel")} data-testid="chut-text-stop" onClick={stopReading}>{msg(locale, "chut.text.stop")}</button>
    </div>}
    {phase === "understood" && choice.region && <div className="mcy-chut-text-result" data-testid="chut-text-result" data-source={source}>
      {tag}
      {sentence}
      <p className="mcy-chut-text-understood">{msg(locale, "chut.text.understood")}</p>
      <div className="mcy-chut-text-chips">
        {choiceChip("region", msg(locale, "chut.text.region"), regionLabel(choice.region), "chut.text.changeRegion")}
        {minutesChip}
        {feelChip}
      </div>
      <button type="button" className="mcy-chut-primary" data-testid="chut-text-open" onClick={openLessons}>{msg(locale, "chut.text.open")}</button>
      <button type="button" className="mcy-quiet-link mcy-chut-text-rewrite" onClick={() => setPhase("edit")}>{msg(locale, "chut.text.rewrite")}</button>
    </div>}
    {phase === "ask_region" && <div className="mcy-chut-text-result" data-testid="chut-text-ask" data-source={source}>
      {tag}
      {sentence}
      {notice === "offline" && <p className="mcy-chut-text-notice" role="status" data-testid="chut-text-notice">{msg(locale, "chut.text.offline")}</p>}
      <p className="mcy-chut-text-understood">{msg(locale, "chut.text.askRegion")}</p>
      <div className="mcy-chut-text-regions">
        {CHUT_REGIONS.map(r => <button key={r.id} type="button" className="mcy-chut-text-option" onClick={() => show("understood", source, { ...choice, region: r.id })}>{r.label}</button>)}
      </div>
      <div className="mcy-chut-text-chips">{minutesChip}{feelChip}</div>
      <button type="button" className="mcy-quiet-link mcy-chut-text-rewrite" onClick={() => { setPhase("edit"); setNotice(null); }}>{msg(locale, "chut.text.rewrite")}</button>
    </div>}
    <ChutTextConsentSheet open={consent.open} stale={consent.stale} onOpenChange={open => setConsent(c => ({ ...c, open }))} onAnswered={granted => { if (granted) run(textRef.current, "ready"); }} />
  </div>;
}
