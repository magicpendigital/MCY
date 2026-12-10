// LC1a in-app notifications: the Edge contract for LOCAL DRAFT migration 20261210105531_lc1a_notifications.sql (NOT applied).
// Plan: plans/active/2026-12-11-lc1a-notifications-backend.md. No imports, so tests and a later client can share these lists.
// - The actor always comes from the verified JWT; every RPC re-checks the person, the role, the switches and the revision in SQL.
// - Inputs are checked for shape and type before any RPC; unknown keys are refused. Only named error codes leave the Edge.
// - The database stores event codes and parameters, never prose: the texts a person reads belong to the UI slice (Owner copy).

/** Same list as the kind check of private.mcy_notifications (tests/notifications-handler.test.mjs keeps them equal). */
export const notifyKinds = ["class.session_moved", "class.session_cancelled", "class.cohort_changed", "class.enrolled", "class.reminder_day",
  "class.access_ending", "class.pt_left", "teach.tomorrow", "teach.learner_joined", "teach.changed_by_owner", "owner.link_missing"] as const;
export const notifyScopes = ["learner", "staff"] as const;
/** teacher-collaboration: body {action, payload} with snake_case fields; any signed-in person, own feed only. */
export const notifyLearnerActions = ["notify_list", "notify_unread", "notify_mark_read", "notify_prefs_get", "notify_prefs_set"] as const;
/** owner-control-plane: payload {action, ...camelCase}; staff feed for the Owner and teachers, settings for the Owner only. */
export const notifyStaffActions = ["notify_list", "notify_unread", "notify_mark_read", "notify_settings_read", "notify_settings_set"] as const;

export type NotifyCall = { rpc: string; args: Record<string, unknown> };
export type NotifyRpcError = { code?: string; message?: string } | null;
export type NotifyResult = { status: number; body: Record<string, unknown> };

export const notifyInvalid: NotifyResult = { status: 400, body: { error: "invalid_request" } };
const forbidden = new Set(["owner_required", "staff_required", "feature_disabled", "account_blocked", "actor_required"]);

/** Maps an RPC error to a public answer. Unknown codes (a real 40001 included) are "unavailable", never a business conflict. */
export function notifyFailure(error: NotifyRpcError): NotifyResult {
  const code = error?.code, message = error?.message ?? "";
  if (code === "PT409") return { status: 409, body: { error: message === "stale_revision" ? message : "notify_conflict" } };
  if (code === "42501") return { status: 403, body: { error: forbidden.has(message) ? message : "notify_access_denied" } };
  if (code === "22023") return notifyInvalid;
  return { status: 503, body: { error: "notify_unavailable" } };
}

// ---- input readers (throw -> 400 before any RPC) -----------------------------------------------------------------------
class Invalid extends Error {}
const fail = (): never => { throw new Invalid(); };
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const timePattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,6})?)?(Z|[+-]\d{2}:\d{2})$/;
const absent = (v: unknown) => v === undefined || v === null;
const plain = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

function id(v: unknown, optional = false): string | null {
  if (absent(v)) return optional ? null : fail();
  return typeof v === "string" && uuidPattern.test(v) ? v.toLowerCase() : fail();
}
function int(v: unknown, min: number, max: number, optional = false): number | null {
  if (absent(v)) return optional ? null : fail();
  return typeof v === "number" && Number.isInteger(v) && v >= min && v <= max ? v : fail();
}
function time(v: unknown, optional = false): string | null {
  if (absent(v)) return optional ? null : fail();
  return typeof v === "string" && timePattern.test(v) && !Number.isNaN(Date.parse(v)) ? v : fail();
}
function flag(v: unknown, optional = false): boolean | null {
  if (absent(v)) return optional ? null : fail();
  return typeof v === "boolean" ? v : fail();
}
function scope(v: unknown): string {
  if (absent(v)) return "learner";
  return typeof v === "string" && (notifyScopes as readonly string[]).includes(v) ? v : fail();
}
function consentVersion(v: unknown): string {
  return typeof v === "string" && /^[a-z0-9][a-z0-9.-]{2,80}$/.test(v) ? v : fail();
}
/** The keyset cursor is both or neither. */
function cursor(at: unknown, before: unknown): { p_before_at: string | null; p_before_id: string | null } {
  const p_before_at = time(at, true), p_before_id = id(before, true);
  if ((p_before_at === null) !== (p_before_id === null)) fail();
  return { p_before_at, p_before_id };
}
/** Exactly one of: 1..100 distinct ids, or all = true. */
function marks(ids: unknown, all: unknown): { p_ids: string[] | null; p_all: boolean | null } {
  const everything = flag(all, true) === true;
  if (absent(ids)) return everything ? { p_ids: null, p_all: true } : fail();
  if (everything || !Array.isArray(ids) || ids.length < 1 || ids.length > 100) fail();
  const list = (ids as unknown[]).map(v => id(v) as string);
  return { p_ids: [...new Set(list)], p_all: null };
}
function keysOnly(payload: Record<string, unknown>, allowed: string[]) {
  if (Object.keys(payload).some(key => !allowed.includes(key))) fail();
}

function guarded(build: () => NotifyCall): NotifyCall | null {
  try {
    return build();
  } catch (error) {
    if (error instanceof Invalid) return null;
    throw error;
  }
}

/** teacher-collaboration payload (snake_case, without the action). null = invalid input. */
export function parseNotifyLearner(action: string, payload: Record<string, unknown>): NotifyCall | null {
  return guarded(() => {
    if (action === "notify_list") {
      keysOnly(payload, ["scope", "before_at", "before_id", "limit"]);
      return { rpc: "mcy_notify_my_list", args: { p_scope: scope(payload.scope), ...cursor(payload.before_at, payload.before_id),
        p_limit: int(payload.limit, 1, 50, true) } };
    }
    if (action === "notify_unread") {
      keysOnly(payload, ["scope"]);
      return { rpc: "mcy_notify_my_unread", args: { p_scope: scope(payload.scope) } };
    }
    if (action === "notify_mark_read") {
      keysOnly(payload, ["scope", "ids", "all"]);
      return { rpc: "mcy_notify_my_mark_read", args: { p_scope: scope(payload.scope), ...marks(payload.ids, payload.all) } };
    }
    if (action === "notify_prefs_get") {
      keysOnly(payload, []);
      return { rpc: "mcy_notify_my_prefs", args: {} };
    }
    if (action === "notify_prefs_set") {
      keysOnly(payload, ["reminder_day", "access_ending", "pt_left", "expected_revision"]);
      return { rpc: "mcy_notify_my_prefs_set", args: { p_reminder_day: flag(payload.reminder_day), p_access_ending: flag(payload.access_ending),
        p_pt_left: flag(payload.pt_left), p_expected_revision: int(payload.expected_revision, 0, 2147483647) } };
    }
    return fail();
  });
}

/** owner-control-plane payload (camelCase, with the action). The staff feed is always scope "staff". null = invalid input. */
export function parseNotifyStaff(payload: Record<string, unknown>): NotifyCall | null {
  return guarded(() => {
    const action = payload.action;
    const rest = (allowed: string[]) => keysOnly(payload, ["action", ...allowed]);
    if (action === "notify_list") {
      rest(["beforeAt", "beforeId", "limit"]);
      return { rpc: "mcy_notify_my_list", args: { p_scope: "staff", ...cursor(payload.beforeAt, payload.beforeId),
        p_limit: int(payload.limit, 1, 50, true) } };
    }
    if (action === "notify_unread") {
      rest([]);
      return { rpc: "mcy_notify_my_unread", args: { p_scope: "staff" } };
    }
    if (action === "notify_mark_read") {
      rest(["ids", "all"]);
      return { rpc: "mcy_notify_my_mark_read", args: { p_scope: "staff", ...marks(payload.ids, payload.all) } };
    }
    if (action === "notify_settings_read") {
      rest([]);
      return { rpc: "mcy_owner_notify_settings_read", args: {} };
    }
    if (action === "notify_settings_set") {
      rest(["inAppEnabled", "consentVersion", "inAppDailyPerUser", "expectedRevision"]);
      return { rpc: "mcy_owner_notify_settings_set", args: { p_in_app_enabled: flag(payload.inAppEnabled),
        p_consent_version: consentVersion(payload.consentVersion), p_in_app_daily_per_user: int(payload.inAppDailyPerUser, 1, 50),
        p_expected_revision: int(payload.expectedRevision, 0, 2147483647) } };
    }
    return fail();
  });
}

/** An RPC answer must be a plain object; a list answer must carry an items array of known kinds. Anything else is "unavailable". */
export function notifyAnswer(rpc: string, data: unknown): NotifyResult {
  if (!plain(data)) return notifyFailure(null);
  if (rpc === "mcy_notify_my_list") {
    const items = data.items;
    if (!Array.isArray(items) || items.some(i => !plain(i) || !(notifyKinds as readonly string[]).includes(String(i.kind)))) return notifyFailure(null);
  }
  return { status: 200, body: data };
}
