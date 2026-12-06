// Automatic failover rules of one learner turn (plans/active/2026-12-05-ai-provider-gateway.md, "Quy tắc tự chuyển",
// Owner 5/12 follow-up). Pure: no network, no database, no log. The practice handler walks the Owner's providers in order
// and, inside each, the Owner's models in order; after every failed attempt this table says where to go next.
//
//   stop           -> no further attempt; the learner gets the rule-based answer (layer 1)
//   next_provider  -> skip the rest of this provider's models, try the next provider
//   next_model     -> try the next model of the same provider (then the next provider when none is left)

export type AiFailoverStep = "stop" | "next_provider" | "next_model";

/**
 * Hard limits of one learner turn, fixed in code (not Owner settings):
 *  - maxAttempts 3 (Owner 6/12: main model -> fallback tier 1 -> fallback tier 2, then the rule-based answer): a turn reserves
 *    money at most 3 times (each attempt is its own worst-case hold); a longer list is cut off rather than letting one learner
 *    tap multiply the spend. The reserve RPC refuses a 5th attempt of the same turn (PT409 attempt_limit) as a looser backstop
 *    (4, already applied on staging): this fixed limit is the stricter one and must stay <= that backstop.
 *  - turnDeadlineMs 120 000 (Owner asked for 3 minutes on 6/12; the Supabase Edge request idle timeout is 150 s, so a single
 *    request cannot wait 180 s; 120 s leaves 30 s of margin): the whole turn, from the request's arrival, including database
 *    calls. The client shows the rule-based answer at once and swaps in the AI one if it arrives (plan 2026-12-06).
 *  - attemptTimeoutMs 40 000: one provider call, shortened to what is left of the turn. Three such calls fit in the turn.
 *  - bodyMarginMs 5 000: the adapters' separate bound for reading the response body, added on top of the call time.
 *  - minCallMs 5 000: an attempt that could get less than this is not started (no reservation, no call): a call cut off
 *    after a few hundred milliseconds would be billed at the worst case and could not answer.
 */
export type AiTurnLimits = {
  readonly maxAttempts: number;
  readonly turnDeadlineMs: number;
  readonly attemptTimeoutMs: number;
  readonly bodyMarginMs: number;
  readonly minCallMs: number;
};
export const AI_TURN_LIMITS: AiTurnLimits = Object.freeze({
  maxAttempts: 3,
  turnDeadlineMs: 120_000,
  attemptTimeoutMs: 40_000,
  bodyMarginMs: 5_000,
  minCallMs: 5_000,
});

/** Codes that move to the next model of the same provider (a model-level or transient failure). */
const NEXT_MODEL = new Set([
  "provider_unavailable", // 5xx, 529 overload, 429 rate limit, connection lost (and a rejected key during the call)
  "provider_timeout",
  "provider_truncated",
  "invalid_model_output", // unreadable or off-schema answer, or a sessionId outside the supplied candidates
  "ai_model_unavailable", // the model is not in the provider's live list (checked before any call)
  "ai_price_stale", // missing or stale price: refused by the reserve RPC, nothing held, nothing called
  "models_unavailable", // from complete(): the model id itself is not callable (never left the server)
]);

/** Codes that skip the rest of this provider (a provider-level failure). */
const NEXT_PROVIDER = new Set([
  "provider_spend_limit", // the provider's own credit or spend limit
  "ai_models_list_unavailable", // the live model list could not be read (key rejected, provider down)
  "ai_provider_not_acknowledged", // no current Owner acknowledgement for this key: skipped before any call
  // Gemini in free-tier test mode and this learner has no current ai_free_tier_test consent (Owner 5/12, AI6): refused by
  // the reserve RPC with nothing held; Gemini is skipped, other providers and layer 1 still answer. Paid mode needs no such consent.
  "ai_free_tier_consent_required",
]);

/**
 * Where to go after a failed attempt. Everything not listed above stops the turn: provider_refused, provider_blocked,
 * provider_response_too_large (an oversized answer was already paid at the worst case; asking another model only adds spend,
 * R3 review), request_aborted (the learner left), ai_budget_exhausted (PT429), ai_budget_conflict (PT409),
 * ai_budget_unavailable, admission_changed (consent or switch changed), usage_unavailable, ai_attempt_limit, ai_turn_deadline
 * and any unknown code (fail closed).
 */
export function failoverStep(code: string): AiFailoverStep {
  if (NEXT_MODEL.has(code)) return "next_model";
  if (NEXT_PROVIDER.has(code)) return "next_provider";
  return "stop";
}

/** Merge test overrides into the fixed limits; any invalid value keeps the fixed one. */
export function turnLimits(overrides?: Partial<AiTurnLimits>): AiTurnLimits {
  const pick = (key: keyof AiTurnLimits) => {
    const value = overrides?.[key];
    return typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : AI_TURN_LIMITS[key];
  };
  return { maxAttempts: pick("maxAttempts"), turnDeadlineMs: pick("turnDeadlineMs"), attemptTimeoutMs: pick("attemptTimeoutMs"), bodyMarginMs: pick("bodyMarginMs"), minCallMs: pick("minCallMs") };
}

/** Raised when a bounded wait runs out; the caller maps it to a stable code. */
export class AiDeadlineError extends Error {
  constructor() { super("ai_turn_deadline"); this.name = "AiDeadlineError"; }
}

/** Resolve with the promise or reject with AiDeadlineError after ms; the timer never outlives the race. */
export async function withDeadline<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const expired = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new AiDeadlineError()), Math.max(0, ms)); });
  try { return await Promise.race([promise, expired]); }
  finally { if (timer !== undefined) clearTimeout(timer); }
}
