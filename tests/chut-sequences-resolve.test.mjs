import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { FREE_COURSES } from "../src/courses/freeCourses.ts";
import { buildChutSequence, CHUT_FALLBACK_CLIPS, CHUT_MIN_CLIPS, CHUT_REGIONS } from "../src/chut/sequences.ts";

// CL2 phase A (plan 2026-12-13-chut-wider-suggestions): every clip an area names must play on BOTH catalogues the app can load, the
// bundled one and the published snapshot. The published one is a saved copy of the catalogue the app builds from the public snapshot
// (ids and titles only, no personal data). A clip that moves to another group when content is published used to vanish silently
// (Lưng lost "Bò mèo" on Preview); this test turns that into a failure.
const published = JSON.parse(readFileSync(new URL("./fixtures/published-catalog-2026-12-12.json", import.meta.url), "utf8")).courses;
const catalogues = [["bundled", FREE_COURSES], ["published snapshot", published]];

for (const [name, courses] of catalogues) {
  test(`every Chút clip plays on the ${name} catalogue, in full and short versions`, () => {
    for (const region of CHUT_REGIONS) {
      const full = buildChutSequence(courses, region);
      assert.equal(full.fallback, false, `${region.id}: fell back to the gentle clips`);
      assert.equal(full.clips.length, region.clips.length, `${region.id}: ${region.clips.length - full.clips.length} clip(s) missing from the ${name} catalogue`);
      const short = buildChutSequence(courses, region, { short: true });
      assert.equal(short.fallback, false, `${region.id} short`);
      assert.ok(short.clips.length >= CHUT_MIN_CLIPS, `${region.id} short`);
    }
  });

  test(`the fallback clips exist on the ${name} catalogue`, () => {
    for (const ref of CHUT_FALLBACK_CLIPS) {
      const course = courses.find(item => item.id === ref.courseId);
      assert.ok(course?.lessons.some(lesson => lesson.id === ref.lessonId), `${ref.courseId}/${ref.lessonId}`);
    }
  });

  test(`each clip resolves to a real lesson of the ${name} catalogue (no clip counted twice)`, () => {
    for (const region of CHUT_REGIONS) {
      const clips = buildChutSequence(courses, region).clips;
      const keys = clips.map(clip => `${clip.courseId}/${clip.lessonId}`);
      assert.equal(new Set(keys).size, keys.length, `${region.id}: a clip appears twice`);
      for (const clip of clips) {
        const course = courses.find(item => item.id === clip.courseId);
        assert.ok(course?.lessons.some(lesson => lesson.id === clip.lessonId && lesson === clip.lesson), `${region.id}: ${keys.join(",")}`);
      }
    }
  });
}

test("a lesson that is not public or unlisted is skipped, and an area left with one clip falls back", () => {
  const hidden = published.map(course => ({ ...course, lessons: course.lessons.map(lesson => ({ ...lesson, visibility: "private" })) }));
  const sequence = buildChutSequence(hidden, CHUT_REGIONS[0]);
  assert.equal(sequence.clips.length, 0);
  assert.equal(sequence.fallback, true);
});
