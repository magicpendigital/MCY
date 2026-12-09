// Learner feedback screen (board E0c, Owner decisions 8/12). Lazy chunk opened from Cá nhân. Guests may send; a guest request goes
// through plain fetch to mcy-feedback without a token, never supabase.functions.invoke. The text is kept on this device until the
// server confirms it; nothing is sent again on its own (offline, failure or 429 all wait for the learner's tap).
import { useEffect, useRef, useState } from "react";
import { App as CapacitorApp } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { KeyboardTextarea, MobileScroll, useFlow, useKeyboard } from "../mobile";
import { useDemo } from "../app/state";
import { msg, type MessageKey } from "../i18n";
import { getSupabaseClient, publicFunctionUrl } from "../backend/supabase";
import { buildFeedbackSubmission, FEEDBACK_LIMITS, submitFeedback, type FeedbackKind } from "../backend/feedbackClient";
import { countFeedbackChars, type FeedbackContext } from "../../supabase/functions/_shared/feedbackContract";
import { fillText } from "../earlyAccess/programView";
import { useOnline } from "../earlyAccess/earlyAccessApi";
import { SwitchRow } from "../earlyAccess/Switch";
import {
  EMPTY_FEEDBACK_DRAFT, feedbackFailureCopy, feedbackFingerprint, readFeedbackDraft, requestIdFor, writeFeedbackDraft,
  type FeedbackDraftState, type FeedbackNotice,
} from "./feedbackDraft";
import "../earlyAccess/early-access.css";
import "./feedback.css";

const KINDS: { kind: FeedbackKind; label: MessageKey }[] = [
  { kind: "bug", label: "fb.kind.bug" }, { kind: "dislike", label: "fb.kind.dislike" }, { kind: "idea", label: "fb.kind.idea" },
];
/** Vietnamese names of the screens feedback can be opened from (the context preview shows the real value that is sent). */
const SCREEN_LABEL: Record<string, string> = { profile: "Cá nhân", home: "Hôm nay" };
const LOCALE_LABEL: Record<string, string> = { "vi-VN": "Tiếng Việt", "en-US": "English" };

let nativeVersion: Promise<string | null> | null = null;
/**
 * The version sent with the context: "<versionName>-android|ios" in the app, "web" on the website (it has no version number).
 * Read once per app run and awaited before every send, so the request fingerprint (and so the reused request id) never
 * depends on whether the version had arrived yet; null when the app cannot tell.
 */
function loadAppVersion(): Promise<string | null> {
  if (!Capacitor.isNativePlatform()) return Promise.resolve("web");
  if (!nativeVersion) {
    nativeVersion = CapacitorApp.getInfo().then(info => {
      const value = `${info.version}-${Capacitor.getPlatform()}`;
      return /^[0-9A-Za-z][0-9A-Za-z.+-]{0,31}$/.test(value) ? value : null;
    }).catch(() => null);
  }
  return nativeVersion;
}

function useAppVersion(): string | null {
  const native = Capacitor.isNativePlatform();
  const [version, setVersion] = useState<string | null>(native ? null : "web");
  useEffect(() => {
    if (!native) return;
    let current = true;
    void loadAppVersion().then(value => { if (current) setVersion(value); });
    return () => { current = false; };
  }, [native]);
  return version;
}

async function accessTokenFor(userId: string): Promise<string | null> {
  try {
    const client = await getSupabaseClient();
    const { data } = client ? await client.auth.getSession() : { data: { session: null } };
    const session = data.session;
    return session && session.user.id === userId && session.access_token ? session.access_token : null;
  } catch {
    return null;
  }
}

export default function FeedbackScreen({ userId, originScreen, onDone }: { userId: string | null; originScreen: string; onDone?: () => void }) {
  const flow = useFlow();
  const keyboard = useKeyboard();
  const inflight = useRef(false);
  const { state } = useDemo();
  const t = (key: MessageKey, values?: Record<string, string | number>) => fillText(msg(state.locale, key), values);
  const signedIn = userId !== null;
  const online = useOnline();
  const appVersion = useAppVersion();
  const [draft, setDraft] = useState<FeedbackDraftState>(() => readFeedbackDraft(userId));
  const [phase, setPhase] = useState<"editing" | "sending" | "sent">("editing");
  const [notice, setNotice] = useState<(FeedbackNotice & { retry: boolean }) | null>(null);
  const [announce, setAnnounce] = useState("");
  const sentHeading = useRef<HTMLDivElement>(null);

  useEffect(() => { if (phase !== "sent") writeFeedbackDraft(userId, draft); }, [draft, phase, userId]);

  const count = countFeedbackChars(draft.body);
  const left = FEEDBACK_LIMITS.bodyMaxChars - count;
  const tooLong = left < 0;
  useEffect(() => {
    // Screen readers hear the count when 50 characters remain, then every 10 and the last 5 (not on every key).
    if (left <= 50 && left >= 0 && (left % 10 === 0 || left <= 5)) setAnnounce(t("fb.counter.left", { left }));
    else if (left > 50) setAnnounce("");
  }, [left, state.locale]);

  const contextWith = (version: string | null): FeedbackContext => ({ screen: originScreen, locale: state.locale, ...(version ? { appVersion: version } : {}) });
  const previewParts = [
    appVersion === "web" ? t("fb.context.web") : appVersion ? t("fb.context.version", { version: appVersion.replace(/-(android|ios)$/, " ($1)") }) : null,
    t("fb.context.screen", { screen: SCREEN_LABEL[originScreen] ?? originScreen }),
    LOCALE_LABEL[state.locale] ?? state.locale,
  ].filter((part): part is string => !!part);

  const change = (next: Partial<FeedbackDraftState>) => { setDraft(current => ({ ...current, ...next })); setNotice(null); };
  const sending = phase === "sending";
  const canSend = online && !sending && draft.kind !== null && draft.body.trim().length > 0 && !tooLong;

  const send = async () => {
    keyboard.hide();
    if (!canSend || !draft.kind || inflight.current) return;
    inflight.current = true;
    try {
      await sendOnce(draft.kind);
    } finally {
      inflight.current = false;
    }
  };

  const sendOnce = async (kind: FeedbackKind) => {
    setPhase("sending");
    setNotice(null);
    const context = contextWith(await loadAppVersion());
    const allowContact = signedIn && draft.allowContact;
    const fingerprint = feedbackFingerprint({ kind, body: draft.body, includeContext: draft.includeContext, allowContact, context });
    const requestId = requestIdFor(draft, fingerprint);
    const built = buildFeedbackSubmission({
      requestId, kind, body: draft.body, includeContext: draft.includeContext, context: draft.includeContext ? context : undefined,
      allowContact, signedIn,
    });
    const copy = { failed: t("fb.failed"), uncertain: t("fb.uncertain"), length: t("fb.length"), rateLimited: t("fb.rateLimited") };
    if (!built.ok) {
      setPhase("editing");
      setNotice({ ...feedbackFailureCopy({ ok: false, error: built.error, retryable: false }, copy), retry: false });
      return;
    }
    // The id is kept with the draft before sending, so a retry of the same text (even after closing the app) reuses it.
    const kept = { ...draft, requestId, requestFingerprint: fingerprint };
    setDraft(kept);
    writeFeedbackDraft(userId, kept);
    const accessToken = userId ? await accessTokenFor(userId) : null;
    if (userId && !accessToken) {
      setPhase("editing");
      setNotice({ ...feedbackFailureCopy({ ok: false, error: "authentication_invalid", retryable: false }, copy), retry: false });
      return;
    }
    const result = await submitFeedback({
      endpoint: publicFunctionUrl("mcy-feedback"), accessToken, submission: built.submission,
      fetcher: typeof fetch === "function" ? (input, init) => fetch(input, init) : null,
    });
    if (result.ok) {
      writeFeedbackDraft(userId, EMPTY_FEEDBACK_DRAFT);
      setDraft(EMPTY_FEEDBACK_DRAFT);
      keyboard.hide();
      setPhase("sent");
      return;
    }
    // A conflict means this id already carries other text: the next tap starts a fresh request.
    if (result.error === "feedback_request_conflict") setDraft(current => ({ ...current, requestId: null, requestFingerprint: null }));
    setPhase("editing");
    setNotice({ ...feedbackFailureCopy(result, copy), retry: result.retryable });
  };

  useEffect(() => { if (phase === "sent") sentHeading.current?.focus(); }, [phase]);

  if (phase === "sent") {
    return <MobileScroll className="mcy-scroll"><main className="mcy-page mcy-fb-page">
      <div className="mcy-ea-status ok" role="status" tabIndex={-1} ref={sentHeading} data-testid="fb-sent">
        <strong>{t("fb.sent.title")}</strong> {t("fb.sent.body")}
      </div>
      <button type="button" className="mcy-action secondary" onClick={() => { setDraft(EMPTY_FEEDBACK_DRAFT); setPhase("editing"); }}>{t("fb.another")}</button>
      <button type="button" className="mcy-quiet-link" onClick={() => (onDone ? onDone() : flow.pop())}>{t("fb.toProfile")}</button>
    </main></MobileScroll>;
  }

  return <MobileScroll className="mcy-scroll"><main className="mcy-page mcy-fb-page" aria-busy={sending}>
    <p className="mcy-ea-intro">{t("fb.intro")}</p>
    {!online && <div className="mcy-ea-status grey" role="status" data-testid="fb-offline"><strong>{t("fb.offline.title")}</strong> {t("fb.offline.body")}</div>}

    <div className="mcy-section-label" id="fb-kind-label">{t("fb.kind.label")}</div>
    <div className="mcy-fb-kinds" role="radiogroup" aria-labelledby="fb-kind-label">
      {KINDS.map(item => <button key={item.kind} type="button" role="radio" aria-checked={draft.kind === item.kind} disabled={sending}
        className={draft.kind === item.kind ? "selected" : undefined} onClick={() => change({ kind: item.kind })}>{t(item.label)}</button>)}
    </div>

    <label className="mcy-fb-label" htmlFor="fb-body"><span>{t("fb.body.label")}</span><small>{t("fb.body.limit")}</small></label>
    <KeyboardTextarea id="fb-body" className={tooLong ? "mcy-fb-text over" : "mcy-fb-text"} aria-label={t("fb.body.aria")}
      aria-invalid={tooLong} aria-describedby="fb-counter" placeholder={t("fb.body.placeholder")} value={draft.body} disabled={sending}
      rows={5} onChange={event => change({ body: event.target.value })} onBlur={() => keyboard.hide()} />
    <div className={tooLong ? "mcy-fb-counter over" : "mcy-fb-counter"} id="fb-counter" aria-hidden="true">{count} / {FEEDBACK_LIMITS.bodyMaxChars}</div>
    <span className="mcy-fb-sr" aria-live="polite">{announce}</span>
    {tooLong && <div className="mcy-ea-status bad" role="alert">{t("fb.length")}</div>}

    <SwitchRow title={t("fb.context.title")} detail={t("fb.context.detail")} checked={draft.includeContext} disabled={sending}
      onChange={value => change({ includeContext: value })} testId="fb-context" />
    {draft.includeContext && <p className="mcy-fb-chip" data-testid="fb-context-preview">{t("fb.context.preview", { values: previewParts.join(" · ") })}</p>}

    {signedIn
      ? <>
        <SwitchRow title={t("fb.contact.title")} detail={t("fb.contact.detail")} checked={draft.allowContact} disabled={sending}
          onChange={value => change({ allowContact: value })} testId="fb-contact" />
        {draft.allowContact && <p className="mcy-ea-small">{t("fb.contact.on")}</p>}
      </>
      : <p className="mcy-ea-small" data-testid="fb-guest-note">{t("fb.guest")}</p>}

    <p className="mcy-ea-small">{t("fb.safety")}</p>

    {notice && <div className={`mcy-ea-status ${notice.tone === "limit" ? "wait" : "bad"}`} role="alert" data-testid="fb-notice">
      <span>{notice.text}</span>
    </div>}
    <button type="button" className="mcy-action mcy-ea-primary" disabled={!canSend} aria-busy={sending} onClick={() => void send()} data-testid="fb-send">
      {sending ? t("fb.sending") : notice?.tone === "uncertain" ? t("fb.reload") : notice?.retry ? t("fb.retry") : t("fb.send")}
    </button>
  </main></MobileScroll>;
}
