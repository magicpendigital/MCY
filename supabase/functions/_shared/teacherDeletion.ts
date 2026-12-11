// LC3 backend (plan plans/active/2026-12-05-lc3-teacher-deletion-request.md; Owner approved the approach on 10/12/2026): a teacher with
// classes asks to delete their account, the Owner checks and approves. Edge actions for the migration
// 20261210163215_teacher_deletion_requests.sql (not applied; not deployed). There is no screen yet (the design gate is not passed).
// - Off unless MCY_LIVE_TEACHER_DELETION_ENABLED is exactly "true" AND the LC0 Edge switch is open (MCY_LIVE_CLASSES_ENABLED on the
//   staging project). The Owner's actions and the teacher's are all behind the same pair, so the whole feature is one switch.
// - The actor always comes from the verified JWT; there is no teacher parameter anywhere (the subject of a request is the caller, or
//   the request id the Owner picked). Every RPC re-checks role, ownership, state and the limits in SQL.
// - Inputs are checked for shape and type before any RPC; unknown keys are refused. Answers are checked against
//   teacherDeletionContract.ts; only named error codes leave, anything else is 503 deletion_unavailable.
// - After the Owner's execute succeeds (or replays) the Edge empties the storage cleanup queues the account deletion filled and
//   rebuilds the learner snapshot. Those steps are best effort: a failure there never turns a finished deletion into an error, the
//   answer just says snapshotSynced:false and the queues keep the paths for the next sweep.
import { liveClassesOpen, type LiveResult, type LiveRpcError, type LiveServer } from "./liveClasses.ts";
import { republishSnapshot } from "./contentPublication.ts";
import { sweepPublicFiles } from "./teacherCertificatesPublic.ts";
import { sweepOwnerCertificateFiles } from "./teacherCertificates.ts";
import { sweep as sweepPortraitFiles } from "./teacherPortraits.ts";
import {
  isDeletionChecklist, isDeletionContentList, isDeletionQueue, isDeletionRequestAnswer, isExecuteAnswer, isHideAnswer, isIntakeAnswer, isTeacherDeletionRead,
  isTransferAnswer, TEACHER_DELETION_CONFIRMATION, TEACHER_DELETION_ERRORS, TEACHER_DELETION_LIMITS, TEACHER_DELETION_REFUSE_CODES,
} from "./teacherDeletionContract.ts";

type Env = (name: string) => string | undefined;
type Sweepable = Parameters<typeof sweepPublicFiles>[0];
type Snapshotable = Parameters<typeof republishSnapshot>[0];

/** True only when both the LC0 Edge switch (staging) and the deletion Edge switch are exactly "true". */
export function teacherDeletionOpen(env: Env): boolean {
  return liveClassesOpen(env) && env("MCY_LIVE_TEACHER_DELETION_ENABLED") === "true";
}
export const teacherDeletionUnavailable: LiveResult = { status: 404, body: { error: "teacher_deletion_unavailable" } };
const invalid: LiveResult = { status: 400, body: { error: "invalid_request" } };
const unavailable: LiveResult = { status: 503, body: { error: "deletion_unavailable" } };

const has = (list: readonly string[], value: string) => list.indexOf(value) >= 0;
/** Maps an RPC error to a public answer. Unknown codes (including a real 40001) are "unavailable", never a business conflict. */
export function teacherDeletionFailure(error: LiveRpcError): LiveResult {
  const code = error?.code, message = error?.message ?? "";
  if (code === "PT409") return { status: 409, body: { error: has(TEACHER_DELETION_ERRORS.conflict, message) ? message : "deletion_conflict" } };
  if (code === "PT429") return { status: 429, body: { error: has(TEACHER_DELETION_ERRORS.limit, message) ? message : "deletion_limit_reached" } };
  if (code === "42501") return { status: 403, body: { error: has(TEACHER_DELETION_ERRORS.forbidden, message) ? message : "deletion_access_denied" } };
  if (code === "22023") {
    if (has(TEACHER_DELETION_ERRORS.notFound, message)) return { status: 404, body: { error: message } };
    return { status: 400, body: { error: has(TEACHER_DELETION_ERRORS.invalid, message) ? message : "invalid_request" } };
  }
  return unavailable;
}

// ---- input readers (throw Invalid -> 400 before any RPC) ------------------------------------------------------------------
class Invalid extends Error {}
const fail = (): never => { throw new Invalid(); };
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const itemPattern = /^[a-z0-9_-]{1,80}$/;
const codePattern = /^XOA-[0-9A-F]{6}$/;
const absent = (v: unknown) => v === undefined || v === null;

function id(v: unknown, optional = false): string | null {
  if (absent(v)) return optional ? null : fail();
  return typeof v === "string" && uuidPattern.test(v) ? v.toLowerCase() : fail();
}
/** LC3d paging: an optional cursor (the last item id of the previous page) and an optional page size 1..50 (absent = 20). */
function cursor(v: unknown): string | null {
  if (absent(v)) return null;
  return typeof v === "string" && itemPattern.test(v) ? v : fail();
}
function pageSize(v: unknown): number | null {
  if (absent(v)) return null;
  return typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= TEACHER_DELETION_LIMITS.contentPageMax ? v : fail();
}
function revision(v: unknown): number {
  return typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= 2147483647 ? v : fail();
}
function flag(v: unknown): boolean {
  return typeof v === "boolean" ? v : fail();
}
function itemIds(v: unknown): string[] {
  if (!Array.isArray(v) || v.length < 1 || v.length > TEACHER_DELETION_LIMITS.itemIds) return fail();
  const out: string[] = [];
  for (const x of v) {
    if (typeof x !== "string" || !itemPattern.test(x) || out.indexOf(x) >= 0) return fail();
    out.push(x);
  }
  return out;
}
/** The Owner's private note: optional, at most 300 characters after trimming, no angle brackets or control characters. */
function ownerNote(v: unknown): string | null {
  if (absent(v)) return null;
  if (typeof v !== "string" || v.length > 2000) return fail();
  const clean = v.replace(/\r\n/g, "\n").trim();
  if (clean === "") return null;
  return Array.from(clean).length <= TEACHER_DELETION_LIMITS.noteMax && !/[<>\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(clean) ? clean : fail();
}

// ---- operations ------------------------------------------------------------------------------------------------------
type View = "request_teacher" | "request_owner" | "read" | "hide" | "intake" | "queue" | "checklist" | "content" | "execute" | "transfer";
type Operation = { keys: string[]; rpc: string; actorParam: string; view: View; args(p: Record<string, unknown>): Record<string, unknown> };

const submit: Operation = {
  keys: ["confirmation"], rpc: "mcy_teacher_deletion_request_submit", actorParam: "p_actor", view: "request_teacher",
  args: p => ({ p_confirmation: p.confirmation === TEACHER_DELETION_CONFIRMATION ? p.confirmation : fail() }),
};
const withdraw: Operation = {
  keys: ["requestId", "expectedRevision"], rpc: "mcy_teacher_deletion_request_withdraw", actorParam: "p_actor", view: "request_teacher",
  args: p => ({ p_request_id: id(p.requestId), p_expected_revision: revision(p.expectedRevision) }),
};
const readOwn: Operation = {
  keys: [], rpc: "mcy_teacher_deletion_request_read", actorParam: "p_actor", view: "read", args: () => ({}),
};
const hide: Operation = {
  keys: ["itemIds"], rpc: "mcy_teacher_content_hide", actorParam: "p_actor", view: "hide", args: p => ({ p_item_ids: itemIds(p.itemIds) }),
};
const stopIntake: Operation = {
  keys: ["cohortId"], rpc: "mcy_teacher_live_cohort_stop_intake", actorParam: "p_actor", view: "intake", args: p => ({ p_cohort_id: id(p.cohortId) }),
};
const queue: Operation = {
  keys: [], rpc: "mcy_owner_teacher_deletion_queue_read", actorParam: "p_actor", view: "queue", args: () => ({}),
};
const checklist: Operation = {
  keys: ["requestId"], rpc: "mcy_owner_teacher_deletion_checklist", actorParam: "p_actor", view: "checklist", args: p => ({ p_request_id: id(p.requestId) }),
};
// LC3d (migration 20261212090000, NOT APPLIED): the Owner's read-only list of one teacher's content for a deletion request. No quota (a read).
const contentList: Operation = {
  keys: ["requestId", "cursor", "limit"], rpc: "mcy_owner_teacher_deletion_content", actorParam: "p_actor", view: "content",
  args: p => ({ p_request_id: id(p.requestId), p_cursor: cursor(p.cursor), p_limit: pageSize(p.limit) }),
};
const refuse: Operation = {
  keys: ["requestId", "reasonCode", "note", "expectedRevision"], rpc: "mcy_owner_teacher_deletion_refuse", actorParam: "p_actor", view: "request_owner",
  args: p => ({ p_request_id: id(p.requestId), p_reason_code: typeof p.reasonCode === "string" && has(TEACHER_DELETION_REFUSE_CODES, p.reasonCode) ? p.reasonCode : fail(),
    p_note: ownerNote(p.note), p_expected_revision: revision(p.expectedRevision) }),
};
const approve: Operation = {
  keys: ["requestId", "typedCode", "learnersNotified", "expectedRevision"], rpc: "mcy_owner_teacher_deletion_approve", actorParam: "p_actor", view: "request_owner",
  args: p => ({ p_request_id: id(p.requestId), p_typed_code: typeof p.typedCode === "string" && codePattern.test(p.typedCode) ? p.typedCode : fail(),
    p_learners_notified: flag(p.learnersNotified), p_expected_revision: revision(p.expectedRevision) }),
};
const execute: Operation = {
  keys: ["requestId"], rpc: "mcy_owner_teacher_deletion_execute", actorParam: "p_actor", view: "execute", args: p => ({ p_request_id: id(p.requestId) }),
};
const transfer: Operation = {
  keys: ["itemIds", "toTeacherId"], rpc: "mcy_content_transfer_owner", actorParam: "p_actor_id", view: "transfer",
  args: p => ({ p_item_ids: itemIds(p.itemIds), p_to_teacher_id: id(p.toTeacherId, true) }),
};
const intakeSet: Operation = {
  keys: ["cohortId", "open", "expectedRevision"], rpc: "mcy_owner_live_cohort_intake_set", actorParam: "p_actor", view: "intake",
  args: p => ({ p_cohort_id: id(p.cohortId), p_open: flag(p.open), p_expected_revision: revision(p.expectedRevision) }),
};

function answerOk(view: View, data: unknown): boolean {
  switch (view) {
    case "request_teacher": return isDeletionRequestAnswer(data, false);
    case "request_owner": return isDeletionRequestAnswer(data, true);
    case "read": return isTeacherDeletionRead(data);
    case "hide": return isHideAnswer(data);
    case "intake": return isIntakeAnswer(data);
    case "queue": return isDeletionQueue(data);
    case "checklist": return isDeletionChecklist(data);
    case "content": return isDeletionContentList(data);
    case "execute": return isExecuteAnswer(data);
    default: return isTransferAnswer(data);
  }
}

/** The best-effort work after a finished deletion or a content change: files first (queued paths), then the learner snapshot. */
async function afterExecute(server: LiveServer, actor: string): Promise<{ snapshotSynced?: boolean }> {
  const full = server as unknown as Sweepable & Snapshotable;
  try { await sweepPortraitFiles(full, actor); } catch { /* stays queued */ }
  try { await sweepOwnerCertificateFiles(full, actor); } catch { /* stays queued */ }
  try { await sweepPublicFiles(full, actor); } catch { /* stays queued */ }
  const synced = await republishSnapshot(full, "mcy_content_snapshot", actor);
  return synced === undefined ? {} : { snapshotSynced: synced };
}

async function run(operation: Operation, payload: Record<string, unknown>, actor: string, server: LiveServer): Promise<LiveResult> {
  let args: Record<string, unknown>;
  try {
    args = operation.args(payload);
  } catch (error) {
    if (error instanceof Invalid) return invalid;
    throw error;
  }
  const { data, error } = await server.rpc(operation.rpc, { [operation.actorParam]: actor, ...args });
  if (error) return teacherDeletionFailure(error);
  if (!answerOk(operation.view, data)) return unavailable;
  // A later content page never carries the moved-away list (it belongs to the first page).
  // The answer must be about the request asked for.
  if (operation.view === "content" && ((args.p_cursor !== null && !isDeletionContentList(data, false))
    || (data as Record<string, unknown>).request_id !== args.p_request_id)) return unavailable;
  const body = data as Record<string, unknown>;
  // A finished deletion (also a replay: an earlier call may have stopped before the sweep) and a content move rebuild the learner view.
  if ((operation.view === "execute" && body.ok === true) || (operation.view === "transfer" && (body.moved as number) > 0)) {
    return { status: 200, body: { ...body, ...(await afterExecute(server, actor)) } };
  }
  // A teacher's hide changes what learners see; the teacher snapshot refresh is the teacher-callable rebuild.
  if (operation.view === "hide" && (body.hidden as number) > 0) {
    const synced = await republishSnapshot(server as unknown as Snapshotable, "mcy_teacher_snapshot_refresh", actor);
    return { status: 200, body: synced === undefined ? body : { ...body, snapshotSynced: synced } };
  }
  return { status: 200, body };
}

// ---- owner-control-plane (staff workspace): the Owner's actions, payload {action, ...camelCase fields} -----------------------
const staffOperations: Record<string, Operation> = {
  teacher_deletion_queue: queue, teacher_deletion_checklist: checklist, teacher_deletion_content_list: contentList, teacher_deletion_refuse: refuse, teacher_deletion_approve: approve,
  teacher_deletion_execute: execute, teacher_deletion_content_transfer: transfer, teacher_deletion_intake_set: intakeSet,
};
export const teacherDeletionStaffActions = Object.keys(staffOperations);

/** owner-control-plane: returns null for any other action so the next handler runs. */
export async function handleTeacherDeletionStaff(payload: Record<string, unknown>, actor: string, server: LiveServer, env: Env): Promise<LiveResult | null> {
  const action = payload.action;
  if (typeof action !== "string" || !Object.prototype.hasOwnProperty.call(staffOperations, action)) return null;
  if (!teacherDeletionOpen(env)) return teacherDeletionUnavailable;
  const operation = staffOperations[action];
  if (Object.keys(payload).some(key => key !== "action" && operation.keys.indexOf(key) < 0)) return invalid;
  return run(operation, payload, actor, server);
}

// ---- teacher-collaboration: body {action, payload} with snake_case fields; the teacher's five actions only -------------------
const teacherFields: Record<string, { operation: Operation; fields: Record<string, string> }> = {
  teacher_deletion_submit: { operation: submit, fields: { confirmation: "confirmation" } },
  teacher_deletion_withdraw: { operation: withdraw, fields: { request_id: "requestId", expected_revision: "expectedRevision" } },
  teacher_deletion_read: { operation: readOwn, fields: {} },
  teacher_deletion_hide_content: { operation: hide, fields: { item_ids: "itemIds" } },
  teacher_deletion_stop_intake: { operation: stopIntake, fields: { cohort_id: "cohortId" } },
};
export const teacherDeletionTeacherActions = Object.keys(teacherFields);

export async function handleTeacherDeletionTeacher(action: string, payload: Record<string, unknown>, actor: string, server: LiveServer, env: Env): Promise<LiveResult> {
  if (!Object.prototype.hasOwnProperty.call(teacherFields, action)) return invalid;
  if (!teacherDeletionOpen(env)) return teacherDeletionUnavailable;
  const { operation, fields } = teacherFields[action];
  const mapped: Record<string, unknown> = {};
  for (const key of Object.keys(payload)) {
    if (!Object.prototype.hasOwnProperty.call(fields, key)) return invalid;
    mapped[fields[key]] = payload[key];
  }
  return run(operation, mapped, actor, server);
}
