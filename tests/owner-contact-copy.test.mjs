// "Chép email" (plans/active/2026-12-09-owner-copy-contact.md): the owner-control-plane actions early_access_copy_contact and
// owner_feedback_copy_contact, the strict answer reader shared by Edge and screen, the screen helpers, and a static look at the
// migration's lock order. Fake rpc and fictional data: fixtures, not RLS, Owner-role or staging evidence (the database side is
// tests/owner-contact-copy-rehearsal.cjs, run with PGlite).
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { handleEarlyAccessOwner } from "../supabase/functions/_shared/earlyAccessOwner.ts";
import { feedbackCopyFailure, handleFeedbackOwner } from "../supabase/functions/_shared/feedbackOwner.ts";
import { createOwnerControlPlaneHandler } from "../supabase/functions/_shared/ownerControlPlane.ts";
import { readBoundedJson, RequestBodyTimeoutError, RequestBodyTooLargeError } from "../supabase/functions/_shared/boundedRequest.ts";
import { CONTACT_COPY_LIMITS, isContactCopyEmail, readContactCopy } from "../supabase/functions/_shared/ownerContactCopy.ts";
import {
  CONTACT_COPY_TEXT, contactCopyErrorView, copyText, copyWhenReady, feedbackCopyBlocked, feedbackCopyBody, memberCopyBlocked, memberCopyBody,
} from "../src/staff/ownerContactCopy.ts";

const OWNER = "cc000000-0000-4000-8000-0000000000aa";
const LEARNER = "cc000000-0000-4000-8000-0000000000bb";
const MEMBER = "cc000000-0000-4000-8000-0000000000b1";
const FEEDBACK = "cc000000-0000-4000-8000-0000000000f1";
const EMAIL = "learner.fictional@example.test";
const AT = "2026-12-09T03:00:00.123456+00:00";
const memberAnswer = (over = {}) => ({ source: "program_member", id: MEMBER, email: EMAIL, copied_at: AT, ...over });
const feedbackAnswer = (over = {}) => ({ source: "feedback", id: FEEDBACK, email: EMAIL, copied_at: AT, ...over });

function server(result) {
  const calls = [];
  return { calls, rpc: async (name, args) => { calls.push({ name, args }); return typeof result === "function" ? result(name, args) : result; } };
}
const member = (payload, result) => { const s = server(result); return handleEarlyAccessOwner(payload, OWNER, s).then(r => ({ r, calls: s.calls })); };
const feedback = (payload, result) => { const s = server(result); return handleFeedbackOwner(payload, OWNER, s).then(r => ({ r, calls: s.calls })); };

test("actions: each maps to its RPC with the token actor and returns exactly the logged answer", async () => {
  const m = await member({ action: "early_access_copy_contact", memberId: MEMBER }, { data: memberAnswer(), error: null });
  assert.deepEqual(m.r, { status: 200, body: memberAnswer() });
  assert.deepEqual(m.calls, [{ name: "mcy_owner_copy_member_contact", args: { p_actor: OWNER, p_member_id: MEMBER } }]);
  const f = await feedback({ action: "owner_feedback_copy_contact", feedbackId: FEEDBACK }, { data: feedbackAnswer(), error: null });
  assert.deepEqual(f.r, { status: 200, body: feedbackAnswer() });
  assert.deepEqual(f.calls, [{ name: "mcy_owner_copy_feedback_contact", args: { p_actor: OWNER, p_feedback_id: FEEDBACK } }]);
  // Each handler ignores the other's action (owner-control-plane tries both).
  assert.equal(await handleFeedbackOwner({ action: "early_access_copy_contact", memberId: MEMBER }, OWNER, server({})), null);
  assert.equal(await handleEarlyAccessOwner({ action: "owner_feedback_copy_contact", feedbackId: FEEDBACK }, OWNER, server({})), null);
});

test("input: extra keys, a missing or malformed id, or an actor in the body never reach the RPC (400)", async () => {
  const bad = [
    { action: "early_access_copy_contact" },
    { action: "early_access_copy_contact", memberId: "not-a-uuid" },
    { action: "early_access_copy_contact", memberId: 42 },
    { action: "early_access_copy_contact", memberId: MEMBER, actor: LEARNER },
    { action: "early_access_copy_contact", memberId: MEMBER, email: EMAIL },
  ];
  for (const payload of bad) {
    const { r, calls } = await member(payload, { data: memberAnswer(), error: null });
    assert.equal(r.status, 400, JSON.stringify(payload));
    assert.deepEqual(calls, [], JSON.stringify(payload));
  }
  const badFeedback = [
    { action: "owner_feedback_copy_contact" },
    { action: "owner_feedback_copy_contact", feedbackId: "x" },
    { action: "owner_feedback_copy_contact", feedbackId: FEEDBACK, p_actor: LEARNER },
    { action: "owner_feedback_copy_contact", feedbackId: FEEDBACK, source: "feedback" },
  ];
  for (const payload of badFeedback) {
    const { r, calls } = await feedback(payload, { data: feedbackAnswer(), error: null });
    assert.deepEqual(r, { status: 400, body: { error: "invalid_request" } }, JSON.stringify(payload));
    assert.deepEqual(calls, [], JSON.stringify(payload));
  }
});

test("answer: anything but the exact logged shape for the asked id is refused (503, nothing shown)", async () => {
  // answer: a valid answer builder; other: the other source and id (a right-looking answer for the wrong subject).
  const wrong = (answer, otherSource, otherId) => [
    null, "x", [], {},
    { ...answer(), extra: true },
    { source: answer().source, id: answer().id, email: EMAIL },
    answer({ source: otherSource }),
    answer({ id: otherId }),
    answer({ email: "no-at-sign" }),
    answer({ email: "a@b@c" }),
    answer({ email: "with space@example.test" }),
    answer({ email: `x${String.fromCharCode(0x200b)}@example.test` }),
    answer({ email: `${"a".repeat(CONTACT_COPY_LIMITS.emailMax)}@x` }),
    answer({ email: null }),
    answer({ copied_at: "yesterday" }),
    answer({ copied_at: null }),
  ];
  for (const data of wrong(memberAnswer, "feedback", FEEDBACK)) {
    const { r } = await member({ action: "early_access_copy_contact", memberId: MEMBER }, { data, error: null });
    assert.deepEqual(r, { status: 503, body: { error: "early_access_unavailable" } }, JSON.stringify(data));
  }
  for (const data of wrong(feedbackAnswer, "program_member", MEMBER)) {
    const { r } = await feedback({ action: "owner_feedback_copy_contact", feedbackId: FEEDBACK }, { data, error: null });
    assert.deepEqual(r, { status: 503, body: { error: "feedback_unavailable" } }, JSON.stringify(data));
  }
  // The reader normalises an upper-case id and accepts a "Z" time.
  assert.deepEqual(readContactCopy(memberAnswer({ id: MEMBER.toUpperCase(), copied_at: "2026-12-09T03:00:00Z" }), "program_member", MEMBER),
    memberAnswer({ copied_at: "2026-12-09T03:00:00Z" }));
  assert.equal(isContactCopyEmail("a@b"), true);
  assert.equal(isContactCopyEmail("ab"), false);
});

test("errors: consent off, limit and gone rows keep their own codes; nothing else leaks", async () => {
  const cases = [
    [{ code: "PT409", message: "contact_not_allowed" }, 409, "contact_not_allowed", 409, "contact_not_allowed"],
    [{ code: "PT429", message: "contact_copy_rate_limited" }, 429, "contact_copy_rate_limited", 429, "contact_copy_rate_limited"],
    [{ code: "PT409", message: "member_not_live" }, 409, "member_not_live", 503, "feedback_unavailable"],
    [{ code: "PT429", message: "something_else" }, 503, "early_access_unavailable", 503, "feedback_unavailable"],
    [{ code: "PT409", message: "stale_revision_unknown" }, 409, "early_access_conflict", 503, "feedback_unavailable"],
    [{ code: "22023", message: "member_not_found" }, 404, "member_not_found", 400, "invalid_request"],
    [{ code: "22023", message: "feedback_not_found" }, 400, "invalid_request", 404, "feedback_not_found"],
    [{ code: "42501", message: "owner_required" }, 403, "owner_required", 403, "owner_access_required"],
    [{ code: "40001", message: "serialization_failure" }, 503, "early_access_unavailable", 503, "feedback_unavailable"],
  ];
  for (const [error, mStatus, mCode, fStatus, fCode] of cases) {
    const m = await member({ action: "early_access_copy_contact", memberId: MEMBER }, { data: null, error });
    assert.deepEqual(m.r, { status: mStatus, body: { error: mCode } }, `member ${JSON.stringify(error)}`);
    const f = await feedback({ action: "owner_feedback_copy_contact", feedbackId: FEEDBACK }, { data: null, error });
    assert.deepEqual(f.r, { status: fStatus, body: { error: fCode } }, `feedback ${JSON.stringify(error)}`);
  }
  // A copy refusal never reads as "someone edited this feedback".
  assert.notEqual(feedbackCopyFailure({ code: "PT409", message: "contact_not_allowed" }).body.error, "feedback_changed");
  assert.notEqual(feedbackCopyFailure({ code: "PT409", message: "x" }).body.error, "feedback_changed");
});

test("owner-control-plane routes both copy actions with the verified token actor; a non-Owner gets 403", async () => {
  const seen = [];
  const handler = createOwnerControlPlaneHandler({
    env: name => (name === "SUPABASE_URL" ? "https://mhumbczqrzutdnraafhs.supabase.co" : undefined),
    clients: () => ({
      user: { auth: { getUser: async token => ({ data: { user: { id: token === "owner" ? OWNER : LEARNER, email_confirmed_at: "2026-12-01T00:00:00Z" } }, error: null }) } },
      server: { rpc: async (name, args) => {
        seen.push({ name, args });
        if (args.p_actor !== OWNER) return { data: null, error: { code: "42501", message: "owner_required" } };
        return { data: name === "mcy_owner_copy_member_contact" ? memberAnswer() : feedbackAnswer(), error: null };
      } },
    }),
    readModels: async () => [],
    readJson: readBoundedJson,
    isBodyTooLarge: error => error instanceof RequestBodyTooLargeError,
    isBodyTimeout: error => error instanceof RequestBodyTimeoutError,
  });
  const call = async (token, body) => {
    const response = await handler(new Request("https://edge.invalid/functions/v1/owner-control-plane", {
      method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify(body),
    }));
    return { status: response.status, body: await response.json() };
  };
  assert.deepEqual(await call("owner", memberCopyBody(MEMBER)), { status: 200, body: memberAnswer() });
  assert.deepEqual(await call("owner", feedbackCopyBody(FEEDBACK)), { status: 200, body: feedbackAnswer() });
  assert.equal((await call("teacher-or-learner", memberCopyBody(MEMBER))).status, 403);
  assert.equal((await call("teacher-or-learner", feedbackCopyBody(FEEDBACK))).status, 403);
  assert.deepEqual(seen.map(s => [s.name, s.args.p_actor]), [
    ["mcy_owner_copy_member_contact", OWNER], ["mcy_owner_copy_feedback_contact", OWNER],
    ["mcy_owner_copy_member_contact", LEARNER], ["mcy_owner_copy_feedback_contact", LEARNER],
  ]);
});

test("screen helpers: request bodies, disabled reasons, refusal copy and the clipboard fallback", async () => {
  assert.deepEqual(memberCopyBody(MEMBER), { action: "early_access_copy_contact", memberId: MEMBER });
  assert.deepEqual(feedbackCopyBody(FEEDBACK), { action: "owner_feedback_copy_contact", feedbackId: FEEDBACK });
  assert.equal(memberCopyBlocked({ allow_contact: false, email: null }), CONTACT_COPY_TEXT.memberNoConsent);
  assert.equal(memberCopyBlocked({ allow_contact: true, email: null }), CONTACT_COPY_TEXT.memberNoEmail);
  assert.equal(memberCopyBlocked({ allow_contact: true, email: EMAIL }), null);
  assert.equal(feedbackCopyBlocked({ from_account: false, contact_email: null }), CONTACT_COPY_TEXT.feedbackGuest);
  assert.equal(feedbackCopyBlocked({ from_account: true, contact_email: null }), CONTACT_COPY_TEXT.feedbackNoContact);
  assert.equal(feedbackCopyBlocked({ from_account: true, contact_email: EMAIL }), null);
  assert.equal(CONTACT_COPY_TEXT.done, "Đã chép email (đã ghi nhật ký).");

  assert.deepEqual(contactCopyErrorView("contact_not_allowed", true), { message: CONTACT_COPY_TEXT.notAllowed, reload: true, forbidden: false });
  assert.deepEqual(contactCopyErrorView("member_not_live", true), { message: CONTACT_COPY_TEXT.notLive, reload: true, forbidden: false });
  assert.deepEqual(contactCopyErrorView("feedback_not_found", true), { message: CONTACT_COPY_TEXT.feedbackGone, reload: true, forbidden: false });
  assert.deepEqual(contactCopyErrorView("contact_copy_rate_limited", true), { message: CONTACT_COPY_TEXT.limited, reload: false, forbidden: false });
  assert.equal(contactCopyErrorView("owner_access_required", true).forbidden, true);
  assert.equal(contactCopyErrorView("network", false).message, CONTACT_COPY_TEXT.offline);
  assert.equal(contactCopyErrorView("early_access_unavailable", true).message, CONTACT_COPY_TEXT.failed);

  const original = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  const setNavigator = value => Object.defineProperty(globalThis, "navigator", { value, configurable: true, writable: true });
  try {
    const written = [];
    setNavigator({ clipboard: { writeText: async text => { written.push(text); } } });
    assert.equal(await copyText(EMAIL), true);
    assert.deepEqual(written, [EMAIL]);
    setNavigator({ clipboard: { writeText: async () => { throw new Error("NotAllowedError"); } } });
    assert.equal(await copyText(EMAIL), false);
    setNavigator({});
    assert.equal(await copyText(EMAIL), false);
    assert.equal(await copyText(""), false);
  } finally {
    if (original) Object.defineProperty(globalThis, "navigator", original);
    else delete globalThis.navigator;
  }
});

test("copyWhenReady: ClipboardItem path starts the write inside the click; writeText path after the answer; refusals copy nothing", async () => {
  const originalNav = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  const originalItem = Object.getOwnPropertyDescriptor(globalThis, "ClipboardItem");
  const setNavigator = value => Object.defineProperty(globalThis, "navigator", { value, configurable: true, writable: true });
  class FakeItem { constructor(items) { this.items = items; } }
  const pick = res => (res.code ? null : res.email);
  const deferred = () => { let resolve; const promise = new Promise(r => { resolve = r; }); return { promise, resolve }; };
  try {
    // 1. ClipboardItem: write() is called synchronously, before the answer exists, with a promise of the Blob.
    Object.defineProperty(globalThis, "ClipboardItem", { value: FakeItem, configurable: true, writable: true });
    const items = [];
    const texts = [];
    let writeText = 0;
    setNavigator({ clipboard: {
      write: async list => { items.push(list); texts.push(await (await list[0].items["text/plain"]).text()); },
      writeText: async () => { writeText += 1; },
    } });
    const answer = deferred();
    const outcome = copyWhenReady(answer.promise, pick);
    assert.equal(items.length, 1, "write started inside the click, before the server answered");
    answer.resolve({ code: null, email: EMAIL });
    assert.deepEqual(await outcome, { value: { code: null, email: EMAIL }, email: EMAIL, copied: true });
    assert.deepEqual(texts, [EMAIL]);
    assert.equal(writeText, 0);
    // A refusal rejects the Blob promise: nothing is written, no writeText either.
    const refused = await copyWhenReady(Promise.resolve({ code: "contact_not_allowed" }), pick);
    assert.deepEqual(refused, { value: { code: "contact_not_allowed" }, email: null, copied: false });
    assert.deepEqual(texts, [EMAIL]);
    assert.equal(writeText, 0);
    // write() refused (Safari without a gesture): writeText after the answer, then the selectable-text fallback.
    setNavigator({ clipboard: { write: async () => { throw new Error("NotAllowedError"); }, writeText: async () => { throw new Error("NotAllowedError"); } } });
    assert.deepEqual(await copyWhenReady(Promise.resolve({ code: null, email: EMAIL }), pick), { value: { code: null, email: EMAIL }, email: EMAIL, copied: false });

    // 2. No ClipboardItem: writeText after the answer.
    delete globalThis.ClipboardItem;
    const written = [];
    setNavigator({ clipboard: { write: async () => { throw new Error("must not be used"); }, writeText: async text => { written.push(text); } } });
    assert.deepEqual(await copyWhenReady(Promise.resolve({ code: null, email: EMAIL }), pick), { value: { code: null, email: EMAIL }, email: EMAIL, copied: true });
    assert.deepEqual(written, [EMAIL]);
    assert.deepEqual(await copyWhenReady(Promise.resolve({ code: "stale" }), pick), { value: { code: "stale" }, email: null, copied: false });
    assert.deepEqual(written, [EMAIL]);
    // No clipboard at all: the email still comes back for the selectable text.
    setNavigator({});
    assert.deepEqual(await copyWhenReady(Promise.resolve({ code: null, email: EMAIL }), pick), { value: { code: null, email: EMAIL }, email: EMAIL, copied: false });
  } finally {
    if (originalNav) Object.defineProperty(globalThis, "navigator", originalNav);
    else delete globalThis.navigator;
    if (originalItem) Object.defineProperty(globalThis, "ClipboardItem", originalItem);
    else delete globalThis.ClipboardItem;
  }
});

test("migration (static): Owner check, then limit, then account row before the member/feedback row; audit in the same call", () => {
  const sql = readFileSync(new URL("../supabase/migrations/20261209015848_owner_contact_copy_audit.sql", import.meta.url), "utf8");
  for (const name of ["mcy_owner_copy_member_contact", "mcy_owner_copy_feedback_contact"]) {
    const start = sql.indexOf(`create function public.${name}(`);
    assert.ok(start > 0, name);
    const body = sql.slice(start, sql.indexOf("end $$;", start));
    assert.match(body, /security definer set search_path = ''/, name);
    const at = text => { const i = body.indexOf(text); assert.ok(i > 0, `${name}: ${text}`); return i; };
    assert.ok(at("private.mcy_live_require_owner(p_actor)") < at("private.mcy_contact_copy_admit(p_actor)"), `${name}: Owner before limit`);
    assert.ok(at("private.mcy_contact_copy_admit(p_actor)") < at("for key share"), `${name}: limit before locks`);
    assert.ok(at("for key share") < at("for share;"), `${name}: account row before the subject row`);
    assert.ok(at("for share;") < at("private.mcy_contact_copy_write("), `${name}: consent checked before the audit row`);
    assert.ok(at("contact_not_allowed") < at("private.mcy_contact_copy_write("), `${name}: refusal before the audit row`);
  }
  assert.match(sql, /grant execute on function public\.mcy_owner_copy_member_contact\(uuid, uuid\), public\.mcy_owner_copy_feedback_contact\(uuid, uuid\)\s+to service_role;/);
  assert.match(sql, /revoke all on table private\.mcy_owner_contact_copies from public, anon, authenticated, service_role;/);
  assert.match(sql, />= 200/);
});
