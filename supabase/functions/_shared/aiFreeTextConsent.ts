// Learner consent for Chút layer 3b (plans/active/2026-12-05-ai-s9-layer3b.md): ONE short sentence the learner types may be
// sent to an AI provider, only to turn it into closed choices. Pure and import-free. No network, no storage, no log.
//
// A separate, optional purpose: it does not replace or change ai_processing (ai-processing-review-1.0) and nobody is asked
// again for an existing consent. Draft migration 20261205150000 (NOT APPLIED) adds the purpose and the service-only read.
// THE TEXT VERSION BELOW IS A PLACEHOLDER, NOT OWNER-APPROVED: there is no approved consent copy and no consent UI yet, so
// nobody can grant it and layer 3b stays off.

export const AI_FREE_TEXT_CONSENT_PURPOSE = "ai_free_text";
export const AI_FREE_TEXT_CONSENT_VERSION = "ai-free-text-review-1.0";

/** granted (current text) · stale (granted an older text) · withdrawn (revoked after a grant) · declined (revoked, never granted) · none. */
export type FreeTextConsentState = "granted" | "stale" | "withdrawn" | "declined" | "none";
export type FreeTextConsent = { state: FreeTextConsentState; at: string | null; policyVersion: string };

const STATES: readonly string[] = ["granted", "stale", "withdrawn", "declined", "none"];

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

/** The answer of the service-only RPC mcy_ai_read_free_text_consent_state; null when unreadable (fail closed). */
export function parseFreeTextConsentRow(raw: unknown): FreeTextConsent | null {
  const row = record(raw);
  const consent = record(row?.consent);
  if (!row || !consent) return null;
  // A text version other than the one this build would show is never treated as consent (fail closed).
  if (row.policy_version !== AI_FREE_TEXT_CONSENT_VERSION) return null;
  if (typeof consent.state !== "string" || !STATES.includes(consent.state)) return null;
  let at: string | null;
  if (consent.at === null || consent.at === undefined) at = null;
  else if (typeof consent.at === "string" && consent.at.length <= 64 && Number.isFinite(Date.parse(consent.at))) at = new Date(Date.parse(consent.at)).toISOString();
  else return null;
  if ((consent.state === "none") !== (at === null)) return null;
  return { state: consent.state as FreeTextConsentState, at, policyVersion: AI_FREE_TEXT_CONSENT_VERSION };
}
