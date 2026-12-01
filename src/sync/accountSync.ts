import type { PracticeTransport, SendResult } from "../chut/practiceSync";
import type { SavedLesson } from "../courses/lessonMemory";

// Bài đã lưu theo tài khoản (plan 2026-12-01-bai-da-luu-tai-khoan, Owner 1/12 approved Q1–Q6 and board R2c).
// A signed-in learner's saved lessons always go to the account; there is no on/off choice any more (Q6). A guest's list
// stays on this device and is merged into the account once at sign-in (Q1). Changes not sent yet wait in a per-account
// outbox on this device (lesson ids and times only). The session journal keeps its own X3 rule (wellbeing consent) and is
// not handled here. The transport (Edge `learner-practice`) is injected, so this file only imports types and the Node
// unit test loads it directly.

/** Kill switch: false keeps every saved list on this device only, as before R3. */
export const ACCOUNT_SYNC_ENABLED = true;
export const ACCOUNT_SYNC_PREFIX = "mcy.accountSync.v1:";
const OUTBOX_MAX = 200;
const BATCH = 20;
const ID = /^[A-Za-z0-9_-]{1,40}$/;
const AT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,6})?)?(Z|[+-]\d{2}:?\d{2})$/;

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;
export type SavedChange = { courseId: string; lessonId: string; saved: boolean; at: string };
/** mergeToast: lessons merged at sign-in whose "Đã thêm n bài…" notice waits until they reach the account.
 * here: lessons of this account saved from this device, so the others can read "· từ máy khác" (board R2c, 3). */
type Local = { outbox: SavedChange[]; mergeToast: number; here: string[] };
const HERE_MAX = 200;
export type FlushResult = "done" | "dropped" | "waiting" | "busy";

export function validSavedChange(value: unknown): value is SavedChange {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const item = value as Record<string, unknown>;
  return Object.keys(item).length === 4 && typeof item.courseId === "string" && ID.test(item.courseId)
    && typeof item.lessonId === "string" && ID.test(item.lessonId) && typeof item.saved === "boolean"
    && typeof item.at === "string" && AT.test(item.at) && !Number.isNaN(Date.parse(item.at));
}
const keyOf = (item: { courseId: string; lessonId: string }) => `${item.courseId}:${item.lessonId}`;
const time = (at: string | undefined) => (at ? Date.parse(at) : Number.NaN);

// ---------- in-memory state for this run ----------
const flushing = new Map<string, Promise<FlushResult>>();
/** The last send that could not reach the account, per account: the list screen shows the offline note. */
const waitingFor = new Set<string>();
const listeners = new Set<() => void>();
let version = 0;
const emit = () => { version += 1; listeners.forEach(listener => listener()); };

export function subscribeAccountSync(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export function accountSyncVersion(): number { return version; }
/** True while changes of this account wait because the last send did not reach the server (offline, server error). */
export function accountSyncWaiting(userId: string | null): boolean { return Boolean(userId && waitingFor.has(userId)); }
function setWaiting(userId: string, value: boolean) {
  if (waitingFor.has(userId) === value) return;
  if (value) waitingFor.add(userId); else waitingFor.delete(userId);
  emit();
}

// ---------- per-account storage on this device ----------
const storageKey = (userId: string) => `${ACCOUNT_SYNC_PREFIX}${userId}`;

function readLocal(userId: string, storage: StorageLike | null): Local {
  try {
    const raw = storage?.getItem(storageKey(userId));
    const data = raw ? JSON.parse(raw) as Partial<Local> : null;
    return {
      outbox: Array.isArray(data?.outbox) ? data.outbox.filter(validSavedChange) : [],
      mergeToast: typeof data?.mergeToast === "number" && Number.isFinite(data.mergeToast) && data.mergeToast > 0 ? Math.floor(data.mergeToast) : 0,
      here: Array.isArray(data?.here) ? data.here.filter((key): key is string => typeof key === "string" && key.length < 90).slice(0, HERE_MAX) : [],
    };
  } catch {
    return { outbox: [], mergeToast: 0, here: [] };
  }
}
function writeLocal(userId: string, local: Local, storage: StorageLike | null) {
  try {
    if (!storage) return;
    // Older records also held the R3 card state (snoozedUntil, snoozes); rewriting drops it.
    if (!local.outbox.length && !local.mergeToast && !local.here.length) storage.removeItem(storageKey(userId));
    else storage.setItem(storageKey(userId), JSON.stringify(local));
  } catch { /* blocked storage: the change is still sent in this run when the network allows */ }
  emit();
}

export function readSavedOutbox(userId: string, storage: StorageLike | null): SavedChange[] {
  return readLocal(userId, storage).outbox;
}

/** Queues saved-lesson changes; a later change of the same lesson replaces the queued one. */
export function queueSavedChanges(userId: string, changes: readonly SavedChange[], storage: StorageLike | null): SavedChange[] {
  const local = readLocal(userId, storage);
  const queue = local.outbox.slice();
  for (const change of changes) {
    if (!validSavedChange(change)) continue;
    const index = queue.findIndex(item => keyOf(item) === keyOf(change));
    if (index >= 0) queue.splice(index, 1);
    queue.push({ courseId: change.courseId, lessonId: change.lessonId, saved: change.saved, at: change.at });
  }
  const kept = queue.slice(Math.max(0, queue.length - OUTBOX_MAX));
  const saved = changes.filter(change => validSavedChange(change) && change.saved).map(keyOf);
  const here = [...saved, ...local.here.filter(key => !saved.includes(key))].slice(0, HERE_MAX);
  writeLocal(userId, { ...local, outbox: kept, here }, storage);
  return kept;
}

/** Marks lessons as saved from this device without sending anything (a guest save the account already had, Q1). */
export function markSavedHere(userId: string, refs: readonly { courseId: string; lessonId: string }[], storage: StorageLike | null) {
  if (!refs.length) return;
  const local = readLocal(userId, storage);
  const keys = refs.map(keyOf);
  writeLocal(userId, { ...local, here: [...keys, ...local.here.filter(key => !keys.includes(key))].slice(0, HERE_MAX) }, storage);
}

/** Lessons of this account that were saved from this device ("courseId:lessonId"). */
export function savedHere(userId: string, storage: StorageLike | null): Set<string> {
  return new Set(readLocal(userId, storage).here);
}

/** Sends waiting changes in batches of 20. 400 or 429 drop that batch (a retry cannot fix them) and the result is
 * "dropped", never "done"; anything else (offline, 5xx, the server not updated yet) waits for the next open or the
 * network coming back. */
export async function flushSavedOutbox(userId: string, send: PracticeTransport, storage: StorageLike | null): Promise<FlushResult> {
  if (flushing.has(userId)) return "busy";
  const run = (async (): Promise<FlushResult> => {
    let dropped = false;
    for (;;) {
      const queue = readSavedOutbox(userId, storage);
      if (!queue.length) { setWaiting(userId, false); return dropped ? "dropped" : "done"; }
      const batch = queue.slice(0, BATCH);
      let result: SendResult;
      try { result = await send(userId, { action: "saved_put", items: batch }); } catch { result = { ok: false, status: 0 }; }
      if (result.ok || result.status === 400 || result.status === 429) {
        const rest = readSavedOutbox(userId, storage).filter(item => !batch.some(sent => keyOf(sent) === keyOf(item) && sent.saved === item.saved && sent.at === item.at));
        writeLocal(userId, { ...readLocal(userId, storage), outbox: rest }, storage);
        if (!result.ok) dropped = true;
        continue;
      }
      setWaiting(userId, true);
      return "waiting";
    }
  })();
  flushing.set(userId, run);
  try {
    return await run;
  } finally {
    if (flushing.get(userId) === run) flushing.delete(userId);
  }
}

/** A send already running (another screen, the network coming back) is waited for instead of counted as a failure. */
export async function whenFree<T extends string>(attempt: () => Promise<T>, tries = 40): Promise<T> {
  for (let i = 0; ; i += 1) {
    const result = await attempt();
    if (result !== "busy" || i >= tries) return result;
    await new Promise(resolve => setTimeout(resolve, 250));
  }
}

const sortNewest = (items: readonly SavedLesson[]): SavedLesson[] => items.map((item, index) => ({ item, index })).sort((a, b) => {
  const ta = time(a.item.savedAt), tb = time(b.item.savedAt);
  if (Number.isNaN(ta) && Number.isNaN(tb)) return a.index - b.index;
  if (Number.isNaN(ta)) return 1;
  if (Number.isNaN(tb)) return -1;
  return tb - ta || a.index - b.index;
}).map(entry => entry.item);

/** The account's list as this device should show it: what the account holds, with this device's changes that have not
 * reached it yet applied on top. Newest first, capped at max. */
export function buildAccountList(remote: readonly SavedChange[], waiting: readonly SavedChange[], max: number): SavedLesson[] {
  const byKey = new Map<string, SavedLesson>();
  for (const change of remote) {
    if (validSavedChange(change) && change.saved) byKey.set(keyOf(change), { courseId: change.courseId, lessonId: change.lessonId, savedAt: change.at });
  }
  for (const change of waiting) {
    if (!validSavedChange(change)) continue;
    if (change.saved) byKey.set(keyOf(change), { courseId: change.courseId, lessonId: change.lessonId, savedAt: change.at });
    else byKey.delete(keyOf(change));
  }
  return sortNewest([...byKey.values()]).slice(0, max);
}

/** Reads the account's list. Null when it could not be read (offline, server error): the cached list stays. */
export async function pullSavedLessons(userId: string, send: PracticeTransport, storage: StorageLike | null, max: number): Promise<SavedLesson[] | null> {
  let result: SendResult;
  try { result = await send(userId, { action: "saved_list" }); } catch { result = { ok: false, status: 0 }; }
  const items = result.ok && result.data && typeof result.data === "object" && Array.isArray((result.data as { items?: unknown }).items)
    ? (result.data as { items: unknown[] }).items.filter(validSavedChange) : null;
  return items ? buildAccountList(items, readSavedOutbox(userId, storage), max) : null;
}

/** Q1: the guest list joins the account list once. A lesson the account already has keeps the account's time; new ones
 * are added up to max, newest first. What does not fit stays in the guest list on this device. */
export function mergeGuestSaved(guest: readonly SavedLesson[], account: readonly SavedLesson[], max: number, now: Date = new Date()):
  { added: SavedChange[]; list: SavedLesson[]; left: SavedLesson[] } {
  const have = new Set(account.map(keyOf));
  const room = Math.max(0, max - account.length);
  const fresh = sortNewest(guest.filter(item => !have.has(keyOf(item))));
  const fits = fresh.slice(0, room);
  const at = now.toISOString();
  const added = fits.map(item => ({ courseId: item.courseId, lessonId: item.lessonId, saved: true, at: item.savedAt ?? at })).filter(validSavedChange);
  const addedKeys = new Set(added.map(keyOf));
  return {
    added,
    list: sortNewest([...account, ...fits.filter(item => addedKeys.has(keyOf(item))).map(item => ({ ...item, savedAt: item.savedAt ?? at }))]).slice(0, max),
    left: fresh.filter(item => !addedKeys.has(keyOf(item))),
  };
}

/** The "Đã thêm n bài lưu trên máy này vào tài khoản" notice waits until those lessons reached the account. */
export function addMergeToast(userId: string, count: number, storage: StorageLike | null) {
  if (count <= 0) return;
  const local = readLocal(userId, storage);
  writeLocal(userId, { ...local, mergeToast: local.mergeToast + count }, storage);
}
/** Returns the count to announce once nothing of this account is waiting any more, and clears it. */
export function takeMergeToast(userId: string, storage: StorageLike | null): number {
  const local = readLocal(userId, storage);
  if (!local.mergeToast || local.outbox.length) return 0;
  writeLocal(userId, { ...local, mergeToast: 0 }, storage);
  return local.mergeToast;
}

/** "Xóa dữ liệu đã lưu": the saved-lesson changes waiting here are dropped, then the server delete runs (saved lessons
 * and the journal). On failure what was held is queued again, unless newer changes replaced it meanwhile. */
export async function deleteAccountData(userId: string, storage: StorageLike | null, deleteOnServer: () => Promise<boolean>): Promise<boolean> {
  const held = readSavedOutbox(userId, storage);
  writeLocal(userId, { ...readLocal(userId, storage), outbox: [] }, storage);
  // A saved_put already on its way must land before the delete, or its lessons would come back after it.
  const running = flushing.get(userId);
  if (running) { try { await running; } catch { /* it ends either way */ } }
  const ok = await deleteOnServer();
  if (!ok) {
    const current = readSavedOutbox(userId, storage);
    const newer = new Set(current.map(keyOf));
    writeLocal(userId, { ...readLocal(userId, storage), outbox: [] }, storage);
    queueSavedChanges(userId, [...held.filter(item => !newer.has(keyOf(item))), ...current], storage);
    return false;
  }
  setWaiting(userId, false);
  return true;
}

/** Account deletion on this device: forget the outbox and the pending notice of that account. */
export function forgetAccountSync(userId: string, storage: StorageLike | null) {
  try { storage?.removeItem(storageKey(userId)); } catch { /* nothing else to do */ }
  setWaiting(userId, false);
  emit();
}

/** Test helper: a fresh app run. */
export function resetAccountSyncForRun() {
  flushing.clear();
  waitingFor.clear();
  version = 0;
}
