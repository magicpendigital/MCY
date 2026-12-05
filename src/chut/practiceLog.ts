import type { Snapshot } from "../app/model";

// X0 (plan 2026-11-29, Owner Q2/Q3/Q5 29/11): a device-only log of practice sessions, so Today, the Chút end screen and
// Journey can say honestly what the learner did this week, even when they skipped the feedback question.
// One entry per Chút sequence with at least one clip watched: local date, Chút area (or none), clips watched / total,
// seconds watched, and (X3) a random entry id that names no person. No feedback answers (those keep their own paths). At most 60 entries, none older than
// 8 weeks. A signed-in learner without the feedback-saving consent gets no area stored. Blocked storage keeps the log in
// memory for this app run only. The week starts on Monday, local time. Course lessons count through their existing
// "Sau tập" record ("Tôi đã thực hành"), merged at read time, never copied here.
// This file only imports types so the Node unit test can load it directly.

export const PRACTICE_LOG_KEY = "mcy.practice.log.v1";
export const PRACTICE_LOG_MAX = 60;
export const PRACTICE_LOG_DAYS = 56; // 8 weeks
const VERSION = 1;
const MAX_SECONDS = 24 * 60 * 60;
const MAX_CLIPS = 100;
const DAY_MS = 86_400_000;

/** `id` (X3, plan 2026-11-30): a random id made on this device so the account copy is never saved twice; older entries
 * have none until they are offered to the account. `short` (CL1, Owner 3/12): the session was the 2-clip short version
 * (rule R2); it stays on this device and is never part of the account row. */
export type PracticeEntry = { id?: string; day: string; regionId: string | null; watched: number; total: number; seconds: number; short?: true };
/** One counted session, from the log or from a course "Sau tập" record. */
export type PracticeSession = { day: string; regionId: string | null; seconds: number };
export type WeekSummary = { count: number; seconds: number; topRegionId: string | null; days: boolean[]; todayIndex: number };
type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
/** The four Chút areas (same codes as CHUT_REGIONS and the server contract). An entry naming anything else is dropped
 * when the log is read, so the device log can never carry free text in its area field (safety-gaps plan, GAP 5). */
export const PRACTICE_LOG_REGION_IDS: readonly string[] = ["neck-shoulders", "back", "hips-legs", "whole-body"];
const ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** "YYYY-MM-DD" of a moment in the device's local time. */
export function localDay(date: Date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function ordinal(day: string): number { return Math.floor(Date.parse(`${day}T00:00:00Z`) / DAY_MS); }
function fromOrdinal(value: number): string { return new Date(value * DAY_MS).toISOString().slice(0, 10); }
/** 0 = Monday … 6 = Sunday. */
export function weekdayIndex(day: string): number { return (new Date(ordinal(day) * DAY_MS).getUTCDay() + 6) % 7; }
export function mondayOf(day: string): string { return fromOrdinal(ordinal(day) - weekdayIndex(day)); }

function validDay(value: unknown): value is string {
  return typeof value === "string" && DAY_PATTERN.test(value) && fromOrdinal(ordinal(value)) === value;
}
const whole = (value: unknown, max: number): value is number => typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= max;

function validEntry(value: unknown): value is PracticeEntry {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return (item.id === undefined || (typeof item.id === "string" && ID_PATTERN.test(item.id))) && validDay(item.day)
    && (item.regionId === null || (typeof item.regionId === "string" && PRACTICE_LOG_REGION_IDS.indexOf(item.regionId) >= 0))
    && whole(item.total, MAX_CLIPS) && whole(item.watched, MAX_CLIPS) && item.watched >= 1 && item.watched <= item.total
    && whole(item.seconds, MAX_SECONDS) && (item.short === undefined || item.short === true);
}

/** Keeps entries of the last 8 weeks (none dated after today) and at most the 60 newest, in the order they were added. */
export function prunePracticeLog(entries: readonly PracticeEntry[], today: string = localDay()): PracticeEntry[] {
  const last = ordinal(today);
  const first = last - (PRACTICE_LOG_DAYS - 1);
  const kept = entries.filter(entry => { const value = ordinal(entry.day); return value >= first && value <= last; });
  return kept.slice(Math.max(0, kept.length - PRACTICE_LOG_MAX));
}

/** Reads a stored value; anything malformed or of another version gives an empty log, a bad entry is dropped. Never throws. */
export function parsePracticeLog(raw: string | null, today: string = localDay()): PracticeEntry[] {
  if (!raw) return [];
  try {
    const data = JSON.parse(raw) as { version?: unknown; entries?: unknown } | null;
    if (!data || typeof data !== "object" || data.version !== VERSION || !Array.isArray(data.entries)) return [];
    const entries = data.entries.filter(validEntry).map(copyEntry);
    return prunePracticeLog(entries, today);
  } catch {
    return [];
  }
}

function copyEntry(entry: PracticeEntry): PracticeEntry {
  const copy: PracticeEntry = { day: entry.day, regionId: entry.regionId, watched: entry.watched, total: entry.total, seconds: entry.seconds };
  if (entry.short === true) copy.short = true;
  return entry.id ? { id: entry.id, ...copy } : copy;
}

export function serializePracticeLog(entries: readonly PracticeEntry[]): string {
  return JSON.stringify({ version: VERSION, entries: entries.map(copyEntry) });
}

/** Adds one session; sessions with no clip watched are not practice and are ignored. */
export function appendPractice(entries: readonly PracticeEntry[], entry: PracticeEntry, today: string = localDay()): PracticeEntry[] {
  if (!validEntry(entry)) return [...entries];
  return prunePracticeLog([...entries, copyEntry(entry)], today);
}

/** Chút sessions from the log plus course lessons the learner marked as practised ("Sau tập" records that are not a
 * Chút answer, whose title starts with "Chuỗi "). A course record has no area and no measured time. */
export function practiceSessions(entries: readonly PracticeEntry[], snapshots: readonly Pick<Snapshot, "kind" | "date" | "lessonTitle">[] = []): PracticeSession[] {
  const courses = snapshots
    .filter(item => item.kind === "Sau tập" && validDay(item.date) && !(item.lessonTitle ?? "").startsWith("Chuỗi "))
    .map(item => ({ day: item.date, regionId: null, seconds: 0 }));
  // Course records first, so a Chút session of the same day counts as the later one in lastSession.
  return [...courses, ...entries.map(entry => ({ day: entry.day, regionId: entry.regionId, seconds: entry.seconds }))];
}

/** This Monday-to-Sunday week: number of sessions, seconds, the most practised area (ties: the latest), and which days
 * had a session. No streaks, no percentages. */
export function weekSummary(sessions: readonly PracticeSession[], today: string = localDay()): WeekSummary {
  const monday = ordinal(mondayOf(today));
  const days = [false, false, false, false, false, false, false];
  const regionCounts = new Map<string, number>();
  let count = 0;
  let seconds = 0;
  let topRegionId: string | null = null;
  for (const session of sessions) {
    const index = ordinal(session.day) - monday;
    if (index < 0 || index > 6) continue;
    count += 1;
    seconds += session.seconds;
    days[index] = true;
    if (session.regionId) {
      const next = (regionCounts.get(session.regionId) ?? 0) + 1;
      regionCounts.set(session.regionId, next);
      if (!topRegionId || next >= (regionCounts.get(topRegionId) ?? 0)) topRegionId = session.regionId;
    }
  }
  return { count, seconds, topRegionId, days, todayIndex: weekdayIndex(today) };
}

/** The latest session: the latest day, and within one day the last one in the list. */
export function lastSession(sessions: readonly PracticeSession[]): PracticeSession | null {
  let latest: PracticeSession | null = null;
  for (const session of sessions) if (!latest || session.day >= latest.day) latest = session;
  return latest;
}

/** Rule-based next area: never the one just practised; prefers an area not practised yet, then the one practised longest
 * ago, keeping the Owner's area order for ties. */
export function suggestNextRegion(entries: readonly Pick<PracticeEntry, "regionId">[], currentRegionId: string | null, regionOrder: readonly string[]): string | null {
  const lastSeen = new Map<string, number>();
  entries.forEach((entry, index) => { if (entry.regionId) lastSeen.set(entry.regionId, index); });
  let best: string | null = null;
  let bestSeen = Number.POSITIVE_INFINITY;
  for (const id of regionOrder) {
    if (id === currentRegionId) continue;
    const seen = lastSeen.has(id) ? lastSeen.get(id) as number : -1;
    if (best === null || seen < bestSeen) { best = id; bestSeen = seen; }
  }
  return best;
}

const WEEKDAYS_VI = ["Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy", "Chủ nhật"];
export const WEEKDAY_SHORT_VI = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];
export function weekdayLabel(index: number): string { return WEEKDAYS_VI[index] ?? ""; }
/** "Thứ Năm 26/11". */
export function dayLabel(day: string): string {
  const [, month, date] = day.split("-");
  return `${weekdayLabel(weekdayIndex(day))} ${Number(date)}/${Number(month)}`;
}

function defaultStorage(): StorageLike | null {
  try { return typeof window === "undefined" ? null : window.localStorage; } catch { return null; }
}

// The in-memory copy is the source of truth for this run; storage is a best-effort mirror.
let current: PracticeEntry[] | null = null;
const listeners = new Set<() => void>();

export function loadPracticeLog(storage: StorageLike | null = defaultStorage(), today: string = localDay()): PracticeEntry[] {
  if (current) return current;
  let raw: string | null = null;
  try { raw = storage ? storage.getItem(PRACTICE_LOG_KEY) : null; } catch { raw = null; }
  current = parsePracticeLog(raw, today);
  return current;
}

/** Keeps the new log for this run and tries to store it (an empty log removes the key). Returns false when storage is blocked. */
export function savePracticeLog(entries: PracticeEntry[], storage: StorageLike | null = defaultStorage()): boolean {
  current = entries;
  listeners.forEach(listener => listener());
  if (!storage) return false;
  try {
    if (entries.length) storage.setItem(PRACTICE_LOG_KEY, serializePracticeLog(entries));
    else storage.removeItem(PRACTICE_LOG_KEY);
    return true;
  } catch {
    return false;
  }
}

export function recordPractice(entry: PracticeEntry, storage: StorageLike | null = defaultStorage(), today: string = localDay()): PracticeEntry[] {
  const next = appendPractice(loadPracticeLog(storage, today), entry, today);
  savePracticeLog(next, storage);
  return next;
}

/** Gives every entry without an id the next id from `makeId` and stores the log (X3 Q3: before offering it to the account). */
export function assignPracticeIds(makeId: () => string, storage: StorageLike | null = defaultStorage(), today: string = localDay()): PracticeEntry[] {
  const log = loadPracticeLog(storage, today);
  if (log.every(entry => entry.id)) return log;
  const next = log.map(entry => entry.id ? entry : { id: makeId(), ...copyEntry(entry) });
  savePracticeLog(next, storage);
  return next;
}

/** "Xóa mọi ghi nhận trên máy này". */
export function clearPracticeLog(storage: StorageLike | null = defaultStorage()): boolean {
  return savePracticeLog([], storage);
}

export function subscribePracticeLog(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** Test helper: forget the in-memory copy, as a fresh app start would. */
export function resetPracticeLogForRun() { current = null; }
