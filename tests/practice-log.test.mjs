import assert from "node:assert/strict";
import test from "node:test";
import {
  appendPractice, clearPracticeLog, dayLabel, lastSession, loadPracticeLog, localDay, mondayOf, parsePracticeLog, practiceSessions,
  PRACTICE_LOG_KEY, PRACTICE_LOG_MAX, PRACTICE_LOG_REGION_IDS, prunePracticeLog, recordPractice, resetPracticeLogForRun, savePracticeLog, serializePracticeLog,
  subscribePracticeLog, suggestNextRegion, weekdayIndex, weekSummary,
} from "../src/chut/practiceLog.ts";
import { CHUT_REGIONS } from "../src/chut/sequences.ts";

// X0 device practice log (plan 2026-11-29, Owner Q2/Q3/Q5 29/11). Fictional sessions only.
const ORDER = ["neck-shoulders", "back", "hips-legs", "whole-body"];
const entry = (day, regionId = "back", watched = 3, total = 4, seconds = 150) => ({ day, regionId, watched, total, seconds });
const memoryStorage = (initial = {}) => {
  const data = new Map(Object.entries(initial));
  return { data, getItem: key => data.has(key) ? data.get(key) : null, setItem: (key, value) => { data.set(key, String(value)); }, removeItem: key => { data.delete(key); } };
};
const blockedStorage = () => ({ getItem() { throw new Error("blocked"); }, setItem() { throw new Error("blocked"); }, removeItem() { throw new Error("blocked"); } });

test("local day and Monday-start week", () => {
  assert.equal(localDay(new Date(2026, 10, 29, 23, 59)), "2026-11-29");
  assert.equal(weekdayIndex("2026-11-23"), 0); // Monday
  assert.equal(weekdayIndex("2026-11-29"), 6); // Sunday
  assert.equal(mondayOf("2026-11-29"), "2026-11-23");
  assert.equal(mondayOf("2026-11-23"), "2026-11-23");
  assert.equal(mondayOf("2026-12-02"), "2026-11-30");
  assert.equal(dayLabel("2026-11-26"), "Thứ Năm 26/11");
  assert.equal(dayLabel("2026-11-29"), "Chủ nhật 29/11");
});

test("GAP 5: the log keeps only the four Chút areas (or no area); an off-enum entry is dropped, valid ones stay", () => {
  assert.deepEqual([...PRACTICE_LOG_REGION_IDS], CHUT_REGIONS.map(region => region.id), "same four codes as the Chút areas");
  assert.deepEqual([...PRACTICE_LOG_REGION_IDS], ORDER);
  const raw = entries => JSON.stringify({ version: 1, entries });
  const valid = [...ORDER.map(id => entry("2026-11-28", id)), entry("2026-11-28", null)];
  assert.deepEqual(parsePracticeLog(raw(valid), "2026-11-29"), valid, "every valid entry is kept unchanged");
  for (const regionId of ["toi-bi-dau-lung-te-chan", "neck", "face", "mỏi-vai", "Back", " back", "back ", "", "whole_body", "__proto__", 4, true, {}]) {
    const kept = parsePracticeLog(raw([entry("2026-11-27", regionId), entry("2026-11-28", "back")]), "2026-11-29");
    assert.deepEqual(kept.map(item => item.regionId), ["back"], JSON.stringify(regionId));
  }
});

test("parse: missing, malformed, other version and bad entries give a clean log", () => {
  assert.deepEqual(parsePracticeLog(null, "2026-11-29"), []);
  assert.deepEqual(parsePracticeLog("{oops", "2026-11-29"), []);
  assert.deepEqual(parsePracticeLog(JSON.stringify({ version: 2, entries: [entry("2026-11-28")] }), "2026-11-29"), []);
  const raw = JSON.stringify({ version: 1, entries: [
    entry("2026-11-28"),
    { ...entry("2026-11-28"), watched: 0 }, // nothing watched is not practice
    { ...entry("2026-11-28"), watched: 5, total: 4 },
    { ...entry("2026-02-30") },
    { ...entry("2026-11-28"), regionId: "<script>" },
    { ...entry("2026-11-28"), seconds: -1 },
    { ...entry("2026-11-28"), extra: "dropped", regionId: null },
  ] });
  assert.deepEqual(parsePracticeLog(raw, "2026-11-29"), [entry("2026-11-28"), entry("2026-11-28", null)]);
});

test("round trip keeps only the five fields", () => {
  const log = [entry("2026-11-27", "neck-shoulders", 4, 4, 160), entry("2026-11-28", null, 1, 3, 40)];
  assert.deepEqual(parsePracticeLog(serializePracticeLog(log), "2026-11-29"), log);
});

test("limits: at most 60 newest entries, none older than 8 weeks or in the future", () => {
  const old = entry("2026-10-04"); // 57 days before 29/11
  const edge = entry("2026-10-05"); // 56th day
  const future = entry("2026-11-30");
  assert.deepEqual(prunePracticeLog([old, edge, future], "2026-11-29"), [edge]);
  let log = [];
  for (let index = 0; index < PRACTICE_LOG_MAX + 5; index += 1) log = appendPractice(log, entry("2026-11-29", "back", 1, 4, index), "2026-11-29");
  assert.equal(log.length, PRACTICE_LOG_MAX);
  assert.equal(log[0].seconds, 5);
  assert.equal(log[log.length - 1].seconds, PRACTICE_LOG_MAX + 4);
  assert.deepEqual(appendPractice([], entry("2026-11-29", "back", 0, 4, 0), "2026-11-29"), []);
});

test("week summary counts Monday to Sunday only, no streaks", () => {
  const sessions = practiceSessions([
    entry("2026-11-22", "back"), // Sunday of the week before
    entry("2026-11-23", "back", 2, 4, 100),
    entry("2026-11-26", "neck-shoulders", 4, 4, 160),
    entry("2026-11-26", "neck-shoulders", 1, 4, 40),
  ], [
    { kind: "Sau tập", date: "2026-11-27", lessonTitle: "Yoga nhẹ · Bài 3" },
    { kind: "Sau tập", date: "2026-11-26", lessonTitle: "Chuỗi Cổ và vai" }, // a Chút answer: already in the log
    { kind: "Trước tập", date: "2026-11-28" },
    { kind: "Ghi riêng", date: "2026-11-28" },
  ]);
  const week = weekSummary(sessions, "2026-11-29");
  assert.equal(week.count, 4);
  assert.equal(week.seconds, 300);
  assert.equal(week.topRegionId, "neck-shoulders");
  assert.deepEqual(week.days, [true, false, false, true, true, false, false]);
  assert.equal(week.todayIndex, 6);
  assert.deepEqual(weekSummary([], "2026-11-29"), { count: 0, seconds: 0, topRegionId: null, days: [false, false, false, false, false, false, false], todayIndex: 6 });
});

test("top area ties go to the latest; sessions without an area never name one", () => {
  assert.equal(weekSummary(practiceSessions([entry("2026-11-24", "back"), entry("2026-11-25", "hips-legs")]), "2026-11-29").topRegionId, "hips-legs");
  assert.equal(weekSummary(practiceSessions([entry("2026-11-24", null), entry("2026-11-25", null)]), "2026-11-29").topRegionId, null);
});

test("last session: latest day, a Chút session wins over a course record of the same day", () => {
  assert.equal(lastSession([]), null);
  const sessions = practiceSessions([entry("2026-11-26", "back"), entry("2026-11-28", "hips-legs")], [{ kind: "Sau tập", date: "2026-11-28", lessonTitle: "Khóa · Bài" }]);
  assert.deepEqual(lastSession(sessions), { day: "2026-11-28", regionId: "hips-legs", seconds: 150 });
  const later = practiceSessions([entry("2026-11-26", "back")], [{ kind: "Sau tập", date: "2026-11-27", lessonTitle: "Khóa · Bài" }]);
  assert.deepEqual(lastSession(later), { day: "2026-11-27", regionId: null, seconds: 0 });
});

test("next area: never the current one, untried first, then the longest ago, Owner order for ties", () => {
  assert.equal(suggestNextRegion([], "neck-shoulders", ORDER), "back");
  assert.equal(suggestNextRegion([entry("2026-11-27", "back")], "neck-shoulders", ORDER), "hips-legs");
  const all = [entry("2026-11-20", "hips-legs"), entry("2026-11-21", "whole-body"), entry("2026-11-22", "back"), entry("2026-11-23", "neck-shoulders")];
  assert.equal(suggestNextRegion(all, "neck-shoulders", ORDER), "hips-legs");
  assert.equal(suggestNextRegion(all, null, ORDER), "hips-legs");
});

test("storage: load, record, clear, notify; blocked storage keeps the log for this run", () => {
  resetPracticeLogForRun();
  const storage = memoryStorage({ [PRACTICE_LOG_KEY]: serializePracticeLog([entry("2026-11-28")]) });
  assert.deepEqual(loadPracticeLog(storage, "2026-11-29"), [entry("2026-11-28")]);
  let calls = 0;
  const stop = subscribePracticeLog(() => { calls += 1; });
  recordPractice(entry("2026-11-29", "whole-body"), storage, "2026-11-29");
  assert.equal(calls, 1);
  assert.deepEqual(parsePracticeLog(storage.data.get(PRACTICE_LOG_KEY), "2026-11-29"), [entry("2026-11-28"), entry("2026-11-29", "whole-body")]);
  assert.equal(clearPracticeLog(storage), true);
  assert.equal(storage.data.has(PRACTICE_LOG_KEY), false);
  assert.equal(calls, 2);
  stop();

  resetPracticeLogForRun();
  const blocked = blockedStorage();
  assert.deepEqual(loadPracticeLog(blocked, "2026-11-29"), []);
  assert.equal(savePracticeLog([entry("2026-11-29")], blocked), false);
  assert.deepEqual(loadPracticeLog(blocked, "2026-11-29"), [entry("2026-11-29")]);
  resetPracticeLogForRun();
  assert.deepEqual(loadPracticeLog(null, "2026-11-29"), []);
  resetPracticeLogForRun();
});

test("the log never touches the guest journal or the Chút memory keys", () => {
  resetPracticeLogForRun();
  const storage = memoryStorage({ "mcy.guest.journal.v1": "keep", "mcy.chut.v1": "keep" });
  recordPractice(entry("2026-11-29"), storage, "2026-11-29");
  clearPracticeLog(storage);
  assert.equal(storage.data.get("mcy.guest.journal.v1"), "keep");
  assert.equal(storage.data.get("mcy.chut.v1"), "keep");
  resetPracticeLogForRun();
});
