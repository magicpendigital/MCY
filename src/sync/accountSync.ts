import type { PracticeTransport, SendResult } from "../chut/practiceSync";
import type { SavedLesson } from "../courses/lessonMemory";

// R3 "Lưu vào tài khoản" (plan 2026-11-30-dong-bo-du-lieu, Owner approved Q1–Q6 and boards R2/R2b on 30/11).
// One choice per account covers saved lessons and the session journal (X3). Saved lessons go to the account only after
// the learner turns the choice on explicitly; the journal keeps its X3 rule (wellbeing consent) and stops when the choice
// is explicitly off. Off stops uploads only: the copy on this device stays, and "Xóa dữ liệu đã lưu" deletes the server
// copy. Unsent saved-lesson changes wait in a per-account outbox on this device. The transport (Edge `learner-practice`)
// and the lesson store are injected, so this file only imports types and the Node unit test loads it directly.

/** Kill switch: false hides the card and the Cá nhân row; saved lessons stay device-only as before R3. */
export const ACCOUNT_SYNC_ENABLED = true;
/** The reviewed explanation copy the learner saw when choosing (board R2b). */
export const ACCOUNT_SYNC_COPY_VERSION = "account-sync-0.1";
export const ACCOUNT_SYNC_PREFIX = "mcy.accountSync.v1:";
export const ACCOUNT_SYNC_SNOOZE_MS = 30 * 24 * 60 * 60 * 1000;
const OUTBOX_MAX = 200;
const BATCH = 20;
const ID = /^[A-Za-z0-9_-]{1,40}$/;
const AT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,6})?)?(Z|[+-]\d{2}:?\d{2})$/;

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;
export type AccountSyncChoice = { enabled: boolean; explicit: boolean; journalConsent: boolean; savedCount: number; journalCount: number };
export type SavedChange = { courseId: string; lessonId: string; saved: boolean; at: string };
export type UploadProgress =
  | { phase: "idle" }
  | { phase: "saving"; done: number; total: number }
  | { phase: "done" }
  | { phase: "error"; done: number; total: number };
type Local = { outbox: SavedChange[]; snoozedUntil: number | null; snoozes: number };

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
let choice: { userId: string; value: AccountSyncChoice } | null = null;
let choiceLoading: { userId: string; promise: Promise<AccountSyncChoice | null> } | null = null;
let progress: { userId: string; value: UploadProgress } | null = null;
type FlushResult = "done" | "dropped" | "waiting" | "off" | "busy";
const flushing = new Map<string, Promise<FlushResult>>();
const listeners = new Set<() => void>();
let version = 0;
const emit = () => { version += 1; listeners.forEach(listener => listener()); };

export function subscribeAccountSync(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export function accountSyncVersion(): number { return version; }

/** The choice read from the account in this run, or null while unknown. */
export function getAccountSyncChoice(userId: string | null): AccountSyncChoice | null {
  return choice && userId && choice.userId === userId ? choice.value : null;
}
export function getUploadProgress(userId: string | null): UploadProgress {
  return progress && userId && progress.userId === userId ? progress.value : { phase: "idle" };
}
/** Saved lessons go to the account only after an explicit "Bật". */
export function savedUploadAllowed(userId: string | null): boolean {
  const value = getAccountSyncChoice(userId);
  return ACCOUNT_SYNC_ENABLED && Boolean(value?.explicit && value.enabled);
}
/** The journal (X3) stops only when the learner explicitly turned the choice off. */
export function journalSyncBlocked(userId: string | null): boolean {
  const value = getAccountSyncChoice(userId);
  return ACCOUNT_SYNC_ENABLED && Boolean(value?.explicit && !value.enabled);
}

function parseChoice(data: unknown): AccountSyncChoice | null {
  if (!data || typeof data !== "object") return null;
  const row = data as Record<string, unknown>;
  if (typeof row.enabled !== "boolean" || typeof row.explicit !== "boolean") return null;
  const count = (value: unknown) => (typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.floor(value) : 0);
  return { enabled: row.enabled, explicit: row.explicit, journalConsent: row.journalConsent === true, savedCount: count(row.savedCount), journalCount: count(row.journalCount) };
}
function setChoice(userId: string, value: AccountSyncChoice) {
  choice = { userId, value };
  emit();
}

/** Reads the choice once per account per run (again with force). A failure leaves it unknown; nothing is assumed. */
export async function loadAccountSyncChoice(userId: string, send: PracticeTransport, force = false): Promise<AccountSyncChoice | null> {
  if (!force && getAccountSyncChoice(userId)) return getAccountSyncChoice(userId);
  // Several screens mount at once: they all wait for the one read in flight instead of giving up.
  if (choiceLoading?.userId === userId) return choiceLoading.promise;
  const promise = (async () => {
    let result: SendResult;
    try { result = await send(userId, { action: "sync_get" }); } catch { result = { ok: false, status: 0 }; }
    if (choiceLoading?.userId !== userId) return null;
    const value = result.ok ? parseChoice(result.data) : null;
    if (value) setChoice(userId, value);
    return value;
  })();
  choiceLoading = { userId, promise };
  try {
    return await promise;
  } finally {
    if (choiceLoading?.promise === promise) choiceLoading = null;
  }
}

/** Turns the choice on or off on the server. Off also drops the saved-lesson changes still waiting here. */
export async function setAccountSync(userId: string, enabled: boolean, send: PracticeTransport, storage: StorageLike | null): Promise<boolean> {
  let result: SendResult;
  try { result = await send(userId, { action: "sync_set", enabled, copyVersion: ACCOUNT_SYNC_COPY_VERSION }); } catch { result = { ok: false, status: 0 }; }
  if (!result.ok) return false;
  const value = parseChoice(result.data);
  const before = getAccountSyncChoice(userId);
  setChoice(userId, value ?? { enabled, explicit: true, journalConsent: before?.journalConsent ?? false, savedCount: before?.savedCount ?? 0, journalCount: before?.journalCount ?? 0 });
  if (!enabled) {
    writeLocal(userId, { ...readLocal(userId, storage), outbox: [] }, storage);
    // An old "Thử lại" must not turn uploads back on behind the learner's back.
    if (progress?.userId === userId) { progress = null; emit(); }
  }
  return true;
}

/** Explicitly off: changes made while the choice was unknown stay on this device only (Q5). */
export function dropSavedOutbox(userId: string, storage: StorageLike | null) {
  writeLocal(userId, { ...readLocal(userId, storage), outbox: [] }, storage);
}

// ---------- whose lessons are on this device ----------
// The saved list and the session journal on a device are not tied to an account. The first account that turns
// "Lưu vào tài khoản" on here claims them; another account signed in later never uploads or merges that list.
const OWNER_KEY = "mcy.accountSyncOwner.v1";
export function deviceListOwner(storage: StorageLike | null): string | null {
  try { return storage?.getItem(OWNER_KEY) ?? null; } catch { return null; }
}
export function deviceListIsMine(userId: string, storage: StorageLike | null): boolean {
  const owner = deviceListOwner(storage);
  return owner === null || owner === userId;
}
function claimDeviceList(userId: string, storage: StorageLike | null) {
  try { if (storage && deviceListOwner(storage) === null) storage.setItem(OWNER_KEY, userId); } catch { /* blocked storage */ }
}

// ---------- per-account storage on this device ----------
const storageKey = (userId: string) => `${ACCOUNT_SYNC_PREFIX}${userId}`;

function readLocal(userId: string, storage: StorageLike | null): Local {
  try {
    const raw = storage?.getItem(storageKey(userId));
    const data = raw ? JSON.parse(raw) as Partial<Local> : null;
    return {
      outbox: Array.isArray(data?.outbox) ? data.outbox.filter(validSavedChange) : [],
      snoozedUntil: typeof data?.snoozedUntil === "number" && Number.isFinite(data.snoozedUntil) ? data.snoozedUntil : null,
      snoozes: typeof data?.snoozes === "number" && Number.isFinite(data.snoozes) ? data.snoozes : 0,
    };
  } catch {
    return { outbox: [], snoozedUntil: null, snoozes: 0 };
  }
}
function writeLocal(userId: string, local: Local, storage: StorageLike | null) {
  try {
    if (!storage) return;
    if (!local.outbox.length && local.snoozedUntil === null && !local.snoozes) storage.removeItem(storageKey(userId));
    else storage.setItem(storageKey(userId), JSON.stringify(local));
  } catch { /* blocked storage: the change is still sent in this run when the network allows */ }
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
  writeLocal(userId, { ...local, outbox: kept }, storage);
  return kept;
}

/** Sends waiting changes in batches of 20. 409 means the choice is off (nothing more is sent); 400 or 429 drop that
 * batch (a retry cannot fix them) and the result is "dropped", never "done"; anything else waits for the next open or
 * the network coming back. */
export async function flushSavedOutbox(userId: string, send: PracticeTransport, storage: StorageLike | null,
  onBatch?: (sent: number) => void): Promise<FlushResult> {
  if (flushing.has(userId)) return "busy";
  const run = (async (): Promise<FlushResult> => {
    let dropped = false;
    for (;;) {
      const queue = readSavedOutbox(userId, storage);
      if (!queue.length) return dropped ? "dropped" : "done";
      const batch = queue.slice(0, BATCH);
      let result: SendResult;
      try { result = await send(userId, { action: "saved_put", items: batch }); } catch { result = { ok: false, status: 0 }; }
      const rest = () => readSavedOutbox(userId, storage).filter(item => !batch.some(sent => keyOf(sent) === keyOf(item) && sent.saved === item.saved && sent.at === item.at));
      if (result.ok || result.status === 400 || result.status === 429) {
        writeLocal(userId, { ...readLocal(userId, storage), outbox: rest() }, storage);
        if (result.ok) onBatch?.(batch.length);
        else dropped = true;
        continue;
      }
      if (result.status === 409) {
        writeLocal(userId, { ...readLocal(userId, storage), outbox: [] }, storage);
        const before = getAccountSyncChoice(userId);
        if (before) setChoice(userId, { ...before, enabled: false, explicit: true });
        return "off";
      }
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
async function whenFree<T extends string>(attempt: () => Promise<T>, tries = 40): Promise<T> {
  for (let i = 0; ; i += 1) {
    const result = await attempt();
    if (result !== "busy" || i >= tries) return result;
    await new Promise(resolve => setTimeout(resolve, 250));
  }
}

/** Joins the account copy into this device's saved list. A lesson saved elsewhere is added; an unsave made elsewhere
 * after this device saved it removes it; a change of this device still waiting to go wins over the account copy. */
export function mergeSavedLessons(local: readonly SavedLesson[], remote: readonly SavedChange[], waiting: readonly SavedChange[], max: number): SavedLesson[] {
  const pending = new Set(waiting.map(keyOf));
  const byKey = new Map<string, SavedLesson>();
  local.forEach(item => byKey.set(keyOf(item), item));
  for (const change of remote) {
    if (!validSavedChange(change) || pending.has(keyOf(change))) continue;
    const mine = byKey.get(keyOf(change));
    if (change.saved) {
      if (!mine) byKey.set(keyOf(change), { courseId: change.courseId, lessonId: change.lessonId, savedAt: change.at });
    } else if (mine && !(time(mine.savedAt) > time(change.at))) {
      byKey.delete(keyOf(change));
    }
  }
  const ordered = [...byKey.values()].map((item, index) => ({ item, index }));
  ordered.sort((a, b) => {
    const ta = time(a.item.savedAt), tb = time(b.item.savedAt);
    if (Number.isNaN(ta) && Number.isNaN(tb)) return a.index - b.index;
    if (Number.isNaN(ta)) return 1;
    if (Number.isNaN(tb)) return -1;
    return tb - ta || a.index - b.index;
  });
  return ordered.map(entry => entry.item).slice(0, max);
}

export type SavedStore = { get(): readonly SavedLesson[]; set(list: readonly SavedLesson[]): void; max: number };

/** Reads the account copy of saved lessons and merges it in. Only while the choice is on. */
export async function pullSavedLessons(userId: string, send: PracticeTransport, storage: StorageLike | null, store: SavedStore): Promise<boolean> {
  // The list on this device belongs to another account: never mix this account's lessons into it.
  if (!savedUploadAllowed(userId) || !deviceListIsMine(userId, storage)) return false;
  let result: SendResult;
  try { result = await send(userId, { action: "saved_list" }); } catch { result = { ok: false, status: 0 }; }
  const items = result.ok && result.data && typeof result.data === "object" && Array.isArray((result.data as { items?: unknown }).items)
    ? (result.data as { items: unknown[] }).items.filter(validSavedChange) : null;
  if (!items || !savedUploadAllowed(userId) || !deviceListIsMine(userId, storage)) return false;
  claimDeviceList(userId, storage);
  store.set(mergeSavedLessons(store.get(), items, readSavedOutbox(userId, storage), store.max));
  return true;
}

export type UploadDeps = {
  send: PracticeTransport;
  storage: StorageLike | null;
  store: SavedStore;
  /** Present when the journal goes too (wellbeing consent): count of device sessions queued, then the X3 flush. */
  journal?: { queue(): number; flush(): Promise<string> };
  now?: Date;
};

function setProgress(userId: string, value: UploadProgress) {
  progress = { userId, value };
  emit();
}

/** "Bật lưu vào tài khoản": turn the choice on, then send every saved lesson and (with consent) the journal, showing
 * "Đang lưu x/y". On failure what was not sent waits on this device and the card offers "Thử lại". */
export async function runAccountUpload(userId: string, deps: UploadDeps): Promise<boolean> {
  const at = (deps.now ?? new Date()).toISOString();
  // Lessons and sessions left on this device by another account are never sent under this one.
  const mine = deviceListIsMine(userId, deps.storage);
  const saved = mine ? deps.store.get() : [];
  const changes: SavedChange[] = saved.map(item => ({ courseId: item.courseId, lessonId: item.lessonId, saved: true, at: item.savedAt ?? at })).filter(validSavedChange);
  const waiting = readSavedOutbox(userId, deps.storage).filter(item => !changes.some(change => keyOf(change) === keyOf(item))).length;
  const journal = mine ? deps.journal : undefined;
  const journalRows = journal ? journal.queue() : 0;
  const total = changes.length + waiting + journalRows;
  let done = 0;
  setProgress(userId, { phase: "saving", done, total });
  const fail = () => { setProgress(userId, { phase: "error", done, total }); return false; };
  if (!(getAccountSyncChoice(userId)?.explicit && getAccountSyncChoice(userId)?.enabled)) {
    if (!await setAccountSync(userId, true, deps.send, deps.storage)) return fail();
  }
  if (mine) claimDeviceList(userId, deps.storage);
  // Turned off in Cá nhân while this ran: stop, show nothing, and never switch it back on.
  const stillOn = () => Boolean(getAccountSyncChoice(userId)?.enabled);
  const stopped = () => { clearUploadProgress(userId); return false; };
  // Every lesson saved here goes with the time it was saved (pre-R3 saves: now); the server keeps the newest change.
  queueSavedChanges(userId, changes, deps.storage);
  const savedResult = await whenFree(() => flushSavedOutbox(userId, deps.send, deps.storage, sent => {
    done = Math.min(total, done + sent);
    setProgress(userId, { phase: "saving", done, total });
  }));
  if (!stillOn()) return stopped();
  if (savedResult !== "done") return fail();
  done = changes.length + waiting;
  if (journal && journalRows) {
    const journalResult = await whenFree(() => journal.flush());
    if (!stillOn()) return stopped();
    if (journalResult !== "done") return fail();
    done = total;
  }
  const before = getAccountSyncChoice(userId);
  if (!before?.enabled) return stopped();
  setProgress(userId, { phase: "done" });
  setChoice(userId, { ...before, savedCount: Math.max(before.savedCount, changes.length) });
  return true;
}

/** The card's done or error line has been seen: back to idle. */
export function clearUploadProgress(userId: string) {
  if (progress?.userId === userId) { progress = null; emit(); }
}

/** "Xóa dữ liệu đã lưu": the saved-lesson changes waiting here are dropped, then the journal delete runs (it holds the
 * journal outbox and sends `data_delete`). Copies on this device are never touched. Works with the choice off. */
export async function deleteAccountData(userId: string, storage: StorageLike | null, deleteOnServer: () => Promise<boolean>): Promise<boolean> {
  const held = readSavedOutbox(userId, storage);
  writeLocal(userId, { ...readLocal(userId, storage), outbox: [] }, storage);
  // A saved_put already on its way must land before the delete, or its lessons would come back after it.
  const running = flushing.get(userId);
  if (running) { try { await running; } catch { /* it ends either way */ } }
  const ok = await deleteOnServer();
  if (!ok) {
    // Changes queued meanwhile are newer than the held ones and win.
    const newer = new Set(readSavedOutbox(userId, storage).map(keyOf));
    const current = readSavedOutbox(userId, storage);
    writeLocal(userId, { ...readLocal(userId, storage), outbox: [] }, storage);
    queueSavedChanges(userId, [...held.filter(item => !newer.has(keyOf(item))), ...current], storage);
    return false;
  }
  const before = getAccountSyncChoice(userId);
  if (before) setChoice(userId, { ...before, savedCount: 0, journalCount: 0 });
  return true;
}

// ---------- the Tuần này card: "Để sau" hides it 30 days on this device, then it shows once more ----------
export function accountCardSnoozed(userId: string, storage: StorageLike | null, now: number = Date.now()): boolean {
  const local = readLocal(userId, storage);
  if (local.snoozes >= 2) return true;
  return local.snoozedUntil !== null && now < local.snoozedUntil;
}
export function snoozeAccountCard(userId: string, storage: StorageLike | null, now: number = Date.now()) {
  const local = readLocal(userId, storage);
  writeLocal(userId, { ...local, snoozedUntil: now + ACCOUNT_SYNC_SNOOZE_MS, snoozes: local.snoozes + 1 }, storage);
  emit();
}

/** Account deletion on this device: forget the outbox and the card state of that account. */
export function forgetAccountSync(userId: string, storage: StorageLike | null) {
  try { storage?.removeItem(storageKey(userId)); } catch { /* nothing else to do */ }
  if (choice?.userId === userId) choice = null;
  if (progress?.userId === userId) progress = null;
  emit();
}

/** Sign-out or another account: forget what this run read. */
export function clearAccountSyncRun() {
  // A read still in flight is dropped too: its late answer must not set the choice after sign-out.
  choiceLoading = null;
  if (!choice && !progress) return;
  choice = null;
  progress = null;
  emit();
}

/** Test helper: a fresh app run. */
export function resetAccountSyncForRun() {
  choice = null;
  choiceLoading = null;
  progress = null;
  flushing.clear();
  version = 0;
}
