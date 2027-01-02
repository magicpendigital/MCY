// LC0 learner client of the live classes actions on the Edge function `teacher-collaboration` (plans/done/2026-12-11-lc0-ui-learner.md).
// No UI and no network of its own: the caller passes `invoke` (see supabaseLiveInvoke, which uses the signed-in session's JWT).
// Every answer is checked against the contract of supabase/functions/_shared/liveClasses.ts and the RPC mcy_my_entitlements;
// anything else counts as "unavailable", never guessed. The meeting link is only asked for on an explicit tap (every read, refused
// ones included, counts toward the server's daily quota) and is never stored. iOS 15 safe (INC-001 list, see the source scan in the test).

export const LIVE_FUNCTION = "teacher-collaboration";

export type LiveSessionStatus = "scheduled" | "rescheduled" | "held" | "cancelled";
export type LiveSession = {
  id: string;
  cohortId: string;
  seq: number;
  startsAt: string;
  durationMinutes: number;
  status: LiveSessionStatus;
  hasLink: boolean;
};
export type LiveCohort = {
  title: string;
  kind: "pt_1_1" | "group";
  status: "open" | "active" | "finished" | "cancelled";
  timezone: string;
  teacherName: string | null;
  sessions: LiveSession[];
};
export type LiveEntitlementState = "active" | "scheduled" | "expired" | "revoked";
export type LiveEntitlement = {
  id: string;
  subjectKind: "course" | "cohort";
  cohortId: string | null;
  validFrom: string;
  validUntil: string | null;
  state: LiveEntitlementState;
  cohort: LiveCohort | null;
};
export type LiveWindow = { openBeforeMinutes: number; closeAfterMinutes: number };
export type LiveOverview = { enabled: false } | { enabled: true; window: LiveWindow; entitlements: LiveEntitlement[] };

/** "off": the feature is switched off, not deployed or not for this account; the UI shows nothing. */
export type LiveOverviewRead = { status: "ok"; window: LiveWindow; entitlements: LiveEntitlement[] } | { status: "off" } | { status: "unavailable" };

export type MeetingLink = { sessionId: string; startsAt: string; durationMinutes: number; opensAt: string; closesAt: string; meetingUrl: string };
export type JoinResult =
  | { kind: "open"; link: MeetingLink }
  | { kind: "not_open"; opensAt: string | null }
  | { kind: "ended" }
  | { kind: "missing" }
  | { kind: "not_allowed" }
  | { kind: "two_step" }
  | { kind: "off" }
  | { kind: "rate_limited" }
  | { kind: "signed_out" }
  | { kind: "network" };

/** status 0 = no answer (offline, timeout); body is the parsed JSON body or null. */
export type LiveInvoke = (body: { action: string; payload: Record<string, unknown> }) => Promise<{ status: number; body: unknown }>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const plain = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const isUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);
const oneOf = <T extends string>(v: unknown, list: readonly T[]): v is T => typeof v === "string" && (list as readonly string[]).includes(v);
const isInt = (v: unknown, min: number, max: number): v is number => typeof v === "number" && Number.isInteger(v) && v >= min && v <= max;

/** Milliseconds of an ISO time from Postgres, or NaN. Extra fraction digits (microseconds) are cut to 3 for old Safari. */
export function timeMs(value: string): number {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value)) return NaN;
  return Date.parse(value.replace(/(\.\d{3})\d+/, "$1"));
}
const isTime = (v: unknown): v is string => typeof v === "string" && v.length <= 40 && !Number.isNaN(timeMs(v));
const isTimeOrNull = (v: unknown): v is string | null => v === null || isTime(v);

/** A meeting URL the app may hand to the browser: https only, a host, no user name or password. */
export function safeMeetingUrl(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 2048 || !/^https:\/\//i.test(value)) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || !url.hostname || url.username || url.password) return null;
    return url.href;
  } catch {
    return null;
  }
}

function parseSession(value: unknown): LiveSession | null {
  if (!plain(value)) return null;
  if (!isUuid(value.id) || !isUuid(value.cohort_id) || !isInt(value.seq, 1, 1000) || !isTime(value.starts_at)) return null;
  if (!isInt(value.duration_minutes, 1, 24 * 60) || !oneOf(value.status, ["scheduled", "rescheduled", "held", "cancelled"] as const)) return null;
  if (typeof value.has_link !== "boolean") return null;
  return { id: value.id, cohortId: value.cohort_id, seq: value.seq, startsAt: value.starts_at, durationMinutes: value.duration_minutes,
    status: value.status, hasLink: value.has_link };
}

function parseCohort(value: unknown): LiveCohort | null {
  if (!plain(value)) return null;
  if (typeof value.title !== "string" || !value.title.trim() || value.title.length > 200) return null;
  if (!oneOf(value.kind, ["pt_1_1", "group"] as const) || !oneOf(value.status, ["open", "active", "finished", "cancelled"] as const)) return null;
  if (typeof value.timezone !== "string" || value.timezone.length > 64) return null;
  const teacher = value.teacher_name;
  if (teacher !== null && teacher !== undefined && (typeof teacher !== "string" || teacher.length > 200)) return null;
  if (!Array.isArray(value.sessions) || value.sessions.length > 500) return null;
  const sessions: LiveSession[] = [];
  for (const item of value.sessions) {
    const session = parseSession(item);
    if (!session) return null;
    sessions.push(session);
  }
  sessions.sort((a, b) => a.seq - b.seq);
  return { title: value.title.trim(), kind: value.kind, status: value.status, timezone: value.timezone,
    teacherName: typeof teacher === "string" && teacher.trim() ? teacher.trim() : null, sessions };
}

function parseEntitlement(value: unknown): LiveEntitlement | null {
  if (!plain(value)) return null;
  if (!isUuid(value.id) || !oneOf(value.subject_kind, ["course", "cohort"] as const)) return null;
  if (!(value.cohort_id === null || isUuid(value.cohort_id))) return null;
  if (!isTime(value.valid_from) || !isTimeOrNull(value.valid_until)) return null;
  if (!oneOf(value.state, ["active", "scheduled", "expired", "revoked"] as const)) return null;
  let cohort: LiveCohort | null = null;
  if (value.cohort !== null && value.cohort !== undefined) {
    cohort = parseCohort(value.cohort);
    if (!cohort) return null;
    // A cohort's sessions belong to that cohort; the server never mixes them.
    if (value.cohort_id === null || cohort.sessions.some(session => session.cohortId !== value.cohort_id)) return null;
  }
  return { id: value.id, subjectKind: value.subject_kind, cohortId: value.cohort_id, validFrom: value.valid_from,
    validUntil: value.valid_until, state: value.state, cohort };
}

/** The `result` of live_my_entitlements. One malformed row drops the whole answer (null). */
export function parseLiveOverview(value: unknown): LiveOverview | null {
  if (!plain(value) || typeof value.enabled !== "boolean" || !Array.isArray(value.entitlements)) return null;
  if (!value.enabled) return { enabled: false };
  const window = value.link_window;
  if (!plain(window) || !isInt(window.open_before_minutes, 0, 24 * 60) || !isInt(window.close_after_minutes, 0, 24 * 60)) return null;
  if (value.entitlements.length > 100) return null;
  const entitlements: LiveEntitlement[] = [];
  for (const item of value.entitlements) {
    const entitlement = parseEntitlement(item);
    if (!entitlement) return null;
    entitlements.push(entitlement);
  }
  return { enabled: true, window: { openBeforeMinutes: window.open_before_minutes, closeAfterMinutes: window.close_after_minutes }, entitlements };
}

/** The `result` of live_meeting_link (status 200). */
export function parseMeetingLink(value: unknown, sessionId: string): MeetingLink | null {
  if (!plain(value) || value.session_id !== sessionId) return null;
  if (!isTime(value.starts_at) || !isTime(value.opens_at) || !isTime(value.closes_at) || !isInt(value.duration_minutes, 1, 24 * 60)) return null;
  const meetingUrl = safeMeetingUrl(value.meeting_url);
  if (!meetingUrl) return null;
  return { sessionId, startsAt: value.starts_at, durationMinutes: value.duration_minutes, opensAt: value.opens_at, closesAt: value.closes_at, meetingUrl };
}

const errorOf = (body: unknown): string => plain(body) && typeof body.error === "string" ? body.error : "";

export async function readLiveOverview(invoke: LiveInvoke): Promise<LiveOverviewRead> {
  let answer: { status: number; body: unknown };
  try {
    answer = await invoke({ action: "live_my_entitlements", payload: {} });
  } catch {
    return { status: "unavailable" };
  }
  const { status, body } = answer;
  if (status === 200) {
    const overview = plain(body) ? parseLiveOverview(body.result) : null;
    if (!overview) return { status: "unavailable" };
    return overview.enabled ? { status: "ok", window: overview.window, entitlements: overview.entitlements } : { status: "off" };
  }
  // Switched off, not deployed, signed out or an account the server refuses: nothing to show, nothing to retry.
  if (status === 401 || status === 403 || status === 404) return { status: "off" };
  return { status: "unavailable" };
}

export async function requestMeetingLink(invoke: LiveInvoke, sessionId: string): Promise<JoinResult> {
  if (!isUuid(sessionId)) return { kind: "not_allowed" };
  let answer: { status: number; body: unknown };
  try {
    answer = await invoke({ action: "live_meeting_link", payload: { session_id: sessionId } });
  } catch {
    return { kind: "network" };
  }
  const { status, body } = answer;
  const code = errorOf(body);
  if (status === 200) {
    const link = plain(body) ? parseMeetingLink(body.result, sessionId) : null;
    return link ? { kind: "open", link } : { kind: "network" };
  }
  if (status === 409) {
    if (code === "meeting_link_not_open") {
      const opensAt = plain(body) && isTime(body.opens_at) ? body.opens_at : null;
      return { kind: "not_open", opensAt };
    }
    if (code === "meeting_link_closed" || code === "session_closed") return { kind: "ended" };
    if (code === "meeting_link_missing") return { kind: "missing" };
    return { kind: "network" };
  }
  if (status === 429) return { kind: "rate_limited" };
  if (status === 401) return { kind: "signed_out" };
  if (status === 404 || code === "feature_disabled") return { kind: "off" };
  // A staff account (Owner, teacher) asking before its two-step verification: not "no right to this class".
  if (status === 403 && (code === "mfa_required" || code === "mfa_enrollment_required")) return { kind: "two_step" };
  if (status === 403) return { kind: "not_allowed" };
  return { kind: "network" };
}

type FunctionsClient = { functions: { invoke(name: string, options: { body: Record<string, unknown> }): Promise<{ data: unknown; error: unknown }> } };

/** Adapter over supabase.functions.invoke on the account-bound client (the session's JWT goes in the Authorization header). */
export function supabaseLiveInvoke(client: FunctionsClient): LiveInvoke {
  return async body => {
    try {
      const { data, error } = await client.functions.invoke(LIVE_FUNCTION, { body });
      if (!error) return { status: 200, body: data };
      const response = (error as { context?: unknown }).context;
      if (typeof Response !== "undefined" && response instanceof Response) {
        let parsed: unknown = null;
        try { parsed = await response.json(); } catch { parsed = null; }
        return { status: response.status, body: parsed };
      }
      return { status: 0, body: null };
    } catch {
      return { status: 0, body: null };
    }
  };
}
