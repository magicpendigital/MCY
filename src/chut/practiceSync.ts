import type { PracticeEntry, PracticeSession } from "./practiceLog";

// X3 (plan 2026-11-30-x3-account-practice-sync, Owner approved 30/11 Q1–Q6): practice sessions and the learner's own
// answer after a session follow the account, only when signed in with the wellbeing-data consent ("Lưu phản hồi để dùng
// về sau"). Guests and learners without that consent send nothing. Each session keeps the random id made on this device,
// so a resend never creates a second row; an answer given later is sent again under the same id. Unsent rows wait in a
// per-account outbox on this device and go when the network is back. No free-text notes, no body areas from check-ins.
// The account copy read back is kept in memory for this app run only. The transport (Edge `learner-practice`) is
// injected, so this file only imports types and the Node unit test loads it directly.

/** Kill switch: false returns the app to the device-only log of X0. */
export const PRACTICE_SYNC_ENABLED = true;
export const PRACTICE_OUTBOX_PREFIX = "mcy.practice.outbox.v1:";
export const PRACTICE_OFFER_KEY = "mcy.practice.offered.v1";
export const PRACTICE_OUTBOX_MAX = 200;
const BATCH = 20;

export type OutcomeCode = "better" | "unchanged" | "worse" | "uncertain" | "skipped";
/** The wire contract of the Edge function and the RPC: exactly these nine keys. */
export type AccountPracticeEntry = {
  id: string; day: string; kind: "chut" | "lesson"; regionId: string | null;
  watched: number; total: number; seconds: number; outcome: OutcomeCode | null; recordedAt: string;
};
/** saved: in the account · pending: waiting on this device for the network · local: stays on this device only. */
export type SyncStatus = "saved" | "pending" | "local";
/** status 0 means no answer (offline, timeout, client unavailable). */
export type SendResult = { ok: true; data: unknown } | { ok: false; status: number };
export type PracticeTransport = (userId: string, body: Record<string, unknown>) => Promise<SendResult>;
type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,6})?)?(Z|[+-]\d{2}:?\d{2})$/;
const REGIONS = ["neck-shoulders", "back", "hips-legs", "whole-body"];
const OUTCOMES: OutcomeCode[] = ["better", "unchanged", "worse", "uncertain", "skipped"];
const KEYS = ["day", "id", "kind", "outcome", "recordedAt", "regionId", "seconds", "total", "watched"];

/** The app's answer labels to the stored codes. Anything else (no answer) is null, never "better". */
export function outcomeCode(choice: string | null | undefined): OutcomeCode | null {
  switch (choice) {
    case "Dễ chịu hơn": return "better";
    case "Như cũ": return "unchanged";
    case "Khó chịu hơn": return "worse";
    case "Chưa rõ": return "uncertain";
    case "skip": return "skipped";
    default: return null;
  }
}

const isInt = (value: unknown, max: number): value is number => typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= max;

/** Same shape rules as the Edge function, so a row that can never be accepted is not queued. */
export function validAccountEntry(value: unknown): value is AccountPracticeEntry {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const entry = value as Record<string, unknown>;
  const keys = Object.keys(entry).sort();
  if (keys.length !== KEYS.length || keys.some((key, index) => key !== KEYS[index])) return false;
  if (typeof entry.id !== "string" || !UUID.test(entry.id) || typeof entry.day !== "string" || !DAY.test(entry.day)) return false;
  if (typeof entry.recordedAt !== "string" || !ISO.test(entry.recordedAt)) return false;
  if (entry.outcome !== null && !OUTCOMES.includes(entry.outcome as OutcomeCode)) return false;
  if (!isInt(entry.watched, 100) || !isInt(entry.total, 100) || !isInt(entry.seconds, 86400) || entry.watched > entry.total) return false;
  if (entry.kind === "chut") return entry.watched >= 1 && (entry.regionId === null || REGIONS.includes(entry.regionId as string));
  return entry.kind === "lesson" && entry.regionId === null && entry.watched === 0 && entry.total === 0 && entry.seconds === 0;
}

/** A Chút session from the device log; an area outside the four Chút areas is sent as none. */
export function chutAccountEntry(entry: PracticeEntry, outcome: OutcomeCode | null, recordedAt: string): AccountPracticeEntry | null {
  if (!entry.id) return null;
  const row: AccountPracticeEntry = {
    id: entry.id, day: entry.day, kind: "chut", regionId: entry.regionId && REGIONS.includes(entry.regionId) ? entry.regionId : null,
    watched: entry.watched, total: entry.total, seconds: entry.seconds, outcome, recordedAt,
  };
  return validAccountEntry(row) ? row : null;
}

/** A course lesson marked as practised: date and answer only (no lesson, area or time). */
export function lessonAccountEntry(id: string, day: string, outcome: OutcomeCode | null, recordedAt: string): AccountPracticeEntry | null {
  const row: AccountPracticeEntry = { id, day, kind: "lesson", regionId: null, watched: 0, total: 0, seconds: 0, outcome, recordedAt };
  return validAccountEntry(row) ? row : null;
}

// ---------- in-memory state for this run ----------
const statuses = new Map<string, SyncStatus>();
let account: { userId: string; entries: AccountPracticeEntry[] } | null = null;
let accountLoading: string | null = null;
/** After a failed read, screens that mount meanwhile do not ask again for this long (the outbox still sends). */
const LIST_RETRY_MS = 30_000;
let listFailed: { userId: string; at: number } | null = null;
const flushing = new Set<string>();
const flushAgain = new Set<string>();
/** The flush running now per account, so a delete can wait for a save already on its way. */
const flushRuns = new Map<string, Promise<unknown>>();
/** Accounts whose "Xóa nhịp tập" is running: nothing is sent meanwhile. */
const deleting = new Set<string>();
const listeners = new Set<() => void>();
let version = 0;
const emit = () => { version += 1; listeners.forEach(listener => listener()); };

export function subscribePracticeSync(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
/** Changes whenever a status or the account copy changes (for useSyncExternalStore). */
export function practiceSyncVersion(): number { return version; }

/** What the sync screen says about one session. */
export function practiceSyncStatus(id: string | undefined, eligible: boolean): SyncStatus {
  if (!id || !eligible) return "local";
  return statuses.get(id) ?? "pending";
}

/** The account copy for this user, or null when it has not been read in this run. */
export function accountPracticeEntries(userId: string | null): AccountPracticeEntry[] | null {
  return account && userId && account.userId === userId ? account.entries : null;
}

/** Sign-out, consent withdrawn or another account: forget the account copy and the statuses of this run. */
export function clearAccountPractice() {
  if (!account && !statuses.size) return;
  account = null;
  accountLoading = null;
  listFailed = null;
  statuses.clear();
  emit();
}

function rememberInAccount(userId: string, rows: readonly AccountPracticeEntry[]) {
  if (!account || account.userId !== userId) return;
  const byId = new Map(account.entries.map(row => [row.id, row]));
  for (const row of rows) {
    const known = byId.get(row.id);
    byId.set(row.id, known && row.outcome === null ? known : row);
  }
  account = { userId, entries: [...byId.values()] };
}

// ---------- ids this device ever queued for any account ----------
// Q3 on a shared phone: a session one account already sent is never offered to the next account that signs in here.
export const PRACTICE_SENT_KEY = "mcy.practice.sent.v1";
const SENT_MAX = 1000;

export function readSentIds(storage: StorageLike | null): string[] {
  try {
    const data = JSON.parse(storage?.getItem(PRACTICE_SENT_KEY) ?? "[]") as unknown;
    return Array.isArray(data) ? data.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return [];
  }
}

function rememberSent(ids: readonly string[], storage: StorageLike | null) {
  if (!storage || !ids.length) return;
  try {
    const known = readSentIds(storage).filter(id => ids.indexOf(id) === -1);
    storage.setItem(PRACTICE_SENT_KEY, JSON.stringify([...known, ...ids].slice(-SENT_MAX)));
  } catch { /* private mode: the offer may list it again at worst */ }
}

// ---------- outbox (per account, on this device) ----------
const outboxKey = (userId: string) => `${PRACTICE_OUTBOX_PREFIX}${userId}`;

export function readOutbox(userId: string, storage: StorageLike | null): AccountPracticeEntry[] {
  try {
    const raw = storage?.getItem(outboxKey(userId));
    const data = raw ? JSON.parse(raw) as unknown : null;
    return Array.isArray(data) ? data.filter(validAccountEntry) : [];
  } catch {
    return [];
  }
}

function writeOutbox(userId: string, rows: readonly AccountPracticeEntry[], storage: StorageLike | null) {
  try {
    if (!storage) return;
    if (rows.length) storage.setItem(outboxKey(userId), JSON.stringify(rows));
    else storage.removeItem(outboxKey(userId));
  } catch { /* blocked storage: the row is still sent in this run when the network allows */ }
}

/** Consent withdrawn: nothing waiting for this account is sent later. */
export function clearPracticeOutbox(userId: string, storage: StorageLike | null) {
  const queued = readOutbox(userId, storage);
  if (!queued.length) return;
  writeOutbox(userId, [], storage);
  queued.forEach(row => statuses.set(row.id, "local"));
  emit();
}

/** Adds rows to the outbox. A row with a known id replaces the queued one, keeping an answer already given. */
export function queuePractice(userId: string, rows: readonly AccountPracticeEntry[], storage: StorageLike | null): AccountPracticeEntry[] {
  const queue = readOutbox(userId, storage);
  for (const row of rows) {
    if (!validAccountEntry(row)) continue;
    const index = queue.findIndex(item => item.id === row.id);
    if (index >= 0) queue[index] = row.outcome === null && queue[index].outcome !== null ? { ...row, outcome: queue[index].outcome } : row;
    else queue.push(row);
    statuses.set(row.id, "pending");
  }
  const kept = queue.slice(Math.max(0, queue.length - PRACTICE_OUTBOX_MAX));
  writeOutbox(userId, kept, storage);
  rememberSent(rows.map(row => row.id), storage);
  emit();
  return kept;
}

const same = (a: AccountPracticeEntry, b: AccountPracticeEntry) => a.id === b.id && a.outcome === b.outcome;

/** Sends the outbox in batches of 20. Stops at the first failure that a later try could fix (offline, busy, limit). A
 * consent refusal (403) empties the outbox: the rows stay on this device only. A refused shape (400) drops that batch. */
export function flushPracticeOutbox(userId: string, send: PracticeTransport, storage: StorageLike | null): Promise<"done" | "waiting" | "consent" | "busy"> {
  if (deleting.has(userId)) return Promise.resolve("busy");
  if (flushing.has(userId)) { flushAgain.add(userId); return Promise.resolve("busy"); }
  const run = runFlush(userId, send, storage);
  flushRuns.set(userId, run);
  void run.then(() => { if (flushRuns.get(userId) === run) flushRuns.delete(userId); });
  return run;
}

async function runFlush(userId: string, send: PracticeTransport, storage: StorageLike | null): Promise<"done" | "waiting" | "consent"> {
  flushing.add(userId);
  try {
    for (;;) {
      flushAgain.delete(userId);
      const queue = readOutbox(userId, storage);
      if (!queue.length) return "done";
      const batch = queue.slice(0, BATCH);
      let result: SendResult;
      try { result = await send(userId, { action: "save", entries: batch }); } catch { result = { ok: false, status: 0 }; }
      const rest = () => readOutbox(userId, storage).filter(item => !batch.some(sent => same(sent, item)));
      if (result.ok) {
        writeOutbox(userId, rest(), storage);
        batch.forEach(row => { if (!rest().some(item => item.id === row.id)) statuses.set(row.id, "saved"); });
        rememberInAccount(userId, batch);
        emit();
        continue;
      }
      // 403: no wellbeing consent. 409: "Lưu vào tài khoản" is off (R3). Either way the rows stay on this device only.
      if (result.status === 403 || result.status === 409) {
        const dropped = readOutbox(userId, storage);
        writeOutbox(userId, [], storage);
        dropped.forEach(row => statuses.set(row.id, "local"));
        emit();
        return "consent";
      }
      if (result.status === 400) {
        writeOutbox(userId, rest(), storage);
        batch.forEach(row => statuses.set(row.id, "local"));
        emit();
        continue;
      }
      emit();
      return "waiting";
    }
  } finally {
    flushing.delete(userId);
    if (flushAgain.has(userId)) { flushAgain.delete(userId); void flushPracticeOutbox(userId, send, storage); }
  }
}

/** Reads the account copy once per account per run (8 weeks by default). A failure is not cached, so a later visit or the
 * network coming back retries. */
export async function loadAccountPractice(userId: string, send: PracticeTransport, since: string | null = null, now: number = Date.now()): Promise<boolean> {
  if (accountPracticeEntries(userId) || accountLoading === userId) return false;
  if (listFailed && listFailed.userId === userId && now - listFailed.at < LIST_RETRY_MS) return false;
  accountLoading = userId;
  try {
    const result = await send(userId, since ? { action: "list", since } : { action: "list" });
    if (accountLoading !== userId) return false;
    const rows = result.ok && result.data && typeof result.data === "object" && Array.isArray((result.data as { entries?: unknown }).entries)
      ? ((result.data as { entries: unknown[] }).entries).filter(validAccountEntry) : null;
    if (!rows) { listFailed = { userId, at: now }; return false; }
    listFailed = null;
    account = { userId, entries: rows };
    rows.forEach(row => { if (!statuses.has(row.id)) statuses.set(row.id, "saved"); });
    emit();
    return true;
  } catch {
    listFailed = { userId, at: now };
    return false;
  } finally {
    if (accountLoading === userId) accountLoading = null;
  }
}

/** Deletes every journal row of this account, then the outbox on this device. R3 "Xóa dữ liệu đã lưu" passes
 * `data_delete`, which also deletes the saved lessons in the account. */
export async function deleteAccountPractice(userId: string, send: PracticeTransport, storage: StorageLike | null, action: "delete_all" | "data_delete" = "delete_all"): Promise<boolean> {
  // Hold the outbox back and let a save already on its way finish first, so it cannot bring rows back after the delete.
  deleting.add(userId);
  const held = readOutbox(userId, storage);
  writeOutbox(userId, [], storage);
  let result: SendResult;
  try {
    await flushRuns.get(userId);
    try { result = await send(userId, { action }); } catch { result = { ok: false, status: 0 }; }
  } finally {
    deleting.delete(userId);
  }
  if (!result.ok) {
    // Not deleted: what was waiting still goes to the account later.
    const added = readOutbox(userId, storage);
    writeOutbox(userId, [...held.filter(row => !added.some(item => item.id === row.id)), ...added], storage);
    return false;
  }
  account = { userId, entries: [] };
  statuses.clear();
  emit();
  return true;
}

/** Sessions from the account that this device does not already count: not in the device log and not a course record
 * of this run (matched by id). */
export function accountSessions(rows: readonly AccountPracticeEntry[] | null, deviceEntries: readonly PracticeEntry[], localIds: Iterable<string> = []): PracticeSession[] {
  if (!rows?.length) return [];
  const known = new Set<string>(localIds);
  deviceEntries.forEach(entry => { if (entry.id) known.add(entry.id); });
  // Oldest first, like the device log, so "Lần trước" is the latest session of a day.
  const ordered = rows.filter(row => !known.has(row.id)).sort((a, b) => a.recordedAt < b.recordedAt ? -1 : a.recordedAt > b.recordedAt ? 1 : 0);
  return ordered.map(row => ({ day: row.day, regionId: row.kind === "chut" ? row.regionId : null, seconds: row.seconds }));
}

/** Device sessions that are not yet in the account (nor waiting to go): what Q3 offers to move once. */
export function unsentDeviceEntries(deviceEntries: readonly PracticeEntry[], rows: readonly AccountPracticeEntry[] | null, queued: readonly AccountPracticeEntry[], sentIds: readonly string[] = []): PracticeEntry[] {
  if (!rows) return [];
  const known = new Set<string>([...rows.map(row => row.id), ...queued.map(row => row.id), ...sentIds]);
  return deviceEntries.filter(entry => !entry.id || !known.has(entry.id));
}

// ---------- Q3: asked once per account on this device ----------
export function practiceOfferAsked(userId: string, storage: StorageLike | null): boolean {
  try {
    const data = JSON.parse(storage?.getItem(PRACTICE_OFFER_KEY) ?? "[]") as unknown;
    return Array.isArray(data) && data.includes(userId);
  } catch {
    return false;
  }
}

export function markPracticeOfferAsked(userId: string, storage: StorageLike | null) {
  try {
    if (!storage) return;
    const data = JSON.parse(storage.getItem(PRACTICE_OFFER_KEY) ?? "[]") as unknown;
    const list = Array.isArray(data) ? data.filter((item): item is string => typeof item === "string" && item !== userId) : [];
    storage.setItem(PRACTICE_OFFER_KEY, JSON.stringify([...list, userId].slice(-20)));
  } catch { /* asked again next run at worst */ }
}

/** Test helper: a fresh app run. */
export function resetPracticeSyncForRun() {
  account = null;
  accountLoading = null;
  statuses.clear();
  flushing.clear();
  flushAgain.clear();
  flushRuns.clear();
  deleting.clear();
  version = 0;
}
