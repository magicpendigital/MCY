// LC0 live classes (plan plans/active/2026-12-04-lc0-backend.md). Edge contract for migration
// 20261203141401_entitlements_and_cohorts.sql, applied to mcy-staging on 2026-12-03 (remote version 20261203141401).
// - The actor always comes from the verified JWT; every RPC re-checks role, ownership, state, the DB switch and quotas in SQL.
// - The env switch MCY_LIVE_CLASSES_ENABLED (default off) and the staging URL guard every action here; the DB switch
//   private.mcy_live_settings.enabled (default off) is checked inside SQL.
// - Inputs are checked for shape and type before any RPC; unknown keys are refused. Only named, reviewed error codes leave the
//   Edge; SQL messages and details never do.

export type LiveRpcError = { code?: string; message?: string } | null;
export type LiveServer = { rpc(name: string, args: Record<string, unknown>): PromiseLike<{ data: unknown; error: LiveRpcError }> };
export type LiveResult = { status: number; body: Record<string, unknown> };
type Env = (name: string) => string | undefined;

const STAGING_SUPABASE_URL = "https://mhumbczqrzutdnraafhs.supabase.co";

/** True only when the env switch is exactly "true" and the function runs against the staging project. */
export function liveClassesOpen(env: Env): boolean {
  return env("MCY_LIVE_CLASSES_ENABLED") === "true" && env("SUPABASE_URL")?.replace(/\/$/, "") === STAGING_SUPABASE_URL;
}
export const liveUnavailable: LiveResult = { status: 404, body: { error: "live_classes_unavailable" } };
const invalid: LiveResult = { status: 400, body: { error: "invalid_request" } };

/** Same list as private.mcy_live_reason_code_ok in the migration (tests/live-classes-migration-contract.test.mjs keeps them equal). */
export const liveReasonCodes = ["bank_transfer", "pilot_free", "gift", "extension", "schedule_change", "refund", "learner_request",
  "no_show", "correction", "other"] as const;

// ---- error mapping -------------------------------------------------------------------------------------------------------
const conflicts = new Set(["stale_revision", "cohort_closed", "cohort_over_capacity", "session_overlap", "idempotency_key_reused",
  "entitlement_exists", "cohort_full", "entitlement_revoked", "too_many_sessions", "teacher_notice_24h", "session_closed",
  "session_not_started", "cohort_intake_closed"]);
const limits = new Set(["entitlement_limit_reached", "link_limit_reached"]);
const forbidden = new Set(["owner_required", "staff_required", "feature_disabled", "account_blocked", "actor_required"]);
const notFound = new Set(["cohort_not_found", "session_not_found", "entitlement_not_found", "learner_not_found", "course_not_found"]);
const invalidNamed = new Set(["invalid_request", "pt_1_1_max_is_one", "teacher_not_active", "cohort_kind_fixed", "teacher_enrolled_in_cohort",
  "source_not_open", "invalid_period", "teacher_cannot_enroll_own_cohort", "schedule_required", "invalid_time", "reason_required",
  "paid_sessions_required", "auto_max_days_too_short"]);

/** Maps an RPC error to a public answer. Unknown codes (including a real 40001) are "unavailable", never a business conflict. */
export function liveFailure(error: LiveRpcError): LiveResult {
  const code = error?.code, message = error?.message ?? "";
  if (code === "PT409") {
    const name = conflicts.has(message) ? message : "live_conflict";
    // Rule (a) for adding or moving a session, and QC B-3 for a teacher's cancel: the app shows "24-hour notice rule, contact the
    // administrator".
    return { status: 409, body: name === "teacher_notice_24h" ? { error: name, notice_hours: 24 } : { error: name } };
  }
  if (code === "PT429") return { status: 429, body: { error: limits.has(message) ? message : "live_limit_reached" } };
  if (code === "42501") return { status: 403, body: { error: forbidden.has(message) ? message : "live_access_denied" } };
  if (code === "22023") {
    if (notFound.has(message)) return { status: 404, body: { error: message } };
    return { status: 400, body: { error: invalidNamed.has(message) ? message : "invalid_request" } };
  }
  return { status: 503, body: { error: "live_unavailable" } };
}

// ---- input readers (throw Invalid -> 400 before any RPC) ------------------------------------------------------------------
class Invalid extends Error {}
const fail = (): never => { throw new Invalid(); };
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const timePattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,6})?)?(Z|[+-]\d{2}:\d{2})$/;
const absent = (v: unknown) => v === undefined || v === null;

function id(v: unknown, optional = false): string | null {
  if (absent(v)) return optional ? null : fail();
  return typeof v === "string" && uuidPattern.test(v) ? v.toLowerCase() : fail();
}
function int(v: unknown, min: number, max: number, optional = false): number | null {
  if (absent(v)) return optional ? null : fail();
  return typeof v === "number" && Number.isInteger(v) && v >= min && v <= max ? v : fail();
}
function text(v: unknown, max: number, optional = false): string | null {
  if (absent(v)) return optional ? null : fail();
  return typeof v === "string" && v.length <= max && !/[\u0000]/.test(v) ? v : fail();
}
function time(v: unknown, optional = false): string | null {
  if (absent(v)) return optional ? null : fail();
  return typeof v === "string" && timePattern.test(v) && !Number.isNaN(Date.parse(v)) ? v : fail();
}
function flag(v: unknown): boolean {
  return typeof v === "boolean" ? v : fail();
}
function pick<T extends string>(v: unknown, list: readonly T[], optional = false): T | null {
  if (absent(v)) return optional ? null : fail();
  return typeof v === "string" && (list as readonly string[]).includes(v) ? v as T : fail();
}
const revision = (v: unknown) => int(v, 0, 2147483647);
const reasonCode = (v: unknown) => pick(v, liveReasonCodes);
const note = (v: unknown) => text(v, 300, true); // '' clears a kept note on update/revoke
function meetingUrl(v: unknown): string | null {
  const url = text(v, 500, true); // null = unchanged, '' = remove; SQL checks the dangerous forms again
  return url === null || url === "" || /^https:\/\/\S+$/i.test(url.trim()) ? url : fail();
}
function idempotencyKey(v: unknown): string {
  return typeof v === "string" && /^[A-Za-z0-9_-]{8,100}$/.test(v) ? v : fail();
}

// ---- operations ------------------------------------------------------------------------------------------------------
type Operation = { keys: string[]; rpc: string; args(p: Record<string, unknown>): Record<string, unknown> };

const grant: Operation = {
  keys: ["userId", "subjectKind", "subjectRef", "source", "validFrom", "validUntilMode", "validUntil", "reasonCode", "note", "idempotencyKey"],
  rpc: "mcy_owner_entitlement_grant",
  args: p => {
    const kind = pick(p.subjectKind, ["course", "cohort"] as const);
    const mode = pick(p.validUntilMode, ["auto", "date", "none"] as const);
    const until = time(p.validUntil, true);
    if ((mode === "date") !== (until !== null) || (mode === "auto" && kind !== "cohort")) fail();
    return { p_user_id: id(p.userId), p_subject_kind: kind, p_subject_ref: kind === "cohort" ? id(p.subjectRef) : text(p.subjectRef, 200),
      p_source: pick(p.source, ["owner_grant", "manual_transfer"] as const, true) ?? "owner_grant", p_valid_from: time(p.validFrom, true),
      p_valid_until_mode: mode, p_valid_until: until, p_reason_code: reasonCode(p.reasonCode), p_note: note(p.note),
      p_idempotency_key: idempotencyKey(p.idempotencyKey) };
  },
};
const update: Operation = {
  keys: ["entitlementId", "validUntilMode", "validUntil", "reasonCode", "note", "expectedRevision"],
  rpc: "mcy_owner_entitlement_update",
  args: p => {
    const mode = pick(p.validUntilMode, ["auto", "date", "none"] as const);
    const until = time(p.validUntil, true);
    if ((mode === "date") !== (until !== null)) fail();
    return { p_entitlement_id: id(p.entitlementId), p_valid_until_mode: mode, p_valid_until: until, p_reason_code: reasonCode(p.reasonCode),
      p_note: note(p.note), p_expected_revision: revision(p.expectedRevision) };
  },
};
const revoke: Operation = {
  keys: ["entitlementId", "reasonCode", "note", "expectedRevision"],
  rpc: "mcy_owner_entitlement_revoke",
  args: p => ({ p_entitlement_id: id(p.entitlementId), p_reason_code: reasonCode(p.reasonCode), p_note: note(p.note),
    p_expected_revision: revision(p.expectedRevision) }),
};
const meetingLink: Operation = { keys: ["sessionId"], rpc: "mcy_live_meeting_link", args: p => ({ p_session_id: id(p.sessionId) }) };

/** Staff workspace actions (owner-control-plane). Owner-only ones are refused for teachers inside SQL (owner_required). */
const staffOperations: Record<string, Operation> = {
  live_settings_set: {
    keys: ["enabled", "teacherSharingVersion", "linkOpenBeforeMinutes", "linkCloseAfterMinutes", "ownerGrantDailyLimit", "linkReadDailyLimit", "expectedRevision"],
    rpc: "mcy_owner_live_settings_set",
    args: p => ({ p_enabled: flag(p.enabled), p_teacher_sharing_version: text(p.teacherSharingVersion, 81, true),
      p_link_open_before_minutes: int(p.linkOpenBeforeMinutes, 0, 120, true), p_link_close_after_minutes: int(p.linkCloseAfterMinutes, 0, 240, true),
      p_owner_grant_daily_limit: int(p.ownerGrantDailyLimit, 1, 1000, true), p_link_read_daily_limit: int(p.linkReadDailyLimit, 1, 1000, true),
      p_expected_revision: revision(p.expectedRevision) }),
  },
  live_cohort_save: {
    // paidSessions (PT 1-1 only) and autoMaxDays are the Owner's limits on automatic end dates (rule c, QC B-2); null keeps them.
    keys: ["cohortId", "kind", "title", "teacherId", "maxLearners", "courseItemId", "paidSessions", "autoMaxDays", "status", "expectedRevision"],
    rpc: "mcy_owner_live_cohort_save",
    args: p => ({ p_cohort_id: id(p.cohortId, true), p_kind: pick(p.kind, ["pt_1_1", "group"] as const), p_title: text(p.title, 120),
      p_teacher_id: id(p.teacherId), p_max_learners: int(p.maxLearners, 1, 500, true), p_course_item_id: text(p.courseItemId, 200, true),
      p_paid_sessions: int(p.paidSessions, 1, 200, true), p_auto_max_days: int(p.autoMaxDays, 7, 400, true),
      p_status: pick(p.status, ["open", "active", "finished", "cancelled"] as const), p_expected_revision: revision(p.expectedRevision) }),
  },
  live_entitlement_grant: grant,
  live_entitlement_update: update,
  live_entitlement_revoke: revoke,
  live_entitlements_read: {
    keys: ["userId", "cohortId"], rpc: "mcy_owner_entitlements_read",
    args: p => ({ p_user_id: id(p.userId, true), p_cohort_id: id(p.cohortId, true) }),
  },
  live_audit_read: { keys: ["limit"], rpc: "mcy_owner_live_audit_read", args: p => ({ p_limit: int(p.limit, 1, 500, true) }) },
  live_session_save: {
    keys: ["sessionId", "cohortId", "startsAt", "durationMinutes", "meetingUrl", "reason", "expectedRevision"],
    rpc: "mcy_live_session_save",
    args: p => {
      const session = id(p.sessionId, true), cohort = id(p.cohortId, true);
      if (!session && !cohort) fail();
      return { p_session_id: session, p_cohort_id: cohort, p_starts_at: time(p.startsAt), p_duration_minutes: int(p.durationMinutes, 15, 240),
        p_meeting_url: meetingUrl(p.meetingUrl), p_reason: text(p.reason, 500, true), p_expected_revision: revision(p.expectedRevision) };
    },
  },
  live_session_set_status: {
    keys: ["sessionId", "status", "reason", "expectedRevision"], rpc: "mcy_live_session_set_status",
    args: p => ({ p_session_id: id(p.sessionId), p_status: pick(p.status, ["held", "cancelled"] as const), p_reason: text(p.reason, 500, true),
      p_expected_revision: revision(p.expectedRevision) }),
  },
  live_staff_read: { keys: [], rpc: "mcy_live_staff_read", args: () => ({}) },
  live_meeting_link: meetingLink,
};
export const liveStaffActions = Object.keys(staffOperations);

const plain = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

/**
 * The {ok:false} answer of mcy_live_meeting_link: its denied audit row is kept and counts toward the quota.
 * Over quota (QC G-2) is an answer too: 429 link_limit_reached, with at most one trace row per actor per 24 hours.
 */
function linkAnswer(data: unknown): LiveResult {
  if (!plain(data)) return liveFailure(null);
  if (data.ok === true) {
    if (typeof data.meeting_url !== "string" || !/^https:\/\//i.test(data.meeting_url)) return liveFailure(null);
    const { ok: _ok, ...link } = data;
    return { status: 200, body: link };
  }
  const named = ["meeting_link_not_allowed", "session_closed", "meeting_link_not_open", "meeting_link_closed", "meeting_link_missing",
    "link_limit_reached"];
  const error = typeof data.error === "string" && named.includes(data.error) ? data.error : "meeting_link_not_allowed";
  const body: Record<string, unknown> = { error };
  // Opening times only when the asker already has the session (they see the schedule anyway).
  if (error === "meeting_link_not_open" || error === "meeting_link_closed") {
    for (const key of ["session_id", "opens_at", "closes_at"]) if (key in data) body[key] = data[key];
  }
  return { status: error === "meeting_link_not_allowed" ? 403 : error === "link_limit_reached" ? 429 : 409, body };
}

async function run(operation: Operation, payload: Record<string, unknown>, actor: string, server: LiveServer): Promise<LiveResult> {
  let args: Record<string, unknown>;
  try {
    args = operation.args(payload);
  } catch (error) {
    if (error instanceof Invalid) return invalid;
    throw error;
  }
  const { data, error } = await server.rpc(operation.rpc, { p_actor: actor, ...args });
  if (error) return liveFailure(error);
  if (operation === meetingLink) return linkAnswer(data);
  return plain(data) ? { status: 200, body: data } : liveFailure(null);
}

/**
 * owner-control-plane: payload {action: "live_*", ...camelCase fields}. Returns null for any other action so the next handler runs.
 */
export async function handleLiveStaff(payload: Record<string, unknown>, actor: string, server: LiveServer, env: Env): Promise<LiveResult | null> {
  const action = payload.action;
  if (typeof action !== "string" || !Object.prototype.hasOwnProperty.call(staffOperations, action)) return null;
  if (!liveClassesOpen(env)) return liveUnavailable;
  const operation = staffOperations[action];
  if (Object.keys(payload).some(key => key !== "action" && !operation.keys.includes(key))) return invalid;
  return run(operation, payload, actor, server);
}

// ---- learner side (teacher-collaboration: body {action, payload} with snake_case fields) ---------------------------------
export const liveLearnerActions = ["live_my_entitlements", "live_meeting_link", "admin_enrollment"];
const enrollmentKeys: Record<string, string[]> = {
  grant: ["op", "learner_id", "cohort_id", "source", "valid_from", "valid_until_mode", "valid_until", "reason_code", "note", "idempotency_key"],
  extend: ["op", "enrollment_id", "valid_until_mode", "valid_until", "reason_code", "note", "expected_revision"],
  revoke: ["op", "enrollment_id", "reason_code", "note", "expected_revision"],
};

/**
 * teacher-collaboration actions backed by F0: the learner's own entitlements, the meeting link, and admin_enrollment, which is now
 * a cohort entitlement (no second enrolment table): op grant -> mcy_owner_entitlement_grant, extend -> _update, revoke -> _revoke.
 * The old candidate fields (teacher_id, learner_label, course_version_id, status, expected_generation) are refused.
 */
export async function handleLiveLearner(action: string, payload: Record<string, unknown>, actor: string, server: LiveServer): Promise<LiveResult> {
  if (action === "live_my_entitlements") {
    if (Object.keys(payload).length) return invalid;
    const { data, error } = await server.rpc("mcy_my_entitlements", { p_actor: actor });
    if (error) return liveFailure(error);
    return plain(data) ? { status: 200, body: data } : liveFailure(null);
  }
  if (action === "live_meeting_link") {
    if (Object.keys(payload).some(key => key !== "session_id")) return invalid;
    return run(meetingLink, { sessionId: payload.session_id }, actor, server);
  }
  if (action !== "admin_enrollment") return invalid;
  const op = typeof payload.op === "string" && Object.prototype.hasOwnProperty.call(enrollmentKeys, payload.op) ? payload.op : null;
  if (!op || Object.keys(payload).some(key => !enrollmentKeys[op].includes(key))) return invalid;
  const common = { validUntilMode: payload.valid_until_mode, validUntil: payload.valid_until, reasonCode: payload.reason_code, note: payload.note };
  if (op === "grant") {
    return run(grant, { ...common, userId: payload.learner_id, subjectKind: "cohort", subjectRef: payload.cohort_id, source: payload.source,
      validFrom: payload.valid_from, idempotencyKey: payload.idempotency_key }, actor, server);
  }
  if (op === "extend") {
    return run(update, { ...common, entitlementId: payload.enrollment_id, expectedRevision: payload.expected_revision }, actor, server);
  }
  return run(revoke, { entitlementId: payload.enrollment_id, reasonCode: payload.reason_code, note: payload.note,
    expectedRevision: payload.expected_revision }, actor, server);
}
