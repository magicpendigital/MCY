// LC1a in-app notifications, client side (plans/active/2026-12-12-lc1a-ui.md). No UI and no network of its own: the learner calls
// go through `teacher-collaboration` (body {action, payload}, snake_case, answer {result}) with an injected LiveInvoke; the staff calls
// go through `owner-control-plane` (body {action, ...camelCase}, answer = the RPC object) with an injected StaffInvoke.
// Every answer is checked against migration 20261210105531 (mcy_notify_my_list / _unread / _prefs, mcy_owner_notify_settings_*);
// anything else counts as "unavailable", never guessed. Nothing here is stored on the device. iOS 15 safe (INC-001 list).
import { notifyKinds } from "../../supabase/functions/_shared/notificationsContract.ts";
import { timeMs, type LiveInvoke } from "./liveClassesClient.ts";

export type NotifyKind = typeof notifyKinds[number];
export type NotifyScope = "learner" | "staff";
export type NotifyItem = {
  id: string;
  kind: NotifyKind;
  cohortId: string | null;
  cohortTitle: string | null;
  cohortKind: "pt_1_1" | "group" | null;
  payload: Record<string, unknown>;
  createdAt: string;
  read: boolean;
  /** teach.tomorrow / owner.link_missing only. */
  hasLink: boolean | null;
  /** teach.learner_joined only: null unless the learner's sharing consent is current (decided by the server). */
  learnerName: string | null;
  enrolledCount: number | null;
};
export type NotifyFolded = { day: string; count: number; unread: number };
export type NotifyList = { items: NotifyItem[]; hasMore: boolean; unread: number; folded: NotifyFolded[] };
/** "off": switched off, not deployed, signed out or refused; the UI shows nothing. "unavailable": try again later. */
export type NotifyListRead = { status: "ok"; list: NotifyList } | { status: "off" } | { status: "unavailable" };
/** Staff list: `forbidden` = this account is not staff (never shown the "Owner đang tắt" sentence, review L8). */
export type StaffNotifyListRead = NotifyListRead | { status: "forbidden" };
export type NotifyUnreadRead = { status: "ok"; unread: number; foldedUnread: number } | { status: "off" } | { status: "unavailable" };
export type NotifyPrefs = { enabled: boolean; consentVersion: string; consentCurrent: boolean; reminderDay: boolean; accessEnding: boolean;
  ptLeft: boolean; revision: number };
export type NotifyPrefsRead = { status: "ok"; prefs: NotifyPrefs } | { status: "off" } | { status: "unavailable" };
export type NotifyPrefChoice = { reminderDay: boolean; accessEnding: boolean; ptLeft: boolean };
export type NotifyWrite<T> = { status: "ok"; value: T } | { status: "stale" } | { status: "off" } | { status: "unavailable" };
export type NotifySettings = { inAppEnabled: boolean; enabledAt: string | null; consentVersion: string; inAppDailyPerUser: number; revision: number;
  updatedAt: string | null; liveEnabled: boolean };
export type NotifySettingsRead = { status: "ok"; settings: NotifySettings } | { status: "forbidden" } | { status: "off" } | { status: "unavailable" };

/** owner-control-plane through useControlPlane: data = the answer object, code = "" or the refusal's error code ("network" = no answer). */
export type StaffInvoke = (body: Record<string, unknown>) => Promise<{ data: Record<string, unknown> | null; code: string }>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const VERSION = /^[a-z0-9][a-z0-9.-]{2,80}$/;
const plain = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const isUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);
const isInt = (v: unknown, min: number, max: number): v is number => typeof v === "number" && Number.isInteger(v) && v >= min && v <= max;
const isTime = (v: unknown): v is string => typeof v === "string" && v.length <= 40 && !Number.isNaN(timeMs(v));
const kinds: readonly string[] = notifyKinds;

function parseItem(value: unknown): NotifyItem | null {
  if (!plain(value) || !isUuid(value.id) || typeof value.kind !== "string" || !kinds.includes(value.kind)) return null;
  if (!(value.cohort_id === null || value.cohort_id === undefined || isUuid(value.cohort_id))) return null;
  if (!isTime(value.created_at) || typeof value.read !== "boolean") return null;
  const payload = value.payload === undefined || value.payload === null ? {} : value.payload;
  if (!plain(payload)) return null;
  const title = value.cohort_title;
  if (!(title === null || title === undefined || (typeof title === "string" && title.length <= 200))) return null;
  const kind = value.cohort_kind;
  if (!(kind === null || kind === undefined || kind === "pt_1_1" || kind === "group")) return null;
  const hasLink = value.has_link;
  if (!(hasLink === undefined || hasLink === null || typeof hasLink === "boolean")) return null;
  const name = value.learner_name;
  if (!(name === undefined || name === null || (typeof name === "string" && name.length <= 200))) return null;
  const count = value.enrolled_count;
  if (!(count === undefined || count === null || isInt(count, 0, 100000))) return null;
  return {
    id: value.id, kind: value.kind as NotifyKind, cohortId: typeof value.cohort_id === "string" ? value.cohort_id : null,
    cohortTitle: typeof title === "string" && title.trim() ? title.trim() : null, cohortKind: kind === "pt_1_1" || kind === "group" ? kind : null,
    payload, createdAt: value.created_at, read: value.read, hasLink: typeof hasLink === "boolean" ? hasLink : null,
    learnerName: typeof name === "string" && name.trim() ? name.trim() : null, enrolledCount: typeof count === "number" ? count : null,
  };
}

/** The answer of mcy_notify_my_list. null = malformed (one bad row drops the whole answer); {enabled:false} = switched off. */
export function parseNotifyList(value: unknown): ({ enabled: true } & NotifyList) | { enabled: false } | null {
  if (!plain(value) || typeof value.enabled !== "boolean") return null;
  if (!value.enabled) return { enabled: false };
  if (!Array.isArray(value.items) || value.items.length > 51 || typeof value.has_more !== "boolean" || !isInt(value.unread, 0, 1000000)) return null;
  if (!Array.isArray(value.folded) || value.folded.length > 14) return null;
  const items: NotifyItem[] = [];
  for (const raw of value.items) {
    const item = parseItem(raw);
    if (!item) return null;
    items.push(item);
  }
  const folded: NotifyFolded[] = [];
  for (const raw of value.folded) {
    if (!plain(raw) || typeof raw.day !== "string" || !DAY.test(raw.day) || !isInt(raw.count, 0, 1000000) || !isInt(raw.unread, 0, 1000000)) return null;
    if (raw.count > 0) folded.push({ day: raw.day, count: raw.count, unread: raw.unread });
  }
  return { enabled: true, items, hasMore: value.has_more, unread: value.unread, folded };
}

export function parseNotifyUnread(value: unknown): { enabled: boolean; unread: number; foldedUnread: number } | null {
  if (!plain(value) || typeof value.enabled !== "boolean" || !isInt(value.unread, 0, 1000000)) return null;
  const folded = value.folded_unread === undefined ? 0 : value.folded_unread;
  if (!isInt(folded, 0, 1000000)) return null;
  return { enabled: value.enabled, unread: value.enabled ? value.unread : 0, foldedUnread: value.enabled ? folded : 0 };
}

export function parseNotifyPrefs(value: unknown): NotifyPrefs | null {
  if (!plain(value) || typeof value.enabled !== "boolean" || typeof value.consent_current !== "boolean") return null;
  if (typeof value.consent_version !== "string" || !VERSION.test(value.consent_version)) return null;
  if (typeof value.reminder_day !== "boolean" || typeof value.access_ending !== "boolean" || typeof value.pt_left !== "boolean") return null;
  if (!isInt(value.revision, 0, 2147483647)) return null;
  return { enabled: value.enabled, consentVersion: value.consent_version, consentCurrent: value.consent_current, reminderDay: value.reminder_day,
    accessEnding: value.access_ending, ptLeft: value.pt_left, revision: value.revision };
}

export function parseNotifySettings(value: unknown): NotifySettings | null {
  if (!plain(value) || typeof value.in_app_enabled !== "boolean" || typeof value.live_enabled !== "boolean") return null;
  if (typeof value.consent_version !== "string" || !VERSION.test(value.consent_version)) return null;
  if (!isInt(value.in_app_daily_per_user, 1, 1000) || !isInt(value.revision, 0, 2147483647)) return null;
  if (!(value.enabled_at === null || value.enabled_at === undefined || isTime(value.enabled_at))) return null;
  if (!(value.updated_at === null || value.updated_at === undefined || isTime(value.updated_at))) return null;
  return { inAppEnabled: value.in_app_enabled, enabledAt: typeof value.enabled_at === "string" ? value.enabled_at : null,
    consentVersion: value.consent_version, inAppDailyPerUser: value.in_app_daily_per_user, revision: value.revision,
    updatedAt: typeof value.updated_at === "string" ? value.updated_at : null, liveEnabled: value.live_enabled };
}

// ---- learner (teacher-collaboration) ------------------------------------------------------------------------------------------
const errorOf = (body: unknown): string => plain(body) && typeof body.error === "string" ? body.error : "";
async function ask(invoke: LiveInvoke, action: string, payload: Record<string, unknown>): Promise<{ status: number; body: unknown }> {
  try {
    return await invoke({ action, payload });
  } catch {
    return { status: 0, body: null };
  }
}
const resultOf = (body: unknown): unknown => plain(body) ? body.result : undefined;
/** Switched off, not deployed, signed out, refused: nothing to show, nothing to retry. */
const isOff = (status: number) => status === 401 || status === 403 || status === 404;

export async function readMyNotifications(invoke: LiveInvoke, before?: { at: string; id: string }): Promise<NotifyListRead> {
  const payload: Record<string, unknown> = { scope: "learner", limit: 30 };
  if (before) { payload.before_at = before.at; payload.before_id = before.id; }
  const { status, body } = await ask(invoke, "notify_list", payload);
  if (status === 200) {
    const list = parseNotifyList(resultOf(body));
    if (!list) return { status: "unavailable" };
    return list.enabled ? { status: "ok", list: { items: list.items, hasMore: list.hasMore, unread: list.unread, folded: list.folded } } : { status: "off" };
  }
  return isOff(status) ? { status: "off" } : { status: "unavailable" };
}

export async function readMyUnread(invoke: LiveInvoke): Promise<NotifyUnreadRead> {
  const { status, body } = await ask(invoke, "notify_unread", { scope: "learner" });
  if (status === 200) {
    const unread = parseNotifyUnread(resultOf(body));
    if (!unread) return { status: "unavailable" };
    return unread.enabled ? { status: "ok", unread: unread.unread, foldedUnread: unread.foldedUnread } : { status: "off" };
  }
  return isOff(status) ? { status: "off" } : { status: "unavailable" };
}

/**
 * What opening a list may mark read (review L4, round 2 A): exactly the unread items on screen, by id, never items the person has not
 * seen. Folded rows carry no ids, so they can only go with `all`, and `all` is sent only from the FIRST answer of a list (the server
 * created new items just before that answer) and only when that answer already holds every unread item (`firstPageUnread` = the
 * answer's own unread total). An older page sends ids only (pass null): reading it, or the bell's count, may create items that are
 * not on screen. Folded rows left unread then wait for the next opening, whose first page has no unread item left.
 * Residual risk (plan): a read from another tab or device between the first answer and the mark; `all` also covers folded rows
 * older than the 14 days the list shows (the count includes them too, so the badge would otherwise never clear).
 */
export function markReadPlan(items: NotifyItem[], folded: NotifyFolded[], firstPageUnread: number | null, already?: { has(id: string): boolean }): { ids: string[]; all: boolean } {
  const ids: string[] = [];
  let shownUnread = 0;
  for (const item of items) {
    if (item.read) continue;
    shownUnread += 1;
    if (ids.indexOf(item.id) < 0 && !(already && already.has(item.id))) ids.push(item.id);
  }
  return { ids, all: firstPageUnread !== null && shownUnread >= firstPageUnread && folded.some(row => row.unread > 0) };
}
const chunks = (ids: string[]) => {
  const out: string[][] = [];
  for (let i = 0; i < ids.length; i += 100) out.push(ids.slice(i, i + 100));
  return out;
};

/** Marks the learner items of `plan` read (ids in chunks of at most 100, or `all` when the plan allows it). Sends nothing for an empty plan. */
export async function markMineRead(invoke: LiveInvoke, plan: { ids: string[]; all: boolean }): Promise<boolean> {
  const bodies: Record<string, unknown>[] = plan.all ? [{ scope: "learner", all: true }] : chunks(plan.ids).map(ids => ({ scope: "learner", ids }));
  let ok = bodies.length > 0;
  for (const payload of bodies) {
    const { status, body } = await ask(invoke, "notify_mark_read", payload);
    const result = resultOf(body);
    if (!(status === 200 && plain(result) && result.ok === true)) ok = false;
  }
  return ok;
}

export async function readMyPrefs(invoke: LiveInvoke): Promise<NotifyPrefsRead> {
  const { status, body } = await ask(invoke, "notify_prefs_get", {});
  if (status === 200) {
    const prefs = parseNotifyPrefs(resultOf(body));
    return prefs ? { status: "ok", prefs } : { status: "unavailable" };
  }
  return isOff(status) ? { status: "off" } : { status: "unavailable" };
}

/**
 * Saves the three reminder switches. The caller must only call this while the reminders' consent is current on the device AND the
 * server said consent_current; `consentCurrent` is checked here again so a stale or revoked consent never writes.
 */
export async function saveMyPrefs(invoke: LiveInvoke, choice: NotifyPrefChoice, expectedRevision: number, consentCurrent: boolean)
  : Promise<NotifyWrite<NotifyPrefs>> {
  if (!consentCurrent || !isInt(expectedRevision, 0, 2147483647)) return { status: "off" };
  const { status, body } = await ask(invoke, "notify_prefs_set", { reminder_day: choice.reminderDay, access_ending: choice.accessEnding,
    pt_left: choice.ptLeft, expected_revision: expectedRevision });
  if (status === 200) {
    const result = resultOf(body);
    if (!plain(result) || result.ok !== true || typeof result.reminder_day !== "boolean" || typeof result.access_ending !== "boolean"
      || typeof result.pt_left !== "boolean" || !isInt(result.revision, 0, 2147483647)) return { status: "unavailable" };
    return { status: "ok", value: { enabled: true, consentVersion: "", consentCurrent: true, reminderDay: result.reminder_day,
      accessEnding: result.access_ending, ptLeft: result.pt_left, revision: result.revision } };
  }
  if (status === 409) return { status: "stale" };
  if (isOff(status) || errorOf(body) === "feature_disabled") return { status: "off" };
  return { status: "unavailable" };
}

// ---- staff (owner-control-plane) -----------------------------------------------------------------------------------------------
const staffRefused = (code: string) => ["staff_required", "actor_required", "account_blocked", "notify_access_denied", "owner_required"].includes(code);
const staffOff = (code: string) => code === "feature_disabled" || code === "live_classes_unavailable" || staffRefused(code);

export async function readStaffNotifications(invoke: StaffInvoke, before?: { at: string; id: string }): Promise<StaffNotifyListRead> {
  const body: Record<string, unknown> = { action: "notify_list", limit: 30 };
  if (before) { body.beforeAt = before.at; body.beforeId = before.id; }
  let answer: { data: Record<string, unknown> | null; code: string };
  try { answer = await invoke(body); } catch { return { status: "unavailable" }; }
  if (answer.code === "stale") return { status: "unavailable" };
  if (answer.code) return staffRefused(answer.code) ? { status: "forbidden" } : staffOff(answer.code) ? { status: "off" } : { status: "unavailable" };
  const list = parseNotifyList(answer.data);
  if (!list) return { status: "unavailable" };
  return list.enabled ? { status: "ok", list: { items: list.items, hasMore: list.hasMore, unread: list.unread, folded: list.folded } } : { status: "off" };
}

export async function readStaffUnread(invoke: StaffInvoke): Promise<NotifyUnreadRead> {
  let answer: { data: Record<string, unknown> | null; code: string };
  try { answer = await invoke({ action: "notify_unread" }); } catch { return { status: "unavailable" }; }
  if (answer.code) return staffOff(answer.code) ? { status: "off" } : { status: "unavailable" };
  const unread = parseNotifyUnread(answer.data);
  if (!unread) return { status: "unavailable" };
  return unread.enabled ? { status: "ok", unread: unread.unread, foldedUnread: unread.foldedUnread } : { status: "off" };
}

/** Staff twin of `markMineRead` (same plan rule). */
export async function markStaffRead(invoke: StaffInvoke, plan: { ids: string[]; all: boolean }): Promise<boolean> {
  const bodies: Record<string, unknown>[] = plan.all ? [{ action: "notify_mark_read", all: true }] : chunks(plan.ids).map(ids => ({ action: "notify_mark_read", ids }));
  let ok = bodies.length > 0;
  for (const body of bodies) {
    try {
      const answer = await invoke(body);
      if (answer.code || !answer.data || answer.data.ok !== true) ok = false;
    } catch {
      ok = false;
    }
  }
  return ok;
}

export async function readNotifySettings(invoke: StaffInvoke): Promise<NotifySettingsRead> {
  let answer: { data: Record<string, unknown> | null; code: string };
  try { answer = await invoke({ action: "notify_settings_read" }); } catch { return { status: "unavailable" }; }
  if (answer.code === "owner_required") return { status: "forbidden" };
  if (answer.code === "live_classes_unavailable") return { status: "off" };
  if (answer.code) return { status: "unavailable" };
  const settings = parseNotifySettings(answer.data);
  return settings ? { status: "ok", settings } : { status: "unavailable" };
}

/** Owner only. The daily limit is 1..50 (the RPC's range); expectedRevision guards a concurrent change (PT409 -> "stale"). */
export async function saveNotifySettings(invoke: StaffInvoke, next: { inAppEnabled: boolean; inAppDailyPerUser: number; consentVersion: string },
  expectedRevision: number): Promise<NotifyWrite<NotifySettings> | { status: "invalid" } | { status: "forbidden" }> {
  if (!isInt(next.inAppDailyPerUser, 1, 50) || !VERSION.test(next.consentVersion) || !isInt(expectedRevision, 0, 2147483647)) return { status: "invalid" };
  let answer: { data: Record<string, unknown> | null; code: string };
  try {
    answer = await invoke({ action: "notify_settings_set", inAppEnabled: next.inAppEnabled, consentVersion: next.consentVersion,
      inAppDailyPerUser: next.inAppDailyPerUser, expectedRevision });
  } catch {
    return { status: "unavailable" };
  }
  if (answer.code === "stale_revision" || answer.code === "notify_conflict") return { status: "stale" };
  if (answer.code === "owner_required") return { status: "forbidden" };
  if (answer.code === "invalid_request") return { status: "invalid" };
  if (answer.code === "live_classes_unavailable") return { status: "off" };
  if (answer.code) return { status: "unavailable" };
  const settings = parseNotifySettings(answer.data);
  return settings ? { status: "ok", value: settings } : { status: "unavailable" };
}
