// E4 user feedback, the Owner inbox actions inside `owner-control-plane` (plan plans/active/2026-12-08-feedback-backend-1b.md).
// Owner only: every RPC re-checks the actor with private.mcy_live_require_owner, so a teacher, a reviewer or a learner gets 403.
// The actor always comes from the verified token, never the body. Changes carry the revision the Owner saw; a stale one is 409.
// Rows older than 12 months are deleted by the database when the list or an item is read.

import type { OwnerControlPlaneDependencies } from "./ownerControlPlane.ts";
import {
  FEEDBACK_LIMITS, FEEDBACK_UUID, type FeedbackOwnerError, isFeedbackKind, isFeedbackStatus, readFeedbackItem, readFeedbackPage,
} from "./feedbackContract.ts";
import { readContactCopy } from "./ownerContactCopy.ts";

type Server = ReturnType<OwnerControlPlaneDependencies["clients"]>["server"];
type Result = { status: number; body: Record<string, unknown> };

const allowedKeys: Record<string, string[]> = {
  owner_feedback_list: ["action", "kind", "status", "page"],
  owner_feedback_get: ["action", "feedbackId"],
  owner_feedback_update: ["action", "feedbackId", "status", "ownerNote", "expectedRevision"],
  owner_feedback_delete: ["action", "feedbackId", "expectedRevision"],
  owner_feedback_copy_contact: ["action", "feedbackId"],
};
const invalid: Result = { status: 400, body: { error: "invalid_request" } };
const named = new Set(["invalid_filter", "invalid_feedback_update", "owner_note_too_long"]);

/** Database error to a stable code (42501 forbidden, 22023 invalid or missing, PT409 stale); other messages are never echoed. */
export function feedbackOwnerFailure(error: { code?: string; message?: string } | null): Result {
  const code = error?.code, message = error?.message ?? "";
  const fail = (status: number, name: FeedbackOwnerError): Result => ({ status, body: { error: name } });
  if (code === "42501") return fail(403, "owner_access_required");
  if (code === "PT409") return fail(409, "feedback_changed");
  if (code === "22023") {
    if (message === "feedback_not_found") return fail(404, "feedback_not_found");
    return fail(400, named.has(message) ? message as FeedbackOwnerError : "invalid_request");
  }
  return fail(503, "feedback_unavailable");
}

/**
 * "Chép email" answers: the database refuses with PT409 contact_not_allowed (no consent left on the row) or PT429
 * contact_copy_rate_limited; neither may turn into feedback_changed. Everything else maps like the other Owner actions.
 */
export function feedbackCopyFailure(error: { code?: string; message?: string } | null): Result {
  if (error?.code === "PT409" && error.message === "contact_not_allowed") return { status: 409, body: { error: "contact_not_allowed" } };
  if (error?.code === "PT429" && error.message === "contact_copy_rate_limited") return { status: 429, body: { error: "contact_copy_rate_limited" } };
  if (error?.code === "PT409" || error?.code === "PT429") return feedbackOwnerFailure(null);
  return feedbackOwnerFailure(error);
}

const revision = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 2147483647;

export async function handleFeedbackOwner(payload: Record<string, unknown>, actor: string, server: Server): Promise<Result | null> {
  const action = payload.action;
  if (typeof action !== "string" || !Object.prototype.hasOwnProperty.call(allowedKeys, action)) return null;
  if (Object.keys(payload).some(key => allowedKeys[action].indexOf(key) === -1)) return invalid;

  try {
    if (action === "owner_feedback_list") {
      const { kind, status } = payload;
      const page = payload.page === undefined ? 1 : payload.page;
      if ((kind !== undefined && kind !== null && !isFeedbackKind(kind)) || (status !== undefined && status !== null && !isFeedbackStatus(status))
        || typeof page !== "number" || !Number.isInteger(page) || page < 1 || page > FEEDBACK_LIMITS.maxPage) {
        return { status: 400, body: { error: "invalid_filter" } };
      }
      const { data, error } = await server.rpc("mcy_owner_feedback_list", { p_actor: actor, p_kind: kind ?? null, p_status: status ?? null, p_page: page });
      if (error) return feedbackOwnerFailure(error);
      const list = readFeedbackPage(data);
      return list ? { status: 200, body: list } : feedbackOwnerFailure(null);
    }

    const id = payload.feedbackId;
    if (typeof id !== "string" || !FEEDBACK_UUID.test(id)) return invalid;

    if (action === "owner_feedback_get") {
      const { data, error } = await server.rpc("mcy_owner_feedback_get", { p_actor: actor, p_feedback_id: id });
      if (error) return feedbackOwnerFailure(error);
      const item = readFeedbackItem(data);
      return item ? { status: 200, body: { item } } : feedbackOwnerFailure(null);
    }

    if (action === "owner_feedback_copy_contact") {
      // The stored contact email of one feedback; the database writes the audit row in the same transaction.
      const { data, error } = await server.rpc("mcy_owner_copy_feedback_contact", { p_actor: actor, p_feedback_id: id });
      if (error) return feedbackCopyFailure(error);
      const copy = readContactCopy(data, "feedback", id);
      return copy ? { status: 200, body: copy } : feedbackOwnerFailure(null);
    }

    if (!revision(payload.expectedRevision)) return invalid;

    if (action === "owner_feedback_update") {
      const note = payload.ownerNote === undefined ? null : payload.ownerNote;
      if (!isFeedbackStatus(payload.status) || (note !== null && typeof note !== "string")) return { status: 400, body: { error: "invalid_feedback_update" } };
      const { data, error } = await server.rpc("mcy_owner_feedback_update", {
        p_actor: actor, p_feedback_id: id, p_status: payload.status, p_owner_note: note, p_expected_revision: payload.expectedRevision,
      });
      if (error) return feedbackOwnerFailure(error);
      const item = readFeedbackItem(data);
      return item ? { status: 200, body: { item } } : feedbackOwnerFailure(null);
    }

    // owner_feedback_delete
    const { data, error } = await server.rpc("mcy_owner_feedback_delete", { p_actor: actor, p_feedback_id: id, p_expected_revision: payload.expectedRevision });
    if (error) return feedbackOwnerFailure(error);
    const done = data as { id?: unknown; deleted?: unknown } | null;
    if (!done || done.id !== id || done.deleted !== true) return feedbackOwnerFailure(null);
    return { status: 200, body: { id, deleted: true } };
  } catch {
    return feedbackOwnerFailure(null);
  }
}
