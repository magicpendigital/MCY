// LC3 staff client (plans/active/2026-12-11-lc3-teacher-screens-code.md): the teacher's account deletion request on the Edge function
// `teacher-collaboration` and the Owner's queue on `owner-control-plane`. No UI and no network of its own: the caller passes `invoke`.
// Every answer is checked against supabase/functions/_shared/teacherDeletionContract.ts (the same checks the Edge runs) plus the
// request it answers (same id, same cohort); anything else is "unavailable", never guessed. Error codes are mapped to a small set of
// reasons here and never reach a screen raw. iOS 15 safe (INC-001 list, see the source scan in tests/teacher-deletion-client.test.mjs).
import {
  isDeletionChecklist, isDeletionContentList, isDeletionQueue, isDeletionRequestAnswer, isExecuteAnswer, isHideAnswer, isIntakeAnswer, isTeacherDeletionRead, isTransferAnswer,
  LEGACY_BLOCKER_KEYS, TEACHER_DELETION_CONFIRMATION, TEACHER_DELETION_LIMITS,
  type TeacherDeletionRefuseCode, type TeacherDeletionStatus,
} from "../../supabase/functions/_shared/teacherDeletionContract.ts";

export const TEACHER_DELETION_FUNCTION = "teacher-collaboration";
export type { TeacherDeletionRefuseCode, TeacherDeletionStatus };

export type DeletionRequest = {
  id: string;
  code: string;
  status: TeacherDeletionStatus;
  submittedAt: string;
  decidedAt: string | null;
  executedStep: number;
  revision: number;
  refuseReason: TeacherDeletionRefuseCode | null;
};
/** The Owner's view adds the teacher's public name and the internal step result (never shown to the teacher). */
export type OwnerDeletionRequest = DeletionRequest & { teacherName: string | null; lastError: string | null; refuseNote: string | null };
export type OwnCohort = { id: string; title: string; kind: "group" | "pt_1_1"; status: "open" | "active" | "finished" | "cancelled"; intakeOpen: boolean; revision: number; learners: number };
export type TeacherDeletionView = {
  request: DeletionRequest | null;
  blockers: { openCohorts: number; pendingProposals: number; other: number; total: number };
  cohorts: OwnCohort[];
  items: number;
  visibleItems: number;
};
export type DeletionCounts = {
  openCohorts: number; pendingProposals: number; openCohortLearners: number; cancelledCohorts: number; cancelledLearners: number;
  finishedCohorts: number; legacyTotal: number; blockers: number; items: number; visibleItems: number;
};
export type DeletionChecklist = { request: OwnerDeletionRequest; counts: DeletionCounts | null; blocked: boolean; needsLearnersNotified: boolean };
export type ExecuteResult = { kind: "done"; replayed: boolean; request: OwnerDeletionRequest }
  | { kind: "held"; reason: "blockers_remain" | "guard_refused" | "teacher_busy"; request: OwnerDeletionRequest; counts: DeletionCounts | null };

/** Why a call did not give a usable answer. The screens map each reason to fixed copy; no server code is ever shown. */
export type DeletionFailure =
  | "off"              // the Edge switch is off (or the function is not deployed)
  | "unavailable"      // 503, an unknown code, or an answer outside the contract
  | "network"          // nothing came back
  | "account_changed"  // the signed-in account changed while the call ran (Owner client): ignore the answer
  | "signed_out"       // 401
  | "forbidden"        // 403: not a teacher/Owner (any more), or not their content/class
  | "limit"            // 429: the 24-hour action limit
  | "stale"            // the request changed meanwhile (revision, withdrawn, approved by someone else)
  | "request_changed"  // LC3d content list only: the request itself left the state the list needs (not a moved cursor); reopen it
  | "busy"             // another change on the account at the same time, or a class that closed meanwhile
  | "no_open_request"  // hide/stop intake need a request waiting for the Owner
  | "blocked"          // approve/execute: blockers remain
  | "not_notified"     // approve: learners of a cancelled class must be confirmed as told
  | "code_mismatch"    // approve: the typed code is not this request's code
  | "not_found"
  | "invalid";         // refused before or by the server as malformed
export type Outcome<T> = { ok: true; value: T } | { ok: false; reason: DeletionFailure };

// content_list_changed (LC3d): the cursor no longer names a row of the list; the screen reloads from the first page.
const STALE = ["stale_revision", "request_not_open", "request_not_approved", "teacher_state_changed", "content_list_changed"];
const REQUEST_MOVED = ["request_not_open", "request_not_approved", "teacher_state_changed"];
const BUSY = ["teacher_busy", "cohort_closed", "cohort_intake_closed", "deletion_conflict"];
const FORBIDDEN = ["teacher_required", "owner_required", "staff_required", "account_blocked", "actor_required", "deletion_access_required",
  "content_access_required", "cohort_access_required", "owner_cannot_be_subject", "deletion_access_denied", "owner_access_required",
  "collaboration_access_denied"];
const NOT_FOUND = ["request_not_found", "cohort_not_found", "content_item_not_found", "teacher_not_found"];
const OFF = ["teacher_deletion_unavailable", "collaboration_unavailable"];

/** Maps one error code (and, for the teacher function, the HTTP status) to a reason. Unknown codes are "unavailable". */
export function deletionFailure(code: string, status?: number): DeletionFailure {
  if (code === "network" || status === 0) return "network";
  if (code === "stale") return "account_changed";
  if (code === "authentication_required" || status === 401) return "signed_out";
  if (code === "deletion_limit_reached" || status === 429) return "limit";
  if (OFF.indexOf(code) >= 0) return "off";
  if (STALE.indexOf(code) >= 0) return "stale";
  if (BUSY.indexOf(code) >= 0) return "busy";
  if (code === "no_open_request") return "no_open_request";
  if (code === "blockers_remain") return "blocked";
  if (code === "learners_not_notified") return "not_notified";
  if (code === "code_mismatch") return "code_mismatch";
  if (FORBIDDEN.indexOf(code) >= 0 || status === 403) return "forbidden";
  if (NOT_FOUND.indexOf(code) >= 0) return "not_found";
  if (code === "invalid_request" || code === "invalid_collaboration_request" || code === "invalid_transfer") return "invalid";
  return "unavailable";
}

const plain = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const fail = <T>(reason: DeletionFailure): Outcome<T> => ({ ok: false, reason });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const ITEM_ID = /^[a-z0-9_-]{1,80}$/;
const CODE = /^XOA-[0-9A-F]{6}$/;

function toRequest(v: Record<string, unknown>): DeletionRequest {
  return { id: v.id as string, code: v.request_code as string, status: v.status as TeacherDeletionStatus, submittedAt: v.submitted_at as string,
    decidedAt: v.decided_at as string | null, executedStep: v.executed_step as number, revision: v.revision as number,
    refuseReason: v.refuse_reason_code as TeacherDeletionRefuseCode | null };
}
function toOwnerRequest(v: Record<string, unknown>): OwnerDeletionRequest {
  const name = typeof v.teacher_name === "string" && v.teacher_name.trim() ? v.teacher_name.trim().slice(0, 120) : null;
  return { ...toRequest(v), teacherName: name, lastError: v.last_error_code as string | null, refuseNote: v.refuse_note as string | null };
}
function toCounts(v: Record<string, unknown>): DeletionCounts {
  return { openCohorts: v.open_cohorts as number, pendingProposals: v.pending_proposals as number, openCohortLearners: v.open_cohort_learners as number,
    cancelledCohorts: v.cancelled_cohorts as number, cancelledLearners: v.cancelled_learners as number, finishedCohorts: v.finished_cohorts as number,
    legacyTotal: v.legacy_total as number, blockers: v.blockers as number, items: v.items as number, visibleItems: v.visible_items as number };
}

// ---- teacher: teacher-collaboration, body {action, payload} with snake_case fields; a 200 answer is {result: body} -------------
export type DeletionInvoke = (body: { action: string; payload: Record<string, unknown> }) => Promise<{ status: number; body: unknown }>;

async function teacherCall(invoke: DeletionInvoke, action: string, payload: Record<string, unknown>): Promise<Outcome<unknown>> {
  let answer: { status: number; body: unknown };
  try { answer = await invoke({ action, payload }); } catch { return fail("network"); }
  if (answer.status === 200) return plain(answer.body) && "result" in answer.body ? { ok: true, value: answer.body.result } : fail("unavailable");
  const code = plain(answer.body) && typeof answer.body.error === "string" ? answer.body.error : "";
  return fail(deletionFailure(code, answer.status));
}

/** Parses the teacher's read (one request at most, own classes, numbers only). */
export function parseTeacherDeletionRead(v: unknown): TeacherDeletionView | null {
  if (!isTeacherDeletionRead(v) || !plain(v)) return null;
  const b = v.blockers as Record<string, number>;
  return {
    request: plain(v.request) ? toRequest(v.request) : null,
    blockers: { openCohorts: b.open_cohorts, pendingProposals: b.pending_proposals, other: b.other, total: b.total },
    cohorts: (v.cohorts as Record<string, unknown>[]).map(c => ({ id: c.id as string, title: (c.title as string).trim() || "—", kind: c.kind as OwnCohort["kind"],
      status: c.status as OwnCohort["status"], intakeOpen: c.intake_open as boolean, revision: c.revision as number, learners: c.learners as number })),
    items: v.items as number,
    visibleItems: v.visible_items as number,
  };
}

export async function readTeacherDeletion(invoke: DeletionInvoke): Promise<Outcome<TeacherDeletionView>> {
  const res = await teacherCall(invoke, "teacher_deletion_read", {});
  if (!res.ok) return res;
  const view = parseTeacherDeletionRead(res.value);
  return view ? { ok: true, value: view } : fail("unavailable");
}

function requestAnswer(value: unknown, owner: boolean, expectId?: string): Outcome<Record<string, unknown>> {
  if (!isDeletionRequestAnswer(value, owner) || !plain(value) || !plain(value.request)) return fail("unavailable");
  if (expectId !== undefined && value.request.id !== expectId) return fail("unavailable");
  return { ok: true, value: value.request };
}

/** The screen has already checked the typed word; the server only accepts the fixed confirmation constant. */
export async function submitTeacherDeletion(invoke: DeletionInvoke): Promise<Outcome<DeletionRequest>> {
  const res = await teacherCall(invoke, "teacher_deletion_submit", { confirmation: TEACHER_DELETION_CONFIRMATION });
  if (!res.ok) return res;
  const req = requestAnswer(res.value, false);
  if (!req.ok) return req;
  const request = toRequest(req.value);
  return request.status === "submitted" ? { ok: true, value: request } : fail("unavailable");
}

export async function withdrawTeacherDeletion(invoke: DeletionInvoke, request: Pick<DeletionRequest, "id" | "revision">): Promise<Outcome<DeletionRequest>> {
  if (!UUID.test(request.id)) return fail("invalid");
  const res = await teacherCall(invoke, "teacher_deletion_withdraw", { request_id: request.id, expected_revision: request.revision });
  if (!res.ok) return res;
  const req = requestAnswer(res.value, false, request.id);
  if (!req.ok) return req;
  const next = toRequest(req.value);
  return next.status === "withdrawn" ? { ok: true, value: next } : fail("unavailable");
}

/** 1–100 distinct item ids of the shape the server accepts, or null (then nothing is sent). */
export function validItemIds(ids: readonly string[]): boolean {
  if (ids.length < 1 || ids.length > TEACHER_DELETION_LIMITS.itemIds) return false;
  const seen: Record<string, true> = {};
  for (const id of ids) {
    if (typeof id !== "string" || !ITEM_ID.test(id) || seen[id]) return false;
    seen[id] = true;
  }
  return true;
}

export async function hideOwnContent(invoke: DeletionInvoke, itemIds: readonly string[]): Promise<Outcome<{ hidden: number; alreadyHidden: number }>> {
  if (!validItemIds(itemIds)) return fail("invalid");
  const res = await teacherCall(invoke, "teacher_deletion_hide_content", { item_ids: itemIds.slice() });
  if (!res.ok) return res;
  const v = res.value;
  if (!isHideAnswer(v) || !plain(v) || (v.hidden as number) + (v.already_hidden as number) !== itemIds.length) return fail("unavailable");
  return { ok: true, value: { hidden: v.hidden as number, alreadyHidden: v.already_hidden as number } };
}

export async function stopCohortIntake(invoke: DeletionInvoke, cohortId: string): Promise<Outcome<{ cohortId: string; revision: number }>> {
  if (!UUID.test(cohortId)) return fail("invalid");
  const res = await teacherCall(invoke, "teacher_deletion_stop_intake", { cohort_id: cohortId });
  if (!res.ok) return res;
  const v = res.value;
  if (!isIntakeAnswer(v, false) || !plain(v) || v.cohort_id !== cohortId) return fail("unavailable");
  return { ok: true, value: { cohortId, revision: v.revision as number } };
}

/** The teacher's own item ids from owner-control-plane `list_content` (the server lists only the caller's items for a teacher).
 * Anything but a teacher answer of the expected shape is null; rows of another author kind or a malformed id are skipped. */
export function ownTeacherItemIds(data: unknown): string[] | null {
  if (!plain(data) || data.role !== "teacher" || !Array.isArray(data.items)) return null;
  const out: string[] = [];
  for (const row of data.items) {
    if (plain(row) && row.author_kind === "teacher" && typeof row.item_id === "string" && ITEM_ID.test(row.item_id) && out.indexOf(row.item_id) < 0) out.push(row.item_id);
  }
  return out;
}

/** Splits ids into server-sized batches (100 each). */
export function itemBatches(ids: readonly string[]): string[][] {
  const out: string[][] = [];
  for (let i = 0; i < ids.length; i += TEACHER_DELETION_LIMITS.itemIds) out.push(ids.slice(i, i + TEACHER_DELETION_LIMITS.itemIds));
  return out;
}

/** Q2 (Owner 11/12): "XÓA", "xóa" and "XOA" all confirm; Unicode forms (composed or not) and surrounding spaces do not matter. */
export function confirmWordMatches(text: string): boolean {
  const word = text.normalize("NFC").trim().toUpperCase();
  return word === "XÓA" || word === "XOA";
}

// ---- Owner: owner-control-plane, body {action, ...camelCase}; answers come back directly ------------------------------------
/** Same shape as useControlPlane's invoke: code "" on success, "network", "stale" (account changed) or the server's error code. */
export type OwnerDeletionInvoke = (body: Record<string, unknown>) => Promise<{ data: unknown; code: string }>;

async function ownerCall(invoke: OwnerDeletionInvoke, body: Record<string, unknown>): Promise<Outcome<unknown>> {
  let answer: { data: unknown; code: string };
  try { answer = await invoke(body); } catch { return fail("network"); }
  if (answer.code) return fail(deletionFailure(answer.code));
  return { ok: true, value: answer.data };
}

export async function readDeletionQueue(invoke: OwnerDeletionInvoke): Promise<Outcome<OwnerDeletionRequest[]>> {
  const res = await ownerCall(invoke, { action: "teacher_deletion_queue" });
  if (!res.ok) return res;
  // An answer with no request list at all comes from a server without this action (older Edge), like a 400 invalid_request: "invalid".
  // A list that breaks the contract (extra or missing fields) stays "unavailable".
  if (!plain(res.value) || !Array.isArray(res.value.requests)) return fail("invalid");
  if (!isDeletionQueue(res.value)) return fail("unavailable");
  return { ok: true, value: (res.value.requests as Record<string, unknown>[]).map(toOwnerRequest) };
}

export async function readDeletionChecklist(invoke: OwnerDeletionInvoke, requestId: string): Promise<Outcome<DeletionChecklist>> {
  if (!UUID.test(requestId)) return fail("invalid");
  const res = await ownerCall(invoke, { action: "teacher_deletion_checklist", requestId });
  if (!res.ok) return res;
  const v = res.value;
  if (!isDeletionChecklist(v) || !plain(v) || !plain(v.request) || v.request.id !== requestId) return fail("unavailable");
  return { ok: true, value: { request: toOwnerRequest(v.request), counts: plain(v.counts) ? toCounts(v.counts) : null, blocked: v.blocked as boolean,
    needsLearnersNotified: v.needs_learners_notified as boolean } };
}

/** Mirror of the server's rule for the Owner's private note: optional, ≤ 300 characters after trimming, no <> or control characters. */
export function ownerNoteValid(note: string): boolean {
  const clean = note.replace(/\r\n/g, "\n").trim();
  return clean === "" || (Array.from(clean).length <= TEACHER_DELETION_LIMITS.noteMax && !/[<>\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(clean));
}

export async function refuseDeletion(invoke: OwnerDeletionInvoke, request: Pick<DeletionRequest, "id" | "revision">, reason: TeacherDeletionRefuseCode, note: string): Promise<Outcome<OwnerDeletionRequest>> {
  if (!UUID.test(request.id) || !ownerNoteValid(note)) return fail("invalid");
  const clean = note.replace(/\r\n/g, "\n").trim();
  const res = await ownerCall(invoke, { action: "teacher_deletion_refuse", requestId: request.id, reasonCode: reason, ...(clean ? { note: clean } : {}), expectedRevision: request.revision });
  if (!res.ok) return res;
  const req = requestAnswer(res.value, true, request.id);
  if (!req.ok) return req;
  const next = toOwnerRequest(req.value);
  return next.status === "refused" && next.refuseReason === reason ? { ok: true, value: next } : fail("unavailable");
}

/** The typed code must equal the request's own code (case-insensitive, spaces trimmed) before anything is sent. */
export function typedCodeMatches(typed: string, code: string): boolean {
  return CODE.test(code) && typed.trim().toUpperCase() === code;
}

export async function approveDeletion(invoke: OwnerDeletionInvoke, request: Pick<DeletionRequest, "id" | "revision" | "code">, typed: string, learnersNotified: boolean): Promise<Outcome<OwnerDeletionRequest>> {
  if (!UUID.test(request.id)) return fail("invalid");
  if (!typedCodeMatches(typed, request.code)) return fail("code_mismatch");
  const res = await ownerCall(invoke, { action: "teacher_deletion_approve", requestId: request.id, typedCode: request.code, learnersNotified, expectedRevision: request.revision });
  if (!res.ok) return res;
  const req = requestAnswer(res.value, true, request.id);
  if (!req.ok) return req;
  const next = toOwnerRequest(req.value);
  return next.status === "executing" || next.status === "done" ? { ok: true, value: next } : fail("unavailable");
}

export async function executeDeletion(invoke: OwnerDeletionInvoke, requestId: string): Promise<Outcome<ExecuteResult>> {
  if (!UUID.test(requestId)) return fail("invalid");
  const res = await ownerCall(invoke, { action: "teacher_deletion_execute", requestId });
  if (!res.ok) return res;
  // A finished deletion carries the Edge's best-effort learner-view flag (snapshotSynced) next to the database answer; it is not
  // part of the database contract, so it is set aside before the check and never shown.
  const raw = res.value;
  if (!plain(raw)) return fail("unavailable");
  const v: Record<string, unknown> = {};
  for (const key of Object.keys(raw)) if (key !== "snapshotSynced" || raw.ok !== true) v[key] = raw[key];
  if ("snapshotSynced" in raw && typeof raw.snapshotSynced !== "boolean") return fail("unavailable");
  if (!isExecuteAnswer(v) || !plain(v.request) || v.request.id !== requestId) return fail("unavailable");
  const request = toOwnerRequest(v.request);
  if (v.ok === true) return request.status === "done" ? { ok: true, value: { kind: "done", replayed: v.replayed === true, request } } : fail("unavailable");
  return { ok: true, value: { kind: "held", reason: v.error as "blockers_remain" | "guard_refused" | "teacher_busy", request, counts: plain(v.counts) ? toCounts(v.counts) : null } };
}

/** Number of legacy editorial record kinds the counts cover (shown as "9 loại"). */
export const LEGACY_KINDS = LEGACY_BLOCKER_KEYS.length;

// ---- LC3d (plan plans/active/2026-12-12-lc3d-backend-r3.md): the Owner's list of one teacher's content for a deletion request -------
// Read only, one page at a time (cursor = the last row's item id). The screen filters (Đang hiện / Đã ẩn) only after every page is in
// (readMoreDeletionContent); the counts come from `summary`. No account id, email or teacher name is in the answer (the contract refuses any).
export type ContentRowKind = "course_group" | "video_lesson" | "reading_unit";
export type ContentReviewDecision = "pending" | "approved" | "changes_requested" | "withdrawn";
export type DeletionContentRow = {
  itemId: string; kind: ContentRowKind; title: string;
  latestSeq: number | null; latestStatus: "draft" | "submitted" | null; latestDecision: ContentReviewDecision | null;
  approvedSeq: number | null; shownSeq: number | null; learnerVisible: boolean; visible: boolean;
  /** A course only: the teacher's own lessons in course order, and how many other lessons it holds (MCY or another teacher). */
  lessons?: DeletionContentRow[]; otherLessons?: number;
};
export type DeletionContentMoved = { itemId: string; kind: ContentRowKind; title: string; to: "mcy" | "teacher"; at: string };
export type DeletionContentSummary = { courses: number; lessons: number; readingUnits: number; visible: number; hidden: number; pendingReview: number; transferred: number };
/** `teacherId`: the leaving teacher's account id while the request is open (migration 20261212120000), null when closed or when the
 * server does not send it yet. For filtering the recipients only: never shown, never put in the page. */
export type DeletionContentPage = { open: boolean; teacherId: string | null; rows: DeletionContentRow[]; nextCursor: string | null; transferred: DeletionContentMoved[]; summary: DeletionContentSummary };

function toContentRow(v: Record<string, unknown>): DeletionContentRow {
  const row: DeletionContentRow = { itemId: v.item_id as string, kind: v.kind as ContentRowKind, title: (v.title as string).trim() || "—",
    latestSeq: v.latest_seq as number | null, latestStatus: v.latest_status as DeletionContentRow["latestStatus"],
    latestDecision: v.latest_decision as ContentReviewDecision | null, approvedSeq: v.approved_seq as number | null, shownSeq: v.shown_seq as number | null,
    learnerVisible: v.learner_visible as boolean, visible: v.visible as boolean };
  if (Array.isArray(v.lessons)) { row.lessons = (v.lessons as Record<string, unknown>[]).map(toContentRow); row.otherLessons = v.other_lessons as number; }
  return row;
}

/** One page of the list. `cursor` is null for the first page; `limit` 1..50 (absent = 20). A moved cursor answers "stale". */
export async function readDeletionContent(invoke: OwnerDeletionInvoke, requestId: string, cursor: string | null = null, limit?: number): Promise<Outcome<DeletionContentPage>> {
  if (!UUID.test(requestId) || (cursor !== null && !ITEM_ID.test(cursor))
    || (limit !== undefined && !(Number.isInteger(limit) && limit >= 1 && limit <= TEACHER_DELETION_LIMITS.contentPageMax))) return fail("invalid");
  let raw = "";
  const seen: OwnerDeletionInvoke = async body => { const a = await invoke(body); raw = a.code; return a; };
  const res = await ownerCall(seen, { action: "teacher_deletion_content_list", requestId, ...(cursor !== null ? { cursor } : {}), ...(limit !== undefined ? { limit } : {}) });
  // L5 (R3 review of the UI): a moved cursor (content_list_changed) is "stale" and the screen restarts the read; a request that was
  // withdrawn, refused, approved or whose teacher changed meanwhile is "request_changed" and gets its own copy (reopen the request).
  if (!res.ok) return res.reason === "stale" && REQUEST_MOVED.indexOf(raw) >= 0 ? fail("request_changed") : res;
  const v = res.value;
  if (!isDeletionContentList(v, cursor === null) || !plain(v) || v.request_id !== requestId) return fail("unavailable");
  const s = v.summary as Record<string, number>;
  return { ok: true, value: {
    open: v.open as boolean,
    teacherId: typeof v.teacher_id === "string" ? v.teacher_id : null,
    rows: (v.rows as Record<string, unknown>[]).map(toContentRow),
    nextCursor: v.next_cursor as string | null,
    transferred: (v.transferred as Record<string, unknown>[]).map(t => ({ itemId: t.item_id as string, kind: t.kind as ContentRowKind,
      title: (t.title as string).trim() || "—", to: t.to as "mcy" | "teacher", at: t.at as string })),
    summary: { courses: s.courses, lessons: s.lessons, readingUnits: s.reading_units, visible: s.visible, hidden: s.hidden, pendingReview: s.pending_review, transferred: s.transferred },
  } };
}

/**
 * LC3d L4 (plans/active/2026-12-12-lc3d-owner-content-ui.md): several pages read one after another, for a filter that must look at
 * every row and not only at the first page (R3 review M2a). Stops at the end of the list or once `maxRows` top-level rows are in;
 * `nextCursor` stays set when the cap stopped it, so the screen can say honestly that the list is not complete. A moved cursor is
 * "stale": the caller reloads from the start. Rows already loaded are passed in and kept (no row twice).
 */
export async function readMoreDeletionContent(invoke: OwnerDeletionInvoke, requestId: string, loaded: readonly DeletionContentRow[], cursor: string | null,
  maxRows: number, pageSize: number = TEACHER_DELETION_LIMITS.contentPageMax): Promise<Outcome<{ rows: DeletionContentRow[]; nextCursor: string | null; first: DeletionContentPage | null }>> {
  const rows = loaded.slice();
  const seen: Record<string, true> = {};
  for (const r of rows) seen[r.itemId] = true;
  let next = cursor;
  let first: DeletionContentPage | null = null;
  // At most one read per possible page: a server that keeps answering with a cursor cannot make this loop forever.
  for (let guard = 0; guard < Math.ceil(maxRows / pageSize) + 1; guard++) {
    if (rows.length >= maxRows) break;
    const page = await readDeletionContent(invoke, requestId, next, pageSize);
    if (!page.ok) return page;
    if (next === null) first = page.value;
    for (const r of page.value.rows) if (!seen[r.itemId]) { seen[r.itemId] = true; rows.push(r); }
    next = page.value.nextCursor;
    if (next === null) break;
  }
  return { ok: true, value: { rows, nextCursor: next, first } };
}

/** The same ids once each, in first-seen order (a lesson can sit in two courses of the same teacher: R3 review M2b). */
export function uniqueItemIds(ids: readonly string[]): string[] {
  const seen: Record<string, true> = {};
  const out: string[] = [];
  for (const id of ids) if (!seen[id]) { seen[id] = true; out.push(id); }
  return out;
}

/** Why a move did not go through: the shared reasons plus the two the screen names on its own (board LC3d frame 3, H). */
export type TransferFailure = DeletionFailure | "not_transferable" | "teacher_not_active";
/** `snapshotSynced` (optional): the Edge's best-effort learner-view rebuild after the last batch that moved something; false = the
 * move is done but learners may see it a little later; absent = nothing was moved or the runtime did not say. */
export type TransferOutcome =
  | { ok: true; moved: number; alreadyThere: number; batches: number; snapshotSynced?: boolean }
  /** `failedBatch` is 1-based (0 = nothing was sent); batches before it went through, the failed one changed nothing (all or nothing). */
  | { ok: false; reason: TransferFailure; failedBatch: number; batches: number; moved: number; alreadyThere: number; snapshotSynced?: boolean };

/**
 * Moves items to MCY (`toTeacherId` null) or to another active teacher: ids are de-duplicated, then sent in batches of at most 100,
 * one after another, stopping at the first batch that fails. Each server call is all or nothing. The caller must pass only ids read
 * from this request's list (the server does not check which teacher an item belongs to).
 */
export async function transferDeletionContent(invoke: OwnerDeletionInvoke, itemIds: readonly string[], toTeacherId: string | null): Promise<TransferOutcome> {
  const ids = uniqueItemIds(itemIds);
  const batches = itemBatches(ids);
  const none = (reason: TransferFailure): TransferOutcome => ({ ok: false, reason, failedBatch: 0, batches: batches.length, moved: 0, alreadyThere: 0 });
  if (ids.length === 0 || !ids.every(id => typeof id === "string" && ITEM_ID.test(id)) || (toTeacherId !== null && !UUID.test(toTeacherId))) return none("invalid");
  let moved = 0, alreadyThere = 0;
  let synced: boolean | null = null;
  const flag = () => (synced === null ? {} : { snapshotSynced: synced });
  for (let i = 0; i < batches.length; i++) {
    const batch = batches[i];
    const stop = (reason: TransferFailure): TransferOutcome => ({ ok: false, reason, failedBatch: i + 1, batches: batches.length, moved, alreadyThere, ...flag() });
    let answer: { data: unknown; code: string };
    try { answer = await invoke({ action: "teacher_deletion_content_transfer", itemIds: batch, toTeacherId }); } catch { return stop("network"); }
    if (answer.code === "content_kind_not_transferable") return stop("not_transferable");
    if (answer.code === "teacher_not_active") return stop("teacher_not_active");
    if (answer.code) return stop(deletionFailure(answer.code));
    const v = answer.data;
    if (!isTransferAnswer(v) || !plain(v) || (v.moved as number) + (v.already_there as number) !== batch.length
      || !(v.item_ids as string[]).every(id => batch.indexOf(id) >= 0)) return stop("unavailable");
    moved += v.moved as number;
    alreadyThere += v.already_there as number;
    // Each rebuild publishes everything moved so far, so the latest one that ran is the state learners get.
    if (typeof v.snapshotSynced === "boolean") synced = v.snapshotSynced;
  }
  return { ok: true, moved, alreadyThere, batches: batches.length, ...flag() };
}
