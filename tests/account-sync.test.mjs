import assert from "node:assert/strict";
import test from "node:test";
import {
  ACCOUNT_SYNC_COPY_VERSION, ACCOUNT_SYNC_ENABLED, ACCOUNT_SYNC_PREFIX, ACCOUNT_SYNC_SNOOZE_MS, accountCardSnoozed, clearAccountSyncRun,
  deleteAccountData, deviceListOwner, flushSavedOutbox, forgetAccountSync, getAccountSyncChoice, getUploadProgress, journalSyncBlocked, loadAccountSyncChoice,
  mergeSavedLessons, pullSavedLessons, queueSavedChanges, readSavedOutbox, resetAccountSyncForRun, runAccountUpload, savedUploadAllowed,
  setAccountSync, snoozeAccountCard, validSavedChange,
} from "../src/sync/accountSync.ts";
import { deleteAccountPractice, queuePractice, readOutbox, resetPracticeSyncForRun, flushPracticeOutbox } from "../src/chut/practiceSync.ts";
import { validSavedLessonChange } from "../supabase/functions/_shared/learnerPractice.ts";

// R3 "Lưu vào tài khoản" (plan 2026-11-30-dong-bo-du-lieu): the choice, the saved-lesson outbox, merge and delete. A fake
// transport; fixtures only, not staging, RLS or consent evidence.
const USER = "59000000-0000-4000-8000-000000000001";
const OTHER = "59000000-0000-4000-8000-000000000002";
const T0 = "2026-11-30T08:00:00.000Z";
const T1 = "2026-11-30T09:00:00.000Z";
const T2 = "2026-11-30T10:00:00.000Z";
const change = (lessonId, saved = true, at = T0, courseId = "gentle") => ({ courseId, lessonId, saved, at });
const memoryStorage = () => {
  const data = new Map();
  return { data, getItem: key => data.has(key) ? data.get(key) : null, setItem: (key, value) => { data.set(key, String(value)); }, removeItem: key => { data.delete(key); } };
};
const state = (over = {}) => ({ enabled: false, explicit: false, journalConsent: true, savedCount: 0, journalCount: 0, ...over });
function transport(handler) {
  const calls = [];
  const send = async (userId, body) => { calls.push({ userId, body }); return handler(body, calls.length); };
  return { calls, send };
}
const ok = data => ({ ok: true, data });
const store = (initial = []) => {
  let list = initial.slice();
  return { get: () => list, set: next => { list = next.slice(); }, max: 60 };
};
const fresh = () => { resetAccountSyncForRun(); resetPracticeSyncForRun(); };

test("kill switch on, the copy version is what the Edge function accepts, and a change has the Edge shape", () => {
  assert.equal(ACCOUNT_SYNC_ENABLED, true);
  assert.match(ACCOUNT_SYNC_COPY_VERSION, /^[a-z0-9][a-z0-9.-]{0,39}$/);
  for (const value of [change("04"), change("05", false, "2026-11-30T15:00:00+07:00")]) {
    assert.equal(validSavedChange(value), true);
    assert.equal(validSavedLessonChange(value), true, "client and Edge agree");
  }
  for (const bad of [null, { ...change("04"), note: "x" }, change("bài 1"), change("04", "yes"), change("04", true, "2026-11-30")]) {
    assert.equal(validSavedChange(bad), false, JSON.stringify(bad));
  }
});

test("the choice: unknown assumes nothing; X3 implicit-on keeps the journal but sends no saved lessons; explicit off blocks both", async () => {
  fresh();
  assert.equal(getAccountSyncChoice(USER), null);
  assert.equal(savedUploadAllowed(USER), false);
  assert.equal(journalSyncBlocked(USER), false);
  const implicit = transport(() => ok(state({ enabled: true, explicit: false })));
  await loadAccountSyncChoice(USER, implicit.send);
  assert.deepEqual(implicit.calls[0].body, { action: "sync_get" });
  assert.equal(savedUploadAllowed(USER), false, "an X3 learner sees the card first");
  assert.equal(journalSyncBlocked(USER), false, "the journal keeps syncing until they turn it off (plan §11)");
  assert.equal(savedUploadAllowed(OTHER), false, "another account is never read from this user's state");
  // A second read in the same run is not sent.
  await loadAccountSyncChoice(USER, implicit.send);
  assert.equal(implicit.calls.length, 1);

  const storage = memoryStorage();
  queueSavedChanges(USER, [change("04")], storage);
  const off = transport(body => ok(state({ enabled: body.enabled, explicit: true })));
  assert.equal(await setAccountSync(USER, false, off.send, storage), true);
  assert.deepEqual(off.calls[0].body, { action: "sync_set", enabled: false, copyVersion: ACCOUNT_SYNC_COPY_VERSION });
  assert.equal(journalSyncBlocked(USER), true);
  assert.equal(savedUploadAllowed(USER), false);
  assert.deepEqual(readSavedOutbox(USER, storage), [], "off drops what was waiting; the device copy is untouched");

  const failed = transport(() => ({ ok: false, status: 0 }));
  fresh();
  assert.equal(await loadAccountSyncChoice(USER, failed.send), null);
  assert.equal(getAccountSyncChoice(USER), null, "a failed read stays unknown");
});

test("the outbox keeps the latest change per lesson, sends batches of 20 and stops on the first retryable failure", async () => {
  fresh();
  const storage = memoryStorage();
  queueSavedChanges(USER, [change("04", true, T0), change("05", true, T0)], storage);
  queueSavedChanges(USER, [change("04", false, T1)], storage);
  assert.deepEqual(readSavedOutbox(USER, storage), [change("05", true, T0), change("04", false, T1)]);
  assert.ok(storage.data.has(`${ACCOUNT_SYNC_PREFIX}${USER}`));

  queueSavedChanges(USER, Array.from({ length: 30 }, (_, i) => change(`l${i}`)), storage);
  const sent = transport(() => ok({ received: 20, applied: 20, savedCount: 20 }));
  const batches = [];
  assert.equal(await flushSavedOutbox(USER, sent.send, storage, n => batches.push(n)), "done");
  assert.deepEqual(sent.calls.map(call => call.body.items.length), [20, 12]);
  assert.deepEqual(batches, [20, 12]);
  assert.ok(sent.calls.every(call => call.body.action === "saved_put" && Object.keys(call.body).length === 2));
  assert.equal(storage.data.has(`${ACCOUNT_SYNC_PREFIX}${USER}`), false, "an empty outbox leaves nothing behind");

  queueSavedChanges(USER, [change("06")], storage);
  const offline = transport(() => ({ ok: false, status: 0 }));
  assert.equal(await flushSavedOutbox(USER, offline.send, storage), "waiting");
  assert.deepEqual(readSavedOutbox(USER, storage), [change("06")], "waits for the next open or the network");
  const thrown = transport(() => { throw new Error("offline"); });
  assert.equal(await flushSavedOutbox(USER, thrown.send, storage), "waiting");
  const refused = transport(() => ({ ok: false, status: 400 }));
  assert.equal(await flushSavedOutbox(USER, refused.send, storage), "dropped", "never reported as saved");
  assert.deepEqual(readSavedOutbox(USER, storage), [], "a shape the server refuses is not retried forever");
});

test("409 account_sync_off from another device turns the choice off here and empties the outbox", async () => {
  fresh();
  const storage = memoryStorage();
  await loadAccountSyncChoice(USER, transport(() => ok(state({ enabled: true, explicit: true }))).send);
  assert.equal(savedUploadAllowed(USER), true);
  queueSavedChanges(USER, [change("04")], storage);
  const off = transport(() => ({ ok: false, status: 409 }));
  assert.equal(await flushSavedOutbox(USER, off.send, storage), "off");
  assert.deepEqual(readSavedOutbox(USER, storage), []);
  assert.equal(savedUploadAllowed(USER), false);
  assert.equal(journalSyncBlocked(USER), true);
});

test("the X3 journal treats 409 like a refusal: rows stay on this device only", async () => {
  fresh();
  const storage = memoryStorage();
  const row = { id: "7a000000-0000-4000-8000-000000000001", day: "2026-11-30", kind: "chut", regionId: "back", watched: 3, total: 4, seconds: 240, outcome: null, recordedAt: T0 };
  queuePractice(USER, [row], storage);
  assert.equal(await flushPracticeOutbox(USER, transport(() => ({ ok: false, status: 409 })).send, storage), "consent");
  assert.deepEqual(readOutbox(USER, storage), []);
});

test("merge: saved elsewhere is added, an unsave made later elsewhere removes, a local change still waiting wins", () => {
  const local = [
    { courseId: "gentle", lessonId: "01", savedAt: T1 },
    { courseId: "gentle", lessonId: "02", savedAt: T0 },
    { courseId: "gentle", lessonId: "03" },
  ];
  const remote = [
    change("09", true, T2),
    change("01", false, T0), // older than the local save: kept
    change("02", false, T1), // newer than the local save: removed
    change("03", false, T0), // a pre-R3 local save without time loses to an unsave from another phone
    change("07", true, T0),  // a local unsave of 07 is still waiting: not added back
    change("bad id", true, T0),
  ];
  const merged = mergeSavedLessons(local, remote, [change("07", false, T1)], 60);
  assert.deepEqual(merged.map(item => item.lessonId), ["09", "01"]);
  assert.deepEqual(merged[0], { courseId: "gentle", lessonId: "09", savedAt: T2 });
  assert.equal(mergeSavedLessons(local, Array.from({ length: 70 }, (_, i) => change(`r${i}`)), [], 60).length, 60, "capped like a local save");
  // A local save without a time keeps its place at the end, after dated saves.
  assert.deepEqual(mergeSavedLessons([{ courseId: "gentle", lessonId: "03" }], [change("08", true, T0)], [], 60).map(item => item.lessonId), ["08", "03"]);
});

test("pull reads saved_list only while the choice is on and writes the merge through the store", async () => {
  fresh();
  const storage = memoryStorage();
  const lessons = store([{ courseId: "gentle", lessonId: "01", savedAt: T0 }]);
  const list = transport(() => ok({ items: [change("02", true, T1)] }));
  assert.equal(await pullSavedLessons(USER, list.send, storage, lessons), false);
  assert.equal(list.calls.length, 0, "nothing is read before the learner turns it on");
  await loadAccountSyncChoice(USER, transport(() => ok(state({ enabled: true, explicit: true }))).send);
  assert.equal(await pullSavedLessons(USER, list.send, storage, lessons), true);
  assert.deepEqual(list.calls[0].body, { action: "saved_list" });
  assert.deepEqual(lessons.get().map(item => item.lessonId), ["02", "01"]);
});

test("Bật: turns on, sends every saved lesson with its save time, then the journal, with x/y progress", async () => {
  fresh();
  const storage = memoryStorage();
  const lessons = store(Array.from({ length: 23 }, (_, i) => (i === 22 ? { courseId: "gentle", lessonId: `l${i}` } : { courseId: "gentle", lessonId: `l${i}`, savedAt: T0 })));
  const seen = [];
  const send = transport(body => {
    if (body.action === "sync_set") return ok(state({ enabled: true, explicit: true }));
    return ok({ received: body.items.length, applied: body.items.length, savedCount: 23 });
  });
  const journal = { queued: 0, flushed: 0, queue() { this.queued = 2; return 2; }, async flush() { this.flushed += 1; return "done"; } };
  const now = new Date(T2);
  const done = runAccountUpload(USER, { send: send.send, storage, store: lessons, journal, now });
  seen.push(getUploadProgress(USER));
  assert.equal(await done, true);
  assert.deepEqual(seen[0], { phase: "saving", done: 0, total: 25 });
  assert.deepEqual(send.calls[0].body, { action: "sync_set", enabled: true, copyVersion: ACCOUNT_SYNC_COPY_VERSION });
  const items = send.calls.filter(call => call.body.action === "saved_put").flatMap(call => call.body.items);
  assert.equal(items.length, 23);
  assert.deepEqual(items.find(item => item.lessonId === "l22"), change("l22", true, T2), "a pre-R3 save goes with the time of Bật");
  assert.equal(journal.flushed, 1);
  assert.deepEqual(getUploadProgress(USER), { phase: "done" });
  assert.equal(savedUploadAllowed(USER), true);
  assert.equal(getUploadProgress(OTHER).phase, "idle");
});

test("Bật without the network: the choice stays unknown, the error keeps x/y and nothing is lost", async () => {
  fresh();
  const storage = memoryStorage();
  const lessons = store([{ courseId: "gentle", lessonId: "01", savedAt: T0 }]);
  const offline = transport(() => ({ ok: false, status: 0 }));
  assert.equal(await runAccountUpload(USER, { send: offline.send, storage, store: lessons }), false);
  assert.deepEqual(getUploadProgress(USER), { phase: "error", done: 0, total: 1 });
  assert.equal(savedUploadAllowed(USER), false);
  assert.equal(lessons.get().length, 1);

  // Turned on, then the network drops mid-way: what was not sent waits on this device for the next open.
  let n = 0;
  const flaky = transport(body => {
    if (body.action === "sync_set") return ok(state({ enabled: true, explicit: true }));
    n += 1;
    return n === 1 ? ok({}) : { ok: false, status: 0 };
  });
  const many = store(Array.from({ length: 25 }, (_, i) => ({ courseId: "gentle", lessonId: `m${i}`, savedAt: T0 })));
  assert.equal(await runAccountUpload(USER, { send: flaky.send, storage, store: many }), false);
  assert.deepEqual(getUploadProgress(USER), { phase: "error", done: 20, total: 25 });
  assert.equal(readSavedOutbox(USER, storage).length, 5);
  assert.equal(savedUploadAllowed(USER), true);
});

test("Xóa dữ liệu đã lưu: data_delete once, waiting changes are dropped, device copies stay; a failure restores the outbox", async () => {
  fresh();
  const storage = memoryStorage();
  await loadAccountSyncChoice(USER, transport(() => ok(state({ enabled: true, explicit: true, savedCount: 3, journalCount: 2 }))).send);
  queueSavedChanges(USER, [change("04")], storage);
  const row = { id: "7a000000-0000-4000-8000-000000000001", day: "2026-11-30", kind: "chut", regionId: "back", watched: 3, total: 4, seconds: 240, outcome: null, recordedAt: T0 };
  queuePractice(USER, [row], storage);
  const del = transport(() => ok({ savedDeleted: 3, journalDeleted: 2 }));
  assert.equal(await deleteAccountData(USER, storage, () => deleteAccountPractice(USER, del.send, storage, "data_delete")), true);
  assert.deepEqual(del.calls.map(call => call.body), [{ action: "data_delete" }]);
  assert.deepEqual(readSavedOutbox(USER, storage), []);
  assert.deepEqual(readOutbox(USER, storage), []);
  assert.deepEqual(getAccountSyncChoice(USER), state({ enabled: true, explicit: true, savedCount: 0, journalCount: 0 }), "the choice itself stays as the learner left it");

  queueSavedChanges(USER, [change("05")], storage);
  const failed = transport(() => ({ ok: false, status: 0 }));
  assert.equal(await deleteAccountData(USER, storage, () => deleteAccountPractice(USER, failed.send, storage, "data_delete")), false);
  assert.deepEqual(readSavedOutbox(USER, storage), [change("05")]);
});

test("Để sau hides the card 30 days on this device, then it shows once more and never again after a second Để sau", () => {
  fresh();
  const storage = memoryStorage();
  const now = Date.parse(T0);
  assert.equal(accountCardSnoozed(USER, storage, now), false);
  snoozeAccountCard(USER, storage, now);
  assert.equal(accountCardSnoozed(USER, storage, now + ACCOUNT_SYNC_SNOOZE_MS - 1), true);
  assert.equal(accountCardSnoozed(OTHER, storage, now), false, "per account");
  assert.equal(accountCardSnoozed(USER, storage, now + ACCOUNT_SYNC_SNOOZE_MS), false);
  snoozeAccountCard(USER, storage, now + ACCOUNT_SYNC_SNOOZE_MS);
  assert.equal(accountCardSnoozed(USER, storage, now + 10 * ACCOUNT_SYNC_SNOOZE_MS), true);
  forgetAccountSync(USER, storage);
  assert.equal(storage.data.size, 0, "account deletion leaves nothing of that account here");
  assert.equal(accountCardSnoozed(USER, storage, now), false);
});

test("sign-out forgets the choice of this run, including a read still in flight", async () => {
  fresh();
  await loadAccountSyncChoice(USER, transport(() => ok(state({ enabled: true, explicit: true }))).send);
  assert.equal(savedUploadAllowed(USER), true);
  clearAccountSyncRun();
  assert.equal(getAccountSyncChoice(USER), null);
  assert.equal(savedUploadAllowed(USER), false);

  let answer;
  const slow = { send: () => new Promise(resolve => { answer = resolve; }) };
  const pending = loadAccountSyncChoice(USER, slow.send);
  clearAccountSyncRun();
  answer(ok(state({ enabled: true, explicit: true })));
  assert.equal(await pending, null);
  assert.equal(getAccountSyncChoice(USER), null, "a late answer after sign-out sets nothing");
});

test("another account on the same device never uploads or merges the lessons and sessions left here", async () => {
  fresh();
  const storage = memoryStorage();
  const lessons = store([{ courseId: "gentle", lessonId: "01", savedAt: T0 }]);
  const turnOn = body => (body.action === "sync_set" ? ok(state({ enabled: true, explicit: true })) : ok({ items: [change("02", true, T1)] }));
  assert.equal(await runAccountUpload(USER, { send: transport(turnOn).send, storage, store: lessons }), true);
  assert.equal(deviceListOwner(storage), USER, "the first account that turns it on here claims the device list");

  const other = transport(turnOn);
  const journal = { queued: 0, queue() { this.queued += 1; return 1; }, async flush() { return "done"; } };
  assert.equal(await runAccountUpload(OTHER, { send: other.send, storage, store: lessons, journal }), true);
  assert.deepEqual(other.calls.map(call => call.body.action), ["sync_set"], "no saved_put of the first account's lessons");
  assert.equal(journal.queued, 0, "the device journal is not queued under the other account");
  assert.equal(await pullSavedLessons(OTHER, other.send, storage, lessons), false);
  assert.deepEqual(lessons.get().map(item => item.lessonId), ["01"], "nothing of the other account is mixed in");
});

test("turning off clears an old 'Thử lại', and an off during the upload is never switched back on", async () => {
  fresh();
  const storage = memoryStorage();
  const offline = transport(body => (body.action === "sync_set" ? ok(state({ enabled: body.enabled, explicit: true })) : { ok: false, status: 0 }));
  assert.equal(await runAccountUpload(USER, { send: offline.send, storage, store: store([{ courseId: "gentle", lessonId: "01", savedAt: T0 }]) }), false);
  assert.equal(getUploadProgress(USER).phase, "error");
  await setAccountSync(USER, false, offline.send, storage);
  assert.equal(getUploadProgress(USER).phase, "idle", "no Thử lại left that would turn it back on");

  fresh();
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const racing = transport(async body => {
    if (body.action === "sync_set") return ok(state({ enabled: body.enabled, explicit: true }));
    await gate;
    return ok({});
  });
  const run = runAccountUpload(USER, { send: racing.send, storage, store: store([{ courseId: "gentle", lessonId: "01", savedAt: T0 }]) });
  await new Promise(resolve => setTimeout(resolve, 0));
  await setAccountSync(USER, false, racing.send, storage);
  release();
  assert.equal(await run, false);
  assert.equal(savedUploadAllowed(USER), false, "still off");
  assert.equal(getUploadProgress(USER).phase, "idle", "no 'Đã lưu vào tài khoản.'");
});

test("a batch the server refuses (429 over 200 saved) is not reported as saved", async () => {
  fresh();
  const storage = memoryStorage();
  const full = transport(body => (body.action === "sync_set" ? ok(state({ enabled: true, explicit: true })) : { ok: false, status: 429 }));
  assert.equal(await runAccountUpload(USER, { send: full.send, storage, store: store([{ courseId: "gentle", lessonId: "01", savedAt: T0 }]) }), false);
  assert.equal(getUploadProgress(USER).phase, "error");
});

test("Xóa dữ liệu đã lưu waits for a saved_put already on its way, and a failure keeps newer changes", async () => {
  fresh();
  const storage = memoryStorage();
  const order = [];
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const put = transport(async () => { order.push("put:start"); await gate; order.push("put:end"); return ok({}); });
  queueSavedChanges(USER, [change("04")], storage);
  const flushing = flushSavedOutbox(USER, put.send, storage);
  const deleting = deleteAccountData(USER, storage, async () => { order.push("delete"); return true; });
  await new Promise(resolve => setTimeout(resolve, 0));
  release();
  assert.equal(await deleting, true);
  await flushing;
  assert.deepEqual(order, ["put:start", "put:end", "delete"]);

  queueSavedChanges(USER, [change("05", true, T0), change("06", true, T0)], storage);
  assert.equal(await deleteAccountData(USER, storage, async () => { queueSavedChanges(USER, [change("05", false, T1)], storage); return false; }), false);
  assert.deepEqual(readSavedOutbox(USER, storage), [change("06", true, T0), change("05", false, T1)], "the newer unsave of 05 wins over the held save");
});
