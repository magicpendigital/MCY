// Teacher media agreement write guard (Owner 21/12, plan plans/active/2026-12-20-teacher-media-agreement.md sections 14-15):
// one shared check, public.mcy_teacher_agreement_require, asked at the Edge before every write that creates or publishes content
// carrying a teacher's name, likeness or voice. Switch ON + part A missing: 409 media_agreement_required and the write never reaches
// the database. Switch OFF: the database answers 'off' and the action runs exactly as before. Reads and withdrawals are never guarded.
// Offline: fake clients, fictional ids. The database side is in tests/teacher-media-agreement-rehearsal.cjs (PGlite).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createOwnerControlPlaneHandler } from "../supabase/functions/_shared/ownerControlPlane.ts";
import { createTeacherCollaborationHandler } from "../supabase/functions/_shared/teacherCollaboration.ts";
import { createTeacherControlPlaneHandler } from "../supabase/functions/_shared/teacherControlPlane.ts";
import { readBoundedJson, RequestBodyTimeoutError, RequestBodyTooLargeError } from "../supabase/functions/_shared/boundedRequest.ts";
import {
  guardMediaAgreement,
  mediaAgreementTarget,
  requireMediaAgreement,
} from "../supabase/functions/_shared/teacherMediaAgreement.ts";

const migration = readFileSync(new URL("../supabase/migrations/20261222024433_teacher_media_agreement.sql", import.meta.url), "utf8");

const STAGING_URL = "https://mhumbczqrzutdnraafhs.supabase.co";
const OWNER_ID = "11111111-1111-4111-8111-111111111111";
const TEACHER_ID = "22222222-2222-4222-8222-222222222222";
const OTHER_ID = "33333333-3333-4333-8333-333333333333";
const VALID_TOKEN = "verified-access-token";
const GUARD = "mcy_teacher_agreement_require";
const REFUSED = { data: null, error: { code: "PT409", message: "media_agreement_required" } };
const OFF = { data: "off", error: null };

const SELF = { subjectId: null, itemId: null };
const ON_ENV = name => (name === "MCY_TEACHER_MEDIA_AGREEMENT_GUARD_ENABLED" ? "true" : undefined);
const UNSET_ENV = () => undefined;

test("the migration's guard: service role only, security definer, empty search_path, switch OFF answers first", () => {
  const fn = migration.match(/create function public\.mcy_teacher_agreement_require\([\s\S]*?\nend \$\$;/);
  assert.ok(fn, "the guard function exists");
  assert.match(fn[0], /returns text\s+language plpgsql stable security definer set search_path = ''/);
  const body = fn[0].slice(fn[0].indexOf("begin"));
  assert.match(body, /^begin\s+if not private\.mcy_teacher_agreement_required\(\) then return 'off'; end if;/, "OFF is the first statement");
  assert.doesNotMatch(fn[0], /for (no key )?update|for share|lock table|pg_advisory/i, "the guard takes no lock");
  assert.match(fn[0], /errcode = 'PT409', message = 'media_agreement_required'/);
  assert.match(migration, /revoke all on function[\s\S]*?public\.mcy_teacher_agreement_require\(uuid, uuid, text\)[\s\S]*?from public, anon, authenticated;/);
  assert.match(migration, /grant execute on function[\s\S]*?public\.mcy_teacher_agreement_require\(uuid, uuid, text\)[\s\S]*?to service_role;/);
  assert.doesNotMatch(migration, /grant execute on function public\.mcy_teacher_agreement_require[^;]*(anon|authenticated)/);
});

test("which actions are guarded, and for whom", () => {
  for (const action of ["save_draft", "save_content", "submit_content", "profile_save", "profile_submit", "profile_save_send",
    "portrait_begin", "portrait_finish", "certificate_begin", "certificate_finish", "certificate_redacted_begin",
    "certificate_redacted_finish", "live_session_save", "live_proposal_save", "create_reading_unit", "reading_image_begin", "reading_image_finish"]) {
    assert.deepEqual(mediaAgreementTarget(action, { teacherId: OTHER_ID, itemId: "t-x" }), SELF, `${action}: always the caller, never a body id`);
  }
  assert.deepEqual(mediaAgreementTarget("certificate_public_set", { show: true }), SELF);
  assert.equal(mediaAgreementTarget("certificate_public_set", { show: false }), null, "hiding a certificate is a withdrawal");
  assert.deepEqual(mediaAgreementTarget("set_visibility", { itemId: "t-lesson-1", visible: true }), { subjectId: null, itemId: "t-lesson-1" });
  assert.equal(mediaAgreementTarget("set_visibility", { itemId: "t-lesson-1", visible: false }), null, "hiding a lesson stays possible");
  assert.equal(mediaAgreementTarget("discard_draft", { itemId: "reading-x" }), null, "removing a draft stays possible");
  assert.equal(mediaAgreementTarget("set_visibility", { itemId: "Bad Id", visible: true }), null, "an invalid id is left to the handler's 400");
  assert.deepEqual(mediaAgreementTarget("review_content", { itemId: "t-lesson-1", decision: "approved" }), { subjectId: null, itemId: "t-lesson-1" });
  for (const decision of ["changes_requested", "withdrawn"]) assert.equal(mediaAgreementTarget("review_content", { itemId: "t-lesson-1", decision }), null);
  const upper = TEACHER_ID.toUpperCase();
  assert.deepEqual(mediaAgreementTarget("owner_profile_decide", { teacherId: upper, decision: "approved" }), { subjectId: TEACHER_ID, itemId: null });
  assert.equal(mediaAgreementTarget("owner_profile_decide", { teacherId: TEACHER_ID, decision: "changes_requested" }), null);
  assert.deepEqual(mediaAgreementTarget("owner_portrait_decide", { teacherId: TEACHER_ID, decision: "approved" }), { subjectId: TEACHER_ID, itemId: null });
  for (const decision of ["not_approved", "removed"]) assert.equal(mediaAgreementTarget("owner_portrait_decide", { teacherId: TEACHER_ID, decision }), null);
  assert.deepEqual(mediaAgreementTarget("owner_portrait_publish", { teacherId: TEACHER_ID }), { subjectId: TEACHER_ID, itemId: null });
  assert.deepEqual(mediaAgreementTarget("owner_certificate_public_decide", { teacherId: TEACHER_ID, allow: true }), { subjectId: TEACHER_ID, itemId: null });
  assert.equal(mediaAgreementTarget("owner_certificate_public_decide", { teacherId: TEACHER_ID, allow: false }), null);
  assert.equal(mediaAgreementTarget("owner_portrait_publish", { teacherId: "not-a-uuid" }), null);
  for (const action of ["get_agreement_status", "withdraw_agreement", "record_agreement", "list_agreements", "read_draft", "list_drafts",
    "read_content", "list_content", "profile_read", "portrait_delete", "certificate_delete", "live_proposal_withdraw", "live_proposals_read",
    "teacher_deletion_request", "sync_content_snapshot", "accept_invite", "staff_mfa_status", "unknown"]) {
    assert.equal(mediaAgreementTarget(action, { teacherId: TEACHER_ID, itemId: "t-x", visible: true, show: true, decision: "approved", allow: true }), null, action);
  }
});

test("the guard answer: off / agreed / not_applicable pass; PT409 refuses; anything else fails closed", async () => {
  const ask = answer => requireMediaAgreement(SELF, TEACHER_ID, async (name, args) => {
    assert.equal(name, GUARD);
    assert.deepEqual(args, { p_actor_id: TEACHER_ID, p_subject_id: null, p_item_id: null });
    if (answer instanceof Error) throw answer;
    return answer;
  });
  for (const data of ["off", "agreed", "not_applicable"]) assert.equal(await ask({ data, error: null }), "ok", data);
  assert.equal(await ask(REFUSED), "required");
  for (const odd of [{ data: null, error: null }, { data: "yes", error: null }, { data: true, error: null },
    { data: null, error: { code: "PT409", message: "workspace_conflict" } }, { data: null, error: { code: "42883", message: "function does not exist" } },
    { data: null, error: { code: "42501", message: "teacher_agreement_access_required" } }, new Error("network")]) {
    assert.equal(await ask(odd), "unavailable", JSON.stringify(odd instanceof Error ? odd.message : odd));
  }
});

test("the wrapped client: unguarded actions get the client itself; a guarded one asks once, lazily, and a refusal stops every later call", async () => {
  const calls = [];
  const server = { storage: { from: () => "bucket" }, rpc: async (name, args) => { calls.push(name); return name === GUARD ? REFUSED : { data: { ok: true }, error: null }; } };
  assert.equal(guardMediaAgreement(server, "withdraw_agreement", {}, TEACHER_ID, ON_ENV).server, server);
  assert.equal(guardMediaAgreement(server, "profile_save", {}, TEACHER_ID, UNSET_ENV).server, server, "Edge variable unset: the client itself");
  assert.equal(guardMediaAgreement(server, "profile_save", {}, TEACHER_ID, name => (name === "MCY_TEACHER_MEDIA_AGREEMENT_GUARD_ENABLED" ? "TRUE" : undefined)).server, server);
  const refused = guardMediaAgreement(server, "profile_save", {}, TEACHER_ID, ON_ENV);
  assert.equal(calls.length, 0, "nothing is asked before the action's first database call");
  assert.equal(refused.server.storage.from(), "bucket", "other members pass through");
  assert.deepEqual(await refused.server.rpc("mcy_teacher_profile_save", {}), REFUSED);
  assert.deepEqual(await refused.server.rpc("mcy_teacher_profile_submit", {}), REFUSED);
  assert.deepEqual(calls, [GUARD], "the write never reached the database, and the guard was asked once");
  assert.equal(refused.outcome(), "required");

  const passCalls = [];
  const passing = guardMediaAgreement({ rpc: async (name, args) => { passCalls.push([name, args]); return name === GUARD ? OFF : { data: name, error: null }; } },
    "profile_save", {}, TEACHER_ID, ON_ENV);
  assert.deepEqual(await passing.server.rpc("mcy_teacher_profile_save", { p: 1 }), { data: "mcy_teacher_profile_save", error: null });
  await passing.server.rpc("mcy_teacher_profile_submit", { p: 2 });
  assert.deepEqual(passCalls, [[GUARD, { p_actor_id: TEACHER_ID, p_subject_id: null, p_item_id: null }],
    ["mcy_teacher_profile_save", { p: 1 }], ["mcy_teacher_profile_submit", { p: 2 }]]);
  assert.equal(passing.outcome(), "ok");
});

// ---- the three control planes, end to end -------------------------------------------------------------------------------------
function clients(guardAnswer, calls, identity) {
  return {
    user: {
      auth: { getUser: async token => ({ data: { user: token === VALID_TOKEN ? identity : null }, error: null }) },
      from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { display_name: "Fictional" }, error: null }) }) }) }),
    },
    server: {
      rpc: async (name, args) => {
        calls.push({ name, args });
        if (name === GUARD) return guardAnswer;
        return { data: { ok: true }, error: null };
      },
    },
  };
}
const common = { readJson: readBoundedJson, isBodyTooLarge: e => e instanceof RequestBodyTooLargeError, isBodyTimeout: e => e instanceof RequestBodyTimeoutError };
const request = (url, body) => new Request(url, { method: "POST", headers: { Authorization: `Bearer ${VALID_TOKEN}`, "Content-Type": "application/json" }, body: JSON.stringify(body) });

function ownerPlane(guardAnswer, actor, guardEnv = "true") {
  const calls = [];
  const env = new Map(Object.entries({ SUPABASE_URL: STAGING_URL, ...(guardEnv ? { MCY_TEACHER_MEDIA_AGREEMENT_GUARD_ENABLED: guardEnv } : {}) }));
  const handler = createOwnerControlPlaneHandler({ env: name => env.get(name), clients: () => clients(guardAnswer, calls, { id: actor, email_confirmed_at: "2026-09-01T00:00:00Z" }),
    readModels: async () => [], ...common });
  return { calls, send: async body => { const r = await handler(request("https://function.invalid/owner-control-plane", body)); return { status: r.status, body: await r.json() }; } };
}

const ownerCases = [
  { actor: TEACHER_ID, body: { action: "submit_content", itemId: "t-lesson-1", expectedSeq: 2 }, args: { p_actor_id: TEACHER_ID, p_subject_id: null, p_item_id: null }, rpc: "mcy_content_submit" },
  { actor: TEACHER_ID, body: { action: "profile_submit", expectedRevision: 3 }, args: { p_actor_id: TEACHER_ID, p_subject_id: null, p_item_id: null }, rpc: "mcy_teacher_profile_submit" },
  { actor: OWNER_ID, body: { action: "set_visibility", itemId: "t-lesson-1", seq: 2, visible: true }, args: { p_actor_id: OWNER_ID, p_subject_id: null, p_item_id: "t-lesson-1" }, rpc: "mcy_content_set_visibility" },
  { actor: OWNER_ID, body: { action: "owner_portrait_publish", teacherId: TEACHER_ID, portraitId: OTHER_ID }, args: { p_actor_id: OWNER_ID, p_subject_id: TEACHER_ID, p_item_id: null }, rpc: "mcy_owner_teacher_portrait_unpublished" },
];

test("owner-control-plane: switch ON refuses each guarded write with 409 before its RPC; OFF runs it unchanged", async () => {
  for (const { actor, body, args, rpc } of ownerCases) {
    const on = ownerPlane(REFUSED, actor);
    assert.deepEqual(await on.send(body), { status: 409, body: { error: "media_agreement_required" } }, body.action);
    assert.deepEqual(on.calls, [{ name: GUARD, args }], `${body.action}: only the guard was asked`);

    const off = ownerPlane(OFF, actor);
    const agreed = ownerPlane({ data: "agreed", error: null }, actor);
    const offAnswer = await off.send(body);
    assert.notEqual(offAnswer.status, 409, body.action);
    assert.deepEqual(off.calls[0], { name: GUARD, args });
    assert.equal(off.calls[1]?.name, rpc, `${body.action}: the write runs after 'off'`);
    assert.deepEqual(offAnswer, await agreed.send(body), `${body.action}: 'off' and 'agreed' answer the same`);
    assert.deepEqual(off.calls.slice(1), agreed.calls.slice(1));

    const odd = ownerPlane({ data: null, error: { code: "XX000", message: "private detail" } }, actor);
    assert.deepEqual(await odd.send(body), { status: 503, body: { error: "owner_service_unavailable" } }, `${body.action}: fails closed`);
    assert.equal(odd.calls.length, 1);
  }
});

test("Edge variable unset: no plane asks the guard, and every reply and call is what it was before the guard existed", async () => {
  for (const { actor, body } of ownerCases) {
    const unset = ownerPlane(REFUSED, actor, null);
    const off = ownerPlane(OFF, actor);
    const answer = await unset.send(body);
    assert.equal(unset.calls.some(c => c.name === GUARD), false, body.action);
    assert.deepEqual(answer, await off.send(body), `${body.action}: same reply as switch OFF`);
    assert.deepEqual(unset.calls, off.calls.slice(1), `${body.action}: same calls, minus the one guard read`);
  }
  const teacher = teacherPlane(REFUSED, null);
  await teacher.send({ action: "save_draft", draft: DRAFT });
  assert.deepEqual(teacher.calls.map(c => c.name), ["mcy_teacher_save_own_draft"]);
  const collaboration = collaborationPlane(REFUSED, false);
  await collaboration.send({ action: "live_proposal_save", payload: PROPOSAL });
  assert.deepEqual(collaboration.calls.map(c => c.name), ["mcy_teacher_live_proposal_save"]);
});

test("owner-control-plane: unguarded actions (hide, decline, reads) never ask the guard, whatever it would say", async () => {
  for (const [actor, body] of [
    [OWNER_ID, { action: "set_visibility", itemId: "t-lesson-1", seq: 2, visible: false }],
    [TEACHER_ID, { action: "read_content", itemId: "t-lesson-1" }],
    [TEACHER_ID, { action: "list_content" }],
  ]) {
    const h = ownerPlane(REFUSED, actor);
    const answer = await h.send(body);
    assert.notEqual(answer.status, 409, body.action);
    assert.equal(h.calls.some(c => c.name === GUARD), false, body.action);
    assert.ok(h.calls.length >= 1, `${body.action} reached its RPC`);
  }
});

test("owner-control-plane: an invalid guarded request is still the handler's own 400, with no database call at all", async () => {
  const h = ownerPlane(REFUSED, TEACHER_ID);
  assert.equal((await h.send({ action: "submit_content", itemId: "Bad Id", expectedSeq: 2 })).status, 400);
  assert.equal(h.calls.length, 0);
});

function teacherPlane(guardAnswer, guardEnv = "true") {
  const calls = [];
  const env = new Map(Object.entries({ SUPABASE_URL: STAGING_URL, MCY_TEACHER_API_ENABLED: "true", ...(guardEnv ? { MCY_TEACHER_MEDIA_AGREEMENT_GUARD_ENABLED: guardEnv } : {}), MCY_TEACHER_INVITE_HASH_SECRET: "local-test-hash-secret-with-at-least-32-characters" }));
  const handler = createTeacherControlPlaneHandler({ env: name => env.get(name),
    clients: () => clients(guardAnswer, calls, { id: TEACHER_ID, email: "teacher@example.test", email_confirmed_at: "2026-09-01T00:00:00Z" }),
    hashInviteEmail: async () => "opaque", emailSender: () => async () => true, ...common });
  return { calls, send: async body => { const r = await handler(request("https://function.invalid/teacher-control-plane", body)); return { status: r.status, body: await r.json() }; } };
}
const DRAFT = { session_id: null, expected_version: null, title: "Thả lỏng vai", summary: "Nhẹ nhàng", objective: "Thả lỏng", locale: "vi-VN",
  duration_seconds: 120, level: "beginner", intensity: "gentle", pace: "slow", instruction_density: "low", floor_contact: "standing",
  space_requirement: "small", learning_focus: ["shoulders"], positions: ["standing"], props: [], segments: [{ position: 1, start_ms: 0, end_ms: 120000 }] };

test("teacher-control-plane: save_draft is refused with 409 when part A is missing; withdrawal and status are never guarded", async () => {
  const on = teacherPlane(REFUSED);
  const refused = await on.send({ action: "save_draft", draft: DRAFT });
  if (refused.status === 400) assert.fail("the fixture draft must be valid for this test");
  assert.deepEqual(refused, { status: 409, body: { error: "media_agreement_required" } });
  assert.deepEqual(on.calls, [{ name: GUARD, args: { p_actor_id: TEACHER_ID, p_subject_id: null, p_item_id: null } }]);

  const off = teacherPlane(OFF);
  await off.send({ action: "save_draft", draft: DRAFT });
  assert.deepEqual(off.calls.map(c => c.name), [GUARD, "mcy_teacher_save_own_draft"]);

  for (const body of [{ action: "withdraw_agreement", part: "a", source: "personal" }, { action: "get_agreement_status" }, { action: "list_drafts" }]) {
    const h = teacherPlane(REFUSED);
    await h.send(body);
    assert.equal(h.calls.some(c => c.name === GUARD), false, body.action);
  }
});

function collaborationPlane(guardAnswer, guardOn = true) {
  const calls = [];
  const handler = createTeacherCollaborationHandler({
    env: name => name === "SUPABASE_URL" ? STAGING_URL : name === "MCY_ALLOWED_PROJECT_URLS" || name.startsWith("MCY_STAFF_MFA_")
      || (!guardOn && name === "MCY_TEACHER_MEDIA_AGREEMENT_GUARD_ENABLED") ? undefined : "true",
    clients: () => clients(guardAnswer, calls, { id: TEACHER_ID, email_confirmed_at: "2026-09-01T00:00:00Z" }), ...common });
  return { calls, send: async body => { const r = await handler(request("https://example.test/teacher-collaboration", body)); return { status: r.status, body: await r.json() }; } };
}

const PROPOSAL = { kind: "group", title: "Lớp sáng nhẹ nhàng", course_item_id: "t-course-1", idempotency_key: "proposal-key-0001", expected_revision: 0 };

test("teacher-collaboration: a class proposal is refused with 409 when part A is missing; withdrawing a proposal is not guarded", async () => {
  const payload = PROPOSAL;
  const on = collaborationPlane(REFUSED);
  const refused = await on.send({ action: "live_proposal_save", payload });
  assert.deepEqual(refused, { status: 409, body: { error: "media_agreement_required" } });
  assert.deepEqual(on.calls, [{ name: GUARD, args: { p_actor_id: TEACHER_ID, p_subject_id: null, p_item_id: null } }]);

  const off = collaborationPlane(OFF);
  await off.send({ action: "live_proposal_save", payload });
  assert.deepEqual(off.calls.map(c => c.name), [GUARD, "mcy_teacher_live_proposal_save"]);

  const odd = collaborationPlane({ data: null, error: null });
  assert.deepEqual(await odd.send({ action: "live_proposal_save", payload }), { status: 503, body: { error: "collaboration_unavailable" } });

  const withdraw = collaborationPlane(REFUSED);
  await withdraw.send({ action: "live_proposal_withdraw", payload: { proposal_id: OTHER_ID, expected_revision: 1 } });
  assert.equal(withdraw.calls.some(c => c.name === GUARD), false);
  assert.equal(withdraw.calls[0]?.name, "mcy_teacher_live_proposal_withdraw");
});
