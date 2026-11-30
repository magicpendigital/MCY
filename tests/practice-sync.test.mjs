import assert from "node:assert/strict";
import test from "node:test";
import {
  assignPracticeIds, parsePracticeLog, resetPracticeLogForRun, serializePracticeLog, savePracticeLog, loadPracticeLog,
} from "../src/chut/practiceLog.ts";
import {
  accountPracticeEntries, accountSessions, chutAccountEntry, clearAccountPractice, clearPracticeOutbox, deleteAccountPractice,
  flushPracticeOutbox, lessonAccountEntry, loadAccountPractice, markPracticeOfferAsked, outcomeCode, practiceOfferAsked,
  practiceSyncStatus, PRACTICE_OUTBOX_PREFIX, PRACTICE_SYNC_ENABLED, queuePractice, readOutbox, resetPracticeSyncForRun,
  readSentIds, unsentDeviceEntries, validAccountEntry,
} from "../src/chut/practiceSync.ts";
import { validPracticeEntry } from "../supabase/functions/_shared/learnerPractice.ts";

// X3 (plan 2026-11-30-x3-account-practice-sync): outbox, account copy and merge. A fake transport; fixtures only, not
// staging, RLS or consent evidence.
const USER = "59000000-0000-4000-8000-000000000001";
const id = n => `7a000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const AT = "2026-11-30T08:00:00.000Z";
const device = (n, over = {}) => ({ id: id(n), day: "2026-11-30", regionId: "back", watched: 3, total: 4, seconds: 240, ...over });
const memoryStorage = () => {
  const data = new Map();
  return { data, getItem: key => data.has(key) ? data.get(key) : null, setItem: (key, value) => { data.set(key, String(value)); }, removeItem: key => { data.delete(key); } };
};
function transport(answers = []) {
  const calls = [];
  const send = async (userId, body) => {
    calls.push({ userId, body: JSON.parse(JSON.stringify(body)) });
    const next = answers.length ? answers.shift() : { ok: true, data: { saved: 1, created: 1 } };
    if (next instanceof Error) throw next;
    return next;
  };
  return { calls, send };
}

test("answers map to the five stored codes; no answer is never counted as better", () => {
  assert.equal(PRACTICE_SYNC_ENABLED, true);
  assert.deepEqual(["Dễ chịu hơn", "Như cũ", "Khó chịu hơn", "Chưa rõ", "skip", null, undefined, "Tốt"].map(outcomeCode),
    ["better", "unchanged", "worse", "uncertain", "skipped", null, null, null]);
});

test("rows built on the device pass the same contract as the Edge function", () => {
  const chut = chutAccountEntry(device(1), "better", AT);
  const lesson = lessonAccountEntry(id(2), "2026-11-30", "skipped", AT);
  for (const row of [chut, lesson, chutAccountEntry(device(3, { regionId: null }), null, AT)]) {
    assert.equal(validAccountEntry(row), true);
    assert.equal(validPracticeEntry(row), true, "client and Edge agree");
  }
  assert.deepEqual(Object.keys(chut).sort(), ["day", "id", "kind", "outcome", "recordedAt", "regionId", "seconds", "total", "watched"]);
  // No id (an old entry), an area outside the four Chút areas, or a broken time never makes a row the server would refuse.
  assert.equal(chutAccountEntry({ day: "2026-11-30", regionId: "back", watched: 1, total: 1, seconds: 1 }, null, AT), null);
  assert.equal(chutAccountEntry(device(4, { regionId: "face" }), null, AT).regionId, null);
  assert.equal(chutAccountEntry(device(5), null, "yesterday"), null);
  assert.equal(lessonAccountEntry("x", "2026-11-30", null, AT), null);
});

test("device log keeps a valid id, drops a bad one, and old entries get one on request", () => {
  const raw = serializePracticeLog([device(1), { day: "2026-11-29", regionId: "back", watched: 1, total: 2, seconds: 60 }]);
  const parsed = parsePracticeLog(raw, "2026-11-30");
  assert.equal(parsed[0].id, id(1));
  assert.equal("id" in parsed[1], false);
  assert.deepEqual(parsePracticeLog(JSON.stringify({ version: 1, entries: [{ ...device(1), id: "nope" }] }), "2026-11-30"), []);
  resetPracticeLogForRun();
  const storage = memoryStorage();
  savePracticeLog(parsed, storage);
  let n = 10;
  const withIds = assignPracticeIds(() => id(n++), storage, "2026-11-30");
  assert.deepEqual(withIds.map(entry => entry.id), [id(1), id(10)]);
  resetPracticeLogForRun();
  assert.deepEqual(loadPracticeLog(storage, "2026-11-30").map(entry => entry.id), [id(1), id(10)], "ids are stored");
  resetPracticeLogForRun();
});

test("outbox: one row per id, a later answer replaces it, an empty answer never erases one", async () => {
  resetPracticeSyncForRun();
  const storage = memoryStorage();
  queuePractice(USER, [chutAccountEntry(device(1), null, AT)], storage);
  queuePractice(USER, [chutAccountEntry(device(1), "worse", AT)], storage);
  queuePractice(USER, [chutAccountEntry(device(1), null, AT)], storage);
  assert.deepEqual(readOutbox(USER, storage).map(row => [row.id, row.outcome]), [[id(1), "worse"]]);
  assert.equal(practiceSyncStatus(id(1), true), "pending");
  assert.equal(practiceSyncStatus(id(1), false), "local", "without consent nothing is said to be in the account");
  assert.ok(storage.data.has(`${PRACTICE_OUTBOX_PREFIX}${USER}`));
  const t = transport();
  assert.equal(await flushPracticeOutbox(USER, t.send, storage), "done");
  assert.deepEqual(t.calls, [{ userId: USER, body: { action: "save", entries: [chutAccountEntry(device(1), "worse", AT)] } }]);
  assert.equal(practiceSyncStatus(id(1), true), "saved");
  assert.equal(storage.data.has(`${PRACTICE_OUTBOX_PREFIX}${USER}`), false);
});

test("offline keeps rows for later; consent refusal and refused shapes drop them; batches of 20", async () => {
  resetPracticeSyncForRun();
  const storage = memoryStorage();
  const rows = Array.from({ length: 25 }, (_, index) => chutAccountEntry(device(index + 1), null, AT));
  queuePractice(USER, rows, storage);
  const offline = transport([{ ok: false, status: 0 }]);
  assert.equal(await flushPracticeOutbox(USER, offline.send, storage), "waiting");
  assert.equal(readOutbox(USER, storage).length, 25);
  const thrown = transport([new Error("network")]);
  assert.equal(await flushPracticeOutbox(USER, thrown.send, storage), "waiting");
  const busy = transport([{ ok: false, status: 429 }]);
  assert.equal(await flushPracticeOutbox(USER, busy.send, storage), "waiting");
  assert.equal(readOutbox(USER, storage).length, 25);
  const ok = transport();
  assert.equal(await flushPracticeOutbox(USER, ok.send, storage), "done");
  assert.deepEqual(ok.calls.map(call => call.body.entries.length), [20, 5]);

  queuePractice(USER, rows.slice(0, 3), storage);
  const refused = transport([{ ok: false, status: 400 }]);
  assert.equal(await flushPracticeOutbox(USER, refused.send, storage), "done");
  assert.equal(readOutbox(USER, storage).length, 0, "a shape the server refuses is not retried forever");

  queuePractice(USER, rows.slice(0, 3), storage);
  const withdrawn = transport([{ ok: false, status: 403 }]);
  assert.equal(await flushPracticeOutbox(USER, withdrawn.send, storage), "consent");
  assert.equal(readOutbox(USER, storage).length, 0);
  assert.equal(practiceSyncStatus(rows[0].id, true), "local");

  queuePractice(USER, rows.slice(0, 2), storage);
  clearPracticeOutbox(USER, storage);
  assert.equal(readOutbox(USER, storage).length, 0, "consent withdrawn in the app: nothing waits to be sent");
});

test("one flush at a time; an answer queued during a send is sent next, not lost", async () => {
  resetPracticeSyncForRun();
  const storage = memoryStorage();
  queuePractice(USER, [chutAccountEntry(device(1), null, AT)], storage);
  let release;
  const calls = [];
  const send = async (userId, body) => {
    calls.push(JSON.parse(JSON.stringify(body)));
    if (calls.length === 1) await new Promise(resolve => { release = resolve; });
    return { ok: true, data: {} };
  };
  const first = flushPracticeOutbox(USER, send, storage);
  await new Promise(resolve => setImmediate(resolve));
  queuePractice(USER, [chutAccountEntry(device(1), "better", AT)], storage);
  assert.equal(await flushPracticeOutbox(USER, send, storage), "busy");
  release();
  await first;
  await new Promise(resolve => setImmediate(resolve));
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(calls.map(call => call.entries[0].outcome), [null, "better"]);
  assert.equal(readOutbox(USER, storage).length, 0);
});

test("account copy: read once per account, merged without counting a session twice, cleared on sign-out", async () => {
  resetPracticeSyncForRun();
  const fromOtherPhone = chutAccountEntry(device(1, { day: "2026-11-28", regionId: "hips-legs" }), "better", AT);
  const sameAsDevice = chutAccountEntry(device(2), null, AT);
  const lesson = lessonAccountEntry(id(3), "2026-11-29", "unchanged", AT);
  const t = transport([{ ok: true, data: { entries: [fromOtherPhone, sameAsDevice, lesson, { id: "bad" }] } }]);
  assert.equal(await loadAccountPractice(USER, t.send), true);
  assert.equal(await loadAccountPractice(USER, t.send), false, "cached for this run");
  assert.deepEqual(t.calls, [{ userId: USER, body: { action: "list" } }]);
  const rows = accountPracticeEntries(USER);
  assert.equal(rows.length, 3, "a malformed row from the server is ignored");
  assert.equal(accountPracticeEntries("59000000-0000-4000-8000-000000000002"), null, "never another account's copy");
  const sessions = accountSessions(rows, [device(2)], [id(3)]);
  assert.deepEqual(sessions, [{ day: "2026-11-28", regionId: "hips-legs", seconds: 240 }]);
  assert.deepEqual(accountSessions(rows, [], []).map(item => item.regionId), ["hips-legs", "back", null]);
  assert.equal(practiceSyncStatus(id(1), true), "saved");
  clearAccountPractice();
  assert.equal(accountPracticeEntries(USER), null);
  const failed = transport([{ ok: false, status: 503 }, { ok: true, data: { entries: [] } }]);
  assert.equal(await loadAccountPractice(USER, failed.send, null, 1_000), false);
  assert.equal(accountPracticeEntries(USER), null, "a failure is not cached");
  assert.equal(await loadAccountPractice(USER, failed.send, null, 20_000), false, "no new read within 30 s of a failure");
  assert.equal(failed.calls.length, 1);
  assert.equal(await loadAccountPractice(USER, failed.send, null, 32_000), true, "read again after the pause");
  assert.deepEqual(accountPracticeEntries(USER), []);
});

test("Q3: only device sessions not yet in the account are offered, once per account", async () => {
  resetPracticeSyncForRun();
  const storage = memoryStorage();
  const entries = [device(1), device(2), { day: "2026-11-29", regionId: "back", watched: 1, total: 1, seconds: 30 }];
  assert.deepEqual(unsentDeviceEntries(entries, null, []), [], "nothing is offered before the account copy is known");
  const unsent = unsentDeviceEntries(entries, [chutAccountEntry(device(1), null, AT)], [chutAccountEntry(device(2), null, AT)]);
  assert.deepEqual(unsent, [entries[2]]);
  // Shared phone: a session another account on this device already queued is never offered to this one.
  queuePractice("59000000-0000-4000-8000-000000000002", [chutAccountEntry(device(9), null, AT)], storage);
  assert.deepEqual(readSentIds(storage), [id(9)]);
  assert.deepEqual(unsentDeviceEntries([device(9), entries[2]], [], [], readSentIds(storage)), [entries[2]]);
  assert.equal(practiceOfferAsked(USER, storage), false);
  markPracticeOfferAsked(USER, storage);
  markPracticeOfferAsked(USER, storage);
  assert.equal(practiceOfferAsked(USER, storage), true);
  assert.deepEqual(JSON.parse(storage.getItem("mcy.practice.offered.v1")), [USER]);
  assert.equal(practiceOfferAsked(USER, { getItem() { throw new Error("blocked"); } }), false);
});

test("Q5: delete_all empties the account copy and the outbox only when the server confirms", async () => {
  resetPracticeSyncForRun();
  const storage = memoryStorage();
  await loadAccountPractice(USER, transport([{ ok: true, data: { entries: [chutAccountEntry(device(1), null, AT)] } }]).send);
  queuePractice(USER, [chutAccountEntry(device(2), null, AT)], storage);
  assert.equal(await deleteAccountPractice(USER, transport([{ ok: false, status: 0 }]).send, storage), false);
  assert.equal(accountPracticeEntries(USER).length, 1);
  assert.equal(readOutbox(USER, storage).length, 1, "not deleted: the waiting row still goes later");
  // A save already on its way finishes before delete_all is sent, so it cannot bring rows back.
  const order = [];
  let release;
  const slow = async (userId, body) => {
    order.push(body.action);
    if (body.action === "save") await new Promise(resolve => { release = resolve; });
    return { ok: true, data: body.action === "delete_all" ? { deleted: 2 } : {} };
  };
  const inFlight = flushPracticeOutbox(USER, slow, storage);
  await new Promise(resolve => setImmediate(resolve));
  const deleted = deleteAccountPractice(USER, slow, storage);
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(order, ["save"], "delete waits for the save");
  release();
  await inFlight;
  assert.equal(await deleted, true);
  assert.deepEqual(order, ["save", "delete_all"]);
  assert.deepEqual(accountPracticeEntries(USER), []);
  assert.equal(readOutbox(USER, storage).length, 0);
});
