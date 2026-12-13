import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { FREE_COURSES } from "../src/courses/freeCourses.ts";
import { CHUT_REGIONS, buildChutSequence } from "../src/chut/sequences.ts";
import { chutSequenceFor, hasChutLabels, lessonPool, pickFromPool, POOL_MIN_PER_REGION, POOL_SEQUENCE_SIZE } from "../src/chut/lessonPool.ts";
import { dropInvalidLabels } from "../src/courses/lessonLabelsParse.ts";

// CL4 steps 2-3 (plan 2026-12-14-chut-lesson-pool): the lesson pool and the picker, as pure functions with fictional lessons.
// Nothing here is wired to the screen yet; with the pool off the fixed approved lists are returned unchanged.
const published = JSON.parse(readFileSync(new URL("./fixtures/published-catalog-2026-12-12.json", import.meta.url), "utf8")).courses;
const back = CHUT_REGIONS.find(r => r.id === "back");
const full = { pace: "steady", floorContact: false, guidance: "more" };
const lesson = (id, patch = {}) => ({ id, youtubeId: "AAAAAAAAAAA", title: `Bài ${id}`, duration: "0:40", description: "Fictional", visibility: "public", orientation: "portrait",
  channelCaptionsVerified: true, channelCaptionLanguages: ["vi"], areas: ["back"], labels: full, ...patch });
const course = (lessons, id = "c1") => ({ id, title: "Khóa thử", description: "Fictional", lessons });
const many = n => course(Array.from({ length: n }, (_, i) => lesson(`l${String(i).padStart(2, "0")}`, i % 2 ? { labels: { ...full, pace: "slow" } } : {})));

test("the pool entry rule: the four required things declared, public or unlisted, in the region", () => {
  assert.equal(hasChutLabels(lesson("a")), true);
  for (const bad of [undefined, {}, { ...full, pace: undefined }, { ...full, floorContact: undefined }, { ...full, guidance: undefined }, { ...full, pace: "fast" }])
    assert.equal(hasChutLabels({ labels: bad }), false);
  const c = course([lesson("ok"), lesson("nolabels", { labels: undefined }), lesson("priv", { visibility: "private" }), lesson("other", { areas: ["hips-legs"] }), lesson("noarea", { areas: undefined }), lesson("unl", { visibility: "unlisted" })]);
  assert.deepEqual(lessonPool([c], "back").map(p => p.lesson.id), ["ok", "unl"]);
});

test("pool off, or a region below the minimum: exactly the approved fixed list (per region, not global)", () => {
  for (const [name, courses] of [["bundled", FREE_COURSES], ["published", published]]) for (const region of CHUT_REGIONS) {
    const off = chutSequenceFor(courses, region, { day: "2026-12-14" });
    assert.equal(off.fromPool, false, name);
    assert.deepEqual(off.clips.map(c => c.lessonId), buildChutSequence(courses, region).clips.map(c => c.lessonId), `${name} ${region.id}`);
    const on = chutSequenceFor(courses, region, { day: "2026-12-14", usePool: true });
    assert.equal(on.fromPool, false, `${name} ${region.id}: bundled and published lessons carry no labels yet`);
    assert.deepEqual(on.clips.map(c => c.lessonId), off.clips.map(c => c.lessonId));
  }
  const two = [many(POOL_MIN_PER_REGION - 1)];
  assert.equal(chutSequenceFor(two, back, { day: "2026-12-14", usePool: true }).fromPool, false);
  // one region enough, the others not: only that region comes from the pool
  const mixed = [course([...many(5).lessons, ...many(1).lessons.map(l => ({ ...l, id: "x", areas: ["hips-legs"] }))])];
  assert.equal(chutSequenceFor(mixed, back, { day: "2026-12-14", usePool: true }).fromPool, true);
  assert.equal(chutSequenceFor(mixed, CHUT_REGIONS.find(r => r.id === "hips-legs"), { day: "2026-12-14", usePool: true }).fromPool, false);
});

test("a pool sequence: size, short version, totals, slower lessons first, no repeats, every clip from the pool", () => {
  const c = [many(9)];
  const seq = chutSequenceFor(c, back, { day: "2026-12-14", usePool: true });
  assert.equal(seq.fromPool, true);
  assert.equal(seq.fallback, false);
  assert.equal(seq.clips.length, POOL_SEQUENCE_SIZE);
  assert.equal(seq.totalSeconds, 40 * POOL_SEQUENCE_SIZE);
  assert.equal(new Set(seq.clips.map(x => x.lessonId)).size, seq.clips.length);
  const paces = seq.clips.map(x => x.lesson.labels.pace);
  assert.deepEqual(paces, [...paces].sort((a, b) => (a === b ? 0 : a === "slow" ? -1 : 1)), "slow before steady");
  const short = chutSequenceFor(c, back, { day: "2026-12-14", usePool: true, short: true });
  assert.equal(short.clips.length, 2);
  assert.equal(short.short, true);
});

test("the pick is the same all day, changes from day to day, and covers the pool over time", () => {
  const c = [many(9)];
  const ids = day => chutSequenceFor(c, back, { day, usePool: true }).clips.map(x => x.lessonId);
  assert.deepEqual(ids("2026-12-14"), ids("2026-12-14"));
  assert.notDeepEqual(ids("2026-12-14"), ids("2026-12-15"));
  const seen = new Set();
  for (let d = 1; d <= 9; d += 1) ids(`2026-12-${String(d).padStart(2, "0")}`).forEach(x => seen.add(x));
  assert.equal(seen.size, 9, "every lesson of the pool is offered within nine days");
  assert.doesNotThrow(() => chutSequenceFor(c, back, { day: "not-a-day", usePool: true }));
});

test("a lesson that leaves the catalogue leaves the pool; the order does not depend on the order of the courses", () => {
  const a = many(5), b = course(many(5).lessons.map(l => ({ ...l, id: `b-${l.id}` })), "c0");
  const both = lessonPool([a, b], "back").map(p => `${p.courseId}/${p.lesson.id}`);
  assert.deepEqual(both, lessonPool([b, a], "back").map(p => `${p.courseId}/${p.lesson.id}`));
  assert.equal(lessonPool([a], "back").length, 5);
  assert.equal(pickFromPool(lessonPool([a], "back").slice(0, 2), "2026-12-14", 4), null);
});

test("labels on a published lesson are tolerant: invalid labels are dropped, the lesson stays", () => {
  const base = { id: "x", title: "T" };
  assert.deepEqual(dropInvalidLabels(base), base);
  assert.deepEqual(dropInvalidLabels({ ...base, labels: full }), { ...base, labels: full });
  for (const bad of [{ pace: "fast" }, "x", [], { unknown: 1 }, { contexts: ["a", "b", "c", "d"] }]) assert.deepEqual(dropInvalidLabels({ ...base, labels: bad }), base);
});
