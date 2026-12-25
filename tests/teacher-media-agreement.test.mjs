// Teacher media agreement 'teacher-media-0.2' (0.1 plus one part B paragraph, Owner 25/12; plan plans/active/2026-12-25-bai-doc-web.md; first version: plan plans/active/2026-12-20-teacher-media-agreement.md, steps 2-3): the shared
// contract is the Owner-approved draft text word for word, its hash is the one the migration stores, and the teacher control plane
// actions validate, gate (B10 MFA), map errors and refuse unexpected answers. Offline: fake clients, fictional example.test users.
// The database behaviour itself is in tests/teacher-media-agreement-rehearsal.cjs (PGlite, not in CI).
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createTeacherControlPlaneHandler } from "../supabase/functions/_shared/teacherControlPlane.ts";
import { readBoundedJson, RequestBodyTimeoutError, RequestBodyTooLargeError } from "../supabase/functions/_shared/boundedRequest.ts";
import {
  isTeacherAgreementList,
  isTeacherAgreementState,
  TEACHER_AGREEMENT_ERRORS,
  TEACHER_MEDIA_AGREEMENT_TEXT,
  TEACHER_MEDIA_AGREEMENT_TEXT_HASH,
  TEACHER_MEDIA_AGREEMENT_VERSION,
  teacherMediaAgreementCanonicalText,
} from "../supabase/functions/_shared/teacherMediaAgreementContract.ts";

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const draft = read("docs/release/drafts/teacher-media-agreement-0.2.vi.md");
const migration = read("supabase/migrations/20261225180000_reading_web_publication.sql");
const firstMigration = read("supabase/migrations/20261222024433_teacher_media_agreement.sql");

const STAGING_URL = "https://mhumbczqrzutdnraafhs.supabase.co";
const TEACHER_ID = "22222222-2222-4222-8222-222222222222";
const REQUEST_ID = "66666666-6666-4666-8666-666666666666";
const VALID_TOKEN = "verified-access-token";
const HASH_SECRET = "local-test-hash-secret-with-at-least-32-characters";
const HASH = TEACHER_MEDIA_AGREEMENT_TEXT_HASH;
const V = TEACHER_MEDIA_AGREEMENT_VERSION;

const state = (over = {}) => ({ status: "agreed_a", part_a: true, part_b: false, agreed_version: V, current_version: V,
  current_text_hash: HASH, required: false, last_event_at: "2026-12-21T01:02:03.456+00:00", ...over });
const NONE = state({ status: "none", part_a: false, agreed_version: null, last_event_at: null });

test("every text part is the approved draft section 2, word for word", () => {
  const section = draft.split(/^## /m).find(part => part.startsWith("2"));
  assert.ok(section, "draft section 2 exists");
  const plainSection = section.replace(/\*\*/g, "");
  const parts = [TEACHER_MEDIA_AGREEMENT_TEXT.title, TEACHER_MEDIA_AGREEMENT_TEXT.intro,
    TEACHER_MEDIA_AGREEMENT_TEXT.partA.heading, ...TEACHER_MEDIA_AGREEMENT_TEXT.partA.paragraphs,
    TEACHER_MEDIA_AGREEMENT_TEXT.partB.heading, ...TEACHER_MEDIA_AGREEMENT_TEXT.partB.paragraphs,
    ...TEACHER_MEDIA_AGREEMENT_TEXT.common, TEACHER_MEDIA_AGREEMENT_TEXT.buttons.agree, TEACHER_MEDIA_AGREEMENT_TEXT.buttons.later];
  for (const part of parts) {
    assert.ok(part.trim().length > 0);
    assert.ok(plainSection.includes(part), `not in the draft verbatim: ${part.slice(0, 60)}`);
  }
  assert.equal(TEACHER_MEDIA_AGREEMENT_TEXT.partA.paragraphs.length, 2);
  assert.equal(TEACHER_MEDIA_AGREEMENT_TEXT.partB.paragraphs.length, 3);
  assert.equal(TEACHER_MEDIA_AGREEMENT_TEXT.common.length, 6);
});

test("the hash constant is SHA-256 of the canonical text, and the migration stores that text and asserts that hash", () => {
  const canonical = teacherMediaAgreementCanonicalText();
  assert.equal(createHash("sha256").update(canonical, "utf8").digest("hex"), HASH);
  const stored = migration.match(/\$agreement\$([\s\S]*?)\$agreement\$/);
  assert.ok(stored, "migration embeds the text");
  assert.equal(stored[1], canonical, "migration text = shared contract text");
  assert.ok(migration.includes(`<> '${HASH}'`), "migration refuses a different hash");
  // Version 0.1 stays what teachers agreed to: its stored text is never edited, and 0.2 only adds the one part B paragraph.
  const first = firstMigration.match(/\$agreement\$([\s\S]*?)\$agreement\$/)[1];
  assert.equal(createHash("sha256").update(first, "utf8").digest("hex"), "b6b1331f07432234cc115fbfeb38d93149b55288f6f0ad5ee4600d4111cc02d7");
  assert.equal(canonical.replace(`${TEACHER_MEDIA_AGREEMENT_TEXT.partB.paragraphs[1]}\n`, ""), first);
  assert.ok(migration.includes(`'${V}'`));
  assert.doesNotMatch(canonical, /\*\*|Cần người có chuyên môn|Owner xác nhận/, "no markdown or reviewer notes in the stored text");
});

test("the migration keeps the agreed boundaries", () => {
  assert.match(firstMigration, /revoke all on table private\.mcy_teacher_agreement_versions, private\.mcy_teacher_agreement_current, private\.mcy_teacher_agreements\s+from public, anon, authenticated, service_role;/);
  assert.match(firstMigration, /errcode = 'PT409', message = 'agreement_version_stale'/);
  assert.match(firstMigration, /errcode = 'PT409', message = 'agreement_text_changed'/);
  // One per-user lock (the auth.users row) for every agreement writer. The only advisory locks are the Owner's 'remove' decision,
  // which hides through the LC3 path and so takes its locks in its order (display config, then the item), and nothing else.
  const decide = firstMigration.match(/create function public\.mcy_teacher_agreement_withdrawal_decide\([\s\S]*?\nend \$\$;/);
  assert.ok(decide, "the decide function exists");
  assert.doesNotMatch(firstMigration.replace(decide[0], ""), /pg_advisory/, "no advisory lock outside the Owner's decision");
  assert.deepEqual([...decide[0].matchAll(/pg_advisory_xact_lock\(pg_catalog\.hashtextextended\('([a-z-]+)/g)].map(m => m[1]),
    ["mcy-display-config", "mcy-content-item"], "the LC3 lock order");
  assert.match(firstMigration, /values \('teacher_media_agreement_required',[\s\S]*?false\);/, "switch ships OFF");
  // The withdraw hook only opens a review case: it hides nothing and never raises (its own failures are caught and audited).
  const hook = firstMigration.match(/create function private\.mcy_teacher_agreement_after_withdraw_a\([\s\S]*?\nend \$\$;/);
  assert.ok(hook, "the hook exists");
  assert.doesNotMatch(hook[0], /mcy_td_hide_items|raise exception/, "the hook hides nothing and raises nothing");
  assert.match(hook[0], /exception when others then/, "the hook's own failures are swallowed");
  assert.doesNotMatch(firstMigration, /errcode = '(40001|40P01)'/);
  assert.doesNotMatch(firstMigration, /@(?!example\.test)[a-z0-9-]+\.[a-z]/i, "no real address");
  for (const fn of ["mcy_teacher_agreement_record", "mcy_teacher_agreement_status", "mcy_teacher_agreement_list", "mcy_teacher_agreement_invite_notice"]) {
    assert.match(firstMigration, new RegExp(`create function public\\.${fn}\\([\\s\\S]*?security definer set search_path = ''`), fn);
  }
});

test("contract validators accept only consistent states", () => {
  assert.equal(isTeacherAgreementState(state()), true);
  assert.equal(isTeacherAgreementState(NONE), true);
  assert.equal(isTeacherAgreementState(state({ status: "agreed_a_b", part_b: true })), true);
  assert.equal(isTeacherAgreementState(state({ status: "withdrawn_a", part_a: false })), true);
  assert.equal(isTeacherAgreementState(state({ status: "needs_reagree", current_version: "teacher-media-0.3" })), true);
  for (const bad of [state({ extra: 1 }), state({ status: "agreed_a", part_b: true }), state({ part_a: false, part_b: true }),
    state({ status: "agreed_a", agreed_version: "teacher-media-0.0" }), state({ status: "none" }), state({ current_text_hash: "x" }),
    state({ status: "unknown" }), state({ last_event_at: "yesterday" }), null, [], "agreed"]) {
    assert.equal(isTeacherAgreementState(bad), false, JSON.stringify(bad));
  }
  const row = { user_id: TEACHER_ID, active: true, status: "agreed_a", part_a: true, part_b: false, agreed_version: V, last_event_at: state().last_event_at };
  assert.equal(isTeacherAgreementList({ current_version: V, current_text_hash: HASH, required: false, teachers: [row] }), true);
  assert.equal(isTeacherAgreementList({ current_version: V, current_text_hash: HASH, required: false, teachers: [{ ...row, email: "x@example.test" }] }), false);
  assert.equal(isTeacherAgreementList({ current_version: V, current_text_hash: HASH, required: false, teachers: [{ ...row, user_id: "nope" }] }), false);
  assert.deepEqual(Object.keys(TEACHER_AGREEMENT_ERRORS), ["invalid", "forbidden", "conflict", "unavailable"]);
});

function harness(options = {}) {
  const env = new Map(Object.entries({ SUPABASE_URL: STAGING_URL, MCY_TEACHER_API_ENABLED: "true", MCY_TEACHER_INVITE_HASH_SECRET: HASH_SECRET, ...options.env }));
  const calls = [];
  const hashed = [];
  const identity = options.identity ?? { id: TEACHER_ID, email: " Teacher@Example.test ", email_confirmed_at: "2026-09-01T00:00:00Z" };
  const responses = options.responses ?? {};
  const handler = createTeacherControlPlaneHandler({
    env: name => env.get(name),
    clients: () => ({
      user: {
        auth: { getUser: async token => ({ data: { user: token === VALID_TOKEN ? identity : null }, error: null }) },
        from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { display_name: "Fictional Teacher" }, error: null }) }) }) }),
      },
      server: {
        rpc: async (name, args) => {
          calls.push({ name, args });
          const response = responses[name];
          if (typeof response === "function") return response(args);
          if (response) return response;
          if (name === "mcy_staff_mfa_policy") return { data: { role: "teacher", revoke_before: null }, error: null };
          if (name === "mcy_teacher_agreement_status") return { data: NONE, error: null };
          if (name === "mcy_teacher_agreement_record") return { data: { changed: true, agreement: state() }, error: null };
          return { data: null, error: null };
        },
        auth: { admin: { inviteUserByEmail: async () => { throw new Error("not used"); } } },
      },
    }),
    readJson: readBoundedJson,
    isBodyTooLarge: error => error instanceof RequestBodyTooLargeError,
    isBodyTimeout: error => error instanceof RequestBodyTimeoutError,
    hashInviteEmail: async (email, secret) => { assert.equal(secret, HASH_SECRET); hashed.push(email); return "f".repeat(64); },
  });
  const call = async body => {
    const response = await handler(new Request("https://function.invalid/teacher-control-plane", {
      method: "POST", headers: { Authorization: `Bearer ${VALID_TOKEN}`, "Content-Type": "application/json" }, body: JSON.stringify(body),
    }));
    return { status: response.status, body: await response.json() };
  };
  return { call, calls, hashed };
}

const record = (over = {}) => ({ action: "record_agreement", version_id: V, part_a: true, part_b: false, source: "first_screen", request_id: REQUEST_ID, ...over });
const withdraw = (over = {}) => ({ action: "withdraw_agreement", version_id: V, part: "a", source: "personal", request_id: REQUEST_ID, ...over });

test("get_agreement_status hashes the verified address (never the body's) and returns the state", async () => {
  const h = harness();
  assert.deepEqual(await h.call({ action: "get_agreement_status", email: "other@example.test" }), { status: 200, body: { agreement: NONE } });
  assert.deepEqual(h.hashed, ["teacher@example.test"]);
  assert.deepEqual(h.calls.at(-1), { name: "mcy_teacher_agreement_status", args: { p_actor_id: TEACHER_ID, p_email_hash: "f".repeat(64) } });
});

test("record and withdraw send exactly the agreed RPC arguments", async () => {
  const h = harness();
  assert.deepEqual(await h.call(record({ part_b: true, request_id: REQUEST_ID.toUpperCase() })), { status: 200, body: { changed: true, agreement: state() } });
  assert.deepEqual(h.calls.at(-1).args, { p_actor_id: TEACHER_ID, p_email_hash: "f".repeat(64), p_event: "agree", p_version_id: V,
    p_text_hash: HASH, p_part_a: true, p_part_b: true, p_source: "first_screen", p_request_id: REQUEST_ID });
  await h.call(withdraw());
  assert.deepEqual([h.calls.at(-1).args.p_event, h.calls.at(-1).args.p_part_a, h.calls.at(-1).args.p_part_b], ["withdraw", true, true], "withdrawing A also withdraws B");
  await h.call(withdraw({ part: "b" }));
  assert.deepEqual([h.calls.at(-1).args.p_part_a, h.calls.at(-1).args.p_part_b], [false, true]);
});

test("bad requests are 400 invalid_agreement before any agreement RPC; another text version is 409 stale", async () => {
  const h = harness();
  for (const body of [record({ part_a: false }), record({ part_a: "true" }), record({ part_b: undefined }), record({ source: "email" }),
    record({ request_id: "not-a-uuid" }), record({ version_id: "v1" }), withdraw({ part: "ab" }), withdraw({ request_id: undefined })]) {
    assert.deepEqual(await h.call(body), { status: 400, body: { error: "invalid_agreement" } }, JSON.stringify(body));
  }
  assert.deepEqual(await h.call(record({ version_id: "teacher-media-0.3" })), { status: 409, body: { error: "agreement_version_stale" } });
  assert.equal(h.calls.filter(c => c.name.startsWith("mcy_teacher_agreement")).length, 0);
});

test("a withdrawal never depends on the build's text: another version is sent on, and a differing database text still answers 200", async () => {
  const other = state({ status: "needs_reagree", part_b: false, current_version: "teacher-media-0.3", current_text_hash: "e".repeat(64) });
  const h = harness({ responses: { mcy_teacher_agreement_record: { data: { changed: true, agreement: other }, error: null } } });
  assert.deepEqual(await h.call(withdraw({ part: "b", version_id: "teacher-media-0.3" })), { status: 200, body: { changed: true, agreement: other } });
  assert.deepEqual([h.calls.at(-1).args.p_event, h.calls.at(-1).args.p_version_id, h.calls.at(-1).args.p_text_hash], ["withdraw", "teacher-media-0.3", HASH]);
  // An agreement to the same differing text is not reported as a success.
  const agreed = harness({ responses: { mcy_teacher_agreement_record: { data: { changed: true, agreement: other }, error: null } } });
  assert.deepEqual(await agreed.call(record()), { status: 503, body: { error: "agreement_text_unavailable" } });
  // A malformed answer to a withdrawal is still refused.
  const odd = harness({ responses: { mcy_teacher_agreement_record: { data: { changed: true, agreement: { ...other, extra: 1 } }, error: null } } });
  assert.deepEqual(await odd.call(withdraw()), { status: 503, body: { error: "teacher_service_unavailable" } });
});

test("database refusals map to the agreed codes; unknown failures and odd answers are 503", async () => {
  const cases = [
    [{ code: "22023", message: "invalid_teacher_agreement" }, 400, "invalid_agreement"],
    [{ code: "42501", message: "teacher_agreement_access_required" }, 403, "workspace_access_required"],
    [{ code: "PT409", message: "agreement_version_stale" }, 409, "agreement_version_stale"],
    [{ code: "PT409", message: "agreement_withdraw_required" }, 409, "agreement_withdraw_required"],
    [{ code: "PT409", message: "agreement_text_changed" }, 409, "agreement_text_changed"],
    [{ code: "PT409", message: "something else" }, 503, "teacher_service_unavailable"],
    [{ code: "40001", message: "x" }, 503, "teacher_service_unavailable"],
  ];
  for (const [error, status, code] of cases) {
    const h = harness({ responses: { mcy_teacher_agreement_record: { data: null, error } } });
    assert.deepEqual(await h.call(record()), { status, body: { error: code } }, JSON.stringify(error));
  }
  for (const data of [state(), { changed: true, agreement: state({ extra: true }) }, { changed: "yes", agreement: state() },
    { changed: true, agreement: state(), email: "x@example.test" }]) {
    const h = harness({ responses: { mcy_teacher_agreement_record: { data, error: null } } });
    assert.deepEqual(await h.call(record()), { status: 503, body: { error: "teacher_service_unavailable" } });
  }
  const other = harness({ responses: { mcy_teacher_agreement_status: { data: state({ status: "needs_reagree", current_version: "teacher-media-0.3" }), error: null } } });
  assert.deepEqual(await other.call({ action: "get_agreement_status" }), { status: 503, body: { error: "agreement_text_unavailable" } }, "database text differs from this build");
  const noSecret = harness({ env: { MCY_TEACHER_INVITE_HASH_SECRET: "short" } });
  assert.deepEqual(await noSecret.call({ action: "get_agreement_status" }), { status: 503, body: { error: "teacher_service_unavailable" } });
});

test("the B10 MFA gate runs before every agreement action", async () => {
  for (const body of [{ action: "get_agreement_status" }, record(), withdraw(), { action: "list_agreement_status" }]) {
    const h = harness({ env: { MCY_STAFF_MFA_TEACHER_REQUIRED: "true" } });
    const answer = await h.call(body);
    assert.equal(answer.status, 403);
    assert.match(answer.body.error, /^mfa_(required|enrollment_required)$/);
    assert.deepEqual(h.calls.map(c => c.name), ["mcy_staff_mfa_policy"]);
  }
  // An invitee holds no staff role yet: the gate lets the first-screen agreement through.
  const invitee = harness({ env: { MCY_STAFF_MFA_TEACHER_REQUIRED: "true" }, responses: { mcy_staff_mfa_policy: { data: { role: null, revoke_before: null }, error: null } } });
  assert.equal((await invitee.call(record())).status, 200);
});

test("Owner list: ids, flags, versions only; others are 403 owner_access_required", async () => {
  const row = { user_id: TEACHER_ID, active: true, status: "agreed_a_b", part_a: true, part_b: true, agreed_version: V, last_event_at: state().last_event_at };
  const list = { current_version: V, current_text_hash: HASH, required: false, teachers: [row] };
  const h = harness({ responses: { mcy_teacher_agreement_list: { data: list, error: null } } });
  assert.deepEqual(await h.call({ action: "list_agreement_status" }), { status: 200, body: { agreements: list } });
  assert.deepEqual(h.calls.at(-1), { name: "mcy_teacher_agreement_list", args: { p_actor_id: TEACHER_ID } });
  assert.deepEqual(h.hashed, [], "the Owner list needs no address hash");
  const refused = harness({ responses: { mcy_teacher_agreement_list: { data: null, error: { code: "42501", message: "owner_access_required" } } } });
  assert.deepEqual(await refused.call({ action: "list_agreement_status" }), { status: 403, body: { error: "owner_access_required" } });
  const leaky = harness({ responses: { mcy_teacher_agreement_list: { data: { ...list, teachers: [{ ...row, public_name: "Fictional" }] }, error: null } } });
  assert.deepEqual(await leaky.call({ action: "list_agreement_status" }), { status: 503, body: { error: "teacher_service_unavailable" } });
});

test("accept_invite: the activation gate's refusal is 409 media_agreement_required; other conflicts keep workspace_conflict", async () => {
  const gated = harness({ responses: { mcy_teacher_accept_own_invite: { data: null, error: { code: "PT409", message: "teacher_media_agreement_required" } } } });
  assert.deepEqual(await gated.call({ action: "accept_invite" }), { status: 409, body: { error: "media_agreement_required" } });
  const other = harness({ responses: { mcy_teacher_accept_own_invite: { data: null, error: { code: "PT409", message: "Invitation changed; reload" } } } });
  assert.deepEqual(await other.call({ action: "accept_invite" }), { status: 409, body: { error: "workspace_conflict" } });
});
