import type { FreeCourse } from "./freeCourses";

// PL-05 (plan 2026-12-21-pl05-bundle-15-clips; OD-08, Owner 20/12/2026): the catalogue bundled in the app is only the fallback for
// "no usable published snapshot". It may hold nothing beyond the 15 minimum clips of 1.0: the four Chút areas, the stop-screen
// fallback and the 7-day programme all draw on these. Clip 16 is kept for Khám phá only (board D1-4, Owner 24/12: it needs a ring). The source records stay in freeCourses.ts (38, checked by
// check:video-catalog); this list only says which of them the fallback shows. Whether each clip's rights, captions and review are
// confirmed is the Owner's work in the Content Hub: when a clip cannot be confirmed, take it out here in a new change.
// This file imports only a type, so the Node unit test can load it directly.
export const BUNDLED_CLIP_KEYS: readonly string[] = [
  "gentle/01", "gentle/02", "gentle/04", "gentle/06", "gentle/07", "gentle/08", "gentle/09",
  "gentle/10", "gentle/11", "gentle/12", "gentle/13", "gentle/14", "gentle/15", "gentle/16",
  "poses/27",
];

/** `courses` reduced to the listed clips, in their original order; a group left without clips is dropped. */
export function approvedBundle(courses: readonly FreeCourse[]): FreeCourse[] {
  const allowed = new Set(BUNDLED_CLIP_KEYS);
  const kept: FreeCourse[] = [];
  for (const course of courses) {
    const lessons = course.lessons.filter(lesson => allowed.has(`${course.id}/${lesson.id}`));
    if (lessons.length > 0) kept.push({ ...course, lessons });
  }
  return kept;
}
