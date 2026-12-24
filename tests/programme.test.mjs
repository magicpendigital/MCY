import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { FREE_COURSES } from "../src/courses/freeCourses.ts";
import { CHUT_FALLBACK_CLIPS, CHUT_REGIONS } from "../src/chut/sequences.ts";
import {
  PROGRAMME_DAY_DEFS, PROGRAMME_ENABLED, PROGRAMME_KEY, buildProgrammeDay, dayHeading, dayStatus, doneDays, isCalendarDay, isDone, isFinished,
  isProgrammeDay, isStarted, markDayDone, nextDay, parseProgramme, programmeClipRefs, restart, serializeProgramme,
} from "../src/chut/programme.ts";
import { approvedBundle } from "../src/courses/bundledApproved.ts";

// "7 ngày làm quen" (plan 2026-12-15-seven-day-programme, drawing CP1 approved by the Owner 15/12). Fictional catalogue entries plus
// the bundled and the published free catalogues; hostile storage values; the next-day, finished and restart rules.
const published = JSON.parse(readFileSync(new URL("./fixtures/published-catalog-2026-12-12.json", import.meta.url), "utf8")).courses;
// What the app really carries when there is no published snapshot (PL-05): the 15 approved clips, not the whole source.
const bundled = approvedBundle(FREE_COURSES);
const lesson = (id, duration = "0:40", visibility = "unlisted") => ({ id, title: `Bài ${id}`, youtubeId: `yt${id}`, duration, visibility, orientation: "portrait" });
const course = (id, lessons) => ({ id, title: id, lessons });
const ref = clip => `${clip.courseId}/${clip.lessonId}`;
const T = "2026-12-15";

// ---- the seven days ----

test("the key, the switch and the seven days match the approved plan", () => {
  assert.equal(PROGRAMME_KEY, "mcy.program7.v1");
  assert.equal(PROGRAMME_ENABLED, true);
  assert.deepEqual(PROGRAMME_DAY_DEFS.map(def => def.day), [1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual(PROGRAMME_DAY_DEFS.map(def => [def.regionId, def.from]), [
    ["neck-shoulders", 0], ["back", 0], ["hips-legs", 0], ["whole-body", 0], ["neck-shoulders", 2], ["back", 2], ["whole-body", 2],
  ]);
  assert.deepEqual(PROGRAMME_DAY_DEFS.map(def => dayHeading(def.day)), [
    "Ngày 1 · Cổ và vai", "Ngày 2 · Lưng", "Ngày 3 · Hông và chân", "Ngày 4 · Toàn thân",
    "Ngày 5 · Cổ và vai, bài khác", "Ngày 6 · Lưng, bài khác", "Ngày 7 · Toàn thân, nhẹ nhàng khép lại",
  ]);
  assert.equal(dayHeading(0), "");
  assert.equal(dayHeading(8), "");
});

for (const [name, courses] of [["bundled", bundled], ["published snapshot", published]]) {
  test(`every programme day resolves to two real clips on the ${name} catalogue, none missing, none repeated`, () => {
    const seen = [];
    PROGRAMME_DAY_DEFS.forEach(def => {
      const day = buildProgrammeDay(courses, def.day);
      assert.ok(day, `day ${def.day}`);
      assert.equal(day.fallback, false, `day ${def.day} fell back`);
      assert.equal(day.repeated, false, `day ${def.day} repeated`);
      assert.equal(day.clips.length, 2, `day ${def.day}`);
      assert.equal(day.region.id, def.regionId);
      for (const clip of day.clips) {
        const own = courses.find(item => item.id === clip.courseId)?.lessons.find(item => item.id === clip.lessonId);
        assert.ok(own && own === clip.lesson, `day ${def.day}: ${ref(clip)}`);
      }
      assert.equal(day.totalSeconds, day.clips.reduce((total, clip) => total + clip.seconds, 0));
      seen.push(...day.clips.map(ref));
    });
    // Teacher's days (Owner 24/12): fourteen different clips. The reserve slices the bundled catalogue shows keep board D1-4
    // plan A, where 01 closes the back list and so is on day 6 as well as day 7.
    const repeats = seen.filter((item, index) => seen.indexOf(item) !== index);
    assert.deepEqual(repeats, courses === published ? [] : ["gentle/01"], "a clip is used on two days");
  });
}

test("the published catalogue gives each day the teacher's two clips; a missing one brings back the reserve slice", () => {
  const ids = day => buildProgrammeDay(published, day).clips.map(item => item.lesson.youtubeId);
  const byId = new Map(published.flatMap(item => item.lessons.map(entry => [entry.id, entry.youtubeId])));
  const wanted = [["14", "video-poses-29"], ["video-0087e0c7254e446b", "video-c611b2684f0e4f4b"], ["02", "17"],
    ["video-edcf93bcee7e447f", "video-30dbf3b8bb344adc"], ["video-2bf63ced35074830", "video-bf3dbbabed5c4fc6"],
    ["video-95b570a0bfae4ecf", "video-poses-20"], ["01", "video-6adbdffc01814e54"]];
  wanted.forEach((pair, index) => assert.deepEqual(ids(index + 1), pair.map(id => byId.get(id)), `day ${index + 1}`));
  // Without one of day 2's own clips the whole day is the reserve (04 · Bò mèo), never a mix of the two lists.
  const without = published.map(item => ({ ...item, lessons: item.lessons.filter(entry => entry.id !== "video-c611b2684f0e4f4b") }));
  const day = buildProgrammeDay(without, 2);
  assert.equal(day.fallback, false);
  assert.deepEqual(day.clips.map(item => item.lessonId), ["04", "video-poses-27"]);
});

test("days 1–4 are the first two clips of each area (the CL1 short version) and days 5–7 the next two", () => {
  const byId = Object.fromEntries(CHUT_REGIONS.map(region => [region.id, region.clips.map(clip => `${clip.courseId}/${clip.lessonId}`)]));
  const expected = [
    byId["neck-shoulders"].slice(0, 2), byId.back.slice(0, 2), byId["hips-legs"].slice(0, 2), byId["whole-body"].slice(0, 2),
    byId["neck-shoulders"].slice(2, 4), byId.back.slice(2, 4), byId["whole-body"].slice(2, 4),
  ];
  PROGRAMME_DAY_DEFS.forEach((def, index) => {
    const refs = programmeClipRefs(def, CHUT_REGIONS.find(region => region.id === def.regionId));
    assert.deepEqual(refs.refs.map(item => `${item.courseId}/${item.lessonId}`), expected[index], `day ${def.day}`);
    assert.equal(refs.repeated, false);
  });
});

test("an area with too few clips starts again from its first clips and says so", () => {
  const three = { id: "hips-legs", label: "Hông và chân", clips: [{ courseId: "c", lessonId: "a" }, { courseId: "c", lessonId: "b" }, { courseId: "c", lessonId: "c" }] };
  const catalogue = [course("c", [lesson("a"), lesson("b"), lesson("c")])];
  const def = { day: 5, regionId: "hips-legs", from: 2, title: "x" };
  const refs = programmeClipRefs(def, three);
  assert.deepEqual(refs.refs.map(item => item.lessonId), ["c", "a"]);
  assert.equal(refs.repeated, true);
  // Through buildProgrammeDay with a replaced area list (day 5 normally points at neck-shoulders).
  const regions = CHUT_REGIONS.map(region => region.id === "neck-shoulders" ? { ...three, id: "neck-shoulders" } : region);
  const day = buildProgrammeDay(catalogue, 5, regions);
  assert.deepEqual(day.clips.map(clip => clip.lessonId), ["c", "a"]);
  assert.equal(day.repeated, true);
  assert.equal(day.fallback, false);
  // An area with one clip repeats it; an empty area has nothing to repeat.
  assert.deepEqual(programmeClipRefs(def, { ...three, clips: [three.clips[0]] }).refs.map(item => item.lessonId), ["a", "a"]);
  assert.deepEqual(programmeClipRefs(def, { ...three, clips: [] }), { refs: [], repeated: false });
});

test("a clip missing from the catalogue gives the two gentle fallback clips and says so", () => {
  const sparse = bundled.map(item => ({ ...item, lessons: item.lessons.filter(entry => !(item.id === "gentle" && entry.id === "07")) }));
  const day1 = buildProgrammeDay(sparse, 1);
  assert.equal(day1.fallback, true);
  assert.equal(day1.repeated, false);
  assert.deepEqual(day1.clips.map(ref), CHUT_FALLBACK_CLIPS.map(clip => `${clip.courseId}/${clip.lessonId}`));
  // Other days do not change when one day falls back.
  assert.equal(buildProgrammeDay(sparse, 2).fallback, false);
  assert.equal(buildProgrammeDay([], 3).fallback, true);
  assert.equal(buildProgrammeDay([], 3).clips.length, 0, "no catalogue at all: no clips, the screen shows its own note");
});

test("a hidden (private) clip is treated as missing", () => {
  const hidden = bundled.map(item => ({ ...item, lessons: item.lessons.map(entry => item.id === "gentle" && entry.id === "06" ? { ...entry, visibility: "private" } : entry) }));
  assert.equal(buildProgrammeDay(hidden, 1).fallback, true);
});

test("a day outside 1–7 has no clips", () => {
  for (const day of [0, 8, -1, 1.5, Number.NaN, "1", null, undefined]) {
    assert.equal(buildProgrammeDay(FREE_COURSES, day), null, String(day));
    assert.equal(isProgrammeDay(day), false, String(day));
  }
  for (let day = 1; day <= 7; day += 1) assert.equal(isProgrammeDay(day), true);
});

test("a day moved to another group by publication is still found (same lookup as Chút)", () => {
  const moved = [course("gentle", [lesson("07"), lesson("11")]), course("other", [lesson("video-gentle-06")])];
  const day = buildProgrammeDay(moved, 1);
  assert.equal(day.fallback, false);
  assert.deepEqual(day.clips.map(ref), ["other/video-gentle-06", "gentle/07"]);
});

// ---- the stored progress ----

test("a saved programme reads back exactly and writes the same two fields", () => {
  const state = { v: 1, startedDay: "2026-12-10", done: { 1: "2026-12-10", 3: "2026-12-12" } };
  const raw = serializeProgramme(state);
  assert.deepEqual(JSON.parse(raw), { v: 1, startedDay: "2026-12-10", done: { 1: "2026-12-10", 3: "2026-12-12" } });
  assert.deepEqual(parseProgramme(raw), state);
  assert.deepEqual(parseProgramme('{"v":1,"startedDay":"2026-12-10","done":{}}'), { v: 1, startedDay: "2026-12-10", done: {} });
});

test("garbage, old, hostile or odd stored values mean not started and never throw", () => {
  const bad = [
    null, undefined, "", "   ", "not json", "{", "[]", "null", "0", "true", '"text"', "{}", "[1,2,3]",
    '{"v":2,"startedDay":"2026-12-10","done":{}}',
    '{"v":"1","startedDay":"2026-12-10","done":{}}',
    '{"startedDay":"2026-12-10","done":{}}',
    '{"v":1,"done":{}}',
    '{"v":1,"startedDay":"2026-12-10"}',
    '{"v":1,"startedDay":"2026-12-10","done":null}',
    '{"v":1,"startedDay":"2026-12-10","done":[]}',
    '{"v":1,"startedDay":"2026-12-10","done":"1"}',
    '{"v":1,"startedDay":"yesterday","done":{}}',
    '{"v":1,"startedDay":"2026-02-30","done":{}}',
    '{"v":1,"startedDay":"2026-13-01","done":{}}',
    '{"v":1,"startedDay":"2026-12-10T00:00:00Z","done":{}}',
    '{"v":1,"startedDay":20261210,"done":{}}',
    '{"v":1,"startedDay":"2026-12-10","done":{"0":"2026-12-10"}}',
    '{"v":1,"startedDay":"2026-12-10","done":{"8":"2026-12-10"}}',
    '{"v":1,"startedDay":"2026-12-10","done":{"01":"2026-12-10"}}',
    '{"v":1,"startedDay":"2026-12-10","done":{"-1":"2026-12-10"}}',
    '{"v":1,"startedDay":"2026-12-10","done":{"a":"2026-12-10"}}',
    '{"v":1,"startedDay":"2026-12-10","done":{"1":"soon"}}',
    '{"v":1,"startedDay":"2026-12-10","done":{"1":true}}',
    '{"v":1,"startedDay":"2026-12-10","done":{"1":1}}',
    '{"v":1,"startedDay":"2026-12-10","done":{"1":null}}',
    '{"v":1,"startedDay":"2026-12-10","done":{"1":"2026-12-10","2":"<img src=x onerror=alert(1)>"}}',
    '{"v":1,"startedDay":"2026-12-10","done":{"__proto__":"2026-12-10"}}',
    '{"v":1,"startedDay":"2026-12-10","done":{"constructor":"2026-12-10"}}',
    '{"v":1,"startedDay":"2026-12-10","done":{"__proto__":{"1":"2026-12-10"}}}',
    '{"__proto__":{"v":1},"v":2,"startedDay":"2026-12-10","done":{}}',
    `{"v":1,"startedDay":"2026-12-10","done":{},"x":"${"a".repeat(2000)}"}`,
    "x".repeat(100_000),
  ];
  for (const raw of bad) assert.equal(parseProgramme(raw), null, String(raw).slice(0, 80));
  assert.equal(parseProgramme({}), null, "a non-string value is ignored");
  assert.equal(parseProgramme(5), null);
});

test("a hostile value cannot pollute Object.prototype or reach the next-day logic", () => {
  parseProgramme('{"__proto__":{"polluted":true},"v":1,"startedDay":"2026-12-10","done":{"__proto__":{"polluted":true}}}');
  parseProgramme('{"v":1,"startedDay":"2026-12-10","done":{"__proto__":"2026-12-10","1":"2026-12-10"}}');
  assert.equal({}.polluted, undefined);
  const state = parseProgramme('{"v":1,"startedDay":"2026-12-10","done":{"1":"2026-12-10"},"extra":{"__proto__":{"polluted":true}}}');
  assert.deepEqual(state, { v: 1, startedDay: "2026-12-10", done: { 1: "2026-12-10" } }, "unknown top-level fields are dropped");
  assert.equal({}.polluted, undefined);
  // A state shaped like Object.prototype lookups ("toString" and friends) never counts as a done day.
  const state2 = { v: 1, startedDay: T, done: {} };
  assert.equal(isDone(state2, 1), false);
  assert.equal(isDone({ v: 1, startedDay: T, done: Object.create({ 1: T }) }, 1), false, "inherited keys do not count");
});

test("calendar days are real days written YYYY-MM-DD", () => {
  for (const day of ["2026-12-15", "2024-02-29", "2026-01-01", "2026-12-31"]) assert.equal(isCalendarDay(day), true, day);
  for (const day of ["2026-02-29", "2026-00-10", "2026-12-32", "2026-1-5", "26-12-15", "2026-12-15 ", "", null, undefined, 20261215, "２０２６-12-15"]) assert.equal(isCalendarDay(day), false, String(day));
});

// ---- next day, order, finished, restart ----

const finish = (days, start = "2026-12-10") => days.reduce((state, day, index) => markDayDone(state, day, `2026-12-${String(10 + index).padStart(2, "0")}`), null);

test("before any day is done the programme is not started and day 1 is next", () => {
  assert.equal(isStarted(null), false);
  assert.equal(nextDay(null), 1);
  assert.equal(isFinished(null), false);
  assert.deepEqual(doneDays(null), []);
  assert.equal(dayStatus(null, 1), "next");
  assert.equal(dayStatus(null, 2), "todo");
  // A saved state without done days is not started either.
  assert.equal(isStarted({ v: 1, startedDay: T, done: {} }), false);
});

test("the first day done starts the programme, on that day", () => {
  const state = markDayDone(null, 1, T);
  assert.deepEqual(state, { v: 1, startedDay: T, done: { 1: T } });
  assert.equal(isStarted(state), true);
  assert.equal(nextDay(state), 2);
  assert.equal(dayStatus(state, 1), "done");
  assert.equal(dayStatus(state, 2), "next");
  assert.equal(dayStatus(state, 3), "todo");
});

test("starting with a later day is allowed; next stays the lowest day not done", () => {
  const state = markDayDone(null, 4, T);
  assert.equal(isStarted(state), true);
  assert.equal(nextDay(state), 1);
  assert.equal(dayStatus(state, 4), "done");
  assert.equal(dayStatus(state, 1), "next");
});

test("skipped days and out-of-order days: next is always the first day not done", () => {
  let state = finish([1, 2]);
  assert.equal(nextDay(state), 3);
  state = markDayDone(state, 4, "2026-12-20");
  assert.equal(nextDay(state), 3, "day 4 before day 3 is allowed and does not move 'next'");
  assert.deepEqual(doneDays(state), [1, 2, 4]);
  state = markDayDone(state, 7, "2026-12-21");
  assert.equal(nextDay(state), 3);
  state = markDayDone(state, 3, "2026-12-22");
  assert.equal(nextDay(state), 5);
  assert.deepEqual(doneDays(state), [1, 2, 3, 4, 7]);
  assert.equal(isFinished(state), false);
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7].map(day => dayStatus(state, day)), ["done", "done", "done", "done", "next", "todo", "done"]);
});

test("a day done again keeps its first date and the state is not changed in place", () => {
  const first = markDayDone(null, 2, "2026-12-12");
  const again = markDayDone(first, 2, "2026-12-20");
  assert.equal(again, first, "nothing to change: the same object comes back");
  assert.equal(again.done[2], "2026-12-12");
  const frozen = Object.freeze({ v: 1, startedDay: "2026-12-12", done: Object.freeze({ 2: "2026-12-12" }) });
  const next = markDayDone(frozen, 3, "2026-12-13");
  assert.deepEqual(next.done, { 2: "2026-12-12", 3: "2026-12-13" });
  assert.deepEqual(frozen.done, { 2: "2026-12-12" });
  assert.equal(next.startedDay, "2026-12-12");
});

test("an unknown day or a bad date changes nothing", () => {
  const state = markDayDone(null, 1, T);
  for (const day of [0, 8, 2.5, "2", null, undefined, Number.NaN]) assert.equal(markDayDone(state, day, T), state, String(day));
  assert.equal(markDayDone(state, 2, "later"), state);
  assert.equal(markDayDone(state, 2, undefined), state);
  assert.equal(markDayDone(null, 9, T), null);
  assert.equal(markDayDone(null, 1, "not a date"), null);
});

test("all seven days done: finished, nothing is next, every status is done", () => {
  const state = finish([1, 2, 3, 4, 5, 6, 7]);
  assert.equal(isFinished(state), true);
  assert.equal(nextDay(state), null);
  assert.equal(isStarted(state), true);
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7].map(day => dayStatus(state, day)), Array(7).fill("done"));
  // Finishing in any order is finishing.
  assert.equal(isFinished(finish([7, 6, 5, 4, 3, 2, 1])), true);
  // Six days is not.
  assert.equal(isFinished(finish([1, 2, 3, 4, 5, 6])), false);
});

test("restart goes back to not started and the key would be removed", () => {
  assert.equal(restart(), null);
  const after = restart();
  assert.equal(isStarted(after), false);
  assert.equal(nextDay(after), 1);
  assert.equal(isFinished(after), false);
});

test("what is saved is what is read: a full round trip keeps order and dates", () => {
  const state = finish([3, 1, 7]);
  const back = parseProgramme(serializeProgramme(state));
  assert.deepEqual(back, state);
  assert.equal(nextDay(back), 2);
  // Serialising drops anything that is not a real day of the programme.
  const odd = { v: 1, startedDay: T, done: { 1: T, 9: T, x: T, 2: "bad" } };
  assert.deepEqual(JSON.parse(serializeProgramme(odd)).done, { 1: T });
});
