import assert from "node:assert/strict";
import test from "node:test";
import { FREE_COURSES } from "../src/courses/freeCourses.ts";
import { BUNDLED_CLIP_KEYS, approvedBundle } from "../src/courses/bundledApproved.ts";
import { CHUT_FALLBACK_CLIPS, CHUT_REGIONS, buildChutSequence, chutRegion } from "../src/chut/sequences.ts";
import { PROGRAMME_DAY_DEFS, buildProgrammeDay, programmeClipRefs } from "../src/chut/programme.ts";

// PL-05 (plan 2026-12-21-pl05-bundle-15-clips, OD-08 20/12): the bundled fallback catalogue holds only the 15 minimum clips the
// Owner's Chút areas, the stop screen and the 7-day programme need. This does not say the Owner has confirmed their rights, captions
// or review (that stays the Owner's work in the Content Hub); it keeps the fallback from showing anything beyond that set.
const key = clip => `${clip.courseId}/${clip.lessonId}`;
const keysOf = courses => courses.flatMap(course => course.lessons.map(item => `${course.id}/${item.id}`));

test("the bundled fallback holds exactly the 15 minimum clips", () => {
  assert.equal(BUNDLED_CLIP_KEYS.length, 15);
  assert.equal(new Set(BUNDLED_CLIP_KEYS).size, 15);
  const bundle = approvedBundle(FREE_COURSES);
  assert.deepEqual(keysOf(bundle).sort(), [...BUNDLED_CLIP_KEYS].sort());
  assert.ok(bundle.every(course => course.lessons.length > 0), "an empty group must not be shown");
});

test("the 15 are the clips of the four Chút areas and the stop-screen fallback, plus clip 16 for Khám phá only", () => {
  const named = new Set([...CHUT_REGIONS.flatMap(region => region.clips), ...CHUT_FALLBACK_CLIPS].map(key));
  // Board D1-4 (Owner 24/12): clip 16 needs a ring, so no sequence plays it; it can still be watched in Khám phá.
  assert.equal(named.has("gentle/16"), false);
  assert.deepEqual([...named, "gentle/16"].sort(), [...BUNDLED_CLIP_KEYS].sort());
});

test("on the fallback every Chút area (full and short) and all seven programme days play without falling back", () => {
  const bundle = approvedBundle(FREE_COURSES);
  for (const region of CHUT_REGIONS) {
    const full = buildChutSequence(bundle, region);
    assert.equal(full.fallback, false, `${region.id}: fell back`);
    assert.equal(full.clips.length, region.clips.length, `${region.id}: a clip is missing`);
    assert.equal(buildChutSequence(bundle, region, { short: true }).fallback, false, `${region.id} short`);
  }
  for (const def of PROGRAMME_DAY_DEFS) {
    const day = buildProgrammeDay(bundle, def.day);
    assert.equal(day.fallback, false, `day ${def.day}: fell back`);
    assert.equal(day.clips.length, 2, `day ${def.day}`);
    for (const ref of programmeClipRefs(def, chutRegion(def.regionId)).refs) assert.ok(BUNDLED_CLIP_KEYS.includes(key(ref)), `day ${def.day}: ${key(ref)} is outside the 15`);
  }
  assert.equal(buildChutSequence(bundle, CHUT_REGIONS[0]).fallback, false);
});

test("a clip outside the list never passes the filter, and the source catalogue is left untouched", () => {
  const before = keysOf(FREE_COURSES).length;
  const outside = keysOf(FREE_COURSES).filter(item => !BUNDLED_CLIP_KEYS.includes(item));
  assert.equal(before, 38);
  assert.equal(outside.length, 23);
  const bundle = approvedBundle(FREE_COURSES);
  for (const item of outside) assert.ok(!keysOf(bundle).includes(item), item);
  assert.equal(keysOf(FREE_COURSES).length, 38, "FREE_COURSES must keep its 38 source records");
});
