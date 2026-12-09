// "Nhật ký email": the read-only owner-control-plane action `owner_contact_copy_log` (plan
// plans/active/2026-12-09-contact-copy-log-viewer.md, LOCAL DRAFT migration 20261210000200). Owner only: the RPC re-checks the
// actor with private.mcy_live_require_owner, so a teacher, a reviewer or a learner gets 403. The actor always comes from the
// verified token, never the body. Reading the log is not itself logged. Database messages are never echoed.

import type { OwnerControlPlaneDependencies } from "./ownerControlPlane.ts";
import {
  CONTACT_LOG_DEFAULT_RANGE, CONTACT_LOG_LIMITS, type ContactLogRange, isContactLogRange, isContactLogSource, readContactLogCursor,
  readContactLogPage,
} from "./ownerContactCopyLogContract.ts";

type Server = ReturnType<OwnerControlPlaneDependencies["clients"]>["server"];
type Result = { status: number; body: Record<string, unknown> };

export type ContactLogError = "invalid_request" | "owner_access_required" | "contact_log_unavailable";

const allowedKeys = ["action", "source", "range", "mine", "before"];
const fail = (status: number, error: ContactLogError): Result => ({ status, body: { error } });
const DAY = 24 * 3600 * 1000;

/** Database error to a stable code (42501 forbidden, 22023 invalid input); everything else is 503. */
export function contactLogFailure(error: { code?: string } | null): Result {
  if (error?.code === "42501") return fail(403, "owner_access_required");
  if (error?.code === "22023") return fail(400, "invalid_request");
  return fail(503, "contact_log_unavailable");
}

/** Window start for a range: 7 or 30 days back from now; 12 months is the database default (null). */
export function contactLogSince(range: ContactLogRange, now: number): string | null {
  if (range === "12m") return null;
  return new Date(now - (range === "7d" ? 7 : 30) * DAY).toISOString();
}

export async function handleOwnerContactCopyLog(payload: Record<string, unknown>, actor: string, server: Server,
  now: () => number = Date.now): Promise<Result | null> {
  if (payload.action !== "owner_contact_copy_log") return null;
  if (Object.keys(payload).some(key => allowedKeys.indexOf(key) === -1)) return fail(400, "invalid_request");
  const source = payload.source === undefined ? null : payload.source;
  const range = payload.range === undefined ? CONTACT_LOG_DEFAULT_RANGE : payload.range;
  const mine = payload.mine === undefined ? false : payload.mine;
  const before = payload.before === undefined || payload.before === null ? null : readContactLogCursor(payload.before);
  if ((source !== null && !isContactLogSource(source)) || !isContactLogRange(range) || typeof mine !== "boolean"
    || (payload.before !== undefined && payload.before !== null && !before)) return fail(400, "invalid_request");

  try {
    const { data, error } = await server.rpc("mcy_owner_contact_copy_log", {
      p_actor: actor,
      p_limit: CONTACT_LOG_LIMITS.pageSize,
      // The cursor goes back as the exact text the database wrote (microseconds), never through Date.
      p_before_at: before ? before.before_at : null,
      p_before_id: before ? before.before_id : null,
      p_source: source,
      p_since: contactLogSince(range, now()),
      p_owner: mine ? actor : null,
    });
    if (error) return contactLogFailure(error);
    const page = readContactLogPage(data);
    return page ? { status: 200, body: page } : contactLogFailure(null);
  } catch {
    return contactLogFailure(null);
  }
}
