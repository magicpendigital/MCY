// The Owner's review queue after a teacher withdraws media agreement part A (Owner Q4; boards TM8-TM11 approved 21/12/2026; plan
// plans/active/2026-12-20-teacher-media-agreement.md sections 16-17): the shared contract, the owner-control-plane actions
// (list_withdrawal_cases, withdrawal_summary, decide_withdrawal_item) and the teacher-control-plane list_my_withdrawal_items, end to end
// through both planes with fake clients and fictional ids. The database side is in tests/teacher-media-agreement-rehearsal.cjs (PGlite).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createOwnerControlPlaneHandler } from "../supabase/functions/_shared/ownerControlPlane.ts";
import { createTeacherControlPlaneHandler } from "../supabase/functions/_shared/teacherControlPlane.ts";
import { readBoundedJson, RequestBodyTimeoutError, RequestBodyTooLargeError } from "../supabase/functions/_shared/boundedRequest.ts";
import { TEACHER_DEACTIVATED_AGREEMENT_LINE, teacherInviteEmailHtml, teacherInviteEmailText } from "../supabase/functions/_shared/teacherInviteEmail.ts";
import { mediaAgreementTarget } from "../supabase/functions/_shared/teacherMediaAgreement.ts";
import {
  isWithdrawalCase, isWithdrawalCaseList, isWithdrawalOwnerItem, isWithdrawalReason, isWithdrawalSummary, isWithdrawalTeacherItem,
  isWithdrawalTeacherList, WITHDRAWAL_OWNER_ACTIONS, WITHDRAWAL_TEACHER_ACTIONS,
} from "../supabase/functions/_shared/teacherWithdrawalQueueContract.ts";

const migration = readFileSync(new URL("../supabase/migrations/20261222024433_teacher_media_agreement.sql", import.meta.url), "utf8");

const STAGING_URL = "https://mhumbczqrzutdnraafhs.supabase.co";
const OWNER_ID = "11111111-1111-4111-8111-111111111111";
const TEACHER_ID = "22222222-2222-4222-8222-222222222222";
const CASE_ID = "44444444-4444-4444-8444-444444444444";
const CLASS_ID = "55555555-5555-4555-8555-555555555555";
const REQUEST_ID = "66666666-6666-4666-8666-666666666666";
const VALID_TOKEN = "verified-access-token";
const AT = "2026-12-21T09:30:00.123456+00:00";

const waiting = (item_id, kind = "lesson", title = "Fictional lesson") => ({ item_id, kind, title, state: "waiting", decided_at: null, reason: null });
const decided = (item_id, state, kind = "lesson") => ({ item_id, kind, title: "Fictional lesson", state, decided_at: AT, reason: "Fictional reason" });
const pendingCase = { case_id: CASE_ID, teacher_user_id: TEACHER_ID, withdrawn_at: AT, status: "pending", reagreed_at: null,
  items: [waiting("t-lesson-1"), decided("t-lesson-2", "removed"), waiting(CLASS_ID, "live_class", "Fictional class")] };
const handledCase = { ...pendingCase, status: "handled", items: [decided("t-lesson-1", "kept"), decided("t-lesson-2", "removed"), decided(CLASS_ID, "kept", "live_class")] };

test("contract: the Owner's list, the summary and the teacher's items are exactly the database's shapes", () => {
  assert.deepEqual([...WITHDRAWAL_OWNER_ACTIONS], ["list_withdrawal_cases", "withdrawal_summary", "decide_withdrawal_item"]);
  assert.deepEqual([...WITHDRAWAL_TEACHER_ACTIONS], ["list_my_withdrawal_items"]);
  assert.equal(isWithdrawalCaseList({ cases: [pendingCase], pending_cases: 1, pending_items: 2 }), true);
  assert.equal(isWithdrawalCaseList({ cases: [handledCase], pending_cases: 0, pending_items: 0 }), true);
  assert.equal(isWithdrawalCase({ ...pendingCase, reagreed_at: AT, status: "handled" }), true, "re-agreed: handled even with waiting items");
  assert.equal(isWithdrawalCase({ ...pendingCase, reagreed_at: AT }), false, "re-agreed cannot be pending");
  assert.equal(isWithdrawalCase({ ...handledCase, status: "pending" }), false, "nothing waiting cannot be pending");
  assert.equal(isWithdrawalCase({ ...pendingCase, extra: 1 }), false);
  assert.equal(isWithdrawalCase({ ...pendingCase, teacher_user_id: "not-a-uuid" }), false);
  assert.equal(isWithdrawalOwnerItem(decided(CLASS_ID, "removed", "live_class")), false, "a class is never removed");
  assert.equal(isWithdrawalOwnerItem({ ...waiting("t-lesson-1"), reason: "x" }), false, "waiting carries no reason");
  assert.equal(isWithdrawalOwnerItem({ ...decided("t-lesson-1", "kept"), reason: null }), false, "a decision carries its reason");
  assert.equal(isWithdrawalOwnerItem({ ...waiting("t-lesson-1"), kind: "course" }), false);
  assert.equal(isWithdrawalOwnerItem({ ...waiting("T-Lesson") }), false);
  assert.equal(isWithdrawalSummary({ pending_cases: 1, pending_items: 3 }), true);
  assert.equal(isWithdrawalSummary({ pending_cases: -1, pending_items: 3 }), false);
  assert.equal(isWithdrawalSummary({ pending_cases: 1, pending_items: 3, cases: [] }), false);
  const mine = { item_id: "t-lesson-1", kind: "lesson", title: "Fictional lesson", state: "removed" };
  assert.equal(isWithdrawalTeacherItem(mine), true);
  assert.equal(isWithdrawalTeacherItem({ ...mine, reason: "Fictional reason" }), false, "the teacher never receives the reason");
  assert.equal(isWithdrawalTeacherList({ items: [mine] }), true);
  assert.equal(isWithdrawalTeacherList({ items: [{ ...mine, decided_at: AT }] }), false);
  for (const reason of ["", "   ", "x".repeat(501), 5, null]) assert.equal(isWithdrawalReason(reason), false, JSON.stringify(reason));
  for (const reason of ["x", "x".repeat(500), "Lý do có dấu"]) assert.equal(isWithdrawalReason(reason), true);
});

test("the guard leaves the queue alone: deciding hides or keeps, it never publishes a teacher's content", () => {
  for (const action of [...WITHDRAWAL_OWNER_ACTIONS, ...WITHDRAWAL_TEACHER_ACTIONS]) {
    for (const decision of ["remove", "keep"]) {
      assert.equal(mediaAgreementTarget(action, { case_id: CASE_ID, item_id: "t-lesson-1", decision, teacherId: TEACHER_ID, itemId: "t-lesson-1", visible: true }), null, action);
    }
  }
});

test("the migration: the four queue RPCs are service_role only, security definer with an empty search_path", () => {
  for (const name of ["withdrawal_summary(uuid)", "withdrawal_list(uuid, text)", "withdrawal_decide(uuid, uuid, text, text, text, text, uuid)", "withdrawal_mine(uuid, text)"]) {
    const sig = `public.mcy_teacher_agreement_${name}`.replace(/[()]/g, "\\$&");
    assert.match(migration, new RegExp(`revoke all on function[\\s\\S]*?${sig}[\\s\\S]*?from public, anon, authenticated;`), name);
    assert.match(migration, new RegExp(`grant execute on function[\\s\\S]*?${sig}[\\s\\S]*?to service_role;`), name);
  }
  for (const fn of migration.match(/create function public\.mcy_teacher_agreement_withdrawal_\w+\([^)]*\)[^$]*\$\$/g) ?? []) {
    assert.match(fn, /language plpgsql security definer set search_path = ''/, fn.slice(0, 80));
  }
  assert.equal((migration.match(/create function public\.mcy_teacher_agreement_withdrawal_/g) ?? []).length, 4);
  assert.match(migration, /raise exception using errcode = 'PT409', message = 'withdrawal_item_changed'/);
});

// ---- both planes, end to end -----------------------------------------------------------------------------------------------------
const common = { readJson: readBoundedJson, isBodyTooLarge: e => e instanceof RequestBodyTooLargeError, isBodyTimeout: e => e instanceof RequestBodyTimeoutError };
const request = (url, body) => new Request(url, { method: "POST", headers: { Authorization: `Bearer ${VALID_TOKEN}`, "Content-Type": "application/json" }, body: JSON.stringify(body) });

function clients(answers, calls, identity, storage) {
  return {
    user: {
      auth: { getUser: async token => ({ data: { user: token === VALID_TOKEN ? identity : null }, error: null }) },
      from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { display_name: "Fictional" }, error: null }) }) }) }),
    },
    server: {
      rpc: async (name, args) => {
        calls.push({ name, args });
        return answers[name] ?? { data: null, error: { code: "XX000", message: "unexpected call" } };
      },
      ...(storage ? { storage } : {}),
    },
  };
}

function ownerPlane(answers, { actor = OWNER_ID, storage, guard = "true" } = {}) {
  const calls = [];
  // The media-agreement guard is ON here, answering 'required' to anything it is asked: the queue must never ask it.
  const env = new Map(Object.entries({ SUPABASE_URL: STAGING_URL, MCY_TEACHER_MEDIA_AGREEMENT_GUARD_ENABLED: guard }));
  const all = { mcy_teacher_agreement_require: { data: null, error: { code: "PT409", message: "media_agreement_required" } }, ...answers };
  const handler = createOwnerControlPlaneHandler({ env: name => env.get(name), clients: () => clients(all, calls, { id: actor, email_confirmed_at: "2026-09-01T00:00:00Z" }, storage),
    readModels: async () => [], ...common });
  return { calls, send: async body => { const r = await handler(request("https://function.invalid/owner-control-plane", body)); return { status: r.status, body: await r.json() }; } };
}

test("owner-control-plane: list_withdrawal_cases and withdrawal_summary pass the database's answer after checking it", async () => {
  const list = { cases: [pendingCase], pending_cases: 1, pending_items: 2 };
  let h = ownerPlane({ mcy_teacher_agreement_withdrawal_list: { data: list, error: null } });
  assert.deepEqual(await h.send({ action: "list_withdrawal_cases", filter: "pending" }), { status: 200, body: list });
  assert.deepEqual(h.calls, [{ name: "mcy_teacher_agreement_withdrawal_list", args: { p_actor_id: OWNER_ID, p_filter: "pending" } }]);
  // A case of the other filter, or any shape drift, is the plane's 503 (never forwarded).
  h = ownerPlane({ mcy_teacher_agreement_withdrawal_list: { data: list, error: null } });
  assert.deepEqual(await h.send({ action: "list_withdrawal_cases", filter: "handled" }), { status: 503, body: { error: "owner_service_unavailable" } });
  h = ownerPlane({ mcy_teacher_agreement_withdrawal_list: { data: { ...list, cases: [{ ...pendingCase, items: [{ ...waiting("t-lesson-1"), email: "x@example.test" }] }] }, error: null } });
  assert.equal((await h.send({ action: "list_withdrawal_cases", filter: "pending" })).status, 503);
  for (const filter of ["all", "", undefined, 1]) {
    h = ownerPlane({});
    assert.deepEqual(await h.send({ action: "list_withdrawal_cases", filter }), { status: 400, body: { error: "invalid_withdrawal_request" } });
    assert.deepEqual(h.calls, [], "no database call for an invalid request");
  }
  h = ownerPlane({ mcy_teacher_agreement_withdrawal_summary: { data: { pending_cases: 2, pending_items: 5 }, error: null } });
  assert.deepEqual(await h.send({ action: "withdrawal_summary" }), { status: 200, body: { pending_cases: 2, pending_items: 5 } });
  assert.deepEqual(h.calls, [{ name: "mcy_teacher_agreement_withdrawal_summary", args: { p_actor_id: OWNER_ID } }]);
  // A teacher (or anyone not the Owner) is refused by the database: 403, nothing else said.
  h = ownerPlane({ mcy_teacher_agreement_withdrawal_summary: { data: null, error: { code: "42501", message: "owner_access_required" } } }, { actor: TEACHER_ID });
  assert.deepEqual(await h.send({ action: "withdrawal_summary" }), { status: 403, body: { error: "owner_access_required" } });
});

const DECIDE = { action: "decide_withdrawal_item", case_id: CASE_ID, item_id: "t-lesson-1", decision: "remove", reason: "Fictional reason", expected_state: "waiting", request_id: REQUEST_ID };
const decideArgs = { p_actor_id: OWNER_ID, p_case_id: CASE_ID, p_item_id: "t-lesson-1", p_decision: "remove", p_reason: "Fictional reason", p_expected_state: "waiting", p_request_id: REQUEST_ID };
const decideAnswer = (hidden, item = decided("t-lesson-1", "removed")) => ({ data: { changed: true, replayed: false, hidden, item }, error: null });

test("owner-control-plane: decide_withdrawal_item validates, maps refusals, and is never blocked by the media-agreement guard", async () => {
  // Remove with no Storage in this runtime: the decision, no snapshot rebuild, no guard question.
  let h = ownerPlane({ mcy_teacher_agreement_withdrawal_decide: decideAnswer(1) });
  assert.deepEqual(await h.send(DECIDE), { status: 200, body: { item: decided("t-lesson-1", "removed"), changed: true } });
  assert.deepEqual(h.calls, [{ name: "mcy_teacher_agreement_withdrawal_decide", args: decideArgs }]);
  // Ids are sent lower-case.
  h = ownerPlane({ mcy_teacher_agreement_withdrawal_decide: decideAnswer(1) });
  await h.send({ ...DECIDE, case_id: CASE_ID.toUpperCase(), request_id: REQUEST_ID.toUpperCase() });
  assert.deepEqual(h.calls[0].args, decideArgs);
  // Invalid requests: 400 and no call at all.
  for (const change of [{ case_id: "x" }, { item_id: "T-Lesson" }, { item_id: "" }, { decision: "hide" }, { reason: "" }, { reason: "   " },
    { reason: "x".repeat(501) }, { reason: undefined }, { expected_state: "gone" }, { expected_state: undefined }, { request_id: "nope" }]) {
    h = ownerPlane({});
    assert.deepEqual(await h.send({ ...DECIDE, ...change }), { status: 400, body: { error: "invalid_withdrawal_request" } }, JSON.stringify(change));
    assert.deepEqual(h.calls, []);
  }
  // Database refusals.
  for (const [error, status, code] of [
    [{ code: "PT409", message: "withdrawal_item_changed" }, 409, "withdrawal_item_changed"],
    [{ code: "PT404", message: "withdrawal_item_not_found" }, 404, "withdrawal_item_not_found"],
    [{ code: "22023", message: "withdrawal_decision_not_allowed" }, 400, "withdrawal_decision_not_allowed"],
    [{ code: "22023", message: "invalid_withdrawal_request" }, 400, "invalid_withdrawal_request"],
    [{ code: "42501", message: "content_review_access_required" }, 403, "owner_access_required"],
    [{ code: "PT409", message: "something else" }, 503, "owner_service_unavailable"],
    [{ code: "XX000", message: "private detail" }, 503, "owner_service_unavailable"],
  ]) {
    h = ownerPlane({ mcy_teacher_agreement_withdrawal_decide: { data: null, error } });
    assert.deepEqual(await h.send(DECIDE), { status, body: { error: code } }, error.message);
  }
  // An answer about another item, or a shape drift, is 503.
  h = ownerPlane({ mcy_teacher_agreement_withdrawal_decide: decideAnswer(1, decided("t-lesson-9", "removed")) });
  assert.equal((await h.send(DECIDE)).status, 503);
  h = ownerPlane({ mcy_teacher_agreement_withdrawal_decide: { data: { changed: true, item: decided("t-lesson-1", "removed") }, error: null } });
  assert.equal((await h.send(DECIDE)).status, 503);
  // With Storage: a removal that hid something rebuilds the learner snapshot (here the snapshot read fails, so snapshotSynced false).
  h = ownerPlane({ mcy_teacher_agreement_withdrawal_decide: decideAnswer(1) }, { storage: { from: () => ({}) } });
  assert.deepEqual(await h.send(DECIDE), { status: 200, body: { item: decided("t-lesson-1", "removed"), changed: true, snapshotSynced: false } });
  assert.deepEqual(h.calls.map(c => c.name), ["mcy_teacher_agreement_withdrawal_decide", "mcy_content_snapshot"]);
  assert.deepEqual(h.calls[1].args, { p_actor_id: OWNER_ID });
  // Keep (or a removal that hid nothing): no rebuild.
  const keep = { ...DECIDE, decision: "keep", item_id: CLASS_ID };
  h = ownerPlane({ mcy_teacher_agreement_withdrawal_decide: decideAnswer(0, decided(CLASS_ID, "kept", "live_class")) }, { storage: { from: () => ({}) } });
  assert.deepEqual(await h.send(keep), { status: 200, body: { item: decided(CLASS_ID, "kept", "live_class"), changed: true } });
  assert.deepEqual(h.calls.map(c => c.name), ["mcy_teacher_agreement_withdrawal_decide"]);
  // The guard is ON and would refuse everything; none of the queue actions asked it.
  for (const body of [DECIDE, keep, { action: "list_withdrawal_cases", filter: "pending" }, { action: "withdrawal_summary" }]) {
    h = ownerPlane({});
    await h.send(body);
    assert.equal(h.calls.some(c => c.name === "mcy_teacher_agreement_require"), false, body.action);
  }
});

function teacherPlane(answers, { secret = "local-test-hash-secret-with-at-least-32-characters", email = "fictional-teacher@example.test" } = {}) {
  const calls = [];
  const env = new Map(Object.entries({ SUPABASE_URL: STAGING_URL, MCY_TEACHER_API_ENABLED: "true", ...(secret ? { MCY_TEACHER_INVITE_HASH_SECRET: secret } : {}) }));
  const hashed = [];
  const handler = createTeacherControlPlaneHandler({ env: name => env.get(name),
    clients: () => clients(answers, calls, { id: TEACHER_ID, email, email_confirmed_at: "2026-09-01T00:00:00Z" }),
    hashInviteEmail: async (address, key) => { hashed.push([address, key.length]); return "opaque-hash"; }, emailSender: () => async () => true, ...common });
  return { calls, hashed, send: async body => { const r = await handler(request("https://function.invalid/teacher-control-plane", body)); return { status: r.status, body: await r.json() }; } };
}

test("teacher-control-plane: list_my_withdrawal_items answers the teacher's (or former teacher's) items, state only", async () => {
  const items = [{ item_id: "t-lesson-1", kind: "lesson", title: "Fictional lesson", state: "waiting" }, { item_id: CLASS_ID, kind: "live_class", title: "Fictional class", state: "kept" }];
  let h = teacherPlane({ mcy_teacher_agreement_withdrawal_mine: { data: { items }, error: null } });
  assert.deepEqual(await h.send({ action: "list_my_withdrawal_items", p_actor_id: OWNER_ID, email_hash: "forged" }), { status: 200, body: { items } });
  assert.deepEqual(h.calls, [{ name: "mcy_teacher_agreement_withdrawal_mine", args: { p_actor_id: TEACHER_ID, p_email_hash: "opaque-hash" } }],
    "the actor and the address hash come from the verified token, never the body");
  assert.deepEqual(h.hashed, [["fictional-teacher@example.test", 50]]);
  // A reason (or any extra key) in the database's answer is never forwarded.
  h = teacherPlane({ mcy_teacher_agreement_withdrawal_mine: { data: { items: [{ ...items[0], reason: "Fictional reason" }] }, error: null } });
  assert.deepEqual(await h.send({ action: "list_my_withdrawal_items" }), { status: 503, body: { error: "teacher_service_unavailable" } });
  h = teacherPlane({ mcy_teacher_agreement_withdrawal_mine: { data: null, error: { code: "42501", message: "teacher_agreement_access_required" } } });
  assert.deepEqual(await h.send({ action: "list_my_withdrawal_items" }), { status: 403, body: { error: "workspace_access_required" } });
  h = teacherPlane({ mcy_teacher_agreement_withdrawal_mine: { data: null, error: { code: "XX000", message: "private detail" } } });
  assert.deepEqual(await h.send({ action: "list_my_withdrawal_items" }), { status: 503, body: { error: "teacher_service_unavailable" } });
  // Without the hash secret the plane cannot identify an invitee: 503 and no database call.
  h = teacherPlane({}, { secret: "short" });
  assert.deepEqual(await h.send({ action: "list_my_withdrawal_items" }), { status: 503, body: { error: "teacher_service_unavailable" } });
  assert.deepEqual(h.calls, []);
  // The Owner's actions do not exist on the teacher plane.
  h = teacherPlane({});
  assert.notEqual((await h.send(DECIDE)).status, 200);
  assert.equal(h.calls.some(c => c.name === "mcy_teacher_agreement_withdrawal_decide"), false);
});

test("email line N16 (TM11 Q7): word for word with the teacher page address, text only, and not in the invitation", () => {
  assert.equal(TEACHER_DEACTIVATED_AGREEMENT_LINE,
    "Bạn vẫn xem và rút đồng ý thỏa thuận hình ảnh bằng cách đăng nhập tại https://motchutyoga.magicpendigital.com/?workspace=teacher.");
  assert.doesNotMatch(TEACHER_DEACTIVATED_AGREEMENT_LINE, /<|withdraw_agreement|action=/, "no button, no acting link");
  for (const agreementNotice of [false, true]) {
    assert.equal(teacherInviteEmailText({ agreementNotice }).includes("rút đồng ý"), false);
    assert.equal(teacherInviteEmailHtml({ agreementNotice }).includes("rút đồng ý"), false);
  }
});
