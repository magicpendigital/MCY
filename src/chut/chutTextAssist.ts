import { AI_FREE_TEXT_CONSENT_VERSION, type FreeTextConsent, type FreeTextConsentState } from "../../supabase/functions/_shared/aiFreeTextConsent.ts";
import { CHUT_INTENT_MAX_CHARS, scanChutStop, stripChutInvisible, type ChutStopKind } from "./chutIntentText.ts";
import type { ChutIntentFeel, ChutIntentRegion, ChutIntentResult } from "./intentParser.ts";

// Slice U3 (plans/active/2026-12-06-ai-ui-build.md; boards AI7, AI8, AI9): pure helpers for the "Viết cho Chút" box.
// No network, no storage, no log, no timer: the screen does the I/O, these decide what it shows. Node-tested
// (tests/chut-text-assist.test.mjs). iOS 15 (INC-001): plain string and array methods only.

/** The Edge function and wire contract for layer 3b (supabase/functions/_shared/chutIntentAssistant.ts). */
export const CHUT_TEXT_FUNCTION = "mcy-ai-assistant";
export const CHUT_TEXT_CONTRACT = "chut-intent-1";
/** The counter appears only in the last 100 characters (board AI8 screen 3). */
export const CHUT_TEXT_COUNTER_FROM = 100;
export const CHUT_TEXT_MINUTE_CHOICES = [5, 10, 15, 20] as const;
export const CHUT_TEXT_FEELS: readonly ChutIntentFeel[] = ["Thả lỏng", "Bắt nhịp", "Tập trung"];
/** Board AI8 screen 7: the feel is "Bắt nhịp" when the sentence does not say. */
export const CHUT_TEXT_DEFAULT_FEEL: ChutIntentFeel = "Bắt nhịp";
export const CHUT_TEXT_DEFAULT_MINUTES = 10;

/**
 * TODO-Owner: the AI provider's name and privacy-policy link shown in the "i" card of the consent sheet (board AI7 screen 3
 * says "Owner điền tên và chính sách; không tự bịa"). Placeholders until the Owner supplies them; nothing else in the app
 * names the provider for this purpose.
 */
export const CHUT_TEXT_PROVIDER: { readonly name: string; readonly policyUrl: string | null } = {
  name: "[TODO-Owner: tên nhà cung cấp AI]",
  policyUrl: null,
};
export const CHUT_TEXT_PROVIDER_POLICY_PLACEHOLDER = "[TODO-Owner: link chính sách]";

export type ChutTextCounter = { count: number; remaining: number; over: number; showCounter: boolean; canSend: boolean };

/** Characters counted after NFC, as the parser and the server count them; never truncates. A text of only invisible or
 * format characters (U+200B and the like) counts as empty: it can never be sent. */
export function chutTextCounter(text: string): ChutTextCounter {
  const count = text.normalize("NFC").length;
  const remaining = CHUT_INTENT_MAX_CHARS - count;
  const over = Math.max(0, -remaining);
  return { count, remaining: Math.max(0, remaining), over, showCounter: remaining <= CHUT_TEXT_COUNTER_FROM, canSend: over === 0 && stripChutInvisible(text).trim() !== "" };
}

/**
 * Over the limit the send button is disabled, but the stop scan still reads the whole text (linear time): a stop phrase
 * anywhere opens the stop screen at once (review item 4). null under the limit, where the scan runs on send.
 */
export function chutTextOverLimitStop(text: string): ChutStopKind | null {
  return chutTextCounter(text).over > 0 ? scanChutStop(text) : null;
}

/** The counter is read aloud only at 100, 20 and 0 left, and when over (board AI8 accessibility table). */
export function chutTextCounterAnnouncement(counter: ChutTextCounter): "remaining" | "over" | null {
  if (counter.over > 0) return "over";
  return counter.showCounter && (counter.remaining === 100 || counter.remaining === 20 || counter.remaining === 0) ? "remaining" : null;
}

export type ChutTextCapability = { available: boolean; consent: FreeTextConsent | null };
const CONSENT_STATES: readonly string[] = ["granted", "stale", "withdrawn", "declined", "none"];

/** The capability answer of chut-intent-1; null (no box) for anything malformed. */
export function parseChutTextCapability(raw: unknown): ChutTextCapability | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const data = raw as Record<string, unknown>;
  if (data.contract !== CHUT_TEXT_CONTRACT || typeof data.available !== "boolean") return null;
  if (!data.available) return { available: false, consent: null };
  const consent = data.freeTextConsent;
  if (!consent || typeof consent !== "object" || Array.isArray(consent)) return null;
  const c = consent as Record<string, unknown>;
  if (typeof c.state !== "string" || !CONSENT_STATES.includes(c.state) || c.policyVersion !== AI_FREE_TEXT_CONSENT_VERSION) return null;
  const at = typeof c.at === "string" && Number.isFinite(Date.parse(c.at)) ? c.at : null;
  return { available: true, consent: { state: c.state as FreeTextConsentState, at, policyVersion: AI_FREE_TEXT_CONSENT_VERSION } };
}

/**
 * What the Hôm nay card shows (board AI7 section 2): no box for guests, AI off, no current ai_processing consent or an
 * unreadable capability; a single line for declined/withdrawn; otherwise the box. "ask" and "stale" show the box; the
 * consent sheet opens only when a sentence would be sent.
 */
export type ChutTextBoxMode = "absent" | "declined" | "ask" | "stale" | "ready";
export function chutTextBoxMode(input: { signedIn: boolean; aiConsentCurrent: boolean; capability: ChutTextCapability | null | undefined }): ChutTextBoxMode {
  const { signedIn, aiConsentCurrent, capability } = input;
  if (!signedIn || !aiConsentCurrent || !capability?.available || !capability.consent) return "absent";
  const state = capability.consent.state;
  return state === "granted" ? "ready" : state === "stale" ? "stale" : state === "none" ? "ask" : "declined";
}

/** The chosen values shown as chips ("Mình hiểu thế này, chạm để đổi"). */
export type ChutTextChoice = { region: ChutIntentRegion | null; minutes: number; feel: ChutIntentFeel };

/** Nearest of 5/10/15/20 (ties go to the shorter); null or out of range keeps the default 10. */
export function snapChutMinutes(minutes: number | null | undefined): number {
  if (typeof minutes !== "number" || !Number.isFinite(minutes) || minutes < 1 || minutes > 60) return CHUT_TEXT_DEFAULT_MINUTES;
  let best: number = CHUT_TEXT_MINUTE_CHOICES[0];
  for (const choice of CHUT_TEXT_MINUTE_CHOICES) if (Math.abs(choice - minutes) < Math.abs(best - minutes)) best = choice;
  return best;
}

export function chutTextChoice(region: ChutIntentRegion | null, minutes: number | null | undefined, feel: ChutIntentFeel | null | undefined): ChutTextChoice {
  return { region, minutes: snapChutMinutes(minutes), feel: feel && CHUT_TEXT_FEELS.includes(feel) ? feel : CHUT_TEXT_DEFAULT_FEEL };
}

/**
 * The device step (board AI8 "Thứ tự xử lý" 1–2). The parser runs first on every sentence; only a sentence it cannot
 * read (clarify) may be sent, and only when the box is ready, the device is online and nothing has stopped it.
 */
export type ChutTextDeviceStep =
  | { kind: "stop"; stopKind: ChutStopKind }
  | { kind: "understood"; choice: ChutTextChoice }
  | { kind: "minor" }
  | { kind: "invalid" }
  | { kind: "send" }
  | { kind: "consent"; stale: boolean }
  | { kind: "offline"; choice: ChutTextChoice }
  | { kind: "ask_region"; choice: ChutTextChoice };
export function chutTextDeviceStep(parsed: ChutIntentResult, context: { mode: ChutTextBoxMode; online: boolean }): ChutTextDeviceStep {
  if (parsed.kind === "stop") return { kind: "stop", stopKind: parsed.stopKind };
  if (parsed.kind === "intent") return { kind: "understood", choice: chutTextChoice(parsed.region, parsed.minutes, parsed.intent) };
  if (parsed.kind === "reject") return parsed.reason === "unsupported" ? { kind: "minor" } : { kind: "invalid" };
  const fallback = chutTextChoice(null, null, null);
  if (!context.online) return { kind: "offline", choice: fallback };
  if (context.mode === "ready") return { kind: "send" };
  if (context.mode === "ask" || context.mode === "stale") return { kind: "consent", stale: context.mode === "stale" };
  return { kind: "ask_region", choice: fallback };
}

/** What one interpret answer leads to (board AI9 section 2). Anything unexpected, a 409 included, falls back to a neutral
 * "choose the area" state (never labelled as read on the device: the sentence may have left it). */
export type ChutTextServerOutcome =
  | { kind: "stop"; stopKind: ChutStopKind }
  | { kind: "understood"; choice: ChutTextChoice }
  | { kind: "ask_region"; choice: ChutTextChoice }
  | { kind: "identifiers" }
  | { kind: "consent" }
  | { kind: "fallback" };
const REGIONS: readonly string[] = ["neck-shoulders", "back", "hips-legs", "whole-body"];
export function readChutTextAnswer(input: { requestId: string; data: unknown; errorCode: string | null }): ChutTextServerOutcome {
  const { errorCode } = input;
  if (errorCode !== null) {
    if (errorCode === "message_contains_identifiers") return { kind: "identifiers" };
    if (errorCode === "ai_free_text_consent_required") return { kind: "consent" };
    // ai_context_changed (409) is not resent automatically: a resend could hold the budget twice. The learner taps again.
    return { kind: "fallback" };
  }
  const data = input.data;
  if (!data || typeof data !== "object" || Array.isArray(data)) return { kind: "fallback" };
  const d = data as Record<string, unknown>;
  if (d.status === "safety_stop") return { kind: "stop", stopKind: d.stopKind === "self_harm" ? "self_harm" : "medical" };
  if (d.status !== "answered" || d.requestId !== input.requestId || !d.result || typeof d.result !== "object") return { kind: "fallback" };
  const r = d.result as Record<string, unknown>;
  if (r.kind === "clarify" && (r.ask === "region" || r.ask === "minutes")) return { kind: "ask_region", choice: chutTextChoice(null, null, null) };
  if (r.kind !== "intent" || typeof r.region !== "string" || !REGIONS.includes(r.region)) return { kind: "fallback" };
  const minutes = typeof r.minutes === "number" ? r.minutes : null;
  const feel = typeof r.intent === "string" && (CHUT_TEXT_FEELS as readonly string[]).includes(r.intent) ? r.intent as ChutIntentFeel : null;
  return { kind: "understood", choice: chutTextChoice(r.region as ChutIntentRegion, minutes, feel) };
}

/** The interpret request body: exactly the four keys the server accepts, nothing about the learner. */
export function chutTextInterpretBody(requestId: string, text: string) {
  return { action: "interpret" as const, contract: CHUT_TEXT_CONTRACT, requestId, text };
}
export const CHUT_TEXT_CAPABILITY_BODY = { action: "capability", contract: CHUT_TEXT_CONTRACT } as const;

/**
 * The ai_free_text consent the Quyền riêng tư row shows (review item 9): the capability answer when the box is offered,
 * otherwise the consent ledger (get_my_consent_state / get_my_consent_policy_versions), so a grant can always be withdrawn,
 * even with AI or ai_processing off. A ledger grant of an older text version reads as "stale".
 */
export function chutTextPrivacyConsent(input: { signedIn: boolean; capability: ChutTextCapability | null | undefined; ledgerGranted: unknown; ledgerVersion: unknown }): FreeTextConsent | null {
  if (!input.signedIn) return null;
  if (input.capability?.consent) return input.capability.consent;
  if (input.ledgerGranted !== true) return null;
  return { state: input.ledgerVersion === AI_FREE_TEXT_CONSENT_VERSION ? "granted" : "stale", at: null, policyVersion: AI_FREE_TEXT_CONSENT_VERSION };
}
