import type { FreeCourse } from "../courses/freeCourses";
import { CHUT_FALLBACK_CLIPS, CHUT_MIN_CLIPS, CHUT_REGIONS, resolveChutClips, type ChutClip, type ChutClipRef, type ChutRegion, type ChutRegionId } from "./sequences.ts";

// "7 ngày làm quen" (plan 2026-12-15-seven-day-programme, drawing CP1 approved by the Owner 15/12; the Owner answered "theo đề
// xuất" to the open questions: days built as below, no measurement, no account sync, invite point after N1/N2). Seven days, each
// an area of a Chút sequence and two of the teacher's published clips. Progress lives on this device only, under one key.
// A day counts as done only when both of its clips were watched. There is no streak, no reminder, no calendar: the "next" day is
// the lowest day not done yet, and days may be practised in any order.
// This file is pure: it imports only types and other pure modules, so the Node unit test can load it directly.

/** Rollback switch: false hides the Hôm nay card, the Khám phá card and the way into the programme page. Saved progress stays. */
export const PROGRAMME_ENABLED = true;

export const PROGRAMME_KEY = "mcy.program7.v1";
export const PROGRAMME_DAYS = 7;
/** Clips per day. */
export const PROGRAMME_CLIPS_PER_DAY = 2;

export type ProgrammeDayDef = {
  day: number;
  regionId: ChutRegionId;
  /** Index of the first clip in the area's approved list; the second clip follows it (wrapping to the start of the list). */
  from: number;
  /** Name of the day, shown after "Ngày N · ". */
  title: string;
  /** The day's own two clips. `regionId` and `from` above are the reserve, used when one of these is not in the catalogue. */
  clips: readonly [ChutClipRef, ChutClipRef];
};

const clip = (courseId: string, lessonId: string): ChutClipRef => ({ courseId, lessonId });
const BASICS = "a6e1a1872f1b4ae4"; // "Hướng dẫn các tư thế Yoga cơ bản cho người mới bắt đầu"
const EVENING = "961a16a7c07b475a"; // "Yoga phục hồi & thư giãn sâu cuối ngày"

/** Owner 24/12: the days are picked from the teacher's published lessons (plan 2026-12-24-seven-day-teacher-lessons):
 * fourteen different clips, none that asks for a ring, brick or wall, none whose title promises a health result.
 * `regionId` + `from` keep the earlier approved slice as the reserve: days 1–4 the first two clips of each area, days 5–7
 * the next two of neck-shoulders, back and whole-body. The reserve is what the bundled catalogue shows. */
export const PROGRAMME_DAY_DEFS: readonly ProgrammeDayDef[] = [
  { day: 1, regionId: "neck-shoulders", from: 0, title: "Cổ và vai", clips: [clip("gentle", "14"), clip("poses", "29")] },
  { day: 2, regionId: "back", from: 0, title: "Lưng", clips: [clip(BASICS, "video-0087e0c7254e446b"), clip("poses", "video-c611b2684f0e4f4b")] },
  { day: 3, regionId: "hips-legs", from: 0, title: "Hông và chân", clips: [clip("gentle", "02"), clip("gentle", "17")] },
  { day: 4, regionId: "whole-body", from: 0, title: "Toàn thân", clips: [clip("gentle", "video-edcf93bcee7e447f"), clip(BASICS, "video-30dbf3b8bb344adc")] },
  { day: 5, regionId: "neck-shoulders", from: 2, title: "Cổ và vai, bài khác", clips: [clip("poses", "video-2bf63ced35074830"), clip("poses", "video-bf3dbbabed5c4fc6")] },
  { day: 6, regionId: "back", from: 2, title: "Lưng, bài khác", clips: [clip(BASICS, "video-95b570a0bfae4ecf"), clip("poses", "20")] },
  { day: 7, regionId: "whole-body", from: 2, title: "Toàn thân, nhẹ nhàng khép lại", clips: [clip("gentle", "01"), clip(EVENING, "video-6adbdffc01814e54")] },
];

export function isProgrammeDay(day: unknown): day is number {
  return typeof day === "number" && Number.isInteger(day) && day >= 1 && day <= PROGRAMME_DAYS;
}

export function programmeDayDef(day: number): ProgrammeDayDef | null {
  return isProgrammeDay(day) ? PROGRAMME_DAY_DEFS[day - 1] : null;
}

export type ProgrammeDay = {
  day: number;
  def: ProgrammeDayDef;
  region: ChutRegion;
  clips: ChutClip[];
  /** A clip of the day was not in the catalogue: the day shows two gentle clips instead and says so. */
  fallback: boolean;
  /** The area had too few clips for this slice, so the day starts again from the first clips of the list. */
  repeated: boolean;
  totalSeconds: number;
};

/** The references of one day: `from` and the next one, wrapping to the start of the area's list. */
export function programmeClipRefs(def: ProgrammeDayDef, region: ChutRegion): { refs: ChutClipRef[]; repeated: boolean } {
  const length = region.clips.length;
  if (length === 0) return { refs: [], repeated: false };
  const refs: ChutClipRef[] = [];
  let repeated = false;
  for (let offset = 0; offset < PROGRAMME_CLIPS_PER_DAY; offset += 1) {
    const index = def.from + offset;
    if (index >= length) repeated = true;
    refs.push(region.clips[index % length]);
  }
  return { refs, repeated };
}

/** The two clips of `day`, or null for a day outside 1–7. When one of the day's own clips is missing from `courses` (or
 * hidden), the day uses the reserve slice of its area; when that is short too, it gives the two gentle fallback clips and
 * `fallback: true`, as Chút does. `regions` is for tests. */
export function buildProgrammeDay(courses: readonly FreeCourse[], day: number, regions: readonly ChutRegion[] = CHUT_REGIONS): ProgrammeDay | null {
  const def = programmeDayDef(day);
  if (!def) return null;
  const region = regions.find(item => item.id === def.regionId);
  if (!region) return null;
  const own = resolveChutClips(courses, def.clips);
  const reserve = own.length === PROGRAMME_CLIPS_PER_DAY ? null : programmeClipRefs(def, region);
  let clips = reserve ? resolveChutClips(courses, reserve.refs) : own;
  const repeated = reserve?.repeated ?? false;
  let fallback = false;
  if (clips.length < CHUT_MIN_CLIPS) {
    fallback = true;
    clips = resolveChutClips(courses, CHUT_FALLBACK_CLIPS);
  }
  return { day, def, region, clips, fallback, repeated: repeated && !fallback, totalSeconds: clips.reduce((total, clip) => total + clip.seconds, 0) };
}

// ---- Progress: one small value on this device ----

/** `startedDay`: the local date the first day was finished. `done`: for each day watched to the end, the local date. */
export type ProgrammeState = { v: 1; startedDay: string; done: Record<string, string> };

const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MAX_RAW = 1024;

/** A real calendar date written "YYYY-MM-DD". */
export function isCalendarDay(value: unknown): value is string {
  if (typeof value !== "string" || !DAY_PATTERN.test(value)) return false;
  const time = Date.parse(`${value}T00:00:00Z`);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value;
}

const hasOwn = (target: object, key: string) => Object.prototype.hasOwnProperty.call(target, key);

/** Reads a stored value. Anything malformed, of another version, with an unknown day or a date that is not a real calendar
 * day gives null (= not started); the programme never throws and never shows an error for it. */
export function parseProgramme(raw: string | null | undefined): ProgrammeState | null {
  if (typeof raw !== "string" || raw.length === 0 || raw.length > MAX_RAW) return null;
  try {
    const data: unknown = JSON.parse(raw);
    if (!data || typeof data !== "object" || Array.isArray(data)) return null;
    const record = data as Record<string, unknown>;
    if (record.v !== 1 || !isCalendarDay(record.startedDay)) return null;
    const stored = record.done;
    if (!stored || typeof stored !== "object" || Array.isArray(stored)) return null;
    const done: Record<string, string> = {};
    for (const key of Object.keys(stored)) {
      if (!/^[1-7]$/.test(key) || !hasOwn(stored, key)) return null;
      const value = (stored as Record<string, unknown>)[key];
      if (!isCalendarDay(value)) return null;
      done[key] = value;
    }
    return { v: 1, startedDay: record.startedDay, done };
  } catch {
    return null;
  }
}

export function serializeProgramme(state: ProgrammeState): string {
  const done: Record<string, string> = {};
  for (let day = 1; day <= PROGRAMME_DAYS; day += 1) if (isDone(state, day)) done[String(day)] = state.done[String(day)];
  return JSON.stringify({ v: 1, startedDay: state.startedDay, done });
}

export function isDone(state: ProgrammeState | null, day: number): boolean {
  return Boolean(state) && isProgrammeDay(day) && hasOwn(state!.done, String(day)) && isCalendarDay(state!.done[String(day)]);
}

/** Days done, in day order. */
export function doneDays(state: ProgrammeState | null): number[] {
  const days: number[] = [];
  for (let day = 1; day <= PROGRAMME_DAYS; day += 1) if (isDone(state, day)) days.push(day);
  return days;
}

/** Records `day` as watched to the end on `today`. The first day done starts the programme; a day already done keeps its
 * first date; an unknown day changes nothing. Returns a new state (the argument is never changed). */
export function markDayDone(state: ProgrammeState | null, day: number, today: string): ProgrammeState | null {
  if (!isProgrammeDay(day) || !isCalendarDay(today) || isDone(state, day)) return state;
  const next: ProgrammeState = state ? { v: 1, startedDay: state.startedDay, done: { ...state.done } } : { v: 1, startedDay: today, done: {} };
  next.done[String(day)] = today;
  return next;
}

/** The lowest day not done yet: 1 before the programme starts, null when all seven are done. */
export function nextDay(state: ProgrammeState | null): number | null {
  for (let day = 1; day <= PROGRAMME_DAYS; day += 1) if (!isDone(state, day)) return day;
  return null;
}

export function isFinished(state: ProgrammeState | null): boolean {
  return doneDays(state).length === PROGRAMME_DAYS;
}

/** Started = at least one day was watched to the end. */
export function isStarted(state: ProgrammeState | null): boolean {
  return doneDays(state).length > 0;
}

export type ProgrammeDayStatus = "done" | "next" | "todo";
export function dayStatus(state: ProgrammeState | null, day: number): ProgrammeDayStatus {
  return isDone(state, day) ? "done" : nextDay(state) === day ? "next" : "todo";
}

/** "Bắt đầu lại từ ngày 1": back to not started. */
export function restart(): null {
  return null;
}

/** "Hông và chân" for the title line "Ngày 3 · Hông và chân". */
export function dayHeading(day: number): string {
  const def = programmeDayDef(day);
  return def ? `Ngày ${day} · ${def.title}` : "";
}
