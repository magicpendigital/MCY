import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { createEarlyAccessLearnerHandler, EARLY_ACCESS_MAX_BYTES } from "../supabase/functions/_shared/earlyAccessLearner.ts";
import { handleEarlyAccessOwner } from "../supabase/functions/_shared/earlyAccessOwner.ts";
import { EARLY_ACCESS_ERRORS, EARLY_ACCESS_LEARNER_ACTIONS, EARLY_ACCESS_OWNER_ACTIONS, EARLY_ACCESS_REMOVE_REASONS, earlyAccessFailure } from "../supabase/functions/_shared/earlyAccessContract.ts";
import { createOwnerControlPlaneHandler } from "../supabase/functions/_shared/ownerControlPlane.ts";
import { readBoundedJson, RequestBodyTimeoutError, RequestBodyTooLargeError } from "../supabase/functions/_shared/boundedRequest.ts";

// Early access 1a (plans/active/2026-12-08-early-access-backend-1a.md): Edge `mcy-early-access` (learner) and the owner-control-plane
// actions early_access_*. A fake rpc and getUser; fictional ids. Fixtures, not RLS, Owner-role or staging evidence (the PGlite
// rehearsal tests/early-access-rehearsal.cjs covers the SQL side).
const ACTOR = "5e000000-0000-4000-8000-000000000001";
const OTHER = "5e000000-0000-4000-8000-000000000002";
const PROGRAM = "5e000000-0000-4000-8000-0000000000a1";
const MEMBER = "5e000000-0000-4000-8000-0000000000b1";
const REQUEST_ID = "5e000000-0000-4000-8000-0000000000c1";
const STAGING_URL = "https://mhumbczqrzutdnraafhs.supabase.co";

function learner(options = {}) {
  const calls = [];
  const handler = createEarlyAccessLearnerHandler({
    clients: () => ({
      user: { auth: { getUser: async () => ({ data: { user: options.identity === false ? null : { id: ACTOR } }, error: null }) } },
      server: { rpc: async (name, args) => {
        calls.push({ name, args });
        if (options.throws) throw new Error("network");
        return options.rpc ?? { data: { result: "active", repeat: false, program_id: PROGRAM, waitlist_position: null, seats_left: 4 }, error: null };
      } },
    }),
    readJson: readBoundedJson,
    isBodyTooLarge: error => error instanceof RequestBodyTooLargeError,
    isBodyTimeout: error => error instanceof RequestBodyTimeoutError,
  });
  const run = async (body, { token = true, method = "POST", raw } = {}) => {
    const init = { method, headers: { "content-type": "application/json", ...(token ? { authorization: "Bearer fictional-only" } : {}) } };
    if (method === "POST") init.body = raw ?? JSON.stringify(body);
    const response = await handler(new Request("https://edge.invalid", init));
    const text = await response.text();
    return { status: response.status, body: text && text !== "ok" ? JSON.parse(text) : text };
  };
  return { calls, run };
}

const join = (over = {}) => ({ action: "join", programId: PROGRAM, consentVersion: "dts-1", allowContact: false, requestId: REQUEST_ID, ...over });

test("learner: the user id comes only from the verified token; no token or no user reaches no RPC", async () => {
  for (const [options, runOptions] of [[{ identity: false }, {}], [{}, { token: false }]]) {
    const h = learner(options);
    assert.equal((await h.run({ action: "status" }, runOptions)).status, 401);
    assert.equal(h.calls.length, 0);
  }
  for (const body of [{ action: "status", userId: OTHER }, join({ userId: OTHER }), join({ p_actor: OTHER }), { action: "withdraw", programId: PROGRAM, actor: OTHER }]) {
    const h = learner();
    assert.equal((await h.run(body)).status, 400, JSON.stringify(body));
    assert.equal(h.calls.length, 0);
  }
  const h = learner({ rpc: { data: { email_confirmed: true, programs: [] }, error: null } });
  const r = await h.run({ action: "status" });
  assert.deepEqual([r.status, r.body, h.calls], [200, { result: { email_confirmed: true, programs: [] } }, [{ name: "mcy_program_status", args: { p_actor: ACTOR } }]]);
});

test("learner: each action maps to exactly one RPC with the token's actor; withdraw and leave_waitlist name what they leave", async () => {
  const cases = [
    [join(), "mcy_program_join", { p_actor: ACTOR, p_program_id: PROGRAM, p_consent_version: "dts-1", p_allow_contact: false, p_request_id: REQUEST_ID }],
    [join({ allowContact: true, programId: PROGRAM.toUpperCase(), requestId: REQUEST_ID.toUpperCase() }), "mcy_program_join",
      { p_actor: ACTOR, p_program_id: PROGRAM, p_consent_version: "dts-1", p_allow_contact: true, p_request_id: REQUEST_ID }],
    [{ action: "withdraw", programId: PROGRAM }, "mcy_program_leave", { p_actor: ACTOR, p_program_id: PROGRAM, p_from: "active" }],
    [{ action: "leave_waitlist", programId: PROGRAM }, "mcy_program_leave", { p_actor: ACTOR, p_program_id: PROGRAM, p_from: "waitlist" }],
    [{ action: "set_contact", programId: PROGRAM.toUpperCase(), allowContact: false }, "mcy_program_set_contact", { p_actor: ACTOR, p_program_id: PROGRAM, p_allow_contact: false }],
    [{ action: "set_contact", programId: PROGRAM, allowContact: true }, "mcy_program_set_contact", { p_actor: ACTOR, p_program_id: PROGRAM, p_allow_contact: true }],
  ];
  assert.deepEqual([...new Set(cases.map(c => c[0].action))].sort(), [...EARLY_ACCESS_LEARNER_ACTIONS].filter(a => a !== "status").sort());
  for (const [body, name, args] of cases) {
    const h = learner();
    const r = await h.run(body);
    assert.equal(r.status, 200, JSON.stringify(body));
    assert.deepEqual(h.calls, [{ name, args }]);
  }
});

test("learner: off-contract bodies are refused before any RPC", async () => {
  const bad = [
    null, [], "join", { action: "delete" }, { action: "status", extra: 1 }, { action: "join" },
    join({ programId: "not-a-uuid" }), join({ requestId: 42 }), join({ allowContact: "yes" }), join({ consentVersion: "" }),
    join({ consentVersion: "DTS 1" }), join({ consentVersion: "x".repeat(40) }), join({ extra: true }),
    (() => { const { requestId, ...rest } = join(); return rest; })(),
    (() => { const { allowContact, ...rest } = join(); return rest; })(),
    { action: "withdraw" }, { action: "withdraw", programId: PROGRAM, from: "waitlist" }, { action: "leave_waitlist", programId: 7 },
    { action: "set_contact", programId: PROGRAM }, { action: "set_contact", programId: PROGRAM, allowContact: "false" },
    { action: "set_contact", programId: PROGRAM, allowContact: null }, { action: "set_contact", programId: "x", allowContact: true },
    { action: "set_contact", programId: PROGRAM, allowContact: true, memberId: PROGRAM },
  ];
  for (const body of bad) {
    const h = learner();
    assert.equal((await h.run(body)).status, 400, JSON.stringify(body));
    assert.equal(h.calls.length, 0);
  }
  const h = learner();
  assert.equal((await h.run(null, { raw: "{" })).status, 400);
  assert.equal((await h.run(null, { raw: JSON.stringify({ action: "status", pad: "x".repeat(EARLY_ACCESS_MAX_BYTES) }) })).status, 413);
  assert.equal((await h.run(null, { method: "GET" })).status, 405);
  assert.equal((await h.run(null, { method: "OPTIONS" })).status, 200);
  assert.equal(h.calls.length, 0);
});

test("learner: database errors map to named codes; SQL text never leaves; a lost or odd answer is 503", async () => {
  const cases = [
    [{ code: "PT409", message: "consent_version_mismatch" }, 409, "consent_version_mismatch"],
    [{ code: "PT409", message: "program_not_open" }, 409, "program_not_open"],
    [{ code: "PT409", message: "membership_changed" }, 409, "membership_changed"],
    [{ code: "PT409", message: "idempotency_key_reused" }, 409, "idempotency_key_reused"],
    [{ code: "PT409", message: "member_not_live" }, 409, "member_not_live"],
    [{ code: "22023", message: "member_not_found" }, 404, "member_not_found"],
    [{ code: "PT409", message: "duplicate key value violates unique constraint" }, 409, "early_access_conflict"],
    [{ code: "42501", message: "email_not_confirmed" }, 403, "email_not_confirmed"],
    [{ code: "42501", message: "account_blocked" }, 403, "account_blocked"],
    [{ code: "42501", message: "permission denied for table mcy_programs" }, 401, "authentication_required"],
    [{ code: "22023", message: "program_not_found" }, 404, "program_not_found"],
    [{ code: "22023", message: "something internal" }, 400, "invalid_request"],
    [{ code: "40001", message: "could not serialize access" }, 503, "unavailable"],
    [{ code: "40P01", message: "deadlock detected" }, 503, "unavailable"],
    [{ message: "relation private.mcy_programs does not exist" }, 503, "unavailable"],
  ];
  for (const [error, status, code] of cases) {
    const r = await learner({ rpc: { data: null, error } }).run(join());
    assert.deepEqual([r.status, r.body], [status, { error: code }], JSON.stringify(error));
  }
  assert.deepEqual((await learner({ rpc: { data: null, error: null } }).run(join())).body, { error: "unavailable" });
  assert.deepEqual((await learner({ rpc: { data: [1], error: null } }).run(join())).body, { error: "unavailable" });
  assert.deepEqual((await learner({ throws: true }).run(join())).body, { error: "unavailable" });
  for (const [error, , code] of cases) assert.ok(Object.prototype.hasOwnProperty.call(EARLY_ACCESS_ERRORS, earlyAccessFailure(error, "unavailable").body.error), code);
});

// ---- Owner -----------------------------------------------------------------------------------------------------------------
function server(result) {
  const calls = [];
  return { calls, rpc: async (name, args) => { calls.push({ name, args }); return typeof result === "function" ? result(name, args) : result ?? { data: { ok: true }, error: null }; } };
}
const create = (over = {}) => ({ action: "early_access_create", key: "chut-wave-1", title: "Đợt 1", featureKey: "chut_assistant", capacity: 30,
  opensAt: "2026-12-10T00:00:00Z", closesAt: "2027-01-31T00:00:00Z", status: "open", consentTextVersion: "dts-1", ...over });
const update = (over = {}) => ({ action: "early_access_update", programId: PROGRAM, expectedRevision: 2, title: "Đợt 1", opensAt: "2026-12-10T00:00:00Z",
  closesAt: "2027-01-31T00:00:00Z", status: "open", consentTextVersion: "dts-2", ...over });

test("owner: every early_access_* action maps to its RPC with the JWT actor; other actions fall through (null)", async () => {
  const cases = [
    [{ action: "early_access_list" }, "mcy_program_owner_list", {}],
    [{ action: "early_access_get", programId: PROGRAM }, "mcy_program_owner_get", { p_program_id: PROGRAM, p_audit_limit: null }],
    [{ action: "early_access_get", programId: PROGRAM, auditLimit: 200 }, "mcy_program_owner_get", { p_program_id: PROGRAM, p_audit_limit: 200 }],
    [create(), "mcy_program_create", { p_key: "chut-wave-1", p_title: "Đợt 1", p_feature_key: "chut_assistant", p_capacity: 30,
      p_opens_at: "2026-12-10T00:00:00Z", p_closes_at: "2027-01-31T00:00:00Z", p_status: "open", p_consent_text_version: "dts-1" }],
    [update(), "mcy_program_update", { p_program_id: PROGRAM, p_expected_revision: 2, p_title: "Đợt 1", p_opens_at: "2026-12-10T00:00:00Z",
      p_closes_at: "2027-01-31T00:00:00Z", p_status: "open", p_consent_text_version: "dts-2" }],
    [{ action: "early_access_add_capacity", programId: PROGRAM, expectedRevision: 3, delta: -5 }, "mcy_program_add_capacity", { p_program_id: PROGRAM, p_expected_revision: 3, p_delta: -5 }],
    [{ action: "early_access_close", programId: PROGRAM, expectedRevision: 4 }, "mcy_program_close", { p_program_id: PROGRAM, p_expected_revision: 4 }],
    [{ action: "early_access_reopen", programId: PROGRAM, expectedRevision: 5 }, "mcy_program_reopen", { p_program_id: PROGRAM, p_expected_revision: 5 }],
    [{ action: "early_access_remove_member", memberId: MEMBER, reason: "conduct", blockReenroll: true }, "mcy_program_remove_member", { p_member_id: MEMBER, p_reason: "conduct", p_block: true }],
    [{ action: "early_access_drop_from_waitlist", memberId: MEMBER }, "mcy_program_drop_from_waitlist", { p_member_id: MEMBER }],
    [{ action: "early_access_admit_from_waitlist", programId: PROGRAM, expectedRevision: 6 }, "mcy_program_admit_from_waitlist", { p_program_id: PROGRAM, p_expected_revision: 6 }],
    // "Chép email" (tests/owner-contact-copy.test.mjs covers its strict answer reader and codes).
    [{ action: "early_access_copy_contact", memberId: MEMBER.toUpperCase() }, "mcy_owner_copy_member_contact", { p_member_id: MEMBER },
      { source: "program_member", id: MEMBER, email: "learner.fictional@example.test", copied_at: "2026-12-09T03:00:00.123456+00:00" }],
  ];
  assert.deepEqual(cases.map(c => c[0].action).filter((a, i, all) => all.indexOf(a) === i).sort(), [...EARLY_ACCESS_OWNER_ACTIONS].sort());
  for (const [payload, name, args, data = { ok: true }] of cases) {
    const s = server({ data, error: null });
    assert.deepEqual(await handleEarlyAccessOwner(payload, ACTOR, s), { status: 200, body: data }, payload.action);
    assert.deepEqual(s.calls, [{ name, args: { p_actor: ACTOR, ...args } }]);
  }
  for (const action of ["read_ai", "live_staff_read", "early_access", "early_access_delete", undefined]) {
    const s = server();
    assert.equal(await handleEarlyAccessOwner({ action }, ACTOR, s), null);
    assert.equal(s.calls.length, 0);
  }
});

test("owner: off-contract fields are refused before any RPC (no actor override, closed lists, limits)", async () => {
  const bad = [
    { action: "early_access_list", actor: OTHER }, { action: "early_access_get" }, { action: "early_access_get", programId: PROGRAM, auditLimit: 0 },
    { action: "early_access_get", programId: PROGRAM, auditLimit: 201 }, { action: "early_access_get", programId: "x" },
    create({ p_actor: OTHER }), create({ featureKey: "ai_coach" }), create({ capacity: 0 }), create({ capacity: 501 }), create({ capacity: 2.5 }),
    create({ key: "A" }), create({ key: "Chut Wave" }), create({ title: " padded " }), create({ title: "" }), create({ title: "x".repeat(121) }),
    create({ title: "a\nb" }), create({ status: "closed" }), create({ opensAt: "tomorrow" }), create({ closesAt: "2027-01-31" }),
    create({ consentTextVersion: "DTS-1" }), (() => { const { capacity, ...rest } = create(); return rest; })(),
    update({ expectedRevision: -1 }), update({ capacity: 40 }), update({ key: "other" }), update({ status: "closed" }),
    { action: "early_access_add_capacity", programId: PROGRAM, expectedRevision: 1, delta: 0 },
    { action: "early_access_add_capacity", programId: PROGRAM, expectedRevision: 1, delta: 500 },
    { action: "early_access_add_capacity", programId: PROGRAM, expectedRevision: 1, delta: -500 },
    { action: "early_access_close", programId: PROGRAM }, { action: "early_access_reopen", programId: PROGRAM, expectedRevision: "1" },
    { action: "early_access_remove_member", memberId: MEMBER, reason: "waitlist_dropped", blockReenroll: false },
    { action: "early_access_remove_member", memberId: MEMBER, reason: "spam", blockReenroll: false },
    { action: "early_access_remove_member", memberId: MEMBER, reason: "conduct" },
    { action: "early_access_remove_member", memberId: MEMBER, reason: "conduct", blockReenroll: "true" },
    { action: "early_access_remove_member", memberId: MEMBER, reason: "conduct", blockReenroll: false, note: "free text" },
    { action: "early_access_drop_from_waitlist", memberId: MEMBER, reason: "other" },
    { action: "early_access_admit_from_waitlist", programId: PROGRAM },
  ];
  for (const payload of bad) {
    const s = server();
    assert.deepEqual(await handleEarlyAccessOwner(payload, ACTOR, s), { status: 400, body: { error: "invalid_request" } }, JSON.stringify(payload));
    assert.equal(s.calls.length, 0);
  }
  assert.deepEqual([...EARLY_ACCESS_REMOVE_REASONS].includes("waitlist_dropped"), false);
});

test("owner: errors map to named codes, unknown ones to early_access_unavailable; a non-object answer is never 200", async () => {
  const cases = [
    [{ code: "42501", message: "owner_required" }, 403, "owner_required"],
    [{ code: "PT409", message: "stale_revision" }, 409, "stale_revision"],
    [{ code: "PT409", message: "capacity_below_active" }, 409, "capacity_below_active"],
    [{ code: "PT409", message: "program_ended_create_new_wave" }, 409, "program_ended_create_new_wave"],
    [{ code: "PT409", message: "program_already_opened" }, 409, "program_already_opened"],
    [{ code: "PT409", message: "program_has_members" }, 409, "program_has_members"],
    [{ code: "PT409", message: "capacity_max" }, 409, "capacity_max"],
    [{ code: "22023", message: "capacity_out_of_range" }, 400, "capacity_out_of_range"],
    [{ code: "22023", message: "program_window_too_long" }, 400, "program_window_too_long"],
    [{ code: "22023", message: "member_not_found" }, 404, "member_not_found"],
    [{ code: "40001", message: "serialization" }, 503, "early_access_unavailable"],
  ];
  for (const [error, status, code] of cases) {
    assert.deepEqual(await handleEarlyAccessOwner({ action: "early_access_list" }, ACTOR, server({ data: null, error })), { status, body: { error: code } });
  }
  assert.deepEqual(await handleEarlyAccessOwner({ action: "early_access_list" }, ACTOR, server({ data: "x", error: null })), { status: 503, body: { error: "early_access_unavailable" } });
});

test("owner-control-plane dispatches early_access_* with the verified actor, after its own staging and email checks", async () => {
  const calls = [];
  const make = (env = { SUPABASE_URL: STAGING_URL }, identity = { id: ACTOR, email_confirmed_at: "2026-09-01T00:00:00Z" }) => createOwnerControlPlaneHandler({
    env: name => env[name],
    clients: () => ({
      user: { auth: { getUser: async () => ({ data: { user: identity }, error: null }) } },
      server: { rpc: async (name, args) => { calls.push({ name, args }); return { data: { purged_members: 0, programs: [] }, error: null }; } },
    }),
    readModels: async () => [],
    readJson: readBoundedJson,
    isBodyTooLarge: error => error instanceof RequestBodyTooLargeError,
    isBodyTimeout: error => error instanceof RequestBodyTimeoutError,
  });
  const post = (handler, body) => handler(new Request("https://edge.invalid", { method: "POST", headers: { authorization: "Bearer fictional", "content-type": "application/json" }, body: JSON.stringify(body) }));
  const ok = await post(make(), { action: "early_access_list" });
  assert.deepEqual([ok.status, await ok.json(), calls], [200, { purged_members: 0, programs: [] }, [{ name: "mcy_program_owner_list", args: { p_actor: ACTOR } }]]);
  calls.length = 0;
  assert.equal((await post(make({ SUPABASE_URL: "https://production.invalid" }), { action: "early_access_list" })).status, 404);
  assert.equal((await post(make(undefined, { id: ACTOR, email_confirmed_at: null }), { action: "early_access_list" })).status, 401);
  assert.equal(calls.length, 0);
});

test("static: the Edge entry keeps JWT verification and the new modules never log or touch tables directly", () => {
  const config = readFileSync(new URL("../supabase/config.toml", import.meta.url), "utf8");
  const section = config.split(/^\[/m).find(part => part.startsWith("functions.mcy-early-access]"));
  assert.ok(section && /^verify_jwt\s*=\s*true\s*$/m.test(section), "mcy-early-access requires a JWT at the gateway");
  for (const file of ["supabase/functions/_shared/earlyAccessContract.ts", "supabase/functions/_shared/earlyAccessLearner.ts",
    "supabase/functions/_shared/earlyAccessOwner.ts", "supabase/functions/_shared/earlyAccessGate.ts", "supabase/functions/mcy-early-access/index.ts"]) {
    const source = readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
    assert.equal(/\bconsole\s*\./.test(source), false, `${file} must not log`);
    assert.equal(/\.from\(\s*["'`]/.test(source) || /\.(?:insert|upsert|update|delete)\(/.test(source), false, `${file}: RPC only`);
  }
});
