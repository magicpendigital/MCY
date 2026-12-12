import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  approveDeletion, confirmWordMatches, deletionFailure, executeDeletion, hideOwnContent, itemBatches, ownerNoteValid, ownTeacherItemIds,
  readDeletionChecklist, readDeletionContent, readDeletionQueue, readMoreDeletionContent, transferDeletionContent, uniqueItemIds, readTeacherDeletion, refuseDeletion, stopCohortIntake, submitTeacherDeletion, typedCodeMatches,
  validItemIds, withdrawTeacherDeletion,
} from "../src/backend/teacherDeletionClient.ts";
import { handleTeacherDeletionStaff, handleTeacherDeletionTeacher } from "../supabase/functions/_shared/teacherDeletion.ts";
import { LEGACY_BLOCKER_KEYS, TEACHER_DELETION_CONFIRMATION } from "../supabase/functions/_shared/teacherDeletionContract.ts";

// LC3 staff client (plans/active/2026-12-11-lc3-teacher-screens-code.md). Pure functions with an injected invoke; fictional data, no network.
// The round-trip tests run the real Edge handlers (supabase/functions/_shared/teacherDeletion.ts) over a fake rpc, so the client and the
// Edge agree on field names and answer shapes. This is not evidence of the SQL, RLS, JWT or staging.
const REQ = "3c000000-0000-4000-8000-0000000000a1";
const COHORT = "3c000000-0000-4000-8000-0000000000c1";
const ACTOR = "3c000000-0000-4000-8000-000000000001";
const T0 = "2026-12-02T08:00:00.123456+00:00";
const T1 = "2026-12-09T08:00:00+00:00";
const reqRow = (over = {}) => ({ id: REQ, request_code: "XOA-3F9A2C", status: "submitted", submitted_at: T0, decided_at: null, executed_step: 0,
  revision: 1, refuse_reason_code: null, ...over });
const ownerReq = (over = {}) => reqRow({ last_error_code: null, teacher_name: "Giảng viên A", refuse_note: null, counts_at_approval: null, ...over });
const legacy = Object.fromEntries(LEGACY_BLOCKER_KEYS.map(k => [k, 0]));
const counts = (over = {}) => ({ open_cohorts: 2, pending_proposals: 1, open_cohort_learners: 7, cancelled_cohorts: 1, cancelled_learners: 4, finished_cohorts: 0,
  legacy, legacy_total: 0, blockers: 3, items: 12, visible_items: 8, ...over });
const read = (over = {}) => ({ ok: true, request: reqRow(), blockers: { open_cohorts: 2, pending_proposals: 1, other: 0, total: 3 },
  cohorts: [{ id: COHORT, title: "Hơi thở và lưng nhẹ buổi tối · Đợt 2", kind: "group", status: "active", intake_open: true, revision: 2, learners: 6 }],
  items: 12, visible_items: 8, ...over });

const env = name => name === "SUPABASE_URL" ? "https://mhumbczqrzutdnraafhs.supabase.co" : name === "MCY_LIVE_CLASSES_ENABLED" || name === "MCY_LIVE_TEACHER_DELETION_ENABLED" ? "true" : undefined;
const offEnv = name => name === "MCY_LIVE_CLASSES_ENABLED" ? "true" : undefined;

/** A fake rpc server: each RPC name answers from the table (or a PostgREST-style error). */
function server(table) {
  const calls = [];
  return { calls, rpc: async (name, args) => { calls.push({ name, args }); const a = table[name]; return typeof a === "function" ? a(args) : a ?? { data: null, error: { code: "XX000", message: "boom" } }; } };
}
/** The teacher plane as the browser sees it: the Edge wraps a 200 answer as {result}. */
function teacherInvoke(table, e = env) {
  const s = server(table);
  const invoke = async ({ action, payload }) => {
    const r = await handleTeacherDeletionTeacher(action, payload, ACTOR, s, e);
    return r.status === 200 ? { status: 200, body: { result: r.body } } : { status: r.status, body: r.body };
  };
  return { invoke, calls: s.calls };
}
/** The Owner plane as useControlPlane reports it: data on success, else the error code. */
function ownerInvoke(table, e = env) {
  const s = server(table);
  const invoke = async body => {
    const r = await handleTeacherDeletionStaff(body, ACTOR, s, e);
    return r.status === 200 ? { data: r.body, code: "" } : { data: null, code: String(r.body.error) };
  };
  return { invoke, calls: s.calls };
}
const ok = data => ({ data, error: null });
const err = (code, message) => ({ data: null, error: { code, message } });
const TEACHER_D = "3c000000-0000-4000-8000-0000000000d1";

test("teacher read: request, blockers and own classes; nothing internal; bad shapes are unavailable", async () => {
  const { invoke, calls } = teacherInvoke({ mcy_teacher_deletion_request_read: ok(read()) });
  const r = await readTeacherDeletion(invoke);
  assert.equal(r.ok, true);
  assert.equal(r.value.request.code, "XOA-3F9A2C");
  assert.deepEqual(r.value.blockers, { openCohorts: 2, pendingProposals: 1, other: 0, total: 3 });
  assert.equal(r.value.cohorts[0].intakeOpen, true);
  assert.equal(r.value.visibleItems, 8);
  assert.equal(calls[0].name, "mcy_teacher_deletion_request_read");
  assert.equal("lastError" in r.value.request, false);
  // An internal code in the teacher's view is a contract break: the Edge refuses it, and the client would too.
  const leak = await readTeacherDeletion(teacherInvoke({ mcy_teacher_deletion_request_read: ok(read({ request: { ...reqRow(), last_error_code: "teacher_busy" } })) }).invoke);
  assert.deepEqual(leak, { ok: false, reason: "unavailable" });
  for (const body of [null, {}, { result: null }, { result: { ...read(), blockers: { open_cohorts: 1, pending_proposals: 0, other: 0, total: 3 } } }, { result: { ...read(), extra: 1 } }]) {
    assert.deepEqual(await readTeacherDeletion(async () => ({ status: 200, body })), { ok: false, reason: "unavailable" }, JSON.stringify(body));
  }
  assert.equal((await readTeacherDeletion(async () => ({ status: 200, body: { result: read({ request: null }) } }))).value.request, null);
});

test("teacher: the switch, the network, sign-out, quota and conflicts map to fixed reasons", async () => {
  assert.deepEqual(await readTeacherDeletion(teacherInvoke({}, offEnv).invoke), { ok: false, reason: "off" });
  assert.deepEqual(await readTeacherDeletion(async () => ({ status: 404, body: { error: "collaboration_unavailable" } })), { ok: false, reason: "off" });
  assert.deepEqual(await readTeacherDeletion(async () => ({ status: 0, body: null })), { ok: false, reason: "network" });
  assert.deepEqual(await readTeacherDeletion(async () => { throw new Error("offline"); }), { ok: false, reason: "network" });
  assert.deepEqual(await readTeacherDeletion(async () => ({ status: 401, body: { error: "authentication_required" } })), { ok: false, reason: "signed_out" });
  assert.deepEqual(await readTeacherDeletion(async () => ({ status: 403, body: { error: "teacher_required" } })), { ok: false, reason: "forbidden" });
  assert.deepEqual(await readTeacherDeletion(teacherInvoke({ mcy_teacher_deletion_request_read: err("XX000", "boom") }).invoke), { ok: false, reason: "unavailable" });
  const submit = table => submitTeacherDeletion(teacherInvoke(table).invoke);
  assert.deepEqual(await submit({ mcy_teacher_deletion_request_submit: err("PT429", "deletion_limit_reached") }), { ok: false, reason: "limit" });
  assert.deepEqual(await submit({ mcy_teacher_deletion_request_submit: err("PT409", "teacher_busy") }), { ok: false, reason: "busy" });
  assert.deepEqual(await submit({ mcy_teacher_deletion_request_submit: err("PT409", "something_new") }), { ok: false, reason: "busy" });
  assert.deepEqual(await submit({ mcy_teacher_deletion_request_submit: err("42501", "teacher_required") }), { ok: false, reason: "forbidden" });
});

test("submit sends only the fixed confirmation; a replayed open request comes back as is", async () => {
  const { invoke, calls } = teacherInvoke({ mcy_teacher_deletion_request_submit: ok({ ok: true, replayed: true, request: reqRow() }) });
  const r = await submitTeacherDeletion(invoke);
  assert.equal(r.ok, true);
  assert.equal(r.value.status, "submitted");
  assert.deepEqual(calls[0].args, { p_actor: ACTOR, p_confirmation: TEACHER_DELETION_CONFIRMATION });
  // A submit answer that is not "submitted" is not trusted.
  assert.deepEqual(await submitTeacherDeletion(teacherInvoke({ mcy_teacher_deletion_request_submit: ok({ ok: true, request: reqRow({ status: "withdrawn", decided_at: T1 }) }) }).invoke),
    { ok: false, reason: "unavailable" });
});

test("withdraw: revision is sent; stale and closed requests are 'stale'; the answer must be the same request, withdrawn", async () => {
  const { invoke, calls } = teacherInvoke({ mcy_teacher_deletion_request_withdraw: ok({ ok: true, request: reqRow({ status: "withdrawn", decided_at: T1, revision: 2 }) }) });
  const r = await withdrawTeacherDeletion(invoke, { id: REQ, revision: 1 });
  assert.equal(r.ok, true);
  assert.equal(r.value.status, "withdrawn");
  assert.deepEqual(calls[0].args, { p_actor: ACTOR, p_request_id: REQ, p_expected_revision: 1 });
  for (const message of ["stale_revision", "request_not_open"]) {
    assert.deepEqual(await withdrawTeacherDeletion(teacherInvoke({ mcy_teacher_deletion_request_withdraw: err("PT409", message) }).invoke, { id: REQ, revision: 1 }), { ok: false, reason: "stale" });
  }
  const other = { ...reqRow({ status: "withdrawn", decided_at: T1, revision: 2 }), id: "3c000000-0000-4000-8000-0000000000a2" };
  assert.deepEqual(await withdrawTeacherDeletion(teacherInvoke({ mcy_teacher_deletion_request_withdraw: ok({ ok: true, request: other }) }).invoke, { id: REQ, revision: 1 }), { ok: false, reason: "unavailable" });
  let called = false;
  assert.deepEqual(await withdrawTeacherDeletion(async () => { called = true; return { status: 200, body: null }; }, { id: "not-a-uuid", revision: 1 }), { ok: false, reason: "invalid" });
  assert.equal(called, false);
});

test("hide: 1-100 distinct ids, counts must add up; no open request is its own reason", async () => {
  const ids = ["video-a", "video-b", "video-c"];
  const { invoke, calls } = teacherInvoke({ mcy_teacher_content_hide: ok({ ok: true, hidden: 2, already_hidden: 1 }) });
  assert.deepEqual(await hideOwnContent(invoke, ids), { ok: true, value: { hidden: 2, alreadyHidden: 1 } });
  assert.deepEqual(calls[0].args, { p_actor: ACTOR, p_item_ids: ids });
  assert.deepEqual(await hideOwnContent(teacherInvoke({ mcy_teacher_content_hide: ok({ ok: true, hidden: 1, already_hidden: 1 }) }).invoke, ids), { ok: false, reason: "unavailable" });
  assert.deepEqual(await hideOwnContent(teacherInvoke({ mcy_teacher_content_hide: err("PT409", "no_open_request") }).invoke, ids), { ok: false, reason: "no_open_request" });
  assert.deepEqual(await hideOwnContent(teacherInvoke({ mcy_teacher_content_hide: err("42501", "content_access_required") }).invoke, ids), { ok: false, reason: "forbidden" });
  for (const bad of [[], ["A"], ["a", "a"], Array.from({ length: 101 }, (_, i) => `v${i}`), ["x".repeat(81)]]) {
    assert.equal(validItemIds(bad), false);
    assert.deepEqual(await hideOwnContent(async () => { throw new Error("must not call"); }, bad), { ok: false, reason: "invalid" });
  }
  const many = Array.from({ length: 230 }, (_, i) => `v${i}`);
  assert.deepEqual(itemBatches(many).map(b => b.length), [100, 100, 30]);
});

test("own item ids come only from a teacher's list_content answer, teacher-authored rows only", () => {
  const data = { role: "teacher", items: [{ item_id: "video-a", author_kind: "teacher" }, { item_id: "video-a", author_kind: "teacher" },
    { item_id: "mcy-1", author_kind: "mcy" }, { item_id: "BAD ID", author_kind: "teacher" }, { item_id: "read-b", author_kind: "teacher" }, null] };
  assert.deepEqual(ownTeacherItemIds(data), ["video-a", "read-b"]);
  assert.equal(ownTeacherItemIds({ role: "owner", items: [] }), null);
  assert.equal(ownTeacherItemIds({ role: "teacher" }), null);
  assert.equal(ownTeacherItemIds(null), null);
});

test("stop intake: own class id; the answer must be the same class with intake closed", async () => {
  const { invoke, calls } = teacherInvoke({ mcy_teacher_live_cohort_stop_intake: ok({ ok: true, cohort_id: COHORT, intake_open: false, revision: 3 }) });
  assert.deepEqual(await stopCohortIntake(invoke, COHORT), { ok: true, value: { cohortId: COHORT, revision: 3 } });
  assert.deepEqual(calls[0].args, { p_actor: ACTOR, p_cohort_id: COHORT });
  assert.deepEqual(await stopCohortIntake(teacherInvoke({ mcy_teacher_live_cohort_stop_intake: ok({ ok: true, cohort_id: COHORT, intake_open: true, revision: 3 }) }).invoke, COHORT), { ok: false, reason: "unavailable" });
  assert.deepEqual(await stopCohortIntake(teacherInvoke({ mcy_teacher_live_cohort_stop_intake: err("PT409", "cohort_closed") }).invoke, COHORT), { ok: false, reason: "busy" });
  assert.deepEqual(await stopCohortIntake(teacherInvoke({ mcy_teacher_live_cohort_stop_intake: err("22023", "cohort_not_found") }).invoke, COHORT), { ok: false, reason: "not_found" });
});

test("confirmation word: XÓA, xóa, XOA in any Unicode form; nothing else", () => {
  for (const w of ["XÓA", "xóa", "XOA", "xoa", " XÓA ", "XÓA", "xóa"]) assert.equal(confirmWordMatches(w), true, w);
  for (const w of ["", "XÓ", "XÓA!", "DELETE", "XÒA", "X O A"]) assert.equal(confirmWordMatches(w), false, w);
});

test("Owner queue and checklist: owner view parsed; internal step code only on the Owner side", async () => {
  const q = await readDeletionQueue(ownerInvoke({ mcy_owner_teacher_deletion_queue_read: ok({ ok: true, requests: [ownerReq(), ownerReq({ id: "3c000000-0000-4000-8000-0000000000a2", status: "executing", decided_at: T1, revision: 2, last_error_code: "teacher_busy" })] }) }).invoke);
  assert.equal(q.ok, true);
  assert.deepEqual(q.value.map(r => [r.status, r.teacherName, r.lastError]), [["submitted", "Giảng viên A", null], ["executing", "Giảng viên A", "teacher_busy"]]);
  assert.deepEqual(await readDeletionQueue(ownerInvoke({}, offEnv).invoke), { ok: false, reason: "off" });
  assert.deepEqual(await readDeletionQueue(async () => ({ data: null, code: "network" })), { ok: false, reason: "network" });
  assert.deepEqual(await readDeletionQueue(async () => ({ data: null, code: "stale" })), { ok: false, reason: "account_changed" });
  assert.deepEqual(await readDeletionQueue(async () => ({ data: { ok: true, requests: [reqRow()] }, code: "" })), { ok: false, reason: "unavailable" });
  // A server without the action (older Edge): a 400 invalid_request or an answer with no request list.
  assert.deepEqual(await readDeletionQueue(async () => ({ data: null, code: "invalid_request" })), { ok: false, reason: "invalid" });
  assert.deepEqual(await readDeletionQueue(async () => ({ data: { status: "sent" }, code: "" })), { ok: false, reason: "invalid" });
  const { invoke, calls } = ownerInvoke({ mcy_owner_teacher_deletion_checklist: ok({ ok: true, request: ownerReq(), counts: counts(), blocked: true, needs_learners_notified: true }) });
  const c = await readDeletionChecklist(invoke, REQ);
  assert.equal(c.ok, true);
  assert.equal(c.value.counts.blockers, 3);
  assert.equal(c.value.counts.cancelledLearners, 4);
  assert.equal(c.value.blocked, true);
  assert.deepEqual(calls[0].args, { p_actor: ACTOR, p_request_id: REQ });
});

test("refuse: reason, trimmed note (or none) and revision; a bad note is never sent", async () => {
  const done = args => ok({ ok: true, request: ownerReq({ status: "refused", decided_at: T1, revision: 2, refuse_reason_code: args.p_reason_code, refuse_note: args.p_note }) });
  const { invoke, calls } = ownerInvoke({ mcy_owner_teacher_deletion_refuse: done });
  const r = await refuseDeletion(invoke, { id: REQ, revision: 1 }, "identity_unclear", "  chờ xác nhận\r\nqua email  ");
  assert.equal(r.ok, true);
  assert.deepEqual(calls[0].args, { p_actor: ACTOR, p_request_id: REQ, p_reason_code: "identity_unclear", p_note: "chờ xác nhận\nqua email", p_expected_revision: 1 });
  const blank = ownerInvoke({ mcy_owner_teacher_deletion_refuse: done });
  await refuseDeletion(blank.invoke, { id: REQ, revision: 1 }, "other", "   ");
  assert.equal(blank.calls[0].args.p_note, null);
  for (const note of ["<b>x</b>", "a\u0007b", "ả".repeat(301)]) {
    assert.equal(ownerNoteValid(note), false);
    assert.deepEqual(await refuseDeletion(async () => { throw new Error("must not call"); }, { id: REQ, revision: 1 }, "other", note), { ok: false, reason: "invalid" });
  }
  assert.equal(ownerNoteValid("ả".repeat(300)), true);
  assert.deepEqual(await refuseDeletion(ownerInvoke({ mcy_owner_teacher_deletion_refuse: err("PT409", "stale_revision") }).invoke, { id: REQ, revision: 1 }, "other", ""), { ok: false, reason: "stale" });
  assert.deepEqual(await refuseDeletion(ownerInvoke({ mcy_owner_teacher_deletion_refuse: err("PT429", "deletion_limit_reached") }).invoke, { id: REQ, revision: 1 }, "other", ""), { ok: false, reason: "limit" });
});

test("approve: the typed code must match before sending; blockers and notice are their own reasons", async () => {
  const req = { id: REQ, revision: 1, code: "XOA-3F9A2C" };
  const { invoke, calls } = ownerInvoke({ mcy_owner_teacher_deletion_approve: ok({ ok: true, request: ownerReq({ status: "executing", decided_at: T1, revision: 2, counts_at_approval: counts() }) }) });
  const r = await approveDeletion(invoke, req, " xoa-3f9a2c ", true);
  assert.equal(r.ok, true);
  assert.equal(r.value.status, "executing");
  assert.deepEqual(calls[0].args, { p_actor: ACTOR, p_request_id: REQ, p_typed_code: "XOA-3F9A2C", p_learners_notified: true, p_expected_revision: 1 });
  assert.equal(typedCodeMatches("XOA-3F9A2D", "XOA-3F9A2C"), false);
  assert.deepEqual(await approveDeletion(async () => { throw new Error("must not call"); }, req, "XOA-000000", true), { ok: false, reason: "code_mismatch" });
  assert.deepEqual(await approveDeletion(ownerInvoke({ mcy_owner_teacher_deletion_approve: err("PT409", "blockers_remain") }).invoke, req, req.code, false), { ok: false, reason: "blocked" });
  assert.deepEqual(await approveDeletion(ownerInvoke({ mcy_owner_teacher_deletion_approve: err("PT409", "learners_not_notified") }).invoke, req, req.code, false), { ok: false, reason: "not_notified" });
  assert.deepEqual(await approveDeletion(ownerInvoke({ mcy_owner_teacher_deletion_approve: err("22023", "code_mismatch") }).invoke, req, req.code, false), { ok: false, reason: "code_mismatch" });
});

test("execute: done, replayed, or held with a reason; the Edge's snapshot flag is accepted but not trusted as data", async () => {
  const doneReq = ownerReq({ status: "done", decided_at: T1, executed_step: 6, revision: 3 });
  const done = await executeDeletion(ownerInvoke({ mcy_owner_teacher_deletion_execute: ok({ ok: true, request: doneReq }) }).invoke, REQ);
  assert.deepEqual([done.ok, done.value.kind, done.value.replayed], [true, "done", false]);
  const withFlag = await executeDeletion(async () => ({ data: { ok: true, replayed: true, request: doneReq, snapshotSynced: false }, code: "" }), REQ);
  assert.deepEqual([withFlag.ok, withFlag.value.kind, withFlag.value.replayed], [true, "done", true]);
  assert.deepEqual(await executeDeletion(async () => ({ data: { ok: true, request: doneReq, snapshotSynced: "x" }, code: "" }), REQ), { ok: false, reason: "unavailable" });
  const held = await executeDeletion(ownerInvoke({ mcy_owner_teacher_deletion_execute: ok({ ok: false, error: "teacher_busy", request: ownerReq({ status: "executing", decided_at: T1, revision: 2, last_error_code: "teacher_busy" }) }) }).invoke, REQ);
  assert.deepEqual([held.ok, held.value.kind, held.value.reason, held.value.counts], [true, "held", "teacher_busy", null]);
  const blocked = await executeDeletion(async () => ({ data: { ok: false, error: "blockers_remain", request: ownerReq({ status: "executing", decided_at: T1, revision: 2 }), counts: counts() }, code: "" }), REQ);
  assert.equal(blocked.value.counts.openCohorts, 2);
  assert.deepEqual(await executeDeletion(async () => ({ data: { ok: true, request: ownerReq({ status: "executing", decided_at: T1, revision: 2 }) }, code: "" }), REQ), { ok: false, reason: "unavailable" });
});

test("error mapping covers every name the Edge may send; unknown names are unavailable", () => {
  const expected = {
    stale_revision: "stale", request_not_open: "stale", request_not_approved: "stale", teacher_state_changed: "stale", teacher_busy: "busy",
    cohort_closed: "busy", cohort_intake_closed: "busy", deletion_conflict: "busy", no_open_request: "no_open_request", blockers_remain: "blocked",
    learners_not_notified: "not_notified", code_mismatch: "code_mismatch", content_list_changed: "stale", deletion_limit_reached: "limit", teacher_deletion_unavailable: "off",
    deletion_unavailable: "unavailable", request_not_found: "not_found", teacher_not_found: "not_found", invalid_request: "invalid", owner_required: "forbidden",
    deletion_access_denied: "forbidden", made_up_code: "unavailable", "": "unavailable",
  };
  for (const [code, reason] of Object.entries(expected)) assert.equal(deletionFailure(code), reason, code);
});

// LC3d (plan 2026-12-12-lc3d-backend-r3): the Owner's content list, through the real Edge handler.
const row = (id, over = {}) => ({ item_id: id, kind: "video_lesson", title: `Bài ${id}`, latest_seq: 1, latest_status: "submitted", latest_decision: "approved",
  approved_seq: 1, shown_seq: 1, learner_visible: true, visible: true, ...over });
const contentPage = (over = {}) => ({ ok: true, request_id: REQ, open: true,
  rows: [row("course-t", { kind: "course_group", title: "  Khóa T ", lessons: [row("vid-a", { latest_seq: 2, latest_decision: "pending" })], other_lessons: 1 }),
    row("read-t", { kind: "reading_unit", title: "", latest_decision: null, approved_seq: null, shown_seq: null, learner_visible: false, visible: false })],
  next_cursor: "read-t", transferred: [{ item_id: "vid-z", kind: "video_lesson", title: "Bài đã chuyển", to: "mcy", at: T1 }],
  summary: { courses: 1, lessons: 1, reading_units: 1, visible: 2, hidden: 1, pending_review: 1, transferred: 1 }, ...over });

test("LC3d content list: pages by cursor, parses rows, lessons and moved items; a moved cursor is 'stale'; a bad answer is unavailable", async () => {
  const { invoke, calls } = ownerInvoke({ mcy_owner_teacher_deletion_content: ok(contentPage()) });
  const p = await readDeletionContent(invoke, REQ);
  assert.equal(p.ok, true);
  assert.deepEqual(calls[0].args, { p_actor: ACTOR, p_request_id: REQ, p_cursor: null, p_limit: null });
  assert.deepEqual([p.value.open, p.value.nextCursor, p.value.rows.map(r => [r.itemId, r.kind, r.title])],
    [true, "read-t", [["course-t", "course_group", "Khóa T"], ["read-t", "reading_unit", "—"]]]);
  assert.deepEqual(p.value.rows[0].lessons.map(l => [l.itemId, l.latestSeq, l.latestDecision, l.shownSeq, l.learnerVisible]), [["vid-a", 2, "pending", 1, true]]);
  assert.equal(p.value.rows[0].otherLessons, 1);
  assert.equal("lessons" in p.value.rows[1], false);
  assert.deepEqual(p.value.transferred, [{ itemId: "vid-z", kind: "video_lesson", title: "Bài đã chuyển", to: "mcy", at: T1 }]);
  assert.deepEqual(p.value.summary, { courses: 1, lessons: 1, readingUnits: 1, visible: 2, hidden: 1, pendingReview: 1, transferred: 1 });
  // The next page: cursor and size go through; a later page must not carry the moved list.
  const next = ownerInvoke({ mcy_owner_teacher_deletion_content: ok(contentPage({ rows: [], next_cursor: null, transferred: [] })) });
  const n = await readDeletionContent(next.invoke, REQ, "read-t", 50);
  assert.deepEqual([n.ok, n.value.rows.length], [true, 0]);
  assert.deepEqual(next.calls[0].args, { p_actor: ACTOR, p_request_id: REQ, p_cursor: "read-t", p_limit: 50 });
  assert.deepEqual(await readDeletionContent(async () => ({ data: contentPage(), code: "" }), REQ, "read-t"), { ok: false, reason: "unavailable" });
  // Refused before sending: a bad request id, cursor or page size.
  const never = async () => { throw new Error("must not call"); };
  for (const args of [["x"], [REQ, "Bad Cursor"], [REQ, ""], [REQ, null, 0], [REQ, null, 51], [REQ, null, 2.5]]) {
    assert.deepEqual(await readDeletionContent(never, ...args), { ok: false, reason: "invalid" }, JSON.stringify(args));
  }
  // Errors and answers outside the contract.
  assert.deepEqual(await readDeletionContent(ownerInvoke({ mcy_owner_teacher_deletion_content: err("PT409", "content_list_changed") }).invoke, REQ, "course-t"), { ok: false, reason: "stale" });
  // L5: the request itself changed state -> its own reason, not the cursor restart.
  for (const code of ["request_not_open", "request_not_approved", "teacher_state_changed"]) {
    assert.deepEqual(await readDeletionContent(ownerInvoke({ mcy_owner_teacher_deletion_content: err("PT409", code) }).invoke, REQ), { ok: false, reason: "request_changed" }, code);
  }
  assert.deepEqual(await readDeletionContent(ownerInvoke({ mcy_owner_teacher_deletion_content: err("22023", "request_not_found") }).invoke, REQ), { ok: false, reason: "not_found" });
  assert.deepEqual(await readDeletionContent(ownerInvoke({ mcy_owner_teacher_deletion_content: err("42501", "owner_required") }).invoke, REQ), { ok: false, reason: "forbidden" });
  assert.deepEqual(await readDeletionContent(ownerInvoke({}, offEnv).invoke, REQ), { ok: false, reason: "off" });
  for (const bad of [contentPage({ request_id: COHORT }), contentPage({ author_id: ACTOR }), contentPage({ rows: [row("x", { teacher_id: ACTOR })], next_cursor: null }), contentPage({ rows: [row("x", { author_id: ACTOR })], next_cursor: null }),
    contentPage({ transferred: [{ item_id: "vid-z", kind: "video_lesson", title: "x", to: ACTOR, at: T1 }] })]) {
    assert.deepEqual(await readDeletionContent(async () => ({ data: bad, code: "" }), REQ), { ok: false, reason: "unavailable" });
  }
  // A closed request (withdrawn, done) is an empty list, not an error.
  const closed = { ok: true, request_id: REQ, open: false, rows: [], next_cursor: null, transferred: [], summary: { courses: 0, lessons: 0, reading_units: 0, visible: 0, hidden: 0, pending_review: 0, transferred: 0 } };
  const c = await readDeletionContent(async () => ({ data: closed, code: "" }), REQ);
  assert.deepEqual([c.ok, c.value.open, c.value.rows, c.value.teacherId], [true, false, [], null]);
  // C (migration 20261212122817, applied to staging 12/12/2026): the leaving teacher's id while open, null when closed or not sent (applied function).
  assert.equal(p.value.teacherId, null, "the applied function sends no id: unknown");
  const withId = await readDeletionContent(async () => ({ data: contentPage({ teacher_id: TEACHER_D }), code: "" }), REQ);
  assert.deepEqual([withId.ok, withId.value.teacherId], [true, TEACHER_D]);
  assert.deepEqual((await readDeletionContent(async () => ({ data: { ...closed, teacher_id: null }, code: "" }), REQ)).value.teacherId, null);
  for (const bad of [contentPage({ teacher_id: null }), contentPage({ teacher_id: "Cô T" }), { ...closed, teacher_id: TEACHER_D }]) {
    assert.deepEqual(await readDeletionContent(async () => ({ data: bad, code: "" }), REQ), { ok: false, reason: "unavailable" }, JSON.stringify(bad.teacher_id));
  }
});

// LC3d L4 (plan 2026-12-12-lc3d-owner-content-ui): every page for the filter, and the move in batches.
test("LC3d read more: pages until the end or the cap, no row twice; a moved cursor stops as 'stale'", async () => {
  const pages = { "": contentPage({ rows: [row("a"), row("b")], next_cursor: "b" }), b: contentPage({ rows: [row("b"), row("c")], next_cursor: "c", transferred: [] }),
    c: contentPage({ rows: [row("d")], next_cursor: null, transferred: [] }) };
  const { invoke, calls } = ownerInvoke({ mcy_owner_teacher_deletion_content: args => ok(pages[args.p_cursor ?? ""]) });
  const all = await readMoreDeletionContent(invoke, REQ, [], null, 1000, 2);
  assert.equal(all.ok, true);
  assert.deepEqual([all.value.rows.map(r => r.itemId), all.value.nextCursor, all.value.first.transferred.length], [["a", "b", "c", "d"], null, 1]);
  assert.deepEqual(calls.map(c => [c.args.p_cursor, c.args.p_limit]), [[null, 2], ["b", 2], ["c", 2]]);
  // The cap stops early and leaves the cursor, so the screen can say the list is not complete; "Xem thêm" goes on from it.
  const capped = await readMoreDeletionContent(ownerInvoke({ mcy_owner_teacher_deletion_content: args => ok(pages[args.p_cursor ?? ""]) }).invoke, REQ, [], null, 2, 2);
  assert.deepEqual([capped.value.rows.map(r => r.itemId), capped.value.nextCursor], [["a", "b"], "b"]);
  const more = await readMoreDeletionContent(ownerInvoke({ mcy_owner_teacher_deletion_content: args => ok(pages[args.p_cursor ?? ""]) }).invoke, REQ, capped.value.rows, "b", 4, 2);
  assert.deepEqual([more.value.rows.map(r => r.itemId), more.value.nextCursor, more.value.first], [["a", "b", "c", "d"], null, null]);
  // A server that never ends cannot loop forever.
  let k = 0;
  const endless = ownerInvoke({ mcy_owner_teacher_deletion_content: args => { k += 1; return ok(contentPage({ rows: [row(`x${k}`)], next_cursor: `x${k}`, ...(args.p_cursor ? { transferred: [] } : {}) })); } });
  const e = await readMoreDeletionContent(endless.invoke, REQ, [], null, 4, 2);
  assert.equal(e.ok, true);
  assert.ok(endless.calls.length <= 3, String(endless.calls.length));
  assert.deepEqual(await readMoreDeletionContent(ownerInvoke({ mcy_owner_teacher_deletion_content: err("PT409", "content_list_changed") }).invoke, REQ, [p0Row()], "a", 10), { ok: false, reason: "stale" });
});
const p0Row = () => ({ itemId: "a", kind: "video_lesson", title: "A", latestSeq: 1, latestStatus: "submitted", latestDecision: "approved", approvedSeq: 1, shownSeq: 1, learnerVisible: true, visible: true });

test("LC3d unique ids: first-seen order, each once", () => {
  assert.deepEqual(uniqueItemIds(["vid-a", "course-t", "vid-a", "read-t", "course-t"]), ["vid-a", "course-t", "read-t"]);
  assert.deepEqual(uniqueItemIds([]), []);
});

test("LC3d transfer: de-duplicated, batches of 100 in order, stops at the failing batch and says which", async () => {
  const ids = Array.from({ length: 230 }, (_, i) => `vid-${i}`);
  const answer = args => ok({ ok: true, moved: args.p_item_ids.length - 1, already_there: 1, shares_closed: 0, item_ids: args.p_item_ids.slice(1) });
  const { invoke, calls } = ownerInvoke({ mcy_content_transfer_owner: answer, mcy_learner_snapshot_rebuild: ok(null) });
  const r = await transferDeletionContent(invoke, ids.concat(ids.slice(0, 20)), null);
  assert.deepEqual(r, { ok: true, moved: 227, alreadyThere: 3, batches: 3 }, "no flag from the Edge: no flag in the outcome");
  const sent = calls.filter(c => c.name === "mcy_content_transfer_owner");
  assert.deepEqual(sent.map(c => [c.args.p_item_ids.length, c.args.p_to_teacher_id]), [[100, null], [100, null], [30, null]]);
  assert.deepEqual(sent.flatMap(c => c.args.p_item_ids), ids);
  // To another teacher: the id goes through; the second batch fails and nothing after it is sent.
  let n = 0;
  const second = ownerInvoke({ mcy_content_transfer_owner: args => (++n === 2 ? err("22023", "teacher_not_active") : answer(args)), mcy_learner_snapshot_rebuild: ok(null) });
  const f = await transferDeletionContent(second.invoke, ids, TEACHER_D);
  assert.deepEqual(f, { ok: false, reason: "teacher_not_active", failedBatch: 2, batches: 3, moved: 99, alreadyThere: 1 });
  assert.equal(second.calls.filter(c => c.name === "mcy_content_transfer_owner").length, 2);
  assert.equal(second.calls[0].args.p_to_teacher_id, TEACHER_D);
  // B: the Edge's learner-view flag; the latest batch that carried one wins (each rebuild publishes all moved so far); kept on a stop.
  let b = 0;
  const flagged = ownerInvoke({ mcy_content_transfer_owner: args => ({ ...answer(args), data: { ...answer(args).data, snapshotSynced: ++b !== 3 } }) });
  assert.deepEqual(await transferDeletionContent(flagged.invoke, ids, null), { ok: true, moved: 227, alreadyThere: 3, batches: 3, snapshotSynced: false });
  let c2 = 0;
  const lateThenFail = ownerInvoke({ mcy_content_transfer_owner: args => (++c2 === 2 ? err("22023", "teacher_not_active") : { ...answer(args), data: { ...answer(args).data, snapshotSynced: false } }) });
  assert.deepEqual(await transferDeletionContent(lateThenFail.invoke, ids, TEACHER_D), { ok: false, reason: "teacher_not_active", failedBatch: 2, batches: 3, moved: 99, alreadyThere: 1, snapshotSynced: false });
  const oneOk = await transferDeletionContent(async () => ({ data: { ok: true, moved: 1, already_there: 0, shares_closed: 0, item_ids: ["vid-1"], snapshotSynced: true }, code: "" }), ["vid-1"], null);
  assert.deepEqual(oneOk, { ok: true, moved: 1, alreadyThere: 0, batches: 1, snapshotSynced: true });
  const badFlag = await transferDeletionContent(async () => ({ data: { ok: true, moved: 1, already_there: 0, shares_closed: 0, item_ids: ["vid-1"], snapshotSynced: "no" }, code: "" }), ["vid-1"], null);
  assert.deepEqual([badFlag.ok, badFlag.reason], [false, "unavailable"]);
  // Each reason the screen names on its own.
  const one = ["vid-1", "read-t"];
  const fails = [[err("22023", "content_kind_not_transferable"), "not_transferable"], [err("PT429", "deletion_limit_reached"), "limit"],
    [err("22023", "content_item_not_found"), "not_found"], [err("22023", "invalid_transfer"), "invalid"], [err("22023", "content_not_teacher_authored"), "unavailable"]];
  for (const [e, reason] of fails) {
    const x = await transferDeletionContent(ownerInvoke({ mcy_content_transfer_owner: e }).invoke, one, null);
    assert.deepEqual([x.ok, x.reason, x.failedBatch], [false, reason, 1], reason);
  }
  assert.deepEqual((await transferDeletionContent(ownerInvoke({}, offEnv).invoke, one, null)).reason, "off");
  assert.deepEqual((await transferDeletionContent(async () => ({ data: null, code: "network" }), one, null)).reason, "network");
  assert.deepEqual((await transferDeletionContent(async () => { throw new Error("x"); }, one, null)).reason, "network");
  // An answer that does not add up to the batch is not trusted.
  const short = await transferDeletionContent(async () => ({ data: { ok: true, moved: 1, already_there: 0, shares_closed: 0, item_ids: ["vid-1"] }, code: "" }), one, null);
  assert.deepEqual([short.ok, short.reason], [false, "unavailable"]);
  // Refused before sending: nothing, a bad id or a bad teacher id.
  const never = async () => { throw new Error("must not call"); };
  for (const [list, to] of [[[], null], [["Bad Id"], null], [one, "not-a-uuid"]]) {
    const x = await transferDeletionContent(never, list, to);
    assert.deepEqual([x.ok, x.reason, x.failedBatch], [false, "invalid", 0]);
  }
});

test("iOS 15 source scan and no storage, logging or raw codes in the client", () => {
  const source = readFileSync(new URL("../src/backend/teacherDeletionClient.ts", import.meta.url), "utf8");
  for (const pattern of [/\.at\(/, /structuredClone/, /crypto\.randomUUID/, /\(\?<[=!]/, /AbortSignal\.timeout/, /findLast/, /toSorted/, /\bstatic\s*\{/,
    /localStorage|sessionStorage|indexedDB/, /console\.(log|info|warn|error)\(/]) {
    assert.equal(pattern.test(source), false, String(pattern));
  }
});
