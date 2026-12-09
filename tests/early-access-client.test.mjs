import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  createEarlyAccessClient, EARLY_ACCESS_FUNCTION, EARLY_ACCESS_MESSAGES_VI_DRAFT, earlyAccessErrorOf, newEarlyAccessJoin, parseEarlyAccessJoin,
  parseEarlyAccessContact, parseEarlyAccessLeave, parseEarlyAccessStatus, supabaseEarlyAccessInvoke,
} from "../src/backend/earlyAccessClient.ts";
import { EARLY_ACCESS_ERRORS } from "../supabase/functions/_shared/earlyAccessContract.ts";

// Early access 1a: the learner client of `mcy-early-access`. Pure functions with an injected invoke; fictional data, no network.
const PROGRAM = "5e000000-0000-4000-8000-0000000000a1";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const program = (over = {}) => ({ id: PROGRAM, key: "chut-wave-1", title: "Đợt 1", feature_key: "chut_assistant", state: "open",
  opens_at: "2026-12-10T00:00:00+00:00", closes_at: "2027-01-31T00:00:00+00:00", capacity: 30, seats_left: 3, consent_text_version: "dts-1",
  membership: null, blocked: false, ...over });
const membership = (over = {}) => ({ status: "waitlist", joined_at: "2026-12-11T08:00:00.123+00:00", admitted_at: null, ended_at: null,
  allow_contact: false, consent_version: "dts-1", waitlist_position: 2, ...over });

test("status parser: the contract shape only; one bad programme drops the whole answer", () => {
  const parsed = parseEarlyAccessStatus({ email_confirmed: true, programs: [program(), program({ id: "5e000000-0000-4000-8000-0000000000a2", membership: membership() })] });
  assert.equal(parsed.emailConfirmed, true);
  assert.equal(parsed.programs.length, 2);
  assert.deepEqual(parsed.programs[1].membership, { status: "waitlist", joinedAt: "2026-12-11T08:00:00.123+00:00", admittedAt: null, endedAt: null,
    allowContact: false, consentVersion: "dts-1", waitlistPosition: 2 });
  assert.deepEqual(parseEarlyAccessStatus({ email_confirmed: false, programs: [] }), { emailConfirmed: false, programs: [] });
  for (const bad of [null, [], { programs: [] }, { email_confirmed: "yes", programs: [] }, { email_confirmed: true, programs: {} },
    { email_confirmed: true, programs: [program({ feature_key: "ai_coach" })] }, { email_confirmed: true, programs: [program({ state: "draft" })] },
    { email_confirmed: true, programs: [program({ capacity: 501 })] }, { email_confirmed: true, programs: [program({ seats_left: -1 })] },
    { email_confirmed: true, programs: [program({ opens_at: "soon" })] }, { email_confirmed: true, programs: [program({ blocked: null })] },
    { email_confirmed: true, programs: [program({ id: "x" })] }, { email_confirmed: true, programs: [program({ membership: membership({ status: "banned" }) })] },
    { email_confirmed: true, programs: [program({ membership: membership({ waitlist_position: null }) })] },
    { email_confirmed: true, programs: [program({ membership: membership({ status: "active", admitted_at: "2026-12-11T09:00:00Z" }) })] },
    { email_confirmed: true, programs: [program({ membership: "active" })] }]) {
    assert.equal(parseEarlyAccessStatus(bad), null, JSON.stringify(bad));
  }
});

test("join and leave parsers", () => {
  assert.deepEqual(parseEarlyAccessJoin({ result: "waitlist", repeat: false, program_id: PROGRAM, waitlist_position: 1, seats_left: 0 }),
    { result: "waitlist", repeat: false, programId: PROGRAM, waitlistPosition: 1, seatsLeft: 0 });
  assert.deepEqual(parseEarlyAccessJoin({ result: "blocked", repeat: false, program_id: PROGRAM, waitlist_position: null, seats_left: null }),
    { result: "blocked", repeat: false, programId: PROGRAM, waitlistPosition: null, seatsLeft: null });
  for (const bad of [null, { result: "joined", repeat: false, program_id: PROGRAM, waitlist_position: null, seats_left: 1 },
    { result: "active", program_id: PROGRAM, waitlist_position: null, seats_left: 1 }, { result: "active", repeat: false, program_id: "x", waitlist_position: null, seats_left: 1 }]) {
    assert.equal(parseEarlyAccessJoin(bad), null, JSON.stringify(bad));
  }
  assert.deepEqual(parseEarlyAccessLeave({ result: "none", repeat: true, program_id: PROGRAM }), { result: "none", repeat: true, programId: PROGRAM });
  assert.equal(parseEarlyAccessLeave({ result: "left", repeat: true, program_id: PROGRAM }), null);
});

test("client: a join keeps one request id across retries; bodies match the Edge contract exactly", async () => {
  const sent = [];
  const replies = [{ status: 0, body: null }, { status: 200, body: { result: { result: "active", repeat: true, program_id: PROGRAM, waitlist_position: null, seats_left: 2 } } }];
  const client = createEarlyAccessClient(async body => { sent.push(body); return replies.shift(); });
  const request = newEarlyAccessJoin(PROGRAM, "dts-1", true);
  assert.match(request.requestId, UUID);
  assert.notEqual(newEarlyAccessJoin(PROGRAM, "dts-1", true).requestId, request.requestId);
  assert.deepEqual(await client.join(request), { ok: false, error: "unavailable", status: 0 });
  assert.deepEqual(await client.join(request), { ok: true, value: { result: "active", repeat: true, programId: PROGRAM, waitlistPosition: null, seatsLeft: 2 } });
  assert.deepEqual(sent, [{ action: "join", programId: PROGRAM, consentVersion: "dts-1", allowContact: true, requestId: request.requestId },
    { action: "join", programId: PROGRAM, consentVersion: "dts-1", allowContact: true, requestId: request.requestId }]);
  const bodies = [];
  const other = createEarlyAccessClient(async body => { bodies.push(body); return { status: 200, body: { result: { result: "withdrawn", repeat: false, program_id: PROGRAM } } }; });
  assert.equal((await other.withdraw(PROGRAM)).ok, true);
  assert.equal((await other.leaveWaitlist(PROGRAM)).ok, true);
  assert.deepEqual(bodies, [{ action: "withdraw", programId: PROGRAM }, { action: "leave_waitlist", programId: PROGRAM }]);
});

test("client: setContact sends exactly {action, programId, allowContact} and parses the contract answer only", async () => {
  const bodies = [];
  const client = createEarlyAccessClient(async body => { bodies.push(body); return { status: 200, body: { result: { result: "updated", program_id: PROGRAM, allow_contact: false } } }; });
  assert.deepEqual(await client.setContact(PROGRAM, false), { ok: true, value: { result: "updated", programId: PROGRAM, allowContact: false } });
  assert.deepEqual(bodies, [{ action: "set_contact", programId: PROGRAM, allowContact: false }]);
  assert.deepEqual(parseEarlyAccessContact({ result: "unchanged", program_id: PROGRAM, allow_contact: true }), { result: "unchanged", programId: PROGRAM, allowContact: true });
  for (const bad of [null, { result: "done", program_id: PROGRAM, allow_contact: true }, { result: "updated", program_id: "x", allow_contact: true },
    { result: "updated", program_id: PROGRAM, allow_contact: "true" }, { result: "updated", program_id: PROGRAM }]) {
    assert.equal(parseEarlyAccessContact(bad), null, JSON.stringify(bad));
  }
  const refused = createEarlyAccessClient(async () => ({ status: 409, body: { error: "member_not_live" } }));
  assert.deepEqual(await refused.setContact(PROGRAM, true), { ok: false, error: "member_not_live", status: 409 });
});

test("client: named errors pass through, everything else is unavailable; an off-contract 200 is never ok", async () => {
  const reply = answer => createEarlyAccessClient(async () => answer);
  assert.deepEqual(await reply({ status: 409, body: { error: "consent_version_mismatch" } }).status(), { ok: false, error: "consent_version_mismatch", status: 409 });
  assert.deepEqual(await reply({ status: 403, body: { error: "email_not_confirmed" } }).status(), { ok: false, error: "email_not_confirmed", status: 403 });
  assert.deepEqual(await reply({ status: 500, body: { error: "relation does not exist" } }).status(), { ok: false, error: "unavailable", status: 500 });
  assert.deepEqual(await reply({ status: 200, body: { result: { email_confirmed: true } } }).status(), { ok: false, error: "unavailable", status: 200 });
  assert.deepEqual(await reply({ status: 200, body: null }).status(), { ok: false, error: "unavailable", status: 200 });
  assert.deepEqual(await createEarlyAccessClient(async () => { throw new Error("x"); }).status(), { ok: false, error: "unavailable", status: 0 });
  assert.equal(earlyAccessErrorOf({ error: "toString" }), "unavailable");
  assert.equal(earlyAccessErrorOf({ error: "__proto__" }), "unavailable");
});

test("supabase adapter: names the function, reads the error body of a non-2xx answer, never throws", async () => {
  const seen = [];
  const ok = supabaseEarlyAccessInvoke({ functions: { invoke: async (name, options) => { seen.push([name, options]); return { data: { result: 1 }, error: null }; } } });
  assert.deepEqual(await ok({ action: "status" }), { status: 200, body: { result: 1 } });
  assert.deepEqual(seen, [[EARLY_ACCESS_FUNCTION, { body: { action: "status" } }]]);
  const http = supabaseEarlyAccessInvoke({ functions: { invoke: async () => ({ data: null, error: { context: Response.json({ error: "program_not_open" }, { status: 409 }) } }) } });
  assert.deepEqual(await http({ action: "status" }), { status: 409, body: { error: "program_not_open" } });
  const garbled = supabaseEarlyAccessInvoke({ functions: { invoke: async () => ({ data: null, error: { context: new Response("<html>", { status: 502 }) } }) } });
  assert.deepEqual(await garbled({ action: "status" }), { status: 502, body: null });
  const offline = supabaseEarlyAccessInvoke({ functions: { invoke: async () => ({ data: null, error: new Error("fetch failed") }) } });
  assert.deepEqual(await offline({ action: "status" }), { status: 0, body: null });
  const throwing = supabaseEarlyAccessInvoke({ functions: { invoke: async () => { throw new Error("x"); } } });
  assert.deepEqual(await throwing({ action: "status" }), { status: 0, body: null });
});

test("draft copy: marked DRAFT, keyed only by real codes, no medical or outcome claim; the module uses newId and no raw iOS 15.4+ API", () => {
  for (const key of Object.keys(EARLY_ACCESS_MESSAGES_VI_DRAFT)) assert.ok(Object.prototype.hasOwnProperty.call(EARLY_ACCESS_ERRORS, key), key);
  for (const text of Object.values(EARLY_ACCESS_MESSAGES_VI_DRAFT)) assert.equal(/chữa|điều trị|khỏi bệnh|cải thiện/i.test(text), false, text);
  const source = readFileSync(new URL("../src/backend/earlyAccessClient.ts", import.meta.url), "utf8");
  assert.match(source, /DRAFT — NOT Owner-approved/);
  assert.match(source, /import \{ newId \} from "\.\.\/compat\/index\.ts"/);
  assert.equal(/crypto\.randomUUID|\.at\(|structuredClone|AbortSignal\.timeout|findLast|toSorted|\(\?<[=!]/.test(source), false);
  assert.equal(/\bconsole\s*\./.test(source), false);
});
