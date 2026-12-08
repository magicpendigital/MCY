// Early access programme (plans/active/2026-12-08-early-access-backend-1a.md, steps E1 + E2; Owner decisions 8/12).
// Shared contract of migration 20261208090000_early_access_programs.sql (LOCAL DRAFT, not applied anywhere), the Edge
// function `mcy-early-access` (learner), the owner-control-plane actions `early_access_*` (Owner) and the web client
// src/backend/earlyAccessClient.ts. Codes only: no user-facing copy lives here.

/** Closed list of features a programme may open (same list as the CHECK on private.mcy_programs.feature_key). */
export const EARLY_ACCESS_FEATURES = ["chut_assistant"] as const;
export type EarlyAccessFeature = typeof EARLY_ACCESS_FEATURES[number];

/** Learner actions of the Edge function `mcy-early-access` (body {action, ...}). */
export const EARLY_ACCESS_LEARNER_ACTIONS = ["status", "join", "withdraw", "leave_waitlist", "set_contact"] as const;
export type EarlyAccessLearnerAction = typeof EARLY_ACCESS_LEARNER_ACTIONS[number];

/** Owner actions of owner-control-plane (body {action, ...camelCase fields}). */
export const EARLY_ACCESS_OWNER_ACTIONS = [
  "early_access_list", "early_access_get", "early_access_create", "early_access_update", "early_access_add_capacity",
  "early_access_close", "early_access_reopen", "early_access_remove_member", "early_access_drop_from_waitlist",
  "early_access_admit_from_waitlist", "early_access_copy_contact",
] as const;
export type EarlyAccessOwnerAction = typeof EARLY_ACCESS_OWNER_ACTIONS[number];

/** Reasons the Owner may give for a removal (the database also accepts its own 'waitlist_dropped', set only by the drop action). */
export const EARLY_ACCESS_REMOVE_REASONS = ["not_participating", "conduct", "duplicate_account", "learner_request", "other"] as const;
export type EarlyAccessRemoveReason = typeof EARLY_ACCESS_REMOVE_REASONS[number];

export const EARLY_ACCESS_MEMBER_STATUSES = ["active", "waitlist", "withdrawn", "removed"] as const;
export type EarlyAccessMemberStatus = typeof EARLY_ACCESS_MEMBER_STATUSES[number];
/** What a learner sees of a programme: draft never reaches a learner. */
export const EARLY_ACCESS_PROGRAM_STATES = ["upcoming", "open", "ended", "closed"] as const;
export type EarlyAccessProgramState = typeof EARLY_ACCESS_PROGRAM_STATES[number];
export const EARLY_ACCESS_JOIN_RESULTS = ["active", "waitlist", "blocked", "withdrawn", "removed"] as const;
export const EARLY_ACCESS_LEAVE_RESULTS = ["none", "withdrawn", "removed"] as const;
export const EARLY_ACCESS_CONTACT_RESULTS = ["updated", "unchanged"] as const;

/** Limits repeated by the database (CHECKs and RPC guards). */
export const EARLY_ACCESS_LIMITS = {
  capacityMin: 1, capacityMax: 500, capacityDeltaMax: 499, windowMaxDays: 90, titleMax: 120, auditLimitMax: 200,
  keyPattern: /^[a-z0-9][a-z0-9-]{2,47}$/, consentVersionPattern: /^[a-z0-9][a-z0-9.-]{0,31}$/,
} as const;

/**
 * Every error code that may leave the Edge for this feature (HTTP status in the comment). Anything else from the database is
 * `unavailable` (503) for the learner and `early_access_unavailable` (503) for the Owner; SQL text never leaves the Edge.
 */
export const EARLY_ACCESS_ERRORS = {
  // 400 / 404
  invalid_request: 400, capacity_out_of_range: 400, program_window_invalid: 400, program_window_too_long: 400, closes_at_past: 400,
  reason_invalid: 400, program_not_found: 404, member_not_found: 404,
  // 401 / 403
  authentication_required: 401, email_not_confirmed: 403, owner_required: 403, account_blocked: 403, actor_required: 403,
  // 409 business conflicts (PT409)
  stale_revision: 409, program_key_taken: 409, program_closed: 409, program_has_members: 409, capacity_below_active: 409,
  program_not_open: 409, program_not_closed: 409, program_ended_create_new_wave: 409, member_not_live: 409,
  member_not_waitlisted: 409, waitlist_empty: 409, capacity_max: 409, idempotency_key_reused: 409, consent_version_mismatch: 409,
  membership_changed: 409, program_already_opened: 409, contact_not_allowed: 409, early_access_conflict: 409,
  // 429 limit (PT429): "Chép email", 200 per Owner per rolling 24 hours (migration 20261209090000_owner_contact_copy_audit.sql)
  contact_copy_rate_limited: 429,
  // 413 / 408 / 503
  request_too_large: 413, request_timeout: 408, unavailable: 503, early_access_unavailable: 503,
} as const;
export type EarlyAccessError = keyof typeof EARLY_ACCESS_ERRORS;

export type EarlyAccessRpcError = { code?: string; message?: string } | null;
export type EarlyAccessServer = {
  rpc(name: string, args: Record<string, unknown>): PromiseLike<{ data: unknown; error: EarlyAccessRpcError }>;
};
export type EarlyAccessResult = { status: number; body: Record<string, unknown> };

const named = (message: string | undefined, accepted: readonly string[]) => message !== undefined && accepted.includes(message);
const CONFLICTS = ["stale_revision", "program_key_taken", "program_closed", "program_has_members", "capacity_below_active", "program_not_open",
  "program_not_closed", "program_ended_create_new_wave", "member_not_live", "member_not_waitlisted", "waitlist_empty", "capacity_max",
  "idempotency_key_reused", "consent_version_mismatch", "membership_changed", "program_already_opened", "contact_not_allowed"];
const NOT_FOUND = ["program_not_found", "member_not_found"];
const INVALID = ["invalid_request", "capacity_out_of_range", "program_window_invalid", "program_window_too_long", "closes_at_past", "reason_invalid"];
const FORBIDDEN = ["email_not_confirmed", "owner_required", "account_blocked", "actor_required"];
const LIMITED = ["contact_copy_rate_limited"];

/**
 * Maps a database error to a public answer. PT409 -> 409 with a named code; PT429 -> 429 named (503 when unnamed);
 * 42501 -> 403 named (or 401 when unnamed); 22023 -> 404 / 400 named; anything else (including a real 40001 or 40P01) -> 503, never a business conflict (INC-002).
 */
export function earlyAccessFailure(error: EarlyAccessRpcError, unavailable: "unavailable" | "early_access_unavailable"): EarlyAccessResult {
  const code = error?.code, message = error?.message;
  if (code === "PT409") return { status: 409, body: { error: named(message, CONFLICTS) ? message as string : "early_access_conflict" } };
  if (code === "PT429") return named(message, LIMITED) ? { status: 429, body: { error: message as string } } : { status: 503, body: { error: unavailable } };
  if (code === "42501") {
    return named(message, FORBIDDEN) ? { status: 403, body: { error: message as string } } : { status: 401, body: { error: "authentication_required" } };
  }
  if (code === "22023") {
    if (named(message, NOT_FOUND)) return { status: 404, body: { error: message as string } };
    return { status: 400, body: { error: named(message, INVALID) ? message as string : "invalid_request" } };
  }
  return { status: 503, body: { error: unavailable } };
}

export const EARLY_ACCESS_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
