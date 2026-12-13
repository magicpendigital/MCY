import type { CourseLesson, FreeCourse } from "../courses/freeCourses";
import { CHUT_SHORT_CLIPS, clipSeconds, buildChutSequence, type ChutClip, type ChutRegion, type ChutSequence } from "./sequences.ts";

// CL4 (plan 2026-12-14, Owner approved the direction 14/12): Chút picks clips from a POOL of lessons the Owner switched on, using the
// labels the teacher declared. A rule, not AI, the same for every learner. The server only puts `labels` on a lesson the Owner switched
// on for Chút, so "has complete labels in the catalogue" is the pool's entry rule here. The pool is switched off by default (`usePool`):
// until the screen passes it, nothing a learner sees changes. A region with fewer than POOL_MIN_PER_REGION lessons uses the approved
// fixed list of that region (per region, not global). The labels are the teacher's own statement about the lesson, not a promise
// about anybody's body; nothing here reads a person's data, and the pick for a day is the same every time it is asked.
export const POOL_MIN_PER_REGION = 3;
export const POOL_SEQUENCE_SIZE = 4;

type PoolLesson = { courseId: string; lesson: CourseLesson; pace: "slow" | "steady" };

/** The pool entry rule: the four things Chút needs are all declared (the area is checked per region). */
export function hasChutLabels(lesson: Pick<CourseLesson, "labels">): boolean {
  const l = lesson.labels;
  return Boolean(l) && (l!.pace === "slow" || l!.pace === "steady") && typeof l!.floorContact === "boolean" && (l!.guidance === "more" || l!.guidance === "less");
}

/** Whole days since 1970 for a "YYYY-MM-DD" day; 0 when it does not parse (the pick then just does not rotate). */
function dayNumber(day: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  return match ? Math.floor(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])) / 86400000) : 0;
}

/** Lessons of `regionId` that are in the pool, in a stable order (course id, then lesson id), each lesson once. */
export function lessonPool(courses: readonly FreeCourse[], regionId: string): PoolLesson[] {
  const seen = new Set<string>();
  const pool: PoolLesson[] = [];
  for (const course of courses) {
    for (const lesson of course.lessons) {
      if (!hasChutLabels(lesson) || (lesson.visibility !== "public" && lesson.visibility !== "unlisted")) continue;
      if (!lesson.areas?.includes(regionId)) continue;
      const key = `${course.id}/${lesson.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      pool.push({ courseId: course.id, lesson, pace: lesson.labels!.pace as "slow" | "steady" });
    }
  }
  // Plain code-unit comparison, not localeCompare: the order must be the same on every device and language.
  const order = (x: string, y: string) => (x < y ? -1 : x > y ? 1 : 0);
  return pool.sort((a, b) => order(a.courseId, b.courseId) || order(a.lesson.id, b.lesson.id));
}

/** `size` lessons for `day`: the pool is rotated by the day so the pick changes day to day but is the same all day; within the pick the
 * slower lessons come first (a gentle start). Returns null when the pool is too small for this region. */
export function pickFromPool(pool: readonly PoolLesson[], day: string, size: number): PoolLesson[] | null {
  if (pool.length < POOL_MIN_PER_REGION) return null;
  const take = Math.min(size, pool.length);
  const start = dayNumber(day) % pool.length;
  const chosen = Array.from({ length: take }, (_, i) => pool[(start + i) % pool.length]);
  return chosen.sort((a, b) => (a.pace === b.pace ? 0 : a.pace === "slow" ? -1 : 1));
}

export type ChutPickOptions = { short?: boolean; day: string; usePool?: boolean };
export type ChutPickSequence = ChutSequence & { fromPool: boolean };

/** The sequence for a region: from the pool when `usePool` is on and the region has enough lessons, otherwise the approved fixed list. */
export function chutSequenceFor(courses: readonly FreeCourse[], region: ChutRegion, options: ChutPickOptions): ChutPickSequence {
  const short = Boolean(options.short);
  if (options.usePool) {
    const picked = pickFromPool(lessonPool(courses, region.id), options.day, short ? CHUT_SHORT_CLIPS : POOL_SEQUENCE_SIZE);
    if (picked) {
      const clips: ChutClip[] = picked.map(p => ({ courseId: p.courseId, lessonId: p.lesson.id, lesson: p.lesson, seconds: clipSeconds(p.lesson.duration) }));
      return { region, clips, fallback: false, totalSeconds: clips.reduce((total, clip) => total + clip.seconds, 0), short, fromPool: true };
    }
  }
  return { ...buildChutSequence(courses, region, { short }), fromPool: false };
}
