// Learner consent for the Gemini free-tier test (Owner 5/12, board AI6 Bản A; plans/active/2026-12-05-ai-free-tier-consent.md).
// Pure and import-free: used by the Edge practice handler and by the learner client. No network, no storage, no log.
//
// A separate, optional purpose: it does not replace ai_processing (ai-processing-review-1.0). The server uses it only while
// Gemini is in free-tier test mode; without it Gemini is skipped and other providers or layer 1 answer.

export const AI_FREE_TIER_CONSENT_PURPOSE = "ai_free_tier_test";
export const AI_FREE_TIER_CONSENT_VERSION = "ai-free-tier-test-review-1.0";

/** on: Gemini free-tier test is current for this key and text; ended: it was, and has expired or been revoked; none: never. */
export type FreeTierTestMode = "on" | "ended" | "none";
/** granted (current text) · stale (granted an older text) · withdrawn (revoked after a grant) · declined (revoked, never granted) · none. */
export type FreeTierConsentState = "granted" | "stale" | "withdrawn" | "declined" | "none";
export type FreeTierTestState = {
  mode: FreeTierTestMode;
  /** ISO time (UTC, milliseconds, Z) the current test ends; only when mode is "on". */
  endsAt: string | null;
  /** ISO time the last test ended; only when mode is "ended". */
  endedAt: string | null;
  consent: { state: FreeTierConsentState; at: string | null };
  policyVersion: string;
};

const MODES: readonly string[] = ["on", "ended", "none"];
const CONSENT_STATES: readonly string[] = ["granted", "stale", "withdrawn", "declined", "none"];
const ISO_Z = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

/** Database time (any form Date understands) to ISO Z; null stays null; anything else is undefined (invalid). */
function databaseTime(value: unknown): string | null | undefined {
  if (value === null) return null;
  if (typeof value !== "string" || value.length > 64) return undefined;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? new Date(ms).toISOString() : undefined;
}

/** Strict wire time: exactly the ISO Z form this module writes (Safari on iOS 15 parses it); null stays null. */
function wireTime(value: unknown): string | null | undefined {
  if (value === null) return null;
  return typeof value === "string" && ISO_Z.test(value) && Number.isFinite(Date.parse(value)) ? value : undefined;
}

function build(mode: unknown, endsAt: string | null | undefined, endedAt: string | null | undefined, consentState: unknown, consentAt: string | null | undefined, policyVersion: unknown): FreeTierTestState | null {
  if (typeof mode !== "string" || !MODES.includes(mode) || typeof consentState !== "string" || !CONSENT_STATES.includes(consentState)) return null;
  if (endsAt === undefined || endedAt === undefined || consentAt === undefined) return null;
  // A text version other than the one this build shows is never asked for or shown (fail closed).
  if (policyVersion !== AI_FREE_TIER_CONSENT_VERSION) return null;
  if ((mode === "on") !== (endsAt !== null) || (mode === "ended") !== (endedAt !== null)) return null;
  if ((consentState === "none") !== (consentAt === null)) return null;
  return { mode: mode as FreeTierTestMode, endsAt, endedAt, consent: { state: consentState as FreeTierConsentState, at: consentAt }, policyVersion };
}

/** The answer of the service-only RPC mcy_ai_read_free_tier_test_state (snake_case); null when unreadable. */
export function parseFreeTierTestRow(raw: unknown): FreeTierTestState | null {
  const row = record(raw);
  const consent = record(row?.consent);
  if (!row || !consent) return null;
  return build(row.mode, databaseTime(row.ends_at), databaseTime(row.ended_at), consent.state, databaseTime(consent.at), row.policy_version);
}

/** The freeTierTest field of the practice capability answer (camelCase, strict ISO Z); null when absent or unreadable. */
export function parseFreeTierTestCapability(raw: unknown): FreeTierTestState | null {
  const value = record(raw);
  const consent = record(value?.consent);
  if (!value || !consent) return null;
  return build(value.mode, wireTime(value.endsAt), wireTime(value.endedAt), consent.state, wireTime(consent.at), value.policyVersion);
}
