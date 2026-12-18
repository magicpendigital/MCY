// P1-1 anonymous consented measurement (plan plans/active/2026-12-18-anonymous-measurement-p1-1.md): the one contract shared by the
// public Edge function `mcy-measure` and the future learner client. No imports, so Deno, Vite and the Node tests all load it; nothing
// here may use an API that iOS 15.0 Safari lacks (INC-001: no lookbehind, no .at(), no structuredClone), because the client bundle
// will include it.
// The event list is CLOSED: a name or a key that is not listed here is refused with the whole request, never stored. No user id, no
// email, no IP, no lesson id, no body region, no check-in content, no free text. The database repeats every rule below (CHECKs and
// the ingest RPC in the migration); tests/measure-handler.test.mjs and tests/measure-rehearsal.cjs keep both in step.

export const MEASURE_VERSION = 1;

export const MEASURE_EVENT_NAMES = [
  "app_open", "lesson_start", "lesson_complete", "programme_day_done", "checkin_open", "checkin_save", "share_tap",
] as const;
export type MeasureEventName = typeof MEASURE_EVENT_NAMES[number];

export const MEASURE_PLATFORMS = ["web", "android", "ios"] as const;
/** Where a lesson was started from: Hôm nay, Khám phá, a Chút suggestion, a course, the 7-day programme, an invite link. */
export const MEASURE_LESSON_SOURCES = ["today", "explore", "chut", "course", "programme", "invite_link"] as const;
/** What was shared: the share card (S1) or "Rủ bạn tập cùng" (S4). */
export const MEASURE_SHARE_KINDS = ["card", "invite"] as const;
export const MEASURE_PROGRAMME_DAYS = [1, 2, 3, 4, 5, 6, 7] as const;

/** The only extra key each event may carry besides id and name, and it is required (null = the event carries none). */
export const MEASURE_EVENT_ATTRIBUTE: Readonly<Record<MeasureEventName, "source" | "day" | "kind" | null>> = {
  app_open: null,
  lesson_start: "source",
  lesson_complete: "source",
  programme_day_done: "day",
  checkin_open: null,
  checkin_save: null,
  share_tap: "kind",
};

/** The same numbers the database enforces (migration 20261218090000_anonymous_measurement.sql); the database stays the authority. */
export const MEASURE_LIMITS = {
  maxEventsPerRequest: 20,
  /** Bytes of a request body the Edge reads (20 events of about 120 bytes plus the header fields fit with room to spare). */
  maxRequestBytes: 4096,
  /** Per random install and day. Cheap to get around (every new UUID is a new install), so this only makes flooding dearer. */
  perInstallPerDay: 40,
  /** Global circuit breakers, sized for Closed testing and an early Production; changed only by a new reviewed migration. */
  eventsPerDayTotal: 10000,
  newInstallsPerDay: 500,
  retentionDays: 90,
  /** The client replaces its random id this often; the server also deletes an install that was silent this long. */
  installRotationDays: 90,
  /** The local queue the client keeps while offline or refused (oldest dropped first). */
  clientQueueMax: 100,
} as const;

export const MEASURE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const MEASURE_APP_VERSION = /^[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,4}$/;
export const MEASURE_CONSENT_VERSION = /^[a-z0-9][a-z0-9.-]{2,60}$/;

export type MeasureEvent = { id: string; name: MeasureEventName; source?: string; day?: number; kind?: string };
export type MeasureEventsRequest = {
  v: 1;
  action: "events";
  install_id: string;
  consent_version: string;
  platform: typeof MEASURE_PLATFORMS[number];
  app_version: string;
  events: MeasureEvent[];
};
export type MeasureForgetRequest = { v: 1; action: "forget"; install_id: string };
export type MeasureRequest = MeasureEventsRequest | MeasureForgetRequest;

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function hasOnlyKeys(record: Record<string, unknown>, keys: readonly string[]): boolean {
  const own = Object.keys(record);
  if (own.length !== keys.length) return false;
  for (const key of keys) if (!Object.prototype.hasOwnProperty.call(record, key)) return false;
  return true;
}

function isMember(list: readonly string[], value: unknown): value is string {
  return typeof value === "string" && list.indexOf(value) !== -1;
}

export function isMeasureEvent(value: unknown): value is MeasureEvent {
  if (!isRecord(value)) return false;
  const name = value.name;
  if (!isMember(MEASURE_EVENT_NAMES, name)) return false;
  const attribute = MEASURE_EVENT_ATTRIBUTE[name as MeasureEventName];
  if (!hasOnlyKeys(value, attribute ? ["id", "name", attribute] : ["id", "name"])) return false;
  if (typeof value.id !== "string" || !MEASURE_UUID.test(value.id)) return false;
  if (attribute === "source") return isMember(MEASURE_LESSON_SOURCES, value.source);
  if (attribute === "kind") return isMember(MEASURE_SHARE_KINDS, value.kind);
  if (attribute === "day") return typeof value.day === "number" && Number.isInteger(value.day) && value.day >= 1 && value.day <= 7;
  return true;
}

/** Strict request shape. Anything else (unknown key, wrong type, value outside a list, too many events) is not a request. */
export function parseMeasureRequest(payload: unknown): MeasureRequest | null {
  if (!isRecord(payload) || payload.v !== MEASURE_VERSION) return null;
  if (typeof payload.install_id !== "string" || !MEASURE_UUID.test(payload.install_id)) return null;
  if (payload.action === "forget") {
    return hasOnlyKeys(payload, ["v", "action", "install_id"]) ? (payload as unknown as MeasureForgetRequest) : null;
  }
  if (payload.action !== "events") return null;
  if (!hasOnlyKeys(payload, ["v", "action", "install_id", "consent_version", "platform", "app_version", "events"])) return null;
  if (typeof payload.consent_version !== "string" || !MEASURE_CONSENT_VERSION.test(payload.consent_version)) return null;
  if (!isMember(MEASURE_PLATFORMS, payload.platform)) return null;
  if (typeof payload.app_version !== "string" || !MEASURE_APP_VERSION.test(payload.app_version)) return null;
  const events = payload.events;
  if (!Array.isArray(events) || events.length < 1 || events.length > MEASURE_LIMITS.maxEventsPerRequest) return null;
  const seen: Record<string, true> = {};
  for (const event of events) {
    if (!isMeasureEvent(event)) return null;
    if (seen[event.id]) return null;
    seen[event.id] = true;
  }
  return payload as unknown as MeasureEventsRequest;
}
