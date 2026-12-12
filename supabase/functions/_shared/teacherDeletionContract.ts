// LC3 backend (plan plans/active/2026-12-05-lc3-teacher-deletion-request.md; Owner approved the approach on 10/12/2026): a teacher
// with classes asks to delete their account, the Owner checks and approves. The names and answer shapes shared by the migration
// 20261210163215_teacher_deletion_requests.sql (applied to staging 10/12/2026), the Edge actions in teacherDeletion.ts and a later staff
// screen (the design canvas gate is not passed, so there is no UI yet). No imports, so Deno, Vite and the Node tests all load it;
// nothing here may use an API that iOS 15.0 Safari lacks (INC-001).
// - A teacher-side answer never holds the Owner's private note, the Owner's counts, a learner or a teacher name: isDeletionRequest
//   refuses any key outside its list, so a database mistake cannot leak it (the Edge then answers 503).

/** The exact text the teacher's confirmation must carry (the database checks it again). */
export const TEACHER_DELETION_CONFIRMATION = "REQUEST_ACCOUNT_DELETION";
export const TEACHER_DELETION_STATUSES = ["submitted", "executing", "done", "withdrawn", "refused"] as const;
export type TeacherDeletionStatus = typeof TEACHER_DELETION_STATUSES[number];
/** The fixed refusal reasons (same list as the table check and mcy_owner_teacher_deletion_refuse). */
export const TEACHER_DELETION_REFUSE_CODES = ["identity_unclear", "not_requested_by_teacher", "open_dispute", "duplicate", "other"] as const;
export type TeacherDeletionRefuseCode = typeof TEACHER_DELETION_REFUSE_CODES[number];
export const TEACHER_DELETION_LIMITS = { itemIds: 100, noteMax: 300, queueMax: 100, cohortsMax: 100, contentPageMax: 50, contentPageDefault: 20,
  courseLessonsMax: 100, transferredMax: 100 } as const;
export const LEGACY_BLOCKER_KEYS = ["editorial_ai_grants", "editorial_publication_events", "editorial_review_events", "editorial_versions",
  "session_alternatives", "session_publication_events", "session_review_events", "session_suitability_rules", "sessions"] as const;

/** Error names the Edge may answer for these actions, by HTTP status. Anything else becomes 503 deletion_unavailable. */
export const TEACHER_DELETION_ERRORS = {
  conflict: ["stale_revision", "request_not_open", "request_not_approved", "no_open_request", "cohort_closed", "blockers_remain", "learners_not_notified",
    "cohort_intake_closed", "teacher_not_found", "request_code_unavailable", "teacher_state_changed", "teacher_busy", "content_list_changed"],
  limit: ["deletion_limit_reached"],
  forbidden: ["teacher_required", "owner_required", "staff_required", "account_blocked", "actor_required", "deletion_access_required",
    "content_access_required", "cohort_access_required", "owner_cannot_be_subject"],
  notFound: ["request_not_found", "cohort_not_found", "content_item_not_found"],
  invalid: ["invalid_request", "code_mismatch", "invalid_transfer", "content_kind_not_transferable", "content_not_teacher_authored", "teacher_not_active"],
} as const;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}(:\d{2})?)$/;
const CODE = /^XOA-[0-9A-F]{6}$/;
const ITEM_ID = /^[a-z0-9_-]{1,80}$/;
const plain = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const orNull = (v: unknown, test: (x: unknown) => boolean) => v === null || test(v);
const int = (v: unknown, min: number, max: number) => typeof v === "number" && Number.isInteger(v) && v >= min && v <= max;
const uuid = (v: unknown) => typeof v === "string" && UUID.test(v);
const time = (v: unknown) => typeof v === "string" && TIME.test(v);
const oneOf = (list: readonly string[]) => (v: unknown) => typeof v === "string" && list.indexOf(v) >= 0;
const onlyKeys = (v: Record<string, unknown>, keys: readonly string[]) => Object.keys(v).every(k => keys.indexOf(k) >= 0);
const allKeys = (v: Record<string, unknown>, keys: readonly string[]) => keys.every(k => k in v);
const count = (v: unknown) => int(v, 0, 1_000_000);

// The teacher view never carries last_error_code (an internal failure code); only the Owner view does (R3 round 4, L1).
const BASE_KEYS = ["id", "request_code", "status", "submitted_at", "decided_at", "executed_step", "revision", "refuse_reason_code"] as const;
const OWNER_KEYS = [...BASE_KEYS, "last_error_code", "teacher_name", "refuse_note", "counts_at_approval"] as const;

/** One request as the database emits it for that view (extra keys allowed only where named, e.g. replayed). */
export function isDeletionRequest(v: unknown, owner: boolean): boolean {
  if (!plain(v) || !onlyKeys(v, owner ? OWNER_KEYS : BASE_KEYS) || !allKeys(v, owner ? OWNER_KEYS : BASE_KEYS)) return false;
  const base = uuid(v.id) && typeof v.request_code === "string" && CODE.test(v.request_code) && oneOf(TEACHER_DELETION_STATUSES)(v.status)
    && time(v.submitted_at) && orNull(v.decided_at, time) && int(v.executed_step, 0, 6)
    && int(v.revision, 1, 2147483647) && orNull(v.refuse_reason_code, oneOf(TEACHER_DELETION_REFUSE_CODES))
    && (v.status === "refused") === (v.refuse_reason_code !== null) && (v.status === "submitted") === (v.decided_at === null);
  if (!base) return false;
  if (!owner) return true;
  return orNull(v.last_error_code, x => typeof x === "string" && /^[a-z_]{1,60}$/.test(x)) && orNull(v.teacher_name, x => typeof x === "string" && x.length <= 10000) && orNull(v.refuse_note, x => typeof x === "string" && x.length <= TEACHER_DELETION_LIMITS.noteMax)
    && orNull(v.counts_at_approval, plain);
}

/** The counts the Owner checks before approving (private.mcy_td_counts). Round 5 (Owner 10/12): pending class proposals block too. */
const COUNT_KEYS = ["open_cohorts", "pending_proposals", "open_cohort_learners", "cancelled_cohorts", "cancelled_learners", "finished_cohorts", "legacy",
  "legacy_total", "blockers", "items", "visible_items"] as const;
export function isDeletionCounts(v: unknown): boolean {
  if (!plain(v) || !onlyKeys(v, COUNT_KEYS) || !allKeys(v, COUNT_KEYS)) return false;
  const legacy = v.legacy;
  return count(v.open_cohorts) && count(v.pending_proposals) && count(v.open_cohort_learners) && count(v.cancelled_cohorts) && count(v.cancelled_learners)
    && count(v.finished_cohorts) && plain(legacy) && onlyKeys(legacy, LEGACY_BLOCKER_KEYS) && allKeys(legacy, LEGACY_BLOCKER_KEYS) && LEGACY_BLOCKER_KEYS.every(k => count(legacy[k]))
    && count(v.legacy_total) && count(v.blockers) && v.blockers === (v.open_cohorts as number) + (v.pending_proposals as number) + (v.legacy_total as number)
    && count(v.items) && count(v.visible_items);
}

/** The answer of submit or withdraw (teacher view) and of approve, refuse or a replayed execute (owner view). */
export function isDeletionRequestAnswer(v: unknown, owner: boolean): boolean {
  return plain(v) && onlyKeys(v, ["ok", "replayed", "request"]) && v.ok === true && (!("replayed" in v) || v.replayed === true) && isDeletionRequest(v.request, owner);
}

/** mcy_teacher_deletion_request_read: the teacher's latest request (or none), their own classes with a head count, content counts and
 * what still blocks the deletion (numbers only: waiting or running classes, pending class proposals, other rows; total = their sum). */
const READ_KEYS = ["ok", "request", "blockers", "cohorts", "items", "visible_items"] as const;
const READ_BLOCKER_KEYS = ["open_cohorts", "pending_proposals", "other", "total"] as const;
export function isTeacherDeletionRead(v: unknown): boolean {
  if (!plain(v) || !onlyKeys(v, READ_KEYS) || !allKeys(v, READ_KEYS)) return false;
  const cohorts = v.cohorts;
  const b = v.blockers;
  return v.ok === true && orNull(v.request, x => isDeletionRequest(x, false))
    && plain(b) && onlyKeys(b, READ_BLOCKER_KEYS) && allKeys(b, READ_BLOCKER_KEYS) && READ_BLOCKER_KEYS.every(k => count(b[k]))
    && b.total === (b.open_cohorts as number) + (b.pending_proposals as number) + (b.other as number)
    && Array.isArray(cohorts) && cohorts.length <= TEACHER_DELETION_LIMITS.cohortsMax
    && cohorts.every(c => plain(c) && onlyKeys(c, ["id", "title", "kind", "status", "intake_open", "revision", "learners"])
      && allKeys(c, ["id", "title", "kind", "status", "intake_open", "revision", "learners"]) && uuid(c.id) && typeof c.title === "string" && c.title.length <= 1000
      && oneOf(["group", "pt_1_1"])(c.kind) && oneOf(["open", "active", "finished", "cancelled"])(c.status) && typeof c.intake_open === "boolean"
      && int(c.revision, 0, 2147483647) && count(c.learners)) && count(v.items) && count(v.visible_items);
}

export function isHideAnswer(v: unknown): boolean {
  return plain(v) && onlyKeys(v, ["ok", "hidden", "already_hidden", "snapshotSynced"]) && v.ok === true && int(v.hidden, 0, TEACHER_DELETION_LIMITS.itemIds)
    && int(v.already_hidden, 0, TEACHER_DELETION_LIMITS.itemIds) && (!("snapshotSynced" in v) || typeof v.snapshotSynced === "boolean");
}
/** stop_intake (teacher) and intake_set (Owner): the class, its intake flag and revision. */
export function isIntakeAnswer(v: unknown, wantOpen?: boolean): boolean {
  return plain(v) && onlyKeys(v, ["ok", "replayed", "cohort_id", "intake_open", "revision"]) && v.ok === true && (!("replayed" in v) || v.replayed === true)
    && uuid(v.cohort_id) && typeof v.intake_open === "boolean" && (wantOpen === undefined || v.intake_open === wantOpen) && int(v.revision, 1, 2147483647);
}
export function isDeletionQueue(v: unknown): boolean {
  return plain(v) && onlyKeys(v, ["ok", "requests"]) && v.ok === true && Array.isArray(v.requests) && v.requests.length <= TEACHER_DELETION_LIMITS.queueMax
    && v.requests.every(r => isDeletionRequest(r, true));
}
export function isDeletionChecklist(v: unknown): boolean {
  return plain(v) && onlyKeys(v, ["ok", "request", "counts", "blocked", "needs_learners_notified"]) && allKeys(v, ["ok", "request", "counts", "blocked", "needs_learners_notified"])
    && v.ok === true && isDeletionRequest(v.request, true) && orNull(v.counts, isDeletionCounts) && typeof v.blocked === "boolean" && typeof v.needs_learners_notified === "boolean";
}
/** execute: done (or replayed), or {ok:false, error:'blockers_remain'|'guard_refused'|'teacher_busy'} with the request still executing (the Owner may refuse it). */
export function isExecuteAnswer(v: unknown): boolean {
  if (!plain(v) || !onlyKeys(v, ["ok", "replayed", "request", "error", "counts"])) return false;
  if (v.ok === true) return (!("replayed" in v) || v.replayed === true) && isDeletionRequest(v.request, true) && !("error" in v) && !("counts" in v);
  return v.ok === false && (v.error === "blockers_remain" || v.error === "guard_refused" || v.error === "teacher_busy") && isDeletionRequest(v.request, true) && orNull("counts" in v ? v.counts : null, isDeletionCounts);
}
export function isTransferAnswer(v: unknown): boolean {
  return plain(v) && onlyKeys(v, ["ok", "moved", "already_there", "shares_closed", "item_ids", "snapshotSynced"]) && v.ok === true
    && int(v.moved, 0, TEACHER_DELETION_LIMITS.itemIds) && int(v.already_there, 0, TEACHER_DELETION_LIMITS.itemIds) && int(v.shares_closed, 0, 100000)
    && Array.isArray(v.item_ids) && v.item_ids.length <= TEACHER_DELETION_LIMITS.itemIds && v.item_ids.every(x => typeof x === "string" && ITEM_ID.test(x))
    && (!("snapshotSynced" in v) || typeof v.snapshotSynced === "boolean");
}

// ---- LC3d (plan plans/active/2026-12-12-lc3d-backend-r3.md; migration 20261211190055, applied 12/12): the Owner's list of one teacher's
// content for an open deletion request. Rows carry item ids, titles, kinds, version numbers, review decisions and switches only:
// never an email, a teacher name or another teacher's item (a course row counts those as other_lessons). The only account id is the
// optional top-level teacher_id of the leaving teacher (migration 20261212122817, applied to staging 12/12/2026; Owner-only, like teacher_roster).
export const CONTENT_ROW_KINDS = ["course_group", "video_lesson", "reading_unit"] as const;
const DECISIONS = ["pending", "approved", "changes_requested", "withdrawn"] as const;
const ROW_KEYS = ["item_id", "kind", "title", "latest_seq", "latest_status", "latest_decision", "approved_seq", "shown_seq", "learner_visible", "visible"] as const;
const COURSE_KEYS = [...ROW_KEYS, "lessons", "other_lessons"] as const;
const SUMMARY_KEYS = ["courses", "lessons", "reading_units", "visible", "hidden", "pending_review", "transferred"] as const;
const LIST_KEYS = ["ok", "request_id", "open", "rows", "next_cursor", "transferred", "summary"] as const;
/** LC3d C (migration 20261212122817, applied to staging 12/12/2026): the leaving teacher's account id, for the Owner screen to leave exactly that teacher
 * out of the recipients. Optional, so the answer of the applied function (without it) stays valid: absent = unknown. */
const LIST_OPTIONAL_KEYS = [...LIST_KEYS, "teacher_id"] as const;
const seq = (v: unknown) => int(v, 1, 2147483647);
const itemId = (v: unknown) => typeof v === "string" && ITEM_ID.test(v);
const title = (v: unknown) => typeof v === "string" && v.length <= 1000;

function isContentRow(v: unknown, child: boolean): boolean {
  if (!plain(v)) return false;
  const course = !child && v.kind === "course_group";
  const keys = course ? COURSE_KEYS : ROW_KEYS;
  if (!onlyKeys(v, keys) || !allKeys(v, keys)) return false;
  const base = itemId(v.item_id) && (child ? v.kind === "video_lesson" : oneOf(CONTENT_ROW_KINDS)(v.kind)) && title(v.title)
    // An item without any version (not expected) reads latest_seq and latest_status null; then nothing is approved or shown.
    && (v.latest_seq === null ? v.latest_status === null && v.latest_decision === null && v.approved_seq === null && v.shown_seq === null
      : seq(v.latest_seq) && oneOf(["draft", "submitted"])(v.latest_status))
    && orNull(v.latest_decision, oneOf(DECISIONS)) && orNull(v.approved_seq, seq) && orNull(v.shown_seq, seq)
    && typeof v.learner_visible === "boolean" && typeof v.visible === "boolean"
    && (v.approved_seq === null || (v.approved_seq as number) <= (v.latest_seq as number)) && (v.shown_seq === null || (v.shown_seq as number) <= (v.latest_seq as number))
    && v.learner_visible === (v.shown_seq !== null)
    && (!v.learner_visible || v.visible === true);
  if (!base || !course) return base;
  const lessons = v.lessons;
  return Array.isArray(lessons) && lessons.length <= TEACHER_DELETION_LIMITS.courseLessonsMax && lessons.every(l => isContentRow(l, true))
    && count(v.other_lessons);
}

/** mcy_owner_teacher_deletion_content: one page of rows (cursor = the last row's item id), the moved-away list on the first page only, counts. */
export function isDeletionContentList(v: unknown, firstPage = true): boolean {
  if (!plain(v) || !onlyKeys(v, LIST_OPTIONAL_KEYS) || !allKeys(v, LIST_KEYS) || v.ok !== true || !uuid(v.request_id) || typeof v.open !== "boolean") return false;
  // teacher_id: a uuid while the request is open, null once it is closed (strict; never a name, never another shape).
  if ("teacher_id" in v && !(v.open ? uuid(v.teacher_id) : v.teacher_id === null)) return false;
  const rows = v.rows, moved = v.transferred, sum = v.summary;
  if (!Array.isArray(rows) || rows.length > TEACHER_DELETION_LIMITS.contentPageMax || !rows.every(r => isContentRow(r, false))) return false;
  if (!orNull(v.next_cursor, itemId) || (v.next_cursor !== null && (rows.length === 0 || v.next_cursor !== (rows[rows.length - 1] as Record<string, unknown>).item_id))) return false;
  if (!Array.isArray(moved) || moved.length > TEACHER_DELETION_LIMITS.transferredMax || (!firstPage && moved.length > 0)) return false;
  const movedOk = moved.every(t => plain(t) && onlyKeys(t, ["item_id", "kind", "title", "to", "at"]) && allKeys(t, ["item_id", "kind", "title", "to", "at"])
    && itemId(t.item_id) && oneOf(CONTENT_ROW_KINDS)(t.kind) && title(t.title) && oneOf(["mcy", "teacher"])(t.to) && time(t.at));
  if (!movedOk || !plain(sum) || !onlyKeys(sum, SUMMARY_KEYS) || !allKeys(sum, SUMMARY_KEYS) || !SUMMARY_KEYS.every(k => count(sum[k]))) return false;
  if (!v.open) return rows.length === 0 && moved.length === 0 && v.next_cursor === null;
  return (sum.visible as number) + (sum.hidden as number) === (sum.courses as number) + (sum.lessons as number) + (sum.reading_units as number);
}
