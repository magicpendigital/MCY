// P1-1 anonymous measurement, the Owner actions inside `owner-control-plane` (plan plans/active/2026-12-18-anonymous-measurement-p1-1.md,
// step B5 of plans/active/2026-12-19-completion-plan-m1.md; migration 20261223170546, applied to staging 23/12/2026).
// Owner only: every RPC re-checks the actor with private.mcy_live_require_owner, so a teacher, a reviewer or a learner gets 403.
// The actor always comes from the verified token, never the body; every key outside the per-action list is refused before any call.
// Small counts: the database itself hides every figure built on 1 to 9 installs (null, "suppressed": "small") and the parts that would
// give one away by subtraction (null, "complement"); see mcy_owner_measure_summary. This module checks that answer is consistent (every
// null has a reason, every reason a null, no shown figure between 1 and 9), passes the reasons on as `hidden`, never turns a null into 0,
// and computes a rate only from two shown figures whose denominator reaches MEASURE_MIN_SAMPLE (the client checks again).

import type { OwnerControlPlaneDependencies } from "./ownerControlPlane.ts";
import { MEASURE_CONSENT_VERSION, MEASURE_EVENT_NAMES, MEASURE_LESSON_SOURCES, MEASURE_PLATFORMS, MEASURE_PROGRAMME_DAYS } from "./measureContract.ts";

type Server = ReturnType<OwnerControlPlaneDependencies["clients"]>["server"];
type Result = { status: number; body: Record<string, unknown> };
type Rec = Record<string, unknown>;

/** Below this many people (or lesson starts), a rate is not shown: "chưa đủ để kết luận". */
export const MEASURE_MIN_SAMPLE = 10;
/** The typed confirmation the purge RPC requires; the Edge refuses anything else before calling the database. */
export const MEASURE_PURGE_CONFIRM = "delete-all-measurement-data";

const allowedKeys: Record<string, string[]> = {
  owner_measure_config_get: ["action"],
  owner_measure_config_set: ["action", "enabled", "acceptedVersions", "expectedRevision"],
  owner_measure_summary: ["action", "days"],
  owner_measure_purge_all: ["action", "confirm"],
};
const invalid: Result = { status: 400, body: { error: "invalid_request" } };
const named = new Set(["invalid_measure_config", "invalid_measure_range", "confirmation_required"]);

/** Database error to a stable code (42501 forbidden, 22023 invalid, PT409 stale); other messages are never echoed. */
export function measureOwnerFailure(error: { code?: string; message?: string } | null): Result {
  const code = error?.code, message = error?.message ?? "";
  if (code === "42501") return { status: 403, body: { error: "owner_access_required" } };
  if (code === "PT409") return { status: 409, body: { error: "measure_config_changed" } };
  if (code === "22023") return { status: 400, body: { error: named.has(message) ? message : "invalid_request" } };
  return { status: 503, body: { error: "measure_unavailable" } };
}

const isRec = (value: unknown): value is Rec => typeof value === "object" && value !== null && !Array.isArray(value);
const count = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 1e12;
const revision = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 2147483647;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const day = (value: unknown): value is string => typeof value === "string" && DAY.test(value);
const has = (list: readonly (string | number)[], value: unknown) => list.indexOf(value as never) !== -1;

/** A share of a denominator, or null when either is hidden, the sample is too small or the figures do not make sense (part above the whole). */
export function measureRate(part: number | null, whole: number | null): number | null {
  if (part === null || whole === null || whole < MEASURE_MIN_SAMPLE || part < 0 || part > whole) return null;
  return Math.round((part / whole) * 1000) / 1000;
}

function readConfig(data: unknown) {
  if (!isRec(data) || typeof data.enabled !== "boolean" || !Array.isArray(data.accepted_consent_versions) || !revision(data.revision)) return null;
  const versions = data.accepted_consent_versions;
  if (versions.length > 10 || versions.some(v => typeof v !== "string" || !MEASURE_CONSENT_VERSION.test(v))) return null;
  if (data.updated_at !== null && typeof data.updated_at !== "string") return null;
  return { enabled: data.enabled, acceptedVersions: versions as string[], revision: data.revision, updatedAt: data.updated_at as string | null };
}

function readConfigGet(data: unknown): Rec | null {
  const config = readConfig(data);
  if (!config || !isRec(data) || !isRec(data.limits)) return null;
  const l = data.limits;
  const nums = [data.installs, data.events, data.events_today, data.new_installs_today, l.events_per_day, l.new_installs_per_day, l.events_per_install_per_day, l.retention_days];
  if (!nums.every(count)) return null;
  return {
    config,
    counts: { installs: data.installs, events: data.events, eventsToday: data.events_today, newInstallsToday: data.new_installs_today },
    limits: { eventsPerDay: l.events_per_day, newInstallsPerDay: l.new_installs_per_day, eventsPerInstallPerDay: l.events_per_install_per_day, retentionDays: l.retention_days },
  };
}

type Reason = "small" | "complement";
const isReason = (value: unknown): value is Reason => value === "small" || value === "complement";

/**
 * Reads the figures of one summary against its "suppressed" map: a figure is a count or null, null exactly when its cell is listed,
 * and a shown figure is 0 or at least the floor (a shown 1 to 9 means the database rule did not run: refuse the whole answer).
 */
function figures(suppressed: Record<string, Reason>, floor: number) {
  const used = new Set<string>();
  const hidden: Record<string, Reason> = {};
  let ok = true;
  const read = (value: unknown, cell: string, clientPath?: string): number | null => {
    const reason = Object.prototype.hasOwnProperty.call(suppressed, cell) ? suppressed[cell] : undefined;
    if (value === null) {
      if (!reason) { ok = false; return null; }
      used.add(cell);
      if (clientPath) hidden[clientPath] = reason;
      return null;
    }
    if (reason || !count(value) || (value > 0 && value < floor)) { ok = false; return null; }
    return value;
  };
  return { read, hidden, used, ok: () => ok };
}

function readCohort(value: unknown, metric: string, part: string, f: ReturnType<typeof figures>) {
  if (!isRec(value)) return null;
  const cohort = f.read(value.cohort, `retention.${metric}.cohort`, `retention.${metric}.cohort`);
  const done = f.read(value[part], `retention.${metric}.${part}`, `retention.${metric}.count`);
  return { cohort, count: done, rate: measureRate(done, cohort) };
}

/**
 * The summary the Owner screen shows. A figure the database hid stays null and is named in `hidden` (client path to "small" or
 * "complement"); every rate is null unless both of its figures are shown and the denominator reaches MEASURE_MIN_SAMPLE.
 * Anything unexpected (a missing reason, a shown figure from 1 to 9, an unknown reason) is a 503.
 */
export function readMeasureSummary(data: unknown): Rec | null {
  if (!isRec(data) || !day(data.from) || !day(data.to) || !count(data.days) || !count(data.min_n) || (data.min_n as number) < MEASURE_MIN_SAMPLE
    || !Array.isArray(data.daily) || !Array.isArray(data.lessons) || !Array.isArray(data.programme) || !isRec(data.events) || !isRec(data.active)
    || !isRec(data.checkin) || !isRec(data.share) || !isRec(data.retention) || !Array.isArray(data.platforms) || !isRec(data.totals)
    || !isRec(data.suppressed)) return null;
  const suppressed = data.suppressed as Record<string, unknown>;
  for (const key of Object.keys(suppressed)) if (key.length > 80 || !isReason(suppressed[key])) return null;
  const minSample = data.min_n as number;
  const f = figures(suppressed as Record<string, Reason>, minSample);

  // The daily cells are not shown on the screen; they are read only to prove the answer is consistent.
  for (const row of data.daily) {
    if (!isRec(row) || !day(row.day)) return null;
    f.read(row.active_installs, `daily.${row.day}.active_installs`);
    for (const name of MEASURE_EVENT_NAMES) f.read(row[name], `daily.${row.day}.${name}`);
  }

  const events: Record<string, number | null> = {};
  for (const name of MEASURE_EVENT_NAMES) events[name] = f.read(data.events[name], `events.${name}`, `events.${name}`);

  const lessons = [];
  for (const row of data.lessons) {
    if (!isRec(row) || !has(MEASURE_LESSON_SOURCES, row.source)) return null;
    const started = f.read(row.started, `lessons.${row.source}.started`, `lessons.${row.source}.started`);
    const startedInstalls = f.read(row.started_installs, `lessons.${row.source}.started`);
    const completed = f.read(row.completed, `lessons.${row.source}.completed`, `lessons.${row.source}.completed`);
    if ((started === null) !== (startedInstalls === null)) return null;
    lessons.push({ source: row.source, started, completed, startedInstalls, rate: measureRate(completed, started) });
  }

  const programme: { day: number; installs: number | null; events: number | null }[] = MEASURE_PROGRAMME_DAYS.map(d => ({ day: d, installs: 0, events: 0 }));
  for (const row of data.programme) {
    if (!isRec(row) || !has(MEASURE_PROGRAMME_DAYS, row.day)) return null;
    const installs = f.read(row.installs, `programme.${row.day}`, `programme.${row.day}`);
    const done = f.read(row.events, `programme.${row.day}`);
    if ((installs === null) !== (done === null)) return null;
    programme[(row.day as number) - 1] = { day: row.day as number, installs, events: done };
  }

  const c = data.checkin;
  const checkin = {
    opens: f.read(c.opens, "events.checkin_open", "checkin.opens"), saves: f.read(c.saves, "events.checkin_save", "checkin.saves"),
    openInstalls: f.read(c.open_installs, "events.checkin_open"), saveInstalls: f.read(c.save_installs, "events.checkin_save"),
  };
  const share = { card: f.read(data.share.card, "share.card", "share.card"), invite: f.read(data.share.invite, "share.invite", "share.invite") };

  const d1 = readCohort(data.retention.d1, "d1", "returned", f), d7 = readCohort(data.retention.d7, "d7", "returned", f);
  const activation = readCohort(data.retention.activation, "activation", "started_lesson_on_first_day", f);
  if (!d1 || !d7 || !activation) return null;

  const platforms: Record<string, number | null> = {};
  for (const p of MEASURE_PLATFORMS) platforms[p] = 0;
  for (const row of data.platforms) {
    if (!isRec(row) || !has(MEASURE_PLATFORMS, row.platform)) return null;
    platforms[row.platform as string] = f.read(row.installs, `platforms.${row.platform}`, `platforms.${row.platform}`);
  }

  const activeInstalls = f.read(data.active.installs, "active.installs", "active.installs");
  const installDays = f.read(data.active.install_days, "active.install_days", "active.perDay");
  const t = data.totals;
  const totalInstalls = f.read(t.installs, "totals.installs", "totals.installs");
  const totalEvents = f.read(t.events, "totals.events", "totals.events");
  if ((t.oldest_day !== null && !day(t.oldest_day)) || (t.newest_day !== null && !day(t.newest_day))) return null;
  if (totalEvents === null && (t.oldest_day !== null || t.newest_day !== null)) return null;
  const days = data.days as number;

  // Every reason must belong to a figure that came back null (the implicit retention parts are never listed).
  if (!f.ok() || Object.keys(suppressed).some(key => !f.used.has(key))) return null;

  return {
    minSample,
    range: { from: data.from, to: data.to, days },
    active: { installs: activeInstalls, perDay: installDays === null ? null : days > 0 ? Math.round((installDays / days) * 10) / 10 : 0 },
    events,
    retention: { d1, d7, activation },
    lessons,
    programme,
    checkin: { ...checkin, rate: measureRate(checkin.saveInstalls, checkin.openInstalls) },
    share,
    platforms,
    totals: { installs: totalInstalls, events: totalEvents, oldestDay: t.oldest_day, newestDay: t.newest_day },
    hidden: f.hidden,
  };
}

export async function handleMeasureOwner(payload: Rec, actor: string, server: Server): Promise<Result | null> {
  const action = payload.action;
  if (typeof action !== "string" || !Object.prototype.hasOwnProperty.call(allowedKeys, action)) return null;
  if (Object.keys(payload).some(key => allowedKeys[action].indexOf(key) === -1)) return invalid;

  try {
    if (action === "owner_measure_config_get") {
      const { data, error } = await server.rpc("mcy_owner_measure_config_get", { p_actor: actor });
      if (error) return measureOwnerFailure(error);
      const body = readConfigGet(data);
      return body ? { status: 200, body } : measureOwnerFailure(null);
    }

    if (action === "owner_measure_config_set") {
      const versions = payload.acceptedVersions;
      if (typeof payload.enabled !== "boolean" || !revision(payload.expectedRevision) || !Array.isArray(versions) || versions.length > 10
        || versions.some(v => typeof v !== "string" || !MEASURE_CONSENT_VERSION.test(v))
        || versions.some((v, i) => versions.indexOf(v) !== i)) return { status: 400, body: { error: "invalid_measure_config" } };
      const { data, error } = await server.rpc("mcy_owner_measure_config_set", {
        p_actor: actor, p_enabled: payload.enabled, p_versions: versions, p_expected_revision: payload.expectedRevision,
      });
      if (error) return measureOwnerFailure(error);
      const config = readConfig(data);
      if (!config) return measureOwnerFailure(null);
      const warning = isRec(data) && data.warning === "enabled_without_accepted_versions" ? data.warning : null;
      return { status: 200, body: warning ? { config, warning } : { config } };
    }

    if (action === "owner_measure_summary") {
      const days = payload.days;
      if (typeof days !== "number" || !Number.isInteger(days) || days < 1 || days > 90) return { status: 400, body: { error: "invalid_measure_range" } };
      const { data, error } = await server.rpc("mcy_owner_measure_summary", { p_actor: actor, p_days: days });
      if (error) return measureOwnerFailure(error);
      const body = readMeasureSummary(data);
      return body ? { status: 200, body } : measureOwnerFailure(null);
    }

    // owner_measure_purge_all: the exact confirmation or nothing reaches the database.
    if (payload.confirm !== MEASURE_PURGE_CONFIRM) return { status: 400, body: { error: "confirmation_required" } };
    const { data, error } = await server.rpc("mcy_owner_measure_purge_all", { p_actor: actor, p_confirm: MEASURE_PURGE_CONFIRM });
    if (error) return measureOwnerFailure(error);
    if (!isRec(data) || !count(data.deleted_events) || !count(data.deleted_installs)) return measureOwnerFailure(null);
    return { status: 200, body: { deletedEvents: data.deleted_events, deletedInstalls: data.deleted_installs } };
  } catch {
    return measureOwnerFailure(null);
  }
}
