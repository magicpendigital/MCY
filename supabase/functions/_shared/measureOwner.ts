// P1-1 anonymous measurement, the Owner actions inside `owner-control-plane` (plan plans/active/2026-12-18-anonymous-measurement-p1-1.md,
// step B5 of plans/active/2026-12-19-completion-plan-m1.md; draft migration 20261218090000, not applied).
// Owner only: every RPC re-checks the actor with private.mcy_live_require_owner, so a teacher, a reviewer or a learner gets 403.
// The actor always comes from the verified token, never the body; every key outside the per-action list is refused before any call.
// Small samples: the database returns counts with their denominators and leaves the rule to the screen; this module applies it once,
// on the server, so a rate below MEASURE_MIN_SAMPLE never leaves the Edge (the client checks again and never computes a rate itself).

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

/** A share of a denominator, or null when the sample is too small or the figures do not make sense (part above the whole). */
export function measureRate(part: number, whole: number): number | null {
  if (whole < MEASURE_MIN_SAMPLE || part < 0 || part > whole) return null;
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

function readCohort(value: unknown, part: string) {
  if (!isRec(value) || !count(value.cohort) || !count(value[part])) return null;
  const cohort = value.cohort as number, done = value[part] as number;
  return { cohort, count: done, rate: measureRate(done, cohort) };
}

/** The summary the Owner screen shows; every rate is already null below MEASURE_MIN_SAMPLE. Anything unexpected is a 503. */
export function readMeasureSummary(data: unknown): Rec | null {
  if (!isRec(data) || !day(data.from) || !day(data.to) || !count(data.days) || !Array.isArray(data.daily) || !Array.isArray(data.lessons)
    || !Array.isArray(data.programme) || !isRec(data.checkin) || !isRec(data.share) || !isRec(data.retention) || !Array.isArray(data.platforms)
    || !isRec(data.totals)) return null;

  const events: Record<string, number> = {};
  for (const name of MEASURE_EVENT_NAMES) events[name] = 0;
  let activeDaySum = 0;
  for (const row of data.daily) {
    if (!isRec(row) || !day(row.day) || !count(row.active_installs)) return null;
    activeDaySum += row.active_installs as number;
    for (const name of MEASURE_EVENT_NAMES) {
      if (!count(row[name])) return null;
      events[name] += row[name] as number;
    }
  }

  const lessons = [];
  for (const row of data.lessons) {
    if (!isRec(row) || !has(MEASURE_LESSON_SOURCES, row.source) || !count(row.started) || !count(row.completed) || !count(row.started_installs)) return null;
    const started = row.started as number, completed = row.completed as number;
    lessons.push({ source: row.source, started, completed, startedInstalls: row.started_installs, rate: measureRate(completed, started) });
  }

  const programme = MEASURE_PROGRAMME_DAYS.map(d => ({ day: d, installs: 0, events: 0 }));
  for (const row of data.programme) {
    if (!isRec(row) || !has(MEASURE_PROGRAMME_DAYS, row.day) || !count(row.installs) || !count(row.events)) return null;
    programme[(row.day as number) - 1] = { day: row.day as number, installs: row.installs as number, events: row.events as number };
  }

  const c = data.checkin;
  if (!count(c.opens) || !count(c.saves) || !count(c.open_installs) || !count(c.save_installs)) return null;
  const s = data.share;
  if (!count(s.card) || !count(s.invite)) return null;

  const d1 = readCohort(data.retention.d1, "returned"), d7 = readCohort(data.retention.d7, "returned");
  const activation = readCohort(data.retention.activation, "started_lesson_on_first_day");
  if (!d1 || !d7 || !activation) return null;

  const platforms: Record<string, number> = {};
  for (const p of MEASURE_PLATFORMS) platforms[p] = 0;
  let activeInstalls = 0;
  for (const row of data.platforms) {
    if (!isRec(row) || !has(MEASURE_PLATFORMS, row.platform) || !count(row.installs)) return null;
    platforms[row.platform as string] = row.installs as number;
    activeInstalls += row.installs as number;
  }

  const t = data.totals;
  if (!count(t.installs) || !count(t.events) || (t.oldest_day !== null && !day(t.oldest_day)) || (t.newest_day !== null && !day(t.newest_day))) return null;
  const days = data.days as number;

  return {
    minSample: MEASURE_MIN_SAMPLE,
    range: { from: data.from, to: data.to, days },
    active: { installs: activeInstalls, perDay: days > 0 ? Math.round((activeDaySum / days) * 10) / 10 : 0 },
    events,
    retention: { d1, d7, activation },
    lessons,
    programme,
    checkin: { opens: c.opens, saves: c.saves, openInstalls: c.open_installs, saveInstalls: c.save_installs, rate: measureRate(c.save_installs as number, c.open_installs as number) },
    share: { card: s.card, invite: s.invite },
    platforms,
    totals: { installs: t.installs, events: t.events, oldestDay: t.oldest_day, newestDay: t.newest_day },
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
