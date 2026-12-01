import assert from "node:assert/strict";
import test from "node:test";
import {
  ACCOUNT_SYNC_ENABLED, ACCOUNT_SYNC_PREFIX, accountSyncWaiting, addMergeToast, buildAccountList, deleteAccountData, flushSavedOutbox,
  forgetAccountSync, mergeGuestSaved, pullSavedLessons, queueSavedChanges, readSavedOutbox, resetAccountSyncForRun, savedHere, markSavedHere,
  takeMergeToast, validSavedChange,
} from "../src/sync/accountSync.ts";
import {
  getGuestSaved, getLessonMemory, getSavedScope, MAX_SAVED_LESSONS, recordLessonOpened, relativeDayVi, resetLessonMemoryForRun,
  setGuestSaved, setSavedLessons, setSavedScope, suggestUnsave, toggleSavedLesson, unsaveLesson,
} from "../src/courses/lessonMemory.ts";
import { deleteAccountPractice, queuePractice, readOutbox, resetPracticeSyncForRun } from "../src/chut/practiceSync.ts";
import { validSavedLessonChange } from "../supabase/functions/_shared/learnerPractice.ts";

// Bài đã lưu theo tài khoản (plan 2026-12-01-bai-da-luu-tai-khoan, board R2c, Owner 1/12): outbox, account list, guest
// merge at sign-in, the merge notice, delete, and the "Đã đủ 60 bài" suggestions. A fake transport; fixtures only, not
// staging, RLS or consent evidence.
const USER = "59000000-0000-4000-8000-000000000001";
const OTHER = "59000000-0000-4000-8000-000000000002";
const T0 = "2026-11-30T08:00:00.000Z";
const T1 = "2026-11-30T09:00:00.000Z";
const T2 = "2026-11-30T10:00:00.000Z";
const change = (lessonId, saved = true, at = T0, courseId = "gentle") => ({ courseId, lessonId, saved, at });
const saved = (lessonId, savedAt, courseId = "gentle") => (savedAt ? { courseId, lessonId, savedAt } : { courseId, lessonId });
const memoryStorage = () => {
  const data = new Map();
  return { data, getItem: key => data.has(key) ? data.get(key) : null, setItem: (key, value) => { data.set(key, String(value)); }, removeItem: key => { data.delete(key); } };
};
function transport(handler) {
  const calls = [];
  const send = async (userId, body) => { calls.push({ userId, body }); return handler(body, calls.length); };
  return { calls, send };
}
const ok = data => ({ ok: true, data });
const fresh = () => { resetAccountSyncForRun(); resetPracticeSyncForRun(); resetLessonMemoryForRun(); };

test("kill switch on, and a change has the shape the Edge function accepts", () => {
  assert.equal(ACCOUNT_SYNC_ENABLED, true);
  assert.equal(ACCOUNT_SYNC_PREFIX, "mcy.accountSync.v1:");
  for (const value of [change("04"), change("05", false, "2026-11-30T15:00:00+07:00")]) {
    assert.equal(validSavedChange(value), true);
    assert.equal(validSavedLessonChange(value), true, "client and Edge agree");
  }
  for (const bad of [null, { ...change("04"), note: "x" }, change("bài 1"), change("04", "yes"), change("04", true, "2026-11-30")]) {
    assert.equal(validSavedChange(bad), false, JSON.stringify(bad));
  }
});

test("the outbox keeps the latest change per lesson, sends batches of 20 and waits on the first failure it cannot drop", async () => {
  fresh();
  const storage = memoryStorage();
  queueSavedChanges(USER, [change("01"), change("02"), change("01", false, T1)], storage);
  assert.deepEqual(readSavedOutbox(USER, storage), [change("02"), change("01", false, T1)]);
  queueSavedChanges(USER, Array.from({ length: 30 }, (_, i) => change(`n${i}`)), storage);
  const down = transport(() => ({ ok: false, status: 0 }));
  assert.equal(await flushSavedOutbox(USER, down.send, storage), "waiting");
  assert.equal(accountSyncWaiting(USER), true, "the list screen shows the offline note");
  assert.equal(readSavedOutbox(USER, storage).length, 32, "nothing is lost while offline");
  const up = transport(() => ok({}));
  assert.equal(await flushSavedOutbox(USER, up.send, storage), "done");
  assert.deepEqual(up.calls.map(call => call.body.items.length), [20, 12]);
  assert.equal(up.calls.every(call => call.body.action === "saved_put" && call.userId === USER), true);
  assert.equal(accountSyncWaiting(USER), false);
  assert.deepEqual(readSavedOutbox(USER, storage), []);
});

test("400 and 429 drop the batch and report 'dropped', never 'done'; 409 and 5xx wait", async () => {
  fresh();
  const storage = memoryStorage();
  queueSavedChanges(USER, [change("04")], storage);
  assert.equal(await flushSavedOutbox(USER, transport(() => ({ ok: false, status: 429 })).send, storage), "dropped");
  assert.deepEqual(readSavedOutbox(USER, storage), []);
  for (const status of [409, 500]) {
    queueSavedChanges(USER, [change("05")], storage);
    assert.equal(await flushSavedOutbox(USER, transport(() => ({ ok: false, status })).send, storage), "waiting", String(status));
    assert.deepEqual(readSavedOutbox(USER, storage), [change("05")]);
  }
});

test("the account list: the server's saves plus this device's waiting changes, newest first, capped", async () => {
  fresh();
  const remote = [change("01", true, T0), change("02", true, T1), change("03", false, T2)];
  assert.deepEqual(buildAccountList(remote, [change("02", false, T2), change("04", true, T2)], 60), [saved("04", T2), saved("01", T0)]);
  assert.deepEqual(buildAccountList(remote, [], 1), [saved("02", T1)]);
  const storage = memoryStorage();
  queueSavedChanges(USER, [change("09", true, T2)], storage);
  const read = transport(() => ok({ items: remote }));
  assert.deepEqual(await pullSavedLessons(USER, read.send, storage, 60), [saved("09", T2), saved("02", T1), saved("01", T0)]);
  assert.deepEqual(read.calls.map(call => call.body), [{ action: "saved_list" }]);
  assert.equal(await pullSavedLessons(USER, transport(() => ({ ok: false, status: 0 })).send, storage, 60), null, "offline keeps the cached list");
});

test("Q1: the guest list joins the account once; the account's own time wins and what does not fit stays on the device", () => {
  const now = new Date(T2);
  const merged = mergeGuestSaved([saved("01", T0), saved("02", T1), saved("03")], [saved("01", T2), saved("09", T1)], 60, now);
  assert.deepEqual(merged.added, [change("02", true, T1), change("03", true, T2)]);
  assert.deepEqual(merged.list.map(item => item.lessonId), ["01", "03", "09", "02"], "newest first; a lesson without a save time takes the sign-in time");
  assert.deepEqual(merged.list.find(item => item.lessonId === "01"), saved("01", T2), "already in the account: kept as it is");
  assert.deepEqual(merged.left, []);
  const full = mergeGuestSaved([saved("a", T1), saved("b", T0)], [saved("x", T2)], 2, now);
  assert.deepEqual(full.added, [change("a", true, T1)]);
  assert.deepEqual(full.left, [saved("b", T0)], "over 60 stays in the guest list, never dropped silently");
});

test("the merge notice shows once, only after those lessons reached the account", async () => {
  fresh();
  const storage = memoryStorage();
  queueSavedChanges(USER, [change("02"), change("03")], storage);
  addMergeToast(USER, 2, storage);
  assert.equal(takeMergeToast(USER, storage), 0, "still waiting to be sent");
  await flushSavedOutbox(USER, transport(() => ok({})).send, storage);
  assert.equal(takeMergeToast(USER, storage), 2);
  assert.equal(takeMergeToast(USER, storage), 0, "shown once");
});

test("'· từ máy khác': only lessons saved from this device count as here, per account", () => {
  fresh();
  const storage = memoryStorage();
  queueSavedChanges(USER, [change("01"), change("02", false)], storage);
  assert.deepEqual([...savedHere(USER, storage)], ["gentle:01"]);
  assert.deepEqual([...savedHere(OTHER, storage)], []);
  // A guest save the account already had is from this device too, and nothing is queued for it (Q1).
  markSavedHere(USER, [{ courseId: "gentle", lessonId: "03" }], storage);
  assert.deepEqual([...savedHere(USER, storage)].sort(), ["gentle:01", "gentle:03"]);
  assert.deepEqual(readSavedOutbox(USER, storage).map(item => item.lessonId), ["01", "02"]);
});

test("Xóa dữ liệu đã lưu: data_delete once, waiting changes are dropped; a failure restores the outbox", async () => {
  fresh();
  const storage = memoryStorage();
  queueSavedChanges(USER, [change("04")], storage);
  const row = { id: "7a000000-0000-4000-8000-000000000001", day: "2026-11-30", kind: "chut", regionId: "back", watched: 3, total: 4, seconds: 240, outcome: null, recordedAt: T0 };
  queuePractice(USER, [row], storage);
  const del = transport(() => ok({ savedDeleted: 3, journalDeleted: 2 }));
  assert.equal(await deleteAccountData(USER, storage, () => deleteAccountPractice(USER, del.send, storage, "data_delete")), true);
  assert.deepEqual(del.calls.map(call => call.body), [{ action: "data_delete" }]);
  assert.deepEqual(readSavedOutbox(USER, storage), []);
  assert.deepEqual(readOutbox(USER, storage), []);

  queueSavedChanges(USER, [change("05")], storage);
  const failed = transport(() => ({ ok: false, status: 0 }));
  assert.equal(await deleteAccountData(USER, storage, () => deleteAccountPractice(USER, failed.send, storage, "data_delete")), false);
  assert.deepEqual(readSavedOutbox(USER, storage), [change("05")]);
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

test("account deletion forgets this account's outbox and notice on the device", () => {
  fresh();
  const storage = memoryStorage();
  queueSavedChanges(USER, [change("04")], storage);
  addMergeToast(USER, 1, storage);
  forgetAccountSync(USER, storage);
  assert.equal(storage.data.has(ACCOUNT_SYNC_PREFIX + USER), false);
});

test("Q2: the saved list follows the scope; leaving an account takes its list off the device and the guest list comes back", () => {
  fresh();
  const ref = { courseId: "gentle", lessonId: "01" };
  assert.ok(toggleSavedLesson(ref, new Date(T0)));
  assert.deepEqual(getGuestSaved(), [saved("01", T0)]);
  setSavedScope(USER);
  assert.equal(getSavedScope(), USER);
  assert.deepEqual(getLessonMemory().saved, [], "the account list is not the guest list");
  setSavedLessons([saved("09", T1)]);
  const unsave = toggleSavedLesson({ courseId: "gentle", lessonId: "09" }, new Date(T2));
  assert.deepEqual(unsave, change("09", false, T2));
  assert.deepEqual(getGuestSaved(), [saved("01", T0)], "saving while signed in never touches the guest list");
  setSavedScope(null);
  assert.deepEqual(getLessonMemory().saved, [saved("01", T0)]);
  setSavedScope(USER);
  assert.deepEqual(getLessonMemory().saved, [], "nothing of the account stayed on the device after sign-out");
  setGuestSaved([]);
});

test("board R2c 9: at 60 a save returns null (nothing dropped) and unsaving makes room", () => {
  fresh();
  const at = new Date(T0);
  for (let i = 0; i < MAX_SAVED_LESSONS; i += 1) assert.ok(toggleSavedLesson({ courseId: "gentle", lessonId: `l${i}` }, at));
  assert.equal(toggleSavedLesson({ courseId: "gentle", lessonId: "new" }, at), null);
  assert.equal(getLessonMemory().saved.length, MAX_SAVED_LESSONS);
  assert.deepEqual(unsaveLesson({ courseId: "gentle", lessonId: "l0" }, new Date(T1)), change("l0", false, T1));
  assert.equal(unsaveLesson({ courseId: "gentle", lessonId: "l0" }), null, "already unsaved");
  assert.ok(toggleSavedLesson({ courseId: "gentle", lessonId: "new" }, at));
});

test("suggestions to unsave: not reopened since saved first (saved longest ago first), then opened longest ago", () => {
  const memory = {
    saved: [saved("a", "2026-11-20T08:00:00.000Z"), saved("b", "2026-10-01T08:00:00.000Z"), saved("c"), saved("d", "2026-09-01T08:00:00.000Z"), saved("e", "2026-09-02T08:00:00.000Z")],
    opened: [{ courseId: "gentle", lessonId: "d", at: "2026-11-25T08:00:00.000Z" }, { courseId: "gentle", lessonId: "e", at: "2026-10-05T08:00:00.000Z" }, { courseId: "gentle", lessonId: "a", at: "2026-11-01T08:00:00.000Z" }],
    last: null, progress: {},
  };
  const result = suggestUnsave(memory, 10);
  assert.deepEqual(result.map(entry => [entry.item.lessonId, entry.reason]), [["c", "not_reopened"], ["b", "not_reopened"], ["a", "not_reopened"], ["e", "last_opened"], ["d", "last_opened"]]);
  assert.equal(result[0].since, null, "no save time: 'Lưu từ trước, chưa mở lại'");
  assert.equal(result[3].since, "2026-10-05T08:00:00.000Z");
  assert.equal(suggestUnsave(memory).length, 3);
});

test("relative days in Vietnamese", () => {
  const now = new Date(2026, 11, 1, 10);
  const ago = days => new Date(2026, 11, 1 - days, 9).toISOString();
  assert.deepEqual([0, 1, 3, 14, 70, 400].map(days => relativeDayVi(ago(days), now)), ["hôm nay", "hôm qua", "3 ngày trước", "2 tuần trước", "2 tháng trước", "1 năm trước"]);
  assert.equal(relativeDayVi("not a date", now), "");
});

test("recording an opened lesson keeps when, for the suggestions", () => {
  fresh();
  recordLessonOpened({ courseId: "gentle", lessonId: "01" }, new Date(T1));
  assert.deepEqual(getLessonMemory().opened, [{ courseId: "gentle", lessonId: "01", at: T1 }]);
});
