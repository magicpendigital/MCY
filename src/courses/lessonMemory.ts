import { useSyncExternalStore } from "react";

// Memory for the free video lessons on this device: saved lessons, the lessons the learner opened the player for, and
// best-effort playback progress from the YouTube player. "Opened" means the learner pressed Play. "Completed" is only set
// when the player reported enough forward playback; nothing here claims a lesson was watched otherwise.
//
// Saved lessons follow who is using the app (plan 2026-12-01-bai-da-luu-tai-khoan, board R2c, Owner 1/12):
//   * a guest's saved list lives in this device's memory (STORAGE_KEY) and never leaves the device;
//   * a signed-in learner's saved list is the account's list; this device keeps a cache of it under its own key
//     (ACCOUNT_PREFIX + userId), removed again at sign-out so the next person on a shared device does not see it.
// Opened lessons, the last lesson and playback progress stay per device, whoever is signed in.
const STORAGE_KEY = "mcy.lessonMemory.v1";
const ACCOUNT_PREFIX = "mcy.savedLessons.v1:";
const SCOPE_KEY = "mcy.savedScope.v1";
const MAX_SAVED = 60;
const MAX_OPENED = 120;
const DAY_MS = 24 * 60 * 60 * 1000;

export type LessonRef = { courseId: string; lessonId: string };
/** savedAt is when the lesson was saved (absent on lessons saved before R3). */
export type SavedLesson = LessonRef & { savedAt?: string };
/** at is when the learner last pressed Play (absent on entries recorded before R2c). */
export type OpenedLesson = LessonRef & { at?: string };
export type LessonProgress = { watchedSeconds: number; durationSeconds: number; completed: boolean; at: string };
export type LessonMemory = { saved: SavedLesson[]; opened: OpenedLesson[]; last: (LessonRef & { at: string }) | null; progress: Record<string, LessonProgress> };
/** A save or unsave, in the shape the account outbox sends. */
export type SavedLessonChange = LessonRef & { saved: boolean; at: string };
export const MAX_SAVED_LESSONS = MAX_SAVED;

const EMPTY: LessonMemory = { saved: [], opened: [], last: null, progress: {} };
export const progressKey = (ref: LessonRef) => `${ref.courseId}:${ref.lessonId}`;
const validAt = (value: unknown): value is string => typeof value === "string" && value.length < 40 && !Number.isNaN(Date.parse(value));
const isProgress = (value: unknown): value is LessonProgress => {
  const item = value as Partial<LessonProgress> | null;
  return Boolean(item && Number.isFinite(item.watchedSeconds) && Number.isFinite(item.durationSeconds) && typeof item.completed === "boolean" && typeof item.at === "string");
};
const isRef = (value: unknown): value is LessonRef => {
  const item = value as Partial<LessonRef> | null;
  return Boolean(item && typeof item.courseId === "string" && typeof item.lessonId === "string" && item.courseId.length < 40 && item.lessonId.length < 40);
};
const sameRef = (a: LessonRef, b: LessonRef) => a.courseId === b.courseId && a.lessonId === b.lessonId;
const toSaved = (item: SavedLesson): SavedLesson => validAt(item.savedAt)
  ? { courseId: item.courseId, lessonId: item.lessonId, savedAt: item.savedAt } : { courseId: item.courseId, lessonId: item.lessonId };
const toOpened = (item: OpenedLesson): OpenedLesson => validAt(item.at)
  ? { courseId: item.courseId, lessonId: item.lessonId, at: item.at } : { courseId: item.courseId, lessonId: item.lessonId };
const parseSaved = (value: unknown): SavedLesson[] => Array.isArray(value) ? value.filter(isRef).slice(0, MAX_SAVED).map(toSaved) : [];

function parse(raw: string | null): LessonMemory {
  if (!raw) return EMPTY;
  try {
    const data = JSON.parse(raw) as Partial<LessonMemory>;
    const last = data.last as (LessonRef & { at?: unknown }) | null | undefined;
    return {
      saved: parseSaved(data.saved),
      opened: Array.isArray(data.opened) ? data.opened.filter(isRef).slice(0, MAX_OPENED).map(toOpened) : [],
      last: last && isRef(last) && typeof last.at === "string" ? { courseId: last.courseId, lessonId: last.lessonId, at: last.at } : null,
      progress: Object.fromEntries(Object.entries(data.progress && typeof data.progress === "object" ? data.progress : {}).filter(([key, value]) => key.length < 90 && isProgress(value)).slice(0, MAX_OPENED)) as Record<string, LessonProgress>,
    };
  } catch {
    return EMPTY;
  }
}

// ---------- state for this run ----------
let device: LessonMemory = EMPTY;      // the guest list plus opened/last/progress, as stored under STORAGE_KEY
let scope: string | null = null;       // the signed-in account whose list is shown, or null for the guest list
let account: SavedLesson[] = [];       // that account's cached list
let snapshot: LessonMemory = EMPTY;
let loaded = false;
const listeners = new Set<() => void>();

const storage = (): Storage | null => { try { return window.localStorage; } catch { return null; } };
const read = (key: string) => { try { return storage()?.getItem(key) ?? null; } catch { return null; } };
const write = (key: string, value: string | null) => {
  try { if (value === null) storage()?.removeItem(key); else storage()?.setItem(key, value); } catch { /* Private mode or blocked storage: memory then lasts for this run only. */ }
};
function readAccount(userId: string): SavedLesson[] {
  try { return parseSaved(JSON.parse(read(ACCOUNT_PREFIX + userId) ?? "[]")); } catch { return []; }
}
function publish() {
  snapshot = { ...device, saved: scope ? account : device.saved };
  listeners.forEach(listener => listener());
}
function load() {
  if (loaded) return;
  loaded = true;
  device = parse(read(STORAGE_KEY));
  const stored = read(SCOPE_KEY);
  scope = stored && stored.length < 80 ? stored : null;
  account = scope ? readAccount(scope) : [];
  snapshot = { ...device, saved: scope ? account : device.saved };
}
function commitDevice(next: LessonMemory) {
  device = next;
  write(STORAGE_KEY, JSON.stringify(next));
  publish();
}
function commitSaved(list: SavedLesson[]) {
  if (scope) { account = list; write(ACCOUNT_PREFIX + scope, JSON.stringify(list)); publish(); }
  else commitDevice({ ...device, saved: list });
}

export function getLessonMemory(): LessonMemory { load(); return snapshot; }
export function isLessonSaved(memory: LessonMemory, ref: LessonRef) { return memory.saved.some(item => sameRef(item, ref)); }
export function isLessonOpened(memory: LessonMemory, ref: LessonRef) { return memory.opened.some(item => sameRef(item, ref)); }

/** Whose saved list is shown: the signed-in account, or null for the guest list on this device. */
export function getSavedScope(): string | null { load(); return scope; }
/** Switches the saved list to an account (sign-in) or back to the guest list (sign-out). Leaving an account removes its
 * cached list from this device (Q2). */
export function setSavedScope(userId: string | null) {
  load();
  if (scope === userId) return;
  if (scope) write(ACCOUNT_PREFIX + scope, null);
  scope = userId;
  write(SCOPE_KEY, userId);
  account = userId ? readAccount(userId) : [];
  publish();
}
/** The guest list on this device, whoever is signed in (used by the one-time merge at sign-in, Q1). */
export function getGuestSaved(): SavedLesson[] { load(); return device.saved; }
export function setGuestSaved(list: readonly SavedLesson[]) {
  load();
  commitDevice({ ...device, saved: list.filter(isRef).map(toSaved).slice(0, MAX_SAVED) });
}

/** Saves or unsaves in the list shown now and returns the change for the account outbox. Returns null when the list
 * already holds 60 lessons: nothing is dropped silently, the screen offers lessons to unsave instead (board R2c, 9). */
export function toggleSavedLesson(ref: LessonRef, now = new Date()): SavedLessonChange | null {
  const memory = getLessonMemory();
  const ours = { courseId: ref.courseId, lessonId: ref.lessonId };
  const at = now.toISOString();
  if (isLessonSaved(memory, ours)) {
    commitSaved(memory.saved.filter(item => !sameRef(item, ours)));
    return { ...ours, saved: false, at };
  }
  if (memory.saved.length >= MAX_SAVED) return null;
  commitSaved([{ ...ours, savedAt: at }, ...memory.saved]);
  return { ...ours, saved: true, at };
}
/** Unsaves one lesson (list screen, limit sheet); null when it was not saved. */
export function unsaveLesson(ref: LessonRef, now = new Date()): SavedLessonChange | null {
  return isLessonSaved(getLessonMemory(), ref) ? toggleSavedLesson(ref, now) : null;
}
/** Replaces the list shown now (the account copy after a pull). Newest first, capped like a save. */
export function setSavedLessons(saved: readonly SavedLesson[]) {
  const memory = getLessonMemory();
  const next = saved.filter(isRef).map(toSaved).slice(0, MAX_SAVED);
  const unchanged = next.length === memory.saved.length && next.every((item, index) => sameRef(item, memory.saved[index]) && item.savedAt === memory.saved[index].savedAt);
  if (!unchanged) commitSaved(next);
}
export function recordLessonOpened(ref: LessonRef, now = new Date()) {
  getLessonMemory();
  const ours = { courseId: ref.courseId, lessonId: ref.lessonId };
  const at = now.toISOString();
  commitDevice({ ...device, opened: [{ ...ours, at }, ...device.opened.filter(item => !sameRef(item, ours))].slice(0, MAX_OPENED), last: { ...ours, at } });
}
/** Keeps the best watched time and never un-completes a lesson. Called a few times a minute while a lesson plays. */
export function recordLessonProgress(ref: LessonRef, report: { watchedSeconds: number; durationSeconds: number; completed: boolean }, now = new Date()) {
  if (!Number.isFinite(report.watchedSeconds) || !Number.isFinite(report.durationSeconds) || report.durationSeconds <= 0) return;
  getLessonMemory();
  const key = progressKey(ref);
  const before = device.progress[key];
  const next: LessonProgress = {
    watchedSeconds: Math.max(before?.watchedSeconds ?? 0, Math.min(report.watchedSeconds, report.durationSeconds * 3)),
    durationSeconds: report.durationSeconds,
    completed: Boolean(before?.completed) || report.completed,
    at: now.toISOString(),
  };
  if (before && before.watchedSeconds === next.watchedSeconds && before.completed === next.completed) return;
  const entries = Object.entries({ ...device.progress, [key]: next });
  commitDevice({ ...device, progress: Object.fromEntries(entries.slice(-MAX_OPENED)) });
}
export function isLessonCompleted(memory: LessonMemory, ref: LessonRef) { return memory.progress[progressKey(ref)]?.completed === true; }
/** Clears this device's memory (guest list, opened, progress). An account's list is changed only through the account. */
export function clearLessonMemory() { getLessonMemory(); commitDevice(EMPTY); }

// ---------- "Đã đủ 60 bài": lessons the learner may want to unsave (computed on this device only) ----------
export type UnsaveSuggestion = { item: SavedLesson; reason: "not_reopened"; since: string | null } | { item: SavedLesson; reason: "last_opened"; since: string };
const ms = (at: string | undefined) => (at ? Date.parse(at) : Number.NaN);

/** First lessons not opened again on this device since they were saved (saved longest ago first), then lessons opened
 * since (opened longest ago first). Lessons saved before save times were kept count as saved longest ago. */
export function suggestUnsave(memory: LessonMemory, count = 3): UnsaveSuggestion[] {
  const notReopened: { item: SavedLesson; time: number }[] = [];
  const reopened: { item: SavedLesson; time: number; at: string }[] = [];
  for (const item of memory.saved) {
    const opened = memory.opened.find(entry => sameRef(entry, item));
    const savedTime = ms(item.savedAt);
    const openedTime = ms(opened?.at);
    if (opened?.at && !Number.isNaN(openedTime) && !(openedTime < savedTime)) reopened.push({ item, time: openedTime, at: opened.at });
    else notReopened.push({ item, time: Number.isNaN(savedTime) ? -Infinity : savedTime });
  }
  notReopened.sort((a, b) => a.time - b.time);
  reopened.sort((a, b) => a.time - b.time);
  return [
    ...notReopened.map(({ item }): UnsaveSuggestion => ({ item, reason: "not_reopened", since: item.savedAt ?? null })),
    ...reopened.map(({ item, at }): UnsaveSuggestion => ({ item, reason: "last_opened", since: at })),
  ].slice(0, count);
}

/** "hôm nay", "hôm qua", "3 ngày trước", "2 tuần trước", "3 tháng trước", "1 năm trước" (calendar days, local time). */
export function relativeDayVi(at: string, now = new Date()): string {
  const then = new Date(at);
  if (Number.isNaN(then.getTime())) return "";
  const startOf = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const days = Math.max(0, Math.round((startOf(now) - startOf(then)) / DAY_MS));
  if (days === 0) return "hôm nay";
  if (days === 1) return "hôm qua";
  if (days < 7) return `${days} ngày trước`;
  if (days < 30) return `${Math.floor(days / 7)} tuần trước`;
  if (days < 365) return `${Math.floor(days / 30)} tháng trước`;
  return `${Math.floor(days / 365)} năm trước`;
}

export function useLessonMemory(): LessonMemory {
  return useSyncExternalStore(
    listener => { listeners.add(listener); return () => { listeners.delete(listener); }; },
    getLessonMemory,
    () => EMPTY,
  );
}

/** Test helper: a fresh app run that reads storage again. */
export function resetLessonMemoryForRun() { loaded = false; device = EMPTY; scope = null; account = []; snapshot = EMPTY; }
