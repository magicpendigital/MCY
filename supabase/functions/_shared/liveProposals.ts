// LC2 part 2 (plan plans/active/2026-12-11-lc2-proposals-backend.md): teachers propose classes, the Owner opens or declines them.
// Edge actions for the LOCAL DRAFT migration 20261211000200_lc2_teacher_proposals.sql (not applied; not deployed).
// - Off unless MCY_LIVE_TEACHER_PROPOSALS_ENABLED is exactly "true" AND the LC0 Edge switch is open (MCY_LIVE_CLASSES_ENABLED on the
//   staging project). The DB switches (private.mcy_live_settings.enabled and .teacher_proposals_enabled, both default off) are
//   checked inside SQL; the Owner may read, decide and set the proposal switch while they are off.
// - The actor always comes from the verified JWT; there is no teacher parameter. Every RPC re-checks role, ownership, state, the
//   switches and the limits in SQL.
// - Inputs are checked for shape and type before any RPC; unknown keys are refused; teacher text is cleaned (cleanProposalText) and
//   length-checked here and again in SQL. Answers are checked against liveProposalsContract.ts; only named error codes leave.
import { liveClassesOpen, type LiveResult, type LiveRpcError, type LiveServer } from "./liveClasses.ts";
import {
  cleanProposalText, codePoints, hasLetterOrDigit, isLiveProposalAnswer, isLiveProposalSettings, isLiveProposalsRead, LIVE_PROPOSAL_DECLINE_CODES,
  LIVE_PROPOSAL_ERRORS, LIVE_PROPOSAL_KINDS, LIVE_PROPOSAL_LIMITS, LIVE_PROPOSAL_STATUSES,
} from "./liveProposalsContract.ts";

type Env = (name: string) => string | undefined;

/** True only when both the LC0 Edge switch (staging) and the proposal Edge switch are exactly "true". */
export function liveProposalsOpen(env: Env): boolean {
  return liveClassesOpen(env) && env("MCY_LIVE_TEACHER_PROPOSALS_ENABLED") === "true";
}
export const liveProposalsUnavailable: LiveResult = { status: 404, body: { error: "live_proposals_unavailable" } };
const invalid: LiveResult = { status: 400, body: { error: "invalid_request" } };
const unavailable: LiveResult = { status: 503, body: { error: "live_unavailable" } };

const has = (list: readonly string[], value: string) => list.indexOf(value) >= 0;
/** Maps an RPC error to a public answer. Unknown codes (including a real 40001) are "unavailable", never a business conflict.
 *  takesDate: only save sends a date, so only there may 22007/22008 mean bad input; elsewhere they stay 503. */
export function liveProposalFailure(error: LiveRpcError, takesDate = false): LiveResult {
  const code = error?.code, message = error?.message ?? "";
  if (code === "PT409") return { status: 409, body: { error: has(LIVE_PROPOSAL_ERRORS.conflict, message) ? message : "live_conflict" } };
  if (code === "PT429") return { status: 429, body: { error: has(LIVE_PROPOSAL_ERRORS.limit, message) ? message : "live_limit_reached" } };
  if (code === "42501") return { status: 403, body: { error: has(LIVE_PROPOSAL_ERRORS.forbidden, message) ? message : "live_access_denied" } };
  if (code === "22023") {
    if (has(LIVE_PROPOSAL_ERRORS.notFound, message)) return { status: 404, body: { error: message } };
    return { status: 400, body: { error: has(LIVE_PROPOSAL_ERRORS.invalid, message) ? message : "invalid_request" } };
  }
  // Backstop for a planned date the readers let through but Postgres refuses (invalid datetime format / field out of range).
  if (takesDate && (code === "22007" || code === "22008")) return invalid;
  return unavailable;
}

// ---- input readers (throw Invalid -> 400 before any RPC) ------------------------------------------------------------------
class Invalid extends Error {}
const fail = (): never => { throw new Invalid(); };
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const timePattern = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,6})?)?(Z|[+-](\d{2}):(\d{2}))$/;
const absent = (v: unknown) => v === undefined || v === null;

function id(v: unknown, optional = false): string | null {
  if (absent(v)) return optional ? null : fail();
  return typeof v === "string" && uuidPattern.test(v) ? v.toLowerCase() : fail();
}
function int(v: unknown, range: readonly [number, number], optional = false): number | null {
  if (absent(v)) return optional ? null : fail();
  return typeof v === "number" && Number.isInteger(v) && v >= range[0] && v <= range[1] ? v : fail();
}
function pick<T extends string>(v: unknown, list: readonly T[], optional = false): T | null {
  if (absent(v)) return optional ? null : fail();
  return typeof v === "string" && has(list, v) ? v as T : fail();
}
function flag(v: unknown): boolean {
  return typeof v === "boolean" ? v : fail();
}
/** Untrusted teacher text: raw size first, then cleaned, then the code-point limit. Returns '' when nothing is left. */
function teacherText(v: unknown, max: number, multiline: boolean): string {
  if (typeof v !== "string" || v.length > LIVE_PROPOSAL_LIMITS.rawTextMax || v.indexOf("\u0000") >= 0) return fail();
  const clean = cleanProposalText(v, multiline);
  return codePoints(clean) <= max ? clean : fail();
}
/** ISO 8601 with an offset. The calendar parts are rebuilt as a UTC date and must come back unchanged, so an impossible date
 *  (2027-02-30, 24:00, :60) is a 400 here and never reaches Postgres (which would raise 22008). */
function plannedAt(v: unknown): string | null {
  if (absent(v)) return null;
  const m = typeof v === "string" ? timePattern.exec(v) : null;
  if (!m) return fail();
  const [y, mo, d, h, mi, s] = [1, 2, 3, 4, 5, 6].map(i => Number(m[i] ?? "0"));
  const parts = new Date(0);
  parts.setUTCFullYear(y, mo - 1, d);
  parts.setUTCHours(h, mi, s, 0);
  if (y < 1 || parts.getUTCFullYear() !== y || parts.getUTCMonth() !== mo - 1 || parts.getUTCDate() !== d || parts.getUTCHours() !== h
    || parts.getUTCMinutes() !== mi || parts.getUTCSeconds() !== s || (m[7] !== "Z" && (Number(m[8]) > 14 || Number(m[9]) > 59))) return fail();
  const at = Date.parse(v as string);
  // Upper bound only: SQL decides "not in the past" with its own clock, and an edit may keep a stored date that has since passed.
  return !Number.isNaN(at) && at < Date.now() + LIVE_PROPOSAL_LIMITS.planAheadDays * 86_400_000 ? v as string : fail();
}
const revision = (v: unknown) => int(v, [0, 2147483647]);
const idempotencyKey = (v: unknown) => typeof v === "string" && /^[A-Za-z0-9_-]{8,100}$/.test(v) ? v : fail();

// ---- operations ------------------------------------------------------------------------------------------------------
type View = "teacher" | "owner" | "read" | "settings";
type Operation = { keys: string[]; rpc: string; view: View; args(p: Record<string, unknown>): Record<string, unknown> };

const save: Operation = {
  keys: ["proposalId", "kind", "title", "courseItemId", "note", "desiredSessions", "desiredCapacity", "plannedFirstSessionAt", "durationMinutes",
    "idempotencyKey", "expectedRevision"],
  rpc: "mcy_teacher_live_proposal_save",
  view: "teacher",
  args: p => {
    const proposal = id(p.proposalId, true);
    const kind = pick(p.kind, LIVE_PROPOSAL_KINDS);
    const title = teacherText(p.title, LIVE_PROPOSAL_LIMITS.titleMax, false);
    if (!hasLetterOrDigit(title)) fail();
    const capacity = int(p.desiredCapacity, LIVE_PROPOSAL_LIMITS.capacity, true);
    if (kind === "pt_1_1" && capacity !== null && capacity !== 1) fail();
    // New: an idempotency key and revision 0. Edit: no key; the note absent = keep, '' = remove.
    if ((proposal === null) === absent(p.idempotencyKey)) fail();
    const courseItemId = typeof p.courseItemId === "string" && /^[a-z0-9_-]{1,80}$/.test(p.courseItemId) ? p.courseItemId : fail();
    return { p_proposal_id: proposal, p_kind: kind, p_title: title, p_course_item_id: courseItemId,
      p_note: absent(p.note) ? null : teacherText(p.note, LIVE_PROPOSAL_LIMITS.noteMax, true),
      p_desired_sessions: int(p.desiredSessions, LIVE_PROPOSAL_LIMITS.sessions, true), p_desired_capacity: capacity,
      p_planned_first_session_at: plannedAt(p.plannedFirstSessionAt), p_duration_minutes: int(p.durationMinutes, LIVE_PROPOSAL_LIMITS.durationMinutes, true),
      p_idempotency_key: proposal === null ? idempotencyKey(p.idempotencyKey) : null, p_expected_revision: revision(p.expectedRevision) };
  },
};
const withdraw: Operation = {
  keys: ["proposalId", "expectedRevision"], rpc: "mcy_teacher_live_proposal_withdraw", view: "teacher",
  args: p => ({ p_proposal_id: id(p.proposalId), p_expected_revision: revision(p.expectedRevision) }),
};
const read: Operation = {
  keys: ["status"], rpc: "mcy_live_proposals_read", view: "read",
  args: p => ({ p_status: pick(p.status, LIVE_PROPOSAL_STATUSES, true) }),
};
const decide: Operation = {
  keys: ["proposalId", "decision", "reasonCode", "maxLearners", "paidSessions", "autoMaxDays", "expectedRevision"],
  rpc: "mcy_owner_live_proposal_decide", view: "owner",
  args: p => {
    const decision = pick(p.decision, ["open", "decline"] as const);
    const reason = pick(p.reasonCode, LIVE_PROPOSAL_DECLINE_CODES, true);
    const max = int(p.maxLearners, [1, 500], true), paid = int(p.paidSessions, [1, 200], true), days = int(p.autoMaxDays, [7, 400], true);
    if ((decision === "decline") !== (reason !== null) || (decision === "decline" && (max !== null || paid !== null || days !== null))) fail();
    return { p_proposal_id: id(p.proposalId), p_decision: decision, p_reason_code: reason, p_max_learners: max, p_paid_sessions: paid,
      p_auto_max_days: days, p_expected_revision: revision(p.expectedRevision) };
  },
};
const settings: Operation = {
  keys: ["enabled", "expectedRevision"], rpc: "mcy_owner_live_proposals_settings_set", view: "settings",
  args: p => ({ p_enabled: flag(p.enabled), p_expected_revision: revision(p.expectedRevision) }),
};

/** owner-control-plane (staff workspace: Owner and teachers), payload {action, ...camelCase fields}. */
const staffOperations: Record<string, Operation> = {
  live_proposal_save: save, live_proposal_withdraw: withdraw, live_proposals_read: read, live_proposal_decide: decide,
  live_proposals_settings_set: settings,
};
export const liveProposalStaffActions = Object.keys(staffOperations);

const answerOk = (view: View, data: unknown) =>
  view === "read" ? isLiveProposalsRead(data) : view === "settings" ? isLiveProposalSettings(data) : isLiveProposalAnswer(data, view);

async function run(operation: Operation, payload: Record<string, unknown>, actor: string, server: LiveServer): Promise<LiveResult> {
  let args: Record<string, unknown>;
  try {
    args = operation.args(payload);
  } catch (error) {
    if (error instanceof Invalid) return invalid;
    throw error;
  }
  const { data, error } = await server.rpc(operation.rpc, { p_actor: actor, ...args });
  if (error) return liveProposalFailure(error, operation === save);
  return answerOk(operation.view, data) ? { status: 200, body: data as Record<string, unknown> } : unavailable;
}

/** owner-control-plane: returns null for any other action so the next handler runs. */
export async function handleLiveProposalsStaff(payload: Record<string, unknown>, actor: string, server: LiveServer, env: Env): Promise<LiveResult | null> {
  const action = payload.action;
  if (typeof action !== "string" || !Object.prototype.hasOwnProperty.call(staffOperations, action)) return null;
  if (!liveProposalsOpen(env)) return liveProposalsUnavailable;
  const operation = staffOperations[action];
  if (Object.keys(payload).some(key => key !== "action" && operation.keys.indexOf(key) < 0)) return invalid;
  return run(operation, payload, actor, server);
}

// ---- teacher-collaboration: body {action, payload} with snake_case fields; the teacher's three actions only -----------------
const teacherFields: Record<string, { operation: Operation; fields: Record<string, string> }> = {
  live_proposal_save: { operation: save, fields: { proposal_id: "proposalId", kind: "kind", title: "title", course_item_id: "courseItemId",
    note: "note", desired_sessions: "desiredSessions", desired_capacity: "desiredCapacity", planned_first_session_at: "plannedFirstSessionAt",
    duration_minutes: "durationMinutes", idempotency_key: "idempotencyKey", expected_revision: "expectedRevision" } },
  live_proposal_withdraw: { operation: withdraw, fields: { proposal_id: "proposalId", expected_revision: "expectedRevision" } },
  live_proposals_read: { operation: read, fields: { status: "status" } },
};
export const liveProposalTeacherActions = Object.keys(teacherFields);

export async function handleLiveProposalsTeacher(action: string, payload: Record<string, unknown>, actor: string, server: LiveServer, env: Env): Promise<LiveResult> {
  if (!Object.prototype.hasOwnProperty.call(teacherFields, action)) return invalid;
  if (!liveProposalsOpen(env)) return liveProposalsUnavailable;
  const { operation, fields } = teacherFields[action];
  const mapped: Record<string, unknown> = {};
  for (const key of Object.keys(payload)) {
    if (!Object.prototype.hasOwnProperty.call(fields, key)) return invalid;
    mapped[fields[key]] = payload[key];
  }
  return run(operation, mapped, actor, server);
}
